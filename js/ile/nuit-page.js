// L'ACCUEIL : la page qui défile fait passer la nuit. Le monde est dessiné derrière ; ici, le texte, l'heure et les données du site.
// Le monde en 3D ne se charge que là où il tournera bien ; ailleurs (les téléphones, les petites machines), ce sont ses images.
import { CH, ETAPES, glisser, heureA, poser, borne, lisse } from "./nuit-etapes.js";

const $ = (i) => document.getElementById(i), P = new URLSearchParams(location.search), essai = P.has("essai"), corps = document.body, sections = Array.from(document.querySelectorAll(".lieu")), texte = (e, t) => { if (e && e.textContent !== t) e.textContent = t; }, N = sections.length;
const NOMS = { large: "Le large", phare: "Le phare", feu: "Le feu", fond: "Le fond", tempete: "La tempête", aube: "L’aube", jour: "Le jour" };
const telephone = matchMedia("(pointer: coarse)").matches && !matchMedia("(any-pointer: fine)").matches, calme = matchMedia("(prefers-reduced-motion: reduce)"), petit = matchMedia("(max-width: 860px), (max-aspect-ratio: 1/1)");
let nuit = null, jeu = null, p0 = 0, saut = 0;

// ================================================================ le ciel de l'en-tête : un arc, une étoile par étape, l'astre qui avance
const arc = $("arc"), long = arc.getTotalLength(), surArc = (k) => { const q = arc.getPointAtLength(long * borne(k)); return [q.x / 640 * 100, q.y / 96 * 100]; };
sections.forEach((s, i) => { const li = document.createElement("li"), a = document.createElement("a"), n = document.createElement("span"), [x, y] = surArc(i / (N - 1)); a.href = `#${s.id}`; n.textContent = NOMS[s.id]; a.append(n); li.append(a); li.style.left = `${x}%`; li.style.top = `${y}%`; $("astres").append(li); });
const etoiles = Array.from(document.querySelectorAll("#astres a")), dire = (h) => { const m = Math.round((h % 24) * 12) * 5, q = Math.floor(m / 60) % 24, r = m % 60; return q === 0 && r === 0 ? "minuit" : `${q} h ${String(r).padStart(2, "0")}`; };
// où en est la page : un nombre entier à chaque étape
function ou() { const y = scrollY; for (let i = N - 1; i >= 0; i--) { const s = sections[i], h = s.offsetTop; if (y >= h - 1) return i >= N - 1 ? i : i + borne((y - h) / Math.max(1, s.offsetHeight)); } return 0; }
// un grand saut (la carte, un lien) : un instant de noir, et on y est ; pour qui préfère peu de mouvement, c'est toujours ainsi
function suivre() {
  p0 = ou(); corps.classList.toggle("enbas", petit.matches && scrollY > sections[N - 1].offsetTop + 40); if (!nuit) return; const p = calme.matches ? Math.round(p0) : glisser(p0); if (saut) return;
  if (Math.abs(p - nuit.p) > (calme.matches ? 0.01 : 1.5)) { $("noir").classList.add("oui"); saut = setTimeout(() => { nuit.sauter(calme.matches ? Math.round(p0) : glisser(p0)); setTimeout(() => { saut = 0; $("noir").classList.remove("oui"); suivre(); }, 140); }, 300); return; }
  nuit.aller(p);
}
let vuP = -1, vuS = -1;
function afficher() {
  const p = nuit ? nuit.p : glisser(p0); if (Math.abs(p - vuP) < 1e-5 && p0 === vuS) return; vuP = p; vuS = p0; const [x, y] = surArc(p / (N - 1)); for (const e of [$("astre"), $("heure")]) { e.style.left = `${x}%`; e.style.top = `${y}%`; } $("astre").className = p < 1.2 || p > 4.7 ? "soleil" : ""; texte($("heure"), dire(heureA(p))); corps.classList.toggle("parti", p > 0.25);
  sections.forEach((s, i) => { const d = Math.abs(p0 - i - (i < N - 1 ? 0.065 : 0)); s.style.setProperty("--vu", i === N - 1 && petit.matches ? 1 : (1 - lisse(0.10, 0.26, d)).toFixed(3)); }); const pres = Math.round(p); etoiles.forEach((a, i) => (i === pres ? a.setAttribute("aria-current", "true") : a.removeAttribute("aria-current"))); poserLieux(p); if (!nuit) images(p);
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
$("carte").addEventListener("click", () => { $("jour").scrollIntoView({ behavior: nuit ? "auto" : "smooth" }); });
// le son du monde : les vagues, le feu, le silence sous l'eau ; jamais sans qu'on le demande
$("son").addEventListener("click", () => { if (!jeu) return; const v = $("son").getAttribute("aria-pressed") !== "true"; if (v) jeu.sons.demarrer(); jeu.sons.couper(!v); $("son").setAttribute("aria-pressed", v); texte($("son"), v ? "Couper le son" : "Son"); });

// ================================================================ ce que le site sait : le live, le monde sur le Discord, le prochain rendez-vous
async function donnees() {
  try {
    const d = await (await fetch("/api/public", { headers: { Accept: "application/json" } })).json(); if (!d || d.horsLigne) return; const c = d.chaine, m = d.discord?.membres, n = d.discord?.enLigne, dit = (id, t) => { const e = $(id); e.hidden = !t; texte(e, t || ""); };
    if (m) { if (nuit) nuit.monde = Math.min(320, m); dit("etatmonde", `${m} lanternes ce soir${n ? `, ${n} pirates connectés` : ""}`); } const e = d.evenements?.aVenir?.[0], j = e && new Date(e.debut); if (jeu) jeu.enLive = Boolean(c?.enLive); texte($("voirlive"), c?.enLive ? "Regarder le live" : "Voir la chaîne"); if (d.discord?.lien) $("discord").href = $("discord2").href = d.discord.lien;
    dit("etatlive", c?.enLive ? `En live maintenant${c.jeu ? ` sur ${c.jeu}` : ""}${c.viewers > 1 ? `, ${c.viewers} personnes au pied du phare` : ""}` : e ? `${e.titre} : ${j.toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" })}${e.heure ? `, ${j.getHours()} h${j.getMinutes() ? ` ${String(j.getMinutes()).padStart(2, "0")}` : ""}` : ""}` : "");
  } catch { /* la nuit se passe aussi sans nouvelles */ }
}

// ton compte Discord, s'il est ouvert : ton image et ton nom à la place du bouton
async function compte() {
  try { const m = await (await fetch("/api/moi", { headers: { Accept: "application/json" }, cache: "no-store" })).json(), a = $("moi"); if (!m || !m.connecte) return; const n = document.createElement("span"); n.textContent = m.nom || "Ton compte"; a.textContent = ""; if (m.avatar) a.append(Object.assign(new Image(), { src: m.avatar, alt: "", width: 30, height: 30 })); a.append(n); a.href = "/site#pirate"; a.title = "Ton pirate et ton compte"; a.classList.add("connu"); } catch { /* le bouton de connexion reste */ }
}

// ================================================================ le démarrage
const pas = (k) => { $("arcfait").style.strokeDashoffset = (1 - borne(k)).toFixed(3); };
async function qualite() { const q = P.get("q"); if (["legere", "haute", "ultra"].includes(q)) return q; if (telephone || P.has("vues") || (navigator.connection && navigator.connection.saveData) || typeof DecompressionStream !== "function") return null; const { mesurerForce, imagePour } = await import("./force.js"), f = mesurerForce(); let r = imagePour(f), choix = null; try { choix = JSON.parse(localStorage.getItem("ile-image")); } catch { /* aucun choix */ } if (r && choix === "legere") r = "legere"; if (essai) console.info("force", f.toFixed(2), r); return r; }
async function monter(q) {
  const [{ creerJeu }, { creerNuit }, { decoder }] = await Promise.all([import("./partie.js"), import("./nuit.js"), import("../pirate-code.js")]);
  const j = await creerJeu($("scene"), { qualite: q, progres: (k) => pas(k * 0.9), racine: "/" }), taille = () => j.taille(innerWidth, innerHeight, devicePixelRatio); taille(); addEventListener("resize", taille); await j.chauffer(); pas(0.93);
  const n = await creerNuit(j, { reduit: q === "legere" }); let moi = null; try { moi = decoder(localStorage.getItem("barhaw-pirate-brouillon") || ""); } catch { /* pas encore de pirate */ } if (moi) n.veillee.installer([null, null, null, moi]);
  const ici = () => { const p = glisser(ou()); return calme.matches ? Math.round(p) : p; }; n.sauter(ici()); if (j.rendu.compileAsync) await j.rendu.compileAsync(j.scene, j.camera).catch(() => {}); for (let i = 0; i < 8; i++) { const p = ici(); if (Math.abs(p - n.p) > 0.01) n.sauter(p); j.image_(performance.now()); j.lumiere.rebondir(j.rendu, 36); await new Promise((r) => setTimeout(r, 0)); }
  jeu = j; nuit = n; p0 = ou(); pas(1); corps.classList.add("vivant"); $("son").hidden = false;
  // la machine ne suit pas quand même ? on finit la nuit en images
  if (!essai) setTimeout(() => { if (jeu && document.visibilityState === "visible" && jeu.ips < 21) { jeu.arrete = true; jeu.sons.couper(true); jeu = nuit = null; format = null; enImages(); corps.classList.remove("vivant"); $("son").hidden = true; suivre(); } }, 9000);
}
async function charger() {
  ranger(); if (petit.addEventListener) petit.addEventListener("change", ranger); enImages(); p0 = ou();
  addEventListener("scroll", suivre, { passive: true }); addEventListener("resize", () => { vuP = -1; if (!nuit) enImages(); suivre(); });
  addEventListener("pointermove", (e) => { if (nuit && e.pointerType === "mouse") { nuit.souris.x = e.clientX / innerWidth * 2 - 1; nuit.souris.y = e.clientY / innerHeight * 2 - 1; } }, { passive: true });
  const b = (t) => { requestAnimationFrame(b); if (jeu && nuit && !jeu.arrete && jeu.cadence.oui(t)) jeu.image_(t); afficher(); }; requestAnimationFrame(b); afficher(); if (!essai) { donnees(); setInterval(donnees, 60000); compte(); }
  // la première image d'abord ; le monde ensuite
  if (document.readyState !== "complete") await new Promise((r) => addEventListener("load", r, { once: true }));
  const q = await qualite(); if (q) try { await monter(q); } catch (e) { console.warn(e); jeu = nuit = null; } if (!nuit) corps.classList.add("sansmonde"); else if (!essai) donnees();
  if (essai) { window.JEU = jeu; window.NUIT = nuit; window.NOUVELLES = donnees; window.COMPTE = compte; } window.PRET = true;
}
void ETAPES; charger();
