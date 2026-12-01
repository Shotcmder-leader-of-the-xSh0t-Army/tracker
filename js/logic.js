// Reine Rechen- und Umwandlungsfunktionen.
// Hier keine Browser-Funktionen (kein document, kein localStorage),
// damit alles mit `node --test` automatisch geprüft werden kann.

/**
 * Schreibt eine Zahl im deutschen Format: Komma als Dezimalzeichen,
 * Punkt als Tausendertrennzeichen. Beispiel: 1234.5 → "1.234,5"
 *
 * @param {number} wert
 * @param {number} nachkommastellen  wie viele Stellen nach dem Komma (Standard: 0)
 */
export function formatZahl(wert, nachkommastellen = 0) {
  const text = new Intl.NumberFormat('de-DE', {
    minimumFractionDigits: nachkommastellen,
    maximumFractionDigits: nachkommastellen,
  }).format(wert);
  // "-0" vermeiden, z. B. bei -0,04 mit einer Nachkommastelle
  return /^-0(,0*)?$/.test(text) ? text.slice(1) : text;
}

/**
 * Anzahl mit passendem Wort, z. B. anzahlText(1, 'Rezept', 'Rezepte') → "1 Rezept",
 * anzahlText(12, 'Rezept', 'Rezepte') → "12 Rezepte".
 */
export function anzahlText(anzahl, einzahl, mehrzahl) {
  return `${formatZahl(anzahl)} ${anzahl === 1 ? einzahl : mehrzahl}`;
}

/**
 * Zahl für ein Eingabefeld: Komma, kein Tausenderpunkt, höchstens 3 Nachkommastellen,
 * keine überflüssigen Nullen. Beispiel: 14.6 → "14,6", 1234 → "1234", 7 → "7"
 */
export function zahlFuerFeld(wert) {
  if (typeof wert !== 'number' || !Number.isFinite(wert)) return '';
  return new Intl.NumberFormat('de-DE', {
    useGrouping: false,
    maximumFractionDigits: 3,
  }).format(wert);
}

/**
 * Liest eine eingetippte Zahl. Komma und Punkt sind beide als Dezimalzeichen erlaubt.
 * "1.234" (Punkt vor genau 3 Ziffern) und "1.234,5" gelten als Tausenderpunkt.
 * Leer oder unlesbar → null.
 */
export function leseZahl(text) {
  let t = String(text ?? '').trim().replace(/\s/g, '');
  if (t === '') return null;
  if (t.includes(',')) {
    // Komma = Dezimalzeichen, Punkte davor = Tausenderpunkte
    if ((t.match(/,/g) ?? []).length > 1) return null;
    t = t.replace(/\.(?=\d{3}(\.|,))/g, '').replace(',', '.');
  } else if (/^-?[1-9]\d{0,2}(\.\d{3})+$/.test(t)) {
    t = t.replace(/\./g, ''); // z. B. "1.234" → 1234
  }
  if (!/^-?(\d+\.?\d*|\.\d+)$/.test(t)) return null;
  const zahl = Number(t);
  return Number.isFinite(zahl) ? zahl : null;
}

/**
 * Macht einen Text vergleichbar für die Suche: klein, ohne Akzente, Umlaute und
 * ihre Umschreibung gleich ("Brötchen", "Broetchen", "brotchen" → "brotchen"), ß = ss.
 */
export function suchText(text) {
  return String(text ?? '')
    .toLocaleLowerCase('de')
    .replace(/ß/g, 'ss')
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/ae/g, 'a').replace(/oe/g, 'o').replace(/ue/g, 'u')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Sortiert nach Name, deutsch-alphabetisch (Groß-/Kleinschreibung egal). */
export function nachName(a, b) {
  return a.name.localeCompare(b.name, 'de', { sensitivity: 'base' });
}

/**
 * Filtert Lebensmittel nach dem Suchtext und sortiert sie alphabetisch.
 * Jedes Wort der Suche muss im Namen vorkommen (Reihenfolge egal).
 * Gibt eine neue Liste zurück, die Originalliste bleibt unverändert.
 */
export function filtereLebensmittel(foods, suche) {
  const woerter = suchText(suche).split(' ').filter(Boolean);
  return foods
    .filter((f) => {
      const name = suchText(f.name);
      return woerter.every((w) => name.includes(w));
    })
    .sort(nachName);
}

/**
 * Kurzname (Kennung) aus einem Namen, im Stil der Startdaten:
 * "Tofu natur" → "tofu-natur", "Kürbiskerne" → "kuerbiskerne".
 * Ist der Kurzname schon vergeben, wird -2, -3 … angehängt.
 */
export function neueId(name, vorhandeneIds, ersatzwort = 'lebensmittel') {
  const belegt = new Set(vorhandeneIds);
  const basis = String(name ?? '')
    .toLocaleLowerCase('de')
    .replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss')
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    || ersatzwort;
  if (!belegt.has(basis)) return basis;
  for (let i = 2; ; i++) {
    if (!belegt.has(`${basis}-${i}`)) return `${basis}-${i}`;
  }
}

/** Alle Rezepte, in denen das Lebensmittel als Zutat vorkommt. */
export function rezepteMitLebensmittel(recipes, foodId) {
  return recipes.filter((r) => (r.ingredients ?? []).some((z) => z.foodId === foodId));
}

// Grenzen für Werte pro 100 g (wie beim Import von Claude, PLAN.md 9.2)
export const GRENZEN = { kcalMax: 950, makroMax: 100 };

function vergleichsName(text) {
  return String(text ?? '').trim().replace(/\s+/g, ' ').toLocaleLowerCase('de');
}

/**
 * Prüft die Eingaben aus dem Lebensmittel-Formular.
 *
 * eingabe: { name, kcal, protein, carbs, fat, unitName, unitGrams, barcode, packung, quelle }
 *          (alles Texte aus den Feldern, packung = true/false,
 *           quelle = bisherige Quelle, z. B. "Open Food Facts" – bleibt, solange packung aus ist)
 * vorhandene: alle gespeicherten Lebensmittel (für den Doppelt-Check)
 * eigeneId: beim Bearbeiten die id des Lebensmittels selbst, sonst null
 *
 * Ergebnis: { ok, fehler: { feldname: "Text" }, werte? }
 * werte (nur wenn ok): { name, kcal, protein, carbs, fat, unit, barcode, note } – ohne id
 */
export function pruefeLebensmittel(eingabe, vorhandene = [], eigeneId = null) {
  const fehler = {};
  const werte = {};

  // Name
  const name = String(eingabe.name ?? '').trim().replace(/\s+/g, ' ');
  if (name === '') {
    fehler.name = 'Bitte einen Namen eingeben.';
  } else if (vorhandene.some((f) => f.id !== eigeneId && vergleichsName(f.name) === vergleichsName(name))) {
    fehler.name = 'Es gibt schon ein Lebensmittel mit diesem Namen.';
  }
  werte.name = name;

  // Nährwerte pro 100 g
  const felder = [
    ['kcal', GRENZEN.kcalMax, ''],
    ['protein', GRENZEN.makroMax, ' g'],
    ['carbs', GRENZEN.makroMax, ' g'],
    ['fat', GRENZEN.makroMax, ' g'],
  ];
  for (const [feld, max, einheit] of felder) {
    const text = String(eingabe[feld] ?? '').trim();
    const zahl = leseZahl(text);
    if (text === '') fehler[feld] = 'Bitte eine Zahl eingeben (0, wenn nichts drin ist).';
    else if (zahl === null) fehler[feld] = 'Das ist keine Zahl.';
    else if (zahl < 0 || zahl > max) fehler[feld] = `Bitte einen Wert von 0 bis ${formatZahl(max)}${einheit} eingeben.`;
    else werte[feld] = zahl;
  }
  if (!fehler.protein && !fehler.carbs && !fehler.fat &&
      werte.protein + werte.carbs + werte.fat > GRENZEN.makroMax + 1e-9) {
    fehler.makros = 'Protein, KH und Fett zusammen sind mehr als 100 g – das geht bei 100 g nicht.';
  }

  // Portion (optional, nur Name und Gramm zusammen)
  const unitName = String(eingabe.unitName ?? '').trim().replace(/\s+/g, ' ');
  const unitText = String(eingabe.unitGrams ?? '').trim();
  if (unitName === '' && unitText === '') {
    werte.unit = null;
  } else {
    const gramm = leseZahl(unitText);
    if (unitName === '') fehler.unitName = 'Bitte auch einen Namen für die Portion eingeben (z. B. Riegel).';
    if (unitText === '') fehler.unitGrams = 'Bitte auch die Gramm für die Portion eingeben.';
    else if (gramm === null) fehler.unitGrams = 'Das ist keine Zahl.';
    else if (gramm <= 0) fehler.unitGrams = 'Bitte mehr als 0 g eingeben.';
    if (!fehler.unitName && !fehler.unitGrams) werte.unit = { name: unitName, grams: gramm };
  }

  // Barcode (optional). Darf nicht schon zu einem anderen Lebensmittel gehören.
  const bc = pruefeBarcode(eingabe.barcode);
  if (!bc.ok) {
    fehler.barcode = bc.fehler;
  } else {
    const anderes = bc.barcode
      ? vorhandene.find((f) => f.id !== eigeneId && gleicherBarcode(f.barcode, bc.barcode))
      : null;
    if (anderes) fehler.barcode = `Dieser Barcode gehört schon zu „${anderes.name}“.`;
    else werte.barcode = bc.barcode;
  }

  // Herkunft der Werte: von der Packung, von Open Food Facts oder geschätzt
  if (eingabe.packung) werte.note = 'Etikett';
  else if (eingabe.quelle === QUELLE_OFF) werte.note = QUELLE_OFF;
  else werte.note = 'ca.';

  const ok = Object.keys(fehler).length === 0;
  return ok ? { ok, fehler, werte } : { ok, fehler };
}

// ===== Barcode und Open Food Facts (Schritt 12) =====

// So heißt die Quelle bei Werten aus Open Food Facts (food.note)
export const QUELLE_OFF = 'Open Food Facts';

// Erlaubte Länge eines Barcodes: EAN-8 bis GTIN-14
export const BARCODE_LAENGE = { min: 8, max: 14 };

/** Nur die Ziffern eines Barcodes ("4 006040-000000" → "4006040000000"). */
export function bereinigeBarcode(text) {
  return String(text ?? '').replace(/[\s\-.]/g, '');
}

/**
 * Prüft einen Barcode aus einem Eingabefeld.
 * Leer ist erlaubt (= kein Barcode). Ergebnis: { ok, barcode: "…" | null } oder { ok: false, fehler }.
 */
