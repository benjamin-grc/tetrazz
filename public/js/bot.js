// Tetrazz : le bot. Module ES, sans affichage, qui s'appuie sur les règles de moteur.js.
// À chaque pièce, il :
// 1. cherche tous les placements atteignables (glissements sous un surplomb et T-spins compris),
//    par une recherche en largeur sur les déplacements, rotations et chutes douces ;
// 2. note chaque plateau obtenu (hauteur, trous, relief, puits, emplacements de T-spin…) et chaque
//    coup (lignes, T-spins, back-to-back, combo, perfect clear) avec des poids réglables (POIDS) ;
// 3. regarde plusieurs pièces à l'avance (la file visible et la réserve) en gardant à chaque étape
//    les meilleures pistes (recherche en faisceau), et joue le premier coup de la meilleure.
import { FULL, H, SHAPE, TOP, W, attackOf, fits, kicks } from './moteur.js';

// ---------- poids réglables ----------
// positifs : recherché ; négatifs : à éviter. Valeurs de départ : celles de l'évaluation par défaut
// de Cold Clear (MinusKelvin, https://github.com/MinusKelvin/cold-clear, bot/src/evaluation/standard.rs),
// reprises telles quelles, sauf « danger », ajouté pour Tetrazz. Pas encore réglées pour notre bot.
export const POIDS = {
  // plateau
  hauteur: -39,            // hauteur de la plus haute colonne
  moitieHaute: -150,       // par ligne de pile au-dessus de la 10e
  quartHaut: -511,         // par ligne de pile au-dessus de la 15e
  relief: -24,             // somme des écarts de hauteur entre colonnes voisines (hors puits)
  reliefCarre: -7,         // somme des carrés de ces écarts
  transitions: -5,         // passages plein/vide le long des lignes
  cavites: -173,           // cases vides fermées, inaccessibles sans effacer
  cavitesCarre: -3,
  surplombs: -34,          // cases vides sous un surplomb, atteignables par le côté
  surplombsCarre: -1,
  couvertes: -17,          // cases pleines au-dessus d'un trou (6 au plus par colonne)
  couvertesCarre: -1,
  puits: 57,               // profondeur du puits (lignes pleines sauf une colonne)
  puitsMax: 17,            // profondeur au-delà de laquelle le puits ne rapporte plus
  colonnePuits: [20, 23, 20, 50, 59, 21, 59, 10, -10, 24],
  tslot: [8, 148, 192, 407], // emplacement de T-spin prêt, selon les lignes qu'il effacerait
  danger: -40,             // par ligne de déchets en attente
  // coups
  b2b: 104,                // effacement qui prolonge le back-to-back
  ligne1: -143, ligne2: -100, ligne3: -58, ligne4: 390,
  tspin1: 121, tspin2: 410, tspin3: 602,
  mini1: -158, mini2: -93,
  perfectClear: 999,
  comboAttaque: 150,       // par ligne envoyée grâce au combo
  tGaspille: -152,         // T posé sans T-spin
};

// ---------- recherche des placements ----------
const NX = W + 4;                       // x de -3 à W
const NSTATE = 4 * NX * H * 3;          // orientation, x, y, dernière action (0, rotation, rotation décalage n° 4)
const seen = new Int32Array(NSTATE);    // numéro de la recherche qui a vu cet état
const parent = new Int32Array(NSTATE);
const how = new Int8Array(NSTATE);      // action qui y mène
const queueBuf = new Int32Array(NSTATE);
let stamp = 0;
const key = (r, x, y, s) => (((r * NX) + (x + 3)) * H + y) * 3 + s;
export const ACTIONS = ['gauche', 'droite', 'horaire', 'antihoraire', '180', 'bas'];

