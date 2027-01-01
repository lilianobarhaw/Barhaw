// DEVINE LE PERSO DU JOUR (la page /devine) : le jeu du Discord Barhaw (/devine côté bot, lib/devine.js), à jouer ici aussi.
//   · Chaque jour à minuit, le bot cache un perso d'anime (un de ceux du duel du jour). 6 essais : le 1er indice est donné
//     tout de suite, et chaque essai raté en donne un de plus. Un essai du même anime que le perso caché est marqué en or.
//   · Connecté avec Discord (et membre du serveur), c'est la même partie que sur Discord : le bot la garde, et elle compte
//     pour le classement du mois. Sans compte, on joue quand même : les essais du jour restent dans le navigateur
//     (localStorage, la clé « barhaw-devine ») et ne comptent pas.
//   · Tout vient du bot (à partir de la 1.51.0) : GET /api/public?page=devine (le numéro du jour, le 1er indice, les noms
//     qu'on peut proposer, le compte du jour, la réponse d'hier, le classement du mois) et POST /api/public?page=devine
//     (un essai → la partie : ses essais, ses indices, la fin). La page ne connaît le perso caché qu'à la fin de la partie.
//   · Les images sont celles d'AniList, chargées depuis ses serveurs : le site n'en garde aucune. Tout ce qui vient du bot
//     est mis dans la page comme du texte.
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
const texte = (x, max = 80) => String(x ?? "").replace(/\s+/g, " ").trim().slice(0, max);
const IMAGES = "https://s4.anilist.co/file/anilistcdn/character/"; // les images des persos : chez AniList, nulle part ailleurs
const imageSure = (u) => (typeof u === "string" && u.startsWith(IMAGES) && /^[A-Za-z0-9._/:-]+$/.test(u) ? u : "");
const inviteSure = (u) => (/^https:\/\/(?:discord\.gg|discord\.com\/invite)\/[A-Za-z0-9-]+$/.test(String(u || "")) ? String(u) : "");
const initiales = (nom) => nom.split(/[\s.]+/).filter(Boolean).slice(0, 2).map((m) => m[0]).join("").toUpperCase();
const ordinal = (r) => (r === 1 ? "1er" : `${r}e`);
const CONNEXION = "/api/auth/login?retour=devine";
const CLE_LOCALE = "barhaw-devine";
function duree(ms) {
  const m = Math.max(0, Math.round(ms / 60_000));
  if (m < 1) return "moins d'une minute";
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60);
  return m % 60 ? `${h} h ${String(m % 60).padStart(2, "0")}` : `${h} h`;
}

// chercher un nom : le début du nom, puis le début d'un mot, puis n'importe où, puis la série (comme /devine sur Discord)
const normaliser = (s) => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
function chercher(liste, tape, max = 8) {
  const q = normaliser(tape);
  if (!q) return [];
  const notes = [];
  for (const p of liste) {
    const n = p.cle;
    const note = n === q ? 0 : n.startsWith(q) ? 1 : n.split(" ").some((m) => m.startsWith(q)) ? 2 : n.includes(q) ? 3 : p.cleSerie.includes(q) ? 4 : -1;
    if (note >= 0) notes.push([note, p]);
  }
  return notes.sort((a, b) => a[0] - b[0] || a[1].rang - b[1].rang).slice(0, max).map(([, p]) => p);
}

