# Pulse 1.0 Datenkern – integrierter Stand

Aktueller Start: [Projektanleitung](../../README.md). Tatsächlicher Vertrag: [Integrationsschnittstelle](../../contract/INTEGRATION.md). Auf `integration/pulse-1` sind HTML und main inzwischen mit dem echten Frontend verbunden; die folgenden historischen Hinweise beschreiben teilweise den separaten Core-Basisbranch. Für den lokalen HTTP-WLAN-Test wird bei fehlenden Web Locks eine tabübergreifende IndexedDB-Schreibsperre benutzt. `SESSION_STOP` wird unterstützt. Diese Ergänzungen haben Vorrang vor den Basishinweisen unten.

Branch `feature/pulse-core`. Grundlage: `Pulse-Konzept.md` (02/04/06), Releasevertrag am Anfang von `contract/README.md`, `Abnahme.md`. Das Archiv lag hier im Projektstamm statt unter `docs/pulse/`. Es enthielt weder einen Git-Checkout noch den alten App-Quellstand. Basiscommit `61e293f`, erster Integrationscommit `e05799a` (Wasser, Auth-Adapter, Revision, Konflikt, Undo). Keine Veröffentlichung oder Remote-Verbindung eingerichtet. `dist/ui/`, `dist/main.js` und `dist/index.html` werden hier nicht angelegt: Laut START.md gehören die letzten beiden erst auf `integration/pulse-1`.

## Reproduzieren

Node 24.11.0 / npm 11.6.1, Windows PowerShell, ab Projektstamm:

```powershell
npm --prefix dist/core ci
npm --prefix dist/core run bundle
npm --prefix dist/core test
$env:TZ = 'Europe/Berlin'
node --test tests/core/*.test.mjs tests/integration/*.test.mjs
$env:TZ = 'UTC'
node --test tests/core/*.test.mjs tests/integration/*.test.mjs
npm --prefix dist/core audit --omit=dev
```

Die Tests brauchen keinen externen Dienst. PostgreSQL/RLS laufen mit PGlite ausschließlich im Arbeitsspeicher, mit synthetischen Konten. Der echte Cloudtest wird ohne explizite Testprojekt-Konfiguration übersprungen. Das SDK ist auf `@supabase/supabase-js 2.120.1` festgelegt und als `vendor/supabase.js` lokal gebündelt. `package-lock.json` bindet auch die Buildabhängigkeiten. Browser laden keine CDN-Module. `node_modules/` bleibt lokal.

## UI anschließen

```js
import {createStore} from './core/store.js';
const store = await createStore({mode:'local'});
// Erst im Integrationsbranch:
// import {mount} from './ui/app.js';
// const unmount = mount(document.querySelector('#app'), store);
```

`config.example.js` zeigt beide Modi. `mode` ist zwingend. Der lokale Modus braucht im Browser HTTPS oder localhost und Web Locks für tabübergreifendes Compare-and-Write. Dauerhaft „Nur auf diesem Gerät“ anzeigen. Für Node-Tests `memoryStorage()` aus `adapters.js` injizieren. `storage`, `client` und `clock` sind Test-Injektionspunkte, keine Cloud-Konfiguration.

Im Cloudmodus enthält `config` ausschließlich `url` und `publishableKey` (`sb_publishable_…`). Keine Service-Role-Keys, Passwörter oder Zugriffstoken konfigurieren. Anmeldedaten nur direkt an `signIn(email,password)` übergeben, Formular anschließend leeren. Auth-Sitzungen bleiben ausschließlich im Arbeitsspeicher (`persistSession:false`). Nach vollständigem Neuladen ist deshalb erneut anzumelden. Keine Gesundheitsdaten der Cloud in localStorage. Keine automatische Übernahme von `pulse1` im Cloudmodus.

### Vertrag für den Renderpfad

