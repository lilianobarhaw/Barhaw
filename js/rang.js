// DEVINE LE RANG (la page /jeu-live, jeu n° 3), pour tous les streameurs de League of Legends. Deux façons de jouer :
//   · un clip de LA BANQUE : des clips envoyés par les joueurs eux-mêmes (un lien YouTube et leur vrai rang, validés par
//     Liliano, gardés par le bot : lib/clips-rang.js). La régie en tire un au hasard, il passe dans la page OBS (muet
//     dans l'aperçu de la régie), et le vrai rang se révèle d'un clic ;
//   · TON clip : tu le passes dans ton live comme tu veux, et tu cliques toi-même sur le vrai rang.
// Le chat tape le rang qu'il croit, de Fer à Challenger (en français, en anglais ou en raccourci : « plat », « diam »,
// « gm »…), une voix par personne et par clip. 2 points pour le bon rang, 1 à un rang près : le classement du live
// s'affiche dans OBS (le même lien que les autres jeux) et s'efface à la fin. Le streameur ne vote pas.
// Plus bas sur la page : la banque de clips (envoyer le sien avec un compte Discord, ses clips, et pour Liliano la
// validation). Les badges de rang sont dessinés par le site (js/jeux-ecran.js), pas les emblèmes du jeu.

import { $, el, vider, pluriel, nombre, garder, relire, reduit, lire, toast, ouvrirDirect } from "/js/jeux-commun.js";
import { creerEcranRang, badgeRang } from "/js/jeux-ecran.js";
import { RANGS, lireRang, rangDuChat, pointsRang, lireLienYouTube } from "/js/jeux-regles.js";

const DUREES = [20, 30, 45, 60, 0]; // 0 : le vote reste ouvert jusqu'à ce que le streameur le ferme
const CONNEXION = "/api/auth/login?retour=jeu-live";
const app = () => $("jl-rang-app");
const miniature = (yt) => `https://i.ytimg.com/vi/${yt}/mqdefault.jpg`;
const lienYouTube = (c) => `https://www.youtube.com/watch?v=${c.yt}${c.debut ? `&t=${c.debut}s` : ""}`;
const nomDuClip = (c) => [c.pseudo ? `Le clip de ${c.pseudo}` : "Un clip de la banque", c.champion].filter(Boolean).join(" · ");
let partie = null;
let parties = 0;

// les demandes de la banque de clips au site (au nom du compte Discord connecté)
async function agirRang(action, extra = {}) {
  try {
    const r = await fetch("/api/sons", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ jeu: "rang", action, ...extra }), signal: AbortSignal.timeout(15_000) });
    const j = await r.json().catch(() => ({}));
    return r.ok ? j : { erreur: j.erreur || "reseau", texte: j.texte || "Le site ne répond pas, réessaie." };
  } catch { return { erreur: "reseau", texte: "Impossible de joindre le site. Vérifie ta connexion." }; }
}

function vueDepart() {
  const z = app();
  if (!z) return;
  vider(z, el("div", { class: "carte jl-rang-depart" },
    el("div", { class: "jl-rang-badges", "aria-hidden": "true" }, RANGS.map((_, r) => badgeRang(r, "mini"))),
    el("div", {},
      el("h3", { text: "Prêt pour les clips ?" }),
      el("p", { class: "jl-sous", text: "Ouvre la régie : tu branches ton chat Twitch, tu mets le lien OBS (le même que pour les autres jeux), puis tu tires un clip de la banque (ou tu passes le tien), le chat vote, et tu révèles." })),
    el("button", { type: "button", class: "btn btn-plein", onclick: lancer, text: "Ouvrir la régie" })));
}

