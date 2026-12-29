// LE FIL À PART : un deuxième ouvrier du navigateur, qui fabrique et dessine le monde de l'accueil pendant que la page reste libre.
// Il mesure d'abord la force de la machine ; si elle est trop juste, il le dit, et la nuit se passe en images.
import { mesurerForce, imagePour } from "./force.js";

const dire = (m) => postMessage(m), rate = (e) => dire({ rate: String(e?.message || e) }), file = []; let monde = null;
const programme = import("./nuit-monde.js"); programme.catch(() => {}); // il se charge pendant la mesure
onmessage = ({ data: m }) => {
  if (m.mesurer) { let q = m.q; if (!q) { q = imagePour(mesurerForce(), ...m.mesurer); if (q && m.legere) q = "legere"; } dire({ q: q || null }); }
  else if (m.toile) programme.then(({ creerMonde }) => { monde = creerMonde(m.toile, m, dire); file.forEach(monde.recevoir); monde.fini.catch(rate); }).catch(rate);
  else if (monde) monde.recevoir(m); else file.push(m);
};
