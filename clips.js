// L'atelier des clips (la page /clips) : pour les clippeurs certifiés par Liliano (et la partie admin pour lui).
// Tout passe par /api/clips (le bot, lib/atelier.js) ; les vidéos finies viennent du bot lui-même (son adresse sécurisée,
// liens signés). La page : 1. un live, 2. ses meilleurs moments (analysés une fois par le bot), 3. le réglage du clip
// (début, fin, mise en page, sous-titres, accroche), 4. ses clips (en file, en fabrication, prêts : regarder, télécharger,
// copier le titre, corriger les sous-titres).
(() => {
  "use strict";
  const $ = (id) => document.getElementById(id);
  function el(tag, attrs = {}, ...enfants) {
    const e = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) {
      if (v === null || v === undefined || v === false) continue;
      if (k === "class") e.className = v;
      else if (k === "text") e.textContent = v;
      else if (k === "style") e.setAttribute("style", v);
      else if (k.startsWith("on")) e.addEventListener(k.slice(2), v);
      else e.setAttribute(k, v === true ? "" : String(v));
    }
    for (const c of enfants.flat()) if (c !== null && c !== undefined && c !== false) e.append(c instanceof Node ? c : document.createTextNode(String(c)));
    return e;
  }
  const vider = (e, ...enfants) => { e.replaceChildren(...enfants.flat().filter(Boolean)); return e; };
  const lienSur = (u) => (/^https:\/\/[^\s<>"]+$/i.test(String(u || "")) ? String(u) : "");
  const SVG = "http://www.w3.org/2000/svg";
  const svg = (tag, attrs = {}) => { const e = document.createElementNS(SVG, tag); for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, String(v)); return e; };
  function temps(s) {
    s = Math.max(0, Math.round(Number(s) || 0));
    const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), x = s % 60;
    return h ? `${h}:${String(m).padStart(2, "0")}:${String(x).padStart(2, "0")}` : `${m}:${String(x).padStart(2, "0")}`;
  }
  const duree = (s) => (s >= 60 ? `${Math.floor(s / 60)} min ${String(Math.round(s % 60)).padStart(2, "0")}` : `${Math.round(s)} s`);
  function ilYa(t) {
    const m = Math.max(1, Math.round((Date.now() - Number(t)) / 60_000));
    if (m < 60) return `il y a ${m} min`;
    const h = Math.round(m / 60);
    if (h < 24) return `il y a ${h} h`;
    const j = Math.round(h / 24);
    return j === 1 ? "hier" : `il y a ${j} jours`;
  }
  const date = (t) => new Date(t).toLocaleDateString("fr-FR", { weekday: "short", day: "numeric", month: "short" });
  const message = (texte, erreur = false) => el("p", { class: `fm-message${erreur ? " erreur" : ""}`, role: erreur ? "alert" : "status", text: texte });

  // écouter un son de la bibliothèque : un seul à la fois ; un deuxième clic l'arrête
  let ecouteEnCours = null;
  function ecouter(url, bouton) {
    const u = lienSur(url);
    if (!u) return;
    if (ecouteEnCours) { ecouteEnCours.audio.pause(); ecouteEnCours.bouton?.classList.remove("joue"); if (ecouteEnCours.url === u) { ecouteEnCours = null; return; } }
    const audio = new Audio(u);
    ecouteEnCours = { audio, url: u, bouton };
    bouton?.classList.add("joue");
    audio.addEventListener("ended", () => { bouton?.classList.remove("joue"); if (ecouteEnCours?.audio === audio) ecouteEnCours = null; });
    audio.play().catch(() => { bouton?.classList.remove("joue"); });
  }
  const VOL = { doux: -6, normal: 0, fort: 5 };
  const nomVolume = (v) => (Number(v) <= -3 ? "doux" : Number(v) >= 3 ? "fort" : "normal");

  const etat = { moi: null, lives: [], vod: null, analyse: null, moment: null, reglage: null, clips: [], ouverts: new Set(), mots: {}, versions: {}, sonde: null, admin: null };

  async function appeler(quoi, extra = {}) {
    try {
      const r = await fetch("/api/clips", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ quoi, ...extra }) });
      const d = await r.json().catch(() => ({ erreur: "illisible", texte: "Réponse illisible." }));
      if (r.status === 401) return { erreur: "connexion", texte: d.texte || "Connecte-toi avec Discord." };
      return d;
    } catch {
      return { erreur: "reseau", texte: "Pas de réseau : réessaie dans un instant." };
    }
  }

  // ---------- le compte ----------
  function rendreCompte(d) {
    const boite = $("at-compte");
    if (d.erreur === "connexion") {
      return vider(boite,
        el("h3", { text: "Connecte-toi pour ouvrir l'atelier" }),
        el("p", { text: "L'atelier est réservé aux clippeurs certifiés par Liliano. Connecte-toi avec ton compte Discord pour voir s'il t'a certifié." }),
        el("div", { class: "fm-actions" }, el("a", { class: "btn btn-plein", href: "/api/auth/login?retour=clips", text: "Se connecter avec Discord" })));
    }
    if (d.erreur === "certification") {
      return vider(boite,
        el("h3", { text: "Tu n'es pas encore certifié" }),
        el("p", { text: d.texte || "L'atelier des clips est réservé aux clippeurs certifiés par Liliano. Demande-lui sur le Discord." }),
        el("div", { class: "fm-actions" }, el("a", { class: "btn btn-contour", href: "/#discord", text: "Aller sur le Discord" })));
    }
    if (d.erreur) return vider(boite, message(d.texte || d.erreur, true));
    const m = d.moteur || {};
    return vider(boite,
      el("h3", { text: d.chef ? "Ton atelier (sans limite)" : `Il te reste ${d.restants} clip${d.restants > 1 ? "s" : ""} aujourd'hui` }),
      el("div", { class: "at-etat" },
        el("span", { class: `at-pastille ${m.sousTitres ? "ok" : "attention"}`, text: m.sousTitres ? "✓ Sous-titres automatiques" : "Sous-titres pas encore installés" }),
        el("span", { class: `at-pastille ${m.telechargements ? "ok" : "attention"}`, text: m.telechargements ? "✓ Téléchargements" : "Téléchargements pas encore branchés" }),
        el("span", { class: "at-pastille", text: `${d.chaines.length} chaîne${d.chaines.length > 1 ? "s" : ""} : ${d.chaines.map((c) => c.nom).join(", ")}` }),
        m.file ? el("span", { class: "at-pastille", text: `${m.file} travail${m.file > 1 ? "x" : ""} en cours au bot` }) : null));
  }

  // ---------- 1. les lives ----------
  async function chargerLives() {
    const d = await appeler("lives");
    const boite = $("at-lives");
    if (d.erreur) return vider(boite, message(d.texte || "Les lives n'ont pas pu être chargés.", true));
    etat.lives = d.lives || [];
    rendreLives();
  }
  function rendreLives() {
    const boite = $("at-lives");
    if (!etat.lives.length) return vider(boite, el("p", { class: "carte at-vide", text: "Pas encore de live enregistré sur les chaînes autorisées." }));
    vider(boite, etat.lives.map((v) => {
      const a = v.analyse;
      const statut = v.enCours ? el("span", { class: "at-pastille rose", text: "En live" })
        : !a ? el("span", { class: "at-pastille", text: "Pas encore analysé" })
        : a.etat === "pret" ? el("span", { class: "at-pastille ok", text: `${a.moments} moment${a.moments > 1 ? "s" : ""} trouvés${a.ia ? (a.vue ? " · 🧠 écoutés et regardés par l'IA" : " · 🧠 écoutés par l'IA") : ""}` })
        : a.etat === "erreur" ? el("span", { class: "at-pastille attention", text: "Analyse ratée" })
        : el("span", { class: "at-pastille", text: a.etat === "file" ? "En attente d'analyse" : `Analyse… ${a.avance} %` });
      return el("button", { type: "button", class: "carte at-live", "aria-pressed": String(etat.vod === v.vod), onclick: () => choisirLive(v.vod) },
        el("div", { class: "at-mini", style: lienSur(v.miniature) ? `background-image:url("${lienSur(v.miniature)}")` : "" }, el("span", { class: "at-duree", text: temps(v.duree) })),
        el("div", { class: "at-live-corps" },
          el("span", { class: "at-live-titre", text: v.titre || "Live sans titre" }),
          el("span", { class: "at-live-meta", text: `${v.nomChaine} · ${date(v.date)}` }),
          el("span", {}, statut)));
    }));
  }

  // ---------- 2. les moments ----------
  async function choisirLive(vod) {
    etat.vod = vod;
    etat.moment = null;
    rendreLives();
    $("at-p-moments").hidden = false;
    $("at-p-reglage").hidden = true;
    vider($("at-moments"), el("p", { class: "note", text: "Chargement…" }));
    const d = await appeler("analyse", { vod });
    etat.analyse = d.analyse || null;
    rendreMoments();
    $("at-p-moments").scrollIntoView({ behavior: "smooth", block: "start" });
  }
  async function reanalyser() {
    const d = await appeler("reanalyser", { vod: etat.vod });
    if (d.erreur) return vider($("at-reanalyse-msg"), message(d.texte || "L'analyse n'a pas pu repartir.", true));
    etat.analyse = d.analyse;
    rendreMoments();
    sonder();
  }
  async function lancerAnalyse() {
    const d = await appeler("analyser", { vod: etat.vod });
    if (d.erreur) return vider($("at-moments"), message(d.texte || "L'analyse n'a pas pu partir.", true));
    etat.analyse = d.analyse;
    rendreMoments();
    sonder();
  }
  function rendreMoments() {
    const boite = $("at-moments");
    const v = etat.lives.find((x) => x.vod === etat.vod) || {};
    const a = etat.analyse;
    if (!a) {
      return vider(boite, el("div", { class: "carte at-avance" },
        el("p", { text: `« ${v.titre || "Ce live"} » n'a pas encore été analysé. Le bot écoute le son du live, regarde le chat et les clips des viewers, puis note les meilleurs moments. Ça prend quelques minutes, une seule fois pour tout le monde.` }),
        el("div", { class: "fm-actions" }, el("button", { type: "button", class: "btn btn-plein", text: "Trouver les meilleurs moments", onclick: lancerAnalyse }))));
    }
    if (a.etat === "file" || a.etat === "en cours") {
      return vider(boite, el("div", { class: "carte at-avance" },
        el("p", { text: a.etat === "file" ? `En attente : ${a.place ? `${a.place}e dans la file du bot` : "ça arrive"}…` : `${a.etape || "Analyse"}… ${a.avance} %` }),
        el("div", { class: "at-barre", role: "progressbar", "aria-valuenow": a.avance, "aria-valuemin": 0, "aria-valuemax": 100 }, el("i", { style: `width:${a.avance}%` })),
        el("p", { class: "at-aide", text: "Tu peux rester sur la page : les moments arrivent tout seuls." })));
    }
    if (a.etat === "erreur") {
      return vider(boite, message(a.erreur || "L'analyse a raté.", true), el("div", { class: "fm-actions" }, el("button", { type: "button", class: "btn btn-contour", text: "Réessayer", onclick: lancerAnalyse })));
    }
    // la frise du live : l'intensité, et les moments
    const frise = svg("svg", { class: "at-frise", viewBox: "0 0 240 60", preserveAspectRatio: "none", role: "img", "aria-label": "L'intensité du live, du début à la fin" });
    const n = a.courbe.length || 1;
    a.courbe.forEach((h, i) => frise.append(svg("rect", { x: (i * 240) / n + 0.3, y: 58 - (h * 50) / 100, width: Math.max(0.6, 240 / n - 0.6), height: Math.max(1, (h * 50) / 100), rx: 0.6, fill: h > 60 ? "#ff4f9a" : h > 25 ? "#b07bff" : "rgba(255,190,230,0.28)" })));
    a.moments.forEach((m, i) => {
      const x = (m.centre / Math.max(1, a.duree)) * 240;
      frise.append(svg("circle", { cx: x, cy: 6, r: 3.2, fill: "#fff0f7", stroke: "#12050d", "stroke-width": 1 }));
      const t = svg("text", { x, y: 8, "text-anchor": "middle", "font-size": 4.6, "font-weight": 800, fill: "#12050d" });
      t.textContent = String(i + 1);
      frise.append(t);
    });
    const liste = el("ol", { class: "at-moments" }, a.moments.map((m, i) => el("li", { class: `carte at-moment${etat.moment === i ? " choisi" : ""}` },
      el("span", { class: "at-note", "aria-label": `Note ${m.note} sur 100` }, String(m.note), el("small", { text: "/100" })),
      el("span", { class: "at-moment-temps", text: `n°${i + 1} · ${temps(m.debut)} → ${temps(m.fin)} · ${Math.round(m.fin - m.debut)} s` }),
      m.titre ? el("strong", { class: "at-moment-titre", text: m.titre }) : null,
      el("ul", { class: "at-raisons" }, m.raisons.map((r) => el("li", { class: ["ia", "image", "coupe"].includes(r.type) ? "ia" : null, text: r.texte }))),
      m.extrait ? el("p", { class: "at-extrait", text: `« ${m.extrait} »` }) : null,
      el("div", { class: "fm-actions" }, el("button", { type: "button", class: "btn btn-plein btn-petit", text: "Faire ce clip", onclick: () => choisirMoment(i) })))));
    // les meilleurs d'un coup : la D.A. Barhaw, la cam en haut si elle est placée, la coupe intelligente et les zooms
    const paquet = el("div", { class: "carte at-paquet" },
      el("div", {},
        el("strong", { text: "Les meilleurs d'un coup" }),
        el("p", { class: "at-aide", text: `Le bot fabrique les meilleurs moments de ce live, sans ceux que tu as déjà faits : ${a.coupes ? "coupés au bon endroit par l'IA" : "coupe sur les phrases"}, zooms sur les cris, ta D.A. en sous-titres.` })),
      el("div", { class: "fm-actions" }, [3, 5].map((nb) => el("button", { type: "button", class: `btn ${nb === 3 ? "btn-plein" : "btn-contour"} btn-petit`, text: `Les ${nb} meilleurs`, onclick: (e) => fabriquerPaquet(nb, e.currentTarget) }))),
      el("div", { id: "at-paquet-msg" }));
    vider(boite,
      frise,
      el("div", { class: "at-frise-legende" }, el("span", { text: "0:00" }), el("span", { text: `${a.moments.length} moment${a.moments.length > 1 ? "s" : ""} · ${a.clipsViewers} clip${a.clipsViewers > 1 ? "s" : ""} des viewers${a.chatCompte ? "" : " · chat pas compté pour ce live"}` }), el("span", { text: temps(a.duree) })),
      a.ia ? el("p", { class: "at-aide at-ia-note", text: `🧠 L'IA a ${a.vue ? "écouté et regardé" : "écouté"} ces moments et les a reclassés : la note mêle le son, le chat, les clips des viewers et son avis.${a.coupes ? ` Elle a aussi coupé ${a.coupes > 1 ? `${a.coupes} moments` : "un moment"} au bon endroit : du début de l'histoire à juste après la chute.` : ""}` }) : null,
      a.moments.length ? paquet : null,
      a.moments.length ? liste : el("p", { class: "carte at-vide", text: "Aucun moment ne sort du lot sur ce live. Tu peux quand même faire un clip à la main." }),
      el("div", { class: "fm-actions", style: "margin-top:14px" },
        el("button", { type: "button", class: "btn btn-contour btn-petit", text: "Faire un clip à la main", onclick: () => choisirMoment(-1) }),
        // Liliano : refaire l'analyse (un live analysé avant que les sous-titres et l'IA soient installés)
        etat.moi?.chef ? el("button", { type: "button", class: "btn btn-contour btn-petit", text: a.ia ? "Réanalyser ce live" : "🧠 Réanalyser avec l'IA", onclick: reanalyser }) : null),
      el("div", { id: "at-reanalyse-msg" }));
  }

  // ---------- 3. le réglage ----------
  function choisirMoment(i) {
    const a = etat.analyse;
    const m = i >= 0 ? a.moments[i] : { debut: 0, fin: 60 };
    etat.moment = i;
    etat.reglage = { debut: m.debut, fin: m.fin, mise: etat.moi?.chaines?.find((c) => c.login === a?.chaine)?.cam ? "cam-jeu" : "jeu", style: "barhaw", ips: 30, accroche: "", titre: m.titre || "", coupe: true, zoom: true, blancs: true, son: true, hook: true, lecteurA: m.debut };
    rendreMoments();
    $("at-p-reglage").hidden = false;
    rendreReglage();
    $("at-p-reglage").scrollIntoView({ behavior: "smooth", block: "start" });
  }
  function lecteur(vod, t) {
    const s = Math.max(0, Math.floor(t));
    const q = new URLSearchParams({ video: `v${vod}`, time: `${Math.floor(s / 3600)}h${Math.floor((s % 3600) / 60)}m${s % 60}s`, parent: location.hostname, autoplay: "false" });
    return el("iframe", { src: `https://player.twitch.tv/?${q}`, title: "Le live, au début du clip", allowfullscreen: true, loading: "lazy" });
  }
  function rendreReglage() {
    const r = etat.reglage;
    const a = etat.analyse || {};
    const max = a.duree || 1e9;
    const borner = () => {
      r.debut = Math.max(0, Math.min(r.debut, max - 5));
      r.fin = Math.max(r.debut + 5, Math.min(r.fin, max, r.debut + 180));
    };
    const pas = (champ, valeurs) => el("div", { class: "at-pas" }, valeurs.map((v) => el("button", { type: "button", "aria-label": `${champ === "debut" ? "Début" : "Fin"} ${v > 0 ? "+" : ""}${v} s`, text: `${v > 0 ? "+" : "−"}${Math.abs(v)}`, onclick: () => { r[champ] += v; borner(); rendreReglage(); } })));
    const choix = (nom, valeurs, classe = "") => el("div", { class: `at-choix ${classe}` }, valeurs.map(([v, texte, dessin]) => el("label", {},
      el("input", { type: "radio", name: nom, value: v, checked: r[nom] === v, onchange: () => { r[nom] = v; } }),
      el("span", {}, dessin || null, texte))));
    const camOk = Boolean(etat.moi?.chaines?.find((c) => c.login === a.chaine)?.cam);
    const caseACocher = (nom, texte, aide) => el("label", { class: "at-case" },
      el("input", { type: "checkbox", checked: Boolean(r[nom]), onchange: (e) => { r[nom] = e.target.checked; } }),
      el("span", {}, el("strong", { text: texte }), el("small", { text: aide })));
    const boite = $("at-reglage");
    vider(boite,
      el("div", { class: "carte at-lecteur" }, lecteur(etat.vod, r.lecteurA), el("p", { text: "Le lecteur démarre au début du clip. Écoute, puis règle le début et la fin à la seconde près." })),
      el("div", { class: "carte at-options" },
        el("div", { class: "at-champ" }, el("span", { text: "Début" }),
          el("div", { class: "at-temps" }, pas("debut", [-5, -1]), el("output", { text: temps(r.debut) }), pas("debut", [1, 5]))),
        el("div", { class: "at-champ" }, el("span", { text: "Fin" }),
          el("div", { class: "at-temps" }, pas("fin", [-5, -1]), el("output", { text: temps(r.fin) }), pas("fin", [1, 5]))),
        el("div", { class: "at-durees" }, el("strong", { text: duree(r.fin - r.debut) }),
          [30, 62, 90].map((s) => el("button", { type: "button", text: `${s} s`, title: s === 62 ? "62 s et plus : la durée que TikTok rémunère" : "", onclick: () => { r.fin = r.debut + s; borner(); rendreReglage(); } })),
          el("button", { type: "button", text: "Revoir le début", onclick: () => { r.lecteurA = r.debut; rendreReglage(); } }),
          el("button", { type: "button", text: "Revoir la fin", onclick: () => { r.lecteurA = Math.max(0, r.fin - 8); rendreReglage(); } })),
        el("fieldset", { class: "at-champ" }, el("legend", { text: "Mise en page" }),
          choix("mise", [["cam-jeu", camOk ? "Cam en haut, jeu en bas" : "Cam en haut (pas encore placée)", el("span", { class: "at-schema cam-jeu" }, el("i"), el("i"))], ["jeu", "Jeu en grand, fond flou", el("span", { class: "at-schema jeu" }, el("i"), el("i"), el("i"))], ["centre", "Recadré au centre", el("span", { class: "at-schema centre" }, el("i"))]])),
        el("fieldset", { class: "at-champ" }, el("legend", { text: "Sous-titres" }),
          choix("style", [["barhaw", "D.A. Barhaw", el("span", { class: "at-exemple barhaw" }, "IL A ", el("b", { text: "PAS" }), " VU")], ["simple", "Simple", el("span", { class: "at-exemple simple", text: "Il a pas vu" })], ["aucun", "Aucun", el("span", { class: "at-exemple simple", text: "—" })]])),
        el("label", { class: "at-champ" }, el("span", { text: "Accroche des 3 premières secondes" }),
          el("input", { class: "at-texte", type: "text", maxlength: 40, value: r.accroche, placeholder: "Vide : l'IA en propose une", oninput: (e) => { r.accroche = e.target.value; } })),
        el("fieldset", { class: "at-champ" }, el("legend", { text: "Le montage automatique" }),
          el("div", { class: "at-cases" },
            caseACocher("coupe", "Coupe intelligente", "Le clip commence au début d'une phrase et finit après la réaction, sans couper un mot."),
            caseACocher("zoom", "Zooms sur les cris", "Un zoom sec sur la cam (ou le jeu) aux moments les plus forts."),
            caseACocher("blancs", "Couper les blancs et les « euh »", "Les « euh », les bégaiements et les silences sont enlevés dans tout le clip, comme dans un montage. Les sous-titres suivent."),
            caseACocher("son", "Musique et bruitages", "Le bot ajoute une musique et des bruitages. Le clip sort aussi sans : tu choisis au téléchargement."),
            caseACocher("hook", "Hook au début", "Le moment le plus fort est montré dans les premières secondes, puis le clip repart du début."))),
        el("fieldset", { class: "at-champ" }, el("legend", { text: "Fluidité" }),
          choix("ips", [[30, "30 images/s (plus rapide)"], [60, "60 images/s (plus fluide)"]], "deux")),
        el("div", { class: "fm-actions" }, el("button", { type: "button", class: "btn btn-plein", id: "at-fabriquer", text: "Fabriquer le clip", onclick: fabriquer })),
        el("div", { id: "at-fabriquer-msg" })));
  }
  async function fabriquer() {
    const r = etat.reglage;
    const bouton = $("at-fabriquer");
    bouton.setAttribute("aria-disabled", "true");
    const d = await appeler("fabriquer", { vod: etat.vod, debut: r.debut, fin: r.fin, mise: r.mise, style: r.style, ips: r.ips, accroche: r.accroche, titre: r.titre, coupe: r.coupe, zoom: r.zoom, blancs: r.blancs, son: r.son, hook: r.hook });
    bouton.removeAttribute("aria-disabled");
    if (d.erreur) return vider($("at-fabriquer-msg"), message(d.texte || "Le clip n'a pas pu partir.", true));
    vider($("at-fabriquer-msg"), message("C'est parti : ton clip arrive dans « Tes clips »."));
    if (etat.moi && d.restants !== null && d.restants !== undefined) { etat.moi.restants = d.restants; rendreCompte(etat.moi); }
    etat.clips.unshift(d.clip);
    rendreMes();
    sonder();
    $("at-t-mes").scrollIntoView({ behavior: "smooth", block: "start" });
  }

  async function fabriquerPaquet(nombre, bouton) {
    const a = etat.analyse || {};
    const camOk = Boolean(etat.moi?.chaines?.find((c) => c.login === a.chaine)?.cam);
    bouton.setAttribute("aria-disabled", "true");
    const d = await appeler("auto", { vod: etat.vod, nombre, mise: camOk ? "cam-jeu" : "jeu", style: "barhaw", zoom: true, blancs: true, son: true, hook: true });
    bouton.removeAttribute("aria-disabled");
    if (d.erreur) return vider($("at-paquet-msg"), message(d.texte || "Les clips n'ont pas pu partir.", true));
    vider($("at-paquet-msg"), message(`C'est parti : ${d.clips.length} clip${d.clips.length > 1 ? "s arrivent" : " arrive"} dans « Tes clips ».`));
    if (etat.moi && d.restants !== null && d.restants !== undefined) { etat.moi.restants = d.restants; rendreCompte(etat.moi); }
    etat.clips.unshift(...d.clips);
    rendreMes();
    sonder();
    $("at-t-mes").scrollIntoView({ behavior: "smooth", block: "start" });
  }

  // ---------- 4. tes clips ----------
  function rendreMes() {
    const boite = $("at-mes");
    if (!etat.clips.length) return vider(boite, el("p", { class: "carte at-vide", text: "Tes clips apparaîtront ici. Ils restent 7 jours." }));
    vider(boite, etat.clips.map(carteClip));
  }
  function copier(texte, bouton) {
    navigator.clipboard?.writeText(texte).then(() => { const t = bouton.textContent; bouton.textContent = "Copié ✓"; setTimeout(() => { bouton.textContent = t; }, 1500); }).catch(() => {});
  }
  // un clip prêt a deux versions : avec la musique et les bruitages (si le bot en a mis), et sans son ajouté
  function lecteurClip(c, versions) {
    const avecSon = lienSur(c.videoSon);
    const choix = versions[c.id] || (avecSon ? "son" : "sans");
    const video = el("video", { src: choix === "son" && avecSon ? avecSon : lienSur(c.video), poster: lienSur(c.image) || null, controls: true, playsinline: true, preload: "none" });
    if (!avecSon) return { video, bascule: null };
    const bascule = el("div", { class: "at-versions", role: "group", "aria-label": "La version du clip" },
      [["son", "🎵 Avec son ajouté"], ["sans", "Sans son ajouté"]].map(([v, texte]) => el("button", { type: "button", "aria-pressed": String(choix === v), text: texte, onclick: () => {
        versions[c.id] = v;
        const t = video.currentTime;
        video.src = v === "son" ? avecSon : lienSur(c.video);
        video.currentTime = t;
        bascule.querySelectorAll("button").forEach((b, i) => b.setAttribute("aria-pressed", String((i === 0) === (v === "son"))));
      } })));
    return { video, bascule };
  }
  function carteClip(c) {
    const enAttente = c.etat === "file" || c.etat === "en cours";
    const lecteur = c.etat === "pret" && lienSur(c.video) ? lecteurClip(c, etat.versions) : null;
    const ecran = el("div", { class: "at-ecran" },
      lecteur ? lecteur.video
        : c.etat === "pret" ? el("div", { class: "at-attente" }, el("b", { text: "✓" }), "Clip prêt. Le téléchargement n'est pas encore branché sur le bot.")
        : c.etat === "erreur" ? el("div", { class: "at-attente" }, el("b", { text: "✗" }), c.erreur || "Le clip a raté.")
        : el("div", { class: "at-attente" }, el("b", { text: c.etat === "file" ? `${c.place || "…"}e` : `${c.avance} %` }),
          c.etat === "file" ? "dans la file du bot" : c.etape || "Fabrication…",
          el("div", { class: "at-barre" }, el("i", { style: `width:${c.avance}%` }))));
    const actions = [];
    if (c.etat === "pret") {
      if (lienSur(c.telechargerSon)) actions.push(el("a", { class: "btn btn-plein btn-petit", href: lienSur(c.telechargerSon), download: "", text: "Télécharger avec son" }));
      if (lienSur(c.telecharger)) actions.push(el("a", { class: `btn ${lienSur(c.telechargerSon) ? "btn-contour" : "btn-plein"} btn-petit`, href: lienSur(c.telecharger), download: "", text: lienSur(c.telechargerSon) ? "Télécharger sans son ajouté" : "Télécharger" }));
      if (c.titre) actions.push(el("button", { type: "button", class: "btn btn-contour btn-petit", text: "Copier le titre", onclick: (e) => copier(c.titre, e.currentTarget) }));
      if (c.description || c.hashtags?.length) actions.push(el("button", { type: "button", class: "btn btn-contour btn-petit", text: "Copier la description", onclick: (e) => copier([c.description, (c.hashtags || []).join(" ")].filter(Boolean).join("\n\n"), e.currentTarget) }));
      if (c.aRefaire) actions.push(el("button", { type: "button", class: "btn btn-plein btn-petit", text: "Ajouter les sous-titres", title: "Le bot refait ce clip avec les sous-titres, la coupe intelligente et le titre de l'IA", onclick: async (e) => {
        e.currentTarget.setAttribute("aria-disabled", "true");
        const d = await appeler("corriger", { clip: c.id });
        if (d.erreur) return alerteClip(c.id, d.texte);
        remplacerClip(d.clip);
        sonder();
      } }));
      if (c.corrigeable && !c.aRefaire) actions.push(el("a", { class: "btn btn-contour btn-petit", href: `/clips?editer=${encodeURIComponent(c.id)}`, text: "✂️ Éditer le clip" }));
    }
    if (!enAttente || c.etat === "file") actions.push(el("button", { type: "button", class: "btn btn-contour btn-petit", text: "Supprimer", onclick: () => supprimer(c) }));
    return el("article", { class: "carte at-clip", id: `clip-${c.id}` },
      ecran,
      lecteur?.bascule || null,
      el("h3", {}, c.auto ? el("span", { class: "at-pastille rose", text: "Tout seul" }) : null, c.auto ? " " : null, c.titre || c.titreLive || "Clip"),
      el("p", { class: "at-live-meta", text: `${c.nomChaine} · ${temps(c.debut)} → ${temps(c.fin)} · ${duree(c.duree)}${c.fini ? ` · ${ilYa(c.fini)}` : ""}` }),
      c.etat === "pret" && (c.aHook || c.blancsCoupes >= 1 || c.zoomsFaits || c.musique || c.bruitagesFaits) ? el("p", { class: "at-aide", text: [c.aHook ? "⚡ hook" : "", c.musique ? "🎵 musique" : "", c.bruitagesFaits ? `${c.bruitagesFaits} bruitage${c.bruitagesFaits > 1 ? "s" : ""}` : "", c.blancsCoupes >= 1 ? `${Math.round(c.blancsCoupes)} s de blancs et de « euh » coupés` : "", c.zoomsFaits ? `${c.zoomsFaits} zoom${c.zoomsFaits > 1 ? "s" : ""} sur les cris` : ""].filter(Boolean).join(" · ") }) : null,
      c.note ? el("p", { class: "at-aide", text: c.note }) : null,
      el("div", { class: "fm-actions" }, actions),
);
  }
  // ---------- la page d'édition d'un clip (/clips?editer=<id>) ----------
  // à gauche : l'aperçu du cadrage (il bouge avec les cadres) et le clip actuel ; à droite : couper, recadrer, les
  // sous-titres, les textes, le montage ; en bas : « Refaire le clip », puis le bot le refait et la page se met à jour
  const ID_CLIP = /^[a-z0-9]{12}$/;
  const VERTICAL_DEFAUT = { x: 656 / 1920, y: 0, l: 608 / 1920, h: 1 };
  const hauteurCamPage = (cam) => Math.round(Math.max(480, Math.min(860, (1080 * cam.h * 1080) / Math.max(1, cam.l * 1920))) / 2) * 2;
  // une partie du clip vertical : ce qui est dans la zone remplit la boîte, centré (comme ffmpeg : agrandir puis couper)
  function morceau(image, zone, aspect, classe = "") {
    const z = zone || { x: 0, y: 0, l: 1, h: 1 };
    const zl = Math.max(0.02, z.l) * 1280, zh = Math.max(0.02, z.h) * 720;
    const s = Math.max(1 / zl, 1 / aspect / zh); // en largeurs de boîte par pixel de l'image
    const gauche = 0.5 - (z.x * 1280 + zl / 2) * s, haut = 0.5 / aspect - (z.y * 720 + zh / 2) * s;
    return el("div", { class: `at-apercu-morceau ${classe}` },
      el("i", { style: `background-image:url("${lienSur(image)}");width:${1280 * s * 100}%;height:${720 * s * aspect * 100}%;left:${gauche * 100}%;top:${haut * aspect * 100}%` }));
  }
  function apercuCadrage(x) {
    const boite = el("div", { class: "at-apercu-vertical", "aria-label": "Aperçu du cadrage du clip vertical" });
    if (!lienSur(x.cadre)) return vider(boite, el("p", { class: "at-aide", text: "L'aperçu revient quand le clip a son image." }));
    let st = 1300;
    if (x.mise === "cam-jeu") {
      const camH = hauteurCamPage(x.cam);
      st = camH;
      boite.append(el("div", { class: "at-apercu-bande", style: `height:${(camH / 1920) * 100}%` }, morceau(x.cadre, x.cam, 1080 / camH)),
        el("div", { class: "at-apercu-bande", style: `height:${((1920 - camH) / 1920) * 100}%` }, morceau(x.cadre, x.jeu, 1080 / (1920 - camH))));
    } else if (x.mise === "jeu") {
      st = 1440;
      boite.append(el("div", { class: "at-apercu-flou", style: `background-image:url("${lienSur(x.cadre)}")` }),
        el("div", { class: "at-apercu-bande milieu", style: `height:${(608 / 1920) * 100}%;top:${((1920 - 608) / 2 / 1920) * 100}%` }, morceau(x.cadre, x.jeu, 1080 / 608)));
    } else {
      boite.append(el("div", { class: "at-apercu-bande", style: "height:100%" }, morceau(x.cadre, x.vertical, 1080 / 1920)));
    }
    if (x.style !== "aucun") boite.append(el("span", { class: `at-apercu-st ${x.style}`, style: `top:${(st / 1920) * 100}%`, text: x.style === "barhaw" ? "LES SOUS-TITRES" : "Les sous-titres" }));
    boite.append(el("span", { class: "at-apercu-credit", text: `twitch: ${x.chaine}` }));
    return boite;
  }
  function etatEdition(k) {
    const cam = k.cam || k.camChaine || { x: 0.68, y: 0.6, l: 0.3, h: 0.38 };
    return {
      id: k.id, titreLive: k.titreLive || "", nomChaine: k.nomChaine || k.chaine, chaine: k.chaine, video: k.video || "", image: k.image || "", etat: k.etat, avance: k.avance || 0, etape: k.etape || "", note: k.note || "",
      mots: (k.mots || []).map((m) => m.texte), accroche: k.accroche || "", titre: k.titre || "",
      debut: k.debut, fin: k.fin, dureeLive: k.dureeLive || 0, debut0: k.debut, fin0: k.fin,
      mise: k.mise, style: k.style, zoom: Boolean(k.zoom), blancs: Boolean(k.blancs), cadre: k.cadre || "", modifications: k.modifications ?? 0,
      cam: { ...cam }, jeu: { ...(k.jeu || k.jeuChaine || { x: 0, y: 0, l: 1, h: 1 }) }, vertical: { ...(k.vertical || VERTICAL_DEFAUT) },
      camChaine: k.camChaine || null, jeuChaine: k.jeuChaine || null, propres: { cam: Boolean(k.cam), jeu: Boolean(k.jeu), vertical: Boolean(k.vertical) },
      touche: {}, remettre: false,
      // le son : la musique et les bruitages du clip (proposés par l'IA ou choisis), à changer avec la bibliothèque
      videoSon: k.videoSon || "", duree: Number(k.duree) || 0, aSon: k.aSon !== false, sonPar: k.son?.par || "",
      son: {
        musique: k.son?.musique ? { ...k.son.musique, volume: nomVolume(k.son.musique.volume) } : null,
        bruitages: (k.son?.bruitages || []).map((b) => ({ ...b, volume: nomVolume(b.volume) })),
      },
      sonMode: null, choisirMusique: false, cherche: "",
      // le hook : dans le clip sans le hook (0 = le début du clip) ; hookFait = sa durée devant le clip
      hook: k.hook ? { debut: k.hook.debut, fin: k.hook.fin, texte: k.hook.texte || "", pourquoi: k.hook.pourquoi || "", par: k.hook.par || "" } : null,
      hookFait: Number(k.hookFait) || 0, dureeClip: Number(k.dureeClip) || Number(k.duree) || 0, hookPossible: k.hookPossible !== false, hookConnu: "hookPossible" in k, hookMode: null,
    };
  }
  async function pageEdition(id) {
    document.body.classList.add("at-mode-edition");
    const page = $("at-edition");
    page.hidden = false;
    const boite = $("at-edition-contenu");
    const d = await appeler("clip", { clip: id });
    if (d.erreur === "connexion") return vider(boite, el("div", { class: "carte" }, el("p", { text: "Connecte-toi avec Discord pour éditer tes clips." }), el("div", { class: "fm-actions" }, el("a", { class: "btn btn-plein", href: "/api/auth/login?retour=clips", text: "Se connecter avec Discord" }))));
    if (d.erreur) return vider(boite, message(d.texte || "Ce clip est introuvable.", true));
    let x = etatEdition(d.clip);
    let attente = null;
    const versionsEdition = {};
    // la bibliothèque de sons (la soundboard et les musiques)
    const bib = await appeler("sons");
    const biblio = { bruitages: bib.bruitages || [], musiques: bib.musiques || [], absente: Boolean(bib.erreur || bib.absente) };
    const ecran = el("div", { class: "at-edition-ecrans" });
    const reglages = el("div", { class: "at-edition-reglages" });
    const barre = el("div", { class: "at-edition-barre" });
    const rendreEcrans = () => vider(ecran,
      el("figure", {}, apercuCadrage(x), el("figcaption", { text: "Aperçu du cadrage" })),
      el("figure", {}, ...(() => {
        if (!lienSur(x.video)) { x.videoEl = null; return [el("div", { class: "at-attente" }, "Le clip arrive…"), el("figcaption", { text: "Le clip actuel" })]; }
        const l = lecteurClip(x, versionsEdition);
        l.video.preload = "metadata";
        x.videoEl = l.video;
        return [l.video, l.bascule || el("figcaption", { text: "Le clip actuel" })];
      })()));
    const radio = (nom, valeurs) => el("div", { class: `at-choix${valeurs.length === 2 ? " deux" : ""}` }, valeurs.map(([v, texte]) => el("label", {},
      el("input", { type: "radio", name: `ed-${nom}`, value: v, checked: x[nom] === v, onchange: () => { x[nom] = v; if (nom === "mise") rendreReglages(); rendreEcrans(); } }),
      el("span", { text: texte }))));
    const max = () => x.dureeLive || 1e9;
    const borner = () => { x.debut = Math.max(0, Math.min(x.debut, max() - 5)); x.fin = Math.max(x.debut + 5, Math.min(x.fin, max(), x.debut + 180)); };
    const pas = (champ, valeurs) => el("div", { class: "at-pas" }, valeurs.map((v) => el("button", { type: "button", "aria-label": `${champ === "debut" ? "Début" : "Fin"} ${v > 0 ? "+" : ""}${v} s`, text: `${v > 0 ? "+" : "−"}${Math.abs(v)}`, onclick: () => { x[champ] = Math.round((x[champ] + v) * 10) / 10; borner(); rendreReglages(); } })));
    const zones = () => {
      const t = (cle) => () => { x.touche[cle] = true; x.remettre = false; rendreEcrans(); };
      if (x.mise === "cam-jeu") return [{ nom: "CAM", couleur: "#ff5aae", z: x.cam, quand: t("cam") }, { nom: "JEU", couleur: "#b07bff", z: x.jeu, quand: t("jeu") }];
      if (x.mise === "jeu") return [{ nom: "JEU", couleur: "#b07bff", z: x.jeu, quand: t("jeu") }];
      return [{ nom: "9:16", couleur: "#ffe14d", z: x.vertical, ratio: 0.3164, quand: t("vertical") }];
    };
    const aideCadre = { "cam-jeu": "Glisse le cadre rose sur la cam et le violet sur le jeu ; tire le rond pour agrandir. L'aperçu suit.", jeu: "Le cadre violet est la partie du jeu montrée au milieu, sur le fond flou.", centre: "Le cadre jaune est ce qui reste dans le clip vertical." };
    const remettre = () => {
      x.remettre = true; x.touche = {};
      x.cam = { ...(x.camChaine || { x: 0.68, y: 0.6, l: 0.3, h: 0.38 }) }; x.jeu = { ...(x.jeuChaine || { x: 0, y: 0, l: 1, h: 1 }) }; x.vertical = { ...VERTICAL_DEFAUT };
      rendreReglages(); rendreEcrans();
    };
    const rendreReglages = () => vider(reglages,
      el("section", { class: "carte at-edition-bloc" },
        el("h3", { text: "Couper" }),
        el("div", { class: "at-edition-temps" },
          el("div", { class: "at-champ" }, el("span", { text: "Début" }), el("div", { class: "at-temps" }, pas("debut", [-5, -1]), el("output", { text: temps(x.debut) }), pas("debut", [1, 5]))),
          el("div", { class: "at-champ" }, el("span", { text: "Fin" }), el("div", { class: "at-temps" }, pas("fin", [-5, -1]), el("output", { text: temps(x.fin) }), pas("fin", [1, 5])))),
        el("p", { class: "at-aide", text: `Durée : ${duree(x.fin - x.debut)}${x.debut !== x.debut0 || x.fin !== x.fin0 ? " · la coupe sera faite à la seconde près (le hook sera rechoisi)" : ""}` })),
      blocHook(),
      el("section", { class: "carte at-edition-bloc" },
        el("h3", { text: "Recadrer" }),
        radio("mise", [["cam-jeu", "Cam en haut, jeu en bas"], ["jeu", "Jeu en grand, fond flou"], ["centre", "Recadré en vertical"]]),
        cadreur(x.cadre, zones(), "L'image de ce clip n'est plus là. Elle revient la prochaine fois que le clip est refait."),
        el("p", { class: "at-aide", text: aideCadre[x.mise] || "" }),
        el("div", { class: "fm-actions" }, el("button", { type: "button", class: "btn btn-contour btn-petit", text: "Revenir au cadrage de la chaîne", onclick: remettre }))),
      el("section", { class: "carte at-edition-bloc" },
        el("h3", { text: "Sous-titres" }),
        radio("style", [["barhaw", "D.A. Barhaw"], ["simple", "Simple"], ["aucun", "Aucun"]]),
        x.mots.length ? el("div", { class: "at-mots" }, x.mots.map((m, i) => el("input", { type: "text", value: m, maxlength: 40, style: `--n:${Math.max(2, m.length)}`, "aria-label": `Mot ${i + 1}`, oninput: (e) => { x.mots[i] = e.target.value; e.target.style.setProperty("--n", Math.max(2, e.target.value.length)); } })))
          : el("p", { class: "at-aide", text: "Pas de mots sur ce clip pour l'instant." }),
        el("p", { class: "at-aide", text: "Clique sur un mot pour le corriger : le minutage reste le même." })),
      el("section", { class: "carte at-edition-bloc" },
        el("h3", { text: "Textes" }),
        el("label", { class: "at-champ" }, el("span", { text: "Accroche des 3 premières secondes" }), el("input", { class: "at-texte", type: "text", maxlength: 40, value: x.accroche, oninput: (e) => { x.accroche = e.target.value; } })),
        el("label", { class: "at-champ" }, el("span", { text: "Titre" }), el("input", { class: "at-texte", type: "text", maxlength: 90, value: x.titre, oninput: (e) => { x.titre = e.target.value; } }))),
      blocSon(),
      el("section", { class: "carte at-edition-bloc" },
        el("h3", { text: "Montage" }),
        el("div", { class: "at-cases" },
          el("label", { class: "at-case" }, el("input", { type: "checkbox", checked: x.zoom, onchange: (e) => { x.zoom = e.target.checked; } }), el("span", {}, el("strong", { text: "Zooms sur les cris" }), el("small", { text: "Un zoom sec sur la cam (ou le jeu) aux moments les plus forts." }))),
          el("label", { class: "at-case" }, el("input", { type: "checkbox", checked: x.blancs, onchange: (e) => { x.blancs = e.target.checked; } }), el("span", {}, el("strong", { text: "Couper les blancs et les « euh »" }), el("small", { text: "Les « euh », les bégaiements et les silences sont enlevés dans tout le clip, comme dans un montage. Les sous-titres suivent." }))))));
    // ---------- le hook : le moment le plus fort, montré au tout début ----------
    const hookChange = (mode = "manuel") => { x.hookMode = mode; rendreReglages(); };
    function blocHook() {
      if (!x.hookConnu) return null; // un bot d'avant la 1.56.0 : pas de hook
      const h = x.hook;
      const bornes = () => {
        h.debut = Math.max(2.5, Math.min(h.debut, x.dureeClip - 1.5));
        h.fin = Math.max(h.debut + 1, Math.min(h.fin, h.debut + 5, x.dureeClip - 0.5));
      };
      const pasHook = (champ, v) => el("button", { type: "button", "aria-label": `${champ === "debut" ? "Début" : "Fin"} du hook ${v > 0 ? "+" : ""}${v} s`, text: v > 0 ? "+" : "−", onclick: () => { h[champ] = Math.round((h[champ] + v) * 10) / 10; bornes(); h.texte = ""; hookChange(); } });
      const etatHook = x.hookMode === "auto" ? "🧠 L'IA va rechoisir le hook quand tu refais le clip."
        : x.hookMode === "aucun" ? "Pas de hook : le clip commencera directement."
        : h ? `Le clip commence par ce moment${x.hookFait ? ` (${duree(x.hookFait)})` : ""}, avec un flash, puis il repart du début.` : "Pas de hook sur ce clip.";
      const actions = [];
      if (h && x.hookMode !== "aucun") {
        actions.push(el("button", { type: "button", class: "btn btn-contour btn-petit", text: "▶ Revoir le hook", onclick: () => { if (x.videoEl && x.hookFait) { x.videoEl.currentTime = 0; x.videoEl.play().catch(() => {}); } } }),
          el("button", { type: "button", class: "btn btn-contour btn-petit", text: "Enlever le hook", onclick: () => { x.hook = null; hookChange("aucun"); } }));
      } else {
        actions.push(el("button", { type: "button", class: "btn btn-contour btn-petit", text: "Hook à partir de la vidéo", title: "Mets la vidéo du clip actuel au début du moment voulu, puis clique ici", onclick: () => {
          const t = Math.round(((x.videoEl?.currentTime || 0) - x.hookFait) * 10) / 10;
          x.hook = { debut: t, fin: t + 3, texte: "", pourquoi: "", par: "clippeur" };
          const hh = x.hook;
          hh.debut = Math.max(2.5, Math.min(hh.debut, x.dureeClip - 1.5)); hh.fin = Math.min(hh.debut + 3, x.dureeClip - 0.5);
          hookChange();
        } }));
      }
      actions.push(el("button", { type: "button", class: "btn btn-contour btn-petit", text: "🧠 L'IA choisit", onclick: () => hookChange("auto") }));
      return el("section", { class: "carte at-edition-bloc at-hook" },
        el("h3", { text: "Hook" }),
        el("p", { class: "at-aide", text: etatHook }),
        h && x.hookMode !== "aucun" ? el("div", { class: "at-hook-moment" },
          h.texte ? el("p", { class: "at-hook-texte", text: `« ${h.texte} »` }) : null,
          h.pourquoi && h.par === "ia" ? el("p", { class: "at-aide", text: `🧠 ${h.pourquoi}` }) : null,
          el("div", { class: "at-edition-temps" },
            el("div", { class: "at-champ" }, el("span", { text: "Début du hook (dans le clip)" }), el("div", { class: "at-temps" }, el("div", { class: "at-pas" }, pasHook("debut", -0.5)), el("output", { text: secondes(h.debut) }), el("div", { class: "at-pas" }, pasHook("debut", 0.5)))),
            el("div", { class: "at-champ" }, el("span", { text: "Fin du hook" }), el("div", { class: "at-temps" }, el("div", { class: "at-pas" }, pasHook("fin", -0.5)), el("output", { text: secondes(h.fin) }), el("div", { class: "at-pas" }, pasHook("fin", 0.5))))),
          el("p", { class: "at-aide", text: `Le hook dure ${duree(h.fin - h.debut)}.` })) : null,
        el("div", { class: "fm-actions" }, actions),
        x.hookPossible ? null : el("p", { class: "at-aide", text: "Ce clip date d'avant le hook : le changer refait le clip en entier." }));
    }
    // ---------- le son : la musique, les bruitages placés, la soundboard ----------
    const sonChange = (mode = "manuel") => { x.sonMode = mode; rendreReglages(); };
    const boutonEcoute = (son) => el("button", { type: "button", class: "at-ecoute", "aria-label": `Écouter ${son.nom}`, text: "▶", onclick: (e) => ecouter(son.ecoute, e.currentTarget) });
    const choixVolume = (son) => el("select", { class: "at-volume", "aria-label": `Volume de ${son.nom}`, onchange: (e) => { son.volume = e.target.value; x.sonMode = "manuel"; } },
      [["doux", "Doux"], ["normal", "Normal"], ["fort", "Fort"]].map(([v, t]) => el("option", { value: v, selected: son.volume === v, text: t })));
    const secondes = (t) => `${Math.floor(t / 60)}:${(t % 60).toFixed(1).padStart(4, "0")}`;
    const board = el("div", { class: "at-board" });
    const rendreBoard = () => {
      const q = x.cherche.trim().toLowerCase();
      const trouves = biblio.bruitages.filter((b) => !q || b.nom.toLowerCase().includes(q));
      vider(board, trouves.slice(0, 160).map((b) => el("div", { class: "at-tuile" },
        el("button", { type: "button", class: "at-tuile-son", title: `Écouter (${Math.round(b.duree * 10) / 10} s)`, text: b.nom, onclick: (e) => ecouter(b.ecoute, e.currentTarget) }),
        el("button", { type: "button", class: "at-tuile-plus", "aria-label": `Ajouter ${b.nom} au moment de la vidéo`, text: "＋", onclick: () => {
          // la vidéo commence par le hook : on retire sa durée pour placer le son dans le clip
          const t = Math.max(0, Math.min(Math.max(0, x.dureeClip - 0.3), Math.round(((x.videoEl?.currentTime || 0) - x.hookFait) * 10) / 10));
          x.son.bruitages.push({ ...b, t, volume: "normal" });
          x.son.bruitages.sort((a, c) => a.t - c.t);
          sonChange();
        } }))),
      trouves.length ? null : el("p", { class: "at-aide", text: "Aucun son ne correspond." }));
    };
    function blocSon() {
      if (biblio.absente) return null;
      const bloc = el("section", { class: "carte at-edition-bloc at-son" }, el("h3", { text: "Son" }));
      if (!x.aSon) return vider(bloc, el("h3", { text: "Son" }), el("p", { class: "at-aide", text: "Ce clip n'a pas de son : pas de musique ni de bruitages possibles." }));
      if (!biblio.bruitages.length && !biblio.musiques.length) return vider(bloc, el("h3", { text: "Son" }), el("p", { class: "at-aide", text: "La bibliothèque de sons est vide : Liliano doit d'abord y mettre ses bruitages et ses musiques." }));
      const etatSon = x.sonMode === "auto" ? "🧠 L'IA va reproposer une musique et des bruitages quand tu refais le clip."
        : x.sonMode === "aucun" ? "Pas de musique ni de bruitages : le clip sortira seulement sans son ajouté."
        : !x.sonMode && x.sonPar === "ia" ? "🧠 Proposé par l'IA. Change ce que tu veux : le clip existe toujours aussi sans son ajouté."
        : "Le clip existe toujours aussi sans son ajouté. Changer seulement le son est rapide et ne compte pas dans les modifications.";
      const m = x.son.musique;
      rendreBoard();
      // append() écrirait « null » : seulement les vrais éléments
      const ajouter = (...enfants) => bloc.append(...enfants.filter(Boolean));
      ajouter(
        el("p", { class: "at-aide", text: etatSon }),
        el("h4", { text: "Musique" }),
        el("div", { class: "at-son-ligne" },
          m ? boutonEcoute(m) : null,
          el("span", { class: `at-son-nom${m ? "" : " vide"}`, text: m ? m.nom : "Pas de musique" }),
          m ? choixVolume(m) : null,
          el("button", { type: "button", class: "btn btn-contour btn-petit", "aria-expanded": String(x.choisirMusique), text: x.choisirMusique ? "Fermer" : "Changer", onclick: () => { x.choisirMusique = !x.choisirMusique; rendreReglages(); } }),
          m ? el("button", { type: "button", class: "btn btn-contour btn-petit", text: "Enlever", onclick: () => { x.son.musique = null; sonChange(); } }) : null),
        x.choisirMusique ? el("ul", { class: "at-musiques" }, biblio.musiques.map((mu) => el("li", { class: m?.id === mu.id ? "choisie" : null },
          boutonEcoute(mu),
          el("span", { class: "at-son-nom", text: mu.nom }),
          el("small", { text: duree(mu.duree) }),
          el("button", { type: "button", class: "btn btn-plein btn-petit", text: m?.id === mu.id ? "Choisie" : "Choisir", onclick: () => { x.son.musique = { ...mu, volume: m?.volume || "normal" }; x.choisirMusique = false; sonChange(); } })))) : null,
        el("h4", { text: `Bruitages placés (${x.son.bruitages.length})` }),
        x.son.bruitages.length ? el("ul", { class: "at-fx" }, x.son.bruitages.map((b, i) => el("li", {},
          el("div", { class: "at-pas" },
            el("button", { type: "button", "aria-label": `${b.nom} : 0,5 s plus tôt`, text: "−", onclick: () => { b.t = Math.max(0, Math.round((b.t - 0.5) * 10) / 10); x.son.bruitages.sort((a, c) => a.t - c.t); sonChange(); } }),
            el("output", { text: secondes(b.t + x.hookFait) }),
            el("button", { type: "button", "aria-label": `${b.nom} : 0,5 s plus tard`, text: "+", onclick: () => { b.t = Math.min(Math.max(0, x.dureeClip - 0.3), Math.round((b.t + 0.5) * 10) / 10); x.son.bruitages.sort((a, c) => a.t - c.t); sonChange(); } })),
          boutonEcoute(b),
          el("span", { class: "at-son-nom", text: b.nom }),
          choixVolume(b),
          el("button", { type: "button", class: "at-enlever", "aria-label": `Enlever ${b.nom}`, text: "✕", onclick: () => { x.son.bruitages.splice(i, 1); sonChange(); } }))))
          : el("p", { class: "at-aide", text: "Aucun bruitage pour l'instant." }),
        el("h4", { text: "Soundboard" }),
        el("p", { class: "at-aide", text: "Mets la vidéo du clip actuel au bon moment (en pause), puis clique ＋ sur un son pour l'ajouter là. Clique sur un nom pour l'écouter." }),
        el("input", { class: "at-texte", type: "search", placeholder: `Chercher parmi ${biblio.bruitages.length} sons…`, value: x.cherche, oninput: (e) => { x.cherche = e.target.value; rendreBoard(); } }),
        board,
        el("div", { class: "fm-actions" },
          el("button", { type: "button", class: "btn btn-contour btn-petit", text: "🧠 Laisser l'IA reproposer", onclick: () => sonChange("auto") }),
          el("button", { type: "button", class: "btn btn-contour btn-petit", text: "Sans son ajouté", onclick: () => { x.son = { musique: null, bruitages: [] }; sonChange("aucun"); } })));
      return bloc;
    }
    const rendreBarre = (texte = "", erreur = false) => {
      const enCours = x.etat === "file" || x.etat === "en cours";
      vider(barre,
        el("div", { class: "at-edition-etat" },
          enCours ? el("span", { text: x.etat === "file" ? "Dans la file du bot…" : `${x.etape || "Le bot refait le clip"}… ${x.avance} %` })
            : el("span", { text: x.modifications > 0 ? `${x.modifications} modification${x.modifications > 1 ? "s" : ""} possible${x.modifications > 1 ? "s" : ""} pour ce clip (le son seul ne compte pas)` : "Plus de modification possible, sauf le son." }),
          enCours ? el("div", { class: "at-barre" }, el("i", { style: `width:${x.avance}%` })) : null,
          texte ? message(texte, erreur) : x.note && !enCours ? message(x.note) : null),
        el("div", { class: "fm-actions" },
          el("a", { class: "btn btn-contour btn-petit", href: "/clips#at-t-mes", text: "← Tes clips" }),
          el("button", { type: "button", class: "btn btn-plein", text: "Refaire le clip", "aria-disabled": enCours ? "true" : null, onclick: refaire })));
    };
    async function refaire() {
      if (x.etat === "file" || x.etat === "en cours") return;
      const envoi = { clip: x.id, mots: x.mots, accroche: x.accroche, titre: x.titre, mise: x.mise, style: x.style, zoom: x.zoom, blancs: x.blancs };
      if (x.debut !== x.debut0 || x.fin !== x.fin0) Object.assign(envoi, { debut: x.debut, fin: x.fin });
      if (x.remettre) Object.assign(envoi, { cam: null, jeu: null, vertical: null });
      for (const k of ["cam", "jeu", "vertical"]) if (x.touche[k]) envoi[k] = x[k];
      if (x.hookMode === "auto") envoi.hook = "auto";
      else if (x.hookMode === "aucun") envoi.hook = null;
      else if (x.hookMode === "manuel" && x.hook) envoi.hook = { debut: x.hook.debut, fin: x.hook.fin };
      if (x.sonMode === "auto") envoi.son = "auto";
      else if (x.sonMode === "aucun") envoi.son = null;
      else if (x.sonMode === "manuel") envoi.son = { musique: x.son.musique ? { id: x.son.musique.id, volume: x.son.musique.volume } : null, bruitages: x.son.bruitages.map((b) => ({ id: b.id, t: b.t, volume: b.volume })) };
      const r = await appeler("corriger", envoi);
      if (r.erreur) return rendreBarre(r.texte || "Le clip n'a pas pu être refait.", true);
      x.etat = r.clip.etat; x.avance = 0;
      rendreBarre();
      suivre();
    }
    function suivre() {
      clearTimeout(attente);
      attente = setTimeout(async () => {
        const r = await appeler("clip", { clip: x.id });
        if (r.erreur) { attente = null; return rendreBarre(r.texte, true); }
        if (r.clip.etat === "file" || r.clip.etat === "en cours") { Object.assign(x, { etat: r.clip.etat, avance: r.clip.avance || 0, etape: r.clip.etape || "" }); rendreBarre(); return suivre(); }
        // refait : la page repart du nouveau clip
        x = etatEdition(r.clip);
        rendreEcrans(); rendreReglages();
        rendreBarre(r.clip.note ? "" : "C'est refait ✓ Regarde le clip actuel.");
      }, document.hidden ? 8000 : 2500);
    }
    vider($("at-edition-titre"), x.titre || x.titreLive || "Clip");
    $("at-edition-sous").textContent = `${x.nomChaine} · ${temps(x.debut0)} → ${temps(x.fin0)}`;
    rendreEcrans(); rendreReglages(); rendreBarre();
    vider(boite, el("div", { class: "at-edition-grille" }, el("div", { class: "at-edition-gauche" }, ecran), reglages), barre);
    if (x.etat === "file" || x.etat === "en cours") suivre();
  }
  function alerteClip(id, texte) { const a = $(`clip-${id}`); if (a) a.append(message(texte || "Ça n'a pas marché.", true)); }
  function remplacerClip(c) { const i = etat.clips.findIndex((x) => x.id === c.id); if (i >= 0) etat.clips[i] = c; else etat.clips.unshift(c); rendreMes(); }
  async function supprimer(c) {
    const d = await appeler("supprimer", { clip: c.id });
    if (d.erreur) return alerteClip(c.id, d.texte);
    etat.clips = etat.clips.filter((x) => x.id !== c.id);
    rendreMes();
  }

  // ---------- ce qui avance tout seul : l'analyse, les clips ----------
  function sonder() {
    clearTimeout(etat.sonde);
    const attenteAnalyse = etat.analyse && (etat.analyse.etat === "file" || etat.analyse.etat === "en cours");
    const attenteClips = etat.clips.some((c) => c.etat === "file" || c.etat === "en cours");
    if (!attenteAnalyse && !attenteClips) return;
    etat.sonde = setTimeout(async () => {
      if (attenteAnalyse) {
        const d = await appeler("analyse", { vod: etat.vod });
        if (d.analyse) { etat.analyse = d.analyse; rendreMoments(); if (d.analyse.etat === "pret") chargerLives(); }
      }
      if (attenteClips) {
        const d = await appeler("moi");
        if (!d.erreur) { etat.moi = d; const ouverts = etat.clips.filter((c) => etat.ouverts.has(c.id)).map((c) => c.id); etat.clips = d.clips || []; ouverts.forEach((id) => etat.ouverts.add(id)); rendreMes(); }
      }
      sonder();
    }, document.hidden ? 10_000 : 3000);
  }

  // ---------- la partie de Liliano ----------
  async function chargerAdmin() {
    const d = await appeler("admin");
    if (d.erreur) return;
    etat.admin = d;
    $("at-admin").hidden = false;
    rendreAdmin();
  }
  function rendreAdmin() {
    const d = etat.admin;
    const recherche = el("div", { class: "at-gens-resultats" });
    const chercher = async (texte) => {
      if (texte.trim().length < 2) return vider(recherche);
      const r = await appeler("chercher", { texte });
      vider(recherche, el("ul", { class: "at-gens" }, (r.membres || []).map((m) => el("li", {},
        lienSur(m.avatar) ? el("img", { src: lienSur(m.avatar), alt: "" }) : el("span", { class: "at-initiale", "aria-hidden": "true", text: (m.nom || "?")[0].toUpperCase() }),
        el("span", { text: m.nom }),
        m.certifie ? el("span", { class: "at-pastille ok", text: "Certifié" })
          : el("button", { type: "button", class: "btn btn-plein btn-petit", text: "Certifier", onclick: async () => { const x = await appeler("certifier", { qui: m.id, nomQui: m.nom }); if (!x.erreur) { etat.admin = x; rendreAdmin(); } } })))));
    };
    let minuteur = null;
    const carteCertif = el("div", { class: "carte" },
      el("h3", { text: "Les clippeurs certifiés" }),
      d.clippeurs.length ? el("ul", { class: "at-gens" }, d.clippeurs.map((c) => el("li", {},
        el("span", { class: "at-initiale", "aria-hidden": "true", text: (c.nom || "?")[0].toUpperCase() }),
        el("span", {}, c.nom || c.id, el("small", { text: `certifié ${ilYa(c.depuis)} · ${c.clips} clip${c.clips > 1 ? "s" : ""} · ${c.aujourdhui} aujourd'hui` })),
        el("button", { type: "button", class: "btn btn-contour btn-petit", text: "Retirer", onclick: async () => { const x = await appeler("decertifier", { qui: c.id }); if (!x.erreur) { etat.admin = x; rendreAdmin(); } } }))))
        : el("p", { class: "at-aide", text: "Personne pour l'instant. Cherche un membre du Discord pour le certifier : il reçoit un message privé avec le lien de l'atelier." }),
      el("label", { class: "at-champ" }, el("span", { text: "Certifier un membre du Discord" }),
        el("input", { class: "at-texte", type: "search", placeholder: "Son pseudo…", oninput: (e) => { clearTimeout(minuteur); minuteur = setTimeout(() => chercher(e.target.value), 350); } })),
      recherche);

    const ajout = el("input", { class: "at-texte", type: "text", placeholder: "Pseudo Twitch d'un pote (ex. veyzo_off)" });
    const carteChaines = el("div", { class: "carte" },
      el("h3", { text: "Les chaînes qu'on peut clipper" }),
      el("ul", { class: "at-gens chaines" }, d.chaines.map((c) => el("li", {},
        el("span", { class: "at-initiale", "aria-hidden": "true", text: (c.nom || "?")[0].toUpperCase() }),
        el("span", {}, c.nom, el("small", { text: `${c.toi ? "ta chaîne" : "un pote"} · ${c.cam ? "cam placée" : "cam pas encore placée"}` })),
        el("span", { class: "fm-actions" },
          el("button", { type: "button", class: "btn btn-contour btn-petit", text: "Placer la cam", onclick: () => { etat.camOuverte = etat.camOuverte === c.login ? null : c.login; rendreAdmin(); } }),
          c.toi ? null : el("button", { type: "button", class: "btn btn-contour btn-petit", text: "Retirer", onclick: async () => { const x = await appeler("chaine-retirer", { login: c.login }); if (!x.erreur) { etat.admin = x; rendreAdmin(); } } }))))),
      etat.camOuverte ? editeurCam(d.chaines.find((c) => c.login === etat.camOuverte)) : null,
      el("div", { class: "at-ligne" }, ajout, el("button", { type: "button", class: "btn btn-plein btn-petit", text: "Ajouter", onclick: async () => {
        const x = await appeler("chaine-ajouter", { login: ajout.value });
        if (x.erreur) return carteChaines.append(message(x.texte, true));
        etat.admin = x; rendreAdmin();
      } })),
      el("p", { class: "at-aide", text: "Ajoute seulement les potes qui ont dit oui pour être clippés." }));

    const parJour = el("input", { class: "at-texte", type: "number", min: 1, max: 100, value: d.parJour, style: "max-width:110px" });
    const auto = d.auto || { analyse: true, clips: 5 };
    const autoAnalyse = el("input", { type: "checkbox", checked: auto.analyse !== false });
    const autoClips = el("input", { class: "at-texte", type: "number", min: 0, max: 10, value: auto.clips ?? 5, style: "width:90px;flex:none" });
    const m = d.moteur || {};
    const carteReglages = el("div", { class: "carte" },
      el("h3", { text: "Réglages et file d'attente" }),
      el("label", { class: "at-champ" }, el("span", { text: "Clips par jour pour chaque clippeur (toi : sans limite)" }),
        el("div", { class: "at-ligne" }, parJour, el("button", { type: "button", class: "btn btn-plein btn-petit", text: "Enregistrer", onclick: async () => { const x = await appeler("reglages", { parJour: Math.round(Number(parJour.value)) }); if (!x.erreur) { etat.admin = x; rendreAdmin(); } } }))),
      el("label", { class: "at-case" }, autoAnalyse,
        el("span", {}, el("strong", { text: "Analyser mes lives tout seul" }), el("small", { text: "Dès qu'un de tes lives est fini, le bot l'analyse (il regarde toutes les 5 min) : tes moments sont prêts sans rien faire. Les lives de tes potes sont analysés seulement quand quelqu'un clique sur « Analyser »." }))),
      el("label", { class: "at-champ" }, el("span", { text: "Après chacun de tes lives, tes meilleurs moments montés tout seuls (0 pour arrêter)" }),
        el("div", { class: "at-ligne" }, autoClips, el("span", { class: "at-aide", text: "clips, puis un message privé quand ils sont prêts" }))),
      el("div", { class: "fm-actions" }, el("button", { type: "button", class: "btn btn-plein btn-petit", text: "Enregistrer le tout automatique", onclick: async () => { const x = await appeler("reglages", { autoAnalyse: autoAnalyse.checked, autoClips: Math.max(0, Math.min(10, Math.round(Number(autoClips.value) || 0))) }); if (!x.erreur) { etat.admin = x; rendreAdmin(); } } })),
      el("div", { class: "at-etat" },
        el("span", { class: `at-pastille ${m.sousTitres ? "ok" : "attention"}`, text: m.sousTitres ? `✓ Sous-titres (${m.modele})` : "Sous-titres : lance installer-clips.sh" }),
        el("span", { class: `at-pastille ${m.telechargements ? "ok" : "attention"}`, text: m.telechargements ? "✓ Adresse sécurisée" : "Adresse sécurisée : lance installer-mer.sh" }),
        el("span", { class: `at-pastille ${m.ia ? "ok" : ""}`, text: m.ia ? "✓ Titres par l'IA" : "Titres : sans IA" }),
        el("span", { class: `at-pastille ${m.iaMoments ? "ok" : ""}`, text: !m.iaMoments ? "L'IA n'écoute pas les moments (CLE_IA et sous-titres)"
          : m.iaVoit ? (m.iaEcoute ? "✓ L'IA écoute, regarde et coupe les moments" : "✓ L'IA regarde et coupe les moments (sans sous-titres, elle n'écoute pas)")
          : "✓ L'IA écoute les moments" })),
      d.file.length ? el("ol", { class: "at-file" }, d.file.map((j) => el("li", { text: `${j.enCours ? "▶" : "⏳"} ${j.type === "analyse" ? "Analyse" : "Clip"} · ${j.quoi}${j.enCours ? ` · ${j.avance} %` : ""}` })))
        : el("p", { class: "at-aide", text: "Rien dans la file d'attente." }));
    const so = d.sons;
    const carteSons = so ? el("div", { class: "carte" },
      el("h3", { text: "La bibliothèque de sons" }),
      el("p", { text: `${so.bruitage} bruitage${so.bruitage > 1 ? "s" : ""} et ${so.musique} musique${so.musique > 1 ? "s" : ""}${so.range ? ` · rangée ${ilYa(so.range)}` : ""}${so.enCours ? " · rangement en cours…" : ""}` }),
      el("p", { class: "at-aide", text: "Le bot s'en sert pour proposer la musique et les bruitages de chaque clip, et la soundboard de l'édition les montre tous. Tes sons vont sur le VPS dans bibliotheque/bruitages et bibliotheque/musiques (sous-dossiers acceptés)." }),
      el("div", { class: "fm-actions" }, el("button", { type: "button", class: "btn btn-plein btn-petit", text: "Ranger la bibliothèque", onclick: async () => { const x = await appeler("sons-ranger"); if (!x.erreur) { etat.admin = x; rendreAdmin(); setTimeout(chargerAdmin, 15000); } } })))
      : null;
    vider($("at-admin-contenu"), carteCertif, carteChaines, carteReglages, carteSons);
  }
  // la cam d'une chaîne : un cadre à glisser sur une image de son dernier live
  // des cadres à glisser sur une image du live (16:9) : glisser pour bouger, tirer le rond pour agrandir.
  // zones : [{ nom, couleur, z: { x, y, l, h } (de 0 à 1, modifié sur place), ratio (l / h, pour garder la forme), quand }]
  function cadreur(image, zones, vide) {
    const fond = el("div", { class: "at-cadre", style: lienSur(image) ? `background-image:url("${lienSur(image)}")` : "" });
    if (!lienSur(image)) { fond.append(el("div", { class: "at-cadre-vide", text: vide })); return fond; }
    for (const zn of zones) {
      const z = zn.z;
      const zone = el("div", { class: `at-zone${zones.length > 1 ? " plusieurs" : ""}`, "data-nom": zn.nom, style: `--c:${zn.couleur}` }, el("span", { class: "at-poignee", "aria-hidden": "true" }));
      const placer = () => Object.assign(zone.style, { left: `${z.x * 100}%`, top: `${z.y * 100}%`, width: `${z.l * 100}%`, height: `${z.h * 100}%` });
      placer();
      fond.append(zone);
      let geste = null;
      zone.addEventListener("pointerdown", (e) => {
        geste = { mode: e.target.classList.contains("at-poignee") ? "taille" : "bouger", x: e.clientX, y: e.clientY, depart: { ...z }, r: fond.getBoundingClientRect() };
        zone.setPointerCapture(e.pointerId);
        zone.classList.add("actif");
        document.documentElement.classList.add("at-glisse"); // pas de texte sélectionné en glissant à la souris
        e.preventDefault();
      });
      zone.addEventListener("mousedown", (e) => e.preventDefault());
      zone.addEventListener("pointermove", (e) => {
        if (!geste) return;
        const dx = (e.clientX - geste.x) / geste.r.width, dy = (e.clientY - geste.y) / geste.r.height;
        if (geste.mode === "bouger") {
          z.x = Math.min(1 - z.l, Math.max(0, geste.depart.x + dx));
          z.y = Math.min(1 - z.h, Math.max(0, geste.depart.y + dy));
        } else if (zn.ratio) {
          // la forme est gardée (le cadre vertical 9:16)
          z.h = Math.min(1 - z.y, (1 - z.x) / zn.ratio, Math.max(0.15, geste.depart.h + dy));
          z.l = z.h * zn.ratio;
        } else {
          z.l = Math.min(1 - z.x, Math.max(0.08, geste.depart.l + dx));
          z.h = Math.min(1 - z.y, Math.max(0.08, geste.depart.h + dy));
        }
        placer();
        zn.quand?.();
      });
      const lacher = () => { geste = null; zone.classList.remove("actif"); document.documentElement.classList.remove("at-glisse"); };
      zone.addEventListener("pointerup", lacher);
      zone.addEventListener("pointercancel", lacher);
    }
    return fond;
  }
  // une capture du live envoyée par Liliano : refaite en JPEG 1280 × 720 (bandes noires si elle n'est pas en 16:9)
  async function imageEnJPEG(fichier) {
    const img = window.createImageBitmap ? await createImageBitmap(fichier) : await new Promise((ok, ko) => {
      const lecteur = new FileReader();
      lecteur.onload = () => { const i = new Image(); i.onload = () => ok(i); i.onerror = ko; i.src = lecteur.result; };
      lecteur.onerror = ko;
      lecteur.readAsDataURL(fichier);
    });
    const toile = document.createElement("canvas");
    toile.width = 1280; toile.height = 720;
    const ctx = toile.getContext("2d");
    ctx.fillStyle = "#000"; ctx.fillRect(0, 0, 1280, 720);
    const k = Math.min(1280 / img.width, 720 / img.height);
    ctx.drawImage(img, (1280 - img.width * k) / 2, (720 - img.height * k) / 2, img.width * k, img.height * k);
    for (const q of [0.86, 0.72, 0.6]) { const b = toile.toDataURL("image/jpeg", q).split(",")[1]; if (b.length < 1_900_000) return b; }
    return "";
  }

  function editeurCam(c) {
    if (!c) return null;
    const z = { ...(etat.camProposee?.login === c.login ? etat.camProposee.cam : c.cam || { x: 0.68, y: 0.6, l: 0.3, h: 0.38 }) };
    const fond = cadreur(c.cadre, [{ nom: "CAM", couleur: "#ff5aae", z }], "Prends une image du dernier live de la chaîne, ou envoie ta propre capture du live.");
    const info = el("div", { id: "at-cam-info" });
    return el("div", { class: "at-champ" },
      el("span", { text: `La cam de ${c.nom} : glisse le cadre sur la cam, tire le rond pour l'agrandir` }),
      fond,
      el("div", { class: "fm-actions" },
        el("label", { class: "btn btn-contour btn-petit at-fichier" }, "📷 Envoyer ta propre image",
          el("input", { type: "file", accept: "image/png,image/jpeg,image/webp", onchange: async (e) => {
            const f = e.target.files?.[0];
            if (!f) return;
            vider(info, el("p", { class: "note", text: "J'envoie ton image au bot…" }));
            let image = "";
            try { image = await imageEnJPEG(f); } catch {}
            if (!image) return vider(info, message("Cette image n'a pas pu être lue : envoie une capture en PNG ou en JPEG.", true));
            const x = await appeler("chaine-image", { login: c.login, image });
            if (x.erreur) return vider(info, message(x.texte || "L'image n'a pas pu être envoyée.", true));
            etat.admin = x; rendreAdmin();
            const apres = $("at-cam-info");
            if (apres) vider(apres, message("Ton image est en place : glisse le cadre sur la cam, puis enregistre."));
          } })),
        el("button", { type: "button", class: "btn btn-contour btn-petit", text: lienSur(c.cadre) ? "Nouvelle image" : "Prendre une image du dernier live", onclick: async (e) => {
          e.currentTarget.setAttribute("aria-disabled", "true");
          vider(info, el("p", { class: "note", text: "Le bot prend une image du live…" }));
          const x = await appeler("chaine-cadre", { login: c.login });
          if (x.erreur) return vider(info, message(x.texte, true));
          etat.admin = x; rendreAdmin();
        } }),
        el("button", { type: "button", class: "btn btn-contour btn-petit", text: "🧠 Trouver la cam", title: "L'IA regarde l'image du live et place le cadre ; tu vérifies avant d'enregistrer", onclick: async (e) => {
          e.currentTarget.setAttribute("aria-disabled", "true");
          vider(info, el("p", { class: "note", text: "L'IA regarde l'image du live…" }));
          const x = await appeler("chaine-cam-auto", { login: c.login });
          if (x.erreur) return vider(info, message(x.texte, true));
          etat.admin = x;
          etat.camProposee = x.proposition;
          rendreAdmin();
          const apres = $("at-cam-info");
          if (apres) vider(apres, message("Voilà où l'IA voit la cam. Ajuste le cadre si besoin, puis enregistre."));
        } }),
        lienSur(c.cadre) ? el("button", { type: "button", class: "btn btn-plein btn-petit", text: "Enregistrer la cam", onclick: async () => { const x = await appeler("chaine-cam", { login: c.login, cam: z }); if (x.erreur) return vider(info, message(x.texte, true)); etat.admin = x; etat.camOuverte = null; etat.camProposee = null; rendreAdmin(); chargerMoi(); } }) : null,
        c.cam ? el("button", { type: "button", class: "btn btn-contour btn-petit", text: "Pas de cam", onclick: async () => { const x = await appeler("chaine-cam", { login: c.login, cam: null }); if (!x.erreur) { etat.admin = x; rendreAdmin(); chargerMoi(); } } }) : null),
      info);
  }

  async function chargerMoi() {
    const d = await appeler("moi");
    rendreCompte(d);
    if (d.erreur) { $("at-atelier").hidden = true; return d; }
    etat.moi = d;
    etat.clips = d.clips || [];
    $("at-atelier").hidden = false;
    rendreMes();
    return d;
  }
  async function demarrer() {
    // /clips?editer=<id> : la page d'édition d'un clip
    const aEditer = new URLSearchParams(location.search).get("editer") || "";
    if (ID_CLIP.test(aEditer)) return pageEdition(aEditer);
    const d = await chargerMoi();
    if (d.erreur) return;
    chargerLives();
    if (d.chef) chargerAdmin();
    sonder();
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", demarrer);
  else demarrer();
})();