// =====================================================================================================================
// LA RÉGIE
// =====================================================================================================================
function lancer() {
  const P = {
    n: ++parties, clip: 1, nom: "", phase: "attente", votes: Array(10).fill(0), votants: new Map(), fin: 0,
    duree: relire("jl-rang-duree") !== null && DUREES.includes(Number(relire("jl-rang-duree"))) ? Number(relire("jl-rang-duree")) : 30,
    vrai: null, trouve: null, mediane: null, scores: new Map(), plus: new Map(), minuteur: null,
    banque: null, vus: [], lecture: 0, total: null, tirage: false,
  };
  partie = P;
  const direct = ouvrirDirect({
    surMessage: (m) => voter(m),
    surQuitter: () => { if (partie === P) { clearTimeout(P.minuteur); partie = null; vueDepart(); toast("Devine le rang s'arrête : tu as lancé un autre jeu."); } },
  });
  lire("/api/sons?rang=1").then((r) => { if (Number.isInteger(r?.total)) { P.total = r.total; if (partie === P && P.phase === "attente") dessiner(); } });

  // ---------- l'écran (le même que dans OBS ; ici, le clip passe sans le son) ----------
  const cadre = el("div", { class: "jl-ecran-cadre" });
  const ecran = creerEcranRang(cadre, { confettis: !reduit, muet: true });
  const ajuster = () => { const l = cadre.clientWidth; if (l) ecran.element.style.fontSize = `${l / 128}px`; };
  new ResizeObserver(ajuster).observe(cadre);
  const classement = (n) => [...P.scores.values()].sort((a, b) => b.points - a.points || a.le - b.le).slice(0, n)
    .map((x) => ({ nom: x.nom, points: x.points, plus: P.phase === "revele" ? P.plus.get(x.id) || 0 : 0 }));
  function etatEcran() {
    return {
      jeu: "rang", v: 1, clip: P.clip, nom: P.nom, phase: P.phase, votes: [...P.votes],
      reste: P.phase === "vote" && P.fin ? Math.max(0, P.fin - Date.now()) : 0, duree: P.duree,
      vrai: P.phase === "revele" ? P.vrai : null, mediane: P.phase === "revele" ? P.mediane : null, trouve: P.phase === "revele" ? P.trouve : null,
      video: P.phase === "clip" && P.banque ? { yt: P.banque.yt, debut: P.banque.debut, n: P.lecture } : null,
      top: classement(7),
    };
  }
  function publier() {
    const e = etatEcran();
    ecran.maj(e);
    direct.envoyer(e);
    dessiner();
  }
  // les votes arrivent vite : l'écran est mis à jour 4 fois par seconde au plus
  let envoi = null;
  function publierBientot() {
    dessinerVotes();
    if (etatVote) etatVote.textContent = texteVote();
    if (!envoi) envoi = setTimeout(() => { envoi = null; if (partie === P) { const e = etatEcran(); ecran.maj(e); direct.envoyer(e); } }, 250);
  }

  // ---------- le jeu ----------
  function voter({ id, nom, texte, streameur }) {
    if (partie !== P || P.phase !== "vote" || streameur || P.votants.has(id)) return;
    if (P.fin && Date.now() > P.fin) return;
    const r = lireRang(texte);
    if (r < 0) return;
    P.votants.set(id, { r, nom });
    P.votes[r] += 1;
    publierBientot();
  }
  // un clip de la banque, pas encore vu pendant ce live
  async function tirer() {
    if (P.tirage || (P.phase !== "attente" && P.phase !== "clip")) return;
    P.tirage = true;
    dessiner();
    const r = await lire(`/api/sons?rang=tirer&sauf=${P.vus.join(",")}`);
    P.tirage = false;
    if (partie !== P) return;
    if (r?.clip?.yt) {
      P.banque = r.clip;
      P.vus.push(r.clip.id);
      P.nom = nomDuClip(r.clip);
      P.lecture = 0;
      if (P.phase === "clip") P.phase = "attente";
      publier();
    } else {
      toast(r?.vide ? (P.vus.length ? "Tu as vu tous les clips de la banque pendant ce live." : "La banque de clips est vide pour l'instant.") : "Le bot ne répond pas : la banque de clips revient dans un moment.", true);
      dessiner();
    }
  }
  function lancerClip() {
    if (!P.banque || (P.phase !== "attente" && P.phase !== "clip")) return;
    P.lecture += 1;
    P.phase = "clip";
    publier();
  }
  function ouvrirVote() {
    if (P.phase !== "attente" && P.phase !== "clip") return;
    clearTimeout(P.minuteur);
    Object.assign(P, { phase: "vote", votes: Array(10).fill(0), vrai: null, trouve: null, mediane: null, fin: P.duree ? Date.now() + P.duree * 1000 : 0 });
    P.votants.clear();
    P.plus.clear();
    if (P.duree) P.minuteur = setTimeout(fermerVote, P.duree * 1000 + 50);
    publier();
  }
  function fermerVote() {
    if (P.phase !== "vote") return;
    clearTimeout(P.minuteur);
    P.phase = "ferme";
    publier();
  }
  function reveler(vrai) {
    if (P.phase !== "vote" && P.phase !== "ferme") return;
    clearTimeout(P.minuteur);
    let exacts = 0;
    let proches = 0;
    P.plus.clear();
    for (const [id, v] of P.votants) {
      const p = pointsRang(v.r, vrai);
      if (p === 2) exacts += 1; else if (p === 1) proches += 1;
      if (!p) continue;
      const x = P.scores.get(id) || { id, nom: v.nom, points: 0, le: 0 };
      x.nom = v.nom || x.nom;
      x.points += p;
      x.le = Date.now();
      P.scores.set(id, x);
      P.plus.set(id, p);
    }
    Object.assign(P, { phase: "revele", vrai, mediane: rangDuChat(P.votes), trouve: { exacts, proches, total: P.votants.size } });
    publier();
  }
  function clipSuivant() {
    clearTimeout(P.minuteur);
    Object.assign(P, { clip: P.clip + 1, nom: "", phase: "attente", votes: Array(10).fill(0), vrai: null, trouve: null, mediane: null, fin: 0, banque: null, lecture: 0 });
    P.votants.clear();
    P.plus.clear();
    champNom.value = "";
    publier();
  }
  function remettreAZero() {
    if (!window.confirm("Remettre le classement du live à zéro ?")) return;
    P.scores.clear();
    P.plus.clear();
    publier();
  }
  function fermer() {
    if (P.scores.size && !window.confirm("Fermer la régie ? Le classement du live sera effacé.")) return;
    clearTimeout(P.minuteur);
    partie = null;
    direct.fermer();
    vueDepart();
  }

  // ---------- le dessin de la régie ----------
  const champNom = el("input", { class: "jl-champ", maxlength: 50, placeholder: "Un nom pour ton clip (facultatif)", "aria-label": "Le nom de ton clip, montré dans OBS" });
  champNom.addEventListener("input", () => { if (!P.banque) { P.nom = champNom.value.trim().slice(0, 50); publierBientot(); } });
  const zoneClip = el("div", { class: "jl-rang-clip", "aria-live": "polite" });
  const zoneVotes = el("div", { class: "jl-rang-votes" });
  const zoneClassement = el("ol", { class: "jl-bt-classement" });
  const choixDuree = el("select", { class: "jl-select", "aria-label": "Durée du vote" }, DUREES.map((v) => el("option", { value: v, selected: v === P.duree || undefined, text: v ? `${v} s` : "sans limite" })));
  choixDuree.addEventListener("change", () => { P.duree = Number(choixDuree.value); garder("jl-rang-duree", String(P.duree)); });
  let etatVote = null;
  const texteVote = () => (P.phase === "vote" ? `Vote ouvert : ${pluriel(P.votants.size, "vote")}` : `Vote fermé : ${pluriel(P.votants.size, "vote")}.${P.banque ? "" : " Clique sur le vrai rang."}`);
  function dessinerVotes() {
    const total = P.votes.reduce((a, b) => a + b, 0);
    const maxi = Math.max(1, ...P.votes);
    vider(zoneVotes, RANGS.map((x, r) => el("div", { class: `jl-rang-ligne${P.phase === "revele" && P.vrai === r ? " vrai" : ""}` },
      el("i", { class: "jl-rang-pastille", style: `--c:${x.couleur}` }),
      el("span", { class: "jl-rang-nom", text: x.nom }),
      el("span", { class: "jl-rg-barre" }, el("i", { style: `width:${(P.votes[r] / maxi) * 100}%;background:${x.couleur}` })),
      el("b", { text: total ? `${P.votes[r]} (${Math.round((P.votes[r] / total) * 100)} %)` : "0" }))));
  }
  const carteClip = (c) => el("div", { class: "jl-rang-tire" },
    el("img", { src: miniature(c.yt), alt: "", loading: "lazy", referrerpolicy: "no-referrer" }),
    el("div", { class: "jl-ligne-texte" }, el("b", { text: nomDuClip(c) }), el("a", { href: lienYouTube(c), target: "_blank", rel: "noopener", text: "Voir sur YouTube ↗" })));
  function dessiner() {
    etatVote = null;
    const tour = el("p", { class: "jl-rg-tour", text: `Clip n° ${P.clip}${P.nom ? ` · ${P.nom}` : ""}` });
    if (P.phase === "attente") {
      const banque = P.total === 0 ? el("p", { class: "jl-sous", text: "La banque de clips est vide pour l'instant : passe ton propre clip (ou envoies-en plus bas)." })
        : P.banque ? el("div", {}, carteClip(P.banque), el("div", { class: "jl-rg-actions" },
          el("button", { type: "button", class: "btn btn-plein", onclick: lancerClip, text: "▶ Lancer le clip dans OBS" }),
          el("button", { type: "button", class: "btn btn-contour btn-petit", onclick: ouvrirVote, text: "Ouvrir le vote sans le clip" }),
          el("button", { type: "button", class: "jl-lien", onclick: tirer, disabled: P.tirage || undefined, text: "🎲 Un autre" })))
          : el("div", { class: "jl-rg-actions" }, el("button", { type: "button", class: "btn btn-plein", onclick: tirer, disabled: P.tirage || undefined, text: P.tirage ? "Tirage…" : "🎲 Tirer un clip de la banque" }), Number.isInteger(P.total) ? el("span", { class: "jl-sous", text: pluriel(P.total, "clip", "clips") }) : null);
      vider(zoneClip, tour,
        el("p", { class: "jl-etiquette", text: "Un clip de la banque" }), banque,
        P.banque ? null : el("p", { class: "jl-etiquette", text: "Ou ton propre clip" }),
        P.banque ? null : champNom,
        P.banque ? null : el("p", { class: "jl-rg-etat", text: "Lance ton clip dans ton live, puis ouvre le vote : le chat tape le rang qu'il croit." }),
        P.banque ? null : el("div", { class: "jl-rg-actions" }, el("button", { type: "button", class: "btn btn-contour", onclick: ouvrirVote, text: "Ouvrir le vote" })),
        el("label", { class: "jl-rang-duree" }, "Durée du vote ", choixDuree));
    } else if (P.phase === "clip") {
      vider(zoneClip, tour,
        carteClip(P.banque),
        el("p", { class: "jl-rg-etat", text: "Le clip passe dans ta page OBS (l'aperçu ci-contre est muet). Quand il est fini, ouvre le vote." }),
        el("div", { class: "jl-rg-actions" },
          el("button", { type: "button", class: "btn btn-plein", onclick: ouvrirVote, text: "Ouvrir le vote" }),
          el("button", { type: "button", class: "btn btn-contour btn-petit", onclick: lancerClip, text: "↻ Revoir le clip" }),
          el("button", { type: "button", class: "jl-lien", onclick: tirer, disabled: P.tirage || undefined, text: "🎲 Un autre clip" })),
        el("label", { class: "jl-rang-duree" }, "Durée du vote ", choixDuree));
    } else if (P.phase === "vote" || P.phase === "ferme") {
      etatVote = el("p", { class: `jl-rg-etat${P.phase === "vote" ? " vote" : ""}`, text: texteVote() });
      vider(zoneClip, tour, etatVote,
        el("div", { class: "jl-rg-actions" },
          P.phase === "vote" ? el("button", { type: "button", class: "btn btn-contour btn-petit", onclick: fermerVote, text: "Fermer le vote" }) : null,
          P.banque ? el("button", { type: "button", class: "btn btn-plein", onclick: () => reveler(P.banque.rang), text: "Révéler le vrai rang" }) : null),
        P.banque ? null : el("p", { class: "jl-etiquette", text: "Le vrai rang (pour révéler)" }),
        P.banque ? null : el("div", { class: "jl-rang-choix" }, RANGS.map((x, r) => el("button", { type: "button", class: "jl-rang-bouton", style: `--c:${x.couleur}`, onclick: () => reveler(r), title: `Le vrai rang : ${x.nom}` }, badgeRang(r, "mini"), el("span", { text: x.nom })))));
    } else {
      const t = P.trouve || {};
      vider(zoneClip, tour,
        el("p", { class: "jl-rg-etat", text: `C'était ${RANGS[P.vrai].nom} : ${pluriel(t.exacts || 0, "bon rang", "bons rangs")} (+2), ${pluriel(t.proches || 0, "à un rang près", "à un rang près")} (+1), sur ${pluriel(t.total || 0, "vote")}.` }),
        el("div", { class: "jl-rg-actions" }, el("button", { type: "button", class: "btn btn-plein", onclick: clipSuivant, text: "Clip suivant →" })));
    }
    dessinerVotes();
    const top = classement(10);
    vider(zoneClassement, top.length ? top.map((x, i) => el("li", { class: i < 3 ? `place-${i + 1}` : "" }, el("span", { class: "jl-rang", text: String(i + 1) }), el("span", { class: "jl-bt-pseudo", text: x.nom }), el("b", { text: `${nombre(x.points)} pt${x.points > 1 ? "s" : ""}` }))) : el("li", { class: "jl-vide", text: "Personne n'a encore de point." }));
  }
  vider(app(),
    el("div", { class: "jl-titre-vue" }, el("h2", { text: "Devine le rang : la régie" }), el("p", { class: "jl-sous", text: "L'écran ci-dessous, c'est ce que montre ta page OBS. Ton chat tape le rang : fer, bronze, argent, or, plat, émeraude, diam, master, gm ou chall (une voix par personne et par clip)." })),
    el("div", { class: "jl-regie" },
      el("div", { class: "jl-regie-ecran" }, cadre, el("p", { class: "jl-note", text: "Points : 2 pour le bon rang, 1 à un rang près. Le classement s'efface quand tu fermes la régie." })),
      el("div", { class: "jl-regie-cote" },
        direct.blocChat,
        direct.blocObs,
        el("section", { class: "carte jl-rg-bloc" },
          el("h3", { text: "3. Le clip" }),
          zoneClip,
          zoneVotes),
        el("section", { class: "carte jl-rg-bloc" },
          el("h3", { text: "Les meilleurs devins" }),
          zoneClassement,
          el("div", { class: "jl-rg-bas" }, el("button", { type: "button", class: "jl-lien", onclick: remettreAZero, text: "Remettre à zéro" }), el("button", { type: "button", class: "jl-lien", onclick: fermer, text: "Fermer la régie" }))))));
  ajuster();
  publier();
  $("jl-rang")?.scrollIntoView({ behavior: reduit ? "auto" : "smooth", block: "start" });
}

