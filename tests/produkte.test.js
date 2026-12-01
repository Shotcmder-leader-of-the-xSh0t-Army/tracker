// Automatische Tests für Schritt 10 (Produkte von Claude importieren, Format „tracker-produkte v1“) – ausführen mit: node --test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  PRODUKTE_MARKE, importZusammenfassung, leseProdukte, produktWerteText, uebernehmeProdukte,
} from '../js/logic.js';

// Genau das Beispiel aus PLAN.md 9.2
const BEISPIEL = `# Neue Produkte
${PRODUKTE_MARKE}

| Name | kcal | Protein | KH | Fett | Portion | Portion g | Quelle |
|---|---:|---:|---:|---:|---|---:|---|
| Taifun Tofu Natur | 133 | 14,6 | 1,2 | 8 | | | Etikett |
| Vetain Crispy Riegel Peanut | 410 | 22 | 28 | 22 | Riegel | 55 | Etikett |
`;

const KOPF = '| Name | kcal | Protein | KH | Fett | Portion | Portion g | Quelle |\n|---|---:|---:|---:|---:|---|---:|---|\n';

// Eine Tabelle mit den Standard-Spalten und den angegebenen Zeilen
function tabelle(...zeilen) {
  return KOPF + zeilen.join('\n');
}

const VORHANDEN = [
  { id: 'tofu-natur', name: 'Tofu natur', kcal: 140, protein: 15, carbs: 1.5, fat: 8.5, unit: null, note: 'ca.' },
  { id: 'banane', name: 'Banane', kcal: 93, protein: 1.1, carbs: 20, fat: 0.2, unit: { name: 'Stück', grams: 120 }, note: 'ca.' },
];

test('Beispiel aus PLAN.md 9.2: zwei neue Produkte mit richtigen Werten', () => {
  const e = leseProdukte(BEISPIEL, VORHANDEN);
  assert.equal(e.ok, true);
  assert.equal(e.zeilen.length, 2);
  const [tofu, riegel] = e.zeilen;
  assert.equal(tofu.status, 'neu');
  assert.equal(tofu.grund, '');
  assert.equal(tofu.warnung, '');
  assert.deepEqual(tofu.werte, { name: 'Taifun Tofu Natur', kcal: 133, protein: 14.6, carbs: 1.2, fat: 8, unit: null, note: 'Etikett', barcode: null });
  assert.equal(riegel.status, 'neu');
  assert.deepEqual(riegel.werte.unit, { name: 'Riegel', grams: 55 });
  assert.equal(riegel.werte.note, 'Etikett');
  assert.equal(importZusammenfassung(e.zeilen), '2 Zeilen: 2 neu');
});

test('Text drumherum und eine erste Tabelle ohne Name/kcal werden ignoriert', () => {
  const text = `Hier sind die Produkte, die du wolltest!

| Laden | Preis |
|---|---|
| dm | 2,95 € |

${tabelle('| Taifun Tofu Natur | 133 | 14,6 | 1,2 | 8 | | | Etikett |')}

Sag Bescheid, wenn du mehr brauchst.
| Name | kcal | Protein | KH | Fett |
|---|---|---|---|---|
| Zweite Tabelle | 100 | 1 | 1 | 1 |`;
  const e = leseProdukte(text);
  assert.equal(e.ok, true);
  assert.deepEqual(e.zeilen.map((z) => z.name), ['Taifun Tofu Natur']);
});

test('Ohne Markierung „tracker-produkte v1“ klappt es trotzdem', () => {
  const e = leseProdukte(tabelle('| Seitan | 370 | 75 | 14 | 1,9 | | | ca. |'));
  assert.equal(e.ok, true);
  assert.equal(e.zeilen[0].status, 'neu');
});

test('Spalten in anderer Reihenfolge, andere Schreibweisen und Einheiten in der Kopfzeile', () => {
  const text = `| FETT (g) | Eiweiß | kohlenhydrate | Produkt | Kalorien (kcal) | Quelle |
|---|---|---|---|---|---|
| 8 | 14,6 | 1,2 | Taifun Tofu Natur | 133 | etikett |`;
  const e = leseProdukte(text);
  assert.equal(e.ok, true);
  assert.deepEqual(e.zeilen[0].werte, { name: 'Taifun Tofu Natur', kcal: 133, protein: 14.6, carbs: 1.2, fat: 8, unit: null, note: 'Etikett', barcode: null });
});

