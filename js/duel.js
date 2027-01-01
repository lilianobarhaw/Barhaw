// LE DUEL DU JOUR (la page /duel) : le duel du jour du Discord Barhaw, à regarder ici.
//   · Le duel en cours : les deux persos en grand, le score du moment, le temps qu'il reste pour voter, et le bouton
//     « Voter sur Discord ». Le vote se passe sur le Discord, dans le sondage du bot : un seul endroit, pas de double vote.
//   · Entre deux duels (une heure par jour, entre la fin du vote et le duel suivant) : le verdict.
//   · Le perso sur le trône, le dernier verdict, les plus titrés, et le Panthéon.
// Tout vient du bot, par /api/public (la clé « duel » : lib/duel.js du bot, à partir de la 1.49.0) : des persos et des
// nombres, aucun pseudo. Les images sont celles d'AniList, chargées depuis ses serveurs : le site n'en garde aucune.
// L'entrée (les deux persos qui arrivent, le « VS » qui claque) se joue une fois par duel ; ensuite, seule l'aura des
// deux persos reste vivante (un petit canevas, qui s'arrête quand la page n'est pas à l'écran). Avec « réduire les
// animations » : ni entrée, ni canevas, une lueur fixe. Rien n'est gardé dans le navigateur.
// La victoire (bot 1.50.0) : après un verdict, une animation pour le gagnant, puis un court extrait vidéo de lui, joué par
// le lecteur de YouTube dans un grand panneau par-dessus la page (voir « la victoire », plus bas).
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

// ce qui vient du bot n'est jamais mis tel quel dans la page : du texte seulement, et des adresses vérifiées
const IMAGES = "https://s4.anilist.co/file/anilistcdn/character/"; // les images des persos : chez AniList, nulle part ailleurs
const imageSure = (u) => (typeof u === "string" && u.startsWith(IMAGES) && /^[A-Za-z0-9._/:-]+$/.test(u) ? u : "");
const sondageSur = (u) => (/^https:\/\/(?:ptb\.|canary\.)?discord\.com\/channels\/\d+\/\d+\/\d+$/.test(String(u || "")) ? String(u) : "");
const inviteSure = (u) => (/^https:\/\/(?:discord\.gg|discord\.com\/invite)\/[A-Za-z0-9-]+$/.test(String(u || "")) ? String(u) : "");
const texte = (x, max = 80) => String(x ?? "").replace(/\s+/g, " ").trim().slice(0, max);
function perso(p) {
  const nom = texte(p?.nom);
  return nom ? { id: entier(p.id), nom, serie: texte(p.serie), image: imageSure(p.image) } : null;
}
const votesDe = (v) => (Array.isArray(v) && v.length === 2 ? [entier(v[0]), entier(v[1])] : null);

// « 13 h 20 », « 43 min »
function duree(ms) {
  const m = Math.max(0, Math.round(ms / 60_000));
  if (m < 1) return "moins d'une minute";
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60);
  return m % 60 ? `${h} h ${String(m % 60).padStart(2, "0")}` : `${h} h`;
}
const jourDe = (t) => new Date(t).toLocaleDateString("fr-FR", { day: "numeric", month: "long", timeZone: "Europe/Paris" }).replace(/^1 /, "1er ");
const initiales = (nom) => nom.split(/[\s.]+/).filter(Boolean).slice(0, 2).map((m) => m[0]).join("").toUpperCase();

// ---------- l'essai (jamais sur le vrai site) ----------
// Sur un aperçu de Vercel (ou en local), « /duel?essai=1 » montre un faux duel et « /duel?essai=verdict » un faux
// verdict, pour voir la page et son entrée avant que le bot ne lui donne un vrai duel. Sur barhaw.vercel.app : ignoré.
const ESSAI = (() => {
  const h = location.hostname;
  const permis = h === "localhost" || h === "127.0.0.1" || (h.endsWith(".vercel.app") && h !== "barhaw.vercel.app");
  return permis ? new URLSearchParams(location.search).get("essai") : null;
})();
// (le trailer du film One Piece Film: Red, tel qu'AniList le donne pour Luffy : ce que le bot prend sans clé YouTube)
const SCENE_ESSAI = { id: "YAN45KAL5lg", debut: 5, duree: 30, titre: "ONE PIECE FILM RED | Trailer", chaine: "", sorte: "trailer", oeuvre: "One Piece Film: Red" };
function donneesEssai(quoi) {
  const t = Date.now();
  const H = 3_600_000;
  const img = (f) => `${IMAGES}large/${f}`;
  const luffy = { id: 40, nom: "Monkey D. Luffy", serie: "One Piece", image: img("b40-MNypXsxSRb1R.png") };
  const gojo = { id: 127691, nom: "Satoru Gojo", serie: "Jujutsu Kaisen", image: img("b127691-9zqh1xpIubn7.png") };
  const vegeta = { id: 913, nom: "Vegeta", serie: "Dragon Ball", image: img("b913-NIFkKazWM8VO.png") };
  const chopper = { id: 309, nom: "Tony Tony Chopper", serie: "One Piece", image: img("b309-H64NhbJ2ywIQ.jpg") };
  const duel = {
    actif: true, heure: 12, victoires: 5, prochain: t + 14.3 * H,
    duel: { a: luffy, b: gojo, roi: 40, serie: 3, le: t - 4 * H, fin: t + 13.3 * H, lien: "", votes: [8, 5], votesLe: t - 2 * 60_000 },
    roi: { ...luffy, victoires: 3 },
    dernier: { gagnant: { nom: luffy.nom, image: luffy.image, serie: luffy.serie }, perdant: { nom: vegeta.nom, image: vegeta.image, serie: vegeta.serie }, votes: [9, 6], egalite: false, garde: false, tirage: false, pantheon: false, le: t - 5 * H, scene: SCENE_ESSAI },
    pantheon: [{ ...chopper, le: t - 6 * 24 * H }],
    classement: [{ ...chopper, v: 5, d: 5, pct: 72 }, { ...luffy, v: 3, d: 3, pct: 61 }, { ...vegeta, v: 1, d: 2, pct: 48 }],
    duels: 9, depuis: t - 9 * 24 * H,
  };
  if (quoi === "sans-scene") duel.dernier.scene = null;
  if (quoi === "verdict" || quoi === "verdict-sans-scene") {
    Object.assign(duel, { duel: null, prochain: t + 43 * 60_000, roi: { ...luffy, victoires: 4 } });
    duel.dernier = { gagnant: { nom: luffy.nom, image: luffy.image, serie: luffy.serie }, perdant: { nom: gojo.nom, image: gojo.image, serie: gojo.serie }, votes: [8, 5], egalite: false, garde: false, tirage: false, pantheon: false, le: t - 17 * 60_000, scene: quoi === "verdict" ? SCENE_ESSAI : null };
  }
  return { duel };
}

