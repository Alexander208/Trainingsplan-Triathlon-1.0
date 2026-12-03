import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { initDatabase, requestPersistentStorage } from './db/db'
import { migrateLocalData } from './db/sync'
import { startStravaAutoSync } from './integrations/stravaSync'

// Browser bitten, die Trainingsdaten nicht automatisch zu löschen
void requestPersistentStorage()

async function start() {
  // Mit Geräte-Sync: Cloud-Datenbank laden, bevor irgendetwas gelesen wird
  try {
    await initDatabase()
  } catch (e) {
    console.error('Sync konnte nicht gestartet werden – die App läuft ohne Sync weiter.', e)
  }
  // Bisherige Gerätedaten nach der ersten Anmeldung in die Cloud übernehmen (läuft im Hintergrund)
  void migrateLocalData().catch((e) => console.error('Übernahme in den Sync fehlgeschlagen', e))

  // Strava: Anmeldung abschließen (falls gerade von Strava zurück) und automatisch abgleichen.
  // Muss vor dem ersten Rendern laufen, damit die Adresse schon aufgeräumt ist.
  startStravaAutoSync()

  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <App />
    </StrictMode>,
  )
}
void start()