export function pruefeBarcode(text) {
  const code = bereinigeBarcode(text);
  if (code === '') return { ok: true, barcode: null };
  if (!/^\d+$/.test(code)) return { ok: false, fehler: 'Ein Barcode besteht nur aus Ziffern.' };
  if (code.length < BARCODE_LAENGE.min || code.length > BARCODE_LAENGE.max) {
    return { ok: false, fehler: `Ein Barcode hat ${BARCODE_LAENGE.min} bis ${BARCODE_LAENGE.max} Ziffern (diese Nummer hat ${code.length}).` };
  }
  return { ok: true, barcode: code };
}

/**
 * Gleicher Barcode? Führende Nullen zählen nicht – manche Scanner liefern
 * dieselbe Nummer mal 12-, mal 13-stellig mit "0" vorne.
 */
export function gleicherBarcode(a, b) {
  const ohneNullen = (x) => bereinigeBarcode(x).replace(/^0+/, '');
  const x = ohneNullen(a);
  return x !== '' && x === ohneNullen(b);
}

/** Lebensmittel mit diesem Barcode oder null. */
export function findeNachBarcode(foods, code) {
  return (foods ?? []).find((f) => gleicherBarcode(f.barcode, code)) ?? null;
}

/**
 * Adresse für die Abfrage bei Open Food Facts. Gesendet wird nur der Barcode;
 * "fields" sorgt dafür, dass nur die nötigen Angaben zurückkommen.
 */
export function offUrl(barcode) {
  const felder = 'product_name,product_name_de,brands,nutriments,serving_quantity';
  return `https://world.openfoodfacts.org/api/v2/product/${encodeURIComponent(bereinigeBarcode(barcode))}.json?fields=${felder}`;
}

// Zahl aus einer Open-Food-Facts-Angabe (Zahl oder Text), sonst null
function offZahl(wert) {
  if (wert === null || wert === undefined || wert === '') return null;
  const zahl = typeof wert === 'number' ? wert : Number(String(wert).replace(',', '.'));
  return Number.isFinite(zahl) && zahl >= 0 ? zahl : null;
}

function rundeAuf(zahl, stellen) {
  const f = 10 ** stellen;
  return Math.round(zahl * f) / f;
}

/**
 * Macht aus der Antwort von Open Food Facts die Werte für ein neues Lebensmittel.
 *
 * antwort: das JSON von https://world.openfoodfacts.org/api/v2/product/<barcode>.json
 * Ergebnis: { gefunden: false }
 *        oder { gefunden: true, werte: { name, kcal, protein, carbs, fat, unit, barcode },
 *               fehlend: ['name', 'kcal', 'protein', 'carbs', 'fat'] (nur die fehlenden) }
 * Fehlende Werte sind null – die muss man vom Etikett abtippen.
 */
export function produktAusOpenFoodFacts(antwort, barcode) {
  const produkt = antwort?.product;
  if (!antwort || antwort.status !== 1 || !produkt || typeof produkt !== 'object') {
    return { gefunden: false };
  }
  const n = produkt.nutriments ?? {};
  const fehlend = [];

  // Name: deutscher Name bevorzugt, Marke vorne dran (wenn sie nicht schon drinsteht)
  const text = (x) => (typeof x === 'string' ? x.trim().replace(/\s+/g, ' ') : '');
  const produktName = text(produkt.product_name_de) || text(produkt.product_name);
  const marke = text(String(produkt.brands ?? '').split(',')[0]);
  let name = produktName;
  if (produktName && marke && !vergleichsName(produktName).includes(vergleichsName(marke))) {
    name = `${marke} ${produktName}`;
  }
  name = name.slice(0, 100).trim();
  if (name === '') fehlend.push('name');

  // kcal: direkt, sonst aus Kilojoule umrechnen
  let kcal = offZahl(n['energy-kcal_100g']);
  if (kcal === null) {
    const kj = offZahl(n['energy-kj_100g']) ?? offZahl(n.energy_100g);
    if (kj !== null) kcal = kj / 4.184;
  }
  kcal = kcal === null ? null : Math.round(kcal);
  if (kcal === null) fehlend.push('kcal');

  const makro = (feld, schluessel) => {
    const z = offZahl(n[schluessel]);
    if (z === null) fehlend.push(feld);
    return z === null ? null : rundeAuf(z, 1);
  };
  const protein = makro('protein', 'proteins_100g');
  const carbs = makro('carbs', 'carbohydrates_100g');
  const fat = makro('fat', 'fat_100g');

  // Portion, falls Open Food Facts eine kennt (Name ist im Formular änderbar, z. B. "Riegel")
  const portionGramm = offZahl(produkt.serving_quantity);
  const unit = portionGramm && portionGramm > 0 && portionGramm <= GRAMM_MAX
    ? { name: 'Portion', grams: rundeAuf(portionGramm, 1) } : null;

  return {
    gefunden: true,
    werte: { name, kcal, protein, carbs, fat, unit, barcode: bereinigeBarcode(barcode) },
    fehlend,
  };
}

// ===== Nährwerte und Tageseinträge =====

const NAEHRWERTE = ['kcal', 'protein', 'carbs', 'fat'];

/**
 * Nährwerte für eine Menge: Wert pro 100 g × Gramm / 100.
 * Ungerundet – gerundet wird erst in der Anzeige.
 */
export function naehrwerteFuer(pro100, gramm) {
  const werte = {};
  for (const n of NAEHRWERTE) werte[n] = (Number(pro100?.[n]) || 0) * gramm / 100;
  return werte;
}

/** Summe von kcal, Protein, KH und Fett über alle Einträge. */
export function summeEintraege(entries) {
  const summe = { kcal: 0, protein: 0, carbs: 0, fat: 0 };
  for (const e of entries ?? []) {
    for (const n of NAEHRWERTE) summe[n] += Number(e?.[n]) || 0;
  }
  return summe;
}

/** Gramm für die Anzeige: 60 → "60 g", 60.5 → "60,5 g". */
export function grammText(gramm) {
  const gerundet = Math.round(gramm * 10) / 10;
  return `${formatZahl(gerundet, Number.isInteger(gerundet) ? 0 : 1)} g`;
}

// Größte Menge, die man auf einmal eintragen kann (schützt vor Tippfehlern wie 6000 statt 600)
export const GRAMM_MAX = 5000;

/**
 * Prüft eine eingetippte Gramm-Menge.
 * Ergebnis: { ok: true, gramm } oder { ok: false, fehler: "Text" }
 */
export function pruefeGramm(text) {
  const t = String(text ?? '').trim();
  if (t === '') return { ok: false, fehler: 'Bitte die Menge in Gramm eingeben.' };
  const zahl = leseZahl(t);
  if (zahl === null) return { ok: false, fehler: 'Das ist keine Zahl.' };
  if (zahl <= 0) return { ok: false, fehler: 'Bitte mehr als 0 g eingeben.' };
  if (zahl > GRAMM_MAX) return { ok: false, fehler: `Bitte höchstens ${formatZahl(GRAMM_MAX)} g eingeben.` };
  return { ok: true, gramm: zahl };
}

// Mehrzahl von Portionsnamen für "2 Scheiben (100 g)". Hier ergänzen, wenn ein Name falsch aussieht.
const PORTION_MEHRZAHL = {
  wrap: 'Wraps', scoop: 'Scoops', riegel: 'Riegel', stück: 'Stück', el: 'EL', tl: 'TL',
};

export function portionMehrzahl(name) {
  const bekannt = PORTION_MEHRZAHL[String(name).toLocaleLowerCase('de')];
  if (bekannt) return bekannt;
  return /e$/.test(name) ? `${name}n` : name; // Scheibe → Scheiben, Tasse → Tassen
}

/**
 * Schnellknöpfe für Lebensmittel mit Portion:
 * [{ text: "1 Riegel (55 g)", gramm: 55 }, { text: "2 Riegel (110 g)", gramm: 110 }]
 */
export function portionsKnoepfe(food) {
  if (!food?.unit || !(food.unit.grams > 0)) return [];
  return [1, 2].map((anzahl) => {
    const gramm = food.unit.grams * anzahl;
    const name = anzahl === 1 ? food.unit.name : portionMehrzahl(food.unit.name);
    return { text: `${anzahl} ${name} (${grammText(gramm)})`, gramm };
  });
}

/** Neue, eindeutige Kennung für einen Eintrag, z. B. "e-mbx2k9a0". */
export function eintragsId(zeitstempel, vorhandeneIds = []) {
  const belegt = new Set(vorhandeneIds);
  const basis = `e-${Math.floor(zeitstempel).toString(36)}`;
  if (!belegt.has(basis)) return basis;
  for (let i = 2; ; i++) {
    if (!belegt.has(`${basis}-${i}`)) return `${basis}-${i}`;
  }
}

/**
 * Tageseintrag für ein Lebensmittel. Speichert eine KOPIE der Nährwerte,
 * damit spätere Änderungen am Lebensmittel alte Tage nicht verändern.
 */
export function neuerEintrag(food, gramm, zeit, id) {
  return {
    id,
    time: zeit,
    name: food.name,
    grams: gramm,
    ...naehrwerteFuer(food, gramm),
    source: { type: 'food', id: food.id },
  };
}

/** Ändert die Menge eines Eintrags. Rechnet anteilig aus der gespeicherten Kopie. */
export function aendereGramm(entry, gramm) {
  const faktor = entry.grams > 0 ? gramm / entry.grams : 0;
  const neu = { ...entry, grams: gramm };
  for (const n of NAEHRWERTE) neu[n] = (Number(entry[n]) || 0) * faktor;
  return neu;
}

/** Einträge eines Tages, nach Uhrzeit sortiert (gleiche Uhrzeit: Reihenfolge des Eintragens). */
export function eintraegeSortiert(day) {
  return [...(day?.entries ?? [])].sort((a, b) => String(a.time).localeCompare(String(b.time)));
}

function leererTag() {
  return { entries: [], training: null, weight: null, note: '' };
}

// Hat der Tag außer Einträgen noch andere Infos (Training, Gewicht, Notiz)?
export function hatTagesinfo(day) {
  if (!day) return false;
  return day.training != null || day.weight != null || (day.note ?? '') !== '';
}

/** Neue Tage-Sammlung mit dem zusätzlichen Eintrag. Legt den Tag bei Bedarf an. */
export function tageMitEintrag(days, tag, entry) {
  const day = { ...leererTag(), ...(days?.[tag] ?? {}) };
  return { ...days, [tag]: { ...day, entries: [...(day.entries ?? []), entry] } };
}

