import Dexie, { type EntityTable } from 'dexie'
import type {} from 'dexie-cloud-addon' // nur Typen (db.cloud) – der Code wird erst bei Bedarf geladen
import type { Integration, Plan, Race, Settings, Week, Workout, WorkoutTemplate } from '../types'
import { getSyncUrl } from './syncConfig'

/** Die Sync-Schnittstelle von Dexie Cloud */
export type CloudApi = Dexie['cloud']

/**
 * Die Datenbank liegt im Browser (IndexedDB) – also auf diesem Gerät.
 * Mit eingeschaltetem Geräte-Sync (Dexie Cloud) wird sie zusätzlich mit iPhone/Mac abgeglichen.
 */
export type TriPlanDB = Omit<Dexie, 'cloud'> & {
  plans: EntityTable<Plan, 'id'>
  weeks: EntityTable<Week, 'id'>
  workouts: EntityTable<Workout, 'id'>
  races: EntityTable<Race, 'id'>
  settings: EntityTable<Settings, 'id'>
  /** Zugangsdaten für Strava & Co. – bleiben auf dem Gerät, kommen NICHT ins Backup und NICHT in den Sync. */
  integrations: EntityTable<Integration, 'id'>
  /** Vorlagen für häufige Einheiten */
  templates: EntityTable<WorkoutTemplate, 'id'>
  /** Nur vorhanden, wenn der Geräte-Sync eingeschaltet ist. */
  cloud?: CloudApi
}

export const DB_NAME = 'triplan'
/** Tabellen mit Trainingsdaten (ohne die gerätegebundenen Verbindungen). */
export const DATA_TABLES = ['plans', 'weeks', 'workouts', 'races', 'settings', 'templates'] as const

/**
 * Die Strings bei `stores` legen fest, nach welchen Feldern schnell gesucht
 * werden kann (Index). Alle anderen Felder werden trotzdem gespeichert.
 * Wenn sich das Schema ändert, kommt eine neue `version(n)` dazu – alte Daten bleiben erhalten.
 */
export function defineSchema(d: Dexie) {
  d.version(1).stores({
    plans: 'id, startDate, updatedAt',
    weeks: 'id, planId, [planId+index], startDate',
    workouts: 'id, date, planId, weekId, status, sport, brickGroupId, updatedAt',
    races: 'id, date',
    settings: 'id',
  })
  // Version 2: neue Tabelle für Verbindungen (Strava). Bestehende Daten bleiben erhalten.
  d.version(2).stores({
    integrations: 'id',
  })
  // Version 3: Vorlagen für häufige Einheiten
  d.version(3).stores({
    templates: 'id, sport, updatedAt',
  })
}

/** Die normale Datenbank nur auf diesem Gerät. */
export function openLocalDb(): TriPlanDB {
  const d = new Dexie(DB_NAME)
  defineSchema(d)
  return d as unknown as TriPlanDB
}

/**
 * Die Datenbank, mit der die ganze App arbeitet.
 * `let` statt `const`: Bei eingeschaltetem Sync tauscht `initDatabase()` sie vor dem Start
 * gegen die Cloud-Variante aus (alle Stellen, die `db` importieren, sehen dann automatisch die neue).
 */
export let db: TriPlanDB = openLocalDb()

/**
 * Vor dem ersten Rendern aufrufen. Ist der Geräte-Sync eingeschaltet, wird die Cloud-Erweiterung
 * erst jetzt geladen – ohne Sync bleibt die App so schlank und schnell wie vorher.
 */
export async function initDatabase(): Promise<void> {
  const url = getSyncUrl()
  if (!url) return
  const { default: dexieCloud } = await import('dexie-cloud-addon')
  // Eigener Name (triplan-<id>) – die bisherige Gerätedatenbank bleibt unverändert als Sicherung liegen
  const cloudDb = new Dexie(DB_NAME, { addons: [dexieCloud] })
  defineSchema(cloudDb)
  cloudDb.cloud.configure({
    databaseUrl: url,
    requireAuth: true,
    // Strava-Zugangsdaten bleiben auf dem Gerät
    unsyncedTables: ['integrations'],
    // Eigener, deutscher Anmelde-Dialog (siehe SyncLoginDialog)
    customLoginGui: true,
    socialAuth: false,
  })
  db = cloudDb as unknown as TriPlanDB
}

/**
 * Bittet den Browser, die Daten dauerhaft zu behalten.
 * Wichtig auf dem iPhone: Ohne diese Bitte darf Safari Daten bei Speichermangel löschen.
 */
export async function requestPersistentStorage(): Promise<boolean> {
  try {
    if (navigator.storage?.persisted && (await navigator.storage.persisted())) return true
    return (await navigator.storage?.persist?.()) ?? false
  } catch {
    return false
  }
}
