// Automatische Tests für Schritt 11 (App aufs Handy / offline) – ausführen mit: node --test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';

const PROJEKT = fileURLToPath(new URL('..', import.meta.url));
const lies = (datei) => readFileSync(join(PROJEKT, datei));

// Breite und Höhe aus dem Kopf einer PNG-Datei
function pngGroesse(datei) {
  const daten = lies(datei);
  assert.equal(daten.subarray(1, 4).toString('ascii'), 'PNG', `${datei} ist kein PNG`);
  return `${daten.readUInt32BE(16)}x${daten.readUInt32BE(20)}`;
}

// Die Dateiliste aus sw.js herauslesen
function swDateien() {
  const text = lies('sw.js').toString('utf8');
  const block = text.match(/const DATEIEN = \[([\s\S]*?)\];/);
  assert.ok(block, 'Dateiliste in sw.js nicht gefunden');
  return [...block[1].matchAll(/'([^']+)'/g)].map((m) => m[1]);
}

test('manifest.json ist gültig und vollständig', () => {
  const m = JSON.parse(lies('manifest.json').toString('utf8'));
  assert.equal(m.name, 'Tracker');
  assert.equal(m.short_name, 'Tracker');
  assert.equal(m.start_url, './');
  assert.equal(m.scope, './');
  assert.equal(m.display, 'standalone');
  assert.match(m.background_color, /^#[0-9a-f]{6}$/i);
  assert.match(m.theme_color, /^#[0-9a-f]{6}$/i);
  // Android braucht 192er und 512er Icon, dazu eins zum Zuschneiden
  const groessen = m.icons.map((i) => i.sizes);
  assert.ok(groessen.includes('192x192'));
  assert.ok(groessen.includes('512x512'));
  assert.ok(m.icons.some((i) => i.purpose === 'maskable'));
});

test('jedes Icon im Manifest existiert und hat die angegebene Größe', () => {
  const m = JSON.parse(lies('manifest.json').toString('utf8'));
  for (const icon of m.icons) {
    assert.ok(existsSync(join(PROJEKT, icon.src)), `${icon.src} fehlt`);
    assert.equal(pngGroesse(icon.src), icon.sizes, icon.src);
  }
  assert.equal(pngGroesse('icons/apple-touch-icon.png'), '180x180');
});

test('index.html bindet Manifest und Icons ein', () => {
  const html = lies('index.html').toString('utf8');
  assert.match(html, /<link rel="manifest" href="manifest.json">/);
  for (const [, pfad] of html.matchAll(/<link rel="(?:icon|apple-touch-icon)"[^>]*href="([^"]+)"/g)) {
    assert.ok(existsSync(join(PROJEKT, pfad)), `${pfad} fehlt`);
  }
});

test('app.js meldet den Offline-Helfer an', () => {
  assert.match(lies('js/app.js').toString('utf8'), /serviceWorker\.register\('sw\.js'\)/);
});

test('jede Datei in der Offline-Liste von sw.js existiert', () => {
  for (const datei of swDateien()) {
    if (datei === './') continue; // = index.html
    assert.ok(existsSync(join(PROJEKT, datei)), `${datei} steht in sw.js, existiert aber nicht`);
  }
});

test('alle App-Dateien stehen in der Offline-Liste von sw.js', () => {
  const liste = swDateien();
  const noetig = [
    './', 'index.html', 'style.css', 'manifest.json',
    ...readdirSync(join(PROJEKT, 'js')).filter((d) => d.endsWith('.js')).map((d) => `js/${d}`),
    ...readdirSync(join(PROJEKT, 'icons')).filter((d) => d.endsWith('.png')).map((d) => `icons/${d}`),
  ];
  for (const datei of noetig) {
    assert.ok(liste.includes(datei), `${datei} fehlt in der Liste in sw.js – wäre offline nicht da`);
  }
});
