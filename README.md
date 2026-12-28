# Streaming Anti-Hijack

> Defesa em camadas contra popup, popunder e sequestro de clique (*click-hijack*) em sites de streaming.

Um userscript para **Tampermonkey / Violentmonkey** que neutraliza as táticas de anúncio mais agressivas dos sites de filmes e séries: aquela nova aba que abre do nada, o clique no player que vira propaganda, o overlay invisível por cima do vídeo e os popunders que ficam empilhando janela. Tudo isso **sem depender de adblock** — o próprio script corta as requisições de rede das *ad networks*.

<p>
  <img alt="version" src="https://img.shields.io/badge/version-5.0-f59e0b">
  <img alt="tampermonkey" src="https://img.shields.io/badge/Tampermonkey-compat%C3%ADvel-00485b">
  <img alt="license" src="https://img.shields.io/badge/license-MIT-blue">
</p>

---

## Instalação

1. Instale a extensão [**Tampermonkey**](https://www.tampermonkey.net/) (ou [Violentmonkey](https://violentmonkey.github.io/)) no seu navegador.
2. Clique no link abaixo — a extensão abre a tela de instalação automaticamente:

   ### 👉 [**Instalar Streaming Anti-Hijack**](https://raw.githubusercontent.com/ferpgshy/streaming-anti-hijack/main/streaming-anti-hijack.user.js)

3. Confirme em **Instalar**. Pronto.

> **Atualização automática:** depois de instalado, o Tampermonkey verifica o repositório de tempos em tempos e puxa a nova versão sozinho sempre que o `@version` do script subir. Você **nunca mais precisa reinstalar** — só instalar uma vez.

> ⚠️ **Não cole o código à mão no editor do Tampermonkey.** Script colado manualmente não fica vinculado ao GitHub e a atualização automática pode nunca engatar — você fica preso numa versão velha sem saber. Sempre instale **pelo link acima**. Se você colou no passado: apague o script e instale de novo pelo link (é uma vez só).

---

## Por que ele existe

Sites de streaming gratuito vivem de anúncio, e os piores usam técnicas que passam por cima de adblock comum:

- `window.open()` disparado no primeiro clique da página (popunder);
- links e formulários que redirecionam pra fora no `mousedown`;
- overlays transparentes de tela cheia por cima do player (você acha que clicou no play, clicou no anúncio);
- iframes `sandbox="allow-popups"` que escapam pra abrir aba;
- push notifications e service workers de propaganda;
- falsos diálogos de permissão ("Permitir / Cancelar") desenhados na própria página;
- anti-devtools que trava o F12 num loop de `debugger` e bloqueio do botão direito;
- detecção de adblock que troca de tática quando percebe que está bloqueada.

Este script trata **cada uma dessas camadas** de forma independente, e só age nos sites que você configurar — no resto da web ele fica inerte.

---

## Como funciona

O script roda em `document-start` e decide um **modo de operação** por contexto:

| Modo | Quando | O que faz |
|------|--------|-----------|
| `full`  | Site da sua lista, players conhecidos e iframes filhos deles | Todas as camadas ativas |
| `light` | Iframe de origem desconhecida | Só o bloqueio de popup |
| *(nenhum)* | Resto da web | Não toca em nada |

As camadas de defesa:

- **0 · Anti-detecção** — toda função sobrescrita responde `toString()` como se fosse nativa, então o *ad script* não percebe que foi bloqueado e não parte pro plano B.
- **1 · `window.open` travado** — devolve uma "janela fake" (`closed: false`) pra fingir sucesso e o anúncio não tentar outro método. Exceção: o **botão de download do próprio player**. Vale pra player da lista e também pra espelho com domínio novo que ainda não está nela, desde que o endereço seja do mesmo host e carregue o mesmo código do vídeo (`/e/abc123…` → `/download/abc123…`). A aba que abre já nasce protegida. No site de streaming continua tudo travado, senão voltaria o *tabunder* clássico.
- **2 · Blindagem de iframes** — todo iframe same-origin recebe as mesmas travas da página no instante da inserção (inclusive via `innerHTML`, `srcdoc`, `blob:`, `<object>` e shadow DOM), no acesso via `contentWindow` e no `load`. O truque do "iframe limpo" não passa.
- **3 · Cliques sintéticos** — `click()`, `dispatchEvent` e eventos não confiáveis apontando pra links externos são barrados.
- **4 · Forms fantasma** — `form.submit()` / `requestSubmit()` pra domínio externo são bloqueados.
- **5 · `<base target>`** — neutraliza o redirect por header `<base>`.
- **6 · Flags de popunder** — marca como "já carregado" as *flags* dos popunders mais conhecidos.
- **7–8 · Cliques reais e `beforeunload`** — intercepta a navegação externa no `pointerdown`/`mousedown` e recusa *traps* de saída de página. Link externo não fica bloqueado pra sempre: o 1º clique é barrado com um aviso na tela, e **clicar de novo no mesmo link em até 5s deixa passar** — é assim que você chega na página de download legítima do player. Clique feito por script não conta, e se o site trocar o `href` no meio, vale o endereço que você viu. Mesmo no clique permitido os scripts do site não rodam, então ele não consegue pegar carona pra te mandar pra outro lugar. O `beforeunload` do site ainda roda (é onde o player salva o progresso), só não consegue mais prender a aba.
- **9 · Push / Service Worker** — nega permissão de notificação e bloqueia registro de SW de anúncio.
- **10 · Overlays invisíveis** — o "vidro" transparente por cima do player perde o clique, que atravessa e chega no vídeo. Nada é removido da página, e a heurística **preserva o player e o fullscreen**.
- **11 · Bloqueio de rede** — corta `fetch`, `XHR`, `sendBeacon`, imagem, script e iframe de *ad networks* conhecidas, e o que vem de TLD-lixo (dentro do player só script, porque o vídeo pode morar num desses). É esta camada que faz o script se sustentar **em Chrome puro, sem adblock nenhum**.
- **12 · Resquícios cosméticos** — remove os falsos diálogos de permissão ("Permitir / Cancelar") banner cuja imagem venha de domínio de anúncio e caixa flutuante de anúncio em iframe. Esses elementos chegam prontos no HTML parseado, então escapam dos hooks de rede — aqui eles são detectados pelo template do *ad network* (`data-onopen` / `data-onclose` / `data-area`) e arrancados do DOM.
- **13 · Anti anti-devtools** — sites rodam `new Function('debugger')()` em loop pra travar o F12 no breakpoint. Todo código criado dinamicamente (`Function`, `setTimeout`/`setInterval` com string) passa por um filtro que arranca o `debugger`, e o site também não consegue mais limpar o console pra esconder rastro.
- **14 · Botão direito livre** — o script registra o listener de `contextmenu` antes de qualquer script do site e impede os bloqueadores de botão direito de rodarem. O menu nativo do navegador (Inspecionar etc.) volta a abrir.
- **15 · Filtro de qualidade** — título com tarja **CAM / TS / TC** (aquela gravação tremida feita dentro do cinema) simplesmente não aparece na listagem. O card inteiro some — capa, nome, o link todo — tanto na grade quanto no carrossel, inclusive no que carrega depois por scroll. Configurável em `HIDE_QUALITY_TAGS`.
- **16 · Redirecionamento da aba** — o site mandar a aba atual pro anúncio (`location = ...`, `<meta refresh>`, sequestro do botão voltar) é cancelado, com um aviso e um botão **Abrir** caso fosse legítimo. Depende da Navigation API (Chrome 102+, Firefox 147+, Safari 26.2+); em navegador mais antigo essa camada não atua.

---

## Configuração

Toda a configuração fica no topo do arquivo, em blocos bem sinalizados. Não precisa entender o resto do código.

### Adicionar um site

Em `SITES`, adicione o **nome-base** do site (sem TLD). O regex casa com qualquer terminação, então uma linha já cobre todas as trocas de domínio:

```js
const SITES = [
  /pobreflix/i,     // pega pobreflix.* em qualquer TLD
  /redecanais/i,    // .gs .tw .la .in ... todos de uma vez
  /meunovosite/i,   // <- adicione o seu aqui
];
```

### Player em domínio separado

Se o player de um site ficar num domínio próprio (veja em `F12 › Elements` o `<iframe src=...>`), adicione em `PLAYER_HOSTS`. Host dessa lista é **exceção total**: navegar até ele nunca é bloqueado (nem pelo clique 2×) e, dentro dele, o modo `full` protege contra os anúncios do próprio player.

Byse/Filemoon, DoodStream, MixDrop e Streamtape — com seus dezenas de domínios-espelho — já vêm cobertos por padrão:

```js
const PLAYER_HOSTS = [
  /\bbyse[a-z]*\./i,    // pool rotativo bysebuho, bysefujedu, bysezoxexe...
  /\bdoods?\./i,        // dood.to .li .watch, doods.pro...
  /mixdrop/i,           // + mixdrp, mixdroop, m1xdrop, CDNs md*...
  /streamtape/i,        // + strtape, strcloud, tapecontent...
  /meu-player\.xyz/i,   // <- adicione o seu aqui
];
```

### Whitelist

Links externos que você **quer** que funcionem (ex.: Discord) vão em `ALLOW`:

```js
const ALLOW = [
  /discord\.gg/i,
];
```

### Esconder filmes CAM (filtro de qualidade)

Filme gravado na sala de cinema costuma vir marcado com uma tarja no card. No pobreflix, por exemplo, o card é assim:

```html
<div class="swiper-slide">
  <a href="/filmes/online/moana-dublado-72985/">
    <div class="top"><div>CAM</div><div>DUB</div></div>   <!-- <- a tarja -->
    <div class="info"><h3>Moana</h3><p>2026</p></div>
  </a>
</div>
```

O script acha essa tarja, sobe até o card inteiro e esconde. Edite as siglas em `HIDE_QUALITY_TAGS`:

```js
const HIDE_QUALITY = true;   // false desliga a camada
const HIDE_QUALITY_TAGS = /(^|\W)(CAM|CAMRIP|HDCAM|TS|HDTS|TELESYNC|TC|TELECINE|HDTC)(\W|$)/i;
//                                 ^ tire ou acrescente aqui (ex.: |LEG pra esconder legendado)
```

Funciona em qualquer site da lista, não só no pobreflix — a busca é pelo **texto** da tarja (ou `alt` da imagem, `data-quality`, `Título (CAM)`), não pela classe CSS. Três travas evitam esconder o que não é card:

- o card precisa ter **pôster e link pra outra página**, e se repetir na grade ou carrossel. A página do próprio filme nunca some, mesmo mostrando "CAM";
- o título sozinho nunca conta como tarja (existe filme chamado *Cam*, de 2018 — ele continua aparecendo);
- a subida para no item que tem um irmão parecido do lado, então some **um card**, nunca a fileira inteira.

O card é escondido com `display:none`, não removido do DOM: o Swiper ignora slide escondido quando calcula o carrossel, enquanto remover o nó no meio da vida dele deixaria buraco na rolagem. Cada card escondido vira uma linha no console e fica marcado com `data-ahj-quality="CAM"`, então dá pra conferir no `F12 › Elements` o que sumiu.

### Ajustes finos

| Flag | Padrão | Efeito |
|------|--------|--------|
| `NETWORK_BLOCK` | `true` | Bloqueio de rede autossuficiente (não depende de adblock) |
| `PROTECT_UNKNOWN_IFRAMES` | `true` | Protege também iframes de origem indeterminada. Se quebrar login em popup de algum site normal, mude pra `false` |
| `HIDE_QUALITY` | `true` | Esconde da listagem os títulos com tarja CAM/TS/TC |

---

## Verificando que está funcionando

Abra o **Console** (`F12 › Console`) num site da lista. Você vai ver logs em laranja:

```
[AntiHijack v5] MODO FULL ativo em TOP -> https://...
[AntiHijack v5] window.open BLOQUEADO em [full:...] -> https://ad...
[AntiHijack v5] armadilha invisível neutralizada: <div ...>
[AntiHijack v5] qualidade [CAM] escondida -> Moana
```

Cada linha é uma tentativa de sequestro que foi barrada.

---

## Contribuindo

Encontrou um site novo ou um player que escapou? Abra uma [issue](https://github.com/ferpgshy/streaming-anti-hijack/issues) com o domínio, ou mande um PR adicionando o padrão em `SITES` / `PLAYER_HOSTS`.

Ao alterar o script, **suba o número em `@version`** no cabeçalho — é isso que dispara a atualização automática em quem já tem instalado.

---

## Aviso

Este projeto é uma ferramenta **defensiva**, feita para melhorar a segurança e a experiência de navegação do próprio usuário contra anúncios abusivos. Ele não altera nem redistribui o conteúdo de nenhum site.

---

## Licença

[MIT](LICENSE) © ferpgshy
