![Version](https://img.shields.io/badge/version-3.0-blue?style=for-the-badge)
![License](https://img.shields.io/badge/license-MIT-green?style=for-the-badge)
![Build](https://img.shields.io/badge/build-passing-brightgreen?style=for-the-badge)

# DFWS Chess

**Échecs nouvelle génération avec IA compétitive** ♟️

DFWS Chess est un jeu d'échecs premium avec thème clair/sombre, développé avec HTML, CSS et JavaScript. Vous pouvez jouer contre une IA avec différents niveaux de difficulté ou contre un autre humain (en alternant les tours sur le même écran). Le jeu inclut un panneau de statistiques, un historique des mouvements et des minuteries pour les deux joueurs.

## Aperçu

![Menu principal](assets/Mode-selection.jpeg)
*Menu principal du jeu DFWS Chess*

![Échiquier](assets/board.jpeg)
*Échiquier avec interface moderne et animations fluides*

![Choix IA](assets/AI-choice.jpeg)
*Sélection du niveau de l'IA*

![Plateau d'analyse](assets/Analisis-board.jpeg)
*Échiquier en mode analyse*

![Options](assets/Options.jpeg)
*Menu des options*

![Temps](assets/Time.jpeg)
*Affichage des minuteries*

![Menu Fin de partie](assets/Win-lose-menu.jpeg)
*Menu affiché en fin de partie*

## Fonctionnalités

- **Thèmes clair et sombre** : Basculez entre une interface élégante sombre ou claire
- **Interface moderne et réactive** : Animations fluides et retours visuels
- **Modes de jeu** :
    - Jouer contre une IA avec des niveaux de difficulté ajustables
    - Jouer contre un autre humain sur le même appareil
    - **Multijoueur en ligne P2P** : partie directe entre deux navigateurs, sans serveur (lien d'invitation + code de réponse, horloge synchronisée, chat, nulle, abandon, revanche)
    - Mode IA vs IA pour observer des parties simulées
    - Mode Puzzles pour résoudre des défis d'échecs
    - Échiquier d'analyse pour expérimenter des positions
- **Statistiques en temps réel** : Captures, mouvements et minuteries
- **Historique des coups** : Consultez tous les mouvements joués
- **Retours visuels améliorés** : Mise en surbrillance des mouvements possibles
- **Sons immersifs** : Effets sonores pour les actions du jeu
- **Notifications** : Système de toasts pour les événements importants
- **Support multilingue** : Interface en français
- **Puzzles d'échecs** : Résolvez des puzzles pour améliorer vos compétences
- **Mode d'apprentissage** : Apprenez les bases et stratégies avancées des échecs
- **Analyse en direct** : Obtenez des suggestions et des scores en temps réel dans le mode d'analyse
- **Graphique de précision** : Visualisez la précision des coups joués

## 🚀 Technologies Utilisées
- **Moteur d'échecs**: Stockfish 15 (WASM)
- **IA Adaptive**: Algorithmes Monte Carlo Tree Search optimisés
- **Frontend**: Web Components + Canvas 2D/WebGL
- **Performance**: Web Workers pour le calcul parallèle
- **Analytique**: TensorFlow.js pour l'analyse des parties

## Comment jouer

1. Ouvrez le fichier `index.html` dans votre navigateur
2. Sélectionnez votre mode dans le menu principal
3. Pour le mode IA, choisissez le niveau de difficulté
4. Jouez en cliquant sur les pièces
5. Suivez les statistiques en temps réel
6. Basculez entre les thèmes via le bouton dédié
7. La partie se termine par mat ou minuterie expirée

## 🌐 Multijoueur en ligne (P2P, sans serveur)

Le mode **Multijoueur en ligne** connecte directement deux navigateurs via WebRTC. Aucun compte ni serveur de jeu n'est nécessaire : seule une signalisation manuelle par lien et code est échangée entre les joueurs.

1. Dans le menu, choisissez **En ligne**, indiquez votre pseudo, la couleur de l'hôte et la cadence.
2. **Hôte** : cliquez sur *Créer une invitation* et envoyez le lien affiché (`…/#p2p=dfwc1…`) à votre adversaire.
3. **Invité** : ouvrez le lien (le lobby se remplit tout seul) ou collez-le dans *Rejoindre* puis cliquez sur *Générer ma réponse*. Renvoyez le code de réponse à l'hôte.
4. **Hôte** : collez la réponse et cliquez sur *Connecter*. La partie démarre automatiquement dès que le canal direct est ouvert.

En jeu :

- **Horloge** : basée sur des horodatages (précise même si l'onglet est ralenti), incrément appliqué au joueur qui déplace, dixièmes affichés sous 20 s. Chaque camp ne fait confiance qu'à ce qu'il a observé pour l'horloge adverse.
- **Chat**, proposition de **nulle**, **abandon** (avec confirmation), **revanche** (couleurs inversées) et **rotation manuelle** de l'échiquier via le bouton ↻.
- **Déconnexion** : la partie se met en pause et reprend si le canal revient ; si l'adversaire quitte, la victoire est attribuée au joueur restant.
- **Export PGN** et bouton *Menu principal* pour quitter la session en ligne.

Limites : la connexion utilise des serveurs STUN publics (Google/Cloudflare) pour découvrir les adresses. Elle fonctionne sur la plupart des réseaux domestiques, mais **ne traverse pas les NAT symétriques stricts** (aucun serveur TURN n'est fourni). Dans ce cas, utilisez deux réseaux différents ou un partage de connexion. WebRTC requiert un contexte sécurisé (`https://` ou `localhost`).

Les helpers purs (codec de signalisation, horloge en ligne, validation des messages) vivent dans `p2p-core.js` et sont couverts par des tests Node.

## 🎨 Interface (thème chess.com)

La feuille `chesscom.css` (chargée après `styles.css`) applique une palette olive/sombre inspirée de chess.com : barre latérale de navigation sur desktop, plateau `#ebecd0`/`#739552`, cartes joueurs et horloges contrastées, boutons verts, menu « Nouvelle partie » en carte sombre, et pour l’analyse une disposition « Bilan » (plateau à gauche, historique et contrôles à droite, précision/évaluation sous le plateau). Le thème clair (`body.light-theme`) reste disponible.

## ⏱️ Cadences et confort de jeu

- **Presets avec incrément** : 1+0, 1+1, 2+1, 3+0, 3+2, 5+3, 10+0, 10+5, 15+10, illimité et personnalisé (minutes + incrément). Les mêmes clés sont utilisées hors ligne et dans le lobby en ligne (`TIME_PRESETS` dans `p2p-core.js`).
- **Horloge hors ligne fiable** : basée sur des horodatages avec un rafraîchissement à 100 ms, dixièmes affichés sous 20 s, incrément appliqué au joueur qui déplace.
- **Alerte des dernières secondes** : un son `tenseconds.mp3` est joué une fois par camp quand il passe sous 10 s ; le temps passe en rouge sous 20 s.
- **Préférences mémorisées** : cadence choisie, durée personnalisée, son, rotation auto, délai IA et style de pièces sont conservés dans le navigateur.
- **Avantage matériel** : barre et score `+n` mis à jour à chaque coup.

## 🔎 Analyse de partie (review.html)

- Import PGN ou récupération de parties Lichess / Chess.com, analyse Stockfish en deux passes.
- Précision par joueur (formule Lichess) et graphique de précision par coup.
- **Nouveau** : courbe d’évaluation (points de vue des Blancs, mat forcé inclus).
- **Nouveau** : récapitulatif cliquable des catégories de coups (Brillant, Meilleur, Imprécision, Gaffe…) par joueur — un clic saute au prochain coup de cette catégorie.
- Classification des coups, commentaires, flèches du meilleur coup et de la suite principale, menaces, filtres d’affichage et bonus de partie.

## 🧩 Puzzles (puzzles.html)

- 11 puzzles locaux vérifiés (mat en 1, mat en 2, fourchette, promotion, gain de pièce), avec filtres par thème, indices, explications et navigation clavier (← / →).
- Validation des coups par `chess.js` : un coup incorrect est refusé avec retour visuel et sonore, un coup juste déclenche la réponse scriptée de l’adversaire.
- Suivi de la série en cours, de la meilleure série et des puzzles résolus, conservé dans le navigateur.

Les tests Node couvrent le cœur P2P et la légalité de toutes les lignes de puzzles :

```bash
npm test
# ou
node --test scripts/p2p-core.test.mjs scripts/puzzles.test.mjs
```

## 📦 Prérequis
```bash
Node.js 18+
Navigateur moderne (Chrome 120+ / Firefox 115+)
```

## Installation

```bash
git clone https://github.com/dualsfwshield/chess-with-ai.git
cd chess-with-ai
```

## 🔧 Installation Avancée
```bash
git clone https://github.com/dualsfwshield/chess-with-ai.git
cd chess-with-ai
npm install
npm run build
npm start
```

## Structure du projet
```
├── index.html          # Interface principale
├── styles.css         # Styles et thèmes
├── scripts.js          # Logique du jeu (modules ES)
├── p2p.js              # Transport WebRTC (RTCDataChannel)
├── p2p-core.js         # Helpers P2P purs (codec, horloge, validation)
├── scripts/
│   ├── p2p-core.test.mjs  # Tests Node du cœur P2P
│   └── puzzles.test.mjs   # Validation des lignes de puzzles
├── puzzles.html        # Page Puzzles
├── puzzles.js          # Logique des puzzles (validation, score, indices)
├── puzzles-data.js     # Bibliothèque de puzzles (FEN + solutions UCI)
├── review.html / review.js  # Analyse de partie
├── learn.html / learn.js    # Mode d'apprentissage
├── assets/             # Ressources (images, etc.)
├── pieces/             # Images des pièces
├── sounds/             # Effets sonores
├── ai/                 # Cœur de l'IA
│   ├── engine.js       # Moteur Stockfish wrapper
│   └── mcts.js         # Algorithme de recherche
├── lib/                # Dépendances tierces
└── tests/              # Suite de tests Jest
```

## Diagramme de flux

```mermaid
flowchart TD
        A[Démarrage] --> B[Menu principal]
        B --> C{Sélection mode}
        C -->|IA| D[Mode IA]
        C -->|Humain| E[Mode 2 joueurs]
        C -->|IA vs IA| F[Mode IA vs IA]
        C -->|Puzzles| G[Mode Puzzles]
        C -->|Analyse| H[Échiquier d'Analyse]
        D & E & F & G & H --> I[Initialisation jeu]
        I --> J[Tour joueur]
        J --> K{Fin partie?}
        K -->|Non| J
        K -->|Oui| L[Fin]
```

## 🌟 Fonctions Avancées (Nouveau)
- **Benchmark IA**: 15k nœuds/sec en WebAssembly
- **Ouvertures**: Base de données de 10k ouvertures standard
- **API REST**: Endpoints pour intégration externe
- **PGN Support**: Import/Export de parties au format standard

## 🛠️ Contribuer
1. Forkez le dépôt
2. Créez une branche (`git checkout -b feature/amazing-feature`)
3. Commitez vos changements (`git commit -m 'Add amazing feature'`)
4. Pushez (`git push origin feature/amazing-feature`)
5. Ouvrez une Pull Request

## 📅 Roadmap
- [x] Moteur IA v1 (2023 Q4)
- [ ] Multiplayer en ligne (2024 Q1)
- [ ] App mobile React Native (2024 Q2)
- [ ] Module Python pour l'analyse (2024 Q3)

## 📜 License
Distribué sous licence MIT. Voir `LICENSE` pour plus d'informations.

## 📞 Support
Problème technique ? [Ouvrez un ticket](https://github.com/dualsfwshield/chess-with-ai/issues)

## Crédits
Développé par DFWS