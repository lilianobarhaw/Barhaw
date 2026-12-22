// La VF 1.0 (22 décembre 2026 à 21 h 30, heure de Paris), dès le tout premier affichage :
// sans ce petit fichier, la page montrerait l'ancien accueil une fraction de seconde, le temps que site.js arrive.
// La VF, c'est un monde (js/lieux.js) : la classe « monde » cache tout de suite la longue page, et l'image de l'arrivée en mer
// commence à charger. Avec une ancre dans l'adresse (#faille…), on arrive directement dans une île.
// site.js reprend la main ensuite (il peut encore ouvrir ou fermer la VF selon le bot, ou remettre la longue page).
(function () {
  try {
    // (l'adresse d'essai d'une branche, sur Vercel, montre déjà la VF : barhaw-git-vf-….vercel.app)
    if (Date.now() < Date.parse("2026-12-22T20:30:00Z") && !/^barhaw-git-vf-[a-z0-9-]+\.vercel\.app$/.test(location.hostname)) return;
    var h = document.documentElement;
    h.classList.add("v4");
    var choix = "";
    try { choix = (/[?&]page=(longue|monde)/.exec(location.search) || [])[1] || localStorage.getItem("barhaw-page") || ""; } catch (e) {}
    if (choix === "longue") return;
    h.classList.add("monde");
    if (location.hash.length > 1 && !/^#(accueil|contenu|monde)$/.test(location.hash)) h.classList.add("monde-dedans");
    // le ciel de la mer suit celui de Paris : de jour, l'image de l'arrivée est celle du jour (la hauteur du soleil, à un degré près)
    var R = Math.PI / 180, j = Date.now() / 864e5 - 10957.5, g = (357.529 + 0.98560028 * j) * R, q = 280.459 + 0.98564736 * j, L = (q + 1.915 * Math.sin(g)) * R;
    var d = Math.asin(0.3978 * Math.sin(L)), H = (((280.46062 + 360.98564737 * j + 2.35) % 360) * R) - Math.atan2(0.9175 * Math.sin(L), Math.cos(L));
    var jour = Math.asin(0.7531 * Math.sin(d) + 0.6579 * Math.cos(d) * Math.cos(H)) / R > 4;
    if (jour) h.classList.add("monde-jour");
    var l = document.createElement("link");
    l.rel = "preload";
    l.as = "image";
    l.href = "/img/monde/arrivee-" + (jour ? "jour-" : "") + (innerWidth / innerHeight < 0.85 ? "p" : "l") + ".webp";
    l.setAttribute("fetchpriority", "high");
    document.head.appendChild(l);
  } catch (e) {}
})();
