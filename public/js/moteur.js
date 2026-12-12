// Tetrazz : les règles du jeu, sans affichage ni son, pour le bot et le futur mode versus.
// Module ES, utilisable dans le navigateur (import) comme dans Node (banc d'essai, tests).
// Ce sont les règles de public/js/jeu.js : rotation SRS et 180°, sac de 7, réserve, T-spins,
// barème d'attaque, combos, back-to-back, perfect clear. S'y ajoutent les lignes de déchets du versus.
// Le plateau fait 10 × 40 ; les 20 lignes du haut sont cachées. Une ligne est un entier de 10 bits
// (bit x à 1 = case pleine), ce qui rend les calculs du bot rapides.

export const W = 10, H = 40, VIS = 20, TOP = H - VIS, TYPES = 'IJLOSTZ', FULL = (1 << W) - 1;

// cases de chaque pièce dans ses 4 orientations, comme dans jeu.js
const SH = { I: [[0, 1], [1, 1], [2, 1], [3, 1]], J: [[0, 0], [0, 1], [1, 1], [2, 1]], L: [[2, 0], [0, 1], [1, 1], [2, 1]],
  O: [[1, 0], [2, 0], [1, 1], [2, 1]], S: [[1, 0], [2, 0], [0, 1], [1, 1]], T: [[1, 0], [0, 1], [1, 1], [2, 1]], Z: [[0, 0], [1, 0], [1, 1], [2, 1]] };
export const ROT = {};
for (const t of TYPES) {
  const n = t === 'I' ? 4 : 3; let c = SH[t]; ROT[t] = [c];
  for (let r = 1; r < 4; r++) { if (t !== 'O') c = c.map(([x, y]) => [n - 1 - y, x]); ROT[t].push(c); }
}
// tables de décalage SRS (x, y vers le haut), et celles de la rotation à 180°
const K3 = { '01': [[0, 0], [-1, 0], [-1, 1], [0, -2], [-1, -2]], '10': [[0, 0], [1, 0], [1, -1], [0, 2], [1, 2]], '12': [[0, 0], [1, 0], [1, -1], [0, 2], [1, 2]], '21': [[0, 0], [-1, 0], [-1, 1], [0, -2], [-1, -2]], '23': [[0, 0], [1, 0], [1, 1], [0, -2], [1, -2]], '32': [[0, 0], [-1, 0], [-1, -1], [0, 2], [-1, 2]], '30': [[0, 0], [-1, 0], [-1, -1], [0, 2], [-1, 2]], '03': [[0, 0], [1, 0], [1, 1], [0, -2], [1, -2]] };
const KI = { '01': [[0, 0], [-2, 0], [1, 0], [-2, -1], [1, 2]], '10': [[0, 0], [2, 0], [-1, 0], [2, 1], [-1, -2]], '12': [[0, 0], [-1, 0], [2, 0], [-1, 2], [2, -1]], '21': [[0, 0], [1, 0], [-2, 0], [1, -2], [-2, 1]], '23': [[0, 0], [2, 0], [-1, 0], [2, 1], [-1, -2]], '32': [[0, 0], [-2, 0], [1, 0], [-2, -1], [1, 2]], '30': [[0, 0], [1, 0], [-2, 0], [1, -2], [-2, 1]], '03': [[0, 0], [-1, 0], [2, 0], [-1, 2], [2, -1]] };
const K180 = { '02': [[0, 0], [0, 1], [1, 1], [-1, 1], [1, 0], [-1, 0]], '20': [[0, 0], [0, -1], [-1, -1], [1, -1], [-1, 0], [1, 0]], '13': [[0, 0], [1, 0], [1, 2], [1, 1], [0, 2], [0, 1]], '31': [[0, 0], [-1, 0], [-1, 2], [-1, 1], [0, 2], [0, 1]] };
export const kicks = (t, from, d) => (d === 2 ? K180 : t === 'I' ? KI : K3)['' + from + ((from + d + 4) % 4)];

// pour chaque pièce et orientation : le masque de chaque ligne de la pièce, décalé de x,
// et les bornes de x permises (pour que la pièce reste dans le plateau)
export const SHAPE = {};
for (const t of TYPES) {
  SHAPE[t] = ROT[t].map((cells) => {
    const minX = Math.min(...cells.map((c) => c[0])), maxX = Math.max(...cells.map((c) => c[0]));
    const rows = {};
    for (const [x, y] of cells) rows[y] = (rows[y] || 0) | (1 << x);
    const ys = Object.keys(rows).map(Number).sort((a, b) => a - b);
    return { cells, minX: -minX, maxX: W - 1 - maxX, rows: ys.map((y) => [y, rows[y]]) };
  });
}

// ---------- plateau ----------
export const emptyBoard = () => new Int32Array(H);
export function fits(b, t, r, x, y) {
  const s = SHAPE[t][r];
  if (x < s.minX || x > s.maxX) return false;
  for (const [dy, m] of s.rows) { const Y = y + dy; if (Y < 0 || Y >= H || b[Y] & (x >= 0 ? m << x : m >> -x)) return false; }
  return true;
}
export const cellsOf = (t, r, x, y) => ROT[t][r].map(([a, c]) => [x + a, y + c]);

