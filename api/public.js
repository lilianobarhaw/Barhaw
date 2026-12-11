// Ce que la page affiche : ta chaîne, la rediff, tes potes, YouTube, le Discord, les événements et Chopper.
// Le bot le calcule (lib/site.js du bot) ; Vercel garde la réponse 20 s pour que le bot ne soit pas interrogé à chaque visite.
// Si le bot ne répond pas, la page affiche les événements prévus et dit que le reste revient bientôt.
import { json } from "../lib/session.js";
import { demanderBot } from "../lib/bot.js";
import { completerYoutube } from "../lib/youtube.js";

export async function GET(req) {
  // l'onglet Manga (la page /manga) a ses propres données : /api/public?page=manga (plus bas)
  if (pageDemandee(req) === "manga") return pageManga();
  try {
    const r = await demanderBot("/public", { delai: 3000 }); // au bout de 3 s sans réponse : le site passe en escale
    if (!r.ok) throw new Error(`le bot a répondu ${r.status}`);
    const d = await r.json();
    // la dernière vidéo longue reste en grand même après une série de Shorts (voir lib/youtube.js)
    if (d?.youtube) d.youtube = await completerYoutube(d.youtube);
    return json(d, 200, { "Cache-Control": "public, max-age=0, s-maxage=20, stale-while-revalidate=600" });
  } catch {
    return json({ horsLigne: true }, 200, { "Cache-Control": "public, max-age=0, s-maxage=10" });
  }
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
