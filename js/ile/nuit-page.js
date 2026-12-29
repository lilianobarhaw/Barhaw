// L'ACCUEIL : la page qui défile fait passer la nuit. Le monde est dessiné derrière ; ici, le texte, l'heure et les données du site.
import { creerJeu } from "./partie.js";
import { creerNuit, glisser, vueA, ETAPES } from "./nuit.js";
import { THREE, borne, lisse } from "./outils.js"; import { decoder } from "../pirate-code.js";

const $ = (i) => document.getElementById(i), P = new URLSearchParams(location.search), essai = P.has("essai"), corps = document.body, sections = [...document.querySelectorAll(".lieu")], texte = (e, t) => { if (e && e.textContent !== t) e.textContent = t; };
const NOMS = { large: "Le large", phare: "Le phare", feu: "Le feu", fond: "Le fond", tempete: "La tempête", aube: "L'aube", jour: "Le jour" };
let qualite = P.get("q"); try { qualite ||= JSON.parse(localStorage.getItem("ile-image")); } catch { /* tant pis */ } if (!["legere", "haute", "ultra"].includes(qualite)) qualite = "haute";

// ================================================================ le ciel de l'en-tête : un arc, une étoile par étape, l'astre qui avance
const arc = $("arc"), long = arc.getTotalLength(), surArc = (k) => { const q = arc.getPointAtLength(long * borne(k)); return [q.x / 640 * 100, q.y / 96 * 100]; };
sections.forEach((s, i) => { const li = document.createElement("li"), a = document.createElement("a"), n = document.createElement("span"), [x, y] = surArc(i / (sections.length - 1)); a.href = `#${s.id}`; n.textContent = NOMS[s.id]; a.append(n); li.append(a); li.style.left = `${x}%`; li.style.top = `${y}%`; $("astres").append(li); });
const dire = (h) => { const m = Math.round((h % 24) * 12) * 5, q = Math.floor(m / 60) % 24, r = m % 60; return q === 0 && r === 0 ? "minuit" : `${q} h ${String(r).padStart(2, "0")}`; };
// où en est la page : un nombre entier à chaque étape
function ou() { const y = scrollY, H = innerHeight; for (let i = sections.length - 1; i >= 0; i--) { const s = sections[i], h = s.offsetTop; if (y >= h - 1) return i >= sections.length - 1 ? i : i + borne((y - h) / Math.max(1, s.offsetHeight)); } return 0; void H; }
let nuit = null, jeu = null, p0 = 0; const oeil = new THREE.PerspectiveCamera(46, 1, 0.1, 9000), vise = new THREE.Vector3(); // oeil : la même vue, quand il n'y a pas de 3D
const heureA = (p) => { const i = Math.min(ETAPES.length - 2, Math.floor(p)); return ETAPES[i].heure + (ETAPES[i + 1].heure - ETAPES[i].heure) * (p - i); };
const calme = matchMedia("(prefers-reduced-motion: reduce)"); let saut = 0;
// un grand saut (la carte, un lien) : un instant de noir, et on y est ; pour qui préfère peu de mouvement, c'est toujours ainsi
function suivre() { p0 = ou(); if (!nuit) return; const p = calme.matches ? Math.round(p0) : glisser(p0); if (saut || Math.abs(p - nuit.p) > (calme.matches ? 0.01 : 1.5)) { if (saut) return; $("noir").classList.add("oui"); saut = setTimeout(() => { nuit.sauter(calme.matches ? Math.round(p0) : glisser(p0)); setTimeout(() => { saut = 0; $("noir").classList.remove("oui"); suivre(); }, 120); }, 300); return; } nuit.aller(p); }
function afficher() { const p = nuit ? nuit.p : glisser(p0), k = p / (sections.length - 1), [x, y] = surArc(k), h = heureA(p); for (const e of [$("astre"), $("heure")]) { e.style.left = `${x}%`; e.style.top = `${y}%`; } $("astre").className = p < 1.2 || p > 4.7 ? "soleil" : ""; texte($("heure"), dire(h)); corps.classList.toggle("parti", p > 0.25); sections.forEach((s, i) => { const d = Math.abs(p0 - i - (i < sections.length - 1 ? 0.065 : 0)); s.style.setProperty("--vu", (1 - lisse(0.10, 0.26, d)).toFixed(3)); }); const pres = Math.round(p); document.querySelectorAll("#astres a").forEach((a, i) => (i === pres ? a.setAttribute("aria-current", "true") : a.removeAttribute("aria-current"))); poserLieux(p); if (!nuit) images(p); }
// sans 3D : l'image de l'étape, qui glisse doucement et se fond dans la suivante
const vues = $("vues"); function images(p) { if (!vues.children.length) return; oeil.aspect = innerWidth / innerHeight; oeil.fov = vueA(p, oeil.position, vise, oeil.aspect); oeil.lookAt(vise); oeil.updateProjectionMatrix(); oeil.updateMatrixWorld(); [...vues.children].forEach((e, i) => { const d = p - i; if (e.dataset.v && Math.abs(d) < 1.6) { e.style.backgroundImage = e.dataset.v; delete e.dataset.v; } const k = i === 0 ? 1 : lisse(-0.62, -0.38, d); e.style.opacity = k.toFixed(3); e.style.transform = `scale(${(1.03 + 0.10 * borne(Math.abs(d))).toFixed(4)})`; }); }

