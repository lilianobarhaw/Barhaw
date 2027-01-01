// LE SPIKE DES POTES (barhaw.vercel.app/spike) : le défi VALORANT de la semaine. La page ne parle jamais à HenrikDev ni à Riot : elle montre ce que le bot a
// enregistré (les données publiques) et, pour le membre connecté, ses propres games (/api/chopper, action « valorant »).
// Relier son compte : se connecter avec Discord, cocher l'accord, taper son Riot ID ; un admin valide ensuite sur Discord. Le Riot ID n'est montré qu'au membre.
// Le retour de Discord arrive ici avec ?liaison=… quand il y a quelque chose à dire.
import { $, el, vider, nombre, pluriel, suivre, quiSuisJe, agir, barre, site } from "./commun.js";
import { une, classement, fil, echelle, note, portrait, quand, memoire, remettreALHeure } from "./defi.js";
const virgule = (v) => Number(v).toFixed(2).replace(".", ","), pct = (x) => (x === null || x === undefined || !Number.isFinite(Number(x)) ? "–" : `${Math.round(Number(x) * 100)} %`);
const STATS = { acs: ["ACS", (v) => String(Math.round(v))], fb: ["First bloods par round", virgule], hs: ["Headshots", pct], assists: ["Assists par round", virgule], impact: ["Rounds utiles", pct], objectif: ["Plants et désamorçages par round", virgule], survie: ["Rounds finis en vie", pct] };
const resultat = (g) => (g.victoire === true ? "victoire" : g.victoire === false ? "défaite" : "match nul"), change = memoire();

// ---------- ce que dit le retour de Discord ----------
const LIAISONS = {
  ok: ["C’est relié ! Tes prochaines games compteront, 5 à 15 minutes après leur fin.", false],
  "pas-riot": ["Discord n’a montré aucun compte Riot Games à Barhaw : rien n’a été relié.", true],
  introuvable: ["Ce compte Riot n’a pas encore de profil VALORANT. Lance une partie, puis recommence.", true],
  pris: ["Ce compte VALORANT est déjà relié à un autre membre du Discord.", true],
  deja: ["Un autre compte VALORANT est déjà relié. Retire-le d’abord pour en mettre un autre.", true],
  "pas-membre": ["Rejoins le Discord Barhaw pour entrer dans Le Spike des potes.", true],
  "pas-cle": ["Le Spike des potes ouvre très bientôt : rien n’a été enregistré, reviens dans un moment.", true],
  "riot-id": ["Le compte Riot de ton Discord n’a pas de Riot ID lisible. Reconnecte-le dans Discord, puis recommence.", true],
  annule: ["Liaison annulée : rien n’a été enregistré.", true],
  "pas-acces": ["Discord n’a pas donné l’accès à tes comptes connectés. Recommence et clique « Autoriser » sur la page de Discord.", true],
  accord: ["Coche la case d’accord avant de relier ton compte.", true],
  escale: ["Le bot fait une petite pause. Réessaie dans quelques minutes.", true],
};
const SERVICES = { riotgames: "Riot Games", leagueoflegends: "League of Legends", crunchyroll: "Crunchyroll", spotify: "Spotify", twitch: "Twitch", xbox: "Xbox", youtube: "YouTube", steam: "Steam", playstation: "PlayStation", battlenet: "Battle.net", epicgames: "Epic Games", github: "GitHub", reddit: "Reddit", twitter: "X", tiktok: "TikTok", instagram: "Instagram", facebook: "Facebook", roblox: "Roblox", bungie: "Bungie.net", "amazon-music": "Amazon Music", domain: "un nom de domaine", ebay: "eBay", paypal: "PayPal", bluesky: "Bluesky", mastodon: "Mastodon", skype: "Skype", samsung: "Samsung" };
function lireRetour() {
  const u = new URL(location.href), l = u.searchParams.get("liaison"); if (!l) return null;
  let [texte, erreur] = LIAISONS[l] || ["Les données VALORANT ne répondent pas pour l’instant. Réessaie dans un moment.", true], details = [];
  if (l === "pas-riot") { // le compte Discord utilisé et ce que Discord a montré, pour voir tout de suite ce qui cloche
    const qui = (u.searchParams.get("compte") || "").slice(0, 40), vus = (u.searchParams.get("vus") || "").split(",").filter((t) => /^[a-z0-9-]{2,24}$/.test(t) && t !== "aucune");
    if (vus.includes("riotgames") || vus.includes("leagueoflegends")) texte = `Discord a montré une connexion Riot${qui ? ` sur ton compte « ${qui} »` : ""}, mais elle est révoquée ou sans Riot ID : rien n’a été relié. Dans Discord, va dans Paramètres puis Connexions, retire Riot Games et reconnecte-le.`;
    else if (qui) texte = `Discord a montré à Barhaw ton compte « ${qui} » ${vus.length ? `avec ${vus.length > 1 ? "ces connexions" : "cette connexion"} : ${vus.map((t) => SERVICES[t] || t).join(", ")}` : "sans aucune connexion"}. Riot Games n’y est pas : rien n’a été relié.`;
    details = ["Ce n’est pas ton compte ? Sur la page d’autorisation de Discord, change de compte (en haut), puis recommence.", "Dans Discord, Paramètres puis Connexions : Riot Games doit apparaître avec ton Riot ID, sur ce même compte. Sinon, ajoute-le là (icône Riot Games).", "Riot Games y est déjà ? Active « Afficher sur le profil » sur cette connexion, puis recommence. Toujours rien : retire-la et reconnecte-la."];
  }
  for (const p of ["liaison", "compte", "vus"]) u.searchParams.delete(p);
  history.replaceState(history.state, "", u.pathname + u.search + u.hash); return { texte, erreur, details };
}
let message = lireRetour();
barre();

