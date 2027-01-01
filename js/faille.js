// LA FAILLE DES POTES (barhaw.vercel.app/faille) : le défi LoL de la semaine. Le bot suit les games des membres qui ont relié leur compte (leur Riot ID,
// puis une icône de profil à mettre quelques minutes) et les note de S+ à D selon leur rôle. Un Riot ID n'est montré qu'à son propriétaire.
import { $, el, vider, nombre, ms, externe, pluriel, enMinutes, ilYa, dureeCourte, suivre, quiSuisJe, agir, barre, site } from "./commun.js";
import { une, classement, fil, echelle, note, portrait, quand, memoire, remettreALHeure } from "./defi.js";
barre();
const ROLES = { TOP: "top", JUNGLE: "jungle", MIDDLE: "mid", BOTTOM: "ADC", UTILITY: "support" }, role = (g) => ROLES[g.role] || g.role, change = memoire();
const infos = () => site.d?.faille || null, enPause = () => Boolean(site.d?.horsLigne), pareille = (g) => ({ nom: g.nom, qui: g.champion, role: role(g), image: g.image, note: g.note, k: g.k, d: g.d, a: g.a, raisons: g.raisons, duo: g.duo, points: g.points, fin: g.fin, gagnee: g.win, issue: g.win ? "victoire" : "défaite", duree: enMinutes(g.duree) });
const berrys = (n) => `${nombre(Math.round(Number(n) || 0))} ฿`;

// ---------- le défi ----------
function rendre() {
  const f = infos(), g = f?.gameDeLaSemaine, c = f?.classement || [], ferme = f && !f.actif;
  if (change("une", g, f?.actif)) une($("une"), g ? { ...pareille(g), faits: [`${role(g)[0].toUpperCase()}${role(g).slice(1)}`, `${g.win ? "victoire" : "défaite"} en ${enMinutes(g.duree)}`, String(g.file || "").toLowerCase()].filter(Boolean) } : null,
    { titre: enPause() ? "La meilleure game revient avec le bot." : ferme ? "La Faille ouvre très bientôt." : "Personne n’a encore joué.", texte: "Relie ton compte et lance une game : la meilleure de la semaine s’affiche ici, en grand, avec sa note.", bouton: ferme ? null : el("a", { class: "bouton", href: "#moi-faille", text: "Relier mon compte LoL" }) });
  if (change("rang", c, f?.titres, f?.precedente, Math.floor(Date.now() / 3_600_000))) classement($("rang"), { l: c.map((x) => ({ nom: x.nom, points: x.points, games: x.games, meilleure: x.meilleure ? { note: x.meilleure.note, qui: x.meilleure.champion, image: x.meilleure.image } : null })), titres: f?.titres || [], precedente: f?.precedente, attente: "Le classement se remplit avec les games de la semaine. Il repart de zéro chaque lundi." });
  if (change("fil", f?.dernieres, f?.membres)) fil($("fil"), { l: (f?.dernieres || []).map(pareille), membres: f?.membres, attente: "Les games notées arrivent ici une dizaine de minutes après leur fin, avec leur note et ce qui l’explique." });
  if (f?.notes && change("notes", f.notes)) echelle($("echelle"), f.notes);
  if (f?.meilleures) $("combien").textContent = f.meilleures; if (f?.bonusDuo !== undefined) $("bonus").textContent = pluriel(f.bonusDuo, "point");
  if (f?.recompenses) $("butin").textContent = `${["S+", "S", "A"].filter((n) => f.recompenses[n]).map((n) => `${n} : ${f.recompenses[n].degats} PV en moins pour le boss et ${berrys(f.recompenses[n].berrys)}`).join(" ; ")}.`;
  direct(); moiRendre(); remettreALHeure(document);
}

