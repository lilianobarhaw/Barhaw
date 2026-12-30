// Nala et Simba « sur une ligne » : le moteur commun du bas du site (js/pied-chats.js) et de la page OBS
// (js/obs-chats.js). Les images viennent de Blender (outils/blender/vie_images.py), 30 par seconde : chaque chat a une
// posture (assis, debout, couché, réveillé, en toilette, devant la télé) et passe toujours de l'une à l'autre par sa
// vraie transition (se lever, se coucher, se réveiller, se relever…). vie.json donne pour chaque image sa taille en
// mètres et le point du sol sous le chat : le chat se pose sur la ligne à la bonne taille.
export const FPS = 30;
// l'image où le chat se tient, pour chaque posture
export const POSTURES = {
  assis: ["assis", 0], debout: ["releve", 19], couche: ["coucher", 23], eveille: ["reveil", 11],
  toilette: ["toilette-leve", 9], tv: ["tv", 0],
};
// les transitions rendues : de, vers, animation, sens (à l'envers : la même animation jouée de la fin au début)
const LIENS = [
  ["assis", "debout", "lever", 1], ["debout", "assis", "lever", -1], ["debout", "couche", "coucher", 1],
  ["couche", "eveille", "reveil", 1], ["eveille", "couche", "reveil", -1], ["eveille", "debout", "releve", 1],
  ["assis", "toilette", "toilette-leve", 1], ["toilette", "assis", "toilette-leve", -1],
];
const TOURNES = new Set(["debout", "couche", "eveille"]);                 // tournées d'un côté (miroir pour la gauche)
const DE_COTE = new Set(["lever", "coucher", "reveil", "releve", "marche", "etire", "dodo"]);   // les images de 3/4

export async function chargerVie(base) {
  const r = await fetch(base + "vie.json").catch(() => null);
  if (!r?.ok) return null;
  const D = await r.json().catch(() => null);
  return D?.chats?.nala && D?.chats?.simba ? D : null;
}

const gardees = [];   // les images chargées restent en mémoire : pas d'attente quand on les affiche
export function prechargerImage(src) {
  return new Promise((ok) => {
    const i = new Image();
    i.onload = () => { gardees.push(i); (i.decode ? i.decode() : Promise.resolve()).catch(() => {}).then(ok); };
    i.onerror = () => ok();
    i.src = src;
  });
}

// charge toutes les images de ces animations (pour les deux chats) ; « pret » les note une fois là
export async function prechargerAnims(D, dossier, anims, pret) {
  for (const anim of anims) {
    if (pret.has(anim)) continue;
    await Promise.all(Object.entries(D.chats).flatMap(([nom, a]) => (a[anim] || []).map((_, i) => prechargerImage(`${dossier}${nom}-${anim}-${i}.webp`))));
    pret.add(anim);
  }
}

// le chemin d'une posture à une autre : [arrivée, animation, sens, départ]
function chemin(de, vers) {
  if (de === vers) return [];
  const avant = new Map([[de, null]]);
  const file = [de];
  while (file.length && !avant.has(vers)) {
    const p = file.shift();
    for (const [a, b, anim, sens] of LIENS) if (a === p && !avant.has(b)) { avant.set(b, [p, anim, sens]); file.push(b); }
  }
  if (!avant.has(vers)) return [];
  const pas = [];
  for (let p = vers; avant.get(p); p = avant.get(p)[0]) pas.unshift([p, avant.get(p)[1], avant.get(p)[2], avant.get(p)[0]]);
  return pas;
}

// un chat : son image (et celle d'avant, qui s'efface en un éclair aux raccords), sa place et ses étapes
export class ChatVie {
  constructor(scene, nom, { D, dossier, pret, envie, x = 0, face = 1, posture = "couche", libelle }) {
    Object.assign(this, { scene, nom, D, dossier, pret, envie, x, face, posture });
    this.el = document.createElement(libelle ? "button" : "div");
    this.el.className = "vie-chat";
    if (libelle) { this.el.type = "button"; this.el.setAttribute("aria-label", libelle); } else this.el.setAttribute("aria-hidden", "true");
    this.img = document.createElement("img");
    this.fondu = document.createElement("img");
    for (const i of [this.img, this.fondu]) { i.alt = ""; i.decoding = "sync"; i.draggable = false; }
    this.fondu.className = "vie-fondu";
    this.fondu.setAttribute("aria-hidden", "true");
    this.el.append(this.img);
    scene.racine.append(this.fondu, this.el);
    this.etapes = [];
    this.etape = null;
    this.vu = null;
    this.montrerPosture();
  }

