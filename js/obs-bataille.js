// L'ÎLE SANS RETOUR EN DIRECT, dans OBS : l'île en 3D (js/battle-3d.js) avec les pirates du chat, leurs pseudos et leurs
// barres de vie ; en haut, ce qui se passe (le débarquement, combien restent debout, la marée) ; à droite, les K.O. ; à la
// fin, le vainqueur et ceux qui avaient parié sur lui. Le bot joue la bataille (js/bataille-moteur.js, le même fichier)
// et l'envoie par son serveur en direct (chemin /bataille) ; la régie du streameur (l'onglet Jeu live) lui passe ce que
// tape le chat.
// Le lien OBS est celui de tous les jeux live (/obs?sons=<code>, js/obs-sons.js) : quand la régie passe à L'Île sans
// retour, cette page-là charge ce fichier (brancherBataille) et se branche à la bataille avec le même code ; quand la
// régie repasse à un autre jeu, elle se débranche. Entre deux batailles, rien n'est visible (et l'île ne se dessine pas) ;
// l'écran de fin s'efface tout seul en 20 s.
// /obs?essai=ile : une bataille d'essai jouée par la page elle-même (des pirates aux noms inventés), pour régler la source
// sans le bot ; &pirates=30 (2 à 50), &embarquement=20 (secondes) ; &film=1 : l'essai filmé image par image.
// Les bruitages passent par la source (dans OBS : « Contrôler l'audio via OBS ») ; ?son=non pour les couper,
// ?musique=oui pour la musique des combats.
import { creerBattle3D, chargerIle } from "./battle-3d.js";
import { BAT, NOMS_PNJ, FRUIT_DE, NOMS_TECHS, nouvelleBataille, ajouter, demarrer as demarrerBataille, avancer, rosterDe, etatDe, decoder, arreter as arreterBataille } from "./bataille-moteur.js";

const FIN_OBS = 20_000;
const EMBARQUEMENT_ESSAI = 20;
const el = (tag, cls, texte) => { const e = document.createElement(tag); if (cls) e.className = cls; if (texte != null) e.textContent = texte; return e; };
const pluriel = (n, mot, pl = `${mot}s`) => `${n} ${n > 1 ? pl : mot}`;
const mmss = (s) => `${Math.floor(s / 60)}:${String(Math.max(0, s % 60)).padStart(2, "0")}`;

