// Page Progrès : tableau de bord et journal. Réunit la routine, les exercices et le studio.
// TableauCalc : calculs purs (tests/test-tableau.js). Tableau : affichage.
const TableauCalc = ((R, I) => {
  const FL = { fin: "Voix posée à la fin", pause: "Silences", hauteur: "Voix détendue", debit: "Vitesse tranquille", tics: "Mots qui portent" };
  // Atelier qui travaille chaque critère.
  const REMEDE = { fin: "mots", pause: "silences", debit: "lentement", tics: "reformule", hauteur: "mots" };
  const existe = (v) => v !== null && v !== undefined && !Number.isNaN(v);
  const moyenne = (l) => { const v = l.map((x) => x.indice).filter(existe); return v.length ? Math.round(v.reduce((a, b) => a + b, 0) / v.length) : null; };

  // Toutes les prises au même format : { ts, jour, indice, texte, souci, cat, crit, seance | ex }
  function prises(seances, analyses) {
    const l = [];
    for (const se of seances) for (const e of se.etapes || []) {
      const p = (se.prises || []).find((x) => x.ts === e.ts) || {};
      l.push({ ts: e.ts > 1e11 ? e.ts : se.debut || 0, jour: se.date, indice: e.indice, texte: e.texte || p.texte || (e.type === "echelle" ? "L'échelle : question, plate, affirmée" : e.type === "scenario" ? "Ta réplique dans la scène" : "Phrase du jour"),
        souci: (e.priorites || []).length ? I.historique(e) : "", cat: e.categorie || null, crit: e.criteres || {}, seance: se.id });
    }
    for (const a of analyses) {
      const [d, t] = String(a.fins || "0/0").split("/").map(Number), c = {};
      if (t) c.fin = d === t;
      if (existe(a.ecartSt)) c.hauteur = a.ecartSt <= R.SEUILS.hauteurSt;
      if (a.debit) c.debit = a.debit < R.SEUILS.articulation;
      l.push({ ts: a.ts, jour: R.jourCle(new Date(a.ts)), indice: a.indice, texte: a.phrase || a.nom || "Prise sans texte", souci: (a.priorites || []).length ? I.historique(a) : "", cat: a.cat || null, crit: c, ex: a.ex || "" });
    }
    return l.filter((x) => existe(x.indice)).sort((a, b) => a.ts - b.ts);
  }

  // Les n derniers jours (aujourd'hui compris) et les n jours d'avant ; n = 0 : tout, sans comparaison.
  function periode(l, n, auj) {
    if (!n) return { ici: l, avant: [] };
    const fin = R.numJour(auj), age = (x) => fin - R.numJour(x.jour);
    return { ici: l.filter((x) => age(x) >= 0 && age(x) < n), avant: l.filter((x) => age(x) >= n && age(x) < 2 * n) };
  }

  // Un point par jour, ou par semaine (datée de son premier jour pratiqué) au-delà de 60 jours.
  function points(l) {
    if (!l.length) return [];
    const j = (x) => R.numJour(x.jour), semaine = j(l[l.length - 1]) - j(l[0]) > 60, g = new Map();
    for (const x of l) { const k = semaine ? Math.floor((j(x) + 3) / 7) : j(x); if (!g.has(k)) g.set(k, []); g.get(k).push(x); }
    return [...g.values()].map((v) => ({ jour: v[0].jour, num: j(v[0]), semaine, indice: moyenne(v), n: v.length })).sort((a, b) => a.num - b.num);
  }

  // Taux de réussite de chaque critère, avec l'écart en points par rapport à la période d'avant (5 prises au moins de chaque côté).
  function criteres(ici, avant) {
    const taux = (l, c) => { const v = l.map((x) => x.crit[c]).filter((x) => x === true || x === false); return { n: v.length, t: v.length ? Math.round(100 * v.filter(Boolean).length / v.length) : null }; };
    return Object.keys(FL).map((c) => { const a = taux(ici, c), b = taux(avant, c); return { cle: c, nom: FL[c], taux: a.t, n: a.n, ecart: a.n >= 5 && b.n >= 5 ? a.t - b.t : null }; })
      .filter((x) => x.n).sort((a, b) => b.taux - a.taux);
  }
  const situations = (l) => R.CATEGORIES.map((c) => { const v = l.filter((x) => x.cat === c); return { cat: c, nom: R.NOMS_CAT[c], n: v.length, indice: moyenne(v) }; });

  // Journal : par jour (le plus récent d'abord), puis par bloc : une routine, une série d'exercices ou des prises au studio.
  function journal(l) {
    const jours = new Map();
    for (const x of l) {
      if (!jours.has(x.jour)) jours.set(x.jour, []);
      const b = jours.get(x.jour), cle = x.seance !== undefined ? "s" + x.seance : "e" + x.ex, der = b[b.length - 1];
      const bloc = x.seance !== undefined ? b.find((y) => y.cle === cle) : der && der.cle === cle ? der : null;
      if (bloc) bloc.prises.push(x); else b.push({ cle, seance: x.seance, titre: x.seance !== undefined ? "Routine du jour" : x.ex || "Prises libres", ts: x.ts, prises: [x] });
    }
    return [...jours].sort((a, b) => R.numJour(b[0]) - R.numJour(a[0])).map(([jour, blocs]) => {
      const tout = blocs.flatMap((b) => b.prises);
      return { jour, indice: moyenne(tout), n: tout.length, reussies: tout.filter((x) => x.indice >= 70).length, blocs: blocs.map((b) => Object.assign(b, { indice: moyenne(b.prises) })).reverse() };
    });
  }
  // Conseils tirés des scores. Chaque règle a sa condition et un minimum de prises ; trois conseils au plus,
  // du plus urgent au moins urgent, dont une bonne nouvelle s'il y en a une.
  const CONSEILS = {
    fin: ["Pose ta voix à la fin", "Ta voix remonte ou reste en l'air trop souvent. Sur ton dernier mot, imagine que tu déposes un verre sur la table."],
    pause: ["Ose le silence", "Tu enchaînes trop vite après ta décision. Dis ta phrase, compte « un, deux » dans ta tête, puis continue."],
    hauteur: ["Relâche avant de parler", "Ta voix monte plus haut que d'habitude, souvent à cause du stress. Souffle longuement et relâche les épaules avant chaque prise."],
    debit: ["Ralentis", "Tu parles vite, comme pour en finir. Vise une vitesse qui te semble un peu trop lente : à l'écoute, elle sera juste."],
    tics: ["Enlève les petits mots", "« Juste », « genre », « je pense »… Ils enlèvent du poids. Remplace-les par un silence."],
  };
  function conseils(tout, n, auj) {
    const { ici, avant } = periode(tout, n, auj), c = criteres(ici, avant).filter((x) => x.n >= 5), out = [], bon = [];
    const t = (cle) => { const x = c.find((y) => y.cle === cle); return x ? x.taux : null; }, bas = (cle, v = 60) => t(cle) !== null && t(cle) < v;
    const dire = (titre, texte, ex) => out.push({ titre, texte, ex });
    if (!tout.length) return [];
    const repos = R.numJour(auj) - R.numJour(tout[tout.length - 1].jour);
    if (repos >= 3) dire("On s'y remet doucement", `Ta dernière prise date d'il y a ${repos} jours. Un seul atelier de trois minutes suffit pour repartir.`, "mots");
    if (ici.length < 8) { dire("Encore quelques prises", `J'en ai ${ici.length} sur cette période. À partir de 8, mes conseils seront vraiment faits pour toi.`, repos >= 3 ? null : "mots"); return out; }
    const pire = c[c.length - 1], traites = [];
    // Deux faiblesses qui vont ensemble ont souvent la même cause.
    if (bas("fin") && bas("hauteur")) { dire("C'est le stress qui parle", "Ta voix monte et ne redescend pas à la fin : les deux viennent souvent de la tension. Expire au complet, attends une seconde, puis parle.", "mots"); traites.push("fin", "hauteur"); }
    else if (bas("debit") && bas("pause")) { dire("Prends ta place", "Tu parles vite et tu sautes les silences, comme si tu dérangeais. Tu as le droit de prendre du temps : deux phrases courtes, un vrai vide entre les deux.", "silences"); traites.push("debit", "pause"); }
    else if (pire && pire.taux < 80) { dire(CONSEILS[pire.cle][0], `${CONSEILS[pire.cle][1]} Pour l'instant, c'est réussi ${pire.taux} % du temps.`, REMEDE[pire.cle]); traites.push(pire.cle); }
    const chute = c.filter((x) => x.ecart !== null && x.ecart <= -10 && !traites.includes(x.cle)).sort((a, b) => a.ecart - b.ecart)[0];
    if (chute) dire(`${FL[chute.cle]} : ça glisse`, `C'était plus solide avant (${-chute.ecart} points de moins). Une série là-dessus, et ça revient vite.`, REMEDE[chute.cle]);
    // Début et fin de série : il faut au moins quatre blocs de quatre prises.
    const blocs = journal(ici).flatMap((j) => j.blocs).filter((b) => b.prises.length >= 4);
    if (blocs.length >= 4) {
      const tete = moyenne(blocs.map((b) => b.prises[0])), reste = moyenne(blocs.flatMap((b) => b.prises.slice(1))), queue = moyenne(blocs.flatMap((b) => b.prises.slice(-2))), avantQ = moyenne(blocs.flatMap((b) => b.prises.slice(0, -2)));
      if (reste - tete >= 8) dire("Tu démarres à froid", `Ta première prise vaut en moyenne ${reste - tete} points de moins que les suivantes. Avant un appel important, échauffe ta voix deux minutes.`, "mots");
      else if (avantQ - queue >= 8) dire("Arrête-toi plus tôt", `Tes dernières prises baissent de ${avantQ - queue} points. Fais des séries plus courtes, et bois une gorgée d'eau.`);
    }
    const sit = situations(ici).filter((x) => x.n >= 4).sort((a, b) => a.indice - b.indice), d = sit[0], h = sit[sit.length - 1];
    if (sit.length > 1 && h.indice - d.indice >= 10) dire(`${d.nom} : ton défi`, `Tu fais ${d.indice} ici, contre ${h.indice} pour « ${h.nom[0].toLowerCase() + h.nom.slice(1)} ». Garde la même voix, change seulement les mots.`, d.cat);
    const mat = ici.filter((x) => new Date(x.ts).getHours() < 12), soir = ici.filter((x) => new Date(x.ts).getHours() >= 17);
    if (mat.length >= 8 && soir.length >= 8 && Math.abs(moyenne(mat) - moyenne(soir)) >= 8) { const m = moyenne(mat) > moyenne(soir); dire(m ? "Ta voix est meilleure le matin" : "Ta voix est meilleure le soir", `${Math.abs(moyenne(mat) - moyenne(soir))} points d'écart. Si tu peux choisir, place tes conversations difficiles ${m ? "avant midi" : "en fin de journée"}.`); }
    // Bonnes nouvelles
    const gain = c.filter((x) => x.ecart >= 10).sort((a, b) => b.ecart - a.ecart)[0];
    if (moyenne(ici) >= 85) bon.push({ titre: "Passe au niveau suivant", texte: `${moyenne(ici)} de moyenne : le modèle ne t'apprend plus grand-chose. Essaie de répondre dans tes mots.`, ex: "impro", bien: true });
    else if (gain) bon.push({ titre: `${FL[gain.cle]} : ça paie`, texte: `${gain.ecart} points de plus que la période d'avant. Garde exactement ça.`, bien: true });
    else if (c.length && c[0].taux >= 80) bon.push({ titre: `Ta force : ${FL[c[0].cle][0].toLowerCase() + FL[c[0].cle].slice(1)}`, texte: `Réussi ${c[0].taux} % du temps. Appuie-toi là-dessus quand c'est difficile.`, bien: true });
    return [...out.slice(0, bon.length ? 2 : 3), ...bon];
  }
  return { prises, periode, points, criteres, situations, journal, moyenne, conseils };
})(typeof module !== "undefined" && typeof require !== "undefined" ? require("./routine.js") : RoutineCalc, typeof module !== "undefined" && typeof require !== "undefined" ? require("./interprete.js") : Interprete);
if (typeof module !== "undefined") module.exports = TableauCalc;

