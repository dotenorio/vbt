// Trajetória de agachamento com resposta conhecida, para os testes.
// Cada fase é uma meia-cosseno: parte e chega parada, como a barra de verdade.

export function criarSerie({
  reps = 3,
  amplitude = 0.5, // m
  descida = 1.2, // s
  subida = 0.8, // s
  pausaFundo = 0,
  pausaTopo = 0.8,
  inicio = 0.8, // parado em pé antes da 1ª
}) {
  const fases = [{ dur: inicio, de: 0, ate: 0 }];
  for (let r = 0; r < reps; r++) {
    fases.push({ dur: descida, de: 0, ate: -amplitude });
    if (pausaFundo) fases.push({ dur: pausaFundo, de: -amplitude, ate: -amplitude });
    fases.push({ dur: subida, de: -amplitude, ate: 0 });
    fases.push({ dur: pausaTopo, de: 0, ate: 0 });
  }
  const duracao = fases.reduce((s, f) => s + f.dur, 0);
  function altura(t) {
    let acc = 0;
    for (const f of fases) {
      if (t <= acc + f.dur) {
        const u = (t - acc) / f.dur;
        return f.de + (f.ate - f.de) * (1 - Math.cos(Math.PI * u)) / 2;
      }
      acc += f.dur;
    }
    return 0;
  }
  return { altura, duracao };
}

// Velocidade média da subida: distância dividida pelo tempo da subida.
export function velocidadeEsperada(amplitude, subida) {
  return amplitude / subida;
}
