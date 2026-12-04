import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { certifications } from '../src/assets/certifications.js';
import { addChapterDetails, activeRecall, detailedStudy, studyDiagram } from '../src/assets/study-details.js';
import { filterChapters } from '../src/assets/views.js';

const read = file => JSON.parse(readFileSync(new URL('../src/' + file, import.meta.url), 'utf8'));
const meaningful = text => typeof text === 'string' && text.trim().length > 0;
const validKinds = ['flow', 'compare', 'cycle', 'layers'];

for (const profile of Object.values(certifications)) {
  test(`${profile.title} enrichit chaque chapitre sans changer les fiches express ni la banque`, () => {
    const base = read(profile.file);
    const supplement = read(profile.detailsFile);
    const combined = addChapterDetails(base, supplement);
    assert.deepEqual(supplement.chapters.map(({id}) => id), base.chapters.map(({id}) => id));
    assert.deepEqual(combined.chapters.map(({study, ...data}) => data), base.chapters);
    assert.strictEqual(combined.questions, base.questions);
    assert.strictEqual(combined.exam, base.exam);
    const normalizeObjective = reference => reference.replace(/^(AI-|GenAI-)/, '');
    const expectedObjectives = new Set(base.questions.map(({objective}) => normalizeObjective(objective)));
    const studiedObjectives = new Set(supplement.chapters.flatMap(chapter => chapter.sections.flatMap(section =>
      section.refs.filter(reference => /^(?:AI-|GenAI-)[0-9]+[.][0-9]+[.][0-9]+$/.test(reference)).map(normalizeObjective))));
    assert.deepEqual([...expectedObjectives].filter(objective => !studiedObjectives.has(objective)), [],
      'aucun objectif examinable sans section de cours');
    for (const chapter of supplement.chapters) {
      assert.ok(chapter.sections.length >= 2, `chapitre ${chapter.id} : cours`);
      assert.ok(chapter.recall.length >= 2, `chapitre ${chapter.id} : rappels`);
      assert.ok(chapter.sections.some(section => section.diagram), `chapitre ${chapter.id} : schéma`);
      assert.equal(new Set(chapter.sections.map(section => section.title)).size, chapter.sections.length);
      for (const section of chapter.sections) {
        assert.ok([section.title, section.example, section.pitfall].every(meaningful), section.title);
        for (const content of [section.paragraphs, section.points, section.refs]) {
          assert.ok(Array.isArray(content) && content.length && content.every(meaningful), section.title);
        }
        if (section.diagram) {
          const {kind, title, caption, nodes} = section.diagram;
          assert.ok(validKinds.includes(kind));
          assert.ok([title, caption].every(meaningful));
          assert.ok(nodes.length >= 2);
          assert.ok(nodes.every(({label, detail}) => meaningful(label) && meaningful(detail)));
        }
      }
      assert.ok(chapter.recall.every(({question, answer, ref}) => [question, answer, ref].every(meaningful)));
    }
  });
}

test('la recherche inclut les légendes, les nœuds du schéma et les réponses de rappel', () => {
  const genai = read(certifications['ct-genai'].file);
  const study = {
    id: 2,
    sections: [{
      title: 'Cours', paragraphs: ['Contexte'], points: ['Critère'], example: 'Exemple', pitfall: 'Piège', refs: ['2.1'],
      diagram: {kind: 'flow', title: 'Schéma exemple', caption: 'Ancrage inédit', nodes: [{label: 'Delta', detail: 'Étape'}]},
    }],
    recall: [{question: 'Quel repère ?', answer: 'Corrélation fortuite', ref: '2.1'}],
  };
  const data = addChapterDetails(genai, {chapters: [study]});
  assert.deepEqual(filterChapters(data.chapters, 'delta correlation ancrage').map(({id}) => id), [2]);
  assert.ok(data.chapters.find(chapter => chapter.id === 1).study === undefined);
});

test('les schémas sont du texte structuré avec titre et légende, et les rappels restent repliés', () => {
  const diagram = {kind: 'flow', title: 'A < B', caption: '<Repère>', nodes: [
    {label: 'Entrée', detail: '<exemple>'}, {label: 'Sortie', detail: '<résultat>'},
  ]};
  const rendered = studyDiagram(diagram);
  assert.match(rendered, /<figure/);
  assert.match(rendered, /<figcaption[^>]*>.*A &lt; B.*&lt;Repère&gt;/s);
  assert.match(rendered, /<ol[^>]*>.*<li.*Entrée.*&lt;exemple&gt;.*<li.*Sortie/s);
  assert.match(studyDiagram({...diagram, kind:'compare'}), /<ul /);
  assert.match(studyDiagram({...diagram, kind:'cycle'}), /Reprendre le cycle/);
  assert.equal(studyDiagram({...diagram, kind:'arbitraire'}), '');
  const recall = activeRecall({recall:[{question:'Faut-il vérifier ?',answer:'Oui <ici>',ref:'2.2'}]});
  assert.match(recall, /<details class="card study-disclosure study-recall">/);
  assert.match(recall, /<summary><span>Faut-il vérifier/);
  assert.match(recall, /Oui &lt;ici&gt;/);
  assert.equal(detailedStudy(undefined), '');
});
