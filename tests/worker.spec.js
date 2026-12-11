// Le Worker (src/worker.js), lancé par `wrangler dev` devant un faux Supabase REST
// (tests/helpers/mock-rest.js) : titres et statuts des pages, redirections, plan du site, sécurité.
import { test, expect } from '@playwright/test';

const PAGES = [
  ['/', 200, 'Tetrazz : le jeu de blocs où chaque ligne joue du jazz', 'v-home'],
  ['/classement', 200, 'Classement 40 lignes · Tetrazz', 'v-lb'],
  ['/classement?mode=blitz', 200, 'Classement Blitz · Tetrazz', 'v-lb'],
  ['/40-lignes', 200, '40 lignes : efface 40 lignes le plus vite possible · Tetrazz', 'v-play'],
  ['/profil', 200, 'Profil · Tetrazz', 'v-profile'],
  ['/joueur/Lina', 200, 'Lina · Maître · Tetrazz', 'v-player'],
  ['/joueur/Kenji', 200, 'Kenji · Initié · Tetrazz', 'v-player'],
  ['/joueur/Personne', 404, 'Joueur introuvable · Tetrazz', 'v-player'],
  ['/nimporte', 404, 'Page introuvable · Tetrazz', 'v-404'],
];

test('chaque page a son statut, son titre, et la bonne vue visible sans JavaScript', async ({ request }) => {
  for (const [path, status, title, view] of PAGES) {
    const res = await request.get(path);
    expect(res.status(), path).toBe(status);
    const html = await res.text();
    expect(html, path).toContain(`<title>${title}</title>`);
    expect(html, path).toMatch(new RegExp(`<section class="[^"]*" id="${view}">`));
  }
});

test('balises de référencement et aperçu de partage', async ({ request }) => {
  const html = await (await request.get('/joueur/Lina')).text();
  expect(html).toContain('<link rel="canonical" href="https://tetrazz.com/joueur/Lina">');
  // le séparateur de milliers est une espace fine insécable
  expect(html).toMatch(/content="Lina sur Tetrazz : Maître, record 40 lignes 0:39,12, record Blitz 41\s000 points, 52 parties\."/);
  expect(html).toMatch(/<meta property="og:image" content="https:\/\/tetrazz\.com\/og\.png\?v=[0-9a-f]{10}">/);
  expect(html).toMatch(/<script src="\/js\/site\.js\?v=[0-9a-f]{10}" defer>/);
  const home = await (await request.get('/')).text();
  expect(home).toContain('"@type":"VideoGame"');
  const profil = await (await request.get('/profil')).text();
  expect(profil).toContain('<meta name="robots" content="noindex">');
});

test('redirections vers l’adresse de référence', async ({ request }) => {
  for (const [from, to] of [['/classement/', '/classement'], ['/index.html', '/']]) {
    const res = await request.get(from, { maxRedirects: 0 });
    expect(res.status(), from).toBe(301);
    expect(new URL(res.headers().location).pathname).toBe(to);
  }
});

test('plan du site, robots.txt et réglages', async ({ request }) => {
  const map = await (await request.get('/sitemap.xml')).text();
  expect(map).toContain('<loc>https://tetrazz.com/classement?mode=blitz</loc>');
  expect(map).toContain('<loc>https://tetrazz.com/joueur/Kenji</loc>');
  expect(await (await request.get('/robots.txt')).text()).toContain('Sitemap: https://tetrazz.com/sitemap.xml');
  const config = await request.get('/config.js');
  expect(config.headers()['cache-control']).toContain('immutable');
  expect(await config.text()).toContain('"supabaseUrl":"http://127.0.0.1:8791"');
});

test('en-têtes de sécurité et de cache', async ({ request }) => {
  const page = await request.get('/');
  const h = page.headers();
  expect(h['content-security-policy']).toContain("script-src 'self' 'sha256-");
  expect(h['content-security-policy']).toContain("frame-ancestors 'none'");
  expect(h['x-frame-options']).toBe('DENY');
  expect(h['cache-control']).toBe('public, max-age=0, must-revalidate');
  expect((await request.get('/js/site.js')).headers()['cache-control']).toContain('immutable');
});

test('dans le navigateur : aucune violation de la politique de sécurité', async ({ page }) => {
  const problems = [];
  await page.addInitScript(() => document.addEventListener('securitypolicyviolation', (e) => console.error(`CSP ${e.violatedDirective} ${e.blockedURI}`)));
  page.on('console', (m) => { if (m.type() === 'error' && !/status of 404/.test(m.text())) problems.push(m.text()); });
  page.on('pageerror', (e) => problems.push(e.message));
  for (const path of ['/', '/classement', '/joueur/Lina', '/profil', '/40-lignes']) {
    await page.goto(path);
    await page.waitForTimeout(500);
  }
  await page.click('[data-go="start"]');
  await page.waitForTimeout(1500);
  await page.keyboard.press('Space');
  expect(problems).toEqual([]);
});