// =====================================================================================================================
// LA BANQUE DE CLIPS : envoyer son clip (n'importe quel compte Discord), ses clips, et pour Liliano la validation
// =====================================================================================================================
async function vueBanque() {
  const z = $("jl-rang-clips");
  if (!z) return;
  const [moi, compte] = await Promise.all([lire("/api/moi"), lire("/api/sons?rang=1")]);
  const total = Number.isInteger(compte?.total) ? compte.total : null;
  const tete = el("div", { class: "jl-banque-tete" },
    el("h3", { text: "La banque de clips" }),
    total !== null ? el("span", { class: "jl-taille", text: pluriel(total, "clip validé", "clips validés") }) : null);
  const regles = el("p", { class: "jl-sous", text: "Les joueurs envoient leur propre clip de League of Legends (un lien YouTube) avec leur vrai rang. Liliano valide chaque clip avant qu'il passe en live chez les streameurs." });
  if (!moi?.connecte) {
    vider(z, el("section", { class: "carte jl-banque" }, tete, regles,
      el("a", { class: "btn btn-plein", href: CONNEXION, text: "Se connecter avec Discord pour envoyer un clip" }),
      el("p", { class: "jl-note", text: "N'importe quel compte Discord marche. Le site ne voit que ton pseudo et ton image." })));
    return;
  }
  const r = await agirRang("moi");
  if (r.erreur) { vider(z, el("section", { class: "carte jl-banque" }, tete, regles, el("p", { class: "jl-vide", text: r.texte || "La banque de clips ne répond pas pour l'instant." }))); return; }
  // ---------- envoyer un clip ----------
  const lien = el("input", { class: "jl-champ", placeholder: "Le lien YouTube de ton clip (une vidéo ou un short)", autocomplete: "off", spellcheck: "false", "aria-label": "Le lien YouTube de ton clip" });
  const rang = el("select", { class: "jl-select jl-banque-rang", "aria-label": "Ton vrai rang" }, el("option", { value: "", text: "Ton vrai rang…" }), RANGS.map((x, i) => el("option", { value: i, text: x.nom })));
  const champion = el("input", { class: "jl-champ", maxlength: 20, placeholder: "Le champion (facultatif)", "aria-label": "Le champion joué" });
  const pseudo = el("input", { class: "jl-champ", maxlength: 25, placeholder: "Ton pseudo à afficher (facultatif)", "aria-label": "Le pseudo affiché en live" });
  const accord = el("input", { type: "checkbox" });
  const message = el("p", { class: "jl-bt-etat", "aria-live": "polite" });
  const envoyer = el("button", { type: "button", class: "btn btn-plein", text: "Envoyer le clip" });
  envoyer.addEventListener("click", async () => {
    message.className = "jl-bt-etat";
    if (!lireLienYouTube(lien.value)) { message.textContent = "Ce n'est pas un lien de vidéo YouTube (une vidéo, un short ou un lien youtu.be)."; return; }
    if (rang.value === "") { message.textContent = "Choisis ton vrai rang (celui de la partie du clip)."; return; }
    if (!accord.checked) { message.textContent = "Coche la case : c'est ta partie, et tu es d'accord qu'elle passe en live."; return; }
    envoyer.disabled = true;
    const x = await agirRang("envoyer", { lien: lien.value.trim(), rang: Number(rang.value), champion: champion.value, pseudo: pseudo.value, accord: true });
    envoyer.disabled = false;
    if (x.erreur) { message.textContent = x.texte || "Le clip n'a pas pu être envoyé."; return; }
    toast(x.clip?.etat === "ok" ? "Ton clip est dans la banque." : "Merci ! Ton clip attend d'être validé.");
    vueBanque();
  });
  const formulaire = el("div", { class: "jl-banque-envoi" },
    el("p", { class: "jl-etiquette", text: `Envoie ton clip${r.proprio ? "" : ` (${r.restants} encore possible${r.restants > 1 ? "s" : ""})`}` }),
    lien,
    el("div", { class: "jl-banque-ligne" }, rang, champion, pseudo),
    el("p", { class: "jl-note", text: "Une partie classée où ton rang ne se voit pas à l'écran (c'est tout le jeu), sans musique par-dessus (elle ferait couper le son des lives)." }),
    el("label", { class: "jl-case" }, accord, " C'est ma partie, et j'accepte qu'elle passe en live chez les streameurs qui jouent à Devine le rang."),
    el("div", { class: "jl-rg-actions" }, envoyer),
    message);
  // ---------- mes clips ----------
  // dans « À valider », la miniature lance le clip ici, dans le même lecteur que le live : s'il ne se lit pas ici
  // (vidéo privée, ou lecture interdite hors de YouTube), il ne se lira pas non plus chez les streameurs
  const lecteurIci = (c, li) => {
    const deja = li.querySelector(".jl-banque-lecteur");
    if (deja) { deja.remove(); return; }
    li.append(el("div", { class: "jl-banque-lecteur" },
      el("iframe", { src: `https://www.youtube-nocookie.com/embed/${c.yt}?autoplay=1&start=${c.debut || 0}&rel=0&playsinline=1&modestbranding=1`, title: "Le clip", allow: "autoplay; encrypted-media; picture-in-picture", referrerpolicy: "strict-origin-when-cross-origin" }),
      el("a", { class: "jl-lien", href: lienYouTube(c), target: "_blank", rel: "noopener", text: "Ouvrir sur YouTube ↗" })));
  };
  const ligneClip = (c, outils, ici = false) => el("li", { class: "jl-banque-clip" },
    ici
      ? el("button", { type: "button", class: "jl-banque-mini", "aria-label": "Lire le clip ici", title: "Lire le clip ici", onclick: (e) => lecteurIci(c, e.currentTarget.closest("li")) }, el("img", { src: miniature(c.yt), alt: "", loading: "lazy", referrerpolicy: "no-referrer" }), el("span", { class: "jl-banque-play", text: "▶" }))
      : el("a", { href: lienYouTube(c), target: "_blank", rel: "noopener", class: "jl-banque-mini", "aria-label": "Voir le clip sur YouTube" }, el("img", { src: miniature(c.yt), alt: "", loading: "lazy", referrerpolicy: "no-referrer" })),
    el("div", { class: "jl-ligne-texte" },
      el("b", { text: [RANGS[c.rang]?.nom, c.champion].filter(Boolean).join(" · ") }),
      el("span", { text: [c.pseudo ? `affiché : ${c.pseudo}` : "sans pseudo", c.etat === "ok" ? `dans la banque${c.joue ? `, tiré ${c.joue} fois` : ""}` : "en attente de validation"].join(" · ") })),
    badgeRang(c.rang, "mini"),
    el("div", { class: "jl-banque-outils" }, outils));
  const retirer = (c) => el("button", { type: "button", class: "jl-lien", onclick: async () => { if (!window.confirm("Retirer ce clip de la banque ?")) return; const x = await agirRang("retirer", { clip: c.id }); if (x.erreur) toast(x.texte || "Raté.", true); else vueBanque(); }, text: "Retirer" });
  const miens = r.miens?.length ? el("ul", { class: "jl-banque-liste" }, r.miens.map((c) => ligneClip(c, [retirer(c)]))) : el("p", { class: "jl-sous", text: "Tu n'as pas encore envoyé de clip." });
  // ---------- pour Liliano : les clips à valider ----------
  let validation = null;
  if (r.proprio) {
    const juger = async (c, oui) => { const x = await agirRang("valider", { clip: c.id, oui }); if (x.erreur) toast(x.texte || "Raté.", true); else { toast(oui ? "Clip validé : il est dans la banque." : "Clip refusé."); vueBanque(); } };
    validation = el("div", { class: "jl-banque-attente" },
      el("p", { class: "jl-etiquette", text: `À valider (${r.enAttente || 0})` }),
      r.attente?.length
        ? el("ul", { class: "jl-banque-liste" }, r.attente.map((c) => ligneClip(c, [
          el("button", { type: "button", class: "btn btn-plein btn-petit", onclick: () => juger(c, true), text: "✓ Valider" }),
          el("button", { type: "button", class: "btn btn-contour btn-petit jl-danger", onclick: () => juger(c, false), text: "Refuser" })], true)))
        : el("p", { class: "jl-sous", text: "Aucun clip n'attend : tout est validé." }),
      el("p", { class: "jl-note", text: "Clique sur la miniature pour lire le clip ici avant de valider : une partie de League of Legends sans rien de gênant, où le rang ne se voit pas, sans musique par-dessus, et qui se lit ici (sinon, elle ne se lira pas en live non plus). Le rang, lui, c'est la parole du joueur." }));
  }
  vider(z, el("section", { class: "carte jl-banque" }, tete, regles,
    validation,
    formulaire,
    el("p", { class: "jl-etiquette", text: "Mes clips" }),
    miens));
}

window.addEventListener("beforeunload", (e) => { if (partie?.scores.size) { e.preventDefault(); e.returnValue = ""; } });
if (app()) { vueDepart(); vueBanque(); }
window.__rang = { partie: () => partie && { phase: partie.phase, clip: partie.clip, votes: [...partie.votes], banque: partie.banque && { id: partie.banque.id, rang: partie.banque.rang }, scores: [...partie.scores.values()].map((x) => ({ nom: x.nom, points: x.points })) } };
