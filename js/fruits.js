// LES FRUITS DU DÉMON DE GRAND LINE (VF 1.0) : la partie « Les Fruits du démon » du site (chargée à son approche).
// Un seul exemplaire de chaque fruit sur toute la mer : ce que tout le monde voit vient de donnees.fruits (le bot :
// lib/fruits.js), ce qui est au membre vient de l'action « fruits ». Ici, seulement l'affichage :
//   • l'alerte quand un fruit dérive (sa silhouette, la couleur de son aura, le compte à rebours, « Tendre la main ») ;
//   • la scène : la SALLE DES FRUITS (une pierre gravée d'une écriture ancienne, un piédestal) où le fruit choisi flotte
//     et tourne : une vidéo en boucle de 8 s à 24 images/s (/videos/fruits/<id>-boucle.mp4, son image fixe :
//     /img/fruits/<id>-scene.jpg), qu'on fait tourner au doigt ou à la souris (on se déplace dans la vidéo) ;
//     et sa révélation en vidéo (/videos/fruits/<id>.mp4) ;
//   • le Grimoire : toutes les cases de la première vague (trouvé, à la mer, encore un mystère) ;
//   • « Ton pouvoir » : le coffre (manger, rendre), la maîtrise (s'entraîner), ce que le fruit fait sur L'Île sans retour (le jeu live) ;
//   • ce qui se passe sur la mer, et le Livre des arcs (à chaque fin d'arc, tout retourne à la mer).
// Les dessins des fruits sont inventés (leurs noms sont ceux du manga).
// Actions du bot : « fruits », « fruit-main » { apparition }, « fruit-manger », « fruit-entrainer », « fruit-rendre ».
//
// LES TECHNIQUES (le bot : lib/techniques.js ; donnees.techniques pour tout le monde, l'action « techniques » pour le membre) :
// avant le fruit, chaque pirate reçoit UNE technique, au hasard parmi douze (les sabres, la jambe noire, le Clima-Tact…).
//   • la roulette : tant qu'il n'a pas vu la sienne, une roue l'attend en haut de la page ; un clic, et elle passe en
//     plein écran (js/roulette.js, chargé à ce moment-là). Avant la VF 1.0, c'est un essai : rien n'est gardé ;
//   • « Ta technique » : sa relique, sa maîtrise (s'entraîner), ses trois attaques ; le Haki des rois s'il l'a (un seul
//     pirate par arc, tiré au sort : la couronne se révèle à sa prochaine visite) ;
//   • les treize reliques, sous le Grimoire : on les regarde dans la salle comme les fruits (/videos/techniques/…).
// Les reliques sont des objets inventés (les noms des techniques sont ceux du manga).
// Actions du bot : « techniques », « technique-piocher », « technique-vue », « technique-entrainer ».

export const RARETES = {
  commun: { rang: 1, nom: "Commun", couleur: "#7f9bb3" },
  rare: { rang: 2, nom: "Rare", couleur: "#3d9bff" },
  epique: { rang: 3, nom: "Épique", couleur: "#b06bff" },
  legendaire: { rang: 4, nom: "Légendaire", couleur: "#ff8a2a" },
  mythique: { rang: 5, nom: "Mythique", couleur: "#ffc93a" },
};
// la couleur de chaque technique (son quartier de la roue, sa case, sa fiche) ; le jade : la couleur des techniques
export const TEINTES_TECH = {
  observation: "#bfe4ff", armement: "#ff4638", rokushiki: "#9aa8ff", sabres: "#dfe9f5", jambe: "#ff7a24", karate: "#3fd0ff",
  cyborg: "#ffa257", rumble: "#ffc94a", electro: "#5aa0ff", tir: "#8dff7a", clima: "#7fe9d0", okama: "#ff8fc6", rois: "#ff3d55",
};
const JADE = "#2fd39a";
// la couleur d'une rareté, pour le style : --c (la couleur) et --cr (ses trois nombres, pour les transparences)
const rvb = (hex) => { const n = Number.parseInt(hex.slice(1), 16); return `${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}`; };
const teinte = (Q) => `--c:${Q.couleur};--cr:${rvb(Q.couleur)}`;
const teindre = (e, Q) => { e.style.setProperty("--c", Q.couleur); e.style.setProperty("--cr", rvb(Q.couleur)); };
// la boucle de la salle : 24 images/s, un tour du fruit en 4 s (96 vues) ; sous le doigt, la surface du fruit
// avance d'environ 11 pixels (d'une image de 1080) par vue : c'est ce qui la fait suivre le doigt
const BOUCLE_IPS = 24, PX_PAR_VUE = 11;
const num = (n) => `N° ${String(n).padStart(3, "0")}`;
const ms = (x) => (typeof x === "number" ? x : Date.parse(x));
const pluriel = (n, mot) => `${n} ${mot}${n > 1 ? "s" : ""}`;

function ilYA(t) {
  const s = Math.max(0, Math.round((Date.now() - ms(t)) / 1000));
  if (s < 90) return "à l'instant";
  if (s < 3600) return `il y a ${Math.round(s / 60)} min`;
  if (s < 86400 * 2) return `il y a ${Math.round(s / 3600)} h`;
  return `il y a ${Math.round(s / 86400)} j`;
}
function dans(t) {
  const s = Math.max(0, Math.round((ms(t) - Date.now()) / 1000));
  if (s < 3600) return `${Math.floor(s / 60)} min`;
  if (s < 86400 * 2) return `${Math.round(s / 3600)} h`;
  return `${Math.round(s / 86400)} jours`;
}
const chrono = (t) => { const s = Math.max(0, Math.ceil((ms(t) - Date.now()) / 1000)); return `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`; };

