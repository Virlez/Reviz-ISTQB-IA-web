import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

const inspect = (page, name) => page.getByRole('region', {name, exact: true});

test('situe l’IA de pointe dans l’IA étroite dans le schéma et le rappel du chapitre 1', async ({page}) => {
  await page.setViewportSize({width:320,height:680});
  await page.goto('./#fiches');
  await page.getByRole('searchbox').fill('Frontier AI');
  await page.getByRole('link', {name:/Chapitre 1.*Introduction/}).click();
  await page.evaluate(() => {document.documentElement.style.fontSize = '200%';});
  const narrowAi = page.locator('.ai-capabilities > li').first();
  await expect(narrowAi.getByText('IA étroite (restreinte)', {exact:true})).toBeVisible();
  await expect(narrowAi.getByText('IA de pointe (Frontier AI)', {exact:true})).toBeVisible();
  const lesson = inspect(page, 'Cours détaillé').locator('details').filter({hasText:'Portée, technologies et IA générative'});
  await lesson.locator('summary').click();
  await expect(lesson.getByText(/L’IA de pointe \(Frontier AI\) appartient à l’IA étroite/)).toBeVisible();
  const reminder = inspect(page, 'Rappel actif').locator('details').filter({hasText:'À quelle catégorie appartient l’IA de pointe'});
  await reminder.locator('summary').click();
  await expect(reminder.locator('.study-disclosure-content')).toContainText('sous-ensemble le plus avancé de l’IA étroite');
  const widths = await page.evaluate(() => [document.documentElement.clientWidth, document.documentElement.scrollWidth]);
  expect(widths).toEqual([320, 320]);
});

test('lit un guide GenAI hors connexion, y accède au clavier et révèle un rappel', async ({page, context}) => {
  await page.goto('./#ct-genai/fiche/2');
  const deep = inspect(page, 'Cours détaillé');
  const recall = inspect(page, 'Rappel actif');
  const shortcut = page.getByRole('button', {name: 'Cours détaillé', exact: true});
  await shortcut.focus();
  await page.keyboard.press('Enter');
  await expect(deep.getByRole('heading', {name: 'Cours détaillé'})).toBeFocused();
  const lesson = deep.locator('details').filter({has:page.locator('figure.study-diagram')}).first();
  await expect(lesson).not.toHaveAttribute('open');
  await lesson.locator('summary').click();
  const figure = lesson.locator('figure.study-diagram');
  await expect(figure).toBeVisible();
  await expect(figure.locator('figcaption strong')).not.toBeEmpty();
  await expect(figure.getByRole('listitem').first()).not.toBeEmpty();
  await expect(lesson.getByText('Piège fréquent')).toBeVisible();

  const {violations} = await new AxeBuilder({page}).include('.study-lesson[open]')
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
  expect(violations).toEqual([]);

  const reveal = recall.locator('details').first();
  await expect(reveal.locator('.study-disclosure-content')).toBeHidden();
  await reveal.locator('summary').click();
  await expect(reveal.locator('.study-disclosure-content')).toBeVisible();
  await expect(reveal.getByText('Syllabus :')).toBeVisible();

  await page.getByRole('button', {name: 'Marquer comme lu'}).click();
  await page.waitForFunction(() => Boolean(navigator.serviceWorker.controller));
  await context.setOffline(true);
  await page.reload();
  await expect(page.getByRole('button', {name: 'Chapitre lu'})).toBeVisible();
  await lesson.locator('summary').click();
  await expect(figure).toBeVisible();
});

