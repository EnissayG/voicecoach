// Données de l'utilisateur dans le localStorage : voix posée, calibrations, analyses du studio, séances.
// Tout le reste de l'app passe par ici pour les lire ou les écrire.
const Donnees = (() => {
  const CLES = {
    profil: "coach-voix-profil-v1", calibrations: "coach-voix-calibrations-v1",
    analyses: "coach-voix-v1", seances: "coach-voix-routines-v1",
  };
  const MAX = { calibrations: 50, analyses: 100, seances: 200 };
  const lire = (cle, defaut) => {
    try { const v = JSON.parse(localStorage.getItem(cle)); return v === null || v === undefined ? defaut : v; } catch (e) { return defaut; }
  };
  const ecrire = (cle, v) => { try { localStorage.setItem(cle, JSON.stringify(v)); return true; } catch (e) { return false; } };
  const liste = (v) => (Array.isArray(v) ? v.filter((x) => x && typeof x === "object") : []);
  const annoncer = (nom, detail) => document.dispatchEvent(new CustomEvent(nom, { detail }));

  // ---------- Analyses du studio : { ts, date, nom, phrase, indice, fins, hz, ecartSt, debit, priorites } ----------
  const Analyses = {
    lire: () => liste(lire(CLES.analyses, {}).histo),
    // Ajoute une analyse, ou remplace celle de la même prise (même ts).
    ajouter(a) {
      const v = lire(CLES.analyses, {});
      v.histo = [a, ...liste(v.histo).filter((x) => x.ts !== a.ts)].sort((x, y) => y.ts - x.ts).slice(0, MAX.analyses);
      ecrire(CLES.analyses, v);
    },
  };

  // ---------- Séances de la routine : { id, date, debut, fin, termine, etapes } ----------
  const Seances = {
    lire: () => liste(lire(CLES.seances, [])).filter((x) => x.date),
    ecrire(se) {
      const l = Seances.lire().filter((x) => x.id !== se.id);
      l.push(se);
      l.sort((a, b) => (a.debut || 0) - (b.debut || 0));
      ecrire(CLES.seances, l.slice(-MAX.seances));
      annoncer("cv:routine");
    },
  };

  // ---------- Profil de voix posée ----------
  const Profil = {
    lire() { const p = lire(CLES.profil, null); return p && typeof p === "object" && p.refHz >= 60 && p.refHz <= 350 ? p : null; },
    // Remplace le profil. Une calibration complète est aussi ajoutée à l'historique (ou y remplace celle du même id).
    ecrire(p, { historique = false } = {}) {
      ecrire(CLES.profil, p);
      if (historique) ecrire(CLES.calibrations, [p, ...this.historique().filter((x) => !p.id || x.id !== p.id)].slice(0, MAX.calibrations));
      annoncer("cv:profil", p);
    },
    // Correction à la main, ou « Utiliser comme voix posée » : garde le reste du profil.
    corriger(champs) {
      const p = Object.assign({}, this.lire() || { date: new Date().toISOString(), prises: [] }, champs, { corrigeLe: new Date().toISOString() });
      this.ecrire(p);
    },
    effacer() { try { localStorage.removeItem(CLES.profil); } catch (e) {} annoncer("cv:profil", null); },
    // « Revenir à l'ancienne valeur » : la calibration reste dans l'historique, marquée comme annulée.
    annuler(id) { ecrire(CLES.calibrations, this.historique().map((x) => (x.id === id ? Object.assign({}, x, { annulee: true }) : x))); },
    historique: () => liste(lire(CLES.calibrations, [])),
    // Ancienne valeur, pour l'afficher à côté de la nouvelle : profil, sinon réglage de l'ancienne version, sinon 128 Hz.
    ancienneRef() {
      const p = this.lire();
      if (p) return p.refHz;
      const v = lire(CLES.analyses, {});
      return v && v.refHz >= 60 && v.refHz <= 350 ? v.refHz : 128;
    },
  };

  return { CLES, Analyses, Seances, Profil };
})();

if (typeof module !== "undefined") module.exports = Donnees;
