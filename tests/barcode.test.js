// Automatische Tests für Schritt 12 (Barcode-Scanner mit Open Food Facts) – ausführen mit: node --test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  QUELLE_OFF, bereinigeBarcode, findeNachBarcode, gleicherBarcode, leseProdukte, offUrl,
  produktAusOpenFoodFacts, pruefeBarcode, pruefeLebensmittel, uebernehmeProdukte,
} from '../js/logic.js';

// ===== Barcode prüfen =====

test('bereinigeBarcode: Leerzeichen, Bindestriche und Punkte fallen weg', () => {
  assert.equal(bereinigeBarcode(' 4 006040-000000 '), '4006040000000');
  assert.equal(bereinigeBarcode('40.06.04'), '400604');
  assert.equal(bereinigeBarcode(null), '');
});

test('pruefeBarcode: leer ist erlaubt (= kein Barcode)', () => {
  assert.deepEqual(pruefeBarcode(''), { ok: true, barcode: null });
  assert.deepEqual(pruefeBarcode('   '), { ok: true, barcode: null });
  assert.deepEqual(pruefeBarcode(undefined), { ok: true, barcode: null });
});

test('pruefeBarcode: 8, 12, 13 und 14 Ziffern sind gültig', () => {
  for (const code of ['40170725', '012345678905', '3017620422003', '04006040000000']) {
    assert.deepEqual(pruefeBarcode(code), { ok: true, barcode: code }, code);
  }
  assert.deepEqual(pruefeBarcode('3017 6204 2200 3'), { ok: true, barcode: '3017620422003' });
});

test('pruefeBarcode: Buchstaben, zu kurz, zu lang → verständlicher Fehler', () => {
  const buchstaben = pruefeBarcode('30176A0422003');
  assert.equal(buchstaben.ok, false);
  assert.match(buchstaben.fehler, /nur aus Ziffern/);
  const kurz = pruefeBarcode('1234567');
  assert.equal(kurz.ok, false);
  assert.match(kurz.fehler, /8 bis 14 Ziffern \(diese Nummer hat 7\)/);
  assert.equal(pruefeBarcode('123456789012345').ok, false);
});

test('gleicherBarcode: führende Nullen zählen nicht', () => {
  assert.equal(gleicherBarcode('012345678905', '0012345678905'), true);
  assert.equal(gleicherBarcode('3017620422003', '3017 620422003'), true);
  assert.equal(gleicherBarcode('3017620422003', '3017620422004'), false);
  assert.equal(gleicherBarcode(null, null), false);
  assert.equal(gleicherBarcode('', ''), false);
  assert.equal(gleicherBarcode('0000', null), false);
});

const FOODS = [
  { id: 'hafer', name: 'Haferflocken', barcode: null },
  { id: 'riegel', name: 'Mein Riegel', barcode: '4006040000000' },
  { id: 'alt', name: 'Ohne Feld' }, // altes Lebensmittel ohne barcode-Feld
];

test('findeNachBarcode: findet das Produkt, sonst null', () => {
  assert.equal(findeNachBarcode(FOODS, '4006040000000').id, 'riegel');
  assert.equal(findeNachBarcode(FOODS, '04006040000000').id, 'riegel');
  assert.equal(findeNachBarcode(FOODS, '3017620422003'), null);
  assert.equal(findeNachBarcode([], '4006040000000'), null);
  assert.equal(findeNachBarcode(undefined, '4006040000000'), null);
});

test('offUrl: Adresse wie in PLAN.md, nur der Barcode wird gesendet', () => {
  assert.equal(
    offUrl(' 3017620422003 '),
    'https://world.openfoodfacts.org/api/v2/product/3017620422003.json?fields=product_name,product_name_de,brands,nutriments,serving_quantity',
  );
});

// ===== Antwort von Open Food Facts umwandeln =====

