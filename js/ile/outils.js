// L'ÎLE : les petits outils du rendu. Une « passe » dessine un calcul sur toute une image (la carte graphique fait le travail).
import * as THREE from "../three-r170.module.min.js";
export { THREE };

const tri = new THREE.BufferGeometry();
tri.setAttribute("position", new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
const oeil = new THREE.Camera(), scene = new THREE.Scene(), maille = new THREE.Mesh(tri); maille.frustumCulled = false; scene.add(maille);
const SOMMET = "out vec2 vUv; void main() { vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }";

export class Passe {
  constructor(fragment, uniforms = {}, options = {}) {
    this.m = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: SOMMET, fragmentShader: fragment, uniforms, depthTest: false, depthWrite: false, blending: THREE.NoBlending, toneMapped: false, ...options });
    this.u = this.m.uniforms;
  }
  rendre(r, cible = null, couche = 0) { maille.material = this.m; r.setRenderTarget(cible, couche); r.render(scene, oeil); }
}
export const image = (l, h, o = {}) => new THREE.WebGLRenderTarget(l, h, { type: THREE.HalfFloatType, format: THREE.RGBAFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false, generateMipmaps: false, colorSpace: THREE.NoColorSpace, ...o });
// deux images qui s'échangent : celle d'avant et celle qu'on dessine
export class Double {
  constructor(l, h, o) { this.a = image(l, h, o); this.b = image(l, h, o); }
  get avant() { return this.a; } get apres() { return this.b; }
  tourner() { [this.a, this.b] = [this.b, this.a]; }
  taille(l, h) { this.a.setSize(l, h); this.b.setSize(l, h); }
}
// une toile à peindre, un dessin à y poser, les lettres du titre : les mêmes gestes dans la page et dans le fil à part (nuit-fil.js)
export const toile = (l, h) => (typeof OffscreenCanvas === "function" ? new OffscreenCanvas(l, h) : Object.assign(document.createElement("canvas"), { width: l, height: h }));
export const dessin = async (url) => { const r = await fetch(url); if (!r.ok) throw new Error(url); return createImageBitmap(await r.blob()); };
export const lettresDuTitre = async () => { if (typeof document !== "undefined") return document.fonts?.load("92px Sancreek"); const f = new FontFace("Sancreek", "url(/polices/v1/sancreek-400-latin.woff2)"); await f.load(); self.fonts.add(f); };
export const halton = (i, b) => { let f = 1, r = 0; while (i > 0) { f /= b; r += f * (i % b); i = Math.floor(i / b); } return r; };
export const borne = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
export const lisse = (a, b, x) => { const t = borne((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export const mix = (a, b, t) => a + (b - a) * t;

// le bruit bleu approché : un grain fin et régulier, qui change à chaque image (l'accumulation l'efface)
export const GRAIN = /* glsl */`
float grain(vec2 p, float n) { p += 5.588238 * mod(n, 64.0); return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }`;
