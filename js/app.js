// Tableaux empilés sur mobile : chaque cellule reçoit le libellé de sa colonne.
new MutationObserver(()=>{for(const c of document.querySelectorAll('.stack td:not([data-l])')){let i=0,p=c;while(p=p.previousElementSibling)i+=p.colSpan;c.dataset.l=c.closest('table').rows[0].cells[i]?.textContent||''}}).observe(document,{childList:true,subtree:true})

{
const $ = (s) => document.querySelector(s);
const use = (n) => (window.claude && window.claude.use ? window.claude.use(n).then((x) => x, () => null) : Promise.resolve(null));
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const CALIB = "Ce matin, je me suis levé un peu plus tôt que d'habitude. J'ai pris le temps de boire mon café près de la fenêtre. Dehors, il faisait froid, mais le ciel était clair. Montréal en décembre, c'est souvent gris, alors une journée comme ça, ça fait du bien. Après, j'ai fait un peu de ménage, j'ai écouté de la musique, et j'ai pensé à ce que je voulais faire cette semaine. Rien de spécial, juste une journée calme.";
const etat = { refHz: 128, refArt: null, histo: [], res: null, canaux: null, sr: 0, nom: "", url: null, rapport: "" };
const LS = "coach-voix-v1";
const lsLire = () => { try { return JSON.parse(localStorage.getItem(LS)) || {}; } catch (e) { return {}; } };
const lsEcrire = () => { try { localStorage.setItem(LS, JSON.stringify({ refHz: etat.refHz, refArt: etat.refArt, histo: etat.histo.slice(0, 100) })); } catch (e) {} };
let col = null;

// ---------- Icônes d'état ----------
const ICONES = {
  ok: '<svg class="ic" viewBox="0 0 24 24" aria-label="bien"><circle cx="12" cy="12" r="11" fill="var(--ok)"/><path d="m7 12.5 3.2 3.2L17 9" stroke="#fff" stroke-width="2.4" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  moyen: '<svg class="ic" viewBox="0 0 24 24" aria-label="à surveiller"><path d="M12 2 23 21H1z" fill="var(--warn)"/><path d="M12 9v5m0 3.2v.3" stroke="#1a1200" stroke-width="2.4" stroke-linecap="round"/></svg>',
  mal: '<svg class="ic" viewBox="0 0 24 24" aria-label="à corriger"><circle cx="12" cy="12" r="11" fill="var(--bad)"/><path d="m8 8 8 8m0-8-8 8" stroke="#fff" stroke-width="2.4" stroke-linecap="round"/></svg>',
  info: '<svg class="ic" viewBox="0 0 24 24" aria-label="info"><circle cx="12" cy="12" r="11" fill="var(--mute)"/><path d="M12 11v6m0-10v.3" stroke="#fff" stroke-width="2.4" stroke-linecap="round"/></svg>',
};

const dire = (m) => { $("#status").textContent = m; };

// ---------- Analyse ----------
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

async function traiter(blob, nom) {
  dire("Analyse en cours…");
  try {
    const { canaux, sr } = await decoder(blob);
    etat.canaux = canaux; etat.sr = sr; etat.nom = nom;
    if (etat.url) URL.revokeObjectURL(etat.url);
    etat.url = URL.createObjectURL(blob);
    $("#lecteur").src = etat.url;
    await new Promise((r) => setTimeout(r, 30));
    analyser(true);
  } catch (e) {
    dire(e && e.message && !/decode/i.test(e.message) ? e.message : "Impossible de lire ce fichier. Essaie un wav, m4a ou mp3.");
  }
}

function analyser(sauver) {
  try {
    const res = analyserSignal(etat.canaux, etat.sr, { refHz: etat.refHz, refArt: etat.refArt, texte: $("#texte").value });
    etat.res = res;
    const d = new Date();
    etat.rapport = rapportTexte(res, { nom: etat.nom, date: d.toLocaleString("fr-CA", { dateStyle: "medium", timeStyle: "short" }) });
    afficher(res);
    dire("");
    $("#reanalyse").hidden = false;
    if (sauver) sauverAnalyse(res, d);
  } catch (e) { dire(e.message || "Analyse impossible."); }
}

// ---------- Affichage ----------
function afficher(res) {
  $("#resultat").hidden = false;
  const sc = res.score, lignes = resume(res);
  $("#indice").innerHTML = (sc.indice ?? "–") + "<small>/100</small>";
  const p0 = sc.priorites[0];
  $("#verdict").textContent = !p0 ? "Posé et affirmé. Garde ça." : p0 === "fins" ? "Tes fins de phrases sonnent comme des questions." : p0 === "hauteur" ? "Ta voix monte au-dessus de ta voix posée." : p0 === "debit" ? "Tu parles un peu vite." : p0 === "volume" ? "Ta voix s'éteint sur le dernier mot." : p0 === "mots" ? "Trop de mots qui affaiblissent la phrase." : "Ta voix manque un peu de relief.";
  const fins = lignes.find((l) => l.cle === "fins");
  $("#sousverdict").textContent = (etat.nom ? etat.nom + " · " : "") + fr(res.tempsParole) + " s de parole · " + (fins ? fins.texte : "");
  $("#lignes").innerHTML = lignes.map((l) => `<li>${ICONES[l.etat]}<strong>${esc(l.label)}</strong><span>${esc(l.texte)}</span></li>`).join("");
  $("#prio").innerHTML = sc.priorites.length ? sc.priorites.map((k) => `<li><div><h3>${esc(EXERCICES[k][0])}</h3><p>${esc(EXERCICES[k][1])}</p></div></li>`).join("") : '<li><div><h3>Rien de prioritaire</h3><p>Refais la même phrase pour vérifier que c\'est constant, puis passe à une phrase plus difficile.</p></div></li>';
  const m = res.texte && res.texte.marqueurs ? Object.keys(res.texte.marqueurs) : [];
  $("#motsConseils").innerHTML = m.map((c) => `<p style="margin-top:6px"><strong>${esc(c[0].toUpperCase() + c.slice(1))}</strong> : ${esc(CONSEILS[c])}</p>`).join("");
  $("#table tbody").innerHTML = res.phrases.map((p) => {
    const f = p.finVoix;
    return `<tr><td>${p.numero}</td><td>${fr(p.debut)} s</td><td>${fr(p.duree)} s</td><td>${f ? FL[f.direction] + (p.finEnonce ? "" : " (milieu)") : "n/d"}</td><td>${f ? (f.variation >= 0 ? "+" : "−") + fr(Math.abs(f.variation)) + " demi-ton" : "n/d"}</td><td>${p.pauseApres === null ? "fin" : fr(p.pauseApres, 2) + " s"}</td><td>${p.chute === null ? "n/d" : p.chute >= REP.chuteDb ? "s'éteint" : "tenu"}</td></tr>`;
  }).join("");
  $("#coach").hidden = true; $("#ecouter").hidden = true; $("#copie").hidden = true;
  dessiner();
}

function dessiner() {
  const res = etat.res, svg = $("#svg");
  if (!res || $("#resultat").hidden) return;
  const W = svg.clientWidth || 700, H = 330, ml = 44, mr = 14, hv = 58, top = 10, gap = 14, bas = 26;
  const { t, st, db, seuil } = res.courbes;
  const t0 = 0, t1 = t[t.length - 1] + 0.05;
  const X = (x) => ml + (x - t0) / (t1 - t0) * (W - ml - mr);
  const dbMax = Math.max(...db), dbMin = Math.min(...db);
  const Yv = (v) => top + hv - (v - dbMin) / (dbMax - dbMin || 1) * hv;
  const sv = st.filter((v) => !Number.isNaN(v));
  let lo = Math.min(...sv) - 1.5, hi = Math.max(...sv) + 1.5;
  const ref = res.hauteur.refHz ? hzVersSt(res.hauteur.refHz) : null;
  if (ref !== null) { lo = Math.min(lo, ref - 1.5); hi = Math.max(hi, ref + 1.5); }
  const py0 = top + hv + gap, py1 = H - bas;
  const Y = (s) => py1 - (s - lo) / (hi - lo) * (py1 - py0);
  let o = `<rect x="0" y="0" width="${W}" height="${H}" fill="transparent"/>`;
  for (const p of res.phrases) o += `<rect x="${X(p.debut)}" y="${top}" width="${Math.max(1, X(p.fin) - X(p.debut))}" height="${py1 - top}" fill="var(--mist)"/>`;
  for (const s of res.ignores) o += `<rect x="${X(s.debut)}" y="${top}" width="${Math.max(1, X(s.fin) - X(s.debut))}" height="${py1 - top}" fill="var(--grid)" opacity=".6"/>`;
  const ticks = [60, 70, 80, 90, 100, 110, 120, 140, 160, 180, 200, 250, 300, 350].filter((h) => { const s = hzVersSt(h); return s >= lo && s <= hi; });
  for (const h of ticks) { const y = Y(hzVersSt(h)); o += `<line x1="${ml}" x2="${W - mr}" y1="${y}" y2="${y}" stroke="var(--grid)"/><text x="${ml - 6}" y="${y + 4}" text-anchor="end" font-size="11" fill="var(--mute)">${h}</text>`; }
  o += `<text x="${ml - 6}" y="${py0 - 2}" text-anchor="end" font-size="11" fill="var(--mute)">Hz</text>`;
  const pas = t1 > 40 ? 10 : t1 > 12 ? 5 : t1 > 5 ? 2 : 1;
  for (let s = 0; s <= t1; s += pas) o += `<text x="${X(s)}" y="${H - 8}" text-anchor="middle" font-size="11" fill="var(--mute)">${s} s</text>`;
  let pv = "";
  for (let k = 0; k < t.length; k += 2) pv += (k ? "L" : "M") + X(t[k]).toFixed(1) + " " + Yv(Math.max(db[k], dbMin)).toFixed(1);
  o += `<path d="${pv}" fill="none" stroke="var(--mute)" stroke-width="1.2" opacity=".8"/>`;
  o += `<text x="${ml - 6}" y="${top + 10}" text-anchor="end" font-size="11" fill="var(--mute)">vol.</text>`;
  if (ref !== null) o += `<line x1="${ml}" x2="${W - mr}" y1="${Y(ref)}" y2="${Y(ref)}" stroke="var(--mute)" stroke-dasharray="5 4" stroke-width="1.4"/><text x="${W - mr}" y="${Y(ref) - 5}" text-anchor="end" font-size="11" fill="var(--mute)">ta voix posée</text>`;
  let pts = "";
  for (let k = 0; k < t.length; k++) if (!Number.isNaN(st[k])) pts += `M${X(t[k]).toFixed(1)} ${Y(st[k]).toFixed(1)}h0`;
  o += `<path d="${pts}" stroke="var(--dot)" stroke-width="3.2" stroke-linecap="round"/>`;
  const coul = { descend: "var(--ok)", monte: "var(--bad)", plat: "var(--warn)" }, sym = { descend: "↘", monte: "↗", plat: "→" };
  for (const p of res.phrases) {
    const f = p.finVoix; if (!f) continue;
    const ya = Y(f.pente * f.t0 + f.ordonnee), yb = Y(f.pente * f.t1 + f.ordonnee);
    o += `<line x1="${X(f.t0)}" y1="${ya}" x2="${X(f.t1)}" y2="${yb}" stroke="${coul[f.direction]}" stroke-width="${p.finEnonce ? 5 : 3}" stroke-linecap="round" stroke-opacity="${p.finEnonce ? 1 : .55}"/>`;
    if (p.finEnonce) o += `<text x="${X(f.t1) + 4}" y="${Math.min(yb, ya) - 6}" font-size="14" font-weight="600" fill="var(--ink)">${sym[f.direction]}</text>`;
  }
  o += `<line id="cross" x1="0" x2="0" y1="${top}" y2="${py1}" stroke="var(--ink)" stroke-width="1" opacity="0"/>`;
  svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
  svg.innerHTML = o;
  svg.onpointermove = (e) => {
    const r = svg.getBoundingClientRect(), x = e.clientX - r.left;
    const tt = t0 + (x - ml) / (W - ml - mr) * (t1 - t0);
    if (tt < 0 || tt > t1) return cacher();
    let k = Math.max(0, Math.min(t.length - 1, Math.round((tt - t[0]) / 0.01)));
    const ph = res.phrases.find((p) => tt >= p.debut && tt <= p.fin);
    const hz = Number.isNaN(st[k]) ? null : stVersHz(st[k]);
    const tip = $("#tip");
    tip.textContent = fr(tt) + " s" + (hz ? " · " + fr(hz, 0) + " Hz" : " · pas de voix") + (ph ? " · phrase " + ph.numero + (ph.finVoix ? " " + FL[ph.finVoix.direction] : "") : "");
    tip.hidden = false;
    tip.style.left = Math.min(Math.max(x, 80), r.width - 80) + "px";
    tip.style.top = (hz ? Y(st[k]) : py0) + "px";
    const c = svg.querySelector("#cross"); c.setAttribute("x1", x); c.setAttribute("x2", x); c.setAttribute("opacity", ".35");
  };
  const cacher = () => { $("#tip").hidden = true; const c = svg.querySelector("#cross"); if (c) c.setAttribute("opacity", "0"); };
  svg.onpointerleave = cacher;
}
const ro = new ResizeObserver(() => dessiner());
ro.observe($("#chart"));

// ---------- Historique ----------
function resumeHisto(res, d) {
  const fins = res.phrases.filter((p) => p.finEnonce && p.finVoix);
  return {
    kind: "analyse", ts: d.getTime(),
    date: d.toLocaleString("fr-CA", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }),
    nom: etat.nom.slice(0, 80), phrase: ($("#texte").value || "").trim().slice(0, 160),
    indice: res.score.indice, fins: fins.filter((p) => p.finVoix.direction === "descend").length + "/" + fins.length,
    hz: Math.round(res.hauteur.medianeHz), ecartSt: res.hauteur.ecartSt === undefined ? null : Math.round(res.hauteur.ecartSt * 10) / 10,
    debit: Math.round(res.debit.articulation * 10) / 10, priorites: res.score.priorites,
  };
}
async function sauverAnalyse(res, d) {
  const h = resumeHisto(res, d);
  if (col) { try { await col.doc("a" + h.ts).set(h); } catch (e) { etat.histo.unshift(h); rendreHisto(); } }
  else { etat.histo.unshift(h); lsEcrire(); rendreHisto(); }
}
function rendreHisto() {
  const l = etat.histo.slice().sort((a, b) => b.ts - a.ts).slice(0, 25);
  $("#histo").innerHTML = l.length ? l.map((h) => `<div class="histo-row"><span class="muted">${esc(h.date)}</span><span class="ph">${esc(h.phrase || h.nom || "Sans texte")}<br><span class="muted" style="font-size:14px">fins ↘ ${esc(h.fins)}${h.ecartSt !== null && h.ecartSt !== undefined ? " · " + (h.ecartSt >= 0 ? "+" : "−") + fr(Math.abs(h.ecartSt)) + " demi-ton" : ""} · ${fr(h.debit)} syll./s</span></span><span class="bar"><i style="width:${Math.max(2, Math.min(100, +h.indice || 0))}%"></i></span><span class="n">${esc(h.indice ?? "–")}</span></div>`).join("")
    : '<p class="muted">Tes analyses apparaîtront ici, avec ta progression d\'une prise à l\'autre.</p>';
}

