// LA GRANDE PAGE, dès le premier affichage : quelle partie montrer, d'après l'adresse (/grandline, /guerre, /jeux…) ou un ancien lien (/site#grandline).
// Écrit à l'ancienne exprès : il passe avant tout le reste et doit marcher partout. La suite est dans js/places.js.
(function () {
  var A = { "/grandline": "grandline", "/guerre": "guerre", "/creatures": "creatures", "/fruits": "fruits", "/boss": "boss-live", "/chasse": "chasse", "/pirate": "pirate", "/chopper": "chopper", "/jeux": "jeux", "/programme": "evenements", "/barhaw-show": "barhaw-show", "/bahriot": "bahriot", "/tournoi": "tournoi" };
  var AILLEURS = { accueil: "/", contenu: "", monde: "/", chaine: "/live", youtube: "/live#videos", potes: "/discord#potes", discord: "/discord", faille: "/faille", "faille-moi": "/faille#moi-faille", valorant: "/spike", "va-moi": "/spike#moi-spike", battle: "/ile", mer: "/grandline", cartes: "/", "jeu-live": "/jeu-live", manga: "/manga" };
  var h = document.documentElement, ici = location.hash.slice(1), p = A[location.pathname.replace(/\/$/, "")] || "";
  try { ici = decodeURIComponent(ici); } catch (e) {}
  if (!p) { // « /site » et ses ancres : l'ancienne adresse de tout le site
    if (AILLEURS[ici]) { h.style.visibility = "hidden"; location.replace(AILLEURS[ici].replace(/(#|$)/, location.search + "$1")); return; }
    for (var k in A) if (A[k] === ici) p = ici;
    if (!p && /^(grandline-|la-traversee)/.test(ici)) p = "grandline";
    if (!p && !ici) { h.style.visibility = "hidden"; location.replace("/" + location.search); return; }
  }
  h.classList.add("v4", "monde", "monde-dedans", "places"); h.setAttribute("data-partie", p || "grandline");
})();
// les vieux iPhone ne connaissent pas encore .at()
if (!Array.prototype.at) Object.defineProperty(Array.prototype, "at", { value: function (n) { n = Math.trunc(n) || 0; return this[n < 0 ? this.length + n : n]; }, writable: true, configurable: true });
