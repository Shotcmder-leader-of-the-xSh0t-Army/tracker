// Prüft js/storage.js mit einem Ersatz-Speicher (statt des Browser-Speichers).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  AKTUELLE_VERSION, Arbeitsspeicher, MIGRATIONEN, lade, migriereBackup, migriereLebensmittelV2, speichere, starte,
} from '../js/storage.js';
import { STARTDATEN } from '../js/seed.js';

// Speicher, der beim Schreiben "voll" meldet (optional nur für bestimmte Schlüssel)
class VollerSpeicher extends Arbeitsspeicher {
  constructor(eintraege, betrifft = () => true) {
    super(eintraege);
    this.betrifft = betrifft;
  }
  setItem(schluessel, wert) {
    if (this.betrifft(schluessel)) {
      const err = new Error('voll');
      err.name = 'QuotaExceededError';
      throw err;
    }
    super.setItem(schluessel, wert);
  }
}

// Speicher, auf den der Browser keinen Zugriff erlaubt
class GesperrterSpeicher extends Arbeitsspeicher {
  getItem() { const e = new Error('gesperrt'); e.name = 'SecurityError'; throw e; }
  setItem() { const e = new Error('gesperrt'); e.name = 'SecurityError'; throw e; }
}

const momentaufnahme = (speicher) => Object.fromEntries(speicher.daten);

test('Erster Start: Startdaten und leere Bereiche werden eingespielt', () => {
  const s = new Arbeitsspeicher();
  const ergebnis = starte(s, STARTDATEN);
  assert.equal(ergebnis.ok, true);
  assert.equal(ergebnis.ersterStart, true);
  assert.equal(s.getItem('tracker.version'), String(AKTUELLE_VERSION));
  assert.equal(lade(s, 'foods').wert.length, 57);
  assert.equal(lade(s, 'recipes').wert.length, 12);
  assert.deepEqual(lade(s, 'batches').wert, []);
  assert.deepEqual(lade(s, 'pots').wert, []);
  assert.deepEqual(lade(s, 'recent').wert, []);
  assert.deepEqual(lade(s, 'days').wert, {});
  assert.equal(lade(s, 'goals').wert, null);
});

test('Zweiter Start: nichts wird erneut eingespielt, auch nicht bei leerer Liste', () => {
  const s = new Arbeitsspeicher();
  starte(s, STARTDATEN);
  speichere(s, 'foods', []); // z. B. alle Lebensmittel gelöscht
  const ergebnis = starte(s, STARTDATEN);
  assert.equal(ergebnis.ok, true);
  assert.equal(ergebnis.ersterStart, false);
  assert.deepEqual(lade(s, 'foods').wert, []);
});

test('Vorhandene Daten ohne Versionsnummer werden nicht überschrieben', () => {
  const eigene = [{ id: 'x', name: 'Mein Produkt' }];
  const s = new Arbeitsspeicher({ 'tracker.foods': JSON.stringify(eigene) });
  const ergebnis = starte(s, STARTDATEN);
  assert.equal(ergebnis.ok, true);
  assert.equal(ergebnis.ersterStart, false);
  assert.deepEqual(lade(s, 'foods').wert, eigene);
  assert.equal(lade(s, 'recipes').wert.length, 12); // fehlender Bereich wird ergänzt
  assert.equal(s.getItem('tracker.version'), String(AKTUELLE_VERSION));
});

test('Speichern und Laden ergibt dieselben Daten', () => {
  const s = new Arbeitsspeicher();
  const tage = { '2026-11-25': { entries: [], training: 'Beine', weight: 84.2, note: '' } };
  assert.deepEqual(speichere(s, 'days', tage), { ok: true });
  assert.deepEqual(lade(s, 'days').wert, tage);
});

test('Speicher voll: verständliche Meldung statt Absturz', () => {
  const s = new VollerSpeicher();
  const ergebnis = speichere(s, 'days', {});
  assert.equal(ergebnis.ok, false);
  assert.match(ergebnis.fehler, /Speicher .* ist voll/);
  const start = starte(new VollerSpeicher(), STARTDATEN);
  assert.equal(start.ok, false);
  assert.match(start.fehler, /voll/);
});

