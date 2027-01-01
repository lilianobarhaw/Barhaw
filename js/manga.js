// LE COIN MANGA (la page /manga) : les actus du salon manga du Discord Barhaw, à regarder ici.
//   · La grille de la semaine : les épisodes d'anime qui sortent, jour par jour (7 jours à partir d'aujourd'hui). Aujourd'hui,
//     ceux qui sont déjà sortis s'effacent un peu et le prochain est mis en avant.
//   · Le duel du jour (en petit, avec un lien vers /duel) et les anniversaires des persos.
//   · Les derniers chapitres officiels (le lien MANGA Plus, jamais le titre : pas de spoiler), les trailers et extraits
//     VOSTFR (à lire ici, dans le lecteur de YouTube), et une fiche par série de la commu.
// Tout vient du bot, par /api/public?page=manga (lib/manga.js et lib/duel.js du bot, à partir de la 1.50.0) : des œuvres,
// des persos de fiction, des heures et des adresses officielles, aucun pseudo. Les images sont celles d'AniList et de
// YouTube, chargées depuis leurs serveurs : le site n'en garde aucune. Rien n'est gardé dans le navigateur.

import { barre, quiSuisJe } from "./commun.js";
barre(); quiSuisJe();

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
const reduit = Boolean(window.matchMedia?.("(prefers-reduced-motion: reduce)").matches);
const entier = (x) => Math.max(0, Math.floor(Number(x) || 0));
const instant = (x) => (Number.isFinite(Number(x)) && Number(x) > 0 ? Number(x) : 0);
const texte = (x, max = 120) => String(x ?? "").replace(/\s+/g, " ").trim().slice(0, max);
const pluriel = (n, mot) => `${n} ${mot}${n > 1 ? "s" : ""}`;

// ce qui vient du bot n'est jamais mis tel quel dans la page : du texte seulement, et des adresses vérifiées une à une
const AFFICHE = /^https:\/\/s4\.anilist\.co\/file\/anilistcdn\/media\/(?:anime|manga)\/cover\/[a-z]+\/[A-Za-z0-9._-]+\.(?:jpe?g|png|webp)$/;
const PERSO = /^https:\/\/s4\.anilist\.co\/file\/anilistcdn\/character\/[a-z]+\/[A-Za-z0-9._-]+\.(?:jpe?g|png|webp)$/;
const afficheSure = (u) => (AFFICHE.test(String(u || "")) ? String(u) : "");
const persoSur = (u) => (PERSO.test(String(u || "")) ? String(u) : "");
const ficheSure = (u) => (/^https:\/\/anilist\.co\/(?:anime|manga)\/\d{1,9}$/.test(String(u || "")) ? String(u) : "");
const mangaplusSur = (u) => (/^https:\/\/mangaplus\.shueisha\.co\.jp\/viewer\/\d{1,12}$/.test(String(u || "")) ? String(u) : "");
const videoSure = (id) => (/^[A-Za-z0-9_-]{11}$/.test(String(id || "")) ? String(id) : "");
const couleurSure = (c) => (/^#[0-9a-f]{6}$/i.test(String(c || "")) ? String(c) : "");
const JOUR_CLE = /^\d{4}-\d{2}-\d{2}$/;
const SERIES_CONNUES = /^[a-z0-9-]{1,40}$/;
const PLATEFORMES = new Set(["Crunchyroll", "ADN", "Netflix", "Disney+", "Prime Video"]);

// ---------- les dates, à l'heure de Paris ----------
const PARIS = "Europe/Paris";
const H = 3_600_000;
const JOUR = 24 * H;
const heureDe = (t) => new Date(t).toLocaleTimeString("fr-FR", { timeZone: PARIS, hour: "2-digit", minute: "2-digit" }).replace(":", " h ");
const cleDuJour = (t) => new Date(t).toLocaleDateString("fr-CA", { timeZone: PARIS }); // « 2026-12-11 »
// un jour « 2026-12-11 » → une date posée à midi (le bon jour partout dans le monde)
const midi = (cle) => new Date(`${cle}T12:00:00Z`);
const semaineCourt = (cle) => midi(cle).toLocaleDateString("fr-FR", { timeZone: "UTC", weekday: "short" }).replace(".", "");
const numeroDuJour = (cle) => midi(cle).toLocaleDateString("fr-FR", { timeZone: "UTC", day: "numeric" });
const jourLong = (cle) => midi(cle).toLocaleDateString("fr-FR", { timeZone: "UTC", weekday: "long", day: "numeric", month: "long" }).replace(/ 1 /, " 1er ");
const dateCourte = (t) => new Date(t).toLocaleDateString("fr-FR", { timeZone: PARIS, day: "numeric", month: "long" }).replace(/^1 /, "1er ");
const dateAvecAnnee = (t) => new Date(t).toLocaleDateString("fr-FR", { timeZone: PARIS, day: "numeric", month: "long", year: "numeric" }).replace(/^1 /, "1er ");
const jourEtHeure = (t) => `${new Date(t).toLocaleDateString("fr-FR", { timeZone: PARIS, weekday: "long", day: "numeric", month: "long" }).replace(/ 1 /, " 1er ")} à ${heureDe(t)}`;
// « dans 2 h 10 », « dans 35 min »
function dans(ms) {
  const m = Math.max(1, Math.round(ms / 60_000));
  if (m < 60) return `dans ${m} min`;
  const h = Math.floor(m / 60);
  return m % 60 ? `dans ${h} h ${String(m % 60).padStart(2, "0")}` : `dans ${h} h`;
}
// « aujourd'hui », « hier », « il y a 5 jours », puis la date
function ilYa(t, maintenant = Date.now()) {
  const j = Math.round((midi(cleDuJour(maintenant)) - midi(cleDuJour(t))) / JOUR);
  if (j <= 0) return "aujourd'hui";
  if (j === 1) return "hier";
  if (j < 15) return `il y a ${j} jours`;
  return j < 300 ? `le ${dateCourte(t)}` : `le ${dateAvecAnnee(t)}`;
}
function duree(ms) {
  const m = Math.max(0, Math.round(ms / 60_000));
  if (m < 1) return "moins d'une minute";
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60);
  return m % 60 ? `${h} h ${String(m % 60).padStart(2, "0")}` : `${h} h`;
}
const initiales = (nom) => nom.split(/[\s.:]+/).filter(Boolean).slice(0, 2).map((m) => m[0]).join("").toUpperCase();