// ---------- l'essai (jamais sur le vrai site) ----------
// Sur un aperçu de Vercel (ou en local), « /devine?essai=1 » montre une partie d'exemple jouée sans le bot (le perso caché
// est Luffy), « ?essai=encours », « fini », « perdu », « connecte » (un membre avec ses points), « pasmembre », « absent »,
// « pause » et « attente » les autres états. Sur barhaw.vercel.app : ignoré.
const ESSAI = (() => {
  const h = location.hostname;
  const permis = h === "localhost" || h === "127.0.0.1" || (h.endsWith(".vercel.app") && h !== "barhaw.vercel.app");
  return permis ? new URLSearchParams(location.search).get("essai") : null;
})();
const ESSAI_PERSOS = [
  [40, "Monkey D. Luffy", "One Piece", "b40-MNypXsxSRb1R.png"], [62, "Roronoa Zoro", "One Piece", ""], [723, "Nami", "One Piece", ""], [305, "Sanji", "One Piece", ""],
  [309, "Tony Tony Chopper", "One Piece", "b309-H64NhbJ2ywIQ.jpg"], [127691, "Satoru Gojo", "Jujutsu Kaisen", "b127691-9zqh1xpIubn7.png"], [913, "Vegeta", "Dragon Ball", "b913-NIFkKazWM8VO.png"],
  [246, "Son Goku", "Dragon Ball", ""], [6, "Rukia Kuchiki", "Bleach", ""], [907, "Byakuya Kuchiki", "Bleach", ""], [5, "Ichigo Kurosaki", "Bleach", ""], [27, "Killua Zoldyck", "Hunter x Hunter", ""],
  [71, "L", "Death Note", ""], [10138, "Thorfinn", "Vinland Saga", ""], [126948, "Nero", "Black Clover", ""], [127212, "Yuji Itadori", "Jujutsu Kaisen", ""],
].map(([id, nom, serie, f]) => ({ id, nom, serie, image: f ? `${IMAGES}large/${f}` : "" }));
const ESSAI_INDICES = [
  { sorte: "qui", titre: "Qui ?", texte: "C'est un homme, personnage principal de sa série." },
  { sorte: "univers", titre: "Son univers", texte: "Action, aventure et comédie · première apparition en 1997." },
  { sorte: "naissance", titre: "Son anniversaire", texte: "Le 5 mai · 17 à 19 ans." },
  { sorte: "japonais", titre: "En japonais", texte: "モンキー・D・ルフィ" },
  { sorte: "serie", titre: "Sa série", texte: "One Piece." },
  { sorte: "trous", titre: "Son nom à trous", texte: "M••••• D. L••••" },
];
const essaiEtat = { ids: { encours: [62, 913], fini: [62, 913, 40], perdu: [6, 62, 723, 913, 127691, 907], connecte: [913, 40] }[ESSAI] || [] };
function essaiPublic() {
  if (ESSAI === "absent") return { absent: true };
  if (ESSAI === "pause") return { actif: false, pret: false };
  if (ESSAI === "attente") return { actif: true, pret: false };
  const t = Date.now();
  const minuit = new Date(); minuit.setHours(24, 0, 0, 0);
  return {
    actif: true, pret: true, n: 12, max: 6, prochain: minuit.getTime(), indice: ESSAI_INDICES[0], persos: ESSAI_PERSOS,
    compte: { joueurs: 23, trouve: 14, moyenne: 3.4 },
    hier: { n: 11, perso: { id: 6, nom: "Rukia Kuchiki", serie: "Bleach", image: "" }, joueurs: 21, trouve: 9 },
    classement: { mois: "décembre", joueurs: 17, top: [["Kenzo", 42, 6], ["Mila", 38, 2], ["Dario", 31, 0], ["Sakura_77", 27, 4], ["Noé", 22, 1], ["Ylan", 18, 0], ["Ines", 15, 3], ["Tom", 11, 0], ["Lou", 9, 1], ["Raph", 6, 0]].map(([nom, pts, serie], k) => ({ rang: k + 1, nom, pts, serie })) },
    champion: { mois: "novembre", nom: "Kenzo", pts: 96 },
    t,
  };
}
function essaiJouer(perso) {
  const cache = 40;
  const parId = new Map(ESSAI_PERSOS.map((p) => [p.id, p]));
  let erreur = "";
  const fini = () => essaiEtat.ids.includes(cache) || essaiEtat.ids.length >= 6;
  if (perso) {
    if (fini()) erreur = "fini";
    else if (!parId.has(perso)) erreur = "inconnu";
    else if (essaiEtat.ids.includes(perso)) erreur = "deja";
    else essaiEtat.ids.push(perso);
  }
  const essais = essaiEtat.ids.map((id) => ({ ...parId.get(id), trouve: id === cache, meme: id !== cache && parId.get(id).serie === "One Piece" }));
  const trouve = essaiEtat.ids.includes(cache);
  const fin = trouve || essais.length >= 6 ? { trouve, n: essais.length, points: trouve ? 7 - essais.length : 0, perso: parId.get(cache) } : null;
  const rates = essais.filter((e) => !e.trouve).length;
  const membre = ESSAI === "connecte";
  return {
    pret: true, n: 12, max: 6, indices: ESSAI_INDICES.slice(0, fin ? 6 : Math.min(6, 1 + rates)), essais, ids: [...essaiEtat.ids], fin,
    compte: membre ? "membre" : "invite", ...(membre ? { moi: { mois: "décembre", pts: fin?.trouve ? 47 : 42, rang: 1, serie: fin?.trouve ? 7 : 6, meilleure: 9, jouees: 30, trouvees: 26 } } : {}),
    ...(ESSAI === "pasmembre" ? { pasMembre: true } : {}), connecte: membre || ESSAI === "pasmembre", ...(erreur ? { erreur } : {}),
  };
}

// ---------- ce qui vient du bot (et du site) ----------
async function demander(url, options = {}) {
  const c = new AbortController();
  const minuteur = setTimeout(() => c.abort(), 12_000);
  try {
    const r = await fetch(url, { ...options, headers: { Accept: "application/json", ...(options.headers || {}) }, signal: c.signal, credentials: "same-origin" });
    return r.ok ? await r.json() : { horsLigne: true, statut: r.status };
  } catch { return { horsLigne: true }; } finally { clearTimeout(minuteur); }
}
const lirePublic = () => (ESSAI ? Promise.resolve(essaiPublic()) : demander("/api/public?page=devine"));
const lireMoi = () => (ESSAI ? Promise.resolve({ connecte: ESSAI === "connecte" || ESSAI === "pasmembre", nom: ESSAI === "connecte" ? "Kenzo" : "Visiteur" }) : demander("/api/moi"));
function envoyer(ids, perso = 0) {
  if (ESSAI) return Promise.resolve(essaiJouer(perso));
  return demander("/api/public?page=devine", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ essais: ids, perso }) });
}
// le Discord (l'invitation) : celle que la page d'accueil reçoit du bot, si elle est là
let invite = "";
async function lireInvite() {
  if (ESSAI) return;
  const d = await demander("/api/public");
  invite = inviteSure(d?.discord?.lien);
}

