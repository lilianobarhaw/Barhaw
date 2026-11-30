// La page « film des attaques » (film-attaques.html) : les 27 attaques des fruits du démon jouées en direct sur l'île 3D
// de la Battle Royale, avec les cris de Liliano, les bruitages et la musique, et de quoi les filmer : la vidéo se fait
// sur l'ordinateur qui regarde (sa carte graphique) et se télécharge à la fin. Les pirates sont inventés.
import { creerBattle3D, chargerIle } from "/js/battle-3d.js";

const DIRECT = {"round":1,"pirates":[{"k":0,"nom":"CapitaineFrite","avatar":"","portrait":0,"prime":60000,"x":452,"y":217,"vivant":true,"vies":1,"top":false,"kills":0,"fruit":"feu","mort":null},{"k":1,"nom":"Mouette_Rouge","avatar":"","portrait":1,"prime":1060000,"x":358,"y":418,"vivant":true,"vies":1,"top":false,"kills":0,"fruit":"foudre","mort":null},{"k":2,"nom":"Tonnerre_22","avatar":"","portrait":2,"prime":8090000,"x":544,"y":470,"vivant":true,"vies":1,"top":false,"kills":1,"fruit":"explosion","mort":null},{"k":3,"nom":"Rhum&Co","avatar":"","portrait":3,"prime":220000,"x":276,"y":377,"vivant":true,"vies":1,"top":false,"kills":0,"fruit":"caoutchouc","mort":null},{"k":4,"nom":"PetitKraken","avatar":"","portrait":4,"prime":3700000,"x":516,"y":272,"vivant":true,"vies":1,"top":false,"kills":0,"fruit":"tenebres","mort":null},{"k":5,"nom":"LaSardine","avatar":"","portrait":5,"prime":60000,"x":173,"y":328,"vivant":true,"vies":1,"top":false,"kills":0,"fruit":"seisme","mort":null},{"k":6,"nom":"BigBoss_59","avatar":"","portrait":6,"prime":1300000,"x":390,"y":206,"vivant":true,"vies":1,"top":false,"kills":0,"fruit":"glace","mort":null},{"k":7,"nom":"Kiwi_Ninja","avatar":"","portrait":7,"prime":9000000,"x":271,"y":226,"vivant":true,"vies":1,"top":false,"kills":0,"fruit":"magma","mort":null},{"k":8,"nom":"Corsaire_K","avatar":"","portrait":8,"prime":290000,"x":166,"y":419,"vivant":true,"vies":1,"top":false,"kills":0,"fruit":"lumiere","mort":null},{"k":9,"nom":"Barbe_Grise","avatar":"","portrait":9,"prime":4250000,"x":342,"y":477,"vivant":true,"vies":1,"top":false,"kills":0,"fruit":null,"mort":null},{"k":10,"nom":"Moussaillon_3000","avatar":"","portrait":10,"prime":60000,"x":440,"y":512,"vivant":true,"vies":1,"top":false,"kills":0,"fruit":null,"mort":null},{"k":11,"nom":"La_Vigie","avatar":"","portrait":11,"prime":1570000,"x":227,"y":440,"vivant":true,"vies":1,"top":false,"kills":0,"fruit":null,"mort":null},{"k":12,"nom":"Sabre_Doux","avatar":"","portrait":12,"prime":9980000,"x":295,"y":560,"vivant":true,"vies":1,"top":false,"kills":0,"fruit":null,"mort":null},{"k":13,"nom":"Coquillette","avatar":"","portrait":13,"prime":380000,"x":330,"y":178,"vivant":true,"vies":1,"top":false,"kills":0,"fruit":null,"mort":null},{"k":14,"nom":"Ancre_Noire","avatar":"","portrait":14,"prime":4840000,"x":404,"y":566,"vivant":true,"vies":1,"top":false,"kills":0,"fruit":null,"mort":null},{"k":15,"nom":"Pirate_Timide","avatar":"","portrait":15,"prime":70000,"x":502,"y":396,"vivant":true,"vies":1,"top":false,"kills":0,"fruit":null,"mort":null},{"k":16,"nom":"CapitaineFrite_16","avatar":"","portrait":0,"prime":1880000,"x":483,"y":467,"vivant":false,"vies":0,"top":false,"kills":0,"fruit":null,"mort":{"round":1,"cause":"duel","par":2}},{"k":17,"nom":"Mouette_Rouge_17","avatar":"","portrait":1,"prime":11030000,"x":336,"y":359,"vivant":true,"vies":1,"top":false,"kills":0,"fruit":null,"mort":null},{"k":18,"nom":"Tonnerre_22_18","avatar":"","portrait":2,"prime":490000,"x":366,"y":278,"vivant":true,"vies":1,"top":false,"kills":0,"fruit":null,"mort":null},{"k":19,"nom":"Rhum&Co_19","avatar":"","portrait":3,"prime":5490000,"x":423,"y":370,"vivant":true,"vies":1,"top":false,"kills":0,"fruit":null,"mort":null},{"k":20,"nom":"PetitKraken_20","avatar":"","portrait":4,"prime":90000,"x":216,"y":364,"vivant":true,"vies":1,"top":false,"kills":0,"fruit":null,"mort":null},{"k":21,"nom":"LaSardine_21","avatar":"","portrait":5,"prime":2230000,"x":522,"y":197,"vivant":true,"vies":1,"top":false,"kills":0,"fruit":null,"mort":null},{"k":22,"nom":"BigBoss_59_22","avatar":"","portrait":6,"prime":12150000,"x":396,"y":150,"vivant":true,"vies":1,"top":true,"kills":0,"fruit":null,"mort":null},{"k":23,"nom":"Kiwi_Ninja_23","avatar":"","portrait":7,"prime":630000,"x":232,"y":282,"vivant":true,"vies":1,"top":false,"kills":0,"fruit":null,"mort":null}],"dernier":{"round":1,"finale":false,"mareeMonte":false,"fil":[{"type":"duel","texte":"Tonnerre_22 fait exploser son poing sur CapitaineFrite_16.","court":"une explosion","a":2,"b":16,"c":"","d":"","tag":"+208 000 ฿","fruit":"explosion"}],"duel":{"a":16,"b":2,"gagnant":2,"perdant":16,"mort":true,"enJeu":9970000},"t":1798401610000}};
const ORDRE = ["feu", "foudre", "explosion", "caoutchouc", "tenebres", "seisme", "glace", "magma", "lumiere"];
const NOMS = {
  feu: "🔥 Le Feu", foudre: "⚡ La Foudre", explosion: "💥 L'Explosion", caoutchouc: "🎈 Le Caoutchouc", tenebres: "🕳️ Les Ténèbres",
  seisme: "🌊 Le Séisme", glace: "❄️ La Glace", magma: "🌋 Le Magma", lumiere: "✨ La Lumière",
};
const RANGS = ["1 · la base (un duel gagné)", "2 · la spéciale (son pouvoir)", "3 · l'ultime (le duel du round, niveau Maître)"];
const $ = (id) => document.getElementById(id);

