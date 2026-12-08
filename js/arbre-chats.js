// L'arbre à chats de Nala et Simba (les chats de Liliano, mascottes de Barhaw).
// Sur les grands écrans, un arbre à chats court tout le long de la page, à gauche (Nala) et à droite (Simba).
// Les chats suivent le visiteur : quand il descend ou remonte la page, ils sautent de plateforme en plateforme
// pour rester près de ce qu'il lit. Ils regardent la souris, s'endorment si personne ne bouge, sursautent
// quand on clique ailleurs, et ronronnent quand on les caresse (un clic sur eux). Rien n'est envoyé au serveur :
// le nombre de caresses reste dans ce navigateur.

const IMG = "/img/chats/";
const ECART = 560;          // entre deux plateformes (px)
const LARGEUR_MIN = 190;    // la marge sur le côté qu'il faut pour afficher l'arbre
const BRAS = 44;            // de combien la plateforme dépasse du poteau (une fois à gauche, une fois à droite)
const DODO_APRES = 25_000;  // sans rien faire -> dodo
const SAUT_MS = 430;

const CHATS = {
  nala: { cote: "gauche", nom: "Nala", decalage: 0, pieds: 0.893, largeur: 150, phrases: ["Prrr…", "Mrrp !", "Encore !", "Miaou ♥"] },
  simba: { cote: "droite", nom: "Simba", decalage: ECART / 2, pieds: 0.896, largeur: 150, phrases: ["Prrrr…", "Mrrraow.", "…ok, encore une.", "Miaou."] },
};
const POSES = ["face", "gauche", "droite", "dodo", "content", "choc"];

const reduit = matchMedia("(prefers-reduced-motion: reduce)");
let racine = null;
let arbres = {};
let derniereActivite = Date.now();
let sourisX = null;
let sourisY = null;
let raf = 0;

function caresses(nom) {
  try { return Number(localStorage.getItem("barhaw-caresses-" + nom)) || 0; } catch { return 0; }
}
function caresser(nom) {
  const n = caresses(nom) + 1;
  try { localStorage.setItem("barhaw-caresses-" + nom, String(n)); } catch { /* navigation privée */ }
  return n;
}

function hauteurPage() {
  return Math.max(document.documentElement.scrollHeight, document.body.scrollHeight);
}

function marge() {
  const main = document.querySelector("main");
  const l = main ? main.getBoundingClientRect().width : 1180;
  return (window.innerWidth - l) / 2;
}

function creerArbre(nom) {
  const c = CHATS[nom];
  const el = document.createElement("div");
  el.className = "arbre-chats arbre-" + c.cote;
  el.setAttribute("aria-hidden", "false");
  const poteau = document.createElement("div");
  poteau.className = "arbre-poteau";
  el.append(poteau);
  const chat = document.createElement("button");
  chat.type = "button";
  chat.className = "arbre-chat";
  chat.setAttribute("aria-label", "Caresser " + c.nom);
  const img = document.createElement("img");
  img.alt = "";
  img.decoding = "async";
  img.draggable = false;
  img.src = IMG + nom + "-face.webp";
  chat.append(img);
  const bulle = document.createElement("span");
  bulle.className = "arbre-bulle";
  chat.append(bulle);
  el.append(chat);
  racine.append(el);
  // précharger les autres poses
  for (const p of POSES) { const i = new Image(); i.src = IMG + nom + "-" + p + ".webp"; }
  const a = { nom, c, el, poteau, chat, img, bulle, plateformes: [], ici: 0, y: 0, etat: "face", saute: false, timerEtat: 0, timerBulle: 0 };
  chat.addEventListener("click", (e) => { e.stopPropagation(); quandCaresse(a); });
  return a;
}

function poser(a) {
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
    const dx = (i % 2 ? 1 : -1) * BRAS * (a.c.cote === "gauche" ? 1 : -1);
    p.style.setProperty("--dx", dx + "px");
    p.dataset.dx = String(dx);
    a.el.insertBefore(p, a.chat);
    a.plateformes.push(p);
    i++;
  }
  const n = a.plateformes.length;
  if (!n) return;
  a.poteau.style.top = (debut - 6) + "px";
  a.poteau.style.height = Math.max(0, h - debut - 10) + "px";
  a.ici = Math.min(a.ici, n - 1);
  placer(a, yPlateforme(a, a.ici), xPlateforme(a, a.ici));
}

function xPlateforme(a, i) {
  const p = a.plateformes[i];
  return p ? Number(p.dataset.dx) || 0 : 0;
}

function yPlateforme(a, i) {
  const p = a.plateformes[i];
  return p ? parseFloat(p.style.top) : 0;
}

