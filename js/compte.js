// Compte (Supabase Auth) : connexion, nom, photo, mot de passe. Sans connexion, ou hors ligne, l'app garde tout
// dans le localStorage.
(() => {
  const { $, esc } = CV;
  if (window.claude) return; // dans Claude, l'historique passe déjà par window.claude
  const INVITE = $("#ouvrirCompte").innerHTML, CACHE = "coach-voix-identite-v1"; // nom et photo, pour l'affichage immédiat
  let sb = null, utilisateur = null, identite = {};
  const direSync = (m) => { $("#compteEtat").textContent = m; };
  const dire = (m) => { $("#compteMsg").textContent = m; };
  const ERREURS = {
    invalid_credentials: "Adresse ou mot de passe incorrect.",
    otp_expired: "Ce lien a expiré ou a déjà servi. Demandes-en un nouveau.",
    otp_disabled: "Aucun compte avec cette adresse.",
    over_email_send_rate_limit: "Trop de courriels envoyés : réessaie dans une heure.",
    email_address_not_authorized: "Supabase n'envoie qu'aux membres de ton équipe : utilise l'adresse de ton compte Supabase.",
    weak_password: "Mot de passe trop faible : choisis-en un plus long.",
    same_password: "C'est déjà ton mot de passe.",
    reauthentication_needed: "Déconnecte-toi, reconnecte-toi, puis réessaie.",
    PGRST205: "La table « comptes » manque dans Supabase : lance supabase/comptes.sql.",
  };
  const expliquer = (e) => ERREURS[e.code] || (e.name === "AuthRetryableFetchError" || /fetch/i.test(e.message || "") ? "Connexion impossible : vérifie ton réseau." : e.message);

  // ---------- Affichage ----------
  function afficher() {
    const u = utilisateur, nom = identite.nom || (u ? u.email.split("@")[0] : "");
    const image = identite.photo ? `<img src="${esc(identite.photo)}" alt="">` : esc(nom.charAt(0).toUpperCase());
    const b = $("#ouvrirCompte");
    b.innerHTML = u ? `<span class="nom">${esc(nom)}</span><span class="avatar">${image}</span>` : INVITE;
    $("#salutNom").textContent = identite.nom ? " " + identite.nom : "";
    $("#compteTitre").textContent = u ? "Mon profil" : "Se connecter";
    $("#compteForm").hidden = !!u;
    $("#compteConnecte").hidden = !u;
    if (!u) return;
    $("#compteAvatar").innerHTML = image;
    $("#compteMailAffiche").textContent = u.email;
    $("#photoRetirer").hidden = !identite.photo;
    if (document.activeElement !== $("#compteNom")) $("#compteNom").value = identite.nom || "";
  }
  function garder(i) {
    identite = i;
    try { localStorage.setItem(CACHE, JSON.stringify(Object.assign({ uid: utilisateur.id }, i))); } catch (e) {}
    afficher();
  }
  async function chargerIdentite() {
    const uid = utilisateur.id;
    try { const c = JSON.parse(localStorage.getItem(CACHE)); if (c && c.uid === uid) identite = { nom: c.nom, photo: c.photo }; } catch (e) {}
    afficher();
    const { data } = await sb.from("comptes").select("nom,photo").eq("user_id", uid);
    if (data && utilisateur && utilisateur.id === uid) garder(data[0] || {});
  }
  async function enregistrer(champs, message) {
    const { error } = await sb.from("comptes").upsert(Object.assign({ user_id: utilisateur.id }, champs), { onConflict: "user_id" });
    if (!error) garder(Object.assign({}, identite, champs));
    dire(error ? expliquer(error) : message);
  }

  // ---------- Démarrage ----------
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
    sb.auth.onAuthStateChange((evenement, session) => {
      const avant = utilisateur && utilisateur.id;
      utilisateur = session ? session.user : null;
      const change = (utilisateur && utilisateur.id) !== avant;
      if (change) identite = {};
      afficher();
      $("#compte").hidden = false;
      // Hors du rappel : supabase-js bloque si on l'utilise ici directement.
      setTimeout(() => {
        if (!utilisateur) return Synchro.arreter();
        try { Synchro.demarrer(sb, utilisateur.id, direSync); } catch (e) { direSync(e.message); }
        if (change) chargerIdentite();
      }, 0);
    });
    if (retour.get("error_code")) {
      $("#compte").hidden = false;
      history.replaceState(null, "", location.pathname);
      Pages.aller("profil");
      dire(expliquer({ code: retour.get("error_code"), message: retour.get("error_description") }));
    }
  }

  // ---------- Actions ----------
  // Bloque le bouton pendant l'attente, pour éviter les doubles envois.
  async function pendant(bouton, f) {
    bouton.disabled = true; dire("Un instant…");
    try { await f(); } catch (e) { dire(expliquer(e)); }
    bouton.disabled = false;
  }
  document.addEventListener("cv:page", () => dire(""));

  $("#compteForm").addEventListener("submit", (e) => {
    e.preventDefault();
    pendant($("#connecter"), async () => {
      const { error } = await sb.auth.signInWithPassword({ email: $("#compteMail").value.trim(), password: $("#compteMdp").value });
      if (error) return dire(expliquer(error));
      $("#compteMdp").value = "";
      dire("");
      Pages.aller("accueil");
    });
  });
  $("#lienMagique").addEventListener("click", (e) => {
    const champ = $("#compteMail");
    if (!champ.reportValidity()) return;
    pendant(e.currentTarget, async () => {
      const { error } = await sb.auth.signInWithOtp({ email: champ.value.trim(), options: { shouldCreateUser: false, emailRedirectTo: location.origin + location.pathname } });
      dire(error ? expliquer(error) : "Lien envoyé, valable une heure. Une fois connecté, choisis un nouveau mot de passe dans ton profil.");
    });
  });

  // Photo : recadrée en carré et réduite à 256 px dans le navigateur avant l'envoi.
  async function reduire(fichier) {
    const im = await createImageBitmap(fichier), c = document.createElement("canvas"), t = Math.min(im.width, im.height);
    c.width = c.height = 256;
    const x = c.getContext("2d");
    x.fillStyle = "#fff"; x.fillRect(0, 0, 256, 256);
    x.drawImage(im, (im.width - t) / 2, (im.height - t) / 2, t, t, 0, 0, 256, 256);
    return c.toDataURL("image/jpeg", 0.85);
  }
  $("#photoChanger").addEventListener("click", () => $("#photoFichier").click());
  $("#photoFichier").addEventListener("change", (e) => {
    const f = e.target.files[0];
    e.target.value = "";
    if (f) pendant($("#photoChanger"), async () => {
      let photo;
      try { photo = await reduire(f); } catch (err) { return dire("Impossible de lire cette image. Essaie un jpg ou un png."); }
      await enregistrer({ photo }, "Photo enregistrée.");
    });
  });
  $("#photoRetirer").addEventListener("click", (e) => pendant(e.currentTarget, () => enregistrer({ photo: null }, "Photo retirée.")));
  $("#nomForm").addEventListener("submit", (e) => {
    e.preventDefault();
    pendant($("#nomForm button"), () => enregistrer({ nom: $("#compteNom").value.trim() || null }, "Nom enregistré."));
  });
  $("#mdpForm").addEventListener("submit", (e) => {
    e.preventDefault();
    pendant($("#mdpForm button"), async () => {
      const { error } = await sb.auth.updateUser({ password: $("#nouveauMdp").value });
      if (!error) $("#nouveauMdp").value = "";
      dire(error ? expliquer(error) : "Mot de passe changé.");
    });
  });
  // Déconnecte cet appareil seulement ; ses données restent ici.
  $("#deconnecter").addEventListener("click", (e) => pendant(e.currentTarget, async () => {
    const { error } = await sb.auth.signOut({ scope: "local" });
    if (!error) { try { localStorage.removeItem(CACHE); } catch (err) {} direSync(""); }
    dire(error ? expliquer(error) : "Déconnecté. Tes données restent sur cet appareil.");
  }));

  // ---------- Recommencer à zéro ----------
  const zone = $("#zoneEffacer"), direEffacer = (m) => { $("#effacerMsg").textContent = m; };
  zone.hidden = false;
  const confirmer = (v) => { $("#effacerConfirmer").hidden = !v; $("#effacer").hidden = v; };
  $("#effacer").addEventListener("click", () => {
    direEffacer("");
    $("#effacerPortee").textContent = Synchro.connecte() ? "Tout sera effacé ici, dans ton compte et sur tes autres appareils." : "Tu n'es pas connecté : seul cet appareil sera effacé. Si tu as un compte, connecte-toi d'abord, sinon ses données reviendront.";
    confirmer(true);
    $("#effacerNon").focus();
  });
  const annuler = () => { confirmer(false); $("#effacer").focus(); };
  $("#effacerNon").addEventListener("click", annuler);
  document.addEventListener("cv:page", () => { confirmer(false); direEffacer(""); });
  $("#effacerOui").addEventListener("click", async (e) => {
    const b = e.currentTarget, distant = Synchro.connecte();
    b.disabled = true; direEffacer("J'efface…");
    try {
      const quand = distant ? await Synchro.effacer() : Date.now();
      Donnees.effacerAvant(quand);
      if (!distant) Donnees.Sync.ecrire({}); // un compte connecté plus tard reviendra au complet
      confirmer(false);
      direEffacer("C'est effacé. Tu repars à zéro : commence par mesurer ta voix.");
    } catch (err) { direEffacer("L'effacement n'est pas terminé. Vérifie ta connexion, puis réessaie."); console.warn("Remise à zéro", err); }
    b.disabled = false;
  });
  Rapport.brancher($("#effacerPdf"), () => Rapport.progres());

  init().catch(() => {}); // sans supabase-js, l'app marche en local
})();