// placements atteignables par la pièce t depuis son apparition ; pour chacun : orientation, x, y,
// type de T-spin, et la suite d'actions pour y arriver (avant la chute instantanée)
export function placements(b, t, wantPath = false) {
  const x0 = 3, y00 = TOP - 2;
  if (!fits(b, t, 0, x0, y00)) return [];
  const y0 = fits(b, t, 0, x0, y00 + 1) ? y00 + 1 : y00;
  stamp++;
  const isT = t === 'T';
  let head = 0, tail = 0;
  const k0 = key(0, x0, y0, 0);
  seen[k0] = stamp; parent[k0] = -1; how[k0] = -1; queueBuf[tail++] = k0;
  const out = new Map();
  const push = (k, from, a) => { if (seen[k] !== stamp) { seen[k] = stamp; parent[k] = from; how[k] = a; queueBuf[tail++] = k; } };
  while (head < tail) {
    const k = queueBuf[head++];
    const s = k % 3, rest = (k - s) / 3, y = rest % H, rx = (rest - y) / H, xi = rx % NX, r = (rx - xi) / NX, x = xi - 3;
    // l'ordre des voisins fixe le chemin gardé entre deux chemins aussi courts : rotations, puis
    // déplacements, puis descente. Le chemin ressemble ainsi à celui d'un joueur (tourner, glisser,
    // puis lâcher), et une descente n'apparaît au milieu que pour glisser sous un surplomb.
    if (t !== 'O') {
      for (let a = 2; a <= 4; a++) {
        const d = a === 2 ? 1 : a === 3 ? -1 : 2, to = (r + d + 4) % 4, ks = kicks(t, r, d);
        for (let i = 0; i < ks.length; i++) {
          const nx = x + ks[i][0], ny = y - ks[i][1];
          if (fits(b, t, to, nx, ny)) { push(key(to, nx, ny, isT ? (d !== 2 && i === 4 ? 2 : 1) : 0), k, a); break; }
        }
      }
    }
    if (fits(b, t, r, x - 1, y)) push(key(r, x - 1, y, 0), k, 0);
    if (fits(b, t, r, x + 1, y)) push(key(r, x + 1, y, 0), k, 1);
    // au repos : c'est un placement
    if (!fits(b, t, r, x, y + 1)) {
      const ts = isT ? tspinAt(b, r, x, y, s) : 0;
      const sig = sigOf(t, r, x, y) * 3 + ts;
      if (!out.has(sig)) out.set(sig, { t, r, x, y, ts, k });
    } else push(key(r, x, y + 1, 0), k, 5);
  }
  const res = [...out.values()];
  if (wantPath) for (const p of res) p.path = pathTo(p.k);
  return res;
}
function pathTo(k) {
  const acts = [];
  while (parent[k] !== -1) { acts.push(ACTIONS[how[k]]); k = parent[k]; }
  acts.reverse();
  // la chute douce jusqu'en bas se fait d'un seul geste
  while (acts.length && acts[acts.length - 1] === 'bas') acts.pop();
  return acts;
}
// T-spin au repos en (r, x, y) : s = 0 sans rotation finale, 1 rotation, 2 rotation avec le décalage n° 4
function tspinAt(b, r, x, y, s) {
  if (!s) return 0;
  const f = (X, Y) => X < 0 || X >= W || Y >= H || !!(b[Y] & (1 << X));
  const C = [f(x, y), f(x + 2, y), f(x + 2, y + 2), f(x, y + 2)];
  if (C[0] + C[1] + C[2] + C[3] < 3) return 0;
  const fr = [[0, 1], [1, 2], [2, 3], [3, 0]][r];
  return (C[fr[0]] && C[fr[1]]) || s === 2 ? 2 : 1;
}
// signature des cases occupées, pour ne garder qu'un placement par forme posée
function sigOf(t, r, x, y) {
  const rows = SHAPE[t][r].rows;
  let h = y + rows[0][0];
  for (const [dy, m] of rows) h = h * 1031 + ((x >= 0 ? m << x : m >> -x) + 1);
  return h;
}

// ---------- simulation d'un coup ----------
function place(b, p) {
  const nb = Int32Array.from(b);
  for (const [dy, m] of SHAPE[p.t][p.r].rows) nb[p.y + dy] |= p.x >= 0 ? m << p.x : m >> -p.x;
  let n = 0;
  for (let y = H - 1; y >= 0; y--) { if (nb[y] === FULL) { n++; continue; } if (n) nb[y + n] = nb[y]; }
  for (let y = 0; y < n; y++) nb[y] = 0;
  let pc = n > 0; if (pc) for (let y = H - 1; y >= 0; y--) if (nb[y]) { pc = false; break; }
  return { board: nb, lines: n, pc };
}