- `status()` → `{mode,auth,email,phase,error}`, mit den vereinbarten Auth-/Phasenwerten. `subscribe(fn)` meldet Status und bestätigte Änderungen ohne Argumente, Rückgabe ist unsubscribe. Keine privaten Daten vor Login anzeigen.
- `signIn`, `signOut`, `refresh` → asynchron `{ok,code?}`. Bei Benutzerwechsel werden alte Antworten verworfen. `refresh()` liest bei Fokus/Rückkehr zum sichtbaren Tab automatisch nach. Kein Realtime-Versprechen. Logout leert Ansicht, Undo, Eingaben und Importsicherung im Arbeitsspeicher. Lokale Daten bleiben dabei auf dem Gerät; für eine neue lokale Ansicht Store erneut erstellen.
- `read(date?)` → unabhängige Kopie im Snapshotvertrag; Standard ist das lokale heutige Datum. Fehlende neue Arrays werden leer ergänzt. Vor Anmeldung oder bei unlesbarer Quelle sind `profile`, `plan` und `day` null. `week(date?)` liefert Montag–Sonntag; zukünftige Snapshots sind `plannedOnly:true` und enthalten keine Ist-Einträge.
- `weekSummary()` lässt zukünftige Tage weg; nicht dokumentiertes Wasser/Protein ist **null**, keine konsumierte Nullmenge. Enthält Minuten je Kategorie, Ruhe-/Physiotage und erledigte/geplante Listenelemente. `progress` im Snapshot trennt Eintrag, Ziel und gedeckelten Balken. `xpHistory` enthält aus gültigen Daten abgeleitete XP mit Datum/Bereich.
- `dispatch({id,revision,date,type,payload,openedOn?})` → Promise `{ok,revision,xpDelta,undoToken}` oder `{ok:false,code}`. Pro Aktion UUID erzeugen und bei einem technischen Retry **dieselbe** ID behalten. Revision aus dem zuletzt gerenderten Snapshot verwenden. Keine parallelen Optimistic-Updates in der UI. Nur nach `ok:true` Erfolg/XP anzeigen. Wiederholte ID liefert `xpDelta:0`.
- Formulardatum in `openedOn` festhalten. Über Mitternacht muss die UI das Datum bestätigen und `payload.confirmDate:true` mitsenden. Bewusste Nachträge mit ihrem eigenen Datum sind erlaubt, zukünftige Buchungen nicht. Bei Nachträgen keine heutige Feier zeigen. Zeitstempel/ursprüngliche Zeitzone werden bei neuen Einträgen gespeichert.
- Bei `CONFLICT` ist bereits neu geladen worden: Eingabe zeigen, Änderungen erneut prüfen lassen und anschließend mit neuer ID und aktueller Revision senden. Bei `NETWORK` steht der Modus auf `offline`; `pending()` liefert den ungespeicherten Befehl. Technischen Retry mit dessen unveränderter ID senden. Kein lokaler Ersatz im Cloudmodus. `discardPending()` verwirft den Eingabeentwurf. Bei offenem Befehl wird vor Verlassen gewarnt; die UI muss außerdem ihre noch nicht abgesendeten Formularfelder erhalten.
- Undo innerhalb von zehn Sekunden, nur für die letzte unveränderte Revision. Nach verspäteter Timeout-Bestätigung mit inzwischen neuerer Revision wird **kein Undo** angeboten. UI: Feier maximal 1,6 Sekunden und anschließend acht Sekunden Undo. Fehlerzustände bleiben sichtbar; alle Freitexte mit `textContent` rendern.
- `dispose()` beendet Listener/Timer/Auth-Autorefresh und verwirft geladene Daten. Kein Auto-Fallback, keine Analyse-SDKs.

### Befehle und Daten

Es gilt der Releasevertrag: `ADD`, `EDIT`, `DELETE`, `CHECK`, `REST`, `PLAN`, `UNDO`, `IMPORT`, `RESET`, `PRODUCT_SAVE`, `STOCK`, `INTAKE`, `MOVEMENT_SETTINGS`, `EXERCISE_SAVE`, `TEMPLATE_SAVE`, `SESSION_SAVE`, `SESSION_FINISH`. Datenformen siehe `contract/README.md`; Validatoren sind in `validation.js`.

Produkte benötigen alle im Vertrag beschriebenen Felder, unbekannte Mengen als `null`, freie Texte als leere Strings. Mengen sind Dezimalstrings mit Punkt und bis zu drei Nachkommastellen; Kapseln/Tabletten ganzzahlig. `PRODUCT_SAVE` setzt nur beim ersten Anlegen den Bestand. Danach `STOCK`. Bekannte Bestände können durch Einnahmen nie negativ werden (`STOCK_LOW`). Rücknahme und Mengenänderung rechnen nur die Differenz. Nachträge vor Bestandsbeginn und Verbrauch vor einer späteren Inventur verändern den aktuellen Bestand nicht rückwirkend. Einheiten mit Verlauf sind gesperrt. Archivieren erhält Referenzen. `lowAt` erzeugt die Mengenwarnung; Kalenderprojektion und `warnDays`-Auswertung gehören laut Abschnitt 02 zur Folgeversion.

Eine Routine kann unter `plan.routines` sortierte Schritte mit optionalem `productName` tragen. Tages-Slots entstehen aus Schritten; `CHECK` benutzt die stabile Schritt-ID. Neue Supplements immer über `INTAKE` dokumentieren, Auslassen verbraucht nichts und schließt den Termin. Historische V1-Haken bleiben als mengenlose Legacy-Slots erhalten. Ein `PLAN` kann auch den aus `read()` erhaltenen materialisierten Plan bearbeiten: Routine-Slots werden dabei anhand der Schritt-IDs entfernt und neu erzeugt. Bereits dokumentierte Slots bleiben samt historischem Produktnamen bestehen. Vergangene Ziele, Namen und Pläne bleiben erhalten. Heute abgeschlossene Bereiche bleiben beim Pausieren bis Tagesende im Questplan.

