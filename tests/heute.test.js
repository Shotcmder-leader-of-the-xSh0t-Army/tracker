// Automatische Tests für Schritt 4 (Heute-Ansicht und Eintragen) – ausführen mit: node --test
// Deutsche Zeitzone, damit die Tests zu Sommer-/Winterzeit überall gleich laufen.
process.env.TZ = 'Europe/Berlin';

import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  aendereGramm, aktualisiereZuletzt, datumAnzeige, datumsSchluessel, eintraegeSortiert, eintragsId,
  formatZahl, grammText, naehrwerteFuer, neuerEintrag, portionsKnoepfe, pruefeGramm, summeEintraege,
  tageMitEintrag, tageMitGeaendertemEintrag, tageOhneEintrag, uhrzeit, verschiebeTag,
  zuletztGramm, zuletztMitDaten, ZULETZT_MAX,
} from '../js/logic.js';
import { STARTLEBENSMITTEL } from '../js/seed.js';

const hafer = STARTLEBENSMITTEL.find((f) => f.name === 'Haferflocken');
const vetain = STARTLEBENSMITTEL.find((f) => f.name.startsWith('Vetain'));

// Rundung wie in der Anzeige: kcal ganze Zahl, Makros eine Nachkommastelle
function angezeigt(w) {
  return {
    kcal: formatZahl(w.kcal), protein: formatZahl(w.protein, 1),
    carbs: formatZahl(w.carbs, 1), fat: formatZahl(w.fat, 1),
  };
}

// ===== Nährwerte =====

test('naehrwerteFuer: Haferflocken 60 g (Beispiel aus PLAN.md Schritt 4)', () => {
  const w = naehrwerteFuer(hafer, 60);
  assert.deepEqual(angezeigt(w), { kcal: '222', protein: '8,1', carbs: '35,2', fat: '4,2' });
  assert.ok(Math.abs(w.carbs - 35.22) < 1e-9, 'intern wird genau gerechnet');
});

test('naehrwerteFuer: 100 g = Werte pro 100 g, 0 g = nichts', () => {
  const w = naehrwerteFuer(hafer, 100);
  assert.equal(w.kcal, 370);
  assert.equal(w.protein, 13.5);
  assert.deepEqual(naehrwerteFuer(hafer, 0), { kcal: 0, protein: 0, carbs: 0, fat: 0 });
});

test('summeEintraege: zählt alle vier Werte zusammen', () => {
  const a = neuerEintrag(hafer, 60, '07:00', 'a');
  const b = neuerEintrag(vetain, 55, '15:00', 'b');
  const s = summeEintraege([a, b]);
  // Vetain 55 g: 214,5 kcal, 11,99 P, 17,05 KH, 9,9 F
  assert.ok(Math.abs(s.kcal - (222 + 214.5)) < 1e-9);
  assert.equal(formatZahl(s.kcal), '437'); // 436,5 → gerundet 437
  assert.equal(formatZahl(s.protein, 1), '20,1');
  assert.deepEqual(summeEintraege([]), { kcal: 0, protein: 0, carbs: 0, fat: 0 });
  assert.deepEqual(summeEintraege(undefined), { kcal: 0, protein: 0, carbs: 0, fat: 0 });
});

test('grammText: ganze Zahl ohne Komma, sonst eine Nachkommastelle', () => {
  assert.equal(grammText(60), '60 g');
  assert.equal(grammText(60.5), '60,5 g');
  assert.equal(grammText(1500), '1.500 g');
  assert.equal(grammText(59.99), '60 g');
});

// ===== Gramm-Eingabe =====

test('pruefeGramm: gültige Eingaben', () => {
  assert.deepEqual(pruefeGramm('60'), { ok: true, gramm: 60 });
  assert.deepEqual(pruefeGramm('60,5'), { ok: true, gramm: 60.5 });
  assert.deepEqual(pruefeGramm(' 60.5 '), { ok: true, gramm: 60.5 });
  assert.deepEqual(pruefeGramm('5000'), { ok: true, gramm: 5000 });
});

