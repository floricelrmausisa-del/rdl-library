// GET: every lead and company.
// POST {coll, rows:[{id, data}]}: add or replace up to 500 rows.
// DELETE ?coll=leads&id=...: remove one row.
const { db, guarded, send, validId, COLLECTIONS } = require('./_lib');

module.exports = guarded(async (req, res) => {
  const sql = await db();
  if (req.method === 'GET') {
    const rows = await sql`select coll, id, data from rdl_items`;
    const out = { leads: {}, companies: {} };
    for (const r of rows) if (out[r.coll]) out[r.coll][r.id] = r.data;
    return send(res, 200, out);
  }
  if (req.method === 'POST') {
    const { coll, rows } = req.body || {};
    if (!COLLECTIONS.has(coll) || !Array.isArray(rows) || !rows.length || rows.length > 500)
      return send(res, 400, { error: 'bad_request' });
    if (!rows.every((r) => r && validId(r.id) && r.data && typeof r.data === 'object' && !Array.isArray(r.data)))
      return send(res, 400, { error: 'bad_request' });
    const payload = JSON.stringify(rows.map((r) => ({ id: r.id, data: r.data })));
    if (payload.length > 4_000_000) return send(res, 413, { error: 'too_large' });
    await sql`insert into rdl_items (coll, id, data, updated_at)
      select ${coll}, x.id, x.data, now()
      from jsonb_to_recordset(${payload}::jsonb) as x(id text, data jsonb)
      on conflict (coll, id) do update set data = excluded.data, updated_at = now()`;
    return send(res, 200, { ok: true, saved: rows.length });
  }
  if (req.method === 'DELETE') {
    const { coll, id } = req.query || {};
    if (!COLLECTIONS.has(coll) || !validId(id)) return send(res, 400, { error: 'bad_request' });
    await sql`delete from rdl_items where coll = ${coll} and id = ${id}`;
    return send(res, 200, { ok: true });
  }
  res.setHeader('Allow', 'GET, POST, DELETE');
  send(res, 405, { error: 'method_not_allowed' });
});
