import { createHash } from 'node:crypto';
import { cp, mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises';

const source = new URL('../src/', import.meta.url);
const dist = new URL('../dist/', import.meta.url);
const assets = (await readdir(new URL('assets/', source))).sort();
const files = ['index.html', 'study-content.json', 'study-content-genai.json', 'study-details-ct-ai.json', 'study-details-ct-genai.json', ...assets.map(name => `assets/${name}`)];
const worker = await readFile(new URL('offline.js', source), 'utf8');
const hash = createHash('sha256');
hash.update(worker);
for (const path of files) {
  hash.update(path);
  hash.update(await readFile(new URL(path, source)));
}

await rm(dist, { recursive: true, force: true });
await mkdir(new URL('assets/', dist), { recursive: true });
await Promise.all(files.map(path => cp(new URL(path, source), new URL(path, dist))));
const version = hash.digest('hex').slice(0, 16);
await writeFile(new URL('sw.js', dist), `const version = ${JSON.stringify(version)};\nconst files = ${JSON.stringify(files)};\n${worker}`);
await writeFile(new URL('.nojekyll', dist), '');
console.log(`Site statique prêt dans dist/ (${files.length} ressources hors ligne).`);
