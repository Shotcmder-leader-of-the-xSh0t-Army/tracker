// Automatische Tests für Schritt 7 (Tagesziele) – ausführen mit: node --test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  hatZiele, naehrwerteFuer, pruefeZiele, zielFortschritt, zielRestText, zielWert, zielZahl, zieleText,
} from '../js/logic.js';
import { STARTLEBENSMITTEL } from '../js/seed.js';

const NB = ' '; // festes Leerzeichen zwischen Zahl und Einheit

function ungefaehr(ist, soll, toleranz = 1e-9) {
  assert.ok(Math.abs(ist - soll) <= toleranz, `erwartet ≈ ${soll}, bekommen ${ist}`);
}

// ===== Ziele prüfen =====

test('pruefeZiele: alle vier Ziele, Komma und Punkt', () => {
  const e = pruefeZiele({ kcal: '2600', protein: '160', carbs: '280,5', fat: '85.5' });
  assert.equal(e.ok, true);
  assert.deepEqual(e.werte, { kcal: 2600, protein: 160, carbs: 280.5, fat: 85.5 });
});

test('pruefeZiele: Tausenderpunkt bei kcal', () => {
  assert.equal(pruefeZiele({ kcal: '2.600' }).werte.kcal, 2600);
});

test('pruefeZiele: einzelne Felder leer = kein Ziel für diesen Wert', () => {
  const e = pruefeZiele({ kcal: '2600', protein: '160', carbs: '', fat: '  ' });
  assert.equal(e.ok, true);
  assert.deepEqual(e.werte, { kcal: 2600, protein: 160, carbs: null, fat: null });
});

test('pruefeZiele: alle leer → keine Ziele (null)', () => {
  const e = pruefeZiele({ kcal: '', protein: '', carbs: '', fat: '' });
  assert.equal(e.ok, true);
  assert.equal(e.werte, null);
  assert.equal(pruefeZiele({}).werte, null);
});

test('pruefeZiele: Fehler je Feld', () => {
  const e = pruefeZiele({ kcal: 'abc', protein: '0', carbs: '-5', fat: '1000' });
  assert.equal(e.ok, false);
  assert.equal(e.werte, undefined);
  assert.equal(e.fehler.kcal, 'Das ist keine Zahl.');
  assert.match(e.fehler.protein, /mehr als 0/);
  assert.match(e.fehler.carbs, /mehr als 0/);
  assert.match(e.fehler.fat, /weniger als 1\.000 g/);
});

test('pruefeZiele: kcal ab 10.000 ist ein Tippfehler', () => {
  assert.match(pruefeZiele({ kcal: '26000' }).fehler.kcal, /weniger als 10\.000 kcal/);
  assert.equal(pruefeZiele({ kcal: '9999' }).ok, true);
});

// ===== Gesetzte Ziele erkennen =====

test('zielWert und hatZiele', () => {
  assert.equal(hatZiele(null), false);
  assert.equal(hatZiele(undefined), false);
  assert.equal(hatZiele({ kcal: null, protein: null, carbs: null, fat: null }), false);
  assert.equal(hatZiele({ kcal: null, protein: 160, carbs: null, fat: null }), true);
  assert.equal(zielWert({ kcal: 2600 }, 'kcal'), 2600);
  assert.equal(zielWert({ kcal: 2600 }, 'protein'), null);
  assert.equal(zielWert({ kcal: 0 }, 'kcal'), null);
  assert.equal(zielWert({ kcal: '2600' }, 'kcal'), null); // kaputte Daten zählen nicht als Ziel
  assert.equal(zielWert(null, 'kcal'), null);
});

// ===== Fortschritt =====

