// Gera o vídeo sintético dos testes: uma anilha fazendo 3 agachamentos
// com velocidade e amplitude conhecidas. Uso: node tests/gerar-video.mjs
import { spawn } from 'node:child_process';
import { criarSerie } from './trajetoria.mjs';

export const VIDEO = {
  largura: 640,
  altura: 480,
  fps: 30,
  raio: 40, // px
  diametroCm: 45,
  x: 320,
  yTopo: 150,
  serie: { reps: 3, amplitude: 0.5, descida: 1.2, subida: 0.8 },
};

// Fundo fixo com textura (blocos de cinza), para parecer uma academia.
function criarFundo() {
  const { largura: W, altura: H } = VIDEO;
  const fundo = new Uint8Array(W * H);
  let s = 3;
  const aleatorio = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const B = 16;
  for (let by = 0; by < H; by += B)
    for (let bx = 0; bx < W; bx += B) {
      const c = 120 + Math.floor(aleatorio() * 90);
      for (let y = by; y < by + B; y++) fundo.fill(c, y * W + bx, y * W + bx + B);
    }
  return fundo;
}

// Um quadro em tons de cinza com a anilha centrada em (cx, cy).
export function quadroCinza(cx, cy, fundo = criarFundo()) {
  const { largura: W, altura: H, raio: R } = VIDEO;
  const img = Uint8Array.from(fundo);
  for (let y = Math.floor(cy - R - 1); y <= cy + R + 1; y++)
    for (let x = Math.floor(cx - R - 1); x <= cx + R + 1; x++) {
      const d = Math.hypot(x - cx, y - cy);
      if (d > R || y < 0 || y >= H || x < 0 || x >= W) continue;
      // Anilha: borda clara, corpo escuro, miolo cinza e duas marcas claras.
      let c = 35;
      if (d > R - 5) c = 90;
      else if (d < 9) c = 170;
      else if (Math.abs(x - cx) < 18 && y - cy > 16 && y - cy < 24) c = 200;
      else if (x - cx > 16 && x - cx < 24 && Math.abs(y - cy) < 10) c = 200;
      img[y * W + x] = c;
    }
  return img;
}

function gerar(saida) {
  const { largura: W, altura: H, fps, raio: R, diametroCm, x: cx, yTopo } = VIDEO;
  const serie = criarSerie(VIDEO.serie);
  const pxPorM = (2 * R) / (diametroCm / 100);
  const fundo = criarFundo();

  const ff = spawn('ffmpeg', [
    '-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'gray', '-s', `${W}x${H}`, '-r', String(fps),
    '-i', '-', '-c:v', 'libvpx-vp9', '-b:v', '0', '-crf', '30', '-pix_fmt', 'yuv420p', saida,
  ], { stdio: ['pipe', 'inherit', 'inherit'] });

  const n = Math.round(serie.duracao * fps);
  for (let i = 0; i <= n; i++) {
    const cy = yTopo - serie.altura(i / fps) * pxPorM;
    ff.stdin.write(quadroCinza(cx, cy, fundo));
  }
  ff.stdin.end();
  return new Promise((ok, erro) => ff.on('close', (c) => (c ? erro(new Error(`ffmpeg ${c}`)) : ok())));
}

if (import.meta.url === `file://${process.argv[1]}`) {
  await gerar(new URL('./fixtures/sintetico.webm', import.meta.url).pathname);
  console.log('tests/fixtures/sintetico.webm');
}
