(function () {
'use strict';
var API = 'https://prismen8n.prismeapp.com.br/webhook/smartfarma-painel';
var API_PROMO = 'https://prismen8n.prismeapp.com.br/webhook/smartfarma-painel-promos'; /* [FLOW SMARTFARMA] 18: promoções do Trier (vigência, campanha por pagamento, leve mais pague menos) */
var FORMA_PAG = { '1': 'DINHEIRO', '2': 'CARTAO', '3': 'CARTAO', '9': 'CARTAO' }; /* condição de pagamento do Trier por botão do painel (Pix entra como cartão 4 na condição CARTAO) */
var NOME_FORMA = { CARTAO: 'cartão', DINHEIRO: 'dinheiro' };
var EMO_FORMA = { CARTAO: '💳', DINHEIRO: '💵' };
var EMO_PAG = { '9': '📲', '2': '💳', '3': '💳', '1': '💵' };
var NUM_EMO = ['1️⃣', '2️⃣', '3️⃣', '4️⃣', '5️⃣', '6️⃣', '7️⃣', '8️⃣', '9️⃣', '🔟'];
var LOJAS = { 3: 'Filial 3' }; /* Smart Farma: token do Trier é de uma filial só (3). Nome da loja a confirmar. */
var LOJA_PADRAO = 3, CLIENTE_NOME = 'Smart Farma';
var TAXA_FLOW = 3.00 /* CONFIG: taxa padrão de entrega, a confirmar com a Smart Farma (no Trier a taxa sai como produto 56401) */, TAXA_MAX = 50, VENCE_AVISO = 90; /* validade: avisa quando o lote mais próximo vence em até 90 dias */ /* mesma taxa fixa do Flow (TAXA_ENTREGA no ROUTER do 01); o atendente pode editar */

/* ---------- parâmetros da URL (o Prisme acrescenta os dados do ticket) ---------- */
var P = (function () {
  var raw = (location.search + '&' + location.hash.slice(1)).replace(/\?/g, '&');
  var o = {};
  raw.split('&').forEach(function (kv) {
    if (!kv) return;
    var i = kv.indexOf('='); var k = i < 0 ? kv : kv.slice(0, i); var v = i < 0 ? '' : kv.slice(i + 1);
    try { k = decodeURIComponent(k); v = decodeURIComponent(v.replace(/\+/g, ' ')); } catch (e) {}
    if (k && !(k in o)) o[k] = v;
  });
  return o;
})();
var CTX = {
  userId: P.user_LoggedIn || P.userId || '', ticketId: P.ticketId || '', contactNumber: P.contactNumber || '',
  contactCPFCNPJ: P.contactCPFCNPJ || '', companyId: P.companyId || '', connectionId: P.ticket_connectionId || '', ticket_UUID: P.ticket_UUID || ''
};

/* ---------- utilidades ---------- */
function $(s, r) { return (r || document).querySelector(s); }
function $$(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }
function esc(v) { return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
var fmtR = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
function brl(v) { return v == null || isNaN(v) ? '-' : fmtR.format(v); }
function num(v, d) { return v == null || isNaN(v) ? '-' : Number(v).toLocaleString('pt-BR', { minimumFractionDigits: d || 0, maximumFractionDigits: d || 0 }); }
function prazo(d) { /* texto relativo da validade */
  if (d == null) return '';
  if (d < 0) return 'vencido há ' + (-d === 1 ? '1 dia' : num(-d) + ' dias');
  if (d === 0) return 'vence hoje';
  if (d <= VENCE_AVISO) return 'vence em ' + (d === 1 ? '1 dia' : num(d) + ' dias');
  var m = Math.round(d / 30.4); return 'vence em ' + (m <= 1 ? '1 mês' : num(m) + ' meses');
}
function tagValidade(dias, data, curto) { /* só aparece perto do vencimento ou vencido */
  if (dias == null || dias > VENCE_AVISO) return '';
  var t = dias < 0 ? 'Lote vencido' : (curto ? 'Vence em ' + num(dias) + ' d' : prazo(dias).replace(/^v/, 'V'));
  return '<span class="tg ' + (dias < 0 ? 'rec' : 'par') + ' vl" title="Lote mais próximo do vencimento: ' + dt(data) + '">' + SVG.relogio + t + '</span>';
}
function dt(s) { if (!s) return '-'; var p = String(s).slice(0, 10).split('-'); return p.length === 3 ? p[2] + '/' + p[1] + '/' + p[0] : s; }
function fone(t) { t = String(t || '').replace(/\D/g, ''); if (t.length === 11) return '(' + t.slice(0, 2) + ') ' + t.slice(2, 7) + '-' + t.slice(7); if (t.length === 10) return '(' + t.slice(0, 2) + ') ' + t.slice(2, 6) + '-' + t.slice(6); return t; }
function cpfF(t) { t = String(t || '').replace(/\D/g, ''); return t.length === 11 ? t.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, '$1.$2.$3-$4') : t; }
function ini(n) { var p = String(n || '?').trim().split(/\s+/); return ((p[0] || '?')[0] + (p.length > 1 ? p[p.length - 1][0] : '')).toUpperCase(); }
function cap(s) { return String(s || '').toLowerCase().replace(/(^|\s)\S/g, function (c) { return c.toUpperCase(); }); }
var SVG = {
  info: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/></svg>',
  cart: '<svg viewBox="0 0 24 24"><circle cx="9" cy="20" r="1.5"/><circle cx="18" cy="20" r="1.5"/><path d="M2 3h3l2.7 12.4a2 2 0 0 0 2 1.6h7.6a2 2 0 0 0 2-1.5L21 8H6"/></svg>',
  send: '<svg viewBox="0 0 24 24"><path d="m22 2-7 20-4-9-9-4z"/><path d="M22 2 11 13"/></svg>',
  plus: '<svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg>',
  minus: '<svg viewBox="0 0 24 24"><path d="M5 12h14"/></svg>',
  trash: '<svg viewBox="0 0 24 24"><path d="M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14"/></svg>',
  x: '<svg viewBox="0 0 24 24"><path d="M18 6 6 18M6 6l12 12"/></svg>',
  user: '<svg viewBox="0 0 24 24"><circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/></svg>',
  box: '<svg viewBox="0 0 24 24"><path d="M21 8 12 3 3 8v8l9 5 9-5z"/><path d="m3 8 9 5 9-5M12 13v8"/></svg>',
  relogio: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>'
};
var tTo;
function toast(m, ms) { var t = $('#toast'); t.textContent = m; t.classList.add('on'); clearTimeout(tTo); tTo = setTimeout(function () { t.classList.remove('on'); }, ms || 2600); }
var store = (function () { try { var k = '__t'; localStorage.setItem(k, '1'); localStorage.removeItem(k); return localStorage; } catch (e) { return null; } })();
function lsGet(k, d) { if (!store) return d; try { var v = store.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } }
function lsSet(k, v) { if (!store) return; try { store.setItem(k, JSON.stringify(v)); } catch (e) {} }
/* tema: segue o claro/escuro da plataforma; o script do Prisme manda o tema no 'estado' e quando ele muda */
function aplicaTema(t, anima) { t = (t === 'escuro' || t === 'dark') ? 'escuro' : 'claro'; var h = document.documentElement; lsSet('smartfarma-tema', t); if (h.getAttribute('data-tema') === t) return; if (anima) { h.classList.add('troca-tema'); setTimeout(function () { h.classList.remove('troca-tema'); }, 450); } h.setAttribute('data-tema', t); }
aplicaTema(new URLSearchParams(location.search).get('tema') || lsGet('smartfarma-tema', 'claro'));

/* ---------- chamada ao n8n ---------- */
function api(acao, extra) {
  var ctl = new AbortController(); var to = setTimeout(function () { ctl.abort(); }, 15000);
  var url = (extra && extra.__url) || API, keep = !!(extra && extra.__keep); if (extra) { delete extra.__url; delete extra.__keep; }
  var body = Object.assign({ k: P.k || '', acao: acao, loja: S.loja, ctx: CTX }, extra || {});
  return fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), signal: ctl.signal, keepalive: keep })
    .then(function (r) { return r.json().catch(function () { return { ok: false, erro: 'resposta ' + r.status }; }); })
    .catch(function (e) { return { ok: false, erro: e.name === 'AbortError' ? 'tempo esgotado' : 'sem conexão' }; })
    .then(function (j) { clearTimeout(to); return j || { ok: false, erro: 'vazio' }; });
}
var ERROS = { chave: 'Painel sem a chave de acesso na URL do iFrame', termo: 'Digite pelo menos 2 letras', banco: 'O banco do ERP não respondeu', nao_encontrado: 'Produto não encontrado' };
function msgErro(j) { return ERROS[j.erro] || ('Não deu certo: ' + (j.erro || 'erro')); }

/* ---------- promoções do Trier ([18]): preço geral, preço por forma de pagamento e leve mais pague menos ---------- */
function r2(v) { return Math.round(v * 100) / 100; }
function precoRegra(r, base) { if (!r) return 0; if (r.p > 0) return r2(r.p); if (r.pct > 0 && base > 0) return r2(base * (1 - r.pct / 100)); return 0; }
function todasFormas(pags) { var fs = S.formas.length ? S.formas : ['CARTAO', 'DINHEIRO']; return fs.every(function (f) { return (pags || []).indexOf(f) >= 0; }); }
function promoDe(id, base) {
  var pm = S.promos && S.promos[id]; if (!pm || !(base > 0)) return null;
  var o = { base: base, geral: 0, fim: '', forma: {}, prog: [] };
  var poe = function (v, fim) { if (v > 0 && v < base - 0.004 && (!o.geral || v < o.geral)) { o.geral = v; o.fim = fim || ''; } };
  (pm.v || []).forEach(function (r) { poe(precoRegra(r, base), r.fim); });
  var fs = S.formas.length ? S.formas : Object.keys(pm.c || {});
  /* campanha que vale em todas as formas de pagamento conta como preço geral (vale o maior preço entre elas) */
  if (pm.c && fs.length && fs.every(function (f) { return pm.c[f]; })) {
    var pior = 0, fimP = ''; fs.forEach(function (f) { var v = precoRegra(pm.c[f], base); if (v > pior) { pior = v; fimP = pm.c[f].fim; } }); poe(pior, fimP);
  }
  var ref = o.geral || base;
  Object.keys(pm.c || {}).forEach(function (f) { var v = precoRegra(pm.c[f], base); if (v > 0 && v < ref - 0.004) o.forma[f] = { p: v, fim: pm.c[f].fim }; });
  (pm.g || []).forEach(function (t) { if (t.p > 0 && t.p < ref - 0.004) o.prog.push({ q: t.q, p: r2(t.p), pags: t.pags || [], fim: t.fim }); });
  o.prog.sort(function (a, b) { return a.q - b.q; });
  return (o.geral || Object.keys(o.forma).length || o.prog.length) ? o : null;
}
function aplicaPromo(p) {
  if (!p || !S.promos) return p;
  var base = p.de > 0 ? p.de : p.por, pr = promoDe(p.id, base);
  p.promo = pr; p.de = base; p.por = pr && pr.geral ? pr.geral : base;
  p.desconto = pr && pr.geral ? Math.round((base - pr.geral) / base * 1000) / 10 : 0;
  (p.lojas || []).forEach(function (l) { if (l.loja === S.loja) { l.de = p.de; l.por = p.por; } });
  return p;
}
/* preço do item no carrinho: geral, ou o da forma de pagamento escolhida, ou o do leve mais pague menos quando a quantidade chega lá */
function precoItem(i) {
  if (!S.promos) return i.preco;
  var base = i.de > 0 ? i.de : i.preco, pr = promoDe(i.id, base); if (!pr) return base;
  var v = pr.geral || base, f = FORMA_PAG[S.pag.id];
  if (f && pr.forma[f] && pr.forma[f].p < v) v = pr.forma[f].p;
  pr.prog.forEach(function (t) { if (i.qtd >= t.q && t.p < v && (f ? t.pags.indexOf(f) >= 0 : todasFormas(t.pags))) v = t.p; });
  return v;
}
function reprecifica() {
  if (!S.promos || S.status === 'pedido') return; var mudou = false;
  S.cart.forEach(function (i) { if (!(i.de > 0)) i.de = i.preco; var v = precoItem(i); if (Math.abs(v - i.preco) > 0.004) { i.preco = v; mudou = true; } });
  if (mudou) salvaCarrinho();
}
function carregaPromos() {
  var usa = function (j) {
    S.promos = j.promos; S.formas = j.formas || [];
    S.itens.forEach(aplicaPromo); if (S.itens.length) { desenhaFiltros(); desenhaLista(); }
    desenhaPedido();
  };
  /* cache de 10 minutos neste navegador: o painel abre muitas vezes por dia e as promoções mudam pouco */
  var c = lsGet('smartfarma-promos', null), hoje = new Date().toISOString().slice(0, 10);
  if (c && c.promos && c.em > Date.now() - 10 * 60 * 1000 && c.dia === hoje) return usa(c);
  api('promos', { __url: API_PROMO }).then(function (j) {
    if (!j.ok || !j.promos) return;
    lsSet('smartfarma-promos', { em: Date.now(), dia: hoje, promos: j.promos, formas: j.formas || [] }); usa(j);
  });
}
function fimOferta(d) { var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(d || ''); return m ? m[3] + '/' + m[2] : ''; }