/** Neue Tage-Sammlung, in der der Eintrag (gleiche id) ersetzt ist. */
export function tageMitGeaendertemEintrag(days, tag, entry) {
  const day = days?.[tag];
  if (!day) return { ...days };
  return {
    ...days,
    [tag]: { ...day, entries: (day.entries ?? []).map((e) => (e.id === entry.id ? entry : e)) },
  };
}

/**
 * Neue Tage-Sammlung ohne den Eintrag. Ist der Tag danach leer und hat keine
 * Tagesinfos, verschwindet er ganz (damit er nicht als "getrackt" zählt).
 */
export function tageOhneEintrag(days, tag, entryId) {
  const day = days?.[tag];
  const neu = { ...days };
  if (!day) return neu;
  const entries = (day.entries ?? []).filter((e) => e.id !== entryId);
  if (entries.length === 0 && !hatTagesinfo(day)) delete neu[tag];
  else neu[tag] = { ...day, entries };
  return neu;
}

// ===== Zuletzt gegessen =====

// So viele Einträge merkt sich "Zuletzt gegessen"
export const ZULETZT_MAX = 12;

/**
 * Setzt etwas an den Anfang von "Zuletzt gegessen".
 * eintrag: { type: "food", id, grams } – grams = zuletzt benutzte Menge,
 *       oder { type: "recipe", id, portions } – portions = zuletzt benutzte Anzahl Portionen.
 * Doppelte (gleicher type + id) werden entfernt, höchstens ZULETZT_MAX bleiben.
 */
export function aktualisiereZuletzt(recent, eintrag) {
  const alt = Array.isArray(recent) ? recent : [];
  const rest = alt.filter((r) => !(r?.type === eintrag.type && r?.id === eintrag.id));
  const neu = eintrag.type === 'recipe'
    ? { type: 'recipe', id: eintrag.id, portions: eintrag.portions }
    : { type: eintrag.type, id: eintrag.id, grams: eintrag.grams };
  return [neu, ...rest].slice(0, ZULETZT_MAX);
}

/**
 * "Zuletzt gegessen" mit den zugehörigen Lebensmitteln und Rezepten.
 * Gelöschte fallen heraus. Ergebnis: [{ food, grams }] bzw. [{ recipe, portions }]
 */
export function zuletztMitDaten(recent, foods, recipes = []) {
  const foodNachId = new Map((foods ?? []).map((f) => [f.id, f]));
  const rezeptNachId = new Map((recipes ?? []).map((r) => [r.id, r]));
  const liste = [];
  for (const r of Array.isArray(recent) ? recent : []) {
    if (r?.type === 'food') {
      const food = foodNachId.get(r.id);
      if (food) liste.push({ food, grams: r.grams > 0 ? r.grams : null });
    } else if (r?.type === 'recipe') {
      const recipe = rezeptNachId.get(r.id);
      if (recipe) liste.push({ recipe, portions: r.portions > 0 ? r.portions : null });
    }
    // Töpfe stehen im Eintragen-Dialog eigens oben unter „Offene Töpfe“, deshalb nicht hier
  }
  return liste;
}

/** Zuletzt benutzte Anzahl Portionen für ein Rezept, sonst null. */
export function zuletztPortionen(recent, recipeId) {
  const r = (Array.isArray(recent) ? recent : []).find((x) => x?.type === 'recipe' && x?.id === recipeId);
  return r && r.portions > 0 ? r.portions : null;
}

// ===== Rezepte =====

/**
 * Werte eines Rezepts, frisch aus den aktuellen Lebensmitteln berechnet.
 * Ergebnis: { summe, proPortion, gramm, fehlend }
 *   summe      = alle Zutaten zusammen (kcal, protein, carbs, fat)
 *   proPortion = summe / Portionen des Rezepts
 *   gramm      = Gesamtgewicht der Zutaten (roh)
 *   fehlend    = foodIds, zu denen es kein Lebensmittel mehr gibt (werden nicht mitgerechnet)
 */
export function rezeptWerte(recipe, foods) {
  const nachId = new Map((foods ?? []).map((f) => [f.id, f]));
  const summe = { kcal: 0, protein: 0, carbs: 0, fat: 0 };
  let gramm = 0;
  const fehlend = [];
  for (const z of recipe?.ingredients ?? []) {
    const food = nachId.get(z.foodId);
    if (!food) { fehlend.push(z.foodId); continue; }
    const werte = naehrwerteFuer(food, Number(z.grams) || 0);
    for (const n of NAEHRWERTE) summe[n] += werte[n];
    gramm += Number(z.grams) || 0;
  }
  const portionen = recipe?.portions > 0 ? recipe.portions : 1;
  const proPortion = {};
  for (const n of NAEHRWERTE) proPortion[n] = summe[n] / portionen;
  return { summe, proPortion, gramm, fehlend };
}

// Höchstens so viele Portionen (für ein Rezept und beim Eintragen)
export const PORTIONEN_MAX = 20;

/**
 * Prüft eine eingetippte Anzahl Portionen (Komma erlaubt, z. B. 0,5).
 * Ergebnis: { ok: true, portionen } oder { ok: false, fehler: "Text" }
 */
export function pruefePortionen(text) {
  const t = String(text ?? '').trim();
  if (t === '') return { ok: false, fehler: 'Bitte die Anzahl Portionen eingeben.' };
  const zahl = leseZahl(t);
  if (zahl === null) return { ok: false, fehler: 'Das ist keine Zahl.' };
  if (zahl <= 0) return { ok: false, fehler: 'Bitte mehr als 0 Portionen eingeben.' };
  if (zahl > PORTIONEN_MAX) return { ok: false, fehler: `Bitte höchstens ${formatZahl(PORTIONEN_MAX)} Portionen eingeben.` };
  return { ok: true, portionen: zahl };
}

/** "1 Portion", "0,5 Portionen", "2 Portionen" */
export function portionenText(anzahl) {
  const gerundet = Math.round(anzahl * 100) / 100;
  const text = new Intl.NumberFormat('de-DE', { maximumFractionDigits: 2 }).format(gerundet);
  return `${text} ${gerundet === 1 ? 'Portion' : 'Portionen'}`;
}

/**
 * Prüft die Eingaben aus dem Rezept-Formular.
 *
 * eingabe: { name, portions, zutaten: [{ foodId, grams }] } – name/portions/grams als Texte aus den Feldern
 * vorhandene: alle gespeicherten Rezepte (für den Doppelt-Check)
 * eigeneId: beim Bearbeiten die id des Rezepts selbst, sonst null
 *
 * Ergebnis: { ok, fehler, werte? }
 *   fehler: { name?, portions?, zutatenLeer?, zutaten?: { index: "Text" } }
 *   werte (nur wenn ok): { name, portions, ingredients: [{ foodId, grams }] } – ohne id
 */
export function pruefeRezept(eingabe, vorhandene = [], eigeneId = null) {
  const fehler = {};
  const werte = {};

  const name = String(eingabe.name ?? '').trim().replace(/\s+/g, ' ');
  if (name === '') {
    fehler.name = 'Bitte einen Namen eingeben.';
  } else if (vorhandene.some((r) => r.id !== eigeneId && vergleichsName(r.name) === vergleichsName(name))) {
    fehler.name = 'Es gibt schon ein Rezept mit diesem Namen.';
  }
  werte.name = name;

  const p = pruefePortionen(eingabe.portions);
  if (p.ok) werte.portions = p.portionen;
  else fehler.portions = p.fehler;

  const zutaten = Array.isArray(eingabe.zutaten) ? eingabe.zutaten : [];
  if (zutaten.length === 0) fehler.zutatenLeer = 'Bitte mindestens eine Zutat hinzufügen.';
  const zutatenFehler = {};
  werte.ingredients = zutaten.map((z, i) => {
    const g = pruefeGramm(z.grams);
    if (!g.ok) zutatenFehler[i] = g.fehler;
    return { foodId: z.foodId, grams: g.ok ? g.gramm : null };
  });
  if (Object.keys(zutatenFehler).length > 0) fehler.zutaten = zutatenFehler;

  const ok = Object.keys(fehler).length === 0;
  return ok ? { ok, fehler, werte } : { ok, fehler };
}

/**
 * Tageseintrag für ein Rezept (Anzahl Portionen). Speichert eine KOPIE der Werte.
 * grams = anteiliges Rohgewicht der Zutaten, portions = eingetragene Portionen.
 */
export function neuerRezeptEintrag(recipe, foods, portionen, zeit, id) {
  const { summe, gramm } = rezeptWerte(recipe, foods);
  const faktor = portionen / (recipe.portions > 0 ? recipe.portions : 1);
  const entry = { id, time: zeit, name: recipe.name, grams: gramm * faktor };
  for (const n of NAEHRWERTE) entry[n] = summe[n] * faktor;
  entry.portions = portionen;
  entry.source = { type: 'recipe', id: recipe.id };
  return entry;
}

/** Ändert die Portionen eines Rezept-Eintrags. Rechnet anteilig aus der gespeicherten Kopie. */
export function aenderePortionen(entry, portionen) {
  const faktor = entry.portions > 0 ? portionen / entry.portions : 0;
  const neu = { ...entry, portions: portionen, grams: (Number(entry.grams) || 0) * faktor };
  for (const n of NAEHRWERTE) neu[n] = (Number(entry[n]) || 0) * faktor;
  return neu;
}

/** Zuletzt benutzte Menge für ein Lebensmittel, sonst null. */
export function zuletztGramm(recent, foodId) {
  const r = (Array.isArray(recent) ? recent : []).find((x) => x?.type === 'food' && x?.id === foodId);
  return r && r.grams > 0 ? r.grams : null;
}

// ===== Datum und Uhrzeit =====

const WOCHENTAGE = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'];

function zweistellig(zahl) {
  return String(zahl).padStart(2, '0');
}

/** Datum als Schlüssel "2026-11-26" – nach der Uhrzeit auf dem Gerät, nicht UTC. */
export function datumsSchluessel(datum) {
  return `${datum.getFullYear()}-${zweistellig(datum.getMonth() + 1)}-${zweistellig(datum.getDate())}`;
}

// "2026-11-26" → Datum um 12 Uhr mittags (mittags, damit Sommer-/Winterzeit nichts verschiebt)
function ausSchluessel(schluessel) {
  const [j, m, t] = String(schluessel).split('-').map(Number);
  return new Date(j, m - 1, t, 12);
}

/** Tag um n Tage verschieben: verschiebeTag("2026-11-30", 1) → "2026-12-01". */
export function verschiebeTag(schluessel, n) {
  const d = ausSchluessel(schluessel);
  d.setDate(d.getDate() + n);
  return datumsSchluessel(d);
}