// ---------- les bruitages (Web Audio : calés, et sans geste à faire dans OBS) ----------
const CRIS = new Set(["caoutchouc", "eclosion", "explosion", "feu", "fil", "foudre", "glace", "lumiere", "magma", "operation", "resurrection", "sable", "seisme", "tenebres"]);
const SONS = {
  choc: [["br-boum", 0.6], ["br-cymbale", 0.3]], tombe: [["impact", 0.45, 1.3]], plouf: [["cr-plouf", 0.55]], envol: [["cr-envol", 0.6]],
  maree: [["br-onde", 0.75]], rhum: [["tonneau", 0.7]], coffre: [["cr-pieces", 0.7]], victoire: [["br-fanfare", 0.85], ["br-acclame", 0.7]],
  feu: [["br-feux", 0.4]], bandeau: [["souffle", 0.45]], suspense: [["taiko", 0.7]], epee: [["br-tic", 0.8]], roulement: [["br-roulement", 0.8]],
  "bd-coup": [["impact", 0.16]], "bd-crit": [["br-tic", 0.4], ["impact", 0.28]], "bd-pouvoir": [["souffle", 0.42]], "bd-revie": [["soin", 0.7]],
  "bd-tempete": [["br-at-foudre-tonnerre", 0.8]], "bd-rois": [["taiko", 0.8]], "bd-parachute": [["souffle", 0.3]], "bd-coffre-sort": [["cr-pieces", 0.35]],
  "bd-atterrit": [["saut", 0.3]], "bd-compte": [["br-tic", 0.7]], "bd-go": [["br-boum", 0.8], ["br-cymbale", 0.5], ["taiko", 0.6]], "bd-arrive": [["pop", 0.35]],
  "fr-feu": [["br-fr-feu", 0.7]], "fr-foudre": [["br-fr-foudre", 0.7]], "fr-explosion": [["br-fr-explosion", 0.75]], "fr-caoutchouc": [["br-fr-caoutchouc", 0.85]],
  "fr-tenebres": [["br-fr-tenebres", 0.75]], "fr-seisme": [["br-fr-seisme", 0.75]], "fr-glace": [["br-fr-glace", 0.7]], "fr-magma": [["br-fr-magma", 0.7]], "fr-lumiere": [["br-fr-lumiere", 0.65]],
  "dragon-sortie": [["br-at-dragon-sortie", 0.85]], "dragon-vol": [["br-at-dragon-vol", 0.6]], "dragon-rugit": [["br-at-dragon-rugit", 0.8]], "dragon-souffle": [["br-at-dragon-souffle", 0.75]],
  "feu-jet": [["br-at-dragon-souffle", 0.5]], "ulti-titre": [["br-at-ulti-titre", 0.55]], "ulti-montee": [["br-at-ulti-montee", 0.5]], "ulti-impact": [["br-at-ulti-impact", 0.7]],
  "foudre-tonnerre": [["br-at-foudre-tonnerre", 0.8]], "foudre-crepite": [["br-at-foudre-crepite", 0.45]], "foudre-oiseau": [["br-at-foudre-oiseau", 0.8]], "explosion-grosse": [["br-at-explosion-grosse", 0.8]], "explosion-moyenne": [["br-at-explosion-grosse", 0.5]],
  "caoutchouc-etire": [["br-at-caoutchouc-etire", 0.6]], "caoutchouc-poing": [["br-at-caoutchouc-poing", 0.6]], "tenebres-aspire": [["br-at-tenebres-aspire", 0.65]], "tenebres-coup": [["br-at-tenebres-coup", 0.75]],
  "seisme-gronde": [["br-at-seisme-gronde", 0.7]], "seisme-brise": [["br-at-seisme-brise", 0.65]], "glace-gel": [["br-at-glace-gel", 0.6]], "glace-souffle": [["br-at-glace-gel", 0.5]], "glace-brise": [["br-at-glace-brise", 0.7]],
  "magma-eruption": [["br-at-magma-eruption", 0.8]], "magma-coulee": [["br-at-magma-coulee", 0.55]], "lumiere-rayon": [["br-at-lumiere-rayon", 0.55]], "lumiere-charge": [["br-at-lumiere-charge", 0.55]],
};
// (le même bruit ne repart pas plus souvent que ça, en secondes)
const ECART = { "bd-coup": 0.07, "bd-atterrit": 0.12, "bd-arrive": 0.1, "bd-crit": 0.12, feu: 1.5, plouf: 0.25, "bd-pouvoir": 0.15 };
function creerSons(actif) {
  const S = { ctx: null, tampons: new Map(), derniers: new Map(), maitre: null };
  const contexte = () => {
    if (!actif) return null;
    if (!S.ctx) {
      try { S.ctx = new (window.AudioContext || window.webkitAudioContext)(); S.maitre = S.ctx.createGain(); S.maitre.gain.value = 0.9; S.maitre.connect(S.ctx.destination); } catch { actif = false; return null; }
      // (dans un onglet, le son attend un premier clic ; dans OBS, il part tout de suite)
      const reveil = () => { try { S.ctx.resume(); } catch {} };
      addEventListener("pointerdown", reveil, { once: true });
      addEventListener("keydown", reveil, { once: true });
    }
    if (S.ctx.state === "suspended") S.ctx.resume().catch(() => {});
    return S.ctx;
  };
  const tampon = (fichier) => {
    if (S.tampons.has(fichier)) return S.tampons.get(fichier);
    const ctx = contexte();
    if (!ctx) return Promise.resolve(null);
    const p = fetch(`/son/${fichier}.m4a`).then((r) => (r.ok ? r.arrayBuffer() : null)).then((a) => (a ? new Promise((ok) => ctx.decodeAudioData(a, ok, () => ok(null))) : null)).catch(() => null);
    S.tampons.set(fichier, p);
    return p;
  };
  function jouer(nom) {
    if (!actif) return;
    const t = performance.now() / 1000;
    if (ECART[nom] && t - (S.derniers.get(nom) || 0) < ECART[nom]) return;
    S.derniers.set(nom, t);
    let liste = SONS[nom];
    const cri = /^cri-([a-z]{2,20})-([0-2])$/.exec(nom);
    if (cri) { if (!CRIS.has(cri[1])) return; liste = [[nom, 0.95]]; }
    for (const [fichier, volume] of liste || []) {
      tampon(fichier).then((b) => {
        const ctx = S.ctx;
        if (!b || !ctx) return;
        const src = ctx.createBufferSource(), g = ctx.createGain();
        src.buffer = b;
        if (nom === "bd-coup") src.playbackRate.value = 0.85 + Math.random() * 0.4;
        g.gain.value = volume;
        src.connect(g).connect(S.maitre);
        src.start();
      });
    }
  }
  function precharger(noms) { for (const n of noms) for (const [f] of SONS[n] || []) tampon(f); }
  return { jouer, precharger, contexte };
}

