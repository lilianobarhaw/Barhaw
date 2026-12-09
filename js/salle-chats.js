// La salle des chats, tout en bas du site : Nala et Simba vivent dans la salle au trésor (faite dans Blender).
// Ils décident seuls de ce qu'ils font : se balader, s'asseoir et regarder autour, faire leur toilette, dormir en
// boule puis s'étirer, jouer avec une pièce, regarder le coffre, aller s'asseoir à côté de l'autre. On peut les
// caresser. Les images viennent de Blender (outils/blender/salle_images.py) avec, pour chacune, le point du sol sous
// le chat : on les pose dans la salle avec la même perspective que le fond (plus petits au fond).
const IMG = "/img/salle/";
const reduit = matchMedia("(prefers-reduced-motion: reduce)");
const VITESSE = 0.5;          // mètres par seconde (la marche rendue : 0,24 m par pas, 8 images)
const PAS_IMAGE = 0.05;       // mètres parcourus par image de marche : les pattes ne glissent pas
const ZONE = { x0: -3.8, x1: 3.8, y0: -1.45, y1: 0.42 };
const PHRASES = {
  nala: ["Mrrrp ♥", "Encore !", "Ronron…", "T'as des croquettes ?", "Je suis la reine ici."],
  simba: ["Mrraow.", "Pas les oreilles !", "Ronron…", "Le trésor est à moi.", "Bon… d'accord."],
};

let D = null;                 // salle.json
let F = 0, L = 0, H = 0;      // la focale et la taille du fond (en pixels du rendu)
let CAM, AV, DR, HA, ZREF;
let cadre, monde, piece, chats = [], visible = false, dernierT = 0, rafId = 0;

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

// un point du sol (en mètres) -> sa place sur le fond (en pixels du rendu) et sa distance à la caméra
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
  img.decoding = "async";
  img.draggable = false;
  const bulle = document.createElement("span");
  bulle.className = "salle-bulle";
  bulle.setAttribute("aria-hidden", "true");
  el.append(img, bulle);
  monde.append(el);
  const c = { nom, el, img, bulle, x, y, anim: "assis", image: 0, miroir: false, actions: [], action: null, debut: 0,
              parcours: 0, dernierDodo: -60000, src: "" };
  el.addEventListener("click", () => caresser(c));
  return c;
}

function placer(c) {
  const fr = D.chats[c.nom][c.anim]?.[c.image] || D.chats[c.nom].assis[0];
  const p = projeter(c.x, c.y);
  const s = ZREF / p.z;
  const w = fr[0] * F * s, h = fr[1] * F * s;
  const ax = c.miroir ? 1 - fr[2] : fr[2];
  const st = c.el.style;
  st.left = (((p.u - ax * w) / L) * 100).toFixed(3) + "%";
  st.top = (((p.v - fr[3] * h) / H) * 100).toFixed(3) + "%";
  st.width = ((w / L) * 100).toFixed(3) + "%";
  st.zIndex = String(Math.round(500 - c.y * 100));
  const src = `${IMG}${c.nom}-${c.anim}-${c.image}.webp`;
  if (src !== c.src) { c.src = src; c.img.src = src; }
  c.img.classList.toggle("miroir", c.miroir);
}

function dire(c, texte, duree = 1800) {
  c.bulle.textContent = texte;
  c.bulle.classList.add("visible");
  clearTimeout(c.minuteBulle);
  c.minuteBulle = setTimeout(() => c.bulle.classList.remove("visible"), duree);
}

function caresser(c) {
  const dormait = c.action?.type === "dodo";
  c.actions = dormait
    ? [{ type: "pose", anim: "etire", duree: 1400, miroir: c.miroir }, { type: "pose", anim: "content", duree: 1500 }, { type: "pose", anim: "assis", duree: 2500 }]
    : [{ type: "pose", anim: "content", duree: 1500 }, { type: "pose", anim: "assis", duree: 2000 }];
  c.action = null;
  c.el.classList.remove("dort");
  const phrases = PHRASES[c.nom];
  dire(c, dormait ? "Hein ?! …mrrp." : phrases[Math.floor(Math.random() * phrases.length)]);
  if (reduit.matches) { suivante(c, performance.now()); placer(c); return; }
  for (let i = 0; i < 5; i++) {
    const h = document.createElement("span");
    h.className = "salle-coeur";
    h.textContent = "♥";
    h.style.setProperty("--x", (Math.random() * 60 - 30).toFixed(0) + "%");
    h.style.setProperty("--d", (i * 90) + "ms");
    c.el.append(h);
    setTimeout(() => h.remove(), 1400 + i * 90);
  }
}

