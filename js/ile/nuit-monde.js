// LE MONDE DE L'ACCUEIL. Tout ce qui fabrique l'île et la dessine ; rien ici ne touche à la page. Il tourne dans un fil à part (nuit-fil.js),
// avec sa propre toile : pendant qu'il travaille, la page défile sans jamais s'arrêter. Un navigateur qui ne sait pas faire cela
// l'appelle directement (nuit-page.js). La page et lui se parlent par petits messages.
//   il reçoit : p (où en est la nuit), saut (y aller d'un coup), taille, souris, monde (combien de lanternes), live, son
//   il dit    : k (où en est la préparation), pret, arrive (le saut est fait), s et a (un bruit à jouer), lent (la machine ne suit pas)
import { creerJeu } from "./partie.js"; import { creerNuit } from "./nuit.js"; import { decoder } from "../pirate-code.js";

const IMAGE = globalThis.requestAnimationFrame ? (f) => requestAnimationFrame(f) : (f) => setTimeout(() => f(performance.now()), 16), souffler = () => new Promise((r) => setTimeout(r, 0));

export function creerMonde(toile, { q, taille, p = 0, brouillon = "" }, dire) {
  let vers = p, faire = null, sonore = false, saut = 0; const avant = [];
  const M = { jeu: null, nuit: null, recevoir(m) { if (faire) return faire(m); if (m.p !== undefined || m.saut !== undefined) vers = m.saut ?? m.p; else avant.push(m); } };
  M.fini = (async () => {
    const j = M.jeu = await creerJeu(toile, { qualite: q, progres: (k) => dire({ k: k * 0.9 }), racine: "/" }); j.taille(...taille);
    // les bruits se jouent dans la page (elle seule a droit au son) : on lui dit lesquels, et d'où ils viennent
    const relais = (nom, f = (a) => a) => { j.sons[nom] = (...a) => { if (sonore) dire({ s: nom, a: f(a) }); }; }; relais("bruit", ([n, o, v, r]) => [n, o ? { x: o.x, y: o.y, z: o.z } : null, v, r]); for (const n of ["musique", "ambiance", "ecouter", "sousLEau"]) relais(n);
    await j.chauffer(); dire({ k: 0.93 });
    const n = M.nuit = await creerNuit(j, { reduit: q === "legere" }); let moi = null; try { moi = decoder(brouillon); } catch { /* pas encore de pirate */ } if (moi) n.veillee.installer([null, null, null, moi]);
    n.sauter(vers); if (j.rendu.compileAsync) await j.rendu.compileAsync(j.scene, j.camera).catch(() => {});
    for (let i = 0; i < 8; i++) { if (Math.abs(vers - n.p) > 0.01) n.sauter(vers); j.image_(performance.now()); j.lumiere.rebondir(j.rendu, 36); await souffler(); }
    faire = (m) => {
      if (m.p !== undefined) n.aller(m.p); if (m.saut !== undefined) { n.sauter(m.saut); saut = 7; } if (m.taille) j.taille(...m.taille); if (m.souris) [n.souris.x, n.souris.y] = m.souris;
      if (m.monde !== undefined) n.monde = Math.min(320, m.monde); if (m.live !== undefined) j.enLive = m.live; if (m.son !== undefined) sonore = m.son;
    }; avant.forEach(faire); n.sauter(vers);
    // chaque image, au pas de l'écran ; après un saut, on prévient la page quand la lumière est posée
    // la machine suit-elle ? on compte neuf secondes d'images qui se suivent ; un onglet caché, que le navigateur endort, ne compte pas
    let actif = 0, images = 0, der = 0; const juger = (t) => { const d = t - der; der = t; if (actif > 9000 || !(d > 0 && d < 260)) return; actif += d; images++; if (actif > 9000 && images / actif * 1000 < 21) { j.arrete = true; dire({ lent: true }); } };
    const tour = (t) => { IMAGE(tour); if (j.arrete || !j.cadence.oui(t)) return; j.image_(t); juger(t); if (saut && --saut === 0) dire({ arrive: true }); }; IMAGE(tour);
    dire({ k: 1, pret: true });
  })();
  return M;
}
