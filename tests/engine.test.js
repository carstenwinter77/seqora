// Einheitstests der Fachlogik. Start: node --test tests/
// Nur öffentliche oder synthetische Testdaten.
const test = require('node:test');
const assert = require('node:assert/strict');
const E = require('../engine.js');
const VEP = require('./fixtures/vep-brca1-c181.json');

// Hilfen: bestätigter Fall mit gnomAD-Werten
function fallMit({ id = '17-43106487-A-C', csq = 'missense_variant', inh = 'AD', gn = null, werte = {}, csqSrc = 'vep' } = {}) {
  const f = E.neuerFall(id, 1);
  const a = E.parseAlleleId(id);
  f.status = 'bestaetigt';
  f.identitaet = { assembly: 'GRCh38', allele: a, alleleId: id, transcript: 'NM_TEST.1', gene: 'TEST', hgvsc: 'c.1A>G', hgvsp: '', csq };
  f.kontext.inh = inh;
  f.werte.csq = { v: csq, src: csqSrc };
  if (gn) { f.src.gnomad = gn; for (const k of ['af', 'faf', 'hom']) if (gn[k] != null) f.werte[k] = { v: gn[k], src: 'gnomad' }; }
  for (const [k, v] of Object.entries(werte)) f.werte[k] = v;
  return f;
}
const gnOk = (o = {}) => ({ status: 'ok', af: 0.07, faf: 0.07, fafAN: 50000, fafPop: 'nfe', grpmax: { id: 'nfe', ac: 3500, an: 50000, af: 0.07 }, hom: 0, ...o });

// ---------- P0-01 / P0-10: Fall und Grenzwerte ----------
test('P0-01/P0-10: neuer Fall startet ohne Werte, Antworten und mit Standard-Grenzwerten', () => {
  const f = E.neuerFall('A', 1);
  assert.deepEqual(f.werte, {});
  assert.deepEqual(f.entscheidungen, {});
  assert.equal(f.grenzen.ba1.v, 0.05);
  assert.equal(f.grenzen.bs1.v, null);
  assert.equal(f.kontext.inh, '');
  assert.equal(E.bewerten(f).status, 'ausstehend');
});
test('P0-01: unbestätigter Fall bekommt keine Klasse, Bericht ist als Entwurf markiert', () => {
  const f = E.neuerFall('kein-gueltiger-wert', 1);
  f.kontext.inh = 'AD';
  f.entscheidungen.PS3 = { lvl: 'S', why: '' }; f.entscheidungen.PM1 = { lvl: 'M', why: '' };
  const b = E.bewerten(f);
  assert.equal(b.status, 'ausstehend');
  assert.equal(b.klasse, null);
  assert.match(b.sperren.join(' '), /nicht .*bestätigt/);
  assert.match(E.bericht(f, b), /ENTWURF – KEINE EINSTUFUNG/);
});
test('P0-10: Bewertung nutzt den Grenzwert des Falls; neuer Fall setzt ihn zurück', () => {
  const f = fallMit({ gn: gnOk({ af: 0.0001, faf: 0.0001 }) });
  f.grenzen.ba1 = { v: 0.00005, src: 'manuell' };
  assert.ok(E.regeln(f).vorschlaege.BA1, 'manueller Grenzwert greift im Fall');
  assert.match(E.bewerten(f).hinweise.join(' '), /BA1-Grenzwert manuell/);
  const g = E.neuerFall('BRCA1:c.181T>G', 2);
  assert.equal(g.grenzen.ba1.v, 0.05);
});

// ---------- P0-03: exakter Allelabgleich ----------
test('P0-03: gnomAD-Treffer für ein anderes Allel wird verworfen', () => {
  const res = { status: 200, json: { data: { variant: { variant_id: '17-43106487-A-G', joint: { ac: 1, an: 100000, populations: [] } } } } };
  const g = E.werteGnomadAus(res, '17-43106487-A-C');
  assert.equal(g.status, 'fehler');
  assert.match(g.hinweis, /anderes Allel/);
});
test('P0-03: ClinVar aus VEP nur für das eigene ALT-Allel', () => {
  const v = E.werteVepAus(VEP, { kind: 'region' });
  assert.equal(v.status, 'ok');
  assert.equal(v.clinvar.eintraege.length, 1);
  assert.equal(v.clinvar.eintraege[0].einstufung, 'pathogenic');
  const g = E.werteClinvarAus(VEP[0].colocated_variants, 'G');
  assert.equal(g.eintraege[0].einstufung, 'pathogenic/likely_pathogenic, likely_pathogenic');
  const a = E.werteClinvarAus(VEP[0].colocated_variants, 'A');
  assert.equal(a.status, 'nicht_gefunden');
  const ohne = E.werteClinvarAus([{ id: 'rs1', clin_sig: ['pathogenic'] }], 'C');
  assert.equal(ohne.status, 'teil', 'ohne Allelbezug nicht übernommen');
});
test('P0-03: multiallelische rsID ist mehrdeutig', () => {
  const j = JSON.parse(JSON.stringify(VEP)); j[0].vcf_string = '17-43082453-A-G,17-43082453-A-T';
  assert.equal(E.werteVepAus(j, { kind: 'id' }).status, 'mehrdeutig');
  assert.equal(E.werteVepAus([VEP[0], VEP[0]], { kind: 'id' }).status, 'mehrdeutig');
});

