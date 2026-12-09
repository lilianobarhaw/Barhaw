// La salle des chats, tout en bas du site : Nala et Simba vivent dans la salle au trésor (faite dans Blender).
// Ils décident seuls de ce qu'ils font : se balader, s'asseoir et regarder autour, faire leur toilette, dormir en
// boule puis s'étirer, taper une pièce, regarder le coffre, aller s'asseoir à côté de l'autre. On peut les caresser.
// Les images viennent de Blender (outils/blender/salle_images.py), 30 par seconde. Chaque chat a une posture (assis,
// debout, couché…) et passe toujours de l'une à l'autre par sa vraie transition rendue (se lever, se coucher, se
// tourner…), jouée à l'endroit ou à l'envers. Chaque image a le point du sol sous le chat : on les pose dans la salle
// avec la même perspective que le fond (plus petits au fond).
const IMG = "/img/salle/";
const reduit = matchMedia("(prefers-reduced-motion: reduce)");
const FPS = 30;
const VITESSE = 0.5;              // mètres par seconde
const PAS_IMAGE = 0.4 / 24;       // un cycle de marche (24 images) = 0,4 m : les pattes ne glissent pas
const ZONE = { x0: -3.8, x1: 3.8, y0: -1.45, y1: 0.42 };
const PHRASES = {
  nala: ["Mrrrp ♥", "Encore !", "Ronron…", "T'as des croquettes ?", "Je suis la reine ici."],
  simba: ["Mrraow.", "Pas les oreilles !", "Ronron…", "Le trésor est à moi.", "Bon… d'accord."],
};
// les postures : l'image où le chat se tient
const POSTURES = {
  assis: ["lever", 0], droite: ["pivote", 5], dos: ["pivote-dos", 9], toilette: ["toilette-leve", 7],
  debout: ["lever", 11], couche: ["coucher", 9], etire: ["etire", 6], chasse: ["chasse", 5],
};
// les transitions rendues entre deux postures (à l'endroit : de la première à la seconde)
const LIENS = [
  ["assis", "debout", "lever"], ["assis", "droite", "pivote"], ["assis", "dos", "pivote-dos"],
  ["assis", "toilette", "toilette-leve"], ["debout", "couche", "coucher"], ["debout", "etire", "etire"],
  ["debout", "chasse", "chasse"],
];
const TOURNES = new Set(["debout", "couche", "etire", "chasse", "droite"]);   // les postures tournées d'un côté
const ESSENTIELS = ["lever", "marche", "content", "pivote", "tourne"];       // chargées d'abord, le reste ensuite

let D = null;                     // salle.json
let F = 0, L = 0, H = 0;          // la focale et la taille du fond (en pixels du rendu)
let CAM, AV, DR, HA, ZREF;
let cadre, monde, piece, chats = [], visible = false, dernierT = 0, rafId = 0;
const charges = new Set();        // les animations dont toutes les images sont chargées
const gardees = [];               // les images chargées (gardées en mémoire : pas d'attente quand on les affiche)

// ---------------------------------------------------------------- la perspective de la salle
const moins = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const point = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const croix = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unite = (a) => { const n = Math.hypot(...a); return a.map((v) => v / n); };

function preparerCamera() {
  CAM = D.camera.pos;
  AV = unite(moins(D.camera.cible, CAM));
  DR = unite(croix(AV, [0, 0, 1]));
  HA = croix(DR, AV);
  L = D.fond.l;
  H = D.fond.h;
  F = L / (2 * Math.tan((D.camera.fov / 2) * Math.PI / 180));
  ZREF = projeter(D.camera.cible[0], D.camera.cible[1]).z;
}

// un point de la salle (en mètres) -> sa place sur le fond (en pixels du rendu) et sa distance à la caméra
function projeter(x, y, z = 0) {
  const d = moins([x, y, z], CAM);
  const zc = point(d, AV);
  return { u: L / 2 + (F * point(d, DR)) / zc, v: H / 2 - (F * point(d, HA)) / zc, z: zc };
}

// la partie du fond qu'on voit (sur téléphone, seulement le milieu de la salle)
function partVue() {
  const r = cadre.clientWidth / Math.max(1, cadre.clientHeight);
  return Math.min(1, r / (L / H));
}

