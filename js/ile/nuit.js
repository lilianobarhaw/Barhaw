// UNE NUIT SUR L'ÎLE : l'accueil du site. La page qui défile fait passer la nuit : on arrive au soleil couchant, on repart au matin.
// Ici : les étapes, le chemin de la caméra, l'heure qu'il est, et ce qui vit à chaque endroit.
import { THREE, borne, lisse, mix } from "./outils.js";
import { creerLettres } from "./lettres.js"; import { creerLanternes } from "./lanternes.js"; import { creerVeillee } from "./veillee.js"; import { creerMeduses } from "./meduses.js"; import { creerTentacules } from "./tentacules.js"; import { creerRecif } from "./recif.js";
import { Combattant } from "./combat.js"; import { pirateAuHasard } from "../pirate-code.js";

const PI = Math.PI, al = (a, b) => a + Math.random() * (b - a);
// ================================================================ l'heure : où est l'astre, ce qu'il donne, et ce qui brille
const BASE = { haut: 0.5, azim: 0.8, nuages: -0.2, amb: 1, vent: 5, brume: 0.0014, expo: 0.27, ciel: [1.25, 1.75, 2.4], astre: [1, 1, 1], etoiles: 0, lune: 0, tourne: 0, nuit: 0, halo: 0.045, lampes: 0, lueur: 1, phare: 0, orage: 0.06, eau: 1, clair: 1, eclair: 1, neon: 8, ampoule: 22, mur: 1, volantes: 0 };
const h = (o) => ({ ...BASE, ...o });
const COUCHER = h({ haut: 0.085, azim: PI + 0.42, nuages: -0.03, amb: 1.15, vent: 5, expo: 0.25, ciel: [0.62, 0.55, 0.80], lampes: 0.6, lueur: 0.7 });
const CREPUSCULE = h({ haut: -0.028, azim: PI + 0.55, nuages: -0.10, amb: 9, vent: 3.5, brume: 0.0018, expo: 0.195, ciel: [0.18, 0.19, 0.34], astre: [0.75, 1.0, 2.1], etoiles: 0.4, tourne: 0.2, nuit: 0.3, halo: 0.07, lampes: 1, lueur: 0.26, phare: 0.24, neon: 7, ampoule: 16, mur: 0.8 });
const NOIRE = { nuages: -0.34, vent: 3, brume: 0.0011, etoiles: 0.55, nuit: 1, halo: 0.085, lampes: 1, lueur: 0.09, phare: 0.07, neon: 5, ampoule: 10, mur: 0.45 };
const SANS_LUNE = [h({ ...NOIRE, haut: -0.10, azim: PI + 0.62, amb: 2, expo: 0.10, ciel: [0.02, 0.03, 0.07], astre: [0.02, 0.03, 0.07], tourne: 0.35 }), h({ ...NOIRE, haut: 0.10, azim: 0.95, amb: 2, expo: 0.10, ciel: [0.02, 0.03, 0.07], astre: [0.0004, 0.0006, 0.001], tourne: 0.36, lune: 0.017 })];
const LUNE = h({ ...NOIRE, haut: 0.23, azim: 0.66, amb: 1.6, expo: 0.115, ciel: [0.030, 0.052, 0.105], astre: [0.050, 0.070, 0.115], tourne: 0.6, lune: 0.019, volantes: 1 });
const MINUIT = h({ ...NOIRE, haut: 1.0, azim: 0.3, amb: 1.6, expo: 0.13, ciel: [0.05, 0.085, 0.16], astre: [0.075, 0.10, 0.15], tourne: 1.0, lune: 0.017, volantes: 0.6, nuit: 0.2, clair: 0.30, eau: 1.25 });
const TEMPETE = h({ haut: 0.42, azim: 2.5, nuages: 0.55, amb: 2.6, vent: 14.5, brume: 0.0042, expo: 0.125, ciel: [0.040, 0.055, 0.085], astre: [0.055, 0.07, 0.10], nuit: 0.9, halo: 0.08, lampes: 1, lueur: 0.10, phare: 0.10, orage: 0.97, eclair: 0.09, tourne: 1.5, neon: 4, ampoule: 8, mur: 0.4 });
const FIN_NUIT = [h({ ...NOIRE, haut: 0.10, azim: 3.6, nuages: 0.1, amb: 2, expo: 0.10, ciel: [0.02, 0.03, 0.06], astre: [0.0004, 0.0006, 0.001], tourne: 1.9, vent: 8, orage: 0.4 }), h({ ...NOIRE, haut: -0.08, azim: 1.90, nuages: -0.02, amb: 2, expo: 0.12, ciel: [0.05, 0.06, 0.11], astre: [0.06, 0.08, 0.14], tourne: 1.92, vent: 6, etoiles: 0.3 })];
const AUBE = h({ haut: 0.095, azim: 1.99, nuages: -0.12, amb: 1.4, vent: 4.5, brume: 0.0030, expo: 0.27, ciel: [0.85, 0.80, 0.95], lampes: 0.4, lueur: 0.9 });
const JOUR = h({ haut: 0.9, azim: 0.9, nuages: -0.55, amb: 1.1, brume: 0.0004, expo: 0.30, neon: 3, ampoule: 14, mur: 0.2 });
const HEURES = [[0, COUCHER], [1, CREPUSCULE], [1.40, SANS_LUNE[0]], [1.401, SANS_LUNE[1]], [2, LUNE], [3, MINUIT], [4, TEMPETE], [4.45, FIN_NUIT[0]], [4.451, FIN_NUIT[1]], [5, AUBE], [6, JOUR]];
const CLES = Object.keys(BASE);
export function heureA(p, o = {}) { let i = 1; while (i < HEURES.length - 1 && HEURES[i][0] < p) i++; const [a, A] = HEURES[i - 1], [b, B] = HEURES[i], k = borne((p - a) / (b - a)); for (const c of CLES) o[c] = Array.isArray(A[c]) ? A[c].map((v, j) => mix(v, B[c][j], k)) : mix(A[c], B[c], k); return o; }