// ---------- P0-04 / P0-11: PVS1 und PM2 nicht aus unbestätigten Eingaben ----------
test('P0-04: Frameshift aus der Eingabe + Häufigkeit 0 ergibt weder PVS1 noch PM2 und keine Klasse', () => {
  const f = E.neuerFall('BRCA1:c.5266dup p.Gln1756ProfsTer74', 1);
  const h = E.parseHgvs(f.input);
  assert.equal(h.csqHinweis, 'frameshift_variant');
  f.werte.csq = { v: h.csqHinweis, src: 'eingabe' };
  f.werte.af = { v: 0, src: 'manuell' };
  f.kontext.inh = 'AD';
  const b = E.bewerten(f);
  assert.equal(b.vorschlaege.PVS1, undefined);
  assert.equal(b.vorschlaege.PM2, undefined);
  assert.equal(b.status, 'ausstehend');
  assert.equal(b.punkte.p, 0);
});
test('P0-04: auch bestätigte Nullvariante ergibt PVS1 nur als Hinweis (Entscheidungsbaum offen)', () => {
  const f = fallMit({ csq: 'frameshift_variant', gn: { status: 'nicht_gefunden' } });
  const r = E.regeln(f);
  assert.equal(r.vorschlaege.PVS1, undefined);
  assert.ok(r.beobachtungen.some(o => o.id === 'PVS1'));
  assert.equal(r.vorschlaege.PM2, undefined);
  assert.ok(r.beobachtungen.some(o => o.id === 'PM2'));
});
test('P0-11: freier p.-Zusatz erzeugt keine Konsequenz für die Bewertung', () => {
  for (const q of ['NM_007294.4:c.3G>A p.Met1=', 'NM_007294.4:c.3G>A p.Met1?', 'NM_007294.4:c.3G>A p.(Met1Val)']) {
    const f = E.neuerFall(q, 1); f.kontext.inh = 'AD';
    const h = E.parseHgvs(q);
    if (h.csqHinweis) f.werte.csq = { v: h.csqHinweis, src: 'eingabe' };
    const b = E.bewerten(f);
    assert.equal(b.punkte.p, 0, q);
    assert.equal(b.status, 'ausstehend', q);
  }
  assert.equal(E.parseHgvs('NM_007294.4:c.3G>A p.Met1=').csqHinweis, 'synonymous_variant');
  assert.equal(E.vepInput('NM_007294.4:c.3G>A p.Met1=').h, 'NM_007294.4:c.3G>A');
});
test('P0-11: widersprüchliche Eingabe und VEP – gewertet wird nur VEP, mit Hinweis', () => {
  const f = fallMit({ csq: 'missense_variant' });
  f.werte.csqHinweis = { v: 'start_lost', src: 'eingabe' };
  const r = E.regeln(f);
  assert.ok(r.beobachtungen.some(o => o.id === 'Art'));
  assert.equal(r.vorschlaege.PVS1, undefined);
});

