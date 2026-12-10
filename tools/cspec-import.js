#!/usr/bin/env node
/* Seqora – Import der ClinGen-Kriterienspezifikationen (CSpec-Register)
   Holt alle Spezifikationen der Variant Curation Expert Panels (VCEP) über die öffentliche
   CSpec-Schnittstelle und schreibt sie als kleine JSON-Dateien nach vcep/:
     vcep/index.json      Gen → Profile (Kennung, VCEP, Version, Status)
     vcep/GNxxx.json      ein Profil: anwendbare Stärken je Kriterium mit VCEP-Text, gelesene Grenzwerte
   Start: node tools/cspec-import.js            (braucht Node 20, Netz)
          node tools/cspec-import.js --nur GN007  (nur ein Profil, zum Prüfen)
   Läuft auch automatisch per GitHub Action (.github/workflows/vcep.yml).
   Grenzwerte werden aus dem Text gelesen; ist der Text nicht eindeutig, bleibt der Wert leer
   und die App zeigt nur den Originaltext. */
'use strict';
const fs = require('node:fs');
const path = require('node:path');

const API = 'https://cspec.genome.network/cspec/api';
const UI = 'https://cspec.clinicalgenome.org/cspec/ui/svi/doc/';
const ZIEL = path.join(__dirname, '..', 'vcep');
const ST = { 'Stand Alone': 'SA', 'Very Strong': 'VS', 'Strong': 'S', 'Moderate': 'M', 'Supporting': 'P' };

// ---------- reine Hilfsfunktionen (getestet in tests/vcep.test.js) ----------
const ZAHLWORT = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10 };
const zahl = s => +String(s).replace(/,/g, '');
// Liest Allelfrequenz-Grenzwerte aus einem Regeltext. Ergebnis: Zahl (0..1), 0 für „fehlt“, oder null (nicht eindeutig).
function liesGrenzwert(text) {
  const t = String(text || '').replace(/ | /g, ' ');
  const werte = [];
  let m;
  const prozent = /(\d+(?:\.\d+)?)\s*%/g;
  while ((m = prozent.exec(t))) werte.push(+m[1] / 100);
  const anteil = /\b(\d+|one|two|three|four|five|six|seven|eight|nine|ten)\s*(?:out of|in|\/)\s*(\d{1,3}(?:,\d{3})+|\d{2,})\b/gi;
  while ((m = anteil.exec(t))) { const a = ZAHLWORT[m[1].toLowerCase()] ?? +m[1], b = zahl(m[2]); if (b > a && b >= 100) werte.push(a / b); }
  const exp = /\b(\d+(?:\.\d+)?)\s*[eE]\s*-\s*(\d+)\b/g;
  while ((m = exp.exec(t))) werte.push(+m[1] * Math.pow(10, -+m[2]));
  const dez = /(?<![\d.,])0\.\d+(?![\d]*\s*%)/g;
  while ((m = dez.exec(t))) werte.push(+m[0]);
  const eindeutig = [...new Set(werte.filter(v => v > 0 && v < 1).map(v => +v.toPrecision(6)))];
  if (eindeutig.length === 1) return eindeutig[0];
  if (!eindeutig.length && !werte.length && /\babsent\b/i.test(t)) return 0;
  return null;
}
// Wandelt ein CSpec-Dokument in ein Seqora-Profil um.
function profilAus(doc) {
  const d = doc && doc.data && !doc.ruleSets ? doc.data : doc;
  const id = String(d['@id'] || '').split('/').pop();
  const status = d.cspecStatus || d.currentStatus || '';
  const rs = (d.ruleSets || [])[0] || {};
  const kriterien = {};
  for (const c of rs.criteriaCodes || []) {
    const code = String(c.label || '').trim().toUpperCase();
    if (!/^[PB][A-Z]{1,2}\d{1,2}$/.test(code)) continue;
    const s = {};
    for (const e of c.evidenceStrengths || []) {
      const lvl = ST[String(e.label || '').trim()];
      if (!lvl) continue;
      const anw = !/not applicable/i.test(String(e.applicability || ''));
      if (anw) s[lvl] = String(e.description || '').trim();
    }
    kriterien[code] = s;
  }
  const g = (code, bevorzugt) => {
    const s = kriterien[code]; if (!s) return null;
    const lvl = bevorzugt.find(l => l in s); if (!lvl) return null;
    return { v: liesGrenzwert(s[lvl]), lvl, text: s[lvl] };
  };
  return {
    id,
    titel: String(d.label || '').trim(),
    vcep: String((d.affiliation && d.affiliation.label) || '').trim(),
    version: String(d.version || ''),
    status: typeof status === 'object' ? String(status.label || status.name || '') : String(status),
    stand: String(d.lastUpdated || ''),
    url: UI + id,
    gene: (rs.genes || []).map(x => String(x.label || '').trim()).filter(Boolean),
    erkrankungen: (rs.genes || []).flatMap(x => (x.diseases || []).map(y => String(y.label || '').trim())).filter(Boolean),
    kriterien,
    grenzen: { ba1: g('BA1', ['SA']), bs1: g('BS1', ['S', 'M', 'P']), pm2: g('PM2', ['P', 'M']) }
  };
}
// Alle Dokument-Kennungen aus der Übersichtsantwort sammeln (Format unabhängig von der Verschachtelung)
function kennungen(liste) {
  const out = new Set();
  (function walk(x) {
    if (Array.isArray(x)) return x.forEach(walk);
    if (x && typeof x === 'object') {
      const i = x['@id'];
      if (typeof i === 'string' && /\/SequenceVariantInterpretation\/id\/[A-Z]+\d+$/.test(i)) out.add(i.split('/').pop());
      Object.values(x).forEach(walk);
    }
  })(liste);
  return [...out].sort();
}
function index(profile) {
  const gene = {};
  for (const p of profile) for (const g of p.gene) (gene[g] = gene[g] || []).push({ id: p.id, vcep: p.vcep, version: p.version, status: p.status });
  for (const l of Object.values(gene)) l.sort((a, b) => a.id < b.id ? -1 : 1);
  return gene;
}

