# pulse. / Daily Quests
**Zielrelease 1.0 · Spezifikation 1.3 · 15. Dezember 2026**

Ein privater Alltagstest auf Marvins Handy ist das heutige Ziel. Diese Fassung ersetzt frühere Zeitpläne und die Vorgabe einer rein lokalen App. Abschnitt 02 entscheidet über den Lieferumfang, Abschnitt 06 über die Datenhaltung. Die übrigen Kapitel beschreiben auch die Ausbaustufen. Alle Werte aus Screenshots und Beispielen sind fiktiv.

[Design in Figma](https://www.figma.com/design/gNbu3TZK2PqN4oE4mATO20?node-id=1-36) · [Klickprototyp](https://www.figma.com/proto/gNbu3TZK2PqN4oE4mATO20/Pulse?node-id=1-36) · [Bestehende private Web-App](https://pulse-daily-mk7862.jezzko7.chatgpt.site)

## 01 / Was jeden Tag funktionieren muss

Marvin kommt vom Training, stellt seine Flasche ab und tippt auf „+ 500 ml“. Die Zahl steigt sofort, Pip springt kurz hoch. Beim ersten Wassereintrag des Tages kommen 50 XP dazu. Beim nächsten Glas bleibt die Buchung genauso schnell, die Animation fällt kleiner aus. Ein falscher Tipp lässt sich direkt rückgängig machen.

Abends sieht Marvin, welche Routinen noch offen sind. An einem Ruhetag kann er „Heute Pause“ auswählen und die App mit demselben Fortschritt schließen wie nach einer Sporteinheit. Am nächsten Morgen sind die Tageslisten wieder frei. Gestern bleibt im Verlauf unverändert.

**Produktziel** · Ein häufiger Eintrag braucht ab „Heute“ höchstens zwei Tipps, eine Korrektur einen weiteren. Ein kompletter Tag ist auch mit eingeschränkter sportlicher Belastung erreichbar. Erfolg messen wir in fünf manuellen Nutzertests mit frischen und gefüllten Profilen. Mindestens vier Personen sollen ohne Hilfe Wasser eintragen, einen Fehler korrigieren und einen Ruhetag finden. Kein Tracking-SDK.

## 02 / Was heute ausgeliefert werden soll

Mobile Web-App auf Basis des bestehenden HTML/CSS/JS-Projekts. Privat testen, keine öffentliche Registrierung. Supabase ist das Zielsystem. Die vorhandene Site bleibt bis zur Abnahme der Vergleichsstand. Falls Supabase fehlt, wird dieselbe Oberfläche mit lokalem Speicher als ausdrücklich gekennzeichnete Testversion bereitgestellt. Die Cloud-Freigabe bleibt dann offen.

| Bereich | Pflicht für die private 1.0 | Danach |
|---|---|---|
| Start | Anmelden, Name, Sportarten inklusive eigener Auswahl, Physio separat ein/aus, Ziele optional, Einstellungen änderbar | Geführte Einrichtung und mehrere Profile |
| Heute | Figma-Farben, Karten, XP, eine kurze abschaltbare Bestätigung, echtes Datum, klare Speicheranzeige | Pip-Outfits, Abzeichen und aufwendige Animationen |
| Ernährung | Wasser und Protein per Schnellwahl oder eigener Menge, Tagesstand, Verlauf, Korrektur | Lebensmitteldatenbank, Scanner |
| Supplements | Produkt, Form, Bestand, Einheit, Etiketttext, eigene Menge, Zeit und Wochentage, nehmen/auslassen, Bestandskorrektur, Nachfüllen und Mengenschwelle | Reichweitenprognose nach Kalender, Push und Etiketterkennung |
| Abend | Eine selbst benannte Routine mit frei sortierten Schritten, Produktname und Notiz pro Schritt, Haken und Fortsetzen | Mehrere Routinen, Timer, Kopieren und Pflegekatalog |
| Sport | Einheit frei benennen, eigene Übungen, Sätze mit Gewicht und Wiederholungen oder Zeit, Dauer, Abschluss, letzte Einheit wiederverwenden | Gerätespezifische Vergleiche, Pausentimer und Favoriten |
| Physio | Eigene Übungsfolge wiederverwenden, Dauer oder Wiederholungen, freiwillige Schmerzwerte links/rechts, separat ausblendbar | Detaillierte Langzeitdiagramme und wiederkehrende Freigaben |
| Woche | Sieben Tage ansehen, Datum wählen, Einheit vom Vortag oder aus Vorwoche als leere Vorlage starten, Pausentag erfassen | Ab 1.1 automatischer Vorschlag, Serien und Ausnahmen nach Abschnitt 09 |
| Daten | Speichern, Neuladen, Nutzertrennung, sichtbar bestätigter Import alter Daten, JSON-Sicherung, sichere Fehlerzustände | Offline-Warteschlange und gleichzeitiges Bearbeiten mit automatischer Zusammenführung |

**Durchgängige Abnahme** · Morgens ein Glas buchen und eine Einnahme bestätigen. Mittags Protein ergänzen. Im Gym Brusttraining mit Butterfly erfassen. Eine optionale Physio-Einheit separat notieren. Abends drei eigene Pflegeschritte abhaken. Am zweiten Gerät müssen nach erneutem Laden alle gespeicherten Angaben stimmen. Am Folgetag beginnt eine leere Tagesliste, Bestand und Vorlagen bleiben. Ohne erreichbares Backend denselben Ablauf lokal testen, den zweiten Gerätetest als offen markieren.

**Reihenfolge bei Zeitdruck** · Erst einen serverseitig gespeicherten Wassereintrag auf zwei Geräten beweisen. Dann die übrigen Bereiche in derselben Oberfläche verbinden. Bei knapper Zeit Dekoration und Komfort verschieben. Offene Pflichtfunktionen im Testbericht benennen und die Fassung als Vorschau kennzeichnen. Keine erfundenen Erledigungen oder freigeschalteten Platzhalter.

## 03 / Navigation und Verhalten

**Erster Start** · „Wie darf Pip dich nennen?“ ist optional. Wasserziel in Litern und Protein in Gramm optional eintragen, Bereiche aktivieren, eigene Listen anlegen. „Später“ führt direkt zu Heute. Wasser und Protein sind anfangs aktiv. Sport und Physio werden nach Abschnitt 09 gewählt. Leere Listen zählen erst nach dem ersten geplanten Element. Keine vorgegebenen Trinkmengen, Präparate oder Dosierungen. Ein bestehendes Profil überspringt das Onboarding.

**Heute** · Oben Name, Serie und Profil. Auf der Levelkarte stehen Questzahl und XP bis zum nächsten Level. Darunter Wasser und Protein, dann Supplements, Bewegung und Abendroutine. Die ganze Karte öffnet die Details. Das Plus ist ein eigener Button mit eigener Beschriftung. Die Navigation bleibt erreichbar, auch wenn Inhalte wachsen. Gestern und frühere Tage über Woche öffnen. Ein farbiger Datumsbalken warnt beim Nachtragen. „Zurück zu heute“ beendet diesen Modus.

| Bereich | Schnellaktion und Detailansicht | Wann zählt die Quest? |
|---|---|---|
| Wasser | Plus öffnet 250 ml, 500 ml, eigene Menge. Tagesliste mit Uhrzeit, optionaler Notiz, Bearbeiten und Löschen. Anzeige in L, Speicherung in ml. | Erster gültiger Eintrag |
| Protein | 20 g, 30 g oder eigene Grammzahl. Mahlzeit optional. Ziel und verbleibende Menge getrennt darstellen. | Erster gültiger Eintrag |
| Supplements | Produktregal mit Packungsangaben, Mengen, Einnahmeplan und Vorratswarnungen (Abschnitt 08). Keine automatische Einnahmebestätigung. | Alle Termine dokumentiert, auch bewusst ausgelassene |
| Bewegung | Persönliche Sportarten, eigene Übungen, optionale Physio oder bewusster Ruhetag. Einheiten mit Minuten, Titel und Notiz. Mehrere Einheiten möglich. | Erste Einheit oder Ruhetag |
| Abend | Eigene Routinen mit sortierbaren Schritten, Produkten und geführtem Ablauf (Abschnitt 08). | Alle Pflichtschritte erledigt |

**Physio** · Eigener direkter Einstieg in der Bewegungskarte. „Physio → 15 Min. → Speichern“ genügt. Optional Übungsname, Sätze und Wiederholungen, Schienbein links und rechts vor und nach der Einheit auf einer Skala von 0 bis 10. Leer bedeutet unbekannt, 0 bedeutet keine Beschwerden. Wochenansicht zeigt die erfassten Werte mit Datum. Keine automatische Trainingsfreigabe, Phasenwechsel oder Bewertung von Schmerzen. Ein Wechsel zwischen Ruhetag und Einheit verlangt eine Bestätigung, die niemals still vorhandene Einheiten löscht.

**Woche** · Montag bis Sonntag, je Tag Questzahl und offene Bereiche. Antippen öffnet Tagesdetails. Zeige Wasser und Protein pro dokumentiertem Tag, Summe der Minuten nach Kategorie, Anzahl der Ruhe- und Physiotage und erledigte von geplanten Listenelementen. Fehlende Messung als Strich. Keine Daten als null konsumierte Menge interpretieren. Die laufende Woche enthält keine zukünftigen Tage in der Auswertung.

**Level** · Fortschrittsbalken, nächste Belohnung, letzte XP mit Datum und Ursache. Erste Abzeichen für sieben aktive Tage in Folge, zehn verschiedene Physiotage und sieben abgeschlossene Abendroutinen. Pip erhält zunächst eine neue Stirnbandfarbe je fünf Level. Keine Rangliste, keine bezahlten Vorteile.

**Profil und Plan** · Name, Ziele, aktive Bereiche, Listen, Zeitplan, Bewegung reduzieren, Datenexport, Import und lokales Löschen mit Bestätigung. Neue Ziele und Planänderungen gelten ab heute. Alte Tage behalten ihren damaligen Plan. Die gespeicherten Listen bleiben bei Pausen erhalten.

## 04 / Spielregeln mit eindeutigen Ergebnissen

- Fünf Bereiche, maximal einmal 50 XP pro Bereich und lokalem Kalendertag. Maximal 250 XP. Keine zusätzlichen Punkte für Mengen, Schmerzwerte, Dauer oder weitere Einnahmen. Mengenfortschritt und Check-in getrennt benennen.
- Nur aktive, geplante Bereiche zählen. Bei null Aufgaben erscheint „Heute frei“. Ein aktiver Tag hat mindestens eine abgeschlossene Quest. Eine Serie zählt aufeinanderfolgende aktive Tage bis heute oder bis gestern, solange heute noch offen ist. Komplett pausierte Tage überspringen, ohne sie mitzuzählen. Ein verpasster geplanter Tag beendet die Serie, bisherige XP bleiben.
- XP aus den gültigen Tagesdaten ableiten. Wird die letzte qualifizierende Buchung gelöscht, fällt deren Bonus weg. Erneutes Anlegen stellt ihn einmal wieder her. Nachträge aktualisieren den betroffenen Tag, Serie und Abzeichen ohne heutige Feier. Änderungen an Zielen verändern keine XP. Heute abgeschlossene Bereiche beim Pausieren bis Tagesende im Plan belassen.
- Level = 1 + ganzzahliger Anteil von Gesamt-XP / 500. Balken = Rest der Division durch 500. Beispiel für den Build mit 3.850 XP auf Level 8 und 350/500. Wasser führt zu 3.900 XP und 400/500. Die Figma-Beispielzahlen 370 und 420 werden dadurch ersetzt.
- Im ersten Release ist eine Quest nach einem Eintrag erfüllt, auch wenn das persönliche Mengenziel noch offen ist. „Eingetragen“ und „Ziel erreicht“ sind verschiedene Meldungen. Bei Überschreitung bleibt der reale Wert sichtbar, der Balken endet bei 100 Prozent. Ohne Ziel steht nur die Summe.

## 05 / Design und Motion

Figma ist die visuelle Referenz. Start 1:36, Wasser 1:37, Belohnung 1:38, aktualisierter Tag 1:39, Pip-Original 1:2. Originalvektor einmal exportieren, lokal speichern. Keine externen temporären Asset-URLs. Bei fehlendem Zugriff das Layout mit klar markiertem Platzhalter fertigstellen und Asset als offen melden.

| Element | Vorgabe |
|---|---|
| Basis | Hintergrund #17171D, Karten #2A2A33, Text #FAFAF6, sekundär #B4B4C2 |
| Akzente | Level #D1FC65, Wasser #84DAFF, Protein #C6ADFF, Bewegung #FFAD82. Dunkler Text auf Akzentflächen. |
| Typografie | Inter Medium, Bold, Black mit System-Fallback. Zahlen 32 px, Überschriften 22–32 px, Text 15–17 px. |
| Raster | Referenz 390 × 844, 18 px Außenrand, 10–14 px Abstand, 20–26 px Radius. Mindestens 44 × 44 px Touchfläche. Safe Areas berücksichtigen. |
| Interaktion | Druck 90 ms auf 96 Prozent, Balken 380 ms Ease-out, Pip springt einmal 12 px hoch. Feier maximal 1,6 s, per Tipp schließbar. |
| Barrierefreiheit | Kein automatisches Endloswippen. Bei reduzierter Bewegung statische Inline-Meldung. Fokus zurück zum Auslöser, Screenreader-Status, sichtbare Labels neben Farben. |

Buchung zuerst speichern. Bei Erfolg sofort Werte zeigen. Erste Quest des Bereichs löst die Feier aus, Wiederholungen nur eine dezente Bestätigung. „Rückgängig“ nach Ende der Feier acht Sekunden anbieten. Dauerhafte Korrektur über Verlauf. Bei Speicherfehler Formulardaten behalten, keine XP anzeigen, erneutes Speichern ermöglichen. Bei einer verspäteten Aktion nie einen neueren Eintrag zurückrollen.

**Pips Ton** · „Eingetragen. +50 XP“, „Heute Pause? Zählt auch.“, „Morgen geht’s weiter.“ Keine Vorwürfe, keine angstbasierten Meldungen. Erinnerungen später nur nach Zustimmung, pro Bereich deaktivierbar und ohne sensible Details auf dem Sperrbildschirm.

## 06 / Architektur und Migration

### Supabase für den privaten Pilotbetrieb

Frontend als ES-Module, Supabase Auth mit E-Mail und Passwort, Postgres mit Row Level Security (RLS). Der private Site-Zugang und das Supabase-Konto sind zwei getrennte Anmeldungen. Ein vorab eingerichtetes bestätigtes Pilotkonto genügt für den Alltag, ein zweites Testkonto dient der Trennungsprüfung. Öffentliche Neuanmeldung deaktivieren. Für den Pilotbetrieb keine Abhängigkeit von per Mail verschickten Login-Links. Projektregion in der EU bevorzugen. Kein Einsatz echter Gesundheitsdaten vor der Trennungsprüfung.

**Datenmodell für 1.0** · Eine Zeile je Konto in public.pulse_state. Der gesamte kleine persönliche Zustand liegt als versioniertes JSONB-Dokument vor. So werden Einnahme, Vorrat und Tagesstatus mit einem Schreibvorgang gespeichert. Dieser Kompromiss vereinfacht den privaten Start. Mit wachsenden Datenmengen steigen Übertragungsgröße und Konfliktrisiko. Vor breiter Nutzung Produkte, Buchungen, Trainingseinheiten und Planversionen als getrennte Tabellen evaluieren.

| Spalte | Typ und Regel |
|---|---|
| user_id | uuid, Primärschlüssel mit Verweis auf auth.users(id), bei Kontolöschung kaskadieren |
| revision | bigint, beginnt bei 1, steigt bei jedem bestätigten Update um eins |
| schema_version | integer, Start 1 für das neue Cloudformat, unabhängig vom lokalen Schlüssel pulse2 |
| payload | jsonb, Objekt mit profile, plan, products, movement, days, inventoryEvents und zuletzt verarbeiteten Befehls-IDs |
| updated_at | timestamptz, Datenbankzeit beim Anlegen und Aktualisieren |

**Zugriff** · RLS vor erstem Clientzugriff aktivieren. Keine Rechte für anon oder PUBLIC. Nur authenticated erhält SELECT, INSERT, UPDATE und DELETE auf diese Tabelle. Je Operation eigene Policy mit auth.uid() = user_id. SELECT und DELETE mit USING, INSERT mit WITH CHECK, UPDATE mit beidem. Keine frei ausführbaren Hilfsfunktionen mit erhöhten Rechten. Vor Freigabe mit zwei echten Test-Sitzungen und einem abgemeldeten Client prüfen. Nur Projekt-URL und Publishable Key ins Frontend. Keine geheimen Schlüssel, Datenbankpasswörter oder Zugriffstoken in Git, Chat oder Logs.

**Schreibweg** · Anmeldung abwarten, eigene Zeile laden. Nur bei erfolgreichem Lesen ohne Treffer leeres Profil per INSERT anlegen. Bei konkurrierendem INSERT neu lesen. Jeder Befehl erzeugt aus dem letzten bestätigten Stand einen validierten Folgezustand. UPDATE nur für eigene ID und erwartete Revision mit Rückgabe der geänderten Zeile. Keine blinden Upserts. Bei null Treffern neu laden, Befehls-ID prüfen und bei echter Kollision erneute Prüfung durch den Nutzer verlangen. Nach Timeout erst nachlesen, dann gegebenenfalls dieselbe ID erneut senden. Niemals eine Einnahme doppelt abziehen.

**Betrieb** · Status „Lädt“, „Wird gespeichert“, „Gespeichert“, „Offline – noch nicht gespeichert“ oder „Konflikt“. Beim Öffnen und bei Rückkehr zum Tab neu laden. Keine Echtzeitgarantie. Erst nach Bestätigung XP und Erfolg zeigen. Ohne Netz im Cloudmodus keine stillen lokalen Ersatzbuchungen. Offene Eingabe im Arbeitsspeicher erhalten und vor Verlassen warnen. Abmeldung leert Ansicht, Entwürfe und kontobezogene Caches. Keine Cloud-Gesundheitsdaten im gemeinsamen lokalen Schlüssel. Freitext als Text rendern. Keine Analyse-SDKs.

**Projektvorbereitung** · Codex liefert SQL-Migration, Policy-Tests, Beispielkonfiguration ohne Geheimnisse und eine Anleitung für ein separates Testprojekt. Supabase-Client fest versioniert lokal bündeln. Die Cloud-Konfiguration darf fehlen, wenn der lokale Testmodus ausdrücklich gewählt wurde. Keine Produktionsmigration ohne separaten Auftrag.

**Referenzen** · [RLS](https://supabase.com/docs/guides/database/postgres/row-level-security) · [API-Schlüssel](https://supabase.com/docs/guides/getting-started/api-keys) · [Passwort-Login](https://supabase.com/docs/guides/auth/passwords) · [Mailversand](https://supabase.com/docs/guides/auth/auth-smtp)

### Bestehende Browserdaten

Die folgenden Schritte beschreiben den lokalen Adapter und die Importvorbereitung. Im Cloudmodus nach Anmeldung zunächst Datenumfang und Zielkonto anzeigen. Nur nach ausdrücklicher Bestätigung übertragen. Vorhandene Cloud-Daten nie automatisch überschreiben. Bei abweichendem Ursprung Export am alten Ursprung und Import über Datei anbieten. Ein Cloud-Reset löscht nur die eigene Zeile nach Bestätigung. Lokale Altbestände separat behandeln.

1. Beim ersten lokalen Start des neuen Datenformats zuerst den Schlüssel pulse2 prüfen. Ohne V2 den vorhandenen Schlüssel pulse1 nur lesen. Die alte App speichert goals als Zahlenpaar, lists als zwei Stringlisten und days unter nicht aufgefüllten Datumswerten wie 2026-2-3. Pro Tag liegen log mit i, n, t, time und done mit zwei Namenslisten vor.
2. Datumswerte lokal auf YYYY-MM-DD normieren. i=0 bedeutet ml, 1 Gramm, 2 Minuten. Bei Bewegung nur die bekannten Präfixe Training, Sport und Physio aufteilen, sonst Originaltext als Notiz behalten. Alte Nullziele werden leer. Checklisten mit beständigen IDs versehen, verwaiste Haken als historische Elemente erhalten.
3. Alte Pläne sind nicht vollständig rekonstruierbar. Vergangene Tage als importiert markieren, unbekannte Planwerte offen lassen. Vor dem Umstieg keine rückwirkenden XP oder Serien vergeben. Am Umstiegstag gültige heutige Daten einmal berücksichtigen. Leere Tage, die durch bloßes Öffnen entstanden sind, bleiben ohne Aktivität.
4. Vor dem Schreiben prüfen, danach V2 erneut lesen und Summen, Haken und Eintragsanzahl vergleichen. V1 unverändert behalten. Bei Fehler Originalexport anbieten, kein leeres Profil darüber speichern. Teste wiederholten Start, Speicherlimit und beschädigtes JSON.
5. Export als versioniertes JSON mit sichtbarem Datenschutzhinweis. Import prüft Schema, IDs, Feldtypen, Datum, Grenzen und Referenzen. Vorschau mit Anzahl der Tage und Einträge, Sicherung vor bestätigtem Ersetzen. Kein stilles Zusammenführen. Bei „Alle Daten löschen“ beide Versionen und lokale Sicherungen entfernen, damit V1 nicht wieder auftaucht.

**Datum und Konflikte** · Lokales Datum plus Zeit und ursprüngliche Zeitzone sichern. Gespeicherte Tage auf Reisen nicht verschieben. Bei Mitternacht und Rückkehr in die App Datum neu prüfen. Offenes Formular mit altem Datum sichtbar bestätigen lassen. Schreibvorgänge serialisieren, bei veralteter Revision neu laden und Konflikt melden. Keine doppelten Buchungen bei identischer Befehls-ID.

## 07 / Parallel entwickeln und abnehmen

| Arbeitsschritt | Claude | Codex |
|---|---|---|
| Gemeinsamer Start | Layout aus Figma und Testadapter | Bestehende App sichern, Vertrag laden, Testprojekt vorbereiten |
| Erster Integrationspunkt | Login, Heute, Wasser, Speichermeldungen | Auth, RLS, Adapter und bestätigtes Schreiben |
| Vollständiger Tag | Formulare, Sport, Physio, Liste und Verlauf | Bestände, Vorlagen, XP, Migration und Konflikte |
| Abnahme | Kleine Displays, Tastatur, reduzierte Bewegung | Integration, Tests mit zwei Konten, Export und Rückweg |

Gleicher Basiscommit, getrennte Arbeitskopien. START.md enthält die konkreten Prompts. Der Datenvertrag liegt in contract/README.md. Die Freigabekriterien in Abnahme.md gelten vor früheren Phasennamen. Für fehlende Dienste lokal weiterentwickeln. Keine Änderungen an der Live-Site durch diese Spezifikation.

**Später** · Native iPhone-App, Apple Watch, HealthKit und Erinnerungen erst nach Alltagstest. Uhr und Telefon teilen eindeutige Buchungs-IDs. Keine doppelte Gutschrift durch Synchronisierung.

## 08 / Eigene Routinen und Produktregal · Zielbild und Ausbau

[Abendablauf in Figma](https://www.figma.com/design/gNbu3TZK2PqN4oE4mATO20?node-id=6-2) · [Supplements](https://www.figma.com/design/gNbu3TZK2PqN4oE4mATO20?node-id=6-8). Die neun ergänzenden Frames zeigen einen separaten Beispielablauf. In der App öffnen die bisherigen Karten direkt diese Funktionen. Plan und Produktbestand im Beispiel sind frei erfunden.

### Eine Routine zusammenstellen

Heute → Abendroutine → „+ Routine erstellen“. Leer beginnen, vorhandene Routine kopieren oder „Glow-up“ als editierbare Vorlage wählen. Name, Uhrzeit und Wochentage festlegen. Schritte per Ziehen oder Pfeiltasten sortieren, duplizieren, ändern und löschen. Für jeden Schritt Titel, optionales Produkt aus dem Regal oder direkt neu anlegen, eigene Notiz, optionalen Timer und Pflichtstatus speichern. Mehrere Routinen parallel erlauben, etwa kurzer Alltag und längere Sonntagsroutine. Vorschau vor Aktivierung. Eine aktive Routine braucht mindestens einen Pflichtschritt.

| Beispiel „Mein Abend“ | Produkt | Verhalten |
|---|---|---|
| 01 Gesicht reinigen | Balis · Gesichtsreiniger | Eigene Notiz zum Produkt anzeigen |
| 02 Feuchtigkeitspflege auftragen | Eigene Feuchtigkeitscreme | Produkt später austauschbar |
| 03 Zähne putzen | Optional Zahnpasta | Schritt auch ohne Produkt möglich |

„Starten“ zeigt pro Bildschirm einen Schritt mit Position, Produkt, Notiz, Timer und „Erledigt“. Jeder Schritt wird sofort gespeichert. Nach Unterbrechung „Weiter bei Schritt 2“. Schritte lassen sich zurücknehmen oder überspringen. Übersprungene Pflichtschritte bleiben offen und sind im Abschluss sichtbar. Optionales blockiert den Abschluss nicht. Die Listenansicht bleibt als schnelle Alternative verfügbar. Bei mehreren Routinen zählen alle heute geplanten Pflichtschritte zusammen für einmal 50 XP. Pflegeprodukte haben keine automatische Verbrauchsschätzung. Namen und Produktwechsel ändern keine alten Protokolle.

### Supplements verwalten

„Mein Regal“ zeigt getrennt Pflege und Supplements. Produkt anlegen mit Name, Marke, Form, Packungsinhalt, aktuellem Bestand und Einheit. Beispiel Kreatin als Pulver in g, Biotin als Kapseln in Stück. Die Wirkstoffangabe pro Portion etwa in µg steht separat. Keine Umrechnung von Wirkstoffgewicht in Kapselzahl. Produkt ohne Bestandsführung erlauben.

Drei unabhängige Angaben anzeigen und getrennt speichern.

1. **Verzehrempfehlung laut Hersteller** als wortgetreuer, selbst eingetragener Etiketttext mit optionaler Quellenangabe. Fehlender Text bleibt „Nicht hinterlegt“. Pulse erfindet keine Empfehlung.
2. **Mein Plan** mit selbst gewählter Menge pro Termin in Bestandseinheit, Uhrzeit und Wochentagen. Mehrere Termine pro Produkt sind möglich. Planänderung wirkt nur auf noch offene Termine.
3. **Mein Protokoll** mit tatsächlich bestätigter Menge, Einheit, Uhrzeit oder „Heute ausgelassen“. Vor Bestätigung ist die Menge editierbar. Ein verstrichener Termin bucht nichts. Auslassen schließt nur den Termin, verbraucht nichts und zählt als dokumentiert. Keine Zusatzpunkte für höhere Mengen.

### Wann nachkaufen?

Bestand = Anfangsmenge + Nachfüllungen + signierte Korrekturen − bestätigte Entnahmen seit Inventur. Korrektur, Löschen oder Rücknahme einer Entnahme berücksichtigt die Differenz genau einmal. Nachträge vor Bestandsbeginn sind rein historisch. Bei unbekanntem Bestand keine Prognose. Bei zu wenig Vorrat Buchung anhalten und Bestandskorrektur oder ausdrücklich „Bestand unbekannt“ anbieten. Nie still auf null kürzen.

Warnung pro Produkt bei Bestand kleiner oder gleich der Mengenschwelle oder wenn der erste nicht vollständig gedeckte Termin höchstens sieben Kalendertage entfernt ist. Beide Warnungen sind einzeln einstellbar. Termine chronologisch ab heute einschließlich noch offener Termine simulieren. Pausen und bereits bearbeitete Termine überspringen. Ohne Plan nur Mengenschwelle prüfen. Bei null „Leer“ statt „Bald leer“. Nur eine sichtbare Warnkarte pro Produkt, nach Auffüllen neu rechnen. Lokale Anzeige im Regal und auf Heute, Push erst später.

**Rechenbeispiel, keine Einnahmeempfehlung** · 4 Kapseln im Regal bei Warnschwelle 5 ergeben „Bald leer“. „Packung hinzufügen“ zeigt 4 + 30 = 34, erst Bestätigung verändert den Bestand. „Bestand zählen“ setzt den tatsächlich gezählten Wert per Korrektur. Ein Nachkauf ist keine Einnahme.

## 09 / Sport und Physio · vom ersten Eintrag zum Wochenplan

**Zielbild ab 1.1** · Zuerst darf man einfach trainieren und mitschreiben. Eine Einheit kann als Vorlage wiederverwendet werden. Nach sieben Kalendertagen bietet Pulse an, aus dem tatsächlichen Ablauf eine wiederkehrende Woche zu machen. Der Nutzer bestimmt, was davon bleibt. Alle Module funktionieren auch ohne festen Plan.

### Einstieg und Personalisierung

1. „Was machst du gern?“ Mehrfachwahl mit Fitnessstudio, Fußball, Laufen, Radfahren, Schwimmen, Training zu Hause und eigener Sportart. „Kein Sport“ leert die Auswahl. Keine Pflichtangabe zu Fitnessniveau oder Gewicht.
2. „Möchtest du Physio eintragen?“ Unabhängige Wahl, standardmäßig aus. Bei Ja optional eigene Bereiche anlegen, etwa Schienbein oder Schulter. Keine Diagnoseabfrage. Für neue Profile keine vorausgefüllten Übungen.
3. „Wie möchtest du starten?“ Frei eintragen und Woche kennenlernen (Standard), Wochenplan direkt erstellen oder dauerhaft nur Tagebuch. Bei nur Physio gelten dieselben Optionen. Im Profil später wechselbar.

| Sport | Physio | Sichtbar auf Heute |
|---|---|---|
| Ja | Nein | Gewählte Sportarten und Vorlagen |
| Ja | Ja | Getrennte Einstiege für Sport und Physio, ein gemeinsamer Bewegungspunktestand |
| Nein | Ja | Physio mit eigenen Übungen und Wochenplan |
| Nein | Nein | Keine Bewegungskarte, keine Bewegungspflicht, entsprechend kleinerer Questnenner |

Deaktivieren blendet künftige Termine, Felder, Erinnerungen und Abzeichen des Moduls aus. Historie und heutige verdiente Punkte bleiben erhalten. Reaktivieren zeigt gespeicherte Vorlagen, alte Serien erst nach Bestätigung fortsetzen. Bestehende Nutzer bekommen beim ersten Start der Erweiterung einen kurzen Auswahldialog. Vorhandene Einträge bleiben zugänglich, kein zweites Onboarding für Wasser oder Supplements.

### Der Weg zum ersten Brusttraining

**Heute → Was steht heute an? → Fitnessstudio → Brusttraining → Übung hinzufügen → Butterfly.** Heute fällige Vorlagen stehen ganz oben. Darunter erscheinen zuletzt benutzte Einheiten, „Neue Einheit“, „Nur Dauer erfassen“ und „Heute Pause“. Auch spontane Einheiten sind möglich.

- **Einheit** hat Titel, Datum, Sportart, optionale Uhrzeit, Trainingsort, Dauer und Notiz. Entwurf beim ersten Wert lokal sichern. Nach Neustart „Training fortsetzen“. Bei Abschluss tatsächliche Dauer bestätigen. Abbruch speichert auf Wunsch den Entwurf, vergibt keine XP.
- **Übungsbibliothek** lässt nach Name, Muskelgruppe, Gerät und Favoriten filtern. Eigene Übungen anlegen, duplizieren, umbenennen oder archivieren. Bei gleichem Namen und Gerät bestehende Übung anbieten. Ein Name allein ist kein eindeutiger Schlüssel.
- **Messprofil** je Übung wählen. Gewicht und Wiederholungen, nur Wiederholungen, Haltezeit, Dauer oder Distanz und Zeit. Leer ist nicht null. Beispiel Butterfly an Maschine 04 mit Gewicht in kg und Wiederholungen. Andere Geräte getrennt vergleichen.
- **Live-Ansicht** zeigt je Satz Nummer, letztes Ergebnis, heutige Eingabefelder und Haken. „Satz hinzufügen“, „Letzten Wert übernehmen“, „Satz löschen“, optionaler Pausentimer. Warm-up separat markieren. Nächste Übung per Tipp. Reihenfolge verschiebbar. Ausgelassene Sätze zählen nicht als ausgeführt.
- **Abschluss** zeigt Übungen, absolvierte Arbeitssätze und Dauer. „Als Vorlage sichern“ kopiert Reihenfolge und Messprofile. Sollwerte sind optional und müssen ausdrücklich gewählt werden. Tatsächliche Werte bleiben im Verlauf. Änderungen an einer bestehenden Vorlage nur nach „Für nächste Einheiten übernehmen“.
- **Nächster Montag** zeigt „Brusttraining starten“. Butterfly steht bereits bereit. Vorherige Gewichte stehen dezent daneben. Heutige Werte und Haken sind leer. Kein automatisches Erhöhen.

| Art | Beispiel für eine Einheit | Passende Felder |
|---|---|---|
| Fitnessstudio | Brusttraining mit Butterfly und Bankdrücken | Gerät, Sätze, kg, Wiederholungen |
| Fußball | Mannschaftstraining oder Spiel | Dauer, optionale Position und Notiz, Spiel standardmäßig einmalig |
| Laufen / Rad | Eigene Runde | Dauer, optionale Distanz, berechnete Zeit pro km nur bei Distanz größer null |
| Eigene Sportart | Frei benannte Aktivität | Dauer genügt, optionale Übungsblöcke |
| Physio | Schienbein-Routine | Eigene Vorgaben, Seite, Haltezeit, Wiederholungen und Beschwerden |

### Die erste Woche und der Vorschlag

Start mit dem ersten abgeschlossenen Eintrag oder bewussten Ruhetag im Lernmodus. Das Fenster läuft vom lokalen Startdatum bis einschließlich Start + 6 Kalendertage. Kein Zwang zu sieben Trainings. Start am Mittwoch bedeutet Abschluss am Dienstag. Ab Mittwoch erscheint einmalig „Deine Woche wiederholen?“. Die normale Kalenderansicht bleibt Montag bis Sonntag. Wer nicht warten möchte, kann früher manuell planen.

| Beispiel einer protokollierten Woche | Vorschlag |
|---|---|
| Mo · Brusttraining mit Butterfly | Montag als Vorlage wiederholen |
| Di · Fußballtraining | Dienstag wiederholen |
| Mi · Physio | Separat zur Prüfung, zunächst abgewählt |
| Do · Rückentraining | Donnerstag wiederholen |
| Fr · kein Eintrag | Offen lassen |
| Sa · einmaliges Spiel | Im Rückblick zeigen, nicht vorwählen |
| So · ausdrücklich Pause | Ruhetag übernehmen |

**Vorschau** zeigt Herkunft, Wochentag, Vorlage, optional Uhrzeit und Schalter „Wöchentlich“. Alle Einträge lassen sich abwählen, bearbeiten, verschieben oder ergänzen. Mehrere Einheiten pro Tag bleiben getrennt. Gleich benannte Vorlagen niemals still zusammenführen. Identische Überschneidungen markieren und Auswahl verlangen. Fehlen verwertbare Einträge, weiter protokollieren oder leeren Plan erstellen. Bei „Später“ Entwurf aufbewahren. „Nur Tagebuch“ beendet Vorschläge. Eine leere Auswahl erstellt keinen aktiven Plan.

**Aktivierung** erst per „Ab [Datum] wiederholen“, standardmäßig nächster Montag ab dem Prüftag einschließlich heute. Früherer Start ab heute wählbar. Kein Rückdatieren oder automatisches Erledigen. Beim direkten Start mit bereits dokumentierter Einheit Zuordnung anbieten, nie duplizieren. Ein vorhandener Plan wird nur nach Vergleich und Bestätigung ersetzt. Kein heimliches Umlernen bei verpassten Tagen.

### Alltag nach der Aktivierung

- Montag auf Dienstag ziehen → „Nur diese Woche“ erzeugt eine Ausnahme mit Bezug zum ursprünglichen Montag. „Ab jetzt jede Woche“ ändert die Serie ab gewähltem Datum. Abgeschlossene Tage werden niemals umgeschrieben.
- Bei Kollision freie Uhrzeit wählen oder beide Einheiten bewusst behalten. Ein Ruhetag und eine aktive Einheit werden nicht still kombiniert. Vergangene offene Termine als verpasst anzeigen. Kein automatisches Nachholen, keine XP-Strafe.
- Woche zeigt geplant, läuft, erledigt, verschoben, ausgelassen und frei. Erfüllungsquote = erledigte fällige Einheiten / fällige geplante Einheiten bis heute. Verschobene nur am neuen Tag, ausgelassene im Nenner, ungeplante Extras, Pausen und zukünftige Termine nicht zählen. Ohne Nenner „—“.
- Vergleich je Übung mit letzter abgeschlossener Einheit derselben Übung, Messart und Gerätekonfiguration. Bei mehreren Sätzen gleiche Satzposition vergleichen. Keine Rangliste. Sport und Physio am selben Tag bleiben zwei Protokolle mit insgesamt höchstens 50 Bewegungs-XP. Ohne Plan zählt Bewegung an aktiven Tagen wie bisher. Im Planmodus sind freie Tage neutral, eine spontane Einheit kann den Bereich einmal aktivieren.

### Physio als eigenständige Option

Eigene Routine mit Übungsnamen, optionaler Seite, Reihenfolge, Wiederholungen, Haltezeit, Pausen und persönlichen Hinweisen erstellen. Optional vor und nach der Einheit links und rechts getrennt 0–10 dokumentieren. Unbekannte Werte leer lassen. Ein Abbruch wird mit optionaler Notiz als abgebrochen gespeichert, ohne die restlichen Übungen abzuhaken. Keine automatische Progression oder Freigabe. Ein bestätigter Physio-Plan kopiert nur die vom Nutzer gewählten Vorgaben. Schmerzwerte, Ist-Sätze und Erledigungsstatus werden nie übertragen. Änderungen an wiederkehrenden Physio-Vorgaben separat bestätigen.

### Lieferumfang

Für Release 1.0 gilt die Tabelle in Abschnitt 02. Pulse-Sport.html ist eine lokale Interaktionsskizze mit einer verkürzten, künstlich aufgefüllten Woche. Sie prüft keine sieben echten Tage und speichert nicht dauerhaft. Maßgeblich für die Umsetzung sind Abschnitt 09 und der Vertrag 1.2.
