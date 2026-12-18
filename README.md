# Opération Mica

Quatre jeux d’arcade pour quatre salles. Sacha traverse le royaume des Champignons-Cloches pour libérer Mica, retenu par la princesse Élyre. Les personnages et les décors ont été créés pour cette aventure.

## Jouer

Ouvrir `index.html` dans Chromium ou un navigateur de bureau récent. Tous les fichiers du dossier doivent rester ensemble. Le jeu fonctionne depuis le disque, sans téléchargement, Wi-Fi, serveur ni installation JavaScript. Le son (bruitages et petites musiques, tous synthétisés par le navigateur) est activé : le bouton en haut à droite passe de « Son + musique » à « Bruitages seuls » puis « Son coupé », et le choix est retenu sur le poste. Les navigateurs ne jouent le son qu’après un premier appui sur une touche ; `kiosque.sh` lève cette limite.

## Une borne par jeu, qui tourne en boucle

La page d’accueil présente les quatre jeux. Une fois un jeu choisi, le poste reste sur ce jeu, comme une borne d’arcade :

1. **Écran titre** animé du jeu : « Espace pour jouer » (bouton A sur la manette).
2. **Niveaux** : 2 pour le circuit, 3 pour la ville et pour le duel, 1 seul pour le château, déjà assez long. Une partie complète dure environ 3 minutes pour un enfant qui découvre (mesure automatique : `npm run durees -- debutant` dans `tests`, entre 2 min 15 et 2 min 40 pour un joueur simulé qui connaît déjà les lieux). Entre deux niveaux, un écran « Niveau 2 » s’affiche quelques secondes.
3. **Défaite** : « Continuer ? » relance le même niveau ; sans réponse au bout de 10 secondes, retour à l’écran titre.
4. **Victoire** : le texte de l’histoire reste affiché, puis retour seul à l’écran titre après 14 secondes (ou « Joueur suivant »).

Pour revenir au choix des quatre jeux, cliquer sur le petit bouton **← Jeux**, en haut à gauche de l’écran titre (volontairement discret, pour les adultes).

## Comment les jeux se lisent

Chaque partie commence par un compte à rebours « 3, 2, 1, partez ! » qui rappelle l’objectif. Les touches utiles sont rappelées sous l’écran et apparaissent dans le jeu, au moment où elles servent (« ↓ Protège-toi ! », « Espace Éclaire-la ! », « Espace Prendre la batterie »…), puis s’effacent une fois le geste compris. Chaque événement important a son image, son texte court et son son : un coup reçu fige l’action un instant, fait reculer le personnage, affiche « AÏE ! » et retire un cœur ou des points de vie visibles ; une réussite affiche « PARÉ ! », « POF ! », « CLÉ TROUVÉE ! » ou « MISSION RÉUSSIE ! ».

| Salle | Épreuve | But de l’équipe | Indice animateur |
| --- | --- | --- | --- |
| 1 | Circuit des comètes | Niveau 1 : rejoindre la grille à pied, puis franchir l’arrivée en kart. Niveau 2 : course plus longue et plus rapide au coucher du soleil | Saute sur les monstres pour les écraser : les toucher de côté retire un cœur (sans cœur, on repart du drapeau). Près du conduit vert, ↓ ouvre une salle secrète. En kart, attrape les étoiles, évite bananes et bombes. Espace déclenche le turbo, L (X sur Xbox, carré sur PlayStation) lance une carapace. |
| 2 | Château des ombres | Trouver la clé et ouvrir la porte violette dans un labyrinthe en vue subjective | Au départ, suivre le mur gauche. Après la clé, la sortie est au coin supérieur droit du plan ; raccourci : le tuyau vert au fond du cul-de-sac en bas, à droite de la clé, fait ressortir juste au pied du couloir de la porte. Quand le viseur devient jaune sur une ombre, appuyer sur Espace. Une ombre qui touche retire un cœur ; sans cœur, retour à l’entrée. |
| 3 | Le bourg des lucioles | Une mission par niveau : trouver 3 batteries (atelier, marché, quai) pour la tour radio ; livrer 3 colis en kart (quai, poste, tour) ; reproduire 3 signaux de 4, 5 puis 6 flèches | Suivre les flèches jaunes. La bulle au-dessus de chaque lieu dit ce que fait Espace. Au poste, regarder les flèches s’allumer puis les refaire. |
| 4 | Duel contre la princesse | Niveau 1 : une manche contre une Élyre plus lente. Niveaux 2 et 3 : deux manches, Élyre de plus en plus rapide (aura rouge au niveau 3). Mica est libéré à la fin du niveau 3 | Quand le « ! » rouge apparaît, maintenir ↓. Quand la princesse a des étoiles autour de la tête, frapper avec Espace. |

