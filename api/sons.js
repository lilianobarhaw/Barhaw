// Le tournoi de sons : le premier jeu de l'onglet « Jeu live » (la page /jeu-live, faite pour les streameurs).
//   GET  /api/sons                    → les tournois et le VS du jour du Discord (demandés au bot ; gardés 15 s par Vercel)
//   GET  /api/sons?t=<id>             → un tournoi : ses sons et le classement du peuple
//   GET  /api/sons?q=<recherche>      → chercher des sons sur Deezer (titre, artiste, pochette, extrait de 30 s)
//   GET  /api/sons?extraits=<id,id>   → les extraits de ces sons (les liens de Deezer expirent : gardés 5 min)
//   GET  /api/sons?importer=<lien>    → les titres d'une playlist (ou d'un album) Deezer ou Spotify publique
//   POST /api/sons { action, … }      → au nom du membre connecté avec Discord : moi, creer, supprimer, resultat ; pour
//                                       Liliano : masquer, vedette, vs-choisir. « jouee » (une partie finie) sans compte.
// Deezer et Spotify sont lus ici, sans clé : la page ne leur parle jamais directement (sauf pour lire un extrait).
// Le bot ne reçoit d'un son que son numéro Deezer, son titre, son artiste et sa pochette.
import { json, lireSession, memeSite } from "../lib/session.js";
import { demanderBot } from "../lib/bot.js";