// ================================================================ la carte : tout le site, posé sur l'île vue du ciel
const LIEUX = [["Le phare", [112, 40, 15], [["Ma chaîne", "/#chaine"], ["Le programme", "/#evenements"], ["Barhaw Show", "/#barhaw-show"], ["Tournoi", "/#tournoi"]]], ["Le port", [-6, 8, 62], [["Discord", "/#discord"], ["Les potes", "/#potes"], ["YouTube", "/#youtube"], ["Les clips", "/clips"]]], ["Le navire", [-120, 6, 122], [["GRAND LINE", "/#grandline"], ["Guerre des commus", "/#guerre"], ["Boss live", "/#boss-live"], ["Créatures", "/#creatures"], ["Fruits du démon", "/#fruits"]]], ["L'arène", [16, 43, -38], [["L'Île sans retour", "/ile"], ["Mini-jeux", "/#jeux"], ["Jeu live", "/jeu-live"], ["Faille", "/#faille"], ["Le Spike des potes", "/valorant"]]], ["Les ruines", [-70, 14, 4], [["Manga", "/manga"], ["Chopper", "/#chopper"], ["Cartes", "/#cartes"]]], ["Le camp", [58, 9, 50], [["Ton pirate", "/#pirate"], ["Chasse aux primes", "/#chasse"], ["Musique", "/spotify"]]]], v = new THREE.Vector3();
for (const [n, , l] of LIEUX) { const li = document.createElement("li"), s = document.createElement("strong"); s.textContent = n.replace("'", "’"); li.append(s, ...l.map(([t, h]) => Object.assign(document.createElement("a"), { href: h, textContent: t }))); $("lieux").append(li); }
// (sur un petit écran, c'est une liste sous l'île)
const petit = matchMedia("(max-width: 860px)"), ranger = () => { const L = $("lieux"), d = document.querySelector("#jour .texte"); if (petit.matches) { d.append(L); L.hidden = false; } else if (L.parentElement === d) document.body.append(L); }; ranger(); petit.addEventListener("change", ranger);
function poserLieux(p) { if (petit.matches) return; const k = lisse(5.72, 5.98, p), L = $("lieux"); L.hidden = k <= 0; if (k <= 0) return; const cam = nuit ? jeu.camera : oeil; L.style.opacity = k; [...L.children].forEach((li, i) => { v.set(...LIEUX[i][1]).project(cam); li.style.transform = `translate(${((v.x * 0.5 + 0.5) * innerWidth).toFixed(1)}px, ${((0.5 - v.y * 0.5) * innerHeight).toFixed(1)}px) translate(-50%, -0.9rem)`; }); }
// le son du monde : les vagues, le feu, le silence sous l'eau ; jamais sans qu'on le demande
$("son").addEventListener("click", () => { if (!jeu) return; const v = $("son").getAttribute("aria-pressed") !== "true"; if (v) jeu.sons.demarrer(); jeu.sons.couper(!v); $("son").setAttribute("aria-pressed", v); texte($("son"), v ? "Couper le son" : "Son"); });
$("carte").addEventListener("click", () => document.getElementById("jour").scrollIntoView({ behavior: "smooth" }));