// ---------- P0-05: BA1-Ausnahmen und Voraussetzungen ----------
test('P0-05: HFE p.Cys282Tyr bekommt trotz AF 0,07 kein BA1', () => {
  const f = fallMit({ id: '6-26092913-G-A', inh: 'AR', gn: gnOk() });
  const b = E.bewerten(f);
  assert.equal(b.vorschlaege.BA1, undefined);
  assert.ok(b.beobachtungen.some(o => o.id === 'BA1' && /Ausnahmeliste/.test(o.text)));
  assert.notEqual(b.klasse && b.klasse.id, 'B');
});
test('P0-05: häufige Kontrollvariante bekommt BA1; Grenze, Allelzahl, manuelle Werte', () => {
  assert.ok(E.regeln(fallMit({ id: '1-1000-A-G', gn: gnOk() })).vorschlaege.BA1);
  assert.equal(E.regeln(fallMit({ id: '1-1000-A-G', gn: gnOk({ faf: 0.05 }) })).vorschlaege.BA1, undefined, 'exakt 0,05 ist nicht > 0,05');
  assert.equal(E.regeln(fallMit({ id: '1-1000-A-G', gn: gnOk({ fafAN: 1999 }) })).vorschlaege.BA1, undefined, 'zu wenige Allele');
  const m = fallMit({ id: '1-1000-A-G', werte: { af: { v: 0.07, src: 'manuell' } } });
  assert.equal(E.regeln(m).vorschlaege.BA1, undefined, 'manuelle Häufigkeit');
  const u = fallMit({ id: '1-1000-A-G', gn: gnOk() }); u.status = 'entwurf';
  assert.equal(E.regeln(u).vorschlaege.BA1, undefined, 'unbestätigter Fall');
});
test('P0-05: Ausnahmeliste vollständig (9 Allele, GRCh38)', () => {
  assert.equal(E.BA1_AUSNAHMEN.liste.length, 9);
  for (const x of E.BA1_AUSNAHMEN.liste) assert.equal(E.pruefeAllel(E.parseAlleleId(x.id)), null, x.id);
});

// ---------- P0-06: Datenlücken sind kein Nichtvorkommen ----------
test('P0-06: nur die exakte gnomAD-Meldung „Variant not found“ gilt als fehlend', () => {
  const nf = { status: 200, json: { errors: [{ message: 'Variant not found' }], data: { variant: null } } };
  assert.equal(E.werteGnomadAus(nf, '1-1-A-G').status, 'nicht_gefunden');
  const faelle = [
    null,
    { status: 404, json: null }, { status: 429, json: { errors: [{ message: 'Too many requests' }] } },
    { status: 500, json: { errors: [{ message: 'Internal error: not found in cache' }] } },
    { status: 200, json: null }, { status: 200, json: { data: null } },
    { status: 200, json: { errors: [{ message: 'Variant not found' }, { message: 'Timeout' }], data: { variant: null } } },
    { status: 200, json: { errors: [{ message: 'Unknown dataset' }], data: { variant: null } } }
  ];
  for (const r of faelle) assert.equal(E.werteGnomadAus(r, '1-1-A-G').status, 'fehler', JSON.stringify(r));
});
test('P0-06: fehlende Gruppen oder AN=0 ergeben keine Häufigkeit 0', () => {
  const mk = pops => ({ status: 200, json: { data: { variant: { variant_id: '1-1-A-G', joint: { ac: 0, an: 0, faf95: { popmax: null }, populations: pops } } } } });
  for (const pops of [[], [{ id: 'nfe', ac: 0, an: 0 }], [{ id: 'fin', ac: 3, an: 1000 }], undefined]) {
    const g = E.werteGnomadAus(mk(pops), '1-1-A-G');
    assert.equal(g.af, null); assert.equal(g.status, 'teil');
  }
  const ohneHom = E.werteGnomadAus({ status: 200, json: { data: { variant: { variant_id: '1-1-A-G', joint: { ac: 2, an: 1000, populations: [{ id: 'nfe', ac: 2, an: 1000 }] } } } } }, '1-1-A-G');
  assert.equal(ohneHom.hom, null, 'fehlende Homozygotenzahl bleibt unbekannt');
  assert.equal(ohneHom.af, 0.002, 'volle Rechengenauigkeit');
});
test('P0-06: kein Zustand außer belegtem Fehlen erzeugt einen PM2-Hinweis als „fehlt“, keiner einen PM2-Vorschlag', () => {
  for (const st of ['fehler', 'teil', 'offen', 'nicht_gefunden']) {
    const f = fallMit({ gn: { status: st } });
    assert.equal(E.regeln(f).vorschlaege.PM2, undefined, st);
  }
});
test('P0-06: Normalisierung ohne Referenz oder an der Fenstergrenze ist nicht ok', () => {
  assert.equal(E.normalisiereMitReferenz({ chr: '7', pos: 117559591, ref: 'CTT', alt: 'C' }, undefined, 1).ok, false);
  // CFTR F508del: rechts ausgerichtet → links ausgerichtet
  const links = 'ATCATCTTT'; // Sequenz direkt links von Position 117559600 (synthetisch)
  const r = E.normalisiereMitReferenz({ chr: '7', pos: 117559600, ref: 'TTT', alt: 'T' }, links, 117559600 - links.length);
  assert.equal(r.ok, true);
  assert.deepEqual(r.allele, { chr: '7', pos: 117559596, ref: 'CTT', alt: 'C' });
  // Wiederholung länger als das Fenster
  const rep = E.normalisiereMitReferenz({ chr: '1', pos: 1000, ref: 'AA', alt: 'A' }, 'AAAAAA', 994);
  assert.equal(rep.ok, false);
});

