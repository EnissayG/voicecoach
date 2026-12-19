// Connexion par lien magique (Supabase Auth). Sans connexion, ou hors ligne, l'app garde tout dans le localStorage.
(() => {
  const { $ } = CV;
  if (window.claude) return; // dans Claude, l'historique passe déjà par window.claude
  let sb = null;
  const dire = (m) => { $("#compteEtat").textContent = m; };
  const ERREURS = {
    otp_expired: "Ce lien a expiré ou a déjà servi. Demandes-en un nouveau.",
    otp_disabled: "Aucun compte avec cette adresse.",
    over_email_send_rate_limit: "Trop de courriels envoyés : réessaie dans une heure.",
    email_address_not_authorized: "Supabase n'envoie qu'aux membres de ton équipe : utilise l'adresse de ton compte Supabase.",
  };
  const expliquer = (e) => ERREURS[e.code] || (e.name === "AuthRetryableFetchError" ? "Connexion impossible : vérifie ton réseau." : e.message);

  function afficher(session) {
    const u = session && session.user;
    $("#compteForm").hidden = !!u;
    $("#compteConnecte").hidden = !u;
    $("#compteTitre").textContent = u ? "Mon compte" : "Se connecter";
    if (u) $("#compteNom").textContent = u.email;
  }

  const charger = () => new Promise((ok, ko) => {
    const s = document.createElement("script");
    s.src = "vendor/supabase.js"; s.onload = ok; s.onerror = ko;
    document.head.append(s);
  });

  async function init() {
    const retour = new URLSearchParams(location.hash.slice(1)); // erreur renvoyée par un lien magique
    await charger();
    // Flux « implicit » : le lien marche aussi dans un autre navigateur que celui qui l'a demandé.
    sb = supabase.createClient(CONFIG.supabaseUrl, CONFIG.supabaseCle, { auth: { flowType: "implicit" } });
    $("#compte").hidden = false;
    sb.auth.onAuthStateChange((evenement, session) => {
      afficher(session);
      // Hors du rappel : supabase-js bloque si on l'utilise ici directement.
      setTimeout(() => {
        if (!session) return Synchro.arreter();
        try { Synchro.demarrer(sb, session.user.id, dire); } catch (e) { dire(e.message); }
      }, 0);
    });
    if (retour.get("error_code")) {
      dire(expliquer({ code: retour.get("error_code"), message: retour.get("error_description") }));
      $("#compte").open = true;
      history.replaceState(null, "", location.pathname);
    }
  }

  $("#compteForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const b = $("#compteForm button"), email = $("#compteMail").value.trim();
    b.disabled = true; dire("Envoi…");
    const { error } = await sb.auth.signInWithOtp({ email, options: { shouldCreateUser: false, emailRedirectTo: location.origin + location.pathname } });
    b.disabled = false;
    dire(error ? expliquer(error) : "Lien envoyé. Ouvre-le sur cet appareil : il marche une seule fois, pendant une heure.");
  });
  // Déconnecte cet appareil seulement ; ses données restent ici.
  $("#deconnecter").addEventListener("click", async () => {
    const { error } = await sb.auth.signOut({ scope: "local" });
    dire(error ? expliquer(error) : "Déconnecté. Tes données restent sur cet appareil.");
  });

  init().catch(() => {}); // sans supabase-js, l'app marche en local
})();
