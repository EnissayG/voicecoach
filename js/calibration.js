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

  return { IGNORER_S, MIN_UTILE_S, ECART_MAX_ST, ECARTE_MAX, TYPES, tramesUtiles, analyserPrise, combiner, analyserEtendue, etendue, raisonsRecalibrer };
})(typeof module !== "undefined" && typeof require !== "undefined" ? require("./analyse.js")
  : { analyserSignal, hauteurEtendue, mediane, centile, moyenne, stVersHz, hzVersSt, fr });

if (typeof module !== "undefined") module.exports = CalibCalc;

// ======================= Parcours guidé =======================
const Calibration = typeof document === "undefined" ? null : (() => {
  const { $, esc, ICONES, Profil, creerPrise, criteresHtml } = CV;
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
  const s = { etape: 0, texte: 0, prises: {}, etendue: {}, apres: null, raison: "", widgets: [] };
  const sect = () => $("#calib"), corps = () => $("#calibCorps");
  const NB = PRISES.length + 2; // 3 prises, étendue, résultat

  function ouvrir({ apres = null, raison = "" } = {}) {
    Object.assign(s, { etape: 0, prises: {}, etendue: {}, apres, raison });
    sect().hidden = false;
    rendre();
    sect().scrollIntoView({ behavior: "smooth", block: "start" });
  }
  function fermer() {
    s.widgets.forEach((w) => w.arreter());
    sect().hidden = true;
    s.apres = null;
  }
  const aller = (n) => { s.etape = n; rendre(); corps().querySelector("h2").focus({ preventScroll: false }); };

  function entete() {
    return `<div class="calib-tete"><h2 tabindex="-1">Calibrer ma voix posée</h2><button type="button" class="discret" data-act="fermer">Fermer</button></div>
      <div class="progres" role="progressbar" aria-label="Progression de la calibration" aria-valuemin="1" aria-valuemax="${NB}" aria-valuenow="${s.etape + 1}"><i style="width:${100 * (s.etape + 1) / NB}%"></i></div>
      ${s.raison ? `<p class="hint">${esc(s.raison)}</p>` : ""}`;
  }

  function rendre() {
    s.widgets.forEach((w) => w.arreter());
    s.widgets = [];
    const el = corps();
    if (s.etape < PRISES.length) rendrePrise(el, PRISES[s.etape]);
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
        ${s.etape > 0 ? '<button type="button" data-act="prec">Précédent</button>' : ""}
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
    const pr = el.querySelector('[data-act="prec"]');
    if (pr) pr.addEventListener("click", () => aller(s.etape - 1));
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

  // ---------- Recalibrage ----------
  function analysesRecentes() {
    const out = [];
    const app = window.CoachVoix;
    if (app && app.etat) for (const h of app.etat.histo) out.push({ ts: h.ts, hz: h.hz });
    const sessions = CV.lire("coach-voix-routines-v1", []);
    if (Array.isArray(sessions)) for (const se of sessions) for (const et of se.etapes || []) if (et.hz) out.push({ ts: et.ts || se.ts, hz: et.hz });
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
    if (!Profil.lire()) ouvrir({ raison: "Première visite : commence par mesurer ta voix posée. Toutes les comparaisons de hauteur partiront de là. Compte environ 3 minutes." });
  }

  return { ouvrir, fermer, init, estCalibre: () => !!Profil.lire() };
})();

if (Calibration) Calibration.init();
