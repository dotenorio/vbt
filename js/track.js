// Segue a anilha quadro a quadro comparando um recorte dela (OpenCV.js).

const RAIO_DE_TRABALHO = 30; // px: o quadro é reduzido até a anilha ter mais ou menos isso
const NOTA_MINIMA = 0.5; // abaixo disso, considera que perdeu a anilha

export class Rastreador {
  // anilha: { x, y, r } em pixels do vídeo
  constructor(cv, fonte, anilha, largura, altura) {
    this.cv = cv;
    this.k = Math.min(1, RAIO_DE_TRABALHO / anilha.r);
    this.canvas = document.createElement('canvas');
    this.canvas.width = Math.round(largura * this.k);
    this.canvas.height = Math.round(altura * this.k);
    this.ctx = this.canvas.getContext('2d', { willReadFrequently: true });

    // Quadrado inscrito no círculo: só a anilha, sem o fundo.
    this.lado = Math.max(8, Math.round(1.4 * anilha.r * this.k));
    this.margem = Math.max(12, Math.round(0.8 * anilha.r * this.k));
    this.pos = {
      x: Math.round(anilha.x * this.k - this.lado / 2),
      y: Math.round(anilha.y * this.k - this.lado / 2),
    };
    this.vel = { x: 0, y: 0 };

    this.desenhar(fonte);
    this.modelo = this.recorteCinza(this.pos.x, this.pos.y, this.lado, this.lado);
    this.resultado = new cv.Mat();
  }

  desenhar(fonte) {
    this.ctx.drawImage(fonte, 0, 0, this.canvas.width, this.canvas.height);
  }

  recorteCinza(x, y, w, h) {
    const cv = this.cv;
    const rgba = cv.matFromImageData(this.ctx.getImageData(x, y, w, h));
    const cinza = new cv.Mat();
    cv.cvtColor(rgba, cinza, cv.COLOR_RGBA2GRAY);
    rgba.delete();
    return cinza;
  }

  centro() {
    return {
      x: (this.pos.x + this.lado / 2) / this.k,
      y: (this.pos.y + this.lado / 2) / this.k,
    };
  }

  // Devolve { x, y, nota } em pixels do vídeo, ou { perdido: true, nota }.
  seguir(fonte) {
    const cv = this.cv;
    this.desenhar(fonte);
    const W = this.canvas.width;
    const H = this.canvas.height;
    const px = this.pos.x + this.vel.x;
    const py = this.pos.y + this.vel.y;
    const x0 = Math.max(0, Math.floor(px - this.margem));
    const y0 = Math.max(0, Math.floor(py - this.margem));
    const x1 = Math.min(W, Math.ceil(px + this.lado + this.margem));
    const y1 = Math.min(H, Math.ceil(py + this.lado + this.margem));
    if (x1 - x0 <= this.lado || y1 - y0 <= this.lado) return { perdido: true, nota: 0 };

    const area = this.recorteCinza(x0, y0, x1 - x0, y1 - y0);
    cv.matchTemplate(area, this.modelo, this.resultado, cv.TM_CCOEFF_NORMED);
    area.delete();
    const { maxLoc, maxVal } = cv.minMaxLoc(this.resultado);
    if (maxVal < NOTA_MINIMA) return { perdido: true, nota: maxVal };

    // Ajuste fino entre pixels: parábola nos vizinhos do melhor ponto.
    const r = this.resultado;
    const valor = (x, y) => r.floatAt(y, x);
    let dx = 0;
    let dy = 0;
    if (maxLoc.x > 0 && maxLoc.x < r.cols - 1) {
      const a = valor(maxLoc.x - 1, maxLoc.y);
      const b = valor(maxLoc.x + 1, maxLoc.y);
      const d = a - 2 * maxVal + b;
      if (d < 0) dx = (0.5 * (a - b)) / d;
    }
    if (maxLoc.y > 0 && maxLoc.y < r.rows - 1) {
      const a = valor(maxLoc.x, maxLoc.y - 1);
      const b = valor(maxLoc.x, maxLoc.y + 1);
      const d = a - 2 * maxVal + b;
      if (d < 0) dy = (0.5 * (a - b)) / d;
    }
    const novo = { x: x0 + maxLoc.x + dx, y: y0 + maxLoc.y + dy };
    this.vel = { x: novo.x - this.pos.x, y: novo.y - this.pos.y };
    this.pos = novo;
    return { ...this.centro(), nota: maxVal };
  }

  liberar() {
    this.modelo.delete();
    this.resultado.delete();
  }
}

export async function carregarOpenCV() {
  while (!window.cv) await new Promise((r) => setTimeout(r, 50));
  let cv = window.cv;
  if (cv instanceof Promise) cv = await cv;
  if (!cv.Mat) await new Promise((r) => (cv.onRuntimeInitialized = r));
  // O módulo do OpenCV tem um `then` próprio: devolvido por uma função async,
  // o navegador fica chamando esse `then` sem parar e a página trava.
  delete cv.then;
  return cv;
}
