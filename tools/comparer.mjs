// Compare deux jeux de poids du bot en duels appariés (mêmes pièces, chacun commence une fois), sans écran.
//   node tools/comparer.mjs --b nouveaux.json [--a anciens.json] [--niveau Fort] [--paires 50] [--workers 2]
//   --opts-a / --opts-b '{"temps":12}' : options de recherche propres à A ou à B (sinon celles du niveau)
// Sans --a, A garde les poids de départ (POIDS de public/js/bot.js). Donne le score de B et l'écart d'Elo,
// avec sa marge d'erreur (intervalle à 95 %).
import { readFileSync } from 'node:fs';
import { Worker, isMainThread, parentPort } from 'node:worker_threads';
import { NIVEAUX, POIDS } from '../public/js/bot.js';
import { versus } from './bot-banc.mjs';

const lire = (f) => { if (!f) return POIDS; const j = JSON.parse(readFileSync(f, 'utf8')); return { ...POIDS, ...(j.poids || j) }; };

if (!isMainThread) {
  parentPort.on('message', ({ a, b, seed, niveau, oa, ob }) => {
    const o = NIVEAUX[niveau], A = { ...(oa || o), poids: a }, B = { ...(ob || o), poids: b };
    const res = [versus(seed, A, B, 1500), versus(seed, B, A, 1500)];
    // points de B sur la paire : 1 par victoire, 0,5 par nul
    const pts = (res[0].winner === 'B' ? 1 : res[0].winner === 'nul' ? 0.5 : 0) + (res[1].winner === 'A' ? 1 : res[1].winner === 'nul' ? 0.5 : 0);
    parentPort.postMessage({ pts });
  });
} else if (process.argv[1].endsWith('comparer.mjs')) {
  const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
  const a = lire(arg('a')), b = lire(arg('b')), niveau = arg('niveau', 'Fort'), paires = +arg('paires', 50), nW = +arg('workers', 2), graine = +arg('graine', 7);
  const workers = Array.from({ length: nW }, () => new Worker(new URL(import.meta.url)));
  const jouer = (w, msg) => new Promise((ok) => { w.once('message', ok); w.postMessage(msg); });
  const oa = arg('opts-a') ? JSON.parse(arg('opts-a')) : null, ob = arg('opts-b') ? JSON.parse(arg('opts-b')) : null;
  const scores = []; let next = 0;
  await Promise.all(workers.map(async (w) => { while (next < paires) { const k = next++; scores.push((await jouer(w, { a, b, seed: graine * 100000 + k, niveau, oa, ob })).pts); } }));
  for (const w of workers) w.terminate();
  const n = scores.length * 2, total = scores.reduce((s, x) => s + x, 0), p = total / n;
  // erreur type à partir des paires (chaque paire compte pour 2 parties)
  const m = scores.reduce((s, x) => s + x / 2, 0) / scores.length, v = scores.reduce((s, x) => s + (x / 2 - m) ** 2, 0) / (scores.length - 1), se = Math.sqrt(v / scores.length);
  const elo = (q) => -400 * Math.log10(1 / Math.min(0.999, Math.max(0.001, q)) - 1);
  console.log(`${oa || ob ? `A ${JSON.stringify(oa || NIVEAUX[niveau])}, B ${JSON.stringify(ob || NIVEAUX[niveau])}` : `niveau ${niveau}`}, ${n} parties : B marque ${total} points (${(p * 100).toFixed(1)} %)`);
  console.log(`écart d'Elo de B : ${Math.round(elo(p))} (95 % : de ${Math.round(elo(p - 1.96 * se))} à ${Math.round(elo(p + 1.96 * se))})`);
}
