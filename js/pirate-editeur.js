// « Crée ton pirate » : l'éditeur du pirate en 3D de chaque membre (js/pirate-3d.js), chargé seulement quand on
// arrive près de la partie. On choisit, la figurine change tout de suite ; « Garder mon pirate » l'envoie au bot (un petit
// code, rien d'autre). Sans connexion, on peut jouer avec : le brouillon reste sur cet appareil.
//   ouvrirEditeur(zone, ctx) → { maj() }
//   ctx : { connecte: () => bool, agir: (action, extra) => Promise<réponse du bot>, connexion: "/api/auth/login", reduit: bool }
import * as THREE from "./three-r170.module.min.js";
import { creerFigurine, creerSocle, chargerPirates } from "./pirate-3d.js";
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
  const marche = el("button", { class: "pir-geste", type: "button", "aria-pressed": "false", onclick: () => { const m = marche.getAttribute("aria-pressed") !== "true"; marche.setAttribute("aria-pressed", String(m)); sc.marcher(m); } }, "🥾 Marche");
  const gestes = el("div", { class: "pir-gestes", role: "group", "aria-label": "Le voir bouger" }, marche,
    el("button", { class: "pir-geste", type: "button", onclick: () => sc.jouer("frappe") }, "⚔️ Attaque"),
    el("button", { class: "pir-geste", type: "button", onclick: () => sc.jouer("fete") }, "🎉 Fête"));
  const vue = el("div", { class: "pir-vue carte" }, toile, aide, hasard, gestes);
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

// le studio du pirate : ses lumières et ses reflets (aussi pour les essais)
export function studio(scene, ren, ton = null) {
  // le studio, pour les reflets du vinyle : un ciel sombre, une grande boîte à lumière chaude, deux bandes roses et bleues
  const studio = new THREE.Scene();
  studio.add(new THREE.Mesh(new THREE.SphereGeometry(20, 24, 12), new THREE.MeshBasicMaterial({ side: THREE.BackSide, color: new THREE.Color(0.06, 0.045, 0.08) })));
  for (const [p, t, c] of [[[-2.6, 4.6, 4.2], [3.2, 3.2, 0.1], [2.2, 2.0, 1.8]], [[3.4, 2, 3.6], [3.6, 3.6, 0.1], [0.5, 0.56, 0.7]], [[2.6, 3.4, -3.4], [1.8, 1.8, 0.1], [2.0, 1.1, 1.7]], [[-2.8, 3, -3.2], [1.8, 1.8, 0.1], [0.8, 0.9, 1.2]], [[0, 6, 0], [4, 4, 0.1], [0.7, 0.7, 0.7]]]) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(...t), new THREE.MeshBasicMaterial({ color: new THREE.Color(...c) }));
    m.position.set(...p); m.lookAt(0, 1, 0); studio.add(m);
  }
  const pm = new THREE.PMREMGenerator(ren);
  scene.environment = pm.fromScene(studio, 0.035).texture;
  scene.environmentIntensity = ton?.env ?? 0.62;
  pm.dispose();
  const lampe = (p, couleur, force, ombre = false) => {
    const l = new THREE.DirectionalLight(new THREE.Color(...couleur), force);
    l.position.set(...p);
    if (ombre) {
      l.castShadow = true;
      l.shadow.mapSize.set(1024, 1024);
      Object.assign(l.shadow.camera, { left: -1.6, right: 1.6, top: 2.6, bottom: -0.6, near: 1, far: 14 });
      l.shadow.bias = -0.0004;
      l.shadow.radius = 9;
      l.shadow.blurSamples = 16;
    }
    scene.add(l);
    return l;
  };
  lampe([-2.6, 4.6, 4.2], [1, 0.93, 0.84], 2.7, true); // la clé
  lampe([3.4, 2.0, 3.6], [0.78, 0.85, 1], 0.55); // celle qui débouche les ombres
  lampe([2.6, 3.4, -3.4], [1, 0.62, 0.86], 2.3); // le contre-jour rose
  lampe([-2.8, 3.0, -3.2], [0.75, 0.8, 1], 0.9); // le contre-jour bleu
  lampe([0, 6, 0], [1, 1, 1], 0.35); // le dessus
  scene.add(new THREE.HemisphereLight(0xfff0e6, 0x3a2040, 0.35));
}

