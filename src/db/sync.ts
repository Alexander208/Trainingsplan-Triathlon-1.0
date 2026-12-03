import Dexie from 'dexie'
import { DATA_TABLES, DB_NAME, db, openLocalDb } from './db'
import { getSyncUrl, isMigrated, setMigrated, setSyncUrl } from './syncConfig'

/**
 * Geräte-Sync über Dexie Cloud (kostenlos bis 3 Nutzer, Anmeldung per E-Mail-Code).
 *
 * Ablauf beim Einschalten:
 *  1. Adresse speichern und App neu laden → App startet mit der Cloud-Datenbank.
 *  2. Anmelden (E-Mail + Code) → Daten aus der Cloud werden geladen.
 *  3. Erst danach werden die bisherigen Gerätedaten übernommen – aber nur Einträge,
 *     die es in der Cloud noch nicht gibt. So überschreibt ein zweites Gerät nichts.
 */

type Subscribable<T> = { subscribe: (fn: (v: T) => void) => { unsubscribe: () => void } }

/** Wartet, bis ein Wert die Bedingung erfüllt. */
function waitFor<T>(obs: Subscribable<T>, ok: (v: T) => boolean): Promise<T> {
  return new Promise((resolve) => {
    let done = false
    let sub: { unsubscribe: () => void } | undefined
    sub = obs.subscribe((v) => {
      if (done || !ok(v)) return
      done = true
      resolve(v)
      sub?.unsubscribe()
    })
    if (done) sub.unsubscribe()
  })
}

/** Felder, die Dexie Cloud selbst verwaltet – beim Kopieren zwischen den Datenbanken weglassen. */
function plain<T extends object>(row: T): T {
  const copy = { ...row } as Record<string, unknown>
  delete copy.realmId
  delete copy.owner
  delete copy.$ts
  return copy as T
}

export interface MigrationResult {
  added: number
}

/** Ergebnis der Übernahme beim letzten Start – für die Meldung in den Einstellungen. */
export let lastMigration: MigrationResult | undefined

/**
 * Übernimmt die bisherigen Gerätedaten einmalig in die Cloud – nach Anmeldung und erstem Abgleich.
 * Gibt `undefined` zurück, wenn nichts zu tun war.
 */
export async function migrateLocalData(): Promise<MigrationResult | undefined> {
  const url = getSyncUrl()
  const cloud = db.cloud
  if (!url || !cloud || isMigrated(url)) return undefined
  await waitFor(cloud.currentUser, (u) => !!u.isLoggedIn)
  await waitFor(cloud.syncState, (s) => s.phase === 'in-sync')
  if (isMigrated(url)) return undefined // anderer Tab war schneller

  let added = 0
  if (await Dexie.exists(DB_NAME)) {
    const local = openLocalDb()
    try {
      for (const name of [...DATA_TABLES, 'integrations'] as const) {
        const rows = (await local.table(name).toArray()) as { id: string }[]
        if (!rows.length) continue
        const target = db.table(name)
        const existing = await target.bulkGet(rows.map((r) => r.id))
        const missing = rows.filter((_, i) => !existing[i]).map(plain)
        if (missing.length) await target.bulkAdd(missing)
        if (name !== 'integrations') added += missing.length
      }
    } finally {
      local.close()
    }
  }
  setMigrated(url)
  lastMigration = { added }
  return lastMigration
}

/** Sync einschalten: Adresse merken und App neu starten. */
export function enableSync(url: string) {
  setSyncUrl(url)
  window.location.reload()
}

/**
 * Sync ausschalten: aktuellen Stand zurück in die Gerätedatenbank kopieren,
 * abmelden und die App ohne Sync neu starten. Die Daten in der Cloud bleiben erhalten.
 */
export async function disableSync() {
  const cloud = db.cloud
  // Nicht angemeldet → in der Cloud-Datenbank ist nichts Neues; die Gerätedaten sind noch unverändert da
  if (cloud?.currentUser.getValue().isLoggedIn) {
    // Letzte Änderungen hochladen – höchstens 10 s warten (offline geht es ohne)
    await Promise.race([cloud.sync({ wait: true, purpose: 'push' }).catch(() => {}), new Promise((r) => setTimeout(r, 10_000))])
    const names = [...DATA_TABLES, 'integrations'] as const
    // Erst alles lesen, dann in einem Rutsch schreiben (zwei Datenbanken nicht in einer Transaktion mischen)
    const data = await Promise.all(names.map((n) => db.table(n).toArray()))
    const local = openLocalDb()
    try {
      await local.transaction('rw', names.map((n) => local.table(n)), async () => {
        for (const [i, name] of names.entries()) {
          await local.table(name).clear()
          await local.table(name).bulkPut(data[i].map(plain))
        }
      })
    } finally {
      local.close()
    }
    try {
      await cloud.logout({ force: true })
    } catch {
      /* egal – die Adresse wird ohnehin vergessen */
    }
  }
  setSyncUrl(undefined)
  window.location.reload()
}
