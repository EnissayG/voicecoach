// Routine du jour (environ 10 minutes) : échauffement, échelle, phrases du jour, mini-scénario, bilan.
// Partie 1 : calculs purs (aucun DOM), testables sous Node : tests/test-routine.js.
// Partie 2 : parcours guidé dans la page.
const RoutineCalc = ((M, I) => {
  const CATEGORIES = ["dire-non", "limite", "prix", "assumer", "opinion", "demander", "relation", "premier-date", "recadrer"];
  const NOMS_CAT = {
    "dire-non": "Dire non", limite: "Poser une limite", prix: "Défendre son prix", assumer: "Assumer",
    opinion: "Donner son avis", demander: "Demander", relation: "Couple et amitié", "premier-date": "Premier rendez-vous", recadrer: "Recadrer",
  };
  const SEUILS = { hauteurSt: 1, articulation: 5.5, pause: 0.7 };

  // ---------- Dates et tirage déterministe ----------
  const deux = (n) => String(n).padStart(2, "0");
  const jourCle = (d = new Date()) => `${d.getFullYear()}-${deux(d.getMonth() + 1)}-${deux(d.getDate())}`;
  const numJour = (cle) => { const [a, m, j] = cle.split("-").map(Number); return Math.round(Date.UTC(a, m - 1, j) / 864e5); };
  function hash(s) { let h = 2166136261; for (const c of s) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; }

  // Niveau par catégorie, d'après les séances des jours précédents seulement (le choix reste stable toute la journée).
  // Monte d'un niveau si au moins 2 des 3 dernières phrases de la catégorie sont réussies, dont la dernière ;
  // descend si les 2 dernières sont ratées.
  function niveaux(sessions, avantJour) {
    const parCat = {};
    for (const se of sessions) {
      if (!se || se.date >= avantJour) continue;
      for (const e of se.etapes || []) if (e.type === "phrase" && e.categorie && e.niveau && e.reussie !== undefined) (parCat[e.categorie] = parCat[e.categorie] || []).push(e);
    }
    const out = {};
    for (const [c, l] of Object.entries(parCat)) {
      l.sort((a, b) => (a.ts || 0) - (b.ts || 0));
      const der = l.slice(-3), L = der[der.length - 1].niveau;
      const reussies = der.filter((e) => e.reussie).length;
      if (der[der.length - 1].reussie && reussies >= 2 && der.length >= 2) out[c] = Math.min(3, L + 1);
      else if (der.length >= 2 && !der[der.length - 1].reussie && !der[der.length - 2].reussie) out[c] = Math.max(1, L - 1);
      else out[c] = L;
    }
    return out;
  }

  // Choix du jour : 5 catégories qui tournent d'un jour à l'autre, une phrase par catégorie au niveau de l'utilisateur,
  // une phrase d'échauffement de niveau 1 et un scénario. Chaque catégorie avance d'une phrase à chacun de ses
  // passages (rotation), même sans historique ; les phrases vues dans les 7 derniers jours sont sautées si possible.
  function choisirDuJour(phrases, scenarios, sessions, cle) {
    const n = numJour(cle);
    const niv = niveaux(sessions, cle);
    const recents = new Set();
    for (const se of sessions) if (se && se.date < cle && numJour(se.date) >= n - 7) for (const e of se.etapes || []) if (e.phraseId) recents.add(e.phraseId);
    const pris = new Set();
    // passage = combien de fois la catégorie a déjà été tirée avant ce créneau
    const tirer = (liste, passage, graine) => {
      const l = liste.slice().sort((a, b) => (a.id < b.id ? -1 : 1));
      if (!l.length) return null;
      const depart = (passage + (hash(graine) % l.length)) % l.length;
      for (const eviter of [true, false]) {
        for (let k = 0; k < l.length; k++) {
          const p = l[(depart + k) % l.length];
          if (pris.has(p.id) || (eviter && recents.has(p.id))) continue;
          pris.add(p.id);
          return p;
        }
      }
      return l[depart];
    };
    const NB = CATEGORIES.length;
    const choisies = [0, 1, 2, 3, 4].map((i) => {
      const g = n * 5 + i, c = CATEGORIES[g % NB], L = niv[c] || 1;
      let cand = phrases.filter((p) => p.categorie === c && p.niveau === L);
      if (!cand.length) cand = phrases.filter((p) => p.categorie === c);
      return tirer(cand, Math.floor(g / NB), c);
    }).filter(Boolean);
    // L'échauffement prend la catégorie suivante, avec sa propre rotation (décalée) pour ne pas répéter la phrase de demain.
    const g = n * 5 + 5, catEchauffement = CATEGORIES[g % NB];
    const echauffement = tirer(phrases.filter((p) => p.categorie === catEchauffement && p.niveau === 1), Math.floor(g / NB) + 2, catEchauffement)
      || tirer(phrases.filter((p) => p.niveau === 1), n, "echauffement");
    const scenario = scenarios.length ? scenarios[n % scenarios.length] : null;
    return { echauffement, phrases: choisies, scenario, niveaux: niv };
  }

  // ---------- Critères de réussite ----------
  const nbPhrasesEcrites = (texte) => {
    if (!texte) return 0;
    let n = (texte.match(/[^.!?…]+[.!?…]+/g) || []).length;
    if (/[^.!?…\s][^.!?…]*$/.test(texte)) n += 1;
    return n;
  };
  const derniereFin = (res) => {
    const f = res.phrases.filter((p) => p.finEnonce && p.finVoix);
    return f.length ? f[f.length - 1].finVoix : null;
  };

  // Les seuils décident ; le texte, en mots simples, vient d'interprete.js.
  function criteres(res) {
    const c = [], fin = derniereFin(res), e = res.hauteur.ecartSt, p = res.pauseDecision;
    const noter = (cle, ok, plus) => c.push({ cle, ok, texte: I.critere(Object.assign({ cle, ok }, plus)), ...plus });
    noter("fin", fin ? fin.direction === "descend" : null, { dir: fin ? fin.direction : null });
    noter("hauteur", e === undefined ? null : e <= SEUILS.hauteurSt);
    noter("debit", res.debit.articulation < SEUILS.articulation);
    if (p !== null && p !== undefined) noter("pause", p >= SEUILS.pause);
    else if (nbPhrasesEcrites(res.texte ? res.texte.texte : "") >= 2) noter("pause", false); // deux phrases écrites, aucune vraie pause entendue
    if (res.texte) noter("tics", res.texte.total === 0, { mots: I.motsTrouves(res) });
    return c;
  }
  const reussie = (crit) => crit.every((x) => x.ok !== false) && crit.some((x) => x.ok === true);

  // Critère propre à un atelier, jugé avec les mêmes seuils que le studio.
  function critereCible(res, cle) {
    const p = res.phrases[res.phrases.length - 1], ok = cle === "volume" ? (p.chute === null ? null : p.chute < M.REP.chuteDb) : cle === "vie" ? res.hauteur.variabilite >= M.REP.varBasse : cle === "pause" ? false : null;
    return { cle, ok, texte: I.critere({ cle, ok }) };
  }

  // Résumé d'une prise, pour l'historique des séances.
  function resumePrise(res, extra = {}) {
    const crit = criteres(res), fin = derniereFin(res);
    return Object.assign({
      ts: Date.now(),
      indice: res.score.indice,
      direction: fin ? fin.direction : null,
      variation: fin ? Math.round(fin.variation * 10) / 10 : null,
      hz: Math.round(res.hauteur.medianeHz),
      ecartSt: res.hauteur.ecartSt === undefined ? null : Math.round(res.hauteur.ecartSt * 10) / 10,
      articulation: Math.round(res.debit.articulation * 10) / 10,
      pauseDecision: res.pauseDecision === null || res.pauseDecision === undefined ? null : Math.round(res.pauseDecision * 100) / 100,
      tics: res.texte ? res.texte.total : null,
      criteres: Object.fromEntries(crit.map((x) => [x.cle, x.ok])),
      reussie: reussie(crit),
      priorites: res.score.priorites,
    }, extra);
  }

  // Échelle : la prise affirmée doit avoir la fin qui descend le plus (et descendre).
  function evaluerEchelle(prises) {
    const { question, plate, affirmee } = prises;
    if (!question || !plate || !affirmee) return null;
    const v = (p) => (p.variation === null ? Infinity : p.variation);
    const ok = affirmee.direction === "descend" && v(affirmee) < v(question) && v(affirmee) < v(plate);
    return { ok, texte: I.critere({ cle: "echelle", ok }) };
  }

  // ---------- Bilan ----------
  const PAUSE_EX = ["Laisse un silence après ta décision", "Dis ta décision, compte « un, deux » dans ta tête, puis seulement la suite. Le silence donne du poids à ce que tu viens de dire."];
  const EX_CRIT = { fin: "fins", hauteur: "hauteur", debit: "debit", tics: "mots" };
  const moy = (l) => (l.length ? l.reduce((s, v) => s + v, 0) / l.length : null);

  const conseil = (cle) => { const [titre, exercice] = cle === "pause" ? PAUSE_EX : M.EXERCICES[EX_CRIT[cle]]; return { titre, exercice }; };

  function bilan(session, precedente) {
    const e = (session.etapes || []).filter((x) => x.indice !== null && x.indice !== undefined);
    const fins = (session.etapes || []).filter((x) => x.direction);
    const b = {
      nbPrises: e.length,
      indiceMoyen: e.length ? Math.round(moy(e.map((x) => x.indice))) : null,
      finsDescend: fins.filter((x) => x.direction === "descend").length,
      finsTotal: fins.length,
      debitMoyen: moy(e.map((x) => x.articulation).filter((v) => v > 0)),
      pauseMoyenne: moy(e.map((x) => x.pauseDecision).filter((v) => v !== null && v !== undefined)),
      reussies: (session.etapes || []).filter((x) => x.reussie).length,
    };
    if (precedente) {
      const bp = bilan(precedente, null);
      b.precedent = { date: precedente.date, indiceMoyen: bp.indiceMoyen, finsDescend: bp.finsDescend, finsTotal: bp.finsTotal, debitMoyen: bp.debitMoyen, pauseMoyenne: bp.pauseMoyenne };
    }
    // Priorité n° 1 : le critère le plus souvent raté.
    const echecs = {};
    const ordre = ["fin", "pause", "hauteur", "debit", "tics"];
    for (const x of session.etapes || []) for (const [k, v] of Object.entries(x.criteres || {})) if (v === false && ordre.includes(k)) echecs[k] = (echecs[k] || 0) + 1;
    const pire = Object.entries(echecs).sort((a, b) => b[1] - a[1] || ordre.indexOf(a[0]) - ordre.indexOf(b[0]))[0];
    if (pire) {
      b.priorite = Object.assign({ cle: pire[0] }, conseil(pire[0]), { echecs: pire[1] });
    } else b.priorite = { cle: null, titre: "Garder le cap", exercice: "Tu as tout réussi. Continue comme ça : les phrases deviendront plus difficiles." };
    return b;
  }

  function texteBilan(b, cle) {
    const L = [`Routine Coach voix du ${cle}`];
    L.push(`- Indice moyen : ${b.indiceMoyen ?? "n/d"}/100 sur ${b.nbPrises} prise(s), ${b.reussies} étape(s) réussie(s)`);
    L.push(`- Fins ↘ : ${b.finsDescend} sur ${b.finsTotal}`);
    L.push(`- Débit moyen : ${M.fr(b.debitMoyen)} syllabes/s`);
    L.push(`- Pause moyenne après la décision : ${b.pauseMoyenne === null ? "n/d" : M.fr(b.pauseMoyenne) + " s"}`);
    if (b.precedent) {
      const d = b.indiceMoyen !== null && b.precedent.indiceMoyen !== null ? b.indiceMoyen - b.precedent.indiceMoyen : null;
      L.push(`- Séance précédente (${b.precedent.date}) : indice ${b.precedent.indiceMoyen ?? "n/d"}, fins ↘ ${b.precedent.finsDescend}/${b.precedent.finsTotal}` + (d !== null ? ` → ${d >= 0 ? "+" : "−"}${Math.abs(d)} point(s)` : ""));
    }
    L.push(`- Priorité n° 1 pour demain : ${b.priorite.titre}. ${b.priorite.exercice}`);
    return L.join("\n");
  }

  // ---------- Progression ----------
  // Série de jours consécutifs avec au moins une prise, jusqu'à aujourd'hui (ou hier si rien encore aujourd'hui).
  function serie(sessions, cle) {
    const jours = new Set(sessions.filter((s) => s && (s.etapes || []).length).map((s) => numJour(s.date)));
    let j = numJour(cle);
    if (!jours.has(j)) j -= 1;
    let n = 0;
    while (jours.has(j)) { n++; j--; }
    return n;
  }
  function parSeance(sessions, n = 14) {
    return sessions.filter((s) => s && (s.etapes || []).some((e) => e.indice !== null && e.indice !== undefined))
      .sort((a, b) => (a.debut || 0) - (b.debut || 0)).slice(-n)
      .map((s) => ({ date: s.date, indice: bilan(s, null).indiceMoyen }));
  }
  // Part de prises réussies pour chaque critère, de la plus solide à la plus fragile.
  const FORCES = { fin: "Voix posée à la fin", pause: "Silences", hauteur: "Voix détendue", debit: "Vitesse", tics: "Mots qui portent" };
  function forces(sessions) {
    const o = {};
    for (const x of sessions) for (const e of x.etapes || []) for (const [c, ok] of Object.entries(e.criteres || {})) if (FORCES[c] && ok !== null) { const f = (o[c] = o[c] || { cle: c, nom: FORCES[c], ok: 0, total: 0 }); f.total++; if (ok) f.ok++; }
    return Object.values(o).sort((a, b) => b.ok / b.total - a.ok / a.total);
  }

  return { critereCible, forces, CATEGORIES, NOMS_CAT, SEUILS, jourCle, numJour, niveaux, choisirDuJour, criteres, reussie, resumePrise, evaluerEchelle, bilan, texteBilan, serie, parSeance, conseil, nbPhrasesEcrites };
})(typeof module !== "undefined" && typeof require !== "undefined" ? require("./analyse.js") : { FL, fr, EXERCICES, REP }, typeof module !== "undefined" && typeof require !== "undefined" ? require("./interprete.js") : Interprete);