function dansLaVue(x, y, marge = 0.07) {
  const k = partVue();
  const u = projeter(x, y).u / L;
  return u > 0.5 - k / 2 + marge && u < 0.5 + k / 2 - marge;
}

// ---------------------------------------------------------------- un chat
function creerChat(nom, x, y) {
  const el = document.createElement("button");
  el.type = "button";
  el.className = "salle-chat";
  el.setAttribute("aria-label", `Caresser ${nom === "nala" ? "Nala" : "Simba"}`);
  const img = document.createElement("img");
  img.alt = "";
  img.decoding = "sync";
  img.draggable = false;
  const bulle = document.createElement("span");
  bulle.className = "salle-bulle";
  bulle.setAttribute("aria-hidden", "true");
  el.append(img, bulle);
  // l'image d'avant, qui s'efface quand il passe d'un mouvement à un autre
  const fondu = document.createElement("img");
  fondu.alt = "";
  fondu.decoding = "sync";
  fondu.className = "salle-fondu";
  fondu.setAttribute("aria-hidden", "true");
  monde.append(fondu, el);
  const c = {
    nom, el, img, fondu, bulle, x, y, face: 1, posture: "assis", anim: "lever", image: 0, miroir: false,
    etapes: [], etape: null, debut: 0, parcours: 0, prochain: 0, tete: null, dernierDodo: 0, vu: null, cible: { x, y },
  };
  el.addEventListener("click", () => caresser(c));
  return c;
}

const nb = (c, anim) => (D.chats[c.nom][anim] || []).length;

function placer(c) {
  const fr = D.chats[c.nom][c.anim]?.[c.image] || D.chats[c.nom].lever[0];
  const p = projeter(c.x, c.y);
  const s = ZREF / p.z;
  const w = fr[0] * F * s, h = fr[1] * F * s;
  const ax = c.miroir ? 1 - fr[2] : fr[2];
  const st = c.el.style;
  const z = Math.round(500 - c.y * 100);
  const vu = c.vu;
  const n = { anim: c.anim, image: c.image, miroir: c.miroir };
  if (!vu || vu.anim !== n.anim || vu.image !== n.image || vu.miroir !== n.miroir) {
    // un autre mouvement (ou l'autre côté) : l'ancienne image reste dessous et s'efface en un éclair
    const raccord = vu && (vu.anim !== n.anim || vu.miroir !== n.miroir) && vu.anim !== "content" && n.anim !== "content";
    const f = c.fondu;
    if (raccord && !reduit.matches) f.src = c.img.src;
    // (seulement si l'image d'avant est prête : sinon on verrait un instant une image plus ancienne)
    if (raccord && !reduit.matches && f.complete && f.naturalWidth) {
      f.classList.toggle("miroir", vu.miroir);
      Object.assign(f.style, { left: st.left, top: st.top, width: st.width, zIndex: String(z - 1), transition: "none", opacity: "1" });
      void f.offsetWidth;
      f.style.transition = "";
      f.style.opacity = "0";
    }
    c.vu = n;
    c.img.src = `${IMG}${c.nom}-${c.anim}-${c.image}.webp`;
    c.img.classList.toggle("miroir", c.miroir);
  }
  st.left = (((p.u - ax * w) / L) * 100).toFixed(3) + "%";
  st.top = (((p.v - fr[3] * h) / H) * 100).toFixed(3) + "%";
  st.width = ((w / L) * 100).toFixed(3) + "%";
  st.zIndex = String(z);
}

function dire(c, texte, duree = 1800) {
  c.bulle.textContent = texte;
  c.bulle.classList.add("visible");
  clearTimeout(c.minuteBulle);
  c.minuteBulle = setTimeout(() => c.bulle.classList.remove("visible"), duree);
}

