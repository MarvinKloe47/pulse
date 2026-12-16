# Registrierung und echte Cloudanbindung

16.12.2026 · `integration/pulse-1` · kein Produktivdeployment.

Die Remote-Branches `feature/pulse-signup-core` (dcf7701) und `feature/pulse-signup-ui` (aab4ba4) wurden nach `git fetch origin` mit echten Mergecommits integriert. Die bisherige Integration bleibt erhalten. Rücksprungreferenz: `backup/pre-signup-integration-d2f5d7d`. Beide ursprünglichen Entwicklungsworktrees bleiben unverändert.

## Echte Cloudtests

Projekt: `https://enqennbghqoorlkcodvb.supabase.co`. Konfiguration ausschließlich mit Publishable Key in der von Git ausgeschlossenen `dist/config.local.js`. Keine privilegierten Schlüssel.

Read-only Auth-Einstellungen: HTTP 200, E-Mail-Provider aktiv, Registrierung erlaubt, E-Mail-Bestätigung erforderlich. Die Registrierungsanfrage für die freigegebene Adresse war erfolgreich. Der Nutzer öffnete den Bestätigungslink; anschließend war der echte Passwortlogin erfolgreich.

Ein ausdrücklich markierter synthetischer **1-ml-Wassereintrag** wurde ergänzt. Bestehende Profil-, Plan-, Produkt-, Bewegungs-, Bestands- und Tagesdaten wurden im Arbeitsspeicher auf Erhalt verglichen. Eine unabhängige SDK-Sitzung lud denselben Eintrag. Danach bestätigten **Chromium und WebKit mit getrennten Browserprofilen** über die echte integrierte UI Login, Laden des Eintrags und Logout. Nach Abmeldung keine privaten Inhalte; keine lokalen Cloud-Gesundheitsdaten. Der Testeintrag bleibt bewusst erhalten.

Keine SQL-Migration erneut ausgeführt, keine externen Policies geändert, keine Cloud-Daten gelöscht, kein Reset/Import/Cleanup im echten Projekt. Die wiederholten SQL-Regressionstests liefen nur in einer isolierten Datenbank im Arbeitsspeicher. Die bereits erfolgte externe Migration-/RLS-Abnahme stammt vom Projektinhaber. Die historische destruktive Zwei-Konten-Probe bleibt zusätzlich gesperrt.

Das erzeugte Testpasswort liegt Windows-verschlüsselt in `.pulse-runtime/signup-credentials.xml`, weder in Git noch Browserkonfiguration oder Protokollen. Mit `scripts/copy-test-password.ps1` im Integrationsworktree lokal in die Zwischenablage kopieren. Echte Browserprüfungen liefen ohne Screenshots/Traces oder Passwort-/Gesundheitsdatenprotokolle.

## Regressionen

- Node: **54 Tests, 53 bestanden, ein bewusst gesperrter destruktiver Cloudtest übersprungen**, in Berlin und UTC.
- Browser: **38/38 bestanden**, Chromium/WebKit. Darin die bisherigen 34 Mock-UI-Szenarien je Browser sowie neue Registrierungsprüfungen mit isoliertem Auth-Testdouble.
- Zusätzliche echte Cloudprüfungen wie oben beschrieben; sie werden nicht automatisch durch `npm test` ausgeführt und erzeugen keine weiteren Registrierungen/Einträge bei normalen Regressionen.
- Neue Tests: Passwortwiederholung, Bestätigung ohne privaten Zugriff, sofortige Session, lokale Modustrennung, Rate Limit/Schwäche/deaktivierte Registrierung/Netzfehler, unbestätigter Login, doppelte Anfrage, Logout während Signup und Entfernung von URL-Tokens.

Zusätzlich korrigiert: Startseitenweiterleitung erhält `?mode=local|supabase`, sodass die echte Cloudkonfiguration den lokalen Modus nicht verdrängt. Ein unbestätigter Login wird nicht als Netzfehler ausgegeben. Ein Konfigurationsfehler wechselt nicht heimlich zu lokal.

## Start und verbleibende Grenzen

- Cloud: **http://127.0.0.1:5174/?mode=supabase**
- Lokal: **http://127.0.0.1:5174/?mode=local**
- WLAN/iPhone lokal: **http://192.168.2.31:5174/?mode=local**

Server erneut gestartet. Ein physisches iPhone mit Cloudzugriff benötigt weiterhin eine private HTTPS-Testadresse; bisher sind unabhängige Browser-/SDK-Sitzungen auf dem Entwicklungsrechner nachgewiesen. Kein Produktionsdeployment. Pip-Original und der Abgleich der echten alten pulse1-Quelle bleiben die bekannten offenen Punkte. Für weitere Arbeiten gilt jetzt der nachfolgende Exercise-Engine-Auftrag.
