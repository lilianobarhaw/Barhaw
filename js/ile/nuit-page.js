// L'ACCUEIL : la page qui défile fait passer la nuit. Le monde est dessiné derrière ; ici, le texte, l'heure et les données du site.
// Le monde en 3D se fabrique et se dessine dans un fil à part (nuit-fil.js) : la page, elle, ne s'arrête jamais. Il ne se charge que là
// où il tournera bien ; ailleurs (les téléphones, les petites machines), ce sont ses images.
import { CH, ETAPES, glisser, heureA, poser, borne, lisse } from "./nuit-etapes.js";

const $ = (i) => document.getElementById(i), P = new URLSearchParams(location.search), essai = P.has("essai"), corps = document.body, sections = Array.from(document.querySelectorAll(".lieu")), texte = (e, t) => { if (e && e.textContent !== t) e.textContent = t; }, N = sections.length;
const NOMS = { large: "Le large", phare: "Le phare", feu: "Le feu", fond: "Le fond", tempete: "La tempête", aube: "L’aube", jour: "Le jour" };
const telephone = matchMedia("(pointer: coarse)").matches && !matchMedia("(any-pointer: fine)").matches, calme = matchMedia("(prefers-reduced-motion: reduce)"), petit = matchMedia("(max-width: 860px), (max-aspect-ratio: 1/1)");
// fil : le monde, à qui l'on parle ; vivant : il est à l'écran ; vu et vise : où en est sa caméra (elle suit ici avec la même douceur que là-bas)
let fil = null, vivant = false, p0 = 0, saut = 0, vu = 0, vise = 0;

// ================================================================ le ciel de l'en-tête : un arc, une étoile par étape, l'astre qui avance
const arc = $("arc"), long = arc.getTotalLength(), surArc = (k) => { const q = arc.getPointAtLength(long * borne(k)); return [q.x / 640 * 100, q.y / 96 * 100]; };
sections.forEach((s, i) => { const li = document.createElement("li"), a = document.createElement("a"), n = document.createElement("span"), [x, y] = surArc(i / (N - 1)); a.href = `#${s.id}`; n.textContent = NOMS[s.id]; a.append(n); li.append(a); li.style.left = `${x}%`; li.style.top = `${y}%`; $("astres").append(li); });
const etoiles = Array.from(document.querySelectorAll("#astres a")), dire = (h) => { const m = Math.round((h % 24) * 12) * 5, q = Math.floor(m / 60) % 24, r = m % 60; return q === 0 && r === 0 ? "minuit" : `${q} h ${String(r).padStart(2, "0")}`; };
// où en est la page : un nombre entier à chaque étape
function ou() { const y = scrollY; for (let i = N - 1; i >= 0; i--) { const s = sections[i], h = s.offsetTop; if (y >= h - 1) return i >= N - 1 ? i : i + borne((y - h) / Math.max(1, s.offsetHeight)); } return 0; }
// un grand saut (la carte, un lien) : un instant de noir, et on y est ; pour qui préfère peu de mouvement, c'est toujours ainsi
const but = () => (calme.matches ? Math.round(p0) : glisser(p0));
function suivre() {
  p0 = ou(); corps.classList.toggle("enbas", petit.matches && scrollY > sections[N - 1].offsetTop + 40); if (saut) return; const p = but();
  if (!vivant || Math.abs(p - vu) <= (calme.matches ? 0.01 : 1.5)) { vise = p; fil?.dire({ p }); return; }
  $("noir").classList.add("oui"); saut = setTimeout(() => { vu = vise = but(); fil?.dire({ saut: vu }); saut = setTimeout(arriver, 700); }, 300);
}
function arriver() { clearTimeout(saut); saut = 0; $("noir").classList.remove("oui"); suivre(); }
let vuP = -1, vuS = -1;
function afficher() {
  const p = vivant ? vu : glisser(p0); if (Math.abs(p - vuP) < 1e-5 && p0 === vuS) return; vuP = p; vuS = p0; const [x, y] = surArc(p / (N - 1)); for (const e of [$("astre"), $("heure")]) { e.style.left = `${x}%`; e.style.top = `${y}%`; } $("astre").className = p < 1.2 || p > 4.7 ? "soleil" : ""; texte($("heure"), dire(heureA(p))); corps.classList.toggle("parti", p > 0.25);
  sections.forEach((s, i) => { const d = Math.abs(p0 - i - (i < N - 1 ? 0.065 : 0)); s.style.setProperty("--vu", i === N - 1 && petit.matches ? 1 : (1 - lisse(0.10, 0.26, d)).toFixed(3)); }); const pres = Math.round(p); etoiles.forEach((a, i) => (i === pres ? a.setAttribute("aria-current", "true") : a.removeAttribute("aria-current"))); poserLieux(p); if (!vivant) images(p);
}

