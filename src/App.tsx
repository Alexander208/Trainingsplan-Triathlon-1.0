import { lazy, Suspense } from 'react'
import { HashRouter, Route, Routes } from 'react-router-dom'
import { Layout } from './components/Layout'
import { TodayPage } from './features/today/TodayPage'
import { WeekPage } from './features/calendar/WeekPage'
import { PlansPage } from './features/plans/PlansPage'
import { PlanDetailPage } from './features/plans/PlanDetailPage'
import { SettingsPage } from './features/settings/SettingsPage'
import { TemplatesPage } from './features/templates/TemplatesPage'
import { SyncLoginDialog } from './features/sync/SyncLoginDialog'

// Die Statistik (mit der großen Diagramm-Bibliothek) wird erst beim Öffnen geladen – so startet die App schneller.
const DashboardPage = lazy(() => import('./features/dashboard/DashboardPage').then((m) => ({ default: m.DashboardPage })))

// HashRouter (#/woche) statt normaler URLs, weil GitHub Pages
// sonst beim Neuladen einer Unterseite einen 404-Fehler zeigt.
export default function App() {
  return (
    <HashRouter>
      <SyncLoginDialog />
      <Routes>
        <Route element={<Layout />}>
          <Route index element={<TodayPage />} />
          <Route path="woche" element={<WeekPage />} />
          <Route path="plaene" element={<PlansPage />} />
          <Route path="plaene/:planId" element={<PlanDetailPage />} />
          <Route path="plaene/vorlagen" element={<TemplatesPage />} />
          <Route
            path="statistik"
            element={
              <Suspense fallback={<p className="text-sm text-slate-500">Statistik wird geladen …</p>}>
                <DashboardPage />
              </Suspense>
            }
          />
          <Route path="einstellungen" element={<SettingsPage />} />
        </Route>
      </Routes>
    </HashRouter>
  )
}