// ---------- ce que le bot donne ----------
async function lire() {
  if (ESSAI) return donneesEssai(ESSAI);
  const c = new AbortController();
  const minuteur = setTimeout(() => c.abort(), 12_000);
  try {
    const r = await fetch("/api/public", { headers: { Accept: "application/json" }, signal: c.signal });
    return r.ok ? await r.json() : { horsLigne: true };
  } catch { return { horsLigne: true }; } finally { clearTimeout(minuteur); }
}
// → null (le bot n'a pas encore le duel du jour), ou ce qu'il faut pour la page, nettoyé
function comprendre(d) {
  const s = d?.duel;
  if (!s || typeof s !== "object") return null;
  const cours = s.duel && perso(s.duel.a) && perso(s.duel.b)
    ? { a: perso(s.duel.a), b: perso(s.duel.b), roi: entier(s.duel.roi), serie: entier(s.duel.serie), fin: Number(s.duel.fin) || 0, lien: sondageSur(s.duel.lien), votes: votesDe(s.duel.votes), votesLe: Number(s.duel.votesLe) || 0 }
    : null;
  const hier = s.dernier && texte(s.dernier.gagnant?.nom) && votesDe(s.dernier.votes)
    ? {
      gagnant: { nom: texte(s.dernier.gagnant.nom), serie: texte(s.dernier.gagnant.serie), image: imageSure(s.dernier.gagnant.image) },
      perdant: { nom: texte(s.dernier.perdant?.nom) || "?", serie: texte(s.dernier.perdant?.serie), image: imageSure(s.dernier.perdant?.image) },
      votes: votesDe(s.dernier.votes), egalite: Boolean(s.dernier.egalite), garde: Boolean(s.dernier.garde), tirage: Boolean(s.dernier.tirage), pantheon: Boolean(s.dernier.pantheon),
      // (une égalité sans vainqueur n'a pas de scène)
      scene: s.dernier.egalite && !s.dernier.garde && !s.dernier.tirage ? null : sceneSure(s.dernier.scene),
    }
    : null;
  const roi = perso(s.roi);
  return {
    actif: Boolean(s.actif),
    heure: Math.min(23, entier(s.heure)),
    victoires: Math.min(20, entier(s.victoires)) || 5,
    prochain: Number(s.prochain) || 0,
    cours,
    hier,
    roi: roi ? { ...roi, victoires: entier(s.roi.victoires) } : null,
    pantheon: (Array.isArray(s.pantheon) ? s.pantheon : []).map((p) => (perso(p) ? { ...perso(p), le: Number(p.le) || 0 } : null)).filter(Boolean).slice(0, 12),
    classement: (Array.isArray(s.classement) ? s.classement : []).map((p) => (perso(p) ? { ...perso(p), v: entier(p.v), d: entier(p.d), pct: Math.min(100, entier(p.pct)) } : null)).filter(Boolean).slice(0, 10),
    duels: entier(s.duels),
    invite: inviteSure(d?.discord?.lien),
  };
}

// ---------- les morceaux de la page ----------
// une petite couronne dessinée (un émoji changerait d'un appareil à l'autre)
function couronne() {
  const NS = "http://www.w3.org/2000/svg";
  const s = document.createElementNS(NS, "svg");
  s.setAttribute("viewBox", "0 0 24 18");
  s.setAttribute("class", "duel-couronne");
  s.setAttribute("aria-hidden", "true");
  const t = document.createElementNS(NS, "path");
  t.setAttribute("d", "M3 17h18l2.4-12.5-6.3 4.6L12 1 6.9 9.1.6 4.5z");
  s.append(t);
  return s;
}
// le portrait d'un perso : son image chez AniList ; sans image (coupées sur le bot, ou qui ne charge pas), ses initiales
function portrait(p, classe = "") {
  const f = el("figure", { class: `duel-portrait${classe ? ` ${classe}` : ""}` });
  const sans = () => { f.classList.add("sans-image"); vider(f, el("span", { class: "duel-initiales", "aria-hidden": "true", text: initiales(p.nom) })); };
  if (!p.image) sans();
  else {
    const img = el("img", { src: p.image, alt: "", loading: "eager", decoding: "async", referrerpolicy: "no-referrer", draggable: "false" });
    img.addEventListener("error", sans, { once: true });
    f.append(img);
  }
  return f;
}
const boutonDiscord = (s, lien) => (lien
  ? el("a", { class: "btn btn-plein", href: lien, target: "_blank", rel: "noopener", text: "Voter sur Discord" })
  : el("a", { class: "btn btn-plein", href: s.invite || "/site#discord", ...(s.invite ? { target: "_blank", rel: "noopener" } : {}), text: "Rejoindre le Discord" }));

