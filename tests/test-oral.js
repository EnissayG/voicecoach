// Bilan du « Test avant l'oral » : agrégation des prises, priorités, écart avec le test précédent.
const assert = require("assert");
const T = require("../js/test-oral.js");

const a = T.synthese([
  { indice: 82, criteres: { fin: true, pause: true, debit: true, tics: true, hauteur: true } },
  { indice: 74, criteres: { fin: true, pause: false, debit: true, tics: true, hauteur: true } },
  { indice: 78, criteres: { fin: true, pause: false, debit: true, tics: true, hauteur: null } },
]);
assert.strictEqual(a.indice, 78);
assert.strictEqual(a.priorite.cle, "pause");
assert.strictEqual(a.priorite.pct, 33);
assert.strictEqual(a.atelier, "silences");
assert.strictEqual(a.pret, "presque"); // un point fragile : pas encore « prêt »
assert.ok(a.solides.some((d) => d.cle === "fin" && d.pct === 100));
assert.strictEqual(a.dims.find((d) => d.cle === "hauteur").total, 2); // null ignoré

const b = T.synthese([{ indice: 90, criteres: { fin: true, debit: true } }, { indice: 88, criteres: { fin: true, debit: true } }]);
assert.strictEqual(b.pret, "pret"); assert.strictEqual(b.priorite, null); assert.strictEqual(b.atelier, null);

const c = T.synthese([{ indice: 30, criteres: { fin: false, debit: false } }]);
assert.strictEqual(c.pret, "encore"); assert.strictEqual(c.fragiles.length, 2);

// Aucune prise exploitable : pas de verdict inventé.
const v = T.synthese([null, { indice: null, criteres: {} }]);
assert.strictEqual(v.indice, null); assert.strictEqual(v.pret, null); assert.deepStrictEqual(v.dims, []);

assert.strictEqual(T.ecart({ indice: 80 }, { indice: 65 }), 15);
assert.strictEqual(T.ecart({ indice: 60 }, { indice: 65 }), -5);
assert.strictEqual(T.ecart({ indice: 60 }, null), null);
assert.strictEqual(T.ecart({ indice: null }, { indice: 65 }), null);

// Chaque priorité renvoie vers un atelier qui existe.
const ateliers = require("../data/ateliers.json").map((x) => x.id).concat(["reformule", "impro"]);
for (const [k, id] of Object.entries(T.REMEDE)) assert.ok(ateliers.includes(id), `atelier manquant pour ${k} : ${id}`);

// Données du test.
const tests = require("../data/tests.json");
for (const t of tests) { assert.strictEqual(t.questions.length, 3); for (const q of t.questions) assert.ok(q.autre && q.astuce && q.qui, t.id + " " + q.id); }
console.log("test-oral : OK");
