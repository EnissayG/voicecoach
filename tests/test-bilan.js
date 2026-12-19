// Bilan détaillé sur une séance factice de 11 prises gardées, analysées par le vrai moteur sur des voix synthétiques.
// Lancer : node tests/test-bilan.js          (ajouter --voir pour afficher le texte)
"use strict";
const memoire = new Map();
globalThis.localStorage = { getItem: (k) => (memoire.has(k) ? memoire.get(k) : null), setItem: (k, v) => memoire.set(k, String(v)), removeItem: (k) => memoire.delete(k) };
globalThis.document = undefined;
const A = require("../js/analyse.js"), R = require("../js/routine.js"), B = require("../js/bilan.js"), S = require("./synth.js");
globalThis.document = { dispatchEvent() {} };
const { Seances } = require("../js/donnees.js");

let echecs = 0;
const ok = (cond, msg) => { console.log((cond ? "  ok   " : "  ÉCHEC ") + msg); if (!cond) echecs++; };

const DEBUT = new Date(2026, 11, 19, 14, 5).getTime();
const deux = (pause, fin, graine, hz = 120) => S.voix([{ silence: .4 }, { duree: 1.1, hz, hzFin: hz * .85 }, { silence: pause }, { duree: 1.6, hz, hzFin: fin }, { silence: .5 }], { graine });
const une = (fin, graine) => S.voix([{ silence: .4 }, { duree: 1.4, hz: 120, hzFin: fin }, { silence: .5 }], { graine });
const s = { id: 1, date: "2026-12-19", debut: DEBUT, termine: true, etapes: [], voix: { refHz: 120, p10Hz: 108, p90Hz: 139, date: new Date(2026, 11, 1).toISOString() } };
let ts = DEBUT;
function prise(son, meta) {
  const res = A.analyserSignal([son], S.SR, { refHz: 120, texte: meta.texte || "" });
  const r = R.resumePrise(res, { ts: ts += 1000, cle: meta.cle, type: meta.etape });
  Seances.noterDetail(s, B.detailPrise(res, Object.assign({ source: "modele" }, meta), r.ts));
  if (meta.etape !== "echelle") s.etapes = [...s.etapes.filter((e) => e.cle !== r.cle), r];
  return r;
}
const NON = "Pas ce soir. Je me garde la soirée.";
const ph = (k, texte, plus) => Object.assign({ cle: "phrase-" + k, etape: "phrases", position: k + 1, total: 5, id: "p" + k, categorie: "dire-non", niveau: 2, contexte: "Viens chez moi ce soir !", texte }, plus);
prise(deux(.9, 100, 1), { cle: "echauffement", etape: "echauffement", position: 1, total: 1, categorie: "limite", niveau: 1, contexte: "Tu viens ?", texte: NON });
const e3 = {};
for (const [k, c, fin] of [[0, "question", 160], [1, "plate", 120], [2, "affirmee", 95]]) e3[c] = prise(deux(.9, fin, 2 + k), { cle: "echelle-" + c, etape: "echelle", position: k + 1, total: 3, consigne: c, categorie: "limite", niveau: 1, texte: NON });
const ev = R.evaluerEchelle(e3);
s.etapes.push(Object.assign({}, e3.affirmee, { cle: "echelle", criteres: Object.assign({}, e3.affirmee.criteres, { echelle: ev.ok }), reussie: ev.ok && e3.affirmee.reussie }));
prise(deux(.9, 100, 6), ph(0, NON));
prise(deux(.3, 160, 7), ph(1, NON)); prise(deux(.3, 120, 8), ph(1, NON)); prise(deux(.35, 150, 9), ph(1, NON)); // trois tentatives
prise(une(100, 10), ph(2, "Non, pas cette fois."));                                                             // une seule phrase
prise(deux(.9, 100, 11), ph(3, "Genre, pas ce soir. Je veux juste me reposer, genre.", { source: "libre" }));   // tics
prise(deux(.9, 100, 12, 150), ph(4, NON));                                                                      // trop haut
const sc = (k, texte, source) => ({ cle: "scenario-" + k, etape: "scenario", position: k + 1, total: 4, id: "sc", categorie: "relation", contexte: "Tu m'aimes plus ?", texte, source });
prise(deux(.9, 150, 13), sc(0, null, null));                                                                    // réponse libre sans texte
prise(deux(.9, 100, 14), sc(1, "Je t'aime. Ce soir, je me garde du temps.", "libre"));

const t = B.texteDetaille(s), gardees = s.prises.filter((p) => p.gardee);
if (process.argv.includes("--voir")) console.log("\n" + t + "\n");

console.log("Sections");
ok(gardees.length === 11 && s.prises.length === 13, "11 prises gardées, 13 tentatives");
let i = -1;
for (const x of ["BILAN DÉTAILLÉ", "Voix posée : 120 Hz", "RÉSUMÉ", "CE QUI A MARCHÉ", "CE QUI N'A PAS MARCHÉ", "DÉTAIL PRISE PAR PRISE", "PRIORITÉ POUR DEMAIN"]) { const j = t.indexOf(x); ok(j > i, "dans l'ordre : " + x); i = j; }
const court = R.texteBilan(R.bilan(s, null), s.date).split("\n");
ok(court.slice(1, -1).every((l) => t.includes(l)), "le résumé reprend les lignes du bilan court");
ok(t.endsWith(court[court.length - 1].replace("- Priorité n° 1 pour demain : ", "")), "la priorité est celle du bilan court");
ok(!/\|.*\|/.test(t), "pas de tableau Markdown");

