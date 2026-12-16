# Pulse 1.0 – Integrationsbericht

16.12.2026 · lauffähige lokale Testversion · **keine Cloud-/Produktionsfreigabe**.

## Stand, Sicherung und Start

- Arbeitskopie: `C:/Users/Marvin/Downloads/Pulse-Handoff/Pulse-integration`, Branch `integration/pulse-1`.
- Core unverändert auf `92b902c`, Frontend unverändert auf `2968fcc`; beide Quellworktrees waren sauber. Keine vorhandenen Änderungen oder unversionierten Quelldateien zu verwerfen.
- Geprüftes vollständiges Git-Bundle einschließlich aller vorhandenen Referenzen unter `C:/Users/Marvin/Downloads/Pulse-Handoff/Pulse-backup-20261216-082647/all-branches.bundle`; Statusprotokolle der drei Arbeitskopien daneben. Ignorierte Abhängigkeiten blieben unangetastet.
- Der vorhandene Integrationsbranch wurde weitergeführt, nicht überschrieben. Merge mit beiden Entwicklungsständen: `f845f3d`; Integration: `f5831f1`; letzter getesteter Programmstand: `9f283999374c89f1dbe7f3b6c5dcfb6107434ac2`. Dieser Berichtscommit ergänzt anschließend nur Dokumentation/Testbeleg.
- Kein Rebase, Reset oder Force-Push. Kein Push des Integrationsbranches, keine Veröffentlichung, keine externe Datenbankänderung.
- Aktiver Entwicklungsserver: Node-Prozess **48708**, Port **5174**, nur für den privaten Entwicklungs-/LAN-Test. Runtime-Logs unter `.pulse-runtime/`, nicht eingecheckt.

PC: **http://localhost:5174/**. iPhone im selben Router/WLAN: **http://192.168.2.31:5174/**. Die Startseite leitet nach `/dist/index.html` weiter. Bei geänderter LAN-IP den aktuellen Serverhinweis verwenden. Windows-Firewall gegebenenfalls für Node im privaten Netz freigeben; keine Portweiterleitung oder öffentliche Tunnel einrichten. Ein physisches iPhone wurde hier nicht bedient.

Neustart ab Integrationsworktree: `npm ci`, `npm --prefix dist/core ci`, `npm start`. Lokal sind Daten je Browser/Gerät/Ursprung getrennt; PC und iPhone synchronisieren ohne Cloud nicht. Export/Import ist möglich. Der LAN-Aufruf wurde zusätzlich mit frischen Chromium-/WebKit-Profilen wirklich über `192.168.2.31` getestet: `isSecureContext:false`, Web Locks nicht verfügbar, **500 ml erfolgreich gespeichert** über den IndexedDB-Sperrpfad.

## Funktionierender Umfang

| Bereich | Ergebnis mit echtem Store und echter UI |
|---|---|
| Einrichtung | Optionaler Name/Ziele, eigene Sportarten, Physio unabhängig; Speichern und Überspringen bleiben nach Reload erhalten. Kein Demo-Fortschritt. |
| Wasser/Protein | Schnellwahl/eigene Menge, Menge/Ziel getrennt, Korrektur/Undo, echter Verlauf, Reload und Fehler-Retry. |
| Supplements | Produkt/Etiketttext/Einheit/Dezimalbestand, eigene Termine, nehmen/widerrufen/auslassen, Bestandskorrektur/Nachfüllen, Mengenschwelle. Keine automatische Einnahme oder Unterdeckung. |
| Abend | Eigene Routine, drei frei benannte Schritte, Produktname/Notiz, Reihenfolge, einzelne Haken, Reload nach Schritt 1 und korrektes Fortsetzen. |
| Training | Eigene Übung Butterfly, Gewicht/Wiederholungen, gesicherte Entwürfe, benannte Einheit, Abschluss, unveränderliche Vorlagenversion, leere Ist-Werte/Haken bei Wiederverwendung; Entwurf verwerfen. Weitere Messprofile werden vom gemeinsamen Validator unterstützt. |
| Physio | Separat ein-/ausblendbar, Dauer/eigene Übungen, freiwillige Schmerzwerte. Null und 0 bleiben verschieden; ungültige Werte werden abgewiesen. Historie beim Ausblenden erhalten. |
| XP/Level | Vollständiger echter Beispieltagesablauf ergibt 250 XP; weitere Mengen/Einheiten geben keine weiteren Bereichsboni. Coretest mit 5.000 XP ergibt Level 11. Keine XP für Entwürfe/fehlgeschlagenes Speichern. |
| Kalender | Tageswechsel mit leerer Tagesliste, Bestand/Vorlagen bleiben. Sichtbare Mitternachtsentscheidung, bewusste Nachträge bleiben auf gestern. Woche ohne zukünftige Ist-Werte, keine Nullmenge aus fehlender Messung. Pausierte Listen zählen nicht als geplant. |
| Daten | Versionierter Download, ungültige Datei abweisen, Importvorschau/Zielbestätigung, bestätigter Reset und Wiederimport; Reload erhält wiederhergestellte Daten. |
| Bedienung | Chromium und WebKit, 320/390/430 px, 200 % Schrift, reduzierte Bewegung, Tastatur/Fokus. Kein horizontaler Überlauf in den geprüften Ansichten. |

