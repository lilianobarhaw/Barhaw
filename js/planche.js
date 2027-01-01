// L'ACCUEIL : ce qui bouge dans les cases (le Discord, les podiums, le live), avec les données publiques du site. Sans elles, la page est déjà entière.
const $ = (i) => document.getElementById(i), dire = (i, t) => { const e = $(i); if (e && t) e.textContent = t; };
const nombre = (n) => Number(n).toLocaleString("fr-FR");
async function lire(u) { try { const r = await fetch(u, { headers: { Accept: "application/json" } }); return r.ok ? await r.json() : null; } catch { return null; } }
const d = await lire("/api/public");
if (d && !d.horsLigne) {
  if (d.discord?.lien) { $("rejoindre").href = d.discord.lien; dire("vif-discord", `${nombre(d.discord.membres)} membres, ${nombre(d.discord.enLigne)} en ligne`); }
  const un = (c, mot) => (c?.[0] ? `1er cette semaine : ${c[0].nom}, ${nombre(c[0].points)} ${mot}` : "");
  dire("vif-faille", d.faille?.enGame?.length ? `${d.faille.enGame.length} en game maintenant` : un(d.faille?.classement, "points")); dire("vif-spike", un(d.valorant?.classement, "points"));
  if (d.duel?.duel) dire("vif-manga", `Aujourd’hui : ${d.duel.duel.a.nom} contre ${d.duel.duel.b.nom}`);
  if (d.chaine?.enLive) { dire("vif-live", "En direct maintenant"); const a = document.createElement("a"); a.href = "/live"; a.textContent = d.chaine.titre || "Liliano est en live"; $("annonce").append("En direct : ", a); $("annonce").hidden = false; }
}