/**
 * Text für die Datumszeile.
 * Ergebnis: { titel, datum } – titel ist "Heute", "Gestern", "Morgen" oder "" (dann nur das Datum zeigen),
 * datum ist z. B. "Mo, 24.11.2026".
 */
export function datumAnzeige(schluessel, heuteSchluessel) {
  const d = ausSchluessel(schluessel);
  const datum = `${WOCHENTAGE[d.getDay()]}, ${zweistellig(d.getDate())}.${zweistellig(d.getMonth() + 1)}.${d.getFullYear()}`;
  let titel = '';
  if (schluessel === heuteSchluessel) titel = 'Heute';
  else if (schluessel === verschiebeTag(heuteSchluessel, -1)) titel = 'Gestern';
  else if (schluessel === verschiebeTag(heuteSchluessel, 1)) titel = 'Morgen';
  return { titel, datum };
}

/** Uhrzeit "07:05" nach der Uhr auf dem Gerät. */
export function uhrzeit(datum) {
  return `${zweistellig(datum.getHours())}:${zweistellig(datum.getMinutes())}`;
}

// ===== Topf-Rechner =====
//
// Ablauf (PLAN.md Abschnitt 4):
// 1. Summe aller Zutaten (roh) → totals
// 2. Nettogewicht = Gewicht mit Topf − Leergewicht Topf (oder direkt Nettogewicht)
// 3. per100 = totals / Nettogewicht × 100
// 4. Teller = per100 × Tellergramm / 100

// Höchstes Gewicht beim Wiegen (Topf mit Essen bzw. Leergewicht). Schützt vor Tippfehlern.
export const GEWICHT_MAX = 20000;

/**
 * Prüft das Gewicht des fertigen Essens.
 * tare = Leergewicht des gewählten Topfs in g, null = Nettogewicht wird direkt eingegeben.
 * Ergebnis: { ok: true, netto } oder { ok: false, fehler: "Text" }
 */
export function pruefeFertigGewicht(text, tare = null) {
  const t = String(text ?? '').trim();
  if (t === '') return { ok: false, fehler: 'Bitte das Gewicht in Gramm eingeben.' };
  const zahl = leseZahl(t);
  if (zahl === null) return { ok: false, fehler: 'Das ist keine Zahl.' };
  if (zahl <= 0) return { ok: false, fehler: 'Bitte mehr als 0 g eingeben.' };
  if (zahl > GEWICHT_MAX) return { ok: false, fehler: `Bitte höchstens ${formatZahl(GEWICHT_MAX)} g eingeben.` };
  if (tare == null) return { ok: true, netto: zahl };
  const netto = zahl - tare;
  if (netto <= 0) {
    return {
      ok: false,
      fehler: `Das ist nicht mehr als das Leergewicht des Topfs (${grammText(tare)}). ` +
        'Bitte das Gewicht mit Topf eingeben – oder oben „Nettogewicht direkt“ wählen.',
    };
  }
  return { ok: true, netto };
}

/** Werte pro 100 g fertiges Essen: totals / Nettogewicht × 100. Ungerundet. */
export function pro100Aus(totals, netto) {
  const werte = {};
  for (const n of NAEHRWERTE) werte[n] = (Number(totals?.[n]) || 0) / netto * 100;
  return werte;
}

/**
 * Prüft alle Eingaben aus dem Topf-Rechner und rechnet die Werte aus.
 *
 * eingabe: { name, zutaten: [{ foodId, grams }], gewicht, tare }
 *   name/grams/gewicht als Texte aus den Feldern, tare = Leergewicht oder null (Nettogewicht direkt)
 * foods: alle Lebensmittel
 *
 * Ergebnis: { ok, fehler, werte? }
 *   fehler: { name?, zutatenLeer?, zutaten?: { index: "Text" }, gewicht? }
 *   werte (nur wenn ok): { name, ingredients: [{ foodId, grams }], totals, cookedWeight, per100 }
 */
export function pruefeKochen(eingabe, foods) {
  const fehler = {};
  const name = String(eingabe.name ?? '').trim().replace(/\s+/g, ' ');
  if (name === '') fehler.name = 'Bitte einen Namen eingeben.';

  const vorhandeneIds = new Set((foods ?? []).map((f) => f.id));
  const zutaten = Array.isArray(eingabe.zutaten) ? eingabe.zutaten : [];
  if (zutaten.length === 0) fehler.zutatenLeer = 'Bitte mindestens eine Zutat hinzufügen.';
  const zutatenFehler = {};
  const ingredients = zutaten.map((z, i) => {
    const g = pruefeGramm(z.grams);
    if (!vorhandeneIds.has(z.foodId)) zutatenFehler[i] = 'Dieses Lebensmittel gibt es nicht mehr – bitte entfernen.';
    else if (!g.ok) zutatenFehler[i] = g.fehler;
    return { foodId: z.foodId, grams: g.ok ? g.gramm : null };
  });
  if (Object.keys(zutatenFehler).length > 0) fehler.zutaten = zutatenFehler;

  const gewicht = pruefeFertigGewicht(eingabe.gewicht, eingabe.tare ?? null);
  if (!gewicht.ok) fehler.gewicht = gewicht.fehler;

  if (Object.keys(fehler).length > 0) return { ok: false, fehler };

  const { summe: totals } = rezeptWerte({ portions: 1, ingredients }, foods);
  const per100 = pro100Aus(totals, gewicht.netto);
  if (per100.kcal > GRENZEN.kcalMax) {
    // Mehr kcal als reines Öl: fast sicher ein Tippfehler beim Gewicht (z. B. 215 statt 2150)
    return {
      ok: false,
      fehler: { gewicht: `Dann hätte das Essen über ${formatZahl(GRENZEN.kcalMax)} kcal pro 100 g – mehr als reines Öl. Bitte das Gewicht prüfen.` },
    };
  }
  return { ok: true, fehler, werte: { name, ingredients, totals, cookedWeight: gewicht.netto, per100 } };
}

/**
 * Neuer offener Topf (gekochtes Gericht) aus den Werten von pruefeKochen.
 * datum = Tag des Kochens ("2026-11-25"), vorhandeneIds = ids aller gespeicherten Töpfe.
 */
export function neuerTopf(werte, datum, vorhandeneIds = []) {
  return {
    id: neueId(`${werte.name} ${datum}`, vorhandeneIds, 'gekocht'),
    name: werte.name,
    date: datum,
    totals: { ...werte.totals },
    cookedWeight: werte.cookedWeight,
    per100: { ...werte.per100 },
    open: true,
  };
}

/** Offene Töpfe, zuletzt gekochte zuerst. Die Originalliste bleibt unverändert. */
export function offeneToepfe(batches) {
  return (Array.isArray(batches) ? batches : [])
    .map((b, i) => ({ b, i }))
    .filter(({ b }) => b?.open)
    .sort((x, y) => String(y.b.date).localeCompare(String(x.b.date)) || y.i - x.i)
    .map(({ b }) => b);
}

/**
 * Neue Topf-Liste, in der der Topf als leer markiert ist (open: false).
 * Er bleibt gespeichert, damit alte Tageseinträge nachvollziehbar bleiben.
 */
export function toepfeMitLeerem(batches, batchId) {
  return (batches ?? []).map((b) => (b.id === batchId ? { ...b, open: false } : b));
}

/** Tageseintrag für einen Teller aus einem Topf. Speichert eine KOPIE der Werte. */
export function neuerTopfEintrag(batch, gramm, zeit, id) {
  return {
    id,
    time: zeit,
    name: batch.name,
    grams: gramm,
    ...naehrwerteFuer(batch.per100, gramm),
    source: { type: 'batch', id: batch.id },
  };
}

/** "heute gekocht", "gestern gekocht", "gekocht am 27.11." (anderes Jahr: "gekocht am 27.11.2025") */
export function gekochtText(datum, heuteSchluessel) {
  if (datum === heuteSchluessel) return 'heute gekocht';
  if (datum === verschiebeTag(heuteSchluessel, -1)) return 'gestern gekocht';
  const [j, m, t] = String(datum).split('-');
  const jahr = j === String(heuteSchluessel).slice(0, 4) ? '' : j;
  return `gekocht am ${t}.${m}.${jahr}`;
}

// ===== Töpfe (Leergewicht) =====

/**
 * Prüft die Eingaben aus dem Formular "Topf" (Einstellungen).
 * eingabe: { name, tare } als Texte, vorhandene: alle Töpfe, eigeneId: beim Bearbeiten
 * Ergebnis: { ok, fehler: { name?, tare? }, werte?: { name, tare } }
 */
export function pruefeTopf(eingabe, vorhandene = [], eigeneId = null) {
  const fehler = {};
  const name = String(eingabe.name ?? '').trim().replace(/\s+/g, ' ');
  if (name === '') {
    fehler.name = 'Bitte einen Namen eingeben.';
  } else if (vorhandene.some((p) => p.id !== eigeneId && vergleichsName(p.name) === vergleichsName(name))) {
    fehler.name = 'Es gibt schon einen Topf mit diesem Namen.';
  }

  const text = String(eingabe.tare ?? '').trim();
  const tare = leseZahl(text);
  if (text === '') fehler.tare = 'Bitte das Leergewicht in Gramm eingeben.';
  else if (tare === null) fehler.tare = 'Das ist keine Zahl.';
  else if (tare <= 0) fehler.tare = 'Bitte mehr als 0 g eingeben.';
  else if (tare >= GEWICHT_MAX) fehler.tare = `Bitte weniger als ${formatZahl(GEWICHT_MAX)} g eingeben.`;

  const ok = Object.keys(fehler).length === 0;
  return ok ? { ok, fehler, werte: { name, tare } } : { ok, fehler };
}

// ===== Tagesziele (Schritt 7) =====

// Reihenfolge der Ziele: kcal, Protein, KH, Fett
export const ZIEL_FELDER = ['kcal', 'protein', 'carbs', 'fat'];

// Obergrenzen gegen Tippfehler (z. B. eine Null zu viel). Hier ändern, falls nötig.
const ZIEL_MAX = { kcal: 10000, protein: 1000, carbs: 1000, fat: 1000 };

/**
 * Prüft die Eingaben aus dem Formular "Tagesziele".
 * eingabe: { kcal, protein, carbs, fat } als Texte. Leeres Feld = kein Ziel für diesen Wert.
 * Ergebnis: { ok, fehler: { kcal?, protein?, carbs?, fat? }, werte? }
 * werte: { kcal, protein, carbs, fat } (nicht gesetzte = null) oder null, wenn alle leer sind.
 */
