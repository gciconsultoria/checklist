/* Administração: painel, cadastros, personalização (master da rede) e modelo geral (desenvolvedor) */
(function () {
  'use strict';
  var A = window.App, T = A.TELAS, AC = A.ACOES, S = A.S, esc = A.esc, topo = A.topo, render = A.render, toast = A.toast, modal = A.modal, fechar = A.fechar, ic = A.ic, grupo = A.grupo, nav = A.nav;
  function $(s, r) { return (r || document).querySelector(s); }
  function $$(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }
  var CARGOS = ['Gerente de Área', 'Gerente de Varejo', 'Supervisor', 'Gerente de Unidade', 'Master'];
  var SN = ['Sim', 'Não'];
  var ENUM = { Ativo: SN, Ativa: SN, Pontua: SN, ExigeFotoSeNC: SN, Resumida: SN, FormatoLista: ['rodovia', 'urbano', 'misto'] };
  var LONGOS = { Glossario: 1, Criterio: 1, Descricao: 1, Escopo: 1, MotivosNA: 1, EmailsCopia: 1, Atributos: 1, Texto: 1, Valor: 1 };
  var AJUDA = {
    FaixaPadrao: 'Nota mínima para "Padrão" (ex.: 90)', FaixaBoa: 'Nota mínima para "Boa operação" (opcional, entre Padrão e Atenção; ex.: 80)', FaixaAtencao: 'Nota mínima para "Atenção" (ex.: 75)', FaixaCorrecao: 'Nota mínima para "Correção necessária" (ex.: 60). Abaixo disso é "Crítico"',
    ValorExige: 'Valor de "Exige melhorias" no cálculo (0 a 1). Padrão 0,5', MotivosNA: 'Um motivo por linha. Aparecem nas respostas N/A', EmailsCopia: 'E-mails que recebem todo relatório da rede (separe por vírgula)',
    DiasAvisoFimMes: 'Quantos dias antes do fim do mês o aviso começa (ex.: 5)', MinCompletasMes: 'Visitas completas mínimas por unidade no mês (ex.: 1)', Atributos: 'O que a unidade TEM, separado por ";" (ex.: food;cigarro;automotivo;trocaoleo)',
    AtributoDependente: 'Se preenchido (ex.: food), o bloco vira N/A automático nas unidades que não têm esse atributo', RegraConversaoPct: 'Sempre em % (ex.: 25)', RaioMetros: 'Raio de geolocalização da visita (ex.: 300)',
    SuperiorEmail: 'E-mail(s) que recebem o relatório das visitas deste usuário', Peso: 'Peso do item/bloco na nota', Resumida: 'Entra na visita resumida?', RedeID: 'Código da rede (vazio no modelo geral)', Escopo: 'Descrição do escopo da rede'
  };
  var OBRIG_UNIDADE = { Endereco: 1, Latitude: 1, Longitude: 1, GerenteNome: 1, GerenteEmail: 1 };
  var NOMES = { Redes: 'Rede (parâmetros)', Unidades: 'Unidades (postos)', Usuarios: 'Usuários e acessos', UsuarioUnidades: 'Vínculo usuário × unidade', Blocos: 'Blocos do checklist', Itens: 'Itens do checklist', PersonalItens: 'Personalização de itens', PersonalBlocos: 'Personalização de blocos', Config: 'Configuração do sistema' };
  var PODE_EXCLUIR = { PersonalItens: 1, PersonalBlocos: 1, UsuarioUnidades: 1, Itens: 1, Blocos: 1 };

  function papel() { return S.boot.user.papel; }
  function erro(e) { toast(e.offline ? 'Sem conexão. Esta tela precisa de internet.' : (e.erro || 'Erro'), 'erro'); }

  /* ---------- menu ---------- */
  T.admin = function () {
    var dev = papel() === 'dev';
    var itens = [['personalizar', 'Personalizar checklist', 'Pesos por item e bloco, itens ativos, o que entra na visita resumida'], ['t/Unidades', NOMES.Unidades, 'Endereço, coordenadas, gerente e atributos de cada posto'], ['t/Usuarios', NOMES.Usuarios, 'Cadastro, cargo, superior, PIN e unidades de cada pessoa'], ['t/Redes', NOMES.Redes, 'Faixas de classificação, valor do "Exige melhorias", motivos de N/A, e-mails, escopo'], ['t/Itens', 'Itens próprios da rede', 'Adicione itens que só a sua rede usa']];
    if (dev) itens = itens.concat([['t/Blocos', NOMES.Blocos + ' (modelo geral)', 'Estrutura do checklist de cada cargo'], ['t/Itens', NOMES.Itens + ' (modelo geral)', 'Itens, pesos padrão e critérios'], ['t/PersonalItens', NOMES.PersonalItens, 'Tabela bruta'], ['t/PersonalBlocos', NOMES.PersonalBlocos, 'Tabela bruta'], ['t/UsuarioUnidades', NOMES.UsuarioUnidades, 'Tabela bruta'], ['t/Config', NOMES.Config, 'Nome do sistema, endereço do app, versão do checklist, e-mail do desenvolvedor']]);
    render('<main>' + topo(dev ? 'Cadastros (desenvolvedor)' : 'Cadastros e personalização') + grupo(itens.map(function (i) { return '<button class="item-lista" data-act="ir" data-h="/' + i[0] + '"><div><b>' + esc(i[1]) + '</b><div class="mut peq">' + esc(i[2]) + '</div></div>' + ic('seta','seta') + '</button>'; })) + '</main>' + nav('/admin'));
  };

  /* ---------- tabela genérica ---------- */
  var cache = {};
  function carregar(tabela) { return Core.chamar('adminList', { tabela: tabela }).then(function (r) { cache[tabela] = r; return r; }); }

  T.t = function (p) {
    var tabela = p[0];
    render('<main>' + topo(NOMES[tabela] || tabela, '/admin') + '<p class="mut">Carregando…</p></main>');
    carregar(tabela).then(function (r) { listar(r, ''); }).catch(function (e) { render('<main>' + topo(NOMES[tabela] || tabela, '/admin') + '<p class="erro">' + (e.offline ? 'Esta tela precisa de internet.' : esc(e.erro)) + '</p></main>'); });
  };
  function titulo(tabela, l) {
    var k = { Unidades: 'Nome', Usuarios: 'Nome', Redes: 'Nome', Blocos: 'Nome', Itens: 'Codigo', Config: 'Chave' }[tabela];
    return k ? (l[k] || l[Object.keys(l)[0]]) : Object.keys(l).slice(0, 2).map(function (c) { return l[c]; }).join(' · ');
  }
  function listar(r, filtro) {
    var tabela = r.tabela, f = String(filtro || '').toLowerCase();
    var linhas = r.linhas.filter(function (l) { return !f || JSON.stringify(l).toLowerCase().indexOf(f) >= 0; });
    var o = '<main>' + topo(NOMES[tabela] || tabela, '/admin') + '<div class="linha"><input id="tb-busca" placeholder="Buscar…" value="' + esc(filtro) + '"><button class="btn" data-act="tb-novo" data-t="' + tabela + '">' + ic('mais') + 'Novo</button></div><div class="linha"><button class="btn sec" data-act="tb-importar" data-t="' + tabela + '">Importar planilha (colar)</button></div>';
    o += '<p class="mut peq">' + linhas.length + ' registro(s)</p>';
    linhas.slice(0, 300).forEach(function (l, idx) {
      var sub = r.cols.filter(function (c) { return r.key.indexOf(c) < 0 && c !== 'Descricao' && l[c] !== '' && l[c] !== undefined; }).slice(0, 4).map(function (c) { return esc(c) + ': ' + esc(String(l[c]).substr(0, 40)); }).join(' · ');
      var incompleto = tabela === 'Unidades' && (!l.Endereco || l.Latitude === '' || l.Longitude === '' || !l.GerenteEmail);
      o += '<button class="item-lista" data-act="tb-editar" data-t="' + tabela + '" data-i="' + r.linhas.indexOf(l) + '"><div><b>' + esc(titulo(tabela, l)) + '</b> ' + (incompleto ? '<span class="tag warn">cadastro incompleto</span>' : '') + (tabela === 'Itens' ? ' <span class="mut peq">' + esc(String(l.Descricao || '').substr(0, 70)) + '</span>' : '') + '<div class="mut peq">' + sub + '</div></div>' + ic('seta','seta') + '</button>';
    });
    render(o + '</main>', function () { $('#tb-busca').addEventListener('input', function (e) { var pos = e.target.value; listar(r, pos); var b = $('#tb-busca'); b.focus(); b.setSelectionRange(pos.length, pos.length); }); });
  }

  function campoHtml(tabela, col, val, novo, r) {
    var master = papel() === 'master';
    var obr = (tabela === 'Unidades' && OBRIG_UNIDADE[col]) ? ' *' : '';
    var ajuda = AJUDA[col] ? '<small>' + esc(AJUDA[col]) + '</small>' : '';
    var ro = r.key.indexOf(col) >= 0 && !novo ? ' readonly' : '';
    if (col === 'RedeID' && master) return '<input type="hidden" data-f="RedeID" value="' + esc(S.boot.user.redeId) + '">';
    if (tabela === 'Usuarios' && col === 'PinTrocar') return '';
    if (col === 'PastaDriveId') return '<input type="hidden" data-f="PastaDriveId" value="' + esc(val) + '">';
    var lab = '<label>' + esc(col) + obr + ajuda;
    if (ENUM[col]) return lab + '<select data-f="' + col + '">' + (val === '' ? '<option value=""></option>' : '') + ENUM[col].map(function (v) { return '<option' + (String(val) === v ? ' selected' : '') + '>' + v + '</option>'; }).join('') + '</select></label>';
    if (col === 'Cargo' && tabela === 'Usuarios') return lab + '<input data-f="Cargo" list="dl-cargos" value="' + esc(val) + '"' + ro + '><datalist id="dl-cargos">' + CARGOS.concat(papel() === 'dev' ? ['Desenvolvedor'] : []).map(function (c) { return '<option>' + c + '</option>'; }).join('') + '</datalist></label>';
    if (col === 'Cargo') return lab + '<input data-f="Cargo" list="dl-cargos2" value="' + esc(val) + '"><datalist id="dl-cargos2">' + CARGOS.map(function (c) { return '<option>' + c + '</option>'; }).join('') + '</datalist></label>';
    if (col === 'Formato') return lab + '<input data-f="Formato" list="dl-fmt" value="' + esc(val) + '"><datalist id="dl-fmt">' + ENUM.FormatoLista.map(function (c) { return '<option>' + c + '</option>'; }).join('') + '</datalist></label>';
    if (LONGOS[col]) return lab + '<textarea rows="3" data-f="' + col + '"' + ro + '>' + esc(val) + '</textarea></label>';
    return lab + '<input data-f="' + col + '" value="' + esc(val) + '"' + ro + (/Email/.test(col) ? ' type="email"' : '') + '></label>';
  }

  var editando = null;
  function abrirForm(tabela, idx) {
    var r = cache[tabela], novo = idx === '', l = novo ? {} : r.linhas[Number(idx)];
    editando = { tabela: tabela, idx: idx, original: l };
    var o = '<h3>' + (novo ? 'Novo registro' : 'Editar') + ' · ' + esc(NOMES[tabela] || tabela) + '</h3><form id="frm">';
    r.cols.forEach(function (c) { o += campoHtml(tabela, c, l[c] === undefined ? '' : l[c], novo, r); });
    if (tabela === 'Usuarios') o += '<div id="un-vinc"><p class="mut peq">Carregando unidades…</p></div>';
    o += '</form><p class="erro" id="frm-e"></p><div class="linha">' + (!novo && PODE_EXCLUIR[tabela] ? '<button class="btn sec" data-act="tb-excluir">Excluir</button>' : '') + '<button class="btn sec" data-act="fechar">Cancelar</button><button class="btn" data-act="tb-salvar">Salvar</button></div>';
    if (tabela === 'Usuarios' && !novo) o += '<button class="btn sec bloco" data-act="tb-pin" data-e="' + esc(l.Email) + '">Gerar novo PIN</button>';
    modal(o);
    if (tabela === 'Usuarios') {
      Promise.all([Core.chamar('adminList', { tabela: 'Unidades' }), Core.chamar('adminList', { tabela: 'UsuarioUnidades' })]).then(function (rs) {
        var meus = rs[1].linhas.filter(function (x) { return String(x.Email).toLowerCase() === String(l.Email || '').toLowerCase(); }).map(function (x) { return String(x.UnidadeID); });
        editando.vinculosAntes = meus;
        $('#un-vinc').innerHTML = '<b>Unidades que este usuário acessa</b><small>Visitantes e gerentes de unidade só enxergam as unidades marcadas.</small>' + rs[0].linhas.map(function (u) { return '<label class="chk"><input type="checkbox" data-un="' + esc(u.UnidadeID) + '"' + (meus.indexOf(String(u.UnidadeID)) >= 0 ? ' checked' : '') + '> ' + esc(u.Nome) + '</label>'; }).join('');
      }).catch(function () { $('#un-vinc').innerHTML = ''; });
    }
  }
  function lerForm() { var row = {}; $$('#frm [data-f]').forEach(function (el) { row[el.dataset.f] = el.value.trim(); }); return row; }

  AC['tb-novo'] = function (el) { abrirForm(el.dataset.t, ''); };
  AC['tb-editar'] = function (el) { abrirForm(el.dataset.t, el.dataset.i); };
  AC['tb-salvar'] = function () {
    var t = editando.tabela, row = lerForm();
    Core.chamar('adminSave', { tabela: t, row: row }).then(function (res) {
      var tarefas = [];
      if (t === 'Usuarios' && $('#un-vinc input')) {
        var marcados = $$('#un-vinc input[data-un]').filter(function (c) { return c.checked; }).map(function (c) { return c.dataset.un; });
        var antes = editando.vinculosAntes || [];
        marcados.filter(function (u) { return antes.indexOf(u) < 0; }).forEach(function (u) { tarefas.push(Core.chamar('adminSave', { tabela: 'UsuarioUnidades', row: { Email: row.Email, UnidadeID: u } })); });
        antes.filter(function (u) { return marcados.indexOf(u) < 0; }).forEach(function (u) { tarefas.push(Core.chamar('adminDelete', { tabela: 'UsuarioUnidades', row: { Email: row.Email, UnidadeID: u } })); });
      }
      return Promise.all(tarefas).then(function () { return res; });
    }).then(function (res) {
      fechar();
      if (res.aguardandoLiberacao) modal('<h3>Usuário cadastrado</h3><p>O acesso ainda <b>não foi enviado</b>: a rede está aguardando a liberação da GCI. O PIN é gerado e enviado no momento da liberação.</p><button class="btn" data-act="fechar">Ok</button>');
      else if (res.pin) modal('<h3>Usuário criado</h3><p>PIN inicial: <b class="pin">' + res.pin + '</b></p><p class="mut">O PIN também foi enviado por e-mail. A pessoa troca no primeiro acesso.</p><button class="btn" data-act="fechar">Ok</button>');
      else toast('Salvo.');
      return carregar(t).then(function (r) { listar(r, ''); });
    }).catch(function (e) { $('#frm-e').textContent = e.offline ? 'Sem conexão.' : (e.erro || 'Erro ao salvar.'); });
  };
  AC['tb-excluir'] = function () {
    var t = editando.tabela, l = editando.original, r = cache[t], row = {};
    r.key.forEach(function (k) { row[k] = l[k]; });
    Core.chamar('adminDelete', { tabela: t, row: row }).then(function () { fechar(); toast('Excluído.'); return carregar(t).then(function (x) { listar(x, ''); }); }).catch(function (e) { $('#frm-e').textContent = e.erro || 'Sem conexão.'; });
  };
  AC['tb-pin'] = function (el) {
    Core.chamar('adminResetPin', { email: el.dataset.e }).then(function (r) { if (r.aguardandoLiberacao) return modal('<h3>Aguardando liberação</h3><p>A rede ainda não foi liberada. O PIN será enviado na liberação.</p><button class="btn" data-act="fechar">Ok</button>'); modal('<h3>Novo PIN</h3><p><b class="pin">' + r.pin + '</b></p><p class="mut">Enviado também por e-mail ao usuário.</p><button class="btn" data-act="fechar">Ok</button>'); }).catch(erro);
  };

  /* ---------- importação por colagem (Excel/Sheets) ---------- */
  AC['tb-importar'] = function (el) {
    var t = el.dataset.t, r = cache[t];
    modal('<h3>Importar para ' + esc(NOMES[t] || t) + '</h3><p class="mut peq">Copie as linhas da planilha <b>incluindo a linha de títulos</b> e cole abaixo. Colunas aceitas: ' + esc(r.cols.join(', ')) + '. Registros com a mesma chave são atualizados.</p><textarea id="imp-txt" rows="8" placeholder="Cole aqui"></textarea><p class="erro" id="imp-e"></p><div class="linha"><button class="btn sec" data-act="fechar">Cancelar</button><button class="btn" data-act="imp-go" data-t="' + t + '">Importar</button></div>');
  };
  function parseTSV(txt) {
    var linhas = txt.replace(/\r/g, '').split('\n').filter(function (l) { return l.trim(); });
    if (linhas.length < 2) return [];
    var cab = linhas[0].split('\t').map(function (s) { return s.trim(); });
    return linhas.slice(1).map(function (l) { var c = l.split('\t'), o = {}; cab.forEach(function (h, i) { if (h && c[i] !== undefined) o[h] = c[i].trim(); }); return o; });
  }
  AC['imp-go'] = function (el) {
    var t = el.dataset.t, rows = parseTSV($('#imp-txt').value);
    if (!rows.length) { $('#imp-e').textContent = 'Cole a linha de títulos e ao menos uma linha de dados.'; return; }
    el.disabled = true; el.textContent = 'Importando…';
    var lotes = [], i; for (i = 0; i < rows.length; i += 20) lotes.push(rows.slice(i, i + 20));
    var tot = { importadas: 0, erros: [], pins: [] };
    lotes.reduce(function (p, lote) { return p.then(function () { return Core.chamar('adminImport', { tabela: t, rows: lote }).then(function (r) { tot.importadas += r.importadas; tot.erros = tot.erros.concat(r.erros); tot.pins = tot.pins.concat(r.pins); }); }); }, Promise.resolve()).then(function () {
      modal('<h3>Importação concluída</h3><p>' + tot.importadas + ' registro(s) importado(s).</p>' + (tot.erros.length ? '<p class="erro">' + tot.erros.map(esc).join('<br>') + '</p>' : '') + (tot.pins.length ? '<p>PINs gerados (também enviados por e-mail):</p><ul>' + tot.pins.map(function (p) { return '<li>' + esc(p.email) + ': <b>' + p.pin + '</b></li>'; }).join('') + '</ul>' : '') + '<button class="btn" data-act="tb-recarregar" data-t="' + t + '">Ok</button>');
    }).catch(function (e) { fechar(); erro(e); });
  };
  AC['tb-recarregar'] = function (el) { fechar(); carregar(el.dataset.t).then(function (r) { listar(r, ''); }); };

  /* ---------- personalização de pesos e itens ---------- */
  var pers = { rede: '', cargo: '' };
  T.personalizar = function () {
    render('<main>' + topo('Personalizar checklist', '/admin') + '<p class="mut">Carregando…</p></main>');
    var dev = papel() === 'dev';
    Promise.all([Core.chamar('adminList', { tabela: 'Blocos' }), Core.chamar('adminList', { tabela: 'Itens' }), Core.chamar('adminList', { tabela: 'PersonalItens' }), Core.chamar('adminList', { tabela: 'PersonalBlocos' }), dev ? Core.chamar('adminList', { tabela: 'Redes' }) : Promise.resolve(null)]).then(function (r) {
      pers.blocos = r[0].linhas; pers.itens = r[1].linhas; pers.pi = r[2].linhas; pers.pb = r[3].linhas; pers.redes = r[4] ? r[4].linhas : null;
      if (!dev) pers.rede = S.boot.user.redeId; else if (!pers.rede && pers.redes && pers.redes.length) pers.rede = String(pers.redes[0].RedeID);
      var cargos = {}; pers.blocos.forEach(function (b) { if (b.Cargo) cargos[b.Cargo] = 1; });
      pers.cargos = Object.keys(cargos); if (!pers.cargo) pers.cargo = pers.cargos[0] || '';
      desenharPers();
    }).catch(function (e) { render('<main>' + topo('Personalizar checklist', '/admin') + '<p class="erro">' + (e.offline ? 'Esta tela precisa de internet.' : esc(e.erro)) + '</p></main>'); });
  };
  function achar(lista, camp) { return lista.filter(function (x) { return Object.keys(camp).every(function (k) { return String(x[k]) === String(camp[k]); }); })[0]; }
  function desenharPers() {
    var o = '<main>' + topo('Personalizar checklist', '/admin') + '<div class="card">';
    if (pers.redes) o += '<label>Rede<select id="ps-rede">' + pers.redes.map(function (x) { return '<option value="' + esc(x.RedeID) + '"' + (String(x.RedeID) === pers.rede ? ' selected' : '') + '>' + esc(x.Nome || x.RedeID) + '</option>'; }).join('') + '</select></label>';
    o += '<label>Checklist do cargo<select id="ps-cargo">' + pers.cargos.map(function (c) { return '<option' + (c === pers.cargo ? ' selected' : '') + '>' + esc(c) + '</option>'; }).join('') + '</select></label><p class="mut peq">As alterações valem só para esta rede e são salvas automaticamente. Itens desmarcados somem do checklist da rede.</p></div>';
    var blocos = pers.blocos.filter(function (b) { return b.Cargo === pers.cargo && (!b.RedeID || String(b.RedeID) === pers.rede); }).sort(function (a, b) { return Number(a.Ordem) - Number(b.Ordem); });
    if (!blocos.length) o += '<p class="mut">Não há blocos para este cargo.</p>';
    blocos.forEach(function (b) {
      var pb = achar(pers.pb, { RedeID: pers.rede, BlocoID: b.BlocoID }) || {};
      var ativoB = (pb.Ativo !== undefined && pb.Ativo !== '' ? pb.Ativo : 'Sim') !== 'Não', pesoB = pb.Peso !== undefined && pb.Peso !== '' ? pb.Peso : 1;
      o += '<div class="card bloco-p"><div class="linha topo-b"><b>' + esc(b.Nome) + '</b></div><div class="linha"><label class="chk"><input type="checkbox" data-pb="' + esc(b.BlocoID) + '" data-c="Ativo"' + (ativoB ? ' checked' : '') + '> Bloco ativo</label><label class="peso-in">Peso do bloco<input type="number" step="0.1" min="0" data-pb="' + esc(b.BlocoID) + '" data-c="Peso" value="' + esc(pesoB) + '"></label></div>';
      pers.itens.filter(function (i) { return String(i.BlocoID) === String(b.BlocoID) && (!i.RedeID || String(i.RedeID) === pers.rede); }).sort(function (a, c) { return Number(a.Ordem) - Number(c.Ordem); }).forEach(function (i) {
        var pi = achar(pers.pi, { RedeID: pers.rede, ItemID: i.ItemID }) || {};
        var peso = pi.Peso !== undefined && pi.Peso !== '' ? pi.Peso : i.Peso;
        var ativo = (pi.Ativo !== undefined && pi.Ativo !== '' ? pi.Ativo : i.Ativo || 'Sim') !== 'Não';
        var res = (pi.Resumida !== undefined && pi.Resumida !== '' ? pi.Resumida : i.Resumida) === 'Sim';
        o += '<div class="it-p"><div><b>' + esc(i.Codigo) + '</b> ' + esc(i.Descricao) + (i.RedeID ? ' <span class="tag">da rede</span>' : '') + '</div><div class="linha"><label class="peso-in">Peso<input type="number" step="0.5" min="0" data-pi="' + esc(i.ItemID) + '" data-c="Peso" value="' + esc(peso) + '"></label><label class="chk"><input type="checkbox" data-pi="' + esc(i.ItemID) + '" data-c="Ativo"' + (ativo ? ' checked' : '') + '> Ativo</label><label class="chk"><input type="checkbox" data-pi="' + esc(i.ItemID) + '" data-c="Resumida"' + (res ? ' checked' : '') + '> Resumida</label></div></div>';
      });
      o += '</div>';
    });
    render(o + '<div id="ps-ok" class="salvo"></div></main>', function () {
      var r = $('#ps-rede'); if (r) r.addEventListener('change', function () { pers.rede = r.value; desenharPers(); });
      $('#ps-cargo').addEventListener('change', function (e) { pers.cargo = e.target.value; desenharPers(); });
    });
  }
  var timers = {};
  document.addEventListener('change', function (e) {
    var el = e.target, pi = el.dataset && el.dataset.pi, pb = el.dataset && el.dataset.pb;
    if (!pi && !pb) return;
    var card = el.closest(pi ? '.it-p' : '.bloco-p > .linha'), chave = (pi ? 'i' : 'b') + (pi || pb);
    clearTimeout(timers[chave]);
    timers[chave] = setTimeout(function () {
      var get = function (c) { var x = $('[data-' + (pi ? 'pi' : 'pb') + '="' + (pi || pb).replace(/"/g, '\\"') + '"][data-c="' + c + '"]'); return x ? (x.type === 'checkbox' ? (x.checked ? 'Sim' : 'Não') : x.value) : ''; };
      var row = pi ? { RedeID: pers.rede, ItemID: pi, Peso: get('Peso'), Ativo: get('Ativo'), Resumida: get('Resumida') } : { RedeID: pers.rede, BlocoID: pb, Peso: get('Peso'), Ativo: get('Ativo') };
      var tabela = pi ? 'PersonalItens' : 'PersonalBlocos';
      Core.chamar('adminSave', { tabela: tabela, row: row }).then(function () {
        var lista = pi ? pers.pi : pers.pb, ex = achar(lista, pi ? { RedeID: pers.rede, ItemID: pi } : { RedeID: pers.rede, BlocoID: pb });
        if (ex) Object.assign(ex, row); else lista.push(row);
        var ok = $('#ps-ok'); if (ok) { ok.textContent = 'Salvo'; setTimeout(function () { ok.textContent = ''; }, 1500); }
      }).catch(erro);
    }, 500);
  });

  /* ---------- painel de acompanhamento ---------- */
  var painelEst = { mes: '', rede: '' };
  function mesMais(m, n) { var p = m.split('-'), d = new Date(Number(p[0]), Number(p[1]) - 1 + n, 1); return d.getFullYear() + '-' + (d.getMonth() + 1 < 10 ? '0' : '') + (d.getMonth() + 1); }
  T.painel = function () {
    var dev = papel() === 'dev';
    render('<main>' + topo('Acompanhamento mensal', '/') + '<p class="mut">Carregando…</p></main>');
    var pre = dev && !painelEst.rede ? Core.chamar('adminList', { tabela: 'Redes' }).then(function (r) { painelEst.redes = r.linhas; painelEst.rede = r.linhas.length ? String(r.linhas[0].RedeID) : ''; }) : Promise.resolve();
    pre.then(function () { return Core.chamar('painel', { mes: painelEst.mes || undefined, redeId: painelEst.rede }); }).then(function (r) {
      painelEst.mes = r.mes;
      var o = '<main>' + topo('Acompanhamento mensal', '/') + '<div class="linha"><button class="btn sec" data-act="mes" data-n="-1" aria-label="Mês anterior">' + ic('voltar') + '</button><b class="centro-t">' + esc(r.mes) + '</b><button class="btn sec" data-act="mes" data-n="1" aria-label="Próximo mês">' + ic('seta') + '</button></div>';
      if (dev && painelEst.redes) o += '<label>Rede<select id="pn-rede">' + painelEst.redes.map(function (x) { return '<option value="' + esc(x.RedeID) + '"' + (String(x.RedeID) === painelEst.rede ? ' selected' : '') + '>' + esc(x.Nome) + '</option>'; }).join('') + '</select></label>';
      var falta = r.unidades.filter(function (u) { return u.completas < 1; }).length;
      o += '<div class="alerta ' + (falta ? 'forte' : 'ok') + '"><b>' + (falta ? falta + ' unidade(s) sem visita completa neste mês' : 'Todas as unidades com visita completa neste mês') + '</b></div>';
      r.unidades.forEach(function (u) {
        o += '<div class="card"><div class="linha topo-b"><b>' + esc(u.nome) + '</b><span class="nota ' + A.corClasse(u.ultimaClass) + '">' + A.fmtNota(u.ultimaNota) + '</span></div><div class="peq">' + u.completas + ' completa(s) · ' + u.resumidas + ' resumida(s) · ' + u.pendenciasAbertas + ' pendência(s) · ' + u.aceitesPendentes + ' aceite(s) pendente(s)</div><div class="mut peq">Última visita: ' + (u.ultimaData ? A.dataBR(u.ultimaData) + ' (' + esc(u.ultimaClass) + ')' : 'nenhuma') + '</div><div style="margin-top:6px">' + (u.completas < 1 ? '<span class="tag bad">sem completa no mês</span> ' : '') + (!u.cadastroCompleto ? '<span class="tag warn">cadastro incompleto</span>' : '') + '</div></div>';
      });
      render(o + '</main>', function () { var s = $('#pn-rede'); if (s) s.addEventListener('change', function () { painelEst.rede = s.value; T.painel(); }); });
    }).catch(function (e) { render('<main>' + topo('Acompanhamento mensal', '/') + '<p class="erro">' + (e.offline ? 'Esta tela precisa de internet.' : esc(e.erro)) + '</p></main>'); });
  };
  AC.mes = function (el) { painelEst.mes = mesMais(painelEst.mes, Number(el.dataset.n)); T.painel(); };

  /* ===== Liberação e envios (só desenvolvedor) ===== */
  T.liberacao = function () {
    var redeId = 'COMP';
    render('<main>' + topo('Liberação e envios', '/') + '<p class="mut">Carregando…</p></main>');
    Core.chamar('liberacaoInfo', { redeId: redeId }).then(function (r) {
      var porCargo = {}; r.usuarios.forEach(function (u) { (porCargo[u.cargo] = porCargo[u.cargo] || []).push(u); });
      var o = '<main>' + topo('Liberação e envios', '/') + '<div class="card"><b>' + esc(r.rede.nome) + '</b><p>Envio de e-mails reais: <b>' + (r.rede.envioAtivo ? 'ATIVO' : 'PAUSADO') + '</b></p><button class="btn ' + (r.rede.envioAtivo ? 'sec' : '') + '" data-act="lib-envio" data-v="' + (r.rede.envioAtivo ? '0' : '1') + '" data-r="' + esc(r.rede.id) + '">' + (r.rede.envioAtivo ? 'Pausar envios' : 'Ativar envios da rede') + '</button><p class="mut peq">Enquanto pausado, nenhum relatório, lembrete ou acesso sai para pessoas da rede.</p></div>';
      Object.keys(porCargo).forEach(function (c) {
        var pend = porCargo[c].filter(function (u) { return !u.enviadoEm; });
        o += '<h2>' + esc(c) + ' (' + porCargo[c].length + ')</h2>' + porCargo[c].map(function (u) { return '<div class="item-lista"><div><b>' + esc(u.nome) + '</b><div class="mut peq">' + esc(u.email) + '</div></div><span class="tag ' + (u.enviadoEm ? '' : 'warn') + '">' + (u.enviadoEm ? 'acesso enviado' : 'aguardando') + '</span></div>'; }).join('');
        if (c !== 'Gerente de Unidade' && pend.length) o += '<button class="btn bloco" data-act="lib-acessos" data-r="' + esc(r.rede.id) + '" data-c="' + esc(c) + '">Enviar acesso: ' + esc(c) + ' (' + pend.length + ')</button>';
      });
      render(o + '</main>');
    }).catch(function (e) { render('<main>' + topo('Liberação e envios', '/') + '<p class="erro">' + esc(e.erro || 'Sem conexão') + '</p></main>'); });
  };
  AC['lib-envio'] = function (el) {
    A.confirmar(el.dataset.v === '1' ? 'Ativar envios?' : 'Pausar envios?', el.dataset.v === '1' ? 'A partir de agora relatórios e lembretes saem para as pessoas reais da rede.' : 'Nada mais será enviado às pessoas da rede.', 'Confirmar', function () {
      Core.chamar('definirEnvio', { redeId: el.dataset.r, ativo: el.dataset.v === '1' }).then(function () { T.liberacao(); }).catch(function (e) { toast(e.erro || 'Sem conexão', 'erro'); });
    });
  };
  AC['lib-acessos'] = function (el) {
    A.confirmar('Enviar acessos?', 'Cada pessoa de "' + el.dataset.c + '" ainda sem acesso receberá agora um e-mail com e-mail de login e PIN.', 'Enviar agora', function () {
      Core.chamar('liberarAcessos', { redeId: el.dataset.r, cargos: [el.dataset.c] }).then(function (r) { toast(r.enviados.length + ' acesso(s) enviado(s).'); T.liberacao(); }).catch(function (e) { toast(e.erro || 'Sem conexão', 'erro'); });
    });
  };
})();
