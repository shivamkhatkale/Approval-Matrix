// Creates the tables, and loads seed/seed.json when the database is empty.
//   TURSO_DATABASE_URL=libsql://... TURSO_AUTH_TOKEN=... node tools/init-db.mjs      (no env -> local.db)
import { createClient } from '@libsql/client';
import { readFileSync } from 'node:fs';
const db = createClient({ url: process.env.TURSO_DATABASE_URL || 'file:local.db', authToken: process.env.TURSO_AUTH_TOKEN });
for (const s of readFileSync(new URL('../db/schema.sql', import.meta.url), 'utf8').split(';').map(x => x.replace(/--.*$/gm, '').trim()).filter(Boolean)) await db.execute(s);
const n = Number((await db.execute('SELECT COUNT(*) n FROM corps')).rows[0].n);
if (!n) {
  const seed = JSON.parse(readFileSync(new URL('../seed/seed.json', import.meta.url), 'utf8'));
  const st = []; seed.corps.forEach((c, i) => { st.push({ sql: 'INSERT INTO corps(id,type,env,heading,pos) VALUES(?,?,?,?,?)', args: [c.id, c.type, c.env || '', c.heading || '', i + 1] }); c.users.forEach((u, j) => st.push({ sql: 'INSERT INTO users(corp_id,role,user_id,login,tp,pos) VALUES(?,?,?,?,?,?)', args: [c.id, u.role, u.user, u.login, u.tp || '', j + 1] })); });
  st.push({ sql: "INSERT INTO meta(k,v) VALUES('updated',?)", args: [String(Date.now())] });
  await db.batch(st, 'write'); console.log('Seeded', seed.corps.length, 'Corp IDs');
} else console.log('Database already has data; seed skipped.');
console.log('Database ready:', process.env.TURSO_DATABASE_URL || 'file:local.db');
