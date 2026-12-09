// LE TOURNOI DE SONS dans OBS : la page /obs?sons=<code>, une source navigateur rien que pour lui (obs.js la charge et
// s'arrête là). Le code vient de la régie du streameur (la page /jeu-live, « Lancer en live ») : elle seule envoie l'écran,
// par le serveur en direct du bot (wss://…/sons, l'adresse est dans /api/public). La page montre le duel, les votes du chat
// qui montent, le temps qui reste, le gagnant, puis le champion (js/sons-ecran.js). Rien n'est gardé, aucun pseudo.
// Taille conseillée de la source : 1920 × 1080 (l'écran est en 16:9 et suit la taille de la source).
// Réglages dans l'adresse : ?essai=sons (un tournoi d'exemple en boucle, sans le bot) · ?fond=oui (un fond sombre).

import { creerEcran } from "/js/sons-ecran.js";

const lire = async (adresse) => { try { const r = await fetch(adresse, { headers: { Accept: "application/json" }, cache: "no-store" }); return await r.json(); } catch { return null; } };
const el = (balise, classe, ...enfants) => {
  const n = document.createElement(balise);
  if (classe) n.className = classe;
  for (const e of enfants) if (e !== null && e !== undefined && e !== false) n.append(e);
  return n;
};

// ?essai=sons : un duel d'exemple (des sons inventés), le vote, le gagnant, puis le champion, en boucle
const DEMO = {
  titre: "Les sons de l'été",
  a: { t: "Nuit sur la plage", a: "Les Mouettes" },
  b: { t: "Soleil de minuit", a: "Kora & Lune" },
};

