// LES FRUITS DU DÉMON DE GRAND LINE (VF 1.0) : la partie « Les Fruits du démon » du site (chargée à son approche).
// Un seul exemplaire de chaque fruit sur toute la mer : ce que tout le monde voit vient de donnees.fruits (le bot :
// lib/fruits.js), ce qui est au membre vient de l'action « fruits ». Ici, seulement l'affichage :
//   • l'alerte quand un fruit dérive (sa silhouette, la couleur de son aura, le compte à rebours, « Tendre la main ») ;
//   • la scène : la SALLE DES FRUITS (une pierre gravée d'une écriture ancienne, un piédestal : /img/fruits/<id>-salle.webp,
//     dont les signes respirent : <id>-lueur.webp) et, au-dessus du piédestal, le fruit choisi qui flotte et tourne
//     (48 vues rendues dans Blender, recadrées serré : <id>-tourne.webp ; où le poser : scene.json), qu'on fait tourner
//     au doigt ou à la souris ; et sa révélation en vidéo (/videos/fruits/<id>.mp4) ;
//   • le Grimoire : toutes les cases de la première vague (trouvé, à la mer, encore un mystère) ;
//   • « Ton pouvoir » : le coffre (manger, rendre), la maîtrise (s'entraîner), ce que le fruit fait en Battle Royale ;
//   • ce qui se passe sur la mer, et le Livre des arcs (à chaque fin d'arc, tout retourne à la mer).
// Les dessins des fruits sont inventés (leurs noms sont ceux du manga).
// Actions du bot : « fruits », « fruit-main » { apparition }, « fruit-manger », « fruit-entrainer », « fruit-rendre ».

