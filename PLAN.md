# Ernährungs-Tracker – Projektplan

> **Für Claude Code:** Dieses Dokument ist der Bauplan. Arbeite die Schritte in Abschnitt 6 **der Reihe nach** ab, immer **nur einen Schritt pro Durchgang**. Nach jedem Schritt: kurz erklären, was gebaut wurde, wie ich es teste, und auf mein OK warten. Ich bin kein Programmierer – erkläre einfach und ohne Fachchinesisch. Hake erledigte Schritte in dieser Datei ab (`- [x]`).

---

## 1. Ziel

Ein simpler, persönlicher Ernährungs-Tracker fürs Handy, **ohne Werbung, ohne Fragebogen, ohne Popups**. Er trackt **Kalorien, Protein, Kohlenhydrate und Fett**.

Das wichtigste Feature ist der **Topf-Rechner**: Ich koche oft für meine Frau und mich zusammen. Statt auszurechnen, wie viel sie isst, gebe ich die rohen Zutaten ein, wiege den fertigen Topf und dann nur meinen Teller. Die App rechnet meinen Anteil aus.

### Grundprinzipien
- **Schnell:** Ein Eintrag soll in 3–4 Taps erledigt sein.
- **Ehrlich simpel:** Keine Gamification, keine Lob-Meldungen, keine Animationen, die im Weg sind.
- **Deutsch:** Gesamte Oberfläche auf Deutsch, Zahlen im deutschen Format (Komma als Dezimalzeichen).
- **Nur für mich:** Kein Login, kein Server, keine Synchronisation. Daten bleiben auf dem Handy.
- **Ich esse vegan** und oft dieselben Gerichte – die App ist darauf ausgelegt, Wiederholungen extrem schnell zu machen.

---

## 2. Technik-Entscheidungen

| Thema | Entscheidung | Warum |
|---|---|---|
| Art der App | **PWA** (Web-App, die man aufs Handy installieren kann) | Kein App-Store nötig, läuft auf jedem Handy |
| Sprache | Reines **HTML, CSS, JavaScript** – kein Framework, kein Build-Tool | Für einen Anfänger am leichtesten zu verstehen und zu ändern |
| Speicher | **localStorage** im Browser | Reicht für Jahre an Einträgen, kein Server nötig |
| Backup | Export/Import als **JSON-Datei** | Damit nichts verloren geht, wenn der Browser-Speicher gelöscht wird |
| Hosting | **GitHub Pages** (kostenlos, HTTPS) | HTTPS ist nötig, damit die PWA installierbar ist |
| Tests | **`node --test`** (in Node.js eingebaut) | Keine Zusatzpakete nötig |
| Schnittstelle zu Claude | **Markdown-Dateien** (Export & Import, siehe Abschnitt 9) | Ich kann sie in jeden Claude-Chat hochladen bzw. von Claude bekommen |

Dateistruktur (Vorschlag):
```
/index.html
/style.css
/js/app.js        – Oberfläche
/js/storage.js    – Speichern/Laden, Daten-Version & Migration
/js/logic.js      – reine Rechen- und Umwandlungsfunktionen (ohne Browser → automatisch testbar)
/js/seed.js       – Startdaten aus Abschnitt 7
/manifest.json    – PWA
/sw.js            – Service Worker (offline)
/icons/           – App-Icons
/tests/logic.test.js – automatische Tests
```

**Wichtig:** Alles, was rechnet oder Text umwandelt (Nährwerte, Topf-Rechner, Export, Import-Parser), gehört in `logic.js` und bekommt Tests. Die Oberfläche ruft diese Funktionen nur auf.

---

## 3. Datenmodell

Alle Nährwerte werden **pro 100 g** gespeichert (bei Flüssigkeiten: 100 ml ≈ 100 g).

