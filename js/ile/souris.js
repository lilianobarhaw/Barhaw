// LA SOURIS : pendant la bataille, elle est tenue dans le jeu. Elle ne peut plus filer sur un autre écran, ni cliquer à côté.
// Un réglage la laisse libre ; un autre met le jeu en plein écran. Échap rend toujours la souris.
export function creerSouris(toile, { garde, enJeu, change, refuse }) {
  let libre = false, impossible = false, essais = 0, attente = 0;
  const S = {
    get prise() { return document.pointerLockElement === toile; }, get libre() { return libre; }, get impossible() { return impossible; },
    get voulue() { return garde.lire("souris", "tenue") !== "libre"; }, get plein() { return garde.lire("ecran", "fenetre") === "plein"; },
    // à appeler sur un clic : le navigateur ne donne la souris qu'à ce moment-là
    prendre() { clearTimeout(attente); essais = 0; demander(); if (S.plein) S.agrandir(); },
    rendre() { clearTimeout(attente); document.exitPointerLock?.(); },
    agrandir() { if (document.fullscreenElement || !document.documentElement.requestFullscreen) return; document.documentElement.requestFullscreen({ navigationUI: "hide" }).then(() => navigator.keyboard?.lock?.(["Escape"])).catch(() => {}); /* ainsi Échap ouvre la pause au lieu de quitter le plein écran */ },
    reduire() { navigator.keyboard?.unlock?.(); if (document.fullscreenElement) document.exitFullscreen?.().catch(() => {}); },
  };
  async function demander() {
    libre = !S.voulue; if (libre || S.prise) return; if (!toile.requestPointerLock) return rate({ name: "NotSupportedError" });
    // d'abord les mouvements bruts de la souris, sans l'accélération du système ; sinon, tels quels
    try { await toile.requestPointerLock({ unadjustedMovement: true }); } catch { try { await toile.requestPointerLock(); } catch (e) { rate(e); } }
  }
  function rate(e) {
    if (S.prise) return; if (e?.name === "WrongDocumentError" || e?.name === "NotSupportedError") { libre = impossible = true; return refuse(); } // cette fenêtre-là ne sait pas tenir une souris : on joue quand même
    // juste après Échap, le navigateur refuse pendant une seconde : on redemande
    if (++essais < 9 && enJeu()) attente = setTimeout(demander, 200); else change(false);
  }
  document.addEventListener("pointerlockchange", () => { if (S.prise) { libre = false; essais = 0; } change(S.prise); });
  return S;
}
