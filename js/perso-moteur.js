// LE PANTIN (la page OBS /obs?perso=<code>, js/obs-perso.js) : un perso dessiné qui entre dans le live, s'assoit sur une
// chaise dessinée à côté du streamer, parle quand son ami parle dans le vocal Discord, puis se lève et s'en va.
// Tout part de dessins fixes (img/perso/<nom>/) : l'assis, les gestes, la marche, le saut, le départ de dos, et une planche
// de yeux et de bouches qu'on mélange comme on veut (elles se posent exactement au même endroit du visage). Ici, chaque
// dessin est un filet souple (WebGL) : il respire, penche la tête, hoche en parlant ; les yeux et la bouche suivent le filet.
// Rien d'autre : ni réseau, ni son. La page lui dit qui est là (entrer, partir) et la voix (parler) ; elle appelle
// avancer(secondes) puis dessiner() à chaque image. Repère : les pixels du dessin de l'assis (941 × 1672), puis une scène de
// 1920 × 1080 (la caméra du streamer).

const lisse = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const mele = (a, b, t) => a + (b - a) * t;
const borne = (x, a, b) => Math.max(a, Math.min(b, x));
const sortie = (t) => 1 - (1 - t) ** 3; // part vite, arrive doucement
const entree = (t) => t * t * t;
const doux = (t) => t * t * (3 - 2 * t);
const FORMES = ["fermee", "peu", "a", "i", "o"];

// ---------- le dessin : des filets de triangles, une image chacun ----------
const SOMMETS = "attribute vec2 p; attribute vec2 u; uniform vec2 r; varying vec2 v; void main(){ v = u; gl_Position = vec4(p.x / r.x * 2.0 - 1.0, 1.0 - p.y / r.y * 2.0, 0.0, 1.0); }";
const POINTS = "precision mediump float; varying vec2 v; uniform sampler2D t; uniform vec4 c; void main(){ gl_FragColor = texture2D(t, v) * c; }";
function creerDessin(toile) {
  const options = { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, preserveDrawingBuffer: true, powerPreference: "low-power" };
  const gl = toile.getContext("webgl2", options) || toile.getContext("webgl", options);
  if (!gl) return null;
  const deux = typeof WebGL2RenderingContext !== "undefined" && gl instanceof WebGL2RenderingContext;
  const piece = (type, source) => { const s = gl.createShader(type); gl.shaderSource(s, source); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) || "shader"); return s; };
  const prog = gl.createProgram();
  gl.attachShader(prog, piece(gl.VERTEX_SHADER, SOMMETS));
  gl.attachShader(prog, piece(gl.FRAGMENT_SHADER, POINTS));
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog) || "programme");
  gl.useProgram(prog);
  const aP = gl.getAttribLocation(prog, "p");
  const aU = gl.getAttribLocation(prog, "u");
  const uR = gl.getUniformLocation(prog, "r");
  const uC = gl.getUniformLocation(prog, "c");
  const tampon = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, tampon);
  gl.enableVertexAttribArray(aP);
  gl.enableVertexAttribArray(aU);
  gl.vertexAttribPointer(aP, 2, gl.FLOAT, false, 16, 0);
  gl.vertexAttribPointer(aU, 2, gl.FLOAT, false, 16, 8);
  gl.enable(gl.BLEND);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
  const indices = new Map(); // « 20x30 » → { b, n }
  function maille(nx, ny) {
    const cle = `${nx}x${ny}`;
    if (indices.has(cle)) return indices.get(cle);
    const l = new Uint16Array(nx * ny * 6);
    let k = 0;
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const a = j * (nx + 1) + i; const b = a + nx + 1; l[k++] = a; l[k++] = b; l[k++] = a + 1; l[k++] = a + 1; l[k++] = b; l[k++] = b + 1; }
    const b = gl.createBuffer();
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, b);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, l, gl.STATIC_DRAW);
    const m = { b, n: l.length };
    indices.set(cle, m);
    return m;
  }
  let espace = new Float32Array(4 * 4096);
  return {
    gl,
    texture(image) {
      const t = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      if (deux) { gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); } else gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      return { t, l: image.naturalWidth || image.width, h: image.naturalHeight || image.height };
    },
    effacer(l, h) {
      gl.viewport(0, 0, toile.width, toile.height);
      gl.uniform2f(uR, l, h);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
    },
    // une image posée sur un filet : le rectangle (x, y, l, h) du dessin, la partie de l'image (u0, v0, u1, v1), et la fonction
    // qui dit où va chaque point du filet
    poser(tex, x, y, l, h, uv, nx, ny, ou, couleur, ajout = false) {
      const n = (nx + 1) * (ny + 1);
      if (espace.length < n * 4) espace = new Float32Array(n * 4);
      let k = 0;
      for (let j = 0; j <= ny; j++) {
        for (let i = 0; i <= nx; i++) {
          const a = i / nx;
          const b = j / ny;
          const q = ou(x + l * a, y + h * b);
          espace[k++] = q[0]; espace[k++] = q[1];
          espace[k++] = mele(uv[0], uv[2], a); espace[k++] = mele(uv[1], uv[3], b);
        }
      }
      const m = maille(nx, ny);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, m.b);
      gl.bindBuffer(gl.ARRAY_BUFFER, tampon);
      gl.bufferData(gl.ARRAY_BUFFER, espace.subarray(0, n * 4), gl.DYNAMIC_DRAW);
      gl.bindTexture(gl.TEXTURE_2D, tex.t);
      gl.uniform4f(uC, couleur[0], couleur[1], couleur[2], couleur[3]);
      gl.blendFunc(gl.ONE, ajout ? gl.ONE : gl.ONE_MINUS_SRC_ALPHA);
      gl.drawElements(gl.TRIANGLES, m.n, gl.UNSIGNED_SHORT, 0);
    },
  };
}

