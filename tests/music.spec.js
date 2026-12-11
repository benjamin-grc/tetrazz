// La musique : la série de lignes monte la gamme et enrichit l'accord, les grosses attaques jouent
// leur accord de référence. On lit le nom affiché sous le piano, calé sur le swing.
import { test, expect } from '@playwright/test';

async function start(page) {
  await page.goto('/blitz');
  await page.click('[data-go="start"]');
  await page.waitForTimeout(1500);
}

test('dix simples d’affilée : Do, Ré, puis les accords qui s’enrichissent', async ({ page }) => {
  await start(page);
  const expected = ['Do', 'Ré', 'Mi m7', 'Fa maj7', 'Sol 9', 'La m11', 'Si ø11', 'Do maj13', 'Ré m13', 'Mi m11'];
  for (let n = 0; n < 10; n++) {
    await page.evaluate((k) => window.__T.clear(k, 'single'), n);
    await expect(page.locator('#chN')).toHaveText(expected[n]);
    await expect(page.locator('#chD')).toHaveText(`${n + 1} / 10`);
    // aucune note ne frotte à un demi-ton, même à l'octave
    const notes = await page.evaluate(() => window.__T.pv());
    for (const a of notes) for (const b of notes) expect([1, 13]).not.toContain(b - a);
  }
});

test('les grosses attaques jouent leur accord de référence complet', async ({ page }) => {
  await start(page);
  for (const [key, name, label] of [['quad', 'Sol 13', 'Quadruple'], ['tsd', 'Mi♭ maj13', 'T-spin double'], ['tst', 'La♭ maj13♯11', 'T-spin triple']]) {
    await page.evaluate((k) => window.__T.clear(0, k), key);
    await expect(page.locator('#chN')).toHaveText(name);
    await expect(page.locator('#chD')).toHaveText(label);
  }
});
