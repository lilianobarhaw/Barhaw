// LA ROULETTE DES TECHNIQUES DE GRAND LINE (VF 1.0) : chargée par js/fruits.js, seulement quand on en a besoin.
// Chaque pirate reçoit UNE technique, au hasard parmi les douze de base (le bot : lib/techniques.js). Ici, le spectacle :
//   • creerRoue(toile, …) : la roue de pierre gravée, ses douze reliques dans leurs alcôves, l'aiguille qui claque sur
//     les clous. Elle est dessinée dans un canvas : ses deux faces (éteinte, allumée) sont peintes une fois, puis
//     tournées ; en pleine vitesse, plusieurs poses par image font le flou de vitesse.
//   • ouvrirRoulette(…) : le plein écran. La roue arrive, ses reliques s'allument une à une, elle prend son élan, tourne,
//     ralentit cran par cran… et s'arrête : l'éclair, l'onde de choc, les étincelles, le nom qui claque. Puis la
//     révélation de la relique en vidéo (/videos/techniques/<id>.mp4) et la carte de la technique.
//     Le tirage est fait par le bot pendant que la roue tourne (piocher()) : elle s'arrête sur ce qu'il a tiré.
//     En essai (avant la VF 1.0), elle s'arrête au hasard et rien n'est gardé.
//   • ouvrirRoulette({ couronne }) : le Haki des rois, pour le seul pirate que le sort a désigné (pas de roue : la couronne).
// Les bruitages sont ceux du site (rien si les sons sont coupés). Avec « réduire les animations » : pas de roue qui
// tourne, la carte tout de suite. Les signes gravés et les reliques sont inventés (les noms des techniques sont ceux du manga).

