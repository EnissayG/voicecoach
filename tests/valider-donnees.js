// Valide data/phrases.json, data/scenarios.json et data/ateliers.json.
// Lancer : node tests/valider-donnees.js
"use strict";
const fs = require("fs"), path = require("path");
const { analyserTexte } = require("../js/analyse.js");

const lireJson = (f) => JSON.parse(fs.readFileSync(path.join(__dirname, "..", "data", f), "utf8"));
const erreurs = [];
const err = (ou, m) => erreurs.push(`${ou} : ${m}`);

const CATEGORIES = ["dire-non", "limite", "prix", "assumer", "opinion", "demander", "relation", "premier-date", "recadrer"];
// Mots interdits dans une phrase modèle (en plus de tout tic détecté par le moteur).
const INTERDITS = [/\beuh+\b/i, /\bjuste\b/i, /\bun peu\b/i, /\bje sais pas\b/i, /\bdésolée?\b/i, /\bmais\b/i];
const nbMots = (s) => (s.match(/[\p{L}\p{N}][\p{L}\p{N}'’-]*/gu) || []).length;

// Règles communes à toute réplique modèle (phrase ou réponse de scénario).
function verifierModele(ou, txt) {
  if (typeof txt !== "string" || !txt.trim()) return err(ou, "texte vide");
  const n = nbMots(txt);
  if (n > 15) err(ou, `${n} mots (15 au maximum) : « ${txt} »`);
  for (const re of INTERDITS) if (re.test(txt)) err(ou, `mot interdit ${re} : « ${txt} »`);
  if (txt.includes("?")) err(ou, `une décision n'est jamais une question : « ${txt} »`);
  const tx = analyserTexte(txt);
  if (tx.total) err(ou, `tic ou atténuateur détecté par le moteur (${JSON.stringify(tx.marqueurs)}) : « ${txt} »`);
}

// ---------- Phrases ----------
const phrases = lireJson("phrases.json");
if (!Array.isArray(phrases)) err("phrases.json", "doit être un tableau");
if (phrases.length < 250) err("phrases.json", `${phrases.length} phrases (au moins 250)`);
const ids = new Set(), parCat = {}, parNiv = {};
for (const [i, p] of phrases.entries()) {
  const ou = `phrases[${i}] ${p.id || "?"}`;
  for (const ch of ["id", "categorie", "niveau", "contexte", "phrase", "version_faible", "objectif"])
    if (p[ch] === undefined || p[ch] === "") err(ou, `champ manquant : ${ch}`);
  const extra = Object.keys(p).filter((k) => !["id", "categorie", "niveau", "contexte", "phrase", "version_faible", "objectif"].includes(k));
  if (extra.length) err(ou, `champs inconnus : ${extra.join(", ")}`);
  if (!/^[a-z0-9-]+$/.test(p.id || "")) err(ou, "id : minuscules, chiffres et tirets seulement");
  if (ids.has(p.id)) err(ou, "id en double"); ids.add(p.id);
  if (!CATEGORIES.includes(p.categorie)) err(ou, `catégorie inconnue : ${p.categorie}`);
  if (![1, 2, 3].includes(p.niveau)) err(ou, `niveau invalide : ${p.niveau}`);
  verifierModele(ou + " phrase", p.phrase);
  // La version faible doit montrer l'erreur : un tic, un atténuateur, une excuse ou une fin en question.
  const f = analyserTexte(p.version_faible || "");
  if (!f.total && !/\?\s*$/.test(p.version_faible || "") && !/…\s*$/.test(p.version_faible || "")) err(ou, "la version faible ne montre aucune erreur typique");
  if (p.version_faible === p.phrase) err(ou, "version faible identique à la phrase");
  parCat[p.categorie] = (parCat[p.categorie] || 0) + 1;
  parNiv[p.categorie + ":" + p.niveau] = (parNiv[p.categorie + ":" + p.niveau] || 0) + 1;
}
for (const c of CATEGORIES) {
  const n = parCat[c] || 0;
  if (n < 25) err("phrases.json", `catégorie ${c} : ${n} phrases (au moins 25)`);
  for (const niv of [1, 2, 3]) if (!parNiv[c + ":" + niv]) err("phrases.json", `catégorie ${c} : aucune phrase de niveau ${niv}`);
}

// ---------- Scénarios ----------
const scenarios = lireJson("scenarios.json");
if (!Array.isArray(scenarios)) err("scenarios.json", "doit être un tableau");
if (scenarios.length < 30) err("scenarios.json", `${scenarios.length} scénarios (au moins 30)`);
const sids = new Set();
for (const [i, s] of scenarios.entries()) {
  const ou = `scenarios[${i}] ${s.id || "?"}`;
  for (const ch of ["id", "titre", "categorie", "personnage", "mise_en_situation", "repliques"]) if (!s[ch]) err(ou, `champ manquant : ${ch}`);
  if (!/^[a-z0-9-]+$/.test(s.id || "")) err(ou, "id : minuscules, chiffres et tirets seulement");
  if (sids.has(s.id)) err(ou, "id en double"); sids.add(s.id);
  if (!CATEGORIES.includes(s.categorie)) err(ou, `catégorie inconnue : ${s.categorie}`);
  if (!Array.isArray(s.repliques) || s.repliques.length !== 4) { err(ou, "4 répliques attendues"); continue; }
  s.repliques.forEach((r, k) => {
    const o = `${ou} réplique ${k + 1}`;
    for (const ch of ["autre", "reponse", "objectif", "piege"]) if (!r[ch]) err(o, `champ manquant : ${ch}`);
    verifierModele(o + " réponse", r.reponse);
  });
}

// ---------- Ateliers ----------
const ateliers = lireJson("ateliers.json");
for (const a of ateliers) {
  for (const ch of ["id", "titre", "resume", "cible", "consigne", "items"]) if (!a[ch]) err(`atelier ${a.id}`, `champ manquant : ${ch}`);
  if (!["fin", "pause", "debit", "volume", "vie"].includes(a.cible)) err(`atelier ${a.id}`, `cible inconnue : ${a.cible}`);
  if (new Set(a.items).size !== a.items.length || a.items.length < 10) err(`atelier ${a.id}`, "au moins 10 phrases, sans doublon");
  for (const t of a.items) {
    if (t.includes("?") || analyserTexte(t).total) err(`atelier ${a.id}`, `question ou mot de trop : « ${t} »`);
    if (a.cible === "pause" && !/[.!]\s+\S/.test(t)) err(`atelier ${a.id}`, `il faut deux phrases : « ${t} »`);
  }
}

console.log(`ateliers.json : ${ateliers.length} ateliers, ${ateliers.reduce((s, a) => s + a.items.length, 0)} phrases`);
console.log(`phrases.json : ${phrases.length} phrases — ` + CATEGORIES.map((c) => `${c} ${parCat[c] || 0}`).join(", "));
console.log(`scenarios.json : ${scenarios.length} scénarios, ${scenarios.reduce((s, x) => s + (x.repliques || []).length, 0)} répliques`);
if (erreurs.length) { console.log(`\n${erreurs.length} erreur(s) :\n- ` + erreurs.join("\n- ")); process.exit(1); }
console.log("Données valides.");
