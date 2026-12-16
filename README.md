# Pulse 1.0 – integrierter privater Test

**Training V2 – Zwischenintegration:** Branch `integration/pulse-training-v2`, eigener Worktree `Pulse-training-integration-v2`, lokaler Server `http://127.0.0.1:5186/?mode=local`. Core-Vertrag und Tausch-/Historienfunktionen sind verfügbar; Claudes neuer UI-V2-Branch steht noch aus. [V2-Testbericht und T01–T12](tests/integration/TRAINING-V2-REPORT.md). Isolierte Browserprüfung: `npx playwright test -c playwright.training.config.js` (eigener Server auf 5187, kein Wiederverwenden von 5174).

**Exercise Engine:** Auf `feature/pulse-exercise-engine` verfügbar: [verbindlicher API-Vertrag](contract/exercise-api.md), [Quellen und Offlinebetrieb](docs/exercise-sources.md), [Übergabe und Tests](tests/integration/EXERCISE-REPORT.md). Die neue Engine verändert Claudes Frontend nicht; dessen Anbindung erfolgt über `createExerciseEngine({store})`.

Branch `integration/pulse-1`, Arbeitskopie `C:/Users/Marvin/Downloads/Pulse-Handoff/Pulse-integration`. Core und Frontend sind über den echten Store verbunden. Ohne Konfigurationsdatei startet ausdrücklich der lokale Modus; keine Demodaten, kein Mock, kein automatischer Cloud-Fallback.

**Aktueller Cloud-/Registrierungsstand:** Beide Signup-Branches sind integriert. Die echte Projektkonfiguration liegt nur in der ignorierten `dist/config.local.js`. Registrierung, Bestätigung, Login, Speicherung, unabhängiges Laden und Logout wurden am freigegebenen Projekt getestet. Details: [aktualisierter Testbericht](tests/integration/SIGNUP-REPORT.md).

## Start

```powershell
cd C:\Users\Marvin\Downloads\Pulse-Handoff\Pulse-integration
npm ci
npm --prefix dist/core ci
npm start
```

PC mit Cloud: **http://127.0.0.1:5174/?mode=supabase**. Separater lokaler Modus: **http://127.0.0.1:5174/?mode=local**. Die Links oben in der App wählen ausdrücklich den Modus. Der in dieser Sitzung gestartete Prozess läuft ohne Konsolenfenster weiter; ein eigener `npm start` läuft in deiner Konsole. Falls Port 5174 belegt ist, zunächst den vorhandenen Pulse-Server verwenden.

iPhone am selben Router/WLAN, **lokaler Modus**: **http://192.168.2.31:5174/?mode=local**. Cloud auf einem echten iPhone erfordert eine HTTPS-Testadresse; auf der HTTP-LAN-Adresse wird kein Cloudpasswort abgefragt. PC darf per Ethernet verbunden sein. Kein Tunnel oder Portforwarding. Bei geänderter PC-Adresse zeigt der Server die aktuellen LAN-Adressen an. Falls Windows eine Firewallfreigabe verlangt, Node nur für das eigene private Netzwerk zulassen.

Lokale Daten liegen pro Gerät, Browser und Ursprung getrennt. `localhost`, `127.0.0.1` und die LAN-IP sind unterschiedliche Speicherorte. Auch das iPhone synchronisiert im lokalen Modus nicht mit dem PC. Mit Export/Import lassen sich bewusst Daten übertragen. IndexedDB serialisiert lokale Schreibvorgänge, wenn über HTTP keine Web Locks verfügbar sind. Der Server liefert weder `.git`, `.env`, Backups noch `node_modules` aus.

## Tests

```powershell
npm test
npx playwright install chromium webkit
npm run test:browser
```

Browserprüfungen verwenden echte UI und echten lokalen Store; zusätzlich wird die vorhandene Mock-UI-Regressionssuite separat ausgeführt. Node-Tests enthalten SQL/RLS-Prüfung mit PostgreSQL im Arbeitsspeicher. Details und Grenzen: [Integrationsbericht](tests/integration/INTEGRATION-REPORT.md).

## Supabase vorbereiten

Anleitung: [supabase/README.md](supabase/README.md). Beispiel: [dist/config.example.js](dist/config.example.js). Konfiguration bereits mit Projekt-URL und Publishable Key lokal eingerichtet, ohne privilegierte Schlüssel. Keine erneute Migration und keine Löschung bestehender Cloud-Daten. Der markierte synthetische 1-ml-Testeintrag bleibt erhalten.

Für die manuelle Anmeldung ist das erzeugte Testpasswort auf diesem Windows-Konto verschlüsselt unter `.pulse-runtime/signup-credentials.xml` gespeichert. `./scripts/copy-test-password.ps1` kopiert es in deine lokale Zwischenablage, ohne es auszugeben. Nicht in Chat/Git einfügen. Die Runtime-Datei wird weder eingecheckt noch vom Pulse-Server ausgeliefert.

[Tatsächliche Schnittstelle](contract/INTEGRATION.md) · [UI-Vertrag](tests/ui/README.md) · [SQL-Migration](supabase/001_pulse_state.sql)
