// CE QUI BOUGE SUR LA GRANDE ÎLE : les ailes du moulin, qui prennent le vent et tombent si la tour casse ; les pavillons du fort et du phare.
import { THREE } from "./outils.js";

export function creerMoulin(jeu) {
  const M = jeu.lieux.moulin; if (!M) return null; const pied = new THREE.Group(), ailes = jeu.vie.forme("ailes"); pied.position.set(M.x, M.y, M.z); pied.rotation.y = M.a; jeu.scene.add(pied); ailes.removeFromParent(); pied.add(ailes); let vit = 0.5, tombe = null;
  const D = jeu.lieux.drapeau, pav = D ? jeu.vie.forme("pavillon", { c: "rouge", h: 3.4, L: 2.6, l: 1.5 }) : null; if (pav) { pav.position.set(D.x, D.y - 3.1, D.z); pav.rotation.y = -Math.atan2(jeu.vent.y, jeu.vent.x); }
  const api = {
    ailes, remettre() { tombe = null; ailes.visible = true; ailes.position.set(0, 0, 0); vit = 0.5; if (pav) pav.visible = true; },
    avancer(dt) {
      const c = jeu.camera.position; if (pav && jeu.lieux.mats?.vie === false) pav.visible = false; if (!ailes.visible) return; const casse = M.axe.vie === false || M.axe.g?.casse && M.axe.parti;
      if (casse && !tombe) { tombe = { v: 0, t: 0 }; jeu.bruit("bois", M, 1.4); }
      if (tombe) { tombe.t += dt; tombe.v += 12 * dt; ailes.position.y -= tombe.v * dt; ailes.position.z += dt * 1.6; vit *= 1 - dt * 0.8; if (M.y + ailes.position.y < jeu.carte.hauteur(M.x, M.z) + 2.6) { ailes.visible = false; const al = (a, b) => a + Math.random() * (b - a); for (let i = 0; i < 34; i++) { const a = al(0, 6.283), q = al(0.4, 5); jeu.debris.piece(0, M.x + Math.cos(a) * q, M.y + ailes.position.y + al(-1.5, 2.5), M.z + Math.sin(a) * q, [0, Math.sin(a), 0, Math.cos(a)], [al(0.3, 1.2), 0.03, 0.05], [7, al(0.6, 1), Math.random(), 0], [Math.cos(a) * al(1, 4), al(0, 4), Math.sin(a) * al(1, 4)], { mat: "bois" }); } jeu.combat.poussiere(M.x, jeu.carte.hauteur(M.x, M.z) + 0.4, M.z, 10, 3); jeu.combat.secouer(M.x, M.y, M.z, 0.4, 60); jeu.bruit("bois", M, 1.8); } }
      else vit += (0.42 + jeu.orage * 1.9 - vit) * Math.min(1, dt * 0.4);
      if (Math.hypot(c.x - M.x, c.z - M.z) < 420) ailes.rotation.z -= vit * dt;
    },
  };
  return api;
}
