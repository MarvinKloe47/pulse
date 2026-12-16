# Pulse Training V2 – Core und Zwischenintegration

16.12.2026. **Keine abschließende V2-UI-Abnahme.** Der neue Branch `feature/pulse-training-ui-v2` war bei den Fetch-Prüfungen noch nicht auf origin vorhanden. Die in START.md ausdrücklich erlaubte Zwischenintegration verwendet deshalb das bestehende Redesign `5b134f6`. Dessen bisherige Fachlogik wird hier nicht als fertige Engine-Anbindung ausgegeben.

## Herkunft und Übergabe

- Alle drei Dateien aus `origin/handoff/pulse-training-v2` vollständig gelesen; Ursprung `e0a1501` enthält die Exercise Engine `813b46f` und die Konzeptunterlagen.
- Eigener frischer Core-Worktree, Branch `feature/pulse-training-core-v2`: Vertrag zuerst in `667c156` veröffentlicht; Implementierung `d746416`, zusätzliche Grenztests `50e73c8`. Ausschließlich `dist/core/`, `contract/` und eigene Coretests verändert.
- Eigener frischer Integrationsworktree: `integration/pulse-training-v2`, aus dem erhaltenen `integration/pulse-1` (`d943494`). Core und vorhandenes Redesign zusammengeführt; Merge `52ac43b`, ergänzter Core-Merge `175d11a`, Einstieg/Lifecycle `d32d466`. Die automatisch zusammengeführten Änderungen in `dist/ui/app.js` und `tests/browser/integration.spec.js` wurden geprüft: Signup und expliziter lokaler Modus bleiben erhalten. Keine fremden Arbeitskopien zurückgesetzt.
- Verbindliche Schnittstelle: [exercise-api.md](../../contract/exercise-api.md), Zusatz v2. `dist/main.js` erstellt die Engine einmal und übergibt sie als drittes Argument. Der UI-Kontext bietet `ctx.engine`. Beim endgültigen Abbau werden UI, Engine und Store entsorgt; eine Rückkehr aus dem Browsercache entfernt den Listener nicht vorzeitig.

## Core-Ergebnis

Der Katalog bleibt bei 675 Übungen und 24 lokal lizenzierten Bildern. Neue `alternatives()`-API unterscheidet vier explizite ID-Gruppen von bloß gleicher Muskelgruppe. Grund und Gerät werden geliefert; keine medizinische Gleichwertigkeit und keine automatischen Physio-Empfehlungen. Individuelle Fremd-IDs werden nicht per Namen verschmolzen.

`replaceOpenSets()` ist atomar. Ein bestätigter Butterfly-Satz behält exakt seinen Snapshot, seine Satz-ID und „Maschine 04“. Zwei offene Sätze erzeugen einen neuen Kabelzug-Block mit neuen IDs, leeren Messwerten und false-Haken. Offene Werte erfordern Bestätigung. Wartende Konflikte blockieren den Tausch und erhalten die Eingabe. Null offene Sätze führen zu keinem Schreibvorgang. Befehls-ID-Retry erzeugt keinen zweiten Block. Undo funktioniert nur ohne spätere Änderung und löscht keine inzwischen eingegebenen Werte. Vorlagen bleiben unverändert.

Historie liefert bestätigte Arbeitssätze und getrennte Warm-ups pro ID/Gerät mit historischen Snapshots. Ein separater Rückblick wird nach sieben verstrichenen lokalen Kalendertagen ab erster dokumentierter Bewegung/Pause verfügbar. Drei dokumentierte Tage genügen dafür; der automatische Vorschlag bleibt weiterhin bis zu sieben dokumentierten Tagen gesperrt. Bewusste manuelle Vorschauen aus 1–7 gewählten dokumentierten Tagen sind möglich, Aktivierung bleibt bestätigt.

Zwölf ausgewählte `cat-*`-IDs besitzen eine ausdrückliche Zuordnung mit Geräte-/Messartprüfung. Mehrdeutige Varianten bleiben unzugeordnet. Historische und eigene IDs werden nicht umgeschrieben. Alte Exporte bleiben importierbar; fehlende Bilder liefern leere Arrays und können als eigene Illustration dargestellt werden.

## Reproduzieren

```powershell
cd C:\Users\Marvin\Downloads\Pulse-Handoff\Pulse-training-integration-v2
npm ci
npm --prefix dist/core ci
$env:TZ='Europe/Berlin'
npm test
$env:TZ='UTC'
npm test
Remove-Item Env:TZ
npx playwright install chromium webkit
npx playwright test -c playwright.training.config.js
```

Die V2-Playwright-Konfiguration startet selbst einen Server dieses Checkouts auf **5187**, mit `reuseExistingServer:false`; ein belegter Port führt zum Abbruch. Kein Server auf 5174 wird als Nachweis verwendet. Die Tests verwenden ausschließlich synthetische Daten und explizit den lokalen Modus, abgesehen von Auth-/SDK-Testdoubles.

