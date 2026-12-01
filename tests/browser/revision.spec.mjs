import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { progressKey } from '../../src/assets/progress.js';

const { questions } = JSON.parse(readFileSync(new URL('../../src/study-content.json', import.meta.url), 'utf8'));
const byId = new Map(questions.map(question => [question.id, question]));

const nav = page => page.getByRole('navigation', { name: 'Navigation principale' });
const state = page => page.evaluate(key => JSON.parse(localStorage.getItem(key)), progressKey);
const answer = (page, index) => page.locator(`input[name="answer"][value="${index}"]`);

async function startExam(page, extended = false) {
  await page.goto('./#examen');
  await expect(page.getByText('29/44', { exact: true })).toBeVisible();
  await expect(page.getByText('60 min', { exact: true })).toBeVisible();
  if (extended) {
    await page.getByRole('checkbox', { name: /Temps majoré/ }).check();
    await expect(page.getByText('75 min', { exact: true })).toBeVisible();
  }
  await page.getByRole('button', { name: 'Démarrer l’examen' }).click();
  await expect(page.getByText('Question 1 sur 40')).toBeVisible();
}

test('reprend un quiz à trois points et vérifie la division avec la calculatrice', async ({ page }) => {
  await page.goto('./');
  await expect(page.getByRole('heading', { name: /Révise l’ISTQB/ })).toBeVisible();
  await nav(page).getByRole('link', { name: 'Quiz' }).click();
  await page.getByLabel('Chapitre', { exact: true }).selectOption('3');
  await page.getByLabel('Barème', { exact: true }).selectOption('3');
  await expect(page.getByLabel('Nombre de questions')).toHaveValue('1');
  await page.getByRole('button', { name: 'Démarrer le quiz' }).click();
  await expect(page.getByText('Sélectionne trois réponses.')).toBeVisible();
  await page.getByRole('button', { name: 'Calculatrice', exact: true }).click();
  const calculator = page.getByRole('dialog', { name: 'Calculatrice' });
  for (const key of ['1', '8', 'Diviser', '3', '0', 'Calculer le résultat']) {
    await calculator.getByRole('button', { name: key, exact: true }).click();
  }
  await expect(calculator.getByLabel('Calcul en cours')).toHaveText('0,6');
  await calculator.getByRole('button', { name: 'Fermer la calculatrice' }).click();

  const { entrainement } = await state(page);
  const [first, second, third] = byId.get(entrainement.entries[0].id).correct;
  await answer(page, first).check();
  await expect(page.getByRole('button', { name: 'Valider la réponse' })).toBeDisabled();
  await page.reload();
  await expect(answer(page, first)).toBeChecked();
  await nav(page).getByRole('link', { name: 'Quiz' }).click();
  await page.getByRole('link', { name: 'Reprendre' }).click();
  await answer(page, second).check();
  await answer(page, third).check();
  await page.getByRole('button', { name: 'Valider la réponse' }).click();
  await expect(page.locator('#feedback')).toContainText('3/3 points');
  await page.getByRole('button', { name: 'Voir le bilan' }).click();
  await expect(page.locator('.score')).toHaveText('3/3 points');
  await page.getByRole('link', { name: 'Ma progression' }).click();
  await expect(page.getByText('3/3 points')).toBeVisible();
});

test('reprend et rend un examen après avoir navigué dans le plan des questions', async ({ page }) => {
  await startExam(page, true);
  await expect(page.getByRole('timer', { name: 'Temps restant' })).toHaveText(/75:00|74:[0-5]\d/);
  await page.getByText('Questions · 0/40 complétées').click();
  await page.getByRole('button', { name: 'Question 3', exact: true }).click();
  await expect(page.getByText('Question 3 sur 40')).toBeVisible();
  await page.getByRole('button', { name: 'Précédente' }).click();
  await nav(page).getByRole('link', { name: 'Examen' }).click();
  await page.getByRole('link', { name: 'Reprendre' }).click();
  await expect(page.getByText('Question 2 sur 40')).toBeVisible();
  await page.getByRole('button', { name: 'Rendre l’examen' }).click();
  const confirm = page.getByRole('dialog', { name: 'Rendre l’examen ?' });
  await expect(confirm.getByText('Il reste 40 questions incomplètes.')).toBeVisible();
  await confirm.getByRole('button', { name: 'Rendre', exact: true }).click();
  await expect(page.locator('.score')).toHaveText('0/44 points');
  await expect(page.getByRole('heading', { name: 'Seuil de réussite à travailler' })).toBeVisible();
  await page.getByRole('button', { name: 'Revoir mes erreurs' }).click();
  await expect(page.getByText('Question 1 sur 40')).toBeVisible();
  expect((await state(page)).history).toHaveLength(1);
});

