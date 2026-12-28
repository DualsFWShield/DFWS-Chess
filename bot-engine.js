// --- bot-engine.js ---
// Difficulty separation (Skill Level + UCI_Elo + MultiPV + calibrated blunders),
// 132-point behavioral & tactical analysis engine, opening book compilation,
// manual/PGN/Chess.com/Lichess custom bot builder, and DNA report generator.

export const DIFFICULTY_PROFILES = [
    {
        level: 1,
        name: 'Débutant (Novice)',
        elo: 250,
        skillLevel: 0,
        depth: 1,
        multiPV: 6,
        randomMoveChance: 0.42,
        blunderChance: 0.35,
        maxCpLoss: 650,
        temperature: 260,
        captureAwareness: 0.35,
        slowMover: 30,
        contempt: 0
    },
    {
        level: 2,
        name: 'Débutant (Apprenti)',
        elo: 450,
        skillLevel: 0,
        depth: 1,
        multiPV: 5,
        randomMoveChance: 0.24,
        blunderChance: 0.25,
        maxCpLoss: 460,
        temperature: 200,
        captureAwareness: 0.50,
        slowMover: 40,
        contempt: 0
    },
    {
        level: 3,
        name: 'Débutant',
        elo: 650,
        skillLevel: 1,
        depth: 2,
        multiPV: 5,
        randomMoveChance: 0.12,
        blunderChance: 0.18,
        maxCpLoss: 300,
        temperature: 145,
        captureAwareness: 0.65,
        slowMover: 50,
        contempt: 0
    },
    {
        level: 4,
        name: 'Intermédiaire (Bas)',
        elo: 900,
        skillLevel: 2,
        depth: 3,
        multiPV: 4,
        randomMoveChance: 0.05,
        blunderChance: 0.12,
        maxCpLoss: 190,
        temperature: 100,
        captureAwareness: 0.80,
        slowMover: 65,
        contempt: 0
    },
    {
        level: 5,
        name: 'Intermédiaire',
        elo: 1150,
        skillLevel: 4,
        depth: 4,
        multiPV: 4,
        randomMoveChance: 0.01,
        blunderChance: 0.07,
        maxCpLoss: 120,
        temperature: 70,
        captureAwareness: 0.90,
        slowMover: 80,
        contempt: 0
    },
    {
        level: 6,
        name: 'Intermédiaire (Haut)',
        elo: 1400,
        skillLevel: 7,
        uciLimitStrength: true,
        uciElo: 1400,
        depth: 6,
        multiPV: 3,
        randomMoveChance: 0,
        blunderChance: 0.03,
        maxCpLoss: 75,
        temperature: 45,
        captureAwareness: 0.95
    },
    {
        level: 7,
        name: 'Avancé',
        elo: 1700,
        skillLevel: 10,
        uciLimitStrength: true,
        uciElo: 1700,
        depth: 8,
        multiPV: 2,
        randomMoveChance: 0,
        blunderChance: 0,
        maxCpLoss: 40,
        temperature: 25,
        captureAwareness: 1.0
    },
    {
        level: 8,
        name: 'Expert',
        elo: 2000,
        skillLevel: 14,
        uciLimitStrength: true,
        uciElo: 2000,
        depth: 10,
        multiPV: 1,
        randomMoveChance: 0,
        blunderChance: 0,
        maxCpLoss: 18,
        temperature: 0,
        captureAwareness: 1.0
    },
    {
        level: 9,
        name: 'Maître',
        elo: 2400,
        skillLevel: 18,
        uciLimitStrength: true,
        uciElo: 2400,
        depth: 12,
        multiPV: 1,
        randomMoveChance: 0,
        blunderChance: 0,
        maxCpLoss: 8,
        temperature: 0,
        captureAwareness: 1.0
    },
    {
        level: 10,
        name: 'Grand Maître',
        elo: 3190,
        skillLevel: 20,
        uciLimitStrength: false,
        uciElo: 3190,
        depth: 15,
        multiPV: 1,
        randomMoveChance: 0,
        blunderChance: 0,
        maxCpLoss: 0,
        temperature: 0,
        captureAwareness: 1.0
    }
];

const PIECE_VALUES = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
const PIECE_NAMES_FR = {
    p: 'Pion',
    n: 'Cavalier',
    b: 'Fou',
    r: 'Tour',
    q: 'Dame',
    k: 'Roi'
};

export const MATE_PATTERN_LABELS = {
    backRank: 'Mat du couloir',
    smothered: 'Mat à l’étouffée',
    queenKiss: 'Baiser de la Dame',
    ladder: 'Mat de l’escalier',
    scholarsF7: 'Mat sur f7 / Berger',
    rookMate: 'Mat de la Tour',
    minorPieceMate: 'Mat de pièce mineure',
    pawnMate: 'Mat du Pion',
    mixed: 'Polyvalent'
};

export const MAX_BOOK_POSITIONS = 1200;
export const MAX_BOOK_PLY = 30;

// ===================================================================
// 132-POINT ANALYSIS CATALOG (12 CATEGORIES)
// ===================================================================

export const ANALYSIS_CATEGORIES = [
    { id: 'openings', label: 'Ouvertures', icon: 'fa-book-open' },
    { id: 'blunders', label: 'Gaffes & Blunders', icon: 'fa-triangle-exclamation' },
    { id: 'exchanges', label: 'Échanges & Trades', icon: 'fa-right-left' },
    { id: 'queen', label: 'Dame & Trades Dame', icon: 'fa-chess-queen' },
    { id: 'checkmates', label: 'Types de Mat', icon: 'fa-skull-crossbones' },
    { id: 'tactics', label: 'Tactique & Attaque', icon: 'fa-bolt' },
    { id: 'kingSafety', label: 'Sécurité du Roi', icon: 'fa-shield-halved' },
    { id: 'pawns', label: 'Structure de Pions', icon: 'fa-chess-pawn' },
    { id: 'pieces', label: 'Activité des Pièces', icon: 'fa-chess-knight' },
    { id: 'endgames', label: 'Finales', icon: 'fa-flag-checkered' },
    { id: 'profile', label: 'Profil & Résultats', icon: 'fa-chart-line' },
    { id: 'psychology', label: 'Psychologie & Rythme', icon: 'fa-brain' }
];

const pt = (id, category, label, unit, description) => ({ id, category, label, unit, description });

export const ANALYSIS_POINTS_CATALOG = [
    // 1. Openings (12)
    pt('openingWhitePrimary', 'openings', 'Ouverture principale (Blancs)', 'text', 'Ouverture la plus jouée avec les Blancs.'),
    pt('openingBlackPrimary', 'openings', 'Ouverture principale (Noirs)', 'text', 'Défense la plus jouée avec les Noirs.'),
    pt('openingDiversity', 'openings', 'Diversité d’ouvertures', 'pct', 'Variété du répertoire sur l’ensemble des parties.'),
    pt('e4Frequency', 'openings', 'Fréquence 1.e4', 'pct', 'Part des parties blanches débutées par 1.e4.'),
    pt('d4Frequency', 'openings', 'Fréquence 1.d4', 'pct', 'Part des parties blanches débutées par 1.d4.'),
    pt('flankOpeningRate', 'openings', 'Ouvertures de flanc', 'pct', 'Fréquence de c4, Nf3, g3, b3, f4 au premier coup.'),
    pt('gambitTendency', 'openings', 'Tendance aux gambits', 'pct', 'Propension à sacrifier un pion tôt pour l’initiative.'),
    pt('fianchettoRate', 'openings', 'Taux de fianchetto', 'pct', 'Fréquence du développement en b2/g2 ou b7/g7.'),
    pt('developmentSpeed', 'openings', 'Vitesse de développement', 'num', 'Pièces mineures développées avant le 10e coup.'),
    pt('openingPieceRepeatRate', 'openings', 'Coups répétés en ouverture', 'pct', 'Proportion de coups joués deux fois avec la même pièce avant le 10e coup.'),
    pt('bookDepthAvg', 'openings', 'Profondeur de répertoire', 'moves', 'Nombre moyen de coups joués dans les ouvertures connues.'),
    pt('symmetryBreakTempo', 'openings', 'Tempo de rupture symétrique', 'moves', 'Coup moyen où la partie sort de la symétrie.'),

    // 2. Blunders (12)
    pt('blunderRateOverall', 'blunders', 'Taux global de blunders', 'pct', 'Proportion de coups tactiquement dangereux ou pièces en prise.'),
    pt('openingBlunderRate', 'blunders', 'Blunders en ouverture', 'pct', 'Erreurs majeures commises avant le 10e coup.'),
    pt('middlegameBlunderRate', 'blunders', 'Blunders en milieu de jeu', 'pct', 'Erreurs majeures commises entre les coups 10 et 30.'),
    pt('endgameBlunderRate', 'blunders', 'Blunders en finale', 'pct', 'Erreurs majeures commises après le 30e coup ou matériel réduit.'),
    pt('hangingPieceRate', 'blunders', 'Pièces laissées en prise', 'pct', 'Coups laissant une pièce non-pion attaquée par plus faible ou non défendue.'),
    pt('hangingQueenRate', 'blunders', 'Dame exposée / en prise', 'pct', 'Moments où la Dame est laissée sous une attaque favorable adverse.'),
    pt('missedFreeCaptureRate', 'blunders', 'Prises gratuites manquées', 'pct', 'Occasions manquées de capturer une pièce adverse non défendue.'),
    pt('missedMateInOneRate', 'blunders', 'Mats en 1 manqués', 'pct', 'Occasions manquées de délivrer un échec et mat immédiat.'),
    pt('badTradeBlunderRate', 'blunders', 'Mauvais échanges', 'pct', 'Captures défavorables perdant du matériel immédiatement.'),
    pt('backRankVulnerability', 'blunders', 'Vulnérabilité du couloir', 'pct', 'Tours où le roi reste bloqué sur la 1re/8e rangée sans luft.'),
    pt('tacticalStability', 'blunders', 'Stabilité tactique', 'pct', 'Indice inverse du taux de gaffes (plus haut = plus fiable).'),
    pt('tiltAfterBlunderRate', 'blunders', 'Enchaînement d’erreurs (tilt)', 'pct', 'Probabilité de commettre une erreur juste après une première gaffe.'),

    // 3. Exchanges (12)
    pt('overallTradeRate', 'exchanges', 'Taux d’échanges global', 'pct', 'Part des captures correspondant à un échange de matériel équivalent.'),
    pt('minorPieceTradeRate', 'exchanges', 'Échanges de pièces mineures', 'pct', 'Part des captures impliquant Cavalier ↔ Fou ou identiques.'),
    pt('bishopForKnightRate', 'exchanges', 'Fou donné contre Cavalier', 'pct', 'Propension à échanger son Fou contre un Cavalier adverse.'),
    pt('knightForBishopRate', 'exchanges', 'Cavalier donné contre Fou', 'pct', 'Propension à échanger son Cavalier contre un Fou adverse.'),
    pt('rookTradeRate', 'exchanges', 'Échanges de Tours', 'pct', 'Taux de captures Tour contre Tour.'),
    pt('pawnTradeRate', 'exchanges', 'Échanges de Pions', 'pct', 'Part des échanges effectués entre Pions.'),
    pt('simplifyWhenAheadRate', 'exchanges', 'Simplifie avec avantage', 'pct', 'Taux d’échanges lorsque le joueur mène au matériel (+2 ou plus).'),
    pt('avoidTradesWhenBehindRate', 'exchanges', 'Évite trades en retard', 'pct', 'Taux de refus d’échange lorsque le joueur est mené (-2 ou moins).'),
    pt('tradeInitiationRate', 'exchanges', 'Initiation des échanges', 'pct', 'Fréquence à laquelle le joueur lance l’échange en premier.'),
    pt('exchangeSacrificeRate', 'exchanges', 'Sacrifices de qualité', 'pct', 'Fréquence des échanges Tour contre Fou/Cavalier.'),
    pt('pieceSacrificeRate', 'exchanges', 'Sacrifices de pièce', 'pct', 'Captures/coups où le joueur donne délibérément du matériel supérieur.'),
    pt('keepBishopPairRate', 'exchanges', 'Conservation paire de Fous', 'pct', 'Part des positions où les deux Fous sont préservés au milieu de jeu.'),

    // 4. Queen & Queen Trades (10)
    pt('queenTradeAcceptanceRate', 'queen', 'Acceptation trade de Dame', 'pct', 'Taux d’acceptation lorsque la Dame adverse propose l’échange.'),
    pt('queenTradeInitiationRate', 'queen', 'Initiation trade de Dame', 'pct', 'Fréquence des échanges de Dame provoqués par le joueur.'),
    pt('queenTradeDeclineRate', 'queen', 'Refus trade de Dame', 'pct', 'Fréquence où une offre d’échange de Dame est déclinée.'),
    pt('earlyQueenTradeRate', 'queen', 'Échange de Dame précoce', 'pct', 'Part des parties où les Dames quittent le plateau avant le 12e coup.'),
    pt('earlyQueenSortieRate', 'queen', 'Sortie précoce de Dame', 'pct', 'Déplacements de Dame effectués avant le 8e coup.'),
    pt('queenActivityRate', 'queen', 'Activité de la Dame', 'pct', 'Proportion de coups joués avec la Dame.'),
    pt('queenCentralizationRate', 'queen', 'Centralisation de la Dame', 'pct', 'Part des coups de Dame terminant dans le centre élargi.'),
    pt('queenCheckRate', 'queen', 'Échecs donnés par la Dame', 'pct', 'Part des échecs infligés avec la Dame.'),
    pt('queenSurvivalRate', 'queen', 'Survie de la Dame', 'pct', 'Part des parties terminées avec la Dame encore sur l’échiquier.'),
    pt('queenSideRaidRate', 'queen', 'Raids de Dame sur les ailes', 'pct', 'Incursions de Dame sur les colonnes a/b ou g/h.'),

    // 5. Checkmates (12)
    pt('preferredMatePattern', 'checkmates', 'Type de mat préféré', 'text', 'Schéma de mat le plus fréquent dans les victoires.'),
    pt('backRankMateRate', 'checkmates', 'Mats du couloir', 'pct', 'Part des mats délivrés sur la dernière rangée.'),
    pt('smotheredMateRate', 'checkmates', 'Mats à l’étouffée', 'pct', 'Part des mats délivrés par un Cavalier contre un roi bloqué.'),
    pt('queenKissMateRate', 'checkmates', 'Baisers de la Dame', 'pct', 'Part des mats où la Dame colle le roi soutenue par une pièce.'),
    pt('ladderMateRate', 'checkmates', 'Mats de l’escalier', 'pct', 'Part des mats délivrés avec deux pièces lourdes en lignes adjacentes.'),
    pt('scholarsF7MateRate', 'checkmates', 'Mats sur f7 / Berger', 'pct', 'Part des mats rapides visant la case f7/f2.'),
    pt('rookMateRate', 'checkmates', 'Mats de la Tour', 'pct', 'Part des mats finaux portés par une Tour.'),
    pt('minorPieceMateRate', 'checkmates', 'Mats de pièce mineure', 'pct', 'Part des mats finaux portés par un Fou ou Cavalier.'),
    pt('pawnMateRate', 'checkmates', 'Mats du Pion', 'pct', 'Part des mats délivrés directement par un Pion.'),
    pt('checkmateWinShare', 'checkmates', 'Victoires par mat', 'pct', 'Part des victoires obtenues par échec et mat.'),
    pt('checkmateLossShare', 'checkmates', 'Défaites par mat', 'pct', 'Part des défaites subies par échec et mat.'),
    pt('avgMateMoveNumber', 'checkmates', 'Coup moyen du mat', 'moves', 'Numéro moyen du coup où la partie se termine par mat.'),

    // 6. Tactics & Attack (12)
    pt('aggressionIndex', 'tactics', 'Indice d’agressivité', 'pct', 'Score composite mêlant prises, échecs, poussées et attaque du roi.'),
    pt('captureRate', 'tactics', 'Taux de captures', 'pct', 'Proportion totale de coups effectuant une prise.'),
    pt('checkRate', 'tactics', 'Taux d’échecs', 'pct', 'Proportion totale de coups donnant échec.'),
    pt('doubleCheckRate', 'tactics', 'Échecs doubles', 'pct', 'Fréquence des échecs doubles détectés.'),
    pt('forkCreationRate', 'tactics', 'Fourchettes tactiques', 'pct', 'Coups attaquant simultanément au moins deux pièces adverses de valeur.'),
    pt('pinUsageRate', 'tactics', 'Clouages créés', 'pct', 'Coups alignant une pièce glissante sur une pièce devant une plus forte.'),
    pt('skewerUsageRate', 'tactics', 'Enfilades créées', 'pct', 'Coups attaquant une pièce forte alignée devant une cible plus faible.'),
    pt('discoveredAttackRate', 'tactics', 'Attaques à la découverte', 'pct', 'Coups libérant une ligne d’attaque sur le roi ou une pièce majeure.'),
    pt('kingZoneAttackRate', 'tactics', 'Pression zone du roi', 'pct', 'Coups arrivant dans le carré autour du roi adverse.'),
    pt('forwardMoveRatio', 'tactics', 'Ratio de coups vers l’avant', 'pct', 'Proportion de coups progressant vers le camp adverse.'),
    pt('retreatRate', 'tactics', 'Taux de replis', 'pct', 'Proportion de coups reculant vers son propre camp.'),
    pt('forcingMoveRate', 'tactics', 'Taux de coups forcés', 'pct', 'Part des prises, échecs et menaces immédiates.'),

    // 7. King Safety (10)
    pt('castleRate', 'kingSafety', 'Taux de roque', 'pct', 'Part des parties où le joueur effectue un roque.'),
    pt('kingsideCastleRate', 'kingSafety', 'Petit roque (O-O)', 'pct', 'Part des parties avec petit roque.'),
    pt('queensideCastleRate', 'kingSafety', 'Grand roque (O-O-O)', 'pct', 'Part des parties avec grand roque.'),
    pt('oppositeSideCastlingRate', 'kingSafety', 'Roques opposés', 'pct', 'Part des parties avec attaque mutuelle en roques opposés.'),
    pt('avgCastleMove', 'kingSafety', 'Coup moyen du roque', 'moves', 'Numéro moyen du coup auquel le roque est effectué.'),
    pt('noCastleRate', 'kingSafety', 'Parties sans roque', 'pct', 'Part des parties où le roi n’a jamais roqué.'),
    pt('pawnShieldIntactRate', 'kingSafety', 'Bouclier de pions intact', 'pct', 'Solidité moyenne des pions protégeant le roi roqué.'),
    pt('luftCreationRate', 'kingSafety', 'Création de luft', 'pct', 'Fréquence d’ouverture d’une case d’échappatoire (h3/g3/h6/g6).'),
    pt('kingWalkRate', 'kingSafety', 'Marche du roi précoce', 'pct', 'Déplacements non-roques du roi avant le 15e coup.'),
    pt('kingSafetyUnderCheck', 'kingSafety', 'Résilience sous échec', 'pct', 'Capacité à neutraliser les échecs sans gaffe immédiate.'),

    // 8. Pawn Structure (12)
    pt('pawnMoveRate', 'pawns', 'Taux de coups de pion', 'pct', 'Proportion totale de coups joués avec les pions.'),
    pt('centerPawnControlRate', 'pawns', 'Contrôle pions du centre', 'pct', 'Présence moyenne des pions sur d4/e4/d5/e5.'),
    pt('extendedCenterControl', 'pawns', 'Centre élargi (pions)', 'pct', 'Contrôle des cases c3-f6 par la chaîne de pions.'),
    pt('kingsidePawnStormRate', 'pawns', 'Tempête de pions aile roi', 'pct', 'Poussées des pions f/g/h au-delà de la 4e/5e rangée.'),
    pt('queensidePawnStormRate', 'pawns', 'Tempête de pions aile dame', 'pct', 'Poussées des pions a/b/c au-delà de la 4e/5e rangée.'),
    pt('passedPawnCreationRate', 'pawns', 'Création de pions passés', 'pct', 'Part des parties où le joueur crée au moins un pion passé.'),
    pt('doubledPawnTolerance', 'pawns', 'Tolérance pions doublés', 'pct', 'Présence moyenne de pions doublés dans le camp du joueur.'),
    pt('isolatedPawnTolerance', 'pawns', 'Tolérance pions isolés', 'pct', 'Présence moyenne de pions isolés sans voisins.'),
    pt('pawnChainRate', 'pawns', 'Chaînes de pions', 'pct', 'Part des pions protégés par un autre pion.'),
    pt('pawnBreakRate', 'pawns', 'Ruptures de pions', 'pct', 'Poussées de pion attaquant directement un pion adverse.'),
    pt('enPassantRate', 'pawns', 'Prises en passant', 'pct', 'Fréquence des captures en passant.'),
    pt('spaceAdvantageRate', 'pawns', 'Avantage d’espace', 'pct', 'Part des pions avancés dans le camp adverse.'),

    // 9. Piece Activity (12)
    pt('knightUsageRate', 'pieces', 'Usage du Cavalier', 'pct', 'Part des coups effectués avec les Cavaliers.'),
    pt('bishopUsageRate', 'pieces', 'Usage du Fou', 'pct', 'Part des coups effectués avec les Fous.'),
    pt('rookUsageRate', 'pieces', 'Usage de la Tour', 'pct', 'Part des coups effectués avec les Tours.'),
    pt('queenUsageRate', 'pieces', 'Usage de la Dame', 'pct', 'Part des coups effectués avec la Dame.'),
    pt('kingUsageRate', 'pieces', 'Usage du Roi', 'pct', 'Part des coups effectués avec le Roi.'),
    pt('knightOutpostRate', 'pieces', 'Avant-postes de Cavalier', 'pct', 'Cavaliers installés sur des cases fortes (4e-6e rangée soutenus par pion).'),
    pt('knightRimRate', 'pieces', 'Cavaliers au bord', 'pct', 'Coups de Cavalier terminant sur les colonnes a ou h.'),
    pt('bishopLongDiagonalRate', 'pieces', 'Fous grande diagonale', 'pct', 'Coups de Fou visant les grandes diagonales a1-h8 ou h1-a8.'),
    pt('rookOpenFileRate', 'pieces', 'Tours colonne ouverte', 'pct', 'Coups de Tour placés sur une colonne ouverte ou semi-ouverte.'),
    pt('rookSeventhRankRate', 'pieces', 'Tours 7e/2e rangée', 'pct', 'Incursions de Tour sur la 7e rangée adverse.'),
    pt('rookDoublingRate', 'pieces', 'Doublement de Tours', 'pct', 'Alignement des deux Tours sur la même colonne ou rangée.'),
    pt('pieceCoordinationRate', 'pieces', 'Coordination des pièces', 'pct', 'Part des pièces majeures/mineures défendues par une alliée.'),

    // 10. Endgames (10)
    pt('endgameReachRate', 'endgames', 'Accès en finale', 'pct', 'Part des parties atteignant une finale (matériel réduit).'),
    pt('endgameWinRate', 'endgames', 'Victoires en finale', 'pct', 'Taux de réussite dans les parties qui atteignent la finale.'),
    pt('endgameKingActivity', 'endgames', 'Activité du roi en finale', 'pct', 'Part des coups de finale joués avec un roi actif/central.'),
    pt('promotionRate', 'endgames', 'Taux de promotion', 'pct', 'Part des parties comportant une promotion de pion.'),
    pt('underpromotionRate', 'endgames', 'Sous-promotions', 'pct', 'Part des promotions en Tour, Fou ou Cavalier.'),
    pt('passedPawnPushRate', 'endgames', 'Poussée de pion passé', 'pct', 'Priorité accordée à l’avancée des pions passés en finale.'),
    pt('oppositeColorBishopRate', 'endgames', 'Finales Fous opposés', 'pct', 'Fréquence des finales avec Fous de couleurs opposées.'),
    pt('rookEndgameRate', 'endgames', 'Finales de Tours', 'pct', 'Part des finales dominées par les Tours.'),
    pt('conversionRateWhenAhead', 'endgames', 'Conversion d’avantage', 'pct', 'Taux de victoire après avoir atteint +3 ou plus de matériel.'),
    pt('comebackRateWhenBehind', 'endgames', 'Remontadas (comeback)', 'pct', 'Taux de victoire ou nulle après avoir été à -3 ou moins.'),

    // 11. Game Profile & Results (10)
    pt('avgGameLengthMoves', 'profile', 'Longueur moyenne', 'moves', 'Nombre moyen de coups complets par partie.'),
    pt('miniatureWinRate', 'profile', 'Victoires miniatures (<20)', 'pct', 'Victoires conclues en moins de 20 coups.'),
    pt('marathonGameRate', 'profile', 'Parties marathons (>50)', 'pct', 'Parties dépassant les 50 coups complets.'),
    pt('whiteWinRate', 'profile', 'Réussite avec Blancs', 'pct', 'Pourcentage de victoires avec les Blancs.'),
    pt('blackWinRate', 'profile', 'Réussite avec Noirs', 'pct', 'Pourcentage de victoires avec les Noirs.'),
    pt('drawRate', 'profile', 'Taux de nulles', 'pct', 'Part des parties terminées par la nulle.'),
    pt('stalemateTrapRate', 'profile', 'Répétitions / Pat', 'pct', 'Fréquence des fins par pat ou ressources de défense.'),
    pt('repetitionRate', 'profile', 'Parties répétées', 'pct', 'Part des parties contenant une position répétée.'),
    pt('resignationThreshold', 'profile', 'Seuil d’abandon estimé', 'num', 'Déficit matériel moyen lors d’une défaite sans mat.'),
    pt('fightingSpiritIndex', 'profile', 'Esprit combatif', 'pct', 'Score mesurant la ténacité à jouer longtemps sans abandonner tôt.'),

    // 12. Psychology & Rhythm (8)
    pt('kingsidePlayShare', 'psychology', 'Jeu aile roi', 'pct', 'Part des coups dirigés vers les colonnes f/g/h.'),
    pt('queensidePlayShare', 'psychology', 'Jeu aile dame', 'pct', 'Part des coups dirigés vers les colonnes a/b/c.'),
    pt('centerPlayShare', 'psychology', 'Jeu au centre', 'pct', 'Part des coups dirigés vers les colonnes d/e.'),
    pt('quietMoveRate', 'psychology', 'Coups calmes', 'pct', 'Part des coups positionnels sans prise ni échec.'),
    pt('waitingMoveRate', 'psychology', 'Coups de patience', 'pct', 'Petits déplacements de préparation ou consolidation.'),
    pt('recaptureSpeedImmediacy', 'psychology', 'Reprises immédiates', 'pct', 'Propension à reprendre immédiatement après une capture adverse.'),
    pt('zwischenzugRate', 'psychology', 'Coups intermédiaires', 'pct', 'Fréquence de retarder une reprise par un échec ou une prise.'),
    pt('consistencyIndex', 'psychology', 'Régularité globale', 'pct', 'Constance du niveau et des tendances entre les parties.')
];

