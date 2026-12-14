// Cálculo: da trajetória da anilha (em pixels do vídeo) às repetições.
// Sem dependência do navegador, para rodar nos testes com node.

const AMPLITUDE_MINIMA_M = 0.1; // abaixo disso, não conta como repetição
const JANELA_SUAVIZACAO_S = 0.06;
// Abaixo de 5% da velocidade de pico, a barra conta como parada (início e fim da subida).
const LIMIAR = 0.05;

export function metrosPorPixel(diametroCm, raioPx) {
  return diametroCm / 100 / (2 * raioPx);
}

// Média ponderada por tempo (gaussiana), para aguentar quadros perdidos.
export function suavizar(t, v, janela = JANELA_SUAVIZACAO_S) {
  const sigma = janela / 2;
  const out = new Array(v.length);
  let ini = 0;
  for (let i = 0; i < v.length; i++) {
    while (t[i] - t[ini] > janela) ini++;
    let soma = 0;
    let pesos = 0;
    for (let j = ini; j < v.length && t[j] - t[i] <= janela; j++) {
      const d = (t[j] - t[i]) / sigma;
      const p = Math.exp(-0.5 * d * d);
      soma += p * v[j];
      pesos += p;
    }
    out[i] = soma / pesos;
  }
  return out;
}

export function derivada(t, h) {
  const n = h.length;
  return h.map((_, i) => {
    const a = Math.max(0, i - 1);
    const b = Math.min(n - 1, i + 1);
    return (h[b] - h[a]) / (t[b] - t[a]);
  });
}

// Pontos de virada (topo e fundo) que mudam pelo menos `limiar`.
export function viradas(h, limiar = AMPLITUDE_MINIMA_M) {
  const pivos = [];
  let dir = 0;
  let iMin = 0;
  let iMax = 0;
  for (let i = 1; i < h.length; i++) {
    if (dir === 0) {
      if (h[i] < h[iMin]) iMin = i;
      if (h[i] > h[iMax]) iMax = i;
      if (h[i] - h[iMin] >= limiar) {
        pivos.push({ tipo: 'fundo', i: iMin });
        dir = 1;
        iMax = i;
      } else if (h[iMax] - h[i] >= limiar) {
        pivos.push({ tipo: 'topo', i: iMax });
        dir = -1;
        iMin = i;
      }
    } else if (dir === 1) {
      if (h[i] > h[iMax]) iMax = i;
      else if (h[iMax] - h[i] >= limiar) {
        pivos.push({ tipo: 'topo', i: iMax });
        dir = -1;
        iMin = i;
      }
    } else {
      if (h[i] < h[iMin]) iMin = i;
      else if (h[i] - h[iMin] >= limiar) {
        pivos.push({ tipo: 'fundo', i: iMin });
        dir = 1;
        iMax = i;
      }
    }
  }
  if (dir === 1) pivos.push({ tipo: 'topo', i: iMax });
  return pivos;
}

// pontos: [{ t (s), x (px), y (px, para baixo) }], em ordem de tempo.
export function analisar(pontos, { diametroCm, raioPx }) {
  if (pontos.length < 3) return { repeticoes: [], alturas: [] };
  const mpp = metrosPorPixel(diametroCm, raioPx);
  const t = pontos.map((p) => p.t);
  const y0 = pontos[0].y;
  const h = suavizar(
    t,
    pontos.map((p) => (y0 - p.y) * mpp),
  );

  const v = derivada(t, h);
  const pivos = viradas(h);
  const repeticoes = [];
  for (let k = 0; k < pivos.length - 1; k++) {
    if (pivos[k].tipo !== 'fundo' || pivos[k + 1].tipo !== 'topo') continue;
    const iFundo = pivos[k].i;
    const iTopo = pivos[k + 1].i;
    const hFundo = h[iFundo];
    const hTopo = h[iTopo];

    // A subida vai do último instante parado embaixo ao primeiro parado em cima,
    // o que tira a pausa no fundo e o platô no topo.
    let iPico = iFundo;
    for (let i = iFundo; i <= iTopo; i++) if (v[i] > v[iPico]) iPico = i;
    const limite = LIMIAR * v[iPico];
    let inicio = iFundo;
    for (let i = iFundo; i < iPico; i++) if (v[i] <= limite) inicio = i;
    let fim = iTopo;
    for (let i = iPico; i <= iTopo; i++) {
      if (v[i] <= limite) {
        fim = i - 1;
        break;
      }
    }
    // Instante exato em que a velocidade cruza o limite, entre dois quadros.
    const cruzar = (i) => {
      const f = v[i + 1] !== v[i] ? (limite - v[i]) / (v[i + 1] - v[i]) : 0;
      const k = Math.min(1, Math.max(0, f));
      return { t: t[i] + k * (t[i + 1] - t[i]), h: h[i] + k * (h[i + 1] - h[i]) };
    };
    const a = cruzar(inicio);
    const b = fim < iTopo ? cruzar(fim) : { t: t[iTopo], h: h[iTopo] };
    const tempo = b.t - a.t;
    repeticoes.push({
      n: repeticoes.length + 1,
      velocidadeMedia: tempo > 0 ? (b.h - a.h) / tempo : 0,
      amplitudeCm: (hTopo - hFundo) * 100,
      tempoSubida: tempo,
      inicio: a.t,
      fim: b.t,
    });
  }
  return { repeticoes, alturas: h, velocidades: v };
}
