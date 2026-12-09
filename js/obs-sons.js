// LES JEUX LIVE dans OBS : la page /obs?sons=<code>, une source navigateur rien que pour eux (obs.js la charge et s'arrête
// là). Le code vient de la régie du streameur (la page /jeu-live) : elle seule envoie l'écran, par le serveur en direct du
// bot (wss://…/sons, l'adresse est dans /api/public). Le même lien sert à tous les jeux ; la page montre celui que la régie
// fait tourner : le tournoi de sons (js/sons-ecran.js), le blind test ou Devine le rang (js/jeux-ecran.js ; ce jeu-là est
// caché de la page Jeu live pour l'instant, mais l'écran est gardé). Rien n'est
// gardé ; les seuls pseudos affichés sont ceux du classement du live, envoyés par la régie.
// L'Île sans retour (le jeu n° 3) : la régie annonce seulement { jeu: "bataille" } ; la page charge alors l'île en 3D
// (js/obs-bataille.js, rien avant) et se branche à la bataille du bot (chemin /bataille, le même code), qui envoie tout.
// Taille conseillée de la source : 1920 × 1080 (l'écran est en 16:9 et suit la taille de la source).
// Réglages dans l'adresse : ?essai=sons, ?essai=blindtest ou ?essai=rang (un exemple en boucle, sans le bot) · ?fond=oui ;
// pour L'Île sans retour : ?essai=ile (obs.js la lance à part), ?son=non, ?musique=oui.

import { creerEcran } from "/js/sons-ecran.js";
import { creerEcranBlindtest, creerEcranRang } from "/js/jeux-ecran.js";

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

// ?essai=blindtest : deux manches d'exemple (des pseudos et des sons inventés), puis le classement final
const DEMO_BT = { titre: "Les sons de l'été", sons: [{ t: "Nuit sur la plage", a: "Les Mouettes" }, { t: "Soleil de minuit", a: "Kora & Lune" }] };
const DEMO_PSEUDOS = ["Mouette_Rieuse", "CapitaineBulle", "Kiwi_42", "LunaTique", "Pixel_Pirate", "Zebulon", "MiaouMiaou", "Nuage_Rose"];
// ?essai=rang : un clip, le vote du chat, puis la réponse