test('pruefeGramm: ungültige Eingaben mit verständlichem Grund', () => {
  assert.equal(pruefeGramm('').ok, false);
  assert.equal(pruefeGramm('0').fehler, 'Bitte mehr als 0 g eingeben.');
  assert.equal(pruefeGramm('-5').fehler, 'Bitte mehr als 0 g eingeben.');
  assert.equal(pruefeGramm('abc').fehler, 'Das ist keine Zahl.');
  assert.equal(pruefeGramm('5001').fehler, 'Bitte höchstens 5.000 g eingeben.');
});

// ===== Portions-Schnellknöpfe =====

test('portionsKnoepfe: 1 und 2 Riegel', () => {
  assert.deepEqual(portionsKnoepfe(vetain), [
    { text: '1 Riegel (55 g)', gramm: 55 },
    { text: '2 Riegel (110 g)', gramm: 110 },
  ]);
});

test('portionsKnoepfe: Mehrzahl für Scheibe, Wrap, EL', () => {
  const name = (unit) => portionsKnoepfe({ unit })[1].text;
  assert.equal(name({ name: 'Scheibe', grams: 50 }), '2 Scheiben (100 g)');
  assert.equal(name({ name: 'Wrap', grams: 40 }), '2 Wraps (80 g)');
  assert.equal(name({ name: 'EL', grams: 15 }), '2 EL (30 g)');
  assert.equal(name({ name: 'Stück', grams: 120 }), '2 Stück (240 g)');
});

test('portionsKnoepfe: ohne Portion keine Knöpfe', () => {
  assert.deepEqual(portionsKnoepfe(hafer), []);
  assert.deepEqual(portionsKnoepfe({ unit: null }), []);
});

// ===== Einträge =====

test('neuerEintrag: Format wie im Datenmodell, mit Kopie der Werte', () => {
  const e = neuerEintrag(hafer, 60, '07:10', 'e-1');
  assert.deepEqual(Object.keys(e).sort(),
    ['carbs', 'fat', 'grams', 'id', 'kcal', 'name', 'protein', 'source', 'time']);
  assert.equal(e.name, 'Haferflocken');
  assert.equal(e.time, '07:10');
  assert.equal(e.grams, 60);
  assert.equal(e.kcal, 222);
  assert.deepEqual(e.source, { type: 'food', id: hafer.id });
});

test('neuerEintrag: spätere Änderung am Lebensmittel ändert den Eintrag nicht', () => {
  const food = { ...hafer };
  const e = neuerEintrag(food, 60, '07:10', 'e-1');
  food.kcal = 999;
  food.name = 'Anders';
  assert.equal(e.kcal, 222);
  assert.equal(e.name, 'Haferflocken');
});

test('aendereGramm: rechnet anteilig aus der gespeicherten Kopie', () => {
  const e = neuerEintrag(hafer, 60, '07:10', 'e-1');
  const neu = aendereGramm(e, 90);
  assert.equal(neu.grams, 90);
  assert.ok(Math.abs(neu.kcal - 333) < 1e-9);
  assert.ok(Math.abs(neu.protein - 12.15) < 1e-9);
  assert.equal(neu.id, 'e-1');
  assert.equal(neu.time, '07:10');
  assert.equal(e.grams, 60, 'Original bleibt unverändert');
  // Hin und zurück ergibt wieder die alten Werte
  assert.ok(Math.abs(aendereGramm(neu, 60).kcal - 222) < 1e-9);
});

test('eintragsId: eindeutig, auch bei gleicher Zeit', () => {
  const a = eintragsId(1764150000000, []);
  const b = eintragsId(1764150000000, [a]);
  const c = eintragsId(1764150000000, [a, b]);
  assert.match(a, /^e-[a-z0-9]+$/);
  assert.equal(new Set([a, b, c]).size, 3);
});

test('eintraegeSortiert: nach Uhrzeit, Original bleibt', () => {
  const day = { entries: [{ id: 'b', time: '12:30' }, { id: 'a', time: '07:10' }, { id: 'c', time: '12:30' }] };
  assert.deepEqual(eintraegeSortiert(day).map((e) => e.id), ['a', 'b', 'c']);
  assert.equal(day.entries[0].id, 'b');
  assert.deepEqual(eintraegeSortiert(undefined), []);
});

// ===== Tage =====

test('tageMitEintrag: legt neuen Tag an, alte Daten bleiben unverändert', () => {
  const days = {};
  const e = neuerEintrag(hafer, 60, '07:10', 'e-1');
  const neu = tageMitEintrag(days, '2026-11-26', e);
  assert.deepEqual(neu['2026-11-26'], { entries: [e], training: null, weight: null, note: '' });
  assert.deepEqual(days, {}, 'Original unverändert');
});

