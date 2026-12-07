/* Seqora – Markiermodus „Änderung vorschlagen“
   Jede Stelle der Seite lässt sich anklicken und mit einem Änderungswunsch versehen.
   Jeder Wunsch wird ein GitHub-Issue im Repo seqora (ein Wunsch = ein Issue; erledigt = Issue geschlossen).
   Übertragung:
   - RELAY_URL gesetzt: Versand direkt aus der Seite an einen kleinen Relay-Dienst (siehe relay/),
     der das Issue mit einem geheim hinterlegten Token anlegt. Kein Token in dieser Datei!
   - RELAY_URL leer: GitHub öffnet sich in einem neuen Tab mit vorausgefülltem Issue;
     dort nur noch „Create“ drücken (braucht ein kostenloses GitHub-Konto).
   Datenschutz: Es werden nur der eingegebene Text, die technische Kennung der markierten Stelle und
   Anzeigeeinstellungen übertragen. Falldaten (Bereiche mit data-private: Variante, Status, Ergebnis,
   Bericht, Notiz, Verlauf, Links) werden nie übernommen. Das Zugangswort wird nicht gespeichert.
   Vor dem Senden zeigt eine Vorschau den vollständigen, öffentlich sichtbaren Text. */
(()=>{
'use strict';
const RELAY_URL='https://seqora-vorschlag.carsten-winter77.workers.dev';
const REPO='carstenwinter77/seqora';
const LS='seqora-vorschlag';
const $=id=>document.getElementById(id);
const store={get(){try{return JSON.parse(localStorage.getItem(LS)||'{}')}catch{return{}}},put(o){try{localStorage.setItem(LS,JSON.stringify(o))}catch{}}};
// Früher gespeichertes Zugangswort entfernen
{const s0=store.get();if('pw' in s0){delete s0.pw;store.put(s0)}}
const PRIVAT='[data-private]';

/* ---------- Oberfläche ---------- */
const css=`
.vk-tools{display:flex;gap:8px;align-items:flex-start;flex:none;align-self:flex-start}
.vk-tools .gear{align-self:auto}
.vk-btn{display:inline-flex;align-items:center;gap:8px;height:44px;padding:0 14px;border-radius:12px;border:1px solid var(--line);background:transparent;color:var(--mute);cursor:pointer;font-weight:500;font-size:15px;white-space:nowrap}
.vk-btn:hover{color:var(--ink);border-color:var(--mute)}
.vk-btn[aria-pressed=true]{background:var(--vus);border-color:var(--vus);color:var(--bg)}
@media(max-width:600px){.vk-btn .t{display:none}.vk-btn{width:44px;padding:0;justify-content:center}}
.vk-bar{position:fixed;left:50%;top:12px;transform:translateX(-50%);z-index:2147483000;display:none;align-items:center;gap:12px;padding:8px 8px 8px 16px;border-radius:12px;background:var(--vus);color:var(--bg);font-weight:500;box-shadow:0 8px 30px rgb(0 0 0/.25);width:max-content;max-width:calc(100vw - 24px)}
.vk-bar button{height:36px;padding:0 12px;border-radius:8px;border:0;background:var(--bg);color:var(--ink);font-weight:600;cursor:pointer;flex:none}
body.vk-on .vk-bar{display:flex}
body.vk-on,body.vk-on *{cursor:crosshair!important}
body.vk-on .vk-ui,body.vk-on .vk-ui *{cursor:auto!important}
.vk-hover,.vk-sel{position:fixed;z-index:2147482999;pointer-events:none;border:2px dashed var(--vus);border-radius:6px;background:color-mix(in srgb,var(--vus) 12%,transparent);display:none}
.vk-sel{border-style:solid;border-width:3px}
.vk-dlg{width:min(520px,calc(100vw - 24px));max-height:calc(100vh - 24px);border:1px solid var(--line);border-radius:14px;padding:0;background:var(--bg);color:var(--ink);box-shadow:0 20px 60px rgb(0 0 0/.3)}
.vk-dlg::backdrop{background:rgb(10 15 25/.25)}
.vk-dlg .hd{display:flex;align-items:center;gap:10px;padding:16px 18px 0}.vk-dlg h2{font-size:18px}
.vk-dlg .x{margin-left:auto;width:32px;height:32px;border-radius:50%;border:1px solid var(--line);background:transparent;color:var(--mute);font-size:18px;cursor:pointer}
.vk-body{padding:4px 18px 18px}
.vk-what{margin-top:12px;padding:10px 12px;border-radius:10px;background:var(--soft);font-size:14px}
.vk-what b{font-weight:600}.vk-what q{display:block;margin-top:4px;color:var(--mute);overflow-wrap:anywhere}
.vk-what button{margin-top:8px;height:32px;padding:0 10px;border-radius:8px;border:1px solid var(--line);background:var(--bg);font-size:13px;cursor:pointer}
.vk-body textarea{min-height:120px;margin-top:6px;resize:vertical}
.vk-body .lab{display:block;font-size:14px;font-weight:500;margin:16px 0 0}
.vk-body .ck{display:flex;gap:8px;align-items:flex-start;margin-top:12px;font-size:14px}.vk-body .ck input{width:auto;min-height:0;margin-top:3px}
.vk-row{display:flex;gap:10px;flex-wrap:wrap;align-items:center;margin-top:16px}
.vk-msg{margin-top:12px;font-size:14px}.vk-msg.err{color:var(--pat)}
.vk-note{font-size:13px;color:var(--mute);margin-top:10px}
.vk-prev{margin-top:12px}.vk-prev pre{max-height:220px;overflow:auto;font-size:12px;white-space:pre-wrap;overflow-wrap:anywhere;background:var(--soft);padding:10px;border-radius:8px}
`;
document.head.insertAdjacentHTML('beforeend',`<style id="vk-css">${css}</style>`);

const pencil='<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/></svg>';
const btn=document.createElement('button');
btn.type='button';btn.className='vk-btn vk-ui';btn.id='vk-toggle';btn.setAttribute('aria-pressed','false');
btn.title='Änderung vorschlagen: danach eine Stelle der Seite antippen';
btn.innerHTML=pencil+'<span class="t">Änderung vorschlagen</span>';
const gear=$('gear');
if(gear&&gear.parentNode){const tools=document.createElement('div');tools.className='vk-tools';gear.parentNode.insertBefore(tools,gear);tools.append(btn,gear)}
else{btn.style.cssText='position:fixed;left:12px;bottom:12px;z-index:2147483000;background:var(--bg)';document.body.append(btn)}

const bar=document.createElement('div');bar.className='vk-bar vk-ui';bar.setAttribute('role','status');
bar.innerHTML='<span>Tippe auf die Stelle, die geändert werden soll.</span><button type="button" id="vk-end">Beenden</button>';
const hov=document.createElement('div');hov.className='vk-hover';
const sel=document.createElement('div');sel.className='vk-sel';
document.body.append(bar,hov,sel);

const dlg=document.createElement('dialog');dlg.className='vk-dlg vk-ui';dlg.setAttribute('aria-labelledby','vk-title');
dlg.innerHTML=`<div class="hd"><h2 id="vk-title">Änderung vorschlagen</h2><button type="button" class="x" id="vk-x" aria-label="Schließen">×</button></div>
<div class="vk-body">
 <div class="vk-what" id="vk-what"></div>
 <label class="lab" for="vk-text">Was soll anders sein?</label>
 <textarea id="vk-text" placeholder="z. B. Hier fehlt der Hinweis auf … / Diese Regel sollte bei … nicht greifen / Text unverständlich, besser: …"></textarea>
 <label class="lab" for="vk-name">Ihr Name (optional, wird gemerkt)</label>
 <input id="vk-name" autocomplete="name">
 <div id="vk-pwrow" hidden><label class="lab" for="vk-pw">Zugangswort (wird nicht gespeichert)</label><input id="vk-pw" type="password" autocomplete="off"></div>
 <details class="vk-prev"><summary>Vorschau: genau dieser Text wird gesendet</summary><pre id="vk-prev"></pre></details>
 <div class="vk-row"><button type="button" class="btn" id="vk-send">Absenden</button><button type="button" class="btn ghost" id="vk-copy">Text kopieren</button></div>
 <div class="vk-msg" id="vk-msg" aria-live="polite"></div>
 <p class="vk-note" id="vk-how"></p>
 <p class="vk-note"><b>Öffentlich sichtbar:</b> Der Vorschlag wird als Issue unter github.com/carstenwinter77/seqora/issues gespeichert und ist für alle lesbar. Bitte keine Patientendaten und keine Falldaten eintragen. Variante, Ergebnis, Bericht und Notiz werden nicht mitgeschickt.</p>
</div>`;
document.body.append(dlg);
$('vk-pwrow').hidden=!RELAY_URL;
$('vk-how').textContent=RELAY_URL?'Der Vorschlag wird direkt gespeichert.':'Nach „Absenden“ öffnet sich GitHub in einem neuen Tab mit Ihrem fertig ausgefüllten Vorschlag. Dort nur noch unten auf „Create“ drücken.';

/* ---------- Markiermodus ---------- */
let on=false,cur=null,picked=null;
const isUI=el=>!!(el&&el.closest&&el.closest('.vk-ui'));
const PICK='button,a,input,select,textarea,label,summary,h1,h2,h3,h4,p,li,td,th,img,svg,output,.chip,.num,.hint,.detected,.status';
function pickFrom(t){if(!t||t.nodeType!==1)return null;let el=t.closest(PICK)||t;if(el.ownerSVGElement)el=el.ownerSVGElement;if(el.tagName==='svg'&&el.parentElement&&el.parentElement.closest('button,a'))el=el.parentElement.closest('button,a');return el===document.body||el===document.documentElement?null:el}
function box(div,el){if(!el){div.style.display='none';return}const r=el.getBoundingClientRect();Object.assign(div.style,{display:'block',left:(r.left-3)+'px',top:(r.top-3)+'px',width:(r.width+6)+'px',height:(r.height+6)+'px'})}
function setMode(v){on=v;document.body.classList.toggle('vk-on',v);btn.setAttribute('aria-pressed',String(v));if(!v){cur=null;box(hov,null)}}
btn.addEventListener('click',e=>{e.stopPropagation();setMode(!on)});
$('vk-end').addEventListener('click',()=>setMode(false));
document.addEventListener('mousemove',e=>{if(!on||dlg.open)return;const el=isUI(e.target)?null:pickFrom(e.target);if(el!==cur){cur=el;box(hov,el)}},true);
const block=e=>{if(!on||dlg.open||isUI(e.target))return;e.preventDefault();e.stopPropagation();e.stopImmediatePropagation()};
['pointerdown','mousedown','mouseup','pointerup','dblclick','submit','change','input'].forEach(t=>document.addEventListener(t,block,{capture:true,passive:false}));
document.addEventListener('click',e=>{if(!on||dlg.open||isUI(e.target))return;e.preventDefault();e.stopPropagation();e.stopImmediatePropagation();const el=pickFrom(e.target);if(el)openFor(el)},true);
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&on&&!dlg.open)setMode(false)},true);
addEventListener('scroll',()=>{if(picked&&dlg.open)box(sel,picked);if(cur&&on)box(hov,cur)},true);
addEventListener('resize',()=>{if(picked&&dlg.open)box(sel,picked)});

