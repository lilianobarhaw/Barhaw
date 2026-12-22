// Ce que la page affiche : ta chaîne, la rediff, tes potes, YouTube, le Discord, les événements et Chopper.
// Le bot le calcule (lib/site.js du bot) ; Vercel garde la réponse 20 s pour que le bot ne soit pas interrogé à chaque visite.
// Si le bot ne répond pas, la page affiche les événements prévus et dit que le reste revient bientôt.
import { json, lireSession, memeSite } from "../lib/session.js";
import { demanderBot } from "../lib/bot.js";
import { completerYoutube } from "../lib/youtube.js";

export async function GET(req) {
  // l'onglet Manga (la page /manga) a ses propres données : /api/public?page=manga (plus bas)
  if (pageDemandee(req) === "manga") return pageManga();
  // Devine le perso du jour (la page /devine) : /api/public?page=devine (plus bas)
  if (pageDemandee(req) === "devine") return pageDevine();
  // le duel d'opening du samedi soir (la page /opening) : /api/public?page=opening (plus bas)
  if (pageDemandee(req) === "opening") return pageOpening();
  // la Bourse des persos (la page /bourse) : /api/public?page=bourse (plus bas)
  if (pageDemandee(req) === "bourse") return pageBourse();
  try {
    const r = await demanderBot("/public", { delai: 3000 }); // au bout de 3 s sans réponse : le site passe en escale
    if (!r.ok) throw new Error(`le bot a répondu ${r.status}`);
    const d = await r.json();
    // la dernière vidéo longue reste en grand même après une série de Shorts (voir lib/youtube.js)
    if (d?.youtube) d.youtube = await completerYoutube(d.youtube);
    return json(d, 200, { "Cache-Control": dureeDeGarde(d) });
  } catch {
    return json({ horsLigne: true }, 200, { "Cache-Control": "public, max-age=0, s-maxage=10" });
  }
}
// Vercel garde la réponse 20 s, et peut la ressortir pendant 10 minutes le temps d'en demander une neuve. Mais une réponse
// d'avant l'ouverture de la VF 1.0 ne doit pas servir après l'heure : elle dirait encore « fermé ».
function dureeDeGarde(d) {
  const heure = Number(d?.v4?.ouverture) || 0, avant = d?.v4?.ouvert === false && Number(d.maj) < heure;
  const reste = avant ? Math.floor((heure - Date.now()) / 1000) : Infinity;
  const garde = Math.max(1, Math.min(20, reste)), secours = Math.max(0, Math.min(600, reste - garde));
  return `public, max-age=0, s-maxage=${garde}, stale-while-revalidate=${secours}`;
}

// L'onglet Manga (la page /manga) : la semaine des sorties d'épisodes, les derniers chapitres officiels, les trailers, les
// séries de la commu, les anniversaires des persos et le duel du jour. Le bot les prépare (GET /manga, lib/manga.js du bot,
// à partir de la 1.50.0) ; Vercel garde la réponse une minute. Un bot plus ancien ne connaît pas /manga (il répond 404) :
// la page dit alors que l'onglet arrive. Pas de fichier à part dans api/ : une fonction Vercel de moins.
// (quelle page demande-t-on ? Une adresse illisible ne doit jamais faire tomber /api/public : la page d'accueil en vit)
function pageDemandee(req) {
  try { return new URL(req?.url || "", "https://barhaw.vercel.app").searchParams.get("page"); } catch { return null; }
}
async function pageManga() {
  try {
    const r = await demanderBot("/manga", { delai: 4000 });
    if (r.status === 404) return json({ absent: true }, 200, { "Cache-Control": "public, max-age=0, s-maxage=60" });
    if (!r.ok) throw new Error(`le bot a répondu ${r.status}`);
    return json(await r.json(), 200, { "Cache-Control": "public, max-age=0, s-maxage=60, stale-while-revalidate=600" });
  } catch {
    return json({ horsLigne: true }, 200, { "Cache-Control": "public, max-age=0, s-maxage=10" });
  }
}

