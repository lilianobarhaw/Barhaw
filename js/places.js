// LA GRANDE PAGE (site.html) : GRAND LINE, la guerre, le bestiaire, les fruits, le boss, les primes, ton pirate, Chopper, les mini-jeux, le programme…
// Une seule page, plusieurs adresses : on passe d'une partie à l'autre sans rien recharger. site.js remplit les parties ; ici, on choisit celle qu'on voit,
// on tient les onglets du lieu, l'adresse, le titre, et l'on envoie vers les pages à part (La Faille, le Discord, le live…).
import { barre, poserCompte, montrerOnglet } from "./commun.js";
export const PARTIES = {
  grandline: ["/grandline", "grandline", "La carte", "GRAND LINE"], guerre: ["/guerre", "grandline", "La guerre", "La guerre des commus"], creatures: ["/creatures", "grandline", "Le bestiaire", "Les créatures de GRAND LINE"], fruits: ["/fruits", "grandline", "Les fruits", "Les fruits du démon"],
  "boss-live": ["/boss", "grandline", "Le boss", "Le boss du live"], chasse: ["/chasse", "grandline", "Les primes", "Les avis de recherche"], pirate: ["/pirate", "grandline", "Mon pirate", "Crée ton pirate"],
  chopper: ["/chopper", "discord", "Chopper", "Chopper"], jeux: ["/jeux", "ile", "Les mini-jeux", "Les mini-jeux"],
  evenements: ["/programme", "live", "Le programme", "Le programme"], "barhaw-show": ["/barhaw-show", "live", "Barhaw Show", "Le Barhaw Show"], bahriot: ["/bahriot", "live", "Semaine Bahriot", "La Semaine Bahriot"], tournoi: ["/tournoi", "live", "Le tournoi", "TOURNOI BARHAW"],
};
// les onglets de chaque lieu : ceux d'ici et ceux qui ont leur propre page
const LIEUX = { discord: [["/discord", "Le serveur"], "chopper"], ile: [["/ile", "L’Île sans retour"], "jeux"], live: [["/live", "La chaîne"], "evenements", "barhaw-show", "bahriot", "tournoi", ["/jeu-live", "Jeux pour streameurs"]], grandline: ["grandline", "guerre", "creatures", "fruits", "boss-live", "chasse", "pirate"] };
const AILLEURS = { accueil: "/", chaine: "/live", youtube: "/live#videos", potes: "/discord#potes", discord: "/discord", faille: "/faille", "faille-moi": "/faille#moi-faille", valorant: "/spike", "va-moi": "/spike#moi-spike", battle: "/ile", mer: "/grandline" };
const html = document.documentElement, $ = (i) => document.getElementById(i), menu = (id) => document.querySelector(`#nav a[data-lien="${id}"]`);
const ouverte = (id) => Boolean($(id)) && !$(id).hidden && !(menu(id)?.hidden ?? false);
const deChemin = (c) => Object.keys(PARTIES).find((id) => PARTIES[id][0] === c.replace(/\/$/, ""));
function deHash(h) { let i = h.slice(1); try { i = decodeURIComponent(i); } catch {} if (PARTIES[i]) return i; if (/^(grandline-|la-traversee)/.test(i)) return "grandline"; return i ? $(i)?.closest("main > section")?.id || "" : ""; }

