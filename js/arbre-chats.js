// Nala et Simba, les chats de Liliano (mascottes de Barhaw), sur le site.
//
// Deux façons de les montrer, selon la place :
//  - « arbres » : s'il y a de la place sur les côtés (grand écran, Mac…), un arbre à chats court tout le long de
//    la page, à gauche (Nala) et à droite (Simba). L'arbre rapetisse un peu sur les écrans moins larges. Les chats
//    sautent de plateforme en plateforme pour suivre le visiteur quand il descend ou remonte la page.
//  - « coin » : sur tablette, petit ordi et téléphone, ils s'installent en bas à droite de l'écran (les deux sur une
//    plateforme ; sur téléphone un seul, perché sur la barre du bas). Une petite croix permet de les cacher 3 jours.
// Dans les deux cas : ils regardent le doigt ou la souris, s'endorment si personne ne bouge, sursautent quand on
// revient ou quand on défile vite, et ronronnent quand on les caresse (un clic ou un toucher). Rien n'est envoyé
// au serveur : le nombre de caresses et la croix restent dans ce navigateur.

const IMG = "/img/chats/";
const ECART = 560;          // entre deux plateformes de l'arbre (px)
const BRAS = 44;            // de combien la plateforme dépasse du poteau (à taille normale)
const MARGE_ARBRE = 118;    // la marge sur le côté qu'il faut au minimum pour l'arbre (sinon : le coin)
const DODO_APRES = 25_000;  // sans rien faire -> dodo
// Les poses de saut faites dans Blender (élan, montée, descente, réception) : pendant un saut, l'image de la pose se
// met par-dessus le chat assis, au bon endroit (img/chats/sauts.json donne sa place). À false, le saut se fait
// seulement en déformant l'image du chat assis.
const IMAGES_DE_SAUT = true;

const CHATS = {
  nala: { cote: "gauche", nom: "Nala", decalage: 0, pieds: 0.893, phrases: ["Prrr…", "Mrrp !", "Encore !", "Miaou ♥"] },
  simba: { cote: "droite", nom: "Simba", decalage: ECART / 2, pieds: 0.896, phrases: ["Prrrr…", "Mrrraow.", "…ok, encore une.", "Miaou."] },
};

const reduit = matchMedia("(prefers-reduced-motion: reduce)");
let mode = null;
let racine = null;
let chats = {};
let derniereActivite = Date.now();
let sourisX = null;
let sourisY = null;
let raf = 0;
let echelle = 1;
let dernierY = window.scrollY;
let dernierT = performance.now();
let sauts = null;   // la place des images de saut, par chat (voir IMAGES_DE_SAUT)

const stocker = (k, v) => { try { localStorage.setItem(k, v); } catch { /* navigation privée */ } };
const lire = (k) => { try { return localStorage.getItem(k); } catch { return null; } };
const caresses = (nom) => Number(lire("barhaw-caresses-" + nom)) || 0;
const caches = () => Date.now() - (Number(lire("barhaw-chats-caches")) || 0) < 3 * 24 * 3600 * 1000;

function hauteurPage() {
  // le contenu seul : les arbres (en position absolue) ne comptent pas, sinon ils empêchent la page de raccourcir
  // et laissent un grand vide tout en bas
  return Math.max(document.body.offsetHeight, document.documentElement.offsetHeight);
}
function marge() {
  const main = document.querySelector("main");
  let l = main ? main.getBoundingClientRect().width : 1180;
  // dans une île de la VF 1.0 (monde.css), <main> prend toute la largeur : ce sont ses marges intérieures qui comptent
  if (main && document.documentElement.classList.contains("monde-dedans")) { const c = getComputedStyle(main); l -= Math.max(0, parseFloat(c.paddingLeft) + parseFloat(c.paddingRight) - 80); }
  return (window.innerWidth - l) / 2;
}