// ---------------------------------------------------------------- les envies (des listes d'étapes)
const hasard = (a, b) => a + Math.random() * (b - a);
const loinDe = (x, y, o, d = 1.3) => !o || Math.hypot(x - o.x, y - o.y) > d;
// la distance d'un point au trajet (en ligne droite) de a à b
function distTrajet(p, ax, ay, bx, by) {
  const vx = bx - ax, vy = by - ay, l2 = vx * vx + vy * vy || 1e-9;
  const k = Math.max(0, Math.min(1, ((p.x - ax) * vx + (p.y - ay) * vy) / l2));
  return Math.hypot(p.x - ax - k * vx, p.y - ay - k * vy);
}
// un endroit où aller sans tomber sur l'autre : ni là où il est, ni là où il va, ni en lui passant dessus
function libre(c, x, y, autre, d = 1.3) {
  if (!autre) return true;
  return loinDe(x, y, autre, d) && loinDe(x, y, autre.cible, d) && distTrajet(autre, c.x, c.y, x, y) > 1.0 && distTrajet(autre.cible, c.x, c.y, x, y) > 1.0;
}
const pret = (...anims) => anims.every((a) => charges.has(a));
const prendre = (posture, face) => ({ k: "posture", posture, face });
const marcherVers = (x, y) => [{ k: "posture", posture: "debout", vers: { x, y } }, { k: "marche", x, y }];
const sAsseoir = (duree) => [prendre("assis"), { k: "assis", duree }];

function envie(c, t) {
  const autre = chats.find((o) => o !== c);
  const autreDort = autre && (autre.posture === "couche" || autre.etape?.dodo || autre.etapes.some((e) => e.dodo));
  const autreJoue = autre && (autre.etape?.k === "joue" || autre.etapes.some((e) => e.k === "joue"));
  const r = Math.random();
  if (reduit.matches) {   // sans animations : il est assis, et de temps en temps il dort
    if (r < 0.15 && t - c.dernierDodo > 60000 && !autreDort && pret("coucher")) {
      return [{ k: "saut", posture: "couche" }, { k: "tient", duree: hasard(15000, 25000), dodo: true }, { k: "saut", posture: "assis" }, { k: "assis", duree: 4000 }];
    }
    return [{ k: "saut", posture: "assis" }, { k: "assis", duree: hasard(4000, 8000) }];
  }
  if (r < 0.26) {   // se balader
    const e = endroitLibre(c, autre);
    return [...marcherVers(e.x, e.y), ...sAsseoir(hasard(2000, 5000))];
  }
  if (r < 0.4) return sAsseoir(hasard(3000, 7000));
  if (r < 0.52 && pret("toilette-leve", "toilette-leche", "toilette-oreille")) {
    return [prendre("toilette"), { k: "toilette", duree: hasard(4000, 7500) }, ...sAsseoir(hasard(1500, 3000))];
  }
  if (r < 0.66 && !autreJoue && pret("chasse", "jeu")) {
    return [{ k: "joue", coups: 2 + Math.floor(Math.random() * 3), fait: 0 }, ...sAsseoir(hasard(1500, 3000))];
  }
  if (r < 0.75 && t - c.dernierDodo > 70000 && !autreDort && pret("coucher", "etire")) {   // une sieste (un seul à la fois)
    const coins = [{ x: -2.6, y: 0.25 }, { x: 2.6, y: 0.3 }, { x: -0.9, y: 0.35 }, { x: 1.0, y: 0.35 }]
      .filter((p) => dansLaVue(p.x, p.y) && libre(c, p.x, p.y, autre));
    const p = coins.length ? coins[Math.floor(Math.random() * coins.length)] : { x: c.x, y: c.y };
    return [...marcherVers(p.x, p.y), prendre("couche"), { k: "tient", duree: hasard(12000, 24000), dodo: true },
      prendre("etire"), { k: "tient", duree: 700 }, ...sAsseoir(hasard(2000, 4000))];
  }
  if (r < 0.84 && pret("pivote-dos")) {   // regarder le coffre (de dos)
    const x = hasard(-0.45, 0.45);
    if (libre(c, x, 0.38, autre)) {
      return [...marcherVers(x, 0.38), prendre("dos"), { k: "tient", duree: hasard(4000, 7000) }, ...sAsseoir(1500)];
    }
  }
  if (autre) {   // aller s'asseoir à côté de l'autre, tourné vers lui
    const cote = c.x < autre.x ? -1 : 1;
    const x = Math.max(ZONE.x0, Math.min(ZONE.x1, autre.x + cote * 1.35));
    const y = Math.max(ZONE.y0, Math.min(ZONE.y1, autre.y + hasard(-0.08, 0.08)));
    const bouge = autre.etape?.k === "marche" || autre.etapes.some((s) => s.k === "marche");
    if (dansLaVue(x, y) && !bouge && libre(c, x, y, autre, 1.25)) {
      return [...marcherVers(x, y), prendre("droite", -cote), { k: "tient", duree: hasard(5000, 9000) }, ...sAsseoir(1500)];
    }
  }
  return sAsseoir(hasard(2500, 5000));
}

