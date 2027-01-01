// LA BOURSE DES PERSOS (la page /bourse) : le jeu du Discord Barhaw (/bourse côté bot, lib/bourse.js, à partir de la 1.53.0).
//   · On achète et on vend des actions des persos du duel du jour avec des berrys de jeu : 100 000 ฿ pour commencer, à
//     part de la prime WANTED. Seul le duel fait bouger les prix (une victoire les monte, une défaite les baisse), et
//     chaque victoire rapporte un dividende à ceux qui ont des actions du gagnant.
//   · À midi, quand le duel part, on a une heure pour acheter ou vendre ses deux persos ; ensuite, ils sont gelés jusqu'au
//     verdict. Le classement se fait sur le gain du mois ; le 1er, le podium gagne des berrys sur sa prime WANTED.
//   · Tout vient du bot : GET /api/public?page=bourse (le marché, le duel de midi, le classement, les derniers mouvements)
//     et POST /api/public?page=bourse (voir son portefeuille, acheter, vendre, repartir à zéro), seulement connecté avec
//     Discord et membre du serveur : c'est le même portefeuille que /bourse sur Discord.
//   · Les images sont celles d'AniList, chargées depuis ses serveurs : le site n'en garde aucune. Tout ce qui vient du bot
//     est mis dans la page comme du texte.
import { barre as barreDuHaut, quiSuisJe as compteDeLaBarre } from "./commun.js";
barreDuHaut(); compteDeLaBarre();

// ---------- petits outils ----------
const $ = (id) => document.getElementById(id);
function el(tag, attrs = {}, ...enfants) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v === null || v === undefined || v === false) continue;
    if (k === "class") e.className = v;
    else if (k === "text") e.textContent = v;
    else if (k.startsWith("on")) e.addEventListener(k.slice(2), v);
    else e.setAttribute(k, v === true ? "" : String(v));
  }
  for (const c of enfants.flat()) if (c !== null && c !== undefined && c !== false) e.append(c instanceof Node ? c : document.createTextNode(String(c)));
  return e;
}
const vider = (e, ...enfants) => { if (e) e.replaceChildren(...enfants.flat().filter(Boolean)); return e; };
const NBSP = " ";
const nombre = (n) => Math.round(Number(n) || 0).toLocaleString("fr-FR").replace(/\s/g, NBSP);
const berrys = (n) => `${nombre(n)}${NBSP}฿`;
const signe = (n) => (n > 0 ? `+${berrys(n)}` : n < 0 ? `−${berrys(-n)}` : berrys(0));
const pct = (v) => `${v > 0 ? "+" : v < 0 ? "−" : ""}${Math.round(Math.abs(v) * 100)}${NBSP}%`;
const pluriel = (n, mot, motPluriel = `${mot}s`) => `${nombre(n)} ${n > 1 ? motPluriel : mot}`;
const entier = (x) => Math.max(0, Math.floor(Number(x) || 0));
const texte = (x, max = 80) => String(x ?? "").replace(/\s+/g, " ").trim().slice(0, max);
const ordinal = (r) => (r === 1 ? "1er" : `${r}e`);
const IMAGES = "https://s4.anilist.co/file/anilistcdn/character/"; // les images des persos : chez AniList, nulle part ailleurs
const imageSure = (u) => (typeof u === "string" && u.startsWith(IMAGES) && /^[A-Za-z0-9._/:-]+$/.test(u) ? u : "");
const inviteSure = (u) => (/^https:\/\/(?:discord\.gg|discord\.com\/invite)\/[A-Za-z0-9-]+$/.test(String(u || "")) ? String(u) : "");
const initiales = (nom) => nom.split(/[\s.]+/).filter(Boolean).slice(0, 2).map((m) => m[0]).join("").toUpperCase();
const CONNEXION = "/api/auth/login?retour=bourse";
const MOIS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];
function nomMois(m, avecAnnee = true) {
  const [a, k] = String(m || "").split("-").map(Number);
  return k >= 1 && k <= 12 ? `${MOIS[k - 1]}${avecAnnee ? ` ${a}` : ""}` : "";
}
function heure(ms) {
  const d = new Date(ms);
  return d.getMinutes() ? `${d.getHours()}${NBSP}h${NBSP}${String(d.getMinutes()).padStart(2, "0")}` : `${d.getHours()}${NBSP}h`;
}
const jourCourt = (ms) => new Date(ms).toLocaleDateString("fr-FR", { day: "numeric", month: "short" });
function duree(ms) {
  const m = Math.max(0, Math.ceil(ms / 60_000));
  if (m <= 1) return "moins d'une minute";
  if (m < 60) return `${m}${NBSP}min`;
  const h = Math.floor(m / 60);
  return m % 60 ? `${h}${NBSP}h${NBSP}${String(m % 60).padStart(2, "0")}` : `${h}${NBSP}h`;
}
// demain, aujourd'hui… (pour le verdict)
function quandJour(ms) {
  const a = new Date(); a.setHours(0, 0, 0, 0);
  const b = new Date(ms); b.setHours(0, 0, 0, 0);
  const j = Math.round((b - a) / 86_400_000);
  return j === 0 ? "aujourd'hui" : j === 1 ? "demain" : `le ${new Date(ms).toLocaleDateString("fr-FR", { weekday: "long", day: "numeric" })}`;
}
// chercher un perso : son nom ou son anime, sans les accents (comme sur Discord)
const normaliser = (s) => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

