// Serveur de test du site : sert public/ avec le repli sur index.html pour les adresses du site,
// sans le Worker. Il ajoute à jeu.js un accès aux fonctions internes du jeu (window.__T) pour que
// les tests puissent terminer une partie ou jouer un accord ; cet accès n'existe pas en ligne.
// /config.js renvoie un site sans comptes ; les tests de comptes le remplacent par un faux Supabase.
import { existsSync, readFileSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, normalize } from 'node:path';

const ROOT = new URL('../../public/', import.meta.url).pathname;
const PORT = +process.argv[2] || 8788;
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2', '.txt': 'text/plain; charset=utf-8', '.webmanifest': 'application/manifest+json' };
const HOOK = "window.TZGame=API;window.__T={finishSprint(){S=fresh('sprint');S.lines=40;S.pieces=104;S.time=48210;S.atk=12;S.score=5400;finish()}," +
  "finishBlitz(){S=fresh('blitz');S.lines=60;S.level=8;S.pieces=180;S.time=BLITZ;S.atk=40;S.score=32500;finish()},S:()=>S," +
  "combo(n){showCombo(n)},clear(cb,k){playClear(cb,k||'single','#e5484d')},pv:()=>BG.pv,cad(){cadence('#e5484d')}};";

createServer((req, res) => {
  const path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  if (path === '/config.js') {
    res.writeHead(200, { 'content-type': TYPES['.js'] });
    return res.end('window.TETRAZZ={supabaseUrl:"",supabaseKey:"",providers:[]};');
  }
  let file = normalize(join(ROOT, path));
  if (!file.startsWith(ROOT) || !existsSync(file) || statSync(file).isDirectory()) file = join(ROOT, 'index.html');
  let body = readFileSync(file);
  if (file.endsWith('/js/jeu.js')) {
    const src = body.toString();
    if (!src.includes('window.TZGame=API;')) throw new Error('jeu.js a changé : mettre à jour le crochet de test');
    body = Buffer.from(src.replace('window.TZGame=API;', HOOK));
  }
  res.writeHead(200, { 'content-type': TYPES[extname(file)] || 'application/octet-stream' });
  res.end(body);
}).listen(PORT, '127.0.0.1', () => console.log(`site de test sur http://127.0.0.1:${PORT}`));
