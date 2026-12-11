// Brancher un bot externe sur notre moteur avec le Tetris Bot Protocol (TBP) :
// https://github.com/tetris-bot-protocol/tbp-spec. Le bot (Cold Clear, Cold Clear 2…) tourne dans son
// propre processus et échange une ligne JSON par message sur son entrée et sa sortie standard.
// Notre moteur fait l'arbitre : il envoie l'état du joueur, demande un coup, vérifie que ce coup est
// possible selon nos règles, puis le pose lui-même (T-spins, attaque et déchets comptés par nous).
import { spawn } from 'node:child_process';
import { createInterface } from 'node:readline';
import { hold, lock } from '../public/js/moteur.js';
import { etatTBP, placementDe } from './tbp-conv.mjs';
export { etatTBP, placementDe };

// ---------- le processus du bot ----------
export class BotTBP {
  constructor(cmd, args = []) {
    this.proc = spawn(cmd, args, { stdio: ['pipe', 'pipe', 'inherit'] });
    this.inbox = []; this.waiting = null;
    createInterface({ input: this.proc.stdout }).on('line', (line) => {
      if (!line.trim()) return;
      this.inbox.push(JSON.parse(line)); this.flush();
    });
    this.proc.on('exit', (code) => { this.dead = true; if (this.waiting) this.waiting.reject(new Error(`le bot s'est arrêté (code ${code})`)); });
  }
  send(msg) { this.proc.stdin.write(JSON.stringify(msg) + '\n'); }
  flush() {
    if (!this.waiting) return;
    const i = this.inbox.findIndex((m) => m.type === this.waiting.type);
    if (i < 0) return;
    const [m] = this.inbox.splice(i, 1), w = this.waiting; this.waiting = null; clearTimeout(w.timer); w.resolve(m);
  }
  // attend le prochain message d'un type donné
  next(type, ms = 5000) {
    return new Promise((resolve, reject) => {
      this.waiting = { type, resolve, reject, timer: setTimeout(() => { this.waiting = null; reject(new Error(`pas de « ${type} » après ${ms} ms`)); }, ms) };
      this.flush();
    });
  }
  async init() {
    this.info = await this.next('info');
    this.send({ type: 'rules' });
    await this.next('ready');
    return this.info;
  }
  // demande un coup ; certains bots ne répondent rien tant qu'ils n'ont rien trouvé : on redemande
  async suggest() {
    for (let i = 0; i < 20; i++) {
      this.send({ type: 'suggest' });
      try { return await this.next('suggestion', 250); } catch (e) { if (this.dead) throw e; }
    }
    throw new Error('aucune suggestion du bot');
  }
  quit() { try { this.send({ type: 'quit' }); } catch (_) {} setTimeout(() => this.proc.kill(), 200); }
}

// ---------- un tour du bot externe ----------
// ms : temps de réflexion par pièce. Le bot réfléchit en continu dans son processus ; on attend que
// ms millisecondes se soient écoulées depuis la pièce précédente avant de lui demander son coup.
// secours(s) : joue à sa place si son coup est refusé par nos règles (compté dans bot.refus).
export async function tourTBP(bot, s, rand, ms, secours) {
  if (!bot.synced) { bot.send({ type: 'stop' }); bot.send(etatTBP(s)); bot.synced = true; bot.t0 = performance.now(); }
  const wait = ms - (performance.now() - bot.t0);
  if (wait > 0) await new Promise((ok) => setTimeout(ok, wait));
  const sug = await bot.suggest();
  const mv = sug.moves && sug.moves[0];
  if (!mv) { s.dead = true; return null; }
  bot.nodes = (bot.nodes || 0) + (sug.move_info ? sug.move_info.nodes || 0 : 0);
  const viaHold = mv.location.type !== s.cur.t, holdVide = !s.hold;
  if (viaHold) { hold(s); if (s.dead) return null; }
  const p = s.cur && s.cur.t === mv.location.type ? placementDe(s.board, mv) : null;
  if (!p) {
    // coup impossible chez nous : on le compte, on joue à sa place et on lui renvoie l'état complet
    bot.refus = (bot.refus || 0) + 1; bot.synced = false;
    return secours(s);
  }
  const pend = s.garbage.length;
  const r = lock(s, { t: p.t, r: p.r, x: p.x, y: p.y, last: p.ts ? 'rot' : 'drop', kick: p.ts === 2 ? 4 : 0 }, rand);
  if (s.dead) return r;
  if (!r.lines && pend) { bot.synced = false; return r; } // des déchets sont montés : le plateau a changé
  bot.send({ type: 'play', move: mv });
  const vus = [s.cur.t, ...s.queue.peek(5)], n = viaHold && holdVide ? 2 : 1;
  for (const t of vus.slice(vus.length - n)) bot.send({ type: 'new_piece', piece: t });
  bot.t0 = performance.now();
  return r;
}
