// Browser-Tests mit simulierten Datenquellen (keine echten Abrufe). Start: node --test tests/*.test.js
// Braucht Playwright mit Chromium; ohne Playwright werden diese Tests übersprungen.
const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
let chromium; try { ({ chromium } = require('playwright')); } catch { }
const VEP = require('./fixtures/vep-brca1-c181.json');
const ROOT = path.join(__dirname, '..');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.svg': 'image/svg+xml', '.png': 'image/png', '.webmanifest': 'application/json' };

const opts = { skip: !chromium && 'Playwright nicht installiert' };
let server, base, browser;
test.before(async () => {
  if (!chromium) return;
  server = http.createServer((req, res) => {
    const p = path.join(ROOT, decodeURIComponent(new URL(req.url, 'http://x').pathname));
    if (!p.startsWith(ROOT) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { res.writeHead(404); return res.end(); }
    res.writeHead(200, { 'content-type': TYPES[path.extname(p)] || 'application/octet-stream' }); fs.createReadStream(p).pipe(res);
  });
  await new Promise(r => server.listen(0, r));
  base = `http://127.0.0.1:${server.address().port}/index.html`;
  browser = await chromium.launch();
});
test.after(async () => { await browser?.close(); server?.close(); });

const sleep = ms => new Promise(r => setTimeout(r, ms));
// Simulierte Dienste. delay: Verzögerung in ms je Dienst; vep: Antwort je Eingabe
async function seite({ delay = {}, vep = {}, gnomad = null, relay = null, eutils = null } = {}) {
  const ctx = await browser.newContext({ permissions: ['clipboard-read', 'clipboard-write'] });
  const page = await ctx.newPage();
  const fehler = []; page.on('pageerror', e => fehler.push(e.message));
  await page.route(/fonts\.(googleapis|gstatic)/, r => r.abort());
  await page.route(/rest\.ensembl\.org\/vep/, async r => {
    const b = JSON.parse(r.request().postData() || '{}');
    const key = (b.variants || b.ids || b.hgvs_notations || [''])[0];
    await sleep(delay.vep || 0);
    const body = vep[key] || vep['*'];
    try { await r.fulfill(body ? { status: 200, contentType: 'application/json', body: JSON.stringify(body) } : { status: 400, contentType: 'application/json', body: '{"error":"unbekannt"}' }); } catch { }
  });
  await page.route(/rest\.ensembl\.org\/sequence/, r => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ seq: 'A'.repeat(200) }) }).catch(() => { }));
  await page.route(/gnomad\.broadinstitute\.org/, async r => {
    await sleep(delay.gnomad || 0);
    const b = JSON.parse(r.request().postData() || '{}');
    const id = b.variables && b.variables.id;
    const body = gnomad ? gnomad(id, b) : { errors: [{ message: 'Variant not found' }], data: { variant: null } };
    try { await r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(body) }); } catch { }
  });
  await page.route(/eutils\.ncbi\.nlm\.nih\.gov/, async r => {
    const u = new URL(r.request().url()); if (eutils) eutils.push(u.pathname.split('/').pop() + '?' + (u.searchParams.get('term') || u.searchParams.get('id')));
    const body = u.pathname.endsWith('esearch.fcgi') ? { esearchresult: { count: '0', idlist: (eutils && eutils.ids && eutils.ids(u.searchParams.get('term'))) || [] } }
      : (eutils && eutils.summary ? eutils.summary(u.searchParams.get('id')) : { result: { uids: [] } });
    try { await r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(body) }); } catch { }
  });
  await page.route(/workers\.dev/, async r => { if (relay) relay.push(r.request().postData()); await r.fulfill({ status: 201, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: '{"nummer":99}' }); });
  await page.goto(base);
  await page.evaluate(() => { try { localStorage.setItem('seqora-version-gesehen', 'x'); } catch { } });
  return { page, ctx, fehler };
}
const VEP_A = { '17 43106487 . A C . . .': VEP, 'BRCA1:c.181T>G': VEP };
const gnomadA = id => id === '17-43106487-A-C'
  ? { data: { variant: { variant_id: id, rsids: ['rs28897672'], joint: { ac: 1, an: 1600000, homozygote_count: 0, faf95: { popmax: 0.0000166, popmax_population: 'nfe' }, populations: [{ id: 'nfe', ac: 1, an: 1100000 }] } } } }
  : { errors: [{ message: 'Variant not found' }], data: { variant: null } };

