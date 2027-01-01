// L'AIGUILLAGE. L'accueil est à « / » ; chaque partie du site a sa propre adresse (/faille, /grandline, /live…). Les anciens liens restent bons :
// « /#grandline » (le bot, les messages du Discord, les descriptions des vidéos) mène à /grandline, et ainsi de suite. Ce petit fichier les emmène
// au bon endroit avant que la page se dessine, sans rien laisser dans l'historique. Il est écrit à l'ancienne exprès : il doit marcher partout.
(function () {
  var A = { grandline: "/grandline", guerre: "/guerre", creatures: "/creatures", fruits: "/fruits", "boss-live": "/boss", chasse: "/chasse", pirate: "/pirate", chopper: "/chopper", jeux: "/jeux", evenements: "/programme", "barhaw-show": "/barhaw-show", bahriot: "/bahriot", tournoi: "/tournoi", chaine: "/live", youtube: "/live#videos", potes: "/discord#potes", discord: "/discord", faille: "/faille", "faille-moi": "/faille#moi-faille", valorant: "/spike", "va-moi": "/spike#moi-spike", battle: "/ile", mer: "/grandline", "la-traversee": "/grandline#la-traversee" };
  function aller() {
    var h = location.hash.slice(1), v = A[h] || (/^grandline-/.test(h) ? "/grandline#" + h : ""); if (!v) return;
    document.documentElement.style.visibility = "hidden"; var d = v.split("#"); location.replace(d[0] + location.search + (d[1] ? "#" + d[1] : ""));
  }
  aller(); window.addEventListener("hashchange", aller);
  // revenu en arrière sur une page gardée par le navigateur : elle se montre à nouveau
  window.addEventListener("pageshow", function (e) { if (e.persisted) document.documentElement.style.visibility = ""; });
  // la petite ouverture (la scène qui se coupe en cases) ne se joue qu'une fois par visite
  try { if (sessionStorage.getItem("barhaw-vu")) document.documentElement.className += " deja"; sessionStorage.setItem("barhaw-vu", "1"); } catch (e) {}
})();
