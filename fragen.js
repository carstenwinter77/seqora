/* Seqora – „Fragen an die Fachperson“
   Offene fachliche Entscheidungen, die die App bewusst nicht selbst trifft. Die Fachperson (Frank)
   beantwortet sie direkt in der App; die Antworten gehen über denselben Relay wie „Änderung vorschlagen“
   als ein GitHub-Issue (öffentlich sichtbar) an das Repository. Entwürfe bleiben bis zum Absenden
   nur in diesem Browser. Es werden keine Falldaten mitgeschickt.
   Neue Fragen: unten in FRAGEN ergänzen und FRAGEN_STAND erhöhen. */
(()=>{
'use strict';
const RELAY_URL='https://seqora-vorschlag.carsten-winter77.workers.dev';
const REPO='carstenwinter77/seqora';
const FRAGEN_STAND='2026-12-08';
const LS='seqora-fachfragen';
const FRAGEN=[
 {id:'pm2-abdeckung',titel:'PM2 und gnomAD-Abdeckung',
  text:'Ab welcher mittleren Abdeckung in gnomAD (z. B. 20-fach in Exomen oder Genomen) darf „Variante fehlt in gnomAD“ als PM2 (unterstützend) gelten?',
  stand:'Bisher schlägt die App PM2 nie automatisch vor, sondern zeigt nur „fehlt“ mit der Abdeckung an.'},
 {id:'widerspruch-2015',titel:'Widersprüchliche Evidenz (Richards 2015, Tabelle 5)',
  text:'Die App meldet „VUS (widersprüchlich)“, wenn eine Seite eine Klasse erreicht und die andere mindestens ein starkes Kriterium hat (z. B. BS1 stark gegen PS3 stark + PP3 stark). Ist das richtig? Sollen auch unterstützende benigne Kriterien (z. B. BP4) als Widerspruch gelten?',
  stand:'Bisher zählen nur starke bzw. alleinstehende Kriterien der Gegenseite als Widerspruch.'},
 {id:'ba1-kennzahl',titel:'BA1: Allelfrequenz oder FAF95',
  text:'Soll BA1 auf der einfachen Allelfrequenz der Gruppe (wie bei Ghosh 2018) oder auf der Filter-Allelfrequenz FAF95 beruhen?',
  stand:'Bisher FAF95, Schwelle 5 %, mindestens 2.000 Allele in der Gruppe, BA1-Ausnahmeliste eingebaut.'},
 {id:'vcep-profile',titel:'Krankheitsspezifische Regeln (VCEP)',
  text:'Welche genspezifischen ClinGen-Regeln sollen zuerst eingebaut werden (z. B. ENIGMA für BRCA1/BRCA2)? Welche Gene bzw. Erkrankungen kommen in Ihrer Praxis am häufigsten vor?',
  stand:'Bisher nur allgemeines Regelwerk; krankheitsabhängige Schwellen (BS1, PM2) werden nicht automatisch angewendet.'},
 {id:'pvs1-baum',titel:'PVS1-Entscheidungsbaum',
  text:'Soll der PVS1-Entscheidungsbaum (Abou Tayoun 2018) als geführte Fragen in die App? Wenn ja: in welcher Reihenfolge (Mechanismus, NMD, letztes Exon, alternatives Spleißen, alternativer Start)?',
  stand:'Bisher erscheint PVS1 nur als Hinweis; die Stärke wählt die Fachperson.'}
];
const $=id=>document.getElementById(id);
const store={get(){try{return JSON.parse(localStorage.getItem(LS)||'{}')}catch{return{}}},put(o){try{localStorage.setItem(LS,JSON.stringify(o))}catch{}}};

const css=`
.ff-btn{display:inline-flex;align-items:center;gap:8px;height:44px;padding:0 14px;border-radius:12px;border:1px solid var(--accent,#087c74);background:transparent;color:var(--accent,#087c74);cursor:pointer;font-weight:600;font-size:15px;white-space:nowrap}
.ff-btn:hover{background:color-mix(in srgb,var(--accent,#087c74) 10%,transparent)}
.ff-btn .n{display:inline-grid;place-items:center;min-width:22px;height:22px;padding:0 6px;border-radius:11px;background:var(--accent,#087c74);color:var(--bg,#fff);font-size:13px}
@media(max-width:600px){.ff-btn .t{display:none}.ff-btn{padding:0 10px}}
.ff-dlg{width:min(680px,calc(100vw - 24px));max-height:calc(100vh - 24px);border:1px solid var(--line);border-radius:14px;padding:0;background:var(--bg);color:var(--ink);box-shadow:0 20px 60px rgb(0 0 0/.3)}
.ff-dlg::backdrop{background:rgb(10 15 25/.45)}
.ff-dlg .hd{display:flex;align-items:flex-start;gap:10px;padding:16px 18px 4px;position:sticky;top:0;background:var(--bg);z-index:1}.ff-dlg h2{font-size:19px;margin:4px 0 0}
.ff-dlg .x{margin-left:auto;width:32px;height:32px;border-radius:50%;border:1px solid var(--line);background:transparent;color:var(--mute);font-size:18px;cursor:pointer;flex:none}
.ff-body{padding:0 18px 18px}
.ff-q{margin-top:18px;padding-top:14px;border-top:1px solid var(--line)}
.ff-q h3{font-size:16px;margin:0 0 6px}.ff-q p{margin:4px 0}.ff-q .st{font-size:13px;color:var(--mute)}
.ff-q textarea{width:100%;min-height:84px;margin-top:8px;resize:vertical;font:inherit;font-size:15px;padding:10px;border:1px solid var(--line);border-radius:10px;background:var(--bg);color:var(--ink);box-sizing:border-box}
.ff-q.done h3::after{content:" ✓";color:var(--accent,#087c74)}
.ff-row{display:flex;gap:10px;flex-wrap:wrap;align-items:center;margin-top:16px}
.ff-body label.lab{display:block;font-size:14px;font-weight:500;margin-top:16px}
.ff-body input{width:100%;box-sizing:border-box}
.ff-msg{margin-top:12px;font-size:14px}.ff-msg.err{color:var(--pat)}
.ff-note{font-size:13px;color:var(--mute);margin-top:10px}
`;
document.head.insertAdjacentHTML('beforeend',`<style id="ff-css">${css}</style>`);

// Schaltfläche im Kopf, neben „Änderung vorschlagen“
const btn=document.createElement('button');
btn.type='button';btn.className='ff-btn vk-ui';btn.id='ff-open';btn.setAttribute('aria-haspopup','dialog');
btn.title='Offene fachliche Fragen beantworten';
function zaehle(){const s=store.get(),offen=FRAGEN.filter(f=>!(s.gesendet||{})[f.id]).length;btn.innerHTML=`<span class="t">Fragen an die Fachperson</span><span class="n" aria-label="${offen} offen">${offen}</span>`;btn.hidden=false}
function einhaengen(){const tools=document.querySelector('.vk-tools')||($('gear')&&$('gear').parentNode);
  if(tools){tools.insertBefore(btn,tools.firstChild)}else{btn.style.cssText='position:fixed;right:12px;bottom:12px;z-index:2147483000;background:var(--bg)';document.body.append(btn)}}
einhaengen();zaehle();

const dlg=document.createElement('dialog');dlg.className='ff-dlg vk-ui';dlg.setAttribute('aria-labelledby','ff-title');
dlg.innerHTML=`<div class="hd"><div><h2 id="ff-title">Fragen an die Fachperson</h2><p class="ff-note" style="margin:4px 0 0">Diese Punkte entscheidet die App bewusst nicht selbst. Stand ${FRAGEN_STAND}. Einzelne Fragen dürfen leer bleiben.</p></div><button type="button" class="x" id="ff-x" aria-label="Schließen">×</button></div>
<div class="ff-body">
 <div id="ff-list"></div>
 <label class="lab" for="ff-name">Ihr Name (optional)</label><input id="ff-name" autocomplete="name">
 <div id="ff-pwrow"${RELAY_URL?'':' hidden'}><label class="lab" for="ff-pw">Zugangswort (wie bei „Änderung vorschlagen“, wird nicht gespeichert)</label><input id="ff-pw" type="password" autocomplete="off"></div>
 <div class="ff-row"><button type="button" class="btn" id="ff-send">Antworten absenden</button><button type="button" class="btn ghost" id="ff-copy">Text kopieren</button></div>
 <div class="ff-msg" id="ff-msg" aria-live="polite"></div>
 <p class="ff-note"><b>Öffentlich sichtbar:</b> Die Antworten werden als Issue unter github.com/${REPO}/issues gespeichert. Bitte keine Patientendaten. Entwürfe bleiben bis zum Absenden nur in diesem Browser.</p>
</div>`;
document.body.append(dlg);

function render(){const s=store.get(),e=s.entwurf||{},g=s.gesendet||{};
  $('ff-list').innerHTML='';
  FRAGEN.forEach((f,i)=>{const d=document.createElement('section');d.className='ff-q'+(g[f.id]?' done':'');
    const h=document.createElement('h3');h.id='ff-h-'+f.id;h.textContent=`${i+1}. ${f.titel}`;
    const p=document.createElement('p');p.textContent=f.text;
    const st=document.createElement('p');st.className='st';st.textContent=f.stand+(g[f.id]?` Bereits beantwortet am ${g[f.id]}.`:'');
    const t=document.createElement('textarea');t.id='ff-a-'+f.id;t.setAttribute('aria-labelledby',h.id);t.placeholder='Antwort';t.value=e[f.id]||'';
    t.addEventListener('input',()=>{const o=store.get();o.entwurf=o.entwurf||{};o.entwurf[f.id]=t.value;store.put(o)});
    d.append(h,p,st,t);$('ff-list').append(d)});
  $('ff-name').value=s.name||'';$('ff-pw').value='';msg('')}
function msg(t,err){const m=$('ff-msg');m.textContent=t;m.className='ff-msg'+(err?' err':'')}
function antworten(){return FRAGEN.map(f=>({f,a:($('ff-a-'+f.id).value||'').trim()})).filter(x=>x.a)}
function build(){const A=antworten(),name=$('ff-name').value.trim();
  const title=`Fachfragen beantwortet (${A.length} von ${FRAGEN.length})${name?' – '+name.slice(0,40):''}`;
  const body=`<!-- seqora-vorschlag v1 -->
<!-- seqora-fachfragen ${FRAGEN_STAND} -->
### Antworten auf die Fachfragen

${A.map(({f,a})=>`#### ${f.titel}\n**Frage:** ${f.text}\n\n**Antwort:**\n${a.replace(/\r/g,'')}\n`).join('\n')}
- **Von:** ${name||'(ohne Namen)'}
- **Fragenstand:** ${FRAGEN_STAND}
- **Zeit:** ${new Date().toISOString()}`;
  return{title,body,A,name}}

btn.addEventListener('click',e=>{e.stopPropagation();render();dlg.showModal()});
$('ff-x').addEventListener('click',()=>dlg.close());
dlg.addEventListener('click',e=>{if(e.target===dlg)dlg.close()});
$('ff-name').addEventListener('input',()=>{const o=store.get();o.name=$('ff-name').value.trim();store.put(o)});
$('ff-copy').addEventListener('click',async()=>{const{title,body,A}=build();if(!A.length){msg('Bitte mindestens eine Frage beantworten.',1);return}
  try{await navigator.clipboard.writeText(title+'\n\n'+body);msg('Kopiert. Der Text kann z. B. per E-Mail geschickt werden.')}catch{msg('Kopieren nicht möglich.',1)}});
$('ff-send').addEventListener('click',async()=>{const{title,body,A}=build();if(!A.length){msg('Bitte mindestens eine Frage beantworten.',1);return}
  if(!RELAY_URL){const u=`https://github.com/${REPO}/issues/new?title=${encodeURIComponent(title)}&body=${encodeURIComponent(body)}`;window.open(u.slice(0,7900),'_blank','noopener');msg('GitHub wurde geöffnet. Dort „Create“ drücken.');return}
  $('ff-send').disabled=true;msg('Wird gesendet …');
  try{const r=await fetch(RELAY_URL,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({title,body,passwort:$('ff-pw').value})});
    const j=await r.json().catch(()=>({}));if(!r.ok)throw new Error(j.fehler||('Fehler '+r.status));
    const o=store.get(),heute=new Date().toLocaleDateString('de-DE');o.gesendet=o.gesendet||{};o.entwurf=o.entwurf||{};
    for(const{f}of A){o.gesendet[f.id]=heute;delete o.entwurf[f.id]}store.put(o);zaehle();render();
    msg('Danke! Antworten gespeichert'+(j.nummer?` (Nr. ${j.nummer})`:'')+'.')}
  catch(err){msg('Senden fehlgeschlagen: '+err.message+'. Der Entwurf bleibt erhalten; „Text kopieren“ sichert ihn.',1)}
  finally{$('ff-send').disabled=false}});
})();
