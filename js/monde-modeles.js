// LE MONDE (l'accueil de la VF 1.0) : les modèles. Un petit lecteur des îles et des navires « niveau 5 » de GRAND LINE
// (outils/blender/barhaw_niveau5.py) : leurs couleurs et leurs ombres sont cuites dans une image (l'atlas). Ici, la même image
// sert de jour comme de nuit : la nuit, elle est éclairée par la lune et par chaque lanterne du modèle (la lueur de toutes les
// lanternes est calculée une fois par sommet, au chargement : rien à recalculer ensuite).
import * as THREE from "./three-r170.module.min.js";

const TYPES = { 5120: Int8Array, 5121: Uint8Array, 5122: Int16Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array };
const MAXI = { 5120: 127, 5121: 255, 5122: 32767, 5123: 65535 };
const COMP = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 };

async function telecharger(url) {
  if (typeof DecompressionStream === "function") {
    try {
      const r = await fetch(`${url}z`);
      if (r.ok && r.body) return await new Response(r.body.pipeThrough(new DecompressionStream("gzip"))).arrayBuffer();
    } catch { /* le .glb tel quel */ }
  }
  const r = await fetch(url);
  if (!r.ok) throw new Error(`${url} : ${r.status}`);
  return r.arrayBuffer();
}
// le chemin inverse de outils/blender/compresser_glb.py
function defiltrer(g, bin) {
  for (const a of g.accessors || []) {
    const v = g.bufferViews[a.bufferView];
    const T = TYPES[a.componentType];
    if (!T || T === Float32Array) continue;
    const taille = T.BYTES_PER_ELEMENT, pas = v.byteStride || taille * COMP[a.type], cols = pas / taille, n = a.count;
    const debut = (v.byteOffset || 0) + (a.byteOffset || 0);
    const plans = new Uint8Array(bin, debut, n * pas).slice();
    const octets = new Uint8Array(bin, debut, n * pas);
    for (let o = 0; o < taille; o++) for (let c = 0; c < cols; c++) {
      const base = (o * cols + c) * n;
      for (let i = 0; i < n; i++) octets[i * pas + c * taille + o] = plans[base + i];
    }
    const x = new T(bin, debut, n * cols);
    for (let i = cols; i < x.length; i++) x[i] += x[i - cols];
  }
}
async function lireGLB(url) {
  const buf = await telecharger(url);
  const dv = new DataView(buf);
  if (dv.getUint32(0, true) !== 0x46546c67) throw new Error(`${url} : pas un .glb`);
  const lj = dv.getUint32(12, true);
  const g = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 20, lj)));
  const lb = dv.getUint32(20 + lj, true);
  const bin = buf.slice(28 + lj, 28 + lj + lb);
  if (g.asset?.extras?.filtre === "delta-octets") defiltrer(g, bin);
  return { g, bin };
}
function accesseur(g, bin, i, brut = false) {
  const a = g.accessors[i], v = g.bufferViews[a.bufferView], T = TYPES[a.componentType], k = COMP[a.type];
  const debut = (v.byteOffset || 0) + (a.byteOffset || 0);
  if (brut) return new T(bin, debut, a.count * k);
  const pas = (v.byteStride || T.BYTES_PER_ELEMENT * k) / T.BYTES_PER_ELEMENT;
  const src = new T(bin, debut, pas * (a.count - 1) + k);
  const max = a.normalized ? MAXI[a.componentType] : 1;
  const x = new Float32Array(a.count * k), e = a.extras || {};
  for (let n = 0; n < a.count; n++) for (let c = 0; c < k; c++) {
    let val = Math.max(-1, src[n * pas + c] / max);
    if (e.centre) val = e.centre[c] + val * e.demi[c];
    else if (e.min) val = e.min[c] + val * e.ecart[c];
    x[n * k + c] = val;
  }
  return x;
}
// avant sa version 17, Safari lit mal les images avec createImageBitmap (three.js l'évite aussi) : on passe par une image classique
const VIEUX_SAFARI = (() => { const a = navigator.userAgent, m = /OS (\d+)_\d+.*like Mac OS X/.exec(a) || (/Safari\//.test(a) && !/Chrome|Chromium|Android/.test(a) ? /Version\/(\d+)/.exec(a) : null); return Boolean(m) && Number(m[1]) < 17; })();
export async function lireImage(url, { lisse = true, anisotropie = 4, srgb = true } = {}) {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`${url} : ${r.status}`);
  const blob = new Blob([await r.arrayBuffer()], { type: r.headers.get("content-type") || "image/webp" });
  let image;
  if (typeof createImageBitmap === "function" && !VIEUX_SAFARI) image = await createImageBitmap(blob, { premultiplyAlpha: "none", colorSpaceConversion: "none" });
  else {
    const adresse = await new Promise((ok, non) => { const l = new FileReader(); l.onload = () => ok(l.result); l.onerror = non; l.readAsDataURL(blob); });
    image = await new Promise((ok, non) => { const i = new Image(); i.onload = () => ok(i); i.onerror = non; i.src = adresse; });
  }
  const t = new THREE.Texture(image);
  t.flipY = false;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.minFilter = lisse ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter;
  t.generateMipmaps = lisse;
  t.anisotropy = anisotropie;
  t.needsUpdate = true;
  return t;
}
function noeud(g, bin, i) {
  const n = g.nodes[i];
  const o = new THREE.Group();
  if (n.mesh !== undefined) {
    for (const p of g.meshes[n.mesh].primitives) {
      const geo = new THREE.BufferGeometry(), at = p.attributes;
      geo.setAttribute("position", new THREE.BufferAttribute(accesseur(g, bin, at.POSITION), 3));
      if (at.TEXCOORD_0 !== undefined) geo.setAttribute("uv", new THREE.BufferAttribute(accesseur(g, bin, at.TEXCOORD_0), 2));
      if (at.COLOR_0 !== undefined) {
        const k = COMP[g.accessors[at.COLOR_0].type], x = accesseur(g, bin, at.COLOR_0);
        const c = new Float32Array((x.length / k) * 3);
        for (let q = 0; q < x.length / k; q++) for (let j = 0; j < 3; j++) { const v = x[q * k + j]; c[q * 3 + j] = v <= 0.0031308 ? v * 12.92 : 1.055 * Math.pow(v, 1 / 2.4) - 0.055; }
        geo.setAttribute("couleur", new THREE.BufferAttribute(c, 3));
      }
      if (p.indices !== undefined) geo.setIndex(new THREE.BufferAttribute(accesseur(g, bin, p.indices, true), 1));
      const m = new THREE.Mesh(geo);
      m.userData.matiere = String(g.materials?.[p.material]?.name || "").split(".")[0];
      o.add(m);
    }
  }
  o.name = n.name || "";
  Object.assign(o.userData, n.extras || {});
  if (n.translation) o.position.fromArray(n.translation);
  if (n.rotation) o.quaternion.fromArray(n.rotation);
  if (n.scale) o.scale.fromArray(n.scale);
  for (const c of n.children || []) o.add(noeud(g, bin, c));
  return o;
}
export async function lireModele(url, { anisotropie = 4 } = {}) {
  const { g, bin } = await lireGLB(url);
  const avecAtlas = (g.materials || []).some((m) => /^atlas/.test(m.name || ""));
  const atlas = avecAtlas ? await lireImage(url.replace(/\.glb$/, ".webp"), { anisotropie }) : null;
  const racine = new THREE.Group();
  for (const i of g.scenes[g.scene || 0].nodes) racine.add(noeud(g, bin, i));
  racine.updateMatrixWorld(true);
  return { racine, atlas };
}
