// Le Spike des potes (barhaw.vercel.app/#valorant) : le défi VALORANT de la semaine entre les potes du Discord Barhaw.
// La page ne parle jamais à HenrikDev ni à Riot : elle montre ce que le bot a déjà enregistré (donnees.valorant, reçu avec
// le reste du site) et, pour le membre connecté, ses propres games (/api/chopper, action « valorant »).
// Relier son compte : se connecter avec Discord, cocher l'accord, taper son Riot ID ; un admin valide ensuite sur Discord
// (Discord ne donne pas la connexion Riot Games aux sites : la preuve, c'est un admin qui connaît ses potes).
// Le Riot ID n'est montré qu'au membre lui-même. Le retour de Discord passe par /valorant, qui mène ici, avec ?liaison=…
// quand il y a quelque chose à dire.
// site.js charge ce fichier quand on arrive sur l'île des jeux, et l'appelle à chaque nouvelle des données (rendre) et quand la
// partie entre à l'écran ou en sort (voir). Tant que personne ne la regarde, elle ne demande rien au bot.
const NOTES = { "S+": "splus", S: "s", "A+": "aplus", A: "a", "B+": "bplus", B: "b", C: "c", D: "d" };
const virgule = (v) => Number(v).toFixed(2).replace(".", ",");
const pct = (x) => (x === null || x === undefined || !Number.isFinite(Number(x)) ? "–" : `${Math.round(Number(x) * 100)} %`);
const STATS = {
  acs: ["ACS", (v) => String(Math.round(v))], fb: ["First bloods par round", virgule], hs: ["Headshots", pct], assists: ["Assists par round", virgule],
  impact: ["Rounds utiles", pct], objectif: ["Plants et désamorçages par round", virgule], survie: ["Rounds finis en vie", pct],
};
const resultat = (g) => (g.victoire === true ? "Victoire" : g.victoire === false ? "Défaite" : "Match nul");
const REVOIR_MS = 50_000; // « ton compte » est redemandé avec les données du site (chaque minute), si on regarde la partie

// ce que dit le retour de Discord : ?liaison=… [le texte, est-ce une erreur]
const LIAISONS = {
  ok: ["C'est relié ! Tes prochaines games compteront, 5 à 15 minutes après leur fin.", false],
  "pas-riot": ["Discord n'a montré aucun compte Riot Games à Barhaw : rien n'a été relié.", true],
  introuvable: ["Ce compte Riot n'a pas encore de profil VALORANT. Lance une partie, puis recommence.", true],
  pris: ["Ce compte VALORANT est déjà relié à un autre membre du Discord.", true],
  deja: ["Un autre compte VALORANT est déjà relié. Retire-le d'abord pour en mettre un autre.", true],
  "pas-membre": ["Rejoins le Discord Barhaw pour entrer dans Le Spike des potes.", true],
  "pas-cle": ["Le Spike des potes ouvre très bientôt : rien n'a été enregistré, reviens dans un moment.", true],
  "riot-id": ["Le compte Riot de ton Discord n'a pas de Riot ID lisible. Reconnecte-le dans Discord, puis recommence.", true],
  annule: ["Liaison annulée : rien n'a été enregistré.", true],
  "pas-acces": ["Discord n'a pas donné l'accès à tes comptes connectés. Recommence et clique « Autoriser » sur la page de Discord.", true],
  accord: ["Coche la case d'accord avant de relier ton compte.", true],
  escale: ["Le bot fait une petite pause. Réessaie dans quelques minutes.", true],
};
const SERVICES = {
  riotgames: "Riot Games", leagueoflegends: "League of Legends", crunchyroll: "Crunchyroll", spotify: "Spotify", twitch: "Twitch", xbox: "Xbox",
  youtube: "YouTube", steam: "Steam", playstation: "PlayStation", battlenet: "Battle.net", epicgames: "Epic Games", github: "GitHub", reddit: "Reddit",
  twitter: "X", tiktok: "TikTok", instagram: "Instagram", facebook: "Facebook", roblox: "Roblox", bungie: "Bungie.net", "amazon-music": "Amazon Music",
  domain: "un nom de domaine", ebay: "eBay", paypal: "PayPal", bluesky: "Bluesky", mastodon: "Mastodon", skype: "Skype", samsung: "Samsung",
};
function lireRetour() {
  const u = new URL(location.href), l = u.searchParams.get("liaison");
  if (!l) return null;
  let [texte, erreur] = LIAISONS[l] || ["Les données VALORANT ne répondent pas pour l'instant. Réessaie dans un moment.", true];
  let details = [];
  // pas de Riot : le compte Discord utilisé et ce que Discord a montré, pour voir tout de suite ce qui cloche
  if (l === "pas-riot") {
    const compte = (u.searchParams.get("compte") || "").slice(0, 40);
    const vus = (u.searchParams.get("vus") || "").split(",").filter((t) => /^[a-z0-9-]{2,24}$/.test(t) && t !== "aucune");
    if (vus.includes("riotgames") || vus.includes("leagueoflegends")) texte = `Discord a montré une connexion Riot${compte ? ` sur ton compte « ${compte} »` : ""}, mais elle est révoquée ou sans Riot ID : rien n'a été relié. Dans Discord → Paramètres → Connexions, retire Riot Games puis reconnecte-le.`;
    else if (compte) texte = `Discord a montré à Barhaw ton compte « ${compte} » ${vus.length ? `avec ${vus.length > 1 ? "ces connexions" : "cette connexion"} : ${vus.map((t) => SERVICES[t] || t).join(", ")}` : "sans aucune connexion"}. Riot Games n'y est pas : rien n'a été relié.`;
    details = [
      "Ce n'est pas ton compte ? Sur la page d'autorisation de Discord, change de compte (en haut), puis recommence.",
      "Dans Discord → Paramètres → Connexions, Riot Games doit apparaître avec ton Riot ID, sur ce même compte. Sinon, ajoute-le là (icône Riot Games).",
      "Riot Games y est déjà ? Active « Afficher sur le profil » sur cette connexion, puis recommence. Toujours rien : retire-la et reconnecte-la.",
    ];
  }
  for (const p of ["liaison", "compte", "vus"]) u.searchParams.delete(p);
  history.replaceState(history.state, "", u.pathname + u.search + u.hash);
  return { texte, erreur, details };
}