// ---------- l'essai (jamais sur le vrai site) ----------
// Sur un aperçu de Vercel (ou en local), « /bourse?essai=1 » montre une Bourse d'exemple jouée sans le bot : un membre
// connecté, son portefeuille, le duel de midi encore ouvert. Les autres états : « gele » (le duel gelé jusqu'au verdict),
// « invite » (pas connecté), « pasmembre », « nouveau » (jamais joué), « ruine » (peut repartir à zéro), « vide » (pas encore
// de duel ni de joueur), « absent » (un bot plus ancien), « pause » et « horsligne ». Sur barhaw.vercel.app : ignoré.
const ESSAI = (() => {
  const h = location.hostname;
  const permis = h === "localhost" || h === "127.0.0.1" || (h.endsWith(".vercel.app") && h !== "barhaw.vercel.app");
  return permis ? new URLSearchParams(location.search).get("essai") : null;
})();
const essai = (() => {
  if (!ESSAI) return null;
  const MIN = 60_000;
  const t = Date.now();
  const img = (f) => (f ? `${IMAGES}large/${f}` : "");
  // [id, nom, anime, favoris AniList, fichier de l'image, derniers prix]
  const P = [
    [40, "Monkey D. Luffy", "One Piece", 36190, "b40-MNypXsxSRb1R.png", [9050, 10410]],
    [40882, "Eren Yeager", "L'Attaque des Titans", 32210, "", [9420, 8010, 8050]],
    [127691, "Satoru Gojo", "Jujutsu Kaisen", 39395, "b127691-9zqh1xpIubn7.png", [9850, 11330, 9630, 11070]],
    [45627, "Levi", "L'Attaque des Titans", 38760, "", [9700]],
    [27, "Killua Zoldyck", "Hunter x Hunter", 35910, "", [8980, 7630]],
    [913, "Vegeta", "Dragon Ball", 9800, "b913-NIFkKazWM8VO.png", [2450, 2820]],
    [126735, "Tanjiro Kamado", "Demon Slayer", 21930, "", [5480]],
    [127212, "Yuji Itadori", "Jujutsu Kaisen", 18600, "", [4650, 3950, 4540]],
    [176754, "Frieren", "Frieren", 27400, "", [6850, 7880]],
    [138100, "Anya Forger", "Spy x Family", 24300, "", [6080]],
    [71, "L", "Death Note", 31500, "", [7880, 6700]],
    [80, "Light Yagami", "Death Note", 21000, "", [5250]],
    [131378, "Denji", "Chainsaw Man", 15200, "", [3800, 3230]],
    [62, "Roronoa Zoro", "One Piece", 33800, "", [8450, 9720]],
    [246, "Son Goku", "Dragon Ball", 14700, "", [3680]],
    [11, "Edward Elric", "Fullmetal Alchemist", 29600, "", [7400]],
    [17, "Gon Freecss", "Hunter x Hunter", 12400, "", [3100, 2640]],
    [727, "Shanks", "One Piece", 5800, "", [1450, 1230]],
  ];
  const persos = P.map(([id, nom, serie, , f, prix]) => {
    const h = prix.length > 1 ? prix.map((x, k) => [t - (prix.length - k) * 86_400_000, x]) : [];
    const v = prix.length > 1 ? Math.round((prix.at(-1) / prix.at(-2) - 1) * 100) / 100 : 0;
    return { id, nom, serie, image: img(f), prix: prix.at(-1), depart: prix[0], v, h, legende: false, horsListe: false, gele: false, n: ({ 40: 3, 40882: 1, 127691: 4, 727: 1, 45627: 2, 176754: 2, 71: 1, 131378: 1 })[id] || 0 };
  });
  persos.push({ id: 309, nom: "Tony Tony Chopper", serie: "One Piece", image: img("b309-H64NhbJ2ywIQ.jpg"), prix: 14_390, depart: 5_350, v: 0.4, h: [[t - 9e8, 5350], [t - 7e8, 6150], [t - 5e8, 7070], [t - 3e8, 8130], [t - 2e8, 10280], [t - 1e8, 14390]], legende: true, horsListe: false, gele: false, n: 2 });
  const parId = new Map(persos.map((p) => [p.id, p]));
  const gele = ESSAI === "gele";
  const duel = ESSAI === "vide" ? null : { a: 40, b: 40882, le: gele ? t - 3 * 60 * MIN : t - 22 * MIN, jusque: gele ? t - 2 * 60 * MIN : t + 38 * MIN, fin: gele ? t + 21 * 60 * MIN : t + 23.6 * 60 * MIN };
  const membre = ["1", "connecte", "gele", "nouveau", "ruine"].includes(ESSAI);
  const pf = {
    nom: "Kenzo", cash: ESSAI === "ruine" ? 6_210 : 8_910, depart: 100_000, dividendes: ESSAI === "nouveau" ? 0 : 5_210, relance: "",
    actions: ESSAI === "nouveau" ? {} : ESSAI === "ruine" ? { 17: 3 } : { 40: 10, 727: 4, 127691: 2, 309: 1 },
  };
  const autres = ESSAI === "vide" ? [] : [["Mira", 5_203], ["Tobi", -2_840], ["Sakura_77", 12_400], ["Noé", 980], ["Ylan", -11_200], ["Ines", 3_350]];
  const fortune = () => pf.cash + Object.entries(pf.actions).reduce((s, [id, n]) => s + n * parId.get(Number(id)).prix, 0);
  function classement() {
    const l = autres.map(([nom, gain]) => ({ nom, gain }));
    if (membre && ESSAI !== "nouveau") l.push({ nom: "Kenzo", gain: fortune() - pf.depart });
    return l.sort((x, y) => y.gain - x.gain);
  }
  const estGele = (p) => duel && (p.id === duel.a || p.id === duel.b) && Date.now() > duel.jusque;
  function portefeuille() {
    if (!membre) return null;
    if (ESSAI === "nouveau" && !Object.keys(pf.actions).length && pf.cash === 100_000) return { nouveau: true, cash: 100_000, fortune: 100_000, gain: 0, actions: [] };
    const cl = classement();
    const f = fortune();
    return {
      nom: pf.nom, cash: pf.cash, fortune: f, gain: f - pf.depart, rang: cl.findIndex((x) => x.nom === "Kenzo") + 1, joueurs: cl.length, dividendes: pf.dividendes,
      peutRelancer: f < 20_000 && !pf.relance,
      actions: Object.entries(pf.actions).filter(([, n]) => n > 0).map(([id, n]) => ({ ...parId.get(Number(id)), gele: estGele(parId.get(Number(id))), possede: n, valeur: n * parId.get(Number(id)).prix })).sort((a, b) => b.valeur - a.valeur),
    };
  }
  return {
    public() {
      if (ESSAI === "absent") return { absent: true };
      if (ESSAI === "horsligne") return { horsLigne: true };
      for (const p of persos) { p.gele = Boolean(estGele(p)); }
      return {
        actif: ESSAI !== "pause", depart: 100_000, relanceSous: 20_000, recompenses: [300_000, 200_000, 100_000], mois: (() => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`; })(),
        regles: { hausse: 0.15, baisse: 0.15, dividende: 0.05, haussePantheon: 0.4, dividendePantheon: 0.2, fenetre: 60 * MIN, ordreMax: 100, detentionMax: 1000 },
        duel: duel ? { ...duel, ouverte: Date.now() <= duel.jusque } : null,
        persos: [...persos].sort((a, b) => b.prix - a.prix),
        classement: classement().slice(0, 10), joueurs: classement().length,
        evenements: ESSAI === "vide" ? [] : [
          { t: t - 22 * MIN, type: "verdict", pantheon: false, gagnant: { id: 40, nom: "Monkey D. Luffy", avant: 9050, apres: 10410, part: 521, actionnaires: 2 }, perdant: { id: 727, nom: "Shanks", avant: 1450, apres: 1230 } },
          { t: t - 86_400_000 - 22 * MIN, type: "verdict", pantheon: false, gagnant: { id: 127691, nom: "Satoru Gojo", avant: 9630, apres: 11070, part: 554, actionnaires: 3 }, perdant: { id: 27, nom: "Killua Zoldyck", avant: 8980, apres: 7630 } },
          { t: t - 2 * 86_400_000, type: "egalite", texte: "Égalité entre Levi et Frieren : les prix ne bougent pas." },
          { t: t - 3 * 86_400_000, type: "verdict", pantheon: true, gagnant: { id: 309, nom: "Tony Tony Chopper", avant: 10280, apres: 14390, part: 2878, actionnaires: 2 }, perdant: { id: 62, nom: "Roronoa Zoro", avant: 8450, apres: 7180 } },
        ],
        champions: ESSAI === "vide" ? [] : [{ mois: (() => { const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() - 1); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`; })(), podium: [{ nom: "Sakura_77", gain: 61_300 }, { nom: "Kenzo", gain: 48_900 }, { nom: "Noé", gain: 20_150 }] }],
      };
    },
    moi: () => ({ connecte: membre || ESSAI === "pasmembre", nom: membre ? "Kenzo" : "Visiteur" }),
    ordre({ quoi, perso, nombre: n = 1, tout = false }) {
      if (ESSAI === "pasmembre") return { erreur: "La Bourse est pour les membres du Discord Barhaw.", pasMembre: true, connecte: true };
      if (!membre) return { connecte: false, erreur: "Connecte-toi avec Discord pour jouer à la Bourse." };
      const non = (erreur) => ({ ok: false, erreur, portefeuille: portefeuille(), connecte: true });
      if (ESSAI === "pause" && quoi !== "voir") return non("La Bourse est en pause pour l'instant.");
      const p = parId.get(Number(perso));
      if (quoi === "acheter") {
        if (!p) return non("Je ne trouve pas ce perso à la Bourse. Choisis-le dans la liste.");
        if (p.legende) return non(`${p.nom} est au Panthéon : son prix ne bouge plus, ses actions ne s'achètent plus (elles se vendent).`);
        if (estGele(p)) return non(`${p.nom} est en duel : ses actions sont gelées jusqu'au verdict. La prochaine fois, achète ou vends dans l'heure qui suit le départ du duel.`);
        const k = Math.min(100, Math.max(1, entier(n)));
        if (k * p.prix > pf.cash) return non(`Il te faut ${berrys(k * p.prix)} pour ${pluriel(k, "action")} de ${p.nom} (${berrys(p.prix)} l'une), tu as ${berrys(pf.cash)}.`);
        pf.cash -= k * p.prix;
        pf.actions[p.id] = (pf.actions[p.id] || 0) + k;
        return { ok: true, texte: `✅ Tu as acheté ${pluriel(k, "action")} de ${p.nom} à ${berrys(p.prix)} : ${berrys(k * p.prix)}. Il te reste ${berrys(pf.cash)}.`, portefeuille: portefeuille(), connecte: true };
      }
      if (quoi === "vendre") {
        const a = p ? pf.actions[p.id] || 0 : 0;
        if (!a) return non(`Tu n'as pas d'action de ${p?.nom || "ce perso"}.`);
        if (!p.legende && estGele(p)) return non(`${p.nom} est en duel : ses actions sont gelées jusqu'au verdict.`);
        const k = tout ? a : Math.min(a, Math.max(1, entier(n)));
        pf.cash += k * p.prix;
        pf.actions[p.id] = a - k;
        return { ok: true, texte: `✅ Tu as vendu ${pluriel(k, "action")} de ${p.nom} à ${berrys(p.prix)} : ${berrys(k * p.prix)}. Tu as maintenant ${berrys(pf.cash)}.`, portefeuille: portefeuille(), connecte: true };
      }
      if (quoi === "relancer") {
        if (fortune() >= 20_000) return non(`Ta fortune est de ${berrys(fortune())} : la relance, c'est seulement sous ${berrys(20_000)}.`);
        Object.assign(pf, { cash: 100_000, actions: {}, depart: 100_000, relance: "oui" });
        return { ok: true, texte: `🔄 Tu repars à ${berrys(100_000)}. Ton gain du mois repart de là.`, portefeuille: portefeuille(), connecte: true };
      }
      return { ok: true, portefeuille: portefeuille(), connecte: true };
    },
  };
})();

