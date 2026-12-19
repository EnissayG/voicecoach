// Bilan détaillé de la routine : détail de chaque prise et texte à copier. Calculs purs, sans DOM.
// Testable sous Node : tests/test-bilan.js.
const BilanDetail = (() => {
  const noeud = typeof module !== "undefined" && typeof require !== "undefined";
  // Lus au moment de l'appel : routine.js est chargé après ce fichier.
  const routine = () => (noeud ? require("./routine.js") : RoutineCalc);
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

  return { detailPrise, arrondi, existe };
})();

if (typeof module !== "undefined") module.exports = BilanDetail;
