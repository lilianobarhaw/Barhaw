// TA MUSIQUE SPOTIFY DANS OBS : la page /obs?musique=<code>, une source navigateur rien que pour elle (obs.js la charge et
// s'arrête là). Le code vient de la page /spotify du site, où le streameur a relié son compte Spotify. Le bot demande à
// Spotify ce qui joue, et l'envoie ici par son serveur en direct (wss://…/musique, l'adresse est dans /api/public) : la
// carte « En ce moment » (js/musique-ecran.js) apparaît quand un son joue, et s'en va en pause ou quand plus rien ne joue.
// Taille conseillée de la source : 600 × 180. Réglages dans l'adresse : ?essai=musique (un exemple en boucle, sans le bot)
// · ?fond=oui · ?pause=garder (la carte reste en pause au lieu de partir).

import { creerCarteMusique } from "/js/musique-ecran.js";

const CODE = /^[A-Za-z0-9]{20,40}$/;
const lire = async (adresse) => { try { const r = await fetch(adresse, { headers: { Accept: "application/json" }, cache: "no-store" }); return await r.json(); } catch { return null; } };
const el = (balise, classe, ...enfants) => {
  const n = document.createElement(balise);
  if (classe) n.className = classe;
  for (const e of enfants) if (e !== null && e !== undefined && e !== false) n.append(e);
  return n;
};

export function demarrer({ scene, P }) {
  const ESSAI = (P.get("essai") || "").toLowerCase() === "musique";
  const code = CODE.test(P.get("musique") || "") ? P.get("musique") : "";
  const DANS_OBS = Boolean(window.obsstudio);
  const lien = document.createElement("link");
  lien.rel = "stylesheet";
  lien.href = "/musique-ecran.css";
  document.head.append(lien);
  const carte = creerCarteMusique(scene, { pause: P.get("pause") === "garder" ? -1 : 4_000 });

  // ---------- la connexion au serveur en direct du bot ----------
  let ws = null;
  let adresse = "";
  let lu = false;
  let branche = false;
  let erreur = "";
  let essais = 0;
  let vu = 0;
  let minuteur = null;
  function debrancher() {
    const s = ws;
    ws = null;
    branche = false;
    if (s) { s.onopen = s.onmessage = s.onclose = s.onerror = null; try { s.close(); } catch { /* déjà fermée */ } }
  }
  function plusTard(ms) { clearTimeout(minuteur); minuteur = setTimeout(brancher, ms); }
  async function brancher() {
    clearTimeout(minuteur);
    if (ws || !code) return;
    const d = await lire("/api/public");
    if (ws) return;
    if (d && !d.horsLigne) {
      lu = true;
      const x = d.musique?.adresse;
      adresse = typeof x === "string" && /^wss:\/\/[a-z0-9.-]+(:\d{1,5})?\/musique$/i.test(x) ? x : "";
    }
    majAide();
    if (!adresse) { plusTard(20_000); return; }
    let s = null;
    try { s = new WebSocket(adresse); } catch { s = null; }
    if (!s) { plusTard(20_000); return; }
    ws = s;
    s.onopen = () => { vu = Date.now(); s.send(JSON.stringify({ k: "bonjour", role: "obs", code })); };
    s.onmessage = (e) => {
      vu = Date.now();
      essais = 0;
      let m = null;
      try { m = JSON.parse(e.data); } catch { return; }
      if (m?.k !== "musique") return;
      branche = true;
      erreur = typeof m.erreur === "string" ? m.erreur : "";
      carte.maj(m.e || null);
      majAide();
    };
    s.onclose = (e) => {
      if (ws !== s) return;
      debrancher();
      essais += 1;
      majAide();
      // un lien inconnu (déconnecté sur /spotify) : on réessaie rarement
      plusTard(e?.code === 4004 ? 120_000 : Math.min(30_000, 1_500 * 2 ** Math.min(essais, 5)));
    };
  }
  setInterval(() => {
    if (!ws || ws.readyState !== 1) return;
    if (Date.now() - vu > 50_000) { debrancher(); majAide(); plusTard(1_000); return; }
    try { ws.send(JSON.stringify({ k: "p", c: Date.now() })); } catch { /* elle se ferme */ }
  }, 15_000);

  // ---------- hors d'OBS : un mot d'explication quand on bouge la souris ----------
  let aide = null;
  let aideLigne = null;
  let aideMinuteur = null;
  function majAide() {
    if (!aideLigne) return;
    const t = ESSAI ? "Essai : un exemple en boucle (sons inventés), sans le bot."
      : !code ? "⚠️ Il manque ton code dans l'adresse : copie le lien OBS donné sur la page /spotify du site."
        : erreur === "inconnu" ? "⚠️ Ce lien n'est relié à aucun Spotify (il a été déconnecté) : refais-le sur la page /spotify du site."
          : erreur === "deconnecte" ? "⚠️ Spotify a retiré l'accès : reconnecte ton Spotify sur la page /spotify du site."
            : erreur === "refuse" ? "⚠️ Spotify refuse ce compte : il n'est pas dans l'appli Spotify de Liliano (demande-lui de t'ajouter)."
              : !lu ? "Connexion au site…"
                : !adresse ? "⏳ Le bot n'a pas encore la mise à jour pour la musique dans OBS."
                  : branche ? "✅ Branchée : la carte apparaît quand un son joue sur ton Spotify, et s'en va en pause."
                    : "⏳ Connexion au bot…";
    if (aideLigne.textContent !== t) aideLigne.textContent = t;
  }
  function montrerAide() {
    if (DANS_OBS) return;
    if (!aide) {
      aideLigne = el("p", "aide-etat", "");
      aide = el("div", "aide",
        el("b", "", "Ta musique Spotify pour OBS"),
        el("p", "", "Ce que tu écoutes sur Spotify s'affiche ici, dans ton live. Dans OBS : une nouvelle source « Navigateur » avec cette adresse, en 600 × 180."),
        aideLigne);
      document.body.append(aide);
      majAide();
    }
    aide.hidden = false;
    clearTimeout(aideMinuteur);
    aideMinuteur = setTimeout(() => { if (aide) aide.hidden = true; }, 12_000);
  }
  if (!DANS_OBS) for (const geste of ["pointermove", "pointerdown", "keydown"]) window.addEventListener(geste, montrerAide, { passive: true });

  window.__obsMusique = { etat: () => ({ essai: ESSAI, code: Boolean(code), adresse, lu, branche, erreur }), maj: (e) => carte.maj(e), courant: () => carte.courant() };

  if (ESSAI) carte.demo();
  else brancher();
}