// ===================================================================
// DIFFICULTY & UCI CALIBRATION
// ===================================================================

export function getDifficultyProfile(level) {
    const idx = Math.max(1, Math.min(10, Math.round(Number(level) || 4))) - 1;
    return DIFFICULTY_PROFILES[idx];
}

export function eloToDifficultyLevel(elo) {
    const n = Number(elo);
    if (!Number.isFinite(n) || n <= 0) return 4;
    let best = DIFFICULTY_PROFILES[0];
    let bestDiff = Math.abs(n - best.elo);
    for (const p of DIFFICULTY_PROFILES) {
        const diff = Math.abs(n - p.elo);
        if (diff < bestDiff) {
            best = p;
            bestDiff = diff;
        }
    }
    return best.level;
}

export function getEngineConfigForBot(bot, fallbackLevel = 4) {
    if (!bot || bot.id === 'stockfish' || (!bot.specialMode && !Number.isFinite(Number(bot.rating)))) {
        const profile = getDifficultyProfile(fallbackLevel);
        return {
            ...profile,
            movetime: profile.depth >= 12 ? 1100 : 800,
            effectiveElo: profile.elo,
            blunderMultiplier: 1.0
        };
    }

    if (bot.specialMode) {
        const fastSpecial = ['selfmate', 'blunder', 'pacifist'].includes(bot.specialMode);
        const elo = Math.max(100, Math.min(3400, Math.round(Number(bot.rating) || 1800)));
        return {
            ...getDifficultyProfile(eloToDifficultyLevel(elo)),
            skillLevel: 20,
            uciLimitStrength: false,
            uciElo: 3190,
            depth: fastSpecial ? 7 : 10,
            multiPV: 10,
            movetime: 900,
            randomMoveChance: 0,
            blunderChance: 0,
            maxCpLoss: 0,
            temperature: 0,
            effectiveElo: elo,
            specialMode: bot.specialMode
        };
    }

    const elo = Math.max(200, Math.min(3400, Math.round(Number(bot.rating))));
    const baseLevel = eloToDifficultyLevel(elo);
    const base = getDifficultyProfile(baseLevel);

    let skillLevel = base.skillLevel;
    let depth = base.depth;
    let multiPV = Math.max(base.multiPV, bot.style ? 4 : 1);
    let uciLimitStrength = elo >= 1320 && elo < 2900;
    let uciElo = Math.max(1320, Math.min(3190, elo));
    let randomMoveChance = base.randomMoveChance;
    let blunderChance = base.blunderChance;
    let maxCpLoss = base.maxCpLoss;
    let temperature = base.temperature;

    if (elo <= 350) {
        skillLevel = 0; depth = 1; multiPV = 6; randomMoveChance = 0.42; blunderChance = 0.36; maxCpLoss = 650; temperature = 260;
    } else if (elo <= 550) {
        skillLevel = 0; depth = 1; multiPV = 5; randomMoveChance = 0.25; blunderChance = 0.27; maxCpLoss = 480; temperature = 210;
    } else if (elo <= 800) {
        skillLevel = 1; depth = 2; multiPV = 5; randomMoveChance = 0.12; blunderChance = 0.19; maxCpLoss = 320; temperature = 150;
    } else if (elo <= 1050) {
        skillLevel = 2; depth = 3; multiPV = 5; randomMoveChance = 0.05; blunderChance = 0.13; maxCpLoss = 210; temperature = 105;
    } else if (elo <= 1320) {
        skillLevel = 4; depth = 4; multiPV = 4; randomMoveChance = 0.01; blunderChance = 0.08; maxCpLoss = 135; temperature = 72;
    } else if (elo <= 1650) {
        skillLevel = 8; depth = 6; multiPV = 4; randomMoveChance = 0; blunderChance = 0.04; maxCpLoss = 85; temperature = 48;
    } else if (elo <= 1950) {
        skillLevel = 11; depth = 8; multiPV = 4; randomMoveChance = 0; blunderChance = 0.015; maxCpLoss = 55; temperature = 32;
    } else if (elo <= 2250) {
        skillLevel = 15; depth = 10; multiPV = 3; randomMoveChance = 0; blunderChance = 0; maxCpLoss = 30; temperature = 22;
    } else if (elo <= 2650) {
        skillLevel = 18; depth = 12; multiPV = 3; randomMoveChance = 0; blunderChance = 0; maxCpLoss = 16; temperature = 18;
    } else if (elo < 2900) {
        skillLevel = 19; depth = 13; multiPV = 2; randomMoveChance = 0; blunderChance = 0; maxCpLoss = 10; temperature = 0;
    } else {
        skillLevel = 20; depth = 15; multiPV = 1; uciLimitStrength = false; randomMoveChance = 0; blunderChance = 0; maxCpLoss = 0; temperature = 0;
    }

    return {
        ...base,
        level: baseLevel,
        skillLevel,
        uciLimitStrength,
        uciElo,
        depth,
        multiPV,
        movetime: elo >= 2400 ? 1100 : 800,
        randomMoveChance,
        blunderChance,
        maxCpLoss,
        temperature,
        effectiveElo: elo
    };
}

// ===================================================================
// LOW-LEVEL BOARD & POSITION HELPERS (FAST PURE 8x8 SCAN)
// ===================================================================

export function simplifyFenKey(fen) {
    if (!fen || typeof fen !== 'string') return '';
    return fen.split(' ').slice(0, 4).join(' ');
}

export function moveToUci(move) {
    if (!move) return '';
    if (typeof move === 'string') return move.toLowerCase();
    return (move.from + move.to + (move.promotion || '')).toLowerCase();
}

function algToRC(alg) {
    if (!alg || alg.length < 2) return null;
    const c = alg.charCodeAt(0) - 97;
    const rank = parseInt(alg[1], 10);
    if (c < 0 || c > 7 || !Number.isFinite(rank) || rank < 1 || rank > 8) return null;
    return { r: 8 - rank, c };
}

function parseFenBoard(fen) {
    if (!fen || typeof fen !== 'string') return null;
    const placement = fen.split(' ')[0];
    if (!placement) return null;
    const rows = placement.split('/');
    if (rows.length !== 8) return null;
    const board = [];
    for (let r = 0; r < 8; r++) {
        const row = [];
        for (const ch of rows[r]) {
            if (ch >= '1' && ch <= '8') {
                const count = parseInt(ch, 10);
                for (let k = 0; k < count; k++) row.push(null);
            } else {
                const lower = ch.toLowerCase();
                if (!'pnbrqk'.includes(lower)) return null;
                row.push({ type: lower, color: ch === lower ? 'b' : 'w' });
            }
        }
        if (row.length !== 8) return null;
        board.push(row);
    }
    return board;
}

function cloneBoard(board) {
    return board.map(row => row.map(cell => (cell ? { ...cell } : null)));
}

function applyMoveToBoard(board, move) {
    const next = cloneBoard(board);
    const f = algToRC(move.from);
    const t = algToRC(move.to);
    if (!f || !t) return next;
    const piece = next[f.r][f.c];
    next[f.r][f.c] = null;
    if (!piece) return next;
    const flags = String(move.flags || '');
    if (flags.includes('e')) {
        next[f.r][t.c] = null;
    }
    if (flags.includes('k')) {
        next[f.r][5] = next[f.r][7];
        next[f.r][7] = null;
    } else if (flags.includes('q')) {
        next[f.r][3] = next[f.r][0];
        next[f.r][0] = null;
    }
    next[t.r][t.c] = {
        type: move.promotion ? String(move.promotion).toLowerCase() : piece.type,
        color: piece.color
    };
    return next;
}

function getMaterialCounts(board) {
    const w = { p: 0, n: 0, b: 0, r: 0, q: 0, k: 0, total: 0, nonPawn: 0 };
    const b = { p: 0, n: 0, b: 0, r: 0, q: 0, k: 0, total: 0, nonPawn: 0 };
    for (let r = 0; r < 8; r++) {
        for (let c = 0; c < 8; c++) {
            const p = board[r][c];
            if (!p) continue;
            const target = p.color === 'w' ? w : b;
            target[p.type]++;
            const v = PIECE_VALUES[p.type] || 0;
            target.total += v;
            if (p.type !== 'p' && p.type !== 'k') target.nonPawn += v;
        }
    }
    return { w, b };
}

function findKingRC(board, color) {
    for (let r = 0; r < 8; r++) {
        for (let c = 0; c < 8; c++) {
            const p = board[r][c];
            if (p && p.color === color && p.type === 'k') return { r, c };
        }
    }
    return null;
}

const KNIGHT_DIRS = [[-2, -1], [-2, 1], [-1, -2], [-1, 2], [1, -2], [1, 2], [2, -1], [2, 1]];
const KING_DIRS = [[-1, -1], [-1, 0], [-1, 1], [0, -1], [0, 1], [1, -1], [1, 0], [1, 1]];
const ORTH_DIRS = [[-1, 0], [1, 0], [0, -1], [0, 1]];
const DIAG_DIRS = [[-1, -1], [-1, 1], [1, -1], [1, 1]];

function inBounds(r, c) {
    return r >= 0 && r < 8 && c >= 0 && c < 8;
}

export function getSquareAttackers(board, r, c, byColor) {
    const attackers = [];
    // Pawns
    const pawnRow = byColor === 'w' ? r + 1 : r - 1;
    if (inBounds(pawnRow, c - 1)) {
        const p = board[pawnRow][c - 1];
        if (p && p.color === byColor && p.type === 'p') attackers.push({ r: pawnRow, c: c - 1, type: 'p' });
    }
    if (inBounds(pawnRow, c + 1)) {
        const p = board[pawnRow][c + 1];
        if (p && p.color === byColor && p.type === 'p') attackers.push({ r: pawnRow, c: c + 1, type: 'p' });
    }
    // Knights
    for (const [dr, dc] of KNIGHT_DIRS) {
        const nr = r + dr, nc = c + dc;
        if (!inBounds(nr, nc)) continue;
        const p = board[nr][nc];
        if (p && p.color === byColor && p.type === 'n') attackers.push({ r: nr, c: nc, type: 'n' });
    }
    // King
    for (const [dr, dc] of KING_DIRS) {
        const nr = r + dr, nc = c + dc;
        if (!inBounds(nr, nc)) continue;
        const p = board[nr][nc];
        if (p && p.color === byColor && p.type === 'k') attackers.push({ r: nr, c: nc, type: 'k' });
    }
    // Orthogonal sliders (Rook / Queen)
    for (const [dr, dc] of ORTH_DIRS) {
        let nr = r + dr, nc = c + dc;
        while (inBounds(nr, nc)) {
            const p = board[nr][nc];
            if (p) {
                if (p.color === byColor && (p.type === 'r' || p.type === 'q')) {
                    attackers.push({ r: nr, c: nc, type: p.type });
                }
                break;
            }
            nr += dr; nc += dc;
        }
    }
    // Diagonal sliders (Bishop / Queen)
    for (const [dr, dc] of DIAG_DIRS) {
        let nr = r + dr, nc = c + dc;
        while (inBounds(nr, nc)) {
            const p = board[nr][nc];
            if (p) {
                if (p.color === byColor && (p.type === 'b' || p.type === 'q')) {
                    attackers.push({ r: nr, c: nc, type: p.type });
                }
                break;
            }
            nr += dr; nc += dc;
        }
    }
    return attackers;
}

function getPieceAttacksFrom(board, r, c, piece) {
    const targets = [];
    if (!piece) return targets;
    if (piece.type === 'n') {
        for (const [dr, dc] of KNIGHT_DIRS) {
            const nr = r + dr, nc = c + dc;
            if (inBounds(nr, nc)) targets.push({ r: nr, c: nc, piece: board[nr][nc] });
        }
    } else if (piece.type === 'p') {
        const nr = piece.color === 'w' ? r - 1 : r + 1;
        if (inBounds(nr, c - 1)) targets.push({ r: nr, c: c - 1, piece: board[nr][c - 1] });
        if (inBounds(nr, c + 1)) targets.push({ r: nr, c: c + 1, piece: board[nr][c + 1] });
    } else {
        const dirs = piece.type === 'b' ? DIAG_DIRS : piece.type === 'r' ? ORTH_DIRS : piece.type === 'q' ? [...ORTH_DIRS, ...DIAG_DIRS] : [];
        for (const [dr, dc] of dirs) {
            let nr = r + dr, nc = c + dc;
            while (inBounds(nr, nc)) {
                const p = board[nr][nc];
                targets.push({ r: nr, c: nc, piece: p });
                if (p) break;
                nr += dr; nc += dc;
            }
        }
    }
    return targets;
}

function detectForkPinSkewer(boardAfter, move) {
    const to = algToRC(move.to);
    if (!to) return { fork: false, pin: false, skewer: false };
    const piece = boardAfter[to.r][to.c];
    if (!piece) return { fork: false, pin: false, skewer: false };
    const opp = piece.color === 'w' ? 'b' : 'w';
    const myVal = PIECE_VALUES[piece.type] || 0;

    // Fork: attacking 2+ enemy pieces worth more than attacker or King/Queen/Rook
    const attacks = getPieceAttacksFrom(boardAfter, to.r, to.c, piece);
    const highTargets = attacks.filter(t => {
        if (!t.piece || t.piece.color !== opp) return false;
        const tv = t.piece.type === 'k' ? 100 : (PIECE_VALUES[t.piece.type] || 0);
        return tv >= 3 && (t.piece.type === 'k' || tv > myVal || getSquareAttackers(boardAfter, t.r, t.c, opp).length === 0);
    });
    const fork = highTargets.length >= 2;

    // Pin / Skewer along sliding rays
    let pin = false;
    let skewer = false;
    const dirs = piece.type === 'b' ? DIAG_DIRS : piece.type === 'r' ? ORTH_DIRS : piece.type === 'q' ? [...ORTH_DIRS, ...DIAG_DIRS] : [];
    for (const [dr, dc] of dirs) {
        let nr = to.r + dr, nc = to.c + dc;
        let first = null;
        while (inBounds(nr, nc)) {
            const p = boardAfter[nr][nc];
            if (p) {
                if (p.color === opp) {
                    if (!first) first = p;
                    else {
                        const v1 = first.type === 'k' ? 100 : (PIECE_VALUES[first.type] || 0);
                        const v2 = p.type === 'k' ? 100 : (PIECE_VALUES[p.type] || 0);
                        if (v2 > v1 && v2 >= 5) pin = true;
                        else if (v1 > v2 && v1 >= 5 && v2 >= 3) skewer = true;
                        break;
                    }
                } else {
                    break;
                }
            }
            nr += dr; nc += dc;
        }
    }
    return { fork, pin, skewer };
}

