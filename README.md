# Pulse 1.0 – integrierter privater Test

Branch `integration/pulse-1`, Arbeitskopie `C:/Users/Marvin/Downloads/Pulse-Handoff/Pulse-integration`. Core und Frontend sind über den echten Store verbunden. Ohne Konfigurationsdatei startet ausdrücklich der lokale Modus; keine Demodaten, kein Mock, kein automatischer Cloud-Fallback.

## Start

```powershell
cd C:\Users\Marvin\Downloads\Pulse-Handoff\Pulse-integration
npm ci
npm --prefix dist/core ci
npm start
```

PC: **http://localhost:5174/**. Der gestartete Prozess läuft ohne Konsolenfenster weiter. Für einen späteren Neustart genügt `npm start`; falls Port 5174 schon belegt ist, zunächst den vorhandenen Pulse-Server verwenden.

iPhone am selben Router/WLAN: **http://192.168.2.31:5174/** (aktuell ermittelte LAN-Adresse dieses PCs). PC darf per Ethernet verbunden sein. Safari öffnen, URL eingeben. Kein Tunnel, kein Portforwarding. Bei geänderter PC-Adresse zeigt der Server die aktuellen LAN-Adressen an; virtuelle Adapter sind nicht die WLAN-Zieladresse. Falls Windows eine Firewallfreigabe verlangt, Node nur für das eigene private Netzwerk zulassen. Der Server bleibt ein Entwicklungsserver im eigenen Netz.

Lokale Daten liegen pro Gerät, Browser und Ursprung getrennt. `localhost`, `127.0.0.1` und die LAN-IP sind unterschiedliche Speicherorte. Auch das iPhone synchronisiert im lokalen Modus nicht mit dem PC. Mit Export/Import lassen sich bewusst Daten übertragen. IndexedDB serialisiert lokale Schreibvorgänge, wenn über HTTP keine Web Locks verfügbar sind. Der Server liefert weder `.git`, `.env`, Backups noch `node_modules` aus.

## Tests

```powershell
npm test
npx playwright install chromium webkit
npm run test:browser
```

Browserprüfungen verwenden echte UI und echten lokalen Store; zusätzlich wird die vorhandene Mock-UI-Regressionssuite separat ausgeführt. Node-Tests enthalten SQL/RLS-Prüfung mit PostgreSQL im Arbeitsspeicher. Details und Grenzen: [Integrationsbericht](tests/integration/INTEGRATION-REPORT.md).

## Supabase vorbereiten

Anleitung: [supabase/README.md](supabase/README.md). Beispiel: [dist/config.example.js](dist/config.example.js). Kopie nach `dist/config.local.js` aktiviert bewusst den Cloudmodus. Diese Datei ist von Git ausgeschlossen. Nur Projekt-URL und Publishable Key eintragen; niemals privilegierte Schlüssel oder Passwörter. Cloudmodus über HTTPS bzw. localhost, keine Zugangsdaten über die HTTP-WLAN-Testseite. Keine Cloudmigration und kein externer Zugriff wurden ausgeführt.

[Tatsächliche Schnittstelle](contract/INTEGRATION.md) · [UI-Vertrag](tests/ui/README.md) · [SQL-Migration](supabase/001_pulse_state.sql)
