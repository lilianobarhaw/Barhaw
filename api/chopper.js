// Chopper sur le site.
//   GET  /api/chopper?image=carte                 → sa carte (PNG)
//   GET  /api/chopper?image=anim&type=nourrir     → une de ses animations (GIF) ; aussi jouer, niveau, grandit, defi, deprime, gueri
//   GET  /api/chopper?image=wanted&cle=…          → l'affiche WANTED d'un chasseur (PNG), par la clé publique de son avis de recherche
//   GET  /api/chopper?image=avatar&u=avatars/…    → une photo de profil Discord (PNG 256), relayée depuis cdn.discordapp.com :
//        les affiches 3D lisent ses pixels pour découper la personne, ce qu'un navigateur n'accepte que d'une image du site
//   POST /api/chopper  { action: "etat" | "nourrir" | "jouer" | "parler" | "jeu-debut" | "jeu-fin", message, partie, score }
//        → au nom du membre connecté avec Discord ; le bot vérifie qu'il est sur le serveur Barhaw
//          et applique les mêmes règles que sur Discord (une fois par jour pour nourrir et jouer).
//          Le goûter de Chopper : jeu-debut ouvre une partie chez le bot, jeu-fin rend le score (vérifié par le bot).
//   POST /api/chopper  { action: "cartes" | "carte-tirer" } → l'album du membre, ou sa carte du jour (tirée par le bot)
//   POST /api/chopper  { action: "jeux" | "jeu-ouvrir" | "rumble-fin" | "quiz-repondre" | "docteur-fin" | "memory-fin" | "course-fin" | "traversee-fin", jeu, niveau, partie, … }
//        → les jeux du site (la Rumble Ball, le quiz One Piece, Docteur Chopper, le Memory, la course), vérifiés et corrigés par le bot
//   POST /api/chopper  { action: "chasse" | "prime-activer" | "prime-retirer" | "boss-attaquer" }
//        → la chasse : son avis de recherche WANTED (créer, retirer) et l'attaque du jour contre le boss de la semaine
//   POST /api/chopper  { action: "faille" | "faille-lier" | "faille-verifier" | "faille-retirer", riotId }
//        → La Faille des potes : relier son compte LoL (Riot ID puis icône de profil), le retirer, voir ses games notées
//   POST /api/chopper  { action: "valorant" | "valorant-demander" | "valorant-annuler" | "valorant-retirer", riotId, accord }
//        → Valorant des potes : ses games notées, son Riot ID (à lui seul), demander la liaison (un admin l'accepte ensuite
//          sur Discord), annuler sa demande, retirer son compte.
//   POST /api/chopper  { action: "grandline" | "grandline-voter" | "grandline-bouteille", choix }
//        → GRAND LINE : ce que le membre a ramé, son vote au carrefour (choix : l'île), ouvrir la bouteille à la mer
//   POST /api/chopper  { action: "flotte" | "flotte-choisir", commu }
//   POST /api/chopper  { action: "bahriot" | "bahriot-inscrire" | "bahriot-desinscrire" }   (la SEMAINE BAHRIOT)
//   POST /api/chopper  { action: "guerre" | "guerre-engager" | "guerre-quitter" | "guerre-voter", ile }   (la Guerre des commus :
//        son camp et ses troupes, s'engager pour son équipage, son vote pour l'île du soir ; le bot vérifie tout)
//        → la flotte des commus (V4) : de quels serveurs de la course le membre est membre (le bot répond oui ou non,
//          serveur par serveur), son équipage, et son choix d'équipage s'il est sur plusieurs (bloqué jusqu'au trésor).
//          Les actions de GRAND LINE disent aussi quel navire elles visent (commu) : le bot vérifie que c'est son équipage.
//   POST /api/chopper  { action: "mer" | "mer-embarquer" | "mer-regarder" | "mer-lancer" | "mer-depart" | "mer-arreter", salle, essai }
//        → la mer en direct : les mers ouvertes, un billet pour monter à bord (ou regarder une mer d'essai) sur le serveur
//          en direct du bot, et le panneau de Liliano et des capitaines (ouvrir la mer, le départ, la fermer)
//   POST /api/chopper  { action: "fideles" | "fideles-code" | "fideles-retirer" }
//        → les fidèles du stream : son temps sur le live, un code pour relier son Twitch (« !lier CODE » dans le chat), tout retirer
//   POST /api/chopper  { action: "battle" | "battle-rhum", pour }
//        → la Battle Royale de GRAND LINE : son pirate sur l'île et son tonneau ; envoyer son tonneau de rhum au pirate n° pour
//   POST /api/chopper  { action: "creatures" | "creatures-filet" | "creatures-evoluer", apparition, espece }
//   POST /api/chopper  { action: "fruits" | "fruit-main" | "fruit-manger" | "fruit-entrainer" | "fruit-rendre", apparition }  (les Fruits du démon)
//   POST /api/chopper  { action: "techniques" | "technique-piocher" | "technique-vue" | "technique-entrainer" }  (les Techniques : la roulette)
//        → les Créatures de GRAND LINE (VF 1.0) : le Bestiaire du membre, un filet sur la créature du Discord, l'évolution
//   POST /api/chopper  { action: "pirate" | "pirate-enregistrer", code }
//        → « Crée ton pirate » (VF 1.0) : son pirate en 3D (un petit code de choix, voir js/pirate-code.js) et les créatures
//          de son Bestiaire qui peuvent l'accompagner ; le garder (le bot vérifie le code et le compagnon)
import { json, lireSession, memeSite } from "../lib/session.js";
import { demanderBot } from "../lib/bot.js";