function endroitLibre(c, autre) {
  for (let i = 0; i < 30; i++) {
    const x = hasard(ZONE.x0, ZONE.x1), y = hasard(ZONE.y0, ZONE.y1);
    if (dansLaVue(x, y) && libre(c, x, y, autre) && Math.hypot(x - c.x, y - c.y) > 0.6) return { x, y };
  }
  return { x: c.x, y: c.y };
}

// ---------------------------------------------------------------- d'une posture à l'autre
// le chemin entre deux postures (toujours par l'assis ou le debout) : [posture d'arrivée, transition, sens]
function chemin(de, vers) {
  if (de === vers) return [];
  const voisins = (p) => LIENS.flatMap(([a, b, anim]) => (a === p ? [[b, anim, 1]] : b === p ? [[a, anim, -1]] : []));
  const avant = new Map([[de, null]]);
  const file = [de];
  while (file.length && !avant.has(vers)) {
    const p = file.shift();
    for (const [q, anim, sens] of voisins(p)) if (!avant.has(q)) { avant.set(q, [p, anim, sens]); file.push(q); }
  }
  const pas = [];
  for (let p = vers; avant.get(p); p = avant.get(p)[0]) pas.unshift([p, avant.get(p)[1], avant.get(p)[2]]);
  return pas;
}

// « prends telle posture » devient la suite des transitions à jouer
function deplier(c, e) {
  const face = e.vers ? (Math.abs(e.vers.x - c.x) > 0.02 ? Math.sign(e.vers.x - c.x) : c.face) : e.face || c.face;
  let p = c.posture;
  const etapes = [];
  let route = chemin(p, e.posture);
  // tourné du mauvais côté et le chemin ne repasse pas par l'assis : il se rassoit pour se retourner
  if (face !== c.face && TOURNES.has(p) && TOURNES.has(e.posture) && !route.some(([q]) => q === "assis")) {
    for (const [q, anim, sens] of chemin(p, "assis")) etapes.push({ k: "clip", anim, sens, posture: q, face: c.face });
    p = "assis";
    route = chemin(p, e.posture);
  }
  // en revenant vers l'assis il garde son côté ; en repartant il prend le nouveau
  for (const [q, anim, sens] of route) etapes.push({ k: "clip", anim, sens, posture: q, face: sens < 0 ? c.face : face });
  return etapes;
}

function montrerPosture(c) {
  [c.anim, c.image] = POSTURES[c.posture];
  c.miroir = c.face < 0;
}

function suivante(c, t) {
  for (let garde = 0; garde < 20; garde++) {
    if (!c.etapes.length) c.etapes = envie(c, t);
    const e = c.etapes.shift();
    if (e.k === "posture" && reduit.matches) { c.face = e.face || c.face; c.posture = e.posture; montrerPosture(c); continue; }
    if (e.k === "posture") { c.etapes.unshift(...deplier(c, e)); continue; }
    if (e.k === "saut") { c.posture = e.posture; montrerPosture(c); continue; }
    if (e.k === "clip" && !charges.has(e.anim) && !ESSENTIELS.includes(e.anim)) { c.posture = e.posture; c.face = e.face; montrerPosture(c); continue; }
    commencer(c, e, t);
    return;
  }
}

