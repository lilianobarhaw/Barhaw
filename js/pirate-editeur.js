// « Crée ton pirate » : l'éditeur du pirate en 3D de chaque membre (js/pirate-3d.js), chargé seulement quand on
// arrive près de la partie. On choisit, la figurine change tout de suite ; « Garder mon pirate » l'envoie au bot (un petit
// code, rien d'autre). Sans connexion, on peut jouer avec : le brouillon reste sur cet appareil.
//   ouvrirEditeur(zone, ctx) → { maj() }
//   ctx : { connecte: () => bool, agir: (action, extra) => Promise<réponse du bot>, connexion: "/api/auth/login", reduit: bool }
import * as THREE from "./three-r170.module.min.js";
import { hauteurDessin, creerFigurine, chargerPirates } from "./pirate-3d.js";
import { creerDecor, SOLEIL } from "./pirate-decor.js";
import { creerCapes } from "./ile/tissu.js";
import { CHOIX, PALETTES, DEFAUT, coder, decoder, pirateAuHasard } from "./pirate-code.js";

const CLE_BROUILLON = "barhaw-pirate-brouillon";
// le dernier pirate gardé par le bot, vu de cet appareil : le jeu (js/ile/mon-pirate.js) sait ainsi si le brouillon est plus récent
const retenirGarde = (code) => { try { localStorage.setItem("barhaw-pirate-garde", code); } catch { /* navigation privée */ } };

// les noms en français de chaque choix et de chaque valeur
const NOMS = {
  genre: ["Silhouette", { homme: "Homme", femme: "Femme" }],
  taille: ["Taille", { petit: "Petit", moyen: "Moyen", grand: "Grand" }],
  carrure: ["Carrure", { mince: "Mince", normal: "Normale", costaud: "Costaud", ventru: "Ventru" }],
  peau: ["Peau"],
  age: ["Âge", { jeune: "Jeune", adulte: "Adulte", vieux: "Vieux" }],
  visage: ["Visage", { ovale: "Ovale", carre: "Carré", long: "Long", anguleux: "Anguleux" }],
  yeux: ["Yeux", { amande: "En amande", ronds: "Ronds", plisses: "Plissés" }],
  sourcils: ["Sourcils", { fins: "Fins", epais: "Épais", broussailleux: "Broussailleux" }],
  nez: ["Nez", { droit: "Droit", crochu: "Crochu", gros: "Gros", retrousse: "Retroussé", casse: "Cassé" }],
  expression: ["Expression", { sourire: "Sourire", serieux: "Sérieux", feroce: "Féroce", rieur: "Rieur" }],
  marques: ["Marques", { cicatrice: "Cicatrice", tatouage: "Tatouage", cacheoeil: "Cache-œil" }],
  coiffure: ["Coiffure", { court: "Courts", longs: "Longs", queue: "Queue", tresses: "Tresses", crete: "Crête", chignon: "Chignon", rase: "Rasé", dreads: "Dreads", boucles: "Boucles" }],
  cheveux: ["Couleur"],
  barbe: ["Barbe", { aucune: "Aucune", "3jours": "3 jours", bouc: "Bouc", collier: "Collier", longue: "Longue", tressee: "Tressée", moustache: "Moustache" }],
  chapeau: ["Chapeau", { sans: "Sans", tricorne: "Tricorne", bicorne: "Bicorne", bandana: "Bandana", hautdeforme: "Haut-de-forme", capuche: "Capuche", bonnet: "Bonnet", largebord: "Large bord", noel: "Bonnet de Noël" }],
  chapeauCouleur: ["Couleur"],
  plume: ["Plume"],
  haut: ["Haut", { chemise: "Chemise", mariniere: "Marinière" }],
  chemise: ["Couleur"],
  manches: ["Manches", { normales: "Normales", retroussees: "Retroussées" }],
  manteau: ["Manteau", { aucun: "Aucun", long: "Long", court: "Court", gilet: "Gilet" }],
  manteauCouleur: ["Couleur"],
  cape: ["Cape"],
  pantalon: ["Pantalon", { droit: "Droit", large: "Large", court: "Court" }],
  pantalonCouleur: ["Couleur"],
  bottes: ["Pieds", { hautes: "Bottes hautes", courtes: "Bottes courtes", pieds: "Pieds nus" }],
  bottesCouleur: ["Couleur"],
  bandouliere: ["Bandoulière"],
  bijoux: ["Bijoux", { boucle: "Boucle d'oreille", collier: "Collier", bagues: "Bagues", dent: "Dent en or" }],
  jambeBois: ["Jambe de bois"],
  crochet: ["Crochet"],
  arme: ["Arme", { aucune: "Aucune", sabre: "Sabre", pistolet: "Pistolet", deuxpistolets: "Deux pistolets", dague: "Dague", hache: "Hache", harpon: "Harpon", trident: "Trident", mousquet: "Mousquet", longuevue: "Longue-vue" }],
  pose: ["Pose", { repos: "Au repos", hanche: "Main sur la hanche", levee: "Bras levé", croises: "Bras croisés", salut: "Salut" }],
};
const ONGLETS = [
  ["corps", "Corps", ["genre", "taille", "carrure", "peau", "age"]],
  ["visage", "Visage", ["visage", "yeux", "sourcils", "nez", "expression", "marques"]],
  ["cheveux", "Cheveux", ["coiffure", "cheveux", "barbe"]],
  ["chapeau", "Chapeau", ["chapeau", "chapeauCouleur", "plume"]],
  ["tenue", "Tenue", ["haut", "chemise", "manches", "manteau", "manteauCouleur", "cape", "pantalon", "pantalonCouleur", "bottes", "bottesCouleur"]],
  ["extras", "Accessoires", ["bijoux", "bandouliere", "jambeBois", "crochet"]],
  ["arme", "Arme et pose", ["arme", "pose"]],
  ["compagnon", "Compagnon", []],
];
const DEF = Object.fromEntries(CHOIX);
const valeurs = (cle) => {
  const d = DEF[cle];
  if (Array.isArray(d)) return d;
  if (typeof d === "string") return d.startsWith("?") ? [null, ...PALETTES[d.slice(1)]] : PALETTES[d];
  return d?.masque || [];
};
// quand un choix ne se voit pas (ou n'a pas de sens), sa ligne le dit
function remarque(cle, c) {
  if (cle === "chapeauCouleur" && c.chapeau === "noel") return "Le bonnet de Noël est toujours rouge.";
  if (cle === "chapeauCouleur" || cle === "plume") return c.chapeau === "sans" ? "Choisis d'abord un chapeau." : cle === "plume" && !["tricorne", "largebord"].includes(c.chapeau) ? "La plume va sur le tricorne et le large bord." : "";
  if (cle === "manteauCouleur") return c.manteau === "aucun" ? "Choisis d'abord un manteau." : "";
  if (cle === "chemise" && c.haut === "mariniere") return "Pour la marinière : la couleur des rayures.";
  if (cle === "manches") return c.manteau === "long" || c.manteau === "court" ? "Sous un manteau, les manches ne se voient pas." : "";
  if (cle === "bottesCouleur") return c.bottes === "pieds" ? "Pieds nus : pas de bottes." : "";
  if (cle === "marques" && c.marques.includes("tatouage") && !(c.manches === "retroussees" && !["long", "court"].includes(c.manteau))) return "Le tatouage se voit avec les manches retroussées (et sans manteau long ou court).";
  if (cle === "cheveux" && c.coiffure === "rase" && c.barbe === "aucune") return "Crâne rasé : la couleur se voit à peine.";
  return "";
}
// le nom de chaque couleur (pour les lecteurs d'écran et la bulle au survol)
const NOMS_COULEURS = {
  peau: { "#f6d5bd": "très claire", "#f1c7a3": "claire", "#e0a982": "dorée", "#c98f63": "mate", "#8d5a3b": "brune", "#5e3a26": "foncée" },
  "*": {
    "#17121c": "noir", "#3b2416": "brun foncé", "#6b4329": "châtain", "#c4542a": "roux", "#d1a043": "blond", "#d8d4cc": "gris", "#f29ac0": "rose", "#3c8dff": "bleu", "#6a3fa0": "violet",
    "#231d2e": "noir", "#1d2a4a": "bleu nuit", "#6d1b3a": "bordeaux", "#5a3e2b": "brun", "#7a2a2a": "rouge sombre", "#18a39a": "turquoise", "#e2b13c": "doré", "#efe6d6": "crème", "#5b2d8f": "violet",
    "#efe7d6": "blanc", "#c23b30": "rouge", "#1d1a20": "noir", "#f6f1e6": "blanc", "#2a3a5e": "bleu marine", "#3b4d2b": "vert olive",
    "#24345e": "bleu marine", "#2f5d4a": "vert sapin", "#1e1b2b": "noir", "#e8833a": "orange", "#3a2418": "brun", "#3a1f5c": "violet sombre",
    "#3d3a52": "gris bleu", "#3b4d6b": "bleu", "#5a4a3a": "brun", "#e8e1d2": "crème", "#2a2438": "noir", "#6b5b45": "kaki", "#5a2b3e": "prune",
    "#1b1820": "noir", "#6b4529": "fauve",
  },
};
const nomCouleur = (cle, v) => NOMS_COULEURS[cle]?.[v] || NOMS_COULEURS["*"][v] || "";

