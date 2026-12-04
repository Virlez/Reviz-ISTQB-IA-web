import { isCorrect, scoreSession } from './engine.js';

export const progressKey = 'reviz-istqb-ia-web:progress:v1';

const isRecord = value => Boolean(value && typeof value === 'object' && !Array.isArray(value));

function isSelection(selection, question, complete = false) {
  return Array.isArray(selection) && selection.length <= question.correct.length &&
    (!complete || selection.length === question.correct.length) &&
    new Set(selection).size === selection.length &&
    selection.every(index => Number.isInteger(index) && index >= 0 && index < question.choices.length);
}

function restoreSession(session, mode, questions) {
  if (!isRecord(session) || !Array.isArray(session.entries) || session.entries.length === 0 ||
      !Number.isInteger(session.position) || session.position < 0 || session.position >= session.entries.length ||
      typeof session.finished !== 'boolean') return null;

  const ids = new Set();
  for (const entry of session.entries) {
    if (!isRecord(entry) || !questions.has(entry.id) || ids.has(entry.id)) return null;
    const { choices } = questions.get(entry.id);
    if (!Array.isArray(entry.order) || entry.order.length !== choices.length ||
        new Set(entry.order).size !== choices.length ||
        !entry.order.every(index => Number.isInteger(index) && index >= 0 && index < choices.length)) return null;
    ids.add(entry.id);
  }

  if (mode === 'examen' && (!Number.isSafeInteger(session.deadline) || session.deadline <= 0)) return null;
  const responses = {};
  const checked = {};
  for (const id of ids) {
    const question = questions.get(id);
    const selection = session.responses?.[id];
    if (isSelection(selection, question)) responses[id] = selection;
    if (mode === 'entrainement' && session.checked?.[id] === true && isSelection(selection, question, true)) {
      checked[id] = true;
    }
  }

  return {
    entries: session.entries, position: session.position, responses, checked,
    deadline: mode === 'examen' ? session.deadline : null,
    finished: session.finished, expired: session.finished && mode === 'examen' && session.expired === true,
  };
}

function isHistoryItem(item) {
  return isRecord(item) && ['entrainement', 'examen'].includes(item.mode) &&
    Number.isSafeInteger(item.date) && item.date >= 0 && !Number.isNaN(new Date(item.date).getTime()) &&
    Number.isSafeInteger(item.points) && item.points >= 0 &&
    Number.isSafeInteger(item.total) && item.total > 0 && item.points <= item.total;
}

export function readProgress(data, raw) {
  let snapshot;
  try {
    snapshot = JSON.parse(raw);
  } catch {
    snapshot = null;
  }
  if (!isRecord(snapshot)) snapshot = {};
  const chapters = new Set(data.chapters.map(chapter => chapter.id));
  const questions = new Map(data.questions.map(question => [question.id, question]));
  const answerIds = new Set([...questions.keys()].map(String));
  const read = Array.isArray(snapshot.read) ? [...new Set(snapshot.read.filter(id => chapters.has(id)))] : [];
  const answers = Object.fromEntries(Object.entries(isRecord(snapshot.answers) ? snapshot.answers : {})
    .filter(([id, right]) => answerIds.has(id) && typeof right === 'boolean'));

  return {
    read, answers,
    history: Array.isArray(snapshot.history) ? snapshot.history.filter(isHistoryItem).slice(0, 30) : [],
    entrainement: restoreSession(snapshot.entrainement, 'entrainement', questions),
    examen: restoreSession(snapshot.examen, 'examen', questions),
  };
}

export function createProgressStore(data, storage = () => window.localStorage, key = progressKey) {
  return {
    load(raw) {
      try {
        return { state: readProgress(data, raw === undefined ? storage().getItem(key) : raw), available: true };
      } catch {
        return { state: readProgress(data, null), available: false };
      }
    },
    save(state) {
      try {
        storage().setItem(key, JSON.stringify(state));
        return true;
      } catch {
        return false;
      }
    },
  };
}

export function isExamDue(session, now = Date.now()) {
  return Boolean(session && !session.finished && session.deadline !== null && now >= session.deadline);
}

export function finishSession(state, mode, questions, { expired = false, now = Date.now() } = {}) {
  const session = state[mode];
  if (!session || session.finished) return false;
  const score = scoreSession(session, questions);
  for (const { id } of session.entries) {
    const question = questions.get(id);
    const selected = session.responses[id] || [];
    if (selected.length === question.correct.length) state.answers[id] = isCorrect(question, selected);
  }
  session.finished = true;
  session.expired = expired;
  state.history.unshift({ mode, date: now, count: session.entries.length, ...score });
  state.history = state.history.slice(0, 30);
  return true;
}