// ---------- note d'un plateau ----------
const hts = new Int32Array(W);
export function evaluer(b, P, garbage = 0) {
  let top = H;
  for (let x = 0; x < W; x++) {
    let y = 0; const bit = 1 << x;
    while (y < H && !(b[y] & bit)) y++;
    hts[x] = H - y; if (y < top) top = y;
  }
  const maxH = H - top;
  let v = 0;
  const effH = maxH + garbage;
  v += P.hauteur * maxH;
  if (effH > 10) v += P.moitieHaute * (effH - 10);
  if (effH > 15) v += P.quartHaut * (effH - 15);
  v += P.danger * garbage;

  // puits : la colonne la plus basse, et le nombre de lignes pleines sauf elle au-dessus de son fond
  let well = 0; for (let x = 1; x < W; x++) if (hts[x] < hts[well]) well = x;
  let depth = 0;
  for (let y = H - 1 - hts[well]; y >= 0 && depth < 20; y--) { if ((b[y] | (1 << well)) === FULL && !(b[y] & (1 << well))) depth++; else break; }
  v += P.puits * Math.min(depth, P.puitsMax) + P.colonnePuits[well];

  // relief, sans compter le puits
  let bump = 0, bump2 = 0, prev = -1;
  for (let x = 0; x < W; x++) {
    if (x === well) continue;
    if (prev >= 0) { const d = Math.abs(hts[x] - hts[prev]); bump += d; bump2 += d * d; }
    prev = x;
  }
  v += P.relief * bump + P.reliefCarre * bump2;

  // transitions le long des lignes (les murs comptent comme pleins)
  let trans = 0;
  for (let y = top; y < H; y++) { const row = b[y] | (1 << W) | 0; trans += popcount((row ^ (row << 1 | 1)) & ((1 << (W + 1)) - 1)); }
  v += P.transitions * trans;

  // trous : cavités fermées et surplombs ouverts sur le côté, cases couvertes au-dessus
  let cav = 0, over = 0, cov = 0, cov2 = 0;
  for (let x = 0; x < W; x++) {
    const bit = 1 << x; let filledAbove = 0, colCov = 0, sawHole = false;
    for (let y = H - hts[x]; y < H; y++) {
      if (b[y] & bit) { filledAbove++; continue; }
      sawHole = true;
      const openL = x > 0 && hts[x - 1] <= H - 1 - y, openR = x < W - 1 && hts[x + 1] <= H - 1 - y;
      if (openL || openR) over++; else cav++;
      colCov = Math.min(6, filledAbove);
    }
    if (sawHole) { cov += colCov; cov2 += colCov * colCov; }
  }
  v += P.cavites * cav + P.cavitesCarre * cav * cav + P.surplombs * over + P.surplombsCarre * over * over + P.couvertes * cov + P.couvertesCarre * cov2;

  // emplacement de T-spin prêt (T pointe en bas) : le meilleur, selon les lignes qu'il effacerait
  let bestSlot = -1;
  for (let x = 0; x <= W - 3; x++) {
    const yTop = H - Math.max(hts[x], hts[x + 1], hts[x + 2]) - 3;
    for (let y = Math.max(0, yTop); y <= H - 3; y++) {
      if (!fits(b, 'T', 2, x, y) || fits(b, 'T', 2, x, y + 1)) continue;
      // trois coins pris, dont au moins un du haut (le surplomb qui oblige à tourner)
      const f = (X, Y) => X < 0 || X >= W || Y >= H || !!(b[Y] & (1 << X));
      const c0 = f(x, y), c1 = f(x + 2, y), c2 = f(x + 2, y + 2), c3 = f(x, y + 2);
      if (!(c0 || c1) || c0 + c1 + c2 + c3 < 3) continue;
      let lines = 0;
      if ((b[y + 1] | (7 << x)) === FULL) lines++;
      if ((b[y + 2] | (2 << x)) === FULL) lines++;
      if (lines > bestSlot) bestSlot = lines;
      break;
    }
  }
  if (bestSlot >= 0) v += P.tslot[bestSlot];
  return v;
}
function popcount(n) { n -= (n >>> 1) & 0x55555555; n = (n & 0x33333333) + ((n >>> 2) & 0x33333333); return (((n + (n >>> 4)) & 0x0F0F0F0F) * 0x01010101) >>> 24; }

