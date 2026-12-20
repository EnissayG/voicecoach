// Graphique d'une prise : volume, hauteur, voix posée et fins de phrases. Utilisé par le studio et par la routine.
const Graphique = (() => {
  const HTML = `<p class="hint">Plus les points sont hauts, plus ta voix est aiguë. Le trait de couleur montre comment ta phrase finit.</p><div class="chart"><svg role="img" aria-label="Courbe de la hauteur et du volume de la voix"></svg><div class="tip" hidden></div></div>
    <div class="leg"><span><b style="background:var(--ok)"></b>se pose à la fin</span><span><b style="background:var(--bad)"></b>remonte, comme une question</span><span><b style="background:var(--warn)"></b>reste en l'air</span><span><b style="background:var(--mute);height:2px"></b>ta voix posée</span></div>`;

  function dessiner(hote, res) {
    const svg = hote.querySelector("svg"), tip = hote.querySelector(".tip");
    if (!svg.clientWidth) return; // replié ou caché : redessiné à l'ouverture
    const W = svg.clientWidth, H = 330, ml = 44, mr = 14, hv = 58, top = 10, gap = 14, bas = 26;
    const { t, st, db, seuil } = res.courbes;
    const t0 = 0, t1 = t[t.length - 1] + 0.05;
    const X = (x) => ml + (x - t0) / (t1 - t0) * (W - ml - mr);
    const dbMax = Math.max(...db), dbMin = Math.min(...db);
    const Yv = (v) => top + hv - (v - dbMin) / (dbMax - dbMin || 1) * hv;
    const sv = st.filter((v) => !Number.isNaN(v));
    let lo = Math.min(...sv) - 1.5, hi = Math.max(...sv) + 1.5;
    const ref = res.hauteur.refHz ? hzVersSt(res.hauteur.refHz) : null;
    if (ref !== null) { lo = Math.min(lo, ref - 1.5); hi = Math.max(hi, ref + 1.5); }
    const py0 = top + hv + gap, py1 = H - bas;
    const Y = (s) => py1 - (s - lo) / (hi - lo) * (py1 - py0);
    let o = `<rect x="0" y="0" width="${W}" height="${H}" fill="transparent"/>`;
    for (const p of res.phrases) o += `<rect x="${X(p.debut)}" y="${top}" width="${Math.max(1, X(p.fin) - X(p.debut))}" height="${py1 - top}" fill="var(--mist)"/>`;
    for (const s of res.ignores) o += `<rect x="${X(s.debut)}" y="${top}" width="${Math.max(1, X(s.fin) - X(s.debut))}" height="${py1 - top}" fill="var(--grid)" opacity=".6"/>`;
    const ticks = [60, 70, 80, 90, 100, 110, 120, 140, 160, 180, 200, 250, 300, 350].filter((h) => { const s = hzVersSt(h); return s >= lo && s <= hi; });
    for (const h of ticks) { const y = Y(hzVersSt(h)); o += `<line x1="${ml}" x2="${W - mr}" y1="${y}" y2="${y}" stroke="var(--grid)"/>`; }
    for (const [mot, y] of [["aigu", py0 + 10], ["grave", py1 - 2]]) o += `<text x="${ml - 6}" y="${y}" text-anchor="end" font-size="11" fill="var(--mute)">${mot}</text>`;
    const pas = t1 > 40 ? 10 : t1 > 12 ? 5 : t1 > 5 ? 2 : 1;
    for (let s = 0; s <= t1; s += pas) o += `<text x="${X(s)}" y="${H - 8}" text-anchor="middle" font-size="11" fill="var(--mute)">${s} s</text>`;
    let pv = "";
    for (let k = 0; k < t.length; k += 2) pv += (k ? "L" : "M") + X(t[k]).toFixed(1) + " " + Yv(Math.max(db[k], dbMin)).toFixed(1);
    o += `<path d="${pv}" fill="none" stroke="var(--mute)" stroke-width="1.2" opacity=".8"/>`;
    o += `<text x="${ml - 6}" y="${top + 10}" text-anchor="end" font-size="11" fill="var(--mute)">force</text>`;
    if (ref !== null) o += `<line x1="${ml}" x2="${W - mr}" y1="${Y(ref)}" y2="${Y(ref)}" stroke="var(--mute)" stroke-dasharray="5 4" stroke-width="1.4"/><text x="${W - mr}" y="${Y(ref) - 5}" text-anchor="end" font-size="11" fill="var(--mute)">ta voix posée</text>`;
    let pts = "";
    for (let k = 0; k < t.length; k++) if (!Number.isNaN(st[k])) pts += `M${X(t[k]).toFixed(1)} ${Y(st[k]).toFixed(1)}h0`;
    o += `<path d="${pts}" stroke="var(--dot)" stroke-width="3.2" stroke-linecap="round"/>`;
    const coul = { descend: "var(--ok)", monte: "var(--bad)", plat: "var(--warn)" }, sym = { descend: "↘", monte: "↗", plat: "→" };
    for (const p of res.phrases) {
      const f = p.finVoix; if (!f) continue;
      const ya = Y(f.pente * f.t0 + f.ordonnee), yb = Y(f.pente * f.t1 + f.ordonnee);
      o += `<line x1="${X(f.t0)}" y1="${ya}" x2="${X(f.t1)}" y2="${yb}" stroke="${coul[f.direction]}" stroke-width="${p.finEnonce ? 5 : 3}" stroke-linecap="round" stroke-opacity="${p.finEnonce ? 1 : .55}"/>`;
      if (p.finEnonce) o += `<text x="${X(f.t1) + 4}" y="${Math.min(yb, ya) - 6}" font-size="14" font-weight="600" fill="var(--ink)">${sym[f.direction]}</text>`;
    }
    o += `<line class="cross" x1="0" x2="0" y1="${top}" y2="${py1}" stroke="var(--ink)" stroke-width="1" opacity="0"/>`;
    svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
    svg.innerHTML = o;
    svg.onpointermove = (e) => {
      const r = svg.getBoundingClientRect(), x = e.clientX - r.left;
      const tt = t0 + (x - ml) / (W - ml - mr) * (t1 - t0);
      if (tt < 0 || tt > t1) return cacher();
      let k = Math.max(0, Math.min(t.length - 1, Math.round((tt - t[0]) / 0.01)));
      const ph = res.phrases.find((p) => tt >= p.debut && tt <= p.fin);
      const hz = Number.isNaN(st[k]) ? null : stVersHz(st[k]);
      tip.textContent = fr(tt) + " s" + (!hz ? " · silence" : ref === null ? "" : st[k] - ref > REP.hautOk ? " · plus haut que d'habitude" : st[k] - ref < -REP.hautOk ? " · plus bas que d'habitude" : " · ta hauteur habituelle");
      tip.hidden = false;
      tip.style.left = Math.min(Math.max(x, 80), r.width - 80) + "px";
      tip.style.top = (hz ? Y(st[k]) : py0) + "px";
      const c = svg.querySelector(".cross"); c.setAttribute("x1", x); c.setAttribute("x2", x); c.setAttribute("opacity", ".35");
    };
    const cacher = () => { tip.hidden = true; const c = svg.querySelector(".cross"); if (c) c.setAttribute("opacity", "0"); };
    svg.onpointerleave = cacher;
  }

  // Dessine res dans hote, et redessine quand la largeur change (rotation du téléphone, graphique déplié).
  const suivis = new WeakMap();
  function creer(hote, res) {
    if (suivis.has(hote)) suivis.get(hote).disconnect();
    hote.innerHTML = HTML;
    const ro = new ResizeObserver(() => dessiner(hote, res));
    ro.observe(hote.querySelector(".chart"));
    suivis.set(hote, ro);
    dessiner(hote, res);
  }
  return { creer };
})();