/* ---------- Beschreibung der markierten Stelle ---------- */
const clean=s=>(s||'').replace(/\s+/g,' ').trim();
const short=(s,n)=>s.length>n?s.slice(0,n-1)+'…':s;
const istPrivat=el=>!!(el.closest&&el.closest(PRIVAT));
function textOf(el){
  if(istPrivat(el))return'(Falldaten – nicht übertragen)';
  if(el.matches('input,textarea,select'))return clean(el.getAttribute('aria-label')||el.placeholder||(el.labels&&el.labels[0]&&el.labels[0].innerText)||el.name||el.id);
  if(el.tagName==='IMG')return clean(el.alt||el.getAttribute('src'));
  const c=el.cloneNode(true);c.querySelectorAll('.help,svg,script,style,input,textarea,select,'+PRIVAT).forEach(n=>n.remove());
  const w=document.createTreeWalker(c,NodeFilter.SHOW_TEXT);const a=[];while(w.nextNode())a.push(w.currentNode.nodeValue);
  return clean(a.join(' '))||clean(el.getAttribute('aria-label')||el.title)}
function cssPath(el){const parts=[];let n=el;while(n&&n.nodeType===1&&n!==document.body&&parts.length<6){
  if(n.id&&!/^vk-/.test(n.id)){parts.unshift('#'+CSS.escape(n.id));break}
  let p=n.tagName.toLowerCase();const cl=[...n.classList].filter(c=>!/^vk-/.test(c)).slice(0,2);if(cl.length)p+='.'+cl.map(c=>CSS.escape(c)).join('.');
  const par=n.parentElement;if(par){const same=[...par.children].filter(s=>s.tagName===n.tagName);if(same.length>1)p+=`:nth-of-type(${same.indexOf(n)+1})`}
  parts.unshift(p);n=n.parentElement}return parts.join(' > ')}
