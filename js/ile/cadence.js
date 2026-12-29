// LA CADENCE : des images à intervalles réguliers. L'écran en demande une toutes les P millisecondes (120 fois par seconde sur un écran 120 Hz).
// On ajuste la finesse pour tenir ce rythme ; si c'est trop demander, on montre une image sur deux, toujours au même pas, plutôt que des images
// pressées puis en retard : c'est la régularité que l'œil trouve fluide.
export function creerCadence() {
  const D = []; let der = 0, P = 16.7, k = 1, fait = 0, n = 0, doute = 0, debuts = 0; const FIXE = 0.25; // la part du dessin qui ne dépend pas de la finesse (ombres, mer, rebonds)
  return {
    get periode() { return P; }, get pas() { return k; },
    // à chaque appel de l'écran : faut-il dessiner cette fois-ci ?
    oui(t) { const d = t - der; der = t; if (d > 2 && d < 60) { D.push(d); if (D.length > 90) D.shift(); if (D.length >= 30 && ++n % 30 === 0) P = Math.min(16.9, D.slice().sort((a, b) => a - b)[D.length >> 2]); } if (t - fait < (k - 0.5) * P) return false; fait = t; return true; }, // une image en retard n'en retarde pas une deuxième
    // g : ce que coûte une image à la carte graphique, c : au processeur ; e : la finesse d'à présent, max : la plus belle, haut : la hauteur de l'écran en points
    regler(g, c, e, max, haut) {
      const passable = Math.min(0.90 * max, Math.max(0.78 * max, 1120 / haut)), pour = (q) => { const b = q * P * 0.86; return c > b * 1.08 ? 0 : Math.min(max, e * Math.sqrt(Math.max(0, (b / g - FIXE) / (1 - FIXE)))); }, sur = (q, s) => pour(q) >= s * (q < k ? 1.05 : q === k ? 0.94 : 1);
      // une image nette d'abord : la finesse ne descend pas trop, même si l'on montre un peu moins d'images (60 par seconde au moins) ; en dernier recours, les deux
      const q60 = Math.max(1, Math.floor(17.5 / P)); let q = 1; while (q < q60 && !sur(q, passable)) q++; while (!sur(q, 0.5 * max) && (q + 1) * P < 35) q++;
      // on ne change de pas que si cela se confirme : une grosse explosion ne compte pas
      if (q !== k) { if (++doute >= 2 || ++debuts < 4) { k = q; doute = 0; } } else doute = 0; return Math.max(0.5 * max, pour(k) || e);
    },
  };
}
