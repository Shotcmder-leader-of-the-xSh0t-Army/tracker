// Automatische Tests für Schritt 9 (Export für Claude, Format „tracker-export v1“) – ausführen mit: node --test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  EXPORT_MARKE, EXPORT_TAGE_MAX, erstelleExport, exportDateiname, exportUebersicht, exportZeitraum,
  neuerTopfEintrag, pruefeBackup, tageImZeitraum,
} from '../js/logic.js';

// ----- Beispieldaten, angelehnt an das Muster in PLAN.md 9.1 -----

function eintrag(id, time, name, grams, werte, source, portions) {
  return { id, time, name, grams, ...werte, source, ...(portions ? { portions } : {}) };
}

function beispiel() {
  return {
    goals: { kcal: 2600, protein: 160, carbs: 280, fat: 85 },
    foods: [{ id: 't', name: 'Tofu natur' }, { id: 'h', name: 'Haferflocken' }, { id: 'v', name: 'vly Erbsendrink High Protein' }],
    batches: [{ id: 'curry', name: 'Kichererbsen-Curry', date: '2026-11-17', open: true }],
    days: {
      '2026-11-18': {
        training: 'Beine', weight: 84.2, note: '',
        entries: [
          eintrag('a', '12:30', 'Kichererbsen-Curry', 420, { kcal: 567.2, protein: 19.1, carbs: 70, fat: 22 }, { type: 'batch', id: 'curry' }),
          eintrag('b', '07:10', 'Overnight Oats', 295, { kcal: 590, protein: 38, carbs: 60, fat: 22 }, { type: 'recipe', id: 'oats' }, 1),
        ],
      },
      '2026-11-19': {
        training: null, weight: null, note: '',
        entries: [eintrag('c', '08:00', 'Haferflocken', 60, { kcal: 222, protein: 8.1, carbs: 35.2, fat: 4.2 }, { type: 'food', id: 'h' })],
      },
      '2026-11-20': { training: null, weight: null, note: 'auswärts', entries: [] },
      '2026-11-21': {
        training: '', weight: 83.95, note: 'a | b',
        entries: [eintrag('d', '09:00', 'Tofu natur', 200, { kcal: 280, protein: 30, carbs: 3, fat: 17 }, { type: 'food', id: 't' })],
      },
      '2026-11-25': { // außerhalb des Zeitraums
        training: null, weight: null, note: '',
        entries: [eintrag('x', '09:00', 'Tofu natur', 100, { kcal: 140, protein: 15, carbs: 1.5, fat: 8.5 }, { type: 'food', id: 't' })],
      },
    },
  };
}

function zeilen(text) {
  return text.split('\n');
}

// ----- Kopf -----

test('Export: Kopf genau wie im Muster', () => {
  const z = zeilen(erstelleExport(beispiel(), '2026-11-18', '2026-11-24', false));
  assert.deepEqual(z.slice(0, 7), [
    '# Ernährungs-Export',
    '<!-- tracker-export v1 -->',
    '',
    'Zeitraum: 18.11.2026 – 24.11.2026 (7 Tage, davon 3 mit Einträgen)',
    'Tagesziele: 2.600 kcal · 160 g Protein · 280 g KH · 85 g Fett',
    'Alle Werte gerundet. Tage ohne Einträge wurden nicht getrackt (nicht: nichts gegessen).',
    '',
  ]);
  assert.equal(EXPORT_MARKE, '<!-- tracker-export v1 -->');
});

test('Export: keine Ziele bzw. nur einzelne Ziele', () => {
  const d = beispiel();
  d.goals = null;
  assert.match(erstelleExport(d, '2026-11-18', '2026-11-24', false), /^Tagesziele: keine festgelegt$/m);
  d.goals = { kcal: null, protein: 160, carbs: null, fat: 85.5 };
  assert.match(erstelleExport(d, '2026-11-18', '2026-11-24', false), /^Tagesziele: 160 g Protein · 85,5 g Fett$/m);
});

test('Export: ein einzelner Tag → "1 Tag"', () => {
  const text = erstelleExport(beispiel(), '2026-11-18', '2026-11-18', false);
  assert.match(text, /^Zeitraum: 18\.11\.2026 – 18\.11\.2026 \(1 Tag, davon 1 mit Einträgen\)$/m);
});

test('Export: keine geschützten Leerzeichen im Text (nur normale)', () => {
  assert.ok(!erstelleExport(beispiel(), '2026-11-18', '2026-11-24', true).includes(' '));
});

// ----- Überblick -----