/* ---------- estado ---------- */
var S = {
  loja: lojaInicial(), aba: 'produtos', itens: [], termo: '', origem: null, seq: 0,
  filtro: { oferta: false, estoque: false, parado: false, grupos: {}, labs: {} },
  promos: null, formas: [], ctx: null, fotos: {}, cart: [], entrega: 'loja', end: '', taxa: 0, taxaEd: false, obs: '', status: 'aberto', pedidoRef: '', salvo: '', hostVer: 0, pag: { id: '', troco: '', conferido: false }, nota: 'cliente', cpf: '', endManual: null
};
function lojaInicial() { var l = Number(lsGet('smartfarma-loja', LOJA_PADRAO)); return LOJAS[l] ? l : LOJA_PADRAO; }
var CK = 'smartfarma-carrinho-' + (CTX.ticketId || 'avulso');
(function limpaCarrinhosAntigos() {
  if (!store) return; var lim = Date.now() - 7 * 864e5; var ks = [];
  for (var i = 0; i < store.length; i++) { var k = store.key(i); if (k && k.indexOf('smartfarma-carrinho-') === 0) ks.push(k); }
  ks.forEach(function (k) { var v = lsGet(k, null); if (!v || !v.em || v.em < lim) store.removeItem(k); });
})();
var legado = lsGet(CK, null);
function aplicaCarrinho(c) {
  S.cart = (c.itens || []).map(function (i) { return { id: i.id, nome: i.nome, preco: Number(i.preco) || 0, de: Number(i.de) || 0, qtd: i.qtd || 1, loja: i.loja || LOJA_PADRAO, receita: !!i.receita }; });
  var e = c.entrega || {}; S.entrega = e.tipo === 'delivery' ? 'delivery' : 'loja'; S.end = e.end || ''; S.taxa = Number(e.taxa) || 0; S.taxaEd = !!e.editada; if (e.manual && typeof e.manual === 'object') S.endManual = e.manual; if (S.entrega === 'delivery' && !S.taxaEd && !S.taxa) S.taxa = TAXA_FLOW; S.obs = c.obs || '';
  S.status = c.status || 'aberto'; S.pedidoRef = c.pedido_ref || '';
  if (c.pagamento && S.pag.id !== String(c.pagamento)) S.pag = { id: String(c.pagamento), troco: '', conferido: false };
}
function legadoCarrinho() { return legado && Array.isArray(legado.cart) && legado.cart.length ? { itens: legado.cart, entrega: { tipo: legado.entrega, end: legado.end, taxa: legado.taxa }, obs: legado.obs } : null; }
if (!CTX.ticketId && legadoCarrinho()) aplicaCarrinho(legadoCarrinho());
var tSalva, nSalva = 0;
function salvaCarrinho() {
  if (!CTX.ticketId) { lsSet(CK, { em: Date.now(), cart: S.cart, entrega: S.entrega, end: S.end, taxa: S.taxa, obs: S.obs }); return; }
  S.salvo = 'salvando'; marcaSalvo(); clearTimeout(tSalva);
  tSalva = setTimeout(function () { enviaCarrinho(false); }, 700);
}
function enviaCarrinho(keep) {
    tSalva = null; var seq = ++nSalva;
    api('salvar', { __keep: keep, carrinho: { cliente_erp: (S.ctx && S.ctx.cliente && S.ctx.cliente.id) || 0, itens: S.cart, entrega: { tipo: S.entrega, end: S.end, taxa: S.taxa, editada: S.taxaEd, manual: S.end === 'manual' ? (S.endManual || null) : null }, obs: S.obs, pagamento: S.pag.id } }).then(function (j) {
      if (seq !== nSalva) return; S.salvo = j.ok ? 'salvo' : 'erro'; marcaSalvo(); if (!j.ok) toast('Não consegui salvar o carrinho. Tente de novo.');
    });
}
/* se o atendente fecha ou recarrega antes dos 700 ms, salva na hora */
window.addEventListener('pagehide', function () { if (tSalva) { clearTimeout(tSalva); enviaCarrinho(true); } });
function marcaSalvo() { var el = $('#salvo'); if (!el) return; el.textContent = { salvando: 'salvando...', salvo: 'salvo', erro: 'não salvou' }[S.salvo] || ''; el.style.color = S.salvo === 'erro' ? 'var(--red)' : 'var(--mut)'; }
function carregaCarrinho() {
  if (!CTX.ticketId) return;
  api('carrinho').then(function (j) {
    if (!j.ok) { toast('Não consegui ler o carrinho salvo'); return; }
    if (j.carrinho) { aplicaCarrinho(j.carrinho); S.salvo = 'salvo'; }
    else if (legadoCarrinho()) { aplicaCarrinho(legadoCarrinho()); salvaCarrinho(); }
    if (store) store.removeItem(CK);
    desenhaPedido();
  });
}

/* ---------- layout ---------- */
function layout() {
  var largo = window.innerWidth >= 900;
  document.body.classList.toggle('largo', largo);
  document.body.classList.toggle('estreito', !largo);
  if (largo && S.aba === 'pedido') abre('produtos');
}
window.addEventListener('resize', layout);
function abre(aba) {
  if (aba !== 'pedido' && document.body.classList.contains('lat')) { S.aba = aba; marcaAba(aba); vaiGrande(); return; }
  S.aba = aba; marcaAba(aba);
  if (aba === 'produtos') setTimeout(function () { $('#q').focus(); }, 0);
}
function marcaAba(aba) {
  $$('#abas button').forEach(function (b) { b.classList.toggle('on', b.dataset.aba === aba); });
  $$('.pn').forEach(function (p) { p.classList.toggle('on', p.id === aba); });
}
$('#abas').addEventListener('click', function (e) { var b = e.target.closest('button'); if (b) abre(b.dataset.aba); });
$('#lojas').addEventListener('click', function (e) {
  var b = e.target.closest('button'); if (!b) return; var l = Number(b.dataset.loja); if (l === S.loja) return;
  S.loja = l; lsSet('smartfarma-loja', l); marcaLoja(); toast('Consultando a loja ' + LOJAS[l]);
  if (S.origem) { if (S.origem.tipo === 'busca') buscar(S.origem.termo); else similares(S.origem.id, S.origem.nome); }
});
function marcaLoja() { $$('#lojas button').forEach(function (b) { b.classList.toggle('on', Number(b.dataset.loja) === S.loja); }); }

