// CE QUE TOUTES LES PAGES ONT EN COMMUN : fabriquer un morceau de page, lire les données du site, savoir qui est connecté, tenir la barre du haut.
if (!Array.prototype.at) Object.defineProperty(Array.prototype, "at", { value: function (n) { n = Math.trunc(n) || 0; return this[n < 0 ? this.length + n : n]; }, writable: true, configurable: true }); // les vieux iPhone
export const $ = (id) => document.getElementById(id);
export function el(tag, attrs = {}, ...enfants) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v === null || v === undefined || v === false) continue;
    if (k === "class") e.className = v; else if (k === "text") e.textContent = francais(v); else if (k.startsWith("on")) e.addEventListener(k.slice(2), v); else e.setAttribute(k, v === true ? "" : String(v));
  }
  for (const c of enfants.flat(2)) if (c !== null && c !== undefined && c !== false) e.append(c instanceof Node ? c : document.createTextNode(francais(c)));
  return e;
}
export const vider = (e, ...enfants) => { e.replaceChildren(...enfants.flat(2).filter(Boolean)); return e; };
export const lienSur = (u) => (/^https:\/\/[^\s<>"]+$/i.test(String(u || "")) ? String(u) : "");
export const nombre = (n) => (Number(n) || 0).toLocaleString("fr-FR");
export const ms = (x) => (typeof x === "number" ? x : Date.parse(x));
export const externe = { target: "_blank", rel: "noopener" };
export const majuscule = (t) => (t ? t[0].toUpperCase() + t.slice(1) : "");
// les espaces du français : jamais un « ? » ou un « : » tout seul au début d'une ligne
export const francais = (t) => String(t).replace(/ ([:;!?»])/g, "\u00a0$1").replace(/« /g, "«\u00a0");
export const pluriel = (n, mot) => `${nombre(n)} ${mot}${n > 1 ? "s" : ""}`;
export const enMinutes = (s) => `${Math.max(1, Math.round((Number(s) || 0) / 60))} min`;
export function ilYa(t) {
  const m = Math.max(1, Math.round((Date.now() - ms(t)) / 60_000)); if (m < 60) return `il y a ${m} min`;
  const h = Math.round(m / 60); if (h < 24) return `il y a ${h} h`;
  const j = Math.round(h / 24); return j === 1 ? "hier" : `il y a ${j} jours`;
}
export function dureeCourte(t) {
  const s = Math.max(0, Math.floor((t - Date.now()) / 1000)), j = Math.floor(s / 86400), h = Math.floor((s % 86400) / 3600), m = Math.floor((s % 3600) / 60);
  return j ? `${j} j ${h} h` : h ? `${h} h ${String(m).padStart(2, "0")}` : `${Math.max(1, m)} min`;
}
// la remise à zéro des semaines : lundi à 0 h, heure de Paris
export function avantLundi() {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Paris", weekday: "short", hour: "numeric", minute: "numeric", hourCycle: "h23" }).formatToParts(new Date()).map((x) => [x.type, x.value]));
  const jour = Math.max(0, ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].indexOf(p.weekday)), reste = Math.max(1, (7 - jour) * 1440 - (Number(p.hour) * 60 + Number(p.minute)));
  const j = Math.floor(reste / 1440), h = Math.floor((reste % 1440) / 60);
  return j ? `fin dans ${j} j ${h} h` : `fin dans ${h} h ${String(reste % 60).padStart(2, "0")}`;
}

// ---------- les données publiques ----------
// D'abord celles de la page d'avant (gardées dans l'onglet) : la page est pleine tout de suite. Puis les fraîches, et encore chaque minute, tant qu'on la regarde.
const garder = (k, v) => { try { sessionStorage.setItem(k, JSON.stringify({ t: Date.now(), v })); } catch {} };
const garde = (k, duree) => { try { const g = JSON.parse(sessionStorage.getItem(k)); return g && Date.now() - g.t < duree ? g.v : null; } catch { return null; } };
export async function lire(u, options = {}) { try { const r = await fetch(u, { headers: { Accept: "application/json" }, ...options }); return r.ok ? await r.json() : null; } catch { return null; } }
export const site = { d: null, moi: null };
export function suivre(rendre, { rythme = () => 60_000, adresse = "/api/public", cle = "barhaw-public" } = {}) {
  let minuteur = 0, enRoute = false;
  const avant = garde(cle, 600_000); if (avant) { site.d = avant; rendre(avant); }
  async function prendre() {
    if (enRoute) return; enRoute = true; clearTimeout(minuteur);
    const d = await lire(adresse); enRoute = false;
    if (d && !d.horsLigne) { site.d = d; garder(cle, d); rendre(d); } else if (!site.d) { site.d = d || { horsLigne: true }; rendre(site.d); }
    minuteur = setTimeout(() => { if (!document.hidden) prendre(); }, rythme(site.d));
  }
  document.addEventListener("visibilitychange", () => { if (!document.hidden) prendre(); });
  prendre(); return prendre;
}

// ---------- le compte ----------
const suites = new Set();
export async function quiSuisJe(rendre) {
  connexionRatee();
  if (rendre) suites.add(rendre);
  const avant = garde("barhaw-moi", 900_000); if (avant && !site.moi) { site.moi = avant; barreCompte(); rendre?.(avant); }
  const m = (await lire("/api/moi", { cache: "no-store" })) || site.moi || { connecte: false };
  site.moi = m; garder("barhaw-moi", m); barreCompte(); for (const f of suites) f(m); return m;
}
export function poserCompte(m) { site.moi = m; barreCompte(); }
function barreCompte() {
  const z = $("moi"), m = site.moi; if (!z || z.dataset.qui === (m?.connecte ? m.nom : "")) return;
  if (!m?.connecte) return;
  z.replaceWith(el("details", { class: "compte-boite", id: "moi", "data-qui": m.nom },
    el("summary", { class: "compte" }, el("img", { src: lienSur(m.avatar) || "/img/favicon-32.png", alt: "", width: 32, height: 32 }), el("span", { class: "compte-nom", text: m.nom }), el("span", { class: "lu", text: "Ton compte" })),
    el("div", { class: "compte-liste" }, el("a", { href: "/pirate", text: "Mon pirate" }), el("a", { href: "/faille#moi-faille", text: "Mon compte LoL" }), el("a", { href: "/spike#moi-spike", text: "Mon compte VALORANT" }), el("a", { href: "/api/auth/logout", text: "Me déconnecter" }))));
}
// revenu de Discord sans être connecté : on le dit, une fois
function connexionRatee() {
  const u = new URL(location.href); if (u.searchParams.get("connexion") !== "erreur") return; u.searchParams.delete("connexion"); history.replaceState(history.state, "", u.pathname + u.search + u.hash);
  const m = el("p", { class: "rate", role: "alert" }, "La connexion avec Discord n’a pas marché. Réessaie dans un moment. ", el("button", { type: "button", onclick: () => m.remove(), text: "Fermer" })); document.body.append(m);
}
// une demande du membre connecté au bot : toujours une réponse, jamais d'exception
export async function agir(action, extra = {}) {
  try {
    const r = await fetch("/api/chopper", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action, ...extra }) });
    const d = await r.json().catch(() => ({ erreur: "illisible", texte: "Réponse illisible, réessaie." }));
    if (r.status === 401) { site.moi = { connecte: false }; try { sessionStorage.removeItem("barhaw-moi"); } catch {} for (const f of suites) f(site.moi); }
    return d;
  } catch { return { erreur: "reseau", texte: "Impossible de joindre le bot. Vérifie ta connexion." }; }
}