function areaOf(el){const sec=el.closest('section,aside,header,dialog,details,.card,.num')||el.closest('main');if(!sec)return'Seite';
  const h=sec.querySelector('h1,h2,h3,summary,b');let t=h?textOf(h):'';if(!t)t=sec.getAttribute('aria-label')||'';
  if(el.closest('header'))t='Kopfbereich';return clean(t)||sec.tagName.toLowerCase()}
function attrs(el){const o={};if(el.id)o.id=el.id;if(istPrivat(el))return o;
  ['aria-label','data-help-label','data-help-slot','name','role'].forEach(a=>{const v=el.getAttribute(a);if(v)o[a]=short(v,120)});return o}
function describe(el){const r=el.getBoundingClientRect();const set=(()=>{try{return JSON.parse(localStorage.getItem('seqora-einstellungen')||'{}')}catch{return{}}})();
  return{bereich:areaOf(el),text:short(textOf(el),300),element:el.tagName.toLowerCase(),selektor:cssPath(el),attribute:attrs(el),
    position:{x:Math.round(r.left+scrollX),y:Math.round(r.top+scrollY),breite:Math.round(r.width),hoehe:Math.round(r.height)},
    fenster:{breite:innerWidth,hoehe:innerHeight,scrollY:Math.round(scrollY),pixelratio:devicePixelRatio},
    darstellung:{theme:set.theme||'system',zoom:set.zoom||1,dunkel:matchMedia('(prefers-color-scheme: dark)').matches},
    seite:location.origin+location.pathname,seitenstand:document.lastModified}}