// ---------- P0-07: Konflikte sperren ----------
test('P0-07: exklusive Paare sperren die Einstufung, abhängige nur ohne Begründung', () => {
  const f = fallMit({ gn: gnOk({ af: 0.00001, faf: 0.00001 }) });
  f.entscheidungen = { PP3: { lvl: 'P' }, BP4: { lvl: 'P' } };
  let b = E.bewerten(f);
  assert.equal(b.status, 'ausstehend'); assert.ok(b.konflikte.some(k => k.id === 'PP3+BP4'));
  f.entscheidungen = { PVS1: { lvl: 'VS' }, PP3: { lvl: 'S', why: 'REVEL 0,95 (Testwert)' } };
  b = E.bewerten(f); assert.equal(b.status, 'ausstehend');
  f.konfliktNotizen['PVS1+PP3'] = 'PP3 aus unabhängiger Spleißvorhersage für ein anderes Exon';
  b = E.bewerten(f); assert.equal(b.status, 'berechnet');
  f.entscheidungen = { PVS1: { lvl: 'VS' }, PM4: { lvl: 'M' } };
  f.konfliktNotizen['PVS1+PM4'] = 'egal';
  assert.equal(E.bewerten(f).status, 'ausstehend', 'exklusiv bleibt gesperrt');
  for (const p of [['PS2', 'PM6'], ['PS3', 'BS3'], ['PM2', 'BA1'], ['PM2', 'BS1']]) {
    f.entscheidungen = { [p[0]]: { lvl: E.C(p[0]).def === 'SA' ? 'SA' : E.C(p[0]).def }, [p[1]]: { lvl: E.C(p[1]).def } };
    f.konfliktNotizen = {};
    assert.equal(E.bewerten(f).status, 'ausstehend', p.join('+'));
  }
});
test('P0-07/P1-10: PP3+PM1-Deckel steht als Korrektur im Bericht und die Posten ergeben die Summe', () => {
  const f = fallMit({});
  f.entscheidungen = { PP3: { lvl: 'S' }, PM1: { lvl: 'M' }, PS3: { lvl: 'S' } };
  const b = E.bewerten(f);
  assert.equal(b.punkte.roh, 10); assert.equal(b.punkte.p, 8);
  assert.equal(b.punkte.posten.reduce((a, p) => a + p.pkt, 0) + b.punkte.korrekturen.reduce((a, k) => a + k.pkt, 0), b.punkte.p);
  assert.match(E.bericht(f, b), /Korrektur: PP3 \+ PM1/);
});

// ---------- P0-08: Krankheitskontext ----------
test('P0-08: BS1 nur mit eigenem Grenzwert und Erkrankung, BS2 nie automatisch', () => {
  const f = fallMit({ gn: gnOk({ af: 0.015, faf: 0.015, hom: 300 }), inh: 'AR' });
  let r = E.regeln(f);
  assert.equal(r.vorschlaege.BS1, undefined); assert.equal(r.vorschlaege.BS2, undefined);
  assert.ok(r.beobachtungen.some(o => o.id === 'BS1')); assert.ok(r.beobachtungen.some(o => o.id === 'BS2'));
  f.grenzen.bs1 = { v: 0.001, src: 'manuell' };
  assert.equal(E.regeln(f).vorschlaege.BS1, undefined, 'ohne Erkrankung kein Vorschlag');
  f.kontext.erkrankung = 'Testerkrankung';
  assert.equal(E.regeln(f).vorschlaege.BS1.lvl, 'S');
});
test('P0-08: Erbgang ist Pflichtangabe', () => {
  const f = fallMit({ inh: '' }); f.entscheidungen.PS3 = { lvl: 'S' };
  assert.match(E.bewerten(f).sperren.join(' '), /Erbgang/);
});

