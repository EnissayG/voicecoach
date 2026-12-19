// Outils partagés par l'interface, la calibration et la routine : stockage, profil de voix,
// décodage audio, enregistrement au micro et widget « prise » (enregistrer ou importer).
const CV = (() => {
  const $ = (s, r = document) => r.querySelector(s);
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  const ICONES = {
    ok: '<svg class="ic" viewBox="0 0 24 24" aria-label="bien"><circle cx="12" cy="12" r="11" fill="var(--ok)"/><path d="m7 12.5 3.2 3.2L17 9" stroke="#fff" stroke-width="2.4" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    moyen: '<svg class="ic" viewBox="0 0 24 24" aria-label="à surveiller"><path d="M12 2 23 21H1z" fill="var(--warn)"/><path d="M12 9v5m0 3.2v.3" stroke="#1a1200" stroke-width="2.4" stroke-linecap="round"/></svg>',
    mal: '<svg class="ic" viewBox="0 0 24 24" aria-label="à corriger"><circle cx="12" cy="12" r="11" fill="var(--bad)"/><path d="m8 8 8 8m0-8-8 8" stroke="#fff" stroke-width="2.4" stroke-linecap="round"/></svg>',
    info: '<svg class="ic" viewBox="0 0 24 24" aria-label="info"><circle cx="12" cy="12" r="11" fill="var(--mute)"/><path d="M12 11v6m0-10v.3" stroke="#fff" stroke-width="2.4" stroke-linecap="round"/></svg>',
  };

  // ---------- Stockage local (toujours dans un try/catch) ----------
  const lire = (cle, defaut) => {
    try { const v = JSON.parse(localStorage.getItem(cle)); return v === null || v === undefined ? defaut : v; } catch (e) { return defaut; }
  };
  const ecrire = (cle, v) => { try { localStorage.setItem(cle, JSON.stringify(v)); return true; } catch (e) { return false; } };

  // ---------- Profil de voix posée ----------
  const Profil = {
    CLE: "coach-voix-profil-v1",
    CLE_HISTO: "coach-voix-calibrations-v1",
    lire() { const p = lire(this.CLE, null); return p && typeof p === "object" && p.refHz >= 60 && p.refHz <= 350 ? p : null; },
    // Remplace le profil. Une calibration complète est aussi ajoutée à l'historique (ou y remplace celle du même id).
    ecrire(p, { historique = false } = {}) {
      ecrire(this.CLE, p);
      if (historique) {
        const h = this.historique().filter((x) => !p.id || x.id !== p.id);
        h.unshift(p);
        ecrire(this.CLE_HISTO, h.slice(0, 50));
      }
      document.dispatchEvent(new CustomEvent("cv:profil", { detail: p }));
    },
    // Correction à la main, ou « Utiliser comme voix posée » : garde le reste du profil.
    corriger(champs) {
      const p = Object.assign({}, this.lire() || { date: new Date().toISOString(), prises: [] }, champs, { corrigeLe: new Date().toISOString() });
      this.ecrire(p);
    },
    effacer() { try { localStorage.removeItem(this.CLE); } catch (e) {} document.dispatchEvent(new CustomEvent("cv:profil", { detail: null })); },
    // « Revenir à l'ancienne valeur » : la calibration reste dans l'historique, marquée comme annulée.
    annuler(id) { ecrire(this.CLE_HISTO, this.historique().map((x) => (x.id === id ? Object.assign({}, x, { annulee: true }) : x))); },
    historique() { const h = lire(this.CLE_HISTO, []); return Array.isArray(h) ? h : []; },
    // Ancienne valeur, pour l'afficher à côté de la nouvelle : profil, sinon réglage de l'ancienne version, sinon 128 Hz.
    ancienneRef() {
      const p = this.lire();
      if (p) return p.refHz;
      const v = lire("coach-voix-v1", {});
      return v && v.refHz >= 60 && v.refHz <= 350 ? v.refHz : 128;
    },
  };

  // ---------- Audio ----------
  async function decoder(blob) {
    const AC = window.AudioContext || window.webkitAudioContext;
    const ctx = new AC();
    const buf = await blob.arrayBuffer();
    const audio = await new Promise((ok, ko) => { const p = ctx.decodeAudioData(buf, ok, ko); if (p && p.then) p.then(ok, ko); });
    const canaux = [];
    for (let c = 0; c < audio.numberOfChannels; c++) canaux.push(audio.getChannelData(c));
    ctx.close && ctx.close();
    return { canaux, sr: audio.sampleRate };
  }

  const fp = document.permissionsPolicy || document.featurePolicy;
  const micOk = !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia && window.MediaRecorder) && !(fp && fp.allowsFeature && !fp.allowsFeature("microphone"));

  // Démarre un enregistrement. Retourne { arreter(), fini: Promise<Blob> }.
  async function enregistrer({ maxS = 60, surNiveau } = {}) {
    const flux = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
    const morceaux = [], rec = new MediaRecorder(flux);
    const AC = window.AudioContext || window.webkitAudioContext, ctx = new AC(), an = ctx.createAnalyser();
    ctx.createMediaStreamSource(flux).connect(an);
    const buf = new Float32Array(an.fftSize);
    let raf = 0;
    const boucle = () => { an.getFloatTimeDomainData(buf); let m = 0; for (const v of buf) m = Math.max(m, Math.abs(v)); surNiveau && surNiveau(m); raf = requestAnimationFrame(boucle); };
    rec.ondataavailable = (e) => e.data.size && morceaux.push(e.data);
    const fini = new Promise((ok) => {
      rec.onstop = () => {
        cancelAnimationFrame(raf); clearTimeout(minuteur);
        flux.getTracks().forEach((t) => t.stop());
        ctx.close && ctx.close();
        ok(new Blob(morceaux, { type: rec.mimeType || "audio/webm" }));
      };
    });
    rec.start();
    boucle();
    const minuteur = setTimeout(() => rec.state !== "inactive" && rec.stop(), maxS * 1000);
    return { arreter: () => rec.state !== "inactive" && rec.stop(), fini };
  }

  // Capture continue du micro en PCM brut (sans compression ni traitement du navigateur), pour la calibration
  // automatique : un seul accès au micro pour toute la séance, gain constant d'un test à l'autre.
  // Retourne { sr, enregistrer(), arreter() → Float32Array, dernier(secondes) → Float32Array, surPaquet, fermer() }.
  async function ouvrirCapture() {
    const flux = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false, channelCount: 1 } });
    const AC = window.AudioContext || window.webkitAudioContext, ctx = new AC();
    if (ctx.state === "suspended") await ctx.resume();
    const source = ctx.createMediaStreamSource(flux);
    const cap = { sr: ctx.sampleRate, surPaquet: null };
    let morceaux = null, recent = [], nRecent = 0;
    const MAX_RECENT = Math.round(ctx.sampleRate * 1.5);
    const recevoir = (p) => {
      if (morceaux) morceaux.push(p);
      recent.push(p); nRecent += p.length;
      while (nRecent - recent[0].length > MAX_RECENT) nRecent -= recent.shift().length;
      cap.surPaquet && cap.surPaquet(p);
    };
    let noeud;
    if (ctx.audioWorklet && window.AudioWorkletNode) {
      await ctx.audioWorklet.addModule("js/capture-worklet.js");
      noeud = new AudioWorkletNode(ctx, "capture-coach-voix");
      noeud.port.onmessage = (e) => recevoir(e.data);
      source.connect(noeud);
      const muet = ctx.createGain(); muet.gain.value = 0; // garde le nœud actif sans rien faire entendre
      noeud.connect(muet); muet.connect(ctx.destination);
    } else {
      noeud = ctx.createScriptProcessor(2048, 1, 1);
      noeud.onaudioprocess = (e) => recevoir(new Float32Array(e.inputBuffer.getChannelData(0)));
      source.connect(noeud);
      noeud.connect(ctx.destination); // nécessaire pour que le processeur tourne ; il ne sort aucun son
    }
    const coller = (liste) => {
      const n = liste.reduce((s, x) => s + x.length, 0), out = new Float32Array(n);
      let i = 0; for (const x of liste) { out.set(x, i); i += x.length; }
      return out;
    };
    cap.enregistrer = () => { morceaux = []; };
    cap.arreter = () => { const out = coller(morceaux || []); morceaux = null; return out; };
    cap.dernier = (s) => { const x = coller(recent); return x.subarray(Math.max(0, x.length - Math.round(s * cap.sr))); };
    cap.fermer = () => {
      try { source.disconnect(); noeud.disconnect(); } catch (e) {}
      flux.getTracks().forEach((t) => t.stop());
      ctx.close && ctx.close();
    };
    return cap;
  }

  const ICONE_MICRO ='<svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><rect x="9" y="3" width="6" height="12" rx="3" fill="currentColor"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3" stroke="currentColor" stroke-width="2" fill="none" stroke-linecap="round"/></svg>';
  const ICONE_IMPORT = '<svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 16V4m0 0-5 5m5-5 5 5M5 20h14" stroke="currentColor" stroke-width="2" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg>';

  // Widget de prise : bouton d'enregistrement (avec compte à rebours optionnel), import de fichier,
  // vumètre et chronomètre. surAudio({ canaux, sr, blob, nom }) analyse ; s'il lance une erreur, elle est affichée.
  function creerPrise(hote, { maxS = 60, compte = 0, libelle = "Enregistrer", surAudio }) {
    hote.innerHTML = `<div class="prise">
      <div class="row">
        <button type="button" class="main p-rec"${micOk ? "" : " hidden"}>${ICONE_MICRO}<span>${esc(libelle)}</span></button>
        <button type="button" class="p-imp">${ICONE_IMPORT}Importer</button>
        <input type="file" class="p-fic" accept="audio/*,.m4a,.wav,.mp3,.ogg,.webm,.aac,.flac,.opus" hidden>
      </div>
      <div class="p-live row" hidden><div class="meter"><i></i></div><span class="num p-temps" aria-live="off">0 s</span></div>
      <p class="status p-etat" role="status" aria-live="polite"></p>
    </div>`;
    const b = $(".p-rec", hote), fic = $(".p-fic", hote), live = $(".p-live", hote), etatEl = $(".p-etat", hote);
    const lab = $("span", b);
    let session = null, decompte = 0, chrono = 0, fait = false, essai = 0;
    const dire = (m) => { etatEl.textContent = m; };
    const repos = () => {
      clearInterval(decompte); clearInterval(chrono); decompte = chrono = 0; session = null;
      live.hidden = true; b.classList.remove("on");
      lab.textContent = fait ? "Refaire la prise" : libelle;
    };
    async function traiter(blob, nom) {
      dire("Analyse en cours…");
      await new Promise((r) => setTimeout(r, 30));
      try {
        const { canaux, sr } = await decoder(blob);
        await surAudio({ canaux, sr, blob, nom });
        fait = true; dire("");
      } catch (e) {
        dire(e && e.message && !/decode/i.test(e.message) ? e.message : "Impossible de lire cet audio. Essaie un wav, m4a ou mp3.");
      }
      repos();
    }
    async function lancer() {
      const n = ++essai; // change si on arrête pendant que le micro s'ouvre
      let ouverte;
      lab.textContent = "Arrêter"; b.classList.add("on");
      try {
        ouverte = await enregistrer({ maxS, surNiveau: (m) => { $(".meter i", hote).style.width = Math.min(100, m * 140) + "%"; } });
      } catch (e) {
        if (n !== essai) return;
        repos();
        dire("Micro refusé ou indisponible : autorise-le pour ce site et réessaie, ou importe un enregistrement.");
        return;
      }
      if (n !== essai) { ouverte.arreter(); return; }
      session = ouverte;
      live.hidden = false;
      const t0 = Date.now();
      $(".p-temps", hote).textContent = "0 s";
      chrono = setInterval(() => { $(".p-temps", hote).textContent = Math.floor((Date.now() - t0) / 1000) + " s"; }, 250);
      dire("Enregistrement… appuie sur « Arrêter » quand tu as fini.");
      const s = session;
      const blob = await s.fini;
      clearInterval(chrono);
      if (session === s) { live.hidden = true; traiter(blob, "Enregistrement"); }
    }
    b.addEventListener("click", () => {
      if (b.classList.contains("on") && !session) return; // micro en train de s'ouvrir
      if (session) { session.arreter(); return; }
      if (decompte) { repos(); dire("Annulé."); return; }
      if (!compte) { lancer(); return; }
      let n = compte;
      lab.textContent = `Annuler (${n})`; dire(`Prêt… l'enregistrement commence dans ${n} s.`);
      decompte = setInterval(() => {
        n -= 1;
        if (n > 0) { lab.textContent = `Annuler (${n})`; dire(`Prêt… ${n}`); return; }
        clearInterval(decompte); decompte = 0; lancer();
      }, 1000);
    });
    $(".p-imp", hote).addEventListener("click", () => fic.click());
    fic.addEventListener("change", (e) => { const f = e.target.files[0]; e.target.value = ""; if (f) traiter(f, f.name); });
    return { arreter() { essai++; if (session) { const s = session; session = null; s.arreter(); } repos(); } };
  }

  // Liste de critères cochés : icône + texte (jamais la couleur seule). c = [{ ok: true|false|null, texte }]
  const criteresHtml = (c) => `<ul class="criteres">${c.map((x) => `<li>${x.ok === null ? ICONES.info : x.ok ? ICONES.ok : ICONES.mal}<span>${esc(x.texte)}</span></li>`).join("")}</ul>`;

  return { $, esc, ICONES, lire, ecrire, Profil, decoder, enregistrer, ouvrirCapture, creerPrise, criteresHtml, micOk };
})();
