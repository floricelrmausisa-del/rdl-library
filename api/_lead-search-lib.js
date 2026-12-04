// Lead search helpers, ported from RDL Signal Board: query building and parsing of web results into people.
const clean = (s, n = 120) => String(s || '').replace(/[\u0000-\u001f"]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n);
const words = (s) => String(s || '').replace(/[^\p{L}\p{N}&.+# ]+/gu, ' ').replace(/\s+/g, ' ').trim();

const ROLEISH = /\b(chief|c[a-z]o|founder|co-?founder|president|head|vp|svp|evp|vice president|director|manager|lead|engineer|scientist|researcher|officer|partner|principal|staff|senior|operations|ops|product|program|specialist|analyst|architect|consultant|advisor|owner|gm|professor|phd|fellow|member of technical staff|mts|investor|recruiter)\b/i;

// "VP Engineering" is a job title; "Image Reasoning" is a skill or research area. A skill keyword is
// searched together with people words (researcher, engineer) so results are people, not articles.
const isTitleKeyword = (kw) => ROLEISH.test(kw);

// People-profile sites whose page titles follow "Name - Title - Company | Site".
const PEOPLE_SITES = ['theorg.com', 'zoominfo.com', 'crunchbase.com', 'rocketreach.co', 'apollo.io', 'signalhire.com', 'contactout.com'];

// Returns the list of queries to run, at one of three operator levels:
//   full  – site:, quotes and OR (paid Serper plans, Brave)
//   site  – a single site: filter and plain words, no quotes or OR
//   plain – plain words only
// Serper's free plan rejects some operators ("Query pattern not allowed for free accounts"); the route
// steps down a level when that happens and the parser does the filtering instead.
const AI_WORD = /\b(ai|a\.i\.|ml|machine learning|llm|genai|artificial intelligence|deep learning)\b/i;
const LEVELS = ['full', 'site', 'plain'];
function buildQueries({ role, company, scope, level = 'full', simple }) {
  if (simple) level = 'plain';
  const title = isTitleKeyword(role);
  if (level !== 'full') {
    const kw = words(role);
    // Do not add "AI" when the keyword already says it ("AI" + "AI" narrowed results to nothing).
    const co = company ? words(company) : AI_WORD.test(role) ? '' : 'AI';
    const people = title ? [''] : ['researcher', 'engineer'];
    const join = (...p) => p.filter(Boolean).join(' ');
    if (scope === 'x') {
      // X has no job-title field: the keyword has to appear in the bio, so people words stay loose.
      const pre = level === 'site' ? 'site:x.com' : '';
      return people.map((p) => join(pre, kw, p, co, level === 'site' ? '' : 'x.com'));
    }
    if (level === 'site') {
      if (scope === 'web') return people.map((p, i) => join(i ? 'site:zoominfo.com' : 'site:theorg.com', kw, p, co));
      return people.map((p) => join('site:linkedin.com/in', kw, p, co));
    }
    if (scope === 'web') return people.map((p, i) => join(kw, p, co, i ? 'zoominfo' : 'theorg'));
    return people.map((p) => join(kw, p, co, 'linkedin profile'));
  }
  const kw = `"${role}"`;
  const co = company ? `"${company}"` : AI_WORD.test(role) ? '' : '(AI OR "machine learning" OR robotics)';
  const ppl = title ? '' : '(researcher OR engineer OR scientist OR lead OR head)';
  if (scope === 'x') return [['(site:x.com OR site:twitter.com)', kw, ppl, co, '-inurl:status'].filter(Boolean).join(' ')];
  const sites = scope === 'web'
    ? `(${['site:linkedin.com/in', ...PEOPLE_SITES.map((s) => `site:${s}`)].join(' OR ')})`
    : 'site:linkedin.com/in';
  return [[sites, kw, ppl, co].filter(Boolean).join(' ')];
}
// Kept for callers that want one query string (the first one).
const buildQuery = (o) => buildQueries(o)[0];

const SEP = /\s+[-–—|·•]\s+/;
const SITE_SUFFIX = /\s*[|\-–—:]\s*(LinkedIn|The Org|ZoomInfo|Crunchbase(?: Person Profile)?|RocketReach|Apollo(?:\.io)?|SignalHire|ContactOut|X|Twitter)\s*$/i;
// Words that never appear in a person's name: a page title starting with them is an article, not a profile.
const NOT_NAME = /\b(ai|the|how|what|why|with|for|and|of|in|on|to|a|an|is|are|your|our|new|best|top|guide|image|images|reasoning|visual|model|models|vision|learning|data|research|team|careers?|jobs?|news|blog|about|inc|llc|ltd|corp|company|university|lab|labs|reddit|video|tools?|open|source|state|art|capabilities|email|phone|number|contact|information|profile|people|employees|org|chart|engineering|product|services?)\b/i;
function looksLikeName(s) {
  s = String(s || '').trim();
  if (!s || s.length > 50 || /\d|[@:?!/]/.test(s)) return false;
  const t = s.replace(/\([^)]*\)/g, ' ').replace(/,.*$/, '').trim().split(/\s+/);
  if (t.length < 2 || t.length > 4) return false;
  if (NOT_NAME.test(t.join(' '))) return false;
  return t.every((w) => /^[\p{Lu}][\p{L}.'’-]*$/u.test(w));
}

function splitTitleCompany(s) {
  const m = String(s).split(/\s(?:at|@)\s/i);
  return m.length >= 2 ? [m[0].trim(), m.slice(1).join(' at ').trim()] : [String(s).trim(), ''];
}

// Profile titles look like "Jane Doe - VP Engineering - Acme | LinkedIn", "Jane Doe – VP of Engineering
// at Acme – LinkedIn" or "Jane Doe - VP Engineering @ Acme - Crunchbase Person Profile". Pull name,
// title and company out of them. Returns person:false when no person can be identified.

// X (Twitter) results: profile pages titled "Jane Doe (@jane) / X" with the bio as snippet, or posts titled
// "Jane Doe on X: ..." whose author is the lead. Both become the author's profile link; title and company come from the bio.
const X_HOST = /^(x|twitter|mobile\.twitter)\.com$/;
const X_RESERVED = new Set(['home', 'search', 'i', 'explore', 'hashtag', 'intent', 'share', 'settings', 'login', 'signup', 'notifications', 'messages', 'tos', 'privacy', 'about', 'jobs']);
function parseX(url, res, { company }) {
  const handle = (url.pathname.split('/')[1] || '').replace(/^@/, '');
  if (!/^[A-Za-z0-9_]{1,15}$/.test(handle) || X_RESERVED.has(handle.toLowerCase())) return null;
  const isPost = /\/status\//.test(url.pathname);
  const rawTitle = String(res.title || '').replace(/\s*\.\.\.\s*$/, '').trim();
  let name = '';
  const m = rawTitle.match(/^(.+?)\s*\(@[A-Za-z0-9_]{1,15}\)/) || rawTitle.match(/^(.+?)\s+on\s+(?:X|Twitter)\b/i);
  if (m) name = m[1].replace(/[^\p{L}\p{N} .'’-]+/gu, ' ').replace(/\s+/g, ' ').trim();
  const bio = clean(res.snippet, 400);
  let title = '', co = '';
  // "Head of Human Data @AcmeAI", "Research Scientist at Figure | ...", "Co-founder & CTO of Acme"
  const CO = '@?([A-Z0-9][A-Za-z0-9&_-]*(?:\\.[a-z]{2,})?(?:\\s+[A-Z0-9][A-Za-z0-9&_-]*){0,3})';
  const seg = (re) => { const m = bio.match(re); return m && ROLEISH.test(m[1]) ? m : null; };
  const hit = seg(new RegExp('([^.|•·;\\n]{2,80}?)\\s+(?:at\\s+|@)' + CO)) || seg(new RegExp('([^.|•·;\\n]{2,80}?)\\s+of\\s+' + CO));
  if (hit) { title = hit[1].replace(/^.*[,:]\s*/, '').trim(); co = hit[2].replace(/([a-z])([A-Z])/g, '$1 $2').trim(); }
  else { const r = bio.match(/[^.|•·]{0,60}\b(?:chief|c[a-z]o|founder|co-?founder|head|vp|director|manager|lead|engineer|scientist|researcher|professor|phd)\b[^.|•·,]{0,40}/i); if (r) title = r[0].trim(); }
  const person = !!name && looksLikeName(name.replace(/\s*\|.*$/, ''));
  return {
    name: person ? clean(name, 80) : '',
    title: person ? clean(title, 140) : '',
    company: person ? clean(co, 100) : '',
    pageTitle: clean(rawTitle, 200),
    snippet: bio,
    url: `https://x.com/${handle}`,
    source: 'X',
    person,
    fromPost: isPost,
    companyGiven: !!company,
  };
}

function parseResult(res, { company, scope }) {
  let url;
  try { url = new URL(res.url); } catch { return null; }
  if (!/^https?:$/.test(url.protocol)) return null;
  const host = url.hostname.replace(/^www\./, '').toLowerCase();
  if (X_HOST.test(host)) return scope === 'x' ? parseX(url, res, { company }) : null;
  if (scope === 'x') return null;
  const isLinkedIn = /(^|\.)linkedin\.com$/.test(host) && /^\/in\//.test(url.pathname);
  const raw = String(res.title || '').replace(/\s*\.\.\.\s*$/, '').replace(SITE_SUFFIX, '').replace(SITE_SUFFIX, '').trim();
  const snippet = clean(res.snippet, 400);
  const parts = raw.split(SEP).map((s) => s.trim()).filter(Boolean);
  let name = '', title = '', co = '', headline = '';
  if (looksLikeName(parts[0])) {
    name = parts[0].replace(/,.*$/, '').trim();
    if (parts.length >= 3) { [title, co] = splitTitleCompany(parts[1]); if (!co) co = parts.slice(2).join(' - '); }
    else if (parts.length === 2) {
      const [t, c] = splitTitleCompany(parts[1]);
      if (c) { title = t; co = c; } else if (ROLEISH.test(parts[1])) title = parts[1]; else headline = parts[1];
    } else if (/,\s*/.test(parts[0])) {
      [title, co] = splitTitleCompany(parts[0].split(/,\s*/).slice(1).join(', '));
    }
    if (!co) { const m = snippet.match(/Experience:\s*([^·|]+?)(?:\s*[·|]|$)/i); if (m) co = m[1].trim(); }
    if (!title) { const m = snippet.match(/^([^·.]{3,80}?)\s+(?:at|@)\s+([^·.,]{2,60})/i); if (m && ROLEISH.test(m[1])) { title = m[1].trim(); if (!co) co = m[2].trim(); } }
    // A second part that is neither a title nor "at Company" is either the company or a headline.
    if (headline && !title && !co) co = headline;
    else if (headline && !title && co.toLowerCase() !== headline.toLowerCase()) title = headline;
  }
  // A person needs a name plus either a title or a company, or must be on a profile site.
  const onPeopleSite = isLinkedIn || PEOPLE_SITES.some((s) => host === s || host.endsWith('.' + s));
  const person = !!name && (!!(title || co) || onPeopleSite) && (scope === 'web' || isLinkedIn);
  url.hash = '';
  return {
    name: person ? clean(name, 80) : '',
    title: person ? clean(title, 140) : '',
    company: person ? clean(co, 100) : '',
    pageTitle: clean(raw, 200),
    snippet,
    url: url.toString(),
    source: isLinkedIn ? 'LinkedIn' : host,
    person,
    companyGiven: !!company,
  };
}

// Leads whose title or snippet contains every word of the keyword are listed first.
const STOP = new Set(['of', 'the', 'and', 'for', 'in', 'at', '&', 'a']);
function roleMatch(lead, role) {
  const hay = `${lead.title} ${lead.pageTitle} ${lead.snippet}`.toLowerCase();
  const ws = role.toLowerCase().split(/[^a-z0-9+#]+/).filter((w) => w && !STOP.has(w));
  return ws.every((w) => hay.includes(w));
}

module.exports = { clean, isTitleKeyword, PEOPLE_SITES, LEVELS, buildQueries, looksLikeName, parseResult, roleMatch };
