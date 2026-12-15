/* App de checklist – telas do dia a dia (visitante, gerente da unidade, aceite) */
(function () {
  'use strict';
  var idb = Core.idb;
  var S = { sess: null, boot: null, online: navigator.onLine, fila: [], drafts: [], cur: null, instalar: null, urls: {} };
  var app = document.getElementById('app');
  var TELAS = {}, ACOES = {};
  window.App = { S: S, TELAS: TELAS, ACOES: ACOES };

  /* ---------- utilidades ---------- */
  function esc(s) { return String(s === undefined || s === null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
  function fmtNota(n) { return n === null || n === undefined || n === '' || isNaN(n) ? '–' : (Math.round(Number(n) * 10) / 10).toFixed(1).replace('.', ',') + '%'; }
  function corClasse(c) { return c === 'Padrão' ? 'ok' : c === 'Boa operação' ? 'good' : c === 'Atenção' ? 'warn' : c === 'Correção necessária' ? 'bad' : c === 'Crítico' ? 'crit' : 'mut'; }
  function p2(n) { return (n < 10 ? '0' : '') + n; }
  function hoje(d) { d = d || new Date(); return d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate()); }
  function hora() { var d = new Date(); return p2(d.getHours()) + ':' + p2(d.getMinutes()); }
  function dataBR(iso) { if (!iso) return ''; var p = String(iso).substr(0, 10).split('-'); return p[2] + '/' + p[1] + '/' + p[0]; }
  function maisDias(n) { var d = new Date(); d.setDate(d.getDate() + n); return hoje(d); }
  function debounce(f, ms) { var t; return function () { var a = arguments; clearTimeout(t); t = setTimeout(function () { f.apply(null, a); }, ms); }; }
  function $(s, r) { return (r || document).querySelector(s); }
  function $$(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }
  function papel() { return S.boot && S.boot.user ? S.boot.user.papel : null; }

  function toast(msg, tipo) {
    var t = document.createElement('div');
    t.className = 'toast ' + (tipo || '');
    t.textContent = msg;
    document.body.appendChild(t);
    setTimeout(function () { t.classList.add('sai'); }, 3200);
    setTimeout(function () { t.remove(); }, 3700);
  }
  function modal(html, opts) {
    fechar();
    var m = document.createElement('div');
    m.className = 'modal'; m.id = 'modal';
    m.innerHTML = '<div class="modal-box">' + html + '</div>';
    if (!(opts && opts.fixo)) m.addEventListener('click', function (e) { if (e.target === m) fechar(); });
    document.body.appendChild(m);
    return m;
  }
  function fechar() { var m = $('#modal'); if (m) m.remove(); }
  function confirmar(titulo, texto, rotuloOk, fn) {
    var m = modal('<h3>' + esc(titulo) + '</h3><p>' + esc(texto) + '</p><div class="linha"><button class="btn sec" data-act="fechar">Cancelar</button><button class="btn" id="ok-confirmar">' + esc(rotuloOk || 'Confirmar') + '</button></div>');
    $('#ok-confirmar', m).addEventListener('click', function () { fechar(); fn(); });
  }
  window.App.esc = esc; window.App.fmtNota = fmtNota; window.App.toast = toast; window.App.modal = modal; window.App.fechar = fechar;
  window.App.confirmar = confirmar; window.App.dataBR = dataBR; window.App.corClasse = corClasse; window.App.hoje = hoje;


  /* ================= MARCA (GCI por padrão; cada rede pode ter cores e logo próprias) ================= */
  var MARCA_PADRAO = { cor: '#0D2036', destaque: '#BFA146', logo: 'gci-simbolo.png', simbolo: '', rede: false };
  var MARCA = MARCA_PADRAO;
  function lum(hex) { var n = parseInt(hex.slice(1), 16), c = [n >> 16 & 255, n >> 8 & 255, n & 255].map(function (v) { v /= 255; return v <= .03928 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4); }); return .2126 * c[0] + .7152 * c[1] + .0722 * c[2]; }
  function aplicarMarca(rede) {
    var m = MARCA_PADRAO;
    if (rede && (rede.corPrimaria || rede.corDestaque || rede.logoUrl)) {
      m = { cor: rede.corPrimaria || MARCA_PADRAO.cor, destaque: rede.corDestaque || MARCA_PADRAO.destaque, logo: rede.logoUrl || '', simbolo: rede.simboloUrl || '', nome: rede.nome || '', rede: true };
    }
    MARCA = m;
    var st = document.getElementById('marca-css');
    if (!st) { st = document.createElement('style'); st.id = 'marca-css'; document.head.appendChild(st); }
    var on = lum(m.destaque) > .35 ? '#0D2036' : '#ffffff';
    var lk = lum(m.cor) > .6 ? '#222222' : m.cor;
    st.textContent = ':root{--az:' + m.cor + ';--ac:' + m.destaque + ';--onac:' + on + ';--lk:' + lk + ';--az2:' + lk + '}@media (prefers-color-scheme:dark){:root{--lk:' + m.destaque + ';--az2:' + m.destaque + '}}';
    var tc = document.querySelector('meta[name=theme-color]'); if (tc) tc.setAttribute('content', m.cor);
    
  }
  function logoTopo() { var l = MARCA.simbolo || MARCA.logo; return l ? '<img class="logo-t" src="' + esc(l) + '" alt="" />' : ''; }
  function redeLink() { var m = /[?&]rede=([A-Za-z0-9_-]+)/.exec(location.search); return m ? m[1].toUpperCase() : ''; }
  var MARCA_RODAPE = '<p class="marca centro-t">Sistema por <b>GCI</b> Consultoria Intelligence</p>';

  function render(html, depois) {
    if (S.boot) { aplicarMarca(S.boot.rede); idb.put('kv', 'marca', S.boot.rede && MARCA.rede ? S.boot.rede : null).catch(function () { }); }
    var y = window.scrollY;
    if (S.rh !== location.hash) { y = 0; S.rh = location.hash; }
    app.innerHTML = html;
    if (depois) depois();
    carregarFotos();
    window.scrollTo(0, y);
  }
  window.App.render = render;
  window.App.comprimir = function (f) { return comprimir(f); };
  window.App.sincronizar = function (x) { return sincronizar(x); };
  window.App.carregarFotos = function () { return carregarFotos(); };
  function ir(h) { if (location.hash === '#' + h) rota(); else location.hash = h; }
  window.App.ir = ir;

  function topo(titulo, voltar) {
    var chips = '';
    if (!S.online) chips += '<span class="chip off">Offline</span>';
    var pend = S.fila.length;
    if (pend) chips += '<span class="chip sync">' + pend + ' a enviar</span>';
    return '<header class="topo">' + (voltar ? '<button class="ico" data-act="voltar" data-h="' + esc(voltar) + '" aria-label="Voltar">‹</button>' : '') +
      logoTopo() + '<div class="tit">' + esc(titulo) + '</div><div class="chips">' + chips + '</div>' +
      (S.boot ? '<button class="ico" data-act="conta" aria-label="Conta">☰</button>' : '') + '</header>';
  }
  window.App.topo = topo;

  /* ---------- estado local ---------- */
  function atualizarLocal() {
    return Promise.all([idb.all('queue'), idb.all('drafts')]).then(function (r) {
      S.fila = r[0].filter(function (q) { return q.tipo !== 'foto' && q.tipo !== 'regfoto'; }); S.drafts = r[1];
    });
  }
  function salvarDraft() { if (!S.cur) return Promise.resolve(); S.cur.atualizadoEm = Date.now(); return idb.put('drafts', S.cur.id, S.cur); }
  var salvarDraftLento = debounce(salvarDraft, 350);

  /* ---------- fotos ---------- */
  function comprimir(file) {
    return new Promise(function (res, rej) {
      var img = new Image(), url = URL.createObjectURL(file);
      img.onload = function () {
        var max = 1280, w = img.width, h = img.height, k = Math.min(1, max / Math.max(w, h));
        var c = document.createElement('canvas'); c.width = Math.round(w * k); c.height = Math.round(h * k);
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
        c.toBlob(function (b) { URL.revokeObjectURL(url); b ? res(b) : rej(new Error('falha ao comprimir')); }, 'image/jpeg', 0.72);
      };
      img.onerror = function () { URL.revokeObjectURL(url); rej(new Error('imagem inválida')); };
      img.src = url;
    });
  }
  function carregarFotos() {
    $$('img[data-foto]').forEach(function (img) {
      var id = img.dataset.foto;
      if (S.urls[id]) { img.src = S.urls[id]; return; }
      idb.get('fotos', id).then(function (b) { if (b) { S.urls[id] = URL.createObjectURL(b); img.src = S.urls[id]; } });
    });
  }
  function gps() {
    return new Promise(function (res) {
      if (!navigator.geolocation) return res(null);
      navigator.geolocation.getCurrentPosition(function (p) { res({ lat: p.coords.latitude, lng: p.coords.longitude, prec: p.coords.accuracy }); }, function () { res(null); }, { enableHighAccuracy: true, timeout: 12000, maximumAge: 60000 });
    });
  }

  /* ---------- roteador ---------- */
  function rota() {
    var h = location.hash.replace(/^#/, '') || '/';
    var p = h.split('/').filter(Boolean);
    if (p[0] === 'aceite') return TELAS.aceite(p[1], p[2]);
    if (!S.sess || !S.boot) return TELAS.login();
    var t = p[0] || 'home';
    if (TELAS[t]) return TELAS[t](p.slice(1));
    TELAS.home();
  }
  window.App.rota = rota;

  /* ================= LOGIN ================= */
  TELAS.login = function () {
    var nome = (S.boot && S.boot.sistema && S.boot.sistema.nome) || 'Checklist de Visitas';
    var marcaRede = MARCA.rede && MARCA.logo;
    render('<main class="centro"><div class="card login">' + (marcaRede ? '<div class="login-marca"><img src="' + esc(MARCA.logo) + '" alt="' + esc(MARCA.nome || '') + '" /></div>' : '<img class="logo badge" src="gci-simbolo.png" alt="" />') + '<h1>' + esc(nome) + '</h1><p class="mut">Entre com seu e-mail e o PIN de 6 números.</p>' +
      '<label>E-mail<input id="lg-email" type="email" autocomplete="username" autocapitalize="off" /></label>' +
      '<label>PIN<input id="lg-pin" type="password" inputmode="numeric" maxlength="6" autocomplete="current-password" /></label>' +
      '<button class="btn grande" data-act="entrar">Entrar</button><p class="erro" id="lg-erro"></p>' +
      (S.online ? '' : '<p class="aviso">Sem internet. O primeiro acesso precisa de conexão.</p>') + MARCA_RODAPE + '</div></main>');
    esquentar();
  };
  /* Acorda o servidor (Apps Script frio) e busca a marca da rede enquanto a pessoa digita o login */
  function esquentar() {
    if (!navigator.onLine) return;
    var id = redeLink();
    Core.chamar('marca', { rede: id }, true).then(function (m) {
      if (!m || (S.sess && S.boot)) return;
      idb.put('kv', 'marca', m).catch(function () { });
      var antes = MARCA.cor + MARCA.logo;
      aplicarMarca(m);
      if (antes !== MARCA.cor + MARCA.logo && !S.sess && !/\/(aceite)/.test(location.hash) && !$('#lg-email').value) TELAS.login();
    }).catch(function () { });
  }
  ACOES.entrar = function () {
    var email = $('#lg-email').value.trim(), pin = $('#lg-pin').value.trim();
    if (!email || !pin) { $('#lg-erro').textContent = 'Informe e-mail e PIN.'; return; }
    $('#lg-erro').textContent = 'Entrando…';
    Core.chamar('login', { email: email, pin: pin }, true).then(function (r) {
      S.sess = { token: r.token, email: email };
      var pBoot = r.boot ? Promise.resolve(r.boot) : Core.atualizarBoot();
      return idb.put('kv', 'session', { token: r.token, email: email.toLowerCase() }).then(function () { return pBoot; }).then(function (b) {
        S.boot = b; return Promise.all([idb.put('kv', 'boot', b), atualizarLocal()]);
      }).then(function () { if (S.boot.user.pinTrocar || r.pinTrocar) trocarPinModal(true); rota(); Core.processQueue(); });
    }).catch(function (e) { $('#lg-erro').textContent = e.offline ? 'Sem conexão com o servidor.' : (e.erro || 'Erro ao entrar.'); });
  };
  function trocarPinModal(obrigatorio) {
    modal('<h3>' + (obrigatorio ? 'Crie o seu PIN' : 'Trocar PIN') + '</h3><p class="mut">Use 6 números que só você conheça.</p>' +
      '<label>PIN atual<input id="pn-a" type="password" inputmode="numeric" maxlength="6"></label><label>Novo PIN<input id="pn-n" type="password" inputmode="numeric" maxlength="6"></label>' +
      '<p class="erro" id="pn-e"></p><div class="linha">' + (obrigatorio ? '' : '<button class="btn sec" data-act="fechar">Cancelar</button>') + '<button class="btn" data-act="salvar-pin">Salvar</button></div>', { fixo: obrigatorio });
  }
  ACOES['salvar-pin'] = function () {
    Core.chamar('trocarPin', { pinAtual: $('#pn-a').value, pinNovo: $('#pn-n').value }).then(function () { fechar(); toast('PIN alterado.'); if (S.boot) S.boot.user.pinTrocar = false; }).catch(function (e) { $('#pn-e').textContent = e.erro || 'Sem conexão.'; });
  };

  /* ================= CONTA ================= */
  ACOES.conta = function () {
    var u = S.boot.user;
    var extra = '';
    if (papel() === 'master' || papel() === 'dev') extra += '<button class="btn sec bloco" data-act="ir" data-h="/painel">Painel de acompanhamento</button><button class="btn sec bloco" data-act="ir" data-h="/admin">Cadastros e personalização</button>' + (S.boot.rede && S.boot.rede.pastaDriveUrl ? '<a class="btn sec bloco" target="_blank" rel="noopener" href="' + esc(S.boot.rede.pastaDriveUrl) + '">Pasta da rede no Drive</a>' : '') + (papel() === 'dev' ? '<button class="btn sec bloco" data-act="ir" data-h="/liberacao">Liberação e envios</button>' : '');
    modal('<h3>' + esc(u.nome) + '</h3><p class="mut">' + esc(u.cargo) + ' · ' + esc(u.email) + '</p>' + extra +
      '<button class="btn sec bloco" data-act="trocar-pin">Trocar PIN</button>' +
      (S.instalar ? '<button class="btn sec bloco" data-act="instalar">Instalar app no celular</button>' : '') +
      '<button class="btn sec bloco" data-act="sync-agora">Sincronizar agora</button>' +
      '<button class="btn sec bloco" data-act="sair">Sair</button><p class="mut peq">Versão ' + esc(S.boot.sistema.versao) + '</p>' + MARCA_RODAPE);
  };
  ACOES['trocar-pin'] = function () { trocarPinModal(false); };
  ACOES.instalar = function () { if (S.instalar) { S.instalar.prompt(); S.instalar = null; fechar(); } };
  ACOES['sync-agora'] = function () { fechar(); sincronizar(true); };
  ACOES.sair = function () {
    if (S.fila.length || S.drafts.some(function (d) { return d.status === 'Fila'; })) { toast('Há envios pendentes. Conecte-se e sincronize antes de sair.', 'erro'); return; }
    confirmar('Sair', 'Rascunhos neste aparelho continuam salvos para o próximo acesso deste usuário.', 'Sair', function () {
      idb.del('kv', 'session').then(function () { S.sess = null; S.boot = null; idb.del('kv', 'boot'); fechar(); ir('/'); rota(); });
    });
  };
  ACOES.ir = function (el) { fechar(); ir(el.dataset.h); };
  ACOES.voltar = function (el) { ir(el.dataset.h || '/'); };
  ACOES.fechar = fechar;

  /* ================= HOME ================= */
  TELAS.home = function () {
    if (papel() === 'visitante') return homeVisitante();
    if (papel() === 'unidade') return homeUnidade();
    return homeGestao();
  };

  function faltantesLocal() {
    var f = S.boot.faltantes; if (!f) return null;
    var feitas = {};
    S.drafts.filter(function (d) { return d.status === 'Fila' && d.tipo === 'Completa'; }).forEach(function (d) { feitas[d.unidadeId] = true; });
    return { mes: f.mes, diasRestantes: f.diasRestantes, alerta: f.alerta, lista: f.lista.filter(function (x) { return !feitas[x.unidadeId]; }) };
  }

  function cartaoHistorico(v) {
    return '<button class="item-lista" data-act="ir" data-h="/detalhe/' + esc(v.visitaId) + '"><div><b>' + esc(v.unidade) + '</b><div class="mut peq">' + dataBR(v.data) + ' · ' + esc(v.tipo) + ' · ' + esc(v.usuario) + '</div></div><div class="nota ' + corClasse(v.classificacao) + '">' + fmtNota(v.nota) + '<small>' + esc(v.classificacao) + '</small></div></button>';
  }

  function homeVisitante() {
    var b = S.boot, f = faltantesLocal(), h = topo(b.sistema.nome);
    var rasc = S.drafts.filter(function (d) { return d.status === 'Rascunho'; });
    var fila = S.drafts.filter(function (d) { return d.status === 'Fila'; });
    var o = '<main>' + h;
    if (f && f.lista.length) {
      o += '<div class="alerta ' + (f.alerta ? 'forte' : '') + '"><b>' + (f.alerta ? (f.diasRestantes === 0 ? 'Hoje é o último dia do mês.' : 'Faltam ' + f.diasRestantes + ' dia(s) para encerrar o mês.') : 'Visitas completas do mês') + '</b><br>Sem visita completa: ' + f.lista.map(function (x) { return esc(x.nome); }).join(', ') + '.</div>';
    } else if (f) o += '<div class="alerta ok">Todas as suas unidades já têm a visita completa do mês. 👏</div>';
    if (!b.checklist || !b.checklist.blocos.length) o += '<div class="alerta forte">Não há checklist configurado para o cargo ' + esc(b.user.cargo) + '. Fale com o administrador da rede.</div>';
    o += '<button class="btn grande bloco" data-act="ir" data-h="/nova"' + (!b.unidades.length ? ' disabled' : '') + '>＋ Nova visita</button>';
    if (!b.unidades.length) o += '<p class="mut">Nenhuma unidade vinculada ao seu usuário.</p>';
    if (fila.length) {
      o += '<h2>Aguardando envio</h2>' + fila.map(function (d) { return '<div class="item-lista"><div><b>' + esc(d.unidadeNome) + '</b><div class="mut peq">' + dataBR(d.data) + ' · ' + esc(d.tipo) + (S.online ? ' · enviando…' : ' · será enviada ao conectar') + '</div></div><span class="chip sync">fila</span></div>'; }).join('') + '<button class="btn sec bloco" data-act="sync-agora">Enviar agora</button>';
    }
    if (rasc.length) {
      o += '<h2>Rascunhos</h2>' + rasc.map(function (d) {
        return '<div class="item-lista"><button class="lnk" data-act="ir" data-h="/visita/' + d.id + '"><b>' + esc(d.unidadeNome) + '</b><div class="mut peq">' + dataBR(d.data) + ' · ' + esc(d.tipo) + ' · ' + progresso(d).feitos + '/' + progresso(d).total + ' itens</div>' + (d.erroEnvio ? '<div class="erro peq">' + esc(d.erroEnvio) + '</div>' : '') + '</button><button class="ico" data-act="apagar-rascunho" data-id="' + d.id + '" aria-label="Descartar">🗑</button></div>';
      }).join('');
    }
    if (b.unidades.length && window.App.ehVarejo && window.App.ehVarejo()) o += '<button class="btn bloco" data-act="ir" data-h="/regfoto">📸 Registro fotográfico da visita (antes e depois)</button>';
    if (b.unidades.length) o += '<button class="btn sec bloco" data-act="ir" data-h="/fotos">🖼 Fotos do Varejo (antes e depois)</button>';
    if (b.unidades.length) o += '<button class="btn sec bloco" data-act="ir" data-h="/regional">' + (b.user.cargo === 'Gerente de Varejo' ? '📊 Painel do Varejo (todos os postos)' : '📊 Acompanhar minha regional') + '</button>';
    var pend = b.pendencias.length;
    o += '<h2>Pendências abertas</h2><button class="item-lista" data-act="ir" data-h="/pendencias"><div><b>' + pend + ' ' + (pend === 1 ? 'item' : 'itens') + ' não conforme(s) ou a melhorar</b><div class="mut peq">Encerre quando resolvidos, sem precisar de nova visita.</div></div><span>›</span></button>';
    o += '<h2>Últimas visitas</h2>' + (b.historico.length ? b.historico.slice(0, 8).map(cartaoHistorico).join('') : '<p class="mut">Nenhuma visita registrada ainda.</p>');
    o += rodape() + '</main>';
    render(o);
  }

  function homeUnidade() {
    var b = S.boot, o = '<main>' + topo(b.sistema.nome);
    var aceitar = b.historico.filter(function (v) { return v.aceite === 'Pendente'; });
    if (aceitar.length) o += '<div class="alerta forte"><b>' + aceitar.length + ' relatório(s) aguardando o seu aceite.</b></div>';
    o += '<h2>Relatórios das visitas</h2>' + (b.historico.length ? b.historico.map(function (v) { return cartaoHistorico(v) + (v.aceite === 'Pendente' ? '<div class="sub"><button class="btn" data-act="ir" data-h="/detalhe/' + esc(v.visitaId) + '">Ler e dar aceite</button></div>' : ''); }).join('') : '<p class="mut">Nenhum relatório recebido ainda.</p>');
    o += '<h2>Pendências abertas</h2><button class="item-lista" data-act="ir" data-h="/pendencias"><div><b>' + b.pendencias.length + ' em aberto</b></div><span>›</span></button>' + rodape() + '</main>';
    render(o);
  }

  function homeGestao() {
    if (window.App.homeDiretor) return window.App.homeDiretor();
    var b = S.boot;
    render('<main>' + topo(b.sistema.nome) + '<h2>Olá, ' + esc(b.user.nome) + '</h2><button class="btn grande bloco" data-act="ir" data-h="/painel">Painel de acompanhamento</button><button class="btn sec grande bloco" data-act="ir" data-h="/admin">Cadastros e personalização</button><button class="btn sec bloco" data-act="ir" data-h="/pendencias">Pendências abertas (' + b.pendencias.length + ')</button><h2>Últimas visitas</h2>' + (b.historico.length ? b.historico.slice(0, 10).map(cartaoHistorico).join('') : '<p class="mut">Nenhuma visita registrada ainda.</p>') + rodape() + '</main>');
  }

  function rodape() { return '<footer class="rodape"><button class="lnk discreto" data-act="sugestao">sugerir melhoria</button></footer>'; }

  ACOES['apagar-rascunho'] = function (el) {
    var id = el.dataset.id;
    confirmar('Descartar rascunho', 'O rascunho e as fotos dele serão apagados deste aparelho.', 'Descartar', function () {
      var d = S.drafts.filter(function (x) { return x.id === id; })[0];
      var fotos = []; if (d) Object.keys(d.respostas).forEach(function (k) { fotos = fotos.concat(d.respostas[k].fotos || []); });
      Promise.all(fotos.map(function (f) { return idb.del('fotos', f); })).then(function () { return idb.del('drafts', id); }).then(atualizarLocal).then(rota);
    });
  };

  /* ================= SUGESTÃO (discreta) ================= */
  ACOES.sugestao = function () {
    modal('<h3>Sugerir melhoria</h3><p class="mut">Conte o que podemos melhorar no app. Vai direto para a equipe de desenvolvimento.</p><textarea id="sg-txt" rows="5"></textarea><div class="linha"><button class="btn sec" data-act="fechar">Cancelar</button><button class="btn" data-act="enviar-sugestao">Enviar</button></div>');
  };
  ACOES['enviar-sugestao'] = function () {
    var t = $('#sg-txt').value.trim(); if (!t) return;
    Core.enfileirar({ tipo: 'sugestao', payload: { texto: t } }).then(function () { fechar(); toast('Obrigado! Sugestão registrada.'); sincronizar(); });
  };

  /* ================= NOVA VISITA ================= */
  TELAS.nova = function () {
    var b = S.boot;
    render('<main>' + topo('Nova visita', '/') + '<div class="card"><label>Unidade<select id="nv-un">' + b.unidades.map(function (u) { return '<option value="' + esc(u.id) + '">' + esc(u.nome) + '</option>'; }).join('') + '</select></label>' +
      '<label>Tipo de visita</label><div class="seg"><label><input type="radio" name="nv-tipo" value="Completa" checked> <span><b>Completa</b><small>Todos os itens (mínimo 1 por mês)</small></span></label><label><input type="radio" name="nv-tipo" value="Resumida"> <span><b>Resumida</b><small>Principais pontos de cada bloco</small></span></label></div>' +
      '<label>Responsável da unidade acompanhou?<select id="nv-ac"><option>Sim</option><option>Parcial</option><option>Não</option></select></label>' +
      '<p class="mut peq" id="nv-gps">A localização do aparelho será registrada ao iniciar.</p><button class="btn grande bloco" data-act="iniciar-visita">Iniciar visita</button></div></main>');
  };
  function pendenciasAbertasDa(unId) {
    var resolvidas = {};
    S.fila.filter(function (q) { return q.tipo === 'pendencia'; }).forEach(function (q) { resolvidas[q.payload.pendenciaId] = true; });
    return S.boot.pendencias.filter(function (x) { return x.unidadeId === unId && !resolvidas[x.id]; });
  }
  ACOES['iniciar-visita'] = function (el) {
    var un0 = $('#nv-un').value, tipo0 = $('input[name=nv-tipo]:checked').value, ac0 = $('#nv-ac').value;
    S.revisao = S.revisao && S.revisao.un === un0 ? S.revisao : { un: un0, marcadas: {} };
    S.novo = { un: un0, tipo: tipo0, ac: ac0 };
    if (pendenciasAbertasDa(un0).length && !S.revisao.concluida) return ir('/antes');
    comecarVisita(el, un0, tipo0, ac0);
  };
  function comecarVisita(el, unId, tipo, ac) {
    if (el) { el.disabled = true; el.textContent = 'Obtendo localização…'; }
    S.revisao = null;
    var b = S.boot, un = b.unidades.filter(function (u) { return u.id === unId; })[0];
    gps().then(function (pos) {
      var cl = JSON.parse(JSON.stringify(b.checklist));
      var motNA = (b.rede.motivosNA.filter(function (m) { return /não tem a frente/i.test(m); })[0]) || b.rede.motivosNA[0];
      var d = { id: Core.uuid(), unidadeId: un.id, unidadeNome: un.nome, tipo: tipo, cargo: b.user.cargo, versao: cl.versao, data: hoje(), horaInicio: hora(), horaFim: '', lat: pos ? pos.lat : null, lng: pos ? pos.lng : null, prec: pos ? pos.prec : null, acompanhou: ac, obsGeral: '', respostas: {}, acoes: {}, status: 'Rascunho', checklist: cl, unidade: un, rede: b.rede, criadoEm: Date.now() };
      cl.blocos.forEach(function (bl) {
        var depBloco = bl.atributo && un.atributos.indexOf(bl.atributo.toLowerCase()) < 0;
        bl.itens.forEach(function (i) { var depende = depBloco || (i.atributo && un.atributos.indexOf(i.atributo.toLowerCase()) < 0); d.respostas[i.id] = depende ? { resp: 'N/A', motivo: motNA, obs: '', fotos: [] } : { resp: '', obs: '', motivo: '', fotos: [] }; });
      });
      S.cur = d;
      return salvarDraft().then(atualizarLocal).then(function () { ir('/visita/' + d.id); });
    });
  }

  /* ---- antes de abrir o checklist: olhar o que ficou pendente na visita anterior ---- */
  function vencida(x) { return x.prazo && x.prazo < hoje() ? Math.round((new Date(hoje()) - new Date(x.prazo)) / 86400000) : 0; }
  function cartaoPend(x, modo) {
    var v = vencida(x), mar = S.revisao && S.revisao.marcadas[x.id];
    var o = '<div class="card pend' + (v ? ' venc' : '') + '"><div><b>' + esc(x.codigo) + '</b> ' + esc(x.descricao) + ' <span class="tag ' + (x.resposta === 'Não conforme' ? 'bad' : 'warn') + '">' + esc(x.resposta) + '</span></div><div class="mut peq">' + esc(x.obs) + '</div>';
    if (x.plano) o += '<div class="plano peq"><b>Plano:</b> ' + esc(x.plano) + '<br><b>Responsável:</b> ' + esc(x.responsavel) + ' · <b>prazo</b> ' + dataBR(x.prazo) + (v ? ' <span class="tag bad">vencido há ' + v + ' dia(s)</span>' : '') + '</div>';
    o += '<div class="linha"><button class="btn" data-act="validar-pend" data-id="' + esc(x.id) + '">✔ Corrigido: validar</button>';
    if (modo === 'antes') o += '<button class="btn sec' + (mar === 'aberta' ? ' sel' : '') + '" data-act="manter-pend" data-id="' + esc(x.id) + '">' + (mar === 'aberta' ? '✓ Segue aberta' : 'Ainda aberta') + '</button>';
    return o + '</div></div>';
  }
  TELAS.antes = function () {
    if (!S.novo) return ir('/nova');
    var lista = pendenciasAbertasDa(S.novo.un), un = S.boot.unidades.filter(function (u) { return u.id === S.novo.un; })[0] || { nome: '' };
    var marc = S.revisao ? S.revisao.marcadas : {};
    var faltam = lista.filter(function (x) { return !marc[x.id]; }).length;
    var o = '<main>' + topo('Antes de começar', '/nova') + '<div class="alerta forte"><b>' + esc(un.nome) + ' tem ' + lista.length + ' ponto(s) da visita anterior sem validação.</b><br>Confira cada um no local: se foi corrigido, valide (pode anexar foto); se não, marque "ainda aberta".</div>';
    o += lista.map(function (x) { return cartaoPend(x, 'antes'); }).join('');
    o += '<button class="btn grande bloco" data-act="seguir-visita"' + (faltam ? ' disabled' : '') + '>' + (faltam ? 'Falta analisar ' + faltam + ' ponto(s)' : 'Iniciar o checklist') + '</button></main>';
    render(o);
  };
  ACOES['manter-pend'] = function (el) { S.revisao.marcadas[el.dataset.id] = 'aberta'; rota(); };
  ACOES['seguir-visita'] = function (el) { S.revisao.concluida = true; var n = S.novo; comecarVisita(el, n.un, n.tipo, n.ac); };

  /* ---- validação da correção, com foto da câmera ou da galeria ---- */
  var VAL = { fotos: [] };
  ACOES['validar-pend'] = function (el) {
    var id = el.dataset.id; VAL = { id: id, fotos: [] };
    modal('<h3>Validar correção</h3><p class="mut">Confirme que o ponto foi corrigido. A foto é opcional, mas ajuda a comprovar.</p><div id="vl-fotos" class="fotos"></div>' +
      '<div class="linha"><label class="btn sec">📷 Tirar foto<input type="file" accept="image/*" capture="environment" data-act-change="val-foto" hidden></label><label class="btn sec">🖼 Da galeria<input type="file" accept="image/*" multiple data-act-change="val-foto" hidden></label></div>' +
      '<label>Observação (opcional)<textarea id="pd-obs" rows="3" placeholder="O que foi feito"></textarea></label><div class="linha"><button class="btn sec" data-act="cancelar-val">Cancelar</button><button class="btn" id="pd-ok">Validar</button></div>', { fixo: true });
    $('#pd-ok').addEventListener('click', confirmarValidacao);
  };
  ACOES['cancelar-val'] = function () { VAL.fotos.forEach(function (f) { idb.del('fotos', f); }); VAL = { fotos: [] }; fechar(); };
  function addFotosVal(input) {
    var arquivos = Array.prototype.slice.call(input.files); if (!arquivos.length) return;
    Promise.all(arquivos.map(function (f) { return comprimir(f).then(function (b) { var fid = Core.uuid(); return idb.put('fotos', fid, b).then(function () { VAL.fotos.push(fid); S.urls[fid] = URL.createObjectURL(b); }); }); })).then(function () {
      $('#vl-fotos').innerHTML = VAL.fotos.map(function (f) { return '<span class="foto"><img src="' + S.urls[f] + '" alt="foto"></span>'; }).join('');
    }).catch(function () { toast('Não foi possível ler a foto.', 'erro'); });
    input.value = '';
  }
  function confirmarValidacao() {
    var id = VAL.id, fotos = VAL.fotos.slice(), obs = $('#pd-obs').value.trim();
    var pd = S.boot.pendencias.filter(function (x) { return x.id === id; })[0]; if (!pd) return fechar();
    $('#pd-ok').disabled = true;
    var n = 0, ops = fotos.map(function (fid) { return { tipo: 'foto', ts: Date.now() + (n++), payload: { fotoId: fid, visitaId: 'VAL-' + id, itemId: pd.itemId, unidadeId: pd.unidadeId, data: hoje(), validacao: true } }; });
    ops.push({ tipo: 'pendencia', ts: Date.now() + n + 1, payload: { pendenciaId: id, obs: obs } });
    fechar();
    ops.reduce(function (p, op) { return p.then(function () { return Core.enfileirar(op); }); }, Promise.resolve()).then(function () {
      S.boot.pendencias = S.boot.pendencias.filter(function (x) { return x.id !== id; }); idb.put('kv', 'boot', S.boot);
      if (S.revisao) delete S.revisao.marcadas[id];
      return atualizarLocal();
    }).then(function () { toast('Correção validada.'); rota(); sincronizar(); });
  }

  function carregarDraft(id) {
    if (S.cur && S.cur.id === id) return Promise.resolve(S.cur);
    return idb.get('drafts', id).then(function (d) { S.cur = d || null; return S.cur; });
  }
  function itensEfetivos(b, d) { return d.checklist.blocos.filter(function (x) { return x.id === b.id; }).length ? efetivoItens_(b, d.tipo) : []; }
  function progresso(d) {
    var total = 0, feitos = 0;
    d.checklist.blocos.forEach(function (b) { efetivoItens_(b, d.tipo).forEach(function (i) { total++; if (d.respostas[i.id] && d.respostas[i.id].resp) feitos++; }); });
    return { total: total, feitos: feitos };
  }
  function respMap(d) { var m = {}; Object.keys(d.respostas).forEach(function (k) { m[k] = d.respostas[k]; }); return m; }
  function fotosMap(d) { var m = {}; Object.keys(d.respostas).forEach(function (k) { m[k] = (d.respostas[k].fotos || []).length; }); return m; }

  /* ================= VISITA: VISÃO GERAL ================= */
  TELAS.visita = function (p) {
    carregarDraft(p[0]).then(function (d) {
      if (!d) return ir('/');
      if (d.status !== 'Rascunho') return ir('/');
      if (p[1] === 'b') return telaBloco(d, p[2]);
      if (p[1] === 'revisar') return telaRevisar(d);
      var calc = calcularNotas(d.checklist, d.tipo, respMap(d), d.rede), pr = progresso(d);
      var o = '<main>' + topo(d.unidadeNome + ' · ' + d.tipo, '/') + (d.erroEnvio ? '<div class="alerta forte"><b>O servidor devolveu o envio:</b> ' + esc(d.erroEnvio) + '</div>' : '');
      o += '<div class="resumo"><div class="nota grande ' + corClasse(calc.classificacao) + '">' + fmtNota(calc.nota) + '<small>' + esc(calc.classificacao || 'em andamento') + '</small></div><div>' + pr.feitos + ' de ' + pr.total + ' itens respondidos<div class="barra"><i style="width:' + (pr.total ? Math.round(pr.feitos * 100 / pr.total) : 0) + '%"></i></div></div></div>';
      if (d.unidade.lat !== null && d.lat !== null) {
        var dist = Math.round(distanciaMetros(d.lat, d.lng, d.unidade.lat, d.unidade.lng));
        o += '<p class="peq ' + (dist <= d.unidade.raio ? 'mut' : 'erro') + '">Localização: ' + dist + ' m da unidade ' + (dist <= d.unidade.raio ? '(dentro do raio)' : '(FORA do raio de ' + d.unidade.raio + ' m)') + '</p>';
      } else if (d.lat === null) o += '<p class="peq erro">Sem localização registrada nesta visita.</p>';
      o += '<h2>Blocos</h2>';
      d.checklist.blocos.forEach(function (b) {
        var its = efetivoItens_(b, d.tipo); if (!its.length) return;
        var feitos = its.filter(function (i) { return d.respostas[i.id].resp; }).length;
        var cb = calc.blocos.filter(function (x) { return x.id === b.id; })[0];
        o += '<button class="item-lista" data-act="ir" data-h="/visita/' + d.id + '/b/' + b.id + '"><div><b>' + esc(b.nome) + '</b><div class="mut peq">' + feitos + '/' + its.length + ' itens' + (feitos === its.length ? ' ✓' : '') + '</div></div><div class="nota ' + corClasse(cb.classificacao) + '">' + fmtNota(cb.nota) + '</div></button>';
      });
      o += '<button class="btn grande bloco" data-act="ir" data-h="/visita/' + d.id + '/revisar">Revisar e enviar</button><p class="mut peq">Tudo é salvo automaticamente. Você pode sair e voltar quantas vezes quiser antes de enviar.</p></main>';
      render(o);
    });
  };

  /* ================= VISITA: BLOCO ================= */
  var BTN = [['Conforme', 'c'], ['Exige melhorias', 'e'], ['Não conforme', 'n'], ['N/A', 'a']];
  /* em campo, a única obrigatoriedade que trava o avanço é a foto do Não conforme auditável por foto */
  function errItem(i, r) {
    if (r && r.resp === 'Não conforme' && i.foto && !(r.fotos || []).length) return 'Não conforme exige ao menos 1 foto.';
    return '';
  }
  ACOES.prox = function (el) {
    var d = S.cur, bl = d.checklist.blocos.filter(function (x) { return x.id === el.dataset.b; })[0];
    var faltam = efetivoItens_(bl, d.tipo).filter(function (i) { return errItem(i, d.respostas[i.id]); });
    if (!faltam.length) return ir(el.dataset.h);
    S.tent = S.tent || {}; S.tent[d.id + '|' + bl.id] = true;
    rota();
    setTimeout(function () { var x = document.querySelector('.item.pend'); if (x) x.scrollIntoView({ block: 'center', behavior: 'smooth' }); }, 60);
    toast('Falta a foto obrigatória em ' + faltam.length + ' item(ns) não conforme.', 'erro');
  };
  function telaBloco(d, blocoId) {
    var bl = d.checklist.blocos.filter(function (x) { return x.id === blocoId; })[0];
    if (!bl) return ir('/visita/' + d.id);
    var its = efetivoItens_(bl, d.tipo), idx = d.checklist.blocos.indexOf(bl);
    var tent = !!(S.tent && S.tent[d.id + '|' + bl.id]);
    var motivos = d.rede.motivosNA;
    var o = '<main>' + topo(bl.nome, '/visita/' + d.id);
    if (bl.glossario) o += '<details class="gloss"><summary>O que avaliar neste bloco</summary><p>' + esc(bl.glossario) + '</p></details>';
    var abertas = pendenciasAbertasDa(d.unidadeId).reduce(function (m, x) { m[x.itemId] = x; return m; }, {});
    its.forEach(function (i) {
      var r = d.respostas[i.id], erro = errItem(i, r);
      var exigeObs = r.resp === 'Não conforme';
      o += '<section class="item' + (tent && erro ? ' pend' : '') + '" data-i="' + esc(i.id) + '"><div class="cod">' + esc(i.codigo) + ' <span class="peso">peso ' + i.peso + '</span></div><div class="desc">' + esc(i.descricao) + '</div>' + (abertas[i.id] ? '<div class="badge-pend">⚠ Ficou ' + esc(abertas[i.id].resposta.toLowerCase()) + ' na visita anterior: ' + esc(abertas[i.id].obs) + '</div>' : '') + (i.verificar ? '<div class="ver"><b>Como verificar:</b> ' + esc(i.verificar) + '</div>' : '') + (i.criterio ? '<div class="crit"><b>Conforme quando:</b> ' + esc(i.criterio) + '</div>' : '');
      o += '<div class="resp">' + BTN.map(function (x) { return '<button class="r-' + x[1] + (r.resp === x[0] ? ' sel' : '') + '" data-act="resp" data-i="' + esc(i.id) + '" data-v="' + x[0] + '">' + x[0] + '</button>'; }).join('') + '</div>';
      if (r.resp === 'N/A') o += '<select data-bind="motivo" data-i="' + esc(i.id) + '"><option value="">Motivo do N/A…</option>' + motivos.map(function (m) { return '<option' + (r.motivo === m ? ' selected' : '') + '>' + esc(m) + '</option>'; }).join('') + '</select>';
      if (exigeObs) o += '<textarea rows="2" placeholder="Observação (opcional)" data-bind="obs" data-i="' + esc(i.id) + '">' + esc(r.obs) + '</textarea>';
      if (r.resp && r.resp !== 'N/A') {
        var obrig = r.resp === 'Não conforme' && i.foto;
        o += '<div class="fotos">' + (r.fotos || []).map(function (f) { return '<span class="foto"><img data-foto="' + f + '" alt="foto"><button data-act="del-foto" data-i="' + esc(i.id) + '" data-f="' + f + '" aria-label="Remover foto">×</button></span>'; }).join('') +
          '<label class="add-foto' + (obrig && !(r.fotos || []).length ? ' falta' : '') + '">📷 ' + (obrig && !(r.fotos || []).length ? 'Foto obrigatória' : (r.fotos || []).length ? 'Mais fotos' : 'Foto') + '<input type="file" accept="image/*" capture="environment" multiple data-act-change="add-foto" data-i="' + esc(i.id) + '" hidden></label></div>';
      }
      if (tent && erro) o += '<div class="obrig">⚠ ' + esc(erro) + '</div>';
      o += '</section>';
    });
    var ant = d.checklist.blocos[idx - 1], prox = d.checklist.blocos[idx + 1];
    o += '<div class="linha nav">' + (ant ? '<button class="btn sec" data-act="ir" data-h="/visita/' + d.id + '/b/' + ant.id + '">‹ Anterior</button>' : '<span></span>') + (prox ? '<button class="btn" data-act="prox" data-b="' + bl.id + '" data-h="/visita/' + d.id + '/b/' + prox.id + '">Próximo ›</button>' : '<button class="btn" data-act="prox" data-b="' + bl.id + '" data-h="/visita/' + d.id + '/revisar">Revisar</button>') + '</div></main>';
    render(o);
  }
  /* ---- corrigir um ponto que impede o envio, sem sair da tela de revisão ---- */
  function achaItem(d, iid) { var r = null; d.checklist.blocos.forEach(function (b) { b.itens.forEach(function (i) { if (i.id === iid) r = { i: i, b: b }; }); }); return r; }
  function reabrirCorrecao() { if (S.corr && S.cur) abrirCorrecao(S.corr); }
  function abrirCorrecao(iid) {
    var d = S.cur, x = achaItem(d, iid); if (!x) return;
    S.corr = iid;
    var i = x.i, r = d.respostas[iid], motivos = d.rede.motivosNA || [];
    var h = '<h3>' + esc(i.codigo) + ' – ' + esc(i.descricao) + '</h3><div class="mut peq">' + esc(x.b.nome) + '</div>' + (i.verificar ? '<div class="ver peq"><b>Como verificar:</b> ' + esc(i.verificar) + '</div>' : '');
    h += '<div class="resp">' + BTN.map(function (b) { return '<button class="r-' + b[1] + (r.resp === b[0] ? ' sel' : '') + '" data-act="resp-c" data-i="' + esc(iid) + '" data-v="' + b[0] + '">' + b[0] + '</button>'; }).join('') + '</div>';
    if (r.resp === 'N/A') h += '<select data-bind="motivo" data-i="' + esc(iid) + '"><option value="">Motivo do N/A…</option>' + motivos.map(function (m) { return '<option' + (r.motivo === m ? ' selected' : '') + '>' + esc(m) + '</option>'; }).join('') + '</select>';
    if (r.resp === 'Exige melhorias') h += '<textarea rows="3" placeholder="O que precisa melhorar (obrigatório)" data-bind="obs" data-i="' + esc(iid) + '">' + esc(r.obs) + '</textarea>';
    if (r.resp === 'Não conforme') h += '<textarea rows="2" placeholder="Observação (opcional)" data-bind="obs" data-i="' + esc(iid) + '">' + esc(r.obs) + '</textarea>';
    if (r.resp && r.resp !== 'N/A') {
      var obrig = r.resp === 'Não conforme' && i.foto, tem = (r.fotos || []).length;
      h += '<div class="fotos">' + (r.fotos || []).map(function (f) { return '<span class="foto"><img data-foto="' + f + '" alt="foto"><button data-act="del-foto" data-i="' + esc(iid) + '" data-f="' + f + '" aria-label="Remover foto">×</button></span>'; }).join('') + '</div>' +
        '<div class="linha"><label class="btn sec' + (obrig && !tem ? ' falta' : '') + '">📷 ' + (obrig && !tem ? 'Tirar foto (obrigatória)' : 'Tirar foto') + '<input type="file" accept="image/*" capture="environment" data-act-change="add-foto" data-i="' + esc(iid) + '" hidden></label><label class="btn sec">🖼 Da galeria<input type="file" accept="image/*" multiple data-act-change="add-foto" data-i="' + esc(iid) + '" hidden></label></div>';
    }
    h += '<button class="btn grande" data-act="fechar-corr">Pronto</button>';
    modal(h, { fixo: true }); carregarFotos();
  }
  ACOES.corrigir = function (el) { abrirCorrecao(el.dataset.i); };
  ACOES['fechar-corr'] = function () { S.corr = null; fechar(); rota(); };
  ACOES['resp-c'] = function (el) {
    var d = S.cur, r = d.respostas[el.dataset.i];
    r.resp = r.resp === el.dataset.v ? '' : el.dataset.v;
    if (r.resp !== 'N/A') r.motivo = '';
    salvarDraft().then(function () { rota(); abrirCorrecao(el.dataset.i); });
  };
  ACOES['foco-bloco'] = function (el) {
    var c = document.querySelector('[data-b="' + el.dataset.b + '"][data-f="descricao"]'); if (c) { c.scrollIntoView({ block: 'center' }); c.focus(); }
  };
  ACOES.resp = function (el) {
    var d = S.cur, r = d.respostas[el.dataset.i];
    r.resp = r.resp === el.dataset.v ? '' : el.dataset.v;
    if (r.resp !== 'N/A') r.motivo = '';
    if (r.resp === 'Conforme' || r.resp === 'N/A') { /* mantém fotos e obs, mas não exige */ }
    salvarDraft().then(function () { rota(); });
  };
  ACOES['del-foto'] = function (el) {
    var r = S.cur.respostas[el.dataset.i]; r.fotos = r.fotos.filter(function (f) { return f !== el.dataset.f; });
    idb.del('fotos', el.dataset.f); salvarDraft().then(function () { rota(); reabrirCorrecao(); });
  };
  function addFotos(input) {
    var d = S.cur, r = d.respostas[input.dataset.i], arquivos = Array.prototype.slice.call(input.files);
    if (!arquivos.length) return;
    Promise.all(arquivos.map(function (f) { return comprimir(f).then(function (b) { var id = Core.uuid(); return idb.put('fotos', id, b).then(function () { r.fotos.push(id); }); }); }))
      .then(salvarDraft).then(function () { rota(); reabrirCorrecao(); }).catch(function () { toast('Não foi possível ler a foto.', 'erro'); });
  }

  /* ================= VISITA: REVISÃO E ENVIO ================= */
  function htmlErros(d, erros) {
    if (!erros.length) return '';
    return '<div class="alerta forte"><b>' + erros.length + ' ponto(s) impedem o envio — toque para corrigir aqui mesmo:</b><ul>' + erros.slice(0, 40).map(function (e) { return '<li>' + (e.item ? '<button class="lnk" data-act="corrigir" data-i="' + esc(e.item) + '">' + esc(e.msg) + '</button>' : '<button class="lnk" data-act="foco-bloco" data-b="' + esc(e.bloco) + '">' + esc(e.msg) + '</button>') + '</li>'; }).join('') + '</ul></div>';
  }
  function recalcRevisao() {
    var d = S.cur, box = $('#rv-erros'); if (!d || !box) return;
    var erros = validarVisita(d.checklist, d.tipo, respMap(d), d.acoes, fotosMap(d));
    box.innerHTML = htmlErros(d, erros);
    var b = $('[data-act=enviar]'); if (b) b.disabled = erros.length > 0;
  }
  function telaRevisar(d) {
    var calc = calcularNotas(d.checklist, d.tipo, respMap(d), d.rede);
    var erros = validarVisita(d.checklist, d.tipo, respMap(d), d.acoes, fotosMap(d));
    var o = '<main>' + topo('Revisar e enviar', '/visita/' + d.id);
    o += '<div class="resumo"><div class="nota grande ' + corClasse(calc.classificacao) + '">' + fmtNota(calc.nota) + '<small>' + esc(calc.classificacao || '') + '</small></div><div><b>Nota geral</b><div class="mut peq">média dos blocos conforme os pesos da rede</div></div></div>';
    o += '<div id="rv-erros">' + htmlErros(d, erros) + '</div>';
    o += '<h2>Nota por bloco e plano de ação</h2>';
    d.checklist.blocos.forEach(function (bl) {
      var its = efetivoItens_(bl, d.tipo); if (!its.length) return;
      var cb = calc.blocos.filter(function (x) { return x.id === bl.id; })[0];
      var achados = its.filter(function (i) { var r = d.respostas[i.id].resp; return r === 'Não conforme' || r === 'Exige melhorias'; });
      var nas = its.filter(function (i) { return d.respostas[i.id].resp === 'N/A'; });
      o += '<div class="card"><div class="linha topo-b"><b>' + esc(bl.nome) + '</b><span class="nota ' + corClasse(cb.classificacao) + '">' + fmtNota(cb.nota) + '</span></div><div class="mut peq">' + cb.naoConformes + ' não conforme(s) · ' + cb.exigeMelhorias + ' exige(m) melhorias · ' + cb.naoAplica + ' N/A</div>';
      if (nas.length) o += '<ul class="achados">' + nas.map(function (i) { var r = d.respostas[i.id]; return '<li><b>' + esc(i.codigo) + '</b> ' + esc(i.descricao) + ' <span class="tag">N/A</span><select class="' + (r.motivo ? '' : 'falta') + '" data-bind="motivo" data-i="' + esc(i.id) + '"><option value="">Motivo do N/A (obrigatório)…</option>' + (d.rede.motivosNA || []).map(function (m) { return '<option' + (r.motivo === m ? ' selected' : '') + '>' + esc(m) + '</option>'; }).join('') + '</select></li>'; }).join('') + '</ul>';
      if (achados.length) {
        var a = d.acoes[bl.id] || (d.acoes[bl.id] = { descricao: '', responsavel: d.unidade.gerenteNome || '', prazo: maisDias(15) });
        o += '<ul class="achados">' + achados.map(function (i) { var r = d.respostas[i.id]; return '<li><b>' + esc(i.codigo) + '</b> ' + esc(i.descricao) + ' <span class="tag ' + (r.resp === 'Não conforme' ? 'bad' : 'warn') + '">' + esc(r.resp) + '</span>' + (r.resp === 'Exige melhorias' ? '<textarea rows="2" class="em-obs' + (String(r.obs || '').trim() ? '' : ' falta') + '" placeholder="Plano de ação: o que precisa melhorar (obrigatório)" data-bind="obs" data-i="' + esc(i.id) + '" id="em-' + esc(i.id) + '">' + esc(r.obs) + '</textarea>' : '<textarea rows="2" placeholder="Observação / plano de ação (opcional)" data-bind="obs" data-i="' + esc(i.id) + '">' + esc(r.obs) + '</textarea>') + '</li>'; }).join('') + '</ul>' +
          '<label>Plano de ação do bloco (opcional)<textarea rows="2" data-bind="acao" data-b="' + bl.id + '" data-f="descricao" placeholder="O que será feito para corrigir">' + esc(a.descricao) + '</textarea></label>' +
          '<div class="duas"><label>Responsável<input data-bind="acao" data-b="' + bl.id + '" data-f="responsavel" value="' + esc(a.responsavel) + '"></label><label>Prazo<input type="date" data-bind="acao" data-b="' + bl.id + '" data-f="prazo" value="' + esc(a.prazo) + '"></label></div>';
      }
      o += '</div>';
    });
    o += '<div class="card reservado"><b>🔒 Relato reservado à direção</b><p class="mut peq">Comunicado entre você e a direção sobre a operação do posto, para registro interno: o que você quiser pontuar sobre a gestão, o clima, o que observou além do checklist. <b>Não vai para o gerente do posto</b>; fica no anexo enviado à direção e a você, e arquivado no Drive para o seu acompanhamento.</p><textarea rows="5" data-bind="obsGeral" placeholder="Breve relato da visita (opcional)">' + esc(d.obsGeral) + '</textarea></div>';
    o += '<button class="btn grande bloco" data-act="enviar" ' + (erros.length ? 'disabled' : '') + '>Finalizar e enviar</button><p class="mut peq">Depois de enviar não é possível alterar. ' + (S.online ? '' : 'Você está offline: o envio acontece sozinho quando houver internet.') + '</p></main>';
    render(o);
  }
  ACOES.enviar = function () {
    var d = S.cur;
    confirmar('Enviar visita?', 'Depois de enviada, a visita não poderá ser alterada. O relatório em PDF vai por e-mail ao superior, ao gerente da unidade e a você.', 'Enviar', function () {
      d.horaFim = hora(); d.status = 'Fila'; d.erroEnvio = '';
      var ops = [], n = 0;
      Object.keys(d.respostas).forEach(function (iid) {
        (d.respostas[iid].fotos || []).forEach(function (fid) { ops.push({ tipo: 'foto', ts: Date.now() + (n++), payload: { fotoId: fid, visitaId: d.id, itemId: iid, unidadeId: d.unidadeId, data: d.data } }); });
      });
      var resp = [];
      d.checklist.blocos.forEach(function (b) { efetivoItens_(b, d.tipo).forEach(function (i) { var r = d.respostas[i.id]; resp.push({ itemId: i.id, resp: r.resp, obs: r.obs, motivo: r.motivo }); }); });
      var acoes = []; Object.keys(d.acoes).forEach(function (bid) { var a = d.acoes[bid]; if (a && a.descricao) acoes.push({ blocoId: bid, descricao: a.descricao, responsavel: a.responsavel, prazo: a.prazo }); });
      ops.push({ tipo: 'visita', ts: Date.now() + n + 1, payload: { visitaId: d.id, unidadeId: d.unidadeId, tipo: d.tipo, data: d.data, horaInicio: d.horaInicio, horaFim: d.horaFim, lat: d.lat, lng: d.lng, acompanhou: d.acompanhou, obsGeral: d.obsGeral, respostas: resp, acoes: acoes } });
      salvarDraft().then(function () { return ops.reduce(function (p, op) { return p.then(function () { return Core.enfileirar(op); }); }, Promise.resolve()); })
        .then(atualizarLocal).then(function () { S.cur = null; toast(S.online ? 'Enviando visita…' : 'Visita salva. Será enviada ao conectar.'); ir('/'); sincronizar(); });
    });
  };

  /* ================= PENDÊNCIAS ================= */
  TELAS.pendencias = function () {
    var b = S.boot, resolvidas = {};
    S.fila.filter(function (q) { return q.tipo === 'pendencia'; }).forEach(function (q) { resolvidas[q.payload.pendenciaId] = true; });
    var lista = b.pendencias.filter(function (x) { return !resolvidas[x.id]; });
    var o = '<main>' + topo('Pendências abertas', '/');
    if (!lista.length) o += '<p class="mut">Nenhuma pendência aberta. 🎉</p>';
    b.unidades.forEach(function (u) {
      var ps = lista.filter(function (x) { return x.unidadeId === u.id; }); if (!ps.length) return;
      o += '<h2>' + esc(u.nome) + '</h2>';
      ps.forEach(function (x) {
        o += papel() !== 'unidade' ? cartaoPend(x, 'lista') : '<div class="card"><div><b>' + esc(x.codigo) + '</b> ' + esc(x.descricao) + ' <span class="tag ' + (x.resposta === 'Não conforme' ? 'bad' : 'warn') + '">' + esc(x.resposta) + '</span></div><div class="mut peq">' + esc(x.obs) + ' · aberta em ' + dataBR(x.abertaEm) + '</div>' + (x.plano ? '<div class="plano peq"><b>Plano:</b> ' + esc(x.plano) + ' · prazo ' + dataBR(x.prazo) + '</div>' : '') + '</div>';
      });
    });
    render(o + '</main>');
  };
  /* ================= DETALHE DE VISITA / ACEITE ================= */
  TELAS.detalhe = function (p) {
    var id = p[0], v = S.boot.historico.filter(function (x) { return x.visitaId === id; })[0];
    render('<main>' + topo('Visita', '/') + '<p class="mut">Carregando…</p></main>');
    Core.chamar('detalheVisita', { visitaId: id }).then(function (r) {
      var vv = r.visita, o = '<main>' + topo(vv.unidade, '/');
      o += '<div class="resumo"><div class="nota grande ' + corClasse(vv.classificacao) + '">' + fmtNota(vv.nota) + '<small>' + esc(vv.classificacao) + '</small></div><div><b>' + esc(vv.tipo) + ' · ' + esc(vv.cargo) + '</b><div class="mut peq">' + dataBR(vv.data) + ' · ' + esc(vv.usuario) + '</div><div class="peq">Aceite: <b>' + esc(vv.aceite === 'Aceito' ? 'registrado por ' + vv.aceiteNome : 'pendente') + '</b></div></div></div>';
      o += '<h2>Nota por bloco</h2>' + r.blocos.map(function (b) { return '<div class="item-lista"><div><b>' + esc(b.nome) + '</b><div class="mut peq">' + b.nc + ' NC · ' + b.em + ' EM</div></div><div class="nota ' + corClasse(b.classificacao) + '">' + fmtNota(b.nota) + '</div></div>'; }).join('');
      o += '<h2>Plano de ação</h2>' + (r.acoes.length ? r.acoes.map(function (a) { return '<div class="card"><b>' + esc(a.bloco) + '</b><div>' + esc(a.descricao) + '</div><div class="mut peq">' + esc(a.responsavel) + ' · até ' + dataBR(a.prazo) + '</div></div>'; }).join('') : '<p class="mut">Sem plano de ação.</p>');
      o += '<h2>Itens a corrigir</h2>' + (r.respostas.length ? r.respostas.map(function (x) { return '<div class="card"><b>' + esc(x.codigo) + '</b> ' + esc(x.descricao) + ' <span class="tag ' + (x.resposta === 'Não conforme' ? 'bad' : 'warn') + '">' + esc(x.resposta) + '</span><div class="mut peq">' + esc(x.obs) + '</div></div>'; }).join('') : '<p class="mut">Nada pendente nesta visita.</p>');
      o += '<button class="btn sec bloco" data-act="abrir-pdf" data-id="' + esc(vv.visitaId) + '">Abrir relatório em PDF</button>';
      if (papel() === 'unidade' && vv.aceite !== 'Aceito') o += '<div class="card"><label class="chk"><input type="checkbox" id="ac-ok"> Li o relatório, analisei e estou ciente do plano de ação.</label><button class="btn grande bloco" data-act="aceitar-logado" data-id="' + esc(vv.visitaId) + '">Registrar aceite</button></div>';
      render(o + '</main>');
    }).catch(function (e) { render('<main>' + topo('Visita', '/') + '<p class="erro">' + (e.offline ? 'Conecte-se à internet para ver o detalhe da visita.' : esc(e.erro)) + '</p></main>'); });
  };
  ACOES['abrir-pdf'] = function (el) {
    el.disabled = true; el.textContent = 'Baixando…';
    Core.chamar('pdf', { visitaId: el.dataset.id }).then(function (r) {
      var bin = atob(r.b64), arr = new Uint8Array(bin.length); for (var i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
      var url = URL.createObjectURL(new Blob([arr], { type: 'application/pdf' })); window.open(url, '_blank');
      el.disabled = false; el.textContent = 'Abrir relatório em PDF';
    }).catch(function (e) { el.disabled = false; el.textContent = 'Abrir relatório em PDF'; toast(e.offline ? 'Sem conexão.' : e.erro, 'erro'); });
  };
  ACOES['aceitar-logado'] = function (el) {
    if (!$('#ac-ok').checked) { toast('Marque a confirmação de leitura.', 'erro'); return; }
    Core.chamar('aceiteLogado', { visitaId: el.dataset.id }).then(function () { toast('Aceite registrado.'); return Core.atualizarBoot().then(function (b) { S.boot = b; rota(); }); }).catch(function (e) { toast(e.offline ? 'Sem conexão.' : e.erro, 'erro'); });
  };

  /* Página pública de aceite (link do e-mail) */
  TELAS.aceite = function (vid, sig) {
    render('<main class="centro">' + '<div class="card"><p class="mut">Carregando relatório…</p></div></main>');
    Core.chamar('aceiteInfo', { visitaId: vid, sig: sig }, true).then(function (r) {
      var v = r.visita;
      var o = '<main>' + '<header class="topo"><div class="tit">Aceite do relatório</div></header><div class="resumo"><div class="nota grande ' + corClasse(v.classificacao) + '">' + fmtNota(v.nota) + '<small>' + esc(v.classificacao) + '</small></div><div><b>' + esc(v.unidade) + '</b><div class="mut peq">' + esc(v.tipo) + ' · ' + dataBR(v.data) + ' · ' + esc(v.usuario) + '</div></div></div>';
      o += '<h2>Nota por bloco</h2>' + r.blocos.map(function (b) { return '<div class="item-lista"><div><b>' + esc(b.nome) + '</b><div class="mut peq">' + b.nc + ' NC · ' + b.em + ' EM</div></div><div class="nota ' + corClasse(b.classificacao) + '">' + fmtNota(b.nota) + '</div></div>'; }).join('');
      o += '<h2>Plano de ação</h2>' + (r.acoes.length ? r.acoes.map(function (a) { return '<div class="card"><b>' + esc(a.bloco) + '</b><div>' + esc(a.descricao) + '</div><div class="mut peq">' + esc(a.responsavel) + ' · até ' + dataBR(a.prazo) + '</div></div>'; }).join('') : '<p class="mut">Sem plano de ação nesta visita.</p>');
      if (v.aceite === 'Aceito') o += '<div class="alerta ok"><b>Aceite já registrado</b> por ' + esc(v.aceiteNome) + '.</div>';
      else o += '<div class="card"><label>Seu nome<input id="ac-nome" value="' + esc(r.gerente || '') + '"></label><label class="chk"><input type="checkbox" id="ac-ok"> Li o relatório, analisei e estou ciente do plano de ação.</label><button class="btn grande bloco" data-act="aceitar-link" data-v="' + esc(vid) + '" data-s="' + esc(sig) + '">Registrar aceite</button><p class="erro" id="ac-erro"></p></div>';
      render(o + '</main>');
    }).catch(function (e) { render('<main class="centro"><div class="card"><p class="erro">' + (e.offline ? 'Sem conexão. Abra o link novamente quando estiver online.' : esc(e.erro)) + '</p></div></main>'); });
  };
  ACOES['aceitar-link'] = function (el) {
    if (!$('#ac-ok').checked || !$('#ac-nome').value.trim()) { $('#ac-erro').textContent = 'Informe seu nome e marque a confirmação.'; return; }
    Core.chamar('aceiteConfirmar', { visitaId: el.dataset.v, sig: el.dataset.s, nome: $('#ac-nome').value.trim() }, true).then(function () { TELAS.aceite(el.dataset.v, el.dataset.s); }).catch(function (e) { $('#ac-erro').textContent = e.offline ? 'Sem conexão.' : e.erro; });
  };

  /* ================= EVENTOS ================= */
  document.addEventListener('click', function (e) {
    var el = e.target.closest('[data-act]'); if (!el) return;
    var f = ACOES[el.dataset.act]; if (f) { e.preventDefault(); f(el, e); }
  });
  document.addEventListener('change', function (e) {
    var el = e.target;
    if (el.dataset && el.dataset.actChange === 'add-foto') return addFotos(el);
    if (el.dataset && el.dataset.actChange === 'val-foto') return addFotosVal(el);
  });
  document.addEventListener('input', function (e) {
    var el = e.target, bind = el.dataset && el.dataset.bind; if (!bind || !S.cur) return;
    var d = S.cur;
    if (bind === 'obs' || bind === 'motivo') d.respostas[el.dataset.i][bind] = el.value;
    else if (bind === 'acao') { var a = d.acoes[el.dataset.b] || (d.acoes[el.dataset.b] = {}); a[el.dataset.f] = el.value; }
    else if (bind === 'obsGeral') d.obsGeral = el.value;
    salvarDraftLento();
    if (bind === 'acao' || bind === 'obs' || bind === 'motivo') { var em = el.classList && el.classList.contains('em-obs'); if (em) el.classList.toggle('falta', !String(el.value).trim()); recalcRevisao(); }
  });
  document.addEventListener('keydown', function (e) { if (e.key === 'Enter' && e.target.id === 'lg-pin') ACOES.entrar(); });

  /* ================= SINCRONIA ================= */
  function sincronizar(avisar) {
    if (!navigator.onLine) { if (avisar) toast('Sem internet no momento.', 'erro'); return Promise.resolve(); }
    var antes = JSON.stringify(S.boot) + S.fila.length;
    return Core.processQueue().then(atualizarLocal).then(function () {
      if (S.sess) return Core.atualizarBoot().then(function (b) { S.boot = b; }).catch(function (e) { if (e.auth) { S.sess = null; idb.del('kv', 'session'); } });
    }).then(function () { if (avisar) toast('Sincronizado.'); if (!/\/(visita|admin|nova|antes|liberacao|regfoto)/.test(location.hash) && (avisar || antes !== JSON.stringify(S.boot) + S.fila.length)) rota(); });
  }
  window.addEventListener('online', function () { S.online = true; sincronizar(); });
  window.addEventListener('offline', function () { S.online = false; if (!/\/(visita|admin|nova)/.test(location.hash)) rota(); });
  Core.aoMudar(function () { atualizarLocal().then(function () { if (/^#?\/?$|#\/pendencias/.test(location.hash)) rota(); }); });
  setInterval(function () { if (navigator.onLine && S.sess) { Core.processQueue().then(atualizarLocal); } }, 25000);
  window.addEventListener('beforeinstallprompt', function (e) { e.preventDefault(); S.instalar = e; });
  window.addEventListener('hashchange', rota);

  /* ================= INÍCIO ================= */
  function iniciar() {
    if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(function () { });
    Promise.all([idb.get('kv', 'session'), idb.get('kv', 'boot'), atualizarLocal(), idb.get('kv', 'marca')]).then(function (r) {
      S.sess = r[0] || null; S.boot = r[1] || null;
      var id = redeLink();
      if (!S.boot && r[3] && (!id || String(r[3].redeId).toUpperCase() === id)) aplicarMarca(r[3]);
      rota();
      if (S.sess && navigator.onLine) sincronizar();
    });
  }
  iniciar();
})();
