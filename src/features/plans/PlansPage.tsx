import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { Link, useNavigate } from 'react-router-dom'
import { ChevronRight, LayoutTemplate, Plus } from 'lucide-react'
import { Card } from '../../components/Card'
import { PageHeader } from '../../components/PageHeader'
import { db } from '../../db/db'
import { formatDate } from '../../lib/dates'
import { useToday } from '../../lib/useToday'
import { PlanForm } from './PlanForm'

/** Liste aller Pläne – Tippen öffnet den Plan, „+“ legt einen neuen an. */
export function PlansPage() {
  const navigate = useNavigate()
  const today = useToday()
  const [creating, setCreating] = useState(false)
  const templateCount = useLiveQuery(() => db.templates.count())
  const plans = useLiveQuery(async () => {
    const list = await db.plans.orderBy('startDate').reverse().toArray()
    return Promise.all(
      list.map(async (p) => {
        const workouts = await db.workouts.where('planId').equals(p.id).toArray()
        const weeks = await db.weeks.where('planId').equals(p.id).count()
        const race = p.raceId ? await db.races.get(p.raceId) : undefined
        return {
          plan: p,
          weeks,
          total: workouts.filter((w) => w.sport !== 'rest').length,
          done: workouts.filter((w) => w.status === 'done').length,
          race,
        }
      }),
    )
  })

  return (
    <>
      <PageHeader
        title="Pläne"
        action={
          <button
            type="button"
            onClick={() => setCreating(true)}
            aria-label="Neuer Plan"
            className="flex h-10 w-10 items-center justify-center rounded-full bg-sky-600 text-white shadow-sm transition hover:bg-sky-500 active:scale-95"
          >
            <Plus size={20} aria-hidden />
          </button>
        }
      />
      {plans?.length === 0 && (
        <Card>
          <p className="text-slate-600 dark:text-slate-300">
            Noch kein Plan vorhanden. Lege mit <strong>+</strong> einen neuen an, oder importiere deinen Plan bzw. die Demo-Woche unter{' '}
            <Link to="/einstellungen" className="font-medium text-sky-600 dark:text-sky-400">
              Einstellungen → Daten
            </Link>
            .
          </p>
        </Card>
      )}
      <ul className="space-y-3">
        {plans?.map(({ plan, weeks, total, done, race }) => (
          <li key={plan.id}>
            <Link to={`/plaene/${plan.id}`} className="block transition active:scale-[0.99]">
            <Card>
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <h2 className="flex flex-wrap items-center gap-2 font-semibold">
                    {plan.name}
                    {plan.startDate <= today && (!plan.endDate || plan.endDate >= today) && (
                      <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-xs font-medium text-emerald-700 dark:text-emerald-300">aktiv</span>
                    )}
                  </h2>
                  {plan.goal && <p className="text-sm text-slate-600 dark:text-slate-300">{plan.goal}</p>}
                </div>
                <span className="flex shrink-0 items-center gap-1">
                  {plan.author && (
                    <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs text-slate-600 dark:bg-white/10 dark:text-slate-300">
                      {plan.author}
                    </span>
                  )}
                  <ChevronRight size={18} className="text-slate-400" aria-hidden />
                </span>
              </div>
              <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
                {formatDate(plan.startDate)}
                {plan.endDate && ` – ${formatDate(plan.endDate, { day: 'numeric', month: 'short', year: 'numeric' })}`}
                {' · '}
                {weeks} {weeks === 1 ? 'Woche' : 'Wochen'} · {done}/{total} Einheiten erledigt
              </p>
              {race && (
                <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                  Ziel: {race.name} am {formatDate(race.date, { day: 'numeric', month: 'long', year: 'numeric' })}
                </p>
              )}
              <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-slate-100 dark:bg-white/10">
                <div className="h-full rounded-full bg-sky-500" style={{ width: `${total ? (done / total) * 100 : 0}%` }} />
              </div>
            </Card>
            </Link>
          </li>
        ))}
      </ul>
      <Link
        to="/plaene/vorlagen"
        className="mt-4 flex items-center gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-3 shadow-sm transition active:scale-[0.99] dark:border-white/10 dark:bg-white/5 dark:shadow-none"
      >
        <LayoutTemplate size={20} className="shrink-0 text-sky-600 dark:text-sky-400" aria-hidden />
        <span className="min-w-0 flex-1">
          <span className="block font-semibold">Vorlagen</span>
          <span className="block text-sm text-slate-500 dark:text-slate-400">
            {templateCount ? `${templateCount} häufige ${templateCount === 1 ? 'Einheit' : 'Einheiten'} zum schnellen Planen` : 'Häufige Einheiten zum schnellen Planen'}
          </span>
        </span>
        <ChevronRight size={18} className="text-slate-400" aria-hidden />
      </Link>
      {creating && <PlanForm onClose={() => setCreating(false)} onCreated={(id) => navigate(`/plaene/${id}`)} />}
    </>
  )
}