// Echte Antwort (gekürzt) für 3017620422003, abgefragt am 01.12.2026
const NUTELLA = {
  code: '3017620422003',
  product: {
    brands: 'Ferrero, Nutella',
    nutriments: {
      carbohydrates_100g: 57.5, 'energy-kcal_100g': 539, 'energy-kj_100g': 2252, energy_100g: 2252,
      fat_100g: 30.9, proteins_100g: 6.3, sugars_100g: 56.3, salt_100g: 0.107,
    },
    product_name: 'Nutella',
    product_name_de: 'Nutella',
  },
  status: 1,
  status_verbose: 'product found',
};

test('Open Food Facts: vollständige Antwort → alle Werte, nichts fehlt', () => {
  const r = produktAusOpenFoodFacts(NUTELLA, '3017620422003');
  assert.deepEqual(r, {
    gefunden: true,
    werte: {
      name: 'Ferrero Nutella', kcal: 539, protein: 6.3, carbs: 57.5, fat: 30.9, unit: null, barcode: '3017620422003',
    },
    fehlend: [],
  });
});

test('Open Food Facts: die Werte bestehen die Formular-Prüfung mit Quelle „Open Food Facts“', () => {
  const { werte } = produktAusOpenFoodFacts(NUTELLA, '3017620422003');
  const r = pruefeLebensmittel({
    name: werte.name, kcal: String(werte.kcal), protein: String(werte.protein), carbs: String(werte.carbs),
    fat: String(werte.fat), unitName: '', unitGrams: '', barcode: werte.barcode, packung: false, quelle: QUELLE_OFF,
  }, FOODS);
  assert.equal(r.ok, true);
  assert.equal(r.werte.note, 'Open Food Facts');
  assert.equal(r.werte.barcode, '3017620422003');
});

test('Open Food Facts: Marke steht schon im Namen → nicht doppelt', () => {
  const antwort = { status: 1, product: { brands: 'Alpro', product_name: 'Alpro Soja Natur', nutriments: {} } };
  assert.equal(produktAusOpenFoodFacts(antwort, '1').werte.name, 'Alpro Soja Natur');
  const ohneMarke = { status: 1, product: { product_name: '  Tofu   Natur ', nutriments: {} } };
  assert.equal(produktAusOpenFoodFacts(ohneMarke, '1').werte.name, 'Tofu Natur');
});

test('Open Food Facts: deutscher Name wird bevorzugt, langer Name wird gekürzt', () => {
  const antwort = { status: 1, product: { product_name: 'Oat drink', product_name_de: 'Haferdrink', brands: 'Oatly', nutriments: {} } };
  assert.equal(produktAusOpenFoodFacts(antwort, '1').werte.name, 'Oatly Haferdrink');
  const lang = { status: 1, product: { product_name: 'x'.repeat(150), nutriments: {} } };
  assert.equal(produktAusOpenFoodFacts(lang, '1').werte.name.length, 100);
});

test('Open Food Facts: fehlende Werte sind null und werden gemeldet', () => {
  const antwort = {
    status: 1,
    product: { product_name: 'Proteinriegel', nutriments: { 'energy-kcal_100g': 390, proteins_100g: 21.8 } },
  };
  const r = produktAusOpenFoodFacts(antwort, '4006040000000');
  assert.equal(r.gefunden, true);
  assert.equal(r.werte.kcal, 390);
  assert.equal(r.werte.protein, 21.8);
  assert.equal(r.werte.carbs, null);
  assert.equal(r.werte.fat, null);
  assert.deepEqual(r.fehlend, ['carbs', 'fat']);
});