  nb(anim) { return (this.D.chats[this.nom][anim] || []).length; }

  montrerPosture() {
    [this.anim, this.image] = POSTURES[this.posture] || POSTURES.assis;
    if (this.posture === "debout" && !this.D.chats[this.nom].releve) [this.anim, this.image] = ["lever", 15];   // (la même pose)
    if (this.posture === "debout" && !this.pret.has("releve") && this.pret.has("lever")) [this.anim, this.image] = ["lever", 15];
    this.miroir = TOURNES.has(this.posture) && this.face < 0;
  }

  // « prends telle posture (tourné de tel côté) » devient la suite des transitions à jouer. Pour se retourner, il
  // repasse par l'assis (assis, il est de face).
  deplier(e) {
    const face = e.face || this.face;
    const etapes = [];
    let p = this.posture, f = this.face;
    const suivre = (route) => {
      for (const [q, anim, sens, de] of route) {
        if (de === "assis" && anim === "lever") f = face;
        etapes.push({ k: "clip", anim, sens, posture: q, face: f });
      }
    };
    if (face !== this.face && TOURNES.has(p) && TOURNES.has(e.posture)) { suivre(chemin(p, "assis")); p = "assis"; }
    suivre(chemin(p, e.posture));
    return etapes;
  }

  suivante(t) {
    for (let garde = 0; garde < 30; garde++) {
      if (!this.etapes.length) this.etapes = this.envie(this, t) || [{ k: "tient", duree: 1000 }];
      const e = this.etapes.shift();
      if (e.k === "posture") {
        if (this.scene.reduit) { this.face = e.face || this.face; this.posture = e.posture; this.montrerPosture(); continue; }
        this.etapes.unshift(...this.deplier(e));
        continue;
      }
      if ((e.k === "clip" || e.k === "boucle" || e.k === "marche") && !this.pret.has(e.anim || "marche")) {   // pas encore chargée : on saute
        if (e.posture) { this.posture = e.posture; this.face = e.face || this.face; this.montrerPosture(); }
        if (e.k === "marche") { this.x = e.x; this.posture = "debout"; this.montrerPosture(); }
        continue;
      }
      this.commencer(e, t);
      return;
    }
  }

  commencer(e, t) {
    this.etape = e;
    this.debut = t;
    this.el.dataset.etat = e.k + (e.anim ? ":" + e.anim : "");
    if (e.k === "clip") {
      this.anim = e.anim;
      this.face = e.face ?? this.face;
      this.miroir = DE_COTE.has(e.anim) && this.face < 0;
      this.image = e.sens > 0 ? 0 : this.nb(e.anim) - 1;
    } else if (e.k === "boucle") {
      this.anim = e.anim;
      this.miroir = DE_COTE.has(e.anim) && this.face < 0;
      this.image = (e.decalage || 0) % this.nb(e.anim);
    } else if (e.k === "marche") {
      this.face = e.x >= this.x ? 1 : -1;
      this.anim = "marche";
      this.miroir = this.face < 0;
      this.parcours = 0;
      this.image = 0;
    } else if (e.k === "assis") {
      this.montrerPosture();
      e.t0 = t;
      this.prochain = t + 1200 + Math.random() * 1800;
      this.tete = null;
    } else if (e.k === "toilette") {
      this.anim = "toilette-leche";
      this.miroir = false;
      this.image = 0;
      e.t0 = t;
    }
    e.quand?.(this, t);
  }

