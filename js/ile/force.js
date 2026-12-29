// LA FORCE DE LA MACHINE : un petit calcul, toujours le même, chronométré avant de charger le monde. Il dit quelle image cette
// carte graphique peut tenir sans peiner ; trop juste, on montre la nuit en images.
const REPERE = 0.055; // le temps de ce calcul, en millisecondes, sur une carte de tout premier plan
export function mesurerForce() {
  let gl = null; try {
    const c = typeof document === "undefined" ? new OffscreenCanvas(4, 4) : document.createElement("canvas"); c.width = c.height = 4; gl = c.getContext("webgl2", { failIfMajorPerformanceCaveat: true, powerPreference: "high-performance", antialias: false, depth: false }); if (!gl || !gl.getExtension("EXT_color_buffer_float")) return Infinity;
    const T = 768, sh = (t, s) => { const x = gl.createShader(t); gl.shaderSource(x, s); gl.compileShader(x); return x; }, p = gl.createProgram(); gl.attachShader(p, sh(gl.VERTEX_SHADER, "#version 300 es\nvoid main() { vec2 q = vec2(gl_VertexID == 1 ? 3.0 : -1.0, gl_VertexID == 2 ? 3.0 : -1.0); gl_Position = vec4(q, 0.0, 1.0); }")); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, "#version 300 es\nprecision highp float; uniform float k; out vec4 o; void main() { vec3 p = vec3(gl_FragCoord.xy * 0.013, k), s = vec3(0.0); for (int i = 0; i < 40; i++) { p = fract(p * vec3(1.31, 1.27, 1.19) + s.yzx * 0.37 + 0.11); s += sin(p * 6.28 + s.zxy) * 0.5; } o = vec4(s, 1.0); }")); gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) return Infinity; gl.useProgram(p);
    const t = gl.createTexture(), f = gl.createFramebuffer(), u = gl.getUniformLocation(p, "k"), px = new Float32Array(4); gl.bindTexture(gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA16F, T, T); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); gl.viewport(0, 0, T, T); gl.disable(gl.BLEND);
    const tour = (n) => { const a = performance.now(); for (let i = 0; i < n; i++) { gl.uniform1f(u, i * 0.1 + Math.random()); gl.drawArrays(gl.TRIANGLES, 0, 3); } gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.FLOAT, px); return performance.now() - a; };
    tour(1); let n = 4, d = tour(n); while (d < 5 && n < 1024) { n *= 2; d = tour(n); } let m = d / n; for (let i = 0; i < 3 && d < 60; i++) { d = tour(n); m = Math.min(m, d / n); } return m / REPERE;
  } catch { return Infinity; } finally { try { gl?.getExtension("WEBGL_lose_context")?.loseContext(); } catch { /* tant pis */ } }
}
// l'image que cette machine peut tenir sans saccade, sur cet écran (null : mieux vaut les images). Mesuré en vrai : en 1920 x 1080, une
// image demande environ 9 ms x f en ultra, 6 en haute, 3,6 en légère ; la finesse s'ajuste ensuite toute seule.
export const imagePour = (f, l = innerWidth, h = innerHeight, d = devicePixelRatio) => { const c = (max) => f * l * h * Math.min(d, max) ** 2 / 2073600; return c(2) < 2.2 ? "ultra" : c(1.25) < 4.4 ? "haute" : c(1) < 9.5 ? "legere" : null; };
