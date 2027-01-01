// LE LIVE (barhaw.vercel.app/live) : la chaîne Twitch de Liliano, la rediff quand il n'est pas là, les vidéos, et les fidèles du stream
// (le temps passé sur le live, même sans écrire : lib/fideles.js du bot ; chacun relie son Twitch avec un code à taper dans le chat).
import { $, el, vider, lienSur, nombre, ms, externe, suivre, quiSuisJe, agir, barre, site } from "./commun.js";
import { memoire } from "./defi.js";
barre(); const change = memoire(), CHAINE = "lilianobarhaw", HOTE = location.hostname;
const depuis = (t) => { const m = Math.max(1, Math.round((Date.now() - ms(t)) / 60_000)); return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, "0")}`; }, jour = new Intl.DateTimeFormat("fr-FR", { timeZone: "Europe/Paris", day: "numeric", month: "long" });
const lecteur = (c) => el("iframe", { src: `https://player.twitch.tv/?${new URLSearchParams({ channel: c, parent: HOTE, autoplay: "true", muted: "true" })}`, title: `Lecteur Twitch de ${c}`, allow: "autoplay; fullscreen; picture-in-picture" });
// ---------- la chaîne ----------
function rendreChaine(d) {
  const c = d.chaine || {}, r = d.rediff, mode = c.enLive ? "live" : r?.enCours && /^[a-z0-9_]{3,25}$/.test(r.login || "") ? "rediff" : "off", grand = matchMedia("(min-width: 1000px)").matches;
  $("vif").textContent = c.enLive ? `En live maintenant${c.viewers ? `, ${nombre(c.viewers)} viewers` : ""}` : "Pas de live en ce moment"; $("ouvrir").textContent = c.enLive ? "Regarder sur Twitch" : "Suivre sur Twitch";
  if (change("infos", c.titre, c.jeu, c.viewers, mode, r?.titre, Math.floor(Date.now() / 60_000))) vider($("infos"),
    el("h2", { text: mode === "live" ? c.titre || "En live" : mode === "rediff" ? "La rediff tourne" : "Pas de live pour l’instant" }),
    el("p", { text: mode === "live" ? [c.jeu, c.depuis ? `en live depuis ${depuis(c.depuis)}` : ""].filter(Boolean).join(", ") : mode === "rediff" ? `Sur la chaîne ${r.login}, les anciens lives passent en boucle, 24 h/24.${r.titre ? ` En ce moment : ${r.titre}` : ""}` : "Suis la chaîne pour être prévenu, ou rejoins le Discord : une annonce part dès que Liliano lance un live." }));
  if (!change("lecteur", mode, r?.login, mode === "live" && grand)) return; const z = $("ecran");
  z.classList.toggle("avec-chat", mode === "live" && grand);
  if (mode === "live") vider(z, lecteur(CHAINE), grand ? el("iframe", { class: "chat", src: `https://www.twitch.tv/embed/${CHAINE}/chat?parent=${encodeURIComponent(HOTE)}&darkpopout`, title: "Le chat du live" }) : null);
  else vider(z, el("button", { class: "facade", type: "button", disabled: mode === "off", "aria-label": "Lancer la rediff", onclick: () => vider(z, lecteur(r.login)) }, el("img", { src: "/img/pp-liliano-640.webp", alt: "LilianoBarhaw, dessiné par Maelle Henry", width: 640, height: 640 }), mode === "rediff" ? el("span", { class: "lire", text: "Lancer la rediff" }) : null));
}
// ---------- les vidéos ----------
function rendreVideos(d) {
  const y = d.youtube; if (d.horsLigne && change("videos", "pause")) vider($("videos-liste"), el("p", { class: "vide", text: "Le bot fait une petite pause, les vidéos reviennent avec lui." })); if (!y || !change("videos", (y.videos || []).map((v) => v.id), (y.shorts || []).map((v) => v.id))) return;
  const l = lienSur(y.lien); if (l) $("abonner").href = `${l}?sub_confirmation=1`;
  const [une, ...autres] = y.videos || [], carte = (v, court) => el("li", {}, el("a", { href: lienSur(v.lien) || "#", ...externe, class: court ? "court" : null }, el("span", { class: "image" }, el("img", { src: lienSur(v.vignette), alt: "", loading: "lazy", decoding: "async" })), el("strong", { text: v.titre }), v.publie ? el("small", { text: jour.format(new Date(v.publie)) }) : null));
  const cadre = el("div", { class: "video-une" });
  if (une) { const b = el("button", { class: "facade", type: "button", "aria-label": `Lancer la vidéo : ${une.titre}`, onclick: () => vider(cadre, el("iframe", { src: `https://www.youtube-nocookie.com/embed/${encodeURIComponent(une.id)}?autoplay=1&rel=0`, title: une.titre, allow: "autoplay; encrypted-media; picture-in-picture; fullscreen" })) }, el("img", { src: lienSur(une.vignette), alt: "" }), el("span", { class: "lire", text: "Regarder" })); cadre.append(b); }
  vider($("videos-liste"), une ? el("div", { class: "derniere" }, cadre, el("div", {}, el("p", { class: "a-cote", text: "La dernière" }), el("h3", { text: une.titre }), une.publie ? el("p", { text: `Sortie le ${jour.format(new Date(une.publie))}` }) : null)) : null, autres.length ? el("ul", { class: "videos" }, autres.map((v) => carte(v))) : null, y.shorts?.length ? [el("h3", { class: "shorts-titre", text: "Les Shorts" }), el("ul", { class: "videos shorts" }, y.shorts.map((v) => carte(v, true)))] : null, !une && !y.shorts?.length ? el("p", { class: "vide", text: "Les vidéos arrivent bientôt." }) : null);
}
// ---------- les fidèles du stream ----------
let miens = null, occupe = false, onglet = "mois", message = null, guette = 0, retrait = false;
const duree = (m) => { m = Math.max(0, Math.round(Number(m) || 0)); if (m < 60) return `${m} min`; const h = Math.floor(m / 60); return m % 60 ? `${h} h ${String(m % 60).padStart(2, "0")}` : `${h} h`; };
async function faire(action) {
  if (occupe) return; occupe = true; message = null; const attendait = Boolean(miens && !miens.lie && miens.code), d = await agir(action); occupe = false; if (d.fideles) miens = d.fideles;
  if (d.erreur && d.erreur !== "deja") message = { texte: d.erreur === "pas-membre" ? "Rejoins le Discord Barhaw pour être compté." : d.texte || d.erreur, erreur: true };
  if (action === "fideles-retirer" && d.ok) message = { texte: "C’est retiré : ton Twitch n’est plus relié et ton temps est effacé." };
  if (attendait && miens?.lie) message = { texte: "Ton Twitch est relié : ton temps sur le live compte !" };
  rendreFideles(); clearInterval(guette); // un code en attente : on regarde toutes les 8 s si c'est relié (15 min au plus)
  if (miens && !miens.lie && miens.code) { const fin = miens.expire || Date.now() + 15 * 60_000; guette = setInterval(() => { if (Date.now() > fin) { clearInterval(guette); faire("fideles"); return; } if (!document.hidden) faire("fideles"); }, 8_000); }
}
function rendreFideles() {
  const f = site.d?.fideles, qui = site.moi, m = miens; $("fideles").hidden = !f; if (!f || !change("fideles", f, qui?.connecte, m, onglet, message, retrait, occupe)) return;
  const l = f[onglet] || [], maxi = Math.max(1, ...l.map((x) => x.minutes)), rec = f.recompense || { minutes: 10, berrys: 2000, milles: 2 }, commande = `!lier ${m?.code}`; let toi;
  $("fideles-texte").textContent = `Même sans écrire : toutes les ${rec.minutes} min sur le live, +${nombre(rec.berrys)} ฿ sur ton avis de recherche et +${rec.milles} milles pour le navire de GRAND LINE, jusqu’à 6 h par live.`;
  if (!qui?.connecte) toi = [el("p", { text: "Connecte-toi avec Discord, puis relie ton Twitch une fois : ton temps sur le live compte, même si tu n’écris rien." }), el("a", { class: "bouton", href: "/api/auth/login?retour=live", text: "Se connecter avec Discord" })];
  else if (!m) toi = [el("p", { text: message ? "" : "Chargement…" })];
  else if (m.lie) toi = [el("p", {}, "Relié à ", el("a", { href: `https://twitch.tv/${m.login}`, ...externe, text: `twitch.tv/${m.login}` })), el("div", { class: "chiffres" }, el("p", {}, el("b", { class: "gros", text: duree(m.minutes.mois) }), el("span", { text: `ce mois-ci${m.rang ? `, ${m.rang}e` : ""}` })), el("p", {}, el("b", { class: "gros", text: duree(m.minutes.total) }), el("span", { text: "en tout" }))), el("button", { class: "lien", type: "button", disabled: occupe, onclick: () => { if (!retrait) { retrait = true; rendreFideles(); setTimeout(() => { retrait = false; rendreFideles(); }, 6000); return; } retrait = false; faire("fideles-retirer"); }, text: retrait ? "Sûr ? Ton temps sera effacé" : "Retirer mon Twitch" })];
  else if (m.code) toi = [el("p", { text: "Tape ça dans le chat de mon live (même hors live, le bot lit le chat) :" }), el("code", { class: "code", text: commande }), el("div", { class: "ligne" }, el("a", { class: "bouton petit", href: `https://www.twitch.tv/popout/${CHAINE}/chat`, ...externe, text: "Ouvrir le chat" }), el("button", { class: "bouton petit doux", type: "button", onclick: (e) => { const b = e.currentTarget; navigator.clipboard?.writeText(commande).then(() => { b.textContent = "Copié"; }).catch(() => {}); }, text: "Copier" })), el("p", { class: "petit-mot", text: `Le code marche ${Math.max(1, Math.round((m.expire - Date.now()) / 60_000))} min. Cette case se met à jour toute seule dès que c’est relié.` })];
  else toi = [el("p", { text: "Relie ton Twitch une fois (un code à taper dans le chat), et chaque minute passée sur le live compte, même sans écrire." }), el("button", { class: "bouton", type: "button", disabled: occupe, onclick: () => faire("fideles-code"), text: "Relier mon Twitch" })];
  vider($("fideles-choix"), [["mois", "Ce mois-ci"], ["tout", "Depuis toujours"]].map(([k, t]) => el("button", { type: "button", "aria-pressed": String(onglet === k), onclick: () => { onglet = k; rendreFideles(); }, text: t })));
  vider($("fideles-rang"), l.length ? el("ol", { class: "rang" }, l.map((x, k) => el("li", { class: k === 0 ? "premier" : null }, el("b", { class: "gros rang-place", text: String(k + 1) }), el("img", { src: lienSur(x.avatar) || "/img/favicon-32.png", alt: "", width: 56, height: 56, loading: "lazy" }), el("span", { class: "rang-nom" }, el("strong", { text: x.nom }), el("i", { class: "part", "aria-hidden": "true", style: `width:${Math.max(4, Math.round((x.minutes / maxi) * 100))}%` })), el("span", { class: "rang-points" }, el("b", { class: "gros", text: duree(x.minutes) }))))) : el("p", { class: "vide", text: onglet === "mois" ? "Personne encore ce mois-ci : relie ton Twitch et viens sur le live pour ouvrir le classement." : "Le classement s’ouvre au premier live après avoir relié son Twitch." }));
  vider($("fideles-toi"), el("h2", { class: "case-titre", text: "Ton temps sur le live" }), toi, message ? el("p", { class: `dit${message.erreur ? " erreur" : ""}`, role: "status", text: message.texte }) : null);
}
const rendre = (d) => { rendreChaine(d); rendreVideos(d); rendreFideles(); };
suivre(rendre); quiSuisJe((m) => { if (m.connecte) faire("fideles"); else { miens = null; rendreFideles(); } });
