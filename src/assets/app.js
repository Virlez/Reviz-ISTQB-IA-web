import { icon } from './icons.js';
import { createProgressStore, finishSession, isExamDue } from './progress.js';
import { certifications, parseRoute, routeHref } from './certifications.js';
import { mountCalculator } from './calculator.js';
import { addChapterDetails } from './study-details.js';
import { selectConfusionMetric } from './study-visuals.js';
import { shuffle, practiceQuestions, drawPracticeQuestions, drawMockQuestions, makeSession, isCorrect, scoreSession } from './engine.js';
import {
  navigation, dashboard, fiches, fiche, filterChapters, fichesResults, countOptions, practiceSetup,
  mockSetup, examMetrics, sessionView, resultView, correctionList, progressView,
} from './views.js';

const screen = document.querySelector('#screen');
const nav = document.querySelector('.navigation');
const progressLink = document.querySelector('.progress-link');
const backButton = document.querySelector('.back-button');
const wordmark = document.querySelector('.wordmark');
const trackLink = document.querySelector('.track-link');
const storageStatus = document.querySelector('#storage-status');
const dialog = document.querySelector('#confirmation');

document.querySelector('.skip-link').addEventListener('click', event => {
  event.preventDefault();
  screen.focus();
});

async function loadCertification(profile) {
  try {
    const response = await fetch(new URL(`../${profile.file}`, import.meta.url));
    if (!response.ok) throw new Error(`Contenu indisponible (${response.status})`);
    const baseData = await response.json();
    let data = baseData;
    try {
      const supplement = await fetch(new URL(`../${profile.detailsFile}`, import.meta.url));
      if (!supplement.ok) throw new Error(`Détail indisponible (${supplement.status})`);
      data = addChapterDetails(baseData, await supplement.json());
    } catch (error) {
      console.warn(`Les cours détaillés ${profile.title} n’ont pas pu être chargés.`, error);
    }
    for (const url of [data.officialUrl, data.syllabusUrl, ...(data.resources ?? []).map(resource => resource.url)]) {
      if (url !== undefined && new URL(url).protocol !== 'https:') throw new Error('Lien de ressource invalide');
    }
    const storage = createProgressStore(data, undefined, profile.storageKey);
    return {
      data, storage,
      questionsById: new Map(data.questions.map(question => [question.id, question])),
      chaptersById: new Map(data.chapters.map(chapter => [chapter.id, chapter])),
    };
  } catch (error) {
    console.error(`Impossible de charger ${profile.title}.`, error);
    return null;
  }
}

async function boot() {
  const entries = await Promise.all(Object.values(certifications).map(async profile =>
    [profile.id, await loadCertification(profile)]));
  run(Object.fromEntries(entries));
}

