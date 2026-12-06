/* FiscalizaIA: integração com a Receita (Integra Contador, via servidor próprio). */
window.FIAReceita = function (X) {
  "use strict";
  var F = X.F, S = X.S, ROTAS = X.ROTAS, ACT = X.ACT, esc = X.esc, page = X.page, topo = X.topo, wiz = X.wiz, opts = X.opts, toast = X.toast, ir = X.ir, save = X.save, rota = X.rota, emp = X.emp, brl = F.brl, fmtISO = X.fmtISO;
  var $ = function (id) { return document.getElementById(id); };
  var cacheEstado = null, cacheNovas = { t: 0, n: 0 };

  function semAcesso(titulo) {
    if (!Nuvem.logado()) { page(topo("Receita", true) + "<h1>" + titulo + "</h1><p>Para falar com a Receita você precisa de uma conta.</p><a class=\"btn\" href=\"#/entrar?m=novo\">Criar conta grátis</a>", "#/mais", true); return true; }
    if (!Nuvem.receitaAtiva()) { page(topo("Receita", true) + "<h1>" + titulo + '</h1><div class="card lav"><b>Estamos ativando essa ligação</b><p class="sm mut" style="margin:8px 0 0">Em breve o FiscalizaIA vai gerar a guia, ler a caixa postal e conferir a situação da sua empresa direto na Receita. Enquanto isso, o app calcula o imposto e leva você ao portal oficial.</p></div><a class="btn" href="#/receita-autorizar">Já ir autorizando no e-CAC</a><a class="btn out" href="#/imposto">Calcular o imposto do mês</a>', "#/mais", true); return true; }
    return false;
  }
  function baixarPdf(b64, nome) { var bin = atob(b64), a = new Uint8Array(bin.length); for (var i = 0; i < bin.length; i++) a[i] = bin.charCodeAt(i); var u = URL.createObjectURL(new Blob([a], { type: "application/pdf" })); var w = window.open(u, "_blank"); if (!w) { var l = document.createElement("a"); l.href = u; l.download = nome; document.body.appendChild(l); l.click(); l.remove(); } }
  F.abrirPdfB64 = baixarPdf;
  function erroTela(e, titulo) { page(topo("Receita", true) + "<h1>" + titulo + '</h1><div class="card" style="border-color:var(--bad)"><b>Não deu certo</b><p class="sm" style="margin:8px 0 0">' + esc(e.message) + '</p></div><div class="gap"><button class="btn out" data-act="receitaTentar">Tentar de novo</button><a class="btn out" href="#/receita">Voltar</a></div>', "#/mais", true); }
  ACT.receitaTentar = function () { rota(); };

  /* ---------- central ---------- */
  ROTAS.receita = function () {
    if (semAcesso("Receita Federal")) return;
    page(topo("Receita", true) + "<h1>Receita Federal</h1><p class=\"mut\">Conferindo a ligação...</p>", "#/mais", true);
    Nuvem.receita("/v1/estado", {}).then(function (st) {
      cacheEstado = st; var mei = emp().regime === "mei";
      var item = function (ic, t, s, h, on) { return '<a class="tarefa ' + (on === false ? "feito" : "") + '" href="' + h + '"><span class="e">' + ic + '</span><span class="t"><b>' + t + "</b><span>" + s + "</span></span>›</a>"; };
      page(topo("Receita", true) + "<h1>Receita Federal</h1>" + '<div class="card ' + (st.conectado ? "" : "lav") + '"><span class="chip ' + (st.conectado ? "g" : "y") + '">' + (st.conectado ? "Conectado" : "Falta autorizar") + "</span><p class=\"sm mut\" style=\"margin:8px 0 0\">" + (st.conectado ? "O FiscalizaIA pode conferir a sua empresa e gerar as guias." : mei ? "A guia do MEI já funciona. Para ler a caixa postal e a situação fiscal, autorize no e-CAC." : "Para entregar a declaração, gerar a guia e ler a caixa postal, autorize o FiscalizaIA no e-CAC. É uma vez só.") + "</p>" + (st.conectado ? "" : '<a class="btn" style="margin-top:12px" href="#/receita-autorizar">Como autorizar</a>') + "</div>" +
        item("💸", "Gerar a guia do imposto", mei ? "DAS-MEI do mês" : "Declaração e DAS do Simples", "#/receita-das") +
        item("📨", "Caixa postal da Receita", "Mensagens e avisos", "#/receita-caixa", st.conectado || mei ? true : false) +
        item("🩺", "Situação fiscal", "Relatório oficial da empresa", "#/receita-situacao", st.conectado) +
        item("🗂️", "Declarações enviadas", mei ? "DASN-SIMEI" : "PGDAS-D", "#/receita-declaracoes", st.conectado || mei ? true : false), "#/mais", true);
    }).catch(function (e) { erroTela(e, "Receita Federal"); });
  };

  /* ---------- como autorizar ---------- */
  ROTAS["receita-autorizar"] = function () {
    if (!Nuvem.logado()) { page(topo("Autorizar", true) + "<h1>Conectar à Receita</h1><p>Para conectar a sua empresa você precisa de uma conta.</p><a class=\"btn\" href=\"#/entrar?m=novo\">Criar conta grátis</a>", "#/mais", true); return; }
    var padrao = { cnpjProcurador: PROCURADOR_CNPJ, nomeProcurador: PROCURADOR_NOME, servicos: SERVICOS_PADRAO(emp().regime === "mei") };
    var obter = Nuvem.receitaAtiva() ? Nuvem.receita("/v1/config").catch(function () { return padrao; }) : Promise.resolve(padrao);
    obter.then(function (c) { desenharAutorizar(c, Nuvem.receitaAtiva()); });
  };
  var PROCURADOR_CNPJ = "62147365000109", PROCURADOR_NOME = "SYNTHOR TECNOLOGIA EM INTELIGENCIA ARTIFICIAL LTDA";
  function SERVICOS_PADRAO(mei) { return mei ? ["Caixa Postal - Mensagens", "Situação Fiscal"] : ["Declarações - PGDAS-D e DEFIS", "Caixa Postal - Mensagens", "Situação Fiscal"]; }
  function desenharAutorizar(c, ativo) {
    var cnpj = F.maskCnpj(c.cnpjProcurador || PROCURADOR_CNPJ);
    var passo = function (n, t, d) { return '<div class="card"><div class="kv" style="border:0;padding:0"><span style="font-weight:800;color:var(--roxo);font-size:1.4rem;flex:none;width:36px">' + n + '</span><span style="flex:1"><b>' + t + '</b><br><span class="sm mut">' + d + "</span></span></div></div>"; };
    var servicos = (c.servicos || SERVICOS_PADRAO(false)).map(function (x) { return '<label class="kv" style="border:0;padding:4px 0"><input type="checkbox" class="svc" style="margin-right:10px"><span>' + esc(x) + "</span></label>"; }).join("");
    page(topo("Autorizar", true) + "<h1>Conectar à Receita</h1><p class=\"mut\">É uma procuração eletrônica no e-CAC. Você faz uma vez, leva uns 3 minutos e pode cancelar quando quiser. Você não precisa contratar nada no Serpro.</p>" +
      (emp().regime === "mei" ? '<div class="card"><b>A guia do MEI (DAS) você gera sem autorizar nada</b><p class="sm mut" style="margin:6px 0 0">Esta autorização é só para o app ler a caixa postal e a situação fiscal da sua empresa. É opcional.</p></div>' : "") +
      '<div class="card lav"><span class="sm mut">CNPJ que vai receber a procuração</span><div style="font-size:1.35rem;font-weight:800;margin:4px 0" id="cnpjProc">' + esc(cnpj) + '</div><span class="sm mut">' + esc(c.nomeProcurador || PROCURADOR_NOME) + '</span><div class="gap" style="margin-top:12px"><button class="btn" data-act="copiarCnpjProc">Copiar o CNPJ</button></div></div>' +
      passo(1, "Entre no e-CAC", "Acesse com a conta gov.br (prata ou ouro) ou com o certificado digital da empresa. MEI entra com o gov.br.") +
      passo(2, "Abra Procuração Eletrônica", "No menu, escolha Cadastros e depois Procuração Eletrônica. Toque em Nova Procuração.") +
      passo(3, "Cole o CNPJ de quem recebe", "Use o CNPJ do quadro lá em cima. Ele identifica o FiscalizaIA.") +
      '<div class="card"><b>4. Marque os serviços</b><p class="sm mut" style="margin:4px 0 8px">Toque para conferir um por um enquanto marca no e-CAC.</p>' + servicos + "</div>" +
      passo(5, "Confirme", "Escolha a validade (pode ser de 1 ano) e confirme. Depois volte aqui.") +
      '<div class="card lav"><b>Para o app emitir as notas de serviço por você (sem certificado)</b><p class="sm mut" style="margin:6px 0 8px">É uma segunda autorização, no Portal de Serviços da Receita: <b>Nova Autorização</b>, CNPJ ' + esc(cnpj) + ', serviço <b>NFS-e</b>. Com ela, a SYNTHOR emite em nome da sua empresa e você não precisa ter certificado digital.</p><a class="btn out" target="_blank" rel="noopener" href="https://servicos.receitafederal.gov.br/">Abrir o Portal de Serviços</a> <button class="btn" data-act="autorizeiNfse">' + (S.nfseAuto && S.nfseAuto.autorizou ? "Autorização anotada ✓" : "Já autorizei a NFS-e") + '</button></div>' +
      '<div class="gap"><a class="btn out" target="_blank" rel="noopener" href="https://cav.receita.fazenda.gov.br/">Abrir o e-CAC</a>' + (ativo ? '<button class="btn" data-act="receitaConferir">Já autorizei, conferir</button>' : '<button class="btn" data-act="autorizeiAviso">Já autorizei</button>') + '</div><div class="err" id="rerr"></div>' +
      '<div class="card" style="margin-top:14px"><b>Seus dados</b><p class="sm mut" style="margin:6px 0 0">O FiscalizaIA só consulta a sua empresa, só para o que você pede, e registra cada consulta. A Receita não deixa ninguém fazer esse passo por você, por isso ele é seu.</p></div>', "#/mais", true);
  }
  ACT.copiarCnpjProc = function () { var t = PROCURADOR_CNPJ; var ok = function () { toast("CNPJ copiado"); }; if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(F.maskCnpj(t)).then(ok, ok); else ok(); };
  ACT.autorizeiNfse = function () { S.nfseAuto = { autorizou: Date.now() }; save(); toast("Anotado. Agora o app emite as notas por você."); X.rota(); };
  ACT.autorizeiAviso = function () { S.receitaAutorizou = Date.now(); save(); toast("Anotado. Quando a conexão ficar ativa, o app confere sozinho."); ir("#/"); };
  ACT.receitaConferir = function () { var b = document.querySelector("[data-act=receitaConferir]"); b.disabled = true; b.textContent = "Conferindo..."; Nuvem.receita("/v1/estado", {}).then(function (st) { if (st.conectado) { toast("Conectado!"); ir("#/receita"); } else { b.disabled = false; b.textContent = "Já autorizei, conferir"; $("rerr").textContent = "Ainda não achei a procuração. Pode levar alguns minutos para aparecer. Tente de novo."; } }).catch(function (e) { b.disabled = false; b.textContent = "Já autorizei, conferir"; $("rerr").textContent = e.message; }); };

  /* ---------- guia do imposto ---------- */
  ROTAS["receita-das"] = function () {
    if (semAcesso("Guia do imposto")) return;
    var h = new Date(), mei = emp().regime === "mei", ms = [];
    for (var k = 1; k <= 6; k++) { var c = new Date(h.getFullYear(), h.getMonth() - k, 1); ms.push([c.getFullYear() + String(c.getMonth() + 1).padStart(2, "0"), F.MESES[c.getMonth()] + " de " + c.getFullYear(), "", "📅"]); }
    wiz({
      titulo: "Guia do imposto", nav: "#/mais", init: { periodo: ms[0][0] }, final: "Gerar a guia", steps: [
        { titulo: "De qual mês é a guia?", render: function (d) { return opts("periodo", ms, d.periodo); }, valida: function (d) { return d.periodo ? null : "Escolha o mês."; } }
      ],
      fim: function (d) { gerarDas(d.periodo); }
    });
  };
  function gerarDas(periodo) {
    page(topo("Guia do imposto", true) + '<div class="parabens"><div class="e">⏳</div><h1>Gerando a guia...</h1><p class="mut">Estamos pedindo à Receita. Pode levar até 30 segundos.</p></div>', "#/mais", true);
    Nuvem.receita("/v1/das", { periodo: periodo }).then(function (r) {
      var id = "das-" + periodo.slice(0, 4) + "-" + Number(periodo.slice(4));
      S.guias[id] = Object.assign({}, S.guias[id], { gerada: true, valor: r.valor || (S.guias[id] || {}).valor || 0, geradaEm: Date.now() }); save();
      window.__ultimaGuia = r;
      page(topo("Guia do imposto", true) + '<div class="parabens"><div class="e">✅</div><h1>Guia pronta</h1><p class="mut">' + F.MESES[Number(periodo.slice(4)) - 1] + " de " + periodo.slice(0, 4) + (r.valor ? " · " + brl(r.valor) : "") + '</p></div><div class="gap"><button class="btn" data-act="abrirGuia">Abrir a guia (PDF)</button>' + (r.codigoBarras ? '<button class="btn out" data-act="copiar" data-txt="' + esc(r.codigoBarras) + '" data-msg="Código de barras copiado">Copiar o código de barras</button>' : "") + '<button class="btn out" data-act="guiaPaga" data-arg="' + id + '">Já paguei</button><a class="btn out" href="#/receita">Voltar</a></div><p class="sm mut" style="margin-top:12px">Pague no app do seu banco, com o código de barras da guia ou pelo QR Code do PDF.</p>', "#/mais", true);
    }).catch(function (e) { if (e.codigo === "sem_declaracao") { semDeclaracao(periodo); } else erroTela(e, "Guia do imposto"); });
  }
  ACT.abrirGuia = function () { var r = window.__ultimaGuia; if (r && r.pdf) baixarPdf(r.pdf, r.nome || "guia.pdf"); };
  ACT.guiaPaga = function (id) { S.guias[id] = Object.assign({}, S.guias[id], { pago: true, quando: Date.now() }); S.feitos[id] = true; save(); toast("Marcado como pago"); ir("#/receita"); };
  function semDeclaracao(periodo) { page(topo("Guia do imposto", true) + "<h1>Falta a declaração do mês</h1><p>Para o Simples Nacional, a Receita só gera a guia depois que a declaração do mês é entregue.</p><a class=\"btn\" href=\"#/receita-declarar?p=" + periodo + '">Entregar a declaração de ' + F.MESES[Number(periodo.slice(4)) - 1] + '</a><a class="btn out" href="#/receita">Voltar</a>', "#/mais", true); }

  /* ---------- caixa postal ---------- */
  ROTAS["receita-caixa"] = function () {
    if (semAcesso("Caixa postal")) return;
    page(topo("Caixa postal", true) + "<h1>Caixa postal da Receita</h1><p class=\"mut\">Buscando as mensagens...</p>", "#/mais", true);
    Nuvem.receita("/v1/caixa", { lidas: "todas" }).then(function (r) {
      var l = r.mensagens || [];
      page(topo("Caixa postal", true) + "<h1>Caixa postal da Receita</h1>" + (l.length ? '<div class="card lista">' + l.map(function (m) { return '<a class="it" style="text-decoration:none;color:inherit" href="#/receita-msg/' + encodeURIComponent(m.id) + '"><div><b>' + (m.lida ? "" : '<span class="chip y" style="margin-right:6px">Nova</span>') + esc(m.assunto || "Mensagem") + "</b><small>" + esc(m.data || "") + " · " + esc(m.origem || "Receita Federal") + "</small></div>›</a>"; }).join("") + "</div>" : '<div class="vazio"><div class="e">📭</div><p>Nenhuma mensagem.</p></div>'), "#/mais", true);
    }).catch(function (e) { erroTela(e, "Caixa postal"); });
  };
  ROTAS["receita-msg"] = function (p, q) {
    if (semAcesso("Mensagem")) return;
    if (q.get("abrir") !== "1") { page(topo("Mensagem", true) + '<h1>Abrir a mensagem?</h1><div class="card lav"><b>Atenção</b><p class="sm mut" style="margin:6px 0 0">Ao abrir uma mensagem da Receita, ela passa a valer como <b>ciência</b> (você tomou conhecimento), igual a abrir no e-CAC. Prazos podem começar a contar.</p></div><div class="gap"><a class="btn" href="#/receita-msg/' + p[0] + '?abrir=1">Abrir e dar ciência</a><a class="btn out" href="#/receita-caixa">Voltar</a></div>', "#/mais", true); return; }
    Nuvem.receita("/v1/caixa/detalhe", { id: decodeURIComponent(p[0]) }).then(function (m) { page(topo("Mensagem", true) + "<h1>" + esc(m.assunto || "Mensagem") + '</h1><p class="mut">' + esc(m.data || "") + '</p><div class="card" style="white-space:pre-wrap">' + esc(m.corpo || "") + "</div>", "#/mais", true); }).catch(function (e) { erroTela(e, "Mensagem"); });
  };

  /* ---------- situação fiscal ---------- */
  ROTAS["receita-situacao"] = function () {
    if (semAcesso("Situação fiscal")) return;
    page(topo("Situação fiscal", true) + '<div class="parabens"><div class="e">🩺</div><h1>Conferindo a Receita...</h1><p class="mut">A Receita monta o relatório na hora. Pode levar um minuto.</p></div>', "#/mais", true);
    Nuvem.receita("/v1/situacao", {}).then(function (r) {
      window.__sitfis = r; S.feitos["sitfis-ultima"] = Date.now(); save();
      page(topo("Situação fiscal", true) + "<h1>Situação fiscal</h1>" + '<div class="card"><span class="chip ' + (r.regular === false ? "r" : "g") + '">' + (r.regular === false ? "Há pendências" : "Relatório emitido") + "</span><p class=\"sm mut\" style=\"margin:8px 0 0\">" + esc(r.resumo || "Abra o relatório oficial da Receita para ver cada item.") + '</p></div><div class="gap"><button class="btn" data-act="abrirSitfis">Abrir o relatório (PDF)</button><a class="btn out" href="#/receita">Voltar</a></div>', "#/mais", true);
    }).catch(function (e) { erroTela(e, "Situação fiscal"); });
  };
  ACT.abrirSitfis = function () { var r = window.__sitfis; if (r && r.pdf) baixarPdf(r.pdf, "situacao-fiscal.pdf"); };

  /* ---------- declarações enviadas ---------- */
  ROTAS["receita-declaracoes"] = function () {
    if (semAcesso("Declarações")) return;
    var ano = new Date().getFullYear(), mei = emp().regime === "mei";
    page(topo("Declarações", true) + "<h1>Declarações enviadas</h1><p class=\"mut\">Buscando...</p>", "#/mais", true);
    Nuvem.receita("/v1/declaracoes", { ano: ano }).then(function (r) {
      var l = r.itens || [];
      page(topo("Declarações", true) + "<h1>Declarações de " + ano + "</h1>" + (l.length ? '<div class="card lista">' + l.map(function (i) { return '<div class="it"><div><b>' + esc(i.periodo || i.ano) + "</b><small>" + esc(i.data || "") + (i.numero ? " · nº " + esc(i.numero) : "") + "</small></div>" + (i.valor ? "<b>" + brl(i.valor) + "</b>" : "") + "</div>"; }).join("") + "</div>" : '<div class="vazio"><div class="e">🗂️</div><p>Nenhuma declaração encontrada neste ano.</p></div>') + (mei ? '<a class="btn" href="#/receita-dasn">Entregar a declaração anual (DASN-SIMEI)</a>' : '<a class="btn" href="#/receita-declarar">Entregar a declaração do mês</a>'), "#/mais", true);
    }).catch(function (e) { erroTela(e, "Declarações"); });
  };


  /* ---------- entregar a declaração mensal (Simples) ---------- */
  var DEC = null;
  function atividadeOpts() {
    var e = emp(), a = e.atividade, an = e.anexo, o = [];
    if (a === "comercio" || a === "ambos") o.push(["comercio", "Revenda de mercadorias", "Venda no Brasil", "🛍️"]);
    if (a === "industria") o.push(["industria", "Venda de produtos que a empresa fabrica", "Venda no Brasil", "🏭"]);
    if (a === "servico" || a === "ambos") { if (an === "IV") o.push(["servico_anexo4", "Serviço (obra, limpeza, vigilância)", "Anexo IV", "🧱"]); else { o.push(["servico_anexo3", "Serviço, imposto pelo Anexo III", "Sem Fator R", "💼"]); if (an === "III_V" || a === "ambos") o.push(["servico_fator_r", "Serviço com Fator R", "A Receita escolhe entre Anexo III e V", "📊"]); } }
    return o.length ? o : [["servico_anexo3", "Serviço", "", "💼"]];
  }
  function mesesAnteriores(pa) { var a = Number(pa.slice(0, 4)), m = Number(pa.slice(4)), out = []; for (var i = 12; i >= 1; i--) { var d = new Date(a, m - 1 - i, 1); out.push(d.getFullYear() * 100 + d.getMonth() + 1); } return out; }
  ROTAS["receita-declarar"] = function (p, q) {
    if (semAcesso("Declaração do mês")) return;
    if (emp().regime === "mei") { page(topo("Declaração", true) + '<h1>O MEI não declara todo mês</h1><p>O MEI paga o DAS mensal e entrega a declaração anual (DASN-SIMEI).</p><a class="btn" href="#/receita-dasn">Declaração anual</a>', "#/mais", true); return; }
    var h = new Date(), pa0 = q.get("p") || (function () { var c = new Date(h.getFullYear(), h.getMonth() - 1, 1); return c.getFullYear() + String(c.getMonth() + 1).padStart(2, "0"); })();
    var rec = F.receitasPorMes(), k = pa0.slice(0, 4) + "-" + pa0.slice(4);
    DEC = { pa: pa0, valor: rec[k] || 0, atividade: atividadeOpts()[0][0], anteriores: null, folhas: null };
    wiz({
      titulo: "Declaração do mês", nav: "#/mais", init: { pa: DEC.pa, valor: DEC.valor ? F.fmtValor(DEC.valor) : "", atividade: DEC.atividade }, final: "Conferir os valores", steps: [
        { titulo: "De qual mês é a declaração?", render: function (d) { var o = []; for (var i = 1; i <= 6; i++) { var c = new Date(h.getFullYear(), h.getMonth() - i, 1); o.push([c.getFullYear() + String(c.getMonth() + 1).padStart(2, "0"), F.MESES[c.getMonth()] + " de " + c.getFullYear(), "", "📅"]); } return opts("pa", o, d.pa); }, valida: function (d) { return d.pa ? null : "Escolha o mês."; } },
        { titulo: "Quanto a empresa vendeu nesse mês?", dica: "A soma de tudo que vendeu, com ou sem nota.", render: function (d) { var rk = F.receitasPorMes()[d.pa.slice(0, 4) + "-" + d.pa.slice(4)]; if (rk && !d.valor) d.valor = F.fmtValor(rk); return X.campo("valor", d, "", { mask: "valor", im: "decimal", ph: "Ex: 12000 (ou 0)" }); }, valida: function (d) { return d.valor === undefined || d.valor === "" ? "Digite o valor. Se não vendeu, coloque 0." : null; } },
        { se: function (d) { return F.parseValor(d.valor) > 0; }, titulo: "O que foi vendido?", render: function (d) { return opts("atividade", atividadeOpts(), d.atividade); }, valida: function (d) { return d.atividade ? null : "Escolha uma opção."; } }
      ],
      fim: function (d) { DEC = { pa: d.pa, valor: F.parseValor(d.valor), atividade: d.atividade, anteriores: null, folhas: null }; simularDec(); }
    });
  };
  function corpoDec(transmitir) { var b = { pa: DEC.pa, valor: DEC.valor, atividade: DEC.atividade, transmitir: !!transmitir }; if (DEC.anteriores) b.receitasAnteriores = DEC.anteriores; if (DEC.folhas) b.folhas = DEC.folhas; return b; }
  function simularDec() {
    page(topo("Declaração do mês", true) + '<div class="parabens"><div class="e">🧮</div><h1>Conferindo na Receita...</h1><p class="mut">A Receita calcula os valores. Nada é enviado ainda.</p></div>', "#/mais", true);
    Nuvem.receita("/v1/declarar", corpoDec(false)).then(function (r) {
      DEC.sim = r;
      page(topo("Declaração do mês", true) + "<h1>Confira antes de enviar</h1><p class=\"mut\">" + F.MESES[Number(DEC.pa.slice(4)) - 1] + " de " + DEC.pa.slice(0, 4) + " · vendas de " + brl(DEC.valor) + '</p><div class="card">' + r.valoresDevidos.map(function (v) { return '<div class="kv"><span>' + esc(v.nome) + "</span><b>" + brl(v.valor) + "</b></div>"; }).join("") + '<div class="kv"><span><b>Total do imposto</b></span><b>' + brl(r.total) + '</b></div></div><div class="card lav sm">Ao enviar, a declaração é entregue à Receita em nome da sua empresa. Se estiver errada, dá para corrigir com uma declaração retificadora. Confira os números.</div><div class="gap"><button class="btn" data-act="enviarDec">Entregar a declaração</button><a class="btn out" href="#/receita-declarar?p=' + DEC.pa + '">Voltar e corrigir</a></div>', "#/mais", true);
    }).catch(function (e) {
      if (e.codigo === "faltam_receitas_anteriores" || e.codigo === "falta_folha") return pedirHistorico(e.codigo);
      erroTela(e, "Declaração do mês");
    });
  }
  function pedirHistorico(cod) {
    var meses = mesesAnteriores(DEC.pa), rec = F.receitasPorMes(), media = (emp().fat12 || 0) / 12, folha = cod === "falta_folha";
    var campos = meses.map(function (m, i) { var k = String(m).slice(0, 4) + "-" + String(m).slice(4), pre = folha ? (S.empresa.folha12 ? S.empresa.folha12 / 12 : 0) : (rec[k] || media); return '<label class="l" for="h' + i + '">' + F.MESES[Number(String(m).slice(4)) - 1] + " de " + String(m).slice(0, 4) + '</label><input id="h' + i + '" data-pa="' + m + '" inputmode="decimal" value="' + F.fmtValor(pre) + '">'; }).join("");
    page(topo("Declaração do mês", true) + "<h1>" + (folha ? "Folha dos 12 meses anteriores" : "Vendas dos 12 meses anteriores") + '</h1><p class="mut">' + (folha ? "A Receita precisa saber quanto foi pago de salários em cada mês (para o Fator R)." : "A Receita pede isso na primeira declaração. Preenchi com o que o app sabe. Corrija se precisar.") + "</p>" + campos + '<div class="err" id="herr"></div><div class="gap" style="margin-top:14px"><button class="btn" data-act="salvarHist" data-arg="' + (folha ? "f" : "r") + '">Continuar</button></div>', "#/mais", true);
  }
  ACT.salvarHist = function (t) {
    var l = [].slice.call(document.querySelectorAll("input[data-pa]")).map(function (i) { return { pa: Number(i.dataset.pa), valor: F.parseValor(i.value) }; });
    if (t === "f") DEC.folhas = l; else DEC.anteriores = l;
    simularDec();
  };
  ACT.enviarDec = function () {
    if (!confirm("Entregar a declaração à Receita agora?")) return;
    page(topo("Declaração do mês", true) + '<div class="parabens"><div class="e">📤</div><h1>Entregando...</h1><p class="mut">Não feche o app. Pode levar até 30 segundos.</p></div>', "#/mais", true);
    Nuvem.receita("/v1/declarar", corpoDec(true)).then(function (r) {
      window.__decl = r; var id = "das-" + DEC.pa.slice(0, 4) + "-" + Number(DEC.pa.slice(4)); S.feitos["decl-" + DEC.pa] = true; S.guias[id] = Object.assign({}, S.guias[id], { declarada: true, valor: r.total }); save();
      page(topo("Declaração do mês", true) + '<div class="parabens"><div class="e">✅</div><h1>Declaração entregue</h1><p class="mut">Número ' + esc(r.idDeclaracao || "") + (r.foraDoPrazo ? ". Foi entregue depois do prazo, então a Receita pode cobrar multa." : "") + '</p></div><div class="gap"><a class="btn" href="#/receita-das">Gerar a guia do imposto</a><button class="btn out" data-act="abrirRecibo">Abrir o recibo (PDF)</button>' + (r.pdfDarfMulta ? '<button class="btn out" data-act="abrirMulta">Abrir a guia da multa</button>' : "") + "</div>", "#/mais", true);
    }).catch(function (e) { if (e.codigo === "valores_mudaram") { toast(e.message); simularDec(); } else erroTela(e, "Declaração do mês"); });
  };
  ACT.abrirRecibo = function () { var r = window.__decl; if (r && r.pdfRecibo) baixarPdf(r.pdfRecibo, "recibo.pdf"); };
  ACT.abrirMulta = function () { var r = window.__decl; if (r && r.pdfDarfMulta) baixarPdf(r.pdfDarfMulta, "guia-multa.pdf"); };

  /* ---------- DASN-SIMEI (MEI) ---------- */
  ROTAS["receita-dasn"] = function () {
    if (semAcesso("Declaração anual do MEI")) return;
    var ano = new Date().getFullYear() - 1, usado = F.limiteMei(ano);
    wiz({
      titulo: "Declaração anual", nav: "#/mais", init: { ano: String(ano), comercio: "", servico: usado ? F.fmtValor(usado) : "", emp: "0" }, final: "Entregar a declaração", steps: [
        { titulo: "Quanto o MEI vendeu em " + ano + "?", dica: "Some o ano inteiro e separe em comércio e serviço.", render: function (d) { return X.campo("comercio", d, "Venda de mercadorias, indústria, transporte e refeições", { mask: "valor", im: "decimal", ph: "0" }) + X.campo("servico", d, "Serviços, locação e outras", { mask: "valor", im: "decimal", ph: "0" }); }, valida: function (d) { var t = F.parseValor(d.comercio) + F.parseValor(d.servico); return t > 81000 * 1.2 ? "Esse total passa do limite do MEI com tolerância. Fale com um contador antes de entregar." : null; } },
        { titulo: "Teve funcionário em " + ano + "?", render: function (d) { return opts("emp", [["0", "Não", "", "🙂"], ["1", "Sim", "1 funcionário", "👤"]], d.emp); }, valida: function (d) { return d.emp ? null : "Escolha uma opção."; } }
      ],
      fim: function (d) {
        if (!confirm("Entregar a DASN-SIMEI de " + d.ano + " à Receita agora?")) return;
        page(topo("Declaração anual", true) + '<div class="parabens"><div class="e">📤</div><h1>Entregando...</h1></div>', "#/mais", true);
        Nuvem.receita("/v1/dasn", { ano: Number(d.ano), receitaComercio: F.parseValor(d.comercio), receitaServico: F.parseValor(d.servico), empregado: d.emp === "1" }).then(function (r) {
          window.__decl = r; S.feitos["dasn-" + d.ano] = true; S.feitos["dasn-" + new Date().getFullYear()] = true; save();
          page(topo("Declaração anual", true) + '<div class="parabens"><div class="e">✅</div><h1>Declaração entregue</h1></div><div class="gap">' + (r.pdfRecibo ? '<button class="btn" data-act="abrirRecibo">Abrir o recibo (PDF)</button>' : "") + '<a class="btn out" href="#/receita">Voltar</a></div>', "#/mais", true);
        }).catch(function (e) { erroTela(e, "Declaração anual"); });
      }
    });
  };

  /* aviso na tela inicial quando chega mensagem nova (confere no máximo a cada 15 minutos) */
  F.novasDaReceita = function () { return cacheNovas.n; };
  F.conferirCaixa = function () {
    if (!Nuvem.logado() || !Nuvem.receitaAtiva() || Date.now() - cacheNovas.t < 900000) return;
    cacheNovas.t = Date.now();
    Nuvem.receita("/v1/caixa/novas", {}).then(function (r) { var antes = cacheNovas.n; cacheNovas.n = r.novas || 0; if (cacheNovas.n && cacheNovas.n !== antes) toast("Você tem mensagem nova da Receita"); }).catch(function () {});
  };
};
