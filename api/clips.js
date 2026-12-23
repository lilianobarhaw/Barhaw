// L'atelier des clips (la page /clips) : tout passe par le bot (lib/atelier.js du bot, route POST /atelier), au nom du
// membre connecté avec Discord. Le bot vérifie qu'il est certifié par Liliano (et reconnaît Liliano pour la partie admin).
//   POST /api/clips { quoi: "direct" }                                            → en direct : ce que font les clippeurs (Liliano, bot 1.64.0)
//   POST /api/clips { quoi: "statut" | "moi" | "lives" }                         → son atelier, les derniers lives autorisés
//   POST /api/clips { quoi: "analyser" | "analyse", vod }                         → lancer l'analyse d'un live, en voir l'avancée
//   analyser { …, portee: "1h" | "2h" | "tout" }                                → ce que l'IA lit (bot 1.72.0)
//   POST /api/clips { quoi: "fabriquer", vod, debut, fin, mise, style, ips, accroche, titre, coupe, zoom, blancs }
//   POST /api/clips { quoi: "auto", vod, nombre, mise, style, zoom, blancs }      → les meilleurs moments du live, d'un coup
//   corriger { …, hook: "auto" | null | { debut, fin } }                          → le hook du clip (bot 1.56.0)
//   POST /api/clips { quoi: "collab", vod }                                       → avec qui il était en live, et ce que ça coûterait (Liliano, bot 1.74.0)
//   POST /api/clips { quoi: "collab-repondre", vod, choix: "non" | "vue" | "live", avec }  → sa réponse ; analyser et reanalyser : collab, avec
//   corriger { …, duo, vues: [{ t, vue }], sonDuo }                               → les deux vues d'un clip (bot 1.74.0)
//   POST /api/clips { quoi: "clip" | "supprimer", clip }
//   POST /api/clips { quoi: "corriger", clip, mots, accroche, titre, style, mise, debut, fin, cam, jeu, vertical, zoom, blancs }
//                                                                              → éditer le clip (bot 1.54.2 pour la coupe et le cadrage)
//   POST /api/clips { quoi: "admin" | "chercher" | "certifier" | "decertifier" | "chaine-ajouter" | "chaine-retirer"
//                     | "chaine-cam" | "chaine-cadre" | "chaine-cam-auto" | "reglages", … }   → Liliano seulement (le bot vérifie)
// Les vidéos ne passent pas par ici : le bot les sert lui-même par son adresse sécurisée, avec des liens signés.
// L'atelier fait le dérush (trouver et couper les moments, un hook au début) : plus de musique ni de bruitages, la page
// demande toujours les clips sans son ajouté.
import { json, lireSession, memeSite } from "../lib/session.js";
import { demanderBot } from "../lib/bot.js";

const QUOI = new Set(["statut", "moi", "lives", "analyser", "analyse", "fabriquer", "clip", "supprimer", "corriger", "admin", "chercher", "certifier", "decertifier", "chaine-ajouter", "chaine-retirer", "chaine-cam", "chaine-cadre", "chaine-cam-auto", "chaine-image", "reglages", "auto", "direct", "partager", "collab", "collab-repondre"]);
const MISES = new Set(["cam-jeu", "jeu", "centre"]);
const STYLES = new Set(["barhaw", "simple", "aucun"]);
const texte = (v, max) => String(v ?? "").replace(/[\u0000-\u001f]/g, " ").slice(0, max);
// (bot 1.67.0) l'accroche peut avoir des emojis (2 à 11 unités chacun) : plus de place, sans couper un emoji en deux ; le bot
// garde 40 caractères visibles et 3 emojis au plus
const texteAvecEmojis = (v, max) => { const t = texte(v, max); return /[\ud800-\udbff]$/.test(t) ? t.slice(0, -1) : t; };
const SONS_JEU = new Set(["baisse", "normal", "coupe"]);
const PORTEES = new Set(["1h", "2h", "tout"]);
// (bot 1.74.0) les deux vues : la réponse à « J'analyse aussi son live ? », et l'écran montré à un moment du clip
const CHOIX_COLLAB = new Set(["non", "vue", "live"]);
const VUES = new Set(["moi", "deux", "pote"]);
const LOGIN = /^[a-z0-9_]{3,25}$/;
const nombre = (v, min, max) => (Number.isFinite(v) && v >= min && v <= max ? v : null);
const zone = (z) => (z && typeof z === "object" ? Object.fromEntries(["x", "y", "l", "h"].map((k) => [k, nombre(Number(z[k]), 0, 1)])) : null);

