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
