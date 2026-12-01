// Automatische Tests für js/logic.js – ausführen mit: node --test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  anzahlText, filtereLebensmittel, formatZahl, leseZahl, neueId, pruefeLebensmittel,
  rezepteMitLebensmittel, suchText, zahlFuerFeld,
} from '../js/logic.js';
import { STARTLEBENSMITTEL, STARTREZEPTE } from '../js/seed.js';

test('formatZahl: ganze Zahl mit Tausenderpunkt', () => {
  assert.equal(formatZahl(2480), '2.480');
});

test('formatZahl: rundet auf eine Nachkommastelle mit Komma', () => {
  assert.equal(formatZahl(134.884, 1), '134,9');
  assert.equal(formatZahl(8.1, 1), '8,1');
});

test('formatZahl: Null', () => {
  assert.equal(formatZahl(0), '0');
});

test('formatZahl: kcal werden auf ganze Zahl gerundet', () => {
  assert.equal(formatZahl(566.5), '567');
});

test('formatZahl: kein "-0" bei sehr kleinen negativen Werten', () => {
  assert.equal(formatZahl(-0.04, 1), '0,0');
});

test('anzahlText: Einzahl bei 1, sonst Mehrzahl', () => {
  assert.equal(anzahlText(1, 'Rezept', 'Rezepte'), '1 Rezept');
  assert.equal(anzahlText(12, 'Rezept', 'Rezepte'), '12 Rezepte');
  assert.equal(anzahlText(0, 'Tag', 'Tage'), '0 Tage');
  assert.equal(anzahlText(1234, 'Tag', 'Tage'), '1.234 Tage');
});

// ===== Zahlen lesen und für Felder schreiben =====

test('leseZahl: Komma und Punkt als Dezimalzeichen', () => {
  assert.equal(leseZahl('14,6'), 14.6);
  assert.equal(leseZahl('14.6'), 14.6);
  assert.equal(leseZahl(' 7 '), 7);
  assert.equal(leseZahl('0,5'), 0.5);
  assert.equal(leseZahl(',5'), 0.5);
  assert.equal(leseZahl('0.500'), 0.5);
});

test('leseZahl: Tausenderpunkt', () => {
  assert.equal(leseZahl('1.234'), 1234);
  assert.equal(leseZahl('1.234,5'), 1234.5);
  assert.equal(leseZahl('12.345.678'), 12345678);
});

test('leseZahl: leer oder unlesbar ergibt null', () => {
  assert.equal(leseZahl(''), null);
  assert.equal(leseZahl('   '), null);
  assert.equal(leseZahl(undefined), null);
  assert.equal(leseZahl('abc'), null);
  assert.equal(leseZahl('12a'), null);
  assert.equal(leseZahl('1,2,3'), null);
  assert.equal(leseZahl('.'), null);
});

test('leseZahl: negative Zahlen werden gelesen (die Prüfung lehnt sie ab)', () => {
  assert.equal(leseZahl('-3'), -3);
});

test('zahlFuerFeld: Komma, kein Tausenderpunkt, keine überflüssigen Nullen', () => {
  assert.equal(zahlFuerFeld(14.6), '14,6');
  assert.equal(zahlFuerFeld(1234), '1234');
  assert.equal(zahlFuerFeld(7), '7');
  assert.equal(zahlFuerFeld(0), '0');
  assert.equal(zahlFuerFeld(null), '');
});

test('zahlFuerFeld und leseZahl passen zusammen', () => {
  for (const wert of [0, 0.2, 1.9, 13.5, 58.7, 370, 900, 21.8]) {
    assert.equal(leseZahl(zahlFuerFeld(wert)), wert);
  }
});

// ===== Suche =====

test('suchText: Groß-/Kleinschreibung, Umlaute und ß egal', () => {
  assert.equal(suchText('Brötchen'), suchText('brotchen'));
  assert.equal(suchText('Brötchen'), suchText('BROETCHEN'));
  assert.equal(suchText('Süßkartoffel'), suchText('suesskartoffel'));
  assert.equal(suchText('Süßkartoffel'), suchText('sußkartoffel'));
});

test('filtereLebensmittel: findet mit und ohne Umlaute', () => {
  const treffer = filtereLebensmittel(STARTLEBENSMITTEL, 'brotchen').map((f) => f.name);
  assert.deepEqual(treffer, ['Edeka Protein Brötchen']);
  const kuerbis = filtereLebensmittel(STARTLEBENSMITTEL, 'KUERBIS').map((f) => f.name);
  assert.deepEqual(kuerbis, ['Kürbiskerne']);
});

test('filtereLebensmittel: mehrere Wörter in beliebiger Reihenfolge', () => {
  const treffer = filtereLebensmittel(STARTLEBENSMITTEL, 'riegel koro').map((f) => f.name);
  assert.deepEqual(treffer, ['KoRo Proteinriegel Schoko Brownie']);
});

