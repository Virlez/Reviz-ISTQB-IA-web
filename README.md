# Réviz · ISTQB® CT-AI v2.0

Réviz aide à préparer la certification ISTQB® Test d’IA avec sept chapitres, quatorze fiches express et 270 questions en français. Le quiz permet de travailler par chapitre, série et barème. L’examen blanc suit la répartition officielle de 40 questions sur 44 points et propose un temps de 60 ou 75 minutes. Les questions qui demandent un calcul ouvrent une calculatrice à la demande.

La progression, les sessions et l’historique sont enregistrés dans le navigateur. Après une première visite en HTTPS, le site peut s’ouvrir hors connexion. La progression dépend du navigateur et de son espace de stockage.

Le contenu de révision provient de la version Android 1.6.0. Réviz est un support indépendant. [Sources de la version Android](https://github.com/Virlez/Reviz-ISTQB-IA/tree/v1.6.0) · [Syllabus ISTQB®](https://istqb.org/certifications/certified-tester-ai-testing-ct-ai/)

## Développement

Avec Node.js 24.

```sh
npm ci
npm start
```

Le serveur local ouvre le site à l’adresse `http://127.0.0.1:4173/Reviz-ISTQB-IA-web/`. L’application utilise des modules JavaScript natifs, du HTML et du CSS. Les données se trouvent dans `src/study-content.json`. Le moteur de quiz, la persistance et le rendu sont séparés dans `src/assets/`.

`npm run build` produit `dist/`, qui contient le site, ses ressources et le service worker. Toutes les adresses de ressources sont relatives pour fonctionner au sous-chemin d’un dépôt GitHub Pages.

## Vérification

```sh
npm test
npm run test:mutation
npx playwright install chromium
npm run test:e2e
```

| Niveau | Comportements vérifiés |
| --- | --- |
| Composants | La calculatrice respecte les priorités, la notation française et les erreurs de saisie. Le tirage respecte le barème et la correction exige toutes les réponses attendues. |
| Données et intégration | La banque couvre les objectifs du syllabus. Les réponses partielles, les échéances et les chapitres lus survivent à la reprise. Un instantané invalide est isolé. |
| Système | Les scénarios Android ont été adaptés à Playwright sur Chromium en bureau et en vue mobile. Ils couvrent les fiches, le quiz, l’examen à 60 ou 75 minutes, la reprise, l’expiration et le fonctionnement hors connexion au sous-chemin de Pages. Les tests d’affichage vérifient aussi les tablettes en portrait et en paysage, les téléphones de 320 pixels de large, la calculatrice en paysage et le texte à 200 %. |
| Mutation | Dix changements ciblés sont injectés dans une copie temporaire. Chaque changement doit déclencher l’échec du test attendu. |

## Accessibilité

Le bouton **Mode sombre** permet de choisir le thème. Réviz suit le réglage de l’appareil au premier lancement et mémorise ensuite le choix dans le navigateur.

Les vérifications portent sur les contrastes du texte et des commandes, les états lisibles sans la couleur, le focus au clavier, le lien d’évitement et les dialogues. Playwright mesure les contrastes de la palette et axe vérifie les principaux écrans dans les deux thèmes. Les contrôles automatisés couvrent une partie des critères. Un audit RGAA complet comprend aussi des vérifications manuelles avec des technologies d’assistance. [Critères et tests RGAA](https://accessibilite.numerique.gouv.fr/methode/criteres-et-tests/)

## Publication sur GitHub Pages

Dans **Settings → Pages**, la source doit être **GitHub Actions**. Chaque mise à jour de `main`, notamment après fusion d’une PR, lance les vérifications et publie automatiquement `dist/` si elles réussissent. Si `main` a avancé pendant les tests, le workflow ignore l’ancien build.

Pour relancer une publication, sélectionne **Actions → Vérification Web et GitHub Pages → Run workflow** sur `main`, puis coche **Publier le site sur GitHub Pages**.

[Paramètres GitHub Pages du dépôt](https://github.com/Virlez/Reviz-ISTQB-IA-web/settings/pages)
