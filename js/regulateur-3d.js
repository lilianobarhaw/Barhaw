// Le filet des scènes 3D de la page (le boss du live, les créatures, la Guerre des commus) : si l'appareil n'arrive plus
// à suivre (moins de ~22 images par seconde en moyenne, pendant plusieurs secondes), la scène dessine moins de pixels,
// par pas de 0,25, jamais sous 0,75 ; quand l'appareil suit de nouveau largement (plus de ~45 images par seconde
// pendant 15 s), elle remonte, sans jamais dépasser sa résolution de départ. Sur un appareil qui suit, rien ne change.
// C'est la même idée que la carte GRAND LINE (grandline-3d.js). Les pages de tournage (film-attaques) ne s'en servent pas.
//
//   const regul = creerRegulateur(rendu, () => rendu.setSize(largeur, hauteur, false));
//   … à chaque image dessinée : regul.image(t)  (t : l'heure donnée par requestAnimationFrame)

export function creerRegulateur(rendu, retailler, { plancher = 0.75 } = {}) {
  const depart = rendu.getPixelRatio();
  let dernier = 0, images = 0, lenteur = 1 / 60, prochain = 0, aiseDepuis = 0;
  function regler(r, t) {
    rendu.setPixelRatio(r);
    try { retailler(); } catch {}
    prochain = t + 3000;
    lenteur = 1 / 40;
    aiseDepuis = 0;
    images = 0;
  }
  return {
    image(t) {
      const e = dernier ? (t - dernier) / 1000 : 0;
      dernier = t;
      if (!(e > 0) || e > 1) { images = 0; return; } // (une reprise après une pause : on ne compte pas)
      // (une image très longue, une texture qui arrive, ne compte pas plus qu'une image à 10 par seconde)
      lenteur = lenteur * 0.95 + Math.min(e, 0.1) * 0.05;
      if (++images < 30 || t < prochain) return;
      const r = rendu.getPixelRatio();
      if (lenteur > 0.045 && r > plancher) regler(Math.max(plancher, r - 0.25), t);
      else if (lenteur < 0.022 && r < depart) {
        if (!aiseDepuis) aiseDepuis = t;
        else if (t - aiseDepuis > 15000) regler(Math.min(depart, r + 0.25), t);
      } else aiseDepuis = 0;
    },
  };
}

// La cadence des scènes animées : au plus ~60 images par seconde. Un écran rapide (120, 144, 240 Hz) appelle la boucle
// 2 à 4 fois plus souvent, et chaque scène 3D se redessinait à chaque fois : autant de temps pris au navigateur pendant
// qu'on fait défiler la page, pour une différence qu'on ne voit pas sur une scène qui flotte. Sur un écran à 60 Hz,
// toutes les images sont dessinées, comme avant. Les jeux (où le doigt compte) ne s'en servent pas.
//
//   const cadence = creerCadence();
//   function boucle(t) { raf = requestAnimationFrame(boucle); if (!cadence(t)) return; … dessiner … }
//
// La marge (4 ms) : les images n'arrivent jamais pile à l'heure. À 240 Hz, une sur quatre est dessinée (60 par seconde),
// à 120 Hz une sur deux, à 144 Hz une sur deux (72 par seconde).
export function creerCadence(ips = 60) {
  const pas = 1000 / ips - 4;
  let dernier = -Infinity;
  return (t) => {
    if (t - dernier < pas && t >= dernier) return false;
    dernier = t;
    return true;
  };
}

// Les programmes de la carte graphique (les « shaders ») d'une scène, préparés tout de suite et en tâche de fond
// (KHR_parallel_shader_compile) : sinon le navigateur les fabrique au premier dessin, d'un bloc, et la page se fige
// un instant (surtout sous Windows). À appeler quand la scène est posée, avant qu'elle n'arrive à l'écran.
// cible : la scène où les objets iront (pour préparer un objet AVANT de l'y ajouter). La promesse se tient quand c'est
// prêt, ou au bout de « delai » ms (un navigateur qui ne sait pas faire : tout de suite), et jamais en erreur.
export function preparer3D(rendu, objet, camera, { cible = null, delai = 1500 } = {}) {
  return new Promise((ok) => {
    let fini = false;
    const fin = () => { if (!fini) { fini = true; ok(); } };
    try {
      const p = typeof rendu.compileAsync === "function" ? rendu.compileAsync(objet, camera, cible) : null;
      if (p && typeof p.then === "function") { p.then(fin, fin); setTimeout(fin, delai); } else fin();
    } catch { fin(); }
  });
}