function renderWhat(){const d=describe(picked);$('vk-what').innerHTML='';const b=document.createElement('b');b.textContent=d.bereich;
  const s=document.createElement('span');s.textContent=' › '+d.element;const q=document.createElement('q');q.textContent=d.text||'(ohne Text)';
  const up=document.createElement('button');up.type='button';up.textContent='Größeren Bereich markieren';up.disabled=!picked.parentElement||picked.parentElement===document.body||picked.parentElement.tagName==='MAIN';
  up.onclick=()=>{picked=picked.parentElement;box(sel,picked);renderWhat();vorschau()};
  $('vk-what').append(b,s,q,up)}

function openFor(el){picked=el;box(hov,null);box(sel,el);renderWhat();const s=store.get();$('vk-name').value=s.name||'';$('vk-pw').value='';warnte=false;
  $('vk-text').value='';vorschau();$('vk-msg').textContent='';$('vk-msg').className='vk-msg';$('vk-send').disabled=false;dlg.showModal();$('vk-text').focus()}
function closeDlg(){dlg.close()}
dlg.addEventListener('close',()=>{box(sel,null);picked=null});
$('vk-x').addEventListener('click',closeDlg);
dlg.addEventListener('click',e=>{if(e.target===dlg)closeDlg()});

/* ---------- Issue-Text ---------- */
function build(){const wunsch=$('vk-text').value.trim();const name=$('vk-name').value.trim();const d=describe(picked);
  const title='Vorschlag: '+short(clean(wunsch),70)+(d.bereich?` [${short(d.bereich,30)}]`:'');
  const meta={version:2,von:name||null,zeit:new Date().toISOString(),...d};
  const body=`<!-- seqora-vorschlag v1 -->
### Wunsch
${wunsch}

### Markierte Stelle
- **Bereich:** ${d.bereich}
- **Element:** \`${d.element}\` – „${d.text.replace(/`/g,"'")}“
- **Selektor:** \`${d.selektor.replace(/`/g,"'")}\`
- **Von:** ${name||'(ohne Namen)'}

<details><summary>Technische Angaben</summary>

\`\`\`json
${JSON.stringify(meta,null,2)}
\`\`\`
</details>`;
  return{title,body,wunsch,name}}

