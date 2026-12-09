// LES RÈGLES DES JEUX LIVE, sans rien d'autre (pas de page, pas de réseau) : ce qui décide si un message du chat est une
// bonne réponse. Utilisé par le blind test du chat (js/blindtest.js) et par Devine le rang (js/rang.js), et essayé à part.

// ---------- écrire pareil : sans accents, sans majuscules, sans ponctuation ----------
export function normaliser(s) {
  return String(s || "")
    .replace(/[œŒ]/g, "oe").replace(/[æÆ]/g, "ae").replace(/ß/g, "ss")
    .normalize("NFD").replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/['’`´]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

// la distance entre deux textes (le nombre de lettres à changer, ajouter ou enlever), sans dépasser « max »
export function distance(a, b, max = 99) {
  if (a === b) return 0;
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let avant = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const ligne = [i];
    let mini = i;
    for (let j = 1; j <= b.length; j++) {
      const v = Math.min(avant[j] + 1, ligne[j - 1] + 1, avant[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      ligne.push(v);
      if (v < mini) mini = v;
    }
    if (mini > max) return max + 1;
    avant = ligne;
  }
  return avant[b.length];
}

// ---------- le blind test : le titre à trouver ----------
// Spotify écrit souvent plus que le titre : « (feat. X) », « (Remastered 2011) », « - Radio Edit », « - From "Un film" ».
const EN_PLUS = /\b(remaster|remastered|version|edit|mix|live|radio|acoustic|acoustique|feat|ft|featuring|from|bonus|mono|stereo|instrumental|extended|deluxe|remix|single|demo|session|reprise|soundtrack|bande originale|edition|anniversary|sped up|slowed)\b/i;
// le titre à montrer et à deviner (avec ses accents), sans ce que Spotify ajoute
export function titrePrincipal(titre) {
  const sans = String(titre || "").replace(/\s*[([][^)\]]*[)\]]/g, " ").replace(/\s+/g, " ").trim();
  const parties = sans.split(/\s+[-–—]\s+/);
  const t = parties.length > 1 && EN_PLUS.test(parties.slice(1).join(" ")) ? parties[0] : sans;
  return t.trim() || String(titre || "").trim();
}
// les façons acceptées d'écrire le titre (déjà « normalisées »)
export function variantesTitre(titre) {
  const vus = new Set();
  const ajouter = (x) => { const n = normaliser(x); if (n) vus.add(n); };
  const principal = titrePrincipal(titre);
  ajouter(principal);
  // « Titre - Autre chose » : la première partie seule marche aussi
  const avant = principal.split(/\s+[-–—]\s+/)[0];
  if (avant !== principal && normaliser(avant).length >= 3) ajouter(avant);
  // sans l'article du début (« The Final Countdown » → « final countdown »)
  for (const v of [...vus]) {
    const court = v.replace(/^(the|le|la|les|l|un|une|des|a|an) /, "");
    if (court !== v && court.length >= 3) vus.add(court);
  }
  return [...vus];
}
// un message du chat donne-t-il le titre ? Quelques fautes de frappe passent, selon la longueur du titre ; une courte
// phrase autour aussi (« c'est bohemian rhapsody »), mais pas une liste de titres.
export function bonneReponse(message, variantes) {
  const m = normaliser(String(message || "").slice(0, 160));
  if (!m) return false;
  const mc = m.replace(/ /g, "");
  for (const v of variantes || []) {
    const vc = v.replace(/ /g, "");
    if (!vc) continue;
    if (mc === vc) return true;
    const tol = vc.length <= 3 ? 0 : vc.length <= 7 ? 1 : vc.length <= 14 ? 2 : 3;
    if (tol && distance(mc, vc, tol) <= tol) return true;
    if (vc.length >= 5 && m.length <= v.length + 14 && ` ${m} `.includes(` ${v} `)) return true;
  }
  return false;
}
// l'indice : « _ _ _ _ » pour chaque lettre (niveau 1), puis la première lettre de chaque mot (niveau 2)
export function indice(titre, niveau) {
  if (!niveau) return "";
  return titrePrincipal(titre).split(/\s+/).filter(Boolean).map((mot) => [...mot].map((c, i) => {
    if (!/[\p{L}\p{N}]/u.test(c)) return c;
    return niveau >= 2 && i === 0 ? c.toUpperCase() : "_";
  }).join(" ")).join("   ");
}

// ---------- Devine le rang (League of Legends) ----------
export const RANGS = [
  { nom: "Fer", couleur: "#8a7f7a" },
  { nom: "Bronze", couleur: "#b07448" },
  { nom: "Argent", couleur: "#a9bac6" },
  { nom: "Or", couleur: "#e8b64c" },
  { nom: "Platine", couleur: "#45bfb0" },
  { nom: "Émeraude", couleur: "#2fc475" },
  { nom: "Diamant", couleur: "#6e8fff" },
  { nom: "Maître", couleur: "#bb62e6" },
  { nom: "Grand Maître", couleur: "#ec4f56" },
  { nom: "Challenger", couleur: "#f6d76b" },
];
// ce que le chat peut taper (en français, en anglais, et les raccourcis du jeu)
const MOTS = {
  fer: 0, iron: 0,
  bronze: 1, bronz: 1,
  argent: 2, silver: 2, silv: 2,
  or: 3, gold: 3,
  platine: 4, plat: 4, platinum: 4, platinium: 4,
  emeraude: 5, emeraud: 5, emerald: 5, eme: 5, emer: 5, emy: 5,
  diamant: 6, diamond: 6, diam: 6, dia: 6,
  maitre: 7, master: 7, mast: 7, mastr: 7,
  grandmaitre: 8, grandmaster: 8, gm: 8, gmaster: 8, grandmastr: 8,
  challenger: 9, chall: 9, chal: 9, challe: 9, challenjer: 9,
};
// un message qui n'est QU'UN rang (avec sa division si on veut : « plat 4 », « gold IV », « d2 » non) → son numéro, sinon -1
export function lireRang(message) {
  const t = normaliser(String(message || "").slice(0, 40)).replace(/\s+(i{1,3}|iv|[1-4])$/, "").replace(/(?<=[a-z])[1-4]$/, "");
  if (!t) return -1;
  const v = MOTS[t.replace(/ /g, "")];
  return Number.isInteger(v) ? v : -1;
}
// le rang « du milieu » des votes du chat (la médiane), ou null sans vote
export function rangDuChat(votes) {
  const total = votes.reduce((a, b) => a + b, 0);
  if (!total) return null;
  let cumul = 0;
  for (let i = 0; i < votes.length; i++) { cumul += votes[i]; if (cumul * 2 >= total) return i; }
  return null;
}
// les points d'un vote : 2 pour le bon rang, 1 à un rang près
export const pointsRang = (vote, vrai) => (vote === vrai ? 2 : Math.abs(vote - vrai) === 1 ? 1 : 0);

// ---------- un lien YouTube (une vidéo, un short, un lien youtu.be) → { yt, debut } ; sinon null ----------
// (le même calcul que le bot, lib/clips-rang.js, qui vérifie encore)
export function lireLienYouTube(lien) {
  const s = String(lien || "").trim().slice(0, 300);
  if (!s) return null;
  let u = null;
  try { u = new URL(/^https?:\/\//i.test(s) ? s : `https://${s}`); } catch { return null; }
  const hote = u.hostname.toLowerCase().replace(/^(www|m|music)\./, "");
  let yt = "";
  if (hote === "youtu.be") yt = u.pathname.slice(1).split("/")[0];
  else if (hote === "youtube.com" || hote === "youtube-nocookie.com") {
    if (u.pathname === "/watch") yt = u.searchParams.get("v") || "";
    else yt = u.pathname.match(/^\/(?:shorts|embed|live|v)\/([^/?#]+)/)?.[1] || "";
  }
  if (!/^[A-Za-z0-9_-]{11}$/.test(yt)) return null;
  const t = String(u.searchParams.get("t") || u.searchParams.get("start") || "").trim();
  const m = t.match(/^(?:(\d{1,2})h)?(?:(\d{1,3})m)?(?:(\d{1,5})s)?$/);
  const debut = /^\d{1,6}$/.test(t) ? Number(t) : m && t ? (Number(m[1]) || 0) * 3600 + (Number(m[2]) || 0) * 60 + (Number(m[3]) || 0) : 0;
  return { yt, debut: Math.min(36_000, debut) };
}
