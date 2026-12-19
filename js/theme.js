// Mode clair ou sombre. Chargé dans <head> pour éviter un éclair de la mauvaise couleur à l'ouverture.
// Suit le réglage de l'appareil tant qu'aucun choix n'a été fait avec le bouton.
(() => {
  const CLE = "coach-voix-theme-v1", racine = document.documentElement, systeme = matchMedia("(prefers-color-scheme: dark)");
  let choix = null;
  try { choix = localStorage.getItem(CLE); } catch (e) {}
  if (choix !== "light" && choix !== "dark") choix = racine.dataset.theme || null;
  const sombre = () => racine.dataset.theme === "dark";
  function appliquer(t) {
    racine.dataset.theme = t;
    const b = document.getElementById("theme");
    if (b) b.setAttribute("aria-checked", String(t === "dark"));
  }
  appliquer(choix || (systeme.matches ? "dark" : "light"));
  systeme.addEventListener("change", () => { if (!choix) appliquer(systeme.matches ? "dark" : "light"); });
  addEventListener("storage", (e) => { if (e.key === CLE && e.newValue) appliquer(choix = e.newValue); }); // autre onglet

  document.addEventListener("DOMContentLoaded", () => {
    const b = document.getElementById("theme");
    appliquer(racine.dataset.theme);
    b.addEventListener("click", () => {
      choix = sombre() ? "light" : "dark";
      try { localStorage.setItem(CLE, choix); } catch (e) {}
      // Le nouveau mode s'ouvre en cercle depuis le bouton. Sans effet pendant un enregistrement ou si les animations sont réduites.
      if (!document.startViewTransition || matchMedia("(prefers-reduced-motion: reduce)").matches || document.querySelector("button.on")) return appliquer(choix);
      const r = b.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2;
      const rayon = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
      document.startViewTransition(() => appliquer(choix)).ready.then(() => racine.animate(
        { clipPath: [`circle(0 at ${x}px ${y}px)`, `circle(${rayon}px at ${x}px ${y}px)`] },
        { duration: 520, easing: "cubic-bezier(.4,0,.2,1)", pseudoElement: "::view-transition-new(root)" })).catch(() => {});
    });
  });
})();
