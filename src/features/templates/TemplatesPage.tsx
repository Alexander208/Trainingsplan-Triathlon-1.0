import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { Link } from 'react-router-dom'
import { ChevronLeft, ChevronRight, Plus, Sparkles } from 'lucide-react'
import { Card } from '../../components/Card'
import { PageHeader } from '../../components/PageHeader'
import { SportIcon } from '../../components/SportIcon'
import { db } from '../../db/db'
import { addDefaultTemplates, DEFAULT_TEMPLATES } from '../../db/templates'
import { btnGrey } from '../../lib/form'
import { formatDistance, formatDuration, plannedTotals, SPORT_LABEL } from '../../lib/workout'
import type { Sport, WorkoutTemplate } from '../../types'
import { WorkoutForm } from '../workouts/WorkoutForm'

const ORDER: Sport[] = ['swim', 'bike', 'run', 'strength', 'other', 'rest']

function facts(t: WorkoutTemplate) {
  const tot = plannedTotals(t)
  return [
    tot.durationMin && formatDuration(tot.durationMin),
    tot.distanceM && formatDistance(tot.distanceM, t.sport),
    t.zone && `Z${t.zone}`,
    t.exercises.length > 0 && `${t.exercises.length} Übungen`,
  ]
    .filter(Boolean)
    .join(' · ')
}

/** Vorlagen verwalten: häufige Einheiten anlegen, bearbeiten, löschen. */
export function TemplatesPage() {
  const [editing, setEditing] = useState<{ template?: WorkoutTemplate }>()
  const [message, setMessage] = useState<string>()
  const templates = useLiveQuery(() => db.templates.toArray())

  const groups = ORDER.map((sport) => ({
    sport,
    list: (templates ?? []).filter((t) => t.sport === sport).sort((a, b) => a.title.localeCompare(b.title, 'de')),
  })).filter((g) => g.list.length > 0)

  const missingDefaults = DEFAULT_TEMPLATES.filter((d) => !templates?.some((t) => t.title.toLowerCase() === d.title.toLowerCase())).length

  async function addDefaults() {
    const n = await addDefaultTemplates()
    setMessage(n ? `${n} Beispiel-Vorlagen hinzugefügt – passe sie gern an.` : 'Alle Beispiele sind schon da.')
  }

  return (
    <>
      <Link to="/plaene" className="mb-2 inline-flex items-center gap-1 text-sm font-medium text-sky-600 dark:text-sky-400">
        <ChevronLeft size={16} aria-hidden /> Pläne
      </Link>
      <PageHeader
        title="Vorlagen"
        action={
          <button
            type="button"
            onClick={() => setEditing({})}
            aria-label="Neue Vorlage"
            className="flex h-10 w-10 items-center justify-center rounded-full bg-sky-600 text-white shadow-sm transition hover:bg-sky-500 active:scale-95"
          >
            <Plus size={20} aria-hidden />
          </button>
        }
      />

      <p className="mb-4 text-sm text-slate-600 dark:text-slate-300">
        Häufige Einheiten einmal anlegen und beim Planen mit <strong>„Aus Vorlage übernehmen“</strong> einfügen. Neue Vorlagen entstehen auch direkt aus
        einer Einheit: <strong>„Als Vorlage speichern“</strong>.
      </p>

      {templates?.length === 0 && (
        <Card className="mb-4">
          <p className="text-slate-600 dark:text-slate-300">Noch keine Vorlagen. Leg mit + eine an oder starte mit ein paar Beispielen.</p>
        </Card>
      )}

      <div className="space-y-5">
        {groups.map((g) => (
          <section key={g.sport} aria-label={SPORT_LABEL[g.sport]}>
            <h2 className="mb-2 text-sm font-semibold tracking-wide text-slate-500 uppercase dark:text-slate-400">{SPORT_LABEL[g.sport]}</h2>
            <ul className="divide-y divide-slate-100 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm dark:divide-white/5 dark:border-white/10 dark:bg-white/5 dark:shadow-none">
              {g.list.map((t) => (
                <li key={t.id}>
                  <button type="button" onClick={() => setEditing({ template: t })} className="flex w-full items-center gap-3 px-4 py-3 text-left active:bg-slate-50 dark:active:bg-white/5">
                    <SportIcon sport={t.sport} size="sm" />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-medium">{t.title}</span>
                      {facts(t) && <span className="block truncate text-sm text-slate-500 dark:text-slate-400">{facts(t)}</span>}
                    </span>
                    <ChevronRight size={18} className="shrink-0 text-slate-400" aria-hidden />
                  </button>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>

      {templates && missingDefaults > 0 && (
        <button type="button" onClick={addDefaults} className={`${btnGrey} mt-5 w-full`}>
          <Sparkles size={16} aria-hidden /> Beispiel-Vorlagen hinzufügen ({missingDefaults})
        </button>
      )}
      {message && (
        <p role="status" className="mt-3 text-sm text-emerald-700 dark:text-emerald-400">
          {message}
        </p>
      )}

      {editing && <WorkoutForm asTemplate template={editing.template} onClose={() => setEditing(undefined)} />}
    </>
  )
}
