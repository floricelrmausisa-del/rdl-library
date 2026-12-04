{
const $=s=>document.querySelector(s);
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const LS={get(k){try{return localStorage.getItem(k)}catch(e){return null}},set(k,v){try{localStorage.setItem(k,v)}catch(e){}}};
const ICON={sun:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>',
moon:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M20 14.5A8 8 0 0 1 9.5 4 8 8 0 1 0 20 14.5z"/></svg>',
check:'<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M3 8.5l3.2 3L13 4.5"/></svg>'};
const ART='<svg class="art" viewBox="0 0 240 110" fill="none" stroke="currentColor" stroke-width="1.2"><rect x="20" y="20" width="60" height="78" rx="4"/><rect x="34" y="12" width="60" height="78" rx="4" fill="var(--panel)"/><path d="M44 30h40M44 40h30M44 50h36"/><circle cx="160" cy="55" r="34"/><ellipse cx="160" cy="55" rx="34" ry="12"/><ellipse cx="160" cy="55" rx="12" ry="34"/><path d="M94 51h32"/><circle cx="126" cy="51" r="2.5" fill="currentColor"/></svg>';

/* ---------- state ---------- */
const S={leads:new Map(),companies:new Map(),tab:'leads',q:'',fSrc:'',fVer:'',fCo:'',fPapers:false,sort:'name',leadQ:'',coQ:'',openCo:null,
  signedOut:true,me:null,canWrite:true,mode:'loading'};
let sb=null;

/* ---------- theme ---------- */
const effTheme=()=>document.documentElement.dataset.theme||(matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light');
function applyTheme(t){if(t)document.documentElement.dataset.theme=t;$('#theme').innerHTML=effTheme()==='dark'?ICON.sun:ICON.moon}
applyTheme(LS.get('rdl-theme'));
$('#theme').onclick=()=>{const t=effTheme()==='dark'?'light':'dark';LS.set('rdl-theme',t);applyTheme(t)};

/* ---------- helpers ---------- */
const norm=s=>String(s||'').trim().toLowerCase().replace(/\s+/g,' ');
const slug=s=>norm(s).replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'').slice(0,120)||'x';
function safeUrl(u){u=String(u||'').trim();if(!u)return '';if(/^http:\/\//i.test(u))u='https://'+u.slice(7);if(!/^https:\/\//i.test(u)){if(/^[a-z0-9.-]+\.[a-z]{2,}(\/|$)/i.test(u))u='https://'+u;else return ''}return u}
function srcType(u){u=String(u||'').toLowerCase();if(u.includes('linkedin.com'))return 'LinkedIn';if(/(^|\/\/|\.)(x|twitter)\.com/.test(u))return 'X';if(u.includes('alphaxiv.org'))return 'alphaXiv';if(u.includes('arxiv.org'))return 'arXiv';return u?'Other':''}
const BADGE={LinkedIn:'in',X:'X',arXiv:'arX',alphaXiv:'αX',Other:'↗'};
function paperLabel(u){const m=String(u).match(/(\d{4}\.\d{4,5})(v\d+)?/);if(m)return (u.includes('alphaxiv')?'alphaXiv ':'arXiv ')+m[1];try{const x=new URL(u);return (x.hostname.replace(/^www\./,'')+x.pathname).replace(/\/$/,'').slice(0,48)}catch(e){return u.slice(0,48)}}
const fmtDate=t=>t?new Date(t).toLocaleDateString(undefined,{year:'numeric',month:'short',day:'numeric'}):'';
function toast(msg){const t=document.createElement('div');t.className='toast';t.textContent=msg;document.body.append(t);setTimeout(()=>t.remove(),3200)}
const leadsArr=()=>[...S.leads.entries()].map(([id,d])=>({id,...d}));

/* ---------- storage: Supabase when configured, otherwise this browser ---------- */
function localLoad(){try{const j=JSON.parse(LS.get('rdl-data')||'{}');S.leads=new Map(Object.entries(j.leads||{}));S.companies=new Map(Object.entries(j.companies||{}))}catch(e){}}
function localSave(){LS.set('rdl-data',JSON.stringify({leads:Object.fromEntries(S.leads),companies:Object.fromEntries(S.companies)}))}
const iso=t=>t?new Date(t).toISOString():null, ms=t=>t?Date.parse(t):null;
function toRow(coll,id,d){
  if(coll==='companies')return {id,name:d.name,website:d.website||null,industry:d.industry||null,location:d.location||null,notes:d.notes||null,updated_at:iso(d.updatedAt||Date.now())};
  return {id,name:d.name,title:d.title||null,company:d.company||null,snippet:d.snippet||null,source:d.source||null,papers:d.papers||[],verified:!!d.verified,verified_by:d.verifiedBy||null,verified_at:iso(d.verifiedAt),created_at:iso(d.createdAt||Date.now()),updated_at:iso(d.updatedAt||Date.now())};
}
function fromRow(coll,r){
  if(coll==='companies')return {name:r.name,website:r.website||'',industry:r.industry||'',location:r.location||'',notes:r.notes||'',updatedAt:ms(r.updated_at)};
  return {name:r.name,title:r.title||'',company:r.company||'',snippet:r.snippet||'',source:r.source||'',papers:r.papers||[],verified:!!r.verified,verifiedBy:r.verified_by,verifiedAt:ms(r.verified_at),createdAt:ms(r.created_at),updatedAt:ms(r.updated_at)};
}
async function put(coll,id,data){
  const map=coll==='leads'?S.leads:S.companies;
  if(sb){const {error}=await sb.from(coll).upsert(toRow(coll,id,data));if(error)throw error}
  map.set(id,data);if(!sb)localSave();render();
}
async function del(coll,id){
  const map=coll==='leads'?S.leads:S.companies;
  if(sb){const {error}=await sb.from(coll).delete().eq('id',id);if(error)throw error}
  map.delete(id);if(!sb)localSave();render();
}
async function loadAll(){
  for(const coll of ['leads','companies']){
    const rows=[];for(let from=0;;from+=1000){const {data,error}=await sb.from(coll).select('*').range(from,from+999);if(error)throw error;rows.push(...data);if(data.length<1000)break}
    const m=new Map(rows.map(r=>[r.id,fromRow(coll,r)]));if(coll==='leads')S.leads=m;else S.companies=m;
  }
}
let reloadT=null;const scheduleReload=()=>{clearTimeout(reloadT);reloadT=setTimeout(()=>loadAll().then(render).catch(()=>{}),400)};
function fail(e){console.error(e);toast('Could not save'+(e&&e.message?': '+e.message:'. Please try again.'))}
const newId=()=>(crypto.randomUUID?crypto.randomUUID():Date.now().toString(36)+Math.random().toString(36).slice(2,10));

/* ---------- derived ---------- */
function companies(){
  const m=new Map();
  for(const [id,c] of S.companies)m.set(id,{id,...c,leads:[]});
  for(const l of leadsArr()){if(!l.company)continue;const id=slug(l.company);if(!m.has(id))m.set(id,{id,name:l.company,leads:[],derived:true});m.get(id).leads.push(l)}
  return [...m.values()].sort((a,b)=>b.leads.length-a.leads.length||a.name.localeCompare(b.name));
}

/* ---------- render ---------- */
function render(){
  document.querySelectorAll('.tab').forEach(b=>b.setAttribute('aria-current',b.dataset.tab===S.tab&&!S.signedOut?'page':'false'));
  $('#auth').textContent=S.signedOut?'Log in':'Log out';
  $('#who').textContent=S.signedOut?'':(S.me||'');
  const app=$('#app');
  if(S.signedOut){app.innerHTML=gate();if($('#login'))$('#login').onclick=login;const f=$('#loginForm');if(f)f.onsubmit=doLogin;return}
  if(S.mode==='loading'){app.innerHTML='<p class="muted">Loading leads…</p>';return}
  app.innerHTML=S.tab==='search'?viewSearch():S.tab==='companies'?viewCompanies():viewLeads();
  bindView();
}
function gate(){
  if(!sb)return `<div class="gate"><div class="card">${ART}<h1>RDL Library</h1><p class="muted" style="margin:0">Leads, papers and companies for the team, in one place.</p><button class="btn primary" id="login">Log in</button><p class="note" style="margin:0">Demo mode: no database is connected yet, so data is saved in this browser only.</p></div></div>`;
  return `<div class="gate"><form class="card" id="loginForm">${ART}<h1>RDL Library</h1><p class="muted" style="margin:0">Log in with your team account.</p>
  <label class="f">Email<input type="email" id="lg-email" autocomplete="username" required style="width:100%;border:1px solid var(--line2);background:var(--panel);border-radius:10px;padding:9px 12px;font-size:16px"></label>
  <label class="f">Password<input type="password" id="lg-pass" autocomplete="current-password" required style="width:100%;border:1px solid var(--line2);background:var(--panel);border-radius:10px;padding:9px 12px;font-size:16px"></label>
  <button class="btn primary" id="lg-go">Log in</button><p class="note" id="lg-msg" style="margin:0">Accounts are created by the library admin.</p></form></div>`}

function figs(ls){
  const v=ls.filter(l=>l.verified).length,p=ls.reduce((a,l)=>a+(l.papers||[]).length,0),c=new Set(ls.map(l=>norm(l.company)).filter(Boolean)).size;
  return `<div class="figs"><div class="fig1"><b>${ls.length}</b><span>Leads</span></div><div class="fig1"><b>${v}</b><span>Verified${ls.length?' · '+Math.round(v/ls.length*100)+'%':''}</span></div><div class="fig1"><b>${c}</b><span>Companies</span></div><div class="fig1"><b>${p}</b><span>Saved papers</span></div></div>`;
}
function srcCell(l){const u=safeUrl(l.source);if(!u)return '<span class="muted">—</span>';const t=srcType(u);return `<a class="src" href="${esc(u)}" target="_blank" rel="noopener"><span class="badge">${esc(BADGE[t])}</span>${esc(t)}</a>`}
function papersCell(l,full){const ps=l.papers||[];const shown=full?ps:ps.slice(0,2);let h=shown.map(p=>{const u=safeUrl(p.url);return u?`<a href="${esc(u)}" target="_blank" rel="noopener">${esc(p.label||paperLabel(u))}</a>`:''}).join('');
  if(!full&&ps.length>2)h+=`<span class="muted" style="font-size:13px">+${ps.length-2} more</span>`;
  return `<div class="papers">${h||'<span class="muted">None yet</span>'}${S.canWrite?`<button class="btn small" data-papers="${esc(l.id)}" style="justify-self:start">${ps.length?'Manage':'+ Add'}</button>`:''}</div>`}
function verCell(l){const by=l.verifiedBy;const tip=l.verified?`Verified${by?' by '+by:''}${l.verifiedAt?' on '+fmtDate(l.verifiedAt):''}`:'Not verified yet';
  return `<button class="ver${l.verified?' on':''}" data-ver="${esc(l.id)}" title="${esc(tip)}" ${S.canWrite?'':'disabled'}>${l.verified?ICON.check+'Verified':'Mark verified'}</button>`}
function leadRow(l){return `<tr><td data-l="Name"><span class="nm">${esc(l.name)}</span></td><td data-l="Job title">${esc(l.title)||'<span class="muted">—</span>'}</td><td data-l="Company">${l.company?`<a href="#companies" data-co="${esc(slug(l.company))}">${esc(l.company)}</a>`:'<span class="muted">—</span>'}</td><td data-l="Profile snippet"><div class="snip" title="${esc(l.snippet)}">${esc(l.snippet)||'—'}</div></td><td data-l="Source">${srcCell(l)}</td><td data-l="Papers">${papersCell(l)}</td><td data-l="Verified">${verCell(l)}</td>${S.canWrite?`<td data-l=""><button class="btn small" data-edit="${esc(l.id)}">Edit</button></td>`:''}</tr>`}
function leadTable(ls){return `<div class="card scroll"><table class="stack"><thead><tr><th>Name</th><th>Job title</th><th>Company</th><th>Profile snippet</th><th>Source</th><th>Papers</th><th>Verified</th>${S.canWrite?'<th></th>':''}</tr></thead><tbody>${ls.map(leadRow).join('')}</tbody></table></div>`}
function emptyLeads(){return `<div class="card empty">${ART}<h3>No leads yet</h3><p>Import a CSV of existing leads or add one by hand. Columns are matched by name, for example:</p><code>Name, Job Title, Company, Profile Snippet, Source Link, Papers, Verified</code><p style="font-size:13px">Put several paper links in the Papers cell separated by spaces, semicolons or a pipe (|).</p>${S.canWrite?'<div class="tools" style="justify-content:center;margin:6px 0 0"><button class="btn primary" data-act="import-leads">Import CSV</button><button class="btn" data-act="add">Add lead</button></div>':''}</div>`}
function viewLeads(){
  const all=leadsArr();let ls=all;const q=norm(S.leadQ);
  if(q)ls=ls.filter(l=>[l.name,l.title,l.company].some(v=>norm(v).includes(q)));
  ls.sort(sorter(S.sort));
  return `<div class="head"><div><h1>Leads</h1><p>Everyone the team is tracking, with where we found them and the papers worth reading.</p></div>
  ${S.canWrite?'<div class="tools" style="margin:0"><button class="btn" data-act="import-leads">Import CSV</button><button class="btn primary" data-act="add">Add lead</button></div>':''}</div>
  ${figs(all)}
  ${all.length?`<div class="tools"><input class="grow" type="search" id="leadQ" placeholder="Filter by name, title or company" value="${esc(S.leadQ)}" aria-label="Filter leads"><select id="sort" style="width:auto" aria-label="Sort">${sortOpts()}</select></div>
  ${ls.length?leadTable(ls):'<div class="card empty"><h3>No matches</h3><p>Try a different name or company, or use Lead search for more filters.</p></div>'}`:emptyLeads()}
  ${S.mode==='local'?'<p class="note">Demo mode: saved in this browser only. Connect Supabase to share the library with your team.</p>':''}`;
}
const sortOpts=()=>[['name','Name A–Z'],['company','Company A–Z'],['newest','Newest first'],['verified','Verified first'],['papers','Most papers']].map(([v,t])=>`<option value="${v}"${S.sort===v?' selected':''}>${t}</option>`).join('');
function sorter(k){const by=(f)=>(a,b)=>String(f(a)||'').localeCompare(String(f(b)||''));
  if(k==='company')return (a,b)=>by(x=>x.company)(a,b)||by(x=>x.name)(a,b);
  if(k==='newest')return (a,b)=>(b.createdAt||0)-(a.createdAt||0);
  if(k==='verified')return (a,b)=>(b.verified?1:0)-(a.verified?1:0)||by(x=>x.name)(a,b);
  if(k==='papers')return (a,b)=>(b.papers||[]).length-(a.papers||[]).length||by(x=>x.name)(a,b);
  return by(x=>x.name)}

function hl(text,q){text=String(text||'');if(!q)return esc(text);const i=text.toLowerCase().indexOf(q);if(i<0)return esc(text);return esc(text.slice(0,i))+'<mark>'+esc(text.slice(i,i+q.length))+'</mark>'+esc(text.slice(i+q.length))}
function viewSearch(){
  const all=leadsArr();const q=norm(S.q);
  let ls=all.filter(l=>{
    if(q&&![l.name,l.title,l.company,l.snippet,l.source,...(l.papers||[]).flatMap(p=>[p.url,p.label])].some(v=>norm(v).includes(q)))return false;
    if(S.fSrc&&srcType(safeUrl(l.source))!==S.fSrc)return false;
    if(S.fVer==='yes'&&!l.verified)return false;if(S.fVer==='no'&&l.verified)return false;
    if(S.fCo&&slug(l.company)!==S.fCo)return false;
    if(S.fPapers&&!(l.papers||[]).length)return false;return true}).sort(sorter(S.sort));
  const cos=companies().filter(c=>c.leads.length);
  return `<div class="head"><div><h1>Lead search</h1><p>Search names, titles, companies, profile snippets and paper links at once.</p></div></div>
  <div class="tools"><input class="grow" type="search" id="q" placeholder="Try “reinforcement learning”, “Research Scientist” or an arXiv id" value="${esc(S.q)}" aria-label="Search leads" style="font-size:18px;padding:13px 16px"></div>
  <div class="filters">
   <select id="fSrc" aria-label="Source"><option value="">Any source</option>${['LinkedIn','X','arXiv','alphaXiv','Other'].map(s=>`<option${S.fSrc===s?' selected':''}>${s}</option>`).join('')}</select>
   <select id="fVer" aria-label="Verified"><option value="">Verified or not</option><option value="yes"${S.fVer==='yes'?' selected':''}>Verified only</option><option value="no"${S.fVer==='no'?' selected':''}>Not verified yet</option></select>
   <select id="fCo" aria-label="Company"><option value="">All companies</option>${cos.map(c=>`<option value="${esc(c.id)}"${S.fCo===c.id?' selected':''}>${esc(c.name)} (${c.leads.length})</option>`).join('')}</select>
   <select id="sort" aria-label="Sort">${sortOpts()}</select>
   <label class="chk"><input type="checkbox" id="fPapers"${S.fPapers?' checked':''}>Has papers</label>
  </div>
  <p class="muted" style="margin:0 0 12px">${ls.length} of ${all.length} leads${(q||S.fSrc||S.fVer||S.fCo||S.fPapers)?' · <a href="#search" data-act="clear">Clear search</a>':''}</p>
  <div class="results">${ls.map(l=>`<article class="card res"><div><h3>${hl(l.name,q)}</h3><div class="meta">${hl(l.title,q)}${l.title&&l.company?' at ':''}${l.company?`<a href="#companies" data-co="${esc(slug(l.company))}">${hl(l.company,q)}</a>`:''}</div></div><div>${verCell(l)}</div>
   ${l.snippet?`<div class="snip full">${hl(l.snippet,q)}</div>`:''}
   <div class="row">${srcCell(l)}${(l.papers||[]).map(p=>{const u=safeUrl(p.url);return u?`<a href="${esc(u)}" target="_blank" rel="noopener">${hl(p.label||paperLabel(u),q)}</a>`:''}).join('')}${S.canWrite?`<button class="btn small" data-edit="${esc(l.id)}" style="margin-left:auto">Edit</button>`:''}</div></article>`).join('')||(all.length?'<div class="card empty"><h3>Nothing matches</h3><p>Loosen a filter or search for part of a name.</p></div>':emptyLeads())}</div>`;
}

function viewCompanies(){
  const all=companies();
  if(S.openCo){const c=all.find(x=>x.id===S.openCo);if(c)return companyDetail(c);S.openCo=null}
  const q=norm(S.coQ);const cs=q?all.filter(c=>[c.name,c.industry,c.location].some(v=>norm(v).includes(q))):all;
  return `<div class="head"><div><h1>Companies</h1><p>Leads grouped by the company on their record. Imported company details sit alongside.</p></div>
  ${S.canWrite?'<div class="tools" style="margin:0"><button class="btn" data-act="import-cos">Import CSV</button><button class="btn primary" data-act="add-co">Add company</button></div>':''}</div>
  ${all.length?`<div class="tools"><input class="grow" type="search" id="coQ" placeholder="Find a company" value="${esc(S.coQ)}" aria-label="Find a company"></div>
  <div class="cos">${cs.map(c=>{const v=c.leads.filter(l=>l.verified).length,p=c.leads.reduce((a,l)=>a+(l.papers||[]).length,0);return `<button class="co" data-open="${esc(c.id)}"><div><h3>${esc(c.name)}</h3><div class="meta">${esc([c.industry,c.location].filter(Boolean).join(' · '))||(c.derived?'From leads':'&nbsp;')}</div></div>
   <div class="meter" title="${v} of ${c.leads.length} verified"><i style="width:${c.leads.length?v/c.leads.length*100:0}%"></i></div>
   <div class="nums"><span><b>${c.leads.length}</b> lead${c.leads.length===1?'':'s'}</span><span><b>${v}</b> verified</span><span><b>${p}</b> paper${p===1?'':'s'}</span></div></button>`}).join('')}</div>`
  :`<div class="card empty">${ART}<h3>No companies yet</h3><p>Companies appear here as soon as leads have a company. You can also import a company list:</p><code>Company, Website, Industry, Location, Notes</code><p style="font-size:13px">If the file also has a Name column, each row is added as a lead too.</p>${S.canWrite?'<div class="tools" style="justify-content:center;margin:6px 0 0"><button class="btn primary" data-act="import-cos">Import CSV</button></div>':''}</div>`}`;
}
function companyDetail(c){
  const web=safeUrl(c.website);const ls=[...c.leads].sort(sorter('name'));
  return `<button class="btn small back" data-act="back">← All companies</button>
  <div class="head"><div><h1>${esc(c.name)}</h1><p>${[web?`<a href="${esc(web)}" target="_blank" rel="noopener">${esc(web.replace(/^https:\/\//,''))}</a>`:'',esc(c.industry),esc(c.location)].filter(Boolean).join(' · ')||'No company details yet'}</p>${c.notes?`<p>${esc(c.notes)}</p>`:''}</div>
  ${S.canWrite?`<div class="tools" style="margin:0"><button class="btn" data-editco="${esc(c.id)}">Edit details</button><button class="btn primary" data-act="add" data-company="${esc(c.name)}">Add lead here</button></div>`:''}</div>
  ${figs(c.leads)}${ls.length?leadTable(ls):'<div class="card empty"><h3>No leads at this company yet</h3></div>'}`;
}

/* ---------- events ---------- */
function bindView(){
  const on=(sel,ev,fn)=>{const el=$(sel);if(el)el[ev]=fn};
  const keepFocus=(id,fn)=>e=>{const pos=e.target.selectionStart;fn(e.target.value);render();const el=$('#'+id);if(el){el.focus();try{el.setSelectionRange(pos,pos)}catch(_){}}};
  on('#leadQ','oninput',keepFocus('leadQ',v=>S.leadQ=v));
  on('#q','oninput',keepFocus('q',v=>S.q=v));
  on('#coQ','oninput',keepFocus('coQ',v=>S.coQ=v));
  on('#sort','onchange',e=>{S.sort=e.target.value;render()});
  on('#fSrc','onchange',e=>{S.fSrc=e.target.value;render()});
  on('#fVer','onchange',e=>{S.fVer=e.target.value;render()});
  on('#fCo','onchange',e=>{S.fCo=e.target.value;render()});
  on('#fPapers','onchange',e=>{S.fPapers=e.target.checked;render()});
}
document.addEventListener('click',e=>{
  const t=e.target.closest('[data-tab],[data-act],[data-edit],[data-papers],[data-ver],[data-co],[data-open],[data-editco]');if(!t)return;
  const d=t.dataset;
  if(d.tab){go(d.tab);return}
  if(d.co!==undefined){e.preventDefault();S.openCo=d.co;go('companies');return}
  if(d.open){S.openCo=d.open;render();scrollTo(0,0);return}
  if(d.edit){leadModal(d.edit);return}
  if(d.papers){papersModal(d.papers);return}
  if(d.editco){coModal(d.editco);return}
  if(d.ver){toggleVerified(d.ver);return}
  const a=d.act;
  if(a==='add')leadModal(null,d.company);
  else if(a==='add-co')coModal(null);
  else if(a==='import-leads')pickFile('leads');
  else if(a==='import-cos')pickFile('companies');
  else if(a==='back'){S.openCo=null;render()}
  else if(a==='clear'){e.preventDefault();Object.assign(S,{q:'',fSrc:'',fVer:'',fCo:'',fPapers:false});render()}
});
function go(tab){S.tab=tab;if(tab!=='companies')S.openCo=null;if(location.hash!=='#'+tab)history.replaceState(null,'','#'+tab);render();scrollTo(0,0)}
addEventListener('hashchange',()=>{const h=location.hash.slice(1);if(['leads','search','companies'].includes(h)&&h!==S.tab)go(h)});
$('#auth').onclick=async()=>{if(S.signedOut){if(!sb)login();else{const e=$('#lg-email');if(e)e.focus()}return}
  if(sb){await sb.auth.signOut();S.leads=new Map();S.companies=new Map()}else LS.set('rdl-signed-out','1');S.signedOut=true;S.me=null;render();toast('Logged out')};
function login(){S.signedOut=false;LS.set('rdl-signed-out','0');S.mode='local';localLoad();render()}
async function doLogin(e){e.preventDefault();const btn=$('#lg-go'),msg=$('#lg-msg');btn.disabled=true;msg.textContent='Logging in…';
  const {error}=await sb.auth.signInWithPassword({email:$('#lg-email').value.trim(),password:$('#lg-pass').value});
  if(error){btn.disabled=false;msg.textContent=error.message||'Could not log in.'}}

async function toggleVerified(id){
  const l=S.leads.get(id);if(!l||!S.canWrite)return;
  const v=!l.verified;const n={...l,verified:v,verifiedBy:v?(S.me||null):null,verifiedAt:v?Date.now():null,updatedAt:Date.now()};
  try{await put('leads',id,n);toast(v?`${l.name} marked verified`:`${l.name} marked not verified`)}catch(err){fail(err)}
}

/* ---------- modals ---------- */
function modal(html){const o=document.createElement('div');o.className='overlay';o.innerHTML=`<div class="modal" role="dialog" aria-modal="true">${html}</div>`;document.body.append(o);
  const close=()=>{o.remove();removeEventListener('keydown',k)};const k=e=>{if(e.key==='Escape')close()};addEventListener('keydown',k);
  o.addEventListener('click',e=>{if(e.target===o||e.target.closest('[data-close]'))close()});const f=o.querySelector('input,textarea,select');if(f)f.focus();return {o,close}}
function paperRows(ps){return ps.map(p=>`<div class="prow"><input type="url" class="purl" placeholder="https://arxiv.org/abs/…" value="${esc(p.url)}" aria-label="Paper link"><input type="text" class="lbl plbl" placeholder="Label (optional)" value="${esc(p.label)}" aria-label="Paper label"><button type="button" class="btn small" data-rm aria-label="Remove paper">Remove</button></div>`).join('')}
function readPapers(root){return [...root.querySelectorAll('.prow')].map(r=>({url:safeUrl(r.querySelector('.purl').value),label:r.querySelector('.plbl').value.trim()})).filter(p=>p.url).map(p=>({url:p.url,label:p.label||paperLabel(p.url)}))}
function wirePapers(root){root.addEventListener('click',e=>{if(e.target.closest('[data-rm]'))e.target.closest('.prow').remove();if(e.target.closest('[data-addp]')){const box=root.querySelector('.plist');box.insertAdjacentHTML('beforeend',paperRows([{url:'',label:''}]));box.lastElementChild.querySelector('input').focus()}})}

function leadModal(id,company){
  const l=id?S.leads.get(id):{name:'',title:'',company:company||'',snippet:'',source:'',papers:[],verified:false};if(!l)return;
  const cos=companies().map(c=>`<option value="${esc(c.name)}">`).join('');
  const {o,close}=modal(`<h2>${id?'Edit lead':'Add lead'}</h2><form id="lf"><div class="grid2">
   <label class="f">Name<input type="text" id="l-name" required value="${esc(l.name)}"></label>
   <label class="f">Job title<input type="text" id="l-title" value="${esc(l.title)}"></label>
   <label class="f">Company<input type="text" id="l-company" list="l-cos" value="${esc(l.company)}"><datalist id="l-cos">${cos}</datalist></label>
   <label class="f">Source link<input type="url" id="l-source" placeholder="LinkedIn, X, arXiv or alphaXiv URL" value="${esc(l.source)}"></label>
   <label class="f full">Profile snippet<textarea id="l-snippet">${esc(l.snippet)}</textarea></label>
   <div class="full"><div class="f" style="font-size:13px;font-weight:500;color:var(--muted);margin-bottom:6px">Papers</div><div class="plist">${paperRows((l.papers||[]).length?l.papers:[{url:'',label:''}])}</div><button type="button" class="btn small" data-addp>+ Another paper</button></div>
   <label class="chk full"><input type="checkbox" id="l-ver"${l.verified?' checked':''}>I have verified this lead</label>
  </div><div class="actions">${id?'<button type="button" class="btn danger left" id="l-del">Delete</button>':''}<button type="button" class="btn" data-close>Cancel</button><button class="btn primary">${id?'Save':'Add lead'}</button></div></form>`);
  wirePapers(o);
  const del=o.querySelector('#l-del');
  if(del)del.onclick=async()=>{if(del.dataset.sure){close();try{await del_('leads',id);toast('Lead deleted')}catch(e){fail(e)}}else{del.dataset.sure=1;del.textContent='Click again to delete'}};
  o.querySelector('#lf').onsubmit=async e=>{e.preventDefault();
    const v=o.querySelector('#l-ver').checked;
    const n={...l,name:o.querySelector('#l-name').value.trim(),title:o.querySelector('#l-title').value.trim(),company:o.querySelector('#l-company').value.trim(),source:safeUrl(o.querySelector('#l-source').value)||o.querySelector('#l-source').value.trim(),snippet:o.querySelector('#l-snippet').value.trim(),papers:readPapers(o),verified:v,updatedAt:Date.now()};
    if(!n.name)return;
    if(v&&!l.verified){n.verifiedBy=S.me||null;n.verifiedAt=Date.now()}if(!v){n.verifiedBy=null;n.verifiedAt=null}
    if(!id)n.createdAt=Date.now();
    close();try{await put('leads',id||newId(),n);toast(id?'Lead saved':'Lead added')}catch(err){fail(err)}};
}
const del_=del;
function papersModal(id){
  const l=S.leads.get(id);if(!l)return;
  const {o,close}=modal(`<h2>Papers · ${esc(l.name)}</h2><p class="muted" style="margin:-8px 0 14px">Save as many paper links as you need. arXiv and alphaXiv links get a short label automatically.</p><form id="pf"><div class="plist">${paperRows((l.papers||[]).length?l.papers:[{url:'',label:''}])}</div><button type="button" class="btn small" data-addp>+ Another paper</button><div class="actions"><button type="button" class="btn" data-close>Cancel</button><button class="btn primary">Save papers</button></div></form>`);
  wirePapers(o);
  o.querySelector('#pf').onsubmit=async e=>{e.preventDefault();const ps=readPapers(o);close();try{await put('leads',id,{...l,papers:ps,updatedAt:Date.now()});toast(`${ps.length} paper${ps.length===1?'':'s'} saved`)}catch(err){fail(err)}};
}
function coModal(id){
  const c=id?(companies().find(x=>x.id===id)||{}):{};
  const {o,close}=modal(`<h2>${id?'Company details':'Add company'}</h2><form id="cf"><div class="grid2">
   <label class="f">Company name<input type="text" id="c-name" required value="${esc(c.name)}" ${id?'readonly':''}></label>
   <label class="f">Website<input type="url" id="c-web" value="${esc(c.website)}"></label>
   <label class="f">Industry<input type="text" id="c-ind" value="${esc(c.industry)}"></label>
   <label class="f">Location<input type="text" id="c-loc" value="${esc(c.location)}"></label>
   <label class="f full">Notes<textarea id="c-notes">${esc(c.notes)}</textarea></label></div>
   <div class="actions"><button type="button" class="btn" data-close>Cancel</button><button class="btn primary">Save</button></div></form>`);
  o.querySelector('#cf').onsubmit=async e=>{e.preventDefault();const name=o.querySelector('#c-name').value.trim();if(!name)return;
    const n={name,website:safeUrl(o.querySelector('#c-web').value),industry:o.querySelector('#c-ind').value.trim(),location:o.querySelector('#c-loc').value.trim(),notes:o.querySelector('#c-notes').value.trim(),updatedAt:Date.now()};
    close();try{await put('companies',id||slug(name),n);toast('Company saved')}catch(err){fail(err)}};
}

/* ---------- CSV import ---------- */
function parseCSV(text){text=text.replace(/^﻿/,'');const rows=[];let row=[],f='',q=false;
  const delim=(text.split('\n')[0].match(/\t/g)||[]).length>(text.split('\n')[0].match(/,/g)||[]).length?'\t':(text.split('\n')[0].match(/;/g)||[]).length>(text.split('\n')[0].match(/,/g)||[]).length?';':',';
  for(let i=0;i<text.length;i++){const ch=text[i];
    if(q){if(ch==='"'){if(text[i+1]==='"'){f+='"';i++}else q=false}else f+=ch}
    else if(ch==='"')q=true;else if(ch===delim){row.push(f);f=''}else if(ch==='\n'||ch==='\r'){if(ch==='\r'&&text[i+1]==='\n')i++;row.push(f);rows.push(row);row=[];f=''}else f+=ch}
  if(f!==''||row.length){row.push(f);rows.push(row)}
  return rows.filter(r=>r.some(c=>c.trim()!==''))}
const H={name:['name','fullname','leadname','person','contactname'],title:['jobtitle','title','position','role','headline'],company:['company','companyname','organization','organisation','org','affiliation','employer'],
 snippet:['profilesnippet','snippet','profile','summary','bio','about','description'],source:['sourcelink','source','sourceurl','profileurl','profilelink','url','link','linkedin','linkedinurl','x','twitter','xurl','arxiv','alphaxiv'],
 papers:['papers','paper','paperlinks','papersurls','publications','paperurl'],verified:['verified','isverified'],
 website:['website','web','domain','site','companywebsite'],industry:['industry','sector','field'],location:['location','hq','headquarters','country','city'],notes:['notes','note','comments']};
function mapHeaders(hdr,kind){const k=hdr.map(h=>String(h).toLowerCase().replace(/[^a-z]/g,''));const m={};
  for(const [field,alts] of Object.entries(H)){if(field==='source'){m.source=k.map((h,i)=>alts.includes(h)?i:-1).filter(i=>i>=0);continue}const i=k.findIndex(h=>alts.includes(h));if(i>=0)m[field]=i}
  if(kind==='companies'&&m.company===undefined&&m.name!==undefined&&m.title===undefined){m.company=m.name;delete m.name}
  if(kind==='companies'&&m.description===undefined&&m.notes===undefined){const i=k.indexOf('description');if(i>=0){m.notes=i;if(m.snippet===i)delete m.snippet}}
  return m}
function pickFile(kind){const f=$('#file');f.value='';f.onchange=()=>{if(f.files[0])readFile(f.files[0],kind)};f.click()}
function readFile(file,kind){const r=new FileReader();r.onload=()=>importPreview(String(r.result),kind,file.name);r.onerror=()=>toast('Could not read that file');r.readAsText(file)}
function importPreview(text,kind,fname){
  const rows=parseCSV(text);if(rows.length<2){toast('That CSV has no data rows');return}
  const hdr=rows[0],m=mapHeaders(hdr,kind),body=rows.slice(1);
  const cell=(r,i)=>i===undefined?'':String(r[i]??'').trim();
  const leads=[],cos=[];
  for(const r of body){
    const company=cell(r,m.company);
    if(m.name!==undefined&&cell(r,m.name)){
      const src=(m.source||[]).map(i=>cell(r,i)).find(Boolean)||'';
      const ptxt=cell(r,m.papers);const papers=[...new Set((ptxt.match(/(https?:\/\/|www\.|arxiv\.org|alphaxiv\.org)[^\s;|,"]+/gi)||[]).map(safeUrl).filter(Boolean))].map(u=>({url:u,label:paperLabel(u)}));
      const vv=cell(r,m.verified).toLowerCase();
      leads.push({name:cell(r,m.name),title:cell(r,m.title),company,snippet:cell(r,m.snippet),source:safeUrl(src)||src,papers,verified:['yes','y','true','1','verified','x','✓'].includes(vv)});
    }
    if(kind==='companies'&&company)cos.push({name:company,website:safeUrl(cell(r,m.website)),industry:cell(r,m.industry),location:cell(r,m.location),notes:cell(r,m.notes)});
  }
  const used=Object.entries(m).filter(([k,v])=>Array.isArray(v)?v.length:v!==undefined).map(([k,v])=>[k,(Array.isArray(v)?v:[v]).map(i=>hdr[i]).join(', ')]);
  const LBL={name:'Name',title:'Job title',company:'Company',snippet:'Profile snippet',source:'Source link',papers:'Papers',verified:'Verified',website:'Website',industry:'Industry',location:'Location',notes:'Notes'};
  const uniqCos=[...new Map(cos.map(c=>[slug(c.name),c])).values()];
  const nothing=!leads.length&&!uniqCos.length;
  const {o,close}=modal(`<h2>Import ${esc(fname)}</h2>
   <p class="muted" style="margin:-6px 0 6px">${body.length} rows read. Columns matched:</p>
   <div class="map">${used.map(([k,v])=>`<b>${LBL[k]||k}</b><span>${esc(v)}</span>`).join('')||'<span class="muted">None</span>'}</div>
   ${nothing?`<p>Nothing to import. ${kind==='leads'?'The file needs a <b>Name</b> column.':'The file needs a <b>Company</b> (or Name) column.'}</p>`:
   `<p>This will add or update <b>${leads.length}</b> lead${leads.length===1?'':'s'}${kind==='companies'?` and <b>${uniqCos.length}</b> compan${uniqCos.length===1?'y':'ies'}`:''}. Leads already in the library (same source link, or same name and company) are updated, and their papers are merged.</p>`}
   <p class="muted" id="prog" style="font-size:13px"></p>
   <div class="actions"><button class="btn" data-close>Cancel</button>${nothing?'':'<button class="btn primary" id="go">Import</button>'}</div>`);
  const goBtn=o.querySelector('#go');if(goBtn)goBtn.onclick=async()=>{goBtn.disabled=true;o.querySelector('[data-close]').disabled=true;
    const prog=o.querySelector('#prog');let done=0,failed=0;const total=leads.length+uniqCos.length;
    const idx=new Map();for(const l of leadsArr()){if(l.source)idx.set('s:'+norm(l.source),l.id);idx.set('n:'+norm(l.name)+'|'+norm(l.company),l.id)}
    const jobs=[];
    for(const c of uniqCos){const id=slug(c.name);const prev=S.companies.get(id)||{};const n={...prev,name:c.name,updatedAt:Date.now()};for(const k of ['website','industry','location','notes'])if(c[k])n[k]=c[k];jobs.push(['companies',id,n])}
    const seen=new Map();
    for(const l of leads){const key1=l.source?'s:'+norm(l.source):null,key2='n:'+norm(l.name)+'|'+norm(l.company);
      let id=(key1&&idx.get(key1))||idx.get(key2);const fresh=!id;if(!id)id=newId();if(key1)idx.set(key1,id);idx.set(key2,id);
      const prev=seen.get(id)||S.leads.get(id)||{};const pu=new Set((prev.papers||[]).map(p=>p.url));
      const n={...prev,name:l.name,updatedAt:Date.now(),papers:[...(prev.papers||[]),...l.papers.filter(p=>!pu.has(p.url))]};
      for(const k of ['title','company','snippet','source'])if(l[k])n[k]=l[k];
      if(l.verified&&!prev.verified){n.verified=true;n.verifiedBy=S.me||null;n.verifiedAt=Date.now()}else if(n.verified===undefined)n.verified=false;
      if(fresh&&!prev.createdAt)n.createdAt=Date.now();
      seen.set(id,n)}
    for(const [id,n] of seen)jobs.push(['leads',id,n]);
    const step=async()=>{while(jobs.length){const [c,id,n]=jobs.shift();try{await put(c,id,n)}catch(e){failed++;if(failed===1)fail(e)}done++;prog.textContent=`Saving ${done} of ${total}…`}};
    await Promise.all([step(),step(),step(),step()]);
    close();toast(failed?`Imported with ${failed} row${failed===1?'':'s'} not saved`:`Imported ${seen.size} lead${seen.size===1?'':'s'}${uniqCos.length?` and ${uniqCos.length} compan${uniqCos.length===1?'y':'ies'}`:''}`)};
}
document.addEventListener('dragover',e=>{if(!S.signedOut&&S.canWrite&&e.dataTransfer?.types?.includes('Files'))e.preventDefault()});
document.addEventListener('drop',e=>{const f=e.dataTransfer?.files?.[0];if(!f||S.signedOut||!S.canWrite)return;e.preventDefault();if(/\.csv$|\.tsv$|text\/csv/i.test(f.name+f.type))readFile(f,S.tab==='companies'?'companies':'leads');else toast('Drop a .csv file')});

/* ---------- boot ---------- */
const h=location.hash.slice(1);if(['leads','search','companies'].includes(h))S.tab=h;
render();
(async()=>{
  let cfg={};try{const r=await fetch('/api/config');if(r.ok)cfg=await r.json()}catch(e){}
  if(cfg.supabaseUrl&&cfg.supabaseAnonKey&&window.supabase){
    sb=window.supabase.createClient(cfg.supabaseUrl,cfg.supabaseAnonKey);
    const onSession=async session=>{
      if(!session){S.signedOut=true;S.me=null;S.mode='ok';render();return}
      const first=S.signedOut;S.signedOut=false;S.me=session.user.email;
      if(first){S.mode='loading';render();try{await loadAll()}catch(e){toast('Could not load the library: '+(e.message||e))}S.mode='ok';render()}
    };
    const {data}=await sb.auth.getSession();await onSession(data.session);
    sb.auth.onAuthStateChange((_ev,session)=>{setTimeout(()=>onSession(session),0)});
    sb.channel('rdl').on('postgres_changes',{event:'*',schema:'public',table:'leads'},scheduleReload).on('postgres_changes',{event:'*',schema:'public',table:'companies'},scheduleReload).subscribe();
  }else{
    S.signedOut=LS.get('rdl-signed-out')==='1';S.mode='local';localLoad();render();
  }
})();
}
