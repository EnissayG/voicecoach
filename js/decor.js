// Décor : des épingles Pinterest posées au hasard autour des panneaux, différentes à chaque visite. Purement visuel :
// ignorées par les lecteurs d'écran, impossibles à cliquer, jamais devant le contenu.
(() => {
  // Épingles de pinterest.com/freemancity. Pour en ajouter une : copier l'adresse de l'image (i.pinimg.com/…/xx/xx/xx/….jpg)
  // et garder la fin, à partir des trois petits dossiers, sans « .jpg ».
  const EPINGLES = [
    "68/a9/c1/68a9c1bb7a161f846371793addb7836d", "60/ee/5c/60ee5cf972fb99890dd4d714b7e74e58",
    "e3/e4/4e/e3e44ed07279b0bff12ee6cf86112d93", "44/3d/ae/443daefa99b4dbbd8bf43351adaa4a48",
    "8f/78/eb/8f78eb7df03075f71776fb1b40b73e96", "6a/e3/c5/6ae3c520104abfef49313ca7f5607dd8",
    "b4/47/6a/b4476af45e19a56e5c792b59ea49e99d", "d0/6d/3b/d06d3bdb74374cdfb504d09d75c13a66",
    "4b/58/17/4b581751293adeeeac14f369e2e350a1", "a2/ef/a1/a2efa19a906e36df19a6949c222646c0",
    "db/01/a8/db01a8a7c29ccb273ea9a7f923767a30", "5e/32/85/5e32859f36c70d5710ec40bbcb619725",
    "17/f4/86/17f4864530cd5e002ae8c1ca50344e6e", "0f/3d/7d/0f3d7d2261b40340c51a79fcf2cea071",
    "ce/20/2a/ce202a1a15c94fc2b9f8fac3225752d2", "8e/1d/2a/8e1d2a858dbc55464926d73d91110e6b",
    "30/be/dc/30bedc0cb3f297cc6b95bce48795e4c4", "cc/5b/db/cc5bdbad5b05aa4337a6be4e4942260e",
    "de/b8/73/deb8733daac3b0d6c0b1a529225de3a8", "2e/16/3e/2e163e962fc35aaabd77ecbc0de0c066",
    "25/85/23/258523f65a5ee1faa301d674481122a7", "38/55/8b/38558bd46a8a37d0f6682c9c4ee64c0f",
    "9a/a4/82/9aa482aecec5e1dd0b7a904749d011d7",
  ];
  const CADRES = ["fenetre", "polaroid", "autocollant", "bulle", "fenetre", "autocollant"];
  const entre = (a, b) => a + Math.random() * (b - a);
  const melanger = (l) => { const m = l.slice(); for (let i = m.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [m[i], m[j]] = [m[j], m[i]]; } return m; };
  const paquet = (l) => { let p = []; return () => { if (!p.length) p = melanger(l); return p.pop(); }; };
  const image = paquet(EPINGLES), cadre = paquet(CADRES);
  const mobile = innerWidth < 760;

  function poser(hote, min, max, style) {
    const d = document.createElement("div"), im = new Image(), t = Math.round(entre(min, max));
    d.className = "deco " + cadre();
    d.setAttribute("aria-hidden", "true");
    im.alt = ""; im.draggable = false; im.loading = "lazy"; im.referrerPolicy = "no-referrer";
    im.onerror = () => d.remove(); // épingle supprimée ou hors ligne
    im.src = `https://i.pinimg.com/236x/${image()}.jpg`;
    d.append(im);
    Object.assign(d.style, { width: t + "px", rotate: Math.round(entre(-12, 12)) + "deg" }, style(t));
    hote.prepend(d);
  }

  document.querySelectorAll(".band").forEach((bande) => {
    // À cheval sur le bord du haut, entre deux panneaux.
    poser(bande, mobile ? 84 : 110, mobile ? 110 : 150, (t) => ({ left: entre(6, 72) + "%", top: -Math.round(t * 0.45) + "px" }));
    if (mobile) return;
    // Dans les marges : presque entières, le bord glissé sous le panneau.
    for (const cote of ["left", "right"]) {
      poser(bande, 120, 190, (t) => ({ [cote]: `max(${-Math.round(t * 0.3)}px, (100% - 980px) / 2 - ${Math.round(t * entre(0.75, 1.15))}px)`, top: entre(5, 60) + "%" }));
    }
  });

  // Mur d'images, en bas de page.
  const mur = document.createElement("div"), n = mobile ? 7 : 12;
  mur.className = "mur";
  for (let i = 0; i < n; i++) poser(mur, mobile ? 110 : 150, mobile ? 150 : 230, () => ({ left: (i + entre(-0.3, 0.3)) * 88 / n + "%", top: entre(0, 45) + "%" }));
  document.querySelector("main").append(mur);
})();
