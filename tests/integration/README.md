# Integration

Ab Projektstamm: `npm --prefix dist/core ci`, anschließend `npm --prefix dist/core test`.

- `adapters.test.mjs`: Auth-/SDK-Vertrag mit Testdouble, einschließlich Logout-Rennen, CAS, Netzwerk und unklarer Commitantwort.
- `rls.test.mjs`: echte Migration/Policies im lokalen PostgreSQL (PGlite, nur Arbeitsspeicher). Kein externes Projekt.
- `cloud.test.mjs`: echte Supabase-Sitzungen, standardmäßig SKIP. Freigabesperre und Anleitung unter [supabase/README.md](../../supabase/README.md).
- [TEST-REPORT.md](TEST-REPORT.md): tatsächlicher Stand, Belege und offene Freigabeprüfungen.

UI-Quellstand und gemeinsamer bestehender App-Checkout fehlen. `dist/ui/` bleibt frei. Zusammenführung und HTML-/main-Verdrahtung erst auf `integration/pulse-1`, sobald der UI-Branch vorliegt. Diese Lieferung ist eine Integrationsvorschau, keine private Cloudfreigabe.
