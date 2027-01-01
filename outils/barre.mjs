// Écrit la même barre du haut dans toutes les pages (entre <!-- barre --> et <!-- /barre -->). À relancer quand on change un lieu :  node outils/barre.mjs
import { readFileSync, writeFileSync } from "node:fs";
const LIEUX = [["discord", "Discord"], ["faille", "La Faille"], ["spike", "Le Spike"], ["ile", "L’Île"], ["grandline", "GRAND LINE"], ["manga", "Manga"], ["live", "Live"]];
// page : [le lieu où elle se range, où revenir après la connexion]
const PAGES = { faille: ["faille", "faille"], spike: ["spike", "spike"], manga: ["manga", "manga"], duel: ["manga", "duel"], devine: ["manga", "devine"], opening: ["manga", "opening"], bourse: ["manga", "bourse"], site: ["", "grandline"], discord: ["discord", "discord"], live: ["live", "live"], "jeu-live": ["live", "jeu-live"], spotify: ["live", "jeu-live"], clips: ["live", "clips"], mentions: ["", "accueil"] };
// les pages d'un même lieu, en onglets dans son en-tête (entre <!-- onglets:lieu --> et <!-- /onglets -->)
const ONGLETS = { manga: ["Le coin manga", [["manga", "Actus"], ["duel", "Duel du jour"], ["devine", "Devine le perso"], ["opening", "Duel d’opening"], ["bourse", "La Bourse"]]], discord: ["Le Discord", [["discord", "Le serveur"], ["chopper", "Chopper"]]], live: ["Le live", [["live", "La chaîne"], ["programme", "Le programme"], ["barhaw-show", "Barhaw Show"], ["bahriot", "Semaine Bahriot"], ["jeu-live", "Jeux pour streameurs"]]] };
for (const [page, [lieu, retour]] of Object.entries(PAGES)) {
  const f = new URL(`../${page}.html`, import.meta.url), h = readFileSync(f, "utf8");
  const liens = LIEUX.map(([id, nom]) => `<a href="/${id}"${id === lieu ? ` aria-current="${page === id ? "page" : "true"}"` : ""}><img src="/img/cases/${id}-p.webp" alt="" width="640" height="200" loading="lazy">${nom}</a>`).join("\n    ");
  const barre = `<!-- barre -->
<header class="barre">
  <a class="marque" href="/">Barhaw</a>
  <nav class="lieux" id="lieux" aria-label="Le site">
    ${liens}
  </nav>
  <a class="compte" id="moi" href="/api/auth/login?retour=${retour}">Se connecter</a>
  <button class="menu-bouton" id="menu-bouton" type="button" aria-controls="lieux" aria-expanded="false">Menu</button>
</header>
<!-- /barre -->`;
  const avecOnglets = h.replace(/<!-- onglets:(\w+) -->[\s\S]*?<!-- \/onglets -->/, (_, l) => `<!-- onglets:${l} --><nav class="sous-pages" aria-label="${ONGLETS[l][0]}">${ONGLETS[l][1].map(([id, nom]) => `<a href="/${id}"${id === page ? ' aria-current="page"' : ""}>${nom}</a>`).join("")}</nav><!-- /onglets -->`);
  const n = avecOnglets.replace(/<!-- barre -->[\s\S]*?<!-- \/barre -->/, barre); if (!/<!-- barre -->/.test(h)) throw new Error(`${page}.html : pas de place pour la barre`);
  if (n !== h) { writeFileSync(f, n); console.log(page, "à jour"); }
}
