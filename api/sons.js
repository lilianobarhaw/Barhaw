// Les jeux de l'onglet « Jeu live » (la page /jeu-live, faite pour les streameurs) : le tournoi de sons, et la banque de
// clips de Devine le rang (dans le même fichier : l'offre Hobby de Vercel compte les fonctions de api/). Les sons sont
// ceux de Spotify : la page les fait écouter dans le lecteur officiel de Spotify.
//   GET  /api/sons                       → les tournois et le VS du jour du Discord (demandés au bot ; gardés 15 s par Vercel)
//   GET  /api/sons?t=<id>                → un tournoi : ses sons et le classement du peuple
//   GET  /api/sons?q=<recherche ou lien> → des sons Spotify. Un lien Spotify (un son, un album, une playlist publique) marche
//                                          toujours ; la recherche par nom, seulement avec les clés Spotify du site
//                                          (SPOTIFY_CLIENT_ID et SPOTIFY_CLIENT_SECRET dans Vercel, voir le README)
//   GET  /api/sons?pochettes=<sp,sp,…>   → les pochettes de ces sons (une playlist ne les donne pas : on les demande ensuite)
//   GET  /api/sons?capacites=1           → { recherche } : la recherche par nom est-elle branchée ?
//   POST /api/sons { action, … }         → au nom du membre connecté avec Discord : moi, creer, supprimer, resultat ; pour
//                                          Liliano : masquer, vedette, vs-choisir. « jouee » (une partie finie) sans compte.
// Devine le rang (js/rang.js ; les clips sont gardés par le bot, lib/clips-rang.js) :
//   GET  /api/sons?rang=1                → { total } : le nombre de clips validés dans la banque
//   GET  /api/sons?rang=tirer&sauf=…     → un clip au hasard pour la régie d'un streameur, avec son vrai rang
//   POST /api/sons { jeu: "rang", action } → au nom du compte Discord connecté (n'importe lequel) : moi, envoyer (un lien
//                                          YouTube, le rang, le champion et le pseudo facultatifs, l'accord), retirer ;
//                                          pour Liliano : valider
// L'Île sans retour en direct (js/bataille.js ; la bataille est jouée par le bot, lib/bataille.js) :
//   POST /api/sons { jeu: "bataille", action: "billet", chaine } → au nom du compte Discord connecté : le billet d'une
//                                          bataille officielle (Liliano, ou le capitaine d'une commu, sur sa chaîne)
// La musique Spotify dans OBS (la page /spotify, js/spotify.js ; la connexion est gardée par le bot, lib/musique.js) :
//   GET  /api/sons?musique=config        → { client } : le Client ID de l'appli Spotify (SPOTIFY_CLIENT_ID dans Vercel)
//   POST /api/sons { jeu: "musique", action } → sans compte : connecter (le code de Spotify et le vérifieur PKCE : le bot
//                                          les échange contre la connexion et rend le code du lien OBS), etat, deconnecter
// Spotify est lu ici : par ses pages publiques (celles du lecteur à intégrer et de l'oEmbed, sans clé), et par sa recherche
// quand les clés sont là. Le bot ne reçoit d'un son que son numéro Spotify, son titre, son artiste et sa pochette.
import { json, lireSession, memeSite } from "../lib/session.js";
import { demanderBot } from "../lib/bot.js";

const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/129.0 Safari/537.36";
const SP = /^[0-9A-Za-z]{22}$/; // le numéro d'un son sur Spotify
const IMAGE = /^[0-9a-f]{40}$/; // le numéro d'une image de Spotify (https://i.scdn.co/image/…)
const ID = /^[A-Za-z0-9_-]{6,16}$/;
const TAILLES = [8, 16, 32, 64];
const ACTIONS = new Set(["moi", "creer", "supprimer", "resultat", "jouee", "masquer", "vedette", "vs-choisir"]);
const propre = (t, max) => String(t ?? "").normalize("NFC").replace(/[\u0000-\u001f\u007f​-‏‪-‮⁦-⁩]/g, "").replace(/\s+/g, " ").trim().slice(0, max);
const garder = (s) => ({ "Cache-Control": `public, max-age=0, s-maxage=${s}, stale-while-revalidate=${s * 4}` });
const separerArtistes = (t) => String(t || "").replace(/ /g, " ").split(/\s*,\s*|\s+&\s+|\s+(?:feat\.?|ft\.?|featuring)\s+/i).map((a) => a.trim()).filter(Boolean);
// le numéro d'une image de Spotify, d'après son adresse (i.scdn.co ou image-cdn-…spotifycdn.com : c'est la même image)
const imageDe = (url) => String(url || "").match(/^https:\/\/(?:i\.scdn\.co|image-cdn-[a-z]{2}\.spotifycdn\.com)\/image\/([0-9a-f]{40})$/)?.[1] || "";
// parmi les tailles d'une image (640, 300, 64 px), celle qui approche le plus 300 px
function image300(sources) {
  const l = (Array.isArray(sources) ? sources : []).filter((x) => imageDe(x?.url));
  l.sort((a, b) => Math.abs((Number(a.width ?? a.maxWidth) || 300) - 300) - Math.abs((Number(b.width ?? b.maxWidth) || 300) - 300));
  return imageDe(l[0]?.url);
}

