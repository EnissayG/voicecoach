// Voix synthétiques à hauteur connue, pour tester le moteur sans micro.
// Une « phrase » = signal harmonique avec une enveloppe syllabique ; les silences séparent les phrases.
"use strict";

const SR = 44100;

// Graine fixe : les tests donnent toujours le même résultat.
function alea(graine = 1) {
  let s = graine >>> 0;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}

// segments : [{ duree, hz }] (phrase à hauteur hz) ou [{ silence: duree }]
// Options d'une phrase : hzFin (glissement final sur les 0,4 dernières secondes), syllabes/s, jitter (demi-tons).
function voix(segments, { sr = SR, graine = 7 } = {}) {
  const r = alea(graine);
  const total = segments.reduce((s, g) => s + (g.silence ?? g.duree), 0);
  const x = new Float32Array(Math.round(total * sr));
  let i0 = 0, phase = 0;
  for (const g of segments) {
    const n = Math.round((g.silence ?? g.duree) * sr);
    if (g.silence !== undefined) { for (let i = 0; i < n; i++) x[i0 + i] = (r() - 0.5) * 2e-4; i0 += n; continue; }
    const rate = g.syllabes || 4.5, jit = g.jitter ?? 0.4;
    // dérive lente aléatoire de la hauteur (prosodie), ± jit demi-tons
    const drift = [];
    for (let k = 0; k <= Math.ceil(g.duree * 3) + 1; k++) drift.push((r() * 2 - 1) * jit);
    for (let i = 0; i < n; i++) {
      const t = i / sr;
      const u = t * 3, k = Math.floor(u), f = u - k;
      let st = drift[k] * (1 - f) + drift[k + 1] * f;
      let hz = g.hz * Math.pow(2, st / 12);
      if (g.hzFin && t > g.duree - 0.4) hz = g.hz + (g.hzFin - g.hz) * (t - (g.duree - 0.4)) / 0.4;
      phase += 2 * Math.PI * hz / sr;
      let s = 0;
      for (let h = 1; h * hz < 4000 && h <= 25; h++) s += Math.sin(h * phase) / h;
      const env = 0.3 + 0.7 * Math.pow(Math.sin(Math.PI * rate * t), 2);
      const bord = Math.min(1, t / 0.02, (g.duree - t) / 0.02);
      x[i0 + i] = 0.12 * s * env * bord + (r() - 0.5) * 2e-4;
    }
    i0 += n;
  }
  return x;
}

// Sirène : glissement sinusoïdal (en demi-tons) entre bas et haut, nAllers allers-retours.
function sirene({ bas = 80, haut = 400, duree = 10, nAllers = 2, sr = SR } = {}) {
  const n = Math.round(duree * sr), x = new Float32Array(n);
  const sb = 12 * Math.log2(bas / 100), sh = 12 * Math.log2(haut / 100);
  let phase = 0;
  for (let i = 0; i < n; i++) {
    const t = i / sr;
    const c = 0.5 - 0.5 * Math.cos(2 * Math.PI * nAllers * t / duree); // 0 → 1 → 0
    const hz = 100 * Math.pow(2, (sb + (sh - sb) * c) / 12);
    phase += 2 * Math.PI * hz / sr;
    let s = 0;
    for (let h = 1; h * hz < 4000 && h <= 25; h++) s += Math.sin(h * phase) / h;
    const bord = Math.min(1, t / 0.05, (duree - t) / 0.05);
    x[i] = 0.12 * s * bord;
  }
  return x;
}

// Note tenue.
const note = (hz, duree = 3) => voix([{ silence: 0.3 }, { duree, hz, syllabes: 0.0001, jitter: 0.1 }, { silence: 0.3 }]);

// Prise de parole de ~durée secondes à hauteur hz, phrases de 2-3 s séparées de pauses ;
// option debutHz : les debutDuree premières secondes sont plus aiguës (début tendu).
function prise(hz, { duree = 22, debutHz = null, debutDuree = 3, graine = 3 } = {}) {
  const r = alea(graine), seg = [{ silence: 0.4 }];
  let t = 0;
  if (debutHz) { seg.push({ duree: debutDuree, hz: debutHz, hzFin: debutHz * 1.08 }, { silence: 0.5 }); t += debutDuree; }
  while (t < duree) {
    const d = 2 + r() * 1.2;
    seg.push({ duree: d, hz, hzFin: hz * 0.84 }, { silence: 0.45 + r() * 0.4 });
    t += d;
  }
  return voix(seg, { graine });
}

function wav(x, sr = SR) {
  const b = Buffer.alloc(44 + x.length * 2);
  b.write("RIFF", 0); b.writeUInt32LE(36 + x.length * 2, 4); b.write("WAVE", 8);
  b.write("fmt ", 12); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22);
  b.writeUInt32LE(sr, 24); b.writeUInt32LE(sr * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34);
  b.write("data", 36); b.writeUInt32LE(x.length * 2, 40);
  for (let i = 0; i < x.length; i++) b.writeInt16LE(Math.max(-32767, Math.min(32767, Math.round(x[i] * 32767))), 44 + i * 2);
  return b;
}

module.exports = { SR, voix, sirene, note, prise, wav, alea };
