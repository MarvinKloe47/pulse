# Übungsquellen und Betrieb

Stand: 16.12.2026. Schnittstelle: [exercise-api.md](../contract/exercise-api.md).

## Quellenentscheidung

Die öffentliche [wger-API](https://wger.de/en/software/api) liefert ohne Anmeldung JSON. Der geprüfte Endpunkt `/api/v2/exerciseinfo/` lieferte HTTP 200 und 986 Datensätze über zehn Seiten. 638 enthielten deutsche und englische Übersetzungen. Nach Ausschluss von 14 Einträgen mit unzureichender Lizenz/Urheberzuordnung und elf ohne deutsche Beschreibung bleiben 613. Hinzu kommen unverändert übernommene Namen, Geräte, Messarten und Aliase aller 62 Pulse-Vorgaben aus `2b93cda1934f2d6b36a09c0c523e33226aac7755`. Deren englische Namen wurden ergänzt; die Quelle enthielt keine Beschreibungen. Gesamt: 675 Einträge, 24 lokal gespeicherte Bilder.

[free-exercise-db](https://github.com/yuhonas/free-exercise-db), geprüft bei `1970b4a8326c2e2f65d289aca7f9b7420fddf48e`, enthält 887 eindeutige Einträge, 873 mit Bildpfaden und fünf ohne Anleitung. Native deutsche Übersetzungen fehlen. JSON steht unter [Unlicense](https://github.com/yuhonas/free-exercise-db/blob/main/LICENSE); das README weist ausdrücklich auf abweichende Bildrechte hin. Deshalb werden diese Daten und Bilder derzeit nicht eingebunden. Die größere Rohmenge bietet für diesen deutschen Katalog keinen ausreichenden Vorteil gegenüber wger.

wger ist eine Communityquelle: Übersetzungen, Muskelzuordnung und Anleitung sind nicht redaktionell oder medizinisch von Pulse geprüft. Messarten der wger-Einträge werden aus Gerät/Kategorie/Name abgeleitet und als `inferred-editable` gekennzeichnet. Die UI muss Änderungen zulassen. Ähnliche Namen bleiben getrennte IDs. Kein automatischer Abgleich mit eigenen Übungen und keine automatische Belastungsempfehlung.

## Rechte und Herkunft

Die [wger-Projektbeschreibung](https://github.com/wger-project/wger) unterscheidet AGPL-Anwendungscode von separat lizenzierten Übungsdaten. Es wurde kein wger-Anwendungscode übernommen. Jeder übernommene Text führt Quelle, Version, Autor und individuelle Lizenz. Zulässig im Import: CC0, CC BY 4.0, CC BY-SA 3.0/4.0; andere oder unklare Zuordnungen werden ausgelassen. Bilder benötigen eine eigene eindeutige Lizenzzuordnung und Urheberschaft; KI-Bilder werden ausgelassen. Siehe [Lizenzhinweise](../dist/core/data/LICENSE-wger.md).

Die Suchergebnisse liefern diese Angaben auch an Claude. Die UI muss bei Beschreibungen und Bildern die zugehörigen Urheber-, Quellen-, Lizenz- und Änderungshinweise zugänglich anzeigen. Share-Alike-Texte/Bilder dürfen bei Weitergabe bearbeiteter Fassungen nicht pauschal als proprietäre Pulse-Inhalte deklariert werden. Vor Veröffentlichung bleibt die konkrete Darstellung der Attribution im neuen Frontend zu prüfen.

## Cache, Datenschutz und Reproduktion

Der Browser importiert den gebündelten Katalog ohne Netzwerkabhängigkeit. Öffentlicher Cache: `pulse-public-exercise-catalog-v1`. Quota-/Lesefehler führen zum Bündel zurück. `refreshCatalog()` lädt ausschließlich das eigene `dist/core/data/catalog.json`; ein Fehler erhält den letzten gültigen Bestand. Bilder liegen ebenfalls auf demselben Ursprung. Keine Suchbegriffe, Nutzersitzungen, Schmerzen oder Messwerte gehen an wger oder GitHub. Private Favoriten, Vorlagen und Entwürfe verbleiben im normalen Store mit dessen Revision und Supabase-RLS. Kein zusätzliches Cloudschema erforderlich.

```powershell
npm ci
npm --prefix dist/core ci
npm test
npm run test:browser
# Optionaler bewusster Neuimport ausschließlich öffentlicher Quelldaten:
node scripts/import-exercise-catalog.mjs
# Wiederaufbau aus vorhandenem Roh- und Bildcache ohne Netzwerk:
node scripts/import-exercise-catalog.mjs --offline
```

Ein Neuimport ist keine deterministische Wiederholung eines alten Netzwerkstands. Der eingecheckte Snapshot und `catalog-manifest.json` enthalten Stand, Mengen und SHA-256; Tests prüfen die Integrität. Importskript greift weder auf Store noch Auth-Konfiguration zu. Für Cloudtests der Engine wurde nur der Adapter-Testdouble verwendet; keine externe SQL-Migration und keine echten Cloudschreibvorgänge für diese Erweiterung.