// un ressort : il rattrape sa cible en la dépassant un peu (raideur, frein)
function ressort(raideur, frein, x = 0) {
  return {
    x, v: 0, cible: x,
    avancer(dt) { const n = Math.max(1, Math.ceil(dt / 0.006)); const d = dt / n; for (let i = 0; i < n; i++) { this.v += ((this.cible - this.x) * raideur - this.v * frein) * d; this.x += this.v * d; } return this.x; },
    poser(y) { this.x = y; this.v = 0; this.cible = y; },
  };
}

// ---------- le perso ----------
export const PLACE = { x: 34, y: 82, taille: 0.9, lumiere: 1 };
export async function creerPerso({ toile, dossier, hasard = Math.random, surEtat = () => {} }) {
  const dessin = creerDessin(toile);
  if (!dessin) throw new Error("webgl");
  const F = await (await fetch(`${dossier}/perso.json`, { cache: "no-cache" })).json(); // (sa « version » change quand un dessin change)
  const T = {};
  await Promise.all([...Object.keys(F.images), "visage"].map(async (n) => {
    const i = new Image();
    i.decoding = "async";
    i.src = `${dossier}/${n}.webp?v=${Number(F.version) || 1}`;
    await i.decode();
    T[n] = dessin.texture(i);
  }));

  // où il est assis dans la scène : le coin du dessin de l'assis, sa taille (1 = la taille du dessin), la lumière
  const place = { ...PLACE };
  const N = F.repere; // les points d'appui (le cou, la hanche, l'assise, les pieds…), mesurés sur les dessins
  const K = N.debout; // les dessins debout sont plus petits que l'assis : de combien

  // ---------- ce qui bouge ----------
  let t = 0;
  let phase = "absent"; // absent · entre · assis · sort
  let depuis = 0; // depuis le début de la phase
  const tete = { a: ressort(190, 17), x: ressort(150, 17), y: ressort(210, 17) };
  const chev = { a: ressort(130, 9), y: ressort(150, 10) };
  const buste = ressort(90, 13);
  const assise = ressort(260, 15, 0); // l'écrasement à l'atterrissage
  const chaise = ressort(210, 9, 0); // la chaise qui se balance
  const main = ressort(330, 21, -0.75); // le bras levé (0 : levé, -0,75 : vers le genou)
  const doigt = ressort(300, 20, 1); // le bras tendu (0 : tendu, 1 : vers le genou)
  let geste = "repos"; // repos · main · pointe · rire
  let gesteFin = 0;
  let gestePret = 4;
  let tenu = 0; // (un geste demandé par la page : il tient même sans la voix)
  let yeux = "fermee"; // (les yeux de la tête « bouche fermée » : le regard normal, vers le streamer)
  let bouche = "fermee";
  let boucheLe = -1;
  let boucheTenue = 0;
  let clin = 0; // l'heure de la fin du clignement
  let clinPret = 2;
  let humeur = "fermee";
  let humeurFin = 0;
  const voix = { forme: 0, force: 0, le: -9, sans: false, dit: false, debut: -9, fin: -9, avant: 0, coups: [], chaud: 0, norme: 0.55, rirePret: 0 };
  const alea = (a, b) => a + (b - a) * hasard();
  const parle = () => t - voix.le < 0.16;

  function changer(p) { phase = p; depuis = 0; surEtat(p); }

  // ---------- la voix ----------
  function parler(forme, force) {
    const f = borne(Math.round(Number(forme) || 0), 0, 4);
    const k = borne(Number(force) || 0, 0, 1);
    voix.sans = false;
    // une syllabe : la voix repart d'un coup → la tête marque le coup
    if (f && (k - voix.avant > 0.22 || !voix.forme) && t - (voix.coups.at(-1) ?? -9) > 0.11) {
      voix.coups.push(t);
      if (voix.coups.length > 12) voix.coups.shift();
      const g = 0.45 + k * 0.8;
      tete.y.v -= 78 * g;
      tete.a.v += (hasard() < 0.6 ? 0.42 : -0.3) * g;
      if (geste === "main") main.v += 2.1 * g;
      if (geste === "pointe") doigt.v -= 1.2 * g;
    }
    voix.avant = mele(voix.avant, k, 0.5);
    voix.forme = f;
    voix.force = k;
    if (f) { if (!parle()) { if (t - voix.le > 0.7) nouvellePhrase(); voix.debut = t; } voix.le = t; }
  }
  // Discord dit seulement « il parle » (le son ne se laisse pas lire) : la bouche bouge toute seule
  function parole(oui) { voix.dit = Boolean(oui); if (oui) voix.sans = true; else if (voix.sans) { voix.forme = 0; voix.force = 0; } }
  function boucheSeule() {
    if (!voix.sans || !voix.dit) return;
    const s = Math.sin(t * 33) + Math.sin(t * 21.7 + 1) + Math.sin(t * 13.1 + 2);
    const k = borne(0.5 + s * 0.24, 0, 1);
    parler(k < 0.16 ? 0 : k < 0.38 ? 1 : [2, 4, 2, 3][Math.floor(t * 5.3) % 4], k);
    voix.sans = true;
    voix.le = t;
  }
  function nouvellePhrase() {
    const r = hasard();
    humeur = r < 0.42 ? "fermee" : r < 0.62 ? "surpris" : r < 0.82 ? "sceptique" : "nous";
    humeurFin = t + alea(1.6, 3.6);
    if (hasard() < 0.45) cligner();
  }
  function cligner() { if (t > clin + 0.25) clin = t + 0.1; }

  // ---------- ce qu'il fait, assis ----------
  function jouer(dt) {
    const p = parle();
    const calme = t - voix.le;
    // la bouche : une forme tient au moins 70 ms, comme dans un dessin animé ; ouverte trop longtemps, elle se referme un peu
    let veut = "fermee";
    if (p) veut = FORMES[voix.forme];
    else if (humeur === "nous" && calme > 0.6) veut = "sourire";
    else if (humeur === "coin") veut = "coin";
    if (p && veut === bouche && veut !== "peu" && veut !== "fermee" && t - boucheTenue > 0.24) veut = "peu";
    if (veut !== bouche && t - boucheLe >= 0.068) { bouche = veut; boucheLe = t; boucheTenue = t; }
    // les yeux
    if (t > humeurFin) {
      const r = hasard();
      if (p) humeur = r < 0.5 ? "fermee" : r < 0.68 ? "surpris" : r < 0.88 ? "sceptique" : "nous";
      else humeur = r < 0.62 ? "fermee" : r < 0.78 ? "nous" : r < 0.92 ? "coin" : "sceptique";
      humeurFin = t + (p ? alea(1.4, 3.4) : humeur === "fermee" ? alea(3, 7) : alea(1.6, 3));
      if (hasard() < 0.6) cligner();
    }
    if (t > clinPret) { cligner(); clinPret = t + (hasard() < 0.18 ? 0.32 : alea(2, 5.2)); }
    yeux = humeur;
    // il rit ou il crie : la voix reste forte et saccadée
    voix.chaud = mele(voix.chaud, p ? voix.force : 0, 1 - Math.exp(-dt / (p ? 0.35 : 0.5)));
    if (p) voix.norme = mele(voix.norme, voix.force, 1 - Math.exp(-dt / 14)); // sa voix de d'habitude
    const coups = voix.coups.filter((x) => t - x < 1.1).length;
    if (p && geste !== "rire" && t > voix.rirePret && voix.chaud > Math.max(0.8, Math.min(0.92, voix.norme + 0.2)) && coups >= 4) {
      geste = "rire";
      gesteFin = t + alea(1.5, 2.3);
      buste.v += 1.4;
      tete.y.v += 120;
    }
    if (geste === "rire" && t > gesteFin && voix.chaud < 0.68) { geste = "repos"; voix.rirePret = t + 5; gestePret = t + 1.5; humeur = "nous"; humeurFin = t + 1.4; }
    if (geste === "rire" && t > gesteFin + 2.5) { geste = "repos"; voix.rirePret = t + 6; gestePret = t + 1.5; }
    // les gestes : une main qui se lève quand il explique, un doigt tendu de temps en temps
    if (geste === "repos" && p && t > gestePret && t - voix.debut > 0.35) {
      const r = hasard();
      if (r < 0.62) { geste = "main"; main.poser(-0.75); main.cible = 0; gesteFin = t + alea(1.8, 4); }
      else if (r < 0.8) { geste = "pointe"; doigt.poser(1); doigt.cible = 0; gesteFin = t + alea(1.1, 1.9); buste.v += 0.5; }
      gestePret = t + alea(2.6, 6);
    }
    if (geste === "main" && main.cible === 0 && (t > gesteFin || (calme > 0.8 && t > tenu))) main.cible = -0.95;
    if (geste === "main" && main.cible < 0 && main.x < -0.6) { geste = "repos"; gestePret = Math.max(gestePret, t + 1.2); }
    if (geste === "pointe" && doigt.cible === 0 && (t > gesteFin || (calme > 1 && t > tenu))) doigt.cible = 1.25;
    if (geste === "pointe" && doigt.cible > 0 && doigt.x > 0.85) { geste = "repos"; gestePret = Math.max(gestePret, t + 2); }
    // la tenue : il se penche un peu quand il parle, il recule quand il est surpris
    buste.cible = (p ? 0.016 : 0) + (geste === "pointe" ? 0.022 : 0) + (humeur === "surpris" ? -0.02 : 0) + Math.sin(t * 0.53) * 0.007;
    tete.a.cible = Math.sin(t * 0.71 + 1) * 0.012 + (humeur === "sceptique" ? 0.032 : humeur === "surpris" ? -0.022 : humeur === "nous" ? 0.014 : 0);
    tete.y.cible = p ? -1.5 : 0;
    tete.x.cible = humeur === "surpris" ? -3 : 0;
    if (geste === "rire") { buste.cible = 0.012 + Math.sin(t * 31) * 0.011; tete.y.cible = Math.sin(t * 31 + 0.8) * 4; }
  }

  // ---------- le temps ----------
  function avancer(dt) {
    const d = borne(dt, 0, 0.25);
    t += d;
    depuis += d;
    boucheSeule();
    if (phase === "assis") jouer(d);
    else if (phase !== "absent") visageEnRoute();
    for (const r of [tete.a, tete.x, tete.y, buste, assise, chaise, main, doigt]) r.avancer(d);
    // les cheveux suivent la tête avec un peu de retard
    chev.a.cible = -tete.a.v * 0.022 - buste.v * 0.02;
    chev.y.cible = -tete.y.v * 0.016;
    chev.a.avancer(d);
    chev.y.avancer(d);
    if (phase === "entre" && depuis >= N.entre.fin) { changer("assis"); humeur = "nous"; humeurFin = t + 1.5; gestePret = t + 2.2; clinPret = t + 0.5; }
    if (phase === "entre" && !entreeFaite && depuis >= N.entre.pose) { entreeFaite = true; assise.x = -0.02; assise.v = 2.5; chaise.v = -0.62; tete.y.v = 190; tete.a.v = 0.7; buste.v = 0.6; }
    if (phase === "sort" && depuis >= N.sort.fin) changer("absent");
  }
  let entreeFaite = false;
  // debout, il cligne et il parle aussi
  function visageEnRoute() {
    const p = parle();
    let veut = p ? FORMES[voix.forme] : "fermee";
    if (phase === "entre") {
      yeux = depuis < N.entre.marche ? (depuis < N.entre.coup + 0.32 ? "surpris" : "nous") : "fermee";
      if (!p && depuis > N.entre.coup + 0.32 && depuis < N.entre.marche) veut = "sourire";
      if (Math.abs(depuis - (N.entre.coup + 0.3)) < 0.03) cligner();
    } else {
      yeux = depuis < N.sort.leve ? "nous" : "fermee";
      if (!p && depuis < N.sort.leve) veut = "sourire";
    }
    if (veut !== bouche && t - boucheLe >= 0.068) { bouche = veut; boucheLe = t; }
  }

  // ---------- où va chaque point du dessin de l'assis ----------
  const tourne = (x, y, cx, cy, a) => { const c = Math.cos(a); const s = Math.sin(a); const u = x - cx; const v = y - cy; return [cx + u * c - v * s, cy + u * s + v * c]; };
  function souplesse(P) {
    const souffle = (1 - Math.cos(t * (parle() ? 2.3 : 1.75))) / 2;
    const [hx, hy] = P.hanche;
    const [cx, cy] = P.cou;
    const [vx, vy] = P.visage;
    const e = P.e || 1;
    return (x0, y0) => {
      let x = x0;
      let y = y0;
      // les cheveux
      const loin = Math.hypot(x - vx, y - vy) / e;
      const wc = lisse(95, 230, loin) * lisse(cy - 62 * e, cy - 108 * e, y);
      if (wc > 0) { [x, y] = tourne(x, y, vx, vy, chev.a.x * wc); y += chev.y.x * wc; }
      // la tête, autour du cou
      const wt = lisse(cy + 4 * e, cy - 92 * e, y0) * (y0 > cy - 66 * e ? lisse(118 * e, 74 * e, Math.abs(x0 - (cx + 10 * e))) : 1);
      if (wt > 0) { [x, y] = tourne(x, y, cx, cy, tete.a.x * wt); x += tete.x.x * wt; y += tete.y.x * wt; }
      // le souffle : la poitrine se gonfle, les épaules montent
      const wh = lisse(hy - 20, hy - 420, y0);
      y -= souffle * 4.6 * wh;
      x += ((x0 - cx) / 210) * souffle * 2.4 * Math.exp(-(((y0 - (cy + 210)) / 190) ** 2));
      // le buste, autour des hanches
      const wb = lisse(hy + 6, hy - 380, y0);
      if (wb > 0) [x, y] = tourne(x, y, hx, hy, buste.x * wb);
      return [x, y];
    };
  }
  // l'assis → la scène : l'écrasement, la chaise qui balance, la place
  function versScene() {
    const S = place.taille;
    const e = 1 - assise.x;
    const l = 1 + assise.x * 0.55;
    const b = chaise.x * 0.09;
    return (x, y) => {
      const u = N.assise[0] + (x - N.assise[0]) * l;
      const v = N.assise[1] + (y - N.assise[1]) * e;
      const q = tourne(u, v, N.pied[0], N.pied[1], b);
      return [place.x + q[0] * S, place.y + q[1] * S];
    };
  }
  const teinte = (k = [1, 1, 1], a = 1) => { const l = place.lumiere; return [l * k[0] * a, l * k[1] * a, l * k[2] * a, a]; };
  function image(nom, nx, ny, ou, c = teinte()) { const [x, y, l, h] = F.images[nom]; dessin.poser(T[nom], x, y, l, h, [0, 0, 1, 1], nx, ny, ou, c); }
  // les yeux et la bouche, posés sur le même filet (leurs couleurs s'ajoutent au visage effacé du dessin)
  function visage(ou, c = teinte()) {
    const V = F.visage;
    const [W, H] = V.taille;
    for (const [genre, nom] of [["yeux", t < clin ? "clin" : yeux], ["bouche", bouche]]) {
      const [x, y, l, h, v] = V[genre];
      const i = (genre === "yeux" ? F.yeux : F.bouches)[nom] ?? 0;
      const u = i * V.pas + V.x;
      dessin.poser(T.visage, x, y, l, h, [u / W, v / H, (u + l) / W, (v + h) / H], 6, 5, ou, c, true);
    }
  }

  function dessinerChaise(dy = 0, a = 0, ecrase = 0) {
    const S = place.taille;
    const vers = versScene();
    image("chaise", 2, 4, (x, y) => { const q = vers(x, y); const r = a ? tourne(q[0], q[1], place.x + N.pied[0] * S, place.y + N.pied[1] * S, a) : q; const base = place.y + N.pied[1] * S; return [r[0], base + (r[1] - base) * (1 - ecrase) + dy]; });
  }
  function dessinerAssis() {
    const vers = versScene();
    if (geste === "rire") {
      const s = souplesse(N.rire);
      image("rire", 18, 32, (x, y) => vers(...s(x, y)));
      return;
    }
    const s = souplesse(N);
    if (geste === "pointe") {
      const [ex, ey] = N.epaule;
      const bras = (x, y, a) => { const w = lisse(ex - 6, ex + 74, x) * lisse(ey + 190, ey + 120, y - (x - ex) * 0.1); return w > 0 ? tourne(x, y, ex, ey, a * w) : [x, y]; };
      const a = doigt.x * 0.95;
      const ou = (k) => (x, y) => vers(...s(...bras(x, y, k)));
      if (Math.abs(doigt.v) > 5) image("pointe", 26, 34, ou(a - doigt.v * 0.02), teinte([1, 1, 1], 0.28));
      image("pointe", 26, 34, ou(a));
      visage((x, y) => vers(...s(x, y)));
      return;
    }
    if (geste === "main") {
      image("corps1", 20, 34, (x, y) => vers(...s(x, y)));
      visage((x, y) => vers(...s(x, y)));
      const [ex, ey] = N.coude;
      const bras = (x, y, a) => { const d = (x - ex) * 0.726 - (y - ey) * 0.688; const w = lisse(18, 105, d) * lisse(ex, ex + 75, x + (ey - 72 - y) * 0.35); return w > 0 ? tourne(x, y, ex, ey, -a * w) : [x, y]; };
      const a = main.x;
      if (Math.abs(main.v) > 5) image("bras1", 18, 18, (x, y) => vers(...s(...bras(x, y, a - main.v * 0.02))), teinte([1, 1, 1], 0.28));
      image("bras1", 18, 18, (x, y) => vers(...s(...bras(x, y, a))));
      return;
    }
    image("assis", 20, 34, (x, y) => vers(...s(x, y)));
    visage((x, y) => vers(...s(x, y)));
  }

  // ---------- debout : la marche, le saut, le départ ----------
  // X : le milieu de sa tête dans la scène · s : sa taille (1 : celle de l'assis) · la ligne d'horizon ne bouge pas : plus il est
  // près, plus il est grand, et ses pieds descendent sous le bas de l'image
  const horizon = () => place.y + N.horizon * place.taille;
  const solDe = (s) => horizon() + (N.solAssis - N.horizon) * s;
  function dessinerDebout(nom, X, s, { sol = solDe(s), penche = 0, ecrase = 0, pas = 0, large = 1, monte = 0 } = {}) {
    const P = N.poses[nom];
    const e = s * K;
    const [tx] = P.tete;
    const hy = N.hancheDebout;
    const M = F.tetes[nom];
    const contact = P.jambes === "ouvertes";
    const ou = (x0, y0) => {
      let x = x0;
      let y = y0;
      // les jambes continuent le mouvement entre deux dessins
      const w = lisse(hy + 20, hy + 330, y0);
      if (w > 0 && pas) { const c = P.hx; const cote = contact ? mele(-1, 1, lisse(c - 40, c + 40, x0)) * P.sens : 0.6 * P.sens; [x, y] = tourne(x, y, c, hy, cote * pas * w); }
      // les cheveux et la tête
      const loin = Math.hypot(x0 - tx, y0 - P.tete[1]);
      const wc = lisse(40, 110, loin) * lisse(P.tete[1] + 100, P.tete[1] + 60, y0);
      if (wc > 0) { x += chev.a.x * -40 * wc; y += chev.y.x * 0.7 * wc; }
      const wt = lisse(P.tete[1] + 150, P.tete[1] + 85, y0);
      if (wt > 0) { [x, y] = tourne(x, y, tx, P.tete[1] + 130, tete.a.x * wt); y += tete.y.x * 0.72 * wt; }
      let u = (x - tx) * e * large * (1 + ecrase * 0.5);
      let v = (y - P.bas) * e * (1 - ecrase);
      if (penche) { const q = tourne(u, v, 0, 0, penche); u = q[0]; v = q[1]; }
      return [X + u, sol + v - monte];
    };
    image(nom, 12, 22, ou);
    if (M) { const m = M.m; const c = teinte(M.t); visage((x, y) => ou(m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]), c); }
  }
  // une marche en quatre dessins ; entre deux dessins, le corps monte et descend et les jambes continuent
  function marcher(noms, temps, X, s, o = {}) {
    const n = temps / N.cadence;
    const i = Math.floor(n);
    const u = n - i;
    const nom = noms[((i % 4) + 4) % 4];
    const haut = Math.abs(Math.sin((n + 0.5) * Math.PI / 2));
    dessinerDebout(nom, X, s, { ...o, pas: mele(0.075, -0.075, u), monte: (o.monte || 0) + (1 - haut) * 15 * s, penche: (o.penche || 0) + Math.sin(n * Math.PI / 2) * 0.012 });
  }

  function dessinerEntree() {
    const E = N.entre;
    const S = place.taille;
    // la chaise tombe et rebondit
    const c = depuis;
    let dy = 0;
    let ec = 0;
    if (c < E.chute) dy = -(1 - entree(borne(c / E.chute, 0, 1))) * 1150;
    else { const r = c - E.chute; const h = Math.abs(Math.sin(r * 10.5)) * Math.exp(-r * 6.2) * 74; dy = -h; ec = Math.exp(-r * 13) * 0.07; }
    const ou = N.assise[0] * S + place.x; // le milieu de la chaise
    const debut = -150;
    const fin = ou - 96 * S;
    const s0 = 0.62 * S;
    const s1 = 0.85 * S;
    if (c < E.saut) {
      // il passe la tête par le bord, regarde, puis il arrive, derrière la chaise
      if (c >= E.coup) {
        const g = c - E.coup;
        if (c < E.marche) {
          const a = sortie(borne(g / 0.34, 0, 1));
          const r = lisse(E.marche - 0.16, E.marche, c);
          dessinerDebout("marche2", mele(-260, 8, a) - r * 30, s0, { penche: mele(0.02, 0.2, a) * (1 - r) + 0.02 * r, monte: Math.sin(g * 9) * 3 * (1 - r) });
        } else {
          const u = borne((c - E.marche) / (E.saut - E.marche), 0, 1);
          const v = mele(u, doux(u), 0.35);
          const s = mele(s0, s1, v);
          const pli = lisse(E.saut - 0.13, E.saut, c); // il plie les genoux avant de sauter
          marcher(["marche3", "marche4", "marche1", "marche2"], c - E.marche, mele(-22, fin, v), s, { ecrase: pli * 0.07, penche: 0.03 + pli * 0.03 });
        }
      }
      dessinerChaise(dy, 0, ec);
      return;
    }
    dessinerChaise(0, 0, 0);
    if (c < E.pose) {
      // le saut par-dessus le dossier : la pose en l'air, en arc, et il grandit jusqu'à la taille de l'assis
      const u = (c - E.saut) / (E.pose - E.saut);
      const s = mele(s1, S, u);
      const tetex = place.x + N.tete[0] * S;
      const X = mele(fin, tetex, sortie(u));
      // ses fesses doivent arriver sur l'assise : la pose du saut a sa hanche à une hauteur connue au-dessus de ses pieds
      const arrivee = place.y + N.assise[1] * S + (N.poses.saut.bas - N.poses.saut.siege) * s * K;
      const depart = solDe(s1);
      const arc = Math.sin(Math.PI * Math.min(1, u * 1.06)) * 235 * S;
      dessinerDebout("saut", X, s, { sol: mele(depart, arrivee, doux(u)) - arc, penche: mele(0.16, -0.03, u), ecrase: u < 0.2 ? -0.08 * (1 - u / 0.2) : 0 });
      return;
    }
    dessinerAssis();
  }

  function dessinerSortie() {
    const E = N.sort;
    const S = place.taille;
    const c = depuis;
    const ou = N.assise[0] * S + place.x;
    const s1 = 0.86 * S;
    const s0 = 0.6 * S;
    const tetex = place.x + N.tete[0] * S;
    const pied = ou - 130 * S;
    if (c < E.leve) { dessinerChaise(); dessinerAssis(); return; }
    // la chaise s'en va à la fin : elle saute un peu et tombe sous l'image
    const f = c - E.chaise;
    const dy = f > 0 ? (f < 0.16 ? -Math.sin((f / 0.16) * Math.PI) * 46 : entree(borne((f - 0.16) / 0.4, 0, 1)) * 1300) : 0;
    if (c < E.sol) {
      const u = (c - E.leve) / (E.sol - E.leve);
      const s = mele(S, s1, u);
      const depart = place.y + N.assise[1] * S + (N.poses.saut.bas - N.poses.saut.siege) * s * K;
      const arc = Math.sin(Math.PI * u) * 190 * S;
      dessinerChaise(dy);
      dessinerDebout("saut", mele(tetex, pied, doux(u)), s, { sol: mele(depart, solDe(s1), doux(u)) - arc, penche: mele(0, -0.1, u) });
      return;
    }
    if (c < E.fin) {
      // il se retourne (le dessin se plie en deux) et repart vers la gauche, de plus en plus petit
      const g = c - E.sol;
      const tour = 0.17;
      if (g < tour) {
        const u = g / tour;
        const ec = Math.exp(-g * 16) * 0.1;
        if (u < 0.5) dessinerDebout("marche2", pied, s1, { large: Math.cos(u * Math.PI) * 0.94 + 0.06, ecrase: ec });
        else dessinerDebout("dos2", pied, s1, { large: -Math.cos(u * Math.PI) * 0.94 + 0.06, ecrase: ec });
      } else {
        const u = borne((g - tour) / (E.fin - E.sol - tour - 0.25), 0, 1.4);
        const s = mele(s1, s0, Math.min(1.2, u));
        marcher(["dos3", "dos4", "dos1", "dos2"], g - tour, mele(pied, -330, u), s, { penche: -0.025 });
      }
      if (dy < 1250) dessinerChaise(dy);
    }
  }

  function dessiner() {
    const L = 1920;
    dessin.effacer(L, (L * toile.height) / toile.width);
    if (phase === "absent") return;
    if (phase === "entre") dessinerEntree();
    else if (phase === "sort") dessinerSortie();
    else { dessinerChaise(); dessinerAssis(); }
  }

  return {
    place,
    entrer(vite = false) {
      if (phase === "assis" || phase === "entre") return;
      entreeFaite = false;
      geste = "repos";
      humeur = "fermee";
      for (const r of [tete.a, tete.x, tete.y, chev.a, chev.y, buste, assise, chaise]) r.poser(0);
      main.poser(-0.75);
      doigt.poser(1);
      if (vite) { entreeFaite = true; changer("assis"); } else changer("entre");
      if (vite) return;
      bouche = "fermee";
    },
    partir(vite = false) {
      if (phase === "absent" || phase === "sort") return;
      geste = "repos";
      if (vite || phase === "entre") { changer("absent"); return; }
      changer("sort");
    },
    parler, parole, avancer, dessiner,
    geste(g, duree = 2.4) { if (phase !== "assis") return; geste = g; gesteFin = t + duree; tenu = gesteFin; if (g === "main") { main.poser(-0.75); main.cible = 0; } if (g === "pointe") { doigt.poser(1); doigt.cible = 0; } gestePret = t + 3; },
    regard(h, duree = 2) { humeur = h; humeurFin = t + duree; },
    etat: () => ({ phase, depuis: +depuis.toFixed(2), geste, yeux: t < clin ? "clin" : yeux, bouche, parle: parle(), chaud: +voix.chaud.toFixed(2) }),
  };
}
