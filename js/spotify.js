// LA PAGE /spotify : un streameur relie son compte Spotify, et reçoit le lien OBS de sa carte « En ce moment »
// (/obs?musique=<code>, js/obs-musique.js). La connexion suit « Authorization Code with PKCE » : la page tire un secret
// à usage unique (le vérifieur), envoie son empreinte à Spotify, et à son retour (avec un code) les donne au bot (par
// /api/sons), qui les échange contre la connexion et la garde (lib/musique.js). Aucun mot de passe ne passe par ici.
// Le lien OBS reste dans ce navigateur (localStorage « mu-lien ») pour le retrouver plus tard.

import { $, el, vider, toast, garder, relire, lire } from "/js/jeux-commun.js";
import { creerCarteMusique } from "/js/musique-ecran.js";

const CLE = "mu-lien";
const CODE = /^[A-Za-z0-9]{20,40}$/;
const RETOUR = `${location.origin}/spotify`;
const app = () => $("mu-app");

async function agir(action, extra = {}) {
  try {
    const r = await fetch("/api/sons", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ jeu: "musique", action, ...extra }) });
    const j = await r.json().catch(() => ({}));
    return r.ok ? j : { erreur: j.erreur || "reseau", texte: j.texte || "Le site ne répond pas, réessaie." };
  } catch { return { erreur: "reseau", texte: "Impossible de joindre le site. Vérifie ta connexion." }; }
}
// un texte au hasard (PKCE : 64 caractères parmi ceux que Spotify accepte)
function hasard(n) {
  const lettres = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";
  const a = new Uint8Array(n);
  crypto.getRandomValues(a);
  return [...a].map((x) => lettres[x % lettres.length]).join("");
}
const base64url = (octets) => btoa(String.fromCharCode(...new Uint8Array(octets))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

// ---------- aller chez Spotify ----------
async function connecter(bouton) {
  bouton.disabled = true;
  const c = await lire("/api/sons?musique=config");
  if (!c?.client) {
    bouton.disabled = false;
    message(c?.erreur ? c.texte : "Le Spotify du site n'est pas encore branché : Liliano doit d'abord mettre le Client ID de son appli Spotify dans Vercel.", true);
    return;
  }
  const verifieur = hasard(64);
  const etat = hasard(24);
  // le vérifieur attend le retour de Spotify dans cet onglet (sessionStorage) ; un navigateur qui le refuse : on le dit
  try { sessionStorage.setItem("mu-pkce", JSON.stringify({ verifieur, etat, le: Date.now() })); } catch { /* plus bas */ }
  let garde = null;
  try { garde = sessionStorage.getItem("mu-pkce"); } catch { garde = null; }
  if (!garde) { bouton.disabled = false; message("Ton navigateur bloque le stockage de la page (navigation privée ?) : ouvre la page normalement.", true); return; }
  const defi = base64url(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifieur)));
  const u = new URL("https://accounts.spotify.com/authorize");
  u.search = new URLSearchParams({ response_type: "code", client_id: c.client, scope: "user-read-currently-playing", redirect_uri: RETOUR, state: etat, code_challenge_method: "S256", code_challenge: defi }).toString();
  location.assign(u.href);
}

// ---------- le retour de Spotify (?code=…&state=… ou ?error=…) ----------
async function retour(p) {
  history.replaceState(null, "", "/spotify");
  let s = null;
  try { s = JSON.parse(sessionStorage.getItem("mu-pkce") || "null"); sessionStorage.removeItem("mu-pkce"); } catch { s = null; }
  if (p.get("error")) return dessiner(p.get("error") === "access_denied" ? "Tu as refusé sur Spotify : rien n'est relié." : "Spotify n'a pas pu relier ton compte : recommence.", true);
  if (!s || s.etat !== p.get("state") || Date.now() - s.le > 15 * 60_000) return dessiner("La réponse de Spotify ne correspond pas à cette page (ou elle est trop vieille) : recommence.", true);
  vider(app(), el("p", { class: "jl-attente", text: "Ton Spotify se relie…" }));
  const r = await agir("connecter", { code: p.get("code"), verifieur: s.verifieur, retour: RETOUR });
  if (!r.ok || !CODE.test(String(r.code || ""))) return dessiner(r.texte || "Le lien n'a pas pu être fait : recommence.", true);
  const ancien = relire(CLE);
  garder(CLE, r.code);
  if (ancien && ancien !== r.code && CODE.test(ancien)) agir("deconnecter", { code: ancien }); // l'ancien lien de ce navigateur
  toast("Ton Spotify est relié !");
  return dessiner();
}