`dist/main.js` verwendet den echten `createStore()` und `mount()`. Der normale Einstieg importiert keinen Mock und keine Fixture. `tests/ui/dev.html` bleibt ein separat benannter Mock-Testplatz. Alle acht Vertragsannahmen sind aufgelöst: [tatsächliche Schnittstelle](../../contract/INTEGRATION.md), [aktualisierter UI-Vertrag](../ui/README.md).

## Behobene Integrationsfehler

- `entry.details` als abgeleiteter Alias, ein kanonischer Sitzungs-/Minutendatensatz.
- Direkte Übungs-/Vorlagenpayloads, vollständige Übungssnapshots und eindeutige Block-IDs.
- Leerer Titel nur im Entwurf erlaubt; Abschluss verlangt Namen. Minuten vor Speicherung numerisch normalisiert.
- SESSION_STOP unterstützt; Auto-Save-Timer werden beim Benutzerwechsel/unmount beendet.
- Explizite Vorlagenmetadaten statt Boolean; keine übernommenen Messungen/Haken/Schmerzen.
- Vollständiger editierbarer Wochenplan getrennt vom historischen Tagesplan; kein Verlust anderer Wochentage.
- Neue Routine/Supplementtermine aktivieren den zugehörigen Bereich. Bewegung bleibt unabhängig steuerbar.
- Erststartstatus persistent; vergangene Profilstände lösen keine erneute Einrichtung aus.
- Import und Reset mit bestätigtem Zielkonto; aufklappbare Löschbestätigung bleibt nach dem Anhaken bedienbar.
- Normale Fehler öffnen keine CORRUPT-Wiederherstellung. Echte DOM-Speicherlimitfehler werden als STORAGE erklärt; Formulardaten und bestätigte Werte bleiben erhalten.
- UI-Aktionen serialisiert, technische Retry-ID erhalten; unklare Commitantwort und verspätetes Undo schützen neuere Revisionen.
- Routinenschritte in der Woche ohne fehlendes weekdays-Feld auswerten, IDs nicht doppelt zählen; skipped zählt als dokumentiert. Inaktive Listen aus dem Nenner entfernen.
- Öffnungsdatum eines Formulars vom gewählten Buchungsdatum getrennt: Nachträge werden nicht fälschlich als Mitternachtskonflikt blockiert.
- IndexedDB-Sperre ermöglicht tabübergreifendes CAS auch auf HTTP-LAN-Ursprüngen ohne Web Locks.

## Ausgeführte Tests

Windows/PowerShell, Node 24.11.0, npm 11.6.1, Playwright 1.66.0; Chromium 160 und WebKit 27.2 mit iPhone-13-Emulation. WebKit-Emulation ersetzt keine physische Safari-/iPhone-Abnahme.