// ---------- ce qui vient du bot (et du site) ----------
async function demander(url, options = {}) {
  const c = new AbortController();
  const minuteur = setTimeout(() => c.abort(), 12_000);
  try {
    const r = await fetch(url, { ...options, headers: { Accept: "application/json", ...(options.headers || {}) }, signal: c.signal, credentials: "same-origin" });
    return r.ok ? await r.json() : { horsLigne: true, statut: r.status };
  } catch { return { horsLigne: true }; } finally { clearTimeout(minuteur); }
}
const lirePublic = () => (essai ? Promise.resolve(essai.public()) : demander("/api/public?page=bourse"));
const lireMoi = () => (essai ? Promise.resolve(essai.moi()) : demander("/api/moi"));
function envoyer(ordre) {
  if (essai) return new Promise((ok) => setTimeout(() => ok(essai.ordre(ordre)), 350));
  return demander("/api/public?page=bourse", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(ordre) });
}
// le Discord (l'invitation) : celle que la page d'accueil reçoit du bot, si elle est là
let invite = "";
let inviteLue = null;
// (une seule fois par visite)
function lireInvite() {
  if (essai) return Promise.resolve();
  inviteLue ||= demander("/api/public").then((d) => { invite = inviteSure(d?.discord?.lien); });
  return inviteLue;
}

// ---------- ce qu'on garde de ce qui arrive (tout est vérifié, rien n'est mis dans la page comme du HTML) ----------
const variation = (x) => { const v = Number(x); return Number.isFinite(v) && Math.abs(v) < 10 ? v : 0; };
function persoSur(p) {
  const nom = texte(p?.nom);
  if (!nom || !Number.isInteger(p?.id)) return null;
  const h = (Array.isArray(p.h) ? p.h : []).filter((x) => Array.isArray(x) && Number.isFinite(Number(x[1]))).slice(-12).map((x) => [Number(x[0]) || 0, entier(x[1])]);
  return {
    id: p.id, nom, serie: texte(p.serie), image: imageSure(p.image), prix: entier(p.prix), depart: entier(p.depart), v: variation(p.v), h,
    legende: Boolean(p.legende), horsListe: Boolean(p.horsListe), gele: Boolean(p.gele), n: entier(p.n),
    cle: normaliser(nom), cleSerie: normaliser(p.serie),
  };
}
const REGLES = { hausse: 0.15, baisse: 0.15, dividende: 0.05, haussePantheon: 0.4, dividendePantheon: 0.2, fenetre: 3_600_000, ordreMax: 100, detentionMax: 1000 };
function comprendrePublic(d) {
  if (!d || typeof d !== "object" || d.absent || d.horsLigne) return null;
  const persos = (Array.isArray(d.persos) ? d.persos : []).map(persoSur).filter(Boolean).slice(0, 3000);
  const parId = new Map(persos.map((p) => [p.id, p]));
  const x = d.duel;
  const duel = x && parId.has(x.a) && parId.has(x.b) && Number(x.jusque) > 0 ? { a: x.a, b: x.b, le: Number(x.le) || 0, jusque: Number(x.jusque), fin: Number(x.fin) || 0 } : null;
  const r = d.regles && typeof d.regles === "object" ? d.regles : {};
  const regles = Object.fromEntries(Object.entries(REGLES).map(([k, defaut]) => [k, Number.isFinite(Number(r[k])) && Number(r[k]) > 0 ? Number(r[k]) : defaut]));
  const recompenses = (Array.isArray(d.recompenses) ? d.recompenses : []).map(entier).filter(Boolean).slice(0, 3);
  return {
    actif: d.actif !== false,
    depart: entier(d.depart) || 100_000,
    relanceSous: entier(d.relanceSous) || 20_000,
    recompenses: recompenses.length === 3 ? recompenses : [300_000, 200_000, 100_000],
    mois: /^\d{4}-\d{2}$/.test(String(d.mois || "")) ? d.mois : "",
    regles, duel, persos, parId,
    classement: (Array.isArray(d.classement) ? d.classement : []).map((l) => (texte(l?.nom, 40) ? { nom: texte(l.nom, 40), gain: Math.round(Number(l.gain) || 0) } : null)).filter(Boolean).slice(0, 10),
    joueurs: entier(d.joueurs),
    evenements: (Array.isArray(d.evenements) ? d.evenements : []).filter((e) => e && typeof e === "object" && Number(e.t) > 0).slice(0, 8),
    champions: (Array.isArray(d.champions) ? d.champions : []).filter((c) => c && Array.isArray(c.podium) && /^\d{4}-\d{2}$/.test(String(c.mois || ""))).slice(0, 3),
  };
}
function comprendrePortefeuille(p) {
  if (!p || typeof p !== "object") return null;
  const actions = (Array.isArray(p.actions) ? p.actions : []).map((a) => { const x = persoSur(a); return x ? { ...x, possede: entier(a.possede), valeur: entier(a.valeur) } : null; }).filter((a) => a && a.possede > 0);
  return {
    nouveau: Boolean(p.nouveau), cash: entier(p.cash), fortune: entier(p.fortune), gain: Math.round(Number(p.gain) || 0), rang: entier(p.rang), joueurs: entier(p.joueurs),
    dividendes: entier(p.dividendes), peutRelancer: Boolean(p.peutRelancer), actions, combien: new Map(actions.map((a) => [a.id, a.possede])),
  };
}

