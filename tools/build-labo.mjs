// Fabrique la page « Labo du bot » (un seul fichier HTML) : tools/labo.html avec, à l'intérieur,
// les modules public/js/moteur.js, public/js/bot.js et tools/tbp-conv.mjs débarrassés de leurs import/export,
// et le son du jeu (la partie de public/js/jeu.js entre « son:début » et « son:fin »).
// node tools/build-labo.mjs [sortie] [--cc2 cold_clear_2.wasm]   (sortie par défaut : dist/labo-bot.html)
// Avec --cc2, Cold Clear 2 compilé en WebAssembly est inclus dans la page (voir README, « Cold Clear »).
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';

const root = new URL('..', import.meta.url).pathname;
const strip = (f) => readFileSync(root + f, 'utf8').replace(/^import [^;]+;\n/gm, '').replace(/^export (const|function|let)/gm, '$1');
const modules = ['public/js/moteur.js', 'public/js/bot.js', 'tools/tbp-conv.mjs'].map(strip).join('\n');
const args = process.argv.slice(2), iCC = args.indexOf('--cc2');
const cc2 = iCC >= 0 ? readFileSync(args.splice(iCC, 2)[1]).toString('base64') : '';
const jeu = readFileSync(root + 'public/js/jeu.js', 'utf8'), a = jeu.indexOf('/* son:début'), b = jeu.indexOf('/* son:fin */');
if (a < 0 || b < a) throw new Error('marqueurs son:début / son:fin introuvables dans jeu.js');
const son = jeu.slice(a, b);
const out = args[0] || root + 'dist/labo-bot.html';
mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, readFileSync(root + 'tools/labo.html', 'utf8').replace('/*MODULES*/', () => modules).replace('/*SON*/', () => son).replace("'/*CC2*/'", () => `'${cc2}'`));
console.log('Page écrite :', out, cc2 ? `(avec Cold Clear 2, ${Math.round(cc2.length / 1024)} Ko)` : '(sans Cold Clear 2)');