// ---------- P1-09 (Ergänzung): widersprüchliche Evidenz in der 2015-Ansicht ----------
test('P1-09: BS1 stark + PP3 stark + PS3 stark ergibt in Regeln 2015 VUS (widersprüchlich)', () => {
  const r = E.regeln2015({ BS1: 'S', PP3: 'S', PS3: 'S' });
  assert.equal(r.id, 'VUS'); assert.equal(r.widerspruch, true);
  assert.equal(E.punkte({ BS1: 'S', PP3: 'S', PS3: 'S' }).klasse, 'VUS');
});
test('Regeln 2015: einseitige Kombinationen nach Tabelle 5', () => {
  const T = [[{ PVS1: 'VS', PS3: 'S' }, 'P'], [{ PS1: 'S', PS3: 'S' }, 'P'], [{ PVS1: 'VS', PM1: 'M' }, 'LP'], [{ PS3: 'S', PP3: 'P', PP1: 'P' }, 'LP'],
    [{ PM1: 'M', PM2: 'M', PM5: 'M' }, 'LP'], [{ PM1: 'M', PP3: 'P', PP1: 'P', PP2: 'P', PP4: 'P' }, 'LP'], [{ PS3: 'S' }, 'VUS'],
    [{ BA1: 'SA' }, 'B'], [{ BS1: 'S', BS3: 'S' }, 'B'], [{ BS1: 'S', BP4: 'P' }, 'LB'], [{ BP4: 'P', BP7: 'P' }, 'LB'], [{ BP4: 'P' }, 'VUS']];
  for (const [e, id] of T) assert.equal(E.regeln2015(e).id, id, JSON.stringify(e));
  assert.ok(E.regeln2015({ BP4: 'M' }).hinweise.length, 'benigne moderat nicht übersetzbar');
});

// ---------- P1-01 / P1-06: Eingabe- und Wertprüfung ----------
test('P1-01: ungültige Positionen und unvollständige Eingaben', () => {
  for (const q of ['M-100-A-G', '23-100-A-G', '1-0-A-G', '1-100-A-A', '1-100-A-G (GRCh37)'])
    assert.ok(E.parseVcf(q).fehler, q);
  assert.equal(E.vepInput('c.181T>G').kind, 'fehler', 'c. ohne Gen wird nicht mit altem Gen kombiniert');
  assert.equal(E.vepInput('NM_007294:c.181T>G').kind, 'fehler', 'Transkript ohne Version');
  assert.equal(E.vepInput('freitext').kind, 'fehler');
  assert.equal(E.vepInput('BRCA1:c.181T>G').h, 'BRCA1:c.181T>G');
  assert.equal(E.vepInput('rs80357906').kind, 'id');
});
test('P1-02: abweichendes Transkript wird gemeldet', () => {
  const v = E.werteVepAus(VEP, { kind: 'hgvs', transcript: 'NM_007294.3' });
  assert.ok(v.txAbweichung); assert.equal(v.transcript, 'NM_007294.4');
  assert.equal(E.werteVepAus(VEP, { kind: 'hgvs', transcript: 'NM_007294.4' }).txAbweichung, undefined);
});
test('P1-06: SpliceAI nur mit allen vier Werten, REVEL nur 0–1', () => {
  const j = JSON.parse(JSON.stringify(VEP));
  j[0].transcript_consequences[0].spliceai = {};
  j[0].transcript_consequences[0].revel = 1.4;
  const v = E.werteVepAus(j, {});
  assert.equal(v.sai, null); assert.equal(v.revel, null);
  j[0].transcript_consequences[0].spliceai = { DS_AG: 0, DS_AL: 0, DS_DG: '', DS_DL: 0.5 };
  assert.equal(E.werteVepAus(j, {}).sai, null);
  assert.equal(E.werteVepAus(VEP, {}).sai, 0.16);
});

// ---------- P1-04 / P1-05 / P1-08 ----------
test('P1-04: gnomAD-Filter werden gemeldet und verhindern einen BA1-Vorschlag', () => {
  const res = { status: 200, json: { data: { variant: { variant_id: '1-1000-A-G', flags: ['LCR'], exome: { filters: ['AS_VQSR'] }, genome: { filters: [] },
    joint: { ac: 7000, an: 100000, homozygote_count: 10, faf95: { popmax: 0.06, popmax_population: 'nfe' }, populations: [{ id: 'nfe', ac: 7000, an: 100000 }] } } } } };
  const g = E.werteGnomadAus(res, '1-1000-A-G');
  assert.deepEqual(g.filter.exome, ['AS_VQSR']);
  assert.match(g.hinweise.join(' '), /AS_VQSR/);
  const f = fallMit({ id: '1-1000-A-G', gn: g });
  const r = E.regeln(f);
  assert.equal(r.vorschlaege.BA1, undefined);
  assert.ok(r.beobachtungen.some(o => o.id === 'BA1' && /Filter/.test(o.text)));
});
test('P1-05: FAF95 größer als die Gruppenfrequenz wird als Widerspruch gemeldet', () => {
  const f = fallMit({ werte: { af: { v: 0.001, src: 'manuell' }, faf: { v: 0.01, src: 'manuell' } } });
  assert.ok(E.regeln(f).beobachtungen.some(o => /größer als die höchste Gruppenfrequenz/.test(o.text)));
});
test('P1-08: Stärke über dem Standard nur mit Begründung', () => {
  const f = fallMit({});
  f.entscheidungen = { PM2: { lvl: 'VS' } };
  assert.match(E.bewerten(f).sperren.join(' '), /PM2 sehr stark .*Begründung/);
  f.entscheidungen.PM2.why = 'Profil XY erlaubt PM2 sehr stark';
  assert.equal(E.bewerten(f).status, 'berechnet');
  f.entscheidungen = { PS3: { lvl: 'M' } };
  assert.equal(E.bewerten(f).status, 'berechnet', 'Abschwächen braucht keine Begründung');
});

