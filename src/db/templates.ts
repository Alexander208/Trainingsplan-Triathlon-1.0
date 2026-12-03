import { db } from './db'
import { newId } from '../lib/id'
import type { BaseRecord, SegmentStep, StrengthExercise, WorkoutStep, WorkoutTemplate } from '../types'

/**
 * Vorlagen = häufige Einheiten zum Wiederverwenden (z. B. „Schwellenlauf 4×6′“).
 * Beim Planen einer neuen Einheit kann man eine Vorlage wählen – alle Felder werden übernommen.
 */

export type TemplateInput = Omit<WorkoutTemplate, keyof BaseRecord>

/** Neue IDs für Abschnitte/Übungen – damit Einheit und Vorlage sich nicht gegenseitig beeinflussen. */
export function cloneSteps(steps: WorkoutStep[]): WorkoutStep[] {
  return steps.map((s) =>
    s.kind === 'repeat' ? { ...s, id: newId(), steps: s.steps.map((c) => ({ ...c, id: newId() })) } : { ...s, id: newId() },
  )
}
export function cloneExercises(list: StrengthExercise[]): StrengthExercise[] {
  return list.map((e) => ({ ...e, id: newId() }))
}

export async function saveTemplate(input: TemplateInput): Promise<string> {
  const now = new Date().toISOString()
  const id = newId()
  await db.templates.add({ ...input, steps: cloneSteps(input.steps), exercises: cloneExercises(input.exercises), id, createdAt: now, updatedAt: now })
  return id
}

export async function updateTemplate(id: string, input: TemplateInput): Promise<void> {
  await db.templates.update(id, { ...input, updatedAt: new Date().toISOString() })
}

export async function deleteTemplate(id: string): Promise<void> {
  await db.templates.delete(id)
}

// ---------------------------------------------------------------------------
// Beispiel-Vorlagen (allgemein, keine persönlichen Daten)

const seg = (kind: SegmentStep['kind'], min: number | undefined, extra: Partial<SegmentStep> = {}): SegmentStep => ({
  id: '',
  kind,
  durationSec: min != null ? min * 60 : undefined,
  ...extra,
})
const ex = (name: string, sets: number, reps?: number, extra: Partial<StrengthExercise> = {}): StrengthExercise => ({ id: '', name, sets, reps, ...extra })

export const DEFAULT_TEMPLATES: TemplateInput[] = [
  {
    sport: 'run',
    title: 'Grundlagenlauf',
    zone: 2,
    target: 'locker, Unterhaltung möglich',
    steps: [seg('warmup', 10, { zone: 1 }), seg('work', 45, { zone: 2 }), seg('cooldown', 5, { zone: 1 })],
    exercises: [],
  },
  {
    sport: 'run',
    title: 'Schwellenlauf 4×6′',
    zone: 4,
    steps: [
      seg('warmup', 15, { zone: 2 }),
      { id: '', kind: 'repeat', times: 4, steps: [seg('work', 6, { zone: 4 }), seg('recovery', 3, { zone: 1, label: 'locker traben' })] },
      seg('cooldown', 10, { zone: 1 }),
    ],
    exercises: [],
  },
  {
    sport: 'run',
    title: 'Koppellauf',
    zone: 2,
    description: 'Direkt nach dem Rad, ohne lange Pause.',
    target: 'erste 5′ bewusst ruhig',
    steps: [seg('work', 15, { zone: 2 })],
    exercises: [],
  },
  {
    sport: 'bike',
    title: 'Rad Grundlage',
    zone: 2,
    badWeather: 'Rolle, 60′ statt 90′',
    steps: [seg('warmup', 15, { zone: 1 }), seg('work', 70, { zone: 2, cadence: '85–95' }), seg('cooldown', 5, { zone: 1 })],
    exercises: [],
  },
  {
    sport: 'bike',
    title: 'Rad Intervalle 3×10′',
    zone: 4,
    steps: [
      seg('warmup', 15, { zone: 2 }),
      { id: '', kind: 'repeat', times: 3, steps: [seg('work', 10, { zone: 4, cadence: '85–90' }), seg('recovery', 5, { zone: 1 })] },
      seg('cooldown', 10, { zone: 1 }),
    ],
    exercises: [],
  },
  {
    sport: 'swim',
    title: 'Schwimmen Technik',
    steps: [
      { id: '', kind: 'warmup', distanceM: 300, label: 'locker einschwimmen' },
      { id: '', kind: 'repeat', times: 6, steps: [{ id: '', kind: 'drill', distanceM: 50, label: 'Technikübung', restSec: 20 }] },
      { id: '', kind: 'repeat', times: 4, steps: [{ id: '', kind: 'work', distanceM: 200, zone: 2, restSec: 30 }] },
      { id: '', kind: 'cooldown', distanceM: 200, label: 'locker' },
    ],
    exercises: [],
  },
  {
    sport: 'strength',
    title: 'Kraft & Stabi',
    plannedDurationMin: 40,
    description: '3 Runden, zwischen den Übungen kurz durchatmen.',
    steps: [],
    exercises: [
      ex('Kniebeugen', 3, 12),
      ex('Ausfallschritte (je Bein)', 3, 10),
      ex('Glute Bridge', 3, 15),
      ex('Liegestütze', 3, 10),
      ex('Unterarmstütz', 3, undefined, { durationSec: 45 }),
      ex('Seitstütz (je Seite)', 3, undefined, { durationSec: 30 }),
    ],
  },
]

/** Fügt die Beispiel-Vorlagen hinzu (nur die, deren Name es noch nicht gibt). */
export async function addDefaultTemplates(): Promise<number> {
  const existing = new Set((await db.templates.toArray()).map((t) => t.title.toLowerCase()))
  const missing = DEFAULT_TEMPLATES.filter((t) => !existing.has(t.title.toLowerCase()))
  for (const t of missing) await saveTemplate(t)
  return missing.length
}
