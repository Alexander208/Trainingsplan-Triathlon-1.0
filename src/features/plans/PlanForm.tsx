import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { Field } from '../../components/Field'
import { Sheet } from '../../components/Sheet'
import { db } from '../../db/db'
import { createPlan, updatePlan } from '../../db/plans'
import { addDays, formatDate, startOfWeek, todayISO } from '../../lib/dates'
import { btnPrimary, inputClass, lines } from '../../lib/form'
import type { Plan } from '../../types'

/** Formular zum Anlegen (ohne `plan`) oder Bearbeiten (mit `plan`) eines Plans. */
export function PlanForm({ plan, onClose, onCreated }: { plan?: Plan; onClose: () => void; onCreated?: (id: string) => void }) {
  const races = useLiveQuery(() => db.races.orderBy('date').toArray(), [])
  const [name, setName] = useState(plan?.name ?? '')
  const [goal, setGoal] = useState(plan?.goal ?? '')
  // Neue Pläne starten standardmäßig am nächsten Montag
  const [startDate, setStartDate] = useState(plan?.startDate ?? addDays(startOfWeek(todayISO()), 7))
  const [weekCount, setWeekCount] = useState('8')
  const [raceId, setRaceId] = useState(plan?.raceId ?? '')
  const [author, setAuthor] = useState(plan?.author ?? '')
  const [rules, setRules] = useState(plan?.rules.join('\n') ?? '')
  const [notes, setNotes] = useState(plan?.notes ?? '')
  const [saving, setSaving] = useState(false)

  const weeks = Math.min(52, Math.max(1, parseInt(weekCount) || 0))
  const valid = name.trim() && startDate && (plan || parseInt(weekCount) > 0)
  const moved = plan && startDate !== plan.startDate

  async function save(e: React.FormEvent) {
    e.preventDefault()
    if (!valid) return
    setSaving(true)
    const input = {
      name: name.trim(),
      goal: goal.trim() || undefined,
      startDate,
      raceId: raceId || undefined,
      author: author.trim() || undefined,
      rules: lines(rules),
      notes: notes.trim() || undefined,
    }
    if (plan) {
      await updatePlan(plan.id, input)
      onClose()
    } else {
      const id = await createPlan(input, weeks)
      onClose()
      onCreated?.(id)
    }
  }

  return (
    <Sheet title={plan ? 'Plan bearbeiten' : 'Neuer Plan'} onClose={onClose}>
      <form onSubmit={save} className="space-y-4">
        <Field label="Name">
          <input className={inputClass} value={name} onChange={(e) => setName(e.target.value)} placeholder="z. B. Grundlagenphase 2" autoFocus={!plan} />
        </Field>
        <Field label="Ziel" hint="optional, z. B. „Grundlagenausdauer aufbauen“">
          <input className={inputClass} value={goal} onChange={(e) => setGoal(e.target.value)} />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Start">
            <input type="date" className={inputClass} value={startDate} onChange={(e) => e.target.value && setStartDate(e.target.value)} />
          </Field>
          {plan ? (
            <Field label="Ende">
              <p className="px-1 py-2.5 text-base text-slate-500 dark:text-slate-400">
                {plan.endDate ? formatDate(plan.endDate, { day: 'numeric', month: 'short', year: 'numeric' }) : '–'}
              </p>
            </Field>
          ) : (
            <Field label="Anzahl Wochen">
              <input className={inputClass} inputMode="numeric" value={weekCount} onChange={(e) => setWeekCount(e.target.value)} />
            </Field>
          )}
        </div>
        {moved && (
          <p className="rounded-lg bg-sky-500/10 px-3 py-2 text-sm text-sky-800 dark:text-sky-200">
            Alle Wochen und noch offenen Einheiten werden mit verschoben. Erledigte Einheiten bleiben an ihrem Datum.
          </p>
        )}
        {!plan && (
          <p className="-mt-2 text-xs text-slate-500 dark:text-slate-400">
            Läuft bis {formatDate(addDays(startDate, weeks * 7 - 1), { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })}. Wochen
            kannst du später hinzufügen oder löschen.
          </p>
        )}
        <Field label="Wettkampf-Ziel">
          <select className={inputClass} value={raceId} onChange={(e) => setRaceId(e.target.value)}>
            <option value="">– keiner –</option>
            {races?.map((r) => (
              <option key={r.id} value={r.id}>
                {r.name} ({formatDate(r.date, { day: 'numeric', month: 'short', year: 'numeric' })})
              </option>
            ))}
          </select>
        </Field>
        <Field label="Erstellt von" hint="optional, z. B. „Trainer“">
          <input className={inputClass} value={author} onChange={(e) => setAuthor(e.target.value)} />
        </Field>
        <Field label="Regeln" hint="Eine Regel pro Zeile – werden auf „Heute“ angezeigt.">
          <textarea className={`${inputClass} min-h-24`} value={rules} onChange={(e) => setRules(e.target.value)} />
        </Field>
        <Field label="Notizen">
          <textarea className={`${inputClass} min-h-20`} value={notes} onChange={(e) => setNotes(e.target.value)} />
        </Field>
        <button type="submit" disabled={!valid || saving} className={`${btnPrimary} w-full`}>
          {plan ? 'Speichern' : 'Plan anlegen'}
        </button>
      </form>
    </Sheet>
  )
}
