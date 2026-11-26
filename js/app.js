// Oberfläche der App. Rechnen passiert NICHT hier, sondern in logic.js.
import {
  anzahlText, filtereLebensmittel, formatZahl, neueId, pruefeLebensmittel,
  rezepteMitLebensmittel, zahlFuerFeld,
} from './logic.js';
import { BEREICHE, Arbeitsspeicher, fehlerText, lade, speichere, starte } from './storage.js';
import { STARTDATEN } from './seed.js';

// ===== Speicher =====

// Meldungen vom Start (bleiben sichtbar) und vom letzten Speichern (verschwindet, sobald es wieder klappt)
const startHinweise = [];
let speicherHinweis = '';

let speicher;
try {
  speicher = window.localStorage;
  speicher.getItem('tracker.version'); // prüft, ob der Browser Zugriff erlaubt
} catch (err) {
  speicher = new Arbeitsspeicher(); // Notlösung: Daten nur bis zum Schließen
  startHinweise.push(fehlerText(err));
}

const start = starte(speicher, STARTDATEN);
if (!start.ok) startHinweise.push(start.fehler);
const nurLesen = start.nurLesen; // true = Daten von neuerer Version o. Ä. → nichts speichern

// Alle Daten der App, geladen aus dem Speicher
const daten = {};
for (const bereich of Object.keys(BEREICHE)) {
  const ergebnis = lade(speicher, bereich);
  daten[bereich] = ergebnis.wert;
  if (!ergebnis.ok && !startHinweise.includes(ergebnis.fehler)) startHinweise.push(ergebnis.fehler);
}

// Speichert einen Bereich und zeigt bei Problemen einen Hinweis.
// Gibt true zurück, wenn es geklappt hat. Den Fehlertext gibt es dann in speicherHinweis.
// Wichtig: immer eine NEUE Liste übergeben, daten[...] erst nach Erfolg ersetzen lassen.
function speichern(bereich, wert) {
  if (nurLesen) {
    speicherHinweis = 'Die Änderung wurde nicht gespeichert (siehe Hinweis oben).';
    zeigeHinweise();
    return false;
  }
  const ergebnis = speichere(speicher, bereich, wert);
  speicherHinweis = ergebnis.ok ? '' : ergebnis.fehler;
  if (ergebnis.ok) daten[bereich] = wert;
  zeigeHinweise();
  return ergebnis.ok;
}

function zeigeHinweise() {
  const el = document.getElementById('hinweis');
  const texte = [...startHinweise, speicherHinweis].filter(Boolean);
  el.replaceChildren(...texte.map((text) => {
    const p = document.createElement('p');
    p.textContent = text;
    return p;
  }));
  el.hidden = texte.length === 0;
}

function zeigeDatenstand() {
  const teile = [
    anzahlText(daten.foods.length, 'Lebensmittel', 'Lebensmittel'),
    anzahlText(daten.recipes.length, 'Rezept', 'Rezepte'),
    anzahlText(Object.keys(daten.days).length, 'Tag', 'Tage'),
  ];
  document.getElementById('datenstand').textContent =
    `Auf diesem Gerät gespeichert: ${teile.join(' · ')}`;
}

// ===== Hilfen für die Oberfläche =====

// Erzeugt ein HTML-Element mit Klasse und Text
function el(tag, klasse = '', text = '') {
  const e = document.createElement(tag);
  if (klasse) e.className = klasse;
  if (text) e.textContent = text;
  return e;
}

/**
 * Ruhiger Dialog in der App (statt Browser-Popup).
 * knoepfe: [{ text, wert, art }] – art: 'haupt', 'zweit' (Standard) oder 'gefahr'.
 * Gibt den wert des angetippten Knopfs zurück, '' wenn der Dialog anders geschlossen wurde.
 */
function frage({ titel, text, knoepfe }) {
  const dialog = document.getElementById('frage-dialog');
  const titelEl = document.getElementById('frage-titel');
  titelEl.textContent = titel;
  document.getElementById('frage-text').textContent = text;
  document.getElementById('frage-knoepfe').replaceChildren(...knoepfe.map((k) => {
    const knopf = el('button', `knopf knopf-${k.art ?? 'zweit'}`, k.text);
    knopf.type = 'button';
    knopf.addEventListener('click', () => dialog.close(k.wert));
    return knopf;
  }));
  dialog.returnValue = '';
  dialog.showModal();
  titelEl.focus(); // nicht gleich einen Knopf markieren
  return new Promise((fertig) => {
    dialog.addEventListener('close', () => fertig(dialog.returnValue), { once: true });
  });
}

// ===== Lebensmittel-Tab =====

