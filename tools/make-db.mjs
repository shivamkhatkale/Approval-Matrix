// Makes approval-matrix.db (SQLite, WAL mode, tables + seed data) to upload in Turso -> Create Database -> Upload SQLite File.
import { createClient } from '@libsql/client';
import { readFileSync, rmSync } from 'node:fs';
const out = 'approval-matrix.db'; for (const x of ['', '-wal', '-shm']) rmSync(out + x, { force: true });
const db = createClient({ url: 'file:' + out });
await db.execute('PRAGMA journal_mode=WAL');
for (const s of readFileSync(new URL('../db/schema.sql', import.meta.url), 'utf8').split(';').map(x => x.replace(/--.*$/gm, '').trim()).filter(Boolean)) await db.execute(s);
const seed = JSON.parse(readFileSync(new URL('../seed/seed.json', import.meta.url), 'utf8'));
const st = []; seed.corps.forEach((c, i) => { st.push({ sql: 'INSERT INTO corps(id,type,env,heading,pos) VALUES(?,?,?,?,?)', args: [c.id, c.type, c.env || '', c.heading || '', i + 1] }); c.users.forEach((u, j) => st.push({ sql: 'INSERT INTO users(corp_id,role,user_id,login,tp,pos) VALUES(?,?,?,?,?,?)', args: [c.id, u.role, u.user, u.login, u.tp || '', j + 1] })); });
st.push({ sql: "INSERT INTO meta(k,v) VALUES('updated',?)", args: [String(Date.now())] });
await db.batch(st, 'write'); await db.execute('PRAGMA wal_checkpoint(TRUNCATE)'); db.close();
console.log('Created', out);
