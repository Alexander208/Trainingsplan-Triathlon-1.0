import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { Link } from 'react-router-dom'
import { BookmarkPlus, Check, ChevronDown, LayoutTemplate, Trash2 } from 'lucide-react'
import { Field } from '../../components/Field'
import { Sheet } from '../../components/Sheet'
import { SportIcon } from '../../components/SportIcon'
import { db } from '../../db/db'
import { createWorkout, deleteWorkout, updateWorkout } from '../../db/plans'
import { cloneExercises, cloneSteps, deleteTemplate, saveTemplate, updateTemplate, type TemplateInput } from '../../db/templates'
import { btnDanger, btnGrey, btnPrimary, inputClass, numText, parseNum } from '../../lib/form'
import { distanceUnit, formatDistance, formatDuration, plannedTotals, SPORT_LABEL, stepTotals } from '../../lib/workout'
import type { Sport, StrengthExercise, Workout, WorkoutStep, WorkoutTemplate, Zone } from '../../types'
import { ExercisesEditor } from './ExercisesEditor'
import { useSettings } from '../../db/settings'
import { zoneLabel, zonesFor } from '../../lib/zones'
import { StepsEditor } from './StepsEditor'

const SPORTS: Sport[] = ['swim', 'bike', 'run', 'strength', 'other', 'rest']
const ZONES: Zone[] = [1, 2, 3, 4, 5]

/** Leere Wiederholungen und namenlose, leere Übungen beim Speichern weglassen. */
function cleanSteps(steps: WorkoutStep[]): WorkoutStep[] {
  return steps.filter((s) => s.kind !== 'repeat' || s.steps.length > 0)
}
function cleanExercises(list: StrengthExercise[]): StrengthExercise[] {
  return list
    .map((e) => ({ ...e, name: e.name.trim() }))
    .filter((e) => e.name || e.sets || e.reps || e.weightKg || e.durationSec || e.distanceM)
    .map((e) => ({ ...e, name: e.name || 'Übung' }))
}

const distanceText = (m: number | undefined, sport: Sport) =>
  m == null ? '' : numText(distanceUnit(sport) === 'km' ? +(m / 1000).toFixed(2) : m)

function templateFacts(t: WorkoutTemplate) {
  const tot = plannedTotals(t)
  return [tot.durationMin && formatDuration(tot.durationMin), tot.distanceM && formatDistance(tot.distanceM, t.sport), t.zone && `Z${t.zone}`]
    .filter(Boolean)
    .join(' · ')
}

