// L'ONGLET « JEU LIVE » (la page /jeu-live) : des jeux pour les lives, pour tous les streameurs. Le premier : le TOURNOI DE SONS.
//   · Jouer : 8, 16, 32 ou 64 sons, deux par deux, on écoute les deux sons (dans le lecteur de Spotify) et on garde son
//     préféré jusqu'au champion. Connecté avec Discord, sa partie compte dans le « classement du peuple » du tournoi.
//   · Créer : les membres du Discord Barhaw (un lien Spotify : un son, un album, une playlist ; ou la recherche par nom,
//     si le site a ses clés Spotify).
//   · En live (n'importe quel streameur) : la régie. La page lit elle-même le chat Twitch de sa chaîne (comme un spectateur,
//     sans compte : 1 ou 2 pour voter, une voix par personne et par duel, rien n'est gardé), fait tourner le tournoi, joue les
//     sons (le lecteur Spotify de son navigateur, donc sa capture audio), et envoie l'écran à sa page OBS (/obs?sons=<code>)
//     par le bot.
//   · Le VS du jour : le duel du jour sur le Discord, avec ses deux sons à écouter ici.
// Rien n'est enregistré dans le navigateur sauf des réglages de confort (chaîne, code OBS, brouillon, où en est la régie).

import { creerEcran, pochette } from "/js/sons-ecran.js";

// ---------- petits outils ----------
const $ = (id) => document.getElementById(id);
function el(tag, attrs = {}, ...enfants) {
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
const vider = (e, ...enfants) => { e.replaceChildren(...enfants.flat().filter(Boolean)); return e; };
const nombre = (n) => (Number(n) || 0).toLocaleString("fr-FR");
const pluriel = (n, mot, pl = `${mot}s`) => `${nombre(n)} ${n > 1 ? pl : mot}`;
const lienSur = (u) => (/^https:\/\/[^\s<>"]+$/i.test(String(u || "")) ? String(u) : "");
const garder = (cle, v) => { try { if (v === null) localStorage.removeItem(cle); else localStorage.setItem(cle, typeof v === "string" ? v : JSON.stringify(v)); } catch { /* navigation privée */ } };
const relire = (cle, json = false) => { try { const v = localStorage.getItem(cle); return json ? JSON.parse(v || "null") : v; } catch { return null; } };
const reduit = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
function delai(ms) { return new Promise((ok) => setTimeout(ok, ms)); }
function avecDelai(ms) {
  const c = new AbortController();
  const t = setTimeout(() => c.abort(), ms);
  return { signal: c.signal, fini: () => clearTimeout(t) };
}
const ilYaOuDans = (t) => {
  const m = Math.round((Number(t) - Date.now()) / 60_000);
  if (Math.abs(m) < 1) return "maintenant";
  const txt = Math.abs(m) < 60 ? `${Math.abs(m)} min` : `${Math.round(Math.abs(m) / 60)} h`;
  return m > 0 ? `dans ${txt}` : `il y a ${txt}`;
};

// ---------- le tableau du tournoi (le même calcul que le bot, lib/tournoi-sons.js) ----------
const TAILLES = [8, 16, 32, 64];
const ALPHABET = "0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ-_";
const debutTour = (n, r) => n - n / 2 ** r;
const nbTours = (n) => Math.round(Math.log2(n));
function tourDe(n, k) { let r = 0; while (r < nbTours(n) - 1 && k >= debutTour(n, r + 1)) r++; return r; }
function participants(n, g, k) {
  const r = tourDe(n, k);
  const i = k - debutTour(n, r);
  if (r === 0) return [2 * i, 2 * i + 1];
  const avant = debutTour(n, r - 1);
  return [g[avant + 2 * i], g[avant + 2 * i + 1]];
}
const NOMS_TOURS = { 2: "Finale", 4: "Demi-finales", 8: "Quarts de finale", 16: "Huitièmes de finale", 32: "Seizièmes de finale", 64: "Trente-deuxièmes de finale" };
const nomTour = (n, r) => NOMS_TOURS[n / 2 ** r] || "Tour";
function ouEnEst(n, k) { const r = tourDe(n, k); return { r, tour: nomTour(n, r), duel: k - debutTour(n, r) + 1, duels: n / 2 ** (r + 1), finale: k === n - 2 }; }
const encoder = (g) => g.map((x) => ALPHABET[x]).join("");
function decoder(code, n) {
  if (typeof code !== "string" || !TAILLES.includes(n) || code.length !== n - 1) return null;
  const g = [...code].map((c) => ALPHABET.indexOf(c));
  if (g.some((x) => x < 0 || x >= n)) return null;
  for (let k = 0; k < g.length; k++) { const [a, b] = participants(n, g, k); if (g[k] !== a && g[k] !== b) return null; }
  return g;
}
const melanger = (liste) => { const l = [...liste]; for (let i = l.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [l[i], l[j]] = [l[j], l[i]]; } return l; };

// ---------- les demandes au site ----------
async function lire(url) {
  const d = avecDelai(12_000);
  try {
    const r = await fetch(url, { headers: { Accept: "application/json" }, signal: d.signal });
    const j = await r.json().catch(() => ({}));
    return r.ok ? j : { erreur: j.erreur || "reseau", texte: j.texte || "Le site ne répond pas, réessaie." };
  } catch { return { erreur: "reseau", texte: "Impossible de joindre le site. Vérifie ta connexion." }; } finally { d.fini(); }
}
async function agir(action, extra = {}) {
  const d = avecDelai(15_000);
  try {
    const r = await fetch("/api/sons", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action, ...extra }), signal: d.signal });
    const j = await r.json().catch(() => ({}));
    if (r.status === 401 && action !== "jouee") { moi = { connecte: false }; infos = null; rendreCompte(); }
    return j;
  } catch { return { erreur: "reseau", texte: "Impossible de joindre le bot. Vérifie ta connexion." }; } finally { d.fini(); }
}
const CONNEXION = "/api/auth/login?retour=jeu-live";

// ---------- l'état de la page ----------
let moi = null; // { connecte, nom, avatar }
let infos = null; // ce que le bot dit du membre : { proprio, miens, resultats, restants, caches, vs }
let pasMembre = false; // connecté, mais pas sur le Discord Barhaw
let liste = null; // { tournois, vs, adresse }
const tournois = new Map(); // id → le tournoi complet (sons, classement)
const app = () => $("jl-app");

function toast(texte, erreur = false) {
  const z = $("jl-toast");
  if (!z) return;
  vider(z, el("p", { class: erreur ? "erreur" : "", text: texte }));
  z.hidden = false;
  clearTimeout(toast.t);
  toast.t = setTimeout(() => { z.hidden = true; }, 4200);
}

// ---------- le compte (connexion Discord) ----------
function rendreCompte() {
  const z = $("compte");
  if (!z) return;
  if (moi?.connecte) {
    vider(z,
      el("img", { src: lienSur(moi.avatar) || "/img/chopper-visage.jpg", alt: "", width: 32, height: 32 }),
      el("span", { class: "nom-compte", text: moi.nom }),
      el("a", { class: "sortir", href: "/api/auth/logout", text: "Sortir" }));
  } else vider(z, el("a", { class: "btn btn-contour btn-petit", href: CONNEXION, text: "Connexion" }));
}
async function chargerMoi() {
  moi = await lire("/api/moi");
  if (!moi || moi.erreur) moi = { connecte: false };
  rendreCompte();
  if (moi.connecte) {
    const r = await agir("moi");
    infos = r.ok ? r : null;
    pasMembre = r.erreur === "pas-membre";
  }
}