function classifyCheckmatePattern(boardAfter, move, ply = 0) {
    const moverColor = move.color;
    const oppColor = moverColor === 'w' ? 'b' : 'w';
    const kingRC = findKingRC(boardAfter, oppColor);
    const to = algToRC(move.to);
    const moverType = (move.piece || '').toLowerCase();

    if (!kingRC || !to) return 'mixed';

    // Scholar's / f7 mate
    if (ply <= 20 && (move.to === 'f7' || move.to === 'f2')) {
        return 'scholarsF7';
    }
    // Pawn mate
    if (moverType === 'p') return 'pawnMate';

    // Smothered mate: knight gives mate and all 8 surrounding squares are blocked by own pieces or edge
    if (moverType === 'n') {
        let blocked = true;
        for (const [dr, dc] of KING_DIRS) {
            const nr = kingRC.r + dr, nc = kingRC.c + dc;
            if (!inBounds(nr, nc)) continue;
            const p = boardAfter[nr][nc];
            if (!p || p.color !== oppColor) { blocked = false; break; }
        }
        if (blocked) return 'smothered';
        return 'minorPieceMate';
    }

    if (moverType === 'b') return 'minorPieceMate';

    // Queen kiss: queen adjacent to king and supported
    if (moverType === 'q' && Math.abs(to.r - kingRC.r) <= 1 && Math.abs(to.c - kingRC.c) <= 1) {
        return 'queenKiss';
    }

    // Back-rank mate: king on 1st/8th rank mated by Rook or Queen along that rank, trapped by own pawns
    const backRow = oppColor === 'w' ? 7 : 0;
    const shieldRow = oppColor === 'w' ? 6 : 1;
    if ((moverType === 'r' || moverType === 'q') && kingRC.r === backRow && to.r === backRow) {
        let shieldCount = 0;
        for (let dc = -1; dc <= 1; dc++) {
            const sc = kingRC.c + dc;
            if (!inBounds(shieldRow, sc)) continue;
            const p = boardAfter[shieldRow][sc];
            if (p && p.color === oppColor && p.type === 'p') shieldCount++;
        }
        if (shieldCount >= 2) return 'backRank';
    }

    // Ladder mate: 2 heavy pieces on adjacent files/ranks boxing the king on an edge
    if (moverType === 'r' || moverType === 'q') {
        let heavies = 0;
        let adjLine = false;
        const onRankEdge = kingRC.r === 0 || kingRC.r === 7;
        const onFileEdge = kingRC.c === 0 || kingRC.c === 7;
        for (let r = 0; r < 8; r++) {
            for (let c = 0; c < 8; c++) {
                const p = boardAfter[r][c];
                if (p && p.color === moverColor && (p.type === 'r' || p.type === 'q')) {
                    heavies++;
                    if (onRankEdge && Math.abs(r - kingRC.r) === 1) adjLine = true;
                    if (onFileEdge && Math.abs(c - kingRC.c) === 1) adjLine = true;
                }
            }
        }
        if (heavies >= 2 && adjLine && (onRankEdge || onFileEdge)) return 'ladder';
    }

    if (moverType === 'r') return 'rookMate';
    return 'queenKiss';
}

function evaluatePawnStructure(board, color) {
    const opp = color === 'w' ? 'b' : 'w';
    const myFiles = Array.from({ length: 8 }, () => []);
    const oppFiles = Array.from({ length: 8 }, () => []);
    let total = 0;
    let centerCount = 0;
    let extendedCenter = 0;
    let spaceCount = 0;
    let chainCount = 0;

    for (let r = 0; r < 8; r++) {
        for (let c = 0; c < 8; c++) {
            const p = board[r][c];
            if (!p || p.type !== 'p') continue;
            if (p.color === color) {
                total++;
                myFiles[c].push(r);
                const rank = 8 - r;
                if ((c === 3 || c === 4) && (rank === 4 || rank === 5)) centerCount++;
                if (c >= 2 && c <= 5 && rank >= 3 && rank <= 6) extendedCenter++;
                if ((color === 'w' && rank >= 5) || (color === 'b' && rank <= 4)) spaceCount++;
                // Pawn chain: protected by friendly pawn diagonally behind
                const backRow = color === 'w' ? r + 1 : r - 1;
                const defended = (inBounds(backRow, c - 1) && board[backRow][c - 1]?.color === color && board[backRow][c - 1]?.type === 'p') ||
                    (inBounds(backRow, c + 1) && board[backRow][c + 1]?.color === color && board[backRow][c + 1]?.type === 'p');
                if (defended) chainCount++;
            } else {
                oppFiles[c].push(r);
            }
        }
    }

    let doubled = 0;
    let isolated = 0;
    let passed = 0;
    for (let c = 0; c < 8; c++) {
        if (myFiles[c].length > 1) doubled += myFiles[c].length - 1;
        if (myFiles[c].length > 0) {
            const hasNeighbor = (c > 0 && myFiles[c - 1].length > 0) || (c < 7 && myFiles[c + 1].length > 0);
            if (!hasNeighbor) isolated += myFiles[c].length;
            for (const r of myFiles[c]) {
                let blocked = false;
                for (let nc = Math.max(0, c - 1); nc <= Math.min(7, c + 1); nc++) {
                    for (const or of oppFiles[nc]) {
                        if (color === 'w' ? or < r : or > r) { blocked = true; break; }
                    }
                    if (blocked) break;
                }
                if (!blocked) passed++;
            }
        }
    }

    return { total, centerCount, extendedCenter, spaceCount, chainCount, doubled, isolated, passed };
}

function isFileOpenOrSemiOpen(board, c, color) {
    let myPawn = false;
    let oppPawn = false;
    for (let r = 0; r < 8; r++) {
        const p = board[r][c];
        if (p && p.type === 'p') {
            if (p.color === color) myPawn = true;
            else oppPawn = true;
        }
    }
    if (!myPawn && !oppPawn) return 'open';
    if (!myPawn) return 'semi';
    return 'closed';
}

function isQueenTradeOffered(board, moverColor) {
    const opp = moverColor === 'w' ? 'b' : 'w';
    for (let r = 0; r < 8; r++) {
        for (let c = 0; c < 8; c++) {
            const p = board[r][c];
            if (p && p.color === moverColor && p.type === 'q') {
                const att = getSquareAttackers(board, r, c, opp);
                if (att.some(a => a.type === 'q')) return true;
            }
        }
    }
    return false;
}

function detectBackRankVulnerability(board, color) {
    const backRow = color === 'w' ? 7 : 0;
    const shieldRow = color === 'w' ? 6 : 1;
    const kingRC = findKingRC(board, color);
    if (!kingRC || kingRC.r !== backRow) return false;
    let blocked = 0;
    for (let dc = -1; dc <= 1; dc++) {
        const sc = kingRC.c + dc;
        if (!inBounds(shieldRow, sc)) { blocked++; continue; }
        const p = board[shieldRow][sc];
        if (p && p.color === color && p.type === 'p') blocked++;
    }
    return blocked >= 3;
}

function isSimpleBlunderHeuristic(boardAfter, movedSquare, moverColor) {
    const rc = algToRC(movedSquare);
    if (!rc) return false;
    const piece = boardAfter[rc.r][rc.c];
    if (!piece || piece.type === 'p' || piece.type === 'k') return false;
    const opp = moverColor === 'w' ? 'b' : 'w';
    const val = PIECE_VALUES[piece.type] || 0;
    const attackers = getSquareAttackers(boardAfter, rc.r, rc.c, opp);
    if (attackers.length === 0) return false;
    for (const att of attackers) {
        if ((PIECE_VALUES[att.type] || 0) < val) return true;
    }
    const defenders = getSquareAttackers(boardAfter, rc.r, rc.c, moverColor);
    return defenders.length === 0;
}

// ===================================================================
// MULTIPV PARSING & BOOK LOOKUP
// ===================================================================

export function parseMultiPVInfo(line) {
    if (!line || typeof line !== 'string' || !line.startsWith('info ')) return null;
    if (line.includes('lowerbound') || line.includes('upperbound')) return null;

    const pvMatch = line.match(/\bpv\s+([a-h][1-8][a-h][1-8][qrbn]?)/);
    if (!pvMatch) return null;

    const depthMatch = line.match(/\bdepth\s+(\d+)/);
    const multiPvMatch = line.match(/\bmultipv\s+(\d+)/);
    const mateMatch = line.match(/\bscore mate\s+(-?\d+)/);
    const cpMatch = line.match(/\bscore cp\s+(-?\d+)/);

    let cp = 0;
    let mate = null;
    if (mateMatch) {
        mate = parseInt(mateMatch[1], 10);
        cp = mate > 0 ? (10000 - Math.min(99, mate) * 10) : (-10000 + Math.min(99, Math.abs(mate)) * 10);
    } else if (cpMatch) {
        cp = parseInt(cpMatch[1], 10);
    } else {
        return null;
    }

    return {
        uci: pvMatch[1].toLowerCase(),
        cp,
        mate,
        depth: depthMatch ? parseInt(depthMatch[1], 10) : 0,
        multipv: multiPvMatch ? parseInt(multiPvMatch[1], 10) : 1
    };
}

export function pickBookMove(openingBook, positionKey, rng = Math.random, adherence = 0.85) {
    if (!openingBook || !positionKey) return null;
    const entry = openingBook[positionKey];
    if (!entry || typeof entry !== 'object') return null;

    const moves = Object.entries(entry).filter(([, count]) => count > 0);
    if (moves.length === 0) return null;
    if (rng() > adherence) return null;

    const total = moves.reduce((acc, [, c]) => acc + c, 0);
    let pick = rng() * total;
    for (const [uci, count] of moves) {
        pick -= count;
        if (pick <= 0) return uci;
    }
    return moves[0][0];
}

// ===================================================================
// BEHAVIORAL STYLE BIAS & BOT MOVE SELECTION
// ===================================================================

export function scoreStyleBias(moveObj, style, ply = 0, context = null) {
    if (!moveObj || !style) return 0;
    let bias = 0;

    const agg = Number(style.aggression ?? 0.5);
    const capRate = Number(style.captureRate ?? 0.25);
    const tradeTend = Number(style.tradeTendency ?? 0.5);
    const castleEarly = Number(style.castleEarlyRate ?? 0.5);
    const queenEarly = Number(style.earlyQueenSortieRate ?? style.queenEarlyRate ?? 0.2);
    const pawnPush = Number(style.pawnPushRate ?? 0.3);

    const qAccept = Number(style.queenTradeAcceptance ?? style.queenTradeAcceptanceRate ?? 0.5);
    const qInit = Number(style.queenTradeInitiation ?? style.queenTradeInitiationRate ?? 0.3);
    const simplifyAhead = Number(style.simplifyWhenAhead ?? style.simplifyWhenAheadRate ?? 0.55);
    const avoidBehind = Number(style.avoidTradesWhenBehind ?? style.avoidTradesWhenBehindRate ?? 0.55);
    const bForN = Number(style.bishopForKnightRate ?? 0.5);
    const nForB = Number(style.knightForBishopRate ?? 0.5);
    const kingZoneRate = Number(style.kingZoneAttackRate ?? 0.35);
    const ksCastle = Number(style.kingsideCastleRate ?? 0.65);
    const qsCastle = Number(style.queensideCastleRate ?? 0.15);
    const noCastle = Number(style.noCastleRate ?? 0.1);
    const rookOpen = Number(style.rookOpenFileRate ?? 0.4);
    const outpostRate = Number(style.knightOutpostRate ?? 0.35);
    const egKing = Number(style.endgameKingActivity ?? 0.5);
    const stormRate = Number(style.pawnStormRate ?? 0.25);
    const sacRate = Number(style.sacrificeRate ?? 0.05);
    const forwardPref = Number(style.forwardMoveRatio ?? 0.55);
    const ksShare = Number(style.kingsidePlayShare ?? 0.35);
    const qsShare = Number(style.queensidePlayShare ?? 0.28);
    const centerShare = Number(style.centerPlayShare ?? 0.37);
    const preferredMate = style.preferredMatePattern || 'mixed';

    const san = String(moveObj.san || '');
    const flags = String(moveObj.flags || '');
    const isCheck = san.includes('+') || san.includes('#');
    const isMate = san.includes('#');
    const isCapture = !!moveObj.captured;
    const isCastleK = flags.includes('k');
    const isCastleQ = flags.includes('q');
    const isCastle = isCastleK || isCastleQ;
    const pieceType = (moveObj.piece || '').toLowerCase();
    const capturedType = (moveObj.captured || '').toLowerCase();
    const moverColor = moveObj.color || 'w';

    const board = context?.board || (context?.fen ? parseFenBoard(context.fen) : null);
    const toRC = algToRC(moveObj.to);
    const fromRC = algToRC(moveObj.from);

    let materialDiff = context?.materialDiff;
    if (materialDiff === undefined && board) {
        const mc = getMaterialCounts(board);
        materialDiff = moverColor === 'w' ? (mc.w.total - mc.b.total) : (mc.b.total - mc.w.total);
    }
    const isEndgame = board ? (() => {
        const mc = getMaterialCounts(board);
        return (mc.w.nonPawn + mc.b.nonPawn) <= 22 || (mc.w.q === 0 && mc.b.q === 0);
    })() : ply >= 50;

    // Checks & Aggression
    if (isCheck) {
        bias += (agg - 0.35) * 42;
    }

    // Queen Trade Acceptance / Refusal / Initiation (strong Chess.com-style trait)
    if (isCapture && pieceType === 'q' && capturedType === 'q') {
        const offered = context?.queenOffered ?? false;
        if (offered) {
            bias += (qAccept - 0.5) * 95;
        } else {
            bias += (qInit - 0.4) * 78;
        }
        if (ply <= 24 && qAccept < 0.35) bias -= 28;
    } else if (context?.queenOffered && pieceType === 'q' && !isCapture) {
        // Declining an offered queen trade by retreating the queen
        bias += (0.5 - qAccept) * 65;
    }

    // Captures & Material-aware Exchanges
    if (isCapture) {
        const capVal = PIECE_VALUES[capturedType] || 0;
        const attVal = PIECE_VALUES[pieceType] || 0;
        bias += (capRate - 0.24) * 44;

        if (capVal === attVal && capVal > 0 && pieceType !== 'q') {
            bias += (tradeTend - 0.45) * 34;
            if (materialDiff !== undefined && materialDiff >= 2) {
                bias += (simplifyAhead - 0.5) * 45;
            } else if (materialDiff !== undefined && materialDiff <= -2) {
                bias -= (avoidBehind - 0.45) * 48;
            }
        }
        // Bishop vs Knight trade preferences
        if (pieceType === 'b' && capturedType === 'n') bias += (bForN - 0.5) * 32;
        if (pieceType === 'n' && capturedType === 'b') bias += (nForB - 0.5) * 32;

        // Sacrifices (attVal > capVal by >= 2)
        if (attVal - capVal >= 2 && sacRate >= 0.08) {
            bias += (sacRate - 0.05) * 55;
        }
    }

    // Castling timing & side preference
    if (isCastle) {
        if (ply <= 26) bias += (castleEarly - 0.4) * 42;
        if (isCastleK) bias += (ksCastle - 0.5) * 28;
        if (isCastleQ) bias += (qsCastle - 0.2) * 34;
        if (noCastle >= 0.5) bias -= 30;
    }

    // Early Queen sortie (e.g., Nelson loves Qh5/Qf3 early!)
    if (pieceType === 'q' && ply <= 16) {
        bias += (queenEarly - 0.25) * 62;
    }

    // Forward advance & Pawn pushes / storms
    if (fromRC && toRC) {
        const advance = moverColor === 'w' ? (fromRC.r - toRC.r) : (toRC.r - fromRC.r);
        if (advance > 0) bias += (forwardPref - 0.5) * 18;
        else if (advance < 0) bias -= (forwardPref - 0.5) * 14;

        if (pieceType === 'p' && advance >= 1) {
            bias += (pawnPush - 0.3) * 22;
            const destRank = 8 - toRC.r;
            const onWing = toRC.c >= 5 || toRC.c <= 2;
            const advancedRank = moverColor === 'w' ? destRank >= 4 : destRank <= 5;
            if (onWing && advancedRank) bias += (stormRate - 0.25) * 26;
        }

        // Flank / center preference
        if (toRC.c >= 5) bias += (ksShare - 0.33) * 20;
        else if (toRC.c <= 2) bias += (qsShare - 0.30) * 20;
        else bias += (centerShare - 0.37) * 22;
    }

    // Piece preference
    if (style.piecePreference && style.piecePreference[pieceType] !== undefined) {
        const avg = 1 / 6;
        const diff = style.piecePreference[pieceType] - avg;
        bias += diff * 50;
    }

    // Tactical / positional bonuses using board state
    if (board && toRC) {
        const oppColor = moverColor === 'w' ? 'b' : 'w';
        const oppKing = findKingRC(board, oppColor);
        if (oppKing) {
            const dist = Math.max(Math.abs(toRC.r - oppKing.r), Math.abs(toRC.c - oppKing.c));
            if (dist <= 2) bias += (kingZoneRate - 0.35) * 32;
        }
        if (pieceType === 'r') {
            if (isFileOpenOrSemiOpen(board, toRC.c, moverColor) !== 'closed') {
                bias += (rookOpen - 0.4) * 20;
            }
            const sevRow = moverColor === 'w' ? 1 : 6;
            if (toRC.r === sevRow) bias += (agg - 0.4) * 18;
        }
        if (pieceType === 'n') {
            const destRank = 8 - toRC.r;
            const inOutpostZone = toRC.c >= 2 && toRC.c <= 5 && (moverColor === 'w' ? destRank >= 4 && destRank <= 6 : destRank >= 3 && destRank <= 5);
            if (inOutpostZone) bias += (outpostRate - 0.35) * 24;
        }
        if (pieceType === 'k' && isEndgame) {
            const centerDist = Math.abs(toRC.c - 3.5) + Math.abs(toRC.r - 3.5);
            if (centerDist <= 3) bias += (egKing - 0.45) * 24;
        }
        if (isMate && preferredMate !== 'mixed') {
            const boardAfter = applyMoveToBoard(board, moveObj);
            const pattern = classifyCheckmatePattern(boardAfter, moveObj, ply);
            if (pattern === preferredMate) bias += 60;
        }
    }

    return Math.max(-90, Math.min(90, bias));
}

function getMoveFromUci(legalMoves, uci) {
    if (!Array.isArray(legalMoves) || !uci) return null;
    const target = uci.toLowerCase();
    return legalMoves.find(m => moveToUci(m) === target) ||
        legalMoves.find(m => (m.from + m.to).toLowerCase() === target.slice(0, 4)) ||
        null;
}

function isGenuineSacrificeCandidate(board, moveObj, ChessClass = null, fen = '') {
    if (!board || !moveObj) return false;
    const movedType = (moveObj.piece || '').toLowerCase();
    const capturedType = (moveObj.captured || '').toLowerCase();
    const moverColor = moveObj.color || 'w';
    const oppColor = moverColor === 'w' ? 'b' : 'w';
    const movedVal = PIECE_VALUES[movedType] || 0;
    const capturedVal = PIECE_VALUES[capturedType] || 0;
    const boardAfter = applyMoveToBoard(board, moveObj);
    const toRC = algToRC(moveObj.to);

    if (toRC && movedType !== 'p' && movedType !== 'k' && (movedVal - capturedVal) >= 2) {
        const oppAttackers = getSquareAttackers(boardAfter, toRC.r, toRC.c, oppColor);
        if (oppAttackers.length > 0) {
            const cheapestAtt = Math.min(...oppAttackers.map(a => PIECE_VALUES[a.type] || 0));
            const defenders = getSquareAttackers(boardAfter, toRC.r, toRC.c, moverColor);
            if (cheapestAtt < movedVal || defenders.length === 0 || oppAttackers.length > defenders.length) {
                return true;
            }
            if (ChessClass && fen) {
                try {
                    const sim = new ChessClass(fen);
                    if (sim.move({ from: moveObj.from, to: moveObj.to, promotion: moveObj.promotion || undefined }, { sloppy: true })) {
                        const oppCaps = sim.moves({ verbose: true }).filter(m => m.to === moveObj.to && m.captured);
                        if (oppCaps.length > 0) {
                            const cap = oppCaps[0];
                            if (sim.move({ from: cap.from, to: cap.to, promotion: cap.promotion || undefined }, { sloppy: true })) {
                                if (!sim.moves({ verbose: true }).some(m => m.to === moveObj.to)) return true;
                            }
                        }
                    }
                } catch { /* ignore */ }
            }
        }
    }

    // Indirect sacrifice: leaves an allied non-pawn piece (>=3) hanging for >=2 net loss
    for (let r = 0; r < 8; r++) {
        for (let c = 0; c < 8; c++) {
            const p = boardAfter[r][c];
            if (!p || p.color !== moverColor || p.type === 'p' || p.type === 'k') continue;
            if (toRC && r === toRC.r && c === toRC.c) continue;
            const victimVal = PIECE_VALUES[p.type] || 0;
            if (victimVal < 3 || (victimVal - capturedVal) < 2) continue;
            const oppAtt = getSquareAttackers(boardAfter, r, c, oppColor);
            if (oppAtt.length === 0) continue;
            const cheapestAtt = Math.min(...oppAtt.map(a => PIECE_VALUES[a.type] || 0));
            const defenders = getSquareAttackers(boardAfter, r, c, moverColor);
            if (cheapestAtt < victimVal || defenders.length === 0) return true;
        }
    }
    return false;
}