/** Aufklappbare Liste der Vorlagen – Tippen übernimmt alle Felder ins Formular. */
function TemplatePicker({ onPick }: { onPick: (t: WorkoutTemplate) => void }) {
  const [open, setOpen] = useState(false)
  const templates = useLiveQuery(() => db.templates.toArray().then((l) => l.sort((a, b) => a.title.localeCompare(b.title, 'de'))))
  return (
    <div className="rounded-xl border border-dashed border-slate-300 dark:border-white/15">
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="flex w-full items-center gap-2 px-3 py-2.5 text-sm font-medium">
        <LayoutTemplate size={16} className="text-sky-600 dark:text-sky-400" aria-hidden />
        <span className="flex-1 text-left">Aus Vorlage übernehmen</span>
        {templates && <span className="text-xs text-slate-500 dark:text-slate-400">{templates.length}</span>}
        <ChevronDown size={16} className={`text-slate-400 transition-transform ${open ? 'rotate-180' : ''}`} aria-hidden />
      </button>
      {open && (
        <ul className="max-h-64 divide-y divide-slate-100 overflow-y-auto border-t border-slate-200 dark:divide-white/5 dark:border-white/10">
          {templates?.length === 0 && (
            <li className="px-3 py-2.5 text-sm text-slate-500 dark:text-slate-400">
              Noch keine Vorlagen. Speichere eine Einheit mit „Als Vorlage speichern“ oder lege unter{' '}
              <Link to="/plaene/vorlagen" className="font-medium text-sky-600 dark:text-sky-400">
                Pläne → Vorlagen
              </Link>{' '}
              Beispiele an.
            </li>
          )}
          {templates?.map((t) => (
            <li key={t.id}>
              <button
                type="button"
                onClick={() => {
                  onPick(t)
                  setOpen(false)
                }}
                className="flex w-full items-center gap-2.5 px-3 py-2 text-left active:bg-slate-50 dark:active:bg-white/5"
              >
                <SportIcon sport={t.sport} size="sm" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium">{t.title}</span>
                  <span className="block truncate text-xs text-slate-500 dark:text-slate-400">{templateFacts(t) || SPORT_LABEL[t.sport]}</span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

/**
 * Einheit planen: Sportart, Tag, Dauer/Distanz, Zone, Puls, Beschreibung,
 * Ablauf in Abschnitten (mit Wiederholungen) und Kraftübungen.
 * Ohne `workout` wird eine neue Einheit angelegt.
 * Mit `asTemplate` wird stattdessen eine Vorlage bearbeitet (ohne Tag, optional, Test).
 */
export function WorkoutForm({
  workout: w,
  template: tpl,
  asTemplate = false,
  planId,
  defaultDate,
  minDate,
  maxDate,
  onClose,
}: {
  workout?: Workout
  /** Vorlage, die bearbeitet wird (nur mit `asTemplate`) */
  template?: WorkoutTemplate
  asTemplate?: boolean
  planId?: string
  defaultDate?: string
  minDate?: string
  maxDate?: string
  onClose: () => void
}) {
  const src: Partial<WorkoutTemplate> | undefined = w ?? tpl
  const [sport, setSport] = useState<Sport>(src?.sport ?? 'run')
  const [title, setTitle] = useState(src?.title ?? SPORT_LABEL.run)
  const [date, setDate] = useState(w?.date ?? defaultDate ?? '')
  const [duration, setDuration] = useState(numText(src?.plannedDurationMin))
  const unit = distanceUnit(sport)
  const [distance, setDistance] = useState(() => distanceText(src?.plannedDistanceM, src?.sport ?? 'run'))
  const [zone, setZone] = useState<Zone | undefined>(src?.zone)
  const [hrMin, setHrMin] = useState(numText(src?.hr?.min))
  const [hrMax, setHrMax] = useState(numText(src?.hr?.max))
  const [hrLabel, setHrLabel] = useState(src?.hr?.label)
  const [target, setTarget] = useState(src?.target ?? '')
  const [description, setDescription] = useState(src?.description ?? '')
  const [badWeather, setBadWeather] = useState(src?.badWeather ?? '')
  const [optional, setOptional] = useState(!!w?.optional)
  const [isTest, setIsTest] = useState(!!w?.isTest)
  const [steps, setSteps] = useState<WorkoutStep[]>(src?.steps ?? [])
  const [exercises, setExercises] = useState<StrengthExercise[]>(src?.exercises ?? [])
  const [saving, setSaving] = useState(false)
  const [savedAsTemplate, setSavedAsTemplate] = useState(false)

  /** Vorlage ins Formular übernehmen (Tag bleibt, wie er ist). */
  function fill(t: WorkoutTemplate) {
    setSport(t.sport)
    setTitle(t.title)
    setDuration(numText(t.plannedDurationMin))
    setDistance(distanceText(t.plannedDistanceM, t.sport))
    setZone(t.zone)
    setHrMin(numText(t.hr?.min))
    setHrMax(numText(t.hr?.max))
    setHrLabel(t.hr?.label)
    setTarget(t.target ?? '')
    setDescription(t.description ?? '')
    setBadWeather(t.badWeather ?? '')
    // neue IDs, damit die Eingabefelder sauber neu aufgebaut werden
    setSteps(cloneSteps(t.steps))
    setExercises(cloneExercises(t.exercises))
    setSavedAsTemplate(false)
  }

  const zones = zonesFor(useSettings(), sport)
  const isRest = sport === 'rest'
  const fromSteps = stepTotals(steps)
  const showSteps = !isRest && (sport !== 'strength' || steps.length > 0)
  const showExercises = sport === 'strength' || sport === 'other' || exercises.length > 0
  const valid = asTemplate || (!!date && (!minDate || date >= minDate) && (!maxDate || date <= maxDate))

  function pickSport(s: Sport) {
    // Titel mitwechseln, solange er noch dem Standardnamen entspricht
    if (!title.trim() || title === SPORT_LABEL[sport]) setTitle(SPORT_LABEL[s])
    if (distanceUnit(s) !== unit) setDistance('') // km ↔ m passt nicht zusammen
    setSport(s)
  }

  /** Die Felder, die Einheit und Vorlage gemeinsam haben. */
  function contentInput(): TemplateInput {
    const dist = parseNum(distance)
    const min = parseNum(hrMin)
    const max = parseNum(hrMax)
    return {
      sport,
      title: title.trim() || SPORT_LABEL[sport],
      description: description.trim() || undefined,
      zone: isRest ? undefined : zone,
      // Ein Text-Label aus dem Import (z. B. „Rad locker“) bleibt erhalten
      hr: isRest || (!min && !max && !hrLabel) ? undefined : { label: hrLabel, min: min && Math.round(min), max: max && Math.round(max) },
      target: target.trim() || undefined,
      plannedDurationMin: isRest ? undefined : parseNum(duration) && Math.round(parseNum(duration)!),
      plannedDistanceM: isRest || !dist ? undefined : Math.round(dist * (unit === 'km' ? 1000 : 1)),
      badWeather: badWeather.trim() || undefined,
      steps: isRest ? [] : cleanSteps(steps),
      exercises: isRest ? [] : cleanExercises(exercises),
    }
  }

  async function save(e: React.FormEvent) {
    e.preventDefault()
    if (!valid) return
    setSaving(true)
    if (asTemplate) {
      if (tpl) await updateTemplate(tpl.id, contentInput())
      else await saveTemplate(contentInput())
      onClose()
      return
    }
    const input = {
      ...contentInput(),
      date,
      optional: optional || undefined,
      isTest: isTest || undefined,
      durationVariable: w?.durationVariable,
    }
    if (w) await updateWorkout(w.id, input)
    else await createWorkout(planId, input)
    onClose()
  }

  /** Aktuellen Stand als Vorlage merken – gleicher Name + Sportart ersetzt die alte Vorlage (nach Rückfrage). */
  async function storeAsTemplate() {
    const input = contentInput()
    const same = (await db.templates.where('sport').equals(input.sport).toArray()).find(
      (t) => t.title.trim().toLowerCase() === input.title.toLowerCase(),
    )
    if (same) {
      if (!confirm(`Es gibt schon eine Vorlage „${same.title}“. Ersetzen?`)) return
      await updateTemplate(same.id, { ...input, steps: cloneSteps(input.steps), exercises: cloneExercises(input.exercises) })
    } else await saveTemplate(input)
    setSavedAsTemplate(true)
  }

  async function remove() {
    if (asTemplate) {
      if (!tpl || !confirm(`Vorlage „${tpl.title}“ löschen? Bereits geplante Einheiten bleiben erhalten.`)) return
      await deleteTemplate(tpl.id)
    } else {
      if (!w || !confirm(`„${w.title}“ löschen?`)) return
      await deleteWorkout(w.id)
    }
    onClose()
  }

  const sheetTitle = asTemplate ? (tpl ? 'Vorlage bearbeiten' : 'Neue Vorlage') : w ? 'Einheit bearbeiten' : 'Neue Einheit'

  return (
    <Sheet title={sheetTitle} onClose={onClose}>
      <form onSubmit={save} className="space-y-4">
        {!w && !asTemplate && <TemplatePicker onPick={fill} />}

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

        <div className={asTemplate ? '' : 'grid grid-cols-[1fr_auto] gap-3'}>
          <Field label="Titel">
            <input className={inputClass} value={title} onChange={(e) => setTitle(e.target.value)} placeholder={SPORT_LABEL[sport]} />
          </Field>
          {!asTemplate && (
            <Field label="Tag">
              <input type="date" className={inputClass} value={date} min={minDate} max={maxDate} onChange={(e) => setDate(e.target.value)} />
            </Field>
          )}
        </div>

        {!isRest && (
          <>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Dauer" unit="min" hint={fromSteps.durationSec ? 'leer = aus dem Ablauf' : undefined}>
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
              {zone && zones && <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{zoneLabel(zone, zones)}</p>}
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
            {!asTemplate && (
            <div className="flex flex-wrap gap-4 text-sm">
              <label className="flex items-center gap-2">
                <input type="checkbox" className="h-5 w-5 accent-sky-600" checked={optional} onChange={(e) => setOptional(e.target.checked)} /> optional
              </label>
              <label className="flex items-center gap-2">
                <input type="checkbox" className="h-5 w-5 accent-sky-600" checked={isTest} onChange={(e) => setIsTest(e.target.checked)} /> Test
              </label>
            </div>
            )}
          </>
        )}

        {showSteps && (
          <section aria-labelledby="h-steps">
            <h3 id="h-steps" className="mb-1 flex items-baseline justify-between font-semibold">
              Ablauf
              {(fromSteps.durationSec > 0 || fromSteps.distanceM > 0) && (
                <span className="text-sm font-medium text-slate-500 tabular-nums dark:text-slate-400">
                  {[
                    fromSteps.distanceM > 0 && formatDistance(fromSteps.distanceM, sport),
                    fromSteps.durationSec > 0 && formatDuration(Math.round(fromSteps.durationSec / 60)),
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </span>
              )}
            </h3>
            <p className="mb-2 text-xs text-slate-500 dark:text-slate-400">
              Dauer z. B. „15“ (min) oder „1:30“, Distanz z. B. „400 m“ oder „5 km“, Pause z. B. „20“ (s).
            </p>
            <StepsEditor steps={steps} sport={sport} onChange={setSteps} />
          </section>
        )}

        {showExercises && (
          <section aria-labelledby="h-ex">
            <h3 id="h-ex" className="mb-2 font-semibold">
              Übungen {exercises.length > 0 && <span className="text-sm font-medium text-slate-500">({exercises.length})</span>}
            </h3>
            <ExercisesEditor exercises={exercises} onChange={setExercises} />
          </section>
        )}

        <div className="sticky bottom-0 -mx-4 bg-white/90 px-4 pt-2 pb-1 backdrop-blur dark:bg-[#141a24]/90">
          <button type="submit" disabled={!valid || saving} className={`${btnPrimary} w-full`}>
            {asTemplate ? 'Vorlage speichern' : w ? 'Speichern' : 'Einheit anlegen'}
          </button>
        </div>
        {!asTemplate && !isRest && (
          <button type="button" onClick={storeAsTemplate} className={`${btnGrey} w-full`}>
            {savedAsTemplate ? (
              <>
                <Check size={16} aria-hidden /> Als Vorlage gespeichert
              </>
            ) : (
              <>
                <BookmarkPlus size={16} aria-hidden /> Als Vorlage speichern
              </>
            )}
          </button>
        )}
        {(asTemplate ? tpl : w) && (
          <button type="button" onClick={remove} className={`${btnDanger} w-full`}>
            <Trash2 size={16} aria-hidden /> {asTemplate ? 'Vorlage löschen' : 'Einheit löschen'}
          </button>
        )}
      </form>
    </Sheet>
  )
}