// ---------- Voix posée ----------
async function sauverProfil() {
  if (col) { try { await col.doc("profil").set({ kind: "profil", refHz: etat.refHz, refArt: etat.refArt }); } catch (e) {} }
  else lsEcrire();
}
let attente;
$("#refHz").addEventListener("input", () => {
  const v = +$("#refHz").value;
  if (!(v >= 60 && v <= 350)) return;
  etat.refHz = v;
  clearTimeout(attente);
  attente = setTimeout(() => { sauverProfil(); if (etat.canaux) analyser(false); }, 700);
});
$("#calibrer").addEventListener("click", () => {
  if (!etat.res) return;
  etat.refHz = Math.round(etat.res.hauteur.medianeHz);
  etat.refArt = Math.round(etat.res.debit.articulationAcoustique * 100) / 100;
  $("#refHz").value = etat.refHz;
  sauverProfil();
  analyser(false);
  dire(`Voix posée réglée à ${etat.refHz} Hz.`);
});

// ---------- Entrées ----------
$("#preset").addEventListener("change", (e) => { const v = e.target.value; if (v) $("#texte").value = v === "calib" ? CALIB : v; });
$("#reanalyse").addEventListener("click", () => { if (etat.canaux) analyser(false); });
$("#fichier").addEventListener("change", (e) => { const f = e.target.files[0]; if (f) traiter(f, f.name); e.target.value = ""; });
const drop = $("#drop");
drop.addEventListener("dragover", (e) => { e.preventDefault(); drop.classList.add("over"); });
drop.addEventListener("dragleave", () => drop.classList.remove("over"));
drop.addEventListener("drop", (e) => { e.preventDefault(); drop.classList.remove("over"); const f = e.dataTransfer.files[0]; if (f) traiter(f, f.name); });