// L'arène : la grande case. « duel » : les deux persos face à face ; « verdict » : le gagnant et le perdant du dernier duel.
function arene(s) {
  const v = s.cours;
  const mode = v ? "duel" : "verdict";
  const h = s.hier;
  const gauche = v ? v.a : h.gagnant;
  const droite = v ? v.b : h.perdant;
  const tenant = Boolean(v && v.roi && v.roi === v.a.id);
  const camp = (p, cote, { badge = "", trone = false, suite = "", classe = "" } = {}) => el("div", { class: `duel-camp ${cote}${classe ? ` ${classe}` : ""}` },
    portrait(p),
    el("div", { class: "duel-plaque" },
      badge ? el("span", { class: "duel-badge" }, trone ? couronne() : null, badge) : null,
      el("b", { class: "duel-nom", text: p.nom }),
      p.serie ? el("span", { class: "duel-serie", text: p.serie }) : null,
      suite ? el("span", { class: "duel-suite", text: suite }) : null));
  const badgeA = v
    ? (tenant ? "Sur le trône" : "")
    : h.garde ? "Garde le trône" : h.tirage ? "Tiré au sort" : h.pantheon ? "Entre au Panthéon" : "Vainqueur";
  const suiteA = v && tenant && v.serie > 0 ? `${pluriel(v.serie, "victoire")}${v.serie > 1 ? " de suite" : ""}` : "";
  const toile = el("canvas", { class: "duel-aura", "aria-hidden": "true" });
  const boite = el("section", { class: `duel-arene ${mode}${reduit ? " calme" : ""}`, "aria-label": v ? `Le duel du jour : ${v.a.nom} contre ${v.b.nom}` : `Le verdict du dernier duel : ${h.gagnant.nom} contre ${h.perdant.nom}` },
    el("div", { class: "duel-fond a", "aria-hidden": "true" }),
    el("div", { class: "duel-fond b", "aria-hidden": "true" }),
    el("div", { class: "duel-traits", "aria-hidden": "true" }),
    toile,
    el("div", { class: "duel-gouttiere", "aria-hidden": "true" }),
    camp(gauche, "a", { badge: badgeA, trone: v ? tenant : h.garde, suite: suiteA, classe: v ? (tenant ? "roi" : "") : (h.egalite && !h.garde && !h.tirage ? "" : "gagne") }),
    el("div", { class: "duel-vs", "aria-hidden": "true" }, el("span", { text: v ? "VS" : h.egalite ? "NUL" : "K.O." })),
    camp(droite, "b", { classe: v ? "" : h.egalite ? "" : "perdu" }),
    el("div", { class: "duel-eclair", "aria-hidden": "true" }));
  return { boite, toile, mode, tenant };
}

// le score : une seule barre que les deux camps se partagent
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
    barre.classList.toggle("aucun", !total); // (pas « vide » : site.css donne une marge de 28 px aux .vide)
    if (phrase !== avant) { ligne.textContent = phrase; avant = phrase; } // (lu par les lecteurs d'écran seulement quand il change)
  }
  return { boite, regler };
}

