// Automatische Tests für Schritt 6 (Topf-Rechner) – ausführen mit: node --test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  aendereGramm, aktualisiereZuletzt, filtereLebensmittel, formatZahl, gekochtText, neuerTopf,
  neuerTopfEintrag, offeneToepfe, pro100Aus, pruefeFertigGewicht, pruefeKochen, pruefeTopf,
  rezeptWerte, summeEintraege, tageMitEintrag, toepfeMitLeerem, zuletztMitDaten, GEWICHT_MAX,
} from '../js/logic.js';
import { STARTLEBENSMITTEL, STARTREZEPTE } from '../js/seed.js';

const curry = STARTREZEPTE.find((r) => r.id === 'kichererbsen-curry');

function ungefaehr(ist, soll, toleranz = 1e-9) {
  assert.ok(Math.abs(ist - soll) <= toleranz, `erwartet ≈ ${soll}, bekommen ${ist}`);
}

// Ein Topf wie im Rechenbeispiel aus PLAN.md Abschnitt 4
function beispielTopf(extra = {}) {
  const totals = { kcal: 2900, protein: 100, carbs: 360, fat: 110 };
  return {
    id: 'kichererbsen-curry-2026-11-25', name: 'Kichererbsen-Curry', date: '2026-11-25',
    totals, cookedWeight: 2150, per100: pro100Aus(totals, 2150), open: true, ...extra,
  };
}

// ===== Rechenbeispiel aus PLAN.md =====

test('PLAN-Beispiel: 2.900 kcal, 2.150 g netto → 134,9 kcal pro 100 g → 420 g ≈ 567 kcal', () => {
  const per100 = pro100Aus({ kcal: 2900, protein: 0, carbs: 0, fat: 0 }, 2150);
  assert.equal(formatZahl(per100.kcal, 1), '134,9');
  const teller = neuerTopfEintrag(beispielTopf(), 420, '12:30', 'e-1');
  assert.equal(formatZahl(teller.kcal), '567');
  ungefaehr(teller.kcal, 2900 / 2150 * 420); // intern ungerundet
});

test('PLAN-Beispiel komplett über pruefeKochen mit Topf-Leergewicht', () => {
  // 2.900 kcal aus Öl (900 kcal pro 100 g)
  const foods = [{ id: 'oel', name: 'Öl', kcal: 900, protein: 0, carbs: 0, fat: 100 }];
  const e = pruefeKochen({
    name: 'Kichererbsen-Curry',
    zutaten: [{ foodId: 'oel', grams: String(2900 / 9) }],
    gewicht: '3390', tare: 1240, // 3.390 g mit Topf − 1.240 g Topf = 2.150 g
  }, foods);
  assert.equal(e.ok, true);
  assert.equal(e.werte.cookedWeight, 2150);
  ungefaehr(e.werte.totals.kcal, 2900, 1e-6);
  assert.equal(formatZahl(e.werte.per100.kcal, 1), '134,9');
  const batch = neuerTopf(e.werte, '2026-11-25');
  assert.equal(formatZahl(neuerTopfEintrag(batch, 420, '12:30', 'e-1').kcal), '567');
});

// ===== Gewicht des fertigen Essens =====

test('pruefeFertigGewicht: mit Topf wird das Leergewicht abgezogen', () => {
  assert.deepEqual(pruefeFertigGewicht('3390', 1240), { ok: true, netto: 2150 });
  assert.deepEqual(pruefeFertigGewicht('3.390', 1240), { ok: true, netto: 2150 }); // Tausenderpunkt
  assert.deepEqual(pruefeFertigGewicht('3390,5', 1240), { ok: true, netto: 2150.5 });
});

test('pruefeFertigGewicht: Nettogewicht direkt', () => {
  assert.deepEqual(pruefeFertigGewicht('2150', null), { ok: true, netto: 2150 });
  assert.deepEqual(pruefeFertigGewicht(' 2150 '), { ok: true, netto: 2150 });
});

test('pruefeFertigGewicht: nicht schwerer als der leere Topf → Fehler', () => {
  for (const text of ['1240', '1000']) {
    const p = pruefeFertigGewicht(text, 1240);
    assert.equal(p.ok, false);
    assert.match(p.fehler, /Leergewicht des Topfs \(1\.240 g\)/);
  }
});

