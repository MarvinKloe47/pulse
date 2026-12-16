# Pulse Training V2 · UI (feature/pulse-training-ui-v2)

Basis: `origin/feature/pulse-training-redesign`. Geändert wurden nur `dist/ui/` und `tests/ui/`. Ein Deployment gab es nicht.
Die UI wird mit `mount(root, store, engine)` eingebunden. Codex erzeugt und entsorgt die Engine (`dist/main.js` auf `integration/pulse-training-v2`).

## Prinzip

Die UI zeigt nur an und leitet weiter. Die Engine liefert:

- Katalog, Suche, Filter, Favoriten, Zuletzt, Auswahl
- Hinzufügen, Tausch, letzte Werte, Bestwerte, Pausentimer, Dauer, Volumen, Rückblick und Wochenplan

Die UI hält nur, was auf dem Bildschirm steht: Suchtext, aktive Filter, die geordnete Auswahl und die Eingaben der Sätze bis zum Speichern.

- Kein eigener Produktivkatalog: `dist/ui/exercise-catalog.js` ist gelöscht.
- Kein eigener Timer oder Favoritenspeicher.
- Keine XP-Berechnung und kein Supabase.
- Nutzertext wird nur als Textknoten eingefügt.

## Die sechs Ansichten

Screenshots liegen unter `tests/ui/screenshots/<320|390|430>/`. Sie werden mit `node tests/ui/screenshots.mjs` erzeugt. Das Skript startet einen eigenen Server auf Port 5193 und meldet Seitenfehler und horizontalen Überlauf.

| # | Ansicht | Datei | Umsetzung gegenüber Konzept |
|---|---|---|---|
| 1 | Training | `01-training` | Reihenfolge: offene Entwürfe, „Heute geplant“, Weitermachen, Wochenrückblick, Vorschlag, Vorlagen, Sportkacheln, Pause, Verlauf. Die Fitnessstudio-Kachel startet ein leeres Training. „Training zusammenstellen“ bzw. „Neu zusammenstellen“ öffnet zuerst die Bibliothek. |
| 2 | Bibliothek | `02-bibliothek`, `10-bibliothek-leer` | Suche und Schnellchips (Alle, Zuletzt, Favoriten, Eigene), Muskel- und Gerätechips. Jeder aktive Filter ist als Chip entfernbar. Auswahl mit Reihenfolgenummer, prüfbar und sortierbar vor dem Hinzufügen. Der leere Zustand bietet eine eigene Übung mit dem Suchbegriff an. |
| 3 | Muskelauswahl | `03-muskeln` | Vorder- und Rückseite sind beschriftet (SVG mit `role=img`). Als Textalternative gibt es eine Liste von Schaltflächen. |
| 4 | Übungsdetails | `04-details`, `04b-details-verlauf`, `11-details-bild` | Zeigt Gerät, Messart, Ausführung (englischer Text gekennzeichnet), eigenen Verlauf und Bestwerte, Alternativen mit Begründung sowie Quelle und Lizenz. Bilder erscheinen nur, wenn freigegeben, sonst eine eigene Illustration mit Abspielen/Pause. |
| 5 | Fokus | `05-fokus`, `12-fokus-eingabe` | „Übung i von n“, Wischen, Satztabelle. „Letztes Mal“ und „Kopieren“ hakt nie ab. Das Satznummer-Menü bietet Aufwärmen und Löschen mit Rückgängig. Die Dock-Leiste mit Pausentimer bleibt über der Tastatur (`--kb` aus visualViewport). |
| 6 | Übersicht | `06-uebersicht` | Fortschritt, Status je Übung. Das Übungsmenü enthält Später, Für heute tauschen, Überspringen, Reihenfolge, Pause, Seite (Physio) und Entfernen. |
| – | Tausch | `07-tauschen`, `07b-nach-tausch` | „Gleiche Bewegung“ (kuratiert, mit Grund) steht getrennt von „Weitere Brustübungen“. Vor dem Bestätigen erscheint eine Zusammenfassung. Bei getippten Werten wird extra nachgefragt. |
| – | Abschluss | `08-abschluss`, `09-gespeichert` | Offene Sätze werden genannt, die Dauer ist bestätigt, Vorlagenänderungen sind optional. Erfolgsmeldung und XP erscheinen erst nach der Bestätigung durch den Store. |
| – | Fehler / große Schrift | `13-speicherfehler`, `14-grosse-schrift` | Der Speicherfehler lässt das Formular stehen und bietet „Erneut versuchen“. Die Ansicht ist bei 200 % Schrift ohne Überlauf. |