function commencer(c, e, t) {
  c.etape = e;
  c.debut = t;
  c.tete = null;
  c.el.dataset.etat = e.k + (e.anim ? ":" + e.anim : "");
  c.el.classList.toggle("dort", !!e.dodo);
  // là où il sera à la fin de ce qu'il a prévu (l'autre évite d'y aller)
  const m = [e, ...c.etapes].filter((s) => s.k === "marche").pop();
  c.cible = m ? { x: m.x, y: m.y } : { x: c.x, y: c.y };
  if (e.k === "clip") {
    c.anim = e.anim;
    c.face = e.face;
    c.miroir = e.face < 0;
    c.image = e.sens > 0 ? 0 : nb(c, e.anim) - 1;
  } else if (e.k === "marche") {
    c.anim = "marche";
    c.miroir = c.face < 0;
    c.parcours = 0;
    c.image = 0;
  } else if (e.k === "assis") {
    montrerPosture(c);
    if (e.ronron) { c.anim = "content"; c.prochain = t + e.ronron; }
    else c.prochain = t + hasard(1200, 3000);
  } else if (e.k === "toilette") {
    c.anim = "toilette-leche";
    c.image = 0;
    e.t0 = t;
  } else if (e.k === "joue") {
    e.etape = e.etape || "aller";
  }
  if (e.dodo) {
    c.dernierDodo = t;
    dire(c, "Zzz…", e.duree - 500);
  }
}

// ---------------------------------------------------------------- la pièce avec laquelle ils jouent
function placerPiece() {
  const p = projeter(piece.x, piece.y, 0.012 + piece.saut);
  const w = (0.17 * F) / p.z;   // de la taille des pièces du plancher (17 cm : les chats sont grands)
  const st = piece.el.style;
  st.left = (((p.u - w / 2) / L) * 100).toFixed(3) + "%";
  st.top = (((p.v - w * 0.2) / H) * 100).toFixed(3) + "%";
  st.width = ((w / L) * 100).toFixed(3) + "%";
  st.zIndex = String(Math.round(500 - piece.y * 100));
}

function bougerPiece(t) {
  if (!piece.vol) return;
  const k = Math.min(1, (t - piece.vol.t0) / 650);
  const e = 1 - (1 - k) ** 3;
  piece.x = piece.vol.x0 + (piece.vol.x1 - piece.vol.x0) * e;
  piece.y = piece.vol.y0 + (piece.vol.y1 - piece.vol.y0) * e;
  piece.saut = 0.12 * Math.sin(Math.PI * Math.min(1, k * 1.6)) * (k < 0.62 ? 1 : 0);
  piece.el.style.setProperty("--tour", (k * 540).toFixed(0) + "deg");
  if (k >= 1) piece.vol = null;
  placerPiece();
}

function lancerPiece(c, t) {
  const autre = chats.find((o) => o !== c);
  let x1 = piece.x + c.face * hasard(0.35, 0.7), y1 = piece.y + hasard(-0.25, 0.25);
  x1 = Math.max(ZONE.x0 + 0.3, Math.min(ZONE.x1 - 0.3, x1));
  y1 = Math.max(ZONE.y0, Math.min(ZONE.y1, y1));
  if (!dansLaVue(x1, y1, 0.1) || !loinDe(x1, y1, autre, 1.8)) { x1 = piece.x - c.face * 0.45; y1 = piece.y; }
  piece.vol = { t0: t, x0: piece.x, y0: piece.y, x1, y1 };
}

// ---------------------------------------------------------------- image par image
function avancer(c, t, dt) {
  const e = c.etape;
  if (!e) return suivante(c, t);
  const ecoule = t - c.debut;
  const k = Math.floor((ecoule * FPS) / 1000);   // l'image où on en est (30 par seconde)

  if (e.k === "clip") {
    const n = nb(c, e.anim);
    if (k >= n) { c.posture = e.posture; montrerPosture(c); return suivante(c, t); }
    c.image = e.sens > 0 ? k : n - 1 - k;
  } else if (e.k === "marche") {
    const dx = e.x - c.x, dy = e.y - c.y, d = Math.hypot(dx, dy);
    if (d < 0.01) { c.posture = "debout"; montrerPosture(c); return suivante(c, t); }
    // l'autre lui coupe la route : il s'arrête là et s'assoit (il fera autre chose ensuite)
    const autre = chats.find((o) => o !== c);
    if (autre && Math.hypot(autre.x - c.x, autre.y - c.y) < 1.35 && (autre.x - c.x) * dx + (autre.y - c.y) * dy > 0) {
      c.posture = "debout";
      montrerPosture(c);
      c.etapes = sAsseoir(hasard(1500, 3000));
      return suivante(c, t);
    }
    const pas = Math.min(d, (VITESSE * dt) / 1000);
    c.x += (dx / d) * pas;
    c.y += (dy / d) * pas;
    c.parcours += pas;
    c.image = Math.floor(c.parcours / PAS_IMAGE) % nb(c, "marche");
  } else if (e.k === "tient") {
    if (ecoule > e.duree) return suivante(c, t);
  } else if (e.k === "assis") {
    assis(c, e, t, ecoule);
  } else if (e.k === "toilette") {
    // il se lèche la patte en boucle ; de temps en temps il se la passe sur l'oreille
    const n = nb(c, c.anim);
    const i = Math.floor(((t - e.t0) * FPS) / 1000);
    if (i < n) c.image = i;
    else if (ecoule > e.duree) { c.posture = "toilette"; montrerPosture(c); return suivante(c, t); }
    else {
      e.t0 = t;
      c.anim = c.anim === "toilette-leche" && Math.random() < 0.3 ? "toilette-oreille" : "toilette-leche";
      c.image = 0;
    }
  } else if (e.k === "joue") {
    jouer(c, e, t, k);
  }
}