// ---------- l'essai (jamais sur le vrai site) ----------
// Sur un aperçu de Vercel (ou en local), « /manga?essai=1 » montre une semaine d'exemple, pour voir la page avant que le
// bot ne lui donne la vraie. Sur barhaw.vercel.app : ignoré. L'exemple n'est téléchargé que dans ce cas.
const ESSAI = (() => {
  const h = location.hostname;
  const permis = h === "localhost" || h === "127.0.0.1" || (h.endsWith(".vercel.app") && h !== "barhaw.vercel.app");
  return permis ? new URLSearchParams(location.search).get("essai") : null;
})();

// ---------- ce que le bot donne ----------
async function lire() {
  if (ESSAI) {
    try { return (await import("./manga-essai.js")).donneesEssai(ESSAI); } catch { return { horsLigne: true }; }
  }
  const c = new AbortController();
  const minuteur = setTimeout(() => c.abort(), 12_000);
  try {
    const r = await fetch("/api/public?page=manga", { headers: { Accept: "application/json" }, signal: c.signal });
    return r.ok ? await r.json() : { horsLigne: true };
  } catch { return { horsLigne: true }; } finally { clearTimeout(minuteur); }
}
const serieCommu = (x) => (SERIES_CONNUES.test(String(x || "")) ? String(x) : "");
const plateformes = (l) => (Array.isArray(l) ? l.map((p) => texte(p, 20)).filter((p) => PLATEFORMES.has(p)).slice(0, 2) : []);
function episode(e) {
  const t = instant(e?.t);
  const titre = texte(e?.titre, 90);
  if (!t || !titre) return null;
  return { t, ep: entier(e.ep), titre, image: afficheSure(e.image), couleur: couleurSure(e.couleur), lien: ficheSure(e.lien), commu: serieCommu(e.commu), plateformes: plateformes(e.plateformes), premier: Boolean(e.premier), dernier: Boolean(e.dernier) };
}
function chapitre(c) {
  const lien = mangaplusSur(c?.lien);
  const num = Number(c?.num);
  if (!lien || !Number.isFinite(num) || num <= 0) return null;
  return { num, le: instant(c.le), lien, langue: c.langue === "fr" ? "fr" : "en" };
}
function persoDe(p) {
  const nom = texte(p?.nom, 60);
  return nom ? { nom, serie: texte(p.serie, 60), image: persoSur(p.image) } : null;
}
function duelDe(d) {
  if (!d || typeof d !== "object") return null;
  const c = d.duel && persoDe(d.duel.a) && persoDe(d.duel.b)
    ? { a: persoDe(d.duel.a), b: persoDe(d.duel.b), fin: instant(d.duel.fin), votes: Array.isArray(d.duel.votes) && d.duel.votes.length === 2 ? [entier(d.duel.votes[0]), entier(d.duel.votes[1])] : null }
    : null;
  return { actif: d.actif !== false, heure: Number.isInteger(d.heure) && d.heure >= 0 && d.heure <= 23 ? d.heure : 12, prochain: instant(d.prochain), cours: c };
}
// → ce qu'il faut pour la page, nettoyé. etat : « hors-ligne » (le bot ne répond pas), « absent » (un bot d'avant la
// 1.50.0), « sans-actus » (le salon manga n'est pas réglé : seulement le duel et les anniversaires), ou « pret »
function comprendre(d) {
  if (!d || typeof d !== "object" || d.horsLigne) return { etat: "hors-ligne" };
  if (d.absent) return { etat: "absent" };
  const duel = duelDe(d.duel);
  const annivs = (Array.isArray(d.anniversaires) ? d.anniversaires : []).map(persoDe).filter(Boolean).slice(0, 13);
  if (d.actif !== true || !Array.isArray(d.semaine)) return { etat: "sans-actus", duel, annivs };
  const semaine = d.semaine.slice(0, 7)
    .map((j) => ({ jour: JOUR_CLE.test(String(j?.jour || "")) ? j.jour : "", episodes: Array.isArray(j?.episodes) ? j.episodes.map(episode).filter(Boolean).slice(0, 20) : null }))
    .filter((j) => j.jour);
  const series = (Array.isArray(d.series) ? d.series : []).slice(0, 12).map((s) => {
    const nom = texte(s?.nom, 60);
    const id = serieCommu(s?.id);
    if (!nom || !id) return null;
    const a = s.anime && texte(s.anime.titre, 90)
      ? { titre: texte(s.anime.titre, 90), lien: ficheSure(s.anime.lien), t: instant(s.anime.t), ep: entier(s.anime.ep), film: Boolean(s.anime.film), plateformes: plateformes(s.anime.plateformes) }
      : null;
    return { id, nom, image: afficheSure(s.image), couleur: couleurSure(s.couleur), lien: ficheSure(s.lien), statut: ["pause", "termine", "arrete"].includes(s.statut) ? s.statut : "", chapitre: chapitre(s.chapitre), anime: a };
  }).filter(Boolean);
  const parSerie = new Map(series.map((s) => [s.id, s]));
  const chapitres = (Array.isArray(d.chapitres) ? d.chapitres : []).slice(0, 12).map((c) => {
    const base = chapitre(c);
    const nom = texte(c?.nom, 60);
    return base && nom ? { ...base, nom, serie: serieCommu(c.serie), image: parSerie.get(serieCommu(c.serie))?.image || "", couleur: parSerie.get(serieCommu(c.serie))?.couleur || "" } : null;
  }).filter(Boolean);
  const videos = (Array.isArray(d.videos) ? d.videos : []).slice(0, 9).map((v) => {
    const id = videoSure(v?.id);
    const titre = texte(v?.titre, 140);
    if (!id || !titre) return null;
    return { id, titre, chaine: texte(v.chaine, 40), le: instant(v.le), genre: ["trailer", "teaser", "generique", "extrait"].includes(v.genre) ? v.genre : "extrait", vo: Boolean(v.vo), commu: serieCommu(v.commu) };
  }).filter(Boolean);
  return { etat: "pret", duel, annivs, semaine, series, chapitres, videos };
}

