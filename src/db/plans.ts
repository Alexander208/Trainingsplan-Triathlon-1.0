import { db } from './db'
import { addDays, daysBetween } from '../lib/dates'
import { newId, nowIso } from '../lib/id'
import type { Plan, Week, Workout } from '../types'

/**
 * Alles rund um Pläne, Wochen und Einheiten anlegen, ändern, kopieren und löschen.
 * Grundsatz: Erledigte Einheiten gehen nie verloren – beim Löschen werden sie
 * vom Plan gelöst und bleiben als „ungeplante“ Trainings für die Statistik erhalten.
 */

export type PlanInput = Pick<Plan, 'name' | 'goal' | 'raceId' | 'author' | 'notes' | 'rules' | 'startDate'>

function weekRecord(planId: string, index: number, startDate: string, now: string): Week {
  return {
    id: newId(),
    planId,
    index,
    label: index === 0 ? 'Vorbereitung' : `Woche ${index}`,
    startDate,
    endDate: addDays(startDate, 6),
    callouts: [],
    createdAt: now,
    updatedAt: now,
  }
}

/** Neuer, leerer Plan mit `weekCount` Wochen ab dem Startdatum. */
export async function createPlan(input: PlanInput, weekCount: number): Promise<string> {
  const now = nowIso()
  const id = newId()
  const weeks = Array.from({ length: weekCount }, (_, i) => weekRecord(id, i + 1, addDays(input.startDate, i * 7), now))
  await db.transaction('rw', db.plans, db.weeks, async () => {
    await db.plans.add({
      ...input,
      id,
      endDate: addDays(input.startDate, weekCount * 7 - 1),
      source: 'manual',
      createdAt: now,
      updatedAt: now,
    })
    await db.weeks.bulkAdd(weeks)
  })
  return id
}

/**
 * Plan ändern. Wird das Startdatum verschoben, wandern alle Wochen und alle
 * noch nicht erledigten Einheiten mit (erledigte bleiben an ihrem echten Datum).
 */
export async function updatePlan(id: string, input: PlanInput) {
  const plan = await db.plans.get(id)
  if (!plan) return
  const shift = daysBetween(plan.startDate, input.startDate)
  const now = nowIso()
  await db.transaction('rw', db.plans, db.weeks, db.workouts, async () => {
    await db.plans.update(id, {
      ...input,
      endDate: plan.endDate && addDays(plan.endDate, shift),
      updatedAt: now,
    })
    if (shift === 0) return
    await db.weeks
      .where('planId')
      .equals(id)
      .modify((w) => {
        w.startDate = addDays(w.startDate, shift)
        w.endDate = addDays(w.endDate, shift)
        w.updatedAt = now
      })
    await db.workouts
      .where('planId')
      .equals(id)
      .modify((w) => {
        if (w.status === 'done') return
        w.date = addDays(w.date, shift)
        w.updatedAt = now
      })
  })
}

/**
 * Anzahl Tage, um die eine Kopie verschoben wird – immer ganze Wochen, damit die Wochentage
 * gleich bleiben. Aufgerundet: Die Kopie startet frühestens am gewünschten Tag (keine Überschneidung).
 */
export function weekAlignedShift(fromStart: string, wantedStart: string): number {
  return Math.ceil(daysBetween(fromStart, wantedStart) / 7) * 7
}

/**
 * Kopiert einen Plan mit allen Wochen und Einheiten auf ein neues Startdatum.
 * Die Kopie ist „frisch“: alle Einheiten sind wieder geplant, ohne Ergebnisse.
 */
