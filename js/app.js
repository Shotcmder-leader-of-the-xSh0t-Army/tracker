// Oberfläche der App. Rechnen passiert NICHT hier, sondern in logic.js.
import {
  aendereGramm, aktualisiereZuletzt, anzahlText, datumAnzeige, datumsSchluessel, eintraegeSortiert,
  eintragsId, filtereLebensmittel, formatZahl, grammText, naehrwerteFuer, neueId, neuerEintrag,
  portionsKnoepfe, pruefeGramm, pruefeLebensmittel, rezepteMitLebensmittel, summeEintraege,
  tageMitEintrag, tageMitGeaendertemEintrag, tageOhneEintrag, uhrzeit, verschiebeTag, zahlFuerFeld,
  zuletztGramm, zuletztMitDaten,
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

// Name eines Lebensmittels, bei geschätzten Werten mit "ca."-Schildchen
function lebensmittelName(food) {
  const name = el('span', 'lm-name', food.name);
  if (food.note !== 'Etikett') {
    const ca = el('span', 'ca', 'ca.');
    ca.title = 'Geschätzter Wert – mit der Packung abgleichen';
    name.append(' ', ca);
  }
  return name;
}

function lebensmittelZeile(food) {
  const knopf = el('button', 'lm-zeile');
  knopf.type = 'button';
  knopf.dataset.id = food.id;

  const links = el('span', 'lm-links');
  links.append(lebensmittelName(food));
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

// ===== Heute-Tab =====

const ht = {
  zurueck: document.getElementById('tag-zurueck'),
  vor: document.getElementById('tag-vor'),
  datum: document.getElementById('tag-datum'),
  titel: document.getElementById('tag-titel'),
  unter: document.getElementById('tag-unter'),
  kcal: document.getElementById('summe-kcal'),
  protein: document.getElementById('summe-protein'),
  carbs: document.getElementById('summe-carbs'),
  fat: document.getElementById('summe-fat'),
  eintragen: document.getElementById('eintragen-oeffnen'),
  liste: document.getElementById('heute-liste'),
  leer: document.getElementById('heute-leer'),
};

function heuteSchluessel() {
  return datumsSchluessel(new Date());
}

let angezeigterTag = heuteSchluessel(); // Tag, der gerade auf der Heute-Seite zu sehen ist
let folgtHeute = true; // true = es wird "heute" gezeigt → nach Mitternacht springt die App mit

// Gramm-Angabe für Makros, z. B. "8,1 g" (geschütztes Leerzeichen: Zahl und g nie getrennt umbrechen)
function makroText(wert) {
  return `${formatZahl(wert, 1)} g`;
}

// Zeile in der Liste: links Name, darunter Zeile klein; rechts kcal und Protein
function zeile(nameEl, unterText, werte) {
  const knopf = el('button', 'lm-zeile');
  knopf.type = 'button';
  const links = el('span', 'lm-links');
  links.append(nameEl, el('span', 'lm-portion', unterText));
  const rechts = el('span', 'lm-rechts');
  rechts.append(
    el('span', 'lm-kcal', `${formatZahl(werte.kcal)} kcal`),
    el('span', 'lm-protein', `${makroText(werte.protein)} Protein`),
  );
  knopf.append(links, rechts);
  return knopf;
}

function eintragZeile(entry) {
  const knopf = zeile(el('span', 'lm-name', entry.name), `${entry.time} · ${grammText(entry.grams)}`, entry);
  knopf.dataset.id = entry.id;
  const li = el('li');
  li.append(knopf);
  return li;
}

function zeigeHeute() {
  const heute = heuteSchluessel();
  folgtHeute = angezeigterTag === heute;

  const anzeige = datumAnzeige(angezeigterTag, heute);
  ht.titel.textContent = anzeige.titel || anzeige.datum;
  ht.unter.textContent = anzeige.titel ? anzeige.datum : '';
  ht.unter.hidden = !anzeige.titel;
  ht.datum.setAttribute('aria-label', folgtHeute ? `Heute, ${anzeige.datum}` : `${anzeige.datum} – zurück zu heute`);

  const eintraege = eintraegeSortiert(daten.days?.[angezeigterTag]);
  const summe = summeEintraege(eintraege);
  ht.kcal.textContent = formatZahl(summe.kcal);
  ht.protein.textContent = makroText(summe.protein);
  ht.carbs.textContent = makroText(summe.carbs);
  ht.fat.textContent = makroText(summe.fat);

  ht.liste.replaceChildren(...eintraege.map(eintragZeile));
  ht.leer.hidden = eintraege.length > 0;
}

function geheZuTag(tag) {
  angezeigterTag = tag;
  zeigeHeute();
}

ht.zurueck.addEventListener('click', () => geheZuTag(verschiebeTag(angezeigterTag, -1)));
ht.vor.addEventListener('click', () => geheZuTag(verschiebeTag(angezeigterTag, 1)));
ht.datum.addEventListener('click', () => geheZuTag(heuteSchluessel()));
ht.liste.addEventListener('click', (e) => {
  const z = e.target.closest('.lm-zeile');
  if (!z) return;
  const entry = (daten.days?.[angezeigterTag]?.entries ?? []).find((x) => x.id === z.dataset.id);
  if (entry) oeffneEintrag(entry);
});

// Wenn die App nach Mitternacht wieder geöffnet wird: "Heute" ist dann der neue Tag
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState !== 'visible') return;
  if (folgtHeute) angezeigterTag = heuteSchluessel();
  zeigeHeute();
});

