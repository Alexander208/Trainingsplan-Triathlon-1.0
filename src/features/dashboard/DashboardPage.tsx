import { useMemo, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { Link } from 'react-router-dom'
import { Bar, BarChart, CartesianGrid, ComposedChart, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { Flame, Target, Timer, Trophy } from 'lucide-react'
import { Card } from '../../components/Card'
import { PageHeader } from '../../components/PageHeader'
import { db } from '../../db/db'
import { addDays, formatDate, startOfWeek } from '../../lib/dates'
import { CHART_SPORTS, hoursText, paceText, runPaces, SPORT_NAME, streaks, weekStats, type ChartSport, type WeekStat } from '../../lib/stats'
import { useTheme } from '../../lib/theme'
import { useToday } from '../../lib/useToday'

/**
 * Diagrammfarben – je Modus eigene, geprüfte Stufen (Kontrast zur Fläche, auch bei Rot-Grün-Schwäche
 * unterscheidbar in der Stapel-Reihenfolge Schwimmen, Rad, Kraft, Laufen). „Sonstiges“ ist bewusst grau.
 */
const PALETTE = {
  light: {
    swim: '#2563eb', bike: '#ea580c', strength: '#9333ea', run: '#16a34a', other: '#94a3b8',
    accent: '#0284c7', plan: '#334155', grid: '#e2e8f0', axis: '#64748b', surface: '#ffffff',
  },
  dark: {
    swim: '#3b82f6', bike: '#ea580c', strength: '#a855f7', run: '#16a34a', other: '#64748b',
    accent: '#0ea5e9', plan: '#cbd5e1', grid: '#262b33', axis: '#94a3b8', surface: '#161a22',
  },
}
type Colors = (typeof PALETTE)['light']

const RANGES = [4, 12, 26] as const
type Range = (typeof RANGES)[number]
const RANGE_KEY = 'dashboard-range'

function readRange(): Range {
  try {
    const v = Number(localStorage.getItem(RANGE_KEY))
    return (RANGES as readonly number[]).includes(v) ? (v as Range) : 12
  } catch {
    return 12
  }
}

const weekLabel = (d: string) => formatDate(d, { day: 'numeric', month: 'numeric' })

// ---------------------------------------------------------------------------

function Tile({ icon: Icon, label, value, sub }: { icon: typeof Timer; label: string; value: string; sub?: string }) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-sm dark:border-white/10 dark:bg-white/5 dark:shadow-none">
      <p className="flex items-center gap-1.5 text-xs font-medium text-slate-500 dark:text-slate-400">
        <Icon size={14} aria-hidden /> {label}
      </p>
      <p className="mt-1 text-2xl font-bold tracking-tight tabular-nums">{value}</p>
      {sub && <p className="text-xs text-slate-500 dark:text-slate-400">{sub}</p>}
    </div>
  )
}

function ChartCard({ title, sub, children }: { title: string; sub?: string; children: React.ReactNode }) {
  return (
    <Card className="mt-4">
      <h2 className="font-semibold">{title}</h2>
      {sub && <p className="text-sm text-slate-500 dark:text-slate-400">{sub}</p>}
      <div className="mt-3">{children}</div>
    </Card>
  )
}

/** Gemeinsamer Rahmen für Tooltips (Texte immer in Textfarbe, Farbe nur im Kästchen daneben). */
function TipBox({ title, rows }: { title: string; rows: { color?: string; label: string; value: string; strong?: boolean }[] }) {
  return (
    <div className="min-w-40 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs shadow-lg dark:border-white/10 dark:bg-[#1c222c]">
      <p className="mb-1 font-semibold text-slate-900 dark:text-white">{title}</p>
      {rows.map((r) => (
        <p key={r.label} className={`flex items-center justify-between gap-4 text-slate-600 dark:text-slate-300 ${r.strong ? 'mt-1 font-semibold text-slate-900 dark:text-white' : ''}`}>
          <span className="flex items-center gap-1.5">
            {r.color && <span className="h-2.5 w-2.5 rounded-sm" style={{ background: r.color }} aria-hidden />}
            {r.label}
          </span>
          <span className="tabular-nums">{r.value}</span>
        </p>
      ))}
    </div>
  )
}