test('filtereLebensmittel: leere Suche zeigt alle, alphabetisch', () => {
  const alle = filtereLebensmittel(STARTLEBENSMITTEL, '  ');
  assert.equal(alle.length, STARTLEBENSMITTEL.length);
  const namen = alle.map((f) => f.name);
  assert.deepEqual(namen, [...namen].sort((a, b) => a.localeCompare(b, 'de', { sensitivity: 'base' })));
  assert.equal(namen[0], 'Ahornsirup');
});

test('filtereLebensmittel: Ö wird wie O einsortiert, nicht ans Ende', () => {
  const namen = filtereLebensmittel(STARTLEBENSMITTEL, '').map((f) => f.name);
  const oel = namen.indexOf('Öl (Raps / Oliven / Sesam)');
  assert.ok(oel < namen.indexOf('Pesto vegan (Glas)'));
  assert.ok(oel > namen.indexOf('Linsennudeln (roh)'));
});

test('filtereLebensmittel: verändert die Originalliste nicht', () => {
  const vorher = STARTLEBENSMITTEL.map((f) => f.id);
  filtereLebensmittel(STARTLEBENSMITTEL, '');
  assert.deepEqual(STARTLEBENSMITTEL.map((f) => f.id), vorher);
});

test('filtereLebensmittel: nichts gefunden', () => {
  assert.deepEqual(filtereLebensmittel(STARTLEBENSMITTEL, 'Schnitzel vom Schwein'), []);
});

// ===== Kennung für neue Lebensmittel =====

test('neueId: Kurzname im Stil der Startdaten', () => {
  assert.equal(neueId('Taifun Tofu Natur', []), 'taifun-tofu-natur');
  assert.equal(neueId('Kürbiskerne', []), 'kuerbiskerne');
  assert.equal(neueId('Süßkartoffel', []), 'suesskartoffel');
  assert.equal(neueId('Öl (Raps / Oliven)', []), 'oel-raps-oliven');
  assert.equal(neueId('KoRo Soja Crispies 60 %', []), 'koro-soja-crispies-60');
});

test('neueId: vergebene Kennung bekommt -2, -3 …', () => {
  assert.equal(neueId('Tofu natur', ['tofu-natur']), 'tofu-natur-2');
  assert.equal(neueId('Tofu natur', ['tofu-natur', 'tofu-natur-2']), 'tofu-natur-3');
});

test('neueId: Name ohne Buchstaben', () => {
  assert.equal(neueId('???', []), 'lebensmittel');
  assert.equal(neueId('???', ['lebensmittel']), 'lebensmittel-2');
});

// ===== Löschsperre =====

test('rezepteMitLebensmittel: Haferflocken stecken in Overnight Oats', () => {
  const namen = rezepteMitLebensmittel(STARTREZEPTE, 'haferflocken').map((r) => r.name);
  assert.deepEqual(namen, ['Overnight Oats']);
});

test('rezepteMitLebensmittel: Tofu natur steckt in mehreren Rezepten', () => {
  const namen = rezepteMitLebensmittel(STARTREZEPTE, 'tofu-natur').map((r) => r.name);
  assert.deepEqual(namen, [
    'Quinoa mit Tofu & Brokkoli', 'Pesto-Nudeln mit Tofu', 'BBQ-Tofu-Wraps', 'Tofu-Rührei mit Wraps',
  ]);
});

test('rezepteMitLebensmittel: unbenutztes Lebensmittel ist frei', () => {
  assert.deepEqual(rezepteMitLebensmittel(STARTREZEPTE, 'chiasamen'), []);
  assert.deepEqual(rezepteMitLebensmittel([], 'haferflocken'), []);
});

// ===== Formular prüfen =====

// Gültige Eingabe wie aus dem Formular (alles Texte)
function eingabe(aenderungen = {}) {
  return {
    name: 'Taifun Tofu Natur', kcal: '133', protein: '14,6', carbs: '1,2', fat: '8',
    unitName: '', unitGrams: '', packung: true, ...aenderungen,
  };
}

test('pruefeLebensmittel: gültige Eingabe ergibt fertige Werte', () => {
  const r = pruefeLebensmittel(eingabe(), STARTLEBENSMITTEL);
  assert.equal(r.ok, true);
  assert.deepEqual(r.werte, {
    name: 'Taifun Tofu Natur', kcal: 133, protein: 14.6, carbs: 1.2, fat: 8, unit: null, barcode: null, note: 'Etikett',
  });
});

test('pruefeLebensmittel: Schalter aus → "ca."', () => {
  const r = pruefeLebensmittel(eingabe({ packung: false }), []);
  assert.equal(r.werte.note, 'ca.');
});

