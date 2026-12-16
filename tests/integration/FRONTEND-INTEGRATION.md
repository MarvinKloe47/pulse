# Vorbereitung der Claude-Frontend-Integration

Historischer Vorbereitungsbericht vor der eigentlichen Integration. Die damaligen Blocker sind inzwischen behoben; aktueller Stand: [INTEGRATION-REPORT.md](INTEGRATION-REPORT.md) und [tatsächlicher Vertrag](../../contract/INTEGRATION.md).

## Git und Übertragung

- Ursprünglich kein Remote konfiguriert; beide vorhandenen Arbeitskopien waren sauber.
- Ziel geprüft: `https://github.com/MarvinKloe47/pulse.git`, öffentlich und vor der Übertragung ohne Branches.
- `origin` zeigt für Fetch/Push exakt auf dieses Ziel. Bestehende GitHub-Branches wurden nicht verändert.
- `feature/pulse-core` ohne Force-Push inklusive aller vier bisherigen Commits übertragen. Remote und lokaler Branch zeigten anschließend identisch auf `92b902ca440f1bc3bd65c2f3901467ed0f23c5d5`.
- Upstream: `origin/feature/pulse-core`. Weder `main` noch der UI-/Integrationsbranch wurden gepusht. Kein Deployment, keine Datenbankänderung.
- Core-Worktree unverändert: `C:/Users/Marvin/Downloads/Pulse-Handoff/Pulse`.
- Claude-Worktree unverändert: `C:/Users/Marvin/Downloads/Pulse-Handoff/Pulse-ui`, übernommener Stand `2968fcc63122ad441eb7c8a8e2029287b5b43263`.
- Separater Integrationsworktree: `C:/Users/Marvin/Downloads/Pulse-Handoff/Pulse-integration`, lokaler Branch `integration/pulse-1`.
- Konfliktfreier echter Merge mit zwei Eltern: `f845f3de513f1017a9b4387597a2b7b38951fa64`. Gemeinsame Basis ist `61e293f1c59646ff0c92fac4a5fc9056e9b96db1`. Keine History umgeschrieben, keine Quellbranch-Dateien angepasst.

## Prüfung vor dem Push

Gitleaks 8.30.1 wurde mit vollständiger Redaktion ausgeführt:

```powershell
gitleaks git . --log-opts=feature/pulse-core --redact=100 --no-banner
gitleaks git . --log-opts=feature/pulse-ui --redact=100 --no-banner
```

Ergebnis: Core 4 Commits / ca. 974 KB, UI 3 Commits / ca. 285 KB, jeweils **keine Leaks gefunden**. Redigierte Maschinenberichte liegen nur unter `.git/`, nicht im Repositoryinhalt. Zusätzlich Dateiliste geprüft: keine eingecheckten `.env`, privaten Schlüssel, Datenbankexports, echten Gesundheitsbestände oder Cloudkonfigurationen. `contract/pulse1.json` und `snapshot.json` sind die ausdrücklich fiktiven Vertragsfixtures. Projektunterlagen enthalten Namen/Projektlinks, keine Authentifizierungsdaten. Lokale `node_modules` sind ausgeschlossen und werden von Git nicht übertragen. Ein automatischer Scan ist kein Beweis für die Abwesenheit sämtlicher unbekannter Geheimnisse.

## Baseline im zusammengeführten Worktree

```powershell
npm --prefix dist/core ci
node --test tests/core/*.test.mjs tests/integration/*.test.mjs tests/ui/*.test.mjs
```

Ausgeführt nach dem Merge: **34 Tests, 33 bestanden, 0 fehlgeschlagen, 1 Cloudtest übersprungen**. `npm ci`: 37 Pakete, Audit ohne Treffer. Node 24.11.0 / npm 11.6.1 auf dem Windows-Entwicklungsrechner.

Die acht zusätzlichen UI-Node-Tests prüfen Formatierung, Eingaben, Datum und Fehlermeldungen. Die Browser-UI-Suite mit Mock wurde hier nicht ausgeführt. Die bisherigen Coretests und UI-Formatprüfungen beweisen noch nicht, dass die beiden Komponenten zusammen funktionieren.

## Gefundene Integrationsblocker