test('Export: Überblick-Tabelle Zeile für Zeile', () => {
  const z = zeilen(erstelleExport(beispiel(), '2026-11-18', '2026-11-24', false));
  const start = z.indexOf('## Überblick');
  assert.deepEqual(z.slice(start, start + 15), [
    '## Überblick',
    '',
    '| Tag | Training | kcal | Protein | KH | Fett | Gewicht | Notiz |',
    '|---|---|---:|---:|---:|---:|---:|---|',
    '| Mi 18.11. | Beine | 1.157 | 57 | 130 | 44 | 84,2 | |',
    '| Do 19.11. | – | 222 | 8 | 35 | 4 | | |',
    '| Fr 20.11. | – | nicht getrackt | | | | | auswärts |',
    '| Sa 21.11. | Training | 280 | 30 | 3 | 17 | 84,0 | a / b |',
    '| So 22.11. | – | nicht getrackt | | | | | |',
    '| Mo 23.11. | – | nicht getrackt | | | | | |',
    '| Di 24.11. | – | nicht getrackt | | | | | |',
    '| **Ø alle getrackten Tage** | | 553 | 32 | 56 | 22 | | |',
    '| **Ø Trainingstage** | | 719 | 44 | 67 | 31 | | |',
    '| **Ø Ruhetage** | | 222 | 8 | 35 | 4 | | |',
    '',
  ]);
});

test('Export: Durchschnitte nur über getrackte Tage (genau gerechnet, erst dann gerundet)', () => {
  // Tage: 1157,2 + 222 + 280 = 1659,2 → / 3 = 553,07 → 553 (nicht / 7)
  const text = erstelleExport(beispiel(), '2026-11-18', '2026-11-24', false);
  assert.match(text, /^\| \*\*Ø alle getrackten Tage\*\* \| \| 553 \|/m);
});

test('Export: nur Ruhetage → keine Zeile "Ø Trainingstage"', () => {
  const d = beispiel();
  d.days['2026-11-18'].training = null;
  d.days['2026-11-21'].training = null;
  const text = erstelleExport(d, '2026-11-18', '2026-11-24', false);
  assert.ok(!text.includes('Ø Trainingstage'));
  assert.ok(text.includes('| **Ø Ruhetage** | | 553 |'));
});

test('Export: Zeitraum ohne Einträge → Striche, keine Einzelne Tage', () => {
  const text = erstelleExport(beispiel(), '2026-12-01', '2026-12-03', true);
  assert.match(text, /\(3 Tage, davon 0 mit Einträgen\)/);
  assert.ok(text.includes('| **Ø alle getrackten Tage** | | – | – | – | – | | |'));
  assert.ok(!text.includes('Ø Trainingstage'));
  assert.ok(!text.includes('Ø Ruhetage'));
  assert.ok(!text.includes('## Einzelne Tage'));
  assert.ok(text.includes('## Hinweis für Claude'));
});

test('Export: Tag mit Einträgen außerhalb des Zeitraums zählt nicht', () => {
  const text = erstelleExport(beispiel(), '2026-11-18', '2026-11-24', true);
  assert.ok(!text.includes('25.11.'));
  assert.ok(!text.includes('| 140 |'));
});

test('Export: Zeilenumbruch und senkrechter Strich in Notiz/Name zerbrechen die Tabelle nicht', () => {
  const d = beispiel();
  d.days['2026-11-19'].note = 'erst\nkrank |  dann  gut';
  d.days['2026-11-19'].entries[0].name = 'Müsli | Joghurt';
  const text = erstelleExport(d, '2026-11-18', '2026-11-24', true);
  assert.ok(text.includes('| Do 19.11. | – | 222 | 8 | 35 | 4 | | erst krank / dann gut |'));
  assert.ok(text.includes('| 08:00 | Müsli / Joghurt | 60 g |'));
  // Jede Tabellenzeile hat gleich viele Spalten wie ihre Kopfzeile
  for (const zeile of zeilen(text).filter((z) => z.startsWith('| ') && z.includes('Do 19.11.'))) {
    assert.equal(zeile.split('|').length, 10);
  }
});

test('Export: Trainings-Beschreibung mit senkrechtem Strich', () => {
  const d = beispiel();
  d.days['2026-11-18'].training = 'Beine | Po';
  const text = erstelleExport(d, '2026-11-18', '2026-11-18', true);
  assert.ok(text.includes('| Mi 18.11. | Beine / Po |'));
});

// ----- Einzelne Tage -----

