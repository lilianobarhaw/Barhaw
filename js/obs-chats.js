// NALA ET SIMBA dans OBS : les deux mascottes vivent en bas de l'écran, sur les écrans de début, de pause et de fin du
// live. Une source navigateur transparente (1920 × 1080, ou 1080 × 1920 debout), à poser par-dessus l'écran.
//   /obs?chats=debut : ils arrivent par les côtés, se baladent, s'assoient, regardent autour, font leur toilette ;
//   /obs?chats=pause : plus calmes, ils font souvent la sieste (et s'étirent en se réveillant) ;
//   /obs?chats=fin   : ils se baladent encore un peu, puis finissent souvent par dormir.
//   ?taille=<0,5 à 2> (1 sans rien : un chat assis fait environ un quart de la hauteur) · ?sol=<px> (la ligne du sol, en
//   pixels d'une source de 1080 de haut au-dessus du bas ; 26 sans rien) · ?essai=chats : comme ?chats=debut.
// Les images : img/vie/obs/ (outils/blender/vie_images.py), 30 par seconde, avec de vraies transitions (js/vie-chats.js).
import { chargerVie, prechargerAnims, ChatVie } from "/js/vie-chats.js";

const BASE = "/img/vie/";
const DOSSIER = BASE + "obs/";
const ENVIES = {   // ce qu'ils ont envie de faire, selon l'écran (des poids)
  debut: { balade: 40, assis: 22, toilette: 14, etire: 9, sieste: 6, rejoindre: 9 },
  pause: { balade: 14, assis: 18, toilette: 14, etire: 9, sieste: 38, rejoindre: 7 },
  fin: { balade: 28, assis: 22, toilette: 13, etire: 9, sieste: 20, rejoindre: 8 },
};
const hasard = (a, b) => a + Math.random() * (b - a);

