/* FiscalizaIA: módulos de financeiro, folha, contabilidade, pendências, missão, reforma e certificado. */
window.FIAMod = function (X) {
  "use strict";
  var F = X.F, S = X.S, ROTAS = X.ROTAS, ACT = X.ACT, esc = X.esc, page = X.page, topo = X.topo, wiz = X.wiz, campo = X.campo, opts = X.opts, toast = X.toast, ir = X.ir, save = X.save, rota = X.rota, emp = X.emp, fmtISO = X.fmtISO, hojeISO = X.hojeISO, brl = F.brl;
  var CAT_DESP = [["Compra", "Compra de mercadoria ou material", "", "📦"], ["Conta fixa", "Conta fixa (luz, água, internet, aluguel)", "", "🏠"], ["Pessoal", "Pessoal (salário, pró-labore)", "", "👥"], ["Imposto", "Imposto ou taxa", "", "🏛️"], ["Outra saída", "Outra despesa", "", "🧾"]];
  var $ = function (id) { return document.getElementById(id); };
  var mesAtualISO = function () { return hojeISO().slice(0, 7); };

  /* ---------- FINANCEIRO (hub) ---------- */
  ROTAS.financeiro = function () {
    var h = new Date(), d = Calc.dre(S, h.getFullYear(), h.getMonth()), pv = Calc.previsaoCaixa(S, h, 30), nrec = (S.contas || []).filter(function (c) { return !c.pago && c.tipo === "receber"; }).length, npag = (S.contas || []).filter(function (c) { return !c.pago && c.tipo === "pagar"; }).length;
    var item = function (ic, t, s, hr) { return '<a class="tarefa" href="' + hr + '"><span class="e">' + ic + '</span><span class="t"><b>' + t + "</b><span>" + s + "</span></span>›</a>"; };
    page(topo("Dinheiro") + "<h1>Seu dinheiro</h1>" +
      '<div class="card hero"><div class="sm mut">Lucro de ' + F.MESES[h.getMonth()] + '</div><div class="num" style="font-size:2.4rem">' + brl(d.resultado) + '</div><div class="sm mut">Entrou ' + brl(d.receita) + " · Saiu " + brl(d.despesas) + '</div></div>' +
      '<div class="card"><b>Caixa nos próximos 30 dias</b><div class="num" style="margin:6px 0">' + brl(pv.previsto) + '</div><div class="sm mut">Hoje ' + brl(pv.saldo) + ' · A receber ' + brl(pv.receber) + ' · A pagar ' + brl(pv.pagar) + "</div></div>" +
      item("⬇️", "A receber", nrec + " cobrança(s) em aberto", "#/contas?t=r") + item("⬆️", "A pagar", npag + " conta(s) em aberto", "#/contas?t=p") +
      item("📲", "Cobrar com Pix", "QR Code e link para o cliente", "#/pix") + item("📷", "Despesa com foto", "Guarde o comprovante", "#/despesa") + item("🏦", "Extrato do banco", "Enviar PDF, OFX ou CSV", "#/dinheiro") + item("✍️", "Anotar entrada ou saída", "Sem extrato", "#/lancar"), "#/financeiro");
  };

  /* ---------- CONTAS A PAGAR E A RECEBER ---------- */
  ROTAS.contas = function (p, q) {
    var t = q.get("t") === "p" ? "pagar" : "receber", H = hojeISO(), l = (S.contas || []).filter(function (c) { return c.tipo === t; }).sort(function (a, b) { return (a.pago - b.pago) || a.venc.localeCompare(b.venc); });
    var aberto = l.filter(function (c) { return !c.pago; }).reduce(function (s, c) { return s + c.valor; }, 0);
    page(topo(t === "pagar" ? "A pagar" : "A receber", true) + "<h1>" + (t === "pagar" ? "Contas a pagar" : "Contas a receber") + '</h1><div class="tabs"><button class="' + (t === "receber" ? "on" : "") + '" data-act="ir" data-arg="#/contas?t=r">A receber</button><button class="' + (t === "pagar" ? "on" : "") + '" data-act="ir" data-arg="#/contas?t=p">A pagar</button></div>' +
      '<div class="card"><div class="sm mut">Em aberto</div><div class="num">' + brl(aberto) + '</div></div><a class="btn" href="#/conta-nova?t=' + (t === "pagar" ? "p" : "r") + '">' + (t === "pagar" ? "Anotar uma conta a pagar" : "Anotar uma cobrança") + "</a>" +
      (l.length ? '<div class="card lista" style="margin-top:14px">' + l.map(function (c) { var atras = !c.pago && c.venc < H; return '<div class="it"><div><b>' + esc(c.desc) + "</b><small>Vence " + fmtISO(c.venc) + (c.pago ? " · pago em " + fmtISO(c.pagoEm) : atras ? " · atrasado" : "") + '</small></div><span style="text-align:right"><b>' + brl(c.valor) + "</b><br>" + (c.pago ? '<span class="chip g">Pago</span>' : '<button class="btn sm" style="margin-top:4px" data-act="pagarConta" data-arg="' + c.id + '">' + (t === "pagar" ? "Paguei" : "Recebi") + "</button>" + (t === "receber" ? ' <button class="btn sm out" data-act="cobrarConta" data-arg="' + c.id + '">Cobrar</button>' : "")) + "</span></div>"; }).join("") + "</div>" : '<div class="vazio"><div class="e">' + (t === "pagar" ? "🧾" : "💵") + "</div><p>Nada por aqui.</p></div>"), "#/financeiro", true);
  };
  ROTAS["conta-nova"] = function (p, q) {
    var t = q.get("t") === "p" ? "pagar" : "receber";
    wiz({
      titulo: t === "pagar" ? "Conta a pagar" : "Cobrança", nav: "#/financeiro", init: { venc: hojeISO() }, final: "Salvar", steps: [
        { titulo: t === "pagar" ? "Que conta é essa?" : "Quanto e de quem?", render: function (d) { return campo("desc", d, "Descrição", { ph: t === "pagar" ? "Ex: Conta de luz" : "Ex: Serviço para a Maria" }) + campo("valor", d, "Valor", { mask: "valor", im: "decimal", ph: "Ex: 350 ou 350,50" }) + campo("venc", d, "Vence em", { type: "date" }); }, valida: function (d) { return (d.desc || "").trim().length < 2 ? "Escreva a descrição." : F.parseValor(d.valor) <= 0 ? "Digite o valor." : !d.venc ? "Escolha a data." : null; } }
      ],
      fim: function (d) { (S.contas = S.contas || []).push({ id: F.uid(), tipo: t, desc: d.desc.trim(), valor: F.parseValor(d.valor), venc: d.venc, pago: false }); save(); toast("Salvo!"); ir("#/contas?t=" + (t === "pagar" ? "p" : "r")); }
    });
  };
  ACT.pagarConta = function (id) {
    var c = S.contas.filter(function (x) { return x.id === id; })[0]; if (!c) return;
    c.pago = true; c.pagoEm = hojeISO();
    S.lancamentos.push({ id: F.uid(), data: c.pagoEm, desc: (c.tipo === "pagar" ? "Pago: " : "Recebido: ") + c.desc, valor: c.tipo === "pagar" ? -c.valor : c.valor, categoria: c.tipo === "pagar" ? F.categoria(c.desc, -1) : "Venda", origem: "conta", contaId: c.id, semNota: c.tipo === "receber" });
    save(); toast(c.tipo === "pagar" ? "Conta paga" : "Recebimento registrado"); rota();
  };
  ACT.cobrarConta = function (id) { var c = S.contas.filter(function (x) { return x.id === id; })[0]; S.__cobrar = { desc: c.desc, valor: c.valor }; ir("#/pix?v=" + c.valor + "&d=" + encodeURIComponent(c.desc)); };

  /* ---------- LINK DE COBRANÇA (página pública) ---------- */
  function b64u(o) { return btoa(unescape(encodeURIComponent(JSON.stringify(o)))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""); }
  function unb64u(s) { s = s.replace(/-/g, "+").replace(/_/g, "/"); while (s.length % 4) s += "="; return JSON.parse(decodeURIComponent(escape(atob(s)))); }
  F.linkCobranca = function (o) { return location.origin + location.pathname + "#/cobranca?d=" + b64u(o); };
  ROTAS.cobranca = function (p, q) {
    var o; try { o = unb64u(q.get("d") || ""); } catch (e) { o = null; }
    if (!o || !o.k || !o.v) { page('<div class="vazio"><div class="e">🔗</div><p>Esse link de cobrança não é válido.</p></div>', "", false); return; }
    var cod = F.brcode(o.k, o.n || "Recebedor", o.c || "Brasil", Number(o.v), "FIA" + String(o.t || "").slice(0, 10), o.d || "");
    page('<div style="text-align:center;padding-top:calc(24px + env(safe-area-inset-top))"><img src="icons/logo.svg" alt="FiscalizaIA" style="height:30px"></div><h1 class="c">Pagamento para ' + esc(o.n || "") + "</h1>" + (o.d ? '<p class="mut c">' + esc(o.d) + "</p>" : "") + '<div class="card c"><div class="num" style="font-size:2rem">' + brl(Number(o.v)) + '</div><div class="qr">' + F.qrSvg(cod) + '</div><p class="sm mut">Abra o app do seu banco e escolha pagar com Pix, ler QR Code.</p></div><div class="gap"><button class="btn" data-act="copiar" data-txt="' + esc(cod) + '" data-msg="Pix copia e cola copiado">Copiar o Pix copia e cola</button></div><p class="sm mut c" style="margin-top:18px">Cobrança gerada pelo FiscalizaIA. O pagamento vai direto para o recebedor.</p>', "", false);
  };

  /* ---------- DESPESA COM FOTO ---------- */
  function reduzirImagem(file, max, q) {
    return new Promise(function (res, rej) {
      if (/pdf/i.test(file.type)) { var r0 = new FileReader(); r0.onload = function () { res({ blob: file, dataUrl: r0.result, tipo: "application/pdf" }); }; r0.onerror = rej; r0.readAsDataURL(file); return; }
      var im = new Image(), u = URL.createObjectURL(file);
      im.onload = function () { var k = Math.min(1, max / Math.max(im.width, im.height)), c = document.createElement("canvas"); c.width = Math.round(im.width * k); c.height = Math.round(im.height * k); c.getContext("2d").drawImage(im, 0, 0, c.width, c.height); URL.revokeObjectURL(u); c.toBlob(function (b) { var r = new FileReader(); r.onload = function () { res({ blob: b, dataUrl: r.result, tipo: "image/jpeg" }); }; r.readAsDataURL(b); }, "image/jpeg", q); };
      im.onerror = function () { rej(new Error("imagem inválida")); }; im.src = u;
    });
  }
  ROTAS.despesa = function () {
    wiz({
      titulo: "Despesa com foto", nav: "#/financeiro", init: { data: hojeISO(), cat: "Compra" }, final: "Guardar a despesa", steps: [
        { titulo: "Tire a foto do comprovante", dica: "Nota, cupom ou recibo. Se preferir, pule e anote só os valores.", sem_botao: true, foco: false,
          render: function (d) { return '<label class="btn" style="cursor:pointer">' + (d.foto ? "Trocar a foto" : "Tirar ou escolher a foto") + '<input type="file" id="foto" accept="image/*,application/pdf" capture="environment" hidden></label>' + (d.fotoUrl && d.fotoTipo !== "application/pdf" ? '<img src="' + d.fotoUrl + '" alt="Comprovante" style="width:100%;border-radius:16px;margin-top:12px;border:1px solid var(--line)">' : d.foto ? '<p class="mut">PDF anexado.</p>' : "") + '<div class="gap" style="margin-top:14px">' + (d.foto ? '<button class="btn" data-act="wnext">Continuar</button>' : "") + '<button class="btn out" data-act="wnext">' + (d.foto ? "Continuar sem trocar" : "Pular a foto") + "</button></div>"; },
          depois: function (d, W) { var el = $("foto"); if (el) el.addEventListener("change", function () { var f = el.files[0]; if (!f) return; reduzirImagem(f, 1280, 0.72).then(function (r) { W.d.foto = r.blob; W.d.fotoUrl = r.dataUrl; W.d.fotoTipo = r.tipo; X.redraw(); }).catch(function () { toast("Não consegui ler essa imagem"); }); }); } },
        { titulo: "Quanto foi e com o quê?", render: function (d) { return campo("valor", d, "Valor", { mask: "valor", im: "decimal", ph: "Ex: 87,90" }) + campo("desc", d, "Descrição", { ph: "Ex: Material de escritório" }) + campo("data", d, "Data", { type: "date" }) + '<label class="l">Tipo de despesa</label>' + opts("cat", CAT_DESP.map(function (c) { return [c[0], c[1], "", c[3]]; }), d.cat); }, valida: function (d) { return F.parseValor(d.valor) <= 0 ? "Digite o valor." : (d.desc || "").trim().length < 2 ? "Escreva uma descrição." : null; } }
      ],
      fim: function (d) {
        var l = { id: F.uid(), data: d.data, desc: d.desc.trim(), valor: -F.parseValor(d.valor), categoria: d.cat, origem: "foto" };
        var guardar = function () { S.lancamentos.push(l); save(); toast("Despesa guardada"); ir("#/dinheiro"); };
        if (!d.foto) return guardar();
        if (Nuvem.logado()) Nuvem.enviarAnexo(d.foto, d.fotoTipo === "application/pdf" ? "pdf" : "jpg").then(function (path) { l.anexo = path; guardar(); }).catch(function () { l.anexoLocal = d.fotoUrl.length < 400000 ? d.fotoUrl : ""; guardar(); toast("Guardei sem a foto, tente de novo depois"); });
        else { l.anexoLocal = d.fotoUrl.length < 400000 ? d.fotoUrl : ""; guardar(); }
      }
    });
  };
  ACT.verAnexo = function (id) { var l = S.lancamentos.filter(function (x) { return x.id === id; })[0]; if (!l) return; if (l.anexoLocal) { var w = window.open(); w.document.write('<img src="' + l.anexoLocal + '" style="max-width:100%">'); return; } if (l.anexo) Nuvem.urlAnexo(l.anexo).then(function (u) { window.open(u, "_blank"); }).catch(function () { toast("Não consegui abrir o anexo"); }); };

  /* ---------- FOLHA ---------- */
  var DEP_OPTS = [["0", "Nenhum", "", ""], ["1", "1", "", ""], ["2", "2", "", ""], ["3", "3 ou mais", "", ""]];
  ROTAS.folha = function () {
    var e = emp(), l = S.funcionarios, mes = F.MESES[new Date().getMonth()], tot = { bruto: 0, liq: 0, fgts: 0, pat: 0, custo: 0 };
    var linhas = l.map(function (f) { var h = Calc.holerite(f, e); tot.bruto += h.bruto; tot.liq += h.liquido; tot.fgts += h.fgts; tot.pat += h.patronal; tot.custo += h.custoMes; return { f: f, h: h }; });
    var pl = S.empresa.proLabore ? Calc.proLabore(Number(S.empresa.proLabore)) : null;
    page(topo("Folha", true) + "<h1>Folha de " + mes + "</h1>" + (l.length ? '<div class="card hero"><div class="sm mut">Custo da equipe no mês</div><div class="num" style="font-size:2.2rem">' + brl(tot.custo) + '</div><div class="sm mut">Líquido aos funcionários ' + brl(tot.liq) + " · FGTS " + brl(tot.fgts) + (tot.pat ? " · INSS patronal " + brl(tot.pat) : "") + "</div></div>" : "") +
      (linhas.length ? '<div class="card lista">' + linhas.map(function (x) { return '<a class="it" style="text-decoration:none;color:inherit" href="#/holerite/' + x.f.id + '"><div><b>' + esc(x.f.nome) + "</b><small>" + esc(x.f.cargo) + " · bruto " + brl(x.h.bruto) + '</small></div><div style="text-align:right"><b>' + brl(x.h.liquido) + '</b><br><span class="sm mut">líquido ›</span></div></a>'; }).join("") + "</div>" : '<div class="vazio"><div class="e">🧑‍💼</div><p>Nenhum funcionário cadastrado.</p></div>') +
      (pl ? '<div class="card"><b>Pró-labore</b><div class="kv"><span>Bruto</span><b>' + brl(pl.bruto) + '</b></div><div class="kv"><span>INSS (11%)</span><b>' + brl(pl.inss) + '</b></div><div class="kv"><span>IRRF</span><b>' + brl(pl.irrf) + '</b></div><div class="kv"><span>Líquido</span><b>' + brl(pl.liquido) + "</b></div></div>" : "") +
      '<div class="gap"><a class="btn" href="#/funcionario">Cadastrar funcionário</a>' + (e.regime !== "mei" ? '<a class="btn out" href="#/prolabore">' + (pl ? "Alterar o pró-labore" : "Definir o pró-labore") + "</a>" : "") + '<a class="btn out" href="#/obrigacoes-folha">Obrigações da folha (eSocial, FGTS, DCTFWeb)</a>' + (l.length ? '<button class="btn out" data-act="folhaOk">Confirmar a folha deste mês</button>' : "") + "</div>", "#/mais", true);
  };
  ACT.folhaOk = function () { var c = new Date(new Date().getFullYear(), new Date().getMonth() - 1, 1), pre = c.getFullYear() + "-" + String(c.getMonth() + 1).padStart(2, "0"); S.feitos["missao-" + pre + "-folha"] = true; save(); toast("Folha confirmada na missão do mês"); };
  ROTAS.prolabore = function () {
    wiz({ titulo: "Pró-labore", nav: "#/mais", init: { valor: S.empresa.proLabore ? F.fmtValor(S.empresa.proLabore) : "" }, final: "Salvar", steps: [{ titulo: "Quanto é o seu pró-labore por mês?", dica: "É o salário de quem é sócio. Pode deixar em branco se não retira.", render: function (d) { return campo("valor", d, "", { mask: "valor", im: "decimal", ph: "Ex: 2000" }); }, valida: function () { return null; } }],
      fim: function (d) { S.empresa.proLabore = F.parseValor(d.valor) || 0; save(); toast("Salvo"); ir("#/folha"); } });
  };
  ROTAS.holerite = function (p) {
    var f = S.funcionarios.filter(function (x) { return x.id === p[0]; })[0]; if (!f) { ir("#/folha"); return; }
    var e = emp(), h = Calc.holerite(f, e), mes = F.MESES[new Date().getMonth()] + " de " + new Date().getFullYear(), d13 = Calc.decimoTerceiro(f.salario, 12), fe = Calc.ferias(f.salario, 30);
    page('<div class="no-print">' + topo("Holerite", true) + "</div><h1>" + esc(f.nome) + '</h1><p class="mut">' + esc(f.cargo) + " · " + mes + '</p><div class="card"><div class="kv"><span>Salário</span><b>' + brl(f.salario) + '</b></div><div class="kv"><span>INSS do funcionário</span><b>-' + brl(h.inss) + '</b></div><div class="kv"><span>IRRF</span><b>-' + brl(h.irrf) + "</b></div>" + (h.vt ? '<div class="kv"><span>Vale-transporte (6%)</span><b>-' + brl(h.vt) + "</b></div>" : "") + '<div class="kv"><span><b>Líquido a pagar</b></span><b class="pos">' + brl(h.liquido) + '</b></div></div><div class="card"><b>Custo para a empresa</b><div class="kv"><span>FGTS (8%)</span><b>' + brl(h.fgts) + "</b></div>" + (h.patronal ? '<div class="kv"><span>INSS patronal</span><b>' + brl(h.patronal) + "</b></div>" : "") + '<div class="kv"><span>Custo no mês</span><b>' + brl(h.custoMes) + '</b></div><div class="kv"><span>Com 13º e férias guardados</span><b>' + brl(h.custoComProvisao) + '</b></div><p class="sm mut" style="margin:8px 0 0">' + esc(h.nota) + '</p></div><div class="card"><b>13º e férias (valores de apoio)</b><div class="kv"><span>13º salário (líquido)</span><b>' + brl(d13.liquido) + '</b></div><div class="kv"><span>Férias de 30 dias (líquido, com 1/3)</span><b>' + brl(fe.liquido) + '</b></div></div><div class="gap no-print"><button class="btn out" data-act="imprimir">Imprimir ou salvar em PDF</button></div><p class="sm mut">Estimativa com as tabelas de INSS e IRRF de 2026. Confira com o seu contador antes de pagar.</p>', "#/mais", true);
  };
  ACT.imprimir = function () { window.print(); };
  ROTAS["obrigacoes-folha"] = function () {
    var e = emp(), mei = e.regime === "mei", it = function (t, d, h) { return '<div class="card"><b>' + t + '</b><p class="sm mut" style="margin:6px 0 10px">' + d + "</p>" + (h ? '<a class="btn sm out" target="_blank" rel="noopener" href="' + h[1] + '">' + h[0] + "</a>" : "") + "</div>"; };
    page(topo("Folha", true) + "<h1>Obrigações da folha</h1><p class=\"mut\">O app calcula os valores. O envio é feito nos sistemas do governo. Siga os passos.</p>" +
      it("1. eSocial", "Cadastre admissões e eventos de cada funcionário. " + (mei ? "O MEI usa o eSocial Simplificado." : "Todo mês, feche a folha no eSocial."), ["Abrir o eSocial", "https://www.gov.br/esocial/pt-br"]) +
      it("2. FGTS Digital", "Gere a guia do FGTS (8% do salário) até o dia 20 e pague por Pix.", ["Abrir o FGTS Digital", "https://fgtsdigital.sistema.gov.br/portal/"]) +
      (mei ? "" : it("3. DCTFWeb", "O Simples Nacional entrega a DCTFWeb só se tiver INSS de folha em Anexo IV ou serviços em que a empresa retém. Confira com seu contador.", ["Abrir o e-CAC", "https://cav.receita.fazenda.gov.br/"])) +
      it("Prazo de pagamento", "FGTS e INSS vencem no dia 20 do mês seguinte (ajustado para dia útil).") +
      it("Quanto vai sair", "Veja o custo de cada funcionário na tela da folha.", ["Ver a folha", "#/folha"]), "#/mais", true);
  };

  /* ---------- CONTABILIDADE ---------- */
  ROTAS.contabil = function (p, q) {
    var h = new Date(), a = Number(q.get("a")) || h.getFullYear(), m = q.get("m") != null ? Number(q.get("m")) : h.getMonth(), feitas = Calc.conciliar(S); if (feitas) save();
    var li = Calc.livroCaixa(S, a, m), dr = Calc.dre(S, a, m), semNota = Calc.entradasSemNota(S, a + "-" + String(m + 1).padStart(2, "0") + "-01").filter(function (l) { return l.data.slice(0, 7) === a + "-" + String(m + 1).padStart(2, "0"); });
    var prev = new Date(a, m - 1, 1), next = new Date(a, m + 1, 1), link = function (d) { return "#/contabil?a=" + d.getFullYear() + "&m=" + d.getMonth(); };
    var cats = Object.keys(dr.porCategoria).sort(function (x, y) { return dr.porCategoria[y] - dr.porCategoria[x]; });
    page(topo("Contabilidade", true) + "<h1>Contabilidade</h1>" + '<div class="row" style="align-items:center"><a class="btn sm out" href="' + link(prev) + '">‹</a><b class="c" style="flex:3">' + F.MESES[m] + " de " + a + '</b><a class="btn sm out" href="' + link(next) + '">›</a></div>' +
      '<div class="card"><b>Resultado do mês</b><div class="kv"><span>Receita</span><b class="pos">' + brl(dr.receita) + '</b></div><div class="kv"><span>Despesas</span><b class="neg">' + brl(dr.despesas) + '</b></div><div class="kv"><span>Impostos pagos</span><b>' + brl(dr.impostos) + '</b></div><div class="kv"><span><b>Resultado</b></span><b>' + brl(dr.resultado) + (dr.receita ? " (" + String(dr.margem).replace(".", ",") + "%)" : "") + "</b></div></div>" +
      (cats.length ? '<div class="card"><b>Despesas por tipo</b>' + cats.map(function (c) { return '<div class="kv"><span>' + esc(c) + "</span><b>" + brl(dr.porCategoria[c]) + "</b></div>"; }).join("") + "</div>" : "") +
      (semNota.length ? '<div class="card" style="border-color:#F5B84B"><b>' + semNota.length + " entrada(s) sem nota</b><p class=\"sm mut\">Dinheiro que entrou no extrato e não bate com nenhuma nota. Emita a nota ou marque como não é venda.</p>" + semNota.slice(0, 8).map(function (l) { return '<div class="it"><div><b>' + esc(l.desc) + "</b><small>" + fmtISO(l.data) + '</small></div><span><b>' + brl(l.valor) + '</b> <button class="btn sm out" data-act="naoVenda" data-arg="' + l.id + '">Não é venda</button></span></div>'; }).join("") + "</div>" : "") +
      '<h2>Livro-caixa</h2>' + (li.length ? '<div class="card lista">' + li.map(function (i) { return '<div class="it"><div><b>' + esc(i.desc) + "</b><small>" + fmtISO(i.data) + " · " + esc(i.cat) + '</small></div><span style="text-align:right"><span class="' + (i.valor >= 0 ? "pos" : "neg") + '">' + brl(i.valor) + '</span><br><small class="mut">saldo ' + brl(i.saldo) + "</small></span></div>"; }).join("") + "</div>" : '<div class="vazio"><p>Sem lançamentos neste mês.</p></div>') +
      '<div class="gap"><button class="btn out" data-act="exportarLivro" data-arg="' + a + "-" + m + '">Baixar o livro-caixa (planilha)</button><button class="btn out" data-act="imprimir">Imprimir o resultado</button></div><p class="sm mut" style="margin-top:12px">' + (feitas ? feitas + " entrada(s) do extrato foram ligadas às suas notas automaticamente. " : "") + 'Este é um controle gerencial. A escrituração oficial é feita por contador habilitado.</p>', "#/mais", true);
  };
  ACT.naoVenda = function (id) { var l = S.lancamentos.filter(function (x) { return x.id === id; })[0]; if (l) { l.ignorar = true; l.categoria = "Outra entrada"; save(); rota(); } };
  ACT.exportarLivro = function (a) { var p = a.split("-").map(Number), li = Calc.livroCaixa(S, p[0], p[1]); X.baixar("livro-caixa-" + p[0] + "-" + String(p[1] + 1).padStart(2, "0") + ".csv", Calc.csv([["Data", "Descrição", "Tipo", "Valor", "Saldo"]].concat(li.map(function (i) { return [fmtISO(i.data), i.desc, i.cat, String(i.valor).replace(".", ","), String(i.saldo).replace(".", ",")]; }))), "text/csv"); toast("Planilha baixada"); };

  /* ---------- PENDÊNCIAS ---------- */
  var certCache = null;
  function certStatus() { if (!Nuvem.logado()) return Promise.resolve(null); if (certCache) return Promise.resolve(certCache); return Nuvem.certificado().then(function (c) { certCache = c || "nenhum"; if (c) { c.dias = Math.floor((new Date(c.valido_ate) - new Date()) / 86400000); } return certCache; }).catch(function () { return null; }); }
  F.listaPendencias = function () { return Calc.pendencias(S, new Date(), X.feriados(), certCache); };
  ROTAS.pendencias = function () {
    certStatus().then(function () {
      var l = F.listaPendencias(), cor = { alta: "r", media: "y", baixa: "" };
      page(topo("Pendências", true) + "<h1>O que precisa de atenção</h1>" + (l.length ? "" : '<div class="parabens"><div class="e">✅</div><h2>Tudo em dia</h2><p class="mut">Nenhuma pendência encontrada agora.</p></div>') + l.map(function (p) { return '<div class="card"><span class="chip ' + cor[p.g] + '">' + (p.g === "alta" ? "Urgente" : p.g === "media" ? "Atenção" : "Quando puder") + "</span><b style=\"display:block;margin:8px 0 4px\">" + esc(p.titulo) + '</b><p class="sm mut">' + esc(p.detalhe) + '</p><a class="btn sm" href="' + p.href + '">' + esc(p.rot) + "</a></div>"; }).join("") + '<p class="sm mut">O app confere os seus dados toda vez que você abre. A checagem automática nos órgãos precisa do certificado digital.</p>', "#/", true);
    });
  };

  ROTAS.pago = function (p) { var id = p[0]; if (/^das-\d{4}-\d+$/.test(id)) { S.guias[id] = { pago: true, valor: 0, fora: true, quando: Date.now() }; S.feitos[id] = true; save(); toast("Marcado como pago"); } ir("#/pendencias"); };

  /* ---------- MISSÃO DO MÊS ---------- */
  ROTAS.missao = function () {
    var m = Calc.missao(S, new Date()), pct = Math.round(m.feitos / m.total * 100);
    page(topo("Missão", true) + "<h1>Missão de " + m.mes + '</h1><div class="card hero"><div class="num">' + m.feitos + " de " + m.total + '</div><div class="bar"><i style="width:' + pct + '%"></i></div><div class="sm mut">' + (m.feitos === m.total ? "Missão cumprida! Mês fechado." : "Cerca de 10 minutos por mês.") + "</div></div>" + m.passos.map(function (p) { return '<div class="tarefa ' + (p.ok ? "feito" : "") + '"><span class="e">' + (p.ok ? "✅" : "⬜") + '</span><span class="t"><b>' + esc(p.t) + "</b></span>" + (p.ok ? (p.manual ? '<button class="btn sm out" data-act="missaoDesfazer" data-arg="' + p.k + '">Desfazer</button>' : "") : (p.k === "fechar" ? '<button class="btn sm" data-act="missaoMarcar" data-arg="' + p.k + '">Aprovar</button>' : '<a class="btn sm" href="' + p.href + '">Fazer</a>' + (p.manual ? ' <button class="btn sm out" data-act="missaoMarcar" data-arg="' + p.k + '">Já fiz</button>' : ""))) + "</div>"; }).join(""), "#/", true);
  };
  ACT.missaoMarcar = function (k) { var m = Calc.missao(S, new Date()); S.feitos["missao-" + m.pre + "-" + k] = true; save(); rota(); };
  ACT.missaoDesfazer = function (k) { var m = Calc.missao(S, new Date()); delete S.feitos["missao-" + m.pre + "-" + k]; save(); rota(); };

  /* ---------- REFORMA 2027 ---------- */
  ROTAS.reforma = function () {
    var e = emp(), rbt = F.rbt12(new Date()) || e.fat12 || 0;
    wiz({
      titulo: "Reforma 2027", nav: "#/mais", init: { fatMes: rbt ? F.fmtValor(rbt / 12) : "", compras: "", b2b: "50" }, final: "Ver o resultado", steps: [
        { titulo: "Quanto a empresa vende por mês?", dica: "Uma média dos últimos meses.", render: function (d) { return campo("fatMes", d, "", { mask: "valor", im: "decimal", ph: "Ex: 30000" }); }, valida: function (d) { return F.parseValor(d.fatMes) <= 0 ? "Digite um valor." : null; } },
        { titulo: "Quanto compra por mês de fornecedores que dão crédito?", dica: "Compras de empresas (com nota). Compra de MEI ou pessoa física não conta.", render: function (d) { return campo("compras", d, "", { mask: "valor", im: "decimal", ph: "Ex: 8000 (ou 0)" }); }, valida: function (d) { return d.compras === undefined || d.compras === "" ? "Digite um valor. Se não tem, coloque 0." : null; } },
        { titulo: "Quanto das suas vendas é para outras empresas?", dica: "Esse é o ponto que mais decide.", render: function (d) { return opts("b2b", [["0", "Quase nada", "Vendo para o consumidor final", "🙂"], ["30", "Cerca de 30%", "", "🧮"], ["60", "Mais da metade", "", "🏢"], ["90", "Quase tudo", "Meus clientes são empresas", "🏭"]], d.b2b); }, valida: function (d) { return d.b2b ? null : "Escolha uma opção."; } }
      ],
      fim: function (d) { S.__reforma = d; ir("#/reforma-resultado"); }
    });
  };
  ROTAS["reforma-resultado"] = function () {
    var d = S.__reforma, e = emp(); if (!d) { ir("#/reforma"); return; }
    if (e.regime === "mei") { page(topo("Reforma 2027", true) + '<h1>O MEI não muda</h1><p>O MEI continua pagando o valor fixo do DAS-MEI em 2027. O Simples híbrido é uma opção para empresas do Simples Nacional.</p><a class="btn" href="#/">Voltar</a>', "#/mais", true); return; }
    var r = Calc.simularHibrido(e, { fatMes: F.parseValor(d.fatMes), rbt12: F.rbt12(new Date()) || e.fat12, comprasCredito: F.parseValor(d.compras), pctB2B: Number(d.b2b), folha12: 0 }), ok = r.recomendacao === "avaliar";
    page(topo("Reforma 2027", true) + "<h1>" + (ok ? "Vale avaliar o híbrido" : "Continue no DAS por enquanto") + '</h1><div class="card ' + (ok ? "lav" : "") + '"><div class="kv"><span>Imposto hoje (só DAS)</span><b>' + brl(r.das) + '</b></div><div class="kv"><span>DAS no híbrido (sem PIS/Cofins)</span><b>' + brl(r.dasHib) + '</b></div><div class="kv"><span>CBS por fora (menos créditos)</span><b>' + brl(r.cbs) + '</b></div><div class="kv"><span>IBS por fora</span><b>' + brl(r.ibs) + '</b></div><div class="kv"><span><b>Total no híbrido</b></span><b>' + brl(r.totalHib) + '</b></div><div class="kv"><span><b>Diferença por mês</b></span><b class="' + (r.diferenca > 0 ? "neg" : "pos") + '">' + (r.diferenca > 0 ? "+" : "") + brl(r.diferenca) + '</b></div></div><div class="card"><b>O que o cliente empresa ganha</b><div class="kv"><span>Crédito hoje (dentro do DAS)</span><b>' + brl(r.creditoClienteTrad) + '</b></div><div class="kv"><span>Crédito no híbrido</span><b>' + brl(r.creditoClienteHib) + '</b></div><div class="kv"><span>Ganho do cliente por mês</span><b>' + brl(r.ganhoCliente) + '</b></div></div><p>' + (ok ? "Você vende bastante para empresas. O híbrido custa " + brl(Math.max(r.diferenca, 0)) + " a mais por mês, mas dá ao seu cliente " + brl(r.ganhoCliente) + " de crédito, o que ajuda a vender mais ou cobrar melhor." : "Você vende pouco para empresas ou compra pouco com crédito. O híbrido deve sair mais caro e o cliente quase não ganha. Reveja quando as regras forem finais.") + '</p><p class="sm mut">Estimativa com CBS de 8,8% e IBS de 0,1% em 2027 (alíquota de referência da LC 214/2025). As regras do Simples híbrido ainda podem mudar. Decida com o seu contador.</p><a class="btn out" href="#/reforma">Refazer a simulação</a>', "#/mais", true);
  };

  /* ---------- CERTIFICADO DIGITAL ---------- */
  ROTAS.certificado = function () {
    if (!Nuvem.logado()) { page(topo("Certificado", true) + '<h1>Certificado digital</h1><p>Para guardar o certificado com segurança você precisa de uma conta.</p><a class="btn" href="#/entrar?m=novo">Criar conta grátis</a>', "#/mais", true); return; }
    page(topo("Certificado", true) + '<h1>Certificado digital</h1><p class="mut">Carregando...</p>', "#/mais", true);
    Nuvem.certificado().then(function (c) {
      certCache = c || "nenhum"; var dias = c ? Math.floor((new Date(c.valido_ate) - new Date()) / 86400000) : null;
      page(topo("Certificado", true) + "<h1>Certificado digital</h1>" + (emp().regime === "mei" ? '<div class="card lav"><b>Para o MEI, o certificado é opcional</b><p class="sm mut" style="margin:6px 0 0">Você emite a nota no portal do governo com a conta gov.br e gera o DAS sem certificado. Envie o certificado A1 só se quiser que o app emita a nota por você.</p></div>' : "") + (c ? '<div class="card"><div class="kv"><span>Titular</span><b>' + esc(c.titular) + '</b></div><div class="kv"><span>CNPJ</span><b>' + F.maskCnpj(c.cnpj) + '</b></div><div class="kv"><span>Válido até</span><b>' + fmtISO(c.valido_ate.slice(0, 10)) + '</b></div><div class="kv"><span>Situação</span><b>' + (dias <= 0 ? '<span class="chip r">Vencido</span>' : dias <= 30 ? '<span class="chip y">Vence em ' + dias + " dias</span>" : '<span class="chip g">Válido (' + dias + " dias)</span>") + "</b></div></div>" : '<p>O e-CNPJ A1 é o arquivo que a certificadora entrega (.pfx ou .p12). Você envia uma vez e ele fica guardado cifrado.</p>') +
        '<div class="card lav"><b>' + (c ? "Trocar o certificado" : "Enviar o certificado") + '</b><label class="l" for="pfx">Arquivo (.pfx ou .p12)</label><input id="pfx" type="file" accept=".pfx,.p12"><label class="l" for="pfxs">Senha do certificado</label><input id="pfxs" type="password" autocomplete="off" placeholder="A senha que a certificadora deu"><div class="err" id="cerr"></div><button class="btn" id="cbtn" style="margin-top:12px" data-act="enviarCert">Enviar com segurança</button></div>' +
        '<div class="card"><b>Como guardamos</b><p class="sm mut" style="margin:6px 0 0">O arquivo e a senha são cifrados (AES-256) no servidor. Nem o app no seu celular consegue ler de volta. Você pode apagar quando quiser. O certificado A3 (token ou cartão) não funciona, precisa ser o A1.</p></div>' + (c ? '<button class="btn out" style="color:var(--bad)" data-act="revogarCert">Apagar o certificado</button>' : ""), "#/mais", true);
    }).catch(function () { page(topo("Certificado", true) + '<h1>Certificado digital</h1><p class="neg">Não consegui falar com o servidor. Tente de novo.</p>', "#/mais", true); });
  };
  ACT.enviarCert = function () {
    var f = $("pfx").files[0], se = $("pfxs").value, er = $("cerr"), bt = $("cbtn");
    if (!f) { er.textContent = "Escolha o arquivo do certificado."; return; } if (!se) { er.textContent = "Digite a senha do certificado."; return; }
    er.textContent = ""; bt.disabled = true; bt.textContent = "Enviando...";
    var fr = new FileReader(); fr.onload = function () {
      var b64 = String(fr.result).split(",")[1];
      Nuvem.enviarCertificado(b64, se, emp().cnpj).then(function () { $("pfxs").value = ""; certCache = null; toast("Certificado guardado"); rota(); }).catch(function (x) { bt.disabled = false; bt.textContent = "Enviar com segurança"; er.textContent = x.message; });
    }; fr.readAsDataURL(f);
  };
  ACT.revogarCert = function () { if (!confirm("Apagar o certificado guardado?")) return; Nuvem.revogarCertificado().then(function () { certCache = null; toast("Certificado apagado"); rota(); }); };

  /* ---------- VARREDURA INICIAL ---------- */
  ROTAS.varredura = function () {
    var e = emp(); page(topo("Varredura", true) + "<h1>Conferindo a sua empresa</h1><p class=\"mut\">Consultando a Receita Federal...</p>", "#/", true);
    Promise.all([F.buscarCnpj(e.cnpj).catch(function () { return null; }), certStatus()]).then(function (r) {
      var c = r[0], cert = r[1], h = new Date(), mei = e.regime === "mei", us = mei ? F.limiteMei(h.getFullYear()) : (F.rbt12(h) || e.fat12), lim = mei ? 81000 : 4800000, pct = Math.round(us / lim * 100);
      var linha = function (t, v, cls) { return '<div class="kv"><span>' + t + '</span><b><span class="chip ' + (cls || "") + '">' + v + "</span></b></div>"; };
      var regimeOk = c ? (mei ? c.mei : c.simples) : null, sit = c ? /ATIVA/i.test(c.situacao) : null, pend = F.listaPendencias(), alta = pend.filter(function (p) { return p.g === "alta"; }).length;
      page(topo("Varredura", true) + "<h1>" + (alta ? alta + " ponto(s) de atenção" : "Tudo certo por aqui") + '</h1><div class="card">' + (c ? linha("Situação do CNPJ", c.situacao || "-", sit ? "g" : "r") + linha(mei ? "Enquadrado como MEI" : "Optante pelo Simples", regimeOk ? "Sim" : "Não confere", regimeOk ? "g" : "r") + linha("Atividade principal", c.cnaeDesc ? c.cnaeDesc.slice(0, 28) : c.cnae, "") : linha("Receita Federal", "Sem resposta agora", "y")) + linha("Limite " + (mei ? "do MEI" : "do Simples") + " usado", pct + "%", pct > 90 ? "r" : pct > 70 ? "y" : "g") + linha("Pendências no app", alta ? alta + " urgente(s)" : pend.length ? pend.length + " no total" : "Nenhuma", alta ? "r" : pend.length ? "y" : "g") + linha("Certificado digital", cert === "nenhum" || !cert ? "Não enviado" : (cert.dias <= 0 ? "Vencido" : "Válido"), cert && cert !== "nenhum" && cert.dias > 30 ? "g" : "y") + "</div>" +
        (c && regimeOk === false ? '<div class="card" style="border-color:var(--bad)"><b>O regime não confere com a Receita</b><p class="sm mut">Você escolheu ' + (mei ? "MEI" : "Simples") + ", mas a Receita mostra outro enquadramento. Corrija em Minha empresa ou confira com um contador.</p></div>" : "") +
        '<div class="card lav"><b>O que ainda não dá para conferir</b><p class="sm mut" style="margin:6px 0 0">Dívidas, certidões e a caixa postal da Receita exigem acesso autorizado com o certificado digital ao e-CAC. Essa conexão ainda não está ligada neste app.</p></div><a class="btn" href="#/pendencias">Ver as pendências</a>', "#/", true);
    });
  };

  /* menu */
  X.extraMenu = function (item) { return item("📌", "Pendências", "O que precisa de atenção", "#/pendencias") + item("🎯", "Missão do mês", "Feche o mês em 10 minutos", "#/missao") + item("🔎", "Varredura da empresa", "Confere a Receita e o seu regime", "#/varredura") + item("🧑‍💼", "Folha de pagamento", "Holerite, FGTS e pró-labore", "#/folha") + item("📚", "Contabilidade", "Livro-caixa, resultado e conciliação", "#/contabil") + item("🔮", "Reforma de 2027", "Vale o Simples híbrido?", "#/reforma") + item("🏛️", "Receita Federal", "Guia, declaração, caixa postal e situação", "#/receita") + item("🔐", "Certificado digital", "Guardado com segurança", "#/certificado"); };
};
