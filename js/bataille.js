// L'ÎLE SANS RETOUR EN DIRECT (la page /jeu-live, jeu n° 3), pour tous les streameurs : la régie. Elle lit le chat Twitch
// de la chaîne (comme un spectateur, sans compte : js/jeux-commun.js) et passe au bot ce que tape le chat : « !jouer »
// (débarquer sur l'île), « !attaque » (lancer son pouvoir quand sa jauge brille), « !parie pseudo » (parier sur un pirate,
// pour ceux qui ne jouent pas). Le bot joue la bataille (js/bataille-moteur.js, le même fichier) et l'envoie à la page OBS
// (le même lien que les autres jeux : la régie lui dit seulement de passer à l'île, js/obs-sons.js) ; la régie en reçoit
// une carte vue de haut, l'état de la bataille et le résultat.
// Une bataille « officielle » (Liliano, ou le capitaine d'une commu de la flotte, sur sa chaîne, connecté avec Discord)
// rapporte des berrys et de la maîtrise aux membres reliés : la régie demande son billet au site juste avant d'ouvrir
// l'embarquement. Les autres sont de vraies batailles, sans récompense. Rien n'est gardé ici.
import { $, el, vider, pluriel, garder, relire, lire, reduit, toast, ouvrirDirect, codeRegie } from "/js/jeux-commun.js";
import { BAT, DRAPEAUX, NOMS_FRUITS, FRUIT_DE, hauteur, VOLCAN, decoder } from "/js/bataille-moteur.js";

