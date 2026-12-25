// Petits sons de l'interface, fabriqués avec Web Audio : aucun fichier à charger.
// Jamais pendant un enregistrement (le micro les entendrait). Désactivables avec le bouton de la barre.
const Sons = (() => {
  const CLE = "coach-voix-sons-v1";
  let actif = true, ctx = null;
  try { actif = localStorage.getItem(CLE) !== "off"; } catch (e) {}

  const contexte = () => {
    if (!ctx) { const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return null; ctx = new AC(); }
    if (ctx.state === "suspended") ctx.resume().catch(() => {});
    return ctx;
  };
  const enregistre = () => !!document.querySelector("button.p-rec.on, .prise button.on");

  // Une note douce : attaque courte, descente progressive.
  function note(c, freq, debut, duree, vol = 0.12, type = "sine") {
    const o = c.createOscillator(), g = c.createGain(), t = c.currentTime + debut;
    o.type = type; o.frequency.setValueAtTime(freq, t);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, t + duree);
    o.connect(g).connect(c.destination);
    o.start(t); o.stop(t + duree + 0.05);
  }
  const DO = 523.25, MI = 659.25, SOL = 783.99, DO2 = 1046.5, LA = 440, RE = 587.33;
  const SONS = {
    clic: (c) => note(c, 880, 0, 0.09, 0.06),
    fin: (c) => { note(c, 660, 0, 0.12, 0.08); note(c, 494, 0.07, 0.16, 0.07); },        // prise terminée
    reussi: (c) => [DO, MI, SOL, DO2].forEach((f, k) => note(c, f, k * 0.075, 0.28, 0.1)), // petit arpège qui monte
    presque: (c) => { note(c, LA, 0, 0.2, 0.08); note(c, RE, 0.11, 0.26, 0.08); },
    encore: (c) => { note(c, 392, 0, 0.18, 0.07); note(c, 330, 0.12, 0.26, 0.06); },
    bravo: (c) => { [DO, MI, SOL, DO2].forEach((f, k) => note(c, f, k * 0.09, 0.35, 0.1)); note(c, DO2 * 1.25, 0.4, 0.6, 0.09); note(c, SOL * 1.5, 0.4, 0.6, 0.06); },
    bulle: (c) => { const o = c.createOscillator(), g = c.createGain(), t = c.currentTime; o.frequency.setValueAtTime(380, t); o.frequency.exponentialRampToValueAtTime(900, t + 0.09); g.gain.setValueAtTime(0.09, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.12); o.connect(g).connect(c.destination); o.start(t); o.stop(t + 0.14); },
    page: (c) => note(c, 740, 0, 0.07, 0.035),
  };

  function jouer(nom) {
    if (!actif || matchMedia("(prefers-reduced-motion: reduce)").matches && nom === "page") return;
    if (enregistre() && nom !== "fin") return;
    const c = contexte(), f = SONS[nom];
    if (c && f) try { f(c); } catch (e) {}
  }
  const regler = (v) => {
    actif = v;
    try { localStorage.setItem(CLE, v ? "on" : "off"); } catch (e) {}
    const b = document.getElementById("sons");
    if (b) { b.setAttribute("aria-checked", String(v)); b.title = v ? "Sons activés" : "Sons coupés"; }
    if (v) jouer("clic");
  };
  addEventListener("DOMContentLoaded", () => {
    const b = document.getElementById("sons");
    if (!b) return;
    b.setAttribute("aria-checked", String(actif)); b.title = actif ? "Sons activés" : "Sons coupés";
    b.addEventListener("click", () => regler(!actif));
  });
  addEventListener("storage", (e) => { if (e.key === CLE) actif = e.newValue !== "off"; });
  // Un son discret quand on change de page.
  document.addEventListener("cv:page", () => jouer("page"));
  return { jouer, regler, actif: () => actif };
})();
