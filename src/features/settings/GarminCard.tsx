import { useEffect, useRef, useState } from 'react'
import { AlertCircle, ArrowRight, CheckCircle2, FileUp } from 'lucide-react'
import { Card } from '../../components/Card'
import { Sheet } from '../../components/Sheet'
import { SportIcon } from '../../components/SportIcon'
import { db } from '../../db/db'
import { applyExternalActivities, previewActivities, type ApplySummary, type Decision, type ExternalActivity } from '../../integrations/activities'
import { parseGarminCsv } from '../../integrations/garminCsv'
import { formatDate } from '../../lib/dates'
import { btnPrimary, inputClass } from '../../lib/form'
import { formatDistance, formatDuration } from '../../lib/workout'

function Row({ d }: { d: Decision }) {
  const a = d.activity
  const facts = [formatDuration(Math.round(a.durationSec / 60)), a.distanceM && formatDistance(a.distanceM, a.sport), a.avgHr && `Ø ${a.avgHr}`]
    .filter(Boolean)
    .join(' · ')
  return (
    <li className={`flex items-center gap-2.5 py-2 ${d.kind === 'known' ? 'opacity-50' : ''}`}>
      <SportIcon sport={a.sport} size="sm" />
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium">
          <span className="text-slate-500 dark:text-slate-400">{formatDate(a.date, { day: 'numeric', month: 'numeric' })}</span> {a.name}
        </p>
        <p className="truncate text-xs text-slate-500 dark:text-slate-400">
          {facts}
          {d.kind === 'match' && (
            <span className="text-emerald-700 dark:text-emerald-400">
              {' '}
              <ArrowRight size={11} className="inline" aria-hidden /> hakt „{d.workout.title}“ ab
            </span>
          )}
          {d.kind === 'new' && <span className="text-sky-700 dark:text-sky-400"> · neu (ungeplant)</span>}
          {d.kind === 'known' && <span> · schon vorhanden</span>}
        </p>
      </div>
    </li>
  )
}

function PreviewSheet({
  activities,
  skipped,
  onClose,
  onDone,
}: {
  activities: ExternalActivity[]
  skipped: number
  onClose: () => void
  onDone: (s: ApplySummary) => void
}) {
  const [from, setFrom] = useState('')
  const [withNew, setWithNew] = useState(true)
  const [decisions, setDecisions] = useState<Decision[]>()
  const [saving, setSaving] = useState(false)

  // Standard: ab Beginn des ersten Plans – sonst kämen evtl. Jahre an alten Trainings dazu
  useEffect(() => {
    void db.plans
      .orderBy('startDate')
      .first()
      .then((p) => setFrom(p?.startDate ?? activities.map((a) => a.date).sort()[0] ?? ''))
  }, [activities])

  const selected = activities.filter((a) => !from || a.date >= from)
  useEffect(() => {
    let cancelled = false
    void previewActivities(activities.filter((a) => !from || a.date >= from)).then((d) => !cancelled && setDecisions(d))
    return () => {
      cancelled = true
    }
  }, [activities, from])

  const matches = decisions?.filter((d) => d.kind === 'match') ?? []
  const news = decisions?.filter((d) => d.kind === 'new') ?? []
  const known = decisions?.filter((d) => d.kind === 'known') ?? []
  const count = matches.length + (withNew ? news.length : 0)
  const shown = [...(decisions ?? [])].reverse() // neueste oben

  async function apply() {
    setSaving(true)
    const take = new Set([...matches, ...(withNew ? news : [])].map((d) => d.activity))
    onDone(await applyExternalActivities(selected.filter((a) => take.has(a))))
  }

  return (
    <Sheet title="Garmin-Trainings übernehmen" onClose={onClose}>
      <label className="block">
        <span className="mb-1 block text-sm font-medium text-slate-600 dark:text-slate-300">Trainings ab</span>
        <input type="date" className={inputClass} value={from} onChange={(e) => setFrom(e.target.value)} />
      </label>

      <div className="mt-3 grid grid-cols-3 gap-2 text-center">
        <div className="rounded-xl bg-emerald-500/10 p-2">
          <p className="text-xl font-bold text-emerald-700 tabular-nums dark:text-emerald-400">{matches.length}</p>
          <p className="text-xs text-slate-600 dark:text-slate-300">hakt Einheiten ab</p>
        </div>
        <div className="rounded-xl bg-sky-500/10 p-2">
          <p className="text-xl font-bold text-sky-700 tabular-nums dark:text-sky-400">{news.length}</p>
          <p className="text-xs text-slate-600 dark:text-slate-300">ungeplant</p>
        </div>
        <div className="rounded-xl bg-slate-500/10 p-2">
          <p className="text-xl font-bold text-slate-600 tabular-nums dark:text-slate-300">{known.length}</p>
          <p className="text-xs text-slate-600 dark:text-slate-300">schon da</p>
        </div>
      </div>

      <label className="mt-3 flex items-start gap-2 text-sm">
        <input type="checkbox" className="mt-0.5 h-5 w-5 accent-sky-600" checked={withNew} onChange={(e) => setWithNew(e.target.checked)} />
        <span>
          Ungeplante Trainings auch eintragen
          <span className="block text-xs text-slate-500 dark:text-slate-400">z. B. zusätzliche Läufe – zählen dann in der Statistik mit.</span>
        </span>
      </label>

      {skipped > 0 && (
        <p className="mt-2 text-xs text-amber-700 dark:text-amber-300">
          {skipped} {skipped === 1 ? 'Zeile konnte' : 'Zeilen konnten'} nicht gelesen werden und {skipped === 1 ? 'wird' : 'werden'} übersprungen.
        </p>
      )}

      <ul className="mt-3 max-h-[40dvh] divide-y divide-slate-100 overflow-y-auto rounded-xl border border-slate-200 px-3 dark:divide-white/5 dark:border-white/10">
        {decisions === undefined && <li className="py-3 text-sm text-slate-500">Wird geprüft …</li>}
        {decisions?.length === 0 && <li className="py-3 text-sm text-slate-500">Keine Trainings in diesem Zeitraum.</li>}
        {shown.map((d) => (
          <Row key={`${d.activity.id}`} d={d} />
        ))}
      </ul>

      <div className="sticky bottom-0 -mx-4 mt-3 bg-white/90 px-4 pt-2 pb-1 backdrop-blur dark:bg-[#141a24]/90">
        <button type="button" disabled={!count || saving || !decisions} onClick={apply} className={`${btnPrimary} w-full`}>
          {count ? `${count} ${count === 1 ? 'Training' : 'Trainings'} übernehmen` : 'Nichts Neues zu übernehmen'}
        </button>
      </div>
    </Sheet>
  )
}

