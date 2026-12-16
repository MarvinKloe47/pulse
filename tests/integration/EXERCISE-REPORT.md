# Exercise Engine – Übergabe und Testbericht

16.12.2026, Branch `feature/pulse-exercise-engine`, abgeleitet von `integration/pulse-1`. Früher API-Commit `8b48bfc`, Implementierung `3d9b0f0`, zusätzliche Konflikttests `a8b7cff`, Idempotenzkorrektur `995b529`. Die abschließenden Testläufe beziehen sich auf `995b529`; nachfolgende Änderungen betreffen nur Dokumentation und Testbelege.

## Gelieferter Funktionsumfang

- 675 lokale Übungen mit stabiler ID, DE/EN-Namen, Suchbegriffen, Muskeln, Gerät, Beschreibung, Messart und individuellen Quellen-/Lizenzangaben. Alle 62 Vorgaben aus Remote-Commit `2b93cda` werden direkt gegen dessen Text getestet; Frontendcode wurde nicht übernommen. 613 passende deutsche/englische wger-Einträge ergänzen sie. 24 eindeutig zugeordnete Bilder liegen lokal.
- Favoriten, zuletzt abgeschlossene Übungen, deduplizierte atomare Mehrfachauswahl, eigene Übungen und unveränderliche Vorlagenversionen.
- Geräte-/messartspezifische letzte bestätigte Sätze und Bestleistungen; exaktes Dezimalvolumen, keine warm-up- oder Entwurfsbestleistungen. Laufpace separat, keine Körpergewichtsschätzung.
- Optionale persistierte Pausentimer, Dauer aus Entwurfszeitstempeln, bestätigte Abschlussdauer, automatisches zusammengefasstes Speichern und Wiederaufnahme nach Neustart. Ein Konflikt behält die Eingabe und verlangt bewusste Auflösung. Dieselbe Befehls-ID erzeugt nach Abschluss/Abbruch keine zweite Änderung.
- Nach sieben unterschiedlichen protokollierten Kalendertagen eine bearbeitbare Wochenvorschau. Aktivierung nur ausdrücklich, ersetzen nur mit Bestätigung. Historische Planversionen bleiben erhalten. Sport/Physio unabhängig, Physio und Spiele zunächst abgewählt, keine automatische Physio-Steigerung. Keine zukünftigen Ist-Einträge oder XP aus dem Plan.

## Claude-Anbindung

Verbindlich: [exercise-api.md](../../contract/exercise-api.md), v1.1. Einstieg:

```js
import {createExerciseEngine} from './core/exercise-engine.js';
const engine = await createExerciseEngine({store});
const result = engine.search({query:'Brust',limit:30});
const created = await engine.startSession({sportId:'vorhandene-sport-id',title:'Training'});
if (created.ok) await engine.addExercises(created.sessionId,result.items.slice(0,2).map(e=>e.id));
// Formulardaten aus engine.drafts() bearbeiten, bestehende Block-/Satz-IDs erhalten:
// await engine.scheduleDraft(updatedSession);
// Vor Navigation oder Abschluss: await engine.flushDraft(sessionId).
// Beim Aufräumen engine.dispose(), der gemeinsam genutzte Store bleibt bestehen.
```

Die UI muss Fehlercodes behandeln und bei CONFLICT `pendingDraft()` zur manuellen Übernahme anbieten. Zur Speicherung vollständige Sitzungsobjekte verwenden; bestätigte Werte nie aus Vorlagen übernehmen. Lizenz-/Urheberangaben der angezeigten Texte und Bilder zugänglich darstellen. Ein Bereich ohne aktivierte Sport-ID muss zuerst über bestehendes `MOVEMENT_SETTINGS` eingerichtet werden.

Die bisherigen Frontenddateien unter `dist/ui/` sowie `dist/main.js` und `dist/index.html` bleiben unverändert. Die neue Trainingsoberfläche von Claude ist daher noch separat anzubinden und gemeinsam abzunehmen. Es wurde kein zweites Trainingsfrontend gebaut. GitHub enthält Vertrag und Engine auf demselben Featurebranch; weder Main noch produktive Integration wurden überschrieben.

## Verifikation und Belege

Windows, Node 24, Chromium und WebKit mit iPhone-13-Profil. Beide Node-Läufe: 64 Tests, 63 bestanden, ein bewusst gesperrter echter Cloudtest übersprungen; keine Fehler. Zehn neue Coretests prüfen die Engine. Der bestehende SQL/RLS-Test arbeitet ausschließlich mit PostgreSQL im Arbeitsspeicher.

Abschließender Browserlauf: **42/42 bestanden**, 21 Fälle je Chromium/WebKit, keine übersprungenen oder instabilen Fälle. `git diff d943494 -- dist/ui dist/main.js dist/index.html supabase` ist leer. Gitleaks über alle lokalen Commits meldet keine gefundenen Zugangsdaten. Ignorierte Laufzeitdateien und lokale Konfiguration werden nicht mitgeliefert.

```powershell
npm ci
npm --prefix dist/core ci
$env:TZ='Europe/Berlin'
npm test
$env:TZ='UTC'
npm test
Remove-Item Env:TZ
npx playwright install chromium webkit
npm run test:browser
```

Belege: [Node Berlin](results-exercise-node.txt), [Node UTC](results-exercise-node-utc.txt), [Browserfälle und Ergebnis](results-exercise-browser.json). Neue Browserfälle verwenden den echten lokalen Store und die echte Engine: lokale Bilder, Favoriten, Mehrfachauswahl, Autosave, Neustart, Timer, Offline-Fallback und Konflikt zweier echter Tabs nach Refresh. Die bisherige UI-/Signup-Suite läuft zusätzlich unverändert, einschließlich 34 älterer Mock-Szenarien je Browser. Browserprüfungen verwenden ausdrücklich `?mode=local`; Testkonten/Passwörter werden nicht benötigt.

## Supabase, Grenzen und nächster Schritt

Die neuen Felder liegen im vorhandenen validierten JSON-Datenvertrag. Leere Standardwerte ergänzen ältere Daten; vorhandene IDs, Historie, XP und Inventar werden erhalten. Persistenz und Benutzerwechsel wurden zusätzlich mit dem Supabase-Adapter-Testdouble geprüft. Keine neue SQL-Migration, keine externen Datenbankänderungen, keine Löschung und keine Engine-Schreibtests am echten Cloudprojekt. Der gezielt freizugebende spätere Cloudtest sollte Vorlagen/Entwürfe auf zwei Geräten mit einem separaten Testkonto prüfen. Die bestehende Konfiguration mit ausschließlich Publishable Key bleibt verwendbar.

Der Katalog arbeitet ohne Übungs-API im Browser. Vollständiger Neustart der gesamten Webanwendung ohne erreichbaren Appserver ist damit nicht zugesichert; das ist keine Service-Worker-Implementierung. Die 62 Startvorgaben besitzen keine Quellbeschreibung. Communitybeschreibungen sind nicht von Pulse medizinisch geprüft, abgeleitete Messarten bleiben editierbar. Details und Lizenzen: [Quellenbericht](../../docs/exercise-sources.md).

Lokaler Server: `http://127.0.0.1:5174/?mode=local`, im eigenen WLAN `http://192.168.2.31:5174/?mode=local`. Er liefert die bestehende integrierte Oberfläche; die neuen Enginefunktionen werden durch Claude sichtbar gemacht. Nächster Schritt: Claudes UI mit dem Featurebranch zusammenführen, Fehler-/Lizenzdarstellung und neue Trainingsabläufe gemeinsam prüfen. Keine Veröffentlichung und kein produktives Deployment durchgeführt.
