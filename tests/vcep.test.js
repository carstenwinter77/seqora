// Genspezifische Profile (ClinGen VCEP): Import aus dem CSpec-Format und Anwendung in der Bewertung.
// Das CSpec-Dokument hier ist synthetisch (Aufbau wie im Register, Werte erfunden).
const test = require('node:test');
const assert = require('node:assert/strict');
const E = require('../engine.js');
const I = require('../tools/cspec-import.js');

const NA = 'Not Applicable for this VCEP', JA = 'Applicable with VCEP specification';
const st = (m) => ['Stand Alone', 'Very Strong', 'Strong', 'Moderate', 'Supporting'].map(l => ({ label: l, applicability: m[l] ? JA : NA, description: m[l] || '' }));
const DOC = {
  '@id': 'https://cspec.genome.network/cspec/api/SequenceVariantInterpretation/id/GN999',
  label: 'Testpanel ACMG Specifications for TESTG', version: '1.2', cspecStatus: 'Released', lastUpdated: '2026-01-01T00:00:00Z',
  affiliation: { label: 'Test VCEP' },
  ruleSets: [{
    genes: [{ label: 'TESTG', diseases: [{ label: 'Testkrankheit' }] }],
    criteriaCodes: [
      { label: 'BA1', evidenceStrengths: st({ 'Stand Alone': 'MAF cutoff of 0.2%.' }) },
      { label: 'BS1', evidenceStrengths: st({ Strong: 'MAF cutoff of 0.1%.' }) },
      { label: 'PM2', evidenceStrengths: st({ Supporting: '≤ One out of 100,000 alleles in gnomAD' }) },
      { label: 'PP3', evidenceStrengths: st({ Supporting: 'REVEL ≥ 0.7' }) },
      { label: 'BP7', evidenceStrengths: st({}) },
      { label: 'PS3', evidenceStrengths: st({ Strong: 'x', Moderate: 'y', Supporting: 'z' }) }
    ]
  }]
};

function fallMit({ gen = 'TESTG', csq = 'missense_variant', gn = null, werte = {} } = {}) {
  const id = '1-1000-A-C', f = E.neuerFall(id, 1);
  f.status = 'bestaetigt';
  f.identitaet = { assembly: 'GRCh38', allele: E.parseAlleleId(id), alleleId: id, transcript: 'NM_TEST.1', gene: gen, hgvsc: 'c.1A>G', hgvsp: '', csq };
  f.kontext.inh = 'AD';
  f.werte.csq = { v: csq, src: 'vep' };
  if (gn) { f.src.gnomad = gn; for (const k of ['af', 'faf']) if (gn[k] != null) f.werte[k] = { v: gn[k], src: 'gnomad' }; }
  Object.assign(f.werte, werte);
  f.vcep = I.profilAus(DOC);
  return f;
}
const gnOk = (af) => ({ status: 'ok', af, faf: af, fafAN: 50000, fafPop: 'nfe', grpmax: { id: 'nfe', ac: 1, an: 50000, af }, hom: 0, filter: { flags: [], exome: [], genome: [] } });