// ---------- l'aura : des flammes douces autour des deux portraits ----------
// Un canevas sous les portraits. Chaque camp a son foyer (le bas et les côtés de son portrait), de sa couleur ; sa force
// suit le score (celui qui mène brûle plus fort). Le perso sur le trône a en plus des étincelles dorées.
const COULEURS = { a: [255, 79, 154], b: [155, 77, 255], or: [255, 207, 92] };
function creerAura(toile, boite) {
  const ctx = toile.getContext("2d");
  const lutins = {};
  const lutin = (cle) => {
    if (lutins[cle]) return lutins[cle];
    const c = document.createElement("canvas");
    c.width = c.height = 64;
    const g = c.getContext("2d");
    const [r, v, b] = COULEURS[cle];
    const d = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    d.addColorStop(0, `rgba(${Math.min(255, r + 70)}, ${Math.min(255, v + 90)}, ${Math.min(255, b + 60)}, 0.95)`);
    d.addColorStop(0.35, `rgba(${r}, ${v}, ${b}, 0.55)`);
    d.addColorStop(1, `rgba(${r}, ${v}, ${b}, 0)`);
    g.fillStyle = d;
    g.fillRect(0, 0, 64, 64);
    lutins[cle] = c;
    return c;
  };
  // une langue de feu : quatre ronds doux empilés, large en bas, fine en haut (dessinée une fois par couleur)
  const langues = {};
  const langue = (cle) => {
    if (langues[cle]) return langues[cle];
    const c = document.createElement("canvas");
    c.width = 64;
    c.height = 112;
    const g = c.getContext("2d");
    const [r, v, b] = COULEURS[cle];
    const clair = `${Math.min(255, r + 80)}, ${Math.min(255, v + 110)}, ${Math.min(255, b + 70)}`;
    const goutte = (marge, haut) => {
      g.beginPath();
      g.moveTo(32, haut);
      g.bezierCurveTo(39, haut + 28, 64 - marge, 54, 64 - marge, 80);
      g.bezierCurveTo(64 - marge, 96, 46, 106 - marge / 2, 32, 106 - marge / 2);
      g.bezierCurveTo(18, 106 - marge / 2, marge, 96, marge, 80);
      g.bezierCurveTo(marge, 54, 25, haut + 28, 32, haut);
      g.fill();
    };
    // le corps de la flamme (sa couleur, avec un halo), puis son cœur plus clair
    g.shadowColor = `rgba(${r}, ${v}, ${b}, 0.9)`;
    g.shadowBlur = 12;
    const corps = g.createLinearGradient(0, 8, 0, 106);
    corps.addColorStop(0, `rgba(${r}, ${v}, ${b}, 0)`);
    corps.addColorStop(0.45, `rgba(${r}, ${v}, ${b}, 0.34)`);
    corps.addColorStop(1, `rgba(${r}, ${v}, ${b}, 0.62)`);
    g.fillStyle = corps;
    goutte(13, 10);
    g.shadowBlur = 8;
    const coeur = g.createLinearGradient(0, 40, 0, 104);
    coeur.addColorStop(0, `rgba(${clair}, 0)`);
    coeur.addColorStop(0.6, `rgba(${clair}, 0.6)`);
    coeur.addColorStop(1, `rgba(${clair}, 0.85)`);
    g.fillStyle = coeur;
    goutte(21, 40);
    langues[cle] = c;
    return c;
  };
  const foyers = { a: { force: 1, zone: null, reste: 0, etincelles: false, teinte: "a" }, b: { force: 1, zone: null, reste: 0, etincelles: false, teinte: "b" } };
  let flammes = [];
  let L = 0;
  let H = 0;
  let echelle = 1;
  let image = 0;
  let avant = 0;
  let aLEcran = true;
  let arretee = false;

  // La place des deux portraits dans la case : celle de la mise en page (offsetLeft…), pas celle de l'écran. Pendant
  // l'entrée, les portraits volent et rebondissent : leur place à l'écran serait fausse, celle de la mise en page ne bouge pas.
  function mesurer() {
    const l = boite.clientWidth;
    const h = boite.clientHeight;
    if (!l || !h) return;
    const nouvelle = Math.min(1.5, window.devicePixelRatio || 1);
    if (l !== L || h !== H || nouvelle !== echelle) {
      L = l;
      H = h;
      echelle = nouvelle;
      toile.width = Math.round(L * echelle);
      toile.height = Math.round(H * echelle);
    }
    for (const cote of ["a", "b"]) {
      const camp = boite.querySelector(`.duel-camp.${cote}`);
      const p = camp?.querySelector(".duel-portrait");
      foyers[cote].zone = p && p.offsetWidth ? { x: camp.offsetLeft + p.offsetLeft, y: camp.offsetTop + p.offsetTop, l: p.offsetWidth, h: p.offsetHeight } : null;
    }
  }
  // sorte : "flamme" (une langue de feu douce), "trait" (un trait d'énergie fin et rapide), "etincelle" (dorée, pour le trône)
  function naitre(cote, sorte = "flamme") {
    const f = foyers[cote];
    const z = f.zone;
    if (!z) return;
    const bord = Math.random();
    // d'où elle part : un des deux côtés du portrait (35 et 35 sur 100) ou son bord du haut (30). Le portrait cache ce qui
    // naîtrait derrière lui : la frange de feu se voit sur ses côtés et au-dessus de lui.
    const gauche = bord < 0.35;
    const haut = bord >= 0.7;
    const x = haut ? z.x + Math.random() * z.l : gauche ? z.x + 2 + Math.random() * 8 : z.x + z.l - 10 + Math.random() * 8;
    const y = haut ? z.y + 6 + Math.random() * 12 : z.y + z.h * (0.12 + Math.random() * 0.9);
    const elan = 0.7 + 0.45 * f.force;
    // (une flamme penche un peu vers l'extérieur du portrait)
    const penche = haut ? (Math.random() - 0.5) * 0.36 : (gauche ? -1 : 1) * (0.06 + Math.random() * 0.2);
    if (sorte === "flamme") flammes.push({ sorte, x, y, vx: penche * 14, vy: -(22 + Math.random() * 44) * elan, taille: z.l * (0.17 + Math.random() * 0.2) * (0.8 + 0.3 * f.force), vie: 0.7 + Math.random() * 0.75, age: 0, phase: Math.random() * 6.28, penche, cle: f.teinte });
    else if (sorte === "trait") flammes.push({ sorte, x, y, vx: 0, vy: -(190 + Math.random() * 170) * elan, taille: z.l * (0.16 + Math.random() * 0.2), vie: 0.45 + Math.random() * 0.35, age: 0, phase: 0, penche: 0, cle: f.teinte });
    else flammes.push({ sorte, x, y, vx: (Math.random() - 0.5) * 46, vy: -(90 + Math.random() * 120), taille: 5 + Math.random() * 7, vie: 0.7 + Math.random() * 0.7, age: 0, phase: Math.random() * 6.28, penche: 0, cle: "or" });
  }
  function pas(t) {
    image = 0;
    if (arretee) return;
    const dt = Math.min(0.05, (t - (avant || t)) / 1000);
    avant = t;
    const petit = L < 560;
    for (const cote of ["a", "b"]) {
      const f = foyers[cote];
      if (!f.zone || f.force <= 0) continue;
      f.reste += dt * (petit ? 26 : 44) * f.force;
      while (f.reste >= 1) { f.reste -= 1; naitre(cote); }
      if (Math.random() < dt * (petit ? 3 : 5) * f.force) naitre(cote, "trait");
      if (f.etincelles && Math.random() < dt * 7) naitre(cote, "etincelle");
    }
    if (flammes.length > 340) flammes.splice(0, flammes.length - 340);
    ctx.setTransform(echelle, 0, 0, echelle, 0, 0);
    ctx.clearRect(0, 0, L, H);
    ctx.globalCompositeOperation = "lighter";
    // le halo : une lueur douce derrière chaque portrait, qui respire lentement
    for (const cote of ["a", "b"]) {
      const f = foyers[cote];
      if (!f.zone || f.force <= 0) continue;
      const z = f.zone;
      const souffle = 1 + 0.06 * Math.sin(t / 620 + (cote === "a" ? 0 : 2.1));
      const l = z.l * 1.95 * souffle * (0.86 + 0.14 * f.force);
      const h = z.h * 1.5 * souffle * (0.86 + 0.14 * f.force);
      ctx.globalAlpha = Math.min(0.62, 0.3 + 0.2 * f.force);
      ctx.drawImage(lutin(f.teinte), z.x + z.l / 2 - l / 2, z.y + z.h * 0.52 - h / 2, l, h);
    }
    flammes = flammes.filter((p) => {
      p.age += dt;
      if (p.age >= p.vie) return false;
      const k = p.age / p.vie;
      p.x += (p.vx + Math.sin(p.phase + p.age * 5) * (p.sorte === "trait" ? 0 : 14)) * dt;
      p.y += p.vy * dt;
      const fondu = k < 0.18 ? k / 0.18 : 1 - (k - 0.18) / 0.82;
      if (p.sorte === "trait") {
        ctx.globalAlpha = fondu * 0.75;
        ctx.drawImage(lutin(p.cle), p.x - 3, p.y - p.taille, 6, p.taille * 2);
      } else if (p.sorte === "etincelle") {
        const taille = p.taille * (1 - k * 0.5);
        ctx.globalAlpha = fondu * 0.95;
        ctx.drawImage(lutin(p.cle), p.x - taille / 2, p.y - taille / 2, taille, taille);
      } else {
        // une langue de feu : elle grandit vite, puis s'étire et s'éteint ; elle penche et ondule un peu
        const taille = p.taille * (k < 0.25 ? 0.55 + 1.8 * k : 1 - (k - 0.25) * 0.5);
        const angle = p.penche + Math.sin(p.phase + p.age * 7) * 0.12;
        const c = Math.cos(angle) * echelle;
        const si = Math.sin(angle) * echelle;
        ctx.setTransform(c, si, -si, c, p.x * echelle, p.y * echelle);
        ctx.globalAlpha = fondu * 0.55;
        ctx.drawImage(langue(p.cle), -taille / 2, -taille * 1.55, taille, taille * 1.75);
        ctx.setTransform(echelle, 0, 0, echelle, 0, 0);
      }
      return true;
    });
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = "source-over";
    tourner();
  }
  const tourner = () => { if (!image && !arretee && aLEcran && !document.hidden) image = requestAnimationFrame(pas); };
  const repos = () => { if (image) cancelAnimationFrame(image); image = 0; avant = 0; };
  const surVue = () => { if (document.hidden || !aLEcran) repos(); else tourner(); };
  const regardeur = "IntersectionObserver" in window ? new IntersectionObserver((e) => { aLEcran = e[e.length - 1].isIntersecting; surVue(); }) : null;
  const mesureur = "ResizeObserver" in window ? new ResizeObserver(() => mesurer()) : null;
  regardeur?.observe(boite);
  mesureur?.observe(boite);
  document.addEventListener("visibilitychange", surVue);
  return {
    // forces : { a, b } entre 0 (pas d'aura) et 1,5 ; trone : le camp « a » est sur le trône ; or : le camp « a » brûle en or
    regler({ a = 1, b = 1, trone = false, or = false } = {}) {
      foyers.a.force = a;
      foyers.b.force = b;
      foyers.a.etincelles = trone || or;
      foyers.a.teinte = or ? "or" : "a";
    },
    // l'embrasement, au moment où le « VS » claque
    souffle() { mesurer(); for (const cote of ["a", "b"]) if (foyers[cote].force > 0) for (let k = 0; k < (L < 560 ? 26 : 46); k++) naitre(cote, k % 6 === 0 ? "trait" : "flamme"); },
    demarrer() { mesurer(); tourner(); },
    arreter() { arretee = true; repos(); regardeur?.disconnect(); mesureur?.disconnect(); document.removeEventListener("visibilitychange", surVue); },
  };
}
// la force de l'aura de chaque camp, selon le score : à égalité 1 et 1 ; celui qui mène monte jusqu'à 1,45
function forces(votes) {
  const [x, y] = votes || [0, 0];
  const part = x + y ? x / (x + y) : 0.5;
  return { a: 0.55 + 0.9 * part, b: 0.55 + 0.9 * (1 - part) };
}

