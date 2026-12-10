/* Seqora – Oberfläche des Kurationsarbeitsplatzes (ui.js)
   Zeichnet Variantenkopf, Quellenkarten, Evidenzmatrix, Ergebnisleiste und Berichtsvorschau
   aus dem aktiven Fall (engine.js). Rechnet selbst nichts Fachliches: Vorschläge, Konflikte,
   Sperren, Punkte und Bericht kommen aus SeqoraEngine.bewerten / .bericht.
   Einbindung in index.html: SeqoraUI.init({fall:()=>fall, update, load, version:()=>VERSION}). */
(function () {
'use strict';
const E = window.SeqoraEngine;
const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const { LV, C } = E;
const RANG = { P: 1, M: 2, S: 3, VS: 4 };
const SUF = { VS: 'VeryStrong', S: 'Strong', M: 'Moderate', P: 'Supporting' };
const FARBE = { P: 'var(--pat)', LP: 'var(--pat)', VUS: 'var(--vus)', LB: 'var(--ben)', B: 'var(--ben)' };

// Evidenzbereiche (Anzeige) und Kurzbezeichnungen
const SECTIONS = [
  ['pop', 'Population', ['BA1', 'BS1', 'PM2', 'BS2']],
  ['pred', 'Variantentyp, Vorhersagen und Spleißen', ['PVS1', 'PM4', 'BP3', 'PP3', 'BP4', 'BP7']],
  ['fun', 'Funktion', ['PS3', 'BS3']],
  ['known', 'Bekannte Varianten und Regionen', ['PS1', 'PM5', 'PM1', 'PP2', 'BP1']],
  ['fam', 'Fall-, Familien- und Segregationsdaten', ['PS2', 'PM6', 'PM3', 'BP2', 'PP1', 'BS4', 'PP4', 'BP5', 'PS4']]
];
const ORDER = SECTIONS.flatMap(s => s[2]);
const LABEL = { BA1: 'Sehr häufig', BS1: 'Häufiger als erwartet', PM2: 'Selten oder fehlend', BS2: 'Gesunde Träger', PVS1: 'Funktionsverlust', PM4: 'Proteinlänge verändert', BP3: 'In-frame in Repeat', PP3: 'Vorhersage schädlich', BP4: 'Vorhersage harmlos', BP7: 'Synonym ohne Spleißeffekt', PS3: 'Funktionsstudie schädlich', BS3: 'Funktionsstudie ohne Effekt', PS1: 'Gleicher Aminosäureaustausch', PM5: 'Andere Missense an Position', PM1: 'Hotspot oder Domäne', PP2: 'Missense-sensitives Gen', BP1: 'Verkürzender Mechanismus', PS2: 'De novo, bestätigt', PM6: 'De novo, unbestätigt', PM3: 'In trans (rezessiv)', BP2: 'Mit pathogener Variante', PP1: 'Kosegregation', BS4: 'Fehlende Segregation', PP4: 'Spezifischer Phänotyp', BP5: 'Andere Ursache', PS4: 'Häufung bei Betroffenen' };
const POP = ['BA1', 'BS1', 'PM2', 'BS2'];
const SRCST = { offen: ['Nicht abgefragt', 'b-mute', '○'], laedt: ['Lädt …', 'b-info', '…'], ok: ['Abgerufen', 'b-ok', '✓'], teil: ['Teilabruf', 'b-warn', '!'], mehrdeutig: ['Mehrdeutig', 'b-warn', '?'], nicht_gefunden: ['Nicht gefunden', 'b-ok', '✓'], fehler: ['Fehler', 'b-err', '×'] };
const FILTERS = [['alle', 'Alle'], ['todo', 'Zu prüfen'], ['ang', 'Angerechnet'], ['konf', 'Konflikte']];

let H = null;                 // Verbindung zu index.html
const U = { tab: 'ov', filter: 'alle', open: new Set(), scroll: {}, exportiert: null, rev: -1, kontext: '', focus: null, profil: false };
const reduce = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const fall = () => H.fall();

// ---------- Zeilenstatus ----------
// Entscheidung der Fachperson vor Vorschlag. Ein Vorschlag zählt in der Bewertung (engine.js),
// gilt hier aber als „zu prüfen“, bis jemand ihn bestätigt oder ändert.
function zeile(id, f, b) {
  const d = f.entscheidungen[id], s = b.vorschlaege[id], obs = b.beobachtungen.filter(o => o.id === id);
  const gn = f.src.gnomad || {}, datenFehlen = POP.includes(id) && ['fehler', 'teil', 'laedt'].includes(gn.status);
  if (d && d.lvl !== undefined) {
    if (d.re) return { k: 're', t: 'Neu prüfen', i: '↻', offen: true };
    const abw = s && d.lvl !== s.lvl, ueber = ueberStandard(id, f, d.lvl);
    if ((abw && !(d.why || '').trim()) || (ueber && (d.why || '').trim().length < 5)) return { k: 'reason', t: 'Begründung fehlt', i: '!', offen: true };
    if (d.lvl !== 'off') return { k: 'yes', t: 'Erfüllt', i: '✓', offen: false };
    if (d.status === 'na') return { k: 'na', t: 'Nicht anwendbar', i: '∅', offen: false };
    if (d.status === 'offen') return { k: 'data', t: 'Offen, Daten fehlen', i: '…', offen: false };
    return { k: 'no', t: 'Nicht erfüllt', i: '–', offen: false };
  }
  if (datenFehlen) return { k: 'data', t: 'Offen, Daten fehlen', i: '…', offen: true };
  if (s) return { k: 'sug', t: 'Zu prüfen · Vorschlag zählt', i: '●', offen: true };
  if (obs.length) return { k: 'todo', t: 'Zu prüfen', i: '●', offen: true };
  return { k: 'none', t: 'Nicht geprüft', i: '○', offen: false };
}
function vorschlagText(id, f, b) {
  const s = b.vorschlaege[id];
  if (s) return 'Erfüllt, ' + LV[s.lvl];
  if (b.beobachtungen.some(o => o.id === id)) return 'Hinweis, nicht gewertet';
  if (POP.includes(id) && ['fehler', 'teil'].includes((f.src.gnomad || {}).status)) return 'Daten fehlen';
  return 'Kein automatischer Vorschlag';
}
function beleg(id, f, b) {
  const s = b.vorschlaege[id], obs = b.beobachtungen.filter(o => o.id === id).map(o => o.text);
  const L = [];
  if (s) L.push(s.why + (s.quelle ? ` (${quelleName(s.quelle)})` : ''));
  L.push(...obs);
  if (POP.includes(id)) { const gn = f.src.gnomad || {}; if (gn.status && gn.status !== 'offen' && !L.length) L.push('gnomAD: ' + E.statusText(gn)); }
  return L;
}
const quelleName = q => ({ 'pvs1-baum': 'Antworten im PVS1-Entscheidungsbaum', vep: 'Ensembl VEP', gnomad: 'gnomAD', manuell: 'manuell eingetragen', eingabe: 'aus der Eingabe', beispiel: 'Beispielwert' }[q] || q);
// Stärke braucht Begründung: mit VCEP-Profil, wenn das VCEP sie nicht vorsieht; sonst über der Standardstärke
function ueberStandard(id, f, l) {
  if (!l || l === 'off' || l === 'SA') return false;
  const r = E.vcepRegel(f, id);
  return r && r.erlaubt ? !r.erlaubt.includes(l) : RANG[l] > RANG[C(id).def];
}
// Originaltext des VCEP zu einem Kriterium
function vcepBlock(id, f) {
  const r = E.vcepRegel(f, id); if (!r) return '';
  const p = r.profil, n = esc(E.profilName(p));
  const kopf = `<h4>Genspezifisches Profil · ${n}</h4>`;
  if (!r.erlaubt) return kopf + `<p class="hint" style="margin:0">Keine eigene Vorgabe zu ${id}. Es gilt die allgemeine Regel.</p>`;
  if (!r.erlaubt.length) return kopf + `<p class="flag" style="margin:0">Laut VCEP für dieses Gen nicht anwendbar. Wer es trotzdem wertet, muss das begründen.</p>`;
  return kopf + `<ul class="ev">${r.erlaubt.map(l => `<li><b>${l === 'SA' ? 'Eigenständig' : esc(LV[l][0].toUpperCase() + LV[l].slice(1))}</b>: <span lang="en">${esc(r.texte[l] || 'wie allgemeine Regel')}</span></li>`).join('')}</ul><p class="hint" style="margin:0">Originaltext des VCEP (englisch). <a href="${esc(p.url)}" target="_blank" rel="noopener noreferrer">Spezifikation öffnen ↗</a></p>`;
}
const codeMit = (id, l) => id + (l && l !== C(id).def && l !== 'SA' ? '_' + SUF[l] : '');

function sicht(f, b) {
  const rows = ORDER.map(id => ({ id, z: zeile(id, f, b) }));
  const offen = rows.filter(r => r.z.offen);
  const konfIds = new Set(b.konflikte.flatMap(k => k.kriterien));
  return { rows, offen, konfIds };
}
function sichtbar(id, f, b, v) {
  if (U.filter === 'alle') return true;
  if (U.filter === 'todo') return v.offen.some(r => r.id === id);
  if (U.filter === 'ang') return id in b.wirksam;
  return v.konfIds.has(id);
}

// ---------- Kontextwechsel: Entscheidungen neu prüfen ----------
function pruefeKontext(f) {
  const vp = E.profil(f), sig = (f.kontext.erkrankung || '') + '|' + (f.kontext.inh || '') + '|' + (vp ? vp.id + vp.version : '');
  if (U.rev !== f.rev) { U.rev = f.rev; U.kontext = sig; U.open.clear(); U.exportiert = null; return; }
  if (sig !== U.kontext) {
    for (const d of Object.values(f.entscheidungen)) d.re = true;
    U.kontext = sig;
  }
}

// ---------- Variantenkopf ----------
function renderKopf(f) {
  const id = f.identitaet, el = $('idHead');
  if (f.modus === 'beispiel') {
    el.innerHTML = `<div class="idg"><div><div class="k">Variante <span class="badge b-warn">Beispiel mit fiktiven Werten</span></div><div class="v mono">${esc(f.input)}</div><div class="s">Kein realer Befund. „Variante auflösen“ beginnt einen echten Fall.</div></div></div>`;
  } else if (id) {
    el.innerHTML = `<div class="idg">
      <div><div class="k">Variante <span class="badge b-ok">✓ Identität bestätigt</span></div>
        <div class="v mono"><span class="nw">${esc(id.gene || '–')} · ${esc(id.hgvsc || '–')}</span>${id.hgvsp ? ` · <span class="nw">${esc(id.hgvsp)}</span>` : ''}</div>
        <div class="s">Eingabe: <code>${esc(f.input)}</code> · ${esc(E.csqName(id.csq))}</div></div>
      <div><div class="k">Referenz</div>
        <div class="v mono">${esc(id.transcript)} · ${esc(id.assembly)}</div>
        <div class="s mono">${esc(id.allele.chr)}:${id.allele.pos} ${esc(id.allele.ref)}&gt;${esc(id.allele.alt)}${id.ensembl && id.ensembl !== id.transcript ? ' · ' + esc(id.ensembl) : ''}</div></div></div>`;
  } else if (f.input) {
    const v = f.src.vep || {};
    el.innerHTML = `<div class="idg"><div><div class="k">Variante <span class="badge ${v.status === 'fehler' || v.status === 'mehrdeutig' ? 'b-err' : 'b-warn'}">${v.status === 'laedt' ? '… wird aufgelöst' : v.status === 'mehrdeutig' ? '? mehrdeutig' : v.status === 'fehler' ? '× nicht aufgelöst' : '? noch nicht bestätigt'}</span></div><div class="v mono">${esc(f.input)}</div><div class="s">${v.hinweis ? esc(v.hinweis) : 'Mit „Variante auflösen“ Allel und Transkript bestätigen. Vorher gibt es keine Einstufung.'}</div></div></div>`;
  } else el.innerHTML = '';
  const re = Object.values(f.entscheidungen).filter(d => d.re).length;
  $('recheck').innerHTML = re ? `<div class="recheck" role="status">Erkrankung, Erbgang oder Regelprofil geändert: ${re} ${re === 1 ? 'Entscheidung muss' : 'Entscheidungen müssen'} neu geprüft werden. <button type="button" class="linkbtn" data-jump="${esc(ORDER.find(k => f.entscheidungen[k]?.re))}">Zur ersten</button> · <button type="button" class="linkbtn" data-re-all>Alle unverändert bestätigen</button></div>` : '';
  const R = E.REGELWERK, vp = E.profil(f), kand = f.vcepKandidaten || [];
  $('profName').textContent = vp ? `${vp.vcep || vp.titel}, ${vp.gene.join(', ')} v${vp.version}` : `${R.name} · Stand ${R.version}`;
  $('profBox').hidden = !U.profil; $('showProf').setAttribute('aria-expanded', String(U.profil));
  $('profBox').innerHTML = `<p><b>${esc(R.name)}</b> · Stand ${esc(R.version)} · Logik ${esc(E.ENGINE_VERSION)}</p>${vp ? '' : `<p>${esc(R.hinweis)}</p>`}<p>Grundlagen: Richards 2015, Tavtigian 2020, Pejaver 2022 (REVEL), Walker 2023 (SpliceAI), Abou Tayoun 2018 (PVS1), ClinGen SVI, BA1-Ausnahmen nach Ghosh 2018. </p>${profilBox(f, vp, kand)}${id && id.gene ? `<p><a href="https://search.clinicalgenome.org/kb/genes?search=${encodeURIComponent(id.gene)}" target="_blank" rel="noopener noreferrer">ClinGen-Seite zu ${esc(id.gene)} (Expertenprofile) ↗</a></p>` : ''}`;
}

function profilBox(f, vp, kand) {
  const g = f.identitaet && f.identitaet.gene;
  if (!g) return '<p>Genspezifische Profile (ClinGen VCEP) werden geladen, sobald die Variante aufgelöst ist.</p>';
  if (f.vcepFehler && !f.vcep) return `<p>Genspezifische Profile konnten nicht geladen werden (${esc(f.vcepFehler)}).</p>`;
  if (!f.vcep && f.vcepStand === null) return '<p>Genspezifische Profile (ClinGen VCEP) sind in dieser Version noch nicht abgerufen. Es gilt das allgemeine Profil.</p>';
  if (!f.vcep) return `<p>Für ${esc(g)} gibt es im ClinGen-Register (CSpec) keine Spezifikation eines Expertengremiums. Es gilt das allgemeine Profil (Register-Stand ${esc(f.vcepStand || '–')}). CANVIG-UK-Vorgaben sind noch nicht eingebaut.</p>`;
  const p = f.vcep, gw = E.grenzwerte(f), gt = (x, k) => x.src === 'vcep' ? E.prozent(x.v) : x.src === 'manuell' ? E.prozent(x.v) + ' (manuell)' : p.grenzen && p.grenzen[k] ? 'nicht eindeutig lesbar, allgemeine Regel (Text beim Kriterium)' : 'keine Vorgabe, allgemeine Regel';
  return `<p><b>Genspezifisch: ${esc(p.titel || p.vcep)}</b> · Version ${esc(p.version)} · ${esc(p.status)}${p.stand ? ' · Stand ' + esc(p.stand.slice(0, 10)) : ''} · <a href="${esc(p.url)}" target="_blank" rel="noopener noreferrer">Spezifikation ↗</a></p>
   ${vp ? `<p>Angewendet: anwendbare Stärken je Kriterium; Grenzwerte BA1 ${esc(gt(gw.ba1, 'ba1'))}, BS1 ${esc(gt(gw.bs1, 'bs1'))}, PM2 ${esc(gw.pm2.src === 'vcep' ? (gw.pm2.v === 0 ? 'nur bei Fehlen in gnomAD' : 'unter ' + E.prozent(gw.pm2.v)) : 'allgemeine Festlegung')}. Weitere Vorgaben (z. B. PVS1, PM1-Regionen, Vorhersage-Schwellen) stehen als Originaltext bei den Kriterien und sind selbst anzuwenden.</p>` : '<p><b>Abgeschaltet:</b> Es gilt das allgemeine Profil.</p>'}
   <p><button type="button" class="btn ghost sm" data-vcep-aus>${vp ? 'Profil für diesen Fall nicht anwenden' : 'Profil wieder anwenden'}</button>${kand.length > 1 ? ' Weitere Spezifikationen für dieses Gen: ' + kand.filter(k => k.id !== p.id).map(k => `<button type="button" class="linkbtn" data-vcep-wahl="${esc(k.id)}">${esc(k.vcep)} v${esc(k.version)} (${esc(k.status)})</button>`).join(', ') : ''}</p>`;
}

// ---------- Übersicht: Quellen ----------
function srcLink(k, f) {
  const id = f.identitaet;
  if (!id) return null;
  const a = id.alleleId;
  if (k === 'vep') return ['Ensembl', `https://www.ensembl.org/Homo_sapiens/Location/View?r=${id.allele.chr}:${id.allele.pos}-${id.allele.pos + id.allele.ref.length - 1}`];
  if (k === 'gnomad') return ['gnomAD', `https://gnomad.broadinstitute.org/variant/${a}?dataset=gnomad_r4`];
  const cv = f.src.clinvar || {}, vcv = cv.status === 'mehrdeutig' ? null : (cv.eintraege || []).flatMap(x => x.vcvKandidaten || [])[0];
  if (vcv) return ['ClinVar', `https://www.ncbi.nlm.nih.gov/clinvar/variation/${encodeURIComponent(vcv.replace(/^VCV0*/, '').replace(/\..*$/, ''))}/`];
  return ['ClinVar', `https://www.ncbi.nlm.nih.gov/clinvar/?term=${encodeURIComponent(`${id.allele.chr}[chr] AND ${id.allele.pos}[chrpos38]`)}`];
}
function renderQuellen(f) {
  const id = f.identitaet;
  const card = (k, name, rel, extra) => {
    const s = f.src[k] || { status: 'offen' }, [t, cl, ic] = SRCST[s.status] || [s.status, 'b-mute', '?'], ln = srcLink(k, f);
    return `<article class="src${s.status === 'fehler' ? ' err' : ''}" aria-labelledby="sh-${k}"><h3 id="sh-${k}">${name} <span class="badge ${cl}"><span aria-hidden="true">${ic}</span> ${t}</span></h3>
      <dl><dt>Release</dt><dd>${esc(rel)}</dd><dt>Bezug</dt><dd class="mono">${id ? esc(id.alleleId) + (k === 'vep' ? ' · ' + esc(id.transcript) : '') : '–'}</dd>${s.zeit ? `<dt>Abruf</dt><dd class="mono">${esc(s.zeit)}</dd>` : ''}</dl>
      ${extra ? `<p class="sx">${extra}</p>` : ''}${s.hinweis && s.status !== 'ok' ? `<p class="sx">${esc(s.hinweis)}</p>` : ''}
      <div class="act">${ln ? `<a href="${esc(ln[1])}" target="_blank" rel="noopener noreferrer">${esc(ln[0])} öffnen ↗</a>` : ''}${f.input && f.modus !== 'beispiel' && s.status !== 'laedt' && s.status !== 'offen' ? `<button type="button" class="btn ghost sm" data-retry="${k}">Erneut abrufen</button>` : ''}</div></article>`;
  };
  const g = f.src.gnomad || {}, w = k => f.werte[k] ? E.fmt(f.werte[k].v) : '–';
  const gx = g.status === 'ok' || g.status === 'teil' ? `grpmax ${w('af')}${g.grpmax ? ` (${esc(E.GNAME[g.grpmax.id])}, ${g.grpmax.ac}/${g.grpmax.an})` : ''} · FAF95 ${w('faf')} · Homozygote ${w('hom')}`
    : g.status === 'nicht_gefunden' ? `Allel nicht enthalten.${g.abdeckung ? ' Abdeckung: ' + [g.abdeckung.exome && `Exom Ø ${g.abdeckung.exome.mean.toFixed(0)}×`, g.abdeckung.genome && `Genom Ø ${g.abdeckung.genome.mean.toFixed(0)}×`].filter(Boolean).join(', ') : ''}` : '';
  const v = f.werte, vx = id ? `${esc(E.csqName(id.csq))} · REVEL ${v.revel ? E.fmt(v.revel.v) : '–'} · SpliceAI ${v.sai ? E.fmt(v.sai.v) : '–'}` : '';
  const cv = f.src.clinvar || {}, cvListe = (cv.eintraege && cv.eintraege.length ? cv.eintraege : cv.kandidaten) || [];
  const cvLink = x => x.vcv ? `<a href="https://www.ncbi.nlm.nih.gov/clinvar/variation/${encodeURIComponent(x.vcv.replace(/^VCV0*/, ''))}/" target="_blank" rel="noopener noreferrer">${esc(E.clinvarText(x))}</a>${x.erkrankungen && x.erkrankungen.length ? ' – ' + esc(x.erkrankungen.join('; ')) : ''}` : esc(E.clinvarText(x));
  const cx = cvListe.length ? (cvListe.length > 1 || cv.kandidaten ? cvListe.map(cvLink).join('<br>') : cvLink(cvListe[0])) + (cv.status === 'ok' ? '. Nur Information, kein Kriterium. Erkrankung, Reviewstatus und Datum im Treffer prüfen.' : '') : '';
  $('srcCards').innerHTML = card('vep', 'Ensembl VEP', 'REST-Schnittstelle (aktuelles Release)', vx) + card('gnomad', 'gnomAD', 'v4.1, Exome + Genome (joint)', gx) + card('clinvar', 'ClinVar', cv.quelle === 'Ensembl VEP' || !cv.quelle ? 'über Ensembl VEP, sonst direkt bei NCBI' : 'direkt bei NCBI (E-utilities)', cx);
}

// ---------- Evidenzmatrix ----------
function kopfZeile(id, f, b) {
  const c = C(id), z = zeile(id, f, b), l = b.wirksam[id], bl = beleg(id, f, b)[0];
  const passt = c.rel(E.sicht(f)) || l;
  return `<span class="code">${id}</span><span class="lbl"><b>${esc(LABEL[id])}</b><small>${esc(bl || (passt ? 'Beleg ergänzen' : 'Passt laut Variantenart meist nicht'))}</small></span><span class="sug">${esc(vorschlagText(id, f, b))}</span><span class="cst"><span class="stt s-${z.k}"><i aria-hidden="true">${z.i}</i>${z.t}</span></span><span class="str">${l ? esc(codeMit(id, l)) : ''}</span><span class="car" aria-hidden="true">›</span>`;
}
function detail(id, f, b) {
  const c = C(id), d = f.entscheidungen[id] || {}, s = b.vorschlaege[id], hat = d.lvl !== undefined;
  const cur = hat ? (d.lvl !== 'off' ? d.lvl : (d.status || 'nein')) : null;
  const effektiv = b.wirksam[id];
  const ja = E.staerken(id, f).map(l => `<button type="button" class="chip yes" data-act="ja" data-str="${l}" aria-pressed="${cur === l}">${l === 'SA' ? 'Erfüllt, eigenständig' : 'Erfüllt, ' + LV[l]}</button>`).join('');
  const abw = s && hat && d.lvl !== s.lvl, ueber = hat && ueberStandard(id, f, d.lvl), vr = E.vcepRegel(f, id);
  const bl = beleg(id, f, b);
  const frage = id === 'BA1' ? `Häufiger als der BA1-Grenzwert (${E.grenzwerte(f).ba1.v}) in einer Population?` : c.text;
  return `<p class="q">${esc(frage)}</p>
   <h4>Beleg</h4>${bl.length ? `<ul class="ev">${bl.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : '<p class="hint" style="margin:0">Kein Beleg aus den Datenquellen. Eigenen Beleg in der Begründung angeben (Kennung, z. B. PMID, und kurze Aussage).</p>'}
   ${vcepBlock(id, f)}
   ${id === 'PVS1' ? pvs1Fragen(f) : ''}
   <h4>Vorschlag des Systems</h4><div class="sugbox">${s ? `<b>Erfüllt, ${esc(LV[s.lvl])}</b> · ${esc(s.why)}<br><span class="hint">Zählt in der Bewertung, solange niemand anders entscheidet.</span>` : `<b>${esc(vorschlagText(id, f, b))}</b>`}</div>
   <h4 id="dl-${id}">Fachliche Entscheidung${effektiv ? ` · derzeit gewertet: ${esc(codeMit(id, effektiv))}` : ''}</h4>
   <div class="dec" role="group" aria-labelledby="dl-${id}">${ja}<button type="button" class="chip" data-act="nein" aria-pressed="${cur === 'nein'}">Nicht erfüllt</button><button type="button" class="chip" data-act="na" aria-pressed="${cur === 'na'}">Nicht anwendbar</button><button type="button" class="chip" data-act="offen" aria-pressed="${cur === 'offen'}">Offen, Daten fehlen</button>${s && !hat ? '<button type="button" class="btn sm" data-act="take">Vorschlag bestätigen</button>' : ''}${s && hat && abw ? '<button type="button" class="btn ghost sm" data-act="clear">Zum Vorschlag zurück</button>' : hat ? '<button type="button" class="btn ghost sm" data-act="clear">Entscheidung zurücksetzen</button>' : ''}${d.re ? '<button type="button" class="btn sm" data-act="confirm">Unverändert bestätigen</button>' : ''}</div>
   <h4><label for="why-${id}">Begründung${abw ? ' (Pflicht bei Abweichung vom Vorschlag)' : ueber ? (vr && vr.erlaubt ? ' (Pflicht, Stärke laut VCEP nicht vorgesehen)' : ' (Pflicht, Stärke über Standard ' + LV[c.def] + ')') : ''}</label></h4>
   <textarea id="why-${id}" data-why="${id}" rows="3" placeholder="Kurz begründen, mit Beleg (z. B. PMID, Datenbankkennung). Keine Patientendaten."${hat ? '' : ' disabled'}>${esc(d.why || '')}</textarea>
   ${hat ? '' : '<p class="hint flag">Zuerst eine Entscheidung wählen, dann begründen.</p>'}
   ${d.re ? '<p class="flag s-re">Erkrankung, Erbgang oder Regelprofil wurden geändert. Bitte diese Entscheidung prüfen und bestätigen.</p>' : ''}`;
}
// PVS1: geführte Fragen nach Abou Tayoun 2018 (Baum in engine.js)
function pvs1Fragen(f) {
  const csq = E.wert(f, 'csq'), q = E.quelle(f, 'csq');
  if (!E.pvs1Art(csq) || !(q === 'vep' || f.modus === 'beispiel')) return '';
  const r = E.pvs1Baum(csq, f.pvs1), n = r.offen && E.PVS1_BAUM[r.offen];
  const erg = r.lvl ? (r.lvl === 'off' ? 'PVS1 nicht anwendbar' : 'Vorschlag: PVS1 ' + LV[r.lvl]) : '';
  return `<h4>Entscheidungsbaum PVS1 (Abou Tayoun 2018)</h4><div class="pvs1">
    ${r.schritte.length ? `<ol class="ev">${r.schritte.map(s => `<li>${esc(s.frage)} <b>${esc(s.antwort)}</b> <button type="button" class="linkbtn" data-pvs1-back="${s.id}">ändern</button></li>`).join('')}</ol>` : ''}
    ${n ? `<p class="q" id="pv-q">${esc(n.frage)}</p>${n.hilfe ? `<p class="hint" style="margin:0 0 6px">${esc(n.hilfe)}</p>` : ''}<div class="dec" role="group" aria-labelledby="pv-q">${n.optionen.map(o => `<button type="button" class="chip" data-pvs1-k="${r.offen}" data-pvs1-w="${o.w}">${esc(o.t)}</button>`).join('')}</div>` : ''}
    ${erg ? `<p><b>${esc(erg)}</b>. Gilt als Vorschlag, die fachliche Entscheidung unten bleibt maßgeblich.</p>` : ''}
    ${r.schritte.length ? '<button type="button" class="btn ghost sm" data-pvs1-reset>Alle Antworten zurücksetzen</button>' : ''}</div>`;
}
function pvs1Antwort(k, w) {
  const f = fall(), r = E.pvs1Baum(E.wert(f, 'csq'), f.pvs1), neu = {};
  for (const s of r.schritte) { if (s.id === k) break; neu[s.id] = f.pvs1[s.id]; }
  if (w) neu[k] = w;
  f.pvs1 = neu; U.focus = '#r-PVS1 .pvs1 button'; H.update();
}
function zeileHTML(id, f, b, v) {
  const o = U.open.has(id), c = C(id);
  return `<div class="row ${c.side}${o ? ' open' : ''}" id="r-${id}"${sichtbar(id, f, b, v) ? '' : ' hidden'}><button type="button" class="rh" aria-expanded="${o}" aria-controls="rd-${id}" id="rh-${id}">${kopfZeile(id, f, b)}</button><div class="rd" id="rd-${id}"${o ? '' : ' hidden'}>${o ? detail(id, f, b) : ''}</div></div>`;
}
function renderEvidenz(f, b) {
  const v = sicht(f, b);
  $('filters').innerHTML = FILTERS.map(([k, t]) => { const n = k === 'todo' ? v.offen.length : k === 'ang' ? Object.keys(b.wirksam).length : k === 'konf' ? b.konflikte.length : ORDER.length; return `<button type="button" class="chip" data-filter="${k}" aria-pressed="${U.filter === k}">${t} <span class="mono">${n}</span></button>`; }).join('');
  $('konfl').innerHTML = b.konflikte.length ? `<div class="conf" role="status"><b>Konflikte</b>${b.konflikte.map(k => `<div class="kf"><p>${k.geloest ? '<span class="badge b-ok">begründet</span> ' : k.art === 'exklusiv' ? '<b>Blockiert:</b> ' : '<b>Offen:</b> '}${esc(k.text)} ${k.kriterien.slice(0, 5).map(i => `<button type="button" class="linkbtn" data-jump="${i}">${i}</button>`).join(' ')}</p>${k.art === 'abhaengig' ? `<label class="f"><span>Begründung, warum beide gelten</span><input data-kf="${esc(k.id)}" value="${esc(k.begruendung)}"></label>` : '<p class="hint" style="margin:0">Eines der Kriterien abwählen.</p>'}</div>`).join('')}</div>` : '';
  const art = b.beobachtungen.filter(o => o.id === 'Art').map(o => o.text);
  $('crits').innerHTML = (art.length ? `<p class="hint">${art.map(esc).join('<br>')}</p>` : '') + SECTIONS.map(([k, t, ids]) => {
    const vis = ids.filter(id => sichtbar(id, f, b, v)).length, op = ids.filter(id => v.offen.some(r => r.id === id)).length;
    return `<section class="sec" aria-labelledby="sec-${k}"${vis ? '' : ' hidden'}><h3 id="sec-${k}">${esc(t)} <span class="cnt">${op ? op + ' zu prüfen' : 'nichts offen'}</span></h3><div class="cols" aria-hidden="true"><span>Code</span><span>Kriterium · Beleg</span><span>Vorschlag</span><span>Kurationsstatus</span><span>Gewertet</span><span></span></div>${ids.map(id => zeileHTML(id, f, b, v)).join('')}</section>`;
  }).join('') + (ORDER.some(id => sichtbar(id, f, b, v)) ? '' : `<p class="empty">Keine Kriterien in diesem Filter. <button type="button" class="linkbtn" data-filter="alle">Alle zeigen</button></p>`);
  $('n-ev').textContent = v.offen.length ? v.offen.length + ' offen' : '';
}

// ---------- Ergebnisleiste ----------
function renderLeiste(f, b) {
  const v = sicht(f, b), pk = b.punkte, aus = b.status !== 'berechnet', ids = Object.keys(b.wirksam);
  const sc = pk.ba1 ? 'BA1' : (pk.p > 0 ? '+' : '') + pk.p;
  const pin = pk.ba1 ? 0 : ((Math.max(-10, Math.min(12, pk.p)) + 10) / 22 * 100);
  const offen = v.offen;
  const kopf = aus
    ? `<div class="pend" id="cls">Bewertung ausstehend</div><ul class="sperr">${b.sperren.map(s => `<li>${esc(s)}</li>`).join('')}</ul>${f.input && ids.length ? `<p class="hint" style="margin:4px 0 0">Vorläufige Punkte ${esc(sc)}. Das ist keine Einstufung und kein VUS.</p>` : ''}`
    : `<div class="cls" id="cls" style="color:${FARBE[b.klasse.id]}">${esc(b.klasse.label)}</div><div class="pts">${pk.ba1 ? 'BA1 (eigenständig)' : esc(sc) + ' Punkte'}${offen.length ? ' · vorläufig' : ''}</div>
       <div class="scale" aria-hidden="true"><div class="bar"></div><div class="pin" style="left:${pin}%"></div></div><div class="ticks" aria-hidden="true"><span>benigne</span><span>VUS</span><span>pathogen</span></div>
       ${offen.length ? `<p class="hint" style="margin:8px 0 0">Vorläufig, solange ${offen.length} Prüfpunkt${offen.length === 1 ? '' : 'e'} offen ${offen.length === 1 ? 'ist' : 'sind'}.</p>` : ''}`;
  const hin = [...b.hinweise, ...pk.korrekturen.map(k => `${k.text}: ${k.pkt} Punkte`)];
  $('railBox').innerHTML = `<section class="rcard" aria-labelledby="rr-h"><h2 id="rr-h" class="hh">Rechnerischer Vorschlag ${H.helpBtn('r', 'Ergebnis')}</h2>${kopf}
    ${hin.length ? `<p class="warn">${hin.map(esc).join('<br>')}</p>` : ''}
    <div class="kv" style="margin-top:12px"><span>Kurationsstatus</span><b>Entwurf</b></div>
    <div class="kv"><span>Profil</span><b>${E.profil(f) ? esc(E.profilName(E.profil(f))) : 'Allgemein, Stand ' + esc(E.REGELWERK.version)}</b></div>
    <details class="cmp"><summary>Vergleich: Kombinationsregeln 2015</summary><p style="margin:4px 0">Richards 2015: <b>${esc(b.regeln2015.label)}</b>. Gleiche Kriterien, ausgewertet nach den ursprünglichen Kombinationsregeln statt nach Punkten.</p>${b.regeln2015.hinweise.map(h => `<p class="hint" style="margin:4px 0">${esc(h)}</p>`).join('')}</details></section>
  <section class="rcard" aria-labelledby="ro-h"><h2 id="ro-h">Offene Prüfpunkte · ${offen.length}</h2>
    ${offen.length ? `<ul class="todo">${offen.slice(0, 6).map(r => `<li><span class="mono">${r.id}</span><button type="button" data-jump="${r.id}">${esc(r.z.t)}: ${esc(LABEL[r.id])}</button></li>`).join('')}</ul>${offen.length > 6 ? `<p class="hint" style="margin:4px 0 0">und ${offen.length - 6} weitere</p>` : ''}<button type="button" class="btn next" data-next>Nächsten offenen Punkt öffnen</button>` : `<p class="hint" style="margin:6px 0 0">${f.identitaet || f.modus === 'beispiel' ? 'Keine offenen Prüfpunkte.' : 'Erst die Variante auflösen.'}</p>`}</section>
  <section class="rcard" aria-labelledby="ra-h"><h2 id="ra-h">Gewertet · ${ids.length}</h2>
    <div class="used">${ids.length ? ids.map(i => `<button type="button" class="${C(i).side}" data-jump="${i}" aria-label="${i} ${LV[b.wirksam[i]]}, zur Zeile">${codeMit(i, b.wirksam[i])}</button>`).join('') : '<span class="hint">Noch kein Kriterium gewertet.</span>'}</div>
    ${b.konflikte.length ? `<p class="kc">${b.konflikte.length} Konflikt${b.konflikte.length === 1 ? '' : 'e'} · <button type="button" class="linkbtn" data-filter-go="konf">anzeigen</button></p>` : ''}</section>`;
  $('mini').innerHTML = aus
    ? `<b style="color:var(--warn)">Bewertung ausstehend</b><span class="hint">${esc(b.sperren[0] || '')}</span><button type="button" class="linkbtn" data-go-rail>Details</button>`
    : `<b style="color:${FARBE[b.klasse.id]}">${esc(b.klasse.label)}</b><span class="mono">${esc(sc)}${offen.length ? ' · vorläufig' : ''}</span><span class="hint">${offen.length} offen</span>${offen.length ? '<button type="button" class="btn sm" data-next>Nächster Punkt</button>' : ''}<button type="button" class="linkbtn" data-go-rail>Details</button>`;
}

// ---------- Bericht ----------
const kern = t => String(t || '').split('\n').filter(l => !/^Erstellt:/.test(l)).join('\n');
function renderBericht(f, b) {
  const aus = b.status !== 'berechnet';
  $('repBanner').innerHTML = (aus ? `<div class="block"><b>Kein klassifizierter Bericht.</b> Der Entwurf ist als „Entwurf – keine Einstufung“ gekennzeichnet und nennt die Gründe.</div>` : '')
    + (U.exportiert && U.exportiert.rev === f.rev && U.exportiert.t !== kern($('report').value) ? '<div class="block stale">Der Fall hat sich seit dem letzten Kopieren geändert. Der früher kopierte Text ist veraltet.</div>' : '');
  $('copy').textContent = aus ? 'Unvollständigen Entwurf kopieren' : 'Entwurf kopieren';
}

// ---------- Zusammenspiel ----------
function render(f, b) {
  pruefeKontext(f);
  if (f.identitaet && $('detected').innerHTML) $('detected').innerHTML = ''; // Kopf zeigt die bestätigte Identität
  renderKopf(f); renderQuellen(f); renderEvidenz(f, b); renderLeiste(f, b); renderBericht(f, b);
  if (U.focus) { const el = document.querySelector(U.focus); U.focus = null; if (el) el.focus({ preventScroll: true }); }
}
// Leichte Aktualisierung ohne die Evidenzliste neu zu zeichnen (Fokus im Textfeld bleibt)
function leicht(id) {
  const f = fall(), b = E.bewerten(f);
  const h = $('rh-' + id); if (h) h.innerHTML = kopfZeile(id, f, b);
  renderLeiste(f, b);
  $('report').value = E.bericht(f, b, { appVersion: H.version() });
  renderBericht(f, b);
  const v = sicht(f, b); $('n-ev').textContent = v.offen.length ? v.offen.length + ' offen' : '';
}
function setTab(t, fokus) {
  U.scroll[U.tab] = scrollY; U.tab = t;
  for (const k of ['ov', 'ev', 'rp']) { const btn = $('t-' + k); btn.setAttribute('aria-selected', String(k === t)); btn.tabIndex = k === t ? 0 : -1; $('p-' + k).hidden = k !== t; }
  if (fokus) $('t-' + t).focus();
  if (U.scroll[t] != null) scrollTo({ top: U.scroll[t] });
}
function springe(id) {
  const f = fall(), b = E.bewerten(f);
  if (U.filter !== 'alle' && !sichtbar(id, f, b, sicht(f, b))) U.filter = 'alle';
  U.open.add(id); setTab('ev'); H.update();
  const r = $('r-' + id); if (!r) return;
  r.scrollIntoView({ block: 'start', behavior: reduce() ? 'auto' : 'smooth' });
  $('rh-' + id).focus({ preventScroll: true });
}
function naechster() { const f = fall(), v = sicht(f, E.bewerten(f)); if (v.offen.length) springe(v.offen[0].id); }
function entscheide(id, act, str) {
  const f = fall(), b = E.bewerten(f), s = b.vorschlaege[id], alt = f.entscheidungen[id] || {}, why = alt.why || '';
  if (act === 'clear') delete f.entscheidungen[id];
  else if (act === 'confirm') { if (f.entscheidungen[id]) delete f.entscheidungen[id].re; }
  else if (act === 'take') f.entscheidungen[id] = { lvl: s.lvl, why };
  else if (act === 'ja') f.entscheidungen[id] = { lvl: str, why };
  else f.entscheidungen[id] = { lvl: 'off', status: act, why };
  U.focus = `#r-${id} [data-act="${act === 'take' || act === 'confirm' ? 'ja' : act}"]${act === 'ja' ? `[data-str="${str}"]` : act === 'take' ? `[data-str="${s.lvl}"]` : ''}`;
  if (act === 'clear' || act === 'confirm') U.focus = `#rh-${id}`;
  H.update();
}

function init(h) {
  H = h;
  document.addEventListener('click', e => {
    const t = e.target.closest('button,a'); if (!t) return; const ds = t.dataset;
    if (t.classList.contains('rh')) { const id = t.id.slice(3); U.open.has(id) ? U.open.delete(id) : U.open.add(id); U.focus = '#rh-' + id; H.update(); return; }
    if (ds.pvs1K) { pvs1Antwort(ds.pvs1K, ds.pvs1W); return; }
    if (ds.pvs1Back) { pvs1Antwort(ds.pvs1Back, null); return; }
    if ('pvs1Reset' in ds) { fall().pvs1 = {}; U.focus = '#rh-PVS1'; H.update(); return; }
    if (ds.act) { entscheide(t.closest('.row').id.slice(2), ds.act, ds.str); return; }
    if (ds.jump) { springe(ds.jump); return; }
    if (ds.filter) { U.filter = ds.filter; U.focus = `#filters [data-filter="${ds.filter}"]`; H.update(); return; }
    if (ds.filterGo) { U.filter = ds.filterGo; setTab('ev'); H.update(); return; }
    if (ds.tab) { setTab(ds.tab, true); return; }
    if (ds.retry) { H.load(); return; }
    if ('next' in ds) { naechster(); return; }
    if ('goRail' in ds) { $('result').scrollIntoView({ behavior: reduce() ? 'auto' : 'smooth' }); return; }
    if ('vcepAus' in ds) { const f = fall(); f.kontext.vcepAus = !f.kontext.vcepAus; H.update(); return; }
    if (ds.vcepWahl) { const f = fall(); f.kontext.vcepAus = false; H.vcep(ds.vcepWahl); return; }
    if ('reAll' in ds) { for (const d of Object.values(fall().entscheidungen)) delete d.re; H.update(); return; }
    if (t.getAttribute('role') === 'tab') { setTab(t.id.slice(2)); return; }
    if (t.id === 'showProf') { U.profil = !U.profil; renderKopf(fall()); return; }
    if (t.id === 'copy') { U.exportiert = { rev: fall().rev, t: kern($('report').value) }; setTimeout(() => renderBericht(fall(), E.bewerten(fall())), 0); }
  });
  document.addEventListener('keydown', e => {
    if (e.target.getAttribute && e.target.getAttribute('role') === 'tab' && ['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) {
      const o = ['ov', 'ev', 'rp'], i = o.indexOf(U.tab);
      const n = e.key === 'Home' ? 0 : e.key === 'End' ? 2 : (i + (e.key === 'ArrowRight' ? 1 : 2)) % 3;
      setTab(o[n], true); e.preventDefault();
    }
  });
  document.addEventListener('input', e => {
    const t = e.target, f = fall();
    if (t.dataset.why) { const id = t.dataset.why; if (f.entscheidungen[id]) { f.entscheidungen[id].why = t.value; leicht(id); } }
    if (t.dataset.kf) { f.konfliktNotizen[t.dataset.kf] = t.value; const b = E.bewerten(f); renderLeiste(f, b); $('report').value = E.bericht(f, b, { appVersion: H.version() }); }
  });
  // Konfliktbegründung: nach Verlassen des Felds die Matrix aktualisieren
  document.addEventListener('change', e => { if (e.target.dataset && e.target.dataset.kf) H.update(); });
}

window.SeqoraUI = { init, render, setTab, springe, SECTIONS, LABEL };
})();
