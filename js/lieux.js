// LES LIEUX : la VF 1.0 n'est plus une longue page. On arrive en mer (js/monde.js) ; en faisant défiler, on vogue d'île en île.
// Chaque île est une rubrique du site : le Phare (le Live), la flotte (l'Aventure), l'île aux Champignons (les Jeux), Port Barhaw
// (la Commu). On entre dans une île : ses parties sont là, une à la fois, avec des onglets ; puis on reprend la mer.
// Les adresses ne changent pas : #chaine, #faille, #valorant, #grandline-veyzo… ouvrent directement la bonne île.
// Sans 3D (vieil appareil, WebGL coupé), les mêmes lieux avec une image à la place de la mer. Avec « réduire les animations » :
// pas de voyage de caméra, on passe d'un lieu à l'autre en fondu, sur une image fixe.
const $ = (id) => document.getElementById(id);
const html = document.documentElement;
const borne = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
function el(nom, attrs = {}, ...enfants) {
  const n = document.createElement(nom);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === null || v === undefined || v === false) continue;
    if (k === "class") n.className = v; else if (k === "text") n.textContent = v; else if (k.startsWith("on")) n.addEventListener(k.slice(2), v); else n.setAttribute(k, v === true ? "" : v);
  }
  for (const e of enfants.flat()) if (e !== null && e !== undefined && e !== false) n.append(e);
  return n;
}

// l'ordre du voyage ; « cadre » : la vue une fois entré (écran large, puis téléphone) : la caméra, ce qu'elle regarde, l'ouverture
const LIEUX = [
  { id: "live", etape: 1, nom: "Le Phare", dans: "Au Phare", cadre: { l: [[-70, 13, -34], [-99, 15.5, -61], 40], p: [[-74, 13, -28], [-98, 11, -58], 58] } },
  { id: "aventure", etape: 2, nom: "GRAND LINE", dans: "Sur GRAND LINE", cadre: { l: [[-58, 5.2, -154], [-74.4, -1.6, -200], 44], p: [[-125, 6, -125], [-77.8, -19.8, -205.1], 58] } },
  { id: "jeux", etape: 3, nom: "L'Île aux Champignons", dans: "Sur l'Île aux Champignons", cadre: { l: [[139, 7.4, -140], [166, 5.4, -169], 44], p: [[137, 8, -134], [166, 3.6, -165], 58] } },
  { id: "commu", etape: 4, nom: "Port Barhaw", dans: "À Port Barhaw", cadre: { l: [[47, 7.2, -57], [66, 5.6, -95], 44], p: [[48, 8.4, -56], [65, 2.6, -92], 58] } },
];
const ETAPES = 5;