```js
// Lebensmittel
food = {
  id: "haferflocken",
  name: "Haferflocken",
  kcal: 370, protein: 13.5, carbs: 58.7, fat: 7,   // pro 100 g
  unit: { name: "Riegel", grams: 55 } | null,       // optionale Portion
  note: "ca." | "Etikett" | "Open Food Facts",       // Herkunft der Werte
  barcode: "4006040000000" | null                    // optional, ab Schritt 12 (Scanner)
}

// Rezept = Zutatenliste mit Standardmengen
recipe = {
  id, name,
  portions: 1,                       // für wie viele Portionen das Rezept gedacht ist
  ingredients: [{ foodId, grams }]
}

// Gekochter Topf (entsteht im Topf-Rechner)
batch = {
  id, name: "Kichererbsen-Curry", date: "2026-11-25",
  totals: { kcal, protein, carbs, fat },   // Summe aller Zutaten
  cookedWeight: 2150,                       // Gewicht fertiges Essen OHNE Topf, in g
  per100: { kcal, protein, carbs, fat },    // = totals / cookedWeight * 100
  open: true                                // false = "Topf leer", verschwindet aus der Auswahl
}

// Topf (Leergewicht merken)
pot = { id, name: "Großer Topf", tare: 1240 }

// Tageseintrag – speichert eine KOPIE der Nährwerte,
// damit spätere Änderungen an Lebensmitteln alte Tage nicht verändern
entry = {
  id, time: "12:30",
  name: "Kichererbsen-Curry", grams: 420,
  kcal, protein, carbs, fat,
  source: { type: "food" | "batch" | "recipe", id }
}

// Speicher-Schlüssel in localStorage
"tracker.foods"    → food[]
"tracker.recipes"  → recipe[]
"tracker.batches"  → batch[]
"tracker.pots"     → pot[]
"tracker.goals"    → { kcal, protein, carbs, fat } | null
"tracker.days"     → { "2026-11-25": day, ... }
"tracker.recent"   → zuletzt benutzte Einträge (max. 12)
"tracker.version"  → Versionsnummer des Datenformats (für Migrationen)

// Tag
day = {
  entries: entry[],
  training: null | "Beine",   // null = Ruhetag, sonst kurze Beschreibung ("" = Training ohne Beschreibung)
  weight: null | 84.2,         // optional, Körpergewicht morgens in kg
  note: ""                     // optional, z. B. "krank", "auswärts gegessen, geschätzt"
}
```

Ändert sich das Datenformat in einem späteren Schritt, muss es eine **Migration** geben, die vorhandene Daten umwandelt. Meine bereits eingetragenen Daten dürfen nie verloren gehen.

---

## 4. Rechenlogik

**Einzelnes Lebensmittel:**
`Wert = Wert_pro_100g × Gramm / 100`

**Topf-Rechner:**
1. Summe aller Zutaten (roh) → `totals`
2. Fertiges Essen wiegen: `Nettogewicht = Gewicht mit Topf − Leergewicht Topf` (oder direkt Nettogewicht eingeben)
3. `per100 = totals / Nettogewicht × 100`
4. Mein Teller: `Wert = per100 × Tellergramm / 100`

**Beispiel zum Testen:**
Curry-Zutaten ergeben zusammen 2.900 kcal. Fertiges Curry wiegt netto 2.150 g → 134,9 kcal pro 100 g. Mein Teller: 420 g → **≈ 567 kcal**.

**Rezept direkt eintragen** (ohne Topf, z. B. Overnight Oats):
`Wert = Rezeptsumme / portions × Anzahl Portionen`

**Rundung:** Intern genau rechnen, nur in der Anzeige runden (kcal ganze Zahl, Makros eine Nachkommastelle).

---

## 5. Bildschirme

Unten eine feste Navigationsleiste mit 4 Tabs:

1. **Heute**
   - Oben: Datum mit ‹ › zum Blättern, Tippen auf Datum = zurück zu heute
   - Große Zahl: gegessene kcal / Ziel kcal, darunter drei Balken für Protein, KH, Fett (Ist / Ziel)
   - Kleine Zeile „Tagesinfo“: Training (Ruhetag / Training + kurze Beschreibung), Gewicht, Notiz – alles optional, antippen zum Bearbeiten
   - Liste der Einträge des Tages (Uhrzeit, Name, Gramm, kcal, Protein). Antippen = Gramm ändern oder löschen
   - Großer Button **„+ Eintragen“**
2. **Kochen** (Topf-Rechner + Rezepte)
   - Bereich „Offene Töpfe“ mit „Topf leer“-Button
   - Liste der Rezepte → „Kochen“ startet den Topf-Rechner mit den Standardmengen
   - „Neues Gericht ohne Rezept“
3. **Lebensmittel**
   - Suchbare Liste, Hinzufügen/Bearbeiten/Löschen