// ---------- la barre du haut ----------
// sur téléphone, les onglets défilent : l'onglet ouvert, visible tout de suite
export function montrerOnglet(nav) { const a = nav?.querySelector('[aria-current="page"]'); if (a && nav.scrollWidth > nav.clientWidth) nav.scrollLeft = a.offsetLeft - nav.offsetLeft - 18; }
export function barre() {
  montrerOnglet(document.querySelector(".sous-pages"));
  const b = $("menu-bouton"), html = document.documentElement, fermer = () => { html.classList.remove("menu-ouvert"); b?.setAttribute("aria-expanded", "false"); if (b) b.textContent = "Menu"; };
  b?.addEventListener("click", () => { const o = html.classList.toggle("menu-ouvert"); b.setAttribute("aria-expanded", String(o)); b.textContent = o ? "Fermer" : "Menu"; });
  addEventListener("keydown", (e) => { if (e.key !== "Escape") return; if (html.classList.contains("menu-ouvert")) { fermer(); b.focus(); } const c = document.querySelector(".compte-boite[open]"); if (c) { c.open = false; c.querySelector("summary").focus(); } });
  document.addEventListener("click", (e) => { const c = document.querySelector(".compte-boite[open]"); if (c && !c.contains(e.target)) c.open = false; });
  addEventListener("pageshow", fermer); matchMedia("(min-width: 900px)").addEventListener?.("change", fermer);
}

// la page « Pas de connexion » (sw.js) : préparée tranquillement, une fois la page affichée
if ("serviceWorker" in navigator && location.protocol === "https:") addEventListener("load", () => setTimeout(() => navigator.serviceWorker.register("/sw.js", { scope: "/" }).catch(() => {}), 3000));
