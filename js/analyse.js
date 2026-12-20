// Analyse vocale (port JavaScript de analyse_voix.py). Fonctions pures : aucune dépendance au DOM.
const REP = {
  pauseMin: 0.25, finEnoncePause: 0.6, fenetreFin: 0.4, monte: 1.5, descend: -1.5,
  debitMin: 3.8, debitMax: 5.5, hautOk: 1.0, hautHaute: 2.5, chuteDb: 6,
  varBasse: 1.5, varHaute: 4.5, plancher: 65, plafond: 350,
};

const hzVersSt = (hz) => 12 * Math.log2(hz / 100);
const stVersHz = (st) => 100 * Math.pow(2, st / 12);

function centile(arr, p) {
  const a = arr.filter((v) => !Number.isNaN(v)).sort((x, y) => x - y);
  if (!a.length) return NaN;
  const i = (a.length - 1) * p / 100, lo = Math.floor(i), hi = Math.ceil(i);
  return a[lo] + (a[hi] - a[lo]) * (i - lo);
}
const mediane = (arr) => centile(arr, 50);
const moyenne = (a) => a.reduce((s, v) => s + v, 0) / a.length;
const ecartType = (a) => { const m = moyenne(a); return Math.sqrt(moyenne(a.map((v) => (v - m) ** 2))); };

function choisirCanal(canaux) {
  if (canaux.length === 1) return canaux[0];
  const rms = canaux.map((c) => { let s = 0; for (let i = 0; i < c.length; i += 7) s += c[i] * c[i]; return s; });
  const max = Math.max(...rms), min = Math.min(...rms);
  if (max > 0 && min < max / 100) return canaux[rms.indexOf(max)]; // canal quasi muet : on garde le bon
  const n = canaux[0].length, out = new Float32Array(n);
  for (const c of canaux) for (let i = 0; i < n; i++) out[i] += c[i] / canaux.length;
  return out;
}

function sousEchantillonner(x, sr) {
  const d = Math.max(1, Math.round(sr / 11025));
  if (d === 1) return { y: Float32Array.from(x), sr2: sr };
  const n = Math.floor(x.length / d), y = new Float32Array(n);
  for (let i = 0; i < n; i++) { let s = 0; for (let k = 0; k < d; k++) s += x[i * d + k]; y[i] = s / d; }
  return { y, sr2: sr / d };
}

// Volume en dB (fenêtre de Hann de 64 ms, pas de 10 ms)
function volume(y, sr2) {
  const hop = 0.01, W = Math.round(0.064 * sr2), w = new Float32Array(W);
  let sw = 0;
  for (let i = 0; i < W; i++) { w[i] = 0.5 - 0.5 * Math.cos(2 * Math.PI * (i + 0.5) / W); sw += w[i]; }
  const t = [], db = [];
  for (let c = W / 2; c + W / 2 <= y.length; c += hop * sr2) {
    const s = Math.round(c - W / 2);
    let e = 0;
    for (let i = 0; i < W; i++) e += w[i] * y[s + i] * y[s + i];
    t.push(c / sr2);
    db.push(10 * Math.log10(e / sw / 4e-10 + 1e-12));
  }
  return { t, db };
}

function seuilParole(db) {
  const bruit = centile(db, 10), crete = centile(db, 99);
  return Math.max(crete - 25, bruit + 0.35 * (crete - bruit));
}

