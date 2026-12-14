import { analisar } from './calc.js';
import { Rastreador, carregarOpenCV } from './track.js';
import { encaixarCirculo, rgbaParaCinza } from './encaixe.js';

const $ = (id) => document.getElementById(id);
const video = $('video');
const quadro = $('quadro');
const ctxQuadro = quadro.getContext('2d');

const estado = {
  url: null,
  anilha: null, // { x, y, r } em px do vídeo
  pontos: [], // { t, x, y }
  raioRef: null, // raio da primeira marcação: é a régua
};

const numero = (v, casas = 2) =>
  v.toLocaleString('pt-BR', { minimumFractionDigits: casas, maximumFractionDigits: casas });

function mostrar(passo) {
  for (const id of ['passo-video', 'passo-marcar', 'passo-analise', 'passo-resultado']) {
    $(id).hidden = id !== passo;
  }
}

const esperar = (alvo, evento) => new Promise((r) => alvo.addEventListener(evento, r, { once: true }));

async function irPara(t) {
  video.currentTime = t;
  await esperar(video, 'seeked');
}

// 1. Escolher o vídeo
const soltar = $('soltar');
$('arquivo').addEventListener('change', (e) => e.target.files[0] && abrir(e.target.files[0]));
soltar.addEventListener('dragover', (e) => {
  e.preventDefault();
  soltar.classList.add('arrastando');
});
soltar.addEventListener('dragleave', () => soltar.classList.remove('arrastando'));
soltar.addEventListener('drop', (e) => {
  e.preventDefault();
  soltar.classList.remove('arrastando');
  if (e.dataTransfer.files[0]) abrir(e.dataTransfer.files[0]);
});

async function abrir(arquivo) {
  $('erro-video').hidden = true;
  if (estado.url) URL.revokeObjectURL(estado.url);
  estado.url = URL.createObjectURL(arquivo);
  estado.pontos = [];
  estado.raioRef = null;
  estado.anilha = null;
  video.src = estado.url;
  const ok = await Promise.race([
    esperar(video, 'loadeddata').then(() => true),
    esperar(video, 'error').then(() => false),
  ]);
  if (!ok) {
    $('erro-video').textContent =
      'O Chrome não abriu esse vídeo. No iPhone, use Ajustes > Câmera > Formatos > Mais Compatível e grave de novo.';
    $('erro-video').hidden = false;
    return;
  }
  quadro.width = video.videoWidth;
  quadro.height = video.videoHeight;
  $('inicio').max = Math.max(0, video.duration - 0.1).toFixed(2);
  $('inicio').value = 0;
  $('diametro').disabled = false;
  await marcar(0);
}

// 2. Marcar a anilha
async function marcar(t) {
  mostrar('passo-marcar');
  estado.anilha = null;
  $('analisar').disabled = true;
  $('inicio').value = t;
  await mostrarQuadro(t);
}

async function mostrarQuadro(t) {
  await irPara(t);
  $('inicio-txt').textContent = `${numero(video.currentTime)} s`;
  desenharMarcacao();
}

function desenharMarcacao() {
  ctxQuadro.clearRect(0, 0, quadro.width, quadro.height);
  ctxQuadro.drawImage(video, 0, 0, quadro.width, quadro.height);
  const a = estado.anilha;
  if (!a) return;
  const esp = Math.max(2, quadro.width / 400);
  ctxQuadro.lineWidth = esp;
  ctxQuadro.strokeStyle = '#ffcc00';
  ctxQuadro.beginPath();
  ctxQuadro.arc(a.x, a.y, a.r, 0, 2 * Math.PI);
  ctxQuadro.stroke();
  ctxQuadro.beginPath();
  ctxQuadro.moveTo(a.x - 6 * esp, a.y);
  ctxQuadro.lineTo(a.x + 6 * esp, a.y);
  ctxQuadro.moveTo(a.x, a.y - 6 * esp);
  ctxQuadro.lineTo(a.x, a.y + 6 * esp);
  ctxQuadro.stroke();
}

$('inicio').addEventListener('input', (e) => {
  estado.anilha = null;
  $('analisar').disabled = true;
  mostrarQuadro(Number(e.target.value));
});

function noVideo(e) {
  const caixa = quadro.getBoundingClientRect();
  return {
    x: ((e.clientX - caixa.left) / caixa.width) * quadro.width,
    y: ((e.clientY - caixa.top) / caixa.height) * quadro.height,
  };
}

