# Integration

Aktueller integrierter Stand: [INTEGRATION-REPORT.md](INTEGRATION-REPORT.md). Start der echten Anwendung: `npm start` ab Projektstamm. Die folgenden Einzeltests bleiben separat reproduzierbar.

Ab Projektstamm: `npm --prefix dist/core ci`, anschließend `npm --prefix dist/core test`.

- `adapters.test.mjs`: Auth-/SDK-Vertrag mit Testdouble, einschließlich Logout-Rennen, CAS, Netzwerk und unklarer Commitantwort.
- `rls.test.mjs`: echte Migration/Policies im lokalen PostgreSQL (PGlite, nur Arbeitsspeicher). Kein externes Projekt.
- `cloud.test.mjs`: echte Supabase-Sitzungen, standardmäßig SKIP. Freigabesperre und Anleitung unter [supabase/README.md](../../supabase/README.md).
- [TEST-REPORT.md](TEST-REPORT.md): tatsächlicher Stand, Belege und offene Freigabeprüfungen.

Core und UI sind auf `integration/pulse-1` zusammengeführt und über HTML/main verbunden. Browserintegration: `npm run test:browser`; die Mock-UI-Suite läuft getrennt vom echten lokalen Tagesablauf. Cloudfreigabe weiterhin offen.
