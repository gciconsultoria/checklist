/* ===== Regras de pontuação e validação (idêntico no app e no servidor) ===== */

function efetivoItens_(bloco, tipo) {
  return bloco.itens.filter(function (i) { return tipo !== 'Resumida' || i.resumida; });
}

function classificarNota(nota, rede) {
  if (nota === null || nota === undefined) return '';
  var p = Number(rede.faixaPadrao), a = Number(rede.faixaAtencao), c = Number(rede.faixaCorrecao);
  var bo = Number(rede.faixaBoa);
  if (nota >= p) return 'Padrão';
  if (bo > 0 && bo < p && nota >= bo) return 'Boa operação';
  if (nota >= a) return 'Atenção';
  if (nota >= c) return 'Correção necessária';
  return 'Crítico';
}

function calcularNotas(checklist, tipo, respostas, rede) {
  var vExige = Number(rede.valorExige);
  if (isNaN(vExige)) vExige = 0.5;
  var out = { blocos: [], nota: null, classificacao: '' };
  var somaPesoBloco = 0, somaPonderada = 0;
  checklist.blocos.forEach(function (b) {
    var itens = efetivoItens_(b, tipo);
    var pontos = 0, max = 0, nc = 0, ex = 0, na = 0, resp = 0;
    itens.forEach(function (i) {
      var r = respostas[i.id];
      if (!r || !r.resp) return;
      resp++;
      if (r.resp === 'N/A') { na++; return; }
      var v = r.resp === 'Conforme' ? 1 : r.resp === 'Exige melhorias' ? vExige : 0;
      if (r.resp === 'Não conforme') nc++;
      if (r.resp === 'Exige melhorias') ex++;
      pontos += v * Number(i.peso);
      max += Number(i.peso);
    });
    var nota = max > 0 ? (pontos / max) * 100 : null;
    out.blocos.push({
      id: b.id, nome: b.nome, peso: Number(b.peso), pontua: b.pontua,
      nota: nota, classificacao: classificarNota(nota, rede),
      pontos: pontos, max: max, total: itens.length, respondidos: resp,
      naoConformes: nc, exigeMelhorias: ex, naoAplica: na
    });
    if (b.pontua && nota !== null) { somaPesoBloco += Number(b.peso); somaPonderada += nota * Number(b.peso); }
  });
  if (somaPesoBloco > 0) out.nota = somaPonderada / somaPesoBloco;
  out.classificacao = classificarNota(out.nota, rede);
  return out;
}

/* fotos: {itemId: quantidade}. acoes: {blocoId: {descricao,responsavel,prazo}} */
function validarVisita(checklist, tipo, respostas, acoes, fotos) {
  var erros = [];
  checklist.blocos.forEach(function (b) {
    var temAchado = false;
    efetivoItens_(b, tipo).forEach(function (i) {
      var r = respostas[i.id];
      var rot = i.codigo + ' – ' + b.nome;
      if (!r || !r.resp) { erros.push({ bloco: b.id, item: i.id, msg: rot + ': sem resposta' }); return; }
      if (r.resp === 'Não conforme') {
        temAchado = true;
        if (!r.obs || !String(r.obs).trim()) erros.push({ bloco: b.id, item: i.id, msg: rot + ': Não conforme exige observação' });
        if (i.foto && !((fotos || {})[i.id] > 0)) erros.push({ bloco: b.id, item: i.id, msg: rot + ': Não conforme exige ao menos 1 foto' });
      } else if (r.resp === 'Exige melhorias') {
        temAchado = true;
        if (!r.obs || !String(r.obs).trim()) erros.push({ bloco: b.id, item: i.id, msg: rot + ': Exige melhorias pede observação' });
      } else if (r.resp === 'N/A') {
        if (!r.motivo) erros.push({ bloco: b.id, item: i.id, msg: rot + ': N/A exige motivo' });
      }
    });
    if (temAchado) {
      var a = (acoes || {})[b.id];
      if (!a || !String(a.descricao || '').trim() || !String(a.responsavel || '').trim() || !a.prazo)
        erros.push({ bloco: b.id, item: null, msg: b.nome + ': plano de ação do bloco incompleto (descrição, responsável e prazo)' });
    }
  });
  return erros;
}

function distanciaMetros(lat1, lng1, lat2, lng2) {
  var R = 6371000, rad = Math.PI / 180;
  var dLat = (lat2 - lat1) * rad, dLng = (lng2 - lng1) * rad;
  var a = Math.sin(dLat / 2) * Math.sin(dLat / 2) + Math.cos(lat1 * rad) * Math.cos(lat2 * rad) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}