// les deux nombres de la barre, dans l'ordre de l'arène : pendant le duel, « a » puis « b » ; au verdict, le gagnant (à
// gauche) puis le perdant
const votesAffiches = (s) => (s.cours ? s.cours.votes : [Math.max(...s.hier.votes), Math.min(...s.hier.votes)]);

// ---------- la page ----------
let vue = null; // l'arène affichée : { cle, boite, aura, score, tenant, mode }
let etat = null; // les dernières données comprises
let minuteurEntree = 0;

function entree() {
  if (!vue || reduit) return;
  clearTimeout(minuteurEntree);
  vue.boite.classList.remove("entree");
  void vue.boite.offsetWidth; // (relance les animations)
  vue.boite.classList.add("entree");
  minuteurEntree = setTimeout(() => vue?.aura?.souffle(), 860);
}

function phraseScore(s) {
  const v = s.cours;
  if (v) {
    if (!v.votes) return "Le score arrive dans un instant.";
    const [x, y] = v.votes;
    if (!x && !y) return "Pas encore de vote : le premier, c'est peut-être toi.";
    const age = v.votesLe ? Math.max(0, Math.round((Date.now() - v.votesLe) / 60_000)) : 0;
    return `${x === y ? `Égalité, ${nombre(x)} partout` : `${pluriel(Math.max(x, y), "vote")} contre ${nombre(Math.min(x, y))}`} · score relu ${age < 1 ? "à l'instant" : `il y a ${age} min`}`;
  }
  const [x, y] = s.hier.votes;
  return x === y ? `Égalité, ${nombre(x)} partout.` : `${pluriel(Math.max(x, y), "vote")} contre ${nombre(Math.min(x, y))}.`;
}
function phraseTemps(s) {
  const t = Date.now();
  const v = s.cours;
  if (v) return v.fin > t ? `Il reste ${duree(v.fin - t)} pour voter.` : "Le vote est fermé : le verdict arrive.";
  if (!s.actif) return "Le duel du jour est en pause.";
  if (s.prochain > t + 60_000) return `Prochain duel dans ${duree(s.prochain - t)}.`;
  return "Le prochain duel arrive dans la minute.";
}
function phraseHier(h) {
  const [x, y] = h.votes;
  if (h.garde) return `Égalité, ${nombre(x)} partout : ${h.gagnant.nom} garde le trône.`;
  if (h.tirage) return `Égalité, ${nombre(x)} partout : le tirage au sort a choisi ${h.gagnant.nom}.`;
  return `${h.gagnant.nom} a battu ${h.perdant.nom}, ${pluriel(Math.max(x, y), "vote")} contre ${nombre(Math.min(x, y))}.${h.pantheon ? " Direction le Panthéon." : ""}`;
}