const ESSAIS = ["sons", "blindtest", "rang"];
export function demarrer({ scene, P }) {
  const ESSAI = ESSAIS.includes((P.get("essai") || "").toLowerCase()) ? (P.get("essai") || "").toLowerCase() : "";
  const CODE = /^[A-Za-z0-9]{10,32}$/.test(P.get("sons") || "") ? P.get("sons") : "";
  const DANS_OBS = Boolean(window.obsstudio);
  for (const css of ["/sons-ecran.css", "/jeux-ecran.css"]) {
    const lien = document.createElement("link");
    lien.rel = "stylesheet";
    lien.href = css;
    document.head.append(lien);
  }
  const boite = el("div", "sons-obs");
  scene.append(boite);
  // un seul écran à la fois : celui du jeu que la régie fait tourner
  let jeu = "tournoi";
  let ecran = creerEcran(boite);
  // la page se vide en fondu : quand la régie le demande (la fin d'une partie, au bout de 20 s ; la régie fermée), et,
  // par sécurité, si l'écran de fin reste là sans nouvelle de la régie (une régie fermée d'un coup) : rien ne traîne
  const FIN = () => (Number(window.__finObs) || 20_000) + 5_000;
  let sortie = null;
  let filet = null;
  function vider() {
    clearTimeout(filet);
    if (sortie) return;
    if (!boite.querySelector(".se-panneau")) { ecran.maj(null); return; }
    boite.classList.add("sort");
    sortie = setTimeout(() => { sortie = null; boite.classList.remove("sort"); ecran.maj(null); }, 850);
  }
  // L'Île sans retour : chargée la première fois que la régie y passe, puis branchée ou débranchée
  let bataille = null;
  function brancherBataille(oui) {
    if (oui && !bataille) {
      bataille = import("/js/obs-bataille.js").then((m) => m.brancherBataille({ scene, P, code: CODE })).catch(() => { bataille = null; return null; });
      return;
    }
    bataille?.then((b) => (oui ? b?.brancher() : b?.debrancher()));
  }
  function montrer(e) {
    clearTimeout(filet);
    const ile = e?.jeu === "bataille";
    if (jeu === "bataille" && !ile) {
      // la régie a quitté l'île (un autre jeu, ou plus rien) : la bataille se débranche
      brancherBataille(false);
      if (!e || typeof e !== "object") return;
      jeu = "";
    }
    if (ile) {
      if (jeu !== "bataille") {
        // l'écran du jeu d'avant s'en va tout de suite : l'île prend toute la place
        clearTimeout(sortie);
        sortie = null;
        boite.classList.remove("sort");
        boite.replaceChildren();
        jeu = "bataille";
      }
      if (CODE) brancherBataille(true);
      return;
    }
    if (!e || typeof e !== "object") { vider(); return; }
    if (sortie) { clearTimeout(sortie); sortie = null; boite.classList.remove("sort"); }
    const j = e.jeu === "blindtest" || e.jeu === "rang" ? e.jeu : "tournoi";
    if (j !== jeu) {
      boite.replaceChildren();
      ecran = j === "blindtest" ? creerEcranBlindtest(boite) : j === "rang" ? creerEcranRang(boite) : creerEcran(boite);
      jeu = j;
    }
    ecran.maj(e);
    if (e.phase === "fini") filet = setTimeout(vider, FIN());
  }

  function demoBlindtest() {
    const top = (n) => DEMO_PSEUDOS.slice(0, n).map((nom, i) => ({ nom, points: Math.max(1, 6 - i) }));
    const base = { jeu: "blindtest", v: 1, titre: DEMO_BT.titre, total: 10, duree: 20 };
    const pas = [
      [0, { ...base, manche: 4, phase: "attente", top: top(5) }],
      [1500, { ...base, manche: 4, phase: "ecoute", reste: 20000, indice: "", top: top(5) }],
      [8200, { ...base, manche: 4, phase: "ecoute", reste: 13300, indice: "_ _ _ _   _ _ _ _   _ _   _ _ _ _ _ _", top: top(5) }],
      [12000, { ...base, manche: 4, phase: "ecoute", reste: 9500, indice: "N _ _ _   S _ _ _   L _   P _ _ _ _ _", top: top(5) }],
      [14500, { ...base, manche: 4, phase: "trouve", son: DEMO_BT.sons[0], gagnant: { nom: DEMO_PSEUDOS[2], temps: 13000 }, top: top(5).map((x) => (x.nom === DEMO_PSEUDOS[2] ? { ...x, points: x.points + 1, plus: 1 } : x)) }],
      [21000, { ...base, manche: 5, phase: "ecoute", reste: 20000, indice: "", top: top(6) }],
      [41000, { ...base, manche: 5, phase: "revele", son: DEMO_BT.sons[1], top: top(6) }],
      [47000, { ...base, manche: 0, phase: "fini", top: top(8) }],
    ];
    for (const [t, e] of pas) setTimeout(() => montrer(e), t);
    setTimeout(demoBlindtest, 56000);
  }
  function demoRang() {
    const base = { jeu: "rang", v: 1, clip: 3, nom: "Le clip d'un viewer", duree: 30 };
    const votes = [[0, 0, 1, 2, 3, 1, 0, 0, 0, 0], [1, 2, 4, 7, 9, 5, 2, 1, 0, 1], [1, 3, 6, 11, 15, 9, 4, 2, 1, 1], [2, 4, 8, 14, 19, 12, 5, 2, 1, 2]];
    const top = [{ nom: DEMO_PSEUDOS[3], points: 9 }, { nom: DEMO_PSEUDOS[0], points: 7 }, { nom: DEMO_PSEUDOS[5], points: 6 }, { nom: DEMO_PSEUDOS[1], points: 4 }, { nom: DEMO_PSEUDOS[6], points: 3 }];
    const pas = [
      [0, { ...base, phase: "attente", votes: Array(10).fill(0), top }],
      [2500, { ...base, phase: "vote", votes: votes[0], reste: 30000, top }],
      [7000, { ...base, phase: "vote", votes: votes[1], reste: 25500, top }],
      [13000, { ...base, phase: "vote", votes: votes[2], reste: 19500, top }],
      [20000, { ...base, phase: "vote", votes: votes[3], reste: 12500, top }],
      [32500, { ...base, phase: "ferme", votes: votes[3], top }],
      [35000, { ...base, phase: "revele", votes: votes[3], vrai: 5, mediane: 4, trouve: { exacts: 12, proches: 33, total: 69 }, top: [{ nom: DEMO_PSEUDOS[3], points: 11, plus: 2 }, { nom: DEMO_PSEUDOS[0], points: 8, plus: 1 }, { nom: DEMO_PSEUDOS[5], points: 6 }, { nom: DEMO_PSEUDOS[1], points: 6, plus: 2 }, { nom: DEMO_PSEUDOS[6], points: 3 }] }],
    ];
    for (const [t, e] of pas) setTimeout(() => montrer(e), t);
    setTimeout(demoRang, 44000);
  }
  function demo() {
    const base = { v: 1, titre: DEMO.titre, n: 8, k: 4, total: 7, tour: "Demi-finales", duel: 1, duels: 2, a: DEMO.a, b: DEMO.b, duree: 20 };
    const pas = [
      [0, { ...base, phase: "ecoute", lecture: 0, votes: [0, 0] }],
      [4000, { ...base, phase: "ecoute", lecture: 1, votes: [0, 0] }],
      [8000, { ...base, phase: "vote", votes: [0, 0], reste: 20000 }],
    ];
    for (const [t, e] of pas) setTimeout(() => montrer(e), t);
    const votes = [[9000, [1, 0]], [10000, [3, 1]], [11500, [5, 4]], [13000, [8, 7]], [15000, [12, 9]], [17000, [15, 14]], [19000, [19, 16]], [21000, [24, 19]], [24000, [28, 21]], [26500, [31, 22]]];
    for (const [t, v] of votes) setTimeout(() => ecran.votes?.(v), t);
    setTimeout(() => montrer({ ...base, phase: "resultat", votes: [31, 22], gagnant: 0 }), 28000);
    setTimeout(() => montrer({ v: 1, titre: DEMO.titre, n: 8, phase: "fini", champion: DEMO.a }), 33000);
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
      if (m?.k === "sons") { branche = true; recu = Boolean(m.e); montrer(m.e); majAide(); }
      else if (m?.k === "votes" && Array.isArray(m.v) && jeu === "tournoi") ecran.votes(m.v);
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
    const t = ESSAI ? "Essai : un exemple en boucle, sans le bot."
      : !CODE ? "⚠️ Il manque le code de ta régie dans l'adresse : copie le lien OBS donné sur la page Jeu live."
        : !lu ? "Connexion au site…"
          : !adresse ? "⏳ Le bot ne propose pas encore les jeux live (sa mise à jour n'est pas installée)."
            : branche ? (jeu === "bataille" ? "✅ Branchée à ta régie : L'Île sans retour s'affiche ici pendant une bataille." : recu ? "✅ Branchée à ta régie : le jeu s'affiche ici." : "✅ Branchée. Lance un jeu depuis ta régie (page Jeu live) : il s'affichera ici.")
              : "⏳ Connexion au bot…";
    if (aideLigne.textContent !== t) aideLigne.textContent = t;
  }
  function montrerAide() {
    if (DANS_OBS) return;
    if (!aide) {
      const exemple = (essai, texte) => {
        const p = new URLSearchParams(location.search);
        p.set("essai", essai);
        p.set("fond", "oui");
        const a = el("a", "", texte);
        a.href = `${location.pathname}?${p}`;
        return a;
      };
      aideLigne = el("p", "aide-etat", "");
      aide = el("div", "aide",
        el("b", "", "Les jeux live pour OBS"),
        el("p", "", "Ta régie (la page Jeu live du site) fait tourner le jeu et lit ton chat ; cette page montre le jeu à ton live. Le même lien sert au tournoi de sons, au blind test et à L'Île sans retour."),
        el("p", "", "Dans OBS : une nouvelle source « Navigateur » avec cette adresse, en 1920 × 1080. Le son, lui, sort du lecteur Spotify de ta régie (capture audio du bureau)."),
        aideLigne,
        el("p", "", "Des exemples : ", exemple("sons", "le tournoi"), " · ", exemple("blindtest", "le blind test"), " · ", exemple("ile", "L'Île sans retour")));
      document.body.append(aide);
      majAide();
    }
    aide.hidden = false;
    clearTimeout(aideMinuteur);
    aideMinuteur = setTimeout(() => { if (aide) aide.hidden = true; }, 12_000);
  }
  if (!DANS_OBS) for (const geste of ["pointermove", "pointerdown", "keydown"]) window.addEventListener(geste, montrerAide, { passive: true });

  window.__obsSons = { etat: () => ({ essai: ESSAI, code: Boolean(CODE), adresse, lu, branche, recu, jeu }), maj: (e) => montrer(e), votes: (v) => ecran.votes?.(v) };

  if (ESSAI === "sons") demo();
  else if (ESSAI === "blindtest") demoBlindtest();
  else if (ESSAI === "rang") demoRang();
  else brancher();
}
