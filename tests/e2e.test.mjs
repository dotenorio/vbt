// Ponta a ponta: abre o app no Chromium, marca a anilha no vídeo sintético
// e confere repetições, velocidade e amplitude.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { iniciar } from './servidor.mjs';
import { VIDEO } from './gerar-video.mjs';
import { velocidadeEsperada } from './trajetoria.mjs';

const { chromium } = createRequire(import.meta.url)('playwright');
const FIXTURE = fileURLToPath(new URL('./fixtures/sintetico.webm', import.meta.url));

test('vídeo sintético marcado torto: 3 repetições, erro abaixo de 3%', { timeout: 120_000 }, async () => {
  const srv = await iniciar(0);
  let navegador;
  try {
    // PW_CANAL=chrome usa o Chrome instalado no lugar do Chromium do Playwright.
    navegador = await chromium.launch({ channel: process.env.PW_CANAL || undefined });
    const pagina = await navegador.newPage({ viewport: { width: 1100, height: 900 } });
    const erros = [];
    pagina.on('pageerror', (e) => erros.push(e.message));
    await pagina.goto(`http://localhost:${srv.address().port}/`);
    await pagina.setInputFiles('#arquivo', FIXTURE);
    await pagina.waitForSelector('#passo-marcar:not([hidden])');

    // Marca a anilha de propósito um pouco fora (centro 3 px ao lado, raio 4 px menor):
    // o círculo tem que se ajustar sozinho na borda.
    const caixa = await pagina.locator('#quadro').boundingBox();
    const escala = caixa.width / VIDEO.largura;
    const cx = caixa.x + (VIDEO.x + 3) * escala;
    const cy = caixa.y + (VIDEO.yTopo - 2) * escala;
    await pagina.mouse.move(cx, cy);
    await pagina.mouse.down();
    await pagina.mouse.move(cx + (VIDEO.raio - 4) * escala, cy, { steps: 5 });
    await pagina.mouse.up();
    await pagina.click('#analisar');
    await pagina.waitForSelector('body[data-pronto]', { timeout: 90_000 });

    const linhas = await pagina.$$eval('#tabela tbody tr', (trs) =>
      trs.map((tr) => ({ v: Number(tr.dataset.velocidade), a: Number(tr.dataset.amplitude) })),
    );
    const { amplitude, subida, reps } = VIDEO.serie;
    const v = velocidadeEsperada(amplitude, subida);
    console.log('esperado', v.toFixed(3), 'm/s', amplitude * 100, 'cm; medido', JSON.stringify(linhas));
    assert.equal(linhas.length, reps);
    for (const l of linhas) {
      assert.ok(Math.abs(l.v - v) / v < 0.03, `velocidade ${l.v} vs ${v}`);
      assert.ok(Math.abs(l.a - amplitude * 100) / (amplitude * 100) < 0.03, `amplitude ${l.a}`);
    }
    assert.deepEqual(erros, []);
  } finally {
    await navegador?.close();
    srv.close();
  }
});
