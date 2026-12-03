import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { ChevronDown, ChevronLeft, Copy, Pencil, Plus, ScrollText, Trash2 } from 'lucide-react'
import { Card } from '../../components/Card'
import { PageHeader } from '../../components/PageHeader'
import { db } from '../../db/db'
import { addWeek, deletePlan } from '../../db/plans'
import { formatDate } from '../../lib/dates'
import { btnDanger, btnGrey } from '../../lib/form'
import { useToday } from '../../lib/useToday'
import { formatDuration, groupBricks, plannedTotals } from '../../lib/workout'
import type { Week, Workout } from '../../types'
import { WorkoutForm } from '../workouts/WorkoutForm'
import { WorkoutGroup } from '../workouts/WorkoutCard'
import { DuplicateSheet } from './DuplicateSheet'
import { PlanForm } from './PlanForm'
import { WeekForm } from './WeekForm'

/** Was gerade bearbeitet wird (nur ein Fenster gleichzeitig). */
type Editing =
  | { kind: 'plan' }
  | { kind: 'duplicate' }
  | { kind: 'week'; week: Week; count: number }
  | { kind: 'workout'; workout?: Workout; week?: Week }

function weekMinutes(list: Workout[]) {
  return list
    .filter((w) => w.sport !== 'rest' && !w.durationVariable && !w.optional)
    .reduce((s, w) => s + (plannedTotals(w).durationMin ?? 0), 0)
}

