// POST {role, company?, scope: 'linkedin'|'web'}: web search for people in a role or working on a skill,
// parsed into leads (name, title, company, snippet, source link). Same behaviour as RDL Signal Board's Lead search.
//
// The search key lives only in the Vercel environment, never in the repo or the browser:
//   SERPER_API_KEY        Google results via serper.dev (best for LinkedIn profiles)
//   BRAVE_SEARCH_API_KEY  Brave Search API
// If both are set, Serper is used first and Brave is the fallback.
const { guarded, send } = require('./_lib');
const { LEVELS, buildQueries, clean, isTitleKeyword, parseResult, roleMatch } = require('./_lead-search-lib');

// 20 searches a minute per IP, in memory per server instance, to protect the search quota.
const WINDOW = 60 * 1000, MAX_HITS = 20;
const hits = new Map();
const ipOf = (req) => String(req.headers['x-forwarded-for'] || '').split(',')[0].trim() || req.headers['x-real-ip'] || 'unknown';
function limited(ip) {
  const now = Date.now(), h = (hits.get(ip) || []).filter((t) => now - t < WINDOW);
  h.push(now); hits.set(ip, h);
  if (hits.size > 5000) hits.clear();
  return h.length > MAX_HITS;
}

// The same query within an hour is served from memory, so repeat searches do not spend quota.
const CACHE_MS = 60 * 60 * 1000;
const cache = new Map();

