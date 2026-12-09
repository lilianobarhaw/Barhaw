// LES ÉCRANS DU BLIND TEST ET DE DEVINE LE RANG, tels que les voit le chat du streameur : dans OBS (la page /obs?sons=<code>,
// js/obs-sons.js) et dans la régie de la page /jeu-live (l'aperçu). Le même principe que l'écran du tournoi de sons
// (js/sons-ecran.js) : un écran 16:9 de 128 × 72 em, la D.A. du site, et la régie qui envoie un état à chaque changement.
// Ce qui s'affiche : le jeu, des nombres, et les pseudos Twitch du classement du live (rien n'est gardé).

import { pochette, anime, pluie } from "/js/sons-ecran.js";
import { RANGS } from "/js/jeux-regles.js";

const NBSP = " ";
const fmt = (n) => String(Math.max(0, Math.round(Number(n) || 0))).replace(/\B(?=(\d{3})+(?!\d))/g, NBSP);
const texte = (v, max) => String(v ?? "").replace(/[\u0000-\u001f\u007f]/g, "").slice(0, max);
function el(balise, classe, ...enfants) {
  const n = document.createElement(balise);
  if (classe) n.className = classe;
  for (const e of enfants) if (e !== null && e !== undefined && e !== false) n.append(e);
  return n;
}
// l'indice « _ _ _   L _ _ » en cases : une case par lettre (vide, ou avec la lettre donnée), les signes à part
function dessinerIndice(zone, t) {
  const mots = String(t || "").split("   ").filter(Boolean);
  const lettres = mots.reduce((n, m) => n + m.split(" ").length, 0);
  zone.classList.toggle("long", lettres > 16);
  zone.classList.toggle("tres-long", lettres > 26);
  zone.replaceChildren(...mots.map((mot) => el("span", "bt-mot", ...mot.split(" ").map((c) => (c === "_" ? el("i", "bt-case") : /[\p{L}\p{N}]/u.test(c) ? el("i", "bt-case pleine", c) : el("b", "bt-signe", c))))));
}
const secondes = (ms) => `${(Math.max(0, Number(ms) || 0) / 1000).toFixed(1).replace(".", ",")}${NBSP}s`;

// ---------- les morceaux communs aux deux écrans ----------
function racineEcran(racine, classe) {
  const ecran = el("div", `se ${classe}`);
  ecran.setAttribute("aria-live", "polite");
  racine.append(ecran);
  return ecran;
}
function tete(marque) {
  const nom = el("div", "se-nom");
  const tourNom = el("span", "se-tour-nom");
  const tourDe = el("span", "se-tour-duel");
  return { bloc: el("div", "se-haut", el("div", "se-marque", el("b", "", marque), nom), el("div", "se-tour", tourNom, tourDe)), nom, tourNom, tourDe };
}
function chrono() {
  const jauge = el("i", "se-chrono-jauge");
  const t = el("span", "se-chrono-texte", "0:00");
  const bloc = el("div", "se-chrono", jauge, t);
  let fin = 0;
  let duree = 30_000;
  let minuteur = null;
  const tic = () => {
    const reste = Math.max(0, fin - performance.now());
    const s = Math.ceil(reste / 1000);
    t.textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
    jauge.style.transform = `scaleX(${Math.min(1, reste / duree)})`;
    bloc.classList.toggle("vite", reste <= 5000);
  };
  return {
    bloc,
    lancer(resteMs, dureeS) { fin = performance.now() + Math.max(0, Number(resteMs) || 0); duree = Math.max(1000, (Number(dureeS) || 30) * 1000); clearInterval(minuteur); minuteur = setInterval(tic, 200); tic(); bloc.hidden = false; },
    arreter() { clearInterval(minuteur); bloc.hidden = true; },
  };
}
// le classement du live : les meilleurs du chat (pseudo, points, et ce qu'ils viennent de gagner)
function classement(titre, max) {
  const liste = el("ol", "jx-classement-liste");
  const vide = el("p", "jx-classement-vide", "Personne n'a encore de point");
  const bloc = el("div", "jx-classement", el("h4", "", titre), liste, vide);
  let avant = "";
  return {
    bloc,
    maj(top) {
      const l = (Array.isArray(top) ? top : []).slice(0, max);
      const cle = JSON.stringify(l);
      if (cle === avant) return;
      avant = cle;
      vide.hidden = l.length > 0;
      liste.replaceChildren(...l.map((x, i) => el("li", i < 3 ? `place-${i + 1}` : "",
        el("span", "jx-place", String(i + 1)),
        el("span", "jx-pseudo", texte(x?.nom, 25)),
        x?.plus ? el("span", "jx-plus", `+${fmt(x.plus)}`) : null,
        el("span", "jx-points", fmt(x?.points)))));
    },
  };
}
// le podium de la fin : 2e, 1er, 3e sur leurs marches, puis la suite
function podium(top, titre, sous) {
  const l = (Array.isArray(top) ? top : []).slice(0, 10);
  const marche = (x, place) => x ? el("div", `jx-marche place-${place}`,
    el("div", "jx-medaille", String(place)),
    el("div", "jx-marche-nom", texte(x.nom, 25)),
    el("div", "jx-marche-points", `${fmt(x.points)}${NBSP}pt${x.points > 1 ? "s" : ""}`),
    el("div", "jx-socle", el("span", "", String(place)))) : el("div", `jx-marche place-${place} vide`);
  const suite = l.slice(3);
  return el("div", "jx-fin",
    el("div", "se-champ-sur", titre),
    sous ? el("div", "jx-fin-sous", sous) : null,
    l.length ? el("div", "jx-podium", marche(l[1], 2), marche(l[0], 1), marche(l[2], 3)) : el("p", "jx-fin-vide", "Personne n'a marqué de point."),
    suite.length ? el("ol", "jx-suite", ...suite.map((x, i) => el("li", "", el("span", "jx-place", String(i + 4)), el("span", "jx-pseudo", texte(x.nom, 25)), el("span", "jx-points", fmt(x.points))))) : null);
}