// ---------------------------------------------------------------- un chat (commun aux deux façons)
function creerChat(nom, parent, poses) {
  const c = CHATS[nom];
  const bouton = document.createElement("button");
  bouton.type = "button";
  bouton.className = "arbre-chat";
  bouton.setAttribute("aria-label", "Caresser " + c.nom);
  const n = caresses(nom);
  if (n) bouton.title = `${c.nom} : ${n} caresse${n > 1 ? "s" : ""} de ta part`;
  const img = document.createElement("img");
  img.alt = "";
  img.decoding = "async";
  img.draggable = false;
  img.src = IMG + nom + "-face.webp";
  bouton.append(img);
  const bulle = document.createElement("span");
  bulle.className = "arbre-bulle";
  bouton.append(bulle);
  parent.append(bouton);
  for (const p of poses) { const i = new Image(); i.src = IMG + nom + "-" + p + ".webp"; }
  const a = { nom, c, chat: bouton, img, bulle, etat: "face", saute: false, timerEtat: 0, timerBulle: 0, plateformes: [], ici: 0, x: 0, y: 0 };
  bouton.addEventListener("click", (e) => { e.stopPropagation(); quandCaresse(a); });
  return a;
}

function pose(a, nouvelle, duree = 0) {
  clearTimeout(a.timerEtat);
  if ((nouvelle === "gauche" || nouvelle === "droite") && !a.tourne) nouvelle = "face";
  if (a.etat !== nouvelle) {
    a.etat = nouvelle;
    a.img.src = IMG + a.nom + "-" + nouvelle + ".webp";
  }
  if (duree) a.timerEtat = setTimeout(() => regarder(a, true), duree);
}

function dire(a, texte, ms = 1800) {
  clearTimeout(a.timerBulle);
  a.bulle.textContent = texte;
  a.bulle.classList.add("visible");
  a.timerBulle = setTimeout(() => a.bulle.classList.remove("visible"), ms);
}

function regarder(a, force = false) {
  if (a.saute) return;
  if (!force && (a.etat === "content" || a.etat === "choc")) return;
  if (Date.now() - derniereActivite > DODO_APRES) {
    if (a.etat !== "dodo") { pose(a, "dodo"); dire(a, "Zzz…", 4000); }
    return;
  }
  if (sourisX == null) { pose(a, "face"); return; }
  const r = a.chat.getBoundingClientRect();
  const dx = sourisX - (r.left + r.width / 2);
  const dy = sourisY - (r.top + r.height * 0.3);
  if (Math.hypot(dx, dy) < 90 * echelle) pose(a, "face");
  else pose(a, dx < -40 ? "gauche" : dx > 40 ? "droite" : "face");
}

function quandCaresse(a) {
  derniereActivite = Date.now();
  const n = caresses(a.nom) + 1;
  stocker("barhaw-caresses-" + a.nom, String(n));
  pose(a, "content", 1600);
  const phrase = a.c.phrases[Math.floor(Math.random() * a.c.phrases.length)];
  dire(a, n % 10 === 0 ? `${n} caresses ♥` : phrase);
  a.chat.title = `${a.c.nom} : ${n} caresse${n > 1 ? "s" : ""} de ta part`;
  if (reduit.matches) return;
  for (let i = 0; i < 5; i++) {
    const c = document.createElement("span");
    c.className = "arbre-coeur";
    c.textContent = "♥";
    c.style.setProperty("--x", (Math.random() * 80 - 40).toFixed(0) + "px");
    c.style.setProperty("--d", (i * 90) + "ms");
    a.chat.append(c);
    setTimeout(() => c.remove(), 1400 + i * 90);
  }
}

// ---------------------------------------------------------------- les arbres sur les côtés
function chargerSauts() {
  if (!IMAGES_DE_SAUT || sauts) return;
  sauts = {};
  fetch(IMG + "sauts.json")
    .then((r) => (r.ok ? r.json() : {}))
    .then((j) => {
      sauts = j || {};
      for (const [nom, poses] of Object.entries(sauts)) {
        for (const k of Object.keys(poses)) { const i = new Image(); i.src = IMG + nom + "-saut-" + k + ".webp"; }
      }
    })
    .catch(() => { sauts = {}; });
}

