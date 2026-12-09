// LE BLIND TEST DU CHAT (la page /jeu-live, jeu n° 2), pour tous les streameurs. Un extrait passe dans le lecteur Spotify
// de la régie (donc dans la capture audio du streameur) ; le premier du chat qui tape le bon titre gagne le point. Des
// indices arrivent pendant l'extrait (le nombre de lettres, puis la première lettre de chaque mot). Le classement du live
// s'affiche dans OBS (le même lien que les autres jeux) et s'efface à la fin : il n'est gardé nulle part.
// Les sons : une playlist ou un album Spotify (un lien), ou un tournoi de sons du site. Le streameur ne marque pas de
// point (il voit la réponse sur sa régie). Réglages gardés dans ce navigateur : le lien, les manches, la durée, les indices.

import { $, el, vider, pluriel, garder, relire, reduit, lire, toast, jouer, arreter, ouvrirDirect } from "/js/jeux-commun.js";
import { creerEcranBlindtest } from "/js/jeux-ecran.js";
import { pochette } from "/js/sons-ecran.js";
import { variantesTitre, bonneReponse, indice, titrePrincipal } from "/js/jeux-regles.js";

const SP = /^[0-9A-Za-z]{22}$/;
const IMAGE = /^[0-9a-f]{40}$/;
const MANCHES = [10, 15, 20, 30];
const DUREES = [15, 20, 30];
const PAUSE = 6_000; // entre deux manches, quand elles s'enchaînent toutes seules
const app = () => $("jl-bt-app");
const estLienSpotify = (q) => /open\.spotify\.com\/|^spotify:|spotify\.link\//i.test(String(q || "").trim());
const melanger = (liste) => { const l = [...liste]; for (let i = l.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [l[i], l[j]] = [l[j], l[i]]; } return l; };
const sonValide = (s) => SP.test(String(s?.sp || "")) && String(s?.t || "").trim();
const propre = (s) => ({ sp: s.sp, t: String(s.t).slice(0, 90), a: String(s.a || "").slice(0, 60), i: IMAGE.test(String(s.i || "")) ? s.i : "" });
const choix = (valeurs, actuelle, surChange, etiquette, unite = "") => {
  const s = el("select", { class: "jl-select", "aria-label": etiquette }, valeurs.map((v) => el("option", { value: v, selected: v === actuelle || undefined, text: `${v}${unite}` })));
  s.addEventListener("change", () => surChange(Number(s.value)));
  return s;
};

const reglages = {
  manches: MANCHES.includes(Number(relire("jl-bt-manches"))) ? Number(relire("jl-bt-manches")) : 15,
  duree: DUREES.includes(Number(relire("jl-bt-duree"))) ? Number(relire("jl-bt-duree")) : 20,
  indices: relire("jl-bt-indices") !== "non",
};
let source = null; // { nom, sons: [{ sp, t, a, i }] }
let partie = null; // la partie en cours (sa régie)
let parties = 0;

