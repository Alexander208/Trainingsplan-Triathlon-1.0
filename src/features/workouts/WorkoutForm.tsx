import { useState } from 'react'
import { Trash2 } from 'lucide-react'
import { Field } from '../../components/Field'
import { Sheet } from '../../components/Sheet'
import { SportIcon } from '../../components/SportIcon'
import { createWorkout, deleteWorkout, updateWorkout } from '../../db/plans'
import { btnDanger, btnPrimary, inputClass, numText, parseNum } from '../../lib/form'
import { distanceUnit, SPORT_LABEL, stepTotals } from '../../lib/workout'
import type { Sport, Workout, Zone } from '../../types'

const SPORTS: Sport[] = ['swim', 'bike', 'run', 'strength', 'other', 'rest']
const ZONES: Zone[] = [1, 2, 3, 4, 5]

/**
 * Einheit planen: Sportart, Tag, Dauer/Distanz, Zone, Puls, Beschreibung.
 * Ohne `workout` wird eine neue Einheit angelegt.
 * (Abschnitte und Kraftübungen bekommen in Schritt 8 einen eigenen Editor.)
 */
export function WorkoutForm({
  workout: w,
  planId,
  defaultDate,
  minDate,
  maxDate,
  onClose,
}: {
  workout?: Workout
  planId?: string
  defaultDate?: string
  minDate?: string
  maxDate?: string
  onClose: () => void
}) {
  const [sport, setSport] = useState<Sport>(w?.sport ?? 'run')
  const [title, setTitle] = useState(w?.title ?? SPORT_LABEL.run)
  const [date, setDate] = useState(w?.date ?? defaultDate ?? '')
  const [duration, setDuration] = useState(numText(w?.plannedDurationMin))
  const unit = distanceUnit(sport)
  const [distance, setDistance] = useState(() => {
    const m = w?.plannedDistanceM
    return m == null ? '' : numText(distanceUnit(w!.sport) === 'km' ? +(m / 1000).toFixed(2) : m)
  })
  const [zone, setZone] = useState<Zone | undefined>(w?.zone)
  const [hrMin, setHrMin] = useState(numText(w?.hr?.min))
  const [hrMax, setHrMax] = useState(numText(w?.hr?.max))
  const [target, setTarget] = useState(w?.target ?? '')
  const [description, setDescription] = useState(w?.description ?? '')
  const [badWeather, setBadWeather] = useState(w?.badWeather ?? '')
  const [optional, setOptional] = useState(!!w?.optional)
  const [isTest, setIsTest] = useState(!!w?.isTest)
  const [saving, setSaving] = useState(false)

  const isRest = sport === 'rest'
  const fromSteps = w ? stepTotals(w.steps) : { durationSec: 0, distanceM: 0 }
  const valid = !!date && (!minDate || date >= minDate) && (!maxDate || date <= maxDate)

  function pickSport(s: Sport) {
    // Titel mitwechseln, solange er noch dem Standardnamen entspricht
    if (!title.trim() || title === SPORT_LABEL[sport]) setTitle(SPORT_LABEL[s])
    if (distanceUnit(s) !== unit) setDistance('') // km ↔ m passt nicht zusammen
    setSport(s)
  }

  async function save(e: React.FormEvent) {
    e.preventDefault()
    if (!valid) return
    setSaving(true)
    const dist = parseNum(distance)
    const min = parseNum(hrMin)
    const max = parseNum(hrMax)
    const input = {
      sport,
      title: title.trim() || SPORT_LABEL[sport],
      date,
      description: description.trim() || undefined,
      zone: isRest ? undefined : zone,
      // Ein Text-Label aus dem Import (z. B. „Rad locker“) bleibt erhalten
      hr: isRest || (!min && !max && !w?.hr?.label) ? undefined : { label: w?.hr?.label, min: min && Math.round(min), max: max && Math.round(max) },
      target: target.trim() || undefined,
      plannedDurationMin: isRest ? undefined : parseNum(duration) && Math.round(parseNum(duration)!),
      plannedDistanceM: isRest || !dist ? undefined : Math.round(dist * (unit === 'km' ? 1000 : 1)),
      optional: optional || undefined,
      isTest: isTest || undefined,
      durationVariable: w?.durationVariable,
      badWeather: badWeather.trim() || undefined,
    }
    if (w) await updateWorkout(w.id, input)
    else await createWorkout(planId, input)
    onClose()
  }

  async function remove() {
    if (!w || !confirm(`„${w.title}“ löschen?`)) return
    await deleteWorkout(w.id)
    onClose()
  }

  return (
    <Sheet title={w ? 'Einheit bearbeiten' : 'Neue Einheit'} onClose={onClose}>
      <form onSubmit={save} className="space-y-4">
        <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label="Sportart">
          {SPORTS.map((s) => (
            <button
              key={s}
              type="button"
              role="radio"
              aria-checked={sport === s}
              onClick={() => pickSport(s)}
              className={`flex flex-col items-center gap-1 rounded-xl border px-1 py-2 text-xs font-medium transition ${
                sport === s
                  ? 'border-sky-500 bg-sky-500/10 ring-2 ring-sky-500/30'
                  : 'border-slate-200 dark:border-white/10'
              }`}
            >
              <SportIcon sport={s} size="sm" /> {SPORT_LABEL[s]}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-[1fr_auto] gap-3">
          <Field label="Titel">
            <input className={inputClass} value={title} onChange={(e) => setTitle(e.target.value)} placeholder={SPORT_LABEL[sport]} />
          </Field>
          <Field label="Tag">
            <input type="date" className={inputClass} value={date} min={minDate} max={maxDate} onChange={(e) => setDate(e.target.value)} />
          </Field>
        </div>

        {!isRest && (
          <>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Dauer" unit="min">
                <input
                  className={inputClass}
                  inputMode="numeric"
                  value={duration}
                  onChange={(e) => setDuration(e.target.value)}
                  placeholder={fromSteps.durationSec ? String(Math.round(fromSteps.durationSec / 60)) : 'z. B. 60'}
                />
              </Field>
              <Field label="Distanz" unit={unit}>
                <input
                  className={inputClass}
                  inputMode="decimal"
                  value={distance}
                  onChange={(e) => setDistance(e.target.value)}
                  placeholder={fromSteps.distanceM ? numText(unit === 'km' ? fromSteps.distanceM / 1000 : fromSteps.distanceM) : 'optional'}
                />
              </Field>
            </div>

            <div>
              <span className="mb-1 block text-sm font-medium text-slate-600 dark:text-slate-300">Zone</span>
              <div className="grid grid-cols-6 gap-1.5" role="radiogroup" aria-label="Zone">
                {[undefined, ...ZONES].map((z) => (
                  <button
                    key={z ?? 'none'}
                    type="button"
                    role="radio"
                    aria-checked={zone === z}
                    onClick={() => setZone(z)}
                    className={`rounded-lg py-2 text-sm font-semibold transition ${
                      zone === z ? 'bg-sky-600 text-white' : 'bg-slate-100 text-slate-600 dark:bg-white/10 dark:text-slate-300'
                    }`}
                  >
                    {z ? `Z${z}` : '–'}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <Field label="Puls von" unit="bpm">
                <input className={inputClass} inputMode="numeric" value={hrMin} onChange={(e) => setHrMin(e.target.value)} placeholder="optional" />
              </Field>
              <Field label="Puls bis" unit="bpm">
                <input className={inputClass} inputMode="numeric" value={hrMax} onChange={(e) => setHrMax(e.target.value)} placeholder="optional" />
              </Field>
            </div>

            <Field label="Vorgabe" hint="z. B. „5:30 min/km“, „90 U/min“, „locker“">
              <input className={inputClass} value={target} onChange={(e) => setTarget(e.target.value)} />
            </Field>
          </>
        )}

        <Field label="Beschreibung">
          <textarea className={`${inputClass} min-h-24`} value={description} onChange={(e) => setDescription(e.target.value)} />
        </Field>

        {!isRest && (
          <>
            <Field label="Bei schlechtem Wetter" hint="optional, z. B. „Rolle, 60′ statt 90′“">
              <input className={inputClass} value={badWeather} onChange={(e) => setBadWeather(e.target.value)} />
            </Field>
            <div className="flex flex-wrap gap-4 text-sm">
              <label className="flex items-center gap-2">
                <input type="checkbox" className="h-5 w-5 accent-sky-600" checked={optional} onChange={(e) => setOptional(e.target.checked)} /> optional
              </label>
              <label className="flex items-center gap-2">
                <input type="checkbox" className="h-5 w-5 accent-sky-600" checked={isTest} onChange={(e) => setIsTest(e.target.checked)} /> Test
              </label>
            </div>
          </>
        )}

        {w && (w.steps.length > 0 || w.exercises.length > 0) && (
          <p className="rounded-lg bg-slate-100 px-3 py-2 text-sm text-slate-600 dark:bg-white/5 dark:text-slate-300">
            Diese Einheit hat {w.steps.length > 0 && `${w.steps.length} Abschnitte`}
            {w.steps.length > 0 && w.exercises.length > 0 && ' und '}
            {w.exercises.length > 0 && `${w.exercises.length} Übungen`}. Sie bleiben erhalten – bearbeiten kannst du sie im
            nächsten Schritt.
          </p>
        )}

        <button type="submit" disabled={!valid || saving} className={`${btnPrimary} w-full`}>
          {w ? 'Speichern' : 'Einheit anlegen'}
        </button>
        {w && (
          <button type="button" onClick={remove} className={`${btnDanger} w-full`}>
            <Trash2 size={16} aria-hidden /> Einheit löschen
          </button>
        )}
      </form>
    </Sheet>
  )
}
