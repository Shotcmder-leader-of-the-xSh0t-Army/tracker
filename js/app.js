// Oberfläche der App. Rechnen passiert NICHT hier, sondern in logic.js.
import {
  aendereGramm, aenderePortionen, aktualisiereZuletzt, anzahlText, datumAnzeige, datumsSchluessel,
  eintraegeSortiert, eintragsId, filtereLebensmittel, formatZahl, grammText, nachName, naehrwerteFuer, neueId,
  neuerEintrag, neuerRezeptEintrag, portionenText, portionsKnoepfe, pruefeGramm, pruefeLebensmittel,
  pruefePortionen, pruefeRezept, rezeptWerte, rezepteMitLebensmittel, summeEintraege, tageMitEintrag,
  tageMitGeaendertemEintrag, tageOhneEintrag, uhrzeit, verschiebeTag, zahlFuerFeld, zuletztGramm,
  zuletztMitDaten, zuletztPortionen,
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
    zeigeRezepte(); // Rezept-Werte ändern sich mit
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

// Menge eines Eintrags als Text: Rezepte in Portionen, alles andere in Gramm
function mengeText(entry) {
  return entry.portions > 0 ? portionenText(entry.portions) : grammText(entry.grams);
}

function eintragZeile(entry) {
  const knopf = zeile(el('span', 'lm-name', entry.name), `${entry.time} · ${mengeText(entry)}`, entry);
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
  ergebnis: document.getElementById('eintragen-ergebnis'),
  leer: document.getElementById('eintragen-leer'),
  schliessen: document.getElementById('eintragen-schliessen'),
  mengeTeil: document.getElementById('eintragen-menge-teil'),
  zurueck: document.getElementById('eintragen-zurueck'),
  titel: document.getElementById('menge-titel'),
  pro100: document.getElementById('menge-pro100'),
  portionen: document.getElementById('menge-portionen'),
  feldname: document.getElementById('menge-feldname'),
  fehler: document.getElementById('menge-fehler'),
  vorschau: document.getElementById('menge-vorschau'),
  meldung: document.getElementById('menge-meldung'),
  abbrechen: document.getElementById('menge-abbrechen'),
};
const einGramm = ein.mengeTeil.elements.gramm; // Feld für Gramm bzw. Portionen

let eintragenTag = null; // in welchen Tag eingetragen wird
let gewaehlt = null; // Auswahl: { art: 'food', food } oder { art: 'recipe', recipe }

// Schnellknöpfe für Rezepte. Hier ändern, wenn andere Mengen gewünscht sind.
const PORTIONEN_KNOEPFE = [
  { text: '½ Portion', wert: 0.5 },
  { text: '1 Portion', wert: 1 },
  { text: '2 Portionen', wert: 2 },
];

// Kurze Zeile mit allen vier Werten, z. B. "222 kcal · 8,1 g Protein · 35,2 g KH · 4,2 g Fett"
function werteZeile(werte) {
  return `${formatZahl(werte.kcal)} kcal · ${makroText(werte.protein)} Protein · ` +
    `${makroText(werte.carbs)} KH · ${makroText(werte.fat)} Fett`;
}

// Werte eines Rezepts für eine Anzahl Portionen
function rezeptWerteFuer(recipe, portionen) {
  const { proPortion } = rezeptWerte(recipe, daten.foods);
  const werte = {};
  for (const [n, wert] of Object.entries(proPortion)) werte[n] = wert * portionen;
  return werte;
}

function zuletztZeile({ food, grams }) {
  const werte = grams ? naehrwerteFuer(food, grams) : food;
  const knopf = zeile(lebensmittelName(food), grams ? grammText(grams) : 'pro 100 g', werte);
  knopf.dataset.art = 'food';
  knopf.dataset.id = food.id;
  if (grams) knopf.dataset.gramm = String(grams);
  const li = el('li');
  li.append(knopf);
  return li;
}

// Rezept in der Auswahl. portionen = null → Werte für 1 Portion, Text "pro Portion"
function rezeptAuswahlZeile({ recipe, portions }) {
  const knopf = zeile(el('span', 'lm-name', recipe.name),
    portions ? portionenText(portions) : 'pro Portion', rezeptWerteFuer(recipe, portions ?? 1));
  knopf.dataset.art = 'recipe';
  knopf.dataset.id = recipe.id;
  if (portions) knopf.dataset.portionen = String(portions);
  const li = el('li');
  li.append(knopf);
  return li;
}

// Überschrift + Liste. Ohne Zeilen: nichts.
function gruppe(titel, zeilen) {
  if (zeilen.length === 0) return [];
  const liste = el('ul', 'liste');
  liste.append(...zeilen);
  return [el('p', 'liste-titel', titel), liste];
}

function zeigeAuswahl() {
  const sucht = ein.suche.value.trim() !== '';
  let teile;
  if (!sucht) {
    const zuletzt = zuletztMitDaten(daten.recent, daten.foods, daten.recipes);
    teile = gruppe('Zuletzt gegessen', zuletzt.map((z) => (z.recipe ? rezeptAuswahlZeile(z) : zuletztZeile(z))));
    ein.leer.textContent = 'Tippe oben den Namen eines Lebensmittels oder Rezepts ein.';
  } else {
    const rezepte = filtereLebensmittel(daten.recipes, ein.suche.value);
    const foods = filtereLebensmittel(daten.foods, ein.suche.value);
    teile = [
      ...gruppe('Rezepte · Werte pro Portion', rezepte.map((recipe) => rezeptAuswahlZeile({ recipe, portions: null }))),
      ...gruppe('Lebensmittel · Werte pro 100 g', foods.map((food) => {
        const li = lebensmittelZeile(food);
        li.firstChild.dataset.art = 'food';
        return li;
      })),
    ];
    ein.leer.textContent = 'Nichts gefunden. Neue Lebensmittel legst du im Tab „Lebensmittel“ an, Rezepte im Tab „Kochen“.';
  }
  ein.ergebnis.replaceChildren(...teile);
  ein.leer.hidden = teile.length > 0;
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

// Prüft das Mengen-Feld je nach Auswahl. Ergebnis: { ok, menge } oder { ok: false, fehler }
function pruefeMenge(text) {
  if (gewaehlt?.art === 'recipe') {
    const p = pruefePortionen(text);
    return p.ok ? { ok: true, menge: p.portionen } : p;
  }
  const p = pruefeGramm(text);
  return p.ok ? { ok: true, menge: p.gramm } : p;
}

function aktualisiereMengeVorschau() {
  const p = pruefeMenge(einGramm.value);
  let werte = null;
  if (p.ok && gewaehlt?.art === 'food') werte = naehrwerteFuer(gewaehlt.food, p.menge);
  if (p.ok && gewaehlt?.art === 'recipe') werte = rezeptWerteFuer(gewaehlt.recipe, p.menge);
  fuelleVorschau(ein.vorschau, werte);
}

// Zeigt den Mengen-Teil. knoepfe: [{ text, wert }] für die Schnellknöpfe
function zeigeMengeTeil({ titelEl, info, feldname, knoepfe, startwert, tastatur }) {
  ein.titel.replaceChildren(titelEl);
  ein.pro100.textContent = info;
  ein.feldname.textContent = feldname;
  ein.portionen.classList.toggle('drei', knoepfe.length === 3);
  ein.portionen.replaceChildren(...knoepfe.map((k) => {
    const knopf = el('button', 'knopf knopf-zweit', k.text);
    knopf.type = 'button';
    knopf.addEventListener('click', () => {
      einGramm.value = zahlFuerFeld(k.wert);
      zeigeGrammFehler(einGramm, ein.fehler, '');
      aktualisiereMengeVorschau();
    });
    return knopf;
  }));

  einGramm.value = startwert ? zahlFuerFeld(startwert) : '';
  zeigeGrammFehler(einGramm, ein.fehler, '');
  zeigeMeldung(ein.meldung, '');
  aktualisiereMengeVorschau();

  ein.sucheTeil.hidden = true;
  ein.mengeTeil.hidden = false;
  ein.dialog.scrollTop = 0;
  if (tastatur) {
    einGramm.focus(); // Zahlentastatur geht auf
    einGramm.select(); // vorbefüllte Menge kann direkt überschrieben werden
  } else {
    ein.titel.focus(); // keine Tastatur – "Eintragen" ist direkt sichtbar
  }
}

function waehleLebensmittel(food, gramm) {
  gewaehlt = { art: 'food', food };
  zeigeMengeTeil({
    titelEl: lebensmittelName(food),
    info: `pro 100 g: ${werteZeile(food)}`,
    feldname: 'Menge in Gramm',
    knoepfe: portionsKnoepfe(food).map((p) => ({ text: p.text, wert: p.gramm })),
    startwert: gramm,
    tastatur: true,
  });
}

function waehleRezept(recipe, portionen) {
  gewaehlt = { art: 'recipe', recipe };
  zeigeMengeTeil({
    titelEl: el('span', 'lm-name', recipe.name),
    info: `pro Portion: ${werteZeile(rezeptWerteFuer(recipe, 1))}`,
    feldname: 'Anzahl Portionen',
    knoepfe: PORTIONEN_KNOEPFE,
    startwert: portionen,
    tastatur: false, // meist passt die vorbefüllte Menge → direkt "Eintragen" tippen
  });
}

function trageEin(event) {
  event.preventDefault();
  if (!gewaehlt) return;
  const p = pruefeMenge(einGramm.value);
  if (!p.ok) {
    zeigeGrammFehler(einGramm, ein.fehler, p.fehler);
    einGramm.focus();
    return;
  }

  const jetzt = new Date();
  const vorhandeneIds = (daten.days?.[eintragenTag]?.entries ?? []).map((e) => e.id);
  const id = eintragsId(jetzt.getTime(), vorhandeneIds);
  const entry = gewaehlt.art === 'recipe'
    ? neuerRezeptEintrag(gewaehlt.recipe, daten.foods, p.menge, uhrzeit(jetzt), id)
    : neuerEintrag(gewaehlt.food, p.menge, uhrzeit(jetzt), id);

  if (!speichern('days', tageMitEintrag(daten.days, eintragenTag, entry))) {
    zeigeMeldung(ein.meldung, speicherHinweis);
    return;
  }
  // Klappt "Zuletzt gegessen" nicht, ist der Eintrag trotzdem gespeichert (Hinweis erscheint oben)
  const zuletzt = gewaehlt.art === 'recipe'
    ? { type: 'recipe', id: gewaehlt.recipe.id, portions: p.menge }
    : { type: 'food', id: gewaehlt.food.id, grams: p.menge };
  speichern('recent', aktualisiereZuletzt(daten.recent, zuletzt));

  ein.dialog.close();
  zeigeHeute();
  zeigeDatenstand();
}

ht.eintragen.addEventListener('click', oeffneEintragen);
ein.suche.addEventListener('input', zeigeAuswahl);
ein.suche.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') ein.suche.blur(); // Tastatur auf dem Handy schließen
});
ein.ergebnis.addEventListener('click', (e) => {
  const z = e.target.closest('.lm-zeile');
  if (!z) return;
  if (z.dataset.art === 'recipe') {
    const recipe = daten.recipes.find((x) => x.id === z.dataset.id);
    if (!recipe) return;
    // Portionen vorbefüllen: zuletzt benutzte Anzahl, sonst 1
    waehleRezept(recipe, Number(z.dataset.portionen) || zuletztPortionen(daten.recent, recipe.id) || 1);
    return;
  }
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
  feldname: document.getElementById('eintrag-feldname'),
  fehler: document.getElementById('eintrag-fehler'),
  vorschau: document.getElementById('eintrag-vorschau'),
  meldung: document.getElementById('eintrag-meldung'),
  abbrechen: document.getElementById('eintrag-abbrechen'),
  loeschen: document.getElementById('eintrag-loeschen'),
};
const edGramm = ed.formular.elements.gramm; // Feld für Gramm bzw. Portionen

let bearbeitet = null; // { tag, entry } – der Eintrag im Dialog

// Rezept-Einträge (mit gespeicherten Portionen) werden in Portionen geändert, alles andere in Gramm
function inPortionen(entry) {
  return entry.portions > 0;
}

function oeffneEintrag(entry) {
  bearbeitet = { tag: angezeigterTag, entry };
  ed.titel.textContent = entry.name;
  ed.info.textContent = `Eingetragen um ${entry.time} · bisher ${mengeText(entry)}`;
  ed.feldname.textContent = inPortionen(entry) ? 'Anzahl Portionen' : 'Menge in Gramm';
  edGramm.value = zahlFuerFeld(inPortionen(entry) ? entry.portions : entry.grams);
  zeigeGrammFehler(edGramm, ed.fehler, '');
  zeigeMeldung(ed.meldung, '');
  aktualisiereEintragVorschau();
  ed.dialog.showModal();
  ed.titel.focus(); // Tastatur erst, wenn man ins Feld tippt
}

// Prüft das Feld und rechnet den geänderten Eintrag aus. Ergebnis: { ok, neu } oder { ok: false, fehler }
function geaenderterEintrag() {
  const entry = bearbeitet.entry;
  if (inPortionen(entry)) {
    const p = pruefePortionen(edGramm.value);
    return p.ok ? { ok: true, neu: aenderePortionen(entry, p.portionen) } : p;
  }
  const p = pruefeGramm(edGramm.value);
  return p.ok ? { ok: true, neu: aendereGramm(entry, p.gramm) } : p;
}

function aktualisiereEintragVorschau() {
  const ergebnis = bearbeitet ? geaenderterEintrag() : { ok: false };
  fuelleVorschau(ed.vorschau, ergebnis.ok ? ergebnis.neu : null);
}

function speichereEintrag(event) {
  event.preventDefault();
  if (!bearbeitet) return;
  const ergebnis = geaenderterEintrag();
  if (!ergebnis.ok) {
    zeigeGrammFehler(edGramm, ed.fehler, ergebnis.fehler);
    edGramm.focus();
    return;
  }
  if (speichern('days', tageMitGeaendertemEintrag(daten.days, bearbeitet.tag, ergebnis.neu))) {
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
    text: `„${entry.name}“ (${mengeText(entry)}, ${formatZahl(entry.kcal)} kcal) wird aus diesem Tag gelöscht.`,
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

// ===== Kochen-Tab: Rezepte =====
// (Offene Töpfe und der Topf-Rechner kommen in Schritt 6)

const rz = {
  neu: document.getElementById('rz-neu'),
  anzahl: document.getElementById('rz-anzahl'),
  liste: document.getElementById('rz-liste'),
  leer: document.getElementById('rz-leer'),
  dialog: document.getElementById('rz-dialog'),
  formular: document.getElementById('rz-formular'),
  titel: document.getElementById('rz-titel'),
  zutaten: document.getElementById('rz-zutaten'),
  suche: document.getElementById('rz-suche'),
  treffer: document.getElementById('rz-treffer'),
  trefferLeer: document.getElementById('rz-treffer-leer'),
  summe: document.getElementById('rz-summe'),
  proPortionTitel: document.getElementById('rz-pro-portion-titel'),
  proPortion: document.getElementById('rz-pro-portion'),
  meldung: document.getElementById('rz-meldung'),
  abbrechen: document.getElementById('rz-abbrechen'),
  loeschen: document.getElementById('rz-loeschen'),
};

// So viele Treffer zeigt die Zutaten-Suche höchstens
const RZ_TREFFER_MAX = 8;

let rzBearbeiteId = null; // id des Rezepts im Formular, null = neues
let rzZutaten = []; // Zutaten im Formular: [{ foodId, text }] – text = Inhalt des Gramm-Feldes

function rezeptZeile(recipe) {
  const { proPortion, fehlend } = rezeptWerte(recipe, daten.foods);
  const teile = [
    portionenText(recipe.portions),
    anzahlText((recipe.ingredients ?? []).length, 'Zutat', 'Zutaten'),
  ];
  if (fehlend.length > 0) teile.push(`${anzahlText(fehlend.length, 'Zutat fehlt', 'Zutaten fehlen')}`);
  const knopf = zeile(el('span', 'lm-name', recipe.name), teile.join(' · '), proPortion);
  knopf.dataset.id = recipe.id;
  const li = el('li');
  li.append(knopf);
  return li;
}

function zeigeRezepte() {
  const rezepte = [...daten.recipes].sort(nachName);
  rz.liste.replaceChildren(...rezepte.map(rezeptZeile));
  rz.anzahl.textContent = `${anzahlText(rezepte.length, 'Rezept', 'Rezepte')} · Werte pro Portion`;
  rz.anzahl.hidden = rezepte.length === 0;
  rz.leer.hidden = rezepte.length > 0;
}

// Die Zutaten aus dem Formular, die schon eine gültige Grammzahl haben (für die Live-Summe)
function rzGueltigeZutaten() {
  const liste = [];
  for (const z of rzZutaten) {
    const g = pruefeGramm(z.text);
    if (g.ok) liste.push({ foodId: z.foodId, grams: g.gramm });
  }
  return liste;
}

function aktualisiereRezeptVorschau() {
  const p = pruefePortionen(rz.formular.elements.portions.value);
  const zutaten = rzGueltigeZutaten();
  const { summe, proPortion } = rezeptWerte({ portions: p.ok ? p.portionen : 1, ingredients: zutaten }, daten.foods);
  const hatWerte = zutaten.length > 0;
  fuelleVorschau(rz.summe, hatWerte ? summe : null);
  fuelleVorschau(rz.proPortion, hatWerte && p.ok ? proPortion : null);
  rz.proPortionTitel.textContent = p.ok && p.portionen !== 1
    ? `Pro Portion (Summe ÷ ${formatZahl(p.portionen, p.portionen % 1 ? 1 : 0)})`
    : 'Pro Portion';

  // kcal neben jeder Zutat
  rz.zutaten.querySelectorAll('.rz-zutat').forEach((li) => {
    const z = rzZutaten[Number(li.dataset.index)];
    const food = daten.foods.find((f) => f.id === z?.foodId);
    const g = pruefeGramm(z?.text);
    li.querySelector('.rz-zutat-werte').textContent = food && g.ok
      ? `${formatZahl(naehrwerteFuer(food, g.gramm).kcal)} kcal`
      : '';
  });
}

function zutatZeile(z, index) {
  const food = daten.foods.find((f) => f.id === z.foodId);
  const li = el('li', 'rz-zutat');
  li.dataset.index = String(index);

  const oben = el('div', 'rz-zutat-oben');
  const name = el('span', 'rz-zutat-name', food ? food.name : 'Gelöschtes Lebensmittel');
  name.append(el('span', 'rz-zutat-werte'));

  const feld = el('input', 'eingabe');
  feld.type = 'text';
  feld.inputMode = 'decimal';
  feld.autocomplete = 'off';
  feld.enterKeyHint = 'done';
  feld.value = z.text;
  feld.setAttribute('aria-label', `Gramm ${food ? food.name : ''}`.trim());

  const entfernen = el('button', 'rz-entfernen', '×');
  entfernen.type = 'button';
  entfernen.setAttribute('aria-label', `${food ? food.name : 'Zutat'} entfernen`);

  oben.append(name, feld, el('span', 'rz-einheit', 'g'), entfernen);
  li.append(oben, el('span', 'feldfehler'));
  return li;
}

function zeigeZutaten() {
  rz.zutaten.replaceChildren(...rzZutaten.map(zutatZeile));
  aktualisiereRezeptVorschau();
}

function zeigeZutatenTreffer() {
  const sucht = rz.suche.value.trim() !== '';
  const treffer = sucht ? filtereLebensmittel(daten.foods, rz.suche.value).slice(0, RZ_TREFFER_MAX) : [];
  rz.treffer.replaceChildren(...treffer.map(lebensmittelZeile));
  rz.trefferLeer.hidden = !sucht || treffer.length > 0;
}

// Zeigt Fehler aus pruefeRezept an (leeres Objekt = alle Fehler weg)
function zeigeRezeptFehler(fehler) {
  rz.formular.querySelectorAll('[data-fehler-fuer]').forEach((e) => {
    e.textContent = fehler[e.dataset.fehlerFuer] ?? '';
  });
  for (const feld of ['name', 'portions']) {
    const eingabe = rz.formular.elements[feld];
    if (fehler[feld]) eingabe.setAttribute('aria-invalid', 'true');
    else eingabe.removeAttribute('aria-invalid');
  }
  rz.zutaten.querySelectorAll('.rz-zutat').forEach((li) => {
    const text = fehler.zutaten?.[li.dataset.index] ?? '';
    li.querySelector('.feldfehler').textContent = text;
    const feld = li.querySelector('input');
    if (text) feld.setAttribute('aria-invalid', 'true');
    else feld.removeAttribute('aria-invalid');
  });
}

function oeffneRezept(recipe) {
  rzBearbeiteId = recipe ? recipe.id : null;
  const f = rz.formular.elements;
  rz.titel.textContent = recipe ? 'Rezept bearbeiten' : 'Neues Rezept';
  f.name.value = recipe?.name ?? '';
  f.portions.value = zahlFuerFeld(recipe?.portions ?? 1);
  rzZutaten = (recipe?.ingredients ?? []).map((z) => ({ foodId: z.foodId, text: zahlFuerFeld(z.grams) }));
  rz.suche.value = '';
  zeigeZutatenTreffer();
  zeigeZutaten();
  zeigeRezeptFehler({});
  zeigeMeldung(rz.meldung, '');
  rz.loeschen.hidden = !recipe;

  rz.dialog.showModal();
  rz.dialog.scrollTop = 0;
  if (recipe) rz.titel.focus(); // beim Bearbeiten keine Tastatur aufklappen
  else f.name.focus();
}

function fuegeZutatHinzu(food) {
  let index = rzZutaten.findIndex((z) => z.foodId === food.id);
  if (index === -1) {
    rzZutaten.push({ foodId: food.id, text: '' });
    index = rzZutaten.length - 1;
    zeigeZutaten();
  }
  rz.suche.value = '';
  zeigeZutatenTreffer();
  rz.formular.querySelector('[data-fehler-fuer="zutatenLeer"]').textContent = '';
  // Gramm-Feld der Zutat aktivieren (Zahlentastatur geht auf)
  const feld = rz.zutaten.querySelector(`.rz-zutat[data-index="${index}"] input`);
  feld.focus();
  feld.select();
}

function speichereRezept(event) {
  event.preventDefault();
  const f = rz.formular.elements;
  const eingabe = {
    name: f.name.value,
    portions: f.portions.value,
    zutaten: rzZutaten.map((z) => ({ foodId: z.foodId, grams: z.text })),
  };
  const ergebnis = pruefeRezept(eingabe, daten.recipes, rzBearbeiteId);
  zeigeRezeptFehler(ergebnis.fehler);
  if (!ergebnis.ok) {
    zeigeMeldung(rz.meldung, '');
    if (ergebnis.fehler.name) f.name.focus();
    else if (ergebnis.fehler.portions) f.portions.focus();
    else if (ergebnis.fehler.zutatenLeer) rz.suche.focus();
    else {
      const erster = Math.min(...Object.keys(ergebnis.fehler.zutaten ?? {}).map(Number));
      rz.zutaten.querySelector(`.rz-zutat[data-index="${erster}"] input`)?.focus();
    }
    return;
  }

  const neueListe = rzBearbeiteId
    ? daten.recipes.map((r) => (r.id === rzBearbeiteId ? { ...r, ...ergebnis.werte } : r))
    : [...daten.recipes, { id: neueId(ergebnis.werte.name, daten.recipes.map((r) => r.id), 'rezept'), ...ergebnis.werte }];

  if (speichern('recipes', neueListe)) {
    rz.dialog.close();
    zeigeRezepte();
    zeigeDatenstand();
  } else {
    zeigeMeldung(rz.meldung, speicherHinweis);
  }
}

async function loescheRezept() {
  const recipe = daten.recipes.find((r) => r.id === rzBearbeiteId);
  if (!recipe) return;
  const antwort = await frage({
    titel: 'Rezept löschen?',
    text: `„${recipe.name}“ wird gelöscht. Schon eingetragene Tage bleiben unverändert.`,
    knoepfe: [
      { text: 'Abbrechen', wert: 'nein' },
      { text: 'Löschen', wert: 'ja', art: 'gefahr' },
    ],
  });
  if (antwort !== 'ja') return;

  if (speichern('recipes', daten.recipes.filter((r) => r.id !== recipe.id))) {
    rz.dialog.close();
    zeigeRezepte();
    zeigeDatenstand();
  } else {
    zeigeMeldung(rz.meldung, speicherHinweis);
  }
}

rz.neu.addEventListener('click', () => oeffneRezept(null));
rz.liste.addEventListener('click', (e) => {
  const z = e.target.closest('.lm-zeile');
  if (!z) return;
  const recipe = daten.recipes.find((r) => r.id === z.dataset.id);
  if (recipe) oeffneRezept(recipe);
});
rz.suche.addEventListener('input', zeigeZutatenTreffer);
rz.treffer.addEventListener('click', (e) => {
  const z = e.target.closest('.lm-zeile');
  if (!z) return;
  const food = daten.foods.find((x) => x.id === z.dataset.id);
  if (food) fuegeZutatHinzu(food);
});
rz.zutaten.addEventListener('input', (e) => {
  const li = e.target.closest('.rz-zutat');
  if (!li) return;
  rzZutaten[Number(li.dataset.index)].text = e.target.value;
  li.querySelector('.feldfehler').textContent = '';
  e.target.removeAttribute('aria-invalid');
  aktualisiereRezeptVorschau();
});
rz.zutaten.addEventListener('click', (e) => {
  const knopf = e.target.closest('.rz-entfernen');
  if (!knopf) return;
  rzZutaten.splice(Number(knopf.closest('.rz-zutat').dataset.index), 1);
  zeigeZutaten();
});
rz.formular.addEventListener('input', (e) => {
  // Fehler bei Name/Portionen verschwindet, sobald man darin tippt
  if (!['name', 'portions'].includes(e.target.name)) return;
  rz.formular.querySelector(`[data-fehler-fuer="${e.target.name}"]`).textContent = '';
  e.target.removeAttribute('aria-invalid');
  if (e.target.name === 'portions') aktualisiereRezeptVorschau();
});
rz.formular.addEventListener('keydown', (e) => {
  // Enter in Suche oder Gramm-Feld: nur Tastatur schließen, nicht gleich speichern
  if (e.key === 'Enter' && (e.target === rz.suche || e.target.closest('.rz-zutat'))) {
    e.preventDefault();
    e.target.blur();
  }
});
rz.formular.addEventListener('submit', speichereRezept);
rz.abbrechen.addEventListener('click', () => rz.dialog.close());
rz.loeschen.addEventListener('click', loescheRezept);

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
zeigeRezepte();
zeigeHeute();