export function creerValorant({ el, vider, nombre, pluriel, kda, ilYa, avantLundi, lienSur, donnees, compte, agir, rafraichir }) {
  const $ = (id) => document.getElementById(id);
  const partie = $("valorant");
  let mien = null; // { actif, lie, riot, demande, semaine, moyennes } : le membre connecté
  let pasMembre = false;
  let panne = false; // le bot n'a pas répondu pour « ton compte »
  let occupe = false;
  let enChemin = false;
  let dernier = 0; // la dernière fois qu'on a demandé « ton compte »
  let vue = false; // la partie est à l'écran
  let confirmer = false;
  let fete = false; // « リンク! » quand un admin vient d'accepter
  let toutes = false; // toutes mes games de la semaine, ou les 5 dernières
  let message = lireRetour(); // { texte, erreur, details }
  let riotTape = "", accordCoche = false; // ce qui est en train d'être rempli
  const deja = {}; // ce qui est déjà affiché (pour ne pas tout redessiner à chaque nouvelle)
  const infos = () => donnees()?.valorant || null;
  const enPause = () => Boolean(donnees()?.horsLigne);

  // l'icône de l'agent ; sans elle (pas de réseau), ses initiales
  function visage(g, classe = "") {
    const nom = String(g?.agent || ""), src = lienSur(g?.image);
    return el("span", { class: `fl-champ agent ${classe}`.trim(), title: nom || null },
      el("b", { "aria-hidden": "true", text: nom.replace(/[^A-Za-z]/g, "").slice(0, 2) || "?" }),
      src ? el("img", { src, alt: nom, width: 120, height: 120, loading: "lazy", decoding: "async", onerror: (e) => e.currentTarget.remove() }) : null);
  }
  const tampon = (note, classe = "") => el("span", { class: `fl-note n-${NOTES[note] || "d"} ${classe}`.trim(), text: note || "?" });
  // « il y a 2 h » : remis à l'heure tout seul, sans redessiner la carte
  const quand = (fin, classe = null) => el("time", { class: classe, datetime: new Date(Number(fin)).toISOString(), "data-fin": String(fin), text: ilYa(fin) });
  const viseur = () => el("span", { class: "va-viseur", "aria-hidden": "true" }, el("i"), el("i"), el("i"), el("i"));

  // ---------- la game de la semaine : la meilleure note, en grand, dans le viseur ----------
  function rendreUne() {
    const z = $("va-une"), v = infos(), g = v?.partieDeLaSemaine, lie = Boolean(mien?.lie);
    const cle = JSON.stringify([g, v?.actif, enPause(), !g && lie]);
    if (deja.une === cle) return;
    deja.une = cle;
    z.classList.toggle("une-vide", !g);
    if (!g) {
      vider(z,
        el("div", { class: "fu-portrait" }, el("span", { class: "concentration", "aria-hidden": "true" }), el("div", { class: "fu-cadre fu-cadre-vide" }, el("span", { class: "fu-point", text: "?" })), viseur()),
        el("div", { class: "fu-infos" },
          el("p", { class: "fu-surtitre", text: "La game de la semaine" }),
          el("h3", { class: "fu-nom", text: enPause() ? "La meilleure game revient avec le bot." : v?.actif ? "Personne dans le viseur." : "Le Spike des potes ouvre très bientôt." }),
          el("p", { class: "fu-meta", text: `${lie ? "Lance" : "Relie ton compte et lance"} une compétition, une non classée ou une Swiftplay : la meilleure game de la semaine s'affiche ici, en grand, avec sa note.` }),
          v?.actif && !lie ? el("a", { class: "btn btn-plein", href: "#va-moi", text: "Relier mon compte VALORANT" }) : null));
      return;
    }
    vider(z,
      el("div", { class: "fu-portrait" },
        el("span", { class: "concentration", "aria-hidden": "true" }),
        el("div", { class: "fu-cadre" }, visage(g, "fl-champ-grand")),
        viseur(),
        tampon(g.note, "fu-tampon"),
        el("span", { class: "sfx fu-sfx", "aria-hidden": "true", text: g.note === "S+" ? "ドン!" : "バン!" })),
      el("div", { class: "fu-infos" },
        el("p", { class: "fu-surtitre", text: "La game de la semaine" }),
        el("h3", { class: "fu-nom" }, g.nom, el("span", { class: "fu-champion", text: ` sur ${g.agent}` })),
        el("p", { class: "fu-kda", "aria-label": `${g.k} kills, ${g.d} morts, ${g.a} assists`, text: kda(g) }),
        el("p", { class: "fu-meta" }, `${[g.roleNom, g.carte, `${resultat(g)}${g.scoreMap ? ` ${g.scoreMap}` : ""}`, g.file].filter(Boolean).join(" · ")} · `, quand(g.fin)),
        el("ul", { class: "fu-bulles" }, (g.raisons || []).map((r) => el("li", { text: r }))),
        el("p", { class: "fu-score" },
          el("span", { text: "Note" }), el("b", { text: `${g.score}/100` }),
          el("span", { text: "Points" }), el("b", { text: `+${g.points}` }),
          g.duo?.length ? el("span", { class: "fu-duo", text: `en duo avec ${g.duo.join(", ")}` }) : null)));
  }

  // ---------- le podium de la semaine, la suite du classement et les titres ----------
  function rendrePodium() {
    const z = $("va-podium"), v = infos(), c = v?.classement || [], titres = v?.titres || [];
    const cle = JSON.stringify([c, titres, v?.precedente]);
    if (deja.podium === cle) { const f = z.querySelector(".etiquette"); if (f) f.textContent = avantLundi(); return; }
    deja.podium = cle;
    z.classList.toggle("va-vide", !c.length);
    const marche = (x, place) => el("li", { class: `fp-marche place-${place}${x ? "" : " libre"}` },
      x
        ? el("div", { class: "fp-joueur" },
          place === 1 ? el("span", { class: "fp-couronne", "aria-hidden": "true", text: "👑" }) : null,
          visage(x.meilleure, "fp-champ"),
          el("strong", { class: "fp-nom", text: x.nom }),
          el("span", { class: "fp-points" }, el("b", { text: nombre(x.points) }), " pts"),
          el("small", {}, pluriel(x.parties, "game"), " · meilleure ", tampon(x.meilleure?.note, "fl-note-mini")))
        : el("div", { class: "fp-joueur" }, el("span", { class: "fp-vide", text: "?" }), el("small", { text: "Place libre" })),
      el("div", { class: "fp-socle" }, el("span", { class: "fp-rang", text: String(place) })));
    vider(z,
      el("div", { class: "fp-tete" }, el("h3", { text: "Le podium de la semaine" }), el("span", { class: "etiquette", text: avantLundi() })),
      el("ol", { class: "fp-podium", "aria-label": "Les trois premiers de la semaine" }, marche(c[1], 2), marche(c[0], 1), marche(c[2], 3)),
      c.length > 3
        ? el("ol", { class: "fp-suite", start: "4" }, c.slice(3).map((x) => el("li", {},
          el("span", { class: "fp-suite-nom", text: x.nom }), el("small", { text: pluriel(x.parties, "game") }), el("b", { text: `${nombre(x.points)} pts` }))))
        : null,
      titres.length
        ? el("ul", { class: "fp-titres", "aria-label": "Les titres de la semaine" }, titres.map((t) => el("li", { class: `fp-titre titre-${t.cle}` },
          el("span", { class: "fp-titre-nom", text: t.titre }), el("strong", { text: t.nom }), el("small", { text: t.valeur }))))
        : el("p", { class: "note", text: "Le podium et les titres (Carry de la semaine, Tireur d'élite, Roi des first bloods, Le pilier, L'ange gardien) se remplissent avec les games de la semaine." }),
      v?.precedente ? el("p", { class: "note fp-avant", text: `La semaine dernière : ${v.precedente.carry}, carry avec ${nombre(v.precedente.points)} pts.` }) : null);
  }

  // ---------- comment c'est noté : l'échelle des notes, et les règles de la semaine ----------
  function rendreRegles() {
    const v = infos(), meilleures = v?.meilleures || 10;
    const notes = v?.notes || [["S+", 10], ["S", 8], ["A+", 7], ["A", 6], ["B+", 4], ["B", 3], ["C", 1], ["D", 0]].map(([note, points]) => ({ note, points }));
    const cle = JSON.stringify([notes, meilleures, v?.bonusDuo, v?.files]);
    if (deja.regles === cle) return;
    deja.regles = cle;
    vider($("va-notes"),
      el("h3", { text: "Les notes et leurs points" }),
      el("ul", { class: "fr-echelle", "aria-label": "Les notes et leurs points" }, notes.map((n) => el("li", {}, tampon(n.note, "fl-note-petite"), el("b", { text: pluriel(n.points, "pt") })))),
      el("p", { class: "note", text: `Tes ${meilleures} meilleures games de la semaine s'additionnent.` }));
    const regle = (titre, texte) => el("li", {}, el("h4", { text: titre }), el("p", { text: texte }));
    vider($("va-regles"),
      regle("La semaine", `Tes ${meilleures} meilleures games comptent, avec +${v?.bonusDuo ?? 1} point quand tu joues avec un autre membre relié, dans ton équipe. Le lundi à 0 h, tout repart de zéro, et le premier porte le rôle «\u00a0Carry de la semaine\u00a0» sur le Discord.`),
      regle("Les games qui comptent", `${(v?.files || ["Compétition", "Non classée", "Swiftplay"]).join(", ")}, jouées après avoir relié ton compte. Pas le deathmatch, pas les parties personnalisées.`),
      regle("Et pour la commu", "Une game A, A+, S ou S+ frappe le boss de la semaine et fait monter ton avis de recherche (6 games par jour, comme pour LoL). Chaque game notée fait aussi avancer ton navire sur GRAND LINE."));
  }

  // ---------- les dernières games de tout le monde ----------
  const carte = (g) => el("article", { class: `fl-game n-${NOTES[g.note] || "d"}${g.victoire === true ? " gagnee" : " perdue"}` },
    el("div", { class: "fl-game-haut" },
      visage(g),
      el("div", { class: "fl-game-titre" }, el("strong", { text: g.nom, title: g.nom }), el("span", { text: g.agent })),
      tampon(g.note)),
    el("p", { class: "fl-kda" },
      el("b", { text: kda(g) }),
      el("span", { class: g.victoire === true ? "fl-v" : "fl-d", text: resultat(g) }),
      el("small", { text: [g.roleNom, [g.scoreMap, g.carte].filter(Boolean).join(" sur ")].filter(Boolean).join(" · ") })),
    el("ul", { class: "fl-raisons" }, (g.raisons || []).slice(0, 3).map((r) => el("li", { text: r }))),
    el("p", { class: "fl-game-pied" },
      el("b", { text: `+${pluriel(g.points, "pt")}` }),
      g.duo?.length ? el("span", { class: "fl-duo", text: `duo avec ${g.duo.join(", ")}` }) : null,
      quand(g.fin)));
  function rendreFil() {
    const v = infos(), l = v?.dernieres || [];
    const cle = JSON.stringify([l.map((g) => [g.fin, g.nom, g.note, g.image]), v?.membres]);
    if (deja.fil === cle) return;
    deja.fil = cle;
    vider($("va-fil"),
      el("div", { class: "fp-tete" },
        el("h3", { text: "Les dernières games" }),
        v?.membres ? el("span", { class: "etiquette", text: `${pluriel(v.membres, "compte")} relié${v.membres > 1 ? "s" : ""}` }) : null),
      l.length
        ? el("div", { class: "fl-fil" }, l.map(carte))
        : el("p", { class: "note", text: "Les games notées arrivent ici 5 à 15 minutes après leur fin, avec leur note et ce qui l'explique." }));
  }

  // ---------- ton compte ----------
  const tete = (titre, ...plus) => el("div", { class: "fp-tete" }, el("h3", { text: titre }), ...plus);
  const etiquetteRiot = (riot, titre) => el("span", { class: "etiquette fm-riot", title: titre, text: riot });
  // les quatre étapes : celles qui sont faites, celle où l'on est
  const etapes = (ici) => el("ol", { class: "fm-etapes va-etapes", "aria-label": "Relier ton compte en 4 étapes" }, ["Discord", "Ton Riot ID", "Un admin valide", "C'est relié"].map((t, k) => el("li", { class: k < ici ? "fait" : k === ici ? "actuelle" : null, "aria-current": k === ici ? "step" : null },
    el("b", { text: k < ici ? "✓" : String(k + 1) }), el("span", { text: t }))));
  const PROMESSE = "Personne n'est dans le défi sans l'avoir voulu. Barhaw ne voit jamais ton mot de passe, et ton Riot ID n'est montré qu'à toi (et à l'admin qui valide ta demande).";
  const promesse = () => el("p", { class: "fm-promesse", text: PROMESSE });
  const blocMessage = () => (message
    ? el("div", { class: `fm-message${message.erreur ? " erreur" : ""}`, role: message.erreur ? "alert" : "status", id: "va-message", tabindex: "-1" },
      el("p", { text: message.texte }),
      message.details?.length ? el("ul", { class: "va-verifier" }, message.details.map((d) => el("li", { text: d }))) : null)
    : null);

  function visiteur() {
    return [
      tete("Relier ton compte VALORANT"), etapes(0),
      el("p", { text: "Connecte-toi d'abord avec Discord : c'est ton pseudo Discord qui apparaîtra dans le défi, jamais ton Riot ID. Ensuite, un admin valide ta demande : personne ne peut relier le compte d'un autre." }),
      el("div", { class: "fm-actions" }, el("a", { class: "btn btn-plein", href: "/api/auth/login?retour=valorant", text: "Se connecter avec Discord" })),
      blocMessage(), promesse(),
    ];
  }
  function formulaire() {
    const champ = el("input", {
      type: "text", name: "riot-id", id: "va-riot", value: riotTape, placeholder: "Pseudo#TAG", maxlength: "40", autocomplete: "off",
      autocapitalize: "off", spellcheck: "false", "aria-describedby": "va-riot-aide", oninput: () => { riotTape = champ.value; },
    });
    const accord = el("input", { type: "checkbox", id: "va-accord", checked: accordCoche, onchange: () => { accordCoche = accord.checked; } });
    const envoyer = (e) => {
      e.preventDefault();
      const riot = champ.value.trim().replace(/\s*#\s*/, "#");
      const refus = !accord.checked ? ["va-accord", "Coche la case d'accord : sans elle, Barhaw ne regarde rien."]
        : !/^.{3,16}#[\p{L}\p{N}]{2,5}$/u.test(riot) ? ["va-riot", "Écris ton Riot ID avec le # : par exemple Pseudo#EUW."] : null;
      if (refus) { message = { texte: refus[1], erreur: true }; rendreMoi(true); $(refus[0])?.focus(); return; }
      agirMoi("valorant-demander", { riotId: riot, accord: true }, "C'est envoyé : un admin va valider ta demande sur Discord.");
    };
    return [
      tete("Relier ton compte VALORANT"), etapes(1),
      el("form", { class: "va-form", novalidate: true, onsubmit: envoyer },
        el("div", { class: "va-accord" },
          el("label", { for: "va-accord" }, accord, el("span", { text: "J'accepte que Barhaw lise mes games VALORANT et les affiche, avec mon pseudo Discord, sur le site et le Discord Barhaw." })),
          el("p", { text: "Relier ton compte rend ces stats visibles pour la commu. Tu peux tout retirer à tout moment : tout est effacé." })),
        el("div", { class: "fm-form" },
          el("label", { for: "va-riot", text: "Ton Riot ID" }),
          el("div", { class: "fm-ligne" }, champ, el("button", { class: "btn btn-plein", type: "submit", disabled: occupe, text: occupe ? "Envoi…" : "Envoyer ma demande" })),
          el("p", { class: "note", id: "va-riot-aide", text: "En haut de ton profil dans VALORANT : ton nom, un #, et ton tag." }))),
      blocMessage(), promesse(),
    ];
  }
  function enAttente(d) {
    return [
      tete("Ta demande est partie", etiquetteRiot(d.riot, "Ton Riot ID (toi et l'admin qui valide)")), etapes(2),
      el("p", { text: "Un admin du Discord Barhaw la reçoit, et l'accepte s'il sait que c'est bien ton compte. Ensuite, tes compétitions, non classées et Swiftplay sont notées toutes seules, 5 à 15 minutes après la fin." }),
      blocMessage(),
      el("div", { class: "fm-actions" }, el("button", { class: "btn btn-contour btn-petit", type: "button", disabled: occupe, onclick: () => agirMoi("valorant-annuler", {}, "Ta demande est annulée."), text: "Annuler ma demande" })),
    ];
  }
  // pourquoi cette note : chaque stat, comparée à une bonne game du rôle
  const detailNote = (g) => el("ul", { class: "va-detail" },
    (g.detail || []).map((c) => {
      const [nom, ecrire] = STATS[c.cle] || [c.cle, String];
      return el("li", {},
        el("span", { text: nom }),
        el("small", { text: `${ecrire(c.valeur)} · repère ${ecrire(c.repere)} · compte pour ${Math.round(c.poids * 100)} %` }),
        el("span", { class: `va-barre${c.ratio < 1 ? " bas" : ""}`, "aria-hidden": "true" }, el("i", { style: `width:${Math.min(100, Math.round((c.ratio / 2) * 100))}%` })));
    }),
    g.manquant?.length ? el("li", {}, el("small", { text: `Pas dans cette partie : ${g.manquant.map((x) => (STATS[x] || [x])[0].toLowerCase()).join(", ")} (laissé de côté, sans pénalité).` })) : null,
    g.aTravailler ? el("li", { class: "va-travail" }, el("span", { text: `À travailler : ${g.aTravailler}.` })) : null,
    el("li", {}, el("small", { text: `Note ${g.score}/100 · ${resultat(g)}${g.scoreMap ? ` ${g.scoreMap}` : ""} · ${g.carte} · ${g.file}` })));
  function maSemaine(m) {
    const s = m.semaine || {}, parties = s.parties || [], mo = m.moyennes;
    const comptees = new Set([...parties].sort((a, b) => b.points - a.points || b.score - a.score).slice(0, infos()?.meilleures || 10).map((g) => g.fin));
    return [
      fete ? el("span", { class: "sfx fm-sfx eclat", "aria-hidden": "true", text: "リンク!" }) : null,
      tete("Ta semaine", etiquetteRiot(m.riot, "Ton Riot ID (toi seul le vois)")),
      el("div", { class: "fm-stats" },
        el("div", {}, s.rang ? el("b", {}, String(s.rang), el("sup", { text: s.rang === 1 ? "er" : "e" })) : el("b", { text: "–" }), el("span", { text: s.rang ? `sur ${s.sur}` : "pas encore classé" })),
        el("div", {}, el("b", { text: nombre(s.points || 0) }), el("span", { text: "points" })),
        el("div", {}, el("b", { text: nombre(parties.length) }), el("span", { text: `game${parties.length > 1 ? "s" : ""} notée${parties.length > 1 ? "s" : ""}` }))),
      blocMessage(),
      mo ? el("ul", { class: "va-moyennes", "aria-label": "Tes moyennes sur deux semaines" }, [
        [nombre(mo.acs), "ACS moyen"], [pct(mo.hs), "headshots"], [pct(mo.kast), "rounds utiles"], [nombre(mo.fb), "first bloods"],
        [nombre(mo.objectif), "plants et désamorçages"], [mo.agents?.[0]?.agent || "–", "ton agent le plus joué"],
      ].map(([v, t]) => el("li", {}, el("b", { text: v }), el("span", { text: t })))) : null,
      parties.length
        ? el("div", { class: `fm-games${toutes ? " va-defile" : ""}`, tabindex: toutes ? "0" : null, role: "group", "aria-label": "Tes games de la semaine" }, parties.slice(0, toutes ? parties.length : 5).map((g) => el("details", { class: "va-pourquoi", "data-game": String(g.fin) },
          el("summary", { title: "Pourquoi cette note ?" },
            el("div", { class: `fm-game ${g.victoire === true ? "gagnee" : "perdue"}${comptees.has(g.fin) ? "" : " hors-compte"}` },
              visage(g, "fl-champ-petit"),
              el("span", { class: "fm-game-txt" }, el("strong", { text: `${g.agent} · ${kda(g)}` }), el("small", {}, `${g.roleNom} · ${resultat(g).toLowerCase()} · `, quand(g.fin))),
              tampon(g.note, "fl-note-petite"),
              el("b", { class: "fm-game-pts", text: `+${g.points}` }))),
          detailNote(g))))
        : null,
      parties.length > 5 && !toutes ? el("button", { class: "btn btn-contour btn-petit va-toutes", type: "button", onclick: () => { toutes = true; rendreMoi(true); $("va-moi").querySelector(".fm-games")?.focus({ preventScroll: true }); }, text: `Voir mes ${parties.length} games` }) : null,
      el("p", { class: `note${parties.length ? "" : " fm-attente"}`, text: parties.length ? "Touche une game pour voir pourquoi elle a cette note." : "Lance une compétition, une non classée ou une Swiftplay : elle apparaît ici 5 à 15 minutes après la fin, avec sa note." }),
      confirmer
        ? el("div", { class: "fm-confirmer", role: "group", "aria-label": "Retirer ton compte VALORANT" },
          el("p", { text: "Retirer ton compte efface tes games et tes points. Sûr ?" }),
          el("div", { class: "fm-actions" },
            el("button", { class: "btn btn-plein btn-petit", id: "va-oui", type: "button", disabled: occupe, onclick: () => agirMoi("valorant-retirer", {}, "C'est fait : ton compte est retiré et tes games sont effacées."), text: "Oui, retirer" }),
            el("button", { class: "btn btn-contour btn-petit", type: "button", onclick: () => { confirmer = false; rendreMoi(); $("va-retirer")?.focus({ preventScroll: true }); }, text: "Annuler" })))
        : el("button", { class: "fm-retirer", id: "va-retirer", type: "button", onclick: () => { confirmer = true; rendreMoi(); $("va-oui")?.focus({ preventScroll: true }); }, text: "Retirer mon compte VALORANT" }),
    ];
  }

  function rendreMoi(forcer = false) {
    const z = $("va-moi"), connecte = compte() ? Boolean(compte().connecte) : null;
    if (connecte === false) { mien = null; pasMembre = false; panne = false; }
    const ouvert = Boolean(infos()?.actif || mien?.actif);
    const cle = JSON.stringify([connecte, pasMembre, panne, mien, message, occupe, confirmer, fete, toutes, ouvert, enPause(), Boolean(donnees())]);
    if (deja.moi === cle && !forcer) return;
    // il est en train de remplir sa demande : on ne redessine pas sous ses doigts (la prochaine nouvelle s'en chargera)
    if (!forcer && !occupe && z.querySelector("form")?.contains(document.activeElement)) return;
    deja.moi = cle;
    // une game ouverte reste ouverte, et la liste garde sa place
    const ouvertes = [...z.querySelectorAll("details[open]")].map((d) => d.dataset.game), haut = z.querySelector(".va-defile")?.scrollTop || 0;
    const simple = (texte, ...plus) => [tete("Ton compte VALORANT"), el("p", { text: texte }), blocMessage(), ...plus];
    let contenu;
    if (!donnees() || connecte === null) contenu = [tete("Ton compte VALORANT"), blocMessage() || el("p", { class: "note", text: "Chargement…" })];
    else if (enPause() && !mien) contenu = simple("Le bot fait une petite pause : ton compte et tes games reviennent avec lui.");
    else if (!ouvert && !mien?.lie) contenu = simple("Le Spike des potes ouvre très bientôt : tu pourras relier ton compte ici, et tes games seront notées toutes seules.");
    else if (!connecte) contenu = visiteur();
    else if (pasMembre) contenu = simple("Rejoins le Discord Barhaw pour entrer dans Le Spike des potes.", el("div", { class: "fm-actions" }, el("a", { class: "btn btn-plein", href: "#discord", text: "Rejoindre le Discord" })));
    else if (mien?.lie) contenu = maSemaine(mien);
    else if (mien?.demande) contenu = enAttente(mien.demande);
    else if (mien) contenu = formulaire();
    else if (panne) contenu = simple("Le bot ne répond pas pour l'instant.", el("div", { class: "fm-actions" }, el("button", { class: "btn btn-contour btn-petit", type: "button", onclick: () => { panne = false; rendreMoi(); demanderMoi(); }, text: "Réessayer" })));
    else contenu = [tete("Ton compte VALORANT"), el("p", { class: "note", text: "Chargement…" })];
    vider(z, ...contenu);
    for (const d of z.querySelectorAll("details")) if (ouvertes.includes(d.dataset.game)) d.open = true;
    if (haut) z.querySelector(".va-defile")?.scrollTo(0, haut);
  }

  async function demander(action, extra = {}) {
    const avant = mien, d = await agir(action, extra);
    pasMembre = d.erreur === "pas-membre";
    if (d.valorant) mien = d.valorant;
    panne = !mien && !pasMembre && Boolean(compte()?.connecte);
    // l'admin vient d'accepter, sous ses yeux
    if (avant?.demande && mien?.lie) {
      message = { texte: LIAISONS.ok[0] };
      fete = true;
      setTimeout(() => { fete = false; rendreMoi(); }, 8000);
      rafraichir();
    }
    return d;
  }
  async function demanderMoi() {
    if (enChemin || occupe || !compte()?.connecte) return;
    enChemin = true;
    dernier = Date.now();
    await demander("valorant");
    enChemin = false;
    if (donnees()) rendreUne();
    rendreMoi();
  }
  async function agirMoi(action, extra, bravo) {
    if (occupe) return;
    occupe = true;
    message = null;
    rendreMoi(true);
    const d = await demander(action, extra);
    occupe = false;
    confirmer = false;
    message = d.ok ? { texte: bravo } : { texte: d.texte || "Ça n'a pas marché, réessaie dans un moment.", erreur: true };
    if (d.ok && action === "valorant-demander") { riotTape = ""; accordCoche = false; }
    rendreMoi(true);
    $("va-message")?.focus({ preventScroll: true });
    if (d.ok && action === "valorant-retirer") rafraichir();
  }

  let enPauseAvant = false;
  function rendre() {
    // le bot est de retour : on redemande « ton compte » tout de suite
    if (enPauseAvant && !enPause()) { panne = false; dernier = 0; }
    enPauseAvant = enPause();
    // (avant la première nouvelle du bot, les grandes cartes gardent leur place, vides)
    if (donnees()) { rendreUne(); rendrePodium(); rendreFil(); }
    rendreRegles();
    rendreMoi();
    for (const t of partie.querySelectorAll("time[data-fin]")) t.textContent = ilYa(Number(t.dataset.fin));
    if (vue && !document.hidden && Date.now() - dernier > REVOIR_MS) demanderMoi();
  }
  function voir(oui) {
    vue = oui;
    if (oui) rendre();
  }

  rendre();
  // arrivé droit sur « ton compte » (le retour de Discord) : les cartes du dessus viennent de prendre leur place, on y revient,
  // sauf si le visiteur a déjà bougé
  const cible = location.hash.length > 1 ? $(decodeURIComponent(location.hash.slice(1))) : null;
  if (cible && cible !== partie && partie.contains(cible)) {
    const c = new AbortController();
    for (const e of ["wheel", "touchstart", "pointerdown", "keydown"]) addEventListener(e, () => c.abort(), { passive: true, signal: c.signal });
    const revenir = () => { if (!c.signal.aborted) cible.scrollIntoView({ block: "start", behavior: "instant" }); };
    requestAnimationFrame(revenir);
    setTimeout(() => { revenir(); c.abort(); }, 700);
  }
  return { rendre, voir };
}