function montrerSaut(a, nomPose, angle) {
  const b = sauts && sauts[a.nom] && sauts[a.nom][nomPose + "-" + angle];
  if (!b) { cacherSaut(a); return; }
  if (!a.saut) {
    a.saut = document.createElement("img");
    a.saut.className = "arbre-saut";
    a.saut.alt = "";
    a.saut.decoding = "async";
    a.saut.draggable = false;
    a.chat.append(a.saut);
  }
  const src = IMG + a.nom + "-saut-" + nomPose + "-" + angle + ".webp";
  if (a.saut.dataset.src !== src) {
    a.saut.dataset.src = src;
    a.saut.src = src;
    a.saut.style.left = (b[0] * 100).toFixed(2) + "%";
    a.saut.style.top = (b[1] * 100).toFixed(2) + "%";
    a.saut.style.width = (b[2] * 100).toFixed(2) + "%";
  }
  a.chat.classList.add("en-saut");
}
const cacherSaut = (a) => a.chat.classList.remove("en-saut");

function creerArbre(nom) {
  chargerSauts();
  const c = CHATS[nom];
  const el = document.createElement("div");
  el.className = "arbre-chats arbre-" + c.cote;
  const poteau = document.createElement("div");
  poteau.className = "arbre-poteau";
  el.append(poteau);
  racine.append(el);
  const a = creerChat(nom, el, ["gauche", "droite", "dodo", "content", "choc"]);
  a.tourne = true;
  a.el = el;
  a.poteau = poteau;
  return a;
}

function poserArbre(a) {
  const h = hauteurPage();
  a.el.style.height = h + "px";
  for (const p of a.plateformes) p.remove();
  a.plateformes = [];
  const debut = 300 + a.c.decalage;
  let i = 0;
  for (let y = debut; y < h - 160; y += ECART) {
    const p = document.createElement("div");
    p.className = "arbre-plateforme";
    p.style.top = y + "px";
    const dx = (i % 2 ? 1 : -1) * BRAS * echelle * (a.c.cote === "gauche" ? 1 : -1);
    p.style.setProperty("--dx", dx + "px");
    p.dataset.dx = String(dx);
    a.el.insertBefore(p, a.chat);
    a.plateformes.push(p);
    i++;
  }
  if (!a.plateformes.length) return;
  a.poteau.style.top = (debut - 6) + "px";
  a.poteau.style.height = Math.max(0, h - debut - 10) + "px";
  a.ici = Math.min(a.ici, a.plateformes.length - 1);
  placer(a, yPlateforme(a, a.ici), xPlateforme(a, a.ici));
}

const yPlateforme = (a, i) => (a.plateformes[i] ? parseFloat(a.plateformes[i].style.top) : 0);
const xPlateforme = (a, i) => (a.plateformes[i] ? Number(a.plateformes[i].dataset.dx) || 0 : 0);

function placer(a, y, x = a.x || 0) {
  a.y = y;
  a.x = x;
  a.chat.style.transform = `translate(calc(-50% + ${x}px), calc(${y}px - ${a.c.pieds * 100}%))`;
}

function cible(a) {
  const milieu = window.scrollY + window.innerHeight * 0.58;
  let best = 0;
  let d = Infinity;
  a.plateformes.forEach((p, i) => {
    const dd = Math.abs(parseFloat(p.style.top) - milieu);
    if (dd < d) { d = dd; best = i; }
  });
  return best;
}

// Un saut d'une plateforme à l'autre, comme un vrai chat :
//  1. il regarde où il va (et se penche un peu au bord s'il descend),
//  2. il se ramasse (il s'écrase, prend son élan),
//  3. il s'envole : une vraie courbe de saut (une parabole), le corps s'étire au décollage et s'incline dans le sens du saut,
//  4. il se réceptionne : il s'écrase en touchant, puis rebondit un peu avant de se rasseoir.
// S'il a plusieurs plateformes à rattraper, il enchaîne plus vite (moins d'hésitation).
const lisse = (t) => t * t * (3 - 2 * t);
const vers = (a, b, t) => a + (b - a) * t;

