# Releasevertrag 1.0 · Spezifikation 1.3

Diese Ergänzung hat Vorrang vor den historischen Vertragsstufen darunter. Pflichtumfang laut Pulse-Konzept.md Abschnitt 02. M1, M2 und M3 in älteren Abschnitten bezeichnen frühere Arbeitsstände. Nur für spätere Ausbaustufen benötigte Befehle in 1.0 ausblenden.

- createStore({mode,config}) ist asynchron. mode ist ausdrücklich local oder supabase. config enthält nur url und publishableKey. Kein automatischer Wechsel bei Verbindungsfehlern. mount(root,store) wird nach Initialisierung aufgerufen und bedient auch den abgemeldeten Zustand.
- store.status() liefert {mode,auth,email,phase,error}. auth ist signedOut, signedIn oder local. phase ist loading, ready, saving, offline oder conflict. store.subscribe(fn) meldet auch Statuswechsel. Vor ready keine privaten Inhalte anderer Sitzungen anzeigen.
- await store.signIn(email,password), await store.signOut() und await store.refresh() liefern {ok,code?}. Ergänzende Fehlercodes AUTH, NETWORK, CONFIG und FORBIDDEN. Keine Passwörter speichern. read und week lesen danach den synchronen bestätigten Speicherzustand. Beim Benutzerwechsel alte Antworten verwerfen.
- dispatch bleibt asynchron. Nur bestätigte Änderungen erhöhen die Revision. Identische IDs sind idempotent. Persistenz von Vorlage, Einnahme, Bestand und XP erfolgt über denselben Adapter. Kein direktes SQL in der UI. Die Datenbankspalte revision ist maßgeblich. XP, Vorratswarnungen und Tagessummen aus Rohdaten ableiten. Kein Fortschritt aus der Demo.
- Für 1.0 verwenden beide Agenten ADD, EDIT, DELETE, CHECK, REST, PLAN, UNDO, IMPORT, RESET, PRODUCT_SAVE, STOCK, INTAKE, MOVEMENT_SETTINGS, EXERCISE_SAVE, TEMPLATE_SAVE, SESSION_SAVE und SESSION_FINISH. Einfache Routine mit optionalem productName pro Schritt genügt. Entwürfe können verworfen werden. In 1.0 mode diary für Bewegung. Vorschläge, Serien, Kalenderprognosen und frei definierte Ausnahmen sind Folgeaufgaben.
- Alle neuen Arrays in alten Fixtures als leer behandeln. Der Nutzer darf die Bildschirmdaten erst nach bestätigter Anmeldung sehen. Lokaler Modus zeigt dauerhaft „Nur auf diesem Gerät“. Import muss das Zielkonto bestätigen und darf keine Anmeldedaten enthalten.

# Vertrag v1 · ES-Module

Paket als docs/pulse/ im Projekt ablegen. Vertrag gilt ab M1. Codex erstellt dist/core/store.js, Claude dist/ui/app.js. Codex verbindet beide in dist/main.js. Aufruf im HTML über script type="module". Keine globalen Variablen.

    import {createStore} from './core/store.js'
    import {mount} from './ui/app.js'
    const store = await createStore()
    mount(document.querySelector('#app'), store)

mount(root,store) rendert initial, abonniert Änderungen und gibt eine Funktion zur Abmeldung zurück. Die UI kontrolliert den ausgewählten Tag. store.read(date) liefert synchron eine unveränderliche Kopie im Format snapshot.json. date ist ein optionaler lokaler ISO-Tag, Standard heute. store.week(date) liefert sieben Snapshots ab Montag, zukünftige Tage als null. XP, Level und Serie sind globale aktuelle Werte, day und quests betreffen den gewählten Tag. store.subscribe(callback) ruft callback ohne Argumente nach Commit oder Tageswechsel und liefert unsubscribe. Keine Seitenwirkung beim Lesen.

store.dispatch({id,revision,date,type,payload}) liefert Promise. id ist ein UUID-String pro Nutzeraktion, revision aus dem letzten Snapshot. Erfolg {ok:true,revision,xpDelta,undoToken}, Fehler {ok:false,code}. undoToken ist null oder ein String für die letzte umkehrbare Mutation. Fehlercodes INVALID, FUTURE, CONFLICT, STORAGE, CORRUPT, EXPIRED. Wiederholte ID verändert nichts und liefert xpDelta 0. COMMIT erst nach erfolgreicher Speicherung. Alle Nutzereingaben als Text behandeln.

