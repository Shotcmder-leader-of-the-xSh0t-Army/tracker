// Prüft die Startdaten aus js/seed.js auf Vollständigkeit und Plausibilität.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { STARTLEBENSMITTEL, STARTREZEPTE } from '../js/seed.js';

test('Startdaten: 57 Lebensmittel und 12 Rezepte', () => {
  assert.equal(STARTLEBENSMITTEL.length, 57);
  assert.equal(STARTREZEPTE.length, 12);
});

test('Startdaten: IDs und Namen sind eindeutig', () => {
  const ids = [...STARTLEBENSMITTEL, ...STARTREZEPTE].map((x) => x.id);
  assert.equal(new Set(ids).size, ids.length);
  const namen = STARTLEBENSMITTEL.map((f) => f.name.toLowerCase());
  assert.equal(new Set(namen).size, namen.length);
});

test('Startdaten: Nährwerte sind plausibel', () => {
  for (const f of STARTLEBENSMITTEL) {
    for (const feld of ['kcal', 'protein', 'carbs', 'fat']) {
      assert.equal(typeof f[feld], 'number', `${f.name}: ${feld} fehlt`);
    }
    assert.ok(f.kcal >= 0 && f.kcal <= 950, `${f.name}: kcal`);
    for (const feld of ['protein', 'carbs', 'fat']) {
      assert.ok(f[feld] >= 0 && f[feld] <= 100, `${f.name}: ${feld}`);
    }
    assert.ok(f.protein + f.carbs + f.fat <= 100, `${f.name}: Makros über 100 g`);
    assert.ok(['ca.', 'Etikett'].includes(f.note), `${f.name}: note`);
    assert.equal(f.barcode, null, `${f.name}: barcode`);
    if (f.unit !== null) {
      assert.ok(f.unit.name && f.unit.grams > 0, `${f.name}: Portion`);
    }
  }
});

test('Startdaten: Stichprobe Haferflocken', () => {
  const hafer = STARTLEBENSMITTEL.find((f) => f.id === 'haferflocken');
  assert.deepEqual(
    { kcal: hafer.kcal, protein: hafer.protein, carbs: hafer.carbs, fat: hafer.fat, note: hafer.note },
    { kcal: 370, protein: 13.5, carbs: 58.7, fat: 7, note: 'ca.' },
  );
});

test('Startdaten: Stichprobe Portionen', () => {
  const portion = (id) => STARTLEBENSMITTEL.find((f) => f.id === id).unit;
  assert.deepEqual(portion('edeka-protein-wraps'), { name: 'Wrap', grams: 40 });
  assert.deepEqual(portion('sportness-riegel-salted-caramel'), { name: 'Riegel', grams: 45 });
  assert.deepEqual(portion('oel'), { name: 'EL', grams: 10 });
  assert.equal(portion('haferflocken'), null);
});

test('Startdaten: jede Rezept-Zutat gibt es als Lebensmittel', () => {
  const ids = new Set(STARTLEBENSMITTEL.map((f) => f.id));
  for (const r of STARTREZEPTE) {
    assert.ok(r.portions >= 1, `${r.name}: Portionen`);
    assert.ok(r.ingredients.length > 0, `${r.name}: keine Zutaten`);
    for (const z of r.ingredients) {
      assert.ok(ids.has(z.foodId), `${r.name}: unbekannte Zutat ${z.foodId}`);
      assert.ok(z.grams > 0, `${r.name}: Menge ${z.foodId}`);
    }
  }
});

test('Startdaten: Stichprobe Kichererbsen-Curry', () => {
  const curry = STARTREZEPTE.find((r) => r.id === 'kichererbsen-curry');
  assert.equal(curry.portions, 4);
  assert.deepEqual(curry.ingredients, [
    { foodId: 'kichererbsen-dose', grams: 480 },
    { foodId: 'suesskartoffel', grams: 500 },
    { foodId: 'spinat', grams: 200 },
    { foodId: 'kokosmilch', grams: 400 },
    { foodId: 'reis-weiss-roh', grams: 250 },
    { foodId: 'oel', grams: 15 },
  ]);
});
