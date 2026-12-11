// Le bas du site : Nala et Simba dorment sur la dernière ligne (le haut du pied de page), l'un en face de l'autre. Quand
// on arrive tout en bas, l'un des deux se réveille, lève la tête, se relève, s'étire et se recouche (une fois par
// visite du bas, chacun son tour). Un clic sur un chat qui dort le réveille aussi. Pendant le live de Liliano, ils sont
// assis de dos devant une petite télé « EN LIVE » : la télé est un lien vers la chaîne Twitch.
// Les images : img/vie/site/ (outils/blender/vie_images.py). ?chats-live=1 dans l'adresse : la télé, pour essayer.
import { chargerVie, prechargerAnims, prechargerImage, ChatVie } from "/js/vie-chats.js";

const BASE = "/img/vie/";
const DOSSIER = BASE + "site/";
const TWITCH = "https://www.twitch.tv/lilianobarhaw";
const reduit = matchMedia("(prefers-reduced-motion: reduce)");
const REVEIL = ["reveil", "releve", "etire", "coucher"];

export async function demarrerPiedChats(pied) {
  const D = await chargerVie(BASE);
  if (!D) return;
  const pret = new Set();
  await prechargerAnims(D, DOSSIER, ["dodo"], pret);

  const racine = document.createElement("div");
  racine.className = "pied-chats";
  pied.prepend(racine);
  const scene = { racine, m: 90, sol: 0, reduit: reduit.matches };
  const essaiLive = new URLSearchParams(location.search).get("chats-live") === "1";
  let live = essaiLive || document.documentElement.dataset.live === "1";
  let mode = null;            // « dodo » ou « tele »
  let visible = false, rafId = 0, dernierT = 0, dernierReveil = 0, tour = Math.random() < 0.5 ? 0 : 1;

  // la télé : l'image, et son écran « EN LIVE » par-dessus (le tout est un lien)
  const tele = document.createElement("a");
  tele.className = "pied-tele";
  tele.href = TWITCH;
  tele.target = "_blank";
  tele.rel = "noopener";
  tele.setAttribute("aria-label", "Liliano est en live : regarder sur Twitch");
  tele.hidden = true;
  const teleImg = document.createElement("img");
  teleImg.alt = "";
  teleImg.decoding = "async";
  const ecran = document.createElement("span");
  ecran.className = "pied-tele-ecran";
  ecran.innerHTML = '<b><i aria-hidden="true"></i>EN LIVE</b><small>Regarder</small>';
  tele.append(teleImg, ecran);
  racine.append(tele);

  // chaque chat : il dort (une longue boucle) ; « reveil » : on lui demande de se réveiller
  // (au tout début, Simba ne respire pas en même temps que Nala ; après un réveil, la boucle repart de la posture couchée)
  const dodo = (c) => [{ k: "boucle", anim: "dodo", duree: 600000, decalage: c.dejaDormi ? 0 : (c.dejaDormi = true, c.nom === "simba" ? 22 : 0) }];
  const envie = (c) => {
    if (mode === "tele") return [{ k: "boucle", anim: "tv", duree: 600000, decalage: c.nom === "simba" ? 17 : 0 }];
    if (c.reveil) {
      c.reveil = false;
      return [{ k: "posture", posture: "eveille" }, { k: "tient", duree: 900 }, { k: "posture", posture: "debout" }, { k: "tient", duree: 250 },
        { k: "clip", anim: "etire", sens: 1, posture: "debout", face: c.face }, { k: "tient", duree: 350 }, { k: "posture", posture: "couche" }, ...dodo(c)];
    }
    return dodo(c);
  };
  const chats = ["nala", "simba"].map((nom) => new ChatVie(scene, nom, {
    D, dossier: DOSSIER, pret, envie, face: nom === "nala" ? 1 : -1, posture: "couche",
    libelle: nom === "nala" ? "Réveiller Nala" : "Réveiller Simba",
  }));
  for (const c of chats) c.el.addEventListener("click", () => reveiller(c));

  function reveiller(c) {
    if (mode !== "dodo" || scene.reduit || !REVEIL.every((a) => pret.has(a))) return;
    if (c.etape?.anim !== "dodo") return;   // il est déjà debout
    dernierReveil = performance.now();
    c.reveil = true;
    c.etape.duree = 0;   // la boucle s'arrête à sa première image (couché, comme au début du réveil)
  }

  function mesurer() {
    const W = racine.clientWidth;
    scene.m = Math.max(58, Math.min(92, W / 13));
    racine.style.height = Math.round(scene.m * 2.0) + "px";
    scene.sol = racine.clientHeight - 2;
    const cx = W / 2;
    for (const c of chats) c.x = cx + D.places[c.nom].x * scene.m;
    if (D.tele) {   // la télé est derrière les chats, juste un peu plus haut (et un peu plus grande qu'au rendu : on la voit bien)
      const [w, h, ax, ay] = D.tele.dims;
      const p = D.places.tele;
      const k = p.s * 1.28;
      const L = w * scene.m * k, Hh = h * scene.m * k;
      Object.assign(tele.style, { left: (cx + p.x * scene.m - ax * L).toFixed(1) + "px", top: (scene.sol + p.y * 0.35 * scene.m - ay * Hh).toFixed(1) + "px", width: L.toFixed(1) + "px" });
      const [x0, y0, x1, y1] = D.tele.ecran;
      Object.assign(ecran.style, { left: x0 * 100 + "%", top: y0 * 100 + "%", width: (x1 - x0) * 100 + "%", height: (y1 - y0) * 100 + "%", fontSize: ((x1 - x0) * L * 0.135).toFixed(1) + "px" });
    }
    for (const c of chats) c.placer();
  }

  // dormir ou regarder la télé (un fondu entre les deux)
  async function choisirMode() {
    const voulu = live && D.tele ? "tele" : "dodo";
    if (voulu === mode) return;
    if (voulu === "tele") {
      await Promise.all([prechargerAnims(D, DOSSIER, ["tv"], pret), prechargerImage(DOSSIER + "tele.webp")]);
      teleImg.src = DOSSIER + "tele.webp";
    }
    const premier = mode === null;
    if (!premier) {
      racine.classList.add("change");
      await new Promise((ok) => setTimeout(ok, 450));
    }
    mode = voulu;
    tele.hidden = mode !== "tele";
    racine.classList.toggle("en-live", mode === "tele");
    for (const c of chats) {
      c.posture = mode === "tele" ? "tv" : "couche";
      c.reveil = false;
      c.etapes = [];
      c.etape = null;
      c.el.setAttribute("aria-label", mode === "tele" ? `${c.nom === "nala" ? "Nala" : "Simba"} regarde le live` : `Réveiller ${c.nom === "nala" ? "Nala" : "Simba"}`);
      c.montrerPosture();
      c.suivante(performance.now());
      c.placer();
    }
    racine.classList.remove("change");
    relancer();
  }

  function boucle() {
    rafId = 0;
    if (!visible) return;
    const t = performance.now();
    const dt = Math.min(80, t - (dernierT || t));
    dernierT = t;
    for (const c of chats) {
      if (!scene.reduit) c.avancer(t, dt);
      c.placer();
    }
    rafId = requestAnimationFrame(boucle);
  }
  function relancer() {
    if (!rafId && visible) { dernierT = 0; rafId = requestAnimationFrame(boucle); }
  }

  mesurer();
  await choisirMode();
  mesurer();
  racine.classList.add("pret");
  addEventListener("resize", mesurer, { passive: true });
  document.addEventListener("barhaw:live", (e) => { live = essaiLive || Boolean(e.detail); choisirMode(); });
  // en arrivant tout en bas : l'un des deux se réveille (chacun son tour, pas plus d'une fois toutes les 20 s) ; si
  // les images du réveil ne sont pas encore là, il attend qu'elles arrivent
  let attente = false;
  function essayerReveil() {
    if (!attente || !visible || mode !== "dodo" || !REVEIL.every((a) => pret.has(a))) return;
    attente = false;
    setTimeout(() => { if (visible) { reveiller(chats[tour]); tour = 1 - tour; } }, 900);
  }
  // les images du réveil, tranquillement après
  (window.requestIdleCallback || setTimeout)(() => prechargerAnims(D, DOSSIER, REVEIL, pret).then(essayerReveil));

  const io = new IntersectionObserver((e) => {
    const vu = e[0].isIntersecting && !document.hidden;
    if (vu !== visible) { visible = vu; relancer(); }
    // (les chats de l'arbre et du coin sont descendus ici : on les cache pendant qu'on voit ceux du bas)
    document.body.classList.toggle("pied-chats-visible", e[0].intersectionRatio > 0.3);
    if (e[0].intersectionRatio >= 0.5 && performance.now() - dernierReveil > 20000) { attente = true; essayerReveil(); }
  }, { threshold: [0, 0.3, 0.5, 1] });
  io.observe(pied);
}