function persoSur(p) {
  const nom = texte(p?.nom);
  return nom && Number.isInteger(p?.id) ? { id: p.id, nom, serie: texte(p.serie), image: imageSure(p.image) } : null;
}
const indiceSur = (x) => (x && texte(x.texte, 160) ? { sorte: texte(x.sorte, 20), titre: texte(x.titre, 40), texte: texte(x.texte, 160) } : null);
// la partie publique → ce qu'il faut pour la page, nettoyé (null : rien d'utilisable)
function comprendrePublic(d) {
  if (!d || typeof d !== "object") return null;
  const persos = (Array.isArray(d.persos) ? d.persos : []).map(persoSur).filter(Boolean).slice(0, 2000)
    .map((p, rang) => ({ ...p, rang, cle: normaliser(p.nom), cleSerie: normaliser(p.serie) }));
  const top = (Array.isArray(d.classement?.top) ? d.classement.top : []).map((l) => (texte(l?.nom, 40) ? { rang: Math.max(1, entier(l.rang)), nom: texte(l.nom, 40), pts: entier(l.pts), serie: entier(l.serie) } : null)).filter(Boolean).slice(0, 10);
  const hier = d.hier && persoSur(d.hier.perso) ? { n: entier(d.hier.n), perso: persoSur(d.hier.perso), joueurs: entier(d.hier.joueurs), trouve: entier(d.hier.trouve) } : null;
  return {
    actif: d.actif !== false,
    pret: Boolean(d.pret) && persos.length > 0,
    n: entier(d.n),
    max: entier(d.max) || 6,
    prochain: Number(d.prochain) || 0,
    indice: indiceSur(d.indice),
    persos,
    parId: new Map(persos.map((p) => [p.id, p])),
    compte: d.compte ? { joueurs: entier(d.compte.joueurs), trouve: entier(d.compte.trouve), moyenne: Number(d.compte.moyenne) || 0 } : null,
    hier,
    classement: { mois: texte(d.classement?.mois, 20), top, joueurs: entier(d.classement?.joueurs) },
    champion: d.champion && texte(d.champion.nom, 40) ? { mois: texte(d.champion.mois, 20), nom: texte(d.champion.nom, 40), pts: entier(d.champion.pts) } : null,
  };
}
function comprendrePartie(v, max) {
  if (!v || typeof v !== "object" || !v.pret) return null;
  const essais = (Array.isArray(v.essais) ? v.essais : []).map((e) => { const p = persoSur(e); return p ? { ...p, trouve: Boolean(e.trouve), meme: Boolean(e.meme) } : null; }).filter(Boolean).slice(0, max);
  const fin = v.fin && persoSur(v.fin.perso) ? { trouve: Boolean(v.fin.trouve), n: entier(v.fin.n), points: entier(v.fin.points), perso: persoSur(v.fin.perso) } : null;
  const moi = v.moi && typeof v.moi === "object" ? { mois: texte(v.moi.mois, 20), pts: entier(v.moi.pts), rang: entier(v.moi.rang), serie: entier(v.moi.serie) } : null;
  return {
    n: entier(v.n),
    indices: (Array.isArray(v.indices) ? v.indices : []).map(indiceSur).filter(Boolean).slice(0, max),
    essais,
    ids: (Array.isArray(v.ids) ? v.ids : []).filter(Number.isInteger).slice(0, max),
    fin,
    membre: v.compte === "membre",
    pasMembre: Boolean(v.pasMembre),
    moi,
    erreur: texte(v.erreur, 20),
  };
}

// ---------- les essais gardés dans le navigateur (sans compte) ----------
function lireLocal(n) {
  try {
    const x = JSON.parse(localStorage.getItem(CLE_LOCALE) || "null");
    return x && x.n === n && Array.isArray(x.ids) ? x.ids.filter(Number.isInteger).slice(0, 8) : [];
  } catch { return []; }
}
function ecrireLocal(n, ids) {
  if (ESSAI) return;
  try { localStorage.setItem(CLE_LOCALE, JSON.stringify({ n, ids })); } catch { /* navigation privée : la partie dure le temps de la page */ }
}

// ---------- les morceaux de la page ----------
// le portrait d'un perso : son image chez AniList ; sans image (ou qui ne charge pas), ses initiales sur une trame
function portrait(p, classe = "") {
  const f = el("figure", { class: `dv-portrait${classe ? ` ${classe}` : ""}` });
  const sans = () => { f.classList.add("sans-image"); vider(f, el("span", { class: "dv-initiales", "aria-hidden": "true", text: initiales(p.nom) })); };
  if (!p.image) sans();
  else {
    // (les petites images des propositions se chargent quand on les voit ; les autres tout de suite)
    const img = el("img", { src: p.image, alt: "", loading: classe === "mini" ? "lazy" : "eager", decoding: "async", referrerpolicy: "no-referrer", draggable: "false" });
    img.addEventListener("error", sans, { once: true });
    f.append(img);
  }
  return f;
}
const etatEssai = (e) => (e.trouve ? "trouve" : e.meme ? "meme" : "rate");
const motEssai = (e) => (e.trouve ? "Trouvé !" : e.meme ? "Même série" : "Raté");