function Legend({ items }: { items: { color: string; label: string; line?: boolean }[] }) {
  return (
    <ul className="mb-2 flex flex-wrap gap-x-3 gap-y-1 text-xs text-slate-600 dark:text-slate-300">
      {items.map((i) => (
        <li key={i.label} className="flex items-center gap-1.5">
          {i.line ? (
            <span className="h-0.5 w-3.5 rounded-full" style={{ background: i.color }} aria-hidden />
          ) : (
            <span className="h-2.5 w-2.5 rounded-sm" style={{ background: i.color }} aria-hidden />
          )}
          {i.label}
        </li>
      ))}
    </ul>
  )
}

// ---------------------------------------------------------------------------
// Diagramm 1: Wochenumfang je Sportart (gestapelt) + geplanter Umfang als Linie

type VolumeRow = WeekStat & { label: string; top?: ChartSport } & Record<ChartSport, number>

/** Balkenstück mit 2 px Lücke; nur das oberste Stück einer Woche bekommt runde Ecken. */
function Segment(props: { x?: number; y?: number; width?: number; height?: number; fill?: string; dataKey?: unknown; payload?: VolumeRow }) {
  const { x = 0, y = 0, width = 0, height = 0, fill, dataKey, payload } = props
  if (height <= 2) return null
  const h = height - 2
  const isTop = payload?.top === dataKey
  if (!isTop) return <rect x={x} y={y + 2} width={width} height={h} fill={fill} />
  const r = Math.min(4, h, width / 2)
  const yy = y + 2
  return (
    <path
      d={`M${x},${yy + h} V${yy + r} Q${x},${yy} ${x + r},${yy} H${x + width - r} Q${x + width},${yy} ${x + width},${yy + r} V${yy + h} Z`}
      fill={fill}
    />
  )
}

