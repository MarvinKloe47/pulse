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

## Annahmen zum Vertrag (bitte im Core bestätigen)

1. `EXERCISE_SAVE` und `TEMPLATE_SAVE`: payload ist das Objekt selbst (`{id,name,…}`), nicht `{exercise}`.
2. Abgeschlossene Einheiten: Details stehen in `entry.details` (die Session mit `blocks`, `pain`, `title`, `sportId`). Daraus liest die UI „Letztes Mal“ und „Wiederholen“.
3. Entwurf verwerfen nutzt `SESSION_STOP {sessionId, status:'discarded'}`. Der Befehl fehlt in der 1.0-Liste, „Entwürfe können verworfen werden“ verlangt ihn aber.
4. Mengen in `INTAKE`, `STOCK`, Slot-`amount` und Produktbeständen sind Dezimalstrings mit Punkt (`'1.5'`). Stückeinheiten sind ganzzahlig.
5. Routinenschritte tragen `productName` (Freitext); `productId` wird nur gesetzt, wenn der Name einem Pflegeprodukt im Regal entspricht.
6. Supplement-Slots tragen `productId` und `amount` direkt in `plan.slots`.
7. `MOVEMENT_SETTINGS` mit leerer Sportliste und `physioEnabled:false` blendet Bewegung aus. Die UI setzt `plan.active` nicht selbst für `movement`.
8. `store.week()` darf `null` oder `{plannedOnly:true}` für zukünftige Tage liefern. Beides wird als „—“ angezeigt.