// assis : il cligne des yeux, tourne la tête, regarde un moment, revient
function assis(c, e, t, ecoule) {
  const tt = c.tete;
  if (tt) {
    const n = nb(c, "tourne");
    const i = Math.floor(((t - tt.t0) * FPS) / 1000);
    c.anim = "tourne";
    if (!tt.retour) {
      c.image = Math.min(i, n - 1);
      if (i >= n && t > tt.fin) { tt.retour = true; tt.t0 = t; }
    } else if (i < n) c.image = n - 1 - i;
    else { c.tete = null; montrerPosture(c); c.prochain = t + hasard(1500, 3500); }
    return;
  }
  if (c.anim === "content") {   // les yeux fermés (un clignement, ou un ronron après une caresse)
    if (t > c.prochain) { montrerPosture(c); c.prochain = t + hasard(1500, 3500); }
    return;
  }
  if (ecoule > e.duree) return suivante(c, t);
  if (t < c.prochain) return;
  if (Math.random() < 0.55 || reduit.matches || !charges.has("tourne")) { c.anim = "content"; c.image = 0; c.prochain = t + 140; }
  else c.tete = { t0: t, fin: t + hasard(900, 2600), retour: false };
}

// la pièce : il va à côté, se met en chasse, lève la patte et tape (la pièce file), puis recommence
function jouer(c, e, t, k) {
  if (e.etape === "aller") {
    const cote = piece.x >= c.x ? 1 : -1;
    const bx = piece.x - cote * 0.5, by = Math.max(ZONE.y0, Math.min(ZONE.y1, piece.y));
    const autre = chats.find((o) => o !== c);
    if (!libre(c, bx, by, autre, 1.3) || !loinDe(piece.x, piece.y, autre, 1.3) || !dansLaVue(bx, by)) return suivante(c, t);   // la place est prise (ou l'autre est sur le chemin)
    const proche = Math.hypot(bx - c.x, by - c.y) < 0.08;
    c.etapes.unshift(...(proche ? [] : marcherVers(bx, by)), prendre("chasse", cote), { ...e, etape: "tape", lancee: false });
    return suivante(c, t);
  }
  const n = nb(c, "jeu");
  if (k < n) {
    c.anim = "jeu";
    c.image = k;
    if (k >= 7 && !e.lancee) { e.lancee = true; lancerPiece(c, t); }
    return;
  }
  montrerPosture(c);   // (de nouveau en chasse)
  if (k < n + 12) return;
  if (e.fait + 1 < e.coups) c.etapes.unshift({ k: "joue", coups: e.coups, fait: e.fait + 1 });
  suivante(c, t);
}

function caresser(c) {
  const t = performance.now();
  const dormait = c.posture === "couche" || !!c.etape?.dodo;
  const suite = dormait
    ? [prendre("etire"), { k: "tient", duree: 600 }, prendre("assis"), { k: "assis", duree: 2600, ronron: 1300 }]
    : [prendre("assis"), { k: "assis", duree: 2600, ronron: 1300 }];
  c.etapes = suite;
  // une transition en cours se termine d'abord (sinon il « sauterait ») ; tout le reste s'arrête là
  if (c.etape?.k !== "clip") { c.etape = null; c.tete = null; montrerPosture(c); }
  c.el.classList.remove("dort");
  const phrases = PHRASES[c.nom];
  dire(c, dormait ? "Hein ?! …mrrp." : phrases[Math.floor(Math.random() * phrases.length)]);
  if (!c.etape) suivante(c, t);
  if (reduit.matches) return;
  for (let i = 0; i < 5; i++) {
    const h = document.createElement("span");
    h.className = "salle-coeur";
    h.textContent = "♥";
    h.style.setProperty("--x", (Math.random() * 60 - 30).toFixed(0) + "%");
    h.style.setProperty("--d", i * 90 + "ms");
    c.el.append(h);
    setTimeout(() => h.remove(), 1400 + i * 90);
  }
}

