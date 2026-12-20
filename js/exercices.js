// Page Exercices : s'entraîner librement, sans toucher à la routine du jour.
// Une série = 8 phrases (ou les 4 répliques d'une scène), en plein écran. Les scores vont dans l'historique du studio.
const Exercices = (() => {
  const { $, esc, ICONES, creerPrise, mascotte } = CV, { Analyses, Progres } = Donnees, E = Echange, R = RoutineCalc;
  const SERIE = 8;
  const s = { items: [], i: 0, scores: [], widget: null };
  const COURBES = { fin: "M4 8C24 6 38 9 56 24", pause: "M4 14H18M27 14h.1M33 14h.1M42 14H56", debit: "M4 14C14 4 20 4 30 14S46 24 56 14", volume: "M8 9V19M19 5V23M30 5V23M41 5V23M52 6V22", vie: "M4 20C12 20 14 4 22 4S32 24 40 22 50 10 56 12", tics: "M6 8H54M6 20H30", impro: "M10 5H50V19H26L18 25V19H10Z" };
  const picto = (c) => `<svg class="picto" viewBox="0 0 60 28" aria-hidden="true"><path d="${COURBES[c]}"/></svg>`;
  // Atelier conseillé pour chaque point à travailler.
  const REMEDE = { fin: "mots", pause: "silences", debit: "lentement", tics: "reformule", hauteur: "mots", volume: "dernier-mot" };

  // ---------- Bibliothèque : chaque collection a un titre et ses exercices ----------
  const dePhrase = (p) => ({ id: p.id, cat: p.categorie, niveau: p.niveau, autre: p.contexte, modele: p.phrase, conseil: p.objectif, faible: p.version_faible });
  function collections(d) {
    const ateliers = d.ateliers.map((a) => ({ id: a.id, genre: "atelier", titre: a.titre, resume: a.resume, picto: a.cible,
      items: a.items.map((t, k) => ({ id: `${a.id}-${k}`, modele: t, consigne: a.consigne, cible: a.cible, libre: a.libre })) }));
    ateliers.push(
      { id: "reformule", genre: "atelier", titre: "Muscler une phrase molle", resume: "Elle hésite, elle s'excuse. Redis-la en plus solide.", picto: "tics",
        items: d.phrases.map((p) => ({ id: "reformule-" + p.id, cat: p.categorie, niveau: p.niveau, mou: p.version_faible, autre: p.contexte, cache: p.phrase })) },
      { id: "impro", genre: "atelier", titre: "Du tac au tac", resume: "On te lance une phrase, tu réponds sans modèle.", picto: "impro",
        items: d.phrases.filter((p) => !p.contexte.startsWith("(")).map((p) => ({ id: "impro-" + p.id, cat: p.categorie, niveau: p.niveau, autre: p.contexte, cache: p.phrase })) });
    const conversations = R.CATEGORIES.map((c) => ({ id: c, genre: "conversation", titre: R.NOMS_CAT[c], items: d.phrases.filter((p) => p.categorie === c).map(dePhrase) }));
    const scenes = d.scenarios.map((x) => ({ id: x.id, genre: "scene", titre: x.titre, resume: R.NOMS_CAT[x.categorie],
      items: x.repliques.map((r, k) => ({ id: `${x.id}-${k}`, cat: x.categorie, scene: k ? "" : x.mise_en_situation, qui: x.personnage, autre: r.autre, modele: r.reponse, conseil: r.objectif, piege: r.piege })) }));
    return { ateliers, conversations, scenes, toutes: [...ateliers, ...conversations, ...scenes] };
  }
  const melanger = (l) => l.map((x) => [Math.random(), x]).sort((a, b) => a[0] - b[0]).map((x) => x[1]);
  // D'abord ce qui n'est pas encore réussi, du plus facile au plus difficile, dans un ordre qui change à chaque fois.
  function tirer(c, sauf = []) {
    if (c.genre === "scene") return c.items;
    const p = Progres.lire(), rang = (x) => (p[x.id] && p[x.id].ok ? 10 : 0) + (sauf.includes(x.id) ? 20 : 0) + (x.niveau || 0);
    return melanger(c.items).sort((a, b) => rang(a) - rang(b)).slice(0, SERIE);
  }

  // ---------- Page ----------
  let col = null;
  const reussis = (c, p) => c.items.filter((x) => p[x.id] && p[x.id].ok).length;
  function carte(c, p) {
    const n = reussis(c, p);
    return `<button type="button" class="carte-ex" data-ex="${c.id}">
      ${c.picto ? picto(c.picto) : ""}<span class="carte-texte"><strong>${esc(c.titre)}</strong>${c.resume ? `<span>${esc(c.resume)}</span>` : ""}</span>
      <span class="carte-score${n === c.items.length ? " complet" : ""}" aria-label="${n} réussis sur ${c.items.length}">${n}<small>/${c.items.length}</small></span>
      <i class="carte-barre" aria-hidden="true"><b style="width:${100 * n / c.items.length}%"></b></i></button>`;
  }
  async function rendrePage() {
    const el = $("#exercicesListe");
    try { col = col || collections(await E.charger()); }
    catch (e) { el.innerHTML = '<div class="carte-fond">' + mascotte("erreur", "seule") + '<p>Je n\'arrive pas à charger les exercices. Vérifie ta connexion.</p><button type="button" data-reessayer>Réessayer</button></div>'; el.querySelector("button").addEventListener("click", rendrePage); return; }
    const p = Progres.lire(), pr = priorite(), conseil = pr && col.ateliers.find((c) => c.id === REMEDE[pr]);
    const bloc = (titre, sous, liste) => `<section class="carte-fond"><h2>${titre}</h2><p class="hint">${sous}</p><div class="cartes-ex">${liste.map((c) => carte(c, p)).join("")}</div></section>`;
    const r = Routine.duJour();
    el.innerHTML = `<section class="carte-fond carte-routine"><div><h2>Routine du jour</h2><p class="hint" id="routineEtat" role="status">${r.finie ? "C'est fait pour aujourd'hui. Tu peux la refaire, avec les mêmes phrases." : "Le programme complet, environ 10 minutes. C'est elle qui fait monter ta série de jours."}</p>
      <ol class="programme">${r.etapes.map((e) => `<li class="${e.faites === e.total ? "fait" : ""}"><i aria-hidden="true">${e.faites === e.total ? "✓" : ""}</i>${e.nom}${e.total > 1 && e.faites && e.faites < e.total ? ` <small>${e.faites}/${e.total}</small>` : ""}${e.faites === e.total ? '<span class="cache">, fait</span>' : ""}</li>`).join("")}</ol></div>
      <button type="button" class="main grand" data-routine>${r.libelle}</button></section>` + (conseil ? `<section class="carte-fond"><h2>Pour toi, en ce moment</h2><p class="hint">D'après ton dernier bilan.</p><div class="cartes-ex seule">${carte(conseil, p)}</div></section>` : "")
      + bloc("Ateliers", "Un seul point à la fois, en phrases courtes.", col.ateliers)
      + bloc("Conversations", "On te dit quelque chose, tu réponds. Huit phrases par série, jamais les mêmes de suite.", col.conversations)
      + bloc("Scènes", "Quatre répliques d'affilée, et l'autre insiste.", col.scenes);
  }
  function priorite() {
    const l = Donnees.Seances.lire().filter((x) => (x.etapes || []).some((e) => e.criteres)).pop();
    return l ? R.bilan(l, null).priorite.cle : null;
  }

  // ---------- Série ----------
  async function ouvrir(id) {
    if (!col) { try { col = collections(await E.charger()); } catch (e) { Pages.aller("exercices"); return; } }
    const c = id ? col.toutes.find((x) => x.id === id) : melanger(col.toutes.filter((x) => x.genre !== "scene"))[0];
    lancer(c, tirer(c));
  }
  function lancer(c, items) {
    Object.assign(s, { col: c, items, i: 0, scores: [] });
    Pages.entrer("exercice", "C'EST PARTI", () => { $("#exercice").hidden = false; rendre(); viserTitre(); }, fermer);
  }
  function fermer() {
    if (s.widget) s.widget.arreter();
    s.widget = null;
    E.libererSons();
    $("#exercice").hidden = true;
    $("#exerciceCorps").innerHTML = "";
    rendrePage();
    Pages.sortir();
  }
  const viserTitre = () => { const h = $("#exerciceCorps h2"); if (h) h.focus({ preventScroll: true }); scrollTo(0, 0); };
  function aller(i) {
    const faites = s.scores.filter((x) => x && x.indice !== null);
    if (i >= s.items.length && faites.length) return Rideau.jouer("BRAVO", () => { rendreFin(); viserTitre(); }, moyenneScore(faites));
    if (i >= s.items.length) return fermer();
    s.i = Math.max(0, i); rendre(); viserTitre();
  }
  const moyenneScore = (l) => Math.round(l.reduce((t, x) => t + x.indice, 0) / l.length);

  const tete = () => `<div class="calib-tete"><h2 tabindex="-1">${esc(s.col.titre)}</h2><button type="button" class="discret" data-act="fermer">Fermer</button></div>`;
  function contenu(x) {
    if (x.mou) return `<div class="echange">${E.bulleAutre("On te dit", x.autre)}<div class="rep moi mou"><p class="qui">Version molle</p><p class="dit">${esc(x.mou)}</p></div>
        <div class="rep moi"><p class="qui">Toi, à voix haute</p><p class="dit modele">Redis-la en plus solide.</p></div></div>`;
    if (!x.modele) return `<div class="echange">${E.bulleAutre("On te dit", x.autre)}<div class="rep moi"><p class="qui">Toi, à voix haute</p><p class="dit modele">Réponds dans tes mots.</p></div></div>`;
    return `<div class="echange">${E.scene(x.scene)}${x.autre ? E.bulleAutre(x.qui || "On te dit", x.autre) : ""}${E.bulleMoi(x.modele, { titre: x.libre ? "Toi, à voix haute (avec tes détails)" : "Toi, à voix haute" })}</div>`;
  }
  function conseils(x) {
    if (x.cache) return `<div class="guide">${mascotte("parle")}<p class="guide-titre">Comment faire</p><p>${x.mou ? "Enlève les excuses, les « peut-être » et les « euh ». Garde la décision, en une ou deux phrases." : "Prends deux secondes avant de répondre. Une phrase courte suffit, deux au maximum."}</p>
        <button type="button" class="discret" data-modele>Voir une réponse solide</button></div>`;
    const plus = x.piege ? `<p><strong>Évite de :</strong> ${esc(x.piege[0].toLowerCase() + x.piege.slice(1))}</p>` : x.faible ? E.faible(x.faible) : "";
    return E.guide(x.modele, x.conseil || x.consigne, plus);
  }
  function rendre() {
    if (s.widget) s.widget.arreter();
    E.libererSons();
    const x = s.items[s.i], n = s.items.length, el = $("#exerciceCorps"), avant = Progres.lire()[x.id];
    el.innerHTML = `${tete()}
      <ol class="pas" aria-label="Exercice ${s.i + 1} sur ${n}">${s.items.map((_, k) => `<li class="${s.scores[k] ? (s.scores[k].ok ? "bon" : "fait") : ""}${k === s.i ? " ici" : ""}"></li>`).join("")}</ol>
      <p class="hint">${s.i + 1} sur ${n}${x.niveau ? ` · ${["facile", "moyen", "difficile"][x.niveau - 1]}` : ""}${avant ? ` · ton meilleur score : ${avant.score}` : ""}</p>
      <div class="etape">${contenu(x)}<div class="hote-prise"></div><div class="res-prise"></div>${conseils(x)}</div>
      <div class="row nav">${s.i ? '<button type="button" data-act="prec">Précédent</button>' : ""}<button type="button" data-act="suiv">${s.i === n - 1 ? "Terminer" : "Passer"}</button></div>`;
    const zone = el.querySelector(".etape"), out = zone.querySelector(".res-prise"), suiv = el.querySelector('[data-act="suiv"]');
    E.brancherFaible(zone);
    const voir = zone.querySelector("[data-modele]");
    if (voir) voir.addEventListener("click", () => { voir.insertAdjacentHTML("afterend", `<div class="echange">${E.bulleMoi(x.cache, { titre: "Par exemple" })}</div>`); voir.remove(); });
    s.widget = creerPrise(zone.querySelector(".hote-prise"), { maxS: 30, libelle: x.autre ? "Répondre" : "Enregistrer", surAudio: ({ canaux, sr, blob }) => {
      // Avec « tes détails », les mots changent : on ne compare pas au texte affiché.
      const res = E.analyser(canaux, sr, x.libre ? "" : x.modele || ""), crit = R.criteres(res).filter((c) => c.ok !== null && c.cle !== "tics");
      let cible = null;
      if (x.cible) { cible = crit.find((c) => c.cle === x.cible) || R.critereCible(res, x.cible); if (!crit.includes(cible)) crit.unshift(cible); else crit.sort((a, b) => (b === cible) - (a === cible)); }
      const ok = cible ? cible.ok === true : R.reussie(crit), score = res.score.indice;
      out.innerHTML = E.condense(res, blob, { crit, cible });
      E.ajouterGraphe(out, res);
      if (ok) E.feter(out);
      s.scores[s.i] = { indice: score, ok, texte: x.modele || x.autre };
      if (score !== null) Progres.noter(x.id, score, ok);
      noterHistorique(res, x);
      suiv.textContent = s.i === s.items.length - 1 ? "Voir mon résultat" : "Suivant"; suiv.classList.add("main");
      el.querySelector(".pas .ici").classList.add(ok ? "bon" : "fait"); if (ok) el.querySelector(".pas .ici").classList.remove("fait");
      E.viser(out);
    } });
    el.querySelector('[data-act="fermer"]').addEventListener("click", fermer);
    suiv.addEventListener("click", () => aller(s.i + 1));
    const pr = el.querySelector('[data-act="prec"]'); if (pr) pr.addEventListener("click", () => aller(s.i - 1));
  }
  function noterHistorique(res, x) {
    const d = new Date(), fins = res.phrases.filter((p) => p.finEnonce && p.finVoix);
    Analyses.ajouter({ kind: "analyse", ts: d.getTime(), date: Donnees.dateAnalyse(d), nom: "", phrase: (x.modele || `${x.mou ? "Phrase musclée" : "Réponse libre"} à « ${x.autre} »`).slice(0, 160),
      indice: res.score.indice, fins: fins.filter((p) => p.finVoix.direction === "descend").length + "/" + fins.length, hz: Math.round(res.hauteur.medianeHz),
      ecartSt: res.hauteur.ecartSt === undefined ? null : Math.round(res.hauteur.ecartSt * 10) / 10, debit: Math.round(res.debit.articulation * 10) / 10, priorites: res.score.priorites,
      ex: s.col.titre, cat: x.cat });
    document.dispatchEvent(new CustomEvent("cv:histo"));
  }

  function rendreFin() {
    if (s.widget) s.widget.arreter();
    s.widget = null;
    const faites = s.scores.filter((x) => x && x.indice !== null), bons = faites.filter((x) => x.ok).length, moyenne = moyenneScore(faites), el = $("#exerciceCorps");
    el.innerHTML = `${tete()}
      <div class="fin-serie">${mascotte(bons === faites.length ? "bravo" : bons ? "reussi" : "a-reprendre")}<div class="indice-mini num" aria-label="Score moyen ${moyenne} sur 100">${moyenne}<small>/100</small><span class="niveau">${Interprete.niveau(moyenne)}</span>${E.anneau(moyenne)}</div>
        <div><p class="impression">${bons === faites.length ? "Tout est réussi !" : bons ? `${bons} réussi${bons > 1 ? "s" : ""} sur ${faites.length}.` : "Le plus dur est fait : tu as commencé."}</p>
        <p class="hint">${bons === faites.length ? "Passe à quelque chose de plus difficile." : "Les phrases à reprendre reviendront en premier."}</p></div></div>
      <ul class="lignes serie-lignes">${faites.map((x) => `<li>${ICONES[x.ok ? "ok" : "moyen"]}<span>${esc(x.texte)}</span><strong class="num">${x.indice}</strong></li>`).join("")}</ul>
      <div class="row nav"><button type="button" data-act="fermer2">Autre exercice</button><button type="button" class="main" data-act="encore">${s.col.genre === "scene" ? "Rejouer la scène" : "Une autre série"}</button></div>`;
    for (const a of ["fermer", "fermer2"]) el.querySelector(`[data-act="${a}"]`).addEventListener("click", fermer);
    el.querySelector('[data-act="encore"]').addEventListener("click", () => { s.items = tirer(s.col, s.items.map((x) => x.id)); s.scores = []; s.i = 0; rendre(); viserTitre(); });
    if (bons) E.feter(el);
  }

  function init() {
    const page = document.querySelector('[data-page="exercices"]');
    if (!page.hidden) rendrePage();
    document.addEventListener("cv:routine", () => { if (!page.hidden) rendrePage(); }); // reçue d'un autre appareil
    document.addEventListener("cv:page", (e) => { if (e.detail === "exercices") rendrePage(); });
    document.addEventListener("click", (e) => { const b = e.target.closest("[data-ex]"); if (b) ouvrir(b.dataset.ex); else if (e.target.closest("[data-routine]")) Routine.demarrer(); });
    $("#auHasard").addEventListener("click", () => ouvrir());
  }
  init();
  return { ouvrir, REMEDE };
})();