function computeMaterialHangLoss(board, moveObj) {
    if (!board || !moveObj) return 0;
    const movedType = (moveObj.piece || '').toLowerCase();
    const capturedType = (moveObj.captured || '').toLowerCase();
    const moverColor = moveObj.color || 'w';
    const oppColor = moverColor === 'w' ? 'b' : 'w';
    const movedVal = PIECE_VALUES[movedType] || 0;
    const capturedVal = PIECE_VALUES[capturedType] || 0;
    const boardAfter = applyMoveToBoard(board, moveObj);

    let maxNetLoss = 0;
    for (let r = 0; r < 8; r++) {
        for (let c = 0; c < 8; c++) {
            const p = boardAfter[r][c];
            if (!p || p.color !== moverColor || p.type === 'k') continue;
            const val = PIECE_VALUES[p.type] || 0;
            if (val <= 0) continue;
            const oppAtt = getSquareAttackers(boardAfter, r, c, oppColor);
            if (oppAtt.length === 0) continue;
            const cheapestAtt = Math.min(...oppAtt.map(a => PIECE_VALUES[a.type] || 0));
            const defs = getSquareAttackers(boardAfter, r, c, moverColor);
            if (cheapestAtt < val) {
                maxNetLoss = Math.max(maxNetLoss, val - cheapestAtt - capturedVal);
                if (defs.length === 0) {
                    maxNetLoss = Math.max(maxNetLoss, val - capturedVal);
                }
            } else if (defs.length === 0) {
                maxNetLoss = Math.max(maxNetLoss, val - capturedVal);
            }
        }
    }
    // Bonus if the moved piece itself hangs directly
    const toRC = algToRC(moveObj.to);
    if (toRC && movedType !== 'k' && movedVal >= 3) {
        const oppAtt = getSquareAttackers(boardAfter, toRC.r, toRC.c, oppColor);
        const defs = getSquareAttackers(boardAfter, toRC.r, toRC.c, moverColor);
        if (oppAtt.length > 0) {
            const cheapestAtt = Math.min(...oppAtt.map(a => PIECE_VALUES[a.type] || 0));
            if (cheapestAtt < movedVal || defs.length === 0) {
                maxNetLoss = Math.max(maxNetLoss, movedVal - capturedVal);
            }
        }
    }
    return Math.max(0, maxNetLoss);
}

function chooseSpecialBotMove({
    specialMode,
    sorted = [],
    fallbackMove = null,
    legalMoves = [],
    fen = '',
    ply = 0,
    rng = Math.random,
    ChessClass = null,
    fenHistory = []
}) {
    const board = fen ? parseFenBoard(fen) : null;
    const cpByUci = new Map();
    const candByUci = new Map();
    for (const c of sorted) {
        cpByUci.set(c.uci, c.cp);
        candByUci.set(c.uci, c);
    }
    const best = sorted[0] || null;
    const pickBestFallback = () => {
        if (best) return best.uci;
        if (fallbackMove) return fallbackMove.toLowerCase();
        return legalMoves[0] ? moveToUci(legalMoves[0]) : null;
    };

    if (specialMode === 'tricky') {
        if (best?.mate === 1) return { uci: best.uci, source: 'special:tricky' };
        const pool = sorted.filter(c => !best || (best.cp - c.cp) <= 180);
        const activePool = pool.length > 0 ? pool : sorted;
        let bestPick = null;
        let bestScore = -Infinity;
        for (const c of activePool) {
            const m = getMoveFromUci(legalMoves, c.uci);
            if (!m) continue;
            const san = String(m.san || '');
            let score = best ? -(best.cp - c.cp) * 0.55 : 0;
            if (san.includes('#')) score += 500;
            else if (san.includes('+')) score += 65;
            if (board) {
                const after = applyMoveToBoard(board, m);
                const tact = detectForkPinSkewer(after, m);
                if (tact.fork) score += 115;
                if (tact.skewer) score += 90;
                if (tact.pin) score += 75;
                const moverColor = m.color || 'w';
                const oppColor = moverColor === 'w' ? 'b' : 'w';
                const oppKing = findKingRC(after, oppColor);
                const toRC = algToRC(m.to);
                if (oppKing && toRC) {
                    const dist = Math.max(Math.abs(toRC.r - oppKing.r), Math.abs(toRC.c - oppKing.c));
                    if (dist <= 2) score += 45;
                    if (san.includes('+') && getSquareAttackers(after, oppKing.r, oppKing.c, moverColor).length >= 2) {
                        score += 30;
                    }
                }
                if (toRC && after[toRC.r][toRC.c]) {
                    const att = getPieceAttacksFrom(after, toRC.r, toRC.c, after[toRC.r][toRC.c]);
                    if (att.some(a => a.piece && a.piece.color === oppColor && (PIECE_VALUES[a.piece.type] || 0) >= 3 &&
                        getSquareAttackers(after, a.r, a.c, oppColor).length === 0)) {
                        score += 55;
                    }
                }
                const fromRC = algToRC(m.from);
                if (fromRC && toRC) {
                    const adv = moverColor === 'w' ? (fromRC.r - toRC.r) : (toRC.r - fromRC.r);
                    if (adv > 0 && !m.captured) score += 35;
                }
            }
            if (score > bestScore) {
                bestScore = score;
                bestPick = c.uci;
            }
        }
        return { uci: bestPick || pickBestFallback(), source: 'special:tricky' };
    }

    if (specialMode === 'brilliant') {
        if (best?.mate === 1) return { uci: best.uci, source: 'special:brilliant' };
        const primarySacs = [];
        const secondarySacs = [];
        for (const c of sorted) {
            if (c.mate !== null && c.mate < 0) continue;
            const m = getMoveFromUci(legalMoves, c.uci);
            if (!m || !board) continue;
            const drop = best ? (best.cp - c.cp) : 0;
            const isSac = isGenuineSacrificeCandidate(board, m, ChessClass, fen);
            if (!isSac) continue;
            if (drop <= 160 && (c.cp >= -260 || (best && best.cp >= 300 && c.cp >= 150))) {
                primarySacs.push(c);
            } else if (drop <= 280) {
                secondarySacs.push(c);
            }
        }
        if (primarySacs.length > 0) {
            primarySacs.sort((a, b) => b.cp - a.cp);
            return { uci: primarySacs[0].uci, source: 'special:brilliant' };
        }
        if (secondarySacs.length > 0) {
            secondarySacs.sort((a, b) => b.cp - a.cp);
            return { uci: secondarySacs[0].uci, source: 'special:brilliant' };
        }
        const sharpPool = sorted.filter(c => !best || (best.cp - c.cp) <= 80);
        let pick = best?.uci || null;
        let topSharp = -Infinity;
        for (const c of sharpPool) {
            const m = getMoveFromUci(legalMoves, c.uci);
            if (!m) continue;
            let sc = c.cp;
            const san = String(m.san || '');
            if (san.includes('+')) sc += 45;
            if (m.captured) sc += 25;
            if (board) {
                const after = applyMoveToBoard(board, m);
                const oppColor = (m.color || 'w') === 'w' ? 'b' : 'w';
                const oppKing = findKingRC(after, oppColor);
                const toRC = algToRC(m.to);
                if (oppKing && toRC && Math.max(Math.abs(toRC.r - oppKing.r), Math.abs(toRC.c - oppKing.c)) <= 2) {
                    sc += 40;
                }
            }
            if (sc > topSharp) {
                topSharp = sc;
                pick = c.uci;
            }
        }
        return { uci: pick || pickBestFallback(), source: 'special:brilliant' };
    }

    if (specialMode === 'draw') {
        const seenKeys = new Set((fenHistory || []).map(simplifyFenKey).filter(Boolean));
        if (ChessClass && fen) {
            for (const m of legalMoves) {
                try {
                    const sim = new ChessClass(fen);
                    if (sim.move({ from: m.from, to: m.to, promotion: m.promotion || undefined }, { sloppy: true })) {
                        if (typeof sim.in_draw === 'function' && sim.in_draw()) {
                            return { uci: moveToUci(m), source: 'special:draw' };
                        }
                    }
                } catch { /* ignore */ }
            }
        }
        const nonMates = sorted.filter(c => {
            const m = getMoveFromUci(legalMoves, c.uci);
            return c.mate !== 1 && (!m || !String(m.san || '').includes('#'));
        });
        const pool = nonMates.length > 0 ? nonMates : sorted;
        let pick = null;
        let bestDrawScore = -Infinity;
        for (const c of pool) {
            const m = getMoveFromUci(legalMoves, c.uci);
            if (!m) continue;
            let score = -Math.abs(c.cp);
            if (c.mate !== null) {
                score -= 2000;
            }
            if (ChessClass && fen && seenKeys.size > 0) {
                try {
                    const sim = new ChessClass(fen);
                    if (sim.move({ from: m.from, to: m.to, promotion: m.promotion || undefined }, { sloppy: true })) {
                        if (seenKeys.has(simplifyFenKey(sim.fen()))) score += 250;
                    }
                } catch { /* ignore */ }
            }
            if (m.piece === 'q' && m.captured === 'q') score += 45;
            else if (m.captured && (PIECE_VALUES[m.piece] || 0) === (PIECE_VALUES[m.captured] || 0)) score += 25;
            if (c.cp < -50 && String(m.san || '').includes('+')) score += 20;
            if (score > bestDrawScore) {
                bestDrawScore = score;
                pick = c.uci;
            }
        }
        return { uci: pick || pickBestFallback(), source: 'special:draw' };
    }

    if (specialMode === 'selfmate') {
        const nonMates = legalMoves.filter(m => !String(m.san || '').includes('#'));
        const safePool = nonMates.length > 0 ? nonMates : legalMoves;
        if (ChessClass && fen) {
            for (const m of safePool) {
                try {
                    const sim = new ChessClass(fen);
                    if (!sim.move({ from: m.from, to: m.to, promotion: m.promotion || undefined }, { sloppy: true })) continue;
                    const oppMoves = sim.moves({ verbose: true });
                    if (oppMoves.some(om => String(om.san || '').includes('#'))) {
                        return { uci: moveToUci(m), source: 'special:selfmate' };
                    }
                } catch { /* ignore */ }
            }
        }
        // Check for fastest forced loss from Stockfish MultiPV
        const selfMates = sorted
            .filter(c => {
                const m = getMoveFromUci(legalMoves, c.uci);
                return c.mate !== null && c.mate < 0 && (!m || !String(m.san || '').includes('#'));
            })
            .sort((a, b) => Math.abs(a.mate) - Math.abs(b.mate));
        if (selfMates.length > 0) {
            return { uci: selfMates[0].uci, source: 'special:selfmate' };
        }
        let pick = null;
        let worstScore = -Infinity;
        for (const m of safePool) {
            const uci = moveToUci(m);
            const c = candByUci.get(uci);
            let isStalemate = false;
            if (ChessClass && fen) {
                try {
                    const sim = new ChessClass(fen);
                    if (sim.move({ from: m.from, to: m.to, promotion: m.promotion || undefined }, { sloppy: true })) {
                        isStalemate = typeof sim.in_stalemate === 'function' && sim.in_stalemate();
                    }
                } catch { /* ignore */ }
            }
            const hangLoss = board ? computeMaterialHangLoss(board, m) : 0;
            const engineLoss = c ? -c.cp : 0;
            const score = engineLoss + hangLoss * 120 - (isStalemate ? 5000 : 0);
            if (score > worstScore) {
                worstScore = score;
                pick = uci;
            }
        }
        return { uci: pick || pickBestFallback(), source: 'special:selfmate' };
    }

    if (specialMode === 'blunder') {
        const nonMates = legalMoves.filter(m => !String(m.san || '').includes('#'));
        const safePool = nonMates.length > 0 ? nonMates : legalMoves;
        let pick = null;
        let maxBlunderScore = -Infinity;
        for (const m of safePool) {
            const uci = moveToUci(m);
            const c = candByUci.get(uci);
            let isStalemate = false;
            if (ChessClass && fen) {
                try {
                    const sim = new ChessClass(fen);
                    if (sim.move({ from: m.from, to: m.to, promotion: m.promotion || undefined }, { sloppy: true })) {
                        isStalemate = typeof sim.in_stalemate === 'function' && sim.in_stalemate();
                    }
                } catch { /* ignore */ }
            }
            const hangLoss = board ? computeMaterialHangLoss(board, m) : 0;
            const cpDrop = (best && c) ? (best.cp - c.cp) : 0;
            const score = hangLoss * 140 + cpDrop - (isStalemate ? 5000 : 0);
            if (score > maxBlunderScore) {
                maxBlunderScore = score;
                pick = uci;
            }
        }
        return { uci: pick || pickBestFallback(), source: 'special:blunder' };
    }

    if (specialMode === 'check') {
        const mateMove = legalMoves.find(m => String(m.san || '').includes('#'));
        if (mateMove) return { uci: moveToUci(mateMove), source: 'special:check' };
        const checks = legalMoves.filter(m => String(m.san || '').includes('+'));
        if (checks.length > 0) {
            let bestCheck = null;
            let bestScore = -Infinity;
            for (const m of checks) {
                const uci = moveToUci(m);
                const cp = cpByUci.has(uci) ? cpByUci.get(uci) : (board ? -computeMaterialHangLoss(board, m) * 100 : -500);
                if (cp > bestScore) {
                    bestScore = cp;
                    bestCheck = uci;
                }
            }
            return { uci: bestCheck, source: 'special:check' };
        }
        // No check available: pick candidate moving closest to opponent king
        let pick = best?.uci || null;
        let bestProx = -Infinity;
        for (const c of sorted) {
            const m = getMoveFromUci(legalMoves, c.uci);
            if (!m || !board) continue;
            const oppColor = (m.color || 'w') === 'w' ? 'b' : 'w';
            const oppKing = findKingRC(board, oppColor);
            const toRC = algToRC(m.to);
            if (!oppKing || !toRC) continue;
            const dist = Math.max(Math.abs(toRC.r - oppKing.r), Math.abs(toRC.c - oppKing.c));
            const score = c.cp - dist * 25;
            if (score > bestProx) {
                bestProx = score;
                pick = c.uci;
            }
        }
        return { uci: pick || pickBestFallback(), source: 'special:check' };
    }

    if (specialMode === 'gambit') {
        if (best?.mate === 1) return { uci: best.uci, source: 'special:gambit' };
        const pool = sorted.filter(c => !best || (best.cp - c.cp) <= 120);
        const activePool = pool.length > 0 ? pool : sorted;
        let pick = null;
        let bestScore = -Infinity;
        for (const c of activePool) {
            const m = getMoveFromUci(legalMoves, c.uci);
            if (!m) continue;
            let score = c.cp;
            const san = String(m.san || '');
            if (m.piece === 'q' && m.captured === 'q') score -= 90;
            if (san.includes('+')) score += 55;
            if (m.captured) score += 30;
            if (board) {
                if (isGenuineSacrificeCandidate(board, m, ChessClass, fen)) score += 95;
                const oppColor = (m.color || 'w') === 'w' ? 'b' : 'w';
                const oppKing = findKingRC(board, oppColor);
                const toRC = algToRC(m.to);
                if (oppKing && toRC && Math.max(Math.abs(toRC.r - oppKing.r), Math.abs(toRC.c - oppKing.c)) <= 2) {
                    score += 40;
                }
                if (m.piece === 'p' && toRC && (toRC.c <= 2 || toRC.c >= 5)) {
                    const destRank = 8 - toRC.r;
                    if ((m.color === 'w' && destRank >= 4) || (m.color === 'b' && destRank <= 5)) {
                        score += 35;
                    }
                }
            }
            if (score > bestScore) {
                bestScore = score;
                pick = c.uci;
            }
        }
        return { uci: pick || pickBestFallback(), source: 'special:gambit' };
    }

    if (specialMode === 'pacifist') {
        const quietFromSorted = sorted.filter(c => {
            const m = getMoveFromUci(legalMoves, c.uci);
            return m && !m.captured;
        });
        const trulyQuiet = quietFromSorted.filter(c => {
            const m = getMoveFromUci(legalMoves, c.uci);
            return m && !String(m.san || '').includes('+') && !String(m.san || '').includes('#');
        });
        if (trulyQuiet.length > 0) return { uci: trulyQuiet[0].uci, source: 'special:pacifist' };
        if (quietFromSorted.length > 0) return { uci: quietFromSorted[0].uci, source: 'special:pacifist' };

        const quietLegal = legalMoves.filter(m => !m.captured);
        if (quietLegal.length > 0) {
            let bestQuiet = quietLegal[0];
            let lowestLoss = Infinity;
            for (const m of quietLegal) {
                const loss = board ? computeMaterialHangLoss(board, m) : 0;
                const checkPenalty = String(m.san || '').includes('+') ? 0.5 : 0;
                if (loss + checkPenalty < lowestLoss) {
                    lowestLoss = loss + checkPenalty;
                    bestQuiet = m;
                }
            }
            return { uci: moveToUci(bestQuiet), source: 'special:pacifist' };
        }
        return { uci: pickBestFallback(), source: 'special:pacifist' };
    }

    return { uci: pickBestFallback(), source: 'best' };
}

