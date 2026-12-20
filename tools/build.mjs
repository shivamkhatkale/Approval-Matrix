// Builds dist/index.html: login page + the whole app encrypted (AES-GCM) with the login's User ID + password.
// Needs env APP_USER and APP_PASSWORD (set them in Netlify). Data is NOT in the page; it comes from /api/state.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { pbkdf2Sync, createCipheriv, randomBytes } from 'node:crypto';
const user = process.env.APP_USER, pass = process.env.APP_PASSWORD;
if (!user || !pass) { console.error('APP_USER and APP_PASSWORD must be set.'); process.exit(1); }
const rd = f => readFileSync(new URL('../src/' + f, import.meta.url), 'utf8');
const payload = JSON.stringify({ title: 'Approval Workflow & User Matrix', css: rd('app.css'), body: rd('app.body.html'), js: rd('app.js') });
const salt = randomBytes(16), iv = randomBytes(12);
const key = pbkdf2Sync(user.trim().toLowerCase() + '\0' + pass, salt, 600000, 32, 'sha256');
const c = createCipheriv('aes-256-gcm', key, iv);
const ct = Buffer.concat([c.update(payload, 'utf8'), c.final(), c.getAuthTag()]);
const html = rd('shell.html').replace('__SALT__', salt.toString('base64')).replace('__IV__', iv.toString('base64')).replace('__CT__', ct.toString('base64'));
mkdirSync('dist', { recursive: true }); writeFileSync('dist/index.html', html);
console.log('dist/index.html', (html.length / 1024).toFixed(0) + ' KB');