4. **Einstellungen**
   - Tagesziele (kcal, Protein, KH, Fett)
   - Töpfe mit Leergewicht verwalten
   - Backup exportieren / importieren
   - **Für Claude exportieren** (Abschnitt 9.1)
   - **Produkte von Claude importieren** (Abschnitt 9.2)

### Eintragen-Dialog (wichtigster Ablauf)
1. Suchfeld ist sofort aktiv (Tastatur geht auf)
2. Ohne Eingabe sichtbar: **Offene Töpfe** zuerst, dann **Zuletzt gegessen**
3. Suche findet Lebensmittel, Rezepte und offene Töpfe (Groß-/Kleinschreibung und Umlaute egal)
4. Nach Auswahl: Feld für Gramm (Zahlentastatur), bei Lebensmitteln mit Portion zusätzlich Schnellbuttons „1 Riegel (55 g)“, „2 Riegel“. Bei Rezepten: Anzahl Portionen
5. Live-Vorschau: kcal / Protein / KH / Fett für die eingegebene Menge
6. „Eintragen“ → zurück zur Tagesansicht

### Topf-Rechner
1. Zutatenliste mit Gramm-Feldern (aus Rezept vorbefüllt, alles änderbar), Zutat hinzufügen/entfernen
2. Laufende Summe der Zutaten
3. Topf auswählen (gespeichertes Leergewicht) **oder** „Ich gebe das Nettogewicht direkt ein“
4. Gewicht eingeben → Anzeige „pro 100 g: … kcal, … g Protein …“
5. „Speichern“ → wird ein offener Topf. Checkbox: „Mengen als neuen Standard fürs Rezept übernehmen“
6. Direkt danach optional: „Meinen Teller jetzt eintragen“ (Gramm eingeben)

---

## 6. Umsetzungsschritte

Jeder Schritt endet mit einem **Test, den ich selbst machen kann**. Erst wenn der klappt, geht es weiter.

### - [x] Schritt 1: Grundgerüst
- Dateien aus Abschnitt 2 anlegen
- Handy-optimiertes Layout (große Touch-Flächen, mind. 44 px), heller und dunkler Modus nach Systemeinstellung
- Untere Navigationsleiste mit den 4 Tabs, Wechsel zwischen leeren Platzhalter-Seiten
- Git einrichten, lokalen Server selbst starten und mir die Adresse geben
- Test-Grundgerüst: `tests/logic.test.js` mit einem ersten Beispieltest, der mit `node --test` läuft

**Fertig, wenn:** Ich die App im Handy-Format im Browser sehe und zwischen den Tabs wechseln kann.

### - [x] Schritt 2: Speicher und Startdaten
- `storage.js`: Funktionen zum Laden/Speichern aller Bereiche aus Abschnitt 3, inkl. `tracker.version`
- `seed.js`: die **Startdaten aus Abschnitt 7**; beim allerersten Start einspielen (nur wenn noch keine Daten vorhanden sind)
- Fehler beim Speichern abfangen und als verständliche Meldung anzeigen

**Fertig, wenn:** Nach dem ersten Öffnen die Startdaten im Speicher liegen und nach Neuladen der Seite noch da sind.

### - [x] Schritt 3: Lebensmittel-Tab
- Suchbare Liste aller Lebensmittel mit kcal und Protein pro 100 g
- Formular zum Hinzufügen/Bearbeiten: Name, kcal, Protein, KH, Fett (pro 100 g), optional Portion (Name + Gramm)
- Löschen mit Bestätigung (eigener Dialog in der App, kein Browser-Popup)
- Werte mit „ca.“ sichtbar markieren, damit ich weiß, welche ich mit der Packung abgleichen sollte

**Fertig, wenn:** Ich ein neues Produkt anlegen, ändern und löschen kann.

### - [x] Schritt 4: Heute-Ansicht und Eintragen
- Tagesübersicht wie in Abschnitt 5 beschrieben (erst mal ohne Ziele, nur Summen)
- Eintragen-Dialog für Lebensmittel inkl. Portions-Schnellbuttons und Live-Vorschau
- „Zuletzt gegessen“-Liste
- Eintrag antippen → Gramm ändern oder löschen
- Zwischen Tagen blättern

**Fertig, wenn:** Ich z. B. „Haferflocken 60 g“ eintragen kann, die Summen stimmen und der Eintrag nach Neuladen noch da ist.

