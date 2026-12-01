// Erzeugt die App-Icons im Ordner icons/ – nur mit Node, ohne Zusatzpakete.
// Aufruf (im Projektordner):  node werkzeuge/icons-erzeugen.mjs
// Motiv: grüne Fläche, weißer Teller, darauf ein grünes Blatt (vegan).
import { writeFileSync, mkdirSync } from 'node:fs';
import { deflateSync, crc32 } from 'node:zlib';

// ===== Farben (hier ändern, dann Skript neu laufen lassen) =====
const GRUEN = [0x2f, 0x7a, 0x4f];   // Hintergrund = Akzentfarbe der App
const WEISS = [0xff, 0xff, 0xff];   // Tellerrand und Blatt-Ader
const TELLER = [0xf1, 0xf5, 0xf2];  // Innenfläche des Tellers (fast weiß)
const BLATT = [0x2f, 0x7a, 0x4f];   // Blatt auf dem Teller

// ===== Die Icons, die erzeugt werden =====
// teller = Größe des Tellers im Verhältnis zur Bildbreite (Radius)
// ecken  = abgerundete Ecken (0 = eckig, das Handy rundet dann selbst)
const ICONS = [
  { datei: 'icons/icon-192.png', groesse: 192, teller: 0.36, ecken: 0.18 },
  { datei: 'icons/icon-512.png', groesse: 512, teller: 0.36, ecken: 0.18 },
  // „maskable“: Android schneidet daraus Kreis/Quadrat zu – deshalb volle Fläche
  // und der Teller bleibt innerhalb der sicheren Mitte (40 % Radius).
  { datei: 'icons/icon-maskable-512.png', groesse: 512, teller: 0.30, ecken: 0 },
  { datei: 'icons/apple-touch-icon.png', groesse: 180, teller: 0.34, ecken: 0 },
];

const FEIN = 4; // Kantenglättung: jedes Pixel wird 4×4-mal abgetastet

// Liefert für einen Punkt (x, y von 0 bis 1) die Farbe oder null (= durchsichtig).
function farbeAn(x, y, teller, ecken) {
  // Abgerundete Ecken
  if (ecken > 0) {
    const ex = Math.max(ecken - x, 0, x - (1 - ecken));
    const ey = Math.max(ecken - y, 0, y - (1 - ecken));
    if (ex * ex + ey * ey > ecken * ecken) return null;
  }
  const dx = x - 0.5;
  const dy = y - 0.5;
  const abstand = Math.hypot(dx, dy);
  if (abstand > teller) return GRUEN;
  if (abstand > teller * 0.80) return WEISS;

  // Blatt: zwei sich überschneidende Kreise, schräg (45°) gestellt
  const a = (dx - dy) / Math.SQRT2; // entlang des Blatts
  const b = (dx + dy) / Math.SQRT2; // quer zum Blatt
  const laenge = teller * 0.60;     // halbe Blattlänge
  const breite = teller * 0.27;     // halbe Blattbreite
  const r = (laenge * laenge + breite * breite) / (2 * breite);
  const imBlatt = Math.hypot(a, b - (breite - r)) < r && Math.hypot(a, b + (breite - r)) < r;
  if (imBlatt) {
    const ader = Math.abs(b) < teller * 0.025 && Math.abs(a) < laenge * 0.7;
    return ader ? TELLER : BLATT;
  }
  return TELLER;
}

function zeichne({ groesse, teller, ecken }) {
  const pixel = Buffer.alloc(groesse * groesse * 4);
  for (let py = 0; py < groesse; py++) {
    for (let px = 0; px < groesse; px++) {
      let r = 0, g = 0, b = 0, deckung = 0;
      for (let sy = 0; sy < FEIN; sy++) {
        for (let sx = 0; sx < FEIN; sx++) {
          const f = farbeAn((px + (sx + 0.5) / FEIN) / groesse, (py + (sy + 0.5) / FEIN) / groesse, teller, ecken);
          if (!f) continue;
          r += f[0]; g += f[1]; b += f[2]; deckung++;
        }
      }
      const i = (py * groesse + px) * 4;
      if (deckung > 0) {
        pixel[i] = Math.round(r / deckung);
        pixel[i + 1] = Math.round(g / deckung);
        pixel[i + 2] = Math.round(b / deckung);
      }
      pixel[i + 3] = Math.round((deckung / (FEIN * FEIN)) * 255);
    }
  }
  return pixel;
}

// Baut aus den Pixeln eine PNG-Datei
function png(groesse, pixel) {
  const zeilen = Buffer.alloc(groesse * (groesse * 4 + 1));
  for (let y = 0; y < groesse; y++) {
    zeilen[y * (groesse * 4 + 1)] = 0; // kein Filter
    pixel.copy(zeilen, y * (groesse * 4 + 1) + 1, y * groesse * 4, (y + 1) * groesse * 4);
  }
  const block = (typ, daten) => {
    const laenge = Buffer.alloc(4);
    laenge.writeUInt32BE(daten.length);
    const typUndDaten = Buffer.concat([Buffer.from(typ, 'ascii'), daten]);
    const pruefsumme = Buffer.alloc(4);
    pruefsumme.writeUInt32BE(crc32(typUndDaten));
    return Buffer.concat([laenge, typUndDaten, pruefsumme]);
  };
  const kopf = Buffer.alloc(13);
  kopf.writeUInt32BE(groesse, 0);
  kopf.writeUInt32BE(groesse, 4);
  kopf[8] = 8; // 8 Bit je Farbe
  kopf[9] = 6; // RGBA
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    block('IHDR', kopf),
    block('IDAT', deflateSync(zeilen, { level: 9 })),
    block('IEND', Buffer.alloc(0)),
  ]);
}

mkdirSync('icons', { recursive: true });
for (const icon of ICONS) {
  writeFileSync(icon.datei, png(icon.groesse, zeichne(icon)));
  console.log(`erstellt: ${icon.datei} (${icon.groesse} × ${icon.groesse})`);
}