// ---------- le lecteur : celui de Spotify, en bas de l'écran, un son à la fois ----------
// C'est le lecteur officiel de Spotify (son « API iFrame ») : la page lui dit quoi jouer et suit où il en est. Sans compte
// Spotify dans ce navigateur, il joue un extrait de 30 s ; connecté à Spotify, souvent le son entier (c'est Spotify qui
// décide). Le volume se règle dans le navigateur ou l'ordinateur : le lecteur de Spotify n'en propose pas.
const uriDe = (son) => `spotify:track:${son.sp}`;
const lecteur = { ctrl: null, uri: "", boite: null, aide: null, promesse: null, enPause: true, rangement: null };
let lecture = null; // { cle, son, duree, surFin, surProgres, debut, demarre, saute, garde, secours, t0 }
function chargerApiSpotify() {
  if (chargerApiSpotify.p) return chargerApiSpotify.p;
  chargerApiSpotify.p = new Promise((ok, ko) => {
    const trop = setTimeout(() => ko(new Error("lent")), 15_000);
    window.onSpotifyIframeApiReady = (api) => { clearTimeout(trop); ok(api); };
    const s = document.createElement("script");
    s.src = "https://open.spotify.com/embed/iframe-api/v1";
    s.async = true;
    s.onerror = () => { clearTimeout(trop); s.remove(); ko(new Error("bloqué")); };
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
function fermerLecteur() { arreter(); montrerLecteur(false); }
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
function arreter() {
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
// joue un son ; « duree » : s'arrête tout seul au bout de tant de secondes
async function jouer(son, { cle, duree = 0, surFin = null, surProgres = null } = {}) {
  if (lecture?.cle === cle) { arreter(); return false; }
  arreter();
  if (!/^[0-9A-Za-z]{22}$/.test(String(son?.sp || ""))) { surFin?.(false); return false; }
  const l = { cle, son, duree, surFin, surProgres, debut: 0, demarre: false, saute: !duree, garde: null, secours: null, t0: performance.now() };
  lecture = l;
  const uri = uriDe(son);
  let ctrl = null;
  try { ctrl = await controleur(uri); } catch {
    if (lecture === l) { lecture = null; surFin?.(false); }
    toast("Le lecteur Spotify ne se charge pas : vérifie ta connexion (ou un bloqueur de pubs qui bloquerait Spotify).", true);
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
function boutonEcoute(son, cle, { petit = false, duree = 0, surDebut = null, surFin = null } = {}) {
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

// ---------- les morceaux communs ----------
function mosaique(t, classe = "") {
  const p = (t.pochettes || (t.sons || []).slice(0, 4).map((s) => s.i)).slice(0, 4);
  return el("div", { class: `jl-mosaique ${classe}`, "aria-hidden": "true" }, [0, 1, 2, 3].map((i) => {
    const u = pochette(p[i], 250);
    return u ? el("img", { src: u, alt: "", loading: "lazy", decoding: "async", referrerpolicy: "no-referrer" }) : el("span", { text: "♪" });
  }));
}
function imageSon(s, taille = 250, classe = "jl-pochette") {
  const u = pochette(s?.i, taille);
  return u ? el("img", { class: classe, src: u, alt: "", loading: "lazy", decoding: "async", referrerpolicy: "no-referrer" }) : el("span", { class: `${classe} vide`, "aria-hidden": "true", text: "♪" });
}
function titre(texte, sous = "") {
  return el("div", { class: "jl-titre-vue" }, el("h2", { text: texte }), sous ? el("p", { class: "jl-sous", text: sous }) : null);
}
const boutonRetour = (texte = "← Tous les tournois", href = "/jeu-live") => el("a", { class: "jl-retour", href, onclick: (e) => { e.preventDefault(); aller(href); } , text: texte });

// ---------- la navigation (dans l'adresse : ?t=, ?jouer=1, ?r=, ?creer=1, ?live=, ?vs=1) ----------
function aller(href, remplacer = false) {
  arreter();
  if (remplacer) history.replaceState(null, "", href); else history.pushState(null, "", href);
  rendre();
  if (!remplacer) $("jl-sons")?.scrollIntoView({ behavior: reduit ? "auto" : "smooth", block: "start" });
}
window.addEventListener("popstate", () => { arreter(); rendre(); });
let regieActive = null;
async function rendre() {
  const p = new URLSearchParams(location.search);
  if (regieActive && !p.get("live")) { regieActive.quitter(); regieActive = null; }
  if (p.get("live")) return vueRegie(p.get("live"));
  if (p.get("creer")) return vueCreer();
  if (p.get("t")) {
    if (p.get("r")) return vuePartage(p.get("t"), p.get("r"));
    if (p.get("jouer")) return vuePartie(p.get("t"));
    return vueTournoi(p.get("t"));
  }
  return vueAccueil(p.get("vs") === "1");
}

async function chargerListe(force = false) {
  if (liste && !force) return liste;
  const r = await lire("/api/sons");
  liste = r && !r.erreur ? r : { tournois: [], horsLigne: true };
  return liste;
}
async function chargerTournoi(id, force = false) {
  if (tournois.has(id) && !force) return tournois.get(id);
  const r = await lire(`/api/sons?t=${encodeURIComponent(id)}`);
  if (r?.erreur || !Array.isArray(r?.sons)) return null;
  tournois.set(id, r);
  return r;
}
const attente = (texte = "Chargement…") => vider(app(), el("p", { class: "jl-attente", text: texte }));

// =====================================================================================================================
// L'ACCUEIL DU JEU : le VS du jour, la liste des tournois
// =====================================================================================================================
let filtre = { texte: "", tri: "populaires", taille: 0 };
async function vueAccueil(versVs = false) {
  if (!liste) attente();
  await chargerListe();
  const z = app();
  const vs = carteVs(liste.vs);
  const recherche = el("input", { type: "search", class: "jl-champ", placeholder: "Chercher un tournoi, un artiste…", value: filtre.texte, "aria-label": "Chercher un tournoi" });
  const grille = el("div", { class: "jl-grille" });
  const onglets = el("div", { class: "onglets jl-onglets", role: "tablist", "aria-label": "Trier les tournois" },
    [["populaires", "Populaires"], ["nouveaux", "Nouveaux"], ...(moi?.connecte ? [["miens", "Mes tournois"]] : [])].map(([id, nom]) =>
      el("button", { type: "button", class: `onglet${filtre.tri === id ? " actif" : ""}`, role: "tab", "aria-selected": String(filtre.tri === id), onclick: () => { filtre.tri = id; vueAccueil(); }, text: nom })));
  const tailles = el("div", { class: "onglets jl-onglets", "aria-label": "Nombre de sons" },
    [[0, "Tous"], ...TAILLES.map((n) => [n, String(n)])].map(([n, nom]) =>
      el("button", { type: "button", class: `onglet${filtre.taille === n ? " actif" : ""}`, onclick: () => { filtre.taille = n; vueAccueil(); }, text: nom })));
  function remplir() {
    const q = filtre.texte.trim().toLowerCase();
    let l = (liste.tournois || []).filter((t) => (!filtre.taille || t.n === filtre.taille)
      && (!q || [t.nom, t.desc, t.auteur, ...(t.artistes || [])].some((x) => String(x || "").toLowerCase().includes(q))));
    if (filtre.tri === "nouveaux") l = [...l].sort((a, b) => b.cree - a.cree);
    if (filtre.tri === "miens") l = l.filter((t) => infos?.miens?.includes(t.id));
    vider(grille, l.length ? l.map(carteTournoi) : el("p", { class: "jl-vide", text: liste.horsLigne ? "Le bot ne répond pas pour l'instant : les tournois reviennent dans un moment." : filtre.tri === "miens" ? "Tu n'as pas encore créé de tournoi." : q ? "Aucun tournoi ne correspond." : "Aucun tournoi pour l'instant : crée le premier !" }));
  }
  recherche.addEventListener("input", () => { filtre.texte = recherche.value; remplir(); });
  remplir();
  vider(z,
    vs,
    el("div", { class: "jl-barre" },
      el("div", { class: "jl-barre-gauche" }, recherche, onglets, tailles),
      el("a", { class: "btn btn-plein btn-petit", href: "/jeu-live?creer=1", onclick: (e) => { e.preventDefault(); aller("/jeu-live?creer=1"); }, text: "+ Créer un tournoi" })),
    grille,
    infos?.proprio && infos.caches?.length ? el("details", { class: "jl-caches" }, el("summary", { text: `Tournois cachés (${infos.caches.length}) : toi seul les vois` }), el("div", { class: "jl-grille" }, infos.caches.map((t) => carteTournoi(t, true)))) : null);
  if (versVs && vs) setTimeout(() => { vs.scrollIntoView({ behavior: reduit ? "auto" : "smooth", block: "center" }); vs.classList.add("eclaire"); }, 200);
}

function carteTournoi(t, cache = false) {
  const href = `/jeu-live?t=${encodeURIComponent(t.id)}`;
  return el("article", { class: `carte survol jl-carte${t.vedette ? " vedette" : ""}${cache ? " cachee" : ""}` },
    el("a", { class: "jl-carte-lien", href, onclick: (e) => { e.preventDefault(); aller(href); }, "aria-label": `Ouvrir le tournoi « ${t.nom} »` }),
    mosaique(t),
    el("div", { class: "jl-carte-corps" },
      el("div", { class: "jl-carte-haut" }, el("span", { class: "jl-taille", text: `${t.n} sons` }), t.vedette ? el("span", { class: "jl-vedette", text: "★ À l'affiche" }) : null),
      el("h3", { text: t.nom }),
      t.artistes?.length ? el("p", { class: "jl-artistes", text: t.artistes.slice(0, 4).join(" · ") }) : null,
      el("p", { class: "jl-meta", text: [t.auteur ? `par ${t.auteur}` : "", pluriel(t.jouees || 0, "partie"), t.votants ? `${pluriel(t.votants, "membre")} au classement` : ""].filter(Boolean).join(" · ") })),
    el("div", { class: "jl-carte-actions" },
      el("a", { class: "btn btn-plein btn-petit", href: `${href}&jouer=1`, onclick: (e) => { e.preventDefault(); aller(`${href}&jouer=1`); }, text: "▶ Jouer" }),
      el("a", { class: "btn btn-contour btn-petit", href: `/jeu-live?live=${encodeURIComponent(t.id)}`, onclick: (e) => { e.preventDefault(); aller(`/jeu-live?live=${encodeURIComponent(t.id)}`); }, text: "En live" })));
}

// le VS du jour du Discord : les deux sons à écouter, le lien vers le sondage
function carteVs(vs) {
  if (!vs?.tournoi) return null;
  if (vs.champion) {
    return el("section", { class: "carte jl-vs", id: "jl-vs", "aria-label": "Le VS du jour du Discord" },
      el("p", { class: "surtitre", text: "VS du jour · Discord" }),
      el("div", { class: "jl-vs-champion" }, imageSon(vs.champion, 250), el("div", {}, el("b", { text: "Champion du VS du jour" }), el("p", { text: `« ${vs.champion.t} »${vs.champion.a ? ` de ${vs.champion.a}` : ""} a gagné le tournoi « ${vs.tournoi.nom} ».` }), el("p", { class: "jl-sous", text: "Un nouveau tournoi commence bientôt sur le Discord." }))));
  }
  if (!vs.a || !vs.b) return null;
  const cote = (s, cle, rond) => el("div", { class: `jl-vs-son ${cle}` },
    el("div", { class: "jl-vs-image" }, imageSon(s, 250), boutonEcoute(s, `vs-${cle}-${s.sp}`)),
    el("div", { class: "jl-vs-textes" }, el("span", { class: "jl-vs-rond", "aria-hidden": "true", text: rond }), el("b", { text: s.t }), el("span", { text: s.a })));
  const sondage = vs.sondage;
  return el("section", { class: "carte jl-vs", id: "jl-vs", "aria-label": "Le VS du jour du Discord" },
    el("div", { class: "jl-vs-tete" },
      el("p", { class: "surtitre", text: "VS du jour · Discord" }),
      el("p", { class: "jl-vs-info", text: `${vs.finale ? "La finale" : `${vs.tour}, duel ${vs.duel}/${vs.duels}`} du tournoi « ${vs.tournoi.nom} »` })),
    el("div", { class: "jl-vs-duel" }, cote(vs.a, "a", "🔴"), el("span", { class: "jl-vs-vs", "aria-hidden": "true", text: "VS" }), cote(vs.b, "b", "🔵")),
    el("div", { class: "jl-vs-pied" },
      el("p", { text: sondage ? (Number(sondage.fin) > Date.now() ? `Le sondage est sur le Discord : résultat ${ilYaOuDans(sondage.fin)}.` : "Le sondage vient de se fermer : le résultat arrive sur le Discord.") : Number(vs.prochain) > Date.now() ? `Le prochain duel part sur le Discord ${ilYaOuDans(vs.prochain)}.` : "Le duel part bientôt sur le Discord." }),
      lienSur(sondage?.lien) ? el("a", { class: "btn btn-plein btn-petit", href: sondage.lien, target: "_blank", rel: "noopener", text: "Voter sur Discord" }) : el("a", { class: "btn btn-contour btn-petit", href: "/#discord", text: "Rejoindre le Discord" })),
    vs.dernier ? el("p", { class: "jl-vs-hier", text: vs.dernier.egalite ? `Hier : égalité, le tirage au sort a gardé « ${vs.dernier.gagnant} ».` : `Hier : « ${vs.dernier.gagnant} » a battu « ${vs.dernier.perdant} » (${Math.max(...vs.dernier.votes)} votes contre ${Math.min(...vs.dernier.votes)}).` }) : null);
}

// =====================================================================================================================
// LA FICHE D'UN TOURNOI : jouer, lancer en live, le classement du peuple, les sons
// =====================================================================================================================
async function vueTournoi(id) {
  attente();
  const t = await chargerTournoi(id, true);
  if (!t) { vider(app(), boutonRetour(), el("p", { class: "jl-vide", text: "Ce tournoi n'existe pas (ou plus)." })); return; }
  const chef = Boolean(infos?.proprio);
  const auteur = Boolean(infos?.miens?.includes(t.id));
  const monCode = infos?.resultats?.[t.id];
  const href = `/jeu-live?t=${encodeURIComponent(t.id)}`;
  const outils = [];
  if (chef) {
    outils.push(el("button", { type: "button", class: "btn btn-contour btn-petit", onclick: () => choisirVs(t), text: "🗳️ VS du jour" }));
    outils.push(el("button", { type: "button", class: "btn btn-contour btn-petit", onclick: async () => { const r = await agir("vedette", { tournoi: t.id, oui: !t.vedette }); if (r.ok) { liste = null; toast(t.vedette ? "Il n'est plus à l'affiche." : "Il est à l'affiche."); vueTournoi(t.id); } else toast(r.texte || "Raté.", true); }, text: t.vedette ? "Retirer de l'affiche" : "★ Mettre à l'affiche" }));
    outils.push(el("button", { type: "button", class: "btn btn-contour btn-petit", onclick: async () => { const r = await agir("masquer", { tournoi: t.id, oui: true }); if (r.ok) { liste = null; await chargerMoi(); toast("Tournoi caché."); aller("/jeu-live"); } else toast(r.texte || "Raté.", true); }, text: "Cacher" }));
  }
  if (chef || auteur) {
    outils.push(el("button", { type: "button", class: "btn btn-contour btn-petit jl-danger", onclick: async () => {
      if (!window.confirm(`Retirer le tournoi « ${t.nom} » ? Il disparaît pour tout le monde, avec son classement.`)) return;
      const r = await agir("supprimer", { tournoi: t.id });
      if (r.ok) { liste = null; tournois.delete(t.id); await chargerMoi(); toast("Tournoi retiré."); aller("/jeu-live"); } else toast(r.texte || "Raté.", true);
    }, text: "Retirer" }));
  }
  const c = t.classement || [];
  const top = c.filter((x) => x.d > 0).slice(0, 20);
  vider(app(),
    boutonRetour(),
    el("div", { class: "carte jl-fiche" },
      mosaique(t, "grand"),
      el("div", { class: "jl-fiche-texte" },
        el("p", { class: "jl-taille", text: `${t.n} sons · ${t.n - 1} duels` }),
        el("h2", { text: t.nom }),
        t.desc ? el("p", { class: "jl-sous", text: t.desc }) : null,
        el("p", { class: "jl-meta", text: [t.auteur ? `Créé par ${t.auteur}` : "", pluriel(t.jouees || 0, "partie jouée", "parties jouées"), pluriel(t.votants || 0, "membre au classement", "membres au classement")].filter(Boolean).join(" · ") }),
        el("div", { class: "jl-fiche-actions" },
          el("a", { class: "btn btn-plein", href: `${href}&jouer=1`, onclick: (e) => { e.preventDefault(); aller(`${href}&jouer=1`); }, text: "▶ Jouer" }),
          el("a", { class: "btn btn-contour", href: `/jeu-live?live=${encodeURIComponent(t.id)}`, onclick: (e) => { e.preventDefault(); aller(`/jeu-live?live=${encodeURIComponent(t.id)}`); }, text: "🎥 Lancer en live" }),
          monCode ? el("a", { class: "btn btn-contour", href: `${href}&r=${monCode}`, onclick: (e) => { e.preventDefault(); aller(`${href}&r=${monCode}`); }, text: "Ma dernière partie" }) : null),
        outils.length ? el("div", { class: "jl-outils" }, outils) : null)),
    el("div", { class: "jl-deux" },
      el("section", { class: "carte jl-classement", "aria-labelledby": "jl-classement-titre" },
        el("h3", { id: "jl-classement-titre", text: "Le classement du peuple" }),
        el("p", { class: "jl-sous", text: t.votants ? `D'après la dernière partie de ${pluriel(t.votants, "membre")} du Discord : d'abord les champions, puis les duels gagnés.` : "Personne n'a encore joué ce tournoi avec son compte Discord : ta partie peut ouvrir le classement." }),
        top.length ? el("ol", { class: "jl-podium" }, top.map((x, i) => {
          const s = t.sons[x.s];
          const taux = x.d ? Math.round((x.v / x.d) * 100) : 0;
          return el("li", { class: i < 3 ? `place-${i + 1}` : "" },
            el("span", { class: "jl-rang", text: String(i + 1) }),
            imageSon(s, 250, "jl-mini"),
            el("div", { class: "jl-ligne-texte" }, el("b", { text: s.t }), el("span", { text: s.a })),
            el("div", { class: "jl-stats" },
              x.c ? el("span", { class: "jl-couronnes", title: "Fois champion", text: `♛ ${x.c}` }) : null,
              el("span", { class: "jl-taux", title: "Duels gagnés" }, el("i", { style: `width:${taux}%` }), el("small", { text: `${taux} %` }))));
        })) : null,
        t.champions?.length ? el("p", { class: "jl-discord-champ", text: `🏆 Champion du VS du jour sur Discord : « ${t.sons[t.champions[t.champions.length - 1].s]?.t} »` }) : null),
      el("section", { class: "carte jl-liste-sons", "aria-labelledby": "jl-sons-titre" },
        el("h3", { id: "jl-sons-titre", text: `Les ${t.n} sons` }),
        el("ol", {}, t.sons.map((s, i) => el("li", {}, el("span", { class: "jl-rang", text: String(i + 1) }), imageSon(s, 250, "jl-mini"), el("div", { class: "jl-ligne-texte" }, el("b", { text: s.t }), el("span", { text: s.a })), boutonEcoute(s, `liste-${s.sp}`, { petit: true })))))));
}

async function choisirVs(t) {
  const vs = infos?.vs;
  let remplacer = false;
  if (vs?.tournoi && vs.tournoi.id !== t.id && !vs.champion && (vs.k > 0 || vs.sondage)) {
    remplacer = window.confirm(`Le VS du jour joue déjà « ${vs.tournoi.nom} » (duel ${vs.k + 1}/${vs.total}).\n\nOK : le remplacer tout de suite par « ${t.nom} ».\nAnnuler : mettre « ${t.nom} » juste après.`);
  }
  const r = await agir("vs-choisir", { tournoi: t.id, remplacer });
  if (!r.ok) { toast(r.texte || "Raté.", true); return; }
  toast(r.file ? `« ${t.nom} » passera après le tournoi en cours (n° ${r.file} dans la file).` : `« ${t.nom} » est le tournoi du VS du jour : le premier duel part à l'heure du VS (tout de suite si elle est passée).`);
  liste = null;
  await chargerMoi();
}

// =====================================================================================================================
// LA PARTIE (seul) : les duels, puis le champion
// =====================================================================================================================
let partie = null; // { t, g: [] }
async function vuePartie(id) {
  attente();
  const t = await chargerTournoi(id);
  if (!t) { vider(app(), boutonRetour(), el("p", { class: "jl-vide", text: "Ce tournoi n'existe pas (ou plus)." })); return; }
  if (!partie || partie.t.id !== t.id || partie.fini) partie = { t, g: [] };
  dessinerDuel();
}
function dessinerDuel() {
  const { t, g } = partie;
  const n = t.sons.length;
  const k = g.length;
  if (k >= n - 1) return finPartie();
  const [ia, ib] = participants(n, g, k);
  const a = t.sons[ia];
  const b = t.sons[ib];
  const ou = ouEnEst(n, k);
  const cote = (s, i, cle, touche) => el("div", { class: `jl-duel-cote ${cle}` },
    el("div", { class: "jl-duel-image" }, imageSon(s, 500, "jl-duel-pochette"), boutonEcoute(s, `duel-${k}-${cle}`)),
    el("div", { class: "jl-duel-textes" }, el("b", { text: s.t }), el("span", { text: s.a })),
    el("button", { type: "button", class: "btn btn-plein jl-garder", onclick: () => garderSon(i, cle), "aria-label": `Je garde « ${s.t} »` }, "Je garde", el("span", { class: "jl-long", text: " celui-là" }), el("kbd", { "aria-hidden": "true", text: touche })));
  const progres = Math.round((k / (n - 1)) * 100);
  vider(app(),
    el("div", { class: "jl-partie-haut" },
      boutonRetour("← Le tournoi", `/jeu-live?t=${encodeURIComponent(t.id)}`),
      el("div", { class: "jl-partie-info" }, el("b", { text: t.nom }), el("span", { text: ou.finale ? "FINALE" : `${ou.tour} · duel ${ou.duel}/${ou.duels}` })),
      el("span", { class: "jl-partie-cale", "aria-hidden": "true" })),
    el("div", { class: "jl-progres", role: "progressbar", "aria-valuemin": "0", "aria-valuemax": String(n - 1), "aria-valuenow": String(k), "aria-label": "Duels joués" }, el("i", { style: `width:${progres}%` })),
    el("div", { class: `jl-duel${ou.finale ? " finale" : ""}`, id: "jl-duel" },
      cote(a, ia, "a", "←"),
      el("div", { class: "jl-duel-vs", "aria-hidden": "true" }, el("span", { text: "VS" })),
      cote(b, ib, "b", "→")),
    el("div", { class: "jl-partie-bas" },
      k ? el("button", { type: "button", class: "jl-lien", onclick: () => { arreter(); partie.g.pop(); dessinerDuel(); }, text: "↶ Revenir au duel d'avant" }) : el("span"),
      el("p", { class: "jl-astuce", text: "Clavier : 1 et 2 pour écouter, ← et → pour garder." })));
}
function garderSon(i, cle) {
  if (!partie) return;
  arreter();
  const duel = $("jl-duel");
  duel?.classList.add(`garde-${cle}`);
  partie.g.push(i);
  setTimeout(dessinerDuel, reduit ? 0 : 420);
}
document.addEventListener("keydown", (e) => {
  if (e.target?.closest?.("input, textarea, select") || e.metaKey || e.ctrlKey || e.altKey) return;
  const p = new URLSearchParams(location.search);
  if (p.get("jouer") && partie && !partie.fini && $("jl-duel")) {
    if (e.key === "1" || e.key === "2") { $("jl-duel").querySelector(`.jl-duel-cote.${e.key === "1" ? "a" : "b"} .jl-ecoute`)?.click(); e.preventDefault(); }
    if (e.key === "ArrowLeft" || e.key === "ArrowRight") { $("jl-duel").querySelector(`.jl-duel-cote.${e.key === "ArrowLeft" ? "a" : "b"} .jl-garder`)?.click(); e.preventDefault(); }
  }
  if (regieActive) regieActive.clavier(e);
});

async function finPartie() {
  const { t, g } = partie;
  partie.fini = true;
  const code = encoder(g);
  history.replaceState(null, "", `/jeu-live?t=${encodeURIComponent(t.id)}&r=${code}`);
  const note = el("p", { class: "jl-note-partie", text: moi?.connecte ? "Ta partie part au classement du peuple…" : "" });
  dessinerResultat(t, g, { moiMeme: true, note });
  if (moi?.connecte) {
    const r = await agir("resultat", { tournoi: t.id, code });
    if (r.ok) {
      if (infos) infos.resultats = { ...(infos.resultats || {}), [t.id]: code };
      note.textContent = r.place === 1 ? `Ton champion est aussi n° 1 du classement du peuple (${pluriel(r.votants, "membre")}).` : `Ta partie compte : ton champion est n° ${r.place} du classement du peuple (${pluriel(r.votants, "membre")}).`;
      tournois.delete(t.id);
    } else note.textContent = r.erreur === "pas-membre" ? "Rejoins le Discord Barhaw pour que ta partie compte au classement." : r.texte || "Ta partie n'a pas pu être comptée.";
  } else {
    agir("jouee", { tournoi: t.id });
    vider(note, el("a", { href: CONNEXION, text: "Connecte-toi avec Discord" }), " pour que ta prochaine partie compte dans le classement du peuple.");
  }
}

// le tableau complet : une colonne par tour
function tableau(t, g) {
  const n = t.sons.length;
  const colonnes = [];
  for (let r = 0; r < nbTours(n); r++) {
    const duels = [];
    for (let k = debutTour(n, r); k < debutTour(n, r + 1); k++) {
      if (k >= g.length) break;
      const [a, b] = participants(n, g, k);
      duels.push(el("div", { class: "jl-tb-duel" }, [a, b].map((s) => el("div", { class: `jl-tb-son${g[k] === s ? " gagne" : ""}` }, imageSon(t.sons[s], 250, "jl-tb-image"), el("span", { text: t.sons[s].t })))));
    }
    colonnes.push(el("div", { class: "jl-tb-colonne" }, el("h4", { text: nomTour(n, r) }), el("div", { class: "jl-tb-duels" }, duels)));
  }
  const champion = t.sons[g[n - 2]];
  colonnes.push(el("div", { class: "jl-tb-colonne champion" }, el("h4", { text: "Champion" }), el("div", { class: "jl-tb-duels" }, el("div", { class: "jl-tb-son gagne grand" }, imageSon(champion, 250, "jl-tb-image"), el("span", { text: champion.t })))));
  return el("div", { class: "jl-tableau", tabindex: "0", "aria-label": "Le tableau du tournoi" }, colonnes);
}
function dessinerResultat(t, g, { moiMeme = false, note = null } = {}) {
  const n = t.sons.length;
  const champion = t.sons[g[n - 2]];
  const lien = `${location.origin}/jeu-live?t=${encodeURIComponent(t.id)}&r=${encoder(g)}`;
  const partager = async () => {
    const texte = `Mon champion du tournoi « ${t.nom} » : ${champion.t}${champion.a ? ` (${champion.a})` : ""}. Et toi ?`;
    try {
      if (navigator.share) { await navigator.share({ title: `Tournoi de sons : ${t.nom}`, text: texte, url: lien }); return; }
      await navigator.clipboard.writeText(`${texte} ${lien}`);
      toast("Lien copié : colle-le où tu veux.");
    } catch { /* partage annulé */ }
  };
  vider(app(),
    boutonRetour("← Le tournoi", `/jeu-live?t=${encodeURIComponent(t.id)}`),
    el("div", { class: "carte jl-champion" },
      el("div", { class: "jl-champion-image" }, el("div", { class: "jl-rayons", "aria-hidden": "true" }), imageSon(champion, 500, "jl-champion-pochette"), el("span", { class: "jl-couronne", "aria-hidden": "true", text: "♛" }), boutonEcoute(champion, `champion-${champion.sp}`)),
      el("div", { class: "jl-champion-texte" },
        el("p", { class: "surtitre", text: moiMeme ? "Ton champion" : "Le champion de cette partie" }),
        el("h2", { text: champion.t }),
        el("p", { class: "jl-sous", text: champion.a }),
        el("p", { class: "jl-meta", text: `Tournoi « ${t.nom} » · ${n} sons` }),
        note,
        el("div", { class: "jl-fiche-actions" },
          moiMeme ? el("button", { type: "button", class: "btn btn-plein", onclick: partager, text: "Partager" }) : null,
          el("button", { type: "button", class: `btn ${moiMeme ? "btn-contour" : "btn-plein"}`, onclick: () => { partie = { t, g: [] }; aller(`/jeu-live?t=${encodeURIComponent(t.id)}&jouer=1`); }, text: moiMeme ? "Rejouer" : "▶ Joue à ton tour" }),
          el("a", { class: "btn btn-contour", href: `/jeu-live?t=${encodeURIComponent(t.id)}`, onclick: (e) => { e.preventDefault(); aller(`/jeu-live?t=${encodeURIComponent(t.id)}`); }, text: "Le classement du peuple" })))),
    el("h3", { class: "jl-h3", text: "Le tableau" }),
    tableau(t, g));
  if (!reduit) pluie();
}
async function vuePartage(id, code) {
  attente();
  const t = await chargerTournoi(id);
  const g = t ? decoder(code, t.sons.length) : null;
  if (!t || !g) { vider(app(), boutonRetour(), el("p", { class: "jl-vide", text: "Cette partie n'existe pas (ou plus)." })); return; }
  const mienne = partie?.t?.id === t.id && partie.fini && encoder(partie.g) === code;
  dessinerResultat(t, g, { moiMeme: mienne });
}
function pluie() {
  const boite = el("div", { class: "jl-confettis", "aria-hidden": "true" });
  document.body.append(boite);
  const couleurs = ["#ff4f9a", "#9b4dff", "#ffcf5c", "#ff8fcb", "#d1a6ff", "#ffffff"];
  for (let i = 0; i < 90; i++) {
    const p = el("i", { class: Math.random() < 0.3 ? "rond" : "" });
    p.style.background = couleurs[i % couleurs.length];
    p.style.left = `${Math.random() * 100}%`;
    boite.append(p);
    p.animate?.([{ transform: "translateY(-5vh) rotate(0deg)" }, { transform: `translate(${(Math.random() - 0.5) * 30}vw, 105vh) rotate(${Math.random() * 900}deg)` }], { duration: 2200 + Math.random() * 1800, delay: Math.random() * 500, easing: "cubic-bezier(.2, .6, .4, 1)", fill: "forwards" });
  }
  setTimeout(() => boite.remove(), 5000);
}

// =====================================================================================================================
// CRÉER UN TOURNOI (les membres du Discord) : les sons viennent de Spotify
// =====================================================================================================================
const SP = /^[0-9A-Za-z]{22}$/;
function nettoyerBrouillon(b) {
  const d = b && typeof b === "object" ? b : {};
  const taille = TAILLES.includes(d.taille) ? d.taille : 16;
  // (un brouillon d'avant Spotify n'a pas de numéros Spotify : ses sons ne servent plus)
  const sons = (Array.isArray(d.sons) ? d.sons : []).filter((s) => SP.test(String(s?.sp || "")) && s.t)
    .map((s) => ({ sp: s.sp, t: String(s.t), a: String(s.a || ""), i: /^[0-9a-f]{40}$/.test(String(s.i || "")) ? s.i : "" }));
  return { nom: String(d.nom || ""), desc: String(d.desc || ""), taille, sons: sons.slice(0, taille) };
}
let brouillon = nettoyerBrouillon(relire("jl-brouillon", true));
const sauverBrouillon = () => garder("jl-brouillon", brouillon);
let capacites = null; // { recherche } : la recherche par nom (les clés Spotify du site) est-elle branchée ?
const estLienSpotify = (q) => /open\.spotify\.com\/|^spotify:|spotify\.link\//i.test(String(q || "").trim());
async function vueCreer() {
  if (!moi) await chargerMoi();
  if (!moi?.connecte) {
    vider(app(), boutonRetour(), el("div", { class: "carte jl-invite" },
      el("h2", { text: "Crée ton tournoi de sons" }),
      el("p", { class: "jl-sous", text: "Les membres du Discord Barhaw créent les tournois : connecte-toi avec Discord (on ne voit que ton pseudo et ton image)." }),
      el("a", { class: "btn btn-plein", href: CONNEXION, text: "Se connecter avec Discord" })));
    return;
  }
  if (pasMembre) {
    vider(app(), boutonRetour(), el("div", { class: "carte jl-invite" },
      el("h2", { text: "Rejoins le Discord Barhaw" }),
      el("p", { class: "jl-sous", text: "Les tournois sont créés par les membres du Discord Barhaw. Rejoins-le, puis reviens ici : tu pourras créer le tien." }),
      el("a", { class: "btn btn-plein", href: "/#discord", text: "Rejoindre le Discord" })));
    return;
  }
  if (infos && infos.restants === 0) {
    vider(app(), boutonRetour(), el("div", { class: "carte jl-invite" }, el("h2", { text: "Tu as déjà 10 tournois" }), el("p", { class: "jl-sous", text: "Retire-en un (sur sa page, bouton « Retirer ») pour en créer un autre." })));
    return;
  }
  if (!capacites) {
    attente();
    const c = await lire("/api/sons?capacites=1");
    capacites = { recherche: c?.recherche === true };
  }
  const nom = el("input", { class: "jl-champ", maxlength: 60, placeholder: "Le nom du tournoi (ex. : Rap FR des années 2000)", value: brouillon.nom, "aria-label": "Le nom du tournoi" });
  const desc = el("input", { class: "jl-champ", maxlength: 200, placeholder: "Une phrase pour le présenter (facultatif)", value: brouillon.desc, "aria-label": "La description" });
  nom.addEventListener("input", () => { brouillon.nom = nom.value; sauverBrouillon(); majCompteur(); });
  desc.addEventListener("input", () => { brouillon.desc = desc.value; sauverBrouillon(); });
  const tailles = el("div", { class: "onglets jl-onglets", role: "radiogroup", "aria-label": "Nombre de sons" });
  const choisis = el("ol", { class: "jl-choisis" });
  const compteur = el("p", { class: "jl-compteur" });
  const publier = el("button", { type: "button", class: "btn btn-plein", text: "Publier le tournoi" });
  const champ = el("input", {
    type: "search", class: "jl-champ", autocomplete: "off", spellcheck: "false",
    placeholder: capacites.recherche ? "Un titre, un artiste… ou un lien Spotify" : "Colle le lien Spotify d'un son, d'un album ou d'une playlist",
    "aria-label": capacites.recherche ? "Chercher un son sur Spotify, ou coller un lien Spotify" : "Coller un lien Spotify",
  });
  const tete = el("div", { class: "jl-resultats-tete", hidden: true });
  const resultats = el("div", { class: "jl-resultats", "aria-live": "polite" });
  const commentFaire = "Dans Spotify : « ⋯ » à côté d'un son, d'un album ou d'une playlist, puis « Partager » et « Copier le lien ».";

  function dessinerTailles() {
    vider(tailles, TAILLES.map((n) => el("button", { type: "button", role: "radio", "aria-checked": String(brouillon.taille === n), class: `onglet${brouillon.taille === n ? " actif" : ""}`, onclick: () => { brouillon.taille = n; if (brouillon.sons.length > n) { brouillon.sons = brouillon.sons.slice(0, n); toast(`Les sons en trop (au-delà de ${n}) sont retirés.`); } sauverBrouillon(); dessinerTailles(); dessinerChoisis(); dessinerResultats(); }, text: `${n} sons` })));
  }
  const deja = (sp) => brouillon.sons.some((s) => s.sp === sp);
  function ajouter(s, seul = true) {
    if (deja(s.sp)) return false;
    if (brouillon.sons.length >= brouillon.taille) { if (seul) toast(`Le tournoi est plein (${brouillon.taille} sons). Retire un son ou choisis une taille plus grande.`, true); return false; }
    brouillon.sons.push({ sp: s.sp, t: s.t, a: s.a || "", i: s.i || "" });
    if (seul) { sauverBrouillon(); dessinerChoisis(); majTete(); }
    return true;
  }
  function majCompteur() {
    const n = brouillon.sons.length;
    compteur.textContent = `${n} / ${brouillon.taille} sons`;
    compteur.classList.toggle("plein", n === brouillon.taille);
    publier.disabled = n !== brouillon.taille || brouillon.nom.trim().length < 3;
    publier.title = publier.disabled ? (n !== brouillon.taille ? `Il manque ${brouillon.taille - n} son${brouillon.taille - n > 1 ? "s" : ""}.` : "Donne un nom au tournoi.") : "";
  }
  function dessinerChoisis() {
    vider(choisis, brouillon.sons.map((s, i) => el("li", { "data-sp": s.sp },
      el("span", { class: "jl-rang", text: String(i + 1) }),
      imageSon(s, 250, "jl-mini"),
      el("div", { class: "jl-ligne-texte" }, el("b", { text: s.t }), el("span", { text: s.a })),
      boutonEcoute(s, `choisi-${s.sp}`, { petit: true }),
      el("button", { type: "button", class: "jl-retirer", "aria-label": `Retirer « ${s.t} »`, onclick: () => { brouillon.sons.splice(i, 1); sauverBrouillon(); dessinerChoisis(); dessinerResultats(); }, text: "✕" }))));
    if (!brouillon.sons.length) choisis.append(el("li", { class: "jl-vide" }, capacites.recherche ? "Cherche des sons sur Spotify, ou colle le lien d'une playlist." : "Ajoute des sons avec un lien Spotify : un son, un album ou une playlist."));
    majCompteur();
  }
  // ce que Spotify a trouvé : une recherche, un son, ou tout un album ou toute une playlist
  let derniers = { sons: [], nom: "", source: "" };
  function majTete() {
    const r = derniers;
    if (r.source !== "album" && r.source !== "playlist") { vider(tete); tete.hidden = true; return; }
    const place = brouillon.taille - brouillon.sons.length;
    const nouveaux = r.sons.filter((s) => !deja(s.sp)).length;
    vider(tete,
      el("p", {}, el("b", { text: r.nom || (r.source === "album" ? "L'album" : "La playlist") }), el("span", { text: ` · ${pluriel(r.sons.length, "son")}` })),
      el("button", { type: "button", class: "btn btn-plein btn-petit", disabled: !nouveaux || place <= 0 || undefined, onclick: toutAjouter, text: !nouveaux ? "Tout est ajouté" : place <= 0 ? "Le tournoi est plein" : `+ Tout ajouter (${Math.min(place, nouveaux)})` }));
    tete.hidden = false;
  }
  function dessinerResultats(r = derniers) {
    derniers = r;
    majTete();
    if (!r.sons.length) return;
    vider(resultats, r.sons.map((s) => el("div", { class: "jl-resultat", "data-sp": s.sp },
      imageSon(s, 250, "jl-mini"),
      el("div", { class: "jl-ligne-texte" }, el("b", { text: s.t }), el("span", { text: s.a })),
      boutonEcoute(s, `cherche-${s.sp}`, { petit: true }),
      el("button", { type: "button", class: `btn btn-petit ${deja(s.sp) ? "btn-contour" : "btn-plein"}`, disabled: deja(s.sp) || undefined, onclick: (e) => { if (ajouter(s)) { e.currentTarget.disabled = true; e.currentTarget.className = "btn btn-petit btn-contour"; e.currentTarget.textContent = "Ajouté"; } }, text: deja(s.sp) ? "Ajouté" : "+ Ajouter" }))));
  }
  function toutAjouter() {
    let n = 0;
    for (const s of derniers.sons) { if (brouillon.sons.length >= brouillon.taille) break; if (ajouter(s, false)) n++; }
    if (!brouillon.nom.trim() && derniers.nom) { brouillon.nom = derniers.nom; nom.value = derniers.nom; }
    sauverBrouillon();
    dessinerChoisis();
    dessinerResultats();
    toast(n ? `${pluriel(n, "son ajouté", "sons ajoutés")}${brouillon.sons.length >= brouillon.taille ? " : le tournoi est complet." : "."}` : "Rien de nouveau à ajouter.");
  }
  // une playlist ne donne pas les pochettes de ses sons : on les demande ensuite, 12 par 12
  let jetonPochettes = 0;
  async function completerPochettes(r) {
    const j = ++jetonPochettes;
    const vues = new Set();
    for (;;) {
      const ids = r.sons.filter((s) => !s.i && !vues.has(s.sp)).map((s) => s.sp).slice(0, 12);
      if (!ids.length || j !== jetonPochettes || !resultats.isConnected) return;
      ids.forEach((x) => vues.add(x));
      const p = await lire(`/api/sons?pochettes=${ids.join(",")}`);
      if (j !== jetonPochettes || p?.erreur) return;
      const trouvees = p?.pochettes || {};
      let change = false;
      for (const s of [...r.sons, ...brouillon.sons]) {
        const i = trouvees[s.sp];
        if (s.i || !/^[0-9a-f]{40}$/.test(String(i || ""))) continue;
        s.i = i;
        change = true;
        for (const z of [resultats, choisis]) z.querySelector(`[data-sp="${s.sp}"] .jl-mini`)?.replaceWith(imageSon(s, 250, "jl-mini"));
      }
      if (change) sauverBrouillon();
    }
  }
  const aide = () => vider(resultats, el("p", { class: "jl-vide", text: capacites.recherche ? `Cherche un son par son titre ou son artiste, ou colle un lien Spotify. ${commentFaire}` : `Colle le lien Spotify d'un son, d'un album ou d'une playlist publique. ${commentFaire}` }));
  let jeton = 0;
  let minuteur = null;
  async function chercher() {
    clearTimeout(minuteur);
    const q = champ.value.trim();
    const j = ++jeton;
    const lien = estLienSpotify(q);
    if (!q || (!lien && q.length < 2)) { derniers = { sons: [], nom: "", source: "" }; majTete(); aide(); return; }
    if (!lien && !capacites.recherche) { derniers = { sons: [], nom: "", source: "" }; majTete(); vider(resultats, el("p", { class: "jl-vide", text: `Ici, il faut un lien Spotify (la recherche par nom n'est pas branchée sur le site). ${commentFaire}` })); return; }
    vider(resultats, el("p", { class: "jl-attente", text: lien ? "Lecture du lien Spotify…" : "Recherche sur Spotify…" }));
    const r = await lire(`/api/sons?q=${encodeURIComponent(q)}`);
    if (j !== jeton) return;
    if (r.recherche === false) capacites.recherche = false;
    if (r.erreur || r.recherche === false) { derniers = { sons: [], nom: "", source: "" }; majTete(); vider(resultats, el("p", { class: "jl-vide", text: r.texte || "Rien trouvé sur Spotify." })); return; }
    const sons = (Array.isArray(r.sons) ? r.sons : []).filter((s) => SP.test(String(s?.sp || "")) && s.t);
    if (!sons.length) { derniers = { sons: [], nom: "", source: "" }; majTete(); vider(resultats, el("p", { class: "jl-vide", text: "Rien trouvé sur Spotify." })); return; }
    dessinerResultats({ sons, nom: String(r.nom || ""), source: String(r.source || "recherche") });
    if (sons.some((s) => !s.i)) completerPochettes(derniers);
  }
  champ.addEventListener("input", () => { clearTimeout(minuteur); minuteur = setTimeout(chercher, estLienSpotify(champ.value) ? 60 : 420); });
  champ.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); chercher(); } });
  publier.addEventListener("click", async () => {
    publier.disabled = true;
    publier.textContent = "Publication…";
    const r = await agir("creer", { nom: brouillon.nom, desc: brouillon.desc, sons: brouillon.sons.map(({ sp, t, a, i }) => ({ sp, t, a, i })) });
    publier.textContent = "Publier le tournoi";
    if (!r.ok) { majCompteur(); toast(r.texte || "Le tournoi n'a pas pu être créé.", true); return; }
    brouillon = { nom: "", desc: "", taille: brouillon.taille, sons: [] };
    sauverBrouillon();
    liste = null;
    await chargerMoi();
    toast("Ton tournoi est en ligne !");
    aller(`/jeu-live?t=${encodeURIComponent(r.tournoi)}`);
  });
  dessinerTailles();
  dessinerChoisis();
  aide();
  vider(app(),
    boutonRetour(),
    titre("Créer un tournoi de sons", "Choisis la taille, ajoute les sons depuis Spotify (un son, ou tout un album, ou toute une playlist), et publie. Les sons s'affrontent dans l'ordre de la liste : « Mélanger » pour un tirage au sort."),
    el("div", { class: "jl-creer" },
      el("div", { class: "carte jl-creer-gauche" },
        el("label", { class: "jl-etiquette", text: "Nom" }), nom,
        el("label", { class: "jl-etiquette", text: "Description" }), desc,
        el("span", { class: "jl-etiquette", text: "Taille" }), tailles,
        el("div", { class: "jl-creer-liste-tete" }, compteur, el("button", { type: "button", class: "jl-lien", onclick: () => { brouillon.sons = melanger(brouillon.sons); sauverBrouillon(); dessinerChoisis(); }, text: "🔀 Mélanger" }), el("button", { type: "button", class: "jl-lien", onclick: () => { if (window.confirm("Vider la liste des sons ?")) { brouillon.sons = []; sauverBrouillon(); dessinerChoisis(); dessinerResultats(); } }, text: "Vider" })),
        choisis,
        publier),
      el("div", { class: "carte jl-creer-droite" },
        el("span", { class: "jl-etiquette", text: capacites.recherche ? "Chercher sur Spotify" : "Ajouter depuis Spotify" }), champ, tete, resultats)));
}

// =====================================================================================================================
// LA RÉGIE DU LIVE (pour tous les streameurs) : le chat Twitch vote, la page OBS montre l'écran
// =====================================================================================================================
// le chat Twitch de la chaîne, lu comme un spectateur sans compte (« justinfan ») : seuls « 1 » et « 2 » sont comptés
function lireLigne(ligne) {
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
function creerChat({ surVote, surEtat }) {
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
          const texte = String(m.params[1] || "").trim();
          if (/^[12]$/.test(texte)) surVote?.(m.tags["user-id"] || m.prefixe.split("!")[0], Number(texte) - 1);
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
  setInterval(() => { if (ws && ws.readyState === 1 && Date.now() - vu > 360_000) { debrancher(); ouvrir(); } }, 30_000);
  return {
    brancher(c) { chaine = String(c || "").toLowerCase().replace(/^[#@]/, "").replace(/[^a-z0-9_]/g, "").slice(0, 25); debrancher(); messages = 0; ouvrir(); signaler(); },
    debrancher() { chaine = ""; clearTimeout(minuteur); debrancher(); signaler(); },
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
function codeRegie(nouveau = false) {
  let c = relire("jl-code");
  if (nouveau || !/^[A-Za-z0-9]{16,32}$/.test(c || "")) {
    const a = new Uint8Array(16);
    crypto.getRandomValues(a);
    c = [...a].map((x) => "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789"[x % 57]).join("");
    garder("jl-code", c);
  }
  return c;
}

async function vueRegie(id) {
  if (regieActive?.id === id) { regieActive.redessiner(); return; }
  if (regieActive) { regieActive.quitter(); regieActive = null; }
  attente();
  const t = await chargerTournoi(id);
  if (!t) { vider(app(), boutonRetour(), el("p", { class: "jl-vide", text: "Ce tournoi n'existe pas (ou plus)." })); return; }
  regieActive = creerRegie(t);
}

function creerRegie(t) {
  const n = t.sons.length;
  const reprise = relire("jl-regie", true);
  const R = {
    g: [], phase: "ecoute", votes: [0, 0], fin: 0, lecture: null, gagnant: null,
    duree: Number(relire("jl-duree")) || 30, ecoute: Number(relire("jl-ecoute")) || 15, auto: false, pages: 0,
  };
  const repris = reprise?.t === t.id ? decoderPartiel(reprise.g, n) : null;
  if (repris) R.g = repris;
  const votants = new Set();
  let finVote = null;
  let etapeAuto = null;
  let relais = null;
  let code = codeRegie();
  const chat = creerChat({
    surVote: (qui, cote) => {
      if (R.phase !== "vote" || Date.now() > R.fin || votants.has(qui)) return;
      votants.add(qui);
      R.votes[cote]++;
      majVotes();
    },
    surEtat: () => majStatut(),
  });
  // ---------- l'écran (le même que dans OBS) ----------
  const cadre = el("div", { class: "jl-ecran-cadre" });
  const ecran = creerEcran(cadre, { confettis: !reduit });
  const ajuster = () => { const l = cadre.clientWidth; if (l) ecran.element.style.fontSize = `${l / 128}px`; };
  new ResizeObserver(ajuster).observe(cadre);
  // ---------- les commandes ----------
  const statutChat = el("span", { class: "jl-statut" });
  const statutObs = el("span", { class: "jl-statut" });
  const champChaine = el("input", { class: "jl-champ", placeholder: "ta_chaine_twitch", value: relire("jl-chaine") || "", "aria-label": "Le nom de ta chaîne Twitch", autocomplete: "off", spellcheck: "false" });
  const lienObs = el("input", { class: "jl-champ jl-lien-obs", readonly: true, "aria-label": "Le lien de ta page OBS" });
  const zoneDuel = el("div", { class: "jl-regie-duel" });
  const zoneVotes = el("div", { class: "jl-regie-votes", "aria-live": "polite" });
  const boutonAuto = el("button", { type: "button", class: "btn btn-contour btn-petit", "aria-pressed": "false" });
  const selectDuree = (valeurs, actuelle, surChange, etiquette) => {
    const s = el("select", { class: "jl-select", "aria-label": etiquette }, valeurs.map((v) => el("option", { value: v, selected: v === actuelle || undefined, text: `${v} s` })));
    s.addEventListener("change", () => surChange(Number(s.value)));
    return s;
  };
  const majLienObs = () => { lienObs.value = `${location.origin}/obs?sons=${code}`; };
  majLienObs();
  function brancherChat() {
    const c = champChaine.value.trim();
    garder("jl-chaine", c);
    if (c) chat.brancher(c); else chat.debrancher();
  }
  champChaine.addEventListener("change", brancherChat);
  champChaine.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); brancherChat(); } });

  function majStatut() {
    const c = chat.etat();
    statutChat.className = `jl-statut ${c.branche ? "ok" : c.chaine ? "attente" : ""}`;
    statutChat.textContent = !c.chaine ? "Tape le nom de ta chaîne Twitch" : c.branche ? `Chat de #${c.chaine} branché${c.messages ? ` · ${pluriel(c.messages, "message")} lus` : ""}` : `Connexion au chat de #${c.chaine}…`;
    statutObs.className = `jl-statut ${R.pages ? "ok" : ""}`;
    statutObs.textContent = R.remplacee ? "Régie ouverte ailleurs : c'est l'autre qui commande l'écran OBS." : !R.relais ? "Branchement au bot…" : !R.relais.adresse ? "Le bot ne propose pas encore l'écran OBS" : R.pages ? `${pluriel(R.pages, "page OBS branchée", "pages OBS branchées")}` : R.relais.branche ? "Aucune page OBS branchée (mets le lien dans OBS)" : "Connexion au bot…";
  }

  // ---------- ce que voient le chat et OBS ----------
  const mini = (s) => (s ? { t: s.t, a: s.a, i: s.i } : null);
  function etatEcran() {
    const k = R.g.length;
    if (k >= n - 1) return { v: 1, titre: t.nom, n, phase: "fini", champion: mini(t.sons[R.g[n - 2]]) };
    const [a, b] = participants(n, R.g, k);
    const ou = ouEnEst(n, k);
    return { v: 1, titre: t.nom, n, k, total: n - 1, tour: ou.tour, duel: ou.duel, duels: ou.duels, finale: ou.finale, phase: R.phase, a: mini(t.sons[a]), b: mini(t.sons[b]), votes: [...R.votes], reste: R.phase === "vote" ? Math.max(0, R.fin - Date.now()) : 0, duree: R.duree, lecture: R.lecture, gagnant: R.gagnant, chaine: chat.etat().chaine };
  }
  function publier() {
    const e = etatEcran();
    ecran.maj(e);
    relais?.etat(e);
    garder("jl-regie", { t: t.id, g: encoder(R.g) });
  }
  let envoiVotes = null;
  function majVotes() {
    ecran.votes([...R.votes]);
    if (!envoiVotes) envoiVotes = setTimeout(() => { envoiVotes = null; relais?.votes([...R.votes]); }, 220);
    dessinerVotes();
  }

  // ---------- les gestes de la régie ----------
  const duelActuel = () => { const [a, b] = participants(n, R.g, R.g.length); return [t.sons[a], t.sons[b]]; };
  async function ecouter(cote, { duree = 0 } = {}) {
    if (R.g.length >= n - 1) return false;
    const s = duelActuel()[cote];
    if (lecture?.cle === `regie-${R.g.length}-${cote}`) { arreter(); return false; }
    R.lecture = cote;
    publier();
    dessinerDuel();
    const ok = await jouer(s, { cle: `regie-${R.g.length}-${cote}`, duree, surFin: () => { if (R.lecture === cote) { R.lecture = null; publier(); dessinerDuel(); } }, surProgres: (p) => zoneDuel.querySelector(`.jl-rg-son.${cote ? "b" : "a"} .jl-anneau`)?.style.setProperty("--p", String(p)) });
    return ok;
  }
  function ouvrirVote() {
    if (R.g.length >= n - 1 || R.phase === "vote") return;
    arreter();
    votants.clear();
    Object.assign(R, { phase: "vote", votes: [0, 0], fin: Date.now() + R.duree * 1000, gagnant: null, lecture: null });
    clearTimeout(finVote);
    finVote = setTimeout(fermerVote, R.duree * 1000 + 50);
    publier();
    dessiner();
  }
  function fermerVote() {
    if (R.phase !== "vote") return;
    clearTimeout(finVote);
    const [x, y] = R.votes;
    Object.assign(R, { phase: "resultat", fin: Date.now(), gagnant: x > y ? 0 : y > x ? 1 : null });
    publier();
    dessiner();
    if (R.auto) etapeAuto = setTimeout(() => { if (R.gagnant !== null) suivant(); else toast("Égalité : choisis le gagnant, le mode auto reprend ensuite."); }, 4500);
  }
  function choisir(cote) {
    if (R.g.length >= n - 1) return;
    if (R.phase === "vote") { clearTimeout(finVote); R.phase = "resultat"; }
    arreter();
    Object.assign(R, { phase: "resultat", gagnant: cote, lecture: null });
    publier();
    dessiner();
    if (R.auto) { clearTimeout(etapeAuto); etapeAuto = setTimeout(suivant, 3500); }
  }
  function suivant() {
    clearTimeout(etapeAuto);
    if (R.phase !== "resultat" || R.gagnant === null || R.g.length >= n - 1) return;
    arreter();
    const [a, b] = participants(n, R.g, R.g.length);
    R.g.push(R.gagnant === 0 ? a : b);
    votants.clear();
    Object.assign(R, { phase: "ecoute", votes: [0, 0], fin: 0, gagnant: null, lecture: null });
    publier();
    dessiner();
    if (R.auto && R.g.length < n - 1) etapeAuto = setTimeout(tourAuto, 1500);
  }
  function retour() {
    if (!R.g.length) return;
    clearTimeout(etapeAuto);
    clearTimeout(finVote);
    arreter();
    R.g.pop();
    votants.clear();
    Object.assign(R, { phase: "ecoute", votes: [0, 0], fin: 0, gagnant: null, lecture: null });
    publier();
    dessiner();
  }
  function recommencer() {
    if (R.g.length && !window.confirm("Recommencer le tournoi depuis le premier duel ?")) return;
    clearTimeout(etapeAuto);
    clearTimeout(finVote);
    arreter();
    votants.clear();
    Object.assign(R, { g: [], phase: "ecoute", votes: [0, 0], fin: 0, gagnant: null, lecture: null });
    publier();
    dessiner();
  }
  // le mode auto : le son 1, le son 2, le vote, le résultat, le duel suivant
  async function tourAuto() {
    if (!R.auto || R.g.length >= n - 1 || R.phase !== "ecoute") return;
    const k = R.g.length;
    for (const cote of [0, 1]) {
      if (!R.auto || R.g.length !== k || R.phase !== "ecoute") return;
      const ok = await ecouter(cote, { duree: R.ecoute });
      if (ok) await new Promise((fin) => { const v = setInterval(() => { if (lecture?.cle !== `regie-${k}-${cote}` || !R.auto) { clearInterval(v); fin(); } }, 200); });
      else await delai(R.ecoute * 1000);
    }
    if (R.auto && R.g.length === k && R.phase === "ecoute") ouvrirVote();
  }
  function basculerAuto() {
    R.auto = !R.auto;
    clearTimeout(etapeAuto);
    if (R.auto && R.phase === "ecoute") tourAuto();
    if (R.auto && R.phase === "resultat" && R.gagnant !== null) etapeAuto = setTimeout(suivant, 2500);
    if (!R.auto) arreter();
    dessiner();
  }

  // ---------- le dessin de la régie ----------
  function dessinerDuel() {
    if (R.g.length >= n - 1) {
      const c = t.sons[R.g[n - 2]];
      vider(zoneDuel, el("div", { class: "jl-rg-fini" }, imageSon(c, 250, "jl-mini"), el("div", {}, el("b", { text: `Champion : ${c.t}` }), el("span", { text: c.a })),
        el("button", { type: "button", class: "btn btn-plein btn-petit", onclick: recommencer, text: "Rejouer ce tournoi" }),
        el("a", { class: "btn btn-contour btn-petit", href: "/jeu-live", onclick: (e) => { e.preventDefault(); aller("/jeu-live"); }, text: "Un autre tournoi" })));
      return;
    }
    const [a, b] = duelActuel();
    const ou = ouEnEst(n, R.g.length);
    const cote = (s, i) => el("div", { class: `jl-rg-son ${i ? "b" : "a"}${R.lecture === i ? " joue" : ""}${R.phase === "resultat" && R.gagnant === i ? " gagne" : ""}` },
      el("button", { type: "button", class: `jl-ecoute${R.lecture === i ? " joue" : ""}`, onclick: () => ecouter(i), "aria-label": `Écouter le son ${i + 1}` }, el("i", { class: "jl-anneau" }), el("span", { class: "jl-ecoute-icone", "aria-hidden": "true" })),
      imageSon(s, 250, "jl-mini"),
      el("div", { class: "jl-ligne-texte" }, el("b", { text: `${i + 1}. ${s.t}` }), el("span", { text: s.a })),
      el("button", { type: "button", class: "btn btn-contour btn-petit", onclick: () => choisir(i), title: "Choisir ce gagnant toi-même", text: "Garder" }));
    vider(zoneDuel,
      el("p", { class: "jl-rg-tour", text: `${ou.finale ? "FINALE" : `${ou.tour} · duel ${ou.duel}/${ou.duels}`} · ${R.g.length + 1}/${n - 1}` }),
      cote(a, 0), cote(b, 1),
      el("div", { class: "jl-rg-actions" },
        R.phase === "vote"
          ? el("button", { type: "button", class: "btn btn-plein", onclick: fermerVote, text: "Fermer le vote" }, el("kbd", { text: "V" }))
          : R.phase === "resultat" && R.gagnant !== null
            ? el("button", { type: "button", class: "btn btn-plein", onclick: suivant, text: "Duel suivant →" }, el("kbd", { text: "Entrée" }))
            : el("button", { type: "button", class: "btn btn-plein", onclick: ouvrirVote, text: `Ouvrir le vote (${R.duree} s)` }, el("kbd", { text: "V" })),
        el("button", { type: "button", class: "jl-lien", onclick: retour, disabled: !R.g.length || undefined, text: "↶ Duel d'avant" })));
  }
  function dessinerVotes() {
    const [x, y] = R.votes;
    const total = x + y;
    const ligne = (v, i) => el("div", { class: `jl-rg-vote ${i ? "b" : "a"}` }, el("b", { text: String(i + 1) }), el("span", { class: "jl-rg-barre" }, el("i", { style: `width:${total ? (v / total) * 100 : 0}%` })), el("span", { text: `${nombre(v)} (${total ? Math.round((v / total) * 100) : 0} %)` }));
    vider(zoneVotes,
      R.phase === "vote" ? el("p", { class: "jl-rg-etat vote", text: `Vote ouvert : ${pluriel(total, "vote")}` }) : R.phase === "resultat" ? el("p", { class: "jl-rg-etat", text: R.gagnant === null ? `Égalité (${x} partout) : choisis le gagnant avec « Garder »` : `Le son ${R.gagnant + 1} passe (${Math.max(x, y)} contre ${Math.min(x, y)})` }) : el("p", { class: "jl-rg-etat", text: "Écoute les deux sons, puis ouvre le vote." }),
      ligne(x, 0), ligne(y, 1));
  }
  function dessiner() {
    dessinerDuel();
    dessinerVotes();
    boutonAuto.textContent = R.auto ? "⏸ Mode auto : en marche" : "▶ Mode auto";
    boutonAuto.setAttribute("aria-pressed", String(R.auto));
    boutonAuto.classList.toggle("actif", R.auto);
    majStatut();
  }
  function redessiner() {
    vider(app(),
      boutonRetour("← Le tournoi", `/jeu-live?t=${encodeURIComponent(t.id)}`),
      titre(`En live : « ${t.nom} »`, "Ton chat vote en tapant 1 ou 2. L'écran ci-dessous, c'est ce que montre ta page OBS. Les sons passent dans le lecteur Spotify de ce navigateur (en bas de l'écran) : vérifie que ta capture audio du bureau le prend."),
      el("div", { class: "jl-regie" },
        el("div", { class: "jl-regie-ecran" }, cadre, el("p", { class: "jl-note", text: "Raccourcis : 1 et 2 pour écouter, V pour le vote, Entrée pour le duel suivant." })),
        el("div", { class: "jl-regie-cote" },
          el("section", { class: "carte jl-rg-bloc" },
            el("h3", { text: "1. Ton chat Twitch" }),
            el("div", { class: "jl-ligne-champ" }, el("span", { class: "jl-diese", "aria-hidden": "true", text: "#" }), champChaine, el("button", { type: "button", class: "btn btn-contour btn-petit", onclick: brancherChat, text: "Brancher" })),
            statutChat),
          el("section", { class: "carte jl-rg-bloc" },
            el("h3", { text: "2. L'écran dans OBS" }),
            el("p", { class: "jl-sous", text: "Une source « Navigateur » en 1920 × 1080 avec ce lien. Il reste le même d'un live à l'autre." }),
            el("div", { class: "jl-ligne-champ" }, lienObs, el("button", { type: "button", class: "btn btn-contour btn-petit", onclick: async () => { try { await navigator.clipboard.writeText(lienObs.value); toast("Lien OBS copié."); } catch { lienObs.select(); } }, text: "Copier" })),
            statutObs,
            el("button", { type: "button", class: "jl-lien", onclick: () => { if (!window.confirm("Un nouveau lien OBS ? L'ancien ne marchera plus : il faudra le changer dans OBS.")) return; code = codeRegie(true); majLienObs(); relais?.fermer(); brancherRelais(); }, text: "Changer de lien" })),
          el("section", { class: "carte jl-rg-bloc" },
            el("h3", { text: "3. Le duel" }),
            zoneDuel,
            zoneVotes,
            el("div", { class: "jl-rg-reglages" },
              el("label", {}, "Vote ", selectDuree([15, 20, 30, 45, 60], R.duree, (v) => { R.duree = v; garder("jl-duree", String(v)); dessiner(); }, "Durée du vote")),
              el("label", {}, "Écoute (auto) ", selectDuree([10, 15, 20, 30], R.ecoute, (v) => { R.ecoute = v; garder("jl-ecoute", String(v)); }, "Durée d'écoute de chaque son en mode auto"))),
            el("div", { class: "jl-rg-bas" }, boutonAuto, el("button", { type: "button", class: "jl-lien", onclick: recommencer, text: "Recommencer" }))))));
    ajuster();
    dessiner();
  }
  boutonAuto.addEventListener("click", basculerAuto);
  function brancherRelais() {
    R.relais = { adresse: true, branche: false };
    R.remplacee = false;
    relais = creerRelais({
      code,
      surPages: (p) => { R.pages = p; majStatut(); },
      surEtat: (x) => { R.relais = x; if (x.remplacee) R.remplacee = true; majStatut(); },
    });
    relais.etat(etatEcran());
  }
  brancherRelais();
  redessiner();
  publier();
  if (champChaine.value.trim()) brancherChat();
  if (reprise?.t === t.id && R.g.length && R.g.length < n - 1) toast(`On reprend où tu en étais : duel ${R.g.length + 1}/${n - 1}. « Recommencer » pour repartir de zéro.`);
  return {
    id: t.id,
    redessiner,
    clavier(e) {
      if (e.key === "1" || e.key === "2") { ecouter(Number(e.key) - 1); e.preventDefault(); }
      else if (e.key === "v" || e.key === "V") { if (R.phase === "vote") fermerVote(); else ouvrirVote(); e.preventDefault(); }
      else if (e.key === "Enter") { suivant(); e.preventDefault(); }
    },
    quitter() {
      clearTimeout(etapeAuto);
      clearTimeout(finVote);
      R.auto = false;
      arreter();
      chat.debrancher();
      relais?.etat(null);
      setTimeout(() => relais?.fermer(), 300);
    },
  };
}
// des gagnants déjà joués (la régie reprend après un rechargement)
function decoderPartiel(code, n) {
  if (typeof code !== "string" || code.length >= n) return null;
  const g = [...code].map((c) => ALPHABET.indexOf(c));
  for (let k = 0; k < g.length; k++) { const [a, b] = participants(n, g, k); if (g[k] !== a && g[k] !== b) return null; }
  return g;
}

// =====================================================================================================================
// LE DÉPART
// =====================================================================================================================
async function demarrer() {
  if (!app()) return;
  await chargerMoi();
  await rendre();
  // un lien vers un tournoi, une partie, la régie ou la création : on arrive directement sur le jeu
  const p = new URLSearchParams(location.search);
  if (["t", "live", "creer"].some((k) => p.has(k))) $("jl-sons")?.scrollIntoView({ block: "start" });
}
demarrer();