let pub = null; // la partie publique
let partie = null; // ma partie (ce que le bot répond)
let compteSite = { connecte: false, nom: "" };
let vue = null; // les morceaux de la page déjà construits
let finVue = ""; // la fin déjà montrée (pour ne jouer la révélation qu'une fois)

function message(titre, phrase, { discord = true } = {}) {
  vue = null;
  vider($("devine-app"), el("div", { class: "carte dv-vide" },
    el("b", { text: titre }), el("p", { text: phrase }),
    discord ? el("a", { class: "btn btn-plein", href: invite || "/discord", ...(invite ? { target: "_blank", rel: "noopener" } : {}), text: "Rejoindre le Discord" }) : null));
}

// La case mystère : la trame et le « ? » ; à la fin, le portrait du perso et le tampon.
function caseMystere() {
  const boite = el("figure", { class: "dv-mystere", "aria-label": "Le perso caché" });
  const numero = el("span", { class: "dv-numero" });
  const fond = el("div", { class: "dv-mystere-fond", "aria-hidden": "true" }, el("span", { class: "dv-point", text: "?" }));
  const revele = el("div", { class: "dv-mystere-revele" });
  const tampon = el("span", { class: "dv-tampon", "aria-hidden": "true" });
  boite.append(fond, revele, tampon, numero);
  return { boite, numero, revele, tampon };
}

function construire() {
  const z = $("devine-app");
  const mystere = caseMystere();
  const cases = el("ol", { class: "dv-cases", "aria-label": "Tes essais" });
  const compteEssais = el("p", { class: "dv-compte-essais" });
  const indices = el("ol", { class: "dv-indices" });
  const champ = el("input", {
    id: "dv-champ", class: "dv-champ", type: "text", autocomplete: "off", autocapitalize: "words", spellcheck: "false", enterkeyhint: "go",
    role: "combobox", "aria-autocomplete": "list", "aria-expanded": "false", "aria-controls": "dv-propositions", placeholder: "Tape un nom de perso…",
  });
  const bouton = el("button", { type: "submit", class: "btn btn-plein dv-essayer", text: "Essayer" });
  const propositions = el("ul", { id: "dv-propositions", class: "dv-propositions", role: "listbox", "aria-label": "Les persos qui correspondent", hidden: true });
  const annonce = el("p", { class: "dv-annonce", "aria-live": "polite" });
  const formulaire = el("form", { class: "dv-saisie", autocomplete: "off", onsubmit: (e) => { e.preventDefault(); valider(); } },
    el("label", { class: "dv-label", for: "dv-champ", text: "Ton essai" }),
    el("div", { class: "dv-ligne-saisie" }, el("div", { class: "dv-champ-boite" }, champ, propositions), bouton),
    annonce);
  const essais = el("ul", { class: "dv-essais", "aria-label": "Tes essais, du premier au dernier" });
  const fin = el("section", { class: "dv-fin", "aria-live": "polite", hidden: true });
  const compte = el("div", { class: "dv-compte" });
  const bas = el("div", { class: "dv-bas" });
  const plateau = el("section", { class: "carte dv-plateau", "aria-label": "La partie du jour" },
    el("div", { class: "dv-gauche" }, mystere.boite, el("div", { class: "dv-cases-boite" }, cases, compteEssais)),
    el("div", { class: "dv-droite" },
      el("h2", { class: "dv-titre-indices", text: "Les indices" }),
      indices, fin, formulaire, essais, compte));
  vider(z,
    ESSAI ? el("p", { class: "dv-essai", role: "note", text: "Essai : une partie d'exemple jouée sans le bot (le perso caché est Luffy). La vraie partie vient du bot." }) : null,
    plateau, bas);
  vue = { mystere, cases, compteEssais, indices, champ, bouton, propositions, annonce, formulaire, essais, fin, compte, bas, n: pub.n };
  brancherSaisie();
}

