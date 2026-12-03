import { useState } from 'react'
import { AlertCircle, CheckCircle2, CloudOff, Loader2, RefreshCw } from 'lucide-react'
import { Card } from '../../components/Card'
import { db } from '../../db/db'
import { disableSync, enableSync, lastMigration } from '../../db/sync'
import { getSyncUrl, normalizeSyncUrl } from '../../db/syncConfig'
import { btnGrey, btnPrimary, inputClass } from '../../lib/form'
import { useCloudUser, useSyncState } from '../sync/useCloud'

const MANAGER_URL = 'https://manager.dexie.cloud'

function StatusLine() {
  const state = useSyncState()
  if (!state) return null
  const busy = state.phase === 'pushing' || state.phase === 'pulling' || state.phase === 'initial' || state.status === 'connecting'
  if (state.license === 'expired')
    return (
      <p className="flex items-center gap-2 text-sm text-red-700 dark:text-red-300">
        <AlertCircle size={16} aria-hidden /> Testzeitraum abgelaufen – Sync pausiert (siehe unten)
      </p>
    )
  if (state.phase === 'error')
    return (
      <p className="flex items-start gap-2 text-sm text-red-700 dark:text-red-300">
        <AlertCircle size={16} className="mt-0.5 shrink-0" aria-hidden /> Fehler beim Abgleich{state.error?.message ? `: ${state.error.message}` : ''}
      </p>
    )
  if (state.phase === 'offline' || state.status === 'offline')
    return (
      <p className="flex items-center gap-2 text-sm text-slate-600 dark:text-slate-300">
        <CloudOff size={16} aria-hidden /> Offline – Änderungen werden abgeglichen, sobald du wieder online bist
      </p>
    )
  if (busy)
    return (
      <p className="flex items-center gap-2 text-sm text-sky-700 dark:text-sky-300">
        <Loader2 size={16} className="animate-spin" aria-hidden /> Wird abgeglichen …
      </p>
    )
  return (
    <p className="flex items-center gap-2 text-sm text-emerald-700 dark:text-emerald-400">
      <CheckCircle2 size={16} aria-hidden /> Alles abgeglichen
    </p>
  )
}

/** Einstellungen → Geräte-Sync: iPhone und Mac über Dexie Cloud abgleichen. */
export function SyncCard() {
  const url = getSyncUrl()
  const user = useCloudUser()
  const [input, setInput] = useState('')
  const [error, setError] = useState<string>()
  const [busy, setBusy] = useState(false)

  function turnOn(e: React.FormEvent) {
    e.preventDefault()
    const u = normalizeSyncUrl(input)
    if (!u) return setError('Die Adresse sieht nicht richtig aus. Sie hat die Form „https://xxxxxxxx.dexie.cloud“.')
    if (!confirm('Sync einschalten? Die App startet neu und fragt nach deiner E-Mail-Adresse.')) return
    enableSync(u)
  }

  async function turnOff() {
    if (!confirm('Sync auf diesem Gerät ausschalten?\n\nDer aktuelle Stand bleibt auf diesem Gerät gespeichert. Die Daten in der Cloud und auf den anderen Geräten bleiben erhalten.')) return
    setBusy(true)
    await disableSync()
  }

  const license = user?.license
  return (
    <Card className="mt-4">
      <h2 className="mb-1 flex items-center gap-2 font-semibold">
        <RefreshCw size={18} className="text-sky-600 dark:text-sky-400" aria-hidden /> Geräte-Sync
      </h2>

      {!url ? (
        <>
          <p className="mb-3 text-sm text-slate-600 dark:text-slate-300">
            Gleicht Pläne, Einheiten, Ergebnisse, Vorlagen und Zonen automatisch zwischen iPhone und Mac ab. Über <strong>Dexie Cloud</strong>: kostenlos
            für bis zu 3 Personen, Anmeldung per E-Mail-Code. Strava-Zugangsdaten bleiben auf dem Gerät.
          </p>
          <form onSubmit={turnOn} className="space-y-2">
            <label className="block">
              <span className="mb-1 block text-sm font-medium text-slate-600 dark:text-slate-300">Adresse der Sync-Datenbank</span>
              <input
                className={inputClass}
                inputMode="url"
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
                value={input}
                onChange={(e) => {
                  setInput(e.target.value)
                  setError(undefined)
                }}
                placeholder="https://xxxxxxxx.dexie.cloud"
              />
            </label>
            {error && <p className="text-sm text-red-700 dark:text-red-300">{error}</p>}
            <button type="submit" disabled={!input.trim()} className={`${btnPrimary} w-full`}>
              Sync einschalten
            </button>
          </form>
          <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
            Deine bisherigen Daten werden nach der Anmeldung übernommen. Die Gerätedaten bleiben zusätzlich als Sicherung erhalten.
          </p>
        </>
      ) : (
        <div className="space-y-3">
          {user?.isLoggedIn ? (
            <p className="text-sm text-slate-600 dark:text-slate-300">
              Angemeldet als <strong className="text-slate-900 dark:text-white">{user.email ?? user.userId}</strong>
            </p>
          ) : (
            <p className="text-sm text-slate-600 dark:text-slate-300">Noch nicht angemeldet.</p>
          )}
          {user?.isLoggedIn && <StatusLine />}
          {lastMigration && lastMigration.added > 0 && (
            <p className="text-sm text-emerald-700 dark:text-emerald-400">{lastMigration.added} Einträge von diesem Gerät in den Sync übernommen.</p>
          )}
          {license?.type === 'eval' && (
            <div className="rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-900 dark:bg-amber-500/10 dark:text-amber-200">
              <p className="font-medium">
                Testzugang{license.evalDaysLeft != null ? ` – noch ${license.evalDaysLeft} Nutzungstage` : ''}
              </p>
              <p className="mt-1">
                Damit der Sync dauerhaft (kostenlos) läuft, stell dich einmal auf einen der 3 freien Plätze um: im{' '}
                <a href={MANAGER_URL} target="_blank" rel="noreferrer" className="font-medium underline">
                  Dexie Cloud Manager
                </a>{' '}
                anmelden → Datenbank → Users → bei deiner E-Mail „Production“ wählen.
              </p>
            </div>
          )}
          <p className="text-xs break-all text-slate-500 dark:text-slate-400">Datenbank: {url}</p>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              disabled={!user?.isLoggedIn || busy}
              onClick={() => void db.cloud?.sync({ wait: false, purpose: 'pull' })}
              className={btnGrey}
            >
              <RefreshCw size={16} aria-hidden /> Jetzt abgleichen
            </button>
            <button type="button" disabled={busy} onClick={turnOff} className={btnGrey}>
              <CloudOff size={16} aria-hidden /> {busy ? 'Moment …' : 'Ausschalten'}
            </button>
          </div>
        </div>
      )}
    </Card>
  )
}
