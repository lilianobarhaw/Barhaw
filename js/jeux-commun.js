// LE CODE COMMUN DES JEUX LIVE (la page /jeu-live, pour tous les streameurs) : les petits outils, les messages, le lecteur
// Spotify, et « le direct » d'une régie : le chat Twitch de la chaîne (lu comme un spectateur sans compte, rien n'est gardé)
// et sa page OBS (/obs?sons=<code>, par le serveur en direct du bot). Les jeux : le tournoi de sons (js/jeu-live.js), le
// blind test du chat (js/blindtest.js) et Devine le rang (js/rang.js). Une seule régie à la fois sur la page.

// ---------- petits outils ----------
export const $ = (id) => document.getElementById(id);
export function el(tag, attrs = {}, ...enfants) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v === null || v === undefined || v === false) continue;
    if (k === "class") e.className = v;
    else if (k === "text") e.textContent = v;
    else if (k.startsWith("on")) e.addEventListener(k.slice(2), v);
    else e.setAttribute(k, v === true ? "" : String(v));
  }
  for (const c of enfants.flat()) if (c !== null && c !== undefined && c !== false) e.append(c instanceof Node ? c : document.createTextNode(String(c)));
  return e;
}
export const vider = (e, ...enfants) => { e.replaceChildren(...enfants.flat().filter(Boolean)); return e; };
export const nombre = (n) => (Number(n) || 0).toLocaleString("fr-FR");
export const pluriel = (n, mot, pl = `${mot}s`) => `${nombre(n)} ${n > 1 ? pl : mot}`;
export const lienSur = (u) => (/^https:\/\/[^\s<>"]+$/i.test(String(u || "")) ? String(u) : "");
export const garder = (cle, v) => { try { if (v === null) localStorage.removeItem(cle); else localStorage.setItem(cle, typeof v === "string" ? v : JSON.stringify(v)); } catch { /* navigation privée */ } };
export const relire = (cle, json = false) => { try { const v = localStorage.getItem(cle); return json ? JSON.parse(v || "null") : v; } catch { return null; } };
export const reduit = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
export function delai(ms) { return new Promise((ok) => setTimeout(ok, ms)); }
export function avecDelai(ms) {
  const c = new AbortController();
  const t = setTimeout(() => c.abort(), ms);
  return { signal: c.signal, fini: () => clearTimeout(t) };
}
export const ilYaOuDans = (t) => {
  const m = Math.round((Number(t) - Date.now()) / 60_000);
  if (Math.abs(m) < 1) return "maintenant";
  const txt = Math.abs(m) < 60 ? `${Math.abs(m)} min` : `${Math.round(Math.abs(m) / 60)} h`;
  return m > 0 ? `dans ${txt}` : `il y a ${txt}`;
};

// ---------- les demandes au site ----------
export async function lire(url) {
  const d = avecDelai(12_000);
  try {
    const r = await fetch(url, { headers: { Accept: "application/json" }, signal: d.signal });
    const j = await r.json().catch(() => ({}));
    return r.ok ? j : { erreur: j.erreur || "reseau", texte: j.texte || "Le site ne répond pas, réessaie." };
  } catch { return { erreur: "reseau", texte: "Impossible de joindre le site. Vérifie ta connexion." }; } finally { d.fini(); }
}

// ---------- les messages (en bas de la page) ----------
export function toast(texte, erreur = false) {
  const z = $("jl-toast");
  if (!z) return;
  vider(z, el("p", { class: erreur ? "erreur" : "", text: texte }));
  z.hidden = false;
  clearTimeout(toast.t);
  toast.t = setTimeout(() => { z.hidden = true; }, 4200);
}

// ---------- le lecteur : celui de Spotify, en bas de l'écran, un son à la fois ----------
// C'est le lecteur officiel de Spotify (son « API iFrame ») : la page lui dit quoi jouer et suit où il en est. Sans compte
// Spotify dans ce navigateur, il joue un extrait de 30 s ; connecté à Spotify, souvent le son entier (c'est Spotify qui
// décide). Le volume se règle dans le navigateur ou l'ordinateur : le lecteur de Spotify n'en propose pas.
const uriDe = (son) => `spotify:track:${son.sp}`;
const lecteur = { ctrl: null, uri: "", boite: null, aide: null, promesse: null, enPause: true, rangement: null };
export let lecture = null; // { cle, son, duree, surFin, surProgres, surDebut, debut, demarre, saute, garde, secours, t0 }
function chargerApiSpotify() {
  if (chargerApiSpotify.p) return chargerApiSpotify.p;
  chargerApiSpotify.p = new Promise((ok, ko) => {
    // la sécurité de la page (CSP) qui bloque le script de Spotify : on le sait tout de suite (sans attendre 15 s).
    // Spotify sert parfois une version de son lecteur qui a besoin d'« eval » : la page /jeu-live l'autorise (vercel.json).
    const bloque = (e) => {
      if (!/^script-src/.test(e.effectiveDirective || e.violatedDirective || "")) return; // un script bloqué, ou « eval »
      if (!/spotify/i.test(`${e.sourceFile || ""} ${e.blockedURI || ""}`)) return;
      console.warn(`[jeu live] le lecteur Spotify est bloqué par la CSP (${e.violatedDirective} : ${e.blockedURI})`);
      fin(new Error("csp"));
    };
    const fin = (erreur, api) => {
      clearTimeout(trop);
      document.removeEventListener("securitypolicyviolation", bloque);
      if (erreur) ko(erreur); else ok(api);
    };
    const trop = setTimeout(() => fin(new Error("lent")), 15_000);
    document.addEventListener("securitypolicyviolation", bloque);
    window.onSpotifyIframeApiReady = (api) => fin(null, api);
    const s = document.createElement("script");
    s.src = "https://open.spotify.com/embed/iframe-api/v1";
    s.async = true;
    s.onerror = () => { s.remove(); fin(new Error("bloqué")); };
    document.head.append(s);
  });
  chargerApiSpotify.p.catch(() => { chargerApiSpotify.p = null; });
  return chargerApiSpotify.p;
}
function boiteLecteur() {
  if (lecteur.boite) return lecteur.boite;
  lecteur.aide = el("p", { class: "jl-lecteur-aide", hidden: true, text: "Le son ne part pas ? Appuie sur ▶ dans le lecteur Spotify." });
  lecteur.boite = el("aside", { class: "jl-lecteur", id: "jl-lecteur", "aria-label": "Le lecteur Spotify", hidden: true },
    el("div", { class: "jl-lecteur-cadre" }, el("div", { class: "jl-lecteur-place" })),
    el("button", { type: "button", class: "jl-lecteur-fermer", "aria-label": "Fermer le lecteur Spotify", title: "Fermer le lecteur", onclick: fermerLecteur, text: "✕" }),
    lecteur.aide);
  document.body.append(lecteur.boite);
  return lecteur.boite;
}
function montrerLecteur(oui) {
  boiteLecteur().hidden = !oui;
  document.body.classList.toggle("jl-avec-lecteur", oui);
}
export function fermerLecteur() { arreter(); montrerLecteur(false); }
// le lecteur se range tout seul quand la page ne joue plus rien (sauf si on l'a lancé à la main dans le lecteur)
function rangerPlusTard() {
  clearTimeout(lecteur.rangement);
  lecteur.rangement = setTimeout(() => { if (!lecture && lecteur.enPause && lecteur.boite && !lecteur.boite.hidden) montrerLecteur(false); }, 1500);
}
function controleur(uri) {
  if (lecteur.promesse) return lecteur.promesse;
  lecteur.promesse = chargerApiSpotify().then((api) => new Promise((ok) => {
    const place = boiteLecteur().querySelector(".jl-lecteur-place");
    lecteur.uri = uri;
    api.createController(place, { uri, width: "100%", height: 80, theme: "dark" }, (ctrl) => {
      lecteur.ctrl = ctrl;
      ctrl.addListener("playback_update", (e) => { const d = e?.data ?? e; if (d) lecteur.enPause = Boolean(d.isPaused); suivreLecture(d); });
      ctrl.addListener("error", () => { const l = lecture; if (!l) return; finir(l, false); toast("Spotify ne peut pas jouer ce son ici.", true); });
      ok(ctrl);
    });
  }));
  lecteur.promesse.catch(() => { lecteur.promesse = null; });
  return lecteur.promesse;
}
function finir(l, complet, pause = false) {
  if (lecture !== l) return;
  lecture = null;
  clearTimeout(l.garde);
  clearTimeout(l.secours);
  if (lecteur.aide) lecteur.aide.hidden = true;
  if (pause) { lecteur.ctrl?.pause(); lecteur.enPause = true; }
  rangerPlusTard();
  l.surFin?.(complet);
}
export function arreter() {
  const l = lecture;
  lecture = null;
  if (l) { clearTimeout(l.garde); clearTimeout(l.secours); }
  if (lecteur.aide) lecteur.aide.hidden = true;
  if (lecteur.ctrl) { lecteur.ctrl.pause(); lecteur.enPause = true; }
  rangerPlusTard();
  l?.surFin?.(false);
}
// ce que dit le lecteur, plusieurs fois par seconde : { position, duration (ms), isPaused, isBuffering, playingURI }
function suivreLecture(d) {
  const l = lecture;
  if (!l || !d || performance.now() - l.t0 < 400) return; // (les tout premiers messages peuvent dater d'avant l'ordre)
  if (d.playingURI && d.playingURI !== uriDe(l.son)) return; // un message du son d'avant
  const pos = Number(d.position) || 0;
  const tot = Number(d.duration) || 0;
  const enPause = Boolean(d.isPaused) && !d.isBuffering;
  if (!l.demarre) {
    if (d.isPaused || d.isBuffering || pos <= 0) return;
    l.demarre = true;
    clearTimeout(l.garde);
    if (lecteur.aide) lecteur.aide.hidden = true;
    l.surDebut?.();
  }
  // une écoute minutée (le mode auto) et Spotify joue le son entier : on saute l'intro (on part vers le tiers du son)
  if (!l.saute) {
    l.saute = true;
    if (tot > 40_000) {
      const depart = Math.round(Math.min(tot * 0.3, tot - (l.duree + 5) * 1000) / 1000);
      if (depart >= 8) { l.debut = depart * 1000; lecteur.ctrl?.seek(depart); return; }
    }
  }
  const ecoule = pos - l.debut;
  l.surProgres?.(Math.max(0, Math.min(1, l.duree ? ecoule / (l.duree * 1000) : tot ? pos / tot : 0)));
  if (l.duree && ecoule >= l.duree * 1000) finir(l, true, true);
  else if (enPause) finir(l, pos === 0 || (tot > 0 && tot - pos < 1500)); // la fin du son, ou une pause dans le lecteur
}
// joue un son ; « duree » : s'arrête tout seul au bout de tant de secondes ; « surDebut » : quand le son part vraiment
export async function jouer(son, { cle, duree = 0, surFin = null, surProgres = null, surDebut = null } = {}) {
  if (lecture?.cle === cle) { arreter(); return false; }
  arreter();
  if (!/^[0-9A-Za-z]{22}$/.test(String(son?.sp || ""))) { surFin?.(false); return false; }
  const l = { cle, son, duree, surFin, surProgres, surDebut, debut: 0, demarre: false, saute: !duree, garde: null, secours: null, t0: performance.now() };
  lecture = l;
  const uri = uriDe(son);
  let ctrl = null;
  try { ctrl = await controleur(uri); } catch (e) {
    if (lecture === l) { lecture = null; surFin?.(false); }
    toast(e?.message === "csp"
      ? "Le lecteur Spotify a changé et la page le bloque : préviens Liliano (le site doit être mis à jour)."
      : "Le lecteur Spotify ne se charge pas : vérifie ta connexion (ou un bloqueur de pubs qui bloquerait Spotify).", true);
    return false;
  }
  if (lecture !== l) return false;
  montrerLecteur(true);
  if (lecteur.uri === uri) ctrl.restart();
  else { lecteur.uri = uri; ctrl.loadUri(uri); ctrl.play(); }
  // si rien ne part (un navigateur qui bloque le son tant qu'on n'a pas touché le lecteur, un son sans extrait) : on le dit
  l.garde = setTimeout(() => { if (lecture === l && !l.demarre && lecteur.aide) lecteur.aide.hidden = false; }, 4000);
  if (duree) l.secours = setTimeout(() => finir(l, true, true), (duree + 15) * 1000);
  return true;
}
// un bouton ▶ avec son anneau de progression
export function boutonEcoute(son, cle, { petit = false, duree = 0, surDebut = null, surFin = null } = {}) {
  const anneau = el("i", { class: "jl-anneau" });
  const b = el("button", { type: "button", class: `jl-ecoute${petit ? " petit" : ""}`, "aria-label": `Écouter « ${son.t} »`, title: "Écouter (lecteur Spotify)" }, anneau, el("span", { class: "jl-ecoute-icone", "aria-hidden": "true" }));
  const fin = () => { b.classList.remove("joue"); anneau.style.setProperty("--p", "0"); };
  b.addEventListener("click", async () => {
    if (lecture?.cle === cle) { arreter(); return; }
    b.classList.add("joue");
    surDebut?.();
    const ok = await jouer(son, { cle, duree, surProgres: (p) => anneau.style.setProperty("--p", String(p)), surFin: (x) => { fin(); surFin?.(x); } });
    if (!ok && lecture?.cle !== cle) fin();
  });
  return b;
}

// ---------- le chat Twitch et la page OBS ----------
// le chat Twitch de la chaîne, lu comme un spectateur sans compte (« justinfan ») ; chaque message passe à la régie du jeu,
// qui n'en garde rien (le tournoi ne compte que « 1 » et « 2 », le blind test compare au titre, Devine le rang cherche un rang)
export function lireLigne(ligne) {
  const m = { tags: {}, prefixe: "", commande: "", params: [] };
  let i = 0;
  const deTag = (v) => v.replace(/\\(.)?/g, (_, c) => ({ s: " ", ":": ";", "\\": "\\", r: "\r", n: "\n" })[c] ?? (c || ""));
  if (ligne[0] === "@") {
    const fin = ligne.indexOf(" ");
    if (fin < 0) return m;
    for (const p of ligne.slice(1, fin).split(";")) { const e = p.indexOf("="); m.tags[e < 0 ? p : p.slice(0, e)] = e < 0 ? "" : deTag(p.slice(e + 1)); }
    i = fin + 1;
  }
  if (ligne[i] === ":") { const fin = ligne.indexOf(" ", i); if (fin < 0) return m; m.prefixe = ligne.slice(i + 1, fin); i = fin + 1; }
  const reste = ligne.slice(i);
  const deux = reste.indexOf(" :");
  const morceaux = (deux >= 0 ? reste.slice(0, deux) : reste).split(" ").filter(Boolean);
  m.commande = morceaux.shift() || "";
  m.params = morceaux;
  if (deux >= 0) m.params.push(reste.slice(deux + 2));
  return m;
}
const propreNom = (t) => String(t || "").normalize("NFC").replace(/[\u0000-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g, "").trim().slice(0, 25);
function creerChat({ surMessage, surEtat }) {
  let ws = null;
  let chaine = "";
  let essais = 0;
  let minuteur = null;
  let vu = 0;
  let branche = false;
  let messages = 0;
  const signaler = () => surEtat?.({ chaine, branche, messages });
  function debrancher() {
    const s = ws;
    ws = null;
    branche = false;
    if (s) { s.onopen = s.onmessage = s.onclose = s.onerror = null; try { s.close(); } catch { /* déjà fermée */ } }
  }
  function ouvrir() {
    clearTimeout(minuteur);
    if (ws || !chaine) return;
    let s = null;
    try { s = new WebSocket("wss://irc-ws.chat.twitch.tv:443"); } catch { s = null; }
    if (!s) { minuteur = setTimeout(ouvrir, 10_000); return; }
    ws = s;
    s.onopen = () => {
      vu = Date.now();
      s.send("CAP REQ :twitch.tv/tags twitch.tv/commands");
      s.send("PASS SCHMOOPIIE");
      s.send(`NICK justinfan${10_000 + Math.floor(Math.random() * 80_000)}`);
      s.send(`JOIN #${chaine}`);
    };
    s.onmessage = (e) => {
      vu = Date.now();
      for (const ligne of String(e.data).split("\r\n")) {
        if (!ligne) continue;
        const m = lireLigne(ligne);
        if (m.commande === "PING") { try { s.send(`PONG :${m.params[0] || "tmi.twitch.tv"}`); } catch { /* elle se ferme */ } }
        else if (m.commande === "RECONNECT") { debrancher(); minuteur = setTimeout(ouvrir, 500); signaler(); }
        else if (m.commande === "JOIN") { branche = true; essais = 0; signaler(); }
        else if (m.commande === "PRIVMSG" && String(m.params[0] || "").toLowerCase() === `#${chaine}`) {
          if (m.tags["source-room-id"] && m.tags["room-id"] && m.tags["source-room-id"] !== m.tags["room-id"]) continue; // un chat partagé
          messages++;
          let texte = String(m.params[1] || "");
          if (texte.startsWith("\u0001ACTION ")) texte = texte.slice(8).replace(/\u0001$/, ""); // un « /me »
          texte = texte.trim();
          const login = m.prefixe.split("!")[0];
          const id = m.tags["user-id"] || login;
          const streameur = /(^|,)broadcaster\//.test(m.tags.badges || "") || Boolean(m.tags["user-id"] && m.tags["user-id"] === m.tags["room-id"]);
          // (le pseudo en minuscules et la couleur de son pseudo : pour L'Île sans retour, qui débarque chacun avec sa couleur)
          const couleur = /^#[0-9a-f]{6}$/i.test(m.tags.color || "") ? m.tags.color : "";
          if (id && texte) surMessage?.({ id, nom: propreNom(m.tags["display-name"]) || propreNom(login), login: String(login || "").toLowerCase().slice(0, 25), couleur, texte: texte.slice(0, 300), streameur });
          if (messages % 10 === 1) signaler();
        }
      }
    };
    s.onclose = () => {
      if (ws !== s) return;
      debrancher();
      signaler();
      essais++;
      minuteur = setTimeout(ouvrir, Math.min(30_000, 1_000 * 2 ** Math.min(essais, 5)));
    };
  }
  const veille = setInterval(() => { if (ws && ws.readyState === 1 && Date.now() - vu > 360_000) { debrancher(); ouvrir(); } }, 30_000);
  return {
    brancher(c) { chaine = String(c || "").toLowerCase().replace(/^[#@]/, "").replace(/[^a-z0-9_]/g, "").slice(0, 25); debrancher(); messages = 0; ouvrir(); signaler(); },
    debrancher() { chaine = ""; clearTimeout(minuteur); debrancher(); signaler(); },
    fermer() { chaine = ""; clearTimeout(minuteur); clearInterval(veille); debrancher(); },
    etat: () => ({ chaine, branche, messages }),
  };
}
// le relais vers la page OBS : le serveur en direct du bot (chemin /sons), avec le code de la régie
function creerRelais({ code, surPages, surEtat }) {
  let ws = null;
  let adresse = "";
  let essais = 0;
  let minuteur = null;
  let branche = false;
  let dernier = null;
  let fini = false;
  let vu = 0;
  const signaler = () => surEtat?.({ adresse: Boolean(adresse), branche });
  function debrancher() {
    const s = ws;
    ws = null;
    branche = false;
    if (s) { s.onopen = s.onmessage = s.onclose = s.onerror = null; try { s.close(); } catch { /* déjà fermée */ } }
  }
  async function ouvrir() {
    clearTimeout(minuteur);
    if (ws || fini) return;
    if (!adresse) {
      const d = await lire("/api/public");
      const x = d?.sons?.adresse;
      adresse = typeof x === "string" && /^wss:\/\/[a-z0-9.-]+(:\d{1,5})?\/sons$/i.test(x) ? x : "";
      signaler();
      if (!adresse) { minuteur = setTimeout(ouvrir, 20_000); return; }
    }
    let s = null;
    try { s = new WebSocket(adresse); } catch { s = null; }
    if (!s) { minuteur = setTimeout(ouvrir, 15_000); return; }
    ws = s;
    s.onopen = () => {
      vu = Date.now();
      s.send(JSON.stringify({ k: "bonjour", role: "regie", code }));
      branche = true;
      essais = 0;
      if (dernier) s.send(JSON.stringify({ k: "etat", e: dernier }));
      signaler();
    };
    s.onmessage = (e) => {
      vu = Date.now();
      let m = null;
      try { m = JSON.parse(e.data); } catch { return; }
      if (m?.k === "pages") surPages?.(Number(m.n) || 0);
    };
    s.onclose = (e) => {
      if (ws !== s) return;
      debrancher();
      signaler();
      if (e?.code === 4001) { fini = true; surEtat?.({ adresse: true, branche: false, remplacee: true }); return; } // la régie a été rouverte ailleurs
      essais++;
      minuteur = setTimeout(ouvrir, Math.min(30_000, 1_500 * 2 ** Math.min(essais, 5)));
    };
  }
  const ping = setInterval(() => {
    if (!ws || ws.readyState !== 1) return;
    if (Date.now() - vu > 50_000) { debrancher(); ouvrir(); return; }
    try { ws.send(JSON.stringify({ k: "p", c: Date.now() })); } catch { /* elle se ferme */ }
  }, 15_000);
  ouvrir();
  const envoyer = (m) => { if (ws?.readyState === 1) { try { ws.send(JSON.stringify(m)); } catch { /* elle se ferme */ } } };
  return {
    etat(e) { dernier = e; envoyer({ k: "etat", e }); },
    votes(v) { if (dernier) dernier = { ...dernier, votes: v }; envoyer({ k: "votes", v }); },
    fermer() { fini = true; clearInterval(ping); clearTimeout(minuteur); debrancher(); },
  };
}
// le code de la régie : le même d'un live à l'autre (le lien OBS ne change pas), sauf si le streameur en demande un autre
export function codeRegie(nouveau = false) {
  let c = relire("jl-code");
  if (nouveau || !/^[A-Za-z0-9]{16,32}$/.test(c || "")) {
    const a = new Uint8Array(16);
    crypto.getRandomValues(a);
    c = [...a].map((x) => "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789"[x % 57]).join("");
    garder("jl-code", c);
  }
  return c;
}

// ---------- le direct d'une régie : son chat Twitch et sa page OBS, avec leurs deux blocs de réglages ----------
// Une seule régie à la fois sur la page : en ouvrir une (un autre jeu) ferme celle d'avant, qui le sait par « surQuitter ».
// La fin d'une partie (l'écran « fini » : le podium du blind test, le champion du tournoi) reste FIN_OBS dans OBS, puis
// la page OBS se vide toute seule : rien ne traîne sur le live. La régie, elle, garde l'écran de fin.
export const FIN_OBS = 20_000;
const finObs = () => Number(window.__finObs) || FIN_OBS; // (les essais raccourcissent l'attente)
let directEnCours = null;
export function ouvrirDirect({ surMessage, surQuitter = null }) {
  if (directEnCours) directEnCours.fermer({ remplace: true });
  let code = codeRegie();
  const S = { pages: 0, relais: null, remplacee: false, ferme: false };
  const statutChat = el("span", { class: "jl-statut" });
  const statutObs = el("span", { class: "jl-statut" });
  const champChaine = el("input", { class: "jl-champ", placeholder: "ta_chaine_twitch", value: relire("jl-chaine") || "", "aria-label": "Le nom de ta chaîne Twitch", autocomplete: "off", spellcheck: "false" });
  const lienObs = el("input", { class: "jl-champ jl-lien-obs", readonly: true, "aria-label": "Le lien de ta page OBS" });
  const majLienObs = () => { lienObs.value = `${location.origin}/obs?sons=${code}`; };
  majLienObs();
  const chat = creerChat({ surMessage: (x) => { if (!S.ferme) surMessage?.(x); }, surEtat: () => majStatut() });
  let relais = null;
  let dernier = null;
  // la page OBS vidée après l'écran de fin (« vide »), et quand elle le sera (« finA »)
  let vide = false;
  let finA = 0;
  let finMinuteur = null;
  const lignesFin = new Set();
  function majFin() { for (const l of lignesFin) { if (l.isConnected) l.maj(); else lignesFin.delete(l); } }
  function viderObs() {
    clearTimeout(finMinuteur);
    finMinuteur = null;
    finA = 0;
    if (S.ferme) return;
    vide = true;
    relais?.etat(null);
    majFin();
  }
  function prevoirFin(ms) {
    clearTimeout(finMinuteur);
    finA = Date.now() + ms;
    finMinuteur = setTimeout(viderObs, ms);
    majFin();
  }
  const ticFin = setInterval(() => { if (finA) majFin(); }, 1000);
  function majStatut() {
    const c = chat.etat();
    statutChat.className = `jl-statut ${c.branche ? "ok" : c.chaine ? "attente" : ""}`;
    statutChat.textContent = !c.chaine ? "Tape le nom de ta chaîne Twitch" : c.branche ? `Chat de #${c.chaine} branché${c.messages ? ` · ${pluriel(c.messages, "message")} vus` : ""}` : `Connexion au chat de #${c.chaine}…`;
    statutObs.className = `jl-statut ${S.pages ? "ok" : ""}`;
    statutObs.textContent = S.remplacee ? "Régie ouverte ailleurs : c'est l'autre qui commande l'écran OBS." : !S.relais ? "Branchement au bot…" : !S.relais.adresse ? "Le bot ne propose pas encore l'écran OBS" : S.pages ? `${pluriel(S.pages, "page OBS branchée", "pages OBS branchées")}` : S.relais.branche ? "Aucune page OBS branchée (mets le lien dans OBS)" : "Connexion au bot…";
  }
  function brancherChat() {
    const c = champChaine.value.trim();
    garder("jl-chaine", c);
    if (c) chat.brancher(c); else chat.debrancher();
  }
  champChaine.addEventListener("change", brancherChat);
  champChaine.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); brancherChat(); } });
  function brancherRelais() {
    S.relais = { adresse: true, branche: false };
    S.remplacee = false;
    relais = creerRelais({
      code,
      surPages: (p) => { S.pages = p; majStatut(); },
      surEtat: (x) => { S.relais = x; if (x.remplacee) S.remplacee = true; majStatut(); },
    });
    if (dernier && !vide) relais.etat(dernier);
  }
  const blocChat = el("section", { class: "carte jl-rg-bloc" },
    el("h3", { text: "1. Ton chat Twitch" }),
    el("div", { class: "jl-ligne-champ" }, el("span", { class: "jl-diese", "aria-hidden": "true", text: "#" }), champChaine, el("button", { type: "button", class: "btn btn-contour btn-petit", onclick: brancherChat, text: "Brancher" })),
    statutChat);
  const blocObs = el("section", { class: "carte jl-rg-bloc" },
    el("h3", { text: "2. L'écran dans OBS" }),
    el("p", { class: "jl-sous", text: "Une source « Navigateur » en 1920 × 1080 avec ce lien. C'est le même pour tous les jeux, d'un live à l'autre." }),
    el("div", { class: "jl-ligne-champ" }, lienObs, el("button", { type: "button", class: "btn btn-contour btn-petit", onclick: async () => { try { await navigator.clipboard.writeText(lienObs.value); toast("Lien OBS copié."); } catch { lienObs.select(); } }, text: "Copier" })),
    statutObs,
    el("button", { type: "button", class: "jl-lien", onclick: () => { if (!window.confirm("Un nouveau lien OBS ? L'ancien ne marchera plus : il faudra le changer dans OBS.")) return; code = codeRegie(true); majLienObs(); relais?.fermer(); brancherRelais(); }, text: "Changer de lien" }));
  const D = {
    blocChat,
    blocObs,
    chaine: () => chat.etat().chaine,
    // l'écran à montrer dans OBS (le même que l'aperçu de la régie) ; l'écran de fin s'efface d'OBS au bout de FIN_OBS
    envoyer(e) {
      dernier = e;
      if (e?.phase === "fini") { if (!vide && !finA) prevoirFin(finObs()); }
      else { clearTimeout(finMinuteur); finMinuteur = null; finA = 0; vide = false; }
      if (!vide) relais?.etat(e);
    },
    // pour la régie, sous l'écran de fin : « dans OBS, il s'efface dans 12 s » (l'effacer maintenant), puis « le remontrer »
    blocFin() {
      const texte = el("span", {});
      const bouton = el("button", { type: "button", class: "jl-lien" });
      const bloc = el("p", { class: "jl-fin-obs", "aria-live": "polite" }, texte, " ", bouton);
      bloc.maj = () => {
        if (vide) {
          texte.textContent = "L'écran de fin n'est plus dans OBS (ton live est propre).";
          bouton.textContent = `Le remontrer ${Math.round(finObs() / 1000)} s`;
          bouton.onclick = () => { if (S.ferme) return; vide = false; if (dernier) relais?.etat(dernier); prevoirFin(finObs()); };
        } else if (finA) {
          texte.textContent = `Dans OBS, l'écran de fin s'efface tout seul dans ${Math.max(0, Math.ceil((finA - Date.now()) / 1000))} s.`;
          bouton.textContent = "L'effacer maintenant";
          bouton.onclick = viderObs;
        } else {
          texte.textContent = "";
          bouton.textContent = "";
        }
        bouton.hidden = !bouton.textContent;
      };
      lignesFin.add(bloc);
      bloc.maj();
      return bloc;
    },
    obsVide: () => vide,
    votes(v) { if (dernier) dernier = { ...dernier, votes: v }; relais?.votes(v); },
    fermer({ remplace = false } = {}) {
      if (S.ferme) return;
      S.ferme = true;
      clearTimeout(finMinuteur);
      clearInterval(ticFin);
      lignesFin.clear();
      if (directEnCours === D) directEnCours = null;
      chat.fermer();
      const r = relais;
      if (!remplace) r?.etat(null); // remplacée : la régie suivante envoie tout de suite son écran
      setTimeout(() => r?.fermer(), remplace ? 0 : 300);
      if (remplace) surQuitter?.();
    },
  };
  directEnCours = D;
  brancherRelais();
  if (champChaine.value.trim()) brancherChat();
  majStatut();
  return D;
}
