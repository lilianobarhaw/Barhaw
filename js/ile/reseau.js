// JOUER À PLUSIEURS : chacun fait bouger son pirate et calcule ses propres coups ; le serveur du bot ne fait que passer le mot
// (lib/ile.js dans le bot). Quinze fois par seconde, où sont mes pirates (quelques octets) ; et, quand ça arrive, un pouvoir lancé,
// un coup reçu, une chute, un fruit mangé. L'hôte du salon fait vivre les pirates de l'ordinateur et les requins.
import { borne } from "./outils.js";

export const ADRESSE = "wss://mer.95-170-26-39.sslip.io/ile";
const CLEFS = ["", "feu", "foudre", "tenebres", "glace", "seisme", "lumiere", "magma", "sable"], TAILLE = 17, CADENCE = 1000 / 15, REQUINS = ["rode", "chasse", "cercle", "attaque", "fuite"];
const PAS_M = 64; // les positions voyagent au 64e de mètre : assez fin, et la carte va jusqu'à 500 m
const ici = () => performance.timeOrigin + performance.now(), r2 = (v) => Math.round(v * 100) / 100, i8 = (v) => Math.round(borne(v, -127, 127));

export function creerReseau({ adresse = ADRESSE, ouvrir = (a) => { const w = new WebSocket(a); w.binaryType = "arraybuffer"; return w; }, sur = {} } = {}) {
  let ws = null, decal = 0, mesures = [], minuteur = null, jeu = null, t0 = 0, dernier = 0, envoi = 0, tas = [], coups = new Map(), nf = 0, ferme = false, etaitHote = false; const B = new DataView(new ArrayBuffer(2 + TAILLE * 12 + 40));
  const dire = (m) => { if (ws?.readyState === 1) ws.send(JSON.stringify(m)); }, pirate = (id) => jeu?.pirates.find((p) => p.id === id) || null;
  const R = {
    moi: 0, hote: 0, salon: "", gens: [], etat: "", get dedans() { return Boolean(R.salon); }, get estHote() { return R.moi > 0 && R.moi === R.hote; },
    heure: () => ici() + decal, tp: () => (R.heure() - t0) / 1000, get depart() { return t0; },
    // entrer : sans code, on ouvre un salon ; avec, on rejoint celui d'un pote
    entrer({ salon = "", nom = "", pirate: tete = "" } = {}) {
      R.quitter(true); ferme = false; const w = ws = ouvrir(adresse); const trop = setTimeout(() => { if (w.readyState !== 1) { ferme = true; w.close(); sur.coupe?.("absent"); } }, 9000);
      w.onopen = () => { clearTimeout(trop); dire({ t: "entrer", nom, pirate: tete, ...(salon ? { salon } : {}) }); const h = () => dire({ t: "h", c: ici() }); h(); setTimeout(h, 250); setTimeout(h, 600); minuteur = setInterval(h, 4000); };
      w.onmessage = (e) => { if (ws !== w) return; if (typeof e.data !== "string") return octets(new DataView(e.data)); let m; try { m = JSON.parse(e.data); } catch { return; } texte(m); };
      w.onclose = () => { clearTimeout(trop); if (ws !== w) return; clearInterval(minuteur); ws = null; const avant = R.salon; R.salon = ""; R.gens = []; if (!ferme) sur.coupe?.(avant ? "perdu" : "absent"); };
    },
    quitter(doux = false) { ferme = true; clearInterval(minuteur); const w = ws; ws = null; try { w?.close(); } catch { /* déjà fermé */ } R.salon = ""; R.gens = []; R.moi = R.hote = 0; R.etat = ""; tas = []; coups.clear(); if (!doux) sur.quitte?.(); },
    changer(nom, tete) { dire({ t: "moi", nom, pirate: tete }); },
    partir(talent, total) { dire({ t: "partir", talent, total }); }, fini() { if (R.estHote) dire({ t: "fini" }); }, absent(v) { if (R.salon) dire({ t: "absent", v }); }, sorti() { dire({ t: "sorti" }); },
    brancher(j) { jeu = j; },
    // ce que fait un de mes pirates
    lancer(l, q, v) { tas.push({ e: "l", i: l.id, q, k: CLEFS.indexOf(l.fruit || ""), p: [r2(l.x), r2(l.y), r2(l.z)], v: r2(l.vise), h: r2(l.haut), c: [r2(v.cible.x), r2(v.cible.y), r2(v.cible.z)], ...(v.qui ? { w: v.qui.id } : {}) }); },
    // un coup porté à un pirate qui bouge ailleurs : les petits coups rapprochés sont regroupés
    coup(c, n, par, { pousse = null, effet = null, raison = "", discret = false } = {}) { const k = `${c.id}|${par ? par.id : 0}|${raison}`; let x = coups.get(k); if (!x) coups.set(k, x = { e: "b", i: c.id, n: 0, p: par ? par.id : 0, r: raison, u: [0, 0, 0], f: null, d: 1, le: ici() }); x.n += n; if (pousse) { x.u[0] += pousse[0]; x.u[1] = Math.max(x.u[1], pousse[1]); x.u[2] += pousse[2]; } if (effet) x.f = { ...(x.f || {}), ...effet }; if (!discret) x.d = 0; },
    mort(c, par, raison) { tas.push({ e: "m", i: c.id, p: par ? par.id : 0, r: raison, c: [r2(c.x), r2(c.y), r2(c.z)], u: c.souffle ? c.souffle.map(r2) : 0 }); },
    fruit(p, f, laisse) { tas.push({ e: "f", i: p.id, f: f.id, ...(laisse ? { a: [laisse.id, laisse.k, r2(laisse.x), r2(laisse.y), r2(laisse.z)] } : {}) }); }, numero: () => `${R.moi}.${++nf}`,
    // à chaque image
    avancer() {
      const t = ici(); if (!jeu || R.etat !== "jeu" || ws?.readyState !== 1) return;
      for (const [k, x] of coups) if (t - x.le > 55 || !x.d) { coups.delete(k); const { le, ...m } = x; m.n = r2(m.n); m.u = m.u.some((v) => Math.abs(v) > 0.05) ? m.u.map(r2) : 0; if (!m.f) delete m.f; if (!m.d) delete m.d; tas.push(m); }
      if (tas.length && t - envoi > 45) { envoi = t; dire({ t: "e", l: tas.splice(0, 40) }); }
      if (t - dernier < CADENCE) return; dernier = t - Math.min(CADENCE, (t - dernier) % CADENCE); const li = jeu.pirates.filter((p) => p.vivant && jeu.autorite(p)).slice(0, 12); let o = 0; B.setUint8(o++, 1); B.setUint8(o++, li.length);
      for (const p of li) { B.setUint8(o, p.id); B.setInt16(o + 1, Math.round(borne(p.x, -500, 500) * PAS_M)); B.setInt16(o + 3, Math.round(borne(p.y, -500, 500) * PAS_M)); B.setInt16(o + 5, Math.round(borne(p.z, -500, 500) * PAS_M)); B.setInt8(o + 7, i8(p.vx * 3)); B.setInt8(o + 8, i8(p.vy * 3)); B.setInt8(o + 9, i8(p.vz * 3)); const a = ((p.vise / 6.283185307) % 1 + 1) % 1; B.setUint16(o + 10, Math.floor(a * 65535)); B.setInt8(o + 12, i8(p.haut * 80)); B.setUint8(o + 13, Math.max(1, Math.round(p.vie * 2))); B.setUint8(o + 14, CLEFS.indexOf(p.fruit || "")); B.setUint8(o + 15, (p.sol ? 1 : 0) | (p.plane ? 2 : 0) | (p.elan > 0 ? 4 : 0) | (p.barque ? 8 : 0) | (p.gele > 0 ? 16 : 0) | (p.brule > 0 ? 32 : 0) | (p.mange > 0 ? 64 : 0) | (p.invincible > 0 ? 128 : 0)); B.setUint8(o + 16, Math.round(p.ulti * 200)); o += TAILLE; }
      if (R.estHote) { const q = jeu.faune.requins; B.setUint8(o++, q.length); for (const s of q) { B.setInt16(o, Math.round(s.x * PAS_M)); B.setInt16(o + 2, Math.round(s.z * PAS_M)); B.setUint8(o + 4, Math.floor((((s.cap / 6.283185307) % 1) + 1) % 1 * 255)); B.setUint8(o + 5, REQUINS.indexOf(s.etat) | (Math.round(s.gueule * 15) << 4)); o += 6; } }
      ws.send(new Uint8Array(B.buffer, 0, o));
    },
  };
  function octets(d) {
    if (!jeu || R.etat !== "jeu" || d.byteLength < 3 || d.getUint8(1) !== 1) return; const n = d.getUint8(2), le = performance.now(); let o = 3; if (d.byteLength < o + n * TAILLE) return;
    for (let i = 0; i < n; i++, o += TAILLE) { const p = pirate(d.getUint8(o)); if (!p || jeu.autorite(p) || !p.vivant) continue; const f = d.getUint8(o + 15), r = p.recu ||= {}; Object.assign(r, { le, x: d.getInt16(o + 1) / PAS_M, y: d.getInt16(o + 3) / PAS_M, z: d.getInt16(o + 5) / PAS_M, vx: d.getInt8(o + 7) / 3, vy: d.getInt8(o + 8) / 3, vz: d.getInt8(o + 9) / 3, vise: d.getUint16(o + 10) / 65535 * 6.283185307, haut: d.getInt8(o + 12) / 80, sol: Boolean(f & 1), plane: Boolean(f & 2), elan: Boolean(f & 4), gele: Boolean(f & 16), barque: Boolean(f & 8) }); p.vie = d.getUint8(o + 13) / 2; p.fruit = CLEFS[d.getUint8(o + 14)] || null; p.ulti = d.getUint8(o + 16) / 200; p.largue = r.barque && jeu.tp < 60; if (r.gele && p.gele <= 0) { p.gele = 0.3; jeu.geler(p); } p.gele = r.gele ? 0.3 : 0; p.brule = f & 32 ? 0.3 : 0; if (f & 64 && p.mange <= 0) p.mange = 0.15; p.invincible = f & 128 ? 0.2 : 0; }
    if (o < d.byteLength && !R.estHote) { const q = jeu.faune.requins, k = d.getUint8(o++); for (let i = 0; i < k && o + 6 <= d.byteLength; i++, o += 6) if (q[i]) { const b = d.getUint8(o + 5); q[i].recu = { x: d.getInt16(o) / PAS_M, z: d.getInt16(o + 2) / PAS_M, cap: d.getUint8(o + 4) / 255 * 6.283185307, etat: REQUINS[b & 15] || "rode", gueule: (b >> 4) / 15 }; } }
  }
  function evenement(x) {
    if (!x || typeof x !== "object") return; const p = pirate(x.i); if (!p) return;
    if (x.e === "l") { if (jeu.autorite(p) || !p.vivant || !Array.isArray(x.c) || !Array.isArray(x.p)) return; p.fruit = CLEFS[x.k] || null; if (Math.hypot(p.x - x.p[0], p.y - x.p[1], p.z - x.p[2]) > 1.2) { [p.x, p.y, p.z] = x.p; } p.vise = Number(x.v) || 0; p.haut = Number(x.h) || 0; jeu.recevoirPouvoir(p, x.q | 0, { x: +x.c[0] || 0, y: +x.c[1] || 0, z: +x.c[2] || 0 }, pirate(x.w)); }
    else if (x.e === "b") { if (!jeu.autorite(p) || !p.vivant) return; jeu.combat.blesser(p, borne(Number(x.n) || 0, 0, 160), pirate(x.p), { pousse: Array.isArray(x.u) ? x.u.map((v) => borne(Number(v) || 0, -40, 40)) : null, raison: String(x.r || ""), discret: Boolean(x.d), effet: x.f && typeof x.f === "object" ? Object.fromEntries(["brule", "gele", "lent", "aveugle", "etourdi"].filter((k) => x.f[k] > 0).map((k) => [k, borne(Number(x.f[k]) || 0, 0, 4)])) : null, recu: true }); if (x.f?.gele && p.vivant && !p.glaceT) { p.glaceT = true; setTimeout(() => { p.glaceT = false; }, 900); jeu.geler(p); } }
    else if (x.e === "m") { if (jeu.autorite(p) || !p.vivant) return; if (Array.isArray(x.c)) [p.x, p.y, p.z] = x.c.map(Number); if (Array.isArray(x.u)) { p.souffle = x.u.map(Number); p.blesseT = jeu.t; p.vx += p.souffle[0]; p.vy += p.souffle[1]; p.vz += p.souffle[2]; } jeu.combat.tuer(p, pirate(x.p), String(x.r || ""), true); }
    else if (x.e === "f") { const f = jeu.fruits.find((q) => q.id === x.f); if (f) jeu.objets.donner(p, f, x.a || null, true); }
  }
  function texte(m) {
    if (m.t === "h") { const t = ici(), aller = t - m.c; if (aller < 0 || aller > 4000) return; mesures.push([aller, m.h + aller / 2 - t]); if (mesures.length > 9) mesures.shift(); decal = [...mesures].sort((a, b) => a[0] - b[0])[0][1]; return; }
    if (m.t === "salon" || m.t === "gens") { const avant = R.etat; if (m.t === "salon") { R.moi = m.moi; if (!mesures.length) decal = m.h - ici(); } Object.assign(R, { salon: m.salon, hote: m.hote, gens: m.gens || [], etat: m.etat }); if (R.estHote !== etaitHote) { etaitHote = R.estHote; } sur.gens?.(R, m.t === "salon", avant !== R.etat); return; }
    if (m.t === "non") { ferme = true; const w = ws; ws = null; try { w?.close(); } catch { /* tant pis */ } sur.refus?.(m.pourquoi); return; }
    if (m.t === "partir") { decal = mesures.length ? decal : m.h - ici(); t0 = m.t0; R.etat = "jeu"; R.hote = m.hote; tas = []; coups.clear(); sur.partir?.(m); return; }
    if (m.t === "parti") { sur.parti?.(m.n); if (jeu && R.etat === "jeu") jeu.partiEnMer?.(m.n); return; }
    if (m.t === "e" && jeu && R.etat === "jeu" && Array.isArray(m.l)) for (const x of m.l) { try { evenement(x); } catch (e) { console.warn("île :", e.message); } }
  }
  return R;
}