// ---------- le défi ----------
const infos = () => site.d?.valorant || null, enPause = () => Boolean(site.d?.horsLigne);
const pareille = (g) => ({ nom: g.nom, qui: g.agent, role: [String(g.roleNom || "").toLowerCase(), g.carte].filter(Boolean).join(", "), image: g.image, note: g.note, k: g.k, d: g.d, a: g.a, raisons: g.raisons, duo: g.duo, points: g.points, fin: g.fin, gagnee: g.victoire === true, issue: [resultat(g), g.scoreMap].filter(Boolean).join(" ") });
function rendre() {
  const v = infos(), g = v?.partieDeLaSemaine, lie = Boolean(mien?.lie);
  if (change("une", g, v?.actif, enPause(), !g && lie)) une($("une"), g ? { ...pareille(g), faits: [g.roleNom, g.carte, [resultat(g), g.scoreMap].filter(Boolean).join(" "), String(g.file || "").toLowerCase()].filter(Boolean) } : null,
    { titre: enPause() ? "La meilleure game revient avec le bot." : v?.actif ? "Personne dans le viseur." : "Le Spike ouvre très bientôt.", texte: `${lie ? "Lance" : "Relie ton compte et lance"} une compétition, une non classée ou une Swiftplay : la meilleure game de la semaine s’affiche ici, en grand, avec sa note.`, bouton: v?.actif && !lie ? el("a", { class: "bouton", href: "#moi-spike", text: "Relier mon compte VALORANT" }) : null });
  if (change("rang", v?.classement, v?.titres, v?.precedente, Math.floor(Date.now() / 3_600_000))) classement($("rang"), { l: (v?.classement || []).map((x) => ({ nom: x.nom, points: x.points, games: x.parties, meilleure: x.meilleure ? { note: x.meilleure.note, qui: x.meilleure.agent, image: x.meilleure.image } : null })), titres: v?.titres || [], precedente: v?.precedente, attente: "Le classement se remplit avec les games de la semaine. Il repart de zéro chaque lundi." });
  if (change("fil", v?.dernieres, v?.membres)) fil($("fil"), { l: (v?.dernieres || []).map(pareille), membres: v?.membres, attente: "Les games notées arrivent ici 5 à 15 minutes après leur fin, avec leur note et ce qui l’explique." });
  if (v?.notes && change("notes", v.notes)) echelle($("echelle"), v.notes);
  if (v?.meilleures) $("combien").textContent = v.meilleures; if (v?.bonusDuo !== undefined) $("bonus").textContent = pluriel(v.bonusDuo, "point"); if (v?.files?.length) $("files").textContent = v.files.join(", ");
  $("direct").textContent = v?.membres ? `${pluriel(v.membres, "pote")} dans le défi` : "";
  moiRendre(); remettreALHeure(document);
  if (!document.hidden && Date.now() - dernier > 50_000) demanderMoi();
}