// ---------- l'état de la page ----------
const etat = {
  pub: null, // le marché (comprendrePublic)
  connecte: false, // connecté avec Discord ?
  pasMembre: false,
  pf: null, // le portefeuille (comprendrePortefeuille), seulement pour un membre
  pfPanne: false, // le portefeuille ne se charge pas
  message: null, // { texte, ok } : ce qui vient de se passer (un achat, une vente…)
  recherche: "",
  tri: "prix",
  combien: 30,
  charge: 0, // quand le marché a été lu
};
const possede = (id) => etat.pf?.combien.get(id) || 0;
// gelé : un des deux persos du duel, une fois l'heure passée (l'horloge du navigateur ; le bot vérifie de toute façon)
function estGele(p) {
  const d = etat.pub?.duel;
  if (d && (p.id === d.a || p.id === d.b)) return Date.now() > d.jusque;
  return p.gele;
}
const enDuel = (p) => Boolean(etat.pub?.duel && (p.id === etat.pub.duel.a || p.id === etat.pub.duel.b));
// ce qu'on peut faire d'un perso : acheter (et pourquoi pas), vendre
function peutAcheter(p) {
  if (!etat.pub?.actif) return "La Bourse est en pause.";
  if (p.legende) return "Au Panthéon : ses actions ne s'achètent plus.";
  if (p.horsListe) return "Sorti de la liste du duel : ses actions ne s'achètent plus.";
  if (estGele(p)) return "Gelé jusqu'au verdict.";
  return "";
}
function peutVendre(p) {
  if (!etat.pub?.actif) return "La Bourse est en pause.";
  if (!possede(p.id)) return "Tu n'en as pas.";
  if (!p.legende && estGele(p)) return "Gelé jusqu'au verdict.";
  return "";
}

// ---------- les petits morceaux ----------
function portrait(p, classe = "") {
  const repli = () => el("span", { class: `bs-portrait bs-initiales ${classe}`, "aria-hidden": "true", text: initiales(p.nom) || "?" });
  if (!p.image) return repli();
  const i = el("img", { class: `bs-portrait ${classe}`, src: p.image, alt: "", loading: "lazy", decoding: "async", referrerpolicy: "no-referrer" });
  i.addEventListener("error", () => i.replaceWith(repli()), { once: true });
  return i;
}
// le dernier mouvement : ▲ +15 %, ▼ −15 % (la flèche et le signe disent la même chose que la couleur)
function mouvement(v) {
  if (!v) return el("span", { class: "bs-move plat", text: "—", title: "Pas encore bougé" });
  return el("span", { class: `bs-move ${v > 0 ? "hausse" : "baisse"}` }, el("span", { "aria-hidden": "true", text: v > 0 ? "▲ " : "▼ " }), pct(v));
}
// la courbe des derniers prix (dessinée, sans chiffres : les chiffres sont à côté)
const SVG = "http://www.w3.org/2000/svg";
function courbe(h, classe = "") {
  const s = document.createElementNS(SVG, "svg");
  s.setAttribute("viewBox", "0 0 100 32");
  s.setAttribute("preserveAspectRatio", "none");
  s.setAttribute("aria-hidden", "true");
  s.setAttribute("class", `bs-courbe ${classe}`);
  const prix = h.map((x) => x[1]);
  if (prix.length < 2) {
    const l = document.createElementNS(SVG, "line");
    for (const [k, v] of Object.entries({ x1: 2, y1: 16, x2: 98, y2: 16 })) l.setAttribute(k, v);
    s.classList.add("plate");
    s.append(l);
    return s;
  }
  const min = Math.min(...prix);
  const max = Math.max(...prix);
  const y = (v) => (max === min ? 16 : 28 - ((v - min) / (max - min)) * 24);
  const pts = prix.map((v, k) => [2 + (k * 96) / (prix.length - 1), y(v)]);
  const sens = prix.at(-1) > prix.at(-2) ? "hausse" : prix.at(-1) < prix.at(-2) ? "baisse" : "plate";
  s.classList.add(sens);
  const ligne = document.createElementNS(SVG, "polyline");
  ligne.setAttribute("points", pts.map(([a, b]) => `${a.toFixed(1)},${b.toFixed(1)}`).join(" "));
  ligne.setAttribute("vector-effect", "non-scaling-stroke");
  s.append(ligne);
  return s;
}
function badges(p) {
  const l = [];
  if (p.legende) l.push(el("span", { class: "bs-badge pantheon", text: "🏛️ Panthéon" }));
  else if (enDuel(p)) l.push(el("span", { class: `bs-badge ${estGele(p) ? "gele" : "duel"}`, text: estGele(p) ? "🧊 Gelé jusqu'au verdict" : "⚔️ En duel" }));
  if (p.horsListe) l.push(el("span", { class: "bs-badge sorti", text: "Sorti de la liste" }));
  return l;
}
function boutonConnexion(texteBouton = "Se connecter avec Discord", plein = true) {
  return el("a", { class: `btn ${plein ? "btn-plein" : "btn-contour"} btn-petit`, href: CONNEXION, text: texteBouton });
}

