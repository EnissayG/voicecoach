// Décor : des images posées au hasard autour des panneaux, différentes à chaque visite. Elles flottent, s'écartent de la
// souris et réagissent aux clics. Purement visuel : ignoré par les lecteurs d'écran, impossible à cliquer, jamais devant
// le contenu, à l'arrêt pendant un enregistrement ou si l'appareil demande moins d'animations.
(() => {
  const NB = 55; // img/deco/01.webp, 02.webp… (origine des images : img/deco/SOURCES.txt)
  const CADRES = ["fenetre", "polaroid", "autocollant", "bulle", "bulle", "autocollant"];
  const entre = (a, b) => a + Math.random() * (b - a);
  const melanger = (l) => { const m = l.slice(); for (let i = m.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [m[i], m[j]] = [m[j], m[i]]; } return m; };
  const paquet = (l) => { let p = []; return () => { if (!p.length) p = melanger(l); return p.pop(); }; };
  const image = paquet(Array.from({ length: NB }, (_, i) => String(i + 1).padStart(2, "0"))), cadre = paquet(CADRES);
  const mobile = innerWidth < 760, calme = matchMedia("(prefers-reduced-motion: reduce)");
  const objets = [];

  function poser(hote, min, max, style) {
    const d = document.createElement("div"), im = new Image(), t = Math.round(entre(min, max)), angle = entre(-12, 12);
    d.className = "deco " + cadre();
    d.setAttribute("aria-hidden", "true");
    im.alt = ""; im.draggable = false; im.loading = "lazy";
    im.src = `img/deco/${image()}.webp`;
    d.append(im);
    Object.assign(d.style, { width: t + "px", rotate: angle + "deg" }, style(t));
    hote.prepend(d);
    // x, y : écart avec la place d'origine ; vx, vy : vitesse ; prof : profondeur (plus c'est proche, plus ça bouge)
    objets.push({ d, angle, x: 0, y: 0, vx: 0, vy: 0, s: 1, prof: entre(0.5, 1.3), phase: entre(0, 6.3), rythme: entre(0.35, 0.7), cx: 0, cy: 0 });
  }

  document.querySelectorAll(".band").forEach((bande) => {
    // À cheval sur le bord du haut, entre deux panneaux.
    poser(bande, mobile ? 84 : 110, mobile ? 110 : 150, (t) => ({ left: entre(6, 72) + "%", top: -Math.round(t * 0.45) + "px" }));
    if (mobile) return;
    // Dans les marges : presque entières, le bord glissé sous le panneau.
    for (const cote of ["left", "right"]) {
      poser(bande, 120, 190, (t) => ({ [cote]: `max(${-Math.round(t * 0.3)}px, (100% - 980px) / 2 - ${Math.round(t * entre(0.8, 1.2))}px)`, top: entre(5, 60) + "%" }));
    }
  });
  // Mur d'images, en bas de page.
  const mur = document.createElement("div"), n = mobile ? 7 : 12;
  mur.className = "mur";
  for (let i = 0; i < n; i++) poser(mur, mobile ? 110 : 150, mobile ? 150 : 230, () => ({ left: (i + entre(-0.3, 0.3)) * 88 / n + "%", top: entre(0, 45) + "%" }));
  document.querySelector("main").append(mur);

  // Bulles et ondes, derrière les panneaux.
  const eau = document.createElement("div");
  eau.className = "eau"; eau.setAttribute("aria-hidden", "true");
  document.body.prepend(eau);
  function effet(classe, x, y, taille) {
    if (eau.childElementCount > 40) return;
    const e = document.createElement("i");
    e.className = classe;
    Object.assign(e.style, { left: x + "px", top: y + "px", width: taille + "px", height: taille + "px" });
    e.style.setProperty("--derive", Math.round(entre(-40, 40)) + "px");
    e.onanimationend = () => e.remove();
    eau.append(e);
  }

  // Place d'origine de chaque image dans la page : relue seulement quand la mise en page change.
  const mesurer = () => {
    const hotes = new Map();
    for (const o of objets) {
      const h = o.d.parentElement;
      if (!hotes.has(h)) { const r = h.getBoundingClientRect(); hotes.set(h, [r.left + scrollX, r.top + scrollY]); }
      const [x, y] = hotes.get(h);
      o.cx = x + o.d.offsetLeft + o.d.offsetWidth / 2; o.cy = y + o.d.offsetTop + o.d.offsetHeight / 2;
    }
  };
  new ResizeObserver(mesurer).observe(document.querySelector("main"));
  addEventListener("load", mesurer);

  const souris = { x: -9999, y: -9999, px: 0, py: 0 }; // px, py : position de -1 à 1, pour la profondeur
  let pause = calme.matches, derniere = 0, image0 = 0, dx = 0, dy = 0, trace = [0, 0];
  addEventListener("pointermove", (e) => {
    if (e.pointerType !== "mouse" || pause) return;
    souris.x = e.clientX; souris.y = e.clientY;
    souris.px = e.clientX / innerWidth * 2 - 1; souris.py = e.clientY / innerHeight * 2 - 1;
    if (Math.hypot(e.clientX - trace[0], e.clientY - trace[1]) > 45) { trace = [e.clientX, e.clientY]; effet("goutte", e.clientX, e.clientY, entre(8, 26)); }
  }, { passive: true });
  document.documentElement.addEventListener("pointerleave", () => { souris.x = souris.y = -9999; souris.px = souris.py = 0; });
  addEventListener("pointerdown", (e) => {
    if (pause) return;
    effet("onde", e.clientX, e.clientY, 260);
    for (let i = 0; i < 5; i++) effet("goutte", e.clientX + entre(-30, 30), e.clientY + entre(-20, 20), entre(10, 30));
    for (const o of objets) {
      const x = o.cx + o.x - scrollX - e.clientX, y = o.cy + o.y - scrollY - e.clientY, l = Math.hypot(x, y) || 1;
      if (l < 420) { const f = (1 - l / 420) * 16 * o.prof; o.vx += x / l * f; o.vy += y / l * f; }
    }
  }, { passive: true });

  function animer(ms) {
    requestAnimationFrame(animer);
    if (image0++ % 12 === 0) pause = calme.matches || !!document.querySelector("button.on"); // bouton « on » : le micro tourne
    if (pause) { derniere = ms; return; }
    const pas = Math.min(2.5, (ms - derniere) / 16.7); derniere = ms;
    dx += (souris.px - dx) * 0.06 * pas; dy += (souris.py - dy) * 0.06 * pas;
    for (const o of objets) {
      const ex = o.cx - scrollX, ey = o.cy - scrollY;
      if (ey < -260 || ey > innerHeight + 260) continue; // hors de l'écran
      const t = ms / 1000 * o.rythme + o.phase;
      let bx = Math.sin(t) * 9 * o.prof - dx * 16 * o.prof, by = Math.cos(t * 1.3) * 13 * o.prof - dy * 12 * o.prof;
      const x = ex - souris.x, y = ey - souris.y, l = Math.hypot(x, y) || 1, pres = Math.max(0, 1 - l / 230);
      bx += x / l * pres * 60; by += y / l * pres * 60;
      const frein = Math.pow(0.86, pas);
      o.vx = (o.vx + (bx - o.x) * 0.02 * pas) * frein; o.vy = (o.vy + (by - o.y) * 0.02 * pas) * frein;
      o.x += o.vx * pas; o.y += o.vy * pas;
      o.s += (1 + pres * 0.14 - o.s) * 0.12 * pas;
      o.d.style.transform = `rotate(${-o.angle}deg) translate3d(${o.x.toFixed(1)}px,${o.y.toFixed(1)}px,0) rotate(${(o.angle + Math.sin(t * 0.8) * 3 + o.vx * 1.5).toFixed(2)}deg) scale(${o.s.toFixed(3)})`;
    }
  }
  requestAnimationFrame(animer);
})();