// ---------- hasard reproductible : sac de 7 tiré avec une graine ----------
export function rng(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
export function bagQueue(seed) {
  const rand = rng(seed), q = [];
  let drawn = 0;
  const refill = () => { const b = [...TYPES]; for (let i = b.length - 1; i > 0; i--) { const j = (rand() * (i + 1)) | 0; [b[i], b[j]] = [b[j], b[i]]; } q.push(...b); };
  return {
    peek(n) { while (q.length < n) refill(); return q.slice(0, n); },
    next() { if (!q.length) refill(); drawn++; return q.shift(); },
    // pièces encore à venir dans le sac en cours une fois les n prochaines sorties (les 7 si ce sac est fini)
    reste(n) { this.peek(n + 7); const k = (drawn + n) % 7; return k ? q.slice(n, n + 7 - k) : [...TYPES]; },
  };
}

// ---------- pièce en jeu ----------
// position d'apparition, comme dans jeu.js : une ligne plus bas si la place est libre
export function spawn(b, t) {
  const x = 3, y = TOP - 2;
  if (!fits(b, t, 0, x, y)) return null;
  return { t, r: 0, x, y: fits(b, t, 0, x, y + 1) ? y + 1 : y, last: '', kick: -1 };
}
export function move(b, p, dx) { return fits(b, p.t, p.r, p.x + dx, p.y) ? { ...p, x: p.x + dx, last: 'move' } : null; }
export function down(b, p) { return fits(b, p.t, p.r, p.x, p.y + 1) ? { ...p, y: p.y + 1, last: 'drop' } : null; }
export function rotate(b, p, d) {
  if (p.t === 'O') return null;
  const to = (p.r + d + 4) % 4, ks = kicks(p.t, p.r, d);
  for (let i = 0; i < ks.length; i++) {
    const [kx, ky] = ks[i];
    if (fits(b, p.t, to, p.x + kx, p.y - ky)) return { ...p, r: to, x: p.x + kx, y: p.y - ky, last: 'rot', kick: d === 2 ? -1 : i };
  }
  return null;
}
export function dropY(b, p) { let y = p.y; while (fits(b, p.t, p.r, p.x, y + 1)) y++; return y; }

// T-spin : 0 aucun, 1 mini, 2 complet, comme dans jeu.js (3 coins, ou décalage n° 4)
export function tspin(b, p) {
  if (p.t !== 'T' || p.last !== 'rot') return 0;
  const f = (x, y) => x < 0 || x >= W || y >= H || !!(b[y] & (1 << x));
  const C = [[0, 0], [2, 0], [2, 2], [0, 2]].map(([a, c]) => f(p.x + a, p.y + c));
  if (C.filter(Boolean).length < 3) return 0;
  const fr = [[0, 1], [1, 2], [2, 3], [3, 0]][p.r];
  return (C[fr[0]] && C[fr[1]]) || p.kick === 4 ? 2 : 1;
}

// ---------- barème d'attaque ----------
export function attackOf(n, ts, b2b, combo, pc) {
  if (!n) return 0;
  let atk = ts === 2 ? [0, 2, 4, 6][n] : ts === 1 ? [0, 0, 1, 1][n] : [0, 0, 1, 2, 4][n];
  if (b2b) atk++;
  atk = atk > 0 ? Math.floor(atk * (1 + 0.25 * combo)) : Math.floor(Math.log1p(1.25 * combo));
  if (pc) atk += 10;
  return atk;
}

// ---------- état d'un joueur ----------
// garbage : lignes de déchets en attente, en paquets [nombre, colonne du trou]
// colors : pour l'affichage, la pièce de chaque case (1 à 7 dans l'ordre de TYPES, 8 pour les déchets)
export const GARBAGE = 8;
export function newPlayer(seed) {
  const q = bagQueue(seed);
  const s = { board: emptyBoard(), colors: Array.from({ length: H }, () => new Uint8Array(W)), queue: q, hold: null, canHold: true, cur: null, combo: -1, b2b: false, b2bN: 0,
    pieces: 0, lines: 0, attack: 0, sent: 0, garbage: [], dead: false, mult: 1, carry: 0, stats: { tspins: 0, quads: 0, pcs: 0, b2bMax: 0, comboMax: 0 } };
  s.cur = spawn(s.board, q.next());
  return s;
}
export const preview = (s, n = 5) => s.queue.peek(n);

// réserve : échange la pièce en jeu avec celle de côté (une fois par pièce)
export function hold(s) {
  if (!s.canHold || !s.cur) return false;
  const t = s.cur.t; s.canHold = false;
  const n = s.hold || s.queue.next(); s.hold = t;
  s.cur = spawn(s.board, n); if (!s.cur) s.dead = true;
  return true;
}

// pose la pièce p (déjà au plus bas) : efface les lignes, compte l'attaque, annule les déchets
// en attente, fait monter le reste si aucune ligne n'est effacée, puis sort la pièce suivante.
// rand : tirage des trous des déchets. Renvoie le résumé du coup.
export function lock(s, p, rand = Math.random) {
  const b = s.board, ts = tspin(b, p);
  for (const [y, m] of SHAPE[p.t][p.r].rows) b[p.y + y] |= p.x >= 0 ? m << p.x : m >> -p.x;
  if (s.colors) for (const [x, y] of cellsOf(p.t, p.r, p.x, p.y)) s.colors[y][x] = TYPES.indexOf(p.t) + 1;
  s.pieces++; s.canHold = true; s.cur = null;
  if (SHAPE[p.t][p.r].rows.every(([y]) => p.y + y < TOP)) { s.dead = true; return { lines: 0, ts, attack: 0, dead: true }; }
  let n = 0;
  const c = s.colors;
  for (let y = H - 1; y >= 0; y--) {
    if (b[y] === FULL) { n++; continue; }
    if (n) { b[y + n] = b[y]; if (c) c[y + n].set(c[y]); }
  }
  for (let y = 0; y < n; y++) { b[y] = 0; if (c) c[y].fill(0); }
  const pc = n > 0 && b.every((r) => !r);
  let b2b = false;
  if (n) {
    const hard = n === 4 || ts > 0;
    if (hard) { if (s.b2b) { b2b = true; s.b2bN++; } else s.b2bN = 0; s.b2b = true; } else { s.b2b = false; s.b2bN = 0; }
    s.combo++;
  } else s.combo = -1;
  const atk = attackOf(n, ts, b2b, Math.max(0, s.combo), pc);
  s.lines += n; s.attack += atk;
  if (ts && n) s.stats.tspins++;
  if (n === 4) s.stats.quads++;
  if (pc) s.stats.pcs++;
  s.stats.b2bMax = Math.max(s.stats.b2bMax, s.b2bN);
  s.stats.comboMax = Math.max(s.stats.comboMax, s.combo);
  // multiplicateur d'attaque (il monte en fin de partie pour qu'un duel finisse toujours) ;
  // les fractions s'accumulent d'un coup à l'autre
  let out = atk;
  if (atk && s.mult !== 1) { const raw = atk * s.mult + s.carry; out = Math.floor(raw); s.carry = raw - out; }
  // l'attaque annule d'abord les déchets en attente
  while (out > 0 && s.garbage.length) { const g = s.garbage[0], c = Math.min(out, g[0]); g[0] -= c; out -= c; if (!g[0]) s.garbage.shift(); }
  s.sent += out;
  // sans ligne effacée, les déchets en attente montent (8 lignes au plus par pièce)
  if (!n && s.garbage.length) riseGarbage(s, 8);
  if (!s.dead) { s.cur = spawn(b, s.queue.next()); if (!s.cur) s.dead = true; }
  return { lines: n, ts, b2b, pc, attack: atk, sent: out, combo: s.combo };
}

// fin de partie d'un duel : à partir de la pièce « debut », l'attaque est multipliée (+« pas » par pièce)
// et une ligne de déchets arrive toutes les « pluie » pièces. Sans cela, deux bots de même force
// annulent leurs attaques et la partie ne finit jamais. Compté en pièces (et non en secondes)
// pour que le banc d'essai soit reproductible. À appeler avant chaque pièce.
export const FIN = { debut: 100, pas: 0.02, pluie: 3 };
export function finDePartie(s, rand = Math.random, regle = FIN) {
  s.mult = 1 + Math.max(0, s.pieces - regle.debut) * regle.pas;
  if (s.pieces >= regle.debut && (s.pieces - regle.debut) % regle.pluie === 0) receive(s, 1, (rand() * W) | 0);
}

// déchets reçus : un paquet de n lignes avec le même trou (s.recu compte tout ce qui a été reçu)
export function receive(s, n, hole) { if (n > 0) { s.garbage.push([n, hole]); s.recu = (s.recu || 0) + n; } }
export function riseGarbage(s, cap) {
  const b = s.board;
  let left = cap;
  while (left > 0 && s.garbage.length) {
    const g = s.garbage[0], k = Math.min(left, g[0]);
    if (b.slice(0, k).some((r) => r)) s.dead = true; // le haut du plateau déborde
    b.copyWithin(0, k);
    for (let y = H - k; y < H; y++) b[y] = FULL & ~(1 << g[1]);
    if (s.colors) { const c = s.colors; for (let y = 0; y < H - k; y++) c[y].set(c[y + k]); for (let y = H - k; y < H; y++) { c[y].fill(GARBAGE); c[y][g[1]] = 0; } }
    g[0] -= k; left -= k; if (!g[0]) s.garbage.shift();
  }
}

// ---------- pour l'affichage et les tests ----------
export function toRows(b) { const out = []; for (let y = 0; y < H; y++) { let s = ''; for (let x = 0; x < W; x++) s += b[y] & (1 << x) ? '#' : '.'; out.push(s); } return out; }
export function fromRows(rows) { const b = emptyBoard(), off = H - rows.length; rows.forEach((s, i) => { let m = 0; [...s].forEach((c, x) => { if (c !== '.' && c !== ' ') m |= 1 << x; }); b[off + i] = m; }); return b; }