// ---------- la saisie : le champ et ses propositions (une liste à choix, au clavier ou au doigt) ----------
let choix = []; // les propositions affichées
let actif = -1; // celle qui est en surbrillance
function fermerPropositions() {
  if (!vue) return;
  vue.propositions.hidden = true;
  vue.champ.setAttribute("aria-expanded", "false");
  vue.champ.removeAttribute("aria-activedescendant");
  choix = [];
  actif = -1;
}
function montrerPropositions() {
  const deja = new Set(partie?.ids || []);
  choix = chercher(pub.persos.filter((p) => !deja.has(p.id)), vue.champ.value, 8);
  actif = choix.length ? 0 : -1;
  if (!vue.champ.value.trim()) { fermerPropositions(); return; }
  vider(vue.propositions, choix.length
    ? choix.map((p, k) => el("li", { id: `dv-prop-${p.id}`, class: "dv-proposition", role: "option", "aria-selected": k === actif ? "true" : "false", onmousedown: (e) => e.preventDefault(), onclick: () => essayer(p) },
      portrait(p, "mini"), el("span", { class: "dv-prop-texte" }, el("b", { text: p.nom }), p.serie ? el("span", { text: p.serie }) : null)))
    : [el("li", { class: "dv-proposition aucune", role: "option", "aria-disabled": "true", text: "Aucun perso de la liste ne porte ce nom." })]);
  const premiere = vue.propositions.hidden;
  vue.propositions.hidden = false;
  vue.champ.setAttribute("aria-expanded", "true");
  surligner();
  // la liste juste ouverte sort de l'écran : on la remonte, sans plus
  if (premiere && vue.propositions.getBoundingClientRect().bottom > window.innerHeight) vue.propositions.scrollIntoView({ block: "nearest", behavior: reduit ? "auto" : "smooth" });
}
function surligner() {
  [...vue.propositions.children].forEach((li, k) => li.setAttribute("aria-selected", k === actif ? "true" : "false"));
  const p = choix[actif];
  if (p) { vue.champ.setAttribute("aria-activedescendant", `dv-prop-${p.id}`); $(`dv-prop-${p.id}`)?.scrollIntoView?.({ block: "nearest" }); }
  else vue.champ.removeAttribute("aria-activedescendant");
}
function brancherSaisie() {
  vue.champ.addEventListener("input", montrerPropositions);
  vue.champ.addEventListener("focus", () => { if (vue.champ.value.trim()) montrerPropositions(); });
  vue.champ.addEventListener("blur", () => setTimeout(fermerPropositions, 120));
  vue.champ.addEventListener("keydown", (e) => {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      if (vue.propositions.hidden) montrerPropositions();
      if (!choix.length) return;
      e.preventDefault();
      actif = (actif + (e.key === "ArrowDown" ? 1 : choix.length - 1)) % choix.length;
      surligner();
    } else if (e.key === "Escape") {
      if (!vue.propositions.hidden) { e.preventDefault(); fermerPropositions(); }
    } else if (e.key === "Enter" && !vue.propositions.hidden && choix[actif]) {
      e.preventDefault();
      essayer(choix[actif]);
    }
  });
}
// « Essayer » sans choisir dans la liste : le perso dont le nom est exactement celui tapé, ou la seule proposition
function valider() {
  const tape = normaliser(vue.champ.value);
  if (!tape) { dire("Tape un nom, puis choisis le perso dans la liste."); vue.champ.focus(); return; }
  const deja = new Set(partie?.ids || []);
  const libres = pub.persos.filter((p) => !deja.has(p.id));
  const exact = libres.filter((p) => p.cle === tape);
  const p = exact.length === 1 ? exact[0] : (() => { const c = chercher(libres, vue.champ.value, 2); return c.length === 1 ? c[0] : null; })();
  if (p) essayer(p);
  else { dire(chercher(libres, vue.champ.value, 1).length ? "Plusieurs persos correspondent : choisis le bon dans la liste." : "Ce perso n'est pas dans la liste du jeu."); montrerPropositions(); }
}
const dire = (t) => { if (vue) vue.annonce.textContent = t; };

let envoi = false;
// chaque demande de partie a son numéro : seule la réponse à la dernière compte (une relecture lente ne doit pas effacer
// un essai qui vient d'être fait)
let derniere = 0;
async function essayer(p) {
  if (envoi || !pub || partie?.fin) return;
  envoi = true;
  fermerPropositions();
  vue.champ.value = "";
  vue.bouton.disabled = true;
  dire("…");
  const avant = partie;
  const ids = partie?.ids || lireLocal(pub.n);
  const numero = ++derniere;
  try {
    const v = await envoyer(ids, p.id);
    if (numero !== derniere) return;
    if (v?.coupe) return message("Devine le perso est en pause", "Il revient bientôt, ici et sur le Discord.");
    if (v?.absent) return message("Devine le perso arrive bientôt", "Le jeu se lance avec la prochaine mise à jour du bot.");
    const nouvelle = comprendrePartie(v, pub.max);
    if (!nouvelle) { dire("Le bot ne répond pas : réessaie dans un instant."); return; }
    if (nouvelle.n && nouvelle.n !== pub.n) { charger(); return; } // minuit est passé : un nouveau perso
    partie = nouvelle;
    ecrireLocal(pub.n, partie.ids);
    majPartie(avant);
    if (partie.erreur === "deja") dire(`Tu as déjà essayé ${p.nom}.`);
    else if (partie.erreur === "inconnu") dire("Ce perso n'est pas dans la liste du jeu.");
    else if (!partie.fin) {
      const dernier = partie.essais[partie.essais.length - 1];
      dire(dernier ? `Raté : ${dernier.nom}${dernier.meme ? ", mais c'est la même série !" : "."} Un nouvel indice est arrivé.` : "");
    }
  } finally {
    envoi = false;
    if (vue) { vue.bouton.disabled = Boolean(partie?.fin); if (!partie?.fin) vue.champ.focus({ preventScroll: true }); }
  }
}

