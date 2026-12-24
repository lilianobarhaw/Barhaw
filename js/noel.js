// NOËL 2026 : le cadeau du père Barhaw, sur la mer du site. Un paquet flotte devant l'enseigne (js/monde-neige.js) : on le touche
// (ou on clique « Ouvrir ton cadeau »), le couvercle saute, et l'étiquette dit ce qu'il y avait dedans. Le bot décide du
// contenu et n'en donne qu'un par membre (lib/noel.js du bot) ; sans 3D, l'étiquette s'ouvre tout de suite.
const $ = (id) => document.getElementById(id);
function el(nom, attrs = {}, ...enfants) {
  const n = document.createElement(nom);
  for (const [k, v] of Object.entries(attrs)) { if (v === null || v === undefined || v === false) continue; if (k === "class") n.className = v; else if (k === "text") n.textContent = v; else if (k === "html") n.innerHTML = v; else if (k.startsWith("on")) n.addEventListener(k.slice(2), v); else n.setAttribute(k, v === true ? "" : v); }
  for (const e of enfants.flat()) if (e !== null && e !== undefined && e !== false) n.append(e);
  return n;
}
const nombre = (n) => Number(n || 0).toLocaleString("fr-FR");
// le nœud du paquet, posé en haut de l'étiquette
const NOEUD = `<svg viewBox="0 0 240 96" aria-hidden="true" focusable="false"><path fill="#c98a1c" d="M112 44C96 58 74 80 52 92l26 2 12 2c10-12 22-28 30-44zM128 44c16 14 38 36 60 48l-26 2-12 2c-10-12-22-28-30-44z"/><path fill="#ffc24a" d="M118 42C96 16 52-6 28 8 6 21 16 58 46 62c28 3 56-8 72-20z"/><path fill="#ffc24a" d="M122 42c22-26 66-48 90-34 22 13 12 50-18 54-28 3-56-8-72-20z"/><path fill="#c98a1c" d="M112 41C92 28 60 16 44 24c-13 7-8 24 8 27 20 3 44-3 60-10zM128 41c20-13 52-25 68-17 13 7 8 24-8 27-20 3-44-3-60-10z"/><rect x="104" y="26" width="32" height="32" rx="11" fill="#ffd77e"/><path fill="#e2a32c" d="M108 50c8 5 16 5 24 0v3c0 3-5 5-12 5s-12-2-12-5z"/></svg>`;