function run(packs) {
  let profile, data, storage, state, saved, questionsById, chaptersById;
  const calculator = mountCalculator(document.querySelector('#calculator'));
  const calculatorClock = document.querySelector('#calculator-clock');
  let search = '';
  let mapOpen = false;
  let onlyMistakes = false;
  let onConfirm;

  function activateCertification(id) {
    if (profile?.id === id) return;
    profile = certifications[id];
    ({data, storage, questionsById, chaptersById} = packs[id] ?? {});
    const loaded = storage?.load();
    state = loaded?.state;
    saved = Boolean(loaded?.available);
    search = '';
    showStorageStatus(!data || saved);
  }

  function showStorageStatus(available) {
    storageStatus.hidden = available;
    storageStatus.textContent = available ? '' : 'La progression ne peut pas être enregistrée dans ce navigateur.';
  }

  function save() {
    saved = storage.save(state);
    showStorageStatus(saved);
  }

  function currentRoute() {
    return parseRoute(location.hash);
  }

  function go(view, argument) {
    const href = routeHref(profile.id, view, argument);
    if (location.hash !== href) location.hash = href;
  }

  function activeMode({view, argument} = currentRoute()) {
    if (view !== 'session' && view !== 'bilan') return '';
    return argument === 'entrainement' || argument === 'examen' ? argument : '';
  }

  function back() {
    if (calculator.close()) return true;
    if (dialog.open) {
      dialog.close('cancel');
      return true;
    }
    const route = currentRoute();
    if (route.view === 'accueil') return false;
    go(activeMode(route) || (route.view === 'fiche' ? 'fiches' : 'accueil'));
    return true;
  }

  function drawNavigation(route) {
    const section = activeMode(route) || (route.view === 'fiche' ? 'fiches' : route.view);
    nav.innerHTML = `<span class="nav-caption">Révision ${profile.title}</span>${navigation.map(([id, pictogram, label]) =>
      `<a class="nav-link" href="${routeHref(profile.id, id)}"${section === id ? ' aria-current="page"' : ''}>
      <span class="nav-icon">${icon(pictogram, 20)}</span><span>${label}</span></a>`).join('')}`;
    const alternate = certifications[profile.id === 'ct-ai' ? 'ct-genai' : 'ct-ai'];
    trackLink.href = routeHref(alternate.id);
    trackLink.setAttribute('aria-label', `Passer au ${alternate.title}`);
    trackLink.title = `Passer au ${alternate.title}`;
    trackLink.innerHTML = `${icon('layers', 18)}<span>${alternate.title}</span>`;
    trackLink.hidden = false;
    wordmark.href = routeHref(profile.id);
    progressLink.href = routeHref(profile.id, 'progression');
    progressLink.innerHTML = `${icon('chart', 19)}<span>Ma progression</span>`;
    progressLink.toggleAttribute('aria-current', route.view === 'progression');
    if (route.view === 'progression') progressLink.setAttribute('aria-current', 'page');
    backButton.hidden = route.view === 'accueil';
  }

  function render({resetScroll = false, focus = null} = {}) {
    const route = currentRoute();
    drawNavigation(route);
    if (!data) {
      document.title = `Réviz · ${profile.title}`;
      screen.innerHTML = `<div class="page card empty-card"><h1>${profile.title} est indisponible</h1>
        <p class="muted">Le contenu de révision n’a pas pu être chargé.</p>
        <button class="button secondary" type="button" data-action="reload-pack">Réessayer</button></div>`;
      if (focus) screen.focus();
      return;
    }
    const mode = activeMode(route);
    const session = state[mode];
    const chapter = chaptersById.get(Number(route.argument));
    let html;
    switch (route.view) {
      case 'accueil': html = dashboard(data, state, profile); break;
      case 'fiches': html = fiches(data, state, profile, search); break;
      case 'fiche': html = chapter ? fiche(chapter, state, data, profile) : fiches(data, state, profile, search); break;
      case 'entrainement': html = practiceSetup(data, state, chapter?.id, profile); break;
      case 'examen': html = mockSetup(data, state, profile); break;
      case 'progression': html = progressView(data, state, profile); break;
      case 'session':
        if (!session || session.finished) {
          go(session?.finished ? 'bilan' : mode || 'accueil', session?.finished ? mode : '');
          return;
        }
        html = sessionView(session, mode, questionsById, mapOpen, profile.id);
        break;
      case 'bilan':
        if (!session?.finished) {
          go(mode || 'accueil');
          return;
        }
        html = resultView(session, mode, data, questionsById, onlyMistakes, profile.id);
        break;
      default: html = dashboard(data, state, profile);
    }
    screen.innerHTML = html;
    const heading = screen.querySelector('h1');
    const title = route.view === 'accueil' ? `ISTQB® ${profile.title}` : session && route.view === 'session'
      ? `${mode === 'examen' ? 'Examen' : 'Quiz'} · Question ${session.position + 1} sur ${session.entries.length}`
      : heading?.textContent || `ISTQB® ${profile.title}`;
    document.title = `Réviz · ${title}`;
    if (route.view === 'session') syncChoices();
    updateTimer();
    if (resetScroll) window.scrollTo(0, 0);
    if (focus) {
      const target = focus === 'heading' ? heading || screen : screen.querySelector(focus);
      if (focus === 'heading') target.tabIndex = -1;
      target?.focus({preventScroll: focus !== '#feedback'});
    }
  }

  function confirm(title, message, label, callback) {
    document.querySelector('#confirmation-title').textContent = title;
    document.querySelector('#confirmation-message').textContent = message;
    document.querySelector('#confirmation-submit').textContent = label;
    dialog.returnValue = 'cancel';
    onConfirm = callback;
    dialog.showModal();
  }

  dialog.addEventListener('click', event => {
    const choice = event.target.closest('[data-dialog]');
    if (choice) dialog.close(choice.dataset.dialog);
  });

  dialog.addEventListener('close', () => {
    const callback = onConfirm;
    onConfirm = null;
    if (dialog.returnValue === 'confirm') callback?.();
  });

  function start(mode, questions, minutes = null) {
    const begin = () => {
      state[mode] = makeSession(questions, minutes);
      save();
      go('session', mode);
    };
    if (state[mode] && !state[mode].finished) {
      confirm('Remplacer la session en cours ?', 'Tes réponses dans la session actuelle seront perdues.', 'Remplacer', begin);
    } else {
      begin();
    }
  }

  function finish(mode, expired = false) {
    if (mode === 'examen' && saved) {
      const current = state.examen;
      const latest = storage.load();
      if (latest.available) {
        state = latest.state;
        if (state.examen?.deadline !== current?.deadline || state.examen?.finished) {
          calculator.close();
          if (dialog.open) dialog.close('cancel');
          render();
          return;
        }
      }
    }
    if (!finishSession(state, mode, questionsById, {expired})) return;
    save();
    const route = currentRoute();
    if (route.view === 'session' && activeMode(route) === mode) {
      calculator.close();
      if (dialog.open) dialog.close('cancel');
      go('bilan', mode);
    } else if (mode === route.view || route.view === 'progression') {
      render();
    }
  }

  function expireExam() {
    if (!isExamDue(state?.examen)) return false;
    finish('examen', true);
    return true;
  }

  function updateTimer() {
    const clock = screen.querySelector('#clock');
    if (!clock) return;
    const seconds = Math.max(0, Math.ceil((state.examen.deadline - Date.now()) / 1000));
    const text = Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0');
    for (const output of [clock, calculatorClock]) {
      if (output.textContent !== text) output.textContent = text;
      output.parentElement.classList.toggle('urgent', seconds <= 300);
    }
  }

  function tick() {
    if (!expireExam()) updateTimer();
  }

  function syncChoices() {
    const route = currentRoute();
    if (route.view !== 'session') return;
    const mode = activeMode(route);
    const session = state[mode];
    if (!session || session.finished) return;
    const {id} = session.entries[session.position];
    const question = questionsById.get(id);
    if (session.checked[id]) return;
    const selected = session.responses[id] || [];
    for (const input of screen.querySelectorAll('[name="answer"]')) {
      input.checked = selected.includes(Number(input.value));
      input.closest('label').classList.toggle('selected', input.checked);
      input.disabled = question.correct.length > 1 && !input.checked && selected.length === question.correct.length;
    }
    const validate = screen.querySelector('[data-action="check-answer"]');
    if (validate) validate.disabled = selected.length !== question.correct.length;
    if (mode !== 'examen') return;

    const {answered} = scoreSession(session, questionsById);
    screen.querySelector('progress').value = answered;
    screen.querySelector('#question-map-summary').textContent =
      `Questions · ${answered}/${session.entries.length} complétées`;
    const mapButton = screen.querySelector('[aria-current="step"]');
    const full = selected.length === question.correct.length;
    mapButton.classList.toggle('answered', full);
    mapButton.querySelector('.question-status').hidden = !full;
    mapButton.setAttribute('aria-label',
      `Question ${session.position + 1}${full ? ', réponse enregistrée' : ''}`);
  }

  function moveTo(session, position) {
    if (position < 0 || position >= session.entries.length) return;
    calculator.reset();
    mapOpen = Boolean(screen.querySelector('.jump-panel')?.open);
    session.position = position;
    save();
    render({resetScroll: true, focus: 'heading'});
  }

  function practicePool(points) {
    const chapter = Number(screen.querySelector('#practice-chapter').value);
    const set = screen.querySelector('#practice-set')?.value;
    const level = screen.querySelector('#practice-level')?.value;
    return practiceQuestions(data.questions, chapter, set, points).filter(question => !level || level === question.level);
  }

  document.addEventListener('click', event => {
    const button = event.target.closest('button[data-action]');
    if (!button || button.disabled) return;
    const action = button.dataset.action;
    const route = currentRoute();
    const mode = activeMode(route);
    const session = state?.[mode];

    switch (action) {
      case 'back': back(); break;
      case 'reload-pack': location.reload(); break;
      case 'jump-study': {
        const heading = document.getElementById(button.dataset.section);
        heading?.focus({preventScroll: true});
        heading?.scrollIntoView({block: 'start'});
        break;
      }
      case 'open-calculator':
        if (mode === 'examen' && expireExam()) break;
        calculator.open(mode === 'examen');
        updateTimer();
        break;
      case 'read': {
        const id = Number(route.argument);
        const read = state.read.includes(id);
        state.read = read ? state.read.filter(item => item !== id) : [...state.read, id];
        save();
        render({focus: '[data-action="read"]'});
        break;
      }
      case 'start-practice': {
        const count = Number(screen.querySelector('#practice-count').value);
        const points = Number(screen.querySelector('#practice-points').value);
        start('entrainement', drawPracticeQuestions(practicePool(points), count));
        break;
      }
      case 'start-mock': {
        const minutes = document.querySelector('#extra-time').checked ? data.exam.extendedMinutes : data.exam.minutes;
        start('examen', drawMockQuestions(data.questions, data.exam), minutes);
        break;
      }
      case 'check-answer': {
        if (mode !== 'entrainement' || !session || session.finished) break;
        const {id} = session.entries[session.position];
        const selected = session.responses[id] || [];
        const question = questionsById.get(id);
        if (session.checked[id] || selected.length !== question.correct.length) break;
        session.checked[id] = true;
        state.answers[id] = isCorrect(question, selected);
        save();
        render({focus: '#feedback'});
        break;
      }
      case 'next-question':
      case 'previous-question':
      case 'jump':
        if (!session || session.finished || (mode === 'examen' && expireExam())) break;
        if (mode === 'entrainement' && !session.checked[session.entries[session.position].id]) break;
        if (action === 'next-question' && session.position === session.entries.length - 1) {
          if (mode === 'entrainement') finish(mode);
          break;
        }
        moveTo(session, action === 'jump' ? Number(button.dataset.index) :
          session.position + (action === 'next-question' ? 1 : -1));
        break;
      case 'finish-mock': {
        if (mode !== 'examen' || !session || session.finished || expireExam()) break;
        const {answered} = scoreSession(session, questionsById);
        const remaining = session.entries.length - answered;
        const message = remaining === 0 ? 'Tu as répondu à toutes les questions.' : remaining === 1
          ? 'Il reste une question incomplète.'
          : `Il reste ${remaining} questions incomplètes.`;
        confirm('Rendre l’examen ?', message, 'Rendre', () => {
          if (!expireExam()) finish('examen');
        });
        break;
      }
      case 'retry-missed': {
        if (!session?.finished) break;
        const missed = session.entries.map(({id}) => questionsById.get(id))
          .filter(question => !isCorrect(question, session.responses[question.id] || []));
        if (missed.length) start('entrainement', shuffle(missed));
        break;
      }
    }
  });

  screen.addEventListener('click', event => {
    const metric = event.target.closest('button[data-matrix-metric]');
    if (metric) selectConfusionMetric(metric.closest('[data-confusion-matrix]'), metric.dataset.matrixMetric);
  });

  screen.addEventListener('input', event => {
    if (event.target.id !== 'chapter-search') return;
    search = event.target.value;
    const filtered = filterChapters(data.chapters, search);
    screen.querySelector('#chapter-search-results').innerHTML = fichesResults(filtered, state.read, profile.id);
  });

  screen.addEventListener('change', event => {
    const input = event.target;
    if (['practice-chapter', 'practice-set', 'practice-points', 'practice-level'].includes(input.id)) {
      if (input.id === 'practice-set') {
        const chapterControl = screen.querySelector('#practice-chapter');
        const series = practiceQuestions(data.questions, 0, input.value);
        const chapters = new Set(series.map(question => question.chapter));
        for (const option of chapterControl.options) {
          option.disabled = option.value !== '0' && !chapters.has(Number(option.value));
        }
        if (chapterControl.selectedOptions[0].disabled) chapterControl.value = '0';
      }
      const levelControl = screen.querySelector('#practice-level');
      if (levelControl && input !== levelControl) {
        const chapter = Number(screen.querySelector('#practice-chapter').value);
        const levels = new Set(practiceQuestions(data.questions, chapter).map(question => question.level));
        for (const option of levelControl.options) {
          option.disabled = Boolean(option.value) && !levels.has(option.value);
        }
        if (levelControl.selectedOptions[0].disabled) levelControl.value = '';
      }
      const pointsControl = screen.querySelector('#practice-points');
      if (input !== pointsControl) {
        const availablePoints = new Set(practicePool().map(question => question.points));
        for (const option of pointsControl.options) {
          option.disabled = option.value !== '0' && !availablePoints.has(Number(option.value));
        }
        if (pointsControl.selectedOptions[0].disabled) pointsControl.value = '0';
      }
      const available = practicePool(Number(pointsControl.value)).length;
      const lengthControl = screen.querySelector('#practice-count');
      lengthControl.innerHTML = countOptions(available, Number(lengthControl.value));
      lengthControl.disabled = available === 0;
      screen.querySelector('[data-action="start-practice"]').disabled = available === 0;
    } else if (input.id === 'extra-time') {
      screen.querySelector('#mock-metrics').innerHTML =
        examMetrics(data.exam, input.checked ? data.exam.extendedMinutes : data.exam.minutes);
    } else if (input.id === 'only-mistakes') {
      onlyMistakes = input.checked;
      const session = state[activeMode()];
      screen.querySelector('#correction-list').innerHTML = correctionList(session, questionsById, onlyMistakes, profile.id);
    } else if (input.name === 'answer') {
      const mode = activeMode();
      const session = state[mode];
      if (!session || session.finished || (mode === 'examen' && expireExam())) return;
      const {id} = session.entries[session.position];
      session.responses[id] = [...screen.querySelectorAll('[name="answer"]:checked')].map(item => Number(item.value));
      save();
      syncChoices();
    }
  });

  backButton.innerHTML = icon('back', 23);
  window.addEventListener('storage', event => {
    if (!storage || (event.key !== profile.storageKey && event.key !== null)) return;
    const updated = storage.load();
    if (!updated.available) return;
    if (dialog.open) dialog.close('cancel');
    state = updated.state;
    saved = true;
    showStorageStatus(saved);
    if (!expireExam()) render();
  });
  window.addEventListener('hashchange', () => {
    calculator.close();
    calculator.reset();
    if (dialog.open) dialog.close('cancel');
    mapOpen = false;
    onlyMistakes = false;
    activateCertification(currentRoute().id);
    expireExam();
    render({resetScroll: true, focus: 'heading'});
  });
  document.addEventListener('visibilitychange', tick);
  window.setInterval(tick, 500);
  activateCertification(currentRoute().id);
  expireExam();
  render();
}

boot();

if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register(new URL('../sw.js', import.meta.url)).catch(error => {
    console.warn('Le mode hors connexion n’a pas pu être initialisé.', error);
  });
}