/* ---------- busca ---------- */
var dbT;
$('#q').addEventListener('input', function () {
  var v = this.value.trim(); $('#limpa').hidden = !v; clearTimeout(dbT);
  if (v.length >= 3) dbT = setTimeout(function () { buscar(v); }, 450);
});
$('#limpa').addEventListener('click', function () { $('#q').value = ''; this.hidden = true; $('#q').focus(); });
$('#fBusca').addEventListener('submit', function (e) { e.preventDefault(); clearTimeout(dbT); var v = $('#q').value.trim(); if (v.length < 2) return toast('Digite pelo menos 2 letras'); buscar(v); });
function carregando() { $('#lista').innerHTML = '<div class="sk"></div><div class="sk"></div><div class="sk"></div><div class="sk"></div>'; }
function buscar(termo) {
  if (S.origem && S.origem.tipo === 'busca' && S.origem.termo === termo && S.origem.loja === S.loja && S.itens.length && !S.forca) return;
  var seq = ++S.seq; S.origem = { tipo: 'busca', termo: termo, loja: S.loja }; carregando(); $('#cab').innerHTML = 'Buscando <b>' + esc(termo) + '</b>...';
  api('buscar', { termo: termo }).then(function (j) { if (seq !== S.seq) return; recebe(j); });
}
function similares(id, nome) {
  var seq = ++S.seq; S.origem = { tipo: 'similar', id: id, nome: nome, loja: S.loja }; abre('produtos'); fechaModal(); carregando();
  $('#cab').innerHTML = 'Buscando similares...';
  api('similares', { id: id }).then(function (j) { if (seq !== S.seq) return; recebe(j); });
}
function recebe(j) {
  if (!j.ok) { S.itens = []; $('#cab').textContent = ''; $('#lista').innerHTML = '<div class="vaz">' + esc(msgErro(j)) + '</div>'; return; }
  S.itens = (j.itens || []).map(aplicaPromo); S.filtro.grupos = {}; S.filtro.labs = {};
  desenhaFiltros(); desenhaLista(); pedeFotos(S.itens.map(function (p) { return p.id; }));
}
function passa(p) {
  var f = S.filtro;
  if (f.oferta && !(p.desconto > 0 || p.promo)) return false;
  if (f.estoque && !(p.estoque > 0)) return false;
  if (f.parado && !p.parado) return false;
  var gs = Object.keys(f.grupos).filter(function (k) { return f.grupos[k]; }); if (gs.length && gs.indexOf(p.grupo || '') < 0) return false;
  var ls = Object.keys(f.labs).filter(function (k) { return f.labs[k]; }); if (ls.length && ls.indexOf(p.lab || '') < 0) return false;
  return true;
}
function conta(campo) { var c = {}; S.itens.forEach(function (p) { var k = p[campo] || ''; if (k) c[k] = (c[k] || 0) + 1; }); return Object.keys(c).sort(function (a, b) { return c[b] - c[a]; }).slice(0, 10).map(function (k) { return [k, c[k]]; }); }
function desenhaFiltros() {
  var f = S.filtro, n = function (fn) { return S.itens.filter(fn).length; };
  var h = '<p class="rot">Filtros</p>' +
    chk('oferta', 'Em oferta', n(function (p) { return p.desconto > 0 || !!p.promo; })) +
    chk('estoque', 'Com estoque', n(function (p) { return p.estoque > 0; })) +
    chk('parado', 'Parados', n(function (p) { return p.parado; }));
  var gr = conta('grupo'); if (gr.length) h += '<p class="rot">Grupos</p>' + gr.map(function (g) { return chk('g:' + g[0], cap(g[0]), g[1], f.grupos[g[0]]); }).join('');
  var lb = conta('lab'); if (lb.length) h += '<p class="rot">Laboratórios</p>' + lb.map(function (g) { return chk('l:' + g[0], cap(g[0]), g[1], f.labs[g[0]]); }).join('');
  $('#filtros').innerHTML = S.itens.length ? h : '';
  function chk(k, rot, q, on) { if (on === undefined) on = f[k]; return '<label class="chk"><input type="checkbox" data-f="' + esc(k) + '"' + (on ? ' checked' : '') + '>' + esc(rot) + '<small>' + q + '</small></label>'; }
  $('#chips').innerHTML = S.itens.length ? ['oferta', 'estoque', 'parado'].map(function (k) { return '<button class="chip' + (f[k] ? ' on' : '') + '" data-c="' + k + '">' + { oferta: 'Em oferta', estoque: 'Com estoque', parado: 'Parados' }[k] + '</button>'; }).join('') : '';
}
$('#filtros').addEventListener('change', function (e) {
  var k = e.target.dataset.f; if (!k) return; var v = e.target.checked;
  if (k.indexOf('g:') === 0) S.filtro.grupos[k.slice(2)] = v; else if (k.indexOf('l:') === 0) S.filtro.labs[k.slice(2)] = v; else S.filtro[k] = v;
  desenhaFiltros(); desenhaLista();
});
$('#chips').addEventListener('click', function (e) { var b = e.target.closest('[data-c]'); if (!b) return; S.filtro[b.dataset.c] = !S.filtro[b.dataset.c]; desenhaFiltros(); desenhaLista(); });
function img(id) { var b = S.fotos[id]; if (!b) return 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="#cbd5e1" stroke-width="1.6"><path d="M21 8 12 3 3 8v8l9 5 9-5z"/><path d="m3 8 9 5 9-5M12 13v8"/></svg>'); var t = b.slice(0, 5) === 'iVBOR' ? 'png' : (b.slice(0, 5) === 'UklGR' ? 'webp' : 'jpeg'); return 'data:image/' + t + ';base64,' + b; }
function pedeFotos(ids) {
  ids = ids.filter(function (id) { return !(id in S.fotos); }).slice(0, 60); if (!ids.length) return;
  api('fotos', { ids: ids }).then(function (j) {
    if (!j.ok || !j.fotos) return;
    Object.keys(j.fotos).forEach(function (k) { S.fotos[k] = j.fotos[k]; });
    $$('img[data-id]').forEach(function (el) { if (S.fotos[el.dataset.id]) el.src = img(el.dataset.id); });
  });
}
function desenhaLista() {
  var vis = S.itens.filter(passa), o = S.origem || {};
  var tit = o.tipo === 'similar' ? 'Similares de <b>' + esc(o.nome) + '</b> · <button class="lnk" id="volta">voltar à busca</button>' : '<b>' + S.itens.length + '</b> produtos para <b>' + esc(o.termo || '') + '</b>';
  $('#cab').innerHTML = tit + ' · loja ' + LOJAS[S.loja] + (vis.length !== S.itens.length ? ' · ' + vis.length + ' no filtro' : '') + (S.itens.length >= 40 ? ' · mostrando os 40 primeiros, refine a busca' : '');
  var v = $('#volta'); if (v) v.onclick = function () { var t = $('#q').value.trim(); if (t.length >= 2) { S.forca = 1; buscar(t); S.forca = 0; } else { S.itens = []; S.origem = null; $('#cab').textContent = ''; $('#lista').innerHTML = ''; $('#filtros').innerHTML = ''; $('#chips').innerHTML = ''; } };
  if (!vis.length) { $('#lista').innerHTML = '<div class="vaz">' + (S.itens.length ? 'Nenhum produto neste filtro.' : (o.tipo === 'similar' ? 'Nenhum similar com a mesma substância e dose.' : 'Nada encontrado. Tente outro nome ou a substância.')) + '</div>'; return; }
  $('#lista').innerHTML = vis.map(linha).join('');
}
function linha(p) {
  var t = [];
  if (p.lab) t.push('<span class="tg lab" title="Laboratório">' + esc(p.lab) + '</span>');
  if (p.grupo) t.push('<span class="tg">' + esc(cap(p.grupo)) + '</span>');
  t.push(p.estoque > 0 ? '<span class="tg ok">' + num(p.estoque) + ' un. disp.</span>' : '<span class="tg zero">Sem estoque</span>');
  if (p.estoque_outra > 0) t.push('<span class="tg" title="Estoque na outra loja">' + LOJAS[S.loja === 1 ? 4 : 1] + ': ' + num(p.estoque_outra) + '</span>');
  if (p.desconto > 0) t.push('<span class="tg of">Oferta ' + num(p.desconto, 1) + '%</span>');
  if (p.promo) { Object.keys(p.promo.forma).forEach(function (f) { t.push('<span class="tg of">No ' + NOME_FORMA[f] + ': ' + brl(p.promo.forma[f].p) + '</span>'); }); p.promo.prog.forEach(function (g) { t.push('<span class="tg of">Leve ' + g.q + ': ' + brl(g.p) + ' cada</span>'); }); }
  if (p.estoque > 0 && p.validade) t.push(tagValidade(p.validade_dias, p.validade, true));
  if (p.parado) t.push('<span class="tg par" title="Com estoque e sem venda há 120 dias ou mais">Parado' + (p.dias_sem_venda != null ? ' · ' + p.dias_sem_venda + ' dias' : '') + '</span>');
  var t2 = [];
  if (p.receita) t2.push('<span class="tg rec">Retém receita</span>');
  if (p.controlado) t2.push('<span class="tg rec">Controlado</span>');
  if (p.antibiotico) t2.push('<span class="tg rec">Antibiótico</span>');
  (p.substancias || []).forEach(function (s) { t2.push('<span class="tg sb" data-sim="' + p.id + '" title="Ver similares com a mesma substância">' + esc(s) + '</span>'); });
  t2.push('<span class="tg lv">Cód ' + p.id + (p.ean ? ' · EAN ' + esc(p.ean) : '') + '</span>');
  return '<div class="prod' + (p.estoque > 0 ? '' : ' sem') + '" data-id="' + p.id + '">' +
    '<img class="th" data-id="' + p.id + '" src="' + img(p.id) + '" alt="">' +
    '<div class="inf"><div class="nm">' + esc(p.nome) + '</div><div class="tags">' + t.join('') + '</div><div class="tags">' + t2.join('') + '</div></div>' +
    '<div class="pr">' + (p.de > p.por ? '<s>' + brl(p.de) + '</s>' : '') + '<b>' + brl(p.por) + '</b>' + (p.custo ? '<small>custo ' + brl(p.custo) + ' · mk ' + num(p.markup, 1) + '%</small>' : '') + '</div>' +
    '<div class="ac"><button class="ib" data-det="' + p.id + '" title="Detalhes, custos e outras lojas">' + SVG.info + '</button>' +
    '<button class="ib add" data-add="' + p.id + '" title="Adicionar ao pedido">' + SVG.cart + '</button>' +
    '<button class="ib" data-env="' + p.id + '" title="Enviar ao cliente">' + SVG.send + '</button></div></div>';
}
$('#lista').addEventListener('click', function (e) {
  var a = e.target.closest('[data-add]'), d = e.target.closest('[data-det]'), s = e.target.closest('[data-sim]');
  var acha = function (id) { return S.itens.filter(function (p) { return p.id === Number(id); })[0]; };
  var en = e.target.closest('[data-env]');
  if (en) abreEnvioProduto(acha(en.dataset.env));
  else if (a) addCarrinho(acha(a.dataset.add));
  else if (d) detalhe(Number(d.dataset.det));
  else if (s) { var p = acha(s.dataset.sim); similares(p.id, p.nome); }
});

/* ---------- detalhe ---------- */
function abreModal(h) { vaiGrande(); $('#modal').innerHTML = '<button class="ib fx" id="fx" title="Fechar">' + SVG.x + '</button>' + h; $('#fundo').classList.add('on'); $('#fx').onclick = fechaModal; }
function fechaModal() { $('#fundo').classList.remove('on'); }
$('#fundo').addEventListener('click', function (e) { if (e.target === this) fechaModal(); });
document.addEventListener('keydown', function (e) { if (e.key !== 'Escape') return; if ($('#fundo').classList.contains('on')) return fechaModal(); if (document.body.classList.contains('hospedado') && modo !== 'lateral') manda({ tipo: 'modo', modo: 'lateral' }); });
function detalhe(id) {
  abreModal('<div class="sk" style="height:84px"></div><div class="sk" style="height:140px"></div>');
  api('detalhe', { id: id }).then(function (j) {
    if (!j.ok) { abreModal('<div class="vaz">' + esc(msgErro(j)) + '</div>'); return; }
    var p = aplicaPromo(j.produto); S.ult = p; pedeFotos([p.id]);
    var lojas = (p.lojas || []).map(function (l) {
      return '<tr><td>' + esc(LOJAS[l.loja] || l.loja) + (l.loja === S.loja ? ' <span class="tg ok">consultando</span>' : '') + '<small class="vsub estreito">' + num(l.estoque) + ' un</small></td><td class="es">' + num(l.estoque) + ' un</td><td>' + (l.de > l.por ? '<s style="color:#94a3b8">' + brl(l.de) + '</s> ' : '') + '<b>' + brl(l.por) + '</b></td><td style="text-align:right">' + (l.loja === S.loja ? '<button class="bt pri pq" data-addd="1" title="Adicionar ao pedido">' + SVG.cart + '<span class="txt"> Adicionar</span></button>' : '') + '</td></tr>';
    }).join('');
    var subs = (p.substancias || []).map(function (s) { return '<span class="tg sb" data-simd="1">' + esc(s) + '</span>'; }).join('');
    var h = '<div class="mh"><img data-id="' + p.id + '" src="' + img(p.id) + '" alt=""><div><h2>' + esc(p.nome) + '</h2><div class="tags">' +
      (p.lab ? '<span class="tg lab">' + esc(p.lab) + '</span>' : '') + (p.grupo ? '<span class="tg">' + esc(cap(p.grupo)) + (p.subgrupo ? ' · ' + esc(cap(p.subgrupo)) : '') + '</span>' : '') +
      (p.generico ? '<span class="tg">Genérico</span>' : '') + (p.receita ? '<span class="tg rec">Retém receita</span>' : '') + (p.controlado ? '<span class="tg rec">Controlado</span>' : '') + (p.antibiotico ? '<span class="tg rec">Antibiótico</span>' : '') + (p.parado ? '<span class="tg par">Parado</span>' : '') + (p.estoque > 0 && p.validade ? tagValidade(p.validade_dias, p.validade) : '') +
      '</div><div class="tags">' + subs + '<span class="tg lv">Cód ' + p.id + (p.ean ? ' · EAN ' + esc(p.ean) : '') + '</span></div></div></div>' +
      '<p class="rot" style="margin-top:16px">Preço e estoque por loja</p><table class="tb tp"><tr><th>Loja</th><th class="es">Estoque</th><th>Preço</th><th></th></tr>' + lojas + '</table>' +
      htmlValidade(p) +
      '<p class="rot" style="margin-top:16px">Custos e margem (loja ' + LOJAS[S.loja] + ')</p><div class="grade">' +
      g('Custo líquido', brl(p.custo)) + g('Custo de compra', brl(p.custo_compra)) + g('Custo médio', brl(p.custo_medio)) + g('Lucro bruto', p.lucro_bruto == null ? '-' : num(p.lucro_bruto, 1) + '%') + g('Markup', p.markup == null ? '-' : num(p.markup, 1) + '%') +
      (p.atacado > 0 ? g('Atacado', brl(p.atacado) + (p.atacado_min ? ' a partir de ' + num(p.atacado_min) : '')) : '') + '</div>' +
      '<p class="rot" style="margin-top:16px">Giro</p><div class="grade">' + g('Última venda', dt(p.ultima_venda)) + g('Dias sem venda', p.dias_sem_venda == null ? 'sem registro' : num(p.dias_sem_venda)) + g('Última compra', dt(p.ultima_compra)) + '</div>' +
      '<div style="margin-top:16px;display:flex;gap:8px;flex-wrap:wrap">' + (p.substancias && p.substancias.length ? '<button class="bt sec" data-simd="1">Ver similares (mesma substância e dose)</button>' : '') + '<button class="bt sec" id="detEnv">' + SVG.send + ' Enviar ao cliente</button></div>' +
      (p.descricao ? '<p class="rot" style="margin-top:16px">Descrição</p><div style="color:var(--sub);font-size:13px;white-space:pre-line">' + esc(String(p.descricao).slice(0, 1200)) + '</div>' : '');
    abreModal(h);
    $$('[data-addd]', $('#modal')).forEach(function (b) { b.onclick = function () { addCarrinho(p); fechaModal(); }; });
    $$('[data-simd]', $('#modal')).forEach(function (b) { b.onclick = function () { similares(p.id, p.nome); }; });
    $('#detEnv').onclick = function () { abreEnvioProduto(p); };
  });
  function g(r, v) { return '<div><small>' + esc(r) + '</small><b>' + v + '</b></div>'; }
}
function htmlValidade(p) {
  var tit = '<p class="rot" style="margin-top:16px">Validade por lote</p>';
  if (!p.controle_lote) return tit + '<div class="aviso">Este produto não tem controle de lote no ERP. Só controlados e antibióticos têm lote e validade registrados.</div>';
  var lotes = (p.lotes || []).slice().sort(function (a, b) { return ((b.loja === S.loja) - (a.loja === S.loja)) || String(a.validade).localeCompare(String(b.validade)); });
  if (!lotes.length) return tit + '<div class="aviso">Nenhum lote com saldo no ERP.</div>';
  var linhas = lotes.map(function (l) {
    var cls = l.dias < 0 ? 'rec' : (l.dias <= VENCE_AVISO ? 'par' : '');
    return '<tr' + (l.loja === S.loja ? '' : ' class="out"') + '><td class="lj">' + esc(LOJAS[l.loja] || l.loja) + '</td><td><span class="mono">' + esc(l.lote || '-') + '</span><small class="vsub estreito">' + esc(LOJAS[l.loja] || l.loja) + '</small></td><td><b>' + dt(l.validade) + '</b>' +
      (cls ? ' <span class="tg ' + cls + '">' + esc(prazo(l.dias)) + '</span>' : '<small class="vsub">' + esc(prazo(l.dias)) + '</small>') +
      (l.validade_alt ? '<small class="vsub" title="O mesmo lote aparece com outra data em movimentos do ERP. O painel considera a mais próxima.">outra data no ERP: ' + dt(l.validade_alt) + '</small>' : '') + '</td><td style="text-align:right;white-space:nowrap">' + num(l.qtd) + ' un</td></tr>';
  }).join('');
  var dif = (p.lojas || []).filter(function (x) { var s = (p.lotes_soma || {})[String(x.loja)] || 0; return s !== (x.estoque || 0); }).map(function (x) { return LOJAS[x.loja] + ': lotes somam ' + num((p.lotes_soma || {})[String(x.loja)] || 0) + ' un e o estoque mostra ' + num(x.estoque) + ' un'; });
  return tit + '<table class="tb tv"><tr><th class="lj">Loja</th><th>Lote</th><th>Validade</th><th style="text-align:right">Qtd</th></tr>' + linhas + '</table>' +
    (dif.length ? '<div class="aviso" style="margin-top:8px">Conferir no ERP. ' + esc(dif.join('; ')) + '.</div>' : '');
}

/* ---------- carrinho (fase 2: fica neste navegador; fase 3 passa para o n8n) ---------- */
function addCarrinho(p) {
  if (!p) return;
  if (S.status === 'pedido') return toast('Este carrinho já virou pedido. Comece um carrinho novo.');
  var it = S.cart.filter(function (x) { return x.id === p.id && x.loja === S.loja; })[0];
  if (it) it.qtd += 1; else S.cart.push({ id: p.id, nome: p.nome, preco: p.por, de: p.de > 0 ? p.de : p.por, lab: p.lab || '', qtd: 1, loja: S.loja, receita: !!p.receita, estoque: p.estoque });
  if (p.estoque <= 0) toast('Adicionado, mas sem estoque na loja ' + LOJAS[S.loja]);
  else if (p.validade && p.validade_dias < 0) toast('Adicionado. Atenção: há lote vencido em estoque (' + dt(p.validade) + '). Confira o lote ao separar.', 6000);
  else if (p.validade && p.validade_dias <= VENCE_AVISO) toast('Adicionado. O lote mais próximo vence em ' + dt(p.validade) + '.', 4500);
  else toast('Adicionado ao pedido');
  salvaCarrinho(); desenhaPedido();
}
function totais() { var sub = S.cart.reduce(function (s, i) { return s + i.preco * i.qtd; }, 0); var tx = S.entrega === 'delivery' ? (Number(S.taxa) || 0) : 0; return { sub: sub, tx: tx, tot: sub + tx, n: S.cart.reduce(function (s, i) { return s + i.qtd; }, 0) }; }
function desenhaPedido() {
  reprecifica();
  var c = S.ctx && S.ctx.cliente, t = totais(), ends = (S.ctx && S.ctx.enderecos) || [];
  var cli = '<div class="card"><div class="pcli"><div class="av">' + (c ? esc(ini(c.nome)) : SVG.user) + '</div><div style="min-width:0"><b>' + esc(c ? cap(c.nome) : (P.contactName || 'Cliente')) + '</b><span>' +
    (c ? 'Cód ERP ' + c.id + (c.cpf ? ' · CPF ' + esc(cpfF(c.cpf)) : '') : (S.ctx ? 'Sem cadastro no ERP' : 'Carregando cliente...')) + '</span></div><button class="lnk" style="margin-left:auto;font-size:12.5px" id="vCli">ver</button></div></div>';
  var its = S.cart.length ? S.cart.map(function (i, k) {
    var avisos = []; if (i.receita) avisos.push('retém receita'); if (i.loja !== S.loja) avisos.push('loja ' + LOJAS[i.loja]);
    var pr = promoDe(i.id, i.de > 0 ? i.de : i.preco), f = FORMA_PAG[S.pag.id], dica = [];
    if (pr) { Object.keys(pr.forma).forEach(function (x) { if (x !== f && pr.forma[x].p < i.preco) dica.push('no ' + NOME_FORMA[x] + ': ' + brl(pr.forma[x].p)); }); pr.prog.forEach(function (g) { if (i.qtd < g.q && g.p < i.preco) dica.push('levando ' + g.q + ': ' + brl(g.p) + ' cada'); }); }
    return '<div class="it"><img data-id="' + i.id + '" src="' + img(i.id) + '" alt=""><div><div class="n">' + esc(i.nome) + '</div><div class="l">' + (i.de > i.preco + 0.004 ? '<s>' + brl(i.de) + '</s> ' : '') + brl(i.preco) + ' un' + (avisos.length ? ' · ' + avisos.join(' · ') : '') + '</div>' +
      (dica.length ? '<div class="l" style="color:var(--pri-h);font-weight:700">Oferta: ' + esc(dica.join(' · ')) + '</div>' : '') +
      '<div class="qt"><button data-q="-1" data-k="' + k + '" title="Menos">' + SVG.minus + '</button><span>' + i.qtd + '</span><button data-q="1" data-k="' + k + '" title="Mais">' + SVG.plus + '</button></div></div>' +
      '<div class="v"><b>' + brl(i.preco * i.qtd) + '</b><span style="display:flex;gap:2px"><button data-envc="' + k + '" title="Enviar este produto ao cliente">' + SVG.send + '</button><button data-rm="' + k + '" title="Remover">' + SVG.trash + '</button></span></div></div>';
  }).join('') : '<div class="vaz" style="padding:14px">' + SVG.cart + 'Carrinho vazio</div>';
  var ent = '<div class="seg" id="segEnt" style="width:100%"><button data-e="loja" style="flex:1"' + (S.entrega === 'loja' ? ' class="on"' : '') + '>Retirar na loja</button><button data-e="delivery" style="flex:1"' + (S.entrega === 'delivery' ? ' class="on"' : '') + '>Delivery</button></div>';
  if (S.entrega === 'delivery') {
    ent += '<div style="margin-top:10px;display:grid;gap:8px"><select class="sl" id="selEnd"><option value="">' + (ends.length ? 'Escolha o endereço de entrega' : 'Cliente sem endereço salvo no ERP') + '</option>' +
      ends.map(function (e) { var v = String(e.id); return '<option value="' + v + '"' + (S.end === v ? ' selected' : '') + '>' + esc(cap([e.rua, e.numero].filter(Boolean).join(', ')) + (e.bairro ? ' · ' + cap(e.bairro) : '')) + '</option>'; }).join('') + '<option value="manual"' + (S.end === 'manual' ? ' selected' : '') + '>Digitar outro endereço</option></select>' +
      (S.end === 'manual' ? END.html() : '') +
      '<label class="lin" style="align-items:center"><span>Taxa de entrega<small style="display:block;color:var(--mut);font-weight:500">padrão ' + brl(TAXA_FLOW) + ', pode editar</small></span><input class="in" id="taxa" inputmode="decimal" style="width:110px;text-align:right" value="' + num(S.taxa, 2) + '"></label></div>';
  }
  $('#pedCorpo').innerHTML = cli +
    '<div class="card"><p class="rot">Itens (' + t.n + ')<span id="salvo" style="float:right;text-transform:none;letter-spacing:0;font-weight:700"></span></p>' + its + '</div>' +
    '<div class="card"><p class="rot">Entrega</p>' + ent + '</div>' +
    (S.status === 'pedido' ? htmlPedidoFeito() : '<div class="card"><p class="rot">Pagamento</p>' + htmlPagamento() + '</div>') +
    '<div class="card"><p class="rot">Observação</p><textarea class="in" id="obs" maxlength="500" placeholder="Ex.: troco para 50, deixar na portaria">' + esc(S.obs) + '</textarea></div>' +
    '<div class="card"><div class="lin"><span>Subtotal</span><b>' + brl(t.sub) + '</b></div><div class="lin"><span>Entrega</span><b>' + brl(t.tx) + '</b></div></div>';
  $('#pTotal').textContent = brl(t.tot); marcaSalvo();
  var bo = $('#btnOrc'); bo.disabled = !S.cart.length; bo.title = S.cart.length ? 'Enviar o orçamento ao cliente' : 'Adicione itens ao carrinho';
  var bd = $('#bdgItens'); bd.hidden = !t.n; bd.textContent = t.n;
  $('#vCli').onclick = function () { abre('cliente'); };
  var se = $('#selEnd'); if (se) se.onchange = function () { S.end = this.value; if (S.end === 'manual') S.focoBusca = true; salvaCarrinho(); desenhaPedido(); };
  END.liga();
  ligaPagamento();
  var bp = $('#btnPed'); bp.disabled = !S.cart.length || S.status === 'pedido'; bp.title = S.status === 'pedido' ? 'Pedido já criado' : (S.cart.length ? 'Conferir e criar o pedido' : 'Adicione itens ao carrinho');
  var tx = $('#taxa'); if (tx) tx.onchange = function () { var v = String(this.value).trim(); v = v.indexOf(',') >= 0 ? v.replace(/\./g, '').replace(',', '.') : v; v = v === '' ? NaN : Number(v); if (!isFinite(v)) { toast('Valor de taxa inválido. Use, por exemplo, 4,99'); this.value = num(S.taxa, 2); return; } v = Math.round(v * 100) / 100; if (v < 0 || v > TAXA_MAX) { toast('Taxa de entrega deve ficar entre R$ 0,00 e ' + brl(TAXA_MAX)); this.value = num(S.taxa, 2); return; } S.taxa = v; S.taxaEd = true; salvaCarrinho(); desenhaPedido(); };
  $('#obs').oninput = function () { S.obs = this.value; salvaCarrinho(); };
}
$('#pedCorpo').addEventListener('click', function (e) {
  var q = e.target.closest('[data-q]'), rm = e.target.closest('[data-rm]'), en = e.target.closest('[data-e]'), ec = e.target.closest('[data-envc]');
  if (ec) { var ci = S.cart[Number(ec.dataset.envc)]; if (ci) abreEnvioProduto(aplicaPromo({ id: ci.id, nome: ci.nome, lab: ci.lab || '', de: ci.de > 0 ? ci.de : ci.preco, por: ci.de > 0 ? ci.de : ci.preco, receita: ci.receita })); return; }
  if ((q || rm) && S.status === 'pedido') return toast('Este carrinho já virou pedido. Comece um carrinho novo.');
  if (q) { var it = S.cart[Number(q.dataset.k)]; it.qtd = Math.max(1, Math.min(99, it.qtd + Number(q.dataset.q))); }
  else if (rm) S.cart.splice(Number(rm.dataset.rm), 1);
  else if (en) { S.entrega = en.dataset.e; if (S.entrega === 'delivery' && !S.taxaEd) S.taxa = TAXA_FLOW; if (S.entrega === 'delivery' && !S.end && !((S.ctx && S.ctx.enderecos) || []).length) { S.end = 'manual'; S.focoBusca = true; } }
  else return;
  salvaCarrinho(); desenhaPedido();
});

/* ---------- cliente ---------- */
function contexto(extra) {
  $('#cliCorpo').innerHTML = '<div class="sk" style="height:120px"></div><div class="sk"></div>';
  api('contexto', extra || {}).then(function (j) {
    if (!j.ok) { $('#cliCorpo').innerHTML = '<div class="vaz">' + esc(msgErro(j)) + '</div>'; return; }
    if (extra && extra.cpf) S.cpfBuscado = extra.cpf;
    S.ctx = j; if (!S.cpf) S.cpf = cpfInicial(); desenhaCliente(); desenhaCompras(); desenhaPedido(); titulo();
  });
}
function titulo() {
  var c = S.ctx && S.ctx.cliente;
  $('#tTit').textContent = c ? cap(c.nome) : (P.contactName || 'Painel de pedidos');
  $('#tSub').textContent = [P.contactNumber ? fone(String(P.contactNumber).replace(/^55/, '')) : '', P.ticketId ? 'Ticket ' + P.ticketId : '', CLIENTE_NOME].filter(Boolean).join(' · ');
}
function buscaCli() {
  return '<div class="card"><p class="rot">Procurar no ERP</p><form id="fCli" style="display:flex;gap:8px"><input class="in" id="qCli" placeholder="CPF ou código do cliente" inputmode="numeric"><button class="bt pri">Buscar</button></form></div>';
}
function desenhaCliente() {
  var j = S.ctx, c = j.cliente, h = '';
  if (c) {
    var e = c.endereco || {};
    h += '<div class="card"><div class="pcli"><div class="av" style="width:48px;height:48px;font-size:17px">' + esc(ini(c.nome)) + '</div><div><b style="font-size:16px">' + esc(cap(c.nome)) + '</b><span>Cód ERP ' + c.id + '</span></div></div><div class="dados">' +
      d('CPF', c.cpf ? cpfF(c.cpf) : 'Não informado') + d('Telefones', (c.telefones || []).map(fone).join(', ') || '-') + d('E-mail', c.email || '-') + d('Nascimento', dt(c.nascimento)) +
      d('Endereço do cadastro', cap([e.rua, e.numero, e.compl].filter(Boolean).join(', ')) + (e.bairro ? ' · ' + cap(e.bairro) : '') + (e.cidade ? ' · ' + cap(e.cidade) + '/' + (e.uf || '') : '')) + '</div></div>';
    var ind = j.indicadores || {};
    h += '<div class="card"><p class="rot">Últimos 12 meses</p><div class="ind"><div><b>' + num(ind.compras_12m) + '</b><small>compras</small></div><div><b>' + brl(ind.ticket_medio) + '</b><small>ticket médio</small></div><div><b>' + dt(ind.ultima_compra) + '</b><small>última compra</small></div></div></div>';
    var ends = j.enderecos || [];
    h += '<div class="card"><p class="rot">Endereços de entrega (' + ends.length + ')</p><div class="lst">' + (ends.length ? ends.map(function (x) {
      return '<div><div><div class="n">' + esc(cap([x.rua, x.numero, x.compl].filter(Boolean).join(', '))) + '</div><div class="l">' + esc(cap(x.bairro || '')) + (x.referencia ? ' · ' + esc(x.referencia) : '') + (x.cep ? ' · CEP ' + esc(x.cep) : '') + '</div></div><span class="tg">' + (x.taxa_bairro != null ? 'taxa ' + brl(Number(x.taxa_bairro)) : '') + '</span></div>';
    }).join('') : '<div class="l">Nenhum endereço de entrega salvo.</div>') + '</div></div>';
  } else if ((j.candidatos || []).length) {
    h += '<div class="card"><p class="rot">Mais de um cliente com este telefone</p><div class="lst">' + j.candidatos.map(function (x) {
      return '<div><div><div class="n">' + esc(cap(x.nome)) + '</div><div class="l">Cód ' + x.id + (x.cpf ? ' · CPF ' + esc(cpfF(x.cpf)) : '') + '</div></div><button class="bt sec pq" data-cid="' + x.id + '">Usar este</button></div>';
    }).join('') + '</div></div>' + buscaCli();
  } else {
    h += '<div class="card"><div class="vaz" style="padding:12px">' + SVG.user + (j.telefone_compartilhado ? 'Este telefone está em muitos cadastros do ERP (telefone da loja ou genérico). Procure o cliente pelo CPF ou pelo código.' : 'Cliente não encontrado no ERP pelo telefone' + (CTX.contactCPFCNPJ ? ' nem pelo CPF' : '') + '. Procure pelo CPF ou pelo código. O pedido no ERP só entra com CPF ou CNPJ.') + '</div></div>' + buscaCli();
  }
  $('#cliCorpo').innerHTML = h;
  $$('[data-cid]').forEach(function (b) { b.onclick = function () { contexto({ cliente_id: Number(b.dataset.cid) }); }; });
  var f = $('#fCli'); if (f) f.onsubmit = function (e) { e.preventDefault(); var v = $('#qCli').value.replace(/\D/g, ''); if (!v) return; if (v.length === 11 || v.length === 14) contexto({ cpf: v }); else contexto({ cliente_id: Number(v) }); };
  function d(r, v) { return '<div><small>' + esc(r) + '</small><span>' + esc(v || '-') + '</span></div>'; }
}
function desenhaCompras() {
  var j = S.ctx;
  if (!j.cliente) { $('#comCorpo').innerHTML = '<div class="vaz">' + SVG.box + 'Sem cliente identificado no ERP.</div>'; return; }
  var m = j.mais_comprados || [], hs = j.historico || [];
  $('#comCorpo').innerHTML = '<div class="card"><p class="rot">Mais comprados nos últimos 12 meses</p><div class="lst">' + (m.length ? m.map(function (x) {
    return '<div><div><div class="n">' + esc(x.nome) + '</div><div class="l">' + num(x.qtd) + ' un · última em ' + dt(x.ultima) + '</div></div><button class="ib" style="border:1px solid var(--borda)" data-dm="' + x.id + '" title="Ver preço e adicionar">' + SVG.info + '</button></div>';
  }).join('') : '<div class="l">Nenhuma compra nos últimos 12 meses.</div>') + '</div></div>' +
    '<div class="card"><p class="rot">Últimas compras</p><table class="tb"><tr><th>Data</th><th>Loja</th><th>Venda</th><th style="text-align:right">Valor</th></tr>' + (hs.length ? hs.map(function (h) {
      return '<tr><td>' + dt(h.data) + '</td><td>' + esc(LOJAS[h.loja] || h.loja) + '</td><td>' + h.venda + '</td><td style="text-align:right"><b>' + brl(h.total) + '</b></td></tr>';
    }).join('') : '<tr><td colspan="4" style="color:var(--sub)">Sem compras registradas.</td></tr>') + '</table></div>';
  $$('[data-dm]').forEach(function (b) { b.onclick = function () { detalhe(Number(b.dataset.dm)); }; });
}

/* ---------- envio ao cliente (o script do Prisme envia como o atendente logado) ---------- */
var pend = {}, nPed = 0;
function enviaHost(m) {
  return new Promise(function (ok) {
    var id = ++nPed; pend[id] = ok;
    manda(Object.assign({ tipo: 'enviar', pedido: id, ticketId: CTX.ticketId }, m));
    setTimeout(function () { if (pend[id]) { delete pend[id]; ok({ ok: false, erro: 'sem_resposta' }); } }, 30000);
  });
}
function podeEnviar() {
  if (!document.body.classList.contains('hospedado') || !CTX.ticketId) { toast('Abra o painel pelo ticket do Prisme para enviar'); return false; }
  if (S.hostVer < 3) { toast('Atualize o script do painel no Prisme (versão 3) para enviar'); return false; }
  return true;
}
function msgEnvio(e) {
  return { ticket_nao_aberto: 'Aceite o ticket no Prisme antes de enviar', sessao: 'A sessão do Prisme expirou: recarregue a página', ticket: 'Este painel é de outro ticket: abra de novo', sem_resposta: 'O Prisme não respondeu. Confira se o script do painel está atualizado' }[e] || ('Não enviou: ' + e);
}
function textoProduto(p) {
  var l = ['🛍️ *' + p.nome + '*'], pr = p.promo, fims = [];
  if (p.lab) l.push('🏷️ ' + cap(p.lab));
  l.push('');
  if (p.de > p.por + 0.004) { l.push('🔥 De ~' + brl(p.de) + '~ por *' + brl(p.por) + '*'); if (pr && pr.fim) fims.push(pr.fim); }
  else l.push('💰 *' + brl(p.por) + '*');
  if (pr) {
    Object.keys(pr.forma).forEach(function (f) { l.push(EMO_FORMA[f] + ' No ' + NOME_FORMA[f] + ', sai por *' + brl(pr.forma[f].p) + '*'); fims.push(pr.forma[f].fim); });
    pr.prog.forEach(function (g) { l.push('🔥 Levando ' + g.q + ', sai por *' + brl(g.p) + '* cada' + (todasFormas(g.pags) ? '' : ' no ' + g.pags.map(function (x) { return NOME_FORMA[x] || x.toLowerCase(); }).join(' ou ')) + '.'); fims.push(g.fim); });
  }
  var fim = fims.filter(Boolean).sort()[0]; if (fim) l.push('⏳ _Oferta válida até ' + fimOferta(fim) + '._');
  if (p.receita) l.push('', '📋 Precisa da receita, que fica retida na farmácia.');
  return l.join('\n');
}
function modalEnvio(tit, sub, texto, extra) {
  abreModal('<h2 style="margin:0 0 4px;color:var(--tit);font-size:17px">' + esc(tit) + '</h2><div style="color:var(--sub);font-size:13px;margin-bottom:12px">' + esc(sub) + '</div>' +
    '<textarea class="in" id="envTxt" rows="8" style="font-size:13.5px">' + esc(texto) + '</textarea>' + (extra || '') +
    '<div style="display:flex;gap:8px;justify-content:flex-end;margin-top:14px"><button class="bt sec" id="envCancela">Cancelar</button><button class="bt pri" id="envOk">' + SVG.send + ' Enviar ao cliente</button></div>');
  $('#envCancela').onclick = fechaModal;
}
function disparo(montar, evento) {
  var b = $('#envOk');
  b.onclick = function () {
    var txt = $('#envTxt').value.trim(); if (!txt) return toast('Escreva a mensagem');
    b.disabled = true; b.textContent = 'Enviando...';
    Promise.resolve(montar(txt)).then(enviaHost).then(function (r) {
      if (r.ok) { fechaModal(); toast('Enviado ao cliente'); api('evento', evento(true)); }
      else { toast(msgEnvio(r.erro)); b.disabled = false; b.innerHTML = SVG.send + ' Enviar ao cliente'; api('evento', Object.assign(evento(false), { tipo: 'erro_envio', detalhe: String(r.erro).slice(0, 200) })); }
    });
  };
}
function abreEnvioProduto(p) {
  if (!p || !podeEnviar()) return;
  var foto = null;
  modalEnvio('Enviar produto ao cliente', 'Confira o texto. Ele sai no WhatsApp como mensagem sua.', textoProduto(p),
    '<label class="chk" id="envFotoL" hidden style="margin-top:10px"><input type="checkbox" id="envFoto" checked> Enviar com a foto do produto</label><img id="envImg" hidden alt="" style="max-width:140px;border-radius:12px;margin-top:6px;border:1px solid var(--borda)">');
  api('fotos', { grandes: [p.id] }).then(function (j) {
    if (j.ok && j.grandes && j.grandes[p.id] && $('#envImg')) { foto = j.grandes[p.id]; $('#envFotoL').hidden = false; $('#envImg').src = 'data:image/jpeg;base64,' + foto; $('#envImg').hidden = false; }
  });
  disparo(function (txt) { var com = foto && $('#envFoto').checked; return com ? { legenda: '🛍️ ' + p.nome, imagem: { b64: foto, nome: 'produto-' + p.id + '.jpg', mime: 'image/jpeg' }, texto: txt } : { texto: txt }; },
    function (ok) { return { tipo: 'envio_produto', ref: String(p.id), valor: p.por, detalhe: ok ? 'enviado' : '' }; });
}
/* orçamento: os mesmos dados alimentam o texto e a imagem */
var NOME_PAG_CLI = { '9': 'Pix', '2': 'cartão de crédito', '3': 'cartão de débito', '1': 'dinheiro' };
function valorDigitado(v) { v = String(v || '').trim(); if (!v) return 0; v = v.indexOf(',') >= 0 ? v.replace(/\./g, '').replace(',', '.') : v; v = Number(v.replace(/[^\d.]/g, '')); return isFinite(v) ? r2(v) : 0; }
function dadosOrcamento() {
  var t = totais(), eco = 0, en = enderecoPedido();
  var itens = S.cart.map(function (i) {
    var cheio = i.de > i.preco + 0.004; if (cheio) eco += (i.de - i.preco) * i.qtd;
    var pr = promoDe(i.id, i.de > 0 ? i.de : i.preco), prox = pr ? pr.prog.filter(function (g) { return i.qtd < g.q && g.p < i.preco - 0.004; })[0] : null;
    return { nome: i.nome, qtd: i.qtd, un: i.preco, de: cheio ? i.de : 0, tot: r2(i.preco * i.qtd), prox: prox };
  });
  var endTxt = S.entrega === 'delivery' ? cap([[en.rua, en.numero].filter(Boolean).join(', '), en.bairro].filter(Boolean).join(', ')) : '';
  var troco = S.pag.id === '1' ? valorDigitado(S.pag.troco) : 0;
  return { t: t, eco: r2(eco), itens: itens, endTxt: endTxt, pag: NOME_PAG_CLI[S.pag.id] || '', troco: troco > t.tot ? troco : 0, data: new Date().toLocaleDateString('pt-BR') };
}
function textoOrcamento() {
  var d = dadosOrcamento(), compacto = d.itens.length > 6, l = ['🧾 *Orçamento ' + CLIENTE_NOME + '*', '📅 _' + d.data + '_', ''];
  d.itens.forEach(function (i, k) {
    if (compacto) { l.push('🔸 ' + i.qtd + 'x ' + i.nome + ': *' + brl(i.tot) + '*' + (i.de ? ' 🔥' : '')); return; }
    var un = (i.de ? '~' + brl(i.de) + '~ ' : '') + brl(i.un);
    l.push((NUM_EMO[k] || (k + 1) + '.') + ' *' + i.nome + '*');
    l.push((i.qtd > 1 ? '      ' + i.qtd + ' x ' + un + ' = *' + brl(i.tot) + '*' : '      ' + (i.de ? '~' + brl(i.de) + '~ ' : '') + '*' + brl(i.un) + '*') + (i.de ? ' 🔥' : ''));
    if (i.prox) l.push('      💡 _Levando ' + i.prox.q + ', sai ' + brl(i.prox.p) + ' cada._');
  });
  l.push('');
  if (S.entrega === 'delivery') l.push('🛒 Subtotal: ' + brl(d.t.sub), '🛵 Entrega: ' + brl(d.t.tx));
  l.push('💰 *Total: ' + brl(d.t.tot) + '*');
  if (d.eco > 0.009) l.push('🎉 Você economiza *' + brl(d.eco) + '* com as ofertas!');
  l.push('');
  l.push(S.entrega === 'delivery' ? '📍 Entrega em: ' + (d.endTxt || 'endereço a confirmar') + '.' : '🏪 Retirada na loja.');
  if (d.pag) l.push(EMO_PAG[S.pag.id] + ' Pagamento: ' + d.pag + (d.troco ? ', troco para ' + brl(d.troco) : '') + '.');
  l.push('', '⏰ _Valores de hoje, sujeitos ao estoque._', '✅ Posso confirmar o seu pedido?');
  return l.join('\n');
}
function imagemOrcamento() {
  var d = dadosOrcamento(), W = 720, LH = 58, n = d.itens.length;
  var extras = (S.entrega === 'delivery' ? 2 : 0) + (d.eco > 0.009 ? 1 : 0) + 1 + (d.pag ? 1 : 0);
  var H = 170 + n * LH + 40 + extras * 32 + 70, c = document.createElement('canvas');
  c.width = W * 2; c.height = H * 2; var g = c.getContext('2d'); g.scale(2, 2);
  var F = function (w, px) { return w + ' ' + px + 'px Nunito, "Segoe UI", Arial, sans-serif'; };
  var corta = function (tx, max) { if (g.measureText(tx).width <= max) return tx; while (tx.length > 3 && g.measureText(tx + '...').width > max) tx = tx.slice(0, -1); return tx + '...'; };
  var caixa = function (x, y, w, h, r, cor) { g.fillStyle = cor; g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); g.fill(); };
  var risca = function (tx, x, y, alinha) { var w = g.measureText(tx).width, x0 = alinha === 'right' ? x - w : x; g.fillText(tx, x, y); g.fillRect(x0, y, w, 1.4); return w; };
  g.fillStyle = '#fafafa'; g.fillRect(0, 0, W, H); caixa(20, 20, W - 40, H - 40, 18, '#ffffff'); caixa(20, 20, W - 40, 110, 18, '#00ba70'); g.fillStyle = '#00ba70'; g.fillRect(20, 110, W - 40, 20);
  g.fillStyle = '#ffffff'; g.font = F(800, 26); g.fillText(CLIENTE_NOME, 48, 68);
  g.font = F(600, 16); g.fillText('Orçamento de ' + d.data, 48, 98);
  var y = 166; g.textBaseline = 'middle';
  d.itens.forEach(function (i) {
    g.textAlign = 'left'; g.fillStyle = '#1e293b'; g.font = F(700, 16); g.fillText(corta(i.nome, W - 250), 48, y - 9);
    g.font = F(600, 13.5); var x = 48;
    g.fillStyle = '#64748b'; var pre = i.qtd + ' x '; g.fillText(pre, x, y + 13); x += g.measureText(pre).width;
    if (i.de) { g.fillStyle = '#94a3b8'; x += risca(brl(i.de), x, y + 13) + 6; }
    g.fillStyle = i.de ? '#00824e' : '#64748b'; g.font = F(i.de ? 800 : 600, 13.5); g.fillText(brl(i.un) + (i.de ? '  oferta' : ''), x, y + 13);
    g.textAlign = 'right'; g.fillStyle = '#1e293b'; g.font = F(800, 17); g.fillText(brl(i.tot), W - 48, y);
    g.textAlign = 'left'; g.fillStyle = '#eef2f6'; g.fillRect(48, y + LH / 2, W - 96, 1); y += LH;
  });
  y += 14;
  var lin = function (a, b, cor, fonte) { g.fillStyle = cor; g.font = fonte; g.textAlign = 'left'; g.fillText(a, 48, y); if (b) { g.textAlign = 'right'; g.fillText(b, W - 48, y); } g.textAlign = 'left'; y += 32; };
  if (S.entrega === 'delivery') { lin('Subtotal', brl(d.t.sub), '#64748b', F(600, 16)); lin('Entrega', brl(d.t.tx), '#64748b', F(600, 16)); }
  y += 4; lin('Total', brl(d.t.tot), '#00824e', F(800, 24));
  if (d.eco > 0.009) lin('Você economiza ' + brl(d.eco) + ' com as ofertas', '', '#00824e', F(700, 15));
  lin(corta(S.entrega === 'delivery' ? 'Entrega em: ' + (d.endTxt || 'endereço a confirmar') : 'Retirada na loja', W - 96), '', '#475569', F(600, 15));
  if (d.pag) lin('Pagamento: ' + d.pag + (d.troco ? ', troco para ' + brl(d.troco) : ''), '', '#475569', F(600, 15));
  g.fillStyle = '#94a3b8'; g.font = F(600, 13); g.fillText('Valores de hoje, sujeitos ao estoque.', 48, H - 50);
  return c.toDataURL('image/png').split(',')[1];
}
function abreOrcamento() {
  if (!S.cart.length || !podeEnviar()) return;
  modalEnvio('Enviar orçamento ao cliente', 'Confira o texto. Ele sai no WhatsApp como mensagem sua.', textoOrcamento(),
    '<label class="chk" style="margin-top:10px"><input type="checkbox" id="envImgOrc" checked> Enviar também como imagem</label>');
  disparo(function (txt) {
    if (!$('#envImgOrc').checked) return { texto: txt };
    return (document.fonts ? document.fonts.ready : Promise.resolve()).then(function () {
      var img = { b64: imagemOrcamento(), nome: 'orcamento.png', mime: 'image/png' };
      /* legenda de mídia perde as quebras de linha no WhatsApp: a imagem vai com legenda de uma linha e o texto formatado segue em mensagem própria */
      return { legenda: '🧾 Orçamento ' + CLIENTE_NOME, imagem: img, texto: txt };
    });
  }, function () { return { tipo: 'envio_orcamento', ref: String(S.cart.length), valor: totais().tot }; });
}
$('#btnOrc').addEventListener('click', abreOrcamento);