// le trône, le dernier verdict, les plus titrés, le Panthéon : refaits à chaque lecture (ils ne bougent qu'une fois par jour)
function bas(s) {
  const n = s.roi ? Math.min(s.victoires, s.roi.victoires) : 0;
  const trone = el("section", { class: "carte duel-case duel-trone", "aria-labelledby": "duel-trone-titre" },
    el("h2", { class: "duel-case-titre", id: "duel-trone-titre", text: "Le trône" }),
    s.roi
      ? el("div", { class: "duel-ligne" }, portrait(s.roi, "petit or"),
        el("div", {},
          el("b", { class: "duel-ligne-nom", text: s.roi.nom }),
          s.roi.serie ? el("span", { class: "duel-ligne-serie", text: s.roi.serie }) : null,
          el("div", { class: "duel-pions", role: "img", "aria-label": `${n} victoire${n > 1 ? "s" : ""} de suite sur ${s.victoires}` }, Array.from({ length: s.victoires }, (_, k) => el("i", { class: k < n ? "plein" : "" }))),
          el("p", { class: "duel-note", text: n > 0 ? `${pluriel(n, "victoire")}${n > 1 ? " de suite" : ""}. Encore ${s.victoires - n} avant le Panthéon.` : "Sur le trône, sans victoire pour l'instant." })))
      : el("p", { class: "duel-note", text: s.cours ? "Le trône est libre : le gagnant de ce duel le prend." : "Le trône est libre." }));
  const hier = s.cours && s.hier
    ? el("section", { class: "carte duel-case", "aria-labelledby": "duel-hier-titre" },
      el("h2", { class: "duel-case-titre", id: "duel-hier-titre", text: "Au dernier duel" }),
      el("div", { class: "duel-ligne" }, portrait(s.hier.gagnant, "petit"), el("p", { class: "duel-note", text: phraseHier(s.hier) })),
      s.hier.scene ? boutonScene(s.hier) : null)
    : null;
  const titres = el("section", { class: "carte duel-case", "aria-labelledby": "duel-titres-titre" },
    el("h2", { class: "duel-case-titre", id: "duel-titres-titre", text: "Les plus titrés" }),
    s.classement.length
      ? el("ol", { class: "duel-liste" }, s.classement.map((p, k) => el("li", {},
        el("span", { class: "duel-rang", "aria-hidden": "true", text: String(k + 1) }),
        portrait(p, "mini"),
        el("div", {}, el("b", { class: "duel-ligne-nom", text: p.nom }), el("span", { class: "duel-ligne-serie", text: [p.serie, `${pluriel(p.v, "victoire")} en ${pluriel(p.d, "duel")}`, p.pct ? `${p.pct} % des votes` : ""].filter(Boolean).join(", ") })))))
      : el("p", { class: "duel-note", text: s.duels ? "Pas encore de victoire nette." : "Le classement se construit duel après duel : le premier verdict tombe bientôt." }));
  const pantheon = el("section", { class: "carte duel-case duel-pantheon", "aria-labelledby": "duel-pantheon-titre" },
    el("h2", { class: "duel-case-titre", id: "duel-pantheon-titre", text: "Le Panthéon" }),
    s.pantheon.length
      ? el("ul", { class: "duel-legendes" }, s.pantheon.map((p) => el("li", {}, portrait(p, "petit or"), el("b", { class: "duel-ligne-nom", text: p.nom }), el("span", { class: "duel-ligne-serie", text: [p.serie, p.le ? `entré le ${jourDe(p.le)}` : ""].filter(Boolean).join(", ") }))))
      : el("p", { class: "duel-note", text: `Personne encore. ${s.victoires} victoires de suite, et un perso y entre pour toujours.` }));
  return el("div", { class: "duel-bas" }, trone, hier, titres, pantheon);
}

