/**
 * DFWChess — Puzzle library (pure data, no DOM).
 *
 * Every puzzle is a FEN plus a forced solution line in UCI notation:
 * the first move is the solver's move, the next one is the scripted
 * (best) opponent reply, and so on. `scripts/puzzles.test.mjs` checks
 * that every line is legal and ends with checkmate when `goal` is 'mate'.
 */
export const PUZZLES = [
    {
        id: 'back-rank',
        title: 'Mat du couloir',
        theme: 'Mat en 1',
        difficulty: 1,
        fen: '6k1/5ppp/8/8/8/8/5PPP/R5K1 w - - 0 1',
        solution: ['a1a8'],
        goal: 'mate',
        hint: 'La 8e rangée est libre : votre tour peut y pénétrer.',
        explanation: 'Ra8# : le roi noir est étouffé par ses propres pions et ne peut pas s’échapper.'
    },
    {
        id: 'scholar-mate',
        title: 'Mat du berger',
        theme: 'Mat en 1',
        difficulty: 1,
        fen: 'r1bqkbnr/pppp1ppp/2n5/4p3/2B1P3/5Q2/PPPP1PPP/RNB1K1NR w KQkq - 4 4',
        solution: ['f3f7'],
        goal: 'mate',
        hint: 'Le pion f7 n’est défendu que par le roi noir.',
        explanation: 'Qxf7# : la dame soutenue par le fou de c4 mate le roi noir.'
    },
    {
        id: 'smothered-mate',
        title: 'Mat à l’étouffée',
        theme: 'Mat en 1',
        difficulty: 2,
        fen: '6rk/6pp/8/6N1/8/8/8/6K1 w - - 0 1',
        solution: ['g5f7'],
        goal: 'mate',
        hint: 'Le roi noir est prisonnier de ses propres pièces.',
        explanation: 'Nf7# : le cavalier donne échec sans pouvoir être capturé, et le roi n’a aucune case libre.'
    },
    {
        id: 'queen-back-rank',
        title: 'Dame sur la 8e',
        theme: 'Mat en 1',
        difficulty: 1,
        fen: '6k1/5ppp/8/8/8/8/8/4Q1K1 w - - 0 1',
        solution: ['e1e8'],
        goal: 'mate',
        hint: 'Toutes les fuites du roi sont bloquées par ses pions.',
        explanation: 'Qe8# : la dame balaie la 8e rangée, le roi noir n’a plus une seule case.'
    },
    {
        id: 'fools-mate',
        title: 'Piège du fou',
        theme: 'Mat en 1',
        difficulty: 2,
        fen: 'rnbqkbnr/pppp1ppp/8/4p3/6P1/5P2/PPPPP2P/RNBQKBNR b KQkq - 0 1',
        solution: ['d8h4'],
        goal: 'mate',
        hint: 'Les Noirs peuvent frapper immédiatement le roi blanc affaibli.',
        explanation: 'Qh4# : après 1.g4 e5 2.f3, la dame noire mate le long de la diagonale h4-d8.'
    },
    {
        id: 'queen-king-mate',
        title: 'Dame et roi',
        theme: 'Mat en 1',
        difficulty: 1,
        fen: '7k/5K2/8/8/8/8/8/6Q1 w - - 0 1',
        solution: ['g1g7'],
        goal: 'mate',
        hint: 'Votre roi protège déjà la case g7.',
        explanation: 'Qg7# : la dame est protégée par le roi, qui contrôle aussi g8 et h7.'
    },
    {
        id: 'mate-in-two',
        title: 'Mat en deux coups',
        theme: 'Mat en 2',
        difficulty: 3,
        fen: '6k1/8/6K1/8/8/8/8/7Q w - - 0 1',
        solution: ['h1h7', 'g8f8', 'h7f7'],
        goal: 'mate',
        hint: 'Commencez par un échec qui force le roi vers f8.',
        explanation: '1.Qh7+ Kf8 2.Qf7# : le premier échec force le roi à fuir, le second conclut.'
    },
    {
        id: 'knight-fork-rook',
        title: 'Fourchette royale',
        theme: 'Fourchette',
        difficulty: 2,
        fen: 'r3k3/ppp2ppp/8/1N6/8/8/PPP2PPP/4K3 w - - 0 1',
        solution: ['b5c7', 'e8d8', 'c7a8'],
        goal: 'line',
        hint: 'Cherchez un échec qui attaque aussi la tour a8.',
        explanation: 'Nc7+ fourche le roi et la tour : après le déplacement du roi, Nxa8 gagne la tour.'
    },
    {
        id: 'knight-fork-queen',
        title: 'Fourchette à la dame',
        theme: 'Fourchette',
        difficulty: 3,
        fen: '3q3k/8/8/6N1/8/8/8/6K1 w - - 0 1',
        solution: ['g5f7', 'h8g8', 'f7d8'],
        goal: 'line',
        hint: 'Un échec au cavalier peut aussi attaquer la dame.',
        explanation: 'Nf7+ force le roi à bouger, puis Nxd8 gagne la dame.'
    },
    {
        id: 'promotion',
        title: 'Promotion décisive',
        theme: 'Promotion',
        difficulty: 1,
        fen: '8/4P3/8/8/8/8/k7/4K3 w - - 0 1',
        solution: ['e7e8q'],
        goal: 'line',
        hint: 'Le pion est à un pas de la promotion.',
        explanation: 'e8=Q : promouvoir en dame donne immédiatement une pièce majeure.'
    },
    {
        id: 'win-queen',
        title: 'Sacrifice gagnant',
        theme: 'Gain de pièce',
        difficulty: 2,
        fen: '3qk3/8/8/8/8/8/8/3RK3 w - - 0 1',
        solution: ['d1d8', 'e8d8'],
        goal: 'line',
        hint: 'La dame noire est alignée avec votre tour.',
        explanation: 'Rxd8+ Kxd8 : la tour échange contre la dame, un gain net de 4 points.'
    }
];

export const PUZZLE_THEMES = ['Tous', ...Array.from(new Set(PUZZLES.map(p => p.theme)))];