export function pruefeZiele(eingabe) {
  const fehler = {};
  const werte = {};
  for (const feld of ZIEL_FELDER) {
    const text = String(eingabe?.[feld] ?? '').trim();
    const zahl = leseZahl(text);
    const einheit = feld === 'kcal' ? 'kcal' : 'g';
    if (text === '') werte[feld] = null;
    else if (zahl === null) fehler[feld] = 'Das ist keine Zahl.';
    else if (zahl <= 0) fehler[feld] = 'Bitte mehr als 0 eingeben – oder leer lassen.';
    else if (zahl >= ZIEL_MAX[feld]) fehler[feld] = `Bitte weniger als ${formatZahl(ZIEL_MAX[feld])} ${einheit} eingeben.`;
    else werte[feld] = zahl;
  }
  if (Object.keys(fehler).length > 0) return { ok: false, fehler };
  const alleLeer = ZIEL_FELDER.every((feld) => werte[feld] === null);
  return { ok: true, fehler, werte: alleLeer ? null : werte };
}

/** Ziel für einen Wert (z. B. "protein") oder null, wenn keins gesetzt ist. */
export function zielWert(goals, feld) {
  const wert = goals?.[feld];
  return typeof wert === 'number' && Number.isFinite(wert) && wert > 0 ? wert : null;
}

/** true, wenn mindestens ein Ziel gesetzt ist. */
export function hatZiele(goals) {
  return ZIEL_FELDER.some((feld) => zielWert(goals, feld) !== null);
}

/**
 * Wie weit ist ein Wert vom Ziel? ziel = null → null.
 * Ergebnis: { anteil (0 bis 1, für die Balkenbreite), rest (Ziel − Ist, negativ = darüber), ueber }
 */
export function zielFortschritt(ist, ziel) {
  if (typeof ziel !== 'number' || !(ziel > 0)) return null;
  const anteil = Math.min(1, Math.max(0, ist / ziel));
  return { anteil, rest: ziel - ist, ueber: ist > ziel };
}

// Zahl für Ziele: höchstens eine Nachkommastelle, keine überflüssige Null ("160", "85,5", "2.600")
export function zielZahl(wert) {
  const text = new Intl.NumberFormat('de-DE', { maximumFractionDigits: 1 }).format(wert);
  return text === '-0' ? '0' : text;
}

/**
 * Text zum Abstand vom Ziel, ohne Wertung: "noch 1.230 kcal" oder "+320 kcal" (festes Leerzeichen vor der Einheit).
 * Gerechnet wird mit dem angezeigten (gerundeten) Ist-Wert, damit Ist + Rest = Ziel aufgeht.
 * stellen: Nachkommastellen wie in der Anzeige (kcal 0, Makros 1), einheit: "kcal" oder "g"
 */
export function zielRestText(ist, ziel, stellen, einheit) {
  const faktor = 10 ** stellen;
  const istGerundet = Math.round(ist * faktor) / faktor;
  const rest = Math.round((ziel - istGerundet) * faktor) / faktor;
  return rest >= 0
    ? `noch ${formatZahl(rest, stellen)} ${einheit}`
    : `+${formatZahl(-rest, stellen)} ${einheit}`;
}

/**
 * Ziele als eine Zeile, z. B. "2.600 kcal · 160 g Protein · 85 g Fett". Keine Ziele → "".
 * (Zwischen Zahl und Einheit steht ein festes Leerzeichen, damit nie getrennt umbrochen wird.)
 */
export function zieleText(goals) {
  const namen = { kcal: '', protein: ' Protein', carbs: ' KH', fat: ' Fett' };
  return ZIEL_FELDER
    .filter((feld) => zielWert(goals, feld) !== null)
    .map((feld) => `${zielZahl(goals[feld])} ${feld === 'kcal' ? 'kcal' : 'g'}${namen[feld]}`)
    .join(' · ');
}

// ===== Backup (Sicherung aller Daten als JSON-Datei) =====
//
// Aufbau der Datei – kein Vertrag mit Claude, nur für die App selbst:
// { "format": "tracker-backup", "version": 1, "erstellt": "2026-11-29T13:05:00.000Z",
//   "daten": { "foods": [...], "recipes": [...], "batches": [...], "pots": [...],
//              "goals": {...} | null, "days": {...}, "recent": [...] } }
// "version" ist die Version des Datenformats (tracker.version) beim Erstellen.

export const BACKUP_FORMAT = 'tracker-backup';

// Bereiche im Backup und welche Art Wert sie haben
const BACKUP_BEREICHE = {
  foods: 'liste', recipes: 'liste', batches: 'liste', pots: 'liste',
  goals: 'ziele', days: 'tage', recent: 'liste',
};

// Bereiche, deren Elemente eine id haben müssen
const MIT_ID = ['foods', 'recipes', 'batches', 'pots'];

const BACKUP_NAMEN = {
  foods: 'Lebensmittel', recipes: 'Rezepte', batches: 'Gekochte Töpfe', pots: 'Töpfe',
  goals: 'Ziele', days: 'Tage', recent: 'Zuletzt gegessen',
};

function leererBereich(bereich) {
  if (bereich === 'goals') return null;
  if (bereich === 'days') return {};
  return [];
}

function istObjekt(wert) {
  return wert !== null && typeof wert === 'object' && !Array.isArray(wert);
}

/** Erstellt das Backup aus allen Daten. zeitpunkt: Date */
export function erstelleBackup(daten, version, zeitpunkt) {
  const inhalt = {};
  for (const bereich of Object.keys(BACKUP_BEREICHE)) {
    inhalt[bereich] = daten?.[bereich] ?? leererBereich(bereich);
  }
  return { format: BACKUP_FORMAT, version, erstellt: zeitpunkt.toISOString(), daten: inhalt };
}

/** Text für die Datei (eingerückt, damit man sie notfalls lesen kann). */
export function backupText(backup) {
  return `${JSON.stringify(backup, null, 2)}\n`;
}

/** Dateiname, z. B. "tracker-backup_2026-11-29.json" */
export function backupDateiname(tagSchluessel) {
  return `tracker-backup_${tagSchluessel}.json`;
}

// Prüft einen Bereich. Ergebnis: true = in Ordnung
function bereichGueltig(bereich, wert) {
  const art = BACKUP_BEREICHE[bereich];
  if (art === 'ziele') return wert === null || istObjekt(wert);
  if (art === 'tage') {
    if (!istObjekt(wert)) return false;
    return Object.entries(wert).every(([tag, day]) =>
      /^\d{4}-\d{2}-\d{2}$/.test(tag) && istObjekt(day) &&
      (day.entries === undefined || (Array.isArray(day.entries) && day.entries.every(istObjekt))));
  }
  if (!Array.isArray(wert) || !wert.every(istObjekt)) return false;
  if (MIT_ID.includes(bereich)) return wert.every((e) => typeof e.id === 'string' && e.id !== '');
  return true;
}

/**
 * Prüft den Text einer gewählten Backup-Datei.
 * Ergebnis: { ok: true, backup } oder { ok: false, fehler: "<verständlicher Satz>" }.
 * Fehlende Bereiche werden mit leeren Werten aufgefüllt.
 */
export function pruefeBackup(text, aktuelleVersion) {
  const roh = String(text ?? '');
  const keinBackup = 'Das ist keine Backup-Datei dieser App. Es wurde nichts verändert.';
  if (roh.trim() === '') return { ok: false, fehler: 'Die Datei ist leer. Es wurde nichts verändert.' };

  let wert;
  try {
    wert = JSON.parse(roh.replace(/^\uFEFF/, ''));
  } catch {
    // Export zuerst prüfen: Sein „Hinweis für Claude“ erwähnt auch „tracker-produkte“
    if (roh.includes('tracker-export')) {
      return { ok: false, fehler: 'Das ist ein Export für Claude, kein Backup. Es wurde nichts verändert.' };
    }
    if (roh.includes('tracker-produkte')) {
      return { ok: false, fehler: 'Das ist eine Produktliste von Claude, kein Backup. Es wurde nichts verändert.' };
    }
    return { ok: false, fehler: keinBackup };
  }

  if (!istObjekt(wert) || wert.format !== BACKUP_FORMAT || !istObjekt(wert.daten)) {
    return { ok: false, fehler: keinBackup };
  }
  if (!Number.isInteger(wert.version) || wert.version < 1) {
    return { ok: false, fehler: 'Die Versionsnummer im Backup ist unlesbar. Es wurde nichts verändert.' };
  }
  if (wert.version > aktuelleVersion) {
    return {
      ok: false,
      fehler: 'Dieses Backup stammt von einer neueren Version der App. Bitte lade die Seite neu und versuche es dann noch einmal. Es wurde nichts verändert.',
    };
  }

  const daten = {};
  for (const bereich of Object.keys(BACKUP_BEREICHE)) {
    const inhalt = wert.daten[bereich];
    if (inhalt === undefined) {
      daten[bereich] = leererBereich(bereich);
    } else if (bereichGueltig(bereich, inhalt)) {
      daten[bereich] = inhalt;
    } else {
      return {
        ok: false,
        fehler: `Das Backup ist beschädigt (Bereich „${BACKUP_NAMEN[bereich]}“ ist unlesbar). Es wurde nichts verändert.`,
      };
    }
  }

  const erstellt = typeof wert.erstellt === 'string' && !Number.isNaN(Date.parse(wert.erstellt))
    ? wert.erstellt : null;
  return { ok: true, backup: { format: BACKUP_FORMAT, version: wert.version, erstellt, daten } };
}

/** Zahlen für die Vorschau: { lebensmittel, rezepte, toepfe, offeneToepfe, tage, eintraege, ziele } */
export function backupUebersicht(daten) {
  const tage = Object.values(daten?.days ?? {});
  return {
    lebensmittel: (daten?.foods ?? []).length,
    rezepte: (daten?.recipes ?? []).length,
    toepfe: (daten?.pots ?? []).length,
    offeneToepfe: (daten?.batches ?? []).filter((b) => b.open).length,
    tage: tage.length,
    eintraege: tage.reduce((summe, day) => summe + (day.entries ?? []).length, 0),
    ziele: hatZiele(daten?.goals),
  };
}

/**
 * Übersicht als eine Zeile, z. B.
 * "58 Lebensmittel · 12 Rezepte · 14 Tage mit 87 Einträgen · 2 Töpfe · 1 offener Topf · Ziele gesetzt"
 */
