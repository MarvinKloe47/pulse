# Separates Supabase-Testprojekt

Hier wurde kein externes Projekt verbunden und keine Migration extern ausgeführt. Nur in einem ausdrücklich freigegebenen, entbehrlichen Testprojekt anwenden, niemals im Bestandsprojekt oder in Produktion.

1. Eigenes Testprojekt anlegen, EU-Region bevorzugen. Öffentliche Neuanmeldung deaktivieren. Zwei unterschiedliche bestätigte Testkonten A/B vorab einrichten; kein Mail-Link-Login nötig. Nur synthetische Testdaten verwenden.
2. Projektidentität prüfen und die ausdrückliche Freigabe für genau dieses Projekt dokumentieren. Im SQL-Editor dieses Projekts `001_pulse_state.sql` anwenden. Kein Deploymentskript führt dies automatisch aus. Bei vorhandener Tabelle abbrechen und Bestand prüfen.
3. `verify_policies.sql` ausführen. Erzwungene RLS, vier Policies für authenticated, keine Tabellenrechte für anon/PUBLIC. Eigentümerprüfung für SELECT/DELETE in USING, INSERT in WITH CHECK, UPDATE in beidem. Der Revisions-/Zeitstempeltrigger ist SECURITY INVOKER, kein frei ausführbarer privilegierter RPC.
4. Nur URL und Publishable Key in die Browserkonfiguration eintragen. Das SDK ist lokal gebündelt. Passwörter und Bearer-Tokens weder in Konfiguration noch Git/Chat/Logs schreiben. Sitzungen bleiben im Arbeitsspeicher. Auth-, Datenbank- und Site-Zugang sind unabhängig.
5. Zwei leere, entbehrliche Konten für den Cloudtest verwenden. Er bricht ab, sobald eines schon Daten besitzt. Er erzeugt nur synthetische eigene Zeilen und löscht sie im Cleanup. Bei Prozessabbruch vor Cleanup diese Testzeilen manuell prüfen/entfernen.

## Cloudtest bewusst freischalten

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
