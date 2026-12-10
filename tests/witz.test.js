// Tests für den Laborwitz des Tages (witze.js, witz.js). Start: node --test tests/*.test.js
const test = require('node:test');
const assert = require('node:assert/strict');
const WITZE = require('../witze.js');
const { schluessel, waehle } = require('../witz.js');

test('Witzsammlung: mindestens 365 Einträge, keine Doppelten, gültiges Format', () => {
  assert.ok(WITZE.length >= 365, `nur ${WITZE.length} Witze`);
  for (const w of WITZE) assert.ok(typeof w === 'string' ? w.trim().length > 10 : Array.isArray(w) && w.length === 2 && w.every(x => typeof x === 'string' && x.trim()));
  assert.equal(new Set(WITZE.map(schluessel)).size, WITZE.length, 'doppelter Witz oder Schlüssel');
});

test('Witzsammlung: kein Patienten- oder Krankheitsbezug', () => {
  const verboten = /patient|krebs|tumor|krank|erkrank|betroffen|syndrom|diagnos|tod\b|sterben|behindert/i;
  const treffer = WITZE.map(w => [].concat(w).join(' ')).filter(t => verboten.test(t));
  assert.deepEqual(treffer, []);
});

test('Auswahl: keine Wiederholung, bis alle gezeigt wurden; dann neue Runde ohne den aktuellen', () => {
  const liste = ['eins eins eins', 'zwei zwei zwei', ['drei?', 'drei!'], 'vier vier vier'];
  let gesehen = [], id = null; const reihe = [];
  for (let k = 0; k < liste.length; k++) { const r = waehle(liste, gesehen, id); gesehen = r.gesehen; id = r.id; reihe.push(r.index); }
  assert.deepEqual([...reihe].sort(), [0, 1, 2, 3]);
  const r = waehle(liste, gesehen, id);
  assert.notEqual(r.id, id); assert.deepEqual(r.gesehen, [r.id]);
});

test('Auswahl: gesehene Witze bleiben erkannt, wenn die Liste wächst', () => {
  const alt = ['a a a a a', 'b b b b b'];
  const gesehen = alt.map(schluessel);
  const r = waehle(['neu neu neu', ...alt], gesehen, gesehen[1]);
  assert.equal(r.index, 0);
});