// ----- Live-Vorschau der Nährwerte -----

const VORSCHAU_FELDER = [
  // [Wert, Beschriftung, Nachkommastellen, Einheit]
  ['kcal', 'kcal', 0, ''],
  ['protein', 'Protein', 1, ' g'],
  ['carbs', 'KH', 1, ' g'],
  ['fat', 'Fett', 1, ' g'],
];

// werte = null → Striche anzeigen (z. B. wenn noch keine gültige Menge eingegeben ist)
function fuelleVorschau(container, werte) {
  container.classList.toggle('leer', !werte);
  container.replaceChildren(...VORSCHAU_FELDER.map(([schluessel, name, stellen, einheit]) => {
    const p = el('p');
    p.append(
      el('span', 'vorschau-wert', werte ? `${formatZahl(werte[schluessel], stellen)}${einheit}` : '–'),
      el('span', 'vorschau-name', name),
    );
    return p;
  }));
}

// Zeigt den Fehler zu einem Gramm-Feld an (leerer Text = kein Fehler)
function zeigeGrammFehler(feld, fehlerEl, text) {
  fehlerEl.textContent = text;
  if (text) feld.setAttribute('aria-invalid', 'true');
  else feld.removeAttribute('aria-invalid');
}

function zeigeMeldung(meldungEl, text) {
  meldungEl.textContent = text;
  meldungEl.hidden = !text;
}

// ----- Eintragen-Dialog -----

const ein = {
  dialog: document.getElementById('eintragen-dialog'),
  sucheTeil: document.getElementById('eintragen-suche-teil'),
  suche: document.getElementById('eintragen-suche'),
  listentitel: document.getElementById('eintragen-listentitel'),
  liste: document.getElementById('eintragen-liste'),
  leer: document.getElementById('eintragen-leer'),
  schliessen: document.getElementById('eintragen-schliessen'),
  mengeTeil: document.getElementById('eintragen-menge-teil'),
  zurueck: document.getElementById('eintragen-zurueck'),
  titel: document.getElementById('menge-titel'),
  pro100: document.getElementById('menge-pro100'),
  portionen: document.getElementById('menge-portionen'),
  fehler: document.getElementById('menge-fehler'),
  vorschau: document.getElementById('menge-vorschau'),
  meldung: document.getElementById('menge-meldung'),
  abbrechen: document.getElementById('menge-abbrechen'),
};
const einGramm = ein.mengeTeil.elements.gramm;

let eintragenTag = null; // in welchen Tag eingetragen wird
let gewaehlt = null; // ausgewähltes Lebensmittel

function zuletztZeile({ food, grams }) {
  const werte = grams ? naehrwerteFuer(food, grams) : food;
  const knopf = zeile(lebensmittelName(food), grams ? grammText(grams) : 'pro 100 g', werte);
  knopf.dataset.id = food.id;
  if (grams) knopf.dataset.gramm = String(grams);
  const li = el('li');
  li.append(knopf);
  return li;
}