export function uebersichtText(u) {
  const teile = [
    anzahlText(u.lebensmittel, 'Lebensmittel', 'Lebensmittel'),
    anzahlText(u.rezepte, 'Rezept', 'Rezepte'),
    `${anzahlText(u.tage, 'Tag', 'Tage')} mit ${anzahlText(u.eintraege, 'Eintrag', 'Einträgen')}`,
    anzahlText(u.toepfe, 'Topf', 'Töpfe'),
  ];
  if (u.offeneToepfe > 0) teile.push(anzahlText(u.offeneToepfe, 'offener Topf', 'offene Töpfe'));
  teile.push(u.ziele ? 'Ziele gesetzt' : 'keine Ziele');
  return teile.join(' · ');
}

/** Zeitpunkt aus dem Backup als "29.11.2026, 14:05" (Uhr des Geräts). Unbekannt → "". */
export function backupZeitText(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return `${zweistellig(d.getDate())}.${zweistellig(d.getMonth() + 1)}.${d.getFullYear()}, ${uhrzeit(d)}`;
}

// ===== Tagesinfo (Schritt 9): Training, Gewicht, Notiz =====

// Grenzen für die Tagesinfo. Hier ändern, falls nötig.
export const TAGESINFO_GRENZEN = { gewichtMin: 20, gewichtMax: 400, beschreibungMax: 60, notizMax: 200 };

// Text in eine Zeile bringen: Leerzeichen am Rand weg, mehrere Leerzeichen/Zeilenumbrüche → eins
function einzeilig(text) {
  return String(text ?? '').replace(/\s+/g, ' ').trim();
}

/**
 * Prüft die Eingaben aus dem Tagesinfo-Dialog.
 * eingabe: { training: true/false, beschreibung, gewicht, notiz } – Texte aus den Feldern
 * Ergebnis: { ok, fehler: { beschreibung?, gewicht?, notiz? }, werte? }
 * werte: { training: null | "Beine" | "", weight: null | 84.2, note: "" }
 *   training: null = Ruhetag, "" = Training ohne Beschreibung (wie in PLAN.md Abschnitt 3)
 */
export function pruefeTagesinfo(eingabe) {
  const g = TAGESINFO_GRENZEN;
  const fehler = {};
  const werte = {};

  const beschreibung = einzeilig(eingabe?.beschreibung);
  if (!eingabe?.training) {
    werte.training = null;
  } else if (beschreibung.length > g.beschreibungMax) {
    fehler.beschreibung = `Bitte höchstens ${g.beschreibungMax} Zeichen.`;
  } else {
    werte.training = beschreibung;
  }

  const text = String(eingabe?.gewicht ?? '').trim();
  const gewicht = leseZahl(text.replace(/\s*kg$/i, ''));
  if (text === '') werte.weight = null;
  else if (gewicht === null) fehler.gewicht = 'Das ist keine Zahl.';
  else if (gewicht < g.gewichtMin || gewicht > g.gewichtMax) {
    fehler.gewicht = `Bitte ein Gewicht von ${g.gewichtMin} bis ${g.gewichtMax} kg eingeben – oder leer lassen.`;
  } else werte.weight = gewicht;

  const notiz = einzeilig(eingabe?.notiz);
  if (notiz.length > g.notizMax) fehler.notiz = `Bitte höchstens ${g.notizMax} Zeichen.`;
  else werte.note = notiz;

  const ok = Object.keys(fehler).length === 0;
  return ok ? { ok, fehler, werte } : { ok, fehler };
}

/**
 * Neue Tage-Sammlung mit geänderter Tagesinfo. Einträge bleiben unverändert.
 * Hat der Tag danach weder Einträge noch Infos, verschwindet er (zählt nicht als "getrackt").
 */
export function tageMitTagesinfo(days, tag, werte) {
  const day = { ...leererTag(), ...(days?.[tag] ?? {}) };
  const neuerTag = { ...day, training: werte.training, weight: werte.weight, note: werte.note };
  const neu = { ...days };
  if ((neuerTag.entries ?? []).length === 0 && !hatTagesinfo(neuerTag)) delete neu[tag];
  else neu[tag] = neuerTag;
  return neu;
}

/** Gewicht als Text: 84.2 → "84,2 kg" */
export function gewichtText(kg) {
  return `${formatZahl(kg, 1)} kg`;
}

/**
 * Tagesinfo als eine Zeile für die Heute-Seite, z. B. "Training: Beine · 84,2 kg · krank".
 * Ohne Infos: "Ruhetag".
 */
export function tagesinfoText(day) {
  const training = day?.training;
  const teile = [training == null ? 'Ruhetag' : (training === '' ? 'Training' : `Training: ${training}`)];
  if (typeof day?.weight === 'number') teile.push(gewichtText(day.weight));
  if ((day?.note ?? '') !== '') teile.push(day.note);
  return teile.join(' · ');
}

// ===== Export für Claude (Schritt 9, Format „tracker-export v1“, PLAN.md 9.1) =====
//
// ACHTUNG: Das Format ist ein fester Vertrag mit Claude im Chat. Nicht ändern,
// ohne vorher zu fragen. Bei Änderungen: Versionsnummer erhöhen (v2).

export const EXPORT_MARKE = '<!-- tracker-export v1 -->';

// Zeitraum-Auswahl im Export-Dialog (Anzahl Tage bis einschließlich heute)
export const EXPORT_ZEITRAEUME = [7, 14, 30];

// Höchstens so viele Tage auf einmal (eigener Zeitraum)
export const EXPORT_TAGE_MAX = 366;

const SCHLUESSEL_MUSTER = /^\d{4}-\d{2}-\d{2}$/;

function gueltigerSchluessel(schluessel) {
  return SCHLUESSEL_MUSTER.test(String(schluessel ?? '')) &&
    datumsSchluessel(ausSchluessel(schluessel)) === schluessel; // z. B. 2026-02-30 gibt es nicht
}

/** Alle Tage von … bis (einschließlich) als Schlüssel-Liste (höchstens EXPORT_TAGE_MAX + 1). */
export function tageImZeitraum(von, bis) {
  const tage = [];
  for (let t = von; t <= bis && tage.length <= EXPORT_TAGE_MAX; t = verschiebeTag(t, 1)) tage.push(t);
  return tage;
}

/**
 * Zeitraum für den Export.
 * auswahl: 7, 14, 30 (= so viele Tage bis einschließlich heute) oder "eigen" (dann von/bis nötig)
 * Ergebnis: { ok: true, von, bis, anzahl } oder { ok: false, fehler: "Text" }
 */
export function exportZeitraum(auswahl, heuteSchluessel, von = '', bis = '') {
  if (auswahl !== 'eigen') {
    const n = Number(auswahl);
    if (!Number.isInteger(n) || n < 1) return { ok: false, fehler: 'Bitte einen Zeitraum wählen.' };
    return { ok: true, von: verschiebeTag(heuteSchluessel, -(n - 1)), bis: heuteSchluessel, anzahl: n };
  }
  if (!von) return { ok: false, fehler: 'Bitte wähle, ab welchem Tag.' };
  if (!bis) return { ok: false, fehler: 'Bitte wähle, bis zu welchem Tag.' };
  if (!gueltigerSchluessel(von) || !gueltigerSchluessel(bis)) return { ok: false, fehler: 'Das Datum ist unlesbar.' };
  if (von > bis) return { ok: false, fehler: '„Von“ liegt nach „Bis“. Bitte tausche die beiden Tage.' };
  const anzahl = tageImZeitraum(von, bis).length;
  if (anzahl > EXPORT_TAGE_MAX) return { ok: false, fehler: `Bitte höchstens ${EXPORT_TAGE_MAX} Tage auf einmal.` };
  return { ok: true, von, bis, anzahl };
}

// Tag mit Einträgen = "getrackt"
function istGetrackt(day) {
  return (day?.entries ?? []).length > 0;
}

/** Zahlen für die Vorschau im Dialog: { tage, getrackt } */
export function exportUebersicht(days, von, bis) {
  const tage = tageImZeitraum(von, bis);
  return { tage: tage.length, getrackt: tage.filter((t) => istGetrackt(days?.[t])).length };
}

/** Dateiname, z. B. "ernaehrung_2026-11-18_bis_2026-11-24.md" */
export function exportDateiname(von, bis) {
  return `ernaehrung_${von}_bis_${bis}.md`;
}

/** "2026-11-18" → "18.11.2026" */
export function datumLang(schluessel) {
  const [j, m, t] = String(schluessel).split('-');
  return `${t}.${m}.${j}`;
}

// "2026-11-18" → "Mo 18.11."
function tagKurz(schluessel) {
  const d = ausSchluessel(schluessel);
  return `${WOCHENTAGE[d.getDay()]} ${zweistellig(d.getDate())}.${zweistellig(d.getMonth() + 1)}.`;
}

// Text für eine Tabellenzelle: einzeilig, ohne senkrechten Strich (der würde die Tabelle zerbrechen)
function zelle(text) {
  return einzeilig(text).replace(/\|/g, '/');
}

// Tabellenzeile: "| a | b | |" (leere Zellen mit genau einem Leerzeichen, wie im Muster)
function tabellenZeile(zellen) {
  return `|${zellen.map((z) => (z === '' ? ' ' : ` ${z} `)).join('|')}|`;
}

// Gerundete Zahl für den Export: kcal und Makros als ganze Zahlen ("2.480", "158")
function exportZahl(wert) {
  return formatZahl(Number(wert) || 0, 0);
}

function trainingSpalte(training) {
  if (training == null) return '–';
  return training === '' ? 'Training' : zelle(training);
}

function trainingUeberschrift(training) {
  if (training == null) return 'Ruhetag';
  return training === '' ? 'Training' : `Training: ${einzeilig(training)}`;
}

// Ziele als Zeile mit normalen Leerzeichen, z. B. "2.600 kcal · 160 g Protein · 280 g KH · 85 g Fett"
function exportZieleText(goals) {
  if (!hatZiele(goals)) return 'keine festgelegt';
  const namen = { kcal: 'kcal', protein: 'g Protein', carbs: 'g KH', fat: 'g Fett' };
  return ZIEL_FELDER
    .filter((feld) => zielWert(goals, feld) !== null)
    .map((feld) => `${zielZahl(goals[feld])} ${namen[feld]}`)
    .join(' · ');
}

function durchschnitt(summen) {
  const d = { kcal: 0, protein: 0, carbs: 0, fat: 0 };
  for (const s of summen) for (const n of NAEHRWERTE) d[n] += s[n] / summen.length;
  return d;
}

function summenZellen(werte) {
  return NAEHRWERTE.map((n) => exportZahl(werte[n]));
}

