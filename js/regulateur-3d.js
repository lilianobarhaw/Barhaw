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
