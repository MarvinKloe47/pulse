# Pulse Exercise Engine – verbindlicher Vertrag v1

## Training V2 – verbindlicher Zusatz v2 (16.12.2026)

Einstieg bleibt `createExerciseEngine({store})`. Integration ruft genau einmal `mount(root,store,engine)` auf und entsorgt UI, dann Engine, dann Store. UI führt keinen zweiten Katalog, Favoritenspeicher oder Timer.

| Methode | Ergebnis und Regeln |
|---|---|
| `alternatives(exerciseId,{equipment,metric,physio=false,limit=20}={})` | `{comparable,other,disabled}`. Beide Listen enthalten `{exercise,reason,relationship}`. `comparable` enthält ausschließlich explizit kuratierte ID-Gruppen (`movement-variant`), keine medizinische Gleichwertigkeit. `other` ist nach Muskelgruppe verwandt (`same-muscle`), ausdrücklich keine gleichwertige Alternative. Bei Physio beide leer, disabled=true. equipment filtert, gleiche Messart wird bevorzugt; metric ist optionaler Filter. |
| `replaceOpenSets(sessionId,blockId,replacementId,{id,revision,confirmDiscardValues=false}={})` | Atomar, nach Prüfung/Flush wartender Änderungen. `{ok,revision,xpDelta,undoToken,replacementBlock,sourceBlock,replacedSetCount}`. Bestätigte Sätze samt IDs, Übungssnapshot und Gerät bleiben im Originalblock. Nur offene Sätze erzeugen einen neuen Block direkt danach: neue IDs, Haken false, alle Messwerte null, Gerät des Ersatzes. Keine Vorlagenänderung. Ohne offene Sätze `{ok:true,unchanged:true,replacementBlock:null,replacedSetCount:0}`, ohne Schreibvorgang. |
| `exerciseHistory(exerciseId,{equipment,metric,side,beforeDate,limit=20}={})` | Neueste abgeschlossene passende Blöcke: `{date,sessionId,title,equipment,exercise,workSets,warmupSets}`. Strikte ID und Gerätevariante; unveränderte historische Snapshots. Keine fremden Lasten auf Ersatzübungen übertragen. |
| `trainingHistory({limit=20,beforeDate}={})` | Neueste abgeschlossene Einheiten als unabhängige `{date,session}`-Kopien. |
| `trainingReview()` | `{eligible,firstDate,elapsedDays,recordedDates,sessions}`. Nach sieben verstrichenen lokalen Kalendertagen ab erster dokumentierter Bewegung/Pause; unabhängig vom automatischen Vorschlag nach sieben dokumentierten Tagen. |
| `buildManualWeekProposal({sourceDates},options?)` | Bewusst gewählte 1–7 dokumentierte Tage als bearbeitbare Vorschau; kein automatischer Vorschlag, keine Aktivierung. Weiter über saveWeekProposal/activateWeekPlan. |

Beim Tausch mit ausgefüllten offenen Werten ohne ausdrückliche Bestätigung: `{ok:false,code:'CONFLICT',reason:'OPEN_VALUES',requiresConfirmation:true}`; nichts löschen. UI zeigt die betroffenen Eingaben und wiederholt nur nach Bestätigung mit aktueller Revision. Eine veraltete explizite Revision führt vor dem Flush zu CONFLICT. Konflikte wartender Entwürfe bleiben erhalten. Physio darf manuell getauscht werden, erhält aber keine automatischen Empfehlungen. Ungültige IDs/archivierter Ersatz/gleiche Übung → INVALID; abgemeldet → AUTH. Undo über den bestehenden UNDO-Befehl, zehn Sekunden und nur ohne nachfolgende Änderung. Nach neuen Eingaben darf Undo diese niemals entfernen. Derselbe Befehls-ID-Retry liefert denselben resultierenden Block ohne zweiten Tausch; bei nicht mehr vorhandenem Block null, aber keine neue Änderung.

Alte `cat-*`-IDs werden ausschließlich über eine eingecheckte eindeutige ID-Zuordnung plus übereinstimmende Gerät-/Messartdaten erkannt. Eigene Übungen und historische IDs werden nicht umbenannt oder nach Namen zusammengelegt. `getExercise(oldId)` bleibt verwendbar, Quellenzuordnung ist optional. Fehlende Medien bleiben leere Arrays; keine erfundenen Erklärungen und kein automatisches Abspielen.

Beispiel: drei Butterfly-Sätze, erster done=true → Original mit genau diesem Satz; Kabelzug-Flys mit zwei leeren Sätzen. `lastValues(replacementId)` liefert ausschließlich die Kabelzug-Historie. `finishSession` mit identischer Befehls-ID bleibt idempotent. Bestätigte Vorlagenänderung erfordert weiter explizites saveTemplate im Abschluss.

