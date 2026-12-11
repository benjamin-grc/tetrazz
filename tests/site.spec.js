// Le site sans Worker : navigation, jeu, comptes, classement et profils, avec un faux Supabase.
import { test, expect, devices } from '@playwright/test';
import { createFake } from './helpers/fake-supabase.js';

const FAKE_CONFIG = 'window.TETRAZZ={supabaseUrl:"https://fake.supabase.co",supabaseKey:"sb_publishable_test",providers:[]};';

// branche le faux Supabase sur la page (sans ça, le site tourne sans comptes)
async function online(context) {
  const fake = createFake();
  await context.route('**/config.js', (r) => r.fulfill({ contentType: 'text/javascript', body: FAKE_CONFIG }));
  await context.route('https://fake.supabase.co/**', (r) => fake.handle(r));
  return fake;
}

// aucune erreur JavaScript n'est tolérée
let errors;
test.beforeEach(({ page }) => {
  errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
});
test.afterEach(() => expect(errors).toEqual([]));

test('sans comptes : accueil, partie de Blitz, réglages et touches', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('#navName')).toHaveText('Réglages');
  await expect(page.locator('#homeLb')).toBeHidden();

  await page.click('a[data-nav="blitz"]');
  await expect(page).toHaveURL(/\/blitz$/);
  await page.click('[data-go="start"]');
  await page.waitForTimeout(1500);
  for (let i = 0; i < 6; i++) { await page.keyboard.press(['ArrowLeft', 'ArrowRight', 'ArrowUp', 'KeyX'][i % 4]); await page.keyboard.press('Space'); }
  await expect.poll(() => page.evaluate(() => window.__T.S().pieces)).toBeGreaterThanOrEqual(6);

  await page.click('#navMe');
  await expect(page.locator('#settings')).toBeVisible();
  await page.click('[data-bind="hold"]');
  await page.keyboard.press('KeyV');
  await expect(page.locator('[data-bind="hold"]')).toHaveText('V');
  await page.click('#bDef');
  await expect(page.locator('[data-bind="hold"]')).not.toHaveText('V');
});

test('Zen : la pile déborde, s’efface, et la partie reprend plus tard', async ({ page }) => {
  await page.goto('/zen');
  await page.click('[data-go="start"]');
  await page.waitForTimeout(1500);
  for (let i = 0; i < 40; i++) { await page.keyboard.press('Space'); await page.waitForTimeout(30); }
  const during = await page.evaluate(() => ({ phase: window.__T.S().phase, pieces: window.__T.S().pieces }));
  expect(during.phase).toBe('play');
  expect(during.pieces).toBeGreaterThanOrEqual(40);

  await page.click('.navbar .brand');
  await expect(page.locator('#hbZen')).toContainText('Niveau');
  await page.click('a[data-nav="zen"]');
  await expect(page.locator('[data-go="start"]')).toHaveText(/Reprendre/);
  await page.click('[data-go="start"]');
  await page.waitForTimeout(1500);
  expect(await page.evaluate(() => window.__T.S().pieces)).toBeGreaterThanOrEqual(during.pieces);
});

test('compte : code, pseudo, parties, classement, profil, suppression', async ({ page, context }) => {
  const fake = await online(context);
  await page.goto('/');
  await expect(page.locator('#hlSprint')).toContainText('Lina');

  // connexion par code
  await page.click('#navMe');
  await page.fill('#aEmail', 'pas-une-adresse');
  await page.click('#fEmail button[type=submit]');
  await expect(page.locator('#aMsg')).not.toBeEmpty();
  await page.fill('#aEmail', 'moi@exemple.fr');
  await page.click('#fEmail button[type=submit]');
  await page.fill('#aCode', '000000');
  await page.click('#fCode button[type=submit]');
  await expect(page.locator('#aMsg')).toContainText(/code/i);
  await page.fill('#aCode', '123456');
  await page.click('#fCode button[type=submit]');

  // pseudo : trop court, déjà pris, puis accepté
  await page.fill('#uName', 'ab');
  await page.click('#fUser button[type=submit]');
  await expect(page.locator('#uMsg')).not.toBeEmpty();
  await page.fill('#uName', 'lina');
  await page.click('#fUser button[type=submit]');
  await expect(page.locator('#uMsg')).toContainText(/pris/i);
  await page.fill('#uName', 'Moi_42');
  await page.click('#fUser button[type=submit]');
  await expect(page.locator('#navName')).toHaveText('Moi_42');

  // 40 lignes en 0:48,21 : 2e sur 4, titre Vétéran
  await page.click('a[data-nav="sprint"]');
  await page.evaluate(() => window.__T.finishSprint());
  await expect(page.locator('#resOnline')).toContainText('Enregistré');
  await expect(page.locator('#resOnline')).toContainText('Nouveau titre : Vétéran');

  // Blitz, puis le classement Blitz avec ma ligne
  await page.click('a[data-nav="blitz"]');
  await page.evaluate(() => window.__T.finishBlitz());
  await expect(page.locator('#resOnline')).toContainText('Enregistré');
  await page.click('#resOnline a');
  await expect(page).toHaveURL(/\/classement\?mode=blitz$/);
  await expect(page.locator('#lbBody tr.me')).toContainText('Moi_42');

  // profil public d'un autre joueur
  await page.selectOption('#lbMode', 'sprint');
  await page.click('#lbBody a[href="/joueur/Lina"]');
  await expect(page.locator('#playerBody .id-panel')).toContainText('Maître');

  // la session tient au rechargement
  await page.click('#navMe');
  await page.reload();
  await expect(page.locator('#navName')).toHaveText('Moi_42');

  // suppression en deux clics
  await page.click('#pDel');
  await expect(page.locator('#pDelMsg')).not.toBeEmpty();
  await page.click('#pDel');
  await expect.poll(() => fake.profiles.map((p) => p.username)).not.toContain('Moi_42');
});

test('langue des e-mails : envoyée à la création du compte, mise à jour à la connexion', async ({ browser }) => {
  for (const [locale, email, expected] of [['fr-FR', 'nouveau@x.fr', 'fr'], ['en-US', 'new@x.fr', 'en']]) {
    const context = await browser.newContext({ locale });
    const fake = await online(context);
    const page = await context.newPage();
    await page.goto('/profil');
    await page.fill('#aEmail', email);
    await page.click('#fEmail button[type=submit]');
    await page.fill('#aCode', '123456');
    await page.click('#fCode button[type=submit]');
    await expect.poll(() => fake.users[email] && fake.users[email].meta.lang).toBe(expected);
    expect(fake.bodies.find((b) => b.email === email).data).toEqual({ lang: expected });
    await context.close();
  }
});

test('page inconnue', async ({ page }) => {
  await page.goto('/nimporte');
  await expect(page.locator('#v-404 h1')).toHaveText('Page introuvable');
  await expect(page).toHaveTitle('Page introuvable · Tetrazz');
});

test('téléphone : aucune page ne déborde en largeur', async ({ browser }) => {
  const context = await browser.newContext({ ...devices['iPhone 13'] });
  await online(context);
  const page = await context.newPage();
  for (const path of ['/', '/blitz', '/classement', '/profil', '/joueur/Lina']) {
    await page.goto(path);
    await page.waitForTimeout(400);
    const [scroll, width] = await page.evaluate(() => [document.documentElement.scrollWidth, innerWidth]);
    expect(scroll, path).toBeLessThanOrEqual(width);
  }
  await context.close();
});
