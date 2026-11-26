// Prüft js/storage.js mit einem Ersatz-Speicher (statt des Browser-Speichers).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Arbeitsspeicher, lade, speichere, starte } from '../js/storage.js';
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
  assert.equal(s.getItem('tracker.version'), '1');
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
  assert.equal(s.getItem('tracker.version'), '1');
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
  const s = new Arbeitsspeicher({ 'tracker.version': '2', 'tracker.foods': '[]' });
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
