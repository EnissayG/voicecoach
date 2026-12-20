// Résultats en clair : jamais de jargon ni de valeur technique à l'écran. Lancer : node tests/test-interprete.js
"use strict";
const A = require("../js/analyse.js"), R = require("../js/routine.js"), I = require("../js/interprete.js"), S = require("./synth.js");
let echecs = 0;
const ok = (c, m) => { console.log((c ? "  ok   " : "  ÉCHEC ") + m); if (!c) echecs++; };
const JARGON = /undefined|null|NaN|n\/d|Hz|demi-ton|syllabe|syll\.|dB|[↘→↗]|énoncé/;
const son = (hz, fin, pause) => S.voix([{ silence: .4 }, { duree: 1.1, hz, hzFin: hz * .85 }, { silence: pause }, { duree: 1.6, hz, hzFin: fin }, { silence: .5 }], { graine: 3 });
const cas = (hz, fin, pause, texte, refHz = 120) => A.analyserSignal([son(hz, fin, pause)], S.SR, { refHz, texte });
const NON = "Pas ce soir. Je me garde la soirée.";
for (const [nom, res, attendu] of [
  ["affirmée", cas(120, 98, .9, NON), /solide/], ["question", cas(120, 160, .9, NON), /permission/], ["plate", cas(120, 120, .9, NON), /hésites/],
  ["trop haute", cas(150, 120, .9, NON), /tension/], ["sans silence", cas(120, 98, .3, NON), /frapper/], ["mots de trop", cas(120, 98, .9, "Genre, pas ce soir. Je veux juste dormir."), /poids/], ["sans texte ni voix posée", cas(120, 98, .9, "", undefined), /solide/],
]) {
  const c = R.criteres(res), im = I.impression(c), l = I.lignes(res);
  ok(attendu.test(im.titre), `${nom} : ${im.titre}`);
  ok(![im.titre, im.conseil || "", I.verdict(res), ...c.map((x) => x.texte), ...l.map((x) => x.label + x.texte)].some((t) => JARGON.test(t)), "  sans jargon");
  ok(l.length === A.resume(res).length && !!im.conseil === !R.reussie(c), "  même nombre de lignes que le rapport, conseil seulement si c'est raté");
}
console.log(echecs ? `\n${echecs} échec(s).` : "\nTous les tests passent.");
process.exit(echecs ? 1 : 0);