test('Grenzwerte aus VCEP-Text lesen', () => {
  assert.equal(I.liesGrenzwert('MAF cutoff of 0.2%.'), 0.002);
  assert.equal(I.liesGrenzwert('≤ One out of 100,000 alleles'), 0.00001);
  assert.equal(I.liesGrenzwert('≥0.1% (0.001) in gnomAD'), 0.001);
  assert.equal(I.liesGrenzwert('Absent from gnomAD'), 0);
  assert.equal(I.liesGrenzwert('0.0002 for AD, 0.003 for AR'), null, 'mehrdeutig bleibt leer');
  assert.equal(I.liesGrenzwert('FAF > 1E-4'), 0.0001);
});
test('CSpec-Dokument wird zum Profil', () => {
  const p = I.profilAus(DOC);
  assert.equal(p.id, 'GN999');
  assert.deepEqual(p.gene, ['TESTG']);
  assert.equal(p.grenzen.ba1.v, 0.002);
  assert.equal(p.grenzen.bs1.v, 0.001);
  assert.equal(p.grenzen.pm2.v, 0.00001);
  assert.deepEqual(Object.keys(p.kriterien.PP3), ['P']);
  assert.deepEqual(p.kriterien.BP7, {});
  assert.deepEqual(I.kennungen({ data: [{ '@id': DOC['@id'] }, { x: { '@id': '.../SequenceVariantInterpretation/id/GN001' } }] }), ['GN001', 'GN999']);
  assert.deepEqual(I.index([p]).TESTG[0].id, 'GN999');
});
test('Profilwahl: freigegeben vor Entwurf, höhere Version zuerst', () => {
  const idx = { gene: { G: [{ id: 'A', version: '1.0', status: 'Pilot Rules Submitted' }, { id: 'B', version: '1.10', status: 'Released' }, { id: 'C', version: '1.2', status: 'Released' }] } };
  assert.deepEqual(E.vcepKandidaten(idx, 'G').map(x => x.id), ['B', 'C', 'A']);
  assert.deepEqual(E.vcepKandidaten(idx, 'X'), []);
});
test('VCEP-Grenzwerte ersetzen die allgemeinen, manuelle gehen vor', () => {
  const f = fallMit({ gn: gnOk(0.003) });
  const g = E.grenzwerte(f);
  assert.equal(g.ba1.v, 0.002); assert.equal(g.ba1.src, 'vcep');
  assert.equal(g.pm2.v, 0.00001);
  assert.match(E.regeln(f).vorschlaege.BA1.why, /Grenzwert laut Test VCEP GN999/);
  f.grenzen.ba1 = { v: 0.05, src: 'manuell' };
  assert.equal(E.grenzwerte(f).ba1.v, 0.05);
  assert.equal(E.regeln(f).vorschlaege.BA1, undefined);
});
test('BS1 aus dem VCEP ohne eigene Angabe der Erkrankung', () => {
  const f = fallMit({ gn: gnOk(0.0015) });
  const v = E.regeln(f).vorschlaege;
  assert.equal(v.BS1.lvl, 'S');
  assert.match(v.BS1.why, /laut Test VCEP/);
});
test('PM2 mit VCEP-Grenze: 0,0015 % liegt über 0,001 %', () => {
  const f = fallMit({ gn: gnOk(0.000015) });
  assert.equal(E.regeln(f).vorschlaege.PM2, undefined);
  f.kontext.vcepAus = true;
  assert.equal(E.regeln(f).vorschlaege.PM2.lvl, 'P', 'ohne Profil gilt 0,002 %');
  assert.match(E.bewerten(f).hinweise.join(' '), /bewusst nicht angewendet/);
});
test('Stärken: Vorschlag wird auf das VCEP begrenzt, nicht anwendbare entfallen', () => {
  const f = fallMit({ werte: { revel: { v: 0.95, src: 'vep' } } });
  const r = E.regeln(f);
  assert.equal(r.vorschlaege.PP3.lvl, 'P');
  assert.match(r.vorschlaege.PP3.why, /auf unterstützend begrenzt/);
  const g = fallMit({ csq: 'synonymous_variant', werte: { sai: { v: 0.01, src: 'vep' } } });
  const rg = E.regeln(g);
  assert.equal(rg.vorschlaege.BP7, undefined);
  assert.ok(rg.beobachtungen.some(o => o.id === 'BP7' && /nicht anwendbar/.test(o.text)));
  assert.deepEqual(E.staerken('PS3', f), ['P', 'M', 'S']);
  assert.deepEqual(E.staerken('PS3'), ['P', 'M', 'S', 'VS']);
});
test('Entscheidung außerhalb des VCEP braucht Begründung, innerhalb nicht', () => {
  const f = fallMit();
  f.entscheidungen.PP3 = { lvl: 'S', why: '' };
  assert.match(E.bewerten(f).sperren.join(' '), /PP3 stark ist laut Test VCEP GN999 v1.2 nicht vorgesehen/);
  f.entscheidungen.PP3 = { lvl: 'S', why: 'eigene Kalibrierung, PMID 1' };
  assert.doesNotMatch(E.bewerten(f).sperren.join(' '), /PP3/);
  const g = fallMit(); g.entscheidungen.PS3 = { lvl: 'S', why: '' };
  assert.doesNotMatch(E.bewerten(g).sperren.join(' '), /PS3/);
});
test('Profil gilt nur für das passende Gen; Bericht nennt das Profil', () => {
  const f = fallMit({ gen: 'ANDERES' });
  assert.equal(E.profil(f), null);
  const g = fallMit({ gn: gnOk(0.003) });
  const t = E.bericht(g, E.bewerten(g), { zeit: 'x' });
  assert.match(t, /genspezifisch Testpanel ACMG Specifications for TESTG \(Version 1.2, Released/);
  assert.match(t, /BA1 0.002 \(VCEP\)/);
  assert.match(t, /cspec.clinicalgenome.org\/cspec\/ui\/svi\/doc\/GN999/);
});
