// LE DISCORD (barhaw.vercel.app/discord) : ce qu'on y fait, qui est là, et les chaînes des potes. Les nombres viennent du bot (jamais le contenu d'un message).
import { $, el, vider, lienSur, nombre, externe, suivre, quiSuisJe, barre } from "./commun.js";
import { memoire } from "./defi.js";
barre(); const change = memoire();
function rendre(d) {
  if (d.horsLigne && change("pause", 1)) $("potes-note").textContent = "Le bot fait une petite pause, les chaînes reviennent avec lui.";
  const s = d.discord; if (s && change("serveur", s)) { const l = lienSur(s.lien); for (const a of document.querySelectorAll("[data-rejoindre]")) if (l) { a.href = l; a.target = "_blank"; a.rel = "noopener"; } $("vif").textContent = `${nombre(s.membres)} membres, ${nombre(s.enLigne)} en ligne`; }
  const amis = d.amis; if (amis && change("potes", amis)) {
    const live = amis.filter((a) => a.enLive), autres = amis.filter((a) => !a.enLive), chaine = (a) => `https://www.twitch.tv/${encodeURIComponent(a.login)}`, pp = (a, t) => el("img", { src: lienSur(a.avatar) || "/img/favicon-32.png", alt: "", width: t, height: t, loading: "lazy", decoding: "async" });
    $("potes-note").textContent = live.length ? `${live.length > 1 ? `${live.length} potes sont` : "un pote est"} en live maintenant` : "personne en live pour l’instant";
    vider($("potes-live"), live.map((a) => el("li", {}, el("a", { href: chaine(a), ...externe }, lienSur(a.vignette) ? el("img", { class: "pote-vue", src: lienSur(a.vignette), alt: "", loading: "lazy" }) : null, el("span", { class: "pote-mots" }, el("strong", { text: a.nom }), el("span", { text: [a.jeu, a.viewers ? `${nombre(a.viewers)} viewers` : ""].filter(Boolean).join(", ") }), el("small", { text: a.titre || "" })))))); $("potes-live").hidden = !live.length;
    vider($("potes-autres"), autres.map((a) => el("li", {}, el("a", { href: chaine(a), ...externe }, pp(a, 76), el("span", {}, el("strong", { text: a.nom }), el("small", { text: `twitch.tv/${a.login}` }))))));
  }
  const c = d.chopper; if (c && change("chopper", c)) $("chopper-etat").textContent = c.actif ? `Niveau ${c.niveau}, ${String(c.stade || "").toLowerCase()}. Humeur : ${c.humeur}. Faim : ${c.faim} %, moral : ${c.moral} %.` : "Il dort pour l’instant.";
  if (d.duel?.duel && change("duel", d.duel.duel.a.nom, d.duel.duel.b.nom)) $("duel-etat").textContent = `Aujourd’hui, ${d.duel.duel.a.nom} contre ${d.duel.duel.b.nom}.`;
}
suivre(rendre);
quiSuisJe((m) => { $("invite").hidden = Boolean(m.connecte); });