if (typeof module !== "undefined") module.exports = RoutineCalc;

// ======================= Parcours guidé =======================
const Routine = typeof document === "undefined" ? null : (() => {
  const { $, esc, ICONES, creerPrise, criteresHtml } = CV, { Profil, Seances } = Donnees, E = Echange;
  const { analyser, scene, bulleAutre, bulleMoi, guide, faible, brancherFaible, condense, ajouterGraphe } = E;
  const R = RoutineCalc;
  const s = { donnees: null, cle: null, choix: null, etapes: [], i: 0, session: null, widgets: [], echelle: {}, sons: {}, enAttente: null };

  // ---------- Stockage ----------
  const lireSessions = Seances.lire;
  const sauverSession = () => Seances.ecrire(s.session);
  function noterEtape(cle, resume) {
    const et = s.session.etapes.filter((x) => x.cle !== cle);
    et.push(Object.assign({ cle }, resume));
    s.session.etapes = et;
    sauverSession();
    document.dispatchEvent(new CustomEvent("cv:analyse"));
  }
  // Détail d'une prise, pour le bilan détaillé. Les étapes s'en servent avant noterEtape, qui enregistre la séance.
  function noterDetail(res, meta, ts) {
    const p = Profil.lire();
    if (p) s.session.voix = { refHz: p.refHz, p10Hz: p.p10Hz, p90Hz: p.p90Hz, date: p.date, corrigeLe: p.corrigeLe };
    Seances.noterDetail(s.session, BilanDetail.detailPrise(res, meta, ts));
  }
  // Calibration faite juste avant la séance ou pendant : gardée avec elle, sauf si elle est annulée ensuite.
  function noterCalibration(p, ancienHz) {
    if (!p || !s.session) return;
    s.session.calibration = { id: p.id || p.date, date: p.date, refHz: p.refHz, ancienHz, graveHz: p.graveHz, aiguHz: p.aiguHz, etendueSt: p.etendueSt, positionPct: p.positionPct };
    s.session.voix = { refHz: p.refHz, p10Hz: p.p10Hz, p90Hz: p.p90Hz, date: p.date };
    s.session.prises = (s.session.prises || []).filter((x) => x.etape !== "calibration");
    Seances.noterDetail(s.session, ...(p.prises || []).map((x, k) => ({ cle: "calibration-" + x.type, etape: "calibration", consigne: x.type, ts: Date.parse(p.date) + k, mesures: { hz: x.medianeHz } })));
  }
  function surProfil(p) {
    if (!s.session || $("#routine").hidden) return;
    const avant = s.profil, c = s.session.calibration;
    s.profil = p;
    if (p && p.source && p.date !== (avant && avant.date) && Date.parse(p.date) > s.session.debut) noterCalibration(p, c && c.id === p.id ? c.ancienHz : avant ? avant.refHz : null);
    else if (c && (!p || p.date < c.date)) { // « Revenir à l'ancienne valeur »
      s.session.calibration = null; // null, pas effacé : la fusion avec la version enregistrée doit la retirer aussi
      s.session.voix = p ? { refHz: p.refHz, p10Hz: p.p10Hz, p90Hz: p.p90Hz, date: p.date, corrigeLe: p.corrigeLe } : null;
      s.session.prises = (s.session.prises || []).filter((x) => x.etape !== "calibration");
    } else return;
    if (s.session.etapes.length) sauverSession();
  }
  const priseGardee = (cle) => ((s.session && s.session.prises) || []).find((p) => p.cle === cle && p.gardee);
  const etapeNotee = (cle) => s.session && s.session.etapes.find((x) => x.cle === cle);

  async function chargerDonnees() { return (s.donnees = await E.charger()); }

  // ---------- Construction des étapes ----------
  const DUREES = { echauffement: "1 min", echelle: "2 min", phrase: "4 min", scenario: "3 min", bilan: "" };
  const TITRES = { echauffement: "Échauffement", echelle: "Échelle", phrase: "Phrases du jour", scenario: "Mini-scénario", bilan: "Bilan" };
  function construire() {
    const c = s.choix, e = [];
    if (c.echauffement) e.push({ cle: "echauffement", type: "echauffement", phrase: c.echauffement });
    if (c.echauffement) e.push({ cle: "echelle", type: "echelle", phrase: c.echauffement });
    c.phrases.forEach((p, k) => e.push({ cle: "phrase-" + k, type: "phrase", phrase: p, k }));
    if (c.scenario) c.scenario.repliques.forEach((r, k) => e.push({ cle: "scenario-" + k, type: "scenario", scenario: c.scenario, replique: r, k }));
    e.push({ cle: "bilan", type: "bilan" });
    return e;
  }

  async function demarrer(calibree) {
    if (!Calibration.estCalibre()) {
      Calibration.ouvrir({ apres: () => demarrer(true), raison: "Avant ta première routine, j'ai besoin de connaître ta voix. 4 minutes, une seule fois." });
      return;
    }
    const b = $("#lancerRoutine");
    b.disabled = true;
    try { await chargerDonnees(); }
    catch (e) { b.disabled = false; for (const x of document.querySelectorAll("#lancerEtat,#routineEtat")) x.textContent = "Je n'arrive pas à charger les phrases. Vérifie ta connexion et réessaie."; return; }
    b.disabled = false;
    s.cle = R.jourCle();
    const sessions = lireSessions();
    s.choix = R.choisirDuJour(s.donnees.phrases, s.donnees.scenarios, sessions, s.cle);
    s.etapes = construire();
    // Reprendre la séance du jour si elle n'est pas terminée.
    s.session = sessions.find((x) => x.date === s.cle && !x.termine) || { id: Date.now(), date: s.cle, debut: Date.now(), termine: false, etapes: [] };
    const faites = new Set(s.session.etapes.map((x) => x.cle));
    s.i = Math.max(0, s.etapes.findIndex((x) => !faites.has(x.cle)));
    s.profil = Profil.lire();
    if (calibree === true) noterCalibration(s.profil, null);
    s.echelle = {}; s.sons = {}; s.enAttente = null;
    Pages.entrer("routine", "ROUTINE", () => { $("#routine").hidden = false; rendre(); viser(); }, fermer);
  }
  function fermer() {
    finirAttente();
    s.sons = {}; // le son ne reste en mémoire que pendant la routine
    s.widgets.forEach((w) => w.arreter());
    $("#routine").hidden = true; $("#routineCorps").innerHTML = "";
    majLanceur();
    Pages.sortir();
  }
  const viser = () => { const h = $("#routineCorps h2"); h && h.focus({ preventScroll: true }); scrollTo(0, 0); };
  function aller(i) {
    const suite = () => { s.i = Math.max(0, Math.min(s.etapes.length - 1, i)); rendre(); viser(); };
    finirAttente();
    // Fin de la routine : l'indice de la séance apparaît en grand dans la transition.
    const indice = i === s.etapes.length - 1 && !s.session.termine && s.session.etapes.length ? R.bilan(s.session, null).indiceMoyen : null;
    if (indice === null) suite(); else Rideau.jouer("BILAN", suite, indice);
  }

  // ---------- Affichage ----------
  // Texte tapé juste avant de changer d'étape : on l'analyse avant de quitter l'étape.
  const finirAttente = () => { const f = s.enAttente; s.enAttente = null; if (f) f(); };
  function rendre() {
    finirAttente();
    s.widgets.forEach((w) => w.arreter());
    s.widgets = [];
    E.libererSons();
    const et = s.etapes[s.i], el = $("#routineCorps"), n = s.etapes.length;
    const fait = etapeNotee(et.cle);
    el.innerHTML = `<div class="calib-tete"><h2 tabindex="-1">Routine du jour</h2><button type="button" class="discret" data-act="fermer">Fermer</button></div>
      <div class="progres" role="progressbar" aria-label="Progression de la routine" aria-valuemin="1" aria-valuemax="${n}" aria-valuenow="${s.i + 1}"><i style="width:${100 * (s.i + 1) / n}%"></i></div>
      <p class="hint">Étape ${s.i + 1} sur ${n} · <strong>${TITRES[et.type]}</strong>${DUREES[et.type] ? " (" + DUREES[et.type] + ")" : ""}${fait && fait.reussie ? " · " + ICONES.ok + " réussie" : ""}</p>
      <div class="etape"></div>
      <div class="row nav">
        ${s.i > 0 ? '<button type="button" data-act="prec">Précédent</button>' : ""}
        ${et.type === "bilan" ? '<button type="button" class="main" data-act="fermer2">Terminer</button>' : `<button type="button"${fait ? ' class="main"' : ""} data-act="suiv">${fait ? "Étape suivante" : "Passer cette étape"}</button>`}
      </div>`;
    const zone = el.querySelector(".etape");
    if (et.type === "echauffement") rendreEchauffement(zone, et);
    else if (et.type === "echelle") rendreEchelle(zone, et);
    else if (et.type === "phrase") rendrePhrase(zone, et);
    else if (et.type === "scenario") rendreScenario(zone, et);
    else rendreBilan(zone);
    el.querySelector('[data-act="fermer"]').addEventListener("click", fermer);
    const f2 = el.querySelector('[data-act="fermer2"]'); if (f2) f2.addEventListener("click", fermer);
    const p = el.querySelector('[data-act="prec"]'); if (p) p.addEventListener("click", () => aller(s.i - 1));
    const sv = el.querySelector('[data-act="suiv"]'); if (sv) sv.addEventListener("click", () => aller(s.i + 1));
  }
  const marquerFait = () => { const b = $('#routineCorps [data-act="suiv"]'); if (b) { b.textContent = "Étape suivante"; b.classList.add("main"); } };

  const blocPhrase = (p) => `<div class="echange">${bulleAutre("On te dit", p.contexte)}${bulleMoi(p.phrase)}</div>
      <div class="hote-prise"></div><div class="res-prise"></div>
      ${guide(p.phrase, p.objectif, faible(p.version_faible))}`;
  function priseSimple(zone, et, texteFn, extra, meta) {
    const hote = zone.querySelector(".hote-prise"), out = zone.querySelector(".res-prise");
    s.widgets.push(creerPrise(hote, {
      maxS: 30, libelle: "Répondre",
      surAudio: (son) => { traiter(son); if (!meta.source) s.sons[et.cle] = son; },
    }));
    // ts : seulement pour réanalyser la même prise avec un autre texte (ce n'est pas une nouvelle tentative).
    function traiter(son, ts) {
      const texte = texteFn();
      const res = analyser(son.canaux, son.sr, texte);
      out.innerHTML = condense(res, son.blob);
      ajouterGraphe(out, res);
      const r = R.resumePrise(res, Object.assign({ type: et.type, texte: texte ? texte.slice(0, 200) : null }, extra, ts ? { ts } : {}));
      son.ts = r.ts;
      noterDetail(res, Object.assign({ cle: et.cle, texte: texte || null }, meta, meta.source ? {} : { source: !texte ? null : texte === meta.modele ? "modele" : "libre" }, { modele: undefined }), r.ts);
      noterEtape(et.cle, r);
      Seances.noterPrise(s.session, et.cle, r, texte);
      marquerFait();
      if (!ts) { if (r.reussie) E.feter(out); E.viser(out); }
    }
    return traiter;
  }

  const metaPhrase = (p) => ({ id: p.id, categorie: p.categorie, niveau: p.niveau, contexte: p.contexte, source: "modele" });

  function rendreEchauffement(zone, et) {
    zone.innerHTML = `<h3>Échauffement</h3>
      <div class="guide"><p class="guide-titre">Avant de parler</p><p>Souffle un grand coup, relâche les épaules. Fais un « mmm » bouche fermée pendant 3 secondes, puis parle à cette hauteur-là.</p></div>
      ${blocPhrase(et.phrase)}`;
    brancherFaible(zone);
    priseSimple(zone, et, () => et.phrase.phrase, { categorie: et.phrase.categorie, niveau: et.phrase.niveau, phraseId: et.phrase.id },
      Object.assign({ etape: "echauffement", position: 1, total: 1 }, metaPhrase(et.phrase)));
  }

  function rendreEchelle(zone, et) {
    const V = [["question", "1. Comme une question", "Ta voix monte à la fin, comme si tu demandais la permission.", "M4 22C24 24 38 20 56 5"], ["plate", "2. Plate", "Voix de robot : elle ne bouge pas, même à la fin.", "M4 14H56"], ["affirmee", "3. Affirmée", "Ta voix descend à la fin, comme quand tu poses un verre sur la table.", "M4 6C24 4 38 8 56 23"]];
    zone.innerHTML = `<h3>Échelle</h3>
      <p>Dis la même phrase trois fois, de trois façons. Tu vas entendre la différence.</p>
      <div class="echange">${bulleMoi(et.phrase.phrase, { titre: "Toi, à voix haute, trois fois", marques: false })}</div>
      ${V.map(([k, t, a, c]) => `<div class="sous-prise" data-v="${k}"><div class="facon"><svg viewBox="0 0 60 28" aria-hidden="true"><path d="${c}"/></svg><div><h3>${t}</h3><p class="hint">${a}</p></div></div><div class="hote-prise"></div></div>`).join("")}
      <div class="echelle-res" aria-live="polite"></div>
      <div class="res-prise"></div>`;
    const res3 = s.echelle;
    const majTableau = () => {
      zone.querySelector(".echelle-res").innerHTML = `<div class="trois">${V.map(([k, t]) => {
        const p = res3[k];
        return `<div class="trois-c"><p class="muted">${t.slice(3)}</p><p class="num gros-n">${p ? p.indice ?? "–" : "…"}</p><p>${p ? { monte: "monte à la fin", descend: "descend à la fin", plat: "reste plate" }[p.direction] || "fin pas entendue" : "à faire"}</p></div>`;
      }).join("")}</div>`;
      const ev = R.evaluerEchelle(res3);
      if (ev) {
        const a = res3.affirmee, crit = Object.assign({}, a.criteres, { echelle: ev.ok });
        const ok = ev.ok && Object.values(a.criteres).every((v) => v !== false);
        zone.querySelector(".res-prise").innerHTML = criteresHtml([{ ok: ev.ok, texte: ev.texte }]) +
          `<p class="verdict-etape">${ok ? ICONES.ok + "<span><strong>Réussi !</strong></span>" : ICONES.moyen + "<span>Presque. Refais la version affirmée.</span>"}</p>`;
        noterEtape(et.cle, Object.assign({}, a, { type: "echelle", criteres: crit, reussie: ok, prises: { question: res3.question, plate: res3.plate, affirmee: res3.affirmee }, categorie: et.phrase.categorie, niveau: et.phrase.niveau, phraseId: et.phrase.id }));
        if (ok) E.feter(zone.querySelector(".res-prise"));
        marquerFait();
      }
    };
    for (const [k] of V) {
      const bloc = zone.querySelector(`[data-v="${k}"]`);
      const sortie = document.createElement("div"); bloc.appendChild(sortie);
      s.widgets.push(creerPrise(bloc.querySelector(".hote-prise"), {
        maxS: 20,
        surAudio: ({ canaux, sr, blob }) => {
          const res = analyser(canaux, sr, et.phrase.phrase);
          res3[k] = R.resumePrise(res, { variante: k });
          noterDetail(res, Object.assign({ cle: `${et.cle}-${k}`, etape: "echelle", position: V.findIndex((v) => v[0] === k) + 1, total: V.length, consigne: k, texte: et.phrase.phrase }, metaPhrase(et.phrase), { contexte: null }), res3[k].ts);
          if (s.session.etapes.length) sauverSession();
          Seances.noterPrise(s.session, `${et.cle}-${k}`, res3[k], et.phrase.phrase);
          sortie.innerHTML = k === "affirmee" ? condense(res, blob, { suite: false }) : "";
          ajouterGraphe(sortie, res);
          majTableau();
        },
      }));
    }
    if (Object.keys(res3).length) majTableau();
  }

  function rendrePhrase(zone, et) {
    const p = et.phrase;
    zone.innerHTML = `<h3>Phrase ${et.k + 1} sur ${s.choix.phrases.length} · ${esc(R.NOMS_CAT[p.categorie])} <span class="pastille">niveau ${p.niveau}</span></h3>
      ${blocPhrase(p)}`;
    brancherFaible(zone);
    priseSimple(zone, et, () => p.phrase, { categorie: p.categorie, niveau: p.niveau, phraseId: p.id },
      Object.assign({ etape: "phrases", position: et.k + 1, total: s.choix.phrases.length }, metaPhrase(p)));
  }

  function rendreScenario(zone, et) {
    const sc = et.scenario, r = et.replique;
    const note = priseGardee(et.cle);
    zone.innerHTML = `<h3>${esc(sc.titre)} · réplique ${et.k + 1} sur ${sc.repliques.length}</h3>
      <div class="echange">${et.k === 0 ? scene(sc.mise_en_situation) : ""}${bulleAutre(sc.personnage, r.autre)}${bulleMoi(r.reponse, { titre: "Toi, à voix haute (ou dans tes mots)" })}</div>
      <div class="hote-prise"></div>
      ${guide(r.reponse, r.objectif, `<p><strong>Évite de :</strong> ${esc(r.piege[0].toLowerCase() + r.piege.slice(1))}</p>`)}
      <label class="l" for="repTexte">Ce que j'ai dit <span class="muted" style="font-weight:400">(facultatif, pour repérer les mots de trop)</span></label>
      <textarea id="repTexte" rows="2" maxlength="500" placeholder="Tes mots exacts, avant ou après la prise">${esc((note && note.texte) || "")}</textarea>
      <div class="row" style="margin-top:8px"><button type="button" id="repModele">J'ai dit la réponse modèle</button><button type="button" id="repDicte" hidden>Dicter</button></div>
      <p class="hint" id="repEtat" role="status"></p>
      <div class="res-prise"></div>`;
    const champ = zone.querySelector("#repTexte"), etat = zone.querySelector("#repEtat");
    const traiter = priseSimple(zone, et, () => champ.value.trim(), { categorie: sc.categorie, scenarioId: sc.id, replique: et.k },
      { etape: "scenario", position: et.k + 1, total: sc.repliques.length, id: sc.id, categorie: sc.categorie, contexte: r.autre, modele: r.reponse });
    // Texte rempli ou corrigé après la prise : on refait l'analyse du même enregistrement avec ces mots.
    let minuterie = 0;
    const reanalyser = () => {
      clearTimeout(minuterie); s.enAttente = null;
      const son = s.sons[et.cle], p = priseGardee(et.cle);
      if (!p || (p.texte || "") === champ.value.trim()) return;
      if (!son) { etat.textContent = "Je n'ai plus le son de cette prise. Refais-la pour que je cherche les mots de trop."; return; }
      try { traiter(son, son.ts); etat.textContent = "C'est refait avec tes mots."; } catch (e) { etat.textContent = e.message; }
    };
    champ.addEventListener("input", () => { clearTimeout(minuterie); etat.textContent = ""; s.enAttente = reanalyser; minuterie = setTimeout(reanalyser, 900); });
    zone.querySelector("#repModele").addEventListener("click", () => { champ.value = r.reponse; reanalyser(); });
    if (CV.brancherDictee) CV.brancherDictee(zone.querySelector("#repDicte"), champ);
  }

  const aIndice = (x) => (x.etapes || []).some((e) => e.indice !== null && e.indice !== undefined);
  const precedente = (se) => lireSessions().filter((x) => x.id !== se.id && (x.debut || 0) < se.debut && aIndice(x)).pop() || null;

  function rendreBilan(zone) {
    if (s.session.etapes.length) { // sans aucune prise, la séance n'est pas faite
      s.session.termine = true;
      s.session.fin = Date.now();
      sauverSession();
    }
    const prec = precedente(s.session);
    const b = R.bilan(s.session, prec), txt = R.texteBilan(b, s.cle).replace("\n", `\n\n${Interprete.texteBilan(b, R.SEUILS)}\n\nLES CHIFFRES\n`);
    zone.innerHTML = `<h3>Bilan de la séance</h3>
      ${b.nbPrises ? `<ul class="lignes bilan">
        ${Interprete.bilan(b, R.SEUILS).map((l) => `<li>${ICONES[l.etat]}<strong>${esc(l.label)}</strong><span>${esc(l.texte)}</span></li>`).join("")}
        <li>${ICONES.info}<strong>Étapes réussies</strong><span>${b.reussies} sur ${s.etapes.length - 1}</span></li>
      </ul>
      ${b.precedent ? "" : '<p class="hint">C\'est ta première séance. La prochaine fois, je compare.</p>'}
      <h3 style="margin-top:16px">À travailler demain</h3>
      <div class="prio-bilan"><h3>${esc(b.priorite.titre)}</h3><p>${esc(b.priorite.exercice)}</p></div>
      <div class="row copie-actions" style="margin-top:12px"><button type="button" id="copierBilan">Copier le bilan court</button><button type="button" class="main" id="copierDetail">Copier le bilan détaillé</button><button type="button" id="pdfBilan">Rapport PDF</button><button type="button" class="partager" hidden>Partager</button></div>
      <p class="hint">Les chiffres exacts sont dans le bilan copié et dans le PDF.</p>
      ${PIED_COPIE}`
      : '<p>Je ne t\'ai pas encore entendu. Reviens en arrière et enregistre une phrase.</p>'}`;
    if (b.nbPrises) {
      brancherCopie(zone, zone.querySelector("#copierBilan"), () => txt);
      brancherCopie(zone, zone.querySelector("#copierDetail"), () => BilanDetail.texteDetaille(s.session, prec));
      brancherPartage(zone, () => BilanDetail.texteDetaille(s.session, prec));
      Rapport.brancher(zone.querySelector("#pdfBilan"), () => Rapport.seance(s.session, prec));
    }
  }

  // ---------- Copier et partager ----------
  // zone contient .copie-etat (message) et .copie (texte à copier à la main si le navigateur refuse).
  function brancherCopie(zone, bouton, texte) {
    bouton.addEventListener("click", async () => {
      const t = texte(), etat = zone.querySelector(".copie-etat"), c = zone.querySelector(".copie");
      etat.textContent = ""; c.hidden = true;
      try { await navigator.clipboard.writeText(t); etat.textContent = "Copié ✓ Tu peux le coller à Claude."; }
      catch (e) { etat.textContent = "Copie le texte ci-dessous"; c.value = t; c.hidden = false; c.focus(); c.select(); }
    });
  }
  function brancherPartage(zone, texte) {
    const b = zone.querySelector(".partager");
    if (!navigator.share) return;
    b.hidden = false;
    b.addEventListener("click", () => navigator.share({ title: "Bilan Coach voix", text: texte() })
      .catch((e) => { if (e.name !== "AbortError") zone.querySelector(".copie-etat").textContent = "Partage impossible ici : utilise « Copier le bilan détaillé »."; }));
  }
  const PIED_COPIE = '<p class="hint copie-etat" role="status"></p><textarea class="copie" readonly hidden aria-label="Bilan à copier"></textarea>';

  // Où en est la routine aujourd'hui : pour l'accueil et la page Exercices.
  function duJour() {
    const auj = lireSessions().filter((x) => x.date === R.jourCle() && (x.etapes || []).length), enCours = auj.find((x) => !x.termine), se = enCours || auj[auj.length - 1];
    const n = (debut) => (se ? se.etapes.filter((e) => e.cle.startsWith(debut)).length : 0);
    return { libelle: enCours ? "Reprendre la routine" : se ? "Refaire la routine" : "Commencer la routine", finie: !!se && !enCours,
      etapes: [["Échauffement", "echauffement", 1], ["Échelle", "echelle", 1], ["5 phrases", "phrase", 5], ["Scène", "scenario", 4]].map(([nom, debut, total]) => ({ nom, total, faites: Math.min(total, n(debut)) })) };
  }
  function majLanceur() {
    const r = duJour();
    $("#lancerRoutine").textContent = r.libelle;
    $("#lancerEtat").textContent = r.finie ? "Tu peux la refaire, avec les mêmes phrases." : "";
  }

  // ---------- Progression ----------
  // Accueil : la série, les sept derniers jours et la priorité du dernier bilan.
  function rendreAccueil() {
    const ses = lireSessions().filter((x) => (x.etapes || []).length), faits = new Set(ses.map((x) => x.date)), auj = R.jourCle(), n = R.serie(ses, auj);
    const jours = [6, 5, 4, 3, 2, 1, 0].map((k) => { const d = new Date(); d.setHours(12); d.setDate(d.getDate() - k); return { cle: R.jourCle(d), nom: "DLMMJVS"[d.getDay()] }; });
    $("#serieAccueil").innerHTML = `${n ? `<p class="serie"><span class="num">${n}</span> jour${n > 1 ? "s" : ""} de suite</p>` : ""}
      <p class="sub">${faits.has(auj) ? "C'est fait pour aujourd'hui. À demain !" : n ? "Une routine aujourd'hui et ta série continue." : "10 minutes : tu t'échauffes, tu dis cinq phrases, tu joues une scène, et tu vois ton score."}</p>
      ${ses.length ? `<ol class="semaine" aria-label="${jours.filter((j) => faits.has(j.cle)).length} jours sur les 7 derniers">${jours.map((j) => `<li class="${faits.has(j.cle) ? "fait" : ""}${j.cle === auj ? " auj" : ""}" aria-hidden="true"><i>${faits.has(j.cle) ? "✓" : ""}</i>${j.nom}</li>`).join("")}</ol>` : ""}`;
    // Première visite : elle salue. Routine faite : elle fête ça.
    $(".heros-image").src = !ses.length ? "img/mascotte/accueil.webp" : duJour().finie ? "img/mascotte/bravo.webp" : "img/mascotte.webp";
    const dernier = ses.filter(aIndice).pop(), pr = dernier && R.bilan(dernier, null).priorite;
    $("#prioriteAccueil").innerHTML = pr ? `<div class="prio-bilan"><h3>${esc(pr.titre)}</h3><p>${esc(pr.exercice)}</p>${Exercices.REMEDE[pr.cle] ? `<button type="button" class="pratiquer" data-ex="${Exercices.REMEDE[pr.cle]}">M'exercer là-dessus</button>` : ""}</div>` : '<p class="muted">Fais ta première routine, et je te dirai quoi travailler.</p>';
  }
  function init() {
    $("#lancerRoutine").addEventListener("click", () => demarrer());
    document.addEventListener("cv:profil", (e) => surProfil(e.detail));
    majLanceur();
    rendreAccueil();
    document.addEventListener("cv:routine", () => { rendreAccueil(); majLanceur(); });
  }
  return { init, demarrer, duJour, lireSessions, precedente, brancherCopie, brancherPartage, PIED_COPIE };
})();

if (Routine) document.addEventListener("DOMContentLoaded", Routine.init); // exercices.js et rapport.js sont chargés après