// ---------- le son (comme sur le site : les mêmes fichiers, les mêmes volumes) ----------
const SONS = {
  suspense: [["taiko", 0.8]], roulement: [["br-roulement", 0.9]], choc: [["br-boum", 0.9], ["br-cymbale", 0.5]], tombe: [["impact", 0.55, 1.3]],
  plouf: [["cr-plouf", 0.8]], envol: [["cr-envol", 0.8]], epee: [["br-tic", 0.9]], maree: [["br-onde", 0.8]], bandeau: [["souffle", 0.5]],
  "fr-feu": [["br-fr-feu", 0.8]], "fr-foudre": [["br-fr-foudre", 0.8]], "fr-explosion": [["br-fr-explosion", 0.85]], "fr-caoutchouc": [["br-fr-caoutchouc", 1]],
  "fr-tenebres": [["br-fr-tenebres", 0.85]], "fr-seisme": [["br-fr-seisme", 0.85]], "fr-glace": [["br-fr-glace", 0.8]], "fr-magma": [["br-fr-magma", 0.8]], "fr-lumiere": [["br-fr-lumiere", 0.75]],
  // les couches des attaques (son/br-at-*.m4a, outils/fruits/sons_attaques.py) : le dragon de feu, le carton, la montée
  // et le grand coup des ultimes, et ce qui fait chaque pouvoir (le tonnerre, la glace qui casse, la lave…)
  "dragon-sortie": [["br-at-dragon-sortie", 0.85]], "dragon-vol": [["br-at-dragon-vol", 0.6]], "dragon-rugit": [["br-at-dragon-rugit", 0.8]], "dragon-souffle": [["br-at-dragon-souffle", 0.75]],
  "feu-jet": [["br-at-dragon-souffle", 0.5, 1.3]], "ulti-titre": [["br-at-ulti-titre", 0.55]], "ulti-montee": [["br-at-ulti-montee", 0.5]], "ulti-impact": [["br-at-ulti-impact", 0.7]],
  "foudre-tonnerre": [["br-at-foudre-tonnerre", 0.8]], "foudre-crepite": [["br-at-foudre-crepite", 0.45]], "foudre-oiseau": [["br-at-foudre-oiseau", 0.8]], "explosion-grosse": [["br-at-explosion-grosse", 0.8]], "explosion-moyenne": [["br-at-explosion-grosse", 0.5, 2]],
  "caoutchouc-etire": [["br-at-caoutchouc-etire", 0.6]], "caoutchouc-poing": [["br-at-caoutchouc-poing", 0.6]], "tenebres-aspire": [["br-at-tenebres-aspire", 0.65]], "tenebres-coup": [["br-at-tenebres-coup", 0.75]],
  "seisme-gronde": [["br-at-seisme-gronde", 0.7]], "seisme-brise": [["br-at-seisme-brise", 0.65]], "glace-gel": [["br-at-glace-gel", 0.6]], "glace-souffle": [["br-at-glace-gel", 0.5, 1.4]], "glace-brise": [["br-at-glace-brise", 0.7]],
  "magma-eruption": [["br-at-magma-eruption", 0.8]], "magma-coulee": [["br-at-magma-coulee", 0.55]], "lumiere-rayon": [["br-at-lumiere-rayon", 0.55]], "lumiere-charge": [["br-at-lumiere-charge", 0.55]],
};
const CRI = { volume: 0.95, duree: [2.4, 2.9, 3.8] }; // (pendant un cri, la musique se pousse à 45 %)
const MUSIQUE = 0.5, MER = 0.22;
const ctx = new AudioContext(); // (il attend le premier clic pour jouer ; il décode déjà les sons)
const maitre = ctx.createGain();
maitre.gain.value = 0.9;
// (un limiteur à la sortie, comme sur le site : plusieurs gros sons ensemble ne saturent pas)
const limiteur = ctx.createDynamicsCompressor();
limiteur.threshold.value = -6; limiteur.knee.value = 4; limiteur.ratio.value = 12; limiteur.attack.value = 0.003; limiteur.release.value = 0.25;
maitre.connect(limiteur);
limiteur.connect(ctx.destination);
const sortieFilm = ctx.createMediaStreamDestination(); // (le son va aussi dans la vidéo)
limiteur.connect(sortieFilm);
const busMusique = ctx.createGain();
busMusique.gain.value = MUSIQUE;
busMusique.connect(maitre);
const prets = new Map();
const chargerSon = (nom) => fetch(`/son/${nom}.m4a`).then((r) => (r.ok ? r.arrayBuffer() : null)).then((b) => (b ? ctx.decodeAudioData(b) : null))
  .then((t) => { if (t) prets.set(nom, t); }).catch(() => {});