const TAU = Math.PI * 2;
const JADE = "#2fd39a", JADE_CLAIR = "#c2f7e1";
const borne = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
const freine = (u, p = 3) => 1 - (1 - borne(u)) ** p; // (vite au début, doucement à la fin)
const elastique = (u) => { const x = borne(u) - 1; return 1 + 2.70158 * x * x * x + 1.70158 * x * x; }; // (dépasse un peu, puis revient)
const rvb = (h) => { const v = Number.parseInt(String(h).slice(1), 16) || 0; return [(v >> 16) & 255, (v >> 8) & 255, v & 255]; };
const rgba = (c, a) => { const [r, g, b] = Array.isArray(c) ? c : rvb(c); return `rgba(${Math.round(r)},${Math.round(g)},${Math.round(b)},${a})`; };
function alea(graine) {
  let s = graine >>> 0;
  return () => { s = (s + 0x6d2b79f5) >>> 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const toile = (l, h) => { const c = document.createElement("canvas"); c.width = l; c.height = h; return c; };
const charger = (src) => new Promise((ok) => { const im = new Image(); im.decoding = "async"; im.onload = () => ok(im); im.onerror = () => ok(null); im.src = src; });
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

// un signe inventé (deux à quatre traits), dans un carré de −0,5 à 0,5 : l'écriture ancienne de la salle des fruits
function signe(c, rng) {
  const traits = 2 + Math.floor(rng() * 3);
  c.beginPath();
  for (let k = 0; k < traits; k++) {
    const q = Math.floor(rng() * 7);
    if (q === 0) { const x = (Math.floor(rng() * 3) - 1) * 0.3; c.moveTo(x, -0.42); c.lineTo(x, 0.42); }
    else if (q === 1) { const y = (Math.floor(rng() * 3) - 1) * 0.36; c.moveTo(-0.34, y); c.lineTo(0.34, y); }
    else if (q === 2) { const a = Math.floor(rng() * 4) * (Math.PI / 2); c.moveTo(Math.cos(a) * 0.3, Math.sin(a) * 0.3); c.arc(0, 0, 0.3, a, a + Math.PI); }
    else if (q === 3) { const x = (rng() - 0.5) * 0.5, y = (rng() - 0.5) * 0.6; c.moveTo(x + 0.05, y); c.arc(x, y, 0.05, 0, TAU); }
    else if (q === 4) { const d = rng() < 0.5 ? 1 : -1; c.moveTo(-0.3 * d, -0.38); c.lineTo(0.3 * d, 0.38); }
    else if (q === 5) { c.moveTo(-0.32, 0.3); c.lineTo(0, -0.34); c.lineTo(0.32, 0.3); }
    else { c.moveTo(0.2, 0); c.arc(0, 0, 0.2, 0, TAU); }
  }
  c.stroke();
}

// ============================================================================================================
// LA ROUE
// ============================================================================================================
// ids : les techniques, dans l'ordre de la roue (la première en haut, puis dans le sens des aiguilles) ; teintes : leur couleur.
// Ce qu'on règle de l'extérieur (r) : angle (en radians, dans le sens des aiguilles), allume[i] (0 éteinte… 1 allumée),
// lueur, cible (la couleur de la lueur, en [r, v, b]), choisi et ouvert (le moyeu s'ouvre sur la relique choisie), echelle.
// avancer(dt) fait vivre l'aiguille (et appelle surCran à chaque clou qui la lâche) ; dessiner() dessine.
export function creerRoue(canvas, { ids, teintes = {}, image = (id) => `/img/techniques/${id}.webp` } = {}) {
  const n = ids.length, S = TAU / n;
  const g = canvas.getContext("2d");
  const RA = 0.565; // le centre des alcôves (en rayons de roue)
  const RAYON = 0.43; // le rayon de la roue (en largeurs de toile) : le reste, c'est la place de l'aiguille et de la lueur
  const PRISE = 0.12 * S, LACHE = 0.085 * S, PLI = 0.5; // l'aiguille : un clou la prend un peu avant le haut, la lâche un peu après
  const r = { angle: 0, allume: ids.map(() => 1), lueur: 0.45, teinte: rvb(JADE), cible: rvb(JADE), choisi: -1, ouvert: 0, echelle: 1, aiguille: 0, flou: true, qualite: 8, prete: false, surCran: null };
  const couleur = (i) => teintes[ids[i]] || JADE;
  let W = 0, F = 0, vive = null, sombre = null, t = 0, avant = 0, avantDessin = 0, vA = 0, cran = null, sens = 1, vitesse = 0;
  const imgs = ids.map(() => null), eteintes = ids.map(() => null);

  // une face de la roue (allumée ou éteinte), peinte une fois : la pierre, les douze quartiers, les alcôves et leurs
  // reliques, la bande de signes, les clous
  function peindre(vif) {
    const c = toile(F, F), x = c.getContext("2d");
    const R = F / 2 - 2;
    x.translate(F / 2, F / 2);
    x.scale(R, R);
    const rng = alea(4177); // (le même grain sur les deux faces)
    // la pierre, et son grain
    let gr = x.createRadialGradient(0, 0, 0.1, 0, 0, 1);
    gr.addColorStop(0, "#2a2033"); gr.addColorStop(0.55, "#17111e"); gr.addColorStop(1, "#0b0710");
    x.fillStyle = gr;
    x.beginPath(); x.arc(0, 0, 1, 0, TAU); x.fill();
    for (let k = 0; k < 1700; k++) {
      const a = rng() * TAU, d = Math.sqrt(rng()) * 0.92, s = 0.004 + rng() * 0.008;
      x.fillStyle = rng() < 0.5 ? "rgba(255,255,255,0.035)" : "rgba(0,0,0,0.14)";
      x.fillRect(Math.cos(a) * d, Math.sin(a) * d, s, s);
    }
    // les quartiers (à la couleur de leur technique quand la roue est allumée)
    for (let i = 0; i < n; i++) {
      const a0 = -Math.PI / 2 + (i - 0.5) * S, a1 = a0 + S;
      const ax = Math.sin(i * S) * RA, ay = -Math.cos(i * S) * RA;
      x.beginPath(); x.arc(0, 0, 0.795, a0, a1); x.arc(0, 0, 0.275, a1, a0, true); x.closePath();
      x.fillStyle = i % 2 ? "#16101c" : "#120c17";
      x.fill();
      if (vif) {
        const gg = x.createRadialGradient(ax, ay, 0.02, ax, ay, 0.47);
        gg.addColorStop(0, rgba(couleur(i), 0.5)); gg.addColorStop(0.5, rgba(couleur(i), 0.15)); gg.addColorStop(1, rgba(couleur(i), 0.03));
        x.fillStyle = gg;
        x.fill();
      }
    }
    // les rainures entre les quartiers
    for (let i = 0; i < n; i++) {
      const a = -Math.PI / 2 + (i + 0.5) * S, cs = Math.cos(a), sn = Math.sin(a);
      x.strokeStyle = "rgba(0,0,0,0.62)"; x.lineWidth = 0.016;
      x.beginPath(); x.moveTo(cs * 0.275, sn * 0.275); x.lineTo(cs * 0.795, sn * 0.795); x.stroke();
      x.strokeStyle = vif ? rgba(JADE, 0.4) : "rgba(255,255,255,0.06)"; x.lineWidth = 0.0035;
      x.beginPath(); x.moveTo(cs * 0.285, sn * 0.285); x.lineTo(cs * 0.785, sn * 0.785); x.stroke();
    }
    // les alcôves et leurs reliques
    for (let i = 0; i < n; i++) {
      const ax = Math.sin(i * S) * RA, ay = -Math.cos(i * S) * RA;
      x.beginPath(); x.arc(ax, ay, 0.168, 0, TAU);
      gr = x.createRadialGradient(ax, ay, 0.02, ax, ay, 0.168);
      gr.addColorStop(0, "#06040a"); gr.addColorStop(0.8, "#0e0a13"); gr.addColorStop(1, "#1d1625");
      x.fillStyle = gr;
      x.fill();
      if (vif) {
        gr = x.createRadialGradient(ax, ay, 0, ax, ay, 0.168);
        gr.addColorStop(0, rgba(couleur(i), 0.58)); gr.addColorStop(0.7, rgba(couleur(i), 0.14)); gr.addColorStop(1, rgba(couleur(i), 0));
        x.fillStyle = gr;
        x.fill();
        x.shadowColor = rgba(couleur(i), 0.9); x.shadowBlur = R * 0.05;
        x.strokeStyle = rgba(couleur(i), 0.9); x.lineWidth = 0.01;
        x.stroke();
        x.shadowBlur = 0;
      } else { x.strokeStyle = "rgba(255,255,255,0.09)"; x.lineWidth = 0.008; x.stroke(); }
      const im = vif ? imgs[i] : eteintes[i];
      if (im) { x.save(); x.rotate(i * S); x.translate(0, -RA); x.drawImage(im, -0.2, -0.2, 0.4, 0.4); x.restore(); }
    }
    // l'anneau du milieu et ses graduations
    x.beginPath(); x.arc(0, 0, 0.26, 0, TAU);
    x.lineWidth = 0.03; x.strokeStyle = vif ? "#1b6f55" : "#241d2b"; x.stroke();
    x.lineWidth = 0.006; x.strokeStyle = vif ? rgba(JADE_CLAIR, 0.85) : "rgba(255,255,255,0.1)";
    if (vif) { x.shadowColor = rgba(JADE, 0.9); x.shadowBlur = R * 0.03; }
    x.stroke();
    x.shadowBlur = 0;
    x.strokeStyle = "rgba(255,255,255,0.16)"; x.lineWidth = 0.004;
    for (let k = 0; k < 60; k++) { const a = (k / 60) * TAU; x.beginPath(); x.moveTo(Math.cos(a) * 0.283, Math.sin(a) * 0.283); x.lineTo(Math.cos(a) * (k % 5 ? 0.296 : 0.306), Math.sin(a) * (k % 5 ? 0.296 : 0.306)); x.stroke(); }
    // la bande des signes
    x.beginPath(); x.arc(0, 0, 0.8575, 0, TAU);
    x.lineWidth = 0.115; x.strokeStyle = vif ? "#0f1a17" : "#0f0a14"; x.stroke();
    for (const rr of [0.8, 0.915]) {
      x.beginPath(); x.arc(0, 0, rr, 0, TAU);
      x.lineWidth = 0.005; x.strokeStyle = vif ? rgba(JADE, 0.75) : "rgba(255,255,255,0.08)";
      if (vif) { x.shadowColor = rgba(JADE, 0.9); x.shadowBlur = R * 0.025; }
      x.stroke();
      x.shadowBlur = 0;
    }
    const rs = alea(912);
    x.lineCap = "round"; x.lineJoin = "round";
    for (let k = 0; k < 48; k++) {
      x.save();
      x.rotate((k / 48) * TAU + 0.02);
      x.translate(0, -0.8575);
      x.scale(0.062, 0.062);
      x.lineWidth = 0.12;
      x.strokeStyle = vif ? rgba(JADE_CLAIR, 0.92) : "rgba(255,255,255,0.11)";
      if (vif) { x.shadowColor = rgba(JADE, 1); x.shadowBlur = R * 0.02; }
      signe(x, rs);
      x.restore();
    }
    // le bord de métal sombre
    x.beginPath(); x.arc(0, 0, 0.9625, 0, TAU);
    gr = x.createRadialGradient(0, 0, 0.925, 0, 0, 1);
    gr.addColorStop(0, "#0c0810"); gr.addColorStop(0.35, "#3d3348"); gr.addColorStop(0.7, "#221a2a"); gr.addColorStop(1, "#08050b");
    x.lineWidth = 0.075; x.strokeStyle = gr; x.stroke();
    // les clous, entre deux quartiers : c'est sur eux que l'aiguille claque
    for (let i = 0; i < n; i++) {
      const a = -Math.PI / 2 + (i + 0.5) * S, px = Math.cos(a) * 0.9625, py = Math.sin(a) * 0.9625;
      gr = x.createRadialGradient(px - 0.005, py - 0.005, 0.001, px, py, 0.019);
      if (vif) { gr.addColorStop(0, "#ffffff"); gr.addColorStop(0.45, "#a9f1d6"); gr.addColorStop(1, "#176a50"); x.shadowColor = rgba(JADE, 0.95); x.shadowBlur = R * 0.03; } else { gr.addColorStop(0, "#77707e"); gr.addColorStop(1, "#231d29"); }
      x.fillStyle = gr;
      x.beginPath(); x.arc(px, py, 0.019, 0, TAU); x.fill();
      x.shadowBlur = 0;
    }
    return c;
  }
  // la relique d'une alcôve éteinte : sa silhouette, presque dans le noir
  function eteindre(im) {
    const c = toile(200, 200), x = c.getContext("2d");
    x.drawImage(im, 0, 0, 200, 200);
    x.globalCompositeOperation = "source-atop";
    x.fillStyle = "rgba(9,6,13,0.74)";
    x.fillRect(0, 0, 200, 200);
    return c;
  }
  function repeindre() {
    if (!F) return;
    vive = peindre(true);
    sombre = peindre(false);
  }
  function taille() {
    const cote = Math.round(canvas.clientWidth || 0);
    if (!cote) return;
    const w = Math.max(220, Math.round(cote * Math.min(2, window.devicePixelRatio || 1)));
    if (w === W) return;
    W = w;
    canvas.width = canvas.height = W;
    F = Math.round(W * RAYON * 2) + 4;
    repeindre();
  }
  Promise.all(ids.map((id) => charger(image(id)))).then((liste) => {
    liste.forEach((im, i) => { imgs[i] = im; eteintes[i] = im ? eteindre(im) : null; });
    r.prete = true;
    repeindre();
  });
  // (le « ? » du moyeu : dans la police des titres du site)
  const POLICE = (getComputedStyle(document.documentElement).getPropertyValue("--titre") || "").trim() || "system-ui, sans-serif";
  try { document.fonts?.load?.(`40px ${POLICE}`, "?").then(() => {}).catch(() => {}); } catch {}

  // l'aiguille : un clou qui arrive la plie, puis la lâche (clac : surCran), et elle revient en tremblant
  function avancer(dt) {
    t += dt;
    const d = r.angle - avant;
    avant = r.angle;
    vitesse = dt > 0 ? d / dt : 0;
    const s = Math.abs(d) > 1e-6 ? (d > 0 ? 1 : -1) : sens;
    // (l'écart du clou le plus proche du haut : positif s'il a passé le haut, dans le sens des aiguilles)
    let e = (((r.angle + S / 2) % S) + S) % S;
    if (e > S / 2) e -= S;
    const pris = s > 0 ? e > -PRISE && e < LACHE : e < PRISE && e > -LACHE;
    if (pris) {
      const pli = s > 0 ? (e + PRISE) / (PRISE + LACHE) : (PRISE - e) / (PRISE + LACHE);
      const voulu = -s * PLI * pli;
      r.aiguille += (voulu - r.aiguille) * Math.min(1, dt * 70);
      vA = 0;
    } else {
      vA += (-950 * r.aiguille - 17 * vA) * dt;
      r.aiguille += vA * dt;
    }
    const c = Math.floor((r.angle + S / 2 - s * LACHE) / S);
    if (cran !== null && s === sens && c !== cran) r.surCran?.(Math.abs(c - cran), vitesse);
    cran = c;
    sens = s;
    for (let k = 0; k < 3; k++) r.teinte[k] += (r.cible[k] - r.teinte[k]) * Math.min(1, dt * 9);
  }

  function dessiner() {
    if (!W) return;
    const cx = W / 2, cy = W * 0.52, R = W * RAYON * r.echelle;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalAlpha = 1;
    g.globalCompositeOperation = "source-over";
    g.clearRect(0, 0, W, W);
    // la lueur, derrière la roue
    if (r.lueur > 0.01) {
      const gr = g.createRadialGradient(cx, cy, R * 0.7, cx, cy, Math.min(W * 0.5, R * 1.17));
      gr.addColorStop(0, rgba(r.teinte, 0.66 * r.lueur)); gr.addColorStop(0.5, rgba(r.teinte, 0.2 * r.lueur)); gr.addColorStop(1, rgba(r.teinte, 0));
      g.fillStyle = gr;
      g.fillRect(0, 0, W, W);
    }
    if (vive) {
      const ech = (R * 2) / (F - 4);
      const poser = (face, a, alpha) => {
        const cs = Math.cos(a) * ech, sn = Math.sin(a) * ech;
        g.globalAlpha = alpha;
        g.setTransform(cs, sn, -sn, cs, cx, cy);
        g.drawImage(face, -F / 2, -F / 2);
      };
      const d = r.angle - avantDessin;
      if (r.allume.every((v) => v > 0.995)) {
        // (en vitesse : plusieurs poses entre l'image d'avant et celle-ci, de plus en plus légères : le flou de vitesse)
        const poses = r.flou ? Math.max(1, Math.min(r.qualite, Math.ceil(Math.abs(d) / 0.035))) : 1;
        for (let k = 0; k < poses; k++) poser(vive, r.angle - (d * k) / poses, 1 / (k + 1));
      } else {
        poser(sombre, r.angle, 1);
        for (let i = 0; i < n; i++) {
          const v = r.allume[i];
          if (v <= 0.005) continue;
          g.setTransform(1, 0, 0, 1, 0, 0);
          g.save();
          const a0 = -Math.PI / 2 + (i - 0.5) * S + r.angle;
          g.beginPath(); g.moveTo(cx, cy); g.arc(cx, cy, R * 1.01, a0, a0 + S); g.closePath(); g.clip();
          poser(vive, r.angle, v);
          g.restore();
        }
      }
      g.globalAlpha = 1;
      g.setTransform(1, 0, 0, 1, 0, 0);
      // les traits de vitesse
      const v = Math.abs(vitesse);
      if (v > 3) {
        const f = borne((v - 3) / 10);
        g.globalCompositeOperation = "lighter";
        g.lineCap = "round";
        for (let k = 0; k < 9; k++) {
          const rr = R * (0.3 + 0.072 * k + 0.02 * Math.sin(k * 7.3));
          const a = r.angle * (1.15 + 0.07 * k) + k * 2.399, l = 0.25 + 0.9 * f;
          g.strokeStyle = rgba(k % 3 ? [255, 255, 255] : r.teinte, 0.05 + 0.13 * f);
          g.lineWidth = R * (0.004 + 0.004 * (k % 2));
          g.beginPath(); g.arc(cx, cy, rr, sens > 0 ? a - l : a, sens > 0 ? a : a + l); g.stroke();
        }
        g.globalCompositeOperation = "source-over";
      }
      // un reflet qui ne tourne pas (la lumière de la salle sur la pierre)
      const gs = g.createLinearGradient(cx - R, cy - R, cx + R * 0.25, cy + R * 0.25);
      gs.addColorStop(0, "rgba(255,255,255,0.11)"); gs.addColorStop(0.55, "rgba(255,255,255,0)");
      g.fillStyle = gs;
      g.beginPath(); g.arc(cx, cy, R * 0.92, 0, TAU); g.fill();
    }
    // le moyeu : un « ? » qui bat, puis il s'ouvre sur la relique choisie
    const o = r.ouvert, RH = R * (0.235 + 0.07 * elastique(o));
    const ch = o > 0 && r.choisi >= 0 ? rvb(couleur(r.choisi)) : rvb(JADE);
    const pouls = 0.5 + 0.5 * Math.sin(t * 2.6);
    let gh = g.createRadialGradient(cx, cy - RH * 0.3, RH * 0.1, cx, cy, RH);
    gh.addColorStop(0, "#33283d"); gh.addColorStop(1, "#0a070e");
    g.fillStyle = gh;
    g.beginPath(); g.arc(cx, cy, RH, 0, TAU); g.fill();
    gh = g.createRadialGradient(cx, cy, 0, cx, cy, RH);
    gh.addColorStop(0, rgba(ch, 0.3 + 0.2 * pouls + 0.3 * o)); gh.addColorStop(1, rgba(ch, 0));
    g.fillStyle = gh;
    g.fill();
    g.lineWidth = R * 0.014; g.strokeStyle = rgba(ch, 0.92); g.shadowColor = rgba(ch, 0.95); g.shadowBlur = R * 0.07;
    g.stroke();
    g.shadowBlur = 0;
    if (o < 0.98) {
      g.save();
      g.globalAlpha = 1 - o;
      g.translate(cx, cy + R * 0.012);
      g.scale(1 + 0.05 * pouls, 1 + 0.05 * pouls);
      g.fillStyle = JADE_CLAIR; g.shadowColor = JADE; g.shadowBlur = R * 0.09;
      g.font = `${Math.round(R * 0.27)}px ${POLICE}`;
      g.textAlign = "center"; g.textBaseline = "middle";
      g.fillText("?", 0, 0);
      g.restore();
    }
    if (o > 0.01 && r.choisi >= 0 && imgs[r.choisi]) {
      const c = R * 0.56 * elastique(o);
      g.globalAlpha = borne(o * 1.7);
      g.drawImage(imgs[r.choisi], cx - c / 2, cy - c / 2, c, c);
      g.globalAlpha = 1;
    }
    // l'aiguille (elle ne tourne pas : elle plie sous les clous)
    const L = R * 0.15, l = R * 0.058;
    g.save();
    g.translate(cx, cy - R * 1.06);
    g.rotate(r.aiguille);
    g.beginPath(); g.moveTo(0, L); g.lineTo(l, L * 0.16); g.lineTo(l * 0.62, -L * 0.22); g.lineTo(-l * 0.62, -L * 0.22); g.lineTo(-l, L * 0.16); g.closePath();
    const ga = g.createLinearGradient(-l, 0, l, 0);
    ga.addColorStop(0, "#14805d"); ga.addColorStop(0.42, JADE_CLAIR); ga.addColorStop(1, "#1c9870");
    g.fillStyle = ga; g.shadowColor = rgba(JADE, 0.95); g.shadowBlur = R * 0.07;
    g.fill();
    g.shadowBlur = 0;
    g.lineWidth = Math.max(1, R * 0.006); g.strokeStyle = "rgba(255,255,255,0.8)";
    g.stroke();
    g.beginPath(); g.arc(0, -L * 0.03, l * 0.36, 0, TAU);
    g.fillStyle = "#ffe9a8"; g.fill();
    g.lineWidth = Math.max(1, R * 0.004); g.strokeStyle = "rgba(70,45,10,0.85)"; g.stroke();
    g.restore();
    avantDessin = r.angle;
  }

  // où sont les choses, dans la toile (en fractions de sa largeur) : pour les étincelles du plein écran
  const point = (rayon, angle) => { const R = RAYON * r.echelle; return [0.5 + Math.cos(angle) * rayon * R, 0.52 + Math.sin(angle) * rayon * R]; };
  return {
    r, n, S, taille, avancer, dessiner, repeindre,
    // la technique sous l'aiguille ; l'angle où la roue montre la technique k sous l'aiguille (decalage : de −0,5 à 0,5 quartier)
    sous: () => ((Math.round(-r.angle / S) % n) + n) % n,
    angleDe: (k, decalage = 0) => -k * S - decalage * S,
    alcove: (i) => point(RA, -Math.PI / 2 + i * S + r.angle),
    pointe: () => point(0.91, -Math.PI / 2),
    centre: () => [0.5, 0.52],
    rayon: () => RAYON * r.echelle,
    vitesse: () => vitesse,
  };
}

// ============================================================================================================
// LES ÉTINCELLES DU PLEIN ÉCRAN (les gerbes, les ondes de choc, les braises qui montent)
// ============================================================================================================
function creerEtincelles(canvas) {
  const g = canvas.getContext("2d");
  let W = 0, H = 0, dpr = 1;
  const P = [], O = [];
  function taille() {
    dpr = Math.min(1.5, window.devicePixelRatio || 1);
    W = canvas.clientWidth || window.innerWidth;
    H = canvas.clientHeight || window.innerHeight;
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
  }
  // une gerbe : nb étincelles depuis (x, y), dans un cône autour de dir
  function gerbe(x, y, couleur, nb, { v0 = 120, v1 = 620, vie = 1, gros = 2.6, poids = 520, cone = TAU, dir = 0, blanc = 0.3, trait = true, frein = 1.6 } = {}) {
    const c = rvb(couleur);
    for (let k = 0; k < nb && P.length < 900; k++) {
      const a = dir + (Math.random() - 0.5) * cone, v = v0 + Math.random() ** 1.6 * (v1 - v0);
      P.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, poids, frein, age: 0, vie: vie * (0.45 + Math.random() * 0.75), gros: gros * (0.5 + Math.random()), c: Math.random() < blanc ? [255, 255, 255] : c, trait });
    }
  }
  function onde(x, y, couleur, { r0 = 0, r1 = 300, vie = 0.8, ep = 6, retard = 0 } = {}) { O.push({ x, y, c: rvb(couleur), r0, r1, vie, ep, age: -retard }); }
  // les braises : elles montent doucement du bas de l'écran
  let reste = 0;
  function braises(dt, couleur, parSeconde = 9) {
    reste += dt * parSeconde;
    const c = rvb(couleur);
    while (reste >= 1 && P.length < 900) {
      reste -= 1;
      P.push({ x: Math.random() * W, y: H + 8, vx: (Math.random() - 0.5) * 16, vy: -(22 + Math.random() * 60), poids: 0, frein: 0, age: 0, vie: 5 + Math.random() * 5, gros: 0.8 + Math.random() * 1.8, c: Math.random() < 0.25 ? [255, 255, 255] : c, trait: false, doux: 0.55 });
    }
  }
  function avancer(dt) {
    for (let k = P.length - 1; k >= 0; k--) {
      const p = P[k];
      p.age += dt;
      if (p.age >= p.vie) { P[k] = P[P.length - 1]; P.pop(); continue; }
      const f = Math.max(0, 1 - p.frein * dt);
      p.vx *= f; p.vy = p.vy * f + p.poids * dt;
      p.x += p.vx * dt; p.y += p.vy * dt;
    }
    for (let k = O.length - 1; k >= 0; k--) { O[k].age += dt; if (O[k].age >= O[k].vie) O.splice(k, 1); }
  }
  function dessiner() {
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, W, H);
    g.globalCompositeOperation = "lighter";
    g.lineCap = "round";
    for (const o of O) {
      if (o.age < 0) continue;
      const u = o.age / o.vie, rr = o.r0 + (o.r1 - o.r0) * freine(u, 3);
      g.strokeStyle = rgba(o.c, 0.9 * (1 - u) ** 2);
      g.lineWidth = Math.max(0.5, o.ep * (1 - u * 0.7));
      g.beginPath(); g.arc(o.x, o.y, rr, 0, TAU); g.stroke();
    }
    for (const p of P) {
      const u = p.age / p.vie, a = (p.doux || 1) * (u < 0.1 ? u / 0.1 : (1 - u) ** 1.4);
      if (p.trait) {
        g.strokeStyle = rgba(p.c, a);
        g.lineWidth = p.gros;
        g.beginPath(); g.moveTo(p.x, p.y); g.lineTo(p.x - p.vx * 0.035, p.y - p.vy * 0.035); g.stroke();
      } else {
        g.fillStyle = rgba(p.c, a * 0.22);
        g.beginPath(); g.arc(p.x, p.y, p.gros * 3, 0, TAU); g.fill();
        g.fillStyle = rgba(p.c, a);
        g.beginPath(); g.arc(p.x, p.y, p.gros, 0, TAU); g.fill();
      }
    }
    g.globalCompositeOperation = "source-over";
  }
  return { taille, gerbe, onde, braises, avancer, dessiner, vide: () => !P.length && !O.length };
}

