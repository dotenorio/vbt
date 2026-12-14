import { test } from 'node:test';
import assert from 'node:assert/strict';
import { analisar, metrosPorPixel } from '../js/calc.js';
import { criarSerie, velocidadeEsperada } from './trajetoria.mjs';

const DIAMETRO = 45;
const RAIO = 60; // px
const MPP = metrosPorPixel(DIAMETRO, RAIO);

// Converte a altura em pontos de vídeo (y em pixels, para baixo).
function pontos(serie, { fps = 30, ruidoPx = 0, perder = 0, semente = 1 } = {}) {
  let s = semente;
  const aleatorio = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const out = [];
  for (let t = 0; t <= serie.duracao; t += 1 / fps) {
    if (perder && aleatorio() < perder) continue;
    const ruido = ruidoPx ? (aleatorio() - 0.5) * 2 * ruidoPx : 0;
    out.push({ t, x: 300, y: 400 - serie.altura(t) / MPP + ruido });
  }
  return out;
}

function perto(real, esperado, tolRel, msg) {
  assert.ok(
    Math.abs(real - esperado) <= Math.abs(esperado) * tolRel,
    `${msg}: ${real.toFixed(4)} vs ${esperado.toFixed(4)}`,
  );
}

test('conta 3 repetições e acerta a velocidade', () => {
  const serie = criarSerie({ reps: 3, amplitude: 0.5, subida: 0.8 });
  const { repeticoes } = analisar(pontos(serie), { diametroCm: DIAMETRO, raioPx: RAIO });
  assert.equal(repeticoes.length, 3);
  const v = velocidadeEsperada(0.5, 0.8);
  for (const r of repeticoes) {
    perto(r.velocidadeMedia, v, 0.05, 'velocidade');
    perto(r.amplitudeCm, 50, 0.02, 'amplitude');
  }
});

test('velocidade cai quando a subida fica mais lenta', () => {
  const a = analisar(pontos(criarSerie({ reps: 1, subida: 0.6 })), { diametroCm: DIAMETRO, raioPx: RAIO });
  const b = analisar(pontos(criarSerie({ reps: 1, subida: 1.2 })), { diametroCm: DIAMETRO, raioPx: RAIO });
  assert.ok(a.repeticoes[0].velocidadeMedia > b.repeticoes[0].velocidadeMedia * 1.8);
});

test('aguenta tremida no vídeo', () => {
  const serie = criarSerie({ reps: 4, amplitude: 0.45, subida: 0.9 });
  const { repeticoes } = analisar(pontos(serie, { ruidoPx: 1.5 }), { diametroCm: DIAMETRO, raioPx: RAIO });
  assert.equal(repeticoes.length, 4);
  for (const r of repeticoes) perto(r.velocidadeMedia, velocidadeEsperada(0.45, 0.9), 0.1, 'velocidade');
});

test('pausa embaixo não entra no tempo da subida', () => {
  const serie = criarSerie({ reps: 2, amplitude: 0.5, subida: 0.8, pausaFundo: 1.5 });
  const { repeticoes } = analisar(pontos(serie), { diametroCm: DIAMETRO, raioPx: RAIO });
  assert.equal(repeticoes.length, 2);
  for (const r of repeticoes) perto(r.velocidadeMedia, velocidadeEsperada(0.5, 0.8), 0.05, 'velocidade');
});

test('quadros perdidos e câmera lenta (120 qps)', () => {
  const serie = criarSerie({ reps: 2, amplitude: 0.55, subida: 0.7 });
  for (const opcoes of [{ fps: 30, perder: 0.3 }, { fps: 120 }]) {
    const { repeticoes } = analisar(pontos(serie, opcoes), { diametroCm: DIAMETRO, raioPx: RAIO });
    assert.equal(repeticoes.length, 2);
    for (const r of repeticoes) perto(r.velocidadeMedia, velocidadeEsperada(0.55, 0.7), 0.05, 'velocidade');
  }
});

test('ajuste pequeno de pegada não conta como repetição', () => {
  const serie = criarSerie({ reps: 1, amplitude: 0.05, subida: 0.4, descida: 0.4 });
  const { repeticoes } = analisar(pontos(serie), { diametroCm: DIAMETRO, raioPx: RAIO });
  assert.equal(repeticoes.length, 0);
});

test('escala vem do diâmetro da anilha', () => {
  assert.ok(Math.abs(metrosPorPixel(45, 100) - 0.00225) < 1e-12);
});
