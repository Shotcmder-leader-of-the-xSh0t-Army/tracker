// Automatische Tests für Schritt 5 (Rezepte) – ausführen mit: node --test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  aenderePortionen, aktualisiereZuletzt, filtereLebensmittel, formatZahl, neueId, neuerRezeptEintrag,
  portionenText, pruefePortionen, pruefeRezept, rezeptWerte, summeEintraege, tageMitEintrag,
  zuletztMitDaten, zuletztPortionen, PORTIONEN_MAX,
} from '../js/logic.js';
import { STARTLEBENSMITTEL, STARTREZEPTE } from '../js/seed.js';

const oats = STARTREZEPTE.find((r) => r.id === 'overnight-oats');
const curry = STARTREZEPTE.find((r) => r.id === 'kichererbsen-curry');

function ungefaehr(ist, soll, toleranz = 1e-9) {
  assert.ok(Math.abs(ist - soll) <= toleranz, `erwartet ≈ ${soll}, bekommen ${ist}`);
}

// ===== Werte eines Rezepts =====

test('rezeptWerte: Overnight Oats mit Startdaten ≈ 470 kcal, 27,8 g Protein', () => {
  const w = rezeptWerte(oats, STARTLEBENSMITTEL);
  // Haferflocken 60 g + vly 200 g + Kakao 5 g + Nibs 10 g + Sojaflocken 20 g
  ungefaehr(w.summe.kcal, 222 + 86 + 18 + 60 + 84);
  ungefaehr(w.summe.protein, 8.1 + 10 + 1 + 1.3 + 7.4);
  ungefaehr(w.summe.carbs, 35.22 + 0 + 0.55 + 0.5 + 2.4);
  ungefaehr(w.summe.fat, 4.2 + 3.8 + 0.55 + 5.2 + 4.2);
  assert.equal(w.gramm, 295);
  assert.deepEqual(w.fehlend, []);
  // 1 Portion → pro Portion = Summe
  assert.deepEqual(w.proPortion, w.summe);
  // So erscheint es in der App
  assert.equal(formatZahl(w.proPortion.kcal), '470');
  assert.equal(formatZahl(w.proPortion.protein, 1), '27,8');
  assert.equal(formatZahl(w.proPortion.carbs, 1), '38,7');
});

test('rezeptWerte: Rezept für 4 Portionen → pro Portion = Summe / 4', () => {
  const w = rezeptWerte(curry, STARTLEBENSMITTEL);
  assert.equal(curry.portions, 4);
  for (const n of ['kcal', 'protein', 'carbs', 'fat']) ungefaehr(w.proPortion[n], w.summe[n] / 4);
  // Kichererbsen 480 g (576) + Süßkartoffel 500 g (400) + Spinat 200 g (46)
  // + Kokosmilch 400 g (760) + Reis 250 g (875) + Öl 15 g (135)
  ungefaehr(w.summe.kcal, 576 + 400 + 46 + 760 + 875 + 135);
  assert.equal(w.gramm, 1845);
});

test('rezeptWerte: alle Startrezepte finden alle ihre Zutaten', () => {
  for (const r of STARTREZEPTE) {
    assert.deepEqual(rezeptWerte(r, STARTLEBENSMITTEL).fehlend, [], r.name);
  }
});

test('rezeptWerte: fehlende Zutat wird nicht mitgerechnet, aber gemeldet', () => {
  const foods = [{ id: 'a', kcal: 100, protein: 10, carbs: 10, fat: 1 }];
  const r = { portions: 2, ingredients: [{ foodId: 'a', grams: 200 }, { foodId: 'weg', grams: 50 }] };
  const w = rezeptWerte(r, foods);
  assert.equal(w.summe.kcal, 200);
  assert.equal(w.proPortion.kcal, 100);
  assert.equal(w.gramm, 200);
  assert.deepEqual(w.fehlend, ['weg']);
});

test('rezeptWerte: leeres Rezept ergibt 0', () => {
  const w = rezeptWerte({ portions: 1, ingredients: [] }, STARTLEBENSMITTEL);
  assert.deepEqual(w.summe, { kcal: 0, protein: 0, carbs: 0, fat: 0 });
  assert.equal(w.gramm, 0);
});