Beide Node-Läufe: **73 Tests, 72 bestanden, 1 bewusst gesperrter echter Cloudtest übersprungen**. Darunter neun neue V2-Coretests. Belege: [Berlin](results-training-v2-node.txt), [UTC](results-training-v2-node-utc.txt). Abschließender isolierter Browserlauf auf `d32d466`: **46/46 bestanden**, keine übersprungenen oder instabilen Fälle, einschließlich vier neuer V2-Browserfälle (zwei je Chromium/WebKit). Beleg: [Browserzusammenfassung](results-training-v2-browser.json). Diese grünen automatisierten Prüfungen ersetzen nicht die unten ausdrücklich offenen neuen UI-/Geräteabnahmen.

## T01–T12: tatsächlicher Abnahmestand

| Fall | Beleg / offener Teil |
|---|---|
| T01 Vorlage | Coretests: leere heutige Werte und versionierte Vorlage. Vorlagen-Einstieg der neuen UI noch offen; ältere UI ignoriert teils `setCount`. |
| T02 Erstauswahl | Core: geordnete deduplizierte Mehrfachauswahl. V2-Auswahl über Filterwechsel erst mit Claude-Branch abnehmbar. |
| T03 Suche | Coretests: DE/EN-Aliase, Pec Deck → Butterfly, Brust-/Rückenfilter. Vorhandenes Redesign hat noch eigenen kleinen Katalog und ist dafür kein V2-Nachweis. |
| T04 Eigene Übung | Persistenz und gleiche Namen mit anderen Geräten geprüft. Erhalt der UI-Auswahl im neuen Ablauf offen. |
| T05 Schneller Satz | Gerätebezogene Historie und idempotente Speicherung geprüft. Älteres Redesign übernimmt Werte beim Abhaken; explizite Zwei-Tipp-Bedienung braucht V2-UI. |
| T06 Gerät besetzt | Neuer Coretest und realer Browser-Engine-Test: 1 erledigt bleibt, 2 leere wechseln; Undo/Revision/Retry geprüft. Sichtbarer Tauschablauf fehlt im alten Redesign. |
| T07 Timer | Endzeit/Neustart ohne automatische Buchung getestet. Echtes iPhone sperren/entsperren **nicht durchgeführt**. Alter UI-Timer ist noch separat. |
| T08 Unterbrechung | Echte lokale Persistenz/Neustart, zwei Tabs, offener Konflikt; Netzwerkfehler über Supabase-Testdouble. V2-Fokus/Minimieren noch offen. |
| T09 Woche | Neuer Coretest: drei Tage in sieben Kalendertagen ergeben Rückblick, keinen automatischen Vorschlag; manuelle Vorschau aktiviert nichts. V2-Ansicht offen. |
| T10 Physio | Keine Alternativen bei physio=true; vorhandene Regression prüft Modultrennung und 0 gegenüber null. V2-Physiobibliothek offen. |
| T11 Zugang | Vorhandene Browserregression prüft 320/390/430 px, große Schrift, reduzierte Bewegung und Tastatur. Sechs neue V2-Ansichten/Screenshots und echtes iPhone **offen**. |
| T12 Abschluss | Core prüft wiederholten Abschluss mit gleicher ID ohne zweite XP; Vorlage nur explizit. Neuer Abschlussdialog und Auswahl einzelner Vorlagenänderungen noch offen. |

## Laufende Testversion und nächster Schritt

Ein eigener versteckter Node-Server dieses Integrationsworktrees läuft auf **5186**. PC: `http://127.0.0.1:5186/?mode=local`; eigenes WLAN bei unveränderter PC-Adresse: `http://192.168.2.31:5186/?mode=local`. Eigener Start: `node scripts/dev-server.mjs --host=0.0.0.0 --port=5186`. Er zeigt ausdrücklich das bisherige Redesign mit vorbereitetem Engine-Einstieg. Kein neuer Trainings-V2-Release.

Nach Claudes Push: `git fetch origin`, neuen UI-Branch in diesen Integrationsbranch übernehmen, injizierte Engine anstelle alter UI-Fachlogik prüfen, offene Fälle und Medien-/Lizenzanzeige abnehmen. Der Nutzer wurde während der Arbeit nach dem verfügbaren UI-Branch/Commit gefragt. Fehlende Unterlagen oder Geräte werden nicht als bestandene Tests gewertet.

Keine externen Datenbankänderungen, keine neue Cloudmigration, keine echten Gesundheitsdaten, kein Force-Push, keine produktive Veröffentlichung. Supabase-Kompatibilität der neuen Operation wurde nur am SDK-Testdouble mit Fehler/Retry und unabhängigem Client geprüft. Bestehende Cloudtests benötigen weiterhin ausdrücklich freigegebene Testdaten.
