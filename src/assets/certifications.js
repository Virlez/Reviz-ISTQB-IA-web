import { progressKey } from './progress.js';

export const certifications = {
  'ct-ai': {
    id: 'ct-ai',
    title: 'CT-AI v2.0',
    subject: 'Test d’IA.',
    version: '2.0',
    file: 'study-content.json',
    detailsFile: 'study-details-ct-ai.json',
    syllabusUrl: 'https://cftl.fr/wp-content/uploads/2026/06/ISTQB-_CT-AI_Syllabus_v2.0-FR.pdf',
    storageKey: progressKey,
  },
  'ct-genai': {
    id: 'ct-genai',
    title: 'CT-GenAI v1.1',
    subject: 'IA générative.',
    version: '1.1',
    file: 'study-content-genai.json',
    detailsFile: 'study-details-ct-genai.json',
    storageKey: 'reviz-istqb-ia-web:ct-genai:1.1:progress:v1',
  },
};

export function parseRoute(hash) {
  const segments = hash.slice(1).split('/');
  const id = segments[0] === 'ct-genai' ? segments.shift() : 'ct-ai';
  const [view = '', argument = ''] = segments;
  return {id, view: view || 'accueil', argument};
}

export function routeHref(id, view = 'accueil', argument = '') {
  return `#${id === 'ct-genai' ? 'ct-genai/' : ''}${view}${argument ? '/' + argument : ''}`;
}