test('recalcule le rappel et conserve le chapitre lu', async ({ page }) => {
  await page.goto('./#fiches');
  await page.getByRole('searchbox', { name: 'Rechercher dans les fiches' }).fill('MÉTRIQUES confusion');
  await page.getByRole('link', { name: /Chapitre 3.*Machine learning/ }).click();
  await page.getByText('Matrice de confusion et quatre formules', { exact: true }).click();
  const recall = page.getByRole('button', { name: /Rappel/ });
  await recall.click();
  await expect(recall).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('[data-metric-detail]')).toContainText(/18 ÷ \(18 \+ 4\) ≈ 81,8/);
  await expect(page.locator('[data-matrix-cell="fn"]')).toHaveAttribute('data-matrix-role', 'denominator');
  await page.getByRole('button', { name: 'Marquer comme lu' }).click();
  await page.reload();
  await expect(page.getByRole('button', { name: 'Chapitre lu' })).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('link', { name: 'Ma progression' }).click();
  await expect(page.getByText('1/7', { exact: true })).toBeVisible();
});

test('rend automatiquement l’examen une fois et ferme la calculatrice à expiration', async ({ page }) => {
  await page.clock.install({ time: new Date('2026-03-01T10:00:00Z') });
  await startExam(page);
  const { examen } = await state(page);
  const position = examen.entries.findIndex(entry => byId.get(entry.id).calculator);
  expect(position).toBeGreaterThanOrEqual(0);
  await page.getByText('Questions · 0/40 complétées').click();
  await page.getByRole('button', { name: `Question ${position + 1}`, exact: true }).click();
  await page.getByRole('button', { name: 'Calculatrice', exact: true }).click();
  const calculator = page.getByRole('dialog', { name: 'Calculatrice' });
  await expect(calculator.getByRole('timer')).toBeVisible();
  await page.clock.fastForward(60 * 60_000);
  await expect(calculator).toBeHidden();
  await expect(page.getByText(/Le temps est écoulé/)).toBeVisible();
  await page.reload();
  await expect(page.locator('.score')).toHaveText('0/44 points');
  expect((await state(page)).history).toHaveLength(1);
});

test('recharge la banque et les écrans hors connexion sous le chemin de Pages', async ({ page, context }) => {
  const pageErrors = [];
  const consoleErrors = [];
  page.on('pageerror', error => pageErrors.push(error.message));
  page.on('console', message => { if (message.type() === 'error') consoleErrors.push(message.text()); });
  await page.goto('./');
  await expect(page.getByText('270 questions avec corrigés')).toBeVisible();
  await expect.poll(() => page.evaluate(() => Boolean(navigator.serviceWorker.controller))).toBe(true);
  await context.setOffline(true);
  await page.reload();
  await nav(page).getByRole('link', { name: 'Fiches' }).click();
  await expect(page.getByRole('searchbox')).toBeVisible();
  await nav(page).getByRole('link', { name: 'Quiz' }).click();
  await page.getByRole('button', { name: 'Démarrer le quiz' }).click();
  await expect(page.getByText('Question 1 sur 10')).toBeVisible();
  expect(pageErrors).toEqual([]);
  expect(consoleErrors).toEqual([]);
});

test('une échéance devenue obsolète laisse intacte la nouvelle tentative', async ({ page }) => {
  await page.clock.install({ time: new Date('2026-03-01T10:00:00Z') });
  await startExam(page);
  // Écriture externe simulée avant la réception de l’événement storage dans cet onglet.
  const nextDeadline = await page.evaluate(key => {
    const snapshot = JSON.parse(localStorage.getItem(key));
    snapshot.examen.deadline += 60 * 60_000;
    snapshot.examen.position = 3;
    localStorage.setItem(key, JSON.stringify(snapshot));
    return snapshot.examen.deadline;
  }, progressKey);
  await page.clock.fastForward(60 * 60_000);
  await expect(page.getByText('Question 4 sur 40')).toBeVisible();
  expect((await state(page)).history).toHaveLength(0);
  expect((await state(page)).examen).toMatchObject({ deadline: nextDeadline, finished: false });
});