// ---------- le duel de midi ----------
function cote(p, cote) {
  const n = possede(p.id);
  const achat = peutAcheter(p);
  const vente = n ? peutVendre(p) : "x";
  return el("article", { class: `bs-cote ${cote}`, "aria-label": `${p.nom}, ${berrys(p.prix)}` },
    el("div", { class: "bs-cote-image" }, portrait(p, "grand")),
    el("div", { class: "bs-cote-texte" },
      el("h3", { class: "bs-cote-nom", text: p.nom }),
      p.serie ? el("p", { class: "bs-cote-serie", text: p.serie }) : null,
      el("p", { class: "bs-prix" }, el("span", { class: "bs-prix-valeur", text: berrys(p.prix) }), p.v ? mouvement(p.v) : el("span", { class: "bs-move plat", text: p.h.length > 1 ? "stable" : "prix de départ" })),
      p.h.length > 1 ? courbe(p.h, "grande") : null,
      el("p", { class: "bs-cote-info", text: [pluriel(p.n, "actionnaire"), n ? `tu en as ${nombre(n)}` : ""].filter(Boolean).join(", ") }),
      el("div", { class: "bs-cote-boutons" },
        el("button", { type: "button", class: "btn btn-plein btn-petit", disabled: Boolean(achat), title: achat || null, onclick: () => ouvrirTicket(p, "acheter") }, achat === "Gelé jusqu'au verdict." ? "Gelé" : "Acheter"),
        n ? el("button", { type: "button", class: "btn btn-contour btn-petit", disabled: Boolean(vente), title: vente || null, onclick: () => ouvrirTicket(p, "vendre") }, "Vendre") : null)));
}
function dessinerMidi() {
  const boite = $("bs-midi");
  if (!boite) return;
  const pub = etat.pub;
  const d = pub.duel;
  if (!d) {
    vider(boite, el("div", { class: "bs-midi-tete" }, el("h2", { id: "bs-midi-titre", text: "Le duel de midi" })),
      el("p", { class: "bs-midi-vide", text: "Pas de duel en cours. Le prochain part à midi : tu auras une heure pour acheter ou vendre ses deux persos, avant qu'ils soient gelés jusqu'au verdict." }));
    return;
  }
  const a = pub.parId.get(d.a);
  const b = pub.parId.get(d.b);
  vider(boite,
    el("div", { class: "bs-midi-tete" },
      el("h2", { id: "bs-midi-titre", text: "Le duel de midi" }),
      el("p", { class: "bs-midi-quand", text: d.fin ? `Verdict ${quandJour(d.fin)} vers ${heure(d.fin)}` : "" })),
    el("div", { class: "bs-cotes" }, cote(a, "a"), el("div", { class: "bs-vs", "aria-hidden": "true", text: "VS" }), cote(b, "b")),
    el("div", { class: "bs-meche", id: "bs-meche" }));
  dessinerMeche();
}
// la mèche : l'heure pour acheter qui se consume, puis la glace jusqu'au verdict
function dessinerMeche() {
  const m = $("bs-meche");
  const d = etat.pub?.duel;
  if (!m || !d) return;
  const reste = d.jusque - Date.now();
  const total = Math.max(60_000, d.jusque - d.le || etat.pub.regles.fenetre);
  if (reste > 0) {
    m.className = "bs-meche";
    vider(m,
      el("div", { class: "bs-meche-barre", "aria-hidden": "true" }, el("span", { class: "bs-meche-reste", style: `width:${Math.max(2, Math.min(100, (reste / total) * 100)).toFixed(1)}%` })),
      el("p", { class: "bs-meche-texte" }, el("b", { text: `Achats ouverts jusqu'à ${heure(d.jusque)}` }), ` : encore ${duree(reste)} pour acheter ou vendre ces deux persos.`));
  } else {
    m.className = "bs-meche gele";
    vider(m,
      el("div", { class: "bs-meche-barre", "aria-hidden": "true" }, el("span", { class: "bs-meche-reste", style: "width:100%" })),
      el("p", { class: "bs-meche-texte" }, el("b", { text: "Gelés jusqu'au verdict" }), d.fin ? `, ${quandJour(d.fin)} vers ${heure(d.fin)}. ` : ". ", "Les autres persos s'achètent et se vendent quand tu veux."));
  }
}

// ---------- ton portefeuille ----------
function ligneAction(a) {
  const p = etat.pub?.parId.get(a.id) || a;
  const vente = peutVendre(p);
  return el("li", { class: "bs-ligne" },
    portrait(p, "petit"),
    el("div", { class: "bs-ligne-nom" }, el("b", { text: p.nom }), el("small", {}, `${nombre(a.possede)} × ${berrys(p.prix)}`, ...badges(p))),
    mouvement(p.v),
    el("span", { class: "bs-ligne-prix", text: berrys(a.possede * p.prix) }),
    el("button", { type: "button", class: "btn btn-contour btn-petit bs-ligne-bouton", disabled: Boolean(vente), title: vente || null, onclick: () => ouvrirTicket(p, "vendre") }, "Vendre"));
}
function dessinerMoi() {
  const boite = $("bs-moi");
  if (!boite) return;
  const pub = etat.pub;
  const titre = el("h2", { id: "bs-moi-titre", class: "bs-titre", text: "Ton portefeuille" });
  const message = etat.message ? el("p", { class: `bs-message ${etat.message.ok ? "ok" : "non"}`, role: "status", text: etat.message.texte }) : null;
  if (!etat.connecte) {
    vider(boite, titre, el("p", { class: "bs-moi-texte", text: `Connecte-toi avec Discord pour jouer : tu commences avec ${berrys(pub.depart)} de jeu, et ton portefeuille est le même que sur Discord (/bourse).` }), boutonConnexion());
    return;
  }
  if (etat.pasMembre) {
    if (!inviteLue) lireInvite().then(() => { if (etat.pasMembre && invite) dessinerMoi(); });
    vider(boite, titre, el("p", { class: "bs-moi-texte", text: "La Bourse est pour les membres du Discord Barhaw. Rejoins le serveur avec ce compte Discord, puis reviens ici." }),
      el("div", { class: "bs-boutons" }, invite ? el("a", { class: "btn btn-plein btn-petit", href: invite, target: "_blank", rel: "noopener", text: "Rejoindre le Discord" }) : null,
        el("a", { class: "btn btn-contour btn-petit", href: "/api/auth/logout", text: "Changer de compte" })));
    return;
  }
  if (etat.pfPanne || !etat.pf) {
    vider(boite, titre, message, el("p", { class: "bs-moi-texte", text: "Ton portefeuille ne se charge pas pour l'instant : le bot ne répond pas." }),
      el("button", { type: "button", class: "btn btn-contour btn-petit", onclick: () => chargerPortefeuille(true) }, "Réessayer"));
    return;
  }
  const pf = etat.pf;
  if (pf.nouveau) {
    vider(boite, titre, message,
      el("p", { class: "bs-fortune" }, el("span", { class: "bs-gros", text: berrys(pf.cash) }), " pour commencer"),
      el("p", { class: "bs-moi-texte", text: "Tu n'as pas encore joué. Choisis un perso dans le marché, ou un des deux du duel de midi : seul le duel fait bouger son prix." }));
    return;
  }
  const mois = nomMois(pub.mois, false);
  vider(boite, titre, message,
    el("p", { class: "bs-fortune" }, el("span", { class: "bs-gros", text: berrys(pf.fortune) }), " de fortune"),
    el("p", { class: "bs-moi-texte" },
      el("span", { class: `bs-gain ${pf.gain > 0 ? "hausse" : pf.gain < 0 ? "baisse" : ""}`, text: signe(pf.gain) }),
      ` depuis le 1er ${mois || "du mois"}`, pf.rang ? `, ${ordinal(pf.rang)} sur ${pluriel(pf.joueurs, "joueur")}.` : "."),
    el("p", { class: "bs-moi-detail", text: [`Argent disponible : ${berrys(pf.cash)}`, pf.dividendes ? `dividendes touchés : ${berrys(pf.dividendes)}` : ""].filter(Boolean).join(" · ") }),
    pf.peutRelancer ? el("div", { class: "bs-relance" },
      el("p", { text: `Ta fortune est passée sous ${berrys(pub.relanceSous)} : tu peux repartir à ${berrys(pub.depart)}, une fois par mois.` }),
      el("button", { type: "button", class: "btn btn-plein btn-petit", onclick: () => ouvrirRelance() }, `Repartir à ${berrys(pub.depart)}`)) : null,
    pf.actions.length
      ? el("ul", { class: "bs-lignes", "aria-label": "Tes actions" }, pf.actions.map(ligneAction))
      : el("p", { class: "bs-moi-texte", text: "Tu n'as pas d'action pour l'instant. Choisis un perso dans le marché." }));
}

