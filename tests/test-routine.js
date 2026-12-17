// Tests des calculs de la routine : choix du jour, niveaux, critères, bilan, progression.
// Lancer : node tests/test-routine.js
"use strict";
const fs = require("fs"), path = require("path");
const A = require("../js/analyse.js");
const R = require("../js/routine.js");
const S = require("./synth.js");

let echecs = 0;
const ok = (cond, msg) => { console.log((cond ? "  ok   " : "  ÉCHEC ") + msg); if (!cond) echecs++; };
const data = (f) => JSON.parse(fs.readFileSync(path.join(__dirname, "..", "data", f), "utf8"));
const P = data("phrases.json"), SC = data("scenarios.json");

console.log("Choix du jour");
{
  const a = R.choisirDuJour(P, SC, [], "2026-12-16"), b = R.choisirDuJour(P, SC, [], "2026-12-16");
  ok(JSON.stringify(a) === JSON.stringify(b), "même date, même choix");
  ok(a.phrases.length === 5 && new Set(a.phrases.map((p) => p.categorie)).size === 5, "5 phrases de 5 catégories différentes");
  ok(a.echauffement.niveau === 1 && !a.phrases.some((p) => p.categorie === a.echauffement.categorie), "échauffement de niveau 1, dans une autre catégorie");
  const c = R.choisirDuJour(P, SC, [], "2026-12-17");
  const ca = a.phrases.map((p) => p.categorie).join(), cc = c.phrases.map((p) => p.categorie).join();
  ok(ca !== cc, `les catégories changent d'un jour à l'autre (${ca} / ${cc})`);
  ok(a.scenario.id !== c.scenario.id, "le scénario change d'un jour à l'autre");
  ok(a.phrases.every((p) => p.niveau === 1), "sans historique, tout est au niveau 1");
  // Sans historique, sur 60 jours : aucune phrase ne revient le lendemain, ni dans la même journée.
  let rep = 0, doublons = 0;
  let hier = new Set();
  for (let k = 0; k < 60; k++) {
    const d = new Date(Date.UTC(2026, 11, 1 + k)).toISOString().slice(0, 10);
    const c = R.choisirDuJour(P, SC, [], d);
    const ids = [c.echauffement.id, ...c.phrases.map((p) => p.id)];
    if (new Set(ids).size !== ids.length) doublons++;
    rep += ids.filter((id) => hier.has(id)).length;
    hier = new Set(ids);
  }
  ok(rep === 0, `sans historique, aucune phrase répétée d'un jour à l'autre sur 60 jours (${rep})`);
  ok(doublons === 0, "aucune phrase en double dans une même journée");
}

console.log("\nNiveaux selon les jours précédents");
{
  const et = (cat, niv, ok, ts) => ({ type: "phrase", categorie: cat, niveau: niv, reussie: ok, ts });
  const sessions = [
    { date: "2026-12-10", etapes: [et("prix", 1, true, 1), et("limite", 2, false, 1)] },
    { date: "2026-12-12", etapes: [et("prix", 1, false, 2), et("limite", 2, false, 2)] },
    { date: "2026-12-14", etapes: [et("prix", 1, true, 3)] },
    { date: "2026-12-16", etapes: [et("opinion", 1, true, 4), et("opinion", 1, true, 5)] },
  ];
  const n = R.niveaux(sessions, "2026-12-16");
  ok(n.prix === 2, `prix : 2 réussites sur 3 dont la dernière → niveau ${n.prix}`);
  ok(n.limite === 1, `limite : 2 échecs de suite au niveau 2 → niveau ${n.limite}`);
  ok(n.opinion === undefined, "les prises du jour même ne changent pas le choix du jour");
  const c = R.choisirDuJour(P, SC, sessions, "2026-12-16");
  const prix = c.phrases.find((p) => p.categorie === "prix");
  ok(!prix || prix.niveau === 2, "la phrase de prix du jour est de niveau 2 (si la catégorie est tirée)");
  // Les phrases vues dans les 7 derniers jours sont évitées quand c'est possible.
  const vu = { date: "2026-12-15", etapes: c.phrases.map((p) => ({ phraseId: p.id })) };
  const c2 = R.choisirDuJour(P, SC, [...sessions, vu], "2026-12-16");
  ok(c2.phrases.every((p) => !c.phrases.some((q) => q.id === p.id)), "les phrases vues récemment sont évitées");
}