function jouer(nom, volume, max = 0) {
  const b = prets.get(nom);
  if (!b) return;
  const s = ctx.createBufferSource(), g = ctx.createGain();
  s.buffer = b;
  g.gain.value = volume;
  s.connect(g).connect(maitre);
  const t = ctx.currentTime;
  s.start(t);
  if (max && b.duration > max) { g.gain.setValueAtTime(volume, t + max - 0.15); g.gain.linearRampToValueAtTime(0.0001, t + max); s.stop(t + max + 0.05); }
}
function ecarterMusique(duree) {
  const g = busMusique.gain, t = ctx.currentTime, bas = MUSIQUE * 0.45;
  g.cancelScheduledValues(t);
  g.setValueAtTime(Math.max(0.0001, g.value), t);
  g.linearRampToValueAtTime(bas, t + 0.08);
  g.setValueAtTime(bas, t + duree);
  g.linearRampToValueAtTime(MUSIQUE, t + duree + 0.6);
}
function son(nom) {
  const cri = /^cri-[a-z]{2,20}-([0-2])$/.exec(nom);
  if (cri) { jouer(nom, CRI.volume); ecarterMusique(CRI.duree[Number(cri[1])]); return; }
  for (const [f, v, max] of SONS[nom] || []) jouer(f, v, max || 0);
}
// la musique : les thèmes de duel l'un après l'autre (un fondu entre deux)
let musique = null, theme = 0;
function lancerMusique() {
  const jeton = {};
  musique = { jeton, els: [] };
  const suivant = () => {
    if (!musique || musique.jeton !== jeton) return;
    const el = new Audio(`/musique/battle/duel-${(theme++ % 7) + 1}.m4a`);
    const g = ctx.createGain();
    ctx.createMediaElementSource(el).connect(g).connect(busMusique);
    g.gain.setValueAtTime(0, ctx.currentTime);
    g.gain.linearRampToValueAtTime(1, ctx.currentTime + 1.2);
    let passe = false;
    el.addEventListener("timeupdate", () => {
      if (passe || !el.duration || el.currentTime < el.duration - 1.2) return;
      passe = true;
      g.gain.setValueAtTime(g.gain.value, ctx.currentTime);
      g.gain.linearRampToValueAtTime(0, ctx.currentTime + 1.2);
      suivant();
    });
    musique.els.push(el);
    el.play().catch(() => {});
  };
  suivant();
}
function finirMusique() {
  const g = busMusique.gain, t = ctx.currentTime;
  g.cancelScheduledValues(t);
  g.setValueAtTime(g.value, t);
  g.linearRampToValueAtTime(0.0001, t + 1.5);
  const m = musique;
  musique = null;
  setTimeout(() => m?.els.forEach((el) => el.pause()), 1700);
}
function lancerMer() {
  const b = prets.get("mer");
  if (!b) return;
  const s = ctx.createBufferSource(), g = ctx.createGain();
  s.buffer = b;
  s.loop = true;
  g.gain.value = MER;
  s.connect(g).connect(maitre);
  s.start();
}