// ---------- le classement du mois ----------
function dessinerClassement() {
  const boite = $("bs-classement");
  if (!boite) return;
  const pub = etat.pub;
  const mois = nomMois(pub.mois, false);
  const medailles = ["🥇", "🥈", "🥉"];
  const r = pub.recompenses.map((x) => nombre(x));
  const liste = pub.classement.length
    ? el("ol", { class: "bs-podium" }, pub.classement.map((l, k) => el("li", { class: k < 3 ? "haut" : "" },
      el("span", { class: "bs-rang", "aria-hidden": "true", text: k < 3 ? medailles[k] : String(k + 1) }),
      el("span", { class: "bs-podium-nom", text: l.nom }),
      el("span", { class: `bs-gain ${l.gain > 0 ? "hausse" : l.gain < 0 ? "baisse" : ""}`, text: signe(l.gain) }))))
    : el("p", { class: "bs-moi-texte", text: "Personne n'a encore joué ce mois-ci : le premier achat te met en tête." });
  const c = pub.champions[0];
  vider(boite,
    el("h2", { id: "bs-classement-titre", class: "bs-titre", text: mois ? `Le classement de ${mois}` : "Le classement du mois" }),
    el("p", { class: "bs-note", text: `Le gain depuis le 1er. Le 1er du mois, le podium gagne ${r[0]}, ${r[1]} et ${r[2]}${NBSP}฿ sur sa prime WANTED.` }),
    liste,
    pub.joueurs > pub.classement.length ? el("p", { class: "bs-note", text: `${pluriel(pub.joueurs, "joueur")} ce mois-ci.` }) : null,
    c ? el("p", { class: "bs-ancien" }, el("b", { text: `Le podium de ${nomMois(c.mois)} : ` }), c.podium.slice(0, 3).map((x, k) => `${medailles[k]} ${texte(x.nom, 40)}`).join("  ")) : null);
}

// ---------- le marché ----------
const TRIS = [["prix", "Plus chers"], ["forme", "En forme"], ["suivis", "Populaires"]];
function listeTriee() {
  const q = normaliser(etat.recherche);
  let l = etat.pub.persos;
  if (q) l = l.filter((p) => p.cle.includes(q) || p.cleSerie.includes(q));
  const parPrix = (a, b) => b.prix - a.prix || a.nom.localeCompare(b.nom, "fr");
  if (etat.tri === "forme") return [...l].sort((a, b) => b.v - a.v || parPrix(a, b));
  if (etat.tri === "suivis") return [...l].sort((a, b) => b.n - a.n || parPrix(a, b));
  return [...l].sort(parPrix);
}
function ligneMarche(p) {
  const n = possede(p.id);
  const achat = peutAcheter(p);
  const legende = p.legende || p.horsListe;
  const bouton = legende
    ? (n ? el("button", { type: "button", class: "btn btn-contour btn-petit bs-ligne-bouton", disabled: Boolean(peutVendre(p)), onclick: () => ouvrirTicket(p, "vendre") }, "Vendre") : el("span", { class: "bs-ligne-bouton bs-ferme", text: "Ne s'achète plus" }))
    : el("button", { type: "button", class: "btn btn-contour btn-petit bs-ligne-bouton", disabled: Boolean(achat), title: achat || null, onclick: () => ouvrirTicket(p, "acheter") }, achat === "Gelé jusqu'au verdict." ? "Gelé" : "Acheter");
  return el("li", { class: `bs-ligne${enDuel(p) ? " en-duel" : ""}` },
    portrait(p, "petit"),
    el("div", { class: "bs-ligne-nom" }, el("b", { text: p.nom }), el("small", {}, p.serie, n ? el("span", { class: "bs-badge mien", text: `tu en as ${nombre(n)}` }) : null, ...badges(p))),
    courbe(p.h),
    mouvement(p.v),
    el("span", { class: "bs-ligne-prix", text: berrys(p.prix) }),
    bouton);
}
function dessinerListe() {
  const boite = $("bs-liste");
  if (!boite) return;
  const l = listeTriee();
  const vus = l.slice(0, etat.combien);
  vider(boite,
    vus.length ? el("ol", { class: "bs-lignes bs-cours" }, vus.map(ligneMarche)) : el("p", { class: "bs-moi-texte", text: etat.recherche ? `Aucun perso ne correspond à « ${texte(etat.recherche, 40)} ».` : "Pas encore de perso à la Bourse." }),
    l.length > vus.length ? el("button", { type: "button", class: "btn btn-contour btn-petit bs-plus-bas", onclick: () => { etat.combien += 30; dessinerListe(); } }, `Voir ${Math.min(30, l.length - vus.length)} de plus (sur ${nombre(l.length)})`) : null);
}
function dessinerMarche() {
  const boite = $("bs-marche");
  if (!boite) return;
  if (!boite.dataset.pret) {
    // (la recherche et les tris ne sont dessinés qu'une fois : taper ne doit pas faire perdre la main sur le champ)
    boite.dataset.pret = "1";
    const champ = el("input", { type: "search", id: "bs-recherche", class: "bs-recherche", placeholder: "Chercher un perso ou un anime", autocomplete: "off", spellcheck: "false", "aria-label": "Chercher un perso ou un anime" });
    champ.addEventListener("input", () => { etat.recherche = champ.value; etat.combien = 30; dessinerListe(); });
    const tris = el("div", { class: "bs-tris", role: "group", "aria-label": "Trier le marché" }, TRIS.map(([cle, nom]) => el("button", { type: "button", class: "bs-tri", "data-tri": cle, "aria-pressed": String(etat.tri === cle), onclick: () => {
      etat.tri = cle;
      for (const b of tris.querySelectorAll(".bs-tri")) b.setAttribute("aria-pressed", String(b.dataset.tri === cle));
      dessinerListe();
    } }, nom)));
    vider(boite,
      el("div", { class: "bs-marche-tete" },
        el("div", {}, el("h2", { id: "bs-marche-titre", class: "bs-titre", text: "Le marché" }), el("p", { class: "bs-note", id: "bs-marche-compte" })),
        el("div", { class: "bs-outils" }, champ, tris)),
      el("div", { id: "bs-liste" }));
  }
  $("bs-marche-compte").textContent = `${pluriel(etat.pub.persos.length, "perso")} du duel du jour. Leur prix ne bouge qu'avec leurs duels.`;
  dessinerListe();
}

// ---------- les derniers mouvements ----------
function texteEvenement(e) {
  if (e.type === "egalite") return [texte(e.texte, 200)];
  const l = [];
  const g = e.gagnant;
  const p = e.perdant;
  if (g && texte(g.nom)) {
    const hausse = entier(g.avant) ? entier(g.apres) / entier(g.avant) - 1 : 0;
    l.push(el("span", { class: "bs-ev-g" }, el("b", { text: texte(g.nom) }), ` ${e.pantheon ? "entre au Panthéon" : "gagne son duel"} : ${berrys(g.avant)} → ${berrys(g.apres)} `, mouvement(Math.round(hausse * 100) / 100)));
    if (entier(g.actionnaires)) l.push(el("span", { class: "bs-ev-dividende", text: `Dividende : ${berrys(g.part)} par action, pour ${pluriel(g.actionnaires, "actionnaire")}.` }));
  }
  if (p && texte(p.nom)) {
    const baisse = entier(p.avant) ? entier(p.apres) / entier(p.avant) - 1 : 0;
    l.push(el("span", { class: "bs-ev-p" }, el("b", { text: texte(p.nom) }), ` perd : ${berrys(p.avant)} → ${berrys(p.apres)} `, mouvement(Math.round(baisse * 100) / 100)));
  }
  return l;
}
function dessinerMouvements() {
  const boite = $("bs-mouvements");
  if (!boite) return;
  const ev = etat.pub.evenements;
  vider(boite,
    el("h2", { id: "bs-mouvements-titre", class: "bs-titre", text: "Les derniers mouvements" }),
    ev.length
      ? el("ol", { class: "bs-evenements" }, ev.map((e) => el("li", {}, el("time", { datetime: new Date(Number(e.t)).toISOString(), text: jourCourt(Number(e.t)) }), el("p", {}, texteEvenement(e)))))
      : el("p", { class: "bs-moi-texte", text: "Rien n'a encore bougé : les prix bougent au verdict du duel, chaque jour à midi." }));
}

