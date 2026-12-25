# Coach voix

Une app web statique pour pratiquer l'affirmation de soi à l'oral. Tu dis une phrase, l'app analyse ta voix **dans le navigateur** et te donne un indice d'assurance sur 100 : fins de phrases (↘ / → / ↗), hauteur par rapport à ta voix posée, débit, pauses, volume du dernier mot et tics de langage.

Le son ne quitte jamais l'appareil. Il n'y a ni serveur à gérer ni étape de build : le site est déployé tel quel sur Netlify à partir de GitHub. Sans connexion, tout reste dans le navigateur. Avec un compte, les mesures et le texte des phrases sont synchronisés avec Supabase.

## Ce que fait l'app

- **Calibrer ma voix posée** : trois prises de parole (lecture d'un texte neutre, comptage lent de 1 à 20, parole spontanée), puis un test d'étendue vocale (sirène, note la plus grave, note la plus aiguë). La référence correspond à la médiane de ta voix en parlant, sans les 3 premières secondes de chaque prise (souvent tendues). L'étendue sert seulement de repère. La calibration est proposée au premier lancement, puis à nouveau après 30 jours, quand tu changes de micro, ou quand tes 10 dernières analyses s'écartent en moyenne de plus de 2 demi-tons de ta référence.
- **Routine du jour** (environ 10 minutes) : échauffement, échelle (la même phrase dite comme une question, plate, puis affirmée), cinq phrases du jour, un mini-scénario en quatre répliques, puis un bilan à copier dans Claude, court ou détaillé (chaque prise, ce qui a marché, ce qui n'a pas marché). Chaque prise est vérifiée avec ces critères :
  - la dernière fin d'énoncé descend ;
  - la hauteur reste à 1 demi-ton au plus au-dessus de ta voix posée ;
  - la vitesse reste sous 5,5 syllabes par seconde ;
  - la pause après la décision dure au moins 0,7 s ;
  - aucun tic.
- **Exercices** : la pratique libre, sans toucher à la routine ni à la série de jours. Dix ateliers (un seul point à la fois : fin de phrase, silence, vitesse, volume, relief…), neuf thèmes de conversation et trente scènes. Une série compte huit phrases, celles qui restent à réussir d'abord. Les scores vont dans l'historique ; les exercices réussis restent sur l'appareil.
- **Test avant l'oral** (page Aujourd'hui) : trois questions d'entrevue d'embauche ou d'oral, une réponse libre chacune. Le bilan donne un score, les points solides, le point à reprendre en premier (avec l'exercice conseillé) et l'écart avec le test précédent. Questions dans `data/tests.json` ; résultats gardés sur l'appareil (`coach-voix-tests-v1`, non synchronisés), jamais le son.
- **Sons** : petits sons synthétisés pour le retour sur tes réponses (fin de prise, réussi, à reprendre, bilan), rien pour les menus ni les clics, jamais pendant un enregistrement. Bouton haut-parleur dans la barre pour les couper.
- **Recommencer à zéro** (page Profil) : efface les données de l'appareil, du compte et des autres appareils connectés au même compte. Le compte, le nom et la photo restent. Pour supprimer les lignes au complet dans Supabase, lancer une fois `supabase/effacer.sql` ; sinon, l'app les vide et il n'en reste que la date.
- **Rapport PDF** : pour une séance, une prise du studio ou l'ensemble des progrès. Il est fabriqué dans le navigateur, rien n'est envoyé.
- **Studio** : tu enregistres au micro ou tu importes un mémo vocal (m4a, wav, mp3…), puis tu obtiens une explication en mots simples, le graphique de ta voix, tes priorités, l'historique et le bouton « Copier le rapport ».
- **Progrès** : un tableau de bord sur 7 jours, 30 jours ou tout (score moyen, évolution, critères maîtrisés, score par situation, jusqu'à trois conseils choisis selon les scores), puis un journal par jour qui réunit la routine, les exercices et le studio.

Les phrases du jour restent les mêmes toute la journée : elles sont tirées au sort à partir de la date. Les catégories changent d'un jour à l'autre. Dans chaque catégorie, le niveau monte quand tu réussis au moins 2 des 3 dernières phrases, dont la dernière. Il redescend après deux échecs de suite.

## Structure

```
index.html            structure de la page
css/style.css         style (clair et sombre)
js/theme.js           mode clair ou sombre (bouton de la barre)
js/analyse.js         moteur d'analyse (YIN, fins de phrases, débit, tics, indice) ; sans DOM
js/interprete.js      résultats en mots de tous les jours (écran et début des rapports) ; sans DOM
js/donnees.js         stockage local, file d'envoi, conversions vers les tables Supabase
js/commun.js          enregistrement au micro, décodage, widget de prise
js/pages.js           pages Aujourd'hui, Exercices, Studio, Progrès et Profil, et plein écran (routine, calibration, exercice)
js/intro.js           transitions avec la mascotte : arrivée, routine, calibration, bilan
js/graphique.js       graphique d'une prise (volume, hauteur, fins de phrases), pour le studio et la routine
js/echange.js         bulles de conversation et retour visuel d'une prise, partagés par la routine et les exercices
js/app.js             studio, historique, rapport ; intégration à Claude
js/calibration.js     calibration guidée (calculs purs + interface)
js/bilan.js           bilan détaillé : mesures de chaque prise et texte à copier (calculs purs)
js/routine.js         routine du jour et progression (calculs purs + interface)
js/exercices.js       page Exercices et séries de pratique libre
js/test-oral.js       test avant l'oral : questions, bilan et comparaison avec le test précédent (calculs purs + interface)
js/sons.js            sons de l'interface (Web Audio), bouton pour les couper
js/rapport.js         rapports PDF
js/tableau.js         page Progrès : tableau de bord et journal (calculs purs + interface)
js/config.js          URL et clé publique du projet Supabase
js/synchro.js         envoi et réception avec Supabase
js/compte.js          connexion, photo, nom et mot de passe
js/decor.js           bulles qui montent derrière les panneaux et réagissent à la souris ; un clic les éclate (images chargées depuis i.pinimg.com)
img/                  paysage, mascotte et icônes du site
img/mascotte/         poses de la mascotte selon le moment (écoute, réfléchit, réussi…) ; parle.webp = 4 images côte à côte
supabase/schema.sql   tables, règles RLS et droits
supabase/effacer.sql   facultatif : droit de supprimer ses propres lignes (« Recommencer à zéro »)
supabase/comptes.sql  table du profil affiché (nom et photo)
vendor/supabase.js    supabase-js 2.120.1, hébergé avec le site (licence MIT)
vendor/jspdf.umd.min.js  jsPDF 4.2.1, chargé au premier rapport PDF (licence MIT)
data/ateliers.json    ateliers de la page Exercices
data/phrases.json     banque de phrases
data/scenarios.json   scénarios en quatre répliques
fonts/                police M PLUS Rounded 1c (licence OFL), hébergée avec le site
tests/                tests Node et générateur de voix synthétiques
```

Données gardées dans le `localStorage` du navigateur :

| Clé | Contenu |
|---|---|
| `coach-voix-profil-v1` | voix posée : `refHz`, `p10Hz`, `p90Hz`, `refArt`, `date`, `prises`, étendue (`graveHz`, `aiguHz`, `etendueSt`, `positionPct`) |
| `coach-voix-calibrations-v1` | historique des calibrations |
| `coach-voix-routines-v1` | séances : date, étapes, indices, critères réussis ; pour les 30 dernières, le détail de chaque prise (`prises`), jamais le son |
| `coach-voix-v1` | historique des analyses du studio et des exercices |
| `coach-voix-exercices-v1` | meilleur score de chaque exercice (non synchronisé) |
| `coach-voix-envoi-v1` | changements qui attendent d'être envoyés à Supabase |
| `coach-voix-sync-v1` | compte lié à cet appareil et date de la dernière réception |
| `coach-voix-theme-v1` | mode choisi avec le bouton : `light` ou `dark` |

## Compte et synchronisation

- L'app écrit toujours d'abord dans le `localStorage`. Une fois connectée, elle envoie ce qui attend et reçoit le reste : à l'ouverture, après chaque prise, au retour sur l'onglet et au retour du réseau.
- À la première connexion, les données déjà présentes sont importées. Leurs identifiants viennent de leur date : pas de doublons.
- En cas de conflit, la version la plus récente gagne. Une séance faite sur deux appareils est fusionnée étape par étape.
- On se connecte avec une adresse et un mot de passe. « Mot de passe oublié » envoie un lien de connexion par courriel ; on choisit ensuite un nouveau mot de passe dans « Mon profil ».
- La photo est recadrée et réduite à 256 × 256 px dans le navigateur avant l'envoi.
- Jamais envoyés : le son et le nom des fichiers importés.
- Le détail des prises voyage dans la colonne `etapes` de la table `seances` (élément `_detail`) : mêmes règles d'accès, rien à changer dans Supabase.
- Les règles RLS limitent chaque compte à ses propres lignes. La clé de `js/config.js` est publique ; une clé `service_role` ou `sb_secret_…` ne doit jamais être dans ce dépôt.
- Hors ligne, l'app marche si la page est déjà ouverte.

Mise en place dans Supabase :

1. **SQL Editor** : coller `supabase/schema.sql`, puis **Run**. Faire pareil avec `supabase/comptes.sql`.
2. **Authentication > Users** : créer le compte.
3. Facultatif : dans **Authentication > Sign In / Providers**, désactiver « Allow new users to sign up ». L'app elle-même ne crée pas de compte : elle connecte seulement ceux qui existent.
4. **Authentication > URL Configuration** : mettre l'adresse Netlify dans **Site URL**, et l'ajouter aux **Redirect URLs** avec `http://localhost:8000/`.

Le courriel intégré de Supabase envoie 2 messages par heure au maximum, seulement aux membres de l'organisation. Un projet gratuit est mis en pause après une semaine sans activité : les données restent sur l'appareil et partent quand le projet est relancé.

Quand la page tourne dans Claude, `js/app.js` utilise aussi `window.claude` : synchronisation de l'historique, coaching, lecture à voix haute et dictée. Ailleurs, ce code ne fait rien.

## Lancer en local

Les fichiers JSON sont chargés avec `fetch`. Il faut donc un petit serveur : ouvrir `index.html` en double-cliquant ne suffit pas.

```sh
python -m http.server 8000
# ou
npx serve .
```

Ouvre ensuite <http://localhost:8000>.

## Tests

```sh
node tests/valider-donnees.js    # champs, longueurs, mots interdits dans les phrases et les scénarios
node tests/test-calibration.js   # référence à ±2 Hz sur des voix synthétiques, contrôles de qualité, sirène
node tests/test-routine.js       # choix du jour, niveaux, critères, bilan, progression
node tests/test-bilan.js         # bilan détaillé d'une séance factice, aucune valeur inventée (--voir pour le lire)
node tests/test-analyse.js       # détection des tics dans le texte
node tests/test-tableau.js       # tableau de bord et journal de la page Progrès
node tests/test-oral.js          # bilan du test avant l'oral, priorités, écart, ateliers conseillés
node tests/test-donnees.js       # import, fusion des séances, changement de compte
```

`tests/synth.js` génère des voix synthétiques à hauteur connue (signal harmonique avec enveloppe syllabique), une sirène et des notes tenues. Il peut aussi écrire des fichiers WAV pour tester l'import dans le navigateur.

## Ajouter des phrases

Ajoute une entrée dans `data/phrases.json` :

```json
{
  "id": "prix-exemple-15",
  "categorie": "prix",
  "niveau": 2,
  "contexte": "Ce que l'autre te dit.",
  "phrase": "La phrase modèle, 15 mots au maximum.",
  "version_faible": "Le contre-exemple : euh, je sais pas, peut-être… ?",
  "objectif": "Ce que la voix doit faire (fin qui descend sur…, pause après…)."
}
```

- `categorie` : `dire-non`, `limite`, `prix`, `assumer`, `opinion`, `demander`, `relation`, `premier-date` ou `recadrer`.
- `niveau` : 1 pour une phrase seule et courte, 2 pour une décision avec de la chaleur ou un plan, 3 pour une réponse sous pression.
- La phrase modèle ne contient ni « euh », ni « juste », ni « un peu », ni « je sais pas », ni « désolé », ni « mais », ni aucun tic que le moteur détecte. Ce n'est jamais une question.
- La version faible doit montrer l'erreur typique : surjustification, excuse, atténuateurs ou fin en question.

Pour un scénario, ajoute un objet dans `data/scenarios.json`. Il contient `id`, `titre`, `categorie`, `personnage`, `mise_en_situation` et quatre `repliques`, chacune avec `autre`, `reponse`, `objectif` et `piege`.

Lance ensuite `node tests/valider-donnees.js` avant de pousser.