// ---------- les morceaux de la page ----------
const titreBloc = (mot, suite, note) => el("header", { class: "manga-tete" },
  el("h2", { class: "manga-h2", text: `${mot}${suite ? ` ${suite}` : ""}` }),
  note ? el("p", { class: "manga-note", text: note }) : null);

// une image qui ne charge pas laisse la place à des initiales : la page ne montre jamais une image cassée
function image(src, nom, classe, { large = 230, haut = 325 } = {}) {
  const repli = el("span", { class: `${classe} manga-sans-image`, "aria-hidden": "true", text: initiales(nom) || "?" });
  if (!src) return repli;
  const img = el("img", { class: classe, src, alt: "", width: large, height: haut, loading: "lazy", decoding: "async", referrerpolicy: "no-referrer" });
  img.addEventListener("error", () => img.replaceWith(repli), { once: true });
  return img;
}

// ── la grille de la semaine ──
const vue = { etat: "", choisi: "", semaine: [], affiches: [], premiereFois: true, boites: {}, duelTemps: null, montrer: null };
// le nom d'un onglet de jour, en grand et en étroit (sur un téléphone, sept onglets tiennent sur une ligne)
function etiquetteJour(cle, k) {
  const jour = semaineCourt(cle);
  const n = numeroDuJour(cle);
  if (k === 0) return { haut: "Aujourd'hui", bas: `${jour} ${n}`, hautEtroit: "Auj.", basEtroit: n };
  if (k === 1) return { haut: "Demain", bas: `${jour} ${n}`, hautEtroit: "Dem.", basEtroit: n };
  return { haut: jour, bas: n, hautEtroit: jour, basEtroit: n };
}
function affiche(e, i) {
  const quoi = `${heureDe(e.t)} : ${e.titre}, épisode ${e.ep}${e.plateformes.length ? `, sur ${e.plateformes.join(" et ")}` : ""}`;
  const marque = el("span", { class: "manga-marque", hidden: true });
  const corps = [
    el("span", { class: "manga-visuel" }, image(e.image, e.titre, "manga-couverture"), el("span", { class: "manga-heure", text: heureDe(e.t) }), marque),
    el("span", { class: "manga-titre", text: e.titre }),
    el("span", { class: "manga-ep" }, `Épisode ${e.ep}`, e.premier ? el("b", { class: "manga-neuf", text: "Nouveau" }) : null, e.dernier && !e.premier ? el("b", { class: "manga-fin", text: "Dernier" }) : null),
    e.plateformes.length ? el("span", { class: "manga-ou", text: e.plateformes.join(", ") }) : null,
    e.commu ? el("span", { class: "manga-commu", text: "Série de la commu" }) : null,
  ];
  const attrs = { class: `manga-affiche${e.commu ? " mg-commu" : ""}`, style: `--i:${i}${e.couleur ? `;--teinte:${e.couleur}` : ""}`, "aria-label": quoi };
  const carte = e.lien ? el("a", { ...attrs, href: e.lien, target: "_blank", rel: "noopener noreferrer" }, corps) : el("div", attrs, corps);
  vue.affiches.push({ t: e.t, carte, marque });
  return el("li", {}, carte);
}
// aujourd'hui : ce qui est sorti s'efface un peu, le prochain est mis en avant (remis à jour chaque demi-minute, sans rien redemander)
function marquerLesHeures() {
  const t = Date.now();
  // le prochain épisode de toute la semaine (pas le premier du jour qu'on regarde)
  let suivant = Infinity;
  for (const j of vue.semaine) for (const e of j.episodes || []) if (e.t > t && e.t < suivant) suivant = e.t;
  let pris = false;
  for (const a of vue.affiches) {
    const passe = a.t <= t;
    const leProchain = !passe && !pris && a.t === suivant;
    if (leProchain) pris = true;
    a.carte.classList.toggle("mg-sorti", passe);
    a.carte.classList.toggle("mg-prochain", leProchain);
    a.marque.hidden = !(passe || leProchain);
    a.marque.textContent = passe ? "Sorti" : leProchain ? dans(a.t - t) : "";
  }
  // le temps qu'il reste au duel du jour
  if (vue.duelTemps?.noeud.isConnected) vue.duelTemps.noeud.textContent = tempsDuDuel(vue.duelTemps.fin);
}
function journee(j) {
  vue.affiches = [];
  if (!j) return el("p", { class: "manga-rien", text: "Pas de grille pour ce jour." });
  if (j.episodes === null) return el("p", { class: "manga-rien", text: "La grille de ce jour arrive dans quelques minutes." });
  if (!j.episodes.length) return el("p", { class: "manga-rien", text: "Aucun épisode repéré ce jour-là." });
  return el("ol", { class: "manga-affiches" }, j.episodes.map(affiche));
}
function grille(m, racine) {
  vue.semaine = m.semaine;
  if (!m.semaine.some((j) => j.jour === vue.choisi)) vue.choisi = m.semaine[0]?.jour || "";
  const panneau = el("div", { class: "manga-journee", id: "manga-journee", role: "tabpanel", tabindex: "0" });
  const titreJour = el("p", { class: "manga-jour-long" });
  const onglets = [];
  const montrer = (cle, anime) => {
    vue.choisi = cle;
    const j = m.semaine.find((x) => x.jour === cle);
    for (const o of onglets) {
      const actif = o.dataset.jour === cle;
      o.setAttribute("aria-selected", actif ? "true" : "false");
      o.tabIndex = actif ? 0 : -1;
      if (actif) panneau.setAttribute("aria-labelledby", o.id);
    }
    const n = j?.episodes?.length || 0;
    titreJour.textContent = `${jourLong(cle).replace(/^./, (c) => c.toUpperCase())}${n ? `, ${pluriel(n, "épisode")}` : ""}`;
    vider(panneau, journee(j));
    marquerLesHeures();
    panneau.classList.remove("mg-change", "mg-entree");
    if (anime && !reduit) { void panneau.offsetWidth; panneau.classList.add(anime); }
  };
  m.semaine.forEach((j, k) => {
    const e = etiquetteJour(j.jour, k);
    const n = j.episodes?.length || 0;
    const o = el("button", { class: "manga-jour", id: `manga-jour-${j.jour}`, type: "button", role: "tab", "aria-controls": "manga-journee", "data-jour": j.jour, "aria-label": `${jourLong(j.jour)}${j.episodes ? `, ${pluriel(n, "épisode")}` : ""}` },
      el("span", { class: "manga-jour-haut" }, el("span", { class: "manga-large", text: e.haut }), el("span", { class: "manga-etroit", text: e.hautEtroit })),
      el("span", { class: "manga-jour-bas" }, el("span", { class: "manga-large", text: e.bas }), el("span", { class: "manga-etroit", text: e.basEtroit })),
      j.episodes && n ? el("i", { class: "manga-jour-n", "aria-hidden": "true", text: String(n) }) : null);
    o.addEventListener("click", () => montrer(j.jour, "mg-change"));
    onglets.push(o);
  });
  const liste = el("div", { class: "manga-jours", role: "tablist", "aria-label": "Les jours de la semaine" }, onglets);
  // au clavier : les flèches passent d'un jour à l'autre
  liste.addEventListener("keydown", (e) => {
    const sens = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : e.key === "Home" ? "debut" : e.key === "End" ? "fin" : 0;
    if (!sens) return;
    e.preventDefault();
    const i = onglets.findIndex((o) => o.dataset.jour === vue.choisi);
    const but = sens === "debut" ? 0 : sens === "fin" ? onglets.length - 1 : (i + sens + onglets.length) % onglets.length;
    montrer(onglets[but].dataset.jour, "mg-change");
    onglets[but].focus();
  });
  vider(racine,
    titreBloc("La grille de", "la semaine", "Heures de sortie au Japon, en heure de Paris. Sur les plateformes françaises, c'est souvent un peu plus tard."),
    liste, titreJour, panneau);
  vue.montrer = (cle) => { if (m.semaine.some((j) => j.jour === cle)) montrer(cle, "mg-change"); };
  montrer(vue.choisi, vue.premiereFois ? "mg-entree" : null);
  vue.premiereFois = false;
}

