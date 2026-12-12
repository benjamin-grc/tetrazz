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
// Version rapide pour la recherche, sans chemin : au lieu de descendre ligne par ligne, la pièce tombe
// d'un coup jusqu'en bas ; elle bouge et tourne à sa hauteur d'apparition et, arrivée en bas, peut encore
// glisser ou tourner (glissés sous un surplomb, T-spins) puis retomber. Seuls manquent les placements qui
// demandent de s'arrêter en l'air à mi-hauteur, très rares.
// Pour aller vite, on calcule d'abord, pour chaque orientation et chaque x, une « carte de collision » :
// un entier dont le bit j dit si la pièce cogne quand son coin haut est à la ligne Y0 + j. Tester une
// position, ou trouver jusqu'où la pièce tombe, devient une simple opération sur ces bits (comme Cold Clear 2).
const Y0 = 8;                                    // lignes 8 à 39 : 32 bits (plus haut, la partie est perdue)
const CELLS = {}, KICKS = {};
for (const t of 'IJLOSTZ') {
  CELLS[t] = SHAPE[t].map((sh) => sh.cells);
  KICKS[t] = [0, 1, 2, 3].map((r) => ({ 1: kicks(t, r, 1), [-1]: kicks(t, r, -1), 2: kicks(t, r, 2) }));
}
const colBits = new Int32Array(W), carte = new Int32Array(4 * NX);
const seen2 = new Int32Array(NSTATE), queue2 = new Int32Array(NSTATE);
let stamp2 = 0;
const ctz = (v) => 31 - Math.clz32(v & -v);
export function placementsRapides(b, t) {
  for (let y = 0; y < Y0; y++) if (b[y]) return placementsLents(b, t);
  // colonnes en bits : bit k = case (x, Y0 + k) pleine
  colBits.fill(0);
  for (let k = 0; k < 32; k++) { const row = b[Y0 + k]; if (row) for (let x = 0; x < W; x++) if (row & (1 << x)) colBits[x] |= 1 << k; }
  const nr = t === 'O' ? 1 : 4;
  for (let r = 0; r < nr; r++) {
    const cells = CELLS[t][r];
    for (let xi = 0; xi < NX; xi++) {
      const x = xi - 3; let m = 0;
      for (let i = 0; i < 4; i++) {
        const cx = x + cells[i][0], cy = cells[i][1];
        if (cx < 0 || cx >= W) { m = -1; break; }
        m |= colBits[cx] >>> cy;
        if (cy) m |= -1 << (32 - cy);            // le fond du plateau
      }
      carte[r * NX + xi] = m;
    }
  }
  const libre = (r, x, y) => { const j = y - Y0; return j >= 0 && j < 32 && x >= -3 && x < W && !((carte[r * NX + x + 3] >>> j) & 1); };
  const x0 = 3, y00 = TOP - 2;
  if (!libre(0, x0, y00)) return [];
  const y0 = libre(0, x0, y00 + 1) ? y00 + 1 : y00;
  stamp2++;
  const isT = t === 'T', out = new Map();
  let head = 0, tail = 0;
  const push = (r, x, y, s) => { const k = key(r, x, y, s); if (seen2[k] !== stamp2) { seen2[k] = stamp2; queue2[tail++] = k; } };
  push(0, x0, y0, 0);
  while (head < tail) {
    const k = queue2[head++];
    const s = k % 3, rest = (k - s) / 3, y = rest % H, rx = (rest - y) / H, xi = rx % NX, r = (rx - xi) / NX, x = xi - 3;
    const below = carte[r * NX + xi] >>> (y - Y0 + 1);
    if (!(below & 1)) push(r, x, y + ctz(below), 0); // chute jusqu'au premier obstacle
    else {
      const ts = isT ? tspinAt(b, r, x, y, s) : 0;
      const sig = sigOf(t, r, x, y) * 3 + ts;
      if (!out.has(sig)) out.set(sig, { t, r, x, y, ts });
    }
    if (libre(r, x - 1, y)) push(r, x - 1, y, 0);
    if (libre(r, x + 1, y)) push(r, x + 1, y, 0);
    if (nr > 1) {
      for (const d of [1, -1, 2]) {
        const to = (r + d + 4) % 4, ks = KICKS[t][r][d];
        for (let i = 0; i < ks.length; i++) {
          const nx = x + ks[i][0], ny = y - ks[i][1];
          if (libre(to, nx, ny)) { push(to, nx, ny, isT ? (d !== 2 && i === 4 ? 2 : 1) : 0); break; }
        }
      }
    }
  }
  return [...out.values()];
}
// même recherche, ligne par ligne (si la pile monte dans les 8 lignes du haut)
function placementsLents(b, t) { return placements(b, t).map(({ t: tt, r, x, y, ts }) => ({ t: tt, r, x, y, ts })); }
// le chemin d'un placement trouvé par placementsRapides (pour l'animation du labo)
function avecChemin(b, p) {
  const q = placements(b, p.t, true).find((c) => c.r === p.r && c.x === p.x && c.y === p.y && c.ts === p.ts)
    || placements(b, p.t, true).find((c) => sigOf(c.t, c.r, c.x, c.y) === sigOf(p.t, p.r, p.x, p.y));
  return q ? { ...p, path: q.path } : { ...p, path: [] };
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
  // hauteur de chaque colonne : on descend les lignes jusqu'à avoir vu toutes les colonnes
  let top = H, vu = 0;
  hts.fill(0);
  for (let y = 0; y < H && vu !== FULL; y++) {
    const row = b[y]; if (!row) continue;
    if (top === H) top = y;
    let nouveau = row & ~vu;
    while (nouveau) { const bit = nouveau & -nouveau; hts[31 - Math.clz32(bit)] = H - y; nouveau ^= bit; }
    vu |= row;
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
  // ligne par ligne : « couvert » = colonnes ayant déjà une case pleine plus haut ; un trou est une case
  // vide d'une colonne couverte ; il est ouvert sur le côté si une colonne voisine est vide jusqu'à cette ligne
  let cav = 0, over = 0, cov = 0, cov2 = 0, couvert = 0, avecTrou = 0;
  for (let y = top; y < H; y++) {
    const row = b[y], trous = couvert & ~row & FULL;
    if (trous) {
      const ouvert = ~(couvert | row) & FULL, cote = ((ouvert << 1) | (ouvert >> 1)) & FULL;
      const o = popcount(trous & cote); over += o; cav += popcount(trous) - o;
      avecTrou |= trous;
    }
    couvert |= row;
  }
  // cases pleines au-dessus du trou le plus bas de chaque colonne (6 au plus)
  for (let m = avecTrou; m; m &= m - 1) {
    const x = 31 - Math.clz32(m & -m), bit = 1 << x;
    let bas = H - 1; while (b[bas] & bit) bas--;
    let n = 0; for (let y = H - hts[x]; y < bas; y++) if (b[y] & bit) n++;
    const c = Math.min(6, n); cov += c; cov2 += c * c;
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

// ---------- niveaux ----------
// profondeur : pièces regardées à l'avance ; largeur : pistes gardées à chaque pièce. Temps par pièce
// mesuré sur un ordinateur portable récent : Rapide < 1 ms, Normal 4 ms, Fort 15 ms, Maximum 20 ms.
export const NIVEAUX = { Rapide: { profondeur: 1, largeur: 4 }, Normal: { profondeur: 3, largeur: 12 }, Fort: { profondeur: 4, largeur: 24 }, Maximum: { profondeur: 5, largeur: 24 } };

// ---------- force : un seul nombre entre 0 et 1 ----------
// Ce qui sépare un débutant d'un expert, réglé ensemble par la force f :
// - la vision : combien de pièces il regarde à l'avance (2 à 5) et combien de pistes il garde (2 à 24) ;
// - la technique : à 0, il ignore T-spins, back-to-back et puits, et efface les lignes dès qu'il peut ;
//   elle vient entre f = 0,1 et f = 0,6 ;
// - les gaffes : de temps en temps (20 % des coups à f = 0, jamais à f = 1), il joue un des 3 coups qui
//   semblent bons sur le moment au lieu du meilleur ; plus un léger bruit dans son appréciation ;
// - la réserve : il y pense un coup sur trois à f = 0, puis de plus en plus souvent, à chaque coup dès f = 0,3 ;
// - la vitesse conseillée contre un humain, de 0,5 à 3 pièces par seconde (le banc d'essai joue au tour
//   par tour : la vitesse n'y compte pas, l'Elo mesuré ne dépend que de la qualité des coups).
// Les gaffes et la réserve varient en continu : elles lissent les marches que fait la profondeur.
const borne01 = (x) => Math.max(0, Math.min(1, +x || 0));
export function reglageForce(force) {
  const f = borne01(force);
  return {
    force: f,
    profondeur: f < 0.3 ? 2 : f < 0.55 ? 3 : f < 0.8 ? 4 : 5,
    largeur: Math.round(2 + 22 * f),
    technique: borne01((f - 0.1) / 0.5),
    gaffe: Math.round(0.2 * Math.pow(1 - f, 1.5) * 1000) / 1000,
    bruit: Math.round(40 * (1 - f) * (1 - f)),
    reserve: Math.round((0.3 + 0.7 * borne01(f / 0.3)) * 100) / 100,
    pps: Math.round((0.5 + 2.5 * f * f) * 100) / 100,
  };
}
// poids d'un joueur moins technique : T-spins et back-to-back comptent moins (mis en cache)
const techniques = new WeakMap();
function poidsTechnique(P, k) {
  if (k >= 1) return P;
  let m = techniques.get(P); if (!m) techniques.set(P, (m = new Map()));
  const cle = Math.round(k * 100);
  if (!m.has(cle)) {
    // sans technique : ni T-spin ni back-to-back, pas de puits préparé pour un quadruple,
    // et il efface les lignes dès qu'il peut, comme un débutant
    const q = { ...P, tslot: P.tslot.map((v) => v * k), colonnePuits: P.colonnePuits.map((v) => v * k) };
    for (const n of ['tspin1', 'tspin2', 'tspin3', 'b2b', 'tGaspille', 'puits', 'ligne1', 'ligne2', 'ligne3']) q[n] = P[n] * k;
    m.set(cle, q);
  }
  return m.get(cle);
}
// Elo de chaque force, mesuré par tools/echelle.mjs (tournoi entre forces, 480 parties, décembre 2026),
// rendu croissant (deux paires à égalité dans le bruit), et ancré sur Cold Clear 2 à 20 ms par pièce = 2000 :
// la force 1 l'a battu 59 – 21 sur 80 parties (+180). Les écarts entre forces voisines sont connus à ±100
// près environ. Échelle provisoire, à recaler sur des parties contre des humains.
export const ELO_FORCE = [[0.0, 659], [0.1, 1066], [0.2, 1196], [0.3, 1668], [0.4, 1678], [0.5, 1752], [0.6, 1995], [0.7, 2039], [0.8, 2098], [0.9, 2169], [1.0, 2179]];
export function eloDeForce(force) {
  const f = borne01(force), T = ELO_FORCE;
  for (let i = 1; i < T.length; i++) if (f <= T[i][0]) return Math.round(T[i - 1][1] + (T[i][1] - T[i - 1][1]) * (f - T[i - 1][0]) / (T[i][0] - T[i - 1][0]));
  return T[T.length - 1][1];
}
// la force qui correspond à un Elo (pour proposer un adversaire à la hauteur d'un joueur)
export function forceDeElo(elo) {
  const T = ELO_FORCE;
  if (elo <= T[0][1]) return T[0][0];
  for (let i = 1; i < T.length; i++) if (elo <= T[i][1]) return T[i - 1][0] + (T[i][0] - T[i - 1][0]) * (elo - T[i - 1][1]) / (T[i][1] - T[i - 1][1]);
  return 1;
}
function gauss(rand) { let u = 0; while (!u) u = rand(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * rand()); }

// ---------- choisir un coup ----------
// etat : { board, cur, hold, queue (pièces suivantes), b2b, combo, canHold, garbage (lignes en attente),
//          sac (pièces encore possibles dans le sac en cours après la file, facultatif) }
// options : { poids, et soit noeuds ou temps (recherche en arbre), soit profondeur et largeur (faisceau) ;
//             pour un bot moins fort : technique (0 à 1), gaffe (probabilité), bruit, reserve (false ou probabilité),
//             hasard (tirage, sinon Math.random).
//             reglageForce(f) donne toutes ces options pour une force f entre 0 et 1 }
// Renvoie { hold, placement (avec path), note } ou null si aucun coup n'est possible.
export function reflechir(etat, options = {}) {
  const c = options.noeuds || options.temps ? arbre(etat, options) : faisceau(etat, options);
  if (!c) return null;
  return { ...c, placement: avecChemin(etat.board, c.placement) };
}

// les choix d'un nœud : jouer la pièce du moment, ou passer par la réserve
function choixDe(nd, seq) {
  const out = [];
  if (nd.pos >= seq.length) return out;
  out.push({ t: seq[nd.pos], hold: nd.hold, pos: nd.pos + 1, viaHold: false });
  if (nd.canHold !== false) {
    if (nd.hold) { if (nd.hold !== seq[nd.pos]) out.push({ t: nd.hold, hold: seq[nd.pos], pos: nd.pos + 1, viaHold: true }); }
    else if (nd.pos + 1 < seq.length && seq[nd.pos + 1] !== seq[nd.pos]) out.push({ t: seq[nd.pos + 1], hold: seq[nd.pos], pos: nd.pos + 2, viaHold: true });
  }
  return out;
}
// l'enfant d'un nœud : la pièce t posée en p
function enfant(P, nd, t, p, hold, pos, d, garbRacine) {
  const res = place(nd.board, p);
  const ts = res.lines ? p.ts : 0, hard = res.lines === 4 || ts > 0, combo = res.lines ? nd.combo + 1 : -1;
  const coup = noterCoup(P, t, res, p.ts, nd.b2b, Math.max(0, combo));
  const garb = d === 0 ? Math.max(0, (garbRacine || 0) - attackOf(res.lines, ts, hard && nd.b2b, Math.max(0, combo), res.pc)) : nd.garb;
  const acc = nd.acc + coup * Math.pow(0.9, d);
  return { board: res.board, hold, pos, b2b: res.lines ? hard : nd.b2b, combo, acc, garb, value: acc + evaluer(res.board, P, garb) };
}

// ---------- recherche en faisceau : à chaque pièce, on garde les « largeur » meilleures pistes ----------
function faisceau(etat, options) {
  const P = poidsTechnique(options.poids || POIDS, options.technique ?? 1), largeur = options.largeur || 16, prof = options.profondeur || 3;
  const bruit = options.bruit || 0, rand = options.hasard || Math.random;
  // réserve : true/false, ou la probabilité d'y penser à ce coup-ci
  const reserve = options.reserve === false ? false : typeof options.reserve === 'number' ? rand() < options.reserve : true;
  const seq = [etat.cur, ...etat.queue];
  const racine = { board: etat.board, hold: etat.hold, pos: 0, b2b: etat.b2b, combo: etat.combo, acc: 0, first: null, canHold: reserve && etat.canHold !== false };
  let couche = [racine], meilleur = null, premiers = [];
  for (let d = 0; d < prof; d++) {
    const suivante = [];
    for (const nd of couche) {
      for (const c of choixDe(nd, seq)) {
        for (const p of placementsRapides(nd.board, c.t)) {
          const e = enfant(P, nd, c.t, p, c.hold, c.pos, d, etat.garbage);
          e.first = nd.first || { hold: c.viaHold, placement: p };
          e.canHold = reserve;
          if (bruit) e.value += bruit * gauss(rand); // erreur d'appréciation
          suivante.push(e);
        }
      }
    }
    if (!suivante.length) break;
    suivante.sort((a, b) => b.value - a.value);
    if (d === 0) premiers = suivante;
    couche = suivante.slice(0, largeur);
    meilleur = couche[0];
  }
  // gaffe : un des 3 coups qui semblent les meilleurs sur le moment, sans regarder plus loin
  if (meilleur && options.gaffe && premiers.length > 1 && rand() < options.gaffe) {
    const g = premiers[(rand() * Math.min(3, premiers.length)) | 0];
    return { hold: g.first.hold, placement: g.first.placement, note: g.value };
  }
  return meilleur ? { hold: meilleur.first.hold, placement: meilleur.first.placement, note: meilleur.value } : null;
}

// ---------- recherche en arbre, à la manière de Cold Clear (expérimental) ----------
// Pour l'instant plus faible que le faisceau à temps égal (−108 Elo sur 80 parties à 16 ms par pièce) :
// chaque nœud développé coûte trop cher pour aller assez loin. Gardée pour la suite ; aucun niveau ne l'utilise.
// L'arbre part de la position actuelle. À chaque tour, on descend depuis la racine en préférant les
// meilleurs coups (le meilleur le plus souvent, les suivants de temps en temps), on développe la feuille
// atteinte (tous ses coups), puis on remonte la meilleure note vers la racine. Les lignes prometteuses
// vont donc loin, les autres restent courtes. Au-delà des pièces visibles, on anticipe le sac : chaque
// pièce encore possible est envisagée, et la note est la moyenne des meilleurs coups pour chacune.
const TOUT = 0x7f, BIT = { I: 1, J: 2, L: 4, O: 8, S: 16, T: 32, Z: 64 }, PIECES = 'IJLOSTZ';
const MORT = -1e9;
const POIDS_RANG = Array.from({ length: 128 }, (_, i) => 1 / ((i + 1) * (i + 1)));
function choisirRang(n, rand) {
  let tot = 0; for (let i = 0; i < n; i++) tot += POIDS_RANG[Math.min(i, 127)];
  let r = rand() * tot;
  for (let i = 0; i < n; i++) { r -= POIDS_RANG[Math.min(i, 127)]; if (r <= 0) return i; }
  return n - 1;
}
function developper(P, nd, seq, garbRacine) {
  const d = nd.depth;
  const ajoute = (liste, t, hold, pos, sac, viaHold) => {
    for (const p of placementsRapides(nd.board, t)) {
      const e = enfant(P, nd, t, p, hold, pos, d, garbRacine);
      e.depth = d + 1; e.sac = sac; e.parent = nd; e.move = { hold: viaHold, placement: p }; e.children = null; e.spec = null;
      liste.push(e);
    }
  };
  if (nd.pos < seq.length) {
    nd.children = [];
    for (const c of choixDe(nd, seq)) ajoute(nd.children, c.t, c.hold, c.pos, nd.sac, c.viaHold);
    nd.children.sort((a, b) => b.value - a.value);
  } else {
    // pièce inconnue : un groupe d'enfants par pièce encore possible dans le sac
    nd.spec = [];
    for (const t of PIECES) {
      if (!(nd.sac & BIT[t])) continue;
      const reste = (nd.sac & ~BIT[t]) || TOUT, g = [];
      ajoute(g, t, nd.hold, nd.pos + 1, reste, false);
      if (nd.hold && nd.hold !== t) ajoute(g, nd.hold, t, nd.pos + 1, reste, true);
      g.sort((a, b) => b.value - a.value);
      nd.spec.push(g);
    }
  }
  noter(nd);
}
function noter(nd) {
  if (nd.children) nd.value = nd.children.length ? nd.children[0].value : MORT;
  else if (nd.spec) { let s = 0; for (const g of nd.spec) s += g.length ? g[0].value : MORT; nd.value = nd.spec.length ? s / nd.spec.length : MORT; }
}
function remonter(nd) {
  for (let p = nd.parent; p; p = p.parent) {
    if (p.children) p.children.sort((a, b) => b.value - a.value);
    else for (const g of p.spec) g.sort((a, b) => b.value - a.value);
    noter(p);
  }
}
function arbre(etat, options) {
  const P = options.poids || POIDS, rand = options.hasard || Math.random;
  const seq = [etat.cur, ...etat.queue];
  const sac = etat.sac ? etat.sac.reduce((m, t) => m | BIT[t], 0) || TOUT : TOUT;
  const racine = { board: etat.board, hold: etat.hold, pos: 0, b2b: etat.b2b, combo: etat.combo, acc: 0, garb: 0, depth: 0, sac,
    canHold: etat.canHold !== false, parent: null, children: null, spec: null, value: 0 };
  developper(P, racine, seq, etat.garbage);
  const fin = options.temps ? performance.now() + options.temps : 0, max = options.noeuds || Infinity;
  for (let n = 1; n < max; n++) {
    if (fin && (n & 3) === 0 && performance.now() >= fin) break;
    let nd = racine;
    while (nd.children || nd.spec) {
      const liste = nd.children || nd.spec[(rand() * nd.spec.length) | 0];
      if (!liste.length) break;
      nd = liste[choisirRang(liste.length, rand)];
    }
    if (nd.children || nd.spec) break; // la racine elle-même est sans issue
    developper(P, nd, seq, etat.garbage);
    remonter(nd);
  }
  const best = racine.children && racine.children[0];
  return best ? { hold: best.move.hold, placement: best.move.placement, note: best.value } : null;
}
