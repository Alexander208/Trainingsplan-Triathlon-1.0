import { useState } from 'react'
import { Field } from '../../components/Field'
import { Sheet } from '../../components/Sheet'
import { duplicatePlan, weekAlignedShift } from '../../db/plans'
import { addDays, formatDate } from '../../lib/dates'
import { btnPrimary, inputClass } from '../../lib/form'
import type { Plan } from '../../types'

/** Plan kopieren – z. B. um einen Block mit neuem Datum zu wiederholen. */
export function DuplicateSheet({ plan, onClose, onDone }: { plan: Plan; onClose: () => void; onDone: (id: string) => void }) {
  const [name, setName] = useState(`${plan.name} (Kopie)`)
  // Vorschlag: direkt im Anschluss an den alten Plan
  const [wanted, setWanted] = useState(plan.endDate ? addDays(plan.endDate, 1) : plan.startDate)
  const [saving, setSaving] = useState(false)
  const start = addDays(plan.startDate, weekAlignedShift(plan.startDate, wanted))
  const fmt = (d: string) => formatDate(d, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })

  async function save(e: React.FormEvent) {
    e.preventDefault()
    setSaving(true)
    const id = await duplicatePlan(plan.id, name.trim() || plan.name, wanted)
    onClose()
    if (id) onDone(id)
  }

  return (
    <Sheet title="Plan kopieren" onClose={onClose}>
      <form onSubmit={save} className="space-y-4">
        <Field label="Name der Kopie">
          <input className={inputClass} value={name} onChange={(e) => setName(e.target.value)} />
        </Field>
        <Field label="Neuer Start">
          <input type="date" className={inputClass} value={wanted} onChange={(e) => e.target.value && setWanted(e.target.value)} />
        </Field>
        <p className="rounded-lg bg-sky-500/10 px-3 py-2 text-sm text-sky-800 dark:text-sky-200">
          Die Kopie startet am <strong>{fmt(start)}</strong>
          {start !== wanted && ' (gleicher Wochentag wie der Start des Originals, damit jede Einheit auf ihrem Wochentag bleibt)'}.
          Alle Einheiten sind wieder offen, Ergebnisse werden nicht mitkopiert.
        </p>
        <button type="submit" disabled={saving} className={`${btnPrimary} w-full`}>
          Kopie anlegen
        </button>
      </form>
    </Sheet>
  )
}