### - [x] Schritt 5: Rezepte
- Rezepte anzeigen, anlegen, bearbeiten (Zutaten aus der Lebensmittel-Liste wählen + Gramm)
- Summe und Werte pro Portion anzeigen
- Rezepte im Eintragen-Dialog auffindbar, Eintrag nach Portionen

**Fertig, wenn:** Ich „Overnight Oats, 1 Portion“ mit einem Tap eintragen kann.

### - [x] Schritt 6: Topf-Rechner
- Kompletter Ablauf aus Abschnitt 5 „Topf-Rechner“
- Töpfe mit Leergewicht in den Einstellungen anlegen
- Offene Töpfe im Eintragen-Dialog ganz oben
- „Topf leer“ schließt einen Topf

**Fertig, wenn:** Das Rechenbeispiel aus Abschnitt 4 genau ≈ 567 kcal ergibt und ich an den Folgetagen Reste aus demselben Topf eintragen kann.

### - [x] Schritt 7: Ziele
- Ziele in den Einstellungen eintragen
- Fortschrittsbalken auf der Heute-Seite (Ist / Ziel, verbleibende Menge). Über dem Ziel: neutrale Farbe, **keine** Warnungen oder Kommentare
- Wenn keine Ziele gesetzt sind: nur Summen zeigen und einen kleinen Hinweis „Ziele festlegen“

**Fertig, wenn:** Ich meine Ziele setzen kann und die Balken stimmen.

### - [x] Schritt 8: Backup
- „Backup exportieren“ → lädt eine JSON-Datei mit allen Daten herunter (Dateiname mit Datum)
- „Backup importieren“ → Datei wählen, Vorschau („X Lebensmittel, Y Tage“), nach Bestätigung ersetzen

**Fertig, wenn:** Ich exportieren, die Browserdaten löschen, wieder importieren kann und alles ist wieder da.

### - [x] Schritt 9: Tagesinfos und Export für Claude
- Tagesinfo auf der Heute-Seite: Training (Ruhetag/Training + Beschreibung), Gewicht, Notiz
- Export genau im Format aus Abschnitt 9.1 (Funktion in `logic.js` + Tests mit Beispieldaten)
- Export-Dialog: Zeitraum (7 / 14 / 30 Tage / eigener), Schalter „Einzelne Einträge mitschicken“
- Buttons: **Teilen** (Teilen-Menü des Handys mit Datei, wenn der Browser das kann), **Kopieren**, **Herunterladen**

**Fertig, wenn:** Ich eine Export-Datei erzeuge, sie in einen Claude-Chat hochlade und Claude sie ohne Rückfragen versteht.

### - [x] Schritt 10: Produkte von Claude importieren
- Parser für das Format aus Abschnitt 9.2 in `logic.js` + Tests (gültige Datei, Komma/Punkt, fehlende Spalten, Tippfehler, doppelte Namen)
- Import-Dialog: Datei wählen (.md/.txt) **oder** Text einfügen
- Vorschau-Liste mit Status je Zeile: **neu** / **ersetzt vorhandenes** / **Fehler** (mit Grund) / **Warnung** (kcal passen nicht zu den Makros). Jede Zeile per Haken an-/abwählbar, Fehlerzeilen sind abgewählt
- „Übernehmen“ → Produkte stehen sofort im Eintragen-Dialog zur Verfügung

**Fertig, wenn:** Eine von Claude erstellte Produktdatei ohne Nacharbeit importiert wird und eine absichtlich kaputte Zeile sauber als Fehler angezeigt wird.

### - [x] Schritt 11: Aufs Handy bringen (PWA)
- `manifest.json` (Name „Tracker“, Icon, Farben, Startseite)
- Service Worker, damit die App auch offline startet
- Einfaches App-Icon erstellen
- Schritt-für-Schritt-Anleitung für mich: Projekt auf GitHub hochladen, GitHub Pages aktivieren, App auf dem Handy über „Zum Startbildschirm hinzufügen“ installieren

**Fertig, wenn:** Die App als Icon auf meinem Handy liegt und ohne Internet startet.

### - [x] Schritt 12: Barcode-Scanner mit Open Food Facts
- Button **„Scannen“** im Lebensmittel-Tab und im Eintragen-Dialog. Die Kamera öffnet sich, der Barcode wird erkannt
  - Zuerst die im Browser eingebaute Barcode-Erkennung nutzen (`BarcodeDetector`). Kann das Handy sie nicht: **mich fragen**, bevor eine Bibliothek eingebunden wird
  - Zusätzlich immer ein Feld, um den Barcode **per Hand einzutippen**