// ---------- note d'un coup ----------
function noterCoup(P, t, res, ts, b2bBefore, combo) {
  const n = res.lines;
  let v = 0;
  if (t === 'T' && !(ts && n)) v += P.tGaspille;
  if (!n) return v;
  if (res.pc) v += P.perfectClear;
  if (ts === 2) v += [0, P.tspin1, P.tspin2, P.tspin3][n];
  else if (ts === 1) v += [0, P.mini1, P.mini2, P.mini2][n];
  else v += [0, P.ligne1, P.ligne2, P.ligne3, P.ligne4][n];
  const hard = n === 4 || ts > 0;
  if (hard && b2bBefore) v += P.b2b;
  const base = attackOf(n, ts, hard && b2bBefore, 0, false), withCombo = attackOf(n, ts, hard && b2bBefore, combo, false);
  v += P.comboAttaque * (withCombo - base);
  return v;
}

// ---------- recherche en faisceau ----------
// etat : { board, cur, hold, queue (pièces suivantes), b2b, combo, canHold, garbage (lignes en attente) }
// options : { largeur, profondeur, poids }
// Renvoie { hold, placement (avec path), note } ou null si aucun coup n'est possible.
export function reflechir(etat, options = {}) {
  const P = options.poids || POIDS, largeur = options.largeur || 16, prof = options.profondeur || 3;
  const seq = [etat.cur, ...etat.queue];
  const racine = { board: etat.board, hold: etat.hold, pos: 0, b2b: etat.b2b, combo: etat.combo, acc: 0, first: null, canHold: etat.canHold !== false };
  let couche = [racine], meilleur = null;
  for (let d = 0; d < prof; d++) {
    const suivante = [];
    for (const nd of couche) {
      // deux choix : jouer la pièce du moment, ou passer par la réserve
      const choix = [];
      if (nd.pos < seq.length) choix.push({ t: seq[nd.pos], hold: nd.hold, pos: nd.pos + 1, viaHold: false });
      if (nd.canHold && nd.pos < seq.length) {
        if (nd.hold) { if (nd.hold !== seq[nd.pos]) choix.push({ t: nd.hold, hold: seq[nd.pos], pos: nd.pos + 1, viaHold: true }); }
        else if (nd.pos + 1 < seq.length && seq[nd.pos + 1] !== seq[nd.pos]) choix.push({ t: seq[nd.pos + 1], hold: seq[nd.pos], pos: nd.pos + 2, viaHold: true });
      }
      for (const c of choix) {
        for (const p of placements(nd.board, c.t, d === 0)) {
          const res = place(nd.board, p);
          const ts = res.lines ? p.ts : 0;
          const hard = res.lines === 4 || ts > 0;
          const combo = res.lines ? nd.combo + 1 : -1;
          const coup = noterCoup(P, c.t, res, p.ts, nd.b2b, Math.max(0, combo));
          const garb = d === 0 ? Math.max(0, (etat.garbage || 0) - attackOf(res.lines, ts, hard && nd.b2b, Math.max(0, combo), res.pc)) : 0;
          const acc = nd.acc + coup * Math.pow(0.9, d);
          const enfant = { board: res.board, hold: c.hold, pos: c.pos, b2b: res.lines ? hard : nd.b2b, combo, acc, canHold: true,
            first: nd.first || { hold: c.viaHold, placement: p }, garb: d === 0 ? garb : nd.garb };
          enfant.note = acc + evaluer(res.board, P, enfant.garb);
          suivante.push(enfant);
        }
      }
    }
    if (!suivante.length) break;
    suivante.sort((a, b) => b.note - a.note);
    couche = suivante.slice(0, largeur);
    meilleur = couche[0];
  }
  return meilleur ? { hold: meilleur.first.hold, placement: meilleur.first.placement, note: meilleur.note } : null;
}