// ===== Portionen =====

test('pruefePortionen: gültige Eingaben', () => {
  assert.deepEqual(pruefePortionen('1'), { ok: true, portionen: 1 });
  assert.deepEqual(pruefePortionen('0,5'), { ok: true, portionen: 0.5 });
  assert.deepEqual(pruefePortionen('1.5'), { ok: true, portionen: 1.5 });
  assert.deepEqual(pruefePortionen(' 2 '), { ok: true, portionen: 2 });
  assert.equal(pruefePortionen(String(PORTIONEN_MAX)).ok, true);
});

test('pruefePortionen: ungültige Eingaben mit verständlichem Text', () => {
  assert.equal(pruefePortionen('').fehler, 'Bitte die Anzahl Portionen eingeben.');
  assert.equal(pruefePortionen('abc').fehler, 'Das ist keine Zahl.');
  assert.equal(pruefePortionen('0').fehler, 'Bitte mehr als 0 Portionen eingeben.');
  assert.equal(pruefePortionen('-1').fehler, 'Bitte mehr als 0 Portionen eingeben.');
  assert.equal(pruefePortionen('21').fehler, 'Bitte höchstens 20 Portionen eingeben.');
});

test('portionenText: Einzahl, Mehrzahl, Komma', () => {
  assert.equal(portionenText(1), '1 Portion');
  assert.equal(portionenText(2), '2 Portionen');
  assert.equal(portionenText(0.5), '0,5 Portionen');
  assert.equal(portionenText(1.5), '1,5 Portionen');
  assert.equal(portionenText(0.333333), '0,33 Portionen');
});

// ===== Rezept-Formular prüfen =====

const gueltig = {
  name: 'Mein Müsli', portions: '1',
  zutaten: [{ foodId: 'haferflocken', grams: '60' }, { foodId: 'banane', grams: '120,5' }],
};

test('pruefeRezept: gültiges Rezept', () => {
  const e = pruefeRezept(gueltig, STARTREZEPTE);
  assert.equal(e.ok, true);
  assert.deepEqual(e.werte, {
    name: 'Mein Müsli', portions: 1,
    ingredients: [{ foodId: 'haferflocken', grams: 60 }, { foodId: 'banane', grams: 120.5 }],
  });
});

test('pruefeRezept: Name fehlt oder ist doppelt', () => {
  assert.equal(pruefeRezept({ ...gueltig, name: '  ' }).fehler.name, 'Bitte einen Namen eingeben.');
  assert.equal(
    pruefeRezept({ ...gueltig, name: 'overnight  OATS' }, STARTREZEPTE).fehler.name,
    'Es gibt schon ein Rezept mit diesem Namen.',
  );
  // Beim Bearbeiten darf das Rezept seinen eigenen Namen behalten
  assert.equal(pruefeRezept({ ...gueltig, name: 'Overnight Oats' }, STARTREZEPTE, 'overnight-oats').ok, true);
});

test('pruefeRezept: Portionen ungültig', () => {
  assert.equal(pruefeRezept({ ...gueltig, portions: '0' }).fehler.portions, 'Bitte mehr als 0 Portionen eingeben.');
  assert.equal(pruefeRezept({ ...gueltig, portions: '' }).fehler.portions, 'Bitte die Anzahl Portionen eingeben.');
  assert.equal(pruefeRezept({ ...gueltig, portions: '2,5' }).werte.portions, 2.5);
});

test('pruefeRezept: keine Zutaten', () => {
  const e = pruefeRezept({ ...gueltig, zutaten: [] });
  assert.equal(e.ok, false);
  assert.equal(e.fehler.zutatenLeer, 'Bitte mindestens eine Zutat hinzufügen.');
});

