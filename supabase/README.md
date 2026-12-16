# Separates Supabase-Testprojekt

Aktuelles freigegebenes Projekt: `https://enqennbghqoorlkcodvb.supabase.co`. Migration und RLS-Prüfungen waren laut Projektinhaber bereits erfolgreich. **Nicht erneut migrieren und keine bestehenden Cloud-Daten löschen.** Die aktuelle Integration verwendet nur Publishable Key und normale Auth-/RLS-geschützte Clientzugriffe. Kein Produktivdeployment.

## Integriertes Frontend konfigurieren

Die echte lokale Konfiguration ist bereits eingerichtet; für weitere Arbeitskopien:

1. Im Projekt die HTTPS-Projekt-URL und den Publishable Key (`sb_publishable_…`) ermitteln. Kein Secret-/Service-Role-Key und kein Datenbankpasswort.
2. `dist/config.example.js` nach `dist/config.local.js` kopieren. Eine vorhandene Datei vorher prüfen, nicht blind überschreiben. Diese Datei ist in `.gitignore` ausgeschlossen.
3. Nur `options.config.url` und `options.config.publishableKey` ersetzen; `options.mode` bleibt `supabase`. Keine anderen Konfigurationsfelder werden akzeptiert.
4. Cloud über `http://127.0.0.1:5174/?mode=supabase` am PC oder über HTTPS öffnen. `?mode=local` ist eine separate Wahl, kein Cloud-Fallback. HTTP-WLAN mit LAN-IP bleibt dem lokalen Modus vorbehalten.
5. Mit dem bestätigten Pilotkonto anmelden. Ein vollständiger Browserneustart erfordert erneut Login, weil Tokens ausschließlich im Arbeitsspeicher liegen. Nach Login wird nur die eigene Zeile geladen, bei erfolgreichem Lesen ohne Treffer angelegt.
6. Zwei-Geräte-Test mit derselben bereitgestellten HTTPS-Testadresse und demselben Konto; Konto B für Trennung. Lokale Daten auf PC/iPhone sind dagegen getrennt und werden niemals automatisch in Cloud übertragen. Import erst nach Vorschau und Bestätigung des Zielkontos.

Ohne `config.local.js` wählt das eingecheckte `dist/config.js` ausdrücklich `local`. Zum Rückweg die Cloudkonfiguration außerhalb des Builds sichern und entfernen, dann neu laden. Bestehende Cloudzustände werden dadurch nicht gelöscht. Passwörter weder in Konfiguration noch Testprotokoll schreiben.

## Registrierung und Bestätigung

Read-only geprüft: Auth-Einstellungen HTTP 200, E-Mail-Provider aktiv, Registrierung erlaubt, E-Mail-Bestätigung erforderlich. Diese Einstellungen wurden nicht verändert. `signUp(email,password)` hält ohne Session die App abgemeldet; erst nach Bestätigung und Passwortlogin werden eigene Daten geladen. Passwortwiederholung, mindestens acht Zeichen, klare Meldungen für Rate Limit, schwaches Passwort, deaktivierte Registrierung, Mailbeschränkung und unbestätigte E-Mail sind integriert.

Für Bestätigungslinks später im Supabase-Dashboard die Site URL und erlaubten Redirect-URLs passend zur privaten Testadresse kontrollieren, etwa `http://127.0.0.1:5174/dist/index.html?mode=supabase`. Kein automatischer Dashboard-/Auth-Settings-Schreibzugriff wurde vorgenommen. Ein Bestätigungslink kann die E-Mail bereits bestätigen, auch wenn seine anschließende Zielseite nicht erreichbar ist; danach die Pulse-URL direkt öffnen und anmelden. URL-Fragmente mit Sessiontokens werden von Pulse entfernt; kein automatischer Login daraus.

Die SQL-Dateien bleiben unveränderte Referenz. Ihre Regressionstests laufen ausschließlich in PostgreSQL im Arbeitsspeicher. Bestehende externe Tabelle, Policies und Daten werden nicht migriert, zurückgesetzt oder importiert.

## Nicht destruktive Live-Nachweise

