// Tableau de bord de la page Progrès : calculs. Lancer : node tests/test-tableau.js
"use strict";
const T = require("../js/tableau.js");
let echecs = 0;
const ok = (c, m) => { console.log((c ? "  ok   " : "  ÉCHEC ") + m); if (!c) echecs++; };
const jour = (j, h = 10) => new Date(2026, 11, j, h).getTime();
const se = { id: 1, date: "2026-12-18", debut: jour(18), termine: true, etapes: [{ ts: jour(18), indice: 60, texte: "Non.", categorie: "prix", criteres: { fin: true, pause: null }, priorites: ["debit"] }, { ts: jour(18, 11), indice: null, criteres: {} }] };
const an = (j, indice, plus = {}) => Object.assign({ ts: jour(j, 12), indice, fins: "1/2", ecartSt: 0.5, debit: 4, phrase: "Oui.", priorites: [] }, plus);
const l = T.prises([se], [an(19, 90, { ex: "Dire non", cat: "dire-non" }), an(19, 70, { ts: jour(19, 13), ex: "Dire non" }), an(10, 40)]);
ok(l.length === 4 && l[0].indice === 40 && l[3].indice === 70, "prises réunies, triées, sans celles qui n'ont pas de score");
ok(l[0].crit.fin === false && l[0].crit.hauteur && l[0].crit.debit && !("pause" in l[0].crit), "critères d'une analyse, sans inventer le silence");
const p = T.periode(l, 7, "2026-12-19");
ok(p.ici.length === 3 && p.avant.length === 1, "7 jours et les 7 d'avant");
ok(T.periode(l, 0, "2026-12-19").ici.length === 4, "tout");
ok(JSON.stringify(T.points(l).map((x) => x.indice)) === "[40,60,80]", "un point par jour");
ok(T.points([...l, an(1, 50, { ts: new Date(2026, 7, 1).getTime() })].map((x) => (x.jour ? x : T.prises([], [x])[0])).sort((a, b) => a.ts - b.ts))[0].semaine, "par semaine après 60 jours");
const c = T.criteres(p.ici, p.avant);
ok(c.find((x) => x.cle === "fin").taux === 33 && c.every((x) => x.ecart === null) && !c.some((x) => x.cle === "pause"), "taux ; pas d'écart avec trop peu de prises");
const j = T.journal(l);
ok(j.map((x) => x.jour).join() === "2026-12-19,2026-12-18,2026-12-10" && j[0].blocs.length === 1 && j[0].blocs[0].prises.length === 2 && j[0].indice === 80, "journal : jours récents d'abord, série regroupée");
ok(T.situations(l).find((x) => x.cat === "prix").indice === 60, "score par situation");
// ---------- Conseils ----------
const faire = (n, f) => Array.from({ length: n }, (_, i) => Object.assign({ ts: jour(19, 14) + i * 6e4, jour: "2026-12-19", indice: 75, crit: { fin: true, hauteur: true, debit: true }, cat: null, ex: "a" }, f(i)));
const cs = (l, n = 7) => T.conseils(l.sort((a, b) => a.ts - b.ts), n, "2026-12-19"), tit = (l, n) => cs(l, n).map((x) => x.titre).join(" | ");
const verif = (l, re, m, n) => { const t = tit(l, n); ok(re.test(t) && cs(l, n).length <= 3, `${m} : ${t}`); };
ok(T.conseils([], 7, "2026-12-19").length === 0, "aucune prise, aucun conseil");
verif(faire(3, () => ({})), /^Encore quelques prises$/, "trop peu de prises");
verif(faire(3, () => ({ jour: "2026-12-14" })), /On s'y remet/, "cinq jours sans pratique");
verif(faire(10, (i) => ({ crit: { fin: i > 6, hauteur: i > 6, debit: true } })), /stress.*Ta force/, "voix haute et fins qui montent");
verif(faire(10, (i) => ({ crit: { fin: true, debit: i > 6, pause: i > 6 } })), /Prends ta place/, "vite et sans silence");
verif(faire(10, (i) => ({ crit: { fin: true, pause: i > 4 } })), /Ose le silence/, "un seul point faible");
verif(faire(20, (i) => ({ ex: "s" + Math.floor(i / 5), indice: i % 5 ? 80 : 60 })), /démarres à froid/, "première prise plus faible");
verif(faire(20, (i) => ({ ex: "s" + Math.floor(i / 5), indice: i % 5 > 2 ? 60 : 80 })), /Arrête-toi plus tôt/, "fin de série plus faible");
verif(faire(12, (i) => ({ cat: i % 2 ? "prix" : "dire-non", indice: i % 2 ? 55 : 80 })), /ton défi/, "situation plus difficile");
verif(faire(10, () => ({ indice: 92 })), /niveau suivant/, "très bon score");
ok(!/undefined|NaN|null/.test(JSON.stringify(cs(faire(10, () => ({ crit: {} }))).map((x) => x.titre + x.texte))), "aucun critère mesuré : rien d'inventé");

console.log(echecs ? `\n${echecs} échec(s).` : "\nTous les tests passent.");
process.exit(echecs ? 1 : 0);