| type | payload |
|---|---|
| ADD | {entry} mit neuer ID |
| EDIT | {entry} mit vorhandener ID desselben Tages |
| DELETE | {entryId} |
| CHECK | {slotId,done} expliziter Boolean |
| REST | {rest} Boolean. Bei vorhandenen Einheiten CONFLICT, zuerst einzeln korrigieren. |
| PLAN | {profile,plan} vollständiger Ersatz ab heute, IDs beibehalten |
| UNDO | {token} nur letzte unveränderte Revision, maximal 10 Sekunden ab Commit |
| IMPORT | {json,confirm:true} validierter vollständiger Ersatz |
| RESET | {confirm:true} |

entry = {id,kind,amount,time,note,physio?}. kind ist water, protein, training, sport oder physio. amount als positive ganze Zahl in ml, g oder min, maximal 99999 für Mengen, 1440 für Minuten. time lokal HH:mm oder null für Altbestand. note maximal 500 Zeichen. physio optional {sets,reps,leftBefore,rightBefore,leftAfter,rightAfter}, fehlende Werte null, Sätze und Wiederholungen positive Ganzzahlen, Schmerzwerte ganzzahlig 0–10. Datum aus Befehl, Zeitstempel und Zeitzone vom Core. Listenplätze in plan.slots als {id,area,label,time,weekdays}, area supplement oder evening, 1=Montag bis 7=Sonntag, Zeit optional null, Reihenfolge wie Array. day.checked enthält IDs. Leere Zielwerte null, Wasserziel in ml, Proteinziel in g. Profil und Plan im Snapshot zeigen den am Datum gültigen Stand. quests enthält nur geplante Bereiche.

store.exportJSON() liefert String. store.inspectImport(json) liefert {ok:true,days,entries} oder Fehlerobjekt. Bei defekter Quelle Start im Wiederherstellungsmodus mit snapshot.error='CORRUPT', nur Rohdatenexport, geprüfter Import oder bestätigter Reset. Diskformat intern separat versionieren. Keine Browserdaten in Fixtures oder Logs.

## Ergänzung 1.1 ab M2 · ersetzt CHECK für Supplements

Snapshot ergänzt products[], plan.routines[], day.intakes[], alerts[]. Fehlende neue Arrays als leer lesen. Bestehende Abend-Slots in Routine „Mein Abend“ überführen. Alte Supplement-Haken als historische Bestätigung ohne Mengen und Entnahmen erhalten. Bei alten noch offenen Slots erst Produkt und Menge ergänzen oder auslassen. Keine erfundene Dosierung.

- Product {id,kind:'care'|'supplement',name,brand,form,labelText,source,strengthText,unit,pack,stock,stockSince,lowAt,warnDays,archived}. Einheit g, ml, Kapsel, Tablette oder null für Pflege. Bestandsmengen als Dezimalstrings mit Punkt und bis zu drei Nachkommastellen, intern ganzzahlige Tausendstel, Stück ganzzahlig. null für unbekannt. Einheit bei bestehendem Verlauf sperren.
- Routine {id,name,time,weekdays,steps:[{id,title,productId,note,seconds,required}]}. Reihenfolge im Array. Produkt optional null. Tages-Slots für Schritte aus Routine erzeugen, step.id als slotId, nicht doppelt in PLAN schreiben. CHECK für Schritte verwenden. Supplement-Slots zusätzlich mit productId und amount. Tagesplan mit Produktnamen und Einheit einfrieren.
- PRODUCT_SAVE {product} setzt Anfangsbestand nur bei Neuanlage. STOCK {productId,mode:'add'|'count'|'unknown',amount} erzeugt Bestandsereignis. PLAN umfasst routines und Supplement-Slots. Archivieren statt Entfernen referenzierter Produkte.
- INTAKE {slotId,status:'taken'|'skipped'|'open',amount,time}. Eindeutig pro Datum und Slot, bei taken positive Menge, sonst null. open widerruft. day.intakes enthält diese Werte plus productId. day.checked nur für erledigte Schritte und tatsächlich genommene Termine. Der Queststatus berücksichtigt auch skipped. Bei Unterdeckung Fehler STOCK_LOW. Entnahme, Protokoll, Revision und XP gemeinsam speichern. Für UNDO denselben Transaktionsweg nutzen.
- alerts[] mit {productId,state:'low'|'empty',firstShortDate}, Datum lokal oder null. Projektion maximal 366 Tage, warnDays 0 bis 365 oder null. Bestand nicht pro Tag zurücksetzen. Produkt-, Plan- und Bestandsdaten in Export, Import und Reset aufnehmen.