export async function demarrer({ scene: obs, P }) {
  const ECRAN = ENVIES[P.get("chats")] ? P.get("chats") : "debut";
  const TAILLE = Math.max(0.5, Math.min(2, Number(P.get("taille")) || 1));
  const SOL = Math.max(0, Math.min(400, Number(P.get("sol") ?? 26) || 0));
  const D = await chargerVie(BASE);
  if (!D) return;
  const pret = new Set();
  await prechargerAnims(D, DOSSIER, ["marche", "lever", "assis", "content"], pret);

  const racine = document.createElement("div");
  racine.className = "obs-chats";
  obs.append(racine);
  const scene = { racine, m: 190, sol: 1000, reduit: false };
  let W = 1920;
  function mesurer() {
    W = innerWidth;
    const H = innerHeight;
    const u = H >= W ? W / 1080 : H / 1080;
    scene.m = 190 * u * TAILLE;
    scene.sol = H - SOL * u;
  }
  mesurer();
  addEventListener("resize", mesurer);
  const marge = () => 1.0 * scene.m;
  const ecart = () => 1.9 * scene.m;   // la place qu'il faut entre les deux chats

  const autreDe = (c) => chats.find((o) => o !== c);
  // un endroit libre : loin de l'autre (là où il est et là où il va), sans lui passer dessus
  function libre(c, x, o) {
    if (x < marge() || x > W - marge()) return false;
    if (!o) return true;
    const pres = (a) => Math.abs(x - a) < ecart();
    const entre = (a) => (a - c.x) * (a - x) < 0 && Math.abs(a - c.x) > 0.5 * scene.m;
    return !pres(o.x) && !pres(o.cible ?? o.x) && !entre(o.x) && !entre(o.cible ?? o.x);
  }
  const sAsseoir = (duree) => [{ k: "posture", posture: "assis" }, { k: "assis", duree }];
  const aller = (c, x) => [{ k: "posture", posture: "debout", face: x >= c.x ? 1 : -1 }, { k: "marche", x }];
  const reveil = () => [{ k: "posture", posture: "eveille" }, { k: "tient", duree: hasard(600, 1400) }, { k: "posture", posture: "debout" },
    ...(Math.random() < 0.6 && pret.has("etire") ? [{ k: "tient", duree: 200 }, { k: "clip", anim: "etire", sens: 1, posture: "debout" }] : [])];

  function envie(c) {
    const o = autreDe(c);
    const poids = ENVIES[ECRAN];
    const somme = Object.values(poids).reduce((a, b) => a + b, 0);
    let r = Math.random() * somme;
    let choix = "assis";
    for (const [k, p] of Object.entries(poids)) { if ((r -= p) < 0) { choix = k; break; } }
    let plan = null;
    if (choix === "balade") {
      for (let i = 0; i < 25 && !plan; i++) {
        const x = hasard(marge(), W - marge());
        if (Math.abs(x - c.x) > 2.2 * scene.m && libre(c, x, o)) plan = [...aller(c, x), ...sAsseoir(hasard(2500, 6000))];
      }
    } else if (choix === "toilette" && ["toilette-leve", "toilette-leche"].every((a) => pret.has(a))) {
      plan = [{ k: "posture", posture: "toilette" }, { k: "toilette", duree: hasard(4000, 8000) }, ...sAsseoir(hasard(1500, 3000))];
    } else if (choix === "etire" && pret.has("etire")) {
      plan = [{ k: "posture", posture: "debout", face: Math.random() < 0.5 ? 1 : -1 }, { k: "tient", duree: 300 },
        { k: "clip", anim: "etire", sens: 1, posture: "debout" }, { k: "tient", duree: 400 }, ...sAsseoir(hasard(2000, 4000))];
    } else if (choix === "sieste" && ["coucher", "dodo", "reveil", "releve"].every((a) => pret.has(a))) {
      const long = ECRAN === "pause" ? hasard(15000, 35000) : hasard(8000, 20000);
      plan = [{ k: "posture", posture: "couche", face: c.x < W / 2 ? 1 : -1 }, { k: "boucle", anim: "dodo", duree: long },
        ...reveil(), ...sAsseoir(hasard(2000, 4000))];
    } else if (choix === "rejoindre" && o && o.etape?.k !== "marche") {
      const cote = c.x < o.x ? -1 : 1;
      const x = o.x + cote * 2.0 * scene.m;
      if (libre(c, x, null) && Math.abs(x - c.x) > 0.8 * scene.m) plan = [...aller(c, x), ...sAsseoir(hasard(4000, 8000))];
    }
    return plan || sAsseoir(hasard(3000, 7000));
  }

  const chats = [];
  for (const nom of ["nala", "simba"]) {
    const c = new ChatVie(scene, nom, { D, dossier: DOSSIER, pret, envie, posture: "debout", face: nom === "nala" ? 1 : -1 });
    // ils arrivent par les côtés
    c.x = nom === "nala" ? -1.4 * scene.m : W + 1.4 * scene.m;
    c.etapes = [{ k: "marche", x: nom === "nala" ? W * 0.3 : W * 0.7 }, ...sAsseoir(hasard(2500, 4500))];
    chats.push(c);
  }
  // là où chacun sera à la fin de ce qu'il a prévu (l'autre évite d'y aller)
  const suivre = (c) => { const m = [c.etape, ...c.etapes].filter((s) => s?.k === "marche").pop(); c.cible = m ? m.x : c.x; };

  let dernierT = 0;
  function boucle() {
    const t = performance.now();
    const dt = Math.min(80, t - (dernierT || t));
    dernierT = t;
    for (const c of chats) {
      const avant = c.etape;
      c.avancer(t, dt);
      if (c.etape !== avant) suivre(c);
      // l'autre lui coupe la route : il s'arrête et s'assoit
      const o = autreDe(c);
      if (c.etape?.k === "marche" && o && Math.abs(o.x - c.x) < 1.6 * scene.m && (o.x - c.x) * (c.etape.x - c.x) > 0) {
        c.posture = "debout";
        c.montrerPosture();
        c.etapes = sAsseoir(hasard(2000, 4000));
        c.suivante(t);
        suivre(c);
      }
      c.placer();
    }
    requestAnimationFrame(boucle);
  }
  racine.classList.add("pret");
  requestAnimationFrame(boucle);
  // le reste se charge tranquillement après : en attendant, ils ne le font pas
  prechargerAnims(D, DOSSIER, ["releve", "coucher", "reveil", "dodo", "tourne", "toilette-leve", "toilette-leche", "toilette-oreille", "etire"], pret);
}