// =====================================================================================================================
// LE DÉPART : les sons et les réglages
// =====================================================================================================================
function vueDepart() {
  const z = app();
  if (!z) return;
  const champ = el("input", { class: "jl-champ", placeholder: "Le lien d'une playlist ou d'un album Spotify", value: relire("jl-bt-lien") || "", autocomplete: "off", spellcheck: "false", "aria-label": "Le lien Spotify d'une playlist ou d'un album" });
  const charger = el("button", { type: "button", class: "btn btn-contour btn-petit", text: "Charger" });
  const etat = el("p", { class: "jl-bt-etat", "aria-live": "polite" });
  const tournois = el("select", { class: "jl-select jl-bt-tournois", "aria-label": "Ou un tournoi de sons du site", hidden: true }, el("option", { value: "", text: "Ou les sons d'un tournoi du site…" }));
  const go = el("button", { type: "button", class: "btn btn-plein", text: "▶ Lancer le blind test" });
  function majSource() {
    etat.className = `jl-bt-etat${source ? " ok" : ""}`;
    if (source) etat.textContent = `« ${source.nom} » : ${pluriel(source.sons.length, "son")}. Le blind test en tire ${Math.min(reglages.manches, source.sons.length)} au hasard.`;
    go.disabled = !source || source.sons.length < 3;
  }
  async function chargerLien() {
    const q = champ.value.trim();
    if (!q) return;
    if (!estLienSpotify(q)) { etat.className = "jl-bt-etat"; etat.textContent = "Colle le lien d'une playlist ou d'un album Spotify : dans Spotify, « ⋯ », puis « Partager » et « Copier le lien »."; return; }
    charger.disabled = true;
    etat.className = "jl-bt-etat";
    etat.textContent = "Lecture du lien Spotify…";
    const r = await lire(`/api/sons?q=${encodeURIComponent(q)}`);
    charger.disabled = false;
    if (r.erreur) { etat.textContent = r.texte || "Spotify ne répond pas, réessaie."; return; }
    const sons = (Array.isArray(r.sons) ? r.sons : []).filter(sonValide).map(propre);
    if (r.source === "son") { etat.textContent = "C'est le lien d'un seul son : il faut une playlist ou un album."; return; }
    if (sons.length < 3) { etat.textContent = "Il faut au moins 3 sons dans la playlist."; return; }
    source = { nom: String(r.nom || (r.source === "album" ? "Un album" : "Une playlist")).slice(0, 60), sons };
    garder("jl-bt-lien", q);
    tournois.value = "";
    majSource();
  }
  charger.addEventListener("click", chargerLien);
  champ.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); chargerLien(); } });
  champ.addEventListener("paste", () => setTimeout(chargerLien, 60));
  tournois.addEventListener("change", async () => {
    const id = tournois.value;
    if (!id) return;
    etat.className = "jl-bt-etat";
    etat.textContent = "Chargement du tournoi…";
    const t = await lire(`/api/sons?t=${encodeURIComponent(id)}`);
    if (t.erreur || !Array.isArray(t.sons)) { etat.textContent = t.texte || "Ce tournoi ne se charge pas."; return; }
    source = { nom: String(t.nom || "Un tournoi").slice(0, 60), sons: t.sons.filter(sonValide).map(propre) };
    majSource();
  });
  go.addEventListener("click", () => { if (source) lancer(); });
  // les tournois du site (si le bot répond)
  lire("/api/sons").then((r) => {
    const l = Array.isArray(r?.tournois) ? r.tournois : [];
    if (!l.length || !tournois.isConnected) return;
    tournois.append(...l.map((t) => el("option", { value: t.id, text: `${t.nom} (${t.n} sons)` })));
    tournois.hidden = false;
  });
  vider(z, el("div", { class: "jl-bt-depart" },
    el("section", { class: "carte jl-rg-bloc" },
      el("h3", { text: "1. Les sons" }),
      el("p", { class: "jl-sous", text: "Une playlist ou un album Spotify (public), ou les sons d'un tournoi du site." }),
      el("div", { class: "jl-ligne-champ" }, champ, charger),
      tournois,
      etat),
    el("section", { class: "carte jl-rg-bloc" },
      el("h3", { text: "2. Les réglages" }),
      el("div", { class: "jl-bt-reglages" },
        el("label", {}, "Manches ", choix(MANCHES, reglages.manches, (v) => { reglages.manches = v; garder("jl-bt-manches", String(v)); majSource(); }, "Nombre de manches")),
        el("label", {}, "Extrait ", choix(DUREES, reglages.duree, (v) => { reglages.duree = v; garder("jl-bt-duree", String(v)); }, "Durée de chaque extrait", " s")),
        el("label", { class: "jl-case" }, el("input", { type: "checkbox", checked: reglages.indices || undefined, onchange: (e) => { reglages.indices = e.target.checked; garder("jl-bt-indices", reglages.indices ? "oui" : "non"); } }), " Indices (les lettres du titre)")),
      el("p", { class: "jl-sous", text: "Le premier qui tape le bon titre dans le chat gagne le point (quelques fautes de frappe passent). Toi, tu ne marques pas : tu vois la réponse." }),
      go)));
  majSource();
}