// ================================================================ le chemin : une étape par endroit, et par où passer entre deux
const CH = [
  { id: "large", heure: 19.2, o: [-3, 4.4, 266], c: [3, 14.5, 150], f: 40, haut: { c: [1, 4, 150], f: 70 }, via: [{ o: [26, 12, 214], c: [40, 20, 60] }, { o: [104, 27, 128], c: [100, 30, 12] }] },
  { id: "phare", heure: 20.75, o: [146, 26, 62], c: [77.3, 33, 10.2], f: 46, haut: { c: [90, 31, -16], f: 62 }, via: [{ o: [128, 15, 98], c: [62, 8, 96] }, { o: [72, 7, 100], c: [52, 4, 116] }] },
  { id: "feu", heure: 22.2, o: [43.5, 4.3, 100.5], c: [59.7, 5.3, 113.4], f: 46, haut: { c: [57.6, 1.3, 115.6], f: 66 }, via: [{ o: [48, 3.2, 124], c: [34, 0.5, 150] }, { o: [26, -2.7, 149], c: [-2, -5, 142] }] },
  { id: "fond", heure: 24, o: [-9, -4.5, 143], c: [-23.6, -6.1, 130.6], f: 54, haut: { c: [-16.6, -7.6, 133.4], f: 72 }, via: [{ o: [-4, -4, 172], c: [-10, -2, 220] }, { o: [6, 5, 250], c: [-20, 8, 300] }] },
  { id: "tempete", heure: 27.1, o: [6, 8.5, 336], c: [-39.3, 15.5, 306.6], f: 50, haut: { o: [6, 13.5, 336], c: [-34, 9, 300], f: 64 }, via: [{ o: [40, 24, 250], c: [60, 10, 110] }, { o: [44, 9, 150], c: [86, 6, 92] }] },
  { id: "aube", heure: 30.1, o: [46, 4.4, 113], c: [95, 7.2, 86], f: 46, haut: { c: [88, 5.5, 90], f: 64 }, via: [{ o: [30, 70, 140], c: [40, 0, 60] }, { o: [10, 240, 110], c: [0, 0, 20] }] },
  { id: "jour", heure: 32.5, o: [0, 420, 60], c: [0, 0, 6], f: 46, haut: { o: [0, 420, 158], c: [0, 0, 104], f: 78 } },
];
export const ETAPES = CH.map(({ id, heure }) => ({ id, heure }));
// sur un écran tout en hauteur, le même endroit se cadre autrement (haut)
const V = (a) => new THREE.Vector3(...a), vols = (L) => L.slice(0, -1).map((e, i) => { const S = L[i + 1], O = [e, ...(e.via || []), S].map((x) => V(x.o)), C = [e, ...(e.via || []), S].map((x) => V(x.c)); return { O: new THREE.CatmullRomCurve3(O, false, "centripetal"), C: new THREE.CatmullRomCurve3(C, false, "centripetal"), f0: e.f, f1: S.f }; }), VOLS = [vols(CH), vols(CH.map((e) => ({ ...e, ...e.haut })))];
export function vueA(p, o, c, aspect = 1.78) { const i = Math.min(CH.length - 2, Math.max(0, Math.floor(p))), v = VOLS[aspect < 0.95 ? 1 : 0][i], u = borne(p - i); v.O.getPoint(u, o); v.C.getPoint(u, c); return mix(v.f0, v.f1, u); }
// de la page à la nuit : un palier à chaque étape, un vol entre deux
export function glisser(p) { const i = Math.floor(p), u = p - i, a = 0.13; return i + (u < a ? 0 : u > 1 - a ? 1 : lisse(a, 1 - a, u) * 0.72 + (u - a) / (1 - 2 * a) * 0.28); }

