# Pulse UI · Entwicklung und Tests

`dist/ui/app.js` exportiert `mount(root, store)` und gibt eine Abmeldefunktion zurück. Die UI greift nur über den Store-Vertrag zu: kein Supabase, kein Storage, keine XP-Berechnung, keine Beispieldaten.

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