// ---------- la victoire : une animation pour le gagnant, puis son extrait ----------
// La « scène du vainqueur » (bot 1.50.0) : un court extrait vidéo du perso qui a gagné le dernier duel, choisi par le bot
// (une scène sur une chaîne officielle, ou le trailer de son anime). Elle se joue dans un grand panneau par-dessus la page :
// l'animation (les rayons, le portrait qui tombe, le tampon « VICTOIRE »), puis le lecteur de YouTube dans le cadre, de
// « debut » à « debut + duree ». Rien n'est copié : la vidéo reste chez YouTube (youtube-nocookie.com, permis par la CSP).
// Le lecteur ne se charge qu'à l'ouverture du panneau : au clic, ou tout seul pendant l'heure du verdict, une fois par
// chargement de la page, ou en arrivant par le bouton du Discord (/duel#victoire) ; tout seul, il joue sans le son (le
// navigateur ne laisse jouer le son qu'après un clic sur la page).
const ID_VIDEO = /^[A-Za-z0-9_-]{11}$/;
function sceneSure(x) {
  if (!x || typeof x !== "object" || typeof x.id !== "string" || !ID_VIDEO.test(x.id)) return null;
  return { id: x.id, debut: Math.min(21600, entier(x.debut)), duree: Math.min(90, Math.max(5, entier(x.duree) || 30)), titre: texte(x.titre, 140), chaine: texte(x.chaine, 60), trailer: x.sorte === "trailer", oeuvre: texte(x.oeuvre, 90) };
}
const legendeScene = (h) => (h.scene.trailer ? `Le trailer de ${h.scene.oeuvre || h.gagnant.serie || "son anime"}` : h.scene.titre || `Une scène de ${h.gagnant.nom}`);
function resultatVictoire(h) {
  const [x, y] = h.votes;
  if (h.garde) return `Égalité, ${nombre(x)} partout : ${h.gagnant.nom} garde le trône.`;
  if (h.tirage) return `Égalité, ${nombre(x)} partout : choisi par le tirage au sort.`;
  return `A battu ${h.perdant.nom}, ${pluriel(Math.max(x, y), "vote")} contre ${nombre(Math.min(x, y))}.${h.pantheon ? " Direction le Panthéon !" : ""}`;
}
// (le mot du tampon)
// (des mots qui vont à un gagnant comme à une gagnante)
const tampon = (h) => (h.pantheon ? "PANTHÉON !" : h.garde ? "TRÔNE GARDÉ !" : "VICTOIRE !");

// la vignette sous le dernier duel (et le bouton du verdict) : elle ouvre le panneau
function boutonScene(h) {
  const b = el("button", { type: "button", class: "duel-scene-bouton", "aria-haspopup": "dialog", "aria-label": `Voir la victoire de ${h.gagnant.nom} : ${legendeScene(h)}, ${h.scene.duree} secondes` },
    el("span", { class: "duel-scene-image", "aria-hidden": "true" },
      el("img", { src: `https://i.ytimg.com/vi/${h.scene.id}/hqdefault.jpg`, alt: "", loading: "lazy", decoding: "async", referrerpolicy: "no-referrer" }),
      el("i", { class: "duel-scene-lire" })),
    el("span", { class: "duel-scene-texte", "aria-hidden": "true" },
      el("b", { text: `La victoire de ${h.gagnant.nom}` }),
      el("small", { text: `${legendeScene(h)} · ${h.scene.duree} s` })));
  b.addEventListener("click", () => ouvrirVictoire(h, { depuis: b }));
  b.querySelector("img").addEventListener("error", (e) => e.target.remove(), { once: true });
  return b;
}