// Enregistrement direct, quand le navigateur le permet
const fp = document.permissionsPolicy || document.featurePolicy;
const micOk = !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia && window.MediaRecorder) && !(fp && fp.allowsFeature && !fp.allowsFeature("microphone"));
if (micOk) { $("#rec").hidden = false; $("#recHint").hidden = false; }
let rec = null, flux = null, raf = 0, minuteur = 0;
$("#rec").addEventListener("click", async () => {
  if (rec) { rec.stop(); return; }
  try {
    flux = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
  } catch (e) { dire("Micro refusé ou indisponible ici : importe plutôt un mémo vocal."); $("#rec").hidden = true; $("#recHint").hidden = true; return; }
  const morceaux = [];
  rec = new MediaRecorder(flux);
  rec.ondataavailable = (e) => e.data.size && morceaux.push(e.data);
  rec.onstop = () => {
    cancelAnimationFrame(raf); clearTimeout(minuteur);
    flux.getTracks().forEach((t) => t.stop());
    $("#rec").classList.remove("on"); $("#rec").setAttribute("aria-label", "Enregistrer"); $("#meter").hidden = true;
    const blob = new Blob(morceaux, { type: rec.mimeType || "audio/webm" });
    rec = null;
    traiter(blob, "Enregistrement");
  };
  const AC = window.AudioContext || window.webkitAudioContext, ctx = new AC(), an = ctx.createAnalyser();
  ctx.createMediaStreamSource(flux).connect(an);
  const buf = new Float32Array(an.fftSize);
  const boucle = () => { an.getFloatTimeDomainData(buf); let m = 0; for (const v of buf) m = Math.max(m, Math.abs(v)); $("#meter i").style.width = Math.min(100, m * 140) + "%"; raf = requestAnimationFrame(boucle); };
  boucle();
  rec.start();
  minuteur = setTimeout(() => rec && rec.stop(), 60000);
  $("#rec").classList.add("on"); $("#rec").setAttribute("aria-label", "Arrêter"); $("#meter").hidden = false;
  dire("Enregistrement… parle, puis appuie pour arrêter.");
});

