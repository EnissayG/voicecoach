// Tests de la calibration et de hauteurEtendue, sur des voix synthétiques à hauteur connue.
// Lancer : node tests/test-calibration.js
"use strict";
const A = require("../js/analyse.js");
const C = require("../js/calibration.js");
const S = require("./synth.js");

let echecs = 0;
const ok = (cond, msg) => { console.log((cond ? "  ok   " : "  ÉCHEC ") + msg); if (!cond) echecs++; };
const prise = (hz, type, o = {}) => C.analyserPrise([S.prise(hz, o)], S.SR, type);

for (const vrai of [110, 125]) {
  console.log(`\nVoix posée réelle : ${vrai} Hz, début tendu (+4 demi-tons pendant 3 s) dans chaque prise`);
  const debut = vrai * Math.pow(2, 4 / 12);
  const prises = [
    prise(vrai, "texte", { debutHz: debut, graine: 11 }),
    prise(vrai, "comptage", { debutHz: debut, graine: 12 }),
    prise(vrai, "spontane", { debutHz: debut, graine: 13 }),
  ];
  const r = C.combiner(prises);
  ok(Math.abs(r.refHz - vrai) <= 2, `référence ${r.refHz} Hz (attendu ${vrai} ± 2)`);
  ok(!r.bloquant && r.controles.every((c) => c.etat === "ok"), "contrôles de qualité tous au vert : " + r.controles.map((c) => c.etat).join(", "));
  // La phrase tendue dure exactement 3 s ; le moteur ajoute 5 ms de marge à chaque phrase, donc
  // quelques trames de bord peuvent dépasser. On exige moins de 1 % de trames tendues gardées.
  const kept = prises.flatMap((p) => p.trames), seuilTendu = A.hzVersSt(vrai * Math.pow(2, 2.5 / 12));
  const nTendues = kept.filter((v) => v > seuilTendu).length;
  ok(nTendues / kept.length < 0.01, `début tendu ignoré (${nTendues} trame(s) tendue(s) gardée(s) sur ${kept.length})`);
  // Sans ignorer le début, les trames tendues seraient bien présentes : le test ci-dessus a donc du sens.
  const sansIgnorer = C.tramesUtiles(A.analyserSignal([S.prise(vrai, { debutHz: debut, graine: 11 })], S.SR, {}), 0);
  ok(Math.max(...sansIgnorer) > A.hzVersSt(vrai * Math.pow(2, 3 / 12)), "témoin : sans la règle des 3 s, le début aigu serait compté");
  ok(r.p10Hz < r.refHz && r.p90Hz > r.refHz, `plage ${r.p10Hz}–${r.p90Hz} Hz autour de la référence`);
  ok(r.refArt > 2 && r.refArt < 8, `articulation acoustique médiane ${r.refArt} syll./s`);
}

console.log("\nContrôle : prises trop courtes");
{
  const courtes = ["texte", "comptage", "spontane"].map((t, i) => prise(115, t, { duree: 4, graine: 20 + i }));
  const r = C.combiner(courtes);
  const c = r.controles.find((x) => x.cle === "total");
  ok(r.bloquant && c.etat === "mal", `bloquant : « ${c.texte} »`);
  ok(!!c.refaire, `propose de refaire la prise « ${c.refaire} »`);
}

console.log("\nContrôle : trois prises trop différentes");
{
  const p = [prise(110, "texte", { graine: 31 }), prise(111, "comptage", { graine: 32 }), prise(135, "spontane", { graine: 33 })];
  const r = C.combiner(p);
  const c = r.controles.find((x) => x.cle === "ecart");
  ok(c && c.etat === "moyen", `écart signalé : « ${c && c.texte} »`);
  ok(c && c.refaire === "spontane", "la prise qui s'écarte est bien « Parole spontanée »");
}

console.log("\nContrôle : passage écarté (bruit faible au milieu)");
{
  const x = S.prise(115, { graine: 41 });
  // un long passage chuchoté (très faible) : il sera écarté par le moteur
  const faible = S.voix([{ silence: 0.6 }, { duree: 9, hz: 115 }, { silence: 0.6 }], { graine: 42 }).map((v) => v * 0.2);
  const y = new Float32Array(x.length + faible.length);
  y.set(x.subarray(0, x.length / 2)); y.set(faible, x.length / 2); y.set(x.subarray(x.length / 2), x.length / 2 + faible.length);
  const p = C.analyserPrise([y], S.SR, "texte");
  const r = C.combiner([p, prise(115, "comptage", { graine: 43 }), prise(115, "spontane", { graine: 44 })]);
  ok(p.partEcartee > 0.2 && r.controles.some((c) => c.cle === "ecarte-texte"), `${Math.round(100 * p.partEcartee)} % écarté, avertissement présent`);
}

console.log("\nhauteurEtendue : sirène 80 → 400 Hz");
{
  const r = A.hauteurEtendue([S.sirene({ bas: 80, haut: 400, duree: 10, nAllers: 2 })], S.SR);
  const v = r.hz.filter((x) => !Number.isNaN(x));
  const min = Math.min(...v), max = Math.max(...v);
  ok(Math.abs(min - 80) <= 3, `plus grave trouvé : ${min.toFixed(1)} Hz`);
  ok(Math.abs(max - 400) <= 3, `plus aigu trouvé : ${max.toFixed(1)} Hz`);
  let saut = 0;
  for (let k = 1; k < r.st.length; k++) if (!Number.isNaN(r.st[k]) && !Number.isNaN(r.st[k - 1])) saut = Math.max(saut, Math.abs(r.st[k] - r.st[k - 1]));
  ok(saut < 1, `aucun saut d'octave (plus grand saut entre trames : ${saut.toFixed(2)} demi-ton)`);
  ok(v.length > 800, `${v.length} trames voisées sur ~1000`);
  const e = C.etendue({ sirene: v }, 110);
  ok(Math.abs(e.graveHz - 80) <= 3 && Math.abs(e.aiguHz - 400) <= 3, `centiles 2/98 de la sirène : ${e.graveHz}–${e.aiguHz} Hz`);
  // l'extraction de la parole, elle, couperait la sirène (filtre ±9 demi-tons autour de la médiane)
  const parole = A.analyserSignal([S.sirene({ bas: 80, haut: 400 })], S.SR, {}).courbes.st.filter((x) => !Number.isNaN(x));
  ok(A.stVersHz(Math.min(...parole)) > 85 || A.stVersHz(Math.max(...parole)) < 390, "témoin : l'extraction de la parole ne couvre pas toute la sirène");
}

console.log("\nÉtendue : notes tenues et position de la voix posée");
{
  const grave = C.analyserEtendue([S.note(85)], S.SR), aigu = C.analyserEtendue([S.note(340)], S.SR);
  const e = C.etendue({ grave, aigu }, 115);
  ok(e.graveHz === 85 && e.aiguHz === 340, `extrêmes ${e.graveHz} et ${e.aiguHz} Hz`);
  ok(e.etendueSt === 24 && e.octaves === 2, `étendue ${e.etendueSt} demi-tons, ${e.octaves} octaves`);
  ok(e.positionPct === 22 && e.alerte === null, `voix posée à ${e.positionPct} % de l'étendue, pas d'alerte`);
  ok(C.etendue({ grave, aigu }, 190).alerte === "haute", "alerte « haute » au-delà de 40 %");
  ok(C.etendue({ grave, aigu }, 90).alerte === "basse", "alerte « basse » sous 15 %");
}

console.log("\nRecalibrage");
{
  const j = 864e5, now = Date.parse("2026-12-16T12:00:00Z");
  const profil = { refHz: 120, date: new Date(now - 10 * j).toISOString() };
  ok(C.raisonsRecalibrer(profil, [], now).length === 0, "profil récent, pas d'analyses : rien à proposer");
  ok(C.raisonsRecalibrer({ ...profil, date: new Date(now - 31 * j).toISOString() }, [], now).some((r) => r.cle === "age"), "après 30 jours : recalibrage proposé");
  const hautes = Array.from({ length: 10 }, (_, i) => ({ ts: now - i * 3600e3, hz: 120 * Math.pow(2, 2.4 / 12) }));
  ok(C.raisonsRecalibrer(profil, hautes, now).some((r) => r.cle === "derive"), "10 analyses à +2,4 demi-tons : recalibrage proposé");
  const basses = hautes.map((a) => ({ ...a, hz: 120 * Math.pow(2, -2.4 / 12) }));
  ok(C.raisonsRecalibrer(profil, basses, now).some((r) => r.cle === "derive"), "10 analyses à −2,4 demi-tons : recalibrage proposé");
  ok(!C.raisonsRecalibrer(profil, hautes.slice(0, 9), now).length, "seulement 9 analyses : pas encore");
}

