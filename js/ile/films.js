// LES FILMS DE FUMÉE ET DE FEU : cinq simulations calculées dans Blender, 64 images chacune, éclairées de six côtés.
import { THREE } from "./outils.js";
import { lireImage } from "./terrain.js";
export const FILMS = ["fumee", "explosion", "boum", "poussiere", "feu"];
export async function chargerFilms(dossier) {
  const N = 1536, n = FILMS.length, A = new Uint8Array(N * N * 4 * n), B = new Uint8Array(N * N * 4 * n);
  await Promise.all(FILMS.map(async (nom, k) => { const [a, b, c] = await Promise.all(["a", "b", "c"].map((q) => lireImage(`${dossier}films/${nom}-${q}.avif`))); let o = k * N * N * 4; const x = a.data, y = b.data, z = c.data; for (let p = 0; p < x.length; p += 4, o += 4) { A[o] = x[p]; A[o + 1] = x[p + 1]; A[o + 2] = x[p + 2]; A[o + 3] = z[p]; B[o] = y[p]; B[o + 1] = y[p + 1]; B[o + 2] = y[p + 2]; B[o + 3] = z[p + 1]; } }));
  const mk = (d) => { const t = new THREE.DataArrayTexture(d, N, N, n); Object.assign(t, { format: THREE.RGBAFormat, type: THREE.UnsignedByteType, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: true, anisotropy: 1, colorSpace: THREE.NoColorSpace }); t.needsUpdate = true; return t; };
  return { a: mk(A), b: mk(B) };
}
