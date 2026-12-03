import type { Settings, Sport, Zone, ZoneRange } from '../types'

/**
 * Herzfrequenz-Zonen (5 Zonen).
 *
 * Aus dem Schwellenpuls (LTHR) nach Joe Friel – getrennt für Laufen und Rad,
 * weil der Puls auf dem Rad meist 5–10 Schläge niedriger liegt:
 *   Laufen: Z1 < 85 %, Z2 85–89 %, Z3 90–94 %, Z4 95–99 %, Z5 ≥ 100 %
 *   Rad:    Z1 < 81 %, Z2 81–89 %, Z3 90–93 %, Z4 94–99 %, Z5 ≥ 100 %
 *
 * Ohne Schwellenpuls ersatzweise aus dem Maximalpuls:
 *   Z1 50–60 %, Z2 60–70 %, Z3 70–80 %, Z4 80–90 %, Z5 90–100 %
 */

export type ZoneSport = 'run' | 'bike' | 'swim'

const LTHR_PCT: Record<'run' | 'bike', number[]> = {
  // Untergrenzen von Z2 … Z5 in Prozent vom Schwellenpuls
  run: [85, 90, 95, 100],
  bike: [81, 90, 94, 100],
}

const MAXHR_PCT = [50, 60, 70, 80, 90] // Untergrenzen von Z1 … Z5

/** Zonen aus dem Schwellenpuls. Z1 beginnt bei 0 (= „unter …“), Z5 endet bei 106 %. */
export function zonesFromThreshold(lthr: number, sport: 'run' | 'bike'): ZoneRange[] {
  const lows = [0, ...LTHR_PCT[sport].map((p) => Math.round((lthr * p) / 100))]
  const top = Math.round(lthr * 1.06)
  return lows.map((min, i) => ({ zone: (i + 1) as Zone, min, max: (i < 4 ? lows[i + 1] : top + 1) - 1 }))
}

/** Zonen aus dem Maximalpuls (wenn noch kein Schwellentest gemacht wurde). */
export function zonesFromMaxHr(maxHr: number): ZoneRange[] {
  const lows = MAXHR_PCT.map((p) => Math.round((maxHr * p) / 100))
  return lows.map((min, i) => ({ zone: (i + 1) as Zone, min, max: (i < 4 ? lows[i + 1] : maxHr + 1) - 1 }))
}

/** Text einer Zone: „unter 148“, „148–155“. */
export function zoneText(r: ZoneRange): string {
  return r.min <= 0 ? `unter ${r.max + 1}` : `${r.min}–${r.max}`
}

/** Welche Zonen gelten für eine Sportart? Schwimmen nutzt eigene Zonen, sonst die vom Laufen. */
export function zonesFor(settings: Settings | undefined, sport: Sport): ZoneRange[] | undefined {
  const z = settings?.hrZones
  if (!z) return undefined
  if (sport === 'bike') return z.bike?.length ? z.bike : undefined
  if (sport === 'swim') return z.swim?.length ? z.swim : undefined
  if (sport === 'run' || sport === 'other') return z.run?.length ? z.run : undefined
  return undefined
}

/** Pulsbereich einer Zone als Text, z. B. „Z2 · 148–155 bpm“ – oder nur „Z2“, wenn keine Zonen hinterlegt sind. */
export function zoneLabel(zone: Zone, ranges?: ZoneRange[]): string {
  const r = ranges?.find((x) => x.zone === zone)
  return r ? `Z${zone} · ${zoneText(r)} bpm` : `Z${zone}`
}

/** Liest eine Pulszahl aus einem Testergebnis wie „168“ oder „168 bpm“ (keine Zeiten wie „38:20“). */
export function hrFromTestValue(v?: string): number | undefined {
  if (!v || v.includes(':')) return undefined
  const m = v.match(/\b(\d{2,3})\b/)
  const n = m ? Number(m[1]) : NaN
  return n >= 100 && n <= 220 ? n : undefined
}