// ---------- la partie à l'écran ----------
function majPartie(avant = null) {
  if (!vue || !partie) return;
  const max = pub.max;
  vue.mystere.numero.textContent = `n°${pub.n}`;
  // les cases d'essais (comme la grille qu'on partage)
  vider(vue.cases, Array.from({ length: max }, (_, k) => {
    const e = partie.essais[k];
    const neuve = e && !(avant?.essais?.[k]);
    return el("li", { class: `dv-carre${e ? ` ${etatEssai(e)}` : ""}${neuve && !reduit ? " neuve" : ""}`, "aria-label": e ? `Essai ${k + 1} : ${e.nom}, ${motEssai(e).toLowerCase()}` : `Essai ${k + 1} : libre` });
  }));
  const reste = max - partie.essais.length;
  vue.compteEssais.textContent = partie.fin ? (partie.fin.trouve ? `Trouvé en ${pluriel(partie.fin.n, "essai")}` : "Plus d'essai") : `${pluriel(reste, "essai")} ${reste > 1 ? "restants" : "restant"}`;
  // les indices : ceux gagnés, puis les cases fermées (« au 2e essai raté »)
  const nAvant = avant?.indices?.length || 0;
  vider(vue.indices, Array.from({ length: max }, (_, k) => {
    const x = partie.indices[k];
    if (x) {
      const neuf = avant && k >= nAvant && !reduit;
      return el("li", { class: `dv-indice ouvert ${x.sorte === "trous" ? "trous" : ""}${neuf ? " neuf" : ""}` },
        el("span", { class: "dv-indice-num", "aria-hidden": "true", text: String(k + 1) }),
        el("div", { class: "dv-indice-corps" }, el("b", { class: "dv-indice-titre", text: x.titre }), x.sorte === "trous" ? nomATrous(x.texte) : el("span", { class: "dv-indice-texte", lang: x.sorte === "japonais" ? "ja" : null, text: x.texte })));
    }
    return el("li", { class: "dv-indice ferme" },
      el("span", { class: "dv-indice-num", "aria-hidden": "true", text: String(k + 1) }),
      el("span", { class: "dv-indice-texte", text: k ? `Au ${ordinal(k)} essai raté` : "Dès le départ" }));
  }));
  // la liste des essais
  vider(vue.essais, partie.essais.map((e) => el("li", { class: `dv-essai-ligne ${etatEssai(e)}` },
    portrait(e, "mini"),
    el("span", { class: "dv-essai-texte" }, el("b", { text: e.nom }), e.serie ? el("span", { text: e.serie }) : null),
    el("span", { class: "dv-etiquette", text: motEssai(e) }))));
  vue.essais.hidden = !partie.essais.length;
  // la fin, ou la saisie
  vue.formulaire.hidden = Boolean(partie.fin);
  majFin();
  majCompte();
}

// le nom à trous : une case par lettre, la première de chaque mot visible
function nomATrous(t) {
  const boite = el("span", { class: "dv-trous", "aria-label": `Son nom à trous : ${t.replace(/•/g, "_")}` });
  for (const mot of t.split(" ")) {
    const m = el("span", { class: "dv-trous-mot", "aria-hidden": "true" });
    for (const c of [...mot]) m.append(c === "•" ? el("span", { class: "dv-trou" }) : el("span", { class: /[\p{L}\p{N}]/u.test(c) ? "dv-lettre" : "dv-signe", text: c }));
    boite.append(m);
  }
  return boite;
}

function majFin() {
  const f = partie.fin;
  const m = vue.mystere;
  if (!f) {
    vue.fin.hidden = true;
    m.boite.classList.remove("devoile", "trouve", "rate");
    vider(m.revele);
    m.tampon.textContent = "";
    finVue = "";
    return;
  }
  const cle = `${pub.n}:${f.perso.id}:${f.trouve}`;
  const nouvelle = finVue !== cle;
  finVue = cle;
  // la case mystère : le portrait, puis le tampon
  vider(m.revele, portrait({ ...f.perso }, "grand"), el("figcaption", { class: "dv-mystere-nom" }, el("b", { text: f.perso.nom }), f.perso.serie ? el("span", { text: f.perso.serie }) : null));
  m.tampon.textContent = f.trouve ? "TROUVÉ !" : "RATÉ…";
  m.boite.classList.toggle("trouve", f.trouve);
  m.boite.classList.toggle("rate", !f.trouve);
  if (nouvelle && !reduit) { m.boite.classList.remove("devoile", "joue"); void m.boite.offsetWidth; m.boite.classList.add("joue"); }
  m.boite.classList.add("devoile");
  // le texte de fin
  const titre = f.trouve ? `Bravo, c'était ${f.perso.nom} !` : `C'était ${f.perso.nom}.`;
  const lignes = [];
  if (f.trouve) lignes.push(`Trouvé en ${pluriel(f.n, "essai")}.`);
  else lignes.push("Retente ta chance demain.");
  if (partie.membre && partie.moi) {
    const bouts = [];
    if (f.trouve) bouts.push(`+${pluriel(f.points, "point")}`);
    bouts.push(`série : ${pluriel(partie.moi.serie, "jour")}`);
    if (partie.moi.rang) bouts.push(`${ordinal(partie.moi.rang)} du classement de ${partie.moi.mois} (${pluriel(partie.moi.pts, "point")})`);
    lignes.push(bouts.join(" · "));
  }
  const copier = el("button", { type: "button", class: "btn btn-plein btn-petit", text: "Copier mon résultat", onclick: (e) => partager(e.currentTarget) });
  const prochain = el("p", { class: "dv-prochain", "data-prochain": "1", text: phraseProchain() });
  vider(vue.fin,
    el("b", { class: "dv-fin-titre", text: titre }),
    ...lignes.map((l) => el("p", { class: "dv-fin-ligne", text: l })),
    el("div", { class: "dv-fin-actions" }, copier, el("a", { class: "btn btn-contour btn-petit", href: invite || "/discord", ...(invite ? { target: "_blank", rel: "noopener" } : {}), text: "Le Discord" })),
    prochain);
  vue.fin.hidden = false;
  vue.fin.classList.toggle("trouve", f.trouve);
  if (nouvelle) dire(f.trouve ? `Trouvé ! C'était ${f.perso.nom}, en ${pluriel(f.n, "essai")}.` : `Perdu : c'était ${f.perso.nom}.`);
}
const phraseProchain = () => (pub?.prochain ? `Prochain perso dans ${duree(pub.prochain - Date.now())}.` : "Prochain perso à minuit.");