// ---------- l'île ----------
const q = new URLSearchParams(location.search);
const ile = await chargerIle({});
const r = creerBattle3D($("btl-toile"), { couche: $("btl-couche"), ile, son });
const x = structuredClone(DIRECT);
for (const p of x.pirates) p.vivant = true;
let etat = { mode: "direct", maree: 0, round: x.round, pirates: x.pirates, suspense: null, dernier: x.dernier };
r.etat(etat);
r.pause(false);
addEventListener("resize", () => r.redimensionner());
const qui = (f) => etat.pirates.find((p) => p.fruit === f);
// les victimes : des pirates sans fruit, à tour de rôle (ceux qui sont tombés se relèvent trois attaques plus tard)
const sansFruit = etat.pirates.filter((p) => !p.fruit).map((p) => p.k);
let tour = 0;
const tombes = [];
const victime = (pres) => {
  const debout = sansFruit.filter((k) => etat.pirates[k].vivant);
  const A = pres != null ? etat.pirates[pres] : null;
  debout.sort((a, b) => (A ? Math.hypot(etat.pirates[a].x - A.x, etat.pirates[a].y - A.y) - Math.hypot(etat.pirates[b].x - A.x, etat.pirates[b].y - A.y) : 0));
  return debout[(tour++) % Math.min(3, debout.length)];
};
function envoyer(e) { etat = e; r.etat(etat); }
function round(fil, { morts = [], duel = null } = {}) {
  tombes.push(morts);
  const relever = tombes.length > 3 ? tombes.shift() : [];
  const pirates = etat.pirates.map((p) => (morts.includes(p.k) ? { ...p, vivant: false, mort: { round: etat.round + 1, cause: "duel", par: null } } : relever.includes(p.k) ? { ...p, vivant: true, mort: null } : p));
  envoyer({ ...etat, round: etat.round + 1, pirates, suspense: null, dernier: { round: etat.round + 1, fil, duel } });
}
const titre = (t, s = "") => { $("titre").innerHTML = t ? `${t}<small>${s}</small>` : ""; };
const SPECIALES = {
  feu: (F) => { const v = victime(F); return [[{ type: "duel", a: F, b: v, fruit: "feu", att: 1, tag: "+640 000 ฿" }], [v]]; },
  foudre: (F) => { const v = victime(F); return [[{ type: "fruit", fruit: "foudre", a: F, b: v, tag: "JUGEMENT" }], [v]]; },
  explosion: (F) => { const g = victime(F); return [[{ type: "fruit", fruit: "explosion", a: F, b: g, tag: "BOUM" }], []]; },
  caoutchouc: (F) => { const v = victime(F); return [[{ type: "fruit", fruit: "caoutchouc", a: v, b: F, tag: "REBOND" }], []]; },
  tenebres: (F) => [[{ type: "fruit", fruit: "tenebres", a: F, b: qui("feu").k, tag: "TROU NOIR" }], []],
  seisme: (F) => { const v = victime(F); return [[{ type: "duel", a: F, b: v, fruit: "seisme", att: 1, tag: "+910 000 ฿" }], [v]]; },
  glace: (F) => [[{ type: "fruit", fruit: "glace", a: F, b: null, tag: "ÈRE GLACIAIRE" }], []],
  magma: (F) => { const v = victime(F); return [[{ type: "duel", a: F, b: v, fruit: "magma", att: 1, tag: "+720 000 ฿" }], [v]]; },
  lumiere: (F) => { const v = victime(F); return [[{ type: "fruit", fruit: "lumiere", a: v, b: F, tag: "ESQUIVE" }], []]; },
};
// la file des étapes : chacune attend que l'île ait fini son film (puis un petit temps)
let etapes = [], k = 0, libre = 0, t0 = 0, enCours = false;
function construire(rangs) {
  etapes = [];
  for (const f of ORDRE) {
    if (rangs.includes(0)) etapes.push({ attente: 0.6, faire: () => { const F = qui(f).k, v = victime(F); titre(NOMS[f], RANGS[0]); round([{ type: "duel", a: F, b: v, fruit: f, att: 0, tag: "+480 000 ฿" }], { morts: [v] }); } });
    if (rangs.includes(1)) etapes.push({ attente: 0.6, faire: () => { const F = qui(f).k; titre(NOMS[f], RANGS[1]); const [fil, morts] = SPECIALES[f](F); round(fil, { morts }); } });
    if (rangs.includes(2)) {
      // l'ultime : le face-à-face du duel du round (le suspense), puis le résultat
      let duelEnCours = null;
      etapes.push({ attente: 0.6, faire: () => { const F = qui(f).k, v = victime(F); duelEnCours = [F, v]; titre(NOMS[f], RANGS[2]); envoyer({ ...etat, suspense: { a: F, b: v } }); } });
      etapes.push({ attente: 1.8, apres: true, faire: () => { const [F, v] = duelEnCours; round([{ type: "duel", a: F, b: v, fruit: f, att: 2, tag: "+1 850 000 ฿" }], { morts: [v], duel: { a: F, b: v, gagnant: F, perdant: v, mort: true, enJeu: 3_000_000 } }); } });
    }
  }
  etapes.push({ attente: 1.6, faire: () => { titre(""); terminer(); } });
}
function avancer() {
  if (!enCours) return;
  const t = (performance.now() - t0) / 1000;
  if (k < etapes.length) {
    const e = etapes[k];
    if (r.occupe() && !e.apres) libre = t; // (l'île joue encore un film : on attend)
    else if (t - libre >= e.attente) { e.faire(); k++; libre = t; }
  }
  requestAnimationFrame(avancer);
}