const CONNEXION = "/api/auth/login?retour=jeu-live";
const app = () => $("jl-bat-app");
const EMBARQUEMENTS = [30, 45, 60, 90, 120];
const COMPLETER = [0, 6, 10, 20, 30];
const reglage = (cle, liste, defaut) => { const v = Number(relire(cle)); return relire(cle) !== null && liste.includes(v) ? v : defaut; };
// les commandes du chat (« !play » comme dans les jeux de billes, « !attack » pour les anglophones)
const COMMANDES = { jouer: /^!(jouer|play|join)\b/i, attaque: /^!(attaque|attack|atk)\b/i, parie: /^!(parie|pari|bet)\s+@?(\S.{0,29})/i };
const mmss = (ms) => { const s = Math.max(0, Math.ceil(ms / 1000)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`; };
const couleurSure = (c) => (/^#[0-9a-f]{6}$/i.test(String(c || "")) ? c : "");
let regie = null;

function vueDepart() {
  const z = app();
  if (!z) return;
  vider(z, el("div", { class: "carte jl-bat-depart" },
    el("div", { class: "jl-bat-symbole", "aria-hidden": "true", text: "⚓" }),
    el("div", {},
      el("h3", { text: "Prêt à lâcher ton chat sur l'île ?" }),
      el("p", { class: "jl-sous", text: "Ouvre la régie : tu branches ton chat Twitch, tu mets le lien OBS (le même que pour les autres jeux), puis tu ouvres l'embarquement. Une bataille d'essai, avec de faux pirates, permet de régler OBS avant le live." })),
    el("button", { type: "button", class: "btn btn-plein", onclick: lancer, text: "Ouvrir la régie" })));
}

// =====================================================================================================================
// LA RÉGIE
// =====================================================================================================================
function lancer() {
  if (regie) return;
  const R = {
    ws: null, adresse: "", essais: 0, fini: false, occupe: false,
    etat: null, finEmb: 0, roster: new Map(), snap: null, resultat: null, attaques: new Set(),
    billet: "", officielle: null, phaseObs: "",
    embarquement: reglage("jl-bat-emb", EMBARQUEMENTS, 60), completer: reglage("jl-bat-pnj", COMPLETER, 10),
  };
  regie = R;
  const direct = ouvrirDirect({
    surMessage: (m) => surChat(m),
    surQuitter: () => { if (regie === R) { arreterSiEnCours(); fermer(); vueDepart(); toast("L'Île sans retour s'arrête : tu as lancé un autre jeu."); } },
  });

  // ---------- les morceaux de la régie ----------
  const statut = el("p", { class: "jl-rg-etat", "aria-live": "polite" });
  const badge = el("p", { class: "jl-bat-badge" });
  const boutons = el("div", { class: "jl-rg-actions" });
  const carte = el("canvas", { class: "jl-bat-carte", width: 560, height: 560, role: "img", "aria-label": "L'île vue de haut, avec un point par pirate" });
  const sousCarte = el("p", { class: "jl-note" });
  const liste = el("ol", { class: "jl-bat-liste" });
  const paris = el("p", { class: "jl-sous jl-bat-paris" });
  const fin = el("div", { class: "jl-bat-fin", "aria-live": "polite" });
  const choix = (valeurs, actuelle, cle, etiquette, texte, surChange) => {
    const s = el("select", { class: "jl-select", "aria-label": etiquette }, valeurs.map((v) => el("option", { value: v, selected: v === actuelle || undefined, text: texte(v) })));
    s.addEventListener("change", () => { surChange(Number(s.value)); garder(cle, s.value); });
    return s;
  };
  const reglages = el("div", { class: "jl-bat-reglages" },
    el("label", {}, "Embarquement ", choix(EMBARQUEMENTS, R.embarquement, "jl-bat-emb", "Durée de l'embarquement", (v) => `${v} s`, (v) => { R.embarquement = v; })),
    el("label", {}, "Compléter avec des PNJ ", choix(COMPLETER, R.completer, "jl-bat-pnj", "Compléter avec des pirates inventés", (v) => (v ? `jusqu'à ${v} pirates` : "non"), (v) => { R.completer = v; })));
  const bOuvrir = el("button", { type: "button", class: "btn btn-plein", onclick: () => ouvrir(false), text: "⚓ Ouvrir l'embarquement" });
  const bEssai = el("button", { type: "button", class: "btn btn-contour btn-petit", onclick: () => ouvrir(true), text: "Bataille d'essai (faux pirates)" });
  const bGo = el("button", { type: "button", class: "btn btn-plein", onclick: () => envoyer({ k: "go" }), text: "▶ Lancer maintenant" });
  const bStop = el("button", { type: "button", class: "btn btn-contour btn-petit", onclick: () => { if (window.confirm("Arrêter la bataille ? Personne ne gagne, rien n'est gagné.")) envoyer({ k: "stop" }); }, text: "■ Arrêter" });

  vider(app(),
    el("div", { class: "jl-titre-vue" }, el("h2", { text: "L'Île sans retour : la régie" }), el("p", { class: "jl-sous", text: "La bataille se joue sur le bot et s'affiche dans ta page OBS. Ici, tu vois l'île de haut : un point par pirate (doré quand sa jauge brille)." })),
    el("div", { class: "jl-regie" },
      el("div", { class: "jl-regie-ecran" }, el("div", { class: "jl-bat-cadre" }, carte), sousCarte, fin),
      el("div", { class: "jl-regie-cote" },
        direct.blocChat,
        direct.blocObs,
        el("section", { class: "carte jl-rg-bloc" },
          el("h3", { text: "3. La bataille" }),
          badge,
          reglages,
          boutons,
          statut,
          el("p", { class: "jl-note", text: "Ton chat tape !jouer pendant l'embarquement (50 pirates au plus). Au départ, chacun fonce sur le plus proche ; !attaque lance son pouvoir quand sa jauge brille ; ceux qui ne jouent pas tapent !parie pseudo." })),
        el("section", { class: "carte jl-rg-bloc" },
          el("h3", { text: "Les pirates" }),
          paris,
          liste,
          el("div", { class: "jl-rg-bas" }, el("button", { type: "button", class: "jl-lien", onclick: () => { if (enCours() && !window.confirm("Une bataille est en cours : l'arrêter et fermer la régie ?")) return; arreterSiEnCours(); fermer(); vueDepart(); }, text: "Fermer la régie" }))))));
  $("jl-bataille")?.scrollIntoView({ behavior: reduit ? "auto" : "smooth", block: "start" });

  // ---------- le billet d'une bataille officielle (connecté avec Discord, sur sa propre chaîne) ----------
  async function demanderBillet(chaine) {
    R.billet = "";
    if (!chaine) { R.officielle = null; majBadge(); return; }
    let r = null;
    try {
      const x = await fetch("/api/sons", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ jeu: "bataille", action: "billet", chaine }), signal: AbortSignal.timeout(10_000) });
      r = await x.json().catch(() => null);
    } catch { r = null; }
    if (r?.officielle && typeof r.billet === "string") {
      R.billet = r.billet;
      R.officielle = { oui: true, texte: r.texte || "" };
    } else R.officielle = { oui: false, connexion: r?.erreur === "connexion", texte: r?.texte || "" };
    majBadge();
  }
  function majBadge() {
    const o = R.officielle;
    const e = R.etat;
    // pendant une bataille : ce que dit le bot ; avant : ce que dit le site
    const oui = e && ["embarquement", "compte", "combat", "fin"].includes(e.phase) && !e.essai ? e.officielle : o?.oui;
    badge.className = `jl-bat-badge${oui ? " ok" : ""}`;
    if (e?.essai && ["embarquement", "compte", "combat", "fin"].includes(e.phase)) vider(badge, "Bataille d'essai : de faux pirates, rien n'est gagné.");
    else if (oui) vider(badge, el("b", { text: "★ " }), o?.texte || "Bataille officielle : les membres Barhaw reliés gagnent des berrys et de la maîtrise.");
    else if (o?.connexion) vider(badge, "Bataille pour le plaisir (sans récompense). Liliano ou un capitaine de la flotte : ", el("a", { href: CONNEXION, text: "connecte-toi avec Discord" }), " pour une bataille officielle sur ta chaîne.");
    else vider(badge, o ? "Bataille pour le plaisir : un vrai jeu, juste sans récompense." : "");
  }

  // ---------- le bot (chemin /bataille de son serveur en direct) ----------
  async function brancher() {
    if (R.fini || R.ws) return;
    if (!R.adresse) {
      const d = await lire("/api/public");
      const x = d?.bataille?.adresse;
      R.adresse = typeof x === "string" && /^wss:\/\/[a-z0-9.-]+(:\d{1,5})?\/bataille$/i.test(x) ? x : "";
      if (R.fini) return;
      if (!R.adresse) { majStatut(d?.horsLigne ? "Le bot ne répond pas : on réessaie dans un moment." : "Le bot n'a pas encore L'Île sans retour (sa mise à jour 1.46.0 n'est pas installée)."); setTimeout(brancher, 20_000); return; }
    }
    let ws = null;
    try { ws = new WebSocket(R.adresse); } catch { setTimeout(brancher, 10_000); return; }
    ws.binaryType = "arraybuffer";
    R.ws = ws;
    ws.onopen = () => { R.essais = 0; ws.send(JSON.stringify({ k: "bonjour", v: BAT.version, role: "regie", code: codeRegie() })); };
    ws.onmessage = (e) => {
      if (R.ws !== ws) return;
      if (typeof e.data !== "string") { const s = decoder(e.data); if (s) { R.snap = s; dessinerCarte(); } return; }
      let m = null;
      try { m = JSON.parse(e.data); } catch { return; }
      if (!m || typeof m.k !== "string") return;
      if (m.k === "salut" || m.k === "etat") {
        const avant = R.etat?.phase;
        R.etat = m;
        R.finEmb = m.phase === "embarquement" ? Date.now() + (Number(m.reste) || 0) : 0;
        if (Array.isArray(m.roster)) { R.roster.clear(); for (const r of m.roster) R.roster.set(r.i, r); }
        if (m.phase === "embarquement" && avant !== "embarquement") { R.resultat = null; R.snap = null; vider(fin); }
        if (m.phase === "fin" && m.resultat && !R.resultat) R.resultat = m.resultat;
        majObs();
        majTout();
      } else if (m.k === "roster") {
        if (m.nouveau) R.roster.clear();
        for (const r of m.liste || []) R.roster.set(r.i, r);
        majListe();
      } else if (m.k === "ev") {
        const f = (m.l || []).find((x) => x.t === "fin");
        if (f) { R.resultat = f; majFin(); }
      } else if (m.k === "info" && m.texte) toast(m.texte);
      else if (m.k === "erreur") {
        toast(m.texte || "Le bot refuse.", true);
        if (m.code === "version") { R.fini = true; majStatut("Le jeu a changé depuis que tu as ouvert la page : recharge-la (Ctrl + F5)."); }
      }
    };
    ws.onclose = (e) => {
      if (R.ws !== ws) return;
      R.ws = null;
      if (R.fini) return;
      if (e.code === 4001) { R.fini = true; majStatut("Ta régie est ouverte ailleurs (un autre onglet) : c'est elle qui commande la bataille."); boutons.replaceChildren(); return; }
      R.essais += 1;
      majStatut("Connexion au bot perdue : on réessaie…");
      setTimeout(brancher, e.code === 4003 ? 20_000 : Math.min(20_000, 1500 * 2 ** Math.min(R.essais, 4)));
    };
  }
  function envoyer(m) {
    if (R.ws?.readyState === 1) { try { R.ws.send(JSON.stringify(m)); return true; } catch { /* elle se ferme */ } }
    toast("Le bot n'est pas joignable pour l'instant : réessaie dans un moment.", true);
    return false;
  }
  const enCours = () => ["embarquement", "compte", "combat"].includes(R.etat?.phase);
  function arreterSiEnCours() { if (enCours() && R.ws?.readyState === 1) { try { R.ws.send(JSON.stringify({ k: "stop" })); } catch { /* elle se ferme */ } } }
  async function ouvrir(essai) {
    if (R.occupe || enCours()) return;
    const chaine = direct.chaine();
    if (!chaine && !essai) { toast("Tape d'abord le nom de ta chaîne Twitch (1.) : c'est son chat qui joue.", true); return; }
    if (R.ws?.readyState !== 1) { toast("Le bot n'est pas joignable pour l'instant : réessaie dans un moment.", true); return; }
    R.occupe = true;
    majBoutons();
    // (le billet d'une bataille officielle : demandé juste avant, il ne vaut que quelques minutes)
    if (!essai) await demanderBillet(chaine);
    R.occupe = false;
    if (R.billet) envoyer({ k: "billet", billet: R.billet });
    envoyer({ k: "ouvrir", chaine: chaine || "", embarquement: R.embarquement, completer: R.completer, essai });
    majBoutons();
  }

  // ---------- le chat : !jouer, !attaque, !parie ----------
  function surChat(m) {
    if (regie !== R || !R.etat) return;
    const t = String(m.texte || "").trim();
    if (t[0] !== "!") return;
    const u = String(m.id || "");
    if (!/^\d{1,20}$/.test(u) || !/^[a-z0-9_]{2,25}$/.test(m.login || "")) return;
    if (COMMANDES.jouer.test(t)) { if (R.etat.phase === "embarquement") envoyer({ k: "jouer", u, login: m.login, nom: m.nom, couleur: couleurSure(m.couleur) }); return; }
    if (COMMANDES.attaque.test(t)) { if (R.etat.phase === "combat") R.attaques.add(u); return; }
    const p = COMMANDES.parie.exec(t);
    if (p && (R.etat.phase === "embarquement" || R.etat.phase === "compte")) envoyer({ k: "parie", u, login: m.login, nom: m.nom, cible: p[2].trim() });
  }
  // (les « !attaque » partent par paquets, 6 fois par seconde)
  const paquets = setInterval(() => {
    if (!R.attaques.size || R.ws?.readyState !== 1) return;
    try { R.ws.send(JSON.stringify({ k: "attaques", u: [...R.attaques].slice(0, 60) })); } catch { /* elle se ferme */ }
    R.attaques.clear();
  }, 160);

  // ---------- la page OBS : on lui dit seulement de passer à l'île (elle se branche elle-même à la bataille) ----------
  // La fin (« fini ») s'efface d'OBS au bout de 20 s, comme les autres jeux ; entre deux batailles, rien ne s'affiche.
  function majObs() {
    const p = R.etat?.phase === "fin" ? "fini" : R.etat?.phase || "attente";
    if (p === R.phaseObs) return;
    R.phaseObs = p;
    if (p === "attente" && direct.obsVide()) return;
    direct.envoyer({ jeu: "bataille", v: 1, phase: p });
  }

  // ---------- ce que montre la régie ----------
  function majStatut(texte) { statut.textContent = texte; }
  function texteStatut() {
    const e = R.etat;
    if (!e) return "Connexion au bot…";
    const vivants = R.snap?.vivants;
    if (e.phase === "embarquement") return `${e.essai ? "Essai · " : ""}Embarquement : ${pluriel(e.joueurs, "pirate")} sur l'île${e.essai ? "" : ` (${e.vrais} du chat)`} · départ dans ${mmss(R.finEmb - Date.now())}`;
    if (e.phase === "compte") return "3, 2, 1… tout le monde en place.";
    if (e.phase === "combat") return `Combat : ${pluriel(vivants ?? e.joueurs, "pirate debout", "pirates debout")} sur ${pluriel(e.joueurs, "pirate")}.`;
    if (e.phase === "fin") return R.resultat?.arretee ? "Bataille arrêtée." : "C'est fini : le vainqueur est à l'écran.";
    return e.pages ? `Prêt. ${pluriel(e.pages, "page OBS branchée", "pages OBS branchées")} à la bataille.` : "Prêt. Ouvre l'embarquement : ta page OBS se branchera toute seule à l'île.";
  }
  function majBoutons() {
    const p = R.etat?.phase;
    if (R.fini) { boutons.replaceChildren(); return; }
    bOuvrir.disabled = bEssai.disabled = R.occupe || !R.etat;
    bOuvrir.textContent = R.occupe ? "Un instant…" : "⚓ Ouvrir l'embarquement";
    // (les boutons ne bougent que s'ils changent : un clic en cours n'est jamais perdu)
    const voulus = p === "embarquement" ? [bGo, bStop] : p === "compte" || p === "combat" ? [bStop] : [bOuvrir, bEssai];
    if (voulus.length !== boutons.children.length || voulus.some((x, k) => boutons.children[k] !== x)) boutons.replaceChildren(...voulus);
    reglages.hidden = enCours();
  }
  function majTout() {
    if (R.fini) return;
    majStatut(texteStatut());
    majBoutons();
    majBadge();
    const e = R.etat;
    if (e && (e.phase === "embarquement" || e.phase === "compte")) {
      paris.textContent = e.parieurs ? `Paris (${pluriel(e.parieurs, "parieur")}) : ${e.paris.slice(0, 3).map(([i, n]) => `${R.roster.get(i)?.nom || "?"} ${n}`).join(" · ")}` : "Pas encore de pari (!parie pseudo).";
    } else paris.textContent = "";
    sousCarte.textContent = e?.phase === "combat" && R.snap ? `La mer monte : niveau ${R.snap.niveau.toFixed(1)} m.` : "";
    majListe();
    if (e?.phase === "fin") majFin();
    dessinerCarte();
  }
  function majListe() {
    const s = R.snap?.pirates || [];
    const l = [...R.roster.values()].sort((a, b) => (s[a.i]?.ko ? 1 : 0) - (s[b.i]?.ko ? 1 : 0) || a.i - b.i);
    if (!l.length) { vider(liste, el("li", { class: "jl-vide", text: enCours() ? "Personne encore : ton chat tape !jouer." : "Aucun pirate sur l'île." })); return; }
    vider(liste, l.slice(0, BAT.places).map((r) => {
      const p = s[r.i];
      const nom = el("b", { text: `${r.membre ? "⚓ " : ""}${r.nom}` });
      const c = couleurSure(r.couleur);
      if (c) nom.style.color = c;
      return el("li", { class: p?.ko ? "ko" : "" }, nom, el("span", { text: `${NOMS_FRUITS[r.fruit] || "?"}${r.nivF >= 4 ? " ★" : ""}${r.pnj ? " · PNJ" : ""}` }));
    }));
  }
  function majFin() {
    const f = R.resultat;
    if (!f) return;
    if (f.arretee || !(f.gagnant >= 0)) { vider(fin, el("p", { class: "jl-rg-etat", text: "Bataille arrêtée : personne ne gagne." })); return; }
    const g = R.roster.get(f.gagnant);
    const nom = el("b", { text: g?.nom || "?" });
    const c = couleurSure(g?.couleur);
    if (c) nom.style.color = c;
    const podium = (f.classement || []).slice(1, 3).map((i, k) => `${k + 2}ᵉ ${R.roster.get(i)?.nom || "?"}`).join(" · ");
    const gagnes = f.parisGagnants || [];
    vider(fin,
      el("p", { class: "jl-bat-gagnant" }, "🏆 ", nom, ` : le dernier pirate debout${FRUIT_DE[g?.fruit] ? ` (fruit ${FRUIT_DE[g.fruit]})` : ""}.`),
      podium ? el("p", { class: "jl-sous", text: podium }) : null,
      f.parieurs ? el("p", { class: "jl-sous", text: gagnes.length ? `${pluriel(gagnes.length, "pari gagné", "paris gagnés")} sur ${pluriel(f.parieurs, "parieur")}.` : `Personne n'avait parié sur lui (${pluriel(f.parieurs, "parieur")}).` }) : null,
      el("p", { class: "jl-note", text: "Dans OBS, l'écran du vainqueur s'efface tout seul au bout de 20 secondes." }));
  }
  // la carte vue de haut : la terre au-dessus de la mer du moment (redessinée quand la mer monte), un point par pirate
  let fond = null;
  let fondNiveau = -99;
  const E = 60; // (l'île tient entre -60 et 60)
  const N = 140;
  let relief = null; // (les hauteurs de l'île, calculées une fois)
  function dessinerFond(niveau) {
    if (!relief) {
      relief = new Float32Array(N * N);
      for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
        const x = ((i + 0.5) / N) * 2 * E - E, z = ((j + 0.5) / N) * 2 * E - E;
        relief[j * N + i] = Math.hypot(x - VOLCAN.x, z - VOLCAN.z) < BAT.lave.rayon ? 999 : hauteur(x, z);
      }
    }
    fond = fond || Object.assign(document.createElement("canvas"), { width: N, height: N });
    const g = fond.getContext("2d");
    const img = g.createImageData(N, N);
    for (let k = 0; k < N * N; k++) {
      const h = relief[k];
      const c = h === 999 ? [255, 112, 40] : h <= niveau ? (h > niveau - 1.2 ? [70, 120, 170] : [34, 62, 112]) : h > 16 ? [96, 74, 80] : h > niveau + 4 ? [58, 118, 74] : [214, 190, 138];
      img.data[k * 4] = c[0]; img.data[k * 4 + 1] = c[1]; img.data[k * 4 + 2] = c[2]; img.data[k * 4 + 3] = 255;
    }
    g.putImageData(img, 0, 0);
    fondNiveau = niveau;
  }
  function dessinerCarte() {
    const g = carte.getContext("2d");
    if (!g) return;
    const niveau = R.snap && R.etat?.phase !== "attente" ? R.snap.niveau : 0;
    if (!fond || Math.abs(niveau - fondNiveau) > 0.25) dessinerFond(niveau);
    const W = carte.width;
    g.imageSmoothingEnabled = true;
    g.drawImage(fond, 0, 0, W, W);
    const px = (v) => ((v + E) / (2 * E)) * W;
    if (!R.snap || !["combat", "fin", "compte", "embarquement"].includes(R.etat?.phase)) return;
    for (const p of R.snap.pirates) {
      if (!p.ko) continue;
      g.beginPath(); g.arc(px(p.x), px(p.z), 4, 0, Math.PI * 2); g.fillStyle = "rgba(20, 8, 20, 0.55)"; g.fill();
    }
    for (const p of R.snap.pirates) {
      if (p.ko) continue;
      const r = R.roster.get(p.i);
      g.beginPath();
      g.arc(px(p.x), px(p.z), 7, 0, Math.PI * 2);
      g.fillStyle = couleurSure(r?.couleur) || "#fff0f7";
      g.fill();
      g.lineWidth = 3;
      g.strokeStyle = p.f & DRAPEAUX.pret ? "#ffcf5c" : "#12050d";
      g.stroke();
    }
  }
  // (le compte à rebours de l'embarquement, à la seconde)
  const tic = setInterval(() => { if (!R.fini && R.etat?.phase === "embarquement") majStatut(texteStatut()); else if (R.etat?.phase === "combat") majListe(); }, 1000);
  function fermer() {
    if (R.fini && regie !== R) return;
    R.fini = true;
    clearInterval(paquets);
    clearInterval(tic);
    const ws = R.ws;
    R.ws = null;
    if (ws) { try { ws.close(1000, "fin"); } catch { /* déjà fermée */ } }
    if (regie === R) regie = null;
    direct.fermer();
  }

  boutons.replaceChildren(bOuvrir, bEssai);
  majBoutons();
  majStatut("Connexion au bot…");
  dessinerCarte();
  majListe();
  // (le badge : ce que dit le site de ta chaîne, avant même d'ouvrir)
  if (direct.chaine()) demanderBillet(direct.chaine());
  brancher();
}

document.addEventListener("DOMContentLoaded", vueDepart);
if (document.readyState !== "loading") vueDepart();