  // une image (t en ms) ; dt : le temps depuis la précédente
  avancer(t, dt) {
    const e = this.etape;
    if (!e) return this.suivante(t);
    const ecoule = t - this.debut;
    const k = Math.floor((ecoule * FPS) / 1000);
    if (e.k === "clip") {
      const n = this.nb(e.anim);
      if (k >= n) { this.posture = e.posture; this.montrerPosture(); return this.suivante(t); }
      this.image = e.sens > 0 ? k : n - 1 - k;
    } else if (e.k === "boucle") {
      const n = this.nb(e.anim);
      const i = ((e.decalage || 0) + k) % n;
      // on ne s'arrête qu'en revenant à la première image (là où la boucle rejoint la posture)
      if (ecoule > e.duree && i === 0) return this.suivante(t);
      this.image = i;
    } else if (e.k === "tient") {
      if (ecoule > e.duree) return this.suivante(t);
    } else if (e.k === "marche") {
      const m = this.scene.m;
      const d = e.x - this.x;
      if (Math.abs(d) < 0.5) { this.posture = "debout"; this.montrerPosture(); return this.suivante(t); }
      // la vitesse des pattes : un cycle (32 images) fait avancer de D.cycle mètres
      const pas = Math.min(Math.abs(d), (this.D.cycle * FPS / this.nb("marche")) * m * dt / 1000);
      this.x += Math.sign(d) * pas;
      this.parcours += pas;
      this.image = Math.floor((this.parcours / (this.D.cycle * m)) * this.nb("marche")) % this.nb("marche");
    } else if (e.k === "assis") {
      this.assis(e, t, ecoule);
    } else if (e.k === "toilette") {
      const n = this.nb(this.anim);
      const i = Math.floor(((t - e.t0) * FPS) / 1000);
      if (i < n) this.image = i;
      else if (ecoule > e.duree) { this.posture = "toilette"; this.montrerPosture(); return this.suivante(t); }
      else {   // il relèche, ou de temps en temps se passe la patte sur l'oreille
        e.t0 = t;
        this.anim = this.anim === "toilette-leche" && Math.random() < 0.3 && this.pret.has("toilette-oreille") ? "toilette-oreille" : "toilette-leche";
        this.image = 0;
      }
    }
  }

  // assis : il respire (une boucle), cligne des yeux, tourne la tête de temps en temps
  assis(e, t, ecoule) {
    const tt = this.tete;
    if (tt) {
      const n = this.nb("tourne");
      const i = Math.floor(((t - tt.t0) * FPS) / 1000);
      this.anim = "tourne";
      this.miroir = tt.miroir;
      if (!tt.retour) { this.image = Math.min(i, n - 1); if (i >= n && t > tt.fin) { tt.retour = true; tt.t0 = t; } }
      else if (i < n) this.image = n - 1 - i;
      else { this.tete = null; this.montrerPosture(); e.t0 = t; this.prochain = t + 1500 + Math.random() * 2000; }
      return;
    }
    if (this.anim === "content") {
      if (t > this.prochain) { this.montrerPosture(); e.t0 = t; this.prochain = t + 1500 + Math.random() * 2500; }
      return;
    }
    const n = this.nb("assis");
    const i = Math.floor(((t - e.t0) * FPS) / 1000) % n;
    this.anim = "assis";
    this.miroir = false;
    this.image = i;
    if (i !== 0) return;   // on ne change qu'au début de la boucle (la posture au repos)
    if (ecoule > e.duree) return this.suivante(t);
    if (t < this.prochain) return;
    if (Math.random() < 0.5 || this.scene.reduit || !this.pret.has("tourne")) { this.anim = "content"; this.image = 0; this.prochain = t + 150; }
    else this.tete = { t0: t, fin: t + 900 + Math.random() * 1700, retour: false, miroir: false };
  }

  placer() {
    const fr = this.D.chats[this.nom][this.anim]?.[this.image] || [1, 1, 0.5, 0.9];
    const m = this.scene.m;
    const w = fr[0] * m, h = fr[1] * m;
    const ax = this.miroir ? 1 - fr[2] : fr[2];
    const st = this.el.style;
    const n = `${this.anim}|${this.image}|${this.miroir ? 1 : 0}`;
    if (n !== this.vu) {
      // une autre animation (ou l'autre côté) : l'image d'avant reste dessous et s'efface en un éclair
      const [a0, , m0] = (this.vu || "").split("|");
      const raccord = this.vu && (a0 !== this.anim || m0 !== (this.miroir ? "1" : "0")) && a0 !== "content" && this.anim !== "content";
      if (raccord && !this.scene.reduit) {
        const f = this.fondu;
        f.src = this.img.src;
        if (f.complete && f.naturalWidth) {
          f.classList.toggle("miroir", m0 === "1");
          Object.assign(f.style, { left: st.left, top: st.top, width: st.width, transition: "none", opacity: "1" });
          void f.offsetWidth;
          f.style.transition = "";
          f.style.opacity = "0";
        }
      }
      this.vu = n;
      this.img.src = `${this.dossier}${this.nom}-${this.anim}-${this.image}.webp`;
      this.img.classList.toggle("miroir", this.miroir);
    }
    st.left = (this.x - ax * w).toFixed(1) + "px";
    st.top = (this.scene.sol - fr[3] * h).toFixed(1) + "px";
    st.width = w.toFixed(1) + "px";
  }
}