// ---------------------------------------------------------------- ce qu'ils ont envie de faire
const hasard = (a, b) => a + Math.random() * (b - a);
const loinDe = (x, y, o, d = 1.0) => !o || Math.hypot(x - o.x, y - o.y) > d;

function endroitLibre(c, autre) {
  for (let i = 0; i < 30; i++) {
    const x = hasard(ZONE.x0, ZONE.x1), y = hasard(ZONE.y0, ZONE.y1);
    if (dansLaVue(x, y) && loinDe(x, y, autre) && loinDe(x, y, autre?.cible) && Math.hypot(x - c.x, y - c.y) > 0.6) return { x, y };
  }
  return { x: c.x, y: c.y };
}

function aller(x, y) {
  return [{ type: "pose", anim: "debout", duree: 220 }, { type: "marche", x, y }, { type: "pose", anim: "debout", duree: 200 }];
}

function envie(c, t) {
  const autre = chats.find((o) => o !== c);
  const r = Math.random();
  const assis = (d) => ({ type: "assis", duree: d });
  if (reduit.matches) return [r < 0.15 && t - c.dernierDodo > 60000 && autre?.action?.type !== "dodo" ? { type: "dodo", duree: hasard(15000, 25000) } : assis(hasard(4000, 8000))];
  if (r < 0.26) {   // se balader
    const e = endroitLibre(c, autre);
    return [...aller(e.x, e.y), assis(hasard(2000, 5000))];
  }
  if (r < 0.42) return [assis(hasard(3000, 7000))];
  if (r < 0.54) return [{ type: "toilette", duree: hasard(4500, 8000), miroir: Math.random() < 0.5 }, assis(hasard(1500, 3000))];
  if (r < 0.68 && autre?.action?.type !== "joue") return [{ type: "joue", coups: 2 + Math.floor(Math.random() * 3) }, assis(hasard(1500, 3000))];
  const autreDort = autre && (autre.action?.type === "dodo" || autre.actions.some((a) => a.type === "dodo"));
  if (r < 0.77 && t - c.dernierDodo > 70000 && !autreDort) {   // dormir un peu (pas les deux en même temps)
    const coins = [{ x: -2.6, y: 0.25 }, { x: 2.6, y: 0.3 }, { x: -0.9, y: 0.35 }, { x: 1.0, y: 0.35 }].filter((p) => dansLaVue(p.x, p.y) && loinDe(p.x, p.y, autre));
    const p = coins.length ? coins[Math.floor(Math.random() * coins.length)] : { x: c.x, y: c.y };
    return [...aller(p.x, p.y), { type: "dodo", duree: hasard(12000, 24000) }, { type: "pose", anim: "etire", duree: 1500 }, assis(hasard(2000, 4000))];
  }
  if (r < 0.86) {   // regarder le coffre (de dos)
    const x = hasard(-0.45, 0.45);
    if (loinDe(x, 0.38, autre)) return [...aller(x, 0.38), { type: "pose", anim: "dos", duree: hasard(4000, 7000) }, assis(1500)];
  }
  if (autre) {   // aller s'asseoir à côté de l'autre
    const cote = c.x < autre.x ? -1 : 1;
    const x = Math.max(ZONE.x0, Math.min(ZONE.x1, autre.x + cote * 1.05)), y = Math.max(ZONE.y0, Math.min(ZONE.y1, autre.y + hasard(-0.08, 0.08)));
    if (dansLaVue(x, y)) return [...aller(x, y), { type: "pose", anim: "assis-droite", duree: hasard(5000, 9000), miroir: cote > 0 }];
  }
  return [assis(hasard(2500, 5000))];
}

