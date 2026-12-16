# Pulse UI · Entwicklung und Tests

`dist/ui/app.js` exportiert `mount(root, store, engine)` und gibt eine Abmeldefunktion zurück (Training V2: siehe [TRAINING-V2.md](TRAINING-V2.md)). Die UI greift nur über den Store-Vertrag zu: kein Supabase, kein Storage, keine XP-Berechnung, keine Beispieldaten.

## Starten

```
node tests/ui/serve.mjs
```

- Entwicklung mit Mock: http://localhost:5173/tests/ui/dev.html (`?scenario=empty|figma&mode=local|supabase`)
- Mock-Login im Modus `supabase`: `a@test.local` / `test-a`, `b@test.local` / `test-b` (nur Mock, keine echten Konten)
- Browsertests: http://localhost:5173/tests/ui/run.html (Ergebnis auch in `window.__results`)
- Node-Tests: `node --test tests/ui/*.test.mjs`

Der Mock in `mock-store.js` ist ein Testdouble. Seine vereinfachten Regeln (XP, Quests, Bestand) dienen nur dazu, plausible Antworten zu liefern.

## Abgestimmter Vertrag auf integration/pulse-1

Alle acht Annahmen sind geprüft und umgesetzt. Der vollständige tatsächliche Vertrag steht in [contract/INTEGRATION.md](../../contract/INTEGRATION.md).

1. `EXERCISE_SAVE` und `TEMPLATE_SAVE`: payload ist das Objekt selbst (`{id,name,…}`), nicht `{exercise}`.
2. `read()` liefert abgeschlossene Sessions als `entry.details`; kanonische Persistenz/Export unter `entry.session`. Keine doppelte Minuten- oder XP-Quelle.
3. `SESSION_STOP {sessionId,status:'discarded'}` ist unterstützt. Nur Entwürfe desselben Tages verwerfen, niemals abgeschlossene Einheiten.
4. Mengen in `INTAKE`, `STOCK`, Slot-`amount` und Produktbeständen sind Dezimalstrings mit Punkt (`'1.5'`). Stückeinheiten sind ganzzahlig.
5. Routinenschritte tragen `productName` (Freitext); `productId` wird nur gesetzt, wenn der Name einem Pflegeprodukt im Regal entspricht.
6. Supplement-Slots tragen `productId` und `amount` direkt in `plan.slots`.
7. `MOVEMENT_SETTINGS` mit leerer Sportliste und `physioEnabled:false` blendet Bewegung aus. Die UI setzt `plan.active` nicht selbst für `movement`.
8. Der echte Store liefert für künftige Wochentage `plannedOnly:true`; null wird für ältere Adapter weiter verstanden. Keine zukünftigen Ist-Werte auswerten.

## Ergänzungen für den echten Store

- Profil-/Planbearbeitung nutzt `editablePlan()`, damit Termine anderer Wochentage erhalten bleiben. `read(date).plan` bleibt Tageshistorie.
- `SESSION_FINISH.saveTemplate` ist null oder ein explizites Metadatenobjekt, kein Boolean. Vorlagen unveränderlich versionieren; neue Ist-Werte und Haken sind leer.
- Übungsblöcke enthalten eine optionale eindeutige ID und vollständige Übungssnapshots einschließlich `id`/`archived`. Entwurfstitel darf leer bleiben; beim Abschluss ist ein Titel erforderlich.
- Import/Reset senden das sichtbar bestätigte `targetAccount`. Vorschau vor Ersatz, Export als private Sicherung anbieten.
- Nur CORRUPT öffnet Wiederherstellung. Netzwerk-/Validierungs-/Speicherfehler behalten Ansicht und Formular; Erfolg/XP erst nach Bestätigung.
- UI-Aktionen werden serialisiert, technische Retries behalten dieselbe ID. Undo gilt nur für die letzte unveränderte Revision. Tageswechsel verlangt eine Datumsentscheidung; bewusst ausgewählte Nachträge bleiben auf ihrem Datum.
- `profile.setupComplete` steuert die einmalige Einrichtung; Überspringen wird gespeichert.

## Integrierte Anwendung und Tests

Ab Projektstamm `npm start`, dann http://localhost:5174/. Das ist die echte UI mit echtem Store und ohne Fixtures. `tests/ui/dev.html` bleibt ausdrücklich der isolierte Mock. `npm run test:browser` prüft beide getrennt in Chromium und WebKit, darunter den vollständigen echten Tag, Persistenz, Export/Import, Fehler, Textgröße und Tagesgrenzen. Kein produktives Deployment.

## Training-Redesign (feature/pulse-training-redesign)

Basis: `integration/pulse-1` @ `ddcca4d`. Geändert sind nur Frontend-Dateien unter `dist/ui/` und `tests/ui/`, dazu drei Zeilen im Trainingsablauf von `tests/browser/integration.spec.js`. Store, `dist/main.js` und `dist/index.html` sind unverändert.

