// TON PIRATE : celui que tu as créé sur le site (/site#pirate). S'il est gardé sur ton compte Discord, on le retrouve sur n'importe quel
// appareil ; si tu viens de le changer ici sans le garder, c'est celui d'ici qui joue.
import { decoder } from "../pirate-code.js";

const lire = (c) => { try { return localStorage.getItem(c) || ""; } catch { return ""; } }, BROUILLON = "barhaw-pirate-brouillon", GARDE = "barhaw-pirate-garde";
const moi = { code: lire(BROUILLON), nom: "" };
const dechiffrer = (c) => { try { return decoder(c || "") || null; } catch { return null; } };
export const monCode = () => (dechiffrer(moi.code) ? moi.code : ""), monPirate = () => dechiffrer(moi.code), monNom = () => moi.nom;
export async function chargerMonPirate() {
  try {
    const m = await (await fetch("/api/moi", { headers: { Accept: "application/json" }, cache: "no-store" })).json(); if (!m?.connecte) return moi; moi.nom = String(m.nom || "").replace(/\s+/g, " ").trim().slice(0, 16);
    const d = await (await fetch("/api/chopper", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "pirate" }) })).json(), garde = d?.pirate?.code || "", ici = lire(BROUILLON);
    if (dechiffrer(garde) && (!dechiffrer(ici) || ici === lire(GARDE))) moi.code = garde; // rien de plus récent sur cet appareil
  } catch { /* sans réseau ou sans compte : le pirate de cet appareil, ou un pirate au hasard */ }
  return moi;
}
