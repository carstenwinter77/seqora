// Oberflächentests für den Kurationsarbeitsplatz (ui.js) mit simulierten Datenquellen.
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

const GN_OK = { data: { variant: { variant_id: '17-43106487-A-C', rsids: ['rs28897672'], joint: { ac: 1, an: 1600000, homozygote_count: 0, faf95: { popmax: 0.0000166, popmax_population: 'nfe' }, populations: [{ id: 'nfe', ac: 1, an: 1100000 }] } } } };
async function seite({ width = 1440, height = 900, gnomadFehler = false, vcep = null } = {}) {
  const ctx = await browser.newContext({ viewport: { width, height } });
  const page = await ctx.newPage();
  const fehler = []; page.on('pageerror', e => fehler.push(e.message));
  const st = { gnomadFehler };
  await page.route(/fonts\.(googleapis|gstatic)/, r => r.abort());
  await page.route(/rest\.ensembl\.org\/vep/, r => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(VEP) }));
  await page.route(/rest\.ensembl\.org\/sequence/, r => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ seq: 'A'.repeat(200) }) }));
  await page.route(/eutils\.ncbi\.nlm\.nih\.gov/, r => r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(r.request().url().includes('esearch') ? { esearchresult: { idlist: [] } } : { result: { uids: [] } }) }));
  await page.route(/gnomad\.broadinstitute\.org/, r => st.gnomadFehler ? r.fulfill({ status: 503, body: 'down' }) : r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(GN_OK) }));
  if (vcep) await page.route(/\/vcep\//, r => { const n = r.request().url().split('/vcep/')[1]; const b = vcep[n]; return b ? r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(b) }) : r.fulfill({ status: 404, body: '' }); });
  await page.goto(base);
  await page.evaluate(() => { try { localStorage.setItem('seqora-version-gesehen', 'x'); } catch { } });
  return { page, ctx, fehler, st };
}
async function aufloesen(page) {
  await page.fill('#q', '17-43106487-A-C');
  await page.locator('#inhChips [data-v="AD"]').click();
  await page.press('#q', 'Enter');
  await page.waitForFunction(() => !['offen', 'laedt'].includes(window.seqoraFall().src.gnomad.status));
}

test('Kopf zeigt Identität, Übersicht Quellenkarten mit Status', opts, async () => {
  const { page, ctx, fehler } = await seite();
  await aufloesen(page);
  const kopf = await page.textContent('#idHead');
  assert.match(kopf, /Identität bestätigt/); assert.match(kopf, /BRCA1/); assert.match(kopf, /NM_007294\.4/); assert.match(kopf, /17:43106487 A>C/);
  const karten = await page.textContent('#srcCards');
  assert.match(karten, /Ensembl VEP/); assert.match(karten, /gnomAD/); assert.match(karten, /Abgerufen/);
  assert.deepEqual(fehler, []); await ctx.close();
});

test('Ausfall von gnomAD: „Daten fehlen“ statt negativer Evidenz, erneuter Abruf behält Entscheidungen', opts, async () => {
  const { page, ctx, fehler, st } = await seite({ gnomadFehler: true });
  await aufloesen(page);
  assert.match(await page.textContent('#srcCards'), /Fehler/);
  await page.click('#t-ev');
  assert.match(await page.textContent('#r-PM2'), /Offen, Daten fehlen/);
  await page.click('#rh-PS3'); await page.click('#r-PS3 [data-act="ja"][data-str="M"]');
  await page.fill('#why-PS3', 'Testbeleg PMID 1');
  st.gnomadFehler = false;
  await page.click('#t-ov'); await page.click('[data-retry="gnomad"]');
  await page.waitForFunction(() => window.seqoraFall().src.gnomad.status === 'ok');
  const e = await page.evaluate(() => window.seqoraFall().entscheidungen.PS3);
  assert.equal(e.lvl, 'M'); assert.equal(e.why, 'Testbeleg PMID 1');
  assert.deepEqual(fehler, []); await ctx.close();
});

test('Nächster offener Punkt öffnet die Zeile und setzt den Fokus; Abweichung braucht Begründung', opts, async () => {
  const { page, ctx } = await seite();
  await aufloesen(page);
  const erster = await page.evaluate(() => document.querySelector('.todo [data-jump]').dataset.jump);
  await page.click('#railBox [data-next]');
  assert.equal(await page.evaluate(() => document.activeElement.id), 'rh-' + erster);
  assert.equal(await page.isVisible('#rd-' + erster), true);
  // PP3 hat einen Vorschlag; „Nicht erfüllt“ weicht ab → Begründung fehlt, Bericht nennt Begründung
  await page.click('#t-ev');
  if (!await page.isVisible('#rd-PP3')) await page.click('#rh-PP3');
  await page.click('#r-PP3 [data-act="nein"]');
  assert.match(await page.textContent('#rh-PP3'), /Begründung fehlt/);
  await page.fill('#why-PP3', 'Eigene Bewertung');
  assert.match(await page.textContent('#rh-PP3'), /Nicht erfüllt/);
  assert.equal(await page.evaluate(() => window.seqoraFall().entscheidungen.PP3.why), 'Eigene Bewertung');
  await ctx.close();
});

