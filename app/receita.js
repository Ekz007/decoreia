/* FiscalizaIA: integração com a Receita (Integra Contador, via servidor próprio). */
window.FIAReceita = function (X) {
  "use strict";
  var F = X.F, S = X.S, ROTAS = X.ROTAS, ACT = X.ACT, esc = X.esc, page = X.page, topo = X.topo, wiz = X.wiz, opts = X.opts, toast = X.toast, ir = X.ir, save = X.save, rota = X.rota, emp = X.emp, brl = F.brl, fmtISO = X.fmtISO;
  var $ = function (id) { return document.getElementById(id); };
  /* o app troca o objeto de estado quando a nuvem sincroniza; sem isto este arquivo gravaria num objeto velho */
  window.addEventListener("fia-sync", function () { S = F.estado; });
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
      cacheEstado = st;;
      var item = function (ic, t, s, h, on) { return '<a class="tarefa ' + (on === false ? "feito" : "") + '" href="' + h + '"><span class="e">' + ic + '</span><span class="t"><b>' + t + "</b><span>" + s + "</span></span>›</a>"; };
      page(topo("Receita", true) + "<h1>Receita Federal</h1>" + '<div class="card ' + (st.conectado ? "" : "lav") + '"><span class="chip ' + (st.conectado ? "g" : "y") + '">' + (st.conectado ? "Conectado" : "Falta autorizar") + "</span><p class=\"sm mut\" style=\"margin:8px 0 0\">" + (st.conectado ? "O FiscalizaIA pode conferir a sua empresa e gerar as guias." : "Para entregar a declaração, gerar a guia e ler a caixa postal, autorize o FiscalizaIA no e-CAC. É uma vez só.") + "</p>" + (st.conectado ? "" : '<a class="btn" style="margin-top:12px" href="#/receita-autorizar">Como autorizar</a>') + "</div>" +
        item("💸", "Gerar a guia do imposto", "Declaração e DAS do Simples", "#/receita-das") +
        item("📨", "Caixa postal da Receita", "Mensagens e avisos", "#/receita-caixa", st.conectado ? true : false) +
        item("🩺", "Situação fiscal", "Relatório oficial da empresa", "#/receita-situacao", st.conectado) +
        item("🗂️", "Declarações enviadas", "PGDAS-D", "#/receita-declaracoes", st.conectado ? true : false) +
        item("📅", "DEFIS", "Declaração anual do Simples", "#/receita-defis", st.conectado) +
        item("🧾", "Parcelamentos", "Parcelas e guias do parcelamento", "#/receita-parcelamentos", st.conectado) +
        item("✅", "Pagamentos", "Confirmar o que já foi pago", "#/receita-pagamentos", st.conectado) +
        '<h3 style="margin-top:18px">O que fazer agora</h3><div id="pano"><button class="btn out" data-act="panorama">Ver o que falta no mês</button></div>' , "#/mais", true);
    }).catch(function (e) { erroTela(e, "Receita Federal"); });
  };

  /* ---------- como autorizar ---------- */
  ROTAS["receita-autorizar"] = function () {
    if (!Nuvem.logado()) { page(topo("Autorizar", true) + "<h1>Conectar à Receita</h1><p>Para conectar a sua empresa você precisa de uma conta.</p><a class=\"btn\" href=\"#/entrar?m=novo\">Criar conta grátis</a>", "#/mais", true); return; }
    var padrao = { cnpjProcurador: PROCURADOR_CNPJ, nomeProcurador: PROCURADOR_NOME, servicos: SERVICOS_PADRAO() };
    var obter = Nuvem.receitaAtiva() ? Nuvem.receita("/v1/config").catch(function () { return padrao; }) : Promise.resolve(padrao);
    obter.then(function (c) { desenharAutorizar(c, Nuvem.receitaAtiva()); });
  };
  /* Escolha explícita: quem tem certificado A1 não precisa de procuração; quem não tem autoriza a SYNTHOR. */
  ROTAS["ativar-notas"] = function () {
    var cnpj = F.maskCnpj(PROCURADOR_CNPJ), ok = S.nfseAuto && S.nfseAuto.autorizou;
    page(topo("Emitir notas", true) + "<h1>Como o app emite as suas notas?</h1><p class=\"mut\">São dois caminhos. Escolha o que serve para a sua empresa. Você só precisa de um.</p>" +
      '<div class="card"><span class="chip g">Opção 1</span><h3 style="margin:10px 0 6px">Tenho certificado digital (A1)</h3><p class="sm mut" style="margin:0 0 10px">Você envia o certificado da empresa uma vez e o app assina as notas com ele. <b>Não precisa de procuração.</b> É o caminho mais direto e vale para notas de serviço e de produto.</p><a class="btn" href="#/certificado">Enviar meu certificado</a></div>' +
      '<div class="card lav"><span class="chip y">Opção 2</span><h3 style="margin:10px 0 6px">Não tenho certificado</h3><p class="sm mut" style="margin:0 0 10px">Você autoriza o FiscalizaIA a emitir notas de serviço em nome da empresa. É uma procuração da NFS-e, feita uma vez no Portal de Serviços da Receita, sem custo. <b>Vale só para nota de serviço</b>: nota de produto (NF-e) exige certificado.</p>' +
      '<ol class="sm" style="margin:0 0 12px;padding-left:18px"><li>Abra o Portal de Serviços da Receita e entre com o gov.br da empresa.</li><li>Escolha Nova Autorização (procuração).</li><li>Em quem recebe, cole o CNPJ <b>' + esc(cnpj) + '</b> (SYNTHOR, dona do FiscalizaIA).</li><li>Marque o serviço <b>NFS-e</b> e confirme. Uma procuração genérica não basta.</li></ol>' +
      '<div class="gap"><button class="btn out" data-act="copiarCnpjProc">Copiar o CNPJ</button><a class="btn out" target="_blank" rel="noopener" href="https://servicos.receitafederal.gov.br/">Abrir o Portal de Serviços</a><button class="btn" data-act="autorizeiNfse">' + (ok ? "Autorização anotada ✓" : "Já autorizei a NFS-e") + '</button></div></div>' +
      '<p class="sm mut">Se a Receita recusar a nota por falta de autorização, o app avisa e mostra esta tela de novo.</p>', "#/mais", true);
  };
  var PROCURADOR_CNPJ = "62147365000109", PROCURADOR_NOME = "SYNTHOR TECNOLOGIA EM INTELIGENCIA ARTIFICIAL LTDA";
  function SERVICOS_PADRAO() { return ["Declarações - PGDAS-D e DEFIS", "Caixa Postal - Mensagens", "Situação Fiscal", "Parcelamento de Débitos do Simples Nacional", "Pagamentos - Comprovante de Arrecadação"]; }
  function desenharAutorizar(c, ativo) {
    var cnpj = F.maskCnpj(c.cnpjProcurador || PROCURADOR_CNPJ);
    var passo = function (n, t, d) { return '<div class="card"><div class="kv" style="border:0;padding:0"><span style="font-weight:800;color:var(--roxo);font-size:1.4rem;flex:none;width:36px">' + n + '</span><span style="flex:1"><b>' + t + '</b><br><span class="sm mut">' + d + "</span></span></div></div>"; };
    var servicos = (c.servicos || SERVICOS_PADRAO(false)).map(function (x) { return '<label class="kv" style="border:0;padding:4px 0"><input type="checkbox" class="svc" style="margin-right:10px"><span>' + esc(x) + "</span></label>"; }).join("");
    page(topo("Autorizar", true) + "<h1>Conectar à Receita</h1><p class=\"mut\">É uma procuração eletrônica no e-CAC. Você faz uma vez, leva uns 3 minutos e pode cancelar quando quiser. Você não precisa contratar nada no Serpro.</p>" +
      '<div class="card lav"><span class="sm mut">CNPJ que vai receber a procuração</span><div style="font-size:1.35rem;font-weight:800;margin:4px 0" id="cnpjProc">' + esc(cnpj) + '</div><span class="sm mut">' + esc(c.nomeProcurador || PROCURADOR_NOME) + '</span><div class="gap" style="margin-top:12px"><button class="btn" data-act="copiarCnpjProc">Copiar o CNPJ</button></div></div>' +
      passo(1, "Entre no e-CAC", "Acesse com a conta gov.br (prata ou ouro) ou com o certificado digital da empresa.") +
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
    var h = new Date(), ms = [];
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
    var ano = new Date().getFullYear();
    page(topo("Declarações", true) + "<h1>Declarações enviadas</h1><p class=\"mut\">Buscando...</p>", "#/mais", true);
    Nuvem.receita("/v1/declaracoes", { ano: ano }).then(function (r) {
      var l = r.itens || [];
      page(topo("Declarações", true) + "<h1>Declarações de " + ano + "</h1>" + (l.length ? '<div class="card lista">' + l.map(function (i) { return '<div class="it"><div><b>' + esc(i.periodo || i.ano) + "</b><small>" + esc(i.data || "") + (i.numero ? " · nº " + esc(i.numero) : "") + "</small></div>" + (i.valor ? "<b>" + brl(i.valor) + "</b>" : "") + "</div>"; }).join("") + "</div>" : '<div class="vazio"><div class="e">🗂️</div><p>Nenhuma declaração encontrada neste ano.</p></div>') + '<a class="btn" href="#/receita-declarar">Entregar a declaração do mês</a>', "#/mais", true);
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

  /* ---------- o que fazer agora (só lê, nunca entrega nada) ---------- */
  ACT.panorama = function () {
    var b = $("pano"); if (!b) return;
    b.innerHTML = '<p class="sm mut">Conferindo na Receita...</p>';
    Nuvem.receita("/v1/panorama", {}).then(function (r) {
      var t = r.tarefas || [];
      b.innerHTML = (t.length ? t.map(function (x) { return '<a class="tarefa" href="' + esc(x.acao) + '"><span class="e">' + (x.prioridade === 1 ? "🔴" : "🟡") + '</span><span class="t"><b>' + esc(x.titulo) + "</b><span>" + esc(x.detalhe || "") + "</span></span>›</a>"; }).join("") : '<div class="card"><b>Nada pendente</b><p class="sm mut" style="margin:6px 0 0">Não achei nada para fazer agora.</p></div>') +
        (r.falhas && r.falhas.length ? '<p class="sm mut">Não consegui conferir: ' + r.falhas.map(function (f) { return esc(f.item); }).join(", ") + ". Pode faltar autorização na Receita para esses itens.</p>" : "");
    }).catch(function (e) { b.innerHTML = '<p class="sm" style="color:var(--bad)">' + esc(e.message) + "</p>"; });
  };

  /* ---------- DEFIS (declaração anual do Simples) ---------- */
  ROTAS["receita-defis"] = function () {
    if (semAcesso("DEFIS")) return;
    page(topo("DEFIS", true) + "<h1>DEFIS</h1><p class=\"mut\">Conferindo na Receita...</p>", "#/receita", true);
    Nuvem.receita("/v1/defis", {}).then(function (r) {
      var l = r.itens || [], ano = new Date().getFullYear() - 1, feita = l.some(function (i) { return i.ano === ano; });
      page(topo("DEFIS", true) + "<h1>DEFIS</h1><p class=\"mut\">A declaração anual do Simples Nacional. O prazo é 31 de março.</p>" +
        '<div class="card ' + (feita ? "" : "lav") + '"><span class="chip ' + (feita ? "g" : "y") + '">' + (feita ? "Entregue" : "Falta entregar") + "</span><h3 style=\"margin:10px 0 6px\">DEFIS de " + ano + "</h3>" +
        (feita ? '<p class="sm mut" style="margin:0">Já está na Receita.</p>' : '<p class="sm mut" style="margin:0 0 10px">Você preenche, confere e aprova. Só então o app entrega.</p><a class="btn" href="#/receita-defis-nova?ano=' + ano + '">Preencher a DEFIS</a>') + "</div>" +
        "<h3>Já entregues</h3>" + (l.length ? '<div class="card lista">' + l.map(function (i) { return '<div class="it"><div><b>' + esc(i.ano) + " · " + esc(i.tipo) + "</b><span class=\"sm mut\">Número " + esc(i.numero) + " · " + esc(i.data) + '</span></div><button class="btn sm out" data-act="defisRecibo" data-arg="' + esc(i.numero) + '">Recibo</button></div>'; }).join("") + "</div>" : '<p class="sm mut">Nenhuma DEFIS encontrada.</p>'), "#/receita", true);
    }).catch(function (e) { erroTela(e, "DEFIS"); });
  };
  ACT.defisRecibo = function (n) { toast("Buscando o recibo..."); Nuvem.receita("/v1/defis/recibo", { numero: n }).then(function (r) { if (r.pdfRecibo) baixarPdf(r.pdfRecibo, "recibo-defis.pdf"); else toast("A Receita não devolveu o recibo."); }).catch(function (e) { toast(e.message); }); };
  var DEFIS_EST = [["estoqueInicial", "Estoque no começo do ano"], ["estoqueFinal", "Estoque no fim do ano"], ["saldoCaixaInicial", "Dinheiro em caixa e bancos no começo do ano"], ["saldoCaixaFinal", "Dinheiro em caixa e bancos no fim do ano"],
    ["aquisicoesMercadoInterno", "Compras no Brasil (mercadorias e insumos)"], ["importacoes", "Importações"], ["totalEntradasPorTransferencia", "Entradas por transferência"], ["totalSaidasPorTransferencia", "Saídas por transferência"],
    ["totalDevolucoesVendas", "Devoluções de vendas"], ["totalEntradas", "Total de entradas (compras com nota)"], ["totalDevolucoesCompras", "Devoluções de compras"], ["totalDespesas", "Total de despesas do ano"]];
  var DEFIS_GERAL = [["qtdEmpregadoInicial", "Funcionários em 1º de janeiro", "int"], ["qtdEmpregadoFinal", "Funcionários em 31 de dezembro", "int"], ["receitaExportacaoDireta", "Vendas diretas para o exterior (R$)"], ["ganhoCapital", "Ganho de capital (R$)"], ["ganhoRendaVariavel", "Ganho em renda variável (R$)"], ["lucroContabil", "Lucro contábil (R$, se tiver escrituração)"]];
  function campoNum(id, rot, v, tipo) { return '<label class="lbl" style="display:block;margin:8px 0"><span class="sm">' + esc(rot) + '</span><input class="inp" data-f="' + id + '" inputmode="' + (tipo === "int" ? "numeric" : "decimal") + '" placeholder="0" value="' + esc(v == null ? "" : v) + '"></label>'; }
  function socioBloco(s, i) {
    s = s || {};
    return '<div class="card socio" data-i="' + i + '"><b>Sócio ' + (i + 1) + "</b>" +
      '<label class="lbl" style="display:block;margin:8px 0"><span class="sm">CPF</span><input class="inp" data-s="cpf" inputmode="numeric" value="' + esc(s.cpf || "") + '"></label>' +
      [["rendimentosIsentos", "Lucros e dividendos isentos recebidos (R$)"], ["rendimentosTributaveis", "Pró-labore e outros rendimentos tributáveis (R$)"], ["participacaoCapitalSocial", "Participação no capital (%)"], ["irRetidoFonte", "Imposto de renda retido na fonte (R$)"]].map(function (c) {
        return '<label class="lbl" style="display:block;margin:8px 0"><span class="sm">' + c[1] + '</span><input class="inp" data-s="' + c[0] + '" inputmode="decimal" placeholder="0" value="' + esc(s[c[0]] == null ? "" : s[c[0]]) + '"></label>'; }).join("") + "</div>";
  }
  function lerDefis() {
    var v = function (el) { return el.value.trim(); }, d = { ano: Number($("defAno").value), estabelecimento: {}, socios: [] };
    [].slice.call(document.querySelectorAll("[data-f]")).forEach(function (el) { var k = el.dataset.f, n = F.parseValor(v(el)); if (k.indexOf("est.") === 0) d.estabelecimento[k.slice(4)] = n; else d[k] = v(el) === "" && k === "lucroContabil" ? "" : n; });
    [].slice.call(document.querySelectorAll(".socio")).forEach(function (bl) { var s = {}; [].slice.call(bl.querySelectorAll("[data-s]")).forEach(function (el) { s[el.dataset.s] = el.dataset.s === "cpf" ? v(el) : F.parseValor(v(el)); }); d.socios.push(s); });
    return d;
  }
  var DEFIS_RASC = null;
  ROTAS["receita-defis-nova"] = function (p, q) {
    if (semAcesso("DEFIS")) return;
    var ano = Number(q.get("ano")) || new Date().getFullYear() - 1, d = DEFIS_RASC && DEFIS_RASC.ano === ano ? DEFIS_RASC : { ano: ano, estabelecimento: {}, socios: [{ participacaoCapitalSocial: 100 }] };
    page(topo("DEFIS", true) + "<h1>DEFIS de " + ano + '</h1><p class="mut">Preencha com os números do ano. Se algum não se aplica, deixe em branco. Você confere tudo antes de enviar.</p><input type="hidden" id="defAno" value="' + ano + '">' +
      '<div class="card"><b>A empresa</b>' + DEFIS_GERAL.map(function (c) { return campoNum(c[0], c[1], d[c[0]], c[2]); }).join("") + "</div>" +
      '<div id="socios">' + d.socios.map(socioBloco).join("") + '</div><button class="btn out" data-act="defisSocio">Adicionar sócio</button>' +
      '<div class="card" style="margin-top:14px"><b>Valores do ano da empresa</b>' + DEFIS_EST.map(function (c) { return campoNum("est." + c[0], c[1], d.estabelecimento[c[0]]); }).join("") + "</div>" +
      '<div class="gap" style="margin-top:14px"><button class="btn" data-act="defisConferir">Conferir antes de enviar</button></div><p class="sm mut">Nada vai para a Receita nesta etapa.</p>', "#/receita-defis", true);
  };
  ACT.defisSocio = function () { DEFIS_RASC = lerDefis(); DEFIS_RASC.socios.push({}); rota(); };
  ACT.defisConferir = function () {
    var d = lerDefis(); DEFIS_RASC = d;
    page(topo("DEFIS", true) + '<div class="parabens"><div class="e">🧮</div><h1>Conferindo...</h1><p class="mut">Nada é enviado ainda.</p></div>', "#/receita-defis", true);
    Nuvem.receita("/v1/defis/declarar", d).then(function (r) {
      var m = r.resumo || {};
      page(topo("DEFIS", true) + "<h1>Confira antes de enviar</h1>" +
        '<div class="card"><div class="kv"><span>Ano</span><b>' + esc(m.ano) + '</b></div><div class="kv"><span>Sócios</span><b>' + esc(m.socios) + '</b></div><div class="kv"><span>Funcionários (início e fim)</span><b>' + esc(m.empregadosInicio) + " e " + esc(m.empregadosFim) + '</b></div><div class="kv"><span>Despesas do ano</span><b>' + brl(m.totalDespesas || 0) + '</b></div><div class="kv"><span>Compras com nota</span><b>' + brl(m.totalEntradas || 0) + "</b></div></div>" +
        ((r.avisos || []).length ? '<div class="card" style="border-color:var(--bad)"><b>Atenção</b>' + r.avisos.map(function (a) { return '<p class="sm" style="margin:6px 0 0">' + esc(a) + "</p>"; }).join("") + "</div>" : "") +
        '<div class="card lav"><b>Depois de entregue não dá para desfazer</b><p class="sm mut" style="margin:6px 0 0">Só entregue se os números estão certos. A DEFIS fica registrada na Receita em nome da empresa.</p></div>' +
        '<div class="gap"><a class="btn out" href="#/receita-defis-nova?ano=' + d.ano + '">Voltar e corrigir</a>' + ((r.avisos || []).length ? "" : '<button class="btn" data-act="defisEntregar">Aprovar e entregar</button>') + "</div>", "#/receita-defis", true);
    }).catch(function (e) { erroTela(e, "DEFIS"); });
  };
  ACT.defisEntregar = function () {
    if (!DEFIS_RASC || !confirm("Entregar a DEFIS de " + DEFIS_RASC.ano + " à Receita agora? Não dá para desfazer.")) return;
    page(topo("DEFIS", true) + '<div class="parabens"><div class="e">📤</div><h1>Entregando...</h1><p class="mut">Não feche o app. Pode levar até 30 segundos.</p></div>', "#/receita-defis", true);
    var corpo = Object.assign({}, DEFIS_RASC, { transmitir: true, aprovado: true });
    Nuvem.receita("/v1/defis/declarar", corpo).then(function (r) {
      window.__defis = r; S.feitos["defis-" + DEFIS_RASC.ano] = Date.now(); save(); DEFIS_RASC = null;
      page(topo("DEFIS", true) + '<div class="parabens"><div class="e">✅</div><h1>DEFIS entregue</h1><p class="mut">Número ' + esc(r.idDeclaracao || "") + '</p></div><div class="gap">' + (r.pdfRecibo ? '<button class="btn" data-act="abrirRecDefis">Baixar o recibo</button>' : "") + '<a class="btn out" href="#/receita">Voltar</a></div>', "#/receita", true);
    }).catch(function (e) { if (e.codigo === "ja_declarada") { toast(e.message); ir("#/receita-defis"); } else erroTela(e, "DEFIS"); });
  };
  ACT.abrirRecDefis = function () { var r = window.__defis; if (r && r.pdfRecibo) baixarPdf(r.pdfRecibo, "recibo-defis.pdf"); };

  /* ---------- parcelamento do Simples ---------- */
  ROTAS["receita-parcelamentos"] = function () {
    if (semAcesso("Parcelamentos")) return;
    page(topo("Parcelamentos", true) + "<h1>Parcelamentos</h1><p class=\"mut\">Buscando na Receita...</p>", "#/receita", true);
    Nuvem.receita("/v1/parcelamentos", {}).then(function (r) {
      var l = r.itens || [], ativos = l.filter(function (i) { return i.emAndamento; });
      page(topo("Parcelamentos", true) + "<h1>Parcelamentos do Simples</h1>" + (l.length ? '<div class="card lista">' + l.map(function (i) { return '<a class="it" style="text-decoration:none;color:inherit" href="#/receita-parcela/' + encodeURIComponent(i.numero) + '"><div><b>Parcelamento ' + esc(i.numero) + '</b><span class="sm mut">' + esc(i.situacao) + " · pedido em " + esc(i.data) + '</span></div><span class="chip ' + (i.emAndamento ? "y" : "g") + '">' + (i.emAndamento ? "Em andamento" : "Encerrado") + "</span></a>"; }).join("") + "</div>" : '<div class="card"><b>Nenhum parcelamento</b><p class="sm mut" style="margin:6px 0 0">A empresa não tem parcelamento do Simples Nacional.</p></div>') +
        (ativos.length ? '<p class="sm mut">Toque no parcelamento em andamento para gerar a guia da parcela.</p>' : ""), "#/receita", true);
    }).catch(function (e) { erroTela(e, "Parcelamentos"); });
  };
  ROTAS["receita-parcela"] = function (p) {
    if (semAcesso("Parcelamento")) return;
    var n = decodeURIComponent(p[0]);
    page(topo("Parcelamento", true) + "<h1>Parcelamento " + esc(n) + '</h1><p class="mut">Buscando...</p>', "#/receita-parcelamentos", true);
    Nuvem.receita("/v1/parcelamentos/detalhe", { numero: n }).then(function (r) {
      var mes = function (x) { x = String(x); return x.length === 6 ? x.slice(4) + "/" + x.slice(0, 4) : x; };
      page(topo("Parcelamento", true) + "<h1>Parcelamento " + esc(r.numero) + '</h1><div class="card"><div class="kv"><span>Situação</span><b>' + esc(r.situacao) + '</b></div><div class="kv"><span>Valor consolidado</span><b>' + brl(r.valorTotal || 0) + '</b></div><div class="kv"><span>Parcelas</span><b>' + esc(r.parcelas) + '</b></div><div class="kv"><span>Parcela básica</span><b>' + brl(r.valorParcela || 0) + "</b></div></div>" +
        "<h3>Para pagar</h3>" + ((r.emitiveis || []).length ? '<div class="card lista">' + r.emitiveis.map(function (x) { return '<div class="it"><div><b>' + mes(x.parcela) + '</b><span class="sm mut">' + brl(x.valor) + '</span></div><button class="btn sm" data-act="guiaParcela" data-arg="' + esc(x.parcela) + '">Gerar guia</button></div>'; }).join("") + "</div>" : '<p class="sm mut">Nenhuma parcela para emitir agora.</p>') +
        "<h3>Já pagas</h3>" + ((r.pagas || []).length ? '<div class="card lista">' + r.pagas.map(function (x) { return '<div class="it"><div><b>' + mes(x.parcela) + '</b><span class="sm mut">Pago em ' + esc((x.pagaEm || "").split("-").reverse().join("/")) + "</span></div><b>" + brl(x.valor) + "</b></div>"; }).join("") + "</div>" : '<p class="sm mut">Nenhuma parcela paga ainda.</p>'), "#/receita-parcelamentos", true);
    }).catch(function (e) { erroTela(e, "Parcelamento"); });
  };
  ACT.guiaParcela = function (parcela) { toast("Gerando a guia..."); Nuvem.receita("/v1/parcelamentos/guia", { parcela: parcela }).then(function (r) { if (r.pdf) baixarPdf(r.pdf, r.nome || "guia-parcelamento.pdf"); else toast("A Receita não devolveu o PDF."); }).catch(function (e) { toast(e.message); }); };

  /* ---------- pagamentos (conferir o DAS pago) ---------- */
  ROTAS["receita-pagamentos"] = function () {
    if (semAcesso("Pagamentos")) return;
    var h = new Date(), de = new Date(h.getFullYear(), h.getMonth() - 2, 1), iso = function (x) { return x.toISOString().slice(0, 10); };
    page(topo("Pagamentos", true) + "<h1>Pagamentos</h1><p class=\"mut\">Buscando na Receita...</p>", "#/receita", true);
    Nuvem.receita("/v1/pagamentos", { de: iso(de), ate: iso(h) }).then(function (r) {
      var l = r.itens || [], marcadas = 0;
      Object.keys(S.guias || {}).forEach(function (id) {
        var g = S.guias[id], m = /^das-(\d{4})-(\d+)$/.exec(id); if (!m || !g || g.pago || !g.gerada) return;
        var per = m[1] + String(m[2]).padStart(2, "0"), ach = l.filter(function (p) { return p.periodo === per && (!g.valor || Math.abs(p.valor - g.valor) < 0.02); })[0];
        if (ach) { S.guias[id] = Object.assign({}, g, { pago: true, quando: Date.now(), confirmadoReceita: ach.documento }); S.feitos[id] = true; marcadas++; }
      });
      if (marcadas) save();
      page(topo("Pagamentos", true) + "<h1>Pagamentos confirmados</h1><p class=\"mut\">Guias pagas nos últimos 3 meses, segundo a Receita.</p>" + (marcadas ? '<div class="card lav"><span class="chip g">Atualizado</span><p class="sm" style="margin:8px 0 0">' + marcadas + (marcadas > 1 ? " guias foram marcadas como pagas" : " guia foi marcada como paga") + " porque a Receita confirmou o pagamento.</p></div>" : "") +
        (l.length ? '<div class="card lista">' + l.map(function (p) { return '<div class="it"><div><b>' + esc(p.tipo || "Guia") + (p.periodo ? " · " + esc(p.periodo.slice(4) + "/" + p.periodo.slice(0, 4)) : "") + '</b><span class="sm mut">Pago em ' + esc((p.data || "").split("-").reverse().join("/")) + " · " + brl(p.valor) + '</span></div><button class="btn sm out" data-act="comprovante" data-arg="' + esc(p.documento) + '">Comprovante</button></div>'; }).join("") + "</div>" : '<div class="card"><b>Nenhum pagamento encontrado</b><p class="sm mut" style="margin:6px 0 0">A Receita pode levar até 2 dias para mostrar um pagamento.</p></div>'), "#/receita", true);
    }).catch(function (e) { erroTela(e, "Pagamentos"); });
  };
  ACT.comprovante = function (doc) { toast("Buscando o comprovante..."); Nuvem.receita("/v1/pagamentos/comprovante", { documento: doc }).then(function (r) { if (r.pdf) baixarPdf(r.pdf, r.nome || "comprovante.pdf"); else toast("A Receita não devolveu o comprovante."); }).catch(function (e) { toast(e.message); }); };

  /* aviso na tela inicial quando chega mensagem nova (confere no máximo a cada 15 minutos) */
  F.novasDaReceita = function () { return cacheNovas.n; };
  F.conferirCaixa = function () {
    if (!Nuvem.logado() || !Nuvem.receitaAtiva() || Date.now() - cacheNovas.t < 900000) return;
    cacheNovas.t = Date.now();
    Nuvem.receita("/v1/caixa/novas", {}).then(function (r) { var antes = cacheNovas.n; cacheNovas.n = r.novas || 0; if (cacheNovas.n && cacheNovas.n !== antes) toast("Você tem mensagem nova da Receita"); }).catch(function () {});
  };
};
