import { expect, test } from '@playwright/test';

const layouts = [
  { title: 'ordinateur', viewport: { width: 1440, height: 900 }, sidebar: true },
  { title: 'tablette portrait', viewport: { width: 768, height: 1024 }, touch: true },
  { title: 'tablette paysage', viewport: { width: 1024, height: 768 }, sidebar: true, touch: true },
  { title: 'téléphone étroit', viewport: { width: 320, height: 568 }, touch: true },
  { title: 'téléphone paysage', viewport: { width: 915, height: 412 }, touch: true },
];

async function expectNoOverflow(page) {
  const size = await page.evaluate(() => ({
    width: document.documentElement.clientWidth, content: document.documentElement.scrollWidth,
  }));
  expect(size.content, 'Largeur de défilement du document').toBe(size.width);
}

async function startWeightedQuiz(page) {
  await page.goto('./#entrainement/3');
  await page.getByLabel('Barème', { exact: true }).selectOption('3');
  await page.getByRole('button', { name: 'Démarrer le quiz' }).click();
  await expect(page.getByText('Sélectionne trois réponses.')).toBeVisible();
}

for (const { title, viewport, sidebar = false, touch = false } of layouts) {
  test.describe(title, () => {
    test.use({ viewport, hasTouch: touch, isMobile: touch });

    test('garde la navigation et les commandes des écrans dans la largeur disponible', async ({ page }) => {
      await page.goto('./');
      const navigation = page.getByRole('navigation', { name: 'Navigation principale' });
      await expect(navigation.getByRole('link')).toHaveCount(4);
      const positions = await navigation.getByRole('link').evaluateAll(links => links.map(
        link => Math.round(link.getBoundingClientRect().top)
      ));
      expect(new Set(positions).size, 'Disposition des quatre onglets').toBe(sidebar ? 4 : 1);
      await expectNoOverflow(page);

      await startWeightedQuiz(page);
      await expectNoOverflow(page);
      const choices = page.locator('.choice');
      await expect(choices).toHaveCount(6);
      for (const index of [0, 1, 2]) await choices.nth(index).click();
      await page.getByRole('button', { name: 'Valider la réponse' }).click();
      await page.getByRole('button', { name: 'Voir le bilan' }).click();
      await expect(page.getByRole('heading', { name: 'Ton bilan' })).toBeVisible();
      await expectNoOverflow(page);

      await navigation.getByRole('link', { name: 'Examen' }).click();
      await page.getByRole('button', { name: 'Démarrer l’examen' }).click();
      await expect(page.getByRole('timer', { name: 'Temps restant' })).toBeVisible();
      await page.getByText('Questions · 0/40 complétées').click();
      await page.getByRole('button', { name: 'Question 40', exact: true }).click();
      await expect(page.getByText('Question 40 sur 40')).toBeVisible();
      await expectNoOverflow(page);
      await page.getByRole('button', { name: 'Rendre l’examen' }).click();
      const confirmation = page.getByRole('dialog', { name: /Rendre l’examen/ });
      await confirmation.getByRole('button', { name: 'Annuler' }).click();
      await expect(confirmation).toBeHidden();

      await page.goto('./#fiche/3');
      await page.getByText('Matrice de confusion et quatre formules', { exact: true }).click();
      await page.getByRole('button', { name: /Score F1/ }).click();
      await expect(page.locator('[data-metric-detail]')).toContainText('69,2');
      await expectNoOverflow(page);
      await page.getByRole('link', { name: 'Ma progression' }).click();
      await expect(page.getByRole('heading', { name: 'Ma progression' })).toBeVisible();
      await expectNoOverflow(page);
    });
  });
}

test.describe('paysage court', () => {
  test.use({ viewport: { width: 667, height: 320 }, hasTouch: true, isMobile: true });

  test('affiche les vingt touches malgré une encoche et une expression longue', async ({ page }) => {
    await startWeightedQuiz(page);
    await page.evaluate(() => {
      // Encoches simulées en paysage, absentes du viewport Chromium de test.
      const style = document.documentElement.style;
      style.setProperty('--safe-left', '44px');
      style.setProperty('--safe-right', '44px');
      style.setProperty('--safe-bottom', '21px');
    });
    const firstTab = page.getByRole('navigation').getByRole('link').first();
    expect((await firstTab.boundingBox()).x).toBeGreaterThanOrEqual(44);
    await page.getByRole('button', { name: 'Calculatrice', exact: true }).click();
    const dialog = page.getByRole('dialog', { name: 'Calculatrice' });
    const keys = dialog.getByRole('group', { name: 'Clavier de calcul' }).getByRole('button');
    await expect(keys).toHaveCount(20);
    const allKeysReachable = async () => {
      const area = await dialog.boundingBox();
      for (const key of await keys.all()) {
        const box = await key.boundingBox();
        expect(box.height).toBeGreaterThanOrEqual(44);
        expect(box.y + box.height).toBeLessThanOrEqual(Math.min(320, area.y + area.height));
      }
    };
    await allKeysReachable();
    const close = dialog.getByRole('button', { name: 'Fermer la calculatrice' });
    const display = dialog.getByLabel('Calcul en cours');
    const longExpression = '1+'.repeat(56) + '1';
    await page.keyboard.type(longExpression);
    await expect(display).toHaveText(longExpression);
    await allKeysReachable();
    await dialog.getByRole('button', { name: 'Calculer le résultat' }).click();
    await expect(display).toHaveText('57');
    await page.setViewportSize({ width: 375, height: 667 });
    await page.evaluate(() => {
      document.documentElement.style.removeProperty('--safe-left');
      document.documentElement.style.removeProperty('--safe-right');
    });
    await expect(display).toHaveText('57');
    await close.click();
    await expect(dialog).toBeHidden();
  });
});

test.describe('téléphone avec texte agrandi', () => {
  test.use({ viewport: { width: 320, height: 568 }, hasTouch: true, isMobile: true });

  test('garde le texte à 200 % et les contrôles accessibles sans défilement horizontal', async ({ page }) => {
    await page.goto('./#fiche/3');
    await page.evaluate(() => { document.documentElement.style.fontSize = '200%'; });
    await page.getByText('Matrice de confusion et quatre formules', { exact: true }).click();
    await page.getByRole('button', { name: /Rappel/ }).click();
    await expectNoOverflow(page);
    const nav = page.getByRole('navigation', { name: 'Navigation principale' });
    for (const link of await nav.getByRole('link').all()) {
      const box = await link.boundingBox();
      expect(box.height).toBeGreaterThanOrEqual(44);
      expect(box.x + box.width).toBeLessThanOrEqual(320);
    }
    await page.getByRole('button', { name: 'Marquer comme lu' }).click();
    await expect(page.getByRole('button', { name: 'Chapitre lu' })).toBeVisible();
  });
});
