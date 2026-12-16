# Verbindliche Integrationsschnittstelle Pulse 1.0

Stand: 16.12.2026 auf `integration/pulse-1`. Ergänzt den Releasevertrag in `contract/README.md` und löst die acht Annahmen aus `tests/ui/README.md`.

## Ergänzung: Registrierung

`await store.signUp(email,password)` liefert `{ok:true,confirmationRequired:true}` ohne Session oder nach sofortiger Freigabe `{ok:true}` mit geladenem eigenen Profil. Ohne bestätigte Session keine Zeile anlegen und keine privaten Daten zeigen. Zusätzlich mögliche Codes: RATE_LIMIT, SIGNUP_DISABLED, WEAK_PASSWORD, INVALID_EMAIL, MAIL_RESTRICTED, SIGNUP_FAILED und NETWORK. Login mit noch nicht bestätigter Adresse liefert EMAIL_UNCONFIRMED. Doppelte laufende Anfragen werden abgewiesen; Logout während der Anfrage verwirft die verspätete Antwort. Passwörter bleiben weder in Storestatus noch Persistenz/Export.

Die UI unterstützt Anmelden/Konto erstellen mit Passwortwiederholung. Nach Mailbestätigung erfolgt der bewusste Passwortlogin. Der lokale Modus registriert keine Konten. `?mode=local` und `?mode=supabase` wählen den Speicher getrennt; die Startseitenweiterleitung erhält diesen Parameter. Die echte Projektkonfiguration bleibt in `config.local.js` außerhalb von Git.

| Annahme | Tatsächlich implementierter Vertrag |
|---|---|
| 1: EXERCISE_SAVE / TEMPLATE_SAVE | Payload ist direkt das jeweilige Objekt. Keine Hülle `{exercise}` bzw. `{template}`. |
| 2: entry.details | `read()` liefert abgeschlossene Sessions unter `entry.details`. Es ist eine unabhängige Kopie des kanonisch gespeicherten `entry.session`. Export speichert nur `session`; kein doppelter Details-/Minuten-/XP-Datensatz. EDIT synchronisiert Details aus dem gespeicherten Original; ein mitgesendeter abgeleiteter Alias wird ignoriert. |
| 3: SESSION_STOP | `SESSION_STOP {sessionId,status:'discarded'}` verwirft ausschließlich einen vorhandenen Entwurf am Befehlsdatum, ohne XP. Normale Revision/ID/Undo-Regeln gelten. `DELETE {entryId:sessionId}` bleibt kompatibel. Abgeschlossene Einheiten über DELETE korrigieren. |
| 4: Dezimalmengen | INTAKE/STOCK/Slot/Produktmengen bleiben Dezimalstrings mit Punkt und bis zu drei Nachkommastellen; intern Tausendstel. Kapsel/Tablette ganzzahlig. Unbekannt = null. UI akzeptiert Dezimalkomma und wandelt vor Dispatch um. |
| 5: Routinenschritt | `{id,title,productId,productName?,note,seconds,required}`, Produktname frei, productId null ohne Regalreferenz. Reihenfolge im Array. Tagesnamen/-referenzen werden eingefroren. |
| 6: Supplement-Slot | productId und amount direkt am Slot in plan.slots. Erst INTAKE bucht die tatsächlich bestätigte Menge. skipped schließt ohne Entnahme. Legacy-Slot ohne Produkt darf skipped/open sein, niemals taken ohne Produkt/Menge. |
| 7: Bewegung | MOVEMENT_SETTINGS steuert Bewegung im Plan. Sportliste und Physio unabhängig; beide aus entfernt die zukünftige Bewegungspflicht. Heutige abgeschlossene Quest und historische Daten bleiben. Bereits dokumentierte Einheiten bleiben im UI erreichbar. |
| 8: Woche/Zukunft | Core liefert immer sieben Snapshots Montag–Sonntag; Zukunft mit plannedOnly:true und leeren Ist-Werten. UI akzeptiert zusätzlich null für ältere Adapter. Zukunft nicht buchen oder in Auswertung einrechnen. Fehlende Messungen als Strich/null, nicht als konsumierte Null. |

## Zustands- und Bearbeitungspfad

`createStore({mode:'local'|'supabase',config?})` ist asynchron; erst danach `mount(root,store)`. `dist/main.js` importiert ausschließlich den echten Store und das echte Frontend. `config.js` wählt ausdrücklich local. Eine vorhandene `config.local.js` ersetzt diese Auswahl vollständig; Fehler im Cloudmodus führen nie zum lokalen Ersatz. Browserkonfiguration nur `{url,publishableKey}`. SDK lokal fest gebündelt, Auth-Sitzung nur im Arbeitsspeicher.

`status()` enthält `{mode,auth,email,phase,error}`. Phasen: loading/ready/saving/offline/conflict. `subscribe` informiert auch über diese Übergänge. `read(date)` gibt nur bestätigte Daten zurück; `snapshot.error` kennzeichnet unlesbare Quelle/fehlende Sitzung, bei vorhandenen gültigen Daten ist es null. Normale INVALID/STORAGE/NETWORK/CONFLICT stehen im Dispatchresultat und Status; sie öffnen keine Datenwiederherstellung.