test('Export: Einzelne Tage nur mit Schalter', () => {
  assert.ok(!erstelleExport(beispiel(), '2026-11-18', '2026-11-24', false).includes('## Einzelne Tage'));
  assert.ok(erstelleExport(beispiel(), '2026-11-18', '2026-11-24', true).includes('## Einzelne Tage'));
});

test('Export: Einzelne Tage genau wie im Muster (Uhrzeit sortiert, Topf mit Datum, Portion)', () => {
  const z = zeilen(erstelleExport(beispiel(), '2026-11-18', '2026-11-24', true));
  const start = z.indexOf('## Einzelne Tage');
  assert.deepEqual(z.slice(start, start + 10), [
    '## Einzelne Tage',
    '',
    '### Mi 18.11. – Training: Beine',
    '| Uhrzeit | Was | Menge | kcal | Protein | KH | Fett |',
    '|---|---|---:|---:|---:|---:|---:|',
    '| 07:10 | Overnight Oats | 1 Portion | 590 | 38 | 60 | 22 |',
    '| 12:30 | Kichererbsen-Curry (Topf vom 17.11.) | 420 g | 567 | 19 | 70 | 22 |',
    '',
    '**Summe:** 1.157 kcal · 57 g Protein · 130 g KH · 44 g Fett',
    '',
  ]);
});

test('Export: Überschriften für Ruhetag und Training ohne Beschreibung', () => {
  const text = erstelleExport(beispiel(), '2026-11-18', '2026-11-24', true);
  assert.ok(text.includes('### Do 19.11. – Ruhetag\n'));
  assert.ok(text.includes('### Sa 21.11. – Training\n'));
  assert.ok(!text.includes('### Fr 20.11.')); // nicht getrackt → kein eigener Abschnitt
});

test('Export: Topf-Rechenbeispiel aus PLAN.md (≈ 567 kcal) taucht so im Export auf', () => {
  const topf = { id: 'curry', name: 'Kichererbsen-Curry', date: '2026-11-17', per100: { kcal: 2900 / 2150 * 100, protein: 0, carbs: 0, fat: 0 } };
  const e = neuerTopfEintrag(topf, 420, '12:30', 'e1');
  const d = { foods: [], batches: [topf], goals: null, days: { '2026-11-18': { training: null, weight: null, note: '', entries: [e] } } };
  const text = erstelleExport(d, '2026-11-18', '2026-11-18', true);
  assert.ok(text.includes('| 12:30 | Kichererbsen-Curry (Topf vom 17.11.) | 420 g | 567 | 0 | 0 | 0 |'));
});

test('Export: gelöschter Topf → Name ohne Datum', () => {
  const d = beispiel();
  d.batches = [];
  const text = erstelleExport(d, '2026-11-18', '2026-11-18', true);
  assert.ok(text.includes('| 12:30 | Kichererbsen-Curry | 420 g |'));
});

test('Export: krumme Mengen und mehrere Portionen', () => {
  const d = beispiel();
  d.days['2026-11-19'].entries[0].grams = 62.5;
  d.days['2026-11-18'].entries[1].portions = 0.5;
  const text = erstelleExport(d, '2026-11-18', '2026-11-24', true);
  assert.ok(text.includes('| 08:00 | Haferflocken | 62,5 g |'));
  assert.ok(text.includes('| 07:10 | Overnight Oats | 0,5 Portionen |'));
});

// ----- Meine Produkte und Hinweis -----

test('Export: Meine Produkte alphabetisch, mit Komma', () => {
  const z = zeilen(erstelleExport(beispiel(), '2026-11-18', '2026-11-24', false));
  const i = z.indexOf('## Meine Produkte');
  assert.equal(z[i + 1], 'Haferflocken, Tofu natur, vly Erbsendrink High Protein');
});

test('Export: Hinweis für Claude steht immer am Ende (mit und ohne Einzelne Tage)', () => {
  const hinweis = [
    '## Hinweis für Claude',
    'Wenn du mir neue Produkte für die App vorschlägst, liefere sie als Datei im Format',
    '„tracker-produkte v1“ (Markdown-Tabelle, Werte pro 100 g):',
    '| Name | kcal | Protein | KH | Fett | Portion | Portion g | Quelle | Barcode |',
    'Quelle ist „Etikett“ oder „ca.“. Barcode (EAN, nur Ziffern) eintragen, wenn bekannt, sonst leer lassen.',
    'Prüfe die Liste „Meine Produkte“, um Doppelte zu vermeiden.',
    '',
  ].join('\n');
  for (const mit of [true, false]) {
    assert.ok(erstelleExport(beispiel(), '2026-11-18', '2026-11-24', mit).endsWith(hinweis));
  }
  assert.ok(erstelleExport({}, '2026-11-18', '2026-11-18', true).endsWith(hinweis));
});