export function creerFruits(zone, api) {
  const { el } = api;
  const etat = { infos: null, moi: null, connecte: false, choix: "", occupe: "", message: null, sur: false, sig: "", vuDernier: Date.now(), tendu: "", revelees: new Set(), tech: null, maTech: null, roulette: false };
  const R = (id) => RARETES[id] || RARETES.commun;
  const fruit = (id) => etat.infos?.catalogue?.find((f) => f.id === id) || null;
  // les techniques : ce qu'on choisit dans la scène est un fruit (« feu »), un mystère (« ?12 ») ou une relique (« t:sabres »)
  const tech = (id) => etat.tech?.catalogue?.find((t) => t.id === id) || null;
  const QT = (id) => ({ couleur: TEINTES_TECH[id] || JADE });
  const estTech = (cle) => String(cle).startsWith("t:");
  const borne = (x) => Math.max(0, Math.min(1, x));
  const etoiles = (n) => "★".repeat(n) + "☆".repeat(5 - n);
  const vider = (e, ...enfants) => { e.replaceChildren(...enfants.flat().filter((x) => x !== null && x !== undefined && x !== false)); return e; };

  // ---------- la structure (faite une fois) ----------
  const ui = {};
  ui.alerte = el("div", { class: "frt-alerte", hidden: true },
    el("div", { class: "frt-alerte-fruit", "aria-hidden": "true" }, el("span", { class: "frt-alerte-halo" }), el("img", { src: "/img/fruits/mystere.webp", alt: "", width: 400, height: 400 }), el("span", { class: "frt-alerte-point", text: "?" })),
    el("div", { class: "frt-alerte-texte" },
      el("p", { class: "frt-alerte-sur", text: "En ce moment" }),
      (ui.alerteTitre = el("p", { class: "frt-alerte-titre", text: "Un fruit du démon dérive !" })),
      (ui.alerteAura = el("p", { class: "frt-alerte-aura" })),
      el("div", { class: "frt-alerte-compte" }, (ui.alerteChrono = el("span", { class: "frt-chrono", role: "timer" })), (ui.alerteMains = el("span", { class: "frt-mains" }))),
    ),
    (ui.alerteAction = el("div", { class: "frt-alerte-action" })),
  );
  ui.salle = el("img", { class: "frt-salle", alt: "", width: 720, height: 720, decoding: "async", "aria-hidden": "true" });
  ui.salle.addEventListener("load", () => ui.scene.classList.add("salle-prete"));
  ui.boucle = el("video", { class: "frt-boucle", muted: true, loop: true, playsinline: true, "webkit-playsinline": true, preload: "auto", disablepictureinpicture: true, hidden: true, "aria-label": "Le fruit, qui tourne : fais-le tourner au doigt ou à la souris" });
  ui.boucle.muted = true;
  ui.boucle.defaultMuted = true;
  ui.boucle.addEventListener("loadeddata", () => ui.scene.classList.add("boucle-prete"));
  ui.mystere = el("img", { class: "frt-mystere", src: "/img/fruits/mystere.webp", alt: "Un fruit que personne n'a encore trouvé", width: 400, height: 400, hidden: true });
  ui.film = el("video", { class: "frt-film", playsinline: true, preload: "none", hidden: true });
  ui.indice = el("span", { class: "frt-indice", "aria-hidden": "true", text: "↔ fais-le tourner" });
  ui.scene = el("div", { class: "frt-scene" }, ui.salle, ui.boucle, ui.mystere, ui.indice, ui.film);
  ui.fiche = el("div", { class: "frt-fiche" });
  ui.moi = el("div", { class: "frt-moi" });
  ui.grilleTitre = el("p", { class: "sous-titre frt-sous" });
  ui.grille = el("div", { class: "frt-grille" });
  ui.journal = el("div", { class: "frt-journal" });
  ui.livre = el("div", { class: "frt-livre" });
  // les techniques : la roulette (en haut, tant qu'il n'a pas vu la sienne), « Ta technique », les treize reliques
  ui.roue = el("canvas", { class: "frt-roulette-roue", width: 2, height: 2, "aria-hidden": "true" });
  ui.rouletteTexte = el("div", { class: "frt-roulette-texte" });
  ui.roulette = el("div", { class: "frt-roulette", hidden: true }, el("div", { class: "frt-roulette-vue" }, ui.roue), ui.rouletteTexte);
  ui.maTech = el("div", { class: "frt-moi frt-tech", hidden: true });
  ui.techTitre = el("p", { class: "sous-titre frt-sous", hidden: true });
  ui.techGrille = el("div", { class: "frt-grille frt-grille-tech", hidden: true });
  ui.regleTech = el("div", { class: "frt-regle", hidden: true }, el("span", { class: "frt-regle-picto", "aria-hidden": "true", text: "🎰" }), el("div", {}, el("strong", { text: "Une technique chacun" }), el("span", { text: "La roulette te donne la tienne. Le fruit, c'est en plus." })));
  zone.replaceChildren(
    ui.alerte,
    ui.roulette,
    el("div", { class: "frt-haut" }, ui.scene, el("div", { class: "frt-cote" }, ui.fiche, ui.maTech, ui.moi)),
    ui.grilleTitre, ui.grille,
    ui.techTitre, ui.techGrille,
    el("div", { class: "frt-bas" }, ui.journal, ui.livre),
    el("div", { class: "frt-regles" },
      ui.regleTech,
      ...[["1", "Un seul exemplaire", "Chaque fruit n'existe qu'une fois sur toute la mer."], ["🤚", "Tends la main", "Quand un fruit dérive, la mer en choisit un seul parmi vous."], ["48 h", "Mange-le ou donne-le", "Sinon il repart tout seul à la mer."], ["🌊", "Fin de l'arc", "Le trésor trouvé, tous les fruits retournent à la mer."]]
        .map(([p, t, d]) => el("div", { class: "frt-regle" }, el("span", { class: "frt-regle-picto", "aria-hidden": "true", text: p }), el("div", {}, el("strong", { text: t }), el("span", { text: d })))),
    ),
  );

  // ---------- la scène : la salle des fruits, où le fruit flotte et tourne au-dessus du piédestal ----------
  // (une vidéo en boucle ; au doigt, on se déplace dedans : la surface du fruit suit le doigt, puis il repart tout seul)
  const calme = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  const vue = { id: "", visible: false, tire: false, bouge: false, x0: 0, t0: 0, xd: 0, td: 0, vitesse: 1, cible: null, anim: 0, dernier: 0 };
  const duree = () => (Number.isFinite(ui.boucle.duration) && ui.boucle.duration > 0 ? ui.boucle.duration : 8);
  // les secondes de boucle pour un pixel glissé (selon la taille de la scène à l'écran)
  const parPixel = () => 1 / BOUCLE_IPS / Math.max(1, (PX_PAR_VUE * (ui.scene.clientWidth || 540)) / 1080);
  function aller(t) {
    // (on ne fait jamais la queue : si la vidéo cherche encore, seule la dernière place demandée compte)
    const d = duree();
    const c = ((t % d) + d) % d;
    if (ui.boucle.seeking) { vue.cible = c; return; }
    vue.cible = null;
    try { ui.boucle.currentTime = c; } catch {}
  }
  ui.boucle.addEventListener("seeked", () => { if (vue.cible !== null) { const c = vue.cible; vue.cible = null; try { ui.boucle.currentTime = c; } catch {} } });
  function jouer() {
    if (!vue.id || calme || !vue.visible || document.hidden || vue.tire || vue.anim || !ui.film.hidden) return;
    const p = ui.boucle.play();
    if (p?.catch) p.catch(() => {});
  }
  function pause() { try { ui.boucle.pause(); } catch {} }
  // (les images et les vidéos d'un fruit sont dans …/fruits/, celles d'une relique dans …/techniques/)
  const fichiers = (cle) => (estTech(cle) ? { dossier: "techniques", id: String(cle).slice(2) } : { dossier: "fruits", id: cle });
  function montrer(cle) {
    if (vue.id === cle && ui.salle.getAttribute("src")) return;
    vue.id = cle;
    const { dossier, id } = fichiers(cle);
    fermerFilm();
    cancelAnimationFrame(vue.anim); vue.anim = 0;
    ui.mystere.hidden = Boolean(cle);
    ui.indice.hidden = !cle;
    ui.indice.textContent = estTech(cle) ? "↔ fais-la tourner" : "↔ fais-le tourner";
    ui.boucle.setAttribute("aria-label", estTech(cle) ? "La relique, qui tourne : fais-la tourner au doigt ou à la souris" : "Le fruit, qui tourne : fais-le tourner au doigt ou à la souris");
    ui.scene.classList.remove("salle-prete", "boucle-prete");
    ui.salle.src = cle ? `/img/${dossier}/${id}-scene.jpg` : "/img/fruits/mystere-salle.webp";
    pause();
    ui.boucle.hidden = !cle;
    if (cle) { ui.boucle.src = `/videos/${dossier}/${id}-boucle.mp4`; ui.boucle.poster = `/img/${dossier}/${id}-scene.jpg`; jouer(); }
    else { ui.boucle.removeAttribute("src"); ui.boucle.removeAttribute("poster"); try { ui.boucle.load(); } catch {} }
  }
  ui.boucle.addEventListener("pointerdown", (e) => {
    if (!vue.id) return;
    cancelAnimationFrame(vue.anim); vue.anim = 0;
    vue.tire = true; vue.bouge = false; vue.x0 = e.clientX; vue.t0 = ui.boucle.currentTime; vue.xd = e.clientX; vue.td = performance.now(); vue.vitesse = 0;
    pause();
    ui.boucle.setPointerCapture?.(e.pointerId);
    ui.scene.classList.add("tire");
  });
  ui.boucle.addEventListener("pointermove", (e) => {
    if (!vue.tire) return;
    const dx = e.clientX - vue.x0;
    if (Math.abs(dx) > 4) { vue.bouge = true; ui.indice.classList.add("vu"); }
    aller(vue.t0 + dx * parPixel());
    const t = performance.now();
    if (t - vue.td > 30) { vue.vitesse = ((e.clientX - vue.xd) * parPixel()) / ((t - vue.td) / 1000); vue.xd = e.clientX; vue.td = t; }
  });
  // lâché : l'élan (dans un sens ou dans l'autre) retombe doucement vers l'allure normale, puis la vidéo repart
  function elan(t) {
    const dt = Math.min(0.1, (t - (vue.dernier || t)) / 1000);
    vue.dernier = t;
    vue.vitesse += (1 - vue.vitesse) * Math.min(1, dt * 2.4);
    if (Math.abs(vue.vitesse - 1) < 0.06 || !vue.visible || document.hidden) { vue.anim = 0; jouer(); return; }
    aller((vue.cible ?? ui.boucle.currentTime) + vue.vitesse * dt);
    vue.anim = requestAnimationFrame(elan);
  }
  const lacher = () => {
    if (!vue.tire) return;
    vue.tire = false;
    ui.scene.classList.remove("tire");
    vue.vitesse = Math.max(-6, Math.min(6, vue.vitesse));
    if (!vue.bouge || calme || Math.abs(vue.vitesse - 1) < 0.06) { jouer(); return; }
    vue.dernier = 0;
    vue.anim = requestAnimationFrame(elan);
  };
  ui.boucle.addEventListener("pointerup", lacher);
  ui.boucle.addEventListener("pointercancel", lacher);
  const veille = "IntersectionObserver" in window ? new IntersectionObserver((e) => { vue.visible = e.some((x) => x.isIntersecting); if (vue.visible) jouer(); else pause(); }, { rootMargin: "120px 0px" }) : null;
  if (veille) veille.observe(ui.scene); else vue.visible = true;
  const surVisible = () => { if (document.hidden) pause(); else jouer(); animerRoue(); };
  document.addEventListener("visibilitychange", surVisible);

  // ---------- la révélation (la vidéo du fruit, avec son bruitage si le son du site est allumé) ----------
  function fermerFilm() {
    if (ui.film.hidden) return;
    try { ui.film.pause(); } catch {}
    ui.film.hidden = true;
    ui.film.classList.remove("fin");
    ui.scene.classList.remove("film");
    jouer();
    ui.film.removeAttribute("src");
    try { ui.film.load(); } catch {}
  }
  function reveler(cle, { geste = false, unefois = false } = {}) {
    if (!cle || (unefois && etat.revelees.has(cle))) return;
    etat.revelees.add(cle);
    const { dossier, id } = fichiers(cle);
    ui.film.src = `/videos/${dossier}/${id}.mp4`;
    // (sans geste, le navigateur peut refuser le son : la vidéo repart alors sans lui, juste en dessous)
    ui.film.muted = !api.sonActif?.();
    ui.film.hidden = false;
    ui.scene.classList.add("film");
    pause();
    if (geste) { const b = ui.scene.getBoundingClientRect(); if (b.top < 60 || b.bottom > window.innerHeight - 40) ui.scene.scrollIntoView({ block: "center", behavior: "smooth" }); }
    const p = ui.film.play();
    if (p?.catch) p.catch(() => { ui.film.muted = true; ui.film.play().catch(fermerFilm); });
  }
  ui.film.addEventListener("timeupdate", () => {
    // (la vidéo finit dans le noir : on la fond un peu avant, et la salle, où le fruit tourne déjà, apparaît dessous)
    if (!ui.film.hidden && ui.film.duration && ui.film.currentTime > ui.film.duration - 0.95 && !ui.film.classList.contains("fin")) {
      ui.film.classList.add("fin");
      setTimeout(fermerFilm, 650);
    }
  });
  ui.film.addEventListener("ended", fermerFilm);
  ui.film.addEventListener("error", fermerFilm);
  ui.film.addEventListener("click", fermerFilm);

  // ---------- les actions ----------
  async function agir(action, extra = {}) {
    if (etat.occupe) return null;
    etat.occupe = action;
    etat.message = null;
    etat.sig = "";
    rendu();
    const d = await api.agir(action, extra);
    etat.occupe = "";
    if (d?.texte) etat.message = { texte: d.texte, erreur: Boolean(d.erreur), pour: action };
    etat.sur = false;
    etat.sig = "";
    if (d?.ok && action === "fruit-manger") { api.son?.("victoire", { volume: 0.8 }); if (d.fruit) { choisir(d.fruit); reveler(d.fruit, { geste: true, unefois: true }); } }
    else if (d?.ok && action === "fruit-entrainer") api.son?.(d.monte ? "victoire" : "clic", { volume: 0.7 });
    else if (d?.ok && action === "fruit-main") { etat.tendu = extra.apparition || ""; api.son?.("clic", { volume: 0.8 }); }
    else if (d?.ok && action === "technique-entrainer") api.son?.(d.monte || d.rois?.monte ? "victoire" : "clic", { volume: 0.7 });
    return d;
  }
  function choisir(id) {
    etat.main = true; // (il a choisi lui-même : on ne change plus à sa place)
    etat.choix = id;
    etat.sig = "";
    rendu();
  }

  // ---------- les techniques : la roue de la page, et la roulette en plein écran ----------
  // (js/roulette.js n'est chargé que si on en a besoin : une roue à montrer, une roulette à tourner ou à revoir)
  const P = { charge: null, module: null, roue: null, raf: 0, visible: false, dernier: 0, entree: -1, vue: false, sons: false };
  const chargerRoulette = () => (P.charge ||= import("/js/roulette.js").then((m) => (P.module = m)).catch(() => { P.charge = null; return null; }));
  function tournerRoue(t) {
    P.raf = requestAnimationFrame(tournerRoue);
    const dt = Math.min(0.05, Math.max(0, (t - (P.dernier || t)) / 1000));
    P.dernier = t;
    const r = P.roue.r, n = P.roue.n;
    if (P.entree >= 0) {
      // (la première fois qu'on la voit : ses reliques s'allument une à une)
      P.entree += dt;
      for (let i = 0; i < n; i++) r.allume[i] = borne((P.entree - 0.25 - i * 0.07) / 0.22);
      if (P.entree > 0.25 + n * 0.07 + 0.3) { P.entree = -1; r.allume.fill(1); }
    }
    r.angle += 0.14 * dt;
    P.roue.avancer(dt);
    P.roue.dessiner();
  }
  // la roue de la page ne tourne que si on la voit (et pas pendant le plein écran)
  function animerRoue() {
    const doit = Boolean(P.roue) && P.visible && !document.hidden && !etat.roulette && !ui.roulette.hidden && !ui.roue.hidden;
    if (doit && !P.raf) {
      P.roue.taille();
      if (calme) { P.roue.r.flou = false; P.roue.dessiner(); setTimeout(() => P.roue?.dessiner(), 900); setTimeout(() => P.roue?.dessiner(), 2600); return; }
      if (!P.vue) { P.vue = true; P.entree = 0; P.roue.r.allume.fill(0); }
      P.dernier = 0;
      P.raf = requestAnimationFrame(tournerRoue);
    } else if (!doit && P.raf) { cancelAnimationFrame(P.raf); P.raf = 0; }
  }
  const veilleRoue = "IntersectionObserver" in window ? new IntersectionObserver((e) => { P.visible = e.some((x) => x.isIntersecting); animerRoue(); }, { threshold: 0.12 }) : null;
  if (veilleRoue) veilleRoue.observe(ui.roulette); else P.visible = true;
  const surTaille = () => { if (P.roue && !ui.roulette.hidden && !ui.roue.hidden) { P.roue.taille(); if (!P.raf) P.roue.dessiner(); } };
  window.addEventListener("resize", surTaille);
  const pourRoulette = () => ({
    catalogue: etat.tech.catalogue, ids: etat.tech.roulette, teintes: TEINTES_TECH, arc: etat.tech.arc,
    son: (...a) => api.son?.(...a), sonActif: () => Boolean(api.sonActif?.()), allumerSon: api.allumerSon || null, precharger: api.precharger || null,
  });
  const montrerRelique = (id) => { etat.main = true; etat.choix = `t:${id}`; ui.scene.scrollIntoView({ block: "center", behavior: calme ? "auto" : "smooth" }); };
  // la roulette : le bot tire pendant que la roue tourne ; quand il l'a vue s'arrêter, on le dit au bot (« technique-vue »)
  async function lancerRoulette({ revoir = false } = {}) {
    const s = etat.tech;
    if (!s || etat.roulette) return;
    const essai = !s.ouvert;
    if (!essai && !etat.connecte) return;
    etat.roulette = true;
    animerRoue();
    const mod = P.module || await chargerRoulette(); // (déjà chargé : on reste dans le clic, pour que la vidéo puisse jouer avec le son)
    if (!mod) { etat.roulette = false; etat.message = { texte: "La roulette n'a pas pu se charger. Recharge la page.", erreur: true, pour: "technique-piocher" }; etat.sig = ""; rendu(); return; }
    const connu = !essai && etat.maTech?.technique ? etat.maTech.technique : "";
    const res = await mod.ouvrirRoulette({ ...pourRoulette(), connu, essai, revoir: revoir && !essai, angle: P.roue?.r.angle || 0, piocher: essai || connu ? null : () => api.agir("technique-piocher") });
    const vu = Boolean(res?.montre && res.technique) && !essai && !revoir;
    // (le sort l'avait aussi désigné pour le Haki des rois : la couronne, dans la foulée)
    if (vu && etat.maTech?.aVoirRois && etat.tech) await mod.ouvrirRoulette({ ...pourRoulette(), couronne: { candidats: etat.tech.pirates || 0, niveau: etat.maTech.niveauRois || 1 } });
    etat.roulette = false;
    if (vu) { await api.agir("technique-vue"); montrerRelique(res.technique); }
    etat.sig = "";
    ui.roulette.dataset.sig = "";
    rendu();
  }
  // le Haki des rois : le sort l'a désigné depuis sa dernière visite, la couronne se révèle
  async function lancerCouronne() {
    if (!etat.tech || etat.roulette || !etat.maTech?.rois) return;
    etat.roulette = true;
    const mod = P.module || await chargerRoulette();
    const res = mod ? await mod.ouvrirRoulette({ ...pourRoulette(), couronne: { candidats: etat.tech.pirates || 0, niveau: etat.maTech.niveauRois || 1 } }) : null;
    etat.roulette = false;
    if (res?.montre) { await api.agir("technique-vue"); montrerRelique("rois"); }
    etat.sig = "";
    ui.roulette.dataset.sig = "";
    rendu();
  }
  // le bloc du haut : la roue qui attend (ou la couronne), et son bouton
  function majRoulette() {
    const s = etat.tech, m = etat.maTech;
    const essai = Boolean(s && !s.ouvert);
    const couronne = Boolean(s?.ouvert && etat.connecte && m?.technique && !m.aVoir && m.aVoirRois);
    const aTourner = Boolean(s && (essai || !etat.connecte || (m && (!m.technique || m.aVoir))));
    ui.regleTech.hidden = !s;
    ui.roulette.hidden = !(aTourner || couronne);
    if (ui.roulette.hidden) { animerRoue(); return; }
    ui.roulette.classList.toggle("rois", couronne);
    ui.roue.hidden = couronne;
    // (ses bruitages se chargent d'avance, si les sons du site sont allumés : le premier coup de la roue ne doit pas attendre)
    if (api.sonActif?.() && !P.sons) { P.sons = true; api.precharger?.(["taiko", "rt-cliquet", "br-tic", "br-charge", "souffle", "rt-grince", "br-roulement", "br-boum", "br-cymbale", "br-onde", "rt-ouvert", "br-paillettes", "br-fanfare"]); }
    if (!couronne && !P.roue) chargerRoulette().then((mod) => { if (!mod || P.roue || !etat.tech) return; P.roue = mod.creerRoue(ui.roue, { ids: etat.tech.roulette, teintes: TEINTES_TECH }); animerRoue(); });
    const sig = JSON.stringify([essai, couronne, etat.connecte, Boolean(m?.technique), etat.roulette, Boolean(api.sonActif?.()), etat.message?.pour === "technique-piocher" ? etat.message.texte : ""]);
    if (sig !== ui.roulette.dataset.sig) {
      ui.roulette.dataset.sig = sig;
      ui.roulette.querySelector(".frt-roulette-couronne")?.remove();
      if (couronne) ui.roue.after(el("img", { class: "frt-roulette-couronne", src: "/img/techniques/rois.webp", alt: "", width: 400, height: 400 }));
      teindre(ui.roulette, couronne ? QT("rois") : { couleur: JADE });
      const sons = api.allumerSon && !api.sonActif?.() ? el("button", { class: "frt-lien", type: "button", onclick: () => { api.allumerSon(); ui.roulette.dataset.sig = ""; majRoulette(); } }, "🔇 Allumer les sons du site (c'est mieux avec)") : null;
      const erreur = etat.message?.pour === "technique-piocher" && etat.message.erreur ? el("p", { class: "frt-roulette-note erreur", text: etat.message.texte }) : null;
      if (couronne) vider(ui.rouletteTexte,
        el("p", { class: "frt-roulette-sur", text: "Un seul pirate par arc" }),
        el("h3", { class: "frt-roulette-titre", text: "Le Haki des rois t'a choisi" }),
        el("p", { class: "frt-roulette-dit", text: "Parmi tous les pirates qui ont tourné la roulette, le sort t'a désigné. La couronne brisée s'ajoute à ta technique jusqu'à la fin de l'arc." }),
        el("div", { class: "frt-roulette-boutons" }, el("button", { class: "btn btn-plein frt-roulette-bouton", type: "button", disabled: etat.roulette, onclick: () => lancerCouronne() }, "👑 Voir la couronne")),
        sons);
      else vider(ui.rouletteTexte,
        el("p", { class: "frt-roulette-sur", text: "Avant le fruit : ta technique" }),
        el("h3", { class: "frt-roulette-titre", text: "La roulette des techniques" }),
        el("p", { class: "frt-roulette-dit", text: "Chaque pirate reçoit une technique de combat, au hasard parmi douze : les sabres, la jambe noire, le Clima-Tact, le tir d'élite… Elle te suit sur L'Île sans retour jusqu'à la fin de l'arc. Le fruit du démon, c'est en plus." }),
        el("div", { class: "frt-roulette-boutons" },
          essai ? el("button", { class: "btn btn-plein frt-roulette-bouton", type: "button", disabled: etat.roulette, onclick: () => lancerRoulette() }, "🎰 Essayer la roulette")
            : !etat.connecte ? el("a", { class: "btn btn-plein frt-roulette-bouton", href: api.connexion || "/api/auth/login", text: "Se connecter pour tourner la roulette" })
              : el("button", { class: "btn btn-plein frt-roulette-bouton", type: "button", disabled: etat.roulette, onclick: () => lancerRoulette() }, "🎰 Tourner la roulette")),
        el("p", { class: "frt-roulette-note", text: essai ? "La VF 1.0 n'est pas encore ouverte : c'est un essai, rien n'est gardé. Ta vraie technique sera tirée à l'ouverture." : "Un seul tirage par arc : ta technique te suit jusqu'à la fin de l'arc." }),
        erreur, sons);
    }
    animerRoue();
  }

  // ---------- l'alerte : un fruit dérive ----------
  function majAlerte() {
    const s = etat.infos?.enVue || null;
    ui.alerte.hidden = !s;
    if (!s) return;
    const Q = R(s.rarete);
    teindre(ui.alerte, Q);
    // le compte à rebours est fini : la mer choisit (le bandeau reste jusqu'à ce qu'on sache qui l'a eu)
    const choisit = ms(s.fin) <= Date.now();
    ui.alerte.classList.toggle("choisit", choisit);
    ui.alerteTitre.textContent = choisit ? "La mer choisit…" : "Un fruit du démon dérive !";
    vider(ui.alerteAura, choisit ? "Un seul pirate va l'avoir. Qui ?" : ["Personne ne sait lequel… mais son aura est ", el("strong", { text: Q.nom.toUpperCase() }), "."]);
    ui.alerteChrono.textContent = chrono(s.fin);
    ui.alerteMains.textContent = s.mains ? `🤚 ${pluriel(s.mains, "main")} tendue${s.mains > 1 ? "s" : ""}` : "🤚 personne n'a encore tendu la main";
    const m = etat.moi;
    const tendue = (m?.main && m.main === s.id) || etat.tendu === s.id;
    let action;
    if (choisit) action = tendue ? [el("p", { class: "frt-alerte-ok", text: "🤚 Ta main est tendue" })] : [];
    else if (!etat.connecte) action = [el("a", { class: "btn btn-plein", href: api.connexion || "/api/auth/login", text: "Se connecter pour tendre la main" })];
    else if (tendue) action = [el("p", { class: "frt-alerte-ok", text: "🤚 Ta main est tendue" }), el("p", { class: "frt-alerte-note", text: "La mer choisit à la fin du compte à rebours : un seul l'aura." })];
    else if (m?.fruit) action = [el("p", { class: "frt-alerte-note", text: "Tu as déjà un fruit : un seul par pirate. Celui-ci est pour un autre." })];
    else action = [el("button", { class: "btn btn-plein frt-main", type: "button", disabled: etat.occupe === "fruit-main", onclick: () => agir("fruit-main", { apparition: s.id }) }, "🤚 Tendre la main"), el("p", { class: "frt-alerte-note", text: "Un seul d'entre vous l'aura, tiré au sort parmi les mains tendues." })];
    if (etat.message?.pour === "fruit-main" && etat.message.erreur) action.push(el("p", { class: "frt-alerte-note erreur", text: etat.message.texte }));
    const sig = JSON.stringify([s.id, choisit, etat.connecte, tendue, Boolean(m?.fruit), etat.occupe, etat.message]);
    if (sig !== ui.alerteAction.dataset.sig) { ui.alerteAction.dataset.sig = sig; vider(ui.alerteAction, ...action); }
  }

  // ---------- la fiche d'une relique (une technique) ----------
  const PALIERS = [[1, "Niv. 1"], [3, "Niv. 3"], [5, "Éveil"]]; // ses trois attaques : la base, la spéciale, l'ultime
  const attaques = (t, niveau, montrerEtat, Q) => el("ul", { class: "frt-attaques", style: teinte(Q) }, ...PALIERS.map(([palier, quand], k) => (t.attaques?.[k]
    ? el("li", { class: niveau >= palier ? "acquis" : "" }, el("span", { class: "frt-attaque-quand", text: quand }), el("strong", { text: t.attaques[k] }), montrerEtat ? el("em", { text: niveau >= palier ? "✓" : "🔒", "aria-label": niveau >= palier ? "tu la connais" : "à débloquer" }) : null)
    : null)));
  function ficheTech(t) {
    const s = etat.tech, m = etat.maTech, Q = QT(t.id);
    const n = s.compte?.[t.id] || 0, forts = s.meilleurs?.[t.id] || [], noms = s.regles?.noms || [];
    const mienne = Boolean(m && !m.aVoir && (t.unique ? m.rois && !m.aVoirRois : m.technique === t.id));
    const niveau = mienne ? (t.unique ? m.niveauRois : m.niveau) : 0;
    teindre(ui.scene, Q);
    let porteur;
    if (t.unique) porteur = s.rois
      ? [el("span", { class: "frt-porteur-sur", text: "Le sort a choisi" }), el("strong", { text: s.rois.nom }), el("span", { class: "frt-niveau", text: `niveau ${s.rois.niveau} · ${noms[s.rois.niveau] || ""}` })]
      : [el("span", { class: "frt-porteur-sur", text: "Dans cet arc" }), el("strong", { text: "Personne encore" }), el("span", { class: "frt-niveau", text: "un seul pirate l'aura : un tirage au sort parmi ceux qui ont tourné la roulette" })];
    else porteur = n
      ? [el("span", { class: "frt-porteur-sur", text: mienne ? "C'est la tienne" : "Dans cet arc" }), el("strong", { text: pluriel(n, "pirate") }), el("span", { class: "frt-niveau", text: forts.length ? `en tête : ${forts.slice(0, 3).map((p) => `${p.nom} (niv. ${p.niveau})`).join(", ")}` : "" })]
      : [el("span", { class: "frt-porteur-sur", text: "Dans cet arc" }), el("strong", { text: "Personne encore" }), el("span", { class: "frt-niveau", text: s.ouvert ? "la roulette ne l'a encore donnée à personne" : "la roulette ouvre avec la VF 1.0" })];
    vider(ui.fiche,
      el("p", { class: "frt-num", text: t.unique ? "Relique unique" : `Relique ${String(t.n).padStart(2, "0")}` }),
      el("h3", { class: "frt-nom", text: t.nom }),
      el("div", { class: "frt-puces" }, el("span", { class: "frt-puce", text: t.famille }), el("span", { class: "frt-puce rarete", style: teinte(t.unique ? Q : { couleur: JADE }), text: t.unique ? "★ Unique" : "Technique" })),
      el("p", { class: "frt-pouvoir", text: `Sa relique : ${String(t.relique || "").toLowerCase()}.` }),
      el("div", { class: `frt-porteur${(t.unique ? s.rois : n) ? " pris" : ""}` }, ...porteur),
      mienne && !t.unique ? null : attaques(t, niveau, mienne, Q), // (la sienne : ses attaques sont juste en dessous, dans « Ta technique »)
      el("div", { class: "frt-effets" }, el("p", {}, el("span", { class: "frt-effet-picto", "aria-hidden": "true", text: "⚔️" }), el("span", {}, el("strong", { text: "Sur L'Île sans retour" }), t.battle))),
      el("button", { class: "btn btn-contour btn-petit frt-voir", type: "button", onclick: () => reveler(`t:${t.id}`, { geste: true }) }, el("span", { "aria-hidden": "true", text: "▶ " }), "Sa révélation"),
    );
  }

  // ---------- la fiche du fruit choisi ----------
  function majFiche() {
    if (estTech(etat.choix)) { const t = tech(String(etat.choix).slice(2)); if (t) { ficheTech(t); return; } }
    const f = fruit(etat.choix);
    if (!f) {
      const k = etat.infos?.mysteres?.find((x) => `?${x.n}` === etat.choix);
      const Q = R(k?.rarete);
      teindre(ui.scene, k ? Q : RARETES.epique);
      vider(ui.fiche, 
        el("p", { class: "frt-num", text: k ? num(k.n) : "Les Fruits du démon" }),
        el("h3", { class: "frt-nom", text: "? ? ?" }),
        el("div", { class: "frt-puces" }, k ? el("span", { class: "frt-puce rarete", style: teinte(Q), text: `${etoiles(Q.rang)} ${Q.nom}` }) : null),
        el("p", { class: "frt-pouvoir", text: k ? "Personne ne l'a encore trouvé. On ne connaît que la couleur de son aura." : "Aucun fruit n'a encore été trouvé dans cet arc. Le premier à dériver sera révélé ici." }),
        el("p", { class: "frt-note", text: "Il se montrera le jour où un pirate le sortira de l'eau." }),
      );
      return;
    }
    const Q = R(f.rarete);
    const p = etat.infos.porteurs?.[f.id] || null;
    teindre(ui.scene, Q);
    vider(ui.fiche, 
      el("p", { class: "frt-num", text: num(f.n) }),
      el("h3", { class: "frt-nom", text: f.nom }),
      el("div", { class: "frt-puces" }, el("span", { class: "frt-puce", text: f.type }), el("span", { class: "frt-puce rarete", style: teinte(Q), text: `${etoiles(Q.rang)} ${Q.nom}` })),
      el("p", { class: "frt-pouvoir", text: f.pouvoir }),
      el("div", { class: `frt-porteur${p ? " pris" : ""}` },
        p ? [el("span", { class: "frt-porteur-sur", text: p.etat === "mange" ? "Mangé par" : "Dans le coffre de" }), el("strong", { text: p.nom }), p.etat === "mange" ? el("span", { class: "frt-niveau", text: `niveau ${p.niveau} · ${etat.infos.regles?.noms?.[p.niveau] || ""}` }) : el("span", { class: "frt-niveau", text: "pas encore mangé" })]
          : [el("span", { class: "frt-porteur-sur", text: "En ce moment" }), el("strong", { text: "À la mer" }), el("span", { class: "frt-niveau", text: "il dérivera de nouveau : ouvre l'œil" })]),
      el("div", { class: "frt-effets" },
        el("p", {}, el("span", { class: "frt-effet-picto", "aria-hidden": "true", text: "⚔️" }), el("span", {}, el("strong", { text: `Sur L'Île sans retour · ${f.technique}` }), f.battle)),
        el("p", {}, el("span", { class: "frt-effet-picto", "aria-hidden": "true", text: "🌊" }), el("span", {}, el("strong", { text: "Sa faiblesse" }), "Qui mange un fruit ne sait plus nager : la marée l'emporte plus facilement.")),
      ),
      el("button", { class: "btn btn-contour btn-petit frt-voir", type: "button", onclick: () => reveler(f.id, { geste: true }) }, el("span", { "aria-hidden": "true", text: "▶ " }), "Sa révélation"),
    );
  }

  // ---------- « Ta technique » ----------
  function majTech() {
    const s = etat.tech, m = etat.maTech;
    const t = s?.ouvert && etat.connecte && m?.technique && !m.aVoir ? tech(m.technique) : null;
    ui.maTech.hidden = !t;
    if (!t) return;
    const Q = QT(t.id), regles = s.regles || {};
    const max = !m.suivant;
    const bas = regles.niveaux?.[m.niveau - 1] || 0;
    const part = max ? 1 : Math.max(0.03, Math.min(1, (m.xp - bas) / Math.max(1, m.suivant - bas)));
    const note = etat.message?.pour === "technique-entrainer" ? el("p", { class: `frt-moi-note${etat.message.erreur ? " erreur" : ""}`, text: etat.message.texte }) : null;
    const couronne = tech("rois");
    vider(ui.maTech,
      el("p", { class: "frt-moi-titre", text: "Ta technique" }),
      el("button", { class: "frt-moi-fruit", type: "button", style: teinte(Q), onclick: () => choisir(`t:${t.id}`), "aria-label": `Voir ${t.nom}` }, el("span", { class: "frt-case-fruit" }, el("img", { src: `/img/techniques/${t.id}.webp`, alt: "", width: 400, height: 400, loading: "lazy" })), el("span", { class: "frt-moi-nom" }, el("strong", { text: t.nom }), el("span", { text: `${t.famille} · ${String(t.relique || "").toLowerCase()}` }))),
      el("div", { class: "frt-maitrise", style: teinte(Q) },
        el("div", { class: "frt-maitrise-tete" }, el("strong", { text: `Niveau ${m.niveau} · ${regles.noms?.[m.niveau] || ""}` }), el("span", { text: max ? "au maximum : ÉVEIL" : `${m.xp} / ${m.suivant}` })),
        el("div", { class: "frt-barre", role: "progressbar", "aria-valuemin": 0, "aria-valuemax": 100, "aria-valuenow": Math.round(part * 100) }, el("span", { style: `width:${Math.round(part * 100)}%` })),
        el("div", { class: "frt-paliers", "aria-hidden": "true" }, ...[1, 2, 3, 4, 5].map((n) => el("span", { class: n <= m.niveau ? "fait" : "", text: n === 5 ? "Éveil" : String(n) }))),
      ),
      attaques(t, m.niveau, true, Q),
      m.rois && !m.aVoirRois && couronne ? el("button", { class: "frt-moi-fruit frt-rois", type: "button", style: teinte(QT("rois")), onclick: () => choisir("t:rois"), "aria-label": "Voir le Haki des rois" },
        el("span", { class: "frt-case-fruit" }, el("img", { src: "/img/techniques/rois.webp", alt: "", width: 400, height: 400, loading: "lazy" })),
        el("span", { class: "frt-moi-nom" }, el("strong", { text: "Tu as aussi le Haki des rois" }), el("span", { text: `niveau ${m.niveauRois} · ${regles.noms?.[m.niveauRois] || ""}${m.suivantRois ? ` (${m.xpRois} / ${m.suivantRois})` : ""} : il monte avec ta technique` }))) : null,
      el("div", { class: "frt-moi-boutons" }, el("button", { class: "btn btn-plein btn-petit", type: "button", disabled: m.entraine || Boolean(etat.occupe), onclick: () => agir("technique-entrainer") }, m.entraine ? "✅ Entraînement du jour fait" : "💪 Entraîner ma technique")),
      el("p", { class: "frt-moi-texte petit", text: `Un entraînement par jour, et chaque bataille officielle de L'Île sans retour la fait monter.${m.double ? " Avec le fruit de l'Humain, ton entraînement compte double." : ""} À la fin de l'arc, tout le monde retourne à la roulette.` }),
      note,
      el("button", { class: "frt-lien", type: "button", disabled: etat.roulette, onclick: () => lancerRoulette({ revoir: true }) }, "🎰 Revoir ma roulette"),
    );
  }

  // ---------- les treize reliques (sous le Grimoire) ----------
  function majGrilleTech() {
    const s = etat.tech, m = etat.maTech;
    ui.techTitre.hidden = ui.techGrille.hidden = !s;
    if (!s) return;
    ui.techTitre.textContent = s.ouvert ? `Les techniques · arc ${s.arc} · ${pluriel(s.pirates || 0, "pirate")} ${s.pirates > 1 ? "ont" : "a"} tourné la roulette` : "Les techniques · la roulette ouvre avec la VF 1.0";
    vider(ui.techGrille, ...(s.catalogue || []).map((t) => {
      const cle = `t:${t.id}`, n = s.compte?.[t.id] || 0;
      const mienne = Boolean(m && !m.aVoir && (t.unique ? m.rois && !m.aVoirRois : m.technique === t.id));
      const dit = t.unique ? (s.rois ? `${s.rois.nom} · niv. ${s.rois.niveau}` : "le sort n'a pas encore choisi") : mienne ? `la tienne${n > 1 ? ` · ${pluriel(n, "pirate")}` : ""}` : n ? pluriel(n, "pirate") : "personne encore";
      return el("button", { class: `frt-case connu tech${etat.choix === cle ? " ici" : ""}${mienne ? " mienne" : ""}${t.unique ? " unique" : ""}`, type: "button", style: teinte(QT(t.id)), onclick: () => { choisir(cle); api.son?.("clic", { volume: 0.5 }); ui.scene.scrollIntoView({ block: "nearest", behavior: "smooth" }); }, "aria-pressed": etat.choix === cle ? "true" : "false" },
        el("span", { class: "frt-case-num", text: t.unique ? "★ Unique" : `Relique ${String(t.n).padStart(2, "0")}` }),
        el("span", { class: "frt-case-fruit" }, el("img", { src: `/img/techniques/${t.id}.webp`, alt: "", width: 400, height: 400, loading: "lazy" })),
        el("strong", { text: t.nom }),
        el("span", { class: "frt-case-etat", text: dit }),
      );
    }));
  }

  // ---------- « Ton pouvoir » ----------
  function majMoi() {
    const m = etat.moi, regles = etat.infos?.regles || {};
    const titre = el("p", { class: "frt-moi-titre", text: "Ton pouvoir" });
    const note = etat.message && etat.message.pour !== "fruit-main" && !String(etat.message.pour).startsWith("technique") ? el("p", { class: `frt-moi-note${etat.message.erreur ? " erreur" : ""}`, text: etat.message.texte }) : null;
    if (!etat.connecte) {
      vider(ui.moi, titre, el("p", { class: "frt-moi-texte", text: "Connecte-toi avec Discord pour tendre la main quand un fruit dérive, et voir ton pouvoir grandir." }), el("a", { class: "btn btn-contour btn-petit", href: api.connexion || "/api/auth/login", text: "Se connecter avec Discord" }));
      return;
    }
    const f = m?.fruit ? fruit(m.fruit) : null;
    if (!m || !f) {
      vider(ui.moi, titre, el("p", { class: "frt-moi-texte" }, el("strong", { text: "Tu n'as pas encore de fruit. " }), "Quand un fruit dérive, tends la main : la mer en choisit un seul parmi vous. Un fruit par pirate, pas plus."), note);
      return;
    }
    const Q = R(f.rarete);
    const tete = el("button", { class: "frt-moi-fruit", type: "button", style: teinte(Q), onclick: () => choisir(f.id), "aria-label": `Voir le ${f.nom}` }, el("span", { class: "frt-case-fruit" }, el("img", { src: `/img/fruits/${f.id}.webp`, alt: "", width: 400, height: 400, loading: "lazy" })), el("span", { class: "frt-moi-nom" }, el("strong", { text: f.nom }), el("span", { text: f.pouvoir })));
    if (m.etat === "coffre") {
      const boutons = etat.sur
        ? [el("p", { class: "frt-moi-sur", text: "Sûr ? Son pouvoir sera à toi jusqu'à la fin de l'arc… et tu ne sauras plus nager." }), el("div", { class: "frt-moi-boutons" }, el("button", { class: "btn btn-plein btn-petit", type: "button", disabled: Boolean(etat.occupe), onclick: () => agir("fruit-manger") }, "😈 Oui, je le mange"), el("button", { class: "btn btn-contour btn-petit", type: "button", onclick: () => { etat.sur = false; etat.sig = ""; rendu(); } }, "Pas encore"))]
        : [el("div", { class: "frt-moi-boutons" }, el("button", { class: "btn btn-plein btn-petit", type: "button", disabled: Boolean(etat.occupe), onclick: () => { etat.sur = true; etat.message = null; etat.sig = ""; rendu(); } }, "😈 Le manger"), el("button", { class: "btn btn-contour btn-petit", type: "button", disabled: Boolean(etat.occupe), onclick: () => agir("fruit-rendre") }, "🌊 Le rendre à la mer"))];
      vider(ui.moi, titre, tete,
        el("p", { class: "frt-moi-texte" }, el("strong", { text: "Il est dans ton coffre. " }), `Il te reste ${dans(m.limite)} pour le manger ou le donner (sur le Discord : /fruit donner). Après, il repart à la mer.`),
        ...boutons, note);
      return;
    }
    const max = !m.suivant;
    const bas = regles.niveaux?.[m.niveau - 1] || 0;
    const part = max ? 1 : Math.max(0.03, Math.min(1, (m.xp - bas) / Math.max(1, m.suivant - bas)));
    vider(ui.moi, titre, tete,
      el("div", { class: "frt-maitrise", style: teinte(Q) },
        el("div", { class: "frt-maitrise-tete" }, el("strong", { text: `Niveau ${m.niveau} · ${regles.noms?.[m.niveau] || ""}` }), el("span", { text: max ? "au maximum : ÉVEIL" : `${m.xp} / ${m.suivant}` })),
        el("div", { class: "frt-barre", role: "progressbar", "aria-valuemin": 0, "aria-valuemax": 100, "aria-valuenow": Math.round(part * 100) }, el("span", { style: `width:${Math.round(part * 100)}%` })),
        el("div", { class: "frt-paliers", "aria-hidden": "true" }, ...[1, 2, 3, 4, 5].map((n) => el("span", { class: n <= m.niveau ? "fait" : "", text: n === 5 ? "Éveil" : String(n) }))),
      ),
      el("div", { class: "frt-moi-boutons" }, el("button", { class: "btn btn-plein btn-petit", type: "button", disabled: m.entraine || Boolean(etat.occupe), onclick: () => agir("fruit-entrainer") }, m.entraine ? "✅ Entraînement du jour fait" : "💪 M'entraîner")),
      el("p", { class: "frt-moi-texte petit", text: `Un entraînement par jour, et chaque bataille officielle de L'Île sans retour fait monter ta maîtrise. Si tu ne t'entraînes plus pendant ${Math.round((regles.inactivite || 0) / 86_400_000) || 12} jours, ton fruit retourne à la mer.` }),
      note);
  }

  // ---------- le Grimoire ----------
  function majGrille() {
    const s = etat.infos;
    const cases = [];
    for (const f of s.catalogue || []) cases.push({ n: f.n, f });
    for (const k of s.mysteres || []) cases.push({ n: k.n, k });
    cases.sort((a, b) => a.n - b.n);
    const total = Math.max(Number(s.total) || 0, cases.length);
    const pris = Object.keys(s.porteurs || {}).length;
    ui.grilleTitre.textContent = `Le Grimoire · arc ${s.arc} · ${pluriel(pris, "fruit")} trouvé${pris > 1 ? "s" : ""}, ${pluriel((s.catalogue || []).length - pris + (s.mysteres || []).length, "fruit")} à la mer`;
    const enfants = [];
    for (const c of cases) {
      if (c.f) {
        const Q = R(c.f.rarete), p = s.porteurs?.[c.f.id];
        enfants.push(el("button", { class: `frt-case connu${etat.choix === c.f.id ? " ici" : ""}${p ? " pris" : ""}`, type: "button", style: teinte(Q), onclick: () => { choisir(c.f.id); api.son?.("clic", { volume: 0.5 }); ui.scene.scrollIntoView({ block: "nearest", behavior: "smooth" }); }, "aria-pressed": etat.choix === c.f.id ? "true" : "false" },
          el("span", { class: "frt-case-num", text: num(c.f.n) }),
          el("span", { class: "frt-case-fruit" }, el("img", { src: `/img/fruits/${c.f.id}.webp`, alt: "", width: 400, height: 400, loading: "lazy" })),
          el("strong", { text: c.f.nom }),
          el("span", { class: "frt-case-etat", text: p ? (p.etat === "mange" ? `${p.nom} · niv. ${p.niveau}` : `${p.nom} · coffre`) : "à la mer" }),
        ));
      } else {
        const Q = R(c.k.rarete);
        enfants.push(el("button", { class: `frt-case mystere${etat.choix === `?${c.k.n}` ? " ici" : ""}`, type: "button", style: teinte(Q), onclick: () => choisir(`?${c.k.n}`), "aria-pressed": etat.choix === `?${c.k.n}` ? "true" : "false" },
          el("span", { class: "frt-case-num", text: num(c.k.n) }),
          el("span", { class: "frt-case-fruit" }, el("img", { src: "/img/fruits/mystere.webp", alt: "", width: 400, height: 400, loading: "lazy" })),
          el("strong", { text: "? ? ?" }),
          el("span", { class: "frt-case-etat", text: `aura ${Q.nom.toLowerCase()}` }),
        ));
      }
    }
    if (total > cases.length) enfants.push(el("div", { class: "frt-case vide" }, el("span", { class: "frt-case-num", text: `${num(cases.length + 1)} à ${String(total).padStart(3, "0")}` }), el("span", { class: "frt-case-cadenas", "aria-hidden": "true", text: "?" }), el("strong", { text: `${total - cases.length} autres fruits` }), el("span", { class: "frt-case-etat", text: "pas encore sur cette mer : ils arrivent par vagues" })));
    vider(ui.grille, ...enfants);
  }

  // ---------- ce qui se passe sur la mer, le Livre des arcs ----------
  function ligneJournal(j) {
    const f = j.fruit ? fruit(j.fruit) : null;
    const F = f ? el("strong", { text: f.nom }) : "un fruit";
    const N = el("strong", { text: j.nom || "?" });
    let p, corps;
    if (j.type === "trouve") { p = "🤚"; corps = [N, " a trouvé le ", F, j.mains > 1 ? ` (parmi ${j.mains} mains tendues)` : ""]; }
    else if (j.type === "mange") { p = "😈"; corps = [N, " a mangé le ", F]; }
    else if (j.type === "donne") { p = "🎁"; corps = [N, " a donné le ", F, " à ", el("strong", { text: j.vers || "?" })]; }
    else if (j.type === "mer") { p = j.raison === "endormi" ? "💤" : "🌊"; corps = j.raison === "rendu" ? [N, " a rendu le ", F, " à la mer"] : j.raison === "endormi" ? ["Le ", F, " s'est endormi : il est reparti à la mer"] : ["Le ", F, " est reparti à la mer (coffre oublié)"]; }
    else if (j.type === "niveau") { p = "⬆️"; corps = [N, " : ", F, ` niveau ${j.niveau}`]; }
    else if (j.type === "eveil") { p = "✨"; corps = [N, " a ÉVEILLÉ le ", F]; }
    else if (j.type === "arc") { p = "🌊"; corps = [`L'arc ${j.arc} commence : tous les fruits sont retournés à la mer`]; }
    else return null;
    return el("li", {}, el("span", { class: "frt-journal-picto", "aria-hidden": "true", text: p }), el("span", { class: "frt-journal-texte" }, ...corps), el("time", { text: ilYA(j.t) }));
  }
  // (une ligne des techniques : la roulette a donné, une technique monte, le sort a choisi pour le Haki des rois)
  function ligneTech(j) {
    const t = j.technique ? tech(j.technique) : null;
    const T = t ? el("strong", { text: t.le || t.nom }) : "une technique";
    const N = el("strong", { text: j.nom || "?" });
    let p, corps;
    if (j.type === "pioche") { p = "🎰"; corps = [N, " : la roulette lui donne ", T]; }
    else if (j.type === "niveau") { p = "🥋"; corps = [N, " : ", T, ` niveau ${j.niveau}`]; }
    else if (j.type === "eveil") { p = "✨"; corps = [N, " a ÉVEILLÉ ", T]; }
    else if (j.type === "rois") { p = "👑"; corps = ["Le sort a choisi ", N, " : il a le ", el("strong", { text: "Haki des rois" })]; }
    else if (j.type === "rois-remis") { p = "👑"; corps = ["Le Haki des rois est remis en jeu"]; }
    else return null;
    return el("li", {}, el("span", { class: "frt-journal-picto", "aria-hidden": "true", text: p }), el("span", { class: "frt-journal-texte" }, ...corps), el("time", { text: ilYA(j.t) }));
  }
  function majBas() {
    const s = etat.infos;
    // (les fruits et les techniques, mêlés par date ; les techniques bougent souvent : seulement les deux derniers tirages
    // de la roulette, et les trois dernières montées à partir du niveau 3 ; un Éveil et le Haki des rois, toujours)
    let tirages = 0, montees = 0;
    const garde = (j) => (j.type === "pioche" ? tirages++ < 2 : j.type === "niveau" ? j.niveau >= 3 && montees++ < 3 : true);
    const lignes = [
      ...(s.journal || []).map((j) => ({ t: ms(j.t), e: ligneJournal(j) })),
      ...(etat.tech?.journal || []).filter(garde).map((j) => ({ t: ms(j.t), e: ligneTech(j) })),
    ].filter((x) => x.e).sort((a, b) => b.t - a.t).slice(0, 8).map((x) => x.e);
    vider(ui.journal, el("p", { class: "frt-bloc-titre", text: "Sur la mer" }), lignes.length ? el("ul", {}, ...lignes) : el("p", { class: "frt-vide", text: "Rien pour l'instant. Le premier fruit n'a pas encore dérivé." }));
    const arcs = (s.livre || []).slice(0, 3);
    const techs = (a) => {
      const x = etat.tech?.livre?.find((l) => l.arc === a.arc);
      return x?.pirates ? el("p", { class: "frt-arc-tech" }, `🎰 ${pluriel(x.pirates, "pirate")} avai${x.pirates > 1 ? "en" : ""}t une technique`, x.meilleurs?.[0] ? [" · en tête : ", el("strong", { text: x.meilleurs[0].nom }), ` (${tech(x.meilleurs[0].technique)?.nom || "?"}, niv. ${x.meilleurs[0].niveau})`] : null, x.rois ? [" · 👑 Haki des rois : ", el("strong", { text: x.rois.nom })] : null) : null;
    };
    vider(ui.livre,
      el("p", { class: "frt-bloc-titre", text: "Le Livre des arcs" }),
      arcs.length
        ? arcs.map((a) => el("div", { class: "frt-arc" }, el("strong", { text: `Arc ${a.arc}` }),
          a.porteurs?.length ? el("ul", {}, ...a.porteurs.slice(0, 12).map((p) => el("li", {}, el("span", { text: fruit(p.fruit)?.nom || "Un fruit" }), el("strong", { text: p.nom }), el("em", { text: p.etat === "mange" ? (p.niveau >= 5 ? "Éveillé" : `niv. ${p.niveau}`) : "coffre" })))) : el("p", { class: "frt-vide", text: "Aucun fruit n'avait été trouvé." }),
          techs(a)))
        : el("p", { class: "frt-vide", text: `Arc ${s.arc} en cours. Quand le trésor sera trouvé, tous les fruits retourneront à la mer… et ce livre gardera qui avait quoi.` }),
    );
  }

  // ---------- tout remettre à jour ----------
  function rendu() {
    const s = etat.infos;
    if (!s) return;
    // ce qu'on montre : le fruit du membre, sinon la relique de sa technique, sinon le dernier fruit trouvé, sinon le
    // premier connu, sinon un mystère
    const connu = (id) => Boolean(fruit(id));
    const relique = (c) => estTech(c) && Boolean(tech(String(c).slice(2)));
    const k = etat.tech, mt = etat.maTech;
    const mienne = k?.ouvert && mt?.technique && !mt.aVoir && tech(mt.technique) ? `t:${mt.technique}` : "";
    if (!etat.main || !etat.choix || (!connu(etat.choix) && !relique(etat.choix) && !String(etat.choix).startsWith("?"))) etat.choix = (etat.moi?.fruit && connu(etat.moi.fruit) && etat.moi.fruit) || mienne || (s.dernier && connu(s.dernier.fruit) && s.dernier.fruit) || s.catalogue?.[0]?.id || (s.mysteres?.[0] ? `?${s.mysteres[0].n}` : "");
    // un fruit vient d'être trouvé pendant qu'on regarde : on le montre, avec sa révélation (sans le son : personne n'a cliqué)
    if (s.dernier && connu(s.dernier.fruit) && ms(s.dernier.quand) > etat.vuDernier) { etat.vuDernier = ms(s.dernier.quand); etat.choix = s.dernier.fruit; etat.main = true; etat.aReveler = s.dernier.fruit; }
    majAlerte();
    majRoulette();
    const sig = JSON.stringify([s.arc, s.catalogue?.length, s.mysteres?.length, s.porteurs, s.journal?.[0]?.t, s.livre?.length, etat.moi, etat.connecte, etat.choix, etat.occupe, etat.message, etat.sur,
      k ? [k.arc, k.ouvert, k.pirates, k.compte, k.rois, k.journal?.[0]?.t, k.livre?.length] : 0, mt, etat.roulette]);
    if (sig === etat.sig) return;
    etat.sig = sig;
    montrer(connu(etat.choix) || relique(etat.choix) ? etat.choix : "");
    majFiche();
    majTech();
    majMoi();
    majGrille();
    majGrilleTech();
    majBas();
    if (etat.aReveler) { const id = etat.aReveler; etat.aReveler = ""; if (vue.visible) reveler(id); }
  }
  // le compte à rebours : chaque seconde ; à zéro, on redemande où en est la mer (qui a eu le fruit ?)
  let finDemandee = "";
  const horloge = setInterval(() => {
    const s = etat.infos?.enVue;
    if (!s) return;
    if (ms(s.fin) <= Date.now()) {
      if (finDemandee !== s.id) {
        finDemandee = s.id;
        majAlerte();
        const revoir = () => { api.rafraichir?.(); if (etat.connecte) api.revoir?.(); };
        setTimeout(revoir, 2500);
        setTimeout(revoir, 9000);
      }
      return;
    }
    if (!document.hidden) ui.alerteChrono.textContent = chrono(s.fin);
  }, 1000);

  return {
    // techniques : ce que tout le monde voit (donnees.techniques) ; maTech : ce qui est au membre (l'action « techniques »)
    rendre({ infos, moi, connecte, techniques = null, maTech = null }) {
      etat.infos = infos || null;
      etat.moi = moi || null;
      etat.connecte = Boolean(connecte);
      etat.tech = techniques?.catalogue?.length && techniques.roulette?.length ? techniques : null;
      etat.maTech = etat.tech && etat.connecte ? maTech || null : null;
      rendu();
    },
    choisir,
    arreter() {
      clearInterval(horloge); veille?.disconnect(); document.removeEventListener("visibilitychange", surVisible); if (vue.anim) cancelAnimationFrame(vue.anim); fermerFilm(); pause();
      veilleRoue?.disconnect(); window.removeEventListener("resize", surTaille); if (P.raf) cancelAnimationFrame(P.raf); P.raf = 0;
    },
  };
}