`read(date).plan` ist der eingefrorene Tagesplan, einschließlich materialisierter Routinenschritte. **Nicht als vollständigen Wochenplan speichern.** `editablePlan()` liefert unabhängig `{profile,plan}` mit sämtlichen Wochentagen und nicht materialisierten Routinen. Die UI benutzt ihn für Profil-, Termin- und Routinenänderungen; historische Ansichten bleiben an `read(date)` gebunden. `weekSummary`/UI zählen stabile Listen-IDs nur einmal und berücksichtigen auch bewusst ausgelassene Supplements.

Neue Profile haben `profile.setupComplete:false`; Speichern der Modulwahl bzw. explizites Überspringen setzt true. Der Status wird gespeichert und beim Öffnen historischer Tage nicht aus deren damaligem Profil abgeleitet. Name/Ziele optional, keine vorgegebenen Übungen/Produkte oder historischen XP.

## Training

SESSION_SAVE erhält `{session}`. Entwurfstitel darf leer sein, beim Abschluss ist ein Name erforderlich. Minuten als Ganzzahl oder null, leere Messzellen null. Ein Block enthält optional `id` (eindeutig), `exerciseId`, den vollständigen Übungssnapshot `{id,name,area,equipment,metric,archived}`, optionale Seite/Pause/Zielwerte und `sets`. Übungssnapshot und Referenz müssen übereinstimmen. Sätze: `{id,kind,done,kg?,reps?,seconds?,metres?}`. kg Dezimalstring, übrige Messungen positive Ganzzahlen, null für leer. Bestätigte Sätze müssen zum Messprofil vollständig sein.

SESSION_FINISH `{sessionId,minutes,saveTemplate:null|{id,version,title,sportId,physio,confirmedPhysio?}}`. Ein Boolean true ist kein gültiger Vorlagenvertrag. Der Core übernimmt Blockreihenfolge/Messprofile ohne Ist-Werte, setzt Minuten und genau einen abgeschlossenen Eintrag atomar. Neue Vorlagenversion = bisheriges Maximum +1; existierende Versionen unveränderlich. Physio nur nach expliziter Vorlagenauswahl; keine automatische Trainingsfreigabe oder Serienplanung.

SESSION_STOP und Auto-Save-Timer gehören zum aktuellen UI-Konto. Beim Logout/unmount werden Timer beendet; verspätete Antworten dürfen weder neue Nutzeransicht noch neue Daten verändern. Neue Einheiten aus Vorlage oder letzter Einheit starten mit neuen IDs, leeren Haken/Messwerten und ohne übernommene Beschwerden. Letzte tatsächliche Werte bleiben als Vergleich sichtbar.

## Buchungen, Bestände und Fehler

Dispatch: `{id:UUID,revision,date,type,payload,openedOn?}`. Nur bestätigte Persistenz erhöht Revision und erzeugt Erfolg/XP. Gleiche ID ist idempotent, auch nach Undo und unklarer Netzwerkantwort. UI-Aufrufe werden serialisiert; technische Wiederholungen behalten dieselbe ID. Bei echter Kollision wird nachgeladen, Eingabe bleibt stehen und eine erneute Nutzeraktion ist nötig. Keine automatische Zusammenführung. Netzfehler behalten den offenen Befehl nur im Arbeitsspeicher.

Undo gilt zehn Sekunden für die letzte unveränderte Revision. Nach verspäteter Bestätigung mit inzwischen neuerer Revision gibt es keinen Undo-Token, der fremde Änderungen zurückrollen könnte. XP aus Rohdaten, höchstens 50 pro aktivem geplanten Bereich/Tag, Level = 1 + floor(XP/500). Mengen-/Schmerzwerte oder Dauer erzeugen keine zusätzlichen XP.

Produktanfangsbestand wird nur bei Neuanlage gesetzt. Bei bekanntem Bestand und fehlendem Beginn wird heute eingesetzt. Spätere Änderungen über STOCK. Einnahme, Mengenänderung, Rücknahme, Inventuranker, Bestand, Revision und XP werden gemeinsam gespeichert. Keine Unterdeckung oder erfundene Dosierung. Mengenschwellen aktiv; Kalenderprognosen bleiben Folgeversion.

## Import/Export und Datenschutz

`inspectImport(json)` liefert Anzahl Tage/Einträge, Format, targetAccount und targetEmail. UI zeigt Vorschau und Ziel, verlangt ausdrückliche Bestätigung und sendet `IMPORT {json,confirm:true,targetAccount}`. Ziel aus der Vorschau festhalten. Bestehende Daten werden ersetzt, niemals still zusammengeführt. Vorher JSON-Sicherung herunterladen; zusätzliche lokale Sicherung bzw. Cloud-Sicherung im Arbeitsspeicher bleibt verfügbar. Export enthält keine Sitzung, Konto-ID, Konfiguration oder Passwörter.

RESET `{confirm:true,targetAccount}`: lokal Dokument leeren und V1/Sicherungen entfernen; anschließend neue Einrichtung. Cloud: eigene Zeile mit erwarteter Revision löschen und lokal abmelden; Antwortrevision 0, da keine Zeile existiert. Vor einem vollständigen Cloudreset andere Gerätesitzungen schließen; Neuanlage beginnt bei Revision 1.

Bei Mitternacht fordert ein offenes Formular eine sichtbare Datumsentscheidung. UI sendet ursprüngliches `openedOn` und bestätigtes `confirmDate:true`. Kein stilles Verschieben, kein heutiges Feuerwerk für einen Nachtrag. Echte DOM-Speicherfehler (auch numerische QuotaExceededError-Codes) werden auf STORAGE abgebildet; Originalzustand und Formulare bleiben erhalten.