Clavier avec flèches et Espace, ou manette à disposition standard avec croix ou stick gauche, bouton principal A / Croix et Start pour la pause. Sur la manette, appuyer sur un bouton pour que le navigateur la détecte. Le bouton principal lance les parties depuis l’écran titre et répond à « Continuer ? ». Un clavier ou une souris reste utile à l’animateur.

## Préparer les quatre postes

À la maison ou en salle, tester d’abord le parcours entier depuis le lanceur. Sur place, copier le dossier sur chaque Raspberry Pi et utiliser un poste par salle. Pour choisir le matériel, privilégier les Pi 4 ou 5 disponibles avec Raspberry Pi OS Desktop et Chromium. Chaque poste a besoin d’un écran et d’un clavier ou d’une manette. [Guide officiel du mode kiosque Raspberry Pi](https://www.raspberrypi.com/tutorials/how-to-use-a-raspberry-pi-in-kiosk-mode/)

Dans un terminal ouvert depuis le dossier copié sur chaque Pi, exécuter la commande correspondant à la salle.

```bash
bash kiosque.sh 1
bash kiosque.sh 2
bash kiosque.sh 3
bash kiosque.sh 4
```

Utiliser une seule de ces lignes par poste. `Alt+F4` ferme normalement la fenêtre kiosque depuis le bureau Raspberry Pi. Si le script est indisponible, ouvrir le fichier local dans Chromium et ajouter `?salle=1`, `?salle=2`, `?salle=3` ou `?salle=4` après `index.html`, puis activer le plein écran. Les postes fonctionnent indépendamment et n’ont aucun état à synchroniser.

Avant l’événement, essayer sur chaque poste le plein écran, la manette réelle, l’entrée et la sortie d’une partie, la reprise après une pause et le lancement Wi-Fi coupé. Faire au moins une répétition chronométrée sur le matériel prévu.

## Animer une séance de 70 minutes

Le déroulé suppose un groupe qui suit Sacha dans l’ordre des salles. Pour plusieurs groupes qui démarrent en parallèle, présenter les trois premières salles comme des pistes à rassembler dans l’ordre disponible, puis réserver l’arène pour la conclusion de chaque équipe. Ce scénario exige des créneaux décalés ou un poste final supplémentaire si les équipes doivent toutes terminer ensemble.

| Minute | Action |
| --- | --- |
| 00–08 | Raconter la disparition de Mica, expliquer les commandes et désigner un premier pilote. |
| 08–20 | Salle 1. Faire passer la manette après une course ou après 2 à 3 minutes. |
| 20–23 | Transmission de l’indice et déplacement. |
| 23–35 | Salle 2. Confier le plan et les directions aux enfants qui observent. |
| 35–38 | Transmission de l’indice et déplacement. |
| 38–50 | Salle 3. Faire tourner les rôles entre les missions. |
| 50–53 | Transmission du laissez-passer et déplacement. |
| 53–65 | Salle 4. Changer de pilote entre les essais. |
| 65–70 | Conclure avec le retour de Mica et faire raconter à chaque enfant un moment de l’aventure. |

Une partie complète dure environ 3 minutes (davantage au château) : faire passer la manette à chaque retour à l’écran titre.

Chaque salle dispose d’un bouton **Animateur** pour activer le **mode découverte**, revenir à l’écran titre ou valider le niveau en cours. Le mode découverte s’applique à la prochaine partie. Pour débloquer un enfant, donner l’indice à l’oral, le laisser essayer une fois, puis utiliser **Valider le niveau** si besoin. Le mode découverte reste actif jusqu’à ce que l’animateur le décoche.

Les indices de victoire affichés à l’écran servent de transition. L’animateur peut les faire lire à voix haute avant le déplacement.

## Tests (facultatif, pour modifier le jeu)

Le dossier `tests/` contient des vérifications automatiques. Elles ne servent pas à jouer et demandent Node.js.

```bash
cd tests
npm install            # une seule fois, installe Playwright
npm test               # règles de chaque jeu, sans navigateur (quelques secondes)
node e2e/arena.mjs     # captures d’écran d’un duel dans tests/out/arena
```

Les scripts `tests/e2e/*.mjs` ouvrent le vrai jeu dans Chromium avec `?test` dans l’adresse, ce qui expose l’état interne dans `window.mica`.
