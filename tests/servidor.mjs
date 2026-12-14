// Servidor estático mínimo para abrir o app localmente: node tests/servidor.mjs
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const RAIZ = fileURLToPath(new URL('..', import.meta.url));
const TIPOS = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css',
  '.webm': 'video/webm', '.mp4': 'video/mp4', '.mov': 'video/quicktime',
};

export function iniciar(porta = 8080) {
  const srv = http.createServer(async (req, res) => {
    let caminho = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (caminho.endsWith('/')) caminho += 'index.html';
    const arquivo = join(RAIZ, normalize(caminho));
    if (!arquivo.startsWith(RAIZ)) return res.writeHead(403).end();
    try {
      const dados = await readFile(arquivo);
      res.writeHead(200, { 'content-type': TIPOS[extname(arquivo)] ?? 'application/octet-stream' }).end(dados);
    } catch {
      res.writeHead(404).end();
    }
  });
  return new Promise((ok) => srv.listen(porta, () => ok(srv)));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const porta = Number(process.env.PORT ?? 8080);
  await iniciar(porta);
  console.log(`http://localhost:${porta}`);
}