const VEILLEE = { x: 53, z: 111 }, NAVIRE = [[0, -34, 200, PI - 0.16], [0.6, -20, 206, PI - 0.5], [1, 90, 212, 1.2], [2, 104, 198, 0.95], [2.9, 104, 198, 0.95], [3.2, -34, 300, 2.35], [4.4, -34, 300, 2.35], [4.9, -120, 122, 0.5], [6, -120, 122, 0.5]];

export async function creerNuit(jeu, { reduit = false } = {}) {
  const { scene, camera, lumiere, combat: C, objets } = jeu, lettres = await creerLettres(jeu, { aniso: reduit ? 4 : 8 });
  const volantes = creerLanternes({ n: 320 }); volantes.u.uVol.value.set(95, 130, 34, 0); volantes.u.uDepart.value.set(80, 1, 160, 64); volantes.u.uTaille.value = 1.25; scene.add(volantes.maille);
  const veillee = creerVeillee(jeu, jeu.matieres, { ...VEILLEE, ouvert: Math.atan2(43.5 - VEILLEE.x, 100.5 - VEILLEE.z), combien: 7 });
  const OF = CH[3].o, recif = creerRecif(jeu, jeu.matieres, { combien: reduit ? 90 : 210, x0: -35, x1: -5, z0: 119, z1: 141, coffre: [-15.3, 134.6, 0.75] }), meduses = creerMeduses(lumiere, { n: reduit ? 14 : 30, centre: [-21, 129], etendue: [15, 12], fond: (x, z) => jeu.carte.hauteur(x, z), tailles: [0.38, 1.0], sauf: (o) => Math.hypot(o.x - OF[0], o.y - OF[1], o.z - OF[2]) < 6.5 + o.e * 3 }); scene.add(meduses.maille);
  const bras = creerTentacules(lumiere, { bras: [{ x: -57, z: 303, L: 62, cap: 1.5, penche: -0.28, courbe: 0.95, boucle: 4.6 }, { x: -47, z: 276, L: 54, cap: 0.5, penche: -0.40, courbe: 1.1, boucle: 4.0 }, { x: -17, z: 274, L: 47, cap: -0.7, penche: -0.34, courbe: 0.8, boucle: 5.2 }, { x: -44, z: 326, L: 40, cap: 2.7, penche: -0.36, courbe: 0.9, boucle: 5.2 }, { x: -92, z: 262, L: 74, cap: 0.9, penche: -0.5, courbe: 0.8, boucle: 3.8 }, { x: 14, z: 262, L: 58, cap: -1.2, penche: -0.3, courbe: 0.7, boucle: 4.6 }] }); scene.add(bras.maille);
  const N = { p: 0, vise: 0, monde: 90, H: {}, etape: 0 }, o = new THREE.Vector3(), c = new THREE.Vector3(), souris = { x: 0, y: 0, vx: 0, vy: 0 }; let lampes = [], cle = "", vit = 0;
  // les lampes qui comptent là où l'on est
  function eclairer(p, H, t) { const i = Math.round(p), k = `${i}${reduit}`; if (k !== cle) { for (const l of lampes) l.mort = true; lampes = []; cle = k; const pose = (l, f) => { const q = C.lampe({ r: 0.4, ...l, f, vie: 1e9, plate: true }); lampes.push(q); return q; }; if (i !== 6) for (const [a, b] of [[-11, 9], [3, 6]]) pose({ x: 0, y: b, z: 0, c: [1, 0.55, 0.22] }, 30).pont = [a, b]; if (i < 2 || i === 5) for (const l of jeu.lieux.lampes) pose({ x: l.x, y: l.y - 0.1, z: l.z, c: [1, 0.52, 0.20] }, 26); if (i !== 2) for (const l of lettres.lampes) pose(l, 46); if (i === 3) for (const l of recif.fruits) pose(l, 11); if (i === 3) for (let j = 0; j < 5; j++) { const m = meduses.place(j, t); pose({ x: m.x, y: m.y, z: m.z, c: m.c, r: 1 }, 14 * m.e).med = j; } } const B = objets.bateau; for (const l of lampes) if (l.pont) { l.x = B.position.x + Math.sin(B.rotation.y) * l.pont[0]; l.z = B.position.z + Math.cos(B.rotation.y) * l.pont[0]; l.y = B.position.y + l.pont[1]; } else if (l.med !== undefined) { const m = meduses.place(l.med, t); l.x = m.x; l.y = m.y; l.z = m.z; } }
  // ---------- l'aube : quelques pirates se battent sur la plage, au loin
  let lutte = null; const F = ["feu", "foudre", "magma", "lumiere", "tenebres", "feu"], ARENE = [[61, 105], [66, 101], [71, 103], [69, 96], [77, 97], [64, 108]];
  function battre(dt, t, oui) {
    if (!oui) { if (lutte) { for (const p of lutte.l) p.liberer(); jeu.pirates.length = 0; lutte = null; } return; }
    if (!lutte) { lutte = { t: 0.6, l: ARENE.map(([x, z], i) => { const p = new Combattant(jeu, { nom: "", choix: { ...pirateAuHasard(40 + i * 5.3), compagnon: null } }); p.placer(x, jeu.monde.sol(x, z, 40, 0.4), z, al(0, 6)); p.sol = true; p.fruit = F[i]; p.but = [x, z]; p.vise = 0; p.siege = 0; jeu.pirates.push(p); return p; }) }; }
    lutte.t -= dt; for (const p of lutte.l) { const dx = p.but[0] - p.x, dz = p.but[1] - p.z, d = Math.hypot(dx, dz), v = d > 0.4 ? 5.4 : 0; if (d < 0.5 && Math.random() < dt * 0.6) { const [a, b] = ARENE[Math.floor(Math.random() * ARENE.length)]; p.but = [a + al(-2, 3), b + al(-2, 2)]; } p.vx = d > 0.4 ? dx / d * v : 0; p.vz = d > 0.4 ? dz / d * v : 0; p.x += p.vx * dt; p.z += p.vz * dt; p.y = jeu.monde.sol(p.x, p.z, p.y + 0.6, 0.5); p.sol = true; const e = p.ennemi || p; p.vise = Math.atan2(e.x - p.x, e.z - p.z); p.dessiner(dt, t, 0); }
    if (lutte.t <= 0) { lutte.t = al(0.9, 1.9); lutte.n = (lutte.n || 0) + 1; const p = lutte.l[Math.floor(Math.random() * lutte.l.length)], e = lutte.l.filter((x) => x !== p)[Math.floor(Math.random() * (lutte.l.length - 1))]; p.ennemi = e; p.vise = Math.atan2(e.x - p.x, e.z - p.z); const grand = lutte.n % 9 === 0 && ["feu", "foudre"].includes(p.fruit); if (grand) { e.but = [e.x + 6, e.z - 5]; } jeu.recevoirPouvoir(p, grand ? 2 : Math.random() < 0.45 ? 1 : 0, { x: e.x + al(-1, 1), y: e.y + 0.6, z: e.z + al(-1, 1) }, e); }
  }
  const navire = (p) => { let i = 1; while (i < NAVIRE.length - 1 && NAVIRE[i][0] < p) i++; const [a, x0, z0, c0] = NAVIRE[i - 1], [b, x1, z1, c1] = NAVIRE[i], k = lisse(0, 1, borne((p - a) / (b - a))); const B = objets.bateau; B.position.x = mix(x0, x1, k); B.position.z = mix(z0, z1, k); B.rotation.y = mix(c0, c1, k); };
  jeu.rang = false; jeu.moi = null; jeu.phase = "titre"; jeu.heure = N.H;
  jeu.titre = (dt, t) => {
    const avant = N.p; N.p += (N.vise - N.p) * (1 - Math.exp(-dt * 3.4)); if (Math.abs(N.vise - N.p) < 1e-4) N.p = N.vise; vit = mix(vit, (N.p - avant) / Math.max(dt, 1e-3), Math.min(1, dt * 6)); const p = N.p, H = heureA(p, N.H); N.etape = Math.round(p);
    jeu.nuages.temps = (jeu.nuages.temps || 0) + Math.abs(vit) * dt * 900; // les nuages filent pendant que la nuit passe
    // la caméra : le chemin, un peu de vie, et la souris qui regarde autour
    let f = vueA(p, o, c, camera.aspect); souris.vx += (souris.x - souris.vx) * Math.min(1, dt * 2.5); souris.vy += (souris.y - souris.vy) * Math.min(1, dt * 2.5); const L = o.distanceTo(c), dr = new THREE.Vector3().subVectors(c, o).normalize(), cote = new THREE.Vector3(-dr.z, 0, dr.x), g = Math.min(1, L / 60), calme = N.fige ? 0 : 1; c.addScaledVector(cote, souris.vx * L * 0.07); c.y -= souris.vy * L * 0.045; o.addScaledVector(cote, calme * (Math.sin(t * 0.13) * 0.5 * g + souris.vx * 0.7 * g)); o.y += calme * Math.sin(t * 0.19) * 0.22 * g;
    const dessus = CH[Math.min(6, Math.round(p))].o[1] > 0, mer = jeu.eauEn(o.x, o.z); if (jeu.carte.hauteur(o.x, o.z) < 0.6) { if (dessus && p < 2.25 || p > 3.62) o.y = Math.max(o.y, mer + 1.0); } const so = jeu.carte.hauteur(o.x, o.z) + 0.9; if (o.y < so) o.y = so; camera.position.copy(o); camera.up.set(0, 1, 0); camera.lookAt(c); if (camera.aspect >= 0.95 && camera.aspect < 1.5) f = Math.min(78, f * mix(1.3, 1, (camera.aspect - 0.95) / 0.55)); if (Math.abs(camera.fov - f) > 1e-3) { camera.fov = f; camera.updateProjectionMatrix(); }
    lettres.regler({ neon: H.neon, ampoule: H.ampoule, nuit: H.mur }); lettres.avancer(dt, t); eclairer(p, H, t); navire(p);
    volantes.maille.visible = H.volantes > 0.02; volantes.nombre(N.monde * lisse(0, 0.5, H.volantes)); volantes.u.uK.value = 1.6 * lisse(0, 0.4, H.volantes); volantes.avancer(t + 400);
    veillee.montrer(p > 1.15 && p < 2.8, p > 4.5 && p < 5.8); veillee.avancer(dt, t, Math.abs(p - 2) > 0.6); recif.groupe.visible = meduses.maille.visible = p > 2.2 && p < 3.75; recif.avancer(t); recif.U.uLu.value = 0.8; meduses.u.uK.value = 0.85; meduses.avancer(t);
    bras.maille.visible = p > 3.3 && p < 4.9; bras.u.uSort.value = lisse(3.45, 3.98, p) * (1 - lisse(4.25, 4.8, p)); bras.avancer(t); battre(dt, t, p > 4.62 && p < 5.7);
  };
  return Object.assign(N, { lettres, volantes, veillee, recif, meduses, bras, souris, aller(p) { N.vise = borne(p, 0, CH.length - 1); }, sauter(p) { N.vise = N.p = borne(p, 0, CH.length - 1); jeu.image.net(); }, chemin: CH, heure: () => { const p = N.p, i = Math.min(CH.length - 2, Math.floor(p)); return mix(CH[i].heure, CH[i + 1].heure, p - i); } });
}