const ANIMATIONS = new Set(["nourrir", "jouer", "niveau", "grandit", "defi", "deprime", "gueri"]);
const ACTIONS = new Set(["etat", "nourrir", "jouer", "parler", "jeu-debut", "jeu-fin", "cartes", "carte-tirer", "jeux", "jeu-ouvrir", "rumble-fin", "quiz-repondre", "docteur-fin", "memory-fin", "course-fin", "traversee-fin", "chasse", "prime-activer", "prime-retirer", "boss-attaquer", "faille", "faille-lier", "faille-verifier", "faille-retirer", "grandline", "grandline-voter", "grandline-bouteille", "flotte", "flotte-choisir", "fideles", "fideles-code", "fideles-retirer", "boss-live", "boss-live-frapper", "bahriot", "bahriot-inscrire", "bahriot-desinscrire", "guerre", "guerre-engager", "guerre-quitter", "guerre-voter", "mer", "mer-embarquer", "mer-regarder", "mer-lancer", "mer-depart", "mer-arreter", "valorant", "valorant-demander", "valorant-annuler", "valorant-retirer", "creatures", "creatures-filet", "creatures-evoluer", "fruits", "fruit-main", "fruit-manger", "fruit-entrainer", "fruit-rendre", "techniques", "technique-piocher", "technique-vue", "technique-entrainer", "battle", "battle-rhum", "pirate", "pirate-enregistrer"]);
const JEUX = new Set(["rumble", "quiz", "docteur", "memory", "course", "traversee"]);
const NIVEAUX = new Set(["facile", "moyen", "difficile"]);
const entier = (v, min, max) => (Number.isInteger(v) && v >= min && v <= max ? v : -1);