- Barcode ist schon bei einem meiner Produkte gespeichert → direkt dieses Produkt öffnen (im Eintragen-Dialog sofort zur Gramm-Eingabe)
- Sonst bei **Open Food Facts** nachschlagen: `https://world.openfoodfacts.org/api/v2/product/<barcode>.json` – Name, Marke, kcal, Protein, KH und Fett pro 100 g übernehmen
- **Vorschau-Dialog** mit allen Werten zum Prüfen und Ändern, bevor gespeichert wird. Fehlende Werte deutlich markieren, damit ich sie vom Etikett abtippe. Quelle wird „Open Food Facts“
- Nicht gefunden oder kein Internet → verständliche Meldung, danach leeres Formular mit dem Barcode schon eingetragen
- Datenmodell: Lebensmittel bekommen ein optionales Feld `barcode` (Abschnitt 3). Dafür `tracker.version` erhöhen und eine **Migration** nach den Regeln in CLAUDE.md (mit Test)
- Import-Format `tracker-produkte v1`: optionale Spalte **„Barcode“** ergänzen (Abschnitt 9.2). Unbekannte Spalten werden grundsätzlich ignoriert, damit ältere Dateien gültig bleiben
- „Hinweis für Claude“ im Export (Abschnitt 9.1) um die Spalte „Barcode“ ergänzen, damit Claude die Barcodes gleich mitliefert. Das Format bleibt `tracker-export v1` (nur der Hinweistext ändert sich)
- Die Umwandlung der Open-Food-Facts-Antwort in ein Produkt gehört in `logic.js` und bekommt Tests mit Beispielantworten (vollständig, Werte fehlen, Produkt nicht gefunden)

**Fertig, wenn:** Ich auf dem Handy einen Proteinriegel scanne, die Werte in der Vorschau sehe, speichere, und beim zweiten Scannen sofort bei der Gramm-Eingabe lande.

### - [ ] Schritt 13: Komfort (optional, erst nach einer Woche Nutzung)
- „Gestern wiederholen“: einzelne Einträge von gestern mit einem Tap übernehmen
- Wochenübersicht: Durchschnitt kcal und Protein der letzten 7 Tage
- Mahlzeiten-Gruppen (Frühstück, Mittag, Abend, Snacks) – nur wenn ich das dann noch will

---

## 7. Startdaten

Alle Werte pro 100 g. **„Etikett“** = von der Packung bzw. dem Händler übernommen (Stand Nov 2026). **„ca.“** = Durchschnittswert, bei Gelegenheit mit meiner Packung abgleichen. Rezepturen können sich ändern.

### 7.1 Markenprodukte

| Name | kcal | Protein | KH | Fett | Portion | Quelle |
|---|---:|---:|---:|---:|---|---|
| vly Erbsendrink High Protein | 43 | 5 | 0 | 1,9 | – | Etikett |
| Alpro Soja-Joghurtalternative Natur | 51 | 4 | 2,3 | 2,3 | – | Etikett |
| Edeka Protein Wraps | 310 | 19 | 38 | 7,8 | Wrap = 40 g | Etikett |
| Edeka Protein Brötchen | 275 | 21 | 25 | 8,6 | – | Etikett |
| Vetain Crispy Proteinriegel Zimtschnecke | 390 | 21,8 | 31 | 18 | Riegel = 55 g | Etikett |
| KoRo Proteinriegel Schoko Brownie | 368 | 24 | 23 | 17 | Riegel = 55 g | ca. (KH berechnet) |
| Sportness Proteinriegel Salted Caramel (dm, vegan) | 377 | 24 | 30 | 17 | Riegel = 45 g | ca. (KH geschätzt) |
| dmBio Kichererbsenwaffeln | 383 | 19 | 61 | 5 | – | Etikett |
| KoRo Soja Protein Crispies 60 % | 363 | 60 | 26 | 1,8 | – | Etikett |
| KoRo Soja Protein Crispies Kakao | 362 | 58 | 28 | 1,9 | – | Etikett |
| dmBio Soja Schnetzel (trocken) | 371 | 52 | 16 | 7,6 | – | Etikett |

### 7.2 Grundzutaten