Bewegung folgt drei Stufen: 120 ms für Auswahl, 180 ms für Aufklappen, 240 ms für Ansichtswechsel. Mit `prefers-reduced-motion` oder der Profileinstellung gibt es keine Animation.

## Gegenprüfung mit der echten Engine

Für den Probe-Merge wurde ein lokaler, temporärer Worktree aus `origin/integration/pulse-training-v2` mit diesem Branch erstellt. Er lief auf eigenem Port 5196 mit `?mode=local` und synthetischen Eingaben. Gepusht wurde daraus nichts.

Ein Server auf Port 5174 wurde nicht verwendet und dient nicht als Nachweis.

- Codex-Browsertests (`playwright.training.config.js`, eigener Port 5187): **23/23 bestanden**. Darin enthalten sind „full real UI day“, T06 mit echter Engine und „startup injects exactly one engine“.
- Node-Tests aus dem Merge: 71 bestanden, 1 übersprungen, 1 fehlgeschlagen. Der Fehler ist `tests/integration/rls.test.mjs`. Ihm fehlt `@electric-sql/pglite` in `dist/core/node_modules` der lokalen Umgebung. Das ist unabhängig von der UI und tritt auch ohne den Merge auf.
- Eigene Prüfung gegen den echten Katalog: alle 16 Punkte OK, ohne Seitenfehler. Screenshots dazu liegen in `screenshots/echte-engine/R1–R6`:
  - „Pec Deck“ findet „Butterfly“ als ersten Treffer.
  - Das freigegebene Bild „Bankdrücken LH“ lädt in 800 px, mit Lizenz- und Quellenlink.
  - Die Auswahl bleibt über Details und Suchwechsel erhalten.
  - Titelvorschlag „Brusttraining“.
  - T06: „Kabelzug-Flys“ wird mit Grund angeboten. Zwei offene Sätze wandern leer hinüber, Butterfly behält seinen erledigten Satz, der Fokus liegt auf dem Ersatz.
  - Der Entwurf übersteht einen Reload.
  - Abschluss mit „+50 XP“.
  - Der Favorit übersteht einen Neustart.

Bei dieser Prüfung gefunden und behoben:

1. Die UI schickte Hilfsfelder (`_raw`) in Sätzen mit. Der echte Validator lehnt unbekannte Schlüssel ab. Jetzt werden alle `_`-Felder entfernt, und der Mock-Store prüft die Schlüssel wie `dist/core/validation.js`.
2. Die Engine liefert Bild-URLs absolut. Die UI akzeptiert genau die eigenen gebündelten Bilder unter `dist/core/data/images/` und sonst nichts.
3. Ein noch ausstehendes Entwurfs-Speichern trägt die Revision, gegen die getippt wurde. Ein Favorit oder eine neue Übung dazwischen machte daraus einen Konflikt. Jetzt speichert `flushOpenDrafts` vorher.
4. Codex' Tagesablauf-Test erwartet die Fitnessstudio-Kachel als Start eines leeren Trainings. Das ist wiederhergestellt. Eine eigene Übung, die im laufenden Training angelegt wird, kommt direkt hinein.

## T01–T12 · tatsächliche Ergebnisse

Ausgeführt am 16.12.2026 mit `node tests/ui/run-ui.mjs --webkit` (Port 5194, eigener Server): **Chromium 58/58, WebKit 58/58.**
Dazu kommen `node --test tests/ui/*.test.mjs` und das Layout bei 320, 390 und 430 px × drei Szenarien, plus 200 % Schrift.