function forme(a, sx = 1, sy = 1, rot = 0) {
  const s = a.chat.style;   // sur le bouton : l'image assise et l'image de saut se déforment pareil
  s.setProperty("--sx", sx.toFixed(3));
  s.setProperty("--sy", sy.toFixed(3));
  s.setProperty("--rot", rot.toFixed(2) + "deg");
}

function sauter(a) {
  if (a.saute || !a.plateformes.length) return;
  const but = cible(a);
  if (but === a.ici) return;
  const pas = but > a.ici ? 1 : -1;            // 1 : il descend, -1 : il monte
  const y0 = a.y;
  const x0 = a.x || 0;
  const suivant = a.ici + pas;
  const y1 = yPlateforme(a, suivant);
  const x1 = xPlateforme(a, suivant);
  a.ici = suivant;
  if (reduit.matches) { placer(a, y1, x1); regarder(a, true); setTimeout(() => sauter(a), 60); return; }
  a.saute = true;
  const sens = Math.sign(x1 - x0) || 1;
  const angle = sens < 0 ? "gauche" : "droite";
  pose(a, angle);
  // avec les vraies poses de Blender, la déformation se fait plus discrète (la pose fait déjà le travail)
  const amp = sauts && sauts[a.nom] ? 0.35 : 1;
  const f = (sx, sy, r) => forme(a, 1 + (sx - 1) * amp, 1 + (sy - 1) * amp, r * amp);
  const presse = Math.abs(but - a.ici) > 1 || a.enchaine;
  // les durées (ms)
  const tRegard = presse ? 60 : 220;
  const tElan = presse ? 110 : 170;
  const tVol = (pas > 0 ? 470 : 560) * (presse ? 0.82 : 1);
  const tRecep = 300;
  // la bosse de la parabole : en descendant, un tout petit bond avant de plonger ; en montant, il passe un peu
  // au-dessus de la plateforme puis retombe dessus
  const hauteur = Math.abs(y1 - y0) / (pas > 0 ? 3.2 : 2.4);
  const t0 = performance.now();
  const etape = (t) => {
    let e = t - t0;
    if (e < tRegard) {
      // il regarde, et s'il descend il se penche au bord
      const k = lisse(e / tRegard);
      placer(a, y0, x0 + sens * 3 * k * (pas > 0 ? 1 : 0));
      f(1, 1, sens * (pas > 0 ? 5 : 2) * k);
    } else if ((e -= tRegard) < tElan) {
      // il se ramasse
      const k = lisse(e / tElan);
      montrerSaut(a, "elan", angle);
      placer(a, y0 + 3 * k, x0 + sens * 3 * (pas > 0 ? 1 : 0));
      f(vers(1, 1.1, k), vers(1, 0.84, k), sens * vers(pas > 0 ? 5 : 2, -4, k));
    } else if ((e -= tElan) < tVol) {
      // il vole
      const s = e / tVol;
      montrerSaut(a, pas < 0 ? "monte" : "descend", angle);
      const y = y0 + (y1 - y0) * s - 4 * hauteur * s * (1 - s);
      const x = x0 + (x1 - x0) * s;
      placer(a, y, x);
      const vy = (y1 - y0) - 4 * hauteur * (1 - 2 * s);       // la pente de la courbe (vers le bas > 0)
      const incline = Math.max(-16, Math.min(16, Math.atan2(vy, Math.abs(x1 - x0) * 6 + 200) * 57)) * sens;
      const etire = s < 0.25 ? vers(0.84, 1.12, lisse(s / 0.25)) : s > 0.8 ? vers(1.12, 1.0, lisse((s - 0.8) / 0.2)) : vers(1.12, 1.04, (s - 0.25) / 0.55);
      f(2 - etire, etire, incline);
    } else if ((e -= tVol) < tRecep) {
      // il se réceptionne : écrasé, puis un petit rebond amorti
      const k = e / tRecep;
      if (k < 0.6) montrerSaut(a, "recep", angle); else cacherSaut(a);
      placer(a, y1, x1);
      const ressort = Math.exp(-5 * k) * Math.cos(k * Math.PI * 2.4);
      f(1 + 0.14 * ressort, 1 - 0.18 * ressort, 0);
    } else {
      placer(a, y1, x1);
      cacherSaut(a);
      forme(a);
      a.saute = false;
      a.enchaine = cible(a) !== a.ici;
      if (a.enchaine) setTimeout(() => sauter(a), 40);
      else regarder(a, true);
      return;
    }
    requestAnimationFrame(etape);
  };
  requestAnimationFrame(etape);
}

