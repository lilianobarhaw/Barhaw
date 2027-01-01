// Où revenir après la connexion avec Discord (?retour=… de login.js, lu par callback.js) : les pages du site, et l'endroit de la page.
export const RETOURS = {
  accueil: "", discord: "discord", chopper: "chopper", live: "live#fideles", faille: "faille#moi-faille", spike: "spike#moi-spike", valorant: "spike#moi-spike",
  grandline: "grandline", guerre: "guerre", creatures: "creatures", fruits: "fruits", boss: "boss", chasse: "chasse", pirate: "pirate", jeux: "jeux", programme: "programme", "barhaw-show": "barhaw-show", bahriot: "bahriot", tournoi: "tournoi",
  manga: "manga", duel: "duel", devine: "devine", opening: "opening", bourse: "bourse", clips: "clips", "jeu-live": "jeu-live",
};
export const estRetour = (p) => Object.hasOwn(RETOURS, String(p || ""));
