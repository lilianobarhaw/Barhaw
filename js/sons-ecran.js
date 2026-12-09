// L'ÉCRAN DU TOURNOI DE SONS, tel que le voit le chat du streameur : le duel (les deux pochettes, « VS »), les votes du chat
// qui montent en direct, le temps qui reste, le gagnant, puis le champion. Le même écran sert à deux endroits :
//   · dans OBS (la page /obs?sons=<code>, js/obs-sons.js), qui le reçoit de la régie par le serveur en direct du bot ;
//   · sur la page /jeu-live, dans la régie du streameur (l'aperçu « ce que voit ton live »).
// Tout se mesure en em : 1 em = 1/128 de la largeur de l'écran (16:9, 128 × 72 em), donc il suit la taille de la source.
// Rien de ce qui s'affiche ne vient d'un viewer : seulement le tournoi, les deux sons et des nombres de votes.

const NBSP = " ";
const IMAGE = /^[0-9a-f]{40}$/;
// la pochette Spotify d'un son (son numéro d'image) : celle de 300 px, ou celle de 640 px quand on la veut plus grande
export function pochette(i, taille = 640) {
  if (!IMAGE.test(String(i || ""))) return "";
  const grande = taille > 300 && i.startsWith("ab67616d00001e02") ? `ab67616d0000b273${i.slice(16)}` : i;
  return `https://i.scdn.co/image/${grande}`;
}
const fmt = (n) => String(Math.max(0, Math.round(n))).replace(/\B(?=(\d{3})+(?!\d))/g, NBSP);
const pluriel = (n, mot) => `${fmt(n)} ${mot}${n > 1 ? "s" : ""}`;
function el(balise, classe, ...enfants) {
  const n = document.createElement(balise);
  if (classe) n.className = classe;
  for (const e of enfants) if (e !== null && e !== undefined && e !== false) n.append(e);
  return n;
}
const texte = (v, max) => String(v ?? "").replace(/[\u0000-\u001f\u007f]/g, "").slice(0, max);
export function anime(n, images, options) {
  if (!n || typeof n.animate !== "function" || window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return null;
  try { return n.animate(images, options); } catch { return null; }
}

export function creerEcran(racine, { confettis = true } = {}) {
  const ecran = el("div", "se");
  ecran.setAttribute("aria-live", "polite");
  racine.append(ecran);
  let etat = null;
  let fin = 0; // la fin du vote, avec l'horloge de cette page
  let cleDuel = "";
  let phase = "";
  let minuteur = null;
  let L = null; // les morceaux du duel affiché

  // ---------- un côté du duel ----------
  function cote(n, cle) {
    const img = el("img", "se-pochette");
    img.alt = "";
    img.decoding = "async";
    img.referrerPolicy = "no-referrer";
    const vide = el("div", "se-sans-pochette", "♪");
    const eq = el("div", "se-eq", el("i"), el("i"), el("i"), el("i"), el("i"));
    const couronne = el("div", "se-couronne", "♛");
    const pochetteBoite = el("div", "se-pochette-boite", vide, img, eq, couronne);
    const titre = el("div", "se-titre");
    const artiste = el("div", "se-artiste");
    const touche = el("div", "se-touche", el("small", "", "TAPE"), el("b", "", String(n)));
    const rempli = el("i", "se-rempli");
    const pct = el("span", "se-pct", `0${NBSP}%`);
    const nb = el("span", "se-nb", "");
    const barre = el("div", "se-barre", el("div", "se-fond", rempli), pct);
    const bas = el("div", "se-bas", touche, el("div", "se-votes", barre, nb));
    const carte = el("div", `se-cote se-${cle}`, pochetteBoite, el("div", "se-textes", titre, artiste), bas);
    return { carte, img, vide, titre, artiste, rempli, pct, nb, part: 0, v: 0 };
  }
  function son(c, s) {
    const lien = pochette(s?.i);
    c.vide.hidden = Boolean(lien);
    c.img.hidden = !lien;
    if (lien && c.img.getAttribute("src") !== lien) c.img.src = lien;
    c.titre.textContent = texte(s?.t, 90) || "?";
    c.artiste.textContent = texte(s?.a, 60);
  }

  function construireDuel(e) {
    const a = cote(1, "a");
    const b = cote(2, "b");
    const vs = el("div", "se-vs", el("span", "", "VS"));
    const haut = el("div", "se-haut",
      el("div", "se-marque", el("b", "", "TOURNOI DE SONS"), el("span", "se-nom", texte(e.titre, 60))),
      el("div", "se-tour", el("b", "se-tour-nom", ""), el("span", "se-tour-duel", "")));
    const chrono = el("div", "se-chrono", el("i", "se-chrono-jauge"), el("span", "se-chrono-texte", ""));
    const consigne = el("div", "se-consigne", "");
    const pied = el("div", "se-pied", chrono, consigne);
    const scene = el("div", "se-scene", a.carte, vs, b.carte);
    ecran.replaceChildren(el("div", "se-panneau", el("div", "se-lignes"), haut, scene, pied));
    L = { a, b, vs, haut, chrono, consigne, scene, tourNom: haut.querySelector(".se-tour-nom"), tourDuel: haut.querySelector(".se-tour-duel"), nom: haut.querySelector(".se-nom"), jauge: chrono.querySelector(".se-chrono-jauge"), chronoTexte: chrono.querySelector(".se-chrono-texte") };
    anime(a.carte, [{ transform: "translateX(-30%) rotate(-4deg)", opacity: 0 }, { transform: "none", opacity: 1 }], { duration: 520, easing: "cubic-bezier(.2, 1.35, .4, 1)" });
    anime(b.carte, [{ transform: "translateX(30%) rotate(4deg)", opacity: 0 }, { transform: "none", opacity: 1 }], { duration: 520, easing: "cubic-bezier(.2, 1.35, .4, 1)" });
    anime(vs, [{ transform: "scale(3) rotate(-12deg)", opacity: 0 }, { transform: "scale(1) rotate(-6deg)", opacity: 1 }], { duration: 420, delay: 180, easing: "cubic-bezier(.2, 1.35, .4, 1)", fill: "backwards" });
  }

  function majVotes(v) {
    if (!L) return;
    const x = Math.max(0, Number(v?.[0]) || 0);
    const y = Math.max(0, Number(v?.[1]) || 0);
    const total = x + y;
    for (const [c, n] of [[L.a, x], [L.b, y]]) {
      const part = total ? (n / total) * 100 : 0;
      if (n > c.v) anime(c.rempli, [{ filter: "brightness(1.6)" }, { filter: "brightness(1)" }], { duration: 500 });
      c.v = n;
      c.part = part;
      c.rempli.style.width = `${part}%`;
      c.pct.textContent = `${Math.round(part)}${NBSP}%`;
      c.nb.textContent = pluriel(n, "vote");
    }
    const enTete = x === y ? "" : x > y ? "a" : "b";
    L.a.carte.classList.toggle("tete", enTete === "a" && phase === "vote");
    L.b.carte.classList.toggle("tete", enTete === "b" && phase === "vote");
    if (phase === "vote") L.consigne.textContent = total ? `${pluriel(total, "vote")} · tape 1 ou 2 dans le chat` : "Tape 1 ou 2 dans le chat pour voter";
  }

  function tic() {
    if (!L || phase !== "vote") return;
    const reste = Math.max(0, fin - performance.now());
    const s = Math.ceil(reste / 1000);
    L.chronoTexte.textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
    const duree = Math.max(1, (Number(etat?.duree) || 30) * 1000);
    L.jauge.style.transform = `scaleX(${Math.min(1, reste / duree)})`;
    L.chrono.classList.toggle("vite", reste <= 5000);
  }

  function champion(e) {
    clearInterval(minuteur);
    L = null;
    const c = e.champion || {};
    const lien = pochette(c.i);
    const img = el("img", "se-champ-pochette");
    img.alt = "";
    img.referrerPolicy = "no-referrer";
    if (lien) img.src = lien;
    const boite = el("div", "se-champ-boite", el("div", "se-rayons"), lien ? img : el("div", "se-sans-pochette grand", "♪"), el("div", "se-couronne grand", "♛"));
    const bloc = el("div", "se-champion",
      el("div", "se-champ-sur", "CHAMPION"),
      boite,
      el("div", "se-champ-titre", texte(c.t, 90)),
      el("div", "se-champ-artiste", texte(c.a, 60)),
      el("div", "se-champ-tournoi", `Tournoi « ${texte(e.titre, 60)} » · ${fmt(e.n || 0)} sons`));
    ecran.replaceChildren(el("div", "se-panneau fini", el("div", "se-lignes"), bloc));
    anime(boite, [{ transform: "scale(0.3) rotate(-10deg)", opacity: 0 }, { transform: "scale(1.08) rotate(2deg)", opacity: 1, offset: 0.7 }, { transform: "none", opacity: 1 }], { duration: 900, easing: "cubic-bezier(.2, .8, .2, 1)" });
    if (confettis) pluie(ecran);
  }

  // ---------- recevoir un état (la régie l'envoie à chaque changement) ----------
  function maj(e) {
    if (!e || typeof e !== "object" || !e.phase) {
      etat = null;
      cleDuel = "";
      phase = "";
      L = null;
      clearInterval(minuteur);
      ecran.replaceChildren();
      ecran.classList.remove("vu");
      return;
    }
    etat = e;
    ecran.classList.add("vu");
    if (e.phase === "fini") {
      if (phase !== "fini" || cleDuel !== `fini:${e.titre}:${e.champion?.t}`) champion(e);
      phase = "fini";
      cleDuel = `fini:${e.titre}:${e.champion?.t}`;
      return;
    }
    const cle = `${e.titre}|${e.k}|${e.a?.t}|${e.b?.t}`;
    if (cle !== cleDuel || !L) { construireDuel(e); cleDuel = cle; phase = ""; }
    son(L.a, e.a);
    son(L.b, e.b);
    L.nom.textContent = texte(e.titre, 60);
    L.tourNom.textContent = e.finale ? "FINALE" : texte(e.tour, 40).toUpperCase();
    L.tourDuel.textContent = e.finale ? "" : `Duel ${fmt(e.duel || 1)}/${fmt(e.duels || 1)}`;
    const avant = phase;
    phase = e.phase;
    ecran.dataset.phase = phase;
    // l'extrait qui passe
    L.a.carte.classList.toggle("ecoute", e.lecture === 0);
    L.b.carte.classList.toggle("ecoute", e.lecture === 1);
    // le vote
    if (phase === "vote") {
      fin = performance.now() + Math.max(0, Number(e.reste) || 0);
      clearInterval(minuteur);
      minuteur = setInterval(tic, 200);
      tic();
      if (avant !== "vote") {
        anime(L.chrono, [{ transform: "translateY(60%) scale(.6)", opacity: 0 }, { transform: "none", opacity: 1 }], { duration: 420, easing: "cubic-bezier(.2, 1.35, .4, 1)" });
        for (const c of [L.a, L.b]) anime(c.carte.querySelector(".se-touche"), [{ transform: "scale(1)" }, { transform: "scale(1.25)" }, { transform: "scale(1)" }], { duration: 600, delay: c === L.b ? 120 : 0 });
      }
    } else clearInterval(minuteur);
    L.chrono.hidden = phase !== "vote";
    majVotes(e.votes || [0, 0]);
    // le résultat
    const g = Number.isInteger(e.gagnant) ? e.gagnant : null;
    L.a.carte.classList.toggle("gagnant", phase === "resultat" && g === 0);
    L.b.carte.classList.toggle("gagnant", phase === "resultat" && g === 1);
    L.a.carte.classList.toggle("perdant", phase === "resultat" && g === 1);
    L.b.carte.classList.toggle("perdant", phase === "resultat" && g === 0);
    if (phase === "resultat") {
      L.consigne.textContent = g === null ? "ÉGALITÉ ! Le streameur tranche…" : `${texte(g === 0 ? e.a?.t : e.b?.t, 60)} passe au tour suivant !`;
      L.consigne.classList.add("fort");
      if (avant !== "resultat" && g !== null) {
        const c = g === 0 ? L.a : L.b;
        anime(c.carte, [{ transform: "scale(1)" }, { transform: "scale(1.07) rotate(-1deg)" }, { transform: "scale(1.04)" }], { duration: 650, easing: "cubic-bezier(.2, 1.35, .4, 1)", fill: "forwards" });
        if (confettis) pluie(c.carte, 26);
      }
    } else {
      L.consigne.classList.remove("fort");
      if (phase === "ecoute") L.consigne.textContent = e.lecture === 0 ? `♪ Écoute le son 1` : e.lecture === 1 ? `♪ Écoute le son 2` : "Écoute les deux sons… le vote arrive";
    }
  }

  return { maj, votes: (v) => { if (etat) etat = { ...etat, votes: v }; majVotes(v); }, element: ecran };
}

// des confettis aux couleurs du site (dans l'élément donné)
export function pluie(zone, n = 70) {
  if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
  const couleurs = ["#ff4f9a", "#9b4dff", "#ffcf5c", "#ff8fcb", "#d1a6ff", "#ffffff"];
  const boite = el("div", "se-confettis");
  zone.append(boite);
  for (let i = 0; i < n; i++) {
    const p = el("i", Math.random() < 0.3 ? "rond" : "");
    p.style.background = couleurs[i % couleurs.length];
    p.style.left = `${Math.random() * 100}%`;
    boite.append(p);
    const x = (Math.random() - 0.5) * 30;
    anime(p, [{ transform: `translate(0, -10%) rotate(0deg)`, opacity: 1 }, { transform: `translate(${x}em, 110cqh) rotate(${Math.random() * 720}deg)`, opacity: 0.9 }], { duration: 1800 + Math.random() * 1600, delay: Math.random() * 400, easing: "cubic-bezier(.2, .6, .4, 1)", fill: "forwards" });
  }
  setTimeout(() => boite.remove(), 4200);
}
