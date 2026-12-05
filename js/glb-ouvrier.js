// L'ouvrier des modèles 3D de la Battle Royale (battle-3d.js) : il télécharge l'île (.glbz, ou le .glb), la remet en état
// (le chemin inverse de outils/blender/compresser_glb.py) et prépare ses tableaux de nombres, loin du fil principal de
// la page : pendant ce temps, la page continue de défiler sans à-coup. C'est exactement la lecture de battle-3d.js
// (defiltrerGLB, accesseurGLB), dans un script classique pour marcher aussi sur les vieux navigateurs. Si l'ouvrier ne
// démarre pas, battle-3d.js fait le même travail lui-même, comme avant.
//
//   reçu : { id, url }   →   renvoyé : { id, g (le JSON du modèle), pre: [[accesseur, { x, k, srgb } | { x, brut }]] }
//                             ou { id, erreur }
"use strict";
const TYPES_GLB = { 5120: Int8Array, 5121: Uint8Array, 5122: Int16Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array };
const MAX_GLB = { 5120: 127, 5121: 255, 5122: 32767, 5123: 65535 };
const COMPOSANTS = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 };

async function telechargerGLB(url) {
  if (typeof DecompressionStream === "function") {
    try {
      const r = await fetch(`${url}z`);
      if (r.ok && r.body) return await new Response(r.body.pipeThrough(new DecompressionStream("gzip"))).arrayBuffer();
    } catch (e) { /* le .glb tel quel */ }
  }
  const r = await fetch(url);
  if (!r.ok) throw new Error(`${url} : ${r.status}`);
  return r.arrayBuffer();
}

function defiltrerGLB(g, bin) {
  for (const a of g.accessors || []) {
    const v = g.bufferViews[a.bufferView];
    const T = TYPES_GLB[a.componentType];
    if (!T || T === Float32Array) continue;
    const taille = T.BYTES_PER_ELEMENT;
    const pas = v.byteStride || taille * COMPOSANTS[a.type];
    const cols = pas / taille;
    const n = a.count;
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

function accesseur(g, bin, i, brut) {
  const a = g.accessors[i];
  const v = g.bufferViews[a.bufferView];
  const T = TYPES_GLB[a.componentType];
  const k = COMPOSANTS[a.type];
  const debut = (v.byteOffset || 0) + (a.byteOffset || 0);
  if (brut) return { x: new T(bin, debut, a.count * k).slice(), brut: true }; // (une copie : elle part à la page)
  const pas = (v.byteStride || T.BYTES_PER_ELEMENT * k) / T.BYTES_PER_ELEMENT;
  const src = new T(bin, debut, pas * (a.count - 1) + k);
  const max = a.normalized ? MAX_GLB[a.componentType] : 1;
  const x = new Float32Array(a.count * k);
  const e = a.extras || {};
  for (let n = 0; n < a.count; n++) {
    for (let c = 0; c < k; c++) {
      let val = Math.max(-1, src[n * pas + c] / max);
      if (e.centre) val = e.centre[c] + val * e.demi[c];
      else if (e.min) val = e.min[c] + val * e.ecart[c];
      x[n * k + c] = val;
    }
  }
  return { x, k, srgb: Boolean(e.srgb) };
}

self.onmessage = async (ev) => {
  const { id, url } = ev.data || {};
  try {
    const buf = await telechargerGLB(url);
    const dv = new DataView(buf);
    if (dv.getUint32(0, true) !== 0x46546c67) throw new Error("pas un .glb");
    const lj = dv.getUint32(12, true);
    const g = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 20, lj)));
    const lb = dv.getUint32(20 + lj, true);
    const bin = buf.slice(28 + lj, 28 + lj + lb);
    if (g.asset && g.asset.extras && g.asset.extras.filtre === "delta-octets") defiltrerGLB(g, bin);
    // ce dont la page aura besoin : les points, les UV et les couleurs (en nombres à virgule), et les indices tels quels
    const pre = new Map();
    const envois = [];
    for (const m of g.meshes || []) {
      for (const p of m.primitives || []) {
        const at = p.attributes || {};
        for (const nom of ["POSITION", "TEXCOORD_0", "COLOR_0"]) {
          if (at[nom] === undefined || pre.has(at[nom])) continue;
          const r = accesseur(g, bin, at[nom], false);
          pre.set(at[nom], r);
          envois.push(r.x.buffer);
        }
        if (p.indices !== undefined && !pre.has(p.indices)) {
          const r = accesseur(g, bin, p.indices, true);
          pre.set(p.indices, r);
          envois.push(r.x.buffer);
        }
      }
    }
    self.postMessage({ id, g, pre: [...pre] }, envois);
  } catch (e) {
    self.postMessage({ id, erreur: String((e && e.message) || e) });
  }
};
