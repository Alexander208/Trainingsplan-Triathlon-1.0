import { db } from '../db/db'
import { newId } from '../lib/id'
import { plannedTotals } from '../lib/workout'
import type { Sport, Workout, WorkoutResult } from '../types'

/**
 * Gemeinsame Zuordnung für alle Quellen (Strava, Garmin-Datei):
 * Ein absolviertes Training hakt die passende geplante Einheit ab
 * (gleicher Tag + gleiche Sportart, bei mehreren die mit der ähnlichsten Dauer).
 * Passt keine, wird es als „ungeplant“ eingetragen.
 */

export interface ExternalActivity {
  source: 'strava' | 'garmin'
  /** Eindeutig innerhalb der Quelle – verhindert doppelten Import. */
  id: string
  name: string
  sport: Sport
  /** "JJJJ-MM-TT" (Ortszeit) */
  date: string
  /** Startzeit "HH:MM", falls bekannt – für die Reihenfolge am Tag */
  time?: string
  durationSec: number
  distanceM?: number
  avgHr?: number
  maxHr?: number
}

export type Decision =
  | { kind: 'match'; activity: ExternalActivity; workout: Workout }
  | { kind: 'new'; activity: ExternalActivity }
  | { kind: 'known'; activity: ExternalActivity; reason: 'same-id' | 'same-training' }

export interface ApplySummary {
  matched: number
  created: number
  known: number
}

const SOURCE_LABEL = { strava: 'Strava', garmin: 'Garmin' }

/** Gleiches Training schon da (z. B. über Strava übernommen)? Gleicher Tag, Sportart, Dauer ±3 min. */
function sameTraining(w: Workout, a: ExternalActivity): boolean {
  const d = w.result?.durationMin
  return w.status === 'done' && w.date === a.date && w.sport === a.sport && d != null && Math.abs(d - a.durationSec / 60) <= 3
}

/** Entscheidet für jede Aktivität, was passieren würde – ohne etwas zu speichern (für die Vorschau). */
function decide(activities: ExternalActivity[], candidates: Workout[]): Decision[] {
  const pool = candidates.map((w) => ({ ...w }))
  const known = new Set(pool.filter((w) => w.external).map((w) => `${w.external!.source}:${w.external!.id}`))
  const decisions: Decision[] = []

  // Älteste zuerst, damit z. B. bei Koppeltraining Rad vor Lauf zugeordnet wird
  const sorted = [...activities].sort((x, y) => `${x.date} ${x.time ?? ''}`.localeCompare(`${y.date} ${y.time ?? ''}`))
  for (const a of sorted) {
    const key = `${a.source}:${a.id}`
    if (known.has(key)) {
      decisions.push({ kind: 'known', activity: a, reason: 'same-id' })
      continue
    }
    known.add(key)
    if (pool.some((w) => sameTraining(w, a))) {
      decisions.push({ kind: 'known', activity: a, reason: 'same-training' })
      continue
    }
    const min = Math.round(a.durationSec / 60)
    const target = pool
      .filter((w) => w.date === a.date && w.sport === a.sport && w.status === 'planned')
      .sort((x, y) => {
        const dx = Math.abs((plannedTotals(x).durationMin ?? min) - min)
        const dy = Math.abs((plannedTotals(y).durationMin ?? min) - min)
        return dx - dy || x.order - y.order
      })[0]
    if (target) {
      decisions.push({ kind: 'match', activity: a, workout: { ...target } })
      target.status = 'done' // nicht zweimal derselben Einheit zuordnen
      target.result = { durationMin: min, completedAt: '' }
    } else {
      decisions.push({ kind: 'new', activity: a })
      pool.push({ id: '', date: a.date, sport: a.sport, status: 'done', result: { durationMin: min, completedAt: '' } } as Workout)
    }
  }
  return decisions
}

async function candidatesFor(activities: ExternalActivity[]): Promise<Workout[]> {
  if (!activities.length) return []
  const dates = activities.map((a) => a.date).sort()
  return db.workouts.where('date').between(dates[0], dates[dates.length - 1], true, true).toArray()
}

/** Vorschau: Was würde der Import tun? */
export async function previewActivities(activities: ExternalActivity[]): Promise<Decision[]> {
  return decide(activities, await candidatesFor(activities))
}

function resultOf(a: ExternalActivity, now: string): WorkoutResult {
  return {
    durationMin: Math.round(a.durationSec / 60),
    distanceM: a.distanceM && a.distanceM > 0 ? Math.round(a.distanceM) : undefined,
    avgHr: a.avgHr ? Math.round(a.avgHr) : undefined,
    maxHr: a.maxHr ? Math.round(a.maxHr) : undefined,
    completedAt: now,
  }
}

/** Übernimmt die Aktivitäten: passende Einheiten abhaken, Rest als „ungeplant“ eintragen. */
export async function applyExternalActivities(activities: ExternalActivity[]): Promise<ApplySummary> {
  const summary: ApplySummary = { matched: 0, created: 0, known: 0 }
  if (!activities.length) return summary
  const now = new Date().toISOString()

  await db.transaction('rw', db.workouts, async () => {
    const candidates = await candidatesFor(activities)
    const nextOrder = new Map<string, number>()
    for (const w of candidates) nextOrder.set(w.date, Math.max(nextOrder.get(w.date) ?? 0, w.order + 1))

    for (const d of decide(activities, candidates)) {
      const a = d.activity
      if (d.kind === 'known') {
        summary.known++
      } else if (d.kind === 'match') {
        await db.workouts.update(d.workout.id, {
          status: 'done',
          // Gefühl und Notiz, falls schon eingetragen, bleiben erhalten
          result: { ...resultOf(a, now), feeling: d.workout.result?.feeling, note: d.workout.result?.note },
          external: { source: a.source, id: a.id },
          updatedAt: now,
        })
        summary.matched++
      } else {
        const order = nextOrder.get(a.date) ?? 0
        nextOrder.set(a.date, order + 1)
        await db.workouts.add({
          id: newId(),
          createdAt: now,
          updatedAt: now,
          date: a.date,
          order,
          sport: a.sport,
          title: a.name || `${SOURCE_LABEL[a.source]}-Aktivität`,
          steps: [],
          exercises: [],
          tags: [SOURCE_LABEL[a.source], 'ungeplant'],
          status: 'done',
          result: resultOf(a, now),
          external: { source: a.source, id: a.id },
        })
        summary.created++
      }
    }
  })
  return summary
}