export function chooseBotMove({
    candidates = [],
    fallbackMove = null,
    legalMoves = [],
    fen = '',
    level = 4,
    bot = null,
    ply = 0,
    rng = Math.random,
    ChessClass = null,
    fenHistory = []
}) {
    const profile = bot ? getEngineConfigForBot(bot, level) : getDifficultyProfile(level);
    const legalUcis = new Set((legalMoves || []).map(moveToUci));
    const isLegal = (uci) => uci && (legalUcis.size === 0 || legalUcis.has(uci.toLowerCase()));

    // 1. Bot opening book (preset or cloned real-player repertoire!)
    if (bot?.openingBook && fen && ply <= MAX_BOOK_PLY) {
        const key = simplifyFenKey(fen);
        const adherence = Number.isFinite(bot.bookAdherence) ? bot.bookAdherence : 0.85;
        const bookUci = pickBookMove(bot.openingBook, key, rng, adherence);
        if (bookUci && isLegal(bookUci)) {
            return { uci: bookUci, source: 'book' };
        }
    }

    // Filter valid unique candidates sorted by descending score
    const sorted = [];
    const seen = new Set();
    for (const c of candidates) {
        if (!c || !c.uci || !isLegal(c.uci)) continue;
        const key = c.uci.toLowerCase();
        if (seen.has(key)) continue;
        seen.add(key);
        sorted.push({ ...c, uci: key });
    }
    sorted.sort((a, b) => b.cp - a.cp);

    // 1b. Special strategy bots (Trickyfish, Brilliantfish, Stalefish, Matefish, Blunderfish, Checkfish, Gambifish, Pacifish)
    if (bot?.specialMode) {
        const specialResult = chooseSpecialBotMove({
            specialMode: bot.specialMode,
            sorted,
            fallbackMove,
            legalMoves,
            fen,
            ply,
            rng,
            ChessClass,
            fenHistory
        });
        if (specialResult?.uci && isLegal(specialResult.uci)) {
            return specialResult;
        }
    }

    // Phase-aware blunder adjustment for bots with full style DNA
    const style = bot?.style || null;
    const phaseBlunder = (() => {
        if (!style) return null;
        if (ply < 20 && Number.isFinite(style.openingBlunderRate)) return style.openingBlunderRate;
        if (ply < 60 && Number.isFinite(style.middlegameBlunderRate)) return style.middlegameBlunderRate;
        if (ply >= 60 && Number.isFinite(style.endgameBlunderRate)) return style.endgameBlunderRate;
        return Number.isFinite(style.blunderRate) ? style.blunderRate : null;
    })();
    const extraBlunder = phaseBlunder !== null ? Math.max(0, phaseBlunder - 0.12) * 0.65 : 0;
    const randomChance = Math.min(0.60, profile.randomMoveChance + extraBlunder * 0.35);
    const blunderChance = Math.min(0.55, profile.blunderChance + extraBlunder);

    // 2. Very low levels (or high blunder bots): occasional random legal move
    if (legalMoves.length > 1 && rng() < randomChance) {
        const pool = profile.captureAwareness < 0.7 && rng() > profile.captureAwareness
            ? legalMoves.filter(m => !m.captured)
            : legalMoves;
        const finalPool = pool.length > 0 ? pool : legalMoves;
        const picked = finalPool[Math.floor(rng() * finalPool.length)];
        return { uci: moveToUci(picked), source: 'random' };
    }

    // Fallback if engine returned no MultiPV list
    if (sorted.length === 0) {
        if (fallbackMove && isLegal(fallbackMove)) return { uci: fallbackMove.toLowerCase(), source: 'fallback' };
        if (legalMoves.length > 0) return { uci: moveToUci(legalMoves[0]), source: 'fallback' };
        return { uci: null, source: 'none' };
    }

    // Don't throw away a forced mate in 1 at level >= 6 (unless bot deliberately misses mates often)
    const best = sorted[0];
    if (best.mate === 1 && profile.level >= 6 && (!style || (style.missedMateInOneRate ?? 0) < 0.35)) {
        return { uci: best.uci, source: 'mate1' };
    }

    // 3. Apply personality / style bias using real board context
    const board = fen ? parseFenBoard(fen) : null;
    const turn = fen ? (fen.split(' ')[1] || 'w') : (legalMoves[0]?.color || 'w');
    const mc = board ? getMaterialCounts(board) : null;
    const context = board ? {
        board,
        fen,
        materialDiff: turn === 'w' ? (mc.w.total - mc.b.total) : (mc.b.total - mc.w.total),
        queenOffered: isQueenTradeOffered(board, turn)
    } : null;

    const scored = sorted.map(c => {
        const moveObj = getMoveFromUci(legalMoves, c.uci);
        const bias = style ? scoreStyleBias(moveObj, style, ply, context) : 0;
        const drop = best.cp - c.cp;
        return { ...c, drop, biasedCp: c.cp + bias };
    });

    // Level 10 or zero temperature and no style bias -> pure best move
    if (profile.maxCpLoss <= 0 && !style) {
        return { uci: best.uci, source: 'best' };
    }

    // 4. Controlled blunder: pick a clearly worse candidate if available
    if (scored.length >= 2 && rng() < blunderChance) {
        const worse = scored.filter(c => c.drop >= 35 && c.drop <= Math.max(profile.maxCpLoss * 1.6, 250));
        if (worse.length > 0) {
            const picked = worse[Math.floor(rng() * worse.length)];
            return { uci: picked.uci, source: 'blunder' };
        }
    }

    // 5. Filter within acceptable centipawn loss window
    const maxLoss = style ? Math.max(profile.maxCpLoss, 45) : profile.maxCpLoss;
    let pool = scored.filter(c => c.drop <= maxLoss);
    if (pool.length === 0) pool = [scored[0]];

    if (pool.length === 1) {
        return { uci: pool[0].uci, source: 'best' };
    }

    // 6. Softmax weighted selection over remaining candidates
    const temp = Math.max(18, profile.temperature || (style ? 38 : 20));
    const maxBiased = Math.max(...pool.map(c => c.biasedCp));
    const weights = pool.map(c => Math.exp((c.biasedCp - maxBiased) / temp));
    const totalW = weights.reduce((a, b) => a + b, 0);
    let r = rng() * totalW;
    for (let i = 0; i < pool.length; i++) {
        r -= weights[i];
        if (r <= 0) {
            return { uci: pool[i].uci, source: i === 0 ? 'best' : 'style' };
        }
    }
    return { uci: pool[0].uci, source: 'best' };
}

// ===================================================================
// EXPANDED OPENING DETECTOR (60+ OPENINGS)
// ===================================================================