// ================================================================ ce que le site sait : le live, le monde sur le Discord, le prochain rendez-vous
async function donnees() {
  try { const d = await (await fetch("/api/public", { headers: { Accept: "application/json" } })).json(); if (d.horsLigne) return; const c = d.chaine, m = d.discord?.membres, n = d.discord?.enLigne, dit = (id, t) => { const e = $(id); e.hidden = !t; texte(e, t || ""); };
    if (m) { if (nuit) nuit.monde = Math.min(320, m); dit("etatmonde", `${m} lanternes ce soir${n ? `, ${n} pirates connectés` : ""}`); } const e = d.evenements?.aVenir?.[0], j = e && new Date(e.debut); if (jeu) jeu.enLive = Boolean(c?.enLive); texte($("voirlive"), c?.enLive ? "Regarder le live" : "Voir la chaîne");
    dit("etatlive", c?.enLive ? `En live maintenant${c.jeu ? ` sur ${c.jeu}` : ""}${c.viewers > 1 ? `, ${c.viewers} personnes au pied du phare` : ""}` : e ? `${e.titre} : ${j.toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" })}${e.heure ? `, ${j.getHours()} h${j.getMinutes() ? ` ${String(j.getMinutes()).padStart(2, "0")}` : ""}` : ""}` : ""); } catch { /* la nuit se passe aussi sans nouvelles */ }
}

// ================================================================ le démarrage
function enImages(dossier = P.get("vues") || "/img/nuit/") { corps.classList.add("sansmonde"); const f = innerWidth < innerHeight ? "-haut" : ""; for (const s of sections) { const i = document.createElement("i"); i.dataset.v = `url(${dossier}${s.id}${f}.webp)`; vues.append(i); } }
const telephone = matchMedia("(pointer: coarse)").matches && !matchMedia("(any-pointer: fine)").matches;
const pas = (k, t) => { $("corde").style.width = `${Math.round(k * 100)}%`; if (t) texte($("etape"), t); };
async function charger() {
  addEventListener("scroll", suivre, { passive: true }); addEventListener("resize", suivre);
  try {
    if (telephone || P.has("vues")) throw new Error("en images");
    jeu = await creerJeu($("scene"), { qualite, progres: (k, t) => pas(k * 0.9, t), racine: "/" }); const taille = () => jeu.taille(innerWidth, innerHeight, devicePixelRatio); taille(); addEventListener("resize", taille); jeu.heure = null; await jeu.chauffer(); pas(0.93, "On allume les néons");
    nuit = await creerNuit(jeu, { reduit: qualite === "legere" }); { let m = null; try { m = decoder(localStorage.getItem("barhaw-pirate-brouillon") || ""); } catch { /* pas encore de pirate */ } if (m) nuit.veillee.installer([null, null, null, m]); } suivre(); nuit.sauter(glisser(p0)); await jeu.rendu.compileAsync?.(jeu.scene, jeu.camera).catch(() => {}); for (let i = 0; i < 8; i++) { jeu.image_(performance.now()); jeu.lumiere.rebondir(jeu.rendu, 36); await new Promise((r) => setTimeout(r, 0)); }
  } catch (e) { console.warn(e); jeu = nuit = null; enImages(); }
  if (essai) { window.JEU = jeu; window.NUIT = nuit; } corps.classList.remove("charge"); $("chargement").classList.add("part"); setTimeout(() => { $("chargement").hidden = true; }, 1300);
  addEventListener("pointermove", (e) => { if (nuit && e.pointerType === "mouse") { nuit.souris.x = e.clientX / innerWidth * 2 - 1; nuit.souris.y = e.clientY / innerHeight * 2 - 1; } }, { passive: true });
  const b = (t) => { requestAnimationFrame(b); if (jeu && nuit && !jeu.arrete) jeu.image_(t); afficher(); }; requestAnimationFrame(b); if (!essai) { donnees(); setInterval(donnees, 60000); } window.PRET = true;
}
charger();
