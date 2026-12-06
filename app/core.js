/* FiscalizaIA: núcleo (dados, impostos, Pix, OFX, integrações). Sem dependências. */
var FIA = (function () {
  "use strict";

  /* ---------- armazenamento local ---------- */
  var KEY = "fia.v1";
  var vazio = function () {
    return { empresa: null, clientes: [], fornecedores: [], notas: [], lancamentos: [], funcionarios: [], contas: [], guias: {}, feitos: {}, integ: { nfse: { provedor: "", token: "" }, ia: { url: "" }, pix: { chave: "", nome: "", cidade: "" }, lembretes: false }, criado: Date.now() };
  };
  var estado = vazio();
  function carregar() {
    try { var s = JSON.parse(localStorage.getItem(KEY)); if (s) estado = Object.assign(vazio(), s); } catch (e) {}
    return estado;
  }
  function serializar() { return JSON.stringify(estado, function (k, v) { return k.indexOf("__") === 0 ? undefined : v; }); }
  function salvar(semNuvem) { try { localStorage.setItem(KEY, serializar()); } catch (e) {} if (!semNuvem && typeof FIA !== "undefined" && FIA.aoSalvar) FIA.aoSalvar(); }
  function definir(obj) { Object.keys(estado).forEach(function (k) { delete estado[k]; }); Object.assign(estado, vazio(), obj || {}); salvar(true); return estado; }
  function zerar() { definir(vazio()); }
  function uid() { return Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-4); }

  /* ---------- formatação ---------- */
  var brl = function (n) { return (Number(n) || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" }); };
  var soNum = function (s) { return String(s || "").replace(/\D/g, ""); };
  function maskCnpj(v) { v = soNum(v).slice(0, 14); return v.replace(/^(\d{2})(\d)/, "$1.$2").replace(/^(\d{2})\.(\d{3})(\d)/, "$1.$2.$3").replace(/\.(\d{3})(\d)/, ".$1/$2").replace(/(\d{4})(\d)/, "$1-$2"); }
  function maskCpf(v) { v = soNum(v).slice(0, 11); return v.replace(/(\d{3})(\d)/, "$1.$2").replace(/(\d{3})(\d)/, "$1.$2").replace(/(\d{3})(\d{1,2})$/, "$1-$2"); }
  function maskDoc(v) { return soNum(v).length > 11 ? maskCnpj(v) : maskCpf(v); }
  function maskFone(v) { var d = soNum(v).slice(0, 11); return d.length > 10 ? d.replace(/(\d{2})(\d{5})(\d{4})/, "($1) $2-$3") : d.replace(/(\d{2})(\d{4})(\d{0,4})/, "($1) $2-$3").replace(/-$/, ""); }
  function maskCep(v) { return soNum(v).slice(0, 8).replace(/(\d{5})(\d)/, "$1-$2"); }
  function parseValor(s) { // "1.234,56", "350", "350,5", "1.500", "1234.56"
    s = String(s == null ? "" : s).replace(/[^\d,.-]/g, "");
    if (!s) return 0;
    if (s.indexOf(",") > -1) s = s.replace(/\./g, "").replace(",", ".");
    else if (/^-?\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, "");
    return parseFloat(s) || 0;
  }
  function maskValor(v) { // enquanto digita: só números e uma vírgula, até 2 casas
    v = String(v || "").replace(/[^\d,]/g, ""); var i = v.indexOf(",");
    if (i > -1) v = v.slice(0, i + 1) + v.slice(i + 1).replace(/,/g, "").slice(0, 2);
    return v;
  }
  function fmtValor(n) { return (Number(n) || 0).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }

  /* ---------- validações ---------- */
  function cnpjValido(c) {
    c = soNum(c); if (c.length !== 14 || /^(\d)\1+$/.test(c)) return false;
    var calc = function (n) { var s = 0, p = n - 7; for (var i = 0; i < n; i++) { s += c[i] * p--; if (p < 2) p = 9; } var r = s % 11; return r < 2 ? 0 : 11 - r; };
    return calc(12) == c[12] && calc(13) == c[13];
  }
  function cpfValido(c) {
    c = soNum(c); if (c.length !== 11 || /^(\d)\1+$/.test(c)) return false;
    var calc = function (n) { var s = 0; for (var i = 0; i < n; i++) s += c[i] * (n + 1 - i); var r = (s * 10) % 11; return r === 10 ? 0 : r; };
    return calc(9) == c[9] && calc(10) == c[10];
  }

  /* ---------- impostos: MEI e Simples Nacional ---------- */
  var SALARIO_MIN = 1621; // 2026
  function dasMei(atividade) { // atividade: comercio | servico | ambos
    var inss = Math.round(SALARIO_MIN * 5) / 100; // 5% do salário mínimo
    var extra = atividade === "servico" ? 5 : atividade === "ambos" ? 6 : 1; // ISS R$5 / ICMS R$1
    return { total: Math.round((inss + extra) * 100) / 100, inss: inss, imposto: extra, rotulo: atividade === "servico" ? "ISS" : atividade === "ambos" ? "ICMS e ISS" : "ICMS" };
  }
  var ANEXOS = {
    I: { nome: "Comércio", f: [[180000, 4.0, 0], [360000, 7.3, 5940], [720000, 9.5, 13860], [1800000, 10.7, 22500], [3600000, 14.3, 87300], [4800000, 19.0, 378000]] },
    II: { nome: "Indústria", f: [[180000, 4.5, 0], [360000, 7.8, 5940], [720000, 10.0, 13860], [1800000, 11.2, 22500], [3600000, 14.7, 85500], [4800000, 30.0, 720000]] },
    III: { nome: "Serviços (com Fator R)", f: [[180000, 6.0, 0], [360000, 11.2, 9360], [720000, 13.5, 17640], [1800000, 16.0, 35640], [3600000, 21.0, 125640], [4800000, 33.0, 648000]] },
    IV: { nome: "Serviços (construção, vigilância, limpeza)", f: [[180000, 4.5, 0], [360000, 9.0, 8100], [720000, 10.2, 12420], [1800000, 14.0, 39780], [3600000, 22.0, 183780], [4800000, 33.0, 828000]] },
    V: { nome: "Serviços (sem Fator R)", f: [[180000, 15.5, 0], [360000, 18.0, 4500], [720000, 19.5, 9900], [1800000, 20.5, 17100], [3600000, 23.0, 62100], [4800000, 30.5, 540000]] }
  };
  function aliqEfetiva(anexo, rbt12) {
    var t = ANEXOS[anexo].f, i = 0;
    while (i < t.length - 1 && rbt12 > t[i][0]) i++;
    var f = t[i];
    if (rbt12 <= 0) return { efetiva: f[1], nominal: f[1], faixa: i + 1 };
    var ef = (rbt12 * f[1] / 100 - f[2]) / rbt12 * 100;
    return { efetiva: Math.max(ef, 0), nominal: f[1], faixa: i + 1, deducao: f[2] };
  }
  /* anexo efetivo: serviços "III_V" decide pelo Fator R (folha 12m / receita 12m >= 28%) */
  function escolherAnexo(emp, rbt12, folha12) {
    if (emp.anexo === "III_V") {
      var fr = rbt12 > 0 ? folha12 / rbt12 : 0;
      return { anexo: fr >= 0.28 ? "III" : "V", fatorR: fr };
    }
    return { anexo: emp.anexo, fatorR: null };
  }
  function calcSimples(emp, faturamentoMes, rbt12, folha12) {
    var ref = rbt12 > 0 ? rbt12 : faturamentoMes * 12;
    var esc = escolherAnexo(emp, ref, folha12 || 0);
    var a = aliqEfetiva(esc.anexo, ref);
    var valor = Math.round(faturamentoMes * a.efetiva) / 100;
    return { valor: valor, anexo: esc.anexo, fatorR: esc.fatorR, aliqEfetiva: a.efetiva, aliqNominal: a.nominal, faixa: a.faixa, rbt12: ref, acimaSublimite: ref > 3600000, acimaTeto: ref > 4800000 };
  }

  /* ---------- datas, vencimentos e obrigações ---------- */
  var MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
  var feriadosCache = {};
  function diaUtil(d, feriados) {
    d = new Date(d.getFullYear(), d.getMonth(), d.getDate());
    var iso = function (x) { return x.getFullYear() + "-" + String(x.getMonth() + 1).padStart(2, "0") + "-" + String(x.getDate()).padStart(2, "0"); };
    while (d.getDay() === 0 || d.getDay() === 6 || (feriados && feriados.indexOf(iso(d)) > -1)) d.setDate(d.getDate() + 1);
    return d;
  }
  function vencimentoDas(ano, mes /*0-11 do mês de competência*/, feriados) {
    return diaUtil(new Date(ano, mes + 1, 20), feriados || []);
  }
  function fmtData(d) { return String(d.getDate()).padStart(2, "0") + "/" + String(d.getMonth() + 1).padStart(2, "0") + "/" + d.getFullYear(); }
  function diasAte(d) { var h = new Date(); h.setHours(0, 0, 0, 0); return Math.round((d - h) / 86400000); }
  function obrigacoes(emp, hoje, feriados) {
    hoje = hoje || new Date();
    var out = [], y = hoje.getFullYear(), mei = emp && emp.regime === "mei";
    // DAS dos próximos 3 meses de competência (mês anterior em diante)
    for (var k = -1; k <= 1; k++) {
      var c = new Date(y, hoje.getMonth() + k, 1);
      out.push({ id: "das-" + c.getFullYear() + "-" + (c.getMonth() + 1), tipo: "das", titulo: (mei ? "Pagar o DAS-MEI de " : "Pagar o imposto (DAS) de ") + MESES[c.getMonth()], data: vencimentoDas(c.getFullYear(), c.getMonth(), feriados), comp: [c.getFullYear(), c.getMonth()] });
    }
    if (mei) out.push({ id: "dasn-" + y, tipo: "anual", titulo: "Declaração anual do MEI (DASN-SIMEI)", data: new Date(y, 4, 31), ajuda: "Declare quanto o MEI faturou no ano passado." });
    else out.push({ id: "defis-" + y, tipo: "anual", titulo: "Declaração anual do Simples (DEFIS)", data: new Date(y, 2, 31), ajuda: "Informe os dados da empresa do ano passado." });
    out.push({ id: "fgts-" + y + "-" + hoje.getMonth(), tipo: "folha", titulo: "FGTS dos funcionários", data: diaUtil(new Date(y, hoje.getMonth(), 20), feriados || []), so: "func" });
    return out.filter(function (o) { return !o.so || (estado.funcionarios && estado.funcionarios.length); })
      .filter(function (o) { return o.data >= new Date(hoje.getFullYear(), hoje.getMonth() - 1, 1); })
      .sort(function (a, b) { return a.data - b.data; });
  }

  /* ---------- Pix (BR Code estático, padrão do Banco Central) ---------- */
  function crc16(s) {
    var c = 0xFFFF;
    for (var i = 0; i < s.length; i++) { c ^= s.charCodeAt(i) << 8; for (var j = 0; j < 8; j++) c = (c & 0x8000) ? ((c << 1) ^ 0x1021) & 0xFFFF : (c << 1) & 0xFFFF; }
    return c.toString(16).toUpperCase().padStart(4, "0");
  }
  function semAcento(s) { return String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^A-Za-z0-9 .\-]/g, ""); }
  function brcode(chave, nome, cidade, valor, txid, msg) {
    var f = function (id, v) { v = String(v); return id + String(v.length).padStart(2, "0") + v; };
    var mai = f("00", "br.gov.bcb.pix") + f("01", chave) + (msg ? f("02", semAcento(msg).slice(0, 40)) : "");
    var s = f("00", "01") + f("01", "11") + f("26", mai) + f("52", "0000") + f("53", "986") + (valor > 0 ? f("54", valor.toFixed(2)) : "") + f("58", "BR") + f("59", semAcento(nome).slice(0, 25) || "RECEBEDOR") + f("60", semAcento(cidade).slice(0, 15) || "BRASIL") + f("62", f("05", (txid || "***").replace(/[^A-Za-z0-9]/g, "").slice(0, 25) || "***"));
    s += "6304";
    return s + crc16(s);
  }
  function qrSvg(texto, tam) {
    if (typeof qrcode !== "function") return "";
    var q = qrcode(0, "M"); q.addData(texto); q.make();
    return q.createSvgTag({ cellSize: 4, margin: 2, scalable: true });
  }

  /* ---------- extrato: OFX e CSV ---------- */
  function lerOfx(txt) {
    var out = [], blocos = txt.split(/<STMTTRN>/i).slice(1);
    blocos.forEach(function (b) {
      var g = function (tag) { var m = b.match(new RegExp("<" + tag + ">([^<\\r\\n]*)", "i")); return m ? m[1].trim() : ""; };
      var d = g("DTPOSTED").slice(0, 8), v = parseFloat(g("TRNAMT").replace(",", "."));
      if (!d || isNaN(v)) return;
      out.push({ data: d.slice(0, 4) + "-" + d.slice(4, 6) + "-" + d.slice(6, 8), desc: g("MEMO") || g("NAME") || "Lançamento", valor: v, fitid: g("FITID") });
    });
    return out;
  }
  function lerCsv(txt) {
    var linhas = txt.split(/\r?\n/).filter(Boolean), out = [];
    if (!linhas.length) return out;
    var sep = (linhas[0].match(/;/g) || []).length >= (linhas[0].match(/,/g) || []).length ? ";" : ",";
    linhas.forEach(function (l) {
      var c = l.split(sep).map(function (x) { return x.replace(/^"|"$/g, "").trim(); });
      var dm = c.join("|").match(/(\d{2})\/(\d{2})\/(\d{4})|(\d{4})-(\d{2})-(\d{2})/);
      if (!dm) return;
      var data = dm[1] ? dm[3] + "-" + dm[2] + "-" + dm[1] : dm[4] + "-" + dm[5] + "-" + dm[6];
      var valor = null, desc = "";
      c.forEach(function (x) { if (/^-?[\d.]+,\d{2}$|^-?\d+\.\d{2}$|^-?\d+$/.test(x.replace(/\s|R\$/g, "")) && valor === null && !/\//.test(x)) valor = parseValor(x); else if (isNaN(parseFloat(x)) && !/\d{2}\/\d{2}\/\d{4}|\d{4}-\d{2}-\d{2}/.test(x) && x.length > desc.length) desc = x; });
      if (valor === null) return;
      out.push({ data: data, desc: desc || "Lançamento", valor: valor });
    });
    return out;
  }

  /* ---------- extrato em PDF (texto já extraído em linhas) ---------- */
  var RX_VAL = /(-?\s?(?:R\$\s?)?\d{1,3}(?:\.\d{3})*,\d{2})\s*([DC])?(?![\d,])/g;
  var SAIDA = /(compra|pagamento|pagto|debito|d[eé]bito|tarifa|saque|enviado|pix enviad|transf.*enviada|boleto|fatura|iof|juros|anuidade|cesta)/i;
  var ENTRADA = /(recebid|credito|cr[eé]dito|deposito|dep[oó]sito|pix receb|transf.*recebida|rendimento|estorno|resgate)/i;
  function lerTextoExtrato(linhas, anoPadrao) {
    var out = [];
    linhas.forEach(function (l) {
      l = String(l).replace(/\s+/g, " ").trim();
      var m = l.match(/^(\d{2})\/(\d{2})(?:\/(\d{2,4}))?\s+(.*)$/);
      if (!m) return;
      var ano = m[3] ? (m[3].length === 2 ? "20" + m[3] : m[3]) : String(anoPadrao);
      var resto = m[4], vals = [], mm;
      RX_VAL.lastIndex = 0;
      while ((mm = RX_VAL.exec(resto))) vals.push({ txt: mm[1], dc: mm[2], i: mm.index });
      if (!vals.length) return;
      var v = vals[0], desc = resto.slice(0, v.i).trim() || resto.replace(RX_VAL, "").trim() || "Lançamento";
      var num = parseValor(v.txt.replace(/R\$/, "")), neg = /^-/.test(v.txt.replace(/\s/g, "")) || v.dc === "D";
      var tudo = resto.toLowerCase();
      if (!/^-/.test(v.txt.replace(/\s/g, "")) && v.dc !== "D" && v.dc !== "C") neg = ENTRADA.test(tudo) ? false : SAIDA.test(tudo);
      num = Math.abs(num); if (neg) num = -num;
      if (!num) return;
      out.push({ data: ano + "-" + m[2] + "-" + m[1], desc: desc.replace(/\s+[DC]$/, "").slice(0, 80), valor: num });
    });
    return out;
  }
  function categoria(desc, valor) {
    var d = semAcento(desc).toLowerCase();
    if (valor >= 0) return /pix|ted|doc|recebid|deposit|venda|cliente/.test(d) ? "Venda" : "Outra entrada";
    if (/das|simples|darf|imposto|receita federal|inss|fgts/.test(d)) return "Imposto";
    if (/energia|luz|agua|internet|telefone|aluguel|condominio/.test(d)) return "Conta fixa";
    if (/salario|folha|pagamento func|13o|ferias/.test(d)) return "Pessoal";
    if (/fornecedor|compra|mercadoria|material|estoque/.test(d)) return "Compra";
    return "Outra saída";
  }

  /* ---------- integrações (APIs públicas, sem chave) ---------- */
  function get(url, ms) {
    var ctl = new AbortController(), t = setTimeout(function () { ctl.abort(); }, ms || 9000);
    return fetch(url, { signal: ctl.signal }).then(function (r) { clearTimeout(t); if (!r.ok) throw new Error("http " + r.status); return r.json(); });
  }
  function buscarCnpj(cnpj) {
    cnpj = soNum(cnpj);
    return get("https://brasilapi.com.br/api/cnpj/v1/" + cnpj).then(function (d) {
      var cnae = String(d.cnae_fiscal || ""), cn2 = cnae.slice(0, 2);
      return {
        cnpj: cnpj, razao: d.razao_social || "", fantasia: d.nome_fantasia || "", situacao: d.descricao_situacao_cadastral || "",
        cnae: cnae, cnaeDesc: d.cnae_fiscal_descricao || "", uf: d.uf || "", municipio: d.municipio || "",
        codMunicipio: String(d.codigo_municipio_ibge || ""), cep: d.cep || "", logradouro: (d.descricao_tipo_de_logradouro ? d.descricao_tipo_de_logradouro + " " : "") + (d.logradouro || ""), numero: d.numero || "", bairro: d.bairro || "",
        simples: !!d.opcao_pelo_simples, mei: !!d.opcao_pelo_mei, fone: d.ddd_telefone_1 || "", email: d.email || "",
        sugestao: /^(45|46|47)/.test(cn2) ? "comercio" : /^(10|11|12|13|14|15|16|17|18|19|20|21|22|23|24|25|26|27|28|29|30|31|32|33)/.test(cn2) ? "industria" : "servico"
      };
    });
  }
  function buscarCep(cep) { return get("https://brasilapi.com.br/api/cep/v1/" + soNum(cep)); }
  function buscarFeriados(ano) {
    if (feriadosCache[ano]) return Promise.resolve(feriadosCache[ano]);
    return get("https://brasilapi.com.br/api/feriados/v1/" + ano).then(function (l) { feriadosCache[ano] = l.map(function (x) { return x.date; }); return feriadosCache[ano]; }).catch(function () { return []; });
  }
  function icsEvento(titulo, data, desc) {
    var d = data.getFullYear() + String(data.getMonth() + 1).padStart(2, "0") + String(data.getDate()).padStart(2, "0");
    return "BEGIN:VCALENDAR\r\nVERSION:2.0\r\nPRODID:-//FiscalizaIA//PT\r\nBEGIN:VEVENT\r\nUID:" + uid() + "@fiscalizaia\r\nDTSTAMP:" + d + "T090000Z\r\nDTSTART;VALUE=DATE:" + d + "\r\nSUMMARY:" + titulo + "\r\nDESCRIPTION:" + (desc || "") + "\r\nBEGIN:VALARM\r\nTRIGGER:-P2D\r\nACTION:DISPLAY\r\nDESCRIPTION:" + titulo + "\r\nEND:VALARM\r\nEND:VEVENT\r\nEND:VCALENDAR";
  }
  function waLink(fone, texto) { var n = soNum(fone); if (n.length <= 11) n = "55" + n; return "https://wa.me/" + n + "?text=" + encodeURIComponent(texto); }

  /* ---------- resumo do negócio ---------- */
  function ym(d) { return d.slice(0, 7); }
  function receitasPorMes() {
    var m = {};
    estado.notas.filter(function (n) { return n.status !== "cancelada"; }).forEach(function (n) { m[ym(n.data)] = (m[ym(n.data)] || 0) + n.valor; });
    estado.lancamentos.filter(function (l) { return l.valor > 0 && l.categoria === "Venda" && l.semNota; }).forEach(function (l) { m[ym(l.data)] = (m[ym(l.data)] || 0) + l.valor; });
    return m;
  }
  function rbt12(refDate) { // soma dos 12 meses ANTERIORES ao mês de referência
    var m = receitasPorMes(), s = 0, base = new Date(refDate.getFullYear(), refDate.getMonth(), 1);
    for (var i = 1; i <= 12; i++) { var d = new Date(base.getFullYear(), base.getMonth() - i, 1); s += m[d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0")] || 0; }
    return s;
  }
  function limiteMei(ano) { var m = receitasPorMes(), s = 0; Object.keys(m).forEach(function (k) { if (k.slice(0, 4) == ano) s += m[k]; }); return s; }

  return { carregar: carregar, salvar: salvar, definir: definir, serializar: serializar, zerar: zerar, uid: uid, get estado() { return estado; },
    brl: brl, soNum: soNum, maskCnpj: maskCnpj, maskCpf: maskCpf, maskDoc: maskDoc, maskFone: maskFone, maskCep: maskCep, maskValor: maskValor, fmtValor: fmtValor, parseValor: parseValor,
    cnpjValido: cnpjValido, cpfValido: cpfValido, dasMei: dasMei, calcSimples: calcSimples, ANEXOS: ANEXOS, aliqEfetiva: aliqEfetiva, SALARIO_MIN: SALARIO_MIN,
    MESES: MESES, vencimentoDas: vencimentoDas, fmtData: fmtData, diasAte: diasAte, obrigacoes: obrigacoes, diaUtil: diaUtil,
    brcode: brcode, qrSvg: qrSvg, crc16: crc16, lerOfx: lerOfx, lerCsv: lerCsv, lerTextoExtrato: lerTextoExtrato, categoria: categoria,
    buscarCnpj: buscarCnpj, buscarCep: buscarCep, buscarFeriados: buscarFeriados, icsEvento: icsEvento, waLink: waLink,
    receitasPorMes: receitasPorMes, rbt12: rbt12, limiteMei: limiteMei, semAcento: semAcento };
})();
