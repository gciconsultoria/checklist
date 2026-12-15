/* Núcleo: banco local (IndexedDB), chamadas ao backend e fila de envio offline.
   Sem dependência de DOM: roda no app e no service worker. */
(function (g) {
  var DB = 'checklist-v1', dbp = null, ouvintes = [];

  function abrir() {
    if (dbp) return dbp;
    dbp = new Promise(function (res, rej) {
      var r = indexedDB.open(DB, 1);
      r.onupgradeneeded = function () {
        var d = r.result;
        ['kv', 'drafts', 'queue', 'fotos'].forEach(function (s) { if (!d.objectStoreNames.contains(s)) d.createObjectStore(s); });
      };
      r.onsuccess = function () { res(r.result); };
      r.onerror = function () { rej(r.error); };
    });
    return dbp;
  }
  function tx(store, modo, fn) {
    return abrir().then(function (d) {
      return new Promise(function (res, rej) {
        var t = d.transaction(store, modo), req = fn(t.objectStore(store));
        t.oncomplete = function () { res(req && req.result !== undefined ? req.result : undefined); };
        t.onerror = function () { rej(t.error); };
        t.onabort = function () { rej(t.error); };
      });
    });
  }
  var idb = {
    get: function (s, k) { return tx(s, 'readonly', function (o) { return o.get(k); }); },
    put: function (s, k, v) { return tx(s, 'readwrite', function (o) { return o.put(v, k); }); },
    del: function (s, k) { return tx(s, 'readwrite', function (o) { return o.delete(k); }); },
    all: function (s) { return tx(s, 'readonly', function (o) { return o.getAll(); }).then(function (r) { return r || []; }); }
  };

  function avisar() { ouvintes.forEach(function (f) { try { f(); } catch (e) { } }); }
  function aoMudar(f) { ouvintes.push(f); }

  function uuid() {
    if (g.crypto && g.crypto.randomUUID) return g.crypto.randomUUID();
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function (c) { var r = Math.random() * 16 | 0; return (c === 'x' ? r : (r & 3 | 8)).toString(16); });
  }

  /* ---------- chamadas ao backend ---------- */
  function chamar(acao, dados, semToken) {
    var url = (g.CHECKLIST_CONFIG || {}).apiUrl;
    if (!url) return Promise.reject({ erro: 'Backend não configurado.' });
    return idb.get('kv', 'session').then(function (sess) {
      var corpo = Object.assign({ a: acao }, dados || {});
      if (!semToken && sess) corpo.t = sess.token;
      return fetch(url, { method: 'POST', body: JSON.stringify(corpo), redirect: 'follow' })
        .then(function (r) { return r.json(); })
        .catch(function () { throw { offline: true, erro: 'Sem conexão' }; });
    }).then(function (j) {
      if (!j.ok) { var e = { erro: j.err, erros: j.erros }; if (/Sessão/.test(j.err || '')) e.auth = true; throw e; }
      return j.data;
    });
  }

  /* ---------- fila de envio ---------- */
  function enfileirar(op) {
    op.id = op.id || uuid();
    op.ts = op.ts || Date.now();
    return idb.put('queue', op.id, op).then(function () { avisar(); return registrarSync(); });
  }
  function registrarSync() {
    try {
      if (g.registration && g.registration.sync) return g.registration.sync.register('enviar-fila');
      if (g.navigator && g.navigator.serviceWorker) return g.navigator.serviceWorker.ready.then(function (r) { return r.sync ? r.sync.register('enviar-fila') : null; }).catch(function () { });
    } catch (e) { }
    return Promise.resolve();
  }

  function blobParaBase64(blob) {
    return new Promise(function (res, rej) {
      var fr = new FileReader();
      fr.onload = function () { res(String(fr.result).split(',')[1]); };
      fr.onerror = function () { rej(fr.error); };
      fr.readAsDataURL(blob);
    });
  }

  function executar(it) {
    if (it.tipo === 'foto') {
      return idb.get('fotos', it.payload.fotoId).then(function (blob) {
        if (!blob) return null;
        return blobParaBase64(blob).then(function (b64) {
          return chamar('uploadFoto', Object.assign({ b64: b64, mime: blob.type || 'image/jpeg' }, it.payload));
        }).then(function () { return idb.del('fotos', it.payload.fotoId); });
      });
    }
    if (it.tipo === 'visita') {
      return chamar('enviarVisita', it.payload).then(function (r) {
        return idb.put('kv', 'enviada:' + it.payload.visitaId, { resultado: r, em: Date.now() })
          .then(function () { return idb.del('drafts', it.payload.visitaId); })
          .then(function () { return atualizarBoot().catch(function () { }); });
      });
    }
    if (it.tipo === 'regfoto') {
      return idb.get('fotos', it.payload.fotoId).then(function (blob) {
        if (!blob) return null;
        return blobParaBase64(blob).then(function (b64) {
          return chamar('registroFoto', Object.assign({ b64: b64, mime: blob.type || 'image/jpeg' }, it.payload));
        }).then(function () { return idb.del('fotos', it.payload.fotoId); });
      });
    }
    if (it.tipo === 'regfim') return chamar('registroFinalizar', it.payload).then(function (r) { return idb.put('kv', 'regok:' + it.payload.registroId, { r: r, em: Date.now() }); });
    if (it.tipo === 'pendencia') return chamar('resolverPendencia', it.payload);
    if (it.tipo === 'sugestao') return chamar('sugestao', it.payload);
    return Promise.resolve();
  }

  function falhaPermanente(it, e) {
    if (it.tipo === 'visita') {
      return idb.get('drafts', it.payload.visitaId).then(function (d) {
        if (!d) return;
        d.status = 'Rascunho';
        d.erroEnvio = (e.erros && e.erros.length ? e.erros.map(function (x) { return x.msg; }).slice(0, 6).join(' | ') : e.erro) || 'Falha no envio';
        return idb.put('drafts', d.id, d);
      });
    }
    return idb.put('kv', 'erroFila:' + it.id, { tipo: it.tipo, erro: e.erro, em: Date.now() });
  }

  var processando = false;
  function processarFila() {
    if (processando) return Promise.resolve();
    processando = true;
    function laco() {
      return idb.all('queue').then(function (itens) {
        itens.sort(function (a, b) { return a.ts - b.ts; });
        if (!itens.length) return;
        var it = itens[0];
        return executar(it).then(function () { return idb.del('queue', it.id); }).then(avisar).then(laco).catch(function (e) {
          if (e && (e.offline || e.auth)) { it.ultimoErro = e.erro; it.tentativas = (it.tentativas || 0) + 1; return idb.put('queue', it.id, it).then(function () { return { parou: true }; }); }
          return falhaPermanente(it, e || {}).then(function () { return idb.del('queue', it.id); }).then(avisar).then(laco);
        });
      });
    }
    return laco().then(function () { processando = false; avisar(); }, function () { processando = false; avisar(); });
  }

  function atualizarBoot() {
    return chamar('bootstrap').then(function (b) { return idb.put('kv', 'boot', b).then(function () { avisar(); return b; }); });
  }

  g.Core = { idb: idb, chamar: chamar, enfileirar: enfileirar, processQueue: processarFila, atualizarBoot: atualizarBoot, aoMudar: aoMudar, uuid: uuid, blobParaBase64: blobParaBase64 };
})(typeof self !== 'undefined' ? self : this);