// ---------- la musique des combats (?musique=oui) : un thème pendant la bataille, celui de la finale, puis la fin ----------
function creerMusique(sons, actif) {
  const M = { src: null, gain: null, cle: "" };
  function jouer(cle, { boucle = true } = {}) {
    if (!actif || M.cle === cle) return;
    arreter(1.2);
    M.cle = cle;
    const ctx = sons.contexte();
    if (!ctx) return;
    fetch(`/musique/battle/${cle}.m4a`).then((r) => (r.ok ? r.arrayBuffer() : null)).then((a) => (a ? new Promise((ok) => ctx.decodeAudioData(a, ok, () => ok(null))) : null)).then((b) => {
      if (!b || M.cle !== cle) return;
      const src = ctx.createBufferSource(), g = ctx.createGain();
      src.buffer = b; src.loop = boucle;
      g.gain.setValueAtTime(0.0001, ctx.currentTime);
      g.gain.linearRampToValueAtTime(0.32, ctx.currentTime + 1.5);
      src.connect(g).connect(ctx.destination);
      src.start();
      M.src = src; M.gain = g;
    }).catch(() => {});
  }
  function arreter(fondu = 1.5) {
    M.cle = "";
    const { src, gain } = M;
    M.src = M.gain = null;
    if (!src || !gain) return;
    try { const t = gain.context.currentTime; gain.gain.cancelScheduledValues(t); gain.gain.setValueAtTime(gain.gain.value, t); gain.gain.linearRampToValueAtTime(0.0001, t + fondu); src.stop(t + fondu + 0.05); } catch {}
  }
  return { jouer, arreter };
}

