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
export function neueId(name, vorhandeneIds) {
  const belegt = new Set(vorhandeneIds);
  const basis = String(name ?? '')
    .toLocaleLowerCase('de')
    .replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss')
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    || 'lebensmittel';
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
 * eingabe: { name, kcal, protein, carbs, fat, unitName, unitGrams, packung }
 *          (alles Texte aus den Feldern, packung = true/false)
 * vorhandene: alle gespeicherten Lebensmittel (für den Doppelt-Check)
 * eigeneId: beim Bearbeiten die id des Lebensmittels selbst, sonst null
 *
 * Ergebnis: { ok, fehler: { feldname: "Text" }, werte? }
 * werte (nur wenn ok): { name, kcal, protein, carbs, fat, unit, note } – ohne id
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

  // Herkunft der Werte: von der Packung oder geschätzt
  werte.note = eingabe.packung ? 'Etikett' : 'ca.';

  const ok = Object.keys(fehler).length === 0;
  return ok ? { ok, fehler, werte } : { ok, fehler };
}