// ---------- ton compte ----------
let mien = null, pasMembre = false, panne = false, occupe = false, enChemin = false, dernier = 0, confirmer = false, toutes = false, riotTape = "", accordCoche = false;
async function demander(action, extra) {
  const avant = mien, d = await agir(action, extra); pasMembre = d.erreur === "pas-membre"; if (d.valorant) mien = d.valorant; panne = !mien && !pasMembre && Boolean(site.moi?.connecte);
  if (avant?.demande && mien?.lie) { message = { texte: LIAISONS.ok[0] }; reprendre(); } // l'admin vient d'accepter, sous ses yeux
  return d;
}
async function demanderMoi() { if (enChemin || occupe || !site.moi?.connecte) return; enChemin = true; dernier = Date.now(); await demander("valorant"); enChemin = false; moiRendre(); }
async function faire(action, extra, bravo) {
  if (occupe) return; occupe = true; message = null; moiRendre(true);
  const d = await demander(action, extra); occupe = false; confirmer = false;
  message = d.ok ? { texte: bravo } : { texte: d.texte || "Ça n’a pas marché, réessaie dans un moment.", erreur: true };
  if (d.ok && action === "valorant-demander") { riotTape = ""; accordCoche = false; }
  moiRendre(true); $("spike-message")?.focus({ preventScroll: true }); if (d.ok && action === "valorant-retirer") reprendre();
}
const tete = (titre, riot, mot) => el("div", { class: "moi-tete" }, el("h2", { class: "case-titre", text: titre }), riot ? el("span", { title: mot, text: riot }) : null);
const etapes = (ici) => el("ol", { class: "etapes", "aria-label": "Relier ton compte en quatre étapes" }, ["Discord", "Ton Riot ID", "Un admin valide", "C’est relié"].map((t, k) => el("li", { class: k < ici ? "fait" : k === ici ? "actuelle" : null, "aria-current": k === ici ? "step" : null }, el("b", { text: k < ici ? "✓" : String(k + 1) }), t)));
const dit = () => (message ? el("div", { class: `dit${message.erreur ? " erreur" : ""}`, role: message.erreur ? "alert" : "status", id: "spike-message", tabindex: "-1" }, el("p", { text: message.texte }), message.details?.length ? el("ul", { class: "consignes" }, message.details.map((d) => el("li", { text: d }))) : null) : null);
const promesse = () => el("p", { class: "petit-mot", text: "Personne n’est dans le défi sans l’avoir voulu. Barhaw ne voit jamais ton mot de passe, et ton Riot ID n’est montré qu’à toi (et à l’admin qui valide ta demande)." });
function formulaire() {
  const champ = el("input", { class: "champ", type: "text", name: "riot-id", id: "riot-id", value: riotTape, placeholder: "Pseudo#TAG", maxlength: "40", autocomplete: "off", autocapitalize: "off", spellcheck: "false", "aria-describedby": "riot-aide", oninput: () => { riotTape = champ.value; } });
  const accord = el("input", { type: "checkbox", id: "accord", checked: accordCoche, onchange: () => { accordCoche = accord.checked; } });
  const envoyer = (e) => {
    e.preventDefault(); const riot = champ.value.trim().replace(/\s*#\s*/, "#");
    const refus = !accord.checked ? ["accord", "Coche la case d’accord : sans elle, Barhaw ne regarde rien."] : !/^.{3,16}#[\p{L}\p{N}]{2,5}$/u.test(riot) ? ["riot-id", "Écris ton Riot ID avec le # : par exemple Pseudo#EUW."] : null;
    if (refus) { message = { texte: refus[1], erreur: true }; moiRendre(true); $(refus[0])?.focus(); return; }
    faire("valorant-demander", { riotId: riot, accord: true }, "C’est envoyé : un admin va valider ta demande sur Discord.");
  };
  return [tete("Relie ton compte VALORANT"), etapes(1),
    el("form", { class: "remplir", novalidate: true, onsubmit: envoyer },
      el("label", { class: "accord", for: "accord" }, accord, el("span", { text: "J’accepte que Barhaw lise mes games VALORANT et les affiche, avec mon pseudo Discord, sur le site et le Discord Barhaw." })),
      el("p", { class: "petit-mot", text: "Relier ton compte rend ces stats visibles pour la commu. Tu peux tout retirer à tout moment : tout est effacé." }),
      el("label", { for: "riot-id", text: "Ton Riot ID" }), el("div", { class: "ligne" }, champ, el("button", { class: "bouton", type: "submit", disabled: occupe, text: occupe ? "Envoi…" : "Envoyer ma demande" })), el("p", { class: "petit-mot", id: "riot-aide", text: "En haut de ton profil dans VALORANT : ton nom, un #, et ton tag." })),
    dit(), promesse()];
}
// pourquoi cette note : chaque stat, comparée à une bonne game du rôle
const detail = (g) => el("ul", { class: "pourquoi" },
  (g.detail || []).map((c) => { const [nom, ecrire] = STATS[c.cle] || [c.cle, String]; return el("li", { class: c.ratio < 1 ? "bas" : null }, el("strong", { text: nom }), el("span", { text: ecrire(c.valeur) }), el("small", { text: `une bonne game fait ${ecrire(c.repere)}, compte pour ${Math.round(c.poids * 100)} %` }), el("i", { "aria-hidden": "true" }, el("i", { style: `width:${Math.min(100, Math.round((c.ratio / 2) * 100))}%` }))); }),
  g.manquant?.length ? el("li", {}, el("small", { text: `Pas dans cette partie : ${g.manquant.map((x) => (STATS[x] || [x])[0].toLowerCase()).join(", ")} (laissé de côté, sans pénalité).` })) : null,
  g.aTravailler ? el("li", {}, el("strong", { text: `À travailler : ${g.aTravailler}.` })) : null,
  el("li", {}, el("small", { text: [`note ${g.score}/100`, [resultat(g), g.scoreMap].filter(Boolean).join(" "), g.carte, String(g.file || "").toLowerCase()].filter(Boolean).join(", ") })));
function maSemaine(m) {
  const s = m.semaine || {}, l = s.parties || [], mo = m.moyennes, comptees = new Set([...l].sort((a, b) => b.points - a.points || b.score - a.score).slice(0, infos()?.meilleures || 10).map((g) => g.fin));
  return [tete("Ta semaine", m.riot, "Ton Riot ID : toi seul le vois"),
    el("div", { class: "chiffres" }, el("p", {}, el("b", { class: "gros", text: s.rang ? `${s.rang}${s.rang === 1 ? "er" : "e"}` : "–" }), el("span", { text: s.rang ? `sur ${s.sur}` : "pas encore classé" })), el("p", {}, el("b", { class: "gros", text: nombre(s.points || 0) }), el("span", { text: "points" })), el("p", {}, el("b", { class: "gros", text: nombre(l.length) }), el("span", { text: l.length > 1 ? "games notées" : "game notée" }))),
    dit(),
    mo ? el("ul", { class: "moyennes", "aria-label": "Tes moyennes sur deux semaines" }, [[nombre(mo.acs), "ACS moyen"], [pct(mo.hs), "headshots"], [pct(mo.kast), "rounds utiles"], [nombre(mo.fb), "first bloods"], [nombre(mo.objectif), "plants et désamorçages"], [mo.agents?.[0]?.agent || "–", "ton agent le plus joué"]].map(([v, t]) => el("li", {}, el("b", { text: v }), " ", t))) : null,
    l.length ? el("ul", { class: "mes-games" }, l.slice(0, toutes ? l.length : 5).map((g) => el("li", { class: `ouvrable${comptees.has(g.fin) ? "" : " hors-compte"}` }, el("details", { "data-game": String(g.fin) }, el("summary", { title: "Pourquoi cette note ?" }, portrait(g.agent, g.image), el("span", {}, el("strong", { text: `${g.agent}, ${g.k}/${g.d}/${g.a}` }), el("small", {}, `${g.roleNom}, ${resultat(g)}, `, quand(g.fin))), note(g.note), el("span", { class: "pts", text: `+${g.points}` })), detail(g))))) : null,
    l.length > 5 && !toutes ? el("button", { class: "bouton petit doux", type: "button", onclick: () => { toutes = true; moiRendre(true); }, text: `Voir mes ${l.length} games` }) : null,
    el("p", { class: "petit-mot", text: l.length ? "Touche une game pour voir pourquoi elle a cette note." : "Lance une compétition, une non classée ou une Swiftplay : elle apparaît ici 5 à 15 minutes après la fin, avec sa note." }),
    confirmer ? el("div", { class: "remplir", role: "group", "aria-label": "Retirer ton compte VALORANT" }, el("p", { text: "Retirer ton compte efface tes games et tes points. Sûr ?" }), el("div", { class: "ligne" }, el("button", { class: "bouton petit", id: "oui", type: "button", disabled: occupe, onclick: () => faire("valorant-retirer", {}, "C’est fait : ton compte est retiré et tes games sont effacées."), text: "Oui, retirer" }), el("button", { class: "bouton petit doux", type: "button", onclick: () => { confirmer = false; moiRendre(); $("retirer")?.focus({ preventScroll: true }); }, text: "Annuler" })))
      : el("button", { class: "lien", id: "retirer", type: "button", onclick: () => { confirmer = true; moiRendre(); $("oui")?.focus({ preventScroll: true }); }, text: "Retirer mon compte VALORANT" })];
}
function moiRendre(forcer = false) {
  const z = $("moi-spike"), connecte = site.moi ? Boolean(site.moi.connecte) : null; if (connecte === false) { mien = null; pasMembre = panne = false; }
  const ouvert = Boolean(infos()?.actif || mien?.actif), cta = $("relier"); if (cta) cta.textContent = mien?.lie ? "Voir ma semaine" : "Relier mon compte VALORANT";
  if (!forcer && !occupe && z.querySelector("form")?.contains(document.activeElement)) return; // il remplit sa demande : on ne redessine pas sous ses doigts
  if (!change("moi", connecte, pasMembre, panne, mien, message, occupe, confirmer, toutes, ouvert, enPause(), Boolean(site.d)) && !forcer) return;
  const ouvertes = [...z.querySelectorAll("details[open]")].map((d) => d.dataset.game), simple = (texte, ...plus) => [tete("Ton compte VALORANT"), texte ? el("p", { text: texte }) : null, dit(), ...plus];
  let contenu;
  if (!site.d || connecte === null) contenu = simple(message ? "" : "Chargement…");
  else if (enPause() && !mien) contenu = simple("Le bot fait une petite pause : ton compte et tes games reviennent avec lui.");
  else if (!ouvert && !mien?.lie) contenu = simple("Le Spike des potes ouvre très bientôt : tu pourras relier ton compte ici, et tes games seront notées toutes seules.");
  else if (!connecte) contenu = [tete("Relie ton compte VALORANT"), etapes(0), el("p", { text: "Connecte-toi d’abord avec Discord : c’est ton pseudo Discord qui apparaîtra dans le défi, jamais ton Riot ID. Ensuite, un admin valide ta demande : personne ne peut relier le compte d’un autre." }), el("a", { class: "bouton", href: "/api/auth/login?retour=spike", text: "Se connecter avec Discord" }), dit(), promesse()];
  else if (pasMembre) contenu = simple("Rejoins le Discord Barhaw pour entrer dans Le Spike des potes.", el("a", { class: "bouton", href: "/discord", text: "Rejoindre le Discord" }));
  else if (mien?.lie) contenu = maSemaine(mien);
  else if (mien?.demande) contenu = [tete("Ta demande est partie", mien.demande.riot, "Ton Riot ID : toi et l’admin qui valide"), etapes(2), el("p", { text: "Un admin du Discord Barhaw la reçoit, et l’accepte s’il sait que c’est bien ton compte. Ensuite, tes compétitions, non classées et Swiftplay sont notées toutes seules, 5 à 15 minutes après la fin." }), dit(), el("button", { class: "bouton petit doux", type: "button", disabled: occupe, onclick: () => faire("valorant-annuler", {}, "Ta demande est annulée."), text: "Annuler ma demande" })];
  else if (mien) contenu = formulaire();
  else if (panne) contenu = simple("Le bot ne répond pas pour l’instant.", el("button", { class: "bouton petit doux", type: "button", onclick: () => { panne = false; moiRendre(); demanderMoi(); }, text: "Réessayer" }));
  else contenu = simple("Chargement…");
  vider(z, contenu); for (const d of z.querySelectorAll("details")) if (ouvertes.includes(d.dataset.game)) d.open = true;
}

// ---------- en route ----------
const reprendre = suivre(rendre);
quiSuisJe((m) => { if (m.connecte) { dernier = 0; demanderMoi(); } moiRendre(); });
if (message || location.hash === "#moi-spike") { const z = $("moi-spike"); moiRendre(); requestAnimationFrame(() => z.scrollIntoView({ block: "start", behavior: "instant" })); setTimeout(() => { if (Math.abs(z.getBoundingClientRect().top) < 1400 && message) z.scrollIntoView({ block: "start", behavior: "instant" }); }, 700); }
