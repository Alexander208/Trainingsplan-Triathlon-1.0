import type { Sport } from '../types'
import type { ExternalActivity } from './activities'

/**
 * Liest die Datei „Activities.csv“ aus Garmin Connect
 * (connect.garmin.com → Aktivitäten → Alle Aktivitäten → „CSV exportieren“).
 *
 * Garmin benennt die Spalten je nach Sprache unterschiedlich (Englisch/Deutsch)
 * und schreibt Zahlen mal mit Punkt, mal mit Komma – deshalb wird hier großzügig erkannt.
 */

export interface GarminParseResult {
  activities: ExternalActivity[]
  /** Zeilen, die nicht gelesen werden konnten (Zeilennummer + Grund) */
  skipped: { line: number; reason: string }[]
  /** Fehlt eine Pflichtspalte, ist die Datei vermutlich keine Garmin-Aktivitätenliste. */
  error?: string
}

// ---------------------------------------------------------------------------
// CSV zerlegen (mit Anführungszeichen, Kommas/Zeilenumbrüchen in Feldern)

export function parseCsv(text: string): string[][] {
  const src = text.replace(/^﻿/, '') // Byte-Order-Mark entfernen
  const firstLine = src.slice(0, src.indexOf('\n') >>> 0)
  const delim = (firstLine.match(/;/g)?.length ?? 0) > (firstLine.match(/,/g)?.length ?? 0) ? ';' : ','
  const rows: string[][] = []
  let row: string[] = []
  let field = ''
  let quoted = false
  for (let i = 0; i < src.length; i++) {
    const ch = src[i]
    if (quoted) {
      if (ch === '"' && src[i + 1] === '"') {
        field += '"'
        i++
      } else if (ch === '"') quoted = false
      else field += ch
    } else if (ch === '"') quoted = true
    else if (ch === delim) {
      row.push(field)
      field = ''
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && src[i + 1] === '\n') i++
      row.push(field)
      if (row.some((f) => f.trim())) rows.push(row)
      row = []
      field = ''
    } else field += ch
  }
  row.push(field)
  if (row.some((f) => f.trim())) rows.push(row)
  return rows
}

// ---------------------------------------------------------------------------
// Werte lesen

/**
 * Zahl aus Garmin-Text: „10.02“, „10,02“, „1,500“, „1.500“, „1.234,5“.
 * Regel: Kommen Punkt und Komma vor, ist das letzte Zeichen das Dezimalzeichen.
 * Kommt nur eins vor und folgen genau 3 Ziffern, ist es ein Tausenderpunkt (Garmin zeigt km mit 2 Nachkommastellen).
 */
export function parseNumber(raw?: string): number | undefined {
  const t = raw?.trim().replace(/\s/g, '')
  if (!t || t === '--' || t === '-') return undefined
  let s = t.replace(/[^\d.,-]/g, '')
  const lastDot = s.lastIndexOf('.')
  const lastComma = s.lastIndexOf(',')
  if (lastDot >= 0 && lastComma >= 0) {
    const dec = lastDot > lastComma ? '.' : ','
    s = s.split(dec === '.' ? ',' : '.').join('').replace(dec, '.')
  } else {
    const sep = lastDot >= 0 ? '.' : lastComma >= 0 ? ',' : ''
    if (sep) {
      const parts = s.split(sep)
      const thousands = parts.length > 2 || parts[parts.length - 1].length === 3
      s = thousands ? parts.join('') : parts.join('.')
    }
  }
  const n = Number(s)
  return Number.isFinite(n) ? n : undefined
}

/** Dauer „01:02:33“, „45:12“, „00:45:12.3“, „1:02:33,4“ → Sekunden */
export function parseDurationSec(raw?: string): number | undefined {
  const t = raw?.trim()
  if (!t || t === '--') return undefined
  const parts = t.split(':').map((p) => Number(p.replace(',', '.')))
  if (parts.some((n) => !Number.isFinite(n))) return undefined
  const sec = parts.reduce((acc, n) => acc * 60 + n, 0)
  return sec > 0 ? Math.round(sec) : undefined
}

/** Datum „2026-11-26 18:05:00“, „26.11.2026 18:05“, „11/26/2026 6:05 PM“ → { date, time } */
export function parseDateTime(raw?: string): { date: string; time?: string } | undefined {
  const t = raw?.trim()
  if (!t) return undefined
  const pad = (n: string | number) => String(n).padStart(2, '0')
  let m = t.match(/^(\d{4})-(\d{1,2})-(\d{1,2})(?:[ T](\d{1,2}):(\d{2}))?/)
  if (m) return { date: `${m[1]}-${pad(m[2])}-${pad(m[3])}`, time: m[4] ? `${pad(m[4])}:${m[5]}` : undefined }
  m = t.match(/^(\d{1,2})\.(\d{1,2})\.(\d{4})(?:,?\s+(\d{1,2}):(\d{2}))?/)
  if (m) return { date: `${m[3]}-${pad(m[2])}-${pad(m[1])}`, time: m[4] ? `${pad(m[4])}:${m[5]}` : undefined }
  m = t.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})(?:,?\s+(\d{1,2}):(\d{2})\s*(AM|PM)?)?/i)
  if (m) {
    let h = m[4] ? Number(m[4]) : undefined
    if (h != null && m[6]?.toUpperCase() === 'PM' && h < 12) h += 12
    if (h != null && m[6]?.toUpperCase() === 'AM' && h === 12) h = 0
    return { date: `${m[3]}-${pad(m[1])}-${pad(m[2])}`, time: h != null ? `${pad(h)}:${m[5]}` : undefined }
  }
  return undefined
}