- Navigation mit Icons. **Training** ist ein eigener Punkt; die aktive Einheit gehört dazu.
- Dashboard: Wasser und Protein stehen nebeneinander. Bei sehr großer Schrift rutschen sie automatisch untereinander, und die Navigation zeigt dann nur Icons; der Name bleibt im `aria-label`.
- Trainingsübersicht (`views-movement.js`):
  - Farbige Kacheln für die gewählten Sportarten, Physio, Ruhetag und „Sportart hinzufügen“.
  - Bereiche „Training fortsetzen“, „Meine Trainingsvorlagen“ (horizontal), „Zuletzt trainiert“ und eine Wochenübersicht mit den Minuten aus den Snapshots.
- Übungsbibliothek als Vollbild-Sheet (`views-library.js`):
  - Live-Suche, Muskelgruppen und Geräte als Chipreihen (je ein Tab-Stopp, Pfeiltasten).
  - Favoriten und „Zuletzt verwendet“.
  - Mehrfachauswahl mit festem Button „N Übungen hinzufügen“.
  - Eigene Übungen mit Duplikatprüfung.
  - Vorschläge aus `exercise-catalog.js` werden erst beim Hinzufügen einmalig per `EXERCISE_SAVE` (ID `cat-…`) in die Bibliothek geschrieben.
- Aktives Training (`views-session.js`):
  - Einklappbare Übungskarten mit Illustration und „Zuletzt“-Werten.
  - Satzzeilen mit Satznummer (antippen schaltet Aufwärmsatz um), Vorher-Spalte, kg, Wiederholungen und animiertem Haken. Leere Felder übernehmen beim Abhaken die letzten Werte.
  - Optionaler automatischer Pausentimer (±15 s, überspringen).
  - Drei-Punkte-Menüs für Übung (Reihenfolge, Pause, Seite, Satz löschen, entfernen) und Training (Notiz, Sportart, Timer, später, verwerfen).
  - Abschluss-Sheet mit Dauer und Vorlage, danach eine Feier mit Pip, XP aus `xpDelta` und Kennzahlen der Einheit.
- Animationen: federnde Sheets und Buttons, gleitende Fortschrittsbalken, Haken-Zeichnung, Konfetti. Profil-Schalter oder Systemeinstellung „Bewegung reduzieren“ schalten alles ab; statt der Feier erscheint eine ruhige Meldung.
- Profil: neue Karte **Speicherort** mit „Lokaler Modus“ und „Supabase“. Der Wechsel lädt mit `?mode=local|supabase` neu. Das Kennzeichen „Nur auf diesem Gerät“ bleibt oben, weil der Releasevertrag es dauerhaft verlangt.

### Screenshots

```
node tests/ui/screenshots.mjs
```

Erzeugt `tests/ui/screenshots/{320,390,430}/01…15-*.png` (Mock, fiktive Daten, 2× Pixeldichte, mobiles Chromium). Das Skript bricht ab, wenn eine Ansicht horizontal überläuft. Es braucht Playwright aus den Dev-Abhängigkeiten.

### Fehlende Schnittstellen (für Codex)

1. **Favoriten**: Der Store hat dafür kein Feld. Die UI hält sie pro Konto nur im Arbeitsspeicher, nach dem Neuladen sind sie weg. Vorschlag: `profile.favoriteExerciseIds` oder `exercise.favorite`, gespeichert über `EXERCISE_SAVE`.
2. **Übungsbilder**: `exercise` hat kein Bildfeld. Bis dahin zeigt die UI für jede Übung eine Illustration der Muskelgruppe. Vorschlag: optional `exercise.image` als lokaler Asset-Schlüssel, keine externen URLs.
3. **Muskelgruppe**: Sie wird aus dem Freitext `area` abgeleitet (`groupOf` in `art.js`). Vorschlag: ein festes Feld `muscleGroup` mit Werten wie `chest|back|legs|…`.
4. **Übungskatalog**: Er liegt bisher in der UI. Falls der Core einen eigenen Katalog liefern soll, braucht es `store.exerciseCatalog()`. Die IDs `cat-…` sind stabil gewählt.
5. **Pausentimer**: Die Pause pro Übung nutzt das vorhandene Blockfeld `pause` und wandert in Vorlagen mit. Ob der Timer automatisch startet und der Standardwert 90 s gelten nur in der UI. Vorschlag: `profile.restTimer {auto, defaultSec}`.
6. **Moduswahl**: `dist/main.js` wertet `?mode=` auf `ddcca4d` noch nicht aus. Codex' offener Stand im Integrationsordner tut es. Beim Zusammenführen sollte die Leiste `#storage-mode` aus `dist/index.html` entfallen, weil die Auswahl jetzt im Profil sitzt.

### Hinweis zu Browsertests

`playwright.config.js` nutzt einen laufenden Server auf Port 5174 weiter (`reuseExistingServer`). Läuft dort schon der Server eines anderen Arbeitsordners, testet Playwright dessen Stand. Für isolierte Läufe deshalb einen freien Port verwenden.
