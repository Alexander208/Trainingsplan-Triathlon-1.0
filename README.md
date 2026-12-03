# TriPlan – Trainings-App für Triathlon, Kraft & Hyrox

Eine Web-App (PWA), die Trainingspläne organisiert, zeigt, welche Einheit heute dran ist,
und einen Überblick über die Leistung gibt. Läuft im Browser und lässt sich aufs iPhone installieren.
Alle Daten bleiben **lokal auf dem Gerät** – es gibt keinen Server.

**Technik:** React + TypeScript + Vite · Tailwind CSS · React Router · lucide-react (Icons)
– später Dexie.js (Datenbank im Browser), Recharts (Diagramme), dnd-kit (Drag & Drop)

---

## Auf dem Mac starten

### 1. Einmalig: Werkzeuge installieren
1. **Node.js** prüfen: Terminal öffnen (`Cmd + Leertaste` → „Terminal“) und eingeben:
   ```bash
   node -v
   ```
   Erscheint eine Versionsnummer ab `v20`, ist alles gut. Sonst die **LTS-Version** von
   [nodejs.org](https://nodejs.org) herunterladen und installieren, danach das Terminal neu öffnen.
2. **Git** prüfen: `git --version`. Falls macOS fragt, ob die „Command Line Developer Tools“
   installiert werden sollen → „Installieren“ klicken.

### 2. Einmalig: Projekt herunterladen
```bash
cd ~/Documents
git clone https://github.com/Alexander208/Trainingsplan-Triathlon-1.0.git
cd Trainingsplan-Triathlon-1.0
git checkout claude/triathlon-training-app-dktej9
npm install
```
`npm install` lädt alle benötigten Bibliotheken in den Ordner `node_modules` (dauert ca. 1 Minute).

### 3. App starten
```bash
npm run dev
```
Dann im Browser **http://localhost:5173** öffnen. Änderungen am Code erscheinen sofort.
Beenden mit `Ctrl + C` im Terminal.

### Neueste Version holen
```bash
git pull
npm install
npm run dev
```

### Auf dem iPhone im gleichen WLAN testen (optional)
```bash
npm run dev -- --host
```
Das Terminal zeigt eine Adresse wie `http://192.168.x.x:5173` – diese in Safari auf dem iPhone öffnen.

---

## Auf dem iPhone installieren

Die App wird automatisch auf **GitHub Pages** veröffentlicht, sobald Code im Branch `main` landet
(siehe `.github/workflows/deploy.yml`):

**https://alexander208.github.io/Trainingsplan-Triathlon-1.0/**

1. Den Link in **Safari** auf dem iPhone öffnen.
2. **Teilen** (Quadrat mit Pfeil) → **„Zum Home-Bildschirm“** → „Hinzufügen“.
3. TriPlan über das neue Icon öffnen und unter **Einstellungen → Daten → Importieren** den Plan
   (`mein-plan.json`, z. B. aus der Dateien-App oder iCloud Drive) laden.

Wichtig: Die installierte App hat auf dem iPhone einen **eigenen Speicher**, getrennt von Safari.
Daten also immer in der installierten App importieren. Updates werden beim nächsten Öffnen automatisch geladen.

**Einmalig auf GitHub einrichten:** Repository → *Settings* → *Pages* → bei „Source“ **GitHub Actions** wählen.

---

## Befehle

| Befehl            | Was passiert                                              |
| ----------------- | --------------------------------------------------------- |
| `npm run dev`     | Entwicklungsserver starten                                |
| `npm run build`   | Fertige Version in den Ordner `dist/` bauen (mit Typprüfung) |
| `npm run preview` | Die gebaute Version lokal ansehen                         |
| `npm run lint`    | Code auf typische Fehler prüfen                           |

## Ordnerstruktur

```
src/
  components/   wiederverwendbare Bausteine (Karte, Navigation, Layout …)
  features/     eine Ordner pro Bereich der App
    today/        „Heute“-Ansicht
    calendar/     Wochenansicht
    plans/        Pläne verwalten
    dashboard/    Statistik
    settings/     Einstellungen
  db/           Datenbank (Dexie/IndexedDB), Backup & Import
  data/         Demo-Daten
  public/       Icons, die unverändert ausgeliefert werden
  scripts/      Hilfsskripte (z. B. Icons erzeugen: node scripts/make-icons.cjs)
  lib/          Hilfsfunktionen (Datum, Dauer/Distanz, Dark Mode, IDs)
  types/        Datenmodell (TypeScript-Typen)
  App.tsx       Seiten/Routen
  index.css     Design-Grundlagen (Tailwind, Farben pro Sportart)
```

## Trainingsplan importieren / Backup

Unter **Einstellungen → Daten**:
- **Importieren**: eine TriPlan-JSON-Datei wählen (z. B. `mein-plan.json` oder ein Backup).
  Gleiche Einträge werden aktualisiert, nicht verdoppelt. Bereits erledigte Einheiten bleiben erledigt.
- **Backup**: speichert alle Daten als JSON-Datei (iPhone: Teilen-Menü → „In Dateien sichern“).
- **Demo laden**: anonyme Beispielwoche zum Ausprobieren.

Aufbau der Datei: `{ "app": "triplan", "schemaVersion": 1, "data": { plans, weeks, workouts, races, settings } }`
– die genauen Felder stehen in `src/types/index.ts`.

## Garmin-Import (kostenlos, ohne Abo)

1. Am Computer [connect.garmin.com](https://connect.garmin.com/modern/activities) öffnen → **Aktivitäten → Alle Aktivitäten**.
2. Nach unten scrollen, bis alle gewünschten Trainings geladen sind (exportiert wird nur, was in der Liste steht).
3. Oben rechts **„CSV exportieren“** → `Activities.csv`.
4. Datei per AirDrop/iCloud aufs iPhone, in TriPlan **Einstellungen → Garmin-Import → Garmin-Datei wählen**.
5. In der Vorschau siehst du, welche Einheiten abgehakt werden und was als „ungeplant“ dazukommt → **übernehmen**.

Mehrfach importieren ist unproblematisch: Schon übernommene Trainings werden erkannt – auch solche, die über Strava kamen.
Die Datei bleibt auf deinem Gerät und wird nirgendwohin hochgeladen.

## Strava-Sync (Garmin → Strava → TriPlan)

> **Hinweis:** Seit Juni 2026 verlangt Strava für eine eigene API-App ein **bezahltes Strava-Abo**.
> Ohne Abo einfach Einheiten in TriPlan von Hand mit „Erledigt“ abhaken.

1. Garmin Connect mit Strava verbinden (Garmin-Connect-App → Einstellungen → Verbundene Apps → Strava).
2. Auf [strava.com/settings/api](https://www.strava.com/settings/api) eine eigene API-App anlegen;
   **Autorisierungs-Callback-Domain:** `alexander208.github.io` (localhost funktioniert automatisch).
3. In TriPlan unter **Einstellungen → Strava** Client-ID und Client-Secret eintragen → „Mit Strava verbinden“.

Danach gleicht TriPlan beim Öffnen automatisch ab (höchstens alle 10 Minuten, oder per Knopf):
gleicher Tag + gleiche Sportart → geplante Einheit wird abgehakt; sonst wird die Aktivität als „ungeplant“ eingetragen.
Zugangsdaten bleiben auf dem Gerät und kommen nicht ins Backup. Code: `src/integrations/`.

## Geräte-Sync (iPhone ↔ Mac)
Über **Dexie Cloud** (Anbieter: Dexie, Schweden). Kostenlos für bis zu 3 Personen, Anmeldung ohne
Passwort per E-Mail-Code. Strava-Zugangsdaten werden nicht abgeglichen.

1. In der App: **Einstellungen → Geräte-Sync** → Adresse der Sync-Datenbank eintragen → „Sync einschalten“.
2. E-Mail-Adresse eingeben, Code aus der Mail eintippen. Auf allen Geräten **dieselbe** E-Mail nehmen.
3. Die bisherigen Daten des Geräts werden übernommen (nur Einträge, die es in der Cloud noch nicht gibt).
4. Neue Nutzer sind zuerst „Testzugang“ (30 Nutzungstage). Damit der Sync dauerhaft läuft: einmal im
   [Dexie Cloud Manager](https://manager.dexie.cloud) anmelden → Datenbank → Users → „Production“ wählen.

Die Adresse und die Zugangsdaten der Datenbank (`dexie-cloud.key`) kommen **nie** ins Repository.

## Datenschutz
Das Repository ist öffentlich. Persönliche Trainingsdaten (z. B. `mein-plan.json`) sind in
`.gitignore` eingetragen und werden **nie** hochgeladen. Sie werden in der App importiert und
bleiben nur auf dem Gerät.

## Fortschritt
- [x] 1. Grundgerüst: Navigation, Dark Mode, README
- [x] 2. Datenbank, Import/Export (JSON), eigener Plan als Importdatei
- [x] 3. „Heute“-Ansicht mit Wettkampf-Countdown
- [x] 4. Veröffentlichung (GitHub Pages) + PWA → aufs iPhone
- [x] 5. Einheit abschließen
- [x] 6. Strava-Sync (Garmin → Strava → TriPlan, automatisch beim Öffnen; braucht Strava-Abo)
- [x] 7. Pläne verwalten (anlegen, ändern, kopieren, löschen; Wochen und Einheiten bearbeiten)
- [x] 8. Einheit-Editor mit Abschnitten, Wiederholungen und Kraftübungen
- [x] 9. Wochenansicht mit Drag & Drop (Umfang je Sportart, Verschieben, Rückgängig)
- [x] 10. Einstellungen & HF-Zonen (Schwellenpuls je Sportart, Testergebnis übernehmen, Zonen bei Einheiten)
- [x] 11. Dashboard (Wochenumfang je Sportart, Planerfüllung, Lauf-Pace, Serien)
- [x] 12. Garmin-Import per CSV-Datei (kostenlos, mit Vorschau, ohne Doppelte)
- [x] 13. Vorlagen für häufige Einheiten (Pläne → Vorlagen, „Aus Vorlage übernehmen“, „Als Vorlage speichern“)
- [x] 14. Geräte-Sync iPhone ↔ Mac (Dexie Cloud, kostenlos bis 3 Personen)

**Version 1 ist fertig.** Ideen für später:
