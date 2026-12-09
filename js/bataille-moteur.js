// L'ÎLE SANS RETOUR, EN DIRECT : le moteur de la bataille du chat. Le même fichier tourne dans le bot
// (lib/bataille-moteur.js, qui décide de tout pendant un live) et sur le site (js/bataille-moteur.js : la partie d'essai,
// sans réseau). Il ne touche ni au réseau ni à l'écran.
//   • l'île : la même que sur le site (hauteur(x, z)) ; la marée monte à heure fixe, puis la tempête finit la partie
//   • chaque pirate fonce sur le plus proche et frappe ; sa jauge se remplit ; « !attaque » lance le pouvoir de son fruit
//     (sa spéciale), l'ultime pour les mangeurs de niveau Maître ou plus ; qui ne tape rien lance sa base, plus tard
//   • les fruits : un pouvoir chacun (une zone, une charge, un gel, un vol de vie…), et leur famille compte (un Logia
//     laisse passer des coups à travers lui, un Zoan encaisse) ; les techniques : des petits plus (sabres, Haki, cyborg…)
//   • les coffres et les tonneaux de rhum tombent de temps en temps ; la mer fait mal (deux fois plus aux mangeurs de
//     fruit, qui ne savent plus nager) ; la lave du cratère aussi
//   • le dernier debout gagne
// 20 pas par seconde ; le bot envoie un instantané (petit, en binaire) tous les 2 pas, et les événements à part.
// Le hasard vient d'une graine : une même graine, les mêmes pirates et les mêmes « !attaque » donnent la même bataille.

export const BAT = {
  version: 1, // le site et le bot doivent avoir le même moteur : sinon le site demande de recharger la page
  pas: 0.05, // secondes par pas (20 par seconde)
  envoi: 2, // un instantané tous les 2 pas
  places: 50, // pirates par bataille, au plus
  pv: 420,
  vitesse: 6.4, // unités par seconde
  rayon: 1.2, // un pirate : on se pousse en dessous de 2 rayons
  portee: 3.5, // un coup au corps à corps (de centre à centre)
  coup: { min: 6, max: 10, cd: [0.9, 1.25], crit: 0.12, critX: 1.7, recul: 5 },
  jauge: { parSeconde: 1 / 15, donne: 0.025, recu: 0.03, auto: 22 }, // auto : la base part seule après 22 s de jauge pleine
  // la marée : les niveaux de l'île du site (0 au départ), à ces secondes du combat ; puis la mer monte encore, doucement
  maree: { temps: [35, 65, 95, 125], niveaux: [0, 1.6, 3.6, 6.2, 9.5], montee: 6, annonce: 5, apres: 140, vitesseApres: 0.05, max: 15 },
  mer: { degats: 12, fruit: 2, karate: 0.35 }, // par seconde dans l'eau (fois 2 pour un mangeur, fois 0,35 au karaté)
  lave: { rayon: 3.4, degats: 40 },
  tempete: { debut: 170, degats: 4, plus: 2, chaque: 10 }, // la tempête : tout le monde perd des PV, de plus en plus
  objets: { premier: 18, chaque: 24, duree: 22, prise: 2.6, rhum: 75, bouclier: 50 },
  souvenir: 5, // s : celui qui t'a frappé il y a moins de 5 s t'a mis K.O. (sinon : la mer, la lave, la tempête)
};