// ---------- Abruf ----------
async function holen(url) {
  for (let i = 0; i < 4; i++) {
    try {
      const r = await fetch(url, { headers: { accept: 'application/json' } });
      if (r.ok) return await r.json();
      if (r.status < 500) throw new Error(`${url}: HTTP ${r.status}`);
    } catch (e) { if (i === 3) throw e; }
    await new Promise(r => setTimeout(r, 1500 * (i + 1)));
  }
}
async function main() {
  const nur = process.argv.includes('--nur') ? process.argv[process.argv.indexOf('--nur') + 1] : null;
  const ids = nur ? [nur] : kennungen(await holen(`${API}/svis`));
  if (!ids.length) throw new Error('Keine Spezifikationen gefunden – Format der Schnittstelle geändert?');
  fs.mkdirSync(ZIEL, { recursive: true });
  const profile = [];
  for (const id of ids) {
    const p = profilAus(await holen(`${API}/SequenceVariantInterpretation/id/${id}`));
    if (!p.id || !p.gene.length || !Object.keys(p.kriterien).length) { console.warn(`übersprungen: ${id} (keine Gene oder Kriterien)`); continue; }
    fs.writeFileSync(path.join(ZIEL, `${p.id}.json`), JSON.stringify(p, null, 1) + '\n');
    profile.push(p);
    console.log(`${p.id} ${p.gene.join(',')} ${p.vcep} v${p.version} ${p.status}`);
  }
  if (nur) return;
  for (const f of fs.readdirSync(ZIEL)) if (/^[A-Z]+\d+\.json$/.test(f) && !profile.some(p => p.id + '.json' === f)) fs.unlinkSync(path.join(ZIEL, f));
  const out = { quelle: 'ClinGen Criteria Specification Registry (CSpec)', url: 'https://cspec.clinicalgenome.org/', abgerufen: new Date().toISOString().slice(0, 10), gene: index(profile) };
  fs.writeFileSync(path.join(ZIEL, 'index.json'), JSON.stringify(out, null, 1) + '\n');
  console.log(`${profile.length} Profile, ${Object.keys(out.gene).length} Gene`);
}

if (require.main === module) main().catch(e => { console.error(e.message || e); process.exit(1); });
module.exports = { liesGrenzwert, profilAus, kennungen, index };
