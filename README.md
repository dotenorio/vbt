# VBT

Velocidade e trajetória da barra a partir de um vídeo, direto no navegador. Nada é enviado: o vídeo é processado no próprio computador.

**v0:** agachamento, filmado de lado, no Chrome do computador.

## Como usar

1. Filme a série com o celular parado, na altura do quadril, de lado, a 2 ou 3 m, com a anilha inteira no quadro do começo ao fim. Câmera lenta ajuda.
2. Abra a página no Chrome e arraste o vídeo.
3. Escolha o quadro de início, clique no centro da anilha e arraste até a borda. O círculo se ajusta sozinho na borda da anilha.
4. Confira o diâmetro da anilha (45 cm na olímpica) e clique em **Analisar**.

Para cada repetição, o app mostra a velocidade média da subida, a amplitude e o tempo da subida, com a trajetória desenhada sobre o vídeo.

Se o Chrome não abrir o vídeo do iPhone (formato HEVC), grave em **Ajustes > Câmera > Formatos > Mais Compatível**.

## Como funciona

- `js/track.js`: segue a anilha quadro a quadro comparando um recorte dela (OpenCV.js, `matchTemplate`).
- `js/encaixe.js`: ajusta o círculo marcado à mão na borda da anilha (procura, perto da marcação, o círculo com a maior mudança de claro para escuro).
- `js/calc.js`: converte pixels em metros pelo diâmetro da anilha, suaviza a trajetória, conta as repetições (descida e subida de pelo menos 10 cm) e calcula a velocidade média da subida, do último instante parado embaixo ao primeiro parado em cima.
- `js/app.js`: a tela.

## Rodar e testar

```sh
npm start              # http://localhost:8080
npm test               # testes do cálculo e do encaixe do círculo
npm run test:e2e       # vídeo sintético no Chromium (precisa do Playwright)
npm run video-sintetico  # gera de novo tests/fixtures/sintetico.webm (precisa do ffmpeg)
```

O vídeo sintético tem uma anilha fazendo 3 agachamentos de 50 cm com subida de 0,8 s (0,625 m/s). O teste marca a anilha de propósito um pouco fora e exige erro abaixo de 3%.

## Limites conhecidos

- Só mede no plano da câmera; filmar de baixo para cima ou de cima para baixo distorce.
- Subidas muito rápidas (menos de 0,5 s) gravadas a 30 qps saem com até 10% de erro. Câmera lenta resolve.
- Se algo passar na frente da anilha, o app avisa e pede para marcar de novo.

## Licença

MIT. O OpenCV.js (`vendor/opencv.js`, pacote `@techstark/opencv-js` 4.12.0) é Apache 2.0: ver `vendor/OPENCV-LICENSE`.