test('Bericht führt nicht gewertete Entscheidungen mit Status und Begründung auf', () => {
  const f = fallMit({ gn: gnOk({ af: 0.00001, faf: 0.00001 }) });
  f.entscheidungen = { PS3: { lvl: 'S', why: '' }, PM1: { lvl: 'off', status: 'na', why: 'keine Domäne' }, PP1: { lvl: 'off', status: 'nein', why: '' } };
  const t = E.bericht(f, E.bewerten(f));
  assert.match(t, /PM1: nicht anwendbar – Begründung: keine Domäne/);
  assert.match(t, /PP1: nicht erfüllt/);
  assert.equal(f.entscheidungen.PM1.status, 'na', 'Status bleibt erhalten');
});

// ---------- ClinVar direkt bei NCBI (Rückfall) ----------
const cvRec = (uid, acc, title, spdi, desc = 'Pathogenic', extra = {}) => ({ uid, accession: acc, accession_version: acc + '.1', title, obj_type: 'single nucleotide variant',
  variation_set: (Array.isArray(spdi) ? spdi : [spdi]).map(s => ({ canonical_spdi: s })),
  germline_classification: { description: desc, review_status: 'reviewed by expert panel', last_evaluated: '2015/08/10 00:00', trait_set: [{ trait_name: 'Hereditary breast ovarian cancer syndrome' }] }, ...extra });
const esum = recs => ({ result: { uids: recs.map(r => r.uid), ...Object.fromEntries(recs.map(r => [r.uid, r])) } });
const BRCA = { chr: '17', pos: 43106487, ref: 'A', alt: 'C' };