// le résultat à partager : la grille, sans rien dévoiler
async function partager(bouton) {
  const f = partie?.fin;
  if (!f) return;
  const grille = partie.essais.map((e) => (e.trouve ? "🟩" : e.meme ? "🟨" : "🟥")).join("");
  const t = `Devine le perso du jour n°${pub.n} · ${f.trouve ? `${f.n}/${pub.max}` : `X/${pub.max}`}\n${grille}\n${location.origin}/devine`;
  let ok = false;
  try { await navigator.clipboard.writeText(t); ok = true; } catch {
    try {
      const zone = el("textarea", { class: "dv-copie", readonly: true, "aria-hidden": "true" });
      zone.value = t;
      document.body.append(zone);
      zone.select();
      ok = document.execCommand("copy");
      zone.remove();
    } catch { ok = false; }
  }
  bouton.textContent = ok ? "Copié !" : "Copie impossible ici";
  setTimeout(() => { bouton.textContent = "Copier mon résultat"; }, 2200);
}

// la ligne du compte : connecté (ses points), pas sur le serveur, ou sans compte
function majCompte() {
  const z = vue.compte;
  if (partie?.membre) {
    const m = partie.moi;
    const bouts = [`Connecté : ${texte(compteSite.nom, 40) || "ton compte Discord"}`];
    if (m) { bouts.push(`${pluriel(m.pts, "point")} en ${m.mois}`); if (m.serie) bouts.push(`série : ${pluriel(m.serie, "jour")}`); }
    vider(z, el("p", { class: "dv-compte-texte", text: `${bouts.join(" · ")}. Ta partie compte, ici comme sur le Discord.` }));
    z.className = "dv-compte membre";
    return;
  }
  if (partie?.pasMembre) {
    vider(z, el("p", { class: "dv-compte-texte", text: "Ton compte Discord n'est pas sur le serveur Barhaw : ta partie ne compte pas pour le classement." }),
      el("a", { class: "btn btn-contour btn-petit", href: invite || "/discord", ...(invite ? { target: "_blank", rel: "noopener" } : {}), text: "Rejoindre le Discord" }));
    z.className = "dv-compte invite";
    return;
  }
  vider(z, el("p", { class: "dv-compte-texte", text: "Tu joues sans compte : ta partie ne compte pas pour le classement. Connecte-toi avec Discord pour gagner des points (tes essais du jour te suivent)." }),
    el("a", { class: "btn btn-contour btn-petit", href: CONNEXION, text: "Se connecter avec Discord" }));
  z.className = "dv-compte invite";
}

