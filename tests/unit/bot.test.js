// Tests du bot (node --test tests/unit) : chaque placement proposé doit être réellement atteignable
// avec les règles du moteur, en rejouant sa suite d'actions.
import test from 'node:test';
import assert from 'node:assert/strict';
import { TYPES, cellsOf, down, dropY, fromRows, move, rng, rotate, spawn, tspin } from '../../public/js/moteur.js';
import { pcFaisable, placements, placementsRapides, reflechir } from '../../public/js/bot.js';

// rejoue une suite d'actions depuis l'apparition, puis la chute instantanée
function rejouer(b, t, path) {
  let p = spawn(b, t);
  for (const a of path) {
    const q = a === 'gauche' ? move(b, p, -1) : a === 'droite' ? move(b, p, 1) : a === 'bas' ? down(b, p)
      : rotate(b, p, a === 'horaire' ? 1 : a === 'antihoraire' ? -1 : 2);
    assert.ok(q, `action impossible : ${a}`);
    p = q;
  }
  const y = dropY(b, p);
  if (y !== p.y) p = { ...p, y, last: 'drop' };
  return p;
}

// plateaux bosselés tirés au hasard, avec des surplombs
function plateau(seed) {
  const r = rng(seed), rows = [];
  for (let i = 0; i < 8; i++) { let s = ''; for (let x = 0; x < 10; x++) s += r() < 0.45 + i * 0.05 ? '#' : '.'; rows.push(s.includes('.') ? s : '.' + s.slice(1)); }
  return fromRows(rows);
}

test('chaque placement est atteignable par sa suite d’actions, T-spins compris', () => {
  for (let seed = 1; seed <= 40; seed++) {
    const b = plateau(seed);
    for (const t of TYPES) {
      for (const p of placements(b, t, true)) {
        const q = rejouer(b, t, p.path);
        assert.deepEqual([q.r, q.x, q.y], [p.r, p.x, p.y], `${t} ${p.path.join(',')}`);
        if (t === 'T') assert.equal(tspin(b, q), p.ts, `T-spin ${p.path.join(',')}`);
      }
    }
  }
});

test('le bot trouve le T-spin double quand l’emplacement est prêt', () => {
  const b = fromRows([
    '##........',
    '#...######',
    '##.#######',
  ]);
  const c = reflechir({ board: b, cur: 'T', hold: null, queue: ['O', 'I', 'L', 'J', 'S'], b2b: false, combo: -1 }, { profondeur: 1 });
  assert.equal(c.placement.t, 'T');
  assert.equal(c.placement.ts, 2);
});

test('la recherche rapide des placements trouve les mêmes placements, ou presque', () => {
  let tous = 0, trouves = 0;
  const sig = (p) => cellsOf(p.t, p.r, p.x, p.y).map(([x, y]) => y * 10 + x).sort((a, c) => a - c).join(',') + '/' + p.ts;
  for (let seed = 1; seed <= 40; seed++) {
    const b = plateau(seed);
    for (const t of TYPES) {
      const lent = new Set(placements(b, t).map(sig)), rapide = placementsRapides(b, t).map(sig);
      for (const k of rapide) assert.ok(lent.has(k), `placement rapide introuvable : ${k}`);
      tous += lent.size; trouves += new Set(rapide).size;
    }
  }
  assert.ok(trouves / tous > 0.97, `seulement ${trouves} sur ${tous}`);
});

test('la recherche en arbre trouve aussi le T-spin double, avec son chemin', () => {
  const b = fromRows(['##........', '#...######', '##.#######']);
  const c = reflechir({ board: b, cur: 'T', hold: null, queue: ['O', 'I', 'L', 'J', 'S'], b2b: false, combo: -1 }, { noeuds: 50, hasard: rng(1) });
  assert.equal(c.placement.t, 'T');
  assert.equal(c.placement.ts, 2);
  const q = rejouer(b, 'T', c.placement.path);
  assert.deepEqual([q.r, q.x, q.y], [c.placement.r, c.placement.x, c.placement.y]);
});

test('ouverture : perfect clear encore possible ou non', () => {
  assert.equal(pcFaisable(fromRows(['..........'])), true);
  assert.equal(pcFaisable(fromRows(['##........', '##........'])), true);          // un O dans le coin
  assert.equal(pcFaisable(fromRows(['###.......', '#.#.......'])), false);         // trou fermé d'une case
  assert.equal(pcFaisable(fromRows(['#.........', '#.........', '#.........', '#.........', '#.........'])), false); // plus de 4 lignes
  assert.equal(pcFaisable(fromRows(['#########.', '#########.'])), true);          // perfect clear sur 3 lignes
  assert.equal(pcFaisable(fromRows(['#########.'])), false);                       // 9 cases : jamais un multiple de 4 à compléter
});