| Name | kcal | Protein | KH | Fett | Portion | Quelle |
|---|---:|---:|---:|---:|---|---|
| Haferflocken | 370 | 13,5 | 58,7 | 7 | – | ca. |
| Sojaflocken | 420 | 37 | 12 | 21 | – | ca. (unsicher, Packung prüfen) |
| Kakaopulver, stark entölt | 360 | 20 | 11 | 11 | – | ca. |
| Kakaonibs | 600 | 13 | 5 | 52 | – | ca. |
| Reis weiß (roh) | 350 | 7 | 78 | 0,6 | – | ca. |
| Vollkornreis (roh) | 350 | 7,5 | 72 | 2,7 | – | ca. |
| Quinoa (roh) | 360 | 14 | 58 | 6 | – | ca. |
| Nudeln Hartweizen (roh) | 355 | 12,5 | 70 | 1,5 | – | ca. |
| Linsennudeln (roh) | 340 | 25 | 50 | 2 | – | ca. |
| Rote Linsen (roh) | 340 | 24 | 50 | 1,5 | – | ca. |
| Kichererbsen Dose (abgetropft) | 120 | 7 | 14 | 2,5 | – | ca. |
| Tofu natur | 140 | 15 | 1,5 | 8,5 | – | ca. |
| Räuchertofu | 160 | 17 | 1,5 | 9,5 | – | ca. |
| Seidentofu | 55 | 5,5 | 1 | 3 | – | ca. |
| Tempeh | 190 | 20 | 8 | 10 | – | ca. |
| Edamame TK (geschält) | 135 | 12 | 4 | 6,5 | – | ca. |
| Brokkoli | 34 | 3,8 | 2,7 | 0,2 | – | ca. |
| Spinat | 23 | 2,9 | 1,4 | 0,4 | – | ca. |
| Grünkohl TK | 37 | 4,3 | 2,5 | 0,9 | – | ca. |
| TK-Gemüsemischung | 40 | 2,5 | 5 | 0,4 | – | ca. |
| Süßkartoffel | 80 | 1,6 | 17 | 0,1 | – | ca. |
| Kartoffel | 75 | 2 | 15,6 | 0,1 | – | ca. |
| Karotte | 36 | 0,8 | 7 | 0,2 | – | ca. |
| Tomate | 18 | 1 | 2,6 | 0,2 | – | ca. |
| Frühlingszwiebel | 27 | 1,8 | 4,5 | 0,2 | – | ca. |
| Banane | 93 | 1,1 | 20 | 0,2 | Stück = 120 g | ca. |
| Heidelbeeren TK | 45 | 0,6 | 9,5 | 0,6 | – | ca. |
| Kokosmilch Dose (vollfett) | 190 | 1,5 | 3 | 19 | – | ca. |
| Cashewkerne | 590 | 20 | 27 | 46 | – | ca. |
| Erdnussmus | 620 | 26 | 12 | 50 | – | ca. |
| Tahin (Sesampaste) | 640 | 22 | 5 | 58 | EL = 15 g | ca. |
| Sonnenblumenkerne | 590 | 21 | 12 | 51 | – | ca. |
| Kürbiskerne | 580 | 32 | 5 | 49 | – | ca. |
| Leinsamen | 530 | 20 | 2 | 42 | – | ca. |
| Chiasamen | 470 | 21 | 2 | 31 | – | ca. |
| Hanfsamen geschält | 580 | 31 | 3 | 49 | – | ca. |
| Hefeflocken | 360 | 50 | 15 | 5 | – | ca. |
| Öl (Raps / Oliven / Sesam) | 900 | 0 | 0 | 100 | EL = 10 g | ca. |
| Tomatenmark | 85 | 4,5 | 13 | 0,5 | – | ca. |
| Sojasauce | 60 | 8 | 5 | 0 | – | ca. |
| Ahornsirup | 260 | 0 | 67 | 0 | – | ca. |
| Ketchup | 100 | 1,2 | 23 | 0,1 | – | ca. |
| Pesto vegan (Glas) | 450 | 4 | 6 | 45 | – | ca. |
| Sauerteigbrot | 220 | 6 | 43 | 1,3 | Scheibe = 50 g | ca. |
| Veganes Proteinpulver | 380 | 75 | 6 | 6 | Scoop = 30 g | ca. |
| Spirulina | 330 | 60 | 15 | 7 | – | ca. |

