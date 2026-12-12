// Échelle d'Elo du paramètre de force : tournoi entre les forces 0 ; 0,1 ; … ; 1 (chaque force contre ses
// deux voisines de chaque côté), puis Elo par maximum de vraisemblance (modèle de Bradley-Terry).
//   node tools/echelle.mjs [--paires 15] [--workers 2] [--ancre 2127] [--sortie echelle.json]
// --ancre : l'Elo donné à la force 1 (par défaut 0 ; voir README : Cold Clear 2 à 20 ms = 2000).
import { writeFileSync } from 'node:fs';
import { Worker, isMainThread, parentPort } from 'node:worker_threads';
import { rng } from '../public/js/moteur.js';
import { POIDS, reglageForce } from '../public/js/bot.js';
import { versus } from './bot-banc.mjs';

if (!isMainThread) {
  parentPort.on('message', ({ fa, fb, seed }) => {
    const A = (h) => ({ ...reglageForce(fa), poids: POIDS, hasard: rng(h) }), B = (h) => ({ ...reglageForce(fb), poids: POIDS, hasard: rng(h + 1) });
    const r1 = versus(seed, A(seed * 3), B(seed * 3), 1500), r2 = versus(seed, B(seed * 5), A(seed * 5), 1500);
    // points de A sur la paire
    const pts = (r1.winner === 'A' ? 1 : r1.winner === 'nul' ? 0.5 : 0) + (r2.winner === 'B' ? 1 : r2.winner === 'nul' ? 0.5 : 0);
    parentPort.postMessage({ pts });
  });
} else if (process.argv[1].endsWith('echelle.mjs')) {
  const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
  const paires = +arg('paires', 15), nW = +arg('workers', 2), ancre = +arg('ancre', 0), sortie = arg('sortie', '');
  const F = Array.from({ length: 11 }, (_, i) => i / 10);
  const taches = [];
  for (let i = 0; i < F.length; i++) for (const d of [1, 2]) if (i + d < F.length) for (let k = 0; k < (d === 1 ? paires : Math.ceil(paires * 2 / 3)); k++) taches.push({ i, j: i + d, seed: 9000 + taches.length });
  const W = F.map(() => F.map(() => 0)), N = F.map(() => F.map(() => 0));
  const workers = Array.from({ length: nW }, () => new Worker(new URL(import.meta.url)));
  const jouer = (w, msg) => new Promise((ok) => { w.once('message', ok); w.postMessage(msg); });
  let next = 0, faites = 0; const t0 = performance.now();
  await Promise.all(workers.map(async (w) => {
    while (next < taches.length) {
      const t = taches[next++], { pts } = await jouer(w, { fa: F[t.i], fb: F[t.j], seed: t.seed });
      W[t.i][t.j] += pts; W[t.j][t.i] += 2 - pts; N[t.i][t.j] += 2; N[t.j][t.i] += 2;
      if (++faites % 20 === 0) console.log(`${faites} / ${taches.length} paires, ${((performance.now() - t0) / 60000).toFixed(1)} min`);
    }
  }));
  for (const w of workers) w.terminate();
  // Bradley-Terry : r_i = victoires_i / Σ_j n_ij / (r_i + r_j), itéré jusqu'à stabilité
  let r = F.map(() => 1);
  for (let it = 0; it < 2000; it++) {
    const nr = r.map((ri, i) => {
      let w = 0, den = 0;
      for (let j = 0; j < F.length; j++) if (N[i][j]) { w += W[i][j]; den += N[i][j] / (ri + r[j]); }
      return Math.max(1e-6, (w + 0.5) / (den + 1 / (ri + 1))); // un demi-point fictif contre un joueur moyen évite les infinis
    });
    const g = Math.exp(nr.reduce((s, x) => s + Math.log(x), 0) / nr.length);
    r = nr.map((x) => x / g);
  }
  const elo = r.map((x) => 400 * Math.log10(x)), decal = ancre - elo[elo.length - 1];
  const table = F.map((f, i) => [f, Math.round(elo[i] + decal)]);
  console.log('\nforce → Elo');
  for (const [f, e] of table) console.log(`  ${f.toFixed(1)}  ${e}`);
  console.log('\nscores entre voisines (points de la plus faible) :');
  for (let i = 0; i + 1 < F.length; i++) console.log(`  ${F[i].toFixed(1)} contre ${F[i + 1].toFixed(1)} : ${W[i][i + 1]} sur ${N[i][i + 1]}`);
  if (sortie) writeFileSync(sortie, JSON.stringify({ table, W, N, F }, null, 1));
}
