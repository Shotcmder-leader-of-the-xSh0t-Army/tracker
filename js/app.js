// Oberfläche der App. Rechnen passiert NICHT hier, sondern in logic.js.
import {
  aendereGramm, aenderePortionen, aktualisiereZuletzt, anzahlText, datumAnzeige, datumsSchluessel,
  eintraegeSortiert, eintragsId, filtereLebensmittel, formatZahl, gekochtText, grammText, hatZiele, nachName,
  naehrwerteFuer, neueId, neuerEintrag, neuerRezeptEintrag, neuerTopf, neuerTopfEintrag, offeneToepfe,
  portionenText, portionsKnoepfe, pro100Aus, pruefeFertigGewicht, pruefeGramm, pruefeKochen,
  pruefeLebensmittel, pruefePortionen, pruefeRezept, pruefeTopf, rezeptWerte, rezepteMitLebensmittel,
  summeEintraege, tageMitEintrag, tageMitGeaendertemEintrag, tageOhneEintrag, toepfeMitLeerem, uhrzeit,
  verschiebeTag, zahlFuerFeld, zielFortschritt, zielRestText, zielWert, zielZahl, zieleText, zuletztGramm,
  zuletztMitDaten, zuletztPortionen, pruefeZiele, ZIEL_FELDER,
  backupDateiname, backupText, backupUebersicht, backupZeitText, erstelleBackup, pruefeBackup, uebersichtText,
  hatTagesinfo, pruefeTagesinfo, tageMitTagesinfo, tagesinfoText,
  datumLang, erstelleExport, exportDateiname, exportUebersicht, exportZeitraum,
  importZusammenfassung, leseProdukte, produktWerteText, uebernehmeProdukte,
  QUELLE_OFF, findeNachBarcode, offUrl, produktAusOpenFoodFacts, pruefeBarcode,
} from './logic.js';
import {
  AKTUELLE_VERSION, BEREICHE, Arbeitsspeicher, ersetzeAlles, fehlerText, lade, migriereBackup, speichere, starte,
} from './storage.js';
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
  scannen: document.getElementById('lm-scannen'),
  dialog: document.getElementById('lm-dialog'),
  formular: document.getElementById('lm-formular'),
  titel: document.getElementById('lm-titel'),
  info: document.getElementById('lm-info'),
  quelle: document.getElementById('lm-quelle'),
  meldung: document.getElementById('lm-meldung'),
  abbrechen: document.getElementById('lm-abbrechen'),
  loeschen: document.getElementById('lm-loeschen'),
};

// Reihenfolge der Felder im Formular (für "zum ersten Fehler springen")
const LM_FELDER = ['name', 'kcal', 'protein', 'carbs', 'fat', 'unitName', 'unitGrams', 'barcode'];

let bearbeiteId = null; // id des Lebensmittels im Formular, null = neues
let lmQuelle = null; // bisherige Quelle der Werte (z. B. "Open Food Facts"), null = keine
let lmDanach = null; // Funktion, die nach dem Speichern mit dem Lebensmittel aufgerufen wird (z. B. Gramm-Eingabe)