export function creerLieux(api) {
  const { rubriques, reduit, jouerSon = () => {}, merSon = () => {}, prechargerSons = () => {}, donnees, compte = () => null, agir = async () => ({ erreur: "reseau" }) } = api;
  for (const l of LIEUX) l.parties = rubriques.find((r) => r.id === l.id)?.liens || [];
  const main = $("contenu"), voyage = $("voyage"), etapes = [...document.querySelectorAll(".etape")];
  const parties = [...main.querySelectorAll(":scope > section")];
  let ouvert = false, mode = "mer", etape = 0, partie = null, monde = null, chargement = null, posMer = 0, ecoutes = null, sansTrois = false;

  // ---------- les adresses ----------
  const liensDe = (l) => l.parties.map((id) => document.querySelector(`#nav a[data-lien="${id}"]`)).filter((a) => a && !a.hidden && !$(a.dataset.lien)?.hidden);
  function partieDe(hash) {
    let id = "";
    try { id = decodeURIComponent(hash.replace(/^#/, "")); } catch { return null; }
    if (!id || id === "accueil" || id === "contenu" || id === "monde") return null;
    if (/^grandline(-|$)/.test(id) || id === "la-traversee" || id === "traversee") return "grandline";
    const s = $(id)?.closest("main#contenu > section");
    return s && s.id !== "accueil" && !s.hidden ? s.id : null;
  }
  const lieuDe = (id) => LIEUX.find((l) => l.parties.includes(id)) || LIEUX[id === "tournoi" || id === "mer" ? 0 : 3];

  // ---------- la mer : le défilement décide où l'on est ----------
  const hauteur = () => Math.max(1, voyage.offsetHeight - innerHeight);
  const uDe = (y) => borne(y / hauteur()) * (ETAPES - 1);
  let arret = 0, fondu = 0;
  function montrerEtape(k) {
    if (k === etape && etapes[k]?.classList.contains("ici")) return;
    etape = k;
    html.dataset.etape = String(k);
    etapes.forEach((e, i) => e.classList.toggle("ici", i === k));
    for (const b of document.querySelectorAll("#route button")) b.setAttribute("aria-current", String(Number(b.dataset.vers) === k));
    marquerMenu();
    if (ensemble) ensemble.etape(k);
  }
  function marquerMenu() {
    const id = LIEUX.find((l) => l.etape === etape)?.id;
    for (const r of document.querySelectorAll("#nav .rubrique")) r.classList.toggle("ici", r.dataset.rubrique === id && ouvert);
    const a = document.querySelector("#nav .nav-accueil");
    if (a && ouvert) a.setAttribute("aria-current", String(mode === "mer" && etape === 0));
  }
  function surDefilement() {
    if (!ouvert) return;
    if (mode === "dedans") {
      const collee = scrollY > seuil - 2, c = cachee();
      if (collee !== colles) { colles = collee; onglets?.classList.toggle("collee", collee); }
      if (c !== etaitCachee) { etaitCachee = c; regler(); }
      return;
    }
    const u = uDe(scrollY);
    if (fondu) return;
    // sans 3D, il y a une image par étape : on passe de l'une à l'autre en fondu
    if (sansTrois) { if (Math.round(u) !== etape) fondre(() => montrerEtape(Math.round(uDe(scrollY)))); return; }
    const avant = etape;
    montrerEtape(Math.round(u));
    if (reduit.matches || !monde) { if (monde && etape !== avant) { monde.aller(etape, { net: true }); regler(); } return; }
    // la caméra suit le doigt ; dès qu'on s'arrête, elle se pose sur l'île la plus proche
    monde.aller(u);
    clearTimeout(arret);
    arret = setTimeout(() => { if (mode === "mer" && monde) monde.aller(Math.round(uDe(scrollY))); }, 220);
  }
  const yDe = (k) => Math.round((k / (ETAPES - 1)) * hauteur());
  // aller à une étape depuis un bouton : on vogue si c'est la voisine, sinon un fondu (sans traverser toute la mer)
  function voguer(k, { net = false } = {}) {
    if (mode === "dedans") { quitter(k); return; }
    const loin = Math.abs(k - (monde ? monde.position : etape)) > 1.3;
    if (!net && !loin && !reduit.matches) { scrollTo({ top: yDe(k), behavior: "smooth" }); return; }
    fondre(() => { scrollTo({ top: yDe(k), behavior: "instant" }); montrerEtape(k); monde?.aller(k, { net: true }); if (reduit.matches) regler(); });
  }
  function fondre(f) {
    clearTimeout(fondu);
    html.classList.add("monde-fondu");
    fondu = setTimeout(() => { f(); fondu = setTimeout(() => { fondu = 0; html.classList.remove("monde-fondu"); surDefilement(); }, 60); }, reduit.matches ? 0 : 240);
  }

  // ---------- entrer dans une île ----------
  const cadreDe = (l) => (innerWidth / innerHeight < 0.85 ? l.cadre.p : l.cadre.l);
  function entrer(id, { premier = false } = {}) {
    const lieu = lieuDe(id), change = mode !== "dedans" || lieuDe(partie || "") !== lieu, avant = partie;
    if (mode === "mer") posMer = premier ? null : lieu.etape;
    mode = "dedans"; partie = id;
    html.classList.add("monde-dedans"); html.dataset.lieu = lieu.id;
    for (const s of parties) s.classList.toggle("lieu-ici", s.id === id);
    montrerEtape(lieu.etape);
    rendreTete(lieu, id);
    for (const a of document.querySelectorAll("#nav a[data-lien]")) { if (a.dataset.lien === id) a.setAttribute("aria-current", "true"); else a.removeAttribute("aria-current"); }
    if (monde) { monde.aller(lieu.etape, { net: premier || reduit.matches || Math.abs(monde.position - lieu.etape) > 1.3 }); monde.cadrer(cadreDe(lieu), { net: premier || reduit.matches }); }
    if (change && !premier) jouerSon("souffle");
    // la page : en haut de l'île la première fois ; d'un onglet à l'autre, on garde le haut des onglets
    const cible = location.hash.length > 1 ? $(decodeURIComponent(location.hash.slice(1))) : null;
    const dedans = cible && cible !== $(id) && $(id).contains(cible);
    mesurerSeuil();
    const hauteurPage = change ? 0 : Math.min(scrollY, seuil);
    scrollTo({ top: hauteurPage, behavior: "instant" });
    // l'arbre à chats, les scènes 3D : la page a changé de taille (on le leur dit une fois l'île affichée, pour ne pas la retarder)
    requestAnimationFrame(() => setTimeout(() => dispatchEvent(new Event("resize"))));
    if (dedans) requestAnimationFrame(() => requestAnimationFrame(() => cible.scrollIntoView({ block: "start", behavior: "instant" })));
    // arrivé par un lien direct (« /#faille ») : le navigateur descend de lui-même jusqu'à la partie, une fois la page chargée ;
    // on revient en haut de l'île, tant que personne n'a touché à rien
    else if (premier) rester();
    if (!premier && avant !== id) { const t = $(id).querySelector("h2, h3"); if (t) { t.tabIndex = -1; t.focus({ preventScroll: true }); } }
    etaitCachee = null;
    surDefilement();
  }
  function rester() {
    const c = new AbortController(), fin = () => c.abort(); let n = 0;
    for (const e of ["wheel", "touchstart", "pointerdown", "keydown"]) addEventListener(e, fin, { passive: true, signal: c.signal });
    addEventListener("scroll", () => { if (mode !== "dedans" || n++ > 5) fin(); else if (scrollY) scrollTo({ top: 0, behavior: "instant" }); }, { passive: true, signal: c.signal });
    // (pendant que la 3D se prépare, la page peut rester un moment sans être redessinée, et le navigateur ne descend qu'à ce
    // moment-là : on attend deux images, puis une demi-seconde)
    const bientot = () => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(fin, 500)));
    if (document.readyState === "complete") bientot(); else addEventListener("load", bientot, { signal: c.signal });
  }
  function sortir({ vers = null, premier = false } = {}) {
    if (mode === "mer" && !premier) { if (vers !== null) voguer(vers); return; }
    const k = vers ?? posMer ?? (partie ? lieuDe(partie).etape : 0);
    mode = "mer"; partie = null;
    html.classList.remove("monde-dedans"); delete html.dataset.lieu;
    for (const s of parties) s.classList.remove("lieu-ici");
    for (const a of document.querySelectorAll("#nav a[data-lien]:not(.nav-accueil)")) a.removeAttribute("aria-current");
    monde?.cadrer(null, { net: reduit.matches });
    mesurerMarges();
    scrollTo({ top: yDe(k), behavior: "instant" });
    const d = etape; montrerEtape(k);
    if (monde && Math.abs(d - k) > 1) monde.aller(k, { net: true }); else monde?.aller(k, { net: reduit.matches });
    dispatchEvent(new Event("resize"));
    regler();
    marquerMenu();
  }
  function quitter(vers = null) {
    if (location.hash) history.pushState(null, "", location.pathname + location.search);
    sortir({ vers });
  }
  // le haut d'une île : son nom et « Reprendre la mer », posés sur la mer ; puis les vagues et les onglets, en haut de la page.
  // (le nom et le bouton sont à part de <main> : coupé sur les côtés et porté par la marée, il laissait passer les clics à travers)
  let haut = null, onglets = null;
  function rendreTete(lieu, id) {
    if (!haut) {
      haut = el("div", { class: "lieu-haut" }, el("div", { class: "lieu-titre" }, el("p", { class: "lieu-nom" }), el("button", { class: "lieu-retour", type: "button", onclick: () => quitter() }, el("span", { class: "lieu-retour-voile", "aria-hidden": "true" }), "Reprendre la mer")));
      onglets = el("div", { class: "lieu-barre" }, el("button", { class: "lieu-mer", type: "button", "aria-label": "Reprendre la mer", title: "Reprendre la mer", onclick: () => quitter(), ontransitionend: (e) => { if (e.propertyName === "width") centrer(); } }, el("span", { class: "lieu-retour-voile", "aria-hidden": "true" })), el("nav", { class: "lieu-onglets", onscroll: bords }));
      main.before(haut);
      main.prepend(el("div", { class: "lieu-vagues", "aria-hidden": "true" }, el("i"), el("i"), el("i")), onglets);
      main.append(el("div", { class: "lieu-suite", id: "lieu-suite" }));
    }
    const nom = haut.querySelector(".lieu-nom");
    if (nom.dataset.lieu !== lieu.id) { nom.dataset.lieu = lieu.id; allumerTexte(nom, lieu.nom); }
    rendreOnglets(lieu, id);
  }
  // la hauteur de page à partir de laquelle les onglets se collent sous l'en-tête (le petit bouton de retour apparaît alors)
  let seuil = 0, colles = false, etaitCachee = null;
  function mesurerSeuil() { seuil = Math.max(0, main.offsetTop - ($("entete")?.offsetHeight || 74)); }
  // l'onglet de la partie au milieu de la rangée (aussi quand le petit bouton de retour apparaît : il prend sa place à gauche)
  function centrer() {
    const z = onglets.querySelector(".lieu-onglets"), o = z.querySelector('[aria-current="page"]');
    if (o) z.scrollLeft = o.offsetLeft - z.offsetLeft - (z.clientWidth - o.offsetWidth) / 2;
    bords();
  }
  // les bords des onglets : ils s'effacent du côté où il en reste à voir
  function bords() {
    const z = onglets?.querySelector(".lieu-onglets"); if (!z) return;
    z.classList.toggle("suite-gauche", z.scrollLeft > 6); z.classList.toggle("suite-droite", z.scrollLeft + z.clientWidth < z.scrollWidth - 6);
  }
  const nomDe = (a) => [...a.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent).join(" ").trim();
  function rendreOnglets(lieu, id) {
    const z = onglets.querySelector(".lieu-onglets"), liens = liensDe(lieu);
    z.setAttribute("aria-label", lieu.dans);
    // (les données arrivent toutes les minutes : on ne refait les onglets que s'ils ont changé, et sans jamais bouger la page)
    const signe = [id, ...liens.map((a) => a.dataset.lien + [...a.children].map((c) => (c.hidden ? "" : c.textContent)).join())].join("|");
    if (z.dataset.signe !== signe) {
      z.dataset.signe = signe;
      z.replaceChildren(...liens.map((a) => copieLien(a, { class: "lieu-onglet", "aria-current": a.dataset.lien === id ? "page" : null })));
      centrer();
    }
    // la partie d'après dans l'île (Jeu live et Manga ont leur propre page : on les trouve dans les onglets)
    const ici = liens.findIndex((a) => a.dataset.lien === id), suivant = liens.slice(ici + 1).find((a) => a.getAttribute("href").startsWith("#"));
    const s = $("lieu-suite"), prochain = LIEUX[LIEUX.indexOf(lieu) + 1];
    const verb = (nom) => (nom === "Port Barhaw" || nom === "GRAND LINE" ? nom : nom.replace(/^L(e |')/, (m) => (m === "Le " ? "le " : "l'")));
    const suite = suivant ? el("a", { class: "btn btn-plein", href: suivant.getAttribute("href"), text: `Ensuite : ${nomDe(suivant)}` })
      : prochain ? el("button", { class: "btn btn-plein", type: "button", onclick: () => quitter(prochain.etape), text: `Voguer vers ${verb(prochain.nom)}` }) : null;
    s.replaceChildren(...[suite, el("button", { class: suite ? "btn btn-contour" : "btn btn-plein", type: "button", onclick: () => quitter(), text: "Reprendre la mer" })].filter(Boolean));
  }
  // le même lien que dans le menu : son objet, son nom, sa pastille « Live »
  function copieLien(a, attrs) {
    const n = el("a", { href: a.getAttribute("href"), ...attrs });
    for (const c of a.childNodes) { if (c.nodeType === 1 && (c.classList.contains("lien-desc") || c.hidden || c.classList.contains("compteur-v3"))) continue; const k = c.cloneNode(true); k.removeAttribute?.("id"); if (k.classList?.contains("lien-icone")) k.className = "lien-objet"; n.append(k); }
    return n;
  }
  // un nom peint en lettres de l'enseigne : il s'allume lettre par lettre quand on arrive
  function allumerTexte(z, texte) {
    z.setAttribute("aria-label", texte);
    z.replaceChildren(...texte.split(" ").map((mot, m, t) => el("span", { class: "mot", "aria-hidden": "true" }, [...mot].map((c, k) => el("i", { style: `--i:${t.slice(0, m).join(" ").length + k}`, text: c })))).flatMap((x, k) => (k ? [" ", x] : [x])));
  }

  // ---------- ce qui se passe dans chaque île, en ce moment ----------
  let enLive = null;
  const nombre = (n) => Number(n || 0).toLocaleString("fr-FR");
  function rendreEtats() {
    const d = donnees() || {}, c = d.chaine || {}, live = Boolean(c.enLive), amis = (d.amis || []).filter((a) => a.enLive);
    const dire = (id, texte, vif = false) => { const z = $(id); if (!z) return; z.textContent = texte; z.classList.toggle("vif", vif); z.hidden = !texte; };
    dire("etat-live", live ? `Allumé : Liliano est en live${c.jeu ? ` sur ${c.jeu}` : ""}${c.viewers ? `, ${nombre(c.viewers)} viewers` : ""}` : d.rediff?.enCours ? "Éteint pour l'instant, mais la rediff tourne en attendant" : "Éteint pour l'instant", live);
    const g = d.grandline;
    dire("etat-aventure", g?.actif && g.cible ? `Barhaw fait route vers ${g.cible.nom}, étape ${g.etape} sur ${g.etapes}` : "");
    const boss = d.bosslive?.combat || d.chasse?.boss;
    dire("etat-jeux", d.faille?.enGame?.length ? `${d.faille.enGame.length} ${d.faille.enGame.length > 1 ? "potes en game" : "pote en game"} en ce moment` : boss?.nom ? `Le boss de la semaine : ${boss.nom}` : "", Boolean(d.faille?.enGame?.length));
    dire("etat-commu", amis.length ? `${amis.length > 1 ? `${amis.length} potes sont en live` : `${amis[0].nom} est en live`}${d.discord?.enLigne ? `, ${nombre(d.discord.enLigne)} en ligne sur le Discord` : ""}` : d.discord?.enLigne ? `${nombre(d.discord.enLigne)} en ligne sur le Discord, sur ${nombre(d.discord.membres)}` : "", amis.length > 0);
    // pendant un live, l'arrivée le dit, et regarder le live passe avant le voyage
    dire("etat-accueil", live ? `Liliano est en live${c.jeu ? ` sur ${c.jeu}` : ""}${c.viewers ? `, ${nombre(c.viewers)} viewers` : ""}` : "", live);
    const b = $("etape-live-lien"), depart = $("etape-depart");
    if (b && depart) { b.hidden = !live; depart.classList.toggle("btn-plein", !live); depart.classList.toggle("btn-contour", live); }
    html.classList.toggle("phare-allume", live);
    if (live && enLive === false) bouquet(6); // il vient de commencer, sous nos yeux
    if (donnees() && !d.horsLigne) enLive = live;
    if (monde) { monde.direct(live); if (d.discord?.membres) monde.fenetres(borne(0.35 + (d.discord.enLigne / d.discord.membres) * 1.1, 0.35, 0.95)); }
    for (const l of LIEUX) {
      const z = document.querySelector(`.etape[data-lieu="${l.id}"] .etape-liens`);
      if (!z) continue;
      const cle = liensDe(l).map((a) => a.outerHTML.length + a.dataset.lien).join();
      if (z.dataset.cle === cle) continue;
      z.dataset.cle = cle;
      z.replaceChildren(...liensDe(l).map((a) => el("li", {}, copieLien(a, { class: "etape-lien" }))));
    }
    if (mode === "dedans" && onglets) rendreOnglets(lieuDe(partie), partie);
    mesurerMarges();
  }

  // sur un téléphone, le texte est en bas : de combien la vue doit remonter, à chaque étape, pour que l'île tienne au-dessus
  function mesurerMarges() {
    if (!monde || mode === "dedans") return;
    const h = innerHeight, etroit = innerWidth / h < 0.85;
    monde.marges(etapes.map((e, k) => (etroit ? borne((k ? 0.72 : 0.64) - e.offsetTop / h, 0, [0.04, 0.12, 0.18, 0.16, 0.16][k]) : 0)));
    if (reduit.matches && !cachee()) regler();
  }

  // ---------- la 3D ----------
  const cachee = () => document.hidden || !ouvert || (mode === "dedans" && scrollY > innerHeight * 0.62) || html.classList.contains("gl-salle-ouverte") || html.classList.contains("tv-ouverte") || (mode === "mer" && scrollY > voyage.offsetHeight + innerHeight * 0.2);
  // on entend la mer pendant le voyage (si les sons du site sont allumés) ; dans une île, elle se tait
  let entendue = false;
  const SONS = ["mer", "br-at-foudre-crepite", "cr-plouf", "br-onde", "br-feux"];
  const enMer = () => ouvert && mode === "mer" && !cachee();
  function regler() {
    if (enMer() !== entendue && !html.classList.contains("gl-salle-ouverte")) { entendue = enMer(); merSon(entendue); }
    if (!monde) return;
    if (cachee() || reduit.matches) monde.arreter(); else monde.demarrer();
    if (reduit.matches && !cachee()) monde.figer();
  }
  function troisPossible() {
    try { const c = document.createElement("canvas"); const g = c.getContext("webgl2", { failIfMajorPerformanceCaveat: true }); if (!g) return false; g.getExtension("WEBGL_lose_context")?.loseContext(); return true; } catch { return false; }
  }
  async function charger() {
    if (monde || chargement || sansTrois) return;
    if (!troisPossible() || navigator.connection?.saveData) { sansTrois = true; html.classList.add("monde-image-seule"); return; }
    chargement = (async () => {
      const { creerMonde } = await import("/js/monde.js");
      const toile = $("monde-toile");
      const m = await creerMonde(toile, { calme: reduit.matches, neige: enHiver() });
      if (!ouvert) { m.detruire(); return; }
      m.surPerte = () => { sansTrois = true; html.classList.add("monde-image-seule"); html.classList.remove("monde-pret", "monde-pose"); monde = null; };
      m.aller(mode === "dedans" ? lieuDe(partie).etape : uDe(scrollY), { net: true });
      if (mode === "dedans") m.cadrer(cadreDe(lieuDe(partie)), { net: true });
      // d'abord ce qu'on voit tout de suite ; le reste des îles ensuite, une par une, sans bloquer la page
      const ici = mode === "dedans" ? lieuDe(partie).etape : Math.round(uDe(scrollY));
      const vite = { 0: ["port"], 1: ["phare"], 2: ["cristal"], 3: ["champignons"], 4: ["port"] }[ici];
      await Promise.all([m.poserLettres(), m.flotte().catch(() => {}), m.charger(vite)]);
      monde = m;
      rendreEtats();
      m.taille();
      m.dessinerUneFois();
      if (!m.visible() && !m.simplifier()) { monde = null; m.detruire(); throw new Error("image vide"); }
      html.classList.add("monde-pret");
      noel?.maj();
      setTimeout(() => { if (ouvert && monde) html.classList.add("monde-pose"); }, 1100); // l'image d'attente reste dessous le temps du fondu
      m.allumer(reduit.matches ? -60 : undefined);
      regler();
      prechargerSons(SONS);
      if (FETES.some(([a, b]) => Date.now() >= a && Date.now() < b)) setTimeout(bouquet, 3600);
      else if (enLive && !dejaFete(donnees()?.chaine?.depuis)) setTimeout(() => bouquet(4), 3600);
      const souffler = () => new Promise((ok) => ("requestIdleCallback" in window ? requestIdleCallback(ok, { timeout: 900 }) : setTimeout(ok, 160)));
      for (const nom of ["phare", "port", "cristal", "champignons", "tresor", "arbre"]) { if (vite.includes(nom)) continue; await souffler(); await m.charger([nom]); if (reduit.matches) regler(); }
      await souffler(); await m.alliance().catch(() => {});
      await souffler(); await m.poserBarques().catch(() => {});
      brancherEnsemble();
      if (reduit.matches) regler();
    })().catch((e) => { console.warn("[monde]", e); sansTrois = true; html.classList.add("monde-image-seule"); });
    await chargement;
  }

  // ---------- on se voit : chaque visiteur est une barque à lanterne ; rien n'est gardé, personne n'est nommé ----------
  const FORMES = ["boule", "anneau", "palmier", "coeur"];
  let ensemble = null;
  function brancherEnsemble() {
    if (ensemble || !monde) return;
    const zone = $("presence");
    const dire = (n) => { if (!zone) return; zone.hidden = false; zone.textContent = n > 1 ? `${nombre(n)} lanternes en mer` : "Ta lanterne est en mer"; };
    const adresse = donnees()?.monde?.adresse;
    const moi = { id: 0, etape, place: Math.random(), couleur: Math.floor(Math.random() * 6), moi: true };
    const autres = new Map();
    let ws = null, essais = 0, minuteur = 0, dernierFeu = 0;
    const maj = () => { monde?.barques([moi, ...autres.values()]); dire(1 + autres.size); };
    const envoyer = (x) => { if (ws?.readyState === 1) ws.send(JSON.stringify(x)); };
    function brancher() {
      if (!/^wss:\/\//.test(adresse || "") || document.hidden || !ouvert) return;
      try { ws = new WebSocket(adresse); } catch { return; }
      ws.onopen = () => { essais = 0; envoyer({ t: "ici", e: moi.etape, p: Math.round(moi.place * 999), c: moi.couleur }); };
      ws.onmessage = (ev) => {
        let m; try { m = JSON.parse(ev.data); } catch { return; }
        const noter = ([id, e, p, c]) => { if (id === moi.id) return; const a = autres.get(id) || { id }; Object.assign(a, { etape: e, place: p / 999, couleur: c }); autres.set(id, a); };
        if (m.t === "tous") { moi.id = m.moi; autres.clear(); (m.l || []).forEach(noter); maj(); }
        else if (m.t === "lot") {
          (m.b || []).forEach(noter); for (const id of m.x || []) autres.delete(id);
          if (m.b || m.x) maj();
          for (const [id, x, y, z, f, c] of m.f || []) if (id !== moi.id) monde?.fusee(x, y, z, { forme: FORMES[f] || "boule", couleur: c });
        }
      };
      ws.onclose = () => { ws = null; autres.clear(); maj(); clearTimeout(minuteur); if (ouvert && essais < 8) minuteur = setTimeout(brancher, Math.min(60_000, 2500 * 2 ** essais++)); };
    }
    document.addEventListener("visibilitychange", () => { if (document.hidden) { clearTimeout(minuteur); minuteur = setTimeout(() => { if (document.hidden) ws?.close(); }, 60_000); } else if (!ws) { essais = 0; brancher(); } });
    ensemble = {
      etape(k) { moi.etape = k; maj(); envoyer({ t: "ici", e: k, p: Math.round(moi.place * 999), c: moi.couleur }); },
      feu(x, y, z, forme) {
        const t = Date.now(); if (t - dernierFeu < 700) return false; dernierFeu = t;
        const c = Math.floor(Math.random() * 6);
        monde?.fusee(x, y, z, { forme: FORMES[forme], couleur: c });
        envoyer({ t: "feu", x: Math.round(x), y: Math.round(y), z: Math.round(z), f: forme, c });
        jouerSon("br-onde", { volume: 0.4 }); setTimeout(() => jouerSon("br-feux", { volume: 0.5 }), 1200);
        return true;
      },
      fermer() { clearTimeout(minuteur); ws?.close(); },
    };
    maj();
    brancher();
  }
  // le ciel se touche : une fusée part, et tout le monde la voit
  let formes = 0;
  function tirer(point) {
    if (!monde || reduit.matches) return;
    const p = point || monde.auHasard();
    if (ensemble) ensemble.feu(p.x, p.y, p.z, formes++ % 4); else monde.fusee(p.x, p.y, p.z, {});
  }

  // les soirs de fête (l'ouverture de la VF 1.0, le nouvel an), et quand un live commence : un bouquet au-dessus de l'enseigne
  const FETES = [["2026-12-22T20:30:00Z", "2026-12-23T02:00:00Z"], ["2026-12-24T17:00:00Z", "2026-12-25T23:00:00Z"], ["2026-12-31T22:59:00Z", "2027-01-01T03:00:00Z"]].map((x) => x.map((d) => Date.parse(d)));
  // arriver pendant un live : quatre fusées, une seule fois par live et par visite
  function dejaFete(depuis) { try { const cle = `barhaw-fusees:${depuis || "live"}`; if (sessionStorage.getItem(cle)) return true; sessionStorage.setItem(cle, "vu"); } catch { /* sans stockage : tant pis */ } return false; }
  function bouquet(nb = 11) {
    if (!monde || reduit.matches) return;
    let k = 0;
    const suite = () => {
      if (!monde || cachee() || k >= nb) return;
      const p = monde.auHasard(); monde.fusee(p.x, p.y, p.z, { forme: k === nb - 1 ? "coeur" : FORMES[k % 3], couleur: k });
      jouerSon("br-feux", { volume: 0.3, retard: 1.2 }); k++;
      setTimeout(suite, 520 + Math.random() * 420);
    };
    suite();
  }

  // ---------- Noël 2026 : la neige, du 24 au dimanche 27 ; et un cadeau par membre, quand le bot dit qu'ils sont là ----------
  const HIVER = ["2026-12-24T10:00:00Z", "2026-12-27T23:00:00Z"].map((d) => Date.parse(d));
  const enHiver = () => Date.now() >= HIVER[0] && Date.now() < HIVER[1];
  let noel = null, noelDemande = false;
  function feterNoel() {
    if (noel) { noel.maj(); return; }
    if (noelDemande || !donnees()?.noel) return;
    noelDemande = true;
    import("/js/noel.js").then((x) => { noel = x.creerNoel({ donnees, compte, agir, jouerSon, reduit, monde: () => monde, enMer: () => ouvert && mode === "mer" && etape === 0 }); noel.maj(); }).catch(() => {});
  }

  // ---------- ouvrir, fermer ----------
  function ouvrir() {
    if (ouvert) return;
    ouvert = true;
    html.classList.add("monde");
    html.classList.toggle("monde-hiver", enHiver());
    ecoutes = new AbortController();
    const o = { signal: ecoutes.signal }, passif = { ...o, passive: true };
    addEventListener("scroll", surDefilement, passif);
    addEventListener("hashchange", () => router(), o);
    addEventListener("popstate", () => { if (!location.hash) router(); }, o);
    document.addEventListener("visibilitychange", regler, o);
    // la salle 3D de GRAND LINE, La Traversée… : la mer s'arrête tant qu'elles couvrent l'écran (une seule 3D à la fois)
    { let avant = null; const v = new MutationObserver(() => { const c = cachee(); if (c !== avant) { avant = c; regler(); } }); v.observe(html, { attributes: true, attributeFilter: ["class"] }); ecoutes.signal.addEventListener("abort", () => v.disconnect()); }
    // un lien du menu apparaît ou disparaît (une partie qui s'ouvre, une pastille « Live ») : les onglets et les îles suivent
    { let prevu = 0; const v = new MutationObserver(() => { prevu ||= requestAnimationFrame(() => { prevu = 0; if (ouvert) rendreEtats(); }); }); v.observe($("nav"), { subtree: true, childList: true, attributes: true, attributeFilter: ["hidden"] }); ecoutes.signal.addEventListener("abort", () => v.disconnect()); }
    if ("ResizeObserver" in window) { const r = new ResizeObserver(() => mesurerMarges()); etapes.forEach((e) => r.observe(e)); ecoutes.signal.addEventListener("abort", () => r.disconnect()); }
    let tailles = 0;
    addEventListener("resize", () => { cancelAnimationFrame(tailles); tailles = requestAnimationFrame(() => { if (mode === "dedans") { mesurerSeuil(); bords(); surDefilement(); } if (!monde) return; monde.taille(); mesurerMarges(); if (mode === "dedans") monde.cadrer(cadreDe(lieuDe(partie))); if (reduit.matches || cachee()) regler(); }); }, passif);
    addEventListener("pointermove", (e) => { if (e.pointerType === "mouse" && monde) monde.regarder((e.clientX / innerWidth) * 2 - 1, (e.clientY / innerHeight) * 2 - 1); }, passif);
    // les boutons du voyage, le menu (une rubrique : on y vogue), l'accueil
    document.addEventListener("click", (e) => {
      const v = e.target.closest?.("[data-vers]");
      if (v) { voguer(Number(v.dataset.vers)); return; }
      const r = e.target.closest?.("#nav .rubrique-bouton");
      if (r) { const l = LIEUX.find((x) => x.id === r.closest(".rubrique")?.dataset.rubrique); if (l) { e.stopPropagation(); e.preventDefault(); if (mode === "dedans") quitter(l.etape); else voguer(l.etape); } return; }
      const a = e.target.closest?.('a[href="#accueil"], a[href="#contenu"]');
      if (a) { e.preventDefault(); if (a.getAttribute("href") === "#contenu") { const t = mode === "dedans" ? main.querySelector(".lieu-ici h2") : etapes[etape].querySelector("h1, h2"); if (t) { t.tabIndex = -1; t.focus(); } } else if (mode === "dedans") quitter(0); else voguer(0); return; }
      // le même lien que celui où l'on est déjà : on remonte en haut de la partie
      const h = e.target.closest?.('a[href^="#"]');
      if (h && h.getAttribute("href") === location.hash && mode === "dedans") router();
    }, { ...o, capture: true });
    // Échap : on reprend la mer (sauf si une fenêtre est ouverte par-dessus : c'est elle qui se ferme)
    addEventListener("keydown", (e) => {
      if (e.key !== "Escape" || mode !== "dedans" || document.querySelector('[aria-modal="true"], dialog[open], #grandline-info:not([hidden]), #nav.ouvert') || html.classList.contains("rubrique-ouverte") || /^(input|textarea|select)$/i.test(document.activeElement?.tagName || "")) return;
      quitter();
    }, { ...o, capture: true });
    addEventListener("keydown", (e) => {
      if (mode !== "mer" || e.ctrlKey || e.metaKey || e.altKey || document.querySelector("dialog[open]") || html.classList.contains("rubrique-ouverte") || /^(input|textarea|select)$/i.test(document.activeElement?.tagName || "")) return;
      const sens = { ArrowDown: 1, ArrowRight: 1, PageDown: 1, ArrowUp: -1, ArrowLeft: -1, PageUp: -1 }[e.key];
      if (!sens || etape + sens < 0 || etape + sens >= ETAPES) return;
      e.preventDefault(); voguer(etape + sens);
    }, o);
    $("fusee")?.addEventListener("click", () => tirer(), o);
    // un lien qui prend le focus au clavier amène son île
    $("etapes").addEventListener("focusin", (e) => { const k = Number(e.target.closest(".etape")?.dataset.etape); if (Number.isFinite(k) && k !== etape && mode === "mer") voguer(k, { net: true }); }, o);
    // toucher la mer, le ciel, une île, un chat
    let appui = null;
    const toile = $("monde-toile");
    toile.addEventListener("pointerdown", (e) => { appui = { x: e.clientX, y: e.clientY, t: e.timeStamp }; }, passif);
    toile.addEventListener("pointerup", (e) => {
      if (!appui || !monde || mode !== "mer" || Math.hypot(e.clientX - appui.x, e.clientY - appui.y) > 9 || e.timeStamp - appui.t > 500) return;
      const q = monde.toucher((e.clientX / innerWidth) * 2 - 1, 1 - (e.clientY / innerHeight) * 2);
      if (q.cadeau) noel?.ouvrir();
      else if (q.ile) { const l = LIEUX.find((x) => x.id === q.ile); if (l.etape === etape) location.hash = liensDe(l).find((a) => a.getAttribute("href").startsWith("#"))?.getAttribute("href") || ""; else voguer(l.etape); }
      else if (q.chat) jouerSon("pop");
      else if (q.lettre !== undefined) { jouerSon("br-at-foudre-crepite", { volume: 0.32, duree: 0.6 }); jouerSon("br-feux", { volume: 0.35, retard: 1 }); }
      else if (q.mer) jouerSon("cr-plouf", { volume: 0.4 });
      else if (q.ciel) tirer(q.ciel);
    }, o);
    for (const e of etapes) { const t = e.querySelector(".etape-titre[data-allume]"); if (t && !t.querySelector("i")) allumerTexte(t, t.textContent.trim()); }
    rendreEtats();
    feterNoel();
    router({ premier: true });
    charger();
  }
  function router({ premier = false } = {}) {
    if (!ouvert) return;
    const p = partieDe(location.hash);
    if (p) { if (p !== partie || mode !== "dedans" || premier) entrer(p, { premier }); else entrer(p); }
    else {
      // une partie qui n'est pas ouverte en ce moment (la Semaine Bahriot, par exemple) : on reste en mer, devant son île
      const id = location.hash.slice(1), lieu = LIEUX.find((l) => l.parties.includes(id));
      if (mode === "dedans" || premier) sortir({ premier, vers: lieu ? lieu.etape : premier || id === "accueil" ? 0 : null }); else if (lieu) voguer(lieu.etape);
    }
  }
  function fermer() {
    if (!ouvert) return;
    ouvert = false;
    if (entendue) { entendue = false; merSon(false); }
    ecoutes?.abort(); ensemble?.fermer(); ensemble = null;
    html.classList.remove("monde", "monde-dedans", "monde-pret", "monde-pose", "monde-fondu", "monde-image-seule", "monde-hiver");
    delete html.dataset.lieu; delete html.dataset.etape;
    for (const s of parties) s.classList.remove("lieu-ici");
    monde?.detruire(); monde = null; chargement = null;
    mode = "mer"; partie = null;
    dispatchEvent(new Event("resize"));
  }
  return { ouvrir, fermer, maj: () => { if (ouvert) { rendreEtats(); feterNoel(); if (monde && !ensemble && donnees()?.monde) brancherEnsemble(); } }, get ouvert() { return ouvert; }, get enMer() { return enMer(); }, sons: SONS, get monde() { return monde; }, entrer, voguer };
}