test('pruefeFertigGewicht: leer, unlesbar, 0, negativ, zu groß', () => {
  assert.equal(pruefeFertigGewicht('').fehler, 'Bitte das Gewicht in Gramm eingeben.');
  assert.equal(pruefeFertigGewicht('abc').fehler, 'Das ist keine Zahl.');
  assert.equal(pruefeFertigGewicht('0').fehler, 'Bitte mehr als 0 g eingeben.');
  assert.equal(pruefeFertigGewicht('-5').fehler, 'Bitte mehr als 0 g eingeben.');
  assert.equal(pruefeFertigGewicht(String(GEWICHT_MAX + 1)).ok, false);
  assert.equal(pruefeFertigGewicht(String(GEWICHT_MAX)).ok, true);
});

// ===== Topf-Rechner prüfen =====

const curryEingabe = () => ({
  name: 'Kichererbsen-Curry',
  zutaten: curry.ingredients.map((z) => ({ foodId: z.foodId, grams: String(z.grams) })),
  gewicht: '2150',
  tare: null,
});

test('pruefeKochen: Kichererbsen-Curry aus den Startdaten', () => {
  const e = pruefeKochen(curryEingabe(), STARTLEBENSMITTEL);
  assert.equal(e.ok, true);
  const { summe } = rezeptWerte(curry, STARTLEBENSMITTEL);
  // Kichererbsen 576 + Süßkartoffel 400 + Spinat 46 + Kokosmilch 760 + Reis 875 + Öl 135 = 2.792 kcal
  ungefaehr(e.werte.totals.kcal, 2792);
  assert.deepEqual(e.werte.totals, summe);
  assert.equal(e.werte.cookedWeight, 2150);
  ungefaehr(e.werte.per100.kcal, 2792 / 2150 * 100);
  ungefaehr(e.werte.per100.protein, summe.protein / 2150 * 100);
  assert.deepEqual(e.werte.ingredients, curry.ingredients);
  assert.equal(e.werte.name, 'Kichererbsen-Curry');
});

test('pruefeKochen: geänderte Mengen zählen, nicht die Rezept-Standardmengen', () => {
  const eingabe = curryEingabe();
  eingabe.zutaten[4].grams = '300'; // mehr Reis
  const e = pruefeKochen(eingabe, STARTLEBENSMITTEL);
  ungefaehr(e.werte.totals.kcal, 2792 + 50 * 3.5);
  assert.equal(e.werte.ingredients[4].grams, 300);
});

test('pruefeKochen: Name fehlt, keine Zutaten, Gewicht fehlt', () => {
  const e = pruefeKochen({ name: '  ', zutaten: [], gewicht: '', tare: null }, STARTLEBENSMITTEL);
  assert.equal(e.ok, false);
  assert.equal(e.fehler.name, 'Bitte einen Namen eingeben.');
  assert.equal(e.fehler.zutatenLeer, 'Bitte mindestens eine Zutat hinzufügen.');
  assert.equal(e.fehler.gewicht, 'Bitte das Gewicht in Gramm eingeben.');
  assert.equal(e.werte, undefined);
});

test('pruefeKochen: falsche Gramm und gelöschtes Lebensmittel werden je Zutat gemeldet', () => {
  const eingabe = curryEingabe();
  eingabe.zutaten[1].grams = '';
  eingabe.zutaten.push({ foodId: 'gibt-es-nicht', grams: '100' });
  const e = pruefeKochen(eingabe, STARTLEBENSMITTEL);
  assert.equal(e.ok, false);
  assert.deepEqual(Object.keys(e.fehler.zutaten), ['1', '6']);
  assert.match(e.fehler.zutaten[6], /gibt es nicht mehr/);
});

test('pruefeKochen: Gewicht kleiner als Leergewicht → Fehler am Gewicht', () => {
  const e = pruefeKochen({ ...curryEingabe(), gewicht: '900', tare: 1240 }, STARTLEBENSMITTEL);
  assert.equal(e.ok, false);
  assert.match(e.fehler.gewicht, /Leergewicht/);
});