// ---------- Copier ----------
$("#copier").addEventListener("click", async () => {
  if (!etat.rapport) return;
  try { await navigator.clipboard.writeText(etat.rapport); dire("Rapport copié. Colle-le dans ta conversation avec Claude."); }
  catch (e) { const c = $("#copie"); c.value = etat.rapport; c.hidden = false; c.focus(); c.select(); dire("Copie automatique bloquée : le rapport est sélectionné, copie-le."); }
});

// ---------- Capacités Claude (quand la page est ouverte dans Claude) ----------
(async () => {
  const [db, user, sample, tts, dict] = await Promise.all([use("db"), use("user"), use("sample"), use("tts"), use("dictation")]);
  if (sample) {
    $("#coacher").hidden = false;
    $("#coachHint").textContent = "Claude lit le rapport chiffré et ton historique, puis te donne ta priorité et un exercice.";
    $("#coacher").addEventListener("click", async () => {
      if (!etat.res) return;
      const out = $("#coach"); out.hidden = false; out.textContent = "Claude réfléchit…";
      $("#coacher").disabled = true;
      const histo = etat.histo.slice().sort((a, b) => b.ts - a.ts).slice(1, 6).map((h) => `${h.date} : indice ${h.indice}, fins ↘ ${h.fins}, écart ${h.ecartSt ?? "n/d"} demi-ton, ${h.debit} syll./s, « ${h.phrase || "sans texte"} »`).join("\n") || "aucune";
      const prompt = `Tu es un coach d'affirmation de soi. Réponds en français québécois familier, au tutoiement, ton direct et encourageant, jamais moqueur.
L'utilisateur veut qu'on lui accorde plus de poids quand il parle : dire moins, plus clairement, sans perdre sa chaleur.
Méthode : la décision d'abord, courte ; une raison au maximum ; de la chaleur sans recul ; un plan concret dit comme une affirmation ; assumer sans se défendre ; le silence après. Voix : fins d'énoncé qui descendent, débit posé, hauteur proche de sa voix posée, volume tenu jusqu'au dernier mot.
En français, une montée avant une virgule est normale : seule la fin de l'énoncé doit descendre. Les mesures sont indicatives (micro de téléphone, analyse automatique).

Analyse de son dernier enregistrement :
${etat.rapport}

Ses analyses précédentes (plus récente d'abord) :
${histo}

Réponds en 4 puces courtes, sans titre ni préambule :
- Ce qui marche (cite une mesure)
- La priorité n° 1 et pourquoi ça compte quand il parle à quelqu'un
- Un exercice concret d'une minute
- La phrase exacte à enregistrer ensuite
S'il progresse par rapport aux prises précédentes, dis-le. Si une mesure semble douteuse (passage écarté, phrase trop courte), dis-le en quelques mots. 120 mots au maximum.`;
      try {
        const r = await sample(prompt, { onText: ({ text }) => { out.textContent = text; }, modelTier: "default", cache: false });
        out.textContent = r.text;
        if (tts) $("#ecouter").hidden = false;
      } catch (e) {
        if (e && e.code === "not_granted") { $("#coacher").hidden = true; out.textContent = "Coaching refusé ici. Copie le rapport et colle-le dans ta conversation avec Claude."; }
        else out.textContent = (e && e.text) || "Le coaching n'a pas pu répondre. Réessaie dans un moment, ou copie le rapport.";
      } finally { $("#coacher").disabled = false; }
    });
  }
  if (tts) {
    $("#ecouter").addEventListener("click", () => { const txt = $("#coach").textContent.replace(/^[-•]\s*/gm, ""); tts.speak(txt.slice(0, 2000)).catch(() => {}); });
  }
  if (dict) {
    const b = $("#dicte"); b.hidden = false;
    let actif = false, base = "";
    dict.onFinal(({ text }) => { base = (base ? base + " " : "") + text; $("#texte").value = base; });
    dict.onPartial(({ text }) => { $("#texte").value = (base ? base + " " : "") + text; });
    dict.onState(({ state }) => { actif = state === "listening"; b.textContent = actif ? "Arrêter la dictée" : "Dicter"; });
    b.addEventListener("click", () => {
      if (actif) { dict.stop().catch(() => {}); return; }
      base = $("#texte").value.trim();
      dict.start().catch((e) => { if (e && e.code === "not_granted") b.hidden = true; });
    });
  }
  const uid = user ? await user.id() : null;
  if (db && uid) {
    col = db.collection("data/users/" + uid);
    $("#histoEtat").textContent = "Chargement de ton historique…";
    const timer = setTimeout(() => { $("#histoEtat").textContent = "Historique pas encore joignable : tes nouvelles analyses s'enregistreront dès que possible."; }, 10000);
    col.onSnapshot((snap) => {
      const histo = [];
      for (const d of snap.docs) {
        const v = d.data();
        if (v.kind === "profil") {
          if (v.refHz && v.refHz !== etat.refHz) { etat.refHz = v.refHz; $("#refHz").value = v.refHz; }
          etat.refArt = v.refArt || null;
        } else if (v.kind === "analyse") histo.push(v);
      }
      etat.histo = histo;
      rendreHisto();
      if (!snap.metadata || !snap.metadata.fromCache) { clearTimeout(timer); $("#histoEtat").textContent = "Enregistré dans ton compte, visible seulement par toi."; }
    }, () => { clearTimeout(timer); $("#histoEtat").textContent = "Historique indisponible pour l'instant."; });
  }
})();

// ---------- Démarrage ----------
const sauve = lsLire();
if (sauve.refHz) { etat.refHz = sauve.refHz; $("#refHz").value = sauve.refHz; }
if (sauve.refArt) etat.refArt = sauve.refArt;
if (Array.isArray(sauve.histo)) etat.histo = sauve.histo;
rendreHisto();
if (!micOk) $("#dropHint").textContent = "Enregistre un mémo vocal (Dictaphone, Audacity…), puis importe-le ou glisse-le ici.";
}