// Name eines Eintrags im Export. Topf-Einträge mit Kochdatum: "Kichererbsen-Curry (Topf vom 17.11.)"
function eintragName(entry, toepfeNachId) {
  const name = zelle(entry.name);
  if (entry.source?.type !== 'batch') return name;
  const datum = toepfeNachId.get(entry.source.id)?.date;
  if (!gueltigerSchluessel(datum)) return name;
  const [, m, t] = datum.split('-');
  return `${name} (Topf vom ${t}.${m}.)`;
}

function eintragMenge(entry) {
  return entry.portions > 0 ? portionenText(entry.portions) : grammText(Number(entry.grams) || 0);
}

/**
 * Erstellt den Export für Claude als Markdown-Text (Format „tracker-export v1“, PLAN.md 9.1).
 * daten: { days, foods, batches, goals }
 * von, bis: "2026-11-18" (einschließlich)
 * mitEinzelnen: true = Abschnitt "Einzelne Tage" mit allen Einträgen
 */
export function erstelleExport(daten, von, bis, mitEinzelnen) {
  const days = daten?.days ?? {};
  const tage = tageImZeitraum(von, bis);
  const getrackt = tage.filter((t) => istGetrackt(days[t]));
  const summeVon = (t) => summeEintraege(days[t].entries);
  const z = [];

  // Kopf
  z.push('# Ernährungs-Export', EXPORT_MARKE, '');
  z.push(`Zeitraum: ${datumLang(von)} – ${datumLang(bis)} (${anzahlText(tage.length, 'Tag', 'Tage')}, davon ${formatZahl(getrackt.length)} mit Einträgen)`);
  z.push(`Tagesziele: ${exportZieleText(daten?.goals)}`);
  z.push('Alle Werte gerundet. Tage ohne Einträge wurden nicht getrackt (nicht: nichts gegessen).', '');

  // Überblick: jeder Tag im Zeitraum
  z.push('## Überblick', '');
  z.push('| Tag | Training | kcal | Protein | KH | Fett | Gewicht | Notiz |');
  z.push('|---|---|---:|---:|---:|---:|---:|---|');
  for (const t of tage) {
    const day = days[t];
    const gewicht = typeof day?.weight === 'number' ? formatZahl(day.weight, 1) : '';
    const werte = istGetrackt(day) ? summenZellen(summeVon(t)) : ['nicht getrackt', '', '', ''];
    z.push(tabellenZeile([tagKurz(t), trainingSpalte(day?.training), ...werte, gewicht, zelle(day?.note)]));
  }

  // Durchschnitte nur über getrackte Tage
  const durchschnittZeile = (titel, liste) =>
    tabellenZeile([`**${titel}**`, '', ...summenZellen(durchschnitt(liste.map(summeVon))), '', '']);
  if (getrackt.length === 0) {
    z.push(tabellenZeile(['**Ø alle getrackten Tage**', '', '–', '–', '–', '–', '', '']));
  } else {
    z.push(durchschnittZeile('Ø alle getrackten Tage', getrackt));
    const training = getrackt.filter((t) => days[t].training != null);
    const ruhe = getrackt.filter((t) => days[t].training == null);
    if (training.length > 0) z.push(durchschnittZeile('Ø Trainingstage', training));
    if (ruhe.length > 0) z.push(durchschnittZeile('Ø Ruhetage', ruhe));
  }
  z.push('');

  // Einzelne Tage (nur mit Schalter, nur getrackte Tage)
  if (mitEinzelnen && getrackt.length > 0) {
    const toepfeNachId = new Map((daten?.batches ?? []).map((b) => [b.id, b]));
    z.push('## Einzelne Tage', '');
    for (const t of getrackt) {
      const day = days[t];
      z.push(`### ${tagKurz(t)} – ${trainingUeberschrift(day.training)}`);
      z.push('| Uhrzeit | Was | Menge | kcal | Protein | KH | Fett |');
      z.push('|---|---|---:|---:|---:|---:|---:|');
      for (const e of eintraegeSortiert(day)) {
        z.push(tabellenZeile([zelle(e.time), eintragName(e, toepfeNachId), eintragMenge(e), ...summenZellen(e)]));
      }
      const s = summeVon(t);
      z.push('', `**Summe:** ${exportZahl(s.kcal)} kcal · ${exportZahl(s.protein)} g Protein · ${exportZahl(s.carbs)} g KH · ${exportZahl(s.fat)} g Fett`, '');
    }
  }

  // Meine Produkte
  const produkte = [...(daten?.foods ?? [])].sort(nachName).map((f) => einzeilig(f.name));
  z.push('## Meine Produkte', produkte.length > 0 ? produkte.join(', ') : '(noch keine)', '');

  // Hinweis für Claude – steht IMMER drin, damit jeder neue Chat das Import-Format kennt
  z.push('## Hinweis für Claude');
  z.push('Wenn du mir neue Produkte für die App vorschlägst, liefere sie als Datei im Format');
  z.push('„tracker-produkte v1“ (Markdown-Tabelle, Werte pro 100 g):');
  z.push('| Name | kcal | Protein | KH | Fett | Portion | Portion g | Quelle | Barcode |');
  z.push('Quelle ist „Etikett“ oder „ca.“. Barcode (EAN, nur Ziffern) eintragen, wenn bekannt, sonst leer lassen.');
  z.push('Prüfe die Liste „Meine Produkte“, um Doppelte zu vermeiden.');

  return `${z.join('\n')}\n`;
}

// ===== Import von Claude: Format „tracker-produkte v1“ (PLAN.md 9.2) =====

// Nur ein Erkennungszeichen – fehlt es, wird die Datei trotzdem gelesen.
export const PRODUKTE_MARKE = '<!-- tracker-produkte v1 -->';

// Erkannte Spaltenüberschriften (vereinfacht: klein, ohne Leerzeichen, Klammern, Punkte; ß = ss).
// Benutzt Claude einmal andere Überschriften, hier die neue Schreibweise ergänzen.
const PRODUKT_SPALTEN = {
  name: ['name', 'produkt', 'lebensmittel'],
  kcal: ['kcal', 'kalorien', 'energie', 'energiekcal', 'brennwert'],
  protein: ['protein', 'eiweiss'],
  carbs: ['kh', 'kohlenhydrate'],
  fat: ['fett'],
  unitName: ['portion', 'portionname', 'portionsname'],
  unitGrams: ['portiong', 'portioning', 'portiongramm', 'portioningramm', 'portionsgroesse', 'portionsgewicht'],
  note: ['quelle'],
  barcode: ['barcode', 'ean', 'ean13', 'gtin', 'strichcode'], // optional, ab Schritt 12
};

// Pflichtspalten mit dem Namen, der in Meldungen erscheint
const PRODUKT_PFLICHT = [['name', 'Name'], ['kcal', 'kcal'], ['protein', 'Protein'], ['carbs', 'KH'], ['fat', 'Fett']];

function spaltenText(text) {
  return String(text ?? '')
    .toLocaleLowerCase('de')
    .replace(/ß/g, 'ss').replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue')
    .replace(/[\s()[\].*_:/-]/g, '')
    .replace(/(pro|je)?100(g|ml)/g, '');
}

// Welche Bedeutung hat eine Spaltenüberschrift? (z. B. "Eiweiß (g)" → "protein") oder null
function spaltenArt(ueberschrift) {
  const t = spaltenText(ueberschrift);
  if (t === '') return null;
  const finde = (x) => Object.keys(PRODUKT_SPALTEN).find((art) => PRODUKT_SPALTEN[art].includes(x)) ?? null;
  // Erst genau, dann ohne angehängte Einheit ("fettg" → "fett", "energiekcal" → "energie")
  return finde(t) ?? finde(t.replace(/(ingramm|gramm|ing|g|inkcal|kcal)$/, ''));
}

// Teilt eine Tabellenzeile "| a | b |" in ihre Zellen. "\|" zählt nicht als Trenner.
function tabellenZellen(zeile) {
  let t = zeile.trim();
  if (t.startsWith('|')) t = t.slice(1);
  if (t.endsWith('|') && !t.endsWith('\\|')) t = t.slice(0, -1);
  return t.split(/(?<!\\)\|/).map((z) => z.replace(/\\\|/g, '|'));
}

function istTrennzeile(zeile) {
  return /^\|?(\s*:?-{2,}:?\s*\|)*\s*:?-{2,}:?\s*\|?$/.test(zeile.trim());
}

// Zelle säubern: Leerzeichen, **fett**, "–" = leer
function importZelle(text) {
  let t = String(text ?? '').trim().replace(/\s+/g, ' ');
  for (;;) {
    const ohne = t.replace(/^(\*\*|__)(.*)\1$/, '$2').replace(/^([*_])(.*)\1$/, '$2').trim();
    if (ohne === t) break;
    t = ohne;
  }
  return /^[-–—]+$/.test(t) ? '' : t;
}

// Zahl aus einer Zelle. Erlaubt "ca. 120", "14,6 g", "120 kcal".
// Tausenderpunkt nur bei kcal ("1.234" = 1234), sonst ist ein Punkt immer Dezimalzeichen ("8.5" = 8,5).
function importZahl(text, mitTausenderpunkt) {
  const t = String(text).replace(/^(ca\.?|~|≈)\s*/i, '').replace(/\s*(kcal|g)\.?$/i, '').trim();
  if (t === '') return null;
  if (!mitTausenderpunkt && !t.includes(',')) {
    return /^-?(\d+(\.\d*)?|\.\d+)$/.test(t) ? Number(t) : null;
  }
  return leseZahl(t);
}

// Alle Tabellen im Text: [{ kopf: [...], zeilen: [[...], ...] }]
function tabellenIm(text) {
  const tabellen = [];
  let aktuell = null;
  for (const roh of String(text ?? '').replace(/^﻿/, '').split(/\r?\n/)) {
    const zeile = roh.trim();
    if (!zeile.startsWith('|')) {
      aktuell = null;
      continue;
    }
    if (!aktuell) {
      aktuell = { kopf: tabellenZellen(zeile).map(importZelle), zeilen: [] };
      tabellen.push(aktuell);
    } else if (!istTrennzeile(zeile)) {
      aktuell.zeilen.push(tabellenZellen(zeile));
    }
  }
  return tabellen;
}

function produktKurzwerte(f) {
  return {
    kcal: f.kcal, protein: f.protein, carbs: f.carbs, fat: f.fat,
    unit: f.unit ?? null, note: f.note, barcode: f.barcode ?? null,
  };
}

