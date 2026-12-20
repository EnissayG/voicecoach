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

// Détail des prises : tentatives numérotées, fusion, aller-retour avec Supabase, 30 séances au maximum.
const d = { id: 9, date: "2026-12-02", debut: t + 9, termine: false, etapes: [{ cle: "x", ts: 20 }], voix: { refHz: 130 } };
D.Seances.noterDetail(d, { cle: "x", ts: 10 }, { cle: "x", ts: 20 }, { cle: "y", ts: 15 });
D.Seances.noterDetail(d, { cle: "x", ts: 20, texte: "corrigé" });
const resume = (l) => l.map((p) => p.cle + p.tentative + (p.gardee ? "*" : "")).join();
ok("prises numérotées, la dernière est gardée, une réanalyse ne compte pas", resume(d.prises) === "x1,y1*,x2*" && d.prises[2].texte === "corrigé");
D.Seances.ecrire(d);
const ligneD = D.File.lire()["seances:9"];
ok("la ligne envoyée garde les mêmes colonnes", Object.keys(ligneD).sort().join() === Object.keys(ligne).sort().join());
const cal = { id: 10, date: "2026-12-02", debut: t + 10, etapes: [], calibration: { refHz: 118 }, prises: [{ cle: "calibration-texte", etape: "calibration", ts: 1 }, { cle: "x", ts: 2 }] };
D.Seances.ecrire(cal);
Object.assign(cal, { calibration: null, prises: cal.prises.slice(1) });
D.Seances.ecrire(cal);
const relue = D.Seances.lire().find((x) => x.id === 10);
ok("une calibration annulée ne revient pas à la fusion", !relue.calibration && resume(relue.prises) === "x1*");
D.Seances.ranger({ id: 9, date: "2026-12-02", debut: t + 9, etapes: [] }); localStorage.setItem("coach-voix-envoi-v1", "{}");
D.recevoir("seances", [ligneD]);
const recue = D.Seances.lire().find((x) => x.id === 9);
ok("le détail revient de Supabase, hors des étapes", resume(recue.prises) === "x1,y1*,x2*" && recue.voix.refHz === 130 && recue.etapes.length === 1);
for (let k = 0; k < 30; k++) D.Seances.ecrire({ id: 100 + k, date: "2026-12-03", debut: t + 100 + k, etapes: [], prises: [{ cle: "x", ts: k }] });
ok("détail gardé pour les 30 dernières séances seulement", D.Seances.lire().filter((x) => x.prises).length === 30 && !D.Seances.lire().find((x) => x.id === 9).prises);
ok("le vieux détail est aussi retiré de la ligne à envoyer", !JSON.stringify(D.File.lire()["seances:9"]).includes("_detail"));
localStorage.setItem("coach-voix-envoi-v1", JSON.stringify(file));

ok("premier compte : garde les données locales", D.Sync.choisirCompte("A") === false && D.Profil.lire().refHz === 130);
ok("autre compte : ne voit rien et n'a rien à envoyer", D.Sync.choisirCompte("B") === true && !D.Profil.lire() && !D.Analyses.lire().length && !Object.keys(D.File.lire()).length);
ok("retour du premier compte : tout revient", D.Sync.choisirCompte("A") === true && D.Profil.lire().refHz === 130 && D.Analyses.lire()[0].nom === "memo.m4a");

// ---------- Remise à zéro ----------
const quand = Date.now() - 1000;
D.Analyses.ajouter({ ts: quand + 500, phrase: "Après.", indice: 70, fins: "1/1", priorites: [] });
D.Progres.noter("mots-1", 80, true);
D.effacerAvant(quand);
ok("remise à zéro : ce qui est d'avant disparaît", !D.Profil.lire() && !D.Profil.historique().length && !D.Seances.lire().length);
ok("ce qui est d'après reste", D.Analyses.lire().length === 1 && D.Progres.lire()["mots-1"].ok && Object.keys(D.File.lire()).join() === `analyses:${quand + 500}`);
D.recevoir("seances", [Object.assign({}, ligneD, { modifie_le: new Date(t).toISOString() }), D.ligneRepere(quand)]);
ok("les vieilles lignes et le repère ne reviennent pas", !D.Seances.lire().length);
console.log(echecs ? `\n${echecs} échec(s).` : "\nTous les tests passent.");
process.exit(echecs ? 1 : 0);