// =====================================================================================================================
// LE BLIND TEST DU CHAT
//   { jeu: "blindtest", titre, manche, total, phase: attente|ecoute|trouve|revele|fini, reste, duree, indice,
//     son: { t, a, i } (seulement une fois révélé), gagnant: { nom, temps }, top: [{ nom, points, plus }] }
// =====================================================================================================================
export function creerEcranBlindtest(racine, { confettis = true } = {}) {
  const ecran = racineEcran(racine, "bt");
  let phase = "";
  let cleManche = "";
  let L = null;
  function construire() {
    const T = tete("BLIND TEST");
    const disque = el("div", "bt-disque", el("div", "bt-disque-centre", "?"));
    const img = el("img", "bt-pochette");
    img.alt = "";
    img.decoding = "async";
    img.referrerPolicy = "no-referrer";
    const sansImage = el("div", "bt-pochette se-sans-pochette", "♪");
    const eq = el("div", "se-eq", el("i"), el("i"), el("i"), el("i"), el("i"));
    const boite = el("div", "bt-boite", disque, img, sansImage, eq);
    const indice = el("div", "bt-indice");
    const titre = el("div", "bt-titre");
    const artiste = el("div", "bt-artiste");
    const bandeau = el("div", "bt-bandeau");
    const scene = el("div", "bt-scene", boite, el("div", "bt-textes", indice, titre, artiste), bandeau);
    const C = classement("CLASSEMENT DU LIVE", 7);
    const ch = chrono();
    const consigne = el("div", "se-consigne");
    const panneau = el("div", "se-panneau bt-panneau", el("div", "se-lignes"), T.bloc, el("div", "bt-milieu", scene, C.bloc), el("div", "se-pied", ch.bloc, consigne));
    ecran.replaceChildren(panneau);
    L = { T, disque, img, sansImage, boite, indice, titre, artiste, bandeau, scene, C, ch, consigne };
  }
  function maj(e) {
    if (!e || typeof e !== "object" || !e.phase) {
      L?.ch.arreter();
      L = null;
      phase = "";
      cleManche = "";
      ecran.replaceChildren();
      ecran.classList.remove("vu");
      return;
    }
    ecran.classList.add("vu");
    if (e.phase === "fini") {
      L?.ch.arreter();
      L = null;
      if (phase !== "fini") {
        ecran.replaceChildren(el("div", "se-panneau fini", el("div", "se-lignes"), podium(e.top, "CLASSEMENT FINAL", texte(e.titre, 60) ? `Blind test « ${texte(e.titre, 60)} » · ${fmt(e.total)} manches` : "")));
        anime(ecran.querySelector(".jx-podium"), [{ transform: "translateY(30%)", opacity: 0 }, { transform: "none", opacity: 1 }], { duration: 700, easing: "cubic-bezier(.2, 1.2, .4, 1)" });
        if (confettis && e.top?.length) pluie(ecran, 90);
      }
      phase = "fini";
      ecran.dataset.phase = phase;
      return;
    }
    if (!L) construire();
    const avant = phase;
    phase = e.phase;
    ecran.dataset.phase = phase;
    L.T.nom.textContent = texte(e.titre, 60);
    L.T.tourNom.textContent = e.manche ? `MANCHE ${fmt(e.manche)}` : "BLIND TEST";
    L.T.tourDe.textContent = e.total ? `/${NBSP}${fmt(e.total)}` : "";
    L.C.maj(e.top);
    const cle = `${e.titre}|${e.manche}`;
    const nouvelle = cle !== cleManche;
    cleManche = cle;
    const revele = phase === "trouve" || phase === "revele";
    // le disque qui tourne, puis la pochette
    const lien = revele ? pochette(e.son?.i, 640) : "";
    L.disque.hidden = revele;
    L.img.hidden = !lien;
    L.sansImage.hidden = !revele || Boolean(lien);
    if (lien && L.img.getAttribute("src") !== lien) L.img.src = lien;
    L.boite.classList.toggle("joue", phase === "ecoute");
    L.indice.hidden = revele || !e.indice;
    if (L.indice.dataset.t !== String(e.indice || "")) { L.indice.dataset.t = String(e.indice || ""); dessinerIndice(L.indice, texte(e.indice, 200)); }
    L.titre.hidden = !revele;
    L.artiste.hidden = !revele;
    L.titre.textContent = revele ? texte(e.son?.t, 90) : "";
    L.artiste.textContent = revele ? texte(e.son?.a, 60) : "";
    // le bandeau : qui a trouvé (et en combien de temps), ou personne
    L.bandeau.hidden = !revele;
    L.bandeau.className = `bt-bandeau${phase === "trouve" ? " trouve" : ""}`;
    L.bandeau.textContent = phase === "trouve" ? `🎉 ${texte(e.gagnant?.nom, 25)} a trouvé en ${secondes(e.gagnant?.temps)} !` : phase === "revele" ? "Personne n'a trouvé…" : "";
    // le temps
    if (phase === "ecoute") L.ch.lancer(e.reste, e.duree); else L.ch.arreter();
    L.consigne.classList.toggle("fort", phase === "trouve");
    L.consigne.textContent = phase === "attente" ? (e.manche ? "♪ L'extrait arrive…" : "Le blind test va commencer…")
      : phase === "ecoute" ? "Tape le titre dans le chat !"
        : phase === "trouve" ? `+1 point pour ${texte(e.gagnant?.nom, 25)}`
          : phase === "revele" ? "Manche suivante dans un instant…" : "";
    if (revele && (avant !== phase || nouvelle)) {
      anime(L.boite, [{ transform: "rotateY(90deg) scale(.8)" }, { transform: "rotateY(0) scale(1.04)" }, { transform: "none" }], { duration: 620, easing: "cubic-bezier(.2, 1.2, .4, 1)" });
      anime(L.bandeau, [{ transform: "translateY(40%) scale(.6)", opacity: 0 }, { transform: "none", opacity: 1 }], { duration: 480, easing: "cubic-bezier(.2, 1.35, .4, 1)" });
      if (phase === "trouve" && confettis) pluie(L.scene, 40);
    }
    if (phase === "ecoute" && avant !== "ecoute") anime(L.boite, [{ transform: "scale(.85)", opacity: 0.4 }, { transform: "none", opacity: 1 }], { duration: 420, easing: "cubic-bezier(.2, 1.2, .4, 1)" });
  }
  return { maj, element: ecran };
}

