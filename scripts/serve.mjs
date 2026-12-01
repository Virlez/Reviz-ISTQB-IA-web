import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import { createServer } from 'node:http';
import { resolve, extname, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const [port = '4173', base = '/Reviz-ISTQB-IA-web/'] = process.argv.slice(2);
const root = fileURLToPath(new URL('../dist/', import.meta.url));
const types = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.webp': 'image/webp', '.ttf': 'font/ttf',
};

createServer(async (request, response) => {
  try {
    const pathname = decodeURIComponent(new URL(request.url, 'http://localhost').pathname);
    if (!pathname.startsWith(base)) throw new Error('Hors du répertoire');
    const file = resolve(root, pathname.slice(base.length) || 'index.html');
    if (!file.startsWith(`${resolve(root)}${sep}`)) throw new Error('Chemin invalide');
    if (!(await stat(file)).isFile()) throw new Error('Fichier introuvable');
    response.setHeader('Content-Type', types[extname(file)] || 'application/octet-stream');
    response.setHeader('Cache-Control', 'no-store');
    if (request.method === 'HEAD') response.end();
    else createReadStream(file).on('error', () => response.destroy()).pipe(response);
  } catch {
    response.writeHead(404);
    response.end('Fichier introuvable');
  }
}).listen(Number(port), '127.0.0.1', () => console.log(`http://127.0.0.1:${port}${base}`));
