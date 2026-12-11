// Réglage des poids du bot par SPSA (perturbations simultanées), en le faisant jouer contre lui-même.
// À chaque tour : on tire un sens au hasard pour chaque poids, on crée deux bots (poids + δ et poids − δ),
// ils jouent des duels sur les mêmes pièces (chacun commence une fois), et on déplace tous les poids
// vers le bot qui a fait mieux. Le score d'une partie mêle la victoire et l'écart d'attaque par pièce,
// moins bruité que la victoire seule. Bruité partie par partie, mais ça converge sur des milliers de parties.
// Les poids des colonnes du puits et du perfect clear restent fixes (peu d'effet, beaucoup de bruit).
//   node tools/reglage.mjs --etat reglage.json [--tours 1000] [--niveau Normal] [--workers 2]
// L'état (poids, tour) est sauvegardé régulièrement dans --etat ; relancer la commande reprend où on en était.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { cpus } from 'node:os';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { POIDS } from '../public/js/bot.js';
import { versus } from './bot-banc.mjs';

const NIVEAUX = { Rapide: { profondeur: 1, largeur: 4 }, Normal: { profondeur: 2, largeur: 10 }, Fort: { profondeur: 3, largeur: 16 } };

// ---------- les poids à plat, et retour ----------
export const CLES = Object.keys(POIDS);
export function aplatir(P) { return CLES.flatMap((k) => (Array.isArray(P[k]) ? P[k] : [P[k]])); }
export function regonfler(v) {
  const P = {}; let i = 0;
  for (const k of CLES) { if (Array.isArray(POIDS[k])) { P[k] = v.slice(i, i + POIDS[k].length); i += POIDS[k].length; } else P[k] = v[i++]; }
  return P;
}
export function noms() { return CLES.flatMap((k) => (Array.isArray(POIDS[k]) ? POIDS[k].map((_, j) => `${k}[${j}]`) : [k])); }

// ---------- un worker : joue une paire de duels (chacun commence une fois) ----------
if (!isMainThread) {
  parentPort.on('message', ({ plus, moins, seed, niveau }) => {
    const o = NIVEAUX[niveau], A = { ...o, poids: plus }, B = { ...o, poids: moins };
    let score = 0, pieces = 0;
    for (const [x, y, sgn] of [[A, B, 1], [B, A, -1]]) {
      const r = versus(seed, x, y, 1500);
      pieces += r.pieces;
      const win = r.winner === 'A' ? 1 : r.winner === 'B' ? -1 : 0;
      const app = r.A.attack / Math.max(1, r.A.pieces) - r.B.attack / Math.max(1, r.B.pieces);
      score += sgn * (0.5 * win + 0.5 * Math.max(-1, Math.min(1, app / 0.3)));
    }
    parentPort.postMessage({ score, pieces }); // score > 0 : « plus » a gagné plus souvent
  });
}

// ---------- le réglage ----------
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
if (isMainThread && process.argv[1].endsWith('reglage.mjs')) {
  const fichier = arg('etat', 'reglage.json'), tours = +arg('tours', 1000), niveau = arg('niveau', 'Normal');
  const nW = +arg('workers', Math.max(1, Math.min(2, cpus().length)));
  const depart = aplatir(POIDS), echelle = depart.map((x) => Math.max(Math.abs(x), 20));
  const fixe = noms().map((nm) => nm.startsWith('colonnePuits') || nm === 'perfectClear');
  // u : écart aux poids de départ, en unités d'échelle (0 = poids de départ)
  let etat = { tour: 0, u: depart.map(() => 0), historique: [] };
  if (existsSync(fichier)) etat = JSON.parse(readFileSync(fichier, 'utf8'));
  const c0 = +arg('c', 0.2), a0 = +arg('a', 0.004), A = 100, borne = 1.5;
  const poids = (u) => regonfler(depart.map((x, i) => x + echelle[i] * u[i]));
  const workers = Array.from({ length: nW }, () => new Worker(new URL(import.meta.url), { workerData: {} }));
  const jouer = (w, msg) => new Promise((ok) => { w.once('message', ok); w.postMessage(msg); });
  const t0 = performance.now(); let parties = 0, sommeScore = 0, sommePieces = 0;
  const sauver = () => writeFileSync(fichier, JSON.stringify({ ...etat, poids: poids(etat.u) }, null, 1));
  for (let n = 0; n < tours; n++) {
    const k = ++etat.tour, ck = c0 / Math.pow(k, 0.101), ak = a0 * Math.pow(1 + A, 0.602) / Math.pow(k + A, 0.602);
    const delta = etat.u.map((_, i) => (fixe[i] ? 0 : Math.random() < 0.5 ? -1 : 1));
    const plus = poids(etat.u.map((x, i) => x + ck * delta[i])), moins = poids(etat.u.map((x, i) => x - ck * delta[i]));
    const res = await Promise.all(workers.map((w, j) => jouer(w, { plus, moins, seed: k * 101 + j * 7 + 13, niveau })));
    const score = res.reduce((s, r) => s + r.score, 0) / (2 * nW); // entre −1 et 1
    parties += 2 * nW; sommeScore += Math.abs(score); sommePieces += res.reduce((s, r) => s + r.pieces, 0);
    etat.u = etat.u.map((x, i) => Math.max(-borne, Math.min(borne, x + (ak * score) / (2 * ck) * delta[i])));
    if (k % 25 === 0 || n === tours - 1) {
      const libres = fixe.filter((f) => !f).length, dist = Math.sqrt(etat.u.reduce((s, x) => s + x * x, 0) / libres);
      etat.historique.push({ tour: k, dist: +dist.toFixed(4) });
      sauver();
      const min = (performance.now() - t0) / 60000;
      console.log(`tour ${k} : ${parties} parties en ${min.toFixed(1)} min, écart moyen aux poids de départ ${(dist * 100).toFixed(1)} %, ${Math.round(sommePieces / parties)} pièces par partie`);
    }
  }
  sauver();
  for (const w of workers) w.terminate();
  // les poids qui ont le plus bougé
  const N = noms(), fin = aplatir(poids(etat.u));
  const bouge = N.map((nm, i) => [nm, depart[i], Math.round(fin[i]), etat.u[i]]).sort((x, y) => Math.abs(y[3]) - Math.abs(x[3]));
  console.log('\nplus grands changements :');
  for (const [nm, d, f, u] of bouge.slice(0, 15)) console.log(`  ${nm.padEnd(16)} ${String(d).padStart(5)} → ${String(f).padStart(5)} (${u > 0 ? '+' : ''}${(u * 100).toFixed(0)} % d'échelle)`);
}