async function lireTexte(url, options = {}) {
  const r = await fetch(url, { ...options, headers: { "User-Agent": UA, "Accept-Language": "fr-FR,fr;q=0.9", ...(options.headers || {}) }, signal: AbortSignal.timeout(7000) });
  return { r, texte: r.ok ? await r.text() : "" };
}

// ---------- les liens Spotify ----------
function analyserLien(texte) {
  const s = String(texte || "").trim();
  let m = s.match(/open\.spotify\.com\/(?:intl-[a-z-]+\/)?(?:embed\/)?(track|album|playlist)\/([0-9A-Za-z]{22})/);
  if (m) return { type: m[1], id: m[2] };
  m = s.match(/^spotify:(track|album|playlist):([0-9A-Za-z]{22})$/);
  if (m) return { type: m[1], id: m[2] };
  if (/^https:\/\/spotify\.link\/[\w-]+$/.test(s)) return { court: s };
  return null;
}
// la page publique du lecteur Spotify (celle qu'on intègre dans un site) : ce qu'elle montre, en JSON
async function pageSpotify(type, id) {
  const { r, texte } = await lireTexte(`https://open.spotify.com/embed/${type}/${id}`);
  if (!r.ok) return null;
  const m = texte.match(/<script[^>]*id="__NEXT_DATA__"[^>]*>([\s\S]*?)<\/script>/);
  try { return m ? JSON.parse(m[1])?.props?.pageProps?.state?.data?.entity || null : null; } catch { return null; }
}
// l'oEmbed de Spotify (public) : le titre et la pochette d'un son
async function oembed(id) {
  try {
    const { r, texte } = await lireTexte(`https://open.spotify.com/oembed?url=${encodeURIComponent(`https://open.spotify.com/track/${id}`)}`, { headers: { Accept: "application/json" } });
    if (!r.ok) return null;
    const d = JSON.parse(texte);
    return { t: propre(d?.title, 90), i: imageDe(d?.thumbnail_url) };
  } catch { return null; }
}
const artistesDe = (e) => (Array.isArray(e?.artists) && e.artists.length ? e.artists.map((a) => a?.name || a?.profile?.name).filter(Boolean) : separerArtistes(e?.subtitle));

async function depuisLien(lien) {
  let l = analyserLien(lien);
  if (l?.court) {
    // un lien raccourci (le bouton « Partager » de l'appli) : on suit la redirection
    const r = await fetch(l.court, { redirect: "follow", headers: { "User-Agent": UA }, signal: AbortSignal.timeout(7000) });
    l = analyserLien(r.url) || analyserLien((await r.text()).match(/https:\/\/open\.spotify\.com\/[^"'\s<>]+/)?.[0]);
  }
  if (!l || l.court) return { erreur: "lien", texte: "Ce n'est pas un lien Spotify de son, d'album ou de playlist." };
  const e = await pageSpotify(l.type, l.id);
  if (l.type === "track") {
    let son = e ? { sp: l.id, t: propre(e.name || e.title, 90), a: propre(artistesDe(e)[0], 60), i: image300(e.coverArt?.sources || e.visualIdentity?.image) } : null;
    if (!son?.t || !son.i) {
      const o = await oembed(l.id);
      if (o?.t || o?.i) son = { sp: l.id, t: son?.t || o.t, a: son?.a || "", i: son?.i || o.i };
    }
    if (!son?.t) return { erreur: "spotify", texte: "Spotify ne trouve pas ce son." };
    return { source: "son", nom: "", sons: [son] };
  }
  if (!e) return { erreur: "spotify", texte: l.type === "album" ? "Spotify ne trouve pas cet album." : "Spotify ne trouve pas cette playlist : est-elle bien publique ?" };
  const liste = Array.isArray(e.trackList) ? e.trackList : [];
  // un album : la même pochette pour tous ses sons ; une playlist : les pochettes viennent ensuite (?pochettes=)
  const pochetteAlbum = l.type === "album" ? image300(e.coverArt?.sources || e.visualIdentity?.image) : "";
  const sons = liste.map((t) => ({ sp: String(t?.uri || "").match(/^spotify:track:([0-9A-Za-z]{22})$/)?.[1] || "", t: propre(t?.title, 90), a: propre(separerArtistes(t?.subtitle)[0], 60), i: pochetteAlbum }))
    .filter((s) => s.sp && s.t).slice(0, 100);
  if (!sons.length) return { erreur: "spotify", texte: "Je n'arrive pas à lire les sons de cette page Spotify." };
  return { source: l.type, nom: propre(e.name || e.title, 60), sons };
}

// ---------- la recherche par nom : l'API de Spotify, avec les clés du site ----------
let jetonSpotify = { valeur: "", fin: 0 };
const cles = () => ({ id: (process.env.SPOTIFY_CLIENT_ID || "").trim(), secret: (process.env.SPOTIFY_CLIENT_SECRET || "").trim() });
async function jeton() {
  const { id, secret } = cles();
  if (!id || !secret) return "";
  if (jetonSpotify.valeur && Date.now() < jetonSpotify.fin) return jetonSpotify.valeur;
  const r = await fetch("https://accounts.spotify.com/api/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded", Authorization: `Basic ${Buffer.from(`${id}:${secret}`).toString("base64")}` },
    body: "grant_type=client_credentials",
    signal: AbortSignal.timeout(7000),
  });
  if (!r.ok) throw new Error(`Spotify refuse les clés (${r.status})`);
  const d = await r.json();
  jetonSpotify = { valeur: String(d.access_token || ""), fin: Date.now() + Math.max(60, (Number(d.expires_in) || 3600) - 120) * 1000 };
  return jetonSpotify.valeur;
}
async function chercher(q) {
  const j = await jeton();
  if (!j) return null;
  const r = await fetch(`https://api.spotify.com/v1/search?type=track&limit=10&market=FR&q=${encodeURIComponent(q)}`, { headers: { Authorization: `Bearer ${j}` }, signal: AbortSignal.timeout(7000) });
  if (!r.ok) throw new Error(`Spotify a répondu ${r.status}`);
  const d = await r.json();
  return (Array.isArray(d?.tracks?.items) ? d.tracks.items : [])
    .map((x) => ({ sp: String(x?.id || ""), t: propre(x?.name, 90), a: propre(x?.artists?.[0]?.name, 60), i: image300(x?.album?.images) }))
    .filter((s) => SP.test(s.sp) && s.t);
}

// ---------- ce que la page envoie au bot : vérifié ici aussi ----------
function pourLeBot(d) {
  const c = {};
  if (typeof d.tournoi === "string" && ID.test(d.tournoi)) c.tournoi = d.tournoi;
  if (typeof d.code === "string" && /^[0-9A-Za-z_-]{7,63}$/.test(d.code)) c.code = d.code;
  if (typeof d.nom === "string") c.nom = propre(d.nom, 60);
  if (typeof d.desc === "string") c.desc = propre(d.desc, 200);
  if (typeof d.oui === "boolean") c.oui = d.oui;
  if (d.remplacer === true) c.remplacer = true;
  if (Array.isArray(d.sons)) {
    if (!TAILLES.includes(d.sons.length)) return null;
    c.sons = d.sons.map((s) => ({ sp: String(s?.sp || ""), t: propre(s?.t, 90), a: propre(s?.a, 60), i: IMAGE.test(String(s?.i || "")) ? s.i : "" }));
    if (c.sons.some((s) => !SP.test(s.sp) || !s.t)) return null;
  }
  return c;
}

// ---------- la musique Spotify dans OBS ----------
const CODE_MUSIQUE = /^[A-Za-z0-9]{20,40}$/;
const clientSpotify = () => { const id = (process.env.SPOTIFY_CLIENT_ID || "").trim(); return /^[0-9a-zA-Z]{32}$/.test(id) ? id : ""; };
async function musiquePOST(d) {
  const action = String(d?.action || "");
  const corps = { action };
  if (action === "connecter") {
    corps.client = clientSpotify();
    if (!corps.client) return json({ erreur: "config", texte: "Le Spotify du site n'est pas encore branché : Liliano doit mettre le Client ID de son appli Spotify dans Vercel (SPOTIFY_CLIENT_ID)." }, 409);
    corps.code = String(d.code || "").slice(0, 1000);
    corps.verifieur = String(d.verifieur || "").slice(0, 128);
    corps.retour = String(d.retour || "").slice(0, 200);
  } else if (action === "etat" || action === "deconnecter") {
    if (!CODE_MUSIQUE.test(String(d.code || ""))) return json({ erreur: "code", texte: "Ce lien n'est pas bon." }, 400);
    corps.code = d.code;
  } else return json({ erreur: "Action inconnue." }, 400);
  try {
    const r = await demanderBot("/musique", { methode: "POST", corps, delai: 15000 });
    const rep = await r.json().catch(() => ({}));
    // un bot d'avant la 1.45.0 ne connaît pas /musique
    if (r.status === 404 && rep?.erreur !== "coupe") return json({ erreur: "bot", texte: "Le bot n'a pas encore la mise à jour pour la musique dans OBS (1.45.0)." }, 503);
    return json(rep, r.status);
  } catch {
    return json({ erreur: "bot", texte: "Le bot ne répond pas pour l'instant, réessaie dans un moment." }, 503);
  }
}

// ---------- L'Île sans retour : le billet d'une bataille officielle ----------
async function bataillePOST(req, d) {
  if (String(d?.action || "") !== "billet") return json({ erreur: "Action inconnue." }, 400);
  const chaine = String(d.chaine || "").trim().toLowerCase().replace(/^[#@]/, "");
  if (!/^[a-z0-9_]{2,25}$/.test(chaine)) return json({ erreur: "chaine", texte: "Le nom de ta chaîne Twitch est illisible." }, 400);
  const session = await lireSession(req);
  if (!session) return json({ erreur: "connexion", texte: "Connecte-toi avec Discord pour une bataille officielle." }, 401);
  try {
    const r = await demanderBot("/bataille", { methode: "POST", corps: { action: "billet", id: String(session.id), chaine }, delai: 8000 });
    const rep = await r.json().catch(() => ({}));
    // un bot d'avant la 1.46.0 ne connaît pas L'Île sans retour en direct
    if (r.status === 404 && rep?.erreur !== "absent") return json({ erreur: "bot", texte: "Le bot n'a pas encore L'Île sans retour (1.46.0)." }, 503);
    return json(rep, r.status);
  } catch {
    return json({ erreur: "bot", texte: "Le bot ne répond pas pour l'instant, réessaie dans un moment." }, 503);
  }
}

// ---------- Devine le rang : la banque de clips ----------
const ACTIONS_RANG = new Set(["moi", "envoyer", "retirer", "valider"]);
async function rangGET(p) {
  try {
    if (p.get("rang") === "tirer") {
      const sauf = String(p.get("sauf") || "").split(",").filter((x) => ID.test(x)).slice(0, 300).join(",");
      const r = await demanderBot(`/rang/tirer?sauf=${encodeURIComponent(sauf)}`, { delai: 5000 });
      if (!r.ok) throw new Error(`le bot a répondu ${r.status}`);
      return json(await r.json(), 200, { "Cache-Control": "no-store" });
    }
    const r = await demanderBot("/rang", { delai: 5000 });
    if (!r.ok) throw new Error(`le bot a répondu ${r.status}`);
    return json(await r.json(), 200, garder(60));
  } catch {
    return json({ horsLigne: true }, 200, { "Cache-Control": "no-store" });
  }
}
async function rangPOST(req, d) {
  const action = String(d?.action || "");
  if (!ACTIONS_RANG.has(action)) return json({ erreur: "Action inconnue." }, 400);
  const session = await lireSession(req);
  if (!session) return json({ erreur: "connexion", texte: "Connecte-toi avec Discord." }, 401);
  const corps = { action, id: String(session.id) };
  if (typeof d.lien === "string") corps.lien = d.lien.trim().slice(0, 300);
  if (Number.isInteger(d.rang)) corps.rang = d.rang;
  if (typeof d.champion === "string") corps.champion = propre(d.champion, 20);
  if (typeof d.pseudo === "string") corps.pseudo = propre(d.pseudo, 25);
  if (d.accord === true) corps.accord = true;
  if (typeof d.clip === "string" && ID.test(d.clip)) corps.clip = d.clip;
  if (typeof d.oui === "boolean") corps.oui = d.oui;
  try {
    const r = await demanderBot("/rang", { methode: "POST", corps, delai: 8000 });
    const rep = await r.json().catch(() => ({}));
    return json(rep, r.status);
  } catch {
    return json({ erreur: "bot", texte: "Le bot ne répond pas pour l'instant, réessaie dans un moment." }, 503);
  }
}

export async function GET(req) {
  const p = new URL(req.url).searchParams;
  if (p.has("rang")) return rangGET(p);
  if (p.get("musique") === "config") return json({ client: clientSpotify() }, 200, garder(60));
  try {
    if (p.has("capacites")) { const c = cles(); return json({ recherche: Boolean(c.id && c.secret) }, 200, garder(60)); }
    if (p.has("q")) {
      const q = propre(p.get("q"), 200);
      if (analyserLien(q)) {
        const r = await depuisLien(q);
        return json(r, r.erreur ? 400 : 200, r.erreur ? undefined : garder(3600));
      }
      if (q.length < 2) return json({ sons: [] });
      const sons = await chercher(q.slice(0, 80));
      if (sons === null) return json({ sons: [], recherche: false, texte: "La recherche par nom n'est pas encore branchée : colle le lien Spotify d'un son, d'un album ou d'une playlist." }, 200, garder(60));
      return json({ sons }, 200, garder(600));
    }
    if (p.has("pochettes")) {
      const ids = [...new Set(String(p.get("pochettes")).split(",").filter((x) => SP.test(x)))].slice(0, 12);
      const pochettes = {};
      await Promise.all(ids.map(async (id) => { pochettes[id] = (await oembed(id))?.i || ""; }));
      return json({ pochettes }, 200, garder(7 * 86400));
    }
  } catch {
    return json({ erreur: "spotify", texte: "Spotify ne répond pas pour l'instant, réessaie dans un moment." }, 502, { "Cache-Control": "public, max-age=0, s-maxage=10" });
  }
  // ce que garde le bot : la liste et le VS du jour, ou un tournoi
  const t = p.get("t");
  if (t !== null && !ID.test(t)) return json({ erreur: "introuvable", texte: "Ce tournoi n'existe pas." }, 404);
  try {
    const r = await demanderBot(t ? `/sons/t?id=${encodeURIComponent(t)}` : "/sons", { delai: 5000 });
    if (r.status === 404 && t) return json({ erreur: "introuvable", texte: "Ce tournoi n'existe pas (ou plus)." }, 404, garder(10));
    if (!r.ok) throw new Error(`le bot a répondu ${r.status}`);
    return json(await r.json(), 200, garder(t ? 20 : 15));
  } catch {
    return json({ horsLigne: true }, 200, { "Cache-Control": "public, max-age=0, s-maxage=5" });
  }
}

export async function POST(req) {
  if (!memeSite(req)) return json({ erreur: "Demande refusée." }, 403);
  let texte = "";
  try { texte = await req.text(); } catch { return json({ erreur: "Demande illisible." }, 400); }
  if (texte.length > 30_000) return json({ erreur: "Demande trop longue." }, 413);
  let d;
  try { d = JSON.parse(texte); } catch { return json({ erreur: "Demande illisible." }, 400); }
  if (d?.jeu === "rang") return rangPOST(req, d);
  if (d?.jeu === "musique") return musiquePOST(d);
  if (d?.jeu === "bataille") return bataillePOST(req, d);
  const action = String(d?.action || "");
  if (!ACTIONS.has(action)) return json({ erreur: "Action inconnue." }, 400);
  const champs = pourLeBot(d || {});
  if (!champs) return json({ erreur: "sons", texte: "Il faut 8, 16, 32 ou 64 sons Spotify." }, 400);
  let id = "";
  if (action !== "jouee") {
    const session = await lireSession(req);
    if (!session) return json({ erreur: "connexion", texte: "Connecte-toi avec Discord." }, 401);
    id = String(session.id);
  }
  try {
    const r = await demanderBot("/sons", { methode: "POST", corps: { ...champs, action, ...(id ? { id } : {}) }, delai: 8000 });
    const rep = await r.json().catch(() => ({}));
    return json(rep, r.status);
  } catch {
    return json({ erreur: "bot", texte: "Le bot ne répond pas pour l'instant, réessaie dans un moment." }, 503);
  }
}
