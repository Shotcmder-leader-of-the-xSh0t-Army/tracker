// Oberfläche der App. Rechnen passiert NICHT hier, sondern in logic.js.
import { anzahlText } from './logic.js';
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
// Wird ab Schritt 3 von der Oberfläche benutzt. Gibt true zurück, wenn es geklappt hat.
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
