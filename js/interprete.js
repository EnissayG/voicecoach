// Les résultats en mots de tous les jours : ce qu'on entend, et quoi faire ensuite. Calculs purs, sans DOM.
// Les chiffres (demi-tons, syllabes par seconde, décibels) restent dans les rapports à copier.
const Interprete = ((A) => {
  const ORDRE = ["fin", "pause", "hauteur", "debit", "tics", "volume", "vie", "echelle"];

  const niveau = (i) => (i === null || i === undefined ? "Pas de score" : i >= 85 ? "Solide" : i >= 70 ? "Bien" : i >= 50 ? "Ça vient" : "À reprendre");

  // Une phrase par critère. x = { cle, ok, dir, mots } ; ok : true, false ou null (pas pu être jugé).
  const CRITERES = {
    fin: (x) => (x.ok === null ? "Je n'ai pas assez entendu la fin de ta phrase." : x.ok ? "Ta voix se pose à la fin : on sent que c'est décidé."
      : x.dir === "monte" ? "Ta voix remonte à la fin : on dirait une question." : "Ta voix reste en l'air à la fin : on dirait que tu n'as pas fini."),
    pause: (x) => (x.ok === null ? "Une seule phrase : pas de silence à juger." : x.ok ? "Tu laisses un vrai silence après ta première phrase : elle a du poids." : "Tu enchaînes trop vite après ta première phrase."),
    hauteur: (x) => (x.ok === null ? "Mesure ta voix dans ton profil, et je te dirai si tu parles trop haut." : x.ok ? "Tu ne parles pas plus haut que d'habitude : ça sonne calme." : "Ta voix est plus haute que d'habitude : ça peut sonner tendu."),
    debit: (x) => (x.ok ? "Tu ne te presses pas : on te suit facilement." : "Tu parles vite : on dirait que tu veux en finir."),
    tics: (x) => (x.ok === null ? "Écris ce que tu as dit, et je chercherai les mots de trop." : x.ok ? "Aucun mot de trop dans ton texte." : `Des mots enlèvent du poids à ta phrase${x.mots && x.mots.length ? " : " + x.mots.map((m) => `« ${m} »`).join(", ") : ""}.`),
    volume: (x) => (x.ok === null ? "Phrase trop courte pour juger ton dernier mot." : x.ok ? "On t'entend bien jusqu'au dernier mot." : "Ton dernier mot s'éteint : on risque de le manquer."),
    vie: (x) => (x.ok ? "Ta voix bouge : on a envie d'écouter." : "Ta voix reste toujours au même endroit : ça sonne un peu robot."),
    echelle: (x) => (x.ok ? "Ta version affirmée est bien celle qui se pose le plus." : "Ta version affirmée doit être celle où ta voix se pose le plus."),
  };
  const critere = (x) => CRITERES[x.cle](x);

  // Ce que la personne en face entend, d'après le premier critère raté.
  const IMPRESSION = {
    fin: (x) => (x.dir === "monte" ? "On dirait que tu demandes la permission." : "On dirait que tu hésites encore."),
    pause: () => "Ta première phrase n'a pas le temps de frapper.",
    hauteur: () => "On sent un peu de tension dans ta voix.",
    debit: () => "On dirait que tu veux en finir.",
    tics: () => "Tes mots enlèvent du poids à ta décision.",
    volume: () => "Ça part bien, puis ta voix s'efface.",
    vie: () => "On dirait que tu lis une liste.",
    echelle: () => "Les trois versions se ressemblent encore trop.",
  };
  const CONSEIL = {
    fin: "Laisse tomber ta voix sur le dernier mot, comme si tu posais un verre sur la table.",
    pause: "Dis ta première phrase, compte « un, deux » dans ta tête, puis continue.",
    hauteur: "Souffle, relâche les épaules, et commence plus bas.",
    debit: "Ralentis, même si ça te semble trop lent.",
    tics: "Coupe ces mots et dis juste ta décision.",
    volume: "Garde la même force jusqu'au dernier mot.",
    vie: "Choisis un mot, monte franchement dessus, puis redescends.",
    echelle: "Exagère : monte franchement sur la question, baisse franchement sur l'affirmée.",
  };
  const premierRate = (crit) => ORDRE.map((c) => crit.find((x) => x.cle === c && x.ok === false)).find(Boolean) || null;
  function impression(crit) {
    const r = premierRate(crit);
    if (r) return { titre: IMPRESSION[r.cle](r), conseil: CONSEIL[r.cle], cle: r.cle };
    return crit.some((x) => x.ok) ? { titre: "Ça sonne solide. On a envie de te croire.", conseil: null, cle: null } : { titre: "Je ne t'ai pas assez entendu pour juger.", conseil: "Parle un peu plus longtemps, plus près du micro.", cle: null };
  }

  // ---------- Studio ----------
  const VERDICTS = { fins: "Tes fins de phrases sonnent comme des questions.", hauteur: "Ta voix est plus haute que d'habitude : on sent un peu de tension.", debit: "Tu parles un peu vite.", volume: "Ta voix s'efface sur le dernier mot.", mots: "Trop de mots enlèvent du poids à ta phrase.", monotone: "Ta voix manque un peu de vie." };
  const MOTS = { "hésitations": "Les « euh »", tics: "Les petits mots automatiques", "atténuateurs": "Les mots qui affaiblissent", justifications: "Les justifications", excuses: "Les excuses" };
  function verdict(res) {
    const p = res.score.priorites[0];
    if (!p) return "Ça sonne solide. Garde ça.";
    if (p === "fins" && !res.phrases.some((x) => x.finEnonce && x.finVoix && x.finVoix.direction === "monte")) return "Tes phrases restent en l'air, comme si tu hésitais.";
    if (p === "debit" && res.debit.articulation < A.REP.debitMin) return "Tu parles un peu trop lentement.";
    const v = VERDICTS[p];
    return res.score.indice >= 85 ? `Ça sonne solide. Un détail : ${v[0].toLowerCase()}${v.slice(1)}` : v;
  }
  // Mêmes lignes et mêmes états que le rapport (resume), dites simplement.
  function lignes(res) {
    const fins = res.phrases.filter((p) => p.finEnonce && p.finVoix), bas = fins.filter((p) => p.finVoix.direction === "descend").length, monte = fins.filter((p) => p.finVoix.direction === "monte").length;
    const v = res.hauteur.variabilite, a = res.debit.articulation, e = res.hauteur.ecartSt, R = A.REP;
    const dits = {
      fins: () => ["Tes fins", !fins.length ? CRITERES.fin({ ok: null }) : bas === fins.length ? "Ta voix se pose à la fin : on sent que c'est décidé." : !bas ? CRITERES.fin({ ok: false, dir: monte ? "monte" : "plat" }) : `Ta voix se pose ${bas} fois sur ${fins.length}. ${monte ? "Sinon, elle remonte, comme pour une question." : "Sinon, elle reste en l'air, comme si tu n'avais pas fini."}`],
      hauteur: () => ["Ta hauteur", e === undefined ? CRITERES.hauteur({ ok: null }) : e <= R.hautOk ? CRITERES.hauteur({ ok: true }) : `Ta voix est ${e <= R.hautHaute ? "un peu" : "nettement"} plus haute que d'habitude : ça peut sonner tendu.`],
      expr: () => ["Ta mélodie", v < R.varBasse ? "Ta voix reste toujours au même endroit : ça sonne un peu robot." : v > R.varHaute ? "Ta voix bouge beaucoup : ça peut sonner nerveux." : "Ta voix est vivante, sans partir dans tous les sens."],
      debit: () => ["Ta vitesse", a > R.debitMax ? "Tu parles vite : on dirait que tu veux en finir." : a < R.debitMin ? "Tu parles très lentement." : "Tu prends ton temps : on te suit facilement."],
      volume: (l) => ["Ton dernier mot", CRITERES.volume({ ok: l.etat === "ok" })],
      ignores: () => ["Moments laissés de côté", "Des bouts étaient trop faibles pour être jugés. Rapproche-toi du micro."],
      mots: () => ["Tes mots", CRITERES.tics({ ok: !res.texte.total, mots: motsTrouves(res) })],
    };
    return A.resume(res).map((l) => { const [label, texte] = dits[l.cle](l); return { cle: l.cle, etat: l.etat, label, texte }; });
  }
  const motsTrouves = (res) => (res.texte ? Object.values(res.texte.marqueurs).flatMap((c) => Object.keys(c)) : []);
  const historique = (h) => ((h.priorites || []).length ? VERDICTS[h.priorites[0]] : h.indice === null || h.indice === undefined ? "Pas assez de voix pour juger." : "Ça sonnait solide.");

  function rapport(res) {
    const L = ["EN CLAIR", verdict(res), ...lignes(res).map((l) => `- ${l.label} : ${l.texte}`)];
    if (res.score.priorites.length) L.push("", "QUOI FAIRE", ...res.score.priorites.map((k) => `- ${A.EXERCICES[k][0]}. ${A.EXERCICES[k][1]}`));
    return L.join("\n");
  }

  // ---------- Bilan de la routine ----------
  // b : RoutineCalc.bilan(). Mêmes seuils que les critères de la routine.
  function bilan(b, seuils) {
    const p = b.precedent, L = [], existe = (v) => v !== null && v !== undefined;
    const ecart = p && existe(b.indiceMoyen) && existe(p.indiceMoyen) ? b.indiceMoyen - p.indiceMoyen : null;
    L.push({ etat: "info", label: "Ton score", texte: `${b.indiceMoyen ?? "–"} sur 100 : ${niveau(b.indiceMoyen).toLowerCase()}.` + (ecart === null ? "" : ecart ? ` ${Math.abs(ecart)} point${Math.abs(ecart) > 1 ? "s" : ""} de ${ecart > 0 ? "plus" : "moins"} que la dernière fois.` : " Comme la dernière fois.") });
    if (b.finsTotal) L.push({ etat: b.finsDescend === b.finsTotal ? "ok" : "moyen", label: "Tes fins", texte: b.finsDescend === b.finsTotal ? "Ta voix s'est posée à la fin, chaque fois." : b.finsDescend ? `Ta voix s'est posée à la fin ${b.finsDescend} fois sur ${b.finsTotal}. Le reste du temps, on pouvait croire que tu hésitais.` : "Ta voix ne s'est jamais posée à la fin : on pouvait croire que tu hésitais." });
    if (existe(b.debitMoyen)) { const ok = b.debitMoyen < seuils.articulation; L.push({ etat: ok ? "ok" : "moyen", label: "Ta vitesse", texte: ok ? "Tu as pris ton temps." : "Tu as parlé vite. Tu as le droit de ralentir." }); }
    if (existe(b.pauseMoyenne)) { const ok = b.pauseMoyenne >= seuils.pause; L.push({ etat: ok ? "ok" : "moyen", label: "Tes silences", texte: ok ? "Tu as laissé de vrais silences après ta décision." : "Tes silences étaient trop courts : ta décision n'avait pas le temps de frapper." }); }
    return L;
  }
  const texteBilan = (b, seuils) => ["EN CLAIR", ...bilan(b, seuils).map((l) => `- ${l.label} : ${l.texte}`), `- À travailler demain : ${b.priorite.titre}. ${b.priorite.exercice}`].join("\n");

  return { niveau, critere, impression, verdict, lignes, motsTrouves, historique, rapport, bilan, texteBilan, MOTS };
})(typeof module !== "undefined" && typeof require !== "undefined" ? require("./analyse.js") : { REP, resume, EXERCICES });

if (typeof module !== "undefined") module.exports = Interprete;