// ---------- l'écran : l'île, le bandeau, les K.O., les annonces, la fin (le même pour la vraie bataille et l'essai) ----------
async function creerEcranBataille({ scene, P, film = false }) {
  const FILM = film;
  // l'heure (ms) : la vraie, ou celle du film (l'essai filmé image par image)
  const temps = { t: 0, base: Date.now(), maintenant: () => (FILM ? temps.base + temps.t * 1000 : Date.now()), avancer(dt) { temps.t += dt; }, zero() {} };
  const sons = creerSons(P.get("son") !== "non");
  const musique = creerMusique(sons, P.get("musique") === "oui");
  if (!document.querySelector('link[href="/bataille.css"]')) {
    const l = document.createElement("link");
    l.rel = "stylesheet"; l.href = "/bataille.css";
    document.head.append(l);
  }
  // ---------- l'écran ----------
  const ecran = el("div", "bd-ecran");
  const toile = el("canvas", "bd-toile");
  const couche = el("div", "bd-couche");
  const bandeau = el("div", "bd-bandeau");
  const bSur = el("small", "", "L'ÎLE SANS RETOUR"), bTitre = el("strong", "", ""), bSous = el("span", "", "");
  bandeau.append(bSur, bTitre, bSous);
  const fil = el("ol", "bd-fil");
  const aide = el("div", "bd-aide");
  aide.innerHTML = '<b>!jouer</b> débarque sur l\'île<br><b>!attaque</b> lance ton pouvoir quand ta jauge brille<br><b>!parie pseudo</b> parie sur un pirate (sans jouer)';
  const paris = el("div", "bd-paris");
  const annonce = el("div", "bd-annonce");
  const finCarte = el("div", "bd-fin");
  ecran.append(toile, couche, bandeau, fil, aide, paris, annonce, finCarte);
  scene.append(ecran);

  // ---------- l'île ----------
  let rendu = null;
  const ile = await chargerIle().catch(() => null);
  const roster = new Map();
  const E = { phase: "fermee", finEmb: 0, joueurs: 0, vivants: 0, paris: [], parieurs: 0, prochaineMaree: 0, combatDepuis: 0, fin: null, finVue: 0, cache: true, maree: 0, tempete: false };
  rendu = creerBattle3D(toile, { couche, ile, son: (n) => sons.jouer(n), evenement: (e) => quandVu(e) });
  rendu.direct.activer(true);
  rendu.direct.echelle(0.75);
  sons.precharger(["bd-coup", "bd-crit", "choc", "tombe", "bd-pouvoir", "bd-atterrit", "maree", "bd-go", "bd-compte", "victoire"]);
  const montrer = (oui) => {
    if (E.cache === !oui) return;
    E.cache = !oui;
    ecran.classList.toggle("visible", oui);
    if (!FILM) rendu.pause(!oui);
  };
  montrer(false);

  // ---------- ce qui arrive à l'écran, au moment où l'île le joue ----------
  function quandVu(e) {
    switch (e.t) {
      case "go": grand("À L'ABORDAGE !", "or", 1800); sons.jouer("bd-go"); E.combatDepuis = temps.maintenant(); musique.jouer(`duel-${1 + Math.floor(Math.random() * 7)}`); break;
      case "ko": {
        const b = roster.get(e.b), a = e.a >= 0 ? roster.get(e.a) : null;
        const li = el("li", "");
        if (a) { const x = el("b", "", a.nom); x.style.color = couleur(a.couleur); li.append(x, el("i", "", " ⚔ ")); }
        else li.append(el("i", "", { maree: "🌊 ", lave: "🌋 ", tempete: "⛈️ ", brule: "🔥 ", poison: "☠️ " }[e.cause] || "💀 "));
        const y = el("s", "", b?.nom || "Pirate");
        y.style.color = couleur(b?.couleur);
        li.append(y);
        fil.prepend(li);
        while (fil.children.length > 6) fil.lastChild.remove();
        setTimeout(() => li.classList.add("vieux"), 6000);
        break;
      }
      case "maree": grand("LA MARÉE MONTE !", "bleu", 2200); break;
      case "tempete": grand("LA TEMPÊTE !", "rouge", 2400); break;
      case "rois": grand("HAKI DES ROIS", "rouge", 1600); break;
      case "fin": montrerFin(e); break;
      default: break;
    }
  }
  const couleur = (c) => (/^#[0-9a-f]{6}$/i.test(String(c || "")) ? c : "#fff0f7");
  let grandT = 0;
  function grand(texte, classe, duree) {
    annonce.className = `bd-annonce ${classe} entre`;
    annonce.textContent = texte;
    clearTimeout(grandT);
    grandT = setTimeout(() => annonce.classList.remove("entre"), duree);
  }
  function montrerFin(e) {
    E.phase = "fin";
    E.finVue = temps.maintenant();
    musique.jouer("fin", { boucle: false });
    const g = e.gagnant >= 0 ? roster.get(e.gagnant) : null;
    finCarte.replaceChildren();
    if (e.arretee || !g) {
      finCarte.append(el("small", "", "L'ÎLE SANS RETOUR"), el("strong", "", "Bataille arrêtée"));
    } else {
      const nom = el("strong", "bd-fin-nom", g.nom);
      nom.style.color = couleur(g.couleur);
      const ligne = [FRUIT_DE[g.fruit] ? `Fruit ${FRUIT_DE[g.fruit]}` : "", NOMS_TECHS[g.tech] || ""].filter(Boolean).join(" · ");
      finCarte.append(el("small", "", "DERNIER PIRATE DEBOUT"), nom, el("span", "bd-fin-fruit", ligne));
      const ko = e.kos?.[e.gagnant];
      const podium = (e.classement || []).slice(1, 3).map((i, k) => `${k + 2}ᵉ ${roster.get(i)?.nom || "?"}`);
      const mvp = e.mvp >= 0 && e.mvp !== e.gagnant ? `Le plus de K.O. : ${roster.get(e.mvp)?.nom || "?"}` : "";
      const bas = el("div", "bd-fin-bas");
      if (podium.length) bas.append(el("span", "", podium.join(" · ")));
      if (mvp) bas.append(el("span", "", mvp));
      if (ko != null) bas.append(el("span", "", `${pluriel(ko, "K.O.", "K.O.")} pour le vainqueur`));
      const gagnantsParis = e.parisGagnants || [];
      if (e.parieurs) bas.append(el("span", "or", gagnantsParis.length ? `${pluriel(gagnantsParis.length, "pari gagné", "paris gagnés")} : ${gagnantsParis.slice(0, 8).join(", ")}${gagnantsParis.length > 8 ? "…" : ""}` : "Personne n'avait parié sur lui !"));
      finCarte.append(bas);
    }
    finCarte.classList.add("entre");
    bandeau.classList.add("discret");
    aide.classList.remove("entre");
    paris.classList.remove("entre");
    setTimeout(() => { if (E.phase === "fin" && temps.maintenant() - E.finVue >= FIN_OBS - 50) { finCarte.classList.remove("entre"); setTimeout(() => { if (E.phase === "fin") { montrer(false); musique.arreter(); } }, 900); } }, FIN_OBS);
  }
  // ---------- le bandeau du haut et les paris : redessinés 4 fois par seconde ----------
  function bandeauMaj() {
    if (E.cache) return;
    if (E.phase === "embarquement") {
      const reste = Math.max(0, Math.ceil((E.finEmb - temps.maintenant()) / 1000));
      bTitre.textContent = "TAPE !jouer POUR DÉBARQUER";
      bSous.textContent = `${pluriel(E.joueurs, "pirate")} sur l'île · départ dans ${mmss(reste)}`;
      aide.classList.add("entre");
    } else if (E.phase === "compte") {
      bTitre.textContent = "TOUT LE MONDE EN PLACE";
      bSous.textContent = pluriel(E.joueurs, "pirate");
    } else if (E.phase === "combat") {
      bTitre.textContent = `${pluriel(E.vivants, "PIRATE DEBOUT", "PIRATES DEBOUT")}`;
      const t = (temps.maintenant() - E.combatDepuis) / 1000;
      const prochaine = BAT.maree.temps.find((x) => x - 5 > t);
      bSous.textContent = E.tempete || t > BAT.tempete.debut ? "La tempête frappe tout le monde !" : prochaine != null ? `Marée dans ${Math.max(0, Math.ceil(prochaine - t))} s · !attaque quand ta jauge brille` : "La mer ne redescendra pas…";
      if (t > 25) aide.classList.remove("entre");
    }
    // les favoris des paris
    if ((E.phase === "embarquement" || E.phase === "compte") && E.paris.length) {
      paris.replaceChildren(el("small", "", `PARIS · ${pluriel(E.parieurs, "parieur")}`), ...E.paris.slice(0, 3).map(([i, n]) => { const r = roster.get(i); const s = el("span", ""); const b = el("b", "", r?.nom || "?"); b.style.color = couleur(r?.couleur); s.append(b, ` ${n}`); return s; }));
      paris.classList.add("entre");
    } else if (E.phase === "combat") paris.classList.remove("entre");
  }
  setInterval(bandeauMaj, 250);
  if (FILM) { const av = temps.avancer; temps.avancer = (dt) => { av(dt); bandeauMaj(); }; }

  // tout repart à zéro (une nouvelle bataille, ou la page qui se débranche)
  function remettre() {
    rendu.direct.vider();
    roster.clear();
    fil.replaceChildren();
    finCarte.classList.remove("entre");
    bandeau.classList.remove("discret");
    aide.classList.remove("entre");
    paris.classList.remove("entre");
    E.tempete = false;
  }

  // ---------- ce qui vient de la bataille (le bot, ou l'essai) ----------
  const sur = {
    phase(p) {
      const avant = E.phase;
      Object.assign(E, p);
      if (E.phase === "embarquement" && avant !== "embarquement") {
        // une nouvelle bataille : tout repart
        remettre();
        montrer(true);
        grand("L'ÎLE SANS RETOUR", "or", 2600);
        musique.arreter();
      }
      if (E.phase === "compte" && avant !== "compte") {
        let n = 3;
        const tic = () => { if (E.phase !== "compte" || n <= 0) return; grand(String(n), "blanc", 800); sons.jouer("bd-compte"); n -= 1; setTimeout(tic, 1000); };
        tic();
      }
      // (« attente » : plus de bataille sur le bot ; « fermee » : la page débranchée)
      if ((E.phase === "fermee" || E.phase === "attente") && avant !== E.phase) { montrer(false); musique.arreter(); }
      // (une page branchée en plein départ ou en plein combat : l'île apparaît tout de suite)
      if ((E.phase === "compte" || E.phase === "combat") && E.cache) montrer(true);
      bandeauMaj();
    },
    roster(liste) {
      for (const r of liste) { if (!roster.has(r.i) && E.phase === "embarquement") sons.jouer("bd-arrive"); roster.set(r.i, r); }
      rendu.direct.roster(liste);
      E.joueurs = roster.size;
    },
    instantane(s) { rendu.direct.instantane(s); E.vivants = s.vivants; },
    evenements(tick, l) { rendu.direct.evenements(tick, l); },
  };
  return { sur, rendu, temps, E, roster, remettre, montrer };
}

// ?essai=ile : la bataille d'essai, jouée par la page (obs.js)
export async function demarrer({ scene, P }) {
  const x = await creerEcranBataille({ scene, P, film: P.get("film") === "1" });
  essai(x.sur, P, x.rendu, x.temps);
  window.__obsBataille = x;
}

// le lien OBS des jeux live (js/obs-sons.js) : la vraie bataille, celle du bot, avec le code de la régie
export async function brancherBataille({ scene, P, code }) {
  const x = await creerEcranBataille({ scene, P });
  const lien = brancher(x.sur, code);
  lien.ouvrir();
  window.__obsBataille = { ...x, lien };
  return {
    brancher() { lien.ouvrir(); },
    // la régie est passée à un autre jeu : on se débranche, et l'île s'efface
    debrancher() { lien.fermer(); x.sur.phase({ phase: "fermee" }); x.remettre(); },
  };
}

// ---------- la bataille d'essai : jouée ici, avec des pirates aux noms inventés ----------
// Tout suit l'horloge de l'essai (en secondes) : les arrivées, le départ, les pas de la bataille. D'habitude elle suit le
// vrai temps ; avec &film=1, c'est celui qui filme qui l'avance, image par image (window.__film.pas(n), 30 images/s).
function essai(sur, P, rendu, temps) {
  const n = Math.max(2, Math.min(BAT.places, Number(P.get("pirates")) || 24));
  const emb = Math.max(4, Math.min(120, Number(P.get("embarquement")) || EMBARQUEMENT_ESSAI));
  const COULEURS = ["#ff4f9a", "#3fd0ff", "#ffcf5c", "#8dff7a", "#b06bff", "#ff7a24", "#5aa0ff", "#ff8fc6", "#2fd39a", "#ffffff", "#ff3d55", "#9aa8ff"];
  const graine = Number(P.get("graine")) || (Date.now() & 0xffffff);
  const film = P.get("film") === "1";
  let alea = graine >>> 0 || 1;
  const hasard = () => ((alea = (alea * 16807) % 2147483647) / 2147483647);
  let e = null, T = 0, joueurs = [], arrives = 0, ordres = [], fini = -1, phase = "";
  const melange = (l) => { const a = l.slice(); for (let k = a.length - 1; k > 0; k--) { const j = Math.floor(hasard() * (k + 1)); [a[k], a[j]] = [a[j], a[k]]; } return a; };
  function nouvelle() {
    e = nouvelleBataille({ graine: Math.floor(hasard() * 1e9) });
    joueurs = melange(NOMS_PNJ).slice(0, n).map((nom, k) => ({ nom, couleur: COULEURS[k % COULEURS.length], pnj: k % 3 === 0, nivF: k === 1 ? 5 : k === 4 ? 4 : 2 }));
    T = 0; arrives = 0; fini = -1; phase = "embarquement";
    temps.zero();
    sur.phase({ phase: "embarquement", finEmb: temps.maintenant() + emb * 1000, joueurs: 0, paris: [], parieurs: 0 });
  }
  function avancerEssai(dt) {
    T += dt;
    // ils débarquent un par un, pendant les trois quarts de l'embarquement
    while (phase === "embarquement" && arrives < joueurs.length && T >= (arrives + 1) * (emb * 0.75) / joueurs.length) {
      const j = joueurs[arrives++];
      const p = ajouter(e, j);
      if (p) p.couleur = j.couleur;
      sur.roster(rosterDe(e).map((r) => ({ ...r, couleur: e.pirates[r.i].couleur || "" })));
      const parisFaux = e.pirates.map((q) => [q.i, (q.i * 7 + 3) % 5]).sort((a, b) => b[1] - a[1]).slice(0, 3);
      sur.phase({ joueurs: e.pirates.length, paris: parisFaux, parieurs: 9 + e.pirates.length });
    }
    if (phase === "embarquement" && T >= emb) { phase = "compte"; sur.phase({ phase: "compte" }); }
    if (phase === "compte" && T >= emb + 3) { phase = "combat"; demarrerBataille(e); sur.phase({ phase: "combat" }); }
    // les pas de la bataille (20 par seconde de l'essai)
    const voulu = Math.floor(T / BAT.pas);
    while (e.tick < voulu && e.phase !== "fin") {
      for (const p of e.pirates) if (!p.pnj && p.etat === "debout" && p.jauge >= 1 && hasard() < 0.02) ordres.push({ i: p.i, k: "attaque" });
      const ev = avancer(e, ordres);
      ordres = [];
      if (ev.length) sur.evenements(e.tick, ev.map((x) => (x.t === "fin" ? { ...x, kos: e.pirates.map((p) => p.kos), parieurs: 14, parisGagnants: ["Mousse Corail", "La Sardine", "Vigie"] } : x)));
      if (e.tick % BAT.envoi === 0 || e.phase === "fin") sur.instantane(etatDe(e));
      if (e.phase === "fin") fini = T;
    }
    // une autre bataille 30 s après la fin (pour régler la source tranquillement)
    if (fini >= 0 && T - fini > FIN_OBS / 1000 + 10) nouvelle();
  }
  nouvelle();
  if (film) {
    rendu.direct.horloge(() => T);
    window.__film = {
      pas(k = 1) { for (let i = 0; i < k; i++) { avancerEssai(1 / 30); temps.avancer(1 / 30); rendu.avancer(1 / 30, i === k - 1); } return { T: +T.toFixed(2), phase: e.phase, vivants: e.pirates.filter((p) => p.etat === "debout").length, n: e.pirates.length }; },
    };
  } else {
    let avant = performance.now();
    setInterval(() => { const m = performance.now(); avancerEssai(Math.min(1, (m - avant) / 1000)); avant = m; }, 50);
  }
  window.__essaiBataille = { get e() { return e; }, attaque(i) { ordres.push({ i, k: "attaque" }); } };
}

// ---------- la vraie bataille : le serveur en direct du bot (chemin /bataille) ----------
// Une page qui n'a pas la même version du jeu que le bot se recharge (au plus une fois tous les quarts d'heure : si le
// site n'est pas encore à jour, elle attend sans insister).
function brancher(sur, code) {
  const L = { actif: false, ws: null, adresse: "", attente: 1000, minuteur: 0 };
  const plusTard = (ms) => { clearTimeout(L.minuteur); L.minuteur = setTimeout(ouvrir, ms); };
  function recharger() {
    let avant = 0;
    try { avant = Number(sessionStorage.getItem("bd-recharge")) || 0; } catch {}
    if (Date.now() - avant > 15 * 60_000) {
      try { sessionStorage.setItem("bd-recharge", String(Date.now())); } catch {}
      setTimeout(() => location.reload(), 2500);
      return true;
    }
    return false;
  }
  async function ouvrir() {
    clearTimeout(L.minuteur);
    if (!L.actif || L.ws) return;
    if (!L.adresse) {
      try {
        const r = await fetch("/api/public", { cache: "no-store" });
        const d = await r.json();
        L.adresse = typeof d?.bataille?.adresse === "string" && /^wss:\/\/[a-z0-9.-]+(:\d{1,5})?\/bataille$/i.test(d.bataille.adresse) ? d.bataille.adresse : "";
      } catch {}
      if (!L.actif || L.ws) return;
      if (!L.adresse) { plusTard(30_000); return; }
    }
    let ws;
    try { ws = new WebSocket(L.adresse); } catch { plusTard(L.attente); return; }
    L.ws = ws;
    ws.binaryType = "arraybuffer";
    ws.addEventListener("open", () => { L.attente = 1000; ws.send(JSON.stringify({ k: "bonjour", v: BAT.version, role: "obs", code })); });
    ws.addEventListener("message", (m) => {
      if (L.ws !== ws) return;
      if (typeof m.data !== "string") { const s = decoder(m.data); if (s) sur.instantane(s); return; }
      let x = null;
      try { x = JSON.parse(m.data); } catch { return; }
      if (!x || typeof x.k !== "string") return;
      if (x.k === "salut" || x.k === "etat") {
        // (la phase d'abord : une nouvelle bataille remet tout à zéro, puis ses pirates arrivent)
        sur.phase({ phase: x.phase || "attente", finEmb: Date.now() + (Number(x.reste) || 0), joueurs: x.joueurs ?? 0, paris: Array.isArray(x.paris) ? x.paris : [], parieurs: x.parieurs || 0 });
        if (Array.isArray(x.roster)) sur.roster(x.roster);
      } else if (x.k === "roster") sur.roster(x.liste || []);
      else if (x.k === "ev") sur.evenements(Number(x.tick) || 0, Array.isArray(x.l) ? x.l : []);
      else if (x.k === "erreur" && x.code === "version") L.version = true;
    });
    ws.addEventListener("close", (e) => {
      if (L.ws !== ws) return;
      L.ws = null;
      if (!L.actif) return;
      // une autre version du jeu : la page se recharge (ou attend) ; trop de batailles en même temps : on réessaie plus tard
      if (L.version || e.code === 4001) { L.version = false; if (!recharger()) plusTard(5 * 60_000); return; }
      if (e.code === 4003) { plusTard(30_000); return; }
      L.attente = Math.min(20_000, L.attente * 1.6);
      plusTard(L.attente);
    });
  }
  return {
    ouvrir() { if (L.actif) return; L.actif = true; L.attente = 1000; ouvrir(); },
    fermer() {
      L.actif = false;
      clearTimeout(L.minuteur);
      const ws = L.ws;
      L.ws = null;
      if (ws) { try { ws.close(1000, "fin"); } catch {} }
    },
  };
}