test('tageMitEintrag: hängt an bestehenden Tag an und behält Tagesinfos', () => {
  const days = { '2026-11-26': { entries: [{ id: 'a' }], training: 'Beine', weight: 84.2, note: 'x' } };
  const neu = tageMitEintrag(days, '2026-11-26', { id: 'b' });
  assert.deepEqual(neu['2026-11-26'].entries.map((e) => e.id), ['a', 'b']);
  assert.equal(neu['2026-11-26'].training, 'Beine');
  assert.equal(neu['2026-11-26'].weight, 84.2);
  assert.equal(days['2026-11-26'].entries.length, 1, 'Original unverändert');
});

test('tageMitGeaendertemEintrag: ersetzt nur den passenden Eintrag', () => {
  const days = { '2026-11-26': { entries: [{ id: 'a', grams: 60 }, { id: 'b', grams: 30 }], training: null, weight: null, note: '' } };
  const neu = tageMitGeaendertemEintrag(days, '2026-11-26', { id: 'a', grams: 90 });
  assert.deepEqual(neu['2026-11-26'].entries, [{ id: 'a', grams: 90 }, { id: 'b', grams: 30 }]);
  assert.equal(days['2026-11-26'].entries[0].grams, 60, 'Original unverändert');
});

test('tageOhneEintrag: entfernt Eintrag, leerer Tag ohne Infos verschwindet', () => {
  const days = {
    '2026-11-25': { entries: [{ id: 'x' }], training: null, weight: null, note: '' },
    '2026-11-26': { entries: [{ id: 'a' }, { id: 'b' }], training: null, weight: null, note: '' },
  };
  const ohneA = tageOhneEintrag(days, '2026-11-26', 'a');
  assert.deepEqual(ohneA['2026-11-26'].entries, [{ id: 'b' }]);
  const ohneX = tageOhneEintrag(days, '2026-11-25', 'x');
  assert.equal('2026-11-25' in ohneX, false);
  assert.ok('2026-11-26' in ohneX, 'andere Tage bleiben');
  assert.equal(days['2026-11-25'].entries.length, 1, 'Original unverändert');
});

test('tageOhneEintrag: leerer Tag mit Training/Gewicht/Notiz bleibt erhalten', () => {
  for (const info of [{ training: '' }, { training: 'Beine' }, { weight: 84.2 }, { note: 'krank' }]) {
    const days = { '2026-11-26': { entries: [{ id: 'a' }], training: null, weight: null, note: '', ...info } };
    const neu = tageOhneEintrag(days, '2026-11-26', 'a');
    assert.deepEqual(neu['2026-11-26'].entries, [], JSON.stringify(info));
  }
});

// ===== Zuletzt gegessen =====

test('aktualisiereZuletzt: Neuestes vorne, Doppelte entfernt, Menge aktualisiert', () => {
  let r = [];
  r = aktualisiereZuletzt(r, { type: 'food', id: 'a', grams: 60 });
  r = aktualisiereZuletzt(r, { type: 'food', id: 'b', grams: 30 });
  r = aktualisiereZuletzt(r, { type: 'food', id: 'a', grams: 80 });
  assert.deepEqual(r, [
    { type: 'food', id: 'a', grams: 80 },
    { type: 'food', id: 'b', grams: 30 },
  ]);
});

test('aktualisiereZuletzt: höchstens 12 Einträge', () => {
  let r = [];
  for (let i = 1; i <= 15; i++) r = aktualisiereZuletzt(r, { type: 'food', id: `f${i}`, grams: i });
  assert.equal(ZULETZT_MAX, 12);
  assert.equal(r.length, 12);
  assert.equal(r[0].id, 'f15');
  assert.equal(r[11].id, 'f4');
});

test('aktualisiereZuletzt: verträgt kaputte Daten', () => {
  assert.deepEqual(aktualisiereZuletzt(null, { type: 'food', id: 'a', grams: 1 }), [{ type: 'food', id: 'a', grams: 1 }]);
  assert.equal(aktualisiereZuletzt([null, 'x'], { type: 'food', id: 'a', grams: 1 }).length, 3);
});

