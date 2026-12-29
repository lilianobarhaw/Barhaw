// L'atelier des clips (la page /clips) : pour les clippeurs certifiés par Liliano (et la partie admin pour lui).
// Tout passe par /api/clips (le bot, lib/atelier.js) ; les vidéos finies viennent du bot lui-même (son adresse sécurisée,
// liens signés). La page : 1. un live, 2. ses meilleurs moments (analysés une fois par le bot), 3. le réglage du clip
// (début, fin, mise en page, sous-titres, accroche), 4. ses clips (en file, en fabrication, prêts : regarder, télécharger,
// corriger). L'atelier fait le DÉRUSH : trouver les bons moments et les couper proprement, avec un hook au début. Pas de
// musique ni de bruitages : le montage se fait ailleurs.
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

  // (bot 1.67.0) LES EMOJIS DE L'ACCROCHE : jusqu'à 3, en couleur sur la vidéo. Sous la case : les plus utilisés en un clic
  // et « Plus d'emojis » pour tous ceux du bot (etat.moi.emojis, dans l'ordre). Un emoji que le bot n'a pas en image est
  // signalé : il serait enlevé de la vidéo. Avec un bot plus ancien (pas de liste) : la case seule, comme avant.
  const decoupe = typeof Intl !== "undefined" && "Segmenter" in Intl ? new Intl.Segmenter("fr", { granularity: "grapheme" }) : null;
  const graphemes = (t) => (decoupe ? Array.from(decoupe.segment(String(t || "")), (x) => x.segment) : Array.from(String(t || "")));
  const estEmoji = (g) => /\p{Extended_Pictographic}|\p{Regional_Indicator}|\u20e3/u.test(g);
  const cleEmoji = (g) => Array.from(g, (c) => c.codePointAt(0)).filter((cp) => cp !== 0xfe0f && cp !== 0xfe0e && !(cp >= 0x1f3fb && cp <= 0x1f3ff)).map((cp) => cp.toString(16)).join("-");
  const EMOJIS_FAVORIS = 16;
  // (bot 1.68.0) LE SON DU JEU : avec la voix séparée du jeu (Demucs, installer-outils.sh), le jeu baissé, normal ou coupé
  const voixOk = () => Boolean(etat.moi?.moteur?.outils?.voix);
  const SONS_JEU = [["baisse", "Baissé : ta voix devant"], ["normal", "Normal : le son du live"], ["coupe", "Coupé : ta voix seule"]];
  const AIDE_SON_JEU = "Le bot sépare ta voix du son du jeu : les sous-titres sont écrits sur ta voix seule. Baisser la musique du jeu réduit le risque que TikTok coupe le son. Le clip prend 1 à 2 min de plus.";
  const EMOJIS_MAX = 3;
  function champAccroche({ libelle, valeur, placeholder = null, surChange }) {
    const liste = Array.isArray(etat.moi?.emojis) ? etat.moi.emojis : [];
    const input = el("input", { class: "at-texte", type: "text", maxlength: 80, value: valeur || "", placeholder, oninput: () => { surChange(input.value); verifier(); } });
    if (!liste.length) return el("label", { class: "at-champ" }, el("span", { text: libelle }), input);
    const connus = new Set(liste.map(cleEmoji));
    const alerte = el("p", { class: "at-aide at-emoji-alerte", role: "status" });
    function verifier() {
      const em = graphemes(input.value).filter(estEmoji);
      const absents = [...new Set(em.filter((g) => !connus.has(cleEmoji(g))))];
      alerte.textContent = [
        absents.length ? `${absents.join(" ")} : pas dans la liste du bot, ${absents.length > 1 ? "ils ne s'afficheront" : "il ne s'affichera"} pas sur la vidéo.` : "",
        em.length > EMOJIS_MAX ? `${EMOJIS_MAX} emojis au plus : les suivants seront enlevés.` : "",
      ].filter(Boolean).join(" ");
    }
    // l'emoji arrive là où est le curseur (avec un espace devant s'il touche un mot)
    function inserer(e) {
      const a = input.selectionStart ?? input.value.length, b = input.selectionEnd ?? a;
      const avant = input.value.slice(0, a), apres = input.value.slice(b);
      const morceau = `${avant && !/\s$/.test(avant) ? " " : ""}${e}`;
      input.value = `${avant}${morceau}${apres}`;
      const pos = avant.length + morceau.length;
      input.focus();
      try { input.setSelectionRange(pos, pos); } catch {}
      surChange(input.value);
      verifier();
    }
    // mousedown sans effet : le curseur reste dans la case pendant le clic
    const bouton = (e) => el("button", { type: "button", class: "at-emoji", text: e, "aria-label": `Ajouter ${e}`, onmousedown: (ev) => ev.preventDefault(), onclick: () => inserer(e) });
    const grille = el("div", { class: "at-emojis at-emojis-tous" });
    const plus = el("details", { class: "at-emojis-plus", ontoggle: () => { if (plus.open && !grille.childElementCount) grille.append(...liste.slice(EMOJIS_FAVORIS).map(bouton)); } },
      el("summary", { text: `Plus d'emojis (${liste.length})` }), grille);
    verifier();
    return el("div", { class: "at-champ" },
      el("label", { class: "at-champ" }, el("span", { text: libelle }), input),
      el("div", { class: "at-emojis", role: "group", "aria-label": "Ajouter un emoji à l'accroche" }, liste.slice(0, EMOJIS_FAVORIS).map(bouton)),
      plus,
      el("p", { class: "at-aide", text: `Jusqu'à ${EMOJIS_MAX} emojis, en couleur sur la vidéo. L'IA en met un à la fin de ses accroches : change-le ou efface-le si tu veux.` }),
      alerte);
  }
  const lienSur = (u) => (/^https:\/\/[^\s<>"]+$/i.test(String(u || "")) ? String(u) : "");
  const SVG = "http://www.w3.org/2000/svg";
  const svg = (tag, attrs = {}) => { const e = document.createElementNS(SVG, tag); for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, String(v)); return e; };
  function temps(s) {
    s = Math.max(0, Math.round(Number(s) || 0));
    const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), x = s % 60;
    return h ? `${h}:${String(m).padStart(2, "0")}:${String(x).padStart(2, "0")}` : `${m}:${String(x).padStart(2, "0")}`;
  }
  // (bot 1.72.0) un instant du live, en heures et minutes (« 1h15 »)
  const heure = (s) => { const m = Math.round(Math.max(0, Number(s) || 0) / 60); return `${Math.floor(m / 60)}h${String(m % 60).padStart(2, "0")}`; };
  // (bot 1.72.0) ce que l'IA lit d'un live : la 1re heure, les 2 premières heures ou tout le live (moins long, moins cher)
  const PORTEES = [["1h", "La 1re heure", 3600], ["2h", "Les 2 premières heures", 7200], ["tout", "Tout le live", 0]];
  const NOM_PORTEE = { "1h": "la 1re heure", "2h": "les 2 premières heures", tout: "tout le live" };
  // une portée plus courte n'est proposée que si elle lit vraiment moins (au moins 5 min) que tout le live ; un bot plus
  // ancien ne connaît que « tout le live »
  function porteesPour(d) {
    if (!Array.isArray(etat.moi?.moteur?.portees)) return [];
    d = Number(d) || 0;
    const a = Math.min(15 * 60, 0.15 * d), b = d - Math.min(10 * 60, 0.15 * d);
    return PORTEES.filter(([, , s]) => !s || a + s < b - 5 * 60);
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


  // (bot 1.74.0) LES DEUX VUES (Liliano, sur ses lives) : quand il jouait avec un pote en live lui aussi, le bot lui demande s'il
  // analyse aussi l'autre live ; ses 3 meilleurs moments avec lui montrent les deux cams et passent d'un écran à l'autre
  const deuxVuesOk = () => Boolean(etat.moi?.chef && etat.moi?.moteur?.deuxVues);
  const monLive = (chaine) => Boolean(etat.moi?.chaines?.find((c) => c.login === chaine)?.toi);
  const dollars = (x) => `${(Number(x) || 0).toLocaleString("fr-FR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} $`;
  const NOM_VUE = { moi: "Ton écran", deux: "Les deux", pote: "Son écran" };

  const etat = { collab: null, moi: null, lives: [], chainesOuvertes: new Set(), vod: null, analyse: null, moment: null, reglage: null, clips: [], ouverts: new Set(), mots: {}, sonde: null, admin: null, partageOuvert: null, partageChoix: {} };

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
        el("div", { class: "fm-actions" }, el("a", { class: "btn btn-contour", href: "/site#discord", text: "Aller sur le Discord" })));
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
  // les lives rangés par streameur : celui qui a fait le live le plus récent d'abord ; pour chacun, une rangée de lives
  // (les plus récents) et « Voir ses N autres lives » pour le reste
  // (4 sur un écran large, 2 sur un téléphone, où les lives sont l'un sous l'autre)
  const LIVES_PAR_CHAINE = 4;
  const livesParChaine = () => (window.matchMedia?.("(max-width: 520px)").matches ? 2 : LIVES_PAR_CHAINE);
  function rendreLives() {
    const boite = $("at-lives");
    if (!etat.lives.length) return vider(boite, el("p", { class: "carte at-vide", text: "Pas encore de live enregistré sur les chaînes autorisées." }));
    const groupes = new Map();
    for (const v of etat.lives) {
      const cle = String(v.chaine || v.nomChaine || "").toLowerCase();
      if (!groupes.has(cle)) groupes.set(cle, { cle, nom: v.nomChaine || v.chaine || "Chaîne", lives: [] });
      groupes.get(cle).lives.push(v);
    }
    const plusRecent = (g) => Math.max(...g.lives.map((v) => Number(v.date) || 0));
    const parChaine = livesParChaine();
    vider(boite, [...groupes.values()].sort((a, b) => plusRecent(b) - plusRecent(a)).map((g, i) => {
      const lives = [...g.lives].sort((a, b) => (Number(b.date) || 0) - (Number(a.date) || 0));
      // le live choisi reste visible, même s'il est plus loin dans la liste
      const ouvert = etat.chainesOuvertes.has(g.cle) || lives.findIndex((v) => v.vod === etat.vod) >= parChaine;
      const montres = ouvert ? lives : lives.slice(0, parChaine);
      const reste = lives.length - parChaine;
      const analyses = lives.filter((v) => v.analyse?.etat === "pret").length;
      const id = `at-chaine-${i}`;
      return el("div", { class: "at-chaine", role: "group", "aria-labelledby": id },
        el("div", { class: "at-chaine-tete" },
          el("h3", { id, text: g.nom }),
          el("span", { class: "at-chaine-compte", text: `${lives.length} live${lives.length > 1 ? "s" : ""}${analyses ? ` · ${analyses} analysé${analyses > 1 ? "s" : ""}` : ""}` })),
        el("div", { class: "at-lives" }, montres.map(carteLive)),
        reste > 0 ? el("button", { type: "button", class: "btn btn-contour at-chaine-plus", "aria-expanded": String(ouvert),
          text: ouvert ? "Voir moins" : `Voir ses ${reste} autre${reste > 1 ? "s" : ""} live${reste > 1 ? "s" : ""}`,
          onclick: () => { if (ouvert) etat.chainesOuvertes.delete(g.cle); else etat.chainesOuvertes.add(g.cle); rendreLives(); } }) : null);
    }));
  }
  // (bot 1.77.0, Liliano seulement) quels modèles ont lu le live et choisi les moments : « (Opus 5.6 a lu, Fable 5.2 a choisi) »
  function quiALu(a) {
    const { lecture = "", juge = "" } = a.modeles || {};
    return !lecture ? "" : !juge ? ` (${lecture} a lu)` : lecture === juge ? ` (${juge} a lu et choisi)` : ` (${lecture} a lu, ${juge} a choisi)`;
  }
  function carteLive(v) {
    const a = v.analyse;
    const statut = v.enCours ? el("span", { class: "at-pastille rose", text: "En live" })
      : !a ? el("span", { class: "at-pastille", text: "Pas encore analysé" })
      : a.etat === "pret" ? el("span", { class: "at-pastille ok", text: `${a.moments} moment${a.moments > 1 ? "s trouvés" : " trouvé"}${a.lu ? (a.portee === "1h" ? " · 📖 1re heure lue par l'IA" : a.portee === "2h" ? " · 📖 2 premières heures lues par l'IA" : " · 📖 tout le live lu par l'IA") : a.ia ? (a.vue ? " · 🧠 écoutés et regardés par l'IA" : " · 🧠 écoutés par l'IA") : ""}` })
      : a.etat === "erreur" ? el("span", { class: "at-pastille attention", text: "Analyse arrêtée" })
      : a.etat === "question" ? el("span", { class: "at-pastille attention", text: "Le bot attend ta réponse" })
      : a.etat === "attente" ? el("span", { class: "at-pastille", text: "Analyse en pause, elle reprend toute seule" })
      : el("span", { class: "at-pastille", text: a.etat === "file" ? "En attente d'analyse" : `Analyse… ${a.avance} %` });
    return el("button", { type: "button", class: "carte at-live", "aria-pressed": String(etat.vod === v.vod), onclick: () => choisirLive(v.vod) },
      el("div", { class: "at-mini", style: lienSur(v.miniature) ? `background-image:url("${lienSur(v.miniature)}")` : "" }, el("span", { class: "at-duree", text: temps(v.duree) })),
      el("div", { class: "at-live-corps" },
        el("span", { class: "at-live-titre", text: v.titre || "Live sans titre" }),
        // le nom du streameur est déjà en tête de sa rangée : la date seule
        el("span", { class: "at-live-meta", text: date(v.date) }),
        el("span", { class: "at-live-pastilles" }, statut, v.avec?.length ? el("span", { class: "at-pastille duo", text: `Avec ${v.avec.join(", ")}` }) : null)));
  }

  // ---------- 2. les moments ----------
  async function choisirLive(vod) {
    etat.vod = vod;
    etat.moment = null;
    rendreLives();
    $("at-p-moments").hidden = false;
    $("at-p-reglage").hidden = true;
    vider($("at-moments"), el("p", { class: "note", text: "Chargement…" }));
    etat.collab = null;
    const chez = etat.lives.find((x) => x.vod === vod);
    const [d, c] = await Promise.all([appeler("analyse", { vod }), deuxVuesOk() && monLive(chez?.chaine) && !chez?.enCours ? appeler("collab", { vod }) : null]);
    if (etat.vod !== vod) return; // un autre live a été choisi entre-temps
    etat.analyse = d.analyse || null;
    // ce que Liliano coche dans la question (gardé ici : la page se redessine pendant que l'analyse avance)
    if (c?.collab?.gens?.length) etat.collab = { ...c.collab, avec: c.collab.avec || "", coche: "", erreur: "" };
    rendreMoments();
    $("at-p-moments").scrollIntoView({ behavior: "smooth", block: "start" });
    sonder();
  }
  async function lancerAnalyse(portee) {
    // il était avec un pote : la réponse d'abord
    const q = collabIci(), g = q && poteChoisi(q);
    if (!etat.analyse && g && !q.coche) { q.erreur = `Réponds d'abord : est-ce que j'analyse aussi le live de ${g.nom} ?`; rendreMoments(); $("at-collab")?.scrollIntoView({ behavior: "smooth", block: "center" }); return; }
    const d = await appeler("analyser", { vod: etat.vod, ...(typeof portee === "string" ? { portee } : {}), ...(!etat.analyse && g && q.coche ? { collab: q.coche, avec: g.login } : {}) });
    if (d.erreur) return vider($("at-moments"), message(d.texte || "L'analyse n'a pas pu partir.", true));
    etat.analyse = d.analyse;
    rendreMoments();
    sonder();
  }

  // ---------- (bot 1.74.0) les deux vues : la question, puis où ça en est ----------
  // ce que le bot sait de la collaboration : dans l'analyse si elle existe, sinon la réponse de « collab »
  function collabIci() {
    if (!deuxVuesOk()) return null;
    const a = etat.analyse?.collab;
    if (a?.gens?.length) { etat.collab = { coche: "", erreur: "", ...(etat.collab || {}), ...a, avec: etat.collab?.avec || a.avec }; return etat.collab; }
    return etat.collab;
  }
  const possiblesCollab = (q) => q.gens.filter((g) => g.vod && g.atelier);
  const poteChoisi = (q) => possiblesCollab(q).find((g) => g.login === q.avec) || possiblesCollab(q)[0] || null;
  function quandCollab(g) {
    const debut = Number(etat.lives.find((x) => x.vod === etat.vod)?.date) || 0;
    const h = (s) => new Date(debut + s * 1000).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" }).replace(":", "h");
    return g.plages.length > 2 || !debut ? `${g.minutes} min ensemble` : g.plages.map(([a, b]) => `de ${h(a)} à ${h(b)}`).join(", puis ");
  }
  async function repondreCollab(choix, bouton) {
    const q = collabIci(), g = q && poteChoisi(q);
    if (!q) return;
    if (!choix) { q.erreur = "Choisis une des trois réponses."; return rendreMoments(); }
    bouton?.setAttribute("aria-disabled", "true");
    const d = await appeler("collab-repondre", { vod: etat.vod, choix, avec: g?.login || "" });
    if (d.erreur) { q.erreur = d.texte || "La réponse n'a pas pu partir."; return rendreMoments(); }
    q.erreur = "";
    if (d.analyse) etat.analyse = d.analyse;
    rendreMoments();
    sonder();
  }
  // avant : l'analyse n'est pas lancée (la réponse part avec elle)
  function questionCollab(q, avant) {
    const g = poteChoisi(q), autres = q.gens.filter((x) => x !== g);
    const reponses = [
      ["non", "Non", "Que des clips solo, comme d'habitude.", ""],
      ["vue", "Juste sa vue", "Tes 3 meilleurs moments avec lui montrent les deux cams et passent de ton écran au sien. Tout le reste reste en solo.", `environ ${dollars(g.prix?.vue)} de plus`],
      ["live", "Oui, son live aussi", "Pareil, et l'IA cherche en plus les bons moments chez lui, seulement pendant que vous étiez ensemble.", g.dejaLu ? `son live est déjà analysé : environ ${dollars(g.prix?.live)} de plus` : `environ ${dollars(g.prix?.live)} de plus`],
    ];
    return el("section", { class: "carte at-collab", id: "at-collab", "aria-labelledby": "at-collab-titre" },
      el("h3", { id: "at-collab-titre", text: `Tu étais en live avec ${g.nom}. J'analyse aussi son live ?` }),
      el("p", { class: "at-aide", text: `${quandCollab(g)[0].toUpperCase()}${quandCollab(g).slice(1)}. ${g.source === "twitch" ? "Twitch l'a noté pendant ton live." : g.source === "son" ? "Le bot vous a entendus l'un chez l'autre." : "Vous étiez en live en même temps : le bot vérifiera au son que vous étiez bien ensemble."}` }),
      possiblesCollab(q).length > 1 ? el("fieldset", { class: "at-champ" }, el("legend", { text: "La vue de qui ?" }),
        el("div", { class: "at-choix deux" }, possiblesCollab(q).map((x) => el("label", {}, el("input", { type: "radio", name: "collab-avec", value: x.login, checked: x === g, onchange: () => { q.avec = x.login; rendreMoments(); } }), el("span", { text: x.nom }))))) : null,
      el("fieldset", { class: "at-collab-choix" }, el("legend", { class: "at-cache", text: "Ta réponse" }), reponses.map(([v, titre, aide, prix]) => el("label", { class: "at-case" },
        el("input", { type: "radio", name: "collab", value: v, checked: q.coche === v, onchange: () => { q.coche = v; q.erreur = ""; const m = $("at-collab-erreur"); if (m) vider(m); } }),
        el("span", {}, el("strong", { text: titre }), el("small", { text: aide }), prix ? el("small", { class: "at-prix", text: prix }) : null)))),
      g.cam ? null : el("p", { class: "at-aide at-emoji-alerte", text: `La cam de ${g.nom} n'est pas encore placée : place-la dans ta partie admin, en bas de la page, pour voir sa tête dans les clips.` }),
      g.enCours ? el("p", { class: "at-aide", text: `${g.nom} est encore en live : le bot prendra sa vue quand il aura fini.` }) : null,
      autres.some((x) => !x.atelier) ? el("p", { class: "at-aide", text: `${autres.filter((x) => !x.atelier).map((x) => x.nom).join(", ")} : ajoute sa chaîne dans ta partie admin (s'il est d'accord) pour pouvoir mettre sa vue.` }) : null,
      el("div", { id: "at-collab-erreur", "aria-live": "assertive" }, q.erreur ? message(q.erreur, true) : null),
      avant ? null : el("div", { class: "fm-actions" }, el("button", { type: "button", class: "btn btn-plein", text: "Envoyer ma réponse", onclick: (e) => repondreCollab(q.coche, e.currentTarget) })));
  }
  // le bloc à montrer selon où en est l'analyse (null : rien à dire)
  function blocCollab() {
    const q = collabIci();
    if (!q) return null;
    const a = etat.analyse, g = poteChoisi(q);
    if (!g) {
      const x = q.gens[0];
      return el("p", { class: "at-aide", text: x.atelier ? `Tu étais en live avec ${x.nom}, mais son live n'est pas enregistré sur Twitch : pas de deux vues.` : `Tu étais en live avec ${x.nom} : ajoute sa chaîne dans ta partie admin (s'il est d'accord) pour pouvoir mettre sa vue dans tes clips.` });
    }
    if (!a) return questionCollab(q, true);
    if (["file", "en cours", "attente"].includes(q.etat)) {
      return el("div", { class: "carte at-collab" },
        el("h3", { text: `Les deux vues avec ${g.nom}` }),
        el("p", { text: q.etat === "file" ? "Le bot s'y met juste après son travail en cours." : `${q.etape || "Je m'en occupe"}${q.etat === "en cours" ? `… ${q.avance} %` : "."}` }),
        q.etat === "en cours" ? el("div", { class: "at-barre", role: "progressbar", "aria-label": "Avancement des deux vues", "aria-valuenow": q.avance, "aria-valuemin": 0, "aria-valuemax": 100 }, el("i", { style: `width:${q.avance}%` })) : null,
        q.etat === "attente" ? el("div", { class: "fm-actions" }, el("button", { type: "button", class: "btn btn-contour btn-petit", text: "Finalement non, que du solo", onclick: (e) => repondreCollab("non", e.currentTarget) })) : null);
    }
    if (a.etat !== "pret") {
      if (q.question || !q.choix) return questionCollab(q, false);
      return el("p", { class: "at-aide", text: q.choix === "non" ? `Que des clips solo : la vue de ${g.nom} ne sera pas prise.` : q.choix === "vue" ? `Tes 3 meilleurs moments avec ${g.nom} auront les deux vues.` : `Le live de ${g.nom} sera lu aussi, et vos 3 meilleurs moments auront les deux vues.` });
    }
    if (q.etat === "fait") return el("p", { class: "at-aide at-ia-note", text: `${q.vues > 1 ? `${q.vues} moments ont` : "Un moment a"} les deux vues, avec ${g.nom} : ${q.vues > 1 ? "ils sont marqués" : "il est marqué"} dans la liste. Tous les autres clips sont en solo.` });
    // l'analyse est finie sans sa vue (non, pas de réponse, ou ça n'a pas marché) : seulement sa vue, après coup
    return el("div", { class: "carte at-collab" },
      el("h3", { text: q.etat === "rate" ? `La vue de ${g.nom} n'a pas pu être mise` : `Tu étais en live avec ${g.nom}` }),
      el("p", { class: q.etat === "rate" ? "" : "at-aide", text: q.etat === "rate" ? q.erreur || "Réessaie dans un moment." : `${quandCollab(g)[0].toUpperCase()}${quandCollab(g).slice(1)}. Le bot peut encore mettre les deux vues sur tes 3 meilleurs moments avec lui (environ ${dollars(g.prix?.vue)} de plus).` }),
      el("div", { class: "fm-actions" }, el("button", { type: "button", class: "btn btn-contour btn-petit", text: q.etat === "rate" ? "Réessayer" : `Ajouter la vue de ${g.nom}`, onclick: (e) => repondreCollab("vue", e.currentTarget) })));
  }
  function rendreMoments() {
    const boite = $("at-moments");
    const v = etat.lives.find((x) => x.vod === etat.vod) || {};
    const a = etat.analyse;
    if (!a) {
      const choix = porteesPour(v.duree);
      return vider(boite, blocCollab(), el("div", { class: "carte at-avance" },
        el("p", { text: etat.moi?.moteur?.iaLit
          ? `« ${v.titre || "Ce live"} » n'a pas encore été analysé. Le bot écrit tout ce qui se dit dans le live, l'IA le lit (avec les cris, le chat et les clips des viewers), puis regarde et coupe les meilleurs moments. Une seule fois pour tout le monde : compte de 20 min à 1 h 30 pour un live de 4 h.`
          : `« ${v.titre || "Ce live"} » n'a pas encore été analysé. Le bot écoute le son du live, regarde le chat et les clips des viewers, puis note les meilleurs moments. Ça prend quelques minutes, une seule fois pour tout le monde.` }),
        choix.length > 1 ? el("p", { class: "at-aide", text: "Choisis ce que l'IA lit : moins c'est long, moins ça coûte et plus c'est rapide. Les 15 premières minutes (les bonjours) sont toujours sautées. Tu pourras lire la suite plus tard." }) : null,
        el("div", { class: "fm-actions" }, choix.length > 1
          ? choix.map(([p, texte, s]) => el("button", { type: "button", class: `btn ${p === "tout" ? "btn-plein" : "btn-contour"}`, text: s ? `${texte} (${heure(Math.min(15 * 60, 0.15 * v.duree))} → ${heure(Math.min(15 * 60, 0.15 * v.duree) + s)})` : texte, onclick: () => lancerAnalyse(p) }))
          : el("button", { type: "button", class: "btn btn-plein", text: "Trouver les meilleurs moments", onclick: lancerAnalyse }))));
    }
    if (["file", "en cours", "attente", "question"].includes(a.etat)) {
      // « attente » : l'IA ou Twitch n'a pas répondu, l'analyse reprend toute seule où elle en était ; « question » (bot 1.74.0) :
      // tout est prêt sauf la réponse de Liliano
      const texte = a.etat === "question" ? "Tout ton live est lu. Il ne manque que ta réponse pour finir." : a.etat === "attente" ? a.etape || "L'analyse est en pause : elle reprend toute seule."
        : a.etat === "file" ? `${a.etape ? `${a.etape}. ` : ""}En attente : ${a.place ? `${a.place}e dans la file du bot` : "ça arrive"}…`
        : `${a.etape || "Analyse"}… ${a.avance} %`;
      return vider(boite, blocCollab(), el("div", { class: "carte at-avance" },
        el("p", { text: texte }),
        el("div", { class: "at-barre", role: "progressbar", "aria-valuenow": a.avance, "aria-valuemin": 0, "aria-valuemax": 100 }, el("i", { style: `width:${a.avance}%` })),
        el("p", { class: "at-aide", text: a.etat === "question" ? "Sans réponse d'ici 24 h, le bot finit comme d'habitude, avec des clips solo." : a.complet ? "Tu peux fermer la page et revenir plus tard : tout est gardé, et les moments arrivent tout seuls." : "Tu peux rester sur la page : les moments arrivent tout seuls." })));
    }
    if (a.etat === "erreur") {
      return vider(boite, message(a.erreur || "L'analyse a raté.", true), el("div", { class: "fm-actions" }, el("button", { type: "button", class: "btn btn-contour", text: a.complet ? "Reprendre l'analyse" : "Réessayer", onclick: () => lancerAnalyse(a.portee) })),
        a.complet ? el("p", { class: "at-aide", text: "Elle repart là où elle s'était arrêtée : rien n'est refait." }) : null);
    }
    // la frise du live : l'intensité, et les moments
    const frise = svg("svg", { class: "at-frise", viewBox: "0 0 240 60", preserveAspectRatio: "none", role: "img", "aria-label": "L'intensité du live, du début à la fin" });
    const n = a.courbe.length || 1;
    a.courbe.forEach((h, i) => frise.append(svg("rect", { x: (i * 240) / n + 0.3, y: 58 - (h * 50) / 100, width: Math.max(0.6, 240 / n - 0.6), height: Math.max(1, (h * 50) / 100), rx: 0.6, fill: h > 60 ? "#ff4f9a" : h > 25 ? "#b07bff" : "rgba(255,190,230,0.28)" })));
    // (bot 1.63.0) le début et la fin du live, où le bot ne cherche pas de moments
    if (a.zone && a.duree > 0) {
      for (const [de, a2] of [[0, a.zone.a], [a.zone.b, a.duree]]) {
        if (a2 - de > 0) frise.append(svg("rect", { x: (de / a.duree) * 240, y: 0, width: ((a2 - de) / a.duree) * 240, height: 60, fill: "rgba(18,5,13,0.55)" }));
      }
    }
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
      // (bot 1.74.0) un des 3 moments à deux vues
      m.duo ? el("p", { class: "at-duo-moment" }, el("span", { class: "at-pastille duo", text: `Deux vues avec ${m.duo.nom}` }), m.duo.pourquoi ? el("span", { class: "at-aide", text: m.duo.pourquoi }) : null) : null,
      el("ul", { class: "at-raisons" }, m.raisons.map((r) => el("li", { class: ["ia", "image", "coupe", "lu"].includes(r.type) ? "ia" : null, text: r.texte }))),
      m.accroche ? el("p", { class: "at-accroche-pret" }, el("span", { text: "Accroche prête" }), el("strong", { text: m.accroche })) : null,
      m.extrait ? el("p", { class: "at-extrait", text: `« ${m.extrait} »` }) : null,
      el("div", { class: "fm-actions" }, el("button", { type: "button", class: "btn btn-plein btn-petit", text: "Faire ce clip", onclick: () => choisirMoment(i) })))));
    // les meilleurs d'un coup : la D.A. Barhaw, la cam en haut si elle est placée, la coupe intelligente et les zooms
    const paquet = el("div", { class: "carte at-paquet" },
      el("div", {},
        el("strong", { text: "Les meilleurs d'un coup" }),
        el("p", { class: "at-aide", text: `Le bot fabrique les meilleurs moments de ce live, sans ceux que tu as déjà faits : ${a.coupes ? "coupés au bon endroit par l'IA" : "coupe sur les phrases"}, zooms sur les cris, ta D.A. en sous-titres.` })),
      el("div", { class: "fm-actions" }, [3, 5].map((nb) => el("button", { type: "button", class: `btn ${nb === 3 ? "btn-plein" : "btn-contour"} btn-petit`, text: `Les ${nb} meilleurs`, onclick: (e) => fabriquerPaquet(nb, e.currentTarget) }))),
      el("div", { id: "at-paquet-msg" }));
    const minutes = (x) => `${Math.round(x / 60)} min`;
    // (bot 1.72.0) lu sur 1 h ou 2 h : la suite peut être lue plus tard
    const partiel = a.portee === "1h" || a.portee === "2h";
    const plusLoin = partiel ? porteesPour(a.duree).filter(([p]) => (a.portee === "1h" ? p !== "1h" : p === "tout")) : [];
    const lu = NOM_PORTEE[a.portee] || NOM_PORTEE.tout;
    vider(boite,
      blocCollab(),
      frise,
      el("div", { class: "at-frise-legende" }, el("span", { text: "0:00" }), el("span", { text: `${a.moments.length} moment${a.moments.length > 1 ? "s" : ""} · ${a.clipsViewers} clip${a.clipsViewers > 1 ? "s" : ""} des viewers${a.chatCompte ? "" : " · chat pas compté pour ce live"}` }), el("span", { text: temps(a.duree) })),
      partiel && a.zone ? el("div", { class: "carte at-portee" },
        el("p", { text: `⏱️ Seule ${lu} du live ${a.portee === "1h" ? "a été lue" : "ont été lues"}, de ${heure(a.zone.a)} à ${heure(a.zone.b)}. Le reste, en sombre sur la frise, n'a pas été analysé : tu peux toujours y faire un clip à la main, ou lire la suite.` }),
        plusLoin.length ? el("div", { class: "fm-actions" }, plusLoin.map(([p, texte]) => el("button", { type: "button", class: `btn ${p === "tout" ? "btn-plein" : "btn-contour"} btn-petit`, text: `Lire ${texte.toLowerCase()}`, onclick: () => lancerAnalyse(p) }))) : null,
        plusLoin.length ? el("p", { class: "at-aide", text: "Les mots déjà écrits sont gardés ; l'IA relit tout ce qui est choisi et revoit les meilleurs moments." }) : null)
        : a.zone && (a.zone.a > 0 || a.zone.b < a.duree) ? el("p", { class: "at-aide", text: `Le début (${minutes(a.zone.a)}) et la fin (${minutes(a.duree - a.zone.b)}) du live, en sombre, sont mis de côté : les bonjours et les au revoir font s'emballer le chat, pas de bons clips. Tu peux toujours y faire un clip à la main.` }) : null,
      a.plafond ? el("p", { class: "at-aide at-ia-note", text: a.niveau === "econome" ? "💸 Plafond de l'IA du mois : un modèle moins cher a lu le live, et Sonnet a quand même choisi et coupé les meilleurs moments."
        : a.niveau === "lecture" ? "💸 Plafond de l'IA du mois : l'IA a lu le live, sans regarder ni couper les meilleurs moments (pas d'accroche ni de hook prêts)."
        : a.niveau === "gratuit" ? "💸 Plafond de l'IA du mois atteint : ces moments ont été trouvés sans l'IA, avec le son, le chat et les clips des viewers."
        : "💸 Le plafond de l'IA du mois a arrêté l'analyse en route : une partie du live n'a pas été lue." }) : null,
      a.lu ? el("p", { class: "at-aide at-ia-note", text: `📖 L'IA a lu ${lu}${a.motsLive ? ` (${a.motsLive.toLocaleString("fr-FR")} mots)` : ""}, même les passages calmes, puis ${a.vue ? "regardé et " : ""}coupé les meilleurs moments. L'accroche, les mots forts et le hook de chaque clip sont déjà prêts : tes clips sortent plus vite.${Number.isFinite(a.cout) ? ` Coût de l'IA pour ce live : ${a.cout.toLocaleString("fr-FR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} $${quiALu(a)}.` : ""}` })
        : a.ia ? el("p", { class: "at-aide at-ia-note", text: `🧠 L'IA a ${a.vue ? "écouté et regardé" : "écouté"} ces moments et les a reclassés : la note mêle le son, le chat, les clips des viewers et son avis.${a.coupes ? ` Elle a aussi coupé ${a.coupes > 1 ? `${a.coupes} moments` : "un moment"} au bon endroit : du début de l'histoire à juste après la chute.` : ""}` }) : null,
      // (bot 1.65.0) ce que les outils gratuits du VPS ont repéré dans tout le live
      a.reperes && (a.reperes.rires || a.reperes.cris || a.reperes.images) ? el("p", { class: "at-aide", text: `🧰 Repéré gratuitement dans ${partiel ? "la partie lue" : "tout le live"} : ${[
        a.reperes.rires ? `${a.reperes.rires} rire${a.reperes.rires > 1 ? "s" : ""}` : "", a.reperes.cris ? `${a.reperes.cris} cri${a.reperes.cris > 1 ? "s" : ""}` : "",
        a.reperes.images ? `${a.reperes.images} changement${a.reperes.images > 1 ? "s" : ""} d'image d'un coup` : ""].filter(Boolean).join(", ")}. L'IA les a lus à leur place, et ils comptent dans la note des moments.` }) : null,
      a.moments.length ? paquet : null,
      a.moments.length ? liste : el("p", { class: "carte at-vide", text: "Aucun moment ne sort du lot sur ce live. Tu peux quand même faire un clip à la main." }),
      el("div", { class: "fm-actions", style: "margin-top:14px" },
        el("button", { type: "button", class: "btn btn-contour btn-petit", text: "Faire un clip à la main", onclick: () => choisirMoment(-1) })));
  }

  // ---------- 3. le réglage ----------
  function choisirMoment(i) {
    const a = etat.analyse;
    const m = i >= 0 ? a.moments[i] : { debut: 0, fin: 60 };
    etat.moment = i;
    etat.reglage = { debut: m.debut, fin: m.fin, mise: etat.moi?.chaines?.find((c) => c.login === a?.chaine)?.cam ? "cam-jeu" : "jeu", style: "barhaw", ips: 60, accroche: m.accroche || "", titre: m.titre || "", coupe: true, zoom: true, blancs: true, hook: true, sonJeu: "baisse", action: true, duo: Boolean(m.duo), poteDuo: m.duo?.nom || "", lecteurA: m.debut };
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
          choix("mise", [["cam-jeu", camOk ? "Cam en haut, jeu en bas" : "Cam en haut (pas encore placée)", el("span", { class: "at-schema cam-jeu" }, el("i"), el("i"))], ["jeu", "Jeu en grand, fond flou", el("span", { class: "at-schema jeu" }, el("i"), el("i"), el("i"))], ["centre", "Recadré en vertical (suit la tête)", el("span", { class: "at-schema centre" }, el("i"))]])),
        el("fieldset", { class: "at-champ" }, el("legend", { text: "Sous-titres" }),
          choix("style", [["barhaw", "D.A. Barhaw", el("span", { class: "at-exemple barhaw" }, "IL A ", el("b", { text: "PAS" }), " VU")], ["simple", "Simple", el("span", { class: "at-exemple simple", text: "Il a pas vu" })], ["aucun", "Aucun", el("span", { class: "at-exemple simple", text: "—" })]])),
        champAccroche({ libelle: "Accroche des 3 premières secondes", valeur: r.accroche, placeholder: "Vide : l'IA en propose une", surChange: (v) => { r.accroche = v; } }),
        el("fieldset", { class: "at-champ" }, el("legend", { text: "Le montage automatique" }),
          el("div", { class: "at-cases" },
            // (bot 1.74.0) les deux vues : seulement sur les 3 meilleurs moments passés avec un pote
            r.poteDuo ? caseACocher("duo", `Les deux vues avec ${r.poteDuo}`, "Vos deux cams en haut ; en bas, le jeu passe de ton écran au sien. Avec « Jeu en grand » : les deux écrans l'un au-dessus de l'autre. Avec « Recadré en vertical », le clip reste en solo.") : null,
            caseACocher("coupe", "Coupe intelligente", "Le clip commence au début d'une phrase et finit après la réaction, sans couper un mot."),
            caseACocher("zoom", "Zooms sur les cris", "Un zoom sec sur la cam (ou le jeu) aux moments les plus forts."),
            caseACocher("blancs", "Couper les blancs et les « euh »", "Les « euh », les bégaiements et les silences sont enlevés dans tout le clip, comme dans un montage. Les sous-titres suivent."),
            caseACocher("hook", "Hook au début", "Le moment le plus fort est montré dans les premières secondes, puis le clip repart du début."),
            // (bot 1.70.0) le zoom qui suit l'action du jeu
            caseACocher("action", "Le zoom suit l'action", "En mise « Jeu en grand » : le cadre se resserre là où ça bouge dans le jeu (un combat, un kill), puis revient au plan large. Les zooms sur les cris ne s'ajoutent pas."))),
        voixOk() ? el("fieldset", { class: "at-champ" }, el("legend", { text: "Le son du jeu" }),
          choix("sonJeu", SONS_JEU),
          el("p", { class: "at-aide", text: AIDE_SON_JEU })) : null,
        el("fieldset", { class: "at-champ" }, el("legend", { text: "Fluidité" }),
          choix("ips", [[60, "60 images/s (plus fluide)"], [30, "30 images/s (plus rapide)"]], "deux"),
          el("p", { class: "at-aide", text: "Si le live est en 30 images/s, le clip reste en 30 (le bot 1.63.3 le voit tout seul)." })),
        el("div", { class: "fm-actions" }, el("button", { type: "button", class: "btn btn-plein", id: "at-fabriquer", text: "Fabriquer le clip", onclick: fabriquer })),
        el("div", { id: "at-fabriquer-msg" })));
  }
  async function fabriquer() {
    const r = etat.reglage;
    const bouton = $("at-fabriquer");
    bouton.setAttribute("aria-disabled", "true");
    const d = await appeler("fabriquer", { vod: etat.vod, debut: r.debut, fin: r.fin, mise: r.mise, style: r.style, ips: r.ips, accroche: r.accroche, titre: r.titre, coupe: r.coupe, zoom: r.zoom, blancs: r.blancs, son: false, hook: r.hook, action: r.action !== false, ...(r.poteDuo ? { duo: r.duo } : {}), ...(voixOk() ? { sonJeu: r.sonJeu || "baisse" } : {}) });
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
    const d = await appeler("auto", { vod: etat.vod, nombre, mise: camOk ? "cam-jeu" : "jeu", style: "barhaw", zoom: true, blancs: true, son: false, hook: true });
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
  // (bot 1.66.0) les clips que Liliano m'a partagés : les regarder et les télécharger
  function rendrePartages() {
    const liste = etat.moi?.partages || [];
    const partie = $("at-p-partages");
    if (!partie) return;
    partie.hidden = !liste.length;
    if (!liste.length) return;
    const jour = (t) => new Date(t).toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" });
    vider($("at-partages"), liste.map((c) => el("article", { class: "carte at-clip", id: `partage-${c.id}` },
      el("div", { class: "at-ecran" }, lienSur(c.video) ? el("video", { src: lienSur(c.video), poster: lienSur(c.image) || null, controls: true, playsinline: true, preload: "none" })
        : el("div", { class: "at-attente" }, el("b", { text: "✓" }), "Clip prêt. Le téléchargement n'est pas encore branché sur le bot.")),
      el("h3", { text: c.titre || "Clip" }),
      el("p", { class: "at-live-meta", text: `${c.nomChaine} · ${temps(c.debut)} → ${temps(c.fin)} · ${duree(c.duree)}${c.partageLe ? ` · partagé ${ilYa(c.partageLe)}` : ""}` }),
      c.jusqua ? el("p", { class: "at-aide", text: `Disponible jusqu'au ${jour(c.jusqua)} : télécharge-le avant.` }) : null,
      el("div", { class: "fm-actions" }, lienSur(c.telecharger) ? el("a", { class: "btn btn-plein btn-petit", href: lienSur(c.telecharger), download: "", text: "Télécharger" }) : null))));
  }
  function rendreMes() {
    rendrePartages();
    // (bot 1.66.0) les clips partagés vont dans leur partie à eux, « Tes clips partagés »
    const partages = etat.clips.filter((c) => c.partageAvec?.length);
    const autres = etat.clips.filter((c) => !c.partageAvec?.length);
    const partie = $("at-p-mes-partages");
    if (partie) { partie.hidden = !partages.length; vider($("at-mes-partages"), partages.map(carteClip)); }
    const boite = $("at-mes");
    if (!autres.length) return vider(boite, el("p", { class: "carte at-vide", text: partages.length ? "Tous tes clips sont partagés : ils sont juste en dessous, dans « Clips partagés »." : "Tes clips apparaîtront ici. Ils restent 3 jours." }));
    vider(boite, autres.map(carteClip));
  }
  // le lecteur d'un clip prêt
  function lecteurClip(c) {
    return { video: el("video", { src: lienSur(c.video), poster: lienSur(c.image) || null, controls: true, playsinline: true, preload: "none" }) };
  }
  function carteClip(c) {
    const enAttente = c.etat === "file" || c.etat === "en cours";
    const lecteur = c.etat === "pret" && lienSur(c.video) ? lecteurClip(c) : null;
    const ecran = el("div", { class: "at-ecran" },
      lecteur ? lecteur.video
        : c.etat === "pret" ? el("div", { class: "at-attente" }, el("b", { text: "✓" }), "Clip prêt. Le téléchargement n'est pas encore branché sur le bot.")
        : c.etat === "erreur" ? el("div", { class: "at-attente" }, el("b", { text: "✗" }), c.erreur || "Le clip a raté.")
        : el("div", { class: "at-attente" }, el("b", { text: c.etat === "file" ? `${c.place || "…"}e` : `${c.avance} %` }),
          c.etat === "file" ? "dans la file du bot" : c.etape || "Fabrication…",
          el("div", { class: "at-barre" }, el("i", { style: `width:${c.avance}%` }))));
    const actions = [];
    if (c.etat === "pret") {
      if (lienSur(c.telecharger)) actions.push(el("a", { class: "btn btn-plein btn-petit", href: lienSur(c.telecharger), download: "", text: "Télécharger" }));
      if (c.aRefaire) actions.push(el("button", { type: "button", class: "btn btn-plein btn-petit", text: "Ajouter les sous-titres", title: "Le bot refait ce clip avec les sous-titres et la coupe intelligente", onclick: async (e) => {
        e.currentTarget.setAttribute("aria-disabled", "true");
        const d = await appeler("corriger", { clip: c.id });
        if (d.erreur) return alerteClip(c.id, d.texte);
        remplacerClip(d.clip);
        sonder();
      } }));
      if (c.corrigeable && !c.aRefaire) actions.push(el("a", { class: "btn btn-contour btn-petit", href: `/clips?editer=${encodeURIComponent(c.id)}`, text: "✂️ Éditer le clip" }));
      // (bot 1.66.0) Liliano : partager le clip avec des clippeurs (ils le voient dans « Partagés avec toi »)
      if (etat.moi?.chef && Array.isArray(etat.moi.destinataires)) actions.push(el("button", { type: "button", class: "btn btn-contour btn-petit", "aria-expanded": String(etat.partageOuvert === c.id), text: "📤 Partager", onclick: () => {
        etat.partageOuvert = etat.partageOuvert === c.id ? null : c.id;
        etat.partageChoix[c.id] = new Set((c.partageAvec || []).map((x) => x.id));
        rendreMes();
      } }));
    }
    if (!enAttente || c.etat === "file") actions.push(el("button", { type: "button", class: "btn btn-contour btn-petit", text: "Supprimer", onclick: () => supprimer(c) }));
    return el("article", { class: "carte at-clip", id: `clip-${c.id}` },
      ecran,
      el("h3", {}, c.auto ? el("span", { class: "at-pastille rose", text: "Tout seul" }) : null, c.auto ? " " : null, c.titre || c.titreLive || "Clip"),
      el("p", { class: "at-live-meta", text: `${c.nomChaine} · ${temps(c.debut)} → ${temps(c.fin)} · ${duree(c.duree)}${c.fini ? ` · ${ilYa(c.fini)}` : ""}` }),
      c.etat === "pret" && (c.aHook || c.blancsCoupes >= 1 || c.zoomsFaits || c.motsRelus) ? el("p", { class: "at-aide", text: [c.aHook ? "⚡ hook" : "", c.blancsCoupes >= 1 ? `${Math.round(c.blancsCoupes)} s de blancs et de « euh » coupés` : "", c.zoomsFaits ? `${c.zoomsFaits} zoom${c.zoomsFaits > 1 ? "s" : ""} sur les cris` : "", c.motsRelus ? `${c.motsRelus} mot${c.motsRelus > 1 ? "s" : ""} corrigé${c.motsRelus > 1 ? "s" : ""} par l'IA` : ""].filter(Boolean).join(" · ") }) : null,
      c.duo?.fait ? el("p", { class: "at-aide" }, el("span", { class: "at-pastille duo", text: `Deux vues avec ${c.duo.nom}` })) : null,
      c.note ? el("p", { class: "at-aide", text: c.note }) : null,
      c.partageAvec?.length ? el("p", { class: "at-aide at-partage-qui", text: `📤 Partagé avec ${c.partageAvec.map((x) => x.nom).join(", ")}` }) : null,
      el("div", { class: "fm-actions" }, actions),
      etat.partageOuvert === c.id && c.etat === "pret" ? panneauPartage(c) : null,
);
  }
  // le choix des clippeurs à qui partager un clip ; « Enregistrer » envoie la liste entière (personne = plus partagé)
  function panneauPartage(c) {
    const choix = etat.partageChoix[c.id] || (etat.partageChoix[c.id] = new Set((c.partageAvec || []).map((x) => x.id)));
    const gens = etat.moi?.destinataires || [];
    const info = el("div", { "aria-live": "polite" });
    if (!gens.length) return el("div", { class: "at-partage" }, el("p", { class: "at-aide", text: "Aucun clippeur certifié pour l'instant : certifie quelqu'un dans ton admin, en bas de la page." }));
    return el("div", { class: "at-partage" },
      el("p", { class: "at-partage-titre", text: "Qui voit ce clip dans « Partagés avec toi » ?" }),
      el("div", { class: "at-partage-gens" }, gens.map((g) => {
        const boite = el("input", { type: "checkbox", checked: choix.has(g.id), onchange: (e) => { if (e.currentTarget.checked) choix.add(g.id); else choix.delete(g.id); } });
        return el("label", { class: "at-case" }, boite, el("span", { text: g.nom }));
      })),
      el("p", { class: "at-aide", text: "Ils peuvent le regarder et le télécharger (pas le modifier). Le bot les prévient par message privé. Un clip partagé reste 3 jours après le partage." }),
      el("div", { class: "fm-actions" }, el("button", { type: "button", class: "btn btn-plein btn-petit", text: "Enregistrer le partage", onclick: async (e) => {
        e.currentTarget.setAttribute("aria-disabled", "true");
        const d = await appeler("partager", { clip: c.id, qui: [...choix] });
        if (d.erreur) { e.currentTarget.removeAttribute("aria-disabled"); return vider(info, message(d.texte, true)); }
        etat.partageOuvert = null;
        remplacerClip(d.clip);
        // le clip change de partie (partagé ou plus) : on le suit
        $(`clip-${c.id}`)?.scrollIntoView({ block: "center", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
      } })),
      info);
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
    // (bot 1.74.0) à deux vues : ta cam et la sienne côte à côte, puis un jeu à la fois ; ou les deux écrans l'un sur l'autre
    if (x.duo?.voulu && x.mise !== "centre") {
      const lui = (texte) => el("div", { class: "at-apercu-lui" }, el("span", { text: texte }));
      if (x.mise === "cam-jeu") {
        st = 644;
        boite.append(el("div", { class: "at-apercu-bande at-apercu-cams", style: `height:${(560 / 1920) * 100}%` }, el("div", {}, morceau(x.cadre, x.cam, 536 / 552)), lui(`La cam de ${x.duo.nom}`)),
          el("div", { class: "at-apercu-bande", style: `height:${(1360 / 1920) * 100}%` }, morceau(x.cadre, x.jeu, 1080 / 1360)));
      } else {
        st = 960;
        boite.append(el("div", { class: "at-apercu-flou", style: `background-image:url("${lienSur(x.cadre)}")` }),
          el("div", { class: "at-apercu-bande milieu", style: `height:${(608 / 1920) * 100}%;top:${(252 / 1920) * 100}%` }, morceau(x.cadre, x.jeu, 1080 / 608)),
          el("div", { class: "at-apercu-bande milieu", style: `height:${(608 / 1920) * 100}%;top:${(1060 / 1920) * 100}%` }, lui(`L'écran de ${x.duo.nom}`)));
      }
    } else if (x.mise === "cam-jeu") {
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
    // à deux vues, le nom de chacun est écrit en bas de sa cam (la case de l'autre le dit déjà)
    if (!(x.duo?.voulu && x.mise !== "centre")) boite.append(el("span", { class: "at-apercu-credit", text: `twitch: ${x.chaine}` }));
    return boite;
  }
  function etatEdition(k) {
    const cam = k.cam || k.camChaine || { x: 0.68, y: 0.6, l: 0.3, h: 0.38 };
    return {
      id: k.id, titreLive: k.titreLive || "", nomChaine: k.nomChaine || k.chaine, chaine: k.chaine, video: k.video || "", image: k.image || "", etat: k.etat, avance: k.avance || 0, etape: k.etape || "", note: k.note || "",
      mots: (k.mots || []).map((m) => m.texte), accroche: k.accroche || "", titre: k.titre || "",
      debut: k.debut, fin: k.fin, dureeLive: k.dureeLive || 0, debut0: k.debut, fin0: k.fin,
      mise: k.mise, style: k.style, zoom: Boolean(k.zoom), blancs: Boolean(k.blancs), cadre: k.cadre || "", modifications: k.modifications ?? 0,
      sonJeu: k.sonJeu || "normal", sonJeuFait: k.sonJeuFait || "normal",
      action: k.action !== false, actionConnue: "action" in k, actionFaite: Boolean(k.actionFaite),
      cam: { ...cam }, jeu: { ...(k.jeu || k.jeuChaine || { x: 0, y: 0, l: 1, h: 1 }) }, vertical: { ...(k.vertical || VERTICAL_DEFAUT) },
      camChaine: k.camChaine || null, jeuChaine: k.jeuChaine || null, propres: { cam: Boolean(k.cam), jeu: Boolean(k.jeu), vertical: Boolean(k.vertical) },
      touche: {}, remettre: false,
      // le hook : dans le clip sans le hook (0 = le début du clip) ; hookFait = sa durée devant le clip
      hook: k.hook ? { debut: k.hook.debut, fin: k.hook.fin, texte: k.hook.texte || "", pourquoi: k.hook.pourquoi || "", par: k.hook.par || "" } : null,
      // (bot 1.74.0) les deux vues : { nom, voulu, fait, son, suit } ; vues : [{ t, vue }] dans le clip sans le hook
      duo: k.duo ? { ...k.duo } : null, vues: (k.vues || []).map(([t, , vue]) => ({ t, vue })), vuesTouche: false, duoTouche: false, sonDuo: k.duo?.son || "",
      hookFait: Number(k.hookFait) || 0, dureeClip: Number(k.dureeClip) || Number(k.duree) || 0, hookPossible: k.hookPossible !== false, hookConnu: "hookPossible" in k, hookMode: null,
    };
  }
  async function pageEdition(id) {
    document.body.classList.add("at-mode-edition");
    const page = $("at-edition");
    page.hidden = false;
    const boite = $("at-edition-contenu");
    // (bot 1.67.0) l'atelier aussi (en même temps) : la liste des emojis de l'accroche et les outils du bot
    const [d, moi] = await Promise.all([appeler("clip", { clip: id }), etat.moi ? null : appeler("moi")]);
    if (moi && !moi.erreur) etat.moi = moi;
    if (d.erreur === "connexion") return vider(boite, el("div", { class: "carte" }, el("p", { text: "Connecte-toi avec Discord pour éditer tes clips." }), el("div", { class: "fm-actions" }, el("a", { class: "btn btn-plein", href: "/api/auth/login?retour=clips", text: "Se connecter avec Discord" }))));
    if (d.erreur) return vider(boite, message(d.texte || "Ce clip est introuvable.", true));
    let x = etatEdition(d.clip);
    let attente = null;
    const ecran = el("div", { class: "at-edition-ecrans" });
    const reglages = el("div", { class: "at-edition-reglages" });
    const barre = el("div", { class: "at-edition-barre" });
    const rendreEcrans = () => vider(ecran,
      el("figure", {}, apercuCadrage(x), el("figcaption", { text: "Aperçu du cadrage" })),
      el("figure", {}, ...(() => {
        if (!lienSur(x.video)) { x.videoEl = null; return [el("div", { class: "at-attente" }, "Le clip arrive…"), el("figcaption", { text: "Le clip actuel" })]; }
        const l = lecteurClip(x);
        l.video.preload = "metadata";
        x.videoEl = l.video;
        return [l.video, el("figcaption", { text: "Le clip actuel" })];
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
    const aideCadre = { "cam-jeu": "Glisse le cadre rose sur la cam et le violet sur le jeu ; tire le rond pour agrandir. L'aperçu suit.", jeu: "Le cadre violet est la partie du jeu montrée au milieu, sur le fond flou.", centre: "Le cadre jaune est ce qui reste dans le clip vertical. Sans y toucher, le cadre suit la tête tout seul (bot 1.65.1) ; si tu le places, il reste où tu le mets." };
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
      blocDuo(),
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
        el("h3", { text: "Accroche" }),
        champAccroche({ libelle: "Le texte des 3 premières secondes", valeur: x.accroche, surChange: (v) => { x.accroche = v; } })),
      el("section", { class: "carte at-edition-bloc" },
        el("h3", { text: "Montage" }),
        el("div", { class: "at-cases" },
          el("label", { class: "at-case" }, el("input", { type: "checkbox", checked: x.zoom, onchange: (e) => { x.zoom = e.target.checked; } }), el("span", {}, el("strong", { text: "Zooms sur les cris" }), el("small", { text: "Un zoom sec sur la cam (ou le jeu) aux moments les plus forts." }))),
          el("label", { class: "at-case" }, el("input", { type: "checkbox", checked: x.blancs, onchange: (e) => { x.blancs = e.target.checked; } }), el("span", {}, el("strong", { text: "Couper les blancs et les « euh »" }), el("small", { text: "Les « euh », les bégaiements et les silences sont enlevés dans tout le clip, comme dans un montage. Les sous-titres suivent." }))),
          // (bot 1.70.0) le zoom qui suit l'action ; fait ou pas (il faut « Jeu en grand » et une action assez nette)
          x.actionConnue ? el("label", { class: "at-case" }, el("input", { type: "checkbox", checked: x.action, onchange: (e) => { x.action = e.target.checked; } }), el("span", {}, el("strong", { text: "Le zoom suit l'action" }), el("small", { text: x.etat === "pret" && x.action && x.mise === "jeu" && !x.actionFaite ? "Aucune action assez nette dans ce clip : le cadre est resté fixe." : "En mise « Jeu en grand » : le cadre se resserre là où ça bouge dans le jeu (un combat, un kill), puis revient au plan large. Les zooms sur les cris ne s'ajoutent pas." }))) : null),
        voixOk() ? el("div", { class: "at-champ" }, el("strong", { class: "at-sous-titre", text: "Le son du jeu" }), radio("sonJeu", SONS_JEU),
          el("p", { class: "at-aide", text: x.etat === "pret" && x.sonJeu !== "normal" && x.sonJeuFait === "normal" ? "⚠️ La voix n'a pas pu être séparée pour ce clip : il a gardé le son du live. Refais le clip pour réessayer." : AIDE_SON_JEU })) : null));
    // ---------- (bot 1.74.0) les deux vues : quand on passe de ton écran au sien ----------
    // la barre montre le clip du début à la fin, une couleur par écran ; dessous, chaque changement se règle au dixième
    function blocDuo() {
      const q = x.duo;
      if (!q) return null;
      const actif = q.voulu && x.mise !== "centre", total = x.dureeClip || 1, noms = { ...NOM_VUE, pote: `L'écran de ${q.nom}` };
      const change = () => { x.vuesTouche = true; rendreReglages(); };
      const fin = (i) => (i + 1 < x.vues.length ? x.vues[i + 1].t : total);
      const allerA = (t) => { if (x.videoEl) { x.videoEl.currentTime = Math.max(0, t + x.hookFait); x.videoEl.play().catch(() => {}); } };
      const barreVues = el("div", { class: "at-vues", role: "group", "aria-label": "Les écrans montrés, du début à la fin du clip" }, x.vues.map((v, i) => el("button", {
        type: "button", class: `at-vue ${v.vue}`, style: `flex-grow:${Math.max(0.3, fin(i) - v.t)}`, title: `${noms[v.vue]}, de ${secondes(v.t)} à ${secondes(fin(i))}`, "aria-label": `Revoir ${noms[v.vue]}, à ${secondes(v.t)}`, onclick: () => allerA(v.t) })));
      const bouge = (i, d) => { x.vues[i].t = Math.round(Math.max(x.vues[i - 1].t + 1, Math.min(fin(i) - 1, x.vues[i].t + d)) * 10) / 10; change(); };
      const lignes = el("ol", { class: "at-vues-liste" }, x.vues.map((v, i) => el("li", {},
        el("i", { class: `at-vue-point ${v.vue}`, "aria-hidden": "true" }),
        i ? el("div", { class: "at-temps" }, el("div", { class: "at-pas" }, el("button", { type: "button", "aria-label": `Changement ${i} plus tôt`, text: "−", onclick: () => bouge(i, -0.2) })), el("output", { text: secondes(v.t) }), el("div", { class: "at-pas" }, el("button", { type: "button", "aria-label": `Changement ${i} plus tard`, text: "+", onclick: () => bouge(i, 0.2) })))
          : el("span", { class: "at-vues-debut", text: "Au début" }),
        el("select", { class: "at-texte", "aria-label": `Écran montré à ${secondes(v.t)}`, onchange: (e) => { x.vues[i].vue = e.target.value; change(); } }, ["moi", "deux", "pote"].map((w) => el("option", { value: w, selected: v.vue === w, text: noms[w] }))),
        i ? el("button", { type: "button", class: "at-vue-oter", "aria-label": `Enlever ce changement (${secondes(v.t)})`, title: "Enlever ce changement", text: "×", onclick: () => { x.vues.splice(i, 1); change(); } }) : el("span"))));
      const ajouter = () => {
        const t = Math.round(((x.videoEl?.currentTime || 0) - x.hookFait) * 10) / 10;
        const i = x.vues.findLastIndex((v) => v.t <= t);
        if (i < 0 || t - x.vues[i].t < 1 || fin(i) - t < 1) return vider(info, message("Mets la vidéo au moment voulu, à plus d'une seconde d'un autre changement, puis clique ici.", true));
        x.vues.splice(i + 1, 0, { t, vue: x.vues[i].vue === "pote" ? "moi" : "pote" });
        change();
      };
      const info = el("div", { "aria-live": "polite" });
      return el("section", { class: "carte at-edition-bloc" },
        el("h3", { text: `Les deux vues avec ${q.nom}` }),
        el("label", { class: "at-case" }, el("input", { type: "checkbox", checked: q.voulu, onchange: (e) => { q.voulu = e.target.checked; x.duoTouche = true; rendreReglages(); rendreEcrans(); } }), el("span", {}, el("strong", { text: "Montrer aussi son écran et sa cam" }), el("small", { text: "Décoché : un clip solo, comme les autres." }))),
        x.mise === "centre" ? el("p", { class: "at-aide", text: "Avec « Recadré en vertical », le clip est en solo. Choisis « Cam en haut, jeu en bas » pour les deux vues." })
          : x.mise === "jeu" && actif ? el("p", { class: "at-aide", text: "Avec « Jeu en grand », les deux écrans sont l'un au-dessus de l'autre tout le long : rien ne change de place." })
          : actif && x.vues.length ? [barreVues, el("p", { class: "at-aide", text: "Clique sur une couleur pour revoir ce moment dans le clip actuel." }), lignes, info,
            el("div", { class: "fm-actions" }, el("button", { type: "button", class: "btn btn-contour btn-petit", text: "Changer d'écran ici", title: "Mets la vidéo du clip actuel au moment voulu, puis clique ici", onclick: ajouter }))]
          : actif && !q.fait ? el("p", { class: "at-aide", text: `La vue de ${q.nom} n'est pas encore dans ce clip : refais-le pour la mettre.` }) : null,
        actif && q.suit ? el("div", { class: "at-champ" }, el("strong", { class: "at-sous-titre", text: "Le son" }), radio("sonDuo", [["suit", "Le son de l'écran qu'on voit"], ["moi", "Ton son tout le long"]])) : null);
    }
    // ---------- le hook : le moment le plus fort, montré au tout début ----------
    const secondes = (t) => `${Math.floor(t / 60)}:${(t % 60).toFixed(1).padStart(4, "0")}`;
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
    const rendreBarre = (texte = "", erreur = false) => {
      const enCours = x.etat === "file" || x.etat === "en cours";
      vider(barre,
        el("div", { class: "at-edition-etat" },
          enCours ? el("span", { text: x.etat === "file" ? "Dans la file du bot…" : `${x.etape || "Le bot refait le clip"}… ${x.avance} %` })
            : el("span", { text: x.modifications > 0 ? `${x.modifications} modification${x.modifications > 1 ? "s" : ""} possible${x.modifications > 1 ? "s" : ""} pour ce clip` : "Plus de modification possible pour ce clip." }),
          enCours ? el("div", { class: "at-barre" }, el("i", { style: `width:${x.avance}%` })) : null,
          texte ? message(texte, erreur) : x.note && !enCours ? message(x.note) : null),
        el("div", { class: "fm-actions" },
          el("a", { class: "btn btn-contour btn-petit", href: "/clips#at-t-mes", text: "← Tes clips" }),
          el("button", { type: "button", class: "btn btn-plein", text: "Refaire le clip", "aria-disabled": enCours ? "true" : null, onclick: refaire })));
    };
    async function refaire() {
      if (x.etat === "file" || x.etat === "en cours") return;
      const envoi = { clip: x.id, mots: x.mots, accroche: x.accroche, mise: x.mise, style: x.style, zoom: x.zoom, blancs: x.blancs, ...(x.actionConnue ? { action: x.action } : {}), ...(voixOk() ? { sonJeu: x.sonJeu } : {}) };
      if (x.debut !== x.debut0 || x.fin !== x.fin0) Object.assign(envoi, { debut: x.debut, fin: x.fin });
      if (x.remettre) Object.assign(envoi, { cam: null, jeu: null, vertical: null });
      for (const k of ["cam", "jeu", "vertical"]) if (x.touche[k]) envoi[k] = x[k];
      // (bot 1.74.0) les deux vues : seulement ce qui a changé
      if (x.duo) {
        if (x.duoTouche) envoi.duo = x.duo.voulu;
        if (x.vuesTouche) envoi.vues = x.vues;
        if (x.duo.suit && x.sonDuo !== x.duo.son) envoi.sonDuo = x.sonDuo;
      }
      if (x.hookMode === "auto") envoi.hook = "auto";
      else if (x.hookMode === "aucun") envoi.hook = null;
      else if (x.hookMode === "manuel" && x.hook) envoi.hook = { debut: x.hook.debut, fin: x.hook.fin };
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
    const a = etat.analyse;
    // (bot 1.74.0) la réponse peut aussi être donnée sur Discord ; et la vue du pote se pose après l'analyse
    const attenteAnalyse = a && (["file", "en cours", "attente", "question"].includes(a.etat) || ["file", "en cours", "attente"].includes(a.collab?.etat));
    const attenteClips = etat.clips.some((c) => c.etat === "file" || c.etat === "en cours");
    if (!attenteAnalyse && !attenteClips) return;
    etat.sonde = setTimeout(async () => {
      if (attenteAnalyse) {
        const vod = etat.vod, d = await appeler("analyse", { vod });
        // redessiné seulement si quelque chose a bougé : ce qu'il est en train de cocher ne saute pas
        if (d.analyse && etat.vod === vod && JSON.stringify(d.analyse) !== JSON.stringify(etat.analyse)) {
          const fini = d.analyse.etat === "pret" && etat.analyse?.etat !== "pret";
          etat.analyse = d.analyse;
          rendreMoments();
          if (fini) chargerLives();
        }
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
    chargerDirect();
  }

  // (bot 1.64.0) EN DIRECT : qui est sur la page, ce que le bot fabrique et pour qui, la file, les dernières 24 h.
  // Rafraîchi toutes les 5 s (30 s quand l'onglet est caché) ; avec un bot plus ancien, le panneau reste caché.
  let minuteurDirect = null;
  async function chargerDirect() {
    clearTimeout(minuteurDirect);
    const d = await appeler("direct");
    if (!d.direct) { if (d.erreur !== "reseau") $("at-direct").hidden = true; else minuteurDirect = setTimeout(chargerDirect, 15_000); return; }
    rendreDirect(d.direct);
    minuteurDirect = setTimeout(chargerDirect, document.hidden ? 30_000 : 5000);
  }
  document.addEventListener("visibilitychange", () => { if (!document.hidden && !$("at-direct").hidden) chargerDirect(); });
  function rendreDirect(x) {
    const heure = (t) => new Date(t).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });
    // toi : « Tu analyses », « Tu as lancé »
    const nom = (q) => el("strong", { class: q?.toi ? "at-qui toi" : q?.bot ? "at-qui bot" : "at-qui", text: q?.toi ? "Tu" : q?.nom || "?" });
    const travail = (w) => w.type === "duo" ? [nom(w.qui), ` ${w.qui?.toi ? "poses" : "pose"} les deux vues sur « ${w.titre} »`]
      : w.type === "analyse"
      ? [nom(w.qui), ` ${w.qui?.toi ? "analyses" : "analyse"} « ${w.titre} »`, w.chaine ? ` (${w.chaine})` : ""]
      : [nom(w.qui), ` ${w.qui?.toi ? "fabriques" : "fabrique"} un clip${w.duree ? ` de ${w.duree} s` : ""}${w.live ? ` dans « ${w.live} »` : ""}`, w.chaine ? ` (${w.chaine})` : ""];
    const ETATS = { pret: ["ok", "prêt"], erreur: ["attention", "raté"], "en cours": ["", "en cours"], file: ["", "en attente"], attente: ["", "en pause"] };
    const e = x.enCours;
    vider($("at-direct"),
      el("div", { class: "at-direct-tete" }, el("h3", { text: "En direct" }), el("span", { class: "at-aide", text: `mis à jour à ${heure(x.maintenant)}` })),
      e ? el("div", { class: "at-direct-bloc" },
        el("p", { class: "at-direct-maintenant" }, el("span", { "aria-hidden": "true", text: e.type === "analyse" ? "🧠 " : "✂️ " }), ...travail(e)),
        el("p", { class: "at-aide", text: `${e.etape || "Ça démarre"} · ${e.avance} %${e.depuis ? ` · commencé ${ilYa(e.depuis)}` : ""}` }),
        el("div", { class: "at-barre", role: "progressbar", "aria-label": "Avancement du travail en cours", "aria-valuenow": e.avance, "aria-valuemin": 0, "aria-valuemax": 100 }, el("i", { style: `width:${e.avance}%` })))
        : el("p", { class: "at-aide", text: "Le bot ne fabrique rien en ce moment." }),
      x.file.length ? el("div", { class: "at-direct-bloc" }, el("h4", { text: `En attente (${x.file.length})` }),
        el("ol", { class: "at-direct-liste" }, x.file.map((w) => el("li", {}, ...travail(w))))) : null,
      x.enPause.length ? el("div", { class: "at-direct-bloc" }, el("h4", { text: "En pause" }),
        el("ul", { class: "at-direct-liste" }, x.enPause.map((p) => el("li", {}, nom(p.qui), ` « ${p.titre} » : ${p.etape}`)))) : null,
      el("div", { class: "at-direct-bloc" }, el("h4", { text: "Sur la page en ce moment" }),
        x.presents.length ? el("ul", { class: "at-direct-liste" }, x.presents.map((p) => el("li", {}, nom(p), ` ${p.page}${p.live ? ` (« ${p.live} »)` : ""}`)))
          : el("p", { class: "at-aide", text: "Aucun clippeur sur l'atelier depuis 2 minutes." })),
      x.aujourdhui.length ? el("div", { class: "at-direct-bloc" }, el("h4", { text: "Aujourd'hui" }),
        el("ul", { class: "at-direct-liste" }, x.aujourdhui.map((q) => el("li", {}, q.toi ? el("strong", { class: "at-qui toi", text: "Toi" }) : nom(q), ` : ${q.clips} clip${q.clips > 1 ? "s" : ""}, ${q.analyses} analyse${q.analyses > 1 ? "s" : ""}`)))) : null,
      el("details", { class: "at-direct-bloc" }, el("summary", { text: `Les dernières 24 h (${x.journal.length})` }),
        x.journal.length ? el("ul", { class: "at-direct-liste" }, x.journal.map((j) => {
          const [cl, mot] = ETATS[j.etat] || ["", j.etat || ""];
          return el("li", {}, el("span", { class: "at-direct-heure", text: heure(j.t) }), nom(j.qui), ` ${j.qui?.toi ? "as" : "a"} lancé ${j.texte}${j.chaine ? ` (${j.chaine})` : ""} `, mot ? el("span", { class: `at-pastille ${cl}`, text: mot }) : null);
        })) : el("p", { class: "at-aide", text: "Rien dans les dernières 24 h." })));
    $("at-direct").hidden = false;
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
    // (bot 1.63.0) le début et la fin du live, où le bot ne cherche pas de moments
    const ignorerDebut = el("input", { class: "at-texte", type: "number", min: 0, max: 60, value: auto.ignorerDebut ?? 15, style: "width:90px;flex:none", "aria-label": "Minutes mises de côté au début du live" });
    const ignorerFin = el("input", { class: "at-texte", type: "number", min: 0, max: 60, value: auto.ignorerFin ?? 10, style: "width:90px;flex:none", "aria-label": "Minutes mises de côté à la fin du live" });
    const m = d.moteur || {};
    // (bot 1.62.0) le plafond de toute l'IA du mois : l'atelier et l'IA du chat ensemble
    const b = d.budget;
    const usd = (x) => `${(Number(x) || 0).toLocaleString("fr-FR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} $`;
    const part = b?.plafond ? Math.min(100, Math.round((100 * b.total) / b.plafond)) : 0;
    const blocBudget = b?.plafond ? el("div", { class: "at-budget" },
      el("p", {}, el("strong", { text: `L'IA ce mois-ci : ${usd(b.total)} sur ${usd(b.plafond)}` }), el("span", { class: "at-aide", text: ` (l'atelier ${usd(b.atelier)}, le chat ${usd(b.chat)})` })),
      el("div", { class: `at-barre${b.atteint ? " pleine" : ""}`, role: "progressbar", "aria-label": "Le plafond de l'IA du mois", "aria-valuenow": part, "aria-valuemin": 0, "aria-valuemax": 100 }, el("i", { style: `width:${part}%` })),
      el("p", { class: "at-aide", text: b.atteint
        ? "Plafond atteint : jusqu'au 1er du mois, les moments sont trouvés sans l'IA et le chat répond avec ses répliques toutes prêtes."
        : "Quand il reste peu, une IA moins chère prend le relais pour les clips. Les lives des potes ne prennent pas les 30 derniers pour cent : ils sont gardés pour les tiens." }))
      : null;
    const carteReglages = el("div", { class: "carte" },
      el("h3", { text: "Réglages et file d'attente" }),
      blocBudget,
      el("label", { class: "at-champ" }, el("span", { text: "Clips par jour pour chaque clippeur (toi : sans limite)" }),
        el("div", { class: "at-ligne" }, parJour, el("button", { type: "button", class: "btn btn-plein btn-petit", text: "Enregistrer", onclick: async () => { const x = await appeler("reglages", { parJour: Math.round(Number(parJour.value)) }); if (!x.erreur) { etat.admin = x; rendreAdmin(); } } }))),
      el("label", { class: "at-case" }, autoAnalyse,
        el("span", {}, el("strong", { text: "Analyser mes lives tout seul" }), el("small", { text: "Dès qu'un de tes lives est fini, le bot l'analyse (il regarde toutes les 5 min) : tes moments sont prêts sans rien faire. Les lives de tes potes sont analysés seulement quand quelqu'un clique sur « Analyser »." }))),
      el("label", { class: "at-champ" }, el("span", { text: "Après chacun de tes lives, tes meilleurs moments montés tout seuls (0 pour arrêter)" }),
        el("div", { class: "at-ligne" }, autoClips, el("span", { class: "at-aide", text: "clips, puis un message privé quand ils sont prêts" }))),
      auto.ignorerDebut !== undefined ? el("div", { class: "at-champ" }, el("span", { text: "Pas de moments au début ni à la fin du live (les bonjours, les au revoir, le raid)" }),
        el("div", { class: "at-ligne" }, ignorerDebut, el("span", { class: "at-aide", text: "min au début" }), ignorerFin, el("span", { class: "at-aide", text: "min à la fin (15 % du live au plus de chaque côté)" }))) : null,
      el("div", { class: "fm-actions" }, el("button", { type: "button", class: "btn btn-plein btn-petit", text: "Enregistrer le tout automatique", onclick: async () => {
        const minutesDe = (champ, defaut) => { const x = Math.round(Number(champ.value)); return Number.isFinite(x) ? Math.max(0, Math.min(60, x)) : defaut; };
        const x = await appeler("reglages", { autoAnalyse: autoAnalyse.checked, autoClips: Math.max(0, Math.min(10, Math.round(Number(autoClips.value) || 0))), ...(auto.ignorerDebut !== undefined ? { ignorerDebut: minutesDe(ignorerDebut, 15), ignorerFin: minutesDe(ignorerFin, 10) } : {}) });
        if (!x.erreur) { etat.admin = x; rendreAdmin(); }
      } })),
      el("div", { class: "at-etat" },
        el("span", { class: `at-pastille ${m.sousTitres ? "ok" : "attention"}`, text: m.sousTitres ? `✓ Sous-titres (${m.modele})` : "Sous-titres : lance installer-clips.sh" }),
        el("span", { class: `at-pastille ${m.telechargements ? "ok" : "attention"}`, text: m.telechargements ? "✓ Adresse sécurisée" : "Adresse sécurisée : lance installer-mer.sh" }),
        el("span", { class: `at-pastille ${m.ia ? "ok" : ""}`, text: m.ia ? "✓ Accroches par l'IA" : "Accroches : sans IA" }),
        el("span", { class: `at-pastille ${m.iaMoments ? "ok" : ""}`, text: !m.iaMoments ? "L'IA n'écoute pas les moments (CLE_IA et sous-titres)"
          : m.iaLit ? "✓ L'IA lit tout le live, puis regarde et coupe les meilleurs moments"
          : m.iaVoit ? (m.iaEcoute ? "✓ L'IA écoute, regarde et coupe les moments" : "✓ L'IA regarde et coupe les moments (sans sous-titres, elle n'écoute pas)")
          : "✓ L'IA écoute les moments" }),
        // (bot 1.65.0) les outils gratuits : les rires et les cris, les visages, l'image qui change, la cam plus nette
        m.outils ? el("span", { class: `at-pastille ${m.outils.rires && m.outils.visages ? "ok" : "attention"}`, text: m.outils.rires && m.outils.visages
          ? `✓ Outils gratuits : rires et cris, visages${m.outils.yunet ? "" : " (sans YuNet)"}${m.outils.images ? ", image qui change" : ""}${m.outils.nettete ? ", cam plus nette" : ""}`
          : "Outils gratuits : lance installer-outils.sh" }) : null),
      d.file.length ? el("ol", { class: "at-file" }, d.file.map((j) => el("li", { text: `${j.enCours ? "▶" : "⏳"} ${j.type === "analyse" ? "Analyse" : j.type === "duo" ? "Deux vues" : "Clip"} · ${j.quoi}${j.enCours ? ` · ${j.avance} %` : ""}` })))
        : el("p", { class: "at-aide", text: "Rien dans la file d'attente." }));
    vider($("at-admin-contenu"), carteCertif, carteChaines, carteReglages);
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
        el("button", { type: "button", class: "btn btn-contour btn-petit", text: "🔎 Trouver la cam", title: "Le bot cherche ton visage et le cadre de la cam (gratuit), l'IA seulement s'il ne trouve pas ; tu vérifies avant d'enregistrer", onclick: async (e) => {
          e.currentTarget.setAttribute("aria-disabled", "true");
          vider(info, el("p", { class: "note", text: etat.admin?.moteur?.outils?.visages ? "Le bot cherche la cam sur l'image du live…" : "L'IA regarde l'image du live…" }));
          const x = await appeler("chaine-cam-auto", { login: c.login });
          if (x.erreur) return vider(info, message(x.texte, true));
          etat.admin = x;
          etat.camProposee = x.proposition;
          rendreAdmin();
          const apres = $("at-cam-info");
          if (apres) vider(apres, message(x.proposition?.source === "visage" ? "Le bot a trouvé la cam autour de ton visage (gratuit). Ajuste le cadre si besoin, puis enregistre." : "Voilà où l'IA voit la cam. Ajuste le cadre si besoin, puis enregistre."));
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