test('pruefeLebensmittel: Name wird von Leerzeichen befreit', () => {
  const r = pruefeLebensmittel(eingabe({ name: '  Taifun   Tofu  ' }), []);
  assert.equal(r.werte.name, 'Taifun Tofu');
});

test('pruefeLebensmittel: Name fehlt', () => {
  const r = pruefeLebensmittel(eingabe({ name: '   ' }), []);
  assert.equal(r.ok, false);
  assert.ok(r.fehler.name);
});

test('pruefeLebensmittel: doppelter Name (Groß-/Kleinschreibung egal)', () => {
  const r = pruefeLebensmittel(eingabe({ name: 'tofu NATUR' }), STARTLEBENSMITTEL);
  assert.equal(r.ok, false);
  assert.match(r.fehler.name, /schon/);
});

test('pruefeLebensmittel: beim Bearbeiten darf der eigene Name bleiben', () => {
  const r = pruefeLebensmittel(eingabe({ name: 'Tofu natur' }), STARTLEBENSMITTEL, 'tofu-natur');
  assert.equal(r.ok, true);
});

test('pruefeLebensmittel: leere, unlesbare und negative Zahlen', () => {
  const r = pruefeLebensmittel(eingabe({ kcal: '', protein: 'viel', carbs: '-1' }), []);
  assert.equal(r.ok, false);
  assert.ok(r.fehler.kcal);
  assert.ok(r.fehler.protein);
  assert.ok(r.fehler.carbs);
  assert.equal(r.fehler.fat, undefined);
});

test('pruefeLebensmittel: 0 ist erlaubt', () => {
  const r = pruefeLebensmittel(eingabe({ protein: '0', carbs: '0', fat: '0', kcal: '0' }), []);
  assert.equal(r.ok, true);
});

test('pruefeLebensmittel: Grenzen 950 kcal und 100 g', () => {
  assert.equal(pruefeLebensmittel(eingabe({ kcal: '950', protein: '0', carbs: '0', fat: '100' }), []).ok, true);
  assert.ok(pruefeLebensmittel(eingabe({ kcal: '951' }), []).fehler.kcal);
  assert.ok(pruefeLebensmittel(eingabe({ kcal: '1.234' }), []).fehler.kcal);
  assert.ok(pruefeLebensmittel(eingabe({ fat: '100,5' }), []).fehler.fat);
});

test('pruefeLebensmittel: Makros zusammen über 100 g', () => {
  const r = pruefeLebensmittel(eingabe({ protein: '60', carbs: '30', fat: '20' }), []);
  assert.equal(r.ok, false);
  assert.ok(r.fehler.makros);
  // genau 100 g ist erlaubt (z. B. Öl)
  assert.equal(pruefeLebensmittel(eingabe({ kcal: '900', protein: '0', carbs: '0', fat: '100' }), []).ok, true);
});

test('pruefeLebensmittel: Portion mit Name und Gramm', () => {
  const r = pruefeLebensmittel(eingabe({ unitName: ' Riegel ', unitGrams: '55' }), []);
  assert.deepEqual(r.werte.unit, { name: 'Riegel', grams: 55 });
  const komma = pruefeLebensmittel(eingabe({ unitName: 'EL', unitGrams: '7,5' }), []);
  assert.deepEqual(komma.werte.unit, { name: 'EL', grams: 7.5 });
});

test('pruefeLebensmittel: Portion nur halb ausgefüllt', () => {
  assert.ok(pruefeLebensmittel(eingabe({ unitName: 'Riegel' }), []).fehler.unitGrams);
  assert.ok(pruefeLebensmittel(eingabe({ unitGrams: '55' }), []).fehler.unitName);
  assert.ok(pruefeLebensmittel(eingabe({ unitName: 'Riegel', unitGrams: '0' }), []).fehler.unitGrams);
  assert.ok(pruefeLebensmittel(eingabe({ unitName: 'Riegel', unitGrams: 'x' }), []).fehler.unitGrams);
});

test('pruefeLebensmittel: alle Startdaten bestehen die Prüfung', () => {
  for (const f of STARTLEBENSMITTEL) {
    const r = pruefeLebensmittel({
      name: f.name,
      kcal: zahlFuerFeld(f.kcal), protein: zahlFuerFeld(f.protein),
      carbs: zahlFuerFeld(f.carbs), fat: zahlFuerFeld(f.fat),
      unitName: f.unit?.name ?? '', unitGrams: f.unit ? zahlFuerFeld(f.unit.grams) : '',
      packung: f.note === 'Etikett',
    }, STARTLEBENSMITTEL, f.id);
    assert.equal(r.ok, true, `${f.name}: ${JSON.stringify(r.fehler)}`);
    assert.deepEqual({ ...r.werte }, {
      name: f.name, kcal: f.kcal, protein: f.protein, carbs: f.carbs, fat: f.fat, unit: f.unit, barcode: null, note: f.note,
    });
  }
});