// Keys pasted into Vercel sometimes carry quotes, spaces or a line break.
const cleanKey = (k) => String(k || '').trim().replace(/^["']|["']$/g, '').trim();

class SearchError extends Error {
  constructor(provider, status, detail) {
    super(`${provider} ${status} ${detail}`);
    this.provider = provider; this.status = status; this.detail = detail;
  }
}
async function fail(provider, r) {
  let detail = '';
  try { detail = (await r.text()).replace(/\s+/g, ' ').slice(0, 300); } catch {}
  throw new SearchError(provider, r.status, detail);
}
const NAMES = { serper: 'Serper', brave: 'Brave Search' };
const ENV = { serper: 'SERPER_API_KEY', brave: 'BRAVE_SEARCH_API_KEY' };
function explain(e) {
  if (!(e instanceof SearchError)) {
    if (e && (e.name === 'TimeoutError' || e.name === 'AbortError')) return 'The web search service took too long to answer. Try again in a minute.';
    return `Could not reach the web search service (${clean(e && e.message, 120) || 'network error'}).`;
  }
  const n = NAMES[e.provider], d = e.detail.toLowerCase();
  if (e.status === 401 || e.status === 403 || /unauthori[sz]ed|invalid.*key|api key/.test(d)) return `${n} rejected the API key (${e.status}). Check that ${ENV[e.provider]} in Vercel is the full key with no quotes or spaces, then redeploy.`;
  if (/credit|quota|limit exceeded|subscription|plan/.test(d) || e.status === 402) return `${n} says the account is out of credits or has no active plan (${e.status}). Check the account dashboard.`;
  if (e.status === 429) return `${n} is rate limiting searches (429). Wait a minute and try again.`;
  return `${n} returned an error (${e.status})${e.detail ? ': ' + clean(e.detail, 160) : ''}.`;
}

// Lowest operator level the Serper key accepts, learned from "not allowed for free accounts" errors.
let serperLevel = 0;
const freePlanError = (e) => e instanceof SearchError && e.provider === 'serper' && e.status === 400 && /not allowed for free/i.test(e.detail);

async function searchSerper(q, key, num = 20) {
  const r = await fetch('https://google.serper.dev/search', {
    method: 'POST',
    headers: { 'X-API-KEY': key, 'Content-Type': 'application/json' },
    body: JSON.stringify({ q, num }),
    signal: AbortSignal.timeout(12000),
  });
  if (!r.ok) await fail('serper', r);
  const d = await r.json();
  return (d.organic || []).map((x) => ({ title: x.title, url: x.link, snippet: x.snippet || '' }));
}

async function searchBrave(q, key) {
  const u = new URL('https://api.search.brave.com/res/v1/web/search');
  u.searchParams.set('q', q);
  u.searchParams.set('count', '20');
  const r = await fetch(u, {
    headers: { 'X-Subscription-Token': key, Accept: 'application/json' },
    signal: AbortSignal.timeout(12000),
  });
  if (!r.ok) await fail('brave', r);
  const d = await r.json();
  const strip = (s) => String(s || '').replace(/<[^>]+>/g, '');
  return ((d.web && d.web.results) || []).map((x) => ({ title: strip(x.title), url: x.url, snippet: strip(x.description) }));
}

module.exports = guarded(async (req, res) => {
  if (req.method !== 'POST') { res.setHeader('Allow', 'POST'); return send(res, 405, { error: 'method_not_allowed' }); }
  const origin = req.headers.origin;
  try { if (origin && new URL(origin).host !== req.headers.host) return send(res, 403, { error: 'Bad origin.' }); }
  catch { return send(res, 403, { error: 'Bad origin.' }); }

  const serper = cleanKey(process.env.SERPER_API_KEY), brave = cleanKey(process.env.BRAVE_SEARCH_API_KEY);
  if (!serper && !brave) {
    return send(res, 503, { error: 'Lead search is not set up yet. Add SERPER_API_KEY (serper.dev) or BRAVE_SEARCH_API_KEY (Brave Search API) in Vercel → Settings → Environment Variables, then redeploy.', setup: true });
  }
  if (limited(ipOf(req))) return send(res, 429, { error: 'Too many searches in a minute. Wait a moment and try again.' });

  const body = req.body || {};
  const role = clean(body.role, 80), company = clean(body.company, 80);
  const scope = ['web', 'x'].includes(body.scope) ? body.scope : 'linkedin';
  if (role.length < 2) return send(res, 400, { error: 'Enter a lead role keyword, for example VP Engineering.' });

  const provider = serper ? 'serper' : 'brave';
  let level = serper ? LEVELS[serperLevel] : 'full';
  let qs = buildQueries({ role, company, scope, level });
  const hit = cache.get(`${provider}\n${qs.join('\n')}`);
  if (hit && Date.now() - hit.at < CACHE_MS) return send(res, 200, { ...hit.data, cached: true });

  // A skill keyword runs one query per people word; they run in parallel and are merged.
  const runAll = (fn) => Promise.all(qs.map(fn)).then((rs) => rs.flat());
  let results;
  try {
    if (serper) {
      for (;;) {
        try { results = await runAll((q) => searchSerper(q, serper, level === 'full' ? 20 : 10)); break; }
        catch (e) {
          if (!freePlanError(e) || serperLevel >= LEVELS.length - 1) throw e;
          // Free Serper plan: step down to fewer search operators and retry.
          serperLevel = Math.max(serperLevel, LEVELS.indexOf(level)) + 1;
          level = LEVELS[serperLevel];
          qs = buildQueries({ role, company, scope, level });
        }
      }
    } else results = await runAll((q) => searchBrave(q, brave));
  } catch (e) {
    console.error('lead-search', provider, e && e.message);
    if (serper && brave) {
      try { level = 'full'; qs = buildQueries({ role, company, scope, level }); results = await runAll((q) => searchBrave(q, brave)); }
      catch (e2) { console.error('lead-search brave', e2 && e2.message); }
    }
    if (!results) return send(res, 502, { error: explain(e) });
  }
  const seen = new Set();
  const leads = results
    .map((r) => parseResult(r, { company, scope }))
    .filter((l) => l && !seen.has(l.url) && seen.add(l.url))
    .map((l) => ({ ...l, roleMatch: roleMatch(l, role) }))
    .sort((a, b) => b.person - a.person || b.roleMatch - a.roleMatch);
  const data = { query: qs.join('  +  '), simple: level !== 'full', level, skill: !isTitleKeyword(role), provider, role, company, scope, leads, searchedAt: new Date().toISOString() };
  // Empty results are not cached, so a retry runs a fresh search.
  if (leads.some((l) => l.person)) cache.set(`${provider}\n${qs.join('\n')}`, { at: Date.now(), data });
  if (cache.size > 500) cache.delete(cache.keys().next().value);
  return send(res, 200, data);
});
