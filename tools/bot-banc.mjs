// Banc d'essai du bot, sans écran : node tools/bot-banc.mjs [solo|versus] [options]
//   solo   : le bot joue N pièces seul ; mesure attaque par pièce, lignes, T-spins, quadruples, survie
//   versus : deux réglages du bot s'affrontent avec les déchets ; mesure les victoires et l'écart d'Elo
import { H, TOP, finDePartie, hold, lock, newPlayer, receive, rng, toRows } from '../public/js/moteur.js';
import { POIDS, reflechir } from '../public/js/bot.js';

const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };

// un tour de bot : choisit le coup, passe par la réserve si besoin, pose la pièce
export function jouerTour(s, opts, rand) {
  const pending = s.garbage.reduce((a, g) => a + g[0], 0);
  const choix = reflechir({ board: s.board, cur: s.cur.t, hold: s.hold, queue: s.queue.peek(5), b2b: s.b2b, combo: s.combo, canHold: s.canHold, garbage: pending }, opts);
  if (!choix) { s.dead = true; return null; }
  if (choix.hold) hold(s);
  if (s.dead) return null;
  const p = choix.placement;
  return lock(s, { t: p.t, r: p.r, x: p.x, y: p.y, last: p.ts ? 'rot' : 'drop', kick: p.ts === 2 ? 4 : 0 }, rand);
}

export function solo(seed, n, opts) {
  const s = newPlayer(seed), rand = rng(seed + 1);
  let maxH = 0; const t0 = performance.now();
  for (let i = 0; i < n && !s.dead; i++) {
    jouerTour(s, opts, rand);
    let top = H; for (let y = 0; y < H; y++) if (s.board[y]) { top = y; break; }
    maxH = Math.max(maxH, H - top);
  }
  return { pieces: s.pieces, lines: s.lines, attack: s.attack, app: s.attack / s.pieces, dead: s.dead, maxH, ms: (performance.now() - t0) / s.pieces, ...s.stats, board: toRows(s.board).slice(TOP) };
}

// partie à deux : chacun pose une pièce à tour de rôle (même vitesse), les attaques deviennent des déchets
export function versus(seed, optsA, optsB, maxPieces = 1500) {
  const A = newPlayer(seed), B = newPlayer(seed), rand = rng(seed * 7 + 3);
  for (let i = 0; i < maxPieces; i++) {
    for (const [me, op, o] of [[A, B, optsA], [B, A, optsB]]) {
      finDePartie(me, rand);
      const r = jouerTour(me, o, rand);
      if (me.dead) return { winner: me === A ? 'B' : 'A', pieces: i, A, B };
      if (r && r.sent) receive(op, r.sent, (rand() * 10) | 0);
    }
  }
  return { winner: 'nul', pieces: maxPieces, A, B };
}

if (process.argv[1].endsWith('bot-banc.mjs')) {
  const mode = process.argv[2] || 'solo';
  const opts = { largeur: +arg('largeur', 16), profondeur: +arg('profondeur', 3), poids: POIDS };
  if (mode === 'solo') {
    const n = +arg('pieces', 300), games = +arg('parties', 3);
    for (let g = 0; g < games; g++) {
      const r = solo(1000 + g, n, opts);
      console.log(`partie ${g + 1} : ${r.pieces} pièces, ${r.lines} lignes, attaque ${r.attack} (${r.app.toFixed(2)} par pièce), T-spins ${r.tspins}, quadruples ${r.quads}, PC ${r.pcs}, B2B max ${r.b2bMax}, combo max ${r.comboMax}, hauteur max ${r.maxH}, ${r.dead ? 'MORT' : 'vivant'}, ${r.ms.toFixed(1)} ms/pièce`);
    }
  }
}
