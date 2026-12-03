import { useEffect, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { useSearchParams } from 'react-router-dom'
import {
  DndContext,
  DragOverlay,
  MouseSensor,
  TouchSensor,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
  type Announcements,
  type DragStartEvent,
} from '@dnd-kit/core'
import { Check, ChevronLeft, ChevronRight, GripVertical, Link2, Plus } from 'lucide-react'
import { PageHeader } from '../../components/PageHeader'
import { Sheet } from '../../components/Sheet'
import { SportIcon } from '../../components/SportIcon'
import { db } from '../../db/db'
import { moveWorkout } from '../../db/plans'
import { addDays, formatDate, startOfWeek } from '../../lib/dates'
import { SPORT_STYLE } from '../../lib/sportStyle'
import { useToday } from '../../lib/useToday'
import { formatDuration, groupBricks, plannedTotals, SPORT_LABEL, workoutSummary } from '../../lib/workout'
import type { Sport, Week, Workout } from '../../types'
import { WorkoutCard } from '../workouts/WorkoutCard'
import { WorkoutForm } from '../workouts/WorkoutForm'

/** Geplante Minuten einer Einheit (ohne Ruhetage, optionale und variable Einheiten). */
const plannedMin = (w: Workout) => (w.sport === 'rest' || w.optional || w.durationVariable ? 0 : (plannedTotals(w).durationMin ?? 0))
const doneMin = (w: Workout) => (w.status === 'done' ? (w.result?.durationMin ?? plannedTotals(w).durationMin ?? 0) : 0)

/** Kompakte Einheit in der Wochenansicht – lange drücken (Handy) bzw. ziehen (Maus) zum Verschieben. */
function Chip({ w, onOpen, overlay }: { w: Workout; onOpen?: (w: Workout) => void; overlay?: boolean }) {
  const movable = w.status !== 'done'
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({ id: w.id, disabled: !movable || overlay })
  const done = w.status === 'done'
  const skipped = w.status === 'skipped'
  return (
    <button
      ref={overlay ? undefined : setNodeRef}
      type="button"
      {...(overlay ? {} : listeners)}
      {...(overlay ? {} : attributes)}
      onClick={() => onOpen?.(w)}
      aria-label={`${w.title}${done ? ', erledigt' : ''}${movable ? ' – zum Verschieben lange drücken' : ''}`}
      className={`flex w-full touch-manipulation items-center gap-2.5 rounded-xl bg-white p-2 text-left shadow-sm select-none [-webkit-touch-callout:none] dark:bg-white/[0.06] ${
        isDragging ? 'opacity-30' : ''
      } ${overlay ? 'scale-105 shadow-xl ring-2 ring-sky-500' : ''} ${w.sport === 'rest' || skipped ? 'opacity-60' : ''}`}
    >
      <span className="relative">
        <SportIcon sport={w.sport} size="sm" />
        {done && (
          <span className="absolute -right-1 -bottom-1 flex h-4 w-4 items-center justify-center rounded-full bg-emerald-500 text-white ring-2 ring-white dark:ring-[#141a24]">
            <Check size={10} strokeWidth={3.5} aria-hidden />
          </span>
        )}
      </span>
      <span className="min-w-0 flex-1">
        <span className={`block truncate text-sm font-semibold ${skipped ? 'line-through' : ''}`}>{w.title}</span>
        <span className="block truncate text-xs text-slate-500 dark:text-slate-400">
          {done && w.result?.durationMin ? `${formatDuration(w.result.durationMin)} erledigt` : workoutSummary(w) || (w.sport === 'rest' ? 'Erholung' : SPORT_LABEL[w.sport])}
        </span>
      </span>
      {movable && <GripVertical size={16} className="shrink-0 text-slate-300 dark:text-slate-600" aria-hidden />}
    </button>
  )
}

function Day({
  date,
  today,
  workouts,
  onOpen,
  onAdd,
}: {
  date: string
  today: string
  workouts: Workout[]
  onOpen: (w: Workout) => void
  onAdd: (date: string) => void
}) {
  const { setNodeRef, isOver } = useDroppable({ id: date })
  const isToday = date === today
  const minutes = workouts.reduce((s, w) => s + plannedMin(w), 0)
  return (
    <section
      ref={setNodeRef}
      aria-label={formatDate(date, { weekday: 'long', day: 'numeric', month: 'long' })}
      className={`rounded-2xl border p-2.5 transition ${
        isOver
          ? 'border-sky-500 bg-sky-500/10 ring-2 ring-sky-500/30'
          : isToday
            ? 'border-sky-500/50 bg-sky-500/[0.04]'
            : 'border-slate-200 bg-slate-100/60 dark:border-white/10 dark:bg-white/[0.02]'
      }`}
    >
      <div className="mb-1.5 flex items-center justify-between gap-2 px-1">
        <p className={`text-sm font-semibold ${isToday ? 'text-sky-600 dark:text-sky-400' : ''}`}>
          {formatDate(date, { weekday: 'short' })} {formatDate(date, { day: 'numeric', month: 'numeric' })}
          {isToday && ' · heute'}
        </p>
        <div className="flex items-center gap-1">
          {minutes > 0 && <span className="text-xs text-slate-500 tabular-nums dark:text-slate-400">{formatDuration(minutes)}</span>}
          <button
            type="button"
            onClick={() => onAdd(date)}
            aria-label={`Einheit am ${formatDate(date, { weekday: 'long' })} hinzufügen`}
            className="flex h-7 w-7 items-center justify-center rounded-full text-slate-400 hover:bg-slate-200 hover:text-slate-700 dark:hover:bg-white/10 dark:hover:text-slate-200"
          >
            <Plus size={16} aria-hidden />
          </button>
        </div>
      </div>
      {workouts.length === 0 ? (
        <p className="px-1 pb-1 text-xs text-slate-400 dark:text-slate-500">frei</p>
      ) : (
        <div className="space-y-1.5">
          {groupBricks(workouts).map((g) =>
            g.length > 1 ? (
              <div key={g[0].id} className="space-y-1 rounded-xl border border-dashed border-slate-300 p-1 dark:border-white/15">
                <p className="flex items-center gap-1 px-1 text-[10px] font-bold tracking-wide text-slate-500 uppercase">
                  <Link2 size={11} aria-hidden /> gekoppelt
                </p>
                {g.map((w) => (
                  <Chip key={w.id} w={w} onOpen={onOpen} />
                ))}
              </div>
            ) : (
              <Chip key={g[0].id} w={g[0]} onOpen={onOpen} />
            ),
          )}
        </div>
      )}
    </section>
  )
}

/** Wochenzusammenfassung: geplant vs. erledigt, je Sportart. */
function Summary({ workouts }: { workouts: Workout[] }) {
  const sports: Sport[] = ['swim', 'bike', 'run', 'strength', 'other']
  const rows = sports
    .map((s) => {
      const list = workouts.filter((w) => w.sport === s)
      return { sport: s, planned: list.reduce((a, w) => a + plannedMin(w), 0), done: list.reduce((a, w) => a + doneMin(w), 0) }
    })
    .filter((r) => r.planned || r.done)
  const planned = rows.reduce((a, r) => a + r.planned, 0)
  const done = rows.reduce((a, r) => a + r.done, 0)
  if (!rows.length) return null
  return (
    <div className="mb-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-white/10 dark:bg-white/5 dark:shadow-none">
      <p className="flex items-baseline justify-between">
        <span className="font-semibold">Umfang</span>
        <span className="text-sm text-slate-500 tabular-nums dark:text-slate-400">
          <strong className="text-slate-900 dark:text-white">{formatDuration(done)}</strong> von {formatDuration(planned)}
        </span>
      </p>
      <ul className="mt-3 space-y-2">
        {rows.map((r) => (
          <li key={r.sport} className="grid grid-cols-[5.5rem_1fr_auto] items-center gap-2 text-sm">
            <span className="text-slate-600 dark:text-slate-300">{SPORT_LABEL[r.sport]}</span>
            <span className="h-2 overflow-hidden rounded-full bg-slate-100 dark:bg-white/10">
              <span
                className={`block h-full rounded-full ${SPORT_STYLE[r.sport].bar}`}
                style={{ width: `${Math.min(100, r.planned ? (r.done / r.planned) * 100 : 100)}%` }}
              />
            </span>
            <span className="text-xs text-slate-500 tabular-nums dark:text-slate-400">
              {formatDuration(r.done)} / {formatDuration(r.planned)}
            </span>
          </li>
        ))}
      </ul>
    </div>
  )
}

/** Ansagen für die Vorlesefunktion (VoiceOver) – auf Deutsch statt der englischen Standardtexte. */
function announcements(title: (id: string | number) => string): Announcements {
  const day = (id?: string | number) => (id ? formatDate(String(id), { weekday: 'long' }) : 'keinen Tag')
  return {
    onDragStart: ({ active }) => `${title(active.id)} aufgenommen.`,
    onDragOver: ({ active, over }) => `${title(active.id)} über ${day(over?.id)}.`,
    onDragEnd: ({ active, over }) => (over ? `${title(active.id)} auf ${day(over.id)} abgelegt.` : `${title(active.id)} abgelegt.`),
    onDragCancel: ({ active }) => `Verschieben von ${title(active.id)} abgebrochen.`,
  }
}

type Toast = { text: string; undo?: { id: string; date: string } }

export function WeekPage() {
  const today = useToday()
  const [params, setParams] = useSearchParams()
  const start = startOfWeek(params.get('w') ?? today)
  const end = addDays(start, 6)
  const days = Array.from({ length: 7 }, (_, i) => addDays(start, i))
  const isCurrent = start === startOfWeek(today)

  const [selected, setSelected] = useState<string>() // ID der geöffneten Einheit
  const [form, setForm] = useState<{ workout?: Workout; date?: string; planId?: string }>()
  const [dragging, setDragging] = useState<Workout>()
  const [toast, setToast] = useState<Toast>()

  useEffect(() => {
    if (!toast) return
    const t = window.setTimeout(() => setToast(undefined), 5000)
    return () => window.clearTimeout(t)
  }, [toast])

  const data = useLiveQuery(async () => {
    const [workouts, weeks, plans] = await Promise.all([
      db.workouts.where('date').between(start, end, true, true).toArray(),
      db.weeks.where('startDate').belowOrEqual(end).toArray(),
      db.plans.toArray(),
    ])
    workouts.sort((a, b) => a.date.localeCompare(b.date) || a.order - b.order)
    return { workouts, weeks: weeks.filter((w) => w.endDate >= start), plans }
  }, [start, end])

  // Handy: erst nach kurzem Festhalten ziehen (sonst würde jedes Scrollen ziehen); Maus: nach 6 px Bewegung.
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 250, tolerance: 8 } }),
  )

  const workouts = data?.workouts ?? []
  const byDay = (d: string) => workouts.filter((w) => w.date === d)
  const selectedWorkout = workouts.find((w) => w.id === selected)
  const planWeeks: (Week & { planName?: string })[] = (data?.weeks ?? []).map((w) => ({
    ...w,
    planName: data?.plans.find((p) => p.id === w.planId)?.name,
  }))
  const dayName = (d: string) => formatDate(d, { weekday: 'long' })

  async function move(id: string, date: string) {
    const w = workouts.find((x) => x.id === id)
    if (!w || w.date === date) return
    const r = await moveWorkout(id, date)
    if (!r.ok) setToast({ text: r.reason })
    else setToast({ text: `${w.title} → ${dayName(date)}${r.moved > 1 ? ' (mit Koppeltraining)' : ''}`, undo: { id, date: w.date } })
  }

  function onDragStart(e: DragStartEvent) {
    setDragging(workouts.find((w) => w.id === e.active.id))
    navigator.vibrate?.(10)
  }
  function onDragEnd(e: DragEndEvent) {
    setDragging(undefined)
    if (e.over) void move(String(e.active.id), String(e.over.id))
  }

  const goTo = (d: string) => setParams(d === startOfWeek(today) ? {} : { w: d }, { replace: true })
  const planFor = (date: string) => planWeeks.find((w) => w.startDate <= date && w.endDate >= date)

  return (
    <>
      <PageHeader title="Woche" subtitle={`${formatDate(start)} – ${formatDate(end, { day: 'numeric', month: 'short', year: 'numeric' })}`} />

      <div className="mb-4 flex items-center gap-2">
        <button type="button" onClick={() => goTo(addDays(start, -7))} aria-label="Vorherige Woche" className="flex h-10 w-10 items-center justify-center rounded-xl bg-slate-100 dark:bg-white/10">
          <ChevronLeft size={20} aria-hidden />
        </button>
        <button
          type="button"
          onClick={() => goTo(startOfWeek(today))}
          disabled={isCurrent}
          className="h-10 flex-1 rounded-xl bg-slate-100 text-sm font-semibold disabled:text-slate-400 dark:bg-white/10 dark:disabled:text-slate-500"
        >
          {isCurrent ? 'Diese Woche' : 'Zu dieser Woche'}
        </button>
        <button type="button" onClick={() => goTo(addDays(start, 7))} aria-label="Nächste Woche" className="flex h-10 w-10 items-center justify-center rounded-xl bg-slate-100 dark:bg-white/10">
          <ChevronRight size={20} aria-hidden />
        </button>
      </div>

      {planWeeks.map((w) => (
        <p key={w.id} className="mb-2 text-sm font-semibold">
          {w.planName} · {w.label}
          {w.phase && w.phase !== w.label && (
            <span className="ml-2 rounded-full bg-sky-500/15 px-2 py-0.5 text-xs font-medium text-sky-700 dark:text-sky-300">{w.phase}</span>
          )}
        </p>
      ))}

      <Summary workouts={workouts} />

      <p className="mb-2 text-xs text-slate-500 dark:text-slate-400">
        Tippen öffnet die Einheit. Zum Verschieben lange drücken und auf einen anderen Tag ziehen.
      </p>

      <DndContext
        sensors={sensors}
        onDragStart={onDragStart}
        onDragEnd={onDragEnd}
        onDragCancel={() => setDragging(undefined)}
        accessibility={{
          announcements: announcements((id) => workouts.find((w) => w.id === id)?.title ?? 'Einheit'),
          screenReaderInstructions: { draggable: 'Zum Verschieben auf einen anderen Tag die Einheit öffnen und „Verschieben auf“ nutzen.' },
        }}
      >
        <div className="space-y-2">
          {days.map((d) => (
            <Day
              key={d}
              date={d}
              today={today}
              workouts={byDay(d)}
              onOpen={(w) => setSelected(w.id)}
              onAdd={(date) => setForm({ date, planId: planFor(date)?.planId })}
            />
          ))}
        </div>
        <DragOverlay dropAnimation={null}>{dragging && <Chip w={dragging} overlay />}</DragOverlay>
      </DndContext>

      {toast && (
        <div
          role="status"
          className="fixed inset-x-4 bottom-[calc(env(safe-area-inset-bottom)+5.5rem)] z-40 mx-auto flex max-w-md items-center gap-3 rounded-xl bg-slate-900 px-4 py-3 text-sm text-white shadow-xl dark:bg-slate-700"
        >
          <span className="min-w-0 flex-1">{toast.text}</span>
          {toast.undo && (
            <button
              type="button"
              className="shrink-0 font-semibold text-sky-300"
              onClick={async () => {
                const u = toast.undo!
                setToast(undefined)
                await moveWorkout(u.id, u.date)
              }}
            >
              Rückgängig
            </button>
          )}
        </div>
      )}

      {selectedWorkout && !form && (
        <Sheet title={formatDate(selectedWorkout.date, { weekday: 'long', day: 'numeric', month: 'long' })} onClose={() => setSelected(undefined)}>
          <WorkoutCard
            workout={selectedWorkout}
            defaultOpen
            actions={selectedWorkout.date <= today}
            onEdit={(w) => setForm({ workout: w, planId: w.planId })}
          />
          {selectedWorkout.status !== 'done' && (
            <div className="mt-5">
              <p className="mb-2 text-sm font-semibold">Verschieben auf</p>
              <div className="grid grid-cols-7 gap-1">
                {days.map((d) => (
                  <button
                    key={d}
                    type="button"
                    disabled={d === selectedWorkout.date}
                    onClick={() => void move(selectedWorkout.id, d)}
                    className="rounded-lg bg-slate-100 py-2 text-xs font-semibold disabled:bg-sky-600 disabled:text-white dark:bg-white/10 dark:disabled:bg-sky-600"
                  >
                    {formatDate(d, { weekday: 'short' }).replace('.', '')}
                  </button>
                ))}
              </div>
            </div>
          )}
        </Sheet>
      )}

      {form && (
        <WorkoutForm
          workout={form.workout}
          planId={form.planId}
          defaultDate={form.date}
          onClose={() => {
            setForm(undefined)
            // Wurde die Einheit gelöscht, auch die Detailansicht schließen
            if (form.workout) void db.workouts.get(form.workout.id).then((w) => !w && setSelected(undefined))
          }}
        />
      )}
    </>
  )
}
