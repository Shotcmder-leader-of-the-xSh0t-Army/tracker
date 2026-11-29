// Automatische Tests für Schritt 8 (Backup) – ausführen mit: node --test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  BACKUP_FORMAT, backupDateiname, backupText, backupUebersicht, backupZeitText, erstelleBackup,
  pruefeBackup, uebersichtText,
} from '../js/logic.js';
import {
  AKTUELLE_VERSION, Arbeitsspeicher, BEREICHE, VERSION_SCHLUESSEL, VOR_IMPORT_SCHLUESSEL,
  ersetzeAlles, lade, migriereBackup, starte,
} from '../js/storage.js';
import { STARTDATEN } from '../js/seed.js';

// Beispieldaten wie nach ein paar Tagen Nutzung
function beispielDaten() {
  return {
    foods: [
      { id: 'haferflocken', name: 'Haferflocken', kcal: 370, protein: 13.5, carbs: 58.7, fat: 7, unit: null, note: 'ca.' },
      { id: 'tofu-natur', name: 'Tofu natur', kcal: 140, protein: 15, carbs: 1.5, fat: 8.5, unit: null, note: 'ca.' },
    ],
    recipes: [{ id: 'oats', name: 'Overnight Oats', portions: 1, ingredients: [{ foodId: 'haferflocken', grams: 60 }] }],
    batches: [
      { id: 'curry', name: 'Kichererbsen-Curry', date: '2026-11-25', open: true, cookedWeight: 2150,
        totals: { kcal: 2900, protein: 100, carbs: 300, fat: 120 }, per100: { kcal: 134.9, protein: 4.7, carbs: 14, fat: 5.6 } },
      { id: 'linsen', name: 'Linsensuppe', date: '2026-11-20', open: false, cookedWeight: 1800,
        totals: { kcal: 2000, protein: 110, carbs: 250, fat: 40 }, per100: { kcal: 111, protein: 6.1, carbs: 13.9, fat: 2.2 } },
    ],
    pots: [{ id: 'gross', name: 'Großer Topf', tare: 1240 }],
    goals: { kcal: 2600, protein: 160, carbs: null, fat: null },
    days: {
      '2026-11-27': {
        entries: [
          { id: 'e1', time: '07:10', name: 'Haferflocken', grams: 60, kcal: 222, protein: 8.1, carbs: 35.2, fat: 4.2, source: { type: 'food', id: 'haferflocken' } },
          { id: 'e2', time: '12:30', name: 'Kichererbsen-Curry', grams: 420, kcal: 566.6, protein: 19.7, carbs: 58.8, fat: 23.5, source: { type: 'batch', id: 'curry' } },
        ],
        training: 'Beine', weight: 84.2, note: '',
      },
      '2026-11-28': { entries: [{ id: 'e3', time: '08:00', name: 'Tofu natur', grams: 200, kcal: 280, protein: 30, carbs: 3, fat: 17, source: { type: 'food', id: 'tofu-natur' } }], training: null, weight: null, note: '' },
    },
    recent: [{ type: 'food', id: 'tofu-natur', grams: 200 }],
  };
}

const ZEIT = new Date('2026-11-29T13:05:00.000Z');

// Speicher mit Größengrenze wie im echten Browser (gezählt in Zeichen)
class BegrenzterSpeicher extends Arbeitsspeicher {
  constructor(eintraege, grenze) {
    super(eintraege);
    this.grenze = grenze;
  }
  belegt() {
    let summe = 0;
    for (const [k, w] of this.daten) summe += k.length + w.length;
    return summe;
  }
  setItem(schluessel, wert) {
    const alt = this.daten.get(schluessel);
    const danach = this.belegt() - (alt === undefined ? 0 : schluessel.length + alt.length)
      + schluessel.length + String(wert).length;
    if (danach > this.grenze) {
      const err = new Error('voll');
      err.name = 'QuotaExceededError';
      throw err;
    }
    super.setItem(schluessel, wert);
  }
}