test('Open Food Facts: Produkt ohne Namen und ohne Nährwerte → alles fehlt (echter Fall)', () => {
  // So antwortet Open Food Facts z. B. für 4000000000001: nur ein Name, keine Nährwerte
  const nurName = produktAusOpenFoodFacts({ status: 1, product: { product_name: 'Bootlegger Club' } }, '4000000000001');
  assert.deepEqual(nurName.fehlend, ['kcal', 'protein', 'carbs', 'fat']);
  const garNichts = produktAusOpenFoodFacts({ status: 1, product: {} }, '4000000000001');
  assert.equal(garNichts.gefunden, true);
  assert.deepEqual(garNichts.fehlend, ['name', 'kcal', 'protein', 'carbs', 'fat']);
  assert.equal(garNichts.werte.name, '');
  assert.equal(garNichts.werte.barcode, '4000000000001');
});

test('Open Food Facts: nur Kilojoule → kcal werden umgerechnet', () => {
  const kj = { status: 1, product: { product_name: 'X', nutriments: { 'energy-kj_100g': 2252 } } };
  assert.equal(produktAusOpenFoodFacts(kj, '1').werte.kcal, 538); // 2252 / 4,184 = 538,2
  const energie = { status: 1, product: { product_name: 'X', nutriments: { energy_100g: 418.4 } } };
  assert.equal(produktAusOpenFoodFacts(energie, '1').werte.kcal, 100);
});

test('Open Food Facts: Zahlen als Text, Rundung, unsinnige Werte', () => {
  const antwort = {
    status: 1,
    product: {
      product_name: 'X',
      nutriments: { 'energy-kcal_100g': '120.6', proteins_100g: '14,64', carbohydrates_100g: 1.249, fat_100g: -3 },
    },
  };
  const r = produktAusOpenFoodFacts(antwort, '1');
  assert.equal(r.werte.kcal, 121);
  assert.equal(r.werte.protein, 14.6);
  assert.equal(r.werte.carbs, 1.2);
  assert.equal(r.werte.fat, null); // negativ → fehlt
  assert.deepEqual(r.fehlend, ['fat']);
});

test('Open Food Facts: Portion aus serving_quantity', () => {
  const mit = { status: 1, product: { product_name: 'Riegel', serving_quantity: 55, nutriments: {} } };
  assert.deepEqual(produktAusOpenFoodFacts(mit, '1').werte.unit, { name: 'Portion', grams: 55 });
  const alsText = { status: 1, product: { product_name: 'Riegel', serving_quantity: '45', nutriments: {} } };
  assert.deepEqual(produktAusOpenFoodFacts(alsText, '1').werte.unit, { name: 'Portion', grams: 45 });
  for (const menge of [0, '', 'viel', null, 999999]) {
    const ohne = { status: 1, product: { product_name: 'Riegel', serving_quantity: menge, nutriments: {} } };
    assert.equal(produktAusOpenFoodFacts(ohne, '1').werte.unit, null, String(menge));
  }
});

test('Open Food Facts: nicht gefunden (echte Antwort) und kaputte Antworten', () => {
  // So antwortet Open Food Facts bei einer unbekannten Nummer (zusammen mit HTTP 404)
  const nichtGefunden = { code: '2999999999990', status: 0, status_verbose: 'product not found' };
  assert.deepEqual(produktAusOpenFoodFacts(nichtGefunden, '2999999999990'), { gefunden: false });
  for (const kaputt of [null, undefined, {}, 'Fehler', { status: 1 }, { status: 1, product: null }, { status: 1, product: 'x' }]) {
    assert.deepEqual(produktAusOpenFoodFacts(kaputt, '1'), { gefunden: false }, JSON.stringify(kaputt));
  }
});

// ===== Lebensmittel-Formular mit Barcode =====

function eingabe(aenderungen = {}) {
  return {
    name: 'Neuer Riegel', kcal: '390', protein: '21,8', carbs: '31', fat: '18',
    unitName: '', unitGrams: '', barcode: '', packung: false, ...aenderungen,
  };
}