test('Export: leere Daten stürzen nicht ab', () => {
  const text = erstelleExport({}, '2026-11-18', '2026-11-19', true);
  assert.ok(text.includes('(2 Tage, davon 0 mit Einträgen)'));
  assert.ok(text.includes('## Meine Produkte\n(noch keine)\n'));
});

test('Export: Backup-Import erkennt einen Export und lehnt ihn verständlich ab', () => {
  const e = pruefeBackup(erstelleExport(beispiel(), '2026-11-18', '2026-11-24', true), 1);
  assert.equal(e.ok, false);
  assert.match(e.fehler, /Export für Claude/);
});

// ----- Zeitraum -----

test('exportZeitraum: 7 / 14 / 30 Tage bis einschließlich heute', () => {
  assert.deepEqual(exportZeitraum(7, '2026-11-24'), { ok: true, von: '2026-11-18', bis: '2026-11-24', anzahl: 7 });
  assert.deepEqual(exportZeitraum(14, '2026-11-24'), { ok: true, von: '2026-11-11', bis: '2026-11-24', anzahl: 14 });
  assert.deepEqual(exportZeitraum('30', '2026-11-24'), { ok: true, von: '2026-10-26', bis: '2026-11-24', anzahl: 30 });
});

test('exportZeitraum: über Monats- und Jahreswechsel', () => {
  assert.equal(exportZeitraum(7, '2026-03-03').von, '2026-02-25');
  assert.equal(exportZeitraum(7, '2027-01-02').von, '2026-12-27');
  assert.equal(exportZeitraum(7, '2028-03-01').von, '2028-02-24'); // Schaltjahr: 29.02. zählt mit
});

test('exportZeitraum: eigener Zeitraum', () => {
  assert.deepEqual(exportZeitraum('eigen', '2026-11-29', '2026-11-01', '2026-11-10'),
    { ok: true, von: '2026-11-01', bis: '2026-11-10', anzahl: 10 });
  assert.deepEqual(exportZeitraum('eigen', '2026-11-29', '2026-11-05', '2026-11-05'),
    { ok: true, von: '2026-11-05', bis: '2026-11-05', anzahl: 1 });
});

test('exportZeitraum: Fehler beim eigenen Zeitraum', () => {
  assert.match(exportZeitraum('eigen', '2026-11-29', '', '2026-11-10').fehler, /ab welchem Tag/);
  assert.match(exportZeitraum('eigen', '2026-11-29', '2026-11-01', '').fehler, /bis zu welchem Tag/);
  assert.match(exportZeitraum('eigen', '2026-11-29', '2026-11-10', '2026-11-01').fehler, /„Von“ liegt nach „Bis“/);
  assert.match(exportZeitraum('eigen', '2026-11-29', '2026-02-30', '2026-03-01').fehler, /unlesbar/);
  assert.match(exportZeitraum('eigen', '2026-11-29', 'gestern', '2026-03-01').fehler, /unlesbar/);
  const zuLang = exportZeitraum('eigen', '2026-11-29', '2025-01-01', '2026-11-01');
  assert.equal(zuLang.ok, false);
  assert.match(zuLang.fehler, new RegExp(`höchstens ${EXPORT_TAGE_MAX} Tage`));
  assert.equal(exportZeitraum('eigen', '2026-11-29', '2025-01-01', '2026-01-01').ok, true); // 366 Tage gehen
  assert.equal(exportZeitraum('quatsch', '2026-11-29').ok, false);
});

test('tageImZeitraum: alle Tage einschließlich Anfang und Ende', () => {
  assert.deepEqual(tageImZeitraum('2026-11-29', '2026-12-02'), ['2026-11-29', '2026-11-30', '2026-12-01', '2026-12-02']);
  assert.deepEqual(tageImZeitraum('2026-11-29', '2026-11-28'), []);
});

test('exportUebersicht: Tage und getrackte Tage', () => {
  assert.deepEqual(exportUebersicht(beispiel().days, '2026-11-18', '2026-11-24'), { tage: 7, getrackt: 3 });
  assert.deepEqual(exportUebersicht({}, '2026-11-18', '2026-11-24'), { tage: 7, getrackt: 0 });
});

test('exportDateiname: wie in PLAN.md', () => {
  assert.equal(exportDateiname('2026-11-18', '2026-11-24'), 'ernaehrung_2026-11-18_bis_2026-11-24.md');
});
