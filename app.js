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
    var pri = lum(m.cor) > .5 ? m.destaque : m.cor, onpri = lum(pri) > .5 ? '#0D2036' : '#ffffff';
    var lk = lum(pri) > .5 ? '#222222' : pri;
    st.textContent = ':root{--az:' + m.cor + ';--ac:' + m.destaque + ';--onac:' + on + ';--pri:' + pri + ';--onpri:' + onpri + ';--lk:' + lk + ';--az2:' + lk + '}';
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

  /* ---------- ícones (linha, sem emojis) ---------- */
  var ICONES = {
    voltar: 'M15 5l-7 7 7 7', seta: 'M9 5l7 7-7 7', mais: 'M12 5v14M5 12h14', x: 'M6 6l12 12M18 6L6 18', check: 'M5 12.5l4.5 4.5L19 7.5',
    camera: 'M4 8.5h3l1.6-2.5h6.8L17 8.5h3V19H4zM12 16.2a3.2 3.2 0 100-6.4 3.2 3.2 0 000 6.4z',
    foto: 'M4 5h16v14H4zM4 16l5-5 4 4 3-3 4 4M9 9.5a1 1 0 100-2 1 1 0 000 2z',
    lixo: 'M4 7h16M9 7V4.5h6V7M6.5 7l.8 12.5h9.4L17.5 7', alerta: 'M12 4l9.5 16h-19zM12 10v4.5M12 17.4v.1',
    lock: 'M6 11h12v9H6zM8.5 11V8a3.5 3.5 0 017 0v3', grafico: 'M5 20v-6M12 20V5M19 20v-9',
    casa: 'M4 11l8-7 8 7M6 9.5V20h12V9.5M10 20v-5.5h4V20', lista: 'M9 6.5h11M9 12h11M9 17.5h11M4.5 6.5h.01M4.5 12h.01M4.5 17.5h.01',
    pasta: 'M3.5 6.5a1.5 1.5 0 011.5-1.5h4l2 2.2h8a1.5 1.5 0 011.5 1.5v9.8a1.5 1.5 0 01-1.5 1.5H5a1.5 1.5 0 01-1.5-1.5z',
    grade: 'M4.5 4.5h6v6h-6zM13.5 4.5h6v6h-6zM4.5 13.5h6v6h-6zM13.5 13.5h6v6h-6z', filtro: 'M4 7h16M7 12h10M10 17h4',
    busca: 'M11 18a7 7 0 100-14 7 7 0 000 14zM20 20l-4-4', usuario: 'M12 12a4 4 0 100-8 4 4 0 000 8zM4.5 20.5a7.5 7.5 0 0115 0',
    pdf: 'M7 3.5h7l4 4V20.5H7zM14 3.5v4h4', posto: 'M12 21s-6.5-5.8-6.5-10.5a6.5 6.5 0 0113 0C18.5 15.2 12 21 12 21zM12 12.5a2.2 2.2 0 100-4.4 2.2 2.2 0 000 4.4z',
    sair: 'M10 4.5H5.5v15H10M15 8l4 4-4 4M19 12H9', chave: 'M8.5 14.5a4 4 0 110-8 4 4 0 010 8zM11.5 11.5L20 20M16 16l2-2', sync: 'M20 11a8 8 0 00-14-4L4 9M4 4v5h5M4 13a8 8 0 0014 4l2-2M20 20v-5h-5',
    app: 'M7 3.5h10a1 1 0 011 1v15a1 1 0 01-1 1H7a1 1 0 01-1-1v-15a1 1 0 011-1zM11 17.5h2', msg: 'M4 5.5h16v11H9.5L5 20v-3.5H4z', envio: 'M4 12l16-7-6 15-3-6z'
  };
  function ic(n, c) { return '<svg class="i' + (c ? ' ' + c : '') + '" viewBox="0 0 24 24" aria-hidden="true"><path d="' + (ICONES[n] || '') + '"/></svg>'; }
  window.App.ic = ic;
  function iniciais(nome) { var p = String(nome || '?').match(/[A-Za-zÀ-ÿ]{2,}/g) || ['?']; return (p[0][0] + (p.length > 1 ? p[p.length - 1][0] : '')).toUpperCase(); }

  /* faixa de classificação: mostra onde a nota cai entre Crítico e Padrão (limites vêm da rede) */
  function faixaHtml(n) {
    var r = (S.boot && S.boot.rede) || {}, p = Number(r.faixaPadrao || 90), bo = Number(r.faixaBoa || 0), at = Number(r.faixaAtencao || 75), co = Number(r.faixaCorrecao || 60);
    var cortes = [[40, co, 'crit'], [co, at, 'bad']];
    if (bo > 0 && bo < p && bo > at) { cortes.push([at, bo, 'warn']); cortes.push([bo, p, 'good']); } else cortes.push([at, p, 'warn']);
    cortes.push([p, 100, 'ok']);
    var tem = n !== null && n !== undefined && !isNaN(n), pos = tem ? Math.max(0, Math.min(1, (Number(n) - 40) / 60)) * 100 : 0;
    return '<div class="faixa" aria-hidden="true">' + cortes.map(function (c) { return '<i class="c-' + c[2] + (tem && n >= c[0] && (n < c[1] || c[1] === 100) ? ' on' : '') + '" style="flex:' + (c[1] - c[0]) + '"></i>'; }).join('') + (tem ? '<span class="mk" style="left:' + pos + '%"></span>' : '') + '</div>';
  }
  window.App.faixaHtml = faixaHtml;
  function grupo(arr, vazio) { return arr.length ? '<div class="grupo">' + arr.join('') + '</div>' : (vazio ? '<div class="grupo"><div class="vazio">' + vazio + '</div></div>' : ''); }
  window.App.grupo = grupo;

  /* barra de navegação inferior, só nas telas principais de cada cargo */
  function navItens() {
    var b = S.boot, p = papel(), pend = b.pendencias.length;
    if (p === 'unidade') return [['/', 'Início', 'casa'], ['/pendencias', 'Pendências', 'lista', pend]];
    if (p === 'master' || p === 'dev') return [['/', 'Visão geral', 'grafico'], ['/pendencias', 'Pendências', 'lista', pend], ['/fotos', 'Fotos', 'foto'], ['/admin', 'Cadastros', 'grade']];
    var it = [['/', 'Início', 'casa']];
    if (b.unidades.length) it.push(['/regional', b.user.cargo === CARGO_VAREJO ? 'Varejo' : 'Regional', 'grafico']);
    it.push(['/pendencias', 'Pendências', 'lista', pend]);
    if (b.unidades.length) it.push(['/fotos', 'Fotos', 'foto']);
    return it;
  }
  var CARGO_VAREJO = 'Gerente de Varejo';
  function nav(ativo) {
    if (!S.boot) return '';
    return '<nav class="tabs" aria-label="Principal">' + navItens().map(function (x) {
      return '<button class="' + (x[0] === ativo ? 'on' : '') + '" data-act="ir" data-h="' + x[0] + '"' + (x[0] === ativo ? ' aria-current="page"' : '') + '>' + ic(x[2], 'g') + x[1] + (x[3] ? '<span class="n">' + (x[3] > 99 ? '99+' : x[3]) + '</span>' : '') + '</button>';
    }).join('') + '</nav>';
  }
  window.App.nav = nav;

  function topo(titulo, voltar) {
    var chips = '';
    if (!S.online) chips += '<span class="chip off">Offline</span>';
    var pend = S.fila.length;
    if (pend) chips += '<span class="chip sync">' + pend + ' a enviar</span>';
    return '<header class="topo">' + (voltar ? '<button class="ico" data-act="voltar" data-h="' + esc(voltar) + '" aria-label="Voltar">' + ic('voltar', 'g') + '</button>' : logoTopo()) +
      '<div class="tit">' + esc(titulo) + '</div><div class="chips">' + chips + '</div>' +
      (S.boot ? '<button class="eu" data-act="conta" aria-label="Conta e opções">' + esc(iniciais(S.boot.user.nome)) + '</button>' : '') + '</header>';
  }
  window.App.topo = topo;

  /* ---------- estado local ---------- */
  function atualizarLocal() {
    return Promise.all([idb.all('queue'), idb.all('drafts')]).then(function (r) {
      S.fila = r[0].filter(function (q) { return q.tipo !== 'foto' && q.tipo !== 'regfoto'; }); S.drafts = r[1];
    });
  }
  function salvarDraft() { if (!S.cur) return Promise.resolve(); S.cur.atualizadoEm = Date.now(); return idb.put('drafts', S.cur.id, S.cur); }
  var salvarDraftLento = debounce(salvarDraft, 200);
  /* gravação imediata sem travar a tela: se já há uma em andamento, repete ao terminar */
  var gravando = false, sujo = false;
  function salvarDraftAgora() {
    if (gravando) { sujo = true; return; }
    gravando = true;
    salvarDraft().catch(function () { }).then(function () { gravando = false; if (sujo) { sujo = false; salvarDraftAgora(); } });
  }
  /* ao sair/ocultar a página, grava na hora o que estiver pendente */
  function gravarAgora() { if (S.cur && S.cur.status === 'Rascunho') salvarDraft(); }
  window.addEventListener('pagehide', gravarAgora);
  document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'hidden') gravarAgora(); });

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
    var u = S.boot.user, mestre = papel() === 'master' || papel() === 'dev';
    function it(ic_, rot, attrs) { return '<button class="btn sec bloco" ' + attrs + '>' + ic(ic_) + rot + '</button>'; }
    var extra = '';
    if (mestre) {
      extra += it('grafico', 'Acompanhamento mensal', 'data-act="ir" data-h="/painel"');
      if (S.boot.rede && S.boot.rede.pastaDriveUrl) extra += '<a class="btn sec bloco" target="_blank" rel="noopener" href="' + esc(S.boot.rede.pastaDriveUrl) + '">' + ic('pasta') + 'Pasta da rede no Drive</a>';
      if (papel() === 'dev') extra += it('envio', 'Liberação e envios', 'data-act="ir" data-h="/liberacao"');
    }
    modal('<div class="menu"><div class="id"><div class="eu">' + esc(iniciais(u.nome)) + '</div><div><b>' + esc(u.nome) + '</b><div class="mut peq">' + esc(u.cargo) + '</div><div class="mut peq">' + esc(u.email) + '</div></div></div>' + extra +
      it('chave', 'Trocar PIN', 'data-act="trocar-pin"') +
      (S.instalar ? it('app', 'Instalar app no celular', 'data-act="instalar"') : '') +
      it('sync', 'Sincronizar agora', 'data-act="sync-agora"') +
      (papel() !== 'dev' ? it('msg', 'Sugerir melhoria', 'data-act="sugestao"') : '') +
      it('sair', 'Sair', 'data-act="sair"') + '<p class="mut peq centro-t">Versão ' + esc(S.boot.sistema.versao) + '</p>' + MARCA_RODAPE + '</div>');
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
    return '<button class="item-lista st-' + corClasse(v.classificacao) + '" data-act="ir" data-h="/detalhe/' + esc(v.visitaId) + '"><div><b>' + esc(v.unidade) + '</b><div class="mut peq">' + dataBR(v.data) + ' · ' + esc(v.tipo) + ' · ' + esc(v.usuario) + '</div></div><div class="nota ' + corClasse(v.classificacao) + '">' + fmtNota(v.nota) + '<small>' + esc(v.classificacao) + '</small></div></button>';
  }
  function atalho(icone, rot, sub, h) { return '<button class="atalho" data-act="ir" data-h="' + h + '"><span class="ic">' + ic(icone) + '</span><span><b>' + rot + '</b>' + (sub ? '<span class="s">' + sub + '</span>' : '') + '</span></button>'; }

  function homeVisitante() {
    var b = S.boot, f = faltantesLocal(), h = topo(b.sistema.nome);
    var rasc = S.drafts.filter(function (d) { return d.status === 'Rascunho'; });
    var fila = S.drafts.filter(function (d) { return d.status === 'Fila'; });
    var varejo = window.App.ehVarejo && window.App.ehVarejo() && b.unidades.length;
    var o = '<main>' + h;
    if (!b.checklist || !b.checklist.blocos.length) o += '<div class="alerta forte"><b>Não há checklist configurado para o cargo ' + esc(b.user.cargo) + '.</b> Fale com o administrador da rede.</div>';
    o += '<button class="cta" data-act="ir" data-h="/nova"' + (!b.unidades.length ? ' disabled' : '') + '><span>Nova visita<small>' + (b.unidades.length ? b.unidades.length + ' unidade(s) sob sua responsabilidade' : 'Nenhuma unidade vinculada ao seu usuário') + '</small></span>' + ic('mais') + '</button>';
    if (varejo) o += '<button class="btn sec bloco" data-act="ir" data-h="/regfoto">' + ic('camera') + 'Registro fotográfico da visita</button>';
    if (f && f.lista.length) {
      o += '<div class="alerta ' + (f.alerta ? 'forte' : '') + '"><b>' + (f.alerta ? (f.diasRestantes === 0 ? 'Hoje é o último dia do mês.' : 'Faltam ' + f.diasRestantes + ' dia(s) para encerrar o mês.') : 'Visitas completas do mês') + '</b> Sem visita completa: ' + f.lista.map(function (x) { return esc(x.nome); }).join(', ') + '.</div>';
    } else if (f) o += '<div class="alerta ok">Todas as unidades já têm a visita completa deste mês.</div>';
    if (fila.length || rasc.length) {
      o += '<h2>Em andamento</h2>' + grupo(fila.map(function (d) { return '<div class="item-lista"><div><b>' + esc(d.unidadeNome) + '</b><div class="mut peq">' + dataBR(d.data) + ' · ' + esc(d.tipo) + (S.online ? ' · enviando' : ' · será enviada ao conectar') + '</div></div><span class="tag warn">na fila</span></div>'; }).concat(rasc.map(function (d) {
        var pr = progresso(d);
        return '<div class="item-lista"><button class="lnk" data-act="ir" data-h="/visita/' + d.id + '"><b style="font-weight:600">' + esc(d.unidadeNome) + '</b><div class="mut peq" style="font-weight:400">Rascunho · ' + dataBR(d.data) + ' · ' + esc(d.tipo) + ' · ' + pr.feitos + '/' + pr.total + ' itens</div>' + (d.erroEnvio ? '<div class="erro peq" style="font-weight:400">' + esc(d.erroEnvio) + '</div>' : '') + '</button><button class="ico" data-act="apagar-rascunho" data-id="' + d.id + '" aria-label="Descartar rascunho">' + ic('lixo') + '</button></div>';
      })));
      if (fila.length) o += '<button class="btn sec bloco" data-act="sync-agora">Enviar agora</button>';
    }
    o += '<h2>Últimas visitas</h2>' + grupo(b.historico.slice(0, 6).map(cartaoHistorico), 'Nenhuma visita registrada ainda.');
    o += '</main>' + nav('/');
    render(o);
  }

  function homeUnidade() {
    var b = S.boot, o = '<main>' + topo(b.sistema.nome);
    var aceitar = b.historico.filter(function (v) { return v.aceite === 'Pendente'; });
    if (aceitar.length) o += '<div class="alerta forte"><b>' + aceitar.length + ' relatório(s) aguardando o seu aceite.</b></div>';
    o += '<h2>Relatórios das visitas</h2>' + grupo(b.historico.map(function (v) { return cartaoHistorico(v) + (v.aceite === 'Pendente' ? '<div class="sub" style="padding:0 16px 12px"><button class="btn" data-act="ir" data-h="/detalhe/' + esc(v.visitaId) + '">Ler e dar aceite</button></div>' : ''); }), 'Nenhum relatório recebido ainda.');
    render(o + '</main>' + nav('/'));
  }

  function homeGestao() {
    if (window.App.homeDiretor) return window.App.homeDiretor();
    var b = S.boot;
    render('<main>' + topo(b.sistema.nome) + '<h2>Últimas visitas</h2>' + grupo(b.historico.slice(0, 10).map(cartaoHistorico), 'Nenhuma visita registrada ainda.') + '</main>' + nav('/'));
  }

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
    render('<main>' + topo('Nova visita', '/') + '<label>Unidade<select id="nv-un">' + b.unidades.map(function (u) { return '<option value="' + esc(u.id) + '">' + esc(u.nome) + '</option>'; }).join('') + '</select></label>' +
      '<label>Tipo de visita</label><div class="seg"><label><input type="radio" name="nv-tipo" value="Completa" checked> <span><b>Completa</b><small>Todos os itens (mínimo 1 por mês)</small></span></label><label><input type="radio" name="nv-tipo" value="Resumida"> <span><b>Resumida</b><small>Principais pontos de cada bloco</small></span></label></div>' +
      '<label>Responsável da unidade acompanhou?<select id="nv-ac"><option>Sim</option><option>Parcial</option><option>Não</option></select></label>' +
      '<p class="mut peq" id="nv-gps">A localização do aparelho é registrada ao iniciar.</p><button class="btn grande bloco" data-act="iniciar-visita">Iniciar visita</button></main>');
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
    var o = '<div class="card pend' + (v ? ' venc' : '') + '"><div><b>' + esc(x.codigo) + '</b> ' + esc(x.descricao) + ' <span class="tag ' + (x.resposta === 'Não conforme' ? 'bad' : 'warn') + '">' + esc(x.resposta) + '</span></div>' + (x.obs ? '<div class="mut peq">' + esc(x.obs) + '</div>' : '');
    if (x.plano) o += '<div class="plano peq"><b>Plano:</b> ' + esc(x.plano) + '<br><b>Responsável:</b> ' + esc(x.responsavel) + ' · <b>prazo</b> ' + dataBR(x.prazo) + (v ? ' <span class="tag bad">vencido há ' + v + ' dia(s)</span>' : '') + '</div>';
    o += '<div class="linha"><button class="btn" data-act="validar-pend" data-id="' + esc(x.id) + '">Corrigido: validar</button>';
    if (modo === 'antes') o += '<button class="btn sec' + (mar === 'aberta' ? ' sel' : '') + '" data-act="manter-pend" data-id="' + esc(x.id) + '">' + (mar === 'aberta' ? 'Segue aberta' : 'Ainda aberta') + '</button>';
    return o + '</div></div>';
  }
  TELAS.antes = function () {
    if (!S.novo) return ir('/nova');
    var lista = pendenciasAbertasDa(S.novo.un), un = S.boot.unidades.filter(function (u) { return u.id === S.novo.un; })[0] || { nome: '' };
    var marc = S.revisao ? S.revisao.marcadas : {};
    var faltam = lista.filter(function (x) { return !marc[x.id]; }).length;
    var o = '<main>' + topo('Antes de começar', '/nova') + '<div class="alerta forte"><b>' + esc(un.nome) + ' tem ' + lista.length + ' ponto(s) da visita anterior sem validação.</b> Confira cada um no local: se foi corrigido, valide (pode anexar foto); se não, marque "ainda aberta".</div>';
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
      '<div class="linha"><label class="btn sec">' + ic('camera') + 'Tirar foto<input type="file" accept="image/*" capture="environment" data-act-change="val-foto" hidden></label><label class="btn sec">' + ic('foto') + 'Galeria<input type="file" accept="image/*" multiple data-act-change="val-foto" hidden></label></div>' +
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
      var o = '<main>' + topo(d.unidadeNome, '/') + (d.erroEnvio ? '<div class="alerta forte"><b>O servidor devolveu o envio:</b> ' + esc(d.erroEnvio) + '</div>' : '');
      var pct = pr.total ? Math.round(pr.feitos * 100 / pr.total) : 0;
      o += '<div class="hero"><div class="topl"><div><div class="rot">Visita ' + esc(d.tipo.toLowerCase()) + '</div><div class="num nota ' + corClasse(calc.classificacao) + '" style="text-align:left">' + fmtNota(calc.nota) + '</div><div class="cls nota ' + corClasse(calc.classificacao) + '" style="text-align:left;font-size:13px">' + esc(calc.classificacao || 'em andamento') + '</div></div><div class="lado"><b>' + pr.feitos + ' de ' + pr.total + '</b>itens respondidos</div></div>' + faixaHtml(calc.nota) + '<div class="barra"><i style="width:' + pct + '%"></i></div></div>';
      if (d.unidade.lat !== null && d.lat !== null) {
        var dist = Math.round(distanciaMetros(d.lat, d.lng, d.unidade.lat, d.unidade.lng));
        if (dist > d.unidade.raio) o += '<p class="peq erro">' + ic('alerta', 'p') + ' Localização a ' + dist + ' m da unidade, fora do raio de ' + d.unidade.raio + ' m.</p>';
        else o += '<p class="peq mut">' + ic('posto', 'p') + ' Localização confirmada (' + dist + ' m da unidade).</p>';
      } else if (d.lat === null) o += '<p class="peq erro">' + ic('alerta', 'p') + ' Sem localização registrada nesta visita.</p>';
      o += '<h2>Blocos</h2>' + grupo(d.checklist.blocos.map(function (b) {
        var its = efetivoItens_(b, d.tipo); if (!its.length) return '';
        var feitos = its.filter(function (i) { return d.respostas[i.id].resp; }).length;
        var cb = calc.blocos.filter(function (x) { return x.id === b.id; })[0];
        return '<button class="item-lista st-' + (feitos === its.length ? corClasse(cb.classificacao) : 'mut') + '" data-act="ir" data-h="/visita/' + d.id + '/b/' + b.id + '"><div><b>' + esc(b.nome) + '</b><div class="mut peq">' + (feitos === its.length ? 'Concluído · ' + its.length + ' itens' : feitos + ' de ' + its.length + ' itens') + '</div></div><div class="nota ' + corClasse(cb.classificacao) + '">' + (feitos ? fmtNota(cb.nota) : '') + '</div>' + ic('seta', 'seta') + '</button>';
      }).filter(String));
      o += '<button class="btn grande bloco" data-act="ir" data-h="/visita/' + d.id + '/revisar">Revisar e enviar</button><p class="mut peq centro-t">Tudo é salvo automaticamente. Você pode sair e voltar antes de enviar.</p></main>';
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
  /* um item do checklist: redesenhado sozinho a cada toque, sem recarregar a tela inteira */
  function htmlItem(d, bl, i) {
    var r = d.respostas[i.id], erro = errItem(i, r), tent = !!(S.tent && S.tent[d.id + '|' + bl.id]);
    var abertas = pendenciasAbertasDa(d.unidadeId).filter(function (x) { return x.itemId === i.id; })[0];
    var motivos = d.rede.motivosNA;
    var o = '<section class="item' + (tent && erro ? ' pend' : '') + '" data-i="' + esc(i.id) + '"><div class="cod">' + esc(i.codigo) + ' <span class="peso">· peso ' + i.peso + '</span></div><div class="desc">' + esc(i.descricao) + '</div>' + (abertas ? '<div class="badge-pend"><b>Ficou ' + esc(abertas.resposta.toLowerCase()) + ' na visita anterior:</b> ' + esc(abertas.obs) + '</div>' : '');
    if (i.verificar || i.criterio) o += '<details class="det"><summary>Como avaliar</summary>' + (i.verificar ? '<div class="ver"><b>Como verificar:</b> ' + esc(i.verificar) + '</div>' : '') + (i.criterio ? '<div class="crit"><b>Conforme quando:</b> ' + esc(i.criterio) + '</div>' : '') + '</details>';
    o += '<div class="resp">' + BTN.map(function (x) { return '<button class="r-' + x[1] + (r.resp === x[0] ? ' sel' : '') + '" data-act="resp" data-i="' + esc(i.id) + '" data-v="' + x[0] + '">' + x[0] + '</button>'; }).join('') + '</div>';
    if (r.resp === 'N/A') o += '<select data-bind="motivo" data-i="' + esc(i.id) + '"><option value="">Motivo do N/A…</option>' + motivos.map(function (m) { return '<option' + (r.motivo === m ? ' selected' : '') + '>' + esc(m) + '</option>'; }).join('') + '</select>';
    if (r.resp === 'Não conforme') o += '<textarea rows="2" placeholder="Observação (opcional)" data-bind="obs" data-i="' + esc(i.id) + '">' + esc(r.obs) + '</textarea>';
    if (r.resp && r.resp !== 'N/A') {
      var obrig = r.resp === 'Não conforme' && i.foto, sem = !(r.fotos || []).length;
      o += '<div class="fotos">' + (r.fotos || []).map(function (f) { return '<span class="foto"><img data-foto="' + f + '" alt="foto"><button data-act="del-foto" data-i="' + esc(i.id) + '" data-f="' + f + '" aria-label="Remover foto">' + ic('x') + '</button></span>'; }).join('') +
        '<label class="add-foto' + (obrig && sem ? ' falta' : '') + '">' + ic('camera') + (obrig && sem ? 'Foto obrigatória' : !sem ? 'Mais fotos' : 'Foto') + '<input type="file" accept="image/*" capture="environment" multiple data-act-change="add-foto" data-i="' + esc(i.id) + '" hidden></label></div>';
    }
    if (tent && erro) o += '<div class="obrig">' + ic('alerta', 'p') + esc(erro) + '</div>';
    return o + '</section>';
  }
  function atualizarItem(iid) {
    var d = S.cur, x = achaItem(d, iid), el = document.querySelector('section.item[data-i="' + iid.replace(/"/g, '\\"') + '"]');
    if (!x || !el) return false;
    var det = el.querySelector('details'), aberto = det && det.open;
    el.outerHTML = htmlItem(d, x.b, x.i);
    if (aberto) { var n = document.querySelector('section.item[data-i="' + iid.replace(/"/g, '\\"') + '"] details'); if (n) n.open = true; }
    carregarFotos(); return true;
  }
  function telaBloco(d, blocoId) {
    var bl = d.checklist.blocos.filter(function (x) { return x.id === blocoId; })[0];
    if (!bl) return ir('/visita/' + d.id);
    var its = efetivoItens_(bl, d.tipo), idx = d.checklist.blocos.indexOf(bl);
    var feitos = its.filter(function (i) { return d.respostas[i.id].resp; }).length;
    var o = '<main>' + topo(bl.nome, '/visita/' + d.id);
    o += '<div class="mut peq" style="margin:-4px 0 4px">Bloco ' + (idx + 1) + ' de ' + d.checklist.blocos.length + ' · ' + its.length + ' itens</div>';
    if (bl.glossario) o += '<details class="gloss"><summary>O que avaliar neste bloco</summary><p>' + esc(bl.glossario) + '</p></details>';
    o += its.map(function (i) { return htmlItem(d, bl, i); }).join('');
    var ant = d.checklist.blocos[idx - 1], prox = d.checklist.blocos[idx + 1];
    o += '<div class="linha nav">' + (ant ? '<button class="btn sec" data-act="ir" data-h="/visita/' + d.id + '/b/' + ant.id + '">Anterior</button>' : '<span></span>') + (prox ? '<button class="btn" data-act="prox" data-b="' + bl.id + '" data-h="/visita/' + d.id + '/b/' + prox.id + '">Próximo</button>' : '<button class="btn" data-act="prox" data-b="' + bl.id + '" data-h="/visita/' + d.id + '/revisar">Revisar</button>') + '</div></main>';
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
      h += '<div class="fotos">' + (r.fotos || []).map(function (f) { return '<span class="foto"><img data-foto="' + f + '" alt="foto"><button data-act="del-foto" data-i="' + esc(iid) + '" data-f="' + f + '" aria-label="Remover foto">' + ic('x') + '</button></span>'; }).join('') + '</div>' +
        '<div class="linha"><label class="btn sec' + (obrig && !tem ? ' falta' : '') + '">' + ic('camera') + (obrig && !tem ? 'Foto (obrigatória)' : 'Tirar foto') + '<input type="file" accept="image/*" capture="environment" data-act-change="add-foto" data-i="' + esc(iid) + '" hidden></label><label class="btn sec">' + ic('foto') + 'Galeria<input type="file" accept="image/*" multiple data-act-change="add-foto" data-i="' + esc(iid) + '" hidden></label></div>';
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
    var d = S.cur, iid = el.dataset.i, r = d.respostas[iid];
    r.resp = r.resp === el.dataset.v ? '' : el.dataset.v;
    if (r.resp !== 'N/A') r.motivo = '';
    if (!atualizarItem(iid)) rota();
    salvarDraftAgora();
  };
  ACOES['del-foto'] = function (el) {
    var iid = el.dataset.i, r = S.cur.respostas[iid]; r.fotos = r.fotos.filter(function (f) { return f !== el.dataset.f; });
    idb.del('fotos', el.dataset.f); salvarDraft().then(function () { if (!/\/revisar/.test(location.hash) && atualizarItem(iid)) return reabrirCorrecao(); rota(); reabrirCorrecao(); });
  };
  function addFotos(input) {
    var d = S.cur, iid = input.dataset.i, r = d.respostas[iid], arquivos = Array.prototype.slice.call(input.files);
    if (!arquivos.length) return;
    Promise.all(arquivos.map(function (f) { return comprimir(f).then(function (b) { var id = Core.uuid(); return idb.put('fotos', id, b).then(function () { r.fotos.push(id); }); }); }))
      .then(salvarDraft).then(function () { if (!/\/revisar/.test(location.hash) && atualizarItem(iid)) return reabrirCorrecao(); rota(); reabrirCorrecao(); }).catch(function () { toast('Não foi possível ler a foto.', 'erro'); });
  }

  /* ================= VISITA: REVISÃO E ENVIO ================= */
  function htmlErros(d, erros) {
    if (!erros.length) return '';
    var sem = {}, ordem = [], outros = [];
    erros.forEach(function (e) {
      if (e.item && /sem resposta/.test(e.msg)) { var x = achaItem(d, e.item); if (x) { if (!sem[x.b.id]) { sem[x.b.id] = { nome: x.b.nome, n: 0 }; ordem.push(x.b.id); } sem[x.b.id].n++; return; } }
      outros.push(e);
    });
    var li = ordem.map(function (id) { return '<li><button class="lnk" data-act="ir" data-h="/visita/' + d.id + '/b/' + id + '">' + esc(sem[id].nome) + ': ' + sem[id].n + ' item(ns) sem resposta</button></li>'; })
      .concat(outros.slice(0, 30).map(function (e) { return '<li>' + (e.item ? '<button class="lnk" data-act="corrigir" data-i="' + esc(e.item) + '">' + esc(e.msg) + '</button>' : '<button class="lnk" data-act="foco-bloco" data-b="' + esc(e.bloco) + '">' + esc(e.msg) + '</button>') + '</li>'; }));
    return '<div class="alerta forte"><b>' + erros.length + ' ponto(s) impedem o envio.</b> Toque para corrigir:<ul>' + li.join('') + '</ul></div>';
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
    o += '<div class="hero"><div class="topl"><div><div class="rot">Nota geral</div><div class="num nota ' + corClasse(calc.classificacao) + '" style="text-align:left">' + fmtNota(calc.nota) + '</div><div class="cls nota ' + corClasse(calc.classificacao) + '" style="text-align:left;font-size:13px">' + esc(calc.classificacao || '') + '</div></div><div class="lado">média dos blocos<br>conforme os pesos da rede</div></div>' + faixaHtml(calc.nota) + '</div>';
    o += '<div id="rv-erros">' + htmlErros(d, erros) + '</div>';
    o += '<h2>Blocos e plano de ação</h2>';
    d.checklist.blocos.forEach(function (bl) {
      var its = efetivoItens_(bl, d.tipo); if (!its.length) return;
      var cb = calc.blocos.filter(function (x) { return x.id === bl.id; })[0];
      var achados = its.filter(function (i) { var r = d.respostas[i.id].resp; return r === 'Não conforme' || r === 'Exige melhorias'; });
      var nas = its.filter(function (i) { return d.respostas[i.id].resp === 'N/A'; });
      o += '<div class="card"><div class="linha topo-b"><b>' + esc(bl.nome) + '</b><span class="nota ' + corClasse(cb.classificacao) + '">' + fmtNota(cb.nota) + '</span></div><div class="mut peq">' + cb.naoConformes + ' não conforme · ' + cb.exigeMelhorias + ' exige melhorias · ' + cb.naoAplica + ' N/A</div>';
      if (nas.length) o += '<ul class="achados">' + nas.map(function (i) { var r = d.respostas[i.id]; return '<li><b>' + esc(i.codigo) + '</b> ' + esc(i.descricao) + ' <span class="tag">N/A</span><select class="' + (r.motivo ? '' : 'falta') + '" data-bind="motivo" data-i="' + esc(i.id) + '"><option value="">Motivo do N/A (obrigatório)…</option>' + (d.rede.motivosNA || []).map(function (m) { return '<option' + (r.motivo === m ? ' selected' : '') + '>' + esc(m) + '</option>'; }).join('') + '</select></li>'; }).join('') + '</ul>';
      if (achados.length) {
        var a = d.acoes[bl.id] || (d.acoes[bl.id] = { descricao: '', responsavel: d.unidade.gerenteNome || '', prazo: maisDias(15) });
        o += '<ul class="achados">' + achados.map(function (i) { var r = d.respostas[i.id]; return '<li><b>' + esc(i.codigo) + '</b> ' + esc(i.descricao) + ' <span class="tag ' + (r.resp === 'Não conforme' ? 'bad' : 'warn') + '">' + esc(r.resp) + '</span>' + (r.resp === 'Exige melhorias' ? '<textarea rows="2" class="em-obs' + (String(r.obs || '').trim() ? '' : ' falta') + '" placeholder="Plano de ação: o que precisa melhorar (obrigatório)" data-bind="obs" data-i="' + esc(i.id) + '" id="em-' + esc(i.id) + '">' + esc(r.obs) + '</textarea>' : '<textarea rows="2" placeholder="Observação / plano de ação (opcional)" data-bind="obs" data-i="' + esc(i.id) + '">' + esc(r.obs) + '</textarea>') + '</li>'; }).join('') + '</ul>' +
          '<label>Plano de ação do bloco (opcional)<textarea rows="2" data-bind="acao" data-b="' + bl.id + '" data-f="descricao" placeholder="O que será feito para corrigir">' + esc(a.descricao) + '</textarea></label>' +
          '<div class="duas"><label>Responsável<input data-bind="acao" data-b="' + bl.id + '" data-f="responsavel" value="' + esc(a.responsavel) + '"></label><label>Prazo<input type="date" data-bind="acao" data-b="' + bl.id + '" data-f="prazo" value="' + esc(a.prazo) + '"></label></div>';
      }
      o += '</div>';
    });
    o += '<div class="card reservado"><div class="tt">' + ic('lock') + 'Relato reservado à direção</div><p class="mut peq">Comunicado entre você e a direção sobre a operação do posto, para registro interno: o que você quiser pontuar sobre a gestão e o que observou além do checklist. <b>Não vai para o gerente do posto</b>; fica no anexo enviado à direção e a você, e arquivado no Drive.</p><textarea rows="5" data-bind="obsGeral" placeholder="Breve relato da visita (opcional)">' + esc(d.obsGeral) + '</textarea></div>';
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
    var o = '<main>' + topo('Pendências abertas');
    if (!lista.length) o += '<div class="grupo"><div class="vazio">Nenhuma pendência aberta.</div></div>';
    b.unidades.forEach(function (u) {
      var ps = lista.filter(function (x) { return x.unidadeId === u.id; }); if (!ps.length) return;
      o += '<h2>' + esc(u.nome) + ' · ' + ps.length + '</h2>';
      ps.forEach(function (x) {
        o += papel() !== 'unidade' ? cartaoPend(x, 'lista') : '<div class="card"><div><b>' + esc(x.codigo) + '</b> ' + esc(x.descricao) + ' <span class="tag ' + (x.resposta === 'Não conforme' ? 'bad' : 'warn') + '">' + esc(x.resposta) + '</span></div><div class="mut peq">' + esc(x.obs) + ' · aberta em ' + dataBR(x.abertaEm) + '</div>' + (x.plano ? '<div class="plano peq"><b>Plano:</b> ' + esc(x.plano) + ' · prazo ' + dataBR(x.prazo) + '</div>' : '') + '</div>';
      });
    });
    render(o + '</main>' + nav('/pendencias'));
  };
  /* ================= DETALHE DE VISITA / ACEITE ================= */
  function heroVisita(vv, linha3) {
    return '<div class="hero"><div class="topl"><div><div class="rot">' + esc(vv.tipo) + ' · ' + esc(vv.cargo) + '</div><div class="num nota ' + corClasse(vv.classificacao) + '" style="text-align:left">' + fmtNota(vv.nota) + '</div><div class="cls nota ' + corClasse(vv.classificacao) + '" style="text-align:left;font-size:13px">' + esc(vv.classificacao) + '</div></div><div class="lado"><b>' + dataBR(vv.data) + '</b>' + esc(vv.usuario) + (linha3 ? '<br>' + linha3 : '') + '</div></div>' + faixaHtml(vv.nota) + '</div>';
  }
  window.App.heroVisita = heroVisita;
  TELAS.detalhe = function (p) {
    var id = p[0];
    render('<main>' + topo('Visita', '/') + '<p class="mut">Carregando…</p></main>');
    Core.chamar('detalheVisita', { visitaId: id }).then(function (r) {
      var vv = r.visita, o = '<main>' + topo(vv.unidade, '/');
      o += heroVisita(vv, 'Aceite: ' + (vv.aceite === 'Aceito' ? 'registrado por ' + esc(vv.aceiteNome) : 'pendente'));
      o += '<h2>Nota por bloco</h2>' + grupo(r.blocos.map(function (b) { return '<div class="item-lista st-' + corClasse(b.classificacao) + '"><div><b>' + esc(b.nome) + '</b><div class="mut peq">' + b.nc + ' não conforme · ' + b.em + ' exige melhorias</div></div><div class="nota ' + corClasse(b.classificacao) + '">' + fmtNota(b.nota) + '</div></div>'; }));
      o += '<h2>Plano de ação</h2>' + (r.acoes.length ? r.acoes.map(function (a) { return '<div class="card"><b>' + esc(a.bloco) + '</b><div>' + esc(a.descricao) + '</div><div class="mut peq">' + esc(a.responsavel) + ' · até ' + dataBR(a.prazo) + '</div></div>'; }).join('') : '<p class="mut">Sem plano de ação.</p>');
      o += '<h2>Itens a corrigir</h2>' + (r.respostas.length ? r.respostas.map(function (x) { return '<div class="card"><b>' + esc(x.codigo) + '</b> ' + esc(x.descricao) + ' <span class="tag ' + (x.resposta === 'Não conforme' ? 'bad' : 'warn') + '">' + esc(x.resposta) + '</span><div class="mut peq">' + esc(x.obs) + '</div></div>'; }).join('') : '<p class="mut">Nada pendente nesta visita.</p>');
      o += '<button class="btn sec bloco" data-act="abrir-pdf" data-id="' + esc(vv.visitaId) + '">' + ic('pdf') + 'Abrir relatório em PDF</button>';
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
      var o = '<main>' + '<header class="topo">' + logoTopo() + '<div class="tit">Aceite do relatório</div></header><h1>' + esc(v.unidade) + '</h1>' + heroVisita(v, '');
      o += '<h2>Nota por bloco</h2>' + grupo(r.blocos.map(function (b) { return '<div class="item-lista st-' + corClasse(b.classificacao) + '"><div><b>' + esc(b.nome) + '</b><div class="mut peq">' + b.nc + ' não conforme · ' + b.em + ' exige melhorias</div></div><div class="nota ' + corClasse(b.classificacao) + '">' + fmtNota(b.nota) + '</div></div>'; }));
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