// ── le duel du jour, en petit ──
function portrait(p, camp) {
  return el("span", { class: `manga-duel-camp ${camp}` }, image(p.image, p.nom, "manga-duel-portrait", { large: 120, haut: 120 }), el("b", { text: p.nom }));
}
const tempsDuDuel = (fin) => (fin - Date.now() > 0 ? `Encore ${duree(fin - Date.now())} pour voter sur le Discord` : "Le vote est clos, le verdict arrive");
function duelEnPetit(d) {
  const tete = el("span", { class: "manga-cote-titre", text: "Duel du jour" });
  vue.duelTemps = null;
  if (d?.cours) {
    const c = d.cours;
    const temps = el("span", { class: "manga-duel-temps", text: tempsDuDuel(c.fin) });
    vue.duelTemps = { noeud: temps, fin: c.fin };
    const total = c.votes ? c.votes[0] + c.votes[1] : 0;
    const score = c.votes && total ? `${c.votes[0]} à ${c.votes[1]}` : "Pas encore de vote";
    return el("a", { class: "manga-duel", href: "/duel", "aria-label": `Le duel du jour : ${c.a.nom} contre ${c.b.nom}. ${score}. Voir le duel.` },
      tete,
      el("span", { class: "manga-duel-arene" }, portrait(c.a, "mg-a"), el("i", { class: "manga-duel-vs", "aria-hidden": "true", text: "VS" }), portrait(c.b, "mg-b")),
      el("span", { class: "manga-duel-score", text: score }),
      temps,
      el("span", { class: "btn btn-plein btn-petit manga-duel-bouton", text: "Voir le duel" }));
  }
  const quand = d?.actif && d.prochain > Date.now() ? `Le prochain duel part ${dans(d.prochain - Date.now())}.` : `Tous les jours à ${d?.heure ?? 12} h, deux persos d'anime s'affrontent sur le Discord.`;
  return el("a", { class: "manga-duel mg-calme", href: "/duel" }, tete, el("span", { class: "manga-duel-temps", text: quand }), el("span", { class: "btn btn-contour btn-petit manga-duel-bouton", text: "Voir le duel du jour" }));
}
// ── les séries de la commu cette semaine : leurs épisodes à venir, d'un coup d'œil (un clic ouvre le jour dans la grille) ──
function rendezVous(m) {
  const t = Date.now();
  const liste = [];
  m.semaine.forEach((j, k) => { for (const e of j.episodes || []) if (e.commu && e.t > t) liste.push({ ...e, jour: j.jour, k }); });
  if (!liste.length) return null;
  const quand = (e) => `${e.k === 0 ? "Aujourd'hui" : e.k === 1 ? "Demain" : jourLong(e.jour).replace(/^./, (c) => c.toUpperCase())} à ${heureDe(e.t)}`;
  return el("section", { class: "manga-rdv", "aria-label": "Les séries de la commu cette semaine" },
    el("span", { class: "manga-cote-titre", text: "La commu cette semaine" }),
    el("ul", {}, liste.slice(0, 5).map((e) => el("li", {}, el("button", { type: "button", style: e.couleur ? `--teinte:${e.couleur}` : null, "aria-label": `${e.titre}, épisode ${e.ep}, ${quand(e)}. Voir ce jour dans la grille.`, onclick: () => { vue.montrer?.(e.jour); $("grille")?.scrollIntoView({ behavior: reduit ? "auto" : "smooth", block: "start" }); } },
      el("small", { text: quand(e) }), el("b", { text: e.titre }), el("span", { text: `Épisode ${e.ep}${e.plateformes.length ? ` · ${e.plateformes.join(", ")}` : ""}` }))))));
}
function anniversaires(liste) {
  if (!liste.length) return null;
  return el("section", { class: "manga-annivs", "aria-label": "Les anniversaires du jour" },
    el("span", { class: "manga-cote-titre", text: liste.length > 1 ? "Anniversaires du jour" : "Anniversaire du jour" }),
    el("ul", {}, liste.map((p) => el("li", {}, image(p.image, p.nom, "manga-anniv-portrait", { large: 56, haut: 56 }), el("span", {}, el("b", { text: p.nom }), p.serie ? el("small", { text: p.serie }) : null)))));
}

