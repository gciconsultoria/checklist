/* Visão do diretor (Master/dev): panorama da rede e aprofundamento posto → visita → bloco → item */
(function () {
  'use strict';
  var A = window.App, T = A.TELAS, AC = A.ACOES, S = A.S, esc = A.esc, topo = A.topo, render = A.render, toast = A.toast, modal = A.modal;
  var fmtNota = A.fmtNota, dataBR = A.dataBR, cc = A.corClasse;
  var F = { reg: 'todas', cls: 'todos', per: '', pend: false, ord: 'pior', q: '', vis: 'op', bloco: 'geral' };
  var CLS = [['todos', 'Todos'], ['Padrão', 'Padrão'], ['Boa operação', 'Boa operação'], ['Atenção', 'Atenção'], ['Correção necessária', 'Correção'], ['Crítico', 'Crítico'], ['sem', 'Sem visita']];
  var MES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
  var GN = { op: 'Operação', 'var': 'Varejo' };

  function erroTela(e, voltar) { render('<main>' + topo('Painel', voltar) + '<p class="erro">' + (e.offline ? 'Conecte-se à internet para ver esta tela.' : esc(e.erro || 'Erro')) + '</p></main>'); }
  function base() { return S.dirBase || '/'; }
  function carregar(forcar) {
    if (S.visao && !forcar && Date.now() - S.visao.em < 120000) return Promise.resolve(S.visao.d);
    return Core.chamar('visaoRede', {}).then(function (d) { S.visao = { d: d, em: Date.now() }; return d; });
  }
  function navBar(voltar) {
    return '<div class="navdir"><button class="btn sec" data-act="ir" data-h="' + esc(voltar) + '">‹ Voltar</button><button class="btn sec" data-act="ir" data-h="/">⌂ Início</button></div>';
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

  /* ---------- Painel (master/dev na tela inicial; gerentes em /visao) ---------- */
  function iniciar() { if (!F.per) F.per = mesAtual(); }
  A.homeDiretor = function () {
    var b = S.boot, drive = b.rede && b.rede.pastaDriveUrl; S.dirBase = '/'; iniciar();
    render('<main>' + topo(b.sistema.nome) + '<h2>Olá, ' + esc(b.user.nome) + '</h2>' +
      (drive ? '<a class="btn grande bloco drive" target="_blank" rel="noopener" href="' + esc(drive) + '">📁 Abrir pasta da rede no Drive<small>todas as auditorias, por posto</small></a>' : '') +
      '<button class="btn sec grande bloco" data-act="ir" data-h="/fotos">🖼 Fotos do Varejo (antes e depois)</button>' +
      '<div id="dir-corpo"><p class="mut">Carregando visão da rede…</p></div>' +
      '<div class="linha-atalhos"><button class="btn sec" data-act="ir" data-h="/painel">Painel do mês</button><button class="btn sec" data-act="ir" data-h="/pendencias">Pendências (' + b.pendencias.length + ')</button><button class="btn sec" data-act="ir" data-h="/admin">Cadastros</button></div></main>');
    carregar(true).then(pintar).catch(falhaCorpo);
  };
  T.regional = function () {
    var b = S.boot; S.dirBase = '/regional'; iniciar();
    var titulo = b.user.cargo === 'Gerente de Varejo' ? 'Painel do Varejo' : 'Minha regional';
    render('<main>' + topo(titulo, '/') + '<div class="navdir"><button class="btn sec" data-act="ir" data-h="/">⌂ Início</button><button class="btn sec" data-act="ir" data-h="/fotos">🖼 Fotos do Varejo</button></div><div id="dir-corpo"><p class="mut">Carregando…</p></div></main>');
    carregar(true).then(pintar).catch(falhaCorpo);
  };
  function falhaCorpo(e) { var c = document.getElementById('dir-corpo'); if (c) c.innerHTML = '<p class="erro">' + (e.offline ? 'Sem conexão. Esta tela precisa de internet.' : esc(e.erro)) + '</p>'; }

  function pintar(d) {
    var el = document.getElementById('dir-corpo'); if (!el) return;
    var master = S.boot.user.papel === 'master' || S.boot.user.papel === 'dev';
    if (d.grupos.indexOf(F.vis) < 0) F.vis = d.grupos[0];
    var regs = []; d.unidades.forEach(function (u) { if (regs.indexOf(u.regional) < 0) regs.push(u.regional); }); regs.sort();
    if (F.reg !== 'todas' && regs.indexOf(F.reg) < 0) F.reg = 'todas';
    var blocos = blocosDoGrupo(d, F.vis); if (F.bloco !== 'geral' && blocos.indexOf(F.bloco) < 0) F.bloco = 'geral';
    var perOk = opcoesPer(d).some(function (o) { return o[0] === F.per; }); if (!perOk) F.per = mesAtual();
    /* postos que passam nos filtros de escopo (regional e busca) e nos de resultado (faixa, pendência) */
    function escopo(u) { return (F.reg === 'todas' || u.regional === F.reg) && (!F.q || u.nome.toLowerCase().indexOf(F.q.toLowerCase()) >= 0); }
    var rsAtual = d.unidades.filter(escopo).map(function (u) { return resumoPosto(u, F.vis, F.bloco); });
    var lista = rsAtual.filter(function (r) {
      if (F.cls !== 'todos' && (F.cls === 'sem' ? !!r.ult : r.cls !== F.cls)) return false;
      if (F.pend && !r.pend) return false; return true;
    });
    var escopoTxt = F.reg !== 'todas' ? 'regional' : lista.length === 1 ? 'posto' : 'rede';
    var nomeMedia = escopoTxt === 'regional' ? 'Média regional' : escopoTxt === 'posto' ? 'Média do posto' : 'Média da rede';
    function kpiMedia(g, bl) {
      var rs = (g === F.vis ? lista : d.unidades.filter(escopo).map(function (u) { return resumoPosto(u, g, 'geral'); }).filter(function (r) {
        if (F.cls !== 'todos' && (F.cls === 'sem' ? !!r.ult : r.cls !== F.cls)) return false; if (F.pend && !r.pend) return false; return true; }));
      var m = media(rs), sub = GN[g] + (g === F.vis && F.bloco !== 'geral' ? ' · ' + F.bloco : '');
      return '<div class="kpi ' + (g === F.vis ? 'sel' : '') + '"><b>' + fmtNota(m) + '</b><span>' + nomeMedia + '</span><em>' + esc(sub) + '</em></div>';
    }
    var crit = lista.filter(function (r) { return r.cls === 'Crítico' || r.cls === 'Correção necessária'; }).length;
    var pend = lista.reduce(function (s, r) { return s + r.pend; }, 0), sem = lista.filter(function (r) { return !r.ult; }).length;
    var kpis = '<div class="kpis">' + (master ? kpiMedia('op') + kpiMedia('var') : kpiMedia(F.vis)) +
      '<div class="kpi"><b>' + lista.length + (lista.length !== d.unidades.length ? '<small> de ' + d.unidades.length + '</small>' : '') + '</b><span>postos</span></div>' +
      '<div class="kpi ' + (crit ? 'bad' : '') + '"><b>' + crit + '</b><span>críticos / correção</span></div>' +
      '<div class="kpi ' + (pend ? 'warn' : '') + '"><b>' + pend + '</b><span>pendências abertas</span></div>' +
      '<div class="kpi"><b>' + sem + '</b><span>sem visita no período</span></div></div>';
    lista.sort(function (a, b) {
      if (F.ord === 'nome') return a.un.nome.localeCompare(b.un.nome);
      if (F.ord === 'antiga') return (a.ult ? a.ult.data : '0').localeCompare(b.ult ? b.ult.data : '0');
      var na = a.nota !== null ? a.nota : (F.ord === 'melhor' ? -1 : 999), nb = b.nota !== null ? b.nota : (F.ord === 'melhor' ? -1 : 999);
      return F.ord === 'melhor' ? nb - na : na - nb;
    });
    var chip = function (k, v, rot, on) { return '<button class="chipf ' + (k === 'reg' ? 'reg ' : '') + (on ? 'on' : '') + '" data-act="dir-f" data-k="' + k + '" data-v="' + esc(v) + '">' + esc(rot) + '</button>'; };
    el.innerHTML = kpis + '<div class="filtros">' +
      (d.grupos.length > 1 ? '<div class="chips-f seg">' + d.grupos.map(function (g) { return chip('vis', g, 'Checklist ' + GN[g], F.vis === g); }).join('') + '</div>' : '') +
      (regs.length > 1 ? '<div class="chips-f">' + chip('reg', 'todas', 'Rede toda', F.reg === 'todas') + regs.map(function (r) { return chip('reg', r, r, F.reg === r); }).join('') + '</div>' : '') +
      '<div class="rot">Bloco</div><div class="chips-f">' + chip('bloco', 'geral', 'Nota geral', F.bloco === 'geral') + blocos.map(function (n) { return chip('bloco', n, n, F.bloco === n); }).join('') + '</div>' +
      '<input id="dir-q" type="search" placeholder="Buscar posto" value="' + esc(F.q) + '"><div class="chips-f">' + CLS.map(function (c) { return chip('cls', c[0], c[1], F.cls === c[0]); }).join('') + '</div>' +
      '<div class="linha"><select id="dir-per">' + opcoesPer(d).map(function (p) { return '<option value="' + p[0] + '"' + (F.per === p[0] ? ' selected' : '') + '>' + esc(p[1]) + '</option>'; }).join('') + '</select><select id="dir-ord">' + [['pior', 'Pior nota primeiro'], ['melhor', 'Melhor nota primeiro'], ['antiga', 'Visita mais antiga'], ['nome', 'Nome']].map(function (p) { return '<option value="' + p[0] + '"' + (F.ord === p[0] ? ' selected' : '') + '>' + p[1] + '</option>'; }).join('') + '</select></div>' +
      '<label class="chk"><input type="checkbox" id="dir-pend"' + (F.pend ? ' checked' : '') + '> Só postos com pendências abertas</label></div>' +
      '<h2>Postos (' + lista.length + ') · ' + (F.bloco === 'geral' ? 'nota geral' : esc(F.bloco)) + ' · ' + rotuloPer() + '</h2>' +
      (lista.length ? lista.map(function (r) {
        return '<button class="item-lista" data-act="ir" data-h="/dposto/' + esc(r.un.id) + '"><div><b>' + esc(r.un.nome) + '</b><div class="mut peq">' + (r.ult ? 'Última visita ' + dataBR(r.ult.data) + ' · ' + esc(r.ult.tipo) : 'Sem visita' + (F.bloco !== 'geral' ? ' com este bloco' : '') + ' no período') + ' · ' + r.vs.length + ' visita(s)</div>' + (r.pend ? '<div class="peq" style="color:#b7791f"><b>' + r.pend + ' pendência(s) aberta(s)</b></div>' : '') + '</div><div class="nota ' + cc(r.cls) + '">' + (r.ult ? fmtNota(r.nota) + '<small>' + esc(nomeCls(r.cls)) + '</small>' : '–') + '</div></button>';
      }).join('') : '<p class="mut">Nenhum posto com esses filtros.</p>');
    var q = document.getElementById('dir-q'); q.addEventListener('input', function () { F.q = q.value; clearTimeout(pintar.t); pintar.t = setTimeout(function () { pintar(d); var n = document.getElementById('dir-q'); n.focus(); n.setSelectionRange(n.value.length, n.value.length); }, 250); });
    document.getElementById('dir-per').addEventListener('change', function (e) { F.per = e.target.value; pintar(d); });
    document.getElementById('dir-ord').addEventListener('change', function (e) { F.ord = e.target.value; pintar(d); });
    document.getElementById('dir-pend').addEventListener('change', function (e) { F.pend = e.target.checked; pintar(d); });
  }
  AC['dir-f'] = function (el) { F[el.dataset.k] = el.dataset.v; if (el.dataset.k === 'vis') F.bloco = 'geral'; if (S.visao) pintar(S.visao.d); };

  /* ---------- Posto: todas as visitas ---------- */
  T.dposto = function (p) {
    var id = p[0]; var bs = base(); render('<main>' + topo('Posto', bs) + navBar(bs) + '<p class="mut">Carregando…</p></main>');
    carregar().then(function (d) {
      var un = d.unidades.filter(function (u) { return u.id === id; })[0]; if (!un) return erroTela({ erro: 'Posto não encontrado.' }, bs);
      var vsG = un.visitas.filter(function (v) { return v.g === F.vis; }); un = Object.assign({}, un, { visitas: vsG });
      var comNota = un.visitas.filter(function (v) { return v.nota !== null; });
      var media = comNota.length ? comNota.reduce(function (s, v) { return s + v.nota; }, 0) / comNota.length : null;
      render('<main>' + topo(un.nome, bs) + navBar(bs) +
        '<div class="kpis"><div class="kpi"><b>' + un.visitas.length + '</b><span>visitas</span></div><div class="kpi"><b>' + fmtNota(comNota[0] ? comNota[0].nota : null) + '</b><span>última nota</span></div><div class="kpi"><b>' + fmtNota(media) + '</b><span>média</span></div><div class="kpi ' + (un.pendenciasAbertas ? 'warn' : '') + '"><b>' + un.pendenciasAbertas + '</b><span>pendências</span></div></div>' +
        '<h2>Visitas · ' + GN[F.vis] + '</h2>' + (un.visitas.length ? un.visitas.map(function (v) {
          return '<button class="item-lista" data-act="ir" data-h="/dvisita/' + esc(v.visitaId) + '"><div><b>' + dataBR(v.data) + '</b><div class="mut peq">' + esc(v.tipo) + ' · ' + esc(v.cargo) + ' · ' + esc(v.usuario) + '</div></div><div class="nota ' + cc(v.classificacao) + '">' + fmtNota(v.nota) + '<small>' + esc(nomeCls(v.classificacao)) + '</small></div></button>';
        }).join('') : '<p class="mut">Nenhuma visita registrada neste posto.</p>') + '</main>');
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
    var id = p[0]; render('<main>' + topo('Visita', base()) + navBar(base()) + '<p class="mut">Carregando…</p></main>');
    Promise.all([carregar(), carregarVisita(id)]).then(function (x) {
      var r = x[1], vv = r.visita, un = postoDe(id), volta = un ? '/dposto/' + un.id : base();
      var ordenados = r.blocos.slice().sort(function (a, b) { return (a.nota === null ? 999 : a.nota) - (b.nota === null ? 999 : b.nota); });
      render('<main>' + topo(vv.unidade, volta) + navBar(volta) +
        '<div class="resumo"><div class="nota grande ' + cc(vv.classificacao) + '">' + fmtNota(vv.nota) + '<small>' + esc(vv.classificacao) + '</small></div><div><b>' + esc(vv.tipo) + ' · ' + esc(vv.cargo) + '</b><div class="mut peq">' + dataBR(vv.data) + ' · ' + esc(vv.usuario) + '</div><div class="peq">Aceite do gerente: <b>' + (vv.aceite === 'Aceito' ? 'registrado' : 'pendente') + '</b></div></div></div>' +
        '<button class="btn sec bloco" data-act="abrir-pdf" data-id="' + esc(vv.visitaId) + '">Abrir relatório em PDF</button>' +
        '<h2>Blocos (pior nota primeiro)</h2>' + ordenados.map(function (b) {
          return '<button class="item-lista" data-act="ir" data-h="/dbloco/' + esc(id) + '/' + esc(b.id) + '"><div><b>' + esc(b.nome) + '</b><div class="mut peq">' + b.nc + ' não conforme · ' + b.em + ' exige melhorias</div></div><div class="nota ' + cc(b.classificacao) + '">' + fmtNota(b.nota) + '</div></button>';
        }).join('') +
        '<h2>Plano de ação</h2>' + (r.acoes.length ? r.acoes.map(function (a) { return '<div class="card"><b>' + esc(a.bloco) + '</b><div>' + esc(a.descricao) + '</div><div class="mut peq">' + esc(a.responsavel) + ' · até ' + dataBR(a.prazo) + '</div></div>'; }).join('') : '<p class="mut">Sem plano de ação.</p>') + '</main>');
    }).catch(function (e) { erroTela(e, base()); });
  };

  /* ---------- Bloco: itens com nota ---------- */
  var TAG = { 'Conforme': 'ok', 'Não conforme': 'bad', 'Exige melhorias': 'warn', 'N/A': 'mut' };
  T.dbloco = function (p) {
    var vid = p[0], bid = p[1], volta = '/dvisita/' + vid;
    render('<main>' + topo('Bloco', volta) + navBar(volta) + '<p class="mut">Carregando…</p></main>');
    carregarVisita(vid).then(function (r) {
      var b = r.blocos.filter(function (x) { return x.id === bid; })[0] || { nome: 'Bloco', nota: null }, its = (r.itens || []).filter(function (i) { return i.bloco === bid; });
      S.ditens = its;
      var rel = its.slice().map(function (i, ix) { i._ix = ix; return i; });
      var ordem = { 'Não conforme': 0, 'Exige melhorias': 1, 'Conforme': 2, 'N/A': 3 };
      rel.sort(function (a, b2) { return (ordem[a.resposta] - ordem[b2.resposta]) || (a._ix - b2._ix); });
      render('<main>' + topo(b.nome, volta) + navBar(volta) +
        '<div class="resumo"><div class="nota grande ' + cc(b.classificacao) + '">' + fmtNota(b.nota) + '<small>' + esc(b.classificacao || '') + '</small></div><div><b>' + esc(r.visita.unidade) + '</b><div class="mut peq">' + dataBR(r.visita.data) + ' · ' + b.nc + ' NC · ' + b.em + ' EM</div></div></div>' +
        '<h2>Itens (fora do padrão primeiro)</h2>' + (rel.length ? rel.map(function (i) {
          return '<button class="item-lista" data-act="dir-item" data-i="' + i._ix + '"><div><b>' + esc(i.codigo) + '</b> ' + esc(i.descricao) + '<div class="peq"><span class="tag ' + (TAG[i.resposta] || 'mut') + '">' + esc(i.resposta) + '</span>' + (i.obs ? ' <span class="mut">' + esc(String(i.obs).slice(0, 80)) + (String(i.obs).length > 80 ? '…' : '') + '</span>' : '') + '</div></div><div class="nota">' + (i.nota === null ? 'N/A' : fmtNota(i.nota)) + '</div></button>';
        }).join('') : '<p class="mut">Sem itens registrados.</p>') + '</main>');
    }).catch(function (e) { erroTela(e, volta); });
  };
  AC['dir-item'] = function (el) {
    var ix = Number(el.dataset.i), i = (S.ditens || [])[ix]; if (!i) return;
    var ant = ix > 0, prox = ix < S.ditens.length - 1;
    modal('<h3>' + esc(i.codigo) + '</h3><p><b>' + esc(i.descricao) + '</b></p><p><span class="tag ' + (TAG[i.resposta] || 'mut') + '">' + esc(i.resposta) + '</span> &nbsp; Nota do item: <b>' + (i.nota === null ? 'N/A (fora do cálculo)' : fmtNota(i.nota)) + '</b> · peso ' + esc(i.peso) + '</p>' +
      (i.obs ? '<div class="card"><b>Observação</b><div>' + esc(i.obs) + '</div></div>' : '<p class="mut">Sem observação.</p>') + (i.motivo ? '<p class="mut">Motivo do N/A: ' + esc(i.motivo) + '</p>' : '') + (Number(i.fotos) ? '<p class="mut">' + i.fotos + ' foto(s) no relatório em PDF e na pasta do Drive.</p>' : '') +
      '<div class="linha"><button class="btn sec" data-act="dir-item" data-i="' + (ix - 1) + '"' + (ant ? '' : ' disabled') + '>‹ Anterior</button><button class="btn sec" data-act="dir-item" data-i="' + (ix + 1) + '"' + (prox ? '' : ' disabled') + '>Próximo ›</button></div><button class="btn grande" data-act="fechar">Fechar</button>');
  };
})();
