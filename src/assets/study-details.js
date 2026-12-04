import { icon } from './icons.js';
import { escape } from './html.js';

export function addChapterDetails(data, enrichment) {
  const chapters = new Map((enrichment?.chapters ?? []).map(chapter => [chapter.id, chapter]));
  return {
    ...data,
    chapters: data.chapters.map(chapter => ({
      ...chapter, study: chapters.get(chapter.id),
    })),
  };
}

export function detailSearchTerms(study) {
  if (!study) return [];
  return [
    ...study.sections.flatMap(({title, paragraphs, points, example, pitfall, refs, diagram}) => [
      title, ...paragraphs, ...points, example, pitfall, ...refs,
      ...(diagram ? [diagram.title, diagram.caption, ...diagram.nodes.flatMap(({label, detail}) => [label, detail])] : []),
    ]),
    ...study.recall.flatMap(({question, answer, ref}) => [question, answer, ref]),
  ];
}

const diagramTypes = {
  flow: 'Processus',
  compare: 'Comparaison',
  cycle: 'Cycle',
  layers: 'Couches',
};

export function studyDiagram(diagram) {
  if (!diagram || !Object.hasOwn(diagramTypes, diagram.kind) || !diagram.nodes.length) return '';
  const {kind, title, caption, nodes} = diagram;
  const list = kind === 'compare' ? 'ul' : 'ol';
  return `<figure class="study-diagram study-diagram--${kind}">
    <figcaption class="study-diagram-caption">
      <span class="eyebrow">${diagramTypes[kind]}</span>
      <strong>${escape(title)}</strong>
      <p>${escape(caption)}</p>
    </figcaption>
    <${list} role="list" class="study-diagram-list">
      ${nodes.map(({label, detail}, index) => `<li class="study-diagram-node">
        <span class="study-diagram-mark" aria-hidden="true">${kind === 'compare' ? icon('layers', 18) : index + 1}</span>
        <div><strong>${escape(label)}</strong><p>${escape(detail)}</p></div>
      </li>`).join('')}
    </${list}>
    ${kind === 'cycle' ? '<p class="study-diagram-loop"><span aria-hidden="true">↻</span> Reprendre le cycle avec les observations obtenues.</p>' : ''}
  </figure>`;
}

function disclosure(title, content, className = '') {
  return `<details class="card study-disclosure ${className}">
    <summary><span>${escape(title)}</span><span class="study-disclosure-chevron">${icon('chevron', 18)}</span></summary>
    <div class="study-disclosure-content">${content}</div>
  </details>`;
}

export function detailedStudy(study) {
  if (!study?.sections.length) return '';
  return `<section class="stack chapter-section" aria-labelledby="detailed-study-title">
    <h2 id="detailed-study-title" tabindex="-1">Cours détaillé</h2>
    <p class="small muted">Ouvre les sections dont tu as besoin. Les schémas restent en texte pour se lire et s’agrandir comme le reste de la fiche.</p>
    ${study.sections.map(section => disclosure(section.title, `
      ${section.paragraphs.map(paragraph => `<p>${escape(paragraph)}</p>`).join('')}
      <div>
        <h3>Points à maîtriser</h3>
        <ul class="study-points">${section.points.map(point => `<li>${escape(point)}</li>`).join('')}</ul>
      </div>
      ${studyDiagram(section.diagram)}
      <div class="study-example-grid">
        <div class="revision-note revision-example">
          <h3>${icon('flask', 17)} En pratique</h3><p>${escape(section.example)}</p>
        </div>
        <div class="revision-note revision-pitfall">
          <h3>${icon('info', 17)} Piège fréquent</h3><p>${escape(section.pitfall)}</p>
        </div>
      </div>
      <p class="study-reference"><strong>Syllabus :</strong> ${section.refs.map(escape).join(' · ')}</p>
    `, 'study-lesson')).join('')}
  </section>`;
}

export function activeRecall(study) {
  if (!study?.recall.length) return '';
  return `<section class="stack chapter-section" aria-labelledby="active-recall-title">
    <h2 id="active-recall-title" tabindex="-1">Rappel actif</h2>
    <p class="small muted">Formule ta réponse de mémoire, puis ouvre la question pour te corriger.</p>
    ${study.recall.map(({question, answer, ref}) => disclosure(question, `
      <p>${escape(answer)}</p>
      <p class="study-reference"><strong>Syllabus :</strong> ${escape(ref)}</p>
    `, 'study-recall')).join('')}
  </section>`;
}

export function studyShortcuts(study) {
  if (!study?.sections.length) return '';
  return `<div class="study-shortcuts button-group" role="group" aria-label="Aller à une partie du chapitre">
    <button class="button secondary compact" type="button" data-action="jump-study" data-section="express-title">Fiches express</button>
    <button class="button secondary compact" type="button" data-action="jump-study" data-section="detailed-study-title">Cours détaillé</button>
    ${study.recall.length ? '<button class="button secondary compact" type="button" data-action="jump-study" data-section="active-recall-title">Tester ma mémoire</button>' : ''}
  </div>`;
}
