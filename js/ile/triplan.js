// LES VRAIES MATIÈRES SUR N'IMPORTE QUEL OBJET : la même photo de bois, d'écorce ou de roche projetée de trois côtés, avec son
// relief. « couche » : laquelle (l'ordre de MATIERES, dans terrain.js) ; « lum » : sa clarté moyenne, pour garder la couleur voulue.
export const COUCHES = { ecorce: [6, 0.10], planches: [7, 0.119], pierre: [8, 0.22], roche: [3, 0.20] };
export function triplan(m, mat, { matiere = "planches", part = 1, relief = 0.9, uEch = { value: 1 }, taille = 2.4, axe = "z" } = {}) {
  const [k, lum] = COUCHES[matiere], f = (v) => Number(v).toFixed(3), U = { tMatC: { value: mat.couleur }, tMatR: { value: mat.relief }, uEch }, avant = m.onBeforeCompile;
  m.onBeforeCompile = function (s, r) {
    avant.call(this, s, r); Object.assign(s.uniforms, U); s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vO, vOn;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvO = position; vOn = normal;");
    s.fragmentShader = s.fragmentShader.replace("#include <common>", "#include <common>\nvarying vec3 vO, vOn; uniform highp sampler2DArray tMatC, tMatR; uniform float uEch; uniform mat3 normalMatrix; vec4 bR_; vec3 bN_;").replace("#include <map_fragment>", /* glsl */`#include <map_fragment>
      { vec3 n = normalize(vOn)${axe === "x" ? ".zyx" : ""}, w = pow(abs(n), vec3(5.0)); w /= w.x + w.y + w.z; vec3 q = vO${axe === "x" ? ".zyx" : ""} * uEch / ${f(taille)}; vec2 a = q.zy, b = q.zx, c = q.xy; float k = ${f(k)};
        vec4 cc = texture(tMatC, vec3(a, k)) * w.x + texture(tMatC, vec3(b, k)) * w.y + texture(tMatC, vec3(c, k)) * w.z, ra = texture(tMatR, vec3(a, k)), rb = texture(tMatR, vec3(b, k)), rc = texture(tMatR, vec3(c, k)); bR_ = ra * w.x + rb * w.y + rc * w.z;
        vec3 g = cc.rgb / ${f(lum)}; float lu = dot(g, vec3(0.333)); diffuseColor.rgb *= mix(vec3(1.0), mix(vec3(lu), g, 0.35), ${f(part)}) * mix(1.0, 0.45 + 0.65 * cc.a, ${f(0.7 * part)});
        vec2 na = ra.xy * 2.0 - 1.0, nb = rb.xy * 2.0 - 1.0, nc = rc.xy * 2.0 - 1.0; bN_ = normalize(n + (vec3(0.0, na.y, na.x) * w.x + vec3(nb.y, 0.0, nb.x) * w.y + vec3(nc.xy, 0.0) * w.z) * ${f(relief * part)})${axe === "x" ? ".zyx" : ""}; }`)
      .replace("#include <roughnessmap_fragment>", `float roughnessFactor = roughness * mix(1.0, 0.55 + 0.6 * bR_.z, ${f(0.7 * part)});`).replace("#include <normal_fragment_maps>", "normal = normalize(normalMatrix * bN_) * (gl_FrontFacing ? 1.0 : -1.0);");
  };
  m.customProgramCacheKey = () => `triplan-${matiere}-${part}-${relief}-${taille}-${axe}-${m.vertexColors}`; return m;
}
