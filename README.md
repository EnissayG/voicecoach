# Coach voix

Une app web statique pour pratiquer l'affirmation de soi à l'oral. Tu dis une phrase, l'app analyse ta voix **dans le navigateur** et te donne un indice d'assurance sur 100 : fins de phrases (↘ / → / ↗), hauteur par rapport à ta voix posée, débit, pauses, volume du dernier mot et tics de langage.

Le son ne quitte jamais l'appareil. Il n'y a ni backend, ni clé d'API, ni appel externe (les polices sont hébergées avec le site), ni étape de build : le site est déployé tel quel sur Netlify à partir de GitHub.

## Ce que fait l'app

- **Calibrer ma voix posée** : trois prises de parole (lecture d'un texte neutre, comptage lent de 1 à 20, parole spontanée), puis un test d'étendue vocale (sirène, note la plus grave, note la plus aiguë). La référence correspond à la médiane de ta voix en parlant, sans les 3 premières secondes de chaque prise (souvent tendues). L'étendue sert seulement de repère. La calibration est proposée au premier lancement, puis à nouveau après 30 jours, quand tu changes de micro, ou quand tes 10 dernières analyses s'écartent en moyenne de plus de 2 demi-tons de ta référence.
- **Routine du jour** (environ 10 minutes) : échauffement, échelle (la même phrase dite comme une question, plate, puis affirmée), cinq phrases du jour, un mini-scénario en quatre répliques, puis un bilan à copier dans Claude. Chaque prise est vérifiée avec ces critères :
  - la dernière fin d'énoncé descend ;
  - la hauteur reste à 1 demi-ton au plus au-dessus de ta voix posée ;
  - la vitesse reste sous 5,5 syllabes par seconde ;
  - la pause après la décision dure au moins 0,7 s ;
  - aucun tic.
- **Studio** : tu enregistres au micro ou tu importes un mémo vocal (m4a, wav, mp3…), puis tu obtiens le graphique de ta voix, tes priorités, l'historique et le bouton « Copier le rapport ».
- **Progression** : ta série de jours consécutifs, ton indice moyen par séance (sur les 14 dernières) et ton taux de fins ↘ par catégorie.

Les phrases du jour restent les mêmes toute la journée : elles sont tirées au sort à partir de la date. Les catégories changent d'un jour à l'autre. Dans chaque catégorie, le niveau monte quand tu réussis au moins 2 des 3 dernières phrases, dont la dernière. Il redescend après deux échecs de suite.

## Structure

```
index.html            structure de la page
css/style.css         style (clair et sombre)
js/analyse.js         moteur d'analyse (YIN, fins de phrases, débit, tics, indice) ; sans DOM
js/commun.js          stockage, profil de voix, enregistrement au micro, widget de prise
js/app.js             studio, graphique, historique, rapport ; intégration à Claude
js/calibration.js     calibration guidée (calculs purs + interface)
js/routine.js         routine du jour et progression (calculs purs + interface)
data/phrases.json     banque de phrases
data/scenarios.json   scénarios en quatre répliques
fonts/                polices Inter et Space Grotesk (licence OFL), hébergées avec le site
tests/                tests Node et générateur de voix synthétiques
```

Données gardées dans le `localStorage` du navigateur :

| Clé | Contenu |
|---|---|
| `coach-voix-profil-v1` | voix posée : `refHz`, `p10Hz`, `p90Hz`, `refArt`, `date`, `prises`, étendue (`graveHz`, `aiguHz`, `etendueSt`, `positionPct`) |
| `coach-voix-calibrations-v1` | historique des calibrations |
| `coach-voix-routines-v1` | séances : date, étapes, indices, critères réussis |
| `coach-voix-v1` | historique des analyses du studio |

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
