// Shared helpers for the RDL Library API: database, shared-password sessions, JSON replies.
const crypto = require('crypto');
const { neon } = require('@neondatabase/serverless');

const DB_URL = process.env.DATABASE_URL || process.env.POSTGRES_URL || '';
const PASSWORD = process.env.APP_PASSWORD || '';
const SECRET = process.env.SESSION_SECRET ||
  crypto.createHash('sha256').update('rdl-library|' + PASSWORD + '|' + DB_URL).digest('hex');
const COOKIE = 'rdl_session';
const MAX_AGE = 60 * 60 * 24 * 30; // 30 days
const COLLECTIONS = new Set(['leads', 'companies']);

const configured = () => Boolean(DB_URL && PASSWORD);

let sql = null;
let ready = null;
function db() {
  if (!sql) sql = neon(DB_URL);
  // One table holds both collections; each row is one lead or one company as JSON.
  if (!ready) ready = sql`create table if not exists rdl_items (
      coll text not null,
      id text not null,
      data jsonb not null,
      updated_at timestamptz not null default now(),
      primary key (coll, id)
    )`.catch((e) => { ready = null; throw e; });
  return ready.then(() => sql);
}

const sign = (v) => crypto.createHmac('sha256', SECRET).update(v).digest('base64url');

function makeSession(name) {
  const payload = Buffer.from(JSON.stringify({ name, exp: Date.now() + MAX_AGE * 1000 })).toString('base64url');
  return payload + '.' + sign(payload);
}

function readSession(req) {
  const raw = (req.headers.cookie || '').split(/;\s*/).find((c) => c.startsWith(COOKIE + '='));
  if (!raw) return null;
  const [payload, mac] = raw.slice(COOKIE.length + 1).split('.');
  if (!payload || !mac) return null;
  const want = Buffer.from(sign(payload));
  const got = Buffer.from(mac);
  if (want.length !== got.length || !crypto.timingSafeEqual(want, got)) return null;
  try {
    const s = JSON.parse(Buffer.from(payload, 'base64url').toString());
    return s.exp > Date.now() ? s : null;
  } catch { return null; }
}

function setCookie(res, value, maxAge) {
  res.setHeader('Set-Cookie',
    `${COOKIE}=${value}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${maxAge}`);
}

function passwordOk(input) {
  const a = crypto.createHash('sha256').update(String(input || '')).digest();
  const b = crypto.createHash('sha256').update(PASSWORD).digest();
  return PASSWORD && crypto.timingSafeEqual(a, b);
}

function send(res, status, body) {
  res.setHeader('Cache-Control', 'no-store');
  res.status(status).json(body);
}

// Wraps a handler: checks configuration and login, and turns errors into JSON.
function guarded(handler) {
  return async (req, res) => {
    try {
      if (!configured()) return send(res, 503, { error: 'not_configured' });
      const session = readSession(req);
      if (!session) return send(res, 401, { error: 'not_logged_in' });
      await handler(req, res, session);
    } catch (e) {
      console.error(e);
      send(res, 500, { error: 'server_error', message: 'Something went wrong on the server.' });
    }
  };
}

const validId = (id) => typeof id === 'string' && /^[A-Za-z0-9._:-]{1,160}$/.test(id);

module.exports = { db, configured, makeSession, readSession, setCookie, passwordOk, send, guarded, validId, COLLECTIONS, MAX_AGE };