Branch `feature/pulse-exercise-engine`, abgeleitet vom gesicherten Integrationsstand. Keine Änderung an `dist/ui/`. Claude importiert ausschließlich `createExerciseEngine` aus `dist/core/exercise-engine.js`; bestehende Store-APIs bleiben kompatibel.

```js
import {createExerciseEngine} from './core/exercise-engine.js';
const engine = await createExerciseEngine({store});
const page = engine.search({query:'Butterfly', muscleGroup:'Brust', limit:30});
await engine.setFavorite(page.items[0].id, true);
await engine.addExercises(sessionId, [page.items[0].id, otherId]);
```

## Allgemein

Initialisierung asynchron; alle lesenden Methoden danach synchron und ohne Netz-/Schreibeffekte. Rückgaben unabhängige Kopien. Mutationen liefern Promise mit `{ok:true,revision,xpDelta,undoToken,...}` oder `{ok:false,code}`. Store-Revisionsschutz, idempotente Befehls-ID und RLS bleiben maßgeblich. Mutationen akzeptieren als letzten Parameter optional `{id:UUID,revision}`; technische Wiederholung behält dieselbe ID. Ohne Optionen erzeugt die Engine eine neue ID. Kein automatischer Retry bei Konflikt.

`subscribe(fn)` → unsubscribe, `dispose()` beendet eigene Timer/Listener, niemals den fremden Store. Beim Benutzerwechsel werden anstehende Entwürfe verworfen. Fehlende neue Datenfelder werden leer ergänzt; kein Reset bestehender Daten.

## Katalogmodell

```js
{
 id:'pulse:butterfly-maschine', // tatsächliche IDs aus search/get verwenden!
 name:'Butterfly', nameDe:'Butterfly', nameEn:'Pec Deck',
 searchTerms:['Brust','Pec Deck','Butterfly'],
 muscleGroup:'Brust', secondaryMuscles:[], equipment:'Maschine',
 description:'', descriptionEn:'', images:[], metric:'kgReps',
 translationStatus:'native',
 source:{provider:'pulse',id:'…',url:'…',version:'…'},
 licenses:[{name:'…',url:'…',author:'…',sourceUrl:'…',modified:false}]
}
```

IDs namespaced/stabil: `pulse:…`, `wger:UUID`, ggf. `free:…`, eigene bestehende IDs unverändert. Kein Identitätsabgleich allein über Namen. Geräte-/Metrik-Konfiguration gehört zum Verlauf. Metriken: kgReps, reps, holdSec, durationSec, distanceTime. Bilder optional: `{url,author,license,licenseUrl,sourceUrl}`; ohne eindeutig nachgewiesene Bildrechte leeres Array. Beschreibungen sind bereinigter Text, niemals HTML rendern. Fehlende Übersetzungen werden ausdrücklich markiert statt als redaktionell geprüft ausgegeben.

## Katalog und Auswahl

| Methode | Rückgabe/Verhalten |
|---|---|
| `search({query='',muscleGroup,equipment,metric,favoritesOnly=false,limit=30,offset=0})` | `{items,total,offset,limit}`; akzent-/umlautunabhängige lokale Suche über DE/EN/Aliase/Muskeln/Gerät, stabile Reihenfolge. limit 1–100. Eigene Übungen mit enthalten, archivierte ausgeschlossen. |
| `getExercise(id)` | Eintrag oder null. |
| `filters()` | `{muscleGroups,equipment,metrics}` sortiert. |
| `catalogStatus()` | `{source,version,count,cache,offline,error?}`. Öffentliches Cache-Dokument enthält keinerlei Nutzer-/Gesundheitsdaten. |
| `refreshCatalog()` | Lädt nur den öffentlichen gebündelten Katalog vom gleichen Ursprung neu; `{ok,code?}`. Bei Fehler letzten gültigen Bestand behalten. Keine externe Suche mit Nutzerdaten. |
| `selection(ids)` | Deduplizierte geordnete Einträge; unbekannte ID → INVALID. Noch keine Speicherung. |
| `setFavorite(id,boolean,options?)` | Atomar persönliche Favoriten speichern. |
| `favorites()` | Aktuelle Favoriten-IDs. |
| `recent({limit=20})` | Zuletzt verwendete Übungen aus abgeschlossenen Einheiten, je ID einmal, neueste zuerst; keine Aktivität aus bloßem Öffnen. |
| `saveExercise(exercise,options?)` | Eigene Übung. Mindestens `{id,name,area,equipment,metric,archived}`; zusätzliche Katalogfelder optional. Rückgabe enthält `exerciseId`. IDs beibehalten, referenzierte Übungen archivieren. |
| `addExercises(sessionId,ids,options?)` | Mehrfachauswahl atomar: Katalogeinträge materialisieren, Blöcke mit neuen IDs und leeren Ist-Sätzen an vorhandenen Entwurf anhängen. Keine XP. |