// ---------------------------------------------------------------- le coin de l'écran (tablette, petit ordi, téléphone)
function barreDuBas() {
  const nav = document.querySelector(".nav.vf");
  if (!nav) return null;
  const s = getComputedStyle(nav);
  if (s.position !== "fixed" || s.display === "none") return null;
  return nav.getBoundingClientRect();
}

function creerCoin() {
  const tel = window.innerWidth < 700;
  const el = document.createElement("div");
  el.className = "coin-chats" + (tel ? " tel" : "");
  racine.append(el);
  if (tel && barreDuBas()) {
    el.classList.add("perche");
  } else {
    const p = document.createElement("div");
    p.className = "coin-plateforme";
    el.append(p);
  }
  const noms = tel ? [Math.random() < 0.5 ? "nala" : "simba"] : ["nala", "simba"];
  const res = {};
  for (const nom of noms) {
    const a = creerChat(nom, el, ["gauche", "droite", "dodo", "content", "choc"]);
    a.tourne = true;
    a.chat.classList.add("coin-" + nom);
    res[nom] = a;
  }
  const croix = document.createElement("button");
  croix.type = "button";
  croix.className = "coin-cacher";
  croix.setAttribute("aria-label", noms.length > 1 ? "Cacher Nala et Simba" : "Cacher " + CHATS[noms[0]].nom);
  croix.title = "Les cacher pendant 3 jours";
  croix.textContent = "×";
  croix.addEventListener("click", (e) => {
    e.stopPropagation();
    stocker("barhaw-chats-caches", String(Date.now()));
    enlever();
  });
  el.append(croix);
  return res;
}

function placerCoin() {
  if (!racine || mode !== "coin") return;
  const el = racine.firstElementChild;
  if (!el) return;
  let bas = 12;
  const barre = barreDuBas();
  if (barre && el.classList.contains("perche")) bas = window.innerHeight - barre.top - 3;
  else if (barre) bas = window.innerHeight - barre.top + 8;
  // ne pas cacher la bulle « en live » ni la fenêtre du live d'un pote, en bas à droite
  for (const id of ["#flottant-live", "#pote-live", ".musique-zone"]) {
    const x = document.querySelector(id);
    if (!x || x.hidden || !x.getClientRects().length) continue;
    const r = x.getBoundingClientRect();
    if (r.height && r.right > window.innerWidth - 260) bas = Math.max(bas, window.innerHeight - r.top + 8);
  }
  el.style.bottom = bas + "px";
}

// ---------------------------------------------------------------- mise en place et écoute du visiteur
function enlever() {
  if (racine) racine.remove();
  racine = null;
  chats = {};
  mode = null;
}

function miseEnPlace() {
  if (caches()) { enlever(); return; }
  const m = marge();
  const voulu = m >= MARGE_ARBRE ? "arbres" : "coin";
  const sorte = voulu + (window.innerWidth < 700 ? "-tel" : "");
  if (racine && racine.dataset.sorte !== sorte) enlever();
  if (!racine) {
    racine = document.createElement("div");
    racine.dataset.sorte = sorte;
    mode = voulu;
    racine.className = voulu === "arbres" ? "arbres-chats" : "coins-chats";
    document.body.append(racine);
    chats = voulu === "arbres" ? { nala: creerArbre("nala"), simba: creerArbre("simba") } : creerCoin();
    racine.classList.toggle("absents", enSalle);
  }
  if (mode === "arbres") {
    echelle = Math.max(0.62, Math.min(1, m / 195));
    racine.style.setProperty("--marge", m + "px");
    racine.style.setProperty("--echelle", String(echelle));
    for (const a of Object.values(chats)) poserArbre(a);
    for (const a of Object.values(chats)) { a.ici = cible(a); placer(a, yPlateforme(a, a.ici), xPlateforme(a, a.ici)); regarder(a, true); }
  } else {
    echelle = 1;
    placerCoin();
    for (const a of Object.values(chats)) regarder(a, true);
  }
}