const OPENING_BOOK_SIGNATURES = [
    { moves: ['e4', 'e5', 'Qh5', 'Nc6', 'Bc4'], name: 'Attaque du Berger' },
    { moves: ['e4', 'e5', 'Qh5'], name: 'Wayward Queen' },
    { moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Bc5', 'b4'], name: 'Gambit Evans' },
    { moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Nf6', 'Ng5'], name: 'Attaque Fried Liver' },
    { moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Bc5'], name: 'Giuoco Piano' },
    { moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Nf6'], name: 'Deux Cavaliers' },
    { moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4'], name: 'Italienne' },
    { moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'a6', 'Ba4', 'Nf6', 'O-O'], name: 'Espagnole Fermée' },
    { moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'Nf6'], name: 'Berlinoise' },
    { moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5'], name: 'Espagnole' },
    { moves: ['e4', 'e5', 'Nf3', 'Nc6', 'd4'], name: 'Écossaise' },
    { moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Nc3', 'Nf6'], name: 'Quatre Cavaliers' },
    { moves: ['e4', 'e5', 'Nf3', 'Nf6', 'Nxe5', 'Nc6'], name: 'Gambit Stafford' },
    { moves: ['e4', 'e5', 'Nf3', 'Nf6'], name: 'Petroff' },
    { moves: ['e4', 'e5', 'Nf3', 'd6'], name: 'Philidor' },
    { moves: ['e4', 'e5', 'Nf3', 'f5'], name: 'Gambit Letton' },
    { moves: ['e4', 'e5', 'Nc3', 'Nf6', 'f4'], name: 'Gambit Viennois' },
    { moves: ['e4', 'e5', 'Nc3'], name: 'Viennoise' },
    { moves: ['e4', 'e5', 'Bc4'], name: 'Ouverture du Fou' },
    { moves: ['e4', 'e5', 'f4'], name: 'Gambit du Roi' },
    { moves: ['e4', 'e5', 'd4', 'exd4', 'c3'], name: 'Gambit Danois' },
    { moves: ['e4', 'e5', 'd4'], name: 'Partie du Centre' },
    { moves: ['e4', 'e5'], name: 'Partie ouverte' },
    { moves: ['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'a6'], name: 'Sicilienne Najdorf' },
    { moves: ['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'g6'], name: 'Sicilienne Dragon' },
    { moves: ['e4', 'c5', 'Nf3', 'Nc6', 'd4'], name: 'Sicilienne Ouverte' },
    { moves: ['e4', 'c5', 'Nf3', 'Nc6', 'Bb5'], name: 'Sicilienne Rossolimo' },
    { moves: ['e4', 'c5', 'c3'], name: 'Sicilienne Alapin' },
    { moves: ['e4', 'c5', 'Nc3'], name: 'Sicilienne Fermée' },
    { moves: ['e4', 'c5'], name: 'Sicilienne' },
    { moves: ['e4', 'e6', 'd4', 'd5', 'Nc3'], name: 'Française Classique' },
    { moves: ['e4', 'e6', 'd4', 'd5', 'e5'], name: 'Française Avance' },
    { moves: ['e4', 'e6', 'd4', 'd5', 'exd5'], name: 'Française Échange' },
    { moves: ['e4', 'e6', 'd4', 'd5', 'Nd2'], name: 'Française Tarrasch' },
    { moves: ['e4', 'e6'], name: 'Française' },
    { moves: ['e4', 'c6', 'd4', 'd5', 'e5'], name: 'Caro-Kann Avance' },
    { moves: ['e4', 'c6', 'd4', 'd5', 'Nc3'], name: 'Caro-Kann Classique' },
    { moves: ['e4', 'c6', 'd4', 'd5', 'exd5'], name: 'Caro-Kann Échange' },
    { moves: ['e4', 'c6'], name: 'Caro-Kann' },
    { moves: ['e4', 'd5', 'exd5', 'Qxd5'], name: 'Scandinave Dame' },
    { moves: ['e4', 'd5'], name: 'Scandinave' },
    { moves: ['e4', 'Nf6'], name: 'Alekhine' },
    { moves: ['e4', 'd6', 'd4', 'Nf6', 'Nc3', 'g6'], name: 'Pirc' },
    { moves: ['e4', 'd6'], name: 'Pirc' },
    { moves: ['e4', 'g6'], name: 'Moderne' },
    { moves: ['e4', 'b6'], name: 'Owen' },
    { moves: ['d4', 'd5', 'Bf4'], name: 'Système de Londres' },
    { moves: ['d4', 'd5', 'c4', 'dxc4'], name: 'Gambit Dame Accepté' },
    { moves: ['d4', 'd5', 'c4', 'e6'], name: 'Gambit Dame Refusé' },
    { moves: ['d4', 'd5', 'c4', 'c6'], name: 'Slave' },
    { moves: ['d4', 'd5', 'c4'], name: 'Gambit Dame' },
    { moves: ['d4', 'd5', 'Nc3', 'Nf6', 'Bf4'], name: 'Rapport-Jobava' },
    { moves: ['d4', 'd5', 'e4'], name: 'Gambit Blackmar-Diemer' },
    { moves: ['d4', 'd5'], name: 'Partie fermée' },
    { moves: ['d4', 'Nf6', 'c4', 'e6', 'Nc3', 'Bb4'], name: 'Nimzo-Indienne' },
    { moves: ['d4', 'Nf6', 'c4', 'e6', 'Nf3', 'b6'], name: 'Ouest-Indienne' },
    { moves: ['d4', 'Nf6', 'c4', 'e6', 'g3'], name: 'Catalane' },
    { moves: ['d4', 'Nf6', 'c4', 'g6', 'Nc3', 'd5'], name: 'Grünfeld' },
    { moves: ['d4', 'Nf6', 'c4', 'g6'], name: 'Est-Indienne' },
    { moves: ['d4', 'Nf6', 'c4', 'c5'], name: 'Benoni' },
    { moves: ['d4', 'Nf6', 'Bf4'], name: 'Londres (vs Nf6)' },
    { moves: ['d4', 'Nf6'], name: 'Défense indienne' },
    { moves: ['d4', 'f5'], name: 'Hollandaise' },
    { moves: ['d4', 'e6'], name: 'Horwitz' },
    { moves: ['c4', 'e5'], name: 'Anglaise Inversée' },
    { moves: ['c4', 'c5'], name: 'Anglaise Symétrique' },
    { moves: ['c4'], name: 'Anglaise' },
    { moves: ['Nf3', 'd5', 'c4'], name: 'Réti' },
    { moves: ['Nf3', 'd5', 'g3'], name: 'Attaque Est-Indienne' },
    { moves: ['Nf3'], name: 'Réti' },
    { moves: ['g3'], name: 'Flanc roi (Benko)' },
    { moves: ['b3'], name: 'Larsen' },
    { moves: ['f4'], name: 'Bird' }
];

function detectOpeningName(sanMoves) {
    let best = null;
    for (const entry of OPENING_BOOK_SIGNATURES) {
        if (entry.moves.length > sanMoves.length) continue;
        let ok = true;
        for (let i = 0; i < entry.moves.length; i++) {
            if (sanMoves[i] !== entry.moves[i]) { ok = false; break; }
        }
        if (ok && (!best || entry.moves.length > best.moves.length)) best = entry;
    }
    return best ? best.name : '';
}

function getHeaderCI(headers, name) {
    if (!headers) return '';
    const target = name.toLowerCase();
    for (const k of Object.keys(headers)) {
        if (k.toLowerCase() === target) return String(headers[k] || '');
    }
    return '';
}

function computeStyleLabel(style) {
    if ((style.earlyQueenSortieRate ?? style.queenEarlyRate ?? 0) >= 0.45 && (style.queenTradeAcceptance ?? 0.5) <= 0.35) {
        return 'Chasseur de Dame';
    }
    if ((style.queenTradeAcceptance ?? 0.5) >= 0.72 && style.tradeTendency >= 0.55) {
        return 'Simplificateur solide';
    }
    if (style.blunderRate >= 0.16) return 'Audacieux & imprévisible';
    if ((style.sacrificeRate ?? 0) >= 0.08 && style.aggression >= 0.58) return 'Tacticien sacrificateur';
    if (style.aggression >= 0.62 && style.captureRate >= 0.28) return 'Offensif & tactique';
    if (style.checkRate >= 0.14) return 'Chasseur de roi';
    if (style.tradeTendency >= 0.62) return 'Simplificateur solide';
    if (style.castleEarlyRate >= 0.68 && style.aggression < 0.5) return 'Positionnel & prudent';
    if (style.pawnPushRate >= 0.40) return 'Dynamique & ambitieux';
    return 'Équilibré & polyvalent';
}

const pctRound = (num, den, fallback = 0) => {
    if (!den || den <= 0) return fallback;
    return Math.round(Math.max(0, Math.min(1, num / den)) * 100);
};
const ratio = (num, den, fallback = 0) => {
    if (!den || den <= 0) return fallback;
    return Number(Math.max(0, Math.min(1, num / den)).toFixed(3));
};

// ===================================================================
// FULL 132-POINT PLAYER GAME ANALYZER
// ===================================================================

export function analyzePlayerGames({
    username,
    platform,
    games,
    ChessClass,
    avatarUrl = null,
    ratingOverride = null
}) {
    if (!ChessClass) throw new Error('ChessClass requis');
    const targetLower = String(username || '').trim().toLowerCase();

    const openingBook = {};
    let bookPositions = 0;
    const whiteOpenings = {};
    const blackOpenings = {};
    const pieceCounts = { p: 0, n: 0, b: 0, r: 0, q: 0, k: 0 };
    const mateCounts = {
        backRank: 0, smothered: 0, queenKiss: 0, ladder: 0,
        scholarsF7: 0, rookMate: 0, minorPieceMate: 0, pawnMate: 0
    };

    let gamesAnalyzed = 0;
    let totalPlayerMoves = 0;
    let captures = 0;
    let checks = 0;
    let doubleChecks = 0;
    let equalTrades = 0;
    let minorTrades = 0;
    let bishopForKnight = 0;
    let knightForBishop = 0;
    let rookTrades = 0;
    let pawnTrades = 0;
    let tradeInitiations = 0;
    let exchangeSacs = 0;
    let pieceSacs = 0;
    let simplifyAheadOpp = 0;
    let simplifyAheadDone = 0;
    let avoidBehindOpp = 0;
    let avoidBehindDone = 0;
    let bishopPairSnapshots = 0;
    let bishopPairKept = 0;

    let queenTradesOffered = 0;
    let queenTradesAccepted = 0;
    let queenTradesDeclined = 0;
    let queenTradesInitiated = 0;
    let earlyQueenTrades = 0;
    let earlyQueenSorties = 0;
    let queenCentralMoves = 0;
    let queenWingMoves = 0;
    let queenChecks = 0;
    let queenTotalMoves = 0;
    let queenSurvivedGames = 0;

    let castles = 0;
    let kingsideCastles = 0;
    let queensideCastles = 0;
    let oppositeCastles = 0;
    let earlyCastles = 0;
    let castleMovesSum = 0;
    let pawnShieldSamples = 0;
    let pawnShieldSum = 0;
    let luftMoves = 0;
    let kingWalkMoves = 0;
    let underCheckMoves = 0;
    let underCheckSafeMoves = 0;

    let openingMoves = 0;
    let middlegameMoves = 0;
    let endgameMoves = 0;
    let openingBlunders = 0;
    let middlegameBlunders = 0;
    let endgameBlunders = 0;
    let hangingMoves = 0;
    let hangingQueenMoves = 0;
    let missedFreeCaptures = 0;
    let freeCaptureOpportunities = 0;
    let missedMateInOne = 0;
    let mateInOneOpportunities = 0;
    let badTrades = 0;
    let backRankVulnSamples = 0;
    let backRankVulnMoves = 0;
    let blunderAfterBlunder = 0;
    let postBlunderOpportunities = 0;

    let forks = 0;
    let pins = 0;
    let skewers = 0;
    let discoveredAttacks = 0;
    let kingZoneAttacks = 0;
    let forwardMoves = 0;
    let retreatMoves = 0;

    let e4Games = 0;
    let d4Games = 0;
    let flankGames = 0;
    let whiteGamesCount = 0;
    let blackGamesCount = 0;
    let gambitGames = 0;
    let fianchettoGames = 0;
    let devSum = 0;
    let openingRepeatMoves = 0;
    let bookDepthSum = 0;
    let symBreakSum = 0;

    let pawnPushes = 0;
    let pawnCenterSum = 0;
    let pawnExtCenterSum = 0;
    let pawnSpaceSum = 0;
    let pawnChainRatioSum = 0;
    let pawnDoubledSum = 0;
    let pawnIsolatedSum = 0;
    let pawnStructSamples = 0;
    let kingsideStormMoves = 0;
    let queensideStormMoves = 0;
    let passedPawnGames = 0;
    let pawnBreaks = 0;
    let enPassants = 0;

    let knightOutposts = 0;
    let knightRimMoves = 0;
    let knightTotalMoves = 0;
    let bishopLongDiag = 0;
    let bishopTotalMoves = 0;
    let rookOpenFileMoves = 0;
    let rookSeventhMoves = 0;
    let rookDoubleMoves = 0;
    let rookTotalMoves = 0;
    let coordinatedMoves = 0;

    let endgameGames = 0;
    let endgameWins = 0;
    let endgameKingMoves = 0;
    let promotions = 0;
    let underpromotions = 0;
    let passedPawnPushes = 0;
    let oppColorBishopGames = 0;
    let rookEndgameGames = 0;
    let aheadGames = 0;
    let aheadConversions = 0;
    let behindGames = 0;
    let behindComebacks = 0;

    let totalGamePlies = 0;
    let miniatureWins = 0;
    let marathonGames = 0;
    let wins = 0;
    let whiteWins = 0;
    let blackWins = 0;
    let losses = 0;
    let draws = 0;
    let mateWins = 0;
    let mateLosses = 0;
    let mateMoveSum = 0;
    let mateCountTotal = 0;
    let stalemateDraws = 0;
    let repetitionGames = 0;
    let resignDeficitSum = 0;
    let resignCount = 0;

    let kingsideMoves = 0;
    let queensideMoves = 0;
    let centerMoves = 0;
    let quietMoves = 0;
    let waitingMoves = 0;
    let recaptureOpportunities = 0;
    let immediateRecaptures = 0;
    let zwischenzugs = 0;

    let ratingsSum = 0;
    let ratingsCount = 0;
    const perGameBlunderRates = [];

    for (const g of (games || [])) {
        const pgn = g?.pgn;
        if (!pgn || typeof pgn !== 'string') continue;

        let loader;
        try {
            loader = new ChessClass();
            const ok = loader.load_pgn(pgn, { sloppy: true });
            if (!ok) continue;
        } catch {
            continue;
        }

        const headers = loader.header() || {};
        const whiteName = (g.white || getHeaderCI(headers, 'White') || '').toLowerCase();
        const blackName = (g.black || getHeaderCI(headers, 'Black') || '').toLowerCase();

        let playerColor = null;
        if (whiteName === targetLower) playerColor = 'w';
        else if (blackName === targetLower) playerColor = 'b';
        else if (targetLower && whiteName.includes(targetLower)) playerColor = 'w';
        else if (targetLower && blackName.includes(targetLower)) playerColor = 'b';
        if (!playerColor) continue;

        const oppColor = playerColor === 'w' ? 'b' : 'w';
        const history = loader.history({ verbose: true });
        if (history.length < 4) continue;

        gamesAnalyzed++;
        totalGamePlies += history.length;
        const fullMoves = Math.ceil(history.length / 2);
        if (playerColor === 'w') whiteGamesCount++;
        else blackGamesCount++;

        if (fullMoves > 50) marathonGames++;

        // Result tracking
        const result = (getHeaderCI(headers, 'Result') || g.result || '').trim();
        const isWin = (result === '1-0' && playerColor === 'w') || (result === '0-1' && playerColor === 'b');
        const isLoss = (result === '1-0' && playerColor === 'b') || (result === '0-1' && playerColor === 'w');
        const isDraw = result === '1/2-1/2';

        if (isWin) {
            wins++;
            if (playerColor === 'w') whiteWins++; else blackWins++;
            if (fullMoves <= 20) miniatureWins++;
        } else if (isLoss) {
            losses++;
        } else if (isDraw) {
            draws++;
        }

        // Rating tracking
        const eloStr = playerColor === 'w'
            ? (g.whiteRating || getHeaderCI(headers, 'WhiteElo'))
            : (g.blackRating || getHeaderCI(headers, 'BlackElo'));
        const eloNum = parseInt(eloStr, 10);
        if (Number.isFinite(eloNum) && eloNum >= 100 && eloNum <= 4000) {
            ratingsSum += eloNum;
            ratingsCount++;
        }

        // Opening tracking
        const sanSeq = history.slice(0, 12).map(m => m.san);
        const openingName = g.opening || getHeaderCI(headers, 'Opening') || detectOpeningName(sanSeq);
        if (openingName) {
            const shortName = openingName.split(':')[0].split(',')[0].trim();
            if (playerColor === 'w') whiteOpenings[shortName] = (whiteOpenings[shortName] || 0) + 1;
            else blackOpenings[shortName] = (blackOpenings[shortName] || 0) + 1;
            if (shortName.toLowerCase().includes('gambit')) gambitGames++;
        }
        if (playerColor === 'w' && history[0]) {
            if (history[0].san === 'e4') e4Games++;
            else if (history[0].san === 'd4') d4Games++;
            else if (['c4', 'Nf3', 'g3', 'b3', 'f4'].includes(history[0].san)) flankGames++;
        }

        // Book depth estimate
        let matchedDepth = 0;
        for (const sig of OPENING_BOOK_SIGNATURES) {
            if (sig.moves.length > history.length) continue;
            let ok = true;
            for (let i = 0; i < sig.moves.length; i++) {
                if (history[i].san !== sig.moves[i]) { ok = false; break; }
            }
            if (ok && sig.moves.length > matchedDepth) matchedDepth = sig.moves.length;
        }
        bookDepthSum += Math.ceil(matchedDepth / 2) || Math.min(3, Math.floor(history.length / 4));

        // Replay game cleanly
        const sim = new ChessClass();
        const seenPositions = new Set();
        let hasRepetition = false;
        let myCastled = false;
        let oppCastled = false;
        let myCastleSide = null;
        let oppCastleSide = null;
        let fianchettoed = false;
        let reachedEndgame = false;
        let wasAhead3 = false;
        let wasBehind3 = false;
        let gamePassedPawn = false;
        let symBroken = false;
        let prevMoveBlunder = false;
        let lastOppCaptureSq = null;
        let gameMoves = 0;
        let gameBlunders = 0;
        const devPieces = new Set();
        const movedOpeningSquares = new Set();
        let queensTradedAtPly = null;

        for (let ply = 0; ply < history.length; ply++) {
            const m = history[ply];
            const fenBefore = sim.fen();
            const fenKey = simplifyFenKey(fenBefore);
            if (seenPositions.has(fenKey)) hasRepetition = true;
            seenPositions.add(fenKey);

            const boardBefore = parseFenBoard(fenBefore);
            const inCheckBefore = typeof sim.in_check === 'function' ? sim.in_check() : false;
            const uci = moveToUci(m);

            // Detect symmetry break
            if (!symBroken && m.color === 'b' && ply < 20) {
                const prev = history[ply - 1];
                if (prev) {
                    const fRank = parseInt(prev.from?.[1] || '0', 10);
                    const tRank = parseInt(prev.to?.[1] || '0', 10);
                    const bfRank = parseInt(m.from?.[1] || '0', 10);
                    const btRank = parseInt(m.to?.[1] || '0', 10);
                    if (prev.piece !== m.piece || prev.to?.[0] !== m.to?.[0] || (9 - tRank) !== btRank || (9 - fRank) !== bfRank) {
                        symBroken = true;
                        symBreakSum += Math.ceil((ply + 1) / 2);
                    }
                }
            }

            // Pre-move opportunities for target player (limited sample cost for speed)
            const legalBefore = (m.color === playerColor && ply <= 80) ? sim.moves({ verbose: true }) : null;
            const played = sim.move({ from: m.from, to: m.to, promotion: m.promotion || undefined });
            if (!played) break;

            const fenAfter = sim.fen();
            const boardAfter = parseFenBoard(fenAfter);
            const mcAfter = boardAfter ? getMaterialCounts(boardAfter) : null;

            // Track queen trade ply globally
            if (m.piece === 'q' && m.captured === 'q' && queensTradedAtPly === null) {
                queensTradedAtPly = ply;
            }
            if (m.color === oppColor) {
                if (m.flags?.includes('k')) { oppCastled = true; oppCastleSide = 'k'; }
                else if (m.flags?.includes('q')) { oppCastled = true; oppCastleSide = 'q'; }
                if (m.captured) lastOppCaptureSq = m.to;
                else lastOppCaptureSq = null;
                continue;
            }

            // === Player move analysis ===
            totalPlayerMoves++;
            gameMoves++;
            const pt = (m.piece || 'p').toLowerCase();
            const capPt = (m.captured || '').toLowerCase();
            const flags = String(m.flags || '');
            const san = String(m.san || '');
            const isCheck = san.includes('+') || san.includes('#');
            const isMate = san.includes('#');
            const fullMoveNo = Math.floor(ply / 2) + 1;

            if (pieceCounts[pt] !== undefined) pieceCounts[pt]++;

            // Opening book
            if (ply < MAX_BOOK_PLY && fenKey && uci) {
                if (openingBook[fenKey]) {
                    openingBook[fenKey][uci] = (openingBook[fenKey][uci] || 0) + 1;
                } else if (bookPositions < MAX_BOOK_POSITIONS) {
                    openingBook[fenKey] = { [uci]: 1 };
                    bookPositions++;
                }
            }

            // Phase classification
            const nonPawnSum = mcAfter ? (mcAfter.w.nonPawn + mcAfter.b.nonPawn) : 40;
            const isOpening = ply < 20;
            const isEndgame = ply >= 60 || nonPawnSum <= 22;
            if (isOpening) openingMoves++;
            else if (isEndgame) {
                endgameMoves++;
                reachedEndgame = true;
            } else middlegameMoves++;

            // Material differential
            const myMat = mcAfter ? (playerColor === 'w' ? mcAfter.w.total : mcAfter.b.total) : 0;
            const oppMat = mcAfter ? (playerColor === 'w' ? mcAfter.b.total : mcAfter.w.total) : 0;
            const matDiff = myMat - oppMat;
            if (matDiff >= 3) wasAhead3 = true;
            if (matDiff <= -3) wasBehind3 = true;

            // Bishop pair snapshot in middlegame
            if (ply === 24 && mcAfter) {
                bishopPairSnapshots++;
                const myB = playerColor === 'w' ? mcAfter.w.b : mcAfter.b.b;
                if (myB >= 2) bishopPairKept++;
            }

            // Opening development & fianchetto
            if (isOpening) {
                if ((pt === 'n' || pt === 'b') && m.from !== m.to) devPieces.add(m.from);
                if (pt === 'p' && ['b3', 'g3', 'b6', 'g6'].includes(m.to)) fianchettoed = true;
                if (pt === 'b' && ['b2', 'g2', 'b7', 'g7'].includes(m.to)) fianchettoed = true;
                if (movedOpeningSquares.has(m.from)) openingRepeatMoves++;
                movedOpeningSquares.delete(m.from);
                movedOpeningSquares.add(m.to);
            }

            // Queen trade analysis
            const qOfferedBefore = boardBefore ? isQueenTradeOffered(boardBefore, playerColor) : false;
            if (qOfferedBefore) {
                queenTradesOffered++;
                if (pt === 'q' && capPt === 'q') queenTradesAccepted++;
                else if (pt === 'q') queenTradesDeclined++;
            }
            if (pt === 'q' && capPt === 'q' && !qOfferedBefore) {
                queenTradesInitiated++;
            }

            // Queen activity
            if (pt === 'q') {
                queenTotalMoves++;
                if (ply < 16) earlyQueenSorties++;
                if (isCheck) queenChecks++;
                const toRC = algToRC(m.to);
                if (toRC) {
                    if (toRC.c >= 2 && toRC.c <= 5 && toRC.r >= 2 && toRC.r <= 5) queenCentralMoves++;
                    if (toRC.c <= 1 || toRC.c >= 6) queenWingMoves++;
                }
            }

            // Exchanges & captures
            const isEqualTrade = m.captured && (PIECE_VALUES[capPt] || 0) === (PIECE_VALUES[pt] || 0) && (PIECE_VALUES[pt] || 0) > 0;
            if (matDiff >= 2) {
                simplifyAheadOpp++;
                if (isEqualTrade) simplifyAheadDone++;
            } else if (matDiff <= -2) {
                avoidBehindOpp++;
                if (!isEqualTrade) avoidBehindDone++;
            }

            if (m.captured) {
                captures++;
                const cv = PIECE_VALUES[capPt] || 0;
                const av = PIECE_VALUES[pt] || 0;
                if (cv === av && cv > 0) {
                    equalTrades++;
                    if (pt === 'p') pawnTrades++;
                    else if (pt === 'r') rookTrades++;
                    else if (pt === 'n' || pt === 'b') minorTrades++;
                    if (pt === 'b' && capPt === 'n') bishopForKnight++;
                    if (pt === 'n' && capPt === 'b') knightForBishop++;
                    if (lastOppCaptureSq !== m.to) tradeInitiations++;
                } else if (av === 5 && cv === 3) {
                    exchangeSacs++;
                    pieceSacs++;
                } else if (av - cv >= 2 && cv > 0 && boardAfter && isSimpleBlunderHeuristic(boardAfter, m.to, playerColor)) {
                    pieceSacs++;
                    badTrades++;
                }
            }

            // Recapture & Zwischenzug
            if (lastOppCaptureSq) {
                recaptureOpportunities++;
                if (m.to === lastOppCaptureSq) immediateRecaptures++;
                else if (isCheck || m.captured) zwischenzugs++;
            }

            // Checks & double check
            if (isCheck) {
                checks++;
                if (boardAfter) {
                    const oppKing = findKingRC(boardAfter, oppColor);
                    if (oppKing && getSquareAttackers(boardAfter, oppKing.r, oppKing.c, playerColor).length >= 2) {
                        doubleChecks++;
                    }
                }
            }

            // Castling & King safety
            if (flags.includes('k') || flags.includes('q')) {
                castles++;
                myCastled = true;
                castleMovesSum += fullMoveNo;
                if (flags.includes('k')) { kingsideCastles++; myCastleSide = 'k'; }
                else { queensideCastles++; myCastleSide = 'q'; }
                if (ply <= 24) earlyCastles++;
            } else if (pt === 'k' && ply < 30 && !myCastled) {
                kingWalkMoves++;
            }
            if (pt === 'p' && myCastled && ['h3', 'g3', 'h6', 'g6', 'a3', 'b3', 'a6', 'b6'].includes(m.to)) {
                luftMoves++;
            }

            // Pre-move missed opportunities (free captures & mate in 1)
            if (legalBefore && legalBefore.length > 0 && boardBefore) {
                let hasMate1 = false;
                let hasFreeCap = false;
                for (const lm of legalBefore) {
                    if (lm.san?.includes('#')) hasMate1 = true;
                    if (lm.captured && (PIECE_VALUES[lm.captured] || 0) >= 3) {
                        const rc = algToRC(lm.to);
                        if (rc && getSquareAttackers(boardBefore, rc.r, rc.c, oppColor).length === 0) {
                            hasFreeCap = true;
                        }
                    }
                }
                if (hasMate1) {
                    mateInOneOpportunities++;
                    if (!isMate) missedMateInOne++;
                }
                if (hasFreeCap) {
                    freeCaptureOpportunities++;
                    if (!m.captured) missedFreeCaptures++;
                }
            }

            // Blunder heuristics
            let thisMoveBlunder = false;
            if (ply <= 80 && !m.captured && boardAfter && isSimpleBlunderHeuristic(boardAfter, m.to, playerColor)) {
                hangingMoves++;
                thisMoveBlunder = true;
                if (pt === 'q') hangingQueenMoves++;
            }
            if (thisMoveBlunder) {
                gameBlunders++;
                if (isOpening) openingBlunders++;
                else if (isEndgame) endgameBlunders++;
                else middlegameBlunders++;
            }
            if (prevMoveBlunder) {
                postBlunderOpportunities++;
                if (thisMoveBlunder) blunderAfterBlunder++;
            }
            prevMoveBlunder = thisMoveBlunder;

            if (inCheckBefore) {
                underCheckMoves++;
                if (!thisMoveBlunder) underCheckSafeMoves++;
            }

            // Back rank vulnerability
            if (boardAfter && !isEndgame) {
                backRankVulnSamples++;
                if (detectBackRankVulnerability(boardAfter, playerColor)) backRankVulnMoves++;
            }

            // Forks, pins, skewers, discovered attacks, king zone
            if (boardAfter) {
                const tac = detectForkPinSkewer(boardAfter, m);
                if (tac.fork) forks++;
                if (tac.pin) pins++;
                if (tac.skewer) skewers++;

                // Discovered check / attack (simple: moved piece itself didn't attack king but gave check)
                if (isCheck) {
                    const toRC = algToRC(m.to);
                    const oppKing = findKingRC(boardAfter, oppColor);
                    if (toRC && oppKing) {
                        const myAtts = getPieceAttacksFrom(boardAfter, toRC.r, toRC.c, boardAfter[toRC.r][toRC.c]);
                        if (!myAtts.some(a => a.r === oppKing.r && a.c === oppKing.c)) discoveredAttacks++;
                    }
                }

                // King zone pressure
                const toRC = algToRC(m.to);
                const oppKing = findKingRC(boardAfter, oppColor);
                if (toRC && oppKing && Math.max(Math.abs(toRC.r - oppKing.r), Math.abs(toRC.c - oppKing.c)) <= 2) {
                    kingZoneAttacks++;
                }

                // Piece coordination: moved piece ends up defended by a friendly piece
                if (toRC && pt !== 'k' && getSquareAttackers(boardAfter, toRC.r, toRC.c, playerColor).length > 0) {
                    coordinatedMoves++;
                }

                // Pawn structure sample every 4th player move
                if (gameMoves % 4 === 0) {
                    const ps = evaluatePawnStructure(boardAfter, playerColor);
                    pawnStructSamples++;
                    pawnCenterSum += ps.centerCount;
                    pawnExtCenterSum += ps.extendedCenter;
                    pawnSpaceSum += ps.spaceCount;
                    pawnDoubledSum += ps.doubled;
                    pawnIsolatedSum += ps.isolated;
                    if (ps.total > 0) pawnChainRatioSum += ps.chainCount / ps.total;
                    if (ps.passed > 0) gamePassedPawn = true;
                }

                // Pawn shield when castled
                if (myCastled && gameMoves % 5 === 0) {
                    const myKing = findKingRC(boardAfter, playerColor);
                    const shieldRow = playerColor === 'w' ? 6 : 1;
                    if (myKing) {
                        let sCount = 0;
                        for (let dc = -1; dc <= 1; dc++) {
                            const sc = myKing.c + dc;
                            if (inBounds(shieldRow, sc) && boardAfter[shieldRow][sc]?.color === playerColor && boardAfter[shieldRow][sc]?.type === 'p') {
                                sCount++;
                            }
                        }
                        pawnShieldSamples++;
                        pawnShieldSum += sCount / 3;
                    }
                }
            }

            // Direction, wings, pawns, pieces
            const fromRC = algToRC(m.from);
            const toRC = algToRC(m.to);
            if (fromRC && toRC) {
                const advance = playerColor === 'w' ? (fromRC.r - toRC.r) : (toRC.r - fromRC.r);
                if (advance > 0) forwardMoves++;
                else if (advance < 0) retreatMoves++;

                if (toRC.c >= 5) kingsideMoves++;
                else if (toRC.c <= 2) queensideMoves++;
                else centerMoves++;

                if (pt === 'p') {
                    pawnPushes++;
                    if (flags.includes('e')) enPassants++;
                    const destRank = 8 - toRC.r;
                    const pushedFar = playerColor === 'w' ? destRank >= 4 : destRank <= 5;
                    if (pushedFar) {
                        if (toRC.c >= 5) kingsideStormMoves++;
                        if (toRC.c <= 2) queensideStormMoves++;
                    }
                    if (boardBefore && !m.captured) {
                        const attR = playerColor === 'w' ? toRC.r - 1 : toRC.r + 1;
                        if ((inBounds(attR, toRC.c - 1) && boardBefore[attR][toRC.c - 1]?.color === oppColor && boardBefore[attR][toRC.c - 1]?.type === 'p') ||
                            (inBounds(attR, toRC.c + 1) && boardBefore[attR][toRC.c + 1]?.color === oppColor && boardBefore[attR][toRC.c + 1]?.type === 'p')) {
                            pawnBreaks++;
                        }
                    }
                    if (isEndgame && gamePassedPawn) passedPawnPushes++;
                }

                if (pt === 'n') {
                    knightTotalMoves++;
                    if (toRC.c === 0 || toRC.c === 7) knightRimMoves++;
                    const destRank = 8 - toRC.r;
                    if (toRC.c >= 2 && toRC.c <= 5 && (playerColor === 'w' ? destRank >= 4 && destRank <= 6 : destRank >= 3 && destRank <= 5)) {
                        knightOutposts++;
                    }
                }
                if (pt === 'b') {
                    bishopTotalMoves++;
                    if (toRC.r === toRC.c || toRC.r + toRC.c === 7) bishopLongDiag++;
                }
                if (pt === 'r' && boardAfter) {
                    rookTotalMoves++;
                    if (isFileOpenOrSemiOpen(boardAfter, toRC.c, playerColor) !== 'closed') rookOpenFileMoves++;
                    const sevRow = playerColor === 'w' ? 1 : 6;
                    if (toRC.r === sevRow) rookSeventhMoves++;
                    let sameFileOrRank = false;
                    for (let k = 0; k < 8; k++) {
                        if (k !== toRC.r && boardAfter[k][toRC.c]?.color === playerColor && boardAfter[k][toRC.c]?.type === 'r') sameFileOrRank = true;
                        if (k !== toRC.c && boardAfter[toRC.r][k]?.color === playerColor && boardAfter[toRC.r][k]?.type === 'r') sameFileOrRank = true;
                    }
                    if (sameFileOrRank) rookDoubleMoves++;
                }
                if (pt === 'k' && isEndgame) {
                    endgameKingMoves++;
                }
            }

            if (m.promotion) {
                promotions++;
                if (m.promotion.toLowerCase() !== 'q') underpromotions++;
            }

            if (!m.captured && !isCheck) {
                quietMoves++;
                if (pt === 'p' && ['a3', 'h3', 'a6', 'h6'].includes(m.to)) waitingMoves++;
                else if (pt === 'k' && isEndgame) waitingMoves++;
            }
        }

        // End-of-game summaries
        const finalBoard = parseFenBoard(sim.fen());
        const finalMc = finalBoard ? getMaterialCounts(finalBoard) : null;
        if (myCastled && oppCastled && myCastleSide && oppCastleSide && myCastleSide !== oppCastleSide) {
            oppositeCastles++;
        }
        if (fianchettoed) fianchettoGames++;
        if (gamePassedPawn) passedPawnGames++;
        if (hasRepetition) repetitionGames++;
        if (queensTradedAtPly !== null && queensTradedAtPly < 24) earlyQueenTrades++;
        if (finalMc && (playerColor === 'w' ? finalMc.w.q > 0 : finalMc.b.q > 0)) queenSurvivedGames++;
        devSum += devPieces.size;
        if (!symBroken) symBreakSum += 4;

        if (reachedEndgame) {
            endgameGames++;
            if (isWin) endgameWins++;
            if (finalMc) {
                if (finalMc.w.r + finalMc.b.r >= 2 && finalMc.w.n + finalMc.b.n + finalMc.w.b + finalMc.b.b === 0) {
                    rookEndgameGames++;
                }
                if (finalMc.w.b === 1 && finalMc.b.b === 1 && finalBoard) {
                    let wSq = -1, bSq = -1;
                    for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) {
                        const p = finalBoard[r][c];
                        if (p && p.type === 'b') {
                            if (p.color === 'w') wSq = (r + c) % 2;
                            else bSq = (r + c) % 2;
                        }
                    }
                    if (wSq >= 0 && bSq >= 0 && wSq !== bSq) oppColorBishopGames++;
                }
            }
        }
        if (wasAhead3) { aheadGames++; if (isWin) aheadConversions++; }
        if (wasBehind3) { behindGames++; if (isWin || isDraw) behindComebacks++; }

        if (isLoss && !sim.in_checkmate() && finalMc) {
            const diff = playerColor === 'w' ? (finalMc.b.total - finalMc.w.total) : (finalMc.w.total - finalMc.b.total);
            resignDeficitSum += Math.max(0, diff);
            resignCount++;
        }

        if (sim.in_stalemate()) stalemateDraws++;

        if (sim.in_checkmate() && history.length > 0) {
            const lastMove = history[history.length - 1];
            const mateMoveNo = Math.ceil(history.length / 2);
            if (lastMove.color === playerColor) {
                mateWins++;
                mateMoveSum += mateMoveNo;
                mateCountTotal++;
                if (finalBoard) {
                    const pattern = classifyCheckmatePattern(finalBoard, lastMove, history.length - 1);
                    if (mateCounts[pattern] !== undefined) mateCounts[pattern]++;
                }
            } else {
                mateLosses++;
            }
        }

        if (gameMoves > 0) perGameBlunderRates.push(gameBlunders / gameMoves);
    }

    if (gamesAnalyzed === 0 || totalPlayerMoves === 0) {
        throw new Error('Aucune partie exploitable trouvée pour ce joueur.');
    }

    const avgElo = Number.isFinite(ratingOverride) && ratingOverride > 0
        ? Math.round(ratingOverride)
        : (ratingsCount > 0 ? Math.round(ratingsSum / ratingsCount) : 1200);

    // Preferred mate pattern
    const mateEntries = Object.entries(mateCounts).sort((a, b) => b[1] - a[1]);
    const preferredMatePattern = (mateEntries[0] && mateEntries[0][1] > 0) ? mateEntries[0][0] : 'mixed';
    const mateDen = Math.max(1, mateWins);

    // Core rates
    const captureRate = captures / totalPlayerMoves;
    const checkRate = checks / totalPlayerMoves;
    const tradeTendency = captures > 0 ? equalTrades / captures : 0.4;
    const castleEarlyRate = earlyCastles / gamesAnalyzed;
    const queenEarlyRate = Math.min(1, earlyQueenSorties / Math.max(1, gamesAnalyzed * 2));
    const pawnPushRate = pawnPushes / totalPlayerMoves;
    const blunderRate = Math.min(0.45, hangingMoves / Math.max(1, totalPlayerMoves));
    const openingBlunderRate = Math.min(0.5, openingBlunders / Math.max(1, openingMoves));
    const middlegameBlunderRate = Math.min(0.5, middlegameBlunders / Math.max(1, middlegameMoves));
    const endgameBlunderRate = Math.min(0.5, endgameBlunders / Math.max(1, endgameMoves));
    const qAccept = queenTradesOffered > 0 ? queenTradesAccepted / queenTradesOffered : 0.5;
    const qInit = queenTradesInitiated / Math.max(1, gamesAnalyzed);
    const qDecline = queenTradesOffered > 0 ? queenTradesDeclined / queenTradesOffered : 0.5;
    const simplifyAhead = simplifyAheadOpp > 0 ? simplifyAheadDone / simplifyAheadOpp : tradeTendency;
    const avoidBehind = avoidBehindOpp > 0 ? avoidBehindDone / avoidBehindOpp : (1 - tradeTendency);
    const bForN = minorTrades > 0 ? bishopForKnight / minorTrades : 0.5;
    const nForB = minorTrades > 0 ? knightForBishop / minorTrades : 0.5;
    const kingZoneRate = Math.min(1, kingZoneAttacks / Math.max(1, totalPlayerMoves));
    const agg = Math.min(1, Math.max(0, captureRate * 1.45 + checkRate * 2.2 + kingZoneRate * 0.5 + pawnPushRate * 0.35 - 0.10));
    const ksPlay = kingsideMoves / totalPlayerMoves;
    const qsPlay = queensideMoves / totalPlayerMoves;
    const centerPlay = centerMoves / totalPlayerMoves;
    const avgGameLen = Math.round(totalGamePlies / gamesAnalyzed / 2);

    // Consistency index from variance of per-game blunder rates
    let consistencyPct = 75;
    if (perGameBlunderRates.length >= 2) {
        const mean = perGameBlunderRates.reduce((a, b) => a + b, 0) / perGameBlunderRates.length;
        const variance = perGameBlunderRates.reduce((a, b) => a + (b - mean) ** 2, 0) / perGameBlunderRates.length;
        consistencyPct = Math.round(Math.max(10, Math.min(99, 100 - Math.sqrt(variance) * 320)));
    }

    const piecePreference = {};
    let favoritePieceKey = 'n';
    let maxPieceCount = -1;
    for (const k of Object.keys(pieceCounts)) {
        piecePreference[k] = Number((pieceCounts[k] / totalPlayerMoves).toFixed(3));
        if (k !== 'p' && k !== 'k' && pieceCounts[k] > maxPieceCount) {
            maxPieceCount = pieceCounts[k];
            favoritePieceKey = k;
        }
    }

    const topSort = (obj) => Object.entries(obj).sort((a, b) => b[1] - a[1]).slice(0, 4).map(([name, count]) => ({ name, count }));
    const topWhiteOpenings = topSort(whiteOpenings);
    const topBlackOpenings = topSort(blackOpenings);
    const uniqueOpenings = new Set([...Object.keys(whiteOpenings), ...Object.keys(blackOpenings)]).size;

    const analysisPoints = {
        // 1. Openings (12)
        openingWhitePrimary: topWhiteOpenings[0]?.name || 'Variée',
        openingBlackPrimary: topBlackOpenings[0]?.name || 'Variée',
        openingDiversity: pctRound(uniqueOpenings, Math.max(4, Math.min(12, gamesAnalyzed))),
        e4Frequency: pctRound(e4Games, whiteGamesCount),
        d4Frequency: pctRound(d4Games, whiteGamesCount),
        flankOpeningRate: pctRound(flankGames, whiteGamesCount),
        gambitTendency: pctRound(gambitGames, gamesAnalyzed),
        fianchettoRate: pctRound(fianchettoGames, gamesAnalyzed),
        developmentSpeed: Number((devSum / gamesAnalyzed).toFixed(1)),
        openingPieceRepeatRate: pctRound(openingRepeatMoves, openingMoves),
        bookDepthAvg: Number((bookDepthSum / gamesAnalyzed).toFixed(1)),
        symmetryBreakTempo: Number((symBreakSum / gamesAnalyzed).toFixed(1)),

        // 2. Blunders (12)
        blunderRateOverall: Math.round(blunderRate * 100),
        openingBlunderRate: Math.round(openingBlunderRate * 100),
        middlegameBlunderRate: Math.round(middlegameBlunderRate * 100),
        endgameBlunderRate: Math.round(endgameBlunderRate * 100),
        hangingPieceRate: pctRound(hangingMoves, totalPlayerMoves),
        hangingQueenRate: pctRound(hangingQueenMoves, Math.max(1, queenTotalMoves)),
        missedFreeCaptureRate: pctRound(missedFreeCaptures, freeCaptureOpportunities),
        missedMateInOneRate: pctRound(missedMateInOne, mateInOneOpportunities),
        badTradeBlunderRate: pctRound(badTrades, captures),
        backRankVulnerability: pctRound(backRankVulnMoves, backRankVulnSamples),
        tacticalStability: Math.round(Math.max(0, Math.min(100, (1 - blunderRate * 2.2) * 100))),
        tiltAfterBlunderRate: pctRound(blunderAfterBlunder, postBlunderOpportunities),

        // 3. Exchanges (12)
        overallTradeRate: Math.round(tradeTendency * 100),
        minorPieceTradeRate: pctRound(minorTrades, Math.max(1, equalTrades)),
        bishopForKnightRate: Math.round(bForN * 100),
        knightForBishopRate: Math.round(nForB * 100),
        rookTradeRate: pctRound(rookTrades, Math.max(1, equalTrades)),
        pawnTradeRate: pctRound(pawnTrades, Math.max(1, equalTrades)),
        simplifyWhenAheadRate: Math.round(simplifyAhead * 100),
        avoidTradesWhenBehindRate: Math.round(avoidBehind * 100),
        tradeInitiationRate: pctRound(tradeInitiations, Math.max(1, equalTrades)),
        exchangeSacrificeRate: pctRound(exchangeSacs, totalPlayerMoves),
        pieceSacrificeRate: pctRound(pieceSacs, totalPlayerMoves),
        keepBishopPairRate: pctRound(bishopPairKept, bishopPairSnapshots, 50),

        // 4. Queen (10)
        queenTradeAcceptanceRate: Math.round(qAccept * 100),
        queenTradeInitiationRate: Math.min(100, Math.round(qInit * 100)),
        queenTradeDeclineRate: Math.round(qDecline * 100),
        earlyQueenTradeRate: pctRound(earlyQueenTrades, gamesAnalyzed),
        earlyQueenSortieRate: Math.round(queenEarlyRate * 100),
        queenActivityRate: pctRound(queenTotalMoves, totalPlayerMoves),
        queenCentralizationRate: pctRound(queenCentralMoves, queenTotalMoves),
        queenCheckRate: pctRound(queenChecks, Math.max(1, checks)),
        queenSurvivalRate: pctRound(queenSurvivedGames, gamesAnalyzed),
        queenSideRaidRate: pctRound(queenWingMoves, queenTotalMoves),

        // 5. Checkmates (12)
        preferredMatePattern: MATE_PATTERN_LABELS[preferredMatePattern] || 'Polyvalent',
        backRankMateRate: pctRound(mateCounts.backRank, mateDen),
        smotheredMateRate: pctRound(mateCounts.smothered, mateDen),
        queenKissMateRate: pctRound(mateCounts.queenKiss, mateDen),
        ladderMateRate: pctRound(mateCounts.ladder, mateDen),
        scholarsF7MateRate: pctRound(mateCounts.scholarsF7, mateDen),
        rookMateRate: pctRound(mateCounts.rookMate, mateDen),
        minorPieceMateRate: pctRound(mateCounts.minorPieceMate, mateDen),
        pawnMateRate: pctRound(mateCounts.pawnMate, mateDen),
        checkmateWinShare: pctRound(mateWins, Math.max(1, wins)),
        checkmateLossShare: pctRound(mateLosses, Math.max(1, losses)),
        avgMateMoveNumber: mateCountTotal > 0 ? Math.round(mateMoveSum / mateCountTotal) : avgGameLen,

        // 6. Tactics (12)
        aggressionIndex: Math.round(agg * 100),
        captureRate: Math.round(captureRate * 100),
        checkRate: Math.round(checkRate * 100),
        doubleCheckRate: pctRound(doubleChecks, Math.max(1, checks)),
        forkCreationRate: pctRound(forks, totalPlayerMoves),
        pinUsageRate: pctRound(pins, totalPlayerMoves),
        skewerUsageRate: pctRound(skewers, totalPlayerMoves),
        discoveredAttackRate: pctRound(discoveredAttacks, totalPlayerMoves),
        kingZoneAttackRate: Math.round(kingZoneRate * 100),
        forwardMoveRatio: pctRound(forwardMoves, totalPlayerMoves),
        retreatRate: pctRound(retreatMoves, totalPlayerMoves),
        forcingMoveRate: pctRound(captures + checks, totalPlayerMoves),

        // 7. King Safety (10)
        castleRate: pctRound(castles, gamesAnalyzed),
        kingsideCastleRate: pctRound(kingsideCastles, gamesAnalyzed),
        queensideCastleRate: pctRound(queensideCastles, gamesAnalyzed),
        oppositeSideCastlingRate: pctRound(oppositeCastles, gamesAnalyzed),
        avgCastleMove: castles > 0 ? Number((castleMovesSum / castles).toFixed(1)) : 0,
        noCastleRate: pctRound(gamesAnalyzed - castles, gamesAnalyzed),
        pawnShieldIntactRate: pawnShieldSamples > 0 ? Math.round((pawnShieldSum / pawnShieldSamples) * 100) : 70,
        luftCreationRate: pctRound(luftMoves, gamesAnalyzed),
        kingWalkRate: pctRound(kingWalkMoves, gamesAnalyzed),
        kingSafetyUnderCheck: pctRound(underCheckSafeMoves, underCheckMoves, 80),

        // 8. Pawns (12)
        pawnMoveRate: Math.round(pawnPushRate * 100),
        centerPawnControlRate: pawnStructSamples > 0 ? Math.round(Math.min(100, (pawnCenterSum / pawnStructSamples) * 45)) : 40,
        extendedCenterControl: pawnStructSamples > 0 ? Math.round(Math.min(100, (pawnExtCenterSum / pawnStructSamples) * 22)) : 45,
        kingsidePawnStormRate: pctRound(kingsideStormMoves, Math.max(1, pawnPushes)),
        queensidePawnStormRate: pctRound(queensideStormMoves, Math.max(1, pawnPushes)),
        passedPawnCreationRate: pctRound(passedPawnGames, gamesAnalyzed),
        doubledPawnTolerance: pawnStructSamples > 0 ? Math.round(Math.min(100, (pawnDoubledSum / pawnStructSamples) * 35)) : 15,
        isolatedPawnTolerance: pawnStructSamples > 0 ? Math.round(Math.min(100, (pawnIsolatedSum / pawnStructSamples) * 28)) : 20,
        pawnChainRate: pawnStructSamples > 0 ? Math.round((pawnChainRatioSum / pawnStructSamples) * 100) : 50,
        pawnBreakRate: pctRound(pawnBreaks, Math.max(1, pawnPushes)),
        enPassantRate: pctRound(enPassants, gamesAnalyzed),
        spaceAdvantageRate: pawnStructSamples > 0 ? Math.round(Math.min(100, (pawnSpaceSum / pawnStructSamples) * 25)) : 35,

        // 9. Pieces (12)
        knightUsageRate: Math.round((piecePreference.n || 0) * 100),
        bishopUsageRate: Math.round((piecePreference.b || 0) * 100),
        rookUsageRate: Math.round((piecePreference.r || 0) * 100),
        queenUsageRate: Math.round((piecePreference.q || 0) * 100),
        kingUsageRate: Math.round((piecePreference.k || 0) * 100),
        knightOutpostRate: pctRound(knightOutposts, knightTotalMoves),
        knightRimRate: pctRound(knightRimMoves, knightTotalMoves),
        bishopLongDiagonalRate: pctRound(bishopLongDiag, bishopTotalMoves),
        rookOpenFileRate: pctRound(rookOpenFileMoves, rookTotalMoves),
        rookSeventhRankRate: pctRound(rookSeventhMoves, rookTotalMoves),
        rookDoublingRate: pctRound(rookDoubleMoves, rookTotalMoves),
        pieceCoordinationRate: pctRound(coordinatedMoves, totalPlayerMoves),

        // 10. Endgames (10)
        endgameReachRate: pctRound(endgameGames, gamesAnalyzed),
        endgameWinRate: pctRound(endgameWins, endgameGames, 50),
        endgameKingActivity: pctRound(endgameKingMoves, endgameMoves),
        promotionRate: pctRound(promotions, gamesAnalyzed),
        underpromotionRate: pctRound(underpromotions, promotions),
        passedPawnPushRate: pctRound(passedPawnPushes, endgameMoves),
        oppositeColorBishopRate: pctRound(oppColorBishopGames, Math.max(1, endgameGames)),
        rookEndgameRate: pctRound(rookEndgameGames, Math.max(1, endgameGames)),
        conversionRateWhenAhead: pctRound(aheadConversions, aheadGames, 65),
        comebackRateWhenBehind: pctRound(behindComebacks, behindGames, 20),

        // 11. Profile (10)
        avgGameLengthMoves: avgGameLen,
        miniatureWinRate: pctRound(miniatureWins, Math.max(1, wins)),
        marathonGameRate: pctRound(marathonGames, gamesAnalyzed),
        whiteWinRate: pctRound(whiteWins, whiteGamesCount),
        blackWinRate: pctRound(blackWins, blackGamesCount),
        drawRate: pctRound(draws, gamesAnalyzed),
        stalemateTrapRate: pctRound(stalemateDraws, gamesAnalyzed),
        repetitionRate: pctRound(repetitionGames, gamesAnalyzed),
        resignationThreshold: resignCount > 0 ? Number((resignDeficitSum / resignCount).toFixed(1)) : 5.0,
        fightingSpiritIndex: Math.round(Math.min(100, Math.max(20, (avgGameLen / 45) * 65 + (1 - mateLosses / Math.max(1, losses)) * 20 + pctRound(behindComebacks, behindGames) * 0.25))),

        // 12. Psychology (8)
        kingsidePlayShare: Math.round(ksPlay * 100),
        queensidePlayShare: Math.round(qsPlay * 100),
        centerPlayShare: Math.round(centerPlay * 100),
        quietMoveRate: pctRound(quietMoves, totalPlayerMoves),
        waitingMoveRate: pctRound(waitingMoves, totalPlayerMoves),
        recaptureSpeedImmediacy: pctRound(immediateRecaptures, recaptureOpportunities, 55),
        zwischenzugRate: pctRound(zwischenzugs, recaptureOpportunities, 10),
        consistencyIndex: consistencyPct
    };

    const style = {
        aggression: Number(agg.toFixed(2)),
        captureRate: Number(captureRate.toFixed(2)),
        checkRate: Number(checkRate.toFixed(2)),
        tradeTendency: Number(tradeTendency.toFixed(2)),
        castleEarlyRate: Number(castleEarlyRate.toFixed(2)),
        queenEarlyRate: Number(queenEarlyRate.toFixed(2)),
        earlyQueenSortieRate: Number(queenEarlyRate.toFixed(2)),
        pawnPushRate: Number(pawnPushRate.toFixed(2)),
        blunderRate: Number(blunderRate.toFixed(2)),
        openingBlunderRate: Number(openingBlunderRate.toFixed(2)),
        middlegameBlunderRate: Number(middlegameBlunderRate.toFixed(2)),
        endgameBlunderRate: Number(endgameBlunderRate.toFixed(2)),
        missedMateInOneRate: ratio(missedMateInOne, mateInOneOpportunities, 0),
        queenTradeAcceptance: Number(qAccept.toFixed(2)),
        queenTradeInitiation: Number(Math.min(1, qInit).toFixed(2)),
        simplifyWhenAhead: Number(simplifyAhead.toFixed(2)),
        avoidTradesWhenBehind: Number(avoidBehind.toFixed(2)),
        bishopForKnightRate: Number(bForN.toFixed(2)),
        knightForBishopRate: Number(nForB.toFixed(2)),
        kingsideCastleRate: ratio(kingsideCastles, gamesAnalyzed, 0.65),
        queensideCastleRate: ratio(queensideCastles, gamesAnalyzed, 0.15),
        noCastleRate: ratio(gamesAnalyzed - castles, gamesAnalyzed, 0.1),
        kingZoneAttackRate: Number(kingZoneRate.toFixed(2)),
        sacrificeRate: ratio(pieceSacs, totalPlayerMoves, 0.02),
        rookOpenFileRate: ratio(rookOpenFileMoves, rookTotalMoves, 0.4),
        knightOutpostRate: ratio(knightOutposts, knightTotalMoves, 0.35),
        endgameKingActivity: ratio(endgameKingMoves, endgameMoves, 0.5),
        pawnStormRate: ratio(kingsideStormMoves + queensideStormMoves, pawnPushes, 0.2),
        forwardMoveRatio: ratio(forwardMoves, totalPlayerMoves, 0.55),
        kingsidePlayShare: Number(ksPlay.toFixed(2)),
        queensidePlayShare: Number(qsPlay.toFixed(2)),
        centerPlayShare: Number(centerPlay.toFixed(2)),
        preferredMatePattern,
        piecePreference,
        favoritePiece: PIECE_NAMES_FR[favoritePieceKey] || 'Cavalier'
    };
    style.label = computeStyleLabel(style);

    return {
        username,
        platform,
        avatarUrl: avatarUrl || null,
        rating: avgElo,
        level: eloToDifficultyLevel(avgElo),
        gamesAnalyzed,
        movesAnalyzed: totalPlayerMoves,
        avgGameLength: avgGameLen,
        record: { wins, losses, draws },
        topWhiteOpenings,
        topBlackOpenings,
        preferredMatePattern,
        mateBreakdown: mateCounts,
        bookPositions,
        openingBook,
        bookAdherence: 0.88,
        style,
        analysisPoints,
        analysisCount: ANALYSIS_POINTS_CATALOG.length
    };
}

// ===================================================================
// BOOK COMPILATION, MULTI-PGN PARSER, MANUAL BUILDER & DNA REPORT
// ===================================================================

export function buildOpeningBookFromLines(lines = [], ChessClass) {
    const book = {};
    let positions = 0;
    if (!ChessClass || !Array.isArray(lines)) return { openingBook: book, bookPositions: 0 };

    for (const line of lines) {
        const tokens = Array.isArray(line)
            ? line
            : String(line || '').replace(/\d+\.+/g, ' ').trim().split(/\s+/).filter(Boolean);
        if (tokens.length === 0) continue;

        let sim;
        try {
            sim = new ChessClass();
        } catch {
            continue;
        }
        for (let ply = 0; ply < tokens.length && ply < MAX_BOOK_PLY; ply++) {
            const key = simplifyFenKey(sim.fen());
            let moved = null;
            try {
                moved = sim.move(tokens[ply], { sloppy: true });
            } catch {
                break;
            }
            if (!moved) break;
            const uci = moveToUci(moved);
            if (!book[key]) {
                if (positions >= MAX_BOOK_POSITIONS) break;
                book[key] = { [uci]: 1 };
                positions++;
            } else {
                book[key][uci] = (book[key][uci] || 0) + 1;
            }
        }
    }

    return { openingBook: book, bookPositions: positions };
}

export function parseMultiPgnGames(pgnText) {
    const raw = String(pgnText || '').replace(/\r\n/g, '\n').trim();
    if (!raw) return [];
    const chunks = raw.split(/\n{2,}(?=\[Event\s)/i).map(c => c.trim()).filter(Boolean);
    const games = [];
    for (const chunk of chunks) {
        const getTag = (tag) => {
            const m = chunk.match(new RegExp(`\\[${tag}\\s+"([^"]*)"\\]`, 'i'));
            return m ? m[1] : '';
        };
        games.push({
            white: getTag('White'),
            black: getTag('Black'),
            whiteRating: parseInt(getTag('WhiteElo'), 10) || undefined,
            blackRating: parseInt(getTag('BlackElo'), 10) || undefined,
            opening: getTag('Opening') || '',
            result: getTag('Result') || '',
            pgn: chunk
        });
    }
    return games;
}

export function buildManualCustomBot(config = {}, ChessClass = null) {
    const name = String(config.displayName || config.name || 'Mon Bot').trim().slice(0, 28);
    const elo = Math.max(250, Math.min(3200, Math.round(Number(config.rating ?? 1200))));
    const blunderPct = Math.max(0, Math.min(45, Number(config.blunderPct ?? Math.max(0, Math.round((2200 - elo) / 90)))));
    const aggPct = Math.max(0, Math.min(100, Number(config.aggressionPct ?? 55)));
    const tradePct = Math.max(0, Math.min(100, Number(config.tradePct ?? 50)));
    const qAcceptPct = Math.max(0, Math.min(100, Number(config.queenTradeAcceptPct ?? 50)));
    const bookAdherence = Math.max(0, Math.min(1, Number(config.bookAdherence ?? 0.85)));
    const preferredMate = MATE_PATTERN_LABELS[config.preferredMatePattern] ? config.preferredMatePattern : 'mixed';
    const openingLine = String(config.openingLine || '').trim();
    const lines = openingLine ? openingLine.split('\n').map(l => l.trim()).filter(Boolean) : [];
    const { openingBook, bookPositions } = (lines.length && ChessClass)
        ? buildOpeningBookFromLines(lines, ChessClass)
        : { openingBook: {}, bookPositions: 0 };

    const style = {
        aggression: Number((aggPct / 100).toFixed(2)),
        captureRate: Number(Math.min(0.45, 0.16 + aggPct * 0.0022).toFixed(2)),
        checkRate: Number(Math.min(0.25, 0.04 + aggPct * 0.0014).toFixed(2)),
        tradeTendency: Number((tradePct / 100).toFixed(2)),
        castleEarlyRate: Number((config.castleEarlyPct !== undefined ? config.castleEarlyPct / 100 : 0.65).toFixed(2)),
        queenEarlyRate: Number((config.earlyQueenPct !== undefined ? config.earlyQueenPct / 100 : 0.22).toFixed(2)),
        earlyQueenSortieRate: Number((config.earlyQueenPct !== undefined ? config.earlyQueenPct / 100 : 0.22).toFixed(2)),
        pawnPushRate: Number(Math.min(0.5, 0.22 + aggPct * 0.0018).toFixed(2)),
        blunderRate: Number((blunderPct / 100).toFixed(2)),
        openingBlunderRate: Number(((blunderPct * 0.9) / 100).toFixed(2)),
        middlegameBlunderRate: Number((blunderPct / 100).toFixed(2)),
        endgameBlunderRate: Number(((blunderPct * 1.1) / 100).toFixed(2)),
        queenTradeAcceptance: Number((qAcceptPct / 100).toFixed(2)),
        queenTradeInitiation: Number((tradePct / 100 * 0.7).toFixed(2)),
        simplifyWhenAhead: Number(Math.min(1, tradePct / 100 + 0.15).toFixed(2)),
        avoidTradesWhenBehind: Number(Math.max(0.15, 1 - tradePct / 100).toFixed(2)),
        preferredMatePattern: preferredMate,
        piecePreference: { p: 0.28, n: 0.18, b: 0.16, r: 0.16, q: 0.14, k: 0.08 },
        favoritePiece: aggPct >= 70 ? 'Dame' : tradePct >= 65 ? 'Tour' : 'Cavalier'
    };
    style.label = computeStyleLabel(style);

    const analysisPoints = buildDefaultAnalysisPointsFromStyle({
        style,
        rating: elo,
        whiteOpenings: lines.length ? [{ name: 'Ligne perso', count: lines.length }] : [],
        blackOpenings: []
    });

    return buildCustomBotFromAnalysis({
        username: name,
        platform: 'manual',
        avatarUrl: null,
        rating: elo,
        level: eloToDifficultyLevel(elo),
        gamesAnalyzed: 0,
        movesAnalyzed: 0,
        avgGameLength: 36,
        record: { wins: 0, losses: 0, draws: 0 },
        topWhiteOpenings: lines.length ? [{ name: 'Répertoire personnalisé', count: lines.length }] : [],
        topBlackOpenings: [],
        preferredMatePattern: preferredMate,
        bookPositions,
        openingBook,
        bookAdherence,
        style,
        analysisPoints,
        analysisCount: ANALYSIS_POINTS_CATALOG.length
    }, name);
}

export function buildDefaultAnalysisPointsFromStyle({ style = {}, rating = 1200, whiteOpenings = [], blackOpenings = [] } = {}) {
    const agg = Math.round((style.aggression ?? 0.5) * 100);
    const bl = Math.round((style.blunderRate ?? 0.08) * 100);
    const tr = Math.round((style.tradeTendency ?? 0.5) * 100);
    const qa = Math.round((style.queenTradeAcceptance ?? 0.5) * 100);
    const eq = Math.round((style.earlyQueenSortieRate ?? style.queenEarlyRate ?? 0.2) * 100);
    const ca = Math.round((style.castleEarlyRate ?? 0.6) * 100);
    const mateKey = style.preferredMatePattern || 'mixed';
    const mateLabel = MATE_PATTERN_LABELS[mateKey] || 'Polyvalent';
    const p = {};
    for (const def of ANALYSIS_POINTS_CATALOG) {
        if (def.unit === 'text') p[def.id] = 'Variée';
        else if (def.unit === 'moves') p[def.id] = 34;
        else if (def.unit === 'num') p[def.id] = 3.2;
        else p[def.id] = 35;
    }
    Object.assign(p, {
        openingWhitePrimary: whiteOpenings[0]?.name || 'Variée',
        openingBlackPrimary: blackOpenings[0]?.name || 'Variée',
        openingDiversity: 52,
        e4Frequency: 55,
        d4Frequency: 30,
        flankOpeningRate: 15,
        blunderRateOverall: bl,
        openingBlunderRate: Math.round(bl * 0.85),
        middlegameBlunderRate: bl,
        endgameBlunderRate: Math.round(Math.min(45, bl * 1.15)),
        hangingPieceRate: bl,
        tacticalStability: Math.max(0, Math.min(100, 100 - bl * 2)),
        overallTradeRate: tr,
        simplifyWhenAheadRate: Math.round((style.simplifyWhenAhead ?? Math.min(1, tr / 100 + 0.15)) * 100),
        avoidTradesWhenBehindRate: Math.round((style.avoidTradesWhenBehind ?? Math.max(0.2, 1 - tr / 100)) * 100),
        bishopForKnightRate: Math.round((style.bishopForKnightRate ?? 0.5) * 100),
        knightForBishopRate: Math.round((style.knightForBishopRate ?? 0.5) * 100),
        queenTradeAcceptanceRate: qa,
        queenTradeInitiationRate: Math.round((style.queenTradeInitiation ?? 0.35) * 100),
        queenTradeDeclineRate: Math.max(0, 100 - qa),
        earlyQueenSortieRate: eq,
        preferredMatePattern: mateLabel,
        backRankMateRate: mateKey === 'backRank' ? 42 : 12,
        smotheredMateRate: mateKey === 'smothered' ? 35 : 4,
        queenKissMateRate: mateKey === 'queenKiss' ? 46 : 22,
        ladderMateRate: mateKey === 'ladder' ? 44 : 15,
        scholarsF7MateRate: mateKey === 'scholarsF7' ? 45 : 8,
        rookMateRate: mateKey === 'rookMate' ? 40 : 14,
        minorPieceMateRate: mateKey === 'minorPieceMate' ? 38 : 10,
        pawnMateRate: mateKey === 'pawnMate' ? 30 : 3,
        aggressionIndex: agg,
        captureRate: Math.round((style.captureRate ?? 0.25) * 100),
        checkRate: Math.round((style.checkRate ?? 0.09) * 100),
        castleRate: Math.min(98, Math.max(15, ca + 12)),
        kingsideCastleRate: Math.round((style.kingsideCastleRate ?? 0.65) * 100),
        queensideCastleRate: Math.round((style.queensideCastleRate ?? 0.15) * 100),
        noCastleRate: Math.round((style.noCastleRate ?? 0.12) * 100),
        pawnMoveRate: Math.round((style.pawnPushRate ?? 0.3) * 100),
        consistencyIndex: Math.min(98, Math.max(25, Math.round(rating / 32)))
    });
    return p;
}

export function applyStyleOverridesToBot(bot, overrides = {}) {
    if (!bot) return bot;
    const style = { ...(bot.style || {}) };
    const analysisPoints = { ...(bot.analysisPoints || buildDefaultAnalysisPointsFromStyle({ style, rating: bot.rating, whiteOpenings: bot.topWhiteOpenings, blackOpenings: bot.topBlackOpenings })) };
    let rating = Number(bot.rating || 1200);
    let bookAdherence = Number.isFinite(bot.bookAdherence) ? bot.bookAdherence : 0.85;

    if (Number.isFinite(Number(overrides.rating))) {
        rating = Math.max(250, Math.min(3200, Math.round(Number(overrides.rating))));
    }
    if (Number.isFinite(Number(overrides.blunderPct))) {
        const v = Math.max(0, Math.min(45, Number(overrides.blunderPct)));
        style.blunderRate = Number((v / 100).toFixed(2));
        style.openingBlunderRate = Number(((v * 0.85) / 100).toFixed(2));
        style.middlegameBlunderRate = Number((v / 100).toFixed(2));
        style.endgameBlunderRate = Number((Math.min(45, v * 1.15) / 100).toFixed(2));
        analysisPoints.blunderRateOverall = Math.round(v);
        analysisPoints.tacticalStability = Math.max(0, Math.min(100, Math.round(100 - v * 2)));
    }
    if (Number.isFinite(Number(overrides.aggressionPct))) {
        const v = Math.max(0, Math.min(100, Number(overrides.aggressionPct)));
        style.aggression = Number((v / 100).toFixed(2));
        analysisPoints.aggressionIndex = Math.round(v);
    }
    if (Number.isFinite(Number(overrides.tradePct))) {
        const v = Math.max(0, Math.min(100, Number(overrides.tradePct)));
        style.tradeTendency = Number((v / 100).toFixed(2));
        analysisPoints.overallTradeRate = Math.round(v);
    }
    if (Number.isFinite(Number(overrides.queenTradeAcceptPct))) {
        const v = Math.max(0, Math.min(100, Number(overrides.queenTradeAcceptPct)));
        style.queenTradeAcceptance = Number((v / 100).toFixed(2));
        analysisPoints.queenTradeAcceptanceRate = Math.round(v);
        analysisPoints.queenTradeDeclineRate = Math.round(100 - v);
    }
    if (Number.isFinite(Number(overrides.bookAdherence))) {
        bookAdherence = Math.max(0, Math.min(1, Number(overrides.bookAdherence)));
    }
    if (overrides.preferredMatePattern && MATE_PATTERN_LABELS[overrides.preferredMatePattern]) {
        style.preferredMatePattern = overrides.preferredMatePattern;
        analysisPoints.preferredMatePattern = MATE_PATTERN_LABELS[overrides.preferredMatePattern];
    }
    style.label = computeStyleLabel(style);

    return {
        ...bot,
        rating,
        level: eloToDifficultyLevel(rating),
        bookAdherence,
        style,
        preferredMatePattern: style.preferredMatePattern || bot.preferredMatePattern || 'mixed',
        analysisPoints,
        analysisCount: ANALYSIS_POINTS_CATALOG.length
    };
}

export function getBotAnalysisReport(botOrAnalysis) {
    const src = botOrAnalysis || {};
    const points = src.analysisPoints || buildDefaultAnalysisPointsFromStyle({
        style: src.style || {},
        rating: src.rating || 1200,
        whiteOpenings: src.topWhiteOpenings || [],
        blackOpenings: src.topBlackOpenings || []
    });

    const categories = ANALYSIS_CATEGORIES.map(cat => ({
        ...cat,
        items: ANALYSIS_POINTS_CATALOG
            .filter(d => d.category === cat.id)
            .map(d => ({
                ...d,
                value: points[d.id] !== undefined ? points[d.id] : (d.unit === 'text' ? '—' : 0)
            }))
    }));

    const pillars = [
        { id: 'aggression', label: 'Agressivité', value: Number(points.aggressionIndex ?? 50) },
        { id: 'precision', label: 'Fiabilité (anti-blunder)', value: Number(points.tacticalStability ?? 60) },
        { id: 'trades', label: 'Goût des échanges', value: Number(points.overallTradeRate ?? 50) },
        { id: 'queenTrade', label: 'Acceptation trade Dame', value: Number(points.queenTradeAcceptanceRate ?? 50) },
        { id: 'kingSafety', label: 'Sécurité du Roi', value: Number(points.castleRate ?? 60) },
        { id: 'pawns', label: 'Jeu de pions', value: Number(points.centerPawnControlRate ?? 50) },
        { id: 'endgame', label: 'Finales', value: Number(points.conversionRateWhenAhead ?? 55) },
        { id: 'consistency', label: 'Régularité', value: Number(points.consistencyIndex ?? 65) }
    ];

    return {
        totalPoints: ANALYSIS_POINTS_CATALOG.length,
        pillars,
        categories,
        preferredMatePattern: points.preferredMatePattern || MATE_PATTERN_LABELS[src.preferredMatePattern] || 'Polyvalent'
    };
}

export function buildCustomBotFromAnalysis(analysis, customName = '') {
    const cleanName = String(customName || analysis.username || 'Bot custom').trim().slice(0, 28);
    const id = 'custom_' + analysis.platform + '_' + cleanName.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 14) + '_' + Date.now().toString(36).slice(-4);
    const colors = ['#81b64c', '#5db4e6', '#9e7bdb', '#e58f2a', '#26c2a3', '#d64541'];
    let hash = 0;
    for (let i = 0; i < cleanName.length; i++) hash = (hash * 31 + cleanName.charCodeAt(i)) >>> 0;

    return {
        id,
        isCustom: true,
        tier: 'custom',
        displayName: cleanName,
        username: analysis.username,
        platform: analysis.platform,
        rating: analysis.rating,
        level: analysis.level,
        normalImage: analysis.avatarUrl || null,
        evilImage: null,
        accentColor: colors[hash % colors.length],
        gamesAnalyzed: analysis.gamesAnalyzed || 0,
        movesAnalyzed: analysis.movesAnalyzed || 0,
        avgGameLength: analysis.avgGameLength || 35,
        record: analysis.record || { wins: 0, losses: 0, draws: 0 },
        topWhiteOpenings: analysis.topWhiteOpenings || [],
        topBlackOpenings: analysis.topBlackOpenings || [],
        preferredMatePattern: analysis.preferredMatePattern || analysis.style?.preferredMatePattern || 'mixed',
        bookPositions: analysis.bookPositions || 0,
        openingBook: analysis.openingBook || {},
        bookAdherence: analysis.bookAdherence ?? 0.88,
        style: analysis.style,
        analysisPoints: analysis.analysisPoints || buildDefaultAnalysisPointsFromStyle({
            style: analysis.style,
            rating: analysis.rating,
            whiteOpenings: analysis.topWhiteOpenings,
            blackOpenings: analysis.topBlackOpenings
        }),
        analysisCount: ANALYSIS_POINTS_CATALOG.length,
        createdAt: new Date().toISOString()
    };
}

// ===================================================================
// CHESS.COM & LICHESS API FETCHERS
// ===================================================================

export async function fetchChesscomProfileAndGames(username, maxGames = 50, onProgress = () => {}) {
    const clean = encodeURIComponent(username.trim().toLowerCase());
    onProgress('Récupération du profil Chess.com...');

    let avatarUrl = null;
    let displayUsername = username.trim();
    let ratingOverride = null;

    try {
        const profResp = await fetch(`https://api.chess.com/pub/player/${clean}`);
        if (!profResp.ok) throw new Error('Joueur Chess.com introuvable.');
        const prof = await profResp.json();
        avatarUrl = prof.avatar || null;
        if (prof.username) displayUsername = prof.username;
    } catch (e) {
        throw new Error(e.message || 'Impossible de contacter Chess.com.');
    }

    try {
        const statsResp = await fetch(`https://api.chess.com/pub/player/${clean}/stats`);
        if (statsResp.ok) {
            const stats = await statsResp.json();
            const candidates = [
                stats.chess_rapid?.last?.rating,
                stats.chess_blitz?.last?.rating,
                stats.chess_bullet?.last?.rating
            ].filter(v => Number.isFinite(v) && v > 0);
            if (candidates.length > 0) {
                ratingOverride = Math.round(candidates.reduce((a, b) => a + b, 0) / candidates.length);
            }
        }
    } catch { }

    onProgress('Chargement des archives de parties...');
    const archResp = await fetch(`https://api.chess.com/pub/player/${clean}/games/archives`);
    if (!archResp.ok) throw new Error('Impossible de charger les parties Chess.com.');
    const archData = await archResp.json();
    const archiveUrls = (archData.archives || []).slice().reverse();

    const games = [];
    for (let i = 0; i < archiveUrls.length && games.length < maxGames; i++) {
        onProgress(`Import des parties Chess.com (${games.length}/${maxGames})...`);
        const mResp = await fetch(archiveUrls[i]);
        if (!mResp.ok) continue;
        const mData = await mResp.json();
        const monthGames = (mData.games || []).slice().reverse();
        for (const g of monthGames) {
            if (!g.pgn) continue;
            games.push({
                white: g.white?.username || '',
                black: g.black?.username || '',
                whiteRating: g.white?.rating,
                blackRating: g.black?.rating,
                pgn: g.pgn
            });
            if (games.length >= maxGames) break;
        }
    }

    return { username: displayUsername, platform: 'chesscom', avatarUrl, ratingOverride, games };
}

export async function fetchLichessProfileAndGames(username, maxGames = 50, onProgress = () => {}) {
    const clean = encodeURIComponent(username.trim());
    onProgress('Récupération du profil Lichess...');

    let displayUsername = username.trim();
    let ratingOverride = null;

    const profResp = await fetch(`https://lichess.org/api/user/${clean}`);
    if (!profResp.ok) throw new Error('Joueur Lichess introuvable.');
    const prof = await profResp.json();
    if (prof.username) displayUsername = prof.username;
    const perfs = prof.perfs || {};
    const ratingCandidates = [perfs.rapid?.rating, perfs.blitz?.rating, perfs.classical?.rating, perfs.bullet?.rating]
        .filter(v => Number.isFinite(v) && v > 0);
    if (ratingCandidates.length > 0) {
        ratingOverride = Math.round(ratingCandidates[0]);
    }

    onProgress(`Import des ${maxGames} dernières parties Lichess...`);
    const gamesUrl = `https://lichess.org/api/games/user/${clean}?max=${maxGames}&pgnInJson=true&clocks=false&evals=false&opening=true&tags=true`;
    const gamesResp = await fetch(gamesUrl, { headers: { Accept: 'application/x-ndjson' } });
    if (!gamesResp.ok) throw new Error('Impossible de charger les parties Lichess.');
    const text = await gamesResp.text();
    const lines = text.trim().split('\n');
    const games = [];
    for (const line of lines) {
        if (!line.trim()) continue;
        try {
            const obj = JSON.parse(line);
            if (!obj.pgn) continue;
            games.push({
                white: obj.players?.white?.user?.name || obj.players?.white?.userId || '',
                black: obj.players?.black?.user?.name || obj.players?.black?.userId || '',
                whiteRating: obj.players?.white?.rating,
                blackRating: obj.players?.black?.rating,
                opening: obj.opening?.name || '',
                pgn: obj.pgn
            });
        } catch { }
    }

    return { username: displayUsername, platform: 'lichess', avatarUrl: null, ratingOverride, games };
}