| Test | Erwartung | Tatsächliches Ergebnis |
|---|---|---|
| T01 Vorlage | Start aus Vorlage, leere Eingaben, Vergleich nur gleiche Übung und gleiches Gerät, Vorlage unverändert | bestanden |
| T02 Erstauswahl | Gym → Brust → drei Übungen in einem Schritt. Titel „Brusttraining“. Abbrechen hinterlässt keinen Entwurf. | bestanden |
| T03 Suchqualität | „Pec Deck“ → Butterfly. Die Auswahl übersteht Filterwechsel. Das Schließen fragt nur bei Auswahl nach. | bestanden; mit echtem Katalog bestätigt |
| T04 Eigene Übung | Ohne Treffer wird eine eigene Übung mit dem Suchbegriff angeboten. Favoriten überstehen einen Neustart. | bestanden; Neustart mit echter Engine bestätigt |
| T05 Schneller Satz | „Letztes Mal“, Abhaken, Kopieren, + Satz. Aufwärmen und Löschen mit Rückgängig über die Satznummer. | bestanden |
| **T06 Butterfly besetzt** | Ein erledigter Satz bleibt, zwei offene Sätze wandern leer zu Kabelzug-Flys, die Vorlage bleibt unverändert. | bestanden (Mock und echte Engine); T06b: getippte Werte erst nach Bestätigung verworfen (`OPEN_VALUES`) |
| T07 Timer | Standardmäßig aus. Die gewählte Dauer startet nach einem bestätigten Satz. +15 s und Überspringen. Der Timer wird aus der Endzeit neu aufgebaut. | bestanden; Sperrbildschirm auf echtem iPhone offen |
| T08 Unterbrechung | Werte überstehen das Minimieren. „Training fortsetzen“ führt zur gleichen Übung. Konflikte werden sichtbar entschieden. | bestanden |
| T09 Woche | Rückblick (7 Kalendertage) und Vorschlag (7 dokumentierte Tage) getrennt. Physio und Spiele sind abgewählt. Ohne Bestätigung wird nichts aktiv. | bestanden |
| T10 Physio | Nur eigene Übungen, keine automatischen Tauschvorschläge | bestanden |
| T11 Zugang | Beschriftete Bedienelemente, Chips per Tastatur, Körperansicht mit Textalternative, reduzierte Bewegung | bestanden |
| T12 Abschluss | Offene Sätze werden genannt. Ein Doppeltipp schließt einmal ab. XP erst nach Erfolg. Retry mit derselben Befehls-ID. | bestanden |

Weitere Tests:

- Physio-Einheit mit Schmerzwerten
- Fußball- und Lauf-Schnellerfassung
- Navigation
- Eingabekorrektur ohne Hilfsfelder im gespeicherten Entwurf
- Leeres Training über die Fitnessstudio-Kachel

## Schnittstellenlücken (für Codex)

1. **Überspringen** ist nur in der UI hinterlegt (Ansichtszustand). Die Session hat kein Feld `skipped`, deshalb geht das Überspringen beim Neuladen verloren.
2. **Geplante Einheit ↔ Entwurf:** Der Core lehnt `occurrenceId` in Entwürfen ab. „Heute geplant“ gilt als begonnen, wenn heute eine Einheit oder ein Entwurf mit gleichem Titel existiert.
3. **Fußball- und Lauf-Schnellerfassung:** Spielart und Distanz landen in der Notiz. Es gibt kein strukturiertes Feld dafür.
4. **Gerätebezeichnungen** sind im Katalog uneinheitlich, etwa „Cable machine“ und „Kabelzug“. Die UI beschriftet das, vereinheitlicht aber nicht.
5. **Pausendauer je Übung** wird in `block.pause` gespeichert. Es gibt keine Nutzereinstellung für den Standard.
6. `buildManualWeekProposal` und `exerciseHistory` stehen im Vertrag, werden von der UI aber noch nicht genutzt. Die Details nutzen `lastValues` und `personalBests`.

## Offen

- Test auf einem echten iPhone (Safari, Tastatur, Home-Indikator).
- T07 mit Sperrbildschirm und Rückkehr nach längerer Zeit.
- RLS-Test, sobald pglite in der Umgebung installiert ist. Der Test liegt in Codex' Verantwortung.
