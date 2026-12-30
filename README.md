<div align="center">

<img src="assets/icons/icon-192.png" alt="Logotipo do Marcut" width="96" height="96">

# Marcut

**Editor de vídeo no navegador, com timeline multifaixa, áudio e legendas animadas geradas por IA local.**

![PWA](https://img.shields.io/badge/PWA-instal%C3%A1vel-00E5CC?style=flat-square)
![Offline](https://img.shields.io/badge/funciona-offline-00E5CC?style=flat-square)
![JavaScript](https://img.shields.io/badge/JavaScript-ES%20Modules-f7df1e?style=flat-square&logo=javascript&logoColor=black)
![Sem build](https://img.shields.io/badge/build-nenhum-444?style=flat-square)

</div>

---

## Sobre o projeto

O **Marcut** é um editor de vídeo que roda inteiramente no navegador: não há servidor de processamento, conta ou envio de arquivos. Você importa vídeos e áudios, monta a edição numa timeline, gera legendas automaticamente com o modelo **Whisper** executado no próprio dispositivo e exporta o resultado.

Ele foi pensado para quem produz vídeos curtos e precisa de um fluxo rápido: cortar, organizar clipes, mixar áudio e aplicar legendas dinâmicas no estilo dos vídeos de redes sociais, tanto em vídeos **horizontais** quanto **verticais (9:16)**.

### Problemas que ele busca resolver

- **Privacidade e custo:** os arquivos nunca saem do seu computador ou celular, e a transcrição não depende de uma API paga.
- **Legendas que acompanham a fala:** além de frases, o Marcut trabalha com **tempo por palavra**, permitindo destacar cada palavra no instante em que ela é dita.
- **O que você vê é o que exporta:** o preview e o vídeo final usam o **mesmo renderizador** de legendas.
- **Instalação sem atrito:** é um PWA, que pode ser instalado pelo navegador e continua funcionando sem internet.

---

## Capturas de tela

> Adicione as imagens em `docs/screenshots/` e descomente as linhas abaixo.
> Sugestão de arquivos: visão geral do editor, vídeo vertical com legenda, galeria de estilos e exportação.

<!--
| Editor | Vídeo vertical |
|:--:|:--:|
| ![Editor](docs/screenshots/editor.png) | ![Vídeo vertical](docs/screenshots/vertical.png) |

| Estilos de legenda | Exportação |
|:--:|:--:|
| ![Estilos](docs/screenshots/estilos.png) | ![Exportação](docs/screenshots/exportacao.png) |
-->

---

## Principais funcionalidades

### Projeto e timeline
- Importação de **vários vídeos e áudios** de uma vez (botão *Importar* ou arrastando arquivos para a janela).
- **Timeline multifaixa**: faixas de vídeo (em camadas; a de cima cobre a de baixo) e faixas de áudio independentes, até 4 de cada tipo. Cada faixa pode ser ocultada ou silenciada.
- Clipes com posição livre: **arrastar**, mover entre faixas, **alças de corte** nas bordas e **snap** (imã) em bordas de clipes, no playhead e no início.
- **Dividir** no playhead, **excluir** (com opção de fechar o espaço), **duplicar**, reordenar, ajustar início/fim e **duração**.
- **Velocidade** de 0,25× a 4× por clipe.
- **Desfazer e refazer** (até 100 ações), incluindo mudanças de estilo e de sincronização das legendas.
- Zoom da timeline de 4 a 400 px/s (slider, <kbd>Ctrl</kbd> + roda do mouse, botão *Ajustar*), régua adaptativa e playhead que acompanha a reprodução.

### Preview
- Exibição correta de vídeos **horizontais e verticais**: o quadro do preview segue a proporção do projeto e mostra a imagem **inteira** (`object-fit: contain`), sem cortes nem distorção.
- **Zoom de visualização** de 25% a 400%: botões `−` / `+`, retorno rápido a **100%**, <kbd>Ctrl</kbd> + roda, pinça no toque e arrastar para mover. É apenas visual: não altera o arquivo nem a exportação.
- Reprodução sincronizada entre vídeo, faixas de áudio e legendas.

### Áudio
- Faixas de áudio independentes, **volume por clipe de 0% a 200%**, silenciar clipe ou faixa.
- **Separar áudio** de um vídeo (cria um clipe de áudio e silencia o som embutido do vídeo).
- Mixagem idêntica no preview e na exportação (grafo Web Audio compartilhado).

### Legendas
- **Transcrição local com Whisper** (modelos `tiny` e `base`; português, inglês ou espanhol), com execução em GPU (WebGPU) ou CPU (WASM) e fallback automático.
- **Tempo por palavra**: usa a variante do modelo com tempos por palavra quando disponível; caso contrário, as palavras recebem tempos **estimados** dentro de cada frase (a interface informa qual foi o caso).
- **10 estilos prontos**, com miniaturas animadas ao passar o mouse: TikTok / Karaokê, Dinâmica, Clássica, Minimalista, Destaque, Caixa de texto, Contornada, Palavra por palavra, Centralizada e Shorts / Reels.
- **Karaokê palavra por palavra**: a palavra falada é destacada em cor própria (ou em caixa), com transição suave e destaque que acompanha o áudio, inclusive nas pausas.
- Modos de exibição: frase completa, karaokê, progressiva (palavras surgindo) e uma palavra por vez, com animações *fade*, *pop*, *deslizar* e *quicar*.
- **Personalização:** fonte, tamanho, cor do texto e do destaque, fundo e opacidade, contorno, sombra, alinhamento, espaçamento entre letras, palavras e linhas, posição livre (arrastando no preview, com snap no centro), palavras exibidas por vez, velocidade e intensidade da animação.
- **Ajuste de sincronização** global de ±2 s e edição de texto, início e fim de cada trecho. Ao editar o texto, os tempos das palavras são preservados ou reestimados.
- Trocar de estilo **não altera** texto, tempos nem posição, e pode ser desfeito. Há a opção de manter sua fonte e suas cores ao trocar.

### Exportação
- **Vídeo** com legendas, áudio mixado e resolução original, 1080p, 720p ou 480p; qualidade alta, média ou baixa; 24, 30 ou 60 quadros por segundo.
- Formatos disponíveis conforme o navegador: WebM (VP9 ou VP8) e MP4.
- Estimativa de tamanho, progresso com tempo restante e cancelamento.
- Pausa automática quando a aba fica oculta, retomando ao voltar. Bloqueio de suspensão da tela quando o navegador oferece suporte.
- **SRT** e **VTT** das legendas, já com os tempos da timeline.
- A duração é gravada no cabeçalho dos arquivos WebM.

### PWA
- Instalável pelos recursos do próprio navegador (por exemplo, o menu do Chrome).
- Cache completo do aplicativo, inclusive fontes: edição e exportação funcionam **offline**.
- Aviso de nova versão (a atualização só ocorre quando você confirma) e confirmação antes de fechar com um projeto aberto.

---

## Atalhos de teclado

| Ação | Atalho |
|---|---|
| Reproduzir / pausar | <kbd>Espaço</kbd> |
| Dividir no playhead | <kbd>S</kbd> |
| Excluir clipe ou trecho selecionado | <kbd>Delete</kbd> |
| Excluir e fechar o espaço | <kbd>Shift</kbd> + <kbd>Delete</kbd> |
| Desfazer / refazer | <kbd>Ctrl</kbd> + <kbd>Z</kbd> / <kbd>Ctrl</kbd> + <kbd>Shift</kbd> + <kbd>Z</kbd> (ou <kbd>Ctrl</kbd> + <kbd>Y</kbd>) |
| Avançar / voltar 1 quadro (1 s com <kbd>Shift</kbd>) | <kbd>→</kbd> / <kbd>←</kbd> |
| Zoom do preview: aproximar / afastar / 100% | <kbd>+</kbd> / <kbd>−</kbd> / <kbd>0</kbd> |
| Fechar painéis | <kbd>Esc</kbd> |

---

## Tecnologias utilizadas

O projeto **não tem etapa de build nem dependências instaladas via npm**.

- **HTML5, CSS3 e JavaScript** (ES Modules), sem frameworks.
- **Canvas 2D**: renderização das legendas (preview e exportação) e composição dos quadros exportados.
- **Web Audio API**: mixagem, ganho por clipe e destino de gravação.
- **MediaRecorder**: gravação do vídeo exportado.
- **Service Worker e Web App Manifest**: PWA e uso offline.
- [**Transformers.js**](https://github.com/huggingface/transformers.js) (Hugging Face, versão 3.1.2, carregado via CDN jsDelivr) executando modelos **Whisper** (OpenAI) em formato ONNX, na versão `onnx-community`.
- **Fontes locais** (subconjunto latino): Inter, Montserrat, Roboto Mono e Playfair Display, distribuídas pelo [Fontsource](https://fontsource.org) sob a SIL Open Font License.
- **Node.js** (opcional, apenas para desenvolvimento): script `tools/update-sw.mjs`.

---

## Instalação e execução

### Requisitos
- Um navegador moderno. O desenvolvimento e os testes foram feitos no **Chromium/Chrome**; outros navegadores não foram validados.
- Um servidor HTTP estático. O app usa ES Modules e Service Worker, que **não funcionam abrindo `index.html` diretamente** (`file://`). O Service Worker exige `localhost` ou **HTTPS**.
- Internet na **primeira** transcrição (para baixar a biblioteca e o modelo do Whisper). Depois disso, o modelo fica salvo no cache do navegador.

### Executar localmente

```bash
git clone <url-do-repositorio>
cd <pasta-do-repositorio>

python3 -m http.server 8080
```

Abra <http://localhost:8080> no navegador. Qualquer outro servidor HTTP estático também serve.

### Instalar como aplicativo
Com o app aberto em `localhost` ou em um endereço HTTPS, use a instalação do próprio navegador (no Chrome, o menu **⋮ → Salvar e compartilhar → Instalar página como app** ou o ícone de instalação na barra de endereço; os nomes dos menus variam conforme a versão).

### Publicar
Envie a pasta inteira para qualquer hospedagem estática com HTTPS (por exemplo, GitHub Pages, Netlify ou Cloudflare Pages). Não há etapa de build.

### Depois de alterar arquivos do app
O Service Worker guarda os arquivos por versão. Sempre que você modificar qualquer arquivo, rode:

```bash
node tools/update-sw.mjs
```

O script recalcula a lista de arquivos do cache e a versão do Service Worker. Os usuários verão o aviso de nova versão e escolherão quando atualizar. Durante o desenvolvimento, você também pode usar *DevTools → Application → Service Workers → Update on reload*.

---

## Estrutura do projeto

```text
.
├── index.html               # Marcação da aplicação
├── manifest.json            # Manifesto do PWA (nome, ícones, cores, capturas)
├── service-worker.js        # Cache offline (bloco gerado por tools/update-sw.mjs)
├── tools/
│   └── update-sw.mjs        # Gera a lista de pré-cache e a versão do Service Worker
├── css/
│   ├── fonts.css            # @font-face das fontes locais
│   ├── style.css            # Variáveis, layout, cabeçalho, painéis, modais
│   ├── editor.css           # Preview, zoom, lista de legendas, galeria de estilos, inspector
│   ├── timeline.css         # Timeline, faixas, clipes, régua
│   └── responsive.css       # Layout para celular (barra inferior e painéis deslizantes)
├── js/
│   ├── app.js               # Ponto de entrada
│   ├── state.js             # Estado global e referências do DOM
│   ├── project.js           # Modelo: mídias, faixas, clipes e operações de edição
│   ├── history.js           # Desfazer / refazer
│   ├── editor.js            # Ações de edição e atualização da interface
│   ├── engine.js            # Reprodução: relógio mestre + vídeo e áudios sincronizados
│   ├── audio-graph.js       # Grafo Web Audio (ganho por clipe, preview e exportação)
│   ├── player.js            # Importação de mídia e controles de reprodução
│   ├── viewport.js          # Encaixe do preview (contain) e zoom / pan de visualização
│   ├── timeline.js          # Desenho da timeline, zoom e scrub
│   ├── clip-drag.js         # Mover clipes, alças de corte e snap
│   ├── clip-panel.js        # Aba Editar, lista de mídias e barra de ferramentas
│   ├── cue-model.js         # Legendas por mídia projetadas na timeline
│   ├── cues.js              # Lista e edição dos trechos de legenda
│   ├── subtitle-words.js    # Tempos por palavra (estimativa, edição, agrupamento)
│   ├── subtitle-styles.js   # Os 10 estilos prontos de legenda
│   ├── subtitle-renderer.js # Renderizador único de legendas (preview e exportação)
│   ├── subtitles.js         # Legendas no preview, inspector e galeria de estilos
│   ├── whisper.js           # Transcrição local com Whisper
│   ├── whisper-cues.js      # Converte o resultado do Whisper em legendas
│   ├── export.js            # Exportação de vídeo, SRT e VTT
│   ├── webm-fix.js          # Grava a duração no cabeçalho de arquivos WebM
│   ├── keyboard.js          # Atalhos de teclado
│   ├── pwa.js               # Service Worker, aviso de atualização e indicador offline
│   └── clock.js, ui.js, utils.js
└── assets/
    ├── fonts/               # Fontes locais (.woff2)
    ├── icons/               # Ícones do PWA, favicon e ícone iOS
    └── images/              # Capturas de tela usadas pelo manifesto
```

### Como as peças se encaixam
1. `project.js` guarda o modelo (clipes com faixa, posição, corte, velocidade e volume). As ações em `editor.js` alteram o modelo, registram o histórico e redesenham a interface.
2. `engine.js` usa um **relógio mestre** (o tempo da timeline). O `<video>` visível e um `<audio>` por faixa de áudio são "seguidores" que o motor mantém no ponto certo.
3. `subtitle-renderer.js` desenha as legendas em canvas, em função apenas do tempo. É chamado por `subtitles.js` (preview) e `export.js` (vídeo final), o que garante que os dois resultem na mesma imagem.

---

## Limitações conhecidas

- **A exportação acontece em tempo real**: um vídeo de 1 minuto leva cerca de 1 minuto. A aba precisa continuar aberta (se for ocultada, a exportação pausa e retoma ao voltar).
- O formato **MP4** depende do codec que o navegador oferece, e pode não ser H.264.
- O **projeto não é salvo**: ao fechar a página, a edição se perde (o app pede confirmação antes de fechar).
- Para a transcrição, o áudio é extraído inteiro na memória: arquivos acima de **700 MB** são recusados, com a orientação de extrair o áudio antes.
- Faixas de vídeo funcionam como camadas opacas (sem transparência ou picture-in-picture).
- Os tempos por palavra do Whisper dependem de existir a variante `_timestamped` do modelo escolhido; sem ela, os tempos das palavras são estimados.
- O repositório ainda **não possui testes automatizados**: valide manualmente após alterações (importar vídeo horizontal e vertical, editar, gerar legendas, exportar e conferir o resultado).

---

## Contribuição

Contribuições são bem-vindas.

1. Faça um *fork* do repositório e crie uma branch para a sua alteração (`git checkout -b minha-melhoria`).
2. Mantenha o estilo do código: JavaScript com ES Modules, módulos pequenos com uma responsabilidade clara e **sem novas dependências** sem necessidade.
3. Teste manualmente, com vídeos horizontais **e** verticais, no preview e na exportação.
4. Rode `node tools/update-sw.mjs` antes de enviar, para que o cache offline inclua seus arquivos.
5. Abra um *pull request* descrevendo o que mudou e como testar.

Para relatar problemas, abra uma *issue* com o navegador e o sistema usados, os passos para reproduzir e, se possível, as características do vídeo (resolução e formato).

---

## Créditos

- [Whisper](https://github.com/openai/whisper), da OpenAI, e [Transformers.js](https://github.com/huggingface/transformers.js), da Hugging Face.
- Fontes Inter, Montserrat, Roboto Mono e Playfair Display, via [Fontsource](https://fontsource.org), sob a SIL Open Font License.
