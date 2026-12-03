import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { Calculator, FlaskConical, HeartPulse } from 'lucide-react'
import { Card } from '../../components/Card'
import { db } from '../../db/db'
import { updateSettings, useSettings } from '../../db/settings'
import { formatDate } from '../../lib/dates'
import { btnGrey, btnPrimary, inputClass } from '../../lib/form'
import { hrFromTestValue, zonesFromMaxHr, zonesFromThreshold, type ZoneSport } from '../../lib/zones'
import type { Settings, Zone, ZoneRange } from '../../types'
import { ParsedInput } from '../workouts/ParsedInput'

const TABS: { id: ZoneSport; label: string }[] = [
  { id: 'run', label: 'Laufen' },
  { id: 'bike', label: 'Rad' },
  { id: 'swim', label: 'Schwimmen' },
]

const ZONE_INFO: Record<Zone, { name: string; color: string }> = {
  1: { name: 'Regeneration', color: 'bg-slate-400' },
  2: { name: 'Grundlage', color: 'bg-sky-500' },
  3: { name: 'Tempo', color: 'bg-emerald-500' },
  4: { name: 'Schwelle', color: 'bg-amber-500' },
  5: { name: 'Maximal', color: 'bg-rose-500' },
}

const bpm = (t: string) => {
  const n = parseInt(t)
  return n >= 30 && n <= 230 ? n : undefined
}
const bpmText = (n?: number) => (n ? String(n) : '')
const small = `${inputClass} !px-2 !py-1.5 text-center tabular-nums`

/** Letzte erledigte Tests je Sportart mit einem Puls als Ergebnis (z. B. „168 bpm“). */
function useTestResults() {
  return useLiveQuery(async () => {
    const tests = (await db.workouts.where('status').equals('done').toArray())
      .filter((w) => w.isTest && hrFromTestValue(w.result?.testValue))
      .sort((a, b) => b.date.localeCompare(a.date))
    return {
      run: tests.find((w) => w.sport === 'run'),
      bike: tests.find((w) => w.sport === 'bike'),
    }
  }, [])
}