// ================================================================ en images : celle de l'étape, qui glisse doucement et se fond dans la suivante (pendant que le monde se prépare, ou pour toute la nuit)
const vues = $("vues"); let format = null;
function enImages(dossier = P.get("vues") || "/img/nuit/") { const f = innerWidth < innerHeight ? "-haut" : ""; if (f === format) return; format = f; vues.textContent = ""; for (const s of sections) { const i = document.createElement("i"); i.dataset.v = `url(${dossier}${s.id}${f}.webp?r3)`; /* r2 : à changer avec les images, pour que personne ne garde les anciennes */ vues.append(i); } vuP = -1; }
function images(p) { Array.from(vues.children).forEach((e, i) => { const d = p - i; if (e.dataset.v && Math.abs(d) < 1.6) { e.style.backgroundImage = e.dataset.v; delete e.dataset.v; } e.style.opacity = (i === 0 ? 1 : lisse(-0.62, -0.38, d)).toFixed(3); e.style.transform = `scale(${(1.02 + 0.10 * borne(Math.abs(d))).toFixed(4)})`; }); }

// ================================================================ la carte : tout le site, posé sur l'île vue du ciel (sur un petit écran, une liste sous l'île)
const L = $("lieux"), chezElle = L.parentElement, LIEUX = Array.from(L.children).map((li) => [li, li.getAttribute("data-place").split(",").map(Number)]); // la liste est écrite dans la page : elle sert même sans ce script
function ranger() { if (petit.matches) { if (L.parentElement !== chezElle) chezElle.insertBefore(L, chezElle.querySelector(".bas")); L.hidden = false; } else if (L.parentElement === chezElle) corps.append(L); vuP = -1; }
function poserLieux(p) { if (petit.matches) return; const k = lisse(5.72, 5.98, p); L.hidden = k <= 0; if (k <= 0) return; L.style.opacity = k; const a = innerWidth / innerHeight; 
  const R = LIEUX.map(([li, ou_]) => { const [x, y] = poser(ou_, CH[N - 1], a), l = li.offsetWidth, h = li.offsetHeight; return { li, l, h, x: x * innerWidth - l / 2, y: Math.min(y * innerHeight - 14, innerHeight - h - 12) }; }).sort((q, r) => q.y - r.y);
  R.forEach((r, i) => { for (const q of R.slice(0, i)) if (q.x < r.x + r.l && r.x < q.x + q.l && r.y < q.y + q.h + 4) r.y = q.y + q.h + 4; r.li.style.transform = `translate(${r.x.toFixed(1)}px, ${r.y.toFixed(1)}px)`; }); /* deux listes ne se marchent jamais dessus */
}
$("carte").addEventListener("click", () => { $("jour").scrollIntoView({ behavior: vivant ? "auto" : "smooth" }); });
// le son du monde : les vagues, le feu, le silence sous l'eau ; jamais sans qu'on le demande
let sons = null;
$("son").addEventListener("click", () => { if (!vivant || !sons) return; const v = $("son").getAttribute("aria-pressed") !== "true"; if (v) sons.demarrer(); sons.couper(!v); fil.dire({ son: v }); $("son").setAttribute("aria-pressed", v); texte($("son"), v ? "Couper le son" : "Son"); });

// ================================================================ ce que le site sait : le live, le monde sur le Discord, le prochain rendez-vous
async function donnees() {
  try {
    const d = await (await fetch("/api/public", { headers: { Accept: "application/json" } })).json(); if (!d || d.horsLigne) return; const c = d.chaine, m = d.discord?.membres, n = d.discord?.enLigne, dit = (id, t) => { const e = $(id); e.hidden = !t; texte(e, t || ""); };
    if (m) { fil?.dire({ monde: m }); dit("etatmonde", `${m} lanternes ce soir${n ? `, ${n} pirates connectés` : ""}`); } const e = d.evenements?.aVenir?.[0], j = e && new Date(e.debut); fil?.dire({ live: Boolean(c?.enLive) }); texte($("voirlive"), c?.enLive ? "Regarder le live" : "Voir la chaîne"); if (d.discord?.lien) $("discord").href = $("discord2").href = d.discord.lien;
    dit("etatlive", c?.enLive ? `En live maintenant${c.jeu ? ` sur ${c.jeu}` : ""}${c.viewers > 1 ? `, ${c.viewers} personnes au pied du phare` : ""}` : e ? `${e.titre} : ${j.toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" })}${e.heure ? `, ${j.getHours()} h${j.getMinutes() ? ` ${String(j.getMinutes()).padStart(2, "0")}` : ""}` : ""}` : "");
  } catch { /* la nuit se passe aussi sans nouvelles */ }
}

// ton compte Discord, s'il est ouvert : ton image et ton nom à la place du bouton
async function compte() {
  try { const m = await (await fetch("/api/moi", { headers: { Accept: "application/json" }, cache: "no-store" })).json(), a = $("moi"); if (!m || !m.connecte) return; const n = document.createElement("span"); n.textContent = m.nom || "Ton compte"; a.textContent = ""; if (m.avatar) a.append(Object.assign(new Image(), { src: m.avatar, alt: "", width: 30, height: 30 })); a.append(n); a.href = "/site#pirate"; a.title = "Ton pirate et ton compte"; a.classList.add("connu"); } catch { /* le bouton de connexion reste */ }
}

