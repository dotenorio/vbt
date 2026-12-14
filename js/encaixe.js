// Ajusta o círculo marcado à mão na borda da anilha: procura, perto do que foi
// marcado, o círculo onde a imagem muda mais de claro para escuro (ou o contrário)
// ao atravessar a borda. Sem dependência do navegador, para rodar nos testes.

const FOLGA_CENTRO = 0.12; // quanto o centro pode andar, em fração do raio
const RAIO_MIN = 0.9; // faixa de raio procurada, em fração do raio marcado
const RAIO_MAX = 1.12;
const AMOSTRAS = 96; // pontos na circunferência

// cinza: Float32Array (largura × altura), círculo { x, y, r } em pixels dessa imagem.
export function encaixarCirculo(cinza, largura, altura, circulo) {
  const { gx, gy } = gradiente(cinza, largura, altura);
  const nota = (cx, cy, r) => {
    let soma = 0;
    for (let k = 0; k < AMOSTRAS; k++) {
      const a = (2 * Math.PI * k) / AMOSTRAS;
      const c = Math.cos(a);
      const s = Math.sin(a);
      const x = cx + r * c;
      const y = cy + r * s;
      if (x < 1 || y < 1 || x >= largura - 2 || y >= altura - 2) continue;
      // Só a variação na direção do raio conta: é o que uma borda circular produz.
      soma += Math.abs(bilinear(gx, largura, x, y) * c + bilinear(gy, largura, x, y) * s);
    }
    return soma / AMOSTRAS;
  };

  const { x: x0, y: y0, r: r0 } = circulo;
  let melhor = { x: x0, y: y0, r: r0, nota: nota(x0, y0, r0) };
  // Primeiro uma busca grossa, depois uma fina em volta do melhor.
  const grosso = Math.max(0.5, r0 / 40);
  const d = FOLGA_CENTRO * r0;
  for (let y = y0 - d; y <= y0 + d; y += grosso)
    for (let x = x0 - d; x <= x0 + d; x += grosso)
      for (let r = RAIO_MIN * r0; r <= RAIO_MAX * r0; r += grosso) {
        const n = nota(x, y, r);
        if (n > melhor.nota) melhor = { x, y, r, nota: n };
      }
  const fino = grosso / 4;
  const base = { ...melhor };
  for (let y = base.y - grosso; y <= base.y + grosso; y += fino)
    for (let x = base.x - grosso; x <= base.x + grosso; x += fino)
      for (let r = base.r - grosso; r <= base.r + grosso; r += fino) {
        const n = nota(x, y, r);
        if (n > melhor.nota) melhor = { x, y, r, nota: n };
      }
  return { x: melhor.x, y: melhor.y, r: melhor.r };
}

export function rgbaParaCinza(rgba, largura, altura) {
  const out = new Float32Array(largura * altura);
  for (let i = 0; i < out.length; i++) {
    out[i] = 0.299 * rgba[4 * i] + 0.587 * rgba[4 * i + 1] + 0.114 * rgba[4 * i + 2];
  }
  return out;
}

function gradiente(img, w, h) {
  const gx = new Float32Array(w * h);
  const gy = new Float32Array(w * h);
  for (let y = 1; y < h - 1; y++)
    for (let x = 1; x < w - 1; x++) {
      const i = y * w + x;
      gx[i] =
        img[i - w + 1] + 2 * img[i + 1] + img[i + w + 1] - img[i - w - 1] - 2 * img[i - 1] - img[i + w - 1];
      gy[i] =
        img[i + w - 1] + 2 * img[i + w] + img[i + w + 1] - img[i - w - 1] - 2 * img[i - w] - img[i - w + 1];
    }
  return { gx, gy };
}

function bilinear(m, w, x, y) {
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const fx = x - x0;
  const fy = y - y0;
  const i = y0 * w + x0;
  return (
    m[i] * (1 - fx) * (1 - fy) + m[i + 1] * fx * (1 - fy) + m[i + w] * (1 - fx) * fy + m[i + w + 1] * fx * fy
  );
}
