import { useState } from 'react'
import { AlertCircle, Info, RefreshCw } from 'lucide-react'
import type { DXCAlert } from 'dexie-cloud-addon'
import { disableSync } from '../../db/sync'
import { btnGrey, btnPrimary, inputClass } from '../../lib/form'
import { useUserInteraction } from './useCloud'

/** Meldungen von Dexie Cloud auf Deutsch (Englisch nur als Rückfall). */
function alertText(a: DXCAlert): string {
  const email = a.messageParams?.email
  switch (a.messageCode) {
    case 'OTP_SENT':
      return `Wir haben dir einen Code${email ? ` an ${email}` : ''} geschickt. Schau auch im Spam-Ordner nach.`
    case 'INVALID_OTP':
      return 'Der Code stimmt nicht oder ist abgelaufen. Bitte prüfe ihn oder fordere einen neuen an.'
    case 'INVALID_EMAIL':
      return 'Bitte gib eine gültige E-Mail-Adresse ein.'
    case 'LICENSE_LIMIT_REACHED':
    case 'NO_SEATS_AVAILABLE':
      return 'In der Sync-Datenbank ist kein freier Platz mehr.'
    case 'USER_NOT_REGISTERED':
    case 'USER_NOT_ACCEPTED':
      return 'Diese E-Mail-Adresse ist für diese Sync-Datenbank nicht freigeschaltet.'
    case 'USER_DEACTIVATED':
      return 'Dieser Zugang wurde deaktiviert.'
    case 'LOGOUT_CONFIRMATION':
      return 'Auf diesem Gerät gibt es noch nicht abgeglichene Änderungen. Beim Abmelden gehen sie verloren.'
    default:
      return a.message
  }
}

const TEXT = {
  email: { title: 'Geräte-Sync: Anmelden', submit: 'Code anfordern' },
  otp: { title: 'Code eingeben', submit: 'Anmelden' },
  'message-alert': { title: 'Hinweis', submit: 'OK' },
  'logout-confirmation': { title: 'Abmelden?', submit: 'Trotzdem abmelden' },
} as const

/**
 * Deutscher Anmelde-Dialog für den Geräte-Sync (ersetzt den englischen Standard-Dialog von Dexie Cloud).
 * Anmeldung ohne Passwort: E-Mail-Adresse eingeben, Code aus der Mail eintippen.
 */
export function SyncLoginDialog() {
  const ui = useUserInteraction()
  const [value, setValue] = useState('')
  const [busy, setBusy] = useState(false)

  // Neuer Schritt → Eingabe leeren
  const [shown, setShown] = useState(ui)
  if (shown !== ui) {
    setShown(ui)
    setValue('')
    setBusy(false)
  }

  if (!ui) return null
  const text = TEXT[ui.type as keyof typeof TEXT] ?? { title: ui.title, submit: ui.submitLabel }
  const field = ui.type === 'email' ? 'email' : ui.type === 'otp' ? 'otp' : undefined

  function submit(e: React.FormEvent) {
    e.preventDefault()
    if (!ui) return
    if (field && !value.trim()) return
    setBusy(true)
    ui.onSubmit(field ? { [field]: value.trim() } : {})
  }

  return (
    <div className="fixed inset-0 z-[60] flex items-end justify-center bg-black/50 backdrop-blur-sm sm:items-center" role="dialog" aria-modal="true" aria-label={text.title}>
      <form
        onSubmit={submit}
        className="w-full max-w-md rounded-t-3xl bg-white px-5 pt-5 pb-[calc(env(safe-area-inset-bottom)+1.25rem)] shadow-2xl sm:rounded-3xl dark:bg-[#141a24]"
      >
        <h2 className="flex items-center gap-2 text-lg font-bold">
          <RefreshCw size={18} className="text-sky-600 dark:text-sky-400" aria-hidden /> {text.title}
        </h2>

        {ui.type === 'email' && (
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
            Melde dich mit deiner E-Mail-Adresse an – auf allen Geräten mit derselben. Du bekommst einen Code per Mail, ein Passwort brauchst du nicht.
          </p>
        )}

        {ui.alerts.map((a, i) => (
          <p
            key={i}
            role={a.type === 'error' ? 'alert' : 'status'}
            className={`mt-3 flex items-start gap-2 rounded-lg px-3 py-2 text-sm ${
              a.type === 'error'
                ? 'bg-red-50 text-red-800 dark:bg-red-500/10 dark:text-red-300'
                : a.type === 'warning'
                  ? 'bg-amber-50 text-amber-800 dark:bg-amber-500/10 dark:text-amber-300'
                  : 'bg-sky-50 text-sky-800 dark:bg-sky-500/10 dark:text-sky-300'
            }`}
          >
            {a.type === 'info' ? <Info size={16} className="mt-0.5 shrink-0" aria-hidden /> : <AlertCircle size={16} className="mt-0.5 shrink-0" aria-hidden />}
            {alertText(a)}
          </p>
        ))}

        {field && (
          <label className="mt-4 block">
            <span className="mb-1 block text-sm font-medium text-slate-600 dark:text-slate-300">{field === 'email' ? 'E-Mail-Adresse' : 'Code aus der Mail'}</span>
            <input
              className={`${inputClass} ${field === 'otp' ? 'text-center font-mono text-lg tracking-[0.3em] uppercase' : ''}`}
              type={field === 'email' ? 'email' : 'text'}
              inputMode={field === 'email' ? 'email' : 'text'}
              autoComplete={field === 'email' ? 'email' : 'one-time-code'}
              autoCapitalize={field === 'otp' ? 'characters' : 'none'}
              autoFocus
              value={value}
              onChange={(e) => setValue(e.target.value)}
              placeholder={field === 'email' ? 'name@beispiel.de' : 'z. B. 44PVKWPP'}
            />
          </label>
        )}

        <div className="mt-5 grid gap-2">
          <button type="submit" disabled={busy || (!!field && !value.trim())} className={`${btnPrimary} w-full`}>
            {busy ? 'Einen Moment …' : text.submit}
          </button>
          {ui.cancelLabel && (
            <button type="button" onClick={() => ui.onCancel()} className={`${btnGrey} w-full`}>
              {ui.type === 'otp' ? 'Andere E-Mail-Adresse' : 'Abbrechen'}
            </button>
          )}
          {(ui.type === 'email' || ui.type === 'otp') && (
            <button
              type="button"
              onClick={() => confirm('Geräte-Sync ausschalten? Die App nutzt dann wieder nur die Daten auf diesem Gerät.') && void disableSync()}
              className="mt-1 text-sm font-medium text-slate-500 underline dark:text-slate-400"
            >
              Sync ausschalten
            </button>
          )}
        </div>
      </form>
    </div>
  )
}
