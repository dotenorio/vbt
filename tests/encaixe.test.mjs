import { test } from 'node:test';
import assert from 'node:assert/strict';
import { encaixarCirculo } from '../js/encaixe.js';
import { VIDEO, quadroCinza } from './gerar-video.mjs';

const { largura: W, altura: H, raio: R } = VIDEO;
const cx = 320;
const cy = 200;
const img = Float32Array.from(quadroCinza(cx, cy));

// Marcações à mão, um pouco erradas para cada lado.
const marcacoes = [
  { x: cx, y: cy, r: R },
  { x: cx + 3, y: cy - 2, r: R - 3 },
  { x: cx - 2, y: cy + 4, r: R + 4 },
  { x: cx + 4, y: cy + 3, r: R - 2 },
];

for (const m of marcacoes) {
  test(`encaixa a marcação (${m.x - cx}, ${m.y - cy}, raio ${m.r - R >= 0 ? '+' : ''}${m.r - R})`, () => {
    const c = encaixarCirculo(img, W, H, m);
    // A borda desenhada fica entre o último pixel da anilha (R) e o primeiro do fundo.
    assert.ok(Math.abs(c.r - (R + 0.5)) <= 0.75, `raio ${c.r.toFixed(2)}`);
    assert.ok(Math.hypot(c.x - cx, c.y - cy) <= 0.75, `centro ${c.x.toFixed(2)}, ${c.y.toFixed(2)}`);
  });
}