console.log("\nRien d'inventé");
ok(!/undefined|null|NaN|Infinity|n\/d/.test(t), "aucune valeur technique qui traîne");
const blocs = t.split("DÉTAIL PRISE PAR PRISE")[1].split("PRIORITÉ POUR DEMAIN")[0].trim().split("\n\n");
ok(blocs.length === 11, "un bloc par prise gardée");
const f = (v, n) => Math.abs(v).toFixed(n).replace(".", ",");
blocs.forEach((b, k) => {
  // Tous les nombres du bloc doivent venir des données de cette prise (ou de ses tentatives précédentes).
  const p = gardees[k], source = [p, ...s.prises.filter((x) => x.cle === p.cle && !x.gardee)], permis = new Set(["100", "5,5", "0,7"]);
  for (const x of source) { const m = x.mesures; [[m.indice, 0], [m.hz, 0], [m.ecartSt, 1], [m.articulation, 1], [m.pause, 2], [m.chuteDb, 1], [m.variabiliteSt, 1], [x.tentative, 0], [x.position, 0], [x.total, 0], [x.niveau, 0]].forEach(([v, n]) => v !== null && v !== undefined && permis.add(f(v, n)));
    m.phrases.forEach((q, j) => { permis.add(String(j + 1)); if (q.st !== null) permis.add(f(q.st, 1)); }); (m.tics || []).forEach((q) => permis.add(String(q.n))); }
  const inconnus = (b.replace(/«[^»]*»/g, "").match(/\d+(?:,\d+)?/g) || []).filter((n) => !permis.has(n));
  ok(!inconnus.length, `${b.split("\n")[0]}${inconnus.length ? " : nombres inconnus " + inconnus : ""}`);
});

console.log("\nCas particuliers");
const bloc = (x) => blocs.find((b) => b.startsWith(x));
ok(/tentative 3 sur 3 \(gardée\)/.test(bloc("[Phrases du jour 2/5]")) && /Avant : tentative 1, .*tentative 2, /.test(bloc("[Phrases du jour 2/5]")), "tentatives précédentes sur une ligne");
ok(bloc("[Phrases du jour 3/5]").includes("— pause (un seul énoncé)"), "une seule phrase : pause « — » avec la raison");
ok(bloc("[Mini-scénario 1/4]").includes("Dit : réponse libre (texte non fourni)") && bloc("[Mini-scénario 1/4]").includes("— tics (texte non fourni)"), "réponse libre sans texte");
ok(bloc("[Phrases du jour 4/5]").includes("« genre » ×2") && bloc("[Phrases du jour 4/5]").includes("« juste » ×1") && /- Tics : « genre » ×2, « juste » ×1 \(non mesuré pour 1 prise sans texte\)/.test(t), "tics exacts, regroupés par mot");
ok(!/[✓✗] (fin|débit)/.test(bloc("[Échelle 1/3]")) && bloc("[Échelle 1/3]").includes("prise de comparaison"), "échelle : « question » n'est pas comptée comme un échec");
ok(/échelle : l'affirmée descend le plus/.test(bloc("[Échelle 3/3]")), "échelle : résultat sur l'affirmée");
const notees = gardees.filter((p) => p.etape !== "echelle" || p.consigne === "affirmee"), rate = (c) => notees.filter((p) => p.criteres.some((x) => x.cle === c && x.ok === false)).length;
ok(rate("fin") > 0 && t.includes(`- Fin qui monte ou reste plate : ${rate("fin")} prise`), `compte des fins ratées (${rate("fin")})`);
const n = t.split("CE QUI N'A PAS MARCHÉ")[1].split("DÉTAIL")[0].split("\n").filter((l) => / : \d+ prises? sur/.test(l)).map((l) => +l.match(/ : (\d+)/)[1]);
ok(n.length > 1 && n.every((v, k) => !k || v <= n[k - 1]), `du plus fréquent au moins fréquent (${n})`);

const ancienne = Object.assign({}, s); delete ancienne.prises;
ok(B.texteDetaille(ancienne).endsWith("Détail non disponible pour cette séance") && !B.disponible(ancienne), "ancienne séance : « Détail non disponible pour cette séance »");
const cal = Object.assign({}, s, { calibration: { refHz: 120, ancienHz: 126, graveHz: 82, aiguHz: 330, etendueSt: 24.1, positionPct: 27 }, prises: [{ cle: "calibration-texte", etape: "calibration", consigne: "texte", ts: 1, gardee: true, mesures: { hz: 121 } }, ...s.prises] });
const tc = B.texteDetaille(cal);
ok(/Calibration pendant la séance : 120 Hz \(avant : 126 Hz\)/.test(tc) && /lecture 121 Hz/.test(tc) && /82 à 330 Hz \(24,1 demi-tons\)/.test(tc) && !/calibration\]/i.test(tc), "calibration dans l'en-tête");
ok(/Étendue : non mesurée/.test(B.texteDetaille(Object.assign({}, cal, { calibration: { refHz: 120, ancienHz: null } }))), "étendue absente : « non mesurée »");

console.log(echecs ? `\n${echecs} échec(s).` : "\nTous les tests passent.");
process.exit(echecs ? 1 : 0);
