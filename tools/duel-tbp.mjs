// Duels entre le bot Tetrazz et un bot externe branché par le TBP (Cold Clear 2, Cold Clear…), sans écran.
//   node tools/duel-tbp.mjs --bot <chemin du programme> [--ms 20] [--niveau Fort | --force 0.8] [--parties 10] [--graine 1] [--poids fichier.json]
// --ms : temps de réflexion du bot externe par pièce ; --niveau : Rapide, Normal, Fort ou Maximum pour le nôtre.
// Même suite de pièces pour les deux, même arbitre (notre moteur), et la même fin de partie que le labo.
import { readFileSync } from 'node:fs';
import { finDePartie, newPlayer, receive, rng } from '../public/js/moteur.js';
import { NIVEAUX, POIDS, reglageForce } from '../public/js/bot.js';
import { jouerTour } from './bot-banc.mjs';
import { BotTBP, tourTBP } from './tbp.mjs';

const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };

export async function duel(bot, seed, { ms, opts, externeCommence, maxPieces = 1500, poids = POIDS }) {
  const T = newPlayer(seed), X = newPlayer(seed), rand = rng(seed * 7 + 3);
  bot.synced = false;
  let tempsT = 0;
  const secours = (s) => jouerTour(s, NIVEAUX.Rapide, rand);
  const ordre = externeCommence ? ['X', 'T'] : ['T', 'X'];
  for (let i = 0; i < maxPieces; i++) {
    for (const qui of ordre) {
      const me = qui === 'T' ? T : X, op = qui === 'T' ? X : T;
      finDePartie(me, rand);
      let r;
      if (qui === 'T') { const t0 = performance.now(); r = jouerTour(me, { ...opts, poids }, rand); tempsT += performance.now() - t0; }
      else r = await tourTBP(bot, me, rand, ms, secours);
      if (me.dead) return { gagnant: qui === 'T' ? 'externe' : 'tetrazz', pieces: me.pieces, T, X, tempsT };
      if (r && r.sent) receive(op, r.sent, (rand() * 10) | 0);
    }
  }
  return { gagnant: 'nul', pieces: maxPieces, T, X, tempsT };
}

export const ecartElo = (gains, pertes, nuls) => {
  const n = gains + pertes + nuls, p = Math.min(1 - 0.5 / n, Math.max(0.5 / n, (gains + nuls / 2) / n));
  return -400 * Math.log10(1 / p - 1);
};

if (process.argv[1].endsWith('duel-tbp.mjs')) {
  const chemin = arg('bot'), ms = +arg('ms', 20), niveau = arg('niveau', 'Fort'), parties = +arg('parties', 10), graine = +arg('graine', 1);
  if (!chemin) { console.error('il manque --bot <chemin du programme>'); process.exit(1); }
  const fp = arg('poids'), poids = fp ? { ...POIDS, ...(JSON.parse(readFileSync(fp, 'utf8')).poids || JSON.parse(readFileSync(fp, 'utf8'))) } : POIDS;
  const bot = new BotTBP(chemin);
  const info = await bot.init();
  console.log(`${info.name} (${info.version}) à ${ms} ms par pièce contre le bot Tetrazz niveau ${niveau}${fp ? ` (poids de ${fp})` : ''}, ${parties} parties`);
  let g = 0, p = 0, nul = 0, piecesT = 0, piecesX = 0, attT = 0, attX = 0, temps = 0;
  for (let k = 0; k < parties; k++) {
    const opts = arg('force') ? reglageForce(+arg('force')) : arg('profondeur') ? { profondeur: +arg('profondeur'), largeur: +arg('largeur', 16) } : NIVEAUX[niveau];
    const r = await duel(bot, graine * 1000 + k, { ms, opts, externeCommence: k % 2 === 1, poids });
    if (r.gagnant === 'tetrazz') g++; else if (r.gagnant === 'externe') p++; else nul++;
    piecesT += r.T.pieces; piecesX += r.X.pieces; attT += r.T.attack; attX += r.X.attack; temps += r.tempsT;
    console.log(`partie ${k + 1} : ${r.gagnant === 'tetrazz' ? 'Tetrazz gagne' : r.gagnant === 'externe' ? info.name + ' gagne' : 'nul'} en ${r.pieces} pièces ; attaque par pièce Tetrazz ${(r.T.attack / r.T.pieces).toFixed(2)}, ${info.name} ${(r.X.attack / r.X.pieces).toFixed(2)}`);
  }
  console.log(`\nTetrazz ${g} – ${p} ${info.name}${nul ? ` (${nul} nuls)` : ''}`);
  console.log(`attaque par pièce : Tetrazz ${(attT / piecesT).toFixed(2)}, ${info.name} ${(attX / piecesX).toFixed(2)}`);
  console.log(`temps par pièce : Tetrazz ${(temps / piecesT).toFixed(1)} ms, ${info.name} ${ms} ms ; coups refusés par nos règles : ${bot.refus || 0}`);
  console.log(`écart d'Elo estimé (Tetrazz moins ${info.name}) : ${Math.round(ecartElo(g, p, nul))}`);
  bot.quit();
}