// ── les derniers chapitres ──
const RECENT = 45 * JOUR; // un chapitre de plus de 45 jours n'est plus une actu : il reste dans la fiche de sa série
function chapitres(m) {
  const t = Date.now();
  const recents = m.chapitres.filter((c) => c.le && t - c.le < RECENT).slice(0, 4);
  if (!recents.length) return null;
  return el("section", { class: "manga-bloc", id: "chapitres" },
    titreBloc("Les derniers", "chapitres", "Gratuits et officiels sur MANGA Plus, le site de l'éditeur."),
    el("div", { class: "manga-chapitres" }, recents.map((c) => el("article", { class: "manga-chapitre", style: c.couleur ? `--teinte:${c.couleur}` : null },
      image(c.image, c.nom, "manga-chapitre-image", { large: 92, haut: 130 }),
      el("div", { class: "manga-chapitre-texte" },
        el("h3", { text: c.nom }),
        el("p", { class: "manga-numero" }, el("small", { text: "Chapitre" }), String(c.num).replace(".", ",")),
        el("p", { class: "manga-quand", text: `Sorti ${ilYa(c.le, t)}, ${c.langue === "fr" ? "en français" : "en anglais"}` }),
        el("a", { class: "btn btn-plein btn-petit", href: c.lien, target: "_blank", rel: "noopener noreferrer", "aria-label": `Lire le chapitre ${c.num} de ${c.nom} sur MANGA Plus` }, "Lire sur MANGA Plus"))))));
}

