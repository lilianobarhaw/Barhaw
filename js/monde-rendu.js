// LE MONDE (l'accueil de la VF 1.0) : l'image finale. La scène est dessinée en grande précision (les lanternes sont vraiment plus
// lumineuses que l'écran), puis : le halo autour des lumières, l'exposition, la courbe de film, le grain et le bord assombri.
import * as THREE from "./three-r170.module.min.js";

const PLEIN = "varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }";

export function creerRendu(rendu, { lissage = 4, etages = 6 } = {}) {
  const scene = new THREE.Scene(), oeil = new THREE.Camera();
  const carre = new THREE.Mesh(new THREE.PlaneGeometry(2, 2));
  carre.frustumCulled = false;
  scene.add(carre);
  const cibleDe = (l, h, o = {}) => new THREE.WebGLRenderTarget(Math.max(1, l), Math.max(1, h), { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, ...o });
  let image = null, descente = [], montee = [], L = 0, H = 0;
  const mat = (fragmentShader, uniforms) => new THREE.ShaderMaterial({ vertexShader: PLEIN, fragmentShader, uniforms, depthTest: false, depthWrite: false });
  // le halo : on garde les lumières, on réduit de moitié en moitié, puis on remonte en additionnant
  const mSeuil = mat(`uniform sampler2D uT; uniform vec2 uPas; uniform float uSeuil; varying vec2 vUv;
    vec3 p(vec2 o) { vec3 c = min(texture2D(uT, vUv + o * uPas).rgb, vec3(24.0)); float l = max(c.r, max(c.g, c.b)); float d = max(0.0, l - uSeuil); return c * (d / (d + 0.6)) / max(1.0, l * 0.12); }
    void main() { vec3 c = p(vec2(-0.5, -0.5)) + p(vec2(0.5, -0.5)) + p(vec2(-0.5, 0.5)) + p(vec2(0.5, 0.5)); gl_FragColor = vec4(c * 0.25, 1.0); }`,
  { uT: { value: null }, uPas: { value: new THREE.Vector2() }, uSeuil: { value: 0.75 } });
  const mBas = mat(`uniform sampler2D uT; uniform vec2 uPas; varying vec2 vUv; vec3 p(float x, float y) { return texture2D(uT, vUv + vec2(x, y) * uPas).rgb; }
    void main() {
      vec3 c = p(0.0, 0.0) * 0.125; c += (p(-1.0, -1.0) + p(1.0, -1.0) + p(-1.0, 1.0) + p(1.0, 1.0)) * 0.125;
      c += (p(-2.0, 0.0) + p(2.0, 0.0) + p(0.0, -2.0) + p(0.0, 2.0)) * 0.0625; c += (p(-2.0, -2.0) + p(2.0, -2.0) + p(-2.0, 2.0) + p(2.0, 2.0)) * 0.03125;
      gl_FragColor = vec4(c, 1.0); }`, { uT: { value: null }, uPas: { value: new THREE.Vector2() } });
  const mHaut = mat(`uniform sampler2D uT, uD; uniform vec2 uPas; uniform float uPoids; varying vec2 vUv; vec3 p(float x, float y) { return texture2D(uT, vUv + vec2(x, y) * uPas).rgb; }
    void main() {
      vec3 c = p(0.0, 0.0) * 0.25 + (p(-1.0, 0.0) + p(1.0, 0.0) + p(0.0, -1.0) + p(0.0, 1.0)) * 0.125 + (p(-1.0, -1.0) + p(1.0, -1.0) + p(-1.0, 1.0) + p(1.0, 1.0)) * 0.0625;
      gl_FragColor = vec4(texture2D(uD, vUv).rgb + c * uPoids, 1.0); }`, { uT: { value: null }, uD: { value: null }, uPas: { value: new THREE.Vector2() }, uPoids: { value: 0.9 } });
  const uFin = {
    uT: { value: null }, uHalo: { value: null }, uForce: { value: 0.16 }, uExpo: { value: 1 }, uTemps: { value: 0 }, uBord: { value: 0.32 }, uGrain: { value: 0.022 }, uFondu: { value: 1 },
    uEcart: { value: 0.0016 }, uEclair: { value: 0 }, uCoulEclair: { value: new THREE.Color(1, 0.9, 0.95) }, uSousEau: { value: 0 }, uAspect: { value: 1 }, uAssombri: { value: 0 },
  };
  const mFin = mat(`uniform sampler2D uT, uHalo; uniform float uForce, uExpo, uTemps, uBord, uGrain, uFondu, uEcart, uEclair, uSousEau, uAspect, uAssombri; uniform vec3 uCoulEclair; varying vec2 vUv;
    float h(vec2 p) { p = fract(p * vec2(443.897, 441.423)); p += dot(p, p.yx + 19.19); return fract((p.x + p.y) * p.x); }
    // la courbe de film : les noirs restent denses, les lumières saturées glissent doucement vers le blanc
    vec3 film(vec3 x) { x = max(vec3(0.0), x); vec3 a = x * (2.51 * x + 0.03), b = x * (2.43 * x + 0.59) + 0.14; return clamp(a / b, 0.0, 1.0); }
    void main() {
      vec2 uv = vUv, c = uv - 0.5;
      if (uSousEau > 0.001) { float o = sin(uv.y * 14.0 + uTemps * 2.1) * 0.006 + sin(uv.y * 31.0 - uTemps * 3.0 + uv.x * 9.0) * 0.003; uv += vec2(o, o * 0.6) * uSousEau; }
      vec2 e = c * dot(c, c) * uEcart * 6.0;
      vec3 col = vec3(texture2D(uT, uv + e).r, texture2D(uT, uv).g, texture2D(uT, uv - e).b);
      vec3 halo = texture2D(uHalo, uv).rgb;
      col += halo * uForce;
      if (uSousEau > 0.001) {
        float lum = dot(col, vec3(0.3, 0.5, 0.2));
        float rais = pow(0.5 + 0.5 * sin(uv.x * 16.0 + sin(uTemps * 0.6 + uv.y * 3.0) * 1.6), 5.0) * smoothstep(-0.1, 1.0, uv.y);
        vec3 fond = mix(vec3(0.004, 0.02, 0.06), vec3(0.03, 0.2, 0.32), pow(uv.y, 1.5)) + vec3(0.1, 0.3, 0.42) * rais * 0.35;
        col = mix(col, fond + lum * vec3(0.18, 0.4, 0.55), uSousEau);
      }
      col = col * uExpo + uCoulEclair * uEclair;
      float v = 1.0 - uBord * smoothstep(0.25, 0.95, length(c * vec2(mix(1.0, uAspect, 0.35), 1.0)) * 1.25);
      col = film(col * v);
      float l = dot(col, vec3(0.2126, 0.7152, 0.0722));
      col = mix(vec3(l), col, 1.1); // un peu plus de couleur
      col = pow(max(col, 0.0), vec3(1.0 / 2.2));
      col += (h(vUv * vec2(uAspect, 1.0) * 800.0 + fract(uTemps * 7.3)) - 0.5) * uGrain;
      col *= uFondu * (1.0 - uAssombri);
      gl_FragColor = vec4(col, 1.0);
    }`, uFin);
  const passe = (m, cible) => { carre.material = m; rendu.setRenderTarget(cible); rendu.render(scene, oeil); };

  return {
    uniforms: uFin, seuil: mSeuil.uniforms.uSeuil,
    get cible() { return image; },
    lisser(n) { lissage = n; const l = L, h = H; L = 0; this.taille(l, h); },
    taille(l, h) {
      if (l === L && h === H) return;
      L = l; H = h;
      image?.dispose(); [...descente, ...montee].forEach((c) => c.dispose());
      image = new THREE.WebGLRenderTarget(l, h, { type: THREE.HalfFloatType, samples: lissage, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
      descente = []; montee = [];
      let a = Math.round(l / 2), b = Math.round(h / 2);
      for (let k = 0; k < etages && a > 4 && b > 4; k++) { descente.push(cibleDe(a, b)); if (k) montee.push(cibleDe(descente[k - 1].width, descente[k - 1].height)); a = Math.round(a / 2); b = Math.round(b / 2); }
      uFin.uAspect.value = l / h;
    },
    finir(t) {
      uFin.uTemps.value = t;
      mSeuil.uniforms.uT.value = image.texture; mSeuil.uniforms.uPas.value.set(1 / L, 1 / H);
      passe(mSeuil, descente[0]);
      for (let k = 1; k < descente.length; k++) { mBas.uniforms.uT.value = descente[k - 1].texture; mBas.uniforms.uPas.value.set(1 / descente[k - 1].width, 1 / descente[k - 1].height); passe(mBas, descente[k]); }
      let haut = descente[descente.length - 1];
      for (let k = descente.length - 2; k >= 0; k--) {
        mHaut.uniforms.uT.value = haut.texture; mHaut.uniforms.uD.value = descente[k].texture; mHaut.uniforms.uPas.value.set(1 / haut.width, 1 / haut.height);
        passe(mHaut, montee[k]); haut = montee[k];
      }
      uFin.uT.value = image.texture; uFin.uHalo.value = haut.texture;
      passe(mFin, null);
    },
    detruire() { image?.dispose(); [...descente, ...montee].forEach((c) => c.dispose()); [mSeuil, mBas, mHaut, mFin].forEach((m) => m.dispose()); carre.geometry.dispose(); },
  };
}
