// Décor : de petites bulles translucides, avec une image dedans, qui montent sans fin derrière les panneaux. La souris les
// pousse dans le sens de son mouvement, et un clic les éclate. Purement visuel : ignoré par les lecteurs d'écran, ne prend aucun clic aux panneaux, à l'arrêt
// pendant un enregistrement ou si l'appareil demande moins d'animations.
(() => {
  // Images affichées depuis Pinterest : épingles de pinterest.com/freemancity et trouvailles dans le même esprit.
  // Pour en ajouter une : copier l'adresse de l'image (i.pinimg.com/…/xx/xx/xx/….jpg) et garder la fin, à partir des
  // trois petits dossiers, sans « .jpg ».
  const IMAGES = [
    "68/a9/c1/68a9c1bb7a161f846371793addb7836d", "60/ee/5c/60ee5cf972fb99890dd4d714b7e74e58",
    "e3/e4/4e/e3e44ed07279b0bff12ee6cf86112d93", "44/3d/ae/443daefa99b4dbbd8bf43351adaa4a48",
    "6a/e3/c5/6ae3c520104abfef49313ca7f5607dd8", "b4/47/6a/b4476af45e19a56e5c792b59ea49e99d",
    "d0/6d/3b/d06d3bdb74374cdfb504d09d75c13a66", "4b/58/17/4b581751293adeeeac14f369e2e350a1",
    "a2/ef/a1/a2efa19a906e36df19a6949c222646c0", "db/01/a8/db01a8a7c29ccb273ea9a7f923767a30",
    "5e/32/85/5e32859f36c70d5710ec40bbcb619725", "17/f4/86/17f4864530cd5e002ae8c1ca50344e6e",
    "0f/3d/7d/0f3d7d2261b40340c51a79fcf2cea071", "ce/20/2a/ce202a1a15c94fc2b9f8fac3225752d2",
    "8e/1d/2a/8e1d2a858dbc55464926d73d91110e6b", "30/be/dc/30bedc0cb3f297cc6b95bce48795e4c4",
    "cc/5b/db/cc5bdbad5b05aa4337a6be4e4942260e", "de/b8/73/deb8733daac3b0d6c0b1a529225de3a8",
    "2e/16/3e/2e163e962fc35aaabd77ecbc0de0c066", "25/85/23/258523f65a5ee1faa301d674481122a7",
    "38/55/8b/38558bd46a8a37d0f6682c9c4ee64c0f", "9a/a4/82/9aa482aecec5e1dd0b7a904749d011d7",
    "14/79/69/147969e6408071e3be79d428b029ea91", "36/4b/18/364b18567a044df1dd4973180dd7487a",
    "08/80/58/08805835421fa3e8a1465b8030888149", "cf/47/66/cf4766fed4ec1b6116415271af89bb96",
    "db/5f/df/db5fdfa774f81b5403e0dda9066f720c", "e7/dc/b0/e7dcb0e5bfc45f5b82867786ec0312b0",
    "26/6f/63/266f63159059c2fd9f01c8669e08732e", "b5/62/3e/b5623e4f55f3dff4de5ce468c528026c",
    "0f/a6/c0/0fa6c0566f3618be6e12e3d5cf876a92", "99/c0/f1/99c0f1e46169590125f4d00e8d58f281",
    "6e/c1/42/6ec142f668392d67bc19082bb8908078", "63/50/d8/6350d8a055df3757d02c6efcbf5a8096",
    "0b/f7/52/0bf75257f8cf44e840c9c587c881f765", "1f/b1/af/1fb1af55a270624876575b3581c2c54d",
    "29/9a/bd/299abdbaaff7df3948307c64a3659e21", "e7/0c/6d/e70c6dfe192161e6b179a4640245ff7e",
    "2c/b5/42/2cb5425f5ae195d89d059bf2a20c61b9", "15/53/b5/1553b5d8ffb8e9bb200717c0ecb723b5",
    "1a/ea/49/1aea49d1c733e31936dee20e4e1d85c8", "65/96/4b/65964bdb5ace195c1df624138202ceef",
    "50/b7/10/50b71062a2cc0eb153f2725406bb4833", "db/53/d1/db53d1d06d09351d7a0992dd74498676",
    "46/92/3a/46923ab08603f44c029646e08fc52337", "f0/85/8a/f0858af3bd88ec9920084144d857ac00",
    "65/cd/d6/65cdd659d0e7b10d73b26bac1863e53a", "b8/56/46/b85646e7dc3ae4d762a2ac57f7360746",
    "22/67/9f/22679fdc4e042ac532341fadf8f98d39", "24/01/5f/24015f6db0b674134e15235256013942",
    "bc/b1/a5/bcb1a583da7f380ff70c774219a8aa5d", "d8/34/ae/d834ae297f9c3818268d5565481ce11e",
    "71/66/15/7166157c3e7c4741b205d902e963329b", "b6/13/5a/b6135ae9376671c8529d43736f9cc346",
    "76/aa/fa/76aafa2ebcbc9b5cc94bdb65151181d6", "a9/5a/b0/a95ab02c58e034034d87aedd9453fb35",
    "9d/e4/2a/9de42a3d2647fef33bb0eeffa7e2ad50", "a8/02/54/a802549fc8a2c9253e02b35d214f16e0",
    "19/88/4e/19884ee9555302c502606b6adc3ba46c", "b3/da/3d/b3da3d3fb1876cf5f69b349471ec554f",
    "1b/fe/0d/1bfe0d51ad748f6924a2370c8ee8eeba", "91/8e/2b/918e2b4f423f7333bf64623a194ef912",
    "17/e6/26/17e626680690073aa14e66b0d955b426", "c6/5b/94/c65b9470fb889dbf393ee684391d3e10",
    "6d/d5/90/6dd5908069225f62c0345c127ab95258", "82/46/48/824648bdc34378071455b60f9aa8e79f",
    "f1/eb/7c/f1eb7cf64a2419f885d20e786a8c3ec4", "11/70/bb/1170bb01a00bbe919e6784d3404caf86",
    "10/18/40/101840a81d580804e1e0b68affd4239d", "cc/70/c8/cc70c8ea4c77fbd24f88587f3e1f5424",
    "b1/7e/93/b17e93693350e0506c18655286f4cac6", "e9/63/f9/e963f95875abf19e393e22123a53c373",
    "97/8c/42/978c4284ccbc37e2164944ae2f3e16ed", "48/04/f4/4804f45cfa5269469767804a173ac7cc",
    "04/a0/1b/04a01bc479d9d10fd205fd8124382a3f", "2e/8c/a3/2e8ca3510c6a8f357078e3b4d72bec06",
    "35/98/41/359841b0d9b828221b605fbb5706c233",
  ];
  const entre = (a, b) => a + Math.random() * (b - a);
  let pioche = [];
  const image = () => { // toutes les images passent avant qu'une revienne
    if (!pioche.length) pioche = IMAGES.map((v) => [Math.random(), v]).sort((a, b) => a[0] - b[0]).map((x) => x[1]);
    return pioche.pop();
  };
  const mobile = innerWidth < 760, calme = matchMedia("(prefers-reduced-motion: reduce)");
  const eau = document.createElement("div");
  eau.className = "eau"; eau.setAttribute("aria-hidden", "true");
  document.body.prepend(eau);

  // Sur grand écran, surtout dans les marges, là où les panneaux ne les cachent pas.
  const colonne = () => {
    const marge = (innerWidth - 980) / 2;
    if (marge < 60 || Math.random() < 0.2) return entre(0, innerWidth);
    return Math.random() < 0.5 ? entre(10, marge) : innerWidth - entre(10, marge);
  };
  function remplir(b) {
    b.x = colonne();
    if (!b.im) return;
    b.im.classList.remove("la");
    b.im.src = `https://i.pinimg.com/236x/${image()}.jpg`;
  }
  const bulles = Array.from({ length: mobile ? 9 : 18 }, (_, i) => {
    const d = document.createElement("div"), vide = i % 3 === 2, t = Math.round(vide ? entre(8, 20) : entre(36, mobile ? 58 : 76));
    d.className = "bulle"; d.style.width = d.style.height = t + "px";
    const b = { d, t, im: null, x: 0, y: entre(0, innerHeight), vx: 0, vy: 0, monte: entre(0.25, 0.6), phase: entre(0, 6.3), rythme: entre(0.5, 1) };
    if (!vide) {
      b.im = new Image(); b.im.alt = ""; b.im.draggable = false; b.im.referrerPolicy = "no-referrer";
      b.im.onload = () => b.im.classList.add("la"); // si l'image manque, il reste une bulle vide
      d.append(b.im);
    }
    remplir(b); eau.append(d);
    return b;
  });

  let pause = calme.matches;
  const souris = { x: -9999, y: -9999, vx: 0, vy: 0 };
  addEventListener("pointermove", (e) => {
    if (souris.x > -9000) { souris.vx += e.clientX - souris.x; souris.vy += e.clientY - souris.y; }
    souris.x = e.clientX; souris.y = e.clientY;
  }, { passive: true });
  const partie = () => { souris.x = souris.y = -9999; souris.vx = souris.vy = 0; };
  document.documentElement.addEventListener("pointerleave", partie);
  addEventListener("pointercancel", partie);

  // Éclater : la bulle visée disparaît en gouttelettes, puis une nouvelle remonte du bas.
  const visee = (e) => {
    if (pause || !(e.target instanceof Element) || e.target.closest(".band > .wrap, .barre, dialog, button, a")) return null;
    let choix = null, pres = Infinity;
    for (const b of bulles) {
      const r = b.d.getBoundingClientRect(), l = Math.hypot(r.x + r.width / 2 - e.clientX, r.y + r.height / 2 - e.clientY) - b.t / 2;
      if (!b.eclatee && l < 10 && l < pres) { choix = b; pres = l; } // un peu de marge : les bulles bougent
    }
    return choix;
  };
  function eclater(b) {
    if (!b) return;
    const r = b.d.getBoundingClientRect(), n = b.im ? 10 : 5;
    b.eclatee = true; b.d.classList.add("eclate");
    if (typeof Sons !== "undefined") Sons.jouer("bulle");
    for (let i = 0; i < n; i++) {
      const g = document.createElement("i"), a = (i + Math.random() * 0.6) / n * 6.28, l = b.t * entre(0.6, 1.1), t = entre(5, 6 + b.t / 8);
      g.className = "goutte";
      Object.assign(g.style, { left: r.x + r.width / 2 + Math.cos(a) * b.t * 0.4 + "px", top: r.y + r.height / 2 + Math.sin(a) * b.t * 0.4 + "px", width: t + "px", height: t + "px" });
      eau.append(g);
      g.animate([{ opacity: 1, transform: "none" }, { opacity: 0, transform: `translate(${Math.cos(a) * l}px,${Math.sin(a) * l + 22}px) scale(.4)` }], { duration: entre(450, 750), easing: "cubic-bezier(.15,.7,.4,1)" }).onfinish = () => g.remove();
    }
    setTimeout(() => { b.y = innerHeight + b.t + entre(0, 160); b.vx = b.vy = 0; remplir(b); b.d.classList.remove("eclate"); b.eclatee = false; }, 260);
  }
  let appui = null;
  addEventListener("pointerdown", (e) => {
    if (e.pointerType === "mouse") { if (e.button === 0) eclater(visee(e)); } else appui = [e.clientX, e.clientY];
  }, { passive: true });
  // Au doigt : seulement un toucher bref, pas un défilement.
  addEventListener("pointerup", (e) => { if (appui && Math.hypot(e.clientX - appui[0], e.clientY - appui[1]) < 12) eclater(visee(e)); appui = null; });
  addEventListener("pointercancel", () => { appui = null; });

  const placer = (b, s) => {
    const e = Math.sin(s * 1.7 + b.phase) * 0.025; // la bulle se déforme à peine
    b.d.style.transform = `translate3d(${(b.x + Math.sin(s * b.rythme + b.phase) * 12 - b.t / 2).toFixed(1)}px,${(b.y - b.t / 2).toFixed(1)}px,0) rotate(${(Math.sin(s * 0.5 + b.phase) * 6).toFixed(1)}deg) scale(${(1 + e).toFixed(3)},${(1 - e).toFixed(3)})`;
  };
  let avant = 0, tour = 0, defile = scrollY;
  function animer(ms) {
    requestAnimationFrame(animer);
    if (tour++ % 12 === 0) pause = calme.matches || !!document.querySelector("button.on"); // bouton « on » : le micro tourne
    const pas = Math.min(2.5, (ms - avant) / 16.7), dy = scrollY - defile;
    avant = ms; defile = scrollY;
    if (pause) { souris.vx = souris.vy = 0; return; }
    // Vitesse de la souris, plafonnée : un geste brusque ne doit pas tout balayer.
    const l = Math.hypot(souris.vx, souris.vy), k = l > 30 ? 30 / l : 1, mx = souris.vx * k, my = souris.vy * k;
    souris.vx = souris.vy = 0;
    const frein = Math.pow(0.965, pas);
    for (const b of bulles) {
      const x = b.x - souris.x, y = b.y - souris.y, dist = Math.hypot(x, y) || 1, portee = b.t / 2 + 46;
      if (dist < portee) {
        const f = 1 - dist / portee, leger = 50 / (b.t + 20); // les petites partent plus vite
        b.vx += mx * 0.07 * f * leger; b.vy += my * 0.07 * f * leger;
      }
      b.vx *= frein; b.vy *= frein;
      b.x += b.vx * pas; b.y += (b.vy - b.monte) * pas - dy * 0.15;
      const bord = b.t;
      if (b.y < -bord) { b.y = innerHeight + bord; b.vx = b.vy = 0; remplir(b); }
      else if (b.y > innerHeight + bord * 1.5 + 170) { b.y = -bord * 0.9; b.vy = 0; }
      if (b.x < -bord) b.x = innerWidth + bord; else if (b.x > innerWidth + bord) b.x = -bord;
      placer(b, ms / 1000);
    }
  }
  bulles.forEach((b) => placer(b, 0));
  requestAnimationFrame(animer);
})();