// ---------- l'île (la même que celle du site : js/battle-3d.js) ----------
export const R = 44;
export const VOLCAN = { x: 7, z: -9, r: 19, h: 31 };
function hash(x, y) { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); }
function bruit(x, y) {
  const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  const a = hash(xi, yi), b = hash(xi + 1, yi), c = hash(xi, yi + 1), d = hash(xi + 1, yi + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
function fbm(x, y, o = 5) { let s = 0, a = 0.5, f = 1; for (let i = 0; i < o; i++) { s += a * bruit(x * f, y * f); f *= 2.03; a *= 0.5; } return s; }
const lisse01 = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
export function hauteur(x, z) {
  const ang = Math.atan2(z, x);
  const bord = 1 + 0.42 * (fbm(Math.cos(ang) * 1.6 + 5, Math.sin(ang) * 1.6 + 5, 4) - 0.5);
  const dd = Math.hypot(x, z) / R / bord;
  let h = (1 - dd * dd) * 8 - 1.4;
  h += (fbm(x * 0.07 + 3, z * 0.07 + 7, 5) - 0.42) * 8 * Math.max(0, 1 - dd);
  const dv = Math.hypot(x - VOLCAN.x, z - VOLCAN.z) / VOLCAN.r;
  if (dv < 1) {
    h += Math.min(Math.pow(1 - dv, 1.7) * VOLCAN.h, 16 + 130 * dv * dv) * (0.85 + 0.3 * fbm(x * 0.2, z * 0.2, 3));
    const av = Math.atan2(z - VOLCAN.z, x - VOLCAN.x);
    const flanc = lisse01(0.2, 0.32, dv) * lisse01(1.0, 0.55, dv);
    h += flanc * (Math.cos(av * 11 + 4 * fbm(x * 0.06 + 9, z * 0.06 + 4, 2)) * 1.5 + (fbm(x * 0.55 + 2, z * 0.55 + 8, 3) - 0.5) * 2);
  }
  if (dd > 1) h = Math.min(h, -1.5 - (dd - 1) * 26);
  return h;
}
// la hauteur, lue dans une grille faite une fois (la vraie fonction est lente pour 50 pirates × 20 pas par seconde)
const GRILLE = { min: -64, pas: 0.5, n: 257 };
let grille = null;
export function sol(x, z) {
  if (!grille) {
    grille = new Float32Array(GRILLE.n * GRILLE.n);
    for (let j = 0; j < GRILLE.n; j++) for (let i = 0; i < GRILLE.n; i++) grille[j * GRILLE.n + i] = hauteur(GRILLE.min + i * GRILLE.pas, GRILLE.min + j * GRILLE.pas);
  }
  const fx = (x - GRILLE.min) / GRILLE.pas, fz = (z - GRILLE.min) / GRILLE.pas;
  if (fx < 0 || fz < 0 || fx >= GRILLE.n - 1 || fz >= GRILLE.n - 1) return -30;
  const i = Math.floor(fx), j = Math.floor(fz), u = fx - i, v = fz - j;
  const a = grille[j * GRILLE.n + i], b = grille[j * GRILLE.n + i + 1], c = grille[(j + 1) * GRILLE.n + i], d = grille[(j + 1) * GRILLE.n + i + 1];
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
// la mer à cette seconde du combat (avant le départ : 0)
export function niveauMer(t) {
  const M = BAT.maree;
  let n = 0;
  for (let k = 0; k < M.temps.length; k++) {
    const u = (t - M.temps[k]) / M.montee;
    if (u <= 0) break;
    n = M.niveaux[k] + (M.niveaux[k + 1] - M.niveaux[k]) * (u >= 1 ? 1 : u * u * (3 - 2 * u));
  }
  if (t > M.apres) n = Math.min(M.max, Math.max(n, M.niveaux[M.niveaux.length - 1] + (t - M.apres) * M.vitesseApres));
  return n;
}
const dansLave = (x, z) => Math.hypot(x - VOLCAN.x, z - VOLCAN.z) < BAT.lave.rayon;

// ---------- les fruits du démon : leur famille, leur rareté (pour le tirage), leur pouvoir ----------
// t : la sorte de pouvoir (zone autour de lui, cible, ligne, charge, pluie sur les plus proches, aspire, controle,
// vol de vie, soin, armure, esquive, projette, echange) ; d : les dégâts ; r : le rayon ; L, w : la longueur et la
// largeur d'une ligne ; n : combien de cibles ; eff/duree : l'effet posé (gel, sommeil, colle, paralyse, charme, lent,
// brule, poison, faible) ; k : le recul ; soin : la part des PV rendue ; vole : la part des dégâts reprise en PV
export const FRUITS = {
  feu: ["Logia", "legendaire", { t: "ligne", L: 16, w: 5, d: 26, eff: "brule", duree: 3 }],
  foudre: ["Logia", "legendaire", { t: "pluie", n: 3, r: 24, d: 24, eff: "paralyse", duree: 1 }],
  explosion: ["Paramecia", "rare", { t: "cible", d: 30, r: 6, k: 14 }],
  caoutchouc: ["Paramecia", "mythique", { t: "armure", duree: 4, red: 0.5, renvoi: 0.6 }],
  tenebres: ["Logia", "mythique", { t: "aspire", r: 14, d: 22, eff: "lent", duree: 2 }],
  seisme: ["Paramecia", "mythique", { t: "zone", r: 12, d: 26, k: 22 }],
  glace: ["Logia", "legendaire", { t: "controle", r: 11, d: 10, eff: "gel", duree: 2.5 }],
  magma: ["Logia", "legendaire", { t: "ligne", L: 14, w: 5, d: 30, eff: "brule", duree: 3 }],
  lumiere: ["Logia", "legendaire", { t: "esquive", duree: 3.5, vite: 1.5 }],
  operation: ["Paramecia", "mythique", { t: "echange", d: 16 }],
  sable: ["Logia", "legendaire", { t: "zone", r: 10, d: 16, vole: 0.5, eff: "lent", duree: 2 }],
  resurrection: ["Paramecia", "epique", { t: "soin", soin: 0.1, revie: 0.22 }],
  fil: ["Paramecia", "legendaire", { t: "cible", d: 18, eff: "colle", duree: 2.5 }],
  eclosion: ["Paramecia", "epique", { t: "cible", d: 14, r: 5, eff: "colle", duree: 3 }],
  decoupage: ["Paramecia", "rare", { t: "zone", r: 9, d: 24, k: 8 }],
  phenix: ["Zoan mythique", "legendaire", { t: "soin", soin: 0.1, r: 8, d: 14 }],
  mochi: ["Paramecia", "legendaire", { t: "zone", r: 10, d: 12, eff: "colle", duree: 3 }],
  fumee: ["Logia", "epique", { t: "controle", r: 10, d: 8, eff: "paralyse", duree: 1.8 }],
  ombre: ["Paramecia", "epique", { t: "vol", d: 22, vole: 0.6, eff: "lent", duree: 3 }],
  imitation: ["Paramecia", "rare", { t: "cible", d: 26, crit: true }],
  poids: ["Paramecia", "commun", { t: "esquive", duree: 3, vite: 1.2 }],
  dragon: ["Zoan mythique", "mythique", { t: "ligne", L: 20, w: 7, d: 28, eff: "brule", duree: 2 }],
  amour: ["Paramecia", "legendaire", { t: "controle", r: 10, d: 8, eff: "gel", duree: 2.5 }],
  fantome: ["Paramecia", "epique", { t: "controle", r: 12, d: 6, eff: "charme", duree: 2.5 }],
  leopard: ["Zoan", "epique", { t: "charge", dist: 16, d: 30, k: 10 }],
  bulles: ["Paramecia", "rare", { t: "cible", d: 14, r: 5, eff: "faible", duree: 4 }],
  glissant: ["Paramecia", "commun", { t: "esquive", duree: 3, vite: 1.3 }],
  chant: ["Paramecia", "mythique", { t: "controle", r: 13, d: 4, eff: "sommeil", duree: 3 }],
  repulsion: ["Paramecia", "legendaire", { t: "projette", d: 14, force: 34 }],
  magnetisme: ["Paramecia", "epique", { t: "aspire", r: 14, d: 18 }],
  girafe: ["Zoan", "rare", { t: "cible", d: 26, portee: 12, k: 12 }],
  cire: ["Paramecia", "rare", { t: "armure", duree: 6, red: 0.6 }],
  glouton: ["Paramecia", "commun", { t: "vol", d: 20, vole: 0.8 }],
  loup: ["Zoan mythique", "legendaire", { t: "armure", duree: 5, red: 0.5, r: 8, d: 10, eff: "lent", effDuree: 2 }],
  jouet: ["Paramecia", "epique", { t: "cible", d: 10, eff: "gel", duree: 3 }],
  serpent: ["Zoan mythique", "epique", { t: "soin", soin: 0.08, revie: 0.2 }],
  lame: ["Paramecia", "rare", { t: "armure", duree: 5, red: 0.5, renvoi: 0.3 }],
  axolotl: ["Zoan", "rare", { t: "soin", soin: 0.14 }],
  pinceau: ["Paramecia", "commun", { t: "esquive", duree: 3.5, vite: 1 }],
  or: ["Paramecia", "epique", { t: "armure", duree: 8, bouclier: 2 }],
  vampire: ["Zoan mythique", "epique", { t: "vol", d: 24, vole: 0.8 }],
  humain: ["Zoan", "rare", { t: "pluie", n: 2, r: 20, d: 18 }],
  papier: ["Logia", "rare", { t: "soin", soin: 0.1, purge: true, esquive: 1.5 }],
  couture: ["Paramecia", "commun", { t: "cible", d: 16, eff: "colle", duree: 3.5 }],
  bison: ["Zoan", "commun", { t: "charge", dist: 18, d: 28, k: 16 }],
  assemblage: ["Paramecia", "epique", { t: "armure", duree: 6, red: 0.55 }],
  nue: ["Zoan mythique", "epique", { t: "esquive", duree: 3, vite: 1.6 }],
  ame: ["Paramecia", "rare", { t: "zone", r: 9, d: 18, soin: 0.08 }],
  clone: ["Paramecia", "commun", { t: "pluie", n: 3, r: 12, d: 14 }],
  vision: ["Paramecia", "commun", { t: "controle", r: 10, d: 6, eff: "charme", duree: 2.5 }],
};
export const ID_FRUITS = Object.keys(FRUITS);
// « le fruit du Feu », « de la Foudre »… (pour l'écran)
export const FRUIT_DE = { feu: "du Feu", foudre: "de la Foudre", explosion: "de l'Explosion", caoutchouc: "du Caoutchouc", tenebres: "des Ténèbres", seisme: "du Séisme", glace: "de la Glace", magma: "du Magma", lumiere: "de la Lumière", operation: "de l'Opération", sable: "du Sable", resurrection: "de la Résurrection", fil: "du Fil", eclosion: "de l'Éclosion", decoupage: "du Découpage", phenix: "du Phénix", mochi: "du Mochi", fumee: "de la Fumée", ombre: "des Ombres", imitation: "de l'Imitation", poids: "du Poids", dragon: "du Dragon azur", amour: "de l'Amour", fantome: "des Fantômes", leopard: "du Léopard", bulles: "des Bulles", glissant: "du Glissant", chant: "du Chant", repulsion: "de la Répulsion", magnetisme: "du Magnétisme", girafe: "de la Girafe", cire: "de la Cire", glouton: "du Glouton", loup: "du Loup gardien", jouet: "du Jouet", serpent: "du Serpent à huit têtes", lame: "de la Lame", axolotl: "de l'Axolotl", pinceau: "du Pinceau", or: "de l'Or", vampire: "du Vampire", humain: "de l'Humain", papier: "du Papier", couture: "de la Couture", bison: "du Bison", assemblage: "de l'Assemblage", nue: "du Nue", ame: "de l'Âme", clone: "du Clone", vision: "de la Vision" };
// leur nom court (« Feu »)
export const NOMS_FRUITS = { feu: "Feu", foudre: "Foudre", explosion: "Explosion", caoutchouc: "Caoutchouc", tenebres: "Ténèbres", seisme: "Séisme", glace: "Glace", magma: "Magma", lumiere: "Lumière", operation: "Opération", sable: "Sable", resurrection: "Résurrection", fil: "Fil", eclosion: "Éclosion", decoupage: "Découpage", phenix: "Phénix", mochi: "Mochi", fumee: "Fumée", ombre: "Ombres", imitation: "Imitation", poids: "Poids", dragon: "Dragon azur", amour: "Amour", fantome: "Fantômes", leopard: "Léopard", bulles: "Bulles", glissant: "Glissant", chant: "Chant", repulsion: "Répulsion", magnetisme: "Magnétisme", girafe: "Girafe", cire: "Cire", glouton: "Glouton", loup: "Loup gardien", jouet: "Jouet", serpent: "Serpent à huit têtes", lame: "Lame", axolotl: "Axolotl", pinceau: "Pinceau", or: "Or", vampire: "Vampire", humain: "Humain", papier: "Papier", couture: "Couture", bison: "Bison", assemblage: "Assemblage", nue: "Nue", ame: "Âme", clone: "Clone", vision: "Vision" };
// l'effet que laisse chaque fruit sur sa base et son ultime (s'il en a un)
const EFFET_FRUIT = { feu: "brule", magma: "brule", dragon: "brule", phenix: "brule", glace: "gel", loup: "lent", foudre: "paralyse", fumee: "paralyse", chant: "sommeil", mochi: "colle", fil: "colle", couture: "colle", eclosion: "colle", amour: "gel", jouet: "gel", fantome: "charme", vision: "charme", serpent: "poison", axolotl: "poison", bulles: "faible", tenebres: "lent", sable: "lent", ombre: "lent" };
const DUREE_EFFET = { brule: 3, gel: 1.6, lent: 2, paralyse: 0.8, sommeil: 2, colle: 2, charme: 1.8, poison: 4, faible: 3 };
// ce que fait chaque famille : un Logia laisse passer des coups à travers lui ; un Zoan encaisse ; un mythique se soigne
const FAMILLE = {
  Logia: { intangible: 0.25 },
  Paramecia: { special: 1.1 },
  Zoan: { pv: 1.12, vitesse: 1.05 },
  "Zoan mythique": { pv: 1.1, regen: 0.2 },
};
// la jauge des pouvoirs qui protègent (soin, armure, esquive) se remplit moins vite que celle des pouvoirs qui frappent
const RECHARGE = { soin: 0.5, armure: 0.8, esquive: 0.8 };
// la force de chaque fruit (1 : tel quel) : réglée sur des milliers de batailles simulées, pour que chacun ait sa chance
// et qu'un fruit rare soit un peu plus fort qu'un commun (environ ×0,85 pour un commun, ×1,3 pour un mythique)
export const FORCE = {
  feu: 0.65, foudre: 0.9, explosion: 1.47, caoutchouc: 1.66, tenebres: 1.11, seisme: 2.08, glace: 0.89, magma: 0.58,
  lumiere: 0.7, operation: 2.2, sable: 0.56, resurrection: 0.59, fil: 2.2, eclosion: 2.2, decoupage: 1.37,
  phenix: 0.53, mochi: 2.2, fumee: 0.97, ombre: 0.96, imitation: 1.53, poids: 1.02, dragon: 1, amour: 2.2,
  fantome: 2.2, leopard: 1.54, bulles: 1.62, glissant: 1.07, chant: 2.2, repulsion: 2.11, magnetisme: 2.03,
  girafe: 1, cire: 0.98, glouton: 0.8, loup: 0.92, jouet: 1.77, serpent: 0.45, lame: 1.18, axolotl: 0.46,
  pinceau: 0.98, or: 2.2, vampire: 0.59, humain: 1, papier: 0.45, couture: 2.17, bison: 0.98, assemblage: 1.22,
  nue: 0.79, ame: 0.64, clone: 2.14, vision: 1.59,
};
const RARETE_POIDS = { commun: 5, rare: 4, epique: 3, legendaire: 2, mythique: 1 };
// le niveau de maîtrise (1 Novice … 5 Éveillé) : la force de ses pouvoirs ; l'ultime à partir de Maître (4)
const NIVEAU_X = [0.88, 1, 1.1, 1.2, 1.3];
export const NIVEAU_ULTIME = 4;

// ---------- les techniques : des petits plus, qui grandissent avec le niveau ----------
export const TECHS = {
  observation: { esquive: 0.12 },
  armement: { degats: 1.15, percant: true },
  rokushiki: { vitesse: 1.12, tekkai: 12 }, // le Tekkai bloque un coup toutes les 12 s
  sabres: { portee: 1, degats: 1.1 },
  jambe: { recul: 2, degats: 1.06 },
  karate: { mer: true, percant: true },
  cyborg: { encaisse: 0.85 },
  rumble: { special: 1.2 },
  electro: { paralyse: 0.15 },
  tir: { distance: 9 }, // il frappe de loin
  clima: { eclair: true }, // sa spéciale fait aussi tomber un éclair sur quelqu'un d'autre
  okama: { esquive: 0.1, riposte: true },
};
export const ID_TECHS = Object.keys(TECHS);
export const NOMS_TECHS = { observation: "Haki de l'observation", armement: "Haki de l'armement", rokushiki: "Rokushiki", sabres: "Sabres", jambe: "Jambe noire", karate: "Karaté des hommes-poissons", cyborg: "Cyborg", rumble: "Rumble Ball", electro: "Électro", tir: "Tir d'élite", clima: "Clima-Tact", okama: "Okama Kenpo" };
const forceTech = (niv) => 0.7 + 0.15 * Math.max(1, Math.min(5, niv || 2)); // niveau 2 : ×1

// les noms inventés des pirates qui complètent une bataille (les PNJ) et des essais
export const NOMS_PNJ = ["Mousse Corail", "Vieux Hareng", "Capitaine Brume", "Écume-Vive", "La Sardine", "Matelot Plume", "Rame-Molle", "Grand Mât", "Pied-Marin", "Bosco Tempête", "Œil-de-Phare", "Coquille", "Marée Haute", "Bras-de-Fer", "Petite Ancre", "Vent-Debout", "Goéland", "Barbe-Sel", "Hublot", "Cap-au-Nord", "Lame-de-Fond", "Pétoncle", "Vigie", "Boussole", "Tonnerre", "Crabe-Rouge", "Mille-Sabords", "Patte-de-Bois", "Requin-Doux", "Rhum-Ambré", "Calamar", "Pavillon", "Sabre-Clair", "Corsaire Nox", "Dent-de-Scie", "Haute-Vague", "Brise-Lame", "Perle Noire", "Albatros", "Fanal"];

// ---------- le hasard (une graine) ----------
function alea(e) {
  e.g = (e.g + 0x6d2b79f5) >>> 0;
  let t = e.g;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
const entre = (e, a, b) => a + (b - a) * alea(e);
const S = (s) => Math.round(s / BAT.pas); // des secondes en pas

// ---------- une bataille ----------
// joueurs : [{ nom, fruit, nivF, tech, nivT, rois, pnj, membre }] (sans fruit : tiré au sort parmi ceux qui restent)
export function nouvelleBataille({ graine = 1, joueurs = [] } = {}) {
  const e = { v: BAT.version, g: graine >>> 0 || 1, tick: 0, t: 0, phase: "attente", depart: 0, niveau: 0, pirates: [], objets: [], idObjet: 0, prochainObjet: 0, maree: 0, tempete: 0, fin: null, ev: [] };
  for (const j of joueurs) ajouter(e, j);
  return e;
}
// les fruits pas encore pris dans cette bataille (un seul exemplaire de chaque), tirés selon leur rareté
function tirerFruit(e, sauf = "") {
  const pris = new Set(e.pirates.map((p) => p.fruit));
  if (sauf) pris.add(sauf);
  const libres = ID_FRUITS.filter((f) => !pris.has(f));
  if (!libres.length) return ID_FRUITS[Math.floor(alea(e) * ID_FRUITS.length)];
  let total = 0;
  for (const f of libres) total += RARETE_POIDS[FRUITS[f][1]] || 1;
  let x = alea(e) * total;
  for (const f of libres) { x -= RARETE_POIDS[FRUITS[f][1]] || 1; if (x <= 0) return f; }
  return libres[libres.length - 1];
}
// une place sur l'île : sur la terre, hors du cratère, la plus loin possible des autres (le meilleur de 14 essais)
function placeLibre(e, minH = 1.4, maxH = 17) {
  let meilleur = null, loin = -1;
  for (let essai = 0; essai < 60 && (essai < 14 || !meilleur); essai++) {
    const a = alea(e) * Math.PI * 2, d = Math.sqrt(alea(e)) * 40;
    const x = Math.cos(a) * d, z = Math.sin(a) * d, h = sol(x, z);
    if (h < minH || h > maxH || dansLave(x, z)) continue;
    let pres = 1e9;
    for (const p of e.pirates) if (p.etat !== "ko") pres = Math.min(pres, Math.hypot(p.x - x, p.z - z));
    if (pres > loin) { loin = pres; meilleur = { x, z }; }
  }
  return meilleur || { x: 0, z: 0 };
}
// (un pirate change de fruit avant le départ : sa famille et ses PV suivent)
function changerFruit(p, fruit) {
  p.fruit = fruit;
  p.famille = FRUITS[fruit][0];
  p.pvMax = p.pv = Math.round(BAT.pv * ((FAMILLE[p.famille] || {}).pv || 1) * (1 + 0.04 * (p.nivF - 2)));
}
export function ajouter(e, j) {
  if (e.pirates.length >= BAT.places || e.phase !== "attente") return null;
  // son vrai fruit (un membre) : s'il a déjà été tiré au sort pour un autre, cet autre en reçoit un nouveau
  let fruit = "";
  if (FRUITS[j.fruit]) {
    const deja = e.pirates.find((p) => p.fruit === j.fruit);
    if (!deja) fruit = j.fruit;
    else if (j.membre && !deja.membre) { fruit = j.fruit; changerFruit(deja, tirerFruit(e, j.fruit)); }
  }
  if (!fruit) fruit = tirerFruit(e);
  const tech = TECHS[j.tech] ? j.tech : ID_TECHS[Math.floor(alea(e) * ID_TECHS.length)];
  const [famille] = FRUITS[fruit];
  const F = FAMILLE[famille] || {};
  const nivF = Math.max(1, Math.min(5, Math.round(j.nivF) || 2));
  // (le niveau de son fruit : un peu plus de PV, un peu plus fort au corps à corps, des pouvoirs bien plus forts)
  const pvMax = Math.round(BAT.pv * (F.pv || 1) * (1 + 0.04 * (nivF - 2)));
  const { x, z } = placeLibre(e);
  const p = {
    i: e.pirates.length, nom: String(j.nom || "Pirate").slice(0, 25), fruit, nivF,
    tech, nivT: Math.max(1, Math.min(5, Math.round(j.nivT) || 2)), rois: Boolean(j.rois), pnj: Boolean(j.pnj), membre: Boolean(j.membre),
    famille, x, z, vx: 0, vz: 0, fx: -x, fz: -z, pv: pvMax, pvMax, etat: "debout", cible: -1, cd: 0, jauge: 0, pleine: 0, demande: false,
    kos: 0, degats: 0, dernier: -1, dernierT: -1e9, ko: 0, tueur: -1, cause: "", ultis: 0, speciales: 0, tekkai: 0, revie: null,
    eff: {}, // l'effet : sa fin (en pas) ; armure : { fin, red, renvoi, bouclier } ; esquive : { fin, vite }
  };
  const l = Math.hypot(p.fx, p.fz) || 1;
  p.fx /= l; p.fz /= l;
  e.pirates.push(p);
  e.ev.push({ t: "arrive", i: p.i });
  return p;
}
export function demarrer(e) {
  if (e.phase !== "attente") return;
  e.phase = "combat";
  e.depart = e.tick;
  e.prochainObjet = S(BAT.objets.premier);
  // le Haki des rois : au départ, les pirates les plus faibles autour de lui s'évanouissent
  for (const p of e.pirates) {
    if (!p.rois) continue;
    const proches = e.pirates.filter((q) => q !== p && q.etat === "debout" && dist(p, q) < 16 && q.nivF + q.nivT < p.nivF + p.nivT + 2).sort((a, b) => dist(p, a) - dist(p, b)).slice(0, 3);
    for (const q of proches) poser(e, q, "paralyse", 2.2);
    e.ev.push({ t: "rois", i: p.i, c: proches.map((q) => q.i) });
  }
  e.ev.push({ t: "go" });
}

const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const debout = (p) => p.etat === "debout";
const actif = (e, p, nom) => (p.eff[nom] ? (typeof p.eff[nom] === "object" ? p.eff[nom].fin : p.eff[nom]) > e.tick : false);
const bloque = (e, p) => actif(e, p, "gel") || actif(e, p, "sommeil") || actif(e, p, "paralyse");
function poser(e, p, nom, duree) {
  if (!debout(p) || !nom) return;
  if (actif(e, p, "esquive") && nom !== "lent") return;
  const fin = e.tick + S(duree);
  if (!(p.eff[nom] > fin)) p.eff[nom] = fin;
}

// ---------- les coups ----------
// a : qui frappe (-1 : la mer, la lave, la tempête) ; o : { special, percant, cause, crit, sansRenvoi }
// Rend les dégâts vraiment faits (0 : esquivé, à travers lui, bloqué) et pousse l'événement du coup si o.ev
function infliger(e, a, b, d, o = {}) {
  if (!debout(b) || d <= 0) return 0;
  const A = a >= 0 ? e.pirates[a] : null;
  const TB = TECHS[b.tech] || {}, kb = forceTech(b.nivT);
  let manque = "";
  if (A && !o.sansEsquive) {
    if (actif(e, b, "esquive")) manque = "esquive";
    else if (!o.special && (TB.esquive || 0) * kb > alea(e)) manque = "esquive";
    else if (!o.special && b.famille === "Logia" && !(TECHS[A.tech] || {}).percant && FAMILLE.Logia.intangible > alea(e)) manque = "intangible";
    else if (TB.tekkai && e.tick >= b.tekkai && !o.special) { b.tekkai = e.tick + S(TB.tekkai / kb); manque = "tekkai"; }
  }
  const armure = actif(e, b, "armure") ? b.eff.armure : null;
  if (!manque && armure?.bouclier > 0) { armure.bouclier -= 1; manque = "bouclier"; }
  if (manque) {
    if (o.ev !== false && A) e.ev.push({ t: "rate", a, b: b.i, m: manque });
    // la riposte de l'Okama Kenpo
    if (A && TB.riposte && manque === "esquive" && alea(e) < 0.5) infliger(e, b.i, A, 6 * kb, { cause: "riposte", sansEsquive: true });
    return 0;
  }
  if (b.eff.bouclierRhum > 0) {
    const pris = Math.min(b.eff.bouclierRhum, d);
    b.eff.bouclierRhum -= pris;
    d -= pris;
    if (d <= 0) return 0;
  }
  if (armure) d *= 1 - (armure.red || 0);
  if (TB.encaisse) d *= TB.encaisse;
  if (A && actif(e, A, "faible")) d *= 0.6;
  d = Math.max(1, Math.round(d));
  // le sommeil s'arrête au premier coup
  if (actif(e, b, "sommeil")) b.eff.sommeil = 0;
  b.pv -= d;
  if (A) {
    A.degats += d;
    A.jauge = Math.min(1, A.jauge + BAT.jauge.donne);
    b.dernier = a;
    b.dernierT = e.tick;
    // le renvoi (le caoutchouc, la lame) : une part du coup repart sur celui qui frappe (pas de renvoi d'un renvoi)
    if (armure?.renvoi && !o.sansRenvoi && !o.special) infliger(e, b.i, A, d * armure.renvoi, { cause: "renvoi", sansRenvoi: true, sansEsquive: true });
  }
  b.jauge = Math.min(1, b.jauge + BAT.jauge.recu);
  if (o.ev !== false && A && !o.special) e.ev.push({ t: "coup", a, b: b.i, d, c: o.crit ? 1 : 0 });
  if (b.pv <= 0) tomber(e, b, A ? a : -1, o.cause || "coup");
  return d;
}
// K.O. (sauf si un pouvoir le relève)
function tomber(e, b, a, cause) {
  if (!debout(b)) return;
  if (b.revie && b.revie.fin > e.tick) {
    b.pv = Math.max(1, Math.round(b.pvMax * b.revie.pv));
    b.revie = null;
    b.revenu = true;
    b.eff = {};
    e.ev.push({ t: "revie", i: b.i });
    return;
  }
  b.pv = 0;
  b.etat = "ko";
  b.ko = e.tick;
  // le dernier qui l'a frappé (il y a moins de 5 s) l'a mis K.O. ; sinon c'est la mer, la lave ou la tempête
  const tueur = a >= 0 ? a : e.tick - b.dernierT < S(BAT.souvenir) ? b.dernier : -1;
  b.tueur = tueur;
  b.cause = cause;
  if (tueur >= 0 && e.pirates[tueur]) e.pirates[tueur].kos += 1;
  b.vx = b.vz = 0;
  e.ev.push({ t: "ko", a: tueur, b: b.i, cause: b.cause });
}

// ---------- les pouvoirs : la base (0), la spéciale (1), l'ultime (2) ----------
// la direction de a vers b (unitaire)
function vers(a, b) {
  const dx = b.x - a.x, dz = b.z - a.z, l = Math.hypot(dx, dz) || 1;
  return { x: dx / l, z: dz / l, l };
}
function pousser(p, dx, dz, force) {
  if (!debout(p)) return;
  const l = Math.hypot(dx, dz) || 1;
  p.vx += (dx / l) * force;
  p.vz += (dz / l) * force;
}
const ennemis = (e, p) => e.pirates.filter((q) => q !== p && debout(q));
function lancer(e, p, rang) {
  const cible = p.cible >= 0 ? e.pirates[p.cible] : null;
  const F = FRUITS[p.fruit];
  const famille = FAMILLE[p.famille] || {};
  const T = TECHS[p.tech] || {};
  const force = FORCE[p.fruit] || 1;
  const mult = NIVEAU_X[p.nivF - 1] * (famille.special || 1) * (T.special ? 1 + (T.special - 1) * forceTech(p.nivT) : 1) * force;
  const duree = (x) => x * Math.sqrt(force); // (les effets durent un peu plus pour un fruit plus fort)
  const eff = EFFET_FRUIT[p.fruit];
  const touches = [];
  const frapper = (q, d, o = {}) => {
    const fait = infliger(e, p.i, q, d * mult, { special: true, cause: rang === 2 ? "ultime" : "special", ...o, ev: false });
    touches.push([q.i, fait]);
    return fait;
  };
  // (l'événement part avant les K.O. qu'il provoque : l'écran joue l'attaque, puis la chute)
  const ev = { t: "spe", a: p.i, b: cible ? cible.i : -1, f: p.fruit, r: rang, c: touches };
  e.ev.push(ev);
  p.jauge = 0;
  p.pleine = 0;
  p.demande = false;
  if (rang === 2) {
    // l'ultime : une grande zone autour de lui (centrée sur sa cible si elle est proche), l'effet de son fruit en plus
    p.ultis += 1;
    const centre = cible && dist(p, cible) < 10 ? cible : p;
    ev.x = centre.x; ev.z = centre.z;
    for (const q of ennemis(e, p)) {
      const d = dist(centre, q);
      if (d > 16) continue;
      frapper(q, 46 * (1 - (d / 16) * 0.4));
      if (eff) poser(e, q, eff, DUREE_EFFET[eff] * 1.3);
      const v = vers(centre, q);
      pousser(q, v.x, v.z, 14);
    }
  } else if (rang === 0) {
    // la base : un coup de son pouvoir sur sa cible
    if (cible && dist(p, cible) < 9) {
      frapper(cible, 18);
      if (eff) poser(e, cible, eff, DUREE_EFFET[eff] * 0.6);
      const v = vers(p, cible);
      pousser(cible, v.x, v.z, 8);
    }
  } else {
    p.speciales += 1;
    const S1 = F[2];
    const pres = (r) => ennemis(e, p).filter((q) => dist(p, q) <= r);
    switch (S1.t) {
      case "zone": {
        for (const q of pres(S1.r)) {
          const fait = frapper(q, S1.d);
          if (S1.eff) poser(e, q, S1.eff, duree(S1.duree));
          if (S1.k) { const v = vers(p, q); pousser(q, v.x, v.z, S1.k); }
          if (S1.vole) p.pv = Math.min(p.pvMax, p.pv + fait * S1.vole);
        }
        if (S1.soin) p.pv = Math.min(p.pvMax, p.pv + p.pvMax * S1.soin * force);
        break;
      }
      case "cible": {
        if (!cible) break;
        if (dist(p, cible) > (S1.portee || 10)) break;
        frapper(cible, S1.d, { crit: S1.crit });
        if (S1.eff) poser(e, cible, S1.eff, duree(S1.duree));
        if (S1.k) { const v = vers(p, cible); pousser(cible, v.x, v.z, S1.k); }
        if (S1.r) for (const q of ennemis(e, p)) if (q !== cible && dist(cible, q) <= S1.r) { frapper(q, S1.d * 0.5); if (S1.eff) poser(e, q, S1.eff, duree(S1.duree) * 0.6); const v = vers(cible, q); pousser(q, v.x, v.z, (S1.k || 6) * 0.6); }
        break;
      }
      case "ligne": {
        const v = cible ? vers(p, cible) : { x: p.fx, z: p.fz };
        ev.dx = v.x; ev.dz = v.z;
        for (const q of ennemis(e, p)) {
          const rx = q.x - p.x, rz = q.z - p.z;
          const long = rx * v.x + rz * v.z, large = Math.abs(rx * v.z - rz * v.x);
          if (long < -1 || long > S1.L || large > S1.w / 2 + BAT.rayon) continue;
          frapper(q, S1.d);
          if (S1.eff) poser(e, q, S1.eff, duree(S1.duree));
          pousser(q, v.x, v.z, 6);
        }
        break;
      }
      case "charge": {
        if (!cible) break;
        const v = vers(p, cible);
        const bond = Math.min(S1.dist, Math.max(0, v.l - BAT.portee * 0.7));
        ev.de = [p.x, p.z];
        p.x += v.x * bond; p.z += v.z * bond;
        if (dist(p, cible) <= BAT.portee + 1) { frapper(cible, S1.d); pousser(cible, v.x, v.z, S1.k); }
        break;
      }
      case "pluie": {
        const proches = pres(S1.r).sort((a, b) => dist(p, a) - dist(p, b)).slice(0, S1.n);
        for (const q of proches) { frapper(q, S1.d); if (S1.eff) poser(e, q, S1.eff, duree(S1.duree)); }
        break;
      }
      case "aspire": {
        for (const q of pres(S1.r)) {
          const v = vers(q, p);
          // (il arrive près de lui, sans passer dessus)
          const pas = Math.max(0, v.l - BAT.rayon * 2.4) * 0.8;
          q.x += v.x * pas; q.z += v.z * pas;
          frapper(q, S1.d);
          if (S1.eff) poser(e, q, S1.eff, duree(S1.duree));
        }
        break;
      }
      case "controle": {
        for (const q of pres(S1.r)) { frapper(q, S1.d); poser(e, q, S1.eff, duree(S1.duree)); }
        break;
      }
      case "vol": {
        if (!cible || dist(p, cible) > 9) break;
        const fait = frapper(cible, S1.d);
        p.pv = Math.min(p.pvMax, p.pv + fait * S1.vole);
        if (S1.eff) poser(e, cible, S1.eff, duree(S1.duree));
        break;
      }
      case "soin": {
        p.pv = Math.min(p.pvMax, p.pv + p.pvMax * S1.soin * force);
        if (S1.revie && !p.revenu) p.revie = { fin: e.tick + S(20), pv: S1.revie }; // (on ne revient qu'une fois)
        if (S1.purge) for (const k of ["gel", "sommeil", "colle", "paralyse", "charme", "lent", "brule", "poison", "faible"]) delete p.eff[k];
        if (S1.esquive) p.eff.esquive = { fin: e.tick + S(S1.esquive), vite: 1.2 };
        if (S1.r) for (const q of pres(S1.r)) { frapper(q, S1.d); if (eff) poser(e, q, eff, DUREE_EFFET[eff]); }
        ev.soin = 1;
        break;
      }
      case "armure": {
        p.eff.armure = { fin: e.tick + S(S1.duree * force), red: S1.red || 0, renvoi: S1.renvoi || 0, bouclier: S1.bouclier || 0 };
        if (S1.r) for (const q of pres(S1.r)) { frapper(q, S1.d); if (S1.eff) poser(e, q, S1.eff, S1.effDuree || 2); }
        break;
      }
      case "esquive": {
        p.eff.esquive = { fin: e.tick + S(S1.duree * force), vite: S1.vite || 1 };
        break;
      }
      case "projette": {
        if (!cible || dist(p, cible) > 9) break;
        frapper(cible, S1.d);
        const v = vers(p, cible);
        pousser(cible, v.x, v.z, S1.force);
        break;
      }
      case "echange": {
        // l'Opération : la cible se retrouve ailleurs, au bord de l'eau
        if (!cible || dist(p, cible) > 12) break;
        frapper(cible, S1.d);
        ev.de = [cible.x, cible.z];
        const bord = placeBord(e);
        cible.x = bord.x; cible.z = bord.z; cible.vx = cible.vz = 0;
        ev.vers = [cible.x, cible.z];
        break;
      }
    }
    // le Clima-Tact : un éclair tombe aussi sur quelqu'un d'autre
    if (T.eclair) {
      const autres = ennemis(e, p).filter((q) => !touches.some(([i]) => i === q.i) && dist(p, q) < 24);
      if (autres.length) {
        const q = autres[Math.floor(alea(e) * autres.length)];
        touches.push([q.i, infliger(e, p.i, q, 12 * forceTech(p.nivT), { special: true, cause: "special", ev: false })]);
        ev.eclair = q.i;
      }
    }
  }
}
// un pouvoir sert-il à quelque chose maintenant ? (sinon le « !attaque » attend que la cible soit à portée, 6 s au plus)
function utile(e, p, rang) {
  const c = p.cible >= 0 ? e.pirates[p.cible] : null;
  const dc = c && debout(c) ? dist(p, c) : 1e9;
  if (rang === 2) return ennemis(e, p).some((q) => dist(p, q) < 14);
  if (rang === 0) return dc < 9;
  const S1 = FRUITS[p.fruit][2];
  switch (S1.t) {
    case "zone": case "controle": case "aspire": return ennemis(e, p).some((q) => dist(p, q) <= S1.r * 0.85);
    case "pluie": return ennemis(e, p).some((q) => dist(p, q) <= S1.r);
    case "ligne": return dc < S1.L * 0.85;
    case "charge": return dc < S1.dist + BAT.portee;
    case "cible": return dc < (S1.portee || 10) * 0.9;
    case "vol": case "projette": return dc < 8.5;
    case "echange": return dc < 11;
    case "armure": return dc < 8 || (S1.r ? ennemis(e, p).some((q) => dist(p, q) <= S1.r) : false);
    case "soin": return p.pv < p.pvMax * 0.75 || dc < 7;
    default: return true;
  }
}
// une place au bord de l'eau (pour l'Opération) : juste au-dessus de la mer du moment
function placeBord(e) {
  for (let essai = 0; essai < 80; essai++) {
    const a = alea(e) * Math.PI * 2, d = 8 + alea(e) * 34;
    const x = VOLCAN.x * 0.5 + Math.cos(a) * d, z = VOLCAN.z * 0.5 + Math.sin(a) * d, h = sol(x, z);
    if (h > e.niveau + 0.4 && h < e.niveau + 1.6 && !dansLave(x, z)) return { x, z };
  }
  return placeLibre(e, e.niveau + 0.5, 40);
}

// ---------- un pas ----------
// ordres : [{ i, k: "attaque" }] (« !attaque » de ce pirate, déjà vérifié par celui qui appelle)
export function avancer(e, ordres = []) {
  e.tick += 1;
  e.t = e.tick * BAT.pas;
  if (e.phase === "attente") {
    // avant le départ : on attend à sa place, en regardant l'île
    for (const p of e.pirates) { p.vx *= 0.8; p.vz *= 0.8; }
    return sortir(e);
  }
  if (e.phase !== "combat") return sortir(e);
  const tc = (e.tick - e.depart) * BAT.pas; // les secondes du combat
  const M = BAT.maree;
  // la marée : l'annonce 5 s avant, puis la mer monte
  e.niveau = niveauMer(tc);
  for (let k = e.maree; k < M.temps.length; k++) {
    if (tc >= M.temps[k] - M.annonce) { e.ev.push({ t: "maree", n: k + 1, niveau: M.niveaux[k + 1] }); e.maree = k + 1; } else break;
  }
  // la tempête : à la fin, tout le monde perd des PV, de plus en plus
  const T = BAT.tempete;
  if (tc >= T.debut && !e.tempete) { e.tempete = 1; e.ev.push({ t: "tempete" }); }
  const tempete = tc >= T.debut ? (T.degats + Math.floor((tc - T.debut) / T.chaque) * T.plus) * BAT.pas : 0;
  for (const o of ordres) {
    const p = e.pirates[o?.i];
    if (p && debout(p) && o.k === "attaque") p.demande = true;
  }
  const vivants = e.pirates.filter(debout);
  // 1. les effets, la mer, la lave, le soin des mythiques
  for (const p of vivants) {
    const F = FAMILLE[p.famille] || {};
    const h = sol(p.x, p.z);
    if (h < e.niveau - 0.1) {
      const T2 = TECHS[p.tech] || {};
      let d = BAT.mer.degats * BAT.pas * (T2.mer ? BAT.mer.karate : BAT.mer.fruit);
      if (p.fruit === "glace") d = 0; // (la mer gèle sous ses pieds)
      if (d > 0) {
        p.eauD = (p.eauD || 0) + d;
        if (p.eauD >= 1) { const x = Math.floor(p.eauD); p.eauD -= x; p.pv -= x; if (p.pv <= 0) tomber(e, p, -1, "maree"); }
      }
      if (!p.mouille) { p.mouille = true; e.ev.push({ t: "eau", i: p.i }); }
    } else p.mouille = false;
    if (!debout(p)) continue;
    if (dansLave(p.x, p.z)) { p.laveD = (p.laveD || 0) + BAT.lave.degats * BAT.pas; if (p.laveD >= 1) { const x = Math.floor(p.laveD); p.laveD -= x; p.pv -= x; if (p.pv <= 0) { tomber(e, p, -1, "lave"); continue; } } }
    for (const [nom, dps] of [["brule", 7], ["poison", 5]]) {
      if (!actif(e, p, nom)) continue;
      p[`${nom}D`] = (p[`${nom}D`] || 0) + dps * BAT.pas;
      if (p[`${nom}D`] >= 1) { const x = Math.floor(p[`${nom}D`]); p[`${nom}D`] -= x; p.pv -= x; if (p.pv <= 0) { tomber(e, p, -1, nom); break; } }
    }
    if (!debout(p)) continue;
    if (tempete) { p.tempD = (p.tempD || 0) + tempete; if (p.tempD >= 1) { const x = Math.floor(p.tempD); p.tempD -= x; p.pv -= x; if (p.pv <= 0) { tomber(e, p, -1, "tempete"); continue; } } }
    if (F.regen && p.pv < p.pvMax) p.pv = Math.min(p.pvMax, p.pv + F.regen * BAT.pas);
    if (p.fruit === "axolotl" && e.tick - p.dernierT > S(4) && p.pv < p.pvMax) p.pv = Math.min(p.pvMax, p.pv + 1 * BAT.pas);
  }
  const enJeu = e.pirates.filter(debout);
  // 2. les cibles : le plus proche (un peu moins attirant s'il est déjà très entouré), revu toutes les 0,3 s
  const autour = new Map();
  for (const p of enJeu) if (p.cible >= 0) autour.set(p.cible, (autour.get(p.cible) || 0) + 1);
  for (const p of enJeu) {
    const c = p.cible >= 0 ? e.pirates[p.cible] : null;
    if (c && debout(c) && (e.tick + p.i) % 6) continue;
    let meilleur = -1, cout = 1e9;
    for (const q of enJeu) {
      if (q === p) continue;
      const d = dist(p, q) + 2.5 * Math.max(0, (autour.get(q.i) || 0) - (q.i === p.cible ? 1 : 0) - 1) + (sol(q.x, q.z) < e.niveau ? 6 : 0);
      if (d < cout) { cout = d; meilleur = q.i; }
    }
    p.cible = meilleur;
  }
  // 3. on bouge : vers sa cible, en se poussant, sans aller dans l'eau ni dans la lave
  for (const p of enJeu) {
    const F = FAMILLE[p.famille] || {};
    const T2 = TECHS[p.tech] || {};
    let vit = BAT.vitesse * (F.vitesse || 1) * (T2.vitesse ? 1 + (T2.vitesse - 1) * forceTech(p.nivT) : 1);
    if (actif(e, p, "esquive")) vit *= p.eff.esquive.vite || 1;
    if (actif(e, p, "lent")) vit *= 0.5;
    if (bloque(e, p) || actif(e, p, "colle")) vit = 0;
    const c = p.cible >= 0 ? e.pirates[p.cible] : null;
    let dx = 0, dz = 0;
    if (c) {
      const v = vers(p, c);
      const voulu = T2.distance ? T2.distance * 0.8 : BAT.portee * 0.82;
      if (v.l > voulu) { dx = v.x; dz = v.z; } else if (T2.distance && v.l < voulu * 0.6) { dx = -v.x * 0.7; dz = -v.z * 0.7; }
      p.fx += (v.x - p.fx) * 0.3; p.fz += (v.z - p.fz) * 0.3;
      const lf = Math.hypot(p.fx, p.fz) || 1; p.fx /= lf; p.fz /= lf;
    }
    // un coffre ou un tonneau tout près (plus près que sa cible) : il passe le prendre
    for (const o of e.objets) {
      const d = Math.hypot(o.x - p.x, o.z - p.z);
      if (d > 14 || (c && dist(p, c) < BAT.portee + 0.5) || (o.sorte === "rhum" && p.pv > p.pvMax * 0.85)) continue;
      dx = (o.x - p.x) / (d || 1); dz = (o.z - p.z) / (d || 1);
      break;
    }
    // se pousser des voisins
    for (const q of enJeu) {
      if (q === p) continue;
      const rx = p.x - q.x, rz = p.z - q.z, d = Math.hypot(rx, rz);
      if (d < BAT.rayon * 2.2 && d > 1e-4) { const f = (BAT.rayon * 2.2 - d) / (BAT.rayon * 2.2); dx += (rx / d) * f * 1.6; dz += (rz / d) * f * 1.6; }
    }
    // l'eau devant lui : il remonte vers le volcan (là où l'île est plus haute)
    const devant = sol(p.x + dx * 2, p.z + dz * 2);
    const ici = sol(p.x, p.z);
    if (devant < e.niveau + 0.4 || ici < e.niveau + 0.6) {
      const v = vers(p, VOLCAN);
      const poids = ici < e.niveau + 0.2 ? 1.6 : 0.9;
      dx += v.x * poids; dz += v.z * poids;
    }
    // la lave du cratère : on s'en écarte
    const dl = Math.hypot(p.x - VOLCAN.x, p.z - VOLCAN.z);
    if (dl < BAT.lave.rayon + 2.5) { dx += ((p.x - VOLCAN.x) / (dl || 1)) * 1.5; dz += ((p.z - VOLCAN.z) / (dl || 1)) * 1.5; }
    const l = Math.hypot(dx, dz);
    if (l > 1) { dx /= l; dz /= l; }
    p.x += (dx * vit + p.vx) * BAT.pas;
    p.z += (dz * vit + p.vz) * BAT.pas;
    // le recul s'éteint vite
    p.vx *= 0.86; p.vz *= 0.86;
    if (Math.abs(p.vx) < 0.05) p.vx = 0;
    if (Math.abs(p.vz) < 0.05) p.vz = 0;
    // (jamais hors de la carte)
    const lo = Math.hypot(p.x, p.z);
    if (lo > 58) { p.x *= 58 / lo; p.z *= 58 / lo; }
  }
  // 4. les coups
  for (const p of enJeu) {
    if (!debout(p)) continue;
    if (p.cd > 0) p.cd -= 1;
    const c = p.cible >= 0 ? e.pirates[p.cible] : null;
    if (!c || !debout(c) || p.cd > 0 || bloque(e, p) || actif(e, p, "charme")) continue;
    const T2 = TECHS[p.tech] || {}, k = forceTech(p.nivT);
    const portee = T2.distance || BAT.portee + (T2.portee || 0);
    if (dist(p, c) > portee) continue;
    const C = BAT.coup;
    p.cd = S(entre(e, C.cd[0], C.cd[1]));
    let d = entre(e, C.min, C.max) * (T2.degats ? 1 + (T2.degats - 1) * k : 1);
    if (T2.distance) d *= 0.8;
    d *= 1 + 0.03 * (p.nivF - 2);
    if (p.rois) d *= 1.1;
    const crit = alea(e) < C.crit;
    if (crit) d *= C.critX;
    const fait = infliger(e, p.i, c, d, { crit, cause: "coup" });
    if (fait > 0 && debout(c)) {
      const v = vers(p, c);
      pousser(c, v.x, v.z, C.recul * (T2.recul ? 1 + (T2.recul - 1) * k : 1) * (crit ? 1.6 : 1));
      if (T2.paralyse && alea(e) < T2.paralyse * k) poser(e, c, "paralyse", 0.6);
    }
  }
  // 5. les jauges et les pouvoirs
  for (const p of e.pirates.filter(debout)) {
    if (p.jauge < 1) {
      p.jauge = Math.min(1, p.jauge + BAT.jauge.parSeconde * BAT.pas * (RECHARGE[FRUITS[p.fruit][2].t] || 1));
      if (p.jauge >= 1) e.ev.push({ t: "pret", i: p.i });
      p.demande = false; // (un « !attaque » avant que la jauge soit pleine ne compte pas)
      continue;
    }
    p.pleine += 1;
    if (p.demande && !p.demandeT) p.demandeT = e.tick;
    if (bloque(e, p)) continue;
    // la spéciale ou, pour un mangeur de niveau Maître ou plus, une fois sur deux l'ultime
    const rang = p.nivF >= NIVEAU_ULTIME && (p.speciales + p.ultis) % 2 === 1 ? 2 : 1;
    // un joueur lance quand il tape « !attaque » (dès que son pouvoir sert à quelque chose, ou au bout de 6 s) ;
    // un PNJ attend que son pouvoir serve ; qui ne tape rien lance sa base au bout de 22 s
    if (p.pnj ? p.pleine > S(0.6) && utile(e, p, rang) : p.demande && (utile(e, p, rang) || e.tick - p.demandeT > S(6))) { p.demandeT = 0; lancer(e, p, rang); }
    else if (!p.pnj && !p.demande && p.pleine > S(BAT.jauge.auto) && utile(e, p, 0)) lancer(e, p, 0);
  }
  // 6. les coffres et les tonneaux de rhum
  if (e.tick - e.depart >= e.prochainObjet && e.pirates.filter(debout).length > 2) {
    e.prochainObjet = e.tick - e.depart + S(BAT.objets.chaque);
    const vivants2 = e.pirates.filter(debout);
    const pres = vivants2[Math.floor(alea(e) * vivants2.length)];
    let o = null;
    for (let essai = 0; essai < 30 && !o; essai++) {
      const a = alea(e) * Math.PI * 2, d = 4 + alea(e) * 7;
      const x = pres.x + Math.cos(a) * d, z = pres.z + Math.sin(a) * d;
      if (sol(x, z) > e.niveau + 1 && !dansLave(x, z)) o = { id: ++e.idObjet, sorte: alea(e) < 0.5 ? "rhum" : "coffre", x, z, fin: e.tick + S(BAT.objets.duree) };
    }
    if (o) { e.objets.push(o); e.ev.push({ t: "objet", id: o.id, o: o.sorte, x: +o.x.toFixed(2), z: +o.z.toFixed(2) }); }
  }
  for (let k = e.objets.length - 1; k >= 0; k--) {
    const o = e.objets[k];
    const qui = e.pirates.find((p) => debout(p) && Math.hypot(p.x - o.x, p.z - o.z) < BAT.objets.prise);
    if (qui) {
      if (o.sorte === "rhum") qui.pv = Math.min(qui.pvMax, qui.pv + BAT.objets.rhum);
      else { qui.jauge = 1; qui.eff.bouclierRhum = BAT.objets.bouclier; }
      e.ev.push({ t: "prend", id: o.id, i: qui.i, o: o.sorte });
      e.objets.splice(k, 1);
    } else if (e.tick > o.fin || sol(o.x, o.z) < e.niveau) {
      e.ev.push({ t: "perdu", id: o.id });
      e.objets.splice(k, 1);
    }
  }
  // 7. la fin : il en reste un (ou aucun : le dernier tombé gagne)
  const restants = e.pirates.filter(debout);
  if (restants.length <= 1 && e.pirates.length > 1) finir(e, restants[0] || null);
  else if (e.pirates.length === 1 && restants.length === 1 && tc > 1) finir(e, restants[0]);
  return sortir(e);
}
function finir(e, gagnant) {
  if (e.phase === "fin") return;
  e.phase = "fin";
  // l'ordre d'arrivée : le gagnant, puis les derniers tombés (à égalité : celui qui en a mis le plus K.O.)
  const tombes = e.pirates.filter((p) => p !== gagnant).sort((a, b) => b.ko - a.ko || b.kos - a.kos || b.degats - a.degats);
  const g = gagnant || tombes.shift() || null;
  const classement = [g, ...tombes].filter(Boolean).map((p) => p.i);
  const mvp = [...e.pirates].sort((a, b) => b.kos - a.kos || b.degats - a.degats)[0];
  e.fin = { gagnant: g ? g.i : -1, classement, mvp: mvp ? mvp.i : -1, duree: Math.round((e.tick - e.depart) * BAT.pas) };
  e.ev.push({ t: "fin", ...e.fin });
}
// rend les événements du pas (et les retire de la bataille)
function sortir(e) {
  const ev = e.ev;
  e.ev = [];
  return ev;
}
// arrêter la bataille d'un coup (le streameur l'arrête) : pas de gagnant
export function arreter(e) {
  if (e.phase === "fin") return [];
  e.phase = "fin";
  e.fin = { gagnant: -1, classement: [], mvp: -1, duree: Math.round(Math.max(0, e.tick - e.depart) * BAT.pas), arretee: true };
  return [{ t: "fin", ...e.fin }];
}

// ---------- ce que voient les écrans ----------
// la liste des pirates (envoyée une fois, puis à chaque arrivée)
export const rosterDe = (e) => e.pirates.map((p) => ({ i: p.i, nom: p.nom, fruit: p.fruit, nivF: p.nivF, tech: p.tech, nivT: p.nivT, rois: p.rois ? 1 : 0, pnj: p.pnj ? 1 : 0, membre: p.membre ? 1 : 0, famille: p.famille, pvMax: p.pvMax }));
// les drapeaux d'un pirate dans l'instantané
export const DRAPEAUX = { ko: 1, pret: 2, gel: 4, dort: 8, colle: 16, paralyse: 32, esquive: 64, armure: 128, charme: 256, brule: 512, poison: 1024, lent: 2048, eau: 4096, revie: 8192, faible: 16384 };
// l'instantané : 12 octets d'en-tête, puis 12 par pirate (position au 1/50, PV, jauge, drapeaux, cible, direction)
export function coder(e) {
  const n = e.pirates.length;
  const b = new ArrayBuffer(12 + n * 12);
  const v = new DataView(b);
  v.setUint8(0, 1);
  v.setUint8(1, { attente: 0, combat: 1, fin: 2 }[e.phase] ?? 0);
  v.setUint32(2, e.tick);
  v.setUint16(6, Math.round(e.niveau * 100));
  v.setUint8(8, n);
  v.setUint8(9, e.pirates.filter(debout).length);
  v.setUint16(10, Math.max(0, e.tick - e.depart));
  for (let k = 0; k < n; k++) {
    const p = e.pirates[k], o = 12 + k * 12;
    v.setInt16(o, Math.round(p.x * 50));
    v.setInt16(o + 2, Math.round(p.z * 50));
    v.setUint16(o + 4, Math.max(0, Math.round(p.pv * 10)));
    v.setUint8(o + 6, Math.round(Math.min(1, p.jauge) * 250));
    let f = 0;
    if (!debout(p)) f |= DRAPEAUX.ko;
    if (p.jauge >= 1) f |= DRAPEAUX.pret;
    if (actif(e, p, "gel")) f |= DRAPEAUX.gel;
    if (actif(e, p, "sommeil")) f |= DRAPEAUX.dort;
    if (actif(e, p, "colle")) f |= DRAPEAUX.colle;
    if (actif(e, p, "paralyse")) f |= DRAPEAUX.paralyse;
    if (actif(e, p, "esquive")) f |= DRAPEAUX.esquive;
    if (actif(e, p, "armure")) f |= DRAPEAUX.armure;
    if (actif(e, p, "charme")) f |= DRAPEAUX.charme;
    if (actif(e, p, "brule")) f |= DRAPEAUX.brule;
    if (actif(e, p, "poison")) f |= DRAPEAUX.poison;
    if (actif(e, p, "lent")) f |= DRAPEAUX.lent;
    if (p.mouille) f |= DRAPEAUX.eau;
    if (p.revie && p.revie.fin > e.tick) f |= DRAPEAUX.revie;
    if (actif(e, p, "faible")) f |= DRAPEAUX.faible;
    v.setUint16(o + 7, f);
    v.setUint8(o + 9, p.cible >= 0 ? p.cible : 255);
    v.setInt16(o + 10, Math.round(Math.atan2(p.fz, p.fx) * 1000));
  }
  return b;
}
export function decoder(b) {
  const v = new DataView(b instanceof ArrayBuffer ? b : b.buffer, b.byteOffset || 0, b.byteLength);
  if (v.byteLength < 12 || v.getUint8(0) !== 1) return null;
  const n = v.getUint8(8);
  if (v.byteLength < 12 + n * 12) return null;
  const pirates = [];
  for (let k = 0; k < n; k++) {
    const o = 12 + k * 12;
    const f = v.getUint16(o + 7);
    pirates.push({ i: k, x: v.getInt16(o) / 50, z: v.getInt16(o + 2) / 50, pv: v.getUint16(o + 4) / 10, jauge: v.getUint8(o + 6) / 250, f, ko: Boolean(f & DRAPEAUX.ko), cible: v.getUint8(o + 9) === 255 ? -1 : v.getUint8(o + 9), angle: v.getInt16(o + 10) / 1000 });
  }
  return { phase: ["attente", "combat", "fin"][v.getUint8(1)] || "attente", tick: v.getUint32(2), niveau: v.getUint16(6) / 100, n, vivants: v.getUint8(9), combat: v.getUint16(10), pirates };
}
// le même instantané, sans passer par le binaire (la partie d'essai du site)
export function etatDe(e) {
  return decoder(coder(e));
}