let arrastando = false;
quadro.addEventListener('pointerdown', (e) => {
  const p = noVideo(e);
  estado.anilha = { x: p.x, y: p.y, r: 0 };
  arrastando = true;
  quadro.setPointerCapture(e.pointerId);
  desenharMarcacao();
});
quadro.addEventListener('pointermove', (e) => {
  if (!arrastando) return;
  const p = noVideo(e);
  estado.anilha.r = Math.hypot(p.x - estado.anilha.x, p.y - estado.anilha.y);
  desenharMarcacao();
});
quadro.addEventListener('pointerup', () => {
  if (!arrastando) return;
  arrastando = false;
  const ok = estado.anilha && estado.anilha.r >= 5;
  if (ok) {
    estado.anilha = encaixarNoQuadro(estado.anilha);
    desenharMarcacao();
  }
  $('analisar').disabled = !ok;
});

// Recorta a região em volta do círculo e ajusta o círculo na borda da anilha.
function encaixarNoQuadro(a) {
  const m = Math.ceil(a.r * 1.4);
  const x0 = Math.max(0, Math.floor(a.x - m));
  const y0 = Math.max(0, Math.floor(a.y - m));
  const w = Math.min(video.videoWidth, Math.ceil(a.x + m)) - x0;
  const h = Math.min(video.videoHeight, Math.ceil(a.y + m)) - y0;
  if (w < 8 || h < 8) return a;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(video, x0, y0, w, h, 0, 0, w, h);
  const cinza = rgbaParaCinza(ctx.getImageData(0, 0, w, h).data, w, h);
  const r = encaixarCirculo(cinza, w, h, { x: a.x - x0, y: a.y - y0, r: a.r });
  return { x: r.x + x0, y: r.y + y0, r: r.r };
}

$('analisar').addEventListener('click', () => rodar());

// 3. Seguir a anilha
async function rodar() {
  mostrar('passo-analise');
  $('progresso').value = 0;
  $('progresso-txt').textContent = '0%';
  const cv = await carregarOpenCV();

  const inicio = video.currentTime;
  if (estado.raioRef === null) {
    estado.raioRef = estado.anilha.r;
    $('diametro').disabled = true;
  }
  const rastreador = new Rastreador(cv, video, estado.anilha, video.videoWidth, video.videoHeight);
  estado.pontos = estado.pontos.filter((p) => p.t < inicio - 1e-6);
  estado.pontos.push({ t: inicio, ...rastreador.centro() });

  let perdidoEm = null;
  await new Promise((fim) => {
    let acabou = false;
    let terminou = false; // o vídeo chegou ao fim
    let preenchendo = false;
    let ultimoT = inicio;
    let dt = null; // duração de um quadro, estimada pelo menor passo visto

    const terminar = () => {
      if (acabou) return;
      acabou = true;
      document.removeEventListener('visibilitychange', aoMudarVisibilidade);
      video.pause();
      fim();
    };
    const tocar = () => {
      if (!acabou && !terminou && !document.hidden) video.play();
    };
    // Lê o quadro que está na tela como o do instante t. Devolve false se perdeu a anilha.
    const processar = (t) => {
      const r = rastreador.seguir(video);
      if (r.perdido) {
        perdidoEm = t;
        terminar();
        return false;
      }
      estado.pontos.push({ t, x: r.x, y: r.y });
      ultimoT = t;
      const frac = (t - inicio) / Math.max(1e-6, video.duration - inicio);
      $('progresso').value = frac;
      $('progresso-txt').textContent = `${Math.round(frac * 100)}%`;
      return true;
    };
    // O Chrome pulou quadros (aba atrás de outra, janela minimizada ou máquina lenta):
    // pausa, volta e lê os que faltaram um por um, até o quadro t.
    const preencher = async (t) => {
      preenchendo = true;
      video.pause();
      const n = Math.round((t - ultimoT) / dt);
      const base = ultimoT;
      for (let i = 1; i <= n && !acabou; i++) {
        const ti = i === n ? t : base + i * dt;
        await irPara(ti + dt / 3);
        if (!processar(ti)) break;
      }
      preenchendo = false;
      if (acabou) return;
      if (terminou) return terminar();
      video.requestVideoFrameCallback(aCadaQuadro);
      tocar();
    };
    const aCadaQuadro = (_agora, meta) => {
      if (acabou || preenchendo) return;
      const t = meta.mediaTime;
      if (t > ultimoT + 1e-6) {
        const passo = t - ultimoT;
        if (dt !== null && passo > dt * 1.5) return preencher(t);
        if (ultimoT > inicio && (dt === null || passo < dt)) dt = passo;
        if (!processar(t)) return;
      }
      video.requestVideoFrameCallback(aCadaQuadro);
    };
    // Com a aba escondida ou a janela minimizada, o Chrome pode continuar tocando o vídeo
    // sem entregar os quadros: pausa e retoma quando a aba voltar.
    const aoMudarVisibilidade = () => {
      if (acabou || preenchendo) return;
      if (document.hidden) video.pause();
      else tocar();
    };
    document.addEventListener('visibilitychange', aoMudarVisibilidade);
    video.addEventListener(
      'ended',
      () => {
        terminou = true;
        setTimeout(() => !preenchendo && terminar(), 100);
      },
      { once: true },
    );
    video.requestVideoFrameCallback(aCadaQuadro);
    video.playbackRate = 0.5; // mais devagar para não pular quadros
    tocar();
  });
  rastreador.liberar();

  const lidos = estado.pontos.filter((p) => p.t > inicio).length;
  if (perdidoEm === null && lidos < 10) return mostrarErroLeitura();
  mostrarResultado(perdidoEm);
}

