// Bilan détaillé de la routine : détail de chaque prise et texte à copier. Calculs purs, sans DOM.
// Testable sous Node : tests/test-bilan.js.
const BilanDetail = (() => {
  const noeud = typeof module !== "undefined" && typeof require !== "undefined";
  // Lus au moment de l'appel : routine.js est chargé après ce fichier.
  const routine = () => (noeud ? require("./routine.js") : RoutineCalc);
  const clair = () => (noeud ? require("./interprete.js") : Interprete);
  const seuils = () => (noeud ? require("./analyse.js").REP : REP);

  const arrondi = (v, n) => (v === null || v === undefined || Number.isNaN(v) ? null : Math.round(v * 10 ** n) / 10 ** n);
  const existe = (v) => v !== null && v !== undefined && !Number.isNaN(v);

  // ---------- Détail d'une prise : nombres arrondis et texte, jamais le son ni les courbes ----------
  // meta : { cle, etape, position, total, consigne, id, categorie, niveau, contexte, texte, source }
  function detailPrise(res, meta, ts = Date.now()) {
    const R = routine(), S = seuils(), crit = R.criteres(res), der = res.phrases[res.phrases.length - 1];
    const mots = {};
    if (res.texte) for (const c of Object.values(res.texte.marqueurs)) for (const [m, n] of Object.entries(c)) mots[m] = (mots[m] || 0) + n;
    const chute = der ? arrondi(der.chute, 1) : null;
    const criteres = crit.map((c) => ({ cle: c.cle, ok: c.ok }));
    for (const cle of ["pause", "tics"]) if (!criteres.some((c) => c.cle === cle)) criteres.push({ cle, ok: null });
    criteres.push({ cle: "volume", ok: chute === null ? null : der.chute < S.chuteDb });
    return Object.assign({}, meta, {
      ts,
      mesures: {
        indice: res.score.indice,
        phrases: res.phrases.map((p) => ({ dir: p.finVoix ? p.finVoix.direction : null, st: p.finVoix ? arrondi(p.finVoix.variation, 1) : null, enonce: !!p.finEnonce })),
        hz: arrondi(res.hauteur.medianeHz, 0), ecartSt: arrondi(res.hauteur.ecartSt, 1),
        articulation: arrondi(res.debit.articulation, 1), pause: arrondi(res.pauseDecision, 2), chuteDb: chute,
        tics: res.texte ? Object.entries(mots).map(([mot, n]) => ({ mot, n })) : null,
        monotone: res.hauteur.variabilite < S.varBasse, variabiliteSt: arrondi(res.hauteur.variabilite, 1),
      },
      criteres, reussie: R.reussie(crit),
    });
  }

  // ---------- Texte du bilan détaillé ----------
  const INDISPONIBLE = "Détail non disponible pour cette séance";
  const FLECHE = { descend: "↘", plat: "→", monte: "↗" };
  const ETAPES = { echauffement: "Échauffement", echelle: "Échelle", phrases: "Phrases du jour", scenario: "Mini-scénario" };
  const CONSIGNES = { question: "comme une question", plate: "plate", affirmee: "affirmée", texte: "lecture", comptage: "comptage", spontane: "parole spontanée" };
  const ECHECS = { fin: "Fin qui monte ou reste plate", pause: "Pause après la décision sous 0,7 s ou absente", hauteur: "Hauteur à plus de 1 demi-ton au-dessus de la voix posée",
    debit: "Débit de 5,5 syllabes/s ou plus", tics: "Tics ou mots qui affaiblissent dans le texte", volume: "Dernier mot qui s'éteint (6 dB de moins ou plus)", echelle: "Échelle : l'affirmée n'est pas celle qui descend le plus" };
  const REUSSITES = { fin: "Fin qui descend", pause: "Pause d'au moins 0,7 s après la décision", hauteur: "Hauteur proche de la voix posée", debit: "Débit sous 5,5 syllabes/s",
    tics: "Aucun tic dans le texte", volume: "Volume tenu jusqu'au dernier mot", echelle: "Échelle : l'affirmée descend le plus" };

  const nb = (v, n = 1) => (existe(v) ? v.toFixed(n).replace(".", ",").replace("-", "−") : "non mesuré");
  const signe = (v, n = 1) => (existe(v) ? (v > 0 ? "+" : "") + nb(v, n) : "non mesuré");
  const jourLong = (d) => new Date(d).toLocaleDateString("fr-CA", { day: "numeric", month: "long", year: "numeric" }).replace(/^1 /, "1er ");
  const pluriel = (n, mot) => `${n} ${mot}${n > 1 ? "s" : ""}`;
  const finTexte = (p) => (p && p.dir ? `${FLECHE[p.dir]} ${signe(p.st)} st` : "non mesurée");
  const derniereFin = (p) => p.mesures.phrases.filter((x) => x.enonce && x.dir).pop() || null;
  const critere = (p, cle) => { const c = p.criteres.find((x) => x.cle === cle); return c ? c.ok : null; };
  const disponible = (session) => !!(session && (session.prises || []).some((p) => p.etape !== "calibration"));
  // Les prises « question » et « plate » de l'échelle sont ratées exprès : elles ne comptent pas dans les critères.
  const notee = (p) => p.etape !== "echelle" || p.consigne === "affirmee";
  const titre = (p) => `[${ETAPES[p.etape] || p.etape}${p.total > 1 ? ` ${p.position}/${p.total}` : ""}]`;
  const dit = (p) => (p.texte ? `« ${p.texte} »` : "réponse libre (texte non fourni)");

  function ligneMesures(p) {
    const m = p.mesures, note = notee(p);
    const bout = (cle, texte, raison) => { const ok = critere(p, cle); return ok === null ? `— ${texte}${raison ? ` (${raison})` : ""}` : note ? `${ok ? "✓" : "✗"} ${texte}` : texte; };
    const tics = m.tics && m.tics.length ? "tics : " + m.tics.map((t) => `« ${t.mot} » ×${t.n}`).join(", ") : "aucun tic";
    const pause = existe(m.pause) ? `pause ${nb(m.pause, 2)} s` : critere(p, "pause") === false ? "aucune vraie pause entendue" : "pause";
    const l = [
      bout("debit", `débit ${nb(m.articulation)} syllabes/s`),
      bout("fin", `fin ${finTexte(derniereFin(p))}`),
      bout("hauteur", `hauteur ${nb(m.hz, 0)} Hz` + (existe(m.ecartSt) ? ` (${signe(m.ecartSt)} st)` : ""), "voix posée non calibrée"),
      bout("pause", pause, "un seul énoncé"),
      bout("volume", `volume du dernier mot${existe(m.chuteDb) ? ` ${signe(-m.chuteDb || 0)} dB` : ""}`, "non mesuré : phrase trop courte"),
      m.tics ? bout("tics", tics) : "— tics (texte non fourni)",
    ];
    if (m.monotone) l.push(`voix monotone (variation ${nb(m.variabiliteSt)} st)`);
    return l.join(" · ");
  }

  // session : avec son détail. precedente : la séance d'avant, pour les lignes du bilan court (ou null).
  function texteDetaille(session, precedente = null) {
    if (!disponible(session)) return `Routine Coach voix du ${session ? session.date : "?"}\n${INDISPONIBLE}`;
    const R = routine(), b = R.bilan(session, precedente), L = [];
    const prises = session.prises.filter((p) => p.etape !== "calibration"), gardees = prises.filter((p) => p.gardee), notees = gardees.filter(notee);
    const ech = (session.etapes || []).find((e) => e.cle === "echelle");
    const resultatEchelle = (p) => (p.etape === "echelle" && p.consigne === "affirmee" && ech && ech.ts === p.ts && ech.criteres ? ech.criteres.echelle : null);
    const tous = (p) => { const e = resultatEchelle(p); return [...p.criteres, ...(existe(e) ? [{ cle: "echelle", ok: e }] : [])]; };
    const reussie = (p) => p.reussie && resultatEchelle(p) !== false;

    // 1. En-tête
    L.push("BILAN DÉTAILLÉ COACH VOIX", `Séance du ${jourLong(session.debut)}, ${new Date(session.debut).toLocaleTimeString("fr-CA", { hour: "2-digit", minute: "2-digit" })}${session.termine ? "" : " (non terminée)"}`);
    const v = session.voix;
    L.push(v ? `Voix posée : ${nb(v.refHz, 0)} Hz (${v.corrigeLe ? `corrigée à la main le ${jourLong(v.corrigeLe)}` : v.date ? `calibrée le ${jourLong(v.date)}` : "date de calibration inconnue"} ; plage ${existe(v.p10Hz) && existe(v.p90Hz) ? `${nb(v.p10Hz, 0)} à ${nb(v.p90Hz, 0)} Hz` : "non mesurée"})` : "Voix posée : non calibrée");
    const c = session.calibration;
    if (c) {
      L.push(`Calibration pendant la séance : ${nb(c.refHz, 0)} Hz (avant : ${existe(c.ancienHz) ? nb(c.ancienHz, 0) + " Hz" : "aucune"})`);
      L.push("  Médiane de chaque prise : " + (session.prises.filter((p) => p.etape === "calibration" && p.gardee).map((p) => `${CONSIGNES[p.consigne] || p.consigne} ${existe(p.mesures.hz) ? nb(p.mesures.hz, 0) + " Hz" : "non mesurée"}`).join(" · ") || "non mesurée"));
      L.push("  Étendue : " + (existe(c.etendueSt) ? `${nb(c.graveHz, 0)} à ${nb(c.aiguHz, 0)} Hz (${nb(c.etendueSt)} demi-tons)${existe(c.positionPct) ? `, voix posée à ${nb(c.positionPct, 0)} % à partir du bas` : ""}` : "non mesurée"));
    }
    L.push("Lecture : ↘ la fin descend, → plate, ↗ monte ; st = demi-tons. Les tics sont cherchés dans le texte écrit, pas dans le son. « Phrase modèle » : le texte affiché, l'app ne vérifie pas les mots prononcés.");

    L.push("", clair().texteBilan(b, R.SEUILS));

    // 2. Résumé : les lignes du bilan court, sauf le titre et la priorité
    L.push("", "RÉSUMÉ", ...R.texteBilan(b, session.date).split("\n").filter((l, i) => i > 0 && !l.startsWith("- Priorité")));
    const sans = (session.etapes || []).filter((e) => !session.prises.some((p) => p.cle === (e.cle === "echelle" ? "echelle-affirmee" : e.cle)));
    if (sans.length) L.push(`- Détail absent pour ${pluriel(sans.length, "étape")} : seul le résumé les compte`);

    // Compte de chaque critère sur les prises gardées. y = les prises où il a pu être jugé.
    const compte = {};
    for (const p of notees) for (const x of tous(p)) if (x.ok !== null) { const o = (compte[x.cle] = compte[x.cle] || { ok: 0, rate: 0, total: 0 }); o.total++; o[x.ok ? "ok" : "rate"]++; }
    const note = (cle) => (cle === "volume" ? " (compte dans l'indice, pas dans la réussite)" : "");

    // 3. Ce qui a marché
    L.push("", "CE QUI A MARCHÉ");
    const mieux = notees.filter((p) => existe(p.mesures.indice)).sort((x, y) => y.mesures.indice - x.mesures.indice)[0];
    L.push(mieux ? `- Meilleure prise : ${titre(mieux)} ${dit(mieux)}, indice ${mieux.mesures.indice}/100` : "- Meilleure prise : non mesuré");
    const bons = Object.entries(compte).filter(([, o]) => o.ok / o.total >= 0.5).sort((x, y) => y[1].ok / y[1].total - x[1].ok / x[1].total || y[1].ok - x[1].ok);
    if (bons.length) for (const [cle, o] of bons) L.push(`- ${REUSSITES[cle]} : ${pluriel(o.ok, "prise")} sur ${o.total}${note(cle)}`);
    else L.push("- Aucun critère réussi dans au moins la moitié des prises");

    // 4. Ce qui n'a pas marché
    L.push("", "CE QUI N'A PAS MARCHÉ (du plus fréquent au moins fréquent)");
    const rates = Object.entries(compte).filter(([, o]) => o.rate).sort((x, y) => y[1].rate - x[1].rate || y[1].rate / y[1].total - x[1].rate / x[1].total);
    for (const [cle, o] of rates) {
      L.push(`- ${ECHECS[cle]} : ${pluriel(o.rate, "prise")} sur ${o.total}${o.total < notees.length ? " concernées" : ""}${note(cle)}`);
      if (cle === "fin") L.push("  " + notees.filter((p) => critere(p, "fin") === false).map((p) => `${titre(p)} ${dit(p)} (${finTexte(derniereFin(p))})`).join("\n  "));
    }
    if (!rates.length) L.push(notees.length ? "- Aucun critère raté dans les prises gardées" : "- Aucune prise notée");
    const milieu = notees.flatMap((p) => p.mesures.phrases.map((x, i) => [p, x, i]).filter(([, x]) => x.enonce && x.dir && x.dir !== "descend" && x !== derniereFin(p)));
    if (milieu.length) L.push("- Fins plates ou montantes avant la dernière : " + milieu.map(([p, x, i]) => `${titre(p)} n° ${i + 1} (${finTexte(x)})`).join(" · "));
    const mots = {};
    for (const p of notees) for (const t of p.mesures.tics || []) mots[t.mot] = (mots[t.mot] || 0) + t.n;
    const listeMots = Object.entries(mots).sort((x, y) => y[1] - x[1]);
    const muettes = notees.filter((p) => !p.mesures.tics).length;
    L.push(`- Tics : ${listeMots.length ? listeMots.map(([m, n]) => `« ${m} » ×${n}`).join(", ") : muettes === notees.length ? "non mesuré" : "aucun"}${muettes && muettes < notees.length ? ` (non mesuré pour ${pluriel(muettes, "prise")} sans texte)` : ""}`);

    // 5. Détail
    L.push("", "DÉTAIL PRISE PAR PRISE");
    for (const p of gardees) {
      const avant = prises.filter((x) => x.cle === p.cle && !x.gardee);
      L.push("", [`${titre(p)} ${p.categorie || "catégorie inconnue"}`, p.niveau ? `niveau ${p.niveau}` : null, p.etape === "echelle" ? `consigne : ${CONSIGNES[p.consigne]}` : null, `tentative ${p.tentative} sur ${avant.length + 1}${avant.length ? " (gardée)" : ""}`].filter(Boolean).join(" · "));
      if (p.contexte) L.push(`  Contexte : « ${p.contexte} »`);
      L.push(`  Dit : ${dit(p)}${p.texte ? ` (${p.source === "modele" ? (p.etape === "scenario" ? "réponse modèle" : "phrase modèle") : "réponse libre"})` : ""}`);
      const e = resultatEchelle(p);
      L.push(`  Indice ${existe(p.mesures.indice) ? p.mesures.indice + "/100" : "non mesuré"} · ${notee(p) ? (reussie(p) ? "✓ réussie" : "✗ non réussie") : "— réussite (prise de comparaison)"}`);
      if (notee(p)) {
        const d = derniereFin(p), dits = tous(p).filter((x) => x.ok !== null).map((x) => clair().critere({ cle: x.cle, ok: x.ok, dir: d && d.dir, mots: (p.mesures.tics || []).map((t) => t.mot) }));
        L.push(`  En clair : ${dits.join(" ")}`);
      }
      L.push("  " + ligneMesures(p) + (existe(e) ? ` · ${e ? "✓" : "✗"} échelle : l'affirmée ${e ? "descend" : "ne descend pas"} le plus` : p.consigne === "affirmee" ? " · — échelle (pas les trois prises)" : ""));
      L.push("  Phrase par phrase : " + p.mesures.phrases.map((x, i) => `${i + 1}) ${finTexte(x)}${x.enonce ? "" : " (milieu d'énoncé)"}`).join(" · "));
      if (avant.length) L.push("  Avant : " + avant.map((x) => `tentative ${x.tentative}, indice ${existe(x.mesures.indice) ? x.mesures.indice : "non mesuré"}, fin ${finTexte(derniereFin(x))}`).join(" · "));
    }

    // 6. Priorité
    L.push("", "PRIORITÉ POUR DEMAIN", `${b.priorite.titre}. ${b.priorite.exercice}`);
    return L.join("\n");
  }

  return { detailPrise, texteDetaille, disponible, INDISPONIBLE };
})();

if (typeof module !== "undefined") module.exports = BilanDetail;