test('P0-01: Eingabe A→ungültig/leer/B übernimmt keine Evidenz des alten Falls', opts, async () => {
  const { page, ctx, fehler } = await seite({ vep: VEP_A, gnomad: gnomadA });
  await page.fill('#q', '17-43106487-A-C');
  await page.locator('#inhChips [data-v="AD"]').click();
  await page.click('#load');
  await page.waitForFunction(() => window.seqoraFall().src.gnomad.status === 'ok');
  assert.match(await page.inputValue('#report'), /BRCA1/);
  for (const neu of ['kein-gueltiger-wert', '', '17-43045712-T-C']) {
    await page.fill('#q', neu);
    const rep = await page.inputValue('#report'); // sofort, ohne Wartezeit
    assert.doesNotMatch(rep, /BRCA1|1\.66e-5|Cys61Gly|REVEL 0\.948/, neu);
    assert.equal(await page.textContent('#cls'), 'Bewertung ausstehend', neu);
    assert.equal(await page.inputValue('#d-revel'), '', neu);
  }
  assert.deepEqual(fehler, []);
  await ctx.close();
});

test('P0-02: verspätete Antworten nach „Neue Variante“ werden verworfen', opts, async () => {
  const { page, ctx } = await seite({ vep: VEP_A, gnomad: gnomadA, delay: { vep: 800 } });
  await page.fill('#q', '17-43106487-A-C');
  await page.click('#load');
  await sleep(100);
  await page.click('#reset');
  await sleep(1500);
  assert.equal(await page.inputValue('#q'), '');
  assert.equal(await page.inputValue('#d-gene'), '');
  assert.equal(await page.textContent('#status'), '');
  assert.equal(await page.isEnabled('#load'), true);
  assert.equal(await page.evaluate(() => window.seqoraFall().status), 'entwurf');
  await ctx.close();
});

test('P0-02: Testvariante während eines laufenden Abrufs – nur der neue Fall wird gefüllt', opts, async () => {
  const other = JSON.parse(JSON.stringify(VEP)); other[0].vcf_string = '6-26092913-G-A'; other[0].transcript_consequences[0].gene_symbol = 'HFE';
  other[0].transcript_consequences[0].mane_select = 'NM_000410.4'; other[0].transcript_consequences[0].variant_allele = 'A';
  const { page, ctx } = await seite({ vep: { ...VEP_A, '6 26092913 . G A . . .': other }, gnomad: gnomadA, delay: { vep: 600 } });
  await page.fill('#q', '17-43106487-A-C');
  await page.click('#load');
  await sleep(50);
  await page.click('summary:has-text("Testvarianten")');
  await page.click('#tests [data-t="2"]');
  await page.waitForFunction(() => window.seqoraFall().src.gnomad.status !== 'offen' && window.seqoraFall().src.gnomad.status !== 'laedt', null, { timeout: 5000 });
  await sleep(1000);
  const f = await page.evaluate(() => window.seqoraFall());
  assert.equal(f.input, '6-26092913-G-A');
  assert.equal(f.identitaet.gene, 'HFE');
  assert.doesNotMatch(await page.inputValue('#report'), /BRCA1/);
  await ctx.close();
});

test('P0-04: Frameshift aus der Eingabe mit Häufigkeit 0 ergibt keine Klasse', opts, async () => {
  const { page, ctx } = await seite();
  await page.fill('#q', 'BRCA1:c.5266dup p.Gln1756ProfsTer74');
  await page.fill('#d-af', '0');
  await page.locator('#inhChips [data-v="AD"]').click();
  assert.equal(await page.textContent('#cls'), 'Bewertung ausstehend');
  assert.doesNotMatch(await page.inputValue('#report'), /PVS1 sehr stark \(\+8\)|PM2 unterstützend \(\+1\)/);
  await ctx.close();
});

