// Données de l'utilisateur dans le localStorage : voix posée, calibrations, analyses du studio, séances.
// Tout le reste de l'app passe par ici pour les lire ou les écrire. Chaque changement est aussi mis dans une
// file d'envoi, que js/synchro.js envoie à Supabase une fois connecté.
const Donnees = (() => {
  const CLES = {
    profil: "coach-voix-profil-v1", calibrations: "coach-voix-calibrations-v1",
    analyses: "coach-voix-v1", seances: "coach-voix-routines-v1", exercices: "coach-voix-exercices-v1",
  };
  const MAX = { calibrations: 50, analyses: 300, seances: 200, details: 30 };
  const lire = (cle, defaut) => {
    try { const v = JSON.parse(localStorage.getItem(cle)); return v === null || v === undefined ? defaut : v; } catch (e) { return defaut; }
  };
  const ecrire = (cle, v) => { try { localStorage.setItem(cle, JSON.stringify(v)); return true; } catch (e) { return false; } };
  const liste = (v) => (Array.isArray(v) ? v.filter((x) => x && typeof x === "object") : []);
  const annoncer = (nom, detail) => document.dispatchEvent(new CustomEvent(nom, { detail }));
  const iso = (d) => (d ? new Date(d).toISOString() : null);
  const nul = (v) => (v === undefined ? null : v);

  // ---------- File d'envoi : { "table:id": ligne Supabase } ----------
  const FILE = "coach-voix-envoi-v1";
  const File = {
    lire: () => lire(FILE, {}),
    a: (table, id) => `${table}:${id}` in File.lire(),
    ajouter(table, lignes) {
      if (typeof window !== "undefined" && window.claude) return;
      const f = File.lire();
      for (const l of lignes) f[`${table}:${l.id || ""}`] = l;
      ecrire(FILE, f);
      annoncer("cv:envoi");
    },
    // Retire ce qui vient d'être envoyé, sauf ce qui a changé pendant l'envoi.
    retirer(envoyees) {
      const f = File.lire();
      for (const [k, l] of envoyees) if (f[k] && JSON.stringify(f[k]) === JSON.stringify(l)) delete f[k];
      ecrire(FILE, f);
    },
  };

  // ---------- Conversions entre l'app et les tables ----------
  const CHAMPS = { refHz: "ref_hz", p10Hz: "p10_hz", p90Hz: "p90_hz", refArt: "ref_art", graveHz: "grave_hz", aiguHz: "aigu_hz",
    etendueSt: "etendue_st", positionPct: "position_pct", mmhmmHz: "mmhmm_hz", voyelleHz: "voyelle_hz", rsbDb: "rsb_db", source: "source" };
  const idCalibration = (p) => p.id || p.date;
  function ligneVoix(p) {
    const l = { prises: p.prises || [], calibre_le: iso(p.date) };
    for (const [a, b] of Object.entries(CHAMPS)) l[b] = nul(p[a]);
    return l;
  }
  function voixDeLigne(l) {
    const p = { prises: l.prises, date: iso(l.calibre_le) };
    for (const [a, b] of Object.entries(CHAMPS)) if (l[b] !== null) p[a] = l[b];
    return p;
  }
  const maintenant = () => new Date().toISOString();
  // Le détail d'une séance (toutes ses prises, voix posée du moment, calibration) voyage dans la colonne etapes, sous la
  // clé « _detail » : même table, mêmes règles d'accès, aucun changement à faire dans Supabase.
  const DETAIL = ["prises", "voix", "calibration"];
  function emballer(s) {
    const d = { cle: "_detail" };
    for (const k of DETAIL) if (s[k]) d[k] = s[k];
    return Object.keys(d).length > 1 ? [...(s.etapes || []), d] : s.etapes || [];
  }
  function deballer(etapes) {
    const d = liste(etapes).find((e) => e.cle === "_detail") || {}, out = { etapes: liste(etapes).filter((e) => e.cle !== "_detail") };
    for (const k of DETAIL) if (d[k]) out[k] = d[k];
    return out;
  }
  const versLigne = {
    profils: (p, maj = maintenant()) => Object.assign(ligneVoix(p || {}), { corrige_le: iso(p && p.corrigeLe), modifie_le: maj }),
    calibrations: (p, maj = maintenant()) => Object.assign(ligneVoix(p), { id: idCalibration(p), annulee: !!p.annulee, modifie_le: maj }),
    seances: (s, maj = maintenant()) => ({ id: String(s.id), jour: s.date, debut: iso(s.debut), fin: iso(s.fin), termine: !!s.termine, etapes: emballer(s), modifie_le: maj }),
    analyses(a, maj = maintenant()) {
      const [descend, total] = String(a.fins || "").split("/").map(Number);
      return { id: String(a.ts), origine: "studio", seance_id: null, etape: null, faite_le: iso(a.ts), phrase: a.phrase || null, indice: nul(a.indice),
        fins_descend: descend || 0, fins_total: total || 0, hz: nul(a.hz), ecart_st: nul(a.ecartSt), debit: nul(a.debit),
        pause_decision: null, tics: null, reussie: null, priorites: a.priorites || [], modifie_le: maj };
    },
  };
  const deLigne = {
    profils: (l) => Object.assign(voixDeLigne(l), l.corrige_le ? { corrigeLe: iso(l.corrige_le) } : {}),
    calibrations: (l) => Object.assign(voixDeLigne(l), { id: l.id }, l.annulee ? { annulee: true } : {}),
    seances: (l) => Object.assign({ id: Number(l.id), date: l.jour, debut: Date.parse(l.debut), termine: l.termine }, deballer(l.etapes), l.fin ? { fin: Date.parse(l.fin) } : {}),
    analyses: (l) => ({ kind: "analyse", ts: Date.parse(l.faite_le), date: dateAnalyse(new Date(l.faite_le)), nom: "", phrase: l.phrase || "", indice: l.indice,
      fins: `${l.fins_descend}/${l.fins_total}`, hz: l.hz, ecartSt: l.ecart_st, debit: l.debit, priorites: l.priorites }),
  };
  const dateAnalyse = (d) => d.toLocaleString("fr-CA", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

  // Séance faite sur deux appareils : on garde la prise la plus récente de chaque étape.
  function fusionner(a, b) {
    const etapes = new Map();
    for (const e of [...(a.etapes || []), ...(b.etapes || [])]) { const x = etapes.get(e.cle); if (!x || (e.ts || 0) >= (x.ts || 0)) etapes.set(e.cle, e); }
    const fin = Math.max(a.fin || 0, b.fin || 0), annulee = b.calibration === null;
    const prises = numeroter([...(a.prises || []), ...(b.prises || [])].filter((p) => !annulee || p.etape !== "calibration"));
    return Object.assign({}, a, b, { etapes: [...etapes.values()], termine: !!(a.termine || b.termine) }, prises.length ? { prises } : {}, fin ? { fin } : {});
  }
  // Toutes les prises dans l'ordre, sans doublon, avec leur numéro de tentative. La dernière de chaque étape est la prise gardée.
  function numeroter(prises) {
    const uniques = new Map(), groupes = {};
    for (const p of prises) uniques.set(p.cle + ":" + p.ts, p); // la même prise réanalysée remplace l'ancienne version
    const l = [...uniques.values()].sort((x, y) => x.ts - y.ts);
    for (const p of l) (groupes[p.cle] = groupes[p.cle] || []).push(p);
    return l.map((p) => { const g = groupes[p.cle]; return Object.assign({}, p, { tentative: g.indexOf(p) + 1, gardee: g[g.length - 1] === p }); });
  }

  // ---------- Analyses du studio : { ts, date, nom, phrase, indice, fins, hz, ecartSt, debit, priorites } ----------
  const Analyses = {
    lire: () => liste(lire(CLES.analyses, {}).histo),
    // Ajoute une analyse, ou remplace celle de la même prise (même ts).
    ajouter(a) { Analyses.ranger(a); File.ajouter("analyses", [versLigne.analyses(a)]); },
    ranger(a) {
      const v = lire(CLES.analyses, {});
      v.histo = [a, ...liste(v.histo).filter((x) => x.ts !== a.ts)].sort((x, y) => y.ts - x.ts).slice(0, MAX.analyses);
      ecrire(CLES.analyses, v);
    },
  };

  // ---------- Exercices libres : { identifiant: { score, ok } }, le meilleur score de chacun. Reste sur cet appareil. ----------
  const Progres = {
    lire: () => lire(CLES.exercices, {}),
    noter(id, score, ok) { const p = Progres.lire(), a = p[id] || {}; p[id] = { score: Math.max(score, a.score || 0), ok: !!(ok || a.ok), ts: Date.now() }; ecrire(CLES.exercices, p); },
  };

  // ---------- Séances de la routine : { id, date, debut, fin, termine, etapes, prises, voix, calibration } ----------
  const Seances = {
    lire: () => liste(lire(CLES.seances, [])).filter((x) => x.date),
    ecrire(se) {
      const avant = Seances.lire().find((x) => x.id === se.id);
      if (avant) Object.assign(se, fusionner(avant, se));
      Seances.ranger(se);
      File.ajouter("seances", [versLigne.seances(se)]);
    },
    // Ajoute le détail d'une prise à la séance, ou remplace celui de la même prise réanalysée (même ts).
    noterDetail(se, ...prises) { se.prises = numeroter([...(se.prises || []), ...prises]); },
    // Chaque prise de la routine va aussi dans la table analyses, même si elle est refaite ensuite.
    noterPrise(se, etape, r, phrase) {
      File.ajouter("analyses", [{ id: r.ts + "r", origine: "routine", seance_id: String(se.id), etape, faite_le: iso(r.ts), phrase: phrase ? phrase.slice(0, 200) : null, indice: nul(r.indice),
        fins_descend: r.direction === "descend" ? 1 : 0, fins_total: r.direction ? 1 : 0, hz: nul(r.hz), ecart_st: nul(r.ecartSt), debit: nul(r.articulation),
        pause_decision: nul(r.pauseDecision), tics: nul(r.tics), reussie: !!r.reussie, priorites: r.priorites || [], modifie_le: maintenant() }]);
    },
    ranger(se) {
      const l = Seances.lire().filter((x) => x.id !== se.id);
      l.push(se);
      l.sort((a, b) => (a.debut || 0) - (b.debut || 0));
      const alleger = (x) => { for (const k of DETAIL) delete x[k]; };
      // Le détail n'est gardé que pour les séances les plus récentes, ici comme dans Supabase.
      const vieilles = l.slice(0, -MAX.details).filter((x) => x.prises);
      vieilles.forEach(alleger);
      if (!ecrire(CLES.seances, l.slice(-MAX.seances))) { // stockage plein : mieux vaut perdre de vieux détails que la séance
        l.slice(0, -1).forEach(alleger);
        ecrire(CLES.seances, l.slice(-MAX.seances));
      }
      if (vieilles.length) File.ajouter("seances", vieilles.map((x) => versLigne.seances(x)));
      annoncer("cv:routine");
    },
  };

  // ---------- Profil de voix posée ----------
  const Profil = {
    lire() { const p = lire(CLES.profil, null); return p && typeof p === "object" && p.refHz >= 60 && p.refHz <= 350 ? p : null; },
    // Remplace le profil. Une calibration complète est aussi ajoutée à l'historique (ou y remplace celle du même id).
    ecrire(p, { historique = false } = {}) {
      ecrire(CLES.profil, p);
      File.ajouter("profils", [versLigne.profils(p)]);
      if (historique) { Profil.rangerCalibration(p); File.ajouter("calibrations", [versLigne.calibrations(p)]); }
      annoncer("cv:profil", p);
    },
    rangerCalibration(p) {
      ecrire(CLES.calibrations, [p, ...Profil.historique().filter((x) => idCalibration(x) !== idCalibration(p))]
        .sort((a, b) => (a.date < b.date ? 1 : -1)).slice(0, MAX.calibrations));
    },
    // Correction à la main, ou « Utiliser comme voix posée » : garde le reste du profil.
    corriger(champs) {
      const p = Object.assign({}, this.lire() || { date: new Date().toISOString(), prises: [] }, champs, { corrigeLe: new Date().toISOString() });
      this.ecrire(p);
    },
    effacer() { try { localStorage.removeItem(CLES.profil); } catch (e) {} File.ajouter("profils", [versLigne.profils(null)]); annoncer("cv:profil", null); },
    // « Revenir à l'ancienne valeur » : la calibration reste dans l'historique, marquée comme annulée.
    annuler(id) {
      const p = this.historique().find((x) => x.id === id);
      if (!p) return;
      p.annulee = true;
      this.rangerCalibration(p);
      File.ajouter("calibrations", [versLigne.calibrations(p)]);
    },
    historique: () => liste(lire(CLES.calibrations, [])),
    // Ancienne valeur, pour l'afficher à côté de la nouvelle : profil, sinon réglage de l'ancienne version, sinon 128 Hz.
    ancienneRef() {
      const p = this.lire();
      if (p) return p.refHz;
      const v = lire(CLES.analyses, {});
      return v && v.refHz >= 60 && v.refHz <= 350 ? v.refHz : 128;
    },
  };

  // ---------- Synchronisation ----------
  // Range les lignes reçues de Supabase. Ce qui attend d'être envoyé d'ici n'est pas écrasé.
  function recevoir(table, lignes) {
    const efface = Sync.lire().efface || 0;
    for (const l of lignes) {
      if (table === "seances" && l.id === REPERE) continue;
      if (table !== "profils" && Date.parse(l.modifie_le) <= efface) continue; // d'avant une remise à zéro
      const attend = File.a(table, l.id || "");
      if (table === "seances") {
        const recue = deLigne.seances(l), ici = Seances.lire().find((x) => x.id === recue.id);
        if (attend && ici) Seances.ecrire(fusionner(recue, ici));
        else Seances.ranger(recue);
      } else if (attend) continue;
      else if (table === "analyses") {
        const a = deLigne.analyses(l), ici = Analyses.lire().find((x) => x.ts === a.ts);
        Analyses.ranger(Object.assign(a, ici ? Object.fromEntries(["nom", "ex", "cat"].filter((k) => ici[k]).map((k) => [k, ici[k]])) : {})); // jamais envoyés : nom du fichier importé, exercice et situation
      } else if (table === "calibrations") Profil.rangerCalibration(deLigne.calibrations(l));
      else {
        const p = l.ref_hz === null ? null : deLigne.profils(l);
        if (JSON.stringify(p) === JSON.stringify(lire(CLES.profil, null))) continue;
        if (p) ecrire(CLES.profil, p); else try { localStorage.removeItem(CLES.profil); } catch (e) {}
        annoncer("cv:profil", p);
      }
    }
    if (table === "analyses" && lignes.length) annoncer("cv:histo");
  }

  // Les données de cet appareil appartiennent au premier compte connecté. Si un autre compte se connecte, elles sont
  // mises de côté (et ressorties au retour du premier) : elles ne partent jamais vers le mauvais compte.
  const SYNC = "coach-voix-sync-v1";
  const Sync = {
    lire: () => lire(SYNC, {}),
    ecrire: (v) => ecrire(SYNC, v),
    // Retourne true si les données locales ont changé de compte.
    choisirCompte(uid) {
      const avant = Sync.lire().uid;
      if (avant === uid) return false;
      if (avant) {
        const cles = [...Object.values(CLES), FILE], cote = (u) => "coach-voix-compte-" + u;
        if (!ecrire(cote(avant), Object.fromEntries(cles.map((c) => [c, lire(c, null)])))) throw new Error("Stockage plein sur cet appareil.");
        const sien = lire(cote(uid), {});
        for (const c of cles) { if (sien[c]) ecrire(c, sien[c]); else localStorage.removeItem(c); }
        if (!sien[FILE]) ecrire(FILE, {});
        localStorage.removeItem(cote(uid));
      }
      Sync.ecrire({ uid, curseurs: {} });
      return !!avant;
    },
  };

  // ---------- Remise à zéro ----------
  // Dans Supabase, la séance « 0 » retient la date de la dernière remise à zéro : chaque appareil du compte, même resté
  // hors ligne, efface alors ce qu'il a d'avant cette date au lieu de le renvoyer.
  const REPERE = "0";
  const ligneRepere = (quand) => ({ id: REPERE, jour: iso(quand).slice(0, 10), debut: iso(quand), fin: null, termine: true, etapes: [], modifie_le: iso(quand) });
  function effacerAvant(quand) {
    const apres = (v) => new Date(v || 0).getTime() > quand, p = lire(CLES.profil, null), a = lire(CLES.analyses, {});
    if (p && !apres(p.corrigeLe || p.date)) { try { localStorage.removeItem(CLES.profil); } catch (e) {} }
    ecrire(CLES.calibrations, Profil.historique().filter((x) => apres(x.date)));
    ecrire(CLES.analyses, { histo: liste(a.histo).filter((x) => apres(x.ts)) });
    ecrire(CLES.seances, Seances.lire().filter((x) => apres(x.debut)));
    ecrire(CLES.exercices, Object.fromEntries(Object.entries(Progres.lire()).filter(([, x]) => apres(x.ts))));
    ecrire(FILE, Object.fromEntries(Object.entries(File.lire()).filter(([, l]) => apres(l.modifie_le))));
    Sync.ecrire(Object.assign(Sync.lire(), { efface: quand }));
    annoncer("cv:profil", Profil.lire()); annoncer("cv:histo"); annoncer("cv:routine");
  }

  // Premier lancement de cette version : tout ce qui est déjà sur l'appareil attend d'être envoyé.
  // Les identifiants viennent des dates d'origine : un deuxième import ne crée pas de doublons.
  function importerExistant() {
    const essayer = (table, l, maj) => l.forEach((x) => { try { File.ajouter(table, [versLigne[table](x, iso(maj(x)))]); } catch (e) {} });
    ecrire(FILE, {});
    const p = Profil.lire();
    if (p) essayer("profils", [p], (x) => x.corrigeLe || x.date);
    essayer("calibrations", Profil.historique(), (x) => x.date);
    essayer("analyses", Analyses.lire(), (x) => x.ts);
    essayer("seances", Seances.lire(), (x) => x.fin || x.debut);
  }
  if (lire(FILE, null) === null) importerExistant();

  return { CLES, Progres, Analyses, Seances, Profil, File, Sync, recevoir, effacerAvant, ligneRepere, REPERE, dateAnalyse };
})();

if (typeof module !== "undefined") module.exports = Donnees;