$('vk-copy').addEventListener('click',async()=>{const{title,body,wunsch}=build();if(!wunsch){msg('Bitte zuerst den Wunsch eintragen.',1);return}
  try{await navigator.clipboard.writeText(title+'\n\n'+body);msg('Kopiert. Sie können den Text z. B. per E-Mail schicken.')}catch{msg('Kopieren nicht möglich.',1)}});
function vorschau(){if(!picked)return;const{title,body}=build();$('vk-prev').textContent=title+'\n\n'+body}
let warnte=false;
['vk-text','vk-name'].forEach(i=>$(i).addEventListener('input',()=>{warnte=false;vorschau()}));
// Enthält der Freitext die aktuell eingegebene Variante? Dann einmal nachfragen.
function enthaeltFall(t){const q=$('q')?$('q').value.trim():'';return q.length>=4&&t.toLowerCase().includes(q.toLowerCase())}
function msg(t,err){const m=$('vk-msg');m.textContent=t;m.className='vk-msg'+(err?' err':'')}

$('vk-send').addEventListener('click',async()=>{const{title,body,wunsch,name}=build();if(!wunsch){msg('Bitte zuerst den Wunsch eintragen.',1);$('vk-text').focus();return}
  if(enthaeltFall(title+body)&&!warnte){warnte=true;msg('Der Text enthält die aktuell eingegebene Variante und wird öffentlich sichtbar. Bitte prüfen; erneut „Absenden“ drücken, um trotzdem zu senden.',1);return}
  const s=store.get();s.name=name;delete s.pw;store.put(s);
  if(!RELAY_URL){
    let b=body;const base=`https://github.com/${REPO}/issues/new?title=${encodeURIComponent(title)}&body=`;
    while(base.length+encodeURIComponent(b).length>7500&&b.length>200)b=b.slice(0,Math.floor(b.length*.85))+'\n…(gekürzt)';
    window.open(base+encodeURIComponent(b),'_blank','noopener');
    msg('GitHub wurde in einem neuen Tab geöffnet. Dort „Create“ drücken, dann ist der Vorschlag gespeichert.');return}
  $('vk-send').disabled=true;msg('Wird gesendet …');
  try{const r=await fetch(RELAY_URL,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({title,body,passwort:$('vk-pw').value})});
    const j=await r.json().catch(()=>({}));
    if(!r.ok)throw new Error(j.fehler||('Fehler '+r.status));
    msg('Danke! Vorschlag gespeichert'+(j.nummer?` (Nr. ${j.nummer})`:'')+'.');setTimeout(()=>{if(dlg.open)closeDlg()},1800)}
  catch(err){$('vk-send').disabled=false;msg('Senden fehlgeschlagen: '+err.message+'. Sie können den Text mit „Text kopieren“ sichern.',1)}});
})();