test('Speicher gesperrt (z. B. privates Fenster): verständliche Meldung', () => {
  const s = new GesperrterSpeicher();
  const start = starte(s, STARTDATEN);
  assert.equal(start.ok, false);
  assert.match(start.fehler, /privaten Fenster/);
  const geladen = lade(s, 'foods');
  assert.equal(geladen.ok, false);
  assert.deepEqual(geladen.wert, []);
});

test('Beschädigte Daten: Sicherheitskopie wird angelegt, Original geht nicht verloren', () => {
  const s = new Arbeitsspeicher({ 'tracker.version': '1', 'tracker.foods': '{kaputt' });
  const ergebnis = lade(s, 'foods');
  assert.equal(ergebnis.ok, false);
  assert.deepEqual(ergebnis.wert, []);
  assert.match(ergebnis.fehler, /Sicherheitskopie/);
  const kopien = [...s.daten.entries()].filter(([k]) => k.startsWith('tracker.defekt.foods.'));
  assert.equal(kopien.length, 1);
  assert.equal(kopien[0][1], '{kaputt');
});

test('Beschädigte Daten ohne mögliche Sicherheitskopie werden nie überschrieben', () => {
  const s = new VollerSpeicher(
    { 'tracker.version': '1', 'tracker.foods': '{kaputt' },
    (schluessel) => schluessel.startsWith('tracker.defekt.'),
  );
  const geladen = lade(s, 'foods');
  assert.equal(geladen.ok, false);
  assert.equal(s.getItem('tracker.foods'), '{kaputt');
  const gespeichert = speichere(s, 'foods', []);
  assert.equal(gespeichert.ok, false);
  assert.equal(s.getItem('tracker.foods'), '{kaputt');
});

test('Daten einer neueren App-Version: nichts wird verändert', () => {
  const s = new Arbeitsspeicher({ 'tracker.version': String(AKTUELLE_VERSION + 1), 'tracker.foods': '[]' });
  const vorher = momentaufnahme(s);
  const ergebnis = starte(s, STARTDATEN);
  assert.equal(ergebnis.ok, false);
  assert.equal(ergebnis.nurLesen, true);
  assert.match(ergebnis.fehler, /neueren Version/);
  assert.deepEqual(momentaufnahme(s), vorher);
});

test('Migration: alte Daten werden umgewandelt und Version erhöht', () => {
  const s = new Arbeitsspeicher({
    'tracker.version': '1',
    'tracker.foods': JSON.stringify([{ id: 'a', name: 'Alt' }]),
  });
  const migrationen = {
    1: (sp) => {
      const foods = lade(sp, 'foods').wert.map((f) => ({ ...f, name: `${f.name} (umgewandelt)` }));
      speichere(sp, 'foods', foods);
    },
  };
  const ergebnis = starte(s, STARTDATEN, { aktuelleVersion: 2, migrationen });
  assert.equal(ergebnis.ok, true);
  assert.equal(s.getItem('tracker.version'), '2');
  assert.equal(lade(s, 'foods').wert[0].name, 'Alt (umgewandelt)');
});

test('Migration fehlt: nichts wird verändert', () => {
  const s = new Arbeitsspeicher({ 'tracker.version': '1', 'tracker.foods': '[]' });
  const vorher = momentaufnahme(s);
  const ergebnis = starte(s, STARTDATEN, { aktuelleVersion: 2, migrationen: {} });
  assert.equal(ergebnis.ok, false);
  assert.equal(ergebnis.nurLesen, true);
  assert.deepEqual(momentaufnahme(s), vorher);
});

// ===== Schritt 12: Version 1 → 2 (Barcode-Feld) =====

