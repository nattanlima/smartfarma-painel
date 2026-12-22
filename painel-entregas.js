/* Painel Benfica: aba Entregas (17/12/2026).
   Mostra todas as entregas do ERP (WhatsApp e telefone): esperando entregador, na rua e entregues hoje.
   Dados do workflow 17 do n8n (POST /webhook/benfica-painel-entregas), com a mesma chave k do painel.
   Visual no padrão do Quadro de atendimentos do Prisme (barra, colunas e cartões com as mesmas medidas e cores).
   Módulo independente: cria o botão da aba, a seção e o próprio estilo; o painel.js só troca as abas. */
(function () {
  'use strict';
  var API = 'https://prismen8n.prismeapp.com.br/webhook/smartfarma-painel-entregas';
  var LOJAS = { 3: 'Filial 3' };
  var PRAZO = { espera: 30, rua: 180 };
  var ATUALIZA_MS = 60000;

  var P = (function () {
    var raw = (location.search + '&' + location.hash.slice(1)).replace(/\?/g, '&'), o = {};
    raw.split('&').forEach(function (kv) {
      if (!kv) return; var i = kv.indexOf('='); var k = i < 0 ? kv : kv.slice(0, i); var v = i < 0 ? '' : kv.slice(i + 1);
      try { k = decodeURIComponent(k); v = decodeURIComponent(v.replace(/\+/g, ' ')); } catch (e) {}
      if (k && !(k in o)) o[k] = v;
    });
    return o;
  })();

  var store = null; try { store = window.localStorage; store.getItem('x'); } catch (e) { store = null; }
  function lsGet(k, d) { if (!store) return d; try { var v = store.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } }
  function lsSet(k, v) { if (!store) return; try { store.setItem(k, JSON.stringify(v)); } catch (e) {} }
  function esc(v) { return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function $(s, r) { return (r || document).querySelector(s); }
  function hora(s) { return s ? String(s).slice(11, 16) : ''; }
  function fone(t) { t = String(t || '').replace(/\D/g, ''); if (t.length > 11 && t.slice(0, 2) === '55') t = t.slice(2); if (t.length === 11) return '(' + t.slice(0, 2) + ') ' + t.slice(2, 7) + '-' + t.slice(7); if (t.length === 10) return '(' + t.slice(0, 2) + ') ' + t.slice(2, 6) + '-' + t.slice(6); if (t.length === 9) return t.slice(0, 5) + '-' + t.slice(5); if (t.length === 8) return t.slice(0, 4) + '-' + t.slice(4); return t; }
  function dur(m) { m = Math.max(0, Math.round(Number(m) || 0)); if (m < 60) return m + ' min'; var h = Math.floor(m / 60), r = m % 60; return h + ' h' + (r ? ' ' + String(r).padStart(2, '0') : ''); }
  function cap(s) { return String(s || '').toLowerCase().replace(/(^|\s)\S/g, function (c) { return c.toUpperCase(); }); }

  var SVG = {
    moto: '<svg viewBox="0 0 24 24"><circle cx="5.5" cy="17.5" r="3"/><circle cx="18.5" cy="17.5" r="3"/><path d="M8.5 17.5h6l3-6h-4l-2-4H9"/><path d="M15 6h3l1 3"/></svg>',
    tel: '<svg viewBox="0 0 24 24"><path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2"/></svg>',
    zap: '<svg viewBox="0 0 24 24"><path d="M20 11.5a8.5 8.5 0 0 1-12.6 7.4L3 20l1.2-4.2A8.5 8.5 0 1 1 20 11.5z"/></svg>',
    atualiza: '<svg viewBox="0 0 24 24"><path d="M20 11a8 8 0 1 0-2.3 5.7"/><path d="M20 4v7h-7"/></svg>',
    lupa: '<svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>'
  };

  /* medidas e cores copiadas do Quadro de atendimentos (custom-css-quadro-*) */
  var CSS = '' +
    '#entregas{--en-col:#f8fafc;--en-bd:#e2e8f0;--en-pill:#e2e8f0;--en-pill-t:#475569;--en-card:#fff;--en-tit:#1e293b;--en-prev:#64748b;--en-ok:#36a936;--en-av:#d97706;--en-al:#db1313;' +
      '--en-g-bg:#dbeddb;--en-g-t:#005a00;--en-b-bg:#dbe6f7;--en-b-t:#1e4b9e;--en-p-bg:#ece3fb;--en-p-t:#5b21b6;--en-r-bg:#f5dbdb;--en-r-t:#810000;background:var(--bg)}' +
    'html[data-tema="escuro"] #entregas{--en-col:#181818;--en-bd:rgba(255,255,255,.08);--en-pill:rgba(255,255,255,.08);--en-pill-t:#cbd5e1;--en-card:#1f1f1f;--en-tit:#f1f5f9;--en-prev:#94a3b8;--en-ok:#4ade80;--en-av:#fbbf24;--en-al:#f87171;' +
      '--en-g-bg:rgba(74,222,128,.14);--en-g-t:#86efac;--en-b-bg:rgba(96,165,250,.16);--en-b-t:#93c5fd;--en-p-bg:rgba(167,139,250,.16);--en-p-t:#c4b5fd;--en-r-bg:rgba(248,113,113,.16);--en-r-t:#fca5a5}' +
    '.en-barra{display:flex;align-items:center;gap:6px;flex-wrap:wrap;margin:10px 12px 0;padding:8px 10px;background:var(--en-card);border:1px solid var(--en-bd);border-radius:14px}' +
    '.en-vis{display:inline-flex;gap:2px;padding:3px;background:var(--en-col);border:1px solid var(--en-bd);border-radius:10px;flex:none}' +
    '.en-vis button{height:28px;padding:0 12px;border-radius:8px;font-size:13px;font-weight:700;color:var(--en-prev);background:transparent}' +
    '.en-vis button:hover{color:var(--en-tit)}.en-vis button.on{background:rgba(0,186,112,.12);color:#00965a}' +
    'html[data-tema="escuro"] .en-vis button.on{background:rgba(0,186,112,.18);color:#34d399}' +
    '.en-q{flex:1;min-width:150px;display:flex;align-items:center;gap:6px;height:34px;padding:0 10px;border-radius:10px;border:1px solid var(--en-bd);background:var(--en-card)}' +
    '.en-q svg{width:16px;height:16px;color:#94a3b8;flex:none}' +
    '.en-q input{flex:1;min-width:0;border:0;background:transparent;color:var(--en-tit);font:inherit;font-size:13.5px;outline:0}' +
    '.en-q:focus-within{border-color:#00ba70}' +
    '.en-at{display:flex;align-items:center;gap:4px;color:var(--en-prev);font-size:12px;margin-left:auto;white-space:nowrap}' +
    '.en-ib{width:34px;height:34px;border-radius:10px;display:grid;place-items:center;color:#94a3b8;border:1px solid transparent}' +
    '.en-ib:hover{background:var(--en-col);border-color:var(--en-bd);color:var(--en-tit)}.en-ib svg{width:18px;height:18px}.en-ib.gira svg{animation:en-gira .8s linear infinite}' +
    '@keyframes en-gira{to{transform:rotate(360deg)}}' +
    '.en-cols{flex:1;min-height:0;display:flex;gap:12px;padding:12px;overflow-x:auto;align-items:stretch}' +
    '.en-col{flex:1 1 0;min-width:260px;max-width:420px;display:flex;flex-direction:column;min-height:0;background:var(--en-col);border:1px solid var(--en-bd);border-radius:14px}' +
    '.en-ch{display:flex;align-items:center;gap:8px;padding:8px 12px;flex:none}' +
    '.en-ch .cor{width:10px;height:10px;border-radius:50%;flex:none}' +
    '.en-ch b{font-size:14px;font-weight:800;color:var(--en-tit);flex:1;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}' +
    '.en-cont{background:var(--en-pill);color:var(--en-pill-t);border-radius:999px;padding:1px 8px;font-size:12px;font-weight:700;line-height:18px;font-variant-numeric:tabular-nums}' +
    '.en-cont.al{background:var(--en-r-bg);color:var(--en-r-t)}' +
    '.en-sub{padding:0 12px 4px;margin-top:-4px;font-size:11.5px;color:var(--en-prev);font-weight:600}' +
    '.en-cb{flex:1;min-height:0;overflow:auto;padding:8px;display:flex;flex-direction:column;gap:8px}' +
    '.en-c{background:var(--en-card);border:1px solid var(--en-bd);border-radius:12px;padding:8px;display:flex;flex-direction:column;gap:4px;animation:en-in .2s ease both;transition:border-color .15s}' +
    '.en-c:hover{border-color:#cbd5e1}html[data-tema="escuro"] .en-c:hover{border-color:rgba(255,255,255,.18)}' +
    '@keyframes en-in{from{opacity:0;transform:translateY(3px)}to{opacity:1;transform:none}}' +
    '.en-l1{display:flex;align-items:center;gap:6px;min-width:0;height:24px}' +
    '.en-ic{width:16px;height:16px;flex:none;display:grid;place-items:center}.en-ic svg{width:15px;height:15px}' +
    '.en-ic.wa{color:#00ba70}.en-ic.tf{color:#3b82f6}' +
    '.en-l1 strong{font-size:14px;font-weight:700;color:var(--en-tit);flex:1;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}' +
    '.en-dl{font-size:11px;font-weight:700;border-radius:999px;padding:1px 7px;line-height:16px;background:var(--en-r-bg);color:var(--en-r-t);flex:none}' +
    '.en-pv{font-size:12.5px;color:var(--en-prev);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;line-height:19px}' +
    '.en-l3{display:flex;align-items:center;gap:4px;min-width:0;margin-top:2px}' +
    '.en-chips{display:flex;gap:4px;flex:1;min-width:0;overflow:hidden}' +
    '.en-ch2{font-size:11px;font-weight:700;border-radius:999px;padding:1px 6px;line-height:16px;white-space:nowrap;text-transform:uppercase;flex:none;max-width:110px;overflow:hidden;text-overflow:ellipsis}' +
    '.en-ch2.g{background:var(--en-g-bg);color:var(--en-g-t)}.en-ch2.b{background:var(--en-b-bg);color:var(--en-b-t)}.en-ch2.p{background:var(--en-p-bg);color:var(--en-p-t)}.en-ch2.n{background:var(--en-pill);color:var(--en-pill-t)}' +
    '.en-tp{font-size:11px;font-weight:700;color:var(--en-ok);white-space:nowrap;flex:none;font-variant-numeric:tabular-nums}' +
    '.en-tp.en-av{color:var(--en-av)}.en-tp.en-al{color:var(--en-al)}' +
    '.en-vz{color:var(--en-prev);font-size:12.5px;text-align:center;padding:16px 8px}' +
    '.en-erro{margin:12px;padding:12px 14px;border-radius:12px;background:var(--en-r-bg);color:var(--en-r-t);font-weight:700;display:flex;align-items:center;gap:10px;justify-content:space-between;width:100%}' +
    '.en-mais{font-size:12px;font-weight:700;color:#00965a;padding:4px 2px;text-align:center}' +
    '.en-sk{height:78px;border-radius:12px;background:linear-gradient(90deg,var(--soft),var(--soft3),var(--soft));background-size:200% 100%;animation:sk 1.2s infinite}' +
    '#abas .bdg.en-al{background:#db1313}' +
    '@media (max-width:759px){.en-cols{flex-direction:column;overflow:auto;padding:8px;gap:10px}.en-col{max-width:none;min-width:0;flex:none}.en-cb{overflow:visible}.en-barra{margin:8px 8px 0;padding:6px}.en-vis button{padding:0 9px;font-size:12.5px}}' +
    '@media (prefers-reduced-motion:reduce){.en-c,.en-sk,.en-ib.gira svg{animation:none}}';

  var S = { loja: lsGet('smartfarma-ent-loja', 'todas'), origem: lsGet('smartfarma-ent-origem', 'todas'), q: '', dados: null, t: 0, carregando: false, erro: '', timer: null, relogio: null, mais: {} };
  /* [perf] a última leitura fica na sessão desta aba e vale para todos os tickets: o contador de atrasadas aparece sem chamar o n8n
     e abrir a aba usa a leitura de menos de 1 minuto. sessionStorage: some quando a aba do Prisme fecha (tem nome e endereço de cliente). */
  var CK_ENT = 'sf:ent', BADGE_MS = 5 * 60000;
  var ss = null; try { ss = window.sessionStorage; ss.getItem('x'); } catch (e) { ss = null; }
  function cacheLe() { if (!ss) return null; try { var v = JSON.parse(ss.getItem(CK_ENT) || 'null'); return v && v.em && v.j && v.j.ok ? v : null; } catch (e) { return null; } }
  function cacheGrava(j) { if (!ss) return; try { ss.setItem(CK_ENT, JSON.stringify({ em: Date.now(), j: j })); } catch (e) {} }
  function usaCache(c) { S.dados = c.j; S.t = c.em; S.erro = ''; if (c.j.prazos) PRAZO = c.j.prazos; }

  function monta() {
    var abas = $('#abas'), corpo = $('#corpo');
    if (!abas || !corpo || $('#entregas')) return false;
    var st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
    var b = document.createElement('button'); b.dataset.aba = 'entregas'; b.innerHTML = 'Entregas <span class="bdg en-al" id="bdgEnt" hidden>0</span>';
    abas.appendChild(b);
    var sec = document.createElement('section'); sec.className = 'pn'; sec.id = 'entregas';
    sec.innerHTML = '<div class="en-barra">' +
      '<div class="en-vis" id="enLoja"><button data-v="todas">Todas</button><button data-v="3">Filial 3</button></div>' +
      '<div class="en-vis" id="enOrig"><button data-v="todas">Todas</button><button data-v="whatsapp">WhatsApp</button><button data-v="telefone">Telefone</button></div>' +
      '<label class="en-q">' + SVG.lupa + '<input id="enQ" placeholder="Buscar por venda, telefone, rua ou entregador" maxlength="40" autocomplete="off"></label>' +
      '<div class="en-at"><span id="enHora"></span><button class="en-ib" id="enAtu" title="Atualizar agora">' + SVG.atualiza + '</button></div>' +
      '</div><div class="en-cols" id="enCols"></div>';
    var ped = $('#pedido'); corpo.insertBefore(sec, ped || null);
    var l2 = $('.lnc2');
    if (l2) { var bl = document.createElement('button'); bl.type = 'button'; bl.dataset.vai = 'entregas'; bl.innerHTML = SVG.moto + 'Entregas'; l2.appendChild(bl); }
    liga(sec);
    return true;
  }

  function liga(sec) {
    $('#enLoja').addEventListener('click', function (e) { var b = e.target.closest('button'); if (!b) return; S.loja = b.dataset.v; lsSet('smartfarma-ent-loja', S.loja); desenha(); });
    $('#enOrig').addEventListener('click', function (e) { var b = e.target.closest('button'); if (!b) return; S.origem = b.dataset.v; lsSet('smartfarma-ent-origem', S.origem); desenha(); });
    var dq; $('#enQ').addEventListener('input', function () { var v = this.value; clearTimeout(dq); dq = setTimeout(function () { S.q = v.trim().toLowerCase(); desenha(); }, 200); });
    $('#enAtu').addEventListener('click', function () { carrega(true); });
    $('#enCols').addEventListener('click', function (e) {
      var m = e.target.closest('[data-mais]'); if (m) { S.mais[m.dataset.mais] = true; desenha(); return; }
      if (e.target.closest('[data-tenta]')) carrega(true);
    });
    new MutationObserver(function () { visivel() ? inicia() : para(); }).observe(sec, { attributes: true, attributeFilter: ['class'] });
    document.addEventListener('visibilitychange', function () { if (document.hidden) para(); else if (visivel()) inicia(); });
    var c = cacheLe(); if (c && Date.now() - c.em < BADGE_MS) { usaCache(c); desenha(); } /* [perf] sem chamada ao abrir a conversa: contador vem da última leitura desta aba */
  }

  function visivel() { var s = $('#entregas'); return !!s && s.classList.contains('on') && !document.hidden; }
  function inicia() {
    if (S.timer) return;
    var c = cacheLe(); if (c && c.em > S.t) { usaCache(c); desenha(); }
    var falta = S.dados ? Math.max(0, ATUALIZA_MS - (Date.now() - S.t)) : 0; /* [perf] leitura de menos de 1 min: mostra e lê no tempo que falta */
    if (!falta) carrega(false);
    S.timer = setTimeout(function () { carrega(false); S.timer = setInterval(function () { carrega(false); }, ATUALIZA_MS); }, falta || ATUALIZA_MS);
    if (!S.relogio) S.relogio = setInterval(function () { if (visivel() && S.dados) desenha(); }, 30000); /* relógio dos cartões entre leituras */
  }
  function para() { if (S.timer) { clearTimeout(S.timer); clearInterval(S.timer); S.timer = null; } if (S.relogio) { clearInterval(S.relogio); S.relogio = null; } }

  function carrega(manual, silencioso) {
    if (S.carregando) return; S.carregando = true;
    var at = $('#enAtu'); if (at) at.classList.add('gira');
    if (!S.dados && !silencioso) esqueleto();
    var ctl = new AbortController(); var to = setTimeout(function () { ctl.abort(); }, 15000);
    fetch(API, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ k: P.k || '', acao: 'entregas', ctx: { userId: P.user_LoggedIn || P.userId || '', ticketId: P.ticketId || '' } }), signal: ctl.signal })
      .then(function (r) { return r.json().catch(function () { return { ok: false, erro: 'resposta ' + r.status }; }); })
      .catch(function (e) { return { ok: false, erro: e.name === 'AbortError' ? 'tempo esgotado' : 'sem conexão' }; })
      .then(function (j) {
        clearTimeout(to); S.carregando = false; if (at) at.classList.remove('gira');
        if (!j || !j.ok) { S.erro = (j && j.erro) || 'erro'; if (!silencioso) desenha(); return; }
        S.erro = ''; S.dados = j; S.t = Date.now(); if (j.prazos) PRAZO = j.prazos; cacheGrava(j); /* [perf] */
        desenha();
      });
  }

  function esqueleto() {
    var c = $('#enCols'); if (!c) return;
    c.innerHTML = ['Esperando entregador', 'Na rua', 'Entregues hoje'].map(function (t) { return '<div class="en-col"><div class="en-ch"><span class="cor" style="background:#cbd5e1"></span><b>' + t + '</b></div><div class="en-cb"><div class="en-sk"></div><div class="en-sk"></div></div></div>'; }).join('');
  }

  /* minutos atualizados entre uma leitura e outra */
  function passou() { return S.t ? Math.floor((Date.now() - S.t) / 60000) : 0; }
  function minEspera(x) { return x.min_lanc == null ? null : x.min_lanc + passou(); }
  function minRua(x) { return x.min_saiu == null ? null : x.min_saiu + passou(); }
  function nivel(x) {
    if (x.etapa === 'espera') { var m = minEspera(x); return m >= PRAZO.espera ? 'en-al' : (m >= PRAZO.espera * 0.66 ? 'en-av' : ''); }
    if (x.etapa === 'rua') { var r = minRua(x); return r >= PRAZO.rua ? 'en-al' : (r >= PRAZO.rua * 0.66 ? 'en-av' : ''); }
    return '';
  }

  function filtra(lista) {
    return lista.filter(function (x) {
      if (S.loja !== 'todas' && String(x.loja) !== String(S.loja)) return false;
      if (S.origem !== 'todas' && x.origem !== S.origem) return false;
      if (S.q) {
        var q = S.q, qd = q.replace(/\D/g, '');
        var alvo = [x.venda, x.pedido, x.endereco, x.entregador, x.cliente].join(' ').toLowerCase();
        if (alvo.indexOf(q) < 0 && !(qd.length >= 4 && String(x.telefone || '').indexOf(qd) >= 0)) return false;
      }
      return true;
    });
  }

  function desenha() {
    var cols = $('#enCols'); if (!cols) return;
    marcaSeg('#enLoja', S.loja); marcaSeg('#enOrig', S.origem);
    if (S.erro && !S.dados) {
      var msg = S.erro === 'chave' ? 'Painel sem a chave de acesso na URL do iFrame' : (S.erro === 'banco' ? 'O banco do ERP não respondeu' : 'Não consegui ler as entregas (' + S.erro + ')');
      cols.innerHTML = '<div class="en-erro">' + esc(msg) + '<button class="bt sec" data-tenta>Tentar de novo</button></div>'; return;
    }
    if (!S.dados) return;
    var todas = S.dados.itens || [];
    var lista = filtra(todas);
    var esp = lista.filter(function (x) { return x.etapa === 'espera'; }).sort(function (a, b) { return (minEspera(b) || 0) - (minEspera(a) || 0); });
    var rua = lista.filter(function (x) { return x.etapa === 'rua'; }).sort(function (a, b) { return (minRua(b) || 0) - (minRua(a) || 0); });
    var hoje = String(S.dados.agora || '').slice(0, 10);
    var ent = lista.filter(function (x) { return x.etapa === 'entregue' && String(x.finalizado || x.lancado || '').slice(0, 10) === hoje; }).sort(function (a, b) { return String(b.finalizado || '').localeCompare(String(a.finalizado || '')); });
    var canc = lista.filter(function (x) { return x.etapa === 'cancelado'; }).length;
    var alE = esp.filter(function (x) { return nivel(x) === 'en-al'; }).length, alR = rua.filter(function (x) { return nivel(x) === 'en-al'; }).length;
    var rotas = ent.map(function (x) { return x.min_rota; }).filter(function (m) { return m != null && m >= 0 && m < 600; });
    var media = rotas.length ? Math.round(rotas.reduce(function (s, m) { return s + m; }, 0) / rotas.length) : null;
    var subEnt = [media != null ? 'Rota média ' + dur(media) : '', canc ? canc + ' cancelada' + (canc > 1 ? 's' : '') : ''].filter(Boolean).join(' · ');

    cols.innerHTML =
      coluna('espera', 'Esperando entregador', '#f59e0b', esp, alE, alE ? '' : 'Prazo de ' + PRAZO.espera + ' min', 'Nenhuma entrega esperando entregador.') +
      coluna('rua', 'Na rua', '#3b82f6', rua, alR, alR ? '' : 'Prazo de ' + dur(PRAZO.rua) + ' para a baixa', 'Nenhuma entrega na rua agora.') +
      coluna('entregue', 'Entregues hoje', '#00ba70', ent, 0, subEnt, 'Nenhuma entrega concluída hoje ainda.');

    $('#enHora').textContent = S.erro ? 'sem atualizar (' + S.erro + ')' : 'Atualizado às ' + hora(S.dados.agora);
    var bdg = $('#bdgEnt'); var nal = todas.filter(function (x) { return (x.etapa === 'espera' || x.etapa === 'rua') && nivel(x) === 'en-al' && (S.loja === 'todas' || String(x.loja) === String(S.loja)); }).length;
    if (bdg) { bdg.hidden = !nal; bdg.textContent = nal; bdg.title = nal + ' entrega' + (nal > 1 ? 's' : '') + ' fora do prazo'; }
  }

  function marcaSeg(sel, v) { var el = $(sel); if (!el) return; Array.prototype.forEach.call(el.querySelectorAll('button'), function (b) { b.classList.toggle('on', String(b.dataset.v) === String(v)); }); }

  function coluna(k, tit, cor, itens, atras, sub, vazio) {
    var lim = S.mais[k] ? itens.length : 30;
    var h = '<div class="en-col"><div class="en-ch"><span class="cor" style="background:' + cor + '"></span><b>' + esc(tit) + '</b>' +
      (atras ? '<span class="en-cont al" title="Fora do prazo">' + atras + ' atrasada' + (atras > 1 ? 's' : '') + '</span>' : '') +
      '<span class="en-cont">' + itens.length + '</span></div>' + (sub ? '<div class="en-sub">' + esc(sub) + '</div>' : '') + '<div class="en-cb">';
    if (!itens.length) h += '<div class="en-vz">' + esc(vazio) + '</div>';
    itens.slice(0, lim).forEach(function (x) { h += cartao(x); });
    if (itens.length > lim) h += '<button class="en-mais" data-mais="' + k + '">Mostrar mais ' + (itens.length - lim) + '</button>';
    return h + '</div></div>';
  }

  function cartao(x) {
    var nv = nivel(x), tp = '', dica = 'Lançada às ' + hora(x.lancado);
    if (x.etapa === 'espera') tp = dur(minEspera(x));
    else if (x.etapa === 'rua') { tp = dur(minRua(x)); dica += ', saiu às ' + hora(x.saiu); }
    else if (x.etapa === 'entregue') { tp = hora(x.finalizado); dica += ', saiu às ' + hora(x.saiu) + ', baixa às ' + hora(x.finalizado) + (x.min_rota != null ? ' (rota de ' + dur(x.min_rota) + ')' : ''); }
    var wa = x.origem === 'whatsapp';
    var h = '<div class="en-c" title="' + esc(dica) + '"><div class="en-l1"><span class="en-ic ' + (wa ? 'wa' : 'tf') + '" title="' + (wa ? 'Pedido do WhatsApp' : 'Pedido por telefone') + '">' + (wa ? SVG.zap : SVG.tel) + '</span>' +
      '<strong>Venda ' + esc(x.venda) + (x.pedido ? ' · ' + esc(x.pedido) : '') + '</strong>' + (nv === 'en-al' ? '<span class="en-dl">Atrasada</span>' : '') + '</div>';
    var pv = [x.endereco, x.cliente ? cap(x.cliente) : ''].filter(Boolean).join(' · ');
    h += '<div class="en-pv">' + esc(pv || 'Sem endereço no ERP') + '</div>';
    var info = [x.telefone ? fone(x.telefone) : '', 'lançada ' + hora(x.lancado), x.saiu ? 'saiu ' + hora(x.saiu) : ''].filter(Boolean).join(' · ');
    h += '<div class="en-pv" style="font-size:12px">' + esc(info) + '</div>';
    var chips = '<span class="en-ch2 ' + (wa ? 'g' : 'b') + '">' + (wa ? 'WhatsApp' : 'Telefone') + '</span>';
    if (S.loja === 'todas') chips += '<span class="en-ch2 n">' + esc(LOJAS[x.loja] || ('Loja ' + x.loja)) + '</span>';
    if (x.entregador && x.etapa !== 'espera') chips += '<span class="en-ch2 p">' + esc(x.entregador) + '</span>';
    h += '<div class="en-l3"><div class="en-chips">' + chips + '</div><span class="en-tp ' + nv + '">' + esc(tp) + '</span></div></div>';
    return h;
  }

  if (!monta()) document.addEventListener('DOMContentLoaded', monta);
  /* [perf] relógio dos cartões (30 s) agora liga e desliga com a aba, em inicia() e para() */
})();
