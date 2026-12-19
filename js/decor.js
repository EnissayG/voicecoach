// Décor : des images posées au hasard derrière les panneaux, différentes à chaque visite. Purement visuel :
// ignorées par les lecteurs d'écran, impossibles à cliquer, jamais devant le contenu.
(() => {
  const IMAGES = ["poisson", "dauphin", "papillon", "trefle", "globe", "goutte", "soleil", "nuage", "hibiscus", "disque",
    "casque", "notes", "bulles", "feuille", "tournesol", "ballon", "pousse", "poisson-globe", "arc"];
  const entre = (a, b) => a + Math.random() * (b - a);
  let pioche = [];
  const tirer = () => { if (!pioche.length) pioche = IMAGES.slice().sort(() => Math.random() - 0.5); return pioche.pop(); };
  const mobile = innerWidth < 760;
  document.querySelectorAll(".band").forEach((bande, n) => {
    const poser = (style) => {
      const im = new Image(), t = Math.round(entre(mobile ? 52 : 80, mobile ? 78 : 140));
      im.src = `img/${tirer()}.webp`; im.alt = ""; im.className = "deco"; im.draggable = false;
      im.setAttribute("aria-hidden", "true");
      Object.assign(im.style, { width: t + "px", rotate: Math.round(entre(-18, 18)) + "deg" }, style(t));
      bande.prepend(im);
    };
    // Une sur le côté, à demi cachée par le panneau, et une à cheval sur le bord du haut.
    const cote = n % 2 ? "left" : "right";
    poser((t) => ({ [cote]: `calc(max(0px, (100% - 1100px) / 2 - 24px) - ${Math.round(t * 0.3)}px)`, top: entre(25, 70) + "%" }));
    poser((t) => ({ left: entre(12, 78) + "%", top: -Math.round(t * 0.4) + "px" }));
  });
})();
