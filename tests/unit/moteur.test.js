// Tests du moteur de règles (node --test tests/unit) : il doit se comporter comme le jeu (jeu.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { FIN, H, TOP, attackOf, bagQueue, dropY, finDePartie, fits, fromRows, lock, move, newPlayer, receive, rotate, spawn, toRows, tspin } from '../../public/js/moteur.js';

const bottom = (b, n) => toRows(b).slice(H - n);

test('sac de 7 : chaque série de 7 pièces contient les 7, et la graine rend le tirage reproductible', () => {
  const a = bagQueue(42), b = bagQueue(42), c = bagQueue(43);
  const seqA = Array.from({ length: 70 }, () => a.next()), seqB = Array.from({ length: 70 }, () => b.next());
  assert.deepEqual(seqA, seqB);
  for (let i = 0; i < 70; i += 7) assert.equal([...seqA.slice(i, i + 7)].sort().join(''), 'IJLOSTZ');
  assert.notDeepEqual(seqA, Array.from({ length: 70 }, () => c.next()));
});

test('apparition et chute : un I posé à plat au fond, ligne effacée quand elle est pleine', () => {
  const s = newPlayer(1);
  s.board = fromRows(['####......']);
  const p = { ...spawn(s.board, 'I'), x: 4 }; // I couché sur les colonnes 4 à 7
  const r = lock(s, { ...p, y: dropY(s.board, p) });
  assert.equal(r.lines, 0);
  assert.deepEqual(bottom(s.board, 2), ['..........', '########..']);
});

test('T-spin double : 3 coins pris, les deux de devant, 4 lignes envoyées', () => {
  const s = newPlayer(1);
  s.board = fromRows([
    '##........',
    '#...######',
    '##.#######',
  ]);
  const p = { t: 'T', r: 2, x: 1, y: H - 3, last: 'rot', kick: 0 };
  assert.ok(fits(s.board, 'T', 2, 1, H - 3));
  assert.equal(tspin(s.board, p), 2);
  assert.equal(tspin(s.board, { ...p, last: 'drop' }), 0); // sans rotation finale, pas de T-spin
  const r = lock(s, p);
  assert.equal(r.lines, 2);
  assert.equal(r.attack, 4);
});

test('rotation SRS : le T contre le mur gauche est décalé vers la droite', () => {
  const b = fromRows(['..........']);
  const p = { t: 'T', r: 1, x: -1, y: H - 4, last: '', kick: -1 }; // T vertical collé au mur
  const q = rotate(b, p, 1);
  assert.ok(q);
  assert.equal(q.r, 2);
  assert.ok(q.x >= 0);
  assert.equal(q.kick, 1);
});

test('barème d’attaque : comme dans jeu.js', () => {
  assert.equal(attackOf(1, 0, false, 0, false), 0);
  assert.equal(attackOf(2, 0, false, 0, false), 1);
  assert.equal(attackOf(3, 0, false, 0, false), 2);
  assert.equal(attackOf(4, 0, false, 0, false), 4);
  assert.equal(attackOf(4, 0, true, 0, false), 5);
  assert.equal(attackOf(2, 2, false, 0, false), 4);
  assert.equal(attackOf(3, 2, true, 0, false), 7);
  assert.equal(attackOf(1, 2, false, 0, false), 2);
  assert.equal(attackOf(2, 1, false, 0, false), 1);
  assert.equal(attackOf(2, 0, false, 4, false), 2);   // double avec combo de 4
  assert.equal(attackOf(1, 0, false, 4, false), 1);   // simple dans un long combo
  assert.equal(attackOf(1, 0, false, 0, true), 10);   // perfect clear
});