export function demarrer({ scene, P }) {
  const ESSAI = (P.get("essai") || "").toLowerCase() === "sons";
  const CODE = /^[A-Za-z0-9]{10,32}$/.test(P.get("sons") || "") ? P.get("sons") : "";
  const DANS_OBS = Boolean(window.obsstudio);
  const lien = document.createElement("link");
  lien.rel = "stylesheet";
  lien.href = "/sons-ecran.css";
  document.head.append(lien);
  const boite = el("div", "sons-obs");
  scene.append(boite);
  const ecran = creerEcran(boite);

  function demo() {
    const base = { v: 1, titre: DEMO.titre, n: 8, k: 4, total: 7, tour: "Demi-finales", duel: 1, duels: 2, a: DEMO.a, b: DEMO.b, duree: 20 };
    const pas = [
      [0, { ...base, phase: "ecoute", lecture: 0, votes: [0, 0] }],
      [4000, { ...base, phase: "ecoute", lecture: 1, votes: [0, 0] }],
      [8000, { ...base, phase: "vote", votes: [0, 0], reste: 20000 }],
    ];
    for (const [t, e] of pas) setTimeout(() => ecran.maj(e), t);
    const votes = [[9000, [1, 0]], [10000, [3, 1]], [11500, [5, 4]], [13000, [8, 7]], [15000, [12, 9]], [17000, [15, 14]], [19000, [19, 16]], [21000, [24, 19]], [24000, [28, 21]], [26500, [31, 22]]];
    for (const [t, v] of votes) setTimeout(() => ecran.votes(v), t);
    setTimeout(() => ecran.maj({ ...base, phase: "resultat", votes: [31, 22], gagnant: 0 }), 28000);
    setTimeout(() => ecran.maj({ v: 1, titre: DEMO.titre, n: 8, phase: "fini", champion: DEMO.a }), 33000);
    setTimeout(demo, 41000);
  }

  // ---------- la connexion au serveur en direct du bot (l'adresse vient du site) ----------
  let ws = null;
  let adresse = "";
  let lu = false;
  let branche = false;
  let recu = false;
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
    if (ws || !CODE) return;
    const d = await lire("/api/public");
    if (ws) return;
    if (d && !d.horsLigne) {
      lu = true;
      const x = d.sons?.adresse;
      adresse = typeof x === "string" && /^wss:\/\/[a-z0-9.-]+(:\d{1,5})?\/sons$/i.test(x) ? x : "";
    }
    majAide();
    if (!adresse) { plusTard(20_000); return; }
    let s = null;
    try { s = new WebSocket(adresse); } catch { s = null; }
    if (!s) { plusTard(20_000); return; }
    ws = s;
    s.onopen = () => { vu = Date.now(); s.send(JSON.stringify({ k: "bonjour", role: "obs", code: CODE })); };
    s.onmessage = (e) => {
      vu = Date.now();
      essais = 0;
      let m = null;
      try { m = JSON.parse(e.data); } catch { return; }
      if (m?.k === "sons") { branche = true; recu = Boolean(m.e); ecran.maj(m.e); majAide(); }
      else if (m?.k === "votes" && Array.isArray(m.v)) ecran.votes(m.v);
    };
    s.onclose = (e) => {
      if (ws !== s) return;
      debrancher();
      essais += 1;
      majAide();
      plusTard(e?.code === 4004 ? 60_000 : Math.min(30_000, 1_500 * 2 ** Math.min(essais, 5)));
    };
  }
  setInterval(() => {
    if (!ws || ws.readyState !== 1) return;
    if (Date.now() - vu > 50_000) { debrancher(); majAide(); plusTard(1_000); return; }
    try { ws.send(JSON.stringify({ k: "p", c: Date.now() })); } catch { /* elle se ferme */ }
  }, 15_000);

  // ---------- hors d'OBS : un mot d'explication quand on bouge la souris ----------
  let aide = null;
  let aideLigne = null;
  let aideMinuteur = null;
  function majAide() {
    if (!aideLigne) return;
    const t = ESSAI ? "Essai : un duel d'exemple en boucle, sans le bot."
      : !CODE ? "⚠️ Il manque le code de ta régie dans l'adresse : copie le lien OBS donné sur la page Jeu live."
        : !lu ? "Connexion au site…"
          : !adresse ? "⏳ Le bot ne propose pas encore le tournoi de sons (sa mise à jour n'est pas installée)."
            : branche ? (recu ? "✅ Branchée à ta régie : le duel s'affiche ici." : "✅ Branchée. Lance le tournoi depuis ta régie (page Jeu live) : il s'affichera ici.")
              : "⏳ Connexion au bot…";
    if (aideLigne.textContent !== t) aideLigne.textContent = t;
  }
  function montrerAide() {
    if (DANS_OBS) return;
    if (!aide) {
      const exemple = new URLSearchParams(location.search);
      exemple.set("essai", "sons");
      exemple.set("fond", "oui");
      const lienEssai = el("a", "", "Voir un exemple");
      lienEssai.href = `${location.pathname}?${exemple}`;
      aideLigne = el("p", "aide-etat", "");
      aide = el("div", "aide",
        el("b", "", "Le tournoi de sons pour OBS"),
        el("p", "", "Ta régie (la page Jeu live du site) fait tourner le tournoi et lit les votes de ton chat ; cette page montre le duel à ton live."),
        el("p", "", "Dans OBS : une nouvelle source « Navigateur » avec cette adresse, en 1920 × 1080. Le son, lui, sort du lecteur Spotify de ta régie (capture audio du bureau)."),
        aideLigne,
        lienEssai);
      document.body.append(aide);
      majAide();
    }
    aide.hidden = false;
    clearTimeout(aideMinuteur);
    aideMinuteur = setTimeout(() => { if (aide) aide.hidden = true; }, 12_000);
  }
  if (!DANS_OBS) for (const geste of ["pointermove", "pointerdown", "keydown"]) window.addEventListener(geste, montrerAide, { passive: true });

  window.__obsSons = { etat: () => ({ essai: ESSAI, code: Boolean(CODE), adresse, lu, branche, recu }), maj: (e) => ecran.maj(e), votes: (v) => ecran.votes(v) };

  if (ESSAI) demo();
  else brancher();
}