test('pruefeLebensmittel: Barcode wird bereinigt gespeichert, leer = null', () => {
  assert.equal(pruefeLebensmittel(eingabe({ barcode: ' 3017 6204 22003 ' }), FOODS).werte.barcode, '3017620422003');
  assert.equal(pruefeLebensmittel(eingabe({ barcode: '' }), FOODS).werte.barcode, null);
  assert.equal(pruefeLebensmittel(eingabe({ barcode: undefined }), FOODS).werte.barcode, null);
});

test('pruefeLebensmittel: ungültiger Barcode → Fehler am Feld', () => {
  const r = pruefeLebensmittel(eingabe({ barcode: '12ab' }), FOODS);
  assert.equal(r.ok, false);
  assert.match(r.fehler.barcode, /Ziffern/);
});

test('pruefeLebensmittel: Barcode gehört schon zu einem anderen Produkt → Fehler mit Namen', () => {
  const r = pruefeLebensmittel(eingabe({ barcode: '04006040000000' }), FOODS);
  assert.equal(r.ok, false);
  assert.equal(r.fehler.barcode, 'Dieser Barcode gehört schon zu „Mein Riegel“.');
});

test('pruefeLebensmittel: beim Bearbeiten darf der eigene Barcode bleiben', () => {
  const r = pruefeLebensmittel(eingabe({ name: 'Mein Riegel', barcode: '4006040000000' }), FOODS, 'riegel');
  assert.equal(r.ok, true);
  assert.equal(r.werte.barcode, '4006040000000');
});

test('pruefeLebensmittel: Quelle Open Food Facts bleibt, Haken „von der Packung“ macht „Etikett“ daraus', () => {
  assert.equal(pruefeLebensmittel(eingabe({ quelle: QUELLE_OFF }), FOODS).werte.note, 'Open Food Facts');
  assert.equal(pruefeLebensmittel(eingabe({ quelle: QUELLE_OFF, packung: true }), FOODS).werte.note, 'Etikett');
  assert.equal(pruefeLebensmittel(eingabe({ quelle: 'ca.' }), FOODS).werte.note, 'ca.');
  assert.equal(pruefeLebensmittel(eingabe({ quelle: null }), FOODS).werte.note, 'ca.');
});

// ===== Import von Claude mit Barcode-Spalte (PLAN.md 9.2) =====

const KOPF_MIT_BARCODE = '| Name | kcal | Protein | KH | Fett | Portion | Portion g | Quelle | Barcode |\n|---|---:|---:|---:|---:|---|---:|---|---|\n';

test('Import: Barcode-Spalte wird gelesen (Beispiel aus PLAN.md 9.2 mit Barcode)', () => {
  const text = `# Neue Produkte
<!-- tracker-produkte v1 -->

${KOPF_MIT_BARCODE}| Taifun Tofu Natur | 133 | 14,6 | 1,2 | 8 | | | Etikett | 4012359114106 |
| Vetain Crispy Riegel Peanut | 410 | 22 | 28 | 22 | Riegel | 55 | Etikett | |`;
  const e = leseProdukte(text, FOODS);
  assert.equal(e.ok, true);
  assert.equal(e.zeilen[0].werte.barcode, '4012359114106');
  assert.equal(e.zeilen[0].warnung, '');
  assert.equal(e.zeilen[1].werte.barcode, null);
  assert.equal(e.zeilen[1].warnung, '');
});

test('Import: alte Datei ohne Barcode-Spalte bleibt gültig', () => {
  const text = '| Name | kcal | Protein | KH | Fett | Portion | Portion g | Quelle |\n|---|---|---|---|---|---|---|---|\n| Seitan | 370 | 75 | 14 | 1,9 | | | |';
  const e = leseProdukte(text);
  assert.equal(e.ok, true);
  assert.equal(e.zeilen[0].status, 'neu');
  assert.equal(e.zeilen[0].werte.barcode, null);
});