## Training, Vorlagen und Kennzahlen

| Methode | Rückgabe/Verhalten |
|---|---|
| `startSession({id?,date?,sportId,physio=false,title='',type?,templateRef?},options?)` | Speichert neuen Entwurf, `{…,sessionId}`. Physio nur wenn separat aktiviert; Sport-ID bei Physio null. Vorlagenwerte werden nie zu bestätigten Ist-Werten. |
| `saveDraft(session,options?)` | Sofortiges SESSION_SAVE, unverändert kompatibles Sitzungsmodell. |
| `scheduleDraft(session,{delayMs=300,...options}={})` | Automatisches Debounce-Speichern, Promise aller zusammengefassten Aufrufe wird nach Commit erfüllt. Maximal 2000 ms. UI muss vor Navigation/Abschluss flushen. |
| `flushDraft(sessionId)` | Wartende Speicherung ausführen/abwarten. Kein stiller Retry bei CONFLICT. |
| `drafts(date?)` | Gesicherte Entwürfe zum Wiederaufnehmen. |
| `finishSession(sessionId,{minutes,saveTemplate=null},options?)` | Erst pending Draft flushen, dann atomarer Abschluss. Titel erforderlich. Bestehender Minuten-/XP-Vertrag. |
| `discardSession(sessionId,options?)` | Entwurf verwerfen, keinen abgeschlossenen Eintrag löschen. |
| `saveTemplate(template,options?)` | Direktes TEMPLATE_SAVE, neue unveränderliche Version. Physio `confirmedPhysio:true` explizit erforderlich. |
| `templates()` | Neueste Version je Vorlage, Historie bleibt im Store. |
| `lastValues(exerciseId,{equipment,metric,side,beforeDate,excludeSessionId}={})` | Letzte abgeschlossene passende Einheit oder null: `{date,sessionId,sets}`. Nur bestätigte Sätze, strikt gleicher Übungs-ID, Metrik und Gerätekonfiguration. |
| `personalBests(exerciseId,{equipment,metric,side}={})` | `{maxWeightKg,maxReps,maxSeconds,maxMetres,maxSetVolumeKgReps,fastestPaceSecondsPerKm}`. Unbekannt null, nur bestätigte Arbeitssätze, keine Empfehlungen/automatische Progression. |
| `volume({sessionId,date,exerciseId,equipment}={})` | `{volumeKgReps,workSets,reps}`. kg×Wdh als exakter Dezimalstring, null wenn keine passende Gewichtsmessung; Warm-up/ungehakte Sätze ausgeschlossen. Keine Schätzung von Körpergewicht. |
| `duration(sessionId)` | `{elapsedSeconds,suggestedMinutes}` aus Zeitstempeln; Abschlussdauer bleibt vom Nutzer bestätigt. |
| `startRestTimer(sessionId,seconds,options?)` | Persistierter optionaler Timer, Sekunden 1–3600. Keine Benachrichtigung/keine automatische Satzbestätigung. |
| `stopRestTimer(sessionId,options?)` | Timer löschen, Satzdaten unverändert. |
| `restTimer(sessionId)` | `{running,remainingSeconds,endsAt}` oder null; nach Neustart aus Endzeit berechnet. |

Zusätzliche optionale Sessionfelder: `restTimer:{id,startedAt,endsAt,seconds}`, Block `equipmentConfig` (konkretes Gerät), `setCount` als explizite Vorlagen-Satzzahl. Bestehende Felder/IDs/Snapshots bleiben gültig. Auch Konfigurationen ohne Catalog-ID funktionieren.

## Sieben Tage und Wochenplan

`weekProposal()` → `{eligible,recordedDates,proposal}`. Es zählen **sieben unterschiedliche protokollierte lokale Kalendertage** mit abgeschlossener Bewegungseinheit oder bewusstem Ruhetag; bloßes Öffnen, Entwurf, Wasser und importierte unbekannte Historie zählen nicht. Vorschlag bleibt leer, bis die Bedingung erfüllt ist. Keine automatische Übernahme.