test('back-to-back et combo comptés par lock()', () => {
  const s = newPlayer(1);
  // une case isolée au-dessus évite le perfect clear
  s.board = fromRows(['.....#....', '.#########', '.#########', '.#########', '.#########', '.#########', '.#########', '.#########', '.#########']);
  const i = { t: 'I', r: 1, x: -2, y: 0, last: '', kick: -1 };
  const r1 = lock(s, { ...i, y: dropY(s.board, i) });
  assert.equal(r1.lines, 4); assert.equal(r1.attack, 4);
  const r2 = lock(s, { ...i, y: dropY(s.board, i) });
  assert.equal(r2.lines, 4); assert.equal(r2.attack, 6); // B2B +1, puis combo 1 : 5 × 1,25 = 6
  assert.equal(s.b2bN, 1);
});

test('déchets : l’attaque annule d’abord, le reste monte au coup suivant sans ligne', () => {
  const s = newPlayer(1);
  receive(s, 3, 0);
  s.board = fromRows(['.#########', '.#########']);
  const i = { t: 'I', r: 1, x: -2, y: 0, last: '', kick: -1 };
  const r = lock(s, { ...i, y: dropY(s.board, i) }); // double : 1 ligne, annule 1 déchet
  assert.equal(r.lines, 2); assert.equal(r.sent, 0);
  assert.deepEqual(s.garbage, [[2, 0]]);
  const o = { t: 'O', r: 0, x: 3, y: 0, last: '', kick: -1 };
  lock(s, { ...o, y: dropY(s.board, o) });
  assert.deepEqual(bottom(s.board, 2), ['.#########', '.#########']);
  assert.equal(s.garbage.length, 0);
});

test('mort : une pièce posée entièrement dans la zone cachée', () => {
  const s = newPlayer(1);
  for (let y = TOP; y < H; y++) s.board[y] = 0b1111111110;
  const p = { t: 'O', r: 0, x: 3, y: TOP - 3, last: '', kick: -1 };
  assert.ok(fits(s.board, 'O', 0, 3, TOP - 3));
  assert.equal(lock(s, p).dead, true);
});

test('déplacements bloqués par les bords', () => {
  const b = fromRows(['..........']);
  let p = spawn(b, 'O');
  for (let i = 0; i < 10; i++) p = move(b, p, -1) || p;
  assert.equal(p.x, -1); // le O occupe les colonnes 0 et 1
});

test('fin de partie : multiplicateur d\'attaque et pluie de déchets après la pièce 100', () => {
  const s = newPlayer(1);
  s.pieces = FIN.debut - 1; finDePartie(s, () => 0);
  assert.equal(s.mult, 1); assert.equal(s.garbage.length, 0);
  s.pieces = FIN.debut; finDePartie(s, () => 0);
  assert.equal(s.garbage.length, 1);
  s.pieces = FIN.debut + 50; finDePartie(s, () => 0);
  assert.equal(s.mult, 1 + 50 * FIN.pas);
  // avec ×1,5, un double (1) envoie 1 puis garde 0,5 : le double suivant envoie 2
  const t = newPlayer(1); t.mult = 1.5;
  const dbl = () => { t.board.fill(0); for (let y = H - 2; y < H; y++) t.board[y] = 0b0011111111; t.board[H - 3] = 1; const o = { t: 'O', r: 0, x: 7, y: 0, last: '', kick: -1 }; return lock(t, { ...o, y: dropY(t.board, o) }); };
  assert.equal(dbl().sent, 1); assert.equal(dbl().sent, 2);
});

test('sac : reste(n) donne les pièces encore à venir dans le sac en cours', () => {
  const q = bagQueue(7), ref = bagQueue(7), seq = Array.from({ length: 21 }, () => ref.next());
  for (let d = 0; d < 9; d++) {
    for (const n of [0, 3, 5]) {
      const last = d + n, k = last % 7, attendu = k ? seq.slice(last, last + 7 - k) : [...'IJLOSTZ'];
      assert.deepEqual(q.reste(n), attendu, `tirées ${d}, n ${n}`);
    }
    q.next();
  }
});