function suivante(c, t) {
  if (!c.actions.length) c.actions = envie(c, t);
  const autre = chats.find((o) => o !== c);
  const prochaine = c.actions[0];
  if (autre && prochaine && prochaine.type !== "marche" && prochaine.type !== "joue" && !(prochaine.type === "pose" && prochaine.anim === "debout")
      && !reduit.matches && Math.hypot(c.x - autre.x, c.y - autre.y) < 0.9) {
    const e = endroitLibre(c, autre);
    c.actions.unshift(...aller(e.x, e.y));
  }
  c.action = c.actions.shift();
  c.debut = t;
  c.el.classList.remove("dort");
  const a = c.action;
  c.el.dataset.etat = a.type + (a.anim ? ":" + a.anim : "");
  c.cible = a.type === "marche" ? { x: a.x, y: a.y } : { x: c.x, y: c.y };
  if (a.type === "marche") { c.miroir = a.x < c.x; c.anim = "marche"; c.parcours = 0; }
  else if (a.type === "pose") { c.anim = a.anim; c.image = 0; if (a.miroir !== undefined) c.miroir = a.miroir; }
  else if (a.type === "assis") { c.anim = Math.random() < 0.5 ? "assis" : "assis-droite"; c.image = 0; c.prochain = t + hasard(1500, 3500); }
  else if (a.type === "toilette") { c.anim = "toilette"; c.miroir = a.miroir; }
  else if (a.type === "dodo") { c.anim = "couche"; c.image = 0; c.dernierDodo = t; c.el.classList.add("dort"); dire(c, "Zzz…", a.duree - 500); }
  else if (a.type === "joue") { a.etape = "aller"; a.fait = 0; }
  if (c.anim !== "marche" && c.anim !== "toilette" && c.anim !== "jeu") c.image = 0;
}

