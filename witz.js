// „Laborwitz des Tages“ oben rechts. Witze stehen in witze.js (SEQORA_WITZE).
// Ein Witz pro Tag, ohne Wiederholung, bis alle gezeigt wurden (localStorage).
// Abschaltbar im Zahnrad-Menü (seqora-einstellungen.witz === false), × blendet ihn für heute aus.
(function () {
const WKEY = 'seqora-witze', SKEY = 'seqora-einstellungen';

// Kurzer, stabiler Schlüssel aus dem Text: gesehene Witze bleiben erkannt, auch wenn die Liste wächst.
function schluessel(w) { const t = Array.isArray(w) ? w.join('|') : String(w); let h = 5381; for (let i = 0; i < t.length; i++) h = ((h * 33) ^ t.charCodeAt(i)) >>> 0; return h.toString(36); }
// Wählt einen noch nicht gesehenen Witz; sind alle gesehen, beginnt eine neue Runde (ohne den aktuellen).
function waehle(liste, gesehen, aktuell, zufall = Math.random) {
  const ids = liste.map(schluessel), g = new Set(gesehen || []);
  let frei = ids.map((id, i) => i).filter(i => !g.has(ids[i]) && ids[i] !== aktuell);
  let runde = false;
  if (!frei.length) { runde = true; frei = ids.map((id, i) => i).filter(i => ids[i] !== aktuell); if (!frei.length) frei = [0]; }
  const i = frei[Math.floor(zufall() * frei.length) % frei.length];
  const neu = runde ? [ids[i]] : [...(gesehen || []).filter(x => ids.includes(x)), ids[i]];
  return { index: i, id: ids[i], gesehen: neu };
}
const heute = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

if (typeof module !== 'undefined') { module.exports = { schluessel, waehle, heute }; }
if (typeof document === 'undefined') return;

const LISTE = (typeof SEQORA_WITZE !== 'undefined' && SEQORA_WITZE) || [];
if (!LISTE.length) return;
const lies = k => { try { return JSON.parse(localStorage.getItem(k) || '{}') || {}; } catch { return {}; } };
const schreib = (k, o) => { try { localStorage.setItem(k, JSON.stringify(o)); } catch { } };
const an = () => lies(SKEY).witz !== false;
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

const css = `
.witz{max-width:1360px;margin:0 auto;padding:0 max(4vw,16px);display:flex;justify-content:flex-end}
.witz[hidden]{display:none}
.witz-in{position:relative;max-width:440px;background:var(--bg);border:1px solid var(--line);border-radius:14px;padding:10px 76px 11px 14px;font-size:14px;line-height:1.5;color:var(--ink);margin:-4px 0 12px}
.witz-k{display:flex;align-items:center;gap:6px;font-size:11.5px;font-weight:600;letter-spacing:.07em;text-transform:uppercase;color:var(--accent,var(--mute));margin-bottom:3px}
.witz-k svg{flex:none}
.witz-t{margin:0;text-wrap:pretty}
.witz-p{margin:4px 0 0;color:var(--mute);font-style:italic}
.witz-p.neu{animation:witzEin .35s ease-out}
.witz-a{margin-top:4px;border:0;background:none;padding:0;color:var(--ben);text-decoration:underline;cursor:pointer;font:inherit;font-size:13.5px}
.witz-b{position:absolute;top:7px;right:7px;display:flex;gap:2px}
.witz-b button{width:30px;height:30px;border-radius:8px;border:0;background:transparent;color:var(--mute);cursor:pointer;display:grid;place-items:center;font-size:17px;line-height:1}
.witz-b button:hover{color:var(--ink);background:var(--soft)}
.witz-in.neu .witz-t{animation:witzEin .35s ease-out}
@keyframes witzEin{from{opacity:0;transform:translateY(3px)}to{opacity:1;transform:none}}
@media(prefers-reduced-motion:reduce){.witz-p.neu,.witz-in.neu .witz-t{animation:none}}
@media(min-width:1500px){.witz{max-width:1880px}}
@media(max-width:600px){.witz-in{max-width:none;width:100%;margin-top:0}}
@media print{.witz{display:none!important}}
`;
document.head.insertAdjacentHTML('beforeend', `<style id="witz-css">${css}</style>`);

const box = document.createElement('aside');
box.className = 'witz'; box.id = 'witz'; box.setAttribute('aria-label', 'Laborwitz des Tages');
const kopf = document.querySelector('header.top');
if (kopf) kopf.after(box); else document.body.prepend(box);

const tasse = '<svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 8h13v6a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5z"/><path d="M17 10h1.5a2.5 2.5 0 0 1 0 5H17"/><path d="M8 2.5c-.6.8-.6 1.7 0 2.5M12 2.5c-.6.8-.6 1.7 0 2.5"/></svg>';
const neuIcon = '<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 11a8 8 0 1 0-2.3 5.7"/><path d="M20 4v7h-7"/></svg>';

function zeige(index, animiert) {
  const w = LISTE[index], qa = Array.isArray(w);
  box.innerHTML = `<div class="witz-in${animiert ? ' neu' : ''}"><div class="witz-k">${tasse}Laborwitz des Tages</div>
<p class="witz-t">${esc(qa ? w[0] : w)}</p>${qa ? `<button type="button" class="witz-a" aria-expanded="false">Auflösung</button><p class="witz-p" hidden>${esc(w[1])}</p>` : ''}
<div class="witz-b"><button type="button" class="witz-neu" title="Noch einer" aria-label="Noch ein Witz">${neuIcon}</button><button type="button" class="witz-x" title="Für heute ausblenden (dauerhaft im Zahnrad-Menü)" aria-label="Für heute ausblenden">×</button></div></div>`;
}

function aktuellerIndex() {
  const s = lies(WKEY), tag = heute();
  if (s.tag === tag && s.id) { const i = LISTE.findIndex(w => schluessel(w) === s.id); if (i >= 0) return i; }
  const r = waehle(LISTE, s.gesehen, s.id);
  schreib(WKEY, { ...s, tag, id: r.id, gesehen: r.gesehen });
  return r.index;
}

function render(animiert) {
  const s = lies(WKEY);
  if (!an() || s.aus === heute()) { box.hidden = true; box.innerHTML = ''; return; }
  box.hidden = false; zeige(aktuellerIndex(), animiert);
}

box.addEventListener('click', e => {
  if (e.target.closest('.witz-a')) {
    const b = e.target.closest('.witz-a'), p = box.querySelector('.witz-p');
    p.hidden = false; p.classList.add('neu'); b.remove(); return;
  }
  if (e.target.closest('.witz-neu')) {
    const s = lies(WKEY), r = waehle(LISTE, s.gesehen, s.id);
    schreib(WKEY, { ...s, tag: heute(), id: r.id, gesehen: r.gesehen });
    zeige(r.index, true); box.querySelector('.witz-neu').focus(); return;
  }
  if (e.target.closest('.witz-x')) { const s = lies(WKEY); s.aus = heute(); schreib(WKEY, s); render(); }
});

// Schalter im Zahnrad-Menü
const chips = document.getElementById('witzChips');
function renderChips() {
  if (!chips) return; const v = an();
  chips.innerHTML = [[true, 'An'], [false, 'Aus']].map(([x, t]) => `<button class="chip" role="radio" data-witz-v="${x}" aria-checked="${v === x}" aria-pressed="${v === x}">${t}</button>`).join('');
}
if (chips) {
  chips.addEventListener('click', e => {
    const b = e.target.closest('[data-witz-v]'); if (!b) return;
    const o = lies(SKEY); o.witz = b.dataset.witzV === 'true'; schreib(SKEY, o);
    if (o.witz) { const s = lies(WKEY); delete s.aus; schreib(WKEY, s); }
    renderChips(); render(true);
  });
  const g = document.getElementById('gear'); if (g) g.addEventListener('click', renderChips);
  renderChips();
}
window.addEventListener('storage', e => { if (e.key === SKEY || e.key === WKEY) { renderChips(); render(); } });
render();
})();
