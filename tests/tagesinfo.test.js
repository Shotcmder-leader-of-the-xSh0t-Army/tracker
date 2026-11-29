// Automatische Tests für Schritt 9 (Tagesinfo: Training, Gewicht, Notiz) – ausführen mit: node --test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  gewichtText, hatTagesinfo, pruefeTagesinfo, tageMitEintrag, tageMitTagesinfo, tageOhneEintrag, tagesinfoText,
} from '../js/logic.js';

// ----- Eingaben prüfen -----

test('pruefeTagesinfo: Training mit Beschreibung, Gewicht mit Komma, Notiz', () => {
  const e = pruefeTagesinfo({ training: true, beschreibung: '  Beine  ', gewicht: '84,2', notiz: ' krank ' });
  assert.equal(e.ok, true);
  assert.deepEqual(e.werte, { training: 'Beine', weight: 84.2, note: 'krank' });
});

test('pruefeTagesinfo: Training ohne Beschreibung → leerer Text (nicht null)', () => {
  const e = pruefeTagesinfo({ training: true, beschreibung: '', gewicht: '', notiz: '' });
  assert.deepEqual(e.werte, { training: '', weight: null, note: '' });
});

test('pruefeTagesinfo: Ruhetag ignoriert eine Beschreibung', () => {
  const e = pruefeTagesinfo({ training: false, beschreibung: 'Beine', gewicht: '', notiz: '' });
  assert.deepEqual(e.werte, { training: null, weight: null, note: '' });
});

test('pruefeTagesinfo: Gewicht mit Punkt und mit "kg"', () => {
  assert.equal(pruefeTagesinfo({ gewicht: '84.2' }).werte.weight, 84.2);
  assert.equal(pruefeTagesinfo({ gewicht: '84,2 kg' }).werte.weight, 84.2);
  assert.equal(pruefeTagesinfo({ gewicht: '84kg' }).werte.weight, 84);
});

test('pruefeTagesinfo: unsinniges Gewicht → Fehler', () => {
  assert.equal(pruefeTagesinfo({ gewicht: 'viel' }).fehler.gewicht, 'Das ist keine Zahl.');
  assert.match(pruefeTagesinfo({ gewicht: '8,42' }).fehler.gewicht, /20 bis 400 kg/);
  assert.match(pruefeTagesinfo({ gewicht: '842' }).fehler.gewicht, /20 bis 400 kg/);
  assert.equal(pruefeTagesinfo({ gewicht: '842' }).ok, false);
  assert.equal(pruefeTagesinfo({ gewicht: '20' }).ok, true);
  assert.equal(pruefeTagesinfo({ gewicht: '400' }).ok, true);
});

test('pruefeTagesinfo: Notiz einzeilig, zu lang → Fehler', () => {
  assert.equal(pruefeTagesinfo({ notiz: 'auswärts\ngegessen,   geschätzt' }).werte.note, 'auswärts gegessen, geschätzt');
  assert.match(pruefeTagesinfo({ notiz: 'x'.repeat(201) }).fehler.notiz, /200 Zeichen/);
  assert.equal(pruefeTagesinfo({ notiz: 'x'.repeat(200) }).ok, true);
  assert.match(pruefeTagesinfo({ training: true, beschreibung: 'x'.repeat(61) }).fehler.beschreibung, /60 Zeichen/);
});

// ----- Speichern im Tag -----

const eintrag = { id: 'e1', time: '08:00', name: 'Haferflocken', grams: 60, kcal: 222, protein: 8.1, carbs: 35.2, fat: 4.2, source: { type: 'food', id: 'haferflocken' } };

test('tageMitTagesinfo: legt einen neuen Tag nur mit Info an', () => {
  const days = tageMitTagesinfo({}, '2026-11-20', { training: null, weight: null, note: 'auswärts' });
  assert.deepEqual(days, { '2026-11-20': { entries: [], training: null, weight: null, note: 'auswärts' } });
});

test('tageMitTagesinfo: Einträge bleiben erhalten, andere Tage unverändert', () => {
  const vorher = tageMitEintrag({ '2026-11-19': { entries: [eintrag], training: null, weight: null, note: '' } }, '2026-11-20', eintrag);
  const nachher = tageMitTagesinfo(vorher, '2026-11-20', { training: 'Beine', weight: 84.2, note: '' });
  assert.deepEqual(nachher['2026-11-20'].entries, [eintrag]);
  assert.equal(nachher['2026-11-20'].training, 'Beine');
  assert.equal(nachher['2026-11-20'].weight, 84.2);
  assert.equal(nachher['2026-11-19'], vorher['2026-11-19']);
  assert.notEqual(nachher, vorher); // neue Sammlung, alte bleibt unverändert
  assert.equal(vorher['2026-11-20'].training, null);
});

test('tageMitTagesinfo: alles leer und keine Einträge → Tag verschwindet', () => {
  const vorher = { '2026-11-20': { entries: [], training: 'Beine', weight: null, note: '' } };
  const nachher = tageMitTagesinfo(vorher, '2026-11-20', { training: null, weight: null, note: '' });
  assert.deepEqual(nachher, {});
  assert.ok(vorher['2026-11-20']); // Original unverändert
});

test('tageMitTagesinfo: alles leer, aber Einträge → Tag bleibt', () => {
  const vorher = { '2026-11-20': { entries: [eintrag], training: 'Beine', weight: 80, note: 'x' } };
  const nachher = tageMitTagesinfo(vorher, '2026-11-20', { training: null, weight: null, note: '' });
  assert.deepEqual(nachher['2026-11-20'], { entries: [eintrag], training: null, weight: null, note: '' });
});

test('Training ohne Beschreibung zählt als Tagesinfo – letzter Eintrag gelöscht → Tag bleibt', () => {
  let days = tageMitTagesinfo({}, '2026-11-20', { training: '', weight: null, note: '' });
  days = tageMitEintrag(days, '2026-11-20', eintrag);
  days = tageOhneEintrag(days, '2026-11-20', 'e1');
  assert.deepEqual(days['2026-11-20'], { entries: [], training: '', weight: null, note: '' });
});

test('hatTagesinfo', () => {
  assert.equal(hatTagesinfo(undefined), false);
  assert.equal(hatTagesinfo({ entries: [eintrag], training: null, weight: null, note: '' }), false);
  assert.equal(hatTagesinfo({ training: '' }), true);
  assert.equal(hatTagesinfo({ training: null, weight: 80 }), true);
  assert.equal(hatTagesinfo({ training: null, weight: null, note: 'krank' }), true);
});

// ----- Anzeige -----

test('tagesinfoText: Zeile für die Heute-Seite', () => {
  assert.equal(tagesinfoText(undefined), 'Ruhetag');
  assert.equal(tagesinfoText({ training: null, weight: null, note: '' }), 'Ruhetag');
  assert.equal(tagesinfoText({ training: '', weight: null, note: '' }), 'Training');
  assert.equal(tagesinfoText({ training: 'Beine', weight: 84.2, note: 'krank' }), 'Training: Beine · 84,2 kg · krank');
  assert.equal(tagesinfoText({ training: null, weight: 84, note: '' }), 'Ruhetag · 84,0 kg');
});

test('gewichtText', () => {
  assert.equal(gewichtText(84.25), '84,3 kg');
  assert.equal(gewichtText(100), '100,0 kg');
});