function boucle() {
  const t = performance.now();
  rafId = 0;
  if (!visible) return;
  const dt = Math.min(80, t - (dernierT || t));
  dernierT = t;
  for (const c of chats) {
    avancer(c, t, dt);
    placer(c);
  }
  bougerPiece(t);
  rafId = requestAnimationFrame(boucle);
}

function relancer() {
  if (!rafId && visible) { dernierT = 0; rafId = requestAnimationFrame(boucle); }
}

// ---------------------------------------------------------------- le démarrage
function charger(src) {
  return new Promise((ok) => {
    const i = new Image();
    i.onload = () => { gardees.push(i); (i.decode ? i.decode() : Promise.resolve()).catch(() => {}).then(ok); };
    i.onerror = () => ok();
    i.src = src;
  });
}

async function chargerAnims(noms) {
  for (const anim of noms) {
    await Promise.all(Object.entries(D.chats).flatMap(([nom, anims]) => (anims[anim] || []).map((_, i) => charger(`${IMG}${nom}-${anim}-${i}.webp`))));
    charges.add(anim);
  }
}

export async function demarrerSalleChats(section) {
  cadre = section.querySelector(".salle-cadre");
  monde = section.querySelector(".salle-monde");
  if (!cadre || !monde) return;
  const r = await fetch(IMG + "salle.json").catch(() => null);
  if (!r?.ok) return;
  D = await r.json();
  if (!D.fond || !D.chats?.nala?.lever || !D.chats?.simba?.lever) return;
  preparerCamera();
  await Promise.all(ESSENTIELS.map((a) => chargerAnims([a])));
  // le reste (toilette, sieste, jeu…) se charge tranquillement après : en attendant, ils ne le font pas
  const autres = Object.keys(D.chats.nala).filter((a) => !ESSENTIELS.includes(a));
  setTimeout(() => chargerAnims(autres), 1500);

  piece = { el: document.createElement("span"), x: 0, y: -1.05, saut: 0, vol: null };
  piece.el.className = "salle-piece";
  piece.el.setAttribute("aria-hidden", "true");
  monde.append(piece.el);
  // ils arrivent par les côtés (ils descendent de l'arbre à chats) ; sans animations, ils sont déjà assis
  const t0 = performance.now();
  const k = partVue();
  chats = [creerChat("nala", -1.3, -0.65), creerChat("simba", 1.25, -0.45)];
  for (const c of chats) {
    c.dernierDodo = t0 - 45000;
    c.face = c.nom === "nala" ? 1 : -1;
    if (!reduit.matches) {
      const [x, y] = [c.x, c.y];
      c.x = (c.nom === "nala" ? -1 : 1) * Math.min(3.6, 1.0 + k * 3.2);
      c.posture = "debout";
      c.etapes = [{ k: "marche", x, y }, ...sAsseoir(hasard(2500, 4000))];
    }
    montrerPosture(c);
    suivante(c, t0);
    placer(c);
  }
  placerPiece();
  section.classList.add("salle-prete");

  const io = new IntersectionObserver((e) => {
    document.body.classList.toggle("salle-chats-visible", e[0].intersectionRatio > 0.3);
    const vu = e[0].isIntersecting && !document.hidden;
    if (vu !== visible) { visible = vu; relancer(); }
  }, { threshold: [0, 0.3, 0.6] });
  io.observe(cadre);
  document.addEventListener("visibilitychange", () => {
    const b = cadre.getBoundingClientRect();
    visible = !document.hidden && b.top < innerHeight && b.bottom > 0;
    relancer();
  });
  addEventListener("resize", () => { for (const c of chats) placer(c); placerPiece(); }, { passive: true });
}
