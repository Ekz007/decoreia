/* FiscalizaIA: telas e fluxos passo a passo. */
(function () {
  "use strict";
  var F = FIA, S = F.carregar(), $app = document.getElementById("app"), $nav = document.getElementById("nav");
  var esc = function (s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); };
  var hojeISO = function () { var d = new Date(); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); };
  var fmtISO = function (s) { return s ? s.slice(8, 10) + "/" + s.slice(5, 7) + "/" + s.slice(0, 4) : ""; };
  var feriados = [], CTX = {};
  var instalar = null;
  window.addEventListener("beforeinstallprompt", function (e) { e.preventDefault(); instalar = e; });

  function toast(m) { var t = document.getElementById("toast"); t.textContent = m; t.classList.add("on"); clearTimeout(toast.t); toast.t = setTimeout(function () { t.classList.remove("on"); }, 2600); }
  function emp() { return S.empresa; }
  function save() { F.salvar(); }
  function copiar(txt, msg) { (navigator.clipboard ? navigator.clipboard.writeText(txt) : Promise.reject()).then(function () { toast(msg || "Copiado"); }).catch(function () { var t = document.createElement("textarea"); t.value = txt; document.body.appendChild(t); t.select(); try { document.execCommand("copy"); toast(msg || "Copiado"); } catch (e) { toast("Não consegui copiar"); } t.remove(); }); }
  function baixar(nome, txt, tipo) { var a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([txt], { type: tipo || "text/plain" })); a.download = nome; document.body.appendChild(a); a.click(); a.remove(); }
  function ir(h) { location.hash = h; }

  /* ---------- casca ---------- */
  var NAV = [["#/", "house", "Geral"], ["#/financeiro", "wallet", "Financeiro"], ["#/notas", "receipt", "Notas"], ["#/trabalho", "briefcase", "Trabalho"], ["#/mais", "menu", "Mais"]];
  function drawNav(on, mostrar) {
    $nav.className = mostrar ? "" : "off"; document.body.classList.toggle("sem-nav", !mostrar);
    $nav.innerHTML = NAV.map(function (n) { return '<a href="' + n[0] + '" class="' + (n[0] === on ? "on" : "") + '"><span>' + (window.IC ? window.IC(n[1], 24) : "") + "</span>" + n[2] + "</a>"; }).join("");
  }
  function topo(titulo, voltar) {
    return '<div class="top">' + (voltar ? '<button class="back" data-act="voltar" aria-label="Voltar">←</button>' : '<img class="logo" src="icons/logo.svg" alt="FiscalizaIA">') + '<div class="sp"></div>' + (Nuvem.logado() ? '<a href="#/conta" class="chip g nuvemchip" id="nuvemchip" style="margin-right:6px;text-decoration:none">' + rotuloNuvem(Nuvem.status) + "</a>" : "") + (titulo ? '<span class="chip">' + esc(titulo) + "</span>" : "") + "</div>";
  }
  function rotuloNuvem(s) { return { salvando: "☁ salvando...", salvo: "☁ salvo", offline: "☁ sem internet", erro: "☁ erro, tentando", local: "☁" }[s] || "☁"; }
  Nuvem.onStatus(function (s) { var c = document.getElementById("nuvemchip"); if (c) { c.textContent = rotuloNuvem(s); c.className = "chip nuvemchip " + (s === "salvo" ? "g" : s === "salvando" ? "" : "y"); } });
  window.addEventListener("fia-sync", function () { S = F.estado; if (!document.getElementById("wb")) rota(); });
  function page(html, on, nav) { $app.innerHTML = html; drawNav(on, nav !== false); window.scrollTo(0, 0); }

  /* ---------- wizard genérico ---------- */
  var W = null;
  function wiz(cfg) { W = { cfg: cfg, i: 0, d: Object.assign({}, cfg.init || {}), msg: "" }; drawW(); }
  function stepsAtivos() { return W.cfg.steps.filter(function (s) { return !s.se || s.se(W.d); }); }
  function drawW() {
    var st = stepsAtivos(), s = st[W.i], n = st.length;
    var pr = '<div class="prog">' + st.map(function (_, k) { return '<i class="' + (k < W.i ? "on" : k === W.i ? "now" : "") + '"></i>'; }).join("") + "</div><div class=\"pass\">Passo " + (W.i + 1) + " de " + n + "</div>";
    var ultimo = W.i === n - 1;
    var corpo = s.render(W.d, W);
    page(topo(W.cfg.titulo, true) + pr + "<h1>" + s.titulo + "</h1>" + (s.dica ? '<p class="mut">' + s.dica + "</p>" : "") + '<div id="wb">' + corpo + '</div><div class="err" id="werr">' + esc(W.msg) + '</div><div class="gap" style="margin-top:18px">' + (s.sem_botao ? "" : '<button class="btn" data-act="wnext">' + ((typeof s.botao === "function" ? s.botao(W.d) : s.botao) || (ultimo ? (W.cfg.final || "Concluir") : "Continuar")) + "</button>") + ((typeof s.pular === "function" ? s.pular(W.d) : s.pular) ? '<button class="btn out" data-act="wpular">' + (typeof s.pular === "function" ? s.pular(W.d) : s.pular) + "</button>" : "") + "</div>", W.cfg.nav || "#/mais", false);
    if (s.depois) s.depois(W.d, W);
    var f = $app.querySelector("input:not([type=hidden]),select"); if (f && !f.value && s.foco !== false) setTimeout(function () { try { f.focus({ preventScroll: true }); } catch (e) { } }, 60);
  }
  function wnext() {
    var st = stepsAtivos(), s = st[W.i];
    var m = s.valida ? s.valida(W.d) : null;
    if (m) { W.msg = m; document.getElementById("werr").textContent = m; return; }
    W.msg = "";
    if (W.i >= st.length - 1) { W.cfg.fim(W.d); return; }
    W.i++; drawW();
  }
  function wback() { if (W && W.i > 0) { W.i--; W.msg = ""; drawW(); return true; } return false; }
  function opts(campo, lista, atual) {
    return '<div class="gap">' + lista.map(function (o) { return '<button class="opt ' + (String(atual) === String(o[0]) ? "sel" : "") + '" data-set="' + campo + "=" + esc(o[0]) + '"><span class="e">' + (o[3] || "") + "</span><div><b>" + esc(o[1]) + "</b>" + (o[2] ? '<span class="d">' + esc(o[2]) + "</span>" : "") + "</div></button>"; }).join("") + "</div>";
  }
  function campo(nome, d, rot, o) {
    o = o || {};
    return (rot ? '<label class="l" for="f_' + nome + '">' + rot + "</label>" : "") + (o.dica ? '<div class="hint">' + o.dica + "</div>" : "") + '<input id="f_' + nome + '" data-f="' + nome + '" ' + (o.mask ? 'data-mask="' + o.mask + '" ' : "") + 'type="' + (o.type || "text") + '" inputmode="' + (o.im || "text") + '" placeholder="' + esc(o.ph || "") + '" autocomplete="' + (o.ac || "off") + '" value="' + esc(d[nome] || "") + '">';
  }
  var MASKS = { cnpj: F.maskCnpj, doc: F.maskDoc, fone: F.maskFone, cep: F.maskCep, valor: F.maskValor };

  /* ---------- eventos globais ---------- */
  document.addEventListener("input", function (e) {
    var t = e.target; if (!t.dataset || !t.dataset.f) return;
    if (t.dataset.mask) { var v = MASKS[t.dataset.mask](t.value); if (v !== t.value) t.value = v; }
    if (W) W.d[t.dataset.f] = t.value;
    if (t.dataset.live && LIVE[t.dataset.live]) LIVE[t.dataset.live](t);
  });
  var LIVE = {};
  document.addEventListener("keydown", function (e) { if (e.key === "Enter" && e.target.matches && e.target.matches("input") && W && document.getElementById("wb")) { e.preventDefault(); wnext(); } });
  document.addEventListener("click", function (e) {
    var el = e.target.closest("[data-set],[data-act]"); if (!el) return;
    if (el.dataset.set) { var kv = el.dataset.set.split("="); W.d[kv[0]] = kv.slice(1).join("="); var sc = window.scrollY; drawW(); window.scrollTo(0, sc); return; }
    var a = el.dataset.act, arg = el.dataset.arg;
    if (ACT[a]) ACT[a](arg, el, e);
  });
  var ACT = {
    voltar: function () { if (wback()) return; if (history.length > 1) history.back(); else ir("#/"); },
    wnext: wnext, wpular: function () { var st = stepsAtivos(), s = st[W.i]; if (s.aoPular) s.aoPular(W.d); if (W.i >= st.length - 1) W.cfg.fim(W.d); else { W.i++; drawW(); } },
    copiar: function (a, el) { copiar(el.dataset.txt, el.dataset.msg); },
    ir: function (a) { ir(a); },
    instalar: function () { if (instalar) { instalar.prompt(); } else toast("No iPhone: toque em Compartilhar e depois em Adicionar à Tela de Início"); }
  };

  /* ---------- rotas ---------- */
  var ROTAS = {};
  function rota() {
    var h = location.hash.replace(/^#\/?/, ""), p = h.split("?")[0].split("/"), nome = p[0] || "inicio";
    W = nome === "comecar" || nome === "imposto" || nome === "nota" || nome === "pix" ? W : null;
    var livres = ["comecar", "bemvindo", "entrar", "nova-senha", "mais", "integracoes", "termos", "privacidade", "conta", "cobranca", "confirmar", "pago"];
    if (!emp() && livres.indexOf(nome) < 0) { ir(Nuvem.logado() || localStorage.getItem("fia.semconta") ? "#/comecar" : "#/bemvindo"); return; }
    (ROTAS[nome] || ROTAS.inicio)(p.slice(1), new URLSearchParams(h.split("?")[1] || ""));
  }
  window.addEventListener("hashchange", rota);
  window.addEventListener("fia-sessao-expirou", function () { toast("Sua sessão acabou. Entre de novo."); ir("#/entrar"); });

  /* ============ COMEÇAR (onboarding) ============ */
  ROTAS.comecar = function () {
    wiz({
      titulo: "Vamos começar", nav: "#/", init: emp() ? Object.assign({}, emp(), { cnpj: F.maskCnpj(emp().cnpj), regime: emp().hibrido ? "hibrido" : emp().regime, func: emp().temFunc ? "1" : "0", fat12: F.fmtValor(emp().fat12), achou: false, tipoServ: emp().anexo === "IV" ? "constr" : "geral" }) : {},
      final: "Entrar no meu painel",
      steps: [
        { titulo: "Oi! Como posso te chamar?", dica: "Eu vou te guiar em cada passo. Sem pressa e sem palavra difícil.", render: function (d) { return campo("nome", d, "", { ph: "Seu nome", ac: "given-name" }); }, valida: function (d) { return (d.nome || "").trim().length < 2 ? "Escreva seu nome para continuar." : null; } },
        {
          titulo: "Qual é o CNPJ da sua empresa?", dica: "Eu busco os dados na Receita Federal. Você não precisa digitar o resto.",
          render: function (d) {
            var r = d.achou ? '<div class="card lav"><b>' + esc(d.razao) + "</b><br><span class=\"mut\">" + esc(d.municipio) + " / " + esc(d.uf) + " · " + esc(d.situacao) + "</span><br><span class=\"chip " + (d.mei ? "g" : d.simples ? "" : "y") + '" style="margin-top:8px">' + (d.mei ? "É MEI" : d.simples ? "Optante pelo Simples" : "Fora do Simples") + "</span></div>" : "";
            return campo("cnpj", d, "", { mask: "cnpj", im: "numeric", ph: "00.000.000/0000-00" }) + '<div style="margin-top:12px"><button class="btn lavb" data-act="buscarCnpj" id="bb">Buscar minha empresa</button></div>' + r;
          },
          valida: function (d) { return !F.cnpjValido(d.cnpj) ? "Esse CNPJ parece incompleto. Confira os 14 números." : null; },
          pular: "Digitar os dados na mão", aoPular: function (d) { d.manual = true; }
        },
        { se: function (d) { return d.manual && !d.achou; }, titulo: "Qual é o nome da empresa?", render: function (d) { return campo("razao", d, "", { ph: "Nome da empresa" }); }, valida: function (d) { return (d.razao || "").trim().length < 2 ? "Escreva o nome da empresa." : null; } },
        {
          titulo: "Sua empresa é de qual tipo?", dica: "Se não souber, toque na que a gente achou. Dá para mudar depois.",
          render: function (d) { return opts("regime", [["mei", "MEI", "Microempreendedor individual", "🙋"], ["simples", "Simples Nacional", "Empresa com CNPJ no Simples", "🏢"], ["hibrido", "Simples híbrido", "Simples Nacional com IBS e CBS por fora do DAS", "🧩"]], d.regime); },
          valida: function (d) { return d.regime ? null : "Escolha uma opção."; }
        },
        {
          titulo: "O que a sua empresa faz?", dica: "Isso muda a conta do imposto.",
          render: function (d) { return opts("atividade", [["comercio", "Vende produtos", "Loja, revenda, comércio", "🛍️"], ["industria", "Fabrica produtos", d.regime === "mei" ? "Produção própria" : "Indústria", "🏭"], ["servico", "Presta serviços", "Consultoria, beleza, reparos, aulas", "🛠️"], ["ambos", "Vende e presta serviço", "Os dois juntos", "🔁"]].filter(function (o) { return d.regime !== "mei" || o[0] !== "industria" ? true : true; }), d.atividade); },
          valida: function (d) { return d.atividade ? null : "Escolha uma opção."; },
          depois: function (d) { if (!d.atividade && d.sugestao) { /* pré-seleção só visual */ } }
        },
        {
          se: function (d) { return d.regime !== "mei" && (d.atividade === "servico" || d.atividade === "ambos"); }, titulo: "Que tipo de serviço?", dica: "Cada tipo tem uma tabela de imposto.",
          render: function (d) { return opts("tipoServ", [["geral", "Serviço em geral", "Consultoria, tecnologia, beleza, saúde, escritório", "💼"], ["constr", "Construção, limpeza ou vigilância", "Obras, reformas, segurança, limpeza", "🧱"]], d.tipoServ); },
          valida: function (d) { return d.tipoServ ? null : "Escolha uma opção."; }
        },
        {
          titulo: "Quanto a empresa faturou nos últimos 12 meses?", dica: d0("Pode ser aproximado. Soma de tudo que entrou de vendas."),
          render: function (d) { return campo("fat12", d, "", { mask: "valor", im: "decimal", ph: "Ex: 120000" }) + '<div class="hint" style="margin-top:8px">Se a empresa é nova, coloque 0.</div>'; },
          valida: function (d) { var v = F.parseValor(d.fat12); if (d.fat12 === undefined || d.fat12 === "") return "Digite um valor. Se não faturou nada, coloque 0."; if (d.regime === "mei" && v > 81000 * 1.2) return "Esse valor passa do limite do MEI (R$ 81 mil por ano, com 20% de tolerância). Escolha Simples Nacional na tela anterior."; if (v > 4800000) return "O Simples Nacional vai até R$ 4,8 milhões por ano. Acima disso a empresa sai do Simples."; return null; }
        },
        {
          titulo: "Você tem funcionários?", dica: "Isso muda o FGTS e a folha.",
          render: function (d) { return opts("func", [["0", "Só eu", "Sem funcionários", "🙂"], ["1", "Tenho funcionários", "Cadastro eles depois", "👥"]], d.func); },
          valida: function (d) { return d.func === undefined ? "Escolha uma opção." : null; }
        }
      ],
      fim: function (d) {
        var anexo = d.regime === "mei" ? null : d.atividade === "comercio" ? "I" : d.atividade === "industria" ? "II" : d.tipoServ === "constr" ? "IV" : "III_V";
        var prev = emp() || {};
        S.empresa = Object.assign({}, prev, { nome: (d.nome || "").trim(), cnpj: F.soNum(d.cnpj), razao: d.razao || prev.razao || "", fantasia: d.fantasia || "", uf: d.uf || "", municipio: d.municipio || "", cnae: d.cnae || "", cnaeDesc: d.cnaeDesc || "", cep: d.cep || "", regime: d.regime === "hibrido" ? "simples" : d.regime, hibrido: d.regime === "hibrido", atividade: d.atividade, anexo: anexo, fat12: F.parseValor(d.fat12), temFunc: d.func === "1", criado: prev.criado || Date.now() });
        save(); toast("Tudo pronto, " + S.empresa.nome + "!"); ir("#/");
        F.buscarFeriados(new Date().getFullYear()).then(function (f) { feriados = f; });
      }
    });
    function d0(s) { return s; }
  };
  ACT.buscarCnpj = function () {
    var d = W.d; if (!F.cnpjValido(d.cnpj)) { W.msg = "Confira os 14 números do CNPJ."; document.getElementById("werr").textContent = W.msg; return; }
    var b = document.getElementById("bb"); b.textContent = "Buscando..."; b.disabled = true;
    F.buscarCnpj(d.cnpj).then(function (r) {
      Object.assign(W.d, r, { achou: true, nome: W.d.nome, cnpj: F.maskCnpj(r.cnpj) });
      if (!W.d.regime) W.d.regime = r.mei ? "mei" : r.simples ? "simples" : "";
      if (!W.d.atividade) W.d.atividade = r.sugestao;
      W.msg = ""; drawW();
    }).catch(function () { W.d.manual = true; W.msg = "Não consegui falar com a Receita agora. Toque em 'Digitar os dados na mão'."; drawW(); });
  };

  /* ============ INÍCIO ============ */
  ROTAS.inicio = function () {
    var e = emp(), h = new Date(), mes = F.MESES[h.getMonth()], obrig = F.obrigacoes(e, h, feriados);
    var comp = new Date(h.getFullYear(), h.getMonth() - 1, 1), dasId = "das-" + comp.getFullYear() + "-" + (comp.getMonth() + 1);
    var guia = S.guias[dasId], venc = F.vencimentoDas(comp.getFullYear(), comp.getMonth(), feriados), dias = F.diasAte(venc);
    var saud = h.getHours() < 12 ? "Bom dia" : h.getHours() < 18 ? "Boa tarde" : "Boa noite";
    var prox = guia && guia.pago ? null : { t: "Pagar o imposto de " + F.MESES[comp.getMonth()], d: "Vence " + F.fmtData(venc) + (dias < 0 ? " (atrasado)" : dias === 0 ? " (hoje)" : " (em " + dias + (dias === 1 ? " dia)" : " dias)")), h: "#/imposto", u: dias <= 5 };
    var hero = prox ? '<div class="card hero"><div class="sm mut">Seu próximo passo</div><div class="num" style="font-size:1.5rem;margin:6px 0 4px">' + esc(prox.t) + '</div><p class="mut" style="margin-bottom:14px">' + prox.d + '</p><a class="btn" href="' + prox.h + '">Vamos fazer agora</a></div>' :
      '<div class="card hero"><div class="sm mut">Tudo em dia</div><div class="num" style="font-size:1.5rem;margin:6px 0 4px">O imposto de ' + F.MESES[comp.getMonth()] + ' está pago ✅</div><p class="mut" style="margin:0">Próximo passo: emitir suas notas e guardar o extrato.</p></div>';
    var ult = h.toISOString().slice(0, 7), rec = F.receitasPorMes();
    var lim = "";
    if (e.regime === "mei") {
      var usado = F.limiteMei(h.getFullYear()), pct = Math.min(usado / 81000 * 100, 100);
      var alerta = usado > 97200 ? '<p class="sm" style="color:var(--bad)"><b>Passou de mais de 20% do limite.</b> Isso pode tirar você do MEI desde janeiro. Fale com um contador agora.</p>' : usado > 81000 ? '<p class="sm" style="color:var(--warn)"><b>Passou do limite de R$ 81 mil.</b> Até 20% a mais dá para pagar a diferença e continuar, mas planeje a mudança para Simples Nacional.</p>' : "";
      if (S.funcionarios.length > 1) alerta += '<p class="sm" style="color:var(--warn)"><b>O MEI só pode ter 1 funcionário.</b> Com mais de um, a empresa precisa sair do MEI.</p>';
      lim = '<div class="card"><b>Limite do MEI em ' + h.getFullYear() + '</b><div class="bar"><i class="' + (pct > 90 ? "b" : pct > 70 ? "w" : "") + '" style="width:' + pct + '%"></i></div><div class="sm mut">' + F.brl(usado) + " de R$ 81.000" + (pct > 90 && usado <= 81000 ? " · Cuidado: perto do limite" : "") + "</div>" + alerta + "</div>";
    } else {
      var rb = F.rbt12(h) || e.fat12, p2 = Math.min(rb / 4800000 * 100, 100);
      lim = '<div class="card"><b>Limite do Simples Nacional</b><div class="bar"><i class="' + (p2 > 90 ? "b" : p2 > 75 ? "w" : "") + '" style="width:' + p2 + '%"></i></div><div class="sm mut">' + F.brl(rb) + " dos últimos 12 meses, de R$ 4.800.000" + (rb > 3600000 ? " · Acima de R$ 3,6 mi o ICMS e o ISS saem do DAS" : "") + "</div></div>";
    }
    var tem = function (id) { return !!S.feitos[id]; };
    var tarefas = [
      ["🧾", "Emitir uma nota", "Em 4 passos simples", "#/nota", false],
      ["💰", "Guardar o extrato do banco", "PDF, OFX ou CSV", "#/dinheiro", false],
      ["📲", "Cobrar um cliente com Pix", "Gera o QR Code na hora", "#/pix", false],
      ["👥", "Cadastrar cliente ou fornecedor", "Busca pelo CNPJ", "#/cadastros", false]
    ];
    page(topo(e.regime === "mei" ? "MEI" : e.hibrido ? "Simples híbrido" : "Simples") + "<h1>" + saud + ", " + esc(e.nome) + "!</h1><p class=\"mut\">" + esc(e.razao || "Sua empresa") + " · " + mes + "</p>" + hero + lim +
      homeExtra() + "<h2>O que você quer fazer?</h2>" + tarefas.map(function (t) { return '<a class="tarefa" href="' + t[3] + '"><span class="e">' + t[0] + '</span><span class="t"><b>' + t[1] + "</b><span>" + t[2] + "</span></span>›</a>"; }).join("") +
      (e.hibrido ? '<div class="card lav"><b>Simples híbrido</b><p class="sm mut" style="margin:6px 0 0">A partir de 2027 o IBS e a CBS passam a ser pagos por fora do DAS, por semestre. Quando as regras forem finais, o app calcula e avisa você.</p></div>' : "") +
      '<div class="card lav"><b>Ficou com dúvida?</b><p class="sm mut" style="margin:6px 0 12px">Pergunte em português normal.</p><a class="btn out" href="#/ajuda">Falar com a ajuda</a></div>', "#/");
    F.buscarFeriados(h.getFullYear()).then(function (f) { if (f.length && !feriados.length) { feriados = f; if (location.hash === "" || location.hash === "#/") rota(); } });
    lembretes(obrig);
  };
  function homeExtra() {
    if (F.conferirCaixa) F.conferirCaixa();
    var p = F.listaPendencias(), alta = p.filter(function (x) { return x.g === "alta"; }).length, m = Calc.missao(S, new Date()), pct = Math.round(m.feitos / m.total * 100), nr = F.novasDaReceita ? F.novasDaReceita() : 0;
    return (nr ? '<a class="tarefa" href="#/receita-caixa"><span class="e">📨</span><span class="t"><b>Mensagem nova da Receita</b><span>Toque para ler</span></span>›</a>' : "") + '<a class="tarefa" href="#/pendencias"><span class="e">📌</span><span class="t"><b>' + (p.length ? p.length + " pendência(s)" : "Nenhuma pendência") + "</b><span>" + (alta ? alta + " urgente(s). Toque para resolver" : p.length ? "Toque para ver" : "Tudo em dia") + '</span></span>›</a><a class="tarefa" href="#/missao"><span class="e">🎯</span><span class="t"><b>Missão de ' + m.mes + ": " + m.feitos + " de " + m.total + '</b><div class="bar" style="margin:6px 0 0"><i style="width:' + pct + '%"></i></div></span>›</a>';
  }
  function lembretes(obrig) {
    if (!S.integ.lembretes || !("Notification" in window) || Notification.permission !== "granted") return;
    var hoje = hojeISO();
    obrig.forEach(function (o) { var d = F.diasAte(o.data); if (d >= 0 && d <= 3 && !S.feitos[o.id] && S.feitos["avisou-" + o.id] !== hoje) { S.feitos["avisou-" + o.id] = hoje; save(); try { navigator.serviceWorker.ready.then(function (r) { r.showNotification("FiscalizaIA", { body: o.titulo + " vence " + (d === 0 ? "hoje" : "em " + d + " dia(s)"), icon: "icons/icon-192.png" }); }); } catch (e) { } } });
  }

  /* ============ IMPOSTO (DAS) ============ */
  ROTAS.imposto = function () {
    var e = emp(), h = new Date();
    var meses = [1, 2, 3].map(function (k) { var c = new Date(h.getFullYear(), h.getMonth() - k, 1); return [c.getFullYear() + "-" + c.getMonth(), F.MESES[c.getMonth()] + " de " + c.getFullYear(), "Vence em " + F.fmtData(F.vencimentoDas(c.getFullYear(), c.getMonth(), feriados)), "📅"]; });
    wiz({
      titulo: "Imposto do mês", nav: "#/", init: { comp: meses[0][0] }, final: "Ver quanto pagar",
      steps: [
        { titulo: "De qual mês é o imposto?", dica: "Em geral é o mês passado.", render: function (d) { return opts("comp", meses, d.comp); }, valida: function (d) { return d.comp ? null : "Escolha o mês."; } },
        {
          titulo: "Quanto a empresa vendeu nesse mês?", dica: "Some tudo que recebeu de vendas e serviços.",
          render: function (d) {
            var c = d.comp.split("-"), k = c[0] + "-" + String(+c[1] + 1).padStart(2, "0"), dasNotas = F.receitasPorMes()[k] || 0;
            if (d.fat === undefined && dasNotas > 0) d.fat = F.fmtValor(dasNotas);
            return campo("fat", d, "", { mask: "valor", im: "decimal", ph: "Ex: 350 ou 350,50" }) + (dasNotas > 0 ? '<div class="hint" style="margin-top:8px">Já somei as ' + "notas que você emitiu aqui: " + F.brl(dasNotas) + ". Confira se falta alguma venda.</div>" : '<div class="hint" style="margin-top:8px">Não vendeu nada? Coloque 0. O imposto do MEI é fixo.</div>');
          },
          valida: function (d) { return d.fat === undefined || d.fat === "" ? "Digite um valor. Se não vendeu, coloque 0." : null; }
        },
        {
          se: function (d) { return e.regime !== "mei" && e.anexo === "III_V"; }, titulo: "Quanto pagou de salários nos últimos 12 meses?", dica: "Some salários, pró-labore e encargos. Isso decide qual tabela vale (Fator R).",
          render: function (d) { return campo("folha", d, "", { mask: "valor", im: "decimal", ph: "Ex: 350 ou 350,50" }); },
          valida: function (d) { return d.folha === undefined || d.folha === "" ? "Digite um valor. Se não pagou, coloque 0." : null; }
        },
        {
          titulo: "Aqui está o seu imposto", sem_botao: false, botao: "Como eu pago?",
          render: function (d) {
            var c = d.comp.split("-").map(Number), fat = F.parseValor(d.fat), r, linhas = "";
            var venc = F.vencimentoDas(c[0], c[1], feriados);
            if (e.regime === "mei") {
              var m = F.dasMei(e.atividade === "servico" ? "servico" : e.atividade === "ambos" ? "ambos" : "comercio"); r = { valor: m.total };
              linhas = '<div class="kv"><span>Parte da aposentadoria (INSS)</span><b>' + F.brl(m.inss) + '</b></div><div class="kv"><span>' + m.rotulo + '</span><b>' + F.brl(m.imposto) + '</b></div><div class="kv"><span>Faturou no mês</span><b>' + F.brl(fat) + "</b></div>";
            } else {
              var rb = F.rbt12(new Date(c[0], c[1] + 1, 1)) || e.fat12, res = F.calcSimples(e, fat, rb, F.parseValor(d.folha)); r = res;
              linhas = '<div class="kv"><span>Faturou no mês</span><b>' + F.brl(fat) + '</b></div><div class="kv"><span>Faturamento de 12 meses</span><b>' + F.brl(res.rbt12) + '</b></div><div class="kv"><span>Tabela (anexo)</span><b>' + res.anexo + (res.fatorR != null ? " (Fator R " + (res.fatorR * 100).toFixed(1).replace(".", ",") + "%)" : "") + '</b></div><div class="kv"><span>Alíquota que vale para você</span><b>' + res.aliqEfetiva.toFixed(2).replace(".", ",") + "%</b></div>" + (res.acimaSublimite ? '<p class="sm" style="color:var(--warn)">Acima de R$ 3,6 milhões o ICMS e o ISS são pagos por fora do DAS.</p>' : "");
            }
            d.resultado = r.valor; d.venc = F.fmtData(venc);
            return '<div class="card hero c"><div class="sm mut">Valor do imposto (' + (e.regime === "mei" ? "DAS-MEI" : "DAS") + ')</div><div class="num" style="font-size:2.6rem;margin:6px 0">' + F.brl(r.valor) + '</div><div class="mut">Vence em ' + F.fmtData(venc) + '</div></div><div class="card">' + linhas + '</div><p class="sm mut">Esse é um cálculo de apoio. Na hora de pagar, o valor da guia oficial da Receita é o que vale.</p>';
          },
          valida: function () { return null; }
        },
        {
          titulo: "Como pagar, passo a passo", botao: "Já paguei",
          render: function (d) {
            var link = e.regime === "mei" ? "https://www8.receita.fazenda.gov.br/simplesnacional/aplicacoes/atspo/pgmei.app/identificacao" : "https://www8.receita.fazenda.gov.br/simplesnacional/aplicacoes/atspo/pgdasd2018.app/";
            var v = (d.resultado || 0).toFixed(2).replace(".", ",");
            return '<div class="card"><b>1. Copie o valor</b><p class="mut sm">Você vai conferir esse número na guia.</p><button class="btn out" data-act="copiar" data-txt="' + v + '" data-msg="Valor copiado">Copiar ' + F.brl(d.resultado) + '</button></div>' +
              '<div class="card"><b>2. Abra o site da Receita</b><p class="mut sm">' + (e.regime === "mei" ? "Digite seu CNPJ e escolha o mês. A guia sai pronta." : "Entre com o código de acesso ou gov.br, escolha o mês e gere a guia.") + '</p><a class="btn out" target="_blank" rel="noopener" href="' + link + '">Abrir o site oficial</a></div>' +
              '<div class="card"><b>3. Pague com Pix ou no app do banco</b><p class="mut sm">A guia tem código de barras e QR Code.</p></div>' +
              '<div class="card lav"><b>Quer um lembrete?</b><p class="mut sm">Coloca no calendário do celular com aviso 2 dias antes.</p><button class="btn out" data-act="ics" data-arg="' + d.comp + '">Adicionar ao calendário</button></div>';
          },
          valida: function () { return null; }
        }
      ],
      fim: function (d) { var id = "das-" + d.comp.split("-")[0] + "-" + (+d.comp.split("-")[1] + 1); S.guias[id] = { pago: true, valor: d.resultado, quando: Date.now() }; S.feitos[id] = true; save(); sucesso("Imposto pago!", "Você está em dia com o " + (emp().regime === "mei" ? "DAS-MEI" : "DAS") + " de " + F.MESES[+d.comp.split("-")[1]] + ".", "#/", "Voltar ao início"); }
    });
  };
  ACT.ics = function (arg) { var c = arg.split("-").map(Number), v = F.vencimentoDas(c[0], c[1], feriados); baixar("imposto-" + F.MESES[c[1]] + ".ics", F.icsEvento("Pagar o imposto (DAS) de " + F.MESES[c[1]], v, "Gere a guia no site da Receita e pague."), "text/calendar"); toast("Arquivo do calendário baixado"); };
  function sucesso(t, sub, href, btn, extra) { page('<div class="parabens"><div class="e">🎉</div><h1>' + esc(t) + '</h1><p class="mut">' + esc(sub) + '</p></div>' + (extra || "") + '<div class="gap"><a class="btn" href="' + href + '">' + btn + "</a></div>", "#/", true); }

  /* ============ NOTAS ============ */
  ROTAS.notas = function () {
    var l = S.notas.slice().sort(function (a, b) { return b.data.localeCompare(a.data) || b.criado - a.criado; });
    var mes = hojeISO().slice(0, 7), totMes = l.filter(function (n) { return n.data.slice(0, 7) === mes && n.status !== "cancelada"; }).reduce(function (s, n) { return s + n.valor; }, 0);
    page(topo("Notas") + "<h1>Suas notas</h1>" + '<div class="card"><div class="sm mut">Vendido neste mês</div><div class="num">' + F.brl(totMes) + "</div></div>" + '<a class="btn" href="#/nota">Emitir uma nota nova</a>' + '<a class="btn out" style="margin-top:10px" href="#/clientes-notas">Meus clientes (nova nota e duplicar)</a>' + '<a class="card lav" style="display:block;margin-top:12px;text-decoration:none;color:inherit" href="#/nfe"><b>Vende produto? NF-e e NFC-e</b><span class="sm mut" style="display:block;margin-top:4px">Veja o que falta para emitir nota de mercadoria pelo app. Em teste.</span></a>' +
      (l.length ? '<div class="card lista" style="margin-top:16px">' + l.map(function (n) { return '<a class="it" style="text-decoration:none;color:inherit" href="#/nota-ver/' + n.id + '"><div><b>' + esc(n.clienteNome || "Consumidor") + "</b><small>" + fmtISO(n.data) + " · " + esc(n.descricao) + " · nº " + n.numero + '</small></div><div style="text-align:right"><b>' + F.brl(n.valor) + '</b><br><span class="chip ' + (n.status === "emitida" ? "g" : n.status === "cancelada" ? "r" : "y") + '">' + (n.status === "emitida" ? "Emitida" : n.status === "cancelada" ? "Cancelada" : "Rascunho") + "</span></div></a>"; }).join("") + "</div>" : '<div class="vazio"><div class="e">🧾</div><p>Você ainda não emitiu nenhuma nota.</p></div>'), "#/notas");
  };

  ROTAS["nota-ver"] = function (p) {
    var n = S.notas.filter(function (x) { return x.id === p[0]; })[0]; if (!n) { ir("#/notas"); return; }
    var txt = "Olá! Segue o resumo da sua compra: " + n.descricao + ", " + F.brl(n.valor) + ". Obrigado!";
    page(topo("Nota " + n.numero, true) + "<h1>" + F.brl(n.valor) + '</h1><div class="card"><div class="kv"><span>Cliente</span><b>' + esc(n.clienteNome) + '</b></div><div class="kv"><span>O que foi</span><b>' + esc(n.descricao) + '</b></div><div class="kv"><span>Data</span><b>' + fmtISO(n.data) + '</b></div>' + (n.ncm ? '<div class="kv"><span>NCM</span><b>' + esc(n.ncm) + "</b></div>" : "") + (n.numOficial ? '<div class="kv"><span>Número oficial</span><b>' + esc(n.numOficial) + "</b></div>" : "") + '<div class="kv"><span>Situação</span><b>' + (n.status === "emitida" ? "Emitida" : n.status === "cancelada" ? "Cancelada" : "Rascunho") + "</b></div></div>" +
      '<div class="gap"><button class="btn out" data-act="duplicarNota" data-arg="' + n.id + '">Duplicar esta nota</button></div>' + '<div class="gap">' + (n.status === "rascunho" && n.tipo === "servico" ? portalCard(n) : "") + (n.status === "rascunho" ? '<div class="card lav"><b>' + "Já emitiu no portal do governo?" + '</b><p class="sm mut">Digite o número oficial para marcar como emitida.</p><input id="numof" placeholder="Número da nota" inputmode="numeric"><button class="btn" style="margin-top:10px" data-act="marcarEmitida" data-arg="' + n.id + '">Marcar como emitida</button></div>' : "") + (n.clienteFone ? '<a class="btn out" target="_blank" rel="noopener" href="' + F.waLink(n.clienteFone, txt) + '">Avisar no WhatsApp</a>' : "") + '<a class="btn out" href="#/pix">Cobrar com Pix</a>' + (n.chave && Nuvem.nfseAtiva() ? '<button class="btn" data-act="verNfse" data-arg="' + n.chave + '">Abrir a nota oficial (PDF)</button>' : "") + (n.chave && n.status !== "cancelada" && Nuvem.nfseAtiva() ? '<div class="card"><b>Cancelar na Receita</b><p class="sm mut">Só para erro na emissão ou serviço não prestado. Explique o motivo (mínimo 15 letras).</p><input id="motivoNfse" placeholder="Ex: valor digitado errado"><div class="err" id="e_motivo"></div><button class="btn out" style="color:var(--bad);margin-top:10px" data-act="cancelarNfse" data-arg="' + n.id + '">Cancelar a nota</button></div>' : (n.status !== "cancelada" ? '<button class="btn out" style="color:var(--bad)" data-act="cancelarNota" data-arg="' + n.id + '">Cancelar esta nota</button>' : "")) + "</div>", "#/notas", true);
  };
  /* MEI: quando a nota é obrigatória (regra geral: venda ou serviço para empresa; para pessoa física só se o cliente pedir) */
  function avisoMei(d, cli) {
    if (!emp() || emp().regime !== "mei") return "";
    var c = d.clienteId === "consumidor" ? null : S.clientes.filter(function (x) { return x.id === d.clienteId; })[0];
    var pj = c && F.soNum(c.doc || "").length === 14;
    if (pj) return '<div class="card lav sm"><b>Nota obrigatória</b><p class="mut" style="margin:4px 0 0">Você está vendendo para uma empresa (CNPJ). O MEI precisa emitir a nota fiscal nesse caso.</p></div>';
    return '<div class="card sm"><b>Para pessoa física, a nota é opcional</b><p class="mut" style="margin:4px 0 0">O MEI só precisa emitir se o cliente pedir. Se pedir, emita. Confira se o seu município ou estado tem regra própria.</p></div>';
  }
  /* Emissão pelo portal do governo (NFS-e Nacional): o MEI entra com gov.br, sem certificado. O app deixa os dados prontos para copiar. */
  function portalCard(n) {
    var cli = S.clientes.filter(function (c) { return c.id === n.clienteId; })[0];
    var linha = function (rot, id) { return '<div class="kv"><span>' + rot + '</span><button class="btn out" style="padding:4px 10px" data-act="copiarNota" data-arg="' + n.id + ':' + id + '">Copiar</button></div>'; };
    return '<div class="card lav" id="portalNota"><b>Emitir no portal do governo' + (emp().regime === "mei" ? " (sem certificado)" : "") + '</b><p class="sm mut" style="margin:6px 0 10px">' + (emp().regime === "mei" ? 'Entre com a sua conta gov.br, escolha "Nova NFS-e" e cole os dados abaixo.' : 'Entre com a conta gov.br da empresa ou com o certificado digital, escolha "Nova NFS-e" e cole os dados abaixo.') + '</p>' + (cli && cli.doc ? linha("CPF/CNPJ do cliente", "doc") : "") + linha("Descrição do serviço", "desc") + linha("Valor", "valor") + '<a class="btn" style="margin-top:10px" target="_blank" rel="noopener" href="https://www.nfse.gov.br/EmissorNacional/Login">Abrir o Emissor Nacional</a></div>';
  }
  ACT.copiarNota = function (arg) {
    var p = String(arg).split(":"), n = S.notas.filter(function (x) { return x.id === p[0]; })[0]; if (!n) return;
    var cli = S.clientes.filter(function (c) { return c.id === n.clienteId; })[0] || {};
    var v = p[1] === "doc" ? F.soNum(cli.doc || "") : p[1] === "valor" ? String(n.valor.toFixed(2)).replace(".", ",") : n.descricao;
    var ok = function () { toast("Copiado"); };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(v).then(ok, ok); else ok();
  };
  ACT.verNfse = function (chave) { Nuvem.receita("/v1/nfse/arquivos", { chave: chave }).then(function (r) { if (r.pdf && F.abrirPdfB64) F.abrirPdfB64(r.pdf, "nfse.pdf"); else toast("PDF indisponível. O XML oficial está guardado."); }).catch(function (e) { toast(e.message); }); };
  ACT.duplicarNota = function (id) { var n = S.notas.filter(function (x) { return x.id === id; })[0]; if (!n) return; window.__notaDup = { tipo: n.tipo, descricao: n.descricao, valor: F.fmtValor(n.valor), ncm: n.ncm || "", clienteId: n.clienteId, cTribNac: n.cTribNac || "", data: hojeISO() }; toast("Nota copiada. Confira e salve."); ir("#/nota"); };
  ACT.cancelarNfse = function (id) {
    var n = S.notas.filter(function (x) { return x.id === id; })[0], m = (document.getElementById("motivoNfse").value || "").trim(), er = document.getElementById("e_motivo");
    if (m.length < 15) { er.textContent = "Explique com pelo menos 15 letras."; return; }
    if (!confirm("Cancelar a nota na Receita? Isso não pode ser desfeito.")) return;
    Nuvem.receita("/v1/nfse/cancelar", { chave: n.chave, motivo: m }).then(function (r) { if (r.status === "ok") { n.status = "cancelada"; save(); toast("Nota cancelada na Receita"); rota(); } else toast(r.mensagem || "Cancelamento na fila"); }).catch(function (e) { er.textContent = e.message; });
  };
  ACT.marcarEmitida = function (id) { var v = document.getElementById("numof").value.trim(); if (!v) { toast("Digite o número da nota"); return; } var n = S.notas.filter(function (x) { return x.id === id; })[0]; n.numOficial = v; n.status = "emitida"; save(); toast("Nota marcada como emitida"); rota(); };
  ACT.cancelarNota = function (id) { if (!confirm("Cancelar essa nota? Ela deixa de contar no seu faturamento.")) return; var n = S.notas.filter(function (x) { return x.id === id; })[0]; n.status = "cancelada"; save(); toast("Nota cancelada"); rota(); };
  ROTAS.nota = function () {
    var e = emp();
    wiz({
      titulo: "Emitir nota", nav: "#/notas", init: Object.assign({ tipo: e.atividade === "comercio" || e.atividade === "industria" ? "produto" : "servico", data: hojeISO() }, (function () { var x = window.__notaDup || {}; window.__notaDup = null; return x; })()), final: "Salvar a nota",
      steps: [
        {
          titulo: "Para quem é a nota?", dica: "Escolha um cliente que você já cadastrou ou cadastre agora.", sem_botao: !0,
          render: function (d) {
            var l = S.clientes.map(function (c) { return '<button data-set="clienteId=' + c.id + '" class="opt ' + (d.clienteId === c.id ? "sel" : "") + '"><span class="e">👤</span><div><b>' + esc(c.nome) + '</b><span class="d">' + esc(F.maskDoc(c.doc)) + "</span></div></button>"; }).join("");
            return '<div class="gap">' + l + '<button class="opt" data-act="novoClienteNota"><span class="e">➕</span><div><b>Cadastrar cliente novo</b><span class="d">Busca pelo CNPJ</span></div></button><button class="opt ' + (d.clienteId === "consumidor" ? "sel" : "") + '" data-set="clienteId=consumidor"><span class="e">🙂</span><div><b>Consumidor sem identificação</b><span class="d">Venda de balcão</span></div></button></div>' + (d.clienteId ? '<div style="margin-top:16px"><button class="btn" data-act="wnext">Continuar</button></div><div class="err" id="werr"></div>' : '<div class="err" id="werr"></div>');
          }
        },
        {
          titulo: "O que você vendeu?", dica: "Descreva em poucas palavras, como o cliente entenderia.",
          render: function (d) { return opts("tipo", [["servico", "Um serviço", "", "🛠️"], ["produto", "Um produto", "", "📦"]], d.tipo) + campo("descricao", d, "Descrição", { ph: d.tipo === "produto" ? "Ex: Camiseta algodão" : "Ex: Conserto de ar-condicionado" }) + (d.tipo === "produto" ? campo("ncm", d, "NCM (opcional)", { im: "numeric", ph: "8 números", dica: "É o código do produto. Se não souber, deixe em branco." }) : ""); },
          valida: function (d) { return (d.descricao || "").trim().length < 3 ? "Escreva o que foi vendido." : null; }
        },
        { se: function (d) { return d.tipo === "servico" && Nuvem.logado() && Nuvem.nfseAtiva(); }, titulo: "Qual é o código do serviço?", dica: "É o número de 6 dígitos que identifica o serviço na nota (tabela nacional). Se não souber, pergunte ao seu contador ou veja a lista oficial.",
          render: function (d) { return campo("cTribNac", d, "", { im: "numeric", ph: "Ex: 010101" }) + '<div class="gap" style="margin-top:12px">' + [["010101", "Análise e desenvolvimento de sistemas"], ["170101", "Assessoria ou consultoria"]].map(function (x) { return '<button class="opt" data-set="cTribNac=' + x[0] + '"><span class="e">🧾</span><div><b>' + x[0] + '</b><span class="d">' + x[1] + '</span></div></button>'; }).join("") + '</div><a class="btn sm out" style="margin-top:12px" target="_blank" rel="noopener" href="https://www.gov.br/nfse/pt-br/biblioteca/documentacao-tecnica">Ver a lista oficial</a>'; },
          valida: function (d) { return F.soNum(d.cTribNac).length === 6 ? null : "O código tem 6 números, como 010101."; } },
        { titulo: "Qual é o valor?", render: function (d) { return campo("valor", d, "Valor total", { mask: "valor", im: "decimal", ph: "Ex: 350 ou 350,50" }) + campo("data", d, "Data", { type: "date" }); }, valida: function (d) { return F.parseValor(d.valor) <= 0 ? "Digite o valor da venda." : null; } },
        {
          titulo: "Confira tudo antes de salvar", botao: function (d) { return d.tipo === "servico" && Nuvem.logado() && Nuvem.nfseAtiva() ? "Emitir a nota na Receita" : "Está certo, salvar"; }, pular: function (d) { return d.tipo === "servico" && Nuvem.logado() && Nuvem.nfseAtiva() ? "Salvar só como rascunho" : ""; }, aoPular: function (d) { d.rascunho = true; },
          render: function (d) {
            var v = F.parseValor(d.valor), cli = d.clienteId === "consumidor" ? "Consumidor sem identificação" : (S.clientes.filter(function (c) { return c.id === d.clienteId; })[0] || {}).nome;
            var imp = e.regime === "mei" ? "Sem imposto extra: o MEI paga o valor fixo do DAS." : "Imposto estimado nessa venda: " + F.brl(F.calcSimples(e, v, F.rbt12(new Date()) || e.fat12, 0).valor);
            return '<div class="card"><div class="kv"><span>Cliente</span><b>' + esc(cli) + '</b></div><div class="kv"><span>' + (d.tipo === "produto" ? "Produto" : "Serviço") + "</span><b>" + esc(d.descricao) + '</b></div>' + (d.ncm ? '<div class="kv"><span>NCM</span><b>' + esc(d.ncm) + "</b></div>" : "") + '<div class="kv"><span>Data</span><b>' + fmtISO(d.data) + '</b></div><div class="kv"><span>Valor</span><b>' + F.brl(v) + '</b></div></div><p class="sm mut">' + imp + '</p>' + avisoMei(d, cli) + '<div class="card lav sm">' + (S.integ.nfse.provedor && S.integ.nfse.token ? "Emissão ligada: " + esc(S.integ.nfse.provedor) + "." : "A nota fica salva aqui e já conta no seu faturamento. Para serviço, no passo seguinte deixamos os dados prontos para emitir no portal do governo.") + "</div>";
          },
          valida: function () { return null; }
        }
      ],
      fim: function (d) {
        var cli = S.clientes.filter(function (c) { return c.id === d.clienteId; })[0];
        if (!d.rascunho && d.tipo === "servico" && Nuvem.logado() && Nuvem.nfseAtiva()) return emitirReal(d, cli);
        var n = { id: F.uid(), numero: S.notas.length + 1, data: d.data || hojeISO(), valor: F.parseValor(d.valor), descricao: d.descricao.trim(), tipo: d.tipo, ncm: d.ncm || "", clienteId: d.clienteId, clienteNome: cli ? cli.nome : "Consumidor", cTribNac: d.cTribNac || "", clienteFone: cli ? cli.fone : "", status: S.integ.nfse.provedor && S.integ.nfse.token ? "emitida" : "rascunho", criado: Date.now() };
        S.notas.push(n); save();
        var txt = "Olá! Segue o resumo da sua compra: " + n.descricao + ", " + F.brl(n.valor) + ". Obrigado!";
        sucesso("Nota salva!", F.brl(n.valor) + " para " + n.clienteNome + ".", n.tipo === "servico" && n.status === "rascunho" ? "#/nota-ver/" + n.id : "#/notas", n.tipo === "servico" && n.status === "rascunho" ? "Emitir no portal do governo" : "Ver minhas notas", '<div class="gap" style="margin-bottom:12px">' + (cli && cli.fone ? '<a class="btn out" target="_blank" rel="noopener" href="' + F.waLink(cli.fone, txt) + '">Avisar o cliente no WhatsApp</a>' : "") + '<a class="btn out" href="#/pix">Cobrar com Pix</a></div>');
      }
    });
  };
  function emitirReal(d, cli) {
    var v = F.parseValor(d.valor), e = emp(), teste = Nuvem.nfseTeste();
    page(topo("Emitir nota", true) + '<div class="parabens"><div class="e">📤</div><h1>Emitindo a nota...</h1><p class="mut">A Receita confere e autoriza. Pode levar até 30 segundos. Não feche o app.</p></div>', "#/notas", true);
    var corpo = { tomador: cli && cli.doc ? { doc: cli.doc, nome: cli.nome } : null, cTribNac: F.soNum(d.cTribNac), descricao: d.descricao.trim(), valor: v };
    if (e.regime !== "mei") corpo.pTotTribSN = Math.max(0.01, F.calcSimples(e, v, F.rbt12(new Date()) || e.fat12, 0).aliqEfetiva);
    /* quem tem certificado próprio emite com ele; quem não tem emite por procuração (a SYNTHOR assina em nome da empresa) */
    Nuvem.certificado().catch(function () { return null; }).then(function (c) {
      var proprio = !!c && new Date(c.valido_ate) > new Date() && F.soNum(c.cnpj) === F.soNum(e.cnpj);
      if (!proprio && !(S.nfseAuto && S.nfseAuto.autorizou)) { page(topo("Emitir nota", true) + "<h1>Falta ativar a emissão automática</h1>" + '<div class="card lav"><p class="sm" style="margin:0">Para o app emitir a nota por você, sem certificado, é preciso autorizar a SYNTHOR uma vez no Portal de Serviços da Receita. Leva uns 3 minutos.</p></div><a class="btn" href="#/receita-autorizar">Ativar agora</a><button class="btn out" data-act="salvarRascunhoErro">Salvar como rascunho</button>', "#/notas", true); window.__nfseErro = { d: d, cli: cli }; return null; }
      if (!proprio) corpo.via = "procuracao";
      return Nuvem.receita("/v1/nfse/emitir", corpo);
    }).then(function (r) {
      if (!r) return;
      if (teste) { window.__nfsePdf = r.pdf; sucesso("Nota de TESTE emitida", "Ambiente de teste da Receita: esta nota não tem valor fiscal e não foi guardada nas suas notas.", "#/notas", "Voltar", r.pdf ? '<div class="gap" style="margin-bottom:12px"><button class="btn" data-act="abrirNfse">Abrir a nota de teste (PDF)</button></div>' : ""); return; }
      var n = { id: F.uid(), numero: S.notas.length + 1, data: d.data || hojeISO(), valor: v, descricao: d.descricao.trim(), tipo: d.tipo, ncm: "", clienteId: d.clienteId, clienteNome: cli ? cli.nome : "Consumidor", clienteFone: cli ? cli.fone : "", status: r.status === "ok" ? "emitida" : "rascunho", chave: r.chave || "", numOficial: r.numero || "", criado: Date.now() };
      S.notas.push(n); save();
      if (r.status !== "ok") { sucesso("Nota na fila", r.mensagem || "A Receita não respondeu a tempo. Ela será reenviada sozinha.", "#/notas", "Ver minhas notas"); return; }
      window.__nfsePdf = r.pdf;
      var txt = "Olá! Segue a sua nota fiscal de " + F.brl(v) + " (" + n.descricao + "). Obrigado!";
      sucesso("Nota emitida!", "Nota nº " + n.numOficial + " autorizada pela Receita.", "#/notas", "Ver minhas notas", '<div class="gap" style="margin-bottom:12px">' + (r.pdf ? '<button class="btn" data-act="abrirNfse">Abrir a nota (PDF)</button>' : "") + (cli && cli.fone ? '<a class="btn out" target="_blank" rel="noopener" href="' + F.waLink(cli.fone, txt) + '">Avisar o cliente no WhatsApp</a>' : "") + '<a class="btn out" href="#/pix">Cobrar com Pix</a></div>');
    }).catch(function (er) {
      window.__nfseErro = { d: d, cli: cli };
      var semProc = er && er.codigo === "sem_procuracao_nfse";
      page(topo("Emitir nota", true) + "<h1>" + (semProc ? "Falta a autorização da NFS-e" : "A nota não foi emitida") + "</h1>" + '<div class="card" style="border-color:var(--bad)"><b>Veja o motivo</b><p class="sm" style="margin:8px 0 0">' + esc(er.message) + '</p></div><p class="sm mut">Nada foi enviado nem cobrado. Você pode corrigir e tentar de novo, ou salvar como rascunho.</p><div class="gap">' + (semProc ? '<a class="btn" href="#/receita-autorizar">Ver como autorizar</a>' : '<a class="btn" href="#/nota">Tentar de novo</a>') + '<button class="btn out" data-act="salvarRascunhoErro">Salvar como rascunho</button></div>', "#/notas", true);
    });
  }
  ACT.abrirNfse = function () { if (window.__nfsePdf && F.abrirPdfB64) F.abrirPdfB64(window.__nfsePdf, "nfse.pdf"); };
  ACT.salvarRascunhoErro = function () { var x = window.__nfseErro; if (!x) return; var d = x.d, cli = x.cli; S.notas.push({ id: F.uid(), numero: S.notas.length + 1, data: d.data || hojeISO(), valor: F.parseValor(d.valor), descricao: d.descricao.trim(), tipo: d.tipo, ncm: "", clienteId: d.clienteId, clienteNome: cli ? cli.nome : "Consumidor", clienteFone: cli ? cli.fone : "", status: "rascunho", criado: Date.now() }); save(); toast("Salvo como rascunho"); ir("#/notas"); };
  ACT.novoClienteNota = function () { S.__voltaNota = true; ir("#/cadastro/cliente"); };

  /* ============ CADASTROS (clientes e fornecedores) ============ */
  ROTAS.cadastros = function (p, q) {
    var tipo = q.get("t") === "f" ? "fornecedores" : "clientes", l = S[tipo];
    page(topo("Cadastros") + "<h1>Cadastros</h1>" + '<div class="tabs"><button class="' + (tipo === "clientes" ? "on" : "") + '" data-act="ir" data-arg="#/cadastros">Clientes</button><button class="' + (tipo === "fornecedores" ? "on" : "") + '" data-act="ir" data-arg="#/cadastros?t=f">Fornecedores</button></div>' +
      '<a class="btn" href="#/cadastro/' + (tipo === "clientes" ? "cliente" : "fornecedor") + '">Cadastrar ' + (tipo === "clientes" ? "cliente" : "fornecedor") + "</a>" +
      (l.length ? '<div class="card lista" style="margin-top:16px">' + l.map(function (c) { return '<div class="it"><div><b>' + esc(c.nome) + "</b><small>" + esc(F.maskDoc(c.doc)) + (c.cidade ? " · " + esc(c.cidade) : "") + "</small></div>" + (c.fone ? '<a class="btn sm out" target="_blank" rel="noopener" href="' + F.waLink(c.fone, "Olá, " + c.nome.split(" ")[0] + "!") + '">WhatsApp</a>' : "") + '<button class="back" style="width:38px;height:38px;font-size:.8rem;flex:none" data-act="apagarCad" data-arg="' + tipo + ":" + c.id + '" aria-label="Apagar">✕</button></div>'; }).join("") + "</div>" : '<div class="vazio"><div class="e">' + (tipo === "clientes" ? "👥" : "🚚") + "</div><p>Nada aqui ainda.</p></div>"), "#/mais");
  };
  ACT.apagarCad = function (a) { var k = a.split(":"); if (!confirm("Apagar esse cadastro?")) return; S[k[0]] = S[k[0]].filter(function (x) { return x.id !== k[1]; }); save(); rota(); };
  ROTAS.cadastro = function (p) {
    var tipo = p[0] === "fornecedor" ? "fornecedores" : "clientes", nome = p[0] === "fornecedor" ? "fornecedor" : "cliente";
    wiz({
      titulo: "Novo " + nome, nav: "#/mais", init: {}, final: "Salvar", steps: [
        {
          titulo: "CNPJ ou CPF do " + nome, dica: "Se for CNPJ, eu busco o nome e o endereço sozinho.",
          render: function (d) { return campo("doc", d, "", { mask: "doc", im: "numeric", ph: "CNPJ ou CPF" }) + (F.soNum(d.doc).length === 14 ? '<div style="margin-top:12px"><button class="btn lavb" data-act="buscarDoc" id="bb">Buscar na Receita</button></div>' : "") + (d.achou ? '<div class="card lav"><b>' + esc(d.nome) + '</b><br><span class="mut sm">' + esc(d.cidade || "") + "</span></div>" : ""); },
          valida: function (d) { var n = F.soNum(d.doc); return n.length === 14 ? (F.cnpjValido(n) ? null : "CNPJ inválido. Confira os números.") : n.length === 11 ? (F.cpfValido(n) ? null : "CPF inválido. Confira os números.") : "Digite um CNPJ (14 números) ou CPF (11 números)."; },
          depois: function (d) { LIVE.doc = function (t) { var btn = document.getElementById("bb"); if ((F.soNum(t.value).length === 14) !== !!btn) { var sc = window.scrollY; drawW(); window.scrollTo(0, sc); var i = document.getElementById("f_doc"); i.focus(); i.setSelectionRange(i.value.length, i.value.length); } }; var el = document.getElementById("f_doc"); if (el) el.dataset.live = "doc"; }
        },
        { titulo: "Nome e contato", render: function (d) { return campo("nome", d, "Nome", { ph: "Nome ou razão social" }) + campo("fone", d, "WhatsApp (opcional)", { mask: "fone", im: "tel", ph: "(00) 00000-0000" }) + campo("email", d, "E-mail (opcional)", { type: "email", im: "email" }); }, valida: function (d) { return (d.nome || "").trim().length < 2 ? "Escreva o nome." : null; } }
      ],
      fim: function (d) { S[tipo].push({ id: F.uid(), doc: F.soNum(d.doc), nome: d.nome.trim(), fone: F.soNum(d.fone), email: d.email || "", cidade: d.cidade || "" }); save(); toast("Salvo!"); if (S.__voltaNota && tipo === "clientes") { delete S.__voltaNota; ir("#/nota"); } else ir("#/cadastros" + (tipo === "fornecedores" ? "?t=f" : "")); }
    });
  };
  ACT.buscarDoc = function () {
    var b = document.getElementById("bb"); b.textContent = "Buscando..."; b.disabled = true;
    F.buscarCnpj(W.d.doc).then(function (r) { W.d.nome = r.fantasia || r.razao; W.d.cidade = r.municipio + "/" + r.uf; W.d.fone = W.d.fone || F.maskFone(r.fone); W.d.email = W.d.email || r.email; W.d.achou = true; drawW(); }).catch(function () { b.textContent = "Não achei. Digite o nome no próximo passo"; });
  };

  /* ============ DINHEIRO ============ */
  ROTAS.dinheiro = function () {
    var mes = hojeISO().slice(0, 7), l = S.lancamentos.slice().sort(function (a, b) { return b.data.localeCompare(a.data); });
    var ent = 0, sai = 0; l.filter(function (x) { return x.data.slice(0, 7) === mes; }).forEach(function (x) { if (x.valor >= 0) ent += x.valor; else sai += -x.valor; });
    page(topo("Dinheiro") + "<h1>Seu dinheiro</h1>" + '<div class="row"><div class="card"><div class="sm mut">Entrou no mês</div><div class="pos" style="font-size:1.3rem">' + F.brl(ent) + '</div></div><div class="card"><div class="sm mut">Saiu no mês</div><div class="neg" style="font-size:1.3rem">' + F.brl(sai) + '</div></div></div><div class="card"><div class="sm mut">Sobrou</div><div class="num">' + F.brl(ent - sai) + "</div></div>" +
      '<div class="gap"><label class="btn" style="cursor:pointer">Enviar o extrato do banco<input type="file" id="arq" accept=".ofx,.csv,.txt,.pdf,application/pdf" hidden></label><a class="btn out" href="#/lancar">Anotar uma entrada ou saída</a></div><p class="sm mut" style="margin-top:8px">Pode enviar o extrato em PDF, OFX ou CSV. Se o PDF for uma foto (escaneado), peça o OFX no app do banco, em "Exportar extrato".</p>' +
      (l.length ? '<div class="card lista">' + l.slice(0, 40).map(function (x) { return '<div class="it"><div><b>' + esc(x.desc) + "</b><small>" + fmtISO(x.data) + " · " + esc(x.categoria) + (x.anexo || x.anexoLocal ? ' · <a href="#" data-act="verAnexo" data-arg="' + x.id + '" style="color:var(--roxo)">📎 ver foto</a>' : "") + '</small></div><span><span class="' + (x.valor >= 0 ? "pos" : "neg") + '">' + F.brl(x.valor) + '</span> <button class="back" style="width:34px;height:34px;font-size:.9rem;margin-left:4px" data-act="apagarLanc" data-arg="' + x.id + '" aria-label="Apagar">✕</button></span></div>'; }).join("") + "</div>" : '<div class="vazio"><div class="e">💰</div><p>Nenhum lançamento ainda.</p></div>'), "#/dinheiro");
    var inp = document.getElementById("arq");
    if (inp) inp.addEventListener("change", function () {
      var f = inp.files[0]; if (!f) return;
      if (/\.pdf$/i.test(f.name) || f.type === "application/pdf") { toast("Lendo o PDF..."); lerPdf(f).then(function (itens) { if (!itens.length) { toast("Não achei lançamentos nesse PDF. Tente o OFX do banco."); return; } S.__previa = itens; ir("#/extrato"); }).catch(function () { toast("Não consegui abrir esse PDF. Tente o OFX do banco."); }); return; }
      var r = new FileReader(); r.onload = function () {
        var t = String(r.result), itens = /<STMTTRN>/i.test(t) ? F.lerOfx(t) : F.lerCsv(t);
        if (!itens.length) { toast("Não encontrei lançamentos nesse arquivo"); return; }
        var antes = S.lancamentos.length;
        itens.forEach(function (i) { if (S.lancamentos.some(function (x) { return x.data === i.data && x.valor === i.valor && x.desc === i.desc; })) return; S.lancamentos.push({ id: F.uid(), data: i.data, desc: i.desc, valor: i.valor, categoria: F.categoria(i.desc, i.valor), origem: "extrato" }); });
        save(); toast((S.lancamentos.length - antes) + " lançamentos adicionados"); rota();
      }; r.readAsText(f, "utf-8");
    });
  };

  /* ---------- extrato em PDF ---------- */
  function lerPdf(file) {
    return file.arrayBuffer().then(function (buf) {
      return import("./vendor/pdfjs/pdf.min.mjs").then(function (pdfjs) {
        pdfjs.GlobalWorkerOptions.workerSrc = "vendor/pdfjs/pdf.worker.min.mjs";
        return pdfjs.getDocument({ data: buf }).promise.then(function (doc) {
          var linhas = [], p = Promise.resolve();
          for (var n = 1; n <= doc.numPages; n++) (function (n) { p = p.then(function () { return doc.getPage(n).then(function (pg) { return pg.getTextContent(); }).then(function (tc) {
            var rows = {}; tc.items.forEach(function (it) { if (!it.str.trim()) return; var y = Math.round(it.transform[5] / 3); (rows[y] = rows[y] || []).push([it.transform[4], it.str]); });
            Object.keys(rows).sort(function (a, b) { return b - a; }).forEach(function (y) { linhas.push(rows[y].sort(function (a, b) { return a[0] - b[0]; }).map(function (x) { return x[1]; }).join(" ")); });
          }); }); })(n);
          return p.then(function () { var ano = new Date().getFullYear(), txt = linhas.join(" "), my = txt.match(/\b(20\d{2})\b/); return F.lerTextoExtrato(linhas, my ? my[1] : ano); });
        });
      });
    });
  }
  ROTAS.extrato = function () {
    var it = S.__previa; if (!it || !it.length) { ir("#/dinheiro"); return; }
    var ent = it.filter(function (x) { return x.valor > 0; }).reduce(function (s, x) { return s + x.valor; }, 0), sai = it.filter(function (x) { return x.valor < 0; }).reduce(function (s, x) { return s - x.valor; }, 0);
    page(topo("Extrato", true) + "<h1>Achei " + it.length + " lançamentos</h1><p class=\"mut\">Confira se está certo antes de guardar.</p>" + '<div class="row"><div class="card"><div class="sm mut">Entradas</div><div class="pos">' + F.brl(ent) + '</div></div><div class="card"><div class="sm mut">Saídas</div><div class="neg">' + F.brl(sai) + '</div></div></div><div class="card lista">' + it.slice(0, 30).map(function (x, i) { return '<div class="it"><div><b>' + esc(x.desc) + "</b><small>" + fmtISO(x.data) + '</small></div><span><span class="' + (x.valor >= 0 ? "pos" : "neg") + '">' + F.brl(x.valor) + '</span> <button class="back" style="width:38px;height:38px;font-size:.8rem;margin-left:4px" data-act="inverter" data-arg="' + i + '" aria-label="Trocar entrada por saída">⇅</button></span></div>'; }).join("") + (it.length > 30 ? '<p class="sm mut">E mais ' + (it.length - 30) + "...</p>" : "") + '</div><p class="sm mut">Se alguma linha ficou com o sinal trocado, toque em ⇅.</p><div class="gap"><button class="btn" data-act="guardarExtrato">Guardar os ' + it.length + " lançamentos</button>" + '<a class="btn out" href="#/dinheiro">Cancelar</a></div>', "#/dinheiro", true);
  };
  ACT.inverter = function (i) { var x = S.__previa[+i]; x.valor = -x.valor; rota(); };
  ACT.guardarExtrato = function () {
    var antes = S.lancamentos.length;
    S.__previa.forEach(function (i) { if (S.lancamentos.some(function (x) { return x.data === i.data && x.valor === i.valor && x.desc === i.desc; })) return; S.lancamentos.push({ id: F.uid(), data: i.data, desc: i.desc, valor: i.valor, categoria: F.categoria(i.desc, i.valor), origem: "extrato" }); });
    S.__previa = null; save(); toast((S.lancamentos.length - antes) + " lançamentos guardados"); ir("#/dinheiro");
  };
  ACT.apagarLanc = function (id) { if (!confirm("Apagar esse lançamento?")) return; S.lancamentos = S.lancamentos.filter(function (x) { return x.id !== id; }); save(); rota(); };
  ROTAS.lancar = function () {
    wiz({
      titulo: "Anotar", nav: "#/dinheiro", init: { sinal: "1", data: hojeISO() }, final: "Salvar", steps: [
        { titulo: "Entrou ou saiu dinheiro?", render: function (d) { return opts("sinal", [["1", "Entrou", "Recebi de um cliente", "⬇️"], ["-1", "Saiu", "Paguei uma conta", "⬆️"]], d.sinal); }, valida: function (d) { return d.sinal ? null : "Escolha uma opção."; } },
        { titulo: "Quanto e para quê?", render: function (d) { return campo("valor", d, "Valor", { mask: "valor", im: "decimal", ph: "Ex: 350 ou 350,50" }) + campo("desc", d, "Descrição", { ph: d.sinal === "1" ? "Ex: Venda para a Maria" : "Ex: Conta de luz" }) + campo("data", d, "Data", { type: "date" }); }, valida: function (d) { return F.parseValor(d.valor) <= 0 ? "Digite o valor." : (d.desc || "").trim().length < 2 ? "Escreva uma descrição." : null; } }
      ],
      fim: function (d) { var v = F.parseValor(d.valor) * (d.sinal === "1" ? 1 : -1); S.lancamentos.push({ id: F.uid(), data: d.data, desc: d.desc.trim(), valor: v, categoria: F.categoria(d.desc, v), origem: "manual", semNota: v > 0 }); save(); toast("Salvo!"); ir("#/dinheiro"); }
    });
  };

  /* ============ COBRAR COM PIX ============ */
  ROTAS.pix = function () {
    var e = emp(), px = S.integ.pix;
    var qs = new URLSearchParams((location.hash.split("?")[1] || ""));
    wiz({
      titulo: "Cobrar com Pix", nav: "#/", init: { chave: px.chave, nome: px.nome || e.fantasia || e.razao || "", cidade: px.cidade || e.municipio || "", valor: qs.get("v") ? F.fmtValor(Number(qs.get("v"))) : "", msg: qs.get("d") || "" }, final: "Gerar o Pix",
      steps: [
        { se: function () { return !px.chave; }, titulo: "Qual é a sua chave Pix?", dica: "É onde o dinheiro vai cair. Pode ser CNPJ, e-mail, celular ou chave aleatória.", render: function (d) { return campo("chave", d, "", { ph: "Sua chave Pix" }) + campo("nome", d, "Nome que aparece para quem paga", { ph: "Nome da empresa" }) + campo("cidade", d, "Cidade", { ph: "Sua cidade" }); }, valida: function (d) { return (d.chave || "").trim().length < 5 ? "Digite a chave Pix." : (d.nome || "").trim().length < 2 ? "Digite o nome." : (d.cidade || "").trim().length < 2 ? "Digite a cidade." : null; } },
        { titulo: "Quanto você quer cobrar?", render: function (d) { return campo("valor", d, "Valor", { mask: "valor", im: "decimal", ph: "Ex: 350 ou 350,50" }) + campo("msg", d, "Para quê? (opcional)", { ph: "Ex: Serviço de maio" }); }, valida: function (d) { return F.parseValor(d.valor) <= 0 ? "Digite o valor." : null; } },
        {
          titulo: "Pronto! Mande para o cliente", sem_botao: true,
          render: function (d) {
            var v = F.parseValor(d.valor), cod = F.brcode((d.chave || px.chave).trim(), d.nome || px.nome, d.cidade || px.cidade, v, "FIA" + Date.now().toString(36), d.msg);
            return '<div class="card c"><div class="num" style="font-size:1.8rem">' + F.brl(v) + '</div>' + '<div class="qr">' + F.qrSvg(cod) + '</div><p class="sm mut">O cliente aponta a câmera do banco para o QR Code.</p></div><div class="gap"><button class="btn" data-act="copiar" data-txt="' + esc(cod) + '" data-msg="Pix copia e cola copiado">Copiar o Pix copia e cola</button><button class="btn out" data-act="copiar" data-txt="' + esc(F.linkCobranca({ k: (d.chave || px.chave).trim(), n: d.nome || px.nome, c: d.cidade || px.cidade, v: v, d: d.msg || "", t: Date.now() })) + '" data-msg="Link de cobrança copiado">Copiar o link de cobrança</button><a class="btn out" target="_blank" rel="noopener" href="https://wa.me/?text=' + encodeURIComponent("Olá! Segue a cobrança de " + F.brl(v) + (d.msg ? " (" + d.msg + ")" : "") + ". Pague pelo link:\n" + F.linkCobranca({ k: (d.chave || px.chave).trim(), n: d.nome || px.nome, c: d.cidade || px.cidade, v: v, d: d.msg || "", t: Date.now() })) + '">Enviar o link pelo WhatsApp</a><a class="btn out" href="#/">Voltar ao início</a></div>';
          }
        }
      ],
      fim: function () { }
    });
    var _n = W.cfg.steps[0]; // salva a chave ao avançar do primeiro passo, se ela foi pedida
    var vOrig = W.cfg.steps[0].valida; if (!px.chave) { W.cfg.steps[0].valida = function (d) { var m = vOrig(d); if (!m) { S.integ.pix = { chave: d.chave.trim(), nome: d.nome.trim(), cidade: d.cidade.trim() }; save(); } return m; }; }
  };

  /* ============ AGENDA ============ */
  ROTAS.agenda = function () {
    var e = emp(), l = F.obrigacoes(e, new Date(), feriados);
    page(topo("Agenda") + "<h1>O que vence</h1><p class=\"mut\">Seus prazos em ordem. Toque para marcar como feito.</p>" +
      l.map(function (o) { var d = F.diasAte(o.data), feito = !!S.feitos[o.id] || (S.guias[o.id] && S.guias[o.id].pago); return '<div class="tarefa ' + (feito ? "feito" : "") + '"><span class="e">' + (feito ? "✅" : o.tipo === "das" ? "💸" : o.tipo === "anual" ? "📝" : "👥") + '</span><span class="t"><b>' + esc(o.titulo) + "</b><span>" + F.fmtData(o.data) + (feito ? " · feito" : d < 0 ? " · atrasado" : d === 0 ? " · hoje" : " · em " + d + " dia(s)") + (o.ajuda ? "<br>" + esc(o.ajuda) : "") + '</span></span><button class="btn sm ' + (feito ? "out" : "") + '" data-act="feito" data-arg="' + o.id + '">' + (feito ? "Desfazer" : "Feito") + "</button></div>"; }).join("") +
      '<div class="card lav"><b>Lembretes no celular</b><p class="sm mut">Ligue em Mais, Integrações, ou baixe os prazos para o seu calendário.</p><button class="btn out" data-act="icsTudo">Baixar todos para o calendário</button></div>', "#/agenda");
  };
  ACT.feito = function (id) { if (S.feitos[id]) delete S.feitos[id]; else S.feitos[id] = true; if (S.guias[id]) S.guias[id].pago = !!S.feitos[id]; save(); rota(); };
  ACT.icsTudo = function () { var l = F.obrigacoes(emp(), new Date(), feriados), ev = l.map(function (o) { return F.icsEvento(o.titulo, o.data, "FiscalizaIA").replace(/BEGIN:VCALENDAR[\s\S]*?(BEGIN:VEVENT[\s\S]*END:VEVENT)[\s\S]*/, "$1"); }); baixar("prazos-fiscalizaia.ics", "BEGIN:VCALENDAR\r\nVERSION:2.0\r\nPRODID:-//FiscalizaIA//PT\r\n" + ev.join("\r\n") + "\r\nEND:VCALENDAR", "text/calendar"); toast("Pronto, abra o arquivo para importar"); };

  /* ============ MAIS ============ */
  ROTAS.mais = function () {
    var e = emp();
    var item = function (ic, t, s, h) { return '<a class="tarefa" href="' + h + '"><span class="e">' + ic + '</span><span class="t"><b>' + t + "</b><span>" + s + "</span></span>›</a>"; };
    page(topo("Mais") + "<h1>Mais coisas</h1>" + (e ? item("👥", "Clientes e fornecedores", S.clientes.length + " clientes, " + S.fornecedores.length + " fornecedores", "#/cadastros") + (CTX.extraMenu ? CTX.extraMenu(item) : "") + item("🧑‍💼", "Funcionários", S.funcionarios.length ? S.funcionarios.length + " cadastrados" : "Cadastre quem trabalha com você", "#/funcionarios") + item("🔌", "Integrações", "Receita, Pix, calendário, WhatsApp e mais", "#/integracoes") + item("💬", "Ajuda", "Pergunte em português normal", "#/ajuda") + item("🏢", "Minha empresa", esc(e.razao || "Ver dados"), "#/perfil") : item("🚀", "Começar", "Cadastre sua empresa", "#/comecar") + item("🔌", "Integrações", "Veja o que está ligado", "#/integracoes")) + (Nuvem.logado() ? item("☁️", "Minha conta", esc(Nuvem.usuario().email), "#/conta") : item("☁️", "Criar conta grátis", "Guarde seus dados e use em qualquer aparelho", "#/entrar?m=novo")) + item("📄", "Termos e privacidade", "Como cuidamos dos seus dados", "#/privacidade") +
      '<div class="gap" style="margin-top:14px"><button class="btn out" data-act="instalar">Instalar no celular</button></div><p class="sm mut c" style="margin-top:18px">FiscalizaIA · seus dados ficam só neste aparelho</p>', "#/mais");
  };
  ROTAS.perfil = function () {
    var e = emp(); page(topo("Empresa", true) + "<h1>Minha empresa</h1>" + '<div class="card"><div class="kv"><span>Nome</span><b>' + esc(e.razao || "-") + '</b></div><div class="kv"><span>CNPJ</span><b>' + F.maskCnpj(e.cnpj) + '</b></div><div class="kv"><span>Tipo</span><b>' + (e.regime === "mei" ? "MEI" : e.hibrido ? "Simples híbrido" : "Simples Nacional") + '</b></div><div class="kv"><span>Atividade</span><b>' + ({ comercio: "Comércio", industria: "Indústria", servico: "Serviços", ambos: "Vende e presta serviço" }[e.atividade] || "-") + '</b></div><div class="kv"><span>Cidade</span><b>' + esc((e.municipio || "-") + "/" + (e.uf || "")) + "</b></div></div>" +
      '<div class="gap"><a class="btn out" href="#/comecar">Corrigir meus dados</a><button class="btn out" data-act="exportar">Baixar uma cópia dos meus dados</button><label class="btn out" style="cursor:pointer">Restaurar uma cópia<input type="file" id="rest" accept=".json" hidden></label><button class="btn out" data-act="apagar" style="color:var(--bad)">Apagar tudo deste aparelho</button></div>', "#/mais", true);
    var r = document.getElementById("rest"); if (r) r.addEventListener("change", function () { var f = r.files[0]; if (!f) return; var fr = new FileReader(); fr.onload = function () { try { var o = JSON.parse(fr.result); if (!o || typeof o !== "object") throw 0; localStorage.setItem("fia.v1", JSON.stringify(o)); S = F.carregar(); toast("Dados restaurados"); ir("#/"); setTimeout(function () { location.reload(); }, 300); } catch (x) { toast("Arquivo inválido"); } }; fr.readAsText(f); });
  };
  ACT.exportar = function () { baixar("fiscalizaia-copia-" + hojeISO() + ".json", JSON.stringify(S, null, 1), "application/json"); toast("Cópia baixada. Guarde em local seguro."); };
  ACT.apagar = function () { if (confirm("Apagar TODOS os dados deste aparelho? Isso não pode ser desfeito.")) { F.zerar(); S = F.estado; ir("#/comecar"); setTimeout(function () { location.reload(); }, 200); } };

  /* ============ FUNCIONÁRIOS ============ */
  ROTAS.funcionarios = function () {
    var l = S.funcionarios, tot = l.reduce(function (s, f) { return s + f.salario; }, 0);
    page(topo("Equipe", true) + "<h1>Funcionários</h1>" + (l.length ? '<div class="card"><div class="sm mut">Folha por mês (salários)</div><div class="num">' + F.brl(tot) + '</div><div class="sm mut">FGTS estimado: ' + F.brl(tot * 0.08) + " · Férias e 13º guardados: " + F.brl(tot * 0.1944) + "</div></div>" : "") + '<a class="btn" href="#/funcionario">Cadastrar funcionário</a>' +
      (l.length ? '<div class="card lista" style="margin-top:14px">' + l.map(function (f) { return '<div class="it"><div><b>' + esc(f.nome) + "</b><small>" + esc(f.cargo) + " · desde " + fmtISO(f.admissao) + '</small></div><span><b>' + F.brl(f.salario) + '</b> <button class="back" style="width:34px;height:34px;font-size:.8rem" data-act="apagarFunc" data-arg="' + f.id + '" aria-label="Apagar">✕</button></span></div>'; }).join("") + '</div><p class="sm mut">Valores de apoio. O MEI pode ter 1 funcionário que ganhe até 1 salário mínimo ou o piso da categoria.</p>' : '<div class="vazio"><div class="e">🧑‍💼</div><p>Ninguém cadastrado.</p></div>'), "#/mais", true);
  };
  ACT.apagarFunc = function (id) { if (!confirm("Apagar esse funcionário?")) return; S.funcionarios = S.funcionarios.filter(function (x) { return x.id !== id; }); save(); rota(); };
  ROTAS.funcionario = function () {
    wiz({
      titulo: "Novo funcionário", nav: "#/mais", init: { admissao: hojeISO() }, final: "Salvar", steps: [
        { titulo: "Qual é o nome?", render: function (d) { return campo("nome", d, "", { ph: "Nome completo" }) + campo("cargo", d, "Função", { ph: "Ex: Atendente" }); }, valida: function (d) { return (d.nome || "").trim().length < 2 ? "Escreva o nome." : null; } },
        { titulo: "Salário e entrada", render: function (d) { return campo("salario", d, "Salário por mês", { mask: "valor", im: "decimal", ph: "Ex: 350 ou 350,50" }) + campo("admissao", d, "Começou em", { type: "date" }); }, valida: function (d) { return F.parseValor(d.salario) <= 0 ? "Digite o salário." : null; } }
      ],
      fim: function (d) { S.funcionarios.push({ id: F.uid(), nome: d.nome.trim(), cargo: (d.cargo || "").trim() || "Funcionário", salario: F.parseValor(d.salario), admissao: d.admissao }); S.empresa.temFunc = true; save(); toast("Salvo!"); ir("#/funcionarios"); }
    });
  };

  /* ============ INTEGRAÇÕES ============ */
  ROTAS.integracoes = function () {
    var I = S.integ, on = function (b) { return '<span class="chip ' + (b ? "g" : "y") + '">' + (b ? "Ligado" : "Desligado") + "</span>"; };
    var card = function (ic, t, desc, st, extra) { return '<div class="card"><div class="integ"><span class="e">' + ic + '</span><div style="flex:1"><b>' + t + "</b> " + st + '<p class="sm mut" style="margin:4px 0 0">' + desc + "</p>" + (extra || "") + "</div></div></div>"; };
    page(topo("Integrações", true) + "<h1>Integrações</h1><p class=\"mut\">O que o app já conecta por você.</p>" +
      card("🏛️", "Receita Federal (CNPJ)", "Preenche os dados da empresa e dos clientes só com o CNPJ.", on(true)) +
      card("📮", "Correios (CEP)", "Completa o endereço pelo CEP.", on(true)) +
      card("📅", "Feriados nacionais", "Ajusta o vencimento do imposto para o dia útil certo.", on(true)) +
      card("📲", "Pix", "Gera o QR Code e o copia e cola para cobrar.", on(!!I.pix.chave), '<a class="btn sm out" style="margin-top:8px" href="#/pix">' + (I.pix.chave ? "Gerar um Pix" : "Cadastrar minha chave") + "</a>") +
      card("💬", "WhatsApp", "Avisa o cliente da nota e envia a cobrança.", on(true)) +
      card("🗓️", "Calendário do celular", "Baixe os prazos e receba aviso 2 dias antes.", on(true), '<button class="btn sm out" style="margin-top:8px" data-act="icsTudo">Baixar prazos</button>') +
      card("🔔", "Lembretes neste aparelho", "Um aviso quando o imposto estiver perto de vencer. Funciona ao abrir o app.", on(I.lembretes && "Notification" in window && Notification.permission === "granted"), '<button class="btn sm out" style="margin-top:8px" data-act="lembrar">' + (I.lembretes ? "Desligar" : "Ligar lembretes") + "</button>") +
      card("🏦", "Extrato do banco", "Você envia o arquivo OFX ou CSV. O app não conecta direto no banco.", on(true), '<a class="btn sm out" style="margin-top:8px" href="#/dinheiro">Enviar extrato</a>') +
      card("🧾", "Emissão de nota fiscal", "Ligue um emissor para a nota ir direto à prefeitura ou à Sefaz. Em breve a conexão automática com os emissores.", on(!!(I.nfse.provedor && I.nfse.token)), '<select id="prov" style="margin-top:8px"><option value="">Escolha o emissor</option><option>Nuvem Fiscal</option><option>Focus NFe</option><option>Enotas</option></select><input id="tok" style="margin-top:8px" placeholder="Chave de acesso do emissor" value="' + esc(I.nfse.token) + '"><button class="btn sm" style="margin-top:8px" data-act="salvarNfse">Salvar</button><p class="sm mut">A chave fica só neste aparelho.</p>') +
      card("🤖", "Assistente com IA", "Se você tiver um endereço de assistente, ele responde na tela de Ajuda.", on(!!I.ia.url), '<input id="iaurl" style="margin-top:8px" placeholder="https://..." value="' + esc(I.ia.url) + '"><button class="btn sm" style="margin-top:8px" data-act="salvarIa">Salvar</button>') +
      card("🏢", "Portais oficiais", "Atalhos para o PGMEI, PGDAS-D, DASN-SIMEI e DEFIS.", on(true), '<a class="btn sm out" style="margin-top:8px;margin-right:6px" target="_blank" rel="noopener" href="https://www8.receita.fazenda.gov.br/simplesnacional/aplicacoes/atspo/pgmei.app/identificacao">PGMEI</a><a class="btn sm out" style="margin-top:8px" target="_blank" rel="noopener" href="https://www8.receita.fazenda.gov.br/simplesnacional/aplicacoes/atspo/pgdasd2018.app/">PGDAS-D</a>'), "#/mais", true);
    var p = document.getElementById("prov"); if (p) p.value = I.nfse.provedor;
  };
  ACT.lembrar = function () {
    var I = S.integ; if (I.lembretes) { I.lembretes = false; save(); rota(); return; }
    if (!("Notification" in window)) { toast("Este aparelho não aceita avisos"); return; }
    Notification.requestPermission().then(function (p) { I.lembretes = p === "granted"; save(); toast(I.lembretes ? "Lembretes ligados" : "Aviso não permitido"); rota(); });
  };
  ACT.salvarNfse = function () { S.integ.nfse = { provedor: document.getElementById("prov").value, token: document.getElementById("tok").value.trim() }; save(); toast("Salvo neste aparelho"); rota(); };
  ACT.salvarIa = function () { S.integ.ia.url = document.getElementById("iaurl").value.trim(); save(); toast("Salvo"); rota(); };

  /* ============ AJUDA ============ */
  var FAQ = [
    [/limite|81|estourar|passar/, "O MEI pode faturar até R$ 81 mil por ano. Se passar até 20%, paga um imposto extra e continua. Acima disso, sai do MEI e vai para o Simples Nacional. O app mostra quanto você já usou na tela inicial."],
    [/das|imposto.*mei|mensal/, "O DAS-MEI é pago todo mês, até o dia 20. O valor é fixo: 5% do salário mínimo (INSS) mais R$ 1 de ICMS, R$ 5 de ISS ou os dois. Toque em Imposto do mês na tela inicial."],
    [/dasn|declara.*anual|anual/, "A declaração anual do MEI (DASN-SIMEI) vai até 31 de maio. Você informa quanto faturou no ano passado. Fica em Agenda."],
    [/defis/, "A DEFIS é a declaração anual do Simples Nacional, até 31 de março. Fica na Agenda."],
    [/fator r|anexo/, "O Fator R é a folha de salários dos últimos 12 meses dividida pelo faturamento. Se for 28% ou mais, o serviço paga pela tabela do Anexo III (mais barata). Abaixo disso, vale o Anexo V. O app faz essa conta no passo do imposto."],
    [/nota|nfs|nf-e|emitir/, "Toque em Emitir uma nota, escolha o cliente, descreva a venda e o valor. Nesta versão ela fica salva como rascunho. A emissão direto na prefeitura entra quando você ligar um emissor em Integrações."],
    [/pix|cobrar|cobran/, "Toque em Cobrar um cliente com Pix. Você digita o valor e eu gero o QR Code e o código para copiar e colar."],
    [/extrato|banco|ofx/, "No app do seu banco procure Exportar extrato e escolha OFX. Depois toque em Enviar o extrato do banco, na tela Dinheiro. O app separa entradas e saídas sozinho."],
    [/ncm|cest/, "O NCM é o código do produto, com 8 números. Fica na nota de compra do fornecedor. Se não souber, deixe em branco e peça ao contador."],
    [/desenquadr|sair do mei/, "Desenquadrar é sair do MEI. Acontece se passar muito do limite, contratar mais de um funcionário ou abrir outra atividade não permitida. O app avisa quando você chega perto do limite."],
    [/h[ií]brido|ibs|cbs|2027/, "A partir de 2027 o Simples híbrido paga o IBS e a CBS por fora do DAS, por semestre, para quem vende a empresas e quer repassar crédito. As regras ainda estão sendo finalizadas. Quando saírem, o app calcula para você."],
    [/lucro presumido|lucro real/, "Esse app é para MEI e Simples Nacional. Lucro Presumido e Lucro Real ficam fora por enquanto."]
  ];
  ROTAS.ajuda = function () {
    var h = (S.__chat = S.__chat || [{ q: "ia", t: "Oi! Pode me perguntar qualquer coisa sobre imposto, nota ou prazo. Escreva do seu jeito." }]);
    page(topo("Ajuda", true) + "<h1>Como posso ajudar?</h1>" + '<div id="chat">' + h.map(function (m) { return '<div class="bolha ' + (m.q === "eu" ? "eu" : "ia") + '">' + esc(m.t) + "</div>"; }).join("") + '</div><div class="gap" style="margin-top:10px"><input id="pergunta" placeholder="Escreva sua dúvida" enterkeyhint="send"><button class="btn" data-act="perguntar">Enviar</button></div><p class="sm mut" style="margin-top:10px">Exemplos: "qual o limite do MEI?", "o que é Fator R?", "como emito nota?"</p>', "#/mais", true);
    var i = document.getElementById("pergunta"); i.addEventListener("keydown", function (e) { if (e.key === "Enter") ACT.perguntar(); });
  };
  ACT.perguntar = function () {
    var i = document.getElementById("pergunta"), q = i.value.trim(); if (!q) return;
    S.__chat.push({ q: "eu", t: q }); i.value = ""; var resp = null, n = F.semAcento(q).toLowerCase();
    FAQ.forEach(function (f) { if (!resp && f[0].test(n)) resp = f[1]; });
    var fim = function (t) { S.__chat.push({ q: "ia", t: t }); ROTAS.ajuda(); };
    if (S.integ.ia.url) { fetch(S.integ.ia.url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ pergunta: q, regime: emp().regime, atividade: emp().atividade }) }).then(function (r) { return r.json(); }).then(function (j) { fim(j.resposta || resp || "Não achei uma resposta."); }).catch(function () { fim(resp || "Não tenho essa resposta agora. Tente com outras palavras."); }); }
    else fim(resp || "Ainda não sei responder isso. Tente com outras palavras, como imposto, nota, limite do MEI, Fator R, extrato ou Pix.");
  };


  /* ============ CONTA (cadastro, entrada, recuperação) ============ */
  var RECUP = null; // token do link de recuperação
  ROTAS.bemvindo = function () {
    page('<div style="text-align:center;padding-top:calc(30px + env(safe-area-inset-top))"><img src="icons/logo.svg" alt="FiscalizaIA" style="height:40px"></div><h1 style="text-align:center;margin-top:28px">Sua contabilidade do MEI ao Simples, sem complicação</h1><p class="mut c">Imposto, notas, Pix e prazos. Um passo de cada vez, em português normal.</p>' +
      '<div class="card lav"><div class="kv"><span>✅</span><b style="text-align:left;flex:1;margin-left:10px">Calcula o seu imposto do mês</b></div><div class="kv"><span>✅</span><b style="text-align:left;flex:1;margin-left:10px">Avisa antes de vencer</b></div><div class="kv"><span>✅</span><b style="text-align:left;flex:1;margin-left:10px">Seus dados seguros na sua conta</b></div></div>' +
      '<div class="gap" style="margin-top:18px"><a class="btn" href="#/entrar?m=novo">Criar minha conta grátis</a><a class="btn out" href="#/entrar">Já tenho conta</a><button class="btn sm out" style="width:100%;border:0;color:var(--mut)" data-act="semConta">Só quero testar, sem conta</button></div><p class="sm mut c" style="margin-top:18px">Ao criar a conta você aceita os <a href="#/termos">Termos</a> e a <a href="#/privacidade">Política de privacidade</a>.</p>', "#/", false);
  };
  ACT.semConta = function () { localStorage.setItem("fia.semconta", "1"); ir("#/comecar"); };
  ROTAS.entrar = function (p, q) {
    var novo = q.get("m") === "novo";
    page(topo("", true) + "<h1>" + (novo ? "Criar minha conta" : "Entrar") + '</h1><p class="mut">' + (novo ? "Leva menos de um minuto." : "Use o e-mail e a senha que você criou.") + "</p>" +
      '<div class="tabs"><button class="' + (novo ? "on" : "") + '" data-act="ir" data-arg="#/entrar?m=novo">Criar conta</button><button class="' + (novo ? "" : "on") + '" data-act="ir" data-arg="#/entrar">Entrar</button></div>' +
      '<form id="fa" novalidate>' + (novo ? '<label class="l" for="a_nome">Seu nome</label><input id="a_nome" autocomplete="given-name" placeholder="Como posso te chamar?">' : "") +
      '<label class="l" for="a_email">E-mail</label><input id="a_email" type="email" inputmode="email" autocomplete="email" autocapitalize="none" placeholder="voce@email.com">' +
      '<label class="l" for="a_senha">Senha</label><div style="position:relative"><input id="a_senha" type="password" autocomplete="' + (novo ? "new-password" : "current-password") + '" placeholder="' + (novo ? "Pelo menos 8 caracteres" : "Sua senha") + '" style="padding-right:96px"><button type="button" data-act="verSenha" class="btn sm out" style="position:absolute;right:6px;top:6px;min-height:44px;padding:0 12px">Mostrar</button></div>' + (novo ? '<label style="display:flex;gap:10px;align-items:flex-start;margin-top:14px;font-size:.9rem"><input id="a_aceite" type="checkbox" style="width:24px;height:24px;min-height:0;flex:none;margin-top:2px"><span>Li e aceito os <a href="#/termos">Termos de uso</a> e a <a href="#/privacidade">Política de privacidade</a>.</span></label>' : "") + '<div class="err" id="aerr"></div>' +
      '<button class="btn" id="abtn" type="submit" style="margin-top:14px">' + (novo ? "Criar conta e começar" : "Entrar") + "</button></form>" +
      (novo ? '' : '<div class="gap" style="margin-top:14px"><button class="btn out" data-act="esqueci">Esqueci minha senha</button></div>'), "#/", false);
    var lem = localStorage.getItem("fia.email"); if (lem && !novo) document.getElementById("a_email").value = lem;
    document.getElementById("fa").addEventListener("submit", function (e) {
      e.preventDefault(); var em = document.getElementById("a_email").value.trim().toLowerCase(), se = document.getElementById("a_senha").value, nm = novo ? document.getElementById("a_nome").value.trim() : "", er = document.getElementById("aerr"), bt = document.getElementById("abtn");
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(em)) { er.textContent = "Digite um e-mail válido."; return; }
      if (se.length < 8) { er.textContent = "A senha precisa ter pelo menos 8 caracteres."; return; }
      if (novo && nm.length < 2) { er.textContent = "Escreva seu nome."; return; }
      if (novo && !document.getElementById("a_aceite").checked) { er.textContent = "Marque que você aceita os Termos e a Política de privacidade."; return; }
      try { localStorage.setItem("fia.email", em); } catch (x) {}
      er.textContent = ""; bt.disabled = true; bt.textContent = "Um instante...";
      (novo ? Nuvem.cadastrar(em, se, nm) : Nuvem.entrar(em, se)).then(function (r) { if (r && r.confirmar) { S.__nome = nm; ir("#/confirmar?e=" + encodeURIComponent(em)); return "parar"; } return Nuvem.sincronizarInicio(); }).then(function (p) { if (p === "parar") return;
        S = F.estado; if (novo && S.empresa && !S.empresa.nome) { S.empresa.nome = nm; save(); }
        if (!emp() && nm) { S.__nome = nm; }
        toast(novo ? "Conta criada!" : "Bem-vindo de volta!"); ir(emp() ? "#/" : "#/comecar");
      }).catch(function (x) { bt.disabled = false; bt.textContent = novo ? "Criar conta e começar" : "Entrar"; er.textContent = x.message || "Não consegui entrar. Tente de novo."; });
    });
  };
  ACT.verSenha = function (a, el) { var i = document.getElementById("a_senha"); i.type = i.type === "password" ? "text" : "password"; el.textContent = i.type === "password" ? "Mostrar" : "Esconder"; };
  ROTAS.confirmar = function (p, q) {
    var em = q.get("e") || "";
    page(topo("", true) + '<div class="parabens"><div class="e">✉️</div><h1>Confira o seu e-mail</h1><p class="mut">Enviamos um link para <b>' + esc(em) + '</b>. Toque nele para ativar a conta. Pode demorar um minuto. Veja também a caixa de spam.</p></div><div class="gap"><button class="btn out" data-act="reenviarConf" data-arg="' + esc(em) + '" id="rbtn">Enviar de novo</button><a class="btn out" href="#/entrar">Já confirmei, quero entrar</a></div><div class="err" id="rerr" style="text-align:center"></div>', "#/", false);
  };
  ACT.reenviarConf = function (em, el) {
    if (ACT._cd && Date.now() < ACT._cd) { toast("Espere um pouco para pedir de novo"); return; }
    el.disabled = true; Nuvem.reenviar(em).then(function () { ACT._cd = Date.now() + 30000; el.disabled = false; toast("Enviamos de novo"); }).catch(function (x) { el.disabled = false; document.getElementById("rerr").textContent = x.message; });
  };
  ACT.esqueci = function () {
    var em = (document.getElementById("a_email").value || "").trim().toLowerCase(), er = document.getElementById("aerr");
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(em)) { er.textContent = "Digite seu e-mail acima e toque de novo."; return; }
    Nuvem.recuperar(em).then(function () { er.style.color = "var(--ok)"; er.textContent = "Pronto. Se esse e-mail tem conta, enviamos um link para criar uma senha nova."; }).catch(function (x) { er.textContent = x.message; });
  };
  ROTAS["nova-senha"] = function () {
    if (!RECUP) { ir("#/entrar"); return; }
    page(topo("", false) + '<h1>Crie uma senha nova</h1><form id="fn" novalidate><label class="l" for="n_senha">Senha nova</label><input id="n_senha" type="password" autocomplete="new-password" placeholder="Pelo menos 8 caracteres"><div class="err" id="nerr"></div><button class="btn" type="submit" style="margin-top:14px">Salvar a senha</button></form>', "#/", false);
    document.getElementById("fn").addEventListener("submit", function (e) { e.preventDefault(); var se = document.getElementById("n_senha").value, er = document.getElementById("nerr"); if (se.length < 8) { er.textContent = "A senha precisa ter pelo menos 8 caracteres."; return; } Nuvem.novaSenha(RECUP, se).then(function () { RECUP = null; toast("Senha alterada. Entre com a nova."); ir("#/entrar"); }).catch(function (x) { er.textContent = x.message; }); });
  };
  ROTAS.conta = function () {
    var u = Nuvem.usuario();
    if (!u) { ir("#/entrar"); return; }
    var sec = function (id, titulo, corpo) { return '<details class="card" id="' + id + '"><summary style="font-weight:700;cursor:pointer;list-style:none">' + titulo + '</summary><div style="margin-top:12px">' + corpo + "</div></details>"; };
    page(topo("Conta", true) + "<h1>Minha conta</h1>" + '<div class="card"><div class="kv"><span>Nome</span><b>' + esc(u.nome || "-") + '</b></div><div class="kv"><span>E-mail</span><b>' + esc(u.email) + '</b></div><div class="kv"><span>Seus dados</span><b>' + rotuloNuvem(Nuvem.status) + "</b></div></div>" +
      sec("c_nome", "Mudar meu nome", '<input id="n_nome" value="' + esc(u.nome || "") + '" placeholder="Seu nome"><div class="err" id="e_nome"></div><button class="btn" style="margin-top:10px" data-act="salvarNome">Salvar</button>') +
      sec("c_senha", "Trocar a senha", '<input id="s_atual" type="password" autocomplete="current-password" placeholder="Senha de hoje"><input id="s_nova" type="password" autocomplete="new-password" placeholder="Senha nova (8 ou mais caracteres)" style="margin-top:10px"><div class="err" id="e_senha"></div><button class="btn" style="margin-top:10px" data-act="salvarSenha">Trocar a senha</button>') +
      sec("c_email", "Trocar o e-mail", '<input id="m_novo" type="email" autocomplete="email" placeholder="Novo e-mail"><div class="err" id="e_email"></div><button class="btn" style="margin-top:10px" data-act="salvarEmail">Enviar confirmação</button><p class="sm mut">Vamos mandar um link para o e-mail novo. A troca só vale depois de confirmar.</p>') +
      '<div class="gap" style="margin-top:12px"><button class="btn out" data-act="sincronizarJa">Salvar agora na nuvem</button><button class="btn out" data-act="exportar">Baixar uma cópia dos meus dados</button><button class="btn out" data-act="sairConta">Sair deste aparelho</button><button class="btn out" data-act="sairTodos">Sair de todos os aparelhos</button><a class="btn out" href="#/privacidade">Privacidade e dados</a></div>' +
      sec("c_apagar", '<span style="color:var(--bad)">Apagar minha conta</span>', '<p class="sm">Isso apaga a conta, as notas, os lançamentos, os anexos e o certificado digital guardado. <b>Não dá para desfazer.</b></p><input id="x_senha" type="password" autocomplete="current-password" placeholder="Digite sua senha para confirmar"><div class="err" id="e_apagar"></div><button class="btn" style="margin-top:10px;background:var(--bad);color:#fff" data-act="apagarConta">Apagar tudo para sempre</button>'), "#/mais", true);
  };
  var vi = function (id) { return (document.getElementById(id) || {}).value || ""; }, msgE = function (id, t, ok) { var e = document.getElementById(id); e.style.color = ok ? "var(--ok)" : ""; e.textContent = t; };
  ACT.salvarNome = function () { var n = vi("n_nome").trim(); if (n.length < 2) { msgE("e_nome", "Escreva o seu nome."); return; } Nuvem.atualizarPerfil(n).then(function () { toast("Nome atualizado"); rota(); }).catch(function (x) { msgE("e_nome", x.message); }); };
  ACT.salvarSenha = function () { var a = vi("s_atual"), n = vi("s_nova"); if (!a) { msgE("e_senha", "Digite a senha de hoje."); return; } if (n.length < 8) { msgE("e_senha", "A senha nova precisa ter pelo menos 8 caracteres."); return; } if (a === n) { msgE("e_senha", "A senha nova precisa ser diferente."); return; } Nuvem.trocarSenha(a, n).then(function () { toast("Senha trocada"); rota(); }).catch(function (x) { msgE("e_senha", x.message); }); };
  ACT.salvarEmail = function () { var m = vi("m_novo").trim().toLowerCase(); if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(m)) { msgE("e_email", "Digite um e-mail válido."); return; } Nuvem.trocarEmail(m).then(function () { msgE("e_email", "Enviamos um link para " + m + ". Confirme por lá.", true); }).catch(function (x) { msgE("e_email", x.message); }); };
  ACT.sairTodos = function () { if (!confirm("Sair de todos os aparelhos? Você vai precisar entrar de novo em cada um.")) return; Nuvem.sairTodos().then(function () { F.zerar(); localStorage.removeItem("fia.semconta"); toast("Você saiu de todos os aparelhos"); ir("#/bemvindo"); }); };
  ACT.apagarConta = function () { var se = vi("x_senha"); if (!se) { msgE("e_apagar", "Digite sua senha para confirmar."); return; } if (!confirm("Apagar a conta e TODOS os dados para sempre?")) return; Nuvem.excluirConta(se).then(function () { F.zerar(); localStorage.removeItem("fia.semconta"); localStorage.removeItem("fia.email"); toast("Conta apagada"); ir("#/bemvindo"); }).catch(function (x) { msgE("e_apagar", x.message); }); };
  ACT.sincronizarJa = function () { Nuvem.enviar().then(function () { toast(Nuvem.status === "salvo" ? "Tudo salvo" : "Vou tentar de novo em instantes"); rota(); }); };
  ACT.sairConta = function () { if (!confirm("Sair da conta? Os dados continuam salvos na nuvem, mas este aparelho será limpo.")) return; Nuvem.sair(); F.zerar(); S = F.estado; localStorage.removeItem("fia.semconta"); ir("#/bemvindo"); };
  /* ---- páginas legais ---- */
  function legal(t, corpo) { page(topo("", true) + "<h1>" + t + "</h1>" + corpo + '<p class="sm mut" style="margin-top:20px">Atualizado em dezembro de 2026.</p>', "#/mais", true); }
  ROTAS.termos = function () { legal("Termos de uso", '<p>O FiscalizaIA é uma ferramenta de apoio para MEI e empresas do Simples Nacional. Ele organiza prazos, calcula valores estimados de imposto e guarda seus registros.</p><h2>O que o app não é</h2><p>O app não substitui um contador e não presta serviço contábil. Os valores de imposto são estimativas calculadas com as regras públicas. A guia oficial emitida pela Receita Federal é sempre a que vale. Você é responsável pelas informações que digita e pelos pagamentos e declarações da sua empresa.</p><h2>Sua conta</h2><p>Você é responsável por guardar sua senha. Pode apagar sua conta e seus dados quando quiser.</p><h2>Notas fiscais</h2><p>Enquanto a emissão pelo app não estiver ligada para a sua empresa, a nota fica como rascunho e precisa ser emitida no portal da prefeitura ou da Receita.</p><h2>Contato</h2><p>suporte@appsmobile.com.br</p>'); };
  ROTAS.privacidade = function () { legal("Privacidade e dados (LGPD)", '<p>Guardamos apenas o que você digita: dados da empresa, clientes, fornecedores, notas, lançamentos e funcionários, além do seu e-mail e nome.</p><h2>Para que usamos</h2><p>Só para o app funcionar para você: calcular, lembrar prazos e mostrar seus dados em vários aparelhos. Não vendemos nem compartilhamos seus dados.</p><h2>Onde ficam</h2><p>Em servidores seguros no Brasil (Supabase, região São Paulo), com acesso limitado à sua conta. Para buscar CNPJ, CEP e feriados o app consulta serviços públicos (BrasilAPI). Esses serviços recebem apenas o número consultado.</p><h2>Seus direitos</h2><p>Você pode baixar uma cópia dos seus dados em Minha empresa e pedir a exclusão da conta e de tudo o que foi guardado pelo e-mail suporte@appsmobile.com.br.</p><h2>Dados de terceiros</h2><p>Os dados de clientes e funcionários que você cadastra são de responsabilidade da sua empresa, que é a controladora deles.</p>'); };

  /* ---------- início ---------- */
  if ("serviceWorker" in navigator && location.protocol !== "file:") navigator.serviceWorker.register("sw.js").catch(function () { });
  F.buscarFeriados(new Date().getFullYear()).then(function (f) { feriados = f; });
  CTX = { F: F, S: S, ROTAS: ROTAS, ACT: ACT, esc: esc, page: page, topo: topo, wiz: wiz, campo: campo, opts: opts, toast: toast, ir: ir, save: save, rota: rota, emp: emp, fmtISO: fmtISO, hojeISO: hojeISO, baixar: baixar, redraw: function () { drawW(); }, feriados: function () { return feriados; }, lembretes: lembretes };
  FIAMod(CTX);
  FIAReceita(CTX);
  FIAGeral(CTX);
  FINFe(CTX);
  F.aoSalvar = Nuvem.agendar;
  (function boot() {
    var h = location.hash, hp = new URLSearchParams(h.replace(/^#\/?/, ""));
    if (hp.get("error_code") || hp.get("error")) { history.replaceState(null, "", location.pathname + "#/entrar"); setTimeout(function () { toast(hp.get("error_code") === "otp_expired" ? "O link venceu. Peça um novo." : "Não deu certo. Tente de novo."); }, 300); }
    else if (hp.get("access_token") && hp.get("type") === "recovery") { RECUP = hp.get("access_token"); history.replaceState(null, "", location.pathname + "#/nova-senha"); }
    else if (hp.get("access_token")) { // confirmação de e-mail, troca de e-mail ou link de acesso
      history.replaceState(null, "", location.pathname + "#/");
      Nuvem.sessaoDoLink(hp).then(function () { return Nuvem.sincronizarInicio(); }).then(function () { S = F.estado; toast(hp.get("type") === "email_change" ? "E-mail trocado" : "E-mail confirmado. Bem-vindo!"); ir(emp() ? "#/" : "#/comecar"); rota(); }).catch(function () { toast("Não consegui entrar com esse link. Entre com a sua senha."); ir("#/entrar"); });
      return;
    }
    if (Nuvem.logado()) { Nuvem.sincronizarInicio().then(function () { S = F.estado; rota(); }).catch(function () { }); }
    rota();
  })();
})();