export async function duplicatePlan(id: string, name: string, wantedStart: string): Promise<string | undefined> {
  const plan = await db.plans.get(id)
  if (!plan) return
  const shift = weekAlignedShift(plan.startDate, wantedStart)
  const now = nowIso()
  const newPlanId = newId()
  const weeks = await db.weeks.where('planId').equals(id).toArray()
  const workouts = await db.workouts.where('planId').equals(id).toArray()

  const weekIds = new Map(weeks.map((w) => [w.id, newId()]))
  const brickIds = new Map<string, string>()
  const brick = (old?: string) => {
    if (!old) return undefined
    if (!brickIds.has(old)) brickIds.set(old, newId())
    return brickIds.get(old)
  }

  await db.transaction('rw', db.plans, db.weeks, db.workouts, async () => {
    await db.plans.add({
      ...plan,
      id: newPlanId,
      name,
      startDate: addDays(plan.startDate, shift),
      endDate: plan.endDate && addDays(plan.endDate, shift),
      source: 'manual',
      createdAt: now,
      updatedAt: now,
    })
    await db.weeks.bulkAdd(
      weeks.map((w) => ({
        ...w,
        id: weekIds.get(w.id)!,
        planId: newPlanId,
        startDate: addDays(w.startDate, shift),
        endDate: addDays(w.endDate, shift),
        createdAt: now,
        updatedAt: now,
      })),
    )
    await db.workouts.bulkAdd(
      workouts.map((w): Workout => {
        // Ergebnis und Strava-Verknüpfung gehören nur zum Original
        // eslint-disable-next-line @typescript-eslint/no-unused-vars
        const { result, external, ...rest } = w
        return {
          ...rest,
          id: newId(),
          planId: newPlanId,
          weekId: w.weekId && weekIds.get(w.weekId),
          brickGroupId: brick(w.brickGroupId),
          date: addDays(w.date, shift),
          status: 'planned',
          createdAt: now,
          updatedAt: now,
        }
      }),
    )
  })
  return newPlanId
}

/** Löst erledigte Einheiten vom Plan und löscht alle anderen. */
async function removeWorkouts(workouts: Workout[]) {
  const now = nowIso()
  const done = workouts.filter((w) => w.status === 'done')
  const rest = workouts.filter((w) => w.status !== 'done')
  await db.workouts.bulkDelete(rest.map((w) => w.id))
  for (const w of done) {
    await db.workouts.update(w.id, { planId: undefined, weekId: undefined, updatedAt: now })
  }
}

/** Plan löschen (erledigte Einheiten bleiben als Trainings erhalten). */
export async function deletePlan(id: string) {
  await db.transaction('rw', db.plans, db.weeks, db.workouts, async () => {
    await removeWorkouts(await db.workouts.where('planId').equals(id).toArray())
    await db.weeks.where('planId').equals(id).delete()
    await db.plans.delete(id)
  })
}

/** Hängt eine neue, leere Woche hinten an den Plan an. */
export async function addWeek(planId: string) {
  const plan = await db.plans.get(planId)
  if (!plan) return
  const weeks = await db.weeks.where('planId').equals(planId).sortBy('index')
  const last = weeks.at(-1)
  const start = last ? addDays(last.endDate, 1) : plan.startDate
  const now = nowIso()
  const week = weekRecord(planId, last ? last.index + 1 : 1, start, now)
  await db.transaction('rw', db.plans, db.weeks, async () => {
    await db.weeks.add(week)
    await db.plans.update(planId, { endDate: week.endDate, updatedAt: now })
  })
}

export async function updateWeek(id: string, patch: Pick<Week, 'label' | 'phase' | 'intro' | 'callouts'>) {
  await db.weeks.update(id, { ...patch, updatedAt: nowIso() })
}

/** Woche löschen. War es die letzte Woche, wird der Plan entsprechend kürzer. */
export async function deleteWeek(id: string) {
  const week = await db.weeks.get(id)
  if (!week) return
  await db.transaction('rw', db.plans, db.weeks, db.workouts, async () => {
    await removeWorkouts(await db.workouts.where('weekId').equals(id).toArray())
    await db.weeks.delete(id)
    const remaining = await db.weeks.where('planId').equals(week.planId).sortBy('endDate')
    await db.plans.update(week.planId, { endDate: remaining.at(-1)?.endDate, updatedAt: nowIso() })
  })
}