test('Import: andere Spaltennamen (EAN, GTIN) und unbekannte Spalten', () => {
  const ean = '| Name | kcal | Protein | KH | Fett | EAN | Preis |\n|---|---|---|---|---|---|---|\n| Seitan | 370 | 75 | 14 | 1,9 | 4012359114106 | 2,99 € |';
  assert.equal(leseProdukte(ean).zeilen[0].werte.barcode, '4012359114106');
  const gtin = '| Name | kcal | Protein | KH | Fett | GTIN |\n|---|---|---|---|---|---|\n| Seitan | 370 | 75 | 14 | 1,9 | 40123591 |';
  assert.equal(leseProdukte(gtin).zeilen[0].werte.barcode, '40123591');
});

test('Import: ungültiger Barcode → Warnung, Barcode weggelassen, Zeile bleibt gültig', () => {
  const e = leseProdukte(`${KOPF_MIT_BARCODE}| Seitan | 370 | 75 | 14 | 1,9 | | | | 12345 |`);
  const z = e.zeilen[0];
  assert.equal(z.status, 'neu');
  assert.equal(z.werte.barcode, null);
  assert.match(z.warnung, /Barcode „12345“ ist ungültig/);
});

test('Import: Barcode gehört schon zu einem anderen Produkt → Warnung, weggelassen', () => {
  const e = leseProdukte(`${KOPF_MIT_BARCODE}| Seitan | 370 | 75 | 14 | 1,9 | | | | 4006040000000 |`, FOODS);
  const z = e.zeilen[0];
  assert.equal(z.status, 'neu');
  assert.equal(z.werte.barcode, null);
  assert.match(z.warnung, /gehört schon zu „Mein Riegel“/);
});

test('Import: gleicher Barcode beim selben Produkt (ersetzt) ist in Ordnung', () => {
  const e = leseProdukte(`${KOPF_MIT_BARCODE}| Mein Riegel | 390 | 21,8 | 31 | 18 | | | Etikett | 4006040000000 |`, FOODS);
  const z = e.zeilen[0];
  assert.equal(z.status, 'ersetzt');
  assert.equal(z.werte.barcode, '4006040000000');
  assert.equal(z.warnung, '');
});

test('Import: gleicher Barcode zweimal in der Datei → nur die erste Zeile behält ihn', () => {
  const e = leseProdukte(`${KOPF_MIT_BARCODE}| A | 100 | 10 | 10 | 2 | | | | 4012359114106 |
| B | 100 | 10 | 10 | 2 | | | | 04012359114106 |`);
  assert.equal(e.zeilen[0].werte.barcode, '4012359114106');
  assert.equal(e.zeilen[1].werte.barcode, null);
  assert.match(e.zeilen[1].warnung, /Barcode steht schon in Zeile 1/);
});

test('uebernehmeProdukte: neuer Barcode wird gespeichert, ohne neuen Barcode bleibt der alte', () => {
  const foods = [
    { id: 'riegel', name: 'Mein Riegel', kcal: 1, protein: 0, carbs: 0, fat: 0, unit: null, note: 'ca.', barcode: '4006040000000' },
    { id: 'tofu', name: 'Tofu', kcal: 1, protein: 0, carbs: 0, fat: 0, unit: null, note: 'ca.', barcode: null },
  ];
  const e = leseProdukte(`${KOPF_MIT_BARCODE}| Mein Riegel | 390 | 21,8 | 31 | 18 | | | Etikett | |
| Tofu | 133 | 14,6 | 1,2 | 8 | | | Etikett | 4012359114106 |
| Neu | 100 | 10 | 10 | 2 | | | | 40123591 |`, foods);
  const r = uebernehmeProdukte(foods, e.zeilen);
  assert.equal(r.foods.find((f) => f.id === 'riegel').barcode, '4006040000000');
  assert.equal(r.foods.find((f) => f.id === 'tofu').barcode, '4012359114106');
  assert.equal(r.foods.find((f) => f.name === 'Neu').barcode, '40123591');
  assert.equal(foods[1].barcode, null); // Original unverändert
});
