// L'AMI DESSINÉ À CÔTÉ DE TOI : la page OBS /obs?perso=<code> (le lien secret donné par /perso lien sur Discord), une source
// navigateur de 1920 × 1080 posée juste au-dessus de la caméra. Un ami relié à un perso entre dans le même vocal Discord que
// le streamer : son dessin arrive par la gauche, s'assoit sur sa chaise, et parle quand l'ami parle ; il quitte le vocal : le
// dessin se lève et s'en va. Tout vient du bot par son serveur en direct (wss://…/perso, l'adresse est dans /api/public) : qui
// est là, et la forme de la bouche (quatre octets, 25 fois par seconde au plus) ; jamais de son. Le dessin : js/perso-moteur.js.
// Le placer : dans OBS, clic droit sur la source → « Interagir », puis glisser le perso, la molette pour sa taille (gardé dans
// ce navigateur d'OBS). Ou dans l'adresse : ?x= · ?y= · ?taille= (0,9 au départ) · ?lumiere= (1 au départ).
// ?essai=perso : il entre, parle, rigole et repart, en boucle, sans le bot. /perso essai sur Discord : la même chose, une fois.

import { creerPerso, PLACE } from "/js/perso-moteur.js";

const CODE = /^[A-Za-z0-9]{20,40}$/;
const DESSINS = { veyzo: "/img/perso/veyzo" }; // les persos qui ont leurs images
const GARDE = "barhaw-perso-place";
const DEPART = 2_500; // une coupure de Discord plus courte que ça : il ne se lève pas
const lire = async (adresse) => { try { const r = await fetch(adresse, { headers: { Accept: "application/json" }, cache: "no-store" }); return await r.json(); } catch { return null; } };
const borne = (x, a, b) => Math.max(a, Math.min(b, x));
const el = (balise, classe, ...enfants) => {
  const n = document.createElement(balise);
  if (classe) n.className = classe;
  for (const e of enfants) if (e !== null && e !== undefined && e !== false) n.append(e);
  return n;
};
const bouton = (texte, f) => { const b = el("button", "", texte); b.type = "button"; b.addEventListener("click", f); return b; };

// une voix inventée, pour l'essai : des syllabes, des pauses entre deux phrases
export function voixDEssai(hasard = Math.random) {
  let fin = 0;
  let forme = 0;
  let force = 0;
  let syllabes = 0;
  return (t) => {
    if (t >= fin) {
      if (forme) { forme = 0; fin = t + (syllabes > 0 ? 0.03 + hasard() * 0.05 : 0.35 + hasard() * 0.5); if (syllabes <= 0) syllabes = 5 + Math.floor(hasard() * 9); }
      else { syllabes -= 1; forme = [2, 2, 4, 3, 1, 2, 4][Math.floor(hasard() * 7)]; force = 0.45 + hasard() * 0.5; fin = t + 0.08 + hasard() * 0.12; }
    }
    return [forme, forme ? force : 0];
  };
}