export function ouvrirEditeur(zone, ctx) {
  const ed = { choix: lireBrouillon() || { ...DEFAUT }, sauve: null, compagnons: null, onglet: "corps", occupe: false, message: null, charge: false, especes: null, mod: null };
  ed.choix = complet(ed.choix);

  // ---------- la structure ----------
  const toile = el("canvas", { class: "pir-toile", "aria-label": "Ton pirate en 3D : fais-le tourner" });
  const aide = el("span", { class: "pir-aide", text: "↻ Fais-le tourner" });
  const hasard = el("button", { class: "pir-hasard", type: "button", title: "Un pirate au hasard", onclick: () => auHasard() }, "🎲 Au hasard");
  // le voir vivre : il marche (jusqu'à ce qu'on l'arrête), il attaque avec son arme, il fait la fête
  const geste = (image, mot, o) => el("button", { class: "pir-geste", type: "button", "aria-label": mot, title: mot, ...o }, image, el("span", { class: "pir-mot", text: ` ${mot}` })); // (sur un téléphone, l'image seule : on voit ses pieds)
  const allures = [["🥾", "Marche"], ["🏃", "Course"]].map(([im, mot], i) => geste(im, mot, { "aria-pressed": "false", onclick: (e) => { const oui = e.currentTarget.getAttribute("aria-pressed") !== "true"; allures.forEach((b, j) => b.setAttribute("aria-pressed", String(oui && j === i))); sc.marcher(oui ? i + 1 : 0); } }));
  const gestes = el("div", { class: "pir-gestes", role: "group", "aria-label": "Le voir bouger" }, allures,
    geste("🦘", "Saut", { onclick: () => sc.sauter() }), geste("⚔️", "Attaque", { onclick: () => sc.jouer("frappe") }), geste("🎉", "Fête", { onclick: () => sc.jouer("fete") }));
  // en grand : la scène prend tout l'écran (Échap pour revenir)
  const grand = document.fullscreenEnabled ? el("button", { class: "pir-geste pir-grand", type: "button", title: "En grand", "aria-label": "Voir en grand", onclick: () => (document.fullscreenElement ? document.exitFullscreen() : vue.requestFullscreen().catch(() => {})) }, "⛶") : null;
  const vue = el("div", { class: "pir-vue carte" }, toile, aide, hasard, grand, gestes);
  const onglets = el("div", { class: "pir-onglets", role: "tablist", "aria-label": "Ce que tu peux changer" });
  const panneau = el("div", { class: "pir-choix", role: "tabpanel" });
  const etat = el("p", { class: "pir-etat", role: "status" });
  const actions = el("div", { class: "pir-actions" });
  const reglages = el("div", { class: "pir-reglages carte" }, onglets, panneau, el("div", { class: "pir-bas" }, etat, actions));
  zone.replaceChildren(el("div", { class: "pir" }, vue, reglages));

  // ---------- la scène 3D ----------
  const sc = creerVue(toile, { reduit: ctx.reduit });

  function changer(cle, v) {
    const c = { ...ed.choix };
    if (DEF[cle]?.masque) {
      const l = new Set(c[cle]);
      if (l.has(v)) l.delete(v); else l.add(v);
      c[cle] = DEF[cle].masque.filter((x) => l.has(x));
    } else c[cle] = v;
    // un choix qui en entraîne un autre (pour que ce qu'on vient de choisir se voie)
    if (cle === "plume" && v && !["tricorne", "largebord"].includes(c.chapeau)) c.chapeau = "tricorne";
    if ((cle === "chapeauCouleur") && c.chapeau === "sans") c.chapeau = "tricorne";
    if (cle === "manteauCouleur" && c.manteau === "aucun") c.manteau = "long";
    if (cle === "bottesCouleur" && c.bottes === "pieds") c.bottes = "hautes";
    ed.choix = c;
    ed.message = null;
    garderBrouillon(c);
    redessiner();
    sc.montrer(c, ed.mod, cle === "arme" && v !== "aucune" ? "frappe" : null); // une nouvelle arme : il l'essaie
  }
  function auHasard() {
    const c = pirateAuHasard(Math.random());
    c.compagnon = ed.compagnons?.length && Math.random() < 0.5 ? ed.compagnons[Math.floor(Math.random() * ed.compagnons.length)] : null;
    ed.choix = complet(c);
    ed.message = null;
    garderBrouillon(ed.choix);
    if (ed.choix.compagnon) chargerCreatures();
    redessiner();
    sc.montrer(ed.choix, ed.mod);
  }

  // ---------- les choix ----------
  function ligne(cle) {
    const [nom, libelles] = NOMS[cle] || [cle];
    const d = DEF[cle], c = ed.choix;
    let options;
    if (typeof d === "string") {
      options = valeurs(cle).map((v) => el("button", {
        class: `pir-teinte${v ? "" : " aucune"}`, type: "button", style: v ? `--c:${v}` : null, "aria-pressed": String(c[cle] === v),
        "aria-label": v ? `${NOMS[cle]?.[0] === "Couleur" ? "Couleur" : nom} ${nomCouleur(cle, v)}` : `${nom} : aucune`, title: v ? majuscule(nomCouleur(cle, v)) : "Aucune", onclick: () => changer(cle, v),
      }));
    } else if (d?.masque) {
      options = d.masque.map((v) => el("button", { class: "pir-puce", type: "button", "aria-pressed": String(c[cle].includes(v)), onclick: () => changer(cle, v) }, libelles?.[v] || v));
    } else if (d && d[0] === false) {
      options = [el("button", { class: "pir-puce", type: "button", "aria-pressed": String(!c[cle]), onclick: () => changer(cle, false) }, "Non"),
        el("button", { class: "pir-puce", type: "button", "aria-pressed": String(Boolean(c[cle])), onclick: () => changer(cle, true) }, "Oui")];
    } else {
      // le bonnet de Noël ne se propose qu'à ceux qui ont ouvert leur cadeau (le bot le dit, et le vérifie)
      const ordre = (libelles ? Object.keys(libelles).filter((v) => valeurs(cle).includes(v)) : valeurs(cle)).filter((v) => v !== "noel" || cle !== "chapeau" || ed.bonnet || c.chapeau === "noel");
      options = ordre.map((v) => el("button", { class: "pir-puce", type: "button", "aria-pressed": String(c[cle] === v), onclick: () => changer(cle, v) }, libelles?.[v] || v));
    }
    const rq = remarque(cle, c);
    return el("div", { class: "pir-ligne" }, el("span", { class: "pir-nom", text: nom }), el("div", { class: "pir-options" }, options), rq ? el("p", { class: "pir-remarque", text: rq }) : null);
  }
  function ligneCompagnon() {
    const c = ed.choix;
    if (!ctx.connecte()) return [el("p", { class: "pir-remarque large", text: "Connecte-toi avec Discord : les créatures que tu as attrapées pourront t'accompagner." })];
    if (!ed.compagnons) return [el("p", { class: "pir-remarque large", text: "Le bot cherche tes créatures…" })];
    if (!ed.compagnons.length) return [el("p", { class: "pir-remarque large", text: "Tu n'as encore attrapé aucune créature. Lance ton filet quand une créature surgit sur le Discord : elle pourra ensuite t'accompagner ici." })];
    const nom = (id) => ed.especes?.[id]?.nom || id;
    return [el("div", { class: "pir-ligne" }, el("span", { class: "pir-nom", text: "Qui t'accompagne" }),
      el("div", { class: "pir-options" },
        el("button", { class: "pir-puce", type: "button", "aria-pressed": String(!c.compagnon), onclick: () => changer("compagnon", null) }, "Personne"),
        ed.compagnons.map((id) => el("button", { class: "pir-puce", type: "button", "aria-pressed": String(c.compagnon === id), onclick: () => { chargerCreatures(); changer("compagnon", id); } }, nom(id)))),
      el("p", { class: "pir-remarque", text: "Seulement les créatures de ton Bestiaire." }))];
  }
  function redessiner() {
    onglets.replaceChildren(...ONGLETS.map(([id, nom]) => el("button", {
      class: "pir-onglet", type: "button", role: "tab", "aria-selected": String(ed.onglet === id), tabindex: ed.onglet === id ? "0" : "-1",
      onclick: () => { ed.onglet = id; if (id === "compagnon") { chargerCreatures(); demanderMoi(); } redessiner(); },
      onkeydown: (e) => {
        const i = ONGLETS.findIndex((o) => o[0] === ed.onglet), n = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
        if (!n) return;
        e.preventDefault();
        ed.onglet = ONGLETS[(i + n + ONGLETS.length) % ONGLETS.length][0];
        redessiner();
        onglets.querySelector('[aria-selected="true"]')?.focus();
      },
    }, nom)));
    const o = ONGLETS.find((x) => x[0] === ed.onglet);
    sc.cadrer({ visage: "visage", cheveux: "visage", chapeau: "chapeau" }[ed.onglet] || "pied"); // on s'approche de ce qu'on change
    panneau.replaceChildren(...(ed.onglet === "compagnon" ? ligneCompagnon() : o[2].map(ligne)));
    redessinerActions();
  }
  function redessinerActions() {
    const code = coder(ed.choix);
    const pareil = ed.sauve === code;
    if (!ctx.connecte()) {
      etat.textContent = ed.message?.texte || "Ton pirate est à toi : connecte-toi avec Discord pour le garder. Sans connexion, il reste sur cet appareil. Dans tous les cas, c'est lui que tu joues dans L'Île sans retour.";
      etat.classList.toggle("erreur", Boolean(ed.message?.erreur));
      actions.replaceChildren(el("a", { class: "btn btn-plein", href: ctx.connexion }, "Se connecter pour le garder"));
      return;
    }
    etat.textContent = ed.message?.texte || (ed.sauve === null ? "Le bot cherche ton pirate…" : pareil ? "✓ C'est ton pirate : c'est lui que tu joues dans L'Île sans retour." : ed.sauve ? "Tu as changé ton pirate : garde-le pour le retrouver sur tous tes appareils." : "Fais ton pirate, puis garde-le : c'est lui que tu joues dans L'Île sans retour.");
    etat.classList.toggle("erreur", Boolean(ed.message?.erreur));
    etat.classList.toggle("ok", !ed.message && pareil);
    actions.replaceChildren(...[
      ed.sauve && !pareil ? el("button", { class: "btn btn-contour btn-petit", type: "button", onclick: () => { const c = decoder(ed.sauve); if (c) { ed.choix = complet(c); garderBrouillon(ed.choix); if (ed.choix.compagnon) chargerCreatures(); redessiner(); sc.montrer(ed.choix, ed.mod); } } }, "↺ Revenir au mien") : null,
      el("button", { class: "btn btn-plein", type: "button", disabled: ed.occupe || pareil || ed.sauve === null, onclick: () => enregistrer() }, ed.occupe ? "Le bot le range…" : pareil ? "✓ Gardé" : "💾 Garder mon pirate"),
    ].filter(Boolean));
  }

  // ---------- le bot ----------
  async function demanderMoi() {
    if (!ctx.connecte() || ed.demande) return;
    ed.demande = true;
    const d = await ctx.agir("pirate");
    if (d?.ok) {
      ed.sauve = d.pirate?.code || ""; retenirGarde(ed.sauve);
      ed.compagnons = Array.isArray(d.compagnons) ? d.compagnons : [];
      ed.bonnet = d.bonnet === true;
      // pas de brouillon sur cet appareil : on part de son pirate gardé
      if (!lireBrouillon() && ed.sauve) { const c = decoder(ed.sauve); if (c) { ed.choix = complet(c); sc.montrer(ed.choix, ed.mod); } }
      if (ed.choix.compagnon && !ed.compagnons.includes(ed.choix.compagnon)) ed.choix = { ...ed.choix, compagnon: null };
      if (ed.choix.compagnon) chargerCreatures();
      coiffer();
    } else {
      ed.demande = false;
      ed.message = { texte: d?.texte || "Le bot ne répond pas pour l'instant : réessaie dans un moment.", erreur: true };
      ed.sauve = ed.sauve ?? "";
    }
    redessiner();
  }
  async function enregistrer() {
    if (ed.occupe) return;
    ed.occupe = true;
    ed.message = null;
    redessinerActions();
    const code = coder(ed.choix);
    const d = await ctx.agir("pirate-enregistrer", { code });
    ed.occupe = false;
    if (d?.ok) { ed.sauve = d.pirate?.code || code; retenirGarde(ed.sauve); ed.message = { texte: d.texte || "✓ Gardé ! Ton pirate t'attend sur l'île." }; }
    else ed.message = { texte: d?.texte || "Le bot n'a pas pu le garder : réessaie dans un moment.", erreur: true };
    redessinerActions();
  }
  // les créatures (pour les compagnons et leurs noms) : le module se charge seulement s'il en faut un
  async function chargerCreatures() {
    if (ed.mod || ed.chargeCr) return;
    ed.chargeCr = true;
    try {
      ed.mod = await import("./creatures-3d.js");
      ed.especes = ed.mod.ESPECES;
      sc.montrer(ed.choix, ed.mod);
      redessiner();
    } catch { ed.chargeCr = false; }
  }

  if (ed.choix.compagnon) chargerCreatures();
  redessiner();
  sc.montrer(ed.choix, ed.mod);
  // « Mettre le bonnet », depuis l'étiquette du cadeau : l'onglet des chapeaux, le bonnet déjà sur la tête
  function coiffer() {
    try { if (sessionStorage.getItem("barhaw-bonnet") !== "1" || !ed.bonnet) return; sessionStorage.removeItem("barhaw-bonnet"); } catch { return; }
    ed.onglet = "chapeau";
    changer("chapeau", "noel");
    ed.message = { texte: "Le bonnet de Noël est sur sa tête. « Garder mon pirate », et il le porte aussi sur l'île." };
    redessinerActions();
    // la figurine à l'écran, dès que la page est arrivée (la mer se fond d'abord)
    let essais = 0;
    const attendre = setInterval(() => {
      const h = document.documentElement.classList;
      if (++essais < 25 && h.contains("monde") && (!h.contains("monde-dedans") || h.contains("monde-fondu"))) return;
      clearInterval(attendre);
      setTimeout(() => vue.scrollIntoView({ behavior: ctx.reduit ? "auto" : "smooth", block: "center" }), 350);
    }, 160);
  }
  addEventListener("barhaw-bonnet", () => { if (ed.bonnet) coiffer(); else { ed.demande = false; demanderMoi(); } });

  demanderMoi();
  return {
    // la connexion a changé (ou les données du site sont revenues)
    maj() {
      if (ctx.connecte()) demanderMoi();
      else { ed.demande = false; ed.sauve = null; ed.compagnons = null; }
      redessiner();
    },
    arreter: () => sc.arreter(),
  };
}