const DEEZER = "https://api.deezer.com";
const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/129.0 Safari/537.36";
const MD5 = /^[0-9a-f]{32}$/;
const ID = /^[A-Za-z0-9_-]{6,16}$/;
const TAILLES = [8, 16, 32, 64];
const ACTIONS = new Set(["moi", "creer", "supprimer", "resultat", "jouee", "masquer", "vedette", "vs-choisir"]);
const propre = (t, max) => String(t ?? "").normalize("NFC").replace(/[\u0000-\u001f\u007f​-‏‪-‮⁦-⁩]/g, "").replace(/\s+/g, " ").trim().slice(0, max);
const extrait = (u) => (/^https:\/\/[a-z0-9-]+\.dzcdn\.net\/[^\s"'<>]+$/i.test(String(u || "")) ? String(u) : "");
const garder = (s) => ({ "Cache-Control": `public, max-age=0, s-maxage=${s}, stale-while-revalidate=${s * 4}` });

async function deezer(chemin) {
  const r = await fetch(DEEZER + chemin, { headers: { "User-Agent": UA, Accept: "application/json" }, signal: AbortSignal.timeout(7000) });
  if (!r.ok) throw new Error(`Deezer a répondu ${r.status}`);
  const d = await r.json();
  if (d?.error) throw new Error(d.error.message || "Deezer ne répond pas");
  return d;
}
// un son de Deezer, tel que le site le garde (avec son extrait, pour l'écouter tout de suite)
const unSon = (x) => {
  const md5 = MD5.test(String(x?.md5_image || "")) ? x.md5_image : MD5.test(String(x?.album?.md5_image || "")) ? x.album.md5_image : "";
  return { d: Number(x?.id) || 0, t: propre(x?.title, 90), a: propre(x?.artist?.name, 60), i: md5, p: extrait(x?.preview) };
};
const jouable = (s) => s.d > 0 && s.t && s.p;

// ---------- les liens de playlist (les mêmes que le blind test du bot) ----------
function analyserLien(lien) {
  const s = String(lien || "").trim();
  let m = s.match(/open\.spotify\.com\/(?:intl-[a-z-]+\/)?(?:embed\/)?(playlist|album)\/([A-Za-z0-9]{10,})/);
  if (m) return { source: "spotify", type: m[1], id: m[2] };
  m = s.match(/^spotify:(playlist|album):([A-Za-z0-9]{10,})$/);
  if (m) return { source: "spotify", type: m[1], id: m[2] };
  m = s.match(/deezer\.com\/(?:[a-z]{2}(?:-[a-z]{2})?\/)?(playlist|album)\/(\d+)/);
  if (m) return { source: "deezer", type: m[1], id: m[2] };
  if (/^https:\/\/(?:spotify\.link|link\.deezer\.com|deezer\.page\.link|dzr\.page\.link)\/[\w/?=&.-]+$/.test(s)) return { source: "court", url: s };
  return null;
}
const separerArtistes = (t) => String(t || "").replace(/ /g, " ").split(/\s*,\s*|\s+&\s+|\s+(?:feat\.?|ft\.?|featuring|x|et)\s+/i).map((a) => a.trim()).filter(Boolean);

async function importer(lien) {
  let l = analyserLien(lien);
  if (l?.source === "court") {
    // un lien raccourci (le bouton « Partager » des applis) : on suit la redirection
    const r = await fetch(l.url, { redirect: "follow", headers: { "User-Agent": UA }, signal: AbortSignal.timeout(7000) });
    l = analyserLien(r.url) || analyserLien((await r.text()).match(/https:\/\/(?:open\.spotify\.com|www\.deezer\.com)\/[^"'\s<>]+/)?.[0]);
  }
  if (!l || l.source === "court") return { erreur: "lien", texte: "Ce n'est pas un lien de playlist (ou d'album) Deezer ou Spotify." };
  if (l.source === "deezer") {
    const info = await deezer(`/${l.type}/${l.id}`);
    const page = await deezer(`/${l.type}/${l.id}/tracks?limit=100`);
    const sons = (Array.isArray(page?.data) ? page.data : []).map((x) => unSon({ ...x, album: x.album || { md5_image: info?.md5_image } })).filter(jouable);
    return { source: "deezer", nom: propre(info?.title, 60), sons };
  }
  // Spotify : sa page d'intégration publique donne les titres et les artistes ; le site les cherche ensuite sur Deezer
  const r = await fetch(`https://open.spotify.com/embed/${l.type}/${l.id}`, { headers: { "User-Agent": UA, "Accept-Language": "fr-FR,fr;q=0.9" }, signal: AbortSignal.timeout(7000) });
  if (!r.ok) return { erreur: "spotify", texte: `Spotify ne trouve pas cette ${l.type === "album" ? "album" : "playlist"} : est-elle bien publique ?` };
  const html = await r.text();
  const m = html.match(/<script[^>]*id="__NEXT_DATA__"[^>]*>([\s\S]*?)<\/script>/);
  let e = null;
  try { e = m ? JSON.parse(m[1])?.props?.pageProps?.state?.data?.entity : null; } catch { /* page changée */ }
  const liste = Array.isArray(e?.trackList) ? e.trackList : null;
  if (!liste) return { erreur: "spotify", texte: "Je n'arrive pas à lire cette page Spotify : essaie avec un lien Deezer." };
  const titres = liste.map((t) => ({ t: propre(t.title, 90), a: propre(separerArtistes(t.subtitle)[0], 60) })).filter((t) => t.t).slice(0, 100);
  return { source: "spotify", nom: propre(e.name || e.title, 60), titres };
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
    c.sons = d.sons.map((s) => ({ d: Number(s?.d) || 0, t: propre(s?.t, 90), a: propre(s?.a, 60), i: MD5.test(String(s?.i || "")) ? s.i : "" }));
    if (c.sons.some((s) => !Number.isSafeInteger(s.d) || s.d <= 0 || !s.t)) return null;
  }
  return c;
}

export async function GET(req) {
  const p = new URL(req.url).searchParams;
  try {
    if (p.has("q")) {
      const q = propre(p.get("q"), 80);
      if (q.length < 2) return json({ sons: [] });
      const d = await deezer(`/search?q=${encodeURIComponent(q)}&limit=25`);
      return json({ sons: (Array.isArray(d?.data) ? d.data : []).filter((x) => x?.readable !== false).map(unSon).filter(jouable) }, 200, garder(600));
    }
    if (p.has("extraits")) {
      const ids = [...new Set(String(p.get("extraits")).split(",").filter((x) => /^\d{1,15}$/.test(x)))].slice(0, 4);
      const liens = {};
      await Promise.all(ids.map(async (id) => {
        try { liens[id] = extrait((await deezer(`/track/${id}`))?.preview); } catch { liens[id] = ""; }
      }));
      return json({ extraits: liens }, 200, garder(300));
    }
    if (p.has("importer")) {
      const r = await importer(String(p.get("importer")).slice(0, 300));
      return json(r, r.erreur ? 400 : 200, r.erreur ? undefined : garder(600));
    }
  } catch {
    return json({ erreur: "deezer", texte: "Deezer ne répond pas pour l'instant, réessaie dans un moment." }, 502, { "Cache-Control": "public, max-age=0, s-maxage=10" });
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
  const action = String(d?.action || "");
  if (!ACTIONS.has(action)) return json({ erreur: "Action inconnue." }, 400);
  const champs = pourLeBot(d || {});
  if (!champs) return json({ erreur: "sons", texte: "Il faut 8, 16, 32 ou 64 sons." }, 400);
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
