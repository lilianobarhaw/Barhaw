// « Ton pirate en 3D » : tous les choix d'un pirate tiennent dans un petit code (« a » puis un caractère par choix,
// et « .espèce » si un compagnon l'accompagne). Le même fichier est dans le bot (lib/pirate-code.js) : le bot ne garde
// que des codes valides, le site les relit pour dessiner la figurine. Rien d'autre que ces choix n'est gardé.
export const VERSION = "a";

// les couleurs proposées (les mêmes partout : un code ne peut pas contenir une couleur inventée)
export const PALETTES = {
  peau: ["#f6d5bd", "#f1c7a3", "#e0a982", "#c98f63", "#8d5a3b", "#5e3a26"],
  cheveux: ["#17121c", "#3b2416", "#6b4329", "#c4542a", "#d1a043", "#d8d4cc", "#f29ac0", "#3c8dff", "#6a3fa0"],
  chapeau: ["#231d2e", "#1d2a4a", "#6d1b3a", "#5a3e2b", "#7a2a2a", "#18a39a", "#e2b13c", "#efe6d6", "#5b2d8f"],
  plume: ["#efe7d6", "#c23b30", "#1d1a20", "#3c8dff"],
  chemise: ["#efe6d6", "#f6f1e6", "#6d1b3a", "#2a3a5e", "#3b4d2b", "#1d1a20"],
  manteau: ["#24345e", "#2f5d4a", "#1e1b2b", "#5b2d8f", "#7a2a2a", "#e8833a", "#efe6d6", "#6d1b3a", "#3a2418", "#18a39a"],
  cape: ["#3a1f5c", "#1e1b2b", "#7a2a2a", "#24345e", "#2f5d4a", "#efe6d6"],
  pantalon: ["#3d3a52", "#3b4d6b", "#5a4a3a", "#e8e1d2", "#2a2438", "#6b5b45", "#5a2b3e", "#1d1a20"],
  bottes: ["#3a2418", "#1b1820", "#6b4529", "#7a2a2a"],
};

// l'ordre compte : c'est l'ordre des caractères du code. Une liste = les valeurs possibles ; une palette = ses couleurs ;
// « ?palette » = aucune ou une couleur ; { masque } = plusieurs cases à cocher.
export const CHOIX = [
  ["genre", ["homme", "femme"]],
  ["taille", ["petit", "moyen", "grand"]],
  ["carrure", ["mince", "normal", "costaud", "ventru"]],
  ["visage", ["ovale", "carre", "long", "anguleux"]],
  ["nez", ["droit", "crochu", "gros", "retrousse", "casse"]],
  ["yeux", ["amande", "ronds", "plisses"]],
  ["sourcils", ["fins", "epais", "broussailleux"]],
  ["expression", ["sourire", "serieux", "feroce", "rieur"]],
  ["age", ["jeune", "adulte", "vieux"]],
  ["peau", "peau"],
  ["coiffure", ["court", "longs", "queue", "tresses", "crete", "chignon", "rase", "dreads", "boucles"]],
  ["cheveux", "cheveux"],
  ["barbe", ["aucune", "3jours", "bouc", "collier", "longue", "tressee", "moustache"]],
  ["chapeau", ["sans", "tricorne", "bicorne", "bandana", "hautdeforme", "capuche", "bonnet", "largebord", "noel"]], // « noel » : le bonnet du cadeau de Noël 2026 (le bot vérifie qu'il l'a ouvert)
  ["chapeauCouleur", "chapeau"],
  ["plume", "?plume"],
  ["haut", ["chemise", "mariniere"]],
  ["chemise", "chemise"],
  ["manches", ["normales", "retroussees"]],
  ["manteau", ["aucun", "long", "court", "gilet"]],
  ["manteauCouleur", "manteau"],
  ["cape", "?cape"],
  ["pantalon", ["droit", "large", "court"]],
  ["pantalonCouleur", "pantalon"],
  ["bottes", ["hautes", "courtes", "pieds"]],
  ["bottesCouleur", "bottes"],
  ["bandouliere", [false, true]],
  ["bijoux", { masque: ["boucle", "collier", "bagues", "dent"] }],
  ["marques", { masque: ["cicatrice", "tatouage", "cacheoeil"] }],
  ["jambeBois", [false, true]],
  ["crochet", [false, true]],
  ["arme", ["aucune", "sabre", "pistolet", "harpon", "longuevue", "hache", "mousquet", "deuxpistolets", "trident", "dague"]],
  ["pose", ["repos", "hanche", "levee", "croises", "salut"]],
];

// les créatures qui peuvent accompagner un pirate (les espèces du Bestiaire ; le bot vérifie qu'il l'a attrapée)
export const COMPAGNONS = ["piquebulle", "corapouf", "recifort", "crabouille", "meduzette", "tortuffe", "pieuvrette", "nueraie", "lanterneau", "narvelin", "braisilotl", "hippoudre", "celeste", "doublon"];