// ---------------------------------------------------------------- la pièce avec laquelle ils jouent
function placerPiece() {
  const p = projeter(piece.x, piece.y, 0.012 + piece.saut);
  const w = (0.085 * F) / p.z;   // une pièce de 8,5 cm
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

// ---------------------------------------------------------------- la boucle
function avancer(c, t, dt) {
  const a = c.action;
  if (!a) return suivante(c, t);
  const ecoule = t - c.debut;
  if (a.type === "marche") {
    const dx = a.x - c.x, dy = a.y - c.y, d = Math.hypot(dx, dy);
    const pas = Math.min(d, VITESSE * dt / 1000);
    if (d < 0.01) return suivante(c, t);
    c.x += (dx / d) * pas;
    c.y += (dy / d) * pas;
    c.parcours += pas;
    c.image = Math.floor(c.parcours / PAS_IMAGE) % 8;
  } else if (a.type === "pose" || a.type === "dodo") {
    if (ecoule > a.duree) return suivante(c, t);
  } else if (a.type === "assis") {
    if (ecoule > a.duree) return suivante(c, t);
    if (t > c.prochain) {   // il cligne des yeux, ou regarde de l'autre côté
      if (c.anim === "content") { c.anim = c.ancienne || "assis"; c.prochain = t + hasard(1800, 4000); }
      else if (Math.random() < 0.6) { c.ancienne = c.anim; c.anim = "content"; c.prochain = t + 170; }
      else { c.anim = c.anim === "assis" ? "assis-droite" : "assis"; c.miroir = Math.random() < 0.5; c.prochain = t + hasard(1800, 4000); }
    }
  } else if (a.type === "toilette") {
    if (ecoule > a.duree) return suivante(c, t);
    const suite = [0, 1, 0, 1, 0, 1, 2, 2, 1, 0];
    c.image = suite[Math.floor(ecoule / 250) % suite.length];
  } else if (a.type === "joue") {
    const cote = piece.x >= c.x ? 1 : -1;
    if (a.etape === "aller") {
      const bx = piece.x - cote * 0.5, by = Math.max(ZONE.y0, Math.min(ZONE.y1, piece.y));
      const autre = chats.find((o) => o !== c);
      if (!loinDe(bx, by, autre, 0.85) || !loinDe(bx, by, autre?.cible, 0.85) || !dansLaVue(bx, by)) return suivante(c, t);   // la place est prise
      if (Math.hypot(bx - c.x, by - c.y) > 0.08) {
        c.actions.unshift({ type: "joue", etape: "tape", fait: a.fait, coups: a.coups });
        c.actions.unshift(...aller(bx, by));
        return suivante(c, t);
      }
      a.etape = "tape";
    }
    c.anim = "jeu";
    c.miroir = cote < 0;
    if (ecoule < 420) c.image = 0;
    else if (ecoule < 600) {
      if (c.image !== 1) {   // le coup de patte : la pièce file un peu plus loin
        c.image = 1;
        const autre = chats.find((o) => o !== c);
        let x1 = piece.x + cote * hasard(0.35, 0.7), y1 = piece.y + hasard(-0.25, 0.25);
        x1 = Math.max(ZONE.x0 + 0.3, Math.min(ZONE.x1 - 0.3, x1));
        y1 = Math.max(ZONE.y0, Math.min(ZONE.y1, y1));
        if (!dansLaVue(x1, y1, 0.1) || !loinDe(x1, y1, autre, 1.0)) { x1 = piece.x - cote * 0.45; y1 = piece.y; }
        piece.vol = { t0: t, x0: piece.x, y0: piece.y, x1, y1 };
      }
    } else if (ecoule < 900) c.image = 2;
    else {
      a.fait += 1;
      if (a.fait >= a.coups) return suivante(c, t);
      c.actions.unshift({ type: "joue", etape: "aller", fait: a.fait, coups: a.coups });
      return suivante(c, t);
    }
  }
}

function boucle(t) {
  rafId = 0;
  if (!visible) return;
  const dt = Math.min(80, t - (dernierT || t));
  dernierT = t;
  for (const c of chats) { avancer(c, t, dt); placer(c); }
  bougerPiece(t);
  rafId = requestAnimationFrame(boucle);
}

function relancer() {
  if (!rafId && visible) { dernierT = 0; rafId = requestAnimationFrame(boucle); }
}

// ---------------------------------------------------------------- le démarrage
function charger(src) {
  return new Promise((ok) => { const i = new Image(); i.onload = i.onerror = () => ok(); i.src = src; });
}

export async function demarrerSalleChats(section) {
  cadre = section.querySelector(".salle-cadre");
  monde = section.querySelector(".salle-monde");
  if (!cadre || !monde) return;
  const r = await fetch(IMG + "salle.json").catch(() => null);
  if (!r?.ok) return;
  D = await r.json();
  if (!D.fond || !D.chats?.nala || !D.chats?.simba) return;
  preparerCamera();
  await Promise.all(Object.entries(D.chats).flatMap(([nom, anims]) =>
    Object.entries(anims).flatMap(([anim, images]) => images.map((_, i) => charger(`${IMG}${nom}-${anim}-${i}.webp`)))));

  piece = { el: document.createElement("span"), x: 0.55, y: -0.95, saut: 0, vol: null };
  piece.el.className = "salle-piece";
  piece.el.setAttribute("aria-hidden", "true");
  monde.append(piece.el);
  // ils arrivent par les côtés (ils descendent de l'arbre à chats) ; sans animations, ils sont déjà assis
  const depart = reduit.matches ? [[-1.4, -0.6], [1.3, -0.4]] : [[-3.6, -0.7], [3.6, -0.5]];
  chats = [creerChat("nala", ...depart[0]), creerChat("simba", ...depart[1])];
  const t0 = performance.now();
  for (const c of chats) {
    c.dernierDodo = t0 - 45000;
    if (!reduit.matches) {
      const k = partVue();
      const bord = (c.nom === "nala" ? -1 : 1) * Math.min(3.6, 1.0 + k * 3.2);
      c.x = bord;
      c.actions = [...aller(c.nom === "nala" ? -1.3 : 1.25, c.nom === "nala" ? -0.65 : -0.45), { type: "assis", duree: hasard(2500, 4000) }];
    }
    suivante(c, t0);
    placer(c);
  }
  placerPiece();
  section.classList.add("salle-prete");

  const io = new IntersectionObserver((e) => {
    const vu = e[0].isIntersecting;
    document.body.classList.toggle("salle-chats-visible", e[0].intersectionRatio > 0.3);
    if (vu !== visible) { visible = vu && !document.hidden; relancer(); }
  }, { threshold: [0, 0.3, 0.6] });
  io.observe(cadre);
  document.addEventListener("visibilitychange", () => {
    visible = !document.hidden && cadre.getBoundingClientRect().top < innerHeight && cadre.getBoundingClientRect().bottom > 0;
    relancer();
  });
  addEventListener("resize", () => { for (const c of chats) placer(c); placerPiece(); }, { passive: true });
}