// Hauteur par YIN, sur la même grille de temps que le volume. Retourne des demi-tons (réf. 100 Hz) ou NaN.
function hauteur(y, sr2, t, db, gate, plancher = REP.plancher, plafond = REP.plafond) {
  const tauMin = Math.max(2, Math.floor(sr2 / plafond)), tauMax = Math.ceil(sr2 / plancher);
  const W = Math.round(0.032 * sr2);
  const d = new Float64Array(tauMax + 2), cm = new Float64Array(tauMax + 2);
  const st = new Array(t.length).fill(NaN);
  for (let k = 0; k < t.length; k++) {
    if (db[k] < gate) continue;
    const s = Math.round(t[k] * sr2 - (W + tauMax) / 2);
    if (s < 0 || s + W + tauMax + 1 >= y.length) continue;
    for (let tau = 1; tau <= tauMax + 1; tau++) {
      let sum = 0;
      for (let j = 0; j < W; j++) { const v = y[s + j] - y[s + j + tau]; sum += v * v; }
      d[tau] = sum;
    }
    let run = 0;
    for (let tau = 1; tau <= tauMax + 1; tau++) { run += d[tau]; cm[tau] = run > 0 ? d[tau] * tau / run : 1; }
    let tau = -1;
    for (let q = tauMin; q <= tauMax; q++) {
      if (cm[q] < 0.15) { while (q + 1 <= tauMax && cm[q + 1] < cm[q]) q++; tau = q; break; }
    }
    if (tau < 0) {
      let best = tauMin;
      for (let q = tauMin; q <= tauMax; q++) if (cm[q] < cm[best]) best = q;
      if (cm[best] < 0.25) tau = best; else continue;
    }
    let tp = tau;
    const a = cm[tau - 1], b = cm[tau], c = cm[tau + 1], den = a - 2 * b + c;
    if (den > 0) tp = tau + 0.5 * (a - c) / den;
    const f = sr2 / tp;
    if (f >= plancher && f <= plafond) st[k] = hzVersSt(f);
  }
  // erreurs d'octave, lissage médian (5 trames), bribes < 40 ms
  const med = mediane(st);
  if (Number.isNaN(med)) return st;
  for (let k = 0; k < st.length; k++) {
    let v = st[k];
    if (Number.isNaN(v)) continue;
    for (let r = 0; r < 2; r++) { if (v - med > 9) v -= 12; else if (v - med < -9) v += 12; }
    st[k] = Math.abs(v - med) > 9 ? NaN : v;
  }
  let i = 0;
  while (i < st.length) {
    if (Number.isNaN(st[i])) { i++; continue; }
    let j = i;
    while (j < st.length && !Number.isNaN(st[j])) j++;
    if (j - i < 4) for (let q = i; q < j; q++) st[q] = NaN;
    else {
      const seg = st.slice(i, j);
      for (let q = i; q < j; q++) st[q] = mediane(seg.slice(Math.max(0, q - i - 2), q - i + 3));
    }
    i = j;
  }
  return st;
}