const lm = {
  suche: document.getElementById('lm-suche'),
  neu: document.getElementById('lm-neu'),
  anzahl: document.getElementById('lm-anzahl'),
  liste: document.getElementById('lm-liste'),
  leer: document.getElementById('lm-leer'),
  dialog: document.getElementById('lm-dialog'),
  formular: document.getElementById('lm-formular'),
  titel: document.getElementById('lm-titel'),
  meldung: document.getElementById('lm-meldung'),
  abbrechen: document.getElementById('lm-abbrechen'),
  loeschen: document.getElementById('lm-loeschen'),
};

// Reihenfolge der Felder im Formular (für "zum ersten Fehler springen")
const LM_FELDER = ['name', 'kcal', 'protein', 'carbs', 'fat', 'unitName', 'unitGrams'];

let bearbeiteId = null; // id des Lebensmittels im Formular, null = neues

function lebensmittelZeile(food) {
  const knopf = el('button', 'lm-zeile');
  knopf.type = 'button';
  knopf.dataset.id = food.id;

  const links = el('span', 'lm-links');
  const name = el('span', 'lm-name', food.name);
  if (food.note !== 'Etikett') {
    const ca = el('span', 'ca', 'ca.');
    ca.title = 'Geschätzter Wert – mit der Packung abgleichen';
    name.append(' ', ca);
  }
  links.append(name);
  if (food.unit) {
    links.append(el('span', 'lm-portion', `1 ${food.unit.name} = ${formatZahl(food.unit.grams, food.unit.grams % 1 ? 1 : 0)} g`));
  }

  const rechts = el('span', 'lm-rechts');
  rechts.append(
    el('span', 'lm-kcal', `${formatZahl(food.kcal)} kcal`),
    el('span', 'lm-protein', `${formatZahl(food.protein, 1)} g Protein`),
  );

  knopf.append(links, rechts);
  const li = el('li');
  li.append(knopf);
  return li;
}

function zeigeLebensmittel() {
  const gesamt = daten.foods.length;
  const treffer = filtereLebensmittel(daten.foods, lm.suche.value);
  lm.liste.replaceChildren(...treffer.map(lebensmittelZeile));

  const sucht = lm.suche.value.trim() !== '';
  lm.anzahl.textContent = sucht
    ? `${formatZahl(treffer.length)} von ${anzahlText(gesamt, 'Lebensmittel', 'Lebensmitteln')} · pro 100 g`
    : `${anzahlText(gesamt, 'Lebensmittel', 'Lebensmittel')} · Werte pro 100 g`;
  lm.anzahl.hidden = gesamt === 0;
  lm.leer.textContent = gesamt === 0 ? 'Noch keine Lebensmittel.' : 'Nichts gefunden.';
  lm.leer.hidden = treffer.length > 0;
}

function zeigeFeldfehler(fehler) {
  lm.formular.querySelectorAll('[data-fehler-fuer]').forEach((e) => {
    e.textContent = fehler[e.dataset.fehlerFuer] ?? '';
  });
  for (const feld of LM_FELDER) {
    const eingabe = lm.formular.elements[feld];
    if (fehler[feld]) eingabe.setAttribute('aria-invalid', 'true');
    else eingabe.removeAttribute('aria-invalid');
  }
}

function zeigeFormularMeldung(text) {
  lm.meldung.textContent = text;
  lm.meldung.hidden = !text;
}

function oeffneLebensmittel(food) {
  bearbeiteId = food ? food.id : null;
  const f = lm.formular.elements;
  lm.titel.textContent = food ? 'Lebensmittel bearbeiten' : 'Neues Lebensmittel';
  f.name.value = food?.name ?? '';
  f.kcal.value = food ? zahlFuerFeld(food.kcal) : '';
  f.protein.value = food ? zahlFuerFeld(food.protein) : '';
  f.carbs.value = food ? zahlFuerFeld(food.carbs) : '';
  f.fat.value = food ? zahlFuerFeld(food.fat) : '';
  f.unitName.value = food?.unit?.name ?? '';
  f.unitGrams.value = food?.unit ? zahlFuerFeld(food.unit.grams) : '';
  f.packung.checked = food ? food.note === 'Etikett' : false; // neue: erst mal "ca."
  zeigeFeldfehler({});
  zeigeFormularMeldung('');
  lm.loeschen.hidden = !food;

  lm.dialog.showModal();
  lm.formular.scrollTop = 0;
  if (food) lm.titel.focus(); // beim Bearbeiten keine Tastatur aufklappen
  else f.name.focus();
}

