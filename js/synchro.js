// Synchronisation avec Supabase : reçoit ce qui a changé ailleurs, puis envoie ce qui attend ici (js/donnees.js).
const Synchro = (() => {
  const { File, Sync, recevoir, effacerAvant, ligneRepere, REPERE } = Donnees;
  const TABLES = ["profils", "calibrations", "seances", "analyses"];
  const PAGE = 500, MARGE = 5 * 60e3; // on relit 5 minutes en arrière, au cas où deux envois se seraient croisés
  let sb = null, uid = null, dire = () => {}, enCours = false, refaire = false, minuterie = 0;

  async function demander(requete) {
    const { data, error } = await requete;
    if (error) throw error;
    return data;
  }

  async function recevoirTout() {
    const [repere] = await demander(sb.from("seances").select("debut").eq("user_id", uid).eq("id", REPERE));
    const quand = repere ? Date.parse(repere.debut) : 0;
    if (quand > (Sync.lire().efface || 0)) effacerAvant(quand); // remise à zéro faite sur un autre appareil
    for (const t of TABLES) {
      const depuis = (Sync.lire().curseurs || {})[t];
      for (let i = 0; ; i += PAGE) {
        let q = sb.from(t).select("*").eq("user_id", uid).order("recu_le");
        if (t !== "profils") q = q.order("id");
        if (t === "analyses") q = q.eq("origine", "studio"); // les prises de routine sont déjà dans les séances
        if (depuis) q = q.gte("recu_le", new Date(Date.parse(depuis) - MARGE).toISOString());
        const lignes = await demander(q.range(i, i + PAGE - 1));
        recevoir(t, lignes);
        if (lignes.length) noterCurseur(t, lignes[lignes.length - 1].recu_le);
        if (lignes.length < PAGE) break;
      }
    }
  }
  function noterCurseur(t, v) { const s = Sync.lire(); s.curseurs = Object.assign({}, s.curseurs, { [t]: v }); Sync.ecrire(s); }

  async function envoyer(t, entrees) {
    const lignes = entrees.map(([, l]) => Object.assign({ user_id: uid }, l));
    const recues = await demander(sb.from(t).upsert(lignes, { onConflict: t === "profils" ? "user_id" : "user_id,id" }).select("user_id"));
    File.retirer(entrees);
    // Une ligne ignorée veut dire que Supabase a une version plus récente : on relit toute la table.
    if (recues.length < lignes.length) { noterCurseur(t, null); refaire = true; }
  }
  async function envoyerTout() {
    for (const t of TABLES) {
      const l = Object.entries(File.lire()).filter(([k]) => k.startsWith(t + ":"));
      for (let i = 0; i < l.length; i += PAGE) {
        const lot = l.slice(i, i + PAGE);
        try { await envoyer(t, lot); } catch (e) {
          if (!/^2[23]/.test(e.code || "") || lot.length === 1) throw e;
          // Une ligne invalide ne doit pas bloquer les autres.
          for (const x of lot) try { await envoyer(t, [x]); } catch (f) { if (!/^2[23]/.test(f.code || "")) throw f; console.warn("Ligne refusée par Supabase", x[0], f.message); }
        }
      }
    }
  }

  async function lancer() {
    if (!uid) return;
    if (enCours) { refaire = true; return; }
    enCours = true;
    dire("Synchronisation…");
    try {
      if (navigator.onLine === false) throw new Error("fetch"); // inutile d'attendre les nouveaux essais de supabase-js
      do { refaire = false; await recevoirTout(); await envoyerTout(); } while (refaire && uid);
      if (uid) dire("Synchronisé à " + new Date().toLocaleTimeString("fr-CA", { hour: "2-digit", minute: "2-digit" }) + ".");
    } catch (e) {
      if (uid) dire(navigator.onLine === false || /fetch/i.test(e.message || "") ? "Hors ligne : tes données restent ici et partiront au retour du réseau." : "Synchronisation impossible : " + (e.message || "erreur inconnue"));
    } finally { enCours = false; }
  }

  // Remise à zéro du compte. Le repère part en premier : les autres appareils ne renverront pas leurs vieilles données.
  // Sans le droit de supprimer (supabase/effacer.sql pas lancé), chaque ligne est vidée de son contenu : il reste sa date.
  const VIDE = { prises: [], p10_hz: null, p90_hz: null, ref_art: null, grave_hz: null, aigu_hz: null, etendue_st: null, position_pct: null, mmhmm_hz: null, voyelle_hz: null, rsb_db: null, source: null };
  const VIDES = {
    profils: Object.assign({ ref_hz: null, calibre_le: null, corrige_le: null }, VIDE),
    calibrations: Object.assign({ ref_hz: 60, annulee: true }, VIDE), // ref_hz est obligatoire dans la table
    seances: { etapes: [], fin: null },
    analyses: { phrase: null, indice: null, fins_descend: null, fins_total: null, hz: null, ecart_st: null, debit: null, pause_decision: null, tics: null, reussie: null, priorites: [] },
  };
  const connecte = () => !!uid;
  async function effacer() {
    while (enCours) await new Promise((r) => setTimeout(r, 200));
    enCours = true;
    clearTimeout(minuterie);
    try {
      const quand = Date.now(), maj = { modifie_le: new Date(quand).toISOString() };
      await demander(sb.from("seances").upsert([Object.assign({ user_id: uid }, ligneRepere(quand))], { onConflict: "user_id,id" }));
      for (const t of TABLES) {
        const viser = (q) => (t === "seances" ? q.eq("user_id", uid).neq("id", REPERE) : q.eq("user_id", uid));
        const { error } = await viser(sb.from(t).delete());
        if (error && error.code !== "42501") throw error;
        if (error) await demander(viser(sb.from(t).update(Object.assign({}, VIDES[t], maj))));
      }
      return quand;
    } finally { enCours = false; }
  }
  const bientot = () => { if (!uid) return; clearTimeout(minuterie); minuterie = setTimeout(lancer, 1500); };

  function demarrer(client, utilisateur, afficher) {
    if (uid === utilisateur) return;
    if (Donnees.Sync.choisirCompte(utilisateur)) { location.reload(); return; }
    sb = client; uid = utilisateur; dire = afficher;
    lancer();
  }
  function arreter() { uid = null; clearTimeout(minuterie); }

  document.addEventListener("cv:envoi", bientot);
  window.addEventListener("online", lancer);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) lancer(); });
  return { demarrer, arreter, connecte, effacer };
})();
