# Tests de PartyHub

Aucun test ne touche la vraie base Firebase : les tests de logique tournent dans Node sans réseau,
et les tests navigateur remplacent `firebase.js` par une **fausse base en mémoire**
(`browser/fake-firebase.js`).

Il faut seulement **Node 22 ou plus** (et Google Chrome pour les tests navigateur). Rien à installer.

## 1. Tests de logique (rapides, ~10 s)

```bash
node tests/run.mjs            # tous les fichiers de tests/logic/
node tests/run.mjs pyramide   # seulement ceux dont le nom contient « pyramide »
```

Chaque fichier `tests/logic/*.test.mjs` teste les règles pures d'un jeu (`*-logic.js`), le
catalogue de punitions ou le bilan de soirée. Un fichier échoue s'il plante ou affiche « ❌ ».

## 2. Tests navigateur (parties complètes, quelques minutes)

```bash
node tests/browser/run.mjs              # toutes les pages, sans réseau
node tests/browser/run.mjs roulette     # une seule
node tests/browser/run.mjs --deezer     # + les tests du Blind test avec le vrai Deezer
```

Chaque page de `tests/browser/pages/` ouvre plusieurs « téléphones » (iframes) et parfois la TV,
joue une partie et écrit son déroulé ; elle finit par une ligne `FIN` (ou `ÉCHEC : …`).
Chrome est cherché aux emplacements habituels, sinon indiquer son chemin dans `CHROME_PATH`.

Pour regarder une page à la main :

```bash
node tests/browser/serve.mjs     # puis ouvrir http://localhost:8766/__t-ml.html
```

Pour le design, `__t-apercu.html` affiche un écran seul avec une room de 4 joueurs (fausse base) :
`?vue=lobby` (hôte), `?vue=lobby-invite`, `?vue=accueil` ou le chemin d'un jeu
(`?vue=games/most-likely/most-likely.html`, `&tv=1` pour sa vue TV) ; `&w=390` le met à la
largeur d'un téléphone. Ce n'est pas un test (pas de ligne `FIN`).

## 3. Santé du Blind test sur le vrai Deezer

```bash
node tests/deezer/sante-blind-test.mjs 10
```

Pour chaque thème : nombre de réponses différentes et nombre d'extraits jouables sur 10 tirés au
hasard. Le script reste sous la limite de Deezer (~50 requêtes / 5 s).

## Ajouter un test

- Logique : créer `tests/logic/<nom>.test.mjs` qui importe le module via
  `const ROOT = new URL("../../", import.meta.url).href;` et affiche « ✅ » / « ❌ ».
- Navigateur : créer `tests/browser/pages/t-<nom>.html` (voir les pages existantes : fausse base
  dans `window.__fakeStore`, iframes vers `/games/...`, ligne `FIN` à la fin) puis l'ajouter à la
  liste `PAGES` de `tests/browser/run.mjs`.