// ---------- la scène : le pirate sur son bout de pont, éclairé comme le studio Blender (une grande lumière chaude devant à
// gauche, deux contre-jours roses et bleus derrière, une petite lumière froide qui débouche les ombres) ; il tourne doucement.
// Pour son visage, ses cheveux et son chapeau, l'appareil s'approche et le pirate se balance au lieu de faire tout le tour.
//   .montrer(choix, mod, geste)  .cadrer("pied" | "visage" | "chapeau")  .marcher(oui)  .jouer("frappe" | "fete")  .pret (promesse)
const CADRES = { pied: { y: 0.98, d: 6.6, haut: 0.9, large: 0.92 }, visage: { y: 1.63, d: 3.1, haut: 0.2, large: 0.8 }, chapeau: { y: 1.74, d: 3.7, haut: 0.32, large: 0.8 } };
export function creerVue(toile, { reduit = false, tourne = true, angle: angle0 = 0.42, nette = false, ton = null } = {}) {
  const sans3d = (texte) => { toile.replaceWith(el("p", { class: "pir-sans3d", text: texte })); return { montrer() {}, arreter() {}, cadrer() {}, marcher() {}, jouer() {}, image() {}, pret: Promise.resolve(false) }; };
  let ren;
  try { ren = new THREE.WebGLRenderer({ canvas: toile, antialias: true, alpha: true, preserveDrawingBuffer: nette }); }
  catch { return sans3d("Ton navigateur ne peut pas afficher la 3D ici : tes choix sont quand même gardés."); }
  ren.setPixelRatio(nette ? 1 : Math.min(2, window.devicePixelRatio || 1));
  // (ACES : plus contrasté que AgX de three.js, c'est ce qui ressemble le plus au « AgX Punchy » de Blender)
  ren.toneMapping = ton?.agx ? THREE.AgXToneMapping : THREE.ACESFilmicToneMapping;
  ren.toneMappingExposure = ton?.expo ?? 1.0;
  ren.outputColorSpace = THREE.SRGBColorSpace;
  ren.shadowMap.enabled = true;
  ren.shadowMap.type = THREE.VSMShadowMap;
  const scene = new THREE.Scene();
  studio(scene, ren, ton);
  const pivot = new THREE.Group();
  scene.add(pivot);
  const cam = new THREE.PerspectiveCamera(26, 1, 0.1, 50);

  let figure = null, angle = angle0, visible = false, glisse = null, sale = true, vivant = true, t0 = performance.now(), voulu = null, ombre = 0, temps = 1, marche = false, libre = 0, socle = null, charge = false, occupe = 0;
  const vue = { ...CADRES.pied }; let but = CADRES.pied;
  // un petit mot pendant que les pièces du pirate arrivent (une seule fois)
  const mot = nette ? null : el("p", { class: "pir-charge", role: "status", text: "Ton pirate monte à bord…" });
  if (mot) toile.after(mot);
  const pret = chargerPirates("hd").then(() => {
    if (!vivant) return false;
    charge = true;
    mot?.remove();
    socle = creerSocle();
    scene.add(socle);
    sale = true;
    boucle();
    return true;
  }).catch((e) => { console.warn("[pirate]", e); if (mot) mot.textContent = "Ton pirate n'arrive pas : vérifie ta connexion, puis recharge la page. Tes choix sont gardés."; return false; });
  function placer() {
    // comme l'appareil du rendu Blender ; plus loin quand l'image est étroite (le haut-de-forme et la plume compris)
    const d = vue.d * Math.max(1, vue.large / cam.aspect);
    cam.position.set(0, vue.y + vue.haut * (d / vue.d), d);
    cam.lookAt(0, vue.y, 0);
  }
  function taille() {
    const l = toile.clientWidth || toile.width || 400, h = toile.clientHeight || toile.height || 500;
    ren.setSize(l, h, false);
    cam.aspect = l / h;
    cam.updateProjectionMatrix();
    placer();
    sale = true;
  }
  if (!nette) {
    new ResizeObserver(taille).observe(toile);
    new IntersectionObserver((e) => { visible = e.some((x) => x.isIntersecting); if (visible) boucle(); }, { rootMargin: "100px" }).observe(toile);
    toile.addEventListener("pointerdown", (e) => { glisse = { x: e.clientX, a: angle }; toile.setPointerCapture?.(e.pointerId); });
    toile.addEventListener("pointermove", (e) => { if (!glisse) return; angle = glisse.a + (e.clientX - glisse.x) * 0.012; sale = true; boucle(); });
    const lacher = () => { if (glisse) libre = temps + 4; glisse = null; };
    toile.addEventListener("pointerup", lacher);
    toile.addEventListener("pointercancel", lacher);
  } else visible = true;

  let attente = false;
  function boucle() {
    if (attente || !vivant || nette || !charge) return;
    attente = true;
    requestAnimationFrame((t) => {
      attente = false;
      if (!vivant || !visible || document.hidden) return;
      if (voulu) { const v = voulu; voulu = null; construire(...v); }
      const dt = Math.min(0.05, (t - t0) / 1000);
      t0 = t;
      temps += dt;
      // le cadre : doucement vers ce qu'on regarde
      let bouge = false;
      for (const k of ["y", "d", "haut", "large"]) { const e = but[k] - vue[k]; if (Math.abs(e) > 1e-3) { vue[k] += reduit ? e : e * (1 - Math.exp(-4.5 * dt)); bouge = true; } }
      if (bouge) { placer(); sale = true; }
      if (tourne && !glisse && !reduit && temps > libre) {
        if (but === CADRES.pied) angle += dt * 0.35;
        else { const cible = 0.12 + 0.5 * Math.sin(temps * 0.55), e = Math.atan2(Math.sin(cible - angle), Math.cos(cible - angle)); angle += e * (1 - Math.exp(-2.4 * dt)); }
        sale = true;
      }
      // il respire, cligne des yeux, bouge (avec « moins d'animations » : seulement quand on lui demande un geste)
      if (figure && (!reduit || marche || temps < occupe)) { figure.userData.animer(temps); sale = true; }
      if (sale) { pivot.rotation.y = angle; ren.render(scene, cam); sale = false; }
      if (!reduit || marche || temps < occupe || bouge || voulu || glisse) boucle();
    });
  }
  function construire(choix, mod, geste) {
    const avant = figure;
    let f;
    try { f = creerFigurine(choix, { qualite: "haute", ombrePlusTard: !nette, creature: mod ? (e) => mod.creerCreature(e) : null }); }
    catch (e) { console.warn("[pirate]", e); return; }
    figure = f;
    if (avant) { pivot.remove(avant); avant.userData.liberer?.(); }
    pivot.add(f);
    f.userData.allure(marche ? 1.35 : 0);
    f.userData.animer(temps);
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
  function marcher(oui) { marche = Boolean(oui); figure?.userData.allure(marche ? 1.35 : 0); occupe = temps + 1; boucle(); }
  function cadrer(nom) { but = CADRES[nom] || CADRES.pied; if (nette) { Object.assign(vue, but); placer(); } sale = true; boucle(); }
  // (pour les essais : une image fixe)
  function image() { pivot.rotation.y = angle; figure?.userData.animer?.(1); ren.render(scene, cam); }
  taille();
  return { montrer, image, cadrer, marcher, jouer, pret, arreter() { vivant = false; clearTimeout(ombre); figure?.userData.liberer?.(); socle?.userData.liberer?.(); ren.dispose(); } };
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
