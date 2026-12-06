/* FiscalizaIA: folha, contabilidade, pendências, missão e reforma 2027. Funções puras (recebem o estado). */
var Calc = (function () {
  "use strict";
  var r2 = function (n) { return Math.round(((Number(n) || 0) + 1e-9) * 100) / 100; };
  var iso = function (d) { return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); };

  /* ================= FOLHA (tabelas de 2026) ================= */
  var SAL_MIN = 1621, TETO_INSS = 8475.55, DEP = 189.59, SIMPL = 607.20;
  var INSS_F = [[1621.00, 0.075], [2902.84, 0.09], [4354.27, 0.12], [8475.55, 0.14]];
  var IRRF_F = [[2428.80, 0, 0], [2826.65, 0.075, 182.16], [3751.05, 0.15, 394.16], [4664.68, 0.225, 675.49], [Infinity, 0.275, 908.73]];
  function inss(sal) { var t = Math.min(sal, TETO_INSS), prev = 0, s = 0; INSS_F.forEach(function (f) { if (t > prev) s += (Math.min(t, f[0]) - prev) * f[1]; prev = f[0]; }); return r2(s); }
  function irrfTabela(base) { if (base <= 0) return 0; for (var i = 0; i < IRRF_F.length; i++) if (base <= IRRF_F[i][0]) return Math.max(0, base * IRRF_F[i][1] - IRRF_F[i][2]); return 0; }
  /* IRRF mensal com a regra de 2026 (Lei 15.270): redutor até R$ 7.350 de rendimento */
  function irrf(bruto, inssV, dep) {
    var legal = bruto - inssV - (dep || 0) * DEP, simpl = bruto - SIMPL, base = Math.min(legal, simpl);
    var imp = irrfTabela(base), red = 0;
    if (bruto <= 5000) red = imp; else if (bruto <= 7350) red = Math.max(0, 978.62 - 0.133145 * bruto);
    return r2(Math.max(0, imp - red));
  }
  /* custo de um empregado para a empresa, conforme regime */
  function encargosEmpresa(sal, emp) {
    var fgts = r2(sal * 0.08), patronal = 0, nota = "";
    if (emp && emp.regime === "mei") { patronal = r2(sal * 0.03); nota = "MEI: 3% de INSS patronal e 8% de FGTS."; }
    else if (emp && emp.anexo === "IV") { patronal = r2(sal * 0.20); nota = "Anexo IV: INSS patronal de 20% fora do DAS, mais RAT."; }
    else nota = "Simples (Anexos I, II, III ou V): o INSS patronal já está dentro do DAS.";
    return { fgts: fgts, patronal: patronal, nota: nota };
  }
  function holerite(f, emp, extras) {
    extras = extras || {};
    var sal = Number(f.salario) || 0, hextra = Number(extras.horasExtras) || 0, adic = Number(extras.outros) || 0, falt = Number(extras.faltas) || 0;
    var bruto = r2(sal + hextra + adic - falt), i = inss(bruto), ir = irrf(bruto, i, f.dependentes || 0), vt = f.vt ? r2(Math.min(bruto * 0.06, Number(f.vtValor) || bruto * 0.06)) : 0;
    var desc = r2(i + ir + vt), liq = r2(bruto - desc), enc = encargosEmpresa(bruto, emp);
    return { bruto: bruto, inss: i, irrf: ir, vt: vt, descontos: desc, liquido: liq, fgts: enc.fgts, patronal: enc.patronal, nota: enc.nota,
      provisoes: r2(bruto / 12 + bruto / 12 / 3 + bruto / 12), // 13º + férias + 1/3 por mês
      custoMes: r2(bruto + enc.fgts + enc.patronal), custoComProvisao: r2(bruto + enc.fgts + enc.patronal + bruto / 12 * (1 + 1 / 3 + 1) * 1.08) };
  }
  function proLabore(valor) { var i = r2(Math.min(valor, TETO_INSS) * 0.11), ir = irrf(valor, i, 0); return { bruto: valor, inss: i, irrf: ir, liquido: r2(valor - i - ir) }; }
  function decimoTerceiro(sal, meses) { var b = r2(sal / 12 * meses), i = inss(b), ir = irrf(b, i, 0); return { bruto: b, inss: i, irrf: ir, liquido: r2(b - i - ir), fgts: r2(b * 0.08) }; }
  function ferias(sal, dias) { dias = dias || 30; var base = r2(sal / 30 * dias), terco = r2(base / 3), bruto = r2(base + terco), i = inss(bruto), ir = irrf(bruto, i, 0); return { base: base, terco: terco, bruto: bruto, inss: i, irrf: ir, liquido: r2(bruto - i - ir), fgts: r2(bruto * 0.08) }; }

  /* ================= LANÇAMENTOS, CONCILIAÇÃO, LIVRO-CAIXA, DRE ================= */
  var diasEntre = function (a, b) { return Math.abs((new Date(a) - new Date(b)) / 86400000); };
  function conciliar(S) { // liga entradas do extrato a notas do mesmo valor (até 10 dias de diferença)
    var feitas = 0, usadas = {};
    S.lancamentos.forEach(function (l) { if (l.notaId) usadas[l.notaId] = 1; });
    S.lancamentos.forEach(function (l) {
      if (l.valor <= 0 || l.notaId || l.origem !== "extrato") return;
      var n = S.notas.filter(function (x) { return x.status !== "cancelada" && !usadas[x.id] && Math.abs(x.valor - l.valor) < 0.005 && diasEntre(x.data, l.data) <= 10; })[0];
      if (n) { l.notaId = n.id; l.conciliado = true; usadas[n.id] = 1; feitas++; }
    });
    return feitas;
  }
  function entradasSemNota(S, desde) {
    return S.lancamentos.filter(function (l) { return l.valor > 0 && l.origem === "extrato" && !l.notaId && l.categoria === "Venda" && !l.semNota && !l.ignorar && l.data >= desde; });
  }
  function livroCaixa(S, ano, mes /*0-11*/) {
    var pre = ano + "-" + String(mes + 1).padStart(2, "0"), itens = [];
    S.notas.forEach(function (n) { if (n.status !== "cancelada" && n.data.slice(0, 7) === pre) itens.push({ data: n.data, desc: "Nota " + n.numero + " · " + n.clienteNome + " · " + n.descricao, valor: n.valor, cat: "Venda", orig: "nota" }); });
    S.lancamentos.forEach(function (l) { if (l.data.slice(0, 7) !== pre) return; if (l.valor > 0 && l.notaId) return; /* já contada pela nota */ itens.push({ data: l.data, desc: l.desc, valor: l.valor, cat: l.categoria, orig: l.origem || "manual" }); });
    itens.sort(function (a, b) { return a.data.localeCompare(b.data); });
    var s = 0; itens.forEach(function (i) { s = r2(s + i.valor); i.saldo = s; });
    return itens;
  }
  function dre(S, ano, mes) {
    var itens = livroCaixa(S, ano, mes), rec = 0, porCat = {}, desp = 0;
    itens.forEach(function (i) { if (i.valor > 0) rec += i.valor; else { desp += -i.valor; porCat[i.cat] = r2((porCat[i.cat] || 0) + -i.valor); } });
    var imp = porCat["Imposto"] || 0;
    return { receita: r2(rec), despesas: r2(desp), impostos: r2(imp), porCategoria: porCat, resultado: r2(rec - desp), margem: rec > 0 ? r2((rec - desp) / rec * 100) : 0 };
  }
  function csv(linhas) { return "﻿" + linhas.map(function (l) { return l.map(function (c) { c = String(c == null ? "" : c); return /[;"\n]/.test(c) ? '"' + c.replace(/"/g, '""') + '"' : c; }).join(";"); }).join("\r\n"); }

  /* ================= FINANCEIRO ================= */
  function saldoAtual(S) { return r2(S.lancamentos.reduce(function (s, l) { return s + l.valor; }, 0)); }
  function previsaoCaixa(S, hoje, dias) {
    var lim = iso(new Date(hoje.getTime() + (dias || 30) * 86400000)), h = iso(hoje), receber = 0, pagar = 0;
    (S.contas || []).forEach(function (c) { if (c.pago) return; if (c.venc <= lim) { if (c.tipo === "receber") receber += c.valor; else pagar += c.valor; } });
    return { saldo: saldoAtual(S), receber: r2(receber), pagar: r2(pagar), previsto: r2(saldoAtual(S) + receber - pagar) };
  }

  /* ================= REFORMA 2027 (estimativa, premissas editáveis) ================= */
  var PIS_COFINS = { I: [15.5, 15.5, 15.5, 15.5, 15.5, 34.4], II: [14.0, 14.0, 14.0, 14.0, 14.0, 25.5], III: [15.6, 17.1, 16.6, 16.6, 15.6, 19.5], IV: [21.5, 25.0, 24.0, 23.0, 22.0, 25.0], V: [17.15, 17.15, 18.15, 19.15, 17.15, 20.0] };
  function simularHibrido(emp, p) { // p: {fatMes, rbt12, folha12, comprasCredito, pctB2B, cbs, ibs, anexo}
    var fat = Number(p.fatMes) || 0, rbt = Number(p.rbt12) || fat * 12, cbs = (p.cbs == null ? 8.8 : p.cbs) / 100, ibs = (p.ibs == null ? 0.1 : p.ibs) / 100;
    var calc = FIA.calcSimples(Object.assign({}, emp, p.anexo ? { anexo: p.anexo } : {}), fat, rbt, p.folha12 || 0);
    var share = (PIS_COFINS[calc.anexo] || PIS_COFINS.I)[calc.faixa - 1] / 100;
    var das = calc.valor, dasHib = r2(das * (1 - share)), compras = Number(p.comprasCredito) || 0;
    var cbsDevida = r2(Math.max(0, fat * cbs - compras * cbs)), ibsDevido = r2(Math.max(0, fat * ibs - compras * ibs)), totalHib = r2(dasHib + cbsDevida + ibsDevido);
    var b2b = Math.min(1, Math.max(0, (Number(p.pctB2B) || 0) / 100)), creditoTrad = r2(das * share * b2b), creditoHib = r2(fat * b2b * (cbs + ibs));
    var ganhoCliente = r2(creditoHib - creditoTrad), diff = r2(totalHib - das);
    var rec = ganhoCliente > diff && b2b >= 0.3 ? "avaliar" : "manter";
    return { calc: calc, das: das, shareDas: share, dasHib: dasHib, cbs: cbsDevida, ibs: ibsDevido, totalHib: totalHib, diferenca: diff, creditoClienteTrad: creditoTrad, creditoClienteHib: creditoHib, ganhoCliente: ganhoCliente, recomendacao: rec };
  }

  /* ================= PENDÊNCIAS E MISSÃO ================= */
  function pendencias(S, hoje, feriados, cert) {
    var e = S.empresa, out = [], F = FIA, H = iso(hoje), add = function (g, t, d, rot, href, id) { out.push({ id: id || t, g: g, titulo: t, detalhe: d, rot: rot, href: href }); };
    if (!e) return out;
    for (var k = 1; k <= 3; k++) { // DAS das 3 últimas competências
      var c = new Date(hoje.getFullYear(), hoje.getMonth() - k, 1), id = "das-" + c.getFullYear() + "-" + (c.getMonth() + 1), g = S.guias[id], venc = F.vencimentoDas(c.getFullYear(), c.getMonth(), feriados), dias = F.diasAte(venc);
      if (g && g.pago) continue;
      var antes = venc < new Date(e.criado || 0); // venceu antes de a pessoa começar a usar o app: não dá para saber se foi pago
      if (dias < 0 && antes) add("baixa", "Confirme o imposto de " + F.MESES[c.getMonth()], "Venceu em " + F.fmtData(venc) + ", antes de você entrar no app. Se já pagou, marque como pago.", "Já paguei", "#/pago/" + id, id);
      else if (dias < 0) add("alta", "Imposto de " + F.MESES[c.getMonth()] + " em atraso", "Venceu em " + F.fmtData(venc) + ". Pague o quanto antes para reduzir multa e juros.", "Resolver", "#/imposto", id);
      else if (dias <= 5) add("media", "Imposto de " + F.MESES[c.getMonth()] + " vence em " + dias + " dia(s)", "Vence em " + F.fmtData(venc) + ".", "Calcular e pagar", "#/imposto", id);
    }
    F.obrigacoes(e, hoje, feriados).forEach(function (o) { if (o.tipo !== "anual" || S.feitos[o.id]) return; var d = F.diasAte(o.data); if (d >= 0 && d <= 45) add(d <= 15 ? "alta" : "media", o.titulo + " em " + d + " dia(s)", "Prazo: " + F.fmtData(o.data) + ". " + (o.ajuda || ""), "Ver na agenda", "#/agenda", o.id); });
    if (e.regime === "mei") { var us = F.limiteMei(hoje.getFullYear()); if (us > 81000) add("alta", "Passou do limite do MEI", "Você faturou " + F.brl(us) + " no ano. O limite é R$ 81.000. Veja com um contador a mudança para o Simples.", "Ver limite", "#/", "limite"); else if (us > 64800) add("media", "Perto do limite do MEI", "Já usou " + F.brl(us) + " dos R$ 81.000 do ano.", "Ver limite", "#/", "limite"); if (S.funcionarios.length > 1) add("alta", "MEI só pode ter 1 funcionário", "Você cadastrou " + S.funcionarios.length + ".", "Ver equipe", "#/funcionarios", "mei-func"); }
    else { var rb = F.rbt12(hoje) || e.fat12; if (rb > 4320000) add("alta", "Perto do teto do Simples", "Faturamento de 12 meses: " + F.brl(rb) + ". O teto é R$ 4,8 milhões.", "Ver limite", "#/", "limite"); else if (rb > 3600000) add("media", "Acima do sublimite de R$ 3,6 milhões", "ICMS e ISS passam a ser pagos por fora do DAS.", "Entender", "#/ajuda", "sublimite"); }
    (S.contas || []).forEach(function (c) { if (c.pago || c.venc >= H) return; add(c.tipo === "pagar" ? "alta" : "media", (c.tipo === "pagar" ? "Conta a pagar vencida: " : "Cliente em atraso: ") + c.desc, F.brl(c.valor) + " venceu em " + F.fmtData(new Date(c.venc + "T12:00:00")) + ".", c.tipo === "pagar" ? "Pagar" : "Cobrar", "#/contas?t=" + (c.tipo === "pagar" ? "p" : "r"), "conta-" + c.id); });
    var rasc = S.notas.filter(function (n) { return n.status === "rascunho" && diasEntre(n.data, H) > 3; }); if (rasc.length) add("media", rasc.length + " nota(s) ainda em rascunho", "Emita no portal ou pelo app e marque como emitida.", "Ver notas", "#/notas", "rascunhos");
    var d60 = iso(new Date(hoje.getTime() - 60 * 86400000)), sn = entradasSemNota(S, d60); if (sn.length) add("media", sn.length + " entrada(s) no extrato sem nota", "Soma " + F.brl(sn.reduce(function (s, x) { return s + x.valor; }, 0)) + ". Toda venda precisa de nota ou de registro.", "Conferir", "#/contabil?v=sem-nota", "sem-nota");
    var ult = S.lancamentos.filter(function (l) { return l.origem === "extrato"; }).map(function (l) { return l.data; }).sort().pop();
    if (ult && F.diasAte(new Date(ult + "T12:00:00")) < -35) add("baixa", "Extrato desatualizado", "O último extrato guardado vai até " + F.fmtData(new Date(ult + "T12:00:00")) + ".", "Enviar extrato", "#/dinheiro", "extrato-velho");
    if (cert === "nenhum" && !(S.empresa && S.empresa.regime === "mei")) add("baixa", "Certificado digital ainda não enviado", "Com ele o app passa a consultar a Receita e emitir notas.", "Enviar", "#/certificado", "cert");
    else if (cert && cert.dias != null && cert.dias <= 30) add(cert.dias <= 0 ? "alta" : "media", cert.dias <= 0 ? "Certificado digital vencido" : "Certificado vence em " + cert.dias + " dia(s)", "Renove com a certificadora e envie o novo.", "Atualizar", "#/certificado", "cert");
    var ordem = { alta: 0, media: 1, baixa: 2 }; return out.sort(function (a, b) { return ordem[a.g] - ordem[b.g]; });
  }
  function missao(S, hoje) {
    var e = S.empresa, mesAtual = iso(hoje).slice(0, 7), comp = new Date(hoje.getFullYear(), hoje.getMonth() - 1, 1), pre = comp.getFullYear() + "-" + String(comp.getMonth() + 1).padStart(2, "0");
    var dasId = "das-" + comp.getFullYear() + "-" + (comp.getMonth() + 1), feito = function (k) { return !!S.feitos["missao-" + pre + "-" + k]; };
    var passos = [
      { k: "extrato", t: "Enviar o extrato de " + FIA.MESES[comp.getMonth()], ok: S.lancamentos.some(function (l) { return l.origem === "extrato" && l.data.slice(0, 7) === pre; }) || feito("extrato"), href: "#/dinheiro", manual: true },
      { k: "notas", t: "Conferir as vendas e as notas", ok: S.notas.some(function (n) { return n.data.slice(0, 7) === pre && n.status !== "cancelada"; }) || feito("notas"), href: "#/notas", manual: true },
      { k: "folha", t: "Confirmar a folha do mês", ok: feito("folha"), href: "#/folha", manual: true, se: S.funcionarios.length > 0 },
      { k: "imposto", t: "Calcular o imposto", ok: !!(S.guias[dasId]) || feito("imposto"), href: "#/imposto" },
      { k: "pago", t: "Pagar a guia", ok: !!(S.guias[dasId] && S.guias[dasId].pago), href: "#/imposto" },
      { k: "fechar", t: "Aprovar o fechamento do mês", ok: feito("fechar"), href: "#/missao", manual: true }
    ].filter(function (p) { return p.se === undefined || p.se; });
    var n = passos.filter(function (p) { return p.ok; }).length;
    return { mes: FIA.MESES[comp.getMonth()], pre: pre, passos: passos, feitos: n, total: passos.length };
  }

  return { SAL_MIN: SAL_MIN, inss: inss, irrf: irrf, holerite: holerite, proLabore: proLabore, decimoTerceiro: decimoTerceiro, ferias: ferias, encargosEmpresa: encargosEmpresa,
    conciliar: conciliar, entradasSemNota: entradasSemNota, livroCaixa: livroCaixa, dre: dre, csv: csv, saldoAtual: saldoAtual, previsaoCaixa: previsaoCaixa,
    simularHibrido: simularHibrido, PIS_COFINS: PIS_COFINS, pendencias: pendencias, missao: missao, r2: r2 };
})();