function mostrarErroLeitura() {
  mostrar('passo-resultado');
  $('resultado').hidden = true;
  $('aviso').hidden = false;
  $('aviso').textContent =
    'Não consegui ler os quadros do vídeo. Deixe esta aba aberta, na frente, até a análise terminar.';
  $('aviso-acoes').hidden = false;
  $('remarcar').textContent = 'Tentar de novo';
  $('remarcar').onclick = () => marcar(Number($('inicio').value));
  $('ver-assim').hidden = true;
}

// 4. Resultado
const videoResultado = $('video-resultado');
const sobre = $('sobre');

function mostrarResultado(perdidoEm) {
  mostrar('passo-resultado');
  const aviso = perdidoEm !== null;
  $('aviso').hidden = !aviso;
  $('aviso-acoes').hidden = !aviso;
  $('resultado').hidden = aviso;
  $('remarcar').textContent = 'Marcar de novo aqui';
  $('ver-assim').hidden = false;
  if (aviso) {
    $('aviso').textContent = `Perdi a anilha em ${numero(perdidoEm)} s.`;
    $('remarcar').onclick = () => marcar(perdidoEm);
    $('ver-assim').onclick = () => mostrarResultado(null);
    return;
  }

  const { repeticoes } = analisar(estado.pontos, {
    diametroCm: Number($('diametro').value),
    raioPx: estado.raioRef,
  });
  const corpo = $('tabela').querySelector('tbody');
  corpo.innerHTML = '';
  for (const r of repeticoes) {
    const tr = document.createElement('tr');
    tr.dataset.velocidade = r.velocidadeMedia;
    tr.dataset.amplitude = r.amplitudeCm;
    tr.innerHTML = `<td>${r.n}</td><td>${numero(r.velocidadeMedia)}</td><td>${numero(r.amplitudeCm, 0)}</td><td>${numero(r.tempoSubida)}</td>`;
    corpo.appendChild(tr);
  }
  $('tabela').hidden = repeticoes.length === 0;
  $('sem-reps').hidden = repeticoes.length > 0;

  if (videoResultado.src !== estado.url) videoResultado.src = estado.url;
  sobre.width = video.videoWidth;
  sobre.height = video.videoHeight;
  videoResultado.addEventListener('loadedmetadata', ajustarSobre);
  ajustarSobre();
  desenharTrajetoria();
  document.body.dataset.pronto = '1';
}

function ajustarSobre() {
  const caixa = videoResultado.getBoundingClientRect();
  sobre.style.width = `${caixa.width}px`;
  sobre.style.height = `${caixa.height}px`;
}
window.addEventListener('resize', ajustarSobre);

function desenharTrajetoria() {
  const ctx = sobre.getContext('2d');
  const p = estado.pontos;
  ctx.clearRect(0, 0, sobre.width, sobre.height);
  if (!p.length) return;
  const esp = Math.max(2, sobre.width / 300);
  ctx.lineWidth = esp;
  ctx.strokeStyle = 'rgba(255, 204, 0, 0.9)';
  ctx.beginPath();
  p.forEach((q, i) => (i ? ctx.lineTo(q.x, q.y) : ctx.moveTo(q.x, q.y)));
  ctx.stroke();

  // Ponto da anilha no instante atual do vídeo.
  const t = videoResultado.currentTime;
  let atual = p[0];
  for (const q of p) {
    if (q.t > t) break;
    atual = q;
  }
  ctx.fillStyle = '#ff3b30';
  ctx.beginPath();
  ctx.arc(atual.x, atual.y, esp * 2.5, 0, 2 * Math.PI);
  ctx.fill();
}

function animar() {
  desenharTrajetoria();
  if (!videoResultado.paused) requestAnimationFrame(animar);
}
videoResultado.addEventListener('play', animar);
videoResultado.addEventListener('seeked', desenharTrajetoria);

$('novo').addEventListener('click', () => {
  videoResultado.pause();
  $('arquivo').value = '';
  delete document.body.dataset.pronto;
  mostrar('passo-video');
});