test('pruefeKochen: über 950 kcal pro 100 g → wohl Tippfehler beim Gewicht', () => {
  const e = pruefeKochen({ ...curryEingabe(), gewicht: '215' }, STARTLEBENSMITTEL); // 215 statt 2150
  assert.equal(e.ok, false);
  assert.match(e.fehler.gewicht, /mehr als reines Öl/);
});

test('pruefeKochen: Name wird von Leerzeichen befreit', () => {
  const e = pruefeKochen({ ...curryEingabe(), name: '  Curry   scharf ' }, STARTLEBENSMITTEL);
  assert.equal(e.werte.name, 'Curry scharf');
});

// ===== Offene Töpfe =====

test('neuerTopf: offener Topf mit Datum, Summen und Werten pro 100 g', () => {
  const e = pruefeKochen(curryEingabe(), STARTLEBENSMITTEL);
  const batch = neuerTopf(e.werte, '2026-11-25', []);
  assert.equal(batch.id, 'kichererbsen-curry-2026-11-25');
  assert.equal(batch.name, 'Kichererbsen-Curry');
  assert.equal(batch.date, '2026-11-25');
  assert.equal(batch.cookedWeight, 2150);
  assert.equal(batch.open, true);
  assert.deepEqual(batch.totals, e.werte.totals);
  assert.deepEqual(batch.per100, e.werte.per100);
  assert.deepEqual(Object.keys(batch).sort(),
    ['cookedWeight', 'date', 'id', 'name', 'open', 'per100', 'totals']); // genau das Datenmodell
});

test('neuerTopf: am selben Tag zweimal gekocht → eigene Kennung', () => {
  const e = pruefeKochen(curryEingabe(), STARTLEBENSMITTEL);
  const batch = neuerTopf(e.werte, '2026-11-25', ['kichererbsen-curry-2026-11-25']);
  assert.equal(batch.id, 'kichererbsen-curry-2026-11-25-2');
});

test('offeneToepfe: nur offene, zuletzt gekochte zuerst, Original unverändert', () => {
  const batches = [
    beispielTopf({ id: 'a', date: '2026-11-20' }),
    beispielTopf({ id: 'b', date: '2026-11-25' }),
    beispielTopf({ id: 'c', date: '2026-11-24', open: false }),
    beispielTopf({ id: 'd', date: '2026-11-25' }),
  ];
  const kopie = structuredClone(batches);
  assert.deepEqual(offeneToepfe(batches).map((b) => b.id), ['d', 'b', 'a']);
  assert.deepEqual(batches, kopie);
  assert.deepEqual(offeneToepfe(null), []);
});

test('toepfeMitLeerem: "Topf leer" schließt nur diesen Topf, nichts wird gelöscht', () => {
  const batches = [beispielTopf({ id: 'a' }), beispielTopf({ id: 'b' })];
  const neu = toepfeMitLeerem(batches, 'a');
  assert.equal(neu.length, 2);
  assert.equal(neu[0].open, false);
  assert.equal(neu[1].open, true);
  assert.equal(batches[0].open, true); // Original unverändert
  assert.deepEqual(offeneToepfe(neu).map((b) => b.id), ['b']);
});

test('Suche findet offene Töpfe (Groß-/Kleinschreibung egal)', () => {
  const offen = offeneToepfe([beispielTopf(), beispielTopf({ id: 'x', name: 'Linsensuppe' })]);
  assert.deepEqual(filtereLebensmittel(offen, 'curry').map((b) => b.name), ['Kichererbsen-Curry']);
});

// ===== Teller eintragen =====

test('neuerTopfEintrag: Kopie der Werte mit Quelle "batch"', () => {
  const batch = beispielTopf();
  const entry = neuerTopfEintrag(batch, 420, '12:30', 'e-1');
  assert.equal(entry.name, 'Kichererbsen-Curry');
  assert.equal(entry.grams, 420);
  assert.equal(entry.time, '12:30');
  assert.deepEqual(entry.source, { type: 'batch', id: batch.id });
  ungefaehr(entry.protein, 100 / 2150 * 420);
  ungefaehr(entry.carbs, 360 / 2150 * 420);
  ungefaehr(entry.fat, 110 / 2150 * 420);
  assert.equal(entry.portions, undefined); // wird in Gramm geändert, nicht in Portionen
});