test('ClinVar-Suchbegriffe: eingegebener Name, ohne Transkriptversion, VEP-Name, Position', () => {
  const id = { allele: BRCA, gene: 'BRCA1', hgvsc: 'c.181T>G' };
  assert.deepEqual(E.clinvarSuchbegriffe('NM_007294.4:c.181T>G', id),
    ['NM_007294.4:c.181T>G', 'NM_007294:c.181T>G', 'BRCA1[gene] AND c.181T>G[varname]', '17[chr] AND 43106487[chrpos38]']);
  assert.deepEqual(E.clinvarSuchbegriffe('BRCA1:c.181T>G p.Cys61Gly', null), ['BRCA1[gene] AND c.181T>G[varname]']);
  assert.deepEqual(E.clinvarSuchbegriffe('Patient Müller', null), [], 'Freitext wird nie gesendet');
  const del = E.clinvarSuchbegriffe('7-117559590-ATCT-A', { allele: { chr: '7', pos: 117559590, ref: 'ATCT', alt: 'A' }, gene: 'CFTR', hgvsc: 'c.1521_1523del' });
  assert.equal(del.at(-1), '7[chr] AND 117559590:117559604[chrpos38]');
});
test('ClinVar-SPDI entspricht dem VCF-Allel (SNV und Deletion in Wiederholung)', () => {
  assert.equal(E.spdiSchluessel('NC_000017.11:43106486:A:C'), E.allelSchluessel(BRCA));
  assert.equal(E.spdiSchluessel('NC_000007.14:117559590:TCTT:T'), E.allelSchluessel({ chr: '7', pos: 117559590, ref: 'ATCT', alt: 'A' }));
  assert.equal(E.spdiSchluessel('NC_000017.11:43124027:CTCT:CT'), E.allelSchluessel({ chr: '17', pos: 43124027, ref: 'ACT', alt: 'A' }));
  assert.notEqual(E.spdiSchluessel('NC_000017.11:43106486:A:G'), E.allelSchluessel(BRCA));
  assert.equal(E.spdiSchluessel('NC_000017.10:41258503:A:C'), null, 'GRCh37 wird nicht zugeordnet');
});
test('ClinVar (NCBI): nur exakt gleiches Allel, ähnliche Namen und Haplotypen werden verworfen', () => {
  const j = esum([
    cvRec('17661', 'VCV000017661', 'NM_007294.4(BRCA1):c.181T>G (p.Cys61Gly)', 'NC_000017.11:43106486:A:C'),
    cvRec('54360', 'VCV000054360', 'NM_007294.4(BRCA1):c.181T>C (p.Cys61Arg)', 'NC_000017.11:43106486:A:G'),
    cvRec('54614', 'VCV000054614', 'NM_007294.4(BRCA1):c.259T>G (p.Leu87Val)', 'NC_000017.11:43104909:A:C', 'Conflicting classifications of pathogenicity'),
    cvRec('999', 'VCV000000999', 'Haplotyp', ['NC_000017.11:43106486:A:C', 'NC_000017.11:43104909:A:C'])
  ]);
  const e = E.werteClinvarNcbiAus(j, BRCA, 'BRCA1:c.181T>G');
  assert.equal(e.status, 'ok');
  assert.equal(e.eintraege.length, 1);
  assert.equal(e.eintraege[0].vcv, 'VCV000017661');
  assert.equal(e.andere, 3);
  assert.equal(E.clinvarText(e.eintraege[0]), 'Pathogenic (VCV 17661, reviewed by expert panel, 2015-08-10)');
  const n = E.werteClinvarNcbiAus(esum([j.result['54360']]), BRCA, '');
  assert.equal(n.status, 'nicht_gefunden');
  assert.match(n.hinweis, /keinen für genau dieses Allel/);
});
test('ClinVar (NCBI): mehrere Einträge für dasselbe Allel → mehrdeutig, alle gelistet', () => {
  const j = esum([cvRec('1', 'VCV000000001', 'a', 'NC_000017.11:43106486:A:C'), cvRec('2', 'VCV000000002', 'b', 'NC_000017.11:43106486:A:C', 'Benign')]);
  const e = E.werteClinvarNcbiAus(j, BRCA, '');
  assert.equal(e.status, 'mehrdeutig');
  assert.equal(e.eintraege.length, 2);
});
test('ClinVar (NCBI) ohne bestätigte Variante: nur Kandidaten mit exakt gleicher Bezeichnung, nichts übernommen', () => {
  const j = esum([
    cvRec('17661', 'VCV000017661', 'NM_007294.4(BRCA1):c.181T>G (p.Cys61Gly)', 'NC_000017.11:43106486:A:C'),
    cvRec('54614', 'VCV000054614', 'NM_007294.4(BRCA1):c.259T>G (p.Leu87Val)', 'NC_000017.11:43104909:A:C')
  ]);
  const e = E.werteClinvarNcbiAus(j, null, 'NM_007294.3:c.181T>G');
  assert.equal(e.status, 'teil');
  assert.deepEqual(e.eintraege, []);
  assert.deepEqual(e.kandidaten.map(x => x.vcv), ['VCV000017661']);
  assert.equal(E.werteClinvarNcbiAus(j, null, 'BRCA2:c.181T>G').status, 'nicht_gefunden');
  assert.equal(E.werteClinvarNcbiAus({ foo: 1 }, BRCA, '').status, 'fehler');
});