export async function POST(req) {
  if (!memeSite(req)) return json({ erreur: "Demande refusée." }, 403);
  const session = await lireSession(req);
  if (!session) return json({ erreur: "connexion", texte: "Connecte-toi avec Discord pour ouvrir l'atelier des clips." }, 401);
  let d = {};
  try { d = await req.json(); } catch {}
  const quoi = QUOI.has(d?.quoi) ? d.quoi : "moi";
  const corps = { id: String(session.id), quoi };
  if (/^\d{5,14}$/.test(String(d.vod || ""))) corps.vod = String(d.vod);
  if (/^[a-z0-9]{12}$/.test(String(d.clip || ""))) corps.clip = String(d.clip);
  if (quoi === "fabriquer") {
    corps.debut = nombre(d.debut, 0, 200_000);
    corps.fin = nombre(d.fin, 0, 200_000);
    corps.ips = d.ips === 60 ? 60 : 30;
  }
  if (quoi === "fabriquer" || quoi === "auto") {
    // la coupe intelligente et les zooms sont cochés au départ ; « Couper les blancs et les « euh » » aussi depuis le bot 1.59.0
    // (la page l'envoie cochée ; une vieille page qui ne l'envoie pas garde l'ancien réglage : non)
    corps.zoom = d.zoom !== false;
    corps.blancs = d.blancs === true;
    corps.son = false; // le dérush seulement : jamais de musique ni de bruitages ajoutés
    corps.hook = d.hook !== false; // le hook : le moment le plus fort montré au tout début (bot 1.56.0)
    corps.action = d.action !== false; // (bot 1.70.0) le zoom qui suit l'action du jeu, en mise « jeu en grand »
    if (quoi === "fabriquer") corps.coupe = d.coupe !== false;
    else corps.nombre = nombre(d.nombre, 1, 5) || 3;
  }
  if (quoi === "auto") {
    if (MISES.has(d.mise)) corps.mise = d.mise;
    if (STYLES.has(d.style)) corps.style = d.style;
  }
  // (bot 1.68.0) le son du jeu : baissé (la voix devant), normal ou coupé (la voix seule)
  if ((quoi === "fabriquer" || quoi === "auto" || quoi === "corriger") && SONS_JEU.has(d.sonJeu)) corps.sonJeu = d.sonJeu;
  if (quoi === "fabriquer" || quoi === "corriger") {
    if (MISES.has(d.mise)) corps.mise = d.mise;
    if (STYLES.has(d.style)) corps.style = d.style;
    if (typeof d.accroche === "string") corps.accroche = texteAvecEmojis(d.accroche, 120);
    if (typeof d.titre === "string") corps.titre = texte(d.titre, 90);
  }
  if (quoi === "corriger" && Array.isArray(d.mots)) corps.mots = d.mots.slice(0, 2000).map((m) => texte(m, 40));
  if (quoi === "corriger") {
    // la coupe et le cadrage du clip (null : revenir au cadrage de la chaîne)
    if (d.debut !== undefined) corps.debut = nombre(d.debut, 0, 200_000);
    if (d.fin !== undefined) corps.fin = nombre(d.fin, 0, 200_000);
    for (const k of ["cam", "jeu", "vertical"]) if (d[k] !== undefined) corps[k] = d[k] === null ? null : zone(d[k]);
    if (typeof d.zoom === "boolean") corps.zoom = d.zoom;
    if (typeof d.blancs === "boolean") corps.blancs = d.blancs;
    if (typeof d.action === "boolean") corps.action = d.action;
  }
  // le hook : « auto » (le bot rechoisit), null (pas de hook), ou { debut, fin } dans le clip
  if (quoi === "corriger" && (d.hook === "auto" || d.hook === null)) corps.hook = d.hook;
  else if (quoi === "corriger" && d.hook && typeof d.hook === "object") {
    const debut = nombre(Number(d.hook.debut), 0, 200), fin = nombre(Number(d.hook.fin), 0, 200);
    if (debut !== null && fin !== null) corps.hook = { debut, fin };
  }
  // l'image du live envoyée par Liliano pour placer la cam (un JPEG en base64, refait par la page en 1280 × 720)
  if (quoi === "chaine-image") corps.image = typeof d.image === "string" && d.image.length <= 2_000_000 && /^[A-Za-z0-9+/]+={0,2}$/.test(d.image) ? d.image : "";
  if (quoi === "chercher") corps.texte = texte(d.texte, 32);
  // (bot 1.72.0) ce que l'IA lit : la 1re heure, les 2 premières heures ou tout le live
  if (quoi === "analyser" && PORTEES.has(d.portee)) corps.portee = d.portee;
  // (bot 1.74.0) les deux vues : la réponse, avant l'analyse ou après ; et sur un clip : oui ou non, quand changer d'écran, le son
  if (quoi === "analyser" && CHOIX_COLLAB.has(d.collab)) corps.collab = d.collab;
  if (quoi === "collab-repondre") corps.choix = CHOIX_COLLAB.has(d.choix) ? d.choix : "";
  if ((quoi === "analyser" || quoi === "collab-repondre") && LOGIN.test(String(d.avec || "").toLowerCase())) corps.avec = String(d.avec).toLowerCase();
  if ((quoi === "fabriquer" || quoi === "auto" || quoi === "corriger") && typeof d.duo === "boolean") corps.duo = d.duo;
  if (quoi === "corriger") {
    if (d.sonDuo === "suit" || d.sonDuo === "moi") corps.sonDuo = d.sonDuo;
    if (Array.isArray(d.vues)) corps.vues = d.vues.slice(0, 30).map((v) => ({ t: nombre(Number(v?.t), 0, 200), vue: VUES.has(v?.vue) ? v.vue : "" })).filter((v) => v.t !== null && v.vue);
  }
  // (bot 1.66.0) partager un clip : la liste des clippeurs (identifiants Discord) qui le voient ; vide = plus partagé
  if (quoi === "partager") corps.qui = Array.isArray(d.qui) ? [...new Set(d.qui.map(String).filter((x) => /^\d{5,25}$/.test(x)))].slice(0, 50) : [];
  if (quoi === "certifier" || quoi === "decertifier") {
    corps.qui = /^\d{5,25}$/.test(String(d.qui || "")) ? String(d.qui) : "";
    corps.nomQui = texte(d.nomQui, 40);
  }
  if (quoi.startsWith("chaine-")) corps.login = texte(d.login, 80);
  if (quoi === "chaine-cam") {
    corps.cam = d.cam === null ? null : zone(d.cam);
    corps.jeu = d.jeu === null ? null : zone(d.jeu);
  }
  if (quoi === "reglages") {
    if (Number.isInteger(d.parJour)) corps.parJour = d.parJour;
    if (typeof d.autoAnalyse === "boolean") corps.autoAnalyse = d.autoAnalyse;
    if (Number.isInteger(d.autoClips)) corps.autoClips = d.autoClips;
  }
  try {
    const r = await demanderBot("/atelier", { methode: "POST", corps, delai: 25_000 });
    const reponse = await r.json().catch(() => ({ erreur: "Réponse du bot illisible." }));
    return json(reponse, r.status);
  } catch {
    return json({ erreur: "escale", texte: "⚓ Le navire fait escale au port (le bot fait une pause). Réessaie dans quelques minutes !" }, 503);
  }
}
