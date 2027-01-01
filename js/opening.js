// LE DUEL D'OPENING (la page /opening) : le duel du samedi soir du Discord Barhaw, à écouter ici.
//   · Pendant le duel (du samedi 20 h au dimanche 20 h) : les deux affiches face à face dans la grande case du duel du
//     jour, et la platine : les deux extraits, l'un après l'autre. En arrivant, le premier part tout seul, sans le son (un
//     navigateur ne laisse jouer le son qu'après un clic) : « Mettre le son » le relance avec. Puis le score du moment, le
//     temps qu'il reste et « Voter sur Discord » : le vote se passe dans le sondage du bot, un seul endroit.
//   · Après le verdict : le gagnant et le perdant, et la victoire (l'animation, puis l'extrait du gagnant) qui s'ouvre
//     toute seule le premier jour, ou en arrivant par le bouton du Discord (/opening#victoire).
//   · Les derniers duels.
// Tout vient du bot, par /api/public?page=opening (lib/opening.js du bot, à partir de la 1.52.0) : des anime, des numéros
// de vidéos YouTube et des nombres, aucun pseudo. Les affiches sont celles d'AniList, chargées depuis ses serveurs ; les
// vidéos se lisent dans le lecteur de YouTube (youtube-nocookie.com). Rien n'est gardé dans le navigateur.
// « Réduire les animations » : pas d'entrée, et aucune vidéo ne part toute seule (une vignette et un bouton « Écouter »).
import { barre as barreDuHaut, quiSuisJe as compteDeLaBarre } from "./commun.js";
barreDuHaut(); compteDeLaBarre();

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
const pluriel = (n, mot) => `${nombre(n)} ${mot}${n > 1 ? "s" : ""}`;
const reduit = Boolean(window.matchMedia?.("(prefers-reduced-motion: reduce)").matches);
const entier = (x) => Math.max(0, Math.floor(Number(x) || 0));
const texte = (x, max = 90) => String(x ?? "").replace(/\s+/g, " ").trim().slice(0, max);
const JOURS = ["dimanche", "lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi"];

// ce qui vient du bot n'est jamais mis tel quel dans la page : du texte seulement, et des adresses vérifiées
const AFFICHES = /^https:\/\/s4\.anilist\.co\/file\/anilistcdn\/media\/anime\/cover\/(?:small|medium|large|extraLarge)\/[A-Za-z0-9._-]+\.(?:jpe?g|png|webp)$/;
const afficheSure = (u) => (typeof u === "string" && AFFICHES.test(u) ? u : "");
const ID_VIDEO = /^[A-Za-z0-9_-]{11}$/;
const sondageSur = (u) => (/^https:\/\/(?:ptb\.|canary\.)?discord\.com\/channels\/\d+\/\d+\/\d+$/.test(String(u || "")) ? String(u) : "");
const inviteSure = (u) => (/^https:\/\/(?:discord\.gg|discord\.com\/invite)\/[A-Za-z0-9-]+$/.test(String(u || "")) ? String(u) : "");
function videoSure(v) {
  if (!v || typeof v !== "object" || !ID_VIDEO.test(String(v.id || ""))) return null;
  return { id: String(v.id), debut: Math.min(21600, entier(v.debut)), duree: Math.min(60, Math.max(5, entier(v.duree) || 45)), chanson: texte(v.chanson, 60), chaine: texte(v.chaine, 60) };
}
function coteSur(c) {
  const titre = texte(c?.titre);
  const video = videoSure(c?.video);
  return titre && video ? { titre, image: afficheSure(c.image), annee: entier(c.annee), video } : null;
}
const votesDe = (v) => (Array.isArray(v) && v.length === 2 ? [entier(v[0]), entier(v[1])] : null);

// « 13 h 20 », « 43 min », « 2 jours »
function duree(ms) {
  const m = Math.max(0, Math.round(ms / 60_000));
  if (m < 1) return "moins d'une minute";
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60);
  if (h < 48) return m % 60 && h < 10 ? `${h} h ${String(m % 60).padStart(2, "0")}` : `${h} h`;
  return `${Math.round(h / 24)} jours`;
}
const heureDe = (t) => Number(new Date(t).toLocaleString("en-GB", { timeZone: "Europe/Paris", hour: "2-digit", hour12: false })) % 24;
const jourParis = (t) => new Date(t).toLocaleDateString("fr-CA", { timeZone: "Europe/Paris" });
// « ce soir à 20 h », « demain à 20 h », « samedi à 20 h »
function quand(t) {
  const maintenant = Date.now();
  const j = jourParis(t);
  if (j === jourParis(maintenant)) return `ce soir à ${heureDe(t)} h`;
  if (j === jourParis(maintenant + 86_400_000)) return `demain à ${heureDe(t)} h`;
  return `${JOURS[new Date(`${j}T12:00:00Z`).getUTCDay()]} à ${heureDe(t)} h`;
}
const initiales = (nom) => nom.split(/[\s:.!?-]+/).filter(Boolean).slice(0, 2).map((m) => m[0]).join("").toUpperCase();
const chanson = (c) => (c.video.chanson ? `« ${c.video.chanson} »` : "L'opening");

