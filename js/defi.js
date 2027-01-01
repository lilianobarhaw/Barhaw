// UN DÉFI DE LA SEMAINE : ce que La Faille (LoL) et Le Spike (VALORANT) ont en commun. La meilleure game en grand, le classement, les dernières
// games, l'échelle des notes. Chaque page dit ses mots (champion ou agent, top ou duelliste…) ; les données viennent du bot, comme avant.
import { el, vider, lienSur, nombre, pluriel, ilYa, avantLundi } from "./commun.js";
export const NOTES = { "S+": "splus", S: "s", "A+": "aplus", A: "a", "B+": "bplus", B: "b", C: "c", D: "d" };
export const cle = (n) => `n-${NOTES[n] || "d"}`;
export const note = (n, classe = "") => el("span", { class: `grade ${cle(n)} ${classe}`.trim(), text: n || "?" });
export const quand = (fin) => el("time", { datetime: new Date(Number(fin)).toISOString(), "data-fin": String(fin), text: ilYa(fin) });
export const remettreALHeure = (z) => { for (const t of z.querySelectorAll("time[data-fin]")) t.textContent = ilYa(Number(t.dataset.fin)); };
// l'icône du champion ou de l'agent ; sans elle (pas de réseau), ses initiales
export function portrait(nom, image, classe = "") {
  const src = lienSur(image), n = String(nom || "");
  return el("span", { class: `portrait ${classe}`.trim(), title: n || null }, el("b", { "aria-hidden": "true", text: n.replace(/[^A-Za-z]/g, "").slice(0, 2) || "?" }), src ? el("img", { src, alt: n, width: 120, height: 120, loading: "lazy", decoding: "async", onerror: (e) => e.currentTarget.remove() }) : null);
}
const score = (g) => el("span", { class: "gros kda", "aria-label": `${g.k} kills, ${g.d} morts, ${g.a} assists` }, String(g.k), el("i", { text: "/" }), String(g.d), el("i", { text: "/" }), String(g.a));
const duo = (g) => (g.duo?.length ? `en duo avec ${g.duo.join(", ")}` : "");

// la meilleure game de la semaine : la note, immense, et ce qui l'explique. g = { nom, qui, image, note, k, d, a, faits: [..], raisons, duo, fin, points }
export function une(z, g, vide) {
  z.className = `une ${g ? cle(g.note) : "n-s une-vide"}`;
  vider(z,
    el("div", { class: "une-note" }, el("span", { class: `lettre gros${(g?.note || "?").length > 1 ? " longue" : ""}`, "aria-hidden": "true", text: g?.note || "?" }), g ? portrait(g.qui, g.image, "une-portrait") : null),
    g ? el("div", { class: "une-faits" },
      el("h2", { class: "une-titre", text: "La game de la semaine" }),
      el("p", { class: "une-nom" }, el("strong", { text: g.nom }), ` sur ${g.qui}`, el("span", { class: "lu", text: `, note ${g.note}` })),
      score(g),
      el("p", { class: "une-faitliste" }, [...g.faits, duo(g)].filter(Boolean).join(", "), ", ", quand(g.fin)),
      el("ul", { class: "raisons" }, (g.raisons || []).map((r) => el("li", { text: r })), el("li", { class: "une-points", text: `+${pluriel(g.points, "point")}` })))
      : el("div", { class: "une-faits" }, el("h2", { class: "une-titre", text: "La game de la semaine" }), el("p", { class: "une-nom" }, el("strong", { text: vide.titre })), el("p", { class: "une-faitliste", text: vide.texte }), vide.bouton || null));
}

// le classement de la semaine et les titres. l = [{ nom, points, games, meilleure: { note, qui, image } }]
export function classement(z, { l, titres, precedente, attente }) {
  vider(z,
    el("div", { class: "bloc-titre" }, el("h2", { text: "Le classement de la semaine" }), el("p", { class: "a-cote", text: avantLundi() })),
    l.length ? el("ol", { class: "rang" }, l.map((x, k) => el("li", { class: k === 0 ? "premier" : null },
      el("b", { class: "gros rang-place", text: String(k + 1) }), portrait(x.meilleure?.qui, x.meilleure?.image),
      el("span", { class: "rang-nom" }, el("strong", { text: x.nom }), el("small", {}, pluriel(x.games, "game"), el("span", { class: "au-large", text: ", sa meilleure :" }), note(x.meilleure?.note))),
      el("span", { class: "rang-points" }, el("b", { class: "gros", text: nombre(x.points) }), x.points > 1 ? " points" : " point")))) : el("p", { class: "vide", text: attente }),
    titres.length ? el("dl", { class: "titres" }, titres.map((t) => el("div", {}, el("dt", { text: t.titre }), el("dd", {}, el("strong", { text: t.nom }), ` ${t.valeur}`)))) : null,
    precedente ? el("p", { class: "a-cote avant", text: `La semaine dernière, c’était ${precedente.carry}, avec ${nombre(precedente.points)} points.` }) : null);
}

// les dernières games, une ligne chacune. l = [{ nom, qui, role, image, note, k, d, a, gagnee, issue, duree, raisons, duo, points, fin }]
export function fil(z, { l, membres, attente }) {
  vider(z,
    el("div", { class: "bloc-titre" }, el("h2", { text: "Les dernières games" }), membres ? el("p", { class: "a-cote", text: `${pluriel(membres, "compte")} relié${membres > 1 ? "s" : ""}` }) : null),
    l.length ? el("ul", { class: "fil" }, l.map((g) => el("li", {},
      note(g.note, "fil-note"), portrait(g.qui, g.image),
      el("span", { class: "fil-nom" }, el("strong", { text: g.nom }), el("small", { text: `${g.qui}, ${g.role}` })),
      el("span", { class: "fil-score" }, score(g), el("small", { class: g.gagnee ? "gagne" : null, text: [g.issue, g.duree].filter(Boolean).join(", ") })),
      el("span", { class: "fil-raisons", text: [...(g.raisons || []).slice(0, 3), duo(g)].filter(Boolean).join(", ") }),
      el("span", { class: "fil-fin" }, el("b", { text: `+${pluriel(g.points, "point")}` }), quand(g.fin))))) : el("p", { class: "vide", text: attente }));
}

// de S+ à D : une bande qui va du rose au noir
export const echelle = (z, notes) => vider(z, notes.map((n) => el("li", { class: cle(n.note) }, el("b", { class: "gros", text: n.note }), el("span", { text: pluriel(n.points, "point") }))));
// relancer le dessin d'un morceau seulement si ce qu'il montre a changé
export function memoire() { const m = {}; return (k, ...x) => { const c = JSON.stringify(x); if (m[k] === c) return false; m[k] = c; return true; }; }
