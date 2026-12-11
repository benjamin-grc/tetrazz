// Conversions entre notre moteur et le Tetris Bot Protocol (TBP), partagées par le banc d'essai
// (tools/tbp.mjs) et la page du labo (où Cold Clear 2 tourne en WebAssembly).
import { H, W, cellsOf } from '../public/js/moteur.js';
import { placements } from '../public/js/bot.js';

// ---------- conversions entre nos coordonnées et celles du TBP ----------
// TBP : y vers le haut, ligne 0 en bas ; la position d'une pièce est son centre de rotation SRS.
const TBP_CENTRE = { I: [[-1, 0], [0, 0], [1, 0], [2, 0]], O: [[0, 0], [1, 0], [0, 1], [1, 1]], T: [[-1, 0], [0, 0], [1, 0], [0, 1]],
  L: [[-1, 0], [0, 0], [1, 0], [1, 1]], J: [[-1, 0], [0, 0], [1, 0], [-1, 1]], S: [[-1, 0], [0, 0], [0, 1], [1, 1]], Z: [[-1, 1], [0, 1], [0, 0], [1, 0]] };
const TBP_TOURNE = { north: ([x, y]) => [x, y], east: ([x, y]) => [y, -x], south: ([x, y]) => [-x, -y], west: ([x, y]) => [-y, x] };
const TBP_SPIN = { none: 0, mini: 1, full: 2 };
const tbpCle = (cells) => cells.map(([x, y]) => y * W + x).sort((a, b) => a - b).join(',');
export const cellulesTBP = (loc) => TBP_CENTRE[loc.type].map((c) => TBP_TOURNE[loc.orientation](c)).map(([dx, dy]) => [loc.x + dx, H - 1 - (loc.y + dy)]);

// l'état d'un joueur, tel que le TBP le décrit (message « start »)
export function etatTBP(s) {
  const board = [];
  for (let y = H - 1; y >= 0; y--) {
    const row = [];
    for (let x = 0; x < W; x++) row.push(s.board[y] & (1 << x) ? 'G' : null);
    board.push(row);
  }
  return { type: 'start', hold: s.hold, queue: [s.cur.t, ...s.queue.peek(5)], combo: Math.max(0, s.combo + 1), back_to_back: s.b2b, board,
    randomizer: { type: 'seven_bag', bag_state: s.queue.reste(5) } };
}

// le coup proposé, retrouvé parmi les placements que nos règles permettent (null s'il n'y est pas)
export function placementDe(b, mv, avecChemin = false) {
  const loc = mv.location, k = tbpCle(cellulesTBP(loc)), want = TBP_SPIN[mv.spin] || 0;
  let found = null;
  for (const p of placements(b, loc.type, avecChemin)) {
    if (tbpCle(cellsOf(p.t, p.r, p.x, p.y)) !== k) continue;
    if (p.ts === want) return p;
    found = found || p;
  }
  return found;
}

