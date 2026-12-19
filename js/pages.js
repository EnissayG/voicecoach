// Pages (Aujourd'hui, Studio, Progrès, Profil) dans un seul document : rien ne se recharge, le bouton Retour marche.
// La routine et la calibration s'ouvrent par-dessus en plein écran, sans menu.
const Pages = (() => {
  const $ = (s) => document.querySelector(s);
  const TITRES = { accueil: "Aujourd'hui", studio: "Studio", progres: "Progrès", profil: "Profil" }, NOMS = Object.keys(TITRES);
  const calme = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
  const PLEIN = "#calib:not([hidden]),#routine:not([hidden])";
  let page = "accueil", fermerPlein = null;

  // Dans un cadre isolé, l'historique peut être refusé : la navigation marche quand même.
  const adresse = (mode, p) => { try { history[mode]({}, "", "#" + p); } catch (e) {} };

  function afficher(p, anime) {
    const sens = Math.sign(NOMS.indexOf(p) - NOMS.indexOf(page)), change = p !== page;
    page = p;
    let vue;
    for (const el of document.querySelectorAll(".page")) if (!(el.hidden = el.dataset.page !== p)) vue = el;
    for (const a of document.querySelectorAll(".menu a")) a.toggleAttribute("aria-current", a.dataset.aller === p);
    for (const a of document.querySelectorAll(".menu a[aria-current]")) a.setAttribute("aria-current", "page");
    $("#ouvrirCompte").toggleAttribute("data-ici", p === "profil");
    document.title = p === "accueil" ? "Coach voix" : TITRES[p] + " · Coach voix";
    if (!anime) return;
    scrollTo(0, 0);
    const h = [...vue.querySelectorAll("h2[tabindex]")].find((x) => x.offsetParent);
    if (h) h.focus({ preventScroll: true });
    if (!calme()) vue.animate([{ opacity: 0, transform: `translateX(${sens * 36}px)` }, { opacity: 1, transform: "none" }], { duration: 220, easing: "cubic-bezier(.2,.7,.2,1)" });
    if (change) document.dispatchEvent(new CustomEvent("cv:page", { detail: p }));
  }
  function aller(p) {
    if (p !== page) adresse("pushState", p);
    afficher(p, true);
  }
  // Adresse changée par Retour, Suivant ou un lien. Les adresses inconnues (retour de connexion) ne sont pas touchées.
  function suivre(anime) {
    const h = location.hash.slice(1), p = NOMS.includes(h) ? h : "accueil";
    if (fermerPlein) { const f = fermerPlein; fermerPlein = null; f(); }
    if (h === "routine" || h === "calib") adresse("replaceState", p);
    if (p !== page || !anime) afficher(p, anime);
  }

  // ---------- Plein écran ----------
  // montrer() affiche la section ; fermer() est appelé si l'utilisateur fait Retour.
  function entrer(nom, mot, montrer, fermer) {
    Rideau.jouer(mot, () => {
      document.querySelectorAll("audio").forEach((a) => a.pause());
      montrer();
      document.body.classList.add("plein");
      adresse(fermerPlein ? "replaceState" : "pushState", nom);
      fermerPlein = fermer;
      scrollTo(0, 0);
    });
  }
  function sortir() {
    if ($(PLEIN) || !document.body.classList.contains("plein")) return;
    document.body.classList.remove("plein");
    if (fermerPlein) { fermerPlein = null; adresse("replaceState", page); }
    afficher(page, true);
  }

  document.addEventListener("click", (e) => {
    const a = e.target.closest("[data-aller]");
    if (!a || e.ctrlKey || e.metaKey || e.shiftKey) return;
    e.preventDefault();
    aller(a.dataset.aller);
  });
  $("#ouvrirCompte").addEventListener("click", () => aller("profil"));
  document.addEventListener("cv:page", () => document.querySelectorAll("audio").forEach((a) => a.pause()));
  addEventListener("popstate", () => suivre(true));
  addEventListener("hashchange", () => suivre(true));
  suivre(false);
  return { aller, entrer, sortir };
})();
