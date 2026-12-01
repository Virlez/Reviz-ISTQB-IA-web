import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

const toggle = page => page.getByRole('button', { name: 'Mode sombre' });
const nav = page => page.getByRole('navigation', { name: 'Navigation principale' });
const pageHeading = page => page.getByRole('heading', { level: 1 });
const tags = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'];

async function audit(page, screen) {
  const { violations } = await new AxeBuilder({ page }).withTags(tags).analyze();
  const findings = violations.map(item => ({
    rule: item.id, nodes: item.nodes.map(node => ({ target: node.target, message: node.failureSummary })),
  }));
  expect(findings, screen).toEqual([]);
}

function luminance(hex) {
  return [0.2126, 0.7152, 0.0722].reduce((total, coefficient, index) => {
    const channel = Number.parseInt(hex.slice(1 + index * 2, 3 + index * 2), 16) / 255;
    const linear = channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
    return total + coefficient * linear;
  }, 0);
}

async function checkPalette(page) {
  const thresholds = [
    ['text', 'bg', 4.5], ['text', 'surface', 4.5], ['text', 'surface-raised', 4.5],
    ['muted', 'surface-raised', 4.5], ['subtle', 'surface-inset', 4.5], ['accent', 'surface-inset', 4.5],
    ['accent', 'active-bg', 4.5], ['on-primary', 'primary', 4.5],
    ['green', 'green-bg', 4.5], ['red', 'red-bg', 4.5], ['blue', 'blue-bg', 4.5], ['purple', 'purple-bg', 4.5],
    ['control-border', 'surface', 3], ['control-border', 'bg', 3], ['control-border', 'surface-raised', 3],
    ['focus', 'bg', 3], ['focus', 'surface', 3], ['focus', 'surface-raised', 3], ['focus', 'active-bg', 3],
    ['accent', 'track', 3], ['primary-border', 'surface', 3], ['green-mark', 'surface-inset', 3],
    ['red-mark', 'surface-inset', 3],
  ];
  const tokens = [...new Set(thresholds.flatMap(pair => pair.slice(0, 2)))];
  const colors = await page.evaluate(names => {
    const css = getComputedStyle(document.documentElement);
    return Object.fromEntries(names.map(name => [name, css.getPropertyValue('--' + name).trim()]));
  }, tokens);
  for (const [first, second, minimum] of thresholds) {
    const values = [first, second].map(name => luminance(colors[name])).sort((a, b) => b - a);
    expect((values[0] + 0.05) / (values[1] + 0.05), `${first} / ${second}`).toBeGreaterThanOrEqual(minimum);
  }
}

for (const colorScheme of ['light', 'dark']) {
  test.describe(colorScheme === 'light' ? 'mode clair' : 'mode sombre', () => {
    test.use({ colorScheme });

    test('vérifie la palette et les écrans représentatifs avec axe', async ({ page }) => {
      test.setTimeout(75_000);
      await page.goto('./');
      await expect(pageHeading(page)).toContainText('Révise l’ISTQB');
      await expect(page.locator('html')).toHaveAttribute('data-theme', colorScheme);
      await checkPalette(page);
      await audit(page, 'Accueil');

      await nav(page).getByRole('link', { name: 'Fiches' }).click();
      await expect(pageHeading(page)).toHaveText('Fiches de révision');
      await audit(page, 'Fiches');
      await page.getByRole('link', { name: /Chapitre 3.*Machine learning/ }).click();
      await page.getByText('Matrice de confusion et quatre formules', { exact: true }).click();
      await page.getByRole('button', { name: /Rappel/ }).click();
      await expect(page.locator('[data-matrix-cell="fn"] .matrix-role-label')).toHaveText('Autre terme');
      await expect(page.locator('[data-matrix-cell="vp"] .matrix-role-label')).toHaveText('Numérateur');
      await audit(page, 'Fiche et matrice');

      await page.getByRole('link', { name: 'Réviser ce chapitre' }).click();
      await expect(pageHeading(page)).toHaveText('Quiz corrigé');
      await audit(page, 'Composition du quiz');
      await page.getByLabel('Barème', { exact: true }).selectOption('3');
      await page.getByRole('button', { name: 'Démarrer le quiz' }).click();
      const calculator = page.getByRole('button', { name: 'Calculatrice', exact: true });
      await calculator.focus();
      await page.keyboard.press('Enter');
      await expect(page.getByRole('dialog', { name: 'Calculatrice' })).toBeVisible();
      await audit(page, 'Calculatrice');
      await page.keyboard.press('Escape');
      await expect(calculator).toBeFocused();
      const choices = page.getByRole('checkbox', { checked: false });
      for (let index = 0; index < 3; index++) await choices.first().check();
      await audit(page, 'Réponses sélectionnées');
      await page.getByRole('button', { name: 'Valider la réponse' }).click();
      await expect(page.locator('.choice-state').filter({ hasText: 'Réponse attendue' })).toHaveCount(3);
      await audit(page, 'Corrigé du quiz');
      await page.getByRole('button', { name: 'Voir le bilan' }).click();
      await expect(pageHeading(page)).toHaveText('Ton bilan');
      await audit(page, 'Bilan du quiz');

      await nav(page).getByRole('link', { name: 'Examen' }).click();
      await page.getByRole('button', { name: 'Démarrer l’examen' }).click();
      await page.getByText('Questions · 0/40 complétées').click();
      await audit(page, 'Examen et plan des questions');
      await page.getByRole('button', { name: 'Rendre l’examen' }).click();
      const confirmation = page.getByRole('dialog', { name: /Rendre l’examen/ });
      await expect(confirmation).toHaveAccessibleDescription('Il reste 40 questions incomplètes.');
      await audit(page, 'Confirmation');
      await confirmation.getByRole('button', { name: 'Rendre', exact: true }).click();
      await page.getByRole('link', { name: 'Ma progression' }).click();
      await expect(pageHeading(page)).toHaveText('Ma progression');
      await audit(page, 'Progression');
    });
  });
}

test('suit le système puis conserve le choix explicite et le focus clavier', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.goto('./');
  await expect(toggle(page)).toHaveAttribute('aria-pressed', 'true');
  await page.keyboard.press('Tab');
  const skip = page.getByRole('link', { name: 'Aller au contenu' });
  await expect(skip).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('main')).toBeFocused();

  await page.emulateMedia({ colorScheme: 'light' });
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  await toggle(page).focus();
  await page.keyboard.press('Space');
  await expect(toggle(page)).toBeFocused();
  await expect(toggle(page)).toHaveAttribute('aria-pressed', 'true');
  await expect(toggle(page)).toHaveCSS('outline-style', 'solid');
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');

  await nav(page).getByRole('link', { name: 'Fiches' }).focus();
  await page.keyboard.press('Enter');
  await expect(pageHeading(page)).toBeFocused();
  await expect(page).toHaveTitle('Réviz · Fiches de révision');
});
