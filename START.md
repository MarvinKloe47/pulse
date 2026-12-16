# Pulse 1.0 gemeinsam entwickeln

**Stand 15.12.2026 · Spezifikation 1.3** · Ein privater, durchgehend bedienbarer Tagesablauf ist das Ziel. Das Paket enthält Konzept, Auftrag, Vertrag, Tests und eine Sportdemo. Es enthält keine produktiven Zugangsdaten und keinen Checkout der privaten Site.

## Einmal vorbereiten

1. Aktuellen Stand der [privaten App](https://pulse-daily-mk7862.jezzko7.chatgpt.site) einschließlich dist/index.html in einem gemeinsamen privaten Entwicklungsrepo bereitstellen. Pulse/ aus dem Archiv unter docs/pulse/ einfügen. Basiscommit für beide Arbeitskopien festhalten. Falls der Quellstand noch fehlt, mit isolierten Modulen und Fixtures beginnen. Keine vollständige Integration behaupten.
2. Getrennte Branches feature/pulse-ui und feature/pulse-core verwenden. Beide erhalten dieses Paket. Die Rolle des Integrators übernimmt Codex.
3. Für Cloudtests ein separates Supabase-Projekt mit zwei bestätigten Testkonten vorsehen. Konfiguration aus Projekt-URL und Publishable Key. Geheimnisse ausschließlich in der zugelassenen Projektumgebung verwalten. Bis dahin lokale Testdaten verwenden.
4. Maßgeblich sind Pulse-Konzept.md Abschnitte 02 und 06 sowie der Releasevertrag am Anfang von contract/README.md. Die weiteren Kapitel sind das vollständige Zielbild. Übergabe nach dem ersten Ende-zu-Ende-Wassertest und nach Fertigstellung.

## Auftrag für Claude · direkt kopieren

> Du verantwortest das mobile Frontend für Pulse 1.0. Lies docs/pulse/Pulse-Konzept.md, den Releasevertrag in contract/README.md und die Freigabe in Abnahme.md. Arbeite in feature/pulse-ui ausschließlich unter dist/ui/ und tests/ui/. Erstelle dist/ui/app.js mit export function mount(root,store). Entwickle ohne Backend-Abhängigkeit mit einem austauschbaren Mock in tests/ui/. Setze den Figma-Stil mit Pip, klaren Zahlen, großen Touchflächen und abschaltbaren Animationen um. Nutze das verlinkte Figma-Original, ersatzweise die Designwerte. Die HTML-Sportdemo ist nur eine Orientierung. Baue zuerst Anmeldung, Modulwahl, Heute, Wasser, Speichern, Fehler und Undo. Liefere den ersten Commit unmittelbar zur Integration. Ergänze danach alle Pflichtfelder aus Abschnitt 02, insbesondere eigene Übungen, optionale Physio, Produktmengen, Nachfüllen und die persönliche Abendroutine. Kein direkter Supabase-Zugriff, keine eigene XP-Berechnung, keine produktiven Fixtures. Prüfe 320, 390 und 430 px, Tastatur und reduzierte Bewegung. Liefere Commit, Startbefehl, Testergebnisse und offene Punkte. Keine Veröffentlichung.

## Auftrag für Codex · direkt kopieren

> Du verantwortest den Datenkern und die Integration von Pulse 1.0. Lies docs/pulse/Pulse-Konzept.md, contract/README.md und Abnahme.md. Arbeite in feature/pulse-core unter dist/core/, supabase/, tests/core/ und tests/integration/. Erstelle dist/core/store.js mit createStore(), lokalem Testadapter, Supabase-Adapter, Auth und einem gemeinsamen Datenvertrag. Prüfe das vorhandene pulse1-Format gegen die Quelle. Liefere SQL-Migration und RLS-Prüfungen nach Abschnitt 06, Beispielkonfiguration, reproduzierbare Testbefehle und eine Anleitung. Keine Secrets im Browser. Keine Datenbankänderungen außerhalb eines ausdrücklich freigegebenen Testprojekts. Beginne mit Login, Laden, einmaligem Wassereintrag, Revision, Konflikt und Undo. Danach implementiere alle Pflichtregeln aus Abschnitt 02 einschließlich Beständen, Trainingsvorlagen, XP und bestätigtem Import. Falls kein Supabase-Zugriff besteht, entwickle lokal weiter und kennzeichne offene Cloudtests. Halte dist/ui/ frei. Liefere den ersten Integrationscommit frühzeitig und dokumentiere die ausgeführten Tests. Keine Veröffentlichung.

## Integration durch Codex

> Führe die beiden Branches auf integration/pulse-1 zusammen. Verbinde dist/main.js und dist/index.html ausschließlich im Integrationsbranch. Entferne den alten aktiven Schreibpfad, erhalte den lesenden Import. Keine Beispieldaten in der Live-Logik. Prüfe die Freigabematrix mit Testdaten. Melde getrennt, was lokal funktioniert, was gegen Supabase bestätigt wurde und was am echten Handy offen ist. Liefere private Testfassung, Commit, Testbericht, Export und Rückweg. Bei fehlendem Pflichtmerkmal als Vorschau kennzeichnen. Keine produktive Veröffentlichung.