test('P0-10: „Neue Variante“ setzt BA1- und BS1-Grenzwerte zurück', opts, async () => {
  const { page, ctx } = await seite();
  await page.click('summary:has-text("Weitere Angaben")');
  await page.fill('#q', 'BRCA1:c.181T>G');
  await page.fill('#ba1', '0.00005'); await page.fill('#bs1', '0.0001');
  await page.click('#reset');
  assert.equal(await page.inputValue('#ba1'), '0.05');
  assert.equal(await page.inputValue('#bs1'), '');
  await page.fill('#q', 'BRCA1:c.181T>G');
  const f = await page.evaluate(() => window.seqoraFall().grenzen);
  assert.equal(f.ba1.v, 0.05); assert.equal(f.bs1.v, null);
  await ctx.close();
});

test('P1-12: Beispiel ist gekennzeichnet; Laden beginnt einen frischen Fall ohne Beispiel-Evidenz', opts, async () => {
  const { page, ctx } = await seite({ vep: { '*': VEP }, gnomad: gnomadA });
  await page.click('#demo');
  assert.match(await page.inputValue('#report'), /BEISPIEL MIT FIKTIVEN WERTEN/);
  await page.click('#load');
  await page.waitForFunction(() => window.seqoraFall().src.gnomad.status === 'ok');
  const f = await page.evaluate(() => window.seqoraFall());
  assert.equal(f.modus, 'fall'); assert.deepEqual(f.entscheidungen, {});
  assert.doesNotMatch(await page.inputValue('#report'), /BEISPIEL|PS3|PM1/);
  await ctx.close();
});

test('P0-09: Feedback überträgt weder Variante, Bericht, Notiz noch Zugangswort', opts, async () => {
  const sent = [];
  const { page, ctx } = await seite({ relay: sent });
  await page.fill('#q', '17-43106487-A-C');
  await page.click('#t-rp'); await page.fill('#note', 'GEHEIME-NOTIZ');
  await page.click('#vk-toggle');
  await page.click('#report', { force: true });
  await page.fill('#vk-text', 'Der Bericht sollte breiter sein.');
  await page.fill('#vk-pw', 'zugang123');
  const prev = await page.textContent('#vk-prev');
  assert.doesNotMatch(prev, /43106487|GEHEIME|zugang123/);
  await page.click('#vk-send');
  await page.waitForFunction(() => /gespeichert/.test(document.getElementById('vk-msg').textContent));
  assert.equal(sent.length, 1);
  const body = sent[0];
  assert.match(body, /zugang123/, 'Zugangswort geht nur an den Relay');
  const ohnePw = JSON.parse(body); delete ohnePw.passwort;
  assert.doesNotMatch(JSON.stringify(ohnePw), /43106487|GEHEIME|zugang123|userAgent|Mozilla/);
  const ls = await page.evaluate(() => JSON.stringify(localStorage));
  assert.doesNotMatch(ls, /zugang123/);
  await ctx.close();
});

test('P2-03/P1-08: Fokus bleibt nach Auswahl; Begründungsfeld behält den Fokus beim Tippen', opts, async () => {
  const { page, ctx } = await seite();
  await page.fill('#q', 'BRCA1:c.181T>G');
  await page.click('#t-ev'); await page.click('#rh-PS3');
  await page.locator('#r-PS3 [data-act="ja"][data-str="VS"]').focus();
  await page.keyboard.press('Enter');
  assert.equal(await page.evaluate(() => document.activeElement.closest('.row').id + document.activeElement.dataset.str), 'r-PS3VS');
  assert.match(await page.textContent('#railBox'), /Begründung angeben/);
  await page.locator('[data-why="PS3"]').click();
  await page.keyboard.type('Assay XY, Testwert');
  assert.equal(await page.evaluate(() => document.activeElement.dataset.why), 'PS3');
  assert.doesNotMatch(await page.textContent('#railBox'), /PS3 sehr stark/);
  await ctx.close();
});

test('Fachfragen: Antworten gehen ohne Falldaten an den Relay, Zugangswort wird nicht gespeichert', opts, async () => {
  const sent = [];
  const { page, ctx, fehler } = await seite({ relay: sent });
  await page.fill('#q', '17-43106487-A-C');
  await page.click('#ff-open');
  assert.equal(await page.locator('.ff-q').count(), 3);
  await page.fill('#ff-a-pm2-abdeckung-2', 'Testantwort: 20-fach');
  await page.fill('#ff-pw', 'zugang123');
  await page.click('#ff-send');
  await page.waitForFunction(() => /gespeichert/.test(document.getElementById('ff-msg').textContent));
  const j = JSON.parse(sent[0]);
  assert.match(j.body, /seqora-vorschlag/); assert.match(j.body, /20-fach/);
  assert.doesNotMatch(j.title + j.body, /43106487|zugang123/);
  assert.doesNotMatch(await page.evaluate(() => JSON.stringify(localStorage)), /zugang123/);
  assert.match(await page.textContent('#ff-open'), /2/);
  assert.deepEqual(fehler, []);
  await ctx.close();
});