function quandOnBouge() {
  const dormait = Date.now() - derniereActivite > DODO_APRES;
  derniereActivite = Date.now();
  if (dormait) for (const a of Object.values(chats)) { pose(a, "choc", 700); dire(a, "!", 700); }
}

function boucle() {
  raf = 0;
  for (const a of Object.values(chats)) {
    if (mode === "arbres") sauter(a);
    regarder(a);
  }
}
const bientot = () => { if (!raf) raf = requestAnimationFrame(boucle); };

function quandOnDefile() {
  quandOnBouge();
  const t = performance.now();
  const v = Math.abs(window.scrollY - dernierY) / Math.max(1, t - dernierT);   // px par ms
  dernierY = window.scrollY;
  dernierT = t;
  // dans le coin, ils ne peuvent pas suivre : quand on défile très vite, ils sursautent avec un petit bond
  if (mode === "coin" && v > 3) {
    for (const a of Object.values(chats)) {
      if (a.etat === "choc") continue;
      pose(a, "choc", 600);
      if (!reduit.matches) { a.chat.classList.remove("bond"); void a.chat.offsetWidth; a.chat.classList.add("bond"); }
    }
  }
  bientot();
}

let enSalle = false;
function surveillerSalle() {
  const salle = document.getElementById("chats-jeu");
  if (!salle || !("IntersectionObserver" in window)) return;
  new IntersectionObserver((e) => {
    enSalle = e.some((x) => x.isIntersecting);
    if (racine) racine.classList.toggle("absents", enSalle);
  }, { threshold: 0.25 }).observe(salle);
}

export function demarrerArbreChats() {
  miseEnPlace();
  surveillerSalle();
  let attente = 0;
  const plusTard = () => { clearTimeout(attente); attente = setTimeout(miseEnPlace, 250); };
  window.addEventListener("resize", plusTard, { passive: true });
  if ("ResizeObserver" in window) {
    let dernier = hauteurPage();
    new ResizeObserver(() => { const h = hauteurPage(); if (Math.abs(h - dernier) > 80) { dernier = h; plusTard(); } }).observe(document.body);
  }
  window.addEventListener("scroll", quandOnDefile, { passive: true });
  window.addEventListener("pointermove", (e) => { sourisX = e.clientX; sourisY = e.clientY; quandOnBouge(); bientot(); }, { passive: true });
  window.addEventListener("pointerdown", (e) => { sourisX = e.clientX; sourisY = e.clientY; }, { passive: true });
  window.addEventListener("keydown", () => { quandOnBouge(); bientot(); }, { passive: true });
  let dernierSursaut = 0;
  document.addEventListener("click", (e) => {
    quandOnBouge();
    if (!racine || e.target.closest?.(".arbre-chat, .coin-cacher")) return;
    // un clic ailleurs sur la page : un des chats sursaute (pas trop souvent)
    if (Date.now() - dernierSursaut < 6000 || Math.random() < 0.5) return;
    dernierSursaut = Date.now();
    const liste = Object.values(chats);
    const a = liste.length > 1 ? (e.clientX < window.innerWidth / 2 ? chats.nala : chats.simba) : liste[0];
    if (a && !a.saute) pose(a, "choc", 650);
  });
  setInterval(() => {
    if (!racine) return;
    if (mode === "coin") placerCoin();
    for (const a of Object.values(chats)) regarder(a);
  }, 2000);
}