test('Kontextwechsel markiert Entscheidungen zum erneuten Prüfen; Filter und Tabs per Tastatur', opts, async () => {
  const { page, ctx } = await seite();
  await aufloesen(page);
  await page.click('#t-ev'); await page.click('#rh-PS3'); await page.click('#r-PS3 [data-act="ja"][data-str="S"]');
  await page.fill('#d-dis', 'Testerkrankung');
  assert.match(await page.textContent('#recheck'), /neu geprüft/);
  await page.click('[data-re-all]');
  assert.equal(await page.textContent('#recheck'), '');
  await page.click('#filters [data-filter="ang"]');
  assert.equal(await page.isVisible('#r-PS3'), true);
  assert.equal(await page.isVisible('#r-BS4'), false);
  await page.focus('#t-ev'); await page.keyboard.press('ArrowRight');
  assert.equal(await page.evaluate(() => document.activeElement.id), 't-rp');
  assert.equal(await page.isVisible('#report'), true);
  await ctx.close();
});

for (const [w, h, z] of [[1440, 900, 1], [760, 900, 1], [400, 800, 1], [1280, 800, 2]]) {
  test(`Kein waagerechtes Scrollen bei ${w}px, Zoom ${z * 100} %`, opts, async () => {
    const { page, ctx } = await seite({ width: w, height: h });
    if (z !== 1) await page.evaluate(z => { localStorage.setItem('seqora-einstellungen', JSON.stringify({ zoom: z })); }, z), await page.reload();
    await aufloesen(page);
    for (const t of ['#t-ov', '#t-ev', '#t-rp']) {
      await page.click(t);
      const sw = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      assert.ok(sw <= 1, `${t}: ${sw}px zu breit`);
    }
    await ctx.close();
  });
}

// Synthetisches VCEP-Profil für BRCA1 (Aufbau wie CSpec, Inhalt erfunden)
const I = require('../tools/cspec-import.js');
const NA = 'Not Applicable for this VCEP', JA = 'Applicable with VCEP specification';
const stk = m => ['Stand Alone', 'Very Strong', 'Strong', 'Moderate', 'Supporting'].map(l => ({ label: l, applicability: m[l] ? JA : NA, description: m[l] || '' }));
const PROFIL = I.profilAus({ '@id': '.../SequenceVariantInterpretation/id/GN998', label: 'Test-Spezifikation BRCA1', version: '9.1', cspecStatus: 'Released', affiliation: { label: 'Test VCEP' },
  ruleSets: [{ genes: [{ label: 'BRCA1' }], criteriaCodes: [
    { label: 'PM2', evidenceStrengths: stk({ Supporting: 'Absent from gnomAD' }) },
    { label: 'PS3', evidenceStrengths: stk({ Strong: 'Validated assay', Supporting: 'Other assay' }) },
    { label: 'BP7', evidenceStrengths: stk({}) }] }] });
const VCEP = { 'index.json': { abgerufen: '2026-12-10', gene: { BRCA1: [{ id: 'GN998', vcep: 'Test VCEP', version: '9.1', status: 'Released' }] } }, 'GN998.json': PROFIL };

test('VCEP-Profil: wird geladen, im Kopf genannt, begrenzt Stärken und lässt sich abschalten', opts, async () => {
  const { page, ctx, fehler } = await seite({ vcep: VCEP });
  await aufloesen(page);
  await page.waitForFunction(() => !!window.seqoraFall().vcep);
  await page.waitForFunction(() => /Test VCEP/.test(document.getElementById('profName').textContent));
  // FAF 0,0017 % liegt unter 0,002 %, das Profil verlangt aber Fehlen in gnomAD → kein PM2
  let f = await page.evaluate(() => { const E = window.SeqoraEngine, b = E.bewerten(window.seqoraFall()); return { pm2: !!b.vorschlaege.PM2, rep: document.getElementById('report').value }; });
  assert.equal(f.pm2, false);
  assert.match(f.rep, /genspezifisch Test-Spezifikation BRCA1 \(Version 9.1/);
  await page.click('[data-tab="ev"], #t-ev');
  await page.click('#rh-PS3');
  const knoepfe = await page.locator('#r-PS3 [data-act="ja"]').allTextContents();
  assert.deepEqual(knoepfe, ['Erfüllt, unterstützend', 'Erfüllt, stark']);
  assert.match(await page.textContent('#r-PS3'), /Validated assay/);
  await page.click('#showProf');
  if (process.env.SEQORA_BILD) await page.screenshot({ path: process.env.SEQORA_BILD });
  await page.click('[data-vcep-aus]');
  f = await page.evaluate(() => { const E = window.SeqoraEngine, b = E.bewerten(window.seqoraFall()); return { pm2: !!b.vorschlaege.PM2, name: document.getElementById('profName').textContent }; });
  assert.equal(f.pm2, true, 'ohne Profil gilt 0,002 %');
  assert.doesNotMatch(f.name, /Test VCEP/);
  assert.deepEqual(fehler, []); await ctx.close();
});