// ---------- comment ça marche ----------
function dessinerRegles() {
  const boite = $("bs-regles");
  if (!boite) return;
  const { regles: r, depart, relanceSous } = etat.pub;
  const min = Math.round(r.fenetre / 60_000);
  vider(boite,
    el("h2", { id: "bs-regles-titre", class: "bs-titre", text: "Comment ça marche" }),
    el("ul", { class: "bs-regles-liste" },
      el("li", { text: `Tu commences avec ${berrys(depart)} de jeu, à part de ta prime WANTED (elle ne baisse jamais).` }),
      el("li", { text: `Une victoire en duel : ${pct(r.hausse)}, et chaque action rapporte à son propriétaire ${Math.round(r.dividende * 100)}${NBSP}% du nouveau prix. Une défaite : ${pct(-r.baisse)}.` }),
      el("li", { text: `L'entrée au Panthéon : ${pct(r.haussePantheon)} et ${Math.round(r.dividendePantheon * 100)}${NBSP}% par action. Ensuite, son prix ne bouge plus : ses actions se vendent, elles ne s'achètent plus.` }),
      el("li", { text: `Quand le duel part, à midi, tu as ${min === 60 ? "une heure" : `${min}${NBSP}min`} pour acheter ou vendre ses deux persos. Ensuite, ils sont gelés jusqu'au verdict. Les autres persos s'achètent quand tu veux.` }),
      el("li", { text: `Sous ${berrys(relanceSous)}, tu peux repartir à ${berrys(depart)}, une fois par mois.` }),
      el("li", { text: "Sur Discord aussi : la commande /bourse, et les mouvements de midi dans le salon de la Bourse." })));
}

