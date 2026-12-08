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
const SAUT_MS = 430;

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
  const l = main ? main.getBoundingClientRect().width : 1180;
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
function creerArbre(nom) {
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

function sauter(a) {
  if (a.saute || !a.plateformes.length) return;
  const but = cible(a);
  if (but === a.ici) return;
  const pas = but > a.ici ? 1 : -1;
  const depart = a.y;
  const x0 = a.x || 0;
  const suivant = a.ici + pas;
  const arrivee = yPlateforme(a, suivant);
  const x1 = xPlateforme(a, suivant);
  a.ici = suivant;
  if (reduit.matches) { placer(a, arrivee, x1); regarder(a, true); setTimeout(() => sauter(a), 60); return; }
  a.saute = true;
  pose(a, x1 < x0 ? "gauche" : "droite");
  const t0 = performance.now();
  const loin = Math.abs(but - a.ici) > 2;
  const duree = loin ? SAUT_MS * 0.6 : SAUT_MS;
  const etape = (t) => {
    const k = Math.min(1, (t - t0) / duree);
    const e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
    const bosse = Math.sin(Math.PI * k) * (pas > 0 ? 60 : 110) * echelle;
    placer(a, depart + (arrivee - depart) * e - bosse, x0 + (x1 - x0) * e);
    a.chat.style.setProperty("--ecrase", k > 0.85 ? String(1 - (1 - k) * 0.9) : "1");
    if (k < 1) { requestAnimationFrame(etape); return; }
    a.saute = false;
    a.chat.classList.add("atterrit");
    setTimeout(() => a.chat.classList.remove("atterrit"), 260);
    if (cible(a) !== a.ici) setTimeout(() => sauter(a), loin ? 30 : 90);
    else regarder(a, true);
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
  for (const id of ["flottant-live", "pote-live"]) {
    const x = document.getElementById(id);
    if (!x || x.hidden || !x.offsetParent) continue;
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
