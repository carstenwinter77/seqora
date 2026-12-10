/* Seqora – Fachlogik (engine.js)
   Reine Funktionen ohne Zugriff auf die Seite. Im Browser als window.SeqoraEngine,
   in Node über require('./engine.js') nutzbar (Tests in tests/).

   Ebenen:
   1. Eingabe verstehen und prüfen        parseVcf, parseHgvs, vepInput, pruefeAllel
   2. Allel auflösen                      normalisiereMitReferenz, alleleId
   3. Datenquellen auswerten              werteVepAus, werteGnomadAus, werteAbdeckungAus
   4. Evidenz ableiten                    regeln  (Vorschlag ≠ Beobachtung)
   5. Bewerten                            wirksam, konflikte, punkte, regeln2015, bewerten
   6. Bericht                             bericht

   Grundsatz: Fehlt eine belegte Regel oder ein bestätigter Datenwert, bleibt das sichtbar
   (Status „ausstehend“, Beobachtung statt Kriterium). Unbestätigte Heuristik erzeugt keine Punkte. */
(function (root) {
'use strict';

const ENGINE_VERSION = '1.4.0';
const REGELWERK = {
  id: 'allgemein',
  version: '2026-12-10',
  name: 'Allgemein: ACMG/AMP 2015, ClinGen SVI, Punkte nach Tavtigian 2020',
  hinweis: 'Kein krankheitsspezifisches Profil (VCEP). Krankheitsabhängige Schwellen werden nicht automatisch angewendet.'
};

// ---------- Kriterien ----------
const LV = { VS: 'sehr stark', S: 'stark', M: 'moderat', P: 'unterstützend', SA: 'alleinstehend' };
const PTS = { VS: 8, S: 4, M: 2, P: 1 };
const RANG = { P: 1, M: 2, S: 3, VS: 4 };
const MISS = 'missense_variant';
const LOF = ['stop_gained', 'frameshift_variant', 'splice_donor_variant', 'splice_acceptor_variant', 'start_lost'];
const INFR = ['inframe_deletion', 'inframe_insertion', 'stop_lost'];
const CSQ = [['missense_variant', 'Missense'], ['stop_gained', 'Stop (Nonsense)'], ['frameshift_variant', 'Frameshift'], ['splice_donor_variant', 'Spleißstelle ±1/2'], ['synonymous_variant', 'Synonym'], ['inframe_deletion', 'In-frame Indel'], ['start_lost', 'Start-Verlust'], ['stop_lost', 'Stop-Verlust'], ['intron_variant', 'Intronisch'], ['other', 'Sonstige']];
const INH = [['AD', 'dominant'], ['AR', 'rezessiv'], ['XL', 'X-chromosomal'], ['U', 'unbekannt']];

// [id, Seite, Standardstärke, Frage, passt(d)]
const TOPICS = [
 ['Häufigkeit in der Bevölkerung', [
  ['BA1', 'B', 'SA', 'Häufiger als der BA1-Grenzwert in einer Population?'],
  ['BS1', 'B', 'S', 'Häufiger, als für die Erkrankung zu erwarten wäre?'],
  ['PM2', 'P', 'P', 'Fehlt sie in gnomAD oder ist sie extrem selten (bei ausreichender Abdeckung)?'],
  ['BS2', 'B', 'S', 'Bei gesunden Erwachsenen gefunden, passend zu Erbgang und Erkrankungsalter?']]],
 ['Art der Variante und Vorhersage', [
  ['PVS1', 'P', 'VS', 'Führt sie zum Funktionsverlust – und ist Funktionsverlust der Krankheitsmechanismus?', d => LOF.includes(d.csq)],
  ['PM4', 'P', 'M', 'Ändert sie die Proteinlänge außerhalb einer Repeat-Region?', d => INFR.includes(d.csq)],
  ['BP3', 'B', 'P', 'In-frame-Änderung in einer Repeat-Region ohne bekannte Funktion?', d => INFR.includes(d.csq)],
  ['PP3', 'P', 'P', 'Sagen Vorhersageprogramme einen schädlichen Effekt voraus?'],
  ['BP4', 'B', 'P', 'Sagen Vorhersageprogramme keinen Effekt voraus?'],
  ['BP7', 'B', 'P', 'Synonym oder intronisch, ohne Spleißeffekt und nicht hoch konserviert?', d => ['synonymous_variant', 'intron_variant'].includes(d.csq)],
  ['PP2', 'P', 'P', 'Missense in einem Gen, in dem Missense typischerweise krank macht?', d => d.csq === MISS],
  ['BP1', 'B', 'P', 'Missense in einem Gen, in dem fast nur verkürzende Varianten krank machen?', d => d.csq === MISS]]],
 ['Bekannte Varianten und Region', [
  ['PS1', 'P', 'S', 'Ist derselbe Aminosäureaustausch schon als pathogen bekannt?', d => d.csq === MISS],
  ['PM5', 'P', 'M', 'Ist an derselben Position ein anderer pathogener Missense bekannt?', d => d.csq === MISS],
  ['PM1', 'P', 'M', 'Liegt sie in einem Hotspot oder einer kritischen Domäne ohne benigne Varianten?']]],
 ['Patient und Familie', [
  ['PS2', 'P', 'S', 'De novo, mit bestätigter Elternschaft?'],
  ['PM6', 'P', 'M', 'De novo, aber Elternschaft nicht bestätigt?'],
  ['PM3', 'P', 'M', 'In trans mit einer pathogenen Variante (rezessiv)?', d => d.inh !== 'AD'],
  ['BP2', 'B', 'P', 'Zusammen mit einer pathogenen Variante gefunden (trans bei dominant oder cis)?'],
  ['PP1', 'P', 'P', 'Segregiert sie mit der Erkrankung in der Familie?'],
  ['BS4', 'B', 'S', 'Fehlt sie bei betroffenen Familienmitgliedern?'],
  ['PP4', 'P', 'P', 'Passt der Phänotyp sehr spezifisch zu dieser Genkrankheit?'],
  ['BP5', 'B', 'P', 'Hat der Fall eine andere molekulare Ursache?'],
  ['PS4', 'P', 'S', 'Bei Betroffenen deutlich häufiger als bei Gesunden?']]],
 ['Funktionsstudien', [
  ['PS3', 'P', 'S', 'Zeigen gut etablierte Funktionsstudien einen schädlichen Effekt?'],
  ['BS3', 'B', 'S', 'Zeigen gut etablierte Funktionsstudien keinen Effekt?']]]
];
const CRIT = TOPICS.flatMap(([, qs]) => qs.map(([id, side, def, text, rel]) => ({ id, side, def, text, rel: rel || (() => true) })));
const C = id => CRIT.find(c => c.id === id);
// Wählbare Stärken je Kriterium (Anzeige); Erweiterung über Profil vorgesehen
function staerken(id, f) {
  const c = C(id); if (!c) return [];
  const r = f ? vcepRegel(f, id) : null;
  if (r && r.erlaubt && r.erlaubt.length) return [...r.erlaubt].reverse();
  if (id === 'BA1') return ['SA']; return c.side === 'P' ? ['P', 'M', 'S', 'VS'] : ['P', 'M', 'S'];
}

// ---------- BA1-Ausnahmeliste ----------
// Ghosh et al. 2018 (PMID 30311383), Tabelle 1. Koordinaten dort GRCh37; hier GRCh38,
// umgerechnet über Ensembl (variant_recoder bzw. Assembly-Mapping), Stand 08.12.2026.
const BA1_AUSNAHMEN = {
  quelle: 'Ghosh et al. 2018, Hum Mutat, PMID 30311383, Tabelle 1',
  stand: '2026-12-08',
  liste: [
    { id: '3-128879647-C-CTAAG', gen: 'ACAD9', hgvs: 'c.-44_-41dupTAAG' },
    { id: '13-20189473-C-T', gen: 'GJB2', hgvs: 'c.109G>A p.(Val37Ile)' },
    { id: '6-26090951-C-G', gen: 'HFE', hgvs: 'c.187C>G p.(His63Asp)' },
    { id: '6-26092913-G-A', gen: 'HFE', hgvs: 'c.845G>A p.(Cys282Tyr)' },
    { id: '16-3249586-G-A', gen: 'MEFV', hgvs: 'c.1105C>T p.(Pro369Ser)' },
    { id: '16-3249468-C-T', gen: 'MEFV', hgvs: 'c.1223G>A p.(Arg408Gln)' },
    { id: '13-72835359-G-A', gen: 'PIBF1', hgvs: 'c.1214G>A p.(Arg405Gln)' },
    { id: '12-120737875-C-T', gen: 'ACADS', hgvs: 'c.511C>T p.(Arg171Trp)' },
    { id: '3-15645186-G-C', gen: 'BTD', hgvs: 'c.1330G>C p.(Asp444His)' }
  ]
};
function ba1Ausnahme(alleleId) { return BA1_AUSNAHMEN.liste.find(x => x.id === alleleId) || null; }

// Grenzwerte, die allgemein (nicht krankheitsspezifisch) belegt sind
const STANDARD = {
  ba1: 0.05,          // ClinGen SVI (Ghosh 2018)
  ba1MinAN: 2000,     // „population dataset of at least 2,000 observed alleles“ (Ghosh 2018)
  pm2: 0.00002,       // PM2 unterstützend unter 0,002 % (Festlegung der Fachperson, 10.12.2026)
  pm2Benigne: 2,      // ab so vielen benignen Kriterien wird PM2 nicht gewertet (Festlegung der Fachperson, 10.12.2026)
};
const FESTLEGUNG = 'Festlegung der Fachperson vom 10.12.2026';

// ---------- Genspezifische Profile (ClinGen VCEP, CSpec-Register) ----------
// Profile liegen als JSON in vcep/ (tools/cspec-import.js). Der Fall speichert eine Kopie des
// verwendeten Profils (f.vcep), damit die Bewertung später nachvollziehbar bleibt.
// Angewendet werden: anwendbare Stärken je Kriterium und die Häufigkeitsgrenzen BA1, BS1, PM2,
// soweit sie eindeutig aus dem VCEP-Text gelesen wurden. Alles Weitere steht als Originaltext bei den Kriterien.
const VCEP_ST = ['SA', 'VS', 'S', 'M', 'P'];
// Profile für ein Gen aus vcep/index.json: freigegebene zuerst, dann höchste Version
function vcepKandidaten(index, gen) {
  const l = (index && index.gene && index.gene[gen]) || [];
  const frei = x => /released/i.test(x.status) ? 0 : 1;
  const ver = x => String(x.version).split('.').map(Number);
  return [...l].sort((a, b) => frei(a) - frei(b) || (ver(b)[0] - ver(a)[0]) || ((ver(b)[1] || 0) - (ver(a)[1] || 0)));
}
// Aktives Profil des Falls (nur wenn es zum bestätigten Gen passt und nicht abgeschaltet ist)
function profil(f) {
  const p = f && f.vcep, g = f && f.identitaet && f.identitaet.gene;
  return p && !f.kontext.vcepAus && g && (p.gene || []).includes(g) ? p : null;
}
const profilName = p => `${p.vcep || p.titel} ${p.id} v${p.version}`;
// Regel eines Kriteriums im Profil: erlaubt = anwendbare Stärken (leer = nicht anwendbar), null = keine Angabe im Profil
function vcepRegel(f, id) {
  const p = profil(f); if (!p) return null;
  const k = p.kriterien && p.kriterien[id];
  return k ? { erlaubt: VCEP_ST.filter(l => l in k), texte: k, profil: p } : { erlaubt: null, texte: {}, profil: p };
}
// Wirksame Grenzwerte: manuell vor VCEP vor allgemeinem Standard
function grenzwerte(f) {
  const p = profil(f), pg = (p && p.grenzen) || {}, n = p ? profilName(p) : '';
  const ok = x => x && istZahl(x.v);
  const ba1 = f.grenzen.ba1.src === 'manuell' ? { v: f.grenzen.ba1.v, src: 'manuell' }
    : ok(pg.ba1) && pg.ba1.v > 0 ? { v: pg.ba1.v, src: 'vcep', text: pg.ba1.text, name: n } : { v: f.grenzen.ba1.v, src: 'standard' };
  const bs1 = f.grenzen.bs1.v !== null ? { v: f.grenzen.bs1.v, src: 'manuell' }
    : ok(pg.bs1) && pg.bs1.v > 0 ? { v: pg.bs1.v, src: 'vcep', text: pg.bs1.text, name: n } : { v: null, src: null };
  const pm2 = ok(pg.pm2) ? { v: pg.pm2.v, src: 'vcep', text: pg.pm2.text, name: n } : { v: STANDARD.pm2, src: 'festlegung' };
  return { ba1, bs1, pm2 };
}
const prozent = v => v === 0 ? '0 %' : (v * 100).toLocaleString('de-DE', { maximumSignificantDigits: 3 }) + ' %';

// ---------- PVS1-Entscheidungsbaum (Abou Tayoun 2018, ClinGen SVI) ----------
// Knoten: Frage mit Antworten; jede Antwort führt zum nächsten Knoten (weiter) oder zu einem Ergebnis (lvl).
// lvl 'off' = PVS1 nicht anwendbar. Exon-Deletionen und Duplikationen sind nicht abgebildet.
const PVS1_BAUM = {
  mech: { frage: 'Ist Funktionsverlust (Loss of Function) ein belegter Krankheitsmechanismus für dieses Gen?', hilfe: 'Zum Beispiel ClinGen-Haploinsuffizienz-Score 3 oder mehrere gesicherte verkürzende pathogene Varianten.',
    optionen: [{ w: 'ja', t: 'Ja', weiter: '@art' }, { w: 'nein', t: 'Nein oder unklar', lvl: 'off' }] },
  spl: { frage: 'Welche Folge hat die Spleißstellenvariante (vorhergesagt oder in RNA-Daten belegt)?', hilfe: 'Exon-Überspringen oder Nutzung einer kryptischen Spleißstelle.',
    optionen: [{ w: 'nmd', t: 'Leserahmen verschoben, NMD erwartet', weiter: 'trx' }, { w: 'kein_nmd', t: 'Leserahmen verschoben, kein NMD', weiter: 'krit' }, { w: 'inframe', t: 'Leserahmen bleibt erhalten', weiter: 'krit' }] },
  nmd: { frage: 'Wird nonsense-vermittelter mRNA-Abbau (NMD) erwartet?', hilfe: 'Kein NMD, wenn der neue Stopp im letzten Exon oder in den letzten 50 Nukleotiden des vorletzten Exons liegt.',
    optionen: [{ w: 'ja', t: 'Ja, NMD erwartet', weiter: 'trx' }, { w: 'nein', t: 'Nein, entgeht dem NMD', weiter: 'krit' }] },
  trx: { frage: 'Liegt die Variante in einem Exon, das im biologisch relevanten Transkript vorkommt?',
    optionen: [{ w: 'ja', t: 'Ja', lvl: 'VS' }, { w: 'nein', t: 'Nein', lvl: 'off' }] },
  krit: { frage: 'Ist der wegfallende oder veränderte Bereich für die Funktion des Proteins entscheidend?', hilfe: 'Zum Beispiel eine funktionelle Domäne mit gesicherten pathogenen Missense-Varianten.',
    optionen: [{ w: 'ja', t: 'Ja', lvl: 'S' }, { w: 'nein', t: 'Nein oder unbekannt', weiter: 'haeufig' }] },
  haeufig: { frage: 'Sind Funktionsverlust-Varianten in diesem Exon in der Bevölkerung häufig, oder fehlt das Exon im biologisch relevanten Transkript?',
    optionen: [{ w: 'ja', t: 'Ja', lvl: 'off' }, { w: 'nein', t: 'Nein', weiter: 'anteil' }] },
  anteil: { frage: 'Entfernt die Variante mehr als 10 % des Proteins?',
    optionen: [{ w: 'ja', t: 'Ja', lvl: 'S' }, { w: 'nein', t: 'Nein', lvl: 'M' }] },
  start: { frage: 'Nutzt ein anderes funktionelles Transkript ein anderes Startcodon?',
    optionen: [{ w: 'ja', t: 'Ja', lvl: 'off' }, { w: 'nein', t: 'Nein', weiter: 'oberhalb' }] },
  oberhalb: { frage: 'Sind pathogene Varianten zwischen dem Startcodon und dem nächsten möglichen Startcodon im Leserahmen bekannt?',
    optionen: [{ w: 'ja', t: 'Ja, mindestens eine', lvl: 'M' }, { w: 'nein', t: 'Nein', lvl: 'P' }] }
};
// Einstieg nach Art der Variante
function pvs1Art(csq) { return csq === 'start_lost' ? 'start' : (csq === 'splice_donor_variant' || csq === 'splice_acceptor_variant') ? 'spl' : (csq === 'stop_gained' || csq === 'frameshift_variant') ? 'nmd' : null; }
// Durchläuft den Baum mit den gegebenen Antworten.
// Ergebnis: {schritte:[{id,frage,antwort}], offen: Knoten-ID der nächsten Frage oder null, lvl: 'VS'|'S'|'M'|'P'|'off'|null}
function pvs1Baum(csq, antworten) {
  const art = pvs1Art(csq), a = antworten || {}, schritte = [];
  if (!art) return { schritte, offen: null, lvl: null, art: null };
  let k = 'mech';
  for (let n = 0; n < 12; n++) {
    const node = PVS1_BAUM[k], o = node.optionen.find(x => x.w === a[k]);
    if (!o) return { schritte, offen: k, lvl: null, art };
    schritte.push({ id: k, frage: node.frage, antwort: o.t });
    if (o.lvl) return { schritte, offen: null, lvl: o.lvl, art };
    k = o.weiter === '@art' ? art : o.weiter;
  }
  return { schritte, offen: null, lvl: null, art };
}
const pvs1Pfad = r => r.schritte.map(s => `${s.frage} – ${s.antwort}`).join(' → ');
// gnomAD-Gruppen für grpmax (wie gnomAD selbst: ohne Amish, Aschkenasim, Finnen, Nahost, Sonstige)
const GRP = ['afr', 'amr', 'eas', 'nfe', 'sas'];
const GNAME = { afr: 'Afrikanisch', amr: 'Amerikanisch/Latino', eas: 'Ostasiatisch', nfe: 'Europäisch (nicht finnisch)', sas: 'Südasiatisch' };

// ---------- 1. Eingabe ----------
const AA = 'Ala|Arg|Asn|Asp|Cys|Gln|Glu|Gly|His|Ile|Leu|Lys|Met|Phe|Pro|Ser|Thr|Trp|Tyr|Val';
const CHR = /^(?:[1-9]|1\d|2[0-2]|X|Y)$/;

function parseVcf(q) {
  const s = String(q || '').trim();
  if (/\b(?:GRCh37|hg19)\b/i.test(s)) return { fehler: 'Nur GRCh38 wird unterstützt. Position bitte auf GRCh38 umrechnen.' };
  const m = s.replace(/\s*\((?:GRCh38|hg38)\)\s*$/i, '').replace(/^chr/i, '').match(/^([0-9]{1,2}|X|Y|MT?)[:\-\s_]+(?:g\.)?(\d+)[:\-\s_]*([ACGTN]+)\s*[>\-\/\s_]\s*([ACGTN]+)$/i);
  if (!m) return null;
  const v = { chr: m[1].toUpperCase(), pos: +m[2], ref: m[3].toUpperCase(), alt: m[4].toUpperCase() };
  const f = pruefeAllel(v);
  return f ? { fehler: f } : v;
}
// Gibt einen Fehlertext zurück oder null
function pruefeAllel(v) {
  if (!v) return 'Keine Position.';
  if (v.chr === 'M' || v.chr === 'MT') return 'Mitochondriale Varianten werden nicht unterstützt.';
  if (!CHR.test(v.chr)) return `Chromosom „${v.chr}“ ist ungültig.`;
  if (!Number.isInteger(v.pos) || v.pos < 1) return 'Position muss mindestens 1 sein.';
  if (!/^[ACGT]+$/.test(v.ref) || !/^[ACGT]+$/.test(v.alt)) return 'REF und ALT dürfen nur A, C, G, T enthalten.';
  if (v.ref === v.alt) return 'REF und ALT sind gleich – das ist keine Variante.';
  return null;
}
// Liest c./p.-Angaben. Die p.-Angabe ist nur ein Hinweis aus der Eingabe (csqHinweis);
// sie bestimmt nie die Art der Variante für die Bewertung.
function parseHgvs(q) {
  const s = String(q || '');
  const r = {};
  const g = s.match(/\(([A-Z0-9-]+)\)/) || s.match(/^([A-Z][A-Z0-9-]+):[cpgn]\./);
  if (g && !/^(NM_|NR_|NC_|XM_|ENST|LRG)/.test(g[1])) r.gene = g[1];
  const tx = s.match(/\b((?:NM|NR|XM|ENST)_?\d+(?:\.\d+)?)/); if (tx) r.transcript = tx[1];
  const c = s.match(/c\.[^\s,;)]+/); if (c) r.c = c[0];
  const p = s.match(/p\.\(?[^\s,;]+/); if (p) r.p = p[0].replace(/[()]/g, '');
  const P = r.p || '', Cc = r.c || '';
  let h = null;
  if (/fs/i.test(P)) h = 'frameshift_variant';
  else if (/^p\.(Ter|\*)\d+/.test(P)) h = 'stop_lost';
  else if (/(Ter|\*)$/.test(P)) h = 'stop_gained';
  else if (/^p\.Met1(\?|[A-Z][a-z]{2}|del|ext)/.test(P)) h = 'start_lost';
  else if (/=$/.test(P)) h = 'synonymous_variant';
  else if (new RegExp(`^p\\.(${AA})\\d+(${AA})$`).test(P)) h = MISS;
  else if (/del|ins|dup/.test(P)) h = 'inframe_deletion';
  else if (/c\.-?\d+[+-][12](?!\d)/.test(Cc)) h = 'splice_donor_variant';
  else if (/c\.-?\d+[+-]\d+/.test(Cc)) h = 'intron_variant';
  if (h) r.csqHinweis = h;
  return r;
}
// Eingabe → Anfrage an Ensembl VEP. Kein Rückgriff auf ein früher eingetragenes Gen.
function vepInput(q) {
  q = String(q || '').trim();
  if (!q) return null;
  const v = parseVcf(q);
  if (v && v.fehler) return { kind: 'fehler', fehler: v.fehler };
  if (v) return { kind: 'region', v };
  const rs = q.match(/^rs\d+$/i);
  if (rs) return { kind: 'id', id: rs[0].toLowerCase() };
  const tx = q.match(/^((?:NM|NR|ENST)_?\d+\.\d+)(?:\([A-Za-z0-9-]+\))?:(c\.[^\s,;]+)(?:\s+p\.\(?[^\s,;]+\)?)?$/);
  if (tx) return { kind: 'hgvs', h: `${tx[1]}:${tx[2]}`, transcript: tx[1] };
  if (/^(?:NM|NR|ENST)_?\d+:/.test(q)) return { kind: 'fehler', fehler: 'Transkript bitte mit Versionsnummer angeben, z. B. NM_007294.4:c.181T>G.' };
  const gc = q.match(/^([A-Z][A-Z0-9-]+):(c\.[^\s,;]+)(?:\s+p\.\(?[^\s,;]+\)?)?$/);
  if (gc) return { kind: 'hgvs', h: `${gc[1]}:${gc[2]}`, gene: gc[1] };
  return { kind: 'fehler', fehler: 'Schreibweise nicht erkannt. Bitte z. B. BRCA1:c.181T>G, NM_007294.4:c.181T>G, 17-43106487-A-C oder rs28897672 eingeben.' };
}

// ---------- 2. Allel ----------
const alleleId = a => a ? `${a.chr}-${a.pos}-${a.ref}-${a.alt}` : '';
function parseAlleleId(s) { const p = String(s || '').split('-'); return p.length === 4 ? { chr: p[0], pos: +p[1], ref: p[2], alt: p[3] } : null; }
function kuerze(v) {
  let { chr, pos, ref, alt } = v;
  while (ref.length > 1 && alt.length > 1 && ref.at(-1) === alt.at(-1)) { ref = ref.slice(0, -1); alt = alt.slice(0, -1); }
  while (ref.length > 1 && alt.length > 1 && ref[0] === alt[0]) { ref = ref.slice(1); alt = alt.slice(1); pos++; }
  return { chr, pos, ref, alt };
}
// Braucht für Indels die Referenzsequenz links der Variante: links = Sequenz von fensterStart bis pos-1.
// Ergebnis: {ok, allele, grund}. ok=false, wenn die Fenstergrenze erreicht wurde (Wiederholung länger als das Fenster),
// oder die Referenz nicht zur Eingabe passt.
function normalisiereMitReferenz(v, links, fensterStart) {
  let { chr, pos, ref, alt } = kuerze(v);
  if (ref.length === alt.length) return { ok: true, allele: { chr, pos, ref, alt } };
  if (typeof links !== 'string') return { ok: false, grund: 'Referenzsequenz nicht verfügbar – Indel kann nicht ausgerichtet werden.' };
  let left = links.toUpperCase();
  if (left.length !== pos - fensterStart) return { ok: false, grund: 'Referenzsequenz hat unerwartete Länge.' };
  for (let n = 0; n < 100000; n++) {
    if (ref.length && alt.length && ref.at(-1) === alt.at(-1)) { ref = ref.slice(0, -1); alt = alt.slice(0, -1); continue; }
    if (!ref.length || !alt.length) {
      if (!left.length) {
        if (fensterStart <= 1) return { ok: false, grund: 'Variante am Chromosomenanfang – keine Ausrichtung möglich.' };
        return { ok: false, grund: 'Wiederholung länger als das Prüffenster – eindeutige Ausrichtung nicht belegt.' };
      }
      const b = left.at(-1); left = left.slice(0, -1); ref = b + ref; alt = b + alt; pos--; continue;
    }
    break;
  }
  while (ref.length > 1 && alt.length > 1 && ref[0] === alt[0]) { ref = ref.slice(1); alt = alt.slice(1); pos++; }
  return { ok: true, allele: { chr, pos, ref, alt } };
}

// ---------- 3. Datenquellen ----------
const istZahl = x => typeof x === 'number' && Number.isFinite(x);
const zahl01 = x => { const n = typeof x === 'string' && x.trim() !== '' ? +x : x; return istZahl(n) && n >= 0 && n <= 1 ? n : null; };

function waehleTranskript(v) {
  const t = (v && v.transcript_consequences) || [];
  return t.find(x => x.mane_select) || t.find(x => x.canonical && x.biotype === 'protein_coding') || t.find(x => x.canonical) || t[0] || null;
}
const CSQ_ORDER = ['stop_gained', 'frameshift_variant', 'splice_acceptor_variant', 'splice_donor_variant', 'start_lost', 'stop_lost', 'inframe_deletion', 'inframe_insertion', MISS, 'synonymous_variant', 'intron_variant'];
const CSQ_MAP = { splice_acceptor_variant: 'splice_donor_variant', inframe_insertion: 'inframe_deletion' };

// json = Antwort von /vep/human/* (Array). anfrage = Ergebnis von vepInput.
function werteVepAus(json, anfrage) {
  if (!Array.isArray(json) || !json.length) return { status: 'fehler', hinweis: 'Keine Antwort von Ensembl VEP.' };
  if (json.length > 1) return { status: 'mehrdeutig', hinweis: 'Die Eingabe ergibt mehrere Varianten. Bitte die genomische Position angeben.' };
  const v = json[0];
  const vcf = String(v.vcf_string || '');
  if (!vcf || /,/.test(vcf)) return { status: 'mehrdeutig', hinweis: 'Mehrere mögliche Allele (z. B. multiallelische rsID). Bitte die Position angeben, z. B. 17-43082453-A-G.' };
  const allele = parseAlleleId(vcf);
  if (!allele || pruefeAllel(allele)) return { status: 'fehler', hinweis: 'VEP lieferte keine gültige genomische Position.' };
  const t = waehleTranskript(v);
  if (!t) return { status: 'teil', allele, hinweis: 'Kein Transkript in der VEP-Antwort.' };
  const terms = t.consequence_terms || [v.most_severe_consequence];
  const c = CSQ_ORDER.find(o => terms.includes(o));
  const enst = t.hgvsc ? t.hgvsc.split(':')[0] : (t.transcript_id || '');
  const r = {
    status: 'ok', allele,
    gene: t.gene_symbol || '',
    transcript: t.mane_select || enst,
    ensembl: enst,
    mane: !!t.mane_select,
    hgvsc: t.hgvsc ? (t.hgvsc.split(':')[1] || t.hgvsc) : '',
    hgvsp: t.hgvsp ? decodeURIComponent(t.hgvsp.split(':')[1] || t.hgvsp) : '',
    csq: c ? (CSQ_MAP[c] || c) : 'other',
    variantAllel: t.variant_allele || null,
    hinweise: []
  };
  // Eingegebenes Transkript gegen ausgewertetes prüfen (inkl. Version)
  if (anfrage && anfrage.transcript && anfrage.transcript !== r.transcript && anfrage.transcript !== r.ensembl) {
    r.hinweise.push(`Eingegebenes Transkript ${anfrage.transcript} ≠ ausgewertetes Transkript ${r.transcript}. Gen, HGVS, Art und Scores beziehen sich auf ${r.transcript}.`);
    r.txAbweichung = anfrage.transcript;
  }
  // REVEL: nur das direkte Feld, Bereich 0–1
  r.revel = zahl01(t.revel);
  // AlphaMissense (nur Information)
  r.am = t.alphamissense ? zahl01(t.alphamissense.am_pathogenicity) : null;
  // SpliceAI: nur wenn alle vier Δ-Werte gültige Zahlen sind
  const sp = t.spliceai || t.SpliceAI;
  r.sai = null; r.saiTeile = null;
  if (sp && typeof sp === 'object') {
    const k = ['DS_AG', 'DS_AL', 'DS_DG', 'DS_DL'], w = k.map(x => zahl01(sp[x]));
    if (w.every(x => x !== null)) { r.sai = Math.max(...w); r.saiTeile = Object.fromEntries(k.map((x, i) => [x, w[i]])); }
    else r.hinweise.push('SpliceAI unvollständig – nicht gewertet.');
  }
  r.clinvar = werteClinvarAus(v.colocated_variants, r.variantAllel);
  return r;
}
// ClinVar-Angaben aus VEP: nur für genau das ALT-Allel (clin_sig_allele), sonst „nicht zuordenbar“
function werteClinvarAus(colocated, alt) {
  const eintraege = [];
  let unklar = false;
  for (const cv of colocated || []) {
    if (!/^rs\d+$/.test(cv.id || '')) continue;
    const vcv = ((cv.var_synonyms && cv.var_synonyms.ClinVar) || []).filter(x => /^VCV/.test(x));
    if (!cv.clin_sig && !cv.clin_sig_allele) continue;
    if (!cv.clin_sig_allele || !alt) { unklar = true; continue; }
    const sig = String(cv.clin_sig_allele).split(';').map(x => x.split(':')).filter(([a]) => a === alt).map(([, s]) => s);
    if (sig.length) eintraege.push({ rsid: cv.id, einstufung: [...new Set(sig)].join(', '), vcvKandidaten: vcv });
  }
  if (eintraege.length) return { status: 'ok', eintraege, hinweis: 'Aus Ensembl VEP, nur für dieses ALT-Allel. Erkrankung, Reviewstatus und Datum in ClinVar prüfen. Nur Information, kein Kriterium.' };
  if (unklar) return { status: 'teil', eintraege: [], hinweis: 'ClinVar-Angaben am Ort vorhanden, aber keinem Allel eindeutig zuordenbar – nicht übernommen.' };
  return { status: 'nicht_gefunden', eintraege: [], hinweis: 'Kein ClinVar-Eintrag für dieses Allel in der VEP-Antwort.' };
}

// ---------- ClinVar direkt bei NCBI (E-utilities), Rückfall wenn VEP nichts liefert ----------
// Gesendet werden nur Variantenbezeichnungen (Gen/Transkript + c.) bzw. die GRCh38-Position.
// Zugeordnet wird ausschließlich über die kanonische SPDI von ClinVar = gleiches Allel.
const NC38 = { '1': 'NC_000001.11', '2': 'NC_000002.12', '3': 'NC_000003.12', '4': 'NC_000004.12', '5': 'NC_000005.10', '6': 'NC_000006.12', '7': 'NC_000007.14', '8': 'NC_000008.11', '9': 'NC_000009.12', '10': 'NC_000010.11', '11': 'NC_000011.10', '12': 'NC_000012.12', '13': 'NC_000013.11', '14': 'NC_000014.9', '15': 'NC_000015.10', '16': 'NC_000016.10', '17': 'NC_000017.11', '18': 'NC_000018.10', '19': 'NC_000019.10', '20': 'NC_000020.11', '21': 'NC_000021.9', '22': 'NC_000022.11', X: 'NC_000023.11', Y: 'NC_000024.10', MT: 'NC_012920.1' };
const CHR38 = Object.fromEntries(Object.entries(NC38).map(([k, v]) => [v, k]));
// Einheitliche Form {chr, start0, del, ins}: erst gemeinsames Ende, dann gemeinsamen Anfang kürzen (linksbündig)
function trimmeAllel(chr, start0, del, ins) {
  while (del.length && ins.length && del.at(-1) === ins.at(-1)) { del = del.slice(0, -1); ins = ins.slice(0, -1); }
  while (del.length && ins.length && del[0] === ins[0]) { del = del.slice(1); ins = ins.slice(1); start0++; }
  return `${chr}:${start0}:${del}:${ins}`;
}
function spdiSchluessel(spdi) {
  const m = String(spdi || '').match(/^(NC_\d+\.\d+):(\d+):([ACGTN]*):([ACGTN]*)$/i);
  if (!m || !CHR38[m[1]]) return null;
  return trimmeAllel(CHR38[m[1]], +m[2], m[3].toUpperCase(), m[4].toUpperCase());
}
const allelSchluessel = a => a ? trimmeAllel(String(a.chr).replace(/^chr/i, '').toUpperCase().replace(/^M$/, 'MT'), a.pos - 1, a.ref.toUpperCase(), a.alt.toUpperCase()) : null;

// Suchbegriffe in sinnvoller Reihenfolge: eingegebener Name, Name laut VEP, GRCh38-Position.
function clinvarSuchbegriffe(eingabe, identitaet) {
  const t = [], add = x => { if (x && !t.includes(x)) t.push(x); };
  const inp = vepInput(eingabe);
  if (inp && inp.kind === 'hgvs') {
    const c = inp.h.split(':')[1];
    if (inp.gene) add(`${inp.gene}[gene] AND ${c}[varname]`);
    if (inp.transcript) { add(`${inp.transcript}:${c}`); add(`${inp.transcript.replace(/\.\d+$/, '')}:${c}`); }
  }
  if (inp && inp.kind === 'id') add(inp.id);
  if (identitaet && identitaet.allele) {
    if (identitaet.gene && /^c\./.test(identitaet.hgvsc || '')) add(`${identitaet.gene}[gene] AND ${identitaet.hgvsc}[varname]`);
    const a = identitaet.allele, snv = a.ref.length === 1 && a.alt.length === 1;
    add(snv ? `${a.chr}[chr] AND ${a.pos}[chrpos38]` : `${a.chr}[chr] AND ${a.pos}:${a.pos + Math.max(a.ref.length, a.alt.length) + 10}[chrpos38]`);
  }
  return t;
}
const CV_TITEL = /^(N[MR]_\d+)(?:\.(\d+))?\(([^)]+)\):(c\.\S+)/;
function cvEintrag(x) {
  const gc = x.germline_classification || x.clinical_significance || {};
  return {
    vcv: x.accession || '', version: x.accession_version || '', titel: x.title || '',
    einstufung: gc.description || 'ohne Keimbahn-Einstufung', review: gc.review_status || '',
    datum: String(gc.last_evaluated || '').slice(0, 10).replace(/\//g, '-'),
    erkrankungen: (gc.trait_set || []).map(t => t.trait_name).filter(Boolean).slice(0, 3),
    vcvKandidaten: x.accession ? [x.accession] : []
  };
}
// json = Antwort von esummary (db=clinvar). allele = bestätigtes GRCh38-Allel oder null.
// Ohne Allel nur Kandidaten mit genau dieser Bezeichnung (nicht übernommen, nur angezeigt).
function werteClinvarNcbiAus(json, allele, eingabe) {
  const res = json && json.result;
  if (!res || !Array.isArray(res.uids)) return { status: 'fehler', eintraege: [], hinweis: 'ClinVar (NCBI) antwortete nicht verwertbar.' };
  const recs = res.uids.map(u => res[u]).filter(x => x && !x.error);
  const quelle = 'NCBI ClinVar (E-utilities)';
  if (allele) {
    const soll = allelSchluessel(allele);
    const treffer = recs.filter(x => (x.variation_set || []).length === 1 && spdiSchluessel(x.variation_set[0].canonical_spdi) === soll).map(cvEintrag);
    const andere = recs.length - treffer.length;
    if (treffer.length === 1) return { status: 'ok', quelle, eintraege: treffer, andere, hinweis: `Direkt bei ClinVar gefunden (gleiches Allel ${alleleId(allele)}). Erkrankung, Reviewstatus und Datum prüfen. Nur Information, kein Kriterium.` };
    if (treffer.length > 1) return { status: 'mehrdeutig', quelle, eintraege: treffer, andere, hinweis: `${treffer.length} ClinVar-Einträge für dasselbe Allel – alle angezeigt, keiner ausgewählt. Bitte in ClinVar prüfen.` };
    return { status: 'nicht_gefunden', quelle, eintraege: [], andere, hinweis: andere ? `ClinVar kennt ${andere} ähnlich benannte Einträge, aber keinen für genau dieses Allel – nicht übernommen.` : 'Kein ClinVar-Eintrag für dieses Allel gefunden.' };
  }
  const inp = vepInput(eingabe);
  if (!inp || inp.kind !== 'hgvs') return { status: 'nicht_gefunden', quelle, eintraege: [], hinweis: 'Ohne bestätigte Variante keine ClinVar-Zuordnung.' };
  const c = inp.h.split(':')[1], tx = inp.transcript ? inp.transcript.replace(/\.\d+$/, '') : null;
  const kand = recs.filter(x => {
    const m = String(x.title || '').match(CV_TITEL);
    return m && m[4] === c && (tx ? m[1] === tx : m[3] === inp.gene) && (x.variation_set || []).length === 1;
  }).map(cvEintrag);
  return kand.length
    ? { status: 'teil', quelle, eintraege: [], kandidaten: kand, hinweis: `Variante nicht bestätigt: ${kand.length === 1 ? 'ein ClinVar-Eintrag trägt' : kand.length + ' ClinVar-Einträge tragen'} dieselbe Bezeichnung. Nur angezeigt, nicht zugeordnet – Allel und Transkript in ClinVar prüfen.` }
    : { status: 'nicht_gefunden', quelle, eintraege: [], hinweis: 'Variante nicht bestätigt und kein ClinVar-Eintrag mit genau dieser Bezeichnung.' };
}
// Kurzer Text für einen ClinVar-Eintrag (VEP- oder NCBI-Herkunft)
function clinvarText(x) {
  const id = x.vcv ? x.vcv.replace(/^VCV0*/, 'VCV ') : x.rsid;
  return `${x.einstufung} (${[id, x.review, x.datum].filter(Boolean).join(', ')})`;
}

// res = {status(HTTP), json}; erwartet = normalisierte Allel-ID
function werteGnomadAus(res, erwartet) {
  const j = res && res.json;
  if (!res || res.status !== 200 || !j) return { status: 'fehler', hinweis: `gnomAD antwortete nicht verwertbar (HTTP ${res ? res.status : '–'}).` };
  const v = j.data && j.data.variant;
  if (v) {
    if (v.variant_id !== erwartet) return { status: 'fehler', hinweis: `gnomAD lieferte ein anderes Allel (${v.variant_id}) als angefragt (${erwartet}) – nicht übernommen.` };
    const part = v.joint;
    const r = { status: 'ok', variantId: v.variant_id, hinweise: [], datensatz: 'gnomAD v4.1 joint (Exome + Genome)' };
    if (!part) { r.status = 'teil'; r.hinweise.push('Keine kombinierten Exom-/Genomdaten – Häufigkeit nicht ausgewertet.'); r.af = null; r.faf = null; r.hom = null; return r; }
    r.ac = istZahl(part.ac) ? part.ac : null; r.an = istZahl(part.an) ? part.an : null;
    let best = null;
    for (const p of part.populations || []) {
      if (!GRP.includes(p.id) || !istZahl(p.an) || p.an <= 0 || !istZahl(p.ac)) continue;
      const f = p.ac / p.an;
      if (!best || f > best.af) best = { id: p.id, ac: p.ac, an: p.an, af: f };
    }
    r.grpmax = best; r.af = best ? best.af : null;
    if (!best) { r.status = 'teil'; r.hinweise.push('Keine auswertbare Populationsgruppe (AN = 0 oder fehlend).'); }
    const faf = part.faf95 && part.faf95.popmax;
    r.faf = istZahl(faf) ? faf : null;
    r.fafPop = part.faf95 && part.faf95.popmax_population || null;
    const fp = (part.populations || []).find(p => p.id === r.fafPop);
    r.fafAN = fp && istZahl(fp.an) ? fp.an : null;
    r.hom = istZahl(part.homozygote_count) ? part.homozygote_count : null;
    if (r.hom === null) r.hinweise.push('Homozygotenzahl nicht geliefert.');
    // Qualitätsfilter und Hinweise von gnomAD (z. B. AC0, AS_VQSR, LCR)
    const fl = Array.isArray(v.flags) ? v.flags : [], fe = (v.exome && v.exome.filters) || [], fg = (v.genome && v.genome.filters) || [];
    r.filter = { flags: fl, exome: fe, genome: fg, geprueft: Array.isArray(v.flags) || !!(v.exome && v.exome.filters) || !!(v.genome && v.genome.filters) };
    if (fe.length || fg.length || fl.length) r.hinweise.push(`gnomAD-Filter/Hinweise: ${[...fe.map(x => 'Exom ' + x), ...fg.map(x => 'Genom ' + x), ...fl].join(', ')}.`);
    if (r.faf !== null && r.af !== null && r.faf > r.af * 1.0001) r.hinweise.push('FAF95 ist größer als die höchste Gruppenfrequenz – Werte widersprüchlich.');
    return r;
  }
  const errs = (j.errors || []).map(e => e && e.message);
  if (errs.length === 1 && /^Variant not found$/i.test(errs[0]) && j.data && j.data.variant === null)
    return { status: 'nicht_gefunden', variantId: erwartet, hinweis: `${erwartet} ist in gnomAD v4 nicht enthalten.` };
  return { status: 'fehler', hinweis: 'gnomAD: ' + (errs.filter(Boolean).join('; ') || 'unerwartete Antwort') };
}
// Abdeckung: json von region{coverage{exome{pos mean median over_20} genome{...}}}
function werteAbdeckungAus(json, pos) {
  const cov = json && json.data && json.data.region && json.data.region.coverage;
  if (!cov) return null;
  const nahe = arr => { let b = null; for (const x of arr || []) if (istZahl(x.pos) && x.pos <= pos && (!b || x.pos > b.pos)) b = x; return b && istZahl(b.mean) ? { mean: b.mean, median: b.median, over20: b.over_20 } : null; };
  const r = { exome: nahe(cov.exome), genome: nahe(cov.genome) };
  return r.exome || r.genome ? r : null;
}

// ---------- Fall ----------
// Ein Fall gehört zu genau einer Eingabe. Jede Änderung der Eingabe erzeugt einen neuen Fall.
function neuerFall(input, rev) {
  return {
    rev: rev || 0,
    input: String(input || '').trim(),
    modus: 'fall',                      // 'fall' | 'beispiel'
    status: 'entwurf',                  // 'entwurf' | 'bestaetigt'
    identitaet: null,                   // {assembly, allele, alleleId, transcript, ensembl, gene, hgvsc, hgvsp, csq}
    kontext: { erkrankung: '', inh: '', vcepAus: false },
    src: {
      vep: { status: 'offen' }, gnomad: { status: 'offen' }, clinvar: { status: 'offen' }
    },
    werte: {},                          // name → {v, src:'vep'|'gnomad'|'manuell'|'eingabe'|'beispiel'}
    grenzen: { ba1: { v: STANDARD.ba1, src: 'standard' }, bs1: { v: null, src: null } },
    entscheidungen: {},                 // id → {lvl:'off'|'P'|'M'|'S'|'VS'|'SA', why:''}
    pvs1: {},                           // Antworten im PVS1-Entscheidungsbaum: Knoten-ID → Antwort
    vcep: null,                         // Kopie des genspezifischen Profils (ClinGen VCEP) oder null
    konfliktNotizen: {},                // Konflikt-ID → Begründung
    notiz: ''
  };
}
const wert = (f, k) => f.werte[k] ? f.werte[k].v : null;
const quelle = (f, k) => f.werte[k] ? f.werte[k].src : null;
// Für die Fragenanzeige (passt die Frage zur Variante?)
function sicht(f) { return { csq: wert(f, 'csq') || '', inh: f.kontext.inh }; }

// ---------- 4. Evidenz ----------
// Ergebnis: vorschlaege (werden vorausgewählt, erzeugen Punkte, solange nicht überstimmt) und
// beobachtungen (nur Anzeige, keine Punkte).
function regeln(f) {
  const vor = {}, beo = [];
  const B = (id, text) => beo.push({ id, text });
  const bestaetigt = f.status === 'bestaetigt' || f.modus === 'beispiel';
  const csq = wert(f, 'csq'), csqSrc = quelle(f, 'csq');
  const gn = f.src.gnomad || {};
  const afSrc = quelle(f, 'af'), fafSrc = quelle(f, 'faf');
  const af = wert(f, 'af'), faf = wert(f, 'faf'), hom = wert(f, 'hom');
  const freqAusGnomad = (fafSrc === 'gnomad' || afSrc === 'gnomad') && gn.status === 'ok';

  // --- Häufigkeit ---
  const fv = faf !== null ? faf : af, fl = faf !== null ? 'FAF95' : 'höchste Gruppenfrequenz';
  const gw = grenzwerte(f), gq = x => x.src === 'manuell' ? ' (Grenzwert manuell gesetzt)' : x.src === 'vcep' ? ` (Grenzwert laut ${x.name})` : '';
  const ba1 = gw.ba1.v;
  const ausnahme = f.identitaet ? ba1Ausnahme(f.identitaet.alleleId) : null;
  if (fv !== null && ba1 !== null && fv > ba1) {
    const an = faf !== null ? gn.fafAN : (gn.grpmax && gn.grpmax.an);
    if (ausnahme) B('BA1', `${fl} ${fmt(fv)} > ${ba1}, aber das Allel steht auf der BA1-Ausnahmeliste (${ausnahme.gen} ${ausnahme.hgvs}; ${BA1_AUSNAHMEN.quelle}). BA1 wird nicht angewendet.`);
    else if (!freqAusGnomad || !bestaetigt) B('BA1', `${fl} ${fmt(fv)} > ${ba1} – Wert nicht aus einem bestätigten gnomAD-Abruf. BA1 bitte selbst prüfen (Population, Kennzahl, mindestens ${STANDARD.ba1MinAN} Allele).`);
    else if (gn.filter && (gn.filter.exome.length || gn.filter.genome.length || gn.filter.flags.length)) B('BA1', `${fl} ${fmt(fv)} > ${ba1}, aber gnomAD meldet Filter/Hinweise (${[...gn.filter.exome, ...gn.filter.genome, ...gn.filter.flags].join(', ')}). BA1 bitte selbst prüfen.`);
    else if (!istZahl(an) || an < STANDARD.ba1MinAN) B('BA1', `${fl} ${fmt(fv)} > ${ba1}, aber Allelzahl der Gruppe ${an ?? 'unbekannt'} < ${STANDARD.ba1MinAN}. BA1 nicht automatisch.`);
    else vor.BA1 = { lvl: 'SA', why: `${fl} ${fmt(fv)} > ${ba1}${gq(gw.ba1)} (gnomAD, ${an} Allele in der Gruppe)`, quelle: 'gnomad' };
  }
  const bs1 = gw.bs1.v;
  if (!vor.BA1 && fv !== null) {
    if (bs1 === null) { if (fv > 0) B('BS1', `${fl} ${fmt(fv)}. BS1 braucht einen krankheitsspezifischen Grenzwert (unter „Weitere Angaben“) – ohne ihn kein BS1-Vorschlag.`); }
    else if (fv > bs1) {
      if (freqAusGnomad && bestaetigt && gw.bs1.src === 'vcep') vor.BS1 = { lvl: 'S', why: `${fl} ${fmt(fv)} > ${bs1}${gq(gw.bs1)}`, quelle: 'gnomad' };
      else if (freqAusGnomad && bestaetigt && f.kontext.erkrankung) vor.BS1 = { lvl: 'S', why: `${fl} ${fmt(fv)} > ${bs1} (Grenzwert für „${f.kontext.erkrankung}“, manuell gesetzt)`, quelle: 'gnomad' };
      else B('BS1', `${fl} ${fmt(fv)} > ${bs1} – für einen Vorschlag braucht es bestätigte gnomAD-Daten und die Angabe der Erkrankung.`);
    }
  }
  const pm2 = gw.pm2.v, pm2T = prozent(pm2), pm2Q = gw.pm2.src === 'vcep' ? gw.pm2.name : FESTLEGUNG;
  if (gn.status === 'nicht_gefunden') {
    const cov = gn.abdeckung;
    const c = cov ? [cov.exome && `Exom Ø ${cov.exome.mean.toFixed(0)}×`, cov.genome && `Genom Ø ${cov.genome.mean.toFixed(0)}×`].filter(Boolean).join(', ') : 'Abdeckung nicht abrufbar';
    if (bestaetigt && cov) {
      vor.PM2 = { lvl: 'P', why: `Fehlt in gnomAD v4 (exakte Abfrage, ${c}); ${pm2 === 0 ? 'Vorgabe: fehlt in gnomAD' : 'Grenzwert unter ' + pm2T} (${pm2Q})`, quelle: 'gnomad' };
      B('PM2', 'Eine Mindestabdeckung für PM2 ist noch nicht festgelegt. Abdeckung an der Position bitte selbst prüfen.');
    } else B('PM2', `Fehlt in gnomAD v4 (exakte Abfrage, ${c}). ${cov ? 'Variante noch nicht bestätigt' : 'Ohne Abdeckungsdaten'} kein automatischer PM2-Vorschlag – bitte selbst entscheiden.`);
  } else if (gn.status === 'fehler' || gn.status === 'teil') {
    B('PM2', 'gnomAD-Daten fehlen oder sind unvollständig – daraus folgt kein PM2.');
  } else if (af !== null && afSrc === 'gnomad' && gn.status === 'ok' && af < pm2) {
    if (bestaetigt) vor.PM2 = { lvl: 'P', why: `Höchste Gruppenfrequenz ${fmt(af)} unter ${pm2T} (${pm2Q})`, quelle: 'gnomad' };
    else B('PM2', `Höchste Gruppenfrequenz ${fmt(af)} unter ${pm2T}, Variante aber noch nicht bestätigt.`);
  } else if (af !== null && f.kontext.inh === 'AR' && af <= 0.0001 && afSrc === 'gnomad') {
    B('PM2', `Rezessiv, höchste Gruppenfrequenz ${fmt(af)}${pm2 === 0 ? '' : ' (über ' + pm2T + ')'}. PM2 unterstützend möglich – Schwelle krankheitsspezifisch prüfen.`);
  } else if (afSrc === 'manuell' && af === 0) {
    B('PM2', 'Häufigkeit 0 manuell eingetragen – kein belegtes Nichtvorkommen, daher kein PM2-Vorschlag.');
  } else if (afSrc === 'manuell' && af !== null && af < pm2) {
    B('PM2', `Häufigkeit ${fmt(af)} manuell eingetragen, unter ${pm2T}. PM2 bitte selbst prüfen.`);
  }
  if (faf !== null && af !== null && faf > af * 1.0001) B('BA1', `FAF95 (${fmt(faf)}) ist größer als die höchste Gruppenfrequenz (${fmt(af)}) – bitte Werte prüfen.`);
  if (istZahl(hom) && hom > 0) B('BS2', `${hom} Homozygote in gnomAD. BS2 nur, wenn gesunder Phänotyp im relevanten Alter und vollständige Penetranz belegt sind.`);

  // --- Art der Variante ---
  const lof = LOF.includes(csq);
  if (lof) {
    if (csqSrc === 'vep' || f.modus === 'beispiel') {
      const r = pvs1Baum(csq, f.pvs1);
      if (r.lvl && r.lvl !== 'off') vor.PVS1 = { lvl: r.lvl, why: `Entscheidungsbaum (Abou Tayoun 2018): ${pvs1Pfad(r)}`, quelle: 'pvs1-baum' };
      else if (r.lvl === 'off') B('PVS1', `Laut Entscheidungsbaum nicht anwendbar: ${pvs1Pfad(r)}`);
      else B('PVS1', `Nullvariante laut VEP. Für einen PVS1-Vorschlag die Fragen des Entscheidungsbaums beantworten (${r.schritte.length ? 'weiter bei: ' + PVS1_BAUM[r.offen].frage : 'Abou Tayoun 2018'}).`);
    }
    else B('PVS1', 'Art der Variante stammt aus der Eingabe, nicht aus dem Datenabruf. PVS1 erst nach Bestätigung der Konsequenz prüfen.');
  }
  if (INFR.includes(csq)) B('PM4', 'Proteinlänge verändert. PM4 nur außerhalb von Repeat-Regionen und nicht zusammen mit PVS1 – bitte selbst prüfen.');
  const hint = f.werte.csqHinweis;
  if (hint && hint.v && csq && csqSrc === 'vep' && hint.v !== csq) B('Art', `Die Eingabe deutet auf „${csqName(hint.v)}“, VEP ermittelt „${csqName(csq)}“. Gewertet wird nur die Angabe aus VEP.`);

  // --- Vorhersagen ---
  const revel = wert(f, 'revel'), sai = wert(f, 'sai');
  const qs = k => quelle(f, k) === 'manuell' ? ' (manuell eingetragen)' : '';
  let pp3 = null, bp4 = null;
  if (csq === MISS && revel !== null) {
    const r = revel;
    if (r >= 0.932) pp3 = { lvl: 'S', why: `REVEL ${r} ≥ 0,932${qs('revel')}` }; else if (r >= 0.773) pp3 = { lvl: 'M', why: `REVEL ${r} ≥ 0,773${qs('revel')}` }; else if (r >= 0.644) pp3 = { lvl: 'P', why: `REVEL ${r} ≥ 0,644${qs('revel')}` };
    else if (r <= 0.016) bp4 = { lvl: 'S', why: `REVEL ${r} ≤ 0,016${qs('revel')}` }; else if (r <= 0.183) bp4 = { lvl: 'M', why: `REVEL ${r} ≤ 0,183${qs('revel')}` }; else if (r <= 0.290) bp4 = { lvl: 'P', why: `REVEL ${r} ≤ 0,290${qs('revel')}` };
    else B('PP3', `REVEL ${r} liegt zwischen 0,290 und 0,644 – weder PP3 noch BP4.`);
  } else if (revel !== null && csq && csq !== MISS) B('PP3', 'REVEL ist nur für Missense kalibriert und wird hier nicht gewertet.');
  if (sai !== null && csq && !lof) {
    if (sai >= 0.2) {
      if (bp4) { B('BP4', `REVEL spricht für BP4, SpliceAI ${sai} ≥ 0,2 für einen Spleißeffekt – widersprüchlich, keines von beiden wird vorgeschlagen.`); bp4 = null; }
      else if (pp3) pp3.why += `; SpliceAI ${sai}${qs('sai')}`;
      else pp3 = { lvl: 'P', why: `SpliceAI ${sai} ≥ 0,2 (Spleißeffekt)${qs('sai')}` };
    } else if (sai <= 0.1) {
      if (['synonymous_variant', 'intron_variant'].includes(csq)) vor.BP7 = { lvl: 'P', why: `SpliceAI ${sai} ≤ 0,1${qs('sai')} – Konservierung prüfen`, quelle: quelle(f, 'sai') };
      else if (bp4) bp4.why += `; SpliceAI ${sai} ≤ 0,1`;
      else if (csq !== MISS && !INFR.includes(csq) && csq !== 'other') bp4 = { lvl: 'P', why: `SpliceAI ${sai} ≤ 0,1${qs('sai')}` };
    }
  }
  if (pp3) vor.PP3 = { ...pp3, quelle: quelle(f, 'revel') || quelle(f, 'sai') };
  if (bp4) vor.BP4 = { ...bp4, quelle: quelle(f, 'revel') || quelle(f, 'sai') };

  // --- Genspezifisches Profil: nur Stärken vorschlagen, die das VCEP vorsieht ---
  for (const [id, s] of Object.entries(vor)) {
    const r = vcepRegel(f, id); if (!r || !r.erlaubt) continue;
    const pn = profilName(r.profil);
    if (!r.erlaubt.length) { delete vor[id]; B(id, `Laut ${pn} nicht anwendbar. Vorschlag ${LV[s.lvl]} entfällt (${s.why}).`); continue; }
    if (r.erlaubt.includes(s.lvl)) continue;
    const kleiner = r.erlaubt.filter(l => RANG[l] && RANG[s.lvl] && RANG[l] <= RANG[s.lvl]).sort((a, b) => RANG[b] - RANG[a])[0];
    if (kleiner) vor[id] = { ...s, lvl: kleiner, why: `${s.why}; auf ${LV[kleiner]} begrenzt (${pn})` };
    else { delete vor[id]; B(id, `Vorschlag ${LV[s.lvl]} ist laut ${pn} nicht vorgesehen (dort: ${r.erlaubt.map(l => LV[l]).join(', ')}). Bitte selbst prüfen.`); }
  }
  return { vorschlaege: vor, beobachtungen: beo };
}

// Wirksame Kriterien: Entscheidung der Fachperson vor Vorschlag
function wirksam(f, vor) {
  const e = {};
  for (const c of CRIT) {
    const m = f.entscheidungen[c.id];
    const v = m && m.lvl !== undefined ? m.lvl : (vor[c.id] ? vor[c.id].lvl : '');
    if (v && v !== 'off') e[c.id] = v;
  }
  return e;
}

// ---------- 5. Bewerten ----------
const KONFLIKTE = [
  { id: 'PVS1+PM4', k: ['PVS1', 'PM4'], art: 'exklusiv', text: 'PVS1 und PM4 schließen sich aus (dieselbe Längenänderung).' },
  { id: 'PP3+BP4', k: ['PP3', 'BP4'], art: 'exklusiv', text: 'PP3 und BP4 widersprechen sich.' },
  { id: 'PM2+BA1', k: ['PM2', 'BA1'], art: 'exklusiv', text: 'PM2 (selten/fehlend) und BA1 (häufig) widersprechen sich.' },
  { id: 'PM2+BS1', k: ['PM2', 'BS1'], art: 'exklusiv', text: 'PM2 (selten/fehlend) und BS1 (zu häufig) widersprechen sich.' },
  { id: 'PVS1+PP3', k: ['PVS1', 'PP3'], art: 'abhaengig', text: 'PVS1 und PP3 können denselben Effekt doppelt werten. Beide nur mit Begründung (unabhängige Evidenz).' },
  { id: 'PS2+PM6', k: ['PS2', 'PM6'], art: 'abhaengig', text: 'PS2 und PM6 nur zusammen, wenn es verschiedene de-novo-Fälle sind (ClinGen-Punkte zusammenfassen).' },
  { id: 'PS3+BS3', k: ['PS3', 'BS3'], art: 'abhaengig', text: 'PS3 und BS3 zugleich: nur bei verschiedenen Assays mit begründeter Gewichtung.' },
  { id: 'PS1+PM5', k: ['PS1', 'PM5'], art: 'abhaengig', text: 'PS1 und PM5 für dieselbe Referenzvariante nicht doppelt werten.' }
];
function konflikte(e, f) {
  const out = [];
  for (const k of KONFLIKTE) if (k.k.every(id => e[id])) {
    const b = (f.konfliktNotizen[k.id] || '').trim();
    out.push({ id: k.id, kriterien: k.k, art: k.art, text: k.text, begruendung: b, geloest: k.art === 'abhaengig' && b.length >= 5 });
  }
  // BA1 zusammen mit pathogener Evidenz
  if (e.BA1) { const pat = Object.keys(e).filter(id => C(id).side === 'P'); if (pat.length) out.push({ id: 'BA1+P', kriterien: ['BA1', ...pat], art: 'exklusiv', text: 'BA1 (alleinstehend benigne) zusammen mit pathogener Evidenz – bitte klären.', begruendung: '', geloest: false }); }
  return out;
}
const KLASSEN = { P: 'Pathogen', LP: 'Wahrscheinlich pathogen', VUS: 'VUS', LB: 'Wahrscheinlich benigne', B: 'Benigne' };
function klasseAusPunkten(p) { return p >= 10 ? 'P' : p >= 6 ? 'LP' : p >= 0 ? 'VUS' : p >= -6 ? 'LB' : 'B'; }
function punkte(e) {
  const posten = []; let roh = 0;
  for (const [id, l] of Object.entries(e)) { if (l === 'SA') { posten.push({ id, lvl: l, pkt: null }); continue; } const p = (C(id).side === 'P' ? 1 : -1) * (PTS[l] || 0); roh += p; posten.push({ id, lvl: l, pkt: p }); }
  const korrekturen = [];
  if (e.PP3 && e.PM1) { const s = PTS[e.PP3] + PTS[e.PM1]; if (s > 4) korrekturen.push({ text: 'PP3 + PM1 zusammen höchstens 4 Punkte (Pejaver 2022)', pkt: -(s - 4) }); }
  const p = roh + korrekturen.reduce((a, k) => a + k.pkt, 0);
  const ba1 = !!e.BA1;
  return { roh, p, posten, korrekturen, ba1, klasse: ba1 ? 'B' : klasseAusPunkten(p) };
}
// Richards 2015, Tabelle 5. Widersprüchliche Evidenz → VUS.
function regeln2015(e) {
  const n = { VS: 0, S: 0, M: 0, P: 0 }, b = { SA: 0, S: 0, P: 0 }, hinweise = [];
  for (const [id, l] of Object.entries(e)) {
    if (C(id).side === 'P') n[l]++;
    else if (l === 'SA') b.SA++;
    else if (l === 'S') b.S++;
    else if (l === 'P') b.P++;
    else hinweise.push(`${id} ${LV[l]}: benigne Stärke „${LV[l]}“ gibt es in Tabelle 5 nicht – für den Vergleich nicht übersetzt.`);
  }
  let pat = null;
  if (n.VS >= 1 && (n.S >= 1 || n.M >= 2 || (n.M === 1 && n.P === 1) || n.P >= 2)) pat = 'P';
  else if (n.S >= 2) pat = 'P';
  else if (n.S === 1 && (n.M >= 3 || (n.M === 2 && n.P >= 2) || (n.M === 1 && n.P >= 4))) pat = 'P';
  else if ((n.VS === 1 && n.M === 1) || (n.S === 1 && n.M >= 1) || (n.S === 1 && n.P >= 2) || n.M >= 3 || (n.M === 2 && n.P >= 2) || (n.M === 1 && n.P >= 4)) pat = 'LP';
  let ben = null; if (b.SA >= 1 || b.S >= 2) ben = 'B'; else if ((b.S === 1 && b.P >= 1) || b.P >= 2) ben = 'LB';
  const patStark = n.VS + n.S > 0;
  // Widerspruch: beide Seiten erreichen eine Klasse, oder eine Seite erreicht eine Klasse und die andere hat starke Evidenz.
  // (Auslegung von „criteria for benign and pathogenic are contradictory“ – fachlich zu bestätigen.)
  let id;
  if ((pat && ben) || (pat && (b.SA + b.S) > 0) || (ben && patStark)) { id = 'VUS'; hinweise.push('Pathogene und benigne Evidenz widersprechen sich (Tabelle 5: VUS). Bitte klären, welche Kriterien tatsächlich gelten.'); return { id, label: 'VUS (widersprüchlich)', widerspruch: true, hinweise }; }
  id = pat || ben || 'VUS';
  return { id, label: KLASSEN[id], widerspruch: false, hinweise };
}

// Gesamtbewertung. status 'ausstehend' = keine Klasse ausgeben (mit Gründen), 'berechnet' = Klasse vorhanden.
function bewerten(f) {
  const { vorschlaege, beobachtungen } = regeln(f);
  const e = wirksam(f, vorschlaege);
  const hinweise = [];
  // Festlegung der Fachperson: bei mindestens zwei benignen Kriterien wird PM2 nicht gewertet (mit Vermerk)
  const benigne = Object.keys(e).filter(id => C(id).side === 'B');
  if (e.PM2 && benigne.length >= STANDARD.pm2Benigne) {
    delete e.PM2;
    const t = `PM2 nicht gewertet, weil ${benigne.length} benigne Kriterien zutreffen (${benigne.join(', ')}; ${FESTLEGUNG}).`;
    beobachtungen.push({ id: 'PM2', text: t }); hinweise.push(t);
  }
  const kon = konflikte(e, f);
  const pk = punkte(e);
  const r15 = regeln2015(e);
  const sperren = [];
  if (!f.input) sperren.push('Noch keine Variante eingegeben.');
  else if (f.modus !== 'beispiel' && f.status !== 'bestaetigt') sperren.push('Variante noch nicht über „Variante auflösen“ bestätigt (Allel, Transkript).');
  if (f.input && !f.kontext.inh) sperren.push('Erbgang angeben (auch „unbekannt“ ist möglich).');
  for (const [id, m] of Object.entries(f.entscheidungen)) {
    const c = C(id); if (!c || !m || !m.lvl || m.lvl === 'off' || m.lvl === 'SA') continue;
    const r = vcepRegel(f, id), begr = String(m.why || '').trim().length >= 5;
    if (r && r.erlaubt && !r.erlaubt.includes(m.lvl)) { if (!begr) sperren.push(`${id} ${LV[m.lvl]} ist laut ${profilName(r.profil)} nicht vorgesehen – Begründung angeben.`); }
    else if (RANG[m.lvl] > RANG[c.def] && !(r && r.erlaubt) && !begr) sperren.push(`${id} ${LV[m.lvl]} liegt über der Standardstärke (${LV[c.def]}) – Begründung angeben.`);
  }
  for (const k of kon) if (!k.geloest) sperren.push(k.art === 'exklusiv' ? `Konflikt ${k.kriterien.join(' + ')}: ${k.text} Eines davon abwählen.` : `Konflikt ${k.kriterien.join(' + ')}: ${k.text}`);
  if (f.input && !Object.keys(e).length && !sperren.length) sperren.push('Noch keine Kriterien bewertet.');
  if (f.grenzen.ba1.src === 'manuell') hinweise.push(`BA1-Grenzwert manuell auf ${f.grenzen.ba1.v} gesetzt (Standard ${STANDARD.ba1}).`);
  const p = profil(f);
  if (p) hinweise.push(`Genspezifisches Profil: ${profilName(p)} (ClinGen CSpec). Angewendet: anwendbare Stärken${['ba1', 'bs1', 'pm2'].some(k => p.grenzen && p.grenzen[k] && istZahl(p.grenzen[k].v)) ? ' und Häufigkeitsgrenzen' : ''}. Weitere Vorgaben des VCEP stehen als Originaltext bei den Kriterien und sind selbst zu prüfen.`);
  else if (f.vcep && f.kontext.vcepAus) hinweise.push(`Genspezifisches Profil ${profilName(f.vcep)} wurde bewusst nicht angewendet.`);
  if (f.modus === 'beispiel') hinweise.push('BEISPIEL mit fiktiven Werten – kein realer Befund.');
  return {
    status: sperren.length ? 'ausstehend' : 'berechnet',
    sperren, hinweise, vorschlaege, beobachtungen, wirksam: e, konflikte: kon,
    punkte: pk, klasse: sperren.length ? null : { id: pk.klasse, label: KLASSEN[pk.klasse] },
    regeln2015: r15
  };
}

// ---------- 6. Bericht ----------
function fmt(v) { return v == null ? '–' : (v === 0 ? '0' : v < 0.001 ? v.toExponential(2) : String(+v.toPrecision(3))); }
const csqName = c => (CSQ.find(x => x[0] === c) || [, c || '–'])[1];
const SRC = { vep: 'Ensembl VEP', gnomad: 'gnomAD', manuell: 'manuell', eingabe: 'aus der Eingabe', beispiel: 'Beispiel (fiktiv)' };
function bericht(f, b, meta) {
  meta = meta || {};
  const id = f.identitaet, w = k => { const x = f.werte[k]; return x ? `${typeof x.v === 'number' ? fmt(x.v) : x.v}${x.src && x.src !== 'vep' && x.src !== 'gnomad' ? ' [' + (SRC[x.src] || x.src) + ']' : ''}` : '–'; };
  const L = [];
  if (f.modus === 'beispiel') L.push('*** BEISPIEL MIT FIKTIVEN WERTEN – KEIN BEFUND ***');
  if (b.status !== 'berechnet') L.push('*** ENTWURF – KEINE EINSTUFUNG ***');
  L.push('Seqora – ACMG/AMP-Klassifizierung', `Erstellt: ${meta.zeit || new Date().toLocaleString('de-DE')} · App ${meta.appVersion || '–'} · Logik ${ENGINE_VERSION} · Regelwerk ${REGELWERK.id} ${REGELWERK.version}${profil(f) ? ' + ' + profil(f).id + ' v' + profil(f).version : ''}`, '');
  L.push(`Eingabe: ${f.input || '–'}`);
  if (id) {
    L.push(`Allel: ${id.assembly} ${id.alleleId}`, `Transkript: ${id.transcript}${id.ensembl && id.ensembl !== id.transcript ? ' (' + id.ensembl + ')' : ''}`, `Gen: ${id.gene || '–'}  c.: ${id.hgvsc || '–'}  p.: ${id.hgvsp || '–'}`, `Art: ${csqName(id.csq)} (Ensembl VEP)`);
  } else L.push('Allel: nicht bestätigt', `Gen: ${w('gene')}  c.: ${w('hgvsc')}  p.: ${w('hgvsp')}`, `Art: ${f.werte.csq ? csqName(f.werte.csq.v) + ' [' + (SRC[f.werte.csq.src] || '') + ']' : '–'}`);
  L.push(`Erkrankung: ${f.kontext.erkrankung || '–'}  Erbgang: ${(INH.find(x => x[0] === f.kontext.inh) || [, 'nicht angegeben'])[1]}`);
  const vp = profil(f);
  L.push(vp ? `Regelwerk: ${REGELWERK.name}, dazu genspezifisch ${vp.titel || vp.vcep} (Version ${vp.version}, ${vp.status}${vp.stand ? ', Stand ' + vp.stand.slice(0, 10) : ''}; ${vp.url}).` : `Regelwerk: ${REGELWERK.name}. ${REGELWERK.hinweis}`, '');
  const gn = f.src.gnomad || {};
  L.push('Daten:');
  L.push(`  Ensembl VEP: ${statusText(f.src.vep)}`);
  L.push(`  gnomAD: ${statusText(gn)}${gn.status === 'ok' || gn.status === 'teil' ? `  grpmax ${w('af')}${gn.grpmax ? ' (' + GNAME[gn.grpmax.id] + ', ' + gn.grpmax.ac + '/' + gn.grpmax.an + ')' : ''}  FAF95 ${w('faf')}  Homozygote ${w('hom')}` : ''}`);
  if ((f.werte.af || f.werte.faf) && !(gn.status === 'ok' || gn.status === 'teil')) L.push(`  Häufigkeit: ${w('af')}  FAF95 ${w('faf')}  Homozygote ${w('hom')}`);
  L.push(`  REVEL ${w('revel')}  SpliceAI ${w('sai')}  AlphaMissense ${w('am')} (nur Information)`);
  const cv = f.src.clinvar || {};
  L.push(`  ClinVar (nur Information${cv.quelle ? ', ' + cv.quelle : ''}): ${cv.eintraege && cv.eintraege.length ? cv.eintraege.map(clinvarText).join('; ') : (cv.hinweis || '–')}`);
  const gw = grenzwerte(f), gs = x => ({ manuell: 'manuell', vcep: 'VCEP', standard: 'Standard', festlegung: 'Festlegung der Fachperson' })[x.src] || '';
  L.push(`  Grenzwerte: BA1 ${gw.ba1.v} (${gs(gw.ba1)})  BS1 ${gw.bs1.v ?? 'nicht gesetzt'}${gw.bs1.src ? ' (' + gs(gw.bs1) + ')' : ''}  PM2 unter ${prozent(gw.pm2.v)} (${gs(gw.pm2)})`);
  L.push('', 'Kriterien:');
  const vor = b.vorschlaege;
  for (const p of b.punkte.posten) {
    const m = f.entscheidungen[p.id], a = vor[p.id];
    const art = m && m.lvl !== undefined ? (a ? `manuell (Vorschlag war ${a.lvl === m.lvl ? 'gleich' : LV[a.lvl]})` : 'manuell') : 'Vorschlag aus den Daten';
    L.push(`  ${p.id} ${LV[p.lvl]} (${p.pkt === null ? 'allein' : (p.pkt > 0 ? '+' : '') + p.pkt}) – ${art}${a && !(m && m.lvl !== undefined) ? ': ' + a.why : ''}${m && m.why ? ' – Begründung: ' + m.why : ''}`);
  }
  if (!b.punkte.posten.length) L.push('  keine');
  // Bewusst nicht gewertete Kriterien mit Begründung (Nicht erfüllt / Nicht anwendbar / Offen)
  const ST = { nein: 'nicht erfüllt', na: 'nicht anwendbar', offen: 'offen' };
  const aus = Object.entries(f.entscheidungen).filter(([id, m]) => m && m.lvl === 'off' && C(id));
  if (aus.length) { L.push('', 'Nicht gewertet (Entscheidung der Fachperson):'); for (const [id, m] of aus) L.push(`  ${id}: ${ST[m.status] || 'nicht erfüllt'}${vor[id] ? ' (Vorschlag aus den Daten war ' + LV[vor[id].lvl] + ')' : ''}${m.why ? ' – Begründung: ' + m.why : ''}`); }
  for (const k of b.punkte.korrekturen) L.push(`  Korrektur: ${k.text} (${k.pkt})`);
  const pv = pvs1Baum(wert(f, 'csq'), f.pvs1);
  if (pv.schritte.length) { L.push('', 'PVS1-Entscheidungsbaum (Abou Tayoun 2018):'); for (const s of pv.schritte) L.push(`  ${s.frage} – ${s.antwort}`); L.push(`  Ergebnis: ${pv.lvl ? (pv.lvl === 'off' ? 'nicht anwendbar' : 'PVS1 ' + LV[pv.lvl]) : 'noch nicht vollständig beantwortet'}`); }
  if (b.beobachtungen.length) { L.push('', 'Beobachtungen (nicht gewertet):'); for (const o of b.beobachtungen) L.push(`  ${o.id}: ${o.text}`); }
  if (b.konflikte.length) { L.push('', 'Konflikte:'); for (const k of b.konflikte) L.push(`  ${k.kriterien.join(' + ')}: ${k.geloest ? 'begründet – ' + k.begruendung : 'offen'}`); }
  L.push('');
  if (b.status === 'berechnet') L.push(`Punkte: ${b.punkte.ba1 ? 'BA1' : b.punkte.p}${b.punkte.korrekturen.length ? ' (Summe der Posten ' + b.punkte.roh + ')' : ''}  →  ${b.klasse.label}`);
  else { L.push(`Einstufung: ausstehend (vorläufige Punkte ${b.punkte.ba1 ? 'BA1' : b.punkte.p})`); for (const s of b.sperren) L.push(`  - ${s}`); }
  L.push(`Regeln 2015 (Vergleich): ${b.regeln2015.label}`);
  for (const h of [...b.hinweise, ...b.regeln2015.hinweise]) L.push('Hinweis: ' + h);
  if (f.notiz && f.notiz.trim()) L.push('Notiz: ' + f.notiz.trim());
  L.push('', 'Grundlage: Richards 2015; Tavtigian 2020; ClinGen SVI (PVS1-Entscheidungsbaum nach Abou Tayoun 2018, BA1-Ausnahmen nach Ghosh 2018, PP3/BP4 nach Pejaver 2022, Spleißen nach Walker 2023); PM2 unter 0,002 % nach Festlegung der Fachperson' + (vp ? `; genspezifisch ${profilName(vp)}, ClinGen CSpec-Register` : '') + '.', 'Softwarevorschlag – fachliche Prüfung erforderlich.');
  return L.join('\n');
}
function statusText(s) {
  if (!s) return '–';
  const t = { offen: 'nicht abgefragt', laedt: 'wird geladen', ok: 'ok', teil: 'unvollständig', mehrdeutig: 'mehrdeutig', nicht_gefunden: 'nicht gefunden', fehler: 'Fehler' }[s.status] || s.status;
  return t + (s.zeit ? ` (${s.zeit})` : '') + (s.hinweis && s.status !== 'ok' ? ' – ' + s.hinweis : '');
}

const API = {
  ENGINE_VERSION, REGELWERK, STANDARD, LV, PTS, MISS, LOF, INFR, CSQ, INH, TOPICS, CRIT, C, staerken, KLASSEN, GRP, GNAME,
  BA1_AUSNAHMEN, ba1Ausnahme, VCEP_ST, vcepKandidaten, profil, profilName, vcepRegel, grenzwerte, prozent, KONFLIKTE, PVS1_BAUM, pvs1Art, pvs1Baum, FESTLEGUNG,
  parseVcf, parseHgvs, vepInput, pruefeAllel, alleleId, parseAlleleId, kuerze, normalisiereMitReferenz,
  waehleTranskript, werteVepAus, werteClinvarAus, clinvarSuchbegriffe, werteClinvarNcbiAus, spdiSchluessel, allelSchluessel, clinvarText, werteGnomadAus, werteAbdeckungAus,
  neuerFall, wert, quelle, sicht, regeln, wirksam, konflikte, punkte, klasseAusPunkten, regeln2015, bewerten,
  bericht, statusText, fmt, csqName, zahl01
};
if (typeof module === 'object' && module.exports) module.exports = API;
else root.SeqoraEngine = API;
})(typeof globalThis !== 'undefined' ? globalThis : this);
