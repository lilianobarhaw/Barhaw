// L'AIGUILLAGE. L'accueil est à « / » : une nuit sur l'île. Tout le reste du site (les events, GRAND LINE, les jeux, ton compte…) vit à « /site ».
// Les anciens liens restent bons : « /#grandline » (le bot, les messages du Discord, les descriptions des vidéos), « /?page=longue », et l'appli
// installée sur un téléphone, qui s'ouvre sur « / ». Ce petit fichier les emmène au bon endroit avant que la page se dessine, sans rien laisser
// dans l'historique. Il est écrit à l'ancienne exprès : il doit marcher sur tous les téléphones.
(function () {
  var NUIT = /^#?(large|phare|feu|fond|tempete|aube|jour|lieux|accueil)?$/, SITE = /[?&](page|3d|heure|n5|appli|connexion|liaison)(=|&|$)/;
  function aller() {
    var appli = navigator.standalone === true || !!(window.matchMedia && matchMedia("(display-mode: standalone)").matches), ici = NUIT.test(location.hash);
    if (ici && !appli && !SITE.test(location.search)) return;
    document.documentElement.style.visibility = "hidden";
    if (location.hash === "#battle") return location.replace("/ile"); // l'ancienne bataille du chat : le vrai jeu la remplace
    location.replace("/site" + location.search + (ici ? "" : location.hash));
  }
  aller();
  window.addEventListener("hashchange", aller);
  // revenu en arrière sur une page gardée par le navigateur : elle se montre à nouveau
  window.addEventListener("pageshow", function (e) { if (e.persisted) document.documentElement.style.visibility = ""; });
})();