function placer(a, y, x = a.x || 0) {
  a.y = y;
  a.x = x;
  a.chat.style.transform = `translate(calc(-50% + ${x}px), calc(${y}px - ${a.c.pieds * 100}%))`;
}

function pose(a, nouvelle, duree = 0) {
  clearTimeout(a.timerEtat);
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
  if (Date.now() - derniereActivite > DODO_APRES) { if (a.etat !== "dodo") { pose(a, "dodo"); dire(a, "Zzz…", 4000); } return; }
  if (sourisX == null) { pose(a, "face"); return; }
  const r = a.chat.getBoundingClientRect();
  const cx = r.left + r.width / 2;
  const dx = sourisX - cx;
  const dy = sourisY - (r.top + r.height * 0.3);
  if (Math.hypot(dx, dy) < 90) pose(a, "face");
  else pose(a, dx < -40 ? "gauche" : dx > 40 ? "droite" : "face");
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
  a.chat.classList.add("en-saut");
  const t0 = performance.now();
  const loin = Math.abs(but - a.ici) > 2;   // il a du chemin : il se dépêche
  const duree = loin ? SAUT_MS * 0.6 : SAUT_MS;
  const etape = (t) => {
    const k = Math.min(1, (t - t0) / duree);
    const e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
    const bosse = Math.sin(Math.PI * k) * (pas > 0 ? 60 : 110);
    placer(a, depart + (arrivee - depart) * e - bosse, x0 + (x1 - x0) * e);
    a.chat.style.setProperty("--ecrase", k > 0.85 ? String(1 - (1 - k) * 0.9) : "1");
    if (k < 1) { requestAnimationFrame(etape); return; }
    a.saute = false;
    a.chat.classList.remove("en-saut");
    a.chat.classList.add("atterrit");
    setTimeout(() => a.chat.classList.remove("atterrit"), 260);
    if (cible(a) !== a.ici) setTimeout(() => sauter(a), loin ? 30 : 90);
    else regarder(a, true);
  };
  requestAnimationFrame(etape);
}

function quandCaresse(a) {
  derniereActivite = Date.now();
  const n = caresser(a.nom);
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

function quandOnBouge() {
  const dormait = Date.now() - derniereActivite > DODO_APRES;
  derniereActivite = Date.now();
  if (dormait) for (const a of Object.values(arbres)) { pose(a, "choc", 700); dire(a, "!", 700); }
}

function boucle() {
  raf = 0;
  for (const a of Object.values(arbres)) { sauter(a); regarder(a); }
}
function bientot() { if (!raf) raf = requestAnimationFrame(boucle); }

function miseEnPlace() {
  const assez = window.innerWidth >= 1560 && marge() >= LARGEUR_MIN;
  if (!assez) { if (racine) { racine.remove(); racine = null; arbres = {}; } return; }
  if (!racine) {
    racine = document.createElement("div");
    racine.className = "arbres-chats";
    document.body.append(racine);
    arbres = { nala: creerArbre("nala"), simba: creerArbre("simba") };
  }
  const m = marge();
  racine.style.setProperty("--marge", m + "px");
  for (const a of Object.values(arbres)) poser(a);
  for (const a of Object.values(arbres)) { a.ici = cible(a); placer(a, yPlateforme(a, a.ici), xPlateforme(a, a.ici)); regarder(a, true); }
}

export function demarrerArbreChats() {
  miseEnPlace();
  let attente = 0;
  const plusTard = () => { clearTimeout(attente); attente = setTimeout(miseEnPlace, 250); };
  window.addEventListener("resize", plusTard, { passive: true });
  if ("ResizeObserver" in window) {
    let dernier = hauteurPage();
    new ResizeObserver(() => { const h = hauteurPage(); if (Math.abs(h - dernier) > 80) { dernier = h; plusTard(); } }).observe(document.body);
  }
  window.addEventListener("scroll", () => { quandOnBouge(); bientot(); }, { passive: true });
  window.addEventListener("pointermove", (e) => { sourisX = e.clientX; sourisY = e.clientY; quandOnBouge(); bientot(); }, { passive: true });
  window.addEventListener("keydown", () => { quandOnBouge(); bientot(); }, { passive: true });
  let dernierSursaut = 0;
  document.addEventListener("click", (e) => {
    quandOnBouge();
    if (!racine || e.target.closest?.(".arbre-chat")) return;
    // un clic ailleurs sur la page : un des chats sursaute (pas trop souvent)
    if (Date.now() - dernierSursaut < 6000 || Math.random() < 0.5) return;
    dernierSursaut = Date.now();
    const a = e.clientX < window.innerWidth / 2 ? arbres.nala : arbres.simba;
    if (a && !a.saute) pose(a, "choc", 650);
  });
  setInterval(() => { if (racine) for (const a of Object.values(arbres)) regarder(a); }, 2000);
}