test('zuletztMitDaten: gelöschte Lebensmittel fallen heraus, Reihenfolge bleibt', () => {
  const foods = [{ id: 'a', name: 'A' }, { id: 'c', name: 'C' }];
  const recent = [
    { type: 'food', id: 'c', grams: 30 },
    { type: 'food', id: 'b', grams: 20 }, // gelöscht
    { type: 'recipe', id: 'a', grams: 1 }, // kommt erst in Schritt 5
    { type: 'food', id: 'a', grams: 60 },
  ];
  assert.deepEqual(zuletztMitDaten(recent, foods), [
    { food: foods[1], grams: 30 },
    { food: foods[0], grams: 60 },
  ]);
  assert.deepEqual(zuletztMitDaten(null, foods), []);
});

test('zuletztGramm: zuletzt benutzte Menge oder null', () => {
  const recent = [{ type: 'food', id: 'a', grams: 60 }];
  assert.equal(zuletztGramm(recent, 'a'), 60);
  assert.equal(zuletztGramm(recent, 'b'), null);
  assert.equal(zuletztGramm(null, 'a'), null);
});

// ===== Datum und Uhrzeit =====

test('datumsSchluessel: nach Ortszeit, auch kurz nach Mitternacht', () => {
  assert.equal(datumsSchluessel(new Date(2026, 10, 26, 12, 0)), '2026-11-26');
  // 00:30 Uhr deutscher Zeit ist in UTC noch der Vortag – der Schlüssel muss trotzdem stimmen
  assert.equal(datumsSchluessel(new Date(2026, 10, 26, 0, 30)), '2026-11-26');
  assert.equal(datumsSchluessel(new Date(2026, 0, 5, 23, 59)), '2026-01-05');
});

test('verschiebeTag: Monats- und Jahreswechsel, Schaltjahr', () => {
  assert.equal(verschiebeTag('2026-11-26', 1), '2026-11-27');
  assert.equal(verschiebeTag('2026-11-26', -1), '2026-11-25');
  assert.equal(verschiebeTag('2026-11-30', 1), '2026-12-01');
  assert.equal(verschiebeTag('2026-12-31', 1), '2027-01-01');
  assert.equal(verschiebeTag('2027-01-01', -1), '2026-12-31');
  assert.equal(verschiebeTag('2028-02-28', 1), '2028-02-29');
  assert.equal(verschiebeTag('2026-02-28', 1), '2026-03-01');
});

test('verschiebeTag: Sommer- und Winterzeit verschieben nichts', () => {
  assert.equal(verschiebeTag('2026-03-29', 1), '2026-03-30');
  assert.equal(verschiebeTag('2026-03-30', -1), '2026-03-29');
  assert.equal(verschiebeTag('2026-10-25', 1), '2026-10-26');
  assert.equal(verschiebeTag('2026-10-26', -1), '2026-10-25');
  // 400 Tage hin und zurück landen wieder am selben Tag
  let tag = '2026-01-01';
  for (let i = 0; i < 400; i++) tag = verschiebeTag(tag, 1);
  for (let i = 0; i < 400; i++) tag = verschiebeTag(tag, -1);
  assert.equal(tag, '2026-01-01');
});

test('datumAnzeige: Heute, Gestern, Morgen und Wochentag', () => {
  const heute = '2026-11-26';
  assert.deepEqual(datumAnzeige('2026-11-26', heute), { titel: 'Heute', datum: 'Do, 26.11.2026' });
  assert.deepEqual(datumAnzeige('2026-11-25', heute), { titel: 'Gestern', datum: 'Mi, 25.11.2026' });
  assert.deepEqual(datumAnzeige('2026-11-27', heute), { titel: 'Morgen', datum: 'Fr, 27.11.2026' });
  assert.deepEqual(datumAnzeige('2026-11-24', heute), { titel: '', datum: 'Di, 24.11.2026' });
  assert.deepEqual(datumAnzeige('2026-03-01', heute), { titel: '', datum: 'So, 01.03.2026' });
});

test('uhrzeit: immer zweistellig', () => {
  assert.equal(uhrzeit(new Date(2026, 10, 26, 7, 5)), '07:05');
  assert.equal(uhrzeit(new Date(2026, 10, 26, 23, 59)), '23:59');
  assert.equal(uhrzeit(new Date(2026, 10, 26, 0, 0)), '00:00');
});
