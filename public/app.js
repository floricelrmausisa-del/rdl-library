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
let remote=false;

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

/* ---------- storage: the team database on Vercel, or this browser in demo mode ---------- */
function localLoad(){try{const j=JSON.parse(LS.get('rdl-data')||'{}');S.leads=new Map(Object.entries(j.leads||{}));S.companies=new Map(Object.entries(j.companies||{}))}catch(e){}}
function localSave(){LS.set('rdl-data',JSON.stringify({leads:Object.fromEntries(S.leads),companies:Object.fromEntries(S.companies)}))}
async function api(method,url,body){
  const r=await fetch(url,{method,headers:body?{'Content-Type':'application/json'}:{},body:body?JSON.stringify(body):undefined,credentials:'same-origin'});
  let j={};try{j=await r.json()}catch(e){}
  if(r.status===401&&url!=='/api/session'){S.signedOut=true;S.me=null;render();toast('Please log in again')}
  if(!r.ok){const e=new Error(j.message||j.error||('Error '+r.status));e.status=r.status;throw e}
  return j;
}
async function saveMany(coll,rows){
  const map=coll==='leads'?S.leads:S.companies;
  if(remote)for(let i=0;i<rows.length;i+=200)await api('POST','/api/data',{coll,rows:rows.slice(i,i+200).map(([id,data])=>({id,data}))});
  for(const [id,data] of rows)map.set(id,data);if(!remote)localSave();render();
}
const put=(coll,id,data)=>saveMany(coll,[[id,data]]);
async function del(coll,id){
  const map=coll==='leads'?S.leads:S.companies;
  if(remote)await api('DELETE','/api/data?coll='+coll+'&id='+encodeURIComponent(id));
  map.delete(id);if(!remote)localSave();render();
}
async function loadAll(){const j=await api('GET','/api/data');S.leads=new Map(Object.entries(j.leads||{}));S.companies=new Map(Object.entries(j.companies||{}))}
function fail(e){console.error(e);if(e&&e.status===401)return;toast('Could not save'+(e&&e.message?': '+e.message:'. Please try again.'))}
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
  if(S.signedOut){app.innerHTML=gate();if($('#login'))$('#login').onclick=login;const f=$('#loginForm');if(f){f.onsubmit=doLogin;const n=$('#lg-name');if(n&&!n.value)n.focus()}return}
  if(S.mode==='loading'){app.innerHTML='<p class="muted">Loading leads…</p>';return}
  app.innerHTML=S.tab==='search'?viewSearch():S.tab==='companies'?viewCompanies():viewLeads();
  bindView();
}
function gate(){
  if(!remote)return `<div class="gate"><div class="card">${ART}<h1>RDL Library</h1><p class="muted" style="margin:0">Leads, papers and companies for the team, in one place.</p><button class="btn primary" id="login">Log in</button><p class="note" style="margin:0">Demo mode: no database is connected yet, so data is saved in this browser only.</p></div></div>`;
  return `<div class="gate"><form class="card" id="loginForm">${ART}<h1>RDL Library</h1><p class="muted" style="margin:0">Enter your name and the team password.</p>
  <label class="f">Your name<input type="text" id="lg-name" autocomplete="name" required maxlength="80" value="${esc(LS.get('rdl-name')||'')}" style="width:100%;border:1px solid var(--line2);background:var(--panel);border-radius:10px;padding:9px 12px;font-size:16px"></label>
  <label class="f">Team password<input type="password" id="lg-pass" autocomplete="current-password" required style="width:100%;border:1px solid var(--line2);background:var(--panel);border-radius:10px;padding:9px 12px;font-size:16px"></label>
  <button class="btn primary" id="lg-go">Log in</button><p class="note" id="lg-msg" style="margin:0">Your name is shown when you mark a lead as verified.</p></form></div>`}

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
  ${S.mode==='local'?'<p class="note">Demo mode: saved in this browser only. Connect a database on Vercel to share the library with your team.</p>':''}`;
}
const sortOpts=()=>[['name','Name A–Z'],['company','Company A–Z'],['newest','Newest first'],['verified','Verified first'],['papers','Most papers']].map(([v,t])=>`<option value="${v}"${S.sort===v?' selected':''}>${t}</option>`).join('');
function sorter(k){const by=(f)=>(a,b)=>String(f(a)||'').localeCompare(String(f(b)||''));
  if(k==='company')return (a,b)=>by(x=>x.company)(a,b)||by(x=>x.name)(a,b);
  if(k==='newest')return (a,b)=>(b.createdAt||0)-(a.createdAt||0);
  if(k==='verified')return (a,b)=>(b.verified?1:0)-(a.verified?1:0)||by(x=>x.name)(a,b);
  if(k==='papers')return (a,b)=>(b.papers||[]).length-(a.papers||[]).length||by(x=>x.name)(a,b);
  return by(x=>x.name)}

function hl(text,q){text=String(text||'');if(!q)return esc(text);const i=text.toLowerCase().indexOf(q);if(i<0)return esc(text);return esc(text.slice(0,i))+'<mark>'+esc(text.slice(i,i+q.length))+'</mark>'+esc(text.slice(i+q.length))}
function viewLibSearch(){
  const all=leadsArr();const q=norm(S.q);
  let ls=all.filter(l=>{
    if(q&&![l.name,l.title,l.company,l.snippet,l.source,...(l.papers||[]).flatMap(p=>[p.url,p.label])].some(v=>norm(v).includes(q)))return false;
    if(S.fSrc&&srcType(safeUrl(l.source))!==S.fSrc)return false;
    if(S.fVer==='yes'&&!l.verified)return false;if(S.fVer==='no'&&l.verified)return false;
    if(S.fCo&&slug(l.company)!==S.fCo)return false;
    if(S.fPapers&&!(l.papers||[]).length)return false;return true}).sort(sorter(S.sort));
  const cos=companies().filter(c=>c.leads.length);
  return `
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


