/* Registro fotográfico do Varejo (antes e depois por visita) e galeria para direção, gerentes de área e varejo */
(function () {
  'use strict';
  var A = window.App, T = A.TELAS, AC = A.ACOES, S = A.S, esc = A.esc, topo = A.topo, render = A.render, toast = A.toast, modal = A.modal;
  var idb = Core.idb, dataBR = A.dataBR, ic = A.ic, grupo = A.grupo, nav = A.nav;
  var CATS = ['Exposição de produtos', 'Precificação', 'Reposição', 'Pilhas promocionais', 'Produtos próximos da validade', 'Geral / outro'];
  var rimg = {};

  function ehVarejo() { return S.boot && S.boot.user && (S.boot.user.cargo === 'Gerente de Varejo' || S.boot.user.papel === 'dev'); }
  window.App.ehVarejo = ehVarejo;

  /* ---------------- captura (Gerente de Varejo) ---------------- */
  var KEY = 'regdraft';
  function novoDraft() { return { id: Core.uuid(), unidadeId: '', data: A.hoje(), fotos: [], obs: '', momento: 'Chegada', cat: CATS[0], legenda: '' }; }
  function carregar() { return idb.get('kv', KEY).then(function (d) { return d || novoDraft(); }); }
  function salvar(d) { S.rdraft = d; return idb.put('kv', KEY, d); }

  T.regfoto = function () {
    carregar().then(function (d) {
      S.rdraft = d;
      var us = S.boot.unidades;
      if (!d.unidadeId && us.length === 1) d.unidadeId = us[0].id;
      var antes = d.fotos.filter(function (f) { return f.momento === 'Chegada'; }), dep = d.fotos.filter(function (f) { return f.momento === 'Saída'; });
      var o = '<main>' + topo('Registro fotográfico', '/');
      o += '<p class="mut peq">Complementar ao checklist: como a filial estava na chegada e como ficou na saída. Fica salvo no Drive, organizado pelo dia.</p>';
      o += '<label>Filial<select data-fr="unidadeId"><option value="">Escolha a filial…</option>' + us.map(function (u) { return '<option value="' + esc(u.id) + '"' + (d.unidadeId === u.id ? ' selected' : '') + '>' + esc(u.nome) + '</option>'; }).join('') + '</select></label>';
      o += '<div class="chips-f seg"><button class="chipf' + (d.momento === 'Chegada' ? ' on' : '') + '" data-act="fr-mom" data-v="Chegada">Chegada (antes) · ' + antes.length + '</button><button class="chipf' + (d.momento === 'Saída' ? ' on' : '') + '" data-act="fr-mom" data-v="Saída">Saída (depois) · ' + dep.length + '</button></div>';
      o += '<label>O que está registrando<select data-fr="cat">' + CATS.map(function (c) { return '<option' + (d.cat === c ? ' selected' : '') + '>' + esc(c) + '</option>'; }).join('') + '</select></label>';
      o += '<label>Legenda (opcional)<input data-fr="legenda" value="' + esc(d.legenda) + '" placeholder="Ex.: gôndola de biscoitos, ponta de gôndola"></label>';
      o += '<div class="linha"><label class="btn grande">' + ic('camera') + 'Tirar foto<input type="file" accept="image/*" capture="environment" data-act-change="fr-add" hidden></label><label class="btn sec grande">' + ic('foto') + 'Galeria<input type="file" accept="image/*" multiple data-act-change="fr-add" hidden></label></div>';
      [['Chegada (antes)', antes], ['Saída (depois)', dep]].forEach(function (g) {
        o += '<h2>' + g[0] + '</h2>' + (g[1].length ? '<div class="galeria">' + g[1].map(function (f) { return '<figure><img data-foto="' + f.id + '" alt=""><figcaption>' + esc(f.cat) + (f.legenda ? ' · ' + esc(f.legenda) : '') + '</figcaption><button class="x" data-act="fr-del" data-f="' + f.id + '" aria-label="Remover">' + ic('x') + '</button></figure>'; }).join('') + '</div>' : '<p class="mut peq">Nenhuma foto ainda.</p>');
      });
      o += '<label>Observação (opcional)<textarea rows="2" data-fr="obs" placeholder="O que foi feito na filial nesta visita">' + esc(d.obs) + '</textarea></label>';
      o += '<button class="btn grande bloco" data-act="fr-fim">Finalizar registro</button><p class="mut peq">Precisa de ao menos uma foto de chegada e uma de saída. Gera o PDF, salva no Drive e libera para a direção e gerentes de área.</p></main>';
      render(o);
    });
  };
  document.addEventListener('change', function (e) {
    var el = e.target; if (!el.dataset || !el.dataset.fr || !S.rdraft) return;
    S.rdraft[el.dataset.fr] = el.value; salvar(S.rdraft);
  });
  document.addEventListener('input', function (e) {
    var el = e.target; if (!el.dataset || !el.dataset.fr || !S.rdraft || el.tagName === 'SELECT') return;
    S.rdraft[el.dataset.fr] = el.value; salvar(S.rdraft);
  });
  document.addEventListener('change', function (e) { var el = e.target; if (el && el.dataset && el.dataset.actChange === 'fr-add') AC['fr-add'](el); });
  AC['fr-mom'] = function (el) { S.rdraft.momento = el.dataset.v; salvar(S.rdraft).then(T.regfoto); };
  AC['fr-del'] = function (el) { var d = S.rdraft; d.fotos = d.fotos.filter(function (f) { return f.id !== el.dataset.f; }); idb.del('fotos', el.dataset.f); salvar(d).then(T.regfoto); };
  AC['fr-add'] = function (el) {
    var d = S.rdraft, arq = Array.prototype.slice.call(el.files || []); if (!arq.length) return;
    Promise.all(arq.map(function (f) {
      return A.comprimir(f).then(function (b) { var id = Core.uuid(); return idb.put('fotos', id, b).then(function () { d.fotos.push({ id: id, momento: d.momento, cat: d.cat, legenda: d.legenda }); }); });
    })).then(function () { d.legenda = ''; return salvar(d); }).then(T.regfoto).catch(function () { toast('Não foi possível ler a foto.', 'erro'); });
  };
  AC['fr-fim'] = function () {
    var d = S.rdraft;
    if (!d.unidadeId) return toast('Escolha a filial.', 'erro');
    var a = d.fotos.filter(function (f) { return f.momento === 'Chegada'; }).length, b = d.fotos.filter(function (f) { return f.momento === 'Saída'; }).length;
    if (!a || !b) return toast('Faltam fotos: ' + (!a ? 'de chegada' : '') + (!a && !b ? ' e ' : '') + (!b ? 'de saída' : '') + '.', 'erro');
    A.confirmar('Finalizar registro?', 'As ' + (a + b) + ' fotos serão enviadas, salvas no Drive e o PDF segue por e-mail. Depois não dá para alterar.', 'Finalizar', function () {
      var n = 0, ops = d.fotos.map(function (f) { return { tipo: 'regfoto', ts: Date.now() + (n++), payload: { fotoId: f.id, registroId: d.id, unidadeId: d.unidadeId, data: d.data, momento: f.momento, categoria: f.cat, legenda: f.legenda } }; });
      ops.push({ tipo: 'regfim', ts: Date.now() + n + 1, payload: { registroId: d.id, obs: d.obs } });
      ops.reduce(function (p, op) { return p.then(function () { return Core.enfileirar(op); }); }, Promise.resolve())
        .then(function () { return idb.del('kv', KEY); }).then(function () { S.rdraft = null; toast(S.online ? 'Enviando registro…' : 'Registro salvo. Será enviado ao conectar.'); A.ir('/'); A.sincronizar(); });
    });
  };

  /* ---------------- galeria (todos, exceto gerente de unidade) ---------------- */
  T.fotos = function () {
    var us = S.boot.unidades, q = S.fotoUn || '';
    render('<main>' + topo('Fotos do Varejo') + '<div class="sk"></div><div class="sk"></div></main>' + nav('/fotos'));
    Core.chamar('registroLista', q ? { unidadeId: q } : {}).then(function (r) {
      var o = '<main>' + topo('Fotos do Varejo');
      if (ehVarejo()) o += '<button class="btn bloco" data-act="ir" data-h="/regfoto">' + ic('camera') + 'Novo registro fotográfico</button>';
      o += '<label>Filial<select data-act-change="fotos-un"><option value="">Todas as filiais</option>' + us.map(function (u) { return '<option value="' + esc(u.id) + '"' + (q === u.id ? ' selected' : '') + '>' + esc(u.nome) + '</option>'; }).join('') + '</select></label>';
      o += '<h2>Como cada filial ficou na saída · ' + r.registros.length + '</h2>';
      o += grupo(r.registros.map(function (g) {
        return '<div class="item-lista" style="flex-wrap:wrap"><div><b>' + esc(g.unidade) + '</b><div class="mut peq">' + dataBR(g.data) + ' · ' + esc(g.usuario) + ' · ' + g.antes + ' antes, ' + g.depois + ' depois</div></div>' +
          '<div style="display:flex;gap:8px;width:100%"><button class="btn" style="flex:1;min-height:42px" data-act="ir" data-h="/fotosver/' + esc(g.id) + '">Ver fotos finalizadas</button>' + (g.pdfUrl ? '<a class="btn sec" style="min-height:42px" target="_blank" rel="noopener" href="' + esc(g.pdfUrl) + '">PDF</a>' : '') + (g.pastaUrl ? '<a class="btn sec" style="min-height:42px" target="_blank" rel="noopener" href="' + esc(g.pastaUrl) + '">Drive</a>' : '') + '</div></div>';
      }), 'Nenhum registro finalizado ainda.');
      render(o + '</main>' + nav('/fotos'));
    }).catch(function (e) { render('<main>' + topo('Fotos do Varejo') + '<div class="alerta forte">' + (e.offline ? 'Conecte-se à internet para ver as fotos.' : esc(e.erro || 'Erro')) + '</div></main>' + nav('/fotos')); });
  };
  AC['fotos-un'] = function (el) { S.fotoUn = el.value; T.fotos(); };
  document.addEventListener('change', function (e) { var el = e.target; if (el && el.dataset && el.dataset.actChange === 'fotos-un') { S.fotoUn = el.value; T.fotos(); } });

  T.fotosver = function (p) {
    var id = p[0];
    render('<main>' + topo('Fotos da visita', '/fotos') + '<p class="mut">Carregando…</p></main>');
    Core.chamar('registroDetalhe', { registroId: id }).then(function (r) {
      var g = r.registro, o = '<main>' + topo(g.unidade, '/fotos') + '<div class="mut peq">' + dataBR(g.data) + ' · ' + esc(g.usuario) + '</div>' + (g.obs ? '<p>' + esc(g.obs) + '</p>' : '');
      o += '<div class="linha">' + (g.pdfUrl ? '<a class="btn sec" target="_blank" rel="noopener" href="' + esc(g.pdfUrl) + '">' + ic('pdf') + 'PDF</a>' : '') + (g.pastaUrl ? '<a class="btn sec" target="_blank" rel="noopener" href="' + esc(g.pastaUrl) + '">' + ic('pasta') + 'Pasta no Drive</a>' : '') + '</div>';
      [['Chegada', 'Chegada (antes)'], ['Saída', 'Saída (depois)']].forEach(function (m) {
        var fs = r.fotos.filter(function (f) { return f.momento === m[0]; });
        o += '<h2>' + m[1] + ' · ' + fs.length + '</h2><div class="galeria">' + fs.map(function (f) { return '<figure><img data-rimg="' + esc(f.id) + '" alt="" data-act="fr-zoom"><figcaption>' + esc(f.categoria) + (f.legenda ? ' · ' + esc(f.legenda) : '') + '</figcaption></figure>'; }).join('') + '</div>';
      });
      render(o + '</main>', puxarImagens);
    }).catch(function (e) { render('<main>' + topo('Fotos da visita', '/fotos') + '<p class="erro">' + (e.offline ? 'Conecte-se à internet.' : esc(e.erro || 'Erro')) + '</p></main>'); });
  };
  function puxarImagens() {
    var imgs = Array.prototype.slice.call(document.querySelectorAll('img[data-rimg]')), i = 0;
    function um() {
      var img = imgs[i++]; if (!img) return;
      var id = img.dataset.rimg;
      if (rimg[id]) { img.src = rimg[id]; return um(); }
      Core.chamar('registroImg', { fotoId: id }).then(function (r) { rimg[id] = 'data:' + r.mime + ';base64,' + r.b64; img.src = rimg[id]; }).catch(function () { }).then(um);
    }
    um(); um(); um();
  }
  AC['fr-zoom'] = function (el) { if (el.src) modal('<img src="' + el.src + '" style="width:100%;border-radius:8px"><button class="btn sec bloco" data-act="fechar">Fechar</button>'); };
})();