function speichereLebensmittel(event) {
  event.preventDefault();
  const f = lm.formular.elements;
  const eingabe = {
    name: f.name.value, kcal: f.kcal.value, protein: f.protein.value, carbs: f.carbs.value,
    fat: f.fat.value, unitName: f.unitName.value, unitGrams: f.unitGrams.value,
    packung: f.packung.checked,
  };
  const ergebnis = pruefeLebensmittel(eingabe, daten.foods, bearbeiteId);
  zeigeFeldfehler(ergebnis.fehler);
  if (!ergebnis.ok) {
    zeigeFormularMeldung('');
    const erstes = LM_FELDER.find((feld) => ergebnis.fehler[feld]) ?? (ergebnis.fehler.makros ? 'protein' : null);
    if (erstes) f[erstes].focus();
    return;
  }

  const neueListe = bearbeiteId
    ? daten.foods.map((food) => (food.id === bearbeiteId ? { ...food, ...ergebnis.werte } : food))
    : [...daten.foods, { id: neueId(ergebnis.werte.name, daten.foods.map((food) => food.id)), ...ergebnis.werte }];

  if (speichern('foods', neueListe)) {
    lm.dialog.close();
    zeigeLebensmittel();
    zeigeDatenstand();
  } else {
    zeigeFormularMeldung(speicherHinweis);
  }
}

async function loescheLebensmittel() {
  const food = daten.foods.find((x) => x.id === bearbeiteId);
  if (!food) return;

  const rezepte = rezepteMitLebensmittel(daten.recipes, food.id);
  if (rezepte.length > 0) {
    const namen = rezepte.map((r) => `„${r.name}“`).join(', ');
    await frage({
      titel: 'Löschen nicht möglich',
      text: `„${food.name}“ wird in ${rezepte.length === 1 ? 'diesem Rezept' : 'diesen Rezepten'} benutzt: ${namen}. Entferne es zuerst dort.`,
      knoepfe: [{ text: 'OK', wert: 'ok', art: 'haupt' }],
    });
    return;
  }

  const antwort = await frage({
    titel: 'Lebensmittel löschen?',
    text: `„${food.name}“ wird gelöscht. Schon eingetragene Tage bleiben unverändert.`,
    knoepfe: [
      { text: 'Abbrechen', wert: 'nein' },
      { text: 'Löschen', wert: 'ja', art: 'gefahr' },
    ],
  });
  if (antwort !== 'ja') return;

  if (speichern('foods', daten.foods.filter((x) => x.id !== food.id))) {
    lm.dialog.close();
    zeigeLebensmittel();
    zeigeDatenstand();
  } else {
    zeigeFormularMeldung(speicherHinweis);
  }
}

lm.suche.addEventListener('input', zeigeLebensmittel);
lm.suche.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') lm.suche.blur(); // Tastatur auf dem Handy schließen
});
lm.neu.addEventListener('click', () => oeffneLebensmittel(null));
lm.liste.addEventListener('click', (e) => {
  const zeile = e.target.closest('.lm-zeile');
  if (!zeile) return;
  const food = daten.foods.find((x) => x.id === zeile.dataset.id);
  if (food) oeffneLebensmittel(food);
});
lm.formular.addEventListener('submit', speichereLebensmittel);
lm.formular.addEventListener('input', (e) => {
  // Fehler eines Feldes verschwindet, sobald man darin tippt
  const name = e.target.name;
  const fehlerEl = lm.formular.querySelector(`[data-fehler-fuer="${name}"]`);
  if (fehlerEl) fehlerEl.textContent = '';
  if (['protein', 'carbs', 'fat'].includes(name)) {
    lm.formular.querySelector('[data-fehler-fuer="makros"]').textContent = '';
  }
  e.target.removeAttribute('aria-invalid');
});
lm.abbrechen.addEventListener('click', () => lm.dialog.close());
lm.loeschen.addEventListener('click', loescheLebensmittel);

// ===== Tabs =====

// Die vier Tabs: Kennung (steht in der Adresse, z. B. #kochen) → Überschrift oben
const SEITEN = {
  heute: 'Heute',
  kochen: 'Kochen',
  lebensmittel: 'Lebensmittel',
  einstellungen: 'Einstellungen',
};

const STANDARD_SEITE = 'heute';

function zeigeSeite() {
  const gewuenscht = location.hash.slice(1);
  const seite = gewuenscht in SEITEN ? gewuenscht : STANDARD_SEITE;

  document.querySelectorAll('.seite').forEach((el) => {
    el.hidden = el.dataset.seite !== seite;
  });

  document.querySelectorAll('.tab').forEach((el) => {
    if (el.dataset.tab === seite) {
      el.setAttribute('aria-current', 'page');
    } else {
      el.removeAttribute('aria-current');
    }
  });

  document.getElementById('seitentitel').textContent = SEITEN[seite];
  document.title = `${SEITEN[seite]} – Tracker`;
  window.scrollTo(0, 0);
}

// ===== Start =====

window.addEventListener('hashchange', zeigeSeite);
zeigeSeite();
zeigeHinweise();
zeigeDatenstand();
zeigeLebensmittel();
