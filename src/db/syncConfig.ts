/**
 * Einstellungen für den Geräte-Sync. Liegen im Browser-Speicher (localStorage) dieses Geräts –
 * jedes Gerät wird einmal selbst eingerichtet. Nichts davon kommt ins Backup oder ins Repository.
 */

const URL_KEY = 'triplan-sync-url'
const MIGRATED_KEY = 'triplan-sync-migrated'

function read(key: string): string | undefined {
  try {
    return localStorage.getItem(key) ?? undefined
  } catch {
    return undefined
  }
}
function write(key: string, value?: string) {
  try {
    if (value) localStorage.setItem(key, value)
    else localStorage.removeItem(key)
  } catch {
    /* privater Modus o. Ä. – dann eben ohne Sync */
  }
}

/** Adresse der Dexie-Cloud-Datenbank, z. B. „https://abc123.dexie.cloud“ – leer = Sync aus. */
export function getSyncUrl(): string | undefined {
  return read(URL_KEY)
}
export function setSyncUrl(url?: string) {
  write(URL_KEY, url)
  if (!url) write(MIGRATED_KEY)
}

/** Wurden die bisherigen Gerätedaten schon in die Cloud übernommen? */
export function isMigrated(url: string): boolean {
  return read(MIGRATED_KEY) === url
}
export function setMigrated(url: string) {
  write(MIGRATED_KEY, url)
}

/** Prüft und vereinheitlicht die eingegebene Adresse. */
export function normalizeSyncUrl(raw: string): string | undefined {
  let t = raw.trim().toLowerCase().replace(/\/+$/, '')
  if (!t) return undefined
  if (!/^https?:\/\//.test(t)) t = `https://${t}`
  return /^https:\/\/[a-z0-9]+\.dexie\.cloud$/.test(t) ? t : undefined
}