// ---------- l'essai (jamais sur le vrai site) ----------
// Sur un aperçu de Vercel (ou en local) : « /opening?essai=1 » un faux duel en cours, « ?essai=verdict » un faux verdict,
// « ?essai=vide » (pas encore de duel), « ?essai=avant » (les deux openings du prochain duel, en avant-première),
// « ?essai=absent » (un bot sans duel d'opening), « ?essai=pause » (bot éteint).
// Les vidéos d'essai sont des trailers officiels (ceux qu'AniList donne), pas des openings : seulement pour voir la page.
const ESSAI = (() => {
  const h = location.hostname;
  const permis = h === "localhost" || h === "127.0.0.1" || (h.endsWith(".vercel.app") && h !== "barhaw.vercel.app");
  return permis ? new URLSearchParams(location.search).get("essai") : null;
})();
function donneesEssai(quoi) {
  const t = Date.now();
  const H = 3_600_000;
  if (quoi === "absent") return { absent: true };
  if (quoi === "pause") return { horsLigne: true };
  const op = { cle: "21", titre: "One Piece", image: "https://s4.anilist.co/file/anilistcdn/media/anime/cover/medium/bx21-ELSYx3yMPcKM.jpg", annee: 1999, video: { id: "hafbo5FetlY", debut: 4, duree: 30, chanson: "", chaine: "Essai : un trailer officiel" } };
  const jjk = { cle: "113415", titre: "Jujutsu Kaisen", image: "", annee: 2020, video: { id: "O6qVieflwqs", debut: 3, duree: 30, chanson: "", chaine: "Essai : un trailer officiel" } };
  const tr = { cle: "176496", titre: "Tokyo Revengers", image: "https://s4.anilist.co/file/anilistcdn/media/anime/cover/medium/bx178083-bg7pg6TCHwtG.jpg", annee: 2021, video: { id: "RIyb52EMx8c", debut: 0, duree: 30, chanson: "", chaine: "" } };
  const ap = { cle: "161645", titre: "Les Carnets de l'apothicaire", image: "https://s4.anilist.co/file/anilistcdn/media/anime/cover/medium/bx195516-MJpUZlOberqH.jpg", annee: 2023, video: { id: "fzR82oXbjnY", debut: 0, duree: 30, chanson: "", chaine: "" } };
  const court = (c) => ({ titre: c.titre, image: c.image, chanson: c.video.chanson });
  const base = { actif: true, jour: 6, heure: 20, duree: 24, prochain: t + 6 * 24 * H, historique: [{ gagnant: court(tr), perdant: court(ap), votes: [11, 7], tirage: false, le: t - 7 * 24 * H }] };
  if (quoi === "vide") return { ...base, prochain: t + 26 * H, historique: [], duel: null, dernier: null };
  if (quoi === "avant") return { ...base, prochain: t + 20 * H, historique: [], duel: null, dernier: null, avant: { a: op, b: jjk, le: t + 20 * H } };
  if (quoi === "verdict") return { ...base, duel: null, dernier: { gagnant: jjk, perdant: op, votes: [6, 9], tirage: false, le: t - 40 * 60_000 }, historique: [{ gagnant: court(jjk), perdant: court(op), votes: [6, 9], tirage: false, le: t - 40 * 60_000 }, ...base.historique] };
  return { ...base, prochain: t + 6 * 24 * H + 20 * H, duel: { a: op, b: jjk, le: t - 4 * H, fin: t + 20 * H, lien: "", votes: [12, 9] }, dernier: { gagnant: tr, perdant: ap, votes: [11, 7], tirage: false, le: t - 7 * 24 * H } };
}

