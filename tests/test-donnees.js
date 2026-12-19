// Stockage, import initial, fusion des séances et changement de compte : node tests/test-donnees.js
const memoire = new Map();
globalThis.localStorage = { getItem: (k) => (memoire.has(k) ? memoire.get(k) : null), setItem: (k, v) => memoire.set(k, String(v)), removeItem: (k) => memoire.delete(k) };
globalThis.document = { dispatchEvent() {} };
let echecs = 0;
const ok = (nom, v) => { if (!v) echecs++; console.log(`  ${v ? "ok  " : "ÉCHEC"} ${nom}`); };
const charger = () => { delete require.cache[require.resolve("../js/donnees.js")]; return require("../js/donnees.js"); };

const t = Date.parse("2026-12-01T12:00:00Z");
localStorage.setItem("coach-voix-profil-v1", JSON.stringify({ refHz: 130, date: new Date(t).toISOString(), prises: [] }));
localStorage.setItem("coach-voix-v1", JSON.stringify({ histo: [{ ts: t, nom: "memo.m4a", phrase: "Non.", indice: 80, fins: "1/2", priorites: [] }] }));
let D = charger();
const file = D.File.lire();
ok("les données déjà présentes attendent l'envoi", Object.keys(file).sort().join() === `analyses:${t},profils:`);
ok("le nom du fichier importé n'est pas envoyé", !JSON.stringify(file).includes("memo.m4a"));
localStorage.removeItem("coach-voix-envoi-v1");
D = charger();
ok("un deuxième import donne les mêmes lignes", JSON.stringify(D.File.lire()) === JSON.stringify(file));

const s = { id: 5, date: "2026-12-01", debut: t, termine: false, etapes: [{ cle: "a", ts: 1 }, { cle: "b", ts: 5 }] };
D.Seances.ecrire(s);
const ligne = D.File.lire()["seances:5"];
D.recevoir("seances", [Object.assign({}, ligne, { etapes: [{ cle: "a", ts: 3 }, { cle: "b", ts: 2 }, { cle: "c", ts: 4 }] })]);
ok("séance fusionnée : la prise la plus récente de chaque étape", D.Seances.lire()[0].etapes.map((e) => e.cle + e.ts).sort().join() === "a3,b5,c4");
D.recevoir("profils", [Object.assign({}, file["profils:"], { ref_hz: 99 })]);
ok("une valeur en attente d'envoi n'est pas écrasée", D.Profil.lire().refHz === 130);

ok("premier compte : garde les données locales", D.Sync.choisirCompte("A") === false && D.Profil.lire().refHz === 130);
ok("autre compte : ne voit rien et n'a rien à envoyer", D.Sync.choisirCompte("B") === true && !D.Profil.lire() && !D.Analyses.lire().length && !Object.keys(D.File.lire()).length);
ok("retour du premier compte : tout revient", D.Sync.choisirCompte("A") === true && D.Profil.lire().refHz === 130 && D.Analyses.lire()[0].nom === "memo.m4a");
console.log(echecs ? `\n${echecs} échec(s).` : "\nTous les tests passent.");
process.exit(echecs ? 1 : 0);
