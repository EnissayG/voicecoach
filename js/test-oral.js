// « Test avant l'oral » : trois questions comme en vrai (entrevue ou oral), puis un bilan court : points solides, points à reprendre,
// et l'écart avec le test précédent. Le son reste sur l'appareil ; seuls les chiffres sont gardés (coach-voix-tests-v1).
const TestOral = (() => {
  const CLE = "coach-voix-tests-v1";
  const NOMS = { fin: "Voix posée à la fin des phrases", pause: "Silences après l'essentiel", hauteur: "Voix détendue", debit: "Vitesse de parole", tics: "Mots qui portent (sans « euh »)" };
  const REMEDE = { fin: "mots", pause: "silences", debit: "lentement", tics: "reformule", hauteur: "mots" };

  // ---------- Calculs purs ----------
  // prises : [{ indice, criteres: { fin: true|false|null, … } }]
  function synthese(prises) {
    const valides = prises.filter((p) => p && typeof p.indice === "number");
    const indice = valides.length ? Math.round(valides.reduce((t, p) => t + p.indice, 0) / valides.length) : null;
    const dims = {};
    for (const p of prises) for (const [c, ok] of Object.entries((p && p.criteres) || {})) {
      if (!NOMS[c] || ok === null || ok === undefined) continue;
      const d = (dims[c] = dims[c] || { cle: c, nom: NOMS[c], ok: 0, total: 0 });
      d.total++; if (ok) d.ok++;
    }
    const liste = Object.values(dims).map((d) => ({ ...d, pct: Math.round(100 * d.ok / d.total) })).sort((a, b) => b.pct - a.pct || a.cle.localeCompare(b.cle));
    const solides = liste.filter((d) => d.pct >= 67), fragiles = liste.filter((d) => d.pct < 67).sort((a, b) => a.pct - b.pct);
    const pret = indice === null ? null : indice >= 75 && !fragiles.length ? "pret" : indice >= 55 ? "presque" : "encore";
    return { indice, dims: liste, solides, fragiles, priorite: fragiles[0] || null, atelier: fragiles[0] ? REMEDE[fragiles[0].cle] : null, pret };
  }
  const VERDICT = {
    pret: ["Tu es prêt·e.", "Ta voix passe avec assurance. Refais ce test la veille pour te rassurer."],
    presque: ["Tu y es presque.", "Il reste un ou deux points à régler. Les exercices conseillés prennent quelques minutes."],
    encore: ["Il y a du travail, et c'est normal.", "Concentre-toi sur un seul point à la fois, en commençant par le premier ci-dessous."],
  };
  const lireTous = () => { try { const l = JSON.parse(localStorage.getItem(CLE) || "[]"); return Array.isArray(l) ? l : []; } catch (e) { return []; } };
  const enregistrer = (t) => { const l = lireTous().concat(t).slice(-30); try { localStorage.setItem(CLE, JSON.stringify(l)); } catch (e) {} return l; };
  const precedent = (type, avant = Infinity) => lireTous().filter((t) => t.type === type && t.ts < avant).pop() || null;
  const ecart = (nouveau, ancien) => (ancien && nouveau.indice !== null && ancien.indice !== null ? nouveau.indice - ancien.indice : null);

  if (typeof document === "undefined") return { synthese, ecart, NOMS, REMEDE };

  // ---------- Interface ----------
  const { $, esc, ICONES, creerPrise, mascotte } = CV, E = Echange, R = RoutineCalc;
  const s = { test: null, i: 0, prises: [], widget: null };
  let tests = null;
  const charger = async () => tests || (tests = await fetch("data/tests.json").then((r) => { if (!r.ok) throw new Error("tests"); return r.json(); }));

  function rendreChoix(el, liste) {
    const dernier = (t) => { const p = precedent(t.id); return p ? `<span>Dernier test : <strong class="num">${p.indice}</strong>/100, le ${new Date(p.ts).toLocaleDateString("fr-CA", { day: "numeric", month: "long" })}</span>` : ""; };
    el.innerHTML = `<section class="carte-fond test-choix"><h2>Test avant l'oral</h2>
      <p class="hint">Trois questions, comme en vrai. Tu réponds à voix haute, puis tu reçois un retour sur ta façon de parler : assurance, silences, vitesse. Rien n'est envoyé, le son reste sur ton appareil.</p>
      <div class="cartes-ex">${liste.map((t) => `<button type="button" class="carte-ex" data-test="${t.id}"><span class="carte-texte"><strong>${esc(t.titre)}</strong><span>${esc(t.resume)} Durée&nbsp;: ${esc(t.duree)}.</span>${dernier(t)}</span></button>`).join("")}</div></section>`;
  }

  function ouvrir(id) {
    charger().then((l) => {
      const t = l.find((x) => x.id === id) || l[0];
      Object.assign(s, { test: t, i: 0, prises: [] });
      Pages.entrer("test", "C'EST PARTI", () => { $("#test").hidden = false; rendre(); viser(); }, fermer);
    }).catch(() => Pages.aller("accueil"));
  }
  function fermer() {
    if (s.widget) s.widget.arreter();
    s.widget = null; E.libererSons();
    $("#test").hidden = true; $("#testCorps").innerHTML = "";
    Pages.sortir();
    document.dispatchEvent(new CustomEvent("cv:test"));
  }
  const viser = () => { const h = $("#testCorps h2"); if (h) h.focus({ preventScroll: true }); scrollTo(0, 0); };
  const tete = () => `<div class="calib-tete"><h2 tabindex="-1">${esc(s.test.titre)}</h2><button type="button" class="discret" data-act="fermer">Fermer</button></div>`;

  function rendre() {
    if (s.widget) s.widget.arreter();
    E.libererSons();
    const q = s.test.questions[s.i], n = s.test.questions.length, el = $("#testCorps");
    el.innerHTML = `${tete()}
      <ol class="pas" aria-label="Question ${s.i + 1} sur ${n}">${s.test.questions.map((_, k) => `<li class="${s.prises[k] ? "fait" : ""}${k === s.i ? " ici" : ""}"></li>`).join("")}</ol>
      <p class="hint">Question ${s.i + 1} sur ${n}. Réponds comme en vrai, 20 à 60 secondes.</p>
      <div class="etape"><div class="echange">${E.bulleAutre(q.qui, q.autre)}<div class="rep moi"><p class="qui">Toi, à voix haute</p><p class="dit modele">Réponds dans tes mots.</p></div></div>
        <div class="hote-prise"></div><div class="res-prise"></div>
        <div class="guide">${mascotte("parle")}<p class="guide-titre">Un repère</p><p>${esc(q.astuce)}</p></div></div>
      <div class="row nav"><button type="button" data-act="suiv" disabled>${s.i === n - 1 ? "Voir mon bilan" : "Question suivante"}</button></div>`;
    const out = el.querySelector(".res-prise"), suiv = el.querySelector('[data-act="suiv"]');
    s.widget = creerPrise(el.querySelector(".hote-prise"), { maxS: 90, libelle: "Répondre", surAudio: ({ canaux, sr }) => {
      const res = E.analyser(canaux, sr, ""), crit = R.criteres(res);
      s.prises[s.i] = { indice: res.score.indice, criteres: Object.fromEntries(crit.map((c) => [c.cle, c.ok])), hz: Math.round(res.hauteur.medianeHz) };
      // Pas de verdict question par question : on garde l'effet d'un vrai oral, le retour vient à la fin.
      out.innerHTML = `<div class="verdict-etape">${mascotte("reussi")}<p>${ICONES.ok}<span><strong>Bien reçu.</strong> Tu peux refaire cette réponse, ou passer à la suite.</span></p></div>`;
      suiv.disabled = false; suiv.classList.add("main");
      el.querySelector(".pas .ici").classList.add("fait");
      if (typeof Sons !== "undefined") Sons.jouer("presque");
    } });
    el.querySelector('[data-act="fermer"]').addEventListener("click", fermer);
    suiv.addEventListener("click", () => (s.i < n - 1 ? (s.i++, rendre(), viser()) : Rideau.jouer("BILAN", () => { rendreBilan(); viser(); })));
  }

  function rendreBilan() {
    if (s.widget) s.widget.arreter();
    s.widget = null;
    const sy = synthese(s.prises), el = $("#testCorps"), avant = precedent(s.test.id), d = ecart(sy, avant);
    enregistrer({ type: s.test.id, ts: Date.now(), indice: sy.indice, dims: sy.dims.map((x) => ({ cle: x.cle, pct: x.pct })) });
    const [titre, texte] = VERDICT[sy.pret] || ["Pas assez de voix pour conclure.", "Refais le test dans un endroit calme, plus près du micro."];
    const barre = (x) => `<li><span>${esc(x.nom)}</span><i class="barre-dim" role="img" aria-label="${x.pct} %"><b style="width:${x.pct}%"></b></i><strong class="num">${x.pct}%</strong></li>`;
    el.innerHTML = `${tete()}
      <div class="fin-serie">${mascotte(sy.pret === "pret" ? "bravo" : sy.pret === "presque" ? "reussi" : "a-reprendre")}
        <div class="indice-mini num" aria-label="Score ${sy.indice ?? "non calculé"} sur 100">${sy.indice ?? "–"}<small>/100</small><span class="niveau">${Interprete.niveau(sy.indice)}</span>${E.anneau(sy.indice)}</div>
        <div><p class="impression">${esc(titre)}</p><p class="hint">${esc(texte)}</p>
        ${d === null ? "" : `<p class="hint">${d > 0 ? `+${d} points depuis ton dernier test.` : d < 0 ? `${d} points depuis ton dernier test : la fatigue et le stress comptent, refais-le à tête reposée.` : "Même score que ton dernier test."}</p>`}</div></div>
      ${sy.dims.length ? `<h3>Ce que ta voix a montré</h3><ul class="dims">${sy.dims.map(barre).join("")}</ul>` : ""}
      ${sy.solides.length ? `<div class="conseil bien"><h4>${ICONES.ok} Tes points solides</h4><p>${sy.solides.map((x) => esc(x.nom.toLowerCase())).join(", ")}.</p></div>` : ""}
      ${sy.priorite ? `<div class="conseil"><h4>${ICONES.moyen} À reprendre en premier</h4><p>${esc(sy.priorite.nom)} : réussi ${sy.priorite.ok} fois sur ${sy.priorite.total}.</p><button type="button" data-act="atelier">Faire l'exercice conseillé</button></div>` : ""}
      <div class="row nav"><button type="button" data-act="fermer2">Terminer</button><button type="button" class="main" data-act="encore">Refaire le test</button></div>`;
    el.querySelector('[data-act="fermer"]').addEventListener("click", fermer);
    el.querySelector('[data-act="fermer2"]').addEventListener("click", fermer);
    el.querySelector('[data-act="encore"]').addEventListener("click", () => { s.i = 0; s.prises = []; rendre(); viser(); });
    const at = el.querySelector('[data-act="atelier"]');
    if (at) at.addEventListener("click", () => { fermer(); setTimeout(() => Exercices.ouvrir(sy.atelier), 700); });
    if (sy.pret === "pret") E.feter(el);
    else if (typeof Sons !== "undefined") Sons.jouer(sy.pret === "presque" ? "reussi" : "encore");
  }

  async function init() {
    const hote = document.querySelector("#testChoix");
    if (!hote) return;
    const dessiner = () => charger().then((l) => rendreChoix(hote, l)).catch(() => { hote.innerHTML = ""; });
    dessiner();
    document.addEventListener("cv:test", dessiner);
    document.addEventListener("click", (e) => { const b = e.target.closest("[data-test]"); if (b) ouvrir(b.dataset.test); });
  }
  init();
  return { ouvrir, synthese, ecart, NOMS, REMEDE };
})();
if (typeof module !== "undefined") module.exports = TestOral;