// le studio du pirate : ses lumières et ses reflets (aussi pour les essais). Le soleil, bas sur la mer, ne bouge pas ; une grande
// lumière douce suit l'appareil, pour que son visage se lise de partout.
export function studio(scene, ren, ton = null, decor = null, leger = false) {
  const boites = [], b = (p, t, c) => { const m = new THREE.Mesh(new THREE.BoxGeometry(...t), new THREE.MeshBasicMaterial({ color: new THREE.Color(...c) })); m.position.set(...p); m.lookAt(0, 1, 0); boites.push(m); };
  b([-2.6, 4.6, 4.2], [3.0, 3.0, 0.1], [2.6, 2.2, 1.8]); b([3.6, 2.2, 3.4], [2.6, 3.2, 0.1], [0.42, 0.48, 0.75]); b([0, 6, 0.5], [3.5, 3.5, 0.1], [0.55, 0.52, 0.66]); if (decor) b([3.4, 1.8, -4.4], [1.6, 2.2, 0.1], [4.6, 2.2, 0.8]);
  const pm = new THREE.PMREMGenerator(ren);
  if (decor) scene.environment = decor.environnement(pm, boites);
  else { const st = new THREE.Scene(); st.add(new THREE.Mesh(new THREE.SphereGeometry(20, 24, 12), new THREE.MeshBasicMaterial({ side: THREE.BackSide, color: new THREE.Color(0.06, 0.045, 0.08) }))); for (const m of boites) st.add(m); scene.environment = pm.fromScene(st, 0.035).texture; }
  scene.environmentIntensity = ton?.env ?? 0.62;
  pm.dispose(); for (const m of boites) { m.geometry.dispose(); m.material.dispose(); }
  const suit = new THREE.Group(), fixe = new THREE.Group(); scene.add(suit, fixe); // (« suit » tourne avec l'appareil ; les deux restent autour du pirate)
  const lampe = (g, p, couleur, force, ombre = 0) => {
    const l = new THREE.DirectionalLight(new THREE.Color(...couleur), force); l.position.set(...p); l.target.position.set(0, 0.9, 0); g.add(l, l.target);
    if (ombre) { l.castShadow = true; l.shadow.mapSize.set(ombre, ombre); Object.assign(l.shadow.camera, { left: -1.7, right: 1.7, top: 1.9, bottom: -1.9, near: 1, far: 16 }); l.shadow.bias = -0.0004; l.shadow.radius = 7; l.shadow.blurSamples = 16; }
    return l;
  };
  const cle = lampe(suit, [-2.6, 4.2, 4.2], [1, 0.90, 0.78], 2.75, leger ? 1024 : 2048); lampe(suit, [3.4, 2.0, 3.6], [0.62, 0.70, 1], 0.50); lampe(suit, [-3.0, 3.0, -2.8], [0.50, 0.56, 1], 0.9);
  const soleil = lampe(fixe, [SOLEIL.x * 7, 3.0, SOLEIL.z * 7], [1, 0.52, 0.22], 3.6, leger ? 0 : 2048);
  scene.add(new THREE.HemisphereLight(new THREE.Color(0.95, 0.86, 1.0), new THREE.Color(0.34, 0.18, 0.13), 0.42));
  return { placer(x, z, az) { suit.position.set(x, 0, z); fixe.position.set(x, 0, z); suit.rotation.y = az; const f = Math.max(0, Math.cos(az - Math.atan2(SOLEIL.x, SOLEIL.z))); cle.intensity = 2.75 - 1.55 * f; soleil.intensity = 3.7 - 1.0 * f; } };
}

