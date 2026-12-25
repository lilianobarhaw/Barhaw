// LES SONS QUI FONT PEUR dans OBS : la page /obs?peur=<chaîne>, une source navigateur rien que pour eux (obs.js la charge et
// s'arrête là). Elle n'affiche rien : quand un viewer prend la récompense de points de chaîne choisie (/peur recompense sur le
// Discord de Barhaw), le bot (lib/peur.js) envoie ici le nom d'un son, et la page le joue. Dans OBS, la surveillance audio de
// cette source part dans un câble audio virtuel (VB-Cable) que le jeu d'horreur prend comme micro : le jeu « entend » le son.
// Une deuxième source avec la même adresse, sans « Contrôler l'audio via OBS », le joue dans le casque du streamer (le bot
// envoie le son à toutes les pages de la chaîne). Le réglage pas à pas est dans le LISEZMOI du bot.
// Les 6 sons (son/peur/) ont été fabriqués pour Barhaw : libres de droits. Rien n'est gardé, aucun pseudo n'arrive ici.
// Réglages dans l'adresse : ?peur=<la chaîne Twitch> (sans rien : lilianobarhaw) · ?essai=peur (un son toutes les 8 s, sans
// le bot : pour régler le câble). Hors du live (navigateur, ou « Interagir » dans OBS), bouger la souris montre l'état de la
// page et un bouton par son, pour essayer.
//
// LES SONS D'HORREUR : ?horreur=<la chaîne Twitch> (sans rien : lilianobarhaw), la même page et la même récompense, mais avec
// les 20 sons de son/horreur/ (banque Artlist, sous la licence de Liliano, retravaillés : des cris d'un coup, des pièges
// « calme puis ça explose », des présences dans la pièce), faits pour sortir dans l'enceinte du streamer (récompense « Son
// d'horreur »). Le bot n'envoie qu'un numéro et un des 6 noms : c'est la page qui tire le son avec le numéro, donc toutes les
// pages de la chaîne jouent le même. Les 20 passent une fois avant de revenir, jamais deux fois de suite le même, et un son
// attend que celui d'avant soit fini. ?essai=horreur : les 20 à la suite, sans le bot.

export const SONS_PEUR = ["coups", "porte", "cri", "chuchotement", "fracas", "pas"];
const NOMS_PEUR = { coups: "Coups à la porte", porte: "Porte qui grince", cri: "Cri", chuchotement: "Chuchotement", fracas: "Fracas", pas: "Pas qui courent" };
const NOMS_HORREUR = {
  "cri-feroce": "Le cri féroce", hurlement: "Le hurlement de torture", femme: "La femme qui hurle", piano: "Le piano fracassé",
  violon: "Le violon massacré", enfants: "Les enfants possédés", demon: "Le démon surgit",
  boite: "La boîte à musique", "get-out": "« Get out »", rire: "Le rire du petit garçon", frappe: "On frappe à la porte",
  escalier: "Dans l'escalier", porte: "La porte qui claque", tronconneuse: "La tronçonneuse",
  souffle: "Il respire derrière toi", couteau: "Le couteau qu'on aiguise", os: "Les os qui craquent", morte: "La morte-vivante",
  sorciere: "La sorcière", "au-dela": "La voix de l'au-delà",
};
export const SONS_HORREUR = Object.keys(NOMS_HORREUR);
const VERSION_HORREUR = 1; // à augmenter quand un son change (les sons restent 7 jours dans la mémoire du navigateur)
const FILE_MAX = 12; // sons d'horreur qui attendent leur tour
const CHAINE_DEFAUT = "lilianobarhaw";

