/* FiscalizaIA: aba Geral (painel do mês), Trabalho, Diagnóstico 2027, Planos e migração MEI → Simples. */
window.FIAGeral = function (X) {
  "use strict";
  var F = X.F, ROTAS = X.ROTAS, ACT = X.ACT, esc = X.esc, page = X.page, topo = X.topo, toast = X.toast, ir = X.ir, rota = X.rota, emp = X.emp;
  var brl = F.brl, timer = null;
  var S = function () { return F.estado; };
  var save = function () { F.salvar(); };
  var ic = function (n, t) { return window.IC ? window.IC(n, t) : ""; };

  /* ---------- dados do mês ---------- */
  function mesDe(y, m) { return Calc.missao(S(), new Date(y, m + 1, 1)); } // competência = mês m do ano y
  function compAtual() { var h = new Date(); return new Date(h.getFullYear(), h.getMonth() - 1, 1); }
  function extras(c) {
    var e = emp(), st = S(), r = [];
    r.push({ k: "cadastro", t: "Cadastro da empresa completo", ok: !!(e.cnpj && e.razao && e.atividade !== undefined), href: "#/comecar", ic: "building-2" });
    r.push({ k: "receita", t: "Receita Federal conectada", ok: !!(window.Nuvem && Nuvem.receitaAtiva && Nuvem.receitaAtiva()) && !!(st.integ && st.integ.receita !== false), href: (window.Nuvem && Nuvem.receitaAtiva && Nuvem.receitaAtiva()) ? "#/receita" : "#/receita-autorizar", ic: "landmark", aviso: "Estamos ativando" });
    return r;
  }
  var ICONES = { extrato: "wallet", notas: "receipt", folha: "users", imposto: "calculator", pago: "badge-check", fechar: "shield-check" };
  function passos() {
    var c = compAtual(), m = mesDe(c.getFullYear(), c.getMonth());
    var lista = m.passos.map(function (p) { return { k: p.k, t: p.t, ok: p.ok, href: p.href, ic: ICONES[p.k] || "circle-check", manual: p.manual }; });
    return { m: m, c: c, lista: lista, extras: extras(c) };
  }

  /* ---------- prazo e temporizador ---------- */
  function prazo() {
    var c = compAtual(), fer = X.feriados ? X.feriados() : [], st = S(), id = "das-" + c.getFullYear() + "-" + (c.getMonth() + 1), g = st.guias[id];
    var venc = F.vencimentoDas(c.getFullYear(), c.getMonth(), fer), pago = !!(g && g.pago), mei = emp().regime === "mei";
    if (pago) { var n = new Date(c.getFullYear(), c.getMonth() + 1, 1); venc = F.vencimentoDas(n.getFullYear(), n.getMonth(), fer); }
    var fim = new Date(venc.getFullYear(), venc.getMonth(), venc.getDate(), 23, 59, 59);
    return { fim: fim, pago: pago, rotulo: pago ? "Próximo imposto (" + F.MESES[(c.getMonth() + 1) % 12] + ")" : (mei ? "DAS-MEI de " : "Imposto (DAS) de ") + F.MESES[c.getMonth()], venc: venc };
  }
  function textoContagem(p) {
    var ms = p.fim - new Date();
    if (ms <= 0) return { t: "Venceu em " + F.fmtData(p.venc), atrasado: !p.pago };
    var d = Math.floor(ms / 864e5), h = Math.floor(ms % 864e5 / 36e5), mi = Math.floor(ms % 36e5 / 6e4);
    return { t: (d ? d + (d === 1 ? " dia " : " dias ") : "") + h + " h " + String(mi).padStart(2, "0") + " min", atrasado: false, urgente: d <= 3 };
  }
  function ligarTimer(p) {
    clearInterval(timer);
    var tick = function () { var el = document.getElementById("cd"); if (!el) { clearInterval(timer); return; } var r = textoContagem(p); el.textContent = r.t; el.className = "cd" + (r.atrasado ? " bad" : r.urgente ? " warn" : ""); };
    tick(); timer = setInterval(tick, 30000);
  }

  /* ---------- GERAL ---------- */
  function linhaPasso(p) {
    var cor = p.ok ? "ok" : "no";
    var acao = p.ok ? '<span class="st">Feito</span>' : (p.aviso ? '<span class="st">' + p.aviso + "</span>" : '<a class="btn sm" href="' + p.href + '">Fazer</a>');
    return '<div class="passo ' + cor + '" data-k="' + p.k + '"><span class="pi">' + ic(p.ok ? "circle-check" : "circle-alert", 22) + '</span><span class="pt"><b>' + esc(p.t) + "</b></span>" + acao + "</div>";
  }
  function atalho(icone, t, s, h, trava) { return '<a class="atalho" href="' + h + '"><span class="ai">' + ic(icone, 24) + (trava ? '<i class="lk">' + ic("lock", 12) + "</i>" : "") + "</span><b>" + t + "</b><span>" + s + "</span></a>"; }

  function historico() {
    var st = S(), e = emp(), h = new Date(), out = [], criado = new Date(e.criado || st.criado || Date.now());
    for (var k = 1; k <= 6; k++) {
      var c = new Date(h.getFullYear(), h.getMonth() - k, 1);
      if (k > 1 && new Date(c.getFullYear(), c.getMonth() + 2, 1) < new Date(criado.getFullYear(), criado.getMonth(), 1)) continue;
      var m = mesDe(c.getFullYear(), c.getMonth()), pct = m.total ? m.feitos / m.total : 0;
      out.push({ nome: F.MESES[c.getMonth()] + " " + String(c.getFullYear()).slice(2), feitos: m.feitos, total: m.total, cor: pct === 1 ? "ok" : k === 1 ? "no" : pct > 0 ? "no" : "no", atual: k === 1 });
    }
    return out;
  }


  function limites(e, h) {
    var st = S(), lim = "";
    if (e.regime === "mei") {
      var usado = F.limiteMei(h.getFullYear()), pct = Math.min(usado / 81000 * 100, 100);
      var alerta = usado > 97200 ? '<p class="sm" style="color:var(--bad)"><b>Passou de mais de 20% do limite.</b> Isso pode tirar você do MEI desde janeiro. Fale com um contador agora.</p>' : usado > 81000 ? '<p class="sm" style="color:var(--warn)"><b>Passou do limite de R$ 81 mil.</b> Até 20% a mais dá para pagar a diferença e continuar, mas planeje a mudança para Simples Nacional.</p>' : "";
      if (st.funcionarios.length > 1) alerta += '<p class="sm" style="color:var(--warn)"><b>O MEI só pode ter 1 funcionário.</b> Com mais de um, a empresa precisa sair do MEI.</p>';
      lim = '<div class="card"><b>Limite do MEI em ' + h.getFullYear() + '</b><div class="bar"><i class="' + (pct > 90 ? "b" : pct > 70 ? "w" : "") + '" style="width:' + pct + '%"></i></div><div class="sm mut">' + brl(usado) + " de R$ 81.000" + (pct > 90 && usado <= 81000 ? " · Cuidado: perto do limite" : "") + "</div>" + alerta + "</div>";
    } else {
      var rb = F.rbt12(h) || e.fat12, p2 = Math.min(rb / 4800000 * 100, 100);
      lim = '<div class="card"><b>Limite do Simples Nacional</b><div class="bar"><i class="' + (p2 > 90 ? "b" : p2 > 75 ? "w" : "") + '" style="width:' + p2 + '%"></i></div><div class="sm mut">' + brl(rb) + " dos últimos 12 meses, de R$ 4.800.000" + (rb > 3600000 ? " · Acima de R$ 3,6 mi o ICMS e o ISS saem do DAS" : "") + "</div></div>";
      if (e.hibrido) lim += '<div class="card lav"><b>Simples híbrido</b><p class="sm mut" style="margin:6px 0 0">A partir de 2027 o IBS e a CBS passam a ser pagos por fora do DAS, por semestre. Quando as regras forem finais, o app calcula e avisa você.</p></div>';
    }
    return lim;
  }
  function avisos(P) {
    var pend = F.listaPendencias ? F.listaPendencias() : [], alta = pend.filter(function (x) { return x.g === "alta"; }).length;
    return '<a class="tarefa" href="#/pendencias"><span class="e">' + ic(alta ? "circle-alert" : "circle-check", 24) + '</span><span class="t"><b>' + (pend.length ? pend.length + (pend.length === 1 ? " pendência" : " pendências") : "Nenhuma pendência") + "</b><span>" + (alta ? alta + " de prioridade alta" : "Veja o que pode dar problema") + "</span></span>" + ic("chevron-right", 20) + '</a><a class="tarefa" href="#/missao"><span class="e">' + ic("timer", 24) + '</span><span class="t"><b>Missão de ' + P.m.mes + "</b><span>" + P.m.feitos + " de " + P.m.total + " passos, cerca de 10 minutos</span></span>" + ic("chevron-right", 20) + "</a>";
  }

  ROTAS.inicio = function () {
    var e = emp(), st = S(), h = new Date(), P = passos(), todos = P.lista.concat(P.extras);
    var feitos = todos.filter(function (p) { return p.ok; }).length, pct = Math.round(feitos / todos.length * 100);
    var prox = todos.filter(function (p) { return !p.ok && !p.aviso; })[0], pz = prazo();
    var saud = h.getHours() < 12 ? "Bom dia" : h.getHours() < 18 ? "Boa tarde" : "Boa noite";
    var tipo = e.regime === "mei" ? "MEI" : e.hibrido ? "Simples híbrido" : "Simples Nacional";
    var hero = '<div class="card hero" id="g-hero"><div class="sm mut">' + esc(pz.rotulo) + '</div><div class="cd" id="cd">...</div><div class="sm mut" style="margin-top:2px">' + (pz.pago ? "Tudo em dia com o imposto de " + F.MESES[P.c.getMonth()] + ". " : "") + "Vence em " + F.fmtData(pz.venc) + '</div><div class="bar on-dark"><i style="width:' + pct + '%"></i></div><div class="sm mut">' + feitos + " de " + todos.length + " passos de " + F.MESES[P.c.getMonth()] + " prontos</div>" +
      (prox ? '<a class="btn" style="margin-top:14px" href="' + prox.href + '">' + esc(prox.t) + "</a>" : '<p style="margin:14px 0 0"><b>Tudo em dia. Nada pendente neste mês.</b></p>') + "</div>";
    var status = '<h2 id="g-status">Status de ' + F.MESES[P.c.getMonth()] + '</h2><div class="card pl">' + todos.map(linhaPasso).join("") + "</div>";
    var lock = !(st.assinatura && st.assinatura.ativa);
    var atalhos = '<h2 id="g-atalhos">Atalhos</h2><div class="grade">' + atalho("receipt", "Notas fiscais", st.notas.length + " emitidas", "#/notas") + atalho("wallet", "Financeiro", "Contas, extrato e Pix", "#/financeiro") + atalho("users", "Trabalho", st.funcionarios.length ? st.funcionarios.length + " na folha" : "Folha e funcionários", "#/trabalho") + atalho("sparkles", "Diagnóstico 2027", lock ? "Libere com o plano" : "Reforma e anexos", "#/diagnostico", lock) + "</div>";
    var hist = historico(), histHtml = '<h2 id="g-hist">Histórico</h2><div class="card hist">' + (hist.length ? hist.map(function (x) { return '<div class="hm ' + x.cor + '"><span class="hd">' + ic(x.cor === "ok" ? "circle-check" : "circle-alert", 18) + "</span><b>" + x.nome + '</b><span class="hs">' + x.feitos + " de " + x.total + "</span></div>"; }).join("") : '<p class="sm mut" style="margin:0">O histórico aparece depois do primeiro mês.</p>') + "</div>";
    var mig = e.regime === "mei" ? '<div class="card lav"><b>Crescendo?</b><p class="sm mut" style="margin:6px 0 12px">O MEI vai até R$ 81 mil por ano. Quando precisar, migre para o Simples Nacional por aqui.</p><a class="btn out" href="#/migrar">Ver como migrar</a></div>' : "";
    var extra = (window.FIA && F.novasDaReceita && F.novasDaReceita()) ? '<div class="card lav"><b>Tem mensagem nova da Receita</b><a class="btn out" style="margin-top:10px" href="#/receita">Abrir</a></div>' : "";
    page(topo(tipo) + "<h1>" + saud + ", " + esc(e.nome) + "!</h1><p class=\"mut\">" + esc(e.razao || "Sua empresa") + "</p>" + hero + extra + status + avisos(P) + limites(e, h) + atalhos + histHtml + mig +
      '<div class="gap" style="margin-top:14px"><button class="btn out" data-act="tour">' + ic("play", 18) + " Ver o tour da plataforma</button></div>", "#/");
    ligarTimer(pz); if (X.lembretes) X.lembretes(F.obrigacoes(e, h, X.feriados ? X.feriados() : []));
    if (pct === 100 && !st.feitos["festa-" + P.m.pre]) { st.feitos["festa-" + P.m.pre] = true; save(); festa(); }
    if (!st.feitos.tour && !navigator.webdriver) { st.feitos.tour = true; save(); setTimeout(tour, 600); }
    if (F.buscarFeriados) F.buscarFeriados(h.getFullYear()).then(function (f) { if (f.length && X.feriados && !X.feriados().length) rota(); });
  };

  function festa() { try { if (window.confetti) window.confetti({ particleCount: 120, spread: 75, origin: { y: .7 }, colors: ["#AD96F1", "#58F6B1", "#6B4FD8"] }); } catch (e) { } }
  ACT.tour = function () { tour(); };
  function tour() {
    var D = window.driver && window.driver.js && window.driver.js.driver; if (!D || !document.getElementById("g-hero")) return;
    var d = D({
      showProgress: true, nextBtnText: "Próximo", prevBtnText: "Voltar", doneBtnText: "Entendi", progressText: "{{current}} de {{total}}", allowClose: true,
      steps: [
        { element: "#g-hero", popover: { title: "Seu prazo", description: "Aqui você vê quanto tempo falta para o imposto vencer e qual é o próximo passo." } },
        { element: "#g-status", popover: { title: "Passo a passo do mês", description: "Cada passo vira verde quando você faz. Vermelho é o que ainda está pendente." } },
        { element: "#g-atalhos", popover: { title: "Atalhos", description: "Notas, dinheiro, folha e o diagnóstico para 2027, cada um em um toque." } },
        { element: "#g-hist", popover: { title: "Histórico", description: "Os meses anteriores, para você ver se ficou algo em aberto." } }
      ]
    });
    d.drive();
  }

  /* ---------- TRABALHO ---------- */
  ROTAS.nfe = function () {
    var ok = function (t) { return '<div class="kv" style="border:0;padding:4px 0"><span>' + t + "</span></div>"; };
    page(topo("NF-e", true) + "<h1>Nota de produto (NF-e e NFC-e)</h1><div class=\"card lav\"><span class=\"chip y\">Em teste</span><p class=\"sm mut\" style=\"margin:8px 0 0\">O FiscalizaIA já monta, valida e assina a NF-e e conversa com a SEFAZ de teste. Falta a primeira nota autorizada com uma empresa real para liberar para você. Enquanto isso, emita no portal da SEFAZ do seu estado.</p></div>" +
      '<div class="card"><b>O que você vai precisar</b>' + ok("• Inscrição Estadual ativa, credenciada para emitir NF-e") + ok("• Certificado digital A1 da empresa (e-CNPJ)") + ok("• Código NCM e CFOP dos seus produtos") + ok("• Para varejo (NFC-e): o código CSC da sua SEFAZ") + "</div>" +
      '<div class="card"><b>O que o app faz por você</b>' + ok("• Numeração, chave de acesso e cálculo do total") + ok("• Imposto do Simples (CSOSN) e CFOP certo para dentro e fora do estado") + ok("• Envio, protocolo e guarda do XML") + "</div>" +
      '<a class="btn out" href="#/notas">Voltar para as notas</a>', "#/notas", true);
  };
  ROTAS.trabalho = function () {
    var st = S(), e = emp(), n = st.funcionarios.length;
    var item = function (i, t, s, h) { return '<a class="tarefa" href="' + h + '"><span class="e">' + ic(i, 24) + '</span><span class="t"><b>' + t + "</b><span>" + s + "</span></span>" + ic("chevron-right", 20) + "</a>"; };
    page(topo("Trabalho") + "<h1>Trabalho</h1><p class=\"mut\">Quem trabalha com você e quanto isso custa.</p>" + item("users", "Funcionários", n ? n + " cadastrados" : "Cadastre quem trabalha com você", "#/funcionarios") + item("calendar-check", "Folha do mês", "Holerites, INSS, IRRF e FGTS", "#/folha") + item("user-round", "Pró-labore", "Sua retirada como sócio", "#/prolabore") + (e.regime === "mei" && n > 1 ? '<div class="card lav"><b>Atenção</b><p class="sm mut" style="margin:6px 0 0">O MEI só pode ter 1 funcionário.</p></div>' : ""), "#/trabalho");
  };

  /* ---------- MIGRAR MEI → SIMPLES ---------- */
  ROTAS.migrar = function () {
    var e = emp();
    if (e.regime !== "mei") { ir("#/"); return; }
    page(topo("Migrar", true) + "<h1>Do MEI para o Simples</h1><div class=\"card\"><b>Quando migrar</b><p class=\"sm mut\" style=\"margin:6px 0 0\">Passou de R$ 81 mil por ano, precisa de mais de 1 funcionário ou quer vender para empresas que pedem crédito de imposto.</p></div><div class=\"card\"><b>O que muda aqui no app</b><p class=\"sm mut\" style=\"margin:6px 0 0\">O imposto passa a ser calculado pela tabela do Simples (anexos), com folha e Fator R. Seu histórico continua.</p></div><div class=\"card lav\"><b>O pedido oficial</b><p class=\"sm mut\" style=\"margin:6px 0 12px\">O desenquadramento do MEI é feito no Portal do Simples Nacional. Depois de pedir, toque no botão abaixo para o app passar a usar as regras do Simples.</p></div><div class=\"gap\"><a class=\"btn out\" target=\"_blank\" rel=\"noopener\" href=\"https://www8.receita.fazenda.gov.br/simplesnacional/\">Abrir o Portal do Simples</a><button class=\"btn\" data-act=\"migrarOk\">Já pedi, usar o Simples no app</button></div>", "#/");
  };
  ACT.migrarOk = function () {
    var e = emp(), anexo = e.atividade === "comercio" ? "I" : e.atividade === "industria" ? "II" : "III_V";
    S().empresa = Object.assign({}, e, { regime: "simples", hibrido: false, anexo: anexo }); save(); toast("Pronto, agora no Simples Nacional"); ir("#/");
  };

  /* ---------- PLANOS ---------- */
  ROTAS.planos = function () {
    var plano = function (n, p, s, d) { return '<div class="card ' + (d ? "lav" : "") + '"><div class="kv"><b>' + n + "</b><b>" + p + "</b></div><p class=\"sm mut\" style=\"margin:0\">" + s + "</p></div>"; };
    var st = S(), ja = st.assinatura && st.assinatura.interesse;
    page(topo("Planos", true) + "<h1>Libere o diagnóstico de 2027</h1><p class=\"mut\">O diagnóstico faz parte de qualquer plano.</p>" + plano("Trimestral", "R$ 67,90/mês", "Cobrado a cada 3 meses") + plano("Semestral", "R$ 57,90/mês", "Cobrado a cada 6 meses", true) + plano("Anual", "R$ 47,90/mês", "Melhor preço") +
      '<div class="card"><b>O pagamento está sendo ativado</b><p class="sm mut" style="margin:6px 0 0">Toque abaixo para ser avisado assim que abrir.</p></div><div class="gap">' + (ja ? '<div class="chip g c">Você está na lista</div>' : '<button class="btn" data-act="interesse">Quero ser avisado</button>') + "</div>", "#/");
  };
  ACT.interesse = function () { var st = S(); st.assinatura = Object.assign({}, st.assinatura, { interesse: Date.now() }); save(); toast("Anotado. Avisamos quando abrir."); rota(); };

  /* ---------- DIAGNÓSTICO 2027 ---------- */
  function dadosDiag() {
    var st = S(), e = emp(), rbt = F.rbt12(new Date()) || e.fat12 || 0, fatMes = rbt / 12;
    var ano = new Date().getFullYear(), ini = ano - 1 + "-" + String(new Date().getMonth() + 1).padStart(2, "0");
    var compras = st.lancamentos.filter(function (l) { return l.valor < 0 && l.categoria === "Compra" && l.data >= ini + "-01"; }).reduce(function (a, l) { return a + Math.abs(l.valor || 0); }, 0) / 12;
    var emp14 = st.clientes.filter(function (c) { return F.soNum(c.doc || c.cnpj || "").length === 14; }).length, b2b = st.clientes.length ? Math.round(emp14 / st.clientes.length * 100) : 50;
    return { rbt: rbt, fatMes: fatMes, compras: Math.round(compras), b2b: b2b };
  }
  function anexos(rbt, fatMes, folha12) {
    var ordem = [["I", "Comércio"], ["II", "Indústria"], ["III", "Serviços com Fator R"], ["V", "Serviços sem Fator R"], ["IV", "Construção, limpeza, vigilância"]];
    return ordem.map(function (a) { var al = F.aliqEfetiva(a[0], rbt || fatMes * 12); return { k: a[0], nome: a[1], aliq: al.efetiva, valor: Math.round(fatMes * al.efetiva) / 100 }; });
  }
  ROTAS.diagnostico = function () {
    var st = S(), e = emp(), d = dadosDiag(), lock = !(st.assinatura && st.assinatura.ativa);
    var hoje = e.regime === "mei" ? F.dasMei(e.atividade).total : F.calcSimples(e, d.fatMes, d.rbt, 0).valor;
    var topoHtml = topo("Diagnóstico", true) + "<h1>Diagnóstico 2027</h1><p class=\"mut\">Como a empresa fica com IBS e CBS.</p>";
    if (lock) {
      page(topoHtml + '<div class="card hero"><div class="sm mut">Seu imposto hoje, estimado</div><div class="num">' + brl(hoje) + '<span class="sm mut"> /mês</span></div></div><div class="card trava"><div class="tl">' + ic("lock", 26) + "</div><b>O resultado completo é do plano</b><ul class=\"lista\"><li>Quanto você paga em 2027 no DAS e no híbrido</li><li>Comparação entre os anexos do Simples</li><li>Efeito dos seus fornecedores no crédito</li><li>Caminho para migrar, se valer a pena</li></ul></div><div class=\"gap\"><a class=\"btn\" href=\"#/planos\">Liberar o diagnóstico</a></div>", "#/");
      return;
    }
    var h = e.regime === "mei" ? null : Calc.simularHibrido(e, { fatMes: d.fatMes, rbt12: d.rbt, comprasCredito: d.compras, pctB2B: d.b2b, folha12: 0 });
    var corpo = '<div class="card hero"><div class="sm mut">Faturamento médio</div><div class="num">' + brl(d.fatMes) + '<span class="sm mut"> /mês</span></div><div class="sm mut">' + brl(d.rbt) + " em 12 meses · " + d.b2b + "% das vendas para empresas</div></div>";
    if (e.regime === "mei") corpo += '<div class="card"><b>O MEI não muda em 2027</b><p class="sm mut" style="margin:6px 0 0">Continua o valor fixo do DAS-MEI, hoje ' + brl(hoje) + ". Se passar de R$ 81 mil, veja como migrar.</p></div>";
    else {
      corpo += '<div class="card ' + (h.recomendacao === "avaliar" ? "lav" : "") + '"><b>' + (h.recomendacao === "avaliar" ? "Vale avaliar o Simples híbrido" : "Continue no DAS por enquanto") + '</b><div class="kv"><span>Hoje (só DAS)</span><b>' + brl(h.das) + '</b></div><div class="kv"><span>Híbrido (DAS + IBS/CBS por fora)</span><b>' + brl(h.totalHib) + '</b></div><div class="kv"><span>Diferença por mês</span><b class="' + (h.diferenca > 0 ? "neg" : "pos") + '">' + (h.diferenca > 0 ? "+" : "") + brl(h.diferenca) + "</b></div></div>";
      corpo += '<h2>Anexos lado a lado</h2><div class="card">' + anexos(d.rbt, d.fatMes).map(function (a) { var atual = (e.anexo === a.k) || (e.anexo === "III_V" && (a.k === "III" || a.k === "V")); return '<div class="kv"><span>Anexo ' + a.k + " · " + a.nome + (atual ? ' <span class="chip">o seu</span>' : "") + "</span><b>" + brl(a.valor) + "</b></div>"; }).join("") + '<p class="sm mut" style="margin:10px 0 0">Mesmo faturamento em cada tabela. Só vale mudar se a atividade permitir.</p></div>';
    }
    corpo += '<h2>Fornecedores</h2><div class="card"><p class="sm mut" style="margin:0 0 10px">Compra de empresa grande gera crédito cheio. De MEI e Simples, crédito menor.</p>' + (st.fornecedores.length ? '<div id="forn">' + st.fornecedores.slice(0, 10).map(function (f, i) { return '<div class="kv"><span>' + esc(f.nome || f.razao || "Fornecedor") + '</span><b id="fn' + i + '">' + (f.regimeFornecedor || "-") + "</b></div>"; }).join("") + '</div><button class="btn out" style="margin-top:12px" data-act="confForn">Conferir o regime de cada um</button>' : '<p class="sm mut" style="margin:0">Cadastre fornecedores pelo CNPJ para ver o efeito no crédito.</p><a class="btn out" style="margin-top:12px" href="#/cadastros">Cadastrar fornecedor</a>') + "</div>";
    page(topoHtml + corpo + '<div class="gap"><a class="btn out" href="#/reforma">Refazer com outros números</a></div>', "#/");
  };
  ACT.confForn = function () {
    var st = S(); st.fornecedores.slice(0, 10).forEach(function (f, i) {
      var doc = F.soNum(f.doc || f.cnpj || ""); if (doc.length !== 14) return;
      F.buscarCnpj(doc).then(function (r) { f.regimeFornecedor = r.mei ? "MEI (sem crédito)" : r.simples ? "Simples (crédito menor)" : "Regime normal (crédito cheio)"; var el = document.getElementById("fn" + i); if (el) el.textContent = f.regimeFornecedor; save(); }).catch(function () { var el = document.getElementById("fn" + i); if (el) el.textContent = "não achei"; });
    });
  };
};
