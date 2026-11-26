// Automatische Tests für js/logic.js – ausführen mit: node --test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { anzahlText, formatZahl } from '../js/logic.js';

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
