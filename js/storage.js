// Speichern und Laden aller Daten, Daten-Version und Migration.
//
// Alle Funktionen bekommen den Speicher als Parameter (im Browser: localStorage,
// in den Tests: ein Ersatz-Speicher). Sie werfen keine Fehler, sondern geben
// { ok: true, ... } oder { ok: false, fehler: "<verständlicher Text>" } zurück.

// Bereiche und ihre Schlüssel im Browser-Speicher (siehe PLAN.md Abschnitt 3)
export const BEREICHE = {
  foods: 'tracker.foods',
  recipes: 'tracker.recipes',
  batches: 'tracker.batches',
  pots: 'tracker.pots',
  goals: 'tracker.goals',
  days: 'tracker.days',
  recent: 'tracker.recent',
};

export const VERSION_SCHLUESSEL = 'tracker.version';

// Aktuelle Version des Datenformats. Ändert sich das Format:
// Zahl erhöhen UND unten in MIGRATIONEN eine Umwandlung ergänzen (mit Test!).
export const AKTUELLE_VERSION = 1;

// Umwandlungen alter Daten. Schlüssel = alte Version, Funktion wandelt in Version + 1 um.
// Beispiel: 1: (speicher) => { ...Daten von Version 1 auf 2 umbauen... }
export const MIGRATIONEN = {};

// Namen der Bereiche für Meldungen
const BEREICH_NAMEN = {
  foods: 'Lebensmittel',
  recipes: 'Rezepte',
  batches: 'Gekochte Töpfe',
  pots: 'Töpfe',
  goals: 'Ziele',
  days: 'Tage',
  recent: 'Zuletzt gegessen',
};

// Wert, wenn ein Bereich noch nie gespeichert wurde
export function standardwert(bereich) {
  switch (bereich) {
    case 'goals': return null;
    case 'days': return {};
    default: return [];
  }
}

const DEFEKT_PRAEFIX = 'tracker.defekt.';

// ----- Fehlertexte -----

const TEXT_VOLL = 'Der Speicher auf diesem Gerät ist voll. Die letzte Änderung wurde nicht gespeichert.';
const TEXT_NICHT_VERFUEGBAR = 'Dieser Browser lässt die App gerade nicht speichern (z. B. im privaten Fenster). Änderungen gehen beim Schließen verloren.';
const TEXT_NEUERE_VERSION = 'Deine Daten stammen von einer neueren Version der App. Damit nichts verloren geht, speichert diese Version nichts. Bitte lade die Seite neu.';
const TEXT_VERSION_UNLESBAR = 'Die Versionsnummer deiner Daten ist unlesbar. Damit nichts verloren geht, speichert die App vorerst nichts.';

function istSpeicherVoll(err) {
  return Boolean(err) && (
    err.name === 'QuotaExceededError' ||
    err.name === 'NS_ERROR_DOM_QUOTA_REACHED' ||
    err.code === 22 || err.code === 1014
  );
}

/** Macht aus einem technischen Fehler einen verständlichen Satz. */
export function fehlerText(err) {
  return istSpeicherVoll(err) ? TEXT_VOLL : TEXT_NICHT_VERFUEGBAR;
}

// ----- Hilfsfunktionen -----

function schluesselFuer(bereich) {
  const schluessel = BEREICHE[bereich];
  if (!schluessel) throw new Error(`Unbekannter Speicher-Bereich: ${bereich}`);
  return schluessel;
}

function istGueltigesJson(text) {
  try { JSON.parse(text); return true; } catch { return false; }
}

// Legt eine Sicherheitskopie eines unlesbaren Eintrags an.
function sichereDefekt(speicher, bereich, rohtext) {
  try {
    const zeit = new Date().toISOString().replace(/[:.]/g, '-');
    let schluessel = `${DEFEKT_PRAEFIX}${bereich}.${zeit}`;
    for (let i = 2; speicher.getItem(schluessel) !== null; i++) {
      schluessel = `${DEFEKT_PRAEFIX}${bereich}.${zeit}-${i}`;
    }
    speicher.setItem(schluessel, rohtext);
    return { ok: true, schluessel };
  } catch (err) {
    return { ok: false, fehler: fehlerText(err) };
  }
}

// ----- Laden und Speichern -----

/**
 * Lädt einen Bereich (z. B. "foods").
 * Ergebnis: { ok, wert, fehler? } – wert ist immer brauchbar (notfalls der Standardwert).
 */
