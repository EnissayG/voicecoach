// Calibration guidée de la voix posée.
// Partie 1 : calculs purs (aucun DOM), testables sous Node : tests/test-calibration.js.
// Partie 2 : parcours guidé dans la page.
const CalibCalc = ((M) => {
  const IGNORER_S = 3;       // secondes de parole ignorées au début de chaque prise (souvent tendues)
  const MIN_UTILE_S = 12;    // voix utile minimale, toutes prises confondues
  const ECART_MAX_ST = 1.5;  // écart maximal entre les médianes des prises
  const ECARTE_MAX = 0.2;    // part maximale du temps de parole écartée dans une prise

  const TYPES = { texte: "Lecture", comptage: "Comptage", spontane: "Parole spontanée" };

  // Trames voisées des phrases retenues, sans les IGNORER_S premières secondes de parole.
  function tramesUtiles(res, ignorer = IGNORER_S) {
    const { t, st } = res.courbes, out = [];
    let cumul = 0;
    for (const p of res.phrases) {
      for (let k = 0; k < t.length; k++) {
        if (t[k] < p.debut || t[k] > p.fin) continue;
        if (cumul + (t[k] - p.debut) >= ignorer && !Number.isNaN(st[k])) out.push(st[k]);
      }
      cumul += p.duree;
    }
    return out;
  }

  // Analyse une prise de parole (lecture, comptage ou parole spontanée).
  function analyserPrise(canaux, sr, type) {
    const res = M.analyserSignal(canaux, sr, {});
    const trames = tramesUtiles(res);
    const parole = res.phrases.reduce((s, p) => s + p.duree, 0);
    const ecarte = res.ignores.reduce((s, x) => s + (x.fin - x.debut), 0);
    const medianeSt = trames.length ? M.mediane(trames) : NaN;
    return {
      type, trames, medianeSt,
      medianeHz: trames.length ? Math.round(M.stVersHz(medianeSt)) : null,
      secondesUtiles: Math.round(trames.length) / 100,
      partEcartee: parole + ecarte > 0 ? ecarte / (parole + ecarte) : 0,
      articulation: res.debit.articulationAcoustique,
      tempsParole: res.tempsParole,
    };
  }

  // Combine les prises : référence, plage, contrôles de qualité.
  function combiner(prises) {
    const toutes = prises.flatMap((p) => p.trames);
    const controles = [];
    const total = toutes.length / 100;
    let bloquant = false;
    if (total < MIN_UTILE_S) {
      bloquant = true;
      const courte = prises.slice().sort((a, b) => a.secondesUtiles - b.secondesUtiles)[0];
      controles.push({ cle: "total", etat: "mal", refaire: courte ? courte.type : null,
        texte: `Pas assez de voix utile : ${M.fr(total)} s sur ${MIN_UTILE_S} s nécessaires. Parle plus longtemps (20 à 30 s par prise), plus près du micro.` });
    } else controles.push({ cle: "total", etat: "ok", texte: `${M.fr(total)} s de voix utile au total.` });

    const avec = prises.filter((p) => !Number.isNaN(p.medianeSt));
    if (avec.length >= 2) {
      const meds = avec.map((p) => p.medianeSt);
      const ecart = Math.max(...meds) - Math.min(...meds);
      if (ecart > ECART_MAX_ST) {
        const centre = M.mediane(meds);
        const loin = avec.slice().sort((a, b) => Math.abs(b.medianeSt - centre) - Math.abs(a.medianeSt - centre))[0];
        const d = loin.medianeSt - centre;
        controles.push({ cle: "ecart", etat: "moyen", refaire: loin.type,
          texte: `Tes prises ne concordent pas (${M.fr(ecart)} demi-tons d'écart, maximum ${M.fr(ECART_MAX_ST)}). La prise « ${TYPES[loin.type] || loin.type} » s'écarte : ${M.fr(Math.abs(d))} demi-ton ${d > 0 ? "plus haut" : "plus bas"} que les autres.` });
      } else controles.push({ cle: "ecart", etat: "ok", texte: `Tes prises concordent (${M.fr(ecart)} demi-ton d'écart au maximum).` });
    }
    for (const p of prises) {
      if (p.partEcartee > ECARTE_MAX) controles.push({ cle: "ecarte-" + p.type, etat: "moyen", refaire: p.type,
        texte: `Prise « ${TYPES[p.type] || p.type} » : ${Math.round(100 * p.partEcartee)} % du temps de parole écarté (trop faible ou bruit). Rapproche-toi du micro ou trouve un endroit plus calme.` });
    }
    if (!toutes.length) return { refHz: null, controles, bloquant: true, total };
    const arts = prises.map((p) => p.articulation).filter((v) => v > 0);
    return {
      refHz: Math.round(M.stVersHz(M.mediane(toutes))),
      p10Hz: Math.round(M.stVersHz(M.centile(toutes, 10))),
      p90Hz: Math.round(M.stVersHz(M.centile(toutes, 90))),
      refArt: arts.length ? Math.round(M.mediane(arts) * 100) / 100 : null,
      total, controles, bloquant,
    };
  }

  // Valeurs de hauteur (Hz) d'une prise d'étendue (sirène ou note tenue).
  function analyserEtendue(canaux, sr) {
    const hz = M.hauteurEtendue(canaux, sr).hz.filter((v) => !Number.isNaN(v));
    if (hz.length < 10) throw new Error("Aucune note détectée : fais un son doux et continu, plus près du micro.");
    return hz;
  }

  // Extrêmes et position de la voix posée dans l'étendue.
  function etendue({ sirene, grave, aigu }, refHz) {
    const graveHz = grave && grave.length ? M.mediane(grave) : sirene && sirene.length ? M.centile(sirene, 2) : null;
    const aiguHz = aigu && aigu.length ? M.mediane(aigu) : sirene && sirene.length ? M.centile(sirene, 98) : null;
    if (!graveHz || !aiguHz || aiguHz <= graveHz) return null;
    const etendueSt = 12 * Math.log2(aiguHz / graveHz);
    const out = { graveHz: Math.round(graveHz), aiguHz: Math.round(aiguHz), etendueSt: Math.round(etendueSt * 10) / 10, octaves: Math.round(etendueSt / 12 * 10) / 10 };
    if (refHz) {
      out.positionPct = Math.round(100 * 12 * Math.log2(refHz / graveHz) / etendueSt);
      out.alerte = out.positionPct > 40 ? "haute" : out.positionPct < 15 ? "basse" : null;
    }
    return out;
  }

  // Raisons de proposer un recalibrage. analyses : [{ ts, hz }] (plus récentes en premier ou non).
  function raisonsRecalibrer(profil, analyses, maintenant = Date.now()) {
    if (!profil) return [];
    const r = [];
    const date = Date.parse(profil.date);
    if (date && maintenant - date > 30 * 864e5) r.push({ cle: "age", texte: `Ta dernière calibration date de ${Math.floor((maintenant - date) / 864e5)} jours.` });
    const depuis = Date.parse(profil.corrigeLe || profil.date) || 0;
    const recentes = analyses.filter((a) => a.hz > 0 && a.ts >= depuis).sort((a, b) => b.ts - a.ts).slice(0, 10);
    if (recentes.length === 10) {
      const e = M.moyenne(recentes.map((a) => M.hzVersSt(a.hz) - M.hzVersSt(profil.refHz)));
      if (Math.abs(e) > 2) r.push({ cle: "derive", texte: `Tes 10 dernières analyses sont en moyenne à ${M.fr(Math.abs(e))} demi-tons ${e > 0 ? "au-dessus" : "en dessous"} de ta référence.` });
    }
    return r;
  }

  // ---------- Mesures de la calibration automatique ----------
  // Niveaux en dBFS (0 dB = pleine échelle) par trames de 50 ms.
  function niveauxDb(pcm, sr) {
    const n = Math.round(0.05 * sr), out = [];
    for (let i = 0; i + n <= pcm.length; i += n) {
      let e = 0; for (let k = i; k < i + n; k++) e += pcm[k] * pcm[k];
      out.push(10 * Math.log10(e / n + 1e-12));
    }
    return out;
  }
  // Test de silence : bruit de fond de la pièce (médiane) et bruits ponctuels (centile 95).
  function mesurerSilence(pcm, sr) {
    const l = niveauxDb(pcm, sr);
    return { bruitDb: M.mediane(l), piquesDb: M.centile(l, 95) };
  }
  // Niveau de la voix (centile 90 des trames) et part d'échantillons saturés.
  function mesurerSignal(pcm, sr) {
    let sat = 0;
    for (let i = 0; i < pcm.length; i++) if (Math.abs(pcm[i]) >= 0.98) sat++;
    return { paroleDb: M.centile(niveauxDb(pcm, sr), 90), saturation: pcm.length ? sat / pcm.length : 0 };
  }
  // Son tenu (« mm-hmm », voyelle, note) : hauteur médiane, stabilité (écart-type en demi-tons), durée voisée.
  function analyserTenue(pcm, sr) {
    const st = M.hauteurEtendue([pcm], sr).st.filter((v) => !Number.isNaN(v));
    if (!st.length) return { medianeHz: null, stabiliteSt: null, secondes: 0, valeurs: [] };
    const med = M.mediane(st);
    // Variation robuste : écart absolu médian × 1,4826 (équivaut à l'écart-type pour une loi normale),
    // insensible à l'attaque et à la fin du son.
    const sd = 1.4826 * M.mediane(st.map((v) => Math.abs(v - med)));
    return { medianeHz: Math.round(M.stVersHz(med)), stabiliteSt: Math.round(sd * 100) / 100, secondes: st.length / 100, valeurs: st.map(M.stVersHz) };
  }

  // Vérifie un test juste après l'enregistrement. ok:false → le test est refait automatiquement.
  // m : mesures du test (selon le type) + signal (mesurerSignal).
  function verifierTest(type, m) {
    if (m.signal && m.signal.saturation > 0.001) return { ok: false, raison: "Ta voix sature le micro : éloigne-toi un peu (20 à 30 cm) ou parle moins fort." };
    switch (type) {
      case "silence":
        if (m.piquesDb - m.bruitDb > 20) return { ok: false, raison: "J'ai entendu un bruit ou une voix pendant le silence." };
        return { ok: true };
      case "mmhmm":
        return m.secondes >= 0.4 ? { ok: true } : { ok: false, raison: "Je n'ai pas entendu de « mm-hmm » : fais-le un peu plus fort, bouche fermée." };
      case "texte": case "comptage": case "spontane":
        if (m.secondesUtiles < 6) return { ok: false, raison: `Je n'ai entendu que ${M.fr(m.secondesUtiles)} s de voix utile : parle plus longtemps, un peu plus près du micro.` };
        if (m.partEcartee > ECARTE_MAX) return { ok: false, raison: `${Math.round(100 * m.partEcartee)} % de ta parole était trop faible ou bruitée : rapproche-toi du micro.` };
        return { ok: true };
      case "voyelle": case "grave": case "aigu":
        return m.secondes >= 1.5 ? { ok: true } : { ok: false, raison: "Le son était trop court ou trop faible : tiens-le au moins 3 secondes." };
      case "sirene": {
        if (m.valeurs.length < 100) return { ok: false, raison: "Je n'ai pas assez entendu la sirène : fais un « ouuu » continu." };
        const e = 12 * Math.log2(M.centile(m.valeurs, 98) / M.centile(m.valeurs, 2));
        return e >= 7 ? { ok: true } : { ok: false, raison: `La sirène ne couvrait que ${M.fr(e)} demi-tons : glisse plus loin vers le grave et vers l'aigu, sans forcer.` };
      }
      default: return { ok: true };
    }
  }

  // Vérifications croisées, chacune appuyée sur une source. x : { refHz, bruitDb, paroleDb, mmhmm, voyelle, etendue }
  function verificationsCroisees(x) {
    const out = [];
    if (x.bruitDb !== undefined && x.paroleDb !== undefined) {
      const rsb = x.paroleDb - x.bruitDb;
      out.push({ cle: "rsb", etat: rsb >= 30 ? "ok" : rsb >= 20 ? "moyen" : "mal",
        texte: `Rapport signal/bruit : ${M.fr(rsb, 0)} dB. ` + (rsb >= 30 ? "Pièce assez calme pour une mesure fiable."
          : rsb >= 20 ? "Un peu juste : on recommande au moins 30 dB pour l'analyse acoustique de la voix. La hauteur reste mesurable, mais refais la calibration dans un endroit plus calme si tu peux."
            : "Trop de bruit : la mesure n'est pas fiable. Refais la calibration dans un endroit calme."),
        source: "Deliyski, Shaw et Evans (2005), Journal of Voice" });
    }
    if (x.refHz && x.mmhmm && x.mmhmm.medianeHz) {
      const d = 12 * Math.log2(x.refHz / x.mmhmm.medianeHz);
      out.push({ cle: "mmhmm", etat: d > 2 ? "moyen" : "ok",
        texte: `Ton « mm-hmm » spontané : ${x.mmhmm.medianeHz} Hz. ` + (d > 2 ? `Ta voix parlée est ${M.fr(d)} demi-tons plus haute : tu parles peut-être au-dessus de ta hauteur naturelle. Pense au « mm-hmm » avant de parler.`
          : d < -2 ? `Ta voix parlée est ${M.fr(-d)} demi-tons plus basse que ton « mm-hmm » : rien d'inquiétant si elle ne grésille pas.`
            : "Ta voix parlée est proche de ta hauteur naturelle."),
        source: "Méthode du « mm-hmm » : Cooper (1973)" });
    }
    if (x.voyelle && x.voyelle.medianeHz) out.push({ cle: "voyelle", etat: "info",
      texte: `Voyelle « a » tenue à une hauteur confortable : ${x.voyelle.medianeHz} Hz (variation ±${M.fr(x.voyelle.stabiliteSt)} demi-ton).`,
      source: "Voyelle tenue du protocole CAPE-V : Kempster et coll. (2009)" });
    if (x.etendue && x.etendue.positionPct !== undefined) out.push({ cle: "position", etat: x.etendue.alerte ? "moyen" : "ok",
      texte: `Ta voix posée est à ${x.etendue.positionPct} % de ton étendue (${x.etendue.graveHz} à ${x.etendue.aiguHz} Hz). ` +
        (x.etendue.alerte === "haute" ? "C'est plus haut que le repère habituel du quart ou du tiers inférieur." : x.etendue.alerte === "basse" ? "C'est très bas dans ton étendue : attention à ne pas forcer." : "C'est dans la zone habituelle d'une voix parlée confortable."),
      source: "Repère du quart ou du tiers inférieur de l'étendue : Fairbanks (1960). Indicatif, pas une norme." });
    if (x.refHz && (x.refHz < 70 || x.refHz > 300)) out.push({ cle: "plausible", etat: "moyen",
      texte: `${x.refHz} Hz est inhabituel pour une voix parlée adulte (en général entre 80 et 260 Hz environ). Vérifie le micro et l'environnement, puis refais la calibration.`,
      source: "Titze (1994), Principles of Voice Production" });
    return out;
  }

  return { IGNORER_S, MIN_UTILE_S, ECART_MAX_ST, ECARTE_MAX, TYPES, tramesUtiles, analyserPrise, combiner, analyserEtendue, etendue, raisonsRecalibrer,
    niveauxDb, mesurerSilence, mesurerSignal, analyserTenue, verifierTest, verificationsCroisees };
})(typeof module !== "undefined" && typeof require !== "undefined" ? require("./analyse.js")
  : { analyserSignal, hauteurEtendue, mediane, centile, moyenne, stVersHz, hzVersSt, fr });

