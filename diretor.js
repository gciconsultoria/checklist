/* Visão do diretor (Master/dev): panorama da rede e aprofundamento posto → visita → bloco → item */
(function () {
  'use strict';
  var A = window.App, T = A.TELAS, AC = A.ACOES, S = A.S, esc = A.esc, topo = A.topo, render = A.render, toast = A.toast, modal = A.modal;
  var fmtNota = A.fmtNota, dataBR = A.dataBR, cc = A.corClasse, ic = A.ic, grupo = A.grupo, nav = A.nav, faixaHtml = A.faixaHtml;
  var F = { reg: 'todas', cls: 'todos', per: '', pend: false, ord: 'pior', q: '', vis: 'op', bloco: 'geral' };
  var CLS = [['todos', 'Todos'], ['Padrão', 'Padrão'], ['Boa operação', 'Boa operação'], ['Atenção', 'Atenção'], ['Correção necessária', 'Correção'], ['Crítico', 'Crítico'], ['sem', 'Sem visita']];
  var MES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
  var GN = { op: 'Operação', 'var': 'Varejo' };

  function erroTela(e, voltar) { render('<main>' + topo('Painel', voltar) + '<p class="erro">' + (e.offline ? 'Conecte-se à internet para ver esta tela.' : esc(e.erro || 'Erro')) + '</p></main>'); }
  function base() { return S.dirBase || '/'; }
  function carregar(forcar) {
    if (S.visao && !forcar && Date.now() - S.visao.em < 120000) return Promise.resolve(S.visao.d);
    return Core.chamar('visaoRede', {}).then(function (d) {
      S.visao = { d: d, em: Date.now(), u: S.boot.user.email };
      Core.idb.put('kv', 'visao', S.visao).catch(function () { });
      return d;
    });
  }
  /* abre o painel na hora com o último resultado guardado e atualiza por baixo, sem travar a tela */
  function abrirPainel() {
    var corpo = '<div class="sk" style="height:150px"></div><div class="sk" style="height:48px"></div><div class="sk"></div><div class="sk"></div>';
    var el = document.getElementById('dir-corpo'); if (el) el.innerHTML = corpo;
    var pronto = S.visao && S.visao.u === S.boot.user.email ? Promise.resolve(S.visao) : Core.idb.get('kv', 'visao').then(function (v) { if (v && v.u === S.boot.user.email) { S.visao = v; return v; } return null; }).catch(function () { return null; });
    pronto.then(function (v) {
      if (v) { pintar(v.d); if (Date.now() - v.em < 60000) return; return carregar(true).then(function (d) { if (document.getElementById('dir-corpo') && document.activeElement && document.activeElement.id !== 'dir-q') pintar(d); }).catch(function () { }); }
      return carregar(true).then(pintar).catch(falhaCorpo);
    });
  }
  function mesAtual() { return 'm:' + A.hoje().substr(0, 7); }
  function emPeriodo(vs) {
    if (!F.per || F.per === 'tudo') return vs;
    var t = F.per.substr(2); return vs.filter(function (v) { return String(v.data).indexOf(t) === 0; });
  }
  function rotuloPer() {
    if (F.per === 'tudo') return 'todo o período';
    var t = F.per.substr(2); return F.per[0] === 'a' ? 'ano ' + t : MES[Number(t.substr(5, 2)) - 1] + '/' + t.substr(0, 4);
  }
  function opcoesPer(d) {
    var hoje = A.hoje(), ano = Number(hoje.substr(0, 4)), mes = Number(hoje.substr(5, 2)), min = hoje;
    d.unidades.forEach(function (u) { u.visitas.forEach(function (v) { if (v.data < min) min = v.data; }); });
    var o = [], y, m, ini = Number(min.substr(0, 4));
    o.push(['m:' + hoje.substr(0, 7), 'Este mês (' + MES[mes - 1] + '/' + ano + ')']);
    for (y = ano; y >= ini; y--) {
      for (m = (y === ano ? mes : 12); m >= 1; m--) { var k = y + '-' + (m < 10 ? '0' : '') + m; if (y === ano && m === mes) continue; o.push(['m:' + k, MES[m - 1] + '/' + y]); }
      o.push(['a:' + y, 'Ano de ' + y + ' (todos os meses)']);
    }
    o.push(['tudo', 'Todo o período']); return o;
  }
  function nomeCls(c) { return c === 'Correção necessária' ? 'Correção' : c; }
  function classe(n) {
    if (n === null || n === undefined) return '';
    var r = S.boot.rede || {}; var p = Number(r.faixaPadrao || 90), bo = Number(r.faixaBoa || 0), at = Number(r.faixaAtencao || 75), co = Number(r.faixaCorrecao || 60);
    if (n >= p) return 'Padrão'; if (bo > 0 && bo < p && n >= bo) return 'Boa operação'; if (n >= at) return 'Atenção'; if (n >= co) return 'Correção necessária'; return 'Crítico';
  }
  /* nota exibida do posto no grupo g: última visita do período; com bloco, a última que tem o bloco */
  function resumoPosto(un, g, bloco) {
    var vs = emPeriodo(un.visitas.filter(function (v) { return v.g === g; })), ult = null, nota = null;
    for (var i = 0; i < vs.length; i++) {
      var n = bloco && bloco !== 'geral' ? (vs[i].b[bloco] === undefined ? null : vs[i].b[bloco]) : vs[i].nota;
      if (n !== null) { ult = vs[i]; nota = n; break; }
    }
    var pend = un.pend.filter(function (x) { return x.g === g && (!bloco || bloco === 'geral' || x.b === bloco); }).length;
    return { un: un, vs: vs, ult: ult, nota: nota, cls: ult ? classe(nota) : 'sem', pend: pend };
  }
  function media(rs) { var c = rs.filter(function (r) { return r.nota !== null; }); return c.length ? c.reduce(function (s, r) { return s + r.nota; }, 0) / c.length : null; }
  function blocosDoGrupo(d, g) {
    var nomes = []; d.unidades.forEach(function (u) { u.visitas.forEach(function (v) { if (v.g === g) Object.keys(v.b).forEach(function (n) { if (nomes.indexOf(n) < 0) nomes.push(n); }); }); }); return nomes;
  }

  /* ---------- Painel (master/dev na tela inicial; gerentes em /regional) ---------- */
  function iniciar() { if (!F.per) F.per = mesAtual(); }
  A.homeDiretor = function () {
    var b = S.boot; S.dirBase = '/'; iniciar();
    render('<main>' + topo(b.sistema.nome) + '<div id="dir-corpo"></div></main>' + nav('/'));
    abrirPainel();
  };
  T.regional = function () {
    var b = S.boot; S.dirBase = '/regional'; iniciar();
    var titulo = b.user.cargo === 'Gerente de Varejo' ? 'Painel do Varejo' : 'Minha regional';
    render('<main>' + topo(titulo) + '<div id="dir-corpo"></div></main>' + nav('/regional'));
    abrirPainel();
  };
  function falhaCorpo(e) { var c = document.getElementById('dir-corpo'); if (c) c.innerHTML = '<div class="alerta forte">' + (e.offline ? 'Sem conexão. Esta tela precisa de internet.' : esc(e.erro)) + '</div>'; }

  function filtrosAtivos(d, regs) {
    var a = [];
    a.push({ k: 'per', rot: rotuloPer(), fixo: true });
    if (F.reg !== 'todas') a.push({ k: 'reg', rot: F.reg });
    if (F.bloco !== 'geral') a.push({ k: 'bloco', rot: F.bloco });
    if (F.cls !== 'todos') a.push({ k: 'cls', rot: F.cls === 'sem' ? 'Sem visita' : nomeCls(F.cls) });
    if (F.pend) a.push({ k: 'pend', rot: 'Com pendências' });
    if (F.ord !== 'pior') a.push({ k: 'ord', rot: { melhor: 'Melhor nota', antiga: 'Visita mais antiga', nome: 'Por nome' }[F.ord] });
    return a;
  }
  var PADRAO = { reg: 'todas', cls: 'todos', pend: false, ord: 'pior', bloco: 'geral' };

  function pintar(d) {
    var el = document.getElementById('dir-corpo'); if (!el) return;
    var master = S.boot.user.papel === 'master' || S.boot.user.papel === 'dev';
    if (d.grupos.indexOf(F.vis) < 0) F.vis = d.grupos[0];
    var regs = []; d.unidades.forEach(function (u) { if (regs.indexOf(u.regional) < 0) regs.push(u.regional); }); regs.sort();
    if (F.reg !== 'todas' && regs.indexOf(F.reg) < 0) F.reg = 'todas';
    var blocos = blocosDoGrupo(d, F.vis); if (F.bloco !== 'geral' && blocos.indexOf(F.bloco) < 0) F.bloco = 'geral';
    var perOk = opcoesPer(d).some(function (o) { return o[0] === F.per; }); if (!perOk) F.per = mesAtual();
    S.dirCtx = { d: d, regs: regs, blocos: blocos };
    var ativos = filtrosAtivos(d, regs), nAtivos = ativos.filter(function (x) { return !x.fixo; }).length;
    el.innerHTML = (d.grupos.length > 1 ? '<div class="chips-f seg">' + d.grupos.map(function (g) { return chip('vis', g, 'Checklist ' + GN[g], F.vis === g); }).join('') + '</div>' : '') +
      '<div id="dir-hero"></div>' +
      '<div class="ctl"><div class="busca">' + ic('busca') + '<input id="dir-q" type="search" placeholder="Buscar posto" value="' + esc(F.q) + '" aria-label="Buscar posto"></div><button class="btn sec" data-act="dir-filtros" aria-label="Filtros">' + ic('filtro') + 'Filtros' + (nAtivos ? ' <span class="n">' + nAtivos + '</span>' : '') + '</button></div>' +
      '<div class="resumo-f">' + ativos.map(function (x) { return x.fixo ? '<span class="ativo" data-act="dir-filtros">' + esc(x.rot) + '</span>' : '<span class="ativo" data-act="dir-rm" data-k="' + x.k + '">' + esc(x.rot) + ic('x') + '</span>'; }).join('') + '</div>' +
      '<div id="dir-lista"></div>';
    pintarLista();
    var q = document.getElementById('dir-q');
    q.addEventListener('input', function () { F.q = q.value; clearTimeout(pintar.t); pintar.t = setTimeout(pintarLista, 200); });
  }
  function chip(k, v, rot, on) { return '<button class="chipf ' + (k === 'reg' ? 'reg ' : '') + (on ? 'on' : '') + '" data-act="dir-f" data-k="' + k + '" data-v="' + esc(v) + '">' + esc(rot) + '</button>'; }

  /* hero e lista dependem dos filtros; a busca só redesenha estes dois, sem perder o foco do teclado */
  function pintarLista() {
    var ctx = S.dirCtx, d = ctx.d, master = S.boot.user.papel === 'master' || S.boot.user.papel === 'dev';
    var hero = document.getElementById('dir-hero'), box = document.getElementById('dir-lista'); if (!hero || !box) return;
    function escopo(u) { return (F.reg === 'todas' || u.regional === F.reg) && (!F.q || u.nome.toLowerCase().indexOf(F.q.toLowerCase()) >= 0); }
    var rsAtual = d.unidades.filter(escopo).map(function (u) { return resumoPosto(u, F.vis, F.bloco); });
    var lista = rsAtual.filter(function (r) {
      if (F.cls !== 'todos' && (F.cls === 'sem' ? !!r.ult : r.cls !== F.cls)) return false;
      if (F.pend && !r.pend) return false; return true;
    });
    var escopoTxt = F.reg !== 'todas' ? 'regional' : lista.length === 1 ? 'posto' : 'rede';
    var nomeMedia = escopoTxt === 'regional' ? 'Média regional' : escopoTxt === 'posto' ? 'Média do posto' : 'Média da rede';
    var m = media(lista), cls = m === null ? '' : classe(m);
    var crit = lista.filter(function (r) { return r.cls === 'Crítico' || r.cls === 'Correção necessária'; }).length;
    var pend = lista.reduce(function (s, r) { return s + r.pend; }, 0), sem = lista.filter(function (r) { return !r.ult; }).length;
    var outro = master && d.grupos.length > 1 ? d.grupos.filter(function (g) { return g !== F.vis; })[0] : null, mo = null;
    if (outro) mo = media(d.unidades.filter(escopo).map(function (u) { return resumoPosto(u, outro, 'geral'); }));
    hero.innerHTML = '<div class="hero kpis-h"><div class="topl"><div><div class="rot">' + nomeMedia + ' · ' + GN[F.vis] + (F.bloco !== 'geral' ? ' · ' + esc(F.bloco) : '') + '</div><div class="num nota ' + cc(cls) + '" style="text-align:left">' + fmtNota(m) + '</div><div class="cls nota ' + cc(cls) + '" style="text-align:left;font-size:13px">' + esc(cls || 'sem visitas no período') + '</div></div>' +
      (outro ? '<div class="lado"><b>' + fmtNota(mo) + '</b>' + GN[outro] + '</div>' : '') + '</div>' + faixaHtml(m) +
      '<div class="mini kpis"><div class="kpi"><b>' + lista.length + (lista.length !== d.unidades.length ? '<small> de ' + d.unidades.length + '</small>' : '') + '</b><span>postos</span></div><div class="kpi ' + (crit ? 'bad' : '') + '"><b>' + crit + '</b><span>em correção</span></div><div class="kpi ' + (pend ? 'warn' : '') + '"><b>' + pend + '</b><span>pendências</span></div><div class="kpi"><b>' + sem + '</b><span>sem visita</span></div></div></div>';
    lista.sort(function (a, b) {
      if (F.ord === 'nome') return a.un.nome.localeCompare(b.un.nome);
      if (F.ord === 'antiga') return (a.ult ? a.ult.data : '0').localeCompare(b.ult ? b.ult.data : '0');
      var na = a.nota !== null ? a.nota : (F.ord === 'melhor' ? -1 : 999), nb = b.nota !== null ? b.nota : (F.ord === 'melhor' ? -1 : 999);
      return F.ord === 'melhor' ? nb - na : na - nb;
    });
    box.innerHTML = '<h2>Postos · ' + lista.length + '</h2>' + grupo(lista.map(function (r) {
      return '<button class="item-lista st-' + cc(r.cls) + '" data-act="ir" data-h="/dposto/' + esc(r.un.id) + '"><div><b>' + esc(r.un.nome) + '</b><div class="mut peq">' + (r.ult ? 'Última visita ' + dataBR(r.ult.data) + ' · ' + esc(r.ult.tipo) : 'Sem visita' + (F.bloco !== 'geral' ? ' com este bloco' : '') + ' no período') + (r.vs.length > 1 ? ' · ' + r.vs.length + ' visitas' : '') + '</div>' + (r.pend ? '<div class="peq" style="margin-top:3px"><span class="tag warn">' + r.pend + ' pendência(s)</span></div>' : '') + '</div><div class="nota ' + cc(r.cls) + '">' + (r.ult ? fmtNota(r.nota) + '<small>' + esc(nomeCls(r.cls)) + '</small>' : '<span class="mut">–</span>') + '</div></button>';
    }), 'Nenhum posto com esses filtros.');
  }

  /* ---------- folha de filtros ---------- */
  function htmlFiltros() {
    var ctx = S.dirCtx, d = ctx.d;
    var o = '<h3>Filtros</h3>';
    o += '<label>Período<select id="dir-per">' + opcoesPer(d).map(function (p) { return '<option value="' + p[0] + '"' + (F.per === p[0] ? ' selected' : '') + '>' + esc(p[1]) + '</option>'; }).join('') + '</select></label>';
    if (ctx.regs.length > 1) o += '<div class="rot">Regional</div><div class="chips-f">' + chip('reg', 'todas', 'Rede toda', F.reg === 'todas') + ctx.regs.map(function (r) { return chip('reg', r, r, F.reg === r); }).join('') + '</div>';
    o += '<div class="rot">Bloco do checklist</div><div class="chips-f">' + chip('bloco', 'geral', 'Nota geral', F.bloco === 'geral') + ctx.blocos.map(function (n) { return chip('bloco', n, n, F.bloco === n); }).join('') + '</div>';
    o += '<div class="rot">Situação</div><div class="chips-f">' + CLS.map(function (c) { return chip('cls', c[0], c[1], F.cls === c[0]); }).join('') + '</div>';
    o += '<label>Ordenar por<select id="dir-ord">' + [['pior', 'Pior nota primeiro'], ['melhor', 'Melhor nota primeiro'], ['antiga', 'Visita mais antiga'], ['nome', 'Nome']].map(function (p) { return '<option value="' + p[0] + '"' + (F.ord === p[0] ? ' selected' : '') + '>' + p[1] + '</option>'; }).join('') + '</select></label>';
    o += '<label class="chk" style="margin-top:16px"><input type="checkbox" id="dir-pend"' + (F.pend ? ' checked' : '') + '> Só postos com pendências abertas</label>';
    o += '<div class="linha rodape-f"><button class="btn sec" data-act="dir-limpar">Limpar</button><button class="btn" data-act="fechar">Aplicar</button></div>';
    return o;
  }
  function ligarFiltros(box) {
    var per = box.querySelector('#dir-per'), ord = box.querySelector('#dir-ord'), pe = box.querySelector('#dir-pend');
    per.addEventListener('change', function (e) { F.per = e.target.value; reaplicar(); });
    ord.addEventListener('change', function (e) { F.ord = e.target.value; reaplicar(); });
    pe.addEventListener('change', function (e) { F.pend = e.target.checked; reaplicar(); });
  }
  function reaplicar() {
    var m = document.getElementById('modal'), box = m && m.querySelector('.modal-box'), y = box ? box.scrollTop : 0;
    pintar(S.dirCtx.d);
    if (box) { box.innerHTML = htmlFiltros(); box.scrollTop = y; ligarFiltros(box); }
  }
  AC['dir-filtros'] = function () { if (!S.dirCtx) return; var m = modal(htmlFiltros()); ligarFiltros(m.querySelector('.modal-box')); };
  AC['dir-f'] = function (el) { F[el.dataset.k] = el.dataset.v; if (el.dataset.k === 'vis') F.bloco = 'geral'; if (S.dirCtx) reaplicar(); };
  AC['dir-rm'] = function (el) { var k = el.dataset.k; F[k] = PADRAO[k]; if (S.dirCtx) reaplicar(); };
  AC['dir-limpar'] = function () { Object.keys(PADRAO).forEach(function (k) { F[k] = PADRAO[k]; }); F.per = mesAtual(); if (S.dirCtx) reaplicar(); };

  /* ---------- Posto: todas as visitas ---------- */
  T.dposto = function (p) {
    var id = p[0]; var bs = base(); render('<main>' + topo('Posto', bs) + '<div class="sk"></div><div class="sk"></div></main>');
    carregar().then(function (d) {
      var un = d.unidades.filter(function (u) { return u.id === id; })[0]; if (!un) return erroTela({ erro: 'Posto não encontrado.' }, bs);
      var vsG = un.visitas.filter(function (v) { return v.g === F.vis; }); un = Object.assign({}, un, { visitas: vsG });
      var comNota = un.visitas.filter(function (v) { return v.nota !== null; });
      var media = comNota.length ? comNota.reduce(function (s, v) { return s + v.nota; }, 0) / comNota.length : null, mc = media === null ? '' : classe(media);
      render('<main>' + topo(un.nome, bs) +
        '<div class="hero"><div class="topl"><div><div class="rot">Média das visitas · ' + GN[F.vis] + '</div><div class="num nota ' + cc(mc) + '" style="text-align:left">' + fmtNota(media) + '</div><div class="cls nota ' + cc(mc) + '" style="text-align:left;font-size:13px">' + esc(mc || 'sem visitas') + '</div></div><div class="lado"><b>' + esc(un.regional) + '</b>' + esc(un.gerente || '') + '</div></div>' + faixaHtml(media) +
        '<div class="mini kpis"><div class="kpi"><b>' + un.visitas.length + '</b><span>visitas</span></div><div class="kpi"><b>' + fmtNota(comNota[0] ? comNota[0].nota : null) + '</b><span>última nota</span></div><div class="kpi ' + (un.pend.filter(function (x) { return x.g === F.vis; }).length ? 'warn' : '') + '"><b>' + un.pend.filter(function (x) { return x.g === F.vis; }).length + '</b><span>pendências</span></div></div></div>' +
        '<h2>Visitas · ' + GN[F.vis] + '</h2>' + grupo(un.visitas.map(function (v) {
          return '<button class="item-lista st-' + cc(v.classificacao) + '" data-act="ir" data-h="/dvisita/' + esc(v.visitaId) + '"><div><b>' + dataBR(v.data) + '</b><div class="mut peq">' + esc(v.tipo) + ' · ' + esc(v.cargo) + ' · ' + esc(v.usuario) + '</div></div><div class="nota ' + cc(v.classificacao) + '">' + fmtNota(v.nota) + '<small>' + esc(nomeCls(v.classificacao)) + '</small></div></button>';
        }), 'Nenhuma visita registrada neste posto.') + '</main>');
    }).catch(function (e) { erroTela(e, bs); });
  };

  /* ---------- Visita: blocos com nota ---------- */
  function carregarVisita(id) {
    S.dvis = S.dvis || {};
    if (S.dvis[id]) return Promise.resolve(S.dvis[id]);
    return Core.chamar('detalheVisita', { visitaId: id }).then(function (r) { S.dvis[id] = r; return r; });
  }
  function postoDe(vid) { var d = S.visao && S.visao.d; if (!d) return null; return d.unidades.filter(function (u) { return u.visitas.some(function (v) { return v.visitaId === vid; }); })[0] || null; }
  T.dvisita = function (p) {
    var id = p[0]; render('<main>' + topo('Visita', base()) + '<div class="sk"></div><div class="sk"></div></main>');
    Promise.all([carregar(), carregarVisita(id)]).then(function (x) {
      var r = x[1], vv = r.visita, un = postoDe(id), volta = un ? '/dposto/' + un.id : base();
      var ordenados = r.blocos.slice().sort(function (a, b) { return (a.nota === null ? 999 : a.nota) - (b.nota === null ? 999 : b.nota); });
      render('<main>' + topo(vv.unidade, volta) + A.heroVisita(vv, 'Aceite: ' + (vv.aceite === 'Aceito' ? 'registrado' : 'pendente')) +
        '<button class="btn sec bloco" data-act="abrir-pdf" data-id="' + esc(vv.visitaId) + '">' + ic('pdf') + 'Abrir relatório em PDF</button>' +
        '<h2>Blocos, do pior para o melhor</h2>' + grupo(ordenados.map(function (b) {
          return '<button class="item-lista st-' + cc(b.classificacao) + '" data-act="ir" data-h="/dbloco/' + esc(id) + '/' + esc(b.id) + '"><div><b>' + esc(b.nome) + '</b><div class="mut peq">' + b.nc + ' não conforme · ' + b.em + ' exige melhorias</div></div><div class="nota ' + cc(b.classificacao) + '">' + fmtNota(b.nota) + '</div>' + ic('seta', 'seta') + '</button>';
        })) +
        '<h2>Plano de ação</h2>' + (r.acoes.length ? r.acoes.map(function (a) { return '<div class="card"><b>' + esc(a.bloco) + '</b><div>' + esc(a.descricao) + '</div><div class="mut peq">' + esc(a.responsavel) + ' · até ' + dataBR(a.prazo) + '</div></div>'; }).join('') : grupo([], 'Sem plano de ação.')) + '</main>');
    }).catch(function (e) { erroTela(e, base()); });
  };

  /* ---------- Bloco: itens com nota ---------- */
  var TAG = { 'Conforme': 'ok', 'Não conforme': 'bad', 'Exige melhorias': 'warn', 'N/A': 'mut' };
  T.dbloco = function (p) {
    var vid = p[0], bid = p[1], volta = '/dvisita/' + vid;
    render('<main>' + topo('Bloco', volta) + '<div class="sk"></div><div class="sk"></div></main>');
    carregarVisita(vid).then(function (r) {
      var b = r.blocos.filter(function (x) { return x.id === bid; })[0] || { nome: 'Bloco', nota: null }, its = (r.itens || []).filter(function (i) { return i.bloco === bid; });
      S.ditens = its;
      var rel = its.slice().map(function (i, ix) { i._ix = ix; return i; });
      var ordem = { 'Não conforme': 0, 'Exige melhorias': 1, 'Conforme': 2, 'N/A': 3 };
      rel.sort(function (a, b2) { return (ordem[a.resposta] - ordem[b2.resposta]) || (a._ix - b2._ix); });
      render('<main>' + topo(b.nome, volta) +
        '<div class="hero"><div class="topl"><div><div class="rot">' + esc(r.visita.unidade) + '</div><div class="num nota ' + cc(b.classificacao) + '" style="text-align:left">' + fmtNota(b.nota) + '</div><div class="cls nota ' + cc(b.classificacao) + '" style="text-align:left;font-size:13px">' + esc(b.classificacao || '') + '</div></div><div class="lado"><b>' + dataBR(r.visita.data) + '</b>' + b.nc + ' não conforme · ' + b.em + ' exige melhorias</div></div>' + faixaHtml(b.nota) + '</div>' +
        '<h2>Itens, fora do padrão primeiro</h2>' + grupo(rel.map(function (i) {
          return '<button class="item-lista" data-act="dir-item" data-i="' + i._ix + '"><div><div><b>' + esc(i.codigo) + '</b> ' + esc(i.descricao) + '</div><div class="peq" style="margin-top:4px"><span class="tag ' + (TAG[i.resposta] || 'mut') + '">' + esc(i.resposta) + '</span>' + (i.obs ? ' <span class="mut">' + esc(String(i.obs).slice(0, 80)) + (String(i.obs).length > 80 ? '…' : '') + '</span>' : '') + '</div></div><div class="nota">' + (i.nota === null ? '<span class="mut">N/A</span>' : fmtNota(i.nota)) + '</div></button>';
        }), 'Sem itens registrados.') + '</main>');
    }).catch(function (e) { erroTela(e, volta); });
  };
  AC['dir-item'] = function (el) {
    var ix = Number(el.dataset.i), i = (S.ditens || [])[ix]; if (!i) return;
    var ant = ix > 0, prox = ix < S.ditens.length - 1;
    modal('<h3>' + esc(i.codigo) + '</h3><p><b>' + esc(i.descricao) + '</b></p><p><span class="tag ' + (TAG[i.resposta] || 'mut') + '">' + esc(i.resposta) + '</span> &nbsp; Nota do item: <b>' + (i.nota === null ? 'N/A (fora do cálculo)' : fmtNota(i.nota)) + '</b> · peso ' + esc(i.peso) + '</p>' +
      (i.obs ? '<div class="card"><b>Observação</b><div>' + esc(i.obs) + '</div></div>' : '<p class="mut">Sem observação.</p>') + (i.motivo ? '<p class="mut">Motivo do N/A: ' + esc(i.motivo) + '</p>' : '') + (Number(i.fotos) ? '<p class="mut">' + i.fotos + ' foto(s) no relatório em PDF e na pasta do Drive.</p>' : '') +
      '<div class="linha"><button class="btn sec" data-act="dir-item" data-i="' + (ix - 1) + '"' + (ant ? '' : ' disabled') + '>Anterior</button><button class="btn sec" data-act="dir-item" data-i="' + (ix + 1) + '"' + (prox ? '' : ' disabled') + '>Próximo</button></div><button class="btn grande" data-act="fechar">Fechar</button>');
  };
})();