// ---------- le ticket : acheter ou vendre ----------
let ticket = null;
function fermerTicket() { if (ticket?.open) ticket.close(); }
function ouvrirTicket(p, sens) {
  fermerTicket();
  if (etat.message) { etat.message = null; dessinerMoi(); }
  const pub = etat.pub;
  const vente = sens === "vendre";
  const n = possede(p.id);
  const cash = etat.pf?.cash ?? pub.depart;
  const maxAchat = Math.max(0, Math.min(pub.regles.ordreMax, Math.floor(cash / Math.max(1, p.prix)), pub.regles.detentionMax - n));
  const max = vente ? n : maxAchat;
  const tete = el("div", { class: "bs-ticket-tete" }, portrait(p, "moyen"),
    el("div", {}, el("h2", { id: "bs-ticket-titre", text: `${vente ? "Vendre" : "Acheter"} ${p.nom}` }), el("p", { text: `${p.serie ? `${p.serie} · ` : ""}${berrys(p.prix)} l'action` })),
    el("button", { type: "button", class: "bs-fermer", "aria-label": "Fermer", onclick: fermerTicket }, "✕"));
  let corps;
  if (!etat.connecte || etat.pasMembre) {
    corps = [
      el("p", { class: "bs-ticket-texte", text: etat.pasMembre ? "La Bourse est pour les membres du Discord Barhaw : rejoins le serveur avec ce compte, puis reviens ici." : `Pour acheter, connecte-toi avec Discord : tu commences avec ${berrys(pub.depart)} de jeu.` }),
      el("div", { class: "bs-ticket-boutons" }, el("button", { type: "button", class: "btn btn-contour btn-petit", onclick: fermerTicket }, "Plus tard"), etat.pasMembre ? (invite ? el("a", { class: "btn btn-plein", href: invite, target: "_blank", rel: "noopener", text: "Rejoindre le Discord" }) : null) : boutonConnexion("Se connecter avec Discord")),
    ];
  } else if (max < 1) {
    corps = [
      el("p", { class: "bs-ticket-texte", text: vente ? "Tu n'as pas d'action de ce perso." : n >= pub.regles.detentionMax ? `Tu as déjà ${nombre(pub.regles.detentionMax)} actions de ${p.nom} : c'est le maximum.` : `Il te faut au moins ${berrys(p.prix)} pour une action, tu as ${berrys(cash)}.` }),
      el("div", { class: "bs-ticket-boutons" }, el("button", { type: "button", class: "btn btn-contour btn-petit", onclick: fermerTicket }, "Fermer")),
    ];
  } else {
    const champ = el("input", { id: "bs-n", class: "bs-n", type: "number", inputmode: "numeric", min: "1", max: String(max), step: "1", value: "1", "aria-describedby": "bs-total" });
    const total = el("p", { class: "bs-total", id: "bs-total", "aria-live": "polite" });
    const erreur = el("p", { class: "bs-ticket-erreur", role: "alert" });
    const valider = el("button", { type: "submit", class: "btn btn-plein" });
    const lire = () => Math.min(max, Math.max(1, entier(champ.value) || 1));
    const maj = () => {
      const k = lire();
      total.replaceChildren(vente ? "Tu recevras " : "Total : ", el("b", { text: berrys(k * p.prix) }), vente ? `. Il t'en restera ${nombre(n - k)}.` : `. Il te restera ${berrys(cash - k * p.prix)}.`);
      valider.textContent = `${vente ? "Vendre" : "Acheter"} ${pluriel(k, "action")}`;
    };
    champ.addEventListener("input", maj);
    champ.addEventListener("change", () => { champ.value = String(lire()); maj(); });
    const regler = (k) => { champ.value = String(Math.min(max, Math.max(1, k))); maj(); };
    const raccourcis = [...new Set([1, 5, 10].filter((k) => k < max))].map((k) => el("button", { type: "button", class: "bs-raccourci", onclick: () => regler(k) }, String(k)));
    raccourcis.push(el("button", { type: "button", class: "bs-raccourci", onclick: () => regler(max) }, vente ? `Tout (${nombre(max)})` : `Le max (${nombre(max)})`));
    const forme = el("form", { class: "bs-ticket-forme", novalidate: true },
      el("label", { class: "bs-etiquette", for: "bs-n", text: "Combien d'actions ?" }),
      el("div", { class: "bs-pas" },
        el("button", { type: "button", class: "bs-pas-bouton", "aria-label": "Une de moins", onclick: () => regler(lire() - 1) }, "−"),
        champ,
        el("button", { type: "button", class: "bs-pas-bouton", "aria-label": "Une de plus", onclick: () => regler(lire() + 1) }, "+")),
      el("div", { class: "bs-raccourcis" }, raccourcis),
      total, erreur,
      el("div", { class: "bs-ticket-boutons" }, el("button", { type: "button", class: "btn btn-contour btn-petit", onclick: fermerTicket }, "Annuler"), valider));
    forme.addEventListener("submit", async (e) => {
      e.preventDefault();
      const k = lire();
      valider.disabled = true;
      valider.textContent = vente ? "Vente…" : "Achat…";
      erreur.textContent = "";
      const r = await envoyer({ quoi: sens, perso: p.id, nombre: k, tout: vente && k === n });
      if (apresOrdre(r)) { fermerTicket(); return; }
      valider.disabled = false;
      maj();
      erreur.textContent = r?.erreur ? texte(r.erreur, 300) : r?.horsLigne ? "Le bot ne répond pas : réessaie dans un moment." : "Ça n'a pas marché : réessaie dans un moment.";
    });
    maj();
    corps = [forme];
    requestAnimationFrame(() => { champ.focus(); champ.select(); });
  }
  montrerTicket(tete, corps);
}
function ouvrirRelance() {
  fermerTicket();
  const pub = etat.pub;
  const valider = el("button", { type: "button", class: "btn btn-plein" }, `Repartir à ${berrys(pub.depart)}`);
  const erreur = el("p", { class: "bs-ticket-erreur", role: "alert" });
  valider.addEventListener("click", async () => {
    valider.disabled = true;
    const r = await envoyer({ quoi: "relancer" });
    if (apresOrdre(r)) { fermerTicket(); return; }
    valider.disabled = false;
    erreur.textContent = r?.erreur ? texte(r.erreur, 300) : "Ça n'a pas marché : réessaie dans un moment.";
  });
  montrerTicket(
    el("div", { class: "bs-ticket-tete sans-image" }, el("div", {}, el("h2", { id: "bs-ticket-titre", text: `Repartir à ${berrys(pub.depart)} ?` })), el("button", { type: "button", class: "bs-fermer", "aria-label": "Fermer", onclick: fermerTicket }, "✕")),
    [el("p", { class: "bs-ticket-texte", text: "Tes actions et ton argent repartent à zéro, avec un portefeuille neuf. Ton gain du mois repart de là. C'est possible une fois par mois." }), erreur,
      el("div", { class: "bs-ticket-boutons" }, el("button", { type: "button", class: "btn btn-contour btn-petit", onclick: fermerTicket }, "Annuler"), valider)]);
}
function montrerTicket(tete, corps) {
  if (!ticket) {
    ticket = el("dialog", { class: "bs-ticket", "aria-labelledby": "bs-ticket-titre" });
    ticket.addEventListener("click", (e) => { if (e.target === ticket) fermerTicket(); }); // un clic à côté ferme
    document.body.append(ticket);
  }
  vider(ticket, el("div", { class: "bs-ticket-papier" }, tete, corps));
  if (typeof ticket.showModal === "function") ticket.showModal(); else ticket.setAttribute("open", "");
}
// la réponse du bot à un ordre : le nouveau portefeuille (true : c'est fait)
function apresOrdre(r) {
  if (!r || typeof r !== "object") return false;
  if (r.connecte === false) { etat.connecte = false; toutDessiner(); return false; }
  if (r.pasMembre) { etat.pasMembre = true; toutDessiner(); return false; }
  if (r.portefeuille) etat.pf = comprendrePortefeuille(r.portefeuille);
  if (r.ok && r.texte) {
    etat.message = { texte: texte(r.texte, 300), ok: true };
    toutDessiner();
    $("bs-moi")?.scrollIntoView?.({ block: "nearest", behavior: window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
    return true;
  }
  if (r.portefeuille) toutDessiner();
  return false;
}

// ---------- la page ----------
const app = $("bourse-app");
function annonce(titre, phrase, boutons = []) {
  return el("div", { class: "bs-vide" }, el("b", { text: titre }), el("p", { text: phrase }), boutons.length ? el("div", { class: "bs-boutons" }, boutons) : null);
}
function squelette() {
  if ($("bs-midi")) return;
  vider(app,
    ESSAI ? el("p", { class: "bs-essai", text: `Essai (${ESSAI}) : une Bourse d'exemple, sans le bot. Rien n'est gardé.` }) : null,
    etat.pub.actif ? null : el("p", { class: "bs-pause", text: "La Bourse est en pause pour l'instant : les achats et les ventes reviennent bientôt. Les duels font quand même bouger les prix." }),
    el("section", { class: "bs-midi", id: "bs-midi", "aria-labelledby": "bs-midi-titre" }),
    el("div", { class: "bs-duo" },
      el("section", { class: "bs-panneau bs-moi", id: "bs-moi", "aria-labelledby": "bs-moi-titre" }),
      el("section", { class: "bs-panneau bs-classement", id: "bs-classement", "aria-labelledby": "bs-classement-titre" })),
    el("section", { class: "bs-panneau bs-marche", id: "bs-marche", "aria-labelledby": "bs-marche-titre" }),
    el("div", { class: "bs-duo" },
      el("section", { class: "bs-panneau bs-mouvements", id: "bs-mouvements", "aria-labelledby": "bs-mouvements-titre" }),
      el("section", { class: "bs-panneau bs-regles", id: "bs-regles", "aria-labelledby": "bs-regles-titre" })));
}
function toutDessiner() {
  squelette();
  dessinerMidi();
  dessinerMoi();
  dessinerClassement();
  dessinerMarche();
  dessinerMouvements();
  dessinerRegles();
}
async function chargerPortefeuille(redessiner = false) {
  if (!etat.connecte) return;
  const r = await envoyer({ quoi: "voir" });
  if (r?.connecte === false) etat.connecte = false;
  else if (r?.pasMembre) etat.pasMembre = true;
  else if (r?.portefeuille) { etat.pf = comprendrePortefeuille(r.portefeuille); etat.pfPanne = false; }
  else etat.pfPanne = true;
  if (redessiner) toutDessiner();
}
async function charger({ premier = false } = {}) {
  const [d, moi] = await Promise.all([lirePublic(), premier ? lireMoi() : Promise.resolve(null)]);
  if (premier) etat.connecte = Boolean(moi?.connecte);
  const pub = comprendrePublic(d);
  if (!pub) {
    if (etat.pub) return; // (un raté en passant : on garde ce qu'on a)
    if (d?.absent) vider(app, annonce("La Bourse arrive bientôt ici", "Elle démarre avec la prochaine version du bot du Discord. En attendant, le duel du jour continue.", [el("a", { class: "btn btn-contour btn-petit", href: "/duel", text: "Le duel du jour" })]));
    else vider(app, annonce("La Bourse ne répond pas", "Le bot du Discord ne répond pas pour l'instant. Reviens dans un moment.", [el("button", { type: "button", class: "btn btn-contour btn-petit", onclick: () => location.reload() }, "Réessayer")]));
    return;
  }
  etat.pub = pub;
  etat.charge = Date.now();
  if (premier && etat.connecte) await chargerPortefeuille();
  toutDessiner();
}

await charger({ premier: true });
// la mèche se consume (le texte toutes les 15 s) ; quand l'heure est passée, les deux persos se gèlent sur la page
let etaitOuvert = etat.pub?.duel ? Date.now() <= etat.pub.duel.jusque : false;
setInterval(() => {
  const d = etat.pub?.duel;
  if (!d) return;
  const ouvert = Date.now() <= d.jusque;
  if (ouvert !== etaitOuvert) { etaitOuvert = ouvert; toutDessiner(); } else dessinerMeche();
}, 15_000);
// le marché se relit toutes les 2 minutes quand la page est à l'écran (le nouveau duel, à midi ; les prix, au verdict)
async function relire() {
  if (document.visibilityState !== "visible" || ticket?.open || !etat.pub) return;
  const avant = JSON.stringify([etat.pub.duel, etat.pub.persos.map((p) => p.prix), etat.pub.evenements.length]);
  await charger();
  const apres = JSON.stringify([etat.pub.duel, etat.pub.persos.map((p) => p.prix), etat.pub.evenements.length]);
  if (avant !== apres && etat.connecte && !etat.pasMembre) { await chargerPortefeuille(); toutDessiner(); }
}
setInterval(relire, 120_000);
document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible" && Date.now() - etat.charge > 60_000) relire(); });