// ---------- le bas de la page : le classement du mois, hier, aujourd'hui ----------
function majBas() {
  if (!vue) return;
  const c = pub.classement;
  const classement = el("section", { class: "carte dv-case dv-classement", "aria-labelledby": "dv-classement-titre" },
    el("h2", { class: "dv-case-titre", id: "dv-classement-titre", text: `Le classement de ${c.mois || "ce mois-ci"}` }),
    c.top.length
      ? el("ol", { class: "dv-podium" }, c.top.map((l) => el("li", { class: `dv-rang r${Math.min(4, l.rang)}` },
        el("span", { class: "dv-rang-num", text: String(l.rang) }),
        el("b", { class: "dv-rang-nom", text: l.nom }),
        el("span", { class: "dv-rang-pts", text: `${nombre(l.pts)} pt${l.pts > 1 ? "s" : ""}` }),
        l.serie >= 2 ? el("span", { class: "dv-rang-serie", title: `${l.serie} jours trouvés d'affilée`, text: `${l.serie} j.` }) : el("span", { class: "dv-rang-serie" }))))
      : el("p", { class: "dv-note", text: "Personne n'a encore de points ce mois-ci : le premier qui trouve prend la tête." }),
    el("p", { class: "dv-note", text: `6 points au 1er essai, 5 au 2e… 1 au 6e. Remis à zéro chaque mois.${c.joueurs > c.top.length ? ` ${pluriel(c.joueurs, "membre")} au classement.` : ""}` }),
    pub.champion ? el("p", { class: "dv-champion", text: `Champion de ${pub.champion.mois} : ${pub.champion.nom} (${pluriel(pub.champion.pts, "point")})` }) : null);
  const jour = pub.compte;
  const aujourdhui = el("section", { class: "carte dv-case", "aria-labelledby": "dv-jour-titre" },
    el("h2", { class: "dv-case-titre", id: "dv-jour-titre", text: "Aujourd'hui" }),
    el("p", { class: "dv-gros", text: jour?.trouve ? `${pluriel(jour.trouve, "membre")} l'${jour.trouve > 1 ? "ont" : "a"} trouvé` : jour?.joueurs ? "Personne ne l'a encore trouvé" : "Personne n'a encore joué" }),
    el("p", { class: "dv-note", text: jour?.joueurs ? `${pluriel(jour.joueurs, "joueur")} sur le Discord et ici${jour.trouve ? ` · ${String(jour.moyenne).replace(".", ",")} essais en moyenne` : ""}.` : "Sois le premier !" }),
    el("p", { class: "dv-note", "data-prochain": "1", text: phraseProchain() }));
  const h = pub.hier;
  const hier = h ? el("section", { class: "carte dv-case dv-hier", "aria-labelledby": "dv-hier-titre" },
    el("h2", { class: "dv-case-titre", id: "dv-hier-titre", text: `Hier · n°${h.n}` }),
    el("div", { class: "dv-hier-ligne" }, portrait(h.perso, "petit"),
      el("div", {}, el("b", { class: "dv-hier-nom", text: h.perso.nom }), h.perso.serie ? el("span", { class: "dv-hier-serie", text: h.perso.serie }) : null,
        el("p", { class: "dv-note", text: !h.joueurs ? "Personne n'avait joué." : !h.trouve ? `Personne ne l'a trouvé (${pluriel(h.joueurs, "joueur")}).` : `${pluriel(h.trouve, "membre")} sur ${nombre(h.joueurs)} l'${h.trouve > 1 ? "ont" : "a"} trouvé.` })))) : null;
  vider(vue.bas, classement, el("div", { class: "dv-bas-cote" }, aujourdhui, hier));
}

// ---------- le chargement ----------
let enCours = false;
async function charger() {
  if (enCours) return;
  enCours = true;
  try {
    const [d, m] = await Promise.all([lirePublic(), lireMoi()]);
    compteSite = { connecte: Boolean(m?.connecte), nom: texte(m?.nom, 40) };
    if (d?.absent) return message("Devine le perso arrive bientôt", "Le jeu se lance avec la prochaine mise à jour du bot : un perso caché chaque jour, ici et sur le Discord.");
    if (d?.horsLigne) return message("Le bot fait une pause", "Il ne répond pas pour l'instant : le jeu revient dans un moment.", { discord: false });
    const s = comprendrePublic(d);
    if (!s) return message("Le bot fait une pause", "Il ne répond pas pour l'instant : le jeu revient dans un moment.", { discord: false });
    if (!s.actif) return message("Devine le perso est en pause", "Il revient bientôt, ici et sur le Discord.");
    if (!s.pret) return message("Le perso du jour arrive", "Il se cache dans un instant : la page se met à jour toute seule.", { discord: false });
    const nouveauJour = !pub || pub.n !== s.n;
    pub = s;
    if (!vue || nouveauJour) { partie = null; finVue = ""; construire(); }
    majBas();
    // ma partie : redemandée à chaque lecture (connecté, c'est la même que sur Discord : un essai fait là-bas apparaît ici)
    const numero = ++derniere;
    const v = await envoyer(partie?.ids || lireLocal(pub.n), 0);
    if (numero !== derniere) return; // un essai est parti entre-temps : c'est sa réponse qui compte
    if (v?.coupe) return message("Devine le perso est en pause", "Il revient bientôt, ici et sur le Discord.");
    const p = comprendrePartie(v, pub.max);
    const avant = partie;
    if (p) { partie = p; ecrireLocal(pub.n, partie.ids); }
    else if (!partie) partie = { n: pub.n, indices: pub.indice ? [pub.indice] : [], essais: [], ids: [], fin: null, membre: false, pasMembre: false, moi: null, erreur: "" };
    const empreinte = (x) => JSON.stringify(x ? [x.ids, x.indices.length, x.fin?.trouve, x.membre, x.pasMembre, x.moi] : null);
    if (!avant || empreinte(avant) !== empreinte(partie)) majPartie(avant);
    document.title = `Devine le perso du jour n°${pub.n} · Barhaw`;
  } finally { enCours = false; }
}
// l'horloge (« prochain perso dans… ») avance toute seule ; le compte du jour et le classement sont redemandés chaque minute
setInterval(() => { if (!document.hidden) for (const e of document.querySelectorAll("[data-prochain]")) e.textContent = phraseProchain(); }, 30_000);
setInterval(() => { if (!document.hidden && !envoi) charger(); }, 60_000);
document.addEventListener("visibilitychange", () => { if (!document.hidden && !envoi) charger(); });
lireInvite().then(() => { if (vue) { majCompte(); if (partie?.fin) majFin(); } });
charger();