test('Rechenbeispiel: 1.370 von 2.600 kcal → Balken ≈ 52,7 %, „noch 1.230 kcal“', () => {
  const f = zielFortschritt(1370, 2600);
  ungefaehr(f.anteil, 1370 / 2600);
  assert.equal(Math.round(f.anteil * 1000) / 10, 52.7);
  assert.equal(f.rest, 1230);
  assert.equal(f.ueber, false);
  assert.equal(zielRestText(1370, 2600, 0, 'kcal'), `noch 1.230${NB}kcal`);
});

test('Rechenbeispiel: 2.920 von 2.600 kcal → Balken voll, neutral „+320 kcal“', () => {
  const f = zielFortschritt(2920, 2600);
  assert.equal(f.anteil, 1);
  assert.equal(f.rest, -320);
  assert.equal(f.ueber, true);
  assert.equal(zielRestText(2920, 2600, 0, 'kcal'), `+320${NB}kcal`);
});

test('Fortschritt: genau am Ziel, nichts gegessen, kein Ziel', () => {
  const genau = zielFortschritt(2600, 2600);
  assert.equal(genau.anteil, 1);
  assert.equal(genau.ueber, false);
  assert.equal(zielRestText(2600, 2600, 0, 'kcal'), `noch 0${NB}kcal`);
  assert.equal(zielFortschritt(0, 2600).anteil, 0);
  assert.equal(zielFortschritt(500, null), null);
  assert.equal(zielFortschritt(500, 0), null);
});

test('Rest-Text rechnet mit dem angezeigten Wert, damit Ist + Rest = Ziel aufgeht', () => {
  // 1.369,5 kcal wird als „1.370“ angezeigt → Rest muss 1.230 sein, nicht 1.231
  assert.equal(zielRestText(1369.5, 2600, 0, 'kcal'), `noch 1.230${NB}kcal`);
  // Makros mit einer Nachkommastelle
  assert.equal(zielRestText(8.1, 160, 1, 'g'), `noch 151,9${NB}g`);
  assert.equal(zielRestText(172.04, 160, 1, 'g'), `+12,0${NB}g`);
  // knapp darüber, aber gerundet genau am Ziel → kein „+0“
  assert.equal(zielRestText(2600.3, 2600, 0, 'kcal'), `noch 0${NB}kcal`);
});

test('Testablauf für den Nutzer: Haferflocken 60 g bei Zielen 2.600 / 160 / 280 / 85', () => {
  const hafer = STARTLEBENSMITTEL.find((f) => f.id === 'haferflocken');
  const w = naehrwerteFuer(hafer, 60); // 222 kcal, 8,1 g Protein, 35,2 g KH, 4,2 g Fett
  assert.equal(zielRestText(w.kcal, 2600, 0, 'kcal'), `noch 2.378${NB}kcal`);
  assert.equal(zielRestText(w.protein, 160, 1, 'g'), `noch 151,9${NB}g`);
  assert.equal(zielRestText(w.carbs, 280, 1, 'g'), `noch 244,8${NB}g`);
  assert.equal(zielRestText(w.fat, 85, 1, 'g'), `noch 80,8${NB}g`);
});

// ===== Anzeige der Ziele =====

test('zielZahl: höchstens eine Nachkommastelle, ohne überflüssige Null', () => {
  assert.equal(zielZahl(2600), '2.600');
  assert.equal(zielZahl(160), '160');
  assert.equal(zielZahl(85.5), '85,5');
  assert.equal(zielZahl(85.25), '85,3');
});

test('zieleText: nur gesetzte Ziele, in fester Reihenfolge', () => {
  assert.equal(
    zieleText({ kcal: 2600, protein: 160, carbs: 280, fat: 85 }),
    `2.600${NB}kcal · 160${NB}g Protein · 280${NB}g KH · 85${NB}g Fett`,
  );
  assert.equal(zieleText({ kcal: 2600, protein: 160, carbs: null, fat: 85.5 }),
    `2.600${NB}kcal · 160${NB}g Protein · 85,5${NB}g Fett`);
  assert.equal(zieleText(null), '');
});