## 1.2 · Bewegung, verbindlich für M2a und M2b

Bestehende Befehle und die gespeicherten Bewegungseinträge weiter unterstützen. Alle Änderungen über dispatch mit revision und id. Kalenderdatum immer lokal. Snapshots ergänzen movement mit settings, exercises, templates, drafts, occurrences, proposal und series. read(date) zeigt zugehörige Tagesvorkommen. week(date) liefert künftig auch für zukünftige Tage einen Snapshot mit plannedOnly:true, leeren Tageswerten und geplanten Terminen statt null. Zukünftiges Protokollieren bleibt verboten.

- MOVEMENT_SETTINGS {sports:[{id,name,kind}],physioEnabled,mode}. kind gym, football, endurance oder custom. mode learn, manual oder diary. Leere Liste und Physio unabhängig zulassen. Fehlendes Feld im Altbestand löst einmalige Modulwahl aus.
- EXERCISE_SAVE {id,name,area,equipment,metric,archived}. metric kgReps, reps, holdSec, durationSec, distanceTime. TEMPLATE_SAVE {id,version,title,sportId,physio,blocks,confirmedPhysio}. Sport-ID bei Physio null. Versionen unveränderlich. Block enthält exerciseId, Übungssnapshot, Seite, optionale Zielwerte und Pause. Änderungen erzeugen neue Version.
- SESSION_SAVE {session} sichert Entwurf und Satzstatus nach jeder Änderung. Session hat id, date, templateRef?, occurrenceId?, sportId, physio, title, type, startedAt, minutes, blocks, pain?, note. type workout, practice, match, individual oder therapy. Satz hat id, kind warmup/work, done, kg?, reps?, seconds?, metres?. kg nichtnegativ als Dezimalstring, Wiederholungen, Sekunden und Meter positive Ganzzahlen bei ausgefüllten Messungen. Leere Zellen im Entwurf erlaubt. Bei Abschluss nur vollständige bestätigte Sätze werten. Uhr über Zeitstempel statt Tickzähler.
- SESSION_FINISH {sessionId,minutes,saveTemplate} speichert genau einen bestehenden kompatiblen day.entries-Datensatz mit id=sessionId, kind training/sport/physio, amount=minutes und Details in derselben Transaktion. Keine zweite Minuten- oder XP-Quelle. SESSION_STOP {sessionId,status} für aborted oder discarded. EDIT und DELETE synchronisieren Abschluss und Termin. Historische Kurzprotokolle bleiben lesbar.
- PROPOSAL_BUILD {startDate} liest sieben lokale Tage. Nur beendete Einheiten und bewusste Ruhetage. Nie frühere Archivdaten ungefragt einbeziehen. proposal {id,sourceRevision,startDate,endDate,items}. Pro Item sourceId, weekday (Mo=1), time?, templateRef?, selected, physioApproved. Unbenannte Dauer-Einträge erst nach Benennung aufnehmen. Nur Spiel und Physio sowie als einmalig markierte Einträge standardmäßig abwählen. Änderungen an Quelldaten vor Bestätigung zur erneuten Prüfung anzeigen.
- PLAN_ACTIVATE {proposalId,items,effectiveFrom,replaceConfirmed} oder manueller Entwurf mit proposalId:null. Physio nur mit physioApproved. Keine leere Aktivierung. Eigener Serienplan getrennt vom generischen PLAN. Ereignisse bei Bedarf aus series mit id, weekday, validFrom, validUntil?, time?, templateRef, kind und Ausnahmen ableiten. Keine endlose Materialisierung.
- OCCURRENCE_CHANGE {seriesId,originalDate,scope,action,targetDate?,time?,templateRef?,confirmedPhysio?}. scope one oder future. action move, skip, edit oder stop. one behält Schlüssel seriesId + originalDate auch nach Verschieben. future beendet alte Serie am Vortag und erstellt bei Bedarf Nachfolger. Offene Ausnahmen vor Übernahme zeigen. Überschneidungen, bereits erledigte und ungültige Kombinationen mit CONFLICT melden. Beim Speichern von Bewegungsplänen sind künftige Zieldaten zulässig.
- Neue Daten in Export, Import, Reset, Konfliktprüfung und Migration einbeziehen. Statische Beispieldaten aus der Demo niemals in den Store schreiben.