function VolumeChart({ stats, c }: { stats: WeekStat[]; c: Colors }) {
  const used = CHART_SPORTS.filter((s) => stats.some((w) => w.hours[s] > 0))
  const rows: VolumeRow[] = stats.map((w) => ({
    ...w,
    ...w.hours,
    label: weekLabel(w.week),
    top: [...used].reverse().find((s) => w.hours[s] > 0),
  }))
  const hasPlan = stats.some((w) => w.plannedHours > 0)

  return (
    <>
      <Legend
        items={[
          ...used.map((s) => ({ color: c[s], label: SPORT_NAME[s] })),
          ...(hasPlan ? [{ color: c.plan, label: 'Plan', line: true }] : []),
        ]}
      />
      <ResponsiveContainer width="100%" height={220}>
        <ComposedChart data={rows} margin={{ top: 8, right: 4, bottom: 0, left: -16 }}>
          <CartesianGrid vertical={false} stroke={c.grid} />
          <XAxis dataKey="label" tick={{ fill: c.axis, fontSize: 11 }} tickLine={false} axisLine={{ stroke: c.grid }} interval="preserveStartEnd" minTickGap={8} />
          <YAxis tick={{ fill: c.axis, fontSize: 11 }} tickLine={false} axisLine={false} allowDecimals={false} unit=" h" width={48} />
          <Tooltip
            cursor={{ fill: c.grid, opacity: 0.5 }}
            content={({ active, payload }) => {
              const w = active && (payload?.[0]?.payload as VolumeRow | undefined)
              if (!w) return null
              return (
                <TipBox
                  title={`Woche ab ${formatDate(w.week, { day: 'numeric', month: 'short' })}`}
                  rows={[
                    ...used.filter((s) => w.hours[s] > 0).map((s) => ({ color: c[s], label: SPORT_NAME[s], value: hoursText(w.hours[s]) })),
                    { label: 'Gesamt', value: hoursText(w.doneHours), strong: true },
                    ...(w.plannedHours ? [{ label: 'Plan', value: hoursText(w.plannedHours) }] : []),
                  ]}
                />
              )
            }}
          />
          {used.map((s) => (
            <Bar key={s} dataKey={s} stackId="v" fill={c[s]} maxBarSize={24} shape={Segment} isAnimationActive={false} />
          ))}
          {hasPlan && (
            <Line
              dataKey="plannedHours"
              stroke={c.plan}
              strokeWidth={2}
              strokeLinejoin="round"
              strokeLinecap="round"
              dot={{ r: 4, fill: c.plan, stroke: c.surface, strokeWidth: 2 }}
              activeDot={{ r: 5, fill: c.plan, stroke: c.surface, strokeWidth: 2 }}
              isAnimationActive={false}
            />
          )}
        </ComposedChart>
      </ResponsiveContainer>
      <details className="mt-2 text-sm">
        <summary className="cursor-pointer text-xs font-medium text-slate-500 dark:text-slate-400">Als Tabelle anzeigen</summary>
        <div className="mt-2 overflow-x-auto">
          <table className="w-full text-xs tabular-nums">
            <thead className="text-slate-500 dark:text-slate-400">
              <tr>
                <th className="py-1 text-left font-medium">Woche</th>
                {used.map((s) => (
                  <th key={s} className="py-1 text-right font-medium">{SPORT_NAME[s]}</th>
                ))}
                <th className="py-1 text-right font-medium">Gesamt</th>
                <th className="py-1 text-right font-medium">Plan</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-white/5">
              {[...stats].reverse().map((w) => (
                <tr key={w.week}>
                  <td className="py-1">{weekLabel(w.week)}</td>
                  {used.map((s) => (
                    <td key={s} className="py-1 text-right">{w.hours[s] ? hoursText(w.hours[s]) : '–'}</td>
                  ))}
                  <td className="py-1 text-right font-semibold">{w.doneHours ? hoursText(w.doneHours) : '–'}</td>
                  <td className="py-1 text-right">{w.plannedHours ? hoursText(w.plannedHours) : '–'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </>
  )
}

// ---------------------------------------------------------------------------
// Diagramm 2: Planerfüllung je Woche

function FulfillmentChart({ stats, c }: { stats: WeekStat[]; c: Colors }) {
  const rows = stats.map((w) => ({ ...w, label: weekLabel(w.week), value: w.fulfillment }))
  return (
    <ResponsiveContainer width="100%" height={180}>
      <BarChart data={rows} margin={{ top: 8, right: 4, bottom: 0, left: -4 }}>
        <CartesianGrid vertical={false} stroke={c.grid} />
        <XAxis dataKey="label" tick={{ fill: c.axis, fontSize: 11 }} tickLine={false} axisLine={{ stroke: c.grid }} interval="preserveStartEnd" minTickGap={8} />
        <YAxis domain={[0, 100]} ticks={[0, 50, 100]} unit=" %" tick={{ fill: c.axis, fontSize: 11 }} tickLine={false} axisLine={false} width={52} />
        <Tooltip
          cursor={{ fill: c.grid, opacity: 0.5 }}
          content={({ active, payload }) => {
            const w = active && (payload?.[0]?.payload as (typeof rows)[number] | undefined)
            if (!w) return null
            return (
              <TipBox
                title={`Woche ab ${formatDate(w.week, { day: 'numeric', month: 'short' })}`}
                rows={
                  w.fulfillment == null
                    ? [{ label: 'Keine Plan-Einheiten', value: '' }]
                    : [
                        { color: c.accent, label: 'Erfüllt', value: `${w.fulfillment} %`, strong: true },
                        { label: 'Einheiten', value: `${w.done} von ${w.planned}` },
                      ]
                }
              />
            )
          }}
        />
        <Bar dataKey="value" fill={c.accent} maxBarSize={24} radius={[4, 4, 0, 0]} isAnimationActive={false} />
      </BarChart>
    </ResponsiveContainer>
  )
}

// ---------------------------------------------------------------------------
// Diagramm 3: Lauf-Pace im Verlauf

function PaceChart({ points, c }: { points: ReturnType<typeof runPaces>; c: Colors }) {
  if (points.length < 2) {
    return (
      <p className="text-sm text-slate-500 dark:text-slate-400">
        Sobald du mindestens zwei Läufe ab 2 km mit Dauer und Distanz abgehakt hast, siehst du hier deine Pace-Entwicklung.
      </p>
    )
  }
  const rows = points.map((p, i) => ({ ...p, i, label: formatDate(p.date, { day: 'numeric', month: 'numeric' }) }))
  const min = Math.min(...points.map((p) => p.pace))
  const max = Math.max(...points.map((p) => p.pace))
  // Achse in runden Schritten (15 oder 30 Sekunden), damit sie gut lesbar ist
  const step = max - min > 90 ? 30 : 15
  const lo = Math.floor((min - 5) / step) * step
  const hi = Math.ceil((max + 5) / step) * step
  const ticks = Array.from({ length: Math.round((hi - lo) / step) + 1 }, (_, i) => lo + i * step)
  const shown = ticks.length > 5 ? ticks.filter((_, i) => i % 2 === 0) : ticks
  return (
    <ResponsiveContainer width="100%" height={200}>
      <LineChart data={rows} margin={{ top: 8, right: 8, bottom: 0, left: -8 }}>
        <CartesianGrid vertical={false} stroke={c.grid} />
        <XAxis dataKey="label" tick={{ fill: c.axis, fontSize: 11 }} tickLine={false} axisLine={{ stroke: c.grid }} interval="preserveStartEnd" minTickGap={16} />
        {/* umgedreht: schneller (kleinere Zahl) steht oben */}
        <YAxis
          reversed
          domain={[lo, hi]}
          ticks={shown}
          tickFormatter={(v: number) => paceText(v)}
          tick={{ fill: c.axis, fontSize: 11 }}
          tickLine={false}
          axisLine={false}
          width={48}
        />
        <Tooltip
          cursor={{ stroke: c.axis, strokeWidth: 1 }}
          content={({ active, payload }) => {
            const p = active && (payload?.[0]?.payload as (typeof rows)[number] | undefined)
            if (!p) return null
            return (
              <TipBox
                title={`${p.title} · ${formatDate(p.date, { weekday: 'short', day: 'numeric', month: 'short' })}`}
                rows={[
                  { color: c.run, label: 'Pace', value: `${paceText(p.pace)} min/km`, strong: true },
                  { label: 'Distanz', value: `${p.km.toLocaleString('de-DE', { maximumFractionDigits: 1 })} km` },
                  ...(p.avgHr ? [{ label: 'Ø-Puls', value: `${p.avgHr} bpm` }] : []),
                ]}
              />
            )
          }}
        />
        <Line
          dataKey="pace"
          stroke={c.run}
          strokeWidth={2}
          strokeLinejoin="round"
          strokeLinecap="round"
          dot={{ r: 4, fill: c.run, stroke: c.surface, strokeWidth: 2 }}
          activeDot={{ r: 6, fill: c.run, stroke: c.surface, strokeWidth: 2 }}
          isAnimationActive={false}
        />
      </LineChart>
    </ResponsiveContainer>
  )
}

// ---------------------------------------------------------------------------

export function DashboardPage() {
  const today = useToday()
  const { dark } = useTheme()
  const c = dark ? PALETTE.dark : PALETTE.light
  const [range, setRange] = useState<Range>(readRange)
  const from = addDays(startOfWeek(today), -(range - 1) * 7)

  const all = useLiveQuery(() => db.workouts.toArray(), [])
  const data = useMemo(() => {
    if (!all) return undefined
    const inRange = all.filter((w) => w.date >= from && w.date <= addDays(startOfWeek(today), 6))
    const stats = weekStats(inRange, today, range)
    const due = stats.reduce((a, w) => a + w.planned, 0)
    const done = stats.reduce((a, w) => a + w.done, 0)
    const hours = stats.reduce((a, w) => a + w.doneHours, 0)
    return {
      stats,
      hours,
      perWeek: hours / range,
      fulfillment: due ? Math.round((done / due) * 100) : null,
      done,
      due,
      streak: streaks(all, today),
      paces: runPaces(all, from),
    }
  }, [all, from, range, today])

  function pick(r: Range) {
    setRange(r)
    try {
      localStorage.setItem(RANGE_KEY, String(r))
    } catch {
      /* egal */
    }
  }

  return (
    <>
      <PageHeader title="Statistik" />

      <div className="mb-4 grid grid-cols-3 gap-1 rounded-xl bg-slate-100 p-1 dark:bg-white/5" role="tablist" aria-label="Zeitraum">
        {RANGES.map((r) => (
          <button
            key={r}
            type="button"
            role="tab"
            aria-selected={range === r}
            onClick={() => pick(r)}
            className={`rounded-lg py-2 text-sm font-medium transition ${
              range === r ? 'bg-white text-slate-900 shadow-sm dark:bg-white/15 dark:text-white' : 'text-slate-500 dark:text-slate-400'
            }`}
          >
            {r} Wochen
          </button>
        ))}
      </div>

      {data && all!.length === 0 ? (
        <Card>
          <p className="text-slate-600 dark:text-slate-300">
            Noch keine Trainings vorhanden. Importiere deinen Plan unter{' '}
            <Link to="/einstellungen" className="font-medium text-sky-600 dark:text-sky-400">
              Einstellungen → Daten
            </Link>{' '}
            und hake Einheiten ab – dann füllt sich diese Seite.
          </p>
        </Card>
      ) : (
        data && (
          <>
            <div className="grid grid-cols-2 gap-3">
              <Tile icon={Timer} label="Trainingszeit" value={hoursText(data.hours)} sub={`Ø ${hoursText(data.perWeek)} pro Woche`} />
              <Tile
                icon={Target}
                label="Planerfüllung"
                value={data.fulfillment == null ? '–' : `${data.fulfillment} %`}
                sub={data.due ? `${data.done} von ${data.due} Einheiten` : 'keine Plan-Einheiten'}
              />
              <Tile
                icon={Flame}
                label="Serie"
                value={String(data.streak.current)}
                sub={data.streak.current === 1 ? 'Einheit am Stück erledigt' : 'Einheiten am Stück erledigt'}
              />
              <Tile icon={Trophy} label="Beste Serie" value={String(data.streak.best)} sub="Einheiten am Stück" />
            </div>

            <ChartCard title="Wochenumfang" sub="Trainierte Stunden je Sportart, Linie = geplant">
              <VolumeChart stats={data.stats} c={c} />
            </ChartCard>

            <ChartCard title="Planerfüllung" sub="Anteil abgehakter Plan-Einheiten pro Woche">
              <FulfillmentChart stats={data.stats} c={c} />
            </ChartCard>

            <ChartCard title="Lauf-Pace" sub="Min/km je Lauf ab 2 km – oben = schneller">
              <PaceChart points={data.paces} c={c} />
            </ChartCard>

            <p className="mt-4 text-xs text-slate-500 dark:text-slate-400">
              Gezählt werden abgehakte Einheiten. Ruhetage und optionale Einheiten zählen nicht zur Planerfüllung.
            </p>
          </>
        )
      )}
    </>
  )
}