// Hauteur pour le test d'étendue vocale (sirène, notes tenues). Même YIN que hauteur(), mais de 50 à 800 Hz
// et SANS correction d'octave ni filtre autour de la médiane (une sirène couvre deux octaves ou plus).
// À la place : lissage médian sur 5 trames, coupure à tout saut de plus de 4 demi-tons entre deux trames
// consécutives, puis rejet des bribes voisées de moins de 100 ms. hauteur() et analyserSignal sont inchangés.
function hauteurEtendue(canaux, sr) {
  const x = choisirCanal(canaux);
  const { y, sr2 } = sousEchantillonner(x, sr);
  const { t, db } = volume(y, sr2);
  if (t.length < 20) throw new Error("Enregistrement trop court.");
  const gate = seuilParole(db) - 10, plancher = 50, plafond = 800;
  const tauMin = Math.max(2, Math.floor(sr2 / plafond)), tauMax = Math.ceil(sr2 / plancher);
  const W = Math.round(0.032 * sr2);
  const d = new Float64Array(tauMax + 2), cm = new Float64Array(tauMax + 2);
  const brut = new Array(t.length).fill(NaN);
  for (let k = 0; k < t.length; k++) {
    if (db[k] < gate) continue;
    const s = Math.round(t[k] * sr2 - (W + tauMax) / 2);
    if (s < 0 || s + W + tauMax + 1 >= y.length) continue;
    for (let tau = 1; tau <= tauMax + 1; tau++) {
      let sum = 0;
      for (let j = 0; j < W; j++) { const v = y[s + j] - y[s + j + tau]; sum += v * v; }
      d[tau] = sum;
    }
    let run = 0;
    for (let tau = 1; tau <= tauMax + 1; tau++) { run += d[tau]; cm[tau] = run > 0 ? d[tau] * tau / run : 1; }
    let tau = -1;
    for (let q = tauMin; q <= tauMax; q++) {
      if (cm[q] < 0.15) { while (q + 1 <= tauMax && cm[q + 1] < cm[q]) q++; tau = q; break; }
    }
    if (tau < 0) {
      let best = tauMin;
      for (let q = tauMin; q <= tauMax; q++) if (cm[q] < cm[best]) best = q;
      if (cm[best] < 0.25) tau = best; else continue;
    }
    let tp = tau;
    const a = cm[tau - 1], b = cm[tau], c = cm[tau + 1], den = a - 2 * b + c;
    if (den > 0) tp = tau + 0.5 * (a - c) / den;
    const f = sr2 / tp;
    if (f >= plancher && f <= plafond) brut[k] = hzVersSt(f);
  }
  // lissage médian (5 trames) à l'intérieur de chaque passage voisé : corrige les trames isolées
  const st = brut.slice();
  for (let i = 0; i < brut.length;) {
    if (Number.isNaN(brut[i])) { i++; continue; }
    let j = i;
    while (j < brut.length && !Number.isNaN(brut[j])) j++;
    const seg = brut.slice(i, j);
    for (let q = i; q < j; q++) st[q] = mediane(seg.slice(Math.max(0, q - i - 2), q - i + 3));
    i = j;
  }
  // continuité : un saut de plus de 4 demi-tons coupe le passage ; on rejette les bribes de moins de 100 ms
  const garder = new Array(st.length).fill(false);
  let deb = -1;
  const fermer = (fin) => { if (deb >= 0 && fin - deb >= 10) for (let q = deb; q < fin; q++) garder[q] = true; deb = -1; };
  for (let k = 0; k < st.length; k++) {
    if (Number.isNaN(st[k])) { fermer(k); continue; }
    if (deb >= 0 && Math.abs(st[k] - st[k - 1]) > 4) fermer(k);
    if (deb < 0) deb = k;
  }
  fermer(st.length);
  const out = st.map((v, k) => (garder[k] ? v : NaN));
  return { t, st: out, hz: out.map((v) => (Number.isNaN(v) ? NaN : stVersHz(v))) };
}

function segmenter(t, db, seuil, pauseMin, sonMin = 0.08) {
  const blocs = [];
  let deb = -1;
  for (let k = 0; k < db.length; k++) {
    const a = db[k] > seuil;
    if (a && deb < 0) deb = k;
    else if (!a && deb >= 0) { blocs.push([t[deb] - 0.005, t[k - 1] + 0.005]); deb = -1; }
  }
  if (deb >= 0) blocs.push([t[deb] - 0.005, t[t.length - 1] + 0.005]);
  const fusion = [];
  for (const b of blocs) {
    if (fusion.length && b[0] - fusion[fusion.length - 1][1] < pauseMin) fusion[fusion.length - 1][1] = b[1];
    else fusion.push([...b]);
  }
  return fusion.filter((b) => b[1] - b[0] >= sonMin);
}

function noyaux(t, db, seuil, st, dipMin = 2) {
  const pics = [];
  for (let k = 1; k < db.length - 1; k++) if (db[k] > db[k - 1] && db[k] >= db[k + 1] && db[k] > seuil) pics.push(k);
  const g = [];
  for (const k of pics) {
    if (!g.length) { g.push(k); continue; }
    const j = g[g.length - 1];
    let creux = Infinity;
    for (let q = j; q <= k; q++) creux = Math.min(creux, db[q]);
    if (db[k] - creux >= dipMin) g.push(k);
    else if (db[k] > db[j]) g[g.length - 1] = k;
  }
  return g.filter((k) => { for (let q = Math.max(0, k - 2); q <= Math.min(st.length - 1, k + 2); q++) if (!Number.isNaN(st[q])) return true; return false; })
    .map((k) => ({ t: t[k], db: db[k] }));
}

