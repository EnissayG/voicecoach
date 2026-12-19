// Intro façon jeu vidéo : la mascotte entre vite, ralentit au centre, repart vite, devant un fond qui défile.
// Une fois par visite (onglet). Un clic ou une touche la passe. Jamais si les animations sont réduites.
(() => {
  const CLE = "coach-voix-intro-v1";
  if (matchMedia("(prefers-reduced-motion: reduce)").matches || document.hidden) return;
  try { if (sessionStorage.getItem(CLE)) return; sessionStorage.setItem(CLE, "1"); } catch (e) { return; }

  const el = document.createElement("div");
  el.className = "intro";
  el.setAttribute("aria-hidden", "true");
  const mots = "<span>COACH VOIX</span>".repeat(8);
  el.innerHTML = `<div class="i-fond"></div><div class="i-bande"><div>${mots}</div></div><div class="i-bande b2"><div>${mots}</div></div><div class="i-vitesse"></div><img src="img/mascotte.webp" alt="">`;
  document.body.append(el);

  const fin = () => { el.remove(); removeEventListener("keydown", fin); clearTimeout(garde); };
  // Si l'image tarde ou si l'animation ne se termine pas, l'app s'affiche quand même.
  let garde = setTimeout(fin, 1500);
  el.addEventListener("click", fin);
  addEventListener("keydown", fin);
  el.addEventListener("animationend", (e) => { if (e.target === el) fin(); });
  el.querySelector("img").decode().then(() => {
    if (!el.isConnected) return;
    clearTimeout(garde);
    garde = setTimeout(fin, 3000);
    el.classList.add("go");
  }, fin);
})();