// Speicher, der beim Schreiben bestimmter Schlüssel immer "voll" meldet
class VollerSpeicher extends Arbeitsspeicher {
  constructor(eintraege, betrifft) {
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

// Speicher mit den Beispieldaten (wie nach dem App-Start)
function speicherMit(daten, Klasse = Arbeitsspeicher, ...args) {
  const eintraege = { [VERSION_SCHLUESSEL]: String(AKTUELLE_VERSION) };
  for (const [bereich, k] of Object.entries(BEREICHE)) eintraege[k] = JSON.stringify(daten[bereich]);
  return new Klasse(eintraege, ...args);
}

function alleBereiche(speicher) {
  return Object.fromEntries(Object.keys(BEREICHE).map((b) => [b, lade(speicher, b).wert]));
}

// ===== Backup erstellen =====

test('erstelleBackup: Kennung, Version, Zeitpunkt und alle Bereiche', () => {
  const daten = beispielDaten();
  const backup = erstelleBackup(daten, 1, ZEIT);
  assert.equal(backup.format, 'tracker-backup');
  assert.equal(backup.version, 1);
  assert.equal(backup.erstellt, '2026-11-29T13:05:00.000Z');
  assert.deepEqual(Object.keys(backup.daten).sort(), Object.keys(BEREICHE).sort());
  assert.deepEqual(backup.daten, daten);
});

test('erstelleBackup: fehlende Bereiche werden leer gespeichert', () => {
  const backup = erstelleBackup({ foods: [] }, 1, ZEIT);
  assert.equal(backup.daten.goals, null);
  assert.deepEqual(backup.daten.days, {});
  assert.deepEqual(backup.daten.recent, []);
});

test('backupDateiname: mit Datum', () => {
  assert.equal(backupDateiname('2026-11-29'), 'tracker-backup_2026-11-29.json');
});

test('Rundlauf: Export → Prüfung ergibt genau dieselben Daten', () => {
  const daten = beispielDaten();
  const text = backupText(erstelleBackup(daten, AKTUELLE_VERSION, ZEIT));
  const ergebnis = pruefeBackup(text, AKTUELLE_VERSION);
  assert.equal(ergebnis.ok, true);
  assert.deepEqual(ergebnis.backup.daten, daten);
  assert.equal(ergebnis.backup.erstellt, '2026-11-29T13:05:00.000Z');
});

test('Rundlauf mit allen Startdaten', () => {
  const s = new Arbeitsspeicher();
  starte(s, STARTDATEN);
  const daten = alleBereiche(s);
  const ergebnis = pruefeBackup(backupText(erstelleBackup(daten, AKTUELLE_VERSION, ZEIT)), AKTUELLE_VERSION);
  assert.equal(ergebnis.ok, true);
  assert.deepEqual(ergebnis.backup.daten, daten);
});

// ===== Backup prüfen =====

test('pruefeBackup: leere Datei', () => {
  const e = pruefeBackup('   ', 1);
  assert.equal(e.ok, false);
  assert.match(e.fehler, /leer/);
});

test('pruefeBackup: kein JSON (z. B. ein Foto)', () => {
  const e = pruefeBackup('\u0089PNG\r\n\u001a\n...', 1);
  assert.equal(e.ok, false);
  assert.match(e.fehler, /keine Backup-Datei/);
  assert.match(e.fehler, /nichts verändert/);
});

test('pruefeBackup: Produktliste von Claude wird erkannt', () => {
  const e = pruefeBackup('# Neue Produkte\n<!-- tracker-produkte v1 -->\n| Name | kcal |', 1);
  assert.equal(e.ok, false);
  assert.match(e.fehler, /Produktliste/);
});

test('pruefeBackup: Export für Claude wird erkannt', () => {
  const e = pruefeBackup('# Ernährungs-Export\n<!-- tracker-export v1 -->', 1);
  assert.equal(e.ok, false);
  assert.match(e.fehler, /Export für Claude/);
});

test('pruefeBackup: anderes JSON ohne Kennung', () => {
  assert.equal(pruefeBackup('{"foods": []}', 1).ok, false);
  assert.equal(pruefeBackup('[1, 2, 3]', 1).ok, false);
  assert.equal(pruefeBackup('null', 1).ok, false);
  assert.equal(pruefeBackup(JSON.stringify({ format: 'tracker-backup', version: 1 }), 1).ok, false);
});

test('pruefeBackup: Datei mit BOM am Anfang wird gelesen', () => {
  const text = `﻿${backupText(erstelleBackup(beispielDaten(), 1, ZEIT))}`;
  assert.equal(pruefeBackup(text, 1).ok, true);
});

test('pruefeBackup: unlesbare Versionsnummer', () => {
  for (const version of ['1', 0, -1, 1.5, null]) {
    const e = pruefeBackup(JSON.stringify({ format: BACKUP_FORMAT, version, daten: {} }), 1);
    assert.equal(e.ok, false, `Version ${version}`);
    assert.match(e.fehler, /Versionsnummer/);
  }
});

test('pruefeBackup: Backup von neuerer App-Version wird abgelehnt', () => {
  const e = pruefeBackup(backupText(erstelleBackup(beispielDaten(), 2, ZEIT)), 1);
  assert.equal(e.ok, false);
  assert.match(e.fehler, /neueren Version/);
});

test('pruefeBackup: Backup von älterer Version wird angenommen', () => {
  const e = pruefeBackup(backupText(erstelleBackup(beispielDaten(), 1, ZEIT)), 3);
  assert.equal(e.ok, true);
  assert.equal(e.backup.version, 1);
});

test('pruefeBackup: beschädigte Bereiche werden mit Namen gemeldet', () => {
  const faelle = [
    ['foods', { kein: 'liste' }, 'Lebensmittel'],
    ['foods', [{ name: 'ohne id' }], 'Lebensmittel'],
    ['foods', [null], 'Lebensmittel'],
    ['recipes', 'text', 'Rezepte'],
    ['pots', [{ id: 5, name: 'x' }], 'Töpfe'],
    ['batches', [{ id: '' }], 'Gekochte Töpfe'],
    ['goals', [2600], 'Ziele'],
    ['days', [], 'Tage'],
    ['days', { 'gestern': { entries: [] } }, 'Tage'],
    ['days', { '2026-11-27': { entries: 'viele' } }, 'Tage'],
    ['days', { '2026-11-27': null }, 'Tage'],
    ['recent', {}, 'Zuletzt gegessen'],
  ];
  for (const [bereich, wert, name] of faelle) {
    const daten = { ...beispielDaten(), [bereich]: wert };
    const e = pruefeBackup(JSON.stringify({ format: BACKUP_FORMAT, version: 1, erstellt: ZEIT.toISOString(), daten }), 1);
    assert.equal(e.ok, false, `${bereich}: ${JSON.stringify(wert)}`);
    assert.ok(e.fehler.includes(`„${name}“`), e.fehler);
  }
});

test('pruefeBackup: fehlende Bereiche werden leer aufgefüllt, Ziele null erlaubt', () => {
  const e = pruefeBackup(JSON.stringify({ format: BACKUP_FORMAT, version: 1, daten: { foods: [], goals: null } }), 1);
  assert.equal(e.ok, true);
  assert.deepEqual(e.backup.daten, { foods: [], recipes: [], batches: [], pots: [], goals: null, days: {}, recent: [] });
  assert.equal(e.backup.erstellt, null);
});

test('pruefeBackup: Tag ohne Einträge-Liste (nur Tagesinfo) ist in Ordnung', () => {
  const daten = { ...beispielDaten(), days: { '2026-11-27': { training: 'Beine' } } };
  assert.equal(pruefeBackup(JSON.stringify({ format: BACKUP_FORMAT, version: 1, daten }), 1).ok, true);
});

// ===== Vorschau =====

test('backupUebersicht: zählt alles richtig', () => {
  assert.deepEqual(backupUebersicht(beispielDaten()), {
    lebensmittel: 2, rezepte: 1, toepfe: 1, offeneToepfe: 1, tage: 2, eintraege: 3, ziele: true,
  });
});

test('uebersichtText: Mehrzahl, Einzahl und Ziele', () => {
  assert.equal(
    uebersichtText(backupUebersicht(beispielDaten())),
    '2 Lebensmittel · 1 Rezept · 2 Tage mit 3 Einträgen · 1 Topf · 1 offener Topf · Ziele gesetzt',
  );
  assert.equal(
    uebersichtText({ lebensmittel: 58, rezepte: 12, toepfe: 0, offeneToepfe: 0, tage: 1, eintraege: 1, ziele: false }),
    '58 Lebensmittel · 12 Rezepte · 1 Tag mit 1 Eintrag · 0 Töpfe · keine Ziele',
  );
  assert.equal(
    uebersichtText({ lebensmittel: 1, rezepte: 0, toepfe: 2, offeneToepfe: 2, tage: 1234, eintraege: 15000, ziele: true }),
    '1 Lebensmittel · 0 Rezepte · 1.234 Tage mit 15.000 Einträgen · 2 Töpfe · 2 offene Töpfe · Ziele gesetzt',
  );
});

test('backupZeitText: Datum und Uhrzeit nach der Uhr des Geräts', () => {
  const lokal = new Date(2026, 10, 29, 14, 5);
  assert.equal(backupZeitText(lokal.toISOString()), '29.11.2026, 14:05');
  assert.equal(backupZeitText(null), '');
  assert.equal(backupZeitText('kaputt'), '');
});

// ===== Backup einspielen =====

test('ersetzeAlles: ersetzt alle Bereiche und legt eine Sicherheitskopie an', () => {
  const s = new Arbeitsspeicher();
  starte(s, STARTDATEN);
  const vorher = Object.fromEntries(s.daten);
  s.setItem('tracker.defekt.foods.alt', 'kaputt{');

  const ergebnis = ersetzeAlles(s, beispielDaten(), ZEIT);
  assert.equal(ergebnis.ok, true);
  assert.equal(ergebnis.kopie, true);
  assert.deepEqual(alleBereiche(s), beispielDaten());
  assert.equal(s.getItem(VERSION_SCHLUESSEL), String(AKTUELLE_VERSION));
  assert.equal(s.getItem('tracker.defekt.foods.alt'), 'kaputt{', 'Sicherheitskopien beschädigter Daten bleiben');

  const kopie = JSON.parse(s.getItem(VOR_IMPORT_SCHLUESSEL));
  assert.equal(kopie.gesichert, ZEIT.toISOString());
  for (const k of [...Object.values(BEREICHE), VERSION_SCHLUESSEL]) assert.equal(kopie.eintraege[k], vorher[k]);
});

test('ersetzeAlles: danach startet die App normal mit den neuen Daten', () => {
  const s = new Arbeitsspeicher();
  starte(s, STARTDATEN);
  ersetzeAlles(s, beispielDaten(), ZEIT);
  const start = starte(s, STARTDATEN);
  assert.equal(start.ok, true);
  assert.equal(start.ersterStart, false);
  assert.deepEqual(alleBereiche(s), beispielDaten());
});

test('ersetzeAlles: neue Daten passen nicht in den Speicher → alter Stand ist komplett zurück', () => {
  const s = speicherMit(beispielDaten(), BegrenzterSpeicher, Infinity);
  s.setItem(VOR_IMPORT_SCHLUESSEL, 'ältere Kopie');
  s.grenze = s.belegt() * 3; // Platz für Kopie, aber nicht für die vielen neuen Tage
  const vorher = Object.fromEntries(s.daten);

  const neu = beispielDaten();
  neu.days = {};
  for (let i = 1; i <= 28; i++) {
    neu.days[`2025-01-${String(i).padStart(2, '0')}`] = beispielDaten().days['2026-11-27'];
    neu.days[`2025-02-${String(i).padStart(2, '0')}`] = beispielDaten().days['2026-11-27'];
  }
  const ergebnis = ersetzeAlles(s, neu, ZEIT);
  assert.equal(ergebnis.ok, false);
  assert.match(ergebnis.fehler, /zu voll/);
  assert.match(ergebnis.fehler, /unverändert/);
  assert.deepEqual(Object.fromEntries(s.daten), vorher);
});

test('ersetzeAlles: Sicherheitskopie passt nicht mehr → trotzdem eingespielt', () => {
  const s = speicherMit(beispielDaten(), BegrenzterSpeicher, Infinity);
  s.grenze = s.belegt() * 1.5; // kein Platz für eine zweite Kopie aller Daten
  const neu = { ...beispielDaten(), goals: null };
  const ergebnis = ersetzeAlles(s, neu, ZEIT);
  assert.equal(ergebnis.ok, true);
  assert.equal(ergebnis.kopie, false);
  assert.equal(s.getItem(VOR_IMPORT_SCHLUESSEL), null);
  assert.deepEqual(alleBereiche(s), neu);
});

test('ersetzeAlles: Fehler beim Schreiben eines Bereichs → alter Stand zurück', () => {
  const s = speicherMit(beispielDaten(), VollerSpeicher, () => false);
  const vorher = Object.fromEntries(s.daten);
  let versuche = 0;
  s.betrifft = (k) => k === 'tracker.days' && versuche++ === 0; // nur der erste Versuch scheitert
  const ergebnis = ersetzeAlles(s, { ...beispielDaten(), days: {} }, ZEIT);
  assert.equal(ergebnis.ok, false);
  assert.deepEqual(Object.fromEntries(s.daten), vorher);
});

test('ersetzeAlles: klappt auch das Zurückschreiben nicht → ehrliche Meldung', () => {
  const s = speicherMit(beispielDaten(), VollerSpeicher, () => false);
  s.betrifft = (k) => k === 'tracker.days';
  const ergebnis = ersetzeAlles(s, beispielDaten(), ZEIT);
  assert.equal(ergebnis.ok, false);
  assert.match(ergebnis.fehler, /nicht vollständig zurückschreiben/);
});

test('ersetzeAlles: Speicher gar nicht lesbar → nichts passiert', () => {
  class Gesperrt extends Arbeitsspeicher {
    getItem() { const e = new Error('gesperrt'); e.name = 'SecurityError'; throw e; }
  }
  const s = new Gesperrt({ 'tracker.foods': '[]' });
  const ergebnis = ersetzeAlles(s, beispielDaten(), ZEIT);
  assert.equal(ergebnis.ok, false);
  assert.match(ergebnis.fehler, /nichts verändert/);
  assert.equal(s.daten.get('tracker.foods'), '[]');
});

test('Gesamtablauf: exportieren, Browserdaten löschen, importieren → alles wieder da', () => {
  const handy = speicherMit(beispielDaten());
  const datei = backupText(erstelleBackup(alleBereiche(handy), AKTUELLE_VERSION, ZEIT));

  handy.clear(); // Browserdaten gelöscht
  starte(handy, STARTDATEN); // App neu geöffnet → Startdaten
  assert.equal(lade(handy, 'foods').wert.length, 57);

  const geprueft = pruefeBackup(datei, AKTUELLE_VERSION);
  const migriert = migriereBackup(geprueft.backup);
  assert.equal(ersetzeAlles(handy, migriert.daten, ZEIT).ok, true);
  assert.deepEqual(alleBereiche(handy), beispielDaten());
});

// ===== Ältere Backups =====

test('migriereBackup: aktuelle Version bleibt unverändert', () => {
  const backup = pruefeBackup(backupText(erstelleBackup(beispielDaten(), AKTUELLE_VERSION, ZEIT)), AKTUELLE_VERSION).backup;
  const e = migriereBackup(backup);
  assert.equal(e.ok, true);
  assert.deepEqual(e.daten, beispielDaten());
});

test('migriereBackup: älteres Backup läuft durch dieselben Migrationen wie beim Start', () => {
  // Erfundene Migration 1 → 2: jedes Lebensmittel bekommt ein Feld "fiber"
  const migrationen = {
    1: (speicher) => {
      const foods = JSON.parse(speicher.getItem('tracker.foods')).map((f) => ({ ...f, fiber: 0 }));
      speicher.setItem('tracker.foods', JSON.stringify(foods));
    },
  };
  const backup = pruefeBackup(backupText(erstelleBackup(beispielDaten(), 1, ZEIT)), 2).backup;
  const e = migriereBackup(backup, { aktuelleVersion: 2, migrationen });
  assert.equal(e.ok, true);
  assert.ok(e.daten.foods.every((f) => f.fiber === 0));
  assert.deepEqual(e.daten.days, beispielDaten().days);
});

test('migriereBackup: fehlende Migration → verständlicher Fehler', () => {
  const backup = pruefeBackup(backupText(erstelleBackup(beispielDaten(), 1, ZEIT)), 2).backup;
  const e = migriereBackup(backup, { aktuelleVersion: 2, migrationen: {} });
  assert.equal(e.ok, false);
  assert.match(e.fehler, /älteren Version/);
});