export function demarrer({ scene, P }) {
  const SEUL = (P.get("essai") || "").toLowerCase() === "perso";
  const code = CODE.test(P.get("perso") || "") ? P.get("perso") : "";
  const DANS_OBS = Boolean(window.obsstudio);
  const toile = el("canvas", "perso-toile");
  scene.append(toile);
  const tailler = () => { const l = Math.max(320, Math.min(2560, window.innerWidth)); const h = Math.round((l * window.innerHeight) / Math.max(1, window.innerWidth)); if (toile.width !== l || toile.height !== h) { toile.width = l; toile.height = h; } };
  tailler();
  window.addEventListener("resize", tailler);

  // ---------- le perso ----------
  let perso = null; // le pantin de js/perso-moteur.js
  let quel = ""; // le nom de ses images
  let rate = "";
  let chargement = null;
  async function charger(nom) {
    if (perso && quel === nom) return perso;
    if (chargement) return chargement;
    chargement = creerPerso({ toile, dossier: DESSINS[nom] }).then((p) => { perso = p; quel = nom; rate = ""; poserPlace(); reveiller(); return p; }, (e) => { rate = String(e?.message || e); setTimeout(() => { chargement = null; suivre(); }, 15_000); return null; }).finally(() => { if (!rate) chargement = null; majAide(); });
    return chargement;
  }

  // ---------- sa place, gardée dans le navigateur d'OBS ----------
  const nombre = (cle, defaut, a, b) => { const v = P.get(cle); if (v === null || v === "") return defaut; const n = Number(String(v).replace(",", ".")); return Number.isFinite(n) ? borne(n, a, b) : defaut; };
  const cadrer = (p) => ({ x: borne(Number(p?.x ?? PLACE.x), -900, 1900), y: borne(Number(p?.y ?? PLACE.y), -900, 2600), taille: borne(Number(p?.taille ?? PLACE.taille), 0.2, 2), lumiere: borne(Number(p?.lumiere ?? PLACE.lumiere), 0.4, 1.2) });
  function lirePlace() {
    let g = null;
    try { g = JSON.parse(localStorage.getItem(GARDE) || "null"); } catch { /* rien de gardé */ }
    const p = cadrer(g && typeof g === "object" ? g : PLACE);
    return cadrer({ x: nombre("x", p.x, -900, 1900), y: nombre("y", p.y, -900, 2600), taille: nombre("taille", p.taille, 0.2, 2), lumiere: nombre("lumiere", p.lumiere, 0.4, 1.2) });
  }
  let place = lirePlace();
  function poserPlace() { if (perso) Object.assign(perso.place, place); reveiller(); }
  function garderPlace(p) { place = cadrer(p); poserPlace(); try { localStorage.setItem(GARDE, JSON.stringify(place)); } catch { /* OBS ne garde rien : il faudra le refaire */ } majAide(); }

  // ---------- qui est là, et ce qu'on montre ----------
  let la = null; // l'ami du vocal : { n, p, nom }
  let arrive = 0; // quand il est arrivé
  let parti = 0; // quand il est parti (0 : il est là)
  let essai = null; // { debut, voix, faits } : la démonstration
  let montre = false; // le réglage : on le montre assis, même sans personne
  let bouches = 0; // l'heure de la dernière bouche reçue
  let cachee = false;
  const maintenant = () => performance.now();
  function suivre() {
    const veut = essai ? essai.p : la && !parti ? la.p : montre ? Object.keys(DESSINS)[0] : "";
    if (veut && DESSINS[veut] && (!perso || quel !== veut)) { if (!chargement) charger(veut).then((p) => { if (p) suivre(); }); return; }
    if (!perso) return;
    if (essai) return; // la démonstration fait ses entrées et ses sorties elle-même
    if (veut) {
      // il est arrivé pendant que la source était cachée : on le trouve déjà assis
      if (perso.etat().phase === "absent") perso.entrer(montre || (la && maintenant() - arrive > 6_000));
    } else if (perso.etat().phase !== "absent") perso.partir(cachee);
    reveiller();
  }
  function lancerEssai(p = Object.keys(DESSINS)[0]) {
    essai = { p: DESSINS[p] ? p : Object.keys(DESSINS)[0], debut: 0, voix: voixDEssai(), faits: new Set() };
    montre = false;
    charger(essai.p).then((x) => { if (x && essai) { x.partir(true); essai.debut = maintenant(); reveiller(); } });
    majAide();
  }
  const ACTES = [[0, (p) => p.entrer()], [5.2, (p) => p.geste("main", 3)], [9.2, (p) => p.regard("surpris", 1.8)], [11, (p) => p.geste("pointe", 1.7)], [13.4, (p) => p.geste("rire", 2.2)], [16.2, (p) => p.regard("nous", 1.6)], [18.4, (p) => p.geste("main", 2)], [22, (p) => p.partir()]];
  function jouerEssai() {
    if (!essai?.debut) return;
    const t = (maintenant() - essai.debut) / 1000;
    for (const [quand, f] of ACTES) if (t >= quand && !essai.faits.has(quand)) { essai.faits.add(quand); f(perso); }
    const [f, k] = (t > 4.4 && t < 13.2) || (t > 17 && t < 21.4) ? essai.voix(t) : [0, 0];
    perso.parler(f, k);
    if (t > 26) { essai = null; if (SEUL) setTimeout(() => lancerEssai(), 1_500); else suivre(); majAide(); }
  }

  // ---------- l'image : seulement quand il y a quelqu'un à dessiner ----------
  let tourne = false;
  let avant = 0;
  let duree = 0;
  let vide = true;
  function reveiller() { if (!tourne && perso) { tourne = true; avant = maintenant(); requestAnimationFrame(image); } }
  function image() {
    const t = maintenant();
    const dt = Math.min(0.1, (t - avant) / 1000);
    avant = t;
    if (parti && t - parti > DEPART) { la = null; parti = 0; suivre(); majAide(); }
    if (essai) jouerEssai();
    perso.avancer(dt);
    const absent = perso.etat().phase === "absent";
    if (!absent || !vide) perso.dessiner();
    vide = absent;
    duree = duree ? duree * 0.95 + (maintenant() - t) * 0.05 : maintenant() - t;
    if (absent && !essai && !parti) { tourne = false; return; }
    requestAnimationFrame(image);
  }

  // ---------- le bot ----------
  let ws = null;
  let adresse = "";
  let lu = false;
  let branche = false;
  let inconnu = false;
  let vocal = false;
  let entend = false;
  let essais = 0;
  let vu = 0;
  let minuteur = null;
  function surPresence(m) {
    vocal = Boolean(m.v);
    entend = Boolean(m.o);
    const x = (Array.isArray(m.l) ? m.l : []).find((a) => DESSINS[a?.p]);
    if (x) {
      if (!la || la.n !== x.n) arrive = maintenant();
      la = { n: Number(x.n) || 0, p: x.p, nom: String(x.nom || "").slice(0, 40) };
      parti = 0;
      suivre();
    } else if (la && !parti) { parti = maintenant(); reveiller(); if (!tourne) { la = null; parti = 0; } }
    majAide();
  }
  function debrancher() {
    const s = ws;
    ws = null;
    branche = false;
    if (s) { s.onopen = s.onmessage = s.onclose = s.onerror = null; try { s.close(); } catch { /* déjà fermée */ } }
  }
  function plusTard(ms) { clearTimeout(minuteur); minuteur = setTimeout(brancher, ms); }
  const dire = (m) => { try { if (ws?.readyState === 1) ws.send(JSON.stringify(m)); } catch { /* elle se ferme */ } };
  async function brancher() {
    clearTimeout(minuteur);
    if (ws || !code) return;
    const d = await lire("/api/public");
    if (ws) return;
    if (d && !d.horsLigne) {
      lu = true;
      const x = d.perso?.adresse;
      adresse = typeof x === "string" && /^wss:\/\/[a-z0-9.-]+(:\d{1,5})?\/perso$/i.test(x) ? x : "";
    }
    majAide();
    if (!adresse) { plusTard(20_000); return; }
    let s = null;
    try { s = new WebSocket(adresse); } catch { s = null; }
    if (!s) { plusTard(20_000); return; }
    ws = s;
    s.binaryType = "arraybuffer";
    s.onopen = () => { vu = Date.now(); dire({ k: "bonjour", code, actif: cachee ? 0 : 1 }); };
    s.onmessage = (e) => {
      vu = Date.now();
      if (e.data instanceof ArrayBuffer) {
        const b = new Uint8Array(e.data);
        if (b.length === 4 && b[0] === 2 && la && b[1] === la.n && perso && !essai) { bouches = maintenant(); perso.parler(b[2], b[3] / 255); }
        return;
      }
      let m = null;
      try { m = JSON.parse(e.data); } catch { return; }
      if (m?.k === "perso") { branche = true; inconnu = false; essais = 0; surPresence(m); }
      else if (m?.k === "parle" && la && m.n === la.n && perso && !essai) {
        // la bouche arrive à part ; sans elle (le son ne se laisse pas lire), elle bouge toute seule tant qu'il parle
        if (m.o) setTimeout(() => { if (maintenant() - bouches > 400 && perso && !essai) perso.parole(true); }, 260);
        else perso.parole(false);
      } else if (m?.k === "essai") lancerEssai(String(m.p || ""));
    };
    s.onclose = (e) => {
      if (ws !== s) return;
      debrancher();
      inconnu = e?.code === 4004;
      essais += 1;
      majAide();
      plusTard(inconnu ? 120_000 : Math.min(30_000, 1_500 * 2 ** Math.min(essais, 5)));
      // le bot redémarre : le perso reste assis ; au bout d'une minute sans nouvelles, il s'en va
      setTimeout(() => { if (!branche && la && !parti) { parti = maintenant(); reveiller(); } }, 60_000);
    };
  }
  setInterval(() => {
    if (!ws || ws.readyState !== 1) return;
    if (Date.now() - vu > 50_000) { debrancher(); majAide(); plusTard(1_000); return; }
    dire({ k: "p", c: Date.now() });
  }, 15_000);
  // OBS dit si la source est à l'écran : cachée, le bot n'a rien à écouter
  function affichee(oui) {
    if (cachee === !oui) return;
    cachee = !oui;
    dire({ k: "actif", o: oui ? 1 : 0 });
    if (oui) suivre();
  }
  window.addEventListener("obsSourceActiveChanged", (e) => affichee(Boolean(e.detail?.active)));
  window.addEventListener("obsSourceVisibleChanged", (e) => { if (!e.detail?.visible) affichee(false); else affichee(true); });

  // ---------- la fenêtre « Interagir » d'OBS (ou un onglet) : l'état, l'essai, la place ----------
  let aide = null;
  let etatLigne = null;
  let placeLigne = null;
  let montrer = null;
  let aideMinuteur = null;
  function majAide() {
    if (!etatLigne) return;
    const nom = la?.nom || "Ton ami";
    const t = SEUL ? "Essai : il entre, il parle et il repart en boucle, sans le bot."
      : essai && !rate ? "🎬 L'essai joue : il entre, il parle, il rigole et il repart."
      : rate ? `⚠️ Le dessin ne s'affiche pas (${rate}). Dans OBS : Paramètres → Avancé → coche « Activer l'accélération matérielle des sources navigateur ».`
        : !code ? "⚠️ Il manque ton code dans l'adresse : tape /perso lien sur le Discord, et colle le lien entier."
          : inconnu ? "⚠️ Ce lien ne marche plus : tape /perso lien sur le Discord pour avoir le bon."
            : !lu ? "Connexion au site…"
              : !adresse ? "⏳ Le bot n'a pas encore la mise à jour des persos (1.78.0)."
                : !branche ? "⏳ Connexion au bot…"
                  : la && !parti ? `✅ ${nom} est en vocal avec toi${entend ? " : sa bouche suit sa voix." : "."}`
                    : vocal ? "✅ Branchée. Tu es en vocal : il arrive dès que ton ami te rejoint."
                      : "✅ Branchée. Il arrive quand toi et ton ami êtes dans le même vocal du serveur.";
    if (etatLigne.textContent !== t) etatLigne.textContent = t;
    placeLigne.textContent = `x ${Math.round(place.x)} · y ${Math.round(place.y)} · taille ${place.taille.toFixed(2)} · lumière ${Math.round(place.lumiere * 100)} %`;
    montrer.textContent = montre ? "Ne plus le montrer" : "Le montrer pour le placer";
  }
  function montrerAide() {
    if (!aide) {
      etatLigne = el("p", "aide-etat", "");
      placeLigne = el("p", "aide-petit", "");
      montrer = bouton("Le montrer pour le placer", () => { montre = !montre; essai = null; suivre(); majAide(); });
      aide = el("div", "aide aide-perso",
        el("b", "", "Ton ami dessiné, à côté de toi"),
        etatLigne,
        el("div", "aide-sons", bouton("Voir l'essai", () => lancerEssai()), montrer),
        el("p", "", "Glisse-le avec la souris, la molette change sa taille."),
        el("div", "aide-sons",
          bouton("Plus petit", () => garderPlace(zoom(0.95))), bouton("Plus grand", () => garderPlace(zoom(1.05))),
          bouton("Plus sombre", () => garderPlace({ ...place, lumiere: place.lumiere - 0.05 })), bouton("Plus clair", () => garderPlace({ ...place, lumiere: place.lumiere + 0.05 })),
          bouton("Comme au début", () => garderPlace({ ...PLACE }))),
        placeLigne);
      document.body.append(aide);
    }
    majAide();
    aide.hidden = false;
    clearTimeout(aideMinuteur);
    aideMinuteur = setTimeout(() => { if (aide && !aide.matches(":hover") && !prise) aide.hidden = true; }, 9_000);
  }
  // changer la taille sans que ses fesses quittent la chaise de place : autour du bas de l'image
  function zoom(k, cx = place.x + 400 * place.taille, cy = place.y + 1_100 * place.taille) {
    const taille = borne(place.taille * k, 0.2, 2);
    const q = taille / place.taille;
    return { ...place, taille, x: cx - (cx - place.x) * q, y: cy - (cy - place.y) * q };
  }
  let prise = null;
  const enScene = (e) => { const r = toile.getBoundingClientRect(); return [((e.clientX - r.left) / r.width) * 1920, ((e.clientY - r.top) / r.width) * 1920]; };
  window.addEventListener("pointermove", (e) => {
    if (prise) { const [x, y] = enScene(e); garderPlace({ ...place, x: prise.x + x - prise.px, y: prise.y + y - prise.py }); }
    montrerAide();
  }, { passive: true });
  window.addEventListener("pointerdown", (e) => { montrerAide(); if (e.target.closest?.(".aide")) return; const [px, py] = enScene(e); prise = { px, py, x: place.x, y: place.y }; });
  for (const fin of ["pointerup", "pointercancel", "blur"]) window.addEventListener(fin, () => { prise = null; });
  window.addEventListener("wheel", (e) => { if (e.target.closest?.(".aide")) return; const [cx] = enScene(e); garderPlace(zoom(e.deltaY < 0 ? 1.03 : 1 / 1.03, cx)); montrerAide(); }, { passive: true });

  window.__obsPerso = { etat: () => ({ code: Boolean(code), adresse, lu, branche, inconnu, vocal, entend, la, cachee, essai: Boolean(essai), montre, rate, place: { ...place }, tourne, duree: +duree.toFixed(2), perso: perso?.etat() || null }), essai: lancerEssai, dire };

  if (SEUL) lancerEssai();
  else brancher();
  if (!DANS_OBS && !SEUL) montrerAide();
}