const Tableau = typeof document === "undefined" ? null : (() => {
  const { $, esc } = CV, C = TableauCalc, R = RoutineCalc;
  const etat = { jours: 30, ouverts: null, combien: 7, longs: new Set() };
  const s = (n) => (n > 1 ? "s" : "");
  const date = (cle) => { const [a, m, j] = cle.split("-").map(Number); return new Date(a, m - 1, j, 12); };
  const court = (cle) => date(cle).toLocaleDateString("fr-CA", { day: "numeric", month: "short" });
  const nomJour = (cle) => { const d = R.numJour(R.jourCle()) - R.numJour(cle); if (d === 0) return "Aujourd'hui"; if (d === 1) return "Hier"; const t = date(cle).toLocaleDateString("fr-CA", { weekday: "long", day: "numeric", month: "long" }); return t[0].toUpperCase() + t.slice(1); };
  const pastille = (i) => `<span class="pastille num ${i === null ? "" : i >= 70 ? "bien" : i >= 50 ? "moyen" : "bas"}" aria-label="${i ?? "pas de score"}${i === null ? "" : " sur 100"}">${i ?? "–"}</span>`;
  const ecart = (v, unite) => (v === null ? "" : `<span class="ecart ${v > 0 ? "plus" : v < 0 ? "moins" : ""}">${v > 0 ? "▲ +" + v : v < 0 ? "▼ −" + -v : "="}${unite ? " " + unite : ""}</span>`);

  function tuile(titre, valeur, unite, bas) { return `<div class="tuile"><p>${titre}</p><strong class="num">${valeur}${unite ? `<small>${unite}</small>` : ""}</strong><span>${bas}</span></div>`; }

  // ---------- Courbe du score ----------
  function courbe(pts) {
    const a = pts[0].num, b = pts[pts.length - 1].num, X = (p) => (b === a ? 50 : 3 + 94 * (p.num - a) / (b - a)), Y = (v) => 100 - v;
    const ligne = pts.map((p, k) => `${k ? "L" : "M"}${X(p).toFixed(2)} ${Y(p.indice)}`).join(""), der = pts[pts.length - 1];
    return `<div class="courbe" tabindex="0" role="group" aria-label="Score moyen ${pts[0].semaine ? "par semaine" : "par jour"}, de ${pts[0].indice} le ${court(pts[0].jour)} à ${der.indice} le ${court(der.jour)}. Flèches gauche et droite pour lire chaque point.">
      <div class="trace">
        ${[0, 50, 100].map((v) => `<i class="grille" style="top:${Y(v)}%"><b>${v}</b></i>`).join("")}<i class="grille but" style="top:30%"><b>70</b></i>
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">${pts.length > 1 ? `<path class="aire" d="${ligne}L${X(der)} 100L${X(pts[0])} 100Z"/><path class="ligne" d="${ligne}"/>` : ""}</svg>
        ${pts.map((p, k) => (pts.length <= 31 || k === pts.length - 1 ? `<i class="pt" style="left:${X(p)}%;top:${Y(p.indice)}%"></i>` : "")).join("")}
        <i class="pt vise" hidden></i><div class="bulle-info" role="status" hidden></div>
      </div>
      <div class="dates" aria-hidden="true">${b === a ? `<span style="margin:auto">${court(der.jour)}</span>` : `<span>${court(pts[0].jour)}</span><span>${court(der.jour)}</span>`}</div></div>`;
  }
  function animerCourbe(el, pts) {
    if (!el) return;
    const t = el.querySelector(".trace"), info = t.querySelector(".bulle-info"), vise = t.querySelector(".vise"), a = pts[0].num, b = pts[pts.length - 1].num;
    const X = (p) => (b === a ? 50 : 3 + 94 * (p.num - a) / (b - a));
    let k = -1;
    const cacher = () => { info.hidden = vise.hidden = true; k = -1; };
    const montrer = (i) => {
      k = Math.max(0, Math.min(pts.length - 1, i));
      const p = pts[k], x = X(p);
      vise.hidden = info.hidden = false;
      Object.assign(vise.style, { left: x + "%", top: 100 - p.indice + "%" });
      info.innerHTML = `<strong>${p.indice} sur 100</strong>${p.semaine ? "semaine du " : ""}${court(p.jour)} · ${p.n} prise${s(p.n)}`;
      Object.assign(info.style, { left: x + "%", top: 100 - p.indice + "%", translate: `${x < 25 ? "-12px" : x > 75 ? "calc(-100% + 12px)" : "-50%"} ${p.indice > 60 ? "16px" : "calc(-100% - 14px)"}` });
    };
    const viser = (e) => { const r = t.getBoundingClientRect(), x = 100 * (e.clientX - r.left) / r.width; montrer(pts.reduce((m, p, i) => (Math.abs(X(p) - x) < Math.abs(X(pts[m]) - x) ? i : m), 0)); };
    t.addEventListener("pointermove", viser); t.addEventListener("pointerdown", viser);
    el.addEventListener("pointerleave", (e) => { if (e.pointerType === "mouse") cacher(); });
    el.addEventListener("keydown", (e) => { const d = { ArrowLeft: -1, ArrowRight: 1 }[e.key]; if (d) { e.preventDefault(); montrer(k < 0 ? pts.length - 1 : k + d); } else if (e.key === "Escape") cacher(); });
    el.addEventListener("blur", cacher);
  }

  // ---------- Tableau de bord ----------
  function bord(tout, seances) {
    const el = $("#progression"), auj = R.jourCle();
    if (!tout.length) {
      el.innerHTML = CV.mascotte("pause", "seule") + '<p class="muted">Rien encore. Fais ta première routine ou un exercice, et tu verras ici ton score, tes points forts et quoi travailler.</p><div class="row" style="margin-top:14px"><a class="btn" href="#exercices" data-aller="exercices">Choisir un exercice</a></div>';
      return;
    }
    const { ici, avant } = C.periode(tout, etat.jours, auj), moy = C.moyenne(ici), moyAvant = C.moyenne(avant), de = avant.length >= 5 && moy !== null ? moy - moyAvant : null;
    const crit = C.criteres(ici, avant), faible = crit.length && crit[crit.length - 1].taux < 80 ? crit[crit.length - 1] : null, pts = C.points(ici), sit = C.situations(ici), vues = sit.filter((x) => x.n).sort((a, b) => b.indice - a.indice), jamais = sit.filter((x) => !x.n);
    const serie = R.serie(seances, auj), jours = new Set(ici.map((x) => x.jour)).size, nomPeriode = { 7: "les 7 jours d'avant", 30: "les 30 jours d'avant" }[etat.jours];
    const phrase = de === null ? (faible ? "Voilà où tu en es." : "Tout va dans le bon sens.") : de >= 3 ? `Tu montes : ${de} points de plus qu'avant.` : de <= -3 ? "Un petit creux. Ça arrive, continue." : "Tu tiens ton niveau.";
    el.innerHTML = `<div class="filtre" role="group" aria-label="Période">${[[7, "7 jours"], [30, "30 jours"], [0, "Tout"]].map(([n, t]) => `<button type="button" data-jours="${n}" aria-pressed="${etat.jours === n}">${t}</button>`).join("")}</div>
      ${!ici.length ? CV.mascotte("pause", "seule") + '<p class="muted">Aucune prise sur cette période. Choisis une période plus longue, ou fais un exercice.</p>' : `
      <p class="constat">${phrase}</p>
      <div class="tuiles">
        ${tuile("Score moyen", moy, "/100", de === null ? esc(Interprete.niveau(moy)) : ecart(de, "points"))}
        ${tuile("Routine", serie, ` jour${s(serie)}`, "de suite")}
        ${tuile("Jours de pratique", jours, etat.jours ? `/${etat.jours}` : "", etat.jours ? "sur la période" : "en tout")}
        ${tuile("Prises", ici.length, "", `${ici.filter((x) => x.indice >= 70).length} à 70 ou plus`)}
      </div>
      <h3>Ce que je te conseille</h3>
      <div class="conseils">${C.conseils(tout, etat.jours, auj).map((x) => `<div class="conseil${x.bien ? " bien" : ""}"><h4>${CV.ICONES[x.bien ? "ok" : "moyen"]}${esc(x.titre)}</h4><p>${esc(x.texte)}</p>${x.ex ? `<button type="button" data-ex="${x.ex}">M'exercer</button>` : ""}</div>`).join("")}</div>
      <h3>Ton score</h3>
      <p class="hint">Moyenne ${pts[0].semaine ? "de chaque semaine" : "de chaque jour"}. Vise au-dessus de la ligne des 70.</p>
      ${courbe(pts)}
      <div class="deux">
        <div><h3>Ce que tu maîtrises</h3><p class="hint">Combien de fois c'était réussi${crit.some((x) => x.ecart !== null) ? `, comparé ${nomPeriode.replace(/^les/, "aux")}` : ""}.</p>
          ${crit.map((x) => `<div class="jauge${x === faible ? " faible-j" : ""}"><span>${esc(x.nom)}</span>${ecart(x.ecart, "")}<b class="num">${x.taux} %</b><i><u style="width:${x.taux}%"></u></i></div>`).join("")}</div>
        <div><h3>Selon la situation</h3><p class="hint">Ton score moyen. Touche une ligne pour t'exercer.</p>
          ${vues.map((x) => `<button type="button" class="jauge" data-ex="${x.cat}"><span>${esc(x.nom)} <small>${x.n} prise${s(x.n)}</small></span><b class="num">${x.indice}</b><i><u style="width:${x.indice}%"></u></i></button>`).join("")}
          ${jamais.length ? `<p class="hint jamais">${vues.length ? "Pas pratiqué sur cette période" : "À essayer"} :</p><div class="puces">${jamais.map((x) => `<button type="button" data-ex="${x.cat}">${esc(x.nom)}</button>`).join("")}</div>` : ""}</div>
      </div>`}
      <div class="row"><button type="button" id="pdfProgres">Mon rapport PDF</button></div>`;
    animerCourbe(el.querySelector(".courbe"), pts);
    el.querySelectorAll("[data-jours]").forEach((b) => b.addEventListener("click", () => { etat.jours = +b.dataset.jours; rendre(); el.querySelector(`[data-jours="${etat.jours}"]`).focus(); }));
    Rapport.brancher(el.querySelector("#pdfProgres"), () => Rapport.progres());
  }

  // ---------- Journal ----------
  const COURT = 4;
  function bloc(b, seances) {
    const se = b.seance !== undefined ? seances.find((x) => x.id === b.seance) : null, cle = b.cle + b.ts, long = etat.longs.has(cle);
    const heure = new Date(b.ts).toLocaleTimeString("fr-CA", { hour: "2-digit", minute: "2-digit" }), bil = se && R.bilan(se, null).priorite;
    // À reprendre d'abord : c'est ce qu'on vient chercher ici.
    const l = b.prises.slice().sort((x, y) => x.indice - y.indice), vus = long ? l : l.slice(0, COURT);
    return `<div class="bloc"${se ? ` data-seance="${esc(se.id)}"` : ""}>
      <div class="bloc-tete"><p><strong>${esc(b.titre)}</strong><span>${heure} · ${b.prises.length} prise${s(b.prises.length)}${se && !se.termine ? " · non terminée" : ""}</span></p>${pastille(b.indice)}</div>
      ${bil && bil.cle ? `<p class="retenir"><strong>À retenir :</strong> ${esc(bil.titre[0].toLowerCase() + bil.titre.slice(1))}.</p>` : ""}
      <ul>${vus.map((x) => `<li>${pastille(x.indice)}<span>${esc(x.texte)}${x.indice < 70 && x.souci ? `<small>${esc(x.souci)}</small>` : ""}</span></li>`).join("")}</ul>
      ${l.length > COURT ? `<button type="button" class="discret" data-long="${esc(cle)}" aria-expanded="${long}">${long ? "Voir moins" : `Voir les ${l.length - COURT} autres`}</button>` : ""}
      ${se && BilanDetail.disponible(se) ? `<div class="row"><button type="button" class="pdf">Rapport PDF</button><button type="button" class="detail">Copier le bilan</button><button type="button" class="partager" hidden>Partager</button></div>${Routine.PIED_COPIE}` : ""}
    </div>`;
  }
  function dessinerJournal(tout, seances) {
    const el = $("#histo"), jours = C.journal(tout);
    if (!jours.length) { el.innerHTML = '<p class="muted">Tes prises s\'afficheront ici, jour par jour.</p>'; return; }
    if (!etat.ouverts) etat.ouverts = new Set([jours[0].jour]);
    el.innerHTML = jours.slice(0, etat.combien).map((j) => `<details class="jour" data-jour="${j.jour}"${etat.ouverts.has(j.jour) ? " open" : ""}>
        <summary><span><strong>${esc(nomJour(j.jour))}</strong><small>${[...new Set(j.blocs.map((b) => esc(b.titre)))].join(", ")} · ${j.reussies} sur ${j.n} à 70 ou plus</small></span>${pastille(j.indice)}</summary>
        ${j.blocs.map((b) => bloc(b, seances)).join("")}</details>`).join("")
      + (jours.length > etat.combien ? `<div class="row" style="margin-top:14px"><button type="button" data-plus>Voir les jours d'avant</button></div>` : "");
    el.querySelectorAll(".jour").forEach((d) => d.addEventListener("toggle", () => etat.ouverts[d.open ? "add" : "delete"](d.dataset.jour)));
    el.querySelectorAll("[data-long]").forEach((b) => b.addEventListener("click", () => { const k = b.dataset.long; etat.longs[etat.longs.has(k) ? "delete" : "add"](k); rendre(); const n = [...el.querySelectorAll("[data-long]")].find((x) => x.dataset.long === k); if (n) n.focus({ preventScroll: true }); }));
    const plus = el.querySelector("[data-plus]");
    if (plus) plus.addEventListener("click", () => { const n = etat.combien; etat.combien += 14; rendre(); el.querySelectorAll(".jour summary")[n].focus(); });
    el.querySelectorAll(".bloc[data-seance]").forEach((z) => {
      const b = z.querySelector(".detail"), se = seances.find((x) => String(x.id) === z.dataset.seance);
      if (!b) return;
      const prec = () => Routine.precedente(se), texte = () => BilanDetail.texteDetaille(se, prec());
      Routine.brancherCopie(z, b, texte);
      Routine.brancherPartage(z, texte);
      Rapport.brancher(z.querySelector(".pdf"), () => Rapport.seance(se, prec()));
    });
  }

  function rendre() {
    const seances = Routine.lireSessions().filter((x) => (x.etapes || []).length), tout = C.prises(seances, window.CoachVoix.etat.histo);
    bord(tout, seances);
    dessinerJournal(tout, seances);
  }
  rendre();
  for (const e of ["cv:routine", "cv:tableau"]) document.addEventListener(e, rendre);
  document.addEventListener("cv:page", (e) => { if (e.detail === "progres") rendre(); }); // « Aujourd'hui » change à minuit
  return { rendre };
})();