// ---------- la carte de la page ----------
let messageEnAttente = null;
function message(texte, erreur = false) {
  const z = app()?.querySelector(".mu-message-place");
  if (z) vider(z, el("p", { class: `mu-message${erreur ? " erreur" : ""}`, text: texte }));
  else messageEnAttente = { texte, erreur };
}
async function dessiner(texte = "", erreur = false) {
  const z = app();
  if (!z) return;
  if (texte) messageEnAttente = { texte, erreur };
  const code = relire(CLE);
  const place = el("div", { class: "mu-message-place" });
  const boutonConnecter = (libelle) => {
    const b = el("button", { type: "button", class: "btn btn-plein btn-spotify", text: libelle });
    b.addEventListener("click", () => connecter(b));
    return b;
  };
  if (!code || !CODE.test(code)) {
    vider(z,
      el("h2", { text: "Connecte ton Spotify" }),
      el("p", { class: "jl-sous", text: "Tu passes par la page de Spotify (c'est là que tu te connectes, pas ici), tu acceptes, et tu reviens ici avec ton lien OBS." }),
      boutonConnecter("Connecter mon Spotify"),
      el("p", { class: "jl-note", text: "Avant : Liliano doit t'avoir ajouté dans son appli Spotify (avec l'e-mail de ton compte Spotify). Sinon, Spotify refuse." }),
      place);
  } else {
    vider(z, el("p", { class: "jl-attente", text: "Chargement…" }));
    const r = await agir("etat", { code });
    if (r.ok && !r.relie) { garder(CLE, null); return dessiner("Ce lien n'existe plus (il a été déconnecté) : reconnecte ton Spotify.", true); }
    const lienObs = `${location.origin}/obs?musique=${code}`;
    const champ = el("input", { class: "jl-champ jl-lien-obs", readonly: true, value: lienObs, "aria-label": "Ton lien OBS" });
    const copier = el("button", { type: "button", class: "btn btn-contour btn-petit", text: "Copier" });
    copier.addEventListener("click", async () => { try { await navigator.clipboard.writeText(lienObs); toast("Lien OBS copié."); } catch { champ.select(); } });
    const deconnecter = el("button", { type: "button", class: "jl-lien jl-danger", text: "Déconnecter" });
    deconnecter.addEventListener("click", async () => {
      if (!window.confirm("Déconnecter ton Spotify ? Ta carte dans OBS ne marchera plus (il faudra refaire un lien).")) return;
      const x = await agir("deconnecter", { code });
      if (x.erreur) { toast(x.texte || "Raté.", true); return; }
      garder(CLE, null);
      toast("Ton Spotify est déconnecté.");
      dessiner();
    });
    const statut = !r.ok ? el("p", { class: "mu-statut attention", text: `⏳ ${r.texte || "Le bot ne répond pas : ton lien marche quand même dès qu'il revient."}` })
      : r.erreur === "deconnecte" ? el("p", { class: "mu-statut erreur", text: "⚠️ Spotify a retiré l'accès : reconnecte ton Spotify." })
        : r.erreur === "refuse" ? el("p", { class: "mu-statut erreur", text: "⚠️ Spotify refuse ce compte : demande à Liliano de t'ajouter dans son appli." })
          : el("p", { class: "mu-statut", text: "✅ Ton Spotify est relié." });
    const ecoute = r.ecoute?.t ? el("p", { class: "mu-ecoute" }, r.ecoute.joue ? "En ce moment dans ta page OBS : " : "En pause dans ta page OBS : ", el("b", { text: r.ecoute.t }), r.ecoute.a ? ` · ${r.ecoute.a}` : "")
      : r.pages ? el("p", { class: "mu-ecoute", text: "Ta page OBS est ouverte : lance un son sur Spotify, la carte apparaît." }) : null;
    vider(z,
      el("h2", { text: "Ton lien OBS" }),
      statut,
      el("p", { class: "jl-sous", text: "Dans OBS : une nouvelle source « Navigateur », avec ce lien, en 600 × 180. Garde-le pour toi : il montre ce que tu écoutes." }),
      el("div", { class: "jl-ligne-champ" }, champ, copier),
      ecoute,
      el("div", { class: "mu-liens" },
        el("a", { class: "jl-lien", href: `${lienObs}&fond=oui`, target: "_blank", rel: "noopener", text: "Voir ma carte ↗" }),
        r.erreur === "deconnecte" ? boutonConnecter("Reconnecter mon Spotify") : null,
        deconnecter),
      place);
  }
  if (messageEnAttente) { const m = messageEnAttente; messageEnAttente = null; message(m.texte, m.erreur); }
}

// ---------- l'aperçu : la même carte que dans OBS, avec des sons inventés ----------
function apercu() {
  const z = $("mu-apercu");
  if (!z) return;
  const carte = creerCarteMusique(z);
  const ajuster = () => { const l = z.clientWidth; if (l) carte.element.style.fontSize = `${l / 60}px`; };
  new ResizeObserver(ajuster).observe(z);
  ajuster();
  carte.demo();
}

const p = new URLSearchParams(location.search);
apercu();
if (p.has("code") || p.has("error")) retour(p); else dessiner();
window.__spotifyPage = { lien: () => relire(CLE) };