- `scripts/check-live-signup.mjs --register-approved-email`: nur nach ausdrücklicher Freigabe; kein Teil des normalen Testlaufs, keine erneute Anmeldungsmail für bereits bestätigte Konten erforderlich.
- `scripts/check-live-roundtrip.mjs --append-approved-test-entry`: explizit opt-in, ergänzt genau einen markierten 1-ml-Eintrag, vergleicht vorhandene Daten im Arbeitsspeicher und lädt in einer unabhängigen Sitzung. Keine Bereinigung/Löschung. Nicht unbedacht wiederholen, da ein neuer Testeintrag entsteht.
- `scripts/check-live-browser.mjs --read-approved-account`: echte UI-Anmeldung/Laden/Abmeldung in Chromium und WebKit, ohne Screenshots, Traces, Passwörter oder Gesundheitsdaten zu protokollieren. Eine neue Einrichtung kann ausdrücklich übersprungen werden.

Die lokalen Zugangsdaten sind Windows-verschlüsselt, von Git ausgeschlossen und nicht über den Pulse-Server erreichbar. Die normalen Regressionstests verwenden ausschließlich synthetische Daten und Auth-Testdoubles.

## Cloudtest bewusst freischalten

**Historische destruktive Prüfung: im aktuellen Projekt nicht freischalten.** Sie bleibt zusätzlich durch `PULSE_ALLOW_DISPOSABLE_DELETES=yes` gesperrt. Der aktuelle Auftrag verbietet bestehende Daten zu löschen; hierfür wurden stattdessen die obigen Live-Prüfungen ohne DELETE eingesetzt. Die folgende Tabelle dient nur als Referenz für ein künftig ausdrücklich freigegebenes Wegwerfprojekt.

In einer privaten zugelassenen Prozessumgebung setzen, nicht in eine eingecheckte Datei:

| Variable | Wert |
|---|---|
| `PULSE_TEST_URL` | URL des freigegebenen Testprojekts |
| `PULSE_APPROVED_TEST_URL` | dieselbe URL als zusätzliche Ausführungssperre |
| `PULSE_TEST_KEY` | Publishable Key des Testprojekts |
| `PULSE_A_EMAIL`, `PULSE_A_PASSWORD` | bestätigtes entbehrliches Konto A |
| `PULSE_B_EMAIL`, `PULSE_B_PASSWORD` | bestätigtes entbehrliches Konto B |

```powershell
node --test tests/integration/cloud.test.mjs
```

Die Sperrvariable ist keine Erlaubnis für ein Produktionsprojekt; die tatsächliche Freigabe muss vorliegen. Keine `.env` wird automatisch eingelesen. Im Test werden keine Sessions, Schlüssel, Passwörter oder Serverantworten ausgegeben. Ohne vollständige Konfiguration steht er auf SKIP, nicht bestanden.

Der Test prüft echten Passwortlogin, eigene Inserts, explizite fremde IDs bei Lesen/Anlegen/Ändern/Löschen, alle vier anonymen Operationen, unabhängige zweite Sitzung, konkurrierende CAS-Updates und Logout. Danach zusätzlich P03 am echten zweiten Gerät und P11 am Handy durchführen. SDK-Testdoubles prüfen ausschließlich den Clientvertrag. PGlite prüft die tatsächliche Migration/Policies im lokalen PostgreSQL mit synthetischem `auth.uid()`; auch das ersetzt keine Supabase-Auth-/REST-Abnahme.

## Schreibweg und Löschung

Eigene Zeile erst nach erfolgreichem Lesen ohne Treffer anlegen. Ein konkurrierendes Insert führt zum Nachlesen. Updates enthalten `user_id` und erwartete `revision`, verwenden `.select()` und niemals Upsert. Die Datenbank erzwingt Startrevision 1 und bei Update genau +1, Eigentümer unveränderlich, Zeitstempel aus der Datenbank. Nach unklarer Antwort wird zuerst die Befehls-ID nachgelesen. Keine automatische Zusammenführung.

`RESET` löscht nach Zielkonto-Bestätigung ausschließlich die eigene Zeile mit erwarteter Revision und beendet die lokale Sitzung. Bei unklarer Antwort wird zuerst nachgelesen. Zuvor Export anbieten und andere Gerätesitzungen schließen: Ein späterer Login legt wieder eine neue Zeile mit Revision 1 an. DELETE-Policy und Adapterweg sind lokal geprüft; der Gerätefall ist vor Cloudfreigabe separat zu bestätigen.

Grundlagen: [Supabase RLS](https://supabase.com/docs/guides/database/postgres/row-level-security), [Publishable Keys](https://supabase.com/docs/guides/getting-started/api-keys), [Passwort-Login](https://supabase.com/docs/reference/javascript/auth-signinwithpassword).