/** Einstellungen → Garmin: Trainings aus der CSV-Datei von Garmin Connect übernehmen (kostenlos, ohne Abo). */
export function GarminCard() {
  const fileRef = useRef<HTMLInputElement>(null)
  const [parsed, setParsed] = useState<{ activities: ExternalActivity[]; skipped: number }>()
  const [message, setMessage] = useState<{ kind: 'ok' | 'error'; text: string }>()

  async function onFile(file?: File) {
    if (!file) return
    setMessage(undefined)
    const r = parseGarminCsv(await file.text())
    if (r.error) setMessage({ kind: 'error', text: r.error })
    else if (!r.activities.length) setMessage({ kind: 'error', text: 'In der Datei wurden keine Trainings gefunden.' })
    else setParsed({ activities: r.activities, skipped: r.skipped.length })
    if (fileRef.current) fileRef.current.value = '' // dieselbe Datei später erneut wählbar
  }

  return (
    <Card className="mt-4">
      <h2 className="mb-1 flex items-center gap-2 font-semibold">
        <span className="flex h-6 w-6 items-center justify-center rounded-md bg-slate-900 text-xs font-black text-white dark:bg-white dark:text-slate-900" aria-hidden>
          G
        </span>
        Garmin-Import
      </h2>
      <p className="mb-3 text-sm text-slate-600 dark:text-slate-300">
        Kostenlos und ohne Abo: Trainings aus Garmin Connect als Datei übernehmen. Passende Einheiten werden automatisch abgehakt.
      </p>

      <details className="mb-3 text-sm">
        <summary className="cursor-pointer font-medium text-slate-600 dark:text-slate-300">So bekommst du die Datei</summary>
        <ol className="mt-2 list-decimal space-y-1.5 pl-5 text-slate-700 dark:text-slate-300">
          <li>
            Am Computer{' '}
            <a href="https://connect.garmin.com/modern/activities" target="_blank" rel="noreferrer" className="font-medium text-sky-600 underline dark:text-sky-400">
              connect.garmin.com
            </a>{' '}
            öffnen und anmelden.
          </li>
          <li>
            Links <strong>Aktivitäten → Alle Aktivitäten</strong>.
          </li>
          <li>
            <strong>Nach unten scrollen</strong>, bis alle gewünschten Trainings geladen sind – exportiert wird nur, was in der Liste steht.
          </li>
          <li>
            Oben rechts <strong>„CSV exportieren“</strong> → die Datei <code className="rounded bg-slate-100 px-1 text-xs dark:bg-white/10">Activities.csv</code> wird geladen.
          </li>
          <li>Per AirDrop oder iCloud Drive aufs iPhone schicken und hier auswählen.</li>
        </ol>
        <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
          Mehrfach importieren ist kein Problem – schon übernommene Trainings werden erkannt (auch solche, die über Strava kamen).
        </p>
      </details>

      <input ref={fileRef} type="file" accept=".csv,text/csv" className="hidden" onChange={(e) => onFile(e.target.files?.[0])} aria-label="Garmin-Datei" />
      <button type="button" onClick={() => fileRef.current?.click()} className={`${btnPrimary} w-full`}>
        <FileUp size={16} aria-hidden /> Garmin-Datei wählen
      </button>

      {message && (
        <div
          role="status"
          className={`mt-3 flex items-start gap-2 rounded-lg px-3 py-2 text-sm ${
            message.kind === 'ok' ? 'bg-emerald-50 text-emerald-800 dark:bg-emerald-500/10 dark:text-emerald-300' : 'bg-red-50 text-red-800 dark:bg-red-500/10 dark:text-red-300'
          }`}
        >
          {message.kind === 'ok' ? <CheckCircle2 size={16} className="mt-0.5 shrink-0" aria-hidden /> : <AlertCircle size={16} className="mt-0.5 shrink-0" aria-hidden />}
          {message.text}
        </div>
      )}

      {parsed && (
        <PreviewSheet
          activities={parsed.activities}
          skipped={parsed.skipped}
          onClose={() => setParsed(undefined)}
          onDone={(s) => {
            setParsed(undefined)
            const parts = [
              s.matched && `${s.matched} ${s.matched === 1 ? 'Einheit' : 'Einheiten'} abgehakt`,
              s.created && `${s.created} ungeplante ${s.created === 1 ? 'Aktivität' : 'Aktivitäten'} eingetragen`,
            ].filter(Boolean)
            setMessage({ kind: 'ok', text: parts.length ? `Fertig: ${parts.join(', ')}.` : 'Nichts Neues übernommen.' })
          }}
        />
      )}
    </Card>
  )
}
