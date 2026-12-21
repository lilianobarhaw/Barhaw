// La VF 1.0 (22 décembre 2026 à 21 h 30, heure de Paris), dès le tout premier affichage :
// sans ce petit fichier, la page montrerait l'ancien accueil une fraction de seconde, le temps que site.js arrive.
// La VF, c'est un monde (js/lieux.js) : la classe « monde » cache tout de suite la longue page, et l'image de l'arrivée en mer
// commence à charger. Avec une ancre dans l'adresse (#faille…), on arrive directement dans une île.
// site.js reprend la main ensuite (il peut encore ouvrir ou fermer la VF selon le bot, ou remettre la longue page).
(function () {
  try {
    if (Date.now() < Date.parse("2026-12-22T20:30:00Z")) return;
    var h = document.documentElement;
    h.classList.add("v4");
    var choix = "";
    try { choix = (/[?&]page=(longue|monde)/.exec(location.search) || [])[1] || localStorage.getItem("barhaw-page") || ""; } catch (e) {}
    if (choix === "longue") return;
    h.classList.add("monde");
    if (location.hash.length > 1 && !/^#(accueil|contenu|monde)$/.test(location.hash)) h.classList.add("monde-dedans");
    var l = document.createElement("link");
    l.rel = "preload";
    l.as = "image";
    l.href = innerWidth / innerHeight < 0.85 ? "/img/monde/arrivee-p.webp" : "/img/monde/arrivee-l.webp";
    l.setAttribute("fetchpriority", "high");
    document.head.appendChild(l);
  } catch (e) {}
})();