const theatre = { boite: null, minuteurs: [], depuis: null };
let victoireJouee = ""; // la victoire déjà jouée toute seule sur cette page (une fois par verdict)
function creerTheatre() {
  const d = el("dialog", { class: "duel-victoire", "aria-labelledby": "dv-titre" });
  // un clic à côté du panneau le ferme ; la fermeture (Échap, un bouton, ce clic) arrête la vidéo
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
function lecteur(h, muet) {
  const sc = h.scene;
  const src = `https://www.youtube-nocookie.com/embed/${sc.id}?start=${sc.debut}&end=${sc.debut + sc.duree}&autoplay=1&rel=0&playsinline=1&iv_load_policy=3${muet ? "&mute=1" : ""}`;
  return el("iframe", { src, title: `${legendeScene(h)} (la victoire de ${h.gagnant.nom})`, allow: "autoplay; encrypted-media; picture-in-picture; fullscreen", referrerpolicy: "strict-origin-when-cross-origin" });
}
function ouvrirVictoire(h, { auto = false, depuis = null } = {}) {
  if (!h?.scene) return;
  const d = theatre.boite || creerTheatre();
  if (d.open) d.close();
  theatre.depuis = depuis;
  const cadre = el("div", { class: "dv-cadre" });
  const jouer = (muet) => {
    theatre.minuteurs.forEach(clearTimeout);
    theatre.minuteurs = [];
    cadre.replaceChildren();
    d.classList.remove("dv-joue");
    if (reduit) { cadre.append(lecteur(h, muet)); return; }
    void d.offsetWidth; // (relance les animations)
    d.classList.add("dv-joue");
    // le lecteur arrive pendant que le cadre s'ouvre : il a le temps de charger
    theatre.minuteurs.push(setTimeout(() => cadre.append(lecteur(h, muet)), 2150));
  };
  const sc = h.scene;
  const source = [sc.chaine, el("a", { href: `https://www.youtube.com/watch?v=${sc.id}&t=${sc.debut}s`, target: "_blank", rel: "noopener", text: "sur YouTube" })].filter(Boolean);
  vider(d,
    el("div", { class: "dv-flash", "aria-hidden": "true" }),
    el("div", { class: "dv-rayons", "aria-hidden": "true" }),
    el("div", { class: "dv-heros", "aria-hidden": "true" },
      portrait(h.gagnant, "dv-grand"),
      el("b", { class: "dv-tampon", text: tampon(h) }),
      el("span", { class: "dv-heros-nom", text: h.gagnant.nom })),
    el("div", { class: `dv-scene${reduit ? " calme" : ""}` },
      el("div", { class: "dv-tete" },
        portrait(h.gagnant, "petit or"),
        el("div", { class: "dv-tete-texte" },
          el("h2", { id: "dv-titre", text: `La victoire de ${h.gagnant.nom}` }),
          el("p", { text: resultatVictoire(h) })),
        el("button", { type: "button", class: "dv-fermer", "aria-label": "Fermer", onclick: () => d.close() })),
      cadre,
      el("p", { class: "dv-legende" }, el("b", { text: legendeScene(h) }), " · ", ...source.flatMap((x, k) => (k ? [" · ", x] : [x]))),
      auto ? el("p", { class: "dv-son", text: "Lancé sans le son : touche le lecteur pour l'entendre." }) : null,
      el("div", { class: "dv-boutons" },
        el("button", { type: "button", class: "btn btn-plein btn-petit", text: "Revoir la victoire", onclick: (e) => { e.currentTarget.closest(".dv-scene")?.querySelector(".dv-son")?.remove(); jouer(false); } }),
        el("button", { type: "button", class: "btn btn-contour btn-petit", text: "Fermer", onclick: () => d.close() }))));
  document.documentElement.classList.add("dv-ouvert");
  d.showModal();
  jouer(auto);
}

function rendre(d) {
  const z = $("duel-app");
  if (!z) return;
  const s = comprendre(d);
  etat = s;
  const message = (titre, phrase, lien = true) => {
    vue?.aura?.arreter();
    vue = null;
    document.title = "Duel du jour · Barhaw";
    vider(z, el("div", { class: "carte duel-vide" }, el("b", { text: titre }), el("p", { text: phrase }), lien ? el("a", { class: "btn btn-plein", href: s?.invite || "/site#discord", ...(s?.invite ? { target: "_blank", rel: "noopener" } : {}), text: "Rejoindre le Discord" }) : null));
  };
  if (d?.horsLigne) return message("Le bot fait une pause", "Il ne répond pas pour l'instant : le duel revient dans un moment.", false);
  if (!s || (!s.cours && !s.hier)) {
    return s?.actif
      ? message("Le premier duel arrive", "Il part sur le Discord dans un instant, puis tous les jours à la même heure.")
      : message("Le duel du jour arrive bientôt ici", "Il se joue sur le Discord Barhaw, tous les jours à 12 h : deux persos, un vote, un verdict.");
  }
  const v = s.cours;
  const cle = v ? `duel:${v.a.id}:${v.b.id}:${v.fin}` : `verdict:${s.hier.gagnant.nom}:${s.hier.perdant.nom}:${s.hier.votes.join("-")}`;
  const nouvelle = !vue || vue.cle !== cle;
  if (nouvelle) {
    vue?.aura?.arreter();
    const a = arene(s);
    const sc = score();
    const temps = el("p", { class: "duel-temps" });
    const actions = el("div", { class: "duel-actions" });
    vue = { cle, ...a, score: sc, temps, actions, aura: reduit ? null : creerAura(a.toile, a.boite), zoneBas: el("div", {}) };
    vider(z,
      ESSAI ? el("p", { class: "duel-essai", role: "note", text: "Essai : un faux duel, pour voir la page. Le vrai duel vient du bot." }) : null,
      a.boite,
      el("div", { class: "carte duel-bandeau" }, sc.boite, el("div", { class: "duel-pied" }, temps, actions)),
      vue.zoneBas);
    document.title = v ? `${v.a.nom} contre ${v.b.nom} · Duel du jour · Barhaw` : "Duel du jour · Barhaw";
  }
  // ce qui bouge d'une lecture à l'autre : le score, le temps, les boutons, le bas de la page
  vue.score.regler(votesAffiches(s), phraseScore(s));
  vue.temps.textContent = phraseTemps(s);
  vider(vue.actions,
    boutonDiscord(s, v ? v.lien : ""),
    !v && s.hier.scene ? el("button", { type: "button", class: "btn btn-plein btn-petit", "aria-haspopup": "dialog", text: "La scène du vainqueur", onclick: (e) => ouvrirVictoire(s.hier, { depuis: e.currentTarget }) }) : null,
    reduit ? null : el("button", { type: "button", class: "btn btn-contour btn-petit", onclick: entree, text: "Revoir l'entrée" }));
  vider(vue.zoneBas, bas(s));
  if (vue.aura) {
    if (v) vue.aura.regler({ ...forces(v.votes), trone: vue.tenant });
    else vue.aura.regler({ a: s.hier.egalite && !s.hier.garde && !s.hier.tirage ? 1 : 1.35, b: s.hier.egalite ? 1 : 0, or: !(s.hier.egalite && !s.hier.garde && !s.hier.tirage) });
  }
  if (nouvelle) {
    vue.aura?.demarrer();
    entree();
    // l'heure du verdict : après l'entrée, la victoire se joue toute seule, une fois (pas avec « réduire les animations »).
    // Le bouton « Voir la victoire sur le site » du message de victoire sur Discord (bot 1.50.2) mène à /duel#victoire :
    // la victoire s'ouvre alors aussi toute seule, à toute heure (et même avec « réduire les animations », sans animation).
    const h = s.hier;
    const parDiscord = location.hash === "#victoire";
    if (parDiscord) history.replaceState(null, "", `${location.pathname}${location.search}`); // (un rechargement ne la rejoue pas)
    if (h?.scene && ((!v && !reduit) || parDiscord) && victoireJouee !== cle) {
      setTimeout(() => {
        if (vue?.cle !== cle || document.hidden || theatre.boite?.open || victoireJouee === cle) return;
        victoireJouee = cle;
        ouvrirVictoire(h, { auto: true });
      }, reduit ? 400 : 2300);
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
setInterval(() => { if (vue && etat && !document.hidden) { vue.temps.textContent = phraseTemps(etat); vue.score.regler(votesAffiches(etat), phraseScore(etat)); } }, 30_000);
// le bot relit le score chaque minute (bot 1.49.1 ; toutes les 5 minutes en 1.49.0) : la page le redemande chaque minute (Vercel garde la réponse 20 s)
setInterval(() => { if (!document.hidden) charger(); }, 60_000);
document.addEventListener("visibilitychange", () => { if (!document.hidden) charger(); });
charger();
