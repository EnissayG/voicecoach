// Transitions façon jeu vidéo : la mascotte entre vite, ralentit au centre, repart vite, devant un fond qui défile.
// - À l'arrivée : une fois par visite (onglet).
// - Rideau.jouer(mot, changer) : couvre l'écran, change la page derrière, puis la découvre.
// Un clic ou une touche passe la transition. Jamais si les animations sont réduites.
const Rideau = (() => {
  const CLE = "coach-voix-intro-v1";
  const calme = () => matchMedia("(prefers-reduced-motion: reduce)").matches || document.hidden;
  let enCours = false;

  function creer(mot, classe, image = "mascotte") {
    const el = document.createElement("div");
    el.className = "intro " + classe;
    el.setAttribute("aria-hidden", "true");
    const mots = `<span>${mot}</span>`.repeat(Math.ceil(140 / mot.length));
    el.innerHTML = `<div class="i-fond"></div><div class="i-bande"><div>${mots}</div></div><div class="i-bande b2"><div>${mots}</div></div><div class="i-vitesse"></div><img src="img/${image}.webp" alt="">`;
    document.body.append(el);
    return el;
  }

  // score : grand chiffre affiché à côté de la mascotte (fin de routine).
  function jouer(mot, changer, score = null) {
    if (enCours) return;
    if (calme()) return changer();
    enCours = true;
    const el = creer(mot, "rapide" + (score === null ? "" : " avec-score"), "mascotte/" + (score === null ? "transition" : score >= 70 ? "bravo" : "presque"));
    if (score !== null) { const b = document.createElement("b"); b.className = "i-score"; b.innerHTML = `${score}<small>/100</small>`; el.append(b); }
    let fait = false;
    const basculer = () => { if (!fait) { fait = true; changer(); } };
    const fin = () => {
      if (!enCours) return;
      enCours = false;
      clearTimeout(a); clearTimeout(b);
      el.remove(); removeEventListener("keydown", fin);
      basculer();
    };
    const duree = score === null ? 900 : 1700;
    const a = setTimeout(basculer, duree * 0.36), b = setTimeout(fin, duree + 400);
    el.addEventListener("click", fin);
    addEventListener("keydown", fin);
    el.addEventListener("animationend", (e) => { if (e.target === el) fin(); });
    el.classList.add("go");
  }

  function arrivee() {
    if (calme()) return;
    try { if (sessionStorage.getItem(CLE)) return; sessionStorage.setItem(CLE, "1"); } catch (e) { return; }
    const el = creer("COACH VOIX", "");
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
  }
  arrivee();
  return { jouer };
})();