for (const colorScheme of ['light', 'dark']) {
  test(`les schémas des deux parcours restent lisibles à 200 % sur 320 px en mode ${colorScheme}`, async ({page}) => {
    await page.emulateMedia({colorScheme});
    await page.setViewportSize({width:320,height:680});
    for (const hash of ['#fiche/3', '#ct-genai/fiche/2']) {
      await page.goto('./' + hash);
      await expect(page.locator('html')).toHaveAttribute('data-theme', colorScheme);
      await page.evaluate(() => {document.documentElement.style.fontSize = '200%';});
      if (hash === '#fiche/3') {
        await page.getByText('Matrice de confusion et quatre formules', {exact:true}).click();
        await page.getByRole('button', {name:/Rappel/}).click();
        await expect(page.locator('[data-metric-detail]')).toBeVisible();
      }
      const lesson = inspect(page, 'Cours détaillé').locator('details').filter({has:page.locator('figure.study-diagram')}).first();
      const summary = lesson.locator('summary');
      await summary.focus();
      await page.keyboard.press('Enter');
      const figure = lesson.locator('figure.study-diagram');
      await expect(figure).toBeVisible();
      const dimensions = await figure.evaluate(element => ({
        layoutWidth: document.documentElement.clientWidth, pageWidth: document.documentElement.scrollWidth,
        figure: element.clientWidth, figureContent: element.scrollWidth,
        nodes: [...element.querySelectorAll('.study-diagram-node p, figcaption p')].map(text => ({
          font: parseFloat(getComputedStyle(text).fontSize),
          horizontal: text.scrollWidth - text.clientWidth,
          vertical: text.scrollHeight - text.clientHeight,
        })),
      }));
      expect(dimensions.pageWidth).toBe(dimensions.layoutWidth);
      expect(dimensions.figureContent).toBe(dimensions.figure);
      expect(dimensions.nodes.length).toBeGreaterThanOrEqual(3);
      for (const {font, horizontal, vertical} of dimensions.nodes) {
        expect(font).toBeGreaterThanOrEqual(28);
        expect(horizontal).toBeLessThanOrEqual(1);
        expect(vertical).toBeLessThanOrEqual(1);
      }
      expect((await summary.boundingBox()).height).toBeGreaterThanOrEqual(44);
      const reveal = inspect(page, 'Rappel actif').locator('details').first();
      const recallSummary = reveal.locator('summary');
      expect((await recallSummary.boundingBox()).height).toBeGreaterThanOrEqual(44);
      await recallSummary.focus();
      await page.keyboard.press('Space');
      await expect(reveal.locator('.study-disclosure-content')).toBeVisible();
      await page.getByRole('link', {name: 'Réviser ce chapitre'}).click();
      await expect(page.getByRole('heading', {name:'Quiz corrigé'})).toBeVisible();
    }
  });
}

test('les fiches express et le quiz restent accessibles sans le supplément', async ({page}) => {
  await page.route('**/study-details-ct-genai.json', route => route.abort());
  await page.goto('./#ct-genai/fiche/2');
  await expect(page.getByRole('heading', {name: 'Fiches express'})).toBeVisible();
  await expect(page.getByRole('heading', {name: 'Cours détaillé'})).toHaveCount(0);
  await page.getByRole('link', {name: 'Réviser ce chapitre'}).click();
  await expect(page.getByRole('heading', {name: 'Quiz corrigé'})).toBeVisible();
});

test('aucune fiche ni aucun schéma des 12 chapitres ne déborde sur un téléphone étroit agrandi', async ({page}) => {
  await page.setViewportSize({width:320,height:680});
  for (const colorScheme of ['light', 'dark']) {
    await page.emulateMedia({colorScheme});
    for (const [prefix, count] of [['', 7], ['ct-genai/', 5]]) {
      for (let chapter = 1; chapter <= count; chapter++) {
        const route = prefix + 'fiche/' + chapter;
        await page.goto('./#' + route);
        await expect(page.locator('.page-title .eyebrow')).toHaveText(`Chapitre ${chapter} · Syllabus v${prefix ? '1.1' : '2.0'}`);
        await page.evaluate(() => {document.documentElement.style.fontSize = '200%';});
        const deep = inspect(page, 'Cours détaillé');
        await expect(deep).toBeVisible();
        const results = await deep.evaluate(section => {
          for (const detail of document.querySelectorAll('.study-lesson, .study-recall')) detail.open = true;
          const clipped = [...document.querySelectorAll('.study-disclosure summary, .study-disclosure-content p, .study-points li, .study-diagram-node strong')]
            .filter(element => element.scrollWidth > element.clientWidth + 1 && getComputedStyle(element).display !== 'inline')
            .map(element => element.textContent.trim().slice(0, 60));
          return {
            clipped,
            viewport: document.documentElement.clientWidth, documentWidth: document.documentElement.scrollWidth,
            diagrams: [...section.querySelectorAll('figure')].map(figure => ({
              panel: figure.clientWidth,
              content: figure.scrollWidth,
              readable: [...figure.querySelectorAll('.study-diagram-node p, figcaption p')]
                .every(text => parseFloat(getComputedStyle(text).fontSize) >= 28 && text.scrollHeight <= text.clientHeight + 1),
            })),
          };
        });
        expect(results.clipped, `${colorScheme} / ${route} : texte rogné`).toEqual([]);
        expect(results.viewport).toBe(320);
        expect(results.documentWidth, `${colorScheme} / ${route} : largeur`).toBe(results.viewport);
        expect(results.diagrams.length, `${colorScheme} / ${route} : nombres de schémas`).toBeGreaterThan(0);
        for (const diagram of results.diagrams) {
          expect(diagram.content).toBe(diagram.panel);
          expect(diagram.readable, `${colorScheme} / ${route} : taille du texte`).toBe(true);
        }
      }
    }
  }
});
