import { useLiveQuery } from 'dexie-react-hooks'
import { db } from './db'
import { nowIso } from '../lib/id'
import type { Settings } from '../types'

const EMPTY: Settings = { id: 'settings', hrZones: {}, updatedAt: '' }

export async function getSettings(): Promise<Settings> {
  return (await db.settings.get('settings')) ?? EMPTY
}

/** Ändert einzelne Einstellungen, der Rest bleibt erhalten. */
export async function updateSettings(patch: Partial<Omit<Settings, 'id'>>) {
  const current = await getSettings()
  await db.settings.put({ ...current, ...patch, id: 'settings', updatedAt: nowIso() })
}

/** Aktuelle Einstellungen – aktualisiert sich automatisch bei Änderungen. */
export function useSettings(): Settings | undefined {
  return useLiveQuery(() => getSettings(), [])
}