// le chemin d'une photo de profil sur le CDN de Discord (rien d'autre n'est relayé)
const PHOTO = /^((?:guilds\/\d{5,25}\/users\/\d{5,25}\/)?avatars\/(?:\d{5,25}\/)?(?:a_)?[0-9a-f]{32}|embed\/avatars\/\d)$/;
async function photo(chemin) {
  if (!PHOTO.test(chemin)) return json({ erreur: "Photo inconnue." }, 404);
  try {
    const r = await fetch(`https://cdn.discordapp.com/${chemin}.png?size=256`, { signal: AbortSignal.timeout(6000) });
    if (!r.ok || !/^image\//.test(r.headers.get("content-type") || "")) return json({ erreur: "Photo introuvable." }, 404, { "Cache-Control": "public, s-maxage=300" });
    const corps = await r.arrayBuffer();
    if (corps.byteLength > 2_000_000) return json({ erreur: "Photo trop lourde." }, 404);
    return new Response(corps, { headers: { "Content-Type": "image/png", "Cache-Control": "public, max-age=86400, s-maxage=604800, immutable", "X-Content-Type-Options": "nosniff" } });
  } catch {
    return json({ erreur: "Photo indisponible." }, 404, { "Cache-Control": "public, s-maxage=60" });
  }
}

export async function GET(req) {
  const u = new URL(req.url);
  const image = u.searchParams.get("image");
  if (image === "avatar") return photo(String(u.searchParams.get("u") || ""));
  let chemin = "";
  if (image === "carte") chemin = "/chopper/carte";
  if (image === "anim" && ANIMATIONS.has(u.searchParams.get("type"))) {
    const q = new URLSearchParams({ type: u.searchParams.get("type") });
    const niveau = Number(u.searchParams.get("niveau"));
    if (Number.isInteger(niveau) && niveau > 0 && niveau < 1000) q.set("niveau", String(niveau));
    const stade = String(u.searchParams.get("stade") || "");
    if (/^[\p{L} ]{1,20}$/u.test(stade)) q.set("stade", stade);
    chemin = "/chopper/anim?" + q;
  }
  const cle = String(u.searchParams.get("cle") || "");
  if (image === "wanted" && /^[0-9a-f]{12}$/.test(cle)) chemin = "/wanted?cle=" + cle;
  if (!chemin) return json({ erreur: "Image inconnue." }, 404);
  try {
    const r = await demanderBot(chemin, { delai: 20000 });
    if (!r.ok) return json({ erreur: "Image indisponible pour l'instant." }, 404, { "Cache-Control": "public, s-maxage=30" });
    return new Response(await r.arrayBuffer(), {
      headers: {
        "Content-Type": image === "anim" ? "image/gif" : "image/png",
        "Cache-Control": image === "carte" ? "public, max-age=0, s-maxage=30, stale-while-revalidate=300"
          : image === "wanted" ? "public, max-age=60, s-maxage=120"
          : "public, max-age=86400, s-maxage=604800",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch {
    return json({ erreur: "escale", texte: "⚓ Le navire fait escale au port pour prendre des provisions (le bot fait une pause). Il revient vite !" }, 503);
  }
}

export async function POST(req) {
  if (!memeSite(req)) return json({ erreur: "Demande refusée." }, 403);
  const session = await lireSession(req);
  if (!session) return json({ erreur: "connexion", texte: "Connecte-toi avec Discord pour jouer avec Chopper." }, 401);
  let d = {};
  try { d = await req.json(); } catch {}
  const action = ACTIONS.has(d?.action) ? d.action : "etat";
  const corps = { id: String(session.id), action };
  if (action === "parler") corps.message = String(d.message || "").slice(0, 300);
  if (action === "jeu-fin") {
    corps.partie = /^[0-9a-f]{24}$/.test(String(d.partie || "")) ? String(d.partie) : "";
    corps.score = Number.isInteger(d.score) ? d.score : -1;
  }
  if (action === "jeu-ouvrir") {
    corps.jeu = JEUX.has(d.jeu) ? d.jeu : "rumble";
    if (corps.jeu === "quiz") corps.niveau = NIVEAUX.has(d.niveau) ? d.niveau : "moyen";
  }
  if (["rumble-fin", "quiz-repondre", "docteur-fin", "memory-fin", "course-fin", "traversee-fin"].includes(action)) corps.partie = /^[0-9a-f]{24}$/.test(String(d.partie || "")) ? String(d.partie) : "";
  if (action === "docteur-fin") {
    corps.soignes = entier(d.soignes, 0, 500);
    corps.score = entier(d.score, 0, 10000);
  }
  if (action === "memory-fin") corps.coups = entier(d.coups, 0, 500);
  if (action === "course-fin") corps.distance = entier(d.distance, 0, 1_000_000);
  if (action === "traversee-fin") {
    corps.distance = entier(d.distance, 0, 1_000_000);
    corps.tonneaux = entier(d.tonneaux, 0, 100_000);
  }
  if (action === "rumble-fin") {
    corps.transformations = entier(d.transformations, 0, 7);
    corps.score = entier(d.score, 0, 1000);
  }
  // la mer en direct : la mer visée (l'identifiant d'une commu) ; mer-lancer peut ouvrir une mer d'essai
  if (action.startsWith("mer")) {
    corps.salle = /^[a-z0-9]{2,20}$/.test(String(d.salle || "")) ? String(d.salle) : "";
    if (action === "mer-lancer") corps.essai = d.essai === true;
  }
  // la Guerre des commus : l'île de son vote (vide : retirer son vote)
  if (action === "guerre-voter") corps.ile = /^[a-z0-9-]{2,30}$/.test(String(d.ile || "")) ? String(d.ile) : "";
  if (action === "grandline-voter") corps.choix = /^[a-z]{2,20}$/.test(String(d.choix || "")) ? String(d.choix) : "";
  // la flotte (V4) : le navire visé (l'identifiant d'une commu de la course) ; le bot vérifie le reste
  if ((action.startsWith("grandline") || action === "flotte-choisir") && /^[a-z0-9]{2,20}$/.test(String(d.commu || ""))) corps.commu = String(d.commu);
  if (action === "faille-lier") corps.riotId = String(d.riotId || "").replace(/[\u0000-\u001f]/g, "").slice(0, 40);
  // Valorant des potes : le Riot ID tapé par le membre et son accord ; un admin valide ensuite sur Discord
  if (action === "valorant-demander") {
    corps.riotId = String(d.riotId || "").replace(/[\u0000-\u001f]/g, "").slice(0, 40);
    corps.accord = d.accord === true;
  }
  if (action === "quiz-repondre") corps.choix = d.choix === null ? null : entier(d.choix, 0, 3);
  // les Créatures de GRAND LINE : la créature visée par le filet, l'espèce à faire évoluer (le bot vérifie le reste)
  if (action === "creatures-filet") corps.apparition = /^c\d{1,9}-[a-z0-9]{4,12}$/.test(String(d.apparition || "")) ? String(d.apparition) : "";
  if (action === "creatures-evoluer") corps.espece = /^[a-z]{3,20}$/.test(String(d.espece || "")) ? String(d.espece) : "";
  if (action === "fruit-main") corps.apparition = /^\d{1,9}-[a-z0-9]{4,12}$/.test(String(d.apparition || "")) ? String(d.apparition) : "";
  // la Battle Royale : le numéro du pirate qui reçoit le tonneau de rhum (le bot vérifie le reste)
  if (action === "battle-rhum") corps.pour = entier(d.pour, 0, 999);
  // ton pirate en 3D : le code de ses choix (le bot vérifie chaque caractère, et que le compagnon est dans son Bestiaire)
  if (action === "pirate-enregistrer") corps.code = /^[a-z0-9]{2,60}(\.[a-z]{3,20})?$/.test(String(d.code || "")) ? String(d.code) : "";
  try {
    const r = await demanderBot("/chopper", { methode: "POST", corps, delai: 25000 });
    const reponse = await r.json().catch(() => ({ erreur: "Réponse du bot illisible." }));
    return json(reponse, r.status);
  } catch {
    // le bot est en pause (maintenance, redémarrage) : la page passe en « escale »
    return json({ erreur: "escale", texte: "⚓ Le navire fait escale au port pour prendre des provisions (le bot fait une pause). Il revient vite : réessaie dans quelques minutes !" }, 503);
  }
}
