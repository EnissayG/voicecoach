// Détection des tics et atténuateurs dans le texte : node tests/test-analyse.js
const { analyserTexte } = require("../js/analyse.js");
const cas = [
  ["Parce qu'il pleut.", ["parce qu'"]],
  ["Parce que je veux.", ["parce que"]],
  ["Fait qu’on y va.", ["fait qu'"]],
  ["Excusez-moi, pardon.", ["excusez-moi", "pardon"]],
  ["Un petit peu.", ["un petit peu"]],
  ["C'est bien. Je reste ici.", []],
];
let echecs = 0;
for (const [texte, attendu] of cas) {
  const vus = Object.values(analyserTexte(texte).marqueurs).flatMap((c) => Object.keys(c));
  const ok = vus.slice().sort().join() === attendu.slice().sort().join();
  if (!ok) echecs++;
  console.log(`  ${ok ? "ok  " : "ÉCHEC"} « ${texte} » → ${vus.join(", ") || "aucun"}`);
}
console.log(echecs ? `\n${echecs} échec(s).` : "\nTous les tests passent.");
process.exit(echecs ? 1 : 0);