console.log("\nCritères sur des voix synthétiques");
{
  const affirme = S.voix([{ silence: .4 }, { duree: 1.1, hz: 120, hzFin: 102 }, { silence: .9 }, { duree: 1.6, hz: 119, hzFin: 100 }, { silence: .5 }]);
  const res = A.analyserSignal([affirme], S.SR, { refHz: 120, texte: "Pas ce soir. Je me garde la soirée." });
  const c = R.criteres(res), get = (k) => c.find((x) => x.cle === k);
  ok(get("fin").ok === true, get("fin").texte);
  ok(get("hauteur").ok === true, get("hauteur").texte);
  ok(get("debit").ok === true, get("debit").texte);
  ok(get("pause").ok === true, get("pause").texte);
  ok(get("tics").ok === true, get("tics").texte);
  ok(R.reussie(c), "prise affirmée réussie");

  const question = S.voix([{ silence: .4 }, { duree: 1.1, hz: 125, hzFin: 150 }, { silence: .3 }, { duree: 1.6, hz: 128, hzFin: 160 }, { silence: .5 }], { graine: 9 });
  const rq = A.analyserSignal([question], S.SR, { refHz: 110, texte: "Pas ce soir. Je me garde la soirée ?" });
  const cq = R.criteres(rq), gq = (k) => cq.find((x) => x.cle === k);
  ok(gq("fin").ok === false, gq("fin").texte);
  ok(gq("hauteur").ok === false, gq("hauteur").texte);
  ok(gq("pause").ok === false, gq("pause").texte);
  ok(!R.reussie(cq), "prise en question ratée");

  const sansRef = R.criteres(A.analyserSignal([affirme], S.SR, { texte: "Euh, pas ce soir. Je me garde la soirée." }));
  ok(sansRef.find((x) => x.cle === "hauteur").ok === null, "sans calibration, la hauteur n'est pas notée");
  ok(sansRef.find((x) => x.cle === "tics").ok === false, "le « euh » est compté comme tic");

  const ech = R.evaluerEchelle({ question: R.resumePrise(rq), plate: R.resumePrise(rq), affirmee: R.resumePrise(res) });
  ok(ech.ok, "échelle : l'affirmée descend le plus");
  const ech2 = R.evaluerEchelle({ question: R.resumePrise(res), plate: R.resumePrise(rq), affirmee: R.resumePrise(rq) });
  ok(!ech2.ok, "échelle ratée quand l'affirmée monte");
}

console.log("\nBilan et progression");
{
  const e = (o) => Object.assign({ indice: 80, direction: "descend", articulation: 4.5, pauseDecision: 0.9, criteres: { fin: true, pause: true }, reussie: true }, o);
  const prec = { id: 1, date: "2026-12-15", debut: 1, etapes: [e({ indice: 60, direction: "monte", criteres: { fin: false } }), e({ indice: 70 })] };
  const se = { id: 2, date: "2026-12-16", debut: 2, etapes: [e({ categorie: "prix" }), e({ indice: 70, direction: "monte", categorie: "prix", pauseDecision: 0.4, criteres: { fin: false, pause: false } }), e({ indice: 90, categorie: "limite", criteres: { pause: false } })] };
  const b = R.bilan(se, prec);
  ok(b.indiceMoyen === 80 && b.finsDescend === 2 && b.finsTotal === 3, `indice moyen ${b.indiceMoyen}, fins ↘ ${b.finsDescend}/${b.finsTotal}`);
  ok(Math.abs(b.pauseMoyenne - (0.9 + 0.4 + 0.9) / 3) < 1e-9, `pause moyenne ${b.pauseMoyenne.toFixed(2)} s`);
  ok(b.precedent.indiceMoyen === 65, "comparaison avec la séance précédente");
  ok(b.priorite.cle === "pause", `priorité n° 1 : ${b.priorite.titre}`);
  const t = R.texteBilan(b, "2026-12-16");
  ok(t.includes("Fins ↘ : 2 sur 3") && t.includes("+15 point"), "texte du bilan prêt à coller");
  const sessions = [
    { date: "2026-12-13", etapes: [e()] }, { date: "2026-12-14", etapes: [e()] },
    { date: "2026-12-15", etapes: [e()] }, { date: "2026-12-16", etapes: [e()] },
  ];
  ok(R.serie(sessions, "2026-12-16") === 4, "série de 4 jours");
  ok(R.serie(sessions, "2026-12-17") === 4, "la série tient tant que la journée n'est pas finie");
  ok(R.serie(sessions, "2026-12-18") === 0, "un jour manqué remet la série à 0");
  const f = R.finsParCategorie([prec, se]);
  const fp = f.find((x) => x.categorie === "prix");
  ok(fp.descend === 1 && fp.total === 2, "taux de fins ↘ par catégorie");
  ok(R.parSeance([prec, se]).map((x) => x.indice).join() === "65,80", "indice moyen par séance");
}

console.log(echecs ? `\n${echecs} échec(s)` : "\nTous les tests passent.");
process.exit(echecs ? 1 : 0);
