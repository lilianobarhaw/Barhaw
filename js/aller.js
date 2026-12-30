// ALLER CHERCHER UN FICHIER : si la connexion hésite, on redemande deux fois avant d'abandonner. L'erreur dit alors « reseau : true » :
// la page peut répondre « vérifie ta connexion » au lieu d'accuser l'ordinateur.
export async function aller(adresse, options) {
  for (let essai = 0; ; essai++) {
    try {
      const r = await fetch(adresse, options);
      if (r.ok) return r;
      if (r.status < 500 || essai > 1) throw Object.assign(new Error(`${adresse} : ${r.status}`), { reseau: true });
    } catch (e) { if (e.reseau || essai > 1) throw Object.assign(e, { reseau: true }); }
    await new Promise((fini) => setTimeout(fini, 500 + 1300 * essai));
  }
}