export function creerNoel({ donnees, compte, agir, monde, jouerSon = () => {}, reduit, enMer = () => false }) {
  const bouton = $("cadeau-ouvre"), CLE = "barhaw-noel-2026";
  let cadeau = null, demande = false, occupe = false, fenetre = null;
  const garde = () => { try { return localStorage.getItem(CLE) === "ouvert"; } catch { return false; } };
  const noter = () => { try { localStorage.setItem(CLE, "ouvert"); } catch { /* sans stockage : le bot s'en souvient */ } };
  const la = () => Boolean(donnees()?.noel);

  function maj() {
    if (!bouton) return;
    const connecte = Boolean(compte()?.connecte), deja = Boolean(cadeau) || (connecte && garde());
    bouton.hidden = !la();
    bouton.textContent = deja ? "Revoir ton cadeau" : "Ouvrir ton cadeau";
    bouton.classList.toggle("deja", deja);
    if (!la()) { monde()?.cacherCadeau(); return; }
    // un seul passage par le bot à l'arrivée, et seulement pour qui est connecté : l'a-t-il déjà ouvert (sur le Discord, par exemple) ?
    if (connecte && !demande && !deja) { demande = true; agir("cadeau").then((r) => { if (r?.cadeau) { cadeau = r.cadeau; noter(); maj(); } }); }
    if (deja) monde()?.cacherCadeau(); else monde()?.poserCadeau();
  }

  // ---------- l'étiquette ----------
  function montrer(...contenu) {
    if (!fenetre) {
      fenetre = el("dialog", { class: "cadeau", "aria-labelledby": "cadeau-titre" });
      fenetre.addEventListener("click", (e) => { if (e.target === fenetre) fenetre.close(); }); // à côté de l'étiquette : on ferme
      document.body.append(fenetre);
    }
    fenetre.replaceChildren(el("div", { class: "cadeau-papier" }, el("div", { class: "cadeau-noeud", html: NOEUD }),
      el("div", { class: "cadeau-etiquette", tabindex: "-1", autofocus: true }, el("button", { class: "cadeau-fermer", type: "button", "aria-label": "Fermer", onclick: () => fenetre.close() }, "×"), ...contenu)));
    if (!fenetre.open) fenetre.showModal();
    fenetre.scrollTop = 0;
  }
  const titre = (t) => el("h2", { id: "cadeau-titre", class: "cadeau-titre", text: t });
  function dire(t, texte, ...suite) { montrer(titre(t), el("p", { class: "cadeau-dit", text: texte }), ...suite); }
  function deballer(g) {
    const ligne = (gros, texte) => el("li", {}, el("strong", { text: gros }), ` ${texte}`);
    montrer(
      el("img", { class: "cadeau-image", src: "/img/noel/bonnet.webp", alt: "Le père Barhaw et son bonnet de Noël", width: "420", height: "496" }),
      titre(g.nom), el("p", { class: "cadeau-dit", text: g.dit }),
      el("ul", { class: "cadeau-dedans" },
        ligne("Le bonnet de Noël", "pour ton pirate, à toi pour toujours"),
        g.milles ? ligne(`${nombre(g.milles)} milles`, "pour ton navire") : null,
        g.berrys ? ligne(`${nombre(g.berrys)} ฿`, "sur ta prime") : null),
      el("div", { class: "cadeau-boutons" },
        el("a", { class: "btn btn-plein", href: "#pirate", onclick: () => { try { sessionStorage.setItem("barhaw-bonnet", "1"); } catch { /* il le choisira lui-même */ } dispatchEvent(new Event("barhaw-bonnet")); fenetre.close(); }, text: "Mettre le bonnet" }),
        el("button", { class: "btn btn-contour", type: "button", onclick: () => fenetre.close(), text: "Fermer" })));
  }

  // ---------- ouvrir ----------
  async function ouvrir() {
    if (occupe || !la()) return;
    if (!compte()?.connecte) {
      dire("Y'a un cadeau pour toi", "Le père Barhaw veut juste savoir à qui il le donne. Connecte-toi avec Discord, puis reviens l'ouvrir. Un par membre, jusqu'à dimanche minuit.",
        el("div", { class: "cadeau-boutons" }, el("a", { class: "btn btn-plein", href: "/api/auth/login", text: "Se connecter avec Discord" })));
      return;
    }
    if (cadeau) { deballer(cadeau); return; }
    occupe = true; bouton.disabled = true;
    const r = await agir("cadeau-ouvrir");
    occupe = false; bouton.disabled = false;
    if (!r?.cadeau) {
      const texte = r?.texte || (r?.erreur && r.erreur.length > 14 ? r.erreur : "Le père Barhaw ne répond pas. Réessaie dans une minute.");
      dire(r?.erreur === "pas-membre" ? "C'est pour les membres" : "Pas tout de suite", texte);
      return;
    }
    cadeau = r.cadeau; noter();
    // en 3D, on le regarde s'ouvrir ; sinon (ou s'il l'avait déjà ouvert ailleurs), l'étiquette tout de suite
    const spectacle = !r.deja && enMer() && !reduit.matches && monde()?.ouvrirCadeau();
    if (spectacle) { jouerSon("pop"); jouerSon("br-feux", { volume: 0.45, retard: 1.3 }); }
    setTimeout(() => { deballer(cadeau); maj(); }, spectacle ? 2100 : 0);
  }
  bouton?.addEventListener("click", ouvrir);
  return { maj, ouvrir };
}