// ── les trailers et extraits ──
const GENRES = { trailer: "Trailer", teaser: "Teaser", generique: "Générique", extrait: "Extrait" };
const SORTE = /^(?:trailer|teaser|bande[- ]annonce|r[ée]cap|[ée]pisode|extrait|opening|ending|g[ée]n[ée]rique)/i;
// Beaucoup de titres finissent par ce qu'est la vidéo (« Ao Ashi S2 | Trailer Officiel », « Utena | Épisode 1 ») : cette fin
// devient l'étiquette, et le titre garde le nom de l'œuvre. Sinon, l'étiquette est celle que le bot a rangée.
function titreEtSorte(v) {
  const i = v.titre.lastIndexOf(" | ");
  const fin = i > 0 ? v.titre.slice(i + 3).trim() : "";
  if (fin && fin.length <= 28 && SORTE.test(fin)) return { titre: v.titre.slice(0, i).trim(), sorte: fin.charAt(0).toUpperCase() + fin.slice(1) };
  return { titre: v.titre, sorte: GENRES[v.genre] };
}
let lecteurOuvert = null; // un seul lecteur à la fois
function video(v) {
  const { titre, sorte } = titreEtSorte(v);
  const cadre = el("div", { class: "manga-video-cadre" });
  const vignette = () => {
    const img = el("img", { src: `https://i.ytimg.com/vi/${v.id}/hqdefault.jpg`, alt: "", width: 480, height: 360, loading: "lazy", decoding: "async", referrerpolicy: "no-referrer" });
    img.addEventListener("error", () => img.remove(), { once: true });
    return el("button", { class: "manga-video-lire", type: "button", "aria-label": `Lire la vidéo : ${v.titre}`, onclick: lancer }, img, el("span", { class: "manga-video-bouton", "aria-hidden": "true" }));
  };
  function fermer() { vider(cadre, vignette()); }
  function lancer() {
    if (lecteurOuvert && lecteurOuvert !== fermer) lecteurOuvert();
    lecteurOuvert = fermer;
    vider(cadre, el("iframe", { src: `https://www.youtube-nocookie.com/embed/${v.id}?autoplay=1&rel=0`, title: v.titre, allow: "autoplay; encrypted-media; picture-in-picture; fullscreen", referrerpolicy: "strict-origin-when-cross-origin", loading: "lazy" }));
  }
  fermer();
  return el("article", { class: "manga-video" },
    cadre,
    el("p", { class: "manga-video-genre" }, el("b", { text: sorte }), el("span", { text: v.vo ? "VO sous-titrée anglais" : "VOSTFR" }), v.commu ? el("span", { class: "manga-commu", text: "Série de la commu" }) : null),
    el("h3", { text: titre }),
    el("p", { class: "manga-quand" }, v.chaine ? `${v.chaine}, ` : "", v.le ? `${ilYa(v.le)}, ` : "", el("a", { href: `https://www.youtube.com/watch?v=${v.id}`, target: "_blank", rel: "noopener noreferrer", text: "sur YouTube" })));
}
function videos(m) {
  if (!m.videos.length) return null;
  return el("section", { class: "manga-bloc", id: "videos" },
    titreBloc("Trailers et", "extraits", "Les vidéos officielles de Crunchyroll et d'ADN, à regarder ici."),
    el("div", { class: "manga-videos" }, m.videos.map(video)));
}