// le mur de signes derrière la roue (une bande d'image, répétée : elle défile quand la roue tourne)
let murSignes = "";
function imageMur() {
  if (murSignes) return murSignes;
  const L = 360, Hh = 720, c = toile(L, Hh), x = c.getContext("2d");
  const rng = alea(3301);
  x.lineCap = "round"; x.lineJoin = "round";
  for (let col = 0; col < 5; col++) {
    const cx = 36 + col * 72;
    for (let y = 26 + rng() * 30; y < Hh - 10; y += 44 + rng() * 34) {
      x.save();
      x.translate(cx + (rng() - 0.5) * 6, y);
      x.scale(26, 26);
      x.lineWidth = 0.1;
      x.strokeStyle = rgba(JADE_CLAIR, 0.35 + rng() * 0.5);
      signe(x, rng);
      x.restore();
    }
  }
  try { murSignes = c.toDataURL("image/png"); } catch { murSignes = ""; }
  return murSignes;
}

// ============================================================================================================
// LE PLEIN ÉCRAN
// ============================================================================================================
export function ouvrirRoulette({
  catalogue = [], ids = [], teintes = {}, arc = 0,
  connu = "", // sa technique, si le bot l'a déjà tirée (la roue s'arrêtera dessus)
  piocher = null, // () → Promise<{ technique, texte }> : le tirage, fait par le bot
  essai = false, // avant la VF 1.0 : au hasard, et rien n'est gardé
  revoir = false, // il revoit sa roulette (rien n'est tiré)
  couronne = null, // le Haki des rois : { candidats, niveau } (pas de roue : la couronne)
  angle = 0, // l'angle de la roue de la page (celle du plein écran continue de là)
  son = () => {}, sonActif = () => false, allumerSon = null, precharger = null,
} = {}) {
  return new Promise((fini) => {
    const calme = Boolean(window.matchMedia?.("(prefers-reduced-motion: reduce)").matches);
    const T = (id) => catalogue.find((x) => x.id === id) || { id, nom: id, relique: "", famille: "", attaques: [], battle: "" };
    const n = ids.length;
    const V0 = 16.4; // la pleine vitesse de la roue (en radians par seconde : 2,6 tours)
    const etat = { phase: "", t: 0, cible: couronne ? "rois" : connu || "", erreur: "", attente: false, montre: false, zoom: 1, secousse: 0, tension: 0, defile: 0, passe: false, ferme: false, lent: 0.016 };
    const teinteDe = (id) => teintes[id] || JADE;
    const avant = document.activeElement;
    try { precharger?.(["taiko", "rt-cliquet", "br-tic", "br-charge", "souffle", "rt-grince", "br-roulement", "br-boum", "br-cymbale", "br-onde", "rt-ouvert", "br-paillettes", "br-fanfare"]); } catch {}

    // ---------- la structure ----------
    const ui = {};
    ui.murs = el("div", { class: "rlt-murs", "aria-hidden": "true" });
    ui.rayons = el("div", { class: "rlt-rayons", "aria-hidden": "true" });
    ui.roue = el("canvas", { class: "rlt-roue", "aria-hidden": "true" });
    ui.couronne = couronne ? el("img", { class: "rlt-couronne", src: "/img/techniques/rois.webp", alt: "", width: 400, height: 400 }) : null;
    ui.film = el("video", { class: "rlt-film", playsinline: true, "webkit-playsinline": true, preload: "auto", hidden: true });
    ui.nom = el("div", { class: "rlt-nom", "aria-hidden": "true" });
    ui.zone = el("div", { class: "rlt-zone" }, ui.rayons, couronne ? ui.couronne : ui.roue, ui.film, ui.nom);
    ui.etiquette = el("p", { class: "rlt-etiquette" });
    ui.actions = el("div", { class: "rlt-actions" });
    ui.sur = el("p", { class: "rlt-sur", text: couronne ? "GRAND LINE · un seul pirate par arc" : essai ? "ESSAI · rien n'est gardé" : revoir ? "GRAND LINE · ta roulette" : `GRAND LINE${arc ? ` · arc ${arc}` : ""} · une technique par pirate` });
    ui.titre = el("h2", { class: "rlt-titre", text: couronne ? "Le Haki des rois" : "La roulette des techniques" });
    ui.scene = el("div", { class: "rlt-scene" }, el("div", { class: "rlt-tete" }, ui.sur, ui.titre), ui.zone, el("div", { class: "rlt-bas" }, ui.etiquette, ui.actions));
    ui.carte = el("div", { class: "rlt-carte", hidden: true });
    ui.fx = el("canvas", { class: "rlt-fx", "aria-hidden": "true" });
    ui.eclair = el("div", { class: "rlt-eclair", "aria-hidden": "true" });
    ui.annonce = el("p", { class: "rlt-annonce", "aria-live": "assertive" });
    ui.sonB = el("button", { class: "rlt-coin rlt-son", type: "button", onclick: () => { if (!sonActif()) { try { allumerSon?.(); } catch {} } majSon(); } });
    ui.passer = el("button", { class: "rlt-coin rlt-passer", type: "button", hidden: true, onclick: () => passer() }, "Passer ›");
    ui.fermer = el("button", { class: "rlt-coin rlt-fermer", type: "button", "aria-label": "Fermer la roulette", onclick: () => fermer() }, "✕");
    const racine = el("div", { class: `rlt${couronne ? " rois" : ""}`, role: "dialog", "aria-modal": "true", "aria-label": couronne ? "Le Haki des rois" : "La roulette des techniques" },
      ui.murs, ui.scene, ui.carte, ui.fx, ui.eclair, ui.sonB, ui.passer, ui.fermer, ui.annonce);
    const teindre = (c) => { racine.style.setProperty("--c", c); racine.style.setProperty("--cr", rvb(c).join(", ")); };
    teindre(couronne ? teinteDe("rois") : JADE);
    const mur = imageMur();
    if (mur) ui.murs.style.backgroundImage = `url(${mur})`;
    function majSon() {
      const oui = sonActif();
      ui.sonB.hidden = !allumerSon && !oui;
      ui.sonB.textContent = oui ? "🔊 Son" : "🔇 Allumer le son";
      ui.sonB.setAttribute("aria-pressed", String(oui));
      ui.sonB.disabled = oui;
    }
    majSon();
    // (sur iPhone, une vidéo ne joue avec le son que si elle a déjà été lancée pendant un geste : on l'amorce tout de
    // suite, pendant le clic, avec un tout petit film noir et muet ; la révélation pourra alors jouer avec son bruitage)
    if (sonActif() && !calme) {
      try { ui.film.muted = false; ui.film.src = "/videos/techniques/amorce.mp4"; const p = ui.film.play(); if (p?.then) p.then(() => { if (etat.phase !== "film") ui.film.pause(); }).catch(() => {}); } catch {}
    }
    document.body.append(racine);
    const defilement = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const roue = couronne ? null : creerRoue(ui.roue, { ids, teintes });
    const fx = creerEtincelles(ui.fx);
    if (roue) roue.r.angle = angle;
    // (les positions de la roue, dans l'écran)
    const dansEcran = ([u, v]) => { const b = (roue ? ui.roue : ui.zone).getBoundingClientRect(); return [b.left + u * b.width, b.top + v * b.height]; };
    const milieu = () => (roue ? dansEcran(roue.centre()) : dansEcran([0.5, 0.5]));
    const rayonEcran = () => (roue ? ui.roue.getBoundingClientRect().width * roue.rayon() : ui.zone.getBoundingClientRect().width * 0.36);
    function tailles() { roue?.taille(); fx.taille(); }
    tailles();
    window.addEventListener("resize", tailles);

    // ---------- l'horloge du spectacle ----------
    let raf = 0, dernier = 0, horloge = 0;
    const taches = [];
    const plusTard = (delai, f) => taches.push({ t: horloge + delai, f });
    const debut = {}, phases = {};
    function entrer(phase) {
      etat.phase = phase;
      etat.t = 0;
      debut[phase]?.();
    }
    function tic(maintenant) {
      raf = requestAnimationFrame(tic);
      const dt = Math.min(0.1, Math.max(0.001, (maintenant - (dernier || maintenant)) / 1000)); // (en dessous de 10 images par seconde, le spectacle ralentit plutôt que de sauter)
      dernier = maintenant;
      horloge += dt;
      etat.t += dt;
      for (let k = taches.length - 1; k >= 0; k--) if (taches[k].t <= horloge) { const f = taches[k].f; taches.splice(k, 1); try { f(); } catch {} }
      phases[etat.phase]?.(dt);
      // (un appareil qui peine : moins de poses pour le flou de vitesse)
      etat.lent += (dt - etat.lent) * 0.06;
      if (roue) {
        if (etat.lent > 0.027 && roue.r.qualite > 2) { roue.r.qualite--; etat.lent = 0.02; }
        roue.avancer(dt);
        if (!ui.scene.classList.contains("part") && ui.film.hidden) roue.dessiner();
        etat.defile += dt * (14 + Math.abs(roue.vitesse()) * 46);
      } else etat.defile += dt * (14 + etat.tension * 500);
      fx.braises(dt, racine.style.getPropertyValue("--c") || JADE, etat.phase === "carte" ? 14 : 8);
      fx.avancer(dt);
      fx.dessiner();
      etat.secousse *= Math.max(0, 1 - dt * 7);
      const sx = etat.secousse > 0.3 ? (Math.random() - 0.5) * 2 * etat.secousse : 0, sy = etat.secousse > 0.3 ? (Math.random() - 0.5) * 2 * etat.secousse : 0;
      ui.scene.style.transform = `translate3d(${sx.toFixed(1)}px, ${sy.toFixed(1)}px, 0) scale(${etat.zoom.toFixed(4)})`;
      ui.murs.style.transform = `translate3d(0, ${(-(etat.defile % 720)).toFixed(1)}px, 0)`;
      racine.style.setProperty("--tension", etat.tension.toFixed(3));
    }

    // ---------- le tirage (le bot), pendant que la roue tourne ----------
    function tirer() {
      etat.erreur = "";
      if (etat.cible || etat.attente) return;
      if (essai || !piocher) { etat.cible = ids[Math.floor(Math.random() * n)]; return; }
      etat.attente = true;
      Promise.resolve().then(piocher).then((d) => {
        if (d?.technique && ids.includes(d.technique)) etat.cible = d.technique;
        else etat.erreur = d?.texte || "Le bot n'a pas répondu. Réessaie dans un instant.";
      }).catch(() => { etat.erreur = "Impossible de joindre le bot. Vérifie ta connexion."; }).finally(() => { etat.attente = false; });
    }

    // ---------- la roue arrive : ses reliques s'allument une à une ----------
    debut.entree = () => {
      roue.r.allume.fill(0);
      roue.r.echelle = 0.7;
      roue.r.lueur = 0.1;
      son("taiko", { volume: 0.9 });
      plusTard(0.16, () => { const [x, y] = milieu(); fx.onde(x, y, JADE, { r0: rayonEcran() * 0.5, r1: rayonEcran() * 1.5, vie: 0.7, ep: 5 }); fx.gerbe(x, y + rayonEcran() * 0.9, "#9fb7ad", 34, { v0: 40, v1: 260, vie: 1.1, gros: 2.2, poids: 60, cone: Math.PI, dir: -Math.PI / 2, blanc: 0.1, trait: false }); etat.secousse = 7; });
    };
    phases.entree = () => {
      const t = etat.t;
      roue.r.echelle = 0.7 + 0.3 * elastique(t / 0.5);
      roue.r.lueur = 0.1 + 0.4 * borne(t / 0.8);
      for (let i = 0; i < n; i++) {
        const v = borne((t - 0.32 - i * 0.05) / 0.16);
        if (v > 0 && roue.r.allume[i] === 0) { son("rt-cliquet", { volume: 0.4 }); const [x, y] = dansEcran(roue.alcove(i)); fx.gerbe(x, y, teinteDe(ids[i]), 6, { v0: 30, v1: 170, vie: 0.6, gros: 1.8, poids: 120 }); }
        roue.r.allume[i] = v;
      }
      if (t > 0.32 + n * 0.05 + 0.3) entrer("elan");
    };
    // ---------- l'élan : elle recule, puis part ----------
    debut.elan = () => {
      etat.a0 = roue.r.angle;
      etat.parti = false;
      roue.r.allume.fill(1);
      roue.r.choisi = -1; roue.r.ouvert = 0; roue.r.lueur = 0.5;
      tirer();
      son("br-charge", { volume: 0.7 });
      ui.passer.hidden = false;
      ui.actions.replaceChildren();
      ui.etiquette.textContent = "";
      ui.etiquette.classList.remove("erreur");
    };
    phases.elan = () => {
      const t = etat.t, RECUL = 0.55, TR = 0.5, TA = 0.85;
      if (t < TR) { const u = freine(t / TR, 2); roue.r.angle = etat.a0 - RECUL * Math.sin((Math.PI / 2) * u); etat.zoom = 1 - 0.045 * u; return; }
      if (!etat.parti) { etat.parti = true; son("souffle", { volume: 1 }); son("rt-grince", { volume: 1, duree: 2.6 }); etat.secousse = 4; }
      const u = Math.min(1, (t - TR) / TA);
      roue.r.angle = etat.a0 - RECUL + (V0 * TA * u * u) / 2;
      etat.zoom = 0.955 + 0.095 * freine(u, 2);
      roue.r.lueur = 0.5 + 0.3 * u;
      if (u >= 1) entrer("croisiere");
    };
    // ---------- pleine vitesse (le temps que le bot réponde) ----------
    phases.croisiere = (dt) => {
      roue.r.angle += V0 * dt;
      etat.zoom = 1.05;
      if (etat.cible && etat.t > 1.15) entrer("freinage");
      else if (!etat.cible && !etat.attente && etat.t > 0.9) entrer("echec");
      else if (etat.t > 16) { etat.erreur = "Le bot met trop de temps à répondre. Réessaie dans un instant."; entrer("echec"); }
    };
    // ---------- elle ralentit, cran par cran, jusqu'à la technique tirée ----------
    debut.freinage = () => {
      const k = ids.indexOf(etat.cible), h = Math.random();
      // (où elle s'arrête dans le quartier : souvent juste après le clou, ou tout près du suivant : le suspense)
      const decalage = h < 0.3 ? 0.36 + Math.random() * 0.06 : h < 0.52 ? -(0.38 + Math.random() * 0.04) : (Math.random() - 0.5) * 0.5;
      const P = 2.6, TMIN = 5.4, a = roue.r.angle;
      let D = (V0 * TMIN) / P;
      D += (((roue.angleDe(k, decalage) - (a + D)) % TAU) + TAU) % TAU;
      etat.fa = a; etat.fD = D; etat.fP = P; etat.fT = (P * D) / V0;
      plusTard(Math.max(0, etat.fT - 1.95), () => son("br-roulement", { volume: 0.9 }));
    };
    phases.freinage = () => {
      const u = borne(etat.t / etat.fT);
      roue.r.angle = etat.fa + etat.fD * (1 - (1 - u) ** etat.fP);
      etat.zoom = 1.05 + 0.09 * freine(u, 2);
      etat.tension = u * u;
      roue.r.lueur = 0.8 - 0.25 * u;
      if (u >= 1) entrer("arret");
    };
    phases.arret = () => { etat.tension = 1; if (etat.t > 0.36) entrer("impact"); };
    // ---------- le bot n'a pas répondu : la roue s'arrête doucement, rien n'est tiré ----------
    debut.echec = () => { etat.fa = roue.r.angle; ui.passer.hidden = true; };
    phases.echec = () => {
      const TF = 2.4, u = borne(etat.t / TF);
      roue.r.angle = etat.fa + ((V0 * TF) / 2.2) * (1 - (1 - u) ** 2.2);
      etat.zoom = 1.05 - 0.05 * u;
      roue.r.lueur = 0.8 - 0.35 * u;
      if (u >= 1) {
        ui.etiquette.textContent = etat.erreur || "Le bot n'a pas répondu. Réessaie dans un instant.";
        ui.etiquette.classList.add("erreur");
        ui.etiquette.style.removeProperty("color");
        const b = el("button", { class: "btn btn-plein", type: "button", onclick: () => entrer("elan") }, "🎰 Réessayer");
        ui.actions.replaceChildren(b, el("button", { class: "btn btn-contour", type: "button", onclick: () => fermer() }, "Plus tard"));
        entrer("repos");
        b.focus();
      }
    };
    phases.repos = (dt) => { roue.r.angle += 0.12 * dt; etat.zoom = 1; etat.tension = 0; };

    // ---------- l'arrêt : l'éclair, l'onde de choc, les étincelles, le nom qui claque ----------
    debut.impact = () => {
      const id = etat.cible, c = teinteDe(id), t = T(id);
      etat.montre = true;
      etat.secousse = 18;
      teindre(c);
      ui.eclair.classList.remove("boum");
      void ui.eclair.offsetWidth;
      ui.eclair.classList.add("boum");
      const [x, y] = milieu(), R = rayonEcran();
      fx.onde(x, y, "#ffffff", { r0: R * 0.2, r1: R * 2.8, vie: 0.7, ep: 12 });
      fx.onde(x, y, c, { r0: R * 0.1, r1: R * 2.2, vie: 1, ep: 7, retard: 0.09 });
      fx.onde(x, y, c, { r0: 0, r1: R * 1.6, vie: 1.2, ep: 4, retard: 0.22 });
      if (roue) {
        const k = ids.indexOf(id);
        roue.r.choisi = k;
        roue.r.cible = rvb(c);
        const [ax, ay] = dansEcran(roue.alcove(k));
        fx.gerbe(ax, ay, c, 150, { v0: 160, v1: 980, vie: 1.25, gros: 3 });
        fx.gerbe(x, y, c, 70, { v0: 120, v1: 620, vie: 1.1, gros: 2.4, blanc: 0.6 });
      } else {
        fx.gerbe(x, y, c, 190, { v0: 160, v1: 1050, vie: 1.3, gros: 3.2, blanc: 0.25 });
        fx.gerbe(x, y, "#ffd36b", 70, { v0: 120, v1: 700, vie: 1.2, gros: 2.4, blanc: 0.1 });
      }
      son("br-boum", { volume: 1 }); son("br-cymbale", { volume: 0.7 }); son("br-onde", { volume: 0.85 }); son("rt-ouvert", { volume: 0.55, retard: 0.08 });
      plusTard(0.95, () => son("br-paillettes", { volume: 0.85 }));
      ui.nom.replaceChildren(el("span", { class: "rlt-nom-sur", text: couronne ? "Le sort t'a choisi" : essai ? "Essai" : "Ta technique" }), el("strong", { text: t.nom }), el("span", { class: "rlt-nom-relique", text: t.relique }));
      ui.nom.classList.remove("claque");
      void ui.nom.offsetWidth;
      ui.nom.classList.add("claque");
      ui.etiquette.textContent = "";
      ui.annonce.textContent = couronne ? "Le sort t'a choisi : tu as le Haki des rois." : `La roulette s'arrête sur : ${t.nom}.`;
      ui.passer.hidden = false;
      racine.classList.add("choisi");
    };
    phases.impact = (dt) => {
      const t = etat.t;
      etat.tension = Math.max(0, 1 - t / 0.5);
      etat.zoom = 1.06 + 0.12 * Math.max(0, 1 - t / 0.3) ** 2;
      if (roue) {
        const k = roue.r.choisi;
        for (let i = 0; i < n; i++) if (i !== k) roue.r.allume[i] += (0.1 - roue.r.allume[i]) * Math.min(1, dt * 7);
        roue.r.ouvert = borne(t / 0.6);
        roue.r.lueur = 1 - 0.3 * borne(t / 1.4);
        if (Math.random() < dt * 26) { const [ax, ay] = dansEcran(roue.alcove(k)); fx.gerbe(ax, ay, teinteDe(etat.cible), 2, { v0: 30, v1: 190, vie: 0.9, gros: 2, poids: -60, trait: false }); }
      } else if (Math.random() < dt * 30) { const [x, y] = milieu(); fx.gerbe(x + (Math.random() - 0.5) * rayonEcran(), y + (Math.random() - 0.5) * rayonEcran(), Math.random() < 0.5 ? "#ffd36b" : teinteDe("rois"), 2, { v0: 20, v1: 160, vie: 1, gros: 2, poids: -70, trait: false }); }
      if (t > 2.35 || (etat.passe && t > 0.2)) entrer(calme || etat.passe ? "carte" : "film");
    };
    // ---------- la révélation de la relique, en vidéo ----------
    debut.film = () => {
      ui.film.src = `/videos/techniques/${etat.cible}.mp4`;
      ui.film.muted = !sonActif();
      ui.film.hidden = false;
      void ui.film.offsetWidth;
      ui.film.classList.add("la");
      ui.nom.classList.add("part");
      const p = ui.film.play();
      if (p?.catch) p.catch(() => { ui.film.muted = true; ui.film.play().catch(() => { if (etat.phase === "film") entrer("carte"); }); });
    };
    phases.film = () => { etat.zoom += (1 - etat.zoom) * 0.08; etat.tension = 0; if (etat.t > 14 || etat.passe) entrer("carte"); };
    const finFilm = () => { if (etat.phase === "film") entrer("carte"); };
    ui.film.addEventListener("timeupdate", () => { if (ui.film.duration && ui.film.currentTime > ui.film.duration - 0.85) finFilm(); });
    ui.film.addEventListener("ended", finFilm);
    ui.film.addEventListener("error", finFilm);
    ui.film.addEventListener("click", finFilm);
    // ---------- la carte de la technique ----------
    debut.carte = () => {
      const id = etat.cible, t = T(id);
      etat.montre = true;
      etat.zoom = 1; etat.tension = 0;
      teindre(teinteDe(id));
      try { ui.film.pause(); } catch {}
      ui.film.classList.remove("la");
      ui.scene.classList.add("part");
      ui.passer.hidden = true;
      const boucle = el("video", { class: "rlt-carte-boucle", muted: true, loop: true, playsinline: true, "webkit-playsinline": true, autoplay: !calme, preload: "auto", poster: `/img/techniques/${id}-scene.jpg`, src: `/videos/techniques/${id}-boucle.mp4`, disablepictureinpicture: true, "aria-hidden": "true" });
      boucle.muted = true;
      const paliers = couronne
        ? [["Niveau 1", t.attaques[0], true], ["Niveau 3", t.attaques[1], (couronne.niveau || 1) >= 3], ["Éveil", t.attaques[2], (couronne.niveau || 1) >= 5]]
        : [["Niveau 1", t.attaques[0], true], ["Niveau 3", t.attaques[1], false], ["Éveil", t.attaques[2], false]];
      const b = el("button", { class: "btn btn-plein", type: "button", onclick: () => fermer() }, couronne ? "👑 Compris" : essai ? "Fermer" : revoir ? "Fermer" : "⚔️ C'est parti");
      ui.carte.replaceChildren(el("div", { class: "rlt-carte-cadre" },
        el("div", { class: "rlt-carte-vue" }, boucle),
        el("div", { class: "rlt-carte-texte" },
          el("p", { class: "rlt-sur", text: couronne ? "Unique · le sort t'a choisi" : essai ? "Essai · rien n'est gardé" : `Ta technique${arc ? ` · arc ${arc}` : ""}` }),
          el("h3", { class: "rlt-carte-nom", text: t.nom }),
          el("div", { class: "rlt-puces" }, t.famille ? el("span", { text: t.famille }) : null, el("span", { class: "c", text: couronne ? "Unique" : "Technique" })),
          el("p", { class: "rlt-carte-relique" }, couronne ? "Sa relique : " : "Ta relique : ", el("strong", { text: t.relique.toLowerCase() }), "."),
          el("ul", { class: "rlt-attaques" }, ...paliers.filter((p) => p[1]).map(([quand, quoi, acquis]) => el("li", { class: acquis ? "acquis" : "" }, el("span", { class: "rlt-attaque-quand", text: quand }), el("strong", { text: quoi }), el("em", { text: acquis ? "tu la connais" : "à débloquer" })))),
          el("p", { class: "rlt-carte-battle" }, el("strong", { text: "Sur L'Île sans retour" }), t.battle),
          el("p", { class: "rlt-carte-note", text: couronne
            ? `${couronne.candidats > 1 ? `Parmi ${couronne.candidats} pirates, c'est toi. ` : ""}Il s'ajoute à ta technique jusqu'à la fin de l'arc. Ce n'est pas un titre : il est fort, mais il ne fait pas gagner à tous les coups.`
            : essai ? "La VF 1.0 n'est pas encore ouverte : c'était un essai. Ta vraie technique sera tirée à l'ouverture, et elle te suivra jusqu'à la fin de l'arc."
              : "Elle te suit sur L'Île sans retour jusqu'à la fin de l'arc. Entraîne-toi chaque jour pour débloquer ses attaques. Le fruit du démon, c'est en plus : tends la main quand il en dérive un." }),
          el("div", { class: "rlt-actions" }, b, essai ? el("button", { class: "btn btn-contour", type: "button", onclick: () => rejouer() }, "🎰 Refaire un essai") : null),
        ),
      ));
      ui.carte.hidden = false;
      void ui.carte.offsetWidth;
      ui.carte.classList.add("la");
      son("br-fanfare", { volume: 0.8 });
      const [x, y] = [window.innerWidth / 2, window.innerHeight * 0.4];
      fx.gerbe(x, y, teinteDe(id), 60, { v0: 80, v1: 520, vie: 1.4, gros: 2.4, poids: 160 });
      b.focus({ preventScroll: true });
    };
    phases.carte = () => {};
    // (en essai : on recommence, la roue repart)
    function rejouer() {
      if (!roue) return;
      etat.cible = ""; etat.passe = false; etat.montre = false;
      ui.carte.classList.remove("la");
      ui.carte.hidden = true;
      ui.carte.replaceChildren();
      ui.film.hidden = true;
      ui.film.removeAttribute("src");
      ui.scene.classList.remove("part");
      ui.nom.classList.remove("claque", "part");
      racine.classList.remove("choisi");
      teindre(JADE);
      roue.r.cible = rvb(JADE);
      entrer("elan");
    }

    // ---------- le Haki des rois : pas de roue, la couronne descend ----------
    debut.couronne = () => {
      son("br-charge", { volume: 0.8 });
      plusTard(0.9, () => son("br-roulement", { volume: 0.9 }));
      ui.etiquette.textContent = "Le Haki des rois a choisi…";
    };
    phases.couronne = () => {
      const u = borne(etat.t / 2.8);
      etat.tension = u;
      etat.zoom = 0.9 + 0.14 * freine(u, 2);
      ui.couronne.style.opacity = String(borne(etat.t / 0.8));
      ui.couronne.style.transform = `translateY(${(-38 * (1 - freine(u, 3))).toFixed(1)}%) scale(${(0.62 + 0.38 * freine(u, 2)).toFixed(3)}) rotate(${(Math.sin(etat.t * 9) * 2.5 * u).toFixed(2)}deg)`;
      if (Math.random() < 0.3 * u) { const [x, y] = milieu(); const a = Math.random() * TAU, R = rayonEcran() * (1.2 + Math.random()); fx.gerbe(x + Math.cos(a) * R, y + Math.sin(a) * R, Math.random() < 0.5 ? "#ffd36b" : teinteDe("rois"), 1, { v0: 260, v1: 520, vie: 0.5, gros: 2.2, poids: 0, cone: 0.3, dir: a + Math.PI }); }
      if (u >= 1 || etat.passe) entrer("impact");
    };

    // ---------- le clac de l'aiguille sur chaque clou ----------
    let dernierClac = 0;
    if (roue) roue.r.surCran = (combien, vitesse) => {
      const v = Math.abs(vitesse), k = roue.sous();
      if (!["elan", "croisiere", "freinage", "echec"].includes(etat.phase)) return;
      roue.r.cible = rvb(teinteDe(ids[k]));
      if (etat.phase !== "echec") { ui.etiquette.textContent = T(ids[k]).nom; ui.etiquette.style.color = teinteDe(ids[k]); }
      const t = performance.now();
      if (t - dernierClac < 46) return;
      dernierClac = t;
      const doux = borne(1 - v / V0);
      son("rt-cliquet", { volume: 0.3 + 0.4 * doux });
      if (v < 4.2) son("br-tic", { volume: 0.5 + 0.4 * doux });
      const [x, y] = dansEcran(roue.pointe());
      fx.gerbe(x, y, teinteDe(ids[k]), v < 4 ? 7 : 2, { v0: 60, v1: 240 + v * 16, vie: 0.5, gros: 2, poids: 700, cone: 1.5, dir: -0.5, blanc: 0.45 });
      if (v < 2.4) etat.secousse = Math.max(etat.secousse, 3);
    };

    // ---------- passer, fermer ----------
    function passer() {
      if (etat.phase === "carte" || etat.phase === "repos") return;
      etat.passe = true;
      ui.passer.hidden = true;
      if (etat.phase === "film") entrer("carte");
      else if (roue && ["entree", "elan", "croisiere", "freinage", "arret"].includes(etat.phase)) {
        // (on saute la roue : dès que le bot a répondu, la carte)
        tirer();
        const attendre = () => {
          if (etat.ferme) return;
          if (etat.cible) { roue.r.angle = roue.angleDe(ids.indexOf(etat.cible)); roue.r.allume.fill(1); entrer("impact"); } else if (etat.erreur || !etat.attente) entrer("echec"); else setTimeout(attendre, 120);
        };
        etat.phase = "attente";
        attendre();
      }
    }
    phases.attente = (dt) => { roue.r.angle += V0 * dt; };
    function fermer() {
      if (etat.ferme) return;
      etat.ferme = true;
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", tailles);
      document.removeEventListener("keydown", touches, true);
      document.removeEventListener("visibilitychange", veille);
      try { ui.film.pause(); } catch {}
      racine.classList.remove("la");
      document.body.style.overflow = defilement;
      setTimeout(() => { racine.remove(); }, 320);
      try { avant?.focus?.({ preventScroll: true }); } catch {}
      fini({ technique: etat.cible || "", montre: etat.montre, angle: roue ? roue.r.angle : 0 });
    }
    function touches(e) {
      if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); if (etat.phase === "carte" || etat.phase === "repos" || ui.passer.hidden) fermer(); else passer(); return; }
      if (e.key !== "Tab") return;
      // (le clavier reste dans la roulette)
      const liste = [...racine.querySelectorAll("button:not([hidden]):not([disabled]), a[href]")].filter((x) => x.offsetParent !== null);
      if (!liste.length) { e.preventDefault(); return; }
      const i = liste.indexOf(document.activeElement);
      if (e.shiftKey && i <= 0) { e.preventDefault(); liste.at(-1).focus(); } else if (!e.shiftKey && (i === liste.length - 1 || i < 0)) { e.preventDefault(); liste[0].focus(); }
    }
    document.addEventListener("keydown", touches, true);
    const veille = () => { if (document.hidden) { cancelAnimationFrame(raf); raf = 0; dernier = 0; } else if (!raf && !etat.ferme) raf = requestAnimationFrame(tic); };
    document.addEventListener("visibilitychange", veille);

    // ---------- c'est parti ----------
    void racine.offsetWidth;
    racine.classList.add("la");
    ui.fermer.focus({ preventScroll: true });
    if (calme) {
      // (sans animation : le tirage, puis la carte)
      ui.etiquette.textContent = couronne ? "Le Haki des rois a choisi…" : "La roulette tourne…";
      if (roue) { roue.r.flou = false; roue.taille(); roue.dessiner(); }
      tirer();
      const attendre = () => {
        if (etat.ferme) return;
        if (etat.cible) { if (roue) { roue.r.angle = roue.angleDe(ids.indexOf(etat.cible)); roue.r.choisi = ids.indexOf(etat.cible); } entrer("carte"); } else if (etat.erreur || !etat.attente) { ui.etiquette.textContent = etat.erreur || "Le bot n'a pas répondu."; ui.etiquette.classList.add("erreur"); ui.actions.replaceChildren(el("button", { class: "btn btn-contour", type: "button", onclick: () => fermer() }, "Fermer")); } else setTimeout(attendre, 120);
      };
      attendre();
      return;
    }
    entrer(couronne ? "couronne" : "entree");
    raf = requestAnimationFrame(tic);
  });
}