test('Fehlende optionale Spalten: keine Portion, Quelle „ca.“', () => {
  const text = '| Name | kcal | Protein | KH | Fett |\n|---|---|---|---|---|\n| Seitan | 370 | 75 | 14 | 1,9 |';
  const e = leseProdukte(text);
  assert.equal(e.ok, true);
  assert.equal(e.zeilen[0].werte.unit, null);
  assert.equal(e.zeilen[0].werte.note, 'ca.');
});

test('Komma und Punkt als Dezimalzeichen, Einheiten in Zellen, Tausenderpunkt nur bei kcal', () => {
  const e = leseProdukte(tabelle(
    '| A | 133.5 | 14.6 | 1,2 | 8.5 | | | |',
    '| B | ca. 120 kcal | 7 g | 14,0 g | 2,5 | | | |',
    '| C | 1.234 | 10 | 10 | 10 | | | |',
    '| D | 100 | 1.234 | 10 | 10 | | | |',
  ));
  const [a, b, c, d] = e.zeilen;
  assert.deepEqual([a.werte.kcal, a.werte.protein, a.werte.carbs, a.werte.fat], [133.5, 14.6, 1.2, 8.5]);
  assert.deepEqual([b.werte.kcal, b.werte.protein, b.werte.carbs, b.werte.fat], [120, 7, 14, 2.5]);
  // "1.234" kcal = 1234 → unplausibel
  assert.equal(c.status, 'fehler');
  assert.match(c.grund, /kcal: 1234 ist zu viel \(höchstens 950/);
  // Bei Makros ist der Punkt ein Dezimalzeichen: 1.234 g
  assert.equal(d.werte.protein, 1.234);
});

test('Fehlende Pflichtspalte (Tippfehler „Protien“) → verständlicher Fehler für die ganze Datei', () => {
  const text = '| Name | kcal | Protien | KH | Fett |\n|---|---|---|---|---|\n| Seitan | 370 | 75 | 14 | 1,9 |';
  const e = leseProdukte(text);
  assert.equal(e.ok, false);
  assert.match(e.fehler, /fehlt die Spalte „Protein“/);
});

test('Mehrere fehlende Pflichtspalten werden alle genannt', () => {
  const e = leseProdukte('| Name | kcal |\n|---|---|\n| Seitan | 370 |');
  assert.equal(e.ok, false);
  assert.match(e.fehler, /fehlen die Spalten „Protein“, „KH“ und „Fett“/);
});

test('Keine Tabelle / keine passende Tabelle / leere Tabelle', () => {
  assert.match(leseProdukte('Hallo, hier sind keine Produkte.').fehler, /Keine Tabelle gefunden/);
  assert.match(leseProdukte('').fehler, /Keine Tabelle gefunden/);
  assert.match(leseProdukte('| Laden | Preis |\n|---|---|\n| dm | 2 |').fehler, /Keine passende Tabelle/);
  assert.match(leseProdukte(KOPF).fehler, /keine Produkte/);
});

test('Tippfehler in Zellen → Fehler mit Grund, andere Zeilen bleiben gültig', () => {
  const e = leseProdukte(tabelle(
    '| Kaputt | 120 | 13,x | | – | | | |',
    '|  | 120 | 7 | 14 | 2 | | | |',
    '| Gut | 120 | 7 | 14 | 2,5 | | | |',
  ));
  const [kaputt, ohneName, gut] = e.zeilen;
  assert.equal(kaputt.status, 'fehler');
  assert.match(kaputt.grund, /Protein: „13,x“ ist keine Zahl\./);
  assert.match(kaputt.grund, /KH fehlt\./);
  assert.match(kaputt.grund, /Fett fehlt\./);
  assert.equal(kaputt.werte, undefined);
  assert.equal(ohneName.status, 'fehler');
  assert.match(ohneName.grund, /Name fehlt/);
  assert.equal(gut.status, 'neu');
  assert.equal(importZusammenfassung(e.zeilen), '3 Zeilen: 1 neu, 2 Fehler');
});

test('Plausibilität: kcal über 950, Makro über 100, Summe über 100, negativ', () => {
  const e = leseProdukte(tabelle(
    '| Zu viel kcal | 960 | 10 | 10 | 10 | | | |',
    '| Zu viel Protein | 400 | 140 | 0 | 0 | | | |',
    '| Summe | 500 | 50 | 40 | 20 | | | |',
    '| Negativ | 100 | -1 | 10 | 10 | | | |',
  ));
  assert.deepEqual(e.zeilen.map((z) => z.status), ['fehler', 'fehler', 'fehler', 'fehler']);
  assert.match(e.zeilen[0].grund, /kcal: 960 ist zu viel/);
  assert.match(e.zeilen[1].grund, /Protein: 140 g ist zu viel \(höchstens 100 g pro 100 g\)/);
  assert.match(e.zeilen[2].grund, /zusammen sind mehr als 100 g/);
  assert.match(e.zeilen[3].grund, /Protein darf nicht negativ sein/);
});

test('Grenzwerte sind erlaubt: 950 kcal, 100 g Fett, 0 kcal bei 0 Makros', () => {
  const e = leseProdukte(tabelle('| Öl | 900 | 0 | 0 | 100 | | | |', '| Wasser | 0 | 0 | 0 | 0 | | | |', '| Max | 950 | 0 | 0 | 100 | | | |'));
  assert.deepEqual(e.zeilen.map((z) => z.status), ['neu', 'neu', 'neu']);
  assert.equal(e.zeilen[0].warnung, '');
  assert.equal(e.zeilen[1].warnung, '');
});

test('kcal weichen mehr als 25 % von den Makros ab → Warnung, aber kein Fehler', () => {
  // 4·10 + 4·10 + 9·10 = 170 kcal; 220 weicht 29 % ab, 210 nur 24 %
  const e = leseProdukte(tabelle('| Komisch | 220 | 10 | 10 | 10 | | | |', '| Okay | 210 | 10 | 10 | 10 | | | |', '| Nichts drin | 50 | 0 | 0 | 0 | | | |'));
  const [komisch, okay, nichts] = e.zeilen;
  assert.equal(komisch.status, 'neu');
  assert.match(komisch.warnung, /kcal passen nicht zu den Makros \(daraus ergeben sich ca\. 170 kcal\)/);
  assert.equal(okay.warnung, '');
  assert.match(nichts.warnung, /kcal passen nicht/);
  assert.equal(importZusammenfassung(e.zeilen), '3 Zeilen: 3 neu · 2 Warnungen');
});

test('Gleicher Name wie ein vorhandenes Produkt (andere Schreibweise) → „ersetzt“ mit alten Werten', () => {
  const e = leseProdukte(tabelle('|  TOFU   Natur | 133 | 14,6 | 1,2 | 8 | | | Etikett |'), VORHANDEN);
  const z = e.zeilen[0];
  assert.equal(z.status, 'ersetzt');
  assert.equal(z.altId, 'tofu-natur');
  assert.deepEqual(z.alt, { kcal: 140, protein: 15, carbs: 1.5, fat: 8.5, unit: null, note: 'ca.', barcode: null });
  assert.equal(importZusammenfassung(e.zeilen), '1 Zeile: 1 ersetzt');
});

test('Doppelter Name in derselben Datei: erste gültige Zeile gilt, weitere sind Fehler', () => {
  const e = leseProdukte(tabelle(
    '| Seitan | 999 | 75 | 14 | 1,9 | | | |', // Fehler → zählt nicht als "erste"
    '| Seitan | 370 | 75 | 14 | 1,9 | | | |',
    '| seitan | 380 | 70 | 14 | 2 | | | |',
  ));
  assert.deepEqual(e.zeilen.map((z) => z.status), ['fehler', 'neu', 'fehler']);
  assert.match(e.zeilen[2].grund, /Steht schon in Zeile 2 – nur die erste wird übernommen\./);
});

test('Portion nur zusammen mit Gramm, sonst Warnung und weggelassen', () => {
  const e = leseProdukte(tabelle(
    '| Nur Name | 100 | 5 | 10 | 4 | Riegel | | |',
    '| Nur Gramm | 100 | 5 | 10 | 4 | | 55 | |',
    '| Null Gramm | 100 | 5 | 10 | 4 | Riegel | 0 | |',
    '| Mit Einheit | 100 | 5 | 10 | 4 | Scheibe | 50 g | |',
  ));
  for (const z of e.zeilen.slice(0, 3)) {
    assert.equal(z.status, 'neu');
    assert.equal(z.werte.unit, null);
    assert.match(z.warnung, /Portion unvollständig/);
  }
  assert.deepEqual(e.zeilen[3].werte.unit, { name: 'Scheibe', grams: 50 });
});

test('Zellen-Toleranz: **fett**, Striche als leer, Windows-Zeilenenden, leere Zeilen', () => {
  const text = `${KOPF}| **Seitan** | 370 | 75 | 14 | 1,9 | – | — | ca. |\r\n|  |  |  |  |  |  |  |  |\r\n`;
  const e = leseProdukte(text);
  assert.equal(e.ok, true);
  assert.equal(e.zeilen.length, 1);
  assert.equal(e.zeilen[0].name, 'Seitan');
  assert.equal(e.zeilen[0].warnung, '');
});

test('produktWerteText schreibt deutsche Zahlen', () => {
  assert.equal(produktWerteText({ kcal: 133, protein: 14.6, carbs: 1.2, fat: 8 }), '133 kcal · 14,6 g Protein · 1,2 g KH · 8,0 g Fett');
});

test('uebernehmeProdukte: neue bekommen eine Kennung, ersetzte behalten Kennung, Name und Portion', () => {
  const text = tabelle(
    '| Taifun Tofu Natur | 133 | 14,6 | 1,2 | 8 | | | Etikett |',
    '| banane | 89 | 1,1 | 20 | 0,3 | | | Etikett |',
    '| Kaputt | abc | 1 | 1 | 1 | | | |',
  );
  const e = leseProdukte(text, VORHANDEN);
  const original = structuredClone(VORHANDEN);
  const r = uebernehmeProdukte(VORHANDEN, e.zeilen);

  assert.equal(r.neu, 1);
  assert.equal(r.ersetzt, 1);
  assert.equal(r.foods.length, 3);
  assert.deepEqual(r.foods[1], { id: 'banane', name: 'Banane', kcal: 89, protein: 1.1, carbs: 20, fat: 0.3, unit: { name: 'Stück', grams: 120 }, note: 'Etikett', barcode: null });
  assert.deepEqual(r.foods[2], { id: 'taifun-tofu-natur', name: 'Taifun Tofu Natur', kcal: 133, protein: 14.6, carbs: 1.2, fat: 8, unit: null, note: 'Etikett', barcode: null });
  // Originalliste bleibt unverändert
  assert.deepEqual(VORHANDEN, original);
});

test('uebernehmeProdukte: neue Portion von Claude ersetzt die alte, nur angehakte Zeilen zählen', () => {
  const e = leseProdukte(tabelle('| Banane | 93 | 1,1 | 20 | 0,2 | Stück | 110 | |', '| Neu | 100 | 5 | 10 | 4 | | | |'), VORHANDEN);
  const r = uebernehmeProdukte(VORHANDEN, [e.zeilen[0]]);
  assert.equal(r.neu, 0);
  assert.equal(r.ersetzt, 1);
  assert.deepEqual(r.foods.find((f) => f.id === 'banane').unit, { name: 'Stück', grams: 110 });
  assert.equal(r.foods.length, 2);
});

test('uebernehmeProdukte: Kennung wird nicht doppelt vergeben', () => {
  const foods = [{ id: 'seitan', name: 'Seitan (alt)', kcal: 1, protein: 0, carbs: 0, fat: 0, unit: null, note: 'ca.' }];
  const e = leseProdukte(tabelle('| Seitan | 370 | 75 | 14 | 1,9 | | | |'), foods);
  const r = uebernehmeProdukte(foods, e.zeilen);
  assert.deepEqual(r.foods.map((f) => f.id), ['seitan', 'seitan-2']);
});