function WeekSection({ week, workouts, today, onEdit }: { week: Week; workouts: Workout[]; today: string; onEdit: (e: Editing) => void }) {
  const current = week.startDate <= today && week.endDate >= today
  const counted = workouts.filter((w) => w.sport !== 'rest')
  const done = counted.filter((w) => w.status === 'done').length
  const byDay = new Map<string, Workout[]>()
  for (const w of workouts) byDay.set(w.date, [...(byDay.get(w.date) ?? []), w])
  const days = [...byDay.entries()].sort(([a], [b]) => a.localeCompare(b))
  const minutes = weekMinutes(workouts)

  return (
    <details open={current} className="group rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-white/10 dark:bg-white/5 dark:shadow-none">
      <summary className="flex cursor-pointer list-none items-center gap-3 p-4">
        <div className="min-w-0 flex-1">
          <p className="flex flex-wrap items-center gap-2 font-semibold">
            {week.label}
            {week.phase && week.phase !== week.label && (
              <span className="rounded-full bg-sky-500/15 px-2 py-0.5 text-xs font-medium text-sky-700 dark:text-sky-300">{week.phase}</span>
            )}
            {current && <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-xs font-medium text-emerald-700 dark:text-emerald-300">aktuell</span>}
          </p>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            {formatDate(week.startDate)} – {formatDate(week.endDate)}
            {minutes > 0 && ` · ${formatDuration(minutes)}`}
            {counted.length > 0 && ` · ${done}/${counted.length} erledigt`}
          </p>
        </div>
        <ChevronDown size={20} className="shrink-0 text-slate-400 transition-transform group-open:rotate-180" aria-hidden />
      </summary>

      <div className="space-y-4 border-t border-slate-100 p-4 dark:border-white/5">
        {week.intro && <p className="text-sm text-slate-600 dark:text-slate-300">{week.intro}</p>}
        {week.callouts.length > 0 && (
          <ul className="space-y-1.5">
            {week.callouts.map((c) => (
              <li key={c} className="rounded-xl bg-amber-500/10 px-3 py-2 text-sm text-amber-800 dark:text-amber-200">
                {c}
              </li>
            ))}
          </ul>
        )}

        {days.length === 0 && <p className="text-sm text-slate-500 dark:text-slate-400">Noch keine Einheiten in dieser Woche.</p>}
        {days.map(([date, list]) => (
          <div key={date}>
            <p className={`mb-1.5 text-sm font-semibold ${date === today ? 'text-sky-600 dark:text-sky-400' : ''}`}>
              {formatDate(date, { weekday: 'long', day: 'numeric', month: 'short' })}
              {date === today && ' · heute'}
            </p>
            <div className="space-y-2">
              {groupBricks(list).map((g) => (
                <WorkoutGroup
                  key={g[0].id}
                  group={g}
                  actions={date <= today}
                  onEdit={(workout) => onEdit({ kind: 'workout', workout, week })}
                />
              ))}
            </div>
          </div>
        ))}

        <div className="grid grid-cols-2 gap-2">
          <button type="button" onClick={() => onEdit({ kind: 'workout', week })} className={btnGrey}>
            <Plus size={16} aria-hidden /> Einheit
          </button>
          <button type="button" onClick={() => onEdit({ kind: 'week', week, count: workouts.length })} className={btnGrey}>
            <Pencil size={15} aria-hidden /> Woche
          </button>
        </div>
      </div>
    </details>
  )
}

export function PlanDetailPage() {
  const { planId = '' } = useParams()
  const navigate = useNavigate()
  const today = useToday()
  const [editing, setEditing] = useState<Editing>()
  const close = () => setEditing(undefined)

  const data = useLiveQuery(async () => {
    const plan = await db.plans.get(planId)
    if (!plan) return { plan: undefined }
    const [weeks, workouts, race] = await Promise.all([
      db.weeks.where('planId').equals(planId).sortBy('startDate'),
      db.workouts.where('planId').equals(planId).toArray(),
      plan.raceId ? db.races.get(plan.raceId) : undefined,
    ])
    workouts.sort((a, b) => a.date.localeCompare(b.date) || a.order - b.order)
    return { plan, weeks, workouts, race }
  }, [planId])

  if (!data) return null
  const back = (
    <Link to="/plaene" className="mb-2 inline-flex items-center gap-1 text-sm font-medium text-sky-600 dark:text-sky-400">
      <ChevronLeft size={16} aria-hidden /> Alle Pläne
    </Link>
  )
  if (!data.plan) {
    return (
      <>
        {back}
        <Card>Diesen Plan gibt es nicht (mehr).</Card>
      </>
    )
  }

  const { plan, weeks, workouts, race } = data
  const counted = workouts.filter((w) => w.sport !== 'rest')
  const done = counted.filter((w) => w.status === 'done').length

  async function remove() {
    const doneText = done ? ` Deine ${done} erledigten Einheiten bleiben in der Statistik erhalten.` : ''
    if (!confirm(`„${plan.name}“ mit ${weeks.length} Wochen und ${counted.length} Einheiten löschen?${doneText}`)) return
    await deletePlan(plan.id)
    navigate('/plaene')
  }

  return (
    <>
      {back}
      <PageHeader
        title={plan.name}
        subtitle={`${formatDate(plan.startDate, { day: 'numeric', month: 'short', year: 'numeric' })}${
          plan.endDate ? ` – ${formatDate(plan.endDate, { day: 'numeric', month: 'short', year: 'numeric' })}` : ''
        }`}
      />

      <Card>
        {plan.goal && <p className="text-slate-700 dark:text-slate-200">{plan.goal}</p>}
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
          {weeks.length} {weeks.length === 1 ? 'Woche' : 'Wochen'} · {done}/{counted.length} Einheiten erledigt
          {plan.author && ` · von ${plan.author}`}
        </p>
        {race && (
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Ziel: {race.name} am {formatDate(race.date, { day: 'numeric', month: 'long', year: 'numeric' })}
          </p>
        )}
        <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-slate-100 dark:bg-white/10">
          <div className="h-full rounded-full bg-sky-500" style={{ width: `${counted.length ? (done / counted.length) * 100 : 0}%` }} />
        </div>
        {plan.notes && <p className="mt-3 text-sm whitespace-pre-line text-slate-600 dark:text-slate-300">{plan.notes}</p>}
        {plan.rules.length > 0 && (
          <details className="mt-3">
            <summary className="flex cursor-pointer list-none items-center gap-2 text-sm font-semibold">
              <ScrollText size={16} aria-hidden /> {plan.rules.length} {plan.rules.length === 1 ? 'Regel' : 'Regeln'}
            </summary>
            <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-slate-700 dark:text-slate-300">
              {plan.rules.map((r) => (
                <li key={r}>{r}</li>
              ))}
            </ul>
          </details>
        )}
        <div className="mt-4 grid grid-cols-3 gap-2">
          <button type="button" onClick={() => setEditing({ kind: 'plan' })} className={btnGrey}>
            <Pencil size={15} aria-hidden /> Ändern
          </button>
          <button type="button" onClick={() => setEditing({ kind: 'duplicate' })} className={btnGrey}>
            <Copy size={15} aria-hidden /> Kopieren
          </button>
          <button type="button" onClick={remove} className={btnDanger}>
            <Trash2 size={15} aria-hidden /> Löschen
          </button>
        </div>
      </Card>

      <h2 className="mt-6 mb-2 text-lg font-bold">Wochen</h2>
      <div className="space-y-3">
        {weeks.map((week) => (
          <WeekSection
            key={week.id}
            week={week}
            workouts={workouts.filter((w) => w.weekId === week.id)}
            today={today}
            onEdit={setEditing}
          />
        ))}
      </div>
      <button type="button" onClick={() => addWeek(plan.id)} className={`${btnGrey} mt-3 w-full`}>
        <Plus size={16} aria-hidden /> Woche hinzufügen
      </button>

      {editing?.kind === 'plan' && <PlanForm plan={plan} onClose={close} />}
      {editing?.kind === 'duplicate' && <DuplicateSheet plan={plan} onClose={close} onDone={(id) => navigate(`/plaene/${id}`)} />}
      {editing?.kind === 'week' && <WeekForm week={editing.week} workoutCount={editing.count} onClose={close} />}
      {editing?.kind === 'workout' && (
        <WorkoutForm
          workout={editing.workout}
          planId={plan.id}
          // Neue Einheit: heute, wenn die Woche läuft – sonst ihr Montag
          defaultDate={editing.week && (editing.week.startDate <= today && editing.week.endDate >= today ? today : editing.week.startDate)}
          // Nur Tage innerhalb der Wochen des Plans
          minDate={weeks[0]?.startDate}
          maxDate={weeks.at(-1)?.endDate}
          onClose={close}
        />
      )}
    </>
  )
}