export const RARETES = {
  commun: { rang: 1, nom: "Commun", couleur: "#7f9bb3" },
  rare: { rang: 2, nom: "Rare", couleur: "#3d9bff" },
  epique: { rang: 3, nom: "Épique", couleur: "#b06bff" },
  legendaire: { rang: 4, nom: "Légendaire", couleur: "#ff8a2a" },
  mythique: { rang: 5, nom: "Mythique", couleur: "#ffc93a" },
};
// la couleur d'une rareté, pour le style : --c (la couleur) et --cr (ses trois nombres, pour les transparences)
const rvb = (hex) => { const n = Number.parseInt(hex.slice(1), 16); return `${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}`; };
const teinte = (Q) => `--c:${Q.couleur};--cr:${rvb(Q.couleur)}`;
const teindre = (e, Q) => { e.style.setProperty("--c", Q.couleur); e.style.setProperty("--cr", rvb(Q.couleur)); };
const IPS = 9; // le fruit tourne tout seul : 48 vues en un peu plus de 5 secondes
// où poser chaque fruit dans la salle (en pixels d'une image de 1080), et la taille de ses vues (site_salle.py)
let SCENE = null;
const chargerScene = () => (SCENE ||= fetch("/img/fruits/scene.json").then((r) => (r.ok ? r.json() : null)).catch(() => null));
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
  const etat = { infos: null, moi: null, connecte: false, choix: "", occupe: "", message: null, sur: false, sig: "", vuDernier: Date.now(), tendu: "", revelees: new Set() };
  const R = (id) => RARETES[id] || RARETES.commun;
  const fruit = (id) => etat.infos?.catalogue?.find((f) => f.id === id) || null;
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
  ui.salle = el("img", { class: "frt-salle", alt: "", width: 1080, height: 1080, decoding: "async", "aria-hidden": "true" });
  ui.lueur = el("img", { class: "frt-lueur", alt: "", width: 1080, height: 1080, decoding: "async", "aria-hidden": "true", hidden: true });
  ui.salle.addEventListener("load", () => ui.scene.classList.add("salle-prete"));
  ui.toile = el("canvas", { class: "frt-toile", width: 720, height: 720, "aria-label": "Le fruit, qui tourne : fais-le tourner au doigt ou à la souris" });
  ui.mystere = el("img", { class: "frt-mystere", src: "/img/fruits/mystere.webp", alt: "Un fruit que personne n'a encore trouvé", width: 400, height: 400, hidden: true });
  ui.film = el("video", { class: "frt-film", playsinline: true, preload: "none", hidden: true });
  ui.indice = el("span", { class: "frt-indice", "aria-hidden": "true", text: "↔ fais-le tourner" });
  ui.scene = el("div", { class: "frt-scene" }, ui.salle, ui.lueur, ui.toile, ui.mystere, ui.indice, ui.film);
  ui.fiche = el("div", { class: "frt-fiche" });
  ui.moi = el("div", { class: "frt-moi" });
  ui.grilleTitre = el("p", { class: "sous-titre frt-sous" });
  ui.grille = el("div", { class: "frt-grille" });
  ui.journal = el("div", { class: "frt-journal" });
  ui.livre = el("div", { class: "frt-livre" });
  zone.replaceChildren(
    ui.alerte,
    el("div", { class: "frt-haut" }, ui.scene, el("div", { class: "frt-cote" }, ui.fiche, ui.moi)),
    ui.grilleTitre, ui.grille,
    el("div", { class: "frt-bas" }, ui.journal, ui.livre),
    el("div", { class: "frt-regles" },
      ...[["1", "Un seul exemplaire", "Chaque fruit n'existe qu'une fois sur toute la mer."], ["🤚", "Tends la main", "Quand un fruit dérive, la mer en choisit un seul parmi vous."], ["48 h", "Mange-le ou donne-le", "Sinon il repart tout seul à la mer."], ["🌊", "Fin de l'arc", "Le trésor trouvé, tous les fruits retournent à la mer."]]
        .map(([p, t, d]) => el("div", { class: "frt-regle" }, el("span", { class: "frt-regle-picto", "aria-hidden": "true", text: p }), el("div", {}, el("strong", { text: t }), el("span", { text: d })))),
    ),
  );

  // ---------- la scène : la salle des fruits, et le fruit qui flotte et tourne au-dessus du piédestal ----------
  const ctx = ui.toile.getContext("2d");
  const calme = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  const vue = { id: "", planche: null, affiche: null, place: null, k: 0, tire: false, x0: 0, k0: 0, elan: IPS, dernier: 0, visible: false, anim: 0, bouge: false, t: 0 };
  const images = new Map(); // (adresse → image, pour ne rien recharger en revenant sur un fruit)
  function charger(src) {
    if (images.has(src)) return images.get(src);
    const p = new Promise((ok) => { const im = new Image(); im.decoding = "async"; im.onload = () => ok(im); im.onerror = () => ok(null); im.src = src; });
    images.set(src, p);
    return p;
  }
  // la poussière de la salle : des grains de lumière qui montent doucement (en pixels de l'image de 1080)
  const grains = Array.from({ length: 22 }, (_, i) => ({ x: 120 + ((i * 397) % 840), y: (i * 173) % 1080, v: 9 + ((i * 7) % 13), r: 1.6 + ((i * 5) % 7) * 0.45, p: i * 1.7, a: 0.35 + ((i * 3) % 5) * 0.12 }));
  function dessiner() {
    // la toile suit la taille de la scène (à la finesse de l'écran, sans dépasser 1080)
    const cote = Math.min(1080, Math.round(ui.scene.clientWidth * Math.min(2, window.devicePixelRatio || 1))) || 720;
    if (ui.toile.width !== cote) { ui.toile.width = cote; ui.toile.height = cote; }
    const W = cote, e = W / 1080;
    ctx.clearRect(0, 0, W, W);
    const P = vue.place;
    if (!P) return;
    const [x, y, w, h] = P.cadre;
    const flotte = calme ? 0 : Math.sin(vue.t * 1.15) * 9;
    const cx = (x + w / 2) * e, cy = (y + h / 2 + flotte) * e;
    // l'aura : une lueur de la couleur de la rareté, qui bat doucement
    const Q = ui.scene.style.getPropertyValue("--cr") || "176, 107, 255";
    ctx.globalCompositeOperation = "lighter";
    const rayon = Math.max(w, h) * 0.62 * e;
    const g = ctx.createRadialGradient(cx, cy, rayon * 0.15, cx, cy, rayon);
    const fort = 0.20 + 0.06 * Math.sin(vue.t * 2.1);
    g.addColorStop(0, `rgba(${Q}, ${fort})`); g.addColorStop(0.55, `rgba(${Q}, ${fort * 0.35})`); g.addColorStop(1, `rgba(${Q}, 0)`);
    ctx.fillStyle = g;
    ctx.fillRect(cx - rayon, cy - rayon, rayon * 2, rayon * 2);
    ctx.globalCompositeOperation = "source-over";
    // le fruit : la vue du moment, fondue avec la suivante (le tour est doux, même lentement)
    if (vue.planche) {
      const n = P.vues, col = P.colonnes, [cw, ch] = P.cellule;
      const kk = ((vue.k % n) + n) % n, k = Math.floor(kk), f = kk - k, k2 = (k + 1) % n;
      ctx.drawImage(vue.planche, (k % col) * cw, Math.floor(k / col) * ch, cw, ch, x * e, (y + flotte) * e, w * e, h * e);
      if (f > 0.04) {
        ctx.globalAlpha = f;
        ctx.drawImage(vue.planche, (k2 % col) * cw, Math.floor(k2 / col) * ch, cw, ch, x * e, (y + flotte) * e, w * e, h * e);
        ctx.globalAlpha = 1;
      }
    } else if (vue.affiche) {
      const s = Math.min(w, h);
      ctx.drawImage(vue.affiche, (x + (w - s) / 2) * e, (y + (h - s) / 2 + flotte) * e, s * e, s * e);
    }
    // la poussière
    if (!calme) {
      ctx.globalCompositeOperation = "lighter";
      for (const q of grains) {
        const yy = ((q.y - vue.t * q.v) % 1080 + 1080) % 1080;
        const xx = q.x + Math.sin(vue.t * 0.5 + q.p) * 14;
        const a = q.a * (0.55 + 0.45 * Math.sin(vue.t * 2.3 + q.p)) * Math.min(1, yy / 200);
        const gg = ctx.createRadialGradient(xx * e, yy * e, 0, xx * e, yy * e, q.r * 3 * e);
        gg.addColorStop(0, `rgba(255, 236, 205, ${a})`); gg.addColorStop(0.35, `rgba(${Q}, ${a * 0.45})`); gg.addColorStop(1, "rgba(0, 0, 0, 0)");
        ctx.fillStyle = gg;
        ctx.fillRect((xx - q.r * 3) * e, (yy - q.r * 3) * e, q.r * 6 * e, q.r * 6 * e);
      }
      ctx.globalCompositeOperation = "source-over";
    }
  }
  function tourner(t) {
    vue.anim = 0;
    if (!vue.visible || document.hidden) return;
    const dt = Math.min(0.1, (t - (vue.dernier || t)) / 1000);
    vue.dernier = t;
    vue.t += dt;
    if (vue.id && !vue.tire) {
      vue.elan += ((calme ? 0 : IPS) - vue.elan) * Math.min(1, dt * 2.2); // (après un coup de doigt, il retrouve doucement son allure)
      vue.k += vue.elan * dt;
    }
    dessiner();
    vue.anim = requestAnimationFrame(tourner);
  }
  const relancer = () => { if (!vue.anim && vue.visible && !document.hidden) { vue.dernier = 0; vue.anim = requestAnimationFrame(tourner); } };
  async function montrer(id) {
    if (vue.id === id && ui.salle.getAttribute("src")) return;
    vue.id = id;
    vue.planche = vue.affiche = vue.place = null;
    fermerFilm();
    ui.mystere.hidden = Boolean(id);
    ui.indice.hidden = !id;
    ui.scene.classList.remove("salle-prete");
    ui.salle.src = id ? `/img/fruits/${id}-salle.webp` : "/img/fruits/mystere-salle.webp";
    ui.lueur.hidden = !id;
    if (id) ui.lueur.src = `/img/fruits/${id}-lueur.webp`; else ui.lueur.removeAttribute("src");
    const sc = await chargerScene();
    if (vue.id !== id) return;
    if (sc?.mystere) {
      const [x, y, w] = sc.mystere;
      Object.assign(ui.mystere.style, { left: `${(x / 10.8).toFixed(2)}%`, top: `${(y / 10.8).toFixed(2)}%`, width: `${(w / 10.8).toFixed(2)}%` });
    }
    const f = id && sc?.fruits?.[id];
    if (!f) { dessiner(); relancer(); return; }
    vue.place = { ...f, vues: sc.vues || 48, colonnes: sc.colonnes || 8 };
    charger(`/img/fruits/${id}.webp`).then((im) => { if (vue.id === id && !vue.planche) { vue.affiche = im; dessiner(); } });
    charger(`/img/fruits/${id}-tourne.webp`).then((im) => { if (vue.id === id && im) { vue.planche = im; dessiner(); } });
    relancer();
  }
  ui.toile.addEventListener("pointerdown", (e) => {
    if (!vue.id) return;
    vue.tire = true; vue.bouge = false; vue.x0 = e.clientX; vue.k0 = vue.k; vue.xd = e.clientX; vue.td = performance.now();
    ui.toile.setPointerCapture?.(e.pointerId);
    ui.scene.classList.add("tire");
  });
  ui.toile.addEventListener("pointermove", (e) => {
    if (!vue.tire) return;
    const dx = e.clientX - vue.x0;
    if (Math.abs(dx) > 4) { vue.bouge = true; ui.indice.classList.add("vu"); }
    vue.k = vue.k0 - dx / 9;
    const t = performance.now();
    if (t - vue.td > 30) { vue.elan = -((e.clientX - vue.xd) / 9) / ((t - vue.td) / 1000); vue.xd = e.clientX; vue.td = t; }
  });
  const lacher = () => { if (!vue.tire) return; vue.tire = false; vue.elan = Math.max(-60, Math.min(60, vue.elan)); if (!vue.bouge) vue.elan = IPS; ui.scene.classList.remove("tire"); };
  ui.toile.addEventListener("pointerup", lacher);
  ui.toile.addEventListener("pointercancel", lacher);
  const veille = "IntersectionObserver" in window ? new IntersectionObserver((e) => { vue.visible = e.some((x) => x.isIntersecting); relancer(); }, { rootMargin: "200px 0px" }) : null;
  if (veille) veille.observe(ui.scene); else vue.visible = true;
  const surVisible = () => relancer();
  document.addEventListener("visibilitychange", surVisible);

  // ---------- la révélation (la vidéo du fruit, avec son bruitage si le son du site est allumé) ----------
  function fermerFilm() {
    if (ui.film.hidden) return;
    try { ui.film.pause(); } catch {}
    ui.film.hidden = true;
    ui.film.classList.remove("fin");
    ui.scene.classList.remove("film");
    ui.film.removeAttribute("src");
    try { ui.film.load(); } catch {}
  }
  function reveler(id, { geste = false, unefois = false } = {}) {
    if (!id || (unefois && etat.revelees.has(id))) return;
    etat.revelees.add(id);
    ui.film.src = `/videos/fruits/${id}.mp4`;
    // (sans geste, le navigateur peut refuser le son : la vidéo repart alors sans lui, juste en dessous)
    ui.film.muted = !api.sonActif?.();
    ui.film.hidden = false;
    ui.scene.classList.add("film");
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
    return d;
  }
  function choisir(id) {
    etat.main = true; // (il a choisi lui-même : on ne change plus à sa place)
    etat.choix = id;
    etat.sig = "";
    rendu();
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

  // ---------- la fiche du fruit choisi ----------
  function majFiche() {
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
        el("p", {}, el("span", { class: "frt-effet-picto", "aria-hidden": "true", text: "⚔️" }), el("span", {}, el("strong", { text: `En Battle Royale · ${f.technique}` }), f.battle)),
        el("p", {}, el("span", { class: "frt-effet-picto", "aria-hidden": "true", text: "🌊" }), el("span", {}, el("strong", { text: "Sa faiblesse" }), "Qui mange un fruit ne sait plus nager : la marée l'emporte plus facilement.")),
      ),
      el("button", { class: "btn btn-contour btn-petit frt-voir", type: "button", onclick: () => reveler(f.id, { geste: true }) }, el("span", { "aria-hidden": "true", text: "▶ " }), "Sa révélation"),
    );
  }

  // ---------- « Ton pouvoir » ----------
  function majMoi() {
    const m = etat.moi, regles = etat.infos?.regles || {};
    const titre = el("p", { class: "frt-moi-titre", text: "Ton pouvoir" });
    const note = etat.message && etat.message.pour !== "fruit-main" ? el("p", { class: `frt-moi-note${etat.message.erreur ? " erreur" : ""}`, text: etat.message.texte }) : null;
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
      el("p", { class: "frt-moi-texte petit", text: `Un entraînement par jour, et chaque Battle Royale fait monter ta maîtrise. Si tu ne t'entraînes plus pendant ${Math.round((regles.inactivite || 0) / 86_400_000) || 12} jours, ton fruit retourne à la mer.` }),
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
  function majBas() {
    const s = etat.infos;
    const lignes = (s.journal || []).map(ligneJournal).filter(Boolean).slice(0, 7);
    vider(ui.journal, el("p", { class: "frt-bloc-titre", text: "Sur la mer" }), lignes.length ? el("ul", {}, ...lignes) : el("p", { class: "frt-vide", text: "Rien pour l'instant. Le premier fruit n'a pas encore dérivé." }));
    const arcs = (s.livre || []).slice(0, 3);
    vider(ui.livre, 
      el("p", { class: "frt-bloc-titre", text: "Le Livre des arcs" }),
      arcs.length
        ? arcs.map((a) => el("div", { class: "frt-arc" }, el("strong", { text: `Arc ${a.arc}` }),
          a.porteurs?.length ? el("ul", {}, ...a.porteurs.slice(0, 12).map((p) => el("li", {}, el("span", { text: fruit(p.fruit)?.nom || "Un fruit" }), el("strong", { text: p.nom }), el("em", { text: p.etat === "mange" ? (p.niveau >= 5 ? "Éveillé" : `niv. ${p.niveau}`) : "coffre" })))) : el("p", { class: "frt-vide", text: "Aucun fruit n'avait été trouvé." })))
        : el("p", { class: "frt-vide", text: `Arc ${s.arc} en cours. Quand le trésor sera trouvé, tous les fruits retourneront à la mer… et ce livre gardera qui avait quoi.` }),
    );
  }

  // ---------- tout remettre à jour ----------
  function rendu() {
    const s = etat.infos;
    if (!s) return;
    // le fruit montré : celui du membre, sinon le dernier trouvé, sinon le premier connu, sinon un mystère
    const connu = (id) => Boolean(fruit(id));
    if (!etat.main || !etat.choix || (!connu(etat.choix) && !String(etat.choix).startsWith("?"))) etat.choix = (etat.moi?.fruit && connu(etat.moi.fruit) && etat.moi.fruit) || (s.dernier && connu(s.dernier.fruit) && s.dernier.fruit) || s.catalogue?.[0]?.id || (s.mysteres?.[0] ? `?${s.mysteres[0].n}` : "");
    // un fruit vient d'être trouvé pendant qu'on regarde : on le montre, avec sa révélation (sans le son : personne n'a cliqué)
    if (s.dernier && connu(s.dernier.fruit) && ms(s.dernier.quand) > etat.vuDernier) { etat.vuDernier = ms(s.dernier.quand); etat.choix = s.dernier.fruit; etat.main = true; etat.aReveler = s.dernier.fruit; }
    majAlerte();
    const sig = JSON.stringify([s.arc, s.catalogue?.length, s.mysteres?.length, s.porteurs, s.journal?.[0]?.t, s.livre?.length, etat.moi, etat.connecte, etat.choix, etat.occupe, etat.message, etat.sur]);
    if (sig === etat.sig) return;
    etat.sig = sig;
    montrer(connu(etat.choix) ? etat.choix : "");
    majFiche();
    majMoi();
    majGrille();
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
    rendre({ infos, moi, connecte }) {
      etat.infos = infos || null;
      etat.moi = moi || null;
      etat.connecte = Boolean(connecte);
      rendu();
    },
    choisir,
    arreter() { clearInterval(horloge); veille?.disconnect(); document.removeEventListener("visibilitychange", surVisible); if (vue.anim) cancelAnimationFrame(vue.anim); fermerFilm(); },
  };
}