/** Felder, die im Einheiten-Formular bearbeitet werden. */
export type WorkoutInput = Pick<
  Workout,
  | 'sport'
  | 'title'
  | 'date'
  | 'description'
  | 'zone'
  | 'hr'
  | 'target'
  | 'plannedDurationMin'
  | 'plannedDistanceM'
  | 'optional'
  | 'isTest'
  | 'durationVariable'
  | 'badWeather'
  | 'steps'
  | 'exercises'
>

/** Woche des Plans, in die ein Datum fällt. */
async function weekFor(planId: string, date: string) {
  return (await db.weeks.where('planId').equals(planId).toArray()).find((w) => w.startDate <= date && w.endDate >= date)
}

/** Neue Einheit anlegen – wird am gewählten Tag hinten angehängt. */
export async function createWorkout(planId: string | undefined, input: WorkoutInput): Promise<string> {
  const now = nowIso()
  const id = newId()
  const sameDay = await db.workouts.where('date').equals(input.date).toArray()
  await db.workouts.add({
    ...input,
    id,
    planId,
    weekId: planId ? (await weekFor(planId, input.date))?.id : undefined,
    order: sameDay.reduce((max, w) => Math.max(max, w.order + 1), 0),
    tags: [],
    status: 'planned',
    createdAt: now,
    updatedAt: now,
  })
  return id
}

/** Einheit ändern. Bei neuem Datum: richtige Woche zuordnen und ans Tagesende stellen. */
export async function updateWorkout(id: string, input: WorkoutInput) {
  const w = await db.workouts.get(id)
  if (!w) return
  const patch: Partial<Workout> = { ...input, updatedAt: nowIso() }
  if (input.date !== w.date) {
    const sameDay = await db.workouts.where('date').equals(input.date).toArray()
    patch.order = sameDay.reduce((max, x) => Math.max(max, x.order + 1), 0)
    patch.brickGroupId = undefined // Koppelung gilt nur am alten Tag
    if (w.planId) patch.weekId = (await weekFor(w.planId, input.date))?.id
  }
  await db.workouts.update(id, patch)
}

export async function deleteWorkout(id: string) {
  await db.workouts.delete(id)
}

export type MoveResult = { ok: true; moved: number } | { ok: false; reason: string }

/**
 * Einheit auf einen anderen Tag verschieben (Wochenansicht, Drag & Drop).
 * Koppeltrainings (gleiche brickGroupId) wandern gemeinsam und bleiben gekoppelt.
 * Erledigte Einheiten bleiben, wo sie sind – das Datum ist dann echt.
 */
export async function moveWorkout(id: string, date: string): Promise<MoveResult> {
  const w = await db.workouts.get(id)
  if (!w) return { ok: false, reason: 'Einheit nicht gefunden.' }
  if (w.date === date) return { ok: true, moved: 0 }
  if (w.status === 'done') return { ok: false, reason: 'Erledigte Einheiten lassen sich nicht verschieben.' }

  const group = w.brickGroupId
    ? (await db.workouts.where('brickGroupId').equals(w.brickGroupId).toArray()).filter((x) => x.date === w.date)
    : [w]
  if (group.some((x) => x.status === 'done')) return { ok: false, reason: 'Ein Teil dieses Koppeltrainings ist schon erledigt.' }

  let weekId: string | undefined
  if (w.planId) {
    weekId = (await weekFor(w.planId, date))?.id
    if (!weekId) return { ok: false, reason: 'Dieser Tag liegt außerhalb des Plans.' }
  }

  const now = nowIso()
  await db.transaction('rw', db.workouts, async () => {
    const sameDay = await db.workouts.where('date').equals(date).toArray()
    let order = sameDay.reduce((max, x) => Math.max(max, x.order + 1), 0)
    for (const x of group.sort((a, b) => a.order - b.order)) {
      await db.workouts.update(x.id, { date, order: order++, weekId: x.planId ? weekId : undefined, updatedAt: now })
    }
  })
  return { ok: true, moved: group.length }
}