test('pruefeRezept: Fehler je Zutat an der richtigen Stelle', () => {
  const e = pruefeRezept({
    ...gueltig,
    zutaten: [
      { foodId: 'a', grams: '50' },
      { foodId: 'b', grams: '' },
      { foodId: 'c', grams: 'x' },
      { foodId: 'd', grams: '0' },
    ],
  });
  assert.equal(e.ok, false);
  assert.deepEqual(e.fehler.zutaten, {
    1: 'Bitte die Menge in Gramm eingeben.',
    2: 'Das ist keine Zahl.',
    3: 'Bitte mehr als 0 g eingeben.',
  });
  assert.equal(e.werte, undefined);
});

test('neueId: Rezept ohne Buchstaben im Namen heißt "rezept"', () => {
  assert.equal(neueId('Mein Müsli', STARTREZEPTE.map((r) => r.id), 'rezept'), 'mein-muesli');
  assert.equal(neueId('Overnight Oats', STARTREZEPTE.map((r) => r.id), 'rezept'), 'overnight-oats-2');
  assert.equal(neueId('???', [], 'rezept'), 'rezept');
});

// ===== Eintragen nach Portionen =====

test('neuerRezeptEintrag: Overnight Oats, 1 Portion', () => {
  const e = neuerRezeptEintrag(oats, STARTLEBENSMITTEL, 1, '07:10', 'e-1');
  const w = rezeptWerte(oats, STARTLEBENSMITTEL);
  assert.equal(e.id, 'e-1');
  assert.equal(e.time, '07:10');
  assert.equal(e.name, 'Overnight Oats');
  assert.equal(e.portions, 1);
  assert.equal(e.grams, 295);
  assert.deepEqual(e.source, { type: 'recipe', id: 'overnight-oats' });
  for (const n of ['kcal', 'protein', 'carbs', 'fat']) ungefaehr(e[n], w.summe[n]);
  assert.equal(formatZahl(e.kcal), '470');
});

test('neuerRezeptEintrag: halbe und doppelte Portion', () => {
  const halb = neuerRezeptEintrag(oats, STARTLEBENSMITTEL, 0.5, '07:10', 'e-1');
  const doppelt = neuerRezeptEintrag(oats, STARTLEBENSMITTEL, 2, '07:10', 'e-2');
  ungefaehr(halb.kcal, 235);
  ungefaehr(doppelt.kcal, 940);
  ungefaehr(halb.grams, 147.5);
  ungefaehr(doppelt.grams, 590);
});

test('neuerRezeptEintrag: Rezept für 4 Portionen, 1 Portion = ein Viertel', () => {
  const e = neuerRezeptEintrag(curry, STARTLEBENSMITTEL, 1, '12:30', 'e-1');
  const w = rezeptWerte(curry, STARTLEBENSMITTEL);
  ungefaehr(e.kcal, w.summe.kcal / 4);
  ungefaehr(e.grams, 1845 / 4);
});

test('neuerRezeptEintrag: Kopie bleibt gleich, wenn sich ein Lebensmittel später ändert', () => {
  const foods = STARTLEBENSMITTEL.map((f) => ({ ...f }));
  const e = neuerRezeptEintrag(oats, foods, 1, '07:10', 'e-1');
  const vorher = e.kcal;
  foods.find((f) => f.id === 'haferflocken').kcal = 999;
  assert.equal(e.kcal, vorher);
  // Das Rezept selbst rechnet dagegen mit dem neuen Wert
  assert.ok(rezeptWerte(oats, foods).summe.kcal > vorher);
});

test('aenderePortionen: rechnet anteilig aus der Kopie', () => {
  const e = neuerRezeptEintrag(oats, STARTLEBENSMITTEL, 1, '07:10', 'e-1');
  const zwei = aenderePortionen(e, 2);
  assert.equal(zwei.portions, 2);
  ungefaehr(zwei.kcal, e.kcal * 2);
  ungefaehr(zwei.protein, e.protein * 2);
  ungefaehr(zwei.grams, 590);
  assert.equal(zwei.id, e.id);
  assert.equal(zwei.time, e.time);
  assert.deepEqual(zwei.source, e.source);
  // Original bleibt unverändert
  assert.equal(e.portions, 1);
  // zurück auf 1 → wieder wie vorher
  const eins = aenderePortionen(zwei, 1);
  ungefaehr(eins.kcal, e.kcal, 1e-9);
});

