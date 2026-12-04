import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { certifications, parseRoute, routeHref } from '../src/assets/certifications.js';
import { drawMockQuestions, examFormat } from '../src/assets/engine.js';
import { createProgressStore, progressKey } from '../src/assets/progress.js';

const json = file => JSON.parse(readFileSync(new URL('../src/' + file, import.meta.url), 'utf8'));
const genai = json(certifications['ct-genai'].file);
const cta = json(certifications['ct-ai'].file);

test('les anciens liens CT-AI continuent de fonctionner et les routes GenAI restent séparées', () => {
  assert.deepEqual(parseRoute(''), {id: 'ct-ai', view: 'accueil', argument: ''});
  assert.deepEqual(parseRoute('#fiche/2'), {id: 'ct-ai', view: 'fiche', argument: '2'});
  assert.deepEqual(parseRoute(routeHref('ct-genai', 'session', 'examen')), {
    id: 'ct-genai', view: 'session', argument: 'examen',
  });
});

test('la banque originale couvre chacun des 37 objectifs du syllabus GenAI', () => {
  const chapters = genai.chapters;
  assert.deepEqual(chapters.map(chapter => chapter.id), [1, 2, 3, 4, 5]);
  const codes = chapters.flatMap(chapter => chapter.objectives.map(objective => objective.code));
  assert.equal(new Set(codes).size, 37);
  assert.deepEqual(genai.exam.objectives.map(rule => rule.code), codes);
  assert.equal(new Set(genai.questions.map(question => question.id)).size, 80);
  assert.equal(new Set(genai.questions.map(question => question.prompt)).size, 80);
  for (const chapter of chapters) {
    assert.ok(chapter.topics.length >= 2 && chapter.revisionCards.length >= 2);
    for (const objective of chapter.objectives) {
      assert.match(objective.code, /^GenAI-[1-5][.][0-9]+[.][0-9]+$/);
      assert.equal(objective.code[6], String(chapter.id));
      const questions = genai.questions.filter(question => question.objective === objective.code);
      const quota = genai.exam.objectives.find(rule => rule.code === objective.code).count;
      assert.ok(questions.length >= quota * 2, objective.code);
      for (const question of questions) {
        assert.match(question.id, /^genai-/);
        assert.equal(question.chapter, chapter.id);
        assert.equal(question.level, objective.level);
        assert.equal(question.points, objective.level === 'K3' ? 2 : 1);
        assert.ok(question.choices.length >= 4 && question.choices.length <= 6);
        assert.equal(new Set(question.choices).size, question.choices.length);
        assert.ok(question.correct.length >= 1 && question.correct.length <= 3);
        assert.equal(new Set(question.correct).size, question.correct.length);
        assert.ok(question.correct.every(index => Number.isInteger(index) && index >= 0 && index < question.choices.length));
        assert.ok(question.explanation.length >= 25);
      }
    }
  }
});

test('la simulation GenAI respecte les quotas officiels, les 46 points et le seuil 30', () => {
  const drawn = drawMockQuestions(genai.questions, genai.exam);
  assert.equal(drawn.length, 40);
  assert.equal(new Set(drawn.map(question => question.id)).size, 40);
  assert.deepEqual(examFormat(genai.exam), { count: 40, points: 46 });
  assert.equal(drawn.reduce((sum, question) => sum + question.points, 0), 46);
  assert.deepEqual([1, 2, 3, 4, 5].map(chapter => drawn.filter(question => question.chapter === chapter).length), [7, 11, 10, 5, 7]);
  assert.deepEqual(['K1', 'K2', 'K3'].map(level => drawn.filter(question => question.level === level).length), [8, 26, 6]);
  const doubled = ['GenAI-1.1.2', 'GenAI-2.1.1', 'GenAI-3.2.2'];
  for (const rule of genai.exam.objectives) {
    assert.equal(drawn.filter(question => question.objective === rule.code && question.level === rule.level).length,
      doubled.includes(rule.code) ? 2 : 1);
  }
  assert.equal(genai.exam.passing, 30);
  assert.equal(genai.exam.minutes, 60);
  assert.equal(genai.exam.extendedMinutes, 75);
  const incomplete = genai.questions.filter(question => question.objective !== 'GenAI-1.1.2');
  assert.throws(() => drawMockQuestions(incomplete, genai.exam), /GenAI-1.1.2/);
});

test('deux tirages opposés renouvellent les questions de chaque objectif sans varier leurs quotas', () => {
  const low = drawMockQuestions(genai.questions, genai.exam, () => 0);
  const high = drawMockQuestions(genai.questions, genai.exam, () => 0.99999);
  for (const {code, count} of genai.exam.objectives) {
    const idsFor = draw => draw.filter(question => question.objective === code).map(question => question.id).sort();
    assert.equal(idsFor(low).length, count, code);
    assert.equal(idsFor(high).length, count, code);
    assert.notDeepEqual(idsFor(low), idsFor(high), code);
  }
  for (const draw of [low, high]) {
    assert.equal(new Set(draw.map(question => question.id)).size, 40);
    assert.equal(draw.reduce((sum, question) => sum + question.points, 0), 46);
  }
});

test('les ressources officielles et le quiz original sont distincts et les liens ouvrent en HTTPS', () => {
  assert.deepEqual(genai.resources.map(resource => resource.kind), ['syllabus', 'exam-questions', 'exam-answers', 'astqb-questions', 'astqb-answers', 'blueprint']);
  for (const {url} of genai.resources) assert.equal(new URL(url).protocol, 'https:');
  assert.match(genai.syllabusUrl, /CT-GenAI-Syllabus-v1[.]1-FR[.]pdf$/);
});

test('les progressions des deux parcours ne se remplacent pas et CT-AI garde sa clé historique', () => {
  const values = new Map([[progressKey, '{"read":[1]}']]);
  const storage = () => ({ getItem: key => values.get(key), setItem: (key, value) => values.set(key, value) });
  const ai = createProgressStore(cta, storage, certifications['ct-ai'].storageKey);
  const gen = createProgressStore(genai, storage, certifications['ct-genai'].storageKey);
  assert.deepEqual(ai.load().state.read, [1]);
  assert.deepEqual(gen.load().state.read, []);
  const id = genai.questions[0].id;
  assert.equal(gen.save({...gen.load().state, read: [2], answers: {[id]: true}}), true);
  assert.deepEqual(ai.load().state.read, [1]);
  assert.deepEqual(gen.load().state.read, [2]);
  assert.deepEqual(gen.load().state.answers, {[id]: true});
});
