/* Painel de pedidos Benfica: endereço digitado no carrinho (v15, 17/12/2026; rua com número junto acha a faixa do CEP).
   Busca por CEP ou nome da rua no ViaCEP (Juiz de Fora) e Enter passa para o próximo campo vazio.
   Fica fora do painel.js para o arquivo principal caber no limite de envio ao GitHub.
   O painel.js chama window.PainelEndereco(dep) e usa .html() e .liga(). */
(function () {
'use strict';
window.PainelEndereco = function (dep) {
var $ = dep.$, $$ = dep.$$, S = dep.S, esc = dep.esc, salvaCarrinho = dep.salva;
/* ---------- endereço digitado: busca por CEP ou rua (ViaCEP, Juiz de Fora) e Enter para o próximo campo ---------- */
var ORDEM_END = ['rua', 'numero', 'comp', 'bairro', 'cep', 'ref'];
/* CONFIG Smart Farma: cidade da busca de rua no ViaCEP. Filial 3 = Arapiraca/AL (visto nos endereços de entrega do Trier em 22/12/2026; confirmar com o cliente). */
var VIACEP_UF = 'AL', VIACEP_CIDADE = 'Arapiraca';
var CIDADE_RE = new RegExp(semAcento(VIACEP_CIDADE), 'i');
function fmtCep(c) { var d = String(c || '').replace(/\D/g, ''); return d.length === 8 ? d.slice(0, 5) + '-' + d.slice(5) : String(c || ''); }
function comPrazo(url) { var ctl = new AbortController(); var to = setTimeout(function () { ctl.abort(); }, 5000); return fetch(url, { signal: ctl.signal }).then(function (r) { return r.json(); }).catch(function () { return null; }).then(function (j) { clearTimeout(to); return j; }); }
function viaCep(d) { return comPrazo('https://viacep.com.br/ws/' + d + '/json/'); }
function viaRua(q) {
  var t = semAcento(q).replace(/^(rua|r\.|avenida|av\.?|travessa|tv\.?|praca|pca\.?|alameda|estrada)\s+/i, '').trim();
  if (t.length < 3) return Promise.resolve([]);
  return comPrazo('https://viacep.com.br/ws/' + VIACEP_UF + '/' + encodeURIComponent(VIACEP_CIDADE) + '/' + encodeURIComponent(t) + '/json/').then(function (j) { return Array.isArray(j) ? j : (j ? [] : null); });
}
function semAcento(s) { return String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, ''); }
/* "rio branco 2200" vira { rua: 'rio branco', num: 2200 } */
function separaNum(v) {
  v = String(v || '').trim();
  var m = v.match(/^(.*?)[\s,]+(?:n[º°.o]?|numero|número)?\s*(\d{1,5})$/i);
  if (!m || semAcento(m[1]).replace(/^(rua|r\.|avenida|av\.?|travessa|tv\.?|praca|pca\.?|alameda|estrada)(\s+|$)/i, '').replace(/[^a-z]/gi, '').length < 3) return { rua: v, num: 0 };
  return { rua: m[1].trim(), num: Number(m[2]) };
}
/* Faixa do CEP no complemento do ViaCEP ("de 2105 a 2325 - lado ímpar", "até 399/400", "de 651/652 ao fim").
   Devolve 2 se o número cabe na faixa, 1 se a rua inteira ou faixa desconhecida, 0 se o número está fora. */
function cabe(comp, num) {
  var c = semAcento(comp).toLowerCase().trim(), m, ok = null;
  if (!c) return 1;
  if (/^\d+$/.test(c)) return Number(c) === num ? 2 : 0;
  if (/lado par/.test(c) && num % 2) return 0;
  if (/lado impar/.test(c) && !(num % 2)) return 0;
  if ((m = c.match(/^ate (\d+)(?:\/(\d+))?/))) ok = num <= Math.max(+m[1], +(m[2] || 0));
  else if ((m = c.match(/^de (\d+)(?:\/(\d+))? a (\d+)(?:\/(\d+))?/))) ok = num >= +m[1] && num <= Math.max(+m[3], +(m[4] || 0));
  else if ((m = c.match(/^de (\d+)(?:\/(\d+))? ao fim/))) ok = num >= +m[1];
  return ok === null ? 1 : (ok ? 2 : 0);
}
function ordena(arr, num) {
  var g = arr.map(function (x, i) {
    var p = num ? cabe(x.complemento, num) : (/^\d+$/.test(String(x.complemento || '').trim()) ? 0 : 1);
    return { x: x, p: p, i: i };
  });
  if (num && g.some(function (o) { return o.p > 0; })) g = g.filter(function (o) { return o.p > 0; });
  var r = g.sort(function (a, b) { return b.p - a.p || a.i - b.i; }).map(function (o) { return o.x; });
  r.exatos = num ? g.filter(function (o) { return o.p === 2; }).length : 0;
  return r;
}
function html() {
  var m = S.endManual || {};
  var c = function (k, ph, ex) { return '<input class="in f-' + k + '" data-em="' + k + '" placeholder="' + ph + '" aria-label="' + ph + '" value="' + esc(m[k] || '') + '"' + (ex || '') + ' enterkeyhint="next">'; };
  return '<div class="endm"><label class="campo bEnd"><svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg><input id="busEnd" placeholder="Buscar por CEP ou nome da rua" autocomplete="off" enterkeyhint="search"></label>' +
    '<small class="mEnd" id="msgEnd">Digite o CEP ou o nome da rua (pode pôr o número junto). Enter passa para o próximo campo.</small><div class="sug" id="sugEnd" hidden></div>' +
    '<div class="g2">' + c('rua', 'Rua') + c('numero', 'Número') + c('comp', 'Complemento') + c('bairro', 'Bairro') + c('cep', 'CEP', ' inputmode="numeric" maxlength="9"') + c('ref', 'Ponto de referência') + '</div></div>';
}
function liga() {
  var bx = $('#busEnd'); if (!bx) return;
  var sug = $('#sugEnd'), msg = $('#msgEnd'), lista = [], sel = -1, tmr, seq = 0, tSalva2, numBusca = 0;
  var guarda = function (k, v) { S.endManual = S.endManual || {}; S.endManual[k] = String(v || '').trim(); clearTimeout(tSalva2); tSalva2 = setTimeout(salvaCarrinho, 400); };
  var poe = function (k, v) { var el = $('[data-em="' + k + '"]'); if (el) el.value = v || ''; guarda(k, v); };
  var foca = function (k) { var el = k === 'taxa' ? $('#taxa') : $('[data-em="' + k + '"]'); if (el) { el.focus(); if (el.select) el.select(); } };
  var aviso = function (t, cls) { msg.textContent = t; msg.className = 'mEnd' + (cls ? ' ' + cls : ''); };
  var desenha = function () {
    sug.hidden = !lista.length;
    if (lista.length) requestAnimationFrame(function () { var on = sug.querySelector('.on') || sug; if (sug.scrollIntoView) { sug.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); } if (on !== sug && on.scrollIntoView) on.scrollIntoView({ block: 'nearest' }); });
    sug.innerHTML = lista.map(function (x, i) { return '<button type="button" data-i="' + i + '"' + (i === sel ? ' class="on"' : '') + '><b>' + esc(x.logradouro || 'CEP geral da cidade') + '</b><span>' + esc([x.bairro, fmtCep(x.cep), x.complemento].filter(Boolean).join(' · ')) + '</span></button>'; }).join('');
  };
  var aplica = function (x) {
    poe('rua', x.logradouro); poe('bairro', x.bairro); poe('cep', fmtCep(x.cep));
    var veioNum = numBusca && !/^\d{8}$/.test(bx.value.replace(/\D/g, '')); if (veioNum) poe('numero', String(numBusca));
    lista = []; sel = -1; desenha(); bx.value = ''; numBusca = 0;
    var fora = !CIDADE_RE.test(semAcento(x.localidade || ''));
    aviso(fora ? 'Atenção: este CEP é de ' + (x.localidade || '?') + '/' + (x.uf || '') + ', fora de ' + VIACEP_CIDADE + '.' : (x.complemento ? 'Faixa deste CEP: ' + x.complemento + '. Confira o número.' : 'Endereço preenchido. Confira o número.'), fora ? 'erro' : 'ok');
    foca(veioNum ? 'comp' : 'numero');
  };
  var busca = function (v) {
    var n = ++seq, d = v.replace(/\D/g, ''), soNum = !/[a-z]/i.test(semAcento(v));
    if (soNum && d.length === 8) {
      aviso('Buscando o CEP...');
      viaCep(d).then(function (r) { if (n !== seq) return; if (!r) return aviso('Não consegui consultar o CEP agora. Preencha os campos abaixo.', 'erro'); if (r.erro) return aviso('CEP não encontrado. Confira os números ou busque pelo nome da rua.', 'erro'); aplica(r); });
      return;
    }
    if (soNum || v.trim().length < 3) { lista = []; desenha(); aviso(soNum && d.length ? 'O CEP tem 8 números.' : 'Digite o CEP ou o nome da rua (pode pôr o número junto). Enter passa para o próximo campo.'); return; }
    var sp = separaNum(v);
    aviso('Buscando ruas em ' + VIACEP_CIDADE + '...');
    viaRua(sp.rua).then(function (arr) {
      if (n !== seq) return;
      if (arr === null) { lista = []; desenha(); return aviso('Não consegui consultar agora. Preencha os campos abaixo.', 'erro'); }
      var ord = ordena(arr, sp.num), ex = ord.exatos;
      numBusca = sp.num; lista = ord.slice(0, 10); sel = lista.length ? 0 : -1; desenha();
      aviso(!lista.length ? 'Nenhuma rua com esse nome em ' + VIACEP_CIDADE + '. Preencha os campos abaixo.'
        : ex ? (ex === 1 ? (ord.length === 1 ? 'Achei a faixa de CEP do nº ' + sp.num + '. Enter para usar.' : 'A faixa de CEP do nº ' + sp.num + ' está em primeiro. Enter para usar.') : ex + ' faixas de CEP têm o nº ' + sp.num + ' (ruas diferentes). Use as setas e Enter.')
        : sp.num ? 'Nenhuma faixa de CEP com o nº ' + sp.num + '. Escolha a rua e confira o número.'
        : ord.length > 10 ? 'Mostrando 10 de ' + ord.length + '. Ponha o número junto (ex.: ' + sp.rua.split(' ').slice(-2).join(' ') + ' 250) para achar a faixa certa.'
        : 'Use as setas e Enter, ou clique.', lista.length ? '' : 'erro');
    });
  };
  bx.addEventListener('input', function () { clearTimeout(tmr); var v = bx.value; tmr = setTimeout(function () { busca(v); }, 350); });
  bx.addEventListener('keydown', function (e) {
    if (e.key === 'ArrowDown' && lista.length) { e.preventDefault(); sel = (sel + 1) % lista.length; desenha(); }
    else if (e.key === 'ArrowUp' && lista.length) { e.preventDefault(); sel = (sel - 1 + lista.length) % lista.length; desenha(); }
    else if (e.key === 'Enter') { e.preventDefault(); if (lista.length && sel >= 0) aplica(lista[sel]); else if (bx.value.trim()) { clearTimeout(tmr); busca(bx.value); } else foca('rua'); }
    else if (e.key === 'Escape' && lista.length) { e.stopPropagation(); lista = []; desenha(); }
  });
  sug.addEventListener('mousedown', function (e) { var b = e.target.closest('[data-i]'); if (b) { e.preventDefault(); aplica(lista[Number(b.dataset.i)]); } });
  $$('[data-em]').forEach(function (el) {
    el.addEventListener('input', function () { guarda(el.dataset.em, el.value); });
    el.addEventListener('change', function () {
      if (el.dataset.em !== 'cep') return;
      var d = el.value.replace(/\D/g, ''); if (d.length !== 8) return; el.value = fmtCep(d); guarda('cep', el.value);
      var rua = $('[data-em="rua"]'); if (rua && rua.value.trim()) return;
      viaCep(d).then(function (r) { if (r && !r.erro) { if (!rua.value.trim()) poe('rua', r.logradouro); var b = $('[data-em="bairro"]'); if (b && !b.value.trim()) poe('bairro', r.bairro); aviso('Rua e bairro preenchidos pelo CEP.', 'ok'); } });
    });
    el.addEventListener('keydown', function (e) {
      if (e.key !== 'Enter') return; e.preventDefault();
      var i = ORDEM_END.indexOf(el.dataset.em), prox = null;
      for (var j = i + 1; j < ORDEM_END.length; j++) { var c = $('[data-em="' + ORDEM_END[j] + '"]'); if (c && !c.value.trim()) { prox = ORDEM_END[j]; break; } }
      foca(prox || 'taxa');
    });
  });
  var tx = $('#taxa'); if (tx) tx.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); tx.blur(); } });
  if (S.focoBusca) { S.focoBusca = false; setTimeout(function () { bx.focus({ preventScroll: true }); bx.scrollIntoView({ block: 'center', behavior: 'smooth' }); }, 30); }
}
return { html: html, liga: liga, fmtCep: fmtCep };
};
})();