// ---------- filmer : l'onglet (ce qu'on voit, noms compris) et le son de la page ----------
let film = null; // { rec, morceaux, ecran, type }
async function commencerFilm() {
  let ecran;
  try {
    ecran = await navigator.mediaDevices.getDisplayMedia({ video: { frameRate: 60 }, audio: false, preferCurrentTab: true, selfBrowserSurface: "include" });
  } catch {
    return false;
  }
  const flux = new MediaStream([...ecran.getVideoTracks(), ...sortieFilm.stream.getAudioTracks()]);
  const types = ['video/mp4;codecs="avc1.640028,mp4a.40.2"', "video/mp4;codecs=avc1,mp4a.40.2", "video/mp4", "video/webm;codecs=vp9,opus", "video/webm;codecs=vp8,opus", "video/webm"];
  const type = types.find((t) => MediaRecorder.isTypeSupported(t)) || "";
  const rec = new MediaRecorder(flux, { ...(type ? { mimeType: type } : {}), videoBitsPerSecond: 16_000_000, audioBitsPerSecond: 192_000 });
  const morceaux = [];
  rec.ondataavailable = (e) => { if (e.data && e.data.size) morceaux.push(e.data); };
  film = { rec, morceaux, ecran, type: rec.mimeType || type };
  rec.onstop = () => sauverFilm();
  // (si on arrête le partage avant la fin, on garde ce qui est filmé)
  ecran.getVideoTracks()[0].addEventListener("ended", () => arreterFilm());
  rec.start(1000);
  return true;
}
function arreterFilm() {
  if (film && film.rec.state !== "inactive") film.rec.stop();
}
function sauverFilm() {
  if (!film) return;
  const { morceaux, ecran, type } = film;
  film = null;
  ecran.getTracks().forEach((t) => t.stop());
  if (!morceaux.length) return;
  const ext = /mp4/.test(type) ? "mp4" : "webm";
  const blob = new Blob(morceaux, { type: type.split(";")[0] || "video/webm" });
  const lien = document.createElement("a");
  lien.href = URL.createObjectURL(blob);
  lien.download = `attaques-barhaw-${new Date().toISOString().slice(0, 16).replace(/[:T]/g, "-")}.${ext}`;
  lien.textContent = `Télécharger encore la vidéo (${Math.round(blob.size / 1e6)} Mo)`;
  document.body.appendChild(lien);
  lien.click();
  lien.remove();
  $("etat").textContent = "";
  $("etat").appendChild(lien);
  window.__film = { taille: blob.size, type };
}

