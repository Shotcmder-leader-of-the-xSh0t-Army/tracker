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
export const AKTUELLE_VERSION = 2;

// Umwandlungen alter Daten. Schlüssel = alte Version, Funktion wandelt in Version + 1 um.
export const MIGRATIONEN = {
  // 1 → 2 (Schritt 12): Jedes Lebensmittel bekommt das Feld "barcode" (leer = null).
  // Alles andere bleibt genau so, wie es war.
  1: (speicher) => {
    const geladen = lade(speicher, 'foods');
    if (!geladen.ok || !Array.isArray(geladen.wert)) return; // nichts anfassen
    speichere(speicher, 'foods', migriereLebensmittelV2(geladen.wert));
  },
};

/** Ergänzt barcode: null bei allen Lebensmitteln ohne Barcode (Version 1 → 2). */
export function migriereLebensmittelV2(foods) {
  return foods.map((f) => (f && typeof f === 'object' && !('barcode' in f) ? { ...f, barcode: null } : f));
}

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

// ----- Backup einspielen -----

// Hier liegt die Kopie der Daten von vor dem letzten Backup-Import (nur die jeweils letzte).
// Notfalls kann man daraus den alten Stand wiederherstellen.
export const VOR_IMPORT_SCHLUESSEL = 'tracker.vorImport';

/**
 * Bringt die Daten eines (geprüften) Backups auf die aktuelle Version.
 * Ältere Backups laufen durch dieselben MIGRATIONEN wie beim App-Start.
 * backup: Ergebnis von pruefeBackup(...).backup
 * Ergebnis: { ok, daten?, fehler? }
 * optionen (nur für Tests): { aktuelleVersion, migrationen }
 */
export function migriereBackup(backup, optionen = {}) {
  const aktuelle = optionen.aktuelleVersion ?? AKTUELLE_VERSION;
  if (backup.version === aktuelle) return { ok: true, daten: backup.daten };

  const zwischen = new Arbeitsspeicher();
  for (const [bereich, schluessel] of Object.entries(BEREICHE)) {
    zwischen.setItem(schluessel, JSON.stringify(backup.daten[bereich] ?? standardwert(bereich)));
  }
  zwischen.setItem(VERSION_SCHLUESSEL, String(backup.version));
  const start = starte(zwischen, {}, optionen);
  if (!start.ok) {
    return { ok: false, fehler: 'Das Backup stammt von einer älteren Version und konnte nicht umgewandelt werden. Es wurde nichts verändert.' };
  }
  const daten = {};
  for (const bereich of Object.keys(BEREICHE)) daten[bereich] = lade(zwischen, bereich).wert;
  return { ok: true, daten };
}

/**
 * Ersetzt ALLE Bereiche durch die Daten aus einem Backup.
 * 1. Merkt sich den alten Stand und legt ihn als Sicherheitskopie ab (VOR_IMPORT_SCHLUESSEL).
 * 2. Schreibt alle Bereiche.
 * 3. Klappt etwas nicht (z. B. Speicher voll), wird der alte Stand komplett zurückgeschrieben –
 *    es bleibt nie eine Mischung aus alt und neu.
 * Sicherheitskopien beschädigter Daten (tracker.defekt.*) werden nie angefasst.
 * Ergebnis: { ok, kopie (true = Sicherheitskopie angelegt), fehler? }
 */
export function ersetzeAlles(speicher, daten, zeitpunkt = new Date(), optionen = {}) {
  const aktuelle = optionen.aktuelleVersion ?? AKTUELLE_VERSION;
  const schluessel = [...Object.values(BEREICHE), VERSION_SCHLUESSEL];

  // Neue Inhalte vorbereiten, bevor irgendetwas geschrieben wird
  const neu = {};
  for (const [bereich, k] of Object.entries(BEREICHE)) {
    neu[k] = JSON.stringify(daten[bereich] ?? standardwert(bereich));
  }
  neu[VERSION_SCHLUESSEL] = String(aktuelle);

  // 1. Alten Stand merken
  let alt;
  let alteKopie;
  try {
    alt = Object.fromEntries(schluessel.map((k) => [k, speicher.getItem(k)]));
    alteKopie = speicher.getItem(VOR_IMPORT_SCHLUESSEL);
  } catch (err) {
    return { ok: false, kopie: false, fehler: `${fehlerText(err)} Es wurde nichts verändert.` };
  }

  // Sicherheitskopie. Passt sie nicht mehr in den Speicher, geht es trotzdem weiter:
  // der alte Stand liegt ja noch im Arbeitsspeicher und wird bei Fehlern zurückgeschrieben.
  let kopie = false;
  try {
    speicher.setItem(VOR_IMPORT_SCHLUESSEL, JSON.stringify({ gesichert: zeitpunkt.toISOString(), eintraege: alt }));
    kopie = true;
  } catch { /* siehe oben */ }

  // 2. Alles schreiben
  try {
    for (const k of schluessel) speicher.setItem(k, neu[k]);
    return { ok: true, kopie };
  } catch (err) {
    // 3. Zurückrollen: erst alles Neue entfernen (schafft Platz), dann alten Stand zurückschreiben.
    //    So braucht das Zurückschreiben nie mehr Platz als die Daten vorher.
    try {
      speicher.removeItem(VOR_IMPORT_SCHLUESSEL);
      for (const k of schluessel) speicher.removeItem(k);
      for (const k of schluessel) {
        if (alt[k] !== null) speicher.setItem(k, alt[k]);
      }
    } catch {
      return {
        ok: false, kopie: false,
        fehler: 'Das Backup konnte nicht eingespielt werden, und der alte Stand ließ sich nicht vollständig zurückschreiben. Bitte lade die Seite nicht neu und versuche, ein Backup zu exportieren.',
      };
    }
    try {
      if (alteKopie !== null) speicher.setItem(VOR_IMPORT_SCHLUESSEL, alteKopie);
    } catch { /* die ältere Kopie ist nicht wichtig */ }
    const grund = istSpeicherVoll(err) ? 'Der Speicher auf diesem Gerät ist zu voll.' : fehlerText(err);
    return { ok: false, kopie: false, fehler: `Das Backup konnte nicht eingespielt werden. ${grund} Deine bisherigen Daten sind unverändert.` };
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