console.log("\nCalibration automatique : mesures et vérifications");
{
  const sr = S.SR, r = S.alea(5);
  const bruit = (db, sec) => { const a = 10 ** (db / 20) * Math.sqrt(3), x = new Float32Array(sec * sr); for (let i = 0; i < x.length; i++) x[i] = (r() * 2 - 1) * a; return x; };
  const sil = C.mesurerSilence(bruit(-60, 3), sr);
  ok(Math.abs(sil.bruitDb + 60) < 1, `bruit de fond mesuré : ${A.fr(sil.bruitDb)} dBFS (attendu −60)`);
  ok(C.verifierTest("silence", sil).ok, "silence calme accepté");
  const avecVoix = bruit(-60, 3); avecVoix.set(S.voix([{ duree: 0.8, hz: 120 }]), sr);
  const sv = C.mesurerSilence(avecVoix, sr);
  ok(!C.verifierTest("silence", sv).ok, "voix pendant le silence : test refait");

  const voixNette = S.prise(118, { graine: 61 });
  const sig = C.mesurerSignal(voixNette, sr);
  ok(sig.saturation === 0, "pas de saturation sur une voix normale");
  const sature = voixNette.map((v) => Math.max(-1, Math.min(1, v * 20)));
  const p = Object.assign(C.analyserPrise([sature], sr, "texte"), { signal: C.mesurerSignal(sature, sr) });
  const vs = C.verifierTest("texte", p);
  ok(!vs.ok && /sature/.test(vs.raison), `saturation détectée : « ${vs.raison} »`);
  const court = Object.assign(C.analyserPrise([S.prise(118, { duree: 5, graine: 62 })], sr, "comptage"), { signal: sig });
  ok(!C.verifierTest("comptage", court).ok, `prise de parole trop courte refaite (${court.secondesUtiles} s utiles)`);
  const bonne = Object.assign(C.analyserPrise([voixNette], sr, "spontane"), { signal: sig });
  ok(C.verifierTest("spontane", bonne).ok, "prise de parole correcte acceptée");

  const mm = C.analyserTenue(S.voix([{ silence: .3 }, { duree: .5, hz: 112, hzFin: 104 }, { silence: .3 }, { duree: .5, hz: 112, hzFin: 104 }, { silence: .3 }]), sr);
  ok(Math.abs(mm.medianeHz - 110) <= 4 && C.verifierTest("mmhmm", mm).ok, `« mm-hmm » : ${mm.medianeHz} Hz, ${mm.secondes} s`);
  const vo = C.analyserTenue(S.note(125, 4), sr);
  ok(vo.medianeHz === 125 && vo.stabiliteSt < 0.3 && C.verifierTest("voyelle", vo).ok, `voyelle tenue : ${vo.medianeHz} Hz, ±${vo.stabiliteSt} demi-ton`);
  ok(!C.verifierTest("aigu", C.analyserTenue(S.note(300, 0.8), sr)).ok, "note trop courte refaite");
  const sirOk = C.analyserTenue(S.sirene({ bas: 85, haut: 380 }), sr), sirMou = C.analyserTenue(S.sirene({ bas: 110, haut: 140 }), sr);
  ok(C.verifierTest("sirene", sirOk).ok, "sirène sur deux octaves acceptée");
  ok(!C.verifierTest("sirene", sirMou).ok, `sirène trop étroite refaite : « ${C.verifierTest("sirene", sirMou).raison} »`);

  const cr = (o) => C.verificationsCroisees(o);
  ok(cr({ bruitDb: -65, paroleDb: -25 }).find((x) => x.cle === "rsb").etat === "ok", "RSB 40 dB : fiable");
  ok(cr({ bruitDb: -50, paroleDb: -25 }).find((x) => x.cle === "rsb").etat === "moyen", "RSB 25 dB : un peu juste");
  ok(cr({ bruitDb: -40, paroleDb: -25 }).find((x) => x.cle === "rsb").etat === "mal", "RSB 15 dB : pas fiable");
  ok(cr({ refHz: 140, mmhmm: { medianeHz: 112 } }).find((x) => x.cle === "mmhmm").etat === "moyen", "voix parlée 3,9 demi-tons au-dessus du « mm-hmm » : signalé");
  ok(cr({ refHz: 115, mmhmm: { medianeHz: 112 } }).find((x) => x.cle === "mmhmm").etat === "ok", "voix parlée proche du « mm-hmm » : ok");
  ok(cr({ refHz: 340 }).some((x) => x.cle === "plausible"), "valeur invraisemblable signalée");
  ok(cr({ bruitDb: -65, paroleDb: -25, refHz: 115, mmhmm: { medianeHz: 112 } }).every((x) => x.source), "chaque vérification cite sa source");
}

console.log(echecs ? `\n${echecs} échec(s)` : "\nTous les tests passent.");
process.exit(echecs ? 1 : 0);