function regression(xs, ys) {
  const n = xs.length, mx = moyenne(xs), my = moyenne(ys);
  let num = 0, den = 0;
  for (let i = 0; i < n; i++) { num += (xs[i] - mx) * (ys[i] - my); den += (xs[i] - mx) ** 2; }
  const pente = den > 0 ? num / den : 0;
  return { pente, ordonnee: my - pente * mx };
}

function analyserFin(t, st, a, b) {
  const tv = [], sv = [];
  for (let k = 0; k < t.length; k++) if (t[k] >= a && t[k] <= b && !Number.isNaN(st[k])) { tv.push(t[k]); sv.push(st[k]); }
  if (tv.length < 8) return null;
  const tFin = tv[tv.length - 1];
  const tw = [], sw = [];
  tv.forEach((x, i) => { if (x >= tFin - REP.fenetreFin) { tw.push(x); sw.push(sv[i]); } });
  if (tw.length < 8) return null;
  const { pente, ordonnee } = regression(tw, sw);
  const delta = pente * (tw[tw.length - 1] - tw[0]);
  const finVsPhrase = mediane(sv.filter((_, i) => tv[i] >= tFin - 0.15)) - mediane(sv);
  let direction = "plat";
  if (delta >= REP.monte) direction = "monte";
  else if (delta <= REP.descend) direction = "descend";
  else if (finVsPhrase <= -1.5) direction = "descend";
  else if (finVsPhrase >= 2) direction = "monte";
  return { direction, variation: delta, finVsPhrase, t0: tw[0], t1: tw[tw.length - 1], pente, ordonnee };
}

// ---------------- Texte ----------------
const MARQUEURS = {
  "hésitations": ["euh", "euhh", "heu", "hum", "hmm", "mmh"],
  "tics": ["genre", "tsé", "t'sais", "tu sais", "tu vois", "faque", "fait que", "en fait", "ben", "bah", "beh",
    "fait qu'", "mettons", "style", "bref", "whatever"],
  "atténuateurs": ["un peu", "peut-être", "peut être", "juste", "je pense", "j'pense", "je crois", "j'crois",
    "je sais pas", "j'sais pas", "jsais pas", "chais pas", "sais pas", "j'imagine", "on dirait", "sorte de",
    "plus ou moins", "si jamais", "si tu veux", "si ça te dérange pas", "je sais pas trop", "un petit peu"],
  "justifications": ["parce que", "parce qu'", "c'est juste que", "c'est pas que", "c'est que", "mais",
    "tu comprends", "comprends-tu"],
  "excuses": ["désolé", "désolée", "je m'excuse", "excuse-moi", "excusez-moi", "excuse", "pardon", "s'cuse"],
};
const CONSEILS = {
  "hésitations": "remplace le « euh » par un silence : une pause sonne réfléchie, un « euh » sonne perdu",
  "tics": "« genre », « bah », « en fait » ne portent rien : coupe-les, commence directement par l'idée",
  "atténuateurs": "« un peu », « juste », « je sais pas » affaiblissent ta décision : dis-la telle quelle",
  "justifications": "« mais », « parce que » ouvrent un débat : décision, une raison au maximum, puis un plan",
  "excuses": "ne t'excuse pas d'avoir un besoin : enlève « désolé »",
};

function syllabesTexte(t) {
  let total = 0;
  for (const mot of t.match(/[a-zàâäéèêëîïôöùûüçœæ]+/g) || []) {
    const g = mot.match(/[aeiouyàâäéèêëîïôöùûüœæ]+/g) || [];
    let n = g.length;
    if (n > 1 && /[^aeiouyàâäéèêëîïôöùûü]es?$/.test(mot)) n -= 1;
    total += g.length ? Math.max(n, 1) : 0;
  }
  return total;
}