// ── les séries de la commu ──
const STATUTS = { pause: "Manga en pause", termine: "Manga terminé", arrete: "Manga arrêté" };
function fiche(s) {
  const t = Date.now();
  const c = s.chapitre;
  const a = s.anime;
  const ligneManga = c
    ? el("p", { class: "manga-ligne" }, el("b", { text: "Manga" }), `Chapitre ${String(c.num).replace(".", ",")}, sorti ${ilYa(c.le, t)}. `, el("a", { href: c.lien, target: "_blank", rel: "noopener noreferrer", "aria-label": `Lire le chapitre ${c.num} de ${s.nom} sur MANGA Plus`, text: "Le lire" }))
    : el("p", { class: "manga-ligne" }, el("b", { text: "Manga" }), "Pas de chapitre sur MANGA Plus.");
  let animeTexte = "Pas d'anime en cours.";
  if (a) {
    const quoi = a.film ? "Film" : a.ep ? `Épisode ${a.ep}` : "";
    if (a.t > t) animeTexte = `${a.titre}${quoi ? `, ${quoi.toLowerCase()}` : ""}, ${jourEtHeure(a.t)}.`;
    else if (a.t) animeTexte = `${a.titre}${quoi ? `, ${quoi.toLowerCase()}` : ""}, sorti ${ilYa(a.t, t)}.`;
    else animeTexte = `${a.titre} : annoncé, pas encore de date.`;
  }
  return el("article", { class: "manga-fiche", style: s.couleur ? `--teinte:${s.couleur}` : null },
    image(s.image, s.nom, "manga-fiche-image", { large: 230, haut: 325 }),
    el("div", { class: "manga-fiche-texte" },
      el("h3", { text: s.nom }),
      s.statut ? el("p", { class: "manga-statut", text: STATUTS[s.statut] }) : null,
      ligneManga,
      el("p", { class: "manga-ligne" }, el("b", { text: "Anime" }), animeTexte, a?.plateformes.length ? el("small", { text: ` ${a.plateformes.join(", ")}` }) : null),
      s.lien ? el("a", { class: "manga-fiche-lien", href: s.lien, target: "_blank", rel: "noopener noreferrer", text: "La fiche sur AniList" }) : null));
}
function series(m) {
  if (!m.series.length) return null;
  return el("section", { class: "manga-bloc", id: "series" },
    titreBloc("Les séries de", "la commu", "Celles que le salon manga suit : où en est le manga, quand revient l'anime."),
    el("div", { class: "manga-series" }, m.series.map(fiche)));
}