test('Rezept-Eintrag zählt in der Tagessumme mit', () => {
  const hafer = STARTLEBENSMITTEL.find((f) => f.id === 'haferflocken');
  let days = {};
  days = tageMitEintrag(days, '2026-11-26', neuerRezeptEintrag(oats, STARTLEBENSMITTEL, 1, '07:10', 'e-1'));
  days = tageMitEintrag(days, '2026-11-26', {
    id: 'e-2', time: '10:00', name: 'Haferflocken', grams: 60, kcal: hafer.kcal * 0.6, protein: 0, carbs: 0, fat: 0,
    source: { type: 'food', id: 'haferflocken' },
  });
  ungefaehr(summeEintraege(days['2026-11-26'].entries).kcal, 470 + 222);
});

// ===== Zuletzt gegessen mit Rezepten =====

test('aktualisiereZuletzt: Rezept merkt sich Portionen, Lebensmittel weiter Gramm', () => {
  let r = [];
  r = aktualisiereZuletzt(r, { type: 'food', id: 'haferflocken', grams: 60 });
  r = aktualisiereZuletzt(r, { type: 'recipe', id: 'overnight-oats', portions: 1 });
  r = aktualisiereZuletzt(r, { type: 'recipe', id: 'overnight-oats', portions: 0.5 });
  assert.deepEqual(r, [
    { type: 'recipe', id: 'overnight-oats', portions: 0.5 },
    { type: 'food', id: 'haferflocken', grams: 60 },
  ]);
});

test('aktualisiereZuletzt: Rezept und Lebensmittel mit gleicher id sind verschiedene Einträge', () => {
  let r = [];
  r = aktualisiereZuletzt(r, { type: 'food', id: 'x', grams: 10 });
  r = aktualisiereZuletzt(r, { type: 'recipe', id: 'x', portions: 1 });
  assert.equal(r.length, 2);
});

test('zuletztMitDaten: Rezepte und Lebensmittel gemischt, gelöschte fallen heraus', () => {
  const foods = [{ id: 'a', name: 'A' }];
  const recipes = [{ id: 'r1', name: 'R1' }];
  const recent = [
    { type: 'recipe', id: 'r1', portions: 2 },
    { type: 'recipe', id: 'geloescht', portions: 1 },
    { type: 'food', id: 'a', grams: 60 },
    { type: 'batch', id: 'topf' }, // Töpfe kommen in Schritt 6
  ];
  assert.deepEqual(zuletztMitDaten(recent, foods, recipes), [
    { recipe: recipes[0], portions: 2 },
    { food: foods[0], grams: 60 },
  ]);
  // Ohne Rezeptliste (wie bisher) nur Lebensmittel
  assert.deepEqual(zuletztMitDaten(recent, foods), [{ food: foods[0], grams: 60 }]);
});

test('zuletztPortionen: zuletzt benutzte Portionen oder null', () => {
  const recent = [{ type: 'recipe', id: 'r1', portions: 0.5 }, { type: 'food', id: 'r2', grams: 50 }];
  assert.equal(zuletztPortionen(recent, 'r1'), 0.5);
  assert.equal(zuletztPortionen(recent, 'r2'), null);
  assert.equal(zuletztPortionen(null, 'r1'), null);
});

// ===== Suche =====

test('Suche findet Rezepte, Groß-/Kleinschreibung und Umlaute egal', () => {
  const namen = (suche) => filtereLebensmittel(STARTREZEPTE, suche).map((r) => r.name);
  assert.deepEqual(namen('oats'), ['Overnight Oats']);
  assert.deepEqual(namen('MUSLI'), ['Joghurt-Müsli']);
  assert.deepEqual(namen('muesli'), ['Joghurt-Müsli']);
  assert.deepEqual(namen('rühr'), ['Tofu-Rührei mit Wraps']);
  assert.deepEqual(namen('tofu wraps'), ['BBQ-Tofu-Wraps', 'Tofu-Rührei mit Wraps']);
  assert.equal(namen('').length, STARTREZEPTE.length);
});