function analyserTexte(texte) {
  const t = texte.toLowerCase().replace(/[’`]/g, "'");
  const mots = t.match(/[a-zàâäéèêëîïôöùûüçœæ'-]+/g) || [];
  const tout = [];
  for (const [cat, l] of Object.entries(MARQUEURS)) for (const e of l) tout.push([e, cat]);
  tout.sort((a, b) => b[0].length - a[0].length);
  const catDe = {};
  for (const [e, c] of tout) if (!(e in catDe)) catDe[e] = c;
  const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const motif = new RegExp("(?<![\\p{L}'])(" + tout.map(([e]) => esc(e) + (e.endsWith("'") ? "" : "(?!\\p{L})")).join("|") + ")", "gu");
  const trouves = {};
  for (const m of t.matchAll(motif)) {
    const c = catDe[m[1]];
    trouves[c] = trouves[c] || {};
    trouves[c][m[1]] = (trouves[c][m[1]] || 0) + 1;
  }
  const nComme = (t.match(/(?<![\p{L}])comme\s*,/gu) || []).length;
  if (nComme) { trouves.tics = trouves.tics || {}; trouves.tics["comme,"] = nComme; }
  let total = 0;
  for (const c of Object.values(trouves)) for (const n of Object.values(c)) total += n;
  return { texte: texte.trim(), nbMots: mots.length, marqueurs: trouves, total, syllabes: syllabesTexte(t) };
}

// ---------------- Analyse complète ----------------
function analyserSignal(canaux, sr, opts = {}) {
  const x = choisirCanal(canaux);
  const { y, sr2 } = sousEchantillonner(x, sr);
  const { t, db } = volume(y, sr2);
  if (t.length < 20) throw new Error("Enregistrement trop court.");
  const seuil = seuilParole(db);
  let st = hauteur(y, sr2, t, db, seuil - 10, opts.plancher, opts.plafond);
  if (st.every((v) => Number.isNaN(v))) throw new Error("Aucune voix détectée (trop court, trop bas ou trop de bruit ?).");

  const voise = st.map((v) => !Number.isNaN(v));
  const infos = segmenter(t, db, seuil, REP.pauseMin).map(([a, b]) => {
    let n = 0, nv = 0;
    const dbs = [];
    for (let k = 0; k < t.length; k++) if (t[k] >= a && t[k] <= b) { n++; if (voise[k]) nv++; dbs.push(db[k]); }
    return { a, b, vs: nv * 0.01, vf: n ? nv / n : 0, niv: centile(dbs, 90) };
  });
  const parole = infos.filter((x) => x.vs >= 0.1 && x.vf >= 0.4);
  if (!parole.length) throw new Error("Aucune phrase détectée : parle plus près du micro.");
  const refNiv = mediane(parole.map((x) => x.niv));
  const blocs = [], ignores = [];
  for (const x of infos) {
    if (x.vs >= 0.1 && x.vf >= 0.4 && x.niv >= refNiv - 10) blocs.push([x.a, x.b]);
    else if (x.b - x.a >= 0.2) ignores.push({ debut: x.a, fin: x.b, ecartDb: refNiv - x.niv, partVoisee: x.vf });
  }
  st = st.map((v, k) => (blocs.some(([a, b]) => t[k] >= a && t[k] <= b) ? v : NaN));
  const nx = noyaux(t, db, seuil, st).filter((n) => blocs.some(([a, b]) => n.t >= a && n.t <= b));

  const texte = (opts.texte || "").trim();
  const pauses = blocs.map(([, b], k) => (k + 1 < blocs.length ? blocs[k + 1][0] - b : null));
  let nEcrites = texte ? (texte.match(/[^.!?…]+[.!?…]+/g) || []).length : 0;
  if (texte && /[^.!?…\s][^.!?…]*$/.test(texte)) nEcrites += 1;
  let fins;
  if (nEcrites) {
    const ordre = pauses.map((p, k) => [p, k]).filter(([p]) => p !== null).sort((a, b) => b[0] - a[0]).map(([, k]) => k);
    fins = new Set([...ordre.slice(0, Math.max(0, nEcrites - 1)), blocs.length - 1]);
  } else {
    fins = new Set(pauses.map((p, k) => (p === null || p >= REP.finEnoncePause ? k : -1)).filter((k) => k >= 0));
  }

  const phrases = blocs.map(([a, b], k) => {
    const nn = nx.filter((n) => n.t >= a && n.t <= b);
    return {
      numero: k + 1, debut: a, fin: b, duree: b - a, pauseApres: pauses[k], finEnonce: fins.has(k),
      syllabes: nn.length, finVoix: analyserFin(t, st, a, b),
      chute: nn.length >= 3 ? mediane(nn.slice(0, -1).map((n) => n.db)) - nn[nn.length - 1].db : null,
    };
  });

  const tempsParole = phrases[phrases.length - 1].fin - phrases[0].debut;
  const phonation = phrases.reduce((s, p) => s + p.duree, 0);
  const sv = st.filter((v) => !Number.isNaN(v));
  const medSt = mediane(sv);
  const h = {
    medianeHz: stVersHz(medSt), medianeSt: medSt, variabilite: ecartType(sv),
    basseHz: stVersHz(centile(sv, 10)), hauteHz: stVersHz(centile(sv, 90)),
  };
  if (opts.refHz) { h.refHz = opts.refHz; h.ecartSt = medSt - hzVersSt(opts.refHz); }

  const tx = texte ? analyserTexte(texte) : null;
  const sylAuto = nx.length;
  const syl = tx && tx.syllabes ? tx.syllabes : sylAuto;
  const d = {
    syllabes: syl, source: tx && tx.syllabes ? "texte" : "acoustique", detectees: sylAuto,
    debit: syl / tempsParole, articulation: syl / phonation, articulationAcoustique: sylAuto / phonation,
  };
  if (opts.refArt) d.ecartRefPct = 100 * (d.articulationAcoustique / opts.refArt - 1);

  const res = {
    duree: x.length / sr, tempsParole, phonation, hauteur: h, debit: d,
    pauses: { nombre: pauses.filter((p) => p !== null).length, moyenne: pauses.some((p) => p !== null) ? moyenne(pauses.filter((p) => p !== null)) : null },
    phrases, ignores, texte: tx, courbes: { t, st, db, seuil },
  };
  // Valeur déjà calculée, exposée telle quelle : la pause après le premier énoncé (la décision),
  // quand il y a au moins deux énoncés.
  const enonces = phrases.filter((p) => p.finEnonce);
  res.pauseDecision = enonces.length >= 2 ? enonces[0].pauseApres : null;
  res.score = calculerScore(res);
  return res;
}

const EXERCICES = {
  fins: ["Pose ta voix à la fin", "Dis 5 phrases courtes en laissant tomber ta voix sur le dernier mot, comme si tu posais un verre sur la table. Exagère d'abord, puis refais-le normalement."],
  hauteur: ["Reviens à ta voix détendue", "Souffle un grand coup, relâche les épaules, fais un « mmm » tranquille, puis commence ta phrase à cette hauteur-là, sans te presser."],
  debit: ["Prends ton temps", "Laisse une seconde de silence après chaque idée. Ça va te sembler trop lent, mais à l'écoute, ça sonne calme."],
  volume: ["Garde ta force jusqu'au dernier mot", "Lance ton dernier mot vers quelqu'un à 3 mètres. On doit l'entendre aussi bien que le premier, même si ta voix baisse."],
  mots: ["Moins de mots, plus de poids", "Garde ta décision, une seule raison, et ce que tu proposes. Redis-la, puis laisse le silence après."],
  monotone: ["Un peu plus de vie", "Choisis le mot important et appuie dessus, un peu plus fort. Puis laisse retomber ta voix à la fin."],
};

function calculerScore(res) {
  const parts = {};
  const fins = res.phrases.filter((p) => p.finEnonce && p.finVoix).map((p) => p.finVoix);
  if (fins.length) parts.fins = [35 * fins.reduce((s, f) => s + (f.direction === "descend" ? 1 : f.direction === "plat" ? 0.5 : 0), 0) / fins.length, 35];
  const h = res.hauteur;
  if (h.ecartSt !== undefined) parts.hauteur = [h.ecartSt <= REP.hautOk ? 20 : Math.max(0, 20 * (1 - (h.ecartSt - REP.hautOk) / 3.5)), 20];
  const v = res.debit.articulation;
  if (v) parts.debit = [v >= REP.debitMin && v <= REP.debitMax ? 20 : v < REP.debitMin ? Math.max(0, 20 * (1 - (REP.debitMin - v) / 1.5)) : Math.max(0, 20 * (1 - (v - REP.debitMax) / 1.7)), 20];
  const ch = res.phrases.filter((p) => p.chute !== null);
  if (ch.length) parts.volume = [15 * ch.filter((p) => p.chute < REP.chuteDb).length / ch.length, 15];
  if (res.texte && res.texte.nbMots) parts.mots = [Math.max(0, 15 - 4 * Math.min(1, 30 / res.texte.nbMots) * res.texte.total), 15];
  const tot = Object.values(parts).reduce((s, [p]) => s + p, 0), max = Object.values(parts).reduce((s, [, m]) => s + m, 0);
  const prio = Object.entries(parts).map(([k, [p, m]]) => [k, p / m]).filter(([, r]) => r < 0.8).sort((a, b) => a[1] - b[1]).map(([k]) => k);
  if (h.variabilite < REP.varBasse && prio.length < 3) prio.push("monotone");
  return { indice: max ? Math.round(100 * tot / max) : null, parties: parts, priorites: prio.slice(0, 3) };
}

// ---------------- Rapport texte (à copier dans Claude) ----------------
const fr = (x, n = 1) => (x === null || x === undefined || Number.isNaN(x) ? "n/d" : x.toFixed(n).replace(".", ","));
const FL = { descend: "↘ descend", monte: "↗ monte", plat: "→ plate" };

function resume(res) {
  const h = res.hauteur, d = res.debit;
  const fins = res.phrases.filter((p) => p.finEnonce && p.finVoix);
  const nD = fins.filter((p) => p.finVoix.direction === "descend").length;
  const nM = fins.filter((p) => p.finVoix.direction === "monte").length;
  const lignes = [];
  lignes.push({ cle: "fins", label: "Fins de phrases", etat: !fins.length ? "info" : nD === fins.length ? "ok" : nM ? "mal" : "moyen",
    texte: fins.length ? `${nD} sur ${fins.length} descendent` + (nM ? `, ${nM} monte${nM > 1 ? "nt" : ""} comme une question` : "") : "pas assez de voix pour juger" });
  if (h.ecartSt !== undefined) {
    const e = h.ecartSt;
    lignes.push({ cle: "hauteur", label: "Hauteur", etat: e <= REP.hautOk ? "ok" : e <= REP.hautHaute ? "moyen" : "mal",
      texte: `${fr(h.medianeHz, 0)} Hz, ${fr(Math.abs(e))} demi-ton ${e >= 0 ? "au-dessus" : "en dessous"} de ta voix posée` });
  } else lignes.push({ cle: "hauteur", label: "Hauteur", etat: "info", texte: `${fr(h.medianeHz, 0)} Hz` });
  const v = h.variabilite;
  lignes.push({ cle: "expr", label: "Expressivité", etat: v < REP.varBasse || v > REP.varHaute ? "moyen" : "ok",
    texte: v < REP.varBasse ? `assez monotone (${fr(v)} demi-ton)` : v > REP.varHaute ? `très variable (${fr(v)} demi-tons), peut sonner nerveux` : `vivante mais contrôlée (${fr(v)} demi-tons)` });
  const a = d.articulation;
  lignes.push({ cle: "debit", label: "Débit", etat: a >= REP.debitMin && a <= REP.debitMax ? "ok" : "moyen",
    texte: `${fr(a)} syllabes/s, ${a > REP.debitMax ? "rapide" : a < REP.debitMin ? "lent" : "posé"}` + (d.ecartRefPct !== undefined ? ` (${fr(Math.abs(d.ecartRefPct), 0)} % plus ${d.ecartRefPct > 0 ? "rapide" : "lent"} que ta calibration)` : "") });
  const ch = res.phrases.filter((p) => p.chute !== null), nC = ch.filter((p) => p.chute >= REP.chuteDb).length;
  if (ch.length) lignes.push({ cle: "volume", label: "Dernier mot", etat: nC ? "moyen" : "ok", texte: nC ? `ta voix s'éteint dans ${nC} phrase${nC > 1 ? "s" : ""} sur ${ch.length}` : "volume tenu jusqu'au bout" });
  if (res.ignores.length) lignes.push({ cle: "ignores", label: "Passages écartés", etat: "moyen", texte: `${res.ignores.length} passage(s) trop faible(s) ou presque sans voix (à ${res.ignores.map((s) => fr(s.debut) + " s").join(", ")})` });
  const tx = res.texte;
  if (tx) {
    const det = Object.values(tx.marqueurs).flatMap((c) => Object.entries(c).map(([e, n]) => `« ${e} »${n > 1 ? " ×" + n : ""}`)).join(", ");
    lignes.push({ cle: "mots", label: "Mots", etat: tx.total ? "moyen" : "ok", texte: tx.total ? `${tx.total} tic(s) ou atténuateur(s) : ${det}` : `aucun tic en ${tx.nbMots} mots` });
  }
  return lignes;
}

function rapportTexte(res, meta = {}) {
  const L = [];
  L.push(`Analyse vocale${meta.nom ? " : " + meta.nom : ""}${meta.date ? " (" + meta.date + ")" : ""}`);
  if (res.score.indice !== null) L.push(`Indice d'assurance : ${res.score.indice}/100`);
  for (const l of resume(res)) L.push(`- ${l.label} : ${l.texte}`);
  if (res.score.priorites.length) L.push("Priorités : " + res.score.priorites.map((k) => EXERCICES[k][0]).join(" ; "));
  L.push("Phrase par phrase :");
  for (const p of res.phrases) {
    const f = p.finVoix;
    L.push(`  ${p.numero}. ${fr(p.debut)} s, ${fr(p.duree)} s : ${f ? FL[f.direction] + " (" + (f.variation >= 0 ? "+" : "−") + fr(Math.abs(f.variation)) + " demi-ton)" : "fin n/d"}${p.finEnonce ? ", fin d'énoncé" : ""}${p.pauseApres !== null ? ", pause " + fr(p.pauseApres, 2) + " s" : ""}${p.chute !== null && p.chute >= REP.chuteDb ? ", dernier mot qui s'éteint" : ""}`);
  }
  if (res.texte) L.push(`Texte : « ${res.texte.texte} »`);
  if (res.hauteur.refHz) L.push(`Voix posée de référence : ${fr(res.hauteur.refHz, 0)} Hz`);
  return L.join("\n");
}

if (typeof module !== "undefined") module.exports = { REP, analyserSignal, analyserTexte, rapportTexte, resume, stVersHz, hzVersSt, EXERCICES, CONSEILS, fr, FL, hauteurEtendue, centile, mediane, moyenne };