Bewegung nutzt in 1.0 `mode:'diary'`. Sportliste und `physioEnabled` sind unabhängig; alle vier Kombinationen funktionieren. Übungen haben eigene stabile IDs. Templates sind unveränderliche Versionen. `SESSION_SAVE` erhält Entwürfe mit leeren Zellen; vollständige bestätigte Sätze werden validiert. `SESSION_FINISH` erzeugt genau einen Minuten-Eintrag, entfernt den Entwurf und kann eine explizit angegebene `saveTemplate`-Metadatenstruktur speichern. Tatsächliche Satzwerte werden dabei nicht als Sollwerte übernommen. `sessionFromTemplate(ref,{id,date})` und `sessionFromPrevious(sourceDate,sessionId,{id,date})` liefern neue Entwürfe mit leeren Ist-Werten/Haken und ohne Schmerzübernahme. Änderungen/Löschen abgeschlossener Einträge halten Sitzungsdetails synchron. `DELETE {entryId:sessionId}` verwirft auch einen Entwurf desselben Tages ohne XP.

XP werden aus Rohdaten abgeleitet: höchstens fünf Bereiche × 50 pro Tag. Kein XP für Entwürfe, zusätzliche Mengen, Schmerzen oder Dauer. Level = 1 + floor(XP/500). Serie überspringt vollständig pausierte Tage, zählt sie nicht und endet am verpassten geplanten Tag. Abzeichen werden ebenfalls aus den Daten abgeleitet. Unbekannte historische Importpläne erzeugen keine rückwirkenden XP/Serien.

## Import, Export und Rückweg

`exportJSON()` liefert versioniertes JSON ohne Konto-ID oder Auth-Daten. UI zeigt: „Enthält persönliche Daten. Sicherung privat aufbewahren.“ Vor Import zunächst `inspectImport(json)` anzeigen: Tage, Einträge, Typ, Zielkonto/-E-Mail und Bestätigungspflicht. Danach `IMPORT {json,confirm:true,targetAccount:store.importTarget().id}`. Kein Merge, kein stilles Überschreiben. Datei/Schema/IDs/Feldtypen/Datumswerte/Grenzen/Referenzen werden vor Schreiben geprüft. Bei bestehenden Daten vorher einen Export zum Download anbieten. Der Store sichert den alten Stand zusätzlich vor dem Ersetzen: lokal `pulse2-backup`, Cloud nur im Arbeitsspeicher (`exportBackup()`, bis Logout/Schließen). Für dauerhafte Cloud-Sicherung den Download verwenden.

Beim lokalen Start zuerst `pulse2`, sonst lesend `pulse1` migrieren und den neuen Stand rücklesen. Das Original bleibt unverändert. Beschädigtes JSON startet mit `CORRUPT`; nur Rohdatenexport, geprüfter bestätigter Import oder bestätigter Reset sind dann möglich. Speicherfehler melden keinen Erfolg. Nach Reset verschwinden auch `pulse1` und lokale Sicherungen.

`RESET {confirm:true,targetAccount}` leert lokal das Dokument und entfernt auch Altbestand/Sicherungen. Im Cloudmodus löscht es physisch nur die eigene Zeile mit erwarteter Revision und beendet die lokale Sitzung. Die Antwort hat `revision:0`, da keine Zeile mehr existiert. Vor einem destruktiven Cloudreset andere Gerätesitzungen schließen; erst erneuter Login legt wieder Revision 1 an. Wiederholte Buchungs-IDs werden über normale Commits und Undo hinweg erhalten, nach bewusstem vollständigem Reset gehören sie zum gelöschten Zustand.

Rückweg lokal: vor Migration V1 exportieren; V1 wird nicht geändert. Nach einem Fehlimport vor dem Schließen `exportBackup()` herunterladen und nach Vorschau bestätigt wieder importieren. Ein früherer Git-Stand stellt Code, keine Nutzerdaten wieder her. Nach `RESET` gibt es keine eingebaute Datensicherung mehr.

### Quellenprüfung pulse1

`contract/pulse1.json` entspricht der Beschreibung in Abschnitt 06: Zahlenpaar `goals`, zwei Stringlisten `lists`, ungepolsterte Tage, `log {i,n,t,time}`, zwei `done`-Listen. Test A11 bestätigt 03.02.2026 mit 500 ml, 25 g, 15 Minuten Physio und drei Haken einschließlich verwaistem „Archiv“. Wiederholter Start erzeugt keine Duplikate oder rückwirkenden XP. Nullziele werden null, leere Tage bleiben ohne Aktivität. Nur die Präfixe Training/Sport/Physio werden getrennt; sonst bleibt der Originaltext erhalten.

**Nicht gegen den alten Schreibpfad bestätigt:** Der echte Quellstand fehlt; die verlinkte private Site war über das Webwerkzeug nicht zugänglich. Die beiliegende Sportdemo schreibt gar kein `pulse1` und ist daher keine Quelle für dessen Speicherformat. Vor Übernahme echter Daten Export der alten App mit diesem Schema vergleichen. Die durch Tests nachgewiesene Aussage betrifft das gelieferte Fixture und die Spezifikation.

## Testprojekt und Freigabe

Siehe [Supabase-Anleitung](../../supabase/README.md) und [Testbericht](../../tests/integration/TEST-REPORT.md). Offene Cloud-/Handytests bleiben Freigabeblocker. Automatische Wochenpläne, Serienvorschläge, Prognosen und Kalenderausnahmen sind laut Releasevertrag nicht Teil der 1.0.
