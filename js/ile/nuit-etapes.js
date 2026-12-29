// UNE NUIT SUR L'ÎLE, les étapes : où l'on s'arrête, à quelle heure, et par où passe la caméra. Que des nombres : cette page-ci sert
// aussi aux téléphones, qui voient les mêmes endroits en images et ne chargent pas le monde en 3D.
export const borne = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x)), lisse = (a, b, x) => { const t = borne((x - a) / (b - a)); return t * t * (3 - 2 * t); };
// ================================================================ le chemin : une étape par endroit, et par où passer entre deux
export const CH = [
  { id: "large", heure: 19.2, o: [-3, 4.4, 266], c: [3, 14.5, 150], f: 40, haut: { c: [1, 4, 150], f: 70 }, via: [{ o: [26, 12, 214], c: [40, 20, 60] }, { o: [104, 27, 128], c: [100, 30, 12] }] },
  { id: "phare", heure: 20.75, o: [146, 26, 62], c: [77.3, 33, 10.2], f: 46, haut: { c: [90, 31, -16], f: 62 }, via: [{ o: [94, 23, 46], c: [32, 13, 48] }, { o: [41, 11.6, 46.8], c: [15, 7.2, 52] }, { o: [27, 8.6, 47.8], c: [5, 7.0, 57] }, { o: [17.4, 7.9, 48.9], c: [-3, 6.9, 61] }, { o: [10.6, 7.8, 54.4], c: [-7, 6.8, 65] }, { o: [5.0, 7.7, 58.6], c: [-9, 6.7, 71] }, { o: [-1.2, 7.6, 69.2], c: [-3.2, 6.1, 88] }, { o: [-1.8, 7.0, 81.5], c: [2.2, 4.8, 100] }, { o: [1.3, 6.1, 93.4], c: [6, 3.2, 111] }, { o: [0.8, 5.3, 101.2], c: [17, 3.0, 113] }, { o: [6.8, 4.9, 105.0], c: [31, 3.2, 112] }, { o: [20, 4.5, 103.2], c: [45, 4.0, 111.5] }] }, // de nuit, on traverse le village et ses guirlandes, puis on redescend vers la plage
  { id: "feu", heure: 22.2, o: [43.5, 4.3, 100.5], c: [59.7, 5.3, 113.4], f: 46, haut: { c: [57.6, 1.3, 115.6], f: 66 }, via: [{ o: [48, 3.2, 124], c: [34, 0.5, 150] }, { o: [26, -2.7, 149], c: [-2, -5, 142] }] },
  { id: "fond", heure: 24, o: [-9, -4.5, 143], c: [-23.6, -6.1, 130.6], f: 54, haut: { c: [-16.6, -7.6, 133.4], f: 72 }, via: [{ o: [-4, -4, 172], c: [-10, -2, 220] }, { o: [6, 5, 250], c: [-20, 8, 300] }] },
  { id: "tempete", heure: 27.1, o: [6, 8.5, 336], c: [-39.3, 15.5, 306.6], f: 50, haut: { o: [6, 13.5, 336], c: [-34, 9, 300], f: 64 }, via: [{ o: [40, 24, 250], c: [60, 10, 110] }, { o: [44, 9, 150], c: [86, 6, 92] }] },
  { id: "aube", heure: 30.1, o: [46, 4.4, 113], c: [95, 7.2, 86], f: 46, haut: { c: [88, 5.5, 90], f: 64 }, via: [{ o: [30, 70, 140], c: [40, 0, 60] }, { o: [10, 240, 110], c: [0, 0, 20] }] },
  { id: "jour", heure: 32.5, o: [0, 420, 60], c: [0, 0, 6], f: 46, haut: { o: [0, 420, 158], c: [0, 0, 104], f: 78 } },
];
export const ETAPES = CH.map(({ id, heure }) => ({ id, heure }));
export const heureA = (p) => { const i = Math.min(CH.length - 2, Math.max(0, Math.floor(p))); return CH[i].heure + (CH[i + 1].heure - CH[i].heure) * (p - i); };
// de la page à la nuit : un palier à chaque étape, un vol entre deux
export function glisser(p) { const i = Math.floor(p), u = p - i, a = 0.13; return i + (u < a ? 0 : u > 1 - a ? 1 : lisse(a, 1 - a, u) * 0.72 + (u - a) / (1 - 2 * a) * 0.28); }
// où tombe un point du monde sur l'image d'une étape (de 0 à 1, depuis le coin en haut à gauche)
export function poser([x, y, z], e, aspect) { const v = { ...e, ...(aspect < 0.95 ? e.haut : null) }, n = (a) => { const l = Math.hypot(...a); return a.map((q) => q / l); }, d = n(v.c.map((q, i) => q - v.o[i])), r = n([-d[2], 0, d[0]]), u = [r[1] * d[2] - r[2] * d[1], r[2] * d[0] - r[0] * d[2], r[0] * d[1] - r[1] * d[0]], q = [x - v.o[0], y - v.o[1], z - v.o[2]], p = (a) => a[0] * q[0] + a[1] * q[1] + a[2] * q[2], t = Math.tan(v.f * Math.PI / 360), w = p(d); return [0.5 + p(r) / (w * t * aspect) / 2, 0.5 - p(u) / (w * t) / 2]; }
