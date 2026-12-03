import { addDays, startOfWeek } from './dates'
import { plannedTotals } from './workout'
import type { Sport, Workout } from '../types'

/**
 * Auswertungen fürs Dashboard. Reine Rechenfunktionen ohne Datenbank –
 * sie bekommen die Einheiten und liefern fertige Zahlen für Diagramme und Kacheln.
 */

/** Sportarten im Diagramm. Reihenfolge so gewählt, dass benachbarte Farben auch bei Farbschwäche unterscheidbar sind. */
export const CHART_SPORTS = ['swim', 'bike', 'strength', 'run', 'other'] as const
export type ChartSport = (typeof CHART_SPORTS)[number]

/** Zählt eine Einheit für den Plan? (keine Ruhetage, keine optionalen, nur Einheiten aus einem Plan) */
export const countsForPlan = (w: Workout) => !!w.planId && w.sport !== 'rest' && !w.optional

/** Tatsächlich trainierte Minuten einer erledigten Einheit. */
export const doneMinutes = (w: Workout) => (w.status === 'done' ? (w.result?.durationMin ?? plannedTotals(w).durationMin ?? 0) : 0)

/** Geplante Minuten (ohne variable Einheiten wie Gruppenläufe). */
export const plannedMinutes = (w: Workout) => (countsForPlan(w) && !w.durationVariable ? (plannedTotals(w).durationMin ?? 0) : 0)

export interface WeekStat {
  /** Montag der Woche */
  week: string
  /** Trainierte Stunden je Sportart */
  hours: Record<ChartSport, number>
  doneHours: number
  plannedHours: number
  /** Anteil erledigter Plan-Einheiten in % – null, wenn in der Woche nichts geplant war */
  fulfillment: number | null
  planned: number
  done: number
}

/** Statistik der letzten `count` Wochen (inkl. der aktuellen). Nur Einheiten bis heute zählen für die Erfüllung. */
export function weekStats(workouts: Workout[], today: string, count: number): WeekStat[] {
  const first = addDays(startOfWeek(today), -(count - 1) * 7)
  const weeks = Array.from({ length: count }, (_, i) => addDays(first, i * 7))
  const byWeek = new Map<string, Workout[]>(weeks.map((w) => [w, []]))
  for (const w of workouts) byWeek.get(startOfWeek(w.date))?.push(w)

  return weeks.map((week) => {
    const list = byWeek.get(week)!
    const hours = Object.fromEntries(CHART_SPORTS.map((s) => [s, 0])) as Record<ChartSport, number>
    for (const w of list) {
      if (w.sport === 'rest') continue
      hours[w.sport as ChartSport] += doneMinutes(w) / 60
    }
    const due = list.filter((w) => countsForPlan(w) && w.date <= today)
    const done = due.filter((w) => w.status === 'done').length
    return {
      week,
      hours,
      doneHours: Object.values(hours).reduce((a, b) => a + b, 0),
      plannedHours: list.reduce((a, w) => a + plannedMinutes(w), 0) / 60,
      fulfillment: due.length ? Math.round((done / due.length) * 100) : null,
      planned: due.length,
      done,
    }
  })
}

/**
 * Serie: wie viele Plan-Einheiten zuletzt **ohne Unterbrechung** erledigt wurden.
 * Eine ausgelassene oder verpasste Einheit beendet die Serie. Heute noch offene Einheiten zählen nicht dagegen.
 */
export function streaks(workouts: Workout[], today: string): { current: number; best: number } {
  const relevant = workouts
    .filter((w) => countsForPlan(w) && w.date <= today && !(w.date === today && w.status === 'planned'))
    .sort((a, b) => a.date.localeCompare(b.date) || a.order - b.order)
  let run = 0
  let best = 0
  for (const w of relevant) {
    run = w.status === 'done' ? run + 1 : 0
    best = Math.max(best, run)
  }
  return { current: run, best }
}

export interface PacePoint {
  date: string
  title: string
  /** Sekunden pro km */
  pace: number
  km: number
  avgHr?: number
}

/** Lauf-Pace aller erledigten Läufe ab 2 km mit Dauer und Distanz, ab `from`. */
export function runPaces(workouts: Workout[], from: string): PacePoint[] {
  return workouts
    .filter((w) => w.sport === 'run' && w.status === 'done' && w.date >= from)
    .flatMap((w) => {
      const min = w.result?.durationMin
      const m = w.result?.distanceM
      if (!min || !m || m < 2000) return []
      const pace = (min * 60) / (m / 1000)
      // Unplausible Werte (z. B. Tippfehler) weglassen: schneller als 2:30 oder langsamer als 12:00 min/km
      if (pace < 150 || pace > 720) return []
      return [{ date: w.date, title: w.title, pace: Math.round(pace), km: m / 1000, avgHr: w.result?.avgHr }]
    })
    .sort((a, b) => a.date.localeCompare(b.date))
}

/** Sekunden → „5:12“ */
export function paceText(sec: number): string {
  return `${Math.floor(sec / 60)}:${String(Math.round(sec % 60)).padStart(2, '0')}`
}

/** Stunden → „4:30 h“ bzw. „45 min“ */
export function hoursText(h: number): string {
  const min = Math.round(h * 60)
  if (min < 60) return `${min} min`
  return `${Math.floor(min / 60)}:${String(min % 60).padStart(2, '0')} h`
}

export const SPORT_NAME: Record<Exclude<Sport, 'rest'>, string> = {
  swim: 'Schwimmen',
  bike: 'Rad',
  run: 'Laufen',
  strength: 'Kraft',
  other: 'Sonstiges',
}
