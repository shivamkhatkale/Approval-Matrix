// Netlify Function: shared database API for the Approval Matrix page (Turso / libSQL).
//   GET  /api/state    -> { corps:[{id,type,env,heading,users:[{rid,role,user,login,tp}]}], updated }
//   POST /api/unlock   -> { token }   body {code}: code = current UTC time as 2026-12-20T09:12:44Z (+/- 90 s)
//   POST /api/op       -> new state   body {op:'addUser'|'deleteUser'|'deleteCorp'|'heading'|'meta', ...}
// Every call needs the page login (HTTP Basic, from env APP_USER / APP_PASSWORD); changes also need the unlock token.
import { createClient } from '@libsql/client';
import { createHmac, timingSafeEqual } from 'node:crypto';

let client;
const db = () => client ??= createClient({ url: process.env.TURSO_DATABASE_URL || 'file:local.db', authToken: process.env.TURSO_AUTH_TOKEN });
const json = (b, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' } });
const same = (a, b) => { a = Buffer.from(String(a)); b = Buffer.from(String(b)); return a.length === b.length && timingSafeEqual(a, b); };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const secret = () => process.env.APP_SECRET || ('amx:' + (process.env.APP_PASSWORD || ''));
const sign = exp => exp + '.' + createHmac('sha256', secret()).update('admin:' + exp).digest('hex');
const TOKEN_MS = 30 * 60 * 1000;
const tokenOk = req => { const [exp, mac] = (req.headers.get('x-admin-token') || '').split('.'); if (!exp || !mac || Number(exp) < Date.now()) return false; const good = sign(exp).split('.')[1]; return same(mac, good); };
function loginOk(req) {
  const h = req.headers.get('authorization') || ''; if (!h.startsWith('Basic ')) return false;
  let t = ''; try { t = Buffer.from(h.slice(6), 'base64').toString('utf8'); } catch { return false; }
  const i = t.indexOf(':'); if (i < 0) return false;
  const u = process.env.APP_USER || '', p = process.env.APP_PASSWORD || ''; if (!u || !p) return false;
  return same(t.slice(0, i).trim().toLowerCase(), u.trim().toLowerCase()) & same(t.slice(i + 1), p) ? true : false;
}
const codeOk = c => /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/.test(c) && Math.abs(Date.parse(c) - Date.now()) <= 90000;

const TYPES = ['fin', 'nonfin', 'both', 'none'], ENVS = ['', 'dev', 'sit', 'uat', 'sit-uat'];
const ROLES = ['Maker', 'Checker', 'Viewer', 'Director', 'Partner', 'Proprietor'];
const str = (v, max) => String(v ?? '').trim().slice(0, max);

async function state() {
  const [c, u, m] = await Promise.all([db().execute('SELECT id,type,env,heading FROM corps ORDER BY pos,rowid'), db().execute('SELECT rid,corp_id,role,user_id,login,tp FROM users ORDER BY pos,rid'), db().execute("SELECT v FROM meta WHERE k='updated'")]);
  const by = {}; const corps = c.rows.map(r => (by[r.id] = { id: r.id, type: r.type, env: r.env, heading: r.heading, users: [] }));
  for (const r of u.rows) by[r.corp_id]?.users.push({ rid: Number(r.rid), role: r.role, user: r.user_id, login: r.login, tp: r.tp });
  return { corps, updated: m.rows[0] ? Number(m.rows[0].v) : null };
}
const touch = () => db().execute({ sql: "INSERT INTO meta(k,v) VALUES('updated',?) ON CONFLICT(k) DO UPDATE SET v=excluded.v", args: [String(Date.now())] });

async function op(b) {
  const id = str(b.corp, 60);
  if (!id) return json({ error: 'Corp ID is required.' }, 400);
  if (b.op === 'addUser') {
    const role = str(b.role, 30), user = str(b.user, 60), login = String(b.login ?? '').slice(0, 100), tp = String(b.tp ?? '').slice(0, 100);
    if (!ROLES.includes(role)) return json({ error: 'Pick a valid role.' }, 400);
    if (!user) return json({ error: 'User ID is required.' }, 400);
    if (!login.trim()) return json({ error: 'Login password is required.' }, 400);
    const type = TYPES.includes(b.type) ? b.type : 'fin', env = ENVS.includes(b.env) ? b.env : '';
    const ex = await db().execute({ sql: 'SELECT 1 FROM corps WHERE id=?', args: [id] });
    const stmts = [];
    if (!ex.rows.length) stmts.push({ sql: 'INSERT INTO corps(id,type,env,heading,pos) VALUES(?,?,?,?,(SELECT COALESCE(MAX(pos),0)+1 FROM corps))', args: [id, type, env, str(b.heading, 120)] });
    else stmts.push({ sql: 'UPDATE corps SET type=?, env=? WHERE id=?', args: [type, env, id] });
    stmts.push({ sql: 'INSERT INTO users(corp_id,role,user_id,login,tp,pos) VALUES(?,?,?,?,?,(SELECT COALESCE(MAX(pos),0)+1 FROM users WHERE corp_id=?))', args: [id, role, user, login, tp, id] });
    await db().batch(stmts, 'write');
  } else if (b.op === 'deleteUser') {
    await db().execute({ sql: 'DELETE FROM users WHERE rid=? AND corp_id=?', args: [Number(b.rid), id] });
  } else if (b.op === 'deleteCorp') {
    await db().batch([{ sql: 'DELETE FROM users WHERE corp_id=?', args: [id] }, { sql: 'DELETE FROM corps WHERE id=?', args: [id] }], 'write');
  } else if (b.op === 'heading') {
    await db().execute({ sql: 'UPDATE corps SET heading=? WHERE id=?', args: [str(b.heading, 120), id] });
  } else if (b.op === 'meta') {
    if (!TYPES.includes(b.type) || !ENVS.includes(b.env)) return json({ error: 'Invalid type or environment.' }, 400);
    await db().execute({ sql: 'UPDATE corps SET type=?, env=? WHERE id=?', args: [b.type, b.env, id] });
  } else return json({ error: 'Unknown operation.' }, 400);
  await touch();
  return json(await state());
}

export default async (req) => {
  try {
    const path = new URL(req.url).pathname.replace(/^\/(\.netlify\/functions\/api|api)/, '').replace(/\/+$/, '');
    if (!loginOk(req)) { await sleep(600); return json({ error: 'Not signed in.' }, 401); }
    if (req.method === 'GET' && path === '/state') return json(await state());
    if (req.method !== 'POST') return json({ error: 'Not found.' }, 404);
    const body = await req.json().catch(() => ({}));
    if (path === '/unlock') { if (!codeOk(String(body.code || '').trim())) { await sleep(600); return json({ error: 'Incorrect code.' }, 403); } return json({ token: sign(Date.now() + TOKEN_MS) }); }
    if (path === '/op') { if (!tokenOk(req)) return json({ error: 'Access code expired. Open Customize again.', admin: true }, 401); return await op(body); }
    return json({ error: 'Not found.' }, 404);
  } catch (e) { console.error(e); return json({ error: 'Server error.' }, 500); }
};
export const config = { path: ['/api/*'] };
