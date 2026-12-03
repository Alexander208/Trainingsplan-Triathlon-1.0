import { ArrowDown, ArrowUp, Plus, Repeat, Trash2 } from 'lucide-react'
import { btnGrey } from '../../lib/form'
import { durationText, distanceText, KIND_BAR, kindLabel, move, newRepeat, newSegment, parseDistance, parseDuration, STEP_KINDS } from '../../lib/steps'
import type { RepeatStep, SegmentStep, Sport, StepKind, WorkoutStep, Zone } from '../../types'
import { ParsedInput } from './ParsedInput'

const small =
  'w-full min-w-0 rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-base outline-none focus:border-sky-500 focus:ring-2 focus:ring-sky-500/30 dark:border-white/10 dark:bg-white/5 dark:[color-scheme:dark]'
const iconBtn =
  'flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 disabled:opacity-30 dark:hover:bg-white/10 dark:hover:text-slate-200'

const positiveInt = (t: string) => {
  const n = parseInt(t)
  return Number.isFinite(n) && n > 0 ? n : undefined
}
const intText = (n?: number) => (n == null ? '' : String(n))

function Label({ text, children }: { text: string; children: React.ReactNode }) {
  return (
    <label className="block min-w-0">
      <span className="mb-0.5 block text-xs text-slate-500 dark:text-slate-400">{text}</span>
      {children}
    </label>
  )
}

/** Hoch / Runter / Löschen */
function RowActions({ index, count, onMove, onRemove, name }: { index: number; count: number; onMove: (d: -1 | 1) => void; onRemove: () => void; name: string }) {
  return (
    <div className="flex shrink-0">
      <button type="button" className={iconBtn} disabled={index === 0} onClick={() => onMove(-1)} aria-label={`${name} nach oben`}>
        <ArrowUp size={16} aria-hidden />
      </button>
      <button type="button" className={iconBtn} disabled={index === count - 1} onClick={() => onMove(1)} aria-label={`${name} nach unten`}>
        <ArrowDown size={16} aria-hidden />
      </button>
      <button type="button" className={`${iconBtn} hover:!text-red-600`} onClick={onRemove} aria-label={`${name} löschen`}>
        <Trash2 size={16} aria-hidden />
      </button>
    </div>
  )
}

/** Ein einzelner Abschnitt: Art, Name, Dauer/Distanz, Pause, Zone, Puls, Vorgabe. */
function SegmentEditor({
  step,
  sport,
  index,
  count,
  onChange,
  onMove,
  onRemove,
}: {
  step: SegmentStep
  sport: Sport
  index: number
  count: number
  onChange: (s: SegmentStep) => void
  onMove: (d: -1 | 1) => void
  onRemove: () => void
}) {
  const set = (patch: Partial<SegmentStep>) => onChange({ ...step, ...patch })
  const setHr = (patch: { min?: number; max?: number }) => {
    const hr = { ...step.hr, ...patch }
    set({ hr: hr.min || hr.max || hr.label ? hr : undefined })
  }
  const name = step.label || kindLabel(step.kind, sport)

  return (
    <li className="flex gap-2.5 rounded-xl border border-slate-200 bg-white p-2.5 dark:border-white/10 dark:bg-white/[0.03]">
      <span className={`w-1 shrink-0 rounded-full ${KIND_BAR[step.kind]}`} aria-hidden />
      <div className="min-w-0 flex-1 space-y-2">
        <div className="flex items-center gap-2">
          <select
            className={`${small} !w-auto`}
            value={step.kind}
            onChange={(e) => set({ kind: e.target.value as StepKind })}
            aria-label="Art des Abschnitts"
          >
            {STEP_KINDS.map((k) => (
              <option key={k} value={k}>
                {kindLabel(k, sport)}
              </option>
            ))}
          </select>
          <div className="flex-1" />
          <RowActions index={index} count={count} onMove={onMove} onRemove={onRemove} name={name} />
        </div>
        <input
          className={small}
          value={step.label ?? ''}
          onChange={(e) => set({ label: e.target.value || undefined })}
          placeholder={`Name (z. B. ${step.kind === 'work' ? 'Schwelle' : kindLabel(step.kind, sport)})`}
          aria-label="Name des Abschnitts"
        />
        <div className="grid grid-cols-3 gap-2">
          <Label text="Dauer">
            <ParsedInput
              className={small}
              value={step.durationSec}
              format={(v) => durationText(v)}
              parse={(t) => parseDuration(t)}
              onChange={(v) => set({ durationSec: v })}
              placeholder="min"
              inputMode="decimal"
            />
          </Label>
          <Label text="Distanz">
            <ParsedInput
              className={small}
              value={step.distanceM}
              format={(v) => distanceText(v, sport)}
              parse={(t) => parseDistance(t, sport)}
              onChange={(v) => set({ distanceM: v })}
              placeholder={sport === 'swim' ? 'm' : 'm / km'}
            />
          </Label>
          <Label text="Pause danach">
            <ParsedInput
              className={small}
              value={step.restSec}
              format={(v) => durationText(v, 's')}
              parse={(t) => parseDuration(t, 's')}
              onChange={(v) => set({ restSec: v })}
              placeholder="s"
              inputMode="decimal"
            />
          </Label>
        </div>
        <div className="grid grid-cols-6 gap-1" role="radiogroup" aria-label={`Zone ${name}`}>
          {([undefined, 1, 2, 3, 4, 5] as (Zone | undefined)[]).map((z) => (
            <button
              key={z ?? 'none'}
              type="button"
              role="radio"
              aria-checked={step.zone === z}
              onClick={() => set({ zone: z })}
              className={`rounded-md py-1 text-xs font-semibold transition ${
                step.zone === z ? 'bg-sky-600 text-white' : 'bg-slate-100 text-slate-600 dark:bg-white/10 dark:text-slate-300'
              }`}
            >
              {z ? `Z${z}` : '–'}
            </button>
          ))}
        </div>
        <details className="text-sm" open={!!(step.hr || step.target || step.cadence || step.note)}>
          <summary className="cursor-pointer text-xs font-medium text-slate-500 dark:text-slate-400">Puls, Vorgabe, Notiz</summary>
          <div className="mt-2 space-y-2">
            <div className="grid grid-cols-2 gap-2">
              <Label text="Puls von (bpm)">
                <ParsedInput className={small} value={step.hr?.min} format={intText} parse={positiveInt} onChange={(v) => setHr({ min: v })} inputMode="numeric" />
              </Label>
              <Label text="Puls bis (bpm)">
                <ParsedInput className={small} value={step.hr?.max} format={intText} parse={positiveInt} onChange={(v) => setHr({ max: v })} inputMode="numeric" />
              </Label>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <Label text="Vorgabe">
                <input className={small} value={step.target ?? ''} onChange={(e) => set({ target: e.target.value || undefined })} placeholder="z. B. 4:45 min/km" />
              </Label>
              <Label text={sport === 'bike' ? 'Trittfrequenz' : 'Frequenz'}>
                <input className={small} value={step.cadence ?? ''} onChange={(e) => set({ cadence: e.target.value || undefined })} placeholder="z. B. 90–95" />
              </Label>
            </div>
            <Label text="Notiz">
              <input className={small} value={step.note ?? ''} onChange={(e) => set({ note: e.target.value || undefined })} />
            </Label>
          </div>
        </details>
      </div>
    </li>
  )
}

