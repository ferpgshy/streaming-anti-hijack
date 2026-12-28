// ==UserScript==
// @name         Streaming Anti-Hijack
// @namespace    pgshy.antihijack
// @version      5.0
// @description  Defesa em camadas contra popup/popunder/click-hijack em sites de streaming, com filtro de qualidade (CAM/TS). Lista de sites configurável.
// @author       ferpgshy
// @homepageURL  https://github.com/ferpgshy/streaming-anti-hijack
// @supportURL   https://github.com/ferpgshy/streaming-anti-hijack/issues
// @updateURL    https://raw.githubusercontent.com/ferpgshy/streaming-anti-hijack/main/streaming-anti-hijack.user.js
// @downloadURL  https://raw.githubusercontent.com/ferpgshy/streaming-anti-hijack/main/streaming-anti-hijack.user.js
// @match        *://*/*
// @run-at       document-start
// @grant        none
// ==/UserScript==

(function () {
  'use strict';

  // ================================================================
  // CONFIG — ADICIONE SEUS SITES AQUI (uma linha por site)
  // O regex casa com qualquer TLD, então "redecanais" pega
  // redecanais.gs, redecanais.tw, redecanais.la, etc.
  // ================================================================
  const SITES = [
    // --- Pobreflix e variações ---
    /pobreflix/i,
    /pobretv/i,
    // --- Redecanais (troca de TLD direto: .in .gs .tw .la ...) ---
    /redecanais/i,
    /redecanal/i,
    // --- Superflix ---
    /superflix/i,
    /supercine/i,
    // --- Vizer ---
    /vizer/i,
    // --- Overflix / Obaflix / Megaflix / Netcine / Netmovies ---
    /overflix/i,
    /obaflix/i,
    /megaflix/i,
    /megacine/i,
    /\bnetcine/i,
    /\bnetmovies/i,
    // --- Cine Vision / Visioncine / Topflix / Ultracine ---
    /cinevision/i,
    /\bvisioncine/i,
    /topflix/i,
    /ultracine/i,
    // --- Outros do nicho ---
    /mmfilmes/i,
    /filmize/i,
    /filmix/i,
    /starflix/i,
    /youcine/i,
    /comandoflix/i,
    /playseries/i,
    /queroseries/i,
    /querofilmes/i,
    /donflix/i,
    /warezcdn/i,   // provedor de embed muito usado por esses sites
    // Adicione mais aqui conforme encontrar. Use só o NOME (sem TLD)
    // pra pegar todas as trocas de domínio automaticamente.
  ];

  // Domínios de player/embed (F12 > Elements > procura <iframe src=...>)
  // Adicione aqui se o player de algum site ficar em domínio separado.
  // Hosts daqui são EXCEÇÃO total: navegar até eles nunca é bloqueado
  // (nem o clique 2x da camada 7) e dentro deles o modo full protege.
  const PLAYER_HOSTS = [
    // --- Byse / Filemoon (pool de domínios byse*.com rotativo) ---
    /\bbyse[a-z]*\./i,   // bysebuho, bysefujedu, bysezoxexe, bysejikuar...
    /filemoon/i,        // Byse é o player da rede Filemoon
    /q8y5z\.com/i,      // player JW do pobreflix (visto nos logs)
    // --- DoodStream e aliases (dood.to .li .watch, d000d, ds2play...) ---
    /\bdoods?\./i, /doodstream/i, /\bd[o0]{2,5}d\./i, /ds2play/i, /ds2video/i,
    /dooodster/i, /vidply/i, /do7go/i, /vide0\./i,
    // --- MixDrop e aliases/CDNs ---
    /mixdrop/i, /mixdroop/i, /mxdrop/i, /mixdrp/i, /m1xdrop/i,
    /mdy48tn97/i, /mdfx9dc8n/i, /md3b0j6hj/i, /mdzsmutpcvykb/i,
    // --- Streamtape e aliases ---
    /streamtape/i, /strtape/i, /strtpe/i, /streamta\.pe/i, /strcloud/i,
    /(^|\.)stape\./i, /shavetape/i, /tapecontent/i, /adblocktape/i,
    /antiadtape/i, /watchadsontape/i, /tapewithadblock/i, /tapeblocker/i,
    /streamadbl/i,
    // /exemplo-player\.xyz/i,
  ];

  // Links externos que você QUER que funcionem (whitelist):
  const ALLOW = [
    // /discord\.gg/i,
  ];

  // ================================================================
  // FILTRO DE QUALIDADE (camada 15) — some da listagem com os títulos
  // gravados no cinema. A tarja muda de lugar em cada site, então o
  // filtro acha pelo TEXTO dela, não por classe; no pobreflix é assim:
  //   <div class="top"><div>CAM</div><div>DUB</div></div>
  // Adicione/remova siglas aqui (ex.: tire CAM, ponha LEG pra esconder
  // legendado). false em HIDE_QUALITY desliga a camada inteira.
  // ================================================================
  const HIDE_QUALITY = true;
  const HIDE_QUALITY_TAGS = /(^|\W)(CAM|CAMRIP|HDCAM|TS|HDTS|TELESYNC|TC|TELECINE|HDTC)(\W|$)/i;

  // ================================================================
  // BLOQUEIO DE REDE (camada 11) — config. Implementação mais abaixo,
  // depois que matchesSite/isAllowed existirem.
  // ================================================================
  const NETWORK_BLOCK = true; // true = autossuficiente, não depende de adblock

  // TLDs-lixo usados quase só por ad networks (bate com .cfd/.cyou dos logs).
  // No site vale pra script, fetch, XHR e beacon. Dentro do player vale só
  // pra script: CDN de vídeo também mora nesses TLDs. Iframe e imagem só
  // caem pela lista AD_HOSTS.
  const AD_TLDS = /\.(cfd|cyou|sbs|gdn|icu|lol|bond|makeup|hair|skin|beauty|quest|monster|rest|cam|autos|boats|mom|lat|christmas|cricket|country|download|stream|review|date|racing|win|bid|loan|men|click|link|work|kim|party|trade|webcam|science|accountant|faith|zip|mov)$/i;

  // Ad networks / trackers de popunder conhecidos (nome-base, qualquer TLD).
  const AD_HOSTS = [
    /popads/i, /popcash/i, /popunder/i, /propellerads/i, /propeller/i,
    /exoclick/i, /exosrv/i, /juicyads/i, /adsterra/i, /hilltopads/i,
    /clickadu/i, /adnium/i, /trafficstars/i, /trafficjunky/i, /plugrush/i,
    /admaven/i, /ad-maven/i, /onclickalgo/i, /onclckbdr/i, /onclicka/i,
    /mgid/i, /revcontent/i, /taboola/i, /outbrain/i, /adcash/i,
    /monetag/i, /galaksion/i, /clickaine/i, /richads/i, /coinzilla/i,
    /pushnami/i, /pushwoosh/i, /notix/i, /pushground/i, /datsprings/i,
    /highperformanceformat/i, /displaycontentnetwork/i, /bidgear/i,
  ];

  // Proteção "só popup" em iframes cuja origem não dá pra identificar
  // (Firefox sem ancestorOrigins, referrer vazio). true = mais blindado.
  // Se quebrar login em popup de algum site normal, mude pra false.
  const PROTECT_UNKNOWN_IFRAMES = true;

  const TAG = '%c[AntiHijack v5]', TAG_CSS = 'color:#f59e0b;font-weight:bold';

  // ================================================================
  // NATIVOS — guardados antes de qualquer script da página. Tudo que
  // decide segurança usa estas cópias: a página pode trocar window.URL,
  // RegExp.prototype.test ou Function.prototype.call à vontade.
  // ================================================================
  const { apply, construct } = Reflect;
  const { defineProperty, getOwnPropertyDescriptor: descOf } = Object;
  const $URL = URL, $exec = RegExp.prototype.exec, $now = Date.now, $clog = console.log;
  const $add = EventTarget.prototype.addEventListener;
  const $setTimeout = window.setTimeout, $setInterval = window.setInterval;
  const $getAttr = Element.prototype.getAttribute, $setAttr = Element.prototype.setAttribute;
  const $open = window.open;
  const getter = (proto, prop) => { const d = descOf(proto, prop); return d && d.get; };
  const $baseURI = getter(Node.prototype, 'baseURI');
  const $parent = getter(Node.prototype, 'parentNode');
  const $path = Event.prototype.composedPath;
  const $prevent = Event.prototype.preventDefault, $stop = Event.prototype.stopImmediatePropagation;
  const $getLen = getter(window, 'length');
  const urlGet = {};
  for (const k of ['protocol', 'hostname', 'host', 'href', 'pathname', 'search']) urlGet[k] = getter($URL.prototype, k);

  const IS_TOP = window.top === window.self;
  const HOST = location.hostname;
  const now = () => apply($now, Date, []);
  const later = (fn, ms) => apply($setTimeout, window, [fn, ms]);
  const listen = (t, type, fn) => { try { apply($add, t, [type, fn, true]); } catch (e) {} };
  const attr = (el, name) => { try { return apply($getAttr, el, [name]); } catch (e) { return null; } };
  const reTest = (re, s) => { re.lastIndex = 0; return apply($exec, re, [s]) !== null; };

  // Log só com texto (nó vivo no console vaza memória) e sem repetir a
  // mesma linha em rajada: loop de anti-debug gerava milhares por segundo.
  const logged = new Map();
  function log(msg, detail) {
    const key = msg + '|' + (detail === undefined ? '' : detail), t = now();
    if (t - (logged.get(key) || 0) < 1500) return;
    if (logged.size > 300) logged.clear();
    logged.set(key, t);
    apply($clog, console, detail === undefined ? [TAG, TAG_CSS, msg] : [TAG, TAG_CSS, msg, String(detail).slice(0, 200)]);
  }
  const describe = (el) => {
    try { return '<' + el.localName + (el.id ? ' id="' + el.id + '"' : '') + (attr(el, 'class') ? ' class="' + attr(el, 'class') + '"' : '') + '>'; } catch (e) { return '?'; }
  };

  // ================================================================
  // URLs E DOMÍNIOS
  // ================================================================
  function parse(url, base) {
    try {
      const u = new $URL(url, base || apply($baseURI, document, []) || location.href), o = {};
      for (const k in urlGet) o[k] = apply(urlGet[k], u, []);
      if (o.hostname.endsWith('.')) o.hostname = o.hostname.slice(0, -1);
      return o;
    } catch (e) { return null; }
  }
  const isHttp = (u) => !!u && (u.protocol === 'http:' || u.protocol === 'https:');

  // Domínio registrável aproximado: em "x.com.br" e em hospedagem
  // compartilhada o "site" tem um rótulo a mais, senão qualquer .com.br
  // passaria por interno.
  const SUFFIX2 = /\.((com?|net|org|gov|edu|art|blog|tv|eco|app|log|wiki|flix)\.[a-z]{2}|blogspot\.com|github\.io|pages\.dev|workers\.dev|vercel\.app|netlify\.app|web\.app|herokuapp\.com|cloudfront\.net|b-cdn\.net|r2\.dev)$/i;
  function siteOf(host) {
    if (/^[\d.]+$/.test(host) || host.includes(':')) return host;
    return host.split('.').slice(reTest(SUFFIX2, host) ? -3 : -2).join('.');
  }
  const SITE = siteOf(HOST);

  const hitsAny = (list, str) => { for (let i = 0; i < list.length; i++) if (reTest(list[i], str)) return true; return false; };
  const matchesSite = (str) => !!str && (hitsAny(SITES, str) || hitsAny(PLAYER_HOSTS, str));

  // Destino confiável: o nome da lista tem que estar no domínio de verdade.
  // "pobreflix.anuncio.com" contém o nome, mas quem manda é anuncio.com.
  const trusted = new Map();
  function isListedDest(host) {
    let r = trusted.get(host);
    if (r !== undefined) return r;
    r = false;
    const start = host.length - siteOf(host).length;
    for (const list of [SITES, PLAYER_HOSTS]) for (let i = 0; i < list.length && !r; i++) {
      list[i].lastIndex = 0;
      const m = apply($exec, list[i], [host]);
      if (m && m.index + m[0].length > start) r = true;
    }
    if (trusted.size > 500) trusted.clear();
    trusted.set(host, r);
    return r;
  }
  const isAllowed = (u) => isHttp(u) && hitsAny(ALLOW, u.host + u.pathname);
  const sameSite = (host) => host === HOST || siteOf(host) === SITE;
  const isExternal = (u) => isHttp(u) && !sameSite(u.hostname) && !isListedDest(u.hostname);
  // blob:/data:/about:/javascript: escondem o destino real
  const isOpaque = (u) => !u || !isHttp(u);
  const isFile = (u) => isHttp(u) && /\.(mp4|mkv|avi|webm|m4v|mov|ts|m3u8|mp3|srt|vtt|zip|rar|7z|torrent)$/i.test(u.pathname);

  // ================================================================
  // GATE — modo por contexto:
  //   'full'  : site da lista, players conhecidos, iframes filhos deles
  //             e a aba de download aberta por um player protegido
  //   'light' : iframe de origem desconhecida (só bloqueio de popup)
  //   null    : resto da web, não toca em nada
  // ================================================================
  const ADOPT = Symbol.for('ahj.tab');
  let adopted = false;
  function getMode() {
    if (matchesSite(HOST)) return 'full';
    if (!IS_TOP) {
      try {
        const ao = location.ancestorOrigins;
        if (ao) {
          for (let i = 0; i < ao.length; i++) { const u = parse(ao[i]); if (u && matchesSite(u.hostname)) return 'full'; }
          return null; // ancestrais conhecidos e nenhum é da lista
        }
      } catch (e) {}
      try {
        if (document.referrer && matchesSite(parse(document.referrer).hostname)) return 'full';
      } catch (e) {}
      return PROTECT_UNKNOWN_IFRAMES ? 'light' : null;
    }
    // Aba aberta pelo botão de download: herda a proteção do player que a
    // abriu (marca deixada em openForPlayer), sem depender de lista.
    try { adopted = !!descOf(window, ADOPT) || sessionStorage.getItem('ahj.tab') === '1'; } catch (e) {}
    if (adopted) { try { sessionStorage.setItem('ahj.tab', '1'); } catch (e) {} return 'full'; }
    return null;
  }

  const MODE = getMode();
  if (!MODE) return;
  const FULL = MODE === 'full';

  const IS_SITE_HOST = hitsAny(SITES, HOST);
  const IS_PLAYER_HOST = !IS_SITE_HOST && hitsAny(PLAYER_HOSTS, HOST);
  // Aba própria do player (página de download)
  const PLAYER_TAB = IS_TOP && (adopted || IS_PLAYER_HOST);
  // Iframe de terceiro dentro do site: player, ou anúncio se passando por um
  const FOREIGN_FRAME = !IS_TOP && !(() => {
    try {
      const ao = location.ancestorOrigins;
      const u = parse(ao && ao.length ? ao[ao.length - 1] : document.referrer);
      return u && siteOf(u.hostname) === SITE;
    } catch (e) { return false; }
  })();

  // ================================================================
  // CAMADA 0 — ANTI-DETECÇÃO
  // Ad scripts checam ('' + window.open).includes('[native code]') pra
  // detectar bloqueador e trocar de tática. Toda função nossa copia nome,
  // length e toString() da nativa, inclusive visto de um iframe filho.
  // ================================================================
  const disguise = new WeakMap(); // função nossa -> nativa que ela imita
  function wrap(native, impl) {
    // método abreviado: sem .prototype e não construível, como as nativas
    const fn = { f(...args) { return impl(this, args, native); } }.f;
    for (const k of ['name', 'length']) { const d = descOf(native, k); if (d) defineProperty(fn, k, d); }
    disguise.set(fn, native);
    return fn;
  }
  function patch(obj, name, impl) {
    try {
      const d = obj && descOf(obj, name);
      if (!d || typeof d.value !== 'function') return;
      defineProperty(obj, name, { ...d, value: wrap(d.value, impl) });
    } catch (e) {}
  }
  function patchAccessor(obj, name, { get, set }) {
    try {
      const d = obj && descOf(obj, name);
      if (!d || !d.configurable) return;
      defineProperty(obj, name, { ...d, get: get && d.get ? wrap(d.get, get) : d.get, set: set && d.set ? wrap(d.set, set) : d.set });
    } catch (e) {}
  }

  // ================================================================
  // AVISO NA PÁGINA — o usuário comum não olha o console. Fica num shadow
  // root fechado: a página não lê nem clica no botão por conta própria.
  // ================================================================
  let toastBox = null;
  function toast(msg, action) {
    if (!FULL || !document.documentElement) return;
    try {
      if (!toastBox) {
        const host = document.createElement('div');
        const root = apply($attachShadow, host, [{ mode: 'closed' }]);
        const box = document.createElement('div'), text = document.createElement('span'), btn = document.createElement('button');
        apply($setAttr, host, ['style', 'all:initial;position:fixed;left:50%;bottom:24px;transform:translateX(-50%);z-index:2147483647;max-width:90vw;pointer-events:none']);
        box.style.cssText = 'display:flex;gap:12px;align-items:center;background:#111;color:#f59e0b;font:13px/1.4 system-ui,sans-serif;padding:10px 16px;border-radius:8px;box-shadow:0 4px 16px rgba(0,0,0,.5)';
        btn.style.cssText = 'pointer-events:auto;cursor:pointer;border:0;border-radius:6px;background:#f59e0b;color:#111;font:600 13px system-ui,sans-serif;padding:6px 12px';
        btn.textContent = 'Abrir';
        box.append(text, btn); root.appendChild(box);
        toastBox = { host, text, btn, timer: 0, run: null };
        listen(btn, 'click', (ev) => {
          if (!ev.isTrusted || !toastBox.run) return;
          const run = toastBox.run; hideToast(); run();
        });
      }
      toastBox.text.textContent = '🛡️ ' + msg;
      toastBox.btn.style.display = action ? '' : 'none';
      toastBox.run = action || null;
      document.documentElement.appendChild(toastBox.host);
      clearTimeout(toastBox.timer);
      toastBox.timer = later(hideToast, action ? 6000 : 2800);
    } catch (e) {}
  }
  function hideToast() { if (toastBox) { toastBox.run = null; try { toastBox.host.remove(); } catch (e) {} } }
  const $attachShadow = Element.prototype.attachShadow;

  // ================================================================
  // CAMADA 1 — window.open TRAVADO + FALSO SUCESSO
  // Janela fake que parece viva (closed:false) pra o ad script achar
  // que funcionou e não tentar fallback.
  // ================================================================
  const fakeWindow = (() => {
    const noop = () => {};
    const doc = { write: noop, writeln: noop, open: () => doc, close: noop, body: {}, head: {}, title: '' };
    const loc = { href: 'about:blank', assign: noop, replace: noop, reload: noop, toString: () => 'about:blank' };
    const known = { closed: false, location: loc, document: doc, opener: null, name: '', length: 0, innerWidth: 1280, innerHeight: 720, outerWidth: 1280, outerHeight: 800, [Symbol.toStringTag]: 'Window' };
    const fake = new Proxy({}, {
      get(t, p) {
        if (p === 'window' || p === 'self' || p === 'top' || p === 'parent' || p === 'frames') return fake;
        if (p in known) return known[p];
        if (p === 'then' || p === 'toJSON') return undefined; // senão "await open()" trava pra sempre
        if (p === Symbol.toPrimitive) return () => '[object Window]';
        return typeof p === 'symbol' ? undefined : noop;
      },
      set: () => true,
      has: () => true,
    });
    return fake;
  })();

  let gesture = 0, gestureAt = 0, openedIn = -1; // gesto real atual e o último que já abriu aba
  const clicking = () => {
    try { if (navigator.userActivation) return navigator.userActivation.isActive; } catch (e) {}
    return now() - gestureAt < 1500;
  };

  // Código do vídeo na URL: /e/tcyz5aymb3td e /download/tcyz5aymb3td dividem o mesmo
  const idTokens = (str) => str.split(/[^A-Za-z0-9]+/).filter((t) => t.length >= 10 || (t.length >= 8 && /\d/.test(t)));
  const noHash = (href) => href.split('#')[0];

  // O open veio de um botão do PRÓPRIO player? Os espelhos trocam de
  // domínio toda hora, então a regra é de estrutura, não de lista:
  //   - nunca pra URL que esconde o destino (about:blank, blob:...), nem
  //     duplicando a página atual ou a do site (isso é popunder/tabunder);
  //   - host de player da lista e aba de download: qualquer página do
  //     mesmo site; na aba, também arquivo direto (.mp4 num CDN);
  //   - iframe de player fora da lista: mesmo host E mesmo código de vídeo.
  function isPlayerOwnOpen(u) {
    if (!isHttp(u) || IS_SITE_HOST) return false;
    if (noHash(u.href) === noHash(location.href)) return false;
    if (document.referrer && noHash(u.href) === noHash(document.referrer)) return false;
    if (PLAYER_TAB && isFile(u)) return true;
    if (IS_PLAYER_HOST || PLAYER_TAB) return sameSite(u.hostname);
    if (!FOREIGN_FRAME || u.host !== location.host) return false;
    const ids = idTokens(location.pathname + location.search);
    return idTokens(u.pathname).some((t) => ids.includes(t));
  }

  // Abre a aba e deixa a marca que o script lê ao iniciar lá dentro. Só dá
  // pra marcar tendo a janela na mão, então o noopener é refeito depois.
  function openForPlayer(href) {
    const w = apply($open, window, [href, '_blank']);
    try { defineProperty(w, ADOPT, { value: 1 }); } catch (e) {}
    try { w.opener = null; } catch (e) {}
  }

  function guardedOpen(self, args, native) {
    let url = '', target = '', features = '';
    try {
      if (args.length && args[0] !== undefined) url = `${args[0]}`; // converte UMA vez: toString() com estado não engana
      if (args[1] !== undefined) target = `${args[1]}`;
      if (args[2] !== undefined && args[2] !== null) features = `${args[2]}`;
    } catch (e) { return null; }
    const u = url ? parse(url) : null;
    const noopener = /\bno(opener|referrer)\b/i.test(features);

    if (/^_(self|parent|top)$/i.test(target)) {
      if (isHttp(u) && (!isExternal(u) || isAllowed(u))) return apply(native, self, [url, target, features]);
      log('window.open(' + target + ') BLOQUEADO ->', url);
      return fakeWindow;
    }
    if (isAllowed(u) && clicking()) { log('window.open liberado (ALLOW) ->', u.href); return apply(native, self, [url, target, features]); }
    if (FULL && isPlayerOwnOpen(u) && clicking() && openedIn !== gesture) {
      openedIn = gesture;
      log('window.open PERMITIDO (player) ->', u.href);
      openForPlayer(u.href);
      return noopener ? null : fakeWindow; // nunca a janela real: "w.location = anúncio" usaria ela
    }
    log('window.open BLOQUEADO em [' + MODE + ':' + HOST + '] ->', url || 'about:blank');
    if (!isPlayerOwnOpen(u)) blameLayer();
    // Bloqueio que pode ter sido engano: deixa a decisão com o usuário
    const plausible = isHttp(u) && noHash(u.href) !== noHash(location.href) &&
      (PLAYER_TAB || (FOREIGN_FRAME && u.host === location.host));
    if (plausible && clicking()) toast('Popup bloqueado (' + u.hostname + ')', () => openForPlayer(u.href));
    return noopener ? null : fakeWindow;
  }

  // ================================================================
  // CAMADA 11 — BLOQUEIO DE REDE (autossuficiência sem adblock)
  // Corta fetch / XHR / sendBeacon / script / img / iframe de ad network.
  // Sempre falha como a rede falharia (evento de erro): player que espera
  // a resposta do anúncio segue em frente em vez de ficar girando.
  // ================================================================
  const adHost = new Map();
  function isAdRequest(url, kind) {
    if (!NETWORK_BLOCK || !FULL) return false;
    let s; try { s = `${url}`; } catch (e) { return false; }
    if (!/^\s*(https?:)?\/\//i.test(s)) return false; // relativo = do próprio site
    const u = parse(s);
    if (!isHttp(u)) return false;
    let v = adHost.get(u.hostname);
    if (v === undefined) {
      v = sameSite(u.hostname) || isListedDest(u.hostname) ? 0 : hitsAny(AD_HOSTS, u.hostname) ? 2 : reTest(AD_TLDS, u.hostname) ? 1 : 0;
      if (adHost.size > 1000) adHost.clear();
      adHost.set(u.hostname, v);
    }
    // TLD lixo: no site barra também fetch/XHR (é por onde o anúncio busca o
    // conteúdo); dentro do player só script, porque o vídeo pode vir de um
    return (v === 2 || (v === 1 && (kind === 'script' || (kind === 'data' && IS_SITE_HOST)))) && !isAllowed(u);
  }
  const failLoad = (el) => later(() => { try { el.dispatchEvent(new Event('error')); } catch (e) {} }, 0);
  const srcKind = (el) => ({ script: 'script', img: 'img', iframe: 'frame' })[el.localName];
  function blockSrc(el, value) {
    const kind = srcKind(el);
    if (!kind || !isAdRequest(value, kind)) return false;
    log(kind + ' de anúncio BLOQUEADO ->', value);
    failLoad(el);
    return true;
  }

  // ================================================================
  // LINKS — usado pelas camadas 3 e 7. Lê o atributo cru (a página pode
  // forjar .href) e aceita <a>, <area> e <a> de SVG de qualquer realm.
  // ================================================================
  const XLINK = 'http://www.w3.org/1999/xlink';
  function hrefOf(el) {
    try {
      if (el.nodeType !== 1 || (el.localName !== 'a' && el.localName !== 'area')) return null;
      const h = attr(el, 'href');
      return h !== null ? h : el.getAttributeNS && el.getAttributeNS(XLINK, 'href');
    } catch (e) { return null; }
  }
  function linkAbove(node) {
    for (let n = node, i = 0; n && i < 60; i++) {
      if (n.nodeType === 1 && hrefOf(n) !== null) return n;
      try { n = apply($parent, n, []) || n.host; } catch (e) { return null; }
    }
    return null;
  }
  // 'ok' passa | 'ext' externo | 'opaque' destino escondido abrindo aba
  function judgeLink(a) {
    const raw = hrefOf(a);
    if (!raw || /^\s*(#|javascript:|mailto:|tel:)/i.test(raw)) return { v: 'ok' };
    const u = parse(raw), dl = attr(a, 'download') !== null;
    if (isOpaque(u)) return { v: dl || !u ? 'ok' : 'opaque', href: raw };
    if (!isExternal(u) || isAllowed(u)) return { v: 'ok', href: u.href, u };
    // Arquivo: na aba de download e dentro do player é o que o usuário quer
    if ((PLAYER_TAB && (dl || isFile(u))) || (FOREIGN_FRAME && isFile(u))) return { v: 'ok', href: u.href, u, file: true };
    return { v: 'ext', href: u.href, u };
  }

  // Navegação que NÓS aprovamos (2º clique, botão Abrir): o guarda deixa passar
  let approved = { href: '', t: 0 };
  const approve = (href) => { approved = { href, t: now() }; };

  // CAMADA 3 — cliques sintéticos (click(), dispatchEvent)
  const CLICKY = /^(click|auxclick|mousedown|mouseup|pointerdown|pointerup)$/;
  function syntheticBlocked(node) {
    const a = linkAbove(node);
    if (!a) return false;
    const j = judgeLink(a);
    if (j.v === 'ok') { if (j.file) approve(j.href); return false; }
    log('clique sintético bloqueado ->', j.href);
    if (PLAYER_TAB && j.u && clicking()) toast('Link bloqueado (' + j.u.hostname + ')', () => go(j.href));
    return true;
  }
  function go(href) {
    approve(href);
    if (IS_TOP) location.href = href; else apply($open, window, [href, '_blank', 'noopener']);
  }

  // CAMADA 4 — forms fantasma. Atributo cru: <input name="action"> esconde form.action
  function formBlocked(form, submitter) {
    const act = (submitter && attr(submitter, 'formaction')) || attr(form, 'action');
    const u = act ? parse(act) : null;
    if (!act || !u || (isHttp(u) ? !isExternal(u) : u.protocol === 'javascript:') || isAllowed(u)) return false;
    if (approved.href === u.href && now() - approved.t < 3000) return false;
    log('envio de formulário externo bloqueado ->', u.href);
    if (PLAYER_TAB && isHttp(u) && clicking()) toast('Envio bloqueado (' + u.hostname + ')', () => { approve(u.href); apply($submit, form, []); });
    return true;
  }
  const $submit = HTMLFormElement.prototype.submit;

  // ================================================================
  // CAMADA 2 — BLINDAGEM DE REALMS FILHOS (bypass do "iframe limpo")
  // Cada iframe same-origin traz um window.open nativo novinho. Depois de
  // QUALQUER inserção (e antes de cada clique real) comparamos a lista de
  // frames do navegador com a última vista e blindamos os que surgiram.
  // É a mesma instalação da página principal: installRealm().
  // ================================================================
  const realms = new WeakSet(), frameSnap = new WeakMap();
  function syncFrames(win, force) {
    try {
      const n = win === window ? apply($getLen, window, []) : win.length;
      const snap = frameSnap.get(win);
      let same = !force && snap && snap.length === n;
      if (same) { for (let i = 0; i < n; i++) if (win[i] !== snap[i]) { same = false; break; } if (same) return false; }
      const cur = [];
      for (let i = 0; i < n; i++) { const w = win[i]; cur.push(w); harden(w); }
      frameSnap.set(win, cur);
    } catch (e) {}
    return true;
  }
  function harden(w) {
    try {
      if (!w || !w.document) return;     // cross-origin lança: lá o script entra pelo @match
      installRealm(w);
      syncFrames(w, true);
    } catch (e) {}
  }

  // Antes de entrar no DOM ainda dá pra mexer no sandbox: iframe de conteúdo
  // próprio (srcdoc/data:/blob:) nunca precisa abrir popup. Iframe http fica
  // como está, senão o botão de download do player morre junto.
  const popupFrames = new Set(); // srcdoc que pediu pra abrir popup: criativo de anúncio
  function prepFrame(f) {
    try {
      const doc = attr(f, 'srcdoc');
      if (doc !== null && !doc.includes('ahj.boot')) apply($setAttr, f, ['srcdoc', withBoot(doc)]);
      const src = attr(f, 'src') || '';
      if (/^\s*(https?:)?\/\//i.test(src) || (src && !/^\s*(data|blob|about|javascript):/i.test(src))) return;
      const sb = attr(f, 'sandbox');
      if (sb && doc !== null && /allow-popups/i.test(sb)) popupFrames.add(f);
      if (sb && /allow-popups/i.test(sb)) apply($setAttr, f, ['sandbox', sb.replace(/allow-popups(-to-escape-sandbox)?/gi, ' ')]);
      else if (sb === null && /^\s*data:/i.test(src)) apply($setAttr, f, ['sandbox', 'allow-scripts allow-forms allow-modals']);
    } catch (e) {}
  }
  // HTML pronto (innerHTML, parser): o srcdoc ainda não carregou neste ponto
  function prepParsed(root) {
    try { for (const f of root.querySelectorAll('iframe[srcdoc]')) prepFrame(f); } catch (e) {}
  }
  // iframe dentro de shadow DOM não aparece na lista de frames da janela
  const inShadow = (n) => { try { return n.getRootNode().nodeType === 11; } catch (e) { return false; } };
  function guardShadow(root) {
    listen(root, 'load', (ev) => { if (ev.target && ev.target.localName === 'iframe') { try { harden(ev.target.contentWindow); } catch (e) {} } });
    // root fechado também esconde o link do composedPath
    if (root.mode === 'closed') for (const t of PRESS) listen(root, t, onPress);
  }
  function beforeInsert(args) {
    for (let i = 0; i < args.length; i++) {
      const n = args[i];
      if (!n || typeof n !== 'object' || (n.nodeType !== 1 && n.nodeType !== 11)) continue;
      if (n.localName === 'iframe') prepFrame(n);
      else if (n.firstElementChild) { const l = n.querySelectorAll('iframe'); for (let k = 0; k < l.length; k++) prepFrame(l[k]); }
    }
  }
  function afterInsert(args) {
    for (let i = 0; i < args.length; i++) {
      const n = args[i];
      // <object>/<embed> só criam o frame quando alguém pergunta por ele
      if (n && (n.localName === 'object' || n.localName === 'embed')) { try { harden(n.contentWindow); void (n.getSVGDocument && n.getSVGDocument()); } catch (e) {} }
      if (n && n.localName === 'base') neutralizeBase(n);
    }
    syncFrames(window);
  }

  // Script dentro de srcdoc/blob roda antes de qualquer evento nosso: a 1ª
  // linha do documento passa a chamar a blindagem do pai.
  const BOOT = Symbol.for('ahj.boot');
  const BOOT_TAG = '<script>try{parent[Symbol.for("ahj.boot")](window)}catch(e){}document.currentScript.remove()</' + 'script>';
  const withBoot = (html) => {
    const m = /^\s*<!doctype[^>]*>/i.exec(html);
    return html.includes('ahj.boot') ? html : m ? m[0] + BOOT_TAG + html.slice(m[0].length) : BOOT_TAG + html;
  };
  if (FULL) try { defineProperty(window, BOOT, { value: (w) => { harden(w); } }); } catch (e) {}

  // CAMADA 5 — <base target=_blank> (toda navegação viraria aba nova)
  function neutralizeBase(b) {
    if (b.target && !/^_(self|parent|top)$/i.test(b.target)) { log('<base target> neutralizado:', b.target); b.removeAttribute('target'); }
  }

  // CAMADA 13 — tira o statement "debugger" sem tocar em string, comentário
  // ou propriedade com esse nome
  const stripDebugger = (code) => {
    if (typeof code !== 'string' || !/\bdebugger\b/.test(code)) return code;
    let hit = false;
    const out = code.replace(/(["'`])(?:\\[\s\S]|(?!\1)[^\\])*\1|\/\/[^\n]*|\/\*[\s\S]*?\*\/|\bdebugger\b/g, (m, q, at) => {
      if (m !== 'debugger' || /[.$]\s*$/.test(code.slice(Math.max(0, at - 3), at)) || /^\s*:/.test(code.slice(at + 8, at + 12))) return m;
      hit = true;
      return /^\s*;/.test(code.slice(at + 8, at + 20)) ? '0' : ';';
    });
    if (hit) log('debugger removido de código dinâmico');
    return out;
  };

  // ================================================================
  // INSTALAÇÃO — aplica as camadas num realm (a página ou um iframe filho)
  // ================================================================
  function installRealm(w) {
    const key = w.Function.prototype;
    if (realms.has(key)) return;
    realms.add(key);
    const P = (name) => { try { return w[name] && w[name].prototype; } catch (e) { return null; } };

    // 0: toString de cada realm enxerga o mesmo disfarce
    patch(key, 'toString', (self, args, native) => apply(native, disguise.get(self) || self, args));
    // 1: open, inclusive pelo apelido document.open(url, nome, features)
    patch(w, 'open', guardedOpen);
    patch(P('Document'), 'open', (self, args, native) => {
      if (args.length > 2) return guardedOpen(window, args, $open);
      const r = apply(native, self, args);
      if (FULL) guardEvents(w); // document.open() apaga os listeners da janela
      return r;
    });

    // 2: acesso direto ao realm do iframe
    for (const T of ['HTMLIFrameElement', 'HTMLFrameElement', 'HTMLObjectElement', 'HTMLEmbedElement']) {
      patchAccessor(P(T), 'contentWindow', { get: (self, args, native) => { const v = apply(native, self, args); harden(v); return v; } });
      patchAccessor(P(T), 'contentDocument', { get: (self, args, native) => { const v = apply(native, self, args); if (v) harden(v.defaultView); return v; } });
    }
    if (!FULL) { if (w === window) syncFrames(window, true); return; }

    const inserts = (proto, names) => { for (const m of names) patch(proto, m, (self, args, native) => {
      beforeInsert(args); const r = apply(native, self, args); afterInsert(args); return r;
    }); };
    const parses = (proto, names) => { for (const m of names) patch(proto, m, (self, args, native) => { const r = apply(native, self, args); if (syncFrames(window) || inShadow(self)) prepParsed(self.parentNode || self); return r; }); };
    const MANY = ['append', 'prepend', 'before', 'after', 'replaceWith', 'replaceChildren', 'moveBefore'];
    inserts(P('Node'), ['appendChild', 'insertBefore', 'replaceChild']);
    for (const T of ['Element', 'Document', 'DocumentFragment', 'CharacterData', 'DocumentType']) inserts(P(T), MANY);
    inserts(P('Element'), ['insertAdjacentElement']);
    inserts(P('Range'), ['insertNode', 'surroundContents']);
    parses(P('Element'), ['insertAdjacentHTML', 'setHTMLUnsafe']);
    parses(P('ShadowRoot'), ['setHTMLUnsafe']);
    parses(P('Document'), ['write', 'writeln', 'execCommand']);
    for (const T of ['Element', 'ShadowRoot']) for (const k of ['innerHTML', 'outerHTML'])
      patchAccessor(P(T), k, { set: (self, args, native) => {
        const up = k === 'outerHTML' && self.parentNode, r = apply(native, self, args);
        if (syncFrames(window) || inShadow(self)) prepParsed(up || self);
        return r;
      } });
    patch(P('Element'), 'attachShadow', (self, args, native) => { const root = apply(native, self, args); guardShadow(root); return root; });

    // srcdoc / blob html: a blindagem entra na 1ª linha
    patchAccessor(P('HTMLIFrameElement'), 'srcdoc', { set: (self, args, native) => apply(native, self, [withBoot(`${args[0]}`)]) });
    patch(w.URL, 'createObjectURL', (self, args, native) => {
      try { const b = args[0]; if (b && /html/i.test(b.type) && typeof b.slice === 'function') args[0] = new Blob([BOOT_TAG, b], { type: b.type }); } catch (e) {}
      return apply(native, self, args);
    });

    // 3 e 4
    patch(P('HTMLElement'), 'click', (self, args, native) => (syntheticBlocked(self) ? undefined : apply(native, self, args)));
    patch(P('EventTarget'), 'dispatchEvent', (self, args, native) => {
      const ev = args[0];
      if (ev && !ev.isTrusted && self && self.nodeType && reTest(CLICKY, ev.type) && syntheticBlocked(self)) return false;
      return apply(native, self, args);
    });
    patch(P('HTMLFormElement'), 'submit', (self, args, native) => (formBlocked(self) ? undefined : apply(native, self, args)));
    patch(P('HTMLFormElement'), 'requestSubmit', (self, args, native) => (formBlocked(self, args[0]) ? undefined : apply(native, self, args)));

    // 11
    if (NETWORK_BLOCK) {
      patch(w, 'fetch', (self, args, native) => {
        let url = args[0]; try { if (url && typeof url === 'object' && typeof url.url === 'string') url = url.url; else args[0] = url = `${url}`; } catch (e) {}
        if (!isAdRequest(url, 'data')) return apply(native, self, args);
        log('fetch BLOQUEADO ->', url);
        return Promise.reject(new TypeError('Failed to fetch'));
      });
      const dead = new WeakSet();
      patch(P('XMLHttpRequest'), 'open', (self, args, native) => {
        if (args.length > 1) { try { args[1] = `${args[1]}`; } catch (e) {} }
        if (isAdRequest(args[1], 'data')) { dead.add(self); log('XHR BLOQUEADO ->', args[1]); } else dead.delete(self);
        return apply(native, self, args);
      });
      patch(P('XMLHttpRequest'), 'send', (self, args, native) => {
        if (!dead.has(self)) return apply(native, self, args);
        later(() => {
          try { defineProperty(self, 'readyState', { value: 4, configurable: true }); } catch (e) {}
          for (const ev of [new Event('readystatechange'), new ProgressEvent('error'), new ProgressEvent('loadend')]) self.dispatchEvent(ev);
        }, 0);
      });
      patch(P('Navigator'), 'sendBeacon', (self, args, native) => (isAdRequest(args[0], 'data') ? (log('sendBeacon BLOQUEADO ->', args[0]), true) : apply(native, self, args)));
      for (const T of ['HTMLImageElement', 'HTMLScriptElement', 'HTMLIFrameElement'])
        patchAccessor(P(T), 'src', { set: (self, args, native) => (blockSrc(self, args[0]) ? undefined : apply(native, self, args)) });
    }
    patch(P('Element'), 'setAttribute', (self, args, native) => {
      if (args.length > 1 && self && srcKind(self)) {
        const n = `${args[0]}`.toLowerCase();
        if (n === 'src' && blockSrc(self, args[1])) return undefined;
        if (n === 'srcdoc' && self.localName === 'iframe') args[1] = withBoot(`${args[1]}`);
      }
      return apply(native, self, args);
    });

    // 13: anti anti-devtools. window.eval fica de fora de propósito: eval
    // trocado deixa de enxergar variável local e quebra script do player.
    try {
      const F = w.Function;
      const PF = new Proxy(F, {
        apply: (t, self, args) => { if (args.length) args[args.length - 1] = stripDebugger(args[args.length - 1]); return apply(t, self, args); },
        construct: (t, args, nt) => { if (args.length) args[args.length - 1] = stripDebugger(args[args.length - 1]); return construct(t, args, nt === PF ? t : nt); },
      });
      disguise.set(PF, F);
      defineProperty(w, 'Function', { ...descOf(w, 'Function'), value: PF });
      defineProperty(key, 'constructor', { ...descOf(key, 'constructor'), value: PF });
    } catch (e) {}
    for (const k of ['setTimeout', 'setInterval']) patch(w, k, (self, args, native) => { if (typeof args[0] === 'string') args[0] = stripDebugger(args[0]); return apply(native, self, args); });
    try { patch(w.console, 'clear', () => {}); } catch (e) {}

    guardEvents(w);
    syncFrames(w, true);
  }

  // ================================================================
  // CAMADA 7 — CLIQUE REAL sequestrado (href trocado no mousedown, link
  // externo, armadilha invisível). Escutamos na window em captura e desde o
  // document-start, então rodamos antes de qualquer handler do site.
  // Link externo NÃO é bloqueado pra sempre: o 1º clique é barrado e avisa;
  // clicar DE NOVO no mesmo link em até 5s deixa passar. Clique sintético
  // nunca conta como 2º, e link invisível nunca é liberado.
  // ================================================================
  const PRESS = ['pointerdown', 'mousedown', 'touchstart', 'pointerup', 'mouseup', 'click', 'auxclick'];
  let last = { href: '', t: 0, g: -1 }, down = { a: null, href: '' };

  function onPress(ev) {
    const type = ev.type, real = ev.isTrusted;
    if (real && type === 'pointerdown') {
      gesture++; gestureAt = now();
      syncFrames(window, true);
      if (!IS_TOP) { try { window.top.postMessage(RELAY, '*'); } catch (e) {} }
    }
    const path = apply($path, ev, []);
    let a = null;
    for (let i = 0; i < path.length && !a; i++) if (hrefOf(path[i]) !== null) a = path[i];

    if (real && type === 'pointerdown') {
      down = { a, href: a ? hrefOf(a) : '' };
      if (path[0] && path[0].nodeType === 1 && isTrap(path[0], a, true)) neutralize(path[0], a);
    }
    if (!a) return;
    const kill = () => { apply($prevent, ev, []); apply($stop, ev, []); };
    const acts = type === 'click' || (type === 'auxclick' && ev.button === 1);
    if (real && type === 'click' && ev.detail === 0) { gesture++; gestureAt = now(); } // Enter no teclado não gera pointerdown

    // Trocaram o href entre o apertar e o soltar: vale o link que você viu
    if (real && acts && down.a === a && down.href !== hrefOf(a) && judgeLink(a).v !== 'ok') {
      apply($setAttr, a, ['href', down.href]);
      log('href trocado no clique, restaurado ->', down.href);
    }
    const j = judgeLink(a);
    if (j.v === 'ok') { if (j.href && acts && real) approve(j.href); return; }
    if (!real) { kill(); log('clique sintético bloqueado ->', j.href); return; }
    if (acts && (isTrap(a, a, true) || traps.has(a))) { neutralize(a, a); kill(); return; }
    if (j.v === 'ext' && last.href === j.href && now() - last.t < 5000 && last.g !== gesture) {
      // 2º clique: o navegador segue o link que o usuário viu, mas os
      // handlers do site não rodam (pegariam carona no clique liberado)
      apply($stop, ev, []);
      if (acts) { last = { href: '', t: 0, g: -1 }; approve(j.href); log('navegação externa PERMITIDA (2º clique) ->', j.href); }
      return;
    }
    if (acts) {
      kill();
      last = { href: j.href, t: now(), g: gesture };
      log('navegação externa bloqueada ->', j.href);
      if (j.v === 'ext') toast('Link externo bloqueado (' + j.u.hostname + '), clique de novo pra abrir');
    } else apply($stop, ev, []);
  }

  function guardEvents(w) {
    for (const t of PRESS) listen(w, t, onPress);
    listen(w, 'submit', (ev) => { if (formBlocked(ev.target, ev.submitter)) { apply($prevent, ev, []); apply($stop, ev, []); } });
    listen(w, 'load', onFrameLoad);
    // CAMADA 14 — botão direito livre: o site não cancela o menu nativo
    listen(w, 'contextmenu', freeMenu);
  }
  const freeMenu = (ev) => apply($stop, ev, []);
  const onFrameLoad = (ev) => { if (ev.target && ev.target !== document) syncFrames(window, true); };

  // ================================================================
  // CAMADA 10 — ARMADILHAS INVISÍVEIS (o "vidro" sobre o player)
  // Em vez de varrer o DOM, pergunta ao navegador o que está por cima nos
  // pontos que importam. Armadilha não é removida (o anúncio recolocaria e
  // um engano sumiria com o elemento): perde o clique, que atravessa.
  // ================================================================
  const traps = new WeakSet();
  const visibleOpacity = (el) => { let o = 1; for (let n = el, i = 0; n && n.nodeType === 1 && i < 5; n = n.parentElement, i++) o *= parseFloat(getComputedStyle(n).opacity); return o; };
  const overlap = (a, b) => Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left)) * Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top));
  function playersUnder(el, r, sel) {
    for (const p of document.querySelectorAll(sel)) {
      if (p === el || el.contains(p) || traps.has(p)) continue;
      const q = p.getBoundingClientRect(), area = q.width * q.height;
      if (area > 40000 && overlap(r, q) >= area * 0.6 && visibleOpacity(p) > 0.05) return true;
    }
    return false;
  }

  function isTrap(el, link, pressed) {
    try {
      if (/^(html|body|video|canvas|button|input|textarea|select)$/.test(el.localName) || el.ownerDocument !== document) return false;
      const s = getComputedStyle(el);
      if (s.pointerEvents === 'none') return false;
      const ext = !!link && judgeLink(link).v !== 'ok', frame = el.localName === 'iframe';
      if (s.position === 'static' && !ext && !frame) return false;
      const invisible = visibleOpacity(el) < 0.05;
      if (invisible && el.getAnimations && el.getAnimations().length) return false; // só está entrando com fade
      const empty = !frame && s.backgroundColor === 'rgba(0, 0, 0, 0)' && s.backgroundImage === 'none' &&
        !el.textContent.trim() && !el.querySelector('img, svg, video, canvas, iframe, button, input, [role="button"]');
      if (!invisible && !empty) return false;
      if (!frame && el.querySelector('video, iframe')) return false;
      if (pressed && ext && invisible) return true; // clicou num link externo que não dá pra ver
      const r = el.getBoundingClientRect(), view = innerWidth * innerHeight;
      const big = r.width * r.height >= view * 0.2;
      const covers = r.width >= innerWidth * 0.85 && r.height >= innerHeight * 0.85;
      if (ext) return big || covers || playersUnder(el, r, 'iframe, video');
      if (frame) return invisible && (big || playersUnder(el, r, 'iframe, video'));
      // Camada vazia sem link: dentro do documento do player pode ser a
      // própria área de clique dele, então lá só com prova (blameLayer)
      if (FOREIGN_FRAME || (parseInt(s.zIndex, 10) || 0) < 999 || playersUnder(el, r, 'video')) return false;
      return covers || (invisible && big) || playersUnder(el, r, 'iframe');
    } catch (e) { return false; }
  }
  function neutralize(el, link) {
    for (const n of link && link !== el ? [el, link] : [el]) {
      if (traps.has(n) && getComputedStyle(n).pointerEvents === 'none') continue;
      traps.add(n);
      n.style.setProperty('pointer-events', 'none', 'important');
      log('armadilha invisível neutralizada:', describe(n));
    }
  }
  // Prova do crime: popup bloqueado que saiu do handler de uma camada vazia
  function blameLayer() {
    try {
      const ev = window.event, el = ev && ev.isTrusted && ev.currentTarget;
      if (!FULL || !el || el.nodeType !== 1 || /^(html|body|video|button|a|input)$/.test(el.localName)) return;
      const s = getComputedStyle(el), r = el.getBoundingClientRect();
      if (s.position === 'static' || el.textContent.trim() || el.querySelector('video, iframe, button, img, svg, input')) return;
      if (visibleOpacity(el) >= 0.05 && (s.backgroundColor !== 'rgba(0, 0, 0, 0)' || s.backgroundImage !== 'none')) return;
      if (r.width * r.height >= innerWidth * innerHeight * 0.4 || playersUnder(el, r, 'iframe, video')) neutralize(el);
    } catch (e) {}
  }
  function probe() {
    try {
      if (!document.body || document.hidden) return;
      const pts = [[innerWidth / 2, innerHeight / 2], [innerWidth / 4, innerHeight / 4], [innerWidth * 0.75, innerHeight * 0.75]];
      for (const p of document.querySelectorAll('iframe, video')) {
        const r = p.getBoundingClientRect();
        if (r.width * r.height > 40000) pts.push([r.left + r.width / 2, r.top + r.height / 2], [r.left + r.width / 4, r.top + r.height / 4]);
        if (pts.length > 15) break;
      }
      for (const [x, y] of pts) for (const el of document.elementsFromPoint(x, y).slice(0, 6)) {
        const link = linkAbove(el);
        if (!isTrap(el, link)) break; // o que importa é quem está por cima
        neutralize(el, link);
      }
    } catch (e) {}
  }

  // Popunders conhecidos checam estas flags e se dão por carregados
  // (CAMADA 6). Accessor configurável: "var popMagic = {...}" do site não
  // explode e o resto do script dele continua rodando.
  function loadedFlags() {
    const inert = new Proxy(function () {}, {
      get: (t, p) => (p === 'then' || p === 'prototype' ? t[p] : p === Symbol.toPrimitive ? () => 'true' : inert),
      apply: () => inert, construct: () => inert, set: () => true,
    });
    for (const k of ['zfgloadedpopup', 'zfgloadedrun', 'exoJsPop101', 'popMagic', 'popunderSetup', 'puShown']) {
      try { defineProperty(window, k, { get: () => (/^(popMagic|exoJsPop101|popunderSetup)$/.test(k) ? inert : true), set() {}, configurable: true }); } catch (e) {}
    }
  }

  const RELAY = 'ahj:frame-press';

  installRealm(window);

  // ================================================================
  // Camadas abaixo só no modo FULL (sites da lista + players).
  // ================================================================
  if (FULL) {
    loadedFlags();

    // Silenciador cosmético: o swiper.min.js do pobreflix chama
    // insertAdjacentHTML num elemento null (bug DO SITE, não nosso).
    listen(window, 'error', (ev) => {
      if (/swiper\.min\.js/i.test(ev.filename || '') && /insertAdjacentHTML/i.test(ev.message || '')) apply($prevent, ev, []);
    });

    // CAMADA 8 — beforeunload: o listener do site roda (é onde o player
    // salva o progresso), só não consegue abrir o "Sair do site?".
    patch(Event.prototype, 'preventDefault', (self, args, native) => (self && self.type === 'beforeunload' ? undefined : apply(native, self, args)));
    const setReturn = window.BeforeUnloadEvent && descOf(BeforeUnloadEvent.prototype, 'returnValue');
    if (setReturn) patchAccessor(BeforeUnloadEvent.prototype, 'returnValue', { set: () => {} });
    let onbu = null, framePressAt = 0;
    patchAccessor(window, 'onbeforeunload', { get: () => onbu, set: (self, args) => { onbu = typeof args[0] === 'function' ? args[0] : null; } });
    listen(window, 'beforeunload', (ev) => {
      try { if (onbu) apply(onbu, window, [ev]); } catch (e) {}
      // Iframe de anúncio trocando a página do topo logo após um clique nele:
      // única navegação que não dá pra cancelar, então o navegador pergunta.
      if (IS_TOP && !approvedRecently() && now() - framePressAt < 1000) {
        apply($prevent, ev, []);
        if (setReturn) apply(setReturn.set, ev, ['sair']);
      }
    });
    if (IS_TOP) listen(window, 'message', (ev) => { if (ev.data === RELAY) { framePressAt = now(); apply($stop, ev, []); } });

    // CAMADA 16 — REDIRECIONAMENTO DA ABA (metade do tabunder que sobrava):
    // location = anúncio, <meta refresh> injetado, sequestro do botão
    // voltar. Só no topo; navegação sua pela barra do navegador não passa aqui.
    if (IS_TOP && window.navigation) listen(window.navigation, 'navigate', (ev) => {
      try {
        if (!ev.cancelable || ev.hashChange || ev.navigationType === 'traverse') return;
        const u = parse(ev.destination.url);
        if (!u || (isHttp(u) && !isExternal(u)) || u.protocol === 'about:' || isAllowed(u)) return;
        if (approved.href === u.href && now() - approved.t < 3000) return;
        if (PLAYER_TAB && isFile(u)) return;
        apply($prevent, ev, []);
        log('redirecionamento da aba BLOQUEADO ->', u.href);
        if (isHttp(u)) toast('Redirecionamento bloqueado (' + u.hostname + ')', () => go(u.href));
      } catch (e) {}
    });
    const approvedRecently = () => now() - approved.t < 3000;

    // CAMADA 9 — notificações push / service worker de anúncio
    try {
      if (window.Notification) patch(Notification, 'requestPermission', (self, args) => {
        try { if (typeof args[0] === 'function') args[0]('denied'); } catch (e) {}
        return Promise.resolve('denied');
      });
    } catch (e) {}
    // A aba de download fica de fora: há player que monta o arquivo num worker
    if (window.ServiceWorkerContainer && !PLAYER_TAB) patch(ServiceWorkerContainer.prototype, 'register', (self, args) => {
      log('serviceWorker.register bloqueado:', args[0]);
      return Promise.reject(new DOMException('The operation is insecure.', 'SecurityError'));
    });

    // ============================================================
    // CAMADA 12 — RESQUÍCIOS COSMÉTICOS (falso diálogo de permissão)
    // Aquele card "Permitir / Cancelar" fingindo prompt de notificação vem
    // pronto no HTML. Detecta pelo template do ad network e por <img> de ad
    // network conhecida. Só depois do parse: antes disso o "contêiner
    // pequeno" pode ser a página inteira ainda chegando.
    // ============================================================
    const REMNANTS = '#trigger_target, [data-area][data-onopen], [data-area][data-onclose]';
    const KEEP = 'video, iframe, nav, header, main, footer, h1, form, [id*="player" i], [class*="player" i]';
    function sweepRemnants() {
      if (PLAYER_TAB) return;
      for (const el of document.querySelectorAll(REMNANTS)) {
        let box = el;
        for (let p = box.parentElement; p && p !== document.body && p !== document.documentElement && !p.matches(KEEP) && !p.querySelector(KEEP) && p.getElementsByTagName('*').length <= 40; p = p.parentElement) box = p;
        log('resquício de anúncio removido:', describe(box));
        box.remove();
      }
      // Caixa flutuante de anúncio ("tem mais de 18 anos? clique em Permitir"):
      // iframe srcdoc que pedia popup, dentro de um bloco fixo sobre a página
      for (const f of popupFrames) {
        if (!f.isConnected) { popupFrames.delete(f); continue; }
        let box = null;
        for (let p = f.parentElement; p && p !== document.body && p !== document.documentElement; p = p.parentElement) {
          if (getComputedStyle(p).position === 'fixed') box = p;
        }
        if (!box || box.querySelector('video, h1, nav, form, main') || getComputedStyle(box).display === 'none') continue;
        box.style.setProperty('display', 'none', 'important');
        log('anúncio flutuante escondido:', describe(box));
      }
      for (const img of document.images) {
        if (!img.isConnected || !isAdRequest(img.getAttribute('src') || '', 'img')) continue;
        let box = img; // sobe só enquanto o pai existe apenas pra embrulhar a imagem
        while (box.parentElement && box.parentElement !== document.body && box.parentElement.childElementCount === 1 && !box.parentElement.textContent.trim() && !box.parentElement.matches(KEEP)) box = box.parentElement;
        log('banner removido:', img.src);
        box.remove();
      }
    }

    // ============================================================
    // CAMADA 15 — FILTRO DE QUALIDADE (CAM/TS/TC fora da listagem)
    // Cada site marca de um jeito: tarja dentro do <a> (pobreflix), fora
    // dele (DooPlay), card com vários links (Toroflix), <img alt="CAM">,
    // "Título (CAM)"... Então nada de classe fixa: acha a TARJA e sobe até
    // o CARD, que é o bloco com link + pôster repetido na grade/carrossel.
    // Esconde por atributo + CSS (não remove): o carrossel ignora slide
    // escondido no cálculo de largura, e dá pra desfazer se o site
    // reaproveitar o card pra outro filme.
    // Nunca somem: menu, cabeçalho, player, comentário, a página do próprio
    // filme (bloco com <h1>) e filme que se chama "Cam".
    // ============================================================
    const Q_ON = HIDE_QUALITY && IS_TOP && IS_SITE_HOST;
    const Q = 'data-ahj-quality';
    const Q_ALL = new RegExp(HIDE_QUALITY_TAGS.source, HIDE_QUALITY_TAGS.flags.replace(/[gy]/g, '') + 'g');
    // o que pode dividir a tarja com a sigla sem ela deixar de ser tarja
    const Q_WORD = /^(HD|FHD|UHD|SD|HQ|[24]K|HDR|DUB|DUBLADO|LEG|LEGENDADO|NACIONAL|DUAL|[AÁ]UDIO|RIP|WEB|NEW|NOVO|CAM|TS|TC|\d{3,4}P?)$/i;
    const POSTER = 'img, picture, [style*="background"]';
    const NOT_BADGE = 'h1, nav, header, footer, script, style, noscript, button, select, textarea, label, [role="navigation"], [role="tablist"], [class*="comment" i], [id*="comment" i]';
    const NOT_CARD = 'h1, video, iframe, nav, form, input';
    const TITLE = 'h2, h3, h4, h5, h6, [class*="title" i], [class*="titulo" i], [class*="name" i], [class*="nome" i]';
    const hidden = new Map(); // card -> { badge, solo }

    const squash = (s) => (s || '').replace(/\s+/g, ' ').trim();
    function isBadgeText(t) {
      if (!t || t.length > 24 || !reTest(HIDE_QUALITY_TAGS, t)) return false;
      let rest = t, prev;
      do { prev = rest; rest = rest.replace(Q_ALL, ' '); } while (rest !== prev);
      return rest.split(/[^0-9A-Za-zÀ-ÿ]+/).every((x) => !x || Q_WORD.test(x));
    }
    // Sigla que este elemento carrega, ou ''
    function badgeOf(el) {
      if (el.closest(NOT_BADGE)) return '';
      const d = squash(attr(el, 'data-quality') || attr(el, 'data-qualidade'));
      if (isBadgeText(d)) return d;
      if (el.localName === 'img') { const t = squash(el.alt); return isBadgeText(t) ? t : ''; }
      const t = squash(el.textContent);
      if (el.closest(TITLE)) { // "Duna 3 (CAM)": só a sigla isolada no fim do título
        const m = t.length <= 120 && /\S\s*[[(|–-]\s*([^[\]()|–-]{2,14})[\])]?$/.exec(t);
        return m && isBadgeText(squash(m[1])) ? squash(m[1]) : '';
      }
      if (!isBadgeText(t)) return '';
      // 'Cam' com jeito de nome não é tarja, a não ser que o site diga que é
      return t === t.toUpperCase() || /qual|qlty|tag|badge|label|tarja|selo/i.test(attr(el, 'class') || '') || getComputedStyle(el).textTransform === 'uppercase' ? t : '';
    }

    const canBeCard = (el) => !!el && el !== document.body && el !== document.documentElement && !el.matches('main, nav, header, footer, aside') &&
      el.getElementsByTagName('*').length <= 150 && !el.querySelector(NOT_CARD);
    // link que leva pra OUTRA página do site (aba do player "#opcao1" não conta)
    const leads = (a) => { const u = parse(attr(a, 'href')); return isHttp(u) && !isExternal(u) && u.pathname !== location.pathname; };
    const linksIn = (el) => { const l = [...el.querySelectorAll('a[href]')]; const own = el.closest('a[href]'); if (own) l.unshift(own); return l.filter(leads); };
    const cardLike = (el) => !!el.querySelector(POSTER) && linksIn(el).length > 0;
    const alike = (a, b) => a.tagName === b.tagName && (a.classList.length ? [...a.classList].some((c) => b.classList.contains(c)) : !b.classList.length);

    function cardOf(badge) {
      // 1) menor bloco em volta da tarja com pôster (que não seja a tarja) e link
      let core = badge;
      const complete = (el) => [...el.querySelectorAll(POSTER)].some((p) => p !== badge) && linksIn(el).length > 0;
      while (canBeCard(core) && !complete(core)) core = core.parentElement;
      if (!canBeCard(core)) return null;
      core = core.closest('a[href]') || core;
      // 2) sobe até o item que se repete na grade/carrossel
      for (let c = core; canBeCard(c); c = c.parentElement) {
        for (const o of c.parentElement.children) if (o !== c && alike(o, c) && cardLike(o)) {
          // HTML ainda chegando: só decide sobre card que o parser já fechou
          return document.readyState !== 'loading' || c.nextElementSibling ? { card: c, solo: false } : null;
        }
      }
      // 3) sozinho na lista (busca com 1 resultado): só se tudo aponta pro mesmo filme
      if (document.readyState === 'loading') return null;
      const one = (el) => new Set(linksIn(el).map((a) => attr(a, 'href'))).size === 1;
      if (!one(core)) return null;
      while (canBeCard(core.parentElement) && core.parentElement.childElementCount > 1 && !core.parentElement.querySelector('h1, h2') && one(core.parentElement)) core = core.parentElement;
      return { card: core, solo: true };
    }

    let sheet = null;
    function hideCss() {
      const css = '[' + Q + ']{display:none!important}', wrapCss = ':not(html,body,main):has(>[' + Q + ']:only-child){display:none!important}';
      try {
        if (!sheet) { sheet = new CSSStyleSheet(); sheet.insertRule(css); try { sheet.insertRule(wrapCss); } catch (e) {} }
        if (!document.adoptedStyleSheets.includes(sheet)) document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];
      } catch (e) {
        if (document.documentElement && !document.getElementById('ahj-q')) { const st = document.createElement('style'); st.id = 'ahj-q'; st.textContent = css; document.documentElement.appendChild(st); }
      }
    }

    function tryBadge(el) {
      const tag = badgeOf(el);
      if (!tag || el.closest('[' + Q + ']')) return;
      const r = cardOf(el);
      if (!r) return;
      hideCss();
      hidden.set(r.card, { badge: el, solo: r.solo });
      r.card.setAttribute(Q, tag);
      const t = r.card.querySelector(TITLE);
      log('qualidade [' + tag + '] escondida ->', squash((t || r.card).textContent).slice(0, 60));
    }
    function scanQuality(root) {
      if (!root.isConnected && root !== document) return;
      const found = new Set();
      const w = document.createTreeWalker(root, 4 /* SHOW_TEXT */);
      for (let n = w.nextNode(); n; n = w.nextNode()) if (n.data.length <= 120 && reTest(HIDE_QUALITY_TAGS, n.data) && n.parentElement) found.add(n.parentElement);
      if (root.querySelectorAll) for (const el of root.querySelectorAll('[data-quality], [data-qualidade], img[alt]')) if (el.localName !== 'img' || isBadgeText(squash(el.alt))) found.add(el);
      found.forEach(tryBadge);
    }
    // Card escondido que virou outro filme (ou ganhou vizinhos) é reavaliado
    function recheck(card) {
      const h = hidden.get(card);
      if (!h) return;
      hidden.delete(card); card.removeAttribute(Q);
      if (card.isConnected) scanQuality(card);
    }

    // ============================================================
    // RITMO — um observador e um relógio. O observador só cuida do que é
    // novo; o relógio (1 por segundo, parado em aba escondida) pega o que
    // muda sem mexer no DOM.
    // ============================================================
    let dirty = true, probeSoon = 0;
    const mo = new MutationObserver((muts) => {
      dirty = true;
      if (syncFrames(window)) prepParsed(document);
      const added = new Set(), stale = new Set();
      for (const m of muts) {
        const el = m.target.nodeType === 1 ? m.target : m.target.parentElement;
        if (Q_ON && hidden.size && el) {
          const c = el.closest('[' + Q + ']'); if (c) stale.add(c);
          if (m.type === 'childList') for (const k of el.children) { const h = hidden.get(k); if (h && h.solo) stale.add(k); }
        }
        if (m.type === 'characterData') { if (el) added.add(el); continue; }
        for (const n of m.addedNodes) {
          if (n.nodeType === 3 && el) added.add(el);
          if (n.nodeType !== 1) continue;
          added.add(n);
          if (n.localName === 'base') neutralizeBase(n);
        }
      }
      if (Q_ON) {
        stale.forEach(recheck);
        added.forEach((n) => { for (let p = n.parentNode; p; p = p.parentNode) if (added.has(p)) return; scanQuality(n); });
      }
      if (!probeSoon) probeSoon = later(() => { probeSoon = 0; probe(); }, 200);
    });
    mo.observe(document, { childList: true, subtree: true, characterData: Q_ON });

    const parsed = () => { if (Q_ON) scanQuality(document); sweepRemnants(); probe(); };
    if (document.readyState === 'loading') listen(document, 'DOMContentLoaded', parsed); else parsed();
    listen(document, 'fullscreenchange', () => later(probe, 300));

    apply($setInterval, window, [() => {
      if (document.hidden) return;
      syncFrames(window, true);
      probe();
      if (dirty && document.readyState !== 'loading') { dirty = false; sweepRemnants(); if (Q_ON && hidden.size) hideCss(); }
    }, 1000]);
  }

  log('MODO ' + MODE.toUpperCase() + (adopted ? ' (aba de download)' : '') + ' ativo em ' + (IS_TOP ? 'TOP' : 'IFRAME') + ' ->', location.href);
})();
