// GET: who is logged in. POST {password, name}: log in. DELETE: log out.
const { configured, makeSession, readSession, setCookie, passwordOk, send, MAX_AGE } = require('./_lib');

module.exports = async (req, res) => {
  if (!configured()) return send(res, 200, { configured: false });
  if (req.method === 'GET') {
    const s = readSession(req);
    return send(res, 200, { configured: true, name: s ? s.name : null });
  }
  if (req.method === 'POST') {
    const { password, name } = req.body || {};
    const who = String(name || '').trim().slice(0, 80);
    if (!who) return send(res, 400, { error: 'Please enter your name.' });
    if (!passwordOk(password)) {
      await new Promise((r) => setTimeout(r, 600)); // slow down guessing
      return send(res, 401, { error: 'That password is not right.' });
    }
    setCookie(res, makeSession(who), MAX_AGE);
    return send(res, 200, { configured: true, name: who });
  }
  if (req.method === 'DELETE') {
    setCookie(res, '', 0);
    return send(res, 200, { ok: true });
  }
  res.setHeader('Allow', 'GET, POST, DELETE');
  send(res, 405, { error: 'method_not_allowed' });
};