/** Wiederholungsblock: „4×“ mit eigenen Abschnitten darin. */
function RepeatEditor({
  step,
  sport,
  index,
  count,
  onChange,
  onMove,
  onRemove,
}: {
  step: RepeatStep
  sport: Sport
  index: number
  count: number
  onChange: (s: RepeatStep) => void
  onMove: (d: -1 | 1) => void
  onRemove: () => void
}) {
  const setInner = (steps: SegmentStep[]) => onChange({ ...step, steps })
  return (
    <li className="rounded-xl border-2 border-dashed border-slate-300 p-2.5 dark:border-white/15">
      <div className="mb-2 flex items-center gap-2">
        <Repeat size={16} className="shrink-0 text-slate-500" aria-hidden />
        <ParsedInput
          className={`${small} !w-16 text-center font-semibold`}
          value={step.times}
          format={intText}
          parse={positiveInt}
          onChange={(v) => onChange({ ...step, times: v ?? step.times })}
          inputMode="numeric"
          aria-label="Anzahl Wiederholungen"
        />
        <span className="font-semibold">×</span>
        <input
          className={small}
          value={step.label ?? ''}
          onChange={(e) => onChange({ ...step, label: e.target.value || undefined })}
          placeholder="Name (optional)"
          aria-label="Name der Wiederholung"
        />
        <RowActions index={index} count={count} onMove={onMove} onRemove={onRemove} name={`${step.times}× Wiederholung`} />
      </div>
      <ol className="space-y-2">
        {step.steps.map((s, i) => (
          <SegmentEditor
            key={s.id}
            step={s}
            sport={sport}
            index={i}
            count={step.steps.length}
            onChange={(n) => setInner(step.steps.map((x) => (x.id === n.id ? n : x)))}
            onMove={(d) => setInner(move(step.steps, i, d))}
            onRemove={() => setInner(step.steps.filter((x) => x.id !== s.id))}
          />
        ))}
      </ol>
      <button type="button" onClick={() => setInner([...step.steps, newSegment('work')])} className={`${btnGrey} mt-2 w-full !py-2`}>
        <Plus size={15} aria-hidden /> Abschnitt in Wiederholung
      </button>
    </li>
  )
}

/** Ablauf einer Einheit bearbeiten: Abschnitte und Wiederholungsblöcke. */
export function StepsEditor({ steps, sport, onChange }: { steps: WorkoutStep[]; sport: Sport; onChange: (s: WorkoutStep[]) => void }) {
  const replace = (n: WorkoutStep) => onChange(steps.map((x) => (x.id === n.id ? n : x)))
  return (
    <div>
      {steps.length > 0 && (
        <ol className="mb-2 space-y-2">
          {steps.map((s, i) => {
            const common = {
              sport,
              index: i,
              count: steps.length,
              onMove: (d: -1 | 1) => onChange(move(steps, i, d)),
              onRemove: () => onChange(steps.filter((x) => x.id !== s.id)),
            }
            return s.kind === 'repeat' ? (
              <RepeatEditor key={s.id} step={s} onChange={replace} {...common} />
            ) : (
              <SegmentEditor key={s.id} step={s} onChange={replace} {...common} />
            )
          })}
        </ol>
      )}
      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          // Erster Abschnitt ist meist das Aufwärmen, danach Belastung
          onClick={() => onChange([...steps, newSegment(steps.length === 0 ? 'warmup' : 'work')])}
          className={`${btnGrey} !px-2`}
        >
          <Plus size={16} aria-hidden /> Abschnitt
        </button>
        <button type="button" onClick={() => onChange([...steps, newRepeat()])} className={`${btnGrey} !px-2`}>
          <Repeat size={16} aria-hidden /> Wiederholung
        </button>
      </div>
    </div>
  )
}
