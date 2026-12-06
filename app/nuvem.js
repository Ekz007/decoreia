/* FiscalizaIA: conta e sincronização (Supabase Auth + tabela fia_estado). Sem bibliotecas. */
var Nuvem = (function () {
  "use strict";
  var URL = "https://xtceyjzvwvutdfiwqcsr.supabase.co";
  var GATEWAY = (/^(localhost|127\.0\.0\.1)$/.test(location.hostname) && localStorage.getItem("fia.gateway")) || "https://fiscalizaia-gateway.onrender.com"; // endereço do servidor da Receita (vazio enquanto não está ativo)
  var KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Inh0Y2V5anp2d3Z1dGRmaXdxY3NyIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODE5NzM2MzMsImV4cCI6MjA5NzU0OTYzM30.Ppb77uBuMCkEAchOMp5Yx1tkddXKqSCTmD23MauJvk8"; // chave pública (anon): segura no navegador, o acesso é limitado por RLS
  var SK = "fia.sess", VK = "fia.versao";
  var sess = null, timer = null, enviando = false, pendente = false, status = "local", ultimo = 0, ouvintes = [];
  try { sess = JSON.parse(localStorage.getItem(SK)); } catch (e) {}
  function setStatus(s) { status = s; ouvintes.forEach(function (f) { try { f(s); } catch (e) {} }); }
  function onStatus(f) { ouvintes.push(f); }
  function guardar(s) { sess = s; try { if (s) localStorage.setItem(SK, JSON.stringify(s)); else localStorage.removeItem(SK); } catch (e) {} }
  function msg(j, padrao) {
    var m = (j && (j.msg || j.error_description || j.message || j.error)) || "";
    var mapa = { "Invalid login credentials": "E-mail ou senha incorretos.", "User already registered": "Esse e-mail já tem conta. Toque em Entrar.", "Email not confirmed": "Confirme seu e-mail para entrar.", "Password should be at least 6 characters": "A senha precisa ter pelo menos 8 caracteres.", "Unable to validate email address: invalid format": "Esse e-mail parece incorreto.", "Signup requires a valid password": "Digite uma senha.", "New password should be different from the old password.": "Use uma senha diferente da anterior.", "Auth session missing!": "O link venceu. Peça um novo." };
    for (var k in mapa) if (String(m).indexOf(k) > -1) return mapa[k];
    var mp = String(m).match(/Password should be at least (\d+)/); if (mp) return "A senha precisa ter pelo menos " + mp[1] + " caracteres.";
    if (/rate limit|too many/i.test(m)) return "Muitas tentativas. Espere um minuto e tente de novo.";
    return m || padrao || "Algo deu errado. Tente de novo.";
  }
  function req(path, opt) {
    opt = opt || {}; var h = { apikey: KEY, "Content-Type": "application/json" };
    if (opt.token !== false) h.Authorization = "Bearer " + ((opt.token) || (sess && sess.access_token) || KEY);
    return fetch(URL + path, { method: opt.method || "GET", headers: Object.assign(h, opt.headers || {}), body: opt.body ? JSON.stringify(opt.body) : undefined }).then(function (r) {
      return r.text().then(function (t) { var j = null; try { j = t ? JSON.parse(t) : null; } catch (e) {} if (!r.ok) { var er = new Error(msg(j)); er.status = r.status; er.j = j; throw er; } return j; });
    });
  }
  function aceitar(j) { var s = { access_token: j.access_token, refresh_token: j.refresh_token, expires_at: Math.floor(Date.now() / 1000) + (j.expires_in || 3600), user: { id: j.user.id, email: j.user.email, nome: (j.user.user_metadata || {}).nome || "" } }; guardar(s); return s; }
  function renovar() {
    if (!sess || !sess.refresh_token) return Promise.reject(new Error("sem sessão"));
    return req("/auth/v1/token?grant_type=refresh_token", { method: "POST", token: false, body: { refresh_token: sess.refresh_token } }).then(aceitar).catch(function (e) { if (e.status === 400 || e.status === 401) { guardar(null); setStatus("local"); try { window.dispatchEvent(new Event("fia-sessao-expirou")); } catch (x) {} } throw e; });
  }
  function garantir() { if (!sess) return Promise.reject(new Error("sem sessão")); if (sess.expires_at - 60 > Date.now() / 1000) return Promise.resolve(sess); return renovar(); }
  function cadastrar(email, senha, nome) {
    return req("/auth/v1/signup?redirect_to=" + encodeURIComponent(baseApp()), { method: "POST", token: false, body: { email: email, password: senha, data: { app: "fiscalizaia", nome: nome || "" } } }).then(function (j) {
      if (j.access_token) return aceitar(j);
      if (j.user && j.user.identities && j.user.identities.length === 0) { var er = new Error("Esse e-mail já tem conta. Toque em Entrar."); er.jaExiste = true; throw er; }
      return { confirmar: true }; // precisa confirmar o e-mail antes de entrar
    });
  }
  function baseApp() { return location.origin + location.pathname.replace(/[^/]*$/, ""); }
  function reenviar(email) { return req("/auth/v1/resend?redirect_to=" + encodeURIComponent(baseApp()), { method: "POST", token: false, body: { type: "signup", email: email } }); }
  /* o link do e-mail volta para o app com os tokens no endereço (#access_token=...) */
  function sessaoDoLink(p) {
    var s = { access_token: p.get("access_token"), refresh_token: p.get("refresh_token"), expires_at: Math.floor(Date.now() / 1000) + (Number(p.get("expires_in")) || 3600), user: { id: "", email: "", nome: "" } };
    guardar(s);
    return req("/auth/v1/user").then(function (u) { s.user = { id: u.id, email: u.email, nome: (u.user_metadata || {}).nome || "" }; guardar(s); return s; });
  }
  function atualizarPerfil(nome) { return garantir().then(function () { return req("/auth/v1/user", { method: "PUT", body: { data: { nome: nome } } }); }).then(function () { sess.user.nome = nome; guardar(sess); }); }
  function trocarSenha(atual, nova) { return entrar(sess.user.email, atual).then(function () { return req("/auth/v1/user", { method: "PUT", body: { password: nova } }); }); }
  function trocarEmail(novo) { return garantir().then(function () { return req("/auth/v1/user?redirect_to=" + encodeURIComponent(baseApp()), { method: "PUT", body: { email: novo } }); }); }
  function sairTodos() { var t = sess && sess.access_token; guardar(null); try { localStorage.removeItem(VK); } catch (e) {} setStatus("local"); return t ? req("/auth/v1/logout?scope=global", { method: "POST", token: t }).catch(function () {}) : Promise.resolve(); }
  function excluirConta(senha) { return funcConta({ acao: "excluir", senha: senha }).then(function () { guardar(null); try { localStorage.removeItem(VK); } catch (e) {} setStatus("local"); }); }
  function funcConta(b) { return garantir().then(function () { return fetch(URL + "/functions/v1/fia-conta", { method: "POST", headers: { apikey: KEY, Authorization: "Bearer " + sess.access_token, "Content-Type": "application/json" }, body: JSON.stringify(b) }); }).then(function (r) { return r.json().then(function (j) { if (!r.ok) throw new Error(j.erro || "Não consegui concluir. Tente de novo."); return j; }); }); }
  function entrar(email, senha) { return req("/auth/v1/token?grant_type=password", { method: "POST", token: false, body: { email: email, password: senha } }).then(aceitar); }
  function recuperar(email) { return req("/auth/v1/recover?redirect_to=" + encodeURIComponent(location.origin + location.pathname.replace(/[^/]*$/, "")), { method: "POST", token: false, body: { email: email } }); }
  function novaSenha(token, senha) { return req("/auth/v1/user", { method: "PUT", token: token, body: { password: senha } }); }
  function sair() { var t = sess && sess.access_token; guardar(null); try { localStorage.removeItem(VK); } catch (e) {} setStatus("local"); if (t) req("/auth/v1/logout", { method: "POST", token: t }).catch(function () {}); }
  function logado() { return !!sess; }
  function usuario() { return sess && sess.user; }
  function versao() { return parseInt(localStorage.getItem(VK) || "0", 10) || 0; }
  function setVersao(v) { try { localStorage.setItem(VK, String(v)); } catch (e) {} }

  /* ---- dados ---- */
  function baixar() {
    return garantir().then(function () { return req("/rest/v1/fia_estado?select=estado,versao,atualizado"); }).then(function (l) { return l && l[0] ? l[0] : null; });
  }
  var LISTAS = ["clientes", "fornecedores", "notas", "lancamentos", "funcionarios", "contas"];
  function mesclar(srv, loc) { // une listas por id; o resto vem do servidor, com o local preenchendo o que falta
    var r = Object.assign({}, loc, srv);
    LISTAS.forEach(function (k) { var m = {}, o = []; (srv[k] || []).concat(loc[k] || []).forEach(function (x) { if (x && x.id && !m[x.id]) { m[x.id] = 1; o.push(x); } else if (x && !x.id) o.push(x); }); r[k] = o; });
    r.guias = Object.assign({}, loc.guias || {}, srv.guias || {}); r.feitos = Object.assign({}, loc.feitos || {}, srv.feitos || {});
    return r;
  }
  function enviar() {
    if (!sess) return Promise.resolve();
    if (enviando) { pendente = true; return Promise.resolve(); }
    enviando = true; setStatus("salvando");
    var corpo = JSON.parse(FIA.serializar());
    return garantir().then(function () { return req("/rest/v1/rpc/fia_salvar", { method: "POST", body: { p_estado: corpo, p_base: versao() } }); }).then(function (l) {
      var r = l && l[0] ? l[0] : l;
      if (r.ok) { setVersao(r.versao); ultimo = Date.now(); setStatus("salvo"); return; }
      // conflito: outro aparelho salvou antes. Junta tudo e tenta de novo.
      FIA.definir(mesclar(r.estado || {}, corpo)); setVersao(r.versao); enviando = false; pendente = false; setStatus("salvando"); return enviar().then(function () { window.dispatchEvent(new Event("fia-sync")); });
    }).catch(function (e) { setStatus(navigator.onLine === false ? "offline" : "erro"); pendente = true; }).then(function () { enviando = false; if (pendente && status !== "erro" && status !== "offline") { pendente = false; return enviar(); } });
  }
  function agendar() { if (!sess) return; setStatus("salvando"); clearTimeout(timer); timer = setTimeout(enviar, 1200); }
  /* depois de entrar: decide quem manda (nuvem ou aparelho) */
  function sincronizarInicio() {
    return baixar().then(function (r) {
      var loc = JSON.parse(FIA.serializar()), temLocal = !!loc.empresa;
      if (r && r.estado && r.estado.empresa) { // nuvem tem dados
        var est = temLocal && versao() === 0 ? mesclar(r.estado, loc) : r.estado;
        FIA.definir(est); setVersao(r.versao); setStatus("salvo");
        if (temLocal && versao() === r.versao && est !== r.estado) return enviar();
        return;
      }
      if (temLocal) { setVersao(r ? r.versao : 0); return enviar(); } // primeira conta: sobe o que já existe no aparelho
      setVersao(r ? r.versao : 0); setStatus("salvo");
    });
  }
  /* ---- anexos (fotos) e certificado ---- */
  function enviarAnexo(blob, ext) {
    return garantir().then(function () {
      var path = sess.user.id + "/" + Date.now().toString(36) + Math.random().toString(36).slice(2, 7) + "." + ext;
      return fetch(URL + "/storage/v1/object/fia-anexos/" + path, { method: "POST", headers: { apikey: KEY, Authorization: "Bearer " + sess.access_token, "Content-Type": blob.type || "image/jpeg", "x-upsert": "false" }, body: blob }).then(function (r) { if (!r.ok) throw new Error("upload"); return path; });
    });
  }
  function urlAnexo(path) { return garantir().then(function () { return req("/storage/v1/object/sign/fia-anexos/" + path, { method: "POST", body: { expiresIn: 300 } }); }).then(function (j) { return URL + "/storage/v1" + j.signedURL; }); }
  function funcCert(b) { return garantir().then(function () { return fetch(URL + "/functions/v1/fia-certificado", { method: "POST", headers: { apikey: KEY, Authorization: "Bearer " + sess.access_token, "Content-Type": "application/json" }, body: JSON.stringify(b) }); }).then(function (r) { return r.json().then(function (j) { if (!r.ok) throw new Error(j.erro || "Não consegui concluir. Tente de novo."); return j; }); }); }
  function certificado() { return funcCert({ acao: "status" }).then(function (j) { return j.certificado; }); }
  function enviarCertificado(b64, senha, cnpj) { return funcCert({ acao: "enviar", pfx_b64: b64, senha: senha, cnpj: cnpj }); }
  function revogarCertificado() { return funcCert({ acao: "revogar" }); }
  /* ---- servidor da Receita (Integra Contador) ---- */
  function receita(caminho, corpo, metodo) {
    if (!GATEWAY || GATEWAY.indexOf("__") === 0) { var e0 = new Error("A integração com a Receita ainda está sendo ativada."); e0.inativo = true; return Promise.reject(e0); }
    return garantir().then(function () { return fetch(GATEWAY + caminho, { method: metodo || (corpo ? "POST" : "GET"), headers: { Authorization: "Bearer " + sess.access_token, "Content-Type": "application/json" }, body: corpo ? JSON.stringify(corpo) : undefined }); })
      .then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { if (!r.ok) { var e = new Error(j.erro || "Não consegui falar com a Receita agora. Tente de novo."); e.codigo = j.codigo; e.status = r.status; throw e; } return j; }); });
  }
  /* o servidor já está no ar, mas só liga as telas quando ele diz que a Receita está pronta (chaves do Serpro colocadas) */
  var receitaPronta = false, nfePronta = false, nfseProd = false;
  if (GATEWAY && GATEWAY.indexOf("__") !== 0) { try { fetch(GATEWAY + "/saude").then(function (r) { return r.json(); }).then(function (j) { receitaPronta = !!(j && j.receita); nfePronta = !!(j && j.nfe); nfseProd = !!(j && j.nfseProducao); }).catch(function () {}); } catch (e) {} }
  /* emissão automática de NFS-e: só para clientes quando o servidor estiver em produção; em teste só com a chave local de quem está testando */
  function nfseAtiva() { return !!GATEWAY && GATEWAY.indexOf("__") !== 0 && (nfseProd || (!nfseProd && nfePronta && localStorage.getItem("fia.nfseteste") === "1")); }
  function nfseTeste() { return !nfseProd; }
  function nfeAtiva() { return !!GATEWAY && GATEWAY.indexOf("__") !== 0 && nfePronta; }
  function receitaAtiva() { return !!GATEWAY && GATEWAY.indexOf("__") !== 0 && receitaPronta; }
  window.addEventListener("online", function () { if (sess && (status === "offline" || status === "erro")) enviar(); });
  document.addEventListener("visibilitychange", function () { if (document.visibilityState === "visible" && sess && Date.now() - ultimo > 60000) baixar().then(function (r) { if (r && r.versao > versao() && !enviando) { FIA.definir(r.estado); setVersao(r.versao); ultimo = Date.now(); setStatus("salvo"); window.dispatchEvent(new Event("fia-sync")); } }).catch(function () {}); });
  return { cadastrar: cadastrar, entrar: entrar, sair: sair, recuperar: recuperar, novaSenha: novaSenha, logado: logado, usuario: usuario, agendar: agendar, enviar: enviar, sincronizarInicio: sincronizarInicio, onStatus: onStatus, receita: receita, receitaAtiva: receitaAtiva, nfeAtiva: nfeAtiva, nfseAtiva: nfseAtiva, nfseTeste: nfseTeste, reenviar: reenviar, sessaoDoLink: sessaoDoLink, atualizarPerfil: atualizarPerfil, trocarSenha: trocarSenha, trocarEmail: trocarEmail, sairTodos: sairTodos, excluirConta: excluirConta, enviarAnexo: enviarAnexo, urlAnexo: urlAnexo, certificado: certificado, enviarCertificado: enviarCertificado, revogarCertificado: revogarCertificado, get status() { return status; }, renovar: renovar };
})();
