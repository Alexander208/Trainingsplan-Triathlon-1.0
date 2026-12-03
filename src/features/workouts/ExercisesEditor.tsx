import { ArrowDown, ArrowUp, Copy, Plus, Trash2 } from 'lucide-react'
import { btnGrey, parseNum } from '../../lib/form'
import { durationText, move, newExercise, parseDuration } from '../../lib/steps'
import { newId } from '../../lib/id'
import type { StrengthExercise } from '../../types'
import { ParsedInput } from './ParsedInput'

const small =
  'w-full min-w-0 rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-base outline-none focus:border-sky-500 focus:ring-2 focus:ring-sky-500/30 dark:border-white/10 dark:bg-white/5'
const iconBtn =
  'flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 disabled:opacity-30 dark:hover:bg-white/10 dark:hover:text-slate-200'

const positiveInt = (t: string) => {
  const n = parseInt(t)
  return Number.isFinite(n) && n > 0 ? n : undefined
}
const intText = (n?: number) => (n == null ? '' : String(n))
const kgText = (n?: number) => (n == null ? '' : String(n).replace('.', ','))

function Label({ text, children }: { text: string; children: React.ReactNode }) {
  return (
    <label className="block min-w-0">
      <span className="mb-0.5 block text-xs text-slate-500 dark:text-slate-400">{text}</span>
      {children}
    </label>
  )
}

/** Kraft- und Hyrox-Übungen: Name, Sätze × Wiederholungen, Gewicht, Pause (plus Dauer/Distanz für Stationen). */
export function ExercisesEditor({ exercises, onChange }: { exercises: StrengthExercise[]; onChange: (e: StrengthExercise[]) => void }) {
  const update = (id: string, patch: Partial<StrengthExercise>) => onChange(exercises.map((e) => (e.id === id ? { ...e, ...patch } : e)))

  return (
    <div>
      {exercises.length > 0 && (
        <ol className="mb-2 space-y-2">
          {exercises.map((ex, i) => (
            <li key={ex.id} className="space-y-2 rounded-xl border border-slate-200 bg-white p-2.5 dark:border-white/10 dark:bg-white/[0.03]">
              <div className="flex items-center gap-1">
                <span className="w-6 shrink-0 text-sm font-semibold text-slate-400 tabular-nums">{i + 1}.</span>
                <input
                  className={small}
                  value={ex.name}
                  onChange={(e) => update(ex.id, { name: e.target.value })}
                  placeholder="Übung, z. B. Kniebeuge"
                  aria-label={`Übung ${i + 1}`}
                />
                <button type="button" className={iconBtn} disabled={i === 0} onClick={() => onChange(move(exercises, i, -1))} aria-label="Nach oben">
                  <ArrowUp size={16} aria-hidden />
                </button>
                <button type="button" className={iconBtn} disabled={i === exercises.length - 1} onClick={() => onChange(move(exercises, i, 1))} aria-label="Nach unten">
                  <ArrowDown size={16} aria-hidden />
                </button>
              </div>
              <div className="grid grid-cols-4 gap-2">
                <Label text="Sätze">
                  <ParsedInput className={small} value={ex.sets} format={intText} parse={positiveInt} onChange={(v) => update(ex.id, { sets: v })} inputMode="numeric" />
                </Label>
                <Label text="Wdh.">
                  <ParsedInput className={small} value={ex.reps} format={intText} parse={positiveInt} onChange={(v) => update(ex.id, { reps: v })} inputMode="numeric" />
                </Label>
                <Label text="kg">
                  <ParsedInput className={small} value={ex.weightKg} format={kgText} parse={parseNum} onChange={(v) => update(ex.id, { weightKg: v })} inputMode="decimal" />
                </Label>
                <Label text="Pause">
                  <ParsedInput
                    className={small}
                    value={ex.restSec}
                    format={(v) => durationText(v, 's')}
                    parse={(t) => parseDuration(t, 's')}
                    onChange={(v) => update(ex.id, { restSec: v })}
                    placeholder="s"
                    inputMode="decimal"
                  />
                </Label>
              </div>
              <details open={!!(ex.durationSec || ex.distanceM || ex.note)}>
                <summary className="cursor-pointer text-xs font-medium text-slate-500 dark:text-slate-400">Dauer, Distanz, Notiz</summary>
                <div className="mt-2 grid grid-cols-2 gap-2">
                  <Label text="Dauer (z. B. 45 s, 1:30)">
                    <ParsedInput
                      className={small}
                      value={ex.durationSec}
                      format={(v) => durationText(v, 's')}
                      parse={(t) => parseDuration(t, 's')}
                      onChange={(v) => update(ex.id, { durationSec: v })}
                    />
                  </Label>
                  <Label text="Distanz (m)">
                    <ParsedInput className={small} value={ex.distanceM} format={intText} parse={positiveInt} onChange={(v) => update(ex.id, { distanceM: v })} inputMode="numeric" />
                  </Label>
                </div>
                <div className="mt-2">
                  <Label text="Notiz">
                    <input className={small} value={ex.note ?? ''} onChange={(e) => update(ex.id, { note: e.target.value || undefined })} placeholder="z. B. langsam absenken" />
                  </Label>
                </div>
              </details>
              <div className="flex justify-end gap-1">
                <button
                  type="button"
                  onClick={() => onChange([...exercises.slice(0, i + 1), { ...ex, id: newId() }, ...exercises.slice(i + 1)])}
                  className="flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium text-slate-500 hover:bg-slate-100 dark:hover:bg-white/10"
                >
                  <Copy size={13} aria-hidden /> Doppeln
                </button>
                <button
                  type="button"
                  onClick={() => onChange(exercises.filter((e) => e.id !== ex.id))}
                  className="flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium text-red-600 hover:bg-red-500/10 dark:text-red-400"
                >
                  <Trash2 size={13} aria-hidden /> Löschen
                </button>
              </div>
            </li>
          ))}
        </ol>
      )}
      <button type="button" onClick={() => onChange([...exercises, newExercise()])} className={`${btnGrey} w-full`}>
        <Plus size={16} aria-hidden /> Übung
      </button>
    </div>
  )
}
