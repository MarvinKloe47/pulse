# Pulse 1.0 – ausgeführte Core-/Integrationstests

Historischer Core-Basisbericht. Der aktuelle zusammengeführte Anwendungsstand und seine Browserprüfungen stehen in [INTEGRATION-REPORT.md](INTEGRATION-REPORT.md).

Stand: 16.12.2026. **Integrationsvorschau, keine Cloudfreigabe.**

Getesteter Implementierungscommit: `1bae020ff373570347da794dbf59a0425f0a198c`, Branch `feature/pulse-core`. Erster Integrationscommit: `e05799a` (ein lokaler Wasser-/Reload-/ID-/Konflikt-/Undo-Test bestand). Basis des neu angelegten lokalen Repositorys: `61e293f`, unverändertes Übergabepaket. Dieser nachfolgende Berichtscommit ändert keine Programmlogik.

Gerät/Umgebung: Windows-Entwicklungsrechner, PowerShell, Node 24.11.0, npm 11.6.1. Kein Handy, kein echter zweiter Browser und kein externes Supabase-Projekt getestet. Testdaten ausschließlich synthetisch oder aus dem mitgelieferten `contract/pulse1.json`. Keine Veröffentlichung; kein Remote eingerichtet; keine externe Datenbankänderung.

## Tatsächlich ausgeführt

| Befehl | Ist-Ergebnis | Beleg |
|---|---|---|
| `npm --prefix dist/core ci` | 37 Pakete installiert, Audit ohne Treffer | Befehlsausgabe der Arbeitssitzung; Lockdatei im Commit |
| `npm --prefix dist/core run bundle` | lokal gebündeltes ES-Modul, 751,1 KiB | `dist/core/vendor/supabase.js` |
| `TZ=Europe/Berlin`, `node --test tests/core/*.test.mjs tests/integration/*.test.mjs` | 26 Tests: 25 bestanden, 0 fehlgeschlagen, 1 übersprungen | [Berlin-Rohprotokoll](results-berlin.txt) |
| `TZ=UTC`, gleicher Testbefehl | 26 Tests: 25 bestanden, 0 fehlgeschlagen, 1 übersprungen | [UTC-Rohprotokoll](results-utc.txt) |
| `npm --prefix dist/core audit --omit=dev` | 0 bekannte Schwachstellen gemeldet | Befehlsausgabe der Arbeitssitzung |
| `git diff --check` | keine Whitespacefehler | Befehlsausgabe; CRLF-Hinweise sind Git-Zeilenendennormalisierung |

Die genaue PowerShell-Schreibweise für `TZ` steht in [der Anleitung](../../dist/core/README.md). Browserbundle nach Neubau: SHA-256 `46cc6eb8a85cf333afc3d8e257ff5e227774b9e0ce936e5cec4db3d8fc1eb552` (LF-Ausgabe des Bundlers). Supabase SDK 2.120.1 und esbuild 0.28.2 sind fest versioniert. Die Tests protokollieren weder Auth-Tokens noch Passwörter.

## Freigabematrix

„Lokal bestanden“ bezeichnet die jeweilige Core-/SQL-Prüfung. Es bedeutet keine bestandene manuelle UI- oder Cloud-Abnahme.

