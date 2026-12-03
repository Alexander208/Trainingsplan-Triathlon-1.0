import { useSyncExternalStore } from 'react'
import { db } from '../../db/db'

/** Ein Wert, der sich ändern kann und dessen aktuellen Stand man abfragen kann (rxjs BehaviorSubject). */
type Live<T> = { getValue: () => T; subscribe: (fn: (v: T) => void) => { unsubscribe: () => void } }

const noop = () => () => {}

function useLive<T>(subject: Live<T> | undefined): T | undefined {
  return useSyncExternalStore(
    subject
      ? (onChange) => {
          const sub = subject.subscribe(onChange)
          return () => sub.unsubscribe()
        }
      : noop,
    () => subject?.getValue(),
  )
}

/** Angemeldeter Nutzer (nur mit Sync). */
export const useCloudUser = () => useLive(db.cloud?.currentUser)
/** Stand des Abgleichs (nur mit Sync). */
export const useSyncState = () => useLive(db.cloud?.syncState)
/** Was der Anmelde-Dialog gerade anzeigen soll (nur mit Sync). */
export const useUserInteraction = () => useLive(db.cloud?.userInteraction)