/* ---------- Lead search on the web (same rules as RDL Signal Board) ---------- */
const ROLE_SKIP=/\b(recruit\w*|talent|sourcer|hr|human resources|people (ops|operations|partner)|sales|account (executive|manager)|sdr|bdr|business development rep\w*|marketing|growth marketing|brand|communications?|pr|public relations|counsel|attorney|lawyer|paralegal|finance|accounting|accountant|controller|payroll|customer (support|success)|support (agent|specialist)|office|executive assistant|admin\w*|receptionist|designer|intern|student|investor relations)\b/i;
const ROLE_CORE=/\b(human data|human[- ]in[- ]the[- ]loop|data ops|data operations|annotation|annotat\w*|label\w*|data quality|training data|data acquisition|data partnerships?|data sourcing|data strategy|data collection|evals?|evaluations?|benchmark\w*|model quality|rlhf|rlaif|post[- ]?training|fine[- ]?tuning|sft|preference data|red[- ]?team\w*|ai safety|trust (and|&) safety|alignment|ground truth|ai trainer\w*|expert network)\b/i;
const ROLE_ADJ=/\b(machine learning|ml|ai|artificial intelligence|research scientist|researcher|applied scientist|research engineer|chief scientist|chief ai|cto|chief technology|foundation model\w*|llm|nlp|computer vision|perception|autonomy|robot\w*|model\w*|deep learning|data science|data scientist|head of research)\b/i;
const ROLE_EXEC=/\b(ceo|chief executive|founder|co-?founder|president|coo|chief operating|vp engineering|head of engineering|vp of engineering|procurement|vendor management|sourcing manager|strategic sourcing|partnerships)\b/i;
function seniority(t){
  if(/\b(chief|c[etop]o|founder|co-?founder|president|owner|head|vp|vice president|svp|evp|director|gm|general manager)\b/i.test(t))return [1,'senior leader'];
  if(/\b(lead|principal|staff|senior manager|manager|program manager|product manager)\b/i.test(t))return [.85,'lead or manager'];
  if(/\b(senior|sr\.?)\b/i.test(t))return [.7,'senior individual contributor'];
  if(/\b(junior|jr\.?|associate|assistant|coordinator|intern|trainee)\b/i.test(t))return [.45,'junior'];
  return [.6,'individual contributor'];
}
// Role fit: how likely this person is to buy human data or evaluation work, from their title alone.
function roleFit(t){
  t=String(t||'');if(!t.trim())return null;
  let pts,fn,lvl,skip=false;
  if(ROLE_SKIP.test(t)&&!ROLE_CORE.test(t)){pts=0;skip=true;fn='does not buy data or eval services'}
  else{const s=seniority(t);lvl=s[1];const m=s[0];
    if(ROLE_CORE.test(t)){pts=Math.round(100*m);fn='works directly on human data, evals or training data'}
    else if(ROLE_EXEC.test(t)){pts=Math.round((/procurement|vendor|sourcing/i.test(t)?65:70)*Math.max(m,.85));fn=/procurement|vendor|sourcing/i.test(t)?'runs vendor buying, not the technical need':'is a leader who signs off on vendors'}
    else if(ROLE_ADJ.test(t)){pts=Math.round(75*m);fn='is on the AI or ML team that uses the data'}
    else if(/\b(operations|ops)\b/i.test(t)){pts=Math.round(55*m);fn='runs operations, which can include data vendors, so confirm their scope'}
    else{pts=Math.round(30*m);fn='is outside the AI and data teams'}}
  const rating=skip?'Skip':pts>=75?'Strong':pts>=58?'Good':pts>=40?'Weak':'Skip';
  const why=`${t.trim()} ${fn}${lvl?', '+lvl:''}.`;
  return {rating,pts,why:why[0].toUpperCase()+why.slice(1)};
}
const W={role:'',company:'',scope:'linkedin',busy:false,msg:'',data:null,all:false};
try{const d=JSON.parse(LS.get('rdl-ls-form')||'null');if(d){W.role=d.role||'';W.company=d.company||'';W.scope=['web','x'].includes(d.scope)?d.scope:'linkedin'}}catch(e){}
const wsCompany=l=>(l.companyGiven&&W.data&&W.data.company)||l.company||'';
const inLibrary=url=>{const u=norm(safeUrl(url));return u?leadsArr().find(l=>norm(safeUrl(l.source))===u):null};
function viewWebSearch(){
  const d=W.data,res=d?d.leads||[]:[],people=res.filter(l=>l.person!==false),shown=res.map((l,i)=>[l,i]).filter(([l])=>l.person!==false||W.all);
  const cos=companies().map(c=>`<option value="${esc(c.name)}">`).join('');
  const rows=shown.map(([l,i])=>{const R=roleFit(l.title||(d.skill?'':d.role)),lib=inLibrary(l.url),weak=!(l.roleMatch||d.skill);
    return `<tr class="${weak?'weakmatch':''}"><td data-l="Role fit">${R?`<span class="rating r-${R.rating.toLowerCase()}" title="${esc(R.why)}">${R.rating}</span>`:'<span class="muted">–</span>'}</td>
    <td data-l="Name"><span class="nm">${esc(l.name||'–')}</span></td><td data-l="Title">${esc(l.title||(l.name?'':l.pageTitle))}${weak?' <span class="muted" style="font-size:12px">(partial match)</span>':''}</td>
    <td data-l="Company">${esc(wsCompany(l))||'<span class="muted">—</span>'}</td><td data-l="Snippet"><div class="snip" title="${esc(l.snippet)}">${esc(l.snippet)}</div></td>
    <td data-l="Source">${safeUrl(l.url)?`<a class="src" href="${esc(safeUrl(l.url))}" target="_blank" rel="noopener"><span class="badge">${esc(BADGE[srcType(l.url)]||'↗')}</span>${esc(l.source)}</a>`:''}</td>
    <td data-l="">${lib?`<button class="btn small" data-edit="${esc(lib.id)}" title="Already in Leads. Open it.">✓ In Leads</button>`:(S.canWrite&&l.person!==false?`<button class="btn small primary" data-wsadd="${i}">Add to Leads</button>`:'')}</td></tr>`}).join('');
  const toAdd=people.filter(l=>!inLibrary(l.url)).length;
  return `<form class="card lsform" id="wsForm" autocomplete="off">
    <label class="f">Lead role keyword<input type="text" id="wsRole" required minlength="2" maxlength="80" placeholder="e.g. VP Engineering or Image Reasoning" value="${esc(W.role)}"></label>
    <label class="f"><span>Company <span style="font-weight:400">· optional</span></span><input type="text" id="wsCo" list="wsCos" maxlength="80" placeholder="Any company, or e.g. Figure AI" value="${esc(W.company)}"><datalist id="wsCos">${cos}</datalist></label>
    <label class="f">Search in<select id="wsScope"><option value="linkedin"${W.scope==='linkedin'?' selected':''}>LinkedIn profiles</option><option value="x"${W.scope==='x'?' selected':''}>X (Twitter) profiles</option><option value="web"${W.scope==='web'?' selected':''}>People pages across the web</option></select></label>
    <button class="btn accent" id="wsGo"${W.busy?' disabled':''}>${W.busy?'Searching…':'Search'}</button>
    <p class="note full" style="margin:0">Without a company, the search looks at AI companies. A skill keyword is searched together with words like researcher and engineer, so you get the people working on it. Results whose title or snippet contains every word of the keyword are listed first. On X, title and company are read from the person's bio, so check them before adding.</p>
  </form>
  ${W.msg?`<div class="lsmsg" role="status">${esc(W.msg)}</div>`:''}
  <section class="card" style="margin-top:16px" aria-live="polite">
    <div class="lshead"><div><h2>Results ${d?`<span class="muted" style="font:500 14px Inter,sans-serif">· ${people.length} ${people.length===1?'person':'people'}${res.length-people.length?`, ${res.length-people.length} other page${res.length-people.length===1?'':'s'}${W.all?'':' hidden'}`:''}</span>`:''}</h2>
      <p class="muted" style="margin:4px 0 0;font-size:13px">${d?esc(`Searched ${d.scope==='web'?'people pages across the web':d.scope==='x'?'X (Twitter) profiles':'LinkedIn profiles'} for ${d.skill?'people working on ':''}“${d.role}”${d.company?` at “${d.company}”`:''} on ${new Date(d.searchedAt).toLocaleString()}${d.cached?' (saved result)':''}.${d.level==='plain'?' Plain keyword search (the free Serper plan does not allow search operators), so expect fewer exact matches.':d.level==='site'?' Simplified search (the free Serper plan limits search operators).':''}`):'Run a search to see people here.'}</p></div>
      ${d?`<div class="tools" style="margin:0"><label class="chk" style="padding:6px 10px"><input type="checkbox" id="wsAll"${W.all?' checked':''}>Show pages without a person</label>${S.canWrite&&toAdd?`<button class="btn small" data-act="ws-add-all">Add all ${toAdd} to Leads</button>`:''}<button class="btn small" data-act="ws-copy">Copy for a spreadsheet</button></div>`:''}</div>
    ${d?(rows?`<div class="scroll"><table class="stack lstbl"><thead><tr><th>Role fit</th><th>Name</th><th>Title</th><th>Company</th><th>Snippet</th><th>Source</th><th></th></tr></thead><tbody>${rows}</tbody></table></div>`
      :`<div class="empty"><h3>No people found</h3><p>${res.length?`Only ${res.length} page${res.length===1?'':'s'} about the topic. Tick Show pages without a person to see them, or try a job title, a company, or the other search option.`:'Try a broader keyword, drop the company, or switch where to search.'}</p></div>`)
      :`<div class="empty">${ART}<p>Enter a job title such as <b>VP Engineering</b>, or a skill or research area such as <b>Image Reasoning</b>. Role fit rates how likely each person is to need human data or evaluation work. Always confirm a lead on their profile before outreach.</p></div>`}
  </section>`;
}
function viewSearch(){
  const web=S.lsMode!=='library';
  return `<div class="head"><div><h1>Lead search</h1><p>${web?'Find people to contact with a web search: LinkedIn profiles, X (Twitter) profiles, or people pages across the web such as The Org and ZoomInfo. Add the ones you want to Leads.':'Search names, titles, companies, profile snippets and paper links in your saved leads.'}</p></div>
  <div class="seg" role="tablist" aria-label="Where to search"><button role="tab" data-lsmode="web" aria-selected="${web}">Search the web</button><button role="tab" data-lsmode="library" aria-selected="${!web}">Search my leads</button></div></div>
  ${web?viewWebSearch():viewLibSearch()}`;
}
function wsLead(l){const d=W.data;return {name:l.name||l.pageTitle||'Unknown',title:l.title||'',company:wsCompany(l),snippet:l.snippet||'',source:safeUrl(l.url)||l.url,papers:[],verified:false,foundBy:d?d.role+(d.company?' @ '+d.company:''):'',createdAt:Date.now(),updatedAt:Date.now()}}
async function wsAdd(list){
  const rows=list.filter(l=>!inLibrary(l.url)).map(l=>[newId(),wsLead(l)]);if(!rows.length)return;
  try{await saveMany('leads',rows);toast(rows.length===1?`Added ${rows[0][1].name} to Leads`:`Added ${rows.length} people to Leads`)}catch(e){fail(e)}
}
async function wsSearch(e){
  e.preventDefault();
  W.role=$('#wsRole').value.trim();W.company=$('#wsCo').value.trim();W.scope=['web','x'].includes($('#wsScope').value)?$('#wsScope').value:'linkedin';
  if(W.role.length<2){toast('Enter a lead role keyword, for example VP Engineering.');return}
  LS.set('rdl-ls-form',JSON.stringify({role:W.role,company:W.company,scope:W.scope}));
  if(!remote){W.msg='Lead search runs on the signed-in site, where the web search key is kept. Set up the database and team password in Vercel to use it.';render();return}
  W.busy=true;W.msg='';render();
  try{
    const r=await fetch('/api/lead-search',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({role:W.role,company:W.company,scope:W.scope}),credentials:'same-origin',cache:'no-store'});
    const d=await r.json().catch(()=>({}));
    if(r.status===401){S.signedOut=true;S.me=null;toast('Please log in again')}
    else if(!r.ok||d.error)W.msg=d.error||'Search failed.';
    else{W.data=d;W.all=false}
  }catch(err){W.msg='Could not reach the search service. Check your connection and try again.'}
  finally{W.busy=false;render()}
}
function wsCopy(){
  const d=W.data;if(!d)return;const res=(d.leads||[]).filter(l=>l.person!==false||W.all);
  const cell=v=>String(v??'').replace(/[\t\r\n]+/g,' ');
  const txt=[['Role fit','Name','Title','Company','Snippet','Source link'],...res.map(l=>{const R=roleFit(l.title||(d.skill?'':d.role));return [R?R.rating:'',l.name,l.title||(l.name?'':l.pageTitle),wsCompany(l),l.snippet,l.url]})].map(r=>r.map(cell).join('\t')).join('\n');
  navigator.clipboard.writeText(txt).then(()=>toast(`Copied ${res.length} row${res.length===1?'':'s'}. Paste into a spreadsheet.`),()=>toast('Could not copy. Your browser blocked the clipboard.'));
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
  on('#wsForm','onsubmit',wsSearch);
  on('#wsAll','onchange',e=>{W.all=e.target.checked;render()});
}
document.addEventListener('click',e=>{
  const t=e.target.closest('[data-tab],[data-act],[data-edit],[data-papers],[data-ver],[data-co],[data-open],[data-editco],[data-lsmode],[data-wsadd]');if(!t)return;
  const d=t.dataset;
  if(d.tab){go(d.tab);return}
  if(d.lsmode){S.lsMode=d.lsmode;render();return}
  if(d.wsadd!==undefined){const l=W.data&&W.data.leads[+d.wsadd];if(l)wsAdd([l]);return}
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
  else if(a==='ws-add-all'){if(W.data)wsAdd(W.data.leads.filter(l=>l.person!==false))}
  else if(a==='ws-copy')wsCopy();
  else if(a==='clear'){e.preventDefault();Object.assign(S,{q:'',fSrc:'',fVer:'',fCo:'',fPapers:false});render()}
});
function go(tab){S.tab=tab;if(tab!=='companies')S.openCo=null;if(location.hash!=='#'+tab)history.replaceState(null,'','#'+tab);render();scrollTo(0,0)}
addEventListener('hashchange',()=>{const h=location.hash.slice(1);if(['leads','search','companies'].includes(h)&&h!==S.tab)go(h)});
$('#auth').onclick=async()=>{if(S.signedOut){if(!remote)login();else{const e=$('#lg-pass');if(e)e.focus()}return}
  if(remote){try{await api('DELETE','/api/session')}catch(e){}S.leads=new Map();S.companies=new Map()}else LS.set('rdl-signed-out','1');S.signedOut=true;S.me=null;render();toast('Logged out')};