function ZoneTable({ zones, onChange }: { zones: ZoneRange[]; onChange: (z: ZoneRange[]) => void }) {
  const set = (zone: Zone, patch: Partial<ZoneRange>) => onChange(zones.map((r) => (r.zone === zone ? { ...r, ...patch } : r)))
  return (
    <table className="mt-3 w-full text-sm">
      <thead>
        <tr className="text-left text-xs text-slate-500 dark:text-slate-400">
          <th className="pb-1 font-medium">Zone</th>
          <th className="w-20 pb-1 text-center font-medium">von</th>
          <th className="w-20 pb-1 text-center font-medium">bis</th>
        </tr>
      </thead>
      <tbody>
        {zones.map((r) => (
          <tr key={r.zone}>
            <td className="py-1 pr-2">
              <span className="flex items-center gap-2">
                <span className={`flex h-6 w-8 items-center justify-center rounded-md text-xs font-bold text-white ${ZONE_INFO[r.zone].color}`}>Z{r.zone}</span>
                <span className="truncate">{ZONE_INFO[r.zone].name}</span>
              </span>
            </td>
            <td className="px-1 py-1">
              {r.min <= 0 ? (
                <span className="block text-center text-slate-400">–</span>
              ) : (
                <ParsedInput className={small} value={r.min} format={bpmText} parse={bpm} onChange={(v) => v && set(r.zone, { min: v })} inputMode="numeric" aria-label={`Z${r.zone} von`} />
              )}
            </td>
            <td className="px-1 py-1">
              <ParsedInput className={small} value={r.max} format={bpmText} parse={bpm} onChange={(v) => v && set(r.zone, { max: v })} inputMode="numeric" aria-label={`Z${r.zone} bis`} />
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

function SportZones({ sport, settings }: { sport: ZoneSport; settings: Settings }) {
  const tests = useTestResults()
  const key = sport === 'run' ? 'runThresholdHr' : 'bikeThresholdHr'
  const savedLthr = sport === 'swim' ? undefined : settings[key]
  const [lthr, setLthr] = useState<number | undefined>(savedLthr)
  // Nach dem Neuberechnen die Tabelle neu aufbauen, damit die Felder die neuen Werte zeigen
  const [gen, setGen] = useState(0)
  const zones = settings.hrZones[sport]
  const test = sport === 'swim' ? undefined : tests?.[sport]
  const testHr = hrFromTestValue(test?.result?.testValue)

  async function saveZones(z: ZoneRange[] | undefined) {
    await updateSettings({ hrZones: { ...settings.hrZones, [sport]: z } })
  }
  async function replaceZones(z: ZoneRange[]) {
    await saveZones(z)
    setGen((g) => g + 1)
  }

  async function calculate(value = lthr) {
    if (!value || sport === 'swim') return
    if (zones?.length && !confirm('Bisherige Zonen überschreiben?')) return
    await updateSettings({ [key]: value, hrZones: { ...settings.hrZones, [sport]: zonesFromThreshold(value, sport) } })
    setGen((g) => g + 1)
  }

  async function fromMax() {
    if (!settings.maxHr) return
    if (zones?.length && !confirm('Bisherige Zonen überschreiben?')) return
    await replaceZones(zonesFromMaxHr(settings.maxHr))
  }

  async function swimFromRun() {
    const run = settings.hrZones.run
    if (!run?.length) return
    if (zones?.length && !confirm('Bisherige Zonen überschreiben?')) return
    await replaceZones(run.map((r) => ({ ...r, min: r.min > 0 ? r.min - 10 : 0, max: r.max - 10 })))
  }

  return (
    <div>
      {sport === 'swim' ? (
        <>
          <p className="text-sm text-slate-600 dark:text-slate-300">
            Beim Schwimmen liegt der Puls meist etwa <strong>10 Schläge</strong> unter dem beim Laufen (Faustregel).
          </p>
          <button type="button" disabled={!settings.hrZones.run?.length} onClick={swimFromRun} className={`${btnGrey} mt-3 w-full`}>
            <Calculator size={16} aria-hidden /> Laufzonen minus 10 übernehmen
          </button>
          {!settings.hrZones.run?.length && <p className="mt-1 text-xs text-slate-500">Lege zuerst die Laufzonen an.</p>}
        </>
      ) : (
        <>
          <label className="block">
            <span className="mb-1 block text-sm font-medium text-slate-600 dark:text-slate-300">
              Schwellenpuls {sport === 'run' ? 'Laufen' : 'Rad'} <span className="font-normal text-slate-400">(bpm)</span>
            </span>
            <div className="flex gap-2">
              <ParsedInput
                key={savedLthr ?? 'none'}
                className={inputClass}
                value={savedLthr}
                format={bpmText}
                parse={bpm}
                onChange={setLthr}
                inputMode="numeric"
                placeholder={sport === 'run' ? 'z. B. 168' : 'z. B. 160'}
              />
              <button type="button" disabled={!lthr} onClick={() => calculate()} className={`${btnPrimary} shrink-0`}>
                <Calculator size={16} aria-hidden /> Berechnen
              </button>
            </div>
          </label>
          {test && testHr && testHr !== savedLthr && (
            <div className="mt-2 flex items-center gap-2 rounded-lg bg-amber-500/10 px-3 py-2 text-sm text-amber-900 dark:text-amber-100">
              <FlaskConical size={16} className="shrink-0" aria-hidden />
              <span className="min-w-0 flex-1">
                {test.title} vom {formatDate(test.date)}: <strong>{testHr} bpm</strong>
              </span>
              <button type="button" onClick={() => calculate(testHr)} className="shrink-0 font-semibold text-amber-700 underline dark:text-amber-300">
                übernehmen
              </button>
            </div>
          )}
          {!savedLthr && settings.maxHr && (
            <button type="button" onClick={fromMax} className="mt-2 text-sm text-sky-600 underline dark:text-sky-400">
              Noch kein Test? Vorläufig aus Max-Puls ({settings.maxHr}) berechnen
            </button>
          )}
        </>
      )}

      {zones?.length ? (
        <>
          <ZoneTable key={gen} zones={zones} onChange={saveZones} />
          <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">Du kannst jede Grenze von Hand anpassen – sie wird sofort gespeichert.</p>
        </>
      ) : (
        <p className="mt-3 text-sm text-slate-500 dark:text-slate-400">Noch keine Zonen hinterlegt.</p>
      )}
    </div>
  )
}

/** Einstellungen → Herzfrequenz-Zonen für Laufen, Rad und Schwimmen. */
export function ZonesCard() {
  const settings = useSettings()
  const [tab, setTab] = useState<ZoneSport>('run')
  if (!settings) return null

  return (
    <Card className="mt-4">
      <h2 className="mb-1 flex items-center gap-2 font-semibold">
        <HeartPulse size={18} className="text-rose-500" aria-hidden /> Herzfrequenz-Zonen
      </h2>
      <p className="mb-3 text-sm text-slate-600 dark:text-slate-300">
        Die Zonen erscheinen bei jeder Einheit als Pulsbereich, z. B. „Z2 · 148–155 bpm“.
      </p>

      <div className="mb-4 grid grid-cols-2 gap-3">
        <label className="block">
          <span className="mb-1 block text-sm font-medium text-slate-600 dark:text-slate-300">
            Max-Puls <span className="font-normal text-slate-400">(bpm)</span>
          </span>
          <ParsedInput className={inputClass} value={settings.maxHr} format={bpmText} parse={bpm} onChange={(v) => updateSettings({ maxHr: v })} inputMode="numeric" placeholder="optional" />
        </label>
        <label className="block">
          <span className="mb-1 block text-sm font-medium text-slate-600 dark:text-slate-300">
            Ruhepuls <span className="font-normal text-slate-400">(bpm)</span>
          </span>
          <ParsedInput className={inputClass} value={settings.restingHr} format={bpmText} parse={bpm} onChange={(v) => updateSettings({ restingHr: v })} inputMode="numeric" placeholder="optional" />
        </label>
      </div>

      <div className="mb-4 grid grid-cols-3 gap-1 rounded-xl bg-slate-100 p-1 dark:bg-white/5" role="tablist">
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={tab === t.id}
            onClick={() => setTab(t.id)}
            className={`rounded-lg py-2 text-sm font-medium transition ${
              tab === t.id ? 'bg-white text-slate-900 shadow-sm dark:bg-white/15 dark:text-white' : 'text-slate-500 dark:text-slate-400'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      <SportZones key={tab} sport={tab} settings={settings} />

      <details className="mt-4 text-sm">
        <summary className="cursor-pointer font-medium text-slate-600 dark:text-slate-300">Wie finde ich meinen Schwellenpuls?</summary>
        <div className="mt-2 space-y-2 text-slate-600 dark:text-slate-300">
          <p>
            <strong>30-Minuten-Test:</strong> Gut aufwärmen, dann 30 Minuten so schnell wie möglich gleichmäßig laufen bzw. fahren
            (allein, nicht im Wettkampf). Der <strong>Ø-Puls der letzten 20 Minuten</strong> ist dein Schwellenpuls.
          </p>
          <p>Laufen und Rad getrennt testen – der Puls auf dem Rad liegt meist 5–10 Schläge niedriger.</p>
          <p>
            Trägst du das Ergebnis beim Abschließen eines Tests (z. B. „LAUFTEST“) ein, schlägt dir die App den Wert hier zum Übernehmen vor.
          </p>
          <p className="text-xs text-slate-500">Zonen nach Joe Friel. Im Zweifel gelten die Pulsvorgaben deines Trainers.</p>
        </div>
      </details>
    </Card>
  )
}