// ---------- le menu ----------
async function lancer(rangs) {
  const filmer = $("filmer").checked;
  ctx.resume();
  if (filmer) {
    $("etat").textContent = "Accepte le partage de l'onglet dans Chrome…";
    if (!(await commencerFilm())) { $("etat").textContent = "Le partage a été refusé : rien n'est filmé. Tu peux relancer."; return; }
  }
  $("menu").hidden = true;
  document.body.style.cursor = "none";
  lancerMer();
  lancerMusique();
  construire(rangs);
  k = 0; libre = 0; t0 = performance.now(); enCours = true;
  requestAnimationFrame(avancer);
}
function terminer() {
  enCours = false;
  finirMusique();
  setTimeout(() => {
    document.body.style.cursor = "";
    arreterFilm();
    $("menu").hidden = false;
    $("ultimes").textContent = "▶ Revoir les 9 ultimes";
    $("toutes").textContent = "▶ Revoir les 27 attaques";
    if (!film) $("etat").textContent = "C'est fini !";
    // (pour revoir : la page repart de zéro)
    for (const b of [$("ultimes"), $("toutes")]) b.onclick = () => { location.href = `${location.pathname}?revoir=${b.id}${$("filmer").checked ? "&filmer=1" : ""}`; };
  }, 2000);
}
$("ultimes").onclick = () => lancer([2]);
$("toutes").onclick = () => lancer([0, 1, 2]);
if (q.get("filmer")) $("filmer").checked = true;
// les sons d'abord (décodés une fois), et les effets de Blender en cache, pour que rien ne manque au premier coup
$("etat").textContent = "Chargement des sons et des effets…";
const sons = new Set(["mer"]);
for (const l of Object.values(SONS)) for (const [f] of l) sons.add(f);
for (const f of ORDRE) for (const rg of [0, 1, 2]) sons.add(`cri-${f}-${rg}`);
const effets = await fetch("/img/battle/effets/effets.json").then((x) => x.json()).catch(() => null);
await Promise.all([
  ...[...sons].map(chargerSon),
  ...Object.values(effets?.planches || {}).map((p) => fetch(p.fichier).catch(() => {})),
  ...["poing", "statue"].map((m) => fetch(`/modeles/battle/attaques/${m}.glb`).catch(() => {})),
]);
$("etat").textContent = q.get("revoir") ? "Prêt : clique pour revoir." : "Prêt !";
$("ultimes").disabled = $("toutes").disabled = false;
window.__pret = true;
window.__arreterFilm = arreterFilm; // (pour les essais)