function zeigeAuswahl() {
  const sucht = ein.suche.value.trim() !== '';
  if (!sucht) {
    const zuletzt = zuletztMitDaten(daten.recent, daten.foods);
    ein.listentitel.textContent = 'Zuletzt gegessen';
    ein.listentitel.hidden = zuletzt.length === 0;
    ein.liste.replaceChildren(...zuletzt.map(zuletztZeile));
    ein.leer.textContent = 'Tippe oben den Namen eines Lebensmittels ein.';
    ein.leer.hidden = zuletzt.length > 0;
  } else {
    const treffer = filtereLebensmittel(daten.foods, ein.suche.value);
    ein.listentitel.textContent = 'Lebensmittel · Werte pro 100 g';
    ein.listentitel.hidden = treffer.length === 0;
    ein.liste.replaceChildren(...treffer.map(lebensmittelZeile));
    ein.leer.textContent = 'Nichts gefunden. Neue Lebensmittel legst du im Tab „Lebensmittel“ an.';
    ein.leer.hidden = treffer.length > 0;
  }
}

function zeigeSuchTeil() {
  ein.mengeTeil.hidden = true;
  ein.sucheTeil.hidden = false;
  zeigeAuswahl();
  ein.suche.focus(); // Tastatur geht sofort auf
}

function oeffneEintragen() {
  eintragenTag = angezeigterTag;
  gewaehlt = null;
  ein.suche.value = '';
  ein.dialog.showModal();
  zeigeSuchTeil();
  ein.dialog.scrollTop = 0;
}

function aktualisiereMengeVorschau() {
  const p = pruefeGramm(einGramm.value);
  fuelleVorschau(ein.vorschau, p.ok && gewaehlt ? naehrwerteFuer(gewaehlt, p.gramm) : null);
}

function waehleLebensmittel(food, gramm) {
  gewaehlt = food;
  ein.titel.replaceChildren(lebensmittelName(food));
  ein.pro100.textContent = `pro 100 g: ${formatZahl(food.kcal)} kcal · ${makroText(food.protein)} Protein · ` +
    `${makroText(food.carbs)} KH · ${makroText(food.fat)} Fett`;

  ein.portionen.replaceChildren(...portionsKnoepfe(food).map((p) => {
    const knopf = el('button', 'knopf knopf-zweit', p.text);
    knopf.type = 'button';
    knopf.addEventListener('click', () => {
      einGramm.value = zahlFuerFeld(p.gramm);
      zeigeGrammFehler(einGramm, ein.fehler, '');
      aktualisiereMengeVorschau();
    });
    return knopf;
  }));

  einGramm.value = gramm ? zahlFuerFeld(gramm) : '';
  zeigeGrammFehler(einGramm, ein.fehler, '');
  zeigeMeldung(ein.meldung, '');
  aktualisiereMengeVorschau();

  ein.sucheTeil.hidden = true;
  ein.mengeTeil.hidden = false;
  ein.dialog.scrollTop = 0;
  einGramm.focus(); // Zahlentastatur geht auf
  einGramm.select(); // vorbefüllte Menge kann direkt überschrieben werden
}

function trageEin(event) {
  event.preventDefault();
  if (!gewaehlt) return;
  const p = pruefeGramm(einGramm.value);
  if (!p.ok) {
    zeigeGrammFehler(einGramm, ein.fehler, p.fehler);
    einGramm.focus();
    return;
  }

  const jetzt = new Date();
  const vorhandeneIds = (daten.days?.[eintragenTag]?.entries ?? []).map((e) => e.id);
  const entry = neuerEintrag(gewaehlt, p.gramm, uhrzeit(jetzt), eintragsId(jetzt.getTime(), vorhandeneIds));

  if (!speichern('days', tageMitEintrag(daten.days, eintragenTag, entry))) {
    zeigeMeldung(ein.meldung, speicherHinweis);
    return;
  }
  // Klappt "Zuletzt gegessen" nicht, ist der Eintrag trotzdem gespeichert (Hinweis erscheint oben)
  speichern('recent', aktualisiereZuletzt(daten.recent, { type: 'food', id: gewaehlt.id, grams: p.gramm }));

  ein.dialog.close();
  zeigeHeute();
  zeigeDatenstand();
}