// ---------- la scène : le pirate sur le pont de son navire, au coucher du soleil. L'appareil tourne doucement autour de lui ; pour
// son visage, ses cheveux et son chapeau, il s'approche. Quand il marche ou qu'il court, il fait vraiment le tour du pont, et
// l'appareil le suit : on voit ses pieds se poser, ses départs, ses freinages, ses virages.
//   .montrer(choix, mod, geste)  .cadrer("pied" | "buste" | "visage" | "chapeau")  .marcher(0 | 1 | 2)  .sauter()  .jouer("frappe" | "fete")
//   .pret (promesse)
const CADRES = { pied: { y: 0.97, d: 5.1, haut: 0.10, large: 0.80 }, visage: { oeil: -0.035, d: 1.38, haut: 0.03, large: 0.80 }, chapeau: { oeil: 0.06, d: 2.0, haut: 0.06, large: 0.80 }, buste: { oeil: -0.36, d: 2.9, haut: 0.05, large: 0.80 }, action: { y: 1.0, d: 5.6, haut: 0.12, large: 0.92 } };
// le tour du pont : un ovale (deux longueurs, deux demi-tours)
const OVALE = { x0: -2.0, x1: 3.0, r: 0.85 }, LONG = OVALE.x1 - OVALE.x0, TOURNE = Math.PI * OVALE.r, TOUR = 2 * (LONG + TOURNE);
function surOvale(s) { s = ((s % TOUR) + TOUR) % TOUR; const { x0, x1, r } = OVALE; if (s < LONG) return [x0 + s, r]; s -= LONG; if (s < TOURNE) { const a = s / r; return [x1 + Math.sin(a) * r, Math.cos(a) * r]; } s -= TOURNE; if (s < LONG) return [x1 - s, -r]; const a = (s - LONG) / r; return [x0 - Math.sin(a) * r, -Math.cos(a) * r]; }
function plusPres(x, z) { let m = 0, d = 1e9; for (let i = 0; i < 64; i++) { const s = (i / 64) * TOUR, [a, b] = surOvale(s), e = (a - x) ** 2 + (b - z) ** 2; if (e < d) { d = e; m = s; } } return m; }
const ecart = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b));
export function creerVue(toile, { reduit = false, tourne = true, angle: angle0 = 0.42, nette = false, ton = null } = {}) {
  const sans3d = (texte) => { toile.replaceWith(el("p", { class: "pir-sans3d", text: texte })); return { montrer() {}, arreter() {}, cadrer() {}, marcher() {}, sauter() {}, jouer() {}, image() {}, pret: Promise.resolve(false) }; };
  let ren;
  try { ren = new THREE.WebGLRenderer({ canvas: toile, antialias: true, alpha: true, preserveDrawingBuffer: nette }); }
  catch { return sans3d("Ton navigateur ne peut pas afficher la 3D ici : tes choix sont quand même gardés."); }
  const leger = !nette && (matchMedia("(max-width: 760px)").matches || (navigator.hardwareConcurrency || 4) <= 4);
  ren.setPixelRatio(nette ? 1 : Math.min(leger ? 1.5 : 2, window.devicePixelRatio || 1));
  // (ACES : plus contrasté que AgX de three.js, c'est ce qui ressemble le plus au « AgX Punchy » de Blender)
  ren.toneMapping = ton?.agx ? THREE.AgXToneMapping : THREE.ACESFilmicToneMapping;
  ren.toneMappingExposure = ton?.expo ?? 1.0;
  ren.outputColorSpace = THREE.SRGBColorSpace;
  ren.shadowMap.enabled = true;
  ren.shadowMap.type = THREE.VSMShadowMap;
  ren.autoClear = false;
  const scene = new THREE.Scene();
  let decor = null; try { if (ton?.decor !== false) decor = creerDecor(ren, { leger }); } catch (e) { console.warn("[pirate] sans décor", e); }
  const lumieres = studio(scene, ren, ton, decor, leger);
  // son ombre sur le plancher
  const gOmbre = new THREE.CircleGeometry(4.5, 40), mOmbre = new THREE.ShadowMaterial({ color: 0x0c0510, opacity: 0.62 }), ombreSol = new THREE.Mesh(gOmbre, mOmbre); ombreSol.rotation.x = -Math.PI / 2; ombreSol.position.y = 0.003; ombreSol.receiveShadow = true; scene.add(ombreSol);
  const cam = new THREE.PerspectiveCamera(26, 1, 0.1, 90);
  // sa cape : le même vrai tissu que dans le jeu. Elle pèse, elle prend le vent du large, elle suit ses pas et glisse sur ses bras
  const calme = { x: 0, y: -99, z: 0, w: 0 }, porteur = { fig: null, u: null, k: 1, x: 0, y: 0, z: 0, visX: 0, visY: 0, visZ: 0, cap: 0, eau: 0, gele: 0, sol: true, ident: { value: 1 } };
  const capes = creerCapes({ scene, orage: 0, Q: { ombre: leger ? 1024 : 4096 }, carte: { hauteur: () => 0 }, eauEn: () => -99, veg: { U: { uVentD: { value: { x: 0.85, y: 0.22 } }, uSouffles: { value: [calme, calme, calme, calme] } } }, lumiere: { habiller() {} } });
  const voler = (dt, t = temps) => { porteur.x = porteur.visX = ici.x; porteur.z = porteur.visZ = ici.z; porteur.cap = ici.cap; capes.avancer(dt, t, cam.position); };

  let figure = null, angle = angle0, pente = 0, visible = false, glisse = null, sale = true, vivant = true, t0 = performance.now(), voulu = null, ombre = 0, temps = 1, libre = 0, charge = false, occupe = 0, cadre = "pied", allure = 0, az = -angle0, moi = null, retour = false;
  const ici = { x: 0, z: 0, cap: 0, v: 0 }, vise = { x: 0, z: 0 }; // où il est, où l'appareil regarde
  const vue = { y: CADRES.pied.y, d: CADRES.pied.d, haut: CADRES.pied.haut, large: CADRES.pied.large };
  const but = () => { const c = CADRES[allure ? "action" : cadre], f = figure?.userData, k = figure?.children[0].scale.x || 1; const saut = (f?.squelette.saut || 0) > 0.06 ? f.squelette.saut * 0.9 : 0; return { y: (c.oeil !== undefined ? ((f?.yeux || 1.76) + c.oeil) * k : c.y * (0.5 + 0.5 * k)) + saut, d: c.d + saut * 1.5, haut: c.haut, large: c.large }; };
  // un petit mot pendant que les pièces du pirate arrivent (une seule fois)
  const mot = nette ? null : el("p", { class: "pir-charge", role: "status", text: "Ton pirate monte à bord…" });
  if (mot) toile.after(mot);
  const pret = chargerPirates("hd").then(() => {
    if (!vivant) return false;
    charge = true;
    mot?.remove();
    sale = true;
    boucle();
    return true;
  }).catch((e) => { console.warn("[pirate]", e); if (mot) mot.textContent = "Ton pirate n'arrive pas : vérifie ta connexion, puis recharge la page. Tes choix sont gardés."; return false; });
  // le fond (flou, plus petit) seulement quand il change : l'appareil a bougé, ou un peu de temps a passé (les nuages, les lanternes)
  let fond = -1, cadreBouge = true;
  function placer() {
    const d = vue.d * Math.max(1, vue.large / cam.aspect), el_ = Math.max(-0.10, Math.min(0.75, vue.haut + pente)), c = Math.cos(el_); // (plus loin quand l'image est étroite : le haut-de-forme et la plume compris)
    const x = vise.x + Math.sin(az) * d * c, y = Math.max(0.18, vue.y + Math.sin(el_) * d), z = vise.z + Math.cos(az) * d * c; if (Math.abs(x - cam.position.x) + Math.abs(y - cam.position.y) + Math.abs(z - cam.position.z) > 1e-4) cadreBouge = true; cam.position.set(x, y, z);
    cam.lookAt(vise.x, vue.y, vise.z); cam.updateMatrixWorld(); lumieres.placer(ici.x, ici.z, az); ombreSol.position.x = ici.x; ombreSol.position.z = ici.z;
  }
  function dessiner() {
    const d = Math.hypot(cam.position.x - vise.x, cam.position.z - vise.z);
    if (decor && (cadreBouge || (!reduit && temps - fond > 0.05) || fond < 0)) { decor.rendre(cam, 0.030 / Math.max(1.2, d), temps, d - 1.5); fond = temps; cadreBouge = false; }
    ren.setRenderTarget(null); ren.clear(); if (decor) { decor.poser(); if (d > 2.4) decor.plancher(cam, ici.x, ici.z); } ren.render(scene, cam);
  }
  function taille() {
    const l = toile.clientWidth || toile.width || 400, h = toile.clientHeight || toile.height || 500;
    ren.setSize(l, h, false);
    hauteurDessin(h * ren.getPixelRatio());
    cam.aspect = l / h;
    cam.updateProjectionMatrix(); cadreBouge = true;
    placer();
    sale = true; boucle();
  }
  if (!nette) {
    new ResizeObserver(taille).observe(toile);
    new IntersectionObserver((e) => { visible = e.some((x) => x.isIntersecting); if (visible) boucle(); }, { rootMargin: "100px" }).observe(toile);
    toile.addEventListener("pointerdown", (e) => { glisse = { x: e.clientX, y: e.clientY, a: angle, p: pente, az }; toile.setPointerCapture?.(e.pointerId); });
    toile.addEventListener("pointermove", (e) => {
      if (glisse) { const dx = (e.clientX - glisse.x) * 0.011; angle = glisse.a + dx; if (allure) az = glisse.az - dx; if (e.pointerType === "mouse") pente = Math.max(-0.35, Math.min(0.55, glisse.p + (e.clientY - glisse.y) * 0.005)); sale = true; boucle(); return; }
      if (e.pointerType === "mouse") { const r = toile.getBoundingClientRect(); moi = { x: ((e.clientX - r.left) / r.width) * 2 - 1, y: 1 - ((e.clientY - r.top) / r.height) * 2, t: temps }; }
    });
    const lacher = () => { if (glisse) libre = temps + 4; glisse = null; };
    toile.addEventListener("pointerup", lacher);
    toile.addEventListener("pointercancel", lacher);
    toile.addEventListener("pointerleave", () => { moi = null; });
  } else visible = true;

  // il fait le tour du pont : il accélère dans les longueurs, il freine avant les virages
  function avancer(dt) {
    const k = figure?.children[0].scale.x || 1, V = [0, 1.5, 6.3][allure], T = [0, 1.25, 2.7][allure];
    if (allure) {
      const s = plusPres(ici.x, ici.z), [x, z] = surOvale(s + 0.5 + 0.24 * ici.v), e = ecart(Math.atan2(x - ici.x, z - ici.z), ici.cap), m = allure === 2 ? 7 : 4; ici.cap += Math.max(-m, Math.min(m, e * 8)) * dt;
      const u = s < LONG ? LONG - s : s < LONG + TOURNE ? 0 : s < 2 * LONG + TOURNE ? 2 * LONG + TOURNE - s : 0, but_ = Math.min(V, Math.sqrt(T * T + 2 * 7.5 * u)) * (1 - 0.72 * Math.min(1, Math.abs(e) / 1.6)); ici.v += Math.max(-13 * dt, Math.min(8.5 * dt, but_ - ici.v));
    } else ici.v = Math.max(0, ici.v - 17 * dt);
    ici.x += Math.sin(ici.cap) * ici.v * dt; ici.z += Math.cos(ici.cap) * ici.v * dt; figure.position.set(ici.x, 0, ici.z); figure.rotation.y = ici.cap; figure.userData.allure(ici.v / k);
  }
  let attente = false;
  function boucle() {
    if (attente || !vivant || nette || !charge) return;
    attente = true;
    requestAnimationFrame((t) => {
      attente = false;
      if (!vivant || !visible || document.hidden) return;
      const dt = Math.min(0.05, (t - t0) / 1000);
      t0 = t;
      if (tic(dt)) boucle();
    });
  }
  // une image ; renvoie « vrai » s'il en faut une autre
  function tic(dt) {
    if (voulu) { const v = voulu; voulu = null; construire(...v); }
    temps += dt;
    const bouge_ = figure && (allure || ici.v > 0); if (bouge_) avancer(dt);
    // le cadre : doucement vers ce qu'on regarde
    let bouge = false; const b = but();
    for (const k of ["y", "d", "haut", "large"]) { const e = b[k] - vue[k]; if (Math.abs(e) > 1e-3) { vue[k] += reduit ? e : e * (1 - Math.exp(-(k === "y" && figure?.userData.squelette.saut > 0.06 ? 15 : 4.2) * dt)); bouge = true; } }
    { const f = 1 - Math.exp(-(allure ? 9 : 5) * dt), av = allure ? ici.v * 0.13 : 0, ex = ici.x + Math.sin(ici.cap) * av - vise.x, ez = ici.z + Math.cos(ici.cap) * av - vise.z; if (Math.abs(ex) + Math.abs(ez) > 1e-4) { vise.x += ex * f; vise.z += ez * f; bouge = true; } }
    if (tourne && !glisse && !reduit && temps > libre) {
      if (!allure) { if (retour) { const e = ecart(0.38, angle); angle += e * (1 - Math.exp(-2.6 * dt)); if (Math.abs(e) < 0.05) retour = false; } else if (cadre === "pied") angle += dt * 0.24; else { const e = ecart(0.12 + 0.42 * Math.sin(temps * 0.5), angle); angle += e * (1 - Math.exp(-2.2 * dt)); } if (Math.abs(pente) > 1e-3) pente *= Math.exp(-0.6 * dt); }
      else az += dt * 0.10;
    }
    if (!allure || glisse) { if (!allure) { const e = ecart(ici.cap - angle, az); az += e * (glisse || reduit ? 1 : 1 - Math.exp(-5 * dt)); } } else angle = ici.cap - az;
    // il te suit du regard
    if (figure && moi && !allure) { const a = ecart(az, ici.cap); if (Math.abs(a) < 1.25) figure.userData.regarder((a + moi.x * 0.30) * 57.3, moi.y * 13, 0.3); } else if (figure && !allure && cadre !== "pied") { const a = ecart(az, ici.cap); if (Math.abs(a) < 1.1 && Math.sin(temps * 0.7) > -0.55) figure.userData.regarder(a * 57.3, 1, 0.3); }
    if (Math.abs(ecart(ici.cap - angle, az)) > 1e-4 || bouge || glisse || allure || !reduit) { placer(); sale = true; }
    // il respire, cligne des yeux, bouge (avec « moins d'animations » : seulement quand on lui demande un geste)
    if (figure && (!reduit || bouge_ || temps < occupe)) { figure.userData.animer(temps); voler(dt); sale = true; }
    if (sale) { dessiner(); sale = false; }
    return Boolean(!reduit || bouge_ || temps < occupe || bouge || voulu || glisse);
  }
  function construire(choix, mod, geste) {
    const avant = figure;
    let f;
    try { f = creerFigurine(choix, { qualite: "haute", brins: leger ? 0.45 : 1, ombrePlusTard: !nette, tissu: true, creature: mod ? (e) => mod.creerCreature(e) : null }); }
    catch (e) { console.warn("[pirate]", e); return; }
    figure = f; if (nette) Object.assign(vue, but());
    if (avant) { scene.remove(avant); avant.userData.liberer?.(); }
    scene.add(f); f.userData.suivre(true); f.position.set(ici.x, 0, ici.z); f.rotation.y = ici.cap;
    f.userData.allure(ici.v);
    f.userData.animer(temps); placer();
    { // la cape continue son mouvement quand on change autre chose ; une nouvelle retombe d'abord sur ses épaules
      const c0 = capes.places[0]; capes.retirer(porteur); Object.assign(porteur, { fig: f, u: f.userData, k: f.children[0].scale.x }); const c = capes.mettre(porteur, choix);
      if (c) { c.usure = 0; /* (ici, elle est neuve ; sur l'île, elle a vécu) */ if (c0 && !c0.neuf && c0.r) { for (const k of ["x", "a", "ep", "em"]) c[k].set(c0[k]); c.r = c0.r; c.neuf = false; c.graine = c0.graine; } else for (let i = 0; i < 50; i++) voler(1 / 40, temps + i / 40); }
      voler(0);
    }
    if (geste && !reduit) jouer(geste);
    sale = true;
    // l'ombre douce des creux, juste après (si on ne clique pas encore entre-temps)
    clearTimeout(ombre);
    if (f.userData.ombrer) ombre = setTimeout(() => { if (f === figure && vivant) { f.userData.ombrer(); sale = true; boucle(); } }, 180);
  }
  function montrer(choix, mod, geste = null) {
    if (nette) { construire(choix, mod, geste); return; }
    // le pirate se refait à la prochaine image (plusieurs clics de suite : une seule fois)
    voulu = [choix, mod, geste];
    if (visible) boucle();
  }
  function jouer(nom) { if (!figure) return; const d = figure.userData.jouer(nom); occupe = Math.max(occupe, temps + d + 0.4); boucle(); }
  function marcher(n) { const a = allure; allure = Number(n) || 0; if (allure && !a) az = ecart(az, 0); if (!allure && a) { angle = ecart(ici.cap, az); retour = true; libre = temps + 0.7; } else retour = false; /* (il s'arrête : l'appareil revient devant lui) */ occupe = temps + 1; boucle(); }
  function sauter() { if (!figure) return; const d = figure.userData.mouvements.sauter(ici.v > 3 ? 0.85 : 0.62); occupe = Math.max(occupe, temps + d + 0.4); boucle(); }
  function cadrer(nom) { cadre = CADRES[nom] ? nom : "pied"; if (nette) { Object.assign(vue, but()); placer(); } sale = true; boucle(); }
  // (pour les essais : une image fixe)
  let tImage = 0; function image(t = 1) { az = ici.cap - angle; vise.x = ici.x; vise.z = ici.z; cadreBouge = true; placer(); if (figure) { figure.userData.animer(t); temps = t; voler(Math.max(0, Math.min(0.05, t - tImage))); tImage = t; } dessiner(); }
  taille();
  return { montrer, image, tic, cadrer, marcher, sauter, jouer, pret, arreter() { vivant = false; clearTimeout(ombre); figure?.userData.liberer?.(); gOmbre.dispose(); mOmbre.dispose(); decor?.liberer(); ren.dispose(); } };
}

// ---------- petits outils ----------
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
// des choix complets et valides (un brouillon d'une ancienne version ne casse rien)
function complet(c) {
  return decoder(coder(c || {})) || { ...DEFAUT };
}
const majuscule = (t) => (t ? t[0].toUpperCase() + t.slice(1) : "");
function lireBrouillon() {
  try { const c = decoder(localStorage.getItem(CLE_BROUILLON) || ""); return c || null; } catch { return null; }
}
function garderBrouillon(c) {
  try { localStorage.setItem(CLE_BROUILLON, coder(c)); } catch {}
}
