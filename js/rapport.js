// Rapports PDF, fabriqués dans le navigateur avec jsPDF (vendor/), chargé seulement au premier clic. Rien n'est envoyé.
// Rapport.seance(session, precedente), Rapport.prise(res, infos), Rapport.progres().
const Rapport = (() => {
  const R = RoutineCalc, { Seances, Analyses } = Donnees;
  const C = { encre: [8, 41, 46], gris: [90, 115, 120], trait: [200, 226, 226], pale: [232, 246, 244], bulle: [228, 235, 238], vert: [8, 124, 128], fonce: [7, 92, 104], lime: [166, 232, 90], ok: [10, 160, 40], moyen: [222, 150, 10], mal: [212, 58, 60] };
  const L = 210, H = 297, M = 18, LARG = L - 2 * M;

  // ---------- Chargement ----------
  const base64 = async (url) => {
    const r = await fetch(url);
    if (!r.ok) throw new Error(url);
    const o = new Uint8Array(await r.arrayBuffer());
    let s = ""; for (let i = 0; i < o.length; i += 8192) s += String.fromCharCode(...o.subarray(i, i + 8192));
    return btoa(s);
  };
  let pret = null;
  function charger() {
    if (pret) return pret;
    const lib = window.jspdf ? Promise.resolve() : new Promise((ok, ko) => { const s = document.createElement("script"); s.src = "vendor/jspdf.umd.min.js"; s.onload = ok; s.onerror = () => { s.remove(); ko(new Error("jspdf")); }; document.head.append(s); });
    const image = fetch("img/mascotte.webp").then((r) => r.blob()).then(createImageBitmap).then((b) => {
      const c = document.createElement("canvas"); c.width = 420; c.height = Math.round(420 * b.height / b.width);
      c.getContext("2d").drawImage(b, 0, 0, c.width, c.height);
      return { png: c.toDataURL("image/png"), ratio: c.height / c.width };
    }).catch(() => null); // sans la mascotte, le rapport reste lisible
    pret = Promise.all([lib, base64("fonts/pdf-500.ttf"), base64("fonts/pdf-800.ttf"), image]).then(([, f5, f8, mascotte]) => ({ f5, f8, mascotte }));
    pret.catch(() => { pret = null; }); // un échec de réseau n'empêche pas de réessayer
    return pret;
  }

  // ---------- Petits outils de mise en page (millimètres) ----------
  // La police couvre le latin : le reste (émojis) est retiré.
  const propre = (t) => String(t).replace(/[\u00a0\u202f\u2009]/g, " ").replace(/[^\u0020-\u017f\u2013\u2014\u2018\u2019\u201c\u201d\u2026\u2212]/g, "").trim();
  function nouveau(r, titre, sous) {
    const doc = new window.jspdf.jsPDF({ unit: "mm", format: "a4", compress: true }), d = { doc, y: 0 };
    doc.addFileToVFS("r5.ttf", r.f5); doc.addFont("r5.ttf", "Ronde", "normal");
    doc.addFileToVFS("r8.ttf", r.f8); doc.addFont("r8.ttf", "Ronde", "bold");
    doc.setProperties({ title: propre(titre), creator: "Coach voix" }); doc.setLanguage("fr-CA");
    for (let k = 0; k < 46; k++) { const t = k / 45; doc.setFillColor(...C.vert.map((v, j) => Math.round(v + (C.fonce[j] - v) * t))); doc.rect(0, k, L, 46 - k, "F"); }
    doc.setFillColor(...C.lime); doc.rect(0, 46, L, 1.6, "F");
    if (r.mascotte) doc.addImage(r.mascotte.png, "PNG", L - 62, 3, 46, 46 * r.mascotte.ratio, undefined, "FAST");
    ecrire(d, "COACH VOIX", M, 14, { t: 9, gras: true, c: C.lime });
    ecrire(d, titre, M, 26, { t: 22, gras: true, c: [255, 255, 255], l: 118 });
    ecrire(d, sous, M, 36, { t: 10.5, c: [225, 245, 244], l: 118 });
    d.y = 58;
    return d;
  }
  // Écrit un texte sur plusieurs lignes au besoin ; retourne sa hauteur.
  function ecrire({ doc }, texte, x, y, { t = 10.5, gras = false, c = C.encre, l = LARG, align = "left", sec = false } = {}) {
    doc.setFont("Ronde", gras ? "bold" : "normal"); doc.setFontSize(t); doc.setTextColor(...c);
    const lignes = doc.splitTextToSize(propre(texte), l), pas = t * 0.3528 * 1.42;
    if (!sec) lignes.forEach((s, k) => doc.text(s, x, y + k * pas, { align }));
    return lignes.length * pas;
  }
  const haut = (d, texte, o) => ecrire(d, texte, 0, 0, Object.assign({ sec: true }, o));
  const large = ({ doc }, texte, t, gras) => { doc.setFont("Ronde", gras ? "bold" : "normal"); doc.setFontSize(t); return doc.getTextWidth(propre(texte)); };
  const place = (d, h) => { if (d.y + h > H - 18) { d.doc.addPage(); d.y = 20; } };
  function titre(d, texte, suite = 24) { place(d, 12 + suite); ecrire(d, texte, M, d.y + 5, { t: 14, gras: true, c: C.vert }); d.y += 11; }
  function pied(d) {
    const n = d.doc.getNumberOfPages();
    for (let k = 1; k <= n; k++) {
      d.doc.setPage(k);
      ecrire(d, "Mesures indicatives, faites par ton appareil. Compare-toi à toi-même, avec le même micro.", M, H - 9, { t: 8, c: C.gris, l: 140 });
      ecrire(d, `${k} / ${n}`, L - M, H - 9, { t: 8, c: C.gris, align: "right" });
    }
  }
  const teinte = (i) => (i === null || i === undefined ? C.gris : i >= 70 ? C.ok : i >= 50 ? C.moyen : C.mal);

  // ---------- Blocs ----------
  function anneau({ doc }, cx, cy, r, i) {
    const arc = (part, c, ep) => {
      doc.setDrawColor(...c); doc.setLineWidth(ep); doc.setLineCap("round");
      const n = Math.max(1, Math.round(72 * part)), p = (k) => { const a = -Math.PI / 2 + 2 * Math.PI * part * k / n; return [cx + r * Math.cos(a), cy + r * Math.sin(a)]; };
      for (let k = 0; k < n; k++) doc.line(...p(k), ...p(k + 1));
    };
    arc(1, C.trait, 3.2);
    if (i) arc(i / 100, teinte(i), 3.2);
  }
  function score(d, i, phrase, detail) {
    const { doc } = d;
    doc.setFillColor(...C.pale); doc.roundedRect(M, d.y, LARG, 46, 6, 6, "F");
    anneau(d, M + 25, d.y + 23, 16, i);
    ecrire(d, i ?? "–", M + 25, d.y + 25.5, { t: 25, gras: true, align: "center" });
    ecrire(d, "sur 100", M + 25, d.y + 31, { t: 7.5, c: C.gris, align: "center" });
    ecrire(d, Interprete.niveau(i).toUpperCase(), M + 52, d.y + 13, { t: 9, gras: true, c: teinte(i) });
    const h = ecrire(d, phrase, M + 52, d.y + 21, { t: 15, gras: true, l: LARG - 60 });
    ecrire(d, detail, M + 52, d.y + 21 + h, { t: 10, c: C.gris, l: LARG - 60 });
    d.y += 54;
  }
  function puce({ doc }, x, y, etat) { doc.setFillColor(...({ ok: C.ok, moyen: C.moyen, mal: C.mal }[etat] || C.gris)); doc.circle(x, y, 1.7, "F"); }
  function lignes(d, l) {
    for (const x of l) {
      const h = haut(d, x.texte, { l: LARG - 48 });
      place(d, h + 4);
      puce(d, M + 2, d.y + 2.6, x.etat);
      ecrire(d, x.label, M + 8, d.y + 4, { gras: true, l: 38 });
      ecrire(d, x.texte, M + 48, d.y + 4, { l: LARG - 48 });
      d.y += Math.max(h, haut(d, x.label, { gras: true, l: 38 })) + 3.2;
      d.doc.setDrawColor(...C.trait); d.doc.setLineWidth(0.2); d.doc.line(M, d.y - 1, L - M, d.y - 1);
      d.y += 1.2;
    }
    d.y += 4;
  }
  function encadre(d, t, texte) {
    const h = haut(d, texte, { l: LARG - 16 }) + haut(d, t, { t: 12, gras: true, l: LARG - 16 }) + 11;
    place(d, h);
    d.doc.setFillColor(...C.pale); d.doc.roundedRect(M, d.y, LARG, h, 5, 5, "F");
    d.doc.setFillColor(...C.lime); d.doc.roundedRect(M, d.y, 2.4, h, 1.2, 1.2, "F");
    const a = ecrire(d, t, M + 8, d.y + 8, { t: 12, gras: true, l: LARG - 16 });
    ecrire(d, texte, M + 8, d.y + 8.5 + a, { l: LARG - 16 });
    d.y += h + 5;
  }
  function barres(d, l) { // l = [{ nom, ok, total }]
    for (const x of l) {
      place(d, 9);
      const p = x.ok / x.total;
      ecrire(d, x.nom, M, d.y + 4, { l: 52 });
      d.doc.setFillColor(...C.trait); d.doc.roundedRect(M + 54, d.y + 0.8, LARG - 92, 4, 2, 2, "F");
      if (p) { d.doc.setFillColor(...teinte(100 * p)); d.doc.roundedRect(M + 54, d.y + 0.8, Math.max(4, (LARG - 92) * p), 4, 2, 2, "F"); }
      ecrire(d, x.texte || `${x.ok} sur ${x.total}`, L - M, d.y + 4.2, { gras: true, align: "right" });
      d.y += 8.4;
    }
    d.y += 4;
  }
  const jourCourt = (cle) => { const [a, m, j] = cle.split("-").map(Number); return new Date(a, m - 1, j).toLocaleDateString("fr-CA", { day: "numeric", month: "short" }); };
  function evolution(d, l) { // l = [{ date, indice }]
    place(d, 58);
    const { doc } = d, h = 40, bas = d.y + h + 4, pas = (LARG - 12) / Math.max(l.length, 6);
    for (const v of [0, 50, 100]) { const y = bas - h * v / 100; doc.setDrawColor(...C.trait); doc.setLineWidth(0.2); doc.line(M + 10, y, L - M, y); ecrire(d, v, M + 7, y + 1.2, { t: 7.5, c: C.gris, align: "right" }); }
    l.forEach((x, k) => {
      const w = Math.min(11, pas * 0.62), cx = M + 12 + pas * (k + 0.5), hb = Math.max(1.5, h * (x.indice || 0) / 100);
      doc.setFillColor(...(k === l.length - 1 ? C.vert : [140, 200, 200])); doc.roundedRect(cx - w / 2, bas - hb, w, hb, 1, 1, "F");
      ecrire(d, x.indice ?? "–", cx, bas - hb - 1.5, { t: 8, gras: true, align: "center" });
      ecrire(d, jourCourt(x.date), cx, bas + 4.5, { t: 6.8, c: C.gris, align: "center", l: 30 });
    });
    d.y = bas + 12;
  }
  // Une prise, comme dans l'app : leur bulle à gauche, la tienne à droite, puis ce qu'on a entendu.
  function bulle(d, qui, texte, moi) {
    const { doc } = d, max = 118, l = Math.min(max, Math.max(large(d, texte, 10.5, moi), large(d, qui, 7.5, true)) + 1), h = haut(d, texte, { gras: moi, l }) + 9.5, x = moi ? L - M - l - 10 : M;
    doc.setFillColor(...(moi ? C.vert : C.bulle)); doc.roundedRect(x, d.y, l + 10, h, 4, 4, "F");
    doc.rect(moi ? x + l + 6 : x, d.y + h - 4, 4, 4, "F");
    ecrire(d, qui, x + 5, d.y + 4.8, { t: 7.5, gras: true, c: moi ? [205, 240, 236] : C.gris });
    ecrire(d, texte, x + 5, d.y + 9.8, { gras: moi, c: moi ? [255, 255, 255] : C.encre, l });
    d.y += h + 2.5;
  }
  function priseEnBulles(d, p) {
    const texte = p.texte || "Réponse libre (mots non écrits)";
    const der = p.mesures.phrases.filter((x) => x.enonce && x.dir).pop(), crit = p.criteres.filter((c) => c.ok !== null && c.cle !== "volume").map((c) => Object.assign({}, c, { dir: der && der.dir, mots: (p.mesures.tics || []).map((t) => t.mot) }));
    const im = Interprete.impression(crit), i = p.mesures.indice, dit = im.titre + (im.conseil ? " " + im.conseil : "");
    place(d, 34 + haut(d, dit, { l: LARG - 24 }));
    if (p.contexte) bulle(d, "On te dit", p.contexte, false);
    bulle(d, "Toi", texte, true);
    d.doc.setFillColor(...teinte(i)); d.doc.roundedRect(M, d.y, 14, 7, 3.5, 3.5, "F");
    ecrire(d, i ?? "–", M + 7, d.y + 5, { t: 10.5, gras: true, c: [255, 255, 255], align: "center" });
    d.y += Math.max(7, ecrire(d, dit, M + 18, d.y + 4.8, { t: 10, c: C.gris, l: LARG - 18 })) + 7;
  }
  function tableau(d, tetes, l, cols) {
    const ligne = (c, gras) => {
      const h = Math.max(...c.map((t, k) => haut(d, t, { t: 8.5, gras, l: cols[k] - 3 }))) + 2.6;
      if (d.y + h > H - 18) { d.doc.addPage(); d.y = 20; if (!gras) ligne(tetes, true); }
      let x = M; c.forEach((t, k) => { ecrire(d, t, x, d.y + 3.6, { t: 8.5, gras, l: cols[k] - 3, c: gras ? C.vert : C.encre }); x += cols[k]; });
      d.y += h; d.doc.setDrawColor(...C.trait); d.doc.setLineWidth(0.2); d.doc.line(M, d.y, L - M, d.y); d.y += 1.2;
    };
    ligne(tetes, true); l.forEach((c) => ligne(c, false));
    d.y += 5;
  }

  const nb = (v, n = 1) => (v === null || v === undefined || Number.isNaN(v) ? "–" : v.toFixed(n).replace(".", ",").replace("-", "−"));
  const signe = (v) => (v === null || v === undefined || Number.isNaN(v) ? "–" : (v > 0 ? "+" : "") + nb(v));
  const longue = (d, heure) => new Date(d).toLocaleDateString("fr-CA", { weekday: "long", day: "numeric", month: "long", year: "numeric" }) + (heure ? ", " + new Date(d).toLocaleTimeString("fr-CA", { hour: "2-digit", minute: "2-digit" }) : "");
  const prenom = () => { const e = document.querySelector("#salutNom"); return e && e.textContent.trim(); };
  const pour = (t) => (prenom() ? `${prenom()} · ` : "") + t;
  const NOTE = "Fin et hauteur en demi-tons (une fin sous −1,5 descend ; la hauteur se compare à ta voix détendue). Vitesse en syllabes par seconde. Silence en secondes, après la première phrase.";
  const ETAPES = { echauffement: "Échauffement", echelle: "Échelle", phrases: "Phrase", scenario: "Scène" };

  // ---------- Rapports ----------
  function seance(d, se, prec) {
    const b = R.bilan(se, prec), prises = (se.prises || []).filter((p) => p.etape !== "calibration" && p.gardee), notees = prises.filter((p) => p.etape !== "echelle" || p.consigne === "affirmee");
    const l = Interprete.bilan(b, R.SEUILS), avant = Seances.lire().filter((x) => (x.debut || 0) <= se.debut);
    score(d, b.indiceMoyen, b.priorite.cle ? `À travailler : ${b.priorite.titre[0].toLowerCase()}${b.priorite.titre.slice(1)}.` : "Tout est réussi. Garde le cap.", `${b.reussies} étape${b.reussies > 1 ? "s" : ""} réussie${b.reussies > 1 ? "s" : ""}, ${b.nbPrises} prise${b.nbPrises > 1 ? "s" : ""}.`);
    titre(d, "En clair"); lignes(d, l);
    titre(d, "Ton exercice pour demain"); encadre(d, b.priorite.titre, b.priorite.exercice);
    const f = R.forces([se]); if (f.length) { titre(d, "Ce que tu maîtrises"); barres(d, f); }
    const s = R.parSeance(avant, 12); if (s.length > 1) { titre(d, "Ton évolution", 50); evolution(d, s); }
    if (notees.length) { titre(d, "Tes réponses, une par une", 40); notees.forEach((p) => priseEnBulles(d, p)); }
    if (prises.length) {
      titre(d, "Tous les chiffres");
      d.y += ecrire(d, NOTE, M, d.y + 2, { t: 8.5, c: C.gris }) + 4;
      tableau(d, ["Étape", "Score", "Fin", "Hauteur", "Vitesse", "Silence", "Ce que tu as dit"], prises.map((p) => {
        const m = p.mesures, der = m.phrases.filter((x) => x.enonce && x.dir).pop();
        return [(ETAPES[p.etape] || p.etape) + (p.etape === "echelle" ? ` (${{ question: "question", plate: "plate", affirmee: "affirmée" }[p.consigne]})` : p.total > 1 ? ` ${p.position}` : ""), String(m.indice ?? "–"), signe(der && der.st), m.ecartSt === null ? `${nb(m.hz, 0)} Hz` : signe(m.ecartSt), nb(m.articulation), nb(m.pause, 2), p.texte || "–"];
      }), [34, 14, 14, 18, 17, 17, 60]);
    }
  }
  function prise(d, res, { texte }) {
    const i = res.score.indice;
    score(d, i, Interprete.verdict(res), texte ? `« ${texte} »` : "Phrase sans texte écrit.");
    titre(d, "En clair"); lignes(d, Interprete.lignes(res));
    if (res.score.priorites.length) { titre(d, "Quoi faire maintenant"); res.score.priorites.forEach((k) => encadre(d, ...EXERCICES[k])); }
    titre(d, "Ta voix, dessinée", 66); courbe(d, res);
    titre(d, "Tous les chiffres");
    tableau(d, ["Phrase", "Début", "Durée", "Fin de la voix", "Silence après", "Dernier mot"], res.phrases.map((p) => [String(p.numero), `${nb(p.debut)} s`, `${nb(p.duree)} s`, p.finVoix ? `${{ descend: "descend", monte: "monte", plat: "plate" }[p.finVoix.direction]} (${signe(p.finVoix.variation)} demi-ton)` : "–", p.pauseApres === null ? "–" : `${nb(p.pauseApres, 2)} s`, p.chute === null ? "–" : p.chute >= REP.chuteDb ? `s'éteint (−${nb(p.chute)} dB)` : "tenu"]), [18, 20, 20, 52, 32, 32]);
    d.y += ecrire(d, `Hauteur : ${nb(res.hauteur.medianeHz, 0)} Hz${res.hauteur.ecartSt === undefined ? "" : ` (${signe(res.hauteur.ecartSt)} demi-ton par rapport à ta voix détendue)`}. Vitesse : ${nb(res.debit.articulation)} syllabes par seconde. Variation : ${nb(res.hauteur.variabilite)} demi-tons.`, M, d.y + 3, { t: 9, c: C.gris });
  }
  function courbe(d, res) {
    const { doc } = d, { t, st } = res.courbes, h = 48, t1 = t[t.length - 1], sv = st.filter((v) => !Number.isNaN(v)), ref = res.hauteur.refHz ? hzVersSt(res.hauteur.refHz) : null;
    const lo = Math.min(...sv, ref ?? Infinity) - 1.5, hi = Math.max(...sv, ref ?? -Infinity) + 1.5, X = (x) => M + 14 + x / t1 * (LARG - 16), Y = (s) => d.y + h - (s - lo) / (hi - lo) * h;
    doc.setFillColor(...C.pale); res.phrases.forEach((p) => doc.rect(X(p.debut), d.y, X(p.fin) - X(p.debut), h, "F"));
    ecrire(d, "aigu", M + 11, d.y + 4, { t: 8, c: C.gris, align: "right" }); ecrire(d, "grave", M + 11, d.y + h - 1, { t: 8, c: C.gris, align: "right" });
    if (ref !== null) { doc.setDrawColor(...C.gris); doc.setLineWidth(0.3); doc.setLineDashPattern([1.5, 1.2], 0); doc.line(M + 14, Y(ref), L - M, Y(ref)); doc.setLineDashPattern([], 0); ecrire(d, "ta voix posée", L - M, Y(ref) - 1.2, { t: 7.5, c: C.gris, align: "right" }); }
    doc.setFillColor(60, 110, 190);
    for (let k = 0; k < t.length; k += 2) if (!Number.isNaN(st[k])) doc.circle(X(t[k]), Y(st[k]), 0.5, "F");
    doc.setLineCap("round");
    for (const p of res.phrases) { const f = p.finVoix; if (!f || !p.finEnonce) continue; doc.setDrawColor(...{ descend: C.ok, monte: C.mal, plat: C.moyen }[f.direction]); doc.setLineWidth(1.5); doc.line(X(f.t0), Y(f.pente * f.t0 + f.ordonnee), X(f.t1), Y(f.pente * f.t1 + f.ordonnee)); }
    d.y += h + 6;
    d.y += ecrire(d, "Le trait de couleur montre la fin de ta phrase : vert, elle se pose ; rouge, elle remonte ; orange, elle reste en l'air.", M, d.y, { t: 8.5, c: C.gris }) + 5;
  }
  function progres(d, ses) {
    const T = TableauCalc, tout = T.prises(ses, window.CoachVoix.etat.histo), n = R.serie(ses, R.jourCle()), s = T.points(tout).slice(-12).map((x) => ({ date: x.jour, indice: x.indice }));
    const { ici, avant } = T.periode(tout, 30, R.jourCle()), moy = T.moyenne(ici), de = avant.length >= 5 && moy !== null ? moy - T.moyenne(avant) : null, pl = (v) => (Math.abs(v) > 1 ? "s" : "");
    score(d, moy, moy === null ? "Rien ces 30 derniers jours. On s'y remet ?" : de === null ? "Voilà où tu en es." : de >= 3 ? "Tu montes." : de <= -3 ? "Un petit creux. Continue." : "Tu tiens ton niveau.",
      `Score moyen des 30 derniers jours${de === null ? "" : ` : ${Math.abs(de)} point${pl(de)} ${de >= 0 ? "de plus" : "de moins"} que les 30 jours d'avant`}. ${ici.length} prise${pl(ici.length)}, ${n} jour${pl(n)} de routine de suite.`);
    if (s.length) { titre(d, "Ton score", 50); evolution(d, s); }
    const c = T.criteres(ici, avant), der = c[c.length - 1];
    if (c.length) { titre(d, "Ce que tu maîtrises"); barres(d, c.map((x) => ({ nom: x.nom, ok: x.taux, total: 100, texte: `${x.taux} %` }))); }
    if (der && der.taux < 80) { const e = R.conseil(der.cle); titre(d, "À travailler en premier"); encadre(d, e.titre, e.exercice); }
    const v = T.situations(ici).filter((x) => x.n).sort((a, b) => b.indice - a.indice); if (v.length) { titre(d, "Selon la situation"); d.y += ecrire(d, "Ton score moyen.", M, d.y + 2, { t: 9.5, c: C.gris }) + 4; barres(d, v.map((x) => ({ nom: x.nom, ok: x.indice, total: 100, texte: String(x.indice) }))); }
    const a = tout.slice(-15).reverse(); if (a.length) { titre(d, "Tes dernières prises"); tableau(d, ["Date", "Score", "Phrase"], a.map((x) => [jourCourt(x.jour), String(x.indice), x.texte]), [28, 18, 128]); }
  }

  async function faire(titrePdf, sous, nom, remplir) {
    const r = await charger(), d = nouveau(r, titrePdf, sous);
    remplir(d); pied(d);
    d.doc.save(`coach-voix-${nom}.pdf`);
  }
  // Branche un bouton : message pendant la fabrication, et en cas d'échec.
  function brancher(b, action) {
    b.addEventListener("click", async () => {
      const avant = b.textContent;
      b.disabled = true; b.textContent = "Un instant…";
      try { await action(); b.textContent = "PDF prêt ✓"; }
      catch (e) { console.warn("Rapport PDF", e); b.textContent = "Échec. Réessayer"; }
      b.disabled = false;
      setTimeout(() => { b.textContent = avant; }, 2500);
    });
  }
  return {
    brancher,
    seance: (se, prec) => faire("Ta séance", pour(longue(se.debut, true)), `seance-${se.date}`, (d) => seance(d, se, prec)),
    prise: (res, infos) => faire("Ta prise au studio", pour(longue(infos.date, true)), `studio-${R.jourCle(infos.date)}`, (d) => prise(d, res, infos)),
    progres: () => faire("Tes progrès", pour(longue(Date.now())), `progres-${R.jourCle()}`, (d) => progres(d, Seances.lire().filter((x) => (x.etapes || []).length))),
  };
})();
