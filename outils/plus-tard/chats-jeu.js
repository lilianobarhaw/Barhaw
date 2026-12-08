// « Le coin de Nala et Simba » : la salle de jeu des deux chats de Liliano, tout en bas du site.
// On choisit un jouet :
//  - le laser : un point rouge suit la souris (ou le doigt) dans la salle, les chats courent après et bondissent dessus ;
//  - la pelote : un clic lance une pelote qui roule, les chats la poursuivent et la renvoient d'un coup de patte ;
//  - les croquettes : un clic en fait tomber une, le chat le plus proche court la manger.
// Un clic sur un chat le caresse (il ronronne). Sans rien faire, ils finissent par s'endormir.
// Tout reste dans le navigateur (compteurs de caresses et de croquettes), rien n'est envoyé.

const IMG = "/img/chats/";
const CHATS = {
  nala: { nom: "Nala", phrases: ["Prrr…", "Mrrp !", "Encore !", "Miaou ♥"], miam: ["Miam !", "Crounch.", "Encore une ?"] },
  simba: { nom: "Simba", phrases: ["Prrrr…", "Mrrraow.", "…ok, encore une.", "Miaou."], miam: ["Crounch crounch.", "Pas mal.", "Miam."] },
};
const POSES = ["face", "gauche", "droite", "dodo", "content", "choc"];
const DODO_APRES = 20_000;

const reduit = matchMedia("(prefers-reduced-motion: reduce)");
const lire = (k) => { try { return Number(localStorage.getItem(k)) || 0; } catch { return 0; } };
const ecrire = (k, v) => { try { localStorage.setItem(k, String(v)); } catch { /* navigation privée */ } };