### 7.3 Rezepte (Startmengen – ich passe sie beim Kochen an)

| Rezept | Portionen | Zutaten |
|---|---:|---|
| Overnight Oats | 1 | Haferflocken 60 g, vly High Protein 200 g, Kakaopulver 5 g, Kakaonibs 10 g, Sojaflocken 20 g |
| Joghurt-Müsli | 1 | Alpro Soja Natur 250 g, KoRo Soja Crispies 60 % 30 g |
| Kichererbsen-Curry | 4 | Kichererbsen Dose 480 g, Süßkartoffel 500 g, Spinat 200 g, Kokosmilch 400 g, Reis weiß 250 g, Öl 15 g |
| Quinoa mit Tofu & Brokkoli | 3 | Quinoa 200 g, Tofu natur 400 g, Brokkoli 500 g, Öl 15 g, Sojasauce 30 g |
| Vollkornreis mit Tempeh & Edamame | 3 | Vollkornreis 250 g, Tempeh 200 g, Edamame 200 g, Brokkoli 400 g, Öl 15 g |
| Linsensuppe mit Räuchertofu | 4 | Rote Linsen 300 g, Räuchertofu 200 g, Karotte 300 g, Kartoffel 400 g, Öl 15 g |
| Pesto-Nudeln mit Tofu | 3 | Nudeln 300 g, Pesto vegan 100 g, TK-Gemüsemischung 450 g, Tofu natur 300 g |
| BBQ-Tofu-Wraps | 1 | Edeka Protein Wraps 80 g, Tofu natur 150 g, Tomatenmark 30 g, Sojasauce 10 g, Ahornsirup 10 g, Öl 5 g |
| Reis mit Sojachunks & BBQ-Sauce | 2 | Reis weiß 150 g, Soja Schnetzel 80 g, Tomatenmark 40 g, Sojasauce 20 g, Ahornsirup 15 g, Öl 10 g |
| Tofu-Rührei mit Wraps | 1 | Tofu natur 200 g, Tahin 15 g, Hefeflocken 10 g, Tomate 80 g, Frühlingszwiebel 20 g, Edeka Protein Wraps 80 g |
| Linsennudeln mit Ketchup | 1 | Linsennudeln 125 g, Ketchup 40 g |
| Protein-Smoothie | 1 | Heidelbeeren TK 100 g, Banane 100 g, Veganes Proteinpulver 30 g, Grünkohl TK 30 g, Spirulina 3 g, vly High Protein 250 g |

---

## 8. Was die App ausdrücklich NICHT haben soll
- Keine Werbung, kein Tracking, keine externen Dienste – **einzige Ausnahme:** Open Food Facts beim Barcode-Scannen (Schritt 12). Nur auf Knopfdruck, gesendet wird nur der Barcode
- Kein Onboarding und keine Fragen beim Start
- Keine Lob- oder Motivationsmeldungen, keine Pop-ups, die man wegklicken muss
- Keine Warnungen oder Bewertungen, wenn ich über einem Ziel liege
- Keine Browser-Dialoge (`alert`/`confirm`) – alle Bestätigungen als ruhige Dialoge in der App

---

## 9. Schnittstelle zu Claude (feste Formate)

Diese beiden Formate sind ein **Vertrag** zwischen der App und Claude im Chat. Nicht eigenmächtig ändern – Claude im Chat verlässt sich darauf. Wenn eine Änderung nötig ist: Versionsnummer erhöhen (`v2`) und die alte Version beim Import weiterhin verstehen.

Allgemein: UTF-8, deutsche Zahlen (Komma), Daten als `TT.MM.JJJJ`.

### 9.1 Export: App → Claude (`tracker-export v1`)

Dateiname: `ernaehrung_2026-11-18_bis_2026-11-24.md`

````markdown
# Ernährungs-Export
<!-- tracker-export v1 -->

Zeitraum: 18.11.2026 – 24.11.2026 (7 Tage, davon 6 mit Einträgen)
Tagesziele: 2.600 kcal · 160 g Protein · 280 g KH · 85 g Fett
Alle Werte gerundet. Tage ohne Einträge wurden nicht getrackt (nicht: nichts gegessen).

## Überblick