// ---------- Antworten der Fachperson (10.12.2026) ----------
const cov30 = { exome: { mean: 30 }, genome: { mean: 31 } };
test('PM2: fehlt in gnomAD mit Abdeckungsdaten → PM2 unterstützend als Vorschlag, Abdeckung als Hinweis', () => {
  const f = fallMit({ gn: { status: 'nicht_gefunden', abdeckung: cov30 } });
  const r = E.regeln(f);
  assert.equal(r.vorschlaege.PM2.lvl, 'P');
  assert.match(r.vorschlaege.PM2.why, /0,002 %/);
  assert.ok(r.beobachtungen.some(o => o.id === 'PM2' && /Mindestabdeckung/.test(o.text)));
});
test('PM2: Gruppenfrequenz unter 0,002 % → Vorschlag; darüber oder unbestätigt → keiner', () => {
  const g = af => gnOk({ af, faf: af, grpmax: { id: 'nfe', ac: 1, an: 100000, af } });
  assert.equal(E.regeln(fallMit({ gn: g(0.00001) })).vorschlaege.PM2.lvl, 'P');
  assert.equal(E.regeln(fallMit({ gn: g(0.00002) })).vorschlaege.PM2, undefined, 'Grenzwert selbst zählt nicht');
  assert.equal(E.regeln(fallMit({ gn: g(0.001) })).vorschlaege.PM2, undefined);
  const u = fallMit({ gn: g(0.00001) }); u.status = 'entwurf';
  assert.equal(E.regeln(u).vorschlaege.PM2, undefined);
});
test('PM2 entfällt bei zwei benignen Kriterien, mit Vermerk im Bericht', () => {
  const f = fallMit({ gn: { status: 'nicht_gefunden', abdeckung: cov30 } });
  f.entscheidungen = { BP4: { lvl: 'P' } };
  assert.equal(E.bewerten(f).wirksam.PM2, 'P', 'ein benignes Kriterium: PM2 bleibt');
  f.entscheidungen.BP7 = { lvl: 'P' };
  const b = E.bewerten(f);
  assert.equal(b.wirksam.PM2, undefined);
  assert.ok(b.hinweise.some(h => /PM2 nicht gewertet.*BP4, BP7/.test(h)));
  assert.match(E.bericht(f, b), /PM2 nicht gewertet, weil 2 benigne Kriterien/);
  assert.equal(b.punkte.p, -2);
});
test('PVS1-Baum: Frameshift mit NMD im relevanten Transkript → PVS1 sehr stark', () => {
  const f = fallMit({ csq: 'frameshift_variant' });
  f.pvs1 = { mech: 'ja' };
  let r = E.regeln(f);
  assert.equal(r.vorschlaege.PVS1, undefined);
  assert.ok(r.beobachtungen.some(o => o.id === 'PVS1' && /NMD/.test(o.text)), 'nennt die nächste Frage');
  f.pvs1 = { mech: 'ja', nmd: 'ja', trx: 'ja' };
  r = E.regeln(f);
  assert.equal(r.vorschlaege.PVS1.lvl, 'VS');
  assert.equal(r.vorschlaege.PVS1.quelle, 'pvs1-baum');
  assert.match(E.bericht(f, E.bewerten(f)), /PVS1-Entscheidungsbaum[\s\S]*Ergebnis: PVS1 sehr stark/);
});
test('PVS1-Baum: Pfade nach Abou Tayoun 2018', () => {
  const T = [
    ['stop_gained', { mech: 'nein' }, 'off'],
    ['stop_gained', { mech: 'ja', nmd: 'ja', trx: 'nein' }, 'off'],
    ['stop_gained', { mech: 'ja', nmd: 'nein', krit: 'ja' }, 'S'],
    ['stop_gained', { mech: 'ja', nmd: 'nein', krit: 'nein', haeufig: 'ja' }, 'off'],
    ['stop_gained', { mech: 'ja', nmd: 'nein', krit: 'nein', haeufig: 'nein', anteil: 'ja' }, 'S'],
    ['frameshift_variant', { mech: 'ja', nmd: 'nein', krit: 'nein', haeufig: 'nein', anteil: 'nein' }, 'M'],
    ['splice_donor_variant', { mech: 'ja', spl: 'nmd', trx: 'ja' }, 'VS'],
    ['splice_acceptor_variant', { mech: 'ja', spl: 'inframe', krit: 'ja' }, 'S'],
    ['splice_donor_variant', { mech: 'ja', spl: 'kein_nmd', krit: 'nein', haeufig: 'nein', anteil: 'nein' }, 'M'],
    ['start_lost', { mech: 'ja', start: 'ja' }, 'off'],
    ['start_lost', { mech: 'ja', start: 'nein', oberhalb: 'ja' }, 'M'],
    ['start_lost', { mech: 'ja', start: 'nein', oberhalb: 'nein' }, 'P']
  ];
  for (const [csq, a, soll] of T) assert.equal(E.pvs1Baum(csq, a).lvl, soll, csq + ' ' + JSON.stringify(a));
  assert.equal(E.pvs1Baum('missense_variant', { mech: 'ja' }).art, null);
  assert.equal(E.pvs1Baum('stop_gained', {}).offen, 'mech');
});
test('PVS1-Baum: „nicht anwendbar“ bleibt Hinweis ohne Punkte; ohne VEP-Bestätigung kein Baum', () => {
  const f = fallMit({ csq: 'stop_gained' }); f.pvs1 = { mech: 'nein' };
  const r = E.regeln(f);
  assert.equal(r.vorschlaege.PVS1, undefined);
  assert.ok(r.beobachtungen.some(o => o.id === 'PVS1' && /nicht anwendbar/.test(o.text)));
  const g = fallMit({ csq: 'stop_gained', csqSrc: 'eingabe' }); g.pvs1 = { mech: 'ja', nmd: 'ja', trx: 'ja' };
  assert.equal(E.regeln(g).vorschlaege.PVS1, undefined);
});
