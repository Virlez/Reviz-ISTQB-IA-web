import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { makeSession } from '../src/assets/engine.js';
import { createProgressStore, finishSession, isExamDue, progressKey, readProgress } from '../src/assets/progress.js';
import { filterChapters } from '../src/assets/views.js';
import { studyVisual } from '../src/assets/study-visuals.js';

const bank = JSON.parse(readFileSync(new URL('../src/study-content.json', import.meta.url), 'utf8'));
const questions = new Map(bank.questions.map(question => [question.id, question]));
const question = bank.questions.find(item => item.points === 3);
const examQuestion = questions.get(19);

function simulatedStorage() {
  const values = new Map();
  return { getItem: key => values.get(key) ?? null, setItem: (key, value) => values.set(key, value) };
}

test('la banque embarque les 270 questions et le syllabus HTTPS', () => {
  assert.equal(questions.size, 270);
  assert.equal(new URL(bank.officialUrl).protocol, 'https:');
  assert.deepEqual([bank.exam.minutes, bank.exam.extendedMinutes, bank.exam.passing], [60, 75, 29]);
});

test('la progression garde les réponses partielles, l’ordre des choix et les chapitres lus', () => {
  const storage = simulatedStorage();
  const first = createProgressStore(bank, () => storage);
  const state = first.load().state;
  state.read.push(3);
  state.entrainement = makeSession([question, examQuestion]);
  state.entrainement.responses[question.id] = question.correct.slice(0, 1);
  state.entrainement.position = 1;
  state.examen = makeSession([examQuestion], 60, 1234);
  assert.ok(first.save(state));
  const resumed = createProgressStore(bank, () => storage).load().state;
  assert.deepEqual(resumed.read, [3]);
  assert.deepEqual(resumed.entrainement.entries, state.entrainement.entries);
  assert.deepEqual(resumed.entrainement.responses, state.entrainement.responses);
  assert.equal(resumed.entrainement.position, 1);
  assert.equal(resumed.examen.deadline, state.examen.deadline);
});

test('un instantané invalide est isolé en conservant la progression valide', () => {
  const clean = readProgress(bank, '{mal formé');
  assert.deepEqual(clean, { read: [], answers: {}, history: [], entrainement: null, examen: null });
  const practice = makeSession([question]);
  practice.entries[0].order.fill(0);
  const exam = makeSession([examQuestion], 60);
  exam.responses[examQuestion.id] = [examQuestion.choices.length + 1];
  exam.checked[examQuestion.id] = true;
  const snapshot = {
    read: [2, 2, 99], answers: { [question.id]: false, 99999: true },
    history: [{ mode: 'examen', date: 1, total: 44, points: 10 }, { mode: 'examen', date: -1, total: 44, points: 99 }],
    entrainement: practice, examen: exam,
  };
  const actual = readProgress(bank, JSON.stringify(snapshot));
  assert.deepEqual(actual.read, [2]);
  assert.deepEqual(actual.answers, { [question.id]: false });
  assert.equal(actual.entrainement, null);
  assert.deepEqual(actual.examen.responses, {});
  assert.deepEqual(actual.examen.checked, {});
  assert.equal(actual.history.length, 1);
});

test('un échec de stockage laisse lisible le dernier instantané', () => {
  const storage = simulatedStorage();
  storage.setItem(progressKey, '{"read":[1]}');
  const disabled = createProgressStore(bank, () => ({
    getItem: storage.getItem,
    setItem() { throw new Error('Dépassement du quota'); },
  }));
  assert.deepEqual(disabled.load().state.read, [1]);
  assert.equal(disabled.save({ read: [1, 2] }), false);
  assert.deepEqual(disabled.load().state.read, [1]);
  const denied = createProgressStore(bank, () => { throw new Error('Stockage bloqué'); });
  assert.equal(denied.load().available, false);
  assert.deepEqual(denied.load().state.read, []);
});

test('l’examen expire à son échéance et écrit le résultat une seule fois', () => {
  const state = readProgress(bank, null);
  state.examen = makeSession([examQuestion], 75, 1000);
  const deadline = state.examen.deadline;
  state.examen.responses[examQuestion.id] = [...examQuestion.correct];
  assert.equal(isExamDue(state.examen, deadline - 1), false);
  assert.equal(isExamDue(state.examen, deadline), true);
  assert.equal(finishSession(state, 'examen', questions, { expired: true, now: deadline }), true);
  assert.equal(finishSession(state, 'examen', questions, { now: deadline + 1 }), false);
  assert.equal(isExamDue(state.examen, deadline + 1), false);
  assert.equal(state.examen.expired, true);
  assert.equal(state.answers[examQuestion.id], true);
  assert.deepEqual(state.history.map(item => [item.mode, item.date, item.points]), [['examen', deadline, examQuestion.points]]);
});

test('la recherche combine plusieurs mots et ignore la casse et les accents', () => {
  assert.ok(filterChapters(bank.chapters, 'MÉTRIQUES confusion').some(chapter => chapter.id === 3));
  assert.deepEqual(filterChapters(bank.chapters, 'quantification conversion').map(chapter => chapter.id), [7]);
  assert.deepEqual(filterChapters(bank.chapters, '<recherche introuvable>'), []);
});

test('les quatre indicateurs affichent les taux de la matrice de confusion', () => {
  const rendered = studyVisual('confusion-matrix');
  assert.match(rendered, /Exactitude<\/span><strong>84\s%/);
  assert.match(rendered, /Précision<\/span><strong>60\s%/);
  assert.match(rendered, /Rappel<\/span><strong>81,8\s%/);
  assert.match(rendered, /Score F1<\/span><strong>69,2\s%/);
  assert.match(rendered, /18 ÷ \(18 \+ 12\) = <b>60\s%/);
});