| ID | Ist-Werte / lokaler Nachweis | Cloud-/Gerätestatus |
|---|---|---|
| P01 | SDK-Testdouble: abgemeldet keine Inhalte/DB-Aufrufe; falsches Passwort AUTH; frischer Login ohne Demo. Alle vier Sport-/Physiokombinationen geprüft. | Echter Login mit bestätigtem Supabasekonto offen. |
| P02 | Echte PostgreSQL-Migration in PGlite: A/B-Rollen, fremde explizite ID für SELECT/INSERT/UPDATE/DELETE abgewehrt; anon für alle vier Operationen gesperrt; eigene Daten erhalten. | Supabase Auth/REST mit zwei realen Sitzungen offen; Cloudtest SKIP. |
| P03 | Persistenter lokaler Reload identisch, zwei SDK-Testclients, Logout/Wechsel ohne alte Ansicht, verspätete Antwort nach Logout verworfen. | Zweites echtes Gerät und echte Sitzungen offen. |
| P04 | 500 ml nach Speichern/Reload; gleiche ID ohne zweite Menge; Undo entfernt letzte Berechtigung und XP; Nachtrag/Mitternachtsbestätigung; 20 volle Tage = 5.000 XP, Level 11. | UI/Browser-Tageswechsel und reale Gerätespeicherung offen. |
| P05 | 10,5 g → 9 g; gleiche ID bleibt 9 g; Korrektur auf 1 g ergibt 9,5 g; Widerruf 10,5 g. Auslassen ohne Entnahme. Nach Inventur kein unberechtigter Refund. Nachfüllen/Reload, Mengenschwelle, STOCK_LOW, Stückbruch und Einheitenwechsel geprüft. | Cloudbestand und Handyformular offen. |
| P06 | Drei eigene Schritte mit Pflegeprodukt; Reload nach erstem Haken erhält Fortschritt. Optionales blockiert XP nicht. Rücknahme nimmt Bonus zurück. | Geführte UI/Fortsetzen am Handy offen. |
| P07 | Brusttraining/Butterfly als Entwurf nach Reload mit 15,5 kg erhalten, vor Abschluss 0 XP; Abschluss 30 Minuten, 50 XP, gleiche ID ohne Duplikat. Vorlage und Wiederverwendung ohne alte Haken/Ist-Werte. | Gym-UI und echtes zweites Gerät offen. |
| P08 | Nur-Physio-Modulwahl, 0 gegen null unverändert; 11 ungültig. Ausblenden erhält Historie/heutige XP. | Physio-UI und Cloudpersistenz offen. |
| P09 | CAS im lokalen Adapter und SQL geprüft. SDK-Testdouble: Timeout nach Commit zuerst nachgelesen, keine Doppelbuchung; Fehler vor Commit ohne XP und mit erhaltenem Befehl. Neuere Revision nach verspäteter Antwort bekommt kein gefährliches Undo. | Echte Tabs, echtes Netzwerk und Supabase-CAS offen. |
| P10 | Versionierter Export, Zielkontoprüfung, bestätigter Ersatz, Backup, Reset und Wiederimport; beschädigte/ungültige Dateien abgewiesen. Mitgeliefertes V1-Fixture zweimal gestartet: 500 ml, 25 g, 15 Minuten, 3 Haken, 0 rückwirkende XP. | Echter Alt-App-Export/Quellabgleich und Cloudimport offen. |
| P11 | Vollständiger lokaler Coretag zusammen durchgespielt: Wasser 500 ml, Protein 30 g, Einnahme 1,5 g, Gym 30 Min., Physio 15 Min., drei Abendschritte; 250 XP. Reload identisch; morgen leere Tageslisten bei Bestand 9 g und erhaltener Trainingsvorlage. Wochenwerte mit null für fehlende Messungen. | Handy, Navigation, reduzierte Bewegung und UI-Zusammenführung offen. |
| P12 | Auslieferung enthält lokale fest versionierte SDK-Datei und reine Beispielkonfiguration. Keine realen Schlüssel eingebracht; privilegierte Schlüssel/weitere Configfelder werden abgewiesen; keine Passwort-/Sessionpersistenz. Tests und Commit hier dokumentiert. | Browserbuild der zusammengeführten UI abschließend prüfen. |

Zusätzlich lokal: defektes JSON lässt Original unangetastet und bietet Rohdatenexport; Speicherlimit meldet Fehler statt Erfolg; Snapshotänderung verändert keine gespeicherten Daten; veralteter Tab lädt nach statt zu überschreiben; fehlgeschlagener Read legt kein leeres Cloudprofil an; Reset löscht über den Cloudadapter nur eigene ID mit erwarteter Revision und meldet anschließend ab. PostgreSQL prüft Eigentümer-/Revisionsschutz und RLS-Katalog. Kalenderprüfung in Berlin/UTC einschließlich 29.03.2026, Montag–Sonntag und künftigen Snapshots. Vollständig pausierte Tage zählen neutral; ein verpasster geplanter Tag unterbricht die Serie.

## Offene Nachweise und Grenzen

- Kein bestehender App-Quellstand und kein UI-Branch vorhanden. `dist/ui/` bleibt frei; keine Behauptung einer fertigen mobilen App. `dist/main.js`/HTML erst auf `integration/pulse-1` verdrahten und den alten aktiven Schreibpfad dort entfernen. Bestehende Live-Site unverändert.
- `pulse1` wurde gegen die Spezifikation und das gelieferte Fixture geprüft. Die verlinkte private Site war über das Webwerkzeug nicht zugänglich. Gegen den echten alten Schreibpfad ist das Format **nicht bestätigt**. Vor echten Daten Export/Quelle abgleichen; die Sportdemo speichert kein `pulse1`.
- Der Cloudtest ist wegen fehlender expliziter Projektfreigabe/Konfiguration übersprungen. [Testprojekt-Anleitung](../../supabase/README.md) enthält die Freigabesperre, Migration, Policyprüfung und erforderliche Variablen. Keine automatische Migration. Keine echten Gesundheitsdaten vor bestandener Trennungsprüfung.
- Physischer Cloudreset beendet diese lokale Sitzung. Vor Reset weitere Gerätesitzungen schließen; Neuanlage beginnt laut Datenmodell wieder mit Revision 1. Diesen destruktiven Gerätefall gesondert testen. Normale Updates/Import/Undo behalten monotone Revisionen.
- Kalenderprognosen, automatische Wochenvorschläge, Serienpläne und Offline-Warteschlange sind Folgeversionen laut Abschnitt 02/Releasevertrag. `warnDays` wird gespeichert, in 1.0 nur die Mengenschwelle ausgewertet.
- P11 und alle visuellen/Bedienprüfungen (320/390/430 px, Tastatur, reduzierte Bewegung, Navigation) bleiben der UI-/Handyabnahme vorbehalten. A30–A40 werden nur insoweit angewandt, wie sie den gelieferten Tagebuchumfang betreffen.

Keine Cloudfreigabe, solange die offenen Trennungs-, Geräte- und Integrationstests fehlen. Zurücksetzen des Codes: Basis-/ersten Integrationscommit verwenden. Nutzerdaten zuvor separat exportieren; ein Git-Rollback stellt keine Nutzerdaten wieder her.
