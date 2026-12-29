// BARHAW EN GRAND : les lettres géantes de la commu (outils/blender/barhaw_lettres_v1.py), posées dans la mer devant l'île et
// éclairées par le monde du jeu : leurs néons et leurs ampoules, eux, brillent tout seuls.
import { THREE } from "./outils.js";
import { lireModele, lireImage } from "../monde-modeles.js";

const NEONS = [0xff6fae, 0xff4f94, 0xff2f6e, 0xf52fae, 0xa63dff, 0x6a4dff], TOILES = { fanion_rose: 0xff4f9a, fanion_or: 0xffc23d, fanion_violet: 0x9b4dff, fanion_turquoise: 0x2fd3c4, fanion_creme: 0xfff1d6, or: 0xffd36b, rose: 0xff4f9a, drapeau: 0xff4f9a };

export async function creerLettres(jeu, { x = 0, y = 0, z = 152, echelle = 2, aniso = 8, racine = "/" } = {}) {
  const adresse = `${racine}modeles/grandline/monde-lettres`, [{ racine: R, atlas }, nuit] = await Promise.all([lireModele(`${adresse}.glb`, { anisotropie: aniso }), lireImage(`${adresse}-nuit.webp`, { srgb: false, anisotropie: aniso })]), L = jeu.lumiere;
  const mur = L.habiller(new THREE.MeshStandardMaterial({ map: atlas, roughness: 0.72, emissive: 0xffffff, emissiveMap: nuit, emissiveIntensity: 1 })), vus = {}, uni = (n) => (vus[n] ||= L.habiller(new THREE.MeshStandardMaterial({ color: TOILES[n] || 0xc9a66b, roughness: 0.8, side: THREE.DoubleSide })));
  const seule = () => new THREE.MeshBasicMaterial({ toneMapped: false }), neons = NEONS.map(seule), ampoules = seule(), vitres = seule();
  R.traverse((m) => { if (!m.isMesh) return; const n = m.userData.matiere; if (n === "ecume" || n === "ombre_eau") { m.visible = false; return; } if (!m.geometry.attributes.normal) m.geometry.computeVertexNormals(); m.receiveShadow = true; m.material = n.startsWith("atlas") ? mur : n.startsWith("neon_") ? neons[Number(n[5])] : n === "lumiere" ? ampoules : n === "vitre" ? vitres : uni(n); m.castShadow = !m.material.isMeshBasicMaterial; });
  const groupe = new THREE.Group(); groupe.add(R); groupe.scale.setScalar(echelle); groupe.position.set(x, y, z); jeu.scene.add(groupe);
  // la lumière qu'elles jettent autour d'elles
  const lampes = [[-26, 7, 7, [1, 0.25, 0.55]], [-10, 7, 9, [1, 0.16, 0.45]], [6, 7, 9, [0.9, 0.2, 0.8]], [24, 7, 7, [0.45, 0.3, 1]]].map(([a, b, c, t]) => ({ x: x + a, y: y + b, z: z + c, c: t, r: 2.5 }));
  let force = 1; const co = new THREE.Color(), etat = NEONS.map(() => ({ k: 1, t: 0 }));
  return { groupe, lampes,
    // de jour comme de nuit : neon, ampoule et nuit suivent la lumière du moment
    regler({ neon = 8, ampoule = 22, nuit: n = 1 }) { force = neon; ampoules.color.setRGB(1, 0.66, 0.30).multiplyScalar(ampoule); vitres.color.setRGB(1, 0.55, 0.2).multiplyScalar(ampoule * 0.2); mur.emissiveIntensity = n; },
    // un vieux néon grésille de temps en temps
    avancer(dt, t) { neons.forEach((m, i) => { const e = etat[i]; e.t -= dt; if (e.t <= 0) { const casse = i === 2 && Math.random() < 0.16; e.vise = casse ? 0.15 + Math.random() * 0.4 : 1; e.t = casse ? 0.05 + Math.random() * 0.09 : 0.08 + Math.random() * 1.6; } e.k += ((e.vise ?? 1) - e.k) * Math.min(1, dt * 40); m.color.copy(co.set(NEONS[i])).multiplyScalar(force * e.k * (0.97 + 0.03 * Math.sin(t * 50 + i))); }); },
  };
}
