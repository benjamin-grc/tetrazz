// Écrit public/config.js à partir des variables de build Cloudflare :
// SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY et, en option, SUPABASE_PROVIDERS.
// Sans les deux premières, le site est publié sans comptes ni classement.
// Lancé par Cloudflare avant chaque déploiement.
import { writeFileSync } from 'node:fs';

const url = (process.env.SUPABASE_URL || '').trim().replace(/\/+$/, '');
const key = (process.env.SUPABASE_PUBLISHABLE_KEY || '').trim();
const fail = (msg) => { console.error(`Erreur : ${msg}`); process.exit(1); };

if (!url || !key) {
  console.log('SUPABASE_URL ou SUPABASE_PUBLISHABLE_KEY absent : site publié sans comptes ni classement.');
  process.exit(0);
}
if (!url.startsWith('https://')) fail('SUPABASE_URL doit commencer par https://');
if (key.startsWith('sb_secret_')) fail('SUPABASE_PUBLISHABLE_KEY contient une clé secrète. Mets la clé publishable.');
if (key.startsWith('eyJ')) {
  // ancienne clé JWT : on refuse la clé service_role, qui donne tous les droits sur la base
  let role = '';
  try { role = JSON.parse(Buffer.from(key.split('.')[1], 'base64url').toString()).role; } catch {}
  if (role === 'service_role') fail('SUPABASE_PUBLISHABLE_KEY contient la clé service_role. Mets la clé publishable ou anon.');
}

// fournisseurs de connexion en plus du code e-mail, s'ils sont activés dans Supabase (ex. « discord,google »)
const KNOWN = ['discord', 'google', 'github'];
const providers = (process.env.SUPABASE_PROVIDERS || '').split(',').map((p) => p.trim().toLowerCase()).filter(Boolean);
const unknown = providers.filter((p) => !KNOWN.includes(p));
if (unknown.length) fail(`SUPABASE_PROVIDERS : fournisseur inconnu (${unknown.join(', ')}). Possibles : ${KNOWN.join(', ')}.`);

const config = JSON.stringify({ supabaseUrl: url, supabaseKey: key, providers }, null, 2);
writeFileSync(new URL('../public/config.js', import.meta.url), `window.TETRAZZ = ${config};\n`);
console.log(`Comptes et classement activés (${url}).`);