export function lade(speicher, bereich) {
  const schluessel = schluesselFuer(bereich);
  let rohtext;
  try {
    rohtext = speicher.getItem(schluessel);
  } catch (err) {
    return { ok: false, wert: standardwert(bereich), fehler: fehlerText(err) };
  }

  if (rohtext === null) return { ok: true, wert: standardwert(bereich) };

  try {
    return { ok: true, wert: JSON.parse(rohtext) };
  } catch {
    // Unlesbar: erst Sicherheitskopie, dann (und nur dann) durch Standardwert ersetzen.
    const name = BEREICH_NAMEN[bereich];
    const kopie = sichereDefekt(speicher, bereich, rohtext);
    if (!kopie.ok) {
      return {
        ok: false, wert: standardwert(bereich),
        fehler: `Die gespeicherten ${name} sind beschädigt. Es konnte keine Sicherheitskopie angelegt werden, deshalb werden sie nicht verändert.`,
      };
    }
    try {
      speicher.setItem(schluessel, JSON.stringify(standardwert(bereich)));
    } catch { /* egal – die Kopie ist sicher, speichere() versucht es später erneut */ }
    return {
      ok: false, wert: standardwert(bereich),
      fehler: `Die gespeicherten ${name} waren beschädigt. Eine Sicherheitskopie wurde angelegt, der Bereich startet leer.`,
    };
  }
}

/**
 * Speichert einen Bereich. Ergebnis: { ok, fehler? }
 * Überschreibt nie unlesbare Daten, für die es noch keine Sicherheitskopie gibt.
 */
export function speichere(speicher, bereich, wert) {
  const schluessel = schluesselFuer(bereich);
  try {
    const alt = speicher.getItem(schluessel);
    if (alt !== null && !istGueltigesJson(alt)) {
      const kopie = sichereDefekt(speicher, bereich, alt);
      if (!kopie.ok) {
        return { ok: false, fehler: `Die gespeicherten ${BEREICH_NAMEN[bereich]} sind beschädigt und konnten nicht gesichert werden. Damit nichts verloren geht, wurde nicht gespeichert.` };
      }
    }
    speicher.setItem(schluessel, JSON.stringify(wert));
    return { ok: true };
  } catch (err) {
    return { ok: false, fehler: fehlerText(err) };
  }
}

// ----- Start -----

/**
 * Wird bei jedem App-Start aufgerufen.
 * - Allererster Start (keine Versionsnummer): fehlende Bereiche mit Startdaten bzw.
 *   leeren Werten füllen. Vorhandene Bereiche werden NIE überschrieben.
 * - Ältere Version: Migrationen der Reihe nach ausführen.
 * - Neuere oder unlesbare Version: nichts schreiben, nurLesen = true.
 *
 * Ergebnis: { ok, ersterStart, nurLesen, fehler? }
 * optionen (nur für Tests): { aktuelleVersion, migrationen }
 */
export function starte(speicher, startdaten, optionen = {}) {
  const aktuelle = optionen.aktuelleVersion ?? AKTUELLE_VERSION;
  const migrationen = optionen.migrationen ?? MIGRATIONEN;

  try {
    const rohVersion = speicher.getItem(VERSION_SCHLUESSEL);

    if (rohVersion === null) {
      let ersterStart = false;
      for (const [bereich, schluessel] of Object.entries(BEREICHE)) {
        if (speicher.getItem(schluessel) !== null) continue; // vorhandene Daten bleiben
        const wert = startdaten[bereich] ?? standardwert(bereich);
        speicher.setItem(schluessel, JSON.stringify(wert));
        if (bereich === 'foods') ersterStart = true;
      }
      // Versionsnummer zuletzt: bricht das Einspielen ab, wird es beim nächsten Start fortgesetzt.
      speicher.setItem(VERSION_SCHLUESSEL, String(aktuelle));
      return { ok: true, ersterStart, nurLesen: false };
    }

    const version = Number(rohVersion);
    if (!Number.isInteger(version) || version < 1) {
      return { ok: false, ersterStart: false, nurLesen: true, fehler: TEXT_VERSION_UNLESBAR };
    }
    if (version > aktuelle) {
      return { ok: false, ersterStart: false, nurLesen: true, fehler: TEXT_NEUERE_VERSION };
    }

    for (let v = version; v < aktuelle; v++) {
      const migration = migrationen[v];
      if (!migration) {
        return {
          ok: false, ersterStart: false, nurLesen: true,
          fehler: `Deine Daten (Version ${v}) konnten nicht umgewandelt werden. Damit nichts verloren geht, speichert die App vorerst nichts.`,
        };
      }
      migration(speicher);
      speicher.setItem(VERSION_SCHLUESSEL, String(v + 1));
    }
    return { ok: true, ersterStart: false, nurLesen: false };
  } catch (err) {
    return { ok: false, ersterStart: false, nurLesen: false, fehler: fehlerText(err) };
  }
}

// ----- Ersatz-Speicher -----

/**
 * Speicher im Arbeitsspeicher, gleiche Funktionen wie localStorage.
 * Wird benutzt, wenn der Browser kein Speichern erlaubt, und in den Tests.
 */
export class Arbeitsspeicher {
  constructor(eintraege = {}) {
    this.daten = new Map(Object.entries(eintraege));
  }
  get length() { return this.daten.size; }
  key(i) { return [...this.daten.keys()][i] ?? null; }
  getItem(schluessel) { return this.daten.has(schluessel) ? this.daten.get(schluessel) : null; }
  setItem(schluessel, wert) { this.daten.set(schluessel, String(wert)); }
  removeItem(schluessel) { this.daten.delete(schluessel); }
  clear() { this.daten.clear(); }
}
