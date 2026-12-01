import { spawnSync } from 'node:child_process';
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const variants = [
  {
    file: 'calculator.js', name: 'Remplacer la division par une multiplication',
    before: ': value / operand', after: ': value * operand',
    test: 'les décimales et les pourcentages permettent de vérifier les métriques',
  },
  {
    file: 'calculator.js', name: 'Ignorer la division par zéro',
    before: "if (operator === '/' && operand === 0) throw new Error('Division par zéro.');", after: '',
    test: 'les calculs invalides produisent des erreurs explicites',
  },
  {
    file: 'calculator.js', name: 'Diviser les pourcentages par dix',
    before: 'value /= 100;', after: 'value /= 10;',
    test: 'les décimales et les pourcentages permettent de vérifier les métriques',
  },
  {
    file: 'engine.js', name: 'Accorder les points à toute sélection de la bonne taille',
    before: 'question.correct.every(option => selected.includes(option))', after: 'true',
    test: 'une question à trois points exige toutes les réponses attendues',
  },
  {
    file: 'engine.js', name: 'Masquer les questions à trois points dans un quiz mixte',
    before: 'for (const question of shuffle(pool, random))', after: 'for (const question of shuffle(pool.filter(item => item.points !== 3), random))',
    test: 'chaque quiz court peut mélanger les trois barèmes dans chaque chapitre',
  },
  {
    file: 'engine.js', name: 'Inclure les exercices hors barème dans l’examen',
    before: 'questions.filter(question => !question.practiceOnly)', after: 'questions',
    test: 'un examen tire 40 questions distinctes et respecte les 44 points du barème',
  },
  {
    file: 'progress.js', name: 'Accepter les ordres de réponses contenant des doublons',
    before: 'new Set(entry.order).size !== choices.length ||', after: '',
    test: 'un instantané invalide est isolé en conservant la progression valide',
  },
  {
    file: 'progress.js', name: 'Repousser l’expiration au-delà de l’échéance',
    before: 'now >= session.deadline', after: 'now > session.deadline',
    test: 'l’examen expire à son échéance et écrit le résultat une seule fois',
  },
  {
    file: 'progress.js', name: 'Écrire deux fois le résultat d’un examen',
    before: 'if (!session || session.finished) return false;', after: 'if (!session) return false;',
    test: 'l’examen expire à son échéance et écrit le résultat une seule fois',
  },
  {
    file: 'study-visuals.js', name: 'Calculer le rappel avec les faux positifs',
    before: 'result: vp / (vp + fn)', after: 'result: vp / (vp + fp)',
    test: 'les quatre indicateurs affichent les taux de la matrice de confusion',
  },
];

const root = new URL('../', import.meta.url);
const project = mkdtempSync(join(tmpdir(), 'reviz-web-mutations-'));
const tests = ['calculator', 'engine', 'progress'].map(name => `tests/${name}.test.mjs`);

function runTests() {
  const result = spawnSync(process.execPath, ['--test', '--test-isolation=none', '--test-reporter=tap', ...tests], {
    cwd: project, encoding: 'utf8', timeout: 15_000,
  });
  if (result.error) throw result.error;
  return result;
}

try {
  cpSync(new URL('src/', root), join(project, 'src'), { recursive: true });
  cpSync(new URL('tests/', root), join(project, 'tests'), { recursive: true });
  cpSync(new URL('package.json', root), join(project, 'package.json'));
  const baseline = runTests();
  if (baseline.status !== 0) throw new Error('La référence doit réussir.\n' + baseline.stdout + baseline.stderr);

  let detected = 0;
  for (const { file, name, before, after, test } of variants) {
    const path = join(project, 'src/assets', file);
    const original = readFileSync(path, 'utf8');
    if (original.split(before).length !== 2) throw new Error('Point de mutation absent ou ambigu pour « ' + name + ' ».');

    writeFileSync(path, original.replace(before, after));
    const result = runTests();
    writeFileSync(path, original);
    const targetedFailure = result.stdout.split('\n').some(line => /^not ok \d+ - /.test(line) && line.endsWith(test));
    if (result.status !== 0 && targetedFailure) {
      detected++;
      console.log('Détectée · ' + name);
    } else if (result.status === 0) {
      console.error('Non détectée · ' + name);
    } else {
      throw new Error('Échec technique pour « ' + name + ' ».\n' + result.stdout + result.stderr);
    }
  }
  console.log(`${detected}/${variants.length} mutations ciblées détectées.`);
  process.exitCode = Number(detected < variants.length);
} finally {
  rmSync(project, { recursive: true, force: true });
}