// DEVINE LE PERSO DU JOUR (la page /devine, bot 1.51.0) : pas de fichier à part dans api/ non plus.
//   GET  /api/public?page=devine → la partie publique (le bot, GET /devine) : le numéro du jour, le 1er indice, les noms
//        qu'on peut proposer, le compte du jour, la réponse d'hier, le classement du mois (des pseudos Discord, aucun
//        identifiant). Vercel la garde 30 s.
//   POST /api/public?page=devine { essais, perso } → un essai (ou rien : voir sa partie). Connecté avec Discord, le bot
//        reçoit l'identifiant de la session (jamais celui de la page) et vérifie que c'est un membre du serveur : sa
//        partie compte, c'est la même que sur Discord. Sans compte : les essais du navigateur, relus par le bot, qui ne
//        garde rien. Jamais gardé par Vercel.
async function pageDevine() {
  try {
    const r = await demanderBot("/devine", { delai: 4000 });
    if (r.status === 404) return json({ absent: true }, 200, { "Cache-Control": "public, max-age=0, s-maxage=60" });
    if (!r.ok) throw new Error(`le bot a répondu ${r.status}`);
    return json(await r.json(), 200, { "Cache-Control": "public, max-age=0, s-maxage=30, stale-while-revalidate=120" });
  } catch {
    return json({ horsLigne: true }, 200, { "Cache-Control": "public, max-age=0, s-maxage=10" });
  }
}
// LE DUEL D'OPENING (la page /opening, bot 1.52.0) : GET /api/public?page=opening → le bot, GET /opening : le duel en
// cours (deux anime, leurs affiches AniList, le numéro de la vidéo YouTube de leur opening et le moment de l'extrait, le
// score du moment), le dernier vainqueur et les derniers duels. Des œuvres et des nombres, aucun pseudo. Vercel la garde
// 30 s. Un bot plus ancien ne connaît pas /opening (404) : la page dit que le duel d'opening arrive.
async function pageOpening() {
  try {
    const r = await demanderBot("/opening", { delai: 4000 });
    if (r.status === 404) return json({ absent: true }, 200, { "Cache-Control": "public, max-age=0, s-maxage=60" });
    if (!r.ok) throw new Error(`le bot a répondu ${r.status}`);
    return json(await r.json(), 200, { "Cache-Control": "public, max-age=0, s-maxage=30, stale-while-revalidate=120" });
  } catch {
    return json({ horsLigne: true }, 200, { "Cache-Control": "public, max-age=0, s-maxage=10" });
  }
}
// LA BOURSE DES PERSOS (la page /bourse, bot 1.53.0) : pas de fichier à part dans api/ non plus.
//   GET  /api/public?page=bourse → le bot, GET /bourse : les persos du duel du jour et leur prix (avec leurs derniers prix),
//        le duel de midi (l'heure pour acheter), le classement du mois (des pseudos Discord, aucun identifiant), les
//        derniers mouvements et les podiums. Vercel la garde 30 s. Un bot plus ancien ne connaît pas /bourse (404) : la
//        page dit que la Bourse arrive.
//   POST /api/public?page=bourse { quoi, perso, nombre, tout } → voir son portefeuille, acheter, vendre, relancer. Seulement
//        connecté avec Discord : le bot reçoit l'identifiant de la session (jamais celui de la page), vérifie que c'est un
//        membre du serveur, et rend son portefeuille. Jamais gardé par Vercel.
async function pageBourse() {
  try {
    const r = await demanderBot("/bourse", { delai: 4000 });
    if (r.status === 404) return json({ absent: true }, 200, { "Cache-Control": "public, max-age=0, s-maxage=60" });
    if (!r.ok) throw new Error(`le bot a répondu ${r.status}`);
    return json(await r.json(), 200, { "Cache-Control": "public, max-age=0, s-maxage=30, stale-while-revalidate=120" });
  } catch {
    return json({ horsLigne: true }, 200, { "Cache-Control": "public, max-age=0, s-maxage=10" });
  }
}
const SANS_CACHE = { "Cache-Control": "no-store" };
const numeroPerso = (x) => (Number.isInteger(Number(x)) && Number(x) > 0 && Number(x) < 1e9 ? Number(x) : 0);
const QUOI_BOURSE = ["voir", "acheter", "vendre", "relancer"];
export async function POST(req) {
  const page = pageDemandee(req);
  if (page !== "devine" && page !== "bourse") return json({ erreur: "Demande inconnue." }, 404, SANS_CACHE);
  if (!memeSite(req)) return json({ erreur: "Demande refusée." }, 403, SANS_CACHE);
  let texte = "";
  try { texte = await req.text(); } catch { return json({ erreur: "Demande illisible." }, 400, SANS_CACHE); }
  if (texte.length > 2000) return json({ erreur: "Demande trop longue." }, 413, SANS_CACHE);
  let d;
  try { d = JSON.parse(texte || "{}"); } catch { return json({ erreur: "Demande illisible." }, 400, SANS_CACHE); }
  if (page === "bourse") return ordreBourse(req, d);
  const essais = (Array.isArray(d?.essais) ? d.essais : []).slice(0, 8).map(numeroPerso).filter(Boolean);
  const session = await lireSession(req);
  const corps = { essais, perso: numeroPerso(d?.perso), ...(session ? { id: String(session.id) } : {}) };
  try {
    const r = await demanderBot("/devine", { methode: "POST", corps, delai: 6000 });
    if (r.status === 404) return json({ absent: true }, 200, SANS_CACHE);
    const j = await r.json().catch(() => null);
    if (!r.ok || !j || typeof j !== "object") return json({ horsLigne: true }, 200, SANS_CACHE);
    return json({ ...j, connecte: Boolean(session) }, 200, SANS_CACHE);
  } catch {
    return json({ horsLigne: true }, 200, SANS_CACHE);
  }
}
// un ordre de la Bourse : seulement au nom du membre connecté (l'identifiant vient de la session, jamais de la page)
async function ordreBourse(req, d) {
  const session = await lireSession(req);
  if (!session) return json({ connecte: false, erreur: "Connecte-toi avec Discord pour jouer à la Bourse." }, 200, SANS_CACHE);
  const quoi = QUOI_BOURSE.includes(d?.quoi) ? d.quoi : "voir";
  const corps = { id: String(session.id), quoi, perso: numeroPerso(d?.perso), nombre: Math.min(100, Math.max(1, Math.floor(Number(d?.nombre) || 1))), tout: d?.tout === true };
  try {
    const r = await demanderBot("/bourse", { methode: "POST", corps, delai: 6000 });
    if (r.status === 404) return json({ absent: true, connecte: true }, 200, SANS_CACHE);
    const j = await r.json().catch(() => null);
    if (!r.ok || !j || typeof j !== "object") return json({ horsLigne: true, connecte: true }, 200, SANS_CACHE);
    return json({ ...j, connecte: true }, 200, SANS_CACHE);
  } catch {
    return json({ horsLigne: true, connecte: true }, 200, SANS_CACHE);
  }
}