// Name eines Lebensmittels, bei geschätzten Werten mit "ca."-Schildchen
function lebensmittelName(food) {
  const name = el('span', 'lm-name', food.name);
  if (food.note !== 'Etikett' && food.note !== QUELLE_OFF) {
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

// Hinweis "Werte von Open Food Facts" nur, solange der Haken "von der Packung" aus ist
function zeigeQuelle() {
  lm.quelle.hidden = !(lmQuelle === QUELLE_OFF && !lm.formular.elements.packung.checked);
}

/**
 * Öffnet das Lebensmittel-Formular.
 * food: zum Bearbeiten, null = neues Lebensmittel
 * optionen (nach dem Scannen):
 *   vorlage: Werte für ein NEUES Lebensmittel { name, kcal, protein, carbs, fat, unit, barcode } (fehlende = null)
 *   fehlend: Felder, die orange markiert werden (vom Etikett abtippen)
 *   quelle:  z. B. "Open Food Facts"
 *   titel, info: Überschrift und Hinweis oben
 *   danach:  Funktion, die nach dem Speichern mit dem Lebensmittel aufgerufen wird
 */
function oeffneLebensmittel(food, optionen = {}) {
  const { vorlage = null, fehlend = [], quelle = null, titel = '', info = '', danach = null } = optionen;
  const w = food ?? vorlage;
  bearbeiteId = food ? food.id : null;
  lmQuelle = food ? (food.note ?? null) : quelle;
  lmDanach = danach;
  const f = lm.formular.elements;
  const zahl = (wert) => (typeof wert === 'number' ? zahlFuerFeld(wert) : '');
  lm.titel.textContent = titel || (food ? 'Lebensmittel bearbeiten' : 'Neues Lebensmittel');
  f.name.value = w?.name ?? '';
  f.kcal.value = zahl(w?.kcal);
  f.protein.value = zahl(w?.protein);
  f.carbs.value = zahl(w?.carbs);
  f.fat.value = zahl(w?.fat);
  f.unitName.value = w?.unit?.name ?? '';
  f.unitGrams.value = w?.unit ? zahlFuerFeld(w.unit.grams) : '';
  f.barcode.value = w?.barcode ?? '';
  f.packung.checked = food ? food.note === 'Etikett' : false; // neue: erst mal "ca." bzw. Open Food Facts
  zeigeFeldfehler({});
  zeigeFormularMeldung('');
  lm.info.textContent = info;
  lm.info.hidden = !info;
  zeigeQuelle();

  // Fehlende Werte orange markieren
  for (const feld of LM_FELDER) {
    const markiert = fehlend.includes(feld);
    f[feld].classList.toggle('fehlt', markiert);
    f[feld].placeholder = markiert ? 'fehlt' : '';
  }
  lm.loeschen.hidden = !food;

  lm.dialog.showModal();
  lm.formular.scrollTop = 0;
  if (food || (vorlage && fehlend.length === 0)) lm.titel.focus(); // keine Tastatur, alles ist schon ausgefüllt
  else f[LM_FELDER.find((feld) => fehlend.includes(feld)) ?? 'name'].focus();
}

function speichereLebensmittel(event) {
  event.preventDefault();
  const f = lm.formular.elements;
  const eingabe = {
    name: f.name.value, kcal: f.kcal.value, protein: f.protein.value, carbs: f.carbs.value,
    fat: f.fat.value, unitName: f.unitName.value, unitGrams: f.unitGrams.value,
    barcode: f.barcode.value, packung: f.packung.checked, quelle: lmQuelle,
  };
  const ergebnis = pruefeLebensmittel(eingabe, daten.foods, bearbeiteId);
  zeigeFeldfehler(ergebnis.fehler);
  if (!ergebnis.ok) {
    zeigeFormularMeldung('');
    const erstes = LM_FELDER.find((feld) => ergebnis.fehler[feld]) ?? (ergebnis.fehler.makros ? 'protein' : null);
    if (erstes) f[erstes].focus();
    return;
  }

  const id = bearbeiteId ?? neueId(ergebnis.werte.name, daten.foods.map((food) => food.id));
  const neueListe = bearbeiteId
    ? daten.foods.map((food) => (food.id === bearbeiteId ? { ...food, ...ergebnis.werte } : food))
    : [...daten.foods, { id, ...ergebnis.werte }];

  if (speichern('foods', neueListe)) {
    const danach = lmDanach;
    lm.dialog.close();
    zeigeLebensmittel();
    zeigeRezepte(); // Rezept-Werte ändern sich mit
    zeigeDatenstand();
    const gespeichert = daten.foods.find((food) => food.id === id);
    if (danach && gespeichert) danach(gespeichert);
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
  e.target.classList.remove('fehlt'); // orange Markierung weg, sobald man etwas eintippt
  if (name === 'packung') zeigeQuelle();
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
  kcalEinheit: document.getElementById('summe-kcal-einheit'),
  kcalBalken: document.getElementById('balken-kcal'),
  kcalRest: document.getElementById('rest-kcal'),
  makros: document.getElementById('summe-makros'),
  zieleFestlegen: document.getElementById('ziele-festlegen'),
  tagesinfo: document.getElementById('tagesinfo'),
  tagesinfoText: document.getElementById('tagesinfo-text'),
  tagesinfoTipp: document.getElementById('tagesinfo-tipp'),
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

  const day = daten.days?.[angezeigterTag];
  const eintraege = eintraegeSortiert(day);
  const summe = summeEintraege(eintraege);
  zeigeSummeUndZiele(summe, daten.goals);

  // Tagesinfo-Zeile: ohne Infos "Ruhetag – antippen zum Ergänzen"
  ht.tagesinfoText.textContent = tagesinfoText(day);
  ht.tagesinfoTipp.hidden = hatTagesinfo(day);
  ht.tagesinfo.setAttribute('aria-label', `Tagesinfo: ${tagesinfoText(day)} – bearbeiten`);

  ht.liste.replaceChildren(...eintraege.map(eintragZeile));
  ht.leer.hidden = eintraege.length > 0;
}

// Stellt die Breite eines Balkens ein (anteil 0 bis 1)
function setzeBalken(balken, anteil) {
  balken.querySelector('.balken-fuellung').style.width = `${(anteil * 100).toFixed(1)}%`;
}

function neuerBalken(anteil) {
  const balken = el('div', 'balken');
  balken.setAttribute('aria-hidden', 'true'); // die Zahlen daneben sagen dasselbe
  balken.append(el('span', 'balken-fuellung'));
  setzeBalken(balken, anteil);
  return balken;
}

// Protein, KH, Fett mit Beschriftung
const MAKROS = [['protein', 'Protein'], ['carbs', 'KH'], ['fat', 'Fett']];

/**
 * Oberer Kasten der Heute-Seite: Summen und – falls Ziele gesetzt sind – Ist / Ziel mit Balken.
 * Über dem Ziel bleibt alles in derselben ruhigen Farbe, ohne Warnung (PLAN.md Abschnitt 8).
 */
function zeigeSummeUndZiele(summe, goals) {
  // kcal
  const kcalZiel = zielWert(goals, 'kcal');
  ht.kcal.textContent = formatZahl(summe.kcal);
  ht.kcalEinheit.textContent = kcalZiel === null ? 'kcal' : `/ ${zielZahl(kcalZiel)} kcal`;
  ht.kcalBalken.hidden = kcalZiel === null;
  ht.kcalRest.hidden = kcalZiel === null;
  if (kcalZiel !== null) {
    setzeBalken(ht.kcalBalken, zielFortschritt(summe.kcal, kcalZiel).anteil);
    ht.kcalRest.textContent = zielRestText(summe.kcal, kcalZiel, 0, 'kcal');
  }

  // Protein, KH, Fett: ohne Makro-Ziele drei Spalten wie bisher, sonst je eine Zeile mit Balken
  const mitMakroZielen = MAKROS.some(([feld]) => zielWert(goals, feld) !== null);
  ht.makros.className = mitMakroZielen ? 'ziel-zeilen' : 'summe-makros';
  ht.makros.replaceChildren(...MAKROS.map(([feld, name]) => {
    if (!mitMakroZielen) {
      const p = el('p');
      p.append(el('span', 'summe-wert', makroText(summe[feld])), el('span', 'summe-name', name));
      return p;
    }
    const ziel = zielWert(goals, feld);
    const reihe = el('div', 'ziel-zeile');
    const kopf = el('p', 'ziel-kopf');
    const links = el('span', 'ziel-links');
    links.append(el('span', 'ziel-name', name));
    if (ziel !== null) links.append(el('span', 'ziel-rest', zielRestText(summe[feld], ziel, 1, 'g')));
    const wert = el('span', 'ziel-wert', ziel === null ? makroText(summe[feld]) : formatZahl(summe[feld], 1));
    if (ziel !== null) wert.append(el('span', 'ziel-von', ` / ${zielZahl(ziel)} g`));
    kopf.append(links, wert);
    reihe.append(kopf);
    if (ziel !== null) reihe.append(neuerBalken(zielFortschritt(summe[feld], ziel).anteil));
    return reihe;
  }));

  // Gar keine Ziele: kleiner Hinweis zum Festlegen
  ht.zieleFestlegen.hidden = hatZiele(goals);
}

function geheZuTag(tag) {
  angezeigterTag = tag;
  zeigeHeute();
}

ht.zurueck.addEventListener('click', () => geheZuTag(verschiebeTag(angezeigterTag, -1)));
ht.vor.addEventListener('click', () => geheZuTag(verschiebeTag(angezeigterTag, 1)));
ht.datum.addEventListener('click', () => geheZuTag(heuteSchluessel()));
ht.zieleFestlegen.addEventListener('click', () => oeffneZiele());
ht.tagesinfo.addEventListener('click', () => oeffneTagesinfo());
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
  zeigeOffeneToepfe(); // "heute gekocht" wird zu "gestern gekocht"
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
let gewaehlt = null; // Auswahl: { art: 'food', food }, { art: 'recipe', recipe } oder { art: 'batch', batch }
let nachKochen = false; // true = Dialog kommt direkt aus dem Topf-Rechner ("Meinen Teller jetzt eintragen")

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

// Offener Topf in der Auswahl, Werte pro 100 g
function topfAuswahlZeile(batch) {
  const knopf = zeile(el('span', 'lm-name', batch.name),
    `${gekochtText(batch.date, heuteSchluessel())} · pro 100 g`, batch.per100);
  knopf.dataset.art = 'batch';
  knopf.dataset.id = batch.id;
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
  const offen = offeneToepfe(daten.batches);
  let teile;
  if (!sucht) {
    // Offene Töpfe ganz oben, dann "Zuletzt gegessen"
    const zuletzt = zuletztMitDaten(daten.recent, daten.foods, daten.recipes);
    teile = [
      ...gruppe('Offene Töpfe · Werte pro 100 g', offen.map(topfAuswahlZeile)),
      ...gruppe('Zuletzt gegessen', zuletzt.map((z) => (z.recipe ? rezeptAuswahlZeile(z) : zuletztZeile(z)))),
    ];
    ein.leer.textContent = 'Tippe oben den Namen eines Lebensmittels oder Rezepts ein.';
  } else {
    const toepfe = filtereLebensmittel(offen, ein.suche.value);
    const rezepte = filtereLebensmittel(daten.recipes, ein.suche.value);
    const foods = filtereLebensmittel(daten.foods, ein.suche.value);
    teile = [
      ...gruppe('Offene Töpfe · Werte pro 100 g', toepfe.map(topfAuswahlZeile)),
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
  nachKochen = false;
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
  if (p.ok && gewaehlt?.art === 'batch') werte = naehrwerteFuer(gewaehlt.batch.per100, p.menge);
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

  // Direkt nach dem Kochen: "Später" statt "Abbrechen", kein Weg zurück zur Suche
  ein.zurueck.hidden = nachKochen;
  ein.abbrechen.textContent = nachKochen ? 'Später' : 'Abbrechen';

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

// Teller aus einem offenen Topf. Keine vorbefüllte Menge – der Teller wird jedes Mal gewogen.
function waehleTopf(batch) {
  gewaehlt = { art: 'batch', batch };
  const vorne = nachKochen ? 'Als offener Topf gespeichert' : gekochtText(batch.date, heuteSchluessel());
  zeigeMengeTeil({
    titelEl: el('span', 'lm-name', batch.name),
    info: `${vorne} · pro 100 g: ${werteZeile(batch.per100)}`,
    feldname: 'Mein Teller in Gramm',
    knoepfe: [],
    startwert: null,
    tastatur: true,
  });
}

// Direkt nach dem Speichern im Topf-Rechner: "Meinen Teller jetzt eintragen" (immer für heute)
function oeffneTeller(batch) {
  eintragenTag = heuteSchluessel();
  nachKochen = true;
  ein.suche.value = '';
  ein.dialog.showModal();
  waehleTopf(batch);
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
  let entry;
  if (gewaehlt.art === 'recipe') entry = neuerRezeptEintrag(gewaehlt.recipe, daten.foods, p.menge, uhrzeit(jetzt), id);
  else if (gewaehlt.art === 'batch') entry = neuerTopfEintrag(gewaehlt.batch, p.menge, uhrzeit(jetzt), id);
  else entry = neuerEintrag(gewaehlt.food, p.menge, uhrzeit(jetzt), id);

  if (!speichern('days', tageMitEintrag(daten.days, eintragenTag, entry))) {
    zeigeMeldung(ein.meldung, speicherHinweis);
    return;
  }
  // Offene Töpfe stehen ohnehin oben – sie kommen nicht in "Zuletzt gegessen".
  // Klappt "Zuletzt gegessen" nicht, ist der Eintrag trotzdem gespeichert (Hinweis erscheint oben)
  if (gewaehlt.art === 'recipe') {
    speichern('recent', aktualisiereZuletzt(daten.recent, { type: 'recipe', id: gewaehlt.recipe.id, portions: p.menge }));
  } else if (gewaehlt.art === 'food') {
    speichern('recent', aktualisiereZuletzt(daten.recent, { type: 'food', id: gewaehlt.food.id, grams: p.menge }));
  }

  ein.dialog.close();
  if (nachKochen) {
    // Nach dem Kochen auf die Heute-Seite wechseln, damit man den Teller sieht
    angezeigterTag = eintragenTag;
    location.hash = '#heute';
  }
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
  if (z.dataset.art === 'batch') {
    const batch = daten.batches.find((b) => b.id === z.dataset.id && b.open);
    if (batch) waehleTopf(batch);
    return;
  }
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

// ----- Barcode scannen (Schritt 12) -----

const sc = {
  dialog: document.getElementById('sc-dialog'),
  formular: document.getElementById('sc-formular'),
  titel: document.getElementById('sc-titel'),
  kamera: document.getElementById('sc-kamera'),
  video: document.getElementById('sc-video'),
  status: document.getElementById('sc-status'),
  fehler: document.getElementById('sc-fehler'),
  weiter: document.getElementById('sc-weiter'),
  abbrechen: document.getElementById('sc-abbrechen'),
};
const scFeld = sc.formular.elements.barcode;

// Welche Strichcodes erkannt werden (Lebensmittel haben fast immer EAN-13 oder EAN-8)
const BARCODE_FORMATE = ['ean_13', 'ean_8', 'upc_a', 'upc_e'];
// Wie lange auf Open Food Facts gewartet wird, bevor aufgegeben wird
const OFF_WARTEZEIT_MS = 10000;

let scZweck = 'lebensmittel'; // 'lebensmittel' (Lebensmittel-Tab) oder 'eintragen' (Eintragen-Dialog)
let scStrom = null; // laufende Kamera
let scTakt = null; // Zeitgeber für die Erkennung
let scLauf = 0; // zählt jedes Öffnen hoch – so werden Ergebnisse eines geschlossenen Scanners ignoriert
let scAbbruch = null; // bricht eine laufende Abfrage bei Open Food Facts ab

function scStatus(text) {
  sc.status.textContent = text;
  sc.status.hidden = !text;
}

// Kamera aus – wird beim Schließen des Fensters IMMER aufgerufen
function stoppeKamera() {
  clearTimeout(scTakt);
  scTakt = null;
  scStrom?.getTracks().forEach((spur) => spur.stop());
  scStrom = null;
  sc.video.srcObject = null;
  sc.kamera.hidden = true;
}

// Kann dieser Browser Barcodes selbst erkennen? (Chrome auf Android: ja; Chrome auf Windows: nein)
async function erkennungVerfuegbar() {
  if (!('BarcodeDetector' in window) || !navigator.mediaDevices?.getUserMedia) return false;
  try {
    const formate = await window.BarcodeDetector.getSupportedFormats();
    return BARCODE_FORMATE.some((f) => formate.includes(f));
  } catch {
    return false;
  }
}

async function starteKamera(lauf) {
  if (!(await erkennungVerfuegbar())) {
    scStatus('Dieses Gerät kann Barcodes nicht mit der Kamera erkennen. Tippe die Nummer unter dem Strichcode ein.');
    scFeld.focus();
    return;
  }
  let strom;
  try {
    strom = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false });
  } catch (err) {
    if (lauf !== scLauf) return;
    scStatus(err?.name === 'NotAllowedError'
      ? 'Die Kamera ist nicht erlaubt. Du kannst die Nummer unten eintippen – oder in den Browser-Einstellungen die Kamera für diese Seite erlauben.'
      : 'Die Kamera lässt sich gerade nicht starten. Tippe die Nummer unten ein.');
    scFeld.focus();
    return;
  }
  // Scanner inzwischen geschlossen? Dann Kamera sofort wieder aus.
  if (lauf !== scLauf || !sc.dialog.open) {
    strom.getTracks().forEach((spur) => spur.stop());
    return;
  }
  scStrom = strom;
  sc.video.srcObject = strom;
  sc.kamera.hidden = false;
  try { await sc.video.play(); } catch { /* startet trotzdem, sobald Bilder kommen */ }
  scStatus('Halte den Strichcode in den Rahmen.');

  const erkenner = new window.BarcodeDetector({ formats: BARCODE_FORMATE });
  const suche = async () => {
    if (lauf !== scLauf || !scStrom) return;
    try {
      if (sc.video.readyState >= 2) {
        const treffer = await erkenner.detect(sc.video);
        const code = treffer.map((t) => pruefeBarcode(t.rawValue)).find((p) => p.ok && p.barcode)?.barcode;
        if (code && lauf === scLauf && scStrom) {
          navigator.vibrate?.(50); // kurzes Summen als Bestätigung, falls das Handy das kann
          stoppeKamera();
          scFeld.value = code;
          barcodeGefunden(code, lauf);
          return;
        }
      }
    } catch { /* einzelnes Bild nicht lesbar – einfach weiter versuchen */ }
    scTakt = setTimeout(suche, 250);
  };
  suche();
}

/** Öffnet das Scan-Fenster. zweck: 'lebensmittel' oder 'eintragen' */
function oeffneScanner(zweck) {
  scZweck = zweck;
  scLauf += 1;
  scFeld.value = '';
  scFeld.disabled = false;
  sc.weiter.disabled = false;
  zeigeGrammFehler(scFeld, sc.fehler, '');
  scStatus('Kamera wird gestartet …');
  sc.kamera.hidden = true;
  sc.dialog.showModal();
  sc.titel.focus(); // keine Tastatur – sie würde das Kamerabild verdecken
  starteKamera(scLauf);
}

// Ergebnis an der richtigen Stelle zeigen: bekanntes Produkt öffnen bzw. Gramm-Eingabe
function zeigeBekanntes(food) {
  if (scZweck === 'eintragen') {
    waehleLebensmittel(food, zuletztGramm(daten.recent, food.id) || food.unit?.grams || null);
  } else {
    oeffneLebensmittel(food, { info: 'Dieses Produkt hast du schon gespeichert.' });
  }
}

// Nach dem Speichern eines neuen Produkts: im Eintragen-Dialog direkt weiter zur Gramm-Eingabe
function nachNeuemProdukt() {
  if (scZweck !== 'eintragen') return null;
  return (food) => waehleLebensmittel(food, food.unit?.grams || null);
}

// Fragt Open Food Facts. Ergebnis: { art: 'gefunden', produkt } | { art: 'unbekannt' } | { art: 'fehler', text }
async function frageOpenFoodFacts(barcode) {
  if (navigator.onLine === false) {
    return { art: 'fehler', text: 'Keine Internetverbindung – Open Food Facts ist gerade nicht erreichbar.' };
  }
  scAbbruch = new AbortController();
  const zeitgeber = setTimeout(() => scAbbruch?.abort(), OFF_WARTEZEIT_MS);
  try {
    const antwort = await fetch(offUrl(barcode), { signal: scAbbruch.signal });
    if (antwort.status === 404) return { art: 'unbekannt' };
    if (!antwort.ok) return { art: 'fehler', text: 'Open Food Facts antwortet gerade nicht.' };
    const produkt = produktAusOpenFoodFacts(await antwort.json(), barcode);
    return produkt.gefunden ? { art: 'gefunden', produkt } : { art: 'unbekannt' };
  } catch (err) {
    return {
      art: 'fehler',
      text: err?.name === 'AbortError'
        ? 'Open Food Facts hat nicht rechtzeitig geantwortet.'
        : 'Keine Verbindung zu Open Food Facts (kein Internet?).',
    };
  } finally {
    clearTimeout(zeitgeber);
    scAbbruch = null;
  }
}

async function barcodeGefunden(barcode, lauf) {
  // 1. Schon eines meiner Produkte?
  const bekannt = findeNachBarcode(daten.foods, barcode);
  if (bekannt) {
    sc.dialog.close();
    zeigeBekanntes(bekannt);
    return;
  }

  // 2. Bei Open Food Facts nachschlagen (gesendet wird nur der Barcode)
  scStatus('Suche bei Open Food Facts …');
  scFeld.disabled = true;
  sc.weiter.disabled = true;
  const ergebnis = await frageOpenFoodFacts(barcode);
  if (lauf !== scLauf || !sc.dialog.open) return; // inzwischen abgebrochen
  sc.dialog.close();

  if (ergebnis.art === 'gefunden') {
    const { werte, fehlend } = ergebnis.produkt;
    oeffneLebensmittel(null, {
      vorlage: werte,
      fehlend,
      quelle: QUELLE_OFF,
      titel: 'Gefunden – bitte prüfen',
      info: fehlend.length > 0
        ? 'Werte von Open Food Facts. Orange markierte Felder fehlen dort – bitte vom Etikett abtippen.'
        : 'Werte von Open Food Facts. Bitte kurz mit der Packung vergleichen und dann speichern.',
      danach: nachNeuemProdukt(),
    });
  } else {
    const grund = ergebnis.art === 'unbekannt'
      ? 'Dieses Produkt gibt es bei Open Food Facts nicht.'
      : ergebnis.text;
    oeffneLebensmittel(null, {
      vorlage: { barcode },
      info: `${grund} Bitte die Werte vom Etikett abtippen – der Barcode ist schon eingetragen.`,
      danach: nachNeuemProdukt(),
    });
  }
}

sc.formular.addEventListener('submit', (e) => {
  e.preventDefault();
  if (scFeld.disabled) return;
  const p = pruefeBarcode(scFeld.value);
  if (!p.ok || !p.barcode) {
    zeigeGrammFehler(scFeld, sc.fehler, p.ok ? 'Bitte die Nummer unter dem Strichcode eintippen.' : p.fehler);
    scFeld.focus();
    return;
  }
  stoppeKamera();
  scFeld.blur(); // Tastatur zu
  barcodeGefunden(p.barcode, scLauf);
});
scFeld.addEventListener('input', () => zeigeGrammFehler(scFeld, sc.fehler, ''));
sc.abbrechen.addEventListener('click', () => sc.dialog.close());
// Egal wie das Fenster zugeht (Abbrechen, Zurück-Geste, Treffer): Kamera aus, laufende Abfrage abbrechen
sc.dialog.addEventListener('close', () => {
  scLauf += 1;
  stoppeKamera();
  scAbbruch?.abort();
});
lm.scannen.addEventListener('click', () => oeffneScanner('lebensmittel'));
document.getElementById('eintragen-scannen').addEventListener('click', () => oeffneScanner('eintragen'));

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

// ===== Heute-Tab: Tagesinfo (Training, Gewicht, Notiz) =====

const ti = {
  dialog: document.getElementById('ti-dialog'),
  formular: document.getElementById('ti-formular'),
  titel: document.getElementById('ti-titel'),
  datum: document.getElementById('ti-datum'),
  beschreibungFeld: document.getElementById('ti-beschreibung-feld'),
  meldung: document.getElementById('ti-meldung'),
  abbrechen: document.getElementById('ti-abbrechen'),
  leeren: document.getElementById('ti-leeren'),
};

const TI_FELDER = ['beschreibung', 'gewicht', 'notiz'];

let tiTag = null; // Tag, dessen Tagesinfo im Dialog bearbeitet wird

// Feld "Was?" nur bei Training zeigen
function zeigeTrainingFeld() {
  ti.beschreibungFeld.hidden = ti.formular.elements.training.value !== 'ja';
}

function zeigeTagesinfoFehler(fehler) {
  for (const feld of TI_FELDER) {
    ti.formular.querySelector(`[data-fehler-fuer="${feld}"]`).textContent = fehler[feld] ?? '';
    const eingabe = ti.formular.elements[feld];
    if (fehler[feld]) eingabe.setAttribute('aria-invalid', 'true');
    else eingabe.removeAttribute('aria-invalid');
  }
}

function oeffneTagesinfo() {
  tiTag = angezeigterTag;
  const day = daten.days?.[tiTag];
  const f = ti.formular.elements;
  f.training.value = day?.training != null ? 'ja' : 'nein';
  f.beschreibung.value = day?.training ?? '';
  f.gewicht.value = typeof day?.weight === 'number' ? zahlFuerFeld(day.weight) : '';
  f.notiz.value = day?.note ?? '';
  const anzeige = datumAnzeige(tiTag, heuteSchluessel());
  ti.datum.textContent = anzeige.titel ? `${anzeige.titel}, ${anzeige.datum}` : anzeige.datum;
  zeigeTrainingFeld();
  zeigeTagesinfoFehler({});
  zeigeMeldung(ti.meldung, '');
  ti.leeren.hidden = !hatTagesinfo(day);
  ti.dialog.showModal();
  ti.titel.focus(); // Tastatur nicht gleich aufklappen
}

// Speichert die Tagesinfo des Tags im Dialog. true = hat geklappt
function speichereTagesinfoWerte(werte) {
  if (speichern('days', tageMitTagesinfo(daten.days, tiTag, werte))) {
    ti.dialog.close();
    zeigeHeute();
    zeigeDatenstand();
    return true;
  }
  zeigeMeldung(ti.meldung, speicherHinweis);
  return false;
}

function speichereTagesinfo(event) {
  event.preventDefault();
  const f = ti.formular.elements;
  const ergebnis = pruefeTagesinfo({
    training: f.training.value === 'ja',
    beschreibung: f.beschreibung.value,
    gewicht: f.gewicht.value,
    notiz: f.notiz.value,
  });
  zeigeTagesinfoFehler(ergebnis.fehler);
  if (!ergebnis.ok) {
    zeigeMeldung(ti.meldung, '');
    f[TI_FELDER.find((feld) => ergebnis.fehler[feld])].focus();
    return;
  }
  speichereTagesinfoWerte(ergebnis.werte);
}

async function leereTagesinfo() {
  const antwort = await frage({
    titel: 'Tagesinfo leeren?',
    text: 'Training, Gewicht und Notiz für diesen Tag werden entfernt. Deine Einträge bleiben unverändert.',
    knoepfe: [
      { text: 'Abbrechen', wert: 'nein' },
      { text: 'Leeren', wert: 'ja', art: 'gefahr' },
    ],
  });
  if (antwort === 'ja') speichereTagesinfoWerte({ training: null, weight: null, note: '' });
}

ti.formular.addEventListener('change', (e) => {
  if (e.target.name !== 'training') return;
  zeigeTrainingFeld();
  if (e.target.value === 'ja') ti.formular.elements.beschreibung.focus();
});
ti.formular.addEventListener('input', (e) => {
  const fehlerEl = ti.formular.querySelector(`[data-fehler-fuer="${e.target.name}"]`);
  if (fehlerEl) fehlerEl.textContent = '';
  e.target.removeAttribute('aria-invalid');
});
ti.formular.addEventListener('submit', speichereTagesinfo);
ti.abbrechen.addEventListener('click', () => ti.dialog.close());
ti.leeren.addEventListener('click', leereTagesinfo);

// ===== Zutaten-Liste (im Rezept-Formular und im Topf-Rechner) =====

// So viele Treffer zeigt die Zutaten-Suche höchstens
const ZUTATEN_TREFFER_MAX = 8;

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

/**
 * Zutaten mit Gramm-Feldern, Entfernen-Knopf und Suche zum Hinzufügen.
 * teile: { liste, suche, treffer, trefferLeer, leerFehler } – die HTML-Elemente dafür
 * beiAenderung: wird aufgerufen, wenn sich Zutaten oder Mengen ändern (für die Live-Summe)
 */
function zutatenListe({ liste, suche, treffer, trefferLeer, leerFehler }, beiAenderung) {
  let zutaten = []; // [{ foodId, text }] – text = Inhalt des Gramm-Feldes

  // kcal neben jeder Zutat
  function zeigeKcal() {
    liste.querySelectorAll('.rz-zutat').forEach((li) => {
      const z = zutaten[Number(li.dataset.index)];
      const food = daten.foods.find((f) => f.id === z?.foodId);
      const g = pruefeGramm(z?.text);
      li.querySelector('.rz-zutat-werte').textContent = food && g.ok
        ? `${formatZahl(naehrwerteFuer(food, g.gramm).kcal)} kcal`
        : '';
    });
  }

  function zeige() {
    liste.replaceChildren(...zutaten.map(zutatZeile));
    zeigeKcal();
    beiAenderung();
  }

  function zeigeTreffer() {
    const sucht = suche.value.trim() !== '';
    const gefunden = sucht ? filtereLebensmittel(daten.foods, suche.value).slice(0, ZUTATEN_TREFFER_MAX) : [];
    treffer.replaceChildren(...gefunden.map(lebensmittelZeile));
    trefferLeer.hidden = !sucht || gefunden.length > 0;
  }

  function fuegeHinzu(food) {
    let index = zutaten.findIndex((z) => z.foodId === food.id);
    if (index === -1) {
      zutaten.push({ foodId: food.id, text: '' });
      index = zutaten.length - 1;
      zeige();
    }
    suche.value = '';
    zeigeTreffer();
    leerFehler.textContent = '';
    // Gramm-Feld der Zutat aktivieren (Zahlentastatur geht auf)
    const feld = liste.querySelector(`.rz-zutat[data-index="${index}"] input`);
    feld.focus();
    feld.select();
  }

  suche.addEventListener('input', zeigeTreffer);
  treffer.addEventListener('click', (e) => {
    const z = e.target.closest('.lm-zeile');
    if (!z) return;
    const food = daten.foods.find((x) => x.id === z.dataset.id);
    if (food) fuegeHinzu(food);
  });
  liste.addEventListener('input', (e) => {
    const li = e.target.closest('.rz-zutat');
    if (!li) return;
    zutaten[Number(li.dataset.index)].text = e.target.value;
    li.querySelector('.feldfehler').textContent = '';
    e.target.removeAttribute('aria-invalid');
    zeigeKcal();
    beiAenderung();
  });
  liste.addEventListener('click', (e) => {
    const knopf = e.target.closest('.rz-entfernen');
    if (!knopf) return;
    zutaten.splice(Number(knopf.closest('.rz-zutat').dataset.index), 1);
    zeige();
  });
  // Enter in Suche oder Gramm-Feld: nur Tastatur schließen, nicht gleich speichern
  for (const bereich of [suche, liste]) {
    bereich.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && e.target.matches('input')) {
        e.preventDefault();
        e.target.blur();
      }
    });
  }

  return {
    /** Neue Zutaten ins Formular: [{ foodId, grams }] */
    setze(neu) {
      zutaten = (neu ?? []).map((z) => ({ foodId: z.foodId, text: zahlFuerFeld(z.grams) }));
      suche.value = '';
      zeigeTreffer();
      zeige();
    },
    /** Zutaten so, wie sie eingetippt sind: [{ foodId, grams: "Text" }] */
    eingaben() {
      return zutaten.map((z) => ({ foodId: z.foodId, grams: z.text }));
    },
    /** Nur die Zutaten mit gültiger Grammzahl (für die Live-Summe): [{ foodId, grams }] */
    gueltige() {
      const ergebnis = [];
      for (const z of zutaten) {
        const g = pruefeGramm(z.text);
        if (g.ok) ergebnis.push({ foodId: z.foodId, grams: g.gramm });
      }
      return ergebnis;
    },
    /** Fehler je Zutat anzeigen: { index: "Text" } (leer = alle Fehler weg) */
    zeigeFehler(fehlerJeZutat = {}) {
      liste.querySelectorAll('.rz-zutat').forEach((li) => {
        const text = fehlerJeZutat[li.dataset.index] ?? '';
        li.querySelector('.feldfehler').textContent = text;
        const feld = li.querySelector('input');
        if (text) feld.setAttribute('aria-invalid', 'true');
        else feld.removeAttribute('aria-invalid');
      });
    },
    /** Springt in das Gramm-Feld mit der kleinsten fehlerhaften Nummer */
    fokussiereErstenFehler(fehlerJeZutat = {}) {
      const erster = Math.min(...Object.keys(fehlerJeZutat).map(Number));
      liste.querySelector(`.rz-zutat[data-index="${erster}"] input`)?.focus();
    },
  };
}

// ===== Kochen-Tab: Offene Töpfe =====

const ot = {
  titel: document.getElementById('ot-titel'),
  liste: document.getElementById('ot-liste'),
};

// Zeile mit Infos links/rechts (nicht antippbar) und einem kleinen Knopf daneben
function zeileMitKnopf(inhalt, knopfText, kennung) {
  const li = el('li', 'zeile-mit-knopf');
  const knopf = el('button', 'knopf knopf-zweit knopf-klein', knopfText);
  knopf.type = 'button';
  Object.assign(knopf.dataset, kennung); // z. B. { leer: id } → data-leer
  li.append(inhalt, knopf);
  return li;
}

function zeigeOffeneToepfe() {
  const offen = offeneToepfe(daten.batches);
  const heute = heuteSchluessel();
  ot.liste.replaceChildren(...offen.map((batch) => {
    const info = el('div', 'zeile-info');
    const links = el('span', 'lm-links');
    links.append(
      el('span', 'lm-name', batch.name),
      el('span', 'lm-portion', `${gekochtText(batch.date, heute)} · ${grammText(batch.cookedWeight)}`),
    );
    const rechts = el('span', 'lm-rechts');
    rechts.append(
      el('span', 'lm-kcal', `${formatZahl(batch.per100.kcal)} kcal`),
      el('span', 'lm-protein', `${makroText(batch.per100.protein)} Protein`),
    );
    info.append(links, rechts);
    return zeileMitKnopf(info, 'Topf leer', { leer: batch.id });
  }));
  ot.titel.hidden = offen.length === 0;
}

async function leereTopf(batchId) {
  const batch = daten.batches.find((b) => b.id === batchId);
  if (!batch) return;
  const antwort = await frage({
    titel: 'Topf leer?',
    text: `„${batch.name}“ (${gekochtText(batch.date, heuteSchluessel())}) verschwindet aus der Auswahl. ` +
      'Schon eingetragene Teller bleiben unverändert.',
    knoepfe: [
      { text: 'Abbrechen', wert: 'nein' },
      { text: 'Topf leer', wert: 'ja', art: 'haupt' },
    ],
  });
  if (antwort !== 'ja') return;
  // Klappt das Speichern nicht, erscheint oben ein Hinweis
  if (speichern('batches', toepfeMitLeerem(daten.batches, batch.id))) zeigeOffeneToepfe();
}

ot.liste.addEventListener('click', (e) => {
  const knopf = e.target.closest('[data-leer]');
  if (knopf) leereTopf(knopf.dataset.leer);
});

// ===== Kochen-Tab: Rezepte =====

const rz = {
  neu: document.getElementById('rz-neu'),
  anzahl: document.getElementById('rz-anzahl'),
  liste: document.getElementById('rz-liste'),
  leer: document.getElementById('rz-leer'),
  dialog: document.getElementById('rz-dialog'),
  formular: document.getElementById('rz-formular'),
  titel: document.getElementById('rz-titel'),
  summe: document.getElementById('rz-summe'),
  proPortionTitel: document.getElementById('rz-pro-portion-titel'),
  proPortion: document.getElementById('rz-pro-portion'),
  meldung: document.getElementById('rz-meldung'),
  abbrechen: document.getElementById('rz-abbrechen'),
  loeschen: document.getElementById('rz-loeschen'),
};

const rzZutaten = zutatenListe({
  liste: document.getElementById('rz-zutaten'),
  suche: document.getElementById('rz-suche'),
  treffer: document.getElementById('rz-treffer'),
  trefferLeer: document.getElementById('rz-treffer-leer'),
  leerFehler: rz.formular.querySelector('[data-fehler-fuer="zutatenLeer"]'),
}, aktualisiereRezeptVorschau);

let rzBearbeiteId = null; // id des Rezepts im Formular, null = neues

function rezeptZeile(recipe) {
  const { proPortion, fehlend } = rezeptWerte(recipe, daten.foods);
  const teile = [
    portionenText(recipe.portions),
    anzahlText((recipe.ingredients ?? []).length, 'Zutat', 'Zutaten'),
  ];
  if (fehlend.length > 0) teile.push(`${anzahlText(fehlend.length, 'Zutat fehlt', 'Zutaten fehlen')}`);
  const knopf = zeile(el('span', 'lm-name', recipe.name), teile.join(' · '), proPortion);
  knopf.dataset.id = recipe.id;
  // Antippen der Zeile = bearbeiten, Knopf daneben = Topf-Rechner starten
  return zeileMitKnopf(knopf, 'Kochen', { kochen: recipe.id });
}

function zeigeRezepte() {
  const rezepte = [...daten.recipes].sort(nachName);
  rz.liste.replaceChildren(...rezepte.map(rezeptZeile));
  rz.anzahl.textContent = `${anzahlText(rezepte.length, 'Rezept', 'Rezepte')} · Werte pro Portion`;
  rz.anzahl.hidden = rezepte.length === 0;
  rz.leer.hidden = rezepte.length > 0;
}

function aktualisiereRezeptVorschau() {
  const p = pruefePortionen(rz.formular.elements.portions.value);
  const zutaten = rzZutaten.gueltige();
  const { summe, proPortion } = rezeptWerte({ portions: p.ok ? p.portionen : 1, ingredients: zutaten }, daten.foods);
  const hatWerte = zutaten.length > 0;
  fuelleVorschau(rz.summe, hatWerte ? summe : null);
  fuelleVorschau(rz.proPortion, hatWerte && p.ok ? proPortion : null);
  rz.proPortionTitel.textContent = p.ok && p.portionen !== 1
    ? `Pro Portion (Summe ÷ ${formatZahl(p.portionen, p.portionen % 1 ? 1 : 0)})`
    : 'Pro Portion';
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
  rzZutaten.zeigeFehler(fehler.zutaten);
}

function oeffneRezept(recipe) {
  rzBearbeiteId = recipe ? recipe.id : null;
  const f = rz.formular.elements;
  rz.titel.textContent = recipe ? 'Rezept bearbeiten' : 'Neues Rezept';
  f.name.value = recipe?.name ?? '';
  f.portions.value = zahlFuerFeld(recipe?.portions ?? 1);
  rzZutaten.setze(recipe?.ingredients ?? []); // erst nach den Portionen (Live-Summe braucht sie)
  zeigeRezeptFehler({});
  zeigeMeldung(rz.meldung, '');
  rz.loeschen.hidden = !recipe;

  rz.dialog.showModal();
  rz.dialog.scrollTop = 0;
  if (recipe) rz.titel.focus(); // beim Bearbeiten keine Tastatur aufklappen
  else f.name.focus();
}

function speichereRezept(event) {
  event.preventDefault();
  const f = rz.formular.elements;
  const eingabe = {
    name: f.name.value,
    portions: f.portions.value,
    zutaten: rzZutaten.eingaben(),
  };
  const ergebnis = pruefeRezept(eingabe, daten.recipes, rzBearbeiteId);
  zeigeRezeptFehler(ergebnis.fehler);
  if (!ergebnis.ok) {
    zeigeMeldung(rz.meldung, '');
    if (ergebnis.fehler.name) f.name.focus();
    else if (ergebnis.fehler.portions) f.portions.focus();
    else if (ergebnis.fehler.zutatenLeer) document.getElementById('rz-suche').focus();
    else rzZutaten.fokussiereErstenFehler(ergebnis.fehler.zutaten);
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
    text: `„${recipe.name}“ wird gelöscht. Schon eingetragene Tage und offene Töpfe bleiben unverändert.`,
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
  const kochen = e.target.closest('[data-kochen]');
  if (kochen) {
    const recipe = daten.recipes.find((r) => r.id === kochen.dataset.kochen);
    if (recipe) oeffneTopfRechner(recipe);
    return;
  }
  const z = e.target.closest('.lm-zeile');
  if (!z) return;
  const recipe = daten.recipes.find((r) => r.id === z.dataset.id);
  if (recipe) oeffneRezept(recipe);
});
rz.formular.addEventListener('input', (e) => {
  // Fehler bei Name/Portionen verschwindet, sobald man darin tippt
  if (!['name', 'portions'].includes(e.target.name)) return;
  rz.formular.querySelector(`[data-fehler-fuer="${e.target.name}"]`).textContent = '';
  e.target.removeAttribute('aria-invalid');
  if (e.target.name === 'portions') aktualisiereRezeptVorschau();
});
rz.formular.addEventListener('submit', speichereRezept);
rz.abbrechen.addEventListener('click', () => rz.dialog.close());
rz.loeschen.addEventListener('click', loescheRezept);

// ===== Kochen-Tab: Topf-Rechner =====

const tr = {
  ohneRezept: document.getElementById('tr-ohne-rezept'),
  dialog: document.getElementById('tr-dialog'),
  formular: document.getElementById('tr-formular'),
  titel: document.getElementById('tr-titel'),
  suche: document.getElementById('tr-suche'),
  summe: document.getElementById('tr-summe'),
  toepfe: document.getElementById('tr-toepfe'),
  keineToepfe: document.getElementById('tr-keine-toepfe'),
  gewichtName: document.getElementById('tr-gewicht-name'),
  netto: document.getElementById('tr-netto'),
  pro100: document.getElementById('tr-pro100'),
  standard: document.getElementById('tr-standard'),
  meldung: document.getElementById('tr-meldung'),
  abbrechen: document.getElementById('tr-abbrechen'),
};
const trGewicht = tr.formular.elements.gewicht;

const trZutaten = zutatenListe({
  liste: document.getElementById('tr-zutaten'),
  suche: tr.suche,
  treffer: document.getElementById('tr-treffer'),
  trefferLeer: document.getElementById('tr-treffer-leer'),
  leerFehler: tr.formular.querySelector('[data-fehler-fuer="zutatenLeer"]'),
}, aktualisiereKochVorschau);

// Wert der Auswahl "Nettogewicht direkt" (kann keine Topf-Kennung sein, die beginnen nie mit "-")
const NETTO = '-netto-';

let trRezeptId = null; // aus welchem Rezept gekocht wird, null = ohne Rezept
let letzteWaage = null; // zuletzt gewählter Topf (oder NETTO) – wird beim nächsten Kochen vorausgewählt

// Der ausgewählte Topf, null = Nettogewicht direkt
function gewaehlterTopf() {
  const wert = tr.formular.querySelector('input[name="topf"]:checked')?.value;
  return daten.pots.find((p) => p.id === wert) ?? null;
}

function zeigeTopfAuswahl() {
  const toepfe = [...daten.pots].sort(nachName);
  const vorwahl = letzteWaage === NETTO || toepfe.some((p) => p.id === letzteWaage)
    ? letzteWaage
    : (toepfe[0]?.id ?? NETTO);
  const optionen = [
    ...toepfe.map((p) => ({ wert: p.id, name: p.name, unter: `leer ${grammText(p.tare)}` })),
    { wert: NETTO, name: 'Ich gebe das Nettogewicht direkt ein', unter: 'Gewicht nur vom Essen, ohne Topf' },
  ];
  tr.toepfe.replaceChildren(...optionen.map((o) => {
    const label = el('label', 'auswahl-zeile');
    const radio = el('input');
    radio.type = 'radio';
    radio.name = 'topf';
    radio.value = o.wert;
    radio.checked = o.wert === vorwahl;
    const text = el('span', 'lm-links');
    text.append(el('span', 'lm-name', o.name), el('span', 'lm-portion', o.unter));
    label.append(radio, text);
    return label;
  }));
  tr.keineToepfe.hidden = toepfe.length > 0;
  zeigeGewichtName();
}

function zeigeGewichtName() {
  tr.gewichtName.textContent = gewaehlterTopf()
    ? 'Gewicht mit Topf in Gramm'
    : 'Nettogewicht (nur das Essen) in Gramm';
}

function aktualisiereKochVorschau() {
  const zutaten = trZutaten.gueltige();
  const { summe } = rezeptWerte({ portions: 1, ingredients: zutaten }, daten.foods);
  const hatZutaten = zutaten.length > 0;
  fuelleVorschau(tr.summe, hatZutaten ? summe : null);

  const topf = gewaehlterTopf();
  const g = pruefeFertigGewicht(trGewicht.value, topf?.tare ?? null);
  tr.netto.textContent = topf && g.ok ? `Netto ohne Topf: ${grammText(g.netto)}` : '';
  fuelleVorschau(tr.pro100, hatZutaten && g.ok ? pro100Aus(summe, g.netto) : null);
}

// Zeigt Fehler aus pruefeKochen an (leeres Objekt = alle Fehler weg)
function zeigeKochFehler(fehler) {
  tr.formular.querySelectorAll('[data-fehler-fuer]').forEach((e) => {
    e.textContent = fehler[e.dataset.fehlerFuer] ?? '';
  });
  for (const feld of ['name', 'gewicht']) {
    const eingabe = tr.formular.elements[feld];
    if (fehler[feld]) eingabe.setAttribute('aria-invalid', 'true');
    else eingabe.removeAttribute('aria-invalid');
  }
  trZutaten.zeigeFehler(fehler.zutaten);
}

// recipe = null → "Neues Gericht ohne Rezept"
function oeffneTopfRechner(recipe) {
  trRezeptId = recipe ? recipe.id : null;
  const f = tr.formular.elements;
  tr.titel.textContent = recipe ? 'Kochen' : 'Neues Gericht';
  f.name.value = recipe?.name ?? '';
  trGewicht.value = '';
  f.standard.checked = false;
  tr.standard.hidden = !recipe;
  zeigeTopfAuswahl();
  trZutaten.setze(recipe?.ingredients ?? []); // mit den Standardmengen des Rezepts
  zeigeKochFehler({});
  zeigeMeldung(tr.meldung, '');

  tr.dialog.showModal();
  tr.dialog.scrollTop = 0;
  if (recipe) tr.titel.focus(); // keine Tastatur – erst mal die Mengen ansehen
  else f.name.focus();
}

function speichereKochen(event) {
  event.preventDefault();
  const f = tr.formular.elements;
  const topf = gewaehlterTopf();
  const ergebnis = pruefeKochen({
    name: f.name.value,
    zutaten: trZutaten.eingaben(),
    gewicht: trGewicht.value,
    tare: topf?.tare ?? null,
  }, daten.foods);
  zeigeKochFehler(ergebnis.fehler);
  if (!ergebnis.ok) {
    zeigeMeldung(tr.meldung, '');
    if (ergebnis.fehler.name) f.name.focus();
    else if (ergebnis.fehler.zutatenLeer) tr.suche.focus();
    else if (ergebnis.fehler.zutaten) trZutaten.fokussiereErstenFehler(ergebnis.fehler.zutaten);
    else trGewicht.focus();
    return;
  }

  const batch = neuerTopf(ergebnis.werte, heuteSchluessel(), daten.batches.map((b) => b.id));
  if (!speichern('batches', [...daten.batches, batch])) {
    zeigeMeldung(tr.meldung, speicherHinweis);
    return;
  }
  letzteWaage = topf ? topf.id : NETTO;

  // Mengen als neuen Standard fürs Rezept. Klappt das nicht, ist der Topf trotzdem gespeichert (Hinweis oben).
  if (f.standard.checked && trRezeptId) {
    const neueRezepte = daten.recipes.map((r) => (
      r.id === trRezeptId ? { ...r, ingredients: ergebnis.werte.ingredients } : r
    ));
    if (speichern('recipes', neueRezepte)) zeigeRezepte();
  }

  tr.dialog.close();
  zeigeOffeneToepfe();
  oeffneTeller(batch); // direkt danach: "Meinen Teller jetzt eintragen"
}

tr.ohneRezept.addEventListener('click', () => oeffneTopfRechner(null));
tr.toepfe.addEventListener('change', () => {
  zeigeGewichtName();
  tr.formular.querySelector('[data-fehler-fuer="gewicht"]').textContent = '';
  trGewicht.removeAttribute('aria-invalid');
  aktualisiereKochVorschau();
});
tr.formular.addEventListener('input', (e) => {
  // Fehler bei Name/Gewicht verschwindet, sobald man darin tippt
  if (!['name', 'gewicht'].includes(e.target.name)) return;
  tr.formular.querySelector(`[data-fehler-fuer="${e.target.name}"]`).textContent = '';
  e.target.removeAttribute('aria-invalid');
  if (e.target.name === 'gewicht') aktualisiereKochVorschau();
});
tr.formular.addEventListener('keydown', (e) => {
  // Enter im Gewicht-Feld: nur Tastatur schließen, nicht gleich speichern
  if (e.key === 'Enter' && e.target === trGewicht) {
    e.preventDefault();
    trGewicht.blur();
  }
});
tr.formular.addEventListener('submit', speichereKochen);
tr.abbrechen.addEventListener('click', () => tr.dialog.close());

// ===== Einstellungen: Tagesziele =====

const zl = {
  text: document.getElementById('zl-text'),
  bearbeiten: document.getElementById('zl-bearbeiten'),
  dialog: document.getElementById('zl-dialog'),
  formular: document.getElementById('zl-formular'),
  titel: document.getElementById('zl-titel'),
  meldung: document.getElementById('zl-meldung'),
  abbrechen: document.getElementById('zl-abbrechen'),
  entfernen: document.getElementById('zl-entfernen'),
};

function zeigeZiele() {
  const gesetzt = hatZiele(daten.goals);
  zl.text.textContent = gesetzt ? zieleText(daten.goals) : 'Noch keine Ziele. Ohne Ziele zeigt die Heute-Seite nur die Summen.';
  zl.bearbeiten.textContent = gesetzt ? 'Ziele bearbeiten' : 'Ziele festlegen';
}

function zeigeZieleFehler(fehler) {
  for (const feld of ZIEL_FELDER) {
    zl.formular.querySelector(`[data-fehler-fuer="${feld}"]`).textContent = fehler[feld] ?? '';
    const eingabe = zl.formular.elements[feld];
    if (fehler[feld]) eingabe.setAttribute('aria-invalid', 'true');
    else eingabe.removeAttribute('aria-invalid');
  }
}

function oeffneZiele() {
  const f = zl.formular.elements;
  for (const feld of ZIEL_FELDER) {
    const ziel = zielWert(daten.goals, feld);
    f[feld].value = ziel === null ? '' : zahlFuerFeld(ziel);
  }
  zeigeZieleFehler({});
  zeigeMeldung(zl.meldung, '');
  zl.entfernen.hidden = !hatZiele(daten.goals);
  zl.dialog.showModal();
  f.kcal.focus();
}

// Nach dem Speichern: Einstellungen und Heute-Seite neu anzeigen
function zieleGespeichert() {
  zl.dialog.close();
  zeigeZiele();
  zeigeHeute();
}

function speichereZiele(event) {
  event.preventDefault();
  const f = zl.formular.elements;
  const eingabe = Object.fromEntries(ZIEL_FELDER.map((feld) => [feld, f[feld].value]));
  const ergebnis = pruefeZiele(eingabe);
  zeigeZieleFehler(ergebnis.fehler);
  if (!ergebnis.ok) {
    zeigeMeldung(zl.meldung, '');
    f[ZIEL_FELDER.find((feld) => ergebnis.fehler[feld])].focus();
    return;
  }
  if (speichern('goals', ergebnis.werte)) zieleGespeichert();
  else zeigeMeldung(zl.meldung, speicherHinweis);
}

async function entferneZiele() {
  const antwort = await frage({
    titel: 'Alle Ziele entfernen?',
    text: 'Die Heute-Seite zeigt dann nur noch die Summen. Deine Einträge bleiben unverändert.',
    knoepfe: [
      { text: 'Abbrechen', wert: 'nein' },
      { text: 'Entfernen', wert: 'ja', art: 'gefahr' },
    ],
  });
  if (antwort !== 'ja') return;
  if (speichern('goals', null)) zieleGespeichert();
  else zeigeMeldung(zl.meldung, speicherHinweis);
}

zl.bearbeiten.addEventListener('click', oeffneZiele);
zl.formular.addEventListener('input', (e) => {
  const fehlerEl = zl.formular.querySelector(`[data-fehler-fuer="${e.target.name}"]`);
  if (fehlerEl) fehlerEl.textContent = '';
  e.target.removeAttribute('aria-invalid');
});
zl.formular.addEventListener('submit', speichereZiele);
zl.abbrechen.addEventListener('click', () => zl.dialog.close());
zl.entfernen.addEventListener('click', entferneZiele);

// ===== Einstellungen: Töpfe mit Leergewicht =====

const tp = {
  liste: document.getElementById('tp-liste'),
  leer: document.getElementById('tp-leer'),
  neu: document.getElementById('tp-neu'),
  dialog: document.getElementById('tp-dialog'),
  formular: document.getElementById('tp-formular'),
  titel: document.getElementById('tp-titel'),
  meldung: document.getElementById('tp-meldung'),
  abbrechen: document.getElementById('tp-abbrechen'),
  loeschen: document.getElementById('tp-loeschen'),
};

let tpBearbeiteId = null; // id des Topfs im Formular, null = neuer

function zeigeToepfe() {
  const toepfe = [...daten.pots].sort(nachName);
  tp.liste.replaceChildren(...toepfe.map((pot) => {
    const knopf = el('button', 'lm-zeile');
    knopf.type = 'button';
    knopf.dataset.id = pot.id;
    const links = el('span', 'lm-links');
    links.append(el('span', 'lm-name', pot.name));
    const rechts = el('span', 'lm-rechts');
    rechts.append(el('span', 'lm-kcal', grammText(pot.tare)), el('span', 'lm-protein', 'leer'));
    knopf.append(links, rechts);
    const li = el('li');
    li.append(knopf);
    return li;
  }));
  tp.leer.hidden = toepfe.length > 0;
}

function zeigeTopfFormFehler(fehler) {
  for (const feld of ['name', 'tare']) {
    tp.formular.querySelector(`[data-fehler-fuer="${feld}"]`).textContent = fehler[feld] ?? '';
    const eingabe = tp.formular.elements[feld];
    if (fehler[feld]) eingabe.setAttribute('aria-invalid', 'true');
    else eingabe.removeAttribute('aria-invalid');
  }
}

function oeffneTopf(pot) {
  tpBearbeiteId = pot ? pot.id : null;
  const f = tp.formular.elements;
  tp.titel.textContent = pot ? 'Topf bearbeiten' : 'Neuer Topf';
  f.name.value = pot?.name ?? '';
  f.tare.value = pot ? zahlFuerFeld(pot.tare) : '';
  zeigeTopfFormFehler({});
  zeigeMeldung(tp.meldung, '');
  tp.loeschen.hidden = !pot;
  tp.dialog.showModal();
  if (pot) tp.titel.focus();
  else f.name.focus();
}

function speichereTopf(event) {
  event.preventDefault();
  const f = tp.formular.elements;
  const ergebnis = pruefeTopf({ name: f.name.value, tare: f.tare.value }, daten.pots, tpBearbeiteId);
  zeigeTopfFormFehler(ergebnis.fehler);
  if (!ergebnis.ok) {
    zeigeMeldung(tp.meldung, '');
    f[ergebnis.fehler.name ? 'name' : 'tare'].focus();
    return;
  }
  const neueListe = tpBearbeiteId
    ? daten.pots.map((p) => (p.id === tpBearbeiteId ? { ...p, ...ergebnis.werte } : p))
    : [...daten.pots, { id: neueId(ergebnis.werte.name, daten.pots.map((p) => p.id), 'topf'), ...ergebnis.werte }];
  if (speichern('pots', neueListe)) {
    tp.dialog.close();
    zeigeToepfe();
  } else {
    zeigeMeldung(tp.meldung, speicherHinweis);
  }
}

async function loescheTopf() {
  const pot = daten.pots.find((p) => p.id === tpBearbeiteId);
  if (!pot) return;
  const antwort = await frage({
    titel: 'Topf löschen?',
    text: `„${pot.name}“ wird gelöscht. Gekochte Gerichte und eingetragene Tage bleiben unverändert.`,
    knoepfe: [
      { text: 'Abbrechen', wert: 'nein' },
      { text: 'Löschen', wert: 'ja', art: 'gefahr' },
    ],
  });
  if (antwort !== 'ja') return;
  if (speichern('pots', daten.pots.filter((p) => p.id !== pot.id))) {
    tp.dialog.close();
    zeigeToepfe();
  } else {
    zeigeMeldung(tp.meldung, speicherHinweis);
  }
}

tp.neu.addEventListener('click', () => oeffneTopf(null));
tp.liste.addEventListener('click', (e) => {
  const z = e.target.closest('.lm-zeile');
  if (!z) return;
  const pot = daten.pots.find((p) => p.id === z.dataset.id);
  if (pot) oeffneTopf(pot);
});
tp.formular.addEventListener('input', (e) => {
  const fehlerEl = tp.formular.querySelector(`[data-fehler-fuer="${e.target.name}"]`);
  if (fehlerEl) fehlerEl.textContent = '';
  e.target.removeAttribute('aria-invalid');
});
tp.formular.addEventListener('submit', speichereTopf);
tp.abbrechen.addEventListener('click', () => tp.dialog.close());
tp.loeschen.addEventListener('click', loescheTopf);

// ===== Einstellungen: Backup =====

const bk = {
  exportieren: document.getElementById('bk-exportieren'),
  importieren: document.getElementById('bk-importieren'),
  datei: document.getElementById('bk-datei'),
  fehler: document.getElementById('bk-fehler'),
  meldung: document.getElementById('bk-meldung'),
};

// Zeigt entweder eine Fehlermeldung oder eine ruhige Info unter den Knöpfen
function zeigeBackupMeldung({ fehler = '', info = '' }) {
  zeigeMeldung(bk.fehler, fehler);
  zeigeMeldung(bk.meldung, info);
}

// Lädt einen Text als Datei herunter (für Backup und Export für Claude)
function ladeDateiHerunter(text, name, typ) {
  const url = URL.createObjectURL(new Blob([text], { type: typ }));
  const link = el('a');
  link.href = url;
  link.download = name;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}

function exportiereBackup() {
  const backup = erstelleBackup(daten, AKTUELLE_VERSION, new Date());
  const name = backupDateiname(heuteSchluessel());
  ladeDateiHerunter(backupText(backup), name, 'application/json');
  zeigeBackupMeldung({ info: `Die Datei „${name}“ wird heruntergeladen.` });
}

function backupWaehlen() {
  if (nurLesen) {
    zeigeBackupMeldung({ fehler: 'Gerade kann nichts gespeichert werden (siehe Hinweis oben). Deshalb ist das Einspielen gesperrt.' });
    return;
  }
  zeigeBackupMeldung({});
  bk.datei.value = ''; // damit dieselbe Datei auch zweimal hintereinander gewählt werden kann
  bk.datei.click();
}

// Alle Bereiche neu aus dem Speicher laden und jede Ansicht neu zeichnen
function nachImportNeuZeigen() {
  for (const bereich of Object.keys(BEREICHE)) daten[bereich] = lade(speicher, bereich).wert;
  speicherHinweis = '';
  zeigeHinweise();
  zeigeDatenstand();
  zeigeLebensmittel();
  zeigeOffeneToepfe();
  zeigeRezepte();
  zeigeZiele();
  zeigeToepfe();
  zeigeHeute();
}

async function backupGewaehlt() {
  const datei = bk.datei.files?.[0];
  if (!datei) return;
  if (datei.size > 50 * 1024 * 1024) {
    zeigeBackupMeldung({ fehler: 'Die Datei ist viel zu groß für ein Backup dieser App. Es wurde nichts verändert.' });
    return;
  }
  let text;
  try {
    text = await datei.text();
  } catch {
    zeigeBackupMeldung({ fehler: 'Die Datei konnte nicht gelesen werden. Es wurde nichts verändert.' });
    return;
  }

  const geprueft = pruefeBackup(text, AKTUELLE_VERSION);
  if (!geprueft.ok) {
    zeigeBackupMeldung({ fehler: geprueft.fehler });
    return;
  }
  const migriert = migriereBackup(geprueft.backup);
  if (!migriert.ok) {
    zeigeBackupMeldung({ fehler: migriert.fehler });
    return;
  }

  const zeit = backupZeitText(geprueft.backup.erstellt);
  const antwort = await frage({
    titel: 'Backup einspielen?',
    text: [
      zeit ? `Backup vom ${zeit}:` : 'Im Backup:',
      uebersichtText(backupUebersicht(migriert.daten)),
      '',
      'Jetzt auf diesem Gerät:',
      uebersichtText(backupUebersicht(daten)),
      '',
      'Alle Daten auf diesem Gerät werden durch das Backup ersetzt.',
    ].join('\n'),
    knoepfe: [
      { text: 'Abbrechen', wert: 'nein' },
      { text: 'Ersetzen', wert: 'ja', art: 'gefahr' },
    ],
  });
  if (antwort !== 'ja') {
    zeigeBackupMeldung({ info: 'Abgebrochen. Es wurde nichts verändert.' });
    return;
  }

  const ergebnis = ersetzeAlles(speicher, migriert.daten);
  if (!ergebnis.ok) {
    zeigeBackupMeldung({ fehler: ergebnis.fehler });
    return;
  }
  nachImportNeuZeigen();
  zeigeBackupMeldung({ info: zeit ? `Das Backup vom ${zeit} ist eingespielt.` : 'Das Backup ist eingespielt.' });
}

bk.exportieren.addEventListener('click', exportiereBackup);
bk.importieren.addEventListener('click', backupWaehlen);
bk.datei.addEventListener('change', backupGewaehlt);

// ===== Einstellungen: Export für Claude (Format „tracker-export v1“) =====

const ex = {
  oeffnen: document.getElementById('ex-oeffnen'),
  dialog: document.getElementById('ex-dialog'),
  formular: document.getElementById('ex-formular'),
  titel: document.getElementById('ex-titel'),
  eigen: document.getElementById('ex-eigen'),
  info: document.getElementById('ex-info'),
  fehler: document.getElementById('ex-fehler'),
  teilen: document.getElementById('ex-teilen'),
  kopieren: document.getElementById('ex-kopieren'),
  herunterladen: document.getElementById('ex-herunterladen'),
  meldung: document.getElementById('ex-meldung'),
  text: document.getElementById('ex-text'),
  schliessen: document.getElementById('ex-schliessen'),
};

// Zuletzt gewählte Einstellungen im Dialog (gelten, bis die App geschlossen wird)
let exAuswahl = '7';
let exEinzelne = true;

// Kann der Browser Dateien ans Teilen-Menü des Handys geben?
function kannDateienTeilen() {
  try {
    if (typeof navigator.share !== 'function' || typeof navigator.canShare !== 'function') return false;
    return navigator.canShare({ files: [new File(['x'], 'probe.md', { type: 'text/plain' })] });
  } catch {
    return false;
  }
}

// Aktueller Zeitraum aus dem Dialog: { ok, von, bis } oder { ok: false, fehler }
function exportZeitraumAusDialog() {
  const f = ex.formular.elements;
  return exportZeitraum(f.zeitraum.value, heuteSchluessel(), f.von.value, f.bis.value);
}

function exportMeldung(text) {
  zeigeMeldung(ex.meldung, text);
  ex.text.hidden = true;
}

function aktualisiereExport() {
  const f = ex.formular.elements;
  ex.eigen.hidden = f.zeitraum.value !== 'eigen';
  const z = exportZeitraumAusDialog();
  ex.fehler.textContent = z.ok ? '' : z.fehler;
  if (z.ok) {
    const u = exportUebersicht(daten.days, z.von, z.bis);
    ex.info.textContent = `${datumLang(z.von)} – ${datumLang(z.bis)} · ${anzahlText(u.tage, 'Tag', 'Tage')}, davon ${formatZahl(u.getrackt)} mit Einträgen`;
  } else {
    ex.info.textContent = '';
  }
  for (const knopf of [ex.teilen, ex.kopieren, ex.herunterladen]) knopf.disabled = !z.ok;
  exportMeldung('');
}

function oeffneExport() {
  const f = ex.formular.elements;
  const heute = heuteSchluessel();
  f.zeitraum.value = exAuswahl;
  f.einzelne.checked = exEinzelne;
  if (!f.von.value) f.von.value = verschiebeTag(heute, -6);
  if (!f.bis.value) f.bis.value = heute;
  f.von.max = heute;
  f.bis.max = heute;
  // Ohne Teilen-Menü wird "Herunterladen" zum Hauptknopf
  const teilen = kannDateienTeilen();
  ex.teilen.hidden = !teilen;
  ex.herunterladen.classList.toggle('knopf-haupt', !teilen);
  aktualisiereExport();
  ex.dialog.showModal();
  ex.titel.focus();
}

// Der fertige Export: { name, text } oder null, wenn der Zeitraum nicht stimmt
function exportDatei() {
  const z = exportZeitraumAusDialog();
  if (!z.ok) return null;
  return {
    name: exportDateiname(z.von, z.bis),
    text: erstelleExport(daten, z.von, z.bis, ex.formular.elements.einzelne.checked),
  };
}

async function exportTeilen() {
  const d = exportDatei();
  if (!d) return;
  const datei = new File([d.text], d.name, { type: 'text/plain' });
  try {
    await navigator.share({ files: [datei], title: d.name });
    exportMeldung('');
  } catch (err) {
    if (err?.name === 'AbortError') return; // Teilen-Menü wurde einfach geschlossen
    exportMeldung('Teilen hat nicht geklappt. Nimm stattdessen „Herunterladen“ oder „Kopieren“.');
  }
}

async function exportKopieren() {
  const d = exportDatei();
  if (!d) return;
  try {
    await navigator.clipboard.writeText(d.text);
    exportMeldung('Kopiert. Du kannst den Text jetzt in einen Claude-Chat einfügen.');
  } catch {
    // Notlösung: Text anzeigen und markieren, damit man ihn selbst kopieren kann
    zeigeMeldung(ex.meldung, 'Automatisches Kopieren hat nicht geklappt. Der Text steht unten und ist markiert – halte darauf gedrückt und wähle „Kopieren“.');
    ex.text.value = d.text;
    ex.text.hidden = false;
    ex.text.focus();
    ex.text.select();
  }
}

function exportHerunterladen() {
  const d = exportDatei();
  if (!d) return;
  ladeDateiHerunter(d.text, d.name, 'text/markdown;charset=utf-8');
  exportMeldung(`Die Datei „${d.name}“ wird heruntergeladen.`);
}

ex.oeffnen.addEventListener('click', oeffneExport);
ex.formular.addEventListener('change', () => {
  const f = ex.formular.elements;
  exAuswahl = f.zeitraum.value;
  exEinzelne = f.einzelne.checked;
  aktualisiereExport();
});
ex.formular.addEventListener('submit', (e) => e.preventDefault());
ex.teilen.addEventListener('click', exportTeilen);
ex.kopieren.addEventListener('click', exportKopieren);
ex.herunterladen.addEventListener('click', exportHerunterladen);
ex.schliessen.addEventListener('click', () => ex.dialog.close());

// ===== Einstellungen: Produkte von Claude importieren (Format „tracker-produkte v1“) =====

const pi = {
  oeffnen: document.getElementById('pi-oeffnen'),
  ergebnis: document.getElementById('pi-ergebnis'),
  dialog: document.getElementById('pi-dialog'),
  einlesen: document.getElementById('pi-einlesen'),
  titel: document.getElementById('pi-titel'),
  dateiKnopf: document.getElementById('pi-datei-knopf'),
  datei: document.getElementById('pi-datei'),
  text: document.getElementById('pi-text'),
  pruefen: document.getElementById('pi-pruefen'),
  fehler: document.getElementById('pi-fehler'),
  abbrechen: document.getElementById('pi-abbrechen'),
  vorschau: document.getElementById('pi-vorschau'),
  zurueck: document.getElementById('pi-zurueck'),
  vorschauTitel: document.getElementById('pi-vorschau-titel'),
  zusammenfassung: document.getElementById('pi-zusammenfassung'),
  liste: document.getElementById('pi-liste'),
  meldung: document.getElementById('pi-meldung'),
  uebernehmen: document.getElementById('pi-uebernehmen'),
  abbrechen2: document.getElementById('pi-abbrechen-2'),
};

// Die gelesenen Zeilen der aktuellen Vorschau
let piZeilen = [];

// Status-Schildchen in der Vorschau: Text und CSS-Klasse
const PI_STATUS = {
  neu: ['neu', 'pi-neu'],
  ersetzt: ['ersetzt vorhandenes', 'pi-ersetzt'],
  fehler: ['Fehler', 'pi-fehler'],
};

function oeffneProduktImport() {
  zeigeMeldung(pi.ergebnis, '');
  if (nurLesen) {
    zeigeMeldung(pi.ergebnis, 'Gerade kann nichts gespeichert werden (siehe Hinweis oben). Deshalb ist der Import gesperrt.');
    return;
  }
  pi.text.value = '';
  piZeilen = [];
  zeigeEinlesen('');
  pi.dialog.showModal();
  pi.titel.focus();
}

function zeigeEinlesen(fehler) {
  pi.vorschau.hidden = true;
  pi.einlesen.hidden = false;
  zeigeMeldung(pi.fehler, fehler);
}

// Liest den Text, zeigt bei Problemen den Fehler oder sonst die Vorschau
function produkteLesen(text) {
  const e = leseProdukte(text, daten.foods);
  if (!e.ok) {
    zeigeEinlesen(e.fehler);
    return;
  }
  piZeilen = e.zeilen;
  zeigeVorschau();
}

function vorschauZeile(z, index) {
  const li = el('li');
  const label = el('label', 'pi-zeile');
  const haken = el('input');
  haken.type = 'checkbox';
  haken.dataset.index = String(index);
  // Fehler-Zeilen sind abgewählt und lassen sich nicht anhaken
  haken.checked = z.status !== 'fehler';
  haken.disabled = z.status === 'fehler';

  const inhalt = el('span', 'pi-inhalt');
  const kopf = el('span', 'pi-kopf');
  const [statusText, statusKlasse] = PI_STATUS[z.status];
  kopf.append(
    el('span', 'pi-name', `${z.nr}. ${z.name || '(ohne Namen)'}`),
    el('span', `pi-status ${statusKlasse}`, statusText),
  );
  if (z.warnung) kopf.append(el('span', 'pi-status pi-warnung', 'Warnung'));
  inhalt.append(kopf);

  if (z.werte) {
    const w = z.werte;
    let zusatz = w.note === 'Etikett' ? 'Etikett' : 'ca.';
    if (w.unit) zusatz += ` · 1 ${w.unit.name} = ${formatZahl(w.unit.grams)} g`;
    if (w.barcode) zusatz += ` · Barcode ${w.barcode}`;
    inhalt.append(el('span', 'pi-werte', `${produktWerteText(w)} · ${zusatz}`));
  }
  if (z.alt) inhalt.append(el('span', 'pi-alt', `Vorher: ${produktWerteText(z.alt)}`));
  if (z.grund) inhalt.append(el('span', 'pi-grund', z.grund));
  if (z.warnung) inhalt.append(el('span', 'pi-hinweis', z.warnung));

  label.append(haken, inhalt);
  li.append(label);
  return li;
}

function zeigeVorschau() {
  pi.einlesen.hidden = true;
  pi.vorschau.hidden = false;
  pi.zusammenfassung.textContent = `${importZusammenfassung(piZeilen)}. Werte pro 100 g.`;
  pi.liste.replaceChildren(...piZeilen.map(vorschauZeile));
  zeigeMeldung(pi.meldung, '');
  aktualisiereUebernehmen();
  pi.vorschauTitel.focus();
}

function angehakteZeilen() {
  return [...pi.liste.querySelectorAll('input[type="checkbox"]:checked')]
    .map((haken) => piZeilen[Number(haken.dataset.index)])
    .filter((z) => z && z.status !== 'fehler');
}

function aktualisiereUebernehmen() {
  const anzahl = angehakteZeilen().length;
  pi.uebernehmen.textContent = anzahl === 0 ? 'Nichts ausgewählt' : `${anzahlText(anzahl, 'Produkt', 'Produkte')} übernehmen`;
  pi.uebernehmen.disabled = anzahl === 0;
}

async function produktDateiGewaehlt() {
  const datei = pi.datei.files?.[0];
  if (!datei) return;
  if (datei.size > 2 * 1024 * 1024) {
    zeigeEinlesen('Die Datei ist zu groß für eine Produktliste. Wähle die Datei von Claude (.md oder .txt).');
    return;
  }
  let text;
  try {
    text = await datei.text();
  } catch {
    zeigeEinlesen('Die Datei konnte nicht gelesen werden.');
    return;
  }
  produkteLesen(text);
}

function produkteUebernehmen() {
  const gewaehlt = angehakteZeilen();
  if (gewaehlt.length === 0) return;
  const r = uebernehmeProdukte(daten.foods, gewaehlt);
  if (!speichern('foods', r.foods)) {
    zeigeMeldung(pi.meldung, speicherHinweis || 'Speichern hat nicht geklappt. Es wurde nichts verändert.');
    return;
  }
  zeigeLebensmittel();
  zeigeRezepte(); // ersetzte Werte ändern auch die Rezept-Summen
  zeigeDatenstand();
  pi.dialog.close();
  const teile = [];
  if (r.neu) teile.push(`${anzahlText(r.neu, 'Produkt', 'Produkte')} hinzugefügt`);
  if (r.ersetzt) teile.push(`${anzahlText(r.ersetzt, 'Produkt', 'Produkte')} ersetzt`);
  zeigeMeldung(pi.ergebnis, `${teile.join(', ')}. Du findest sie jetzt beim Eintragen und im Tab „Lebensmittel“.`);
}

pi.oeffnen.addEventListener('click', oeffneProduktImport);
pi.dateiKnopf.addEventListener('click', () => {
  zeigeMeldung(pi.fehler, '');
  pi.datei.value = ''; // damit dieselbe Datei auch zweimal hintereinander gewählt werden kann
  pi.datei.click();
});
pi.datei.addEventListener('change', produktDateiGewaehlt);
pi.pruefen.addEventListener('click', () => {
  if (pi.text.value.trim() === '') {
    zeigeEinlesen('Bitte erst Text einfügen – oder „Datei wählen“ antippen.');
    pi.text.focus();
    return;
  }
  produkteLesen(pi.text.value);
});
pi.liste.addEventListener('change', aktualisiereUebernehmen);
pi.uebernehmen.addEventListener('click', produkteUebernehmen);
pi.zurueck.addEventListener('click', () => {
  zeigeEinlesen('');
  pi.titel.focus();
});
pi.abbrechen.addEventListener('click', () => pi.dialog.close());
pi.abbrechen2.addEventListener('click', () => pi.dialog.close());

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
zeigeOffeneToepfe();
zeigeRezepte();
zeigeZiele();
zeigeToepfe();
zeigeHeute();

// Offline-Helfer (sw.js) anmelden, damit die App auch ohne Internet startet.
// Klappt das nicht (alter Browser o. Ä.), läuft die App ganz normal weiter.
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}
