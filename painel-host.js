/* Painel de pedidos da Drogaria Benfica: deixa o iframe do painel sair da coluna do ticket
   (janela solta que se arrasta, ou tela cheia) e envia ao cliente, como o atendente logado,
   o produto ou o orçamento que o atendente confirmou no painel. Só age no iframe cujo endereço tem
   "benfica-vitrine/painel"; qualquer outro iframe ou empresa do bot fica igual. */
(function () {
  if (window.__benficaPainel) return;
  window.__benficaPainel = 5;
  var ALVO = /(benfica-vitrine|smartfarma-painel)\/painel/; /* Smart Farma roda no mesmo bot9: um script só atende os dois painéis */
  var CHAVE = 'benficaPainelGeo';
  var G = (function () { try { return JSON.parse(localStorage.getItem(CHAVE) || '{}') || {}; } catch (e) { return {}; } })();
  var modo = 'lateral', atual = null;
  var tGrava;
  function adia() { clearTimeout(tGrava); tGrava = setTimeout(grava, 400); }
  function grava() { try { localStorage.setItem(CHAVE, JSON.stringify({ x: G.x, y: G.y, w: G.w, h: G.h })); } catch (e) {} }
  function frameDe(src) {
    var fs = document.getElementsByTagName('iframe');
    for (var i = 0; i < fs.length; i++) if (fs[i].contentWindow === src) return fs[i];
    return null;
  }
  function limita() {
    var W = window.innerWidth, H = window.innerHeight;
    G.w = Math.max(560, Math.min(G.w || Math.min(1200, W - 48), W - 16));
    G.h = Math.max(420, Math.min(G.h || Math.min(800, H - 48), H - 16));
    if (G.x == null) G.x = Math.round((W - G.w) / 2);
    if (G.y == null) G.y = Math.round((H - G.h) / 2);
    G.x = Math.round(Math.max(80 - G.w, Math.min(G.x, W - 80)));
    G.y = Math.round(Math.max(0, Math.min(G.y, H - 48)));
  }
  /* O drawer do contato cria o próprio empilhamento (z-index 1200): enquanto o painel está
     solto ou em tela cheia, os ancestrais sobem para 1302 (acima do menu 1301 e dos modais 1300). */
  function sobe(f, on) {
    if (!on) {
      var es = document.querySelectorAll('[data-z-painel]');
      for (var i = 0; i < es.length; i++) { es[i].style.zIndex = es[i].getAttribute('data-z-painel'); es[i].removeAttribute('data-z-painel'); }
      return;
    }
    for (var el = f.parentElement; el && el !== document.body; el = el.parentElement) {
      var cs = getComputedStyle(el);
      if (cs.position !== 'static' && cs.zIndex !== 'auto') {
        if (!el.hasAttribute('data-z-painel')) el.setAttribute('data-z-painel', el.style.zIndex || '');
        el.style.zIndex = '1302';
      }
    }
  }
  function SOMBRA() { var e = localStorage.getItem('layout-theme') === 'dark'; return ';z-index:1302;border:0;border-radius:16px;box-shadow:0 24px 64px rgba(' + (e ? '0,0,0,.6' : '15,23,42,.28') + ');background:' + (e ? '#141414' : '#fafafa'); }
  function aplica(f) {
    if (!f.hasAttribute('data-css-orig')) f.setAttribute('data-css-orig', f.style.cssText || '');
    var base = f.getAttribute('data-css-orig');
    sobe(f, modo !== 'lateral');
    if (modo === 'janela') {
      limita();
      f.style.cssText = base + ';position:fixed;left:' + G.x + 'px;top:' + G.y + 'px;width:' + G.w + 'px;height:' + G.h + 'px' + SOMBRA();
    } else if (modo === 'cheia') {
      f.style.cssText = base + ';position:fixed;left:8px;top:8px;width:calc(100vw - 16px);height:calc(100vh - 16px)' + SOMBRA();
    } else {
      f.style.cssText = base;
    }
  }

  /* Envio ao cliente: usa a sessão do atendente no Prisme, igual a digitar no chat.
     Só para o ticket que está na URL do próprio iframe, e só com o ticket aberto (aceito). */
  function daUrl(f, nome) { var m = (f.src || '').match(new RegExp('[?&]' + nome + '=([^&#]*)')); try { return m ? decodeURIComponent(m[1]) : ''; } catch (e) { return ''; } }
  function token() { try { return JSON.parse(localStorage.getItem('token') || 'null'); } catch (e) { return null; } }
  function erroDe(r) { return r.json().then(function (j) { return (j && (j.error || j.message)) || ('HTTP ' + r.status); }, function () { return 'HTTP ' + r.status; }); }
  function enviar(f, d, src) {
    var fim = function (ok, erro) { try { src.postMessage({ prismePainel: 1, tipo: 'enviado', pedido: d.pedido, ok: ok, erro: erro || '' }, '*'); } catch (e) {} };
    var tid = daUrl(f, 'ticketId'), api = daUrl(f, 'backendURL'), tk = token();
    if (!tid || String(d.ticketId) !== tid) return fim(false, 'ticket');
    if (!/^https:\/\/api\d*\.prismeapp\.com\.br$/.test(api) || !tk) return fim(false, 'sessao');
    var H = { Authorization: 'Bearer ' + tk }, rota = '/messages/';
    /* Conexões da API oficial pelo hub usam /hub-message/: tenta a rota comum e, se o Prisme responder
       ERR_CANAL_USA_HUB_MESSAGE (nada foi enviado), repete pela rota do hub. */
    var posta = function (init) {
      return fetch(api + rota + tid, init()).then(function (r) {
        if (r.ok) return;
        return erroDe(r).then(function (m) {
          if (rota === '/messages/' && /USA_HUB_MESSAGE/.test(m)) { rota = '/hub-message/'; return posta(init); }
          throw new Error(m);
        });
      });
    };
    fetch(api + '/tickets/' + tid, { headers: H }).then(function (r) {
      if (!r.ok) throw new Error(r.status === 401 || r.status === 403 ? 'sessao' : 'ticket');
      return r.json();
    }).then(function (t) {
      if (!t || t.status !== 'open') throw new Error('ticket_nao_aberto');
      var passos = Promise.resolve();
      if (d.imagem && d.imagem.b64) passos = passos.then(function () {
        var bin = atob(d.imagem.b64), arr = new Uint8Array(bin.length);
        for (var i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
        var fd = new FormData();
        fd.append('fromMe', 'true');
        fd.append('body', String(d.legenda || ''));
        fd.append('medias', new File([arr], String(d.imagem.nome || 'imagem.jpg'), { type: String(d.imagem.mime || 'image/jpeg') }));
        fd.append('caption', String(d.legenda || ''));
        return posta(function () { return { method: 'POST', headers: H, body: fd }; });
      });
      if (d.texto) passos = passos.then(function () {
        return posta(function () { return { method: 'POST', headers: { Authorization: H.Authorization, 'Content-Type': 'application/json' }, body: JSON.stringify({ read: 1, fromMe: true, mediaUrl: '', body: String(d.texto), quotedMsg: null }) }; });
      });
      return passos;
    }).then(function () { fim(true); }, function (e) { fim(false, String((e && e.message) || e).slice(0, 200)); });
  }
  /* v4: o painel segue o tema claro/escuro da plataforma (localStorage layout-theme) */
  function tema() { try { return localStorage.getItem('layout-theme') === 'dark' ? 'escuro' : 'claro'; } catch (e) { return 'claro'; } }
  var temaVisto = tema();
  function estado(src) { try { src.postMessage({ prismePainel: 1, tipo: 'estado', modo: modo, tema: tema(), versao: 4, revisao: 1 }, '*'); } catch (e) {} }
  setInterval(function () {
    var t = tema(); if (t === temaVisto) return; temaVisto = t;
    if (atual && atual.isConnected && modo !== 'lateral') aplica(atual);
    var fs = document.querySelectorAll('iframe');
    for (var i = 0; i < fs.length; i++) if (ALVO.test(fs[i].src || '')) try { fs[i].contentWindow.postMessage({ prismePainel: 1, tipo: 'tema', tema: t }, '*'); } catch (e) {}
  }, 800);
  window.addEventListener('message', function (e) {
    var d = e.data;
    if (!d || d.prismePainel !== 1) return;
    var f = frameDe(e.source);
    if (!f || !ALVO.test(f.src || '')) return;
    if (f !== atual) { atual = f; modo = 'lateral'; }
    if (d.tipo === 'ola') { aplica(f); estado(e.source); }
    else if (d.tipo === 'modo' && /^(lateral|janela|cheia)$/.test(d.modo)) { modo = d.modo; aplica(f); estado(e.source); }
    else if (d.tipo === 'mover' && modo === 'janela') { G.x += Number(d.dx) || 0; G.y += Number(d.dy) || 0; aplica(f); adia(); }
    else if (d.tipo === 'redimensionar' && modo === 'janela') { G.w += Number(d.dx) || 0; G.h += Number(d.dy) || 0; aplica(f); adia(); }
    else if (d.tipo === 'solta') grava();
    else if (d.tipo === 'enviar') enviar(f, d, e.source);
  });
  window.addEventListener('resize', function () {
    if (atual && atual.isConnected && modo === 'janela') aplica(atual);
  });
})();