// ── quand il n'y a rien à montrer ──
function vide(titre, phrase, bouton = true) {
  return el("div", { class: "carte manga-vide" }, el("b", { text: titre }), el("p", { text: phrase }), bouton ? el("a", { class: "btn btn-plein btn-petit", href: "/duel", text: "Voir le duel du jour" }) : null);
}

// ---------- la page ----------
// Chaque morceau (le duel et les anniversaires, la grille, les chapitres, les vidéos, les séries) a sa boîte, et n'est refait
// que si ses données ont changé : un vote de plus au duel ne referme pas le trailer qu'on regarde.
const signatures = new Map();
let modele = null;
function maj(nom, donnees, faire) {
  const s = JSON.stringify(donnees);
  if (signatures.get(nom) === s) return;
  signatures.set(nom, s);
  faire(vue.boites[nom]);
}
function rendre(m) {
  const app = $("manga-app");
  if (!app) return;
  modele = m;
  if (m.etat !== vue.etat) {
    // la page change de forme : on repart de zéro
    vue.etat = m.etat;
    signatures.clear();
    lecteurOuvert = null;
    const essai = ESSAI ? el("p", { class: "manga-essai", text: "Essai : une semaine d'exemple, pour voir la page. Le vrai contenu viendra du bot." }) : null;
    if (m.etat === "hors-ligne") return void vider(app, essai, vide("Le bot fait une pause.", "Les actus manga reviennent dès qu'il répond. Recharge la page dans une minute."));
    if (m.etat === "absent") return void vider(app, essai, vide("Le coin manga arrive.", "Les actus du salon manga seront bientôt ici : les épisodes de la semaine, les chapitres, les trailers."));
    const zone = () => el("div", { class: "manga-zone" });
    vue.boites = { cote: el("aside", { class: "manga-cote" }), grille: el("section", { class: "manga-grille", id: "grille", "aria-label": "La grille de la semaine" }), chapitres: zone(), videos: zone(), series: zone() };
    if (m.etat === "sans-actus") vider(app, essai, el("div", { class: "manga-haut mg-seul" }, vue.boites.cote), vide("Les actus arrivent.", "Le salon manga n'est pas encore réglé sur le Discord : la grille de la semaine viendra ensuite.", false));
    else vider(app, essai, el("div", { class: "manga-haut" }, vue.boites.grille, vue.boites.cote), vue.boites.chapitres, vue.boites.videos, vue.boites.series);
  }
  if (m.etat !== "pret" && m.etat !== "sans-actus") return;
  const jour = cleDuJour(Date.now()); // « il y a 5 jours » change à minuit
  // (les rendez-vous de la commu dépendent de l'heure : un épisode sorti quitte la liste, d'où l'heure dans la signature)
  const rdv = m.etat === "pret" ? m.semaine.flatMap((j) => (j.episodes || []).filter((e) => e.commu && e.t > Date.now()).map((e) => e.t)) : [];
  maj("cote", [m.duel, m.annivs, rdv], (b) => vider(b, duelEnPetit(m.duel), m.etat === "pret" ? rendezVous(m) : null, anniversaires(m.annivs)));
  if (m.etat !== "pret") return;
  maj("grille", m.semaine, (b) => grille(m, b));
  maj("chapitres", [m.chapitres, jour], (b) => vider(b, chapitres(m)));
  maj("videos", m.videos, (b) => { lecteurOuvert = null; vider(b, videos(m)); });
  maj("series", [m.series, jour], (b) => vider(b, series(m)));
}
async function charger() {
  const d = await lire();
  // le bot ne répond pas un instant : on garde ce qui est affiché plutôt que de tout effacer
  if (d?.horsLigne && modele && modele.etat !== "hors-ligne") return;
  rendre(comprendre(d));
}
charger();
// les heures (sorti, prochain, le temps du duel) : remises à jour chaque demi-minute, sans rien redemander
setInterval(() => { if (!document.hidden) { marquerLesHeures(); if (modele) rendre(modele); } }, 30_000);
// les données changent peu (le bot relit AniList toutes les heures) : la page les redemande toutes les 5 minutes
setInterval(() => { if (!document.hidden) charger(); }, 5 * 60_000);
document.addEventListener("visibilitychange", () => { if (!document.hidden) { marquerLesHeures(); charger(); } });

// Nala et Simba, dans le coin de l'écran (une petite croix les cache)
if (!navigator.connection?.saveData) setTimeout(() => import("/js/arbre-chats.js").then((m) => m.demarrerArbreChats()).catch(() => {}), 1800);