export const DEFAUT = {
  genre: "homme", taille: "moyen", carrure: "normal", visage: "ovale", nez: "droit", yeux: "amande", sourcils: "epais",
  expression: "sourire", age: "adulte", peau: "#e0a982", coiffure: "court", cheveux: "#3b2416", barbe: "aucune",
  chapeau: "tricorne", chapeauCouleur: "#231d2e", plume: null, haut: "chemise", chemise: "#efe6d6", manches: "normales",
  manteau: "long", manteauCouleur: "#24345e", cape: null, pantalon: "droit", pantalonCouleur: "#3d3a52", bottes: "hautes",
  bottesCouleur: "#3a2418", bandouliere: false, bijoux: [], marques: [], jambeBois: false, crochet: false, arme: "sabre",
  pose: "repos", compagnon: null,
};

const B36 = "0123456789abcdefghijklmnopqrstuvwxyz";

function valeurs(def) {
  if (Array.isArray(def)) return def;
  if (typeof def === "string") return def.startsWith("?") ? [null, ...PALETTES[def.slice(1)]] : PALETTES[def];
  return null;
}

// les choix (un objet comme DEFAUT) → le code ; ce qui manque prend la valeur par défaut, ce qui est inconnu aussi
export function coder(choix = {}) {
  let s = VERSION;
  for (const [cle, def] of CHOIX) {
    const v = choix[cle] === undefined ? DEFAUT[cle] : choix[cle];
    if (def && def.masque) {
      const liste = Array.isArray(v) ? v : [];
      s += B36[def.masque.reduce((m, x, i) => (liste.includes(x) ? m | (1 << i) : m), 0)];
      continue;
    }
    const vs = valeurs(def);
    const i = vs.indexOf(v);
    s += B36[i >= 0 ? i : Math.max(0, vs.indexOf(DEFAUT[cle]))];
  }
  if (choix.compagnon && COMPAGNONS.includes(choix.compagnon)) s += "." + choix.compagnon;
  return s;
}

// le code → les choix, ou null s'il n'est pas valide (mauvaise longueur, caractère hors liste, compagnon inconnu)
export function decoder(code) {
  if (typeof code !== "string" || code.length > 80) return null;
  const [corps, compagnon = ""] = code.split(".");
  if (corps.length !== CHOIX.length + 1 || corps[0] !== VERSION) return null;
  if (compagnon && !COMPAGNONS.includes(compagnon)) return null;
  const choix = {};
  for (let k = 0; k < CHOIX.length; k++) {
    const [cle, def] = CHOIX[k];
    const i = B36.indexOf(corps[k + 1]);
    if (i < 0) return null;
    if (def && def.masque) {
      if (i >= 1 << def.masque.length) return null;
      choix[cle] = def.masque.filter((_, b) => i & (1 << b));
      continue;
    }
    const vs = valeurs(def);
    if (i >= vs.length) return null;
    choix[cle] = vs[i];
  }
  choix.compagnon = compagnon || null;
  return choix;
}

export const CODE_DEFAUT = coder(DEFAUT);

// un pirate au hasard, toujours le même pour la même graine (un texte ou un nombre) : sur l'île, ceux qui n'ont pas
// encore fait le leur en ont un quand même ; « Au hasard » dans l'éditeur. Pas de compagnon (il faut l'avoir attrapé).
export function pirateAuHasard(graine = Math.random()) {
  let g = 2166136261;
  for (const c of String(graine)) g = Math.imul(g ^ c.charCodeAt(0), 16777619) >>> 0;
  g = g % 2147483646 || 1;
  const r = () => (g = (g * 16807) % 2147483647) / 2147483647;
  const choix = {};
  for (const [cle, def] of CHOIX) {
    if (def && def.masque) { choix[cle] = def.masque.filter(() => r() < (cle === "marques" ? 0.18 : 0.28)); continue; }
    const vs = cle === "chapeau" ? valeurs(def).filter((v) => v !== "noel") : valeurs(def); // le bonnet de Noël se gagne
    choix[cle] = vs[Math.floor(r() * vs.length)];
  }
  // un peu moins de jambes de bois et de crochets que de pirates entiers
  choix.jambeBois = r() < 0.1;
  choix.crochet = r() < 0.1;
  choix.compagnon = null;
  // (une pirate sans barbe ; et surtout des cheveux naturels)
  if (choix.genre === "femme") choix.barbe = "aucune";
  if (PALETTES.cheveux.indexOf(choix.cheveux) > 5 && r() < 0.75) choix.cheveux = PALETTES.cheveux[Math.floor(r() * 6)];
  return choix;
}