if (typeof module !== "undefined") module.exports = CalibCalc;

// ======================= Parcours guidé =======================
const Calibration = typeof document === "undefined" ? null : (() => {
  const { $, esc, ICONES, creerPrise, criteresHtml } = CV, { Profil, Seances } = Donnees;
  const C = CalibCalc;
  const TEXTES = [
    { titre: "Le matin calme", texte: "Ce matin, je me suis levé un peu plus tôt que d'habitude. J'ai pris le temps de boire mon café près de la fenêtre. Dehors, il faisait froid, mais le ciel était clair. Montréal en décembre, c'est souvent gris, alors une journée comme ça, ça fait du bien. Après, j'ai fait un peu de ménage, j'ai écouté de la musique, et j'ai pensé à ce que je voulais faire cette semaine. Rien de spécial, juste une journée calme." },
    { titre: "Le samedi", texte: "Le samedi matin, je prends mon temps. Je fais des œufs, je mets de la musique et je regarde dehors. Les voisins sortent leur chien, le facteur passe, la rue se réveille doucement. Après le déjeuner, je vais souvent marcher au parc. J'aime le bruit des feuilles et l'air frais. Quand je reviens, je lis sur le divan. C'est simple, et c'est mon moment préféré de la semaine." },
    { titre: "La soupe", texte: "Pour faire une bonne soupe aux légumes, on coupe d'abord un oignon, deux carottes et du céleri. On les fait revenir dans l'huile quelques minutes. Ensuite, on ajoute des pommes de terre, du bouillon et du thym. On laisse mijoter une vingtaine de minutes, à feu doux. À la fin, on goûte, on ajuste le sel, et on sert avec du bon pain. C'est facile, et ça réchauffe en hiver." },
  ];
  const CONSIGNE = "Avant de commencer : assieds-toi, relâche les épaules, fais une grande expiration, puis un « mmm » détendu, bouche fermée. Parle à cette hauteur-là.";
  const PRISES = [
    { type: "texte", titre: "Prise 1 sur 3 : lire un texte neutre", aide: "Lis le texte à voix haute, tranquillement, comme si tu le racontais à quelqu'un d'assis en face de toi. 20 à 30 secondes suffisent." },
    { type: "comptage", titre: "Prise 2 sur 3 : compter lentement", aide: "Compte lentement de 1 à 20, voix détendue, comme si tu t'ennuyais un peu. Une seconde par nombre environ." },
    { type: "spontane", titre: "Prise 3 sur 3 : parler de ta journée", aide: "Parle 20 secondes de ta journée, sans texte, comme à un ami. C'est la prise la plus proche d'une vraie conversation." },
  ];
  const ETENDUE = [
    { cle: "sirene", titre: "A. La sirène", aide: "Sur un « ouuu » ou un « aaah » doux, glisse lentement de ta note la plus grave confortable à ta plus aiguë confortable, puis redescends. Deux allers-retours en 10 secondes environ. Le falsetto est permis en haut.", maxS: 20 },
    { cle: "grave", titre: "B. Ta note la plus grave confortable", aide: "Tiens-la 3 secondes, sans forcer ni grésiller (pas de voix craquée).", maxS: 10 },
    { cle: "aigu", titre: "C. Ta note la plus aiguë confortable", aide: "Tiens-la 3 secondes, sans forcer.", maxS: 10 },
  ];
  const s = { mode: "intro", etape: 0, texte: 0, prises: {}, etendue: {}, apres: null, raison: "", widgets: [], auto: null };
  const sect = () => $("#calib"), corps = () => $("#calibCorps");
  const NB = PRISES.length + 2; // 3 prises, étendue, résultat

  function ouvrir({ apres = null, raison = "" } = {}) {
    if (s.auto && s.auto.enCours) return;
    Object.assign(s, { mode: "intro", etape: 0, prises: {}, etendue: {}, apres, raison, auto: null });
    sect().hidden = false;
    rendre();
    sect().scrollIntoView({ behavior: "smooth", block: "start" });
  }
  function fermer() {
    if (s.auto) { s.auto.annule = true; s.auto.stop = true; }
    s.widgets.forEach((w) => w.arreter());
    sect().hidden = true;
    s.apres = null;
  }
  const aller = (n) => { s.etape = n; rendre(); corps().querySelector("h2").focus({ preventScroll: false }); };

  function entete(progres = true) {
    return `<div class="calib-tete"><h2 tabindex="-1">Calibrer ma voix posée</h2><button type="button" class="discret" data-act="fermer">Fermer</button></div>
      ${progres && s.mode === "manuel" ? `<div class="progres" role="progressbar" aria-label="Progression de la calibration" aria-valuemin="1" aria-valuemax="${NB}" aria-valuenow="${s.etape + 1}"><i style="width:${100 * (s.etape + 1) / NB}%"></i></div>` : ""}
      ${s.raison ? `<p class="hint">${esc(s.raison)}</p>` : ""}`;
  }

  function rendre() {
    s.widgets.forEach((w) => w.arreter());
    s.widgets = [];
    const el = corps();
    if (s.mode === "intro") rendreIntro(el);
    else if (s.mode === "auto") rendreResultatAuto(el);
    else if (s.etape < PRISES.length) rendrePrise(el, PRISES[s.etape]);
    else if (s.etape === PRISES.length) rendreEtendue(el);
    else rendreResultat(el);
    el.querySelector('[data-act="fermer"]').addEventListener("click", fermer);
  }

  function lignePrise(p) {
    if (!p) return "";
    const ec = p.partEcartee > C.ECARTE_MAX;
    return `<p class="mesure">${ICONES[ec || p.secondesUtiles < 4 ? "moyen" : "ok"]}<span>Médiane ${p.medianeHz ?? "n/d"} Hz · ${CV.esc(fr(p.secondesUtiles))} s de voix utile${ec ? ` · ${Math.round(100 * p.partEcartee)} % écarté` : ""}</span></p>`;
  }

  function rendrePrise(el, def) {
    const p = s.prises[def.type];
    el.innerHTML = `${entete()}
      <h3>${esc(def.titre)}</h3>
      <p class="consigne">${esc(CONSIGNE)}</p>
      <p>${esc(def.aide)}</p>
      ${def.type === "texte" ? `<label class="l" for="calibTexte" style="margin-top:12px">Texte à lire</label>
        <select id="calibTexte">${TEXTES.map((t, i) => `<option value="${i}"${i === s.texte ? " selected" : ""}>${esc(t.titre)}</option>`).join("")}</select>
        <blockquote class="alire" id="calibALire">${esc(TEXTES[s.texte].texte)}</blockquote>` : ""}
      ${def.type === "comptage" ? '<blockquote class="alire">1… 2… 3… 4… 5… 6… 7… 8… 9… 10… 11… 12… 13… 14… 15… 16… 17… 18… 19… 20.</blockquote>' : ""}
      <p class="hint">Un compte à rebours de 3 secondes précède l'enregistrement. Les 3 premières secondes de parole ne comptent pas.</p>
      <div class="hote-prise"></div>
      <div class="res-prise">${lignePrise(p)}</div>
      <div class="row nav">
        <button type="button" data-act="prec">Précédent</button>
        <button type="button" class="main" data-act="suiv"${p ? "" : " disabled"}>Suivant</button>
      </div>`;
    const sel = el.querySelector("#calibTexte");
    if (sel) sel.addEventListener("change", () => { s.texte = +sel.value; el.querySelector("#calibALire").textContent = TEXTES[s.texte].texte; });
    s.widgets.push(creerPrise(el.querySelector(".hote-prise"), {
      maxS: 40, compte: 3, libelle: "Commencer la prise",
      surAudio: ({ canaux, sr }) => {
        const r = C.analyserPrise(canaux, sr, def.type);
        if (!r.trames.length) throw new Error("Pas assez de voix après les 3 premières secondes : parle plus longtemps.");
        s.prises[def.type] = r;
        el.querySelector(".res-prise").innerHTML = lignePrise(r);
        el.querySelector('[data-act="suiv"]').disabled = false;
      },
    }));
    el.querySelector('[data-act="suiv"]').addEventListener("click", () => aller(s.etape + 1));
    el.querySelector('[data-act="prec"]').addEventListener("click", () => { if (s.etape === 0) { s.mode = "intro"; rendre(); } else aller(s.etape - 1); });
  }

  function rendreEtendue(el) {
    el.innerHTML = `${entete()}
      <h3>Étape 4 : ton étendue vocale (environ 1 minute)</h3>
      <p>Cette étape situe ta voix parlée dans toute l'étendue de ta voix, du plus grave au plus aigu. Elle sert de repère ; ta référence reste la voix mesurée en parlant.</p>
      <p class="sante" role="note">${ICONES.moyen}<strong>Ne force jamais. Si ça gratte, fait mal ou casse, arrête-toi.</strong></p>
      ${ETENDUE.map((d) => `<div class="sous-prise" data-cle="${d.cle}"><h3>${esc(d.titre)}</h3><p>${esc(d.aide)}</p><div class="hote-prise"></div><div class="res-prise">${ligneEtendue(d.cle)}</div></div>`).join("")}
      <div class="row nav">
        <button type="button" data-act="prec">Précédent</button>
        <button type="button" class="main" data-act="suiv">${Object.keys(s.etendue).length ? "Voir le résultat" : "Passer cette étape"}</button>
      </div>`;
    for (const d of ETENDUE) {
      const bloc = el.querySelector(`[data-cle="${d.cle}"]`);
      s.widgets.push(creerPrise(bloc.querySelector(".hote-prise"), {
        maxS: d.maxS, compte: 3, libelle: "Commencer",
        surAudio: ({ canaux, sr }) => {
          s.etendue[d.cle] = C.analyserEtendue(canaux, sr);
          bloc.querySelector(".res-prise").innerHTML = ligneEtendue(d.cle);
          el.querySelector('[data-act="suiv"]').textContent = "Voir le résultat";
        },
      }));
    }
    el.querySelector('[data-act="suiv"]').addEventListener("click", () => aller(s.etape + 1));
    el.querySelector('[data-act="prec"]').addEventListener("click", () => aller(s.etape - 1));
  }
  function ligneEtendue(cle) {
    const v = s.etendue[cle];
    if (!v) return "";
    const txt = cle === "sirene" ? `de ${Math.round(centile(v, 2))} à ${Math.round(centile(v, 98))} Hz` : `${Math.round(mediane(v))} Hz`;
    return `<p class="mesure">${ICONES.ok}<span>${txt}</span></p>`;
  }

  function barreEtendue(e, refHz) {
    const pos = Math.max(0, Math.min(100, e.positionPct));
    return `<div class="etendue" role="img" aria-label="Étendue de ${e.graveHz} à ${e.aiguHz} Hz ; ta voix posée est à ${e.positionPct} % à partir du bas">
        <div class="etendue-barre"><span class="zone" style="left:25%;width:8.3%"></span><span class="repere" style="left:${pos}%"><b style="${pos < 12 ? "left:0;transform:none" : pos > 88 ? "left:auto;right:0;transform:none" : ""}">${refHz} Hz</b></span></div>
        <div class="etendue-bornes"><span>${e.graveHz} Hz<br><small>plus grave</small></span><span style="text-align:right">${e.aiguHz} Hz<br><small>plus aigu</small></span></div>
      </div>
      <p>Étendue : ${fr(e.etendueSt)} demi-tons (${fr(e.octaves)} octave${e.octaves >= 2 ? "s" : ""}). Ta voix posée est à <strong>${e.positionPct} %</strong> de ton étendue, à partir du bas.</p>
      <p class="hint">Repère indicatif, pas une norme : selon une règle traditionnelle en orthophonie, la voix parlée confortable se situe souvent vers le quart ou le tiers inférieur de l'étendue (zone grisée).</p>
      ${e.alerte === "haute" ? `<p class="mesure">${ICONES.moyen}<span>Ta voix parlée est peut-être plus haute que ta zone confortable. Essaie de parler un peu plus bas, sans forcer, puis recalibre.</span></p>` : ""}
      ${e.alerte === "basse" ? `<p class="mesure">${ICONES.moyen}<span>Ta voix parlée est très près du bas de ton étendue : elle risque de forcer ou de grésiller. Laisse-la remonter un peu, sans pousser.</span></p>` : ""}`;
  }

  function rendreResultat(el) {
    const prises = PRISES.map((d) => s.prises[d.type]).filter(Boolean);
    const r = C.combiner(prises);
    const e = r.refHz ? C.etendue(s.etendue, r.refHz) : null;
    const avant = Profil.ancienneRef();
    const manque = PRISES.filter((d) => !s.prises[d.type]);
    const ctl = r.controles.map((c) => ({ ok: c.etat === "ok", texte: c.texte, refaire: c.refaire }));
    if (manque.length) ctl.unshift({ ok: false, texte: `Prise manquante : ${manque.map((d) => C.TYPES[d.type]).join(", ")}.`, refaire: manque[0].type });
    const aRefaire = [...new Set(ctl.filter((c) => !c.ok && c.refaire).map((c) => c.refaire))];
    el.innerHTML = `${entete()}
      <h3>Résultat</h3>
      ${r.refHz ? `<p class="gros">Ta voix posée : <strong>${r.refHz} Hz</strong> <span class="muted">(avant : ${avant} Hz)</span>.</p>
      <p>Ta voix varie en gros entre ${r.p10Hz} et ${r.p90Hz} Hz.</p>` : "<p>Pas de référence calculable : refais les prises.</p>"}
      <h3 style="margin-top:16px">Contrôles de qualité</h3>
      ${criteresHtml(ctl)}
      ${aRefaire.length ? `<div class="row">${aRefaire.map((t) => `<button type="button" data-refaire="${t}">Refaire « ${esc(C.TYPES[t])} »</button>`).join("")}</div>` : ""}
      <div class="scroll"><table class="stack" style="margin-top:12px"><thead><tr><th>Prise</th><th>Médiane</th><th>Voix utile</th><th>Écarté</th></tr></thead><tbody>
        ${prises.map((p) => `<tr><td>${esc(C.TYPES[p.type])}</td><td>${p.medianeHz ?? "n/d"} Hz</td><td>${fr(p.secondesUtiles)} s</td><td>${Math.round(100 * p.partEcartee)} %</td></tr>`).join("")}
      </tbody></table></div>
      <h3 style="margin-top:16px">Étendue vocale</h3>
      ${e ? barreEtendue(e, r.refHz) : '<p class="muted">Étape passée ou incomplète : refais-la quand tu veux, en recalibrant.</p>'}
      <div class="row nav">
        <button type="button" data-act="prec">Précédent</button>
        <button type="button" class="main" data-act="garder"${r.bloquant || manque.length ? " disabled" : ""}>Enregistrer cette référence</button>
      </div>
      ${r.bloquant || manque.length ? '<p class="hint">Corrige d\'abord la prise en cause.</p>' : ctl.some((c) => !c.ok) ? '<p class="hint">Tu peux enregistrer malgré l\'avertissement, ou refaire la prise en cause pour une référence plus fiable.</p>' : ""}`;
    el.querySelectorAll("[data-refaire]").forEach((b) => b.addEventListener("click", () => aller(PRISES.findIndex((d) => d.type === b.dataset.refaire))));
    el.querySelector('[data-act="prec"]').addEventListener("click", () => aller(s.etape - 1));
    el.querySelector('[data-act="garder"]').addEventListener("click", () => {
      const profil = {
        refHz: r.refHz, p10Hz: r.p10Hz, p90Hz: r.p90Hz, refArt: r.refArt, date: new Date().toISOString(),
        prises: prises.map((p) => ({ type: p.type, medianeHz: p.medianeHz, secondesUtiles: p.secondesUtiles })),
        source: "calibration",
      };
      if (e) Object.assign(profil, { graveHz: e.graveHz, aiguHz: e.aiguHz, etendueSt: e.etendueSt, positionPct: e.positionPct });
      Profil.ecrire(profil, { historique: true });
      const apres = s.apres;
      fermer();
      if (apres) apres(profil);
    });
  }


  // ======================= Calibration automatique =======================
  // Un bouton : neuf tests enchaînés au micro, chacun démarré, arrêté, vérifié et refait au besoin automatiquement.
  const FABLE = "La bise et le soleil se disputaient, chacun assurant qu'il était le plus fort, quand ils ont vu un voyageur qui s'avançait, enveloppé dans son manteau. Ils sont tombés d'accord que celui qui arriverait le premier à le lui faire ôter serait regardé comme le plus fort. Alors, la bise s'est mise à souffler de toute sa force, mais plus elle soufflait, plus le voyageur serrait son manteau autour de lui. Finalement, elle a renoncé à le lui faire ôter. Alors le soleil a commencé à briller, et au bout d'un moment, le voyageur, réchauffé, a ôté son manteau. Ainsi, la bise a dû reconnaître que le soleil était le plus fort des deux.";
  const TESTS = [
    { cle: "silence", titre: "Silence de la pièce", duree: 3, prep: 2,
      consigne: "Ne dis rien pendant 3 secondes. Je mesure le bruit de fond de la pièce.",
      pourquoi: "Sert à calculer le rapport signal/bruit : plus il est élevé, plus la mesure est fiable." },
    { cle: "mmhmm", titre: "« Mm-hmm »", duree: 6, prep: 3,
      consigne: "Bouche fermée, dis « mm-hmm » trois fois, comme pour approuver quelqu'un qui te parle. Détendu, sans forcer.",
      pourquoi: "Ce petit son spontané donne une estimation de ta hauteur naturelle (méthode de Cooper)." },
    { cle: "texte", titre: "Lecture : « La bise et le soleil »", maxS: 50, minVoix: 14, silenceFin: 2.2, prep: 5, parole: true,
      consigne: "Lis le texte à voix haute, tranquillement, comme à quelqu'un assis en face de toi. L'enregistrement s'arrête tout seul quand tu as fini.",
      pourquoi: "Texte de référence utilisé en phonétique pour comparer les voix ; la lecture donne une parole régulière." },
    { cle: "comptage", titre: "Comptage de 1 à 20", maxS: 40, minVoix: 8, silenceFin: 2.5, prep: 3, parole: true,
      consigne: "Compte lentement de 1 à 20, voix détendue, comme si tu t'ennuyais un peu. Ça s'arrête tout seul à la fin.",
      pourquoi: "La parole automatique (compter) mesure ta hauteur habituelle sans effort de lecture." },
    { cle: "spontane", titre: "Parole spontanée", duree: 25, prep: 4, parole: true,
      consigne: "Raconte ta journée d'hier, comme à un ami, sans t'arrêter. 25 secondes.",
      pourquoi: "C'est la prise la plus proche d'une vraie conversation." },
    { cle: "voyelle", titre: "Voyelle « a » tenue", duree: 5, prep: 3,
      consigne: "Prends une inspiration et tiens un « aaa » à une hauteur et un volume confortables, pendant 5 secondes.",
      pourquoi: "La voyelle tenue fait partie des protocoles cliniques d'évaluation de la voix (CAPE-V)." },
    { cle: "sirene", titre: "La sirène", duree: 12, prep: 3, sante: true,
      consigne: "Sur un « ouuu » doux, glisse lentement de ta note la plus grave confortable à ta plus aiguë, puis redescends. Deux allers-retours. Le falsetto est permis en haut.",
      pourquoi: "Le glissando situe toute l'étendue de ta voix (profil de l'étendue vocale)." },
    { cle: "grave", titre: "Note la plus grave confortable", duree: 5, prep: 3, sante: true,
      consigne: "Tiens ta note la plus grave confortable, 3 à 4 secondes, sans grésiller ni forcer.",
      pourquoi: "Borne basse de ton étendue." },
    { cle: "aigu", titre: "Note la plus aiguë confortable", duree: 5, prep: 3, sante: true,
      consigne: "Tiens ta note la plus aiguë confortable, 3 à 4 secondes, sans forcer. Le falsetto est permis.",
      pourquoi: "Borne haute de ton étendue." },
  ];
  const NOMS = { silence: "Silence", mmhmm: "Mm-hmm", texte: "Lecture", comptage: "Comptage", spontane: "Parole spontanée", voyelle: "Voyelle tenue", sirene: "Sirène", grave: "Note grave", aigu: "Note aiguë" };
  const pause = (ms) => new Promise((r) => setTimeout(r, ms));

  function rendreIntro(el) {
    el.innerHTML = `${entete(false)}
      <p>Neuf petits tests au micro, environ <strong>4 minutes</strong>. Tout s'enchaîne tout seul : chaque test démarre après un compte à rebours, s'arrête quand tu as fini, puis il est vérifié. Si un test est raté (trop court, trop de bruit, voix qui sature), il recommence automatiquement.</p>
      <ol class="liste-tests">${TESTS.map((t) => `<li><strong>${esc(t.titre)}</strong> <span class="muted">· ${esc(t.pourquoi)}</span></li>`).join("")}</ol>
      <p class="consigne">Avant de commencer : assieds-toi dans une pièce calme, téléphone ou ordinateur à 20 à 30 cm de ta bouche. Relâche les épaules et fais une grande expiration.</p>
      <p class="sante" role="note">${ICONES.moyen}<strong>Ne force jamais. Si ça gratte, fait mal ou casse, arrête-toi.</strong></p>
      <div class="row nav" style="justify-content:flex-start">
        <button type="button" class="main grand" data-act="auto"${CV.micOk ? "" : " disabled"}>Lancer la calibration automatique</button>
        <button type="button" class="discret" data-act="manuel">Mode manuel (importer des fichiers)</button>
      </div>
      ${CV.micOk ? "" : '<p class="hint">Le micro n\'est pas disponible ici : utilise le mode manuel pour importer des enregistrements.</p>'}
      <details class="science"><summary>Sur quoi reposent ces tests</summary>
        <ul>
          <li>Ta voix posée est la <strong>médiane de ta fréquence fondamentale</strong> en lecture, en comptage et en parole spontanée, exprimée en demi-tons. La médiane résiste mieux aux erreurs ponctuelles que la moyenne (Baken et Orlikoff, <em>Clinical Measurement of Speech and Voice</em>, 2000). Les 3 premières secondes de chaque prise sont écartées, parce que le début est souvent tendu.</li>
          <li>La hauteur est mesurée par l'algorithme YIN (de Cheveigné et Kawahara, 2002), dans ton navigateur ; le son ne quitte pas ton appareil.</li>
          <li>Le « mm-hmm » estime la hauteur naturelle (Cooper, <em>Modern Techniques of Vocal Rehabilitation</em>, 1973).</li>
          <li>La voyelle tenue reprend le protocole CAPE-V (Kempster et coll., 2009).</li>
          <li>La sirène et les notes extrêmes situent ta voix parlée dans ton étendue ; le repère du quart ou du tiers inférieur vient de Fairbanks (1960). C'est un repère indicatif, discuté depuis, pas une norme.</li>
          <li>Rapport signal/bruit : au moins 30 dB est recommandé pour l'analyse acoustique de la voix (Deliyski, Shaw et Evans, 2005).</li>
          <li>Le micro est ouvert sans annulation d'écho, sans réduction de bruit et sans gain automatique, pour ne pas fausser la mesure.</li>
        </ul>
      </details>`;
    el.querySelector('[data-act="fermer"]').addEventListener("click", fermer);
    el.querySelector('[data-act="auto"]').addEventListener("click", () => lancerAuto());
    el.querySelector('[data-act="manuel"]').addEventListener("click", () => { s.mode = "manuel"; s.etape = 0; rendre(); });
  }

  // Écran d'un test en cours.
  function ecranTest(t, i, n, tentative) {
    const el = corps();
    el.innerHTML = `<div class="calib-tete"><h2 tabindex="-1">Calibration automatique</h2><button type="button" class="discret" data-act="annuler">Annuler</button></div>
      <div class="progres" role="progressbar" aria-label="Progression de la calibration" aria-valuemin="1" aria-valuemax="${n}" aria-valuenow="${i + 1}"><i style="width:${100 * i / n}%"></i></div>
      <p class="hint">Test ${i + 1} sur ${n}${tentative > 1 ? ` · nouvel essai` : ""}</p>
      <h3>${esc(t.titre)}</h3>
      ${t.sante ? `<p class="sante" role="note">${ICONES.moyen}<strong>Ne force jamais. Si ça gratte, fait mal ou casse, arrête-toi.</strong></p>` : ""}
      <p class="gros">${esc(t.consigne)}</p>
      ${t.cle === "texte" ? `<blockquote class="alire">${esc(FABLE)}</blockquote>` : ""}
      ${t.cle === "comptage" ? '<blockquote class="alire">1… 2… 3… 4… 5… 6… 7… 8… 9… 10… 11… 12… 13… 14… 15… 16… 17… 18… 19… 20.</blockquote>' : ""}
      <div class="direct" aria-live="polite">
        <p class="direct-etat" id="autoEtat">Prépare-toi…</p>
        <div class="direct-barre" aria-hidden="true"><i id="autoTemps"></i></div>
        <div class="direct-ligne"><div class="meter"><i id="autoNiveau"></i></div><span class="num" id="autoHz" aria-live="off">— Hz</span></div>
      </div>
      <div class="row nav"><button type="button" class="main" data-act="fini" disabled>J'ai fini</button></div>`;
    el.querySelector('[data-act="annuler"]').addEventListener("click", () => { s.auto.annule = true; s.auto.stop = true; });
    el.querySelector('[data-act="fini"]').addEventListener("click", () => { s.auto.stop = true; });
    return el;
  }

  // Enregistre un test : compte à rebours, écoute avec affichage en direct, arrêt automatique.
  async function enregistrerTest(t) {
    const a = s.auto, cap = a.cap, $e = (id) => document.getElementById(id);
    for (let k = t.prep; k > 0; k--) {
      if (a.annule) return null;
      $e("autoEtat").textContent = `Prépare-toi… ${k}`;
      await pause(1000);
    }
    if (a.annule) return null;
    a.stop = false;
    cap.enregistrer();
    $e("autoEtat").textContent = t.cle === "silence" ? "Silence…" : "Je t'écoute…";
    const bouton = corps().querySelector('[data-act="fini"]');
    const seuilVoix = a.bruitDb !== undefined ? Math.max(a.bruitDb + 12, -60) : -50;
    const t0 = performance.now();
    let voix = 0, dernierSon = 0, derniereHauteur = 0;
    const hz = [];
    while (!a.stop && !a.annule) {
      await pause(100);
      const ecoule = (performance.now() - t0) / 1000;
      const bout = cap.dernier(0.1);
      let e = 0; for (const v of bout) e += v * v;
      const db = 10 * Math.log10(e / Math.max(1, bout.length) + 1e-12);
      if (db > seuilVoix) { voix += 0.1; dernierSon = ecoule; }
      $e("autoNiveau").style.width = Math.max(0, Math.min(100, (db + 60) * 1.8)) + "%";
      // hauteur en direct, toutes les 200 ms, sur la dernière demi-seconde
      if (t.cle !== "silence" && ecoule - derniereHauteur >= 0.2) {
        derniereHauteur = ecoule;
        try {
          const st = hauteurEtendue([cap.dernier(0.5)], cap.sr).st.filter((v) => !Number.isNaN(v));
          if (st.length) { hz.push(Math.round(stVersHz(mediane(st.slice(-8))))); $e("autoHz").textContent = hz[hz.length - 1] + " Hz"; }
          else $e("autoHz").textContent = "— Hz";
        } catch (err) {}
      }
      const total = t.duree || t.maxS;
      $e("autoTemps").style.width = Math.min(100, 100 * ecoule / total) + "%";
      if (t.duree) {
        $e("autoEtat").textContent = (t.cle === "silence" ? "Silence… " : "Je t'écoute… ") + Math.max(0, Math.ceil(t.duree - ecoule)) + " s";
        if (ecoule >= t.duree) break;
        if (t.parole && ecoule >= 15) bouton.disabled = false;
      } else {
        if (voix >= t.minVoix) { bouton.disabled = false; if (ecoule - dernierSon >= t.silenceFin) break; }
        if (ecoule >= t.maxS) break;
      }
    }
    const pcm = cap.arreter();
    return a.annule ? null : pcm;
  }

  // Analyse et vérifie un test enregistré.
  function analyserTest(t, pcm, sr) {
    const signal = C.mesurerSignal(pcm, sr);
    let m;
    try {
      if (t.cle === "silence") m = C.mesurerSilence(pcm, sr);
      else if (t.parole) m = C.analyserPrise([pcm], sr, t.cle);
      else m = C.analyserTenue(pcm, sr);
    } catch (e) {
      return { m: null, signal, verif: { ok: false, raison: "Je n'ai pas entendu ta voix : parle un peu plus fort, plus près du micro." } };
    }
    m.signal = signal;
    return { m, signal, verif: C.verifierTest(t.cle, m) };
  }

  async function lancerAuto(liste = TESTS) {
    const premier = !s.auto || !s.auto.mesures;
    if (premier) s.auto = { mesures: {}, profilAvant: Profil.lire(), avantHz: Profil.ancienneRef() };
    const a = s.auto;
    Object.assign(a, { annule: false, stop: false, enCours: true });
    s.mode = "auto";
    try { a.cap = await CV.ouvrirCapture(); }
    catch (e) {
      a.enCours = false;
      const el = corps();
      el.innerHTML = `${entete()}<p class="mesure">${ICONES.mal}<span>Impossible d'ouvrir le micro (permission refusée ou micro absent). Autorise le micro pour ce site, puis relance. Tu peux aussi utiliser le mode manuel pour importer des enregistrements.</span></p>
        <div class="row nav"><button type="button" data-act="manuel">Mode manuel</button><button type="button" class="main" data-act="auto">Réessayer</button></div>`;
      el.querySelector('[data-act="fermer"]').addEventListener("click", fermer);
      el.querySelector('[data-act="manuel"]').addEventListener("click", () => { s.mode = "manuel"; s.etape = 0; rendre(); });
      el.querySelector('[data-act="auto"]').addEventListener("click", () => lancerAuto(liste));
      return;
    }
    // Le bruit de fond est nécessaire au repérage de la voix : on garde celui déjà mesuré, s'il existe.
    if (a.mesures.silence) a.bruitDb = a.mesures.silence.m.bruitDb;
    try {
      for (let i = 0; i < liste.length; i++) {
        const t = liste[i];
        let res = null;
        for (let essai = 1; essai <= 3; essai++) {
          ecranTest(t, i, liste.length, essai);
          if (essai === 1 && i === 0) corps().querySelector("h2").focus();
          const pcm = await enregistrerTest(t);
          if (!pcm) return quitterAuto();
          document.getElementById("autoEtat").textContent = "Analyse…";
          await pause(30);
          res = analyserTest(t, pcm, a.cap.sr);
          res.essais = essai;
          if (res.verif.ok) break;
          if (essai < 3) {
            document.getElementById("autoEtat").innerHTML = `${ICONES.moyen} <span>${esc(res.verif.raison)} On recommence.</span>`;
            await pause(3500);
            if (a.annule) return quitterAuto();
          }
        }
        a.mesures[t.cle] = res;
        if (t.cle === "silence" && res.m) a.bruitDb = res.m.bruitDb;
        document.getElementById("autoEtat").innerHTML = res.verif.ok ? `${ICONES.ok} <span>C'est bon.</span>` : `${ICONES.moyen} <span>${esc(res.verif.raison)} On continue quand même.</span>`;
        await pause(res.verif.ok ? 900 : 2500);
        if (a.annule) return quitterAuto();
      }
    } finally {
      a.enCours = false;
      if (a.cap) { a.cap.fermer(); a.cap = null; }
    }
    terminerAuto();
  }
  function quitterAuto() {
    s.auto.enCours = false;
    if (s.auto.cap) { s.auto.cap.fermer(); s.auto.cap = null; }
    if ($("#calib").hidden) return;
    // Annuler pendant un test refait ramène aux résultats déjà obtenus.
    if (s.auto.calcul) { s.mode = "auto"; rendre(); return; }
    s.mode = "intro"; s.auto = null; rendre();
  }

  // Calcule le résultat à partir des mesures et l'enregistre automatiquement s'il est fiable.
  function calculAuto() {
    const a = s.auto, me = (k) => a.mesures[k] && a.mesures[k].m;
    const prises = ["texte", "comptage", "spontane"].map(me).filter(Boolean);
    const r = C.combiner(prises);
    const val = (k) => (me(k) && me(k).valeurs && me(k).valeurs.length ? me(k).valeurs : null);
    const e = r.refHz ? C.etendue({ sirene: val("sirene"), grave: val("grave"), aigu: val("aigu") }, r.refHz) : null;
    const parole = prises.map((p) => p.signal && p.signal.paroleDb).filter((v) => v !== undefined);
    const bruitDb = me("silence") ? me("silence").bruitDb : undefined, paroleDb = parole.length ? mediane(parole) : undefined;
    const croisees = C.verificationsCroisees({ refHz: r.refHz, bruitDb, paroleDb, mmhmm: me("mmhmm"), voyelle: me("voyelle"), etendue: e });
    const rsb = bruitDb !== undefined && paroleDb !== undefined ? Math.round(paroleDb - bruitDb) : null;
    const fiable = !!r.refHz && !r.bloquant && !(rsb !== null && rsb < 20);
    return { r, e, croisees, prises, fiable, rsb };
  }
  function terminerAuto() {
    const a = s.auto, c = calculAuto();
    a.calcul = c;
    if (c.fiable) {
      a.id = a.id || new Date().toISOString(); // le même pour tous les tests refaits dans cette calibration
      const profil = {
        id: a.id, refHz: c.r.refHz, p10Hz: c.r.p10Hz, p90Hz: c.r.p90Hz, refArt: c.r.refArt, date: new Date().toISOString(),
        prises: c.prises.map((p) => ({ type: p.type, medianeHz: p.medianeHz, secondesUtiles: p.secondesUtiles })),
        source: "calibration-auto",
      };
      if (c.e) Object.assign(profil, { graveHz: c.e.graveHz, aiguHz: c.e.aiguHz, etendueSt: c.e.etendueSt, positionPct: c.e.positionPct });
      const me = (k) => a.mesures[k] && a.mesures[k].m;
      if (me("mmhmm") && me("mmhmm").medianeHz) profil.mmhmmHz = me("mmhmm").medianeHz;
      if (me("voyelle") && me("voyelle").medianeHz) profil.voyelleHz = me("voyelle").medianeHz;
      if (c.rsb !== null) profil.rsbDb = c.rsb;
      Profil.ecrire(profil, { historique: true });
      a.enregistre = true;
    } else a.enregistre = false;
    s.mode = "auto";
    rendre();
    const h = corps().querySelector("h2"); h && h.focus();
  }

  function rendreResultatAuto(el) {
    const a = s.auto, c = a.calcul || calculAuto(), r = c.r, e = c.e;
    const ctl = r.controles.map((x) => ({ ok: x.etat === "ok", texte: x.texte, refaire: x.refaire }));
    const tableau = TESTS.filter((t) => a.mesures[t.cle]).map((t) => {
      const x = a.mesures[t.cle], m = x.m || {};
      const val = t.cle === "silence" ? (m.bruitDb !== undefined ? `bruit ${fr(m.bruitDb, 0)} dBFS` : "n/d")
        : t.cle === "sirene" ? (m.valeurs && m.valeurs.length ? `${Math.round(centile(m.valeurs, 2))} à ${Math.round(centile(m.valeurs, 98))} Hz` : "n/d")
          : m.medianeHz ? `${m.medianeHz} Hz` : "n/d";
      const det = t.parole && m.secondesUtiles !== undefined ? `${fr(m.secondesUtiles)} s utiles` : m.secondes ? `${fr(m.secondes)} s de son` : "";
      return `<tr><td>${esc(NOMS[t.cle])}</td><td>${val}</td><td>${det}</td><td>${x.verif.ok ? ICONES.ok + " ok" : ICONES.moyen + " à refaire"}${x.essais > 1 ? ` <span class="muted">(${x.essais} essais)</span>` : ""}</td><td><button type="button" class="discret" data-refaire="${t.cle}">Refaire</button></td></tr>`;
    }).join("");
    el.innerHTML = `${entete()}
      <h3>Résultat</h3>
      ${r.refHz ? `<p class="gros">Ta voix posée : <strong>${r.refHz} Hz</strong> <span class="muted">(avant : ${a.avantHz} Hz)</span>.</p>
        <p>Ta voix varie en gros entre ${r.p10Hz} et ${r.p90Hz} Hz.</p>` : "<p>Pas de référence calculable : refais les tests de parole.</p>"}
      <p class="mesure">${a.enregistre ? ICONES.ok + "<span><strong>Référence enregistrée.</strong> Toutes les analyses s'en servent maintenant.</span>" : ICONES.mal + "<span><strong>Référence non enregistrée</strong> : la mesure n'est pas assez fiable. Refais les tests en cause ci-dessous.</span>"}</p>
      <h3 style="margin-top:16px">Contrôles de qualité</h3>
      ${criteresHtml(ctl)}
      <h3 style="margin-top:16px">Vérifications croisées</h3>
      <ul class="criteres">${c.croisees.map((x) => `<li>${ICONES[x.etat] || ICONES.info}<span>${esc(x.texte)}<br><small class="muted">${esc(x.source)}</small></span></li>`).join("") || "<li><span class='muted'>Aucune.</span></li>"}</ul>
      ${e ? `<h3 style="margin-top:16px">Étendue vocale</h3>${barreEtendue(e, r.refHz)}` : ""}
      <h3 style="margin-top:16px">Détail des tests</h3>
      <div class="scroll"><table class="stack"><thead><tr><th>Test</th><th>Mesure</th><th>Durée</th><th>État</th><th></th></tr></thead><tbody>${tableau}</tbody></table></div>
      <div class="row nav">
        ${a.enregistre ? `<button type="button" data-act="annulerCalib">Revenir à l'ancienne valeur</button>` : ""}
        <button type="button" data-act="toutRefaire">Tout refaire</button>
        <button type="button" class="main" data-act="terminer">Terminer</button>
      </div>`;
    el.querySelector('[data-act="fermer"]').addEventListener("click", fermer);
    el.querySelectorAll("[data-refaire]").forEach((b) => b.addEventListener("click", () => {
      const t = TESTS.find((x) => x.cle === b.dataset.refaire);
      lancerAuto([t]);
    }));
    el.querySelector('[data-act="toutRefaire"]').addEventListener("click", () => { const av = s.auto; s.auto = { mesures: {}, profilAvant: av.profilAvant, avantHz: av.avantHz, id: av.id }; lancerAuto(); });
    const an = el.querySelector('[data-act="annulerCalib"]');
    if (an) an.addEventListener("click", () => {
      if (a.profilAvant) Profil.ecrire(a.profilAvant);
      else Profil.effacer();
      Profil.annuler(a.id);
      a.enregistre = false; a.calcul.fiable = false;
      rendre();
      corps().querySelector(".mesure").innerHTML = ICONES.info + `<span>Ancienne valeur rétablie${a.profilAvant ? ` : ${a.profilAvant.refHz} Hz` : " (voix non calibrée)"}.</span>`;
    });
    el.querySelector('[data-act="terminer"]').addEventListener("click", () => {
      const apres = s.apres, ok = a.enregistre;
      fermer();
      if (apres && ok) apres(Profil.lire());
    });
  }

  // ---------- Recalibrage ----------
  function analysesRecentes() {
    const out = [];
    const app = window.CoachVoix;
    if (app && app.etat) for (const h of app.etat.histo) out.push({ ts: h.ts, hz: h.hz });
    for (const se of Seances.lire()) for (const et of se.etapes || []) if (et.hz) out.push({ ts: et.ts || se.ts, hz: et.hz });
    return out;
  }
  function verifierRecalibrage() {
    const b = $("#recal");
    let masque = false;
    try { masque = sessionStorage.getItem("coach-voix-recal-masque") === "1"; } catch (e) {}
    const raisons = masque ? [] : C.raisonsRecalibrer(Profil.lire(), analysesRecentes());
    b.hidden = !raisons.length;
    if (!raisons.length) return;
    b.querySelector(".raisons").textContent = raisons.map((x) => x.texte).join(" ") + " Une nouvelle calibration rendra tes comparaisons plus justes.";
  }

  function init() {
    $("#ouvrirCalib").addEventListener("click", () => ouvrir());
    $("#microChange").addEventListener("click", () => ouvrir({ raison: "Nouveau micro : la hauteur mesurée peut changer un peu. Refais les trois prises dans ton endroit habituel." }));
    $("#recalOui").addEventListener("click", () => { $("#recal").hidden = true; ouvrir({ raison: $("#recal .raisons").textContent }); });
    $("#recalNon").addEventListener("click", () => { $("#recal").hidden = true; try { sessionStorage.setItem("coach-voix-recal-masque", "1"); } catch (e) {} });
    document.addEventListener("cv:profil", verifierRecalibrage);
    document.addEventListener("cv:analyse", verifierRecalibrage);
    verifierRecalibrage();
    // Premier lancement : aucun profil, on propose la calibration.
    if (!Profil.lire()) {
      // À la connexion, la voix posée arrive d'un autre appareil : l'invitation n'a plus lieu d'être.
      const refermer = (e) => { if (e.detail) { document.removeEventListener("cv:profil", refermer); if (s.mode === "intro" && !s.apres) fermer(); } };
      document.addEventListener("cv:profil", refermer);
      ouvrir({ raison: "Première visite : commence par mesurer ta voix posée. Toutes les comparaisons de hauteur partiront de là. Compte environ 4 minutes." });
    }
  }

  return { ouvrir, fermer, init, estCalibre: () => !!Profil.lire() };
})();

if (Calibration) Calibration.init();