/* ---------- pagamento e pedido (fase 4) ---------- */
var API_PED = 'https://prismen8n.prismeapp.com.br/webhook/smartfarma-painel-pedido';
var PAGS = [{ id: '9', nome: 'Pix' }, { id: '2', nome: 'Crédito' }, { id: '3', nome: 'Débito' }, { id: '1', nome: 'Dinheiro' }]; /* Smart Farma: sem link de pagamento; cartão na maquininha, crédito (Trier 2) ou débito (Trier 3) */
function apiPed(acao, extra) { return api(acao, Object.assign({ __url: API_PED }, extra || {})); }
function precisaConferir() { return S.pag.id === '9' || S.pag.id === '17'; }
function cpfValido(v) { v = String(v || ''); return v.length === 11 || v.length === 14; }
function clienteDoCpf() { var c = S.ctx && S.ctx.cliente; return c && S.cpf && String(c.cpf || '').replace(/\D/g, '') === S.cpf ? c : null; }
function clientePedido() {
  var c = S.ctx && S.ctx.cliente;
  if (S.nota !== 'cliente') return { id: c ? c.id : 0, nome: c ? c.nome : (P.contactName || '') };
  var ce = clienteDoCpf(); if (ce) return { id: ce.id, nome: ce.nome };
  return { id: 0, nome: S.nomeNovo || '' };
}
function cpfInicial() { var c = S.ctx && S.ctx.cliente; return String((c && c.cpf) || CTX.contactCPFCNPJ || '').replace(/\D/g, ''); }
function htmlPagamento() {
  var t = totais(), h = '<div class="seg" id="segPag" style="width:100%;flex-wrap:wrap">' + PAGS.map(function (p) { return '<button data-pg="' + p.id + '" style="flex:1"' + (S.pag.id === p.id ? ' class="on"' : '') + '>' + p.nome + '</button>'; }).join('') + '</div>';
  if (S.pag.id === '9') h += '<div style="margin-top:10px;display:grid;gap:8px"><button class="bt sec pq" id="btnPix"' + (t.tot > 0 ? '' : ' disabled') + '>' + SVG.send + ' Enviar Pix de ' + brl(t.tot) + '</button></div>';
  if (S.pag.id === '17') h += '<div style="margin-top:10px;display:grid;gap:8px"><button class="bt sec pq" id="btnLink"' + (t.tot >= 1 ? '' : ' disabled') + '>' + SVG.send + ' Gerar e enviar link de ' + brl(t.tot) + '</button></div>';
  if (S.pag.id === '1') h += '<label class="lin" style="align-items:center;margin-top:10px">Troco para <input class="in" id="troco" inputmode="decimal" style="width:110px;text-align:right" placeholder="não precisa" value="' + esc(S.pag.troco || '') + '"></label>';
  if (S.pag.id === '2' || S.pag.id === '3') h += '<div class="aviso" style="margin-top:10px">Cartão na entrega ou na retirada.</div>';
  if (precisaConferir()) h += '<label class="chk" style="margin-top:10px"><input type="checkbox" id="pagOk"' + (S.pag.conferido ? ' checked' : '') + '> Pagamento conferido</label>';
  h += '<p class="rot" style="margin-top:14px">Nota fiscal</p><div class="seg" id="segNota" style="width:100%"><button data-nt="cliente" style="flex:1"' + (S.nota === 'cliente' ? ' class="on"' : '') + '>No CPF</button><button data-nt="consumidor" style="flex:1"' + (S.nota === 'consumidor' ? ' class="on"' : '') + '>Consumidor final</button></div>';
  if (S.nota === 'cliente') {
    h += '<input class="in" id="cpfNota" inputmode="numeric" placeholder="CPF ou CNPJ do cliente" style="margin-top:8px" value="' + esc(cpfF(S.cpf)) + '">';
    var ce = clienteDoCpf();
    if (ce) h += '<div class="aviso" style="margin-top:8px">Cadastro no Trier: <b>' + esc(cap(ce.nome)) + '</b> (cód. ' + esc(ce.id) + '). O pedido usa este cadastro.</div>';
    else if (cpfValido(S.cpf) && S.cpfBuscado === S.cpf) h += '<div class="aviso" style="margin-top:8px">CPF sem cadastro no Trier. O pedido cria o cadastro com o nome abaixo.</div><input class="in" id="nomeNovo" placeholder="Nome completo do cliente" style="margin-top:8px" value="' + esc(S.nomeNovo || '') + '">';
    else if (cpfValido(S.cpf)) h += '<div class="aviso" style="margin-top:8px">Buscando o CPF no Trier...</div>';
  }
  return h;
}
function htmlPedidoFeito() {
  return '<div class="card" style="border-color:var(--pri)"><p class="rot" style="color:var(--pri-h)">Pedido criado</p><div style="font-weight:800;color:var(--tit);font-size:16px">' + esc(S.pedidoRef) + '</div><div style="color:var(--sub);font-size:12.5px;margin:4px 0 10px">Já está no ERP. Para um novo pedido neste ticket, comece um carrinho novo.</div><button class="bt sec pq" id="btnNovo">Novo carrinho</button></div>';
}
function ligaPagamento() {
  $$('[data-pg]').forEach(function (b) { b.onclick = function () { S.pag = { id: b.dataset.pg, troco: '', conferido: false }; salvaCarrinho(); desenhaPedido(); }; });
  $$('[data-nt]').forEach(function (b) { b.onclick = function () { S.nota = b.dataset.nt; desenhaPedido(); }; });
  var c = $('#cpfNota'); if (c) c.onchange = function () { S.cpf = this.value.replace(/\D/g, ''); if (cpfValido(S.cpf) && !clienteDoCpf() && S.cpfBuscado !== S.cpf) { contexto({ cpf: S.cpf }); } desenhaPedido(); };
  var nn = $('#nomeNovo'); if (nn) nn.onchange = function () { S.nomeNovo = this.value.replace(/\s+/g, ' ').trim(); };
  var tr = $('#troco'); if (tr) tr.onchange = function () { S.pag.troco = this.value.trim(); };
  var ok = $('#pagOk'); if (ok) ok.onchange = function () { S.pag.conferido = this.checked; desenhaPedido(); };
  var px = $('#btnPix'); if (px) px.onclick = enviaPix;
  var lk = $('#btnLink'); if (lk) lk.onclick = enviaLink;
  var nv = $('#btnNovo'); if (nv) nv.onclick = function () { S.cart = []; S.status = 'aberto'; S.pedidoRef = ''; S.pag = { id: '', troco: '', conferido: false }; S.obs = ''; salvaCarrinho(); desenhaPedido(); };
}
function enviaPix() {
  if (!podeEnviar()) return;
  var t = totais(), b = $('#btnPix'); b.disabled = true; b.textContent = 'Gerando...';
  apiPed('pix', { total: t.tot, ref: 'SF-A' + CTX.ticketId }).then(function (j) {
    b.disabled = false; b.innerHTML = SVG.send + ' Enviar Pix de ' + brl(t.tot);
    if (!j.ok) return toast('Não gerou o Pix: ' + (j.erro || 'erro'));
    var txt = '📲 *Pagamento com Pix*\n\nCopie o código da próxima mensagem e cole no app do seu banco, na opção Pix copia e cola.\n💰 Valor: *' + brl(j.total) + '*\n🔑 Se preferir, use a chave CNPJ ' + j.chave + ' (' + j.titular + ').\n\n🧾 Depois de pagar, mande o comprovante aqui.';
    modalEnvio('Enviar Pix ao cliente', 'Vão duas mensagens: este texto e o código copia e cola sozinho, para facilitar copiar.', txt,
      '<div class="aviso" style="margin-top:10px;word-break:break-all;font-family:monospace;font-size:12px">' + esc(j.codigo) + '</div>');
    var bt = $('#envOk');
    bt.onclick = function () {
      var tx = $('#envTxt').value.trim(); if (!tx) return; bt.disabled = true; bt.textContent = 'Enviando...';
      enviaHost({ texto: tx }).then(function (r) { return r.ok ? enviaHost({ texto: j.codigo }) : r; }).then(function (r) {
        if (r.ok) { fechaModal(); toast('Pix enviado. Marque "Pagamento conferido" quando o comprovante chegar.'); api('evento', { tipo: 'envio_produto', ref: 'pix', valor: j.total, detalhe: 'pix' }); }
        else { toast(msgEnvio(r.erro)); bt.disabled = false; bt.innerHTML = SVG.send + ' Enviar ao cliente'; }
      });
    };
  });
}
function enviaLink() {
  if (!podeEnviar()) return;
  var t = totais(), b = $('#btnLink'), c = S.ctx && S.ctx.cliente; b.disabled = true; b.textContent = 'Gerando link...';
  apiPed('cielo', { total: t.tot, nome: (c && c.nome) || P.contactName || 'Cliente', email: (c && c.email) || '' }).then(function (j) {
    b.disabled = false; b.innerHTML = SVG.send + ' Gerar e enviar link de ' + brl(t.tot);
    if (!j.ok) return toast('A Cielo não gerou o link. Tente de novo.');
    modalEnvio('Enviar link de pagamento', 'Link gerado na Cielo para ' + brl(t.tot) + '.', 'Segue o link para pagar com cartão: ' + j.url + '\nValor: *' + brl(t.tot) + '*\nDepois de pagar, me avise por aqui.');
    disparo(function (tx) { return { texto: tx }; }, function () { return { tipo: 'envio_produto', ref: 'link', valor: t.tot, detalhe: 'link cielo' }; });
  });
}
var ERROS_PED = { sem_vinculo: 'Seu usuário não está vinculado a um vendedor do ERP. Peça ao administrador para fazer o vínculo.', pagamento: 'Escolha a forma de pagamento.', pagamento_nao_conferido: 'Marque "Pagamento conferido" antes de criar o pedido.', cpf: 'Informe o CPF ou CNPJ do cliente (só números).', cpf_trier: 'A Trier só aceita pedido com o CPF ou CNPJ do cliente. Marque "No CPF" e informe o documento. Consumidor final sem CPF ainda não é aceito.', endereco: 'Escolha ou digite o endereço de entrega.', carrinho_vazio: 'O carrinho está vazio.', lojas_misturadas: 'O carrinho tem itens de lojas diferentes: deixe só uma loja.', ja_criado: 'Este carrinho já virou pedido.', frete: 'Taxa de entrega fora do limite (até R$ 50,00).', real_bloqueado: 'A criação de pedido real ainda está em teste. Use "Simular".', ticket: 'Abra o painel pelo ticket.', usuario: 'Abra o painel pelo ticket.' };
/* endereço digitado: busca por CEP ou rua e Enter para o próximo campo ficam em painel-endereco.js */
var END = window.PainelEndereco ? window.PainelEndereco({ $: $, $$: $$, S: S, esc: esc, salva: function () { salvaCarrinho(); } }) : { html: function () { return ''; }, liga: function () {} };
function enderecoPedido() {
  if (S.entrega !== 'delivery') return {};
  if (S.end === 'manual') return S.endManual || {};
  var e = ((S.ctx && S.ctx.enderecos) || []).filter(function (x) { return String(x.id) === S.end; })[0];
  return e ? { cep: e.cep, rua: e.rua, numero: e.numero, bairro: e.bairro, comp: e.compl, ref: e.referencia } : {};
}
function abrePedido() {
  if (!S.cart.length) return;
  var t = totais(), c = S.ctx && S.ctx.cliente, en = enderecoPedido(), pg = PAGS.filter(function (p) { return p.id === S.pag.id; })[0];
  var linhas = S.cart.map(function (i) { return '<div class="lin"><span>' + i.qtd + 'x ' + esc(i.nome) + '</span><b>' + brl(i.preco * i.qtd) + '</b></div>'; }).join('');
  abreModal('<h2 style="margin:0 0 10px;color:var(--tit);font-size:17px">Conferir pedido</h2>' + linhas +
    (t.tx ? '<div class="lin"><span>Taxa de entrega</span><b>' + brl(t.tx) + '</b></div>' : '') +
    '<div class="tot"><span>Total</span><span>' + brl(t.tot) + '</span></div>' +
    '<div class="grade" style="margin-top:12px"><div><small>Cliente</small><b style="font-size:13px">' + esc(cap(clientePedido().nome) || 'Sem cadastro') + (S.nota === 'cliente' ? (clienteDoCpf() ? '' : ' <span style="font-weight:400;color:var(--sub)">(cadastro novo)</span>') : '') + '</b></div><div><small>Entrega</small><b style="font-size:13px">' + (S.entrega === 'delivery' ? esc(cap([en.rua, en.numero].filter(Boolean).join(', ') || 'sem endereço')) : 'Retirada na loja ' + LOJAS[S.loja]) + '</b></div><div><small>Pagamento</small><b style="font-size:13px">' + (pg ? pg.nome + (precisaConferir() ? (S.pag.conferido ? ', conferido' : ', não conferido') : '') : 'não escolhido') + '</b></div><div><small>Nota</small><b style="font-size:13px">' + (S.nota === 'cliente' ? 'CPF ' + esc(cpfF(S.cpf) || 'não informado') : 'Consumidor final') + '</b></div></div>' +
    '<div id="pedRes" style="margin-top:12px"></div><div style="display:flex;gap:8px;justify-content:flex-end;margin-top:14px;flex-wrap:wrap"><button class="bt sec" id="pedCancela">Voltar</button><button class="bt sec" id="pedSim">Simular (não grava)</button><button class="bt pri" id="pedReal">Criar pedido no ERP</button></div>');
  $('#pedCancela').onclick = fechaModal;
  var vai = function (modo) {
    var avisa = function (m) { $('#pedRes').innerHTML = '<div class="aviso" style="border-color:var(--red);color:var(--red)">' + esc(m) + '</div>'; };
    if (modo === 'real' && S.nota !== 'cliente') return avisa(ERROS_PED.cpf_trier);
    if (modo === 'real' && !clienteDoCpf()) {
      if (!cpfValido(S.cpf)) return avisa(ERROS_PED.cpf);
      if (S.cpfBuscado !== S.cpf) { contexto({ cpf: S.cpf }); return avisa('Conferindo o CPF no Trier. Tente de novo em alguns segundos.'); }
      if ((S.nomeNovo || '').split(' ').filter(Boolean).length < 2) return avisa('CPF sem cadastro no Trier: informe o nome completo do cliente (nome e sobrenome) para criar o cadastro.');
    }
    var cp = clientePedido();
    var bS = $('#pedSim'), bR = $('#pedReal'); bS.disabled = bR.disabled = true; $('#pedRes').innerHTML = '<div class="sk" style="height:50px"></div>';
    apiPed('pedido', { modo: modo, nota: S.nota, pagamento: { id: S.pag.id, troco: S.pag.troco, conferido: !!S.pag.conferido }, cliente: { id: cp.id, nome: cp.nome, cpf: S.cpf }, endereco: enderecoPedido() }).then(function (j) {
      bS.disabled = bR.disabled = false;
      if (!j.ok) { $('#pedRes').innerHTML = '<div class="aviso" style="border-color:var(--red);color:var(--red)">' + esc(ERROS_PED[j.erro] || ('Não deu certo: ' + j.erro)) + (j.bruto ? '<div style="margin-top:6px;font-size:11px;color:var(--muted,#667);word-break:break-all">Resposta da Trier: ' + esc(j.bruto) + '</div>' : '') + '</div>'; return; }
      var cf = j.conferencia || {};
      var det = 'Ref ' + esc(j.ref) + ' · total ' + brl(Number(cf.conf_total || j.total)) + ' · ' + (cf.conf_itens || 0) + ((cf.conf_itens || 0) === 1 ? ' item' : ' itens') + ' · vendedor ' + esc(cf.conf_vendedor) + ' · ' + esc(cf.conf_transporte || '') + ' · ' + esc(cf.conf_pag || '');
      if (j.modo === 'real') { S.status = 'pedido'; S.pedidoRef = j.ref; fechaModal(); toast('Pedido ' + j.ref + ' criado no ERP'); desenhaPedido(); }
      else $('#pedRes').innerHTML = '<div class="aviso" style="border-color:var(--pri);color:var(--pri-h)">Simulação ok: itens, preço, estoque e vendedor conferidos no Trier. Nada foi enviado.<br>' + det + '</div>';
    });
  };
  $('#pedSim').onclick = function () { vai('dryrun'); };
  $('#pedReal').onclick = function () { vai('real'); };
}
$('#btnPed').addEventListener('click', abrePedido);

