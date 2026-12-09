// LA CARTE « EN CE MOMENT » : ce que le streameur écoute sur Spotify (le titre, l'artiste, la pochette, le temps du son),
// dans le style Néon de Barhaw. La même carte dans la page OBS (/obs?musique=<code>, js/obs-musique.js) et dans l'aperçu de
// la page /spotify (js/spotify.js). Elle apparaît quand un son joue, dit « en pause » un moment, puis s'en va.
// Tout est en « em » : la page qui l'affiche règle la taille (1em = 10 px d'une source de 600 px de large).
// L'état reçu : { id, t (titre), a (artiste), i (pochette, https://i.scdn.co/image/…), d (durée, ms), p (où il en est, ms),
// joue } ou null (rien ne joue).

const IMAGE = /^https:\/\/i\.scdn\.co\/image\/[0-9a-f]{40}$/;
const el = (balise, classe, ...enfants) => {
  const n = document.createElement(balise);
  if (classe) n.className = classe;
  for (const e of enfants) if (e !== null && e !== undefined && e !== false) n.append(e);
  return n;
};
const minutes = (ms) => { const s = Math.max(0, Math.floor((Number(ms) || 0) / 1000)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`; };

export function creerCarteMusique(racine, { pause = 4_000 } = {}) {
  const img = el("img", "mu-img");
  img.alt = "";
  img.referrerPolicy = "no-referrer";
  img.decoding = "async";
  const sansImage = el("span", "mu-sans", "♪");
  const eq = el("span", "mu-eq", el("i"), el("i"), el("i"), el("i"));
  const pochette = el("div", "mu-pochette", sansImage, img, eq);
  const etiquette = el("span", "mu-etat", "En ce moment");
  const tete = el("p", "mu-tete", etiquette, el("span", "mu-source", "sur Spotify"));
  const titreTexte = el("span", "mu-defile");
  const titre = el("p", "mu-titre", titreTexte);
  const artiste = el("p", "mu-artiste");
  const rempli = el("i");
  const barre = el("div", "mu-barre", rempli);
  const pos = el("span", "", "0:00");
  const duree = el("span", "", "0:00");
  const temps = el("p", "mu-temps", pos, duree);
  const textes = el("div", "mu-textes", tete, titre, artiste, barre, temps);
  const carte = el("div", "mu", pochette, textes);
  carte.setAttribute("aria-hidden", "true");
  racine.append(carte);

  let courant = null; // l'état affiché
  let recu = 0; // quand il est arrivé (pour avancer le temps entre deux nouvelles)
  let cache = null; // le minuteur qui cache la carte (pause, plus rien)
  let image = "";
  let anim = 0;

  function position() {
    if (!courant) return 0;
    const p = courant.p + (courant.joue ? performance.now() - recu : 0);
    return courant.d ? Math.min(courant.d, p) : p;
  }
  function tic() {
    anim = 0;
    if (!courant) return;
    const p = position();
    pos.textContent = minutes(p);
    rempli.style.transform = `scaleX(${courant.d ? Math.min(1, p / courant.d) : 0})`;
    if (courant.joue) anim = requestAnimationFrame(tic);
  }
  // un titre trop long défile doucement (d'un bout à l'autre, avec une pause à chaque bout)
  function defiler() {
    titre.classList.remove("long");
    titreTexte.style.removeProperty("--decalage");
    requestAnimationFrame(() => {
      const trop = titreTexte.scrollWidth - titre.clientWidth;
      if (trop > 4) {
        titreTexte.style.setProperty("--decalage", `-${trop}px`);
        titreTexte.style.setProperty("--duree", `${Math.max(6, 4 + trop / 30)}s`);
        titre.classList.add("long");
      }
    });
  }
  function montrer() { clearTimeout(cache); cache = null; carte.classList.add("vu"); }
  function cacherDans(ms) {
    if (cache || !carte.classList.contains("vu")) return;
    cache = setTimeout(() => { cache = null; carte.classList.remove("vu"); }, ms);
  }

  function maj(e) {
    cancelAnimationFrame(anim);
    anim = 0;
    if (!e || typeof e !== "object" || !e.t) {
      // plus rien ne joue : la carte s'en va (le dernier son reste dedans, pour le fondu)
      if (courant) courant = { ...courant, joue: false };
      carte.classList.remove("joue");
      cacherDans(1_500);
      return;
    }
    const nouveau = !courant || e.id !== courant.id;
    const avantJoue = Boolean(courant?.joue);
    courant = { id: String(e.id || e.t), t: String(e.t), a: String(e.a || ""), d: Math.max(0, Number(e.d) || 0), p: Math.max(0, Number(e.p) || 0), joue: Boolean(e.joue) };
    recu = performance.now();
    if (nouveau) {
      titreTexte.textContent = courant.t;
      artiste.textContent = courant.a;
      duree.textContent = minutes(courant.d);
      const lien = IMAGE.test(String(e.i || "")) || /^data:image\/svg\+xml,/.test(String(e.i || "")) ? String(e.i) : "";
      if (lien !== image) {
        image = lien;
        img.hidden = !lien;
        sansImage.hidden = Boolean(lien);
        if (lien) img.src = lien; else img.removeAttribute("src");
      }
      if (carte.classList.contains("vu")) {
        carte.classList.remove("change");
        void carte.offsetWidth; // (relance l'animation d'arrivée)
        carte.classList.add("change");
      }
      defiler();
    }
    carte.classList.toggle("joue", courant.joue);
    etiquette.textContent = courant.joue ? "En ce moment" : "En pause";
    // un son qui joue : la carte est là. Il vient de se mettre en pause : « En pause » un moment, puis elle s'en va (et
    // reste partie tant que la pause dure, même si le bot redit « en pause »). Un son arrivé déjà en pause : rien.
    if (courant.joue) montrer();
    else if (avantJoue) { montrer(); if (pause >= 0) cacherDans(pause); }
    tic();
  }

  // un exemple en boucle (sons et pochettes inventés), pour placer la source ou montrer la carte
  function demo() {
    const pochetteEssai = (a, b, c) => `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient></defs><rect width="100" height="100" fill="url(#g)"/><circle cx="62" cy="40" r="22" fill="none" stroke="${c}" stroke-width="3" opacity=".85"/><circle cx="40" cy="62" r="14" fill="${c}" opacity=".35"/></svg>`)}`;
    const sons = [
      { id: "essai1", t: "Nuit sur la plage", a: "Les Mouettes", i: pochetteEssai("#ff4f9a", "#6f22c9", "#ffd6ec"), d: 196_000 },
      { id: "essai2", t: "Soleil de minuit (version longue, en direct de la mer)", a: "Kora & Lune", i: pochetteEssai("#ffcf5c", "#c2286e", "#fff2f8"), d: 248_000 },
      { id: "essai3", t: "Comète à Lille", a: "Pépite", i: pochetteEssai("#55ccff", "#9b4dff", "#e8f6ff"), d: 171_000 },
    ];
    let k = 0;
    const suivant = () => {
      const s = sons[k % sons.length];
      k += 1;
      maj({ ...s, p: 41_000, joue: true });
      setTimeout(() => maj({ ...s, p: 53_000, joue: false }), 12_000); // une pause
      setTimeout(() => maj({ ...s, p: 53_000, joue: true }), 14_000);
      setTimeout(suivant, 20_000);
    };
    suivant();
  }

  return { element: carte, maj, demo, courant: () => courant && { ...courant, position: position() } };
}
