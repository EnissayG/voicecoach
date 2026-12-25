// Une prise avec son retour visuel : bulles de conversation, score, dessin de la fin de phrase, graphique.
// Partagé par la routine et par les exercices.
const Echange = (() => {
  const { esc, ICONES, criteresHtml, mascotte, reaction } = CV, { Profil } = Donnees;
  const calme = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

  // ---------- Bibliothèque ----------
  let donnees = null;
  async function charger() {
    if (donnees) return donnees;
    const [phrases, scenarios, ateliers] = await Promise.all(["phrases", "scenarios", "ateliers"].map((n) => fetch(`data/${n}.json`).then((r) => { if (!r.ok) throw new Error(n); return r.json(); })));
    return (donnees = { phrases, scenarios, ateliers });
  }

  const analyser = (canaux, sr, texte) => {
    const p = Profil.lire();
    return analyserSignal(canaux, sr, { texte, refHz: p ? p.refHz : undefined, refArt: p && p.refArt ? p.refArt : undefined });
  };

  // ---------- Conversation : à gauche ce qu'on te dit, à droite ce que tu dis ; les conseils restent en dehors des bulles ----------
  const scene = (t) => (t ? `<p class="scene">${esc(t)}</p>` : "");
  // « (Elle soupire.) Laisse faire. » : la parenthèse raconte la scène, le reste est dit.
  function bulleAutre(qui, texte) {
    const m = texte.match(/^\s*(?:\(([^)]*)\))?\s*([^(]*)(?:\(([^)]*)\))?\s*$/) || [null, "", texte, ""];
    return scene(m[1]) + (m[2].trim() ? `<div class="rep eux"><p class="qui">${esc(qui)}</p><p class="dit">${esc(m[2].trim())}</p></div>` : "") + scene(m[3]);
  }
  // Repères dans ta phrase : le silence après la décision, et le dernier mot où la voix descend.
  function marquer(t) {
    const m = t.match(/^([^.!?…]+[.!?…]+)\s+(.+)$/), fin = m ? m[2] : t;
    const d = fin.match(/^(.*?)((?:\d[\d\s]*)?\S+?)([\s.!?…]*)$/);
    return (m ? `${esc(m[1])} <i class="silence" role="img" aria-label="(silence)"></i> ` : "") + `${esc(d[1])}<b class="baisse">${esc(d[2] + d[3].trimEnd())}</b>`;
  }
  const bulleMoi = (texte, { titre = "Toi, à voix haute", marques = true } = {}) => `<div class="rep moi"><p class="qui">${titre}</p><p class="dit modele">${marques ? marquer(texte) : esc(texte)}</p></div>`;
  const guide = (texte, conseil, plus = "") => `<div class="guide">${mascotte("parle")}<p class="guide-titre">Comment le dire</p>
      <p class="reperes">${/[.!?…]\s+\S/.test(texte) ? '<span><i class="silence"></i> une seconde de silence</span>' : ""}<span><b class="baisse">mot</b> ta voix descend</span></p>
      <p>${esc(conseil)}</p>${plus}</div>`;
  const EVITER = "Voir ce qu'il vaut mieux éviter";
  const faible = (texte) => `<button type="button" class="discret" data-faible aria-expanded="false">${EVITER}</button>
      <p class="faible" hidden>${esc(texte)}</p>`;
  function brancherFaible(zone) {
    const b = zone.querySelector("[data-faible]");
    if (!b) return;
    b.addEventListener("click", () => {
      const f = zone.querySelector(".faible"), ouvert = f.hidden;
      f.hidden = !ouvert; b.setAttribute("aria-expanded", String(ouvert));
      b.textContent = ouvert ? "Cacher" : EVITER;
    });
  }

  // ---------- Retour sur une prise ----------
  // Anneau qui se remplit jusqu'au score.
  const couleur = (i) => (i === null || i === undefined ? "var(--mute)" : i >= 70 ? "var(--ok)" : i >= 50 ? "var(--warn)" : "var(--bad)");
  const anneau = (i) => `<svg class="anneau" viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="44"/><circle class="plein-anneau" cx="50" cy="50" r="44" pathLength="100" style="stroke:${couleur(i)};--reste:${100 - (i || 0)}" transform="rotate(-90 50 50)"/></svg>`;

  // Ta dernière phrase, dessinée : ta voix en trait plein, et la fin à viser en pointillé si elle ne descend pas.
  function finDessinee(res) {
    const p = res.phrases.filter((x) => x.finEnonce && x.finVoix).pop();
    if (!p) return "";
    const f = p.finVoix, pts = [];
    res.courbes.t.forEach((t, k) => { if (t >= p.debut && t <= p.fin && !Number.isNaN(res.courbes.st[k])) pts.push([t, res.courbes.st[k]]); });
    if (pts.length < 8) return "";
    const W = 300, H = 96, bas = f.direction === "descend", t0 = pts[0][0], t1 = pts[pts.length - 1][0];
    const X = (t) => 10 + (t - t0) / (t1 - t0 || 1) * (W - 34);
    const lisse = pts.map(([t], k) => { const v = pts.slice(Math.max(0, k - 3), k + 4); return [t, v.reduce((s, x) => s + x[1], 0) / v.length]; });
    const pivot = lisse.reduce((a, b) => (Math.abs(b[0] - f.t0) < Math.abs(a[0] - f.t0) ? b : a));
    const cible = pivot[1] - 4, vals = lisse.map((x) => x[1]).concat(bas ? [] : [cible]);
    const milieu = (Math.max(...vals) + Math.min(...vals)) / 2, demi = Math.max(3.5, (Math.max(...vals) - Math.min(...vals)) / 2);
    const Y = (s) => H / 2 - (s - milieu) / demi * (H / 2 - 12);
    const trace = (l) => l.filter((_, k) => k % 3 === 0 || k === l.length - 1).map(([t, s], k) => (k ? "L" : "M") + X(t).toFixed(1) + " " + Y(s).toFixed(1)).join("");
    const coul = { descend: "var(--ok)", monte: "var(--bad)", plat: "var(--warn)" }[f.direction], dernier = lisse[lisse.length - 1];
    const debut = lisse.filter((x) => x[0] <= pivot[0]), fin = lisse.filter((x) => x[0] >= pivot[0]);
    return `<figure class="ma-fin"><svg viewBox="0 0 ${W} ${H}" aria-hidden="true">
        ${bas ? "" : `<path class="cible" d="M${X(pivot[0]).toFixed(1)} ${Y(pivot[1]).toFixed(1)}Q${((X(pivot[0]) + X(t1)) / 2).toFixed(1)} ${Y(pivot[1]).toFixed(1)} ${X(t1).toFixed(1)} ${Y(cible).toFixed(1)}"/>`}
        ${debut.length > 1 ? `<path class="trait" pathLength="1" d="${trace(debut)}"/>` : ""}
        <path class="trait bout" pathLength="1" style="stroke:${coul}" d="${trace(fin)}"/>
        <circle class="point" cx="${X(dernier[0]).toFixed(1)}" cy="${Y(dernier[1]).toFixed(1)}" r="6" style="fill:${coul}"/></svg>
      <figcaption>${bas ? "Ta voix se pose à la fin. C'est ça." : f.direction === "monte" ? "Ta voix remonte. En pointillé : la fin à viser." : "Ta voix reste en l'air. En pointillé : la fin à viser."}</figcaption></figure>`;
  }

  // Quelques bulles qui montent quand c'est réussi.
  function feter(zone) {
    if (typeof Sons !== "undefined") Sons.jouer("reussi");
    if (calme()) return;
    const f = document.createElement("div");
    f.className = "fete"; f.setAttribute("aria-hidden", "true");
    f.innerHTML = Array.from({ length: 16 }, (_, k) => `<i style="left:${(k * 61) % 97}%;--t:${8 + (k * 7) % 22}px;--d:${(k * 37) % 400}ms;--x:${(k * 29) % 50 - 25}px"></i>`).join("");
    zone.append(f);
    setTimeout(() => f.remove(), 2200);
  }

  let urls = [];
  // Les sons de l'étape quittée sont libérés un peu plus tard : un lecteur tout juste créé peut encore s'en servir.
  function libererSons() { const l = urls; urls = []; setTimeout(() => l.forEach((u) => URL.revokeObjectURL(u)), 2000); }

  // Ce qu'on entend, en clair : score, impression, points réussis ou à reprendre. Les chiffres sont dans le bilan à copier.
  // crit : critères à montrer ; cible : le seul qui décide de la réussite dans un atelier.
  function condense(res, blob, { crit = RoutineCalc.criteres(res), cible = null, suite = true } = {}) {
    const ok = cible ? cible.ok === true : RoutineCalc.reussie(crit), i = res.score.indice;
    const im = cible && cible.ok !== true ? Interprete.impression([cible]) : cible ? { titre: "C'est exactement ça.", conseil: null } : Interprete.impression(crit);
    if (typeof Sons !== "undefined" && !ok) Sons.jouer(i >= 60 ? "presque" : "encore");
    const url = URL.createObjectURL(blob); urls.push(url);
    return `<div class="condense">
        <div class="indice-mini num" aria-label="Score ${i ?? "non calculé"} sur 100">${i ?? "–"}<small>/100</small><span class="niveau">${Interprete.niveau(i)}</span>${anneau(i)}</div>
        <div><p class="impression">${esc(im.titre)}</p>
        <audio controls preload="none" src="${url}"></audio></div>
      </div>
      ${suite ? `<div class="verdict-etape">${mascotte(reaction(ok, i, im.cle || (cible && cible.cle)))}<p>${ok ? ICONES.ok + "<span><strong>Réussi !</strong> Refais-la ou passe à la suite.</span>" : ICONES.moyen + `<span><strong>Essaie ça :</strong> ${esc(im.conseil)}</span>`}</p></div>` : ""}
      ${finDessinee(res)}
      ${criteresHtml(crit)}`;
  }
  // Même graphique que dans le studio, sous l'analyse condensée. Plié ou déplié : le choix vaut pour les prises suivantes.
  let deplie = true;
  function ajouterGraphe(zone, res) {
    const d = document.createElement("div");
    d.className = "graphe";
    d.innerHTML = '<button type="button" class="discret"></button><div></div>';
    zone.append(d);
    const b = d.firstChild, hote = d.lastChild;
    const montrer = (v) => { hote.hidden = !v; b.setAttribute("aria-expanded", String(v)); b.textContent = v ? "Masquer le graphique" : "Afficher le graphique"; };
    montrer(deplie);
    Graphique.creer(hote, res);
    b.addEventListener("click", () => montrer(deplie = hote.hidden));
  }
  const viser = (el) => el.scrollIntoView({ behavior: calme() ? "auto" : "smooth", block: "start" });

  return { charger, analyser, scene, bulleAutre, bulleMoi, guide, faible, brancherFaible, anneau, couleur, finDessinee, condense, ajouterGraphe, feter, viser, libererSons };
})();
