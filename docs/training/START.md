# Pulse Training · gemeinsamer Arbeitsauftrag

[Bedienkonzept](Pulse-Training.md) · [Visuelle Referenz zum lokalen Öffnen](Pulse-Training.html) · [Engine-Vertrag](../../contract/exercise-api.md)

Die HTML-Datei ist eine statische Designreferenz. Dieser Branch enthält die Engine und die Unterlagen. Claudes Redesign liegt separat. Die Umsetzung des freigegebenen Trainingskonzepts kann beginnen. Vor neuem UI-Code die sechs Ansichten anhand der Referenz prüfen. Offene Designentscheidungen festhalten. Keine neue App aufsetzen.

## Vor dem Start

- Git fetch origin, Status, Worktrees und lokale Commits prüfen. Ungesicherte Arbeit unangetastet lassen. Je Rolle eigenen frischen Worktree verwenden. Keine fremden Branches zurücksetzen.
- Geprüfter Ursprung ddcca4d. UI 5b134f6 auf origin/feature/pulse-training-redesign. Engine 813b46f auf origin/feature/pulse-exercise-engine. Neuere Änderungen prüfen und erhalten. Insbesondere Registrierungs- und Integrationsstand nicht zurücksetzen.
- Codex veröffentlicht zuerst einen kurzen Zusatz zum Vertrag für Tauschen und Alternativen. Claude kann parallel die bestehenden Engine-Methoden anbinden. Vor dem Zusammenführen die neuen Schnittstellen gegen den aktuellen Vertrag prüfen.
- Der Testfall „Butterfly besetzt“ hat Priorität. Ein erledigter Satz bleibt, zwei offene Sätze gehen als leere Eingabe an einen Ersatz. Keine Änderung der Vorlage, kein Übertrag fremder Gewichte.

## Claude · UI

Arbeite auf feature/pulse-training-ui-v2 ab origin/feature/pulse-training-redesign. Hole die drei Dateien aus origin/handoff/pulse-training-v2 unter docs/training/ und lies den Vertrag auf diesem Branch per git show. Ändere nur dist/ui/ und tests/ui/. Bei Konflikten mit dem Einstiegspunkt die benötigte Übergabe dokumentieren.

1. Prüfe den existierenden Ablauf statt ihn neu zu schreiben. Verwende mount(root, store, engine) als Übergabe. Codex erstellt und entsorgt die Engine. Passe die UI-Tests für den injizierten Adapter an. Kein eigener Produktionskatalog, Timer oder Favoritenspeicher in der UI.
2. Bibliothek an search, filters, favorites, recent, selection und addExercises anbinden. Auswahl nach Filterwechsel erhalten. Muskelansicht mit beschrifteter Vorder- und Rückseite sowie zugänglicher Textalternative. Detailansicht mit Geräteangaben, Quelle und nur freigegebenen Medien, sonst eigene Illustration. Optionale Bestwerte und historische Sätze über die Engine.
3. Fokusansicht, Übersicht, Minimieren, Fortsetzen und Satzkorrektur. Aktiven Satz über der Tastatur halten. Pausentimer aus Endzeit. Vor Navigation flushDraft abwarten. Speicherkonflikt sichtbar lösen. Nie ein ungesichertes Formular leeren.
4. Später, Überspringen und Für heute tauschen sichtbar trennen. Physio ohne automatische Vorschläge. Rückblick nach sieben Kalendertagen getrennt vom automatischen Vorschlag nach sieben dokumentierten Tagen. Keine Aktivierung ohne Bestätigung.
5. Tests bei 320, 390 und 430 px, große Schrift, reduzierte Bewegung und Tastatur. Sechs Screenshots und T01–T12 mit Ist-Ergebnissen dokumentieren. Keinen vorhandenen Server auf 5174 als Nachweis verwenden. Eigenen Branch committen und pushen. Kein Deployment.

## Codex · Core und Integration

Arbeite auf feature/pulse-training-core-v2 ab origin/handoff/pulse-training-v2. Prüfe zuerst Implementierung und Regressionstests. Ändere in diesem Schritt nur dist/core/, contract/ und eigene Core-Tests.

1. Vertrag ergänzen. Vorschlag für die gemeinsame API ist alternatives(exerciseId, filters) sowie replaceOpenSets(sessionId, blockId, replacementId, options). Optionen mit Befehls-ID und erwarteter Revision wie bei addExercises. Rückgabe mit resultierendem Block und bestehendem Undo-Vertrag. Signatur vor UI-Übergabe festschreiben.
2. Ersetzungslogik als atomare Änderung. Erst offene Schreibvorgänge prüfen. Bestätigte Sätze samt Gerätezuordnung bewahren. Offene Eingaben mit Werten vor Verlust bestätigen lassen. Bei null offenen Sätzen keinen Ersatz erzeugen. Fremdgewichte niemals kopieren. Undo, veraltete Revision und Wiederholungsversuch testen. Nur redaktionell zugeordnete Bewegungsvarianten als Alternativen benennen. Andere Treffer separat kennzeichnen. Keine automatischen Physio-Empfehlungen.
3. Alte cat-IDs und eigene Übungen prüfen. Migration nur über sichere Zuordnung. Kein Abgleich allein per Namen. Rückblick und automatischen Vorschlag getrennt testen. Prüfe auch alte Exporte, Lizenzfelder und Fallback bei fehlenden Bildern.
4. Eigenen Branch committen und pushen. Anschließend auf integration/pulse-training-v2 ab aktuellem Integrationsstand beide neuen Branches zusammenführen. Falls der neue UI-Branch noch fehlt, mit vorhandenem Redesign eine Zwischenintegration separat prüfen. Konflikte in dist/ui/app.js und tests/browser/integration.spec.js inhaltlich lösen. dist/main.js erzeugt die Engine einmal und übergibt sie als drittes Argument. Beim Abbau Listener bereinigen. Moduswahl und Registrierung erhalten.
5. Node- und Browser-Suiten mit eigenem Server und freiem Port gegen echte Engine und lokalen Store ausführen. Echte Geräte- und Cloudtests nur als bestanden ausweisen, wenn tatsächlich durchgeführt. Ergebnis mit Commits, Startbefehl und offenen Punkten liefern. Kein Produktionsdeployment, keine externen Datenbankänderungen und keine echten Gesundheitsdaten.

## Fertig, wenn

T01–T12 aus dem Konzept mit Belegen abgerechnet sind. Offene Tests ausdrücklich benennen. Favoriten überleben einen Neustart, Suche und Abbildungen nutzen die gemeinsame Quelle, Tauschen erhält alle bestätigten Sätze und ein doppelter Abschluss verändert die XP nur einmal. Keine parallelen Fachlogiken in der Oberfläche.