| Prüfung | Ist-Ergebnis | Beleg |
|---|---|---|
| `npm test`, `TZ=Europe/Berlin` | **39 Tests: 38 bestanden, 0 Fehler, 1 übersprungen** | [Node-Protokoll](results-node-current.txt) |
| `npm test`, `TZ=UTC` | **39 Tests: 38 bestanden, 0 Fehler, 1 übersprungen** | [UTC-Protokoll](results-node-utc-current.txt) |
| `npm run test:browser` | **20/20 bestanden**, je zehn in Chromium/WebKit | [Browser-Zusammenfassung](results-browser-current.json) |
| Bestehende UI-Browsersuite | **34/34 Szenarien je Browser**, innerhalb zweier obiger Tests | Annotationen in Browser-Zusammenfassung |
| PostgreSQL/RLS | Migration, Rechte und A/B-/anon-Trennung im Arbeitsspeicher bestanden | `tests/integration/rls.test.mjs` innerhalb Node-Suite |
| Echte UI-/Coretests | Ganzer Tag, Persistenz, Export/Import/Reset, Fehler, parallele Tabs/ID, Mitternacht/Nachtrag, Schrift/Motion, vorbereiteter Cloudlogin | `tests/browser/integration.spec.js` |
| LAN-HTTP | Beide Engines speichern 500 ml ohne Secure Context/Web Locks | zusätzlicher direkter LAN-Browsertest; oben dokumentiert |
| `npm audit --omit=dev` (Root und Core) | jeweils 0 bekannte Schwachstellen gemeldet | ausgeführte Befehle |
| Gitleaks 8.30.1 / Dateiliste | keine Zugangsdaten gefunden, keine echten Nutzerdaten/Konfigurationen eingebracht | geprüfter staged Diff und finale Historienprüfung |

Reproduktion: `npm ci`, `npm --prefix dist/core ci`, `npm test`, `npx playwright install chromium webkit`, `npm run test:browser`. Mit `node scripts/test-summary.mjs` eine kompakte JSON-Zusammenfassung aus dem letzten Browserlauf erzeugen. Ausführliche Browserartefakte/Traces bleiben unter dem ignorierten `test-results/`; die eingecheckte Zusammenfassung enthält nur Testergebnisse.

## Supabase und offene Punkte

1. **Cloud offen:** Kein ausdrücklich freigegebenes Testprojekt vorhanden. Der echte Zwei-Konten-Test bleibt SKIP. Lokale RLS-/SDK-Tests sind kein Ersatz für Supabase Auth/REST mit echten Sitzungen und zwei Geräten.
2. Benötigt werden freigegebenes separates EU-Testprojekt, zwei vorab bestätigte entbehrliche Konten, deaktivierte öffentliche Registrierung, manuell angewendete Migration/Policyprüfung sowie HTTPS-Projekt-URL und Publishable Key. Anleitung: [supabase/README.md](../../supabase/README.md), Beispiel: [config.example.js](../../dist/config.example.js).
3. `dist/config.local.js` wählt ausdrücklich Supabase und ist von Git ausgeschlossen. Nur URL/Publishable Key; keine privilegierten Schlüssel, Passwörter oder Zugriffstoken. Sitzungen bleiben im Arbeitsspeicher. Cloudfehler wechseln niemals heimlich zu lokal. HTTP-WLAN-IP nur für lokalen Modus; Cloud über HTTPS/localhost.
4. **iPhone-Handtest offen:** Safari auf dem wirklichen Gerät öffnen, Schrift-/Tastatureinstellungen und vollständigen Alltag prüfen. Der Server läuft und ist im eigenen Netz adressierbar; Firewall/Routernetz wurden nicht verändert.
5. **Pip-Original offen:** Das Frontend enthält weiterhin den sichtbar gekennzeichneten Figma-Platzhalter aus dem gelieferten UI-Stand. Kein Originalasset erfunden.
6. **Altquelle offen:** `pulse1` gegen Spezifikation und Fixture geprüft, nicht gegen den weiterhin fehlenden echten alten Schreibpfad. Vor echten Daten alten Export abgleichen und sichern. Der neue Einstieg hat nur den Core-Schreibweg.
7. Kein bekannter blockierender Fehler im getesteten lokalen Pflichtablauf. Kalenderprognosen/Serienvorschläge/Offline-Warteschlange bleiben laut Abschnitt 02 Folgeversionen.

## Nächster Schritt vor Veröffentlichung

Erst den iPhone-Handtest und die Cloud-Trennungs-/Zwei-Geräte-/Netzwerktests in einem ausdrücklich freigegebenen Testprojekt nachweisen. Figma-Original ergänzen, reale Altquelle abgleichen und einen privaten HTTPS-Abnahmestand prüfen. Danach gesonderte Freigabe für Veröffentlichung/Deployment einholen. Dieser Auftrag hat nichts veröffentlicht und keine externe Migration ausgeführt.
