import { expect, test } from '@playwright/test';

const navigation = page => page.getByRole('navigation', { name: 'Navigation principale' });
const switchTo = (page, cert) => page.locator('header').getByRole('link', {name: 'Passer au ' + cert});

test('bascule de parcours sans mélanger chapitres lus et reprend le quiz GenAI', async ({page}) => {
  await page.goto('./#fiche/1');
  await page.getByRole('button', {name: 'Marquer comme lu'}).click();
  await switchTo(page, 'CT-GenAI v1.1').click();
  await expect(page.getByRole('heading', {name: 'Révise l’ISTQB® IA générative.'})).toBeVisible();
  await expect(page.getByRole('link', {name: /Syllabus officiel CT-GenAI v1.1/})).toHaveAttribute('href', /v1[.]1-FR[.]pdf/);
  await expect(page.getByRole('link', {name: /Questions officielles d’exemple/})).toHaveAttribute('href', /download_id=6309/);
  await expect(page.getByRole('link', {name: /Corrigé officiel/})).toHaveAttribute('href', /download_id=6301/);
  await expect(page.getByRole('link', {name: /Questions d’exemple, sujet ASTQB/})).toHaveAttribute('href', /ASTQB-GenAI_Sample-Questions[.]pdf$/);
  await expect(page.getByRole('link', {name: /Corrigé, sujet ASTQB/})).toHaveAttribute('href', /ASTQB-GenAI_Sample-Answers[.]pdf$/);
  await page.getByRole('link', {name: 'Commencer à réviser'}).click();
  await expect(page.getByRole('heading', {name: 'Objectifs d’apprentissage'})).toBeVisible();
  await expect(page.getByText('GenAI-1.1.1 · K1')).toBeVisible();
  await expect(page.getByRole('button', {name: 'Marquer comme lu'})).toBeVisible();
  await page.getByRole('button', {name: 'Marquer comme lu'}).click();
  await page.getByRole('link', {name: 'Réviser ce chapitre'}).click();
  await page.getByLabel('Niveau cognitif').selectOption('K1');
  await expect(page.getByLabel('Nombre de questions')).toHaveValue('2');
  await page.getByRole('button', {name: 'Démarrer le quiz'}).click();
  await expect(page.getByText('Question 1 sur 2')).toBeVisible();
  await page.locator('.choice').first().click();
  await page.reload();
  await expect(page.locator('[name=answer]:checked')).toHaveCount(1);
  await page.getByRole('button', {name: 'Valider la réponse'}).click();
  await expect(page.getByRole('link', {name: /Revoir la fiche · § GenAI-1.1.1/})).toHaveAttribute('href', '#ct-genai/fiche/1');
  await page.getByRole('button', {name: 'Question suivante'}).click();
  await expect(page.getByText('Question 2 sur 2')).toBeVisible();
  await page.locator('.choice').first().click();
  await page.getByRole('button', {name: 'Valider la réponse'}).click();
  await page.getByRole('button', {name: 'Voir le bilan'}).click();
  await expect(page.getByRole('heading', {name: 'Ton bilan'})).toBeVisible();
  await page.getByRole('link', {name: 'Ma progression'}).click();
  await expect(page.getByText('1/5', {exact: true})).toBeVisible();
  await expect(page.getByText('2/80', {exact: true})).toBeVisible();
  await switchTo(page, 'CT-AI v2.0').click();
  await page.getByRole('link', {name: 'Ma progression'}).click();
  await expect(page.getByText('1/7', {exact: true})).toBeVisible();
  await expect(page.getByText('0/270', {exact: true})).toBeVisible();
});

test('démarre et restaure hors connexion le vrai format de simulation GenAI', async ({page, context}) => {
  await page.goto('./#ct-genai/examen');
  await expect(page.getByText('30/46', {exact: true})).toBeVisible();
  await expect(page.getByText(/40 questions parmi 80/)).toBeVisible();
  await expect(page.getByText('60 min', {exact: true})).toBeVisible();
  await page.getByLabel(/Temps majoré/).check();
  await expect(page.getByText('75 min', {exact: true})).toBeVisible();
  await page.getByRole('button', {name: 'Démarrer l’examen'}).click();
  await expect(page.getByText('Question 1 sur 40')).toBeVisible();
  await page.waitForFunction(() => Boolean(navigator.serviceWorker.controller));
  await context.setOffline(true);
  await page.reload();
  await expect(page.getByText('Question 1 sur 40')).toBeVisible();
  await expect(page.getByRole('timer', {name: 'Temps restant'})).toBeVisible();
  await navigation(page).getByRole('link', {name: 'Fiches'}).click();
  await expect(page.getByRole('heading', {name: 'Fiches de révision'})).toBeVisible();
  await expect(page.getByText('0 / 5 chapitres lus', {exact: false})).toBeVisible();
  await switchTo(page, 'CT-AI v2.0').click();
  await expect(page.getByText('270 questions avec corrigés')).toBeVisible();
});

test('le CT-AI reste accessible si le contenu GenAI ne charge pas', async ({page}) => {
  await page.route('**/study-content-genai.json', route => route.abort());
  await page.goto('./');
  await expect(page.getByText('270 questions avec corrigés')).toBeVisible();
  await switchTo(page, 'CT-GenAI v1.1').click();
  await expect(page.getByRole('heading', {name: 'CT-GenAI v1.1 est indisponible'})).toBeVisible();
  await switchTo(page, 'CT-AI v2.0').click();
  await expect(page.getByText('270 questions avec corrigés')).toBeVisible();
});