// ---------- ce que le bot donne ----------
async function lire() {
  if (ESSAI) return donneesEssai(ESSAI);
  const c = new AbortController();
  const minuteur = setTimeout(() => c.abort(), 12_000);
  try {
    const r = await fetch("/api/public?page=opening", { headers: { Accept: "application/json" }, signal: c.signal });
    return r.ok ? await r.json() : { horsLigne: true };
  } catch { return { horsLigne: true }; } finally { clearTimeout(minuteur); }
}
function comprendre(d) {
  if (!d || typeof d !== "object") return { horsLigne: true };
  if (d.horsLigne) return { horsLigne: true };
  if (d.absent) return { absent: true };
  const cours = d.duel && coteSur(d.duel.a) && coteSur(d.duel.b)
    ? { a: coteSur(d.duel.a), b: coteSur(d.duel.b), fin: Number(d.duel.fin) || 0, lien: sondageSur(d.duel.lien), votes: votesDe(d.duel.votes) }
    : null;
  const dernier = d.dernier && coteSur(d.dernier.gagnant) && coteSur(d.dernier.perdant) && votesDe(d.dernier.votes)
    ? { gagnant: coteSur(d.dernier.gagnant), perdant: coteSur(d.dernier.perdant), votes: votesDe(d.dernier.votes), tirage: Boolean(d.dernier.tirage), le: Number(d.dernier.le) || 0 }
    : null;
  const court = (c) => (texte(c?.titre) ? { titre: texte(c.titre), image: afficheSure(c.image), chanson: texte(c.chanson, 60) } : null);
  // (bot 1.53.1) l'avant-première : les deux openings du prochain duel, dès que le bot les a choisis, avant que le vote ouvre
  const avant = !cours && d.avant && coteSur(d.avant.a) && coteSur(d.avant.b) && Number(d.avant.le) > 0
    ? { a: coteSur(d.avant.a), b: coteSur(d.avant.b), le: Number(d.avant.le) }
    : null;
  return {
    actif: Boolean(d.actif),
    jour: Math.min(6, entier(d.jour)),
    heure: Math.min(23, entier(d.heure)),
    prochain: Number(d.prochain) || 0,
    cours,
    avant,
    dernier,
    historique: (Array.isArray(d.historique) ? d.historique : []).map((h) => (court(h?.gagnant) && court(h?.perdant) && votesDe(h.votes) ? { gagnant: court(h.gagnant), perdant: court(h.perdant), votes: votesDe(h.votes), tirage: Boolean(h.tirage), le: Number(h.le) || 0 } : null)).filter(Boolean).slice(0, 8),
    invite: inviteSure(d?.discord?.lien),
  };
}

// ---------- les morceaux de la page ----------
// l'affiche d'un anime : celle d'AniList ; sans affiche (ou qui ne charge pas), ses initiales
function affiche(c, classe = "") {
  const f = el("figure", { class: `duel-portrait op-affiche${classe ? ` ${classe}` : ""}` });
  const sans = () => { f.classList.add("sans-image"); vider(f, el("span", { class: "duel-initiales", "aria-hidden": "true", text: initiales(c.titre) })); };
  if (!c.image) sans();
  else {
    const img = el("img", { src: c.image, alt: "", loading: "eager", decoding: "async", referrerpolicy: "no-referrer", draggable: "false" });
    img.addEventListener("error", sans, { once: true });
    f.append(img);
  }
  return f;
}
// les barres d'un égaliseur : elles dansent sous l'opening qu'on écoute
const egaliseur = () => el("span", { class: "op-egaliseur", "aria-hidden": "true" }, el("i"), el("i"), el("i"), el("i"), el("i"));
const boutonDiscord = (s, lien, { second = false } = {}) => (lien
  ? el("a", { class: "btn btn-plein", href: lien, target: "_blank", rel: "noopener", text: "Voter sur Discord" })
  : el("a", { class: `btn ${second ? "btn-contour" : "btn-plein"}`, href: s.invite || "/site#discord", ...(s.invite ? { target: "_blank", rel: "noopener" } : {}), text: "Rejoindre le Discord" }));