ht.eintragen.addEventListener('click', oeffneEintragen);
ein.suche.addEventListener('input', zeigeAuswahl);
ein.suche.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') ein.suche.blur(); // Tastatur auf dem Handy schließen
});
ein.liste.addEventListener('click', (e) => {
  const z = e.target.closest('.lm-zeile');
  if (!z) return;
  const food = daten.foods.find((x) => x.id === z.dataset.id);
  if (!food) return;
  // Menge vorbefüllen: zuletzt benutzte Menge, sonst eine Portion, sonst leer
  const gramm = Number(z.dataset.gramm) || zuletztGramm(daten.recent, food.id) || food.unit?.grams || null;
  waehleLebensmittel(food, gramm);
});
ein.schliessen.addEventListener('click', () => ein.dialog.close());
ein.zurueck.addEventListener('click', zeigeSuchTeil);
ein.abbrechen.addEventListener('click', () => ein.dialog.close());
einGramm.addEventListener('input', () => {
  zeigeGrammFehler(einGramm, ein.fehler, '');
  aktualisiereMengeVorschau();
});
ein.mengeTeil.addEventListener('submit', trageEin);

// ----- Eintrag ändern oder löschen -----

const ed = {
  dialog: document.getElementById('eintrag-dialog'),
  formular: document.getElementById('eintrag-formular'),
  titel: document.getElementById('eintrag-titel'),
  info: document.getElementById('eintrag-info'),
  fehler: document.getElementById('eintrag-fehler'),
  vorschau: document.getElementById('eintrag-vorschau'),
  meldung: document.getElementById('eintrag-meldung'),
  abbrechen: document.getElementById('eintrag-abbrechen'),
  loeschen: document.getElementById('eintrag-loeschen'),
};
const edGramm = ed.formular.elements.gramm;

let bearbeitet = null; // { tag, entry } – der Eintrag im Dialog

function oeffneEintrag(entry) {
  bearbeitet = { tag: angezeigterTag, entry };
  ed.titel.textContent = entry.name;
  ed.info.textContent = `Eingetragen um ${entry.time} · bisher ${grammText(entry.grams)}`;
  edGramm.value = zahlFuerFeld(entry.grams);
  zeigeGrammFehler(edGramm, ed.fehler, '');
  zeigeMeldung(ed.meldung, '');
  aktualisiereEintragVorschau();
  ed.dialog.showModal();
  ed.titel.focus(); // Tastatur erst, wenn man ins Feld tippt
}

function aktualisiereEintragVorschau() {
  const p = pruefeGramm(edGramm.value);
  fuelleVorschau(ed.vorschau, p.ok && bearbeitet ? aendereGramm(bearbeitet.entry, p.gramm) : null);
}

function speichereEintrag(event) {
  event.preventDefault();
  if (!bearbeitet) return;
  const p = pruefeGramm(edGramm.value);
  if (!p.ok) {
    zeigeGrammFehler(edGramm, ed.fehler, p.fehler);
    edGramm.focus();
    return;
  }
  const neu = aendereGramm(bearbeitet.entry, p.gramm);
  if (speichern('days', tageMitGeaendertemEintrag(daten.days, bearbeitet.tag, neu))) {
    ed.dialog.close();
    zeigeHeute();
  } else {
    zeigeMeldung(ed.meldung, speicherHinweis);
  }
}

async function loescheEintrag() {
  if (!bearbeitet) return;
  const { tag, entry } = bearbeitet;
  const antwort = await frage({
    titel: 'Eintrag löschen?',
    text: `„${entry.name}“ (${grammText(entry.grams)}, ${formatZahl(entry.kcal)} kcal) wird aus diesem Tag gelöscht.`,
    knoepfe: [
      { text: 'Abbrechen', wert: 'nein' },
      { text: 'Löschen', wert: 'ja', art: 'gefahr' },
    ],
  });
  if (antwort !== 'ja') return;

  if (speichern('days', tageOhneEintrag(daten.days, tag, entry.id))) {
    ed.dialog.close();
    zeigeHeute();
    zeigeDatenstand();
  } else {
    zeigeMeldung(ed.meldung, speicherHinweis);
  }
}

edGramm.addEventListener('input', () => {
  zeigeGrammFehler(edGramm, ed.fehler, '');
  aktualisiereEintragVorschau();
});
ed.formular.addEventListener('submit', speichereEintrag);
ed.abbrechen.addEventListener('click', () => ed.dialog.close());
ed.loeschen.addEventListener('click', loescheEintrag);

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
zeigeHeute();