/* ---------- janela: lateral, solta e tela cheia (o script do Prisme move o iframe) ---------- */
var HOST = window.parent !== window ? window.parent : null, modo = 'lateral';
var KMG = 'smartfarma-modo-grande';
function modoGrande() { return lsGet(KMG, 'janela') === 'cheia' ? 'cheia' : 'janela'; }
function vaiGrande() { if (document.body.classList.contains('lat')) manda({ tipo: 'modo', modo: modoGrande() }); }
if (HOST && window.innerWidth < 900) document.body.classList.add('lat');
function manda(m) { if (HOST) try { HOST.postMessage(Object.assign({ prismePainel: 1 }, m), '*'); } catch (e) {} }
window.addEventListener('message', function (e) {
  if (!HOST || e.source !== HOST) return; var d = e.data; if (!d || d.prismePainel !== 1) return;
  if (d.tipo === 'estado') { document.body.classList.add('hospedado'); modo = d.modo || 'lateral'; S.hostVer = Math.max(S.hostVer, Number(d.versao) || 2); if (d.tema) aplicaTema(d.tema, true); marcaModo(); }
  if (d.tipo === 'tema') aplicaTema(d.tema, true);
  if (d.tipo === 'enviado' && pend[d.pedido]) { var ok = pend[d.pedido]; delete pend[d.pedido]; ok(d); }
});
function marcaModo() {
  var eraLat = document.body.classList.contains('lat'), lat = document.body.classList.contains('hospedado') && modo === 'lateral';
  document.body.classList.toggle('lat', lat);
  if (modo === 'janela' || modo === 'cheia') lsSet(KMG, modo);
  if (eraLat !== lat) { var r = $('#raiz'); r.classList.remove('entra'); void r.offsetWidth; r.classList.add('entra'); }
  if (!lat && eraLat) { if (!S.aba || S.aba === 'pedido') S.aba = 'produtos'; marcaAba(S.aba); if (S.aba === 'produtos') setTimeout(function () { $('#q').focus(); }, 60); }
  document.body.classList.toggle('janela', modo === 'janela'); $$('.modos .ib').forEach(function (b) { b.classList.toggle('on', b.dataset.modo === modo); }); }