/**
 * Liest eine Produktdatei von Claude (Format „tracker-produkte v1“).
 *
 * text: der ganze Datei-Inhalt (Erklärtext drumherum ist egal)
 * vorhandene: alle gespeicherten Lebensmittel (für "ersetzt vorhandenes")
 *
 * Ergebnis: { ok: false, fehler } – keine passende Tabelle
 *        oder { ok: true, zeilen: [...] }, je Tabellenzeile:
 *   { nr, name, status: 'neu' | 'ersetzt' | 'fehler', grund, warnung,
 *     werte? (name, kcal, protein, carbs, fat, unit, note), alt?, altId? }
 */
export function leseProdukte(text, vorhandene = []) {
  const tabellen = tabellenIm(text);
  if (tabellen.length === 0) {
    return { ok: false, fehler: 'Keine Tabelle gefunden. Füge den Text von Claude mit der Produkt-Tabelle ein (die Zeilen beginnen mit „|“).' };
  }
  // Die erste Tabelle mit den Spalten "Name" und "kcal" zählt
  const tabelle = tabellen.find((t) => {
    const arten = t.kopf.map(spaltenArt);
    return arten.includes('name') && arten.includes('kcal');
  });
  if (!tabelle) {
    return { ok: false, fehler: 'Keine passende Tabelle gefunden. Die Tabelle braucht mindestens die Spalten „Name“ und „kcal“.' };
  }

  // Spalte → Position (bei doppelten Überschriften zählt die erste)
  const pos = {};
  tabelle.kopf.forEach((k, i) => {
    const art = spaltenArt(k);
    if (art && !(art in pos)) pos[art] = i;
  });
  const fehlend = PRODUKT_PFLICHT.filter(([art]) => !(art in pos)).map(([, name]) => `„${name}“`);
  if (fehlend.length > 0) {
    const liste = fehlend.length === 1 ? fehlend[0] : `${fehlend.slice(0, -1).join(', ')} und ${fehlend.at(-1)}`;
    return {
      ok: false,
      fehler: `In der Tabelle ${fehlend.length === 1 ? 'fehlt die Spalte' : 'fehlen die Spalten'} ${liste}. Gebraucht werden: Name, kcal, Protein, KH, Fett.`,
    };
  }

  const vorhandenNachName = new Map(vorhandene.map((f) => [vergleichsName(f.name), f]));
  const schonGelesen = new Map(); // Name → Zeilennummer (nur gültige Zeilen)
  const barcodesInDatei = new Map(); // Barcode → Zeilennummer (nur gültige Zeilen)
  const zeilen = [];

  for (const zellen of tabelle.zeilen) {
    if (zellen.every((z) => importZelle(z) === '')) continue; // leere Zeile
    const wert = (art) => (art in pos ? importZelle(zellen[pos[art]]) : '');

    const nr = zeilen.length + 1;
    const name = wert('name');
    const gruende = [];
    const warnungen = [];
    const werte = { name };

    if (name === '') gruende.push('Name fehlt.');

    // Pflicht-Nährwerte pro 100 g
    for (const [art, label] of PRODUKT_PFLICHT.slice(1)) {
      const text = wert(art);
      const zahl = importZahl(text, art === 'kcal');
      const max = art === 'kcal' ? GRENZEN.kcalMax : GRENZEN.makroMax;
      const einheit = art === 'kcal' ? '' : ' g';
      if (text === '') gruende.push(`${label} fehlt.`);
      else if (zahl === null) gruende.push(`${label}: „${text}“ ist keine Zahl.`);
      else if (zahl < 0) gruende.push(`${label} darf nicht negativ sein.`);
      else if (zahl > max) gruende.push(`${label}: ${zahlFuerFeld(zahl)}${einheit} ist zu viel (höchstens ${formatZahl(max)}${einheit} pro 100 g).`);
      else werte[art] = zahl;
    }
    const makrosOk = ['protein', 'carbs', 'fat'].every((a) => typeof werte[a] === 'number');
    if (makrosOk && werte.protein + werte.carbs + werte.fat > GRENZEN.makroMax + 1e-9) {
      gruende.push('Protein, KH und Fett zusammen sind mehr als 100 g – das geht bei 100 g nicht.');
    }

    // Portion: nur Name und Gramm zusammen, sonst weglassen
    const unitName = wert('unitName');
    const unitText = wert('unitGrams');
    werte.unit = null;
    if (unitName !== '' || unitText !== '') {
      const gramm = importZahl(unitText, false);
      if (unitName !== '' && gramm !== null && gramm > 0 && gramm <= GRAMM_MAX) {
        werte.unit = { name: unitName, grams: gramm };
      } else {
        warnungen.push('Portion unvollständig oder ungültig – wird weggelassen.');
      }
    }

    // Quelle: "Etikett" oder (Standard) "ca."
    werte.note = /etikett/i.test(wert('note')) ? 'Etikett' : 'ca.';

    // Barcode (optional): ungültig oder schon bei einem anderen Produkt → weglassen, nur Warnung
    const schluessel = vergleichsName(name);
    werte.barcode = null;
    const barcodeText = wert('barcode');
    if (barcodeText !== '') {
      const bc = pruefeBarcode(barcodeText);
      const anderes = bc.ok
        ? vorhandene.find((f) => vergleichsName(f.name) !== schluessel && gleicherBarcode(f.barcode, bc.barcode))
        : null;
      if (!bc.ok) warnungen.push(`Barcode „${barcodeText}“ ist ungültig – wird weggelassen.`);
      else if (anderes) warnungen.push(`Barcode gehört schon zu „${anderes.name}“ – wird weggelassen.`);
      else werte.barcode = bc.barcode;
    }

    // Doppelt in der Datei? Die erste gültige Zeile gilt.
    if (gruende.length === 0 && schonGelesen.has(schluessel)) {
      gruende.push(`Steht schon in Zeile ${schonGelesen.get(schluessel)} – nur die erste wird übernommen.`);
    }
    // Gleicher Barcode schon in einer früheren Zeile? Dann hier weglassen.
    const frueherMitBarcode = werte.barcode
      ? [...barcodesInDatei].find(([code]) => gleicherBarcode(code, werte.barcode)) : null;
    if (gruende.length === 0 && frueherMitBarcode) {
      warnungen.push(`Barcode steht schon in Zeile ${frueherMitBarcode[1]} – wird hier weggelassen.`);
      werte.barcode = null;
    }

    // kcal passen nicht zu den Makros? (nur Warnung – Ballaststoffe o. Ä. können das erklären)
    if (gruende.length === 0) {
      const berechnet = 4 * werte.protein + 4 * werte.carbs + 9 * werte.fat;
      const weicht = berechnet === 0 ? werte.kcal > 0 : Math.abs(werte.kcal - berechnet) / berechnet > 0.25;
      if (weicht) {
        warnungen.unshift(`kcal passen nicht zu den Makros (daraus ergeben sich ca. ${formatZahl(berechnet)} kcal) – am besten mit der Packung vergleichen.`);
      }
    }

    const zeile = { nr, name, status: 'fehler', grund: gruende.join(' '), warnung: warnungen.join(' ') };
    if (gruende.length === 0) {
      schonGelesen.set(schluessel, nr);
      if (werte.barcode) barcodesInDatei.set(werte.barcode, nr);
      zeile.werte = werte;
      const alt = vorhandenNachName.get(schluessel);
      if (alt) {
        zeile.status = 'ersetzt';
        zeile.alt = produktKurzwerte(alt);
        zeile.altId = alt.id;
      } else {
        zeile.status = 'neu';
      }
    }
    zeilen.push(zeile);
  }

  if (zeilen.length === 0) {
    return { ok: false, fehler: 'Die Tabelle enthält keine Produkte.' };
  }
  return { ok: true, zeilen };
}

/** Kurze Übersicht für die Vorschau, z. B. "4 Zeilen: 2 neu, 1 ersetzt, 1 Fehler · 1 Warnung" */
export function importZusammenfassung(zeilen) {
  const zaehle = (status) => zeilen.filter((z) => z.status === status).length;
  const neu = zaehle('neu');
  const ersetzt = zaehle('ersetzt');
  const fehler = zaehle('fehler');
  const warnungen = zeilen.filter((z) => z.status !== 'fehler' && z.warnung).length;
  const teile = [];
  if (neu) teile.push(`${formatZahl(neu)} neu`);
  if (ersetzt) teile.push(`${formatZahl(ersetzt)} ersetzt`);
  if (fehler) teile.push(anzahlText(fehler, 'Fehler', 'Fehler'));
  let text = `${anzahlText(zeilen.length, 'Zeile', 'Zeilen')}: ${teile.join(', ')}`;
  if (warnungen) text += ` · ${anzahlText(warnungen, 'Warnung', 'Warnungen')}`;
  return text;
}

/** Nährwerte einer Vorschau-Zeile, z. B. "133 kcal · 14,6 g Protein · 1,2 g KH · 8,0 g Fett" */
export function produktWerteText(w) {
  return `${formatZahl(w.kcal)} kcal · ${formatZahl(w.protein, 1)} g Protein · ${formatZahl(w.carbs, 1)} g KH · ${formatZahl(w.fat, 1)} g Fett`;
}

/**
 * Übernimmt die angehakten Zeilen aus leseProdukte in die Lebensmittel-Liste.
 * - neu: bekommt eine neue Kennung
 * - ersetzt: behält Kennung und Namen (damit Rezepte und "Zuletzt gegessen" weiter passen),
 *   Nährwerte und Quelle werden ersetzt, die Portion nur, wenn Claude eine mitliefert.
 * Fehler-Zeilen werden übersprungen. Die Originalliste bleibt unverändert.
 *
 * Ergebnis: { foods: neue Liste, neu: Anzahl, ersetzt: Anzahl }
 */
export function uebernehmeProdukte(foods, zeilen) {
  const liste = [...foods];
  const ids = liste.map((f) => f.id);
  let neu = 0;
  let ersetzt = 0;
  for (const z of zeilen) {
    if (z.status === 'fehler' || !z.werte) continue;
    const index = z.altId != null ? liste.findIndex((f) => f.id === z.altId) : -1;
    if (index >= 0) {
      const alt = liste[index];
      const { name, ...werte } = z.werte; // Name bleibt wie gespeichert
      liste[index] = {
        ...alt, ...werte,
        unit: werte.unit ?? alt.unit ?? null,
        barcode: werte.barcode ?? alt.barcode ?? null, // ohne neuen Barcode bleibt der alte
      };
      ersetzt += 1;
    } else {
      const id = neueId(z.werte.name, ids);
      ids.push(id);
      liste.push({ id, ...z.werte });
      neu += 1;
    }
  }
  return { foods: liste, neu, ersetzt };
}