// ---------- en game, là, maintenant ----------
let chronos = 0;
const chrono = (debut) => { const s = Math.max(0, Math.floor((Date.now() - ms(debut)) / 1000)), h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), p = (x) => String(x).padStart(2, "0"); return h ? `${h}:${p(m)}:${p(s % 60)}` : `${m}:${p(s % 60)}`; };
function direct() {
  const f = infos(), l = f?.enGame || [], att = f?.enAttente || [], finies = (f?.dernieres || []).filter((g) => Date.now() - ms(g.fin) < 30 * 60_000).slice(0, 4), tout = l.length + att.length + finies.length;
  $("direct").textContent = !f?.actif ? "" : l.length ? `${l.length === 1 ? "Un pote est" : `${l.length} potes sont`} en game maintenant` : "Personne en game pour l’instant";
  $("en-game-bloc").hidden = !tout; if (!tout || !change("direct", l, att, finies, Math.floor(Date.now() / 60_000))) return;
  $("en-game-titre").textContent = l.length ? "En game maintenant" : "Une game vient de finir";
  vider($("en-game"),
    l.map((x) => el("li", {}, portrait(x.champion, x.image), el("span", {}, el("strong", { text: x.nom }), el("small", { text: [x.champion, String(x.file || "").toLowerCase(), x.compte ? "" : "ne compte pas"].filter(Boolean).join(", ") })),
      x.debut ? el("span", { class: "gros chrono", "data-debut": String(x.debut), text: chrono(x.debut) }) : el("small", { text: "chargement" }),
      (x.avec?.length || x.contre?.length || x.live) ? el("span", { class: "avec" }, [x.avec?.length ? `avec ${x.avec.join(", ")}` : "", x.contre?.length ? `contre ${x.contre.join(", ")}` : ""].filter(Boolean).join(", "), x.live && /^[a-z0-9_]{3,25}$/.test(x.twitch || "") ? [" ", el("a", { href: `https://www.twitch.tv/${x.twitch}`, ...externe, text: "Regarder son live" })] : null) : null)),
    att.map((x) => el("li", { class: "finie" }, portrait(x.champion, x.image), el("span", {}, el("strong", { text: x.nom }), el("small", { text: `${x.champion || "Game"} finie, la note arrive` })), el("span", { class: "grade n-a", "aria-hidden": "true", text: "?" }))),
    finies.map((g) => el("li", { class: "finie" }, portrait(g.champion, g.image), el("span", {}, el("strong", { text: g.nom }), el("small", { text: `${g.champion}, ${g.k}/${g.d}/${g.a}, ${g.win ? "victoire" : "défaite"}` })), note(g.note))));
  clearInterval(chronos); if (l.some((x) => x.debut)) chronos = setInterval(() => { if (!document.hidden) for (const e of document.querySelectorAll("[data-debut]")) e.textContent = chrono(Number(e.dataset.debut)); }, 1000);
}