// ================================================================ le démarrage
const pas = (k) => { $("arcfait").style.strokeDashoffset = (1 - borne(k)).toFixed(3); };
const lire = (cle) => { try { return localStorage.getItem(cle) || ""; } catch { return ""; } };
const enPlace = () => ({ taille: [innerWidth, innerHeight, devicePixelRatio], p: but(), brouillon: lire("barhaw-pirate-brouillon") });
// ce que dit le monde
function ecouter(m) {
  if (essai) (window.JALONS ||= []).push([Math.round(performance.now()), JSON.stringify(m).slice(0, 60)]); if (m.k !== undefined) pas(m.k); if (m.s) sons?.[m.s](...m.a); if (m.arrive) arriver(); if (m.pret) { vivant = true; vu = vise = but(); corps.classList.add("vivant"); import("./sons.js").then((x) => { sons = x.creerSons(); $("son").hidden = false; }); suivre(); }
  if (m.lent || m.rate) { if (m.rate) console.warn(m.rate); enVues(); } // la machine ne suit pas quand même ? on finit la nuit en images
}
function enVues() { fil?.fermer(); fil = null; vivant = false; enImages(); vuP = -1; corps.classList.remove("vivant"); corps.classList.add("sansmonde"); $("son").hidden = true; if (saut) arriver(); suivre(); }
// le monde, dans son fil ; ou bien, pour un navigateur qui ne sait pas faire, dans la page
const aPart = (demande) => new Promise((ok) => {
  if (typeof Worker !== "function" || typeof OffscreenCanvas !== "function" || !$("scene").transferControlToOffscreen) return ok(false); let o; try { o = new Worker("/js/ile/nuit-fil.js", { type: "module", name: "la nuit" }); } catch { return ok(false); }
  o.onerror = () => { if (fil) ecouter({ rate: "le fil s'est arrêté" }); else { o.terminate(); ok(false); } };
  o.onmessage = ({ data: m }) => {
    if (m.q === undefined) return ecouter(m); if (!m.q) { o.terminate(); return ok("images"); }
    const toile = $("scene").transferControlToOffscreen(); fil = { dire: (x) => o.postMessage(x), fermer: () => o.terminate() }; o.postMessage({ toile, q: m.q, ...enPlace() }, [toile]); ok("fil");
  };
  o.postMessage(demande);
});
async function monter() {
  let q = P.get("q"), choix = null; if (!["legere", "haute", "ultra"].includes(q)) q = null; try { choix = JSON.parse(lire("ile-image")); } catch { /* aucun choix */ } const mesurer = [innerWidth, innerHeight, devicePixelRatio], legere = choix === "legere";
  if (telephone || P.has("vues") || navigator.connection?.saveData || typeof DecompressionStream !== "function") return "images";
  if (!essai || P.get("essai") === "fil") { const r = await aPart({ mesurer, q, legere }); if (r) return r; }
  const [{ mesurerForce, imagePour }, { creerMonde }] = await Promise.all([import("./force.js"), import("./nuit-monde.js")]); if (!q) { q = imagePour(mesurerForce(), ...mesurer); if (q && legere) q = "legere"; } if (!q) return "images";
  const m = creerMonde($("scene"), { q, ...enPlace() }, ecouter); fil = { dire: m.recevoir, fermer: () => { if (m.jeu) m.jeu.arrete = true; } }; await m.fini; if (essai) { window.JEU = m.jeu; window.NUIT = m.nuit; } return "page";
}
async function charger() {
  ranger(); if (petit.addEventListener) petit.addEventListener("change", ranger); enImages(); p0 = ou();
  addEventListener("scroll", suivre, { passive: true }); addEventListener("resize", () => { vuP = -1; if (!vivant) enImages(); fil?.dire({ taille: [innerWidth, innerHeight, devicePixelRatio] }); suivre(); });
  addEventListener("pointermove", (e) => { if (vivant && e.pointerType === "mouse") fil.dire({ souris: [e.clientX / innerWidth * 2 - 1, e.clientY / innerHeight * 2 - 1] }); }, { passive: true });
  let der = 0; const b = (t) => { requestAnimationFrame(b); if (essai) (window.IMAGES ||= []).push(t); if (vivant) { vu += (vise - vu) * (1 - Math.exp(-Math.min(0.1, (t - der) / 1000) * 3.4)); if (Math.abs(vise - vu) < 1e-4) vu = vise; } der = t; afficher(); }; requestAnimationFrame(b); afficher(); if (!essai) { donnees(); setInterval(donnees, 60000); compte(); }
  // la première image d'abord ; le monde ensuite
  if (document.readyState !== "complete") await new Promise((r) => addEventListener("load", r, { once: true }));
  const r = await monter().catch((e) => { console.warn(e); return "images"; }); if (r === "images") enVues(); else if (!essai) donnees();
  if (essai) { window.NOUVELLES = donnees; window.COMPTE = compte; } window.PRET = true;
}
void ETAPES; charger();