// =====================================================================================================================
// DEVINE LE RANG (League of Legends)
//   { jeu: "rang", clip, nom, phase: attente|clip|vote|ferme|revele, votes: [10 nombres], reste, duree, vrai, mediane,
//     trouve: { exacts, proches, total }, top: [{ nom, points, plus }], video: { yt, debut, n } (un clip de la banque) }
// Pendant « clip », la vidéo YouTube du clip passe dans l'écran (avec le son dans OBS ; muette dans l'aperçu de la
// régie : « muet »). Les badges de rang sont dessinés ici (des hexagones aux couleurs des rangs), pas les emblèmes du jeu.
// =====================================================================================================================
const COURTS = ["FER", "BRONZE", "ARGENT", "OR", "PLATINE", "ÉMERAUDE", "DIAMANT", "MAÎTRE", "GRAND MAÎTRE", "CHALL."];
export function badgeRang(r, classe = "") {
  const x = RANGS[r];
  const b = el("div", `rg-badge ${classe}`, el("span", "", x ? x.nom.split(" ").map((m) => m[0]).join("") : "?"));
  if (x) b.style.setProperty("--c", x.couleur);
  return b;
}
const YT = /^[A-Za-z0-9_-]{11}$/;
export function creerEcranRang(racine, { confettis = true, muet = false } = {}) {
  const ecran = racineEcran(racine, "rg");
  let phase = "";
  let cleClip = "";
  let cleVideo = "";
  let L = null;
  // la vidéo du clip (le lecteur de YouTube, sans cookies), recréée quand le clip change ou repart du début
  function video(v) {
    const cle = phase === "clip" && v && YT.test(String(v.yt || "")) ? `${v.yt}|${Number(v.debut) || 0}|${Number(v.n) || 0}` : "";
    if (cle === cleVideo) return;
    cleVideo = cle;
    if (!cle) { L.video.replaceChildren(); L.video.hidden = true; return; }
    const f = document.createElement("iframe");
    const debut = Math.max(0, Math.min(36_000, Math.floor(Number(v.debut) || 0)));
    f.src = `https://www.youtube-nocookie.com/embed/${v.yt}?autoplay=1&mute=${muet ? 1 : 0}&start=${debut}&rel=0&playsinline=1&controls=0&disablekb=1&fs=0&iv_load_policy=3&modestbranding=1`;
    f.allow = "autoplay; encrypted-media; picture-in-picture";
    f.title = "Le clip";
    f.setAttribute("frameborder", "0");
    L.video.replaceChildren(f);
    L.video.hidden = false;
  }
  function construire() {
    const T = tete("DEVINE LE RANG");
    const cols = RANGS.map((x, r) => {
      const nb = el("span", "rg-nb", "0");
      const pct = el("span", "rg-pct", "");
      const barre = el("div", "rg-barre", el("i"));
      barre.style.setProperty("--c", x.couleur);
      const col = el("div", "rg-col", el("div", "rg-haut", nb, pct), el("div", "rg-puits", barre), badgeRang(r), el("div", "rg-nom", COURTS[r]));
      return { col, nb, pct, barre };
    });
    const graphe = el("div", "rg-graphe", ...cols.map((c) => c.col));
    const reponse = el("div", "rg-reponse");
    const lecteur = el("div", "rg-video");
    lecteur.hidden = true;
    const scene = el("div", "rg-scene", graphe, reponse, lecteur);
    const C = classement("LES MEILLEURS DEVINS", 7);
    const ch = chrono();
    const consigne = el("div", "se-consigne");
    const panneau = el("div", "se-panneau rg-panneau", el("div", "se-lignes"), T.bloc, el("div", "rg-milieu", scene, C.bloc), el("div", "se-pied", ch.bloc, consigne));
    ecran.replaceChildren(panneau);
    L = { T, cols, reponse, scene, C, ch, consigne, video: lecteur };
  }
  function maj(e) {
    if (!e || typeof e !== "object" || !e.phase) {
      L?.ch.arreter();
      L = null;
      phase = "";
      cleClip = "";
      cleVideo = "";
      ecran.replaceChildren();
      ecran.classList.remove("vu");
      return;
    }
    ecran.classList.add("vu");
    if (!L) construire();
    const avant = phase;
    phase = e.phase;
    ecran.dataset.phase = phase;
    video(e.video);
    const cle = String(e.clip || 0);
    if (cle !== cleClip) { cleClip = cle; }
    L.T.nom.textContent = texte(e.nom, 50) || "League of Legends";
    L.T.tourNom.textContent = e.clip ? `CLIP ${fmt(e.clip)}` : "";
    L.C.maj(e.top);
    const votes = Array.isArray(e.votes) ? e.votes.slice(0, 10).map((v) => Math.max(0, Number(v) || 0)) : [];
    const total = votes.reduce((a, b) => a + b, 0);
    const maxi = Math.max(1, ...votes);
    const vrai = Number.isInteger(e.vrai) && RANGS[e.vrai] ? e.vrai : null;
    L.T.tourDe.textContent = phase === "attente" || phase === "clip" ? "" : `${fmt(total)}${NBSP}vote${total > 1 ? "s" : ""}`;
    L.cols.forEach((c, r) => {
      const v = votes[r] || 0;
      c.nb.textContent = fmt(v);
      c.pct.textContent = total ? `${Math.round((v / total) * 100)}${NBSP}%` : "";
      c.barre.style.setProperty("--h", `${(v / maxi) * 100}%`);
      c.col.classList.toggle("vrai", phase === "revele" && vrai === r);
      c.col.classList.toggle("loin", phase === "revele" && vrai !== null && Math.abs(vrai - r) > 1);
      c.col.classList.toggle("proche", phase === "revele" && vrai !== null && Math.abs(vrai - r) === 1);
      c.col.classList.toggle("chat", phase !== "attente" && Number.isInteger(e.mediane) && e.mediane === r && phase !== "revele");
    });
    // la réponse
    L.reponse.hidden = phase !== "revele" || vrai === null;
    if (phase === "revele" && vrai !== null) {
      const t = e.trouve || {};
      L.reponse.replaceChildren(
        el("div", "rg-reponse-sur", "C'ÉTAIT"),
        badgeRang(vrai, "grand"),
        el("div", "rg-reponse-nom", RANGS[vrai].nom.toUpperCase()));
      L.reponse.style.setProperty("--c", RANGS[vrai].couleur);
      if (avant !== "revele") {
        anime(L.reponse, [{ transform: "translate(-50%, -50%) scale(.3) rotate(-12deg)", opacity: 0 }, { transform: "translate(-50%, -50%) scale(1.08) rotate(2deg)", opacity: 1, offset: 0.7 }, { transform: "translate(-50%, -50%)", opacity: 1 }], { duration: 800, easing: "cubic-bezier(.2, .8, .2, 1)" });
        if (confettis && t.exacts) pluie(L.scene, 50);
      }
    }
    // le temps et la consigne
    if (phase === "vote" && Number(e.reste) > 0) L.ch.lancer(e.reste, e.duree); else L.ch.arreter();
    const t = e.trouve || {};
    const pctTrouve = t.total ? Math.round(((t.exacts || 0) / t.total) * 100) : 0;
    L.consigne.classList.toggle("fort", phase === "revele");
    if (phase === "vote") L.consigne.replaceChildren("Tape le rang dans le chat !", el("small", "", "fer · bronze · argent · or · plat · émeraude · diam · master · gm · chall"));
    else L.consigne.textContent = phase === "attente" ? "Prochain clip dans un instant…"
      : phase === "clip" ? "Regarde bien… le vote arrive juste après"
      : phase === "ferme" ? "Vote fermé : la réponse arrive…"
        : phase === "revele" ? (t.total ? `${pctTrouve}${NBSP}% ont trouvé${Number.isInteger(e.mediane) ? ` · le chat pensait ${RANGS[e.mediane]?.nom}` : ""}` : "Personne n'a voté…") : "";
    if (phase === "vote" && avant !== "vote") anime(L.consigne, [{ transform: "scale(.7)", opacity: 0 }, { transform: "none", opacity: 1 }], { duration: 420, easing: "cubic-bezier(.2, 1.35, .4, 1)" });
  }
  return { maj, element: ecran };
}
