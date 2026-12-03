import { newId } from './id'
import type { RepeatStep, SegmentStep, Sport, StepKind, StrengthExercise } from '../types'

/** Farbbalken je Abschnittsart. */
export const KIND_BAR: Record<StepKind, string> = {
  warmup: 'bg-sky-400',
  work: 'bg-amber-500',
  recovery: 'bg-emerald-400',
  cooldown: 'bg-sky-400',
  drill: 'bg-violet-400',
}

export const STEP_KINDS: StepKind[] = ['warmup', 'work', 'recovery', 'drill', 'cooldown']

/** Name einer Abschnittsart passend zur Sportart (Einlaufen / Einrollen / Einschwimmen …). */
export function kindLabel(kind: StepKind, sport?: Sport): string {
  if (kind === 'warmup') return sport === 'swim' ? 'Einschwimmen' : sport === 'bike' ? 'Einrollen' : sport === 'run' ? 'Einlaufen' : 'Aufwärmen'
  if (kind === 'cooldown') return sport === 'swim' ? 'Ausschwimmen' : sport === 'bike' ? 'Ausrollen' : sport === 'run' ? 'Auslaufen' : 'Cool-down'
  return { work: 'Belastung', recovery: 'Erholung', drill: 'Technik' }[kind]
}

/**
 * Zeit-Eingabe → Sekunden.
 * `defaultUnit` gilt für eine reine Zahl: „15“ = 15 min (bzw. 15 s bei Pausen).
 * Immer erlaubt: „1:30“ (min:s), „1:05:00“ (h:min:s), „45 s“, „20 min“, „1,5 h“.
 */
export function parseDuration(text: string, defaultUnit: 'min' | 's' = 'min'): number | undefined {
  const t = text.trim().toLowerCase().replace(',', '.')
  if (!t) return undefined
  const parts = t.split(':')
  if (parts.length > 1) {
    const nums = parts.map(Number)
    if (nums.some((n) => !Number.isFinite(n))) return undefined
    const sec = nums.reduce((acc, n) => acc * 60 + n, 0)
    return sec > 0 ? Math.round(sec) : undefined
  }
  const m = t.match(/^(\d+(?:\.\d+)?)\s*(h|std|min|m|s|sek|sec)?$/)
  if (!m) return undefined
  const n = parseFloat(m[1])
  const unit = m[2] ?? defaultUnit
  const sec = unit === 'h' || unit === 'std' ? n * 3600 : unit === 'min' || unit === 'm' ? n * 60 : n
  return sec > 0 ? Math.round(sec) : undefined
}

/** Sekunden → Text fürs Eingabefeld (Gegenstück zu `parseDuration`). */
export function durationText(sec: number | undefined, defaultUnit: 'min' | 's' = 'min'): string {
  if (!sec) return ''
  if (defaultUnit === 's' && sec < 60) return String(sec)
  if (sec < 60) return `${sec} s`
  if (sec % 60 === 0) return defaultUnit === 'min' ? String(sec / 60) : `${sec / 60} min`
  return `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`
}

/**
 * Distanz-Eingabe → Meter. „400 m“, „5 km“, „0,4 km“.
 * Reine Zahl: beim Schwimmen immer Meter, sonst unter 100 = km (z. B. „12“), ab 100 = m (z. B. „400“).
 */
export function parseDistance(text: string, sport: Sport): number | undefined {
  const t = text.trim().toLowerCase().replace(',', '.')
  if (!t) return undefined
  const m = t.match(/^(\d+(?:\.\d+)?)\s*(km|m)?$/)
  if (!m) return undefined
  const n = parseFloat(m[1])
  const unit = m[2] ?? (sport === 'swim' || n >= 100 ? 'm' : 'km')
  const meters = unit === 'km' ? n * 1000 : n
  return meters > 0 ? Math.round(meters) : undefined
}

/** Meter → Text fürs Eingabefeld, immer mit Einheit (außer beim Schwimmen). */
export function distanceText(m: number | undefined, sport: Sport): string {
  if (!m) return ''
  if (sport === 'swim') return String(m)
  if (m >= 1000) return `${String(m / 1000).replace('.', ',')} km`
  return `${m} m`
}

export function newSegment(kind: StepKind): SegmentStep {
  return { id: newId(), kind }
}

export function newRepeat(): RepeatStep {
  return { id: newId(), kind: 'repeat', times: 4, steps: [newSegment('work'), newSegment('recovery')] }
}

export function newExercise(): StrengthExercise {
  return { id: newId(), name: '' }
}

/** Element in einer Liste um eine Position nach oben (-1) oder unten (+1) schieben. */
export function move<T>(list: T[], index: number, dir: -1 | 1): T[] {
  const to = index + dir
  if (to < 0 || to >= list.length) return list
  const copy = [...list]
  ;[copy[index], copy[to]] = [copy[to], copy[index]]
  return copy
}
