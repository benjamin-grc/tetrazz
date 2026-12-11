// Fabrique la page « Labo du bot » (un seul fichier HTML) : tools/labo.html avec, à l'intérieur,
// les modules public/js/moteur.js et public/js/bot.js débarrassés de leurs import/export.
// node tools/build-labo.mjs [sortie]   (par défaut : dist/labo-bot.html)
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';

const root = new URL('..', import.meta.url).pathname;
const strip = (f) => readFileSync(root + f, 'utf8').replace(/^import [^;]+;\n/gm, '').replace(/^export (const|function|let)/gm, '$1');
const modules = strip('public/js/moteur.js') + '\n' + strip('public/js/bot.js');
const out = process.argv[2] || root + 'dist/labo-bot.html';
mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, readFileSync(root + 'tools/labo.html', 'utf8').replace('/*MODULES*/', () => modules));
console.log('Page écrite :', out);