| Bereich | Aktueller Unterschied | Erforderlicher Abgleich |
|---|---|---|
| Import/Reset | `dist/ui/views-week.js` sendet nur `confirm:true`. Core verlangt zusätzlich die bestätigte `targetAccount`-ID. | Zielkonto aus der Vorschau/`importTarget()` festhalten, sichtbar bestätigen, mitsenden; Sicherung anbieten. Cloudreset meldet danach ab. |
| Trainingshistorie | UI liest `entry.details`, Core speichert Details unter `entry.session`. | Gemeinsames Feld festlegen und Verlauf, „Letztes Mal“ und Wiederverwenden mit echtem Store prüfen. |
| Entwurf verwerfen | UI sendet `SESSION_STOP`; der 1.0-Core unterstützt `DELETE {entryId:sessionId}`. | Vertrag vereinheitlichen; Entwurf danach auch nach Reload entfernt, keine XP. |
| Neue Gym-Einheit | UI sendet beim Start einen leeren Titel; Core verlangt schon beim `SESSION_SAVE` einen nichtleeren Titel. | Entwurfsvalidierung vs. Abschlussvalidierung bewusst trennen oder Titel vor initialem Speichern erfragen. Keine endgültige Einheit mit leerem Titel. |
| Übungsblöcke | UI ergänzt `block.id`; Übungssnapshot enthält nur Name/Gerät/Metrik/Bereich. Core erlaubt aktuell keine Block-ID und verlangt im Snapshot auch `id`/`archived`. | Block-/Snapshotschema vereinheitlichen und alle fünf Messprofile mit echtem Store testen. |
| Vorlage beim Abschluss | UI sendet `saveTemplate` als Boolean; Core erwartet bei wahrer Auswahl ein Metadatenobjekt mit ID, Version, Titel, Sport/Physio. | Vorlage explizit konstruieren bzw. Befehlsvertrag ändern. Physiofreigabe beachten, Ist-Werte nicht als neue Ist-Werte übernehmen. |
| Fehlerdarstellung | UI behandelt jedes `snapshot.error` als Datenwiederherstellung. Core setzt das Feld auch bei INVALID/NETWORK/CONFLICT. | Wiederherstellung nur für tatsächlich beschädigte Daten; bei Netzwerk/Konflikt Ansicht und Eingabe weiter bedienbar lassen. |
| Pläne bearbeiten | `read().plan` enthält Tages-Slots; UI verwendet diesen als vollständige Bearbeitungsvorlage. | Andere Wochentage beim Speichern nicht verlieren. Separaten vollständigen bearbeitbaren Plan bereitstellen oder Editvertrag anpassen. Historischen Tagesplan weiterhin einfrieren. |
| Aktivierung neuer Listen | Neue Routine/Termin wird im UI angelegt, ohne den betreffenden Bereich in `plan.active` zu aktivieren. | Für frisches Profil ausdrücklich aktivieren/bestätigen, damit geplante Liste und Quest übereinstimmen. |
| Einrichtung | Core liefert von Anfang an `movement.settings`; UI erkennt die Ersteinrichtung nur an fehlenden Einstellungen. | Expliziten Einrichtungsstatus oder bewusst überspringbare Modulwahl vereinbaren. |

Die Punkte stammen aus der Prüfung des echten UI-/Corecodes, nicht aus einer bereits erfolgten gemeinsamen Browserabnahme. Die unveränderten Quellbranches bleiben zum Vergleich verfügbar.

## Nächster konkreter Integrationslauf

1. Obige Vertragsunterschiede auf `integration/pulse-1` abstimmen und mit Store-/UI-Vertragstests absichern. Keine stillen Payloadkonvertierungen in einem Mock verstecken.
2. Erst auf diesem Branch `dist/main.js` und `dist/index.html` verbinden: `createStore()` asynchron vor `mount(root,store)`, Modus ausdrücklich wählen, lokaler Testmodus dauerhaft gekennzeichnet. Bei Cloudfehlern kein lokaler Ersatz. Den alten aktiven Schreibpfad erst entfernen, wenn der echte Quellstand vorliegt; bislang enthält das Paket keinen solchen Schreibpfad.
3. Ersten echten UI-/Coreablauf prüfen: Laden → 500 ml → bestätigte Revision/XP → Reload → Undo → Zweitab-Konflikt. Danach vollständigen Beispieltag mit Produkt/Routine/Gym/Physio und Folgetag.
4. Browser-Suite auf den echten lokalen Adapter erweitern; 320/390/430 px, Tastatur und reduzierte Bewegung prüfen. Das Mock-Entwicklungsfrontend bleibt separat unter `tests/ui/dev.html`.
5. Cloudtests nur im ausdrücklich freigegebenen separaten Testprojekt. P02/P03/P09 am echten Backend und P11 am Handy bleiben offen.

Lokaler Mock-Startpunkt (keine echte Coreintegration): `node tests/ui/serve.mjs`, danach `http://localhost:5173/tests/ui/dev.html`. Der Server bindet nur an `127.0.0.1`. Die HTML-/main-Verdrahtung ist in diesem Vorbereitungsstand bewusst noch nicht als fertiger Integrationslauf angelegt.
