// L'ÉTENDUE DU MONDE : la petite île (l'accueil du site) ou la grande (le jeu). La page le dit avant de charger le reste (grande-ile.js).
export const GRANDE = Boolean(globalThis.GRANDE_ILE);
// le fichier de la carte, et la terre qu'elle contient : x0, x1, z0, z1
export const CARTE = GRANDE ? "grande.binz?r2" : "ile.binz?r2", TERRE = GRANDE ? [-222, 224, -302, 126] : [-156, 156, -156, 156], CENTRE = GRANDE ? [0, -86] : [0, 0], RAYON = GRANDE ? 232 : 150;
// le cratère : son milieu, le rayon où la mer n'entre jamais, le niveau de la lave, et jusqu'où elle va
export const CRATERE = GRANDE ? { x: 8, z: -158, r: 17.4, lave: 49.0, rl: 14.4 } : null;
export const auCratere = (x, z) => CRATERE !== null && (x - CRATERE.x) ** 2 + (z - CRATERE.z) ** 2 < CRATERE.r ** 2;
// les cabanes de la mangrove : x, z, angle (les palétuviers poussent autour)
export const CABANES = [[-160, -96, 0.3], [-172, -84, 1.7], [-149, -84, -0.7], [-171, -110, 2.6], [-147, -112, -2.3]];
// les hameaux : x, z, angle (null : le devant regarde la mer), et ce qu'on y fait
export const HAMEAUX = GRANDE ? [[-42, 81, null, "bar"], [-87, 78, null, "pecheurs"], [-213, -45, null, "naufrage"], [-135, -153, null, "hamacs"], [-207, -189, null, "bivouac"], [54, 96, null, "hamacs"], [90, 75, null, "chantier"], [129, -69, null, "bar"], [144, -126, null, "pecheurs"], [162, -165, null, "bivouac"], [-129, 12, null, "chantier"], [-75, 48, 0.6, "bergers"], [-99, -57, 1.2, "bucherons"], [108, -189, 0.9, "bivouac"], [63, 15, 1.0, "hamacs"], [75, -39, 0.3, "bivouac"], [-126, -162, null, "bar"], [-33, 9, 2.2, "bucherons"], [45, 66, 0.5, "bergers"]] : [];
// jusqu'où l'on peut aller
export const LARGE = GRANDE ? { x: 2, z: -96, r: 330 } : { x: 0, z: 0, r: 232 };
// la lumière qui rebondit : l'île en petits cubes (combien, leur taille, le coin), et les sondes
export const VOX = GRANDE ? { n: [192, 32, 192], pas: 2.25, o: [-216, -7, -302] } : { n: [128, 40, 128], pas: 2.25, o: [-144, -7, -144] }, SONDES = GRANDE ? [108, 16, 108] : [72, 16, 72];
// l'ombre lointaine : tout l'horizon d'un coup (la moitié de sa largeur, son milieu, sa profondeur)
export const OMBRE_LOIN = GRANDE ? { r: 256, c: [2, 14, -90], prof: 700 } : { r: 176, c: [0, 12, 0], prof: 420 };
// la grille des chemins des adversaires
export const GRILLE = GRANDE ? { n: 168, L: 462, x: 2, z: -90 } : { n: 110, L: 300, x: 0, z: 0 };
// la mer : à quel moment elle monte, et jusqu'où
export const MAREES = GRANDE
  ? [[0, 0], [66, 0], [84, 2.7], [112, 2.7], [132, 6.7], [160, 6.7], [180, 12.6], [207, 12.6], [226, 21], [252, 21], [271, 31], [294, 31], [312, 41], [332, 41], [348, 49.2], [368, 49.2], [386, 53.1], [9999, 53.1]]
  : [[0, 0], [50, 0], [68, 2.7], [94, 2.7], [114, 6.7], [140, 6.7], [160, 12.6], [186, 12.6], [205, 21], [229, 21], [248, 31], [270, 31], [287, 39.6], [308, 39.6], [334, 44.6], [9999, 44.6]];
