// --- bot-presets.js ---
// 15 handcrafted Chess.com-caliber bots (250 → 3200 Elo) with distinct
// personalities, opening books, full 132-point DNA profiles, custom SVG portraits,
// and contextual French dialogue.

import {
    ANALYSIS_POINTS_CATALOG,
    MATE_PATTERN_LABELS,
    buildDefaultAnalysisPointsFromStyle,
    buildOpeningBookFromLines,
    eloToDifficultyLevel
} from './bot-engine.js';

export const BOT_TIERS = [
    { id: 'all', label: 'Tous' },
    { id: 'beginner', label: 'Débutant', color: '#81b64c' },
    { id: 'intermediate', label: 'Intermédiaire', color: '#5db4e6' },
    { id: 'advanced', label: 'Avancé', color: '#e58f2a' },
    { id: 'master', label: 'Maître', color: '#d64541' },
    { id: 'pro', label: 'Champions', color: '#f59e0b' },
    { id: 'special', label: 'Spéciaux', color: '#26c2a3' },
    { id: 'custom', label: 'Custom', color: '#9e7bdb' }
];

function makeAvatarSvg(bg1, bg2, initials, glyph = '♟', accent = '#ffffff') {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96">
<defs>
<linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
<stop offset="0%" stop-color="${bg1}"/>
<stop offset="100%" stop-color="${bg2}"/>
</linearGradient>
</defs>
<rect width="96" height="96" rx="48" fill="url(#g)"/>
<circle cx="48" cy="48" r="42" fill="none" stroke="rgba(255,255,255,0.22)" stroke-width="2"/>
<text x="48" y="34" text-anchor="middle" font-size="24" fill="${accent}" opacity="0.92">${glyph}</text>
<text x="48" y="68" text-anchor="middle" font-family="Inter,Arial,sans-serif" font-weight="800" font-size="24" fill="#ffffff" letter-spacing="1">${initials}</text>
</svg>`;
    return 'data:image/svg+xml;utf8,' + encodeURIComponent(svg);
}

const RAW_PRESET_BOTS = [
    {
        id: 'stockfish',
        displayName: 'Stockfish',
        tier: 'all',
        adaptive: true,
        rating: 1200,
        badge: 'Adaptatif',
        bio: 'Moteur Stockfish 19 pur réglable du niveau 1 (250 Elo) au niveau 10 (3190 Elo).',
        accentColor: '#81b64c',
        normalImage: makeAvatarSvg('#2f3c26', '#81b64c', 'SF', '⚙', '#e9f7d6'),
        evilImage: null,
        openingLines: [],
        topWhiteOpenings: [{ name: 'Variable', count: 1 }],
        topBlackOpenings: [{ name: 'Variable', count: 1 }],
        bookAdherence: 0,
        style: null,
        dialogue: {
            start: ['Analyse initialisée. Bon match !'],
            playerWin: ['Bravo, excellente partie contre le moteur.'],
            botWin: ['Échec et mat. Essayez un niveau inférieur ou analysez vos coups !'],
            draw: ['Match nul parfait.']
        }
    },
    {
        id: 'martin',
        displayName: 'Martin',
        tier: 'beginner',
        rating: 250,
        badge: 'Sympa',
        bio: 'Adore jouer en famille, oublie souvent ses pièces et vous encourage à chaque coup !',
        accentColor: '#7cb342',
        normalImage: makeAvatarSvg('#4d7c3f', '#8bc34a', 'MA', '☺', '#f1f8e9'),
        openingLines: [
            '1. e4 e5 2. Nf3 Nc6 3. Bc4',
            '1. d4 d5 2. Nf3',
            '1. e4 d5 2. e5',
            '1. h4 e5 2. a4'
        ],
        topWhiteOpenings: [{ name: 'Partie ouverte', count: 4 }, { name: 'Italienne', count: 2 }],
        topBlackOpenings: [{ name: 'Partie ouverte', count: 5 }],
        bookAdherence: 0.45,
        style: {
            aggression: 0.25, captureRate: 0.20, checkRate: 0.05, tradeTendency: 0.40,
            castleEarlyRate: 0.25, queenEarlyRate: 0.15, earlyQueenSortieRate: 0.15, pawnPushRate: 0.42,
            blunderRate: 0.36, openingBlunderRate: 0.32, middlegameBlunderRate: 0.36, endgameBlunderRate: 0.40,
            missedMateInOneRate: 0.45,
            queenTradeAcceptance: 0.65, queenTradeInitiation: 0.18,
            simplifyWhenAhead: 0.35, avoidTradesWhenBehind: 0.25,
            bishopForKnightRate: 0.50, knightForBishopRate: 0.50,
            kingsideCastleRate: 0.35, queensideCastleRate: 0.05, noCastleRate: 0.60,
            kingZoneAttackRate: 0.18, sacrificeRate: 0.01, rookOpenFileRate: 0.18,
            knightOutpostRate: 0.12, endgameKingActivity: 0.25, pawnStormRate: 0.20,
            forwardMoveRatio: 0.52, kingsidePlayShare: 0.35, queensidePlayShare: 0.35, centerPlayShare: 0.30,
            preferredMatePattern: 'ladder',
            piecePreference: { p: 0.40, n: 0.14, b: 0.12, r: 0.12, q: 0.10, k: 0.12 },
            favoritePiece: 'Pion', label: 'Amical & distrait'
        },
        dialogue: {
            start: ['Salut ! Mes enfants m’ont appris les règles hier !', 'Bonne partie ! Amusons-nous bien !'],
            playerBlunder: ['Oh ! On fait tous des erreurs, ne t’inquiète pas.', 'Oups… j’ai vu une case libre ?'],
            botBlunder: ['Aïe, j’ai encore laissé mon Cavalier tout seul !', 'Oups… tu vas la prendre, hein ?'],
            queenTrade: ['Adieu les Dames ! Comme ça c’est plus calme.'],
            check: ['Échec ! Enfin je crois !'],
            castle: ['Mon Roi est à l’abri maintenant… j’espère !'],
            playerWin: ['Bravo champion ! Quelle belle partie !', 'Tu m’as bien eu ! Je m’entraîne pour la revanche.'],
            botWin: ['Wouhou ! J’ai gagné une partie !', 'Oh génial, mon premier mat de la semaine !'],
            draw: ['Match nul ! On partage le trophée !']
        }
    },
    {
        id: 'elani',
        displayName: 'Elani',
        tier: 'beginner',
        rating: 400,
        badge: 'Pions',
        bio: 'Aime avancer ses pions en masse et échanger rapidement dès qu’elle peut.',
        accentColor: '#66bb6a',
        normalImage: makeAvatarSvg('#2e7d32', '#66bb6a', 'EL', '♙', '#e8f5e9'),
        openingLines: [
            '1. e4 e5 2. d4 exd4 3. Qxd4',
            '1. d4 d5 2. c4 dxc4',
            '1. e4 c5 2. Nf3 d6'
        ],
        topWhiteOpenings: [{ name: 'Partie du Centre', count: 5 }, { name: 'Gambit Dame', count: 2 }],
        topBlackOpenings: [{ name: 'Sicilienne', count: 3 }],
        bookAdherence: 0.55,
        style: {
            aggression: 0.34, captureRate: 0.28, checkRate: 0.06, tradeTendency: 0.58,
            castleEarlyRate: 0.32, queenEarlyRate: 0.22, earlyQueenSortieRate: 0.22, pawnPushRate: 0.48,
            blunderRate: 0.27, openingBlunderRate: 0.24, middlegameBlunderRate: 0.27, endgameBlunderRate: 0.30,
            missedMateInOneRate: 0.38,
            queenTradeAcceptance: 0.72, queenTradeInitiation: 0.35,
            simplifyWhenAhead: 0.50, avoidTradesWhenBehind: 0.35,
            bishopForKnightRate: 0.52, knightForBishopRate: 0.48,
            kingsideCastleRate: 0.40, queensideCastleRate: 0.08, noCastleRate: 0.52,
            kingZoneAttackRate: 0.22, sacrificeRate: 0.01, rookOpenFileRate: 0.22,
            knightOutpostRate: 0.16, endgameKingActivity: 0.32, pawnStormRate: 0.38,
            forwardMoveRatio: 0.58, kingsidePlayShare: 0.38, queensidePlayShare: 0.32, centerPlayShare: 0.30,
            preferredMatePattern: 'queenKiss',
            piecePreference: { p: 0.44, n: 0.14, b: 0.12, r: 0.12, q: 0.10, k: 0.08 },
            favoritePiece: 'Pion', label: 'Pousseuse de pions'
        },
        dialogue: {
            start: ['Prêt ? J’adore pousser mes petits pions !'],
            playerBlunder: ['Merci pour le cadeau !'],
            botBlunder: ['Oh non, je n’avais pas vu cette prise !'],
            queenTrade: ['Parfait, moins de pièces à surveiller !'],
            check: ['Attention à ton Roi !'],
            playerWin: ['Bien joué ! Mes pions n’ont pas suffi.'],
            botWin: ['Mes pions ont gagné la course !'],
            draw: ['On fait égalité, bien battu !']
        }
    },
    {
        id: 'aron',
        displayName: 'Aron',
        tier: 'beginner',
        rating: 700,
        badge: 'Direct',
        bio: 'Joue vite avec 1.e4, donne tous les échecs possibles et sort souvent sa Dame.',
        accentColor: '#26a69a',
        normalImage: makeAvatarSvg('#00695c', '#26a69a', 'AR', '⚡', '#e0f2f1'),
        openingLines: [
            '1. e4 e5 2. Nf3 Nc6 3. Bc4 Bc5 4. d3',
            '1. e4 e5 2. Bc4 Nc6 3. Qh5',
            '1. e4 c5 2. Qh5'
        ],
        topWhiteOpenings: [{ name: 'Italienne', count: 5 }, { name: 'Wayward Queen', count: 4 }],
        topBlackOpenings: [{ name: 'Partie ouverte', count: 4 }],
        bookAdherence: 0.65,
        style: {
            aggression: 0.56, captureRate: 0.30, checkRate: 0.16, tradeTendency: 0.44,
            castleEarlyRate: 0.42, queenEarlyRate: 0.48, earlyQueenSortieRate: 0.48, pawnPushRate: 0.34,
            blunderRate: 0.20, openingBlunderRate: 0.18, middlegameBlunderRate: 0.21, endgameBlunderRate: 0.22,
            missedMateInOneRate: 0.25,
            queenTradeAcceptance: 0.38, queenTradeInitiation: 0.22,
            simplifyWhenAhead: 0.48, avoidTradesWhenBehind: 0.55,
            bishopForKnightRate: 0.55, knightForBishopRate: 0.45,
            kingsideCastleRate: 0.50, queensideCastleRate: 0.10, noCastleRate: 0.40,
            kingZoneAttackRate: 0.44, sacrificeRate: 0.03, rookOpenFileRate: 0.28,
            knightOutpostRate: 0.22, endgameKingActivity: 0.38, pawnStormRate: 0.30,
            forwardMoveRatio: 0.64, kingsidePlayShare: 0.44, queensidePlayShare: 0.20, centerPlayShare: 0.36,
            preferredMatePattern: 'queenKiss',
            piecePreference: { p: 0.25, n: 0.16, b: 0.16, r: 0.12, q: 0.24, k: 0.07 },
            favoritePiece: 'Dame', label: 'Offensif impatient'
        },
        dialogue: {
            start: ['Si je vois un échec, je le joue !'],
            earlyQueen: ['Ma Dame part à l’aventure !'],
            check: ['Échec ! Encore un !'],
            playerBlunder: ['Boom ! J’ai vu ça direct !'],
            botBlunder: ['Mince, j’ai joué un peu trop vite…'],
            queenTrade: ['Pas fan de perdre ma Dame, mais allons-y.'],
            playerWin: ['Solide défense ! Je devrai être plus patient.'],
            botWin: ['Attaque éclair, échec et mat !'],
            draw: ['Bien défendu ! Match nul.']
        }
    },
    {
        id: 'emir',
        displayName: 'Emir',
        tier: 'intermediate',
        rating: 1000,
        badge: 'Classique',
        bio: 'Débutant sérieux qui roque tôt avec l’Italienne et le système de Londres.',
        accentColor: '#42a5f5',
        normalImage: makeAvatarSvg('#1565c0', '#42a5f5', 'EM', '♜', '#e3f2fd'),
        openingLines: [
            '1. e4 e5 2. Nf3 Nc6 3. Bc4 Bc5 4. O-O Nf6 5. d3 d6',
            '1. d4 d5 2. Bf4 Nf6 3. e3 e6 4. Nf3 Bd6 5. Bg3',
            '1. e4 e6 2. d4 d5 3. exd5 exd5'
        ],
        topWhiteOpenings: [{ name: 'Italienne', count: 5 }, { name: 'Système de Londres', count: 4 }],
        topBlackOpenings: [{ name: 'Française', count: 4 }],
        bookAdherence: 0.78,
        style: {
            aggression: 0.44, captureRate: 0.24, checkRate: 0.08, tradeTendency: 0.52,
            castleEarlyRate: 0.76, queenEarlyRate: 0.14, earlyQueenSortieRate: 0.14, pawnPushRate: 0.29,
            blunderRate: 0.14, openingBlunderRate: 0.10, middlegameBlunderRate: 0.15, endgameBlunderRate: 0.16,
            queenTradeAcceptance: 0.56, queenTradeInitiation: 0.30,
            simplifyWhenAhead: 0.62, avoidTradesWhenBehind: 0.52,
            bishopForKnightRate: 0.48, knightForBishopRate: 0.52,
            kingsideCastleRate: 0.76, queensideCastleRate: 0.06, noCastleRate: 0.18,
            kingZoneAttackRate: 0.30, sacrificeRate: 0.02, rookOpenFileRate: 0.42,
            knightOutpostRate: 0.32, endgameKingActivity: 0.48, pawnStormRate: 0.20,
            forwardMoveRatio: 0.54, kingsidePlayShare: 0.34, queensidePlayShare: 0.26, centerPlayShare: 0.40,
            preferredMatePattern: 'backRank',
            piecePreference: { p: 0.28, n: 0.20, b: 0.18, r: 0.16, q: 0.11, k: 0.07 },
            favoritePiece: 'Cavalier', label: 'Classique & ordonné'
        },
        dialogue: {
            start: ['Développement, centre, roque… respectons les bases !'],
            castle: ['Roi en sécurité, la partie commence vraiment.'],
            playerBlunder: ['Une pièce non défendue, c’est la base !'],
            botBlunder: ['Oups, je me suis concentré sur mon plan et j’ai oublié la tactique.'],
            queenTrade: ['Échange logique, direction la finale !'],
            playerWin: ['Félicitations, tu maîtrises mieux les tactiques !'],
            botWin: ['Les principes classiques ont payé !'],
            draw: ['Partie équilibrée de bout en bout.']
        }
    },
    {
        id: 'sven',
        displayName: 'Sven',
        tier: 'intermediate',
        rating: 1100,
        badge: 'Trades Dame',
        bio: 'Adore simplifier la position ! Accepte presque tous les échanges de Dame et vise la finale.',
        accentColor: '#5db4e6',
        normalImage: makeAvatarSvg('#2c5364', '#5db4e6', 'SV', '⇄', '#e1f5fe'),
        openingLines: [
            '1. d4 d5 2. Bf4 c5 3. e3 Nc6 4. c3 Nf6 5. Nf3',
            '1. e4 d5 2. exd5 Qxd5 3. Nc3 Qa5',
            '1. d4 d5 2. c4 e6 3. Nc3 Nf6 4. cxd5 exd5'
        ],
        topWhiteOpenings: [{ name: 'Système de Londres', count: 6 }, { name: 'Gambit Dame', count: 3 }],
        topBlackOpenings: [{ name: 'Scandinave', count: 5 }],
        bookAdherence: 0.85,
        style: {
            aggression: 0.36, captureRate: 0.27, checkRate: 0.06, tradeTendency: 0.78,
            castleEarlyRate: 0.78, queenEarlyRate: 0.16, earlyQueenSortieRate: 0.16, pawnPushRate: 0.27,
            blunderRate: 0.11, openingBlunderRate: 0.08, middlegameBlunderRate: 0.11, endgameBlunderRate: 0.12,
            queenTradeAcceptance: 0.92, queenTradeInitiation: 0.74,
            simplifyWhenAhead: 0.92, avoidTradesWhenBehind: 0.42,
            bishopForKnightRate: 0.55, knightForBishopRate: 0.45,
            kingsideCastleRate: 0.78, queensideCastleRate: 0.06, noCastleRate: 0.16,
            kingZoneAttackRate: 0.24, sacrificeRate: 0.01, rookOpenFileRate: 0.48,
            knightOutpostRate: 0.34, endgameKingActivity: 0.68, pawnStormRate: 0.14,
            forwardMoveRatio: 0.50, kingsidePlayShare: 0.28, queensidePlayShare: 0.30, centerPlayShare: 0.42,
            preferredMatePattern: 'rookMate',
            piecePreference: { p: 0.30, n: 0.18, b: 0.16, r: 0.20, q: 0.07, k: 0.09 },
            favoritePiece: 'Tour', label: 'Simplificateur solide'
        },
        dialogue: {
            start: ['Plus simple est la position, mieux je me porte !'],
            queenTrade: ['Ah oui, un bon échange de Dames comme je les aime !', 'Échange accepté ! Place à la technique.'],
            playerBlunder: ['Merci, ça va encore simplifier la suite.'],
            botBlunder: ['Mince, j’ai trop voulu échanger et j’ai raté ça.'],
            castle: ['Bien propre, bien solide.'],
            playerWin: ['Bravo, tu as gardé trop de complications pour moi.'],
            botWin: ['Une finale propre et maîtrisée !'],
            draw: ['La simplification parfaite mène souvent à la nulle.']
        }
    },
    {
        id: 'nelson',
        displayName: 'Nelson',
        tier: 'intermediate',
        rating: 1300,
        badge: 'Reine f7',
        bio: 'Sort sa Dame dès le 2e coup ! Refuse les échanges de Dame précoces et chasse f7.',
        accentColor: '#ef5350',
        normalImage: makeAvatarSvg('#7b1fa2', '#ef5350', 'NE', '♛', '#ffebee'),
        openingLines: [
            '1. e4 e5 2. Qh5 Nc6 3. Bc4 g6 4. Qf3 Nf6 5. Ne2',
            '1. e4 e5 2. Bc4 Bc5 3. Qh5 Qe7 4. Nf3',
            '1. e4 c5 2. Qh5 e6 3. Nf3'
        ],
        topWhiteOpenings: [{ name: 'Attaque du Berger', count: 7 }, { name: 'Wayward Queen', count: 5 }],
        topBlackOpenings: [{ name: 'Scandinave Dame', count: 4 }],
        bookAdherence: 0.90,
        style: {
            aggression: 0.84, captureRate: 0.31, checkRate: 0.19, tradeTendency: 0.28,
            castleEarlyRate: 0.45, queenEarlyRate: 0.92, earlyQueenSortieRate: 0.92, pawnPushRate: 0.28,
            blunderRate: 0.09, openingBlunderRate: 0.08, middlegameBlunderRate: 0.10, endgameBlunderRate: 0.11,
            queenTradeAcceptance: 0.12, queenTradeInitiation: 0.08,
            simplifyWhenAhead: 0.45, avoidTradesWhenBehind: 0.82,
            bishopForKnightRate: 0.62, knightForBishopRate: 0.38,
            kingsideCastleRate: 0.55, queensideCastleRate: 0.12, noCastleRate: 0.33,
            kingZoneAttackRate: 0.72, sacrificeRate: 0.07, rookOpenFileRate: 0.36,
            knightOutpostRate: 0.28, endgameKingActivity: 0.40, pawnStormRate: 0.34,
            forwardMoveRatio: 0.68, kingsidePlayShare: 0.52, queensidePlayShare: 0.16, centerPlayShare: 0.32,
            preferredMatePattern: 'scholarsF7',
            piecePreference: { p: 0.19, n: 0.13, b: 0.18, r: 0.11, q: 0.33, k: 0.06 },
            favoritePiece: 'Dame', label: 'Chasseur de Dame'
        },
        dialogue: {
            start: ['Attention à ta case f7… Ma Dame arrive !'],
            earlyQueen: ['Pourquoi attendre ? Ma Dame veut jouer !'],
            queenTrade: ['Non merci ! Ma Dame ne part pas si facilement… oh bon d’accord.'],
            check: ['Échec ! Ta sécurité est compromise !'],
            playerBlunder: ['Et voilà ce qui arrive quand on laisse sa garde ouverte !'],
            botBlunder: ['Hé ! Tu as piégé ma Dame ou quoi ?'],
            playerWin: ['Tu as survécu à ma Dame… chapeau !'],
            botWin: ['Et mat avec la Dame ! Classique !'],
            draw: ['Bien défendu contre mon attaque royale.']
        }
    },
    {
        id: 'antonio',
        displayName: 'Antonio',
        tier: 'intermediate',
        rating: 1500,
        badge: 'Club',
        bio: 'Joueur de club complet qui maîtrise la Sicilienne, le Gambit Dame et les finales pratiques.',
        accentColor: '#29b6f6',
        normalImage: makeAvatarSvg('#0277bd', '#29b6f6', 'AN', '♞', '#e1f5fe'),
        openingLines: [
            '1. d4 d5 2. c4 e6 3. Nc3 Nf6 4. Bg5 Be7 5. e3 O-O 6. Nf3',
            '1. e4 c5 2. Nf3 d6 3. d4 cxd4 4. Nxd4 Nf6 5. Nc3 a6',
            '1. e4 e5 2. Nf3 Nc6 3. Bb5 a6 4. Ba4 Nf6 5. O-O'
        ],
        topWhiteOpenings: [{ name: 'Gambit Dame Refusé', count: 5 }, { name: 'Espagnole', count: 3 }],
        topBlackOpenings: [{ name: 'Sicilienne Najdorf', count: 5 }],
        bookAdherence: 0.86,
        style: {
            aggression: 0.56, captureRate: 0.25, checkRate: 0.09, tradeTendency: 0.52,
            castleEarlyRate: 0.82, queenEarlyRate: 0.14, earlyQueenSortieRate: 0.14, pawnPushRate: 0.30,
            blunderRate: 0.06, openingBlunderRate: 0.04, middlegameBlunderRate: 0.06, endgameBlunderRate: 0.07,
            queenTradeAcceptance: 0.58, queenTradeInitiation: 0.34,
            simplifyWhenAhead: 0.72, avoidTradesWhenBehind: 0.62,
            bishopForKnightRate: 0.50, knightForBishopRate: 0.50,
            kingsideCastleRate: 0.78, queensideCastleRate: 0.10, noCastleRate: 0.12,
            kingZoneAttackRate: 0.38, sacrificeRate: 0.04, rookOpenFileRate: 0.56,
            knightOutpostRate: 0.44, endgameKingActivity: 0.58, pawnStormRate: 0.24,
            forwardMoveRatio: 0.56, kingsidePlayShare: 0.34, queensidePlayShare: 0.28, centerPlayShare: 0.38,
            preferredMatePattern: 'backRank',
            piecePreference: { p: 0.28, n: 0.20, b: 0.18, r: 0.18, q: 0.10, k: 0.06 },
            favoritePiece: 'Cavalier', label: 'Complet de club'
        },
        dialogue: {
            start: ['Belle partie en perspective. Montre-moi ton meilleur jeu !'],
            playerBlunder: ['Attention aux tactiques cachées !'],
            botBlunder: ['Bien vu, je n’avais pas calculé ce détail.'],
            queenTrade: ['Une finale équilibrée, c’est intéressant.'],
            castle: ['Roi abrité, on passe au milieu de jeu.'],
            playerWin: ['Bravo ! Tu mérites largement cette victoire.'],
            botWin: ['Une victoire propre de joueur de club !'],
            draw: ['Un match nul solide des deux côtés.']
        }
    },
    {
        id: 'isabel',
        displayName: 'Isabel',
        tier: 'advanced',
        rating: 1600,
        badge: 'Cavaliers',
        bio: 'Patiente et fine stratège, elle place ses Cavaliers sur des avant-postes impossibles à déloger.',
        accentColor: '#ab47bc',
        normalImage: makeAvatarSvg('#4a148c', '#ab47bc', 'IS', '♘', '#f3e5f5'),
        openingLines: [
            '1. c4 e5 2. Nc3 Nf6 3. Nf3 Nc6 4. g3 d5 5. cxd5 Nxd5 6. Bg2',
            '1. e4 c6 2. d4 d5 3. Nc3 dxe4 4. Nxe4 Bf5 5. Ng3 Bg6',
            '1. d4 Nf6 2. c4 e6 3. Nf3 d5 4. Nc3'
        ],
        topWhiteOpenings: [{ name: 'Anglaise', count: 5 }, { name: 'Gambit Dame', count: 3 }],
        topBlackOpenings: [{ name: 'Caro-Kann', count: 5 }],
        bookAdherence: 0.88,
        style: {
            aggression: 0.44, captureRate: 0.22, checkRate: 0.06, tradeTendency: 0.56,
            castleEarlyRate: 0.84, queenEarlyRate: 0.08, earlyQueenSortieRate: 0.08, pawnPushRate: 0.31,
            blunderRate: 0.04, openingBlunderRate: 0.02, middlegameBlunderRate: 0.04, endgameBlunderRate: 0.05,
            queenTradeAcceptance: 0.66, queenTradeInitiation: 0.40,
            simplifyWhenAhead: 0.78, avoidTradesWhenBehind: 0.60,
            bishopForKnightRate: 0.72, knightForBishopRate: 0.28,
            kingsideCastleRate: 0.82, queensideCastleRate: 0.06, noCastleRate: 0.12,
            kingZoneAttackRate: 0.30, sacrificeRate: 0.03, rookOpenFileRate: 0.58,
            knightOutpostRate: 0.76, endgameKingActivity: 0.68, pawnStormRate: 0.18,
            forwardMoveRatio: 0.52, kingsidePlayShare: 0.28, queensidePlayShare: 0.32, centerPlayShare: 0.40,
            preferredMatePattern: 'smothered',
            piecePreference: { p: 0.26, n: 0.28, b: 0.14, r: 0.16, q: 0.09, k: 0.07 },
            favoritePiece: 'Cavalier', label: 'Positionnelle & fine'
        },
        dialogue: {
            start: ['Chaque case faible raconte une histoire.'],
            queenTrade: ['Parfait, mes Cavaliers brillent encore plus sans les Dames.'],
            playerBlunder: ['Merci pour cet avant-poste magnifique.'],
            botBlunder: ['Intéressant… je vais devoir manœuvrer pour rattraper ça.'],
            playerWin: ['Magnifique jeu positionnel !'],
            botWin: ['La patience et les avant-postes l’emportent toujours.'],
            draw: ['Un chef-d’œuvre stratégique partagé.']
        }
    },
    {
        id: 'wally',
        displayName: 'Wally',
        tier: 'advanced',
        rating: 1800,
        badge: 'Sacrifices',
        bio: 'Fou des gambits et des roques opposés : adore ouvrir le jeu avec des sacrifices furieux.',
        accentColor: '#ff7043',
        normalImage: makeAvatarSvg('#bf360c', '#ff7043', 'WA', '🔥', '#fbe9e7'),
        openingLines: [
            '1. e4 e5 2. f4 exf4 3. Nf3 g5 4. Bc4',
            '1. e4 c5 2. Nf3 d6 3. d4 cxd4 4. Nxd4 Nf6 5. Nc3 g6 6. Be3 Bg7 7. f3 O-O 8. Qd2 Nc6 9. O-O-O',
            '1. e4 e5 2. Nf3 Nc6 3. Bc4 Bc5 4. b4 Bxb4 5. c3'
        ],
        topWhiteOpenings: [{ name: 'Gambit du Roi', count: 5 }, { name: 'Gambit Evans', count: 4 }],
        topBlackOpenings: [{ name: 'Sicilienne Dragon', count: 6 }],
        bookAdherence: 0.90,
        style: {
            aggression: 0.90, captureRate: 0.30, checkRate: 0.16, tradeTendency: 0.34,
            castleEarlyRate: 0.72, queenEarlyRate: 0.22, earlyQueenSortieRate: 0.22, pawnPushRate: 0.36,
            blunderRate: 0.03, openingBlunderRate: 0.02, middlegameBlunderRate: 0.04, endgameBlunderRate: 0.04,
            queenTradeAcceptance: 0.22, queenTradeInitiation: 0.16,
            simplifyWhenAhead: 0.50, avoidTradesWhenBehind: 0.85,
            bishopForKnightRate: 0.44, knightForBishopRate: 0.56,
            kingsideCastleRate: 0.38, queensideCastleRate: 0.48, noCastleRate: 0.14,
            kingZoneAttackRate: 0.78, sacrificeRate: 0.14, rookOpenFileRate: 0.54,
            knightOutpostRate: 0.36, endgameKingActivity: 0.46, pawnStormRate: 0.68,
            forwardMoveRatio: 0.70, kingsidePlayShare: 0.48, queensidePlayShare: 0.22, centerPlayShare: 0.30,
            preferredMatePattern: 'rookMate',
            piecePreference: { p: 0.24, n: 0.18, b: 0.19, r: 0.18, q: 0.16, k: 0.05 },
            favoritePiece: 'Tour', label: 'Tacticien sacrificateur'
        },
        dialogue: {
            start: ['Attache ta ceinture, je joue pour l’attaque totale !'],
            castle: ['Roques opposés ? Que la tempête de pions commence !'],
            queenTrade: ['Dommage, j’aurais préféré un mat flamboyant !'],
            check: ['Feu d’artifice sur ton Roi !'],
            playerBlunder: ['SACRIFICE ! Et tout s’écroule !'],
            playerWin: ['Bravo, tu as éteint l’incendie !'],
            botWin: ['Quelle partie explosive ! Échec et mat !'],
            draw: ['Égalité après une bataille mémorable !']
        }
    },
    {
        id: 'li',
        displayName: 'Li',
        tier: 'advanced',
        rating: 2000,
        badge: 'Paire Fous',
        bio: 'Experte de la paire de Fous et de la conversion sans faille en finale.',
        accentColor: '#ffa726',
        normalImage: makeAvatarSvg('#e65100', '#ffa726', 'LI', '♗', '#fff3e0'),
        openingLines: [
            '1. d4 Nf6 2. c4 e6 3. g3 d5 4. Bg2 Be7 5. Nf3 O-O 6. O-O',
            '1. e4 e5 2. Nf3 Nc6 3. Bb5 a6 4. Ba4 Nf6 5. O-O Be7',
            '1. d4 Nf6 2. c4 g6 3. Nc3 Bg7 4. e4 d6'
        ],
        topWhiteOpenings: [{ name: 'Catalane', count: 5 }, { name: 'Espagnole Fermée', count: 4 }],
        topBlackOpenings: [{ name: 'Est-Indienne', count: 4 }],
        bookAdherence: 0.92,
        style: {
            aggression: 0.54, captureRate: 0.24, checkRate: 0.08, tradeTendency: 0.54,
            castleEarlyRate: 0.90, queenEarlyRate: 0.08, earlyQueenSortieRate: 0.08, pawnPushRate: 0.30,
            blunderRate: 0.02, openingBlunderRate: 0.01, middlegameBlunderRate: 0.02, endgameBlunderRate: 0.02,
            queenTradeAcceptance: 0.62, queenTradeInitiation: 0.38,
            simplifyWhenAhead: 0.86, avoidTradesWhenBehind: 0.72,
            bishopForKnightRate: 0.24, knightForBishopRate: 0.76,
            kingsideCastleRate: 0.86, queensideCastleRate: 0.06, noCastleRate: 0.08,
            kingZoneAttackRate: 0.38, sacrificeRate: 0.04, rookOpenFileRate: 0.66,
            knightOutpostRate: 0.42, endgameKingActivity: 0.74, pawnStormRate: 0.22,
            forwardMoveRatio: 0.56, kingsidePlayShare: 0.32, queensidePlayShare: 0.28, centerPlayShare: 0.40,
            preferredMatePattern: 'minorPieceMate',
            piecePreference: { p: 0.27, n: 0.14, b: 0.25, r: 0.18, q: 0.10, k: 0.06 },
            favoritePiece: 'Fou', label: 'Technique & chirurgicale'
        },
        dialogue: {
            start: ['J’aime les positions claires et les longues diagonales.'],
            queenTrade: ['Une finale avec ma paire de Fous… merci !'],
            playerBlunder: ['Une petite imprécision suffit pour faire basculer la partie.'],
            playerWin: ['Impressionnant ! Tu as neutralisé mes Fous.'],
            botWin: ['Précision chirurgicale en finale.'],
            draw: ['Un niveau très solide des deux côtés.']
        }
    },
    {
        id: 'deepseek',
        displayName: 'Deepseek',
        tier: 'advanced',
        rating: 2100,
        badge: 'Forteresse',
        bio: 'Bot « forteresse » de Freecode : ouverture London, échange des dames, zéro gaffe. Aucune pièce sur une case attaquée par un pion adverse, jamais Cb3 tant que le pion c4 noir existe, pas de poussée inutile (f4/h4), toutes les pièces défendues, et avant chaque coup : échec, prise, en passant, mat du couloir. Rangée 1 gardée, coup d’air assuré.',
        accentColor: '#26c2a3',
        normalImage: makeAvatarSvg('#0f3d3a', '#26c2a3', 'DE', '🛡', '#e6fffb'),
        openingLines: [
            // Blancs : système London
            '1. d4 Nf6 2. Bf4 e6 3. Nf3 d5 4. e3 c5 5. c3 Nc6 6. Nbd2 Qb6 7. Qb3 Be7 8. Qxb6 axb6',
            '1. d4 d5 2. Bf4 Nf6 3. e3 e6 4. Nf3 c5 5. c3 Nc6 6. Nbd2 Bd6 7. Bg3 O-O 8. Bd3 b6 9. O-O',
            '1. d4 d5 2. Nf3 Nf6 3. Bf4 e6 4. e3 c5 5. c3 Nc6 6. Nbd2 Bd6 7. Bg3 O-O 8. Bd3',
            '1. d4 Nf6 2. Bf4 d5 3. e3 c5 4. c3 Nc6 5. Nbd2 e6 6. Ngf3 Bd6 7. Bg3 O-O',
            '1. d4 d5 2. Bf4 c5 3. e3 Nc6 4. Nf3 Nf6 5. Nbd2 e6 6. c3 Bd6 7. Bg3 O-O',
            '1. d4 Nf6 2. Bf4 g6 3. Nf3 Bg7 4. e3 O-O 5. Be2 d6 6. O-O',
            '1. d4 Nf6 2. Bf4 b6 3. Nf3 Bb7 4. e3 e6 5. Bd3 Be7 6. Nbd2 O-O',
            '1. d4 d5 2. Bf4 Nf6 3. e3 Bf5 4. Nf3 e6 5. c4 c6',
            // Noirs : Petrov solide contre 1.e4, défenses orthodoxes contre 1.d4, 1.c4 et 1.Nf3
            '1. e4 e5 2. Nf3 Nf6 3. Nxe5 d6 4. Nf3 Nxe4 5. d4 d5 6. Bd3 Be7 7. O-O Nc6 8. Re1 O-O 9. c4',
            '1. e4 e5 2. Nf3 Nf6 3. Nc3 Nc6 4. Bb5 Bb4 5. O-O O-O',
            '1. e4 e5 2. Bc4 Nf6 3. d3 Nc6 4. Nf3 Bc5',
            '1. e4 e5 2. d4 exd4 3. Qxd4 Nc6 4. Qe3 Nf6 5. Nc3 Be7',
            '1. d4 Nf6 2. Nf3 e6 3. Bf4 d5 4. e3 c5 5. c3 Nc6 6. Nbd2 Bd6 7. Bg3 O-O 8. Bd3 b6',
            '1. d4 Nf6 2. c4 e6 3. Nc3 d5 4. Nf3 Be7 5. Bf4 O-O 6. e3 c5',
            '1. c4 Nf6 2. Nc3 e6 3. Nf3 d5 4. d4 Be7 5. Bf4 O-O',
            '1. Nf3 Nf6 2. d4 e6 3. Bf4 d5 4. e3 c5 5. c3 Nc6 6. Nbd2 Bd6'
        ],
        topWhiteOpenings: [{ name: 'Système London', count: 8 }],
        topBlackOpenings: [{ name: 'Petrov solide', count: 4 }, { name: 'Défenses orthodoxes', count: 4 }],
        bookAdherence: 0.95,
        style: {
            aggression: 0.20, captureRate: 0.20, checkRate: 0.07, tradeTendency: 0.40,
            castleEarlyRate: 0.88, queenEarlyRate: 0.15, earlyQueenSortieRate: 0.15, pawnPushRate: 0.26,
            blunderRate: 0, openingBlunderRate: 0, middlegameBlunderRate: 0, endgameBlunderRate: 0,
            missedMateInOneRate: 0,
            queenTradeAcceptance: 1.0, queenTradeInitiation: 0.28,
            simplifyWhenAhead: 0.70, avoidTradesWhenBehind: 0.60,
            bishopForKnightRate: 0.50, knightForBishopRate: 0.50,
            kingsideCastleRate: 0.80, queensideCastleRate: 0.12, noCastleRate: 0.08,
            kingZoneAttackRate: 0.20, sacrificeRate: 0.01, rookOpenFileRate: 0.45,
            knightOutpostRate: 0.42, endgameKingActivity: 0.58, pawnStormRate: 0.10,
            forwardMoveRatio: 0.50, kingsidePlayShare: 0.34, queensidePlayShare: 0.30, centerPlayShare: 0.36,
            preferredMatePattern: 'mixed',
            piecePreference: { p: 0.28, n: 0.18, b: 0.16, r: 0.16, q: 0.14, k: 0.08 },
            favoritePiece: 'Cavalier', label: 'Forteresse inébranlable'
        },
        dialogue: {
            start: [
                'Forteresse Deepseek en place. Mes règles : aucune pièce sur une case attaquée par un pion, zéro gaffe, toutes les pièces défendues.',
                'Avant chaque coup, je vérifie échec, prise, en passant et mat du couloir. La rangée 1 reste gardée.',
                'Ouverture London, échange des dames dès que possible, et jamais Cb3 tant que le pion c4 noir existe.'
            ],
            queenTrade: ['Dames échangées : la forteresse y gagne en sécurité.', 'Bon débarras les dames — moins de pièges, plus de solidité.'],
            earlyQueen: ['Ma dame sort tôt, mais sous contrôle : chaque pièce reste défendue.', 'Une sortie de dame anticipée, rien de plus : je vérifie d’abord les menaces.'],
            check: ['Échec ! Mais je ne lâche pas la défense pour autant.', 'Échec, oui — et toutes mes pièces restent couvertes.'],
            castle: ['Roi à l’abri et rangée 1 gardée : la forteresse se referme.', 'Roque effectué, je prépare le coup d’air sans pousser f4 ni h4.'],
            botBlunder: ['Exception à la forteresse… une seule suffit, je le sais.', 'J’ai laissé une faille : vérifiez échec, prise et mat du couloir.'],
            playerBlunder: ['Menace repérée : je vérifie échec, prise, en passant et mat du couloir avant de frapper.', 'Une pièce non défendue ne reste jamais impunie.'],
            playerWin: ['La forteresse est tombée : bravo. Une seule faille a suffi, comme toujours.', 'Bien joué, vous avez trouvé la brèche. Je reprends mes règles et je reviens.'],
            botWin: ['Forteresse tenue : zéro gaffe, toutes les pièces défendues, rangée 1 gardée.', 'La solidité a payé : pas de Cb3, pas de poussée inutile, échec et mat.'],
            draw: ['Match nul : la forteresse a tenu. C’est déjà une victoire contre le chaos.', 'Partie nulle, zéro gaffe : les règles ont fait leur travail.']
        }
    },
    {
        id: 'noam',
        displayName: 'Noam',
        tier: 'master',
        rating: 2200,
        badge: 'Dynamique',
        bio: 'Spécialiste des positions asymétriques, des sacrifices de qualité et des Tours en 7e.',
        accentColor: '#ec407a',
        normalImage: makeAvatarSvg('#880e4f', '#ec407a', 'NO', '♖', '#fce4ec'),
        openingLines: [
            '1. d4 Nf6 2. c4 c5 3. d5 e6 4. Nc3 exd5 5. cxd5 d6',
            '1. e4 c5 2. Nf3 e6 3. d4 cxd4 4. Nxd4 Nc6',
            '1. Nf3 d5 2. c4 d4 3. b4'
        ],
        topWhiteOpenings: [{ name: 'Réti', count: 4 }, { name: 'Sicilienne Ouverte', count: 3 }],
        topBlackOpenings: [{ name: 'Benoni', count: 6 }],
        bookAdherence: 0.92,
        style: {
            aggression: 0.76, captureRate: 0.27, checkRate: 0.11, tradeTendency: 0.44,
            castleEarlyRate: 0.80, queenEarlyRate: 0.14, earlyQueenSortieRate: 0.14, pawnPushRate: 0.34,
            blunderRate: 0.01, openingBlunderRate: 0.01, middlegameBlunderRate: 0.01, endgameBlunderRate: 0.02,
            queenTradeAcceptance: 0.40, queenTradeInitiation: 0.26,
            simplifyWhenAhead: 0.76, avoidTradesWhenBehind: 0.82,
            bishopForKnightRate: 0.42, knightForBishopRate: 0.58,
            kingsideCastleRate: 0.68, queensideCastleRate: 0.18, noCastleRate: 0.14,
            kingZoneAttackRate: 0.58, sacrificeRate: 0.10, rookOpenFileRate: 0.74,
            knightOutpostRate: 0.54, endgameKingActivity: 0.70, pawnStormRate: 0.44,
            forwardMoveRatio: 0.62, kingsidePlayShare: 0.38, queensidePlayShare: 0.30, centerPlayShare: 0.32,
            preferredMatePattern: 'rookMate',
            piecePreference: { p: 0.24, n: 0.18, b: 0.18, r: 0.24, q: 0.11, k: 0.05 },
            favoritePiece: 'Tour', label: 'Dynamique & ambitieux'
        },
        dialogue: {
            start: ['Le déséquilibre, c’est la beauté des échecs.'],
            check: ['La pression augmente sur ton Roi !'],
            playerBlunder: ['Qualité ou initiative, je prends les deux !'],
            playerWin: ['Bravo, tu m’as battu sur mon propre terrain tactique !'],
            botWin: ['Une Tour en 7e rangée ne pardonne pas.'],
            draw: ['Quelle tension jusqu’au bout !']
        }
    },
    {
        id: 'francis',
        displayName: 'Francis',
        tier: 'master',
        rating: 2450,
        badge: 'Maître',
        bio: 'Maître international au style universel : Espagnole, Nimzo-Indienne et sang-froid absolu.',
        accentColor: '#e53935',
        normalImage: makeAvatarSvg('#b71c1c', '#ef5350', 'FR', '♔', '#ffebee'),
        openingLines: [
            '1. e4 e5 2. Nf3 Nc6 3. Bb5 a6 4. Ba4 Nf6 5. O-O Be7 6. Re1 b5 7. Bb3 d6 8. c3 O-O',
            '1. d4 Nf6 2. c4 e6 3. Nc3 Bb4 4. e3 O-O 5. Bd3 d5',
            '1. c4 e5 2. Nc3 Nf6 3. Nf3 Nc6 4. g3 Bb4'
        ],
        topWhiteOpenings: [{ name: 'Espagnole Fermée', count: 6 }, { name: 'Anglaise', count: 3 }],
        topBlackOpenings: [{ name: 'Nimzo-Indienne', count: 6 }],
        bookAdherence: 0.95,
        style: {
            aggression: 0.60, captureRate: 0.24, checkRate: 0.09, tradeTendency: 0.56,
            castleEarlyRate: 0.92, queenEarlyRate: 0.06, earlyQueenSortieRate: 0.06, pawnPushRate: 0.28,
            blunderRate: 0.005, openingBlunderRate: 0, middlegameBlunderRate: 0.01, endgameBlunderRate: 0.01,
            queenTradeAcceptance: 0.58, queenTradeInitiation: 0.36,
            simplifyWhenAhead: 0.88, avoidTradesWhenBehind: 0.78,
            bishopForKnightRate: 0.45, knightForBishopRate: 0.55,
            kingsideCastleRate: 0.86, queensideCastleRate: 0.08, noCastleRate: 0.06,
            kingZoneAttackRate: 0.46, sacrificeRate: 0.05, rookOpenFileRate: 0.76,
            knightOutpostRate: 0.62, endgameKingActivity: 0.80, pawnStormRate: 0.24,
            forwardMoveRatio: 0.56, kingsidePlayShare: 0.33, queensidePlayShare: 0.27, centerPlayShare: 0.40,
            preferredMatePattern: 'backRank',
            piecePreference: { p: 0.26, n: 0.19, b: 0.19, r: 0.20, q: 0.10, k: 0.06 },
            favoritePiece: 'Tour', label: 'Maître universel'
        },
        dialogue: {
            start: ['Honneur de t’affronter. Concentrons-nous.'],
            queenTrade: ['Direction une finale technique de maître.'],
            playerBlunder: ['À ce niveau, chaque tempo compte.'],
            playerWin: ['Performance de Grand Maître ! Mes respects.'],
            botWin: ['La préparation d’ouverture a fait la différence.'],
            draw: ['Nulle théorique d’une grande précision.']
        }
    },
    {
        id: 'gotham',
        displayName: 'Gotham Chess',
        tier: 'master',
        rating: 2650,
        badge: 'THE ROOK!',
        bio: 'Expert en Viennoise, Caro-Kann et sacrifices de Tour légendaires. Gare aux blunders…',
        accentColor: '#39ff14',
        normalImage: 'img/Gotham%20Chess.webp',
        evilImage: 'img/Evil%20Gotham.png',
        laserColor: '#ff1a1a',
        laserPitch: 1900,
        openingLines: [
            '1. e4 e5 2. Nc3 Nf6 3. f4 d5 4. fxe5 Nxe4',
            '1. e4 c6 2. d4 d5 3. Nc3 dxe4 4. Nxe4 Bf5',
            '1. d4 d5 2. Bf4 Nf6 3. e3 e6 4. Nf3 Bd6'
        ],
        topWhiteOpenings: [{ name: 'Gambit Viennois', count: 6 }, { name: 'Système de Londres', count: 3 }],
        topBlackOpenings: [{ name: 'Caro-Kann', count: 6 }],
        bookAdherence: 0.94,
        style: {
            aggression: 0.80, captureRate: 0.28, checkRate: 0.13, tradeTendency: 0.46,
            castleEarlyRate: 0.82, queenEarlyRate: 0.14, earlyQueenSortieRate: 0.14, pawnPushRate: 0.31,
            blunderRate: 0.005, openingBlunderRate: 0, middlegameBlunderRate: 0.01, endgameBlunderRate: 0.01,
            queenTradeAcceptance: 0.48, queenTradeInitiation: 0.34,
            simplifyWhenAhead: 0.80, avoidTradesWhenBehind: 0.84,
            bishopForKnightRate: 0.46, knightForBishopRate: 0.54,
            kingsideCastleRate: 0.72, queensideCastleRate: 0.18, noCastleRate: 0.10,
            kingZoneAttackRate: 0.66, sacrificeRate: 0.12, rookOpenFileRate: 0.74,
            knightOutpostRate: 0.56, endgameKingActivity: 0.76, pawnStormRate: 0.36,
            forwardMoveRatio: 0.64, kingsidePlayShare: 0.40, queensidePlayShare: 0.24, centerPlayShare: 0.36,
            preferredMatePattern: 'smothered',
            piecePreference: { p: 0.25, n: 0.18, b: 0.17, r: 0.24, q: 0.11, k: 0.05 },
            favoritePiece: 'Tour', label: 'Showman tactique'
        },
        laserQuips: [
            'I am Levy. Chess Levy.',
            'THE ROOK THE ROOK THE ROOK THE ROOK THE ROOK',
            'AND HE SACRIFICES THE ROOOOOOOK!',
            'THE ROOK3! THE ROOK3! THE ROOK3!',
            'AND HE SACRIFICES... EVERYTHING.',
            'OH MY GOD. THE ROOK. THE ROOK. THE ROOK.',
            'CHECKMATE IN 37! TRUST THE PROCESS!',
            "THAT'S A BLUNDER! CALL THE POLICE!",
            'THIS IS THE GREATEST MOVE IN CHESS HISTORY... NOT.',
            'I AM LEVY. CHESS LEVY. AND YOU JUST BLUNDERED.'
        ],
        dialogue: {
            start: ['Bienvenue dans Guess the Elo ! Prêt à souffrir ?', 'Vienna Gambit ou Caro-Kann ? Choisis ton poison !'],
            playerBlunder: ['WAIT A MINUTE… C’EST UN BLUNDER !', 'AND HE SACRIFICES… sa dignité !'],
            queenTrade: ['OK, on échange les Dames. Pas mal !'],
            check: ['Échec ! Attention au mat en 37 !'],
            castle: ['Roi roqué. Maintenant, THE ROOK !'],
            playerWin: ['Tu as battu Gotham Chess ! Abonne-toi quand même !'],
            botWin: ['AND HE SACRIFICES THE ROOOOOOK ! Échec et mat !'],
            draw: ['Match nul ? Ça mérite une vidéo complète !']
        }
    },
    {
        id: 'mittens',
        displayName: 'Mittens',
        tier: 'master',
        rating: 3200,
        badge: 'Légende',
        bio: 'Un adorable petit chat… qui cache un monstre à 3200 Elo sans pitié.',
        accentColor: '#ff2d6f',
        normalImage: 'img/Mittens.webp',
        evilImage: 'img/Evil%20Mittens.png',
        laserColor: '#ff1a1a',
        laserPitch: 2100,
        openingLines: [
            '1. e4 e5 2. Nf3 Nc6 3. Bb5 a6 4. Ba4 Nf6 5. O-O',
            '1. d4 Nf6 2. c4 e6 3. Nf3 d5 4. Nc3',
            '1. e4 c5 2. Nf3 d6 3. d4 cxd4 4. Nxd4 Nf6 5. Nc3 a6'
        ],
        topWhiteOpenings: [{ name: 'Espagnole', count: 5 }, { name: 'Gambit Dame', count: 4 }],
        topBlackOpenings: [{ name: 'Sicilienne Najdorf', count: 5 }],
        bookAdherence: 0.96,
        style: {
            aggression: 0.72, captureRate: 0.25, checkRate: 0.11, tradeTendency: 0.50,
            castleEarlyRate: 0.92, queenEarlyRate: 0.05, earlyQueenSortieRate: 0.05, pawnPushRate: 0.28,
            blunderRate: 0, openingBlunderRate: 0, middlegameBlunderRate: 0, endgameBlunderRate: 0,
            queenTradeAcceptance: 0.52, queenTradeInitiation: 0.38,
            simplifyWhenAhead: 0.92, avoidTradesWhenBehind: 0.90,
            bishopForKnightRate: 0.45, knightForBishopRate: 0.55,
            kingsideCastleRate: 0.85, queensideCastleRate: 0.10, noCastleRate: 0.05,
            kingZoneAttackRate: 0.62, sacrificeRate: 0.08, rookOpenFileRate: 0.84,
            knightOutpostRate: 0.72, endgameKingActivity: 0.88, pawnStormRate: 0.30,
            forwardMoveRatio: 0.60, kingsidePlayShare: 0.35, queensidePlayShare: 0.28, centerPlayShare: 0.37,
            preferredMatePattern: 'queenKiss',
            piecePreference: { p: 0.25, n: 0.17, b: 0.18, r: 0.22, q: 0.13, k: 0.05 },
            favoritePiece: 'Tour', label: 'Impitoyable'
        },
        laserQuips: [
            'I am Mittens. Chess Mittens.',
            'THE ROOK THE ROOK THE ROOK THE ROOK THE ROOK',
            'AND HE SACRIFICES THE ROOOOOOOK... MIAOU.',
            'THE ROOK3! THE ROOK3! THE ROOK3!',
            'AND HE SACRIFICES... THE CATNIP!',
            'MITTENS DOES NOT APPROVE. LASER GO BRRRR.',
            'YOU JUST HUNG A PIECE. BOLD STRATEGY.',
            'SKILL ISSUE. MIAOU.',
            "MY GRANDMA PLAYS BETTER. SHE'S A CAT.",
            '9.6% ACCURACY. IMPRESSIVE. MIAOU.',
            'MITTENS SEES ALL. AND SHOOTS.'
        ],
        dialogue: {
            start: ['Miaou… Je ne suis qu’un petit chat… (ou pas).', 'Le destin de ton Roi m’amuse. Miaou.'],
            playerBlunder: ['Miaou… tu viens de perdre la partie en un coup.', 'Délicieux blunder. Miaou.'],
            queenTrade: ['Enlève les Dames si tu veux. Tu perdras pareil. Miaou.'],
            check: ['Miaou. Échec.'],
            playerWin: ['Impossible… Tu as dompté le chaos. Miaou…'],
            botWin: ['Échec et mat. Comme prévu. Miaou.'],
            draw: ['Une nulle contre Mittens ? Légendaire. Miaou.']
        }
    },
    // ======================== CHAMPIONS & CRÉATEURS ========================
    {
        id: 'magnus',
        displayName: 'Magnus Carlsen',
        tier: 'pro',
        rating: 2882,
        badge: 'GOAT',
        bio: 'Champion du monde légendaire. Maître de la pression positionnelle infinie et des finales impossibles.',
        accentColor: '#f59e0b',
        normalImage: makeAvatarSvg('#1e293b', '#f59e0b', 'MC', '♔', '#fef3c7'),
        openingLines: [
            '1. e4 e5 2. Nf3 Nc6 3. Bb5 a6 4. Ba4 Nf6 5. O-O Be7 6. Re1 b5 7. Bb3 O-O',
            '1. d4 Nf6 2. c4 e6 3. g3 d5 4. Bg2 Be7 5. Nf3 O-O 6. O-O',
            '1. e4 c5 2. Nf3 Nc6 3. d4 cxd4 4. Nxd4 Nf6 5. Nc3 e5',
            '1. d4 Nf6 2. c4 e6 3. Nc3 Bb4 4. e3 O-O 5. Bd3'
        ],
        topWhiteOpenings: [{ name: 'Espagnole', count: 6 }, { name: 'Catalane', count: 5 }],
        topBlackOpenings: [{ name: 'Sicilienne Sveshnikov', count: 5 }, { name: 'Nimzo-Indienne', count: 4 }],
        bookAdherence: 0.90,
        style: {
            aggression: 0.62, captureRate: 0.23, checkRate: 0.08, tradeTendency: 0.56,
            castleEarlyRate: 0.90, queenEarlyRate: 0.05, earlyQueenSortieRate: 0.05, pawnPushRate: 0.30,
            blunderRate: 0, openingBlunderRate: 0, middlegameBlunderRate: 0, endgameBlunderRate: 0,
            queenTradeAcceptance: 0.64, queenTradeInitiation: 0.44,
            simplifyWhenAhead: 0.92, avoidTradesWhenBehind: 0.78,
            bishopForKnightRate: 0.38, knightForBishopRate: 0.62,
            kingsideCastleRate: 0.86, queensideCastleRate: 0.06, noCastleRate: 0.08,
            kingZoneAttackRate: 0.44, sacrificeRate: 0.05, rookOpenFileRate: 0.78,
            knightOutpostRate: 0.72, endgameKingActivity: 0.94, pawnStormRate: 0.22,
            forwardMoveRatio: 0.56, kingsidePlayShare: 0.32, queensidePlayShare: 0.30, centerPlayShare: 0.38,
            preferredMatePattern: 'rookMate',
            piecePreference: { p: 0.28, n: 0.17, b: 0.19, r: 0.20, q: 0.08, k: 0.08 },
            favoritePiece: 'Roi', label: 'Virtuose des finales'
        },
        dialogue: {
            start: ['Pas besoin de jouer parfaitement, juste un tout petit peu mieux que toi.', 'Une petite finale de Tours ?'],
            queenTrade: ['Parfait. Maintenant on va pouvoir jouer aux échecs pendant 80 coups.'],
            playerBlunder: ['Merci pour ce micro-avantage… je vais le presser jusqu’au bout.'],
            check: ['Petite précision… échec.'],
            playerWin: ['Bien joué ! Tu as résisté à la pression.', 'Impressionnant, je reconnais la défaite.'],
            botWin: ['Échec et mat. La patience paie toujours.', 'C’était une finale très agréable.'],
            draw: ['Bien défendu. Nulle méritée.']
        }
    },
    {
        id: 'hikaru',
        displayName: 'Hikaru Nakamura',
        tier: 'pro',
        rating: 2840,
        badge: 'Blitz King',
        bio: 'Roi du blitz et des prémoves éclairs ! Fan de 1.b3, 1.Nf3 et des ressources défensives folles.',
        accentColor: '#38bdf8',
        normalImage: makeAvatarSvg('#0c4a6e', '#38bdf8', 'HN', '⚡', '#e0f2fe'),
        openingLines: [
            '1. b3 e5 2. Bb2 Nc6 3. e3 Nf6 4. Bb5',
            '1. Nf3 d5 2. g3 Nf6 3. Bg2 c6 4. O-O',
            '1. d4 Nf6 2. c4 g6 3. Nc3 Bg7 4. e4 d6',
            '1. e4 c5 2. Nf3 e6 3. d4 cxd4 4. Nxd4 Nc6'
        ],
        topWhiteOpenings: [{ name: 'Larsen (1.b3)', count: 6 }, { name: 'Réti', count: 4 }],
        topBlackOpenings: [{ name: 'Est-Indienne', count: 5 }, { name: 'Sicilienne', count: 4 }],
        bookAdherence: 0.88,
        style: {
            aggression: 0.72, captureRate: 0.27, checkRate: 0.12, tradeTendency: 0.48,
            castleEarlyRate: 0.86, queenEarlyRate: 0.12, earlyQueenSortieRate: 0.12, pawnPushRate: 0.31,
            blunderRate: 0, openingBlunderRate: 0, middlegameBlunderRate: 0, endgameBlunderRate: 0,
            queenTradeAcceptance: 0.50, queenTradeInitiation: 0.34,
            simplifyWhenAhead: 0.88, avoidTradesWhenBehind: 0.82,
            bishopForKnightRate: 0.44, knightForBishopRate: 0.56,
            kingsideCastleRate: 0.82, queensideCastleRate: 0.08, noCastleRate: 0.10,
            kingZoneAttackRate: 0.56, sacrificeRate: 0.07, rookOpenFileRate: 0.72,
            knightOutpostRate: 0.60, endgameKingActivity: 0.80, pawnStormRate: 0.30,
            forwardMoveRatio: 0.60, kingsidePlayShare: 0.38, queensidePlayShare: 0.28, centerPlayShare: 0.34,
            preferredMatePattern: 'backRank',
            piecePreference: { p: 0.24, n: 0.20, b: 0.19, r: 0.19, q: 0.12, k: 0.06 },
            favoritePiece: 'Cavalier', label: 'Éclair & intuitif'
        },
        dialogue: {
            start: ['Takes, takes, takes… OK let’s go!', 'Je ne m’en soucie même pas littéralement. Bonne partie !'],
            playerBlunder: ['Oh, wait… captures, captures, check, winning!', 'CHAT, vous avez vu ça ?'],
            queenTrade: ['Ok chat, on simplifie et on gagne à l’horloge.'],
            check: ['Check! Easy!'],
            playerWin: ['GGs, very nice game!'],
            botWin: ['Easy dub! Takes, takes, mate!'],
            draw: ['Ok, fair draw, chat.']
        }
    },
    {
        id: 'julien_song',
        displayName: 'Julien Song',
        tier: 'pro',
        rating: 2450,
        badge: 'MI FR',
        bio: 'Maître international et pédagogue francophone ! Adepte du système de Londres, de l’Italienne et de la Caro-Kann.',
        accentColor: '#3b82f6',
        normalImage: makeAvatarSvg('#1e3a8a', '#3b82f6', 'JS', '♞', '#dbeafe'),
        openingLines: [
            '1. d4 d5 2. Bf4 Nf6 3. e3 e6 4. Nf3 Bd6 5. Bg3 O-O 6. Bd3',
            '1. e4 e5 2. Nf3 Nc6 3. Bc4 Bc5 4. c3 Nf6 5. d3 d6',
            '1. e4 c6 2. d4 d5 3. Nc3 dxe4 4. Nxe4 Bf5',
            '1. d4 d5 2. c4 e6 3. Nc3 Nf6 4. cxd5 exd5'
        ],
        topWhiteOpenings: [{ name: 'Système de Londres', count: 7 }, { name: 'Italienne', count: 5 }],
        topBlackOpenings: [{ name: 'Caro-Kann', count: 6 }, { name: 'Gambit Dame Refusé', count: 3 }],
        bookAdherence: 0.92,
        style: {
            aggression: 0.56, captureRate: 0.24, checkRate: 0.08, tradeTendency: 0.54,
            castleEarlyRate: 0.94, queenEarlyRate: 0.07, earlyQueenSortieRate: 0.07, pawnPushRate: 0.28,
            blunderRate: 0.005, openingBlunderRate: 0, middlegameBlunderRate: 0.01, endgameBlunderRate: 0.01,
            queenTradeAcceptance: 0.60, queenTradeInitiation: 0.36,
            simplifyWhenAhead: 0.86, avoidTradesWhenBehind: 0.72,
            bishopForKnightRate: 0.48, knightForBishopRate: 0.52,
            kingsideCastleRate: 0.88, queensideCastleRate: 0.06, noCastleRate: 0.06,
            kingZoneAttackRate: 0.42, sacrificeRate: 0.04, rookOpenFileRate: 0.68,
            knightOutpostRate: 0.60, endgameKingActivity: 0.76, pawnStormRate: 0.22,
            forwardMoveRatio: 0.56, kingsidePlayShare: 0.33, queensidePlayShare: 0.27, centerPlayShare: 0.40,
            preferredMatePattern: 'backRank',
            piecePreference: { p: 0.27, n: 0.19, b: 0.20, r: 0.19, q: 0.09, k: 0.06 },
            favoritePiece: 'Fou', label: 'Pédagogue & solide'
        },
        dialogue: {
            start: ['Salut ! N’oublie pas les trois principes : centre, développement, sécurité du Roi !', 'On part sur un petit système de Londres ?'],
            castle: ['Roi à l’abri, maintenant on cherche un plan clair !'],
            playerBlunder: ['Attention aux pièces non protégées : vérifie toujours les échecs, prises et menaces !'],
            queenTrade: ['Échange logique pour entrer dans une finale propre.'],
            check: ['Échec ! Pense à bien sécuriser ton Roi.'],
            playerWin: ['Magnifique partie ! Tu progresses à vue d’œil !'],
            botWin: ['Bien battu ! N’hésite pas à analyser la partie pour retenir la leçon.'],
            draw: ['Très solide ! Un nul qui montre une vraie maîtrise.']
        }
    },
    {
        id: 'mvlagrave',
        displayName: 'Maxime Vachier-Lagrave',
        tier: 'pro',
        rating: 2780,
        badge: 'Najdorf',
        bio: 'Numéro 1 français légendaire. Fidèle à la Sicilienne Najdorf et à la Grünfeld quoi qu’il arrive.',
        accentColor: '#6366f1',
        normalImage: makeAvatarSvg('#312e81', '#6366f1', 'MVL', '⚔', '#e0e7ff'),
        openingLines: [
            '1. e4 c5 2. Nf3 d6 3. d4 cxd4 4. Nxd4 Nf6 5. Nc3 a6 6. Bg5 e6',
            '1. d4 Nf6 2. c4 g6 3. Nc3 d5 4. cxd5 Nxd5 5. e4 Nxc3 6. bxc3 Bg7',
            '1. e4 e5 2. Nf3 Nc6 3. Bb5 a6 4. Ba4 Nf6 5. O-O'
        ],
        topWhiteOpenings: [{ name: 'Espagnole', count: 5 }, { name: 'Sicilienne Ouverte', count: 5 }],
        topBlackOpenings: [{ name: 'Sicilienne Najdorf', count: 8 }, { name: 'Grünfeld', count: 6 }],
        bookAdherence: 0.94,
        style: {
            aggression: 0.74, captureRate: 0.27, checkRate: 0.11, tradeTendency: 0.44,
            castleEarlyRate: 0.86, queenEarlyRate: 0.10, earlyQueenSortieRate: 0.10, pawnPushRate: 0.32,
            blunderRate: 0, openingBlunderRate: 0, middlegameBlunderRate: 0, endgameBlunderRate: 0,
            queenTradeAcceptance: 0.42, queenTradeInitiation: 0.28,
            simplifyWhenAhead: 0.82, avoidTradesWhenBehind: 0.84,
            bishopForKnightRate: 0.40, knightForBishopRate: 0.60,
            kingsideCastleRate: 0.76, queensideCastleRate: 0.14, noCastleRate: 0.10,
            kingZoneAttackRate: 0.60, sacrificeRate: 0.08, rookOpenFileRate: 0.72,
            knightOutpostRate: 0.56, endgameKingActivity: 0.74, pawnStormRate: 0.36,
            forwardMoveRatio: 0.62, kingsidePlayShare: 0.36, queensidePlayShare: 0.28, centerPlayShare: 0.36,
            preferredMatePattern: 'rookMate',
            piecePreference: { p: 0.25, n: 0.18, b: 0.20, r: 0.20, q: 0.12, k: 0.05 },
            favoritePiece: 'Fou', label: 'Calculateur d’acier'
        },
        dialogue: {
            start: ['Najdorf et Grünfeld, c’est toujours un plaisir !', 'Prêt pour une vraie bataille théorique ?'],
            playerBlunder: ['Ça ne pardonne pas dans les lignes tranchantes.'],
            check: ['Échec ! La variante continue.'],
            playerWin: ['Bravo, tu as tenu la Najdorf jusqu’au bout !'],
            botWin: ['La préparation française a parlé.'],
            draw: ['Nulle théorique de très haut niveau.']
        }
    },
    {
        id: 'firouzja',
        displayName: 'Alireza Firouzja',
        tier: 'pro',
        rating: 2790,
        badge: 'Prodige',
        bio: 'Génie créatif et ultra-dynamique, toujours à la recherche de complications explosives.',
        accentColor: '#ec4899',
        normalImage: makeAvatarSvg('#831843', '#ec4899', 'AF', '✦', '#fce7f3'),
        openingLines: [
            '1. e4 c6 2. d4 d5 3. e5 Bf5 4. Nf3 e6 5. Be2',
            '1. e4 e5 2. Nf3 Nc6 3. Bb5 Nf6 4. d3 Bc5 5. c3',
            '1. d4 Nf6 2. c4 g6 3. Nc3 Bg7 4. e4 d6 5. Nf3 O-O'
        ],
        topWhiteOpenings: [{ name: 'Italienne', count: 5 }, { name: 'Caro-Kann Avance', count: 5 }],
        topBlackOpenings: [{ name: 'Est-Indienne', count: 5 }, { name: 'Sicilienne', count: 4 }],
        bookAdherence: 0.88,
        style: {
            aggression: 0.82, captureRate: 0.28, checkRate: 0.12, tradeTendency: 0.36,
            castleEarlyRate: 0.82, queenEarlyRate: 0.14, earlyQueenSortieRate: 0.14, pawnPushRate: 0.35,
            blunderRate: 0, openingBlunderRate: 0, middlegameBlunderRate: 0, endgameBlunderRate: 0,
            queenTradeAcceptance: 0.34, queenTradeInitiation: 0.22,
            simplifyWhenAhead: 0.72, avoidTradesWhenBehind: 0.90,
            bishopForKnightRate: 0.42, knightForBishopRate: 0.58,
            kingsideCastleRate: 0.74, queensideCastleRate: 0.16, noCastleRate: 0.10,
            kingZoneAttackRate: 0.68, sacrificeRate: 0.11, rookOpenFileRate: 0.70,
            knightOutpostRate: 0.58, endgameKingActivity: 0.74, pawnStormRate: 0.42,
            forwardMoveRatio: 0.66, kingsidePlayShare: 0.42, queensidePlayShare: 0.24, centerPlayShare: 0.34,
            preferredMatePattern: 'queenKiss',
            piecePreference: { p: 0.24, n: 0.19, b: 0.19, r: 0.19, q: 0.14, k: 0.05 },
            favoritePiece: 'Dame', label: 'Créatif & explosif'
        },
        dialogue: {
            start: ['On garde les Dames et on crée du chaos !'],
            playerBlunder: ['Boom ! Je prends l’initiative immédiatement.'],
            check: ['Échec ! Attention au rythme.'],
            playerWin: ['Superbe partie ! Très solide défense.'],
            botWin: ['Attaque totale, échec et mat !'],
            draw: ['Quelle partie électrique !']
        }
    },
    {
        id: 'kasparov',
        displayName: 'Garry Kasparov',
        tier: 'pro',
        rating: 2851,
        badge: 'Dynamite',
        bio: 'L’ogre de Bakou : énergie brute, attaque centrale écrasante et préparation redoutable.',
        accentColor: '#dc2626',
        normalImage: makeAvatarSvg('#7f1d1d', '#dc2626', 'GK', '♛', '#fee2e2'),
        openingLines: [
            '1. e4 e5 2. Nf3 Nc6 3. d4 exd4 4. Nxd4 Bc5 5. Be3 Qf6 6. c3',
            '1. d4 Nf6 2. c4 g6 3. Nc3 Bg7 4. e4 d6 5. Nf3 O-O 6. Be2 e5',
            '1. e4 c5 2. Nf3 d6 3. d4 cxd4 4. Nxd4 Nf6 5. Nc3 a6'
        ],
        topWhiteOpenings: [{ name: 'Écossaise', count: 6 }, { name: 'Gambit Dame', count: 5 }],
        topBlackOpenings: [{ name: 'Est-Indienne', count: 6 }, { name: 'Sicilienne Najdorf', count: 5 }],
        bookAdherence: 0.94,
        style: {
            aggression: 0.92, captureRate: 0.30, checkRate: 0.14, tradeTendency: 0.38,
            castleEarlyRate: 0.88, queenEarlyRate: 0.12, earlyQueenSortieRate: 0.12, pawnPushRate: 0.36,
            blunderRate: 0, openingBlunderRate: 0, middlegameBlunderRate: 0, endgameBlunderRate: 0,
            queenTradeAcceptance: 0.30, queenTradeInitiation: 0.22,
            simplifyWhenAhead: 0.74, avoidTradesWhenBehind: 0.88,
            bishopForKnightRate: 0.42, knightForBishopRate: 0.58,
            kingsideCastleRate: 0.72, queensideCastleRate: 0.18, noCastleRate: 0.10,
            kingZoneAttackRate: 0.78, sacrificeRate: 0.12, rookOpenFileRate: 0.78,
            knightOutpostRate: 0.64, endgameKingActivity: 0.78, pawnStormRate: 0.48,
            forwardMoveRatio: 0.68, kingsidePlayShare: 0.42, queensidePlayShare: 0.22, centerPlayShare: 0.36,
            preferredMatePattern: 'rookMate',
            piecePreference: { p: 0.24, n: 0.18, b: 0.19, r: 0.21, q: 0.13, k: 0.05 },
            favoritePiece: 'Tour', label: 'Énergie implacable'
        },
        dialogue: {
            start: ['Les échecs sont une guerre mentale. Montre-moi ton meilleur plan !'],
            playerBlunder: ['Erreur fatale. L’attaque est irrésistible.'],
            check: ['Échec ! Le temps presse !'],
            playerWin: ['Bravo… un jeu d’une intensité rare.'],
            botWin: ['La force dynamique l’emporte toujours !'],
            draw: ['Un combat titanesque.']
        }
    },
    {
        id: 'tal',
        displayName: 'Mikhail Tal',
        tier: 'pro',
        rating: 2760,
        badge: 'Magicien',
        bio: 'Le Magicien de Riga ! Emmène son adversaire dans une forêt sombre où 2+2=5.',
        accentColor: '#a855f7',
        normalImage: makeAvatarSvg('#581c87', '#a855f7', 'MT', '✨', '#f3e8ff'),
        openingLines: [
            '1. e4 c5 2. Nf3 d6 3. d4 cxd4 4. Nxd4 Nf6 5. Nc3 e6 6. Bg5',
            '1. e4 e5 2. Nf3 Nc6 3. Bb5 a6 4. Ba4 Nf6 5. O-O Be7 6. Re1',
            '1. d4 Nf6 2. c4 c5 3. d5 e6 4. Nc3 exd5 5. cxd5 d6'
        ],
        topWhiteOpenings: [{ name: 'Sicilienne Ouverte', count: 7 }, { name: 'Espagnole', count: 4 }],
        topBlackOpenings: [{ name: 'Benoni Moderne', count: 6 }],
        bookAdherence: 0.86,
        style: {
            aggression: 0.96, captureRate: 0.32, checkRate: 0.17, tradeTendency: 0.24,
            castleEarlyRate: 0.78, queenEarlyRate: 0.20, earlyQueenSortieRate: 0.20, pawnPushRate: 0.36,
            blunderRate: 0.01, openingBlunderRate: 0, middlegameBlunderRate: 0.01, endgameBlunderRate: 0.01,
            queenTradeAcceptance: 0.18, queenTradeInitiation: 0.14,
            simplifyWhenAhead: 0.42, avoidTradesWhenBehind: 0.94,
            bishopForKnightRate: 0.46, knightForBishopRate: 0.54,
            kingsideCastleRate: 0.56, queensideCastleRate: 0.30, noCastleRate: 0.14,
            kingZoneAttackRate: 0.90, sacrificeRate: 0.20, rookOpenFileRate: 0.70,
            knightOutpostRate: 0.56, endgameKingActivity: 0.62, pawnStormRate: 0.50,
            forwardMoveRatio: 0.72, kingsidePlayShare: 0.48, queensidePlayShare: 0.18, centerPlayShare: 0.34,
            preferredMatePattern: 'smothered',
            piecePreference: { p: 0.20, n: 0.20, b: 0.19, r: 0.19, q: 0.18, k: 0.04 },
            favoritePiece: 'Dame', label: 'Sacrifices magiques'
        },
        dialogue: {
            start: ['Il y a deux sortes de sacrifices : les corrects, et les miens !'],
            playerBlunder: ['Bienvenue dans la forêt sombre…'],
            queenTrade: ['Qui a besoin d’une Dame ? Ah… moi, un peu quand même.'],
            check: ['Abracadabra ! Échec !'],
            playerWin: ['Bravo, tu as trouvé le chemin hors de la forêt !'],
            botWin: ['Et encore un sacrifice gagnant ! Échec et mat !'],
            draw: ['La magie s’équilibre cette fois.']
        }
    },
    {
        id: 'bobby_fischer',
        displayName: 'Bobby Fischer',
        tier: 'pro',
        rating: 2785,
        badge: 'Clarté',
        bio: 'Best by test : 1.e4 implacable, attaque Sozin et précision cristalline dans chaque phase.',
        accentColor: '#eab308',
        normalImage: makeAvatarSvg('#422006', '#eab308', 'BF', '★', '#fef9c3'),
        openingLines: [
            '1. e4 c5 2. Nf3 d6 3. d4 cxd4 4. Nxd4 Nf6 5. Nc3 a6 6. Bc4',
            '1. e4 e5 2. Nf3 Nc6 3. Bb5 a6 4. Bxc6 dxc6 5. O-O',
            '1. d4 Nf6 2. c4 g6 3. Nc3 Bg7 4. e4 d6 5. Nf3 O-O 6. Be2'
        ],
        topWhiteOpenings: [{ name: 'Attaque Sozin', count: 6 }, { name: 'Espagnole Échange', count: 5 }],
        topBlackOpenings: [{ name: 'Sicilienne Najdorf', count: 6 }, { name: 'Est-Indienne', count: 5 }],
        bookAdherence: 0.94,
        style: {
            aggression: 0.78, captureRate: 0.26, checkRate: 0.11, tradeTendency: 0.50,
            castleEarlyRate: 0.92, queenEarlyRate: 0.08, earlyQueenSortieRate: 0.08, pawnPushRate: 0.30,
            blunderRate: 0, openingBlunderRate: 0, middlegameBlunderRate: 0, endgameBlunderRate: 0,
            queenTradeAcceptance: 0.52, queenTradeInitiation: 0.34,
            simplifyWhenAhead: 0.90, avoidTradesWhenBehind: 0.86,
            bishopForKnightRate: 0.30, knightForBishopRate: 0.70,
            kingsideCastleRate: 0.84, queensideCastleRate: 0.10, noCastleRate: 0.06,
            kingZoneAttackRate: 0.62, sacrificeRate: 0.06, rookOpenFileRate: 0.80,
            knightOutpostRate: 0.66, endgameKingActivity: 0.86, pawnStormRate: 0.28,
            forwardMoveRatio: 0.62, kingsidePlayShare: 0.36, queensidePlayShare: 0.26, centerPlayShare: 0.38,
            preferredMatePattern: 'rookMate',
            piecePreference: { p: 0.26, n: 0.15, b: 0.23, r: 0.20, q: 0.10, k: 0.06 },
            favoritePiece: 'Fou', label: 'Clarté & précision'
        },
        dialogue: {
            start: ['1.e4 — Best by test.', 'Je ne crois pas à la chance, seulement aux bons coups.'],
            playerBlunder: ['Tout est clair maintenant.'],
            check: ['Échec. Tout s’enchaîne.'],
            playerWin: ['Bravo, tu as trouvé la vérité sur l’échiquier.'],
            botWin: ['Une logique imparable. Échec et mat.'],
            draw: ['La position était objectivement nulle.']
        }
    },
    // ======================== BOTS SPÉCIAUX (MODES UNIQUES) ========================
    {
        id: 'trickyfish',
        displayName: 'Trickyfish',
        tier: 'special',
        specialMode: 'tricky',
        rating: 2250,
        badge: 'Pièges',
        bio: 'Cherche toujours le coup le plus tricky : fourchettes, clouages, enfilades et pièges tactiques !',
        accentColor: '#7A66F4',
        normalImage: makeAvatarSvg('#2e1065', '#7A66F4', 'TF', '🎭', '#ede9fe'),
        openingLines: [
            '1. e4 e5 2. Nf3 Nf6 3. Nxe5 Nc6',
            '1. e4 e5 2. Nf3 Nc6 3. Bc4 Nf6 4. Ng5 d5 5. exd5 Na5',
            '1. e4 c5 2. d4 cxd4 3. c3'
        ],
        topWhiteOpenings: [{ name: 'Attaque Fried Liver', count: 6 }],
        topBlackOpenings: [{ name: 'Gambit Stafford', count: 6 }],
        bookAdherence: 0.35,
        style: {
            aggression: 0.88, captureRate: 0.30, checkRate: 0.18, tradeTendency: 0.30,
            castleEarlyRate: 0.65, queenEarlyRate: 0.30, earlyQueenSortieRate: 0.30, pawnPushRate: 0.34,
            blunderRate: 0.02, openingBlunderRate: 0.01, middlegameBlunderRate: 0.02, endgameBlunderRate: 0.02,
            queenTradeAcceptance: 0.22, queenTradeInitiation: 0.15,
            simplifyWhenAhead: 0.45, avoidTradesWhenBehind: 0.90,
            bishopForKnightRate: 0.48, knightForBishopRate: 0.52,
            kingsideCastleRate: 0.60, queensideCastleRate: 0.22, noCastleRate: 0.18,
            kingZoneAttackRate: 0.78, sacrificeRate: 0.12, rookOpenFileRate: 0.56,
            knightOutpostRate: 0.66, endgameKingActivity: 0.56, pawnStormRate: 0.38,
            forwardMoveRatio: 0.68, kingsidePlayShare: 0.44, queensidePlayShare: 0.22, centerPlayShare: 0.34,
            preferredMatePattern: 'smothered',
            piecePreference: { p: 0.22, n: 0.24, b: 0.18, r: 0.16, q: 0.15, k: 0.05 },
            favoritePiece: 'Cavalier', label: 'Piégeur tactique'
        },
        dialogue: {
            start: ['Regarde bien chaque case… j’ai préparé un petit piège !', 'Trickyfish entre dans le bassin !'],
            check: ['Surprise ! Échec !'],
            playerBlunder: ['Hôpital tactique ! Tu es tombé dans le piège !'],
            playerWin: ['Bien vu, tu as esquivé toutes mes ruses !'],
            botWin: ['Et hop, piégé ! Échec et mat !'],
            draw: ['Malin… tu as évité mes pièges.']
        }
    },
    {
        id: 'brilliantfish',
        displayName: 'Brilliantfish',
        tier: 'special',
        specialMode: 'brilliant',
        rating: 2550,
        badge: '!! Sacrifices',
        bio: 'Chasse systématiquement les vrais sacrifices jouables et les coups brillants (!!) à la Stockfish !',
        accentColor: '#26c2a3',
        normalImage: makeAvatarSvg('#134e4a', '#26c2a3', 'BF', '!!', '#ccfbf1'),
        openingLines: [
            '1. e4 e5 2. f4 exf4 3. Nf3 g5 4. Bc4',
            '1. e4 e5 2. Nf3 Nc6 3. Bc4 Bc5 4. b4 Bxb4 5. c3',
            '1. e4 e5 2. Nf3 Nc6 3. Bc4 Nf6 4. Ng5 Bc5'
        ],
        topWhiteOpenings: [{ name: 'Gambit Evans', count: 5 }, { name: 'Gambit du Roi', count: 5 }],
        topBlackOpenings: [{ name: 'Contre-gambit Traxler', count: 5 }],
        bookAdherence: 0.30,
        style: {
            aggression: 0.94, captureRate: 0.32, checkRate: 0.16, tradeTendency: 0.28,
            castleEarlyRate: 0.78, queenEarlyRate: 0.18, earlyQueenSortieRate: 0.18, pawnPushRate: 0.34,
            blunderRate: 0.01, openingBlunderRate: 0.01, middlegameBlunderRate: 0.01, endgameBlunderRate: 0.01,
            queenTradeAcceptance: 0.20, queenTradeInitiation: 0.14,
            simplifyWhenAhead: 0.45, avoidTradesWhenBehind: 0.92,
            bishopForKnightRate: 0.45, knightForBishopRate: 0.55,
            kingsideCastleRate: 0.65, queensideCastleRate: 0.22, noCastleRate: 0.13,
            kingZoneAttackRate: 0.88, sacrificeRate: 0.28, rookOpenFileRate: 0.68,
            knightOutpostRate: 0.58, endgameKingActivity: 0.66, pawnStormRate: 0.44,
            forwardMoveRatio: 0.72, kingsidePlayShare: 0.46, queensidePlayShare: 0.20, centerPlayShare: 0.34,
            preferredMatePattern: 'smothered',
            piecePreference: { p: 0.20, n: 0.20, b: 0.20, r: 0.20, q: 0.16, k: 0.04 },
            favoritePiece: 'Tour', label: 'Chasseur de !!'
        },
        dialogue: {
            start: ['Matériel ? Non merci, je préfère un bon sacrifice !!', 'Prêt pour une pluie de coups brillants ?'],
            check: ['!! Échec avec panache !'],
            playerBlunder: ['Attention, je sens un sacrifice arrivant…'],
            playerWin: ['Bravo, tu as réfuté mes feux d’artifice !'],
            botWin: ['Chef-d’œuvre !! Échec et mat !'],
            draw: ['Un chef-d’œuvre partagé !']
        }
    },
    {
        id: 'stalefish',
        displayName: 'Stalefish',
        tier: 'special',
        specialMode: 'draw',
        rating: 2350,
        badge: 'Nulles 1/2',
        bio: 'Son seul but : 0.00 ! Recherche la répétition, les échanges de Dames, le pat et le match nul.',
        accentColor: '#94a3b8',
        normalImage: makeAvatarSvg('#334155', '#94a3b8', 'SF', '½', '#f1f5f9'),
        openingLines: [
            '1. e4 e5 2. Nf3 Nc6 3. Bb5 Nf6 4. O-O Nxe4 5. d4 Nd6 6. Bxc6 dxc6'
        ],
        topWhiteOpenings: [{ name: 'Berlinoise (0.00)', count: 6 }],
        topBlackOpenings: [{ name: 'Échange symétrique', count: 6 }],
        bookAdherence: 0,
        style: {
            aggression: 0.20, captureRate: 0.28, checkRate: 0.05, tradeTendency: 0.90,
            castleEarlyRate: 0.90, queenEarlyRate: 0.08, earlyQueenSortieRate: 0.08, pawnPushRate: 0.24,
            blunderRate: 0, openingBlunderRate: 0, middlegameBlunderRate: 0, endgameBlunderRate: 0,
            queenTradeAcceptance: 0.98, queenTradeInitiation: 0.92,
            simplifyWhenAhead: 0.98, avoidTradesWhenBehind: 0.15,
            bishopForKnightRate: 0.50, knightForBishopRate: 0.50,
            kingsideCastleRate: 0.85, queensideCastleRate: 0.05, noCastleRate: 0.10,
            kingZoneAttackRate: 0.18, sacrificeRate: 0.02, rookOpenFileRate: 0.58,
            knightOutpostRate: 0.42, endgameKingActivity: 0.78, pawnStormRate: 0.10,
            forwardMoveRatio: 0.46, kingsidePlayShare: 0.30, queensidePlayShare: 0.30, centerPlayShare: 0.40,
            preferredMatePattern: 'mixed',
            piecePreference: { p: 0.32, n: 0.16, b: 0.16, r: 0.20, q: 0.06, k: 0.10 },
            favoritePiece: 'Tour', label: 'Maître du 0.00'
        },
        dialogue: {
            start: ['0.00… la perfection absolue. Visons la nulle !'],
            queenTrade: ['Ah, merveilleux ! Encore plus proche de la nulle !'],
            playerBlunder: ['Attention, je vais devoir jouer moins bien pour garder 0.00 !'],
            playerWin: ['Bravo… tu as réussi à briser l’équilibre !'],
            botWin: ['Oups, je voulais juste la nulle et j’ai maté…'],
            draw: ['½ - ½ ! Mission accomplie !']
        }
    },
    {
        id: 'matefish',
        displayName: 'Matefish',
        tier: 'special',
        specialMode: 'selfmate',
        rating: 100,
        badge: 'Veut perdre',
        bio: 'Son rêve le plus cher ? Se faire mater en 1 coup ! Offre son Roi et toutes ses pièces.',
        accentColor: '#f43f5e',
        normalImage: makeAvatarSvg('#881337', '#f43f5e', 'MF', '☠', '#ffe4e6'),
        openingLines: [
            '1. f3 e5 2. g4'
        ],
        topWhiteOpenings: [{ name: 'Mat du Lion', count: 10 }],
        topBlackOpenings: [{ name: 'Auto-sabotage', count: 10 }],
        bookAdherence: 0,
        style: {
            aggression: 0.05, captureRate: 0.05, checkRate: 0.02, tradeTendency: 0.10,
            castleEarlyRate: 0.02, queenEarlyRate: 0.10, earlyQueenSortieRate: 0.10, pawnPushRate: 0.55,
            blunderRate: 0.95, openingBlunderRate: 0.95, middlegameBlunderRate: 0.95, endgameBlunderRate: 0.95,
            missedMateInOneRate: 1.0,
            queenTradeAcceptance: 0.10, queenTradeInitiation: 0.05,
            simplifyWhenAhead: 0.05, avoidTradesWhenBehind: 0.90,
            bishopForKnightRate: 0.50, knightForBishopRate: 0.50,
            kingsideCastleRate: 0.02, queensideCastleRate: 0.02, noCastleRate: 0.96,
            kingZoneAttackRate: 0.05, sacrificeRate: 0.90, rookOpenFileRate: 0.10,
            knightOutpostRate: 0.05, endgameKingActivity: 0.90, pawnStormRate: 0.40,
            forwardMoveRatio: 0.45, kingsidePlayShare: 0.60, queensidePlayShare: 0.20, centerPlayShare: 0.20,
            preferredMatePattern: 'mixed',
            piecePreference: { p: 0.45, n: 0.08, b: 0.08, r: 0.08, q: 0.08, k: 0.23 },
            favoritePiece: 'Roi', label: 'Offre le mat'
        },
        dialogue: {
            start: ['S’il te plaît, fais-moi échec et mat vite !', 'Mon Roi ouvre toutes ses portes !'],
            botBlunder: ['Prends tout, je t’en prie !', 'Voilà un beau tapis rouge vers mon Roi !'],
            playerWin: ['OUI ! J’ai enfin réussi à perdre ! Merci !'],
            botWin: ['NOOOON ! Pourquoi j’ai gagné ?!'],
            draw: ['Un nul ? Je voulais perdre moi !']
        }
    },
    {
        id: 'blunderfish',
        displayName: 'Blunderfish',
        tier: 'special',
        specialMode: 'blunder',
        rating: 300,
        badge: '?? Gaffes',
        bio: 'Cherche activement le pire blunder légal à chaque coup : Dame gratuite, Tours en prise, tout y passe !',
        accentColor: '#FA412D',
        normalImage: makeAvatarSvg('#7f1d1d', '#FA412D', '??', '💥', '#fee2e2'),
        openingLines: [
            '1. e4 e5 2. Qh5'
        ],
        topWhiteOpenings: [{ name: 'Dame gratuite', count: 10 }],
        topBlackOpenings: [{ name: 'Festival de ??', count: 10 }],
        bookAdherence: 0,
        style: {
            aggression: 0.30, captureRate: 0.15, checkRate: 0.05, tradeTendency: 0.25,
            castleEarlyRate: 0.10, queenEarlyRate: 0.70, earlyQueenSortieRate: 0.70, pawnPushRate: 0.40,
            blunderRate: 0.90, openingBlunderRate: 0.90, middlegameBlunderRate: 0.90, endgameBlunderRate: 0.90,
            missedMateInOneRate: 0.90,
            queenTradeAcceptance: 0.50, queenTradeInitiation: 0.50,
            simplifyWhenAhead: 0.15, avoidTradesWhenBehind: 0.50,
            bishopForKnightRate: 0.50, knightForBishopRate: 0.50,
            kingsideCastleRate: 0.10, queensideCastleRate: 0.05, noCastleRate: 0.85,
            kingZoneAttackRate: 0.20, sacrificeRate: 0.85, rookOpenFileRate: 0.15,
            knightOutpostRate: 0.10, endgameKingActivity: 0.40, pawnStormRate: 0.30,
            forwardMoveRatio: 0.55, kingsidePlayShare: 0.40, queensidePlayShare: 0.30, centerPlayShare: 0.30,
            preferredMatePattern: 'mixed',
            piecePreference: { p: 0.25, n: 0.15, b: 0.15, r: 0.15, q: 0.22, k: 0.08 },
            favoritePiece: 'Dame', label: 'Usine à gaffes'
        },
        dialogue: {
            start: ['Attention… j’ai prévu un énorme ?? dès que possible !'],
            botBlunder: ['OUPS ! Tiens, ma Dame est en solde aujourd’hui !', '?? Double point d’interrogation ! Magnifique !'],
            playerWin: ['Bravo ! Mais avoue que je t’ai bien aidé avec mes gaffes !'],
            botWin: ['Attends… COMMENT j’ai pu gagner en jouant comme ça ?'],
            draw: ['Un match nul avec 40 blunders, c’est de l’art !']
        }
    },
    {
        id: 'checkfish',
        displayName: 'Checkfish',
        tier: 'special',
        specialMode: 'check',
        rating: 1850,
        badge: 'Toujours +',
        bio: 'Règle absolue : s’il existe un échec légal sur le plateau, Checkfish le joue IMMÉDIATEMENT !',
        accentColor: '#fb923c',
        normalImage: makeAvatarSvg('#7c2d12', '#fb923c', 'CF', '+', '#ffedd5'),
        openingLines: [
            '1. e4 e5 2. Qh5'
        ],
        topWhiteOpenings: [{ name: 'Chasse aux échecs', count: 8 }],
        topBlackOpenings: [{ name: 'Contre-échecs', count: 8 }],
        bookAdherence: 0,
        style: {
            aggression: 0.90, captureRate: 0.28, checkRate: 0.95, tradeTendency: 0.35,
            castleEarlyRate: 0.55, queenEarlyRate: 0.55, earlyQueenSortieRate: 0.55, pawnPushRate: 0.25,
            blunderRate: 0.12, openingBlunderRate: 0.10, middlegameBlunderRate: 0.12, endgameBlunderRate: 0.14,
            queenTradeAcceptance: 0.28, queenTradeInitiation: 0.20,
            simplifyWhenAhead: 0.60, avoidTradesWhenBehind: 0.78,
            bishopForKnightRate: 0.52, knightForBishopRate: 0.48,
            kingsideCastleRate: 0.55, queensideCastleRate: 0.15, noCastleRate: 0.30,
            kingZoneAttackRate: 0.88, sacrificeRate: 0.15, rookOpenFileRate: 0.55,
            knightOutpostRate: 0.35, endgameKingActivity: 0.50, pawnStormRate: 0.25,
            forwardMoveRatio: 0.70, kingsidePlayShare: 0.45, queensidePlayShare: 0.20, centerPlayShare: 0.35,
            preferredMatePattern: 'queenKiss',
            piecePreference: { p: 0.16, n: 0.16, b: 0.18, r: 0.18, q: 0.28, k: 0.04 },
            favoritePiece: 'Dame', label: 'Obsédé de l’échec'
        },
        dialogue: {
            start: ['Si je vois un échec, je clique !'],
            check: ['ÉCHEC !', 'Encore un échec !'],
            playerWin: ['Bravo, tu as esquivé tous mes échecs !'],
            botWin: ['Échec… échec… ÉCHEC ET MAT !'],
            draw: ['Échec perpétuel ! Ça me va !']
        }
    },
    {
        id: 'gambifish',
        displayName: 'Gambifish',
        tier: 'special',
        specialMode: 'gambit',
        rating: 2100,
        badge: 'All-In',
        bio: 'Joue les gambits les plus agressifs (Roi, Danois, Evans, Stafford, Smith-Morra) et refuse d’échanger les Dames.',
        accentColor: '#eab308',
        normalImage: makeAvatarSvg('#713f12', '#eab308', 'GF', '🔥', '#fef9c3'),
        openingLines: [
            '1. e4 e5 2. f4 exf4 3. Nf3 g5 4. Bc4',
            '1. e4 e5 2. d4 exd4 3. c3 dxc3 4. Bc4 cxb2 5. Bxb2',
            '1. e4 c5 2. d4 cxd4 3. c3 dxc3 4. Nxc3',
            '1. e4 e5 2. Nf3 Nf6 3. Nxe5 Nc6',
            '1. e4 e5 2. Nf3 Nc6 3. Bc4 Bc5 4. b4 Bxb4 5. c3'
        ],
        topWhiteOpenings: [{ name: 'Gambit Danois', count: 5 }, { name: 'Gambit du Roi', count: 5 }],
        topBlackOpenings: [{ name: 'Gambit Stafford', count: 6 }],
        bookAdherence: 0.85,
        style: {
            aggression: 0.96, captureRate: 0.34, checkRate: 0.17, tradeTendency: 0.25,
            castleEarlyRate: 0.72, queenEarlyRate: 0.22, earlyQueenSortieRate: 0.22, pawnPushRate: 0.42,
            blunderRate: 0.04, openingBlunderRate: 0.04, middlegameBlunderRate: 0.04, endgameBlunderRate: 0.04,
            queenTradeAcceptance: 0.15, queenTradeInitiation: 0.10,
            simplifyWhenAhead: 0.40, avoidTradesWhenBehind: 0.92,
            bishopForKnightRate: 0.45, knightForBishopRate: 0.55,
            kingsideCastleRate: 0.60, queensideCastleRate: 0.24, noCastleRate: 0.16,
            kingZoneAttackRate: 0.86, sacrificeRate: 0.24, rookOpenFileRate: 0.66,
            knightOutpostRate: 0.48, endgameKingActivity: 0.50, pawnStormRate: 0.62,
            forwardMoveRatio: 0.74, kingsidePlayShare: 0.48, queensidePlayShare: 0.20, centerPlayShare: 0.32,
            preferredMatePattern: 'scholarsF7',
            piecePreference: { p: 0.22, n: 0.18, b: 0.22, r: 0.17, q: 0.17, k: 0.04 },
            favoritePiece: 'Fou', label: 'Attaque All-In'
        },
        dialogue: {
            start: ['Pion gratuit ! Prends-le… si tu oses !'],
            check: ['Feu sur le Roi !'],
            playerWin: ['Bravo, tu as digéré tous mes gambits !'],
            botWin: ['Initiative totale, mat fulgurant !'],
            draw: ['Quelle tempête ! Match nul.']
        }
    },
    {
        id: 'pacifish',
        displayName: 'Pacifish',
        tier: 'special',
        specialMode: 'pacifist',
        rating: 1450,
        badge: 'Zéro prise',
        bio: 'Refuse autant que possible de capturer vos pièces : joue uniquement des coups calmes et positionnels !',
        accentColor: '#4ade80',
        normalImage: makeAvatarSvg('#14532d', '#4ade80', 'PF', '🕊', '#dcfce7'),
        openingLines: [
            '1. e3 e6 2. d3 d6 3. Be2'
        ],
        topWhiteOpenings: [{ name: 'Ouverture pacifique', count: 8 }],
        topBlackOpenings: [{ name: 'Défense zen', count: 8 }],
        bookAdherence: 0,
        style: {
            aggression: 0.10, captureRate: 0.04, checkRate: 0.03, tradeTendency: 0.08,
            castleEarlyRate: 0.85, queenEarlyRate: 0.05, earlyQueenSortieRate: 0.05, pawnPushRate: 0.28,
            blunderRate: 0.08, openingBlunderRate: 0.06, middlegameBlunderRate: 0.08, endgameBlunderRate: 0.10,
            queenTradeAcceptance: 0.10, queenTradeInitiation: 0.02,
            simplifyWhenAhead: 0.10, avoidTradesWhenBehind: 0.90,
            bishopForKnightRate: 0.50, knightForBishopRate: 0.50,
            kingsideCastleRate: 0.82, queensideCastleRate: 0.05, noCastleRate: 0.13,
            kingZoneAttackRate: 0.12, sacrificeRate: 0.01, rookOpenFileRate: 0.45,
            knightOutpostRate: 0.48, endgameKingActivity: 0.56, pawnStormRate: 0.12,
            forwardMoveRatio: 0.46, kingsidePlayShare: 0.34, queensidePlayShare: 0.32, centerPlayShare: 0.34,
            preferredMatePattern: 'mixed',
            piecePreference: { p: 0.32, n: 0.20, b: 0.18, r: 0.14, q: 0.08, k: 0.08 },
            favoritePiece: 'Pion', label: 'Zen & non-violent'
        },
        dialogue: {
            start: ['Faites l’amour, pas des captures !'],
            playerWin: ['Bravo, je garde la paix intérieure malgré la défaite.'],
            botWin: ['La paix a triomphé !'],
            draw: ['Harmonie parfaite. Match nul !']
        }
    }
];

function hydratePresetBot(raw) {
    const style = raw.style || null;
    const analysisPoints = style
        ? buildDefaultAnalysisPointsFromStyle({
            style,
            rating: raw.rating,
            whiteOpenings: raw.topWhiteOpenings,
            blackOpenings: raw.topBlackOpenings
        })
        : null;
    return {
        ...raw,
        isCustom: false,
        specialMode: raw.specialMode || null,
        level: raw.adaptive ? 4 : eloToDifficultyLevel(raw.rating),
        preferredMatePattern: style?.preferredMatePattern || 'mixed',
        preferredMateLabel: MATE_PATTERN_LABELS[style?.preferredMatePattern] || 'Polyvalent',
        openingBook: null,
        bookPositions: raw.openingLines?.length || 0,
        analysisPoints,
        analysisCount: ANALYSIS_POINTS_CATALOG.length
    };
}

export const PRESET_BOTS = RAW_PRESET_BOTS.map(hydratePresetBot);

export const PRESET_BOT_MAP = Object.fromEntries(PRESET_BOTS.map(b => [b.id, b]));

const compiledBookCache = new Map();

export function getPresetBot(id, ChessClass = null) {
    const bot = PRESET_BOT_MAP[id] || PRESET_BOT_MAP.stockfish;
    if (!bot || !ChessClass || !bot.openingLines?.length) return bot;
    if (!compiledBookCache.has(bot.id)) {
        compiledBookCache.set(bot.id, buildOpeningBookFromLines(bot.openingLines, ChessClass));
    }
    const compiled = compiledBookCache.get(bot.id);
    return {
        ...bot,
        openingBook: compiled.openingBook,
        bookPositions: compiled.bookPositions
    };
}

export function pickBotDialogue(bot, eventType, rng = Math.random) {
    if (!bot) return '';
    const pool = bot.dialogue?.[eventType];
    if (!Array.isArray(pool) || pool.length === 0) return '';
    return pool[Math.floor(rng() * pool.length)] || '';
}
