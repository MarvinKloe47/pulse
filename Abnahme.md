# Freigabe Pulse 1.0

Alle P-Prüfungen sind verpflichtend für die private Cloud-Version. Der nachfolgende A-Katalog ist ein längerfristiger Regressionstestbestand. Nur Prüfungen für gelieferte Funktionen anwenden. Die Formulierung A01 gilt für die lokale bzw. bereits angemeldete Nutzung. Eine lokale Vorschau ersetzt die Cloud-Abnahme nicht.

| ID | Nachweis |
|---|---|
| P01 | Login mit bestätigtem Testkonto, leeres Profil ohne Demodaten, alle vier Kombinationen von Sport und Physio. |
| P02 | Konto A speichert Wasser. Konto B kann auch bei expliziter fremder ID weder lesen, anlegen, ändern noch löschen. Abgemeldet ist kein Datenzugriff möglich. Eigene Daten bleiben unverändert. |
| P03 | Mit demselben Konto auf einem zweiten Gerät nachladen. Mengen und Verlauf stimmen. Logout und Nutzerwechsel zeigen keine alten Inhalte. |
| P04 | Wasser und Protein, eigene Mengen, Undo, Tageswechsel, Neuladen und wiederholte Befehls-ID. XP maximal einmal pro Bereich. |
| P05 | Supplement mit Etiketttext, Termin und Mengenschwelle. Bestätigen, Rücknahme, Auslassen, Nachfüllen und anschließender Reload ergeben korrekten Bestand. |
| P06 | Routine mit drei Schritten und Pflegeprodukt speichern. Nach dem ersten Schritt neu laden und korrekt fortsetzen. |
| P07 | Brusttraining mit Butterfly protokollieren, nächste Einheit aus Vorlage starten. Die vorherigen Werte bleiben im Verlauf, neue Haken sind leer. |
| P08 | Nur Physio, eigene Übungen und Schmerzangaben 0 gegenüber leer prüfen. Danach ausblenden und Historie erhalten. |
| P09 | Zwei Tabs ändern dieselbe Revision. Kein stilles Überschreiben. Bei Netzwerkabbruch keine falsche Erfolgsmeldung und keine doppelte Einnahme nach Wiederholung. |
| P10 | Alte Testdaten exportieren und bestätigt importieren, falsche Datei ablehnen, keine Geheimnisse oder fremden Daten im Export. |
| P11 | Vollständigen Beispieltag auf dem Handy inklusive Abendroutine und Wochenrückblick durchspielen. Keine blockierte Navigation, auch mit reduzierter Bewegung. |
| P12 | Keine privilegierten Schlüssel im ausgelieferten Build. Testprotokoll mit Gerät, Commit, Ist-Ergebnis und offenen Punkten. |

# Gemeinsame Abnahme

Jeden Test mit frischem Ausgangszustand beginnen. snapshot.json ist ein UI-Beispiel mit 3750 historischen XP plus zwei heutigen Quests. Für Core-Tests historische Punkte über gültige Testtage erzeugen. Das Figma-Beispiel mit bereits 1,5 Litern eignet sich nur für einen Folgeeintrag. Der erste Bonus beginnt im Test bei 0 Litern.

| ID | Aktion | Erwartung |
|---|---|---|
| A01 | Leeres Gerät, Einrichtung überspringen | Kein erfundener Verlauf oder Zielwert, Level 1, 0 XP |
| A02 | Snapshot, 500 ml speichern, neu laden | 500 ml, 3/5, 3900 XP, 400/500. Genau eine Feier |
| A03 | A02 mit gleicher ID wiederholen, dann neuer ID | 500 ml, danach 1000 ml, XP unverändert |
| A04 | A02 rückgängig machen | 0 ml, 2/5, 3850 XP. Zweites Undo wirkungslos |
| A05 | 4950 XP, erste berechtigte Quest | Level 11, 0/500, keine doppelte Feier |
| A06 | Zweiten Supplement-Termin abhaken, wieder öffnen | +50, dann −50. Haken anderer Termine unverändert |
| A07 | Leeren Tag als Pause markieren, Physio hinzufügen | Konflikt, Pause bewusst entfernen, Einheit speichern. Nur einmal 50 XP |
| A08 | Physio links 0, rechts leer, anschließend rechts 11 | 0 und null bleiben unterscheidbar, 11 ablehnen |
| A09 | Liste umbenennen, Ziel ändern, gestern prüfen | Alte Namen, Haken, Ziele und XP erhalten |
| A10 | 23:59 Formular öffnen, 00:01 abschicken | Datum bestätigen, kein doppelter Tag. Auch bei Sommerzeitwechsel testen |
| A11 | pulse1.json zweimal starten | 03.02.2026 mit 500 ml, 25 g, 15 Min., drei Haken. Keine Duplikate oder rückwirkenden XP |
| A12 | Schreibfehler, kaputtes JSON, veralteter Tab | Fehler sichtbar, Originaldaten erhalten, kein falscher Erfolg |
| A13 | Export, Reset, Import, ungültigen Import versuchen | Gültige Daten identisch, defekter Import überschreibt nichts |
| A14 | 320, 390, 430 px, große Schrift, reduzierte Bewegung | Kein abgeschnittener Inhalt, alle Buttons erreichbar, statische Bestätigung |
| A15 | Pause zwischen aktiven Tagen, danach verpasster Tag | Pause neutral, verpasster Tag beendet Serie, XP bleiben |
| A16 | Nachtrag am Sonntag, nächste Woche öffnen | Richtige Woche und lokale Tagesgrenze, keine heutige Feier |
| A17 | Leer, negativ, Dezimalkomma beim Literziel, über Ziel | Ungültige Buchungen abweisen, 2,5 L als 2500 ml, Fortschritt maximal 100 %, reale Zahl sichtbar |