// =====================================================================================================================
// LA RÉGIE : les manches, les réponses du chat, le classement du live
// =====================================================================================================================
function lancer() {
  if (!source) return;
  const P = {
    n: ++parties, src: source, ordre: [], k: -1, phase: "attente", debut: 0, fin: 0, gagnant: null, niveau: 0,
    variantes: [], auto: true, scores: new Map(), minuteurs: new Set(), suite: null,
  };
  partie = P;
  const direct = ouvrirDirect({
    surMessage: (m) => repondre(m),
    surQuitter: () => { if (partie === P) { stopper(); partie = null; vueDepart(); toast("Le blind test s'arrête : tu as lancé un autre jeu."); } },
  });
  const plusTard = (f, ms) => { const t = setTimeout(() => { P.minuteurs.delete(t); f(); }, ms); P.minuteurs.add(t); };
  const toutAnnuler = () => { for (const t of P.minuteurs) clearTimeout(t); P.minuteurs.clear(); clearTimeout(P.suite); };
  // la manche suivante, toute seule (si les manches s'enchaînent)
  const enchainer = (ms) => { clearTimeout(P.suite); P.suite = setTimeout(() => { if (partie === P && P.auto) mancheSuivante(); }, ms); };
  const son = () => P.ordre[P.k] || null;
  function classement(n) {
    return [...P.scores.values()].sort((a, b) => b.points - a.points || a.le - b.le).slice(0, n)
      .map((x) => ({ nom: x.nom, points: x.points, plus: P.phase === "trouve" && P.gagnant?.id === x.id ? 1 : 0 }));
  }

  // ---------- l'écran (le même que dans OBS) ----------
  const cadre = el("div", { class: "jl-ecran-cadre" });
  const ecran = creerEcranBlindtest(cadre, { confettis: !reduit });
  const ajuster = () => { const l = cadre.clientWidth; if (l) ecran.element.style.fontSize = `${l / 128}px`; };
  new ResizeObserver(ajuster).observe(cadre);
  function etatEcran() {
    const s = son();
    const revele = P.phase === "trouve" || P.phase === "revele";
    return {
      jeu: "blindtest", v: 1, titre: P.src.nom, manche: P.phase === "fini" ? 0 : P.k + 1, total: P.ordre.length, phase: P.phase,
      reste: P.phase === "ecoute" ? Math.max(0, P.fin - Date.now()) : 0, duree: reglages.duree,
      indice: P.phase === "ecoute" && reglages.indices && s ? indice(s.t, P.niveau) : "",
      son: revele && s ? { t: titrePrincipal(s.t), a: s.a, i: s.i } : null,
      gagnant: P.phase === "trouve" && P.gagnant ? { nom: P.gagnant.nom, temps: P.gagnant.temps } : null,
      top: classement(P.phase === "fini" ? 10 : 7),
    };
  }
  function publier() {
    const e = etatEcran();
    ecran.maj(e);
    direct.envoyer(e);
    dessiner();
  }

  // ---------- les manches ----------
  function mancheSuivante() {
    toutAnnuler();
    if (P.k + 1 >= P.ordre.length) { terminer(); return; }
    P.k += 1;
    Object.assign(P, { phase: "attente", gagnant: null, niveau: 0, debut: 0, fin: 0 });
    const s = son();
    P.variantes = variantesTitre(s.t);
    publier();
    const k = P.k;
    let parti = false;
    // la manche part quand le son part (ou au bout de 5 s s'il ne part pas : navigateur qui bloque, son sans extrait)
    const partir = () => {
      if (parti || partie !== P || P.k !== k || P.phase !== "attente") return;
      parti = true;
      Object.assign(P, { phase: "ecoute", debut: Date.now(), fin: Date.now() + reglages.duree * 1000 });
      if (reglages.indices) {
        plusTard(() => { if (P.k === k && P.phase === "ecoute") { P.niveau = 1; publier(); } }, (reglages.duree * 1000) / 3);
        plusTard(() => { if (P.k === k && P.phase === "ecoute") { P.niveau = 2; publier(); } }, (reglages.duree * 2000) / 3);
      }
      plusTard(() => { if (P.k === k && P.phase === "ecoute") reveler(); }, reglages.duree * 1000 + 100);
      publier();
    };
    jouer(s, { cle: `bt-${P.n}-${k}`, duree: reglages.duree + 4, surDebut: partir });
    plusTard(partir, 5_000);
  }
  // une réponse du chat : le premier bon titre gagne le point
  function repondre({ id, nom, texte, streameur }) {
    if (partie !== P || P.phase !== "ecoute" || streameur || !bonneReponse(texte, P.variantes)) return;
    const x = P.scores.get(id) || { id, nom, points: 0, le: 0 };
    x.nom = nom || x.nom;
    x.points += 1;
    x.le = Date.now();
    P.scores.set(id, x);
    P.gagnant = { id, nom: x.nom, temps: Date.now() - P.debut };
    P.phase = "trouve";
    toutAnnuler();
    publier();
    if (P.auto) enchainer(PAUSE);
  }
  function reveler() {
    if (P.phase !== "ecoute" && P.phase !== "attente") return;
    toutAnnuler();
    P.phase = "revele";
    publier();
    if (P.auto) enchainer(PAUSE);
  }
  function terminer() {
    toutAnnuler();
    arreter();
    P.phase = "fini";
    publier();
  }
  function stopper() { toutAnnuler(); arreter(); }
  function recommencer() {
    if (P.scores.size && P.phase !== "fini" && !window.confirm("Recommencer le blind test ? Le classement repart de zéro.")) return;
    stopper();
    Object.assign(P, { ordre: melanger(P.src.sons).slice(0, Math.min(reglages.manches, P.src.sons.length)), k: -1, phase: "attente", gagnant: null });
    P.scores.clear();
    completerPochettes();
    mancheSuivante();
  }
  function fermer() {
    if (P.phase !== "fini" && P.k >= 0 && P.scores.size && !window.confirm("Arrêter le blind test ? Le classement sera effacé.")) return;
    stopper();
    partie = null;
    direct.fermer();
    vueDepart();
  }
  // une playlist ne donne pas les pochettes : on les demande pour les sons tirés (12 par 12)
  async function completerPochettes() {
    const manque = P.ordre.filter((s) => !s.i);
    for (let i = 0; i < manque.length && partie === P; i += 12) {
      const lot = manque.slice(i, i + 12);
      const r = await lire(`/api/sons?pochettes=${lot.map((s) => s.sp).join(",")}`);
      if (r?.erreur) return;
      for (const s of lot) { const x = r?.pochettes?.[s.sp]; if (IMAGE.test(String(x || ""))) s.i = x; }
    }
  }

  // ---------- le dessin de la régie ----------
  const zoneManche = el("div", { class: "jl-bt-manche", "aria-live": "polite" });
  const zoneClassement = el("ol", { class: "jl-bt-classement" });
  const caseAuto = el("input", { type: "checkbox", checked: true });
  caseAuto.addEventListener("change", () => {
    P.auto = caseAuto.checked;
    if (P.auto && (P.phase === "trouve" || P.phase === "revele")) enchainer(2_500);
    if (!P.auto) clearTimeout(P.suite);
  });
  let etatTexte = null;
  const texteEtat = () => (P.phase === "attente" ? "L'extrait arrive…" : P.phase === "ecoute" ? `Le chat cherche… (${Math.max(0, Math.ceil((P.fin - Date.now()) / 1000))} s)` : P.phase === "trouve" ? `🎉 ${P.gagnant.nom} a trouvé en ${(P.gagnant.temps / 1000).toFixed(1).replace(".", ",")} s` : "Personne n'a trouvé.");
  function dessiner() {
    const s = son();
    etatTexte = null;
    const total = P.ordre.length;
    if (P.phase === "fini") {
      vider(zoneManche,
        el("p", { class: "jl-rg-tour", text: `Fini · ${pluriel(total, "manche")}` }),
        el("p", { class: "jl-rg-etat", text: P.scores.size ? `${pluriel(P.scores.size, "personne a", "personnes ont")} marqué au moins un point. Le classement final est à l'écran.` : "Personne n'a marqué : le chat fera mieux la prochaine fois !" }),
        direct.blocFin(),
        el("div", { class: "jl-rg-actions" },
          el("button", { type: "button", class: "btn btn-plein", onclick: recommencer, text: "Rejouer (nouveau tirage)" }),
          el("button", { type: "button", class: "btn btn-contour btn-petit", onclick: fermer, text: "Changer de playlist" })));
    } else if (!s) {
      vider(zoneManche,
        el("p", { class: "jl-rg-tour", text: `${pluriel(total, "manche")} · ${reglages.duree} s par extrait` }),
        el("p", { class: "jl-rg-etat", text: "La première manche part dans un instant…" }),
        el("div", { class: "jl-rg-actions" }, el("button", { type: "button", class: "btn btn-plein", onclick: () => { if (P.k < 0) mancheSuivante(); }, text: "Lancer la première manche" })));
    } else {
      const revele = P.phase === "trouve" || P.phase === "revele";
      etatTexte = el("p", { class: `jl-rg-etat${P.phase === "ecoute" ? " vote" : ""}`, text: texteEtat() });
      vider(zoneManche,
        el("p", { class: "jl-rg-tour", text: `Manche ${P.k + 1}/${total}` }),
        el("div", { class: "jl-bt-reponse" },
          pochette(s.i, 250) ? el("img", { class: "jl-mini", src: pochette(s.i, 250), alt: "", referrerpolicy: "no-referrer" }) : el("span", { class: "jl-mini vide", "aria-hidden": "true", text: "♪" }),
          el("div", { class: "jl-ligne-texte" }, el("small", { text: "La réponse (toi seul la vois)" }), el("b", { text: titrePrincipal(s.t) }), el("span", { text: s.a }))),
        etatTexte,
        el("div", { class: "jl-rg-actions" },
          revele
            ? el("button", { type: "button", class: "btn btn-plein", onclick: mancheSuivante, text: P.k + 1 >= total ? "Voir le classement final →" : "Manche suivante →" })
            : el("button", { type: "button", class: "btn btn-plein", onclick: reveler, text: "Révéler la réponse" }),
          el("button", { type: "button", class: "jl-lien", onclick: terminer, text: "Finir maintenant" })));
    }
    const top = classement(10);
    vider(zoneClassement, top.length ? top.map((x, i) => el("li", { class: i < 3 ? `place-${i + 1}` : "" }, el("span", { class: "jl-rang", text: String(i + 1) }), el("span", { class: "jl-bt-pseudo", text: x.nom }), el("b", { text: `${x.points} pt${x.points > 1 ? "s" : ""}` }))) : el("li", { class: "jl-vide", text: "Personne n'a encore de point." }));
  }
  // le temps qui reste, dans la régie
  const tic = setInterval(() => { if (partie !== P) { clearInterval(tic); return; } if (P.phase === "ecoute" && etatTexte) etatTexte.textContent = texteEtat(); }, 1000);
  vider(app(),
    el("div", { class: "jl-titre-vue" }, el("h2", { text: `Blind test : « ${P.src.nom} »` }), el("p", { class: "jl-sous", text: "L'écran ci-dessous, c'est ce que montre ta page OBS. Le son passe dans le lecteur Spotify de ce navigateur : vérifie que ta capture audio du bureau le prend." })),
    el("div", { class: "jl-regie" },
      el("div", { class: "jl-regie-ecran" }, cadre, el("p", { class: "jl-note jl-bt-attention", text: "⚠️ Le lecteur Spotify (en bas à gauche) affiche le titre : ne capture pas cette fenêtre dans ton live." })),
      el("div", { class: "jl-regie-cote" },
        direct.blocChat,
        direct.blocObs,
        el("section", { class: "carte jl-rg-bloc" },
          el("h3", { text: "3. Le blind test" }),
          zoneManche,
          el("label", { class: "jl-case jl-bt-auto" }, caseAuto, " Enchaîner les manches tout seul"),
          el("h4", { class: "jl-bt-h4", text: "Le classement du live" }),
          zoneClassement,
          el("div", { class: "jl-rg-bas" }, el("button", { type: "button", class: "jl-lien", onclick: recommencer, text: "Recommencer" }), el("button", { type: "button", class: "jl-lien", onclick: fermer, text: "Changer de playlist" }))))));
  ajuster();
  P.ordre = melanger(P.src.sons).slice(0, Math.min(reglages.manches, P.src.sons.length));
  completerPochettes();
  $("jl-blindtest")?.scrollIntoView({ behavior: reduit ? "auto" : "smooth", block: "start" });
  // une petite pause avant la première manche, le temps de voir l'écran
  publier();
  plusTard(() => { if (P.k < 0) mancheSuivante(); }, 2_500);
}

// un blind test en cours : prévenir avant de quitter la page (le classement serait perdu)
window.addEventListener("beforeunload", (e) => {
  if (partie && partie.phase !== "fini" && partie.scores.size) { e.preventDefault(); e.returnValue = ""; }
});
if (app()) vueDepart();
window.__blindtest = { partie: () => partie && { phase: partie.phase, k: partie.k, total: partie.ordre.length, scores: [...partie.scores.values()].map((x) => ({ nom: x.nom, points: x.points })) } };