$('.modos').addEventListener('click', function (e) { var b = e.target.closest('[data-modo]'); if (b) manda({ tipo: 'modo', modo: b.dataset.modo }); });
$('#arrasta').addEventListener('dblclick', function () { if (document.body.classList.contains('hospedado')) manda({ tipo: 'modo', modo: modo === 'cheia' ? 'janela' : 'cheia' }); });
function arrasto(el, tipo) {
  var x0, y0, pend = { dx: 0, dy: 0 }, raf = 0;
  el.addEventListener('pointerdown', function (e) {
    if (modo !== 'janela' || e.button !== 0) return; x0 = e.screenX; y0 = e.screenY; el.setPointerCapture(e.pointerId); e.preventDefault();
  });
  el.addEventListener('pointermove', function (e) {
    if (x0 == null) return; pend.dx += e.screenX - x0; pend.dy += e.screenY - y0; x0 = e.screenX; y0 = e.screenY;
    if (!raf) raf = requestAnimationFrame(function () { raf = 0; if (pend.dx || pend.dy) manda({ tipo: tipo, dx: pend.dx, dy: pend.dy }); pend = { dx: 0, dy: 0 }; });
  });
  function fim(e) { if (x0 == null) return; x0 = null; try { el.releasePointerCapture(e.pointerId); } catch (er) {} manda({ tipo: 'solta' }); }
  el.addEventListener('pointerup', fim); el.addEventListener('pointercancel', fim);
}
arrasto($('#arrasta'), 'mover'); arrasto($('#canto'), 'redimensionar');

/* ---------- início ---------- */
$('#lanca').addEventListener('click', function (e) { var b = e.target.closest('[data-vai]'); if (b) abre(b.dataset.vai); });
marcaLoja(); layout(); titulo(); desenhaPedido(); manda({ tipo: 'ola' });
if (!P.k) { $('#lista').innerHTML = '<div class="vaz">' + ERROS.chave + '. Confira a URL configurada na conexão.</div>'; $('#cliCorpo').innerHTML = '<div class="vaz">' + ERROS.chave + '.</div>'; return; }
contexto(); carregaCarrinho(); carregaPromos(); setInterval(carregaPromos, 10 * 60 * 1000);
})();
