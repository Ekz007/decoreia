/* FiscalizaIA: NF-e de produtos (homologação). Cadastro fiscal, emissão de teste, lista e cancelamento. Só liga quando o servidor diz nfe:true. */
window.FINFe = function (X) {
  "use strict";
  var F = X.F, S = X.S, ROTAS = X.ROTAS, ACT = X.ACT, esc = X.esc, page = X.page, topo = X.topo, campo = X.campo, toast = X.toast, ir = X.ir, save = X.save, emp = X.emp, fmtISO = X.fmtISO;
  var $ = function (id) { return document.getElementById(id); }, val = function (id) { var e = $(id); return e ? e.value.trim() : ""; };
  var CSOSN = [["102", "102: Simples sem crédito de ICMS (o mais comum)"], ["101", "101: Simples com crédito de ICMS"], ["400", "400: não tributada pelo Simples"], ["500", "500: ICMS já cobrado por substituição"]];
  var ST = { autorizada: ["g", "Autorizada (teste)"], rejeitada: ["r", "Recusada"], enviada: ["y", "Enviada"], cancelada: ["", "Cancelada"], denegada: ["r", "Denegada"] };
  function fiscal() { return (emp() && emp().fiscal) || {}; }
  function perfilOk() { var f = fiscal(); return !!(f.ie && f.logradouro && f.numero && f.bairro && f.cep && f.codMunicipio && f.municipio && f.uf); }
  function semAcesso(t) {
    if (!Nuvem.logado()) { page(topo("NF-e", true) + "<h1>" + t + '</h1><p>Para emitir nota de produto você precisa de uma conta.</p><a class="btn" href="#/entrar?m=novo">Criar conta grátis</a>', "#/notas", true); return true; }
    return false;
  }
  var certOk = null;
  function certStatus() { return Nuvem.certificado().then(function (c) { certOk = !!c && new Date(c.valido_ate) > new Date() && F.soNum(c.cnpj) === F.soNum(emp().cnpj); return c; }).catch(function () { certOk = false; return null; }); }
  var item = function (ok, t, s, h) { return '<a class="tarefa ' + (ok ? "feito" : "") + '" href="' + h + '"><span class="e">' + (ok ? "✅" : "⬜") + '</span><span class="t"><b>' + t + "</b><span>" + s + "</span></span>›</a>"; };

  ROTAS.nfe = function () {
    if (semAcesso("Nota de produto (NF-e)")) return;
    page(topo("NF-e", true) + "<h1>Nota de produto (NF-e)</h1><p class=\"mut\">Carregando...</p>", "#/notas", true);
    var ativo = Nuvem.nfeAtiva();
    Promise.all([certStatus(), ativo ? Nuvem.receita("/v1/nfe/lista", {}).catch(function () { return { itens: [] }; }) : Promise.resolve({ itens: [] })]).then(function (r) {
      var l = r[1].itens || [], pronto = perfilOk() && certOk && ativo;
      page(topo("NF-e", true) + "<h1>Nota de produto (NF-e)</h1>" +
        '<div class="card lav"><span class="chip y">Modo de teste</span><p class="sm mut" style="margin:8px 0 0">As notas feitas aqui vão para o ambiente de teste da SEFAZ e <b>não têm valor fiscal</b>. A emissão de verdade é liberada depois que a primeira nota de uma empresa real for autorizada.</p></div>' +
        '<div class="card"><b>Deixe a empresa pronta</b></div>' +
        item(perfilOk(), "Dados fiscais da empresa", perfilOk() ? "Inscrição estadual e endereço ok" : "Inscrição estadual e endereço", "#/nfe-perfil") +
        item(!!certOk, "Certificado digital A1", certOk ? "Guardado e válido" : "Envie o e-CNPJ A1 da empresa", "#/certificado") +
        item(ativo, "Conexão com a SEFAZ", ativo ? "Servidor ligado" : "Estamos ativando", "#/nfe") +
        (pronto ? '<button class="btn" style="margin-top:14px" data-act="nfeNova">Emitir uma nota de teste</button>' : '<p class="sm mut" style="margin-top:14px">Complete os três itens acima para liberar a emissão de teste.</p>') +
        clientesNfe() +
        (l.length ? '<div class="card lista" style="margin-top:16px">' + l.map(function (n) { var s = ST[n.status] || ["", n.status]; return '<div class="it"><div><b>' + esc(n.destinatario || "Consumidor") + "</b><small>" + (n.modelo === 65 ? "NFC-e" : "NF-e") + " nº " + n.numero + " · " + esc((n.criada || "").slice(0, 10)) + (n.motivo && n.status !== "autorizada" && n.status !== "cancelada" ? " · " + esc(n.motivo) : "") + '</small></div><div style="text-align:right"><b>' + F.brl(n.valor) + '</b><br><span class="chip ' + s[0] + '">' + s[1] + "</span>" + '<br><span style="display:inline-flex;gap:6px;margin-top:6px;flex-wrap:wrap;justify-content:flex-end">' + (n.status === "autorizada" || n.status === "cancelada" ? '<button class="btn out" style="padding:4px 10px" data-act="nfePdf" data-arg="' + n.chave + '">PDF</button>' : "") + '<button class="btn out" style="padding:4px 10px" data-act="nfeDuplicar" data-arg="' + n.chave + '">Duplicar</button>' + (n.status === "autorizada" ? '<button class="btn out" style="padding:4px 10px" data-act="nfeCancelar" data-arg="' + n.chave + '">Cancelar</button>' : "") + "</span></div></div>"; }).join("") + "</div>" : ""), "#/notas", true);
    });
  };

  /* clientes para quem já emitimos NF-e/NFC-e (vem do que o app guardou ao emitir) */
  function clientesNfe() {
    var m = S.nfeModelos || {}, g = {};
    Object.keys(m).forEach(function (ch) { var x = m[ch], doc = F.soNum((x.d && x.d.doc) || ""); if (!doc) return; var k = doc; g[k] = g[k] || { doc: doc, nome: (x.d && x.d.nome) || "Cliente", n: 0, ult: ch }; g[k].n++; g[k].ult = ch; });
    var l = Object.keys(g).map(function (k) { return g[k]; });
    if (!l.length) return "";
    return '<div class="card lista" style="margin-top:16px"><b>Clientes para quem você já emitiu</b>' + l.map(function (c) { return '<div class="it"><div><b>' + esc(c.nome) + "</b><small>" + esc(F.maskDoc(c.doc)) + " · " + c.n + (c.n > 1 ? " notas" : " nota") + '</small></div><span style="display:inline-flex;gap:6px;flex-wrap:wrap;justify-content:flex-end"><button class="btn out" style="padding:4px 10px" data-act="nfeParaCliente" data-arg="' + c.doc + '">Nova nota</button><button class="btn out" style="padding:4px 10px" data-act="nfeDuplicar" data-arg="' + c.ult + '">Duplicar a última</button></span></div>'; }).join("") + "</div>";
  }
  ACT.nfeParaCliente = function (doc) { var m = S.nfeModelos || {}, achou = null; Object.keys(m).forEach(function (ch) { if (F.soNum((m[ch].d || {}).doc) === doc) achou = m[ch]; }); itens = []; modelo = achou && achou.modelo === 65 ? 65 : 55; window.__nfeD = achou ? { doc: F.maskDoc(doc), nome: achou.d.nome, destuf: achou.d.destuf } : {}; ir("#/nfe-nova"); };
  /* clientes das notas comuns (serviço/produto) com atalhos para emitir de novo */
  ROTAS["clientes-notas"] = function () {
    var cs = S.clientes || [], ns = S.notas || [];
    var linhas = cs.map(function (c) {
      var mine = ns.filter(function (x) { return x.clienteId === c.id && x.status !== "cancelada"; }).sort(function (a, b) { return b.data.localeCompare(a.data) || b.criado - a.criado; });
      var tot = mine.reduce(function (s, x) { return s + x.valor; }, 0);
      return '<div class="it"><div><b>' + esc(c.nome) + "</b><small>" + esc(F.maskDoc(c.doc || "")) + " · " + mine.length + (mine.length === 1 ? " nota" : " notas") + " · " + F.brl(tot) + '</small></div><span style="display:inline-flex;gap:6px;flex-wrap:wrap;justify-content:flex-end"><button class="btn out" style="padding:4px 10px" data-act="notaParaCliente" data-arg="' + c.id + '">Nova nota</button>' + (mine.length ? '<button class="btn out" style="padding:4px 10px" data-act="duplicarNota" data-arg="' + mine[0].id + '">Duplicar a última</button>' : "") + "</span></div>";
    }).join("");
    page(topo("Clientes", true) + "<h1>Para quem você emite</h1>" + (cs.length ? '<div class="card lista">' + linhas + "</div>" : '<div class="card lav"><b>Ainda não há clientes</b><p class="sm mut" style="margin:6px 0 0">Eles entram aqui quando você emite a primeira nota para alguém.</p></div>') + '<a class="btn out" href="#/nota">Emitir uma nota nova</a>', "#/notas", true);
  };
  ACT.notaParaCliente = function (id) { window.__notaDup = { clienteId: id, data: X.hojeISO() }; ir("#/nota"); };
  ROTAS["nfe-perfil"] = function () {
    if (semAcesso("Dados fiscais")) return;
    var f = fiscal(), e = emp();
    page(topo("Dados fiscais", true) + "<h1>Dados fiscais da empresa</h1><p class=\"mut\">São os dados que vão na NF-e, como aparecem no cadastro da SEFAZ. Buscando o endereço no CNPJ...</p>", "#/nfe", true);
    (f.logradouro ? Promise.resolve(null) : F.buscarCnpj(e.cnpj).catch(function () { return null; })).then(function (c) {
      var d = Object.assign({ ie: "", logradouro: c ? c.logradouro : "", numero: c ? c.numero : "", bairro: c ? c.bairro : "", cep: c ? F.maskCep(c.cep) : "", municipio: c ? c.municipio : e.municipio || "", uf: c ? c.uf : e.uf || "", codMunicipio: c ? c.codMunicipio : "", complemento: "" }, f);
      page(topo("Dados fiscais", true) + "<h1>Dados fiscais da empresa</h1><p class=\"mut\">Confira o endereço e informe a inscrição estadual. Tudo precisa estar igual ao cadastro da empresa na SEFAZ.</p>" +
        campo("ie", d, "Inscrição estadual (só números)", { im: "numeric", dica: "Quem não tem IE não consegue emitir NF-e. Peça ao contador ou veja na SEFAZ do seu estado." }) + campo("logradouro", d, "Rua") + campo("numero", d, "Número") + campo("complemento", d, "Complemento (opcional)") + campo("bairro", d, "Bairro") + campo("cep", d, "CEP", { mask: "cep", im: "numeric" }) + campo("municipio", d, "Cidade") + campo("uf", d, "Estado (sigla)", { ph: "SP" }) + campo("codMunicipio", d, "Código IBGE da cidade (7 números)", { im: "numeric", dica: "Ex.: São Paulo é 3550308." }) +
        '<div class="err" id="perr"></div><button class="btn" data-act="nfePerfilSalvar">Salvar</button>', "#/nfe", true);
    });
  };
  ACT.nfePerfilSalvar = function () {
    var g = function (n) { return val("f_" + n); }, d = { ie: F.soNum(g("ie")), logradouro: g("logradouro"), numero: g("numero"), complemento: g("complemento"), bairro: g("bairro"), cep: F.soNum(g("cep")), municipio: g("municipio"), uf: g("uf").toUpperCase(), codMunicipio: F.soNum(g("codMunicipio")) }, er = $("perr");
    if (d.ie.length < 8) { er.textContent = "Informe a inscrição estadual."; return; }
    if (!d.logradouro || !d.numero || !d.bairro || d.cep.length !== 8 || !d.municipio || d.uf.length !== 2) { er.textContent = "Complete o endereço (rua, número, bairro, CEP, cidade e estado)."; return; }
    if (d.codMunicipio.length !== 7) { er.textContent = "O código IBGE da cidade tem 7 números."; return; }
    S.empresa.fiscal = d; save(); toast("Dados salvos"); ir("#/nfe");
  };

  var itens = [], modelo = 55;
  ROTAS["nfe-nova"] = function () {
    if (semAcesso("NF-e de teste")) return;
    if (!perfilOk()) { ir("#/nfe-perfil"); return; }
    if (!itens.length) itens = [{ descricao: "", ncm: "", qtd: "1", valor: "", csosn: "102" }];
    var d = window.__nfeD || {};
    var blocoItens = itens.map(function (it, i) { return '<div class="card"><b>Produto ' + (i + 1) + "</b>" + campo("i" + i + "_descricao", { ["i" + i + "_descricao"]: it.descricao }, "O que é") + campo("i" + i + "_ncm", { ["i" + i + "_ncm"]: it.ncm }, "NCM (8 números)", { im: "numeric", dica: "Código do produto na tabela da Receita." }) + campo("i" + i + "_qtd", { ["i" + i + "_qtd"]: it.qtd }, "Quantidade", { im: "decimal" }) + campo("i" + i + "_valor", { ["i" + i + "_valor"]: it.valor }, "Preço de cada unidade (R$)", { im: "decimal" }) + '<label class="l" for="i' + i + '_csosn">Imposto (CSOSN)</label><select id="i' + i + '_csosn">' + CSOSN.map(function (o) { return '<option value="' + o[0] + '"' + (o[0] === it.csosn ? " selected" : "") + ">" + o[1] + "</option>"; }).join("") + "</select>" + (itens.length > 1 ? '<button class="btn out" style="margin-top:8px" data-act="nfeTirar" data-arg="' + i + '">Tirar este produto</button>' : "") + "</div>"; }).join("");
    page(topo("NF-e de teste", true) + "<h1>NF-e de teste</h1><div class=\"card lav\"><span class=\"chip y\">Sem valor fiscal</span></div>" +
      '<div class="card"><b>Tipo de nota</b><div class="gap" style="margin-top:8px"><button class="opt ' + (modelo === 55 ? "sel" : "") + '" data-act="nfeModelo" data-arg="55"><div><b>NF-e</b><span class="d">Venda para empresa ou pessoa, com nome e endereço</span></div></button><button class="opt ' + (modelo === 65 ? "sel" : "") + '" data-act="nfeModelo" data-arg="65"><div><b>NFC-e (cupom)</b><span class="d">Venda de balcão para o consumidor. Só em São Paulo por enquanto</span></div></button></div>' + (modelo === 65 && fiscal().uf !== "SP" ? '<p class="neg sm">A NFC-e ainda não está disponível para o seu estado.</p>' : "") + "</div>" +
      '<div class="card"><b>' + (modelo === 65 ? "Quem compra (opcional)" : "Quem compra") + "</b>" + campo("doc", d, modelo === 65 ? "CPF na nota (pode deixar em branco)" : "CPF ou CNPJ", { mask: "doc", im: "numeric" }) + campo("nome", d, "Nome") + (modelo === 55 ? campo("destuf", d, "Estado do cliente (sigla)", { ph: fiscal().uf || "SP" }) : "") + "</div>" + blocoItens +
      '<button class="btn out" data-act="nfeMais">Adicionar outro produto</button><div class="err" id="nerr"></div><div class="gap" style="margin-top:12px"><button class="btn out" data-act="nfeSimular">Só conferir</button><button class="btn" data-act="nfeEmitir">Enviar de teste</button></div><div id="nres"></div>', "#/nfe", true);
  };
  function lerForm() {
    window.__nfeD = { doc: val("f_doc"), nome: val("f_nome"), destuf: val("f_destuf") };
    itens = itens.map(function (it, i) { return { descricao: val("f_i" + i + "_descricao"), ncm: val("f_i" + i + "_ncm"), qtd: val("f_i" + i + "_qtd") || "1", valor: val("f_i" + i + "_valor"), csosn: ($("i" + i + "_csosn") || {}).value || "102" }; });
  }
  ACT.nfeMais = function () { lerForm(); itens.push({ descricao: "", ncm: "", qtd: "1", valor: "", csosn: "102" }); X.rota(); };
  ACT.nfeTirar = function (i) { lerForm(); itens.splice(Number(i), 1); X.rota(); };
  function corpo() {
    lerForm(); var f = fiscal(), e = emp(), d = window.__nfeD, doc = F.soNum(d.doc), uf = (d.destuf || f.uf || "").toUpperCase();
    if (modelo === 55 && doc.length !== 11 && doc.length !== 14) throw new Error("Informe o CPF ou o CNPJ de quem compra.");
    if (modelo === 55 && !d.nome) throw new Error("Informe o nome de quem compra.");
    if (modelo === 65 && doc && doc.length !== 11) throw new Error("O CPF na nota tem 11 números.");
    var its = itens.map(function (it, i) {
      var q = F.parseValor(it.qtd), v = F.parseValor(it.valor);
      if (!it.descricao) throw new Error("Produto " + (i + 1) + ": diga o que é."); if (F.soNum(it.ncm).length !== 8) throw new Error("Produto " + (i + 1) + ": o NCM tem 8 números."); if (!(q > 0) || !(v > 0)) throw new Error("Produto " + (i + 1) + ": confira quantidade e preço.");
      return { descricao: it.descricao, ncm: F.soNum(it.ncm), qtd: q, valorUn: v, csosn: it.csosn, un: "UN" };
    });
    var end = { logradouro: f.logradouro, numero: f.numero, complemento: f.complemento, bairro: f.bairro, codMunicipio: f.codMunicipio, municipio: f.municipio, uf: f.uf, cep: f.cep };
    return { modelo: modelo, emitente: { razao: e.razao || e.nome, fantasia: e.fantasia, ie: f.ie, endereco: end }, destinatario: modelo === 65 ? (doc ? { doc: doc, nome: d.nome || "Consumidor" } : undefined) : { doc: doc, nome: d.nome, indIE: 9, endereco: Object.assign({}, end, { uf: uf }) }, itens: its };
  }
  function rodar(rota, bt) {
    var er = $("nerr"), b; er.textContent = ""; try { b = corpo(); } catch (x) { er.textContent = x.message; return; }
    var rot = bt.textContent; bt.disabled = true; bt.textContent = "Enviando...";
    Nuvem.receita(rota, b).then(function (r) {
      bt.disabled = false; bt.textContent = rot;
      if (rota.indexOf("simular") > -1) $("nres").innerHTML = '<div class="card ' + (r.ok ? "" : "lav") + '"><b>' + (r.ok ? "Está tudo certo para enviar" : "Tem algo errado") + '</b><p class="sm mut" style="margin:6px 0 0">' + esc(r.ok ? r.aviso : (r.erros || []).join(" ")) + "</p></div>";
      else { guardarModelo(r.chave, b); $("nres").innerHTML = '<div class="card ' + (r.status === "autorizada" ? "" : "lav") + '"><span class="chip ' + (ST[r.status] || [""])[0] + '">' + esc((ST[r.status] || ["", r.status])[1]) + "</span><p class=\"sm\" style=\"margin:8px 0 0\"><b>" + esc(r.cStat + ": " + r.motivo) + '</b></p><p class="sm mut">Nota nº ' + r.numero + ". Teste, sem valor fiscal.</p>" + explica(r.cStat) + '<a class="btn out" href="#/nfe">Ver minhas notas</a></div>'; }
    }).catch(function (x) { bt.disabled = false; bt.textContent = rot; er.textContent = x.message; });
  }
  function guardarModelo(chave, b) { if (!chave) return; S.nfeModelos = S.nfeModelos || {}; S.nfeModelos[chave] = { modelo: modelo, d: window.__nfeD, itens: itens.map(function (i) { return Object.assign({}, i); }) }; var ks = Object.keys(S.nfeModelos); if (ks.length > 50) delete S.nfeModelos[ks[0]]; save(); }
  ACT.nfeNova = function () { itens = []; modelo = 55; window.__nfeD = {}; ir("#/nfe-nova"); };
  ACT.nfeModelo = function (m) { lerForm(); modelo = Number(m) === 65 ? 65 : 55; X.rota(); };
  ACT.nfeDuplicar = function (chave) { var m = (S.nfeModelos || {})[chave]; if (!m) { toast("Essa nota foi feita em outro aparelho e não guardei os itens. Faça uma nova."); return; } modelo = m.modelo === 65 ? 65 : 55; window.__nfeD = Object.assign({}, m.d); itens = m.itens.map(function (i) { return Object.assign({}, i); }); toast("Nota copiada. Confira e envie."); ir("#/nfe-nova"); };
  ACT.nfePdf = function (chave) { Nuvem.receita("/v1/nfe/danfe", { chave: chave }).then(function (r) { F.abrirPdfB64(r.pdf, r.nome); }).catch(function (e) { toast(e.message); }); };
  function explica(c) { var m = { "209": "A inscrição estadual não bate com a da SEFAZ. Confira o número em Dados fiscais.", "203": "A SEFAZ não reconhece a empresa como emitente de NF-e. É preciso ser credenciado na SEFAZ do seu estado.", "225": "A assinatura foi recusada. Envie o certificado de novo.", "280": "O certificado não é aceito. Use o e-CNPJ A1 da empresa." }; return m[c] ? '<p class="sm">' + m[c] + "</p>" : ""; }
  ACT.nfeSimular = function () { rodar("/v1/nfe/simular", document.querySelector("[data-act=nfeSimular]")); };
  ACT.nfeEmitir = function () { rodar("/v1/nfe/emitir", document.querySelector("[data-act=nfeEmitir]")); };
  ACT.nfeCancelar = function (chave) {
    var j = prompt("Por que está cancelando? (mínimo 15 letras)"); if (!j) return;
    Nuvem.receita("/v1/nfe/cancelar", { chave: chave, justificativa: j }).then(function (r) { toast(r.cancelada ? "Nota cancelada" : "A SEFAZ recusou: " + r.motivo); X.rota(); }).catch(function (e) { toast(e.message); });
  };
};