test('ClinVar: fehlt der Eintrag in VEP, wird mit dem eingegebenen Namen bei NCBI gesucht und nur das gleiche Allel übernommen', opts, async () => {
  const ohneCv = JSON.parse(JSON.stringify(VEP));
  for (const c of ohneCv[0].colocated_variants || []) { delete c.clin_sig; delete c.clin_sig_allele; }
  const rec = (uid, title, spdi) => ({ uid, accession: 'VCV' + uid.padStart(9, '0'), title, variation_set: [{ canonical_spdi: spdi }], germline_classification: { description: 'Pathogenic', review_status: 'reviewed by expert panel', last_evaluated: '2015/08/10 00:00', trait_set: [{ trait_name: 'HBOC' }] } });
  const R = { 17661: rec('17661', 'NM_007294.4(BRCA1):c.181T>G (p.Cys61Gly)', 'NC_000017.11:43106486:A:C'), 54614: rec('54614', 'NM_007294.4(BRCA1):c.259T>G (p.Leu87Val)', 'NC_000017.11:43104909:A:C') };
  const log = [];
  log.ids = t => t.startsWith('BRCA1[gene]') ? ['54614', '17661'] : [];
  log.summary = ids => ({ result: { uids: ids.split(','), ...Object.fromEntries(ids.split(',').map(i => [i, R[i]])) } });
  const { page, ctx, fehler } = await seite({ vep: { 'BRCA1:c.181T>G': ohneCv }, gnomad: gnomadA, eutils: log });
  await page.fill('#q', 'BRCA1:c.181T>G');
  await page.click('#load');
  await page.waitForFunction(() => !['offen', 'laedt'].includes(window.seqoraFall().src.gnomad.status));
  const cv = await page.evaluate(() => window.seqoraFall().src.clinvar);
  assert.equal(cv.status, 'ok');
  assert.deepEqual(cv.eintraege.map(x => x.vcv), ['VCV000017661']);
  assert.equal(log[0], 'esearch.fcgi?BRCA1[gene] AND c.181T>G[varname]', 'zuerst mit dem eingegebenen Namen');
  assert.ok(log.every(x => !/Müller|Notiz/.test(x)));
  assert.match(await page.inputValue('#report'), /ClinVar \(nur Information, NCBI ClinVar \(E-utilities\)\): Pathogenic \(VCV 17661/);
  assert.match(await page.textContent('#srcCards'), /VCV 17661, reviewed by expert panel/);
  assert.deepEqual(fehler, []); await ctx.close();
});

test('PVS1-Entscheidungsbaum: geführte Fragen ergeben einen begründeten Vorschlag', opts, async () => {
  const { page, ctx, fehler } = await seite({});
  await page.click('#demo');
  await page.evaluate(() => { window.seqoraFall().werte.csq = { v: 'stop_gained', src: 'beispiel' }; });
  await page.fill('#d-dis', 'Testerkrankung');
  await page.click('#t-ev'); await page.click('#rh-PVS1');
  await page.click('[data-pvs1-k="mech"][data-pvs1-w="ja"]');
  await page.click('[data-pvs1-k="nmd"][data-pvs1-w="ja"]');
  await page.click('[data-pvs1-k="trx"][data-pvs1-w="ja"]');
  assert.match(await page.textContent('#rd-PVS1'), /Vorschlag: PVS1 sehr stark/);
  assert.match(await page.inputValue('#report'), /PVS1-Entscheidungsbaum[\s\S]*Ergebnis: PVS1 sehr stark/);
  await page.click('[data-pvs1-back="nmd"]');
  assert.deepEqual(await page.evaluate(() => window.seqoraFall().pvs1), { mech: 'ja' });
  assert.deepEqual(fehler, []);
  await ctx.close();
});