export function creerLieux({ reduit, compte }) {
  let ici = "", ouvert = false; const main = $("contenu"), onglets = document.createElement("nav"); onglets.className = "sous-pages";
  function rendreOnglets() {
    const lieu = PARTIES[ici]?.[1]; if (!lieu) return;
    const l = LIEUX[lieu].filter((x) => Array.isArray(x) || ouverte(x) || x === ici).map((x) => (Array.isArray(x) ? [x[0], x[1], ""] : [PARTIES[x][0], PARTIES[x][2], x]));
    const signe = ici + l.map((x) => x[0]).join(); if (onglets.dataset.signe === signe) return; onglets.dataset.signe = signe; onglets.setAttribute("aria-label", "Les pages d’ici");
    onglets.replaceChildren(...l.map(([href, nom, id]) => { const a = document.createElement("a"); a.href = href; a.textContent = nom; if (id === ici) a.setAttribute("aria-current", "page"); return a; }));
  }
  function montrer(id) {
    if (!PARTIES[id] || !$(id)) id = "grandline"; ici = id; const [, lieu, , titre] = PARTIES[id];
    html.dataset.partie = id; html.dataset.place = lieu; document.title = `${titre}, Barhaw`;
    for (const s of main.children) if (s.matches("section")) s.classList.toggle("lieu-ici", s.id === id);
    for (const a of document.querySelectorAll("#lieux a")) if (a.getAttribute("href") === `/${lieu}`) a.setAttribute("aria-current", a.getAttribute("href") === PARTIES[id][0] ? "page" : "true"); else a.removeAttribute("aria-current");
    rendreOnglets(); ($(id).querySelector(".entete-section") || $(id)).append(onglets); montrerOnglet(onglets);
    requestAnimationFrame(() => setTimeout(() => dispatchEvent(new Event("resize")))); // les scènes 3D de la partie prennent leur taille
  }
  // aller à une partie, sans recharger la page
  function entrer(id, { ajouter = true, ancre = "" } = {}) {
    if (!PARTIES[id]) { if (AILLEURS[id]) location.href = AILLEURS[id]; return; }
    const change = id !== ici; if (ajouter && (change || ancre)) history.pushState(null, "", PARTIES[id][0] + (ancre ? `#${ancre}` : ""));
    const faire = () => { if (change) { montrer(id); scrollTo({ top: 0, behavior: "instant" }); } if (ancre) $(ancre)?.scrollIntoView({ block: "start", behavior: change || reduit.matches ? "instant" : "smooth" }); };
    if (change && document.startViewTransition && !reduit.matches) document.startViewTransition(faire); else faire();
    if (change && ajouter) { const t = $(id).querySelector("h2"); if (t) { t.tabIndex = -1; t.focus({ preventScroll: true }); } }
  }
  function ouvrir() {
    if (ouvert) return; ouvert = true; html.classList.add("monde", "monde-dedans", "places"); barre();
    montrer(html.dataset.partie || deChemin(location.pathname) || deHash(location.hash) || "grandline");
    if (!deChemin(location.pathname)) history.replaceState(null, "", PARTIES[ici][0] + location.search + (location.hash.slice(1) === ici ? "" : location.hash)); // l'ancien lien prend sa nouvelle adresse
    document.addEventListener("click", (e) => {
      if (e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = e.target.closest?.("a[href]"); if (!a || a.target === "_blank") return; const h = a.getAttribute("href");
      if (h[0] === "#") { const i = h.slice(1); if (PARTIES[i]) { e.preventDefault(); entrer(i); } else if (AILLEURS[i]) { e.preventDefault(); location.href = AILLEURS[i]; } else { const p = deHash(h); if (p && p !== ici) { e.preventDefault(); entrer(p, { ancre: $(i) ? i : "" }); } } return; }
      const u = new URL(a.href, location.href); if (u.origin !== location.origin) return; const p = deChemin(u.pathname); if (p) { e.preventDefault(); html.classList.remove("menu-ouvert"); entrer(p, { ancre: u.hash.slice(1) }); }
    });
    addEventListener("popstate", () => { const p = deChemin(location.pathname) || deHash(location.hash); if (p) entrer(p, { ajouter: false, ancre: location.hash.slice(1) }); });
    { let prevu = 0; new MutationObserver(() => { prevu ||= requestAnimationFrame(() => { prevu = 0; rendreOnglets(); }); }).observe($("nav"), { subtree: true, attributes: true, attributeFilter: ["hidden"] }); }
  }
  return { ouvrir, fermer() {}, maj() { rendreOnglets(); if (compte()) poserCompte(compte()); if (ici === "tournoi" && $(ici).hidden) { entrer("evenements", { ajouter: false }); history.replaceState(null, "", "/programme"); } }, get ouvert() { return ouvert; }, enMer: false, sons: [], monde: null, entrer, voguer() {} };
}