test('Teller-Eintrag ändern: Gramm halbieren halbiert die Werte', () => {
  const entry = neuerTopfEintrag(beispielTopf(), 420, '12:30', 'e-1');
  const neu = aendereGramm(entry, 210);
  ungefaehr(neu.kcal, entry.kcal / 2);
  assert.deepEqual(neu.source, entry.source);
});

test('Reste an Folgetagen: derselbe Topf an zwei Tagen eingetragen', () => {
  const batch = beispielTopf();
  let days = {};
  days = tageMitEintrag(days, '2026-11-25', neuerTopfEintrag(batch, 420, '12:30', 'e-1'));
  days = tageMitEintrag(days, '2026-11-26', neuerTopfEintrag(batch, 380, '13:00', 'e-2'));
  assert.equal(formatZahl(summeEintraege(days['2026-11-25'].entries).kcal), '567');
  assert.equal(formatZahl(summeEintraege(days['2026-11-26'].entries).kcal), formatZahl(2900 / 2150 * 380));
});

test('Topf leer: schon eingetragene Teller bleiben unverändert', () => {
  const batch = beispielTopf();
  const entry = neuerTopfEintrag(batch, 420, '12:30', 'e-1');
  const vorher = structuredClone(entry);
  toepfeMitLeerem([batch], batch.id);
  assert.deepEqual(entry, vorher);
});

test('zuletztMitDaten: Töpfe erscheinen nicht unter "Zuletzt gegessen"', () => {
  const recent = aktualisiereZuletzt([], { type: 'batch', id: 'x', grams: 400 });
  assert.deepEqual(zuletztMitDaten(recent, STARTLEBENSMITTEL, STARTREZEPTE), []);
});

// ===== Anzeige =====

test('gekochtText: heute, gestern, Datum, anderes Jahr', () => {
  assert.equal(gekochtText('2026-11-29', '2026-11-29'), 'heute gekocht');
  assert.equal(gekochtText('2026-11-28', '2026-11-29'), 'gestern gekocht');
  assert.equal(gekochtText('2026-11-25', '2026-11-29'), 'gekocht am 25.11.');
  assert.equal(gekochtText('2026-12-31', '2027-01-01'), 'gestern gekocht');
  assert.equal(gekochtText('2026-12-30', '2027-01-01'), 'gekocht am 30.12.2026');
});

// ===== Töpfe mit Leergewicht =====

test('pruefeTopf: gültige Eingabe', () => {
  assert.deepEqual(pruefeTopf({ name: ' Großer  Topf ', tare: '1240' }),
    { ok: true, fehler: {}, werte: { name: 'Großer Topf', tare: 1240 } });
  assert.equal(pruefeTopf({ name: 'Pfanne', tare: '1.240,5' }).werte.tare, 1240.5);
});

test('pruefeTopf: Name fehlt oder doppelt, beim Bearbeiten darf er bleiben', () => {
  const vorhandene = [{ id: 'grosser-topf', name: 'Großer Topf', tare: 1240 }];
  assert.equal(pruefeTopf({ name: '', tare: '500' }).fehler.name, 'Bitte einen Namen eingeben.');
  assert.match(pruefeTopf({ name: 'großer topf', tare: '500' }, vorhandene).fehler.name, /schon einen Topf/);
  assert.equal(pruefeTopf({ name: 'Großer Topf', tare: '1300' }, vorhandene, 'grosser-topf').ok, true);
});

test('pruefeTopf: Leergewicht leer, unlesbar, 0, zu groß', () => {
  assert.equal(pruefeTopf({ name: 'T', tare: '' }).fehler.tare, 'Bitte das Leergewicht in Gramm eingeben.');
  assert.equal(pruefeTopf({ name: 'T', tare: 'x' }).fehler.tare, 'Das ist keine Zahl.');
  assert.equal(pruefeTopf({ name: 'T', tare: '0' }).fehler.tare, 'Bitte mehr als 0 g eingeben.');
  assert.equal(pruefeTopf({ name: 'T', tare: String(GEWICHT_MAX) }).ok, false);
});
