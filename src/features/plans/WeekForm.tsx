import { useState } from 'react'
import { Trash2 } from 'lucide-react'
import { Field } from '../../components/Field'
import { Sheet } from '../../components/Sheet'
import { deleteWeek, updateWeek } from '../../db/plans'
import { btnDanger, btnPrimary, inputClass, lines } from '../../lib/form'
import type { Phase, Week } from '../../types'

const PHASES: Phase[] = ['Vorbereitung', 'Gewöhnung', 'Grundlage', 'Aufbau', 'Spitze', 'Entlastung', 'Tapering', 'Wettkampf', 'Übergang']

/** Name, Phase, Einleitung und Hinweise einer Woche bearbeiten – oder die Woche löschen. */
export function WeekForm({ week, workoutCount, onClose }: { week: Week; workoutCount: number; onClose: () => void }) {
  const [label, setLabel] = useState(week.label)
  const [phase, setPhase] = useState<Phase | ''>(week.phase ?? '')
  const [intro, setIntro] = useState(week.intro ?? '')
  const [callouts, setCallouts] = useState(week.callouts.join('\n'))

  async function save(e: React.FormEvent) {
    e.preventDefault()
    await updateWeek(week.id, {
      label: label.trim() || week.label,
      phase: phase || undefined,
      intro: intro.trim() || undefined,
      callouts: lines(callouts),
    })
    onClose()
  }

  async function remove() {
    const msg = workoutCount
      ? `„${week.label}“ mit ${workoutCount} ${workoutCount === 1 ? 'Einheit' : 'Einheiten'} löschen? Erledigte Einheiten bleiben in der Statistik erhalten.`
      : `„${week.label}“ löschen?`
    if (!confirm(msg)) return
    await deleteWeek(week.id)
    onClose()
  }

  return (
    <Sheet title="Woche bearbeiten" onClose={onClose}>
      <form onSubmit={save} className="space-y-4">
        <div className="grid grid-cols-2 gap-3">
          <Field label="Name">
            <input className={inputClass} value={label} onChange={(e) => setLabel(e.target.value)} />
          </Field>
          <Field label="Phase">
            <select className={inputClass} value={phase} onChange={(e) => setPhase(e.target.value as Phase | '')}>
              <option value="">–</option>
              {PHASES.map((p) => (
                <option key={p}>{p}</option>
              ))}
            </select>
          </Field>
        </div>
        <Field label="Einleitung" hint="Kurzer Text zur Woche, z. B. „Entlastungswoche – alles locker“.">
          <textarea className={`${inputClass} min-h-20`} value={intro} onChange={(e) => setIntro(e.target.value)} />
        </Field>
        <Field label="Wichtige Hinweise" hint="Einer pro Zeile – erscheinen auf „Heute“ als gelbe Hinweise.">
          <textarea className={`${inputClass} min-h-20`} value={callouts} onChange={(e) => setCallouts(e.target.value)} />
        </Field>
        <button type="submit" className={`${btnPrimary} w-full`}>
          Speichern
        </button>
        <button type="button" onClick={remove} className={`${btnDanger} w-full`}>
          <Trash2 size={16} aria-hidden /> Woche löschen
        </button>
      </form>
    </Sheet>
  )
}