// le tirage : un paquet mélangé par tour de 20, le même pour toutes les pages qui reçoivent le même numéro
function melange(tour, n) {
  let g = (tour ^ 0x9e3779b9) >>> 0;
  const hasard = () => { g = (g + 0x6d2b79f5) >>> 0; let t = g; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const m = Array.from({ length: n }, (_, i) => i);
  for (let i = n - 1; i > 0; i -= 1) { const j = Math.floor(hasard() * (i + 1)); [m[i], m[j]] = [m[j], m[i]]; }
  return m;
}
export function tirerHorreur(numero, sons = SONS_HORREUR) {
  const n = sons.length;
  const x = Number.isFinite(numero) ? Math.max(0, Math.floor(numero)) : 0;
  const tour = Math.floor(x / n);
  const m = melange(tour, n);
  if (n > 2 && tour > 0 && m[0] === melange(tour - 1, n)[n - 1]) [m[0], m[1]] = [m[1], m[0]]; // pas le dernier du paquet d'avant
  return sons[m[x % n]];
}
const CAPTURE = Boolean(window.__capture);

const el = (balise, classe, ...enfants) => {
  const n = document.createElement(balise);
  if (classe) n.className = classe;
  for (const e of enfants) if (e !== null && e !== undefined && e !== false) n.append(e);
  return n;
};
const lire = async (adresse) => { try { const r = await fetch(adresse, { headers: { Accept: "application/json" }, cache: "no-store" }); return await r.json(); } catch { return null; } };

export function demarrer({ P }) {
  const essaiDit = (P.get("essai") || "").toLowerCase();
  const HORREUR = P.has("horreur") || essaiDit === "horreur";
  const ESSAI = essaiDit === "peur" || essaiDit === "horreur";
  const SONS = HORREUR ? SONS_HORREUR : SONS_PEUR;
  const NOMS = HORREUR ? NOMS_HORREUR : NOMS_PEUR;
  const brut = String(P.get(HORREUR ? "horreur" : "peur") || "").trim().toLowerCase().replace(/^@/, "");
  const CHAINE = !brut || brut === "oui" ? CHAINE_DEFAUT : /^[a-z0-9_]{3,25}$/.test(brut) ? brut : null;
  const DANS_OBS = Boolean(window.obsstudio);

  // ---------- les sons (chargés d'avance : ils partent tout de suite) ----------
  const essaiFormat = new Audio();
  const EXT = essaiFormat.canPlayType('audio/ogg; codecs="opus"') ? "ogg" : "mp3";
  const audios = new Map(SONS.map((s) => {
    const a = new Audio(HORREUR ? `/son/horreur/${s}.${EXT}?v=${VERSION_HORREUR}` : `/son/peur/${s}.${EXT}`);
    a.preload = "auto";
    return [s, a];
  }));
  let bloque = false; // un navigateur qui attend un clic avant de laisser passer le son (pas OBS)
  let dernier = null; // { son, le }
  let joues = 0;
  function jouer(son) {
    const a = audios.get(son);
    if (!a) return false;
    try { a.pause(); a.currentTime = 0; } catch { /* pas encore chargé */ }
    a.volume = 1;
    const p = a.play();
    if (p && typeof p.catch === "function") p.then(() => { bloque = false; majAide(); }).catch(() => { bloque = true; majAide(); });
    dernier = { son, le: Date.now() };
    joues += 1;
    majAide();
    return true;
  }
  // les sons d'horreur : un seul à la fois, le suivant attend la fin (le plus long dure 8,5 s, le bot en envoie un toutes les 5 s)
  const file = [];
  let enCours = null; // { a, garde }
  function finir() {
    if (!enCours) return;
    enCours.a.removeEventListener("ended", finir);
    clearTimeout(enCours.garde);
    enCours = null;
    setTimeout(passer, 500);
  }
  function passer() {
    if (enCours || !file.length) return;
    const son = file.shift();
    const a = audios.get(son);
    if (!a) { passer(); return; }
    enCours = { a, garde: setTimeout(finir, ((Number.isFinite(a.duration) ? a.duration : 9) + 2) * 1000) }; // (si la fin n'arrive jamais)
    a.addEventListener("ended", finir);
    jouer(son);
  }
  function ajouter(son) {
    if (file.length >= FILE_MAX) return false;
    file.push(son);
    passer();
    return true;
  }
  // un clic n'importe où autorise le son dans un navigateur
  window.addEventListener("pointerdown", () => {
    if (!bloque) return;
    bloque = false;
    const a = audios.get(SONS[0]);
    try { a.muted = true; a.play().then(() => { a.pause(); a.muted = false; a.currentTime = 0; }).catch(() => { a.muted = false; }); } catch { /* tant pis */ }
    majAide();
  }, { passive: true });

  // ---------- ?essai=peur : un son toutes les 8 s, sans le bot ----------
  function essai() {
    let i = 0;
    const suivant = () => { if (HORREUR) ajouter(SONS[i % SONS.length]); else jouer(SONS[i % SONS.length]); i += 1; };
    setTimeout(suivant, 1_000);
    setInterval(suivant, HORREUR ? 10_000 : 8_000);
  }

  // ---------- la connexion au serveur en direct du bot (l'adresse vient du site) ----------
  let ws = null;
  let adresse = "";
  let lu = false;
  let branche = false;
  let refusee = false; // la chaîne n'est pas (encore) reliée au bot : /peur connecter
  let recompense = "";
  let essais = 0;
  let vu = 0;
  let minuteur = null;
  function debrancher() {
    const s = ws;
    ws = null;
    branche = false;
    if (s) { s.onopen = s.onmessage = s.onclose = s.onerror = null; try { s.close(); } catch { /* déjà fermée */ } }
  }
  function plusTard(ms) { clearTimeout(minuteur); minuteur = setTimeout(brancher, ms); }
  async function brancher() {
    clearTimeout(minuteur);
    if (ws || !CHAINE) return;
    const d = await lire("/api/public");
    if (ws) return;
    if (d && !d.horsLigne) {
      lu = true;
      const x = d.peur?.adresse;
      adresse = typeof x === "string" && /^wss:\/\/[a-z0-9.-]+(:\d{1,5})?\/peur$/i.test(x) ? x : "";
    }
    majAide();
    if (!adresse) { plusTard(20_000); return; }
    let s = null;
    try { s = new WebSocket(adresse); } catch { s = null; }
    if (!s) { plusTard(20_000); return; }
    ws = s;
    s.onopen = () => { vu = Date.now(); s.send(JSON.stringify({ k: "bonjour", role: "obs", chaine: CHAINE })); };
    s.onmessage = (e) => {
      vu = Date.now();
      let m = null;
      try { m = JSON.parse(e.data); } catch { return; }
      if (m?.k === "etat") { branche = true; refusee = false; essais = 0; recompense = String(m.recompense || "").slice(0, 60); majAide(); }
      else if (m?.k === "son" && typeof m.son === "string") { if (HORREUR) ajouter(tirerHorreur(Number(m.n))); else jouer(m.son); }
    };
    s.onclose = (e) => {
      if (ws !== s) return;
      debrancher();
      essais += 1;
      refusee = e?.code === 4005;
      majAide();
      plusTard(e?.code === 4005 || e?.code === 4004 ? 60_000 : Math.min(30_000, 1_500 * 2 ** Math.min(essais, 5)));
    };
  }
  setInterval(() => {
    if (!ws || ws.readyState !== 1) return;
    if (Date.now() - vu > 50_000) { debrancher(); majAide(); plusTard(1_000); return; }
    try { ws.send(JSON.stringify({ k: "p", c: Date.now() })); } catch { /* elle se ferme */ }
  }, 15_000);

  // ---------- un mot d'explication quand on bouge la souris (navigateur, ou « Interagir » dans OBS) ----------
  let aide = null;
  let aideLigne = null;
  let aideMinuteur = null;
  function majAide() {
    if (!aideLigne) return;
    const t = ESSAI ? (HORREUR ? "Essai : les 20 sons à la suite, sans le bot." : "Essai : un son toutes les 8 secondes, sans le bot.")
      : CHAINE === null ? `⛔ Le nom de chaîne dans l'adresse n'est pas bon : ?${HORREUR ? "horreur" : "peur"}=<le pseudo Twitch de la chaîne>.`
      : !lu ? "Connexion au site…"
      : !adresse ? "⏳ Le bot ne propose pas encore les sons qui font peur (sa mise à jour n'est pas installée)."
      : refusee ? `⛔ La chaîne ${CHAINE} n'est pas encore reliée au bot : /peur connecter chaine:${CHAINE} sur le Discord de Barhaw.`
      : branche ? `✅ Branchée au bot pour ${CHAINE}${recompense ? ` (récompense « ${recompense} »)` : " (récompense pas encore choisie : /peur recompense)"}.`
      : "⏳ Connexion au bot…";
    const plus = bloque ? " 🔇 Clique une fois sur la page pour autoriser le son." : dernier ? ` Dernier son : ${NOMS[dernier.son] || dernier.son}.` : "";
    if (aideLigne.textContent !== t + plus) aideLigne.textContent = t + plus;
  }
  function montrerAide() {
    if (CAPTURE) return;
    if (!aide) {
      aideLigne = el("p", "aide-etat", "");
      const boutons = el("div", "aide-sons", ...SONS.map((s) => {
        const b = el("button", "", `▶ ${NOMS[s]}`);
        b.type = "button";
        b.addEventListener("click", () => { if (HORREUR) for (const x of audios.values()) x.pause(); jouer(s); });
        return b;
      }));
      aide = HORREUR ? el("div", "aide aide-horreur",
        el("b", "", "Les sons d'horreur"),
        el("p", "", "Quand un viewer prend la récompense « Son d'horreur », un des 20 sons passe ici, au hasard. Les 20 passent une fois avant de revenir."),
        el("p", "", "Baisse le volume avant d'essayer : ça hurle."),
        aideLigne,
        boutons) : el("div", "aide",
        el("b", "", "Les sons qui font peur"),
        el("p", "", "Quand un viewer prend la récompense de points de chaîne choisie, un son passe ici. Dans OBS, sa surveillance audio va dans le câble audio virtuel que le jeu prend comme micro."),
        el("p", "", "Dans OBS, deux sources « Navigateur » avec cette adresse : la première avec « Contrôler l'audio via OBS » coché, Surveillance audio « Surveillance seulement », périphérique de surveillance CABLE Input (pour le jeu) ; la seconde sans le cocher (pour ton casque). Les boutons ci-dessous font passer un son pour essayer."),
        aideLigne,
        boutons);
      document.body.append(aide);
      majAide();
    }
    aide.hidden = false;
    clearTimeout(aideMinuteur);
    aideMinuteur = setTimeout(() => { if (aide) aide.hidden = true; }, DANS_OBS ? 6_000 : 12_000);
  }
  for (const geste of ["pointermove", "pointerdown", "keydown"]) window.addEventListener(geste, montrerAide, { passive: true });

  window.__obsPeur = {
    etat: () => ({ essai: ESSAI, horreur: HORREUR, chaine: CHAINE, adresse, lu, branche, refusee, recompense, bloque, ext: EXT, joues, attente: file.length, dernier: dernier?.son || "" }),
    jouer: (s) => jouer(s),
    recevoir: (n) => ajouter(tirerHorreur(n)), // (pour les essais : comme un message du bot)
  };

  if (ESSAI) essai();
  else brancher();
}