Protokoll je Test mit ID, Commit, Gerät, Ist-Wert, bestanden/offen und Beleg. Bei Datenverlust, falscher Zuordnung, doppelten XP oder unzugänglichen Kernaktionen keine Freigabe.

## M2 · Routinen und Produkte

| ID | Aktion | Erwartung |
|---|---|---|
| A18 | Glow-up kopieren, Balis zuordnen, sortieren, neu öffnen | Kopie unabhängig, Reihenfolge und Produkt erhalten |
| A19 | Schritt 1 erledigen, App schließen, weiter | Einstieg bei Schritt 2. Optionale Schritte blockieren keine XP |
| A20 | Zwei Routinen heute, eine Pflichtaufgabe noch offen | Erst letzter Pflichtschritt löst einmal 50 XP aus |
| A21 | Etikett ändern, Termin verstreichen lassen, auslassen | Plan unverändert, null Entnahme, Termin dokumentiert |
| A22 | Testbestand 10,5 g, Entnahme 1,5 g zweimal mit gleicher ID, ändern auf 1 g, widerrufen | 9 g, 9 g, 9,5 g, 10,5 g |
| A23 | 4 Kapseln, Schwelle 5, Packung mit 30 hinzufügen, kein Plan | Erst Warnung, danach 34 und keine Warnung |
| A24 | Mo 14.12.2026 vor Termin, Testplan Mo und Do je 1 Stück, 2 Stück vorhanden | Erster ungedeckter Termin Mo 21.12., Warnung bei 7 Tagen |
| A25 | 0,5 Kapseln, fehlender Bestand, Unterdeckung | Stückbruch ungültig, unbekannt ohne Prognose, Unterdeckung ohne stille Abbuchung |
| A26 | Altdaten importieren, Pflegeprodukt wechseln, Export erneut einlesen | Historische Namen und Haken erhalten, keine erfundenen Entnahmen |

## M2a und M2b · Sport und Physio

| ID | Aktion | Erwartung |
|---|---|---|
| A27 | Alle vier Kombinationen Sport und Physio beim Start wählen | Nur gewählte Module sichtbar, beide aus reduziert den Questnenner |
| A28 | Brusttraining, Butterfly erstellen, Satz speichern, neu laden | Entwurf enthält Übung und Werte, noch keine XP |
| A29 | Abschluss zweimal, Vorlage nächste Woche starten | Minuten und XP einmal. Letzte Werte sichtbar, heutige Eingaben leer |
| A30 | Mittwoch 16.12.2026 starten | Daten bis 22.12. inklusive. Angebot ab 23.12., Standardstart 28.12. |
| A31 | Leerer Freitag, Spiel Samstag, bewusste Pause Sonntag | Offen, Spiel abgewählt, Pause explizit vorgeschlagen |
| A32 | Nur Physio, Routine mit Schmerzangaben protokollieren | Keine Serienaktivierung ohne Freigabe, kein Übertrag der Beschwerden |
| A33 | Montag einmal auf Dienstag schieben | Kein Duplikat, Folgewoche bleibt Montag |
| A34 | Künftig mittwochs, alte Einheit abgeschlossen | Ab Stichtag Mittwoch, alte Vorlage und Historie unverändert |
| A35 | Sport und Physio am selben Tag, Physio später deaktivieren | Zwei Einträge, 50 XP, Historie bleibt, künftige Physio ausgeblendet |
| A36 | Vorschlag ablehnen oder leer bestätigen | Kein aktiver Plan, Tagebuch bleibt nutzbar |
| A37 | Gerät wechseln, halbfertige Sätze, abgebrochene Physio | Kein falscher Vergleich, keine automatische Erledigung |
| A38 | Zwei fällige Einheiten, eine erledigt, eine ausgelassen, dritte erst morgen | Quote 1/2, keine zukünftigen Ist-Werte |
| A39 | Quelltag vor Aktivierung ändern oder Plan doppelt aktivieren | Erneute Prüfung beziehungsweise idempotente Antwort, keine doppelte Serie |
| A40 | Plan exportieren und neu importieren, dann Woche über Sommerzeit prüfen | IDs, lokale Wochentage, Ausnahmen und Vorlagenversionen erhalten |
