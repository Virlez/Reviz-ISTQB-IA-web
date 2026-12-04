# Réviz · ISTQB® CT-AI et CT-GenAI

Réviz propose deux parcours indépendants en français. Après avoir ouvert le site, sélectionne l’autre certification dans l’en-tête ou sur l’accueil.

| Parcours | Révision | Simulation Réviz |
| --- | --- | --- |
| CT-AI v2.0 | 7 chapitres, 14 fiches express, 270 questions | 40 questions sur 44 points, seuil à 29 |
| CT-GenAI v1.1 | 5 chapitres, 37 objectifs examinables et 80 questions corrigées originales | 40 questions sur 46 points, seuil à 30 |

Les deux simulations durent 60 minutes (75 avec la majoration de 25 %). La simulation GenAI reprend le barème et la répartition des [tables officielles ISTQB® v1.21, p. 30](https://istqb.org/wp-content/uploads/2026/11/ISTQB_Exam-Structure-Tables_v1.21.pdf#page=30) ; elle tire 40 questions parmi 80 en respectant le nombre de questions attendu pour chaque objectif. Il ne s’agit pas de l’examen officiel.

Chaque parcours garde sa progression, ses sessions et son historique dans le navigateur. Les anciens liens et la progression CT-AI sont conservés. Après une première visite en HTTPS, les contenus Réviz sont disponibles hors connexion. Les ressources officielles restent des liens externes.

**Sources et droits :** CT-AI est issu de la [version Android 1.6.0](https://github.com/Virlez/Reviz-ISTQB-IA/tree/v1.6.0), alignée sur le [syllabus CT-AI](https://istqb.org/certifications/certified-tester-ai-testing-ct-ai/). Les synthèses et exercices CT-GenAI sont des créations pédagogiques indépendantes adossées au [syllabus officiel CT-GenAI v1.1 en français](https://cftl.fr/wp-content/uploads/2026/06/CT-GenAI-Syllabus-v1.1-FR.pdf) (© ISTQB®, auteurs Abbas Ahmad, Gualtiero Bazzana, Alessandro Collino, Olivier Denoo et Bruno Legeard ; traduction © CFTL). Le [sujet d’exemple officiel A](https://istqb.org/?download_id=6309&sdm_process_download=1) et son [corrigé](https://istqb.org/?download_id=6301&sdm_process_download=1) sont consultables en anglais auprès de l’ISTQB®. Le [sujet d’exemple ASTQB / AT*SQA n° 1](https://astqb.org/assets/documents/ASTQB-GenAI_Sample-Questions.pdf) et son [corrigé](https://astqb.org/assets/documents/ASTQB-GenAI_Sample-Answers.pdf) complètent ces ressources. Aucun sujet externe n’est reproduit ni traduit dans l’application. Réviz n’est pas affilié à l’ISTQB®.

## Développement

Avec Node.js 24.

```sh
npm ci
npm start
```

Le serveur local ouvre le site à l’adresse `http://127.0.0.1:4173/Reviz-ISTQB-IA-web/`. L’application utilise des modules JavaScript natifs, du HTML et du CSS. Les données se trouvent dans `src/study-content.json` (CT-AI) et `src/study-content-genai.json` (CT-GenAI). Les packs et les liens profonds sont déclarés dans `src/assets/certifications.js`. Le moteur de quiz, la persistance et le rendu sont séparés dans `src/assets/`.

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
