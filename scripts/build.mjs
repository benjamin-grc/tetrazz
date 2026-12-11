// Préparation du déploiement, lancée par Wrangler avant chaque `wrangler deploy` et `wrangler dev`
// (voir "build" dans wrangler.jsonc). Elle écrit src/generated/build.js pour le Worker :
// - la configuration Supabase lue dans les variables de build Cloudflare SUPABASE_URL,
//   SUPABASE_PUBLISHABLE_KEY et, en option, SUPABASE_PROVIDERS ; le Worker la sert dans /config.js ;
// - une empreinte de chaque fichier du site, ajoutée à son adresse (?v=…) pour qu'il puisse être
//   gardé longtemps en cache ;
// - l'empreinte du script écrit dans index.html, pour la politique de sécurité.
// Sans les deux variables Supabase, le site est publié sans comptes ni classement.
// Le script n'écrit rien dans public/ : les tests et `wrangler dev` laissent le dépôt propre.
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';

const root = new URL('..', import.meta.url).pathname;
const pub = join(root, 'public');
const url = (process.env.SUPABASE_URL || '').trim().replace(/\/+$/, '');
const key = (process.env.SUPABASE_PUBLISHABLE_KEY || '').trim();
const fail = (msg) => { console.error(`Erreur : ${msg}`); process.exit(1); };
// écrit seulement si le contenu change, pour ne pas relancer `wrangler dev` pour rien
const write = (p, text) => { if (!existsSync(p) || readFileSync(p, 'utf8') !== text) writeFileSync(p, text); };

let supabase = { url: '', key: '' }, providers = [];
if (!url || !key) {
  console.log('SUPABASE_URL ou SUPABASE_PUBLISHABLE_KEY absent : site publié sans comptes ni classement.');
} else {
  // http seulement pour un faux Supabase local, pendant les tests
  if (!url.startsWith('https://') && !/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(url)) fail('SUPABASE_URL doit commencer par https://');
  if (key.startsWith('sb_secret_')) fail('SUPABASE_PUBLISHABLE_KEY contient une clé secrète. Mets la clé publishable.');
  if (key.startsWith('eyJ')) {
    // ancienne clé JWT : on refuse la clé service_role, qui donne tous les droits sur la base
    let role = '';
    try { role = JSON.parse(Buffer.from(key.split('.')[1], 'base64url').toString()).role; } catch {}
    if (role === 'service_role') fail('SUPABASE_PUBLISHABLE_KEY contient la clé service_role. Mets la clé publishable ou anon.');
  }
  // fournisseurs de connexion en plus du code e-mail, s'ils sont activés dans Supabase (ex. « discord,google »)
  const KNOWN = ['discord', 'google', 'github'];
  providers = (process.env.SUPABASE_PROVIDERS || '').split(',').map((p) => p.trim().toLowerCase()).filter(Boolean);
  const unknown = providers.filter((p) => !KNOWN.includes(p));
  if (unknown.length) fail(`SUPABASE_PROVIDERS : fournisseur inconnu (${unknown.join(', ')}). Possibles : ${KNOWN.join(', ')}.`);
  supabase = { url, key };
  console.log(`Comptes et classement activés (${url}).`);
}

// le fichier /config.js servi par le Worker, lu par public/js/site.js
const configJs = `window.TETRAZZ = ${JSON.stringify({ supabaseUrl: supabase.url, supabaseKey: supabase.key, providers })};\n`;

// empreinte de chaque fichier servi, pour les adresses versionnées
const versions = { '/config.js': createHash('sha256').update(configJs).digest('hex').slice(0, 10) };
const walk = (dir) => {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p);
    // pas les polices : style.css les appelle sans empreinte, et le préchargement doit viser la même adresse
    else if (/\.(js|css|png|svg|webmanifest)$/.test(name)) {
      versions['/' + relative(pub, p).split('\\').join('/')] = createHash('sha256').update(readFileSync(p)).digest('hex').slice(0, 10);
    }
  }
};
walk(pub);

// empreinte des scripts écrits directement dans index.html (le choix du thème), autorisés par la
// politique de sécurité du Worker ; tout autre script en ligne serait bloqué
const html = readFileSync(join(pub, 'index.html'), 'utf8');
const scriptHashes = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)]
  .map((m) => `'sha256-${createHash('sha256').update(m[1]).digest('base64')}'`);

mkdirSync(join(root, 'src', 'generated'), { recursive: true });
write(join(root, 'src', 'generated', 'build.js'),
  '// Fichier écrit par scripts/build.mjs à chaque déploiement : ne pas modifier, ne pas versionner.\n' +
  `export const SUPABASE = ${JSON.stringify(supabase)};\n` +
  `export const CONFIG_JS = ${JSON.stringify(configJs)};\n` +
  `export const SCRIPT_HASHES = ${JSON.stringify(scriptHashes)};\n` +
  `export const VERSIONS = ${JSON.stringify(versions, null, 1)};\n`);
console.log(`${Object.keys(versions).length} fichiers versionnés pour le cache.`);