// L'arène : « duel » : les deux affiches face à face ; « verdict » : le gagnant et le perdant du dernier duel
function arene(s) {
  const v = s.cours || s.avant; // (l'avant-première : les deux openings du prochain duel, face à face comme pendant un duel)
  const h = s.dernier;
  const gauche = v ? v.a : h.gagnant;
  const droite = v ? v.b : h.perdant;
  const camp = (c, cote, { badge = "", classe = "" } = {}) => el("div", { class: `duel-camp ${cote}${classe ? ` ${classe}` : ""}` },
    affiche(c),
    el("div", { class: "duel-plaque" },
      badge ? el("span", { class: "duel-badge", text: badge }) : null,
      el("b", { class: "duel-nom", text: c.titre }),
      el("span", { class: "duel-serie", text: chanson(c) }),
      v ? egaliseur() : null));
  const boite = el("section", { class: `duel-arene ${v ? "duel" : "verdict"}${reduit ? " calme" : ""}`, "aria-label": v ? `${s.cours ? "Le duel d'opening" : `Le prochain duel d'opening, ${quand(s.avant.le)}`} : ${v.a.titre} contre ${v.b.titre}` : `Le verdict du dernier duel d'opening : ${h.gagnant.titre} contre ${h.perdant.titre}` },
    el("div", { class: "duel-fond a", "aria-hidden": "true" }),
    el("div", { class: "duel-fond b", "aria-hidden": "true" }),
    el("div", { class: "duel-traits", "aria-hidden": "true" }),
    el("div", { class: "duel-gouttiere", "aria-hidden": "true" }),
    camp(gauche, "a", { badge: v ? "" : h.tirage ? "Tiré au sort" : "Vainqueur", classe: v ? "" : "gagne" }),
    el("div", { class: "duel-vs", "aria-hidden": "true" }, el("span", { text: v ? "VS" : "K.O." })),
    camp(droite, "b", { classe: v ? "" : "perdu" }),
    el("div", { class: "duel-eclair", "aria-hidden": "true" }));
  return boite;
}

// le score : une seule barre que les deux camps se partagent (comme sur /duel)
function score() {
  const pctA = el("b", { class: "duel-pct a" });
  const pctB = el("b", { class: "duel-pct b" });
  const barre = el("div", { class: "duel-barre" }, el("i", {}));
  const ligne = el("p", { class: "duel-score-texte", "aria-live": "polite" });
  const boite = el("div", { class: "duel-score" }, el("div", { class: "duel-score-ligne" }, pctA, barre, pctB), ligne);
  let avant = "";
  function regler(votes, phrase) {
    const [x, y] = votes || [0, 0];
    const total = x + y;
    const part = total ? Math.round((100 * x) / total) : 50;
    pctA.textContent = total ? `${part} %` : "";
    pctB.textContent = total ? `${100 - part} %` : "";
    barre.style.setProperty("--part", `${total ? Math.min(96, Math.max(4, part)) : 50}%`);
    barre.classList.toggle("aucun", !total); // (pas « vide » : site.css donne une marge aux .vide)
    if (phrase !== avant) { ligne.textContent = phrase; avant = phrase; }
  }
  return { boite, regler };
}
function phraseScore(s) {
  const v = s.cours;
  if (v) {
    if (!v.votes) return "Le score arrive dans un instant.";
    const [x, y] = v.votes;
    if (!x && !y) return "Pas encore de vote : le premier, c'est peut-être toi.";
    return x === y ? `Égalité, ${nombre(x)} partout.` : `${pluriel(Math.max(x, y), "vote")} contre ${nombre(Math.min(x, y))}.`;
  }
  const [x, y] = s.dernier.votes;
  return x === y ? `Égalité, ${nombre(x)} partout : le tirage au sort a choisi ${s.dernier.gagnant.titre}.` : `${pluriel(Math.max(x, y), "vote")} contre ${nombre(Math.min(x, y))}.`;
}
function phraseTemps(s) {
  const t = Date.now();
  const v = s.cours;
  if (v) return v.fin > t ? `Il reste ${duree(v.fin - t)} pour voter.` : "Le vote est fermé : le verdict arrive.";
  if (!s.actif) return "Le duel d'opening est en pause.";
  if (s.avant) return s.avant.le > t + 60_000 ? `Le vote ouvre sur le Discord ${quand(s.avant.le)} : écoute les deux extraits avant.` : "Le vote ouvre sur le Discord dans la minute.";
  if (s.prochain > t + 60_000) return `Prochain duel ${quand(s.prochain)}.`;
  return "Le prochain duel arrive dans la minute.";
}
const votesAffiches = (s) => (s.cours ? s.cours.votes : [Math.max(...s.dernier.votes), Math.min(...s.dernier.votes)]);

// ---------- la platine : les deux extraits, l'un après l'autre ----------
// Le lecteur de YouTube (youtube-nocookie.com), de « debut » à « debut + duree ». En arrivant, le premier extrait part
// sans le son, puis le second ; un clic sur « Mettre le son » ou sur un des deux openings le relance avec le son. Le
// passage au second se fait à la fin de l'extrait (compté depuis le chargement du lecteur) ; un clic arrête l'enchaînement.
const src = (c, son) => `https://www.youtube-nocookie.com/embed/${c.video.id}?start=${c.video.debut}&end=${c.video.debut + c.video.duree}&autoplay=1&rel=0&playsinline=1&iv_load_policy=3${son ? "" : "&mute=1"}`;
function creerPlatine(v, boiteArene) {
  const cadre = el("div", { class: "op-cadre" });
  // (« Mettre le son » sous le lecteur, pas dessus : les boutons de YouTube restent libres)
  const zoneSon = el("div", { class: "op-zone-son" });
  const legende = el("p", { class: "op-legende" });
  const suite = el("p", { class: "op-suite", "aria-live": "polite" });
  const choix = {};
  for (const cote of ["a", "b"]) {
    const c = v[cote];
    choix[cote] = el("button", { type: "button", class: `op-choix ${cote}`, "aria-pressed": "false", onclick: () => jouer(cote, { son: true, enchainer: false }) },
      affiche(c, "mini"),
      el("span", { class: "op-choix-texte" }, el("b", { text: c.titre }), el("small", { text: chanson(c) })),
      el("span", { class: "op-choix-lire", "aria-hidden": "true" }));
  }
  // (sur ordinateur, l'écran à gauche et les deux openings à droite ; sur téléphone, les deux openings puis l'écran)
  const boite = el("section", { class: "carte op-platine", "aria-labelledby": "op-platine-titre" },
    el("h2", { class: "duel-case-titre op-platine-titre", id: "op-platine-titre", text: "Écoute les deux extraits" }),
    el("div", { class: "op-ecran" }, cadre, zoneSon, legende, suite),
    el("div", { class: "op-choix-liste" }, choix.a, choix.b, el("p", { class: "op-aide", text: "Touche un opening pour l'écouter avec le son." })));
  const etat = { cote: "", minuteur: 0, son: false };
  function arreterSuite() { clearTimeout(etat.minuteur); etat.minuteur = 0; suite.textContent = ""; }
  function marquer(cote) {
    for (const k of ["a", "b"]) {
      choix[k].setAttribute("aria-pressed", String(k === cote));
      boiteArene.querySelector(`.duel-camp.${k}`)?.classList.toggle("ecoute", k === cote);
    }
    boite.dataset.cote = cote;
  }
  function decrire(c) {
    const lien = el("a", { href: `https://www.youtube.com/watch?v=${c.video.id}&t=${c.video.debut}s`, target: "_blank", rel: "noopener", text: "sur YouTube" });
    vider(legende, egaliseur(), el("b", { text: `${c.titre} · ${chanson(c)}` }), ` · ${c.video.duree} s`, c.video.chaine ? ` · ${c.video.chaine}` : "", " · ", lien);
  }
  // sans lecteur : la vignette de la vidéo et un grand bouton « Écouter » (avec « réduire les animations », et à la fin)
  function vignette(cote, phrase = "Écouter") {
    const c = v[cote];
    marquer(cote);
    decrire(c);
    const b = el("button", { type: "button", class: "op-vignette", "aria-label": `${phrase} : ${c.titre}, ${chanson(c)}`, onclick: () => jouer(cote, { son: true, enchainer: cote === "a" }) },
      el("img", { src: `https://i.ytimg.com/vi/${c.video.id}/hqdefault.jpg`, alt: "", loading: "lazy", decoding: "async", referrerpolicy: "no-referrer" }),
      el("span", { class: "op-vignette-lire", "aria-hidden": "true" }),
      el("span", { class: "op-vignette-texte", text: phrase }));
    b.querySelector("img").addEventListener("error", (e) => e.target.remove(), { once: true });
    vider(cadre, b);
    zoneSon.replaceChildren();
  }
  function jouer(cote, { son = false, enchainer = false } = {}) {
    arreterSuite();
    const c = v[cote];
    etat.cote = cote;
    etat.son = son;
    marquer(cote);
    decrire(c);
    const lecteur = el("iframe", { src: src(c, son), title: `${c.titre} : ${chanson(c)} (l'extrait du duel d'opening)`, allow: "autoplay; encrypted-media; picture-in-picture; fullscreen", referrerpolicy: "strict-origin-when-cross-origin" });
    const bouton = son ? null : el("button", { type: "button", class: "op-son", onclick: () => jouer(cote, { son: true, enchainer }) }, el("span", { class: "op-son-icone", "aria-hidden": "true" }), "Mettre le son");
    vider(cadre, lecteur);
    vider(zoneSon, bouton, bouton ? el("span", { class: "op-son-note", text: "Ton navigateur lance la vidéo sans le son : un clic, et c'est parti." }) : null);
    boite.classList.toggle("muet", !son);
    if (enchainer && cote === "a") {
      suite.textContent = `Ensuite : ${v.b.titre}, ${chanson(v.b)}.`;
      lecteur.addEventListener("load", () => {
        clearTimeout(etat.minuteur);
        etat.minuteur = setTimeout(() => { if (boite.isConnected && etat.cote === "a") jouer("b", { son: etat.son, enchainer: false }); }, (c.video.duree + 1.5) * 1000);
      }, { once: true });
    }
  }
  return {
    boite,
    // en arrivant : le premier extrait part tout seul, sans le son ; avec « réduire les animations », la vignette
    demarrer() { if (reduit) vignette("a"); else jouer("a", { son: false, enchainer: true }); },
    arreter() { arreterSuite(); cadre.replaceChildren(); zoneSon.replaceChildren(); },
  };
}

// ---------- la victoire : une animation pour le gagnant, puis son extrait (le panneau de /duel, duel.css) ----------
const theatre = { boite: null, minuteurs: [], depuis: null };
let victoireJouee = "";
function creerTheatre() {
  const d = el("dialog", { class: "duel-victoire", "aria-labelledby": "dv-titre" });
  d.addEventListener("click", (e) => { if (e.target === d) d.close(); });
  d.addEventListener("close", () => {
    theatre.minuteurs.forEach(clearTimeout);
    theatre.minuteurs = [];
    d.querySelector(".dv-cadre")?.replaceChildren();
    d.classList.remove("dv-joue");
    document.documentElement.classList.remove("dv-ouvert");
    const retour = theatre.depuis?.isConnected ? theatre.depuis : document.querySelector(".duel-scene-bouton, .duel-actions .btn");
    retour?.focus?.({ preventScroll: true });
  });
  document.body.append(d);
  theatre.boite = d;
  return d;
}
function resultat(h) {
  const [x, y] = h.votes;
  if (h.tirage) return `Égalité, ${nombre(x)} partout : choisi par le tirage au sort contre ${h.perdant.titre}.`;
  return `A battu ${h.perdant.titre}, ${pluriel(Math.max(x, y), "vote")} contre ${nombre(Math.min(x, y))}.`;
}
function ouvrirVictoire(h, { auto = false, depuis = null } = {}) {
  const d = theatre.boite || creerTheatre();
  if (d.open) d.close();
  theatre.depuis = depuis;
  const g = h.gagnant;
  const cadre = el("div", { class: "dv-cadre" });
  const jouer = (muet) => {
    theatre.minuteurs.forEach(clearTimeout);
    theatre.minuteurs = [];
    cadre.replaceChildren();
    d.classList.remove("dv-joue");
    const lecteur = () => el("iframe", { src: src(g, !muet), title: `${g.titre} : ${chanson(g)} (la victoire du duel d'opening)`, allow: "autoplay; encrypted-media; picture-in-picture; fullscreen", referrerpolicy: "strict-origin-when-cross-origin" });
    if (reduit) { cadre.append(lecteur()); return; }
    void d.offsetWidth; // (relance les animations)
    d.classList.add("dv-joue");
    theatre.minuteurs.push(setTimeout(() => cadre.append(lecteur()), 2150));
  };
  vider(d,
    el("div", { class: "dv-flash", "aria-hidden": "true" }),
    el("div", { class: "dv-rayons", "aria-hidden": "true" }),
    el("div", { class: "dv-heros", "aria-hidden": "true" },
      affiche(g, "dv-grand"),
      el("b", { class: "dv-tampon", text: "VICTOIRE !" }),
      el("span", { class: "dv-heros-nom", text: g.titre })),
    el("div", { class: `dv-scene${reduit ? " calme" : ""}` },
      el("div", { class: "dv-tete" },
        affiche(g, "petit or"),
        el("div", { class: "dv-tete-texte" },
          el("h2", { id: "dv-titre", text: `La victoire de ${g.titre}` }),
          el("p", { text: resultat(h) })),
        el("button", { type: "button", class: "dv-fermer", "aria-label": "Fermer", onclick: () => d.close() })),
      cadre,
      el("p", { class: "dv-legende" }, el("b", { text: chanson(g) }), g.video.chaine ? ` · ${g.video.chaine}` : "", " · ", el("a", { href: `https://www.youtube.com/watch?v=${g.video.id}&t=${g.video.debut}s`, target: "_blank", rel: "noopener", text: "sur YouTube" })),
      auto ? el("p", { class: "dv-son", text: "Lancé sans le son : « Revoir la victoire » le relance avec." }) : null,
      el("div", { class: "dv-boutons" },
        el("button", { type: "button", class: "btn btn-plein btn-petit", text: "Revoir la victoire", onclick: (e) => { e.currentTarget.closest(".dv-scene")?.querySelector(".dv-son")?.remove(); jouer(false); } }),
        el("button", { type: "button", class: "btn btn-contour btn-petit", text: "Fermer", onclick: () => d.close() }))));
  document.documentElement.classList.add("dv-ouvert");
  d.showModal();
  jouer(auto);
}
// la vignette de la victoire (sous le dernier duel) : elle ouvre le panneau
function boutonVictoire(h) {
  const g = h.gagnant;
  const b = el("button", { type: "button", class: "duel-scene-bouton", "aria-haspopup": "dialog", "aria-label": `Voir la victoire de ${g.titre} : ${chanson(g)}, ${g.video.duree} secondes` },
    el("span", { class: "duel-scene-image", "aria-hidden": "true" },
      el("img", { src: `https://i.ytimg.com/vi/${g.video.id}/hqdefault.jpg`, alt: "", loading: "lazy", decoding: "async", referrerpolicy: "no-referrer" }),
      el("i", { class: "duel-scene-lire" })),
    el("span", { class: "duel-scene-texte", "aria-hidden": "true" },
      el("b", { text: `La victoire de ${g.titre}` }),
      el("small", { text: `${chanson(g)} · ${g.video.duree} s` })));
  b.addEventListener("click", () => ouvrirVictoire(h, { depuis: b }));
  b.querySelector("img").addEventListener("error", (e) => e.target.remove(), { once: true });
  return b;
}

// le bas de la page : le dernier vainqueur (pendant un duel) et les derniers duels
const dateDe = (t) => new Date(t).toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long", timeZone: "Europe/Paris" }).replace(/ 1 /, " 1er ");
function bas(s) {
  const prochain = !s.cours && !s.avant && s.actif && s.prochain > Date.now()
    ? el("section", { class: "carte duel-case", "aria-labelledby": "op-prochain-titre" },
      el("h2", { class: "duel-case-titre", id: "op-prochain-titre", text: "Le prochain duel" }),
      el("p", { class: "duel-note" }, el("b", { text: `${dateDe(s.prochain).replace(/^./, (x) => x.toUpperCase())} à ${heureDe(s.prochain)} h` }), " : deux nouveaux openings face à face sur le Discord, et 24 heures pour voter."),
      el("p", { class: "duel-note", text: "Les anime les plus suivis passent en premier, puis on descend dans la liste, semaine après semaine." }))
    : null;
  const dernier = (s.cours || s.avant) && s.dernier
    ? el("section", { class: "carte duel-case", "aria-labelledby": "op-dernier-titre" },
      el("h2", { class: "duel-case-titre", id: "op-dernier-titre", text: "Au dernier duel" }),
      el("div", { class: "duel-ligne" }, affiche(s.dernier.gagnant, "petit or"), el("p", { class: "duel-note", text: `${s.dernier.gagnant.titre} (${chanson(s.dernier.gagnant)}). ${resultat(s.dernier)}` })),
      boutonVictoire(s.dernier))
    : null;
  const liste = el("section", { class: "carte duel-case", "aria-labelledby": "op-histoire-titre" },
    el("h2", { class: "duel-case-titre", id: "op-histoire-titre", text: "Les derniers duels" }),
    s.historique.length
      ? el("ol", { class: "op-histoire" }, s.historique.map((h) => el("li", {},
        affiche(h.gagnant, "mini"),
        el("div", {},
          el("b", { class: "duel-ligne-nom", text: h.gagnant.titre }),
          el("span", { class: "duel-ligne-serie", text: [h.gagnant.chanson ? `« ${h.gagnant.chanson} »` : "", `contre ${h.perdant.titre}`, h.tirage ? `tirage au sort à ${nombre(h.votes[0])} partout` : `${nombre(Math.max(...h.votes))} à ${nombre(Math.min(...h.votes))}`].filter(Boolean).join(" · ") })),
        el("span", { class: "op-histoire-date", text: h.le ? new Date(h.le).toLocaleDateString("fr-FR", { day: "numeric", month: "short", timeZone: "Europe/Paris" }) : "" }))))
      : el("p", { class: "duel-note", text: "Le premier verdict tombe un dimanche à 20 h : les duels s'empilent ici, semaine après semaine." }));
  return el("div", { class: "duel-bas" }, dernier || prochain, liste);
}

// ---------- la page ----------
let vue = null; // { cle, boite, platine, score, temps, actions, zoneBas }
let etat = null;
function entree() {
  if (!vue || reduit) return;
  vue.boite.classList.remove("entree");
  void vue.boite.offsetWidth;
  vue.boite.classList.add("entree");
}
function rendre(d) {
  const z = $("opening-app");
  if (!z) return;
  const s = comprendre(d);
  etat = s;
  const message = (titre, phrase, lien = true) => {
    vue?.platine?.arreter();
    vue = null;
    document.title = "Duel d'opening · Barhaw";
    vider(z,
      ESSAI ? el("p", { class: "duel-essai", role: "note", text: "Essai : pour voir la page. Le vrai duel vient du bot." }) : null,
      el("div", { class: "carte duel-vide" }, el("b", { text: titre }), el("p", { text: phrase }), lien ? el("a", { class: "btn btn-plein", href: s?.invite || "/site#discord", ...(s?.invite ? { target: "_blank", rel: "noopener" } : {}), text: "Rejoindre le Discord" }) : null));
  };
  if (s.horsLigne) return message("Le bot fait une pause", "Il ne répond pas pour l'instant : le duel d'opening revient dans un moment.", false);
  if (s.absent) return message("Le duel d'opening arrive bientôt ici", "Tous les samedis à 20 h, deux openings d'anime face à face sur le Discord Barhaw : tu écoutes, tu votes, et le gagnant est annoncé le dimanche.");
  if (!s.cours && !s.avant && !s.dernier) {
    return message("Le premier duel d'opening arrive", s.actif && s.prochain ? `Il part sur le Discord ${quand(s.prochain)} : deux openings, un sondage, et le verdict le lendemain.` : "Il part sur le Discord un samedi à 20 h : deux openings, un sondage, et le verdict le lendemain.");
  }
  const v = s.cours;
  const av = !v ? s.avant : null; // l'avant-première (passe devant le verdict de la semaine d'avant)
  const cle = v ? `duel:${v.a.titre}:${v.b.titre}:${v.fin}:${v.a.video.id}:${v.b.video.id}` : av ? `avant:${av.a.titre}:${av.b.titre}:${av.le}:${av.a.video.id}:${av.b.video.id}` : `verdict:${s.dernier.gagnant.titre}:${s.dernier.perdant.titre}:${s.dernier.le}`;
  const nouvelle = !vue || vue.cle !== cle;
  if (nouvelle) {
    vue?.platine?.arreter();
    const boite = arene(s);
    const sc = av ? null : score(); // (pas de score avant le vote)
    const temps = el("p", { class: "duel-temps" });
    const actions = el("div", { class: "duel-actions" });
    const platine = v || av ? creerPlatine(v || av, boite) : null;
    vue = { cle, boite, platine, score: sc, temps, actions, zoneBas: el("div", {}) };
    vider(z,
      ESSAI ? el("p", { class: "duel-essai", role: "note", text: "Essai : un faux duel, pour voir la page (les vidéos sont des trailers, pas des openings). Le vrai duel vient du bot." }) : null,
      av ? el("p", { class: "op-avant" }, el("b", { text: "En avant-première" }), ` : les deux openings du duel de ${quand(av.le)}.`) : null,
      boite,
      platine?.boite,
      el("div", { class: `carte duel-bandeau${av ? " op-bandeau-avant" : ""}` }, sc?.boite, el("div", { class: "duel-pied" }, temps, actions)),
      vue.zoneBas);
    document.title = v ? `${v.a.titre} contre ${v.b.titre} · Duel d'opening · Barhaw` : av ? `Avant-première : ${av.a.titre} contre ${av.b.titre} · Duel d'opening · Barhaw` : "Duel d'opening · Barhaw";
  }
  vue.score?.regler(votesAffiches(s), phraseScore(s));
  vue.temps.textContent = phraseTemps(s);
  vider(vue.actions,
    v ? boutonDiscord(s, v.lien) : av ? boutonDiscord(s, "") : el("button", { type: "button", class: "btn btn-plein", "aria-haspopup": "dialog", text: `La victoire de ${s.dernier.gagnant.titre}`, onclick: (e) => ouvrirVictoire(s.dernier, { depuis: e.currentTarget }) }),
    v || av ? null : boutonDiscord(s, "", { second: true }));
  vider(vue.zoneBas, bas(s));
  if (nouvelle) {
    entree();
    vue.platine?.demarrer();
    // le verdict : la victoire s'ouvre toute seule le premier jour (une fois par chargement de la page, pas avec
    // « réduire les animations ») ; en arrivant par le bouton du Discord (/opening#victoire), à toute heure
    const h = s.dernier;
    const parDiscord = location.hash === "#victoire";
    if (parDiscord) history.replaceState(null, "", `${location.pathname}${location.search}`);
    const frais = h && Date.now() - h.le < 24 * 3_600_000;
    if (h && !v && ((frais && !reduit) || parDiscord) && victoireJouee !== cle) {
      setTimeout(() => {
        if (vue?.cle !== cle || document.hidden || theatre.boite?.open || victoireJouee === cle) return;
        victoireJouee = cle;
        ouvrirVictoire(h, { auto: true });
      }, reduit ? 400 : 1600);
    }
  }
}

let enCours = false;
async function charger() {
  if (enCours) return;
  enCours = true;
  try { rendre(await lire()); } finally { enCours = false; }
}
// le temps qui reste, remis à jour chaque demi-minute sans rien redemander
setInterval(() => { if (vue && etat && (etat.cours || etat.avant || etat.dernier) && !document.hidden) { vue.temps.textContent = phraseTemps(etat); vue.score?.regler(votesAffiches(etat), phraseScore(etat)); } }, 30_000);
// le bot relit le score toutes les 2 minutes pendant le vote : la page le redemande chaque minute (Vercel garde 30 s)
setInterval(() => { if (!document.hidden) charger(); }, 60_000);
document.addEventListener("visibilitychange", () => { if (!document.hidden) charger(); });
charger();