| Tag | Training | kcal | Protein | KH | Fett | Gewicht | Notiz |
|---|---|---:|---:|---:|---:|---:|---|
| Mo 18.11. | Beine | 2.480 | 158 | 262 | 81 | 84,2 | |
| Di 19.11. | – | 2.210 | 131 | 240 | 74 | | |
| Mi 20.11. | – | nicht getrackt | | | | | auswärts |
| … | | | | | | | |
| **Ø alle getrackten Tage** | | 2.390 | 149 | 255 | 79 | | |
| **Ø Trainingstage** | | 2.520 | 160 | 270 | 82 | | |
| **Ø Ruhetage** | | 2.230 | 135 | 236 | 75 | | |

## Einzelne Tage

### Mo 18.11. – Training: Beine
| Uhrzeit | Was | Menge | kcal | Protein | KH | Fett |
|---|---|---:|---:|---:|---:|---:|
| 07:10 | Overnight Oats | 1 Portion | 590 | 38 | 60 | 22 |
| 12:30 | Kichererbsen-Curry (Topf vom 17.11.) | 420 g | 567 | 19 | 70 | 22 |
| … | | | | | | |

**Summe:** 2.480 kcal · 158 g Protein · 262 g KH · 81 g Fett

## Meine Produkte
Haferflocken, Tofu natur, vly Erbsendrink High Protein, …

## Hinweis für Claude
Wenn du mir neue Produkte für die App vorschlägst, liefere sie als Datei im Format
„tracker-produkte v1“ (Markdown-Tabelle, Werte pro 100 g):
| Name | kcal | Protein | KH | Fett | Portion | Portion g | Quelle | Barcode |
Quelle ist „Etikett“ oder „ca.“. Barcode (EAN, nur Ziffern) eintragen, wenn bekannt, sonst leer lassen.
Prüfe die Liste „Meine Produkte“, um Doppelte zu vermeiden.
````

Regeln:
- Abschnitt „Einzelne Tage“ nur, wenn der Schalter „Einzelne Einträge mitschicken“ an ist
- Trainings-Spalte: Beschreibung, „Training“ (ohne Beschreibung) oder „–“ (Ruhetag)
- Durchschnitte nur über getrackte Tage
- Der Abschnitt „Hinweis für Claude“ steht **immer** drin – so kennt jeder neue Claude-Chat das Import-Format

### 9.2 Import: Claude → App (`tracker-produkte v1`)

````markdown
# Neue Produkte
<!-- tracker-produkte v1 -->

| Name | kcal | Protein | KH | Fett | Portion | Portion g | Quelle | Barcode |
|---|---:|---:|---:|---:|---|---:|---|---|
| Taifun Tofu Natur | 133 | 14,6 | 1,2 | 8 | | | Etikett | |
| Vetain Crispy Riegel Peanut | 410 | 22 | 28 | 22 | Riegel | 55 | Etikett | |
````

Parser-Regeln:
- Die **erste Tabelle**, deren Kopfzeile mindestens `Name` und `kcal` enthält, wird gelesen. Alles andere in der Datei (Text, Erklärungen, Überschriften) wird ignoriert
- Spalten werden über die **Kopfzeile** erkannt (Reihenfolge egal, Groß-/Kleinschreibung egal, „Kohlenhydrate“ = „KH“, „Eiweiß“ = „Protein“)
- Pflicht: Name, kcal, Protein, KH, Fett. Optional: Portion + Portion g (nur beide zusammen), Quelle (Standard „ca.“), Barcode (ab Schritt 12; leer = kein Barcode)
- **Unbekannte Spalten werden grundsätzlich ignoriert** – so bleiben ältere Dateien (ohne Barcode-Spalte) und Dateien mit zusätzlichen Spalten gültig
- Zahlen mit Komma oder Punkt, Tausenderpunkt bei kcal erlaubt („1.234“ nur wenn > 950 unplausibel → Fehler)
- Plausibilität: kcal 0–950, Makros je 0–100, Protein+KH+Fett ≤ 100. Weicht kcal mehr als 25 % von 4·P + 4·KH + 9·F ab → **Warnung** (kein Fehler, Ballaststoffe/Zuckeralkohole können das erklären)
- Gleicher Name wie ein vorhandenes Produkt (ohne Groß-/Kleinschreibung) → Status „ersetzt vorhandenes“, alte Werte in der Vorschau anzeigen
- Fehlt die Markierung `tracker-produkte v1`, trotzdem versuchen – sie ist nur ein Erkennungszeichen
