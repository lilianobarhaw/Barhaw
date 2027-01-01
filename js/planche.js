// L'ACCUEIL : les sept cases. Ce qui bouge dedans vient des données publiques du site ; sans elles, la page est déjà entière.
// Un clic, et la case prend tout l'écran pendant que la page demandée arrive ; en revenant en arrière, elle se referme.
import { $, el, lienSur, nombre, francais, suivre, quiSuisJe } from "./commun.js";
const dire = (i, t) => { const e = $(i), v = francais(t || ""); if (e && e.textContent !== v) e.textContent = v; };
const premier = (c) => (c?.[0] ? `1er : ${c[0].nom}, ${nombre(c[0].points)} points` : "");
let direct = "";
suivre((d) => {
  const lien = lienSur(d.discord?.lien); if (lien) { const a = $("rejoindre"); a.href = lien; a.target = "_blank"; a.rel = "noopener"; dire("vif-discord", `${nombre(d.discord.membres)} membres, ${nombre(d.discord.enLigne)} en ligne`); }
  dire("vif-faille", d.faille?.enGame?.length ? `${d.faille.enGame.length} en game maintenant` : premier(d.faille?.classement)); dire("vif-spike", premier(d.valorant?.classement));
  const g = d.grandline, cap = g?.cible?.nom || g?.route?.[g.etape + 1]?.find?.((x) => x.etat === "cible")?.nom; dire("vif-grandline", !g?.actif ? "" : g.vote ? "La commu vote pour la prochaine île" : cap ? `Cap sur ${cap}` : "");
  if (d.duel?.duel) dire("vif-manga", `Aujourd’hui : ${d.duel.duel.a.nom} contre ${d.duel.duel.b.nom}`);
  const enLive = d.chaine?.enLive ? d.chaine.titre || "Liliano est en live" : ""; dire("vif-live", enLive ? "En direct maintenant" : "");
  if (enLive !== direct) { direct = enLive; $("annonce").hidden = !enLive; $("annonce").replaceChildren(...(enLive ? ["En direct : ", el("a", { href: "/live", text: enLive })] : [])); }
});
quiSuisJe();

// ---------- ouvrir une case ----------
const P = $("planche"), COTES = ["x1h", "x1b", "x2h", "x2b", "x3h", "x3b", "x4h", "x4b", "x5h", "x5b", "yg", "yd"], paire = (n, v) => ({ [`x${n}h`]: v, [`x${n}b`]: v }), haut = { yg: 101, yd: 101 }, bas = { yg: -1, yd: -1 };
const OUVERTE = {
  "c-faille": { ...haut, ...paire(1, -1), ...paire(2, 101) }, "c-spike": { ...haut, ...paire(1, -2), ...paire(2, -1) },
  "c-ile": { ...bas, ...paire(3, 101), ...paire(4, 102), ...paire(5, 103) }, "c-grandline": { ...bas, ...paire(3, -1), ...paire(4, 101), ...paire(5, 102) }, "c-manga": { ...bas, ...paire(3, -2), ...paire(4, -1), ...paire(5, 101) }, "c-live": { ...bas, ...paire(3, -3), ...paire(4, -2), ...paire(5, -1) },
};
const grand = matchMedia("(min-width: 900px) and (min-height: 560px)"), calme = matchMedia("(prefers-reduced-motion: reduce)");
function refermer() { P.classList.remove("ouvre", "haut", "bas"); for (const c of COTES) P.style.removeProperty(`--${c}`); for (const c of P.querySelectorAll(".prise")) c.classList.remove("prise"); }
P.addEventListener("click", (e) => {
  const a = e.target.closest("a.case"); if (!a || e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
  refermer(); a.classList.add("prise"); if (!grand.matches || calme.matches) return; // sur téléphone, la page s'ouvre tout de suite, à partir de l'image de la case
  e.preventDefault(); P.classList.add("ouvre", /c-(faille|spike)/.test(a.className) ? "haut" : "bas"); for (const [c, v] of Object.entries(OUVERTE[a.classList[1]] || {})) P.style.setProperty(`--${c}`, v);
  setTimeout(() => location.assign(a.href), 330);
});
addEventListener("pageshow", (e) => { if (e.persisted) requestAnimationFrame(refermer); });