function login(){S.signedOut=false;LS.set('rdl-signed-out','0');S.mode='local';localLoad();render()}
async function doLogin(e){e.preventDefault();const btn=$('#lg-go'),msg=$('#lg-msg');btn.disabled=true;msg.textContent='Logging in…';
  const name=$('#lg-name').value.trim();
  try{const j=await api('POST','/api/session',{name,password:$('#lg-pass').value});LS.set('rdl-name',name);await signedIn(j.name)}
  catch(err){btn.disabled=false;msg.textContent=err.message||'Could not log in.'}}
async function signedIn(name){S.signedOut=false;S.me=name;S.mode='loading';render();try{await loadAll()}catch(e){if(e.status!==401)toast('Could not load the library: '+e.message)}S.mode='ok';render()}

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
    const coJobs=[];
    for(const c of uniqCos){const id=slug(c.name);const prev=S.companies.get(id)||{};const n={...prev,name:c.name,updatedAt:Date.now()};for(const k of ['website','industry','location','notes'])if(c[k])n[k]=c[k];coJobs.push([id,n])}
    const seen=new Map();
    for(const l of leads){const key1=l.source?'s:'+norm(l.source):null,key2='n:'+norm(l.name)+'|'+norm(l.company);
      let id=(key1&&idx.get(key1))||idx.get(key2);const fresh=!id;if(!id)id=newId();if(key1)idx.set(key1,id);idx.set(key2,id);
      const prev=seen.get(id)||S.leads.get(id)||{};const pu=new Set((prev.papers||[]).map(p=>p.url));
      const n={...prev,name:l.name,updatedAt:Date.now(),papers:[...(prev.papers||[]),...l.papers.filter(p=>!pu.has(p.url))]};
      for(const k of ['title','company','snippet','source'])if(l[k])n[k]=l[k];
      if(l.verified&&!prev.verified){n.verified=true;n.verifiedBy=S.me||null;n.verifiedAt=Date.now()}else if(n.verified===undefined)n.verified=false;
      if(fresh&&!prev.createdAt)n.createdAt=Date.now();
      seen.set(id,n)}
    prog.textContent=`Saving ${total} rows…`;
    try{if(coJobs.length)await saveMany('companies',coJobs);if(seen.size)await saveMany('leads',[...seen])}catch(e){failed=total;fail(e)}
    close();if(failed)return;toast('Imported '+[seen.size?`${seen.size} lead${seen.size===1?'':'s'}`:'',uniqCos.length?`${uniqCos.length} compan${uniqCos.length===1?'y':'ies'}`:''].filter(Boolean).join(' and '))};
}
document.addEventListener('dragover',e=>{if(!S.signedOut&&S.canWrite&&e.dataTransfer?.types?.includes('Files'))e.preventDefault()});
document.addEventListener('drop',e=>{const f=e.dataTransfer?.files?.[0];if(!f||S.signedOut||!S.canWrite)return;e.preventDefault();if(/\.csv$|\.tsv$|text\/csv/i.test(f.name+f.type))readFile(f,S.tab==='companies'?'companies':'leads');else toast('Drop a .csv file')});

/* ---------- boot ---------- */
const h=location.hash.slice(1);if(['leads','search','companies'].includes(h))S.tab=h;
render();
(async()=>{
  let s=null;try{const r=await fetch('/api/session',{credentials:'same-origin'});if(r.ok)s=await r.json()}catch(e){}
  if(s&&s.configured){
    remote=true;
    if(s.name)await signedIn(s.name);else{S.signedOut=true;S.mode='ok';render()}
    // pick up teammates' changes when coming back to the tab, and every minute while open
    const refresh=()=>{const ae=document.activeElement;if(remote&&!S.signedOut&&document.visibilityState==='visible'&&!document.querySelector('.overlay')&&!(ae&&/INPUT|TEXTAREA|SELECT/.test(ae.tagName)))loadAll().then(render).catch(()=>{})};
    document.addEventListener('visibilitychange',refresh);setInterval(refresh,60000);
  }else{
    S.signedOut=LS.get('rdl-signed-out')==='1';S.mode='local';localLoad();render();
  }
})();
}