// ---------- ton compte : le relier (Riot ID, puis l'icône), tes games de la semaine, le retirer ----------
let mien = null, pasMembre = false, occupe = false, message = null, confirmer = false, fete = false, delai = 0;
const relie = () => Boolean(mien?.lie);
async function demander(action, extra) { const d = await agir(action, extra); pasMembre = d.erreur === "pas-membre"; if (d.faille) mien = d.faille; return d; }
async function faire(action, extra = {}) {
  if (occupe) return; const avant = relie(); occupe = true; message = null; moiRendre();
  const d = await demander(action, extra); occupe = false;
  if (d.erreur && d.erreur !== "pas-membre") message = { texte: d.texte || d.erreur, erreur: true };
  else if (action === "faille-verifier" && d.ok) { fete = true; setTimeout(() => { fete = false; moiRendre(); }, 8000); reprendre(); }
  else if (action === "faille-retirer" && d.ok) { confirmer = false; if (avant) { message = { texte: "C’est fait : ton compte LoL est retiré et tes games sont effacées." }; reprendre(); } }
  moiRendre();
  const suite = action === "faille-lier" && d.ok ? "verifier" : action === "faille-retirer" ? "riot-id" : ""; if (suite) $(suite)?.focus({ preventScroll: true });
}
const tete = (titre, plus) => el("div", { class: "moi-tete" }, el("h2", { class: "case-titre", text: titre }), plus ? el("span", { title: "Ton Riot ID : toi seul le vois", text: plus }) : null);
const etapes = (ici) => el("ol", { class: "etapes", "aria-label": "Relier ton compte en trois étapes" }, ["Ton Riot ID", "Une icône à mettre 2 min", "Tes games sont notées"].map((t, k) => el("li", { class: k < ici ? "fait" : k === ici ? "actuelle" : null, "aria-current": k === ici ? "step" : null }, el("b", { text: k < ici ? "✓" : String(k + 1) }), t)));
const mot = () => (message ? el("p", { class: `dit${message.erreur ? " erreur" : ""}`, role: message.erreur ? "alert" : "status", text: message.texte }) : null);
function formulaire() {
  const champ = el("input", { class: "champ", type: "text", name: "riot-id", id: "riot-id", placeholder: "Pseudo#EUW", maxlength: "30", autocomplete: "off", autocapitalize: "off", spellcheck: "false", required: true, "aria-describedby": "riot-aide" });
  const envoyer = (e) => {
    e.preventDefault(); const v = champ.value.trim().replace(/\s*#\s*/, "#");
    if (!/^[^#]{3,16}#[^#\s]{2,5}$/u.test(v)) { message = { texte: "Écris ton Riot ID avec le # : par exemple Liliano#EUW.", erreur: true }; moiRendre(); $("riot-id")?.focus(); return; }
    faire("faille-lier", { riotId: v });
  };
  return [tete("Relie ton compte LoL"), etapes(0),
    el("form", { class: "remplir", onsubmit: envoyer }, el("label", { for: "riot-id", text: "Ton Riot ID (serveur EUW)" }), el("div", { class: "ligne" }, champ, el("button", { class: "bouton", type: "submit", disabled: occupe, text: occupe ? "…" : "Relier" })), el("p", { class: "petit-mot", id: "riot-aide", text: "Dans le client LoL, en haut à droite : ton nom, un #, et ton tag." })),
    mot(), el("p", { class: "petit-mot", text: "Aucun mot de passe, aucune connexion à Riot : pour prouver que c’est bien ton compte, tu changes juste d’icône de profil quelques minutes. Sur le site, tout le monde voit ton pseudo Discord, jamais ton Riot ID." })];
}
function icone(a) {
  return [tete("Dernière étape", a.riot), etapes(1),
    el("div", { class: "icone-a-mettre" }, portrait(`n° ${a.icone}`, a.image), el("ol", { class: "consignes" }, el("li", { text: "Dans le client LoL, clique sur ton icône de profil, en haut à droite." }), el("li", { text: `Mets celle-ci (l’icône n° ${a.icone}, dans les icônes de base) et valide.` }), el("li", { text: "Attends quelques secondes, puis clique sur Vérifier. Tu pourras remettre ton icône juste après." }))),
    el("div", { class: "ligne" }, el("button", { class: "bouton", id: "verifier", type: "button", disabled: occupe, onclick: () => faire("faille-verifier"), text: occupe ? "Vérification…" : "Vérifier" }), el("button", { class: "bouton doux", type: "button", disabled: occupe, onclick: () => faire("faille-retirer"), text: "Changer de compte" })),
    el("p", { class: "petit-mot", id: "reste", text: `Il te reste ${dureeCourte(a.expire)}.` }), mot()];
}
function maSemaine(m) {
  const s = m.semaine || {}, games = s.games || [], comptees = new Set([...games].sort((a, b) => b.points - a.points || b.score - a.score).slice(0, infos()?.meilleures || 10).map((g) => `${g.fin}|${g.champion}`));
  return [tete("Ta semaine", m.riot), fete ? el("p", { class: "dit", role: "status", text: "C’est relié ! Tu peux remettre ton icône. Tes prochaines games compteront." }) : null,
    el("div", { class: "chiffres" }, el("p", {}, el("b", { class: "gros", text: s.rang ? `${s.rang}${s.rang === 1 ? "er" : "e"}` : "–" }), el("span", { text: s.rang ? `sur ${s.sur}` : "pas encore classé" })), el("p", {}, el("b", { class: "gros", text: nombre(s.points || 0) }), el("span", { text: "points" })), el("p", {}, el("b", { class: "gros", text: nombre(games.length) }), el("span", { text: games.length > 1 ? "games notées" : "game notée" }))),
    games.length ? el("ul", { class: "mes-games" }, games.slice(0, 8).map((g) => el("li", { class: comptees.has(`${g.fin}|${g.champion}`) ? null : "hors-compte" }, portrait(g.champion, g.image), el("span", {}, el("strong", { text: `${g.champion}, ${g.k}/${g.d}/${g.a}` }), el("small", {}, `${role(g)}, ${g.win ? "victoire" : "défaite"}, `, quand(g.fin))), note(g.note), el("span", { class: "pts", text: `+${g.points}` }))))
      : el("p", { text: "Lance une game de la Faille (classée ou normale) : elle apparaît ici une dizaine de minutes après la fin, avec sa note." }),
    mot(),
    confirmer ? el("div", { role: "group", "aria-label": "Retirer ton compte LoL", class: "remplir" }, el("p", { text: "Retirer ton compte efface tes games et tes points de la semaine. Sûr ?" }), el("div", { class: "ligne" }, el("button", { class: "bouton petit", type: "button", disabled: occupe, onclick: () => faire("faille-retirer"), text: "Oui, retirer" }), el("button", { class: "bouton petit doux", type: "button", onclick: () => { confirmer = false; moiRendre(); }, text: "Annuler" })))
      : el("button", { class: "lien", type: "button", onclick: () => { confirmer = true; moiRendre(); }, text: "Retirer mon compte LoL" })];
}
function moiRendre() {
  const z = $("moi-faille"), qui = site.moi, m = mien, ouverte = Boolean(infos()?.actif);
  const cta = $("relier"); if (cta) cta.textContent = relie() ? "Voir ma semaine" : "Relier mon compte LoL";
  if (!change("moi", qui?.connecte, pasMembre, m, message, occupe, confirmer, fete, ouverte, enPause(), Boolean(site.d))) return;
  const tape = $("riot-id")?.value || "", focus = document.activeElement?.id === "riot-id", simple = (texte, plus) => [tete("Ton compte LoL"), el("p", { text: texte }), mot(), plus];
  let contenu;
  if (!qui || !site.d) contenu = simple("Chargement…");
  else if (enPause() && !m) contenu = simple("Le bot fait une petite pause : ton compte et tes games reviennent avec lui.");
  else if (!ouverte && !m?.lie && !m?.actif) contenu = simple("La Faille ouvre très bientôt : tu pourras relier ton compte League of Legends ici, et tes games seront notées toutes seules.");
  else if (!qui.connecte) contenu = simple("Connecte-toi avec Discord, puis relie ton compte League of Legends : tes games sont notées toutes seules, et tu entres dans le classement de la semaine.", el("a", { class: "bouton", href: "/api/auth/login?retour=faille", text: "Se connecter avec Discord" }));
  else if (pasMembre) contenu = simple("Rejoins le Discord Barhaw pour entrer dans La Faille des potes.", el("a", { class: "bouton", href: "/discord", text: "Rejoindre le Discord" }));
  else if (!m) contenu = simple(message ? "" : "Chargement…");
  else if (m.lie) contenu = maSemaine(m);
  else if (!m.actif) contenu = simple("La Faille ouvre très bientôt : le bot attend sa clé Riot. Reviens dans un moment !");
  else contenu = m.attente ? icone(m.attente) : formulaire();
  vider(z, contenu); const champ = $("riot-id"); if (champ && tape) champ.value = tape; if (champ && focus) champ.focus({ preventScroll: true });
  clearInterval(delai); if (m?.attente && !m.lie) delai = setInterval(() => { const t = $("reste"); if (t) t.textContent = m.attente.expire > Date.now() ? `Il te reste ${dureeCourte(m.attente.expire)}.` : "Le temps est écoulé : clique sur « Changer de compte » pour recommencer."; }, 20_000);
}

// ---------- en route ----------
let derniere = 0;
const reprendre = suivre((d) => { rendre(); const fin = d?.faille?.dernieres?.[0]?.fin || 0; if (derniere && fin !== derniere && relie()) demander("faille").then(moiRendre); derniere = fin; }, { rythme: (d) => (d?.faille?.enGame?.length || d?.faille?.enAttente?.length ? 20_000 : 60_000) });
quiSuisJe((m) => { if (m.connecte) demander("faille").then(moiRendre); else { mien = null; moiRendre(); } });