// Echte Daten wie von Version 1 (ohne barcode)
function datenVersion1() {
  return {
    'tracker.version': '1',
    'tracker.foods': JSON.stringify([
      { id: 'haferflocken', name: 'Haferflocken', kcal: 370, protein: 13.5, carbs: 58.7, fat: 7, unit: null, note: 'ca.' },
      { id: 'riegel', name: 'Mein Riegel', kcal: 390, protein: 21.8, carbs: 31, fat: 18, unit: { name: 'Riegel', grams: 55 }, note: 'Etikett' },
    ]),
    'tracker.recipes': JSON.stringify([{ id: 'oats', name: 'Oats', portions: 1, ingredients: [{ foodId: 'haferflocken', grams: 60 }] }]),
    'tracker.batches': '[]',
    'tracker.pots': JSON.stringify([{ id: 'gross', name: 'Großer Topf', tare: 1240 }]),
    'tracker.goals': JSON.stringify({ kcal: 2600, protein: 160, carbs: 280, fat: 85 }),
    'tracker.days': JSON.stringify({ '2026-11-30': { entries: [{ id: 'e1', time: '08:00', name: 'Haferflocken', grams: 60, kcal: 222, protein: 8.1, carbs: 35.2, fat: 4.2, source: { type: 'food', id: 'haferflocken' } }], training: null, weight: 84.2, note: '' } }),
    'tracker.recent': JSON.stringify([{ type: 'food', id: 'haferflocken', grams: 60 }]),
  };
}

test('Version ist jetzt 2 und es gibt eine Migration von 1 auf 2', () => {
  assert.equal(AKTUELLE_VERSION, 2);
  assert.equal(typeof MIGRATIONEN[1], 'function');
});

test('Migration 1 → 2: jedes Lebensmittel bekommt barcode: null, sonst bleibt alles gleich', () => {
  const alt = datenVersion1();
  const s = new Arbeitsspeicher(alt);
  const ergebnis = starte(s, STARTDATEN);
  assert.equal(ergebnis.ok, true);
  assert.equal(ergebnis.ersterStart, false);
  assert.equal(s.getItem('tracker.version'), '2');

  const vorher = JSON.parse(alt['tracker.foods']);
  assert.deepEqual(lade(s, 'foods').wert, vorher.map((f) => ({ ...f, barcode: null })));
  // Alle anderen Bereiche Zeichen für Zeichen unverändert
  for (const k of ['tracker.recipes', 'tracker.batches', 'tracker.pots', 'tracker.goals', 'tracker.days', 'tracker.recent']) {
    assert.equal(s.getItem(k), alt[k], k);
  }
  // Startdaten werden NICHT eingespielt
  assert.equal(lade(s, 'foods').wert.length, 2);
});

test('Migration 1 → 2: zweiter Start ändert nichts mehr', () => {
  const s = new Arbeitsspeicher(datenVersion1());
  starte(s, STARTDATEN);
  const nachErstem = momentaufnahme(s);
  starte(s, STARTDATEN);
  assert.deepEqual(momentaufnahme(s), nachErstem);
});

test('migriereLebensmittelV2: vorhandener Barcode bleibt, Original wird nicht verändert', () => {
  const foods = [{ id: 'a', name: 'A', barcode: '4006040000000' }, { id: 'b', name: 'B' }];
  const kopie = structuredClone(foods);
  assert.deepEqual(migriereLebensmittelV2(foods), [
    { id: 'a', name: 'A', barcode: '4006040000000' },
    { id: 'b', name: 'B', barcode: null },
  ]);
  assert.deepEqual(foods, kopie);
  assert.deepEqual(migriereLebensmittelV2([]), []);
});

test('Migration 1 → 2: beschädigte Lebensmittel werden nicht überschrieben (Sicherheitskopie bleibt)', () => {
  const s = new Arbeitsspeicher({ 'tracker.version': '1', 'tracker.foods': '{kaputt' });
  starte(s, STARTDATEN);
  const kopien = [...s.daten.keys()].filter((k) => k.startsWith('tracker.defekt.foods'));
  assert.equal(kopien.length, 1);
  assert.equal(s.getItem(kopien[0]), '{kaputt');
});

test('Backup von Version 1 wird beim Einspielen auf Version 2 gebracht', () => {
  const alt = datenVersion1();
  const daten = {
    foods: JSON.parse(alt['tracker.foods']), recipes: JSON.parse(alt['tracker.recipes']), batches: [],
    pots: JSON.parse(alt['tracker.pots']), goals: JSON.parse(alt['tracker.goals']),
    days: JSON.parse(alt['tracker.days']), recent: JSON.parse(alt['tracker.recent']),
  };
  const r = migriereBackup({ version: 1, daten });
  assert.equal(r.ok, true);
  assert.ok(r.daten.foods.every((f) => f.barcode === null));
  assert.deepEqual(r.daten.days, daten.days);
  assert.deepEqual(r.daten.recipes, daten.recipes);
});