export function ouvrirSalleChats(zone) {
  zone.innerHTML = "";
  const outils = document.createElement("div");
  outils.className = "cj-outils";
  outils.setAttribute("role", "group");
  outils.setAttribute("aria-label", "Choisis un jouet");
  const JOUETS = [["laser", "Laser", "point"], ["pelote", "Pelote", "pelote"], ["croquettes", "Croquettes", "croquette"]];
  const boutons = {};
  for (const [id, nom, icone] of JOUETS) {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "cj-outil";
    b.innerHTML = `<span class="cj-icone cj-icone-${icone}" aria-hidden="true"></span>${nom}`;
    b.addEventListener("click", () => choisir(id));
    outils.append(b);
    boutons[id] = b;
  }
  const compteurs = document.createElement("p");
  compteurs.className = "cj-compteurs";
  compteurs.setAttribute("aria-live", "polite");
  outils.append(compteurs);

  const salle = document.createElement("div");
  salle.className = "cj-salle";
  salle.innerHTML = `<div class="cj-mur"></div><div class="cj-sol"></div>
    <div class="cj-arbre" aria-hidden="true"><div class="cj-poteau"></div><div class="cj-plateau cj-plateau-haut"></div><div class="cj-plateau cj-plateau-bas"></div></div>
    <div class="cj-coussin" aria-hidden="true"></div>
    <div class="cj-aide"></div>`;
  const aide = salle.querySelector(".cj-aide");
  const point = document.createElement("div");
  point.className = "cj-laser";
  point.hidden = true;
  salle.append(point);
  const pelote = document.createElement("div");
  pelote.className = "cj-pelote";
  pelote.hidden = true;
  pelote.innerHTML = `<svg viewBox="0 0 40 40" aria-hidden="true"><circle cx="20" cy="20" r="18" fill="#ff5fa8"/><path d="M5 14c8 4 22 4 30 0M3 22c10 5 24 5 34 0M8 31c7 3 18 3 25-1M14 3c-4 10-4 24 1 34M24 2c4 11 4 25-1 36" fill="none" stroke="#ffd0e6" stroke-width="2" stroke-linecap="round"/><circle cx="20" cy="20" r="18" fill="none" stroke="#b02a6b" stroke-width="2"/></svg>`;
  salle.append(pelote);
  zone.append(outils, salle);

  // les chats
  const chats = Object.entries(CHATS).map(([nom, c], i) => {
    const el = document.createElement("button");
    el.type = "button";
    el.className = "cj-chat";
    el.setAttribute("aria-label", "Caresser " + c.nom);
    el.innerHTML = `<img src="${IMG + nom}-face.webp" alt="" draggable="false" decoding="async"><span class="arbre-bulle"></span>`;
    salle.append(el);
    for (const p of POSES) { const im = new Image(); im.src = IMG + nom + "-" + p + ".webp"; }
    const a = { nom, c, el, img: el.querySelector("img"), bulle: el.querySelector(".arbre-bulle"), x: 0, cible: null, vitesse: 0, etat: "face", timer: 0, timerBulle: 0, pause: 0, i };
    el.addEventListener("click", (e) => { e.stopPropagation(); caresser(a); });
    return a;
  });

  let jouet = null;
  let derniere = Date.now();
  let largeur = salle.clientWidth;
  let balle = null;            // { x, vx } pour la pelote (en px depuis la gauche)
  const croquettes = [];       // { x, el, mangee }
  let raf = 0;
  let visible = true;

  function poserDepart() {
    largeur = salle.clientWidth;
    chats[0].x = largeur * 0.3;
    chats[1].x = largeur * 0.55;
    for (const a of chats) placer(a);
  }
  function placer(a) {
    a.el.style.left = a.x + "px";
  }
  function pose(a, p, duree = 0) {
    clearTimeout(a.timer);
    if (a.etat !== p) { a.etat = p; a.img.src = IMG + a.nom + "-" + p + ".webp"; }
    if (duree) a.timer = setTimeout(() => { a.etat = ""; pose(a, "face"); }, duree);
  }
  function dire(a, t, ms = 1600) {
    clearTimeout(a.timerBulle);
    a.bulle.textContent = t;
    a.bulle.classList.add("visible");
    a.timerBulle = setTimeout(() => a.bulle.classList.remove("visible"), ms);
  }
  function majCompteurs() {
    const c = lire("barhaw-caresses-nala") + lire("barhaw-caresses-simba");
    const q = lire("barhaw-croquettes");
    compteurs.textContent = `Tes caresses : ${c} · croquettes données : ${q}`;
  }
  function reveil() {
    const dormait = Date.now() - derniere > DODO_APRES;
    derniere = Date.now();
    if (dormait) for (const a of chats) { pose(a, "choc", 700); dire(a, "!", 700); }
  }
  function coeurs(a) {
    if (reduit.matches) return;
    for (let i = 0; i < 5; i++) {
      const c = document.createElement("span");
      c.className = "arbre-coeur";
      c.textContent = "♥";
      c.style.setProperty("--x", (Math.random() * 80 - 40).toFixed(0) + "px");
      c.style.setProperty("--d", (i * 90) + "ms");
      a.el.append(c);
      setTimeout(() => c.remove(), 1400 + i * 90);
    }
  }
  function caresser(a) {
    reveil();
    const k = "barhaw-caresses-" + a.nom;
    const n = lire(k) + 1;
    ecrire(k, n);
    a.cible = null;
    a.pause = performance.now() + 1400;
    pose(a, "content", 1500);
    dire(a, n % 10 === 0 ? `${n} caresses ♥` : a.c.phrases[Math.floor(Math.random() * a.c.phrases.length)]);
    coeurs(a);
    majCompteurs();
  }

  function choisir(id) {
    jouet = jouet === id ? null : id;
    for (const [k, b] of Object.entries(boutons)) b.setAttribute("aria-pressed", String(k === jouet));
    salle.classList.toggle("mode-laser", jouet === "laser");
    point.hidden = true;
    if (jouet !== "pelote") { balle = null; pelote.hidden = true; }
    aide.textContent = {
      laser: "Bouge ta souris (ou ton doigt) dans la salle : ils vont courir après le point rouge.",
      pelote: "Clique dans la salle pour lancer la pelote.",
      croquettes: "Clique dans la salle pour faire tomber une croquette.",
    }[jouet] || "Choisis un jouet, ou caresse-les d'un clic.";
    reveil();
    lancer();
  }

  // ---- ce que fait le visiteur dans la salle
  const xDans = (e) => Math.max(20, Math.min(largeur - 20, e.clientX - salle.getBoundingClientRect().left));
  salle.addEventListener("pointermove", (e) => {
    reveil();
    if (jouet !== "laser") return;
    const r = salle.getBoundingClientRect();
    point.hidden = false;
    point.style.left = (e.clientX - r.left) + "px";
    point.style.top = (e.clientY - r.top) + "px";
    for (const a of chats) a.cible = xDans(e) + (a.i ? 14 : -14);
    lancer();
  });
  salle.addEventListener("pointerleave", () => { if (jouet === "laser") { point.hidden = true; for (const a of chats) a.cible = null; } });
  salle.addEventListener("click", (e) => {
    reveil();
    if (jouet === "pelote") {
      const x = xDans(e);
      balle = { x, vx: (x < largeur / 2 ? 1 : -1) * (320 + Math.random() * 260), rot: balle ? balle.rot : 0, coups: 0 };
      pelote.hidden = false;
      lancer();
    } else if (jouet === "croquettes") {
      const x = xDans(e);
      const el = document.createElement("span");
      el.className = "cj-croquette";
      el.style.left = x + "px";
      const r = salle.getBoundingClientRect();
      el.style.setProperty("--depart", Math.min(0, (e.clientY - r.top) - r.height * 0.845) + "px");
      salle.append(el);
      croquettes.push({ x, el, mangee: false });
      lancer();
    }
  });

  // ---- la boucle (seulement quand il se passe quelque chose et que la salle est visible)
  let avant = performance.now();
  function lancer() { if (!raf && visible) { avant = performance.now(); raf = requestAnimationFrame(boucle); } }
  function boucle(t) {
    raf = 0;
    const dt = Math.min(0.05, (t - avant) / 1000);
    avant = t;
    let encore = false;
    // la pelote roule et ralentit
    if (balle) {
      if (balle.vx) {
        balle.x += balle.vx * dt;
        balle.vx *= Math.pow(0.55, dt);
        if (balle.x < 18) { balle.x = 18; balle.vx = Math.abs(balle.vx) * 0.7; }
        if (balle.x > largeur - 18) { balle.x = largeur - 18; balle.vx = -Math.abs(balle.vx) * 0.7; }
        if (Math.abs(balle.vx) < 12) balle.vx = 0;
        balle.rot += balle.vx * dt * 3;
        pelote.style.left = balle.x + "px";
        pelote.style.transform = `translate(-50%, 0) rotate(${balle.rot}deg)`;
        encore = true;
      }
      // ils la poursuivent (au bout de 4 coups de patte, ils se lassent : il faut la relancer)
      if (balle.coups < 4) { for (const a of chats) a.cible = balle.x + (a.i ? 26 : -26) * Math.sign(balle.vx || 1); encore = true; }
    }
    // les croquettes : le chat le plus proche y va
    const libres = croquettes.filter((q) => !q.mangee);
    if (libres.length) {
      for (const a of chats) {
        let best = null, d = Infinity;
        for (const q of libres) { const dd = Math.abs(q.x - a.x); if (dd < d) { d = dd; best = q; } }
        a.cible = best ? best.x : a.cible;
        if (best && d < 16 && !best.mangee) {
          best.mangee = true;
          best.el.classList.add("mangee");
          setTimeout(() => best.el.remove(), 400);
          ecrire("barhaw-croquettes", lire("barhaw-croquettes") + 1);
          majCompteurs();
          a.pause = t + 900;
          pose(a, "content", 1100);
          dire(a, a.c.miam[Math.floor(Math.random() * a.c.miam.length)], 1200);
        }
      }
      encore = true;
    }
    for (let i = croquettes.length - 1; i >= 0; i--) if (croquettes[i].mangee) croquettes.splice(i, 1);
    // les chats avancent vers leur cible, en petits bonds
    for (const a of chats) {
      if (t < a.pause) { a.el.classList.remove("marche"); encore = true; continue; }
      if (a.cible == null) { a.el.classList.remove("marche"); continue; }
      const dx = a.cible - a.x;
      if (Math.abs(dx) > 10) {
        const v = (jouet === "laser" ? 520 : 380) * (a.i ? 0.92 : 1);
        a.x += Math.sign(dx) * Math.min(Math.abs(dx), v * dt);
        placer(a);
        if (a.etat !== (dx < 0 ? "gauche" : "droite")) pose(a, dx < 0 ? "gauche" : "droite");
        a.el.classList.add("marche");
        encore = true;
      } else {
        a.el.classList.remove("marche");
        if (jouet === "laser" || (balle && balle.coups < 4 && Math.abs(balle.x - a.x) < 40)) {
          // il bondit dessus
          pose(a, "choc", 500);
          a.pause = t + 520;
          if (!reduit.matches) { a.el.classList.remove("bondit"); void a.el.offsetWidth; a.el.classList.add("bondit"); }
          if (balle && jouet === "pelote") { balle.coups++; balle.vx = (Math.random() < 0.5 ? -1 : 1) * (380 + Math.random() * 320); }
          if (jouet === "laser") { a.cible = null; }
          encore = true;
        } else if (!libres.length) {
          a.cible = null;
          if (a.etat === "gauche" || a.etat === "droite") pose(a, "face");
        }
      }
    }
    // endormis si plus personne ne joue
    if (Date.now() - derniere > DODO_APRES) {
      for (const a of chats) if (a.etat !== "dodo") { pose(a, "dodo"); dire(a, "Zzz…", 3000); }
    }
    if (encore) raf = requestAnimationFrame(boucle);
  }

  new ResizeObserver(() => {
    const ancien = largeur;
    largeur = salle.clientWidth;
    if (!ancien) { poserDepart(); return; }
    for (const a of chats) { a.x = a.x * largeur / ancien; placer(a); }
  }).observe(salle);
  if ("IntersectionObserver" in window) {
    new IntersectionObserver((e) => { visible = e.some((x) => x.isIntersecting); if (visible) lancer(); }, {}).observe(salle);
  }
  setInterval(() => { if (visible && Date.now() - derniere > DODO_APRES) lancer(); }, 5000);
  poserDepart();
  majCompteurs();
  choisir(null);
}