`buildWeekProposal(options?)` speichert eine bearbeitbare Vorschau mit Quellrevision/-fingerprint. Item `{id,sourceDate,sourceId,weekday,title,kind:'session'|'rest',sportId,physio,selected,physioApproved:false,blocks,time:null}`. Physio und Spiel zunächst abgewählt. Keine Schmerzen/Ist-Werte/Haken im Vorschlag. `activateWeekPlan({proposalId,items,effectiveFrom,replaceConfirmed=false},options?)` verlangt gültige aktuelle Quelle, mindestens eine Auswahl, heute oder Zukunft und erneute Physiofreigabe. Bereits aktiver Plan nur mit replaceConfirmed. Rückgabe `{…,planId}`. Änderung der Quelle → CONFLICT, doppelte Befehls-ID → idempotent.

`weekPlan(date?)` → `{plan,occurrences}`: sieben ab Montag abgeleitete geplante Vorkommen, keine automatische Protokollierung/XP. Sport und Physio bleiben unabhängig; deaktivierte Bereiche erzeugen keine neuen Vorkommen. Keine automatische Erhöhung von Gewicht, Wiederholungen, Dauer oder Belastung bei Physio.

## Fehler/Integration

INVALID, FUTURE, AUTH, CONFIG, CONFLICT, STORAGE, NETWORK, CORRUPT, EXPIRED aus dem Store. Unbekannte ID/ungültige Messung/ungültige Lizenz-Metadaten → INVALID. Auswahl eines abgeschlossenen/fehlenden Entwurfs → INVALID/CONFLICT. Keine fremden Daten im Export oder Suchcache. Externe Katalogquellen werden ausschließlich in einem separaten Importskript ohne Zugriff auf den Nutzerstore abgefragt; keine Gesundheitseinträge, Beschwerden, Gewichte oder Suchbegriffe an Übungs-APIs.

Die Startbibliothek aus Remote-Commit `2b93cda` wird als Daten extrahiert, nicht als Frontend-Merge übernommen. Aktuelle Quellenentscheidung und Lizenzdetails werden in `docs/exercise-sources.md` dokumentiert. Vertragserweiterungen additiv; eventuelle Änderungen an diesem Vertrag ausdrücklich im Änderungsverlauf unten vermerken.

## Ergänzungen v1.1

`pendingDraft(sessionId)` liefert den noch nicht gespeicherten Entwurf oder null. `saveWeekProposal({proposalId,items},options?)` speichert die bearbeitete Vorschau, ohne einen Plan zu aktivieren. `weekPlan()` enthält den aktuellen bearbeitbaren Plan; vergangene Planversionen bleiben im Export erhalten. Deaktivieren eines Sports/Physio beendet dessen zukünftige Vorkommen; bloßes Wiederanschalten aktiviert alte Vorkommen nicht erneut.

Autosave merkt sich die Revision beim ersten zusammengefassten Aufruf. Auch nach `store.refresh()` darf eine wartende Änderung fremde Änderungen nicht überschreiben: CONFLICT bleibt zur manuellen Auflösung stehen. `pendingDraft()` hilft der UI beim Erhalt der Eingabe. Lange geöffnete Formulare sollten ihre ursprüngliche `options.revision` ausdrücklich übergeben. Favoriten, Mehrfachauswahl und Timer flushen vorher anstehende Entwürfe.

Undo bleibt ein Storebefehl: `store.dispatch({id:crypto.randomUUID(),revision:store.read().revision,date:store.read().today,type:'UNDO',payload:{token:result.undoToken}})`. Das Token gilt zehn Sekunden und nur für die unmittelbar folgende Revision. Vor Undo anstehende Entwürfe ausdrücklich flushen oder verwerfen; kein automatisches Undo über konkurrierende Revisionen hinweg.

Öffentliche Bilder werden anhand der Katalog-ID aufgelöst, nicht in private Cloud-JSON kopiert. Eigene Übungen haben `source.provider:'user'` und dürfen `source.url:null` liefern. Katalogdaten haben Quellenlinks. `duration()` verwendet bei Entwürfen Zeitstempel, bei abgeschlossenen Einheiten die bestätigte Dauer. Lizenzangaben aus `licenses` und `images` müssen im Frontend zugänglich sein. Der Snapshot umfasst 675 Einträge und 24 lokale Bilder; die 62 ursprünglichen Vorgaben besitzen mangels Quelle keine Beschreibung.

Änderungsverlauf: v1 – erster verbindlicher Schnittstellenstand zur parallelen UI-Arbeit; v1.1 – additive Entwurfs-/Vorschau-Methoden, Revisions- und Lizenzdarstellung präzisiert. Keine Änderung an Claudes Frontend.