/** Garmin-Aktivitätstyp (Englisch oder Deutsch) → TriPlan-Sportart */
export function mapGarminType(raw: string): Sport {
  const t = raw.toLowerCase()
  if (/schwimm|swim/.test(t)) return 'swim'
  if (/ski|langlauf/.test(t)) return 'other' // „Skilanglauf“ ist kein Laufen
  if (/lauf|run|jog/.test(t)) return 'run' // Laufen, Laufband, Trail Running
  if (/rad|cycl|bik|ride/.test(t)) return 'bike' // Radfahren, Indoor-Radfahren, Mountainbike, Virtual Ride
  if (/kraft|strength|hiit|crossfit/.test(t)) return 'strength'
  return 'other'
}

// ---------------------------------------------------------------------------
// Spalten finden

const norm = (s: string) =>
  s
    .toLowerCase()
    .replace(/ø/g, 'avg ')
    .replace(/[^a-zäöüß0-9]+/g, ' ')
    .trim()

function findColumn(header: string[], tests: ((h: string) => boolean)[]): number {
  const h = header.map(norm)
  for (const test of tests) {
    const i = h.findIndex(test)
    if (i >= 0) return i
  }
  return -1
}

const isHr = (h: string) => /\b(hr|hf)\b|herzfrequenz|heart rate|puls/.test(h)

export function parseGarminCsv(text: string): GarminParseResult {
  const rows = parseCsv(text)
  if (rows.length < 2) return { activities: [], skipped: [], error: 'Die Datei ist leer.' }
  const header = rows[0]
  const col = {
    type: findColumn(header, [(h) => h === 'activity type' || h === 'aktivitätstyp' || h === 'aktivitätsart', (h) => /activity type|aktivitäts ?(typ|art)|sportart/.test(h)]),
    date: findColumn(header, [(h) => h === 'date' || h === 'datum', (h) => /^(start|startzeit|start time)$/.test(h)]),
    title: findColumn(header, [(h) => h === 'title' || h === 'titel' || h === 'name']),
    distance: findColumn(header, [(h) => h === 'distance' || h === 'distanz' || h === 'strecke', (h) => /^(distance|distanz|strecke)\b/.test(h)]),
    time: findColumn(header, [
      (h) => h === 'time' || h === 'zeit' || h === 'dauer',
      (h) => /moving time|bewegungszeit/.test(h),
      (h) => /elapsed time|verstrichene zeit|gesamtzeit/.test(h),
    ]),
    avgHr: findColumn(header, [(h) => isHr(h) && /\b(avg|durchschn|durchschnittl|mittl)/.test(h)]),
    maxHr: findColumn(header, [(h) => isHr(h) && /\bmax/.test(h)]),
  }
  const missing = [
    col.type < 0 && 'Aktivitätstyp',
    col.date < 0 && 'Datum',
    col.time < 0 && 'Zeit',
  ].filter(Boolean)
  if (missing.length) {
    return {
      activities: [],
      skipped: [],
      error: `Das sieht nicht nach der Garmin-Aktivitätenliste aus – es fehlt die Spalte ${missing.join(', ')}.`,
    }
  }

  const activities: ExternalActivity[] = []
  const skipped: GarminParseResult['skipped'] = []
  rows.slice(1).forEach((r, idx) => {
    const line = idx + 2
    const when = parseDateTime(r[col.date])
    const durationSec = parseDurationSec(r[col.time])
    if (!when) return skipped.push({ line, reason: 'Datum nicht lesbar' })
    if (!durationSec) return skipped.push({ line, reason: 'Dauer fehlt' })
    const typeText = r[col.type]?.trim() ?? ''
    const sport = mapGarminType(typeText)
    // Distanz: Schwimmen in Metern, sonst in km (Garmin-Standard). Unplausible Werte werden passend umgerechnet.
    let distanceM: number | undefined
    const d = col.distance >= 0 ? parseNumber(r[col.distance]) : undefined
    if (d && d > 0) {
      if (sport === 'swim') distanceM = d < 20 ? d * 1000 : d
      else distanceM = d > 500 ? d : d * 1000
    }
    const hr = (i: number) => {
      const n = i >= 0 ? parseNumber(r[i]) : undefined
      return n && n >= 30 && n <= 240 ? Math.round(n) : undefined
    }
    const title = (col.title >= 0 ? r[col.title]?.trim() : '') || typeText || 'Garmin-Aktivität'
    activities.push({
      source: 'garmin',
      // Garmin-CSV hat keine ID – Startzeit + Typ + Dauer sind eindeutig genug
      id: `${when.date} ${when.time ?? ''}|${typeText}|${durationSec}`,
      name: title,
      sport,
      date: when.date,
      time: when.time,
      durationSec,
      distanceM: distanceM && Math.round(distanceM),
      avgHr: hr(col.avgHr),
      maxHr: hr(col.maxHr),
    })
  })
  return { activities, skipped }
}
