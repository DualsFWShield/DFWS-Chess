/**
 * DFWChess — pure puzzle helpers (no DOM).
 *
 * - Lichess puzzle mapping (batch / daily payloads → local puzzle shape)
 * - FEN reconstruction from the game PGN when the API omits `fen`
 * - Expected-move picking for the local chess.js build (which ignores
 *   from/to filters in moves()).
 */
import { Chess } from './chess.js';

export const LICHESS_API_ORIGIN = 'https://lichess.org';

/** Filters shown on the Problèmes page. Angles verified against the public batch API. */
export const LICHESS_ANGLES = Object.freeze([
    { angle: 'mix', label: 'Tous' },
    { angle: 'mateIn1', label: 'Mat en 1' },
    { angle: 'mateIn2', label: 'Mat en 2' },
    { angle: 'fork', label: 'Fourchette' },
    { angle: 'pin', label: 'Clouage' },
    { angle: 'sacrifice', label: 'Sacrifice' },
    { angle: 'endgame', label: 'Finale' },
    { angle: 'promotion', label: 'Promotion' }
]);

/** Lichess theme slug → French label. */
export const LICHESS_THEME_LABELS = Object.freeze({
    mate: 'Mat',
    mateIn1: 'Mat en 1',
    mateIn2: 'Mat en 2',
    mateIn3: 'Mat en 3',
    mateIn4: 'Mat en 4',
    mateIn5: 'Mat en 5',
    oneMove: 'Mat en 1',
    fork: 'Fourchette',
    pin: 'Clouage',
    skewer: 'Enfilade',
    sacrifice: 'Sacrifice',
    endgame: 'Finale',
    promotion: 'Promotion',
    advantage: 'Avantage',
    hangingPiece: 'Pièce en prise',
    defensiveMove: 'Défense',
    discoveredAttack: 'Attaque à la découverte',
    deflection: 'Déviation',
    captureDefender: 'Défenseur capturé',
    attraction: 'Attraction',
    interference: 'Interférence',
    quietMove: 'Coup calme',
    xRayAttack: 'Rayon X',
    zugzwang: 'Zugzwang',
    trappedPiece: 'Pièce piégée',
    kingsideAttack: 'Attaque du roi',
    queensideAttack: 'Attaque dame',
    crushing: 'Position gagnante',
    short: 'Court',
    long: 'Long',
    middlegame: 'Milieu de jeu',
    opening: 'Ouverture'
});

const THEME_HINTS = Object.freeze({
    mateIn1: 'Cherchez un échec et mat en un coup.',
    mateIn2: 'Cherchez une suite forcée de deux coups.',
    mateIn3: 'Cherchez une combinaison de mat en trois coups.',
    fork: 'Cherchez une fourchette qui attaque deux pièces à la fois.',
    pin: 'Cherchez un clouage pour immobiliser une pièce.',
    sacrifice: 'Un sacrifice peut ouvrir la combinaison gagnante.',
    endgame: 'En finale, chaque tempo compte : activez vos pièces.',
    promotion: 'Pensez à promouvoir un pion.',
    advantage: 'Cherchez le coup qui gagne un avantage décisif.',
    hangingPiece: 'Repérez une pièce adverse mal défendue.',
    defensiveMove: 'Cherchez le meilleur coup de défense.'
});

/** Strips PGN annotations and returns the SAN move list. */
export function parsePgnMoves(pgn) {
    let text = String(pgn ?? '');
    text = text
        .replace(/\{[^}]*\}/g, ' ')
        .replace(/;[^\n]*/g, ' ')
        .replace(/\([^)]*\)/g, ' ')
        .replace(/\$\d+/g, ' ')
        .replace(/\r?\n/g, ' ');
    const tokens = text.trim().split(/\s+/).filter(Boolean);
    const moves = [];
    for (const token of tokens) {
        if (/^(1-0|0-1|1\/2-1\/2|\*)$/.test(token)) continue;
        if (/^\d+\.(\.\.)?$/.test(token)) continue;
        const stripped = token
            .replace(/^\d+\.(\.\.)?/, '')
            .replace(/[!?]+$/g, '')
            .replace(/e\.p\.?$/i, '');
        if (!stripped) continue;
        if (/^(1-0|0-1|1\/2-1\/2|\*)$/.test(stripped)) continue;
        moves.push(stripped);
    }
    return moves;
}

function splitUci(uci) {
    const value = String(uci ?? '');
    if (!/^[a-h][1-8][a-h][1-8][qrbn]?$/.test(value)) return null;
    return { from: value.slice(0, 2), to: value.slice(2, 4), promotion: value[4] || undefined };
}

/**
 * Finds the legal move on `game` matching a UCI string. Unlike moves({from,to})
 * in the bundled chess.js, this enumerates every legal move and filters here.
 */
export function findExpectedMove(game, expectedUci) {
    const parts = splitUci(expectedUci);
    if (!parts) return null;
    const legal = game.moves({ verbose: true }).filter(m => m.from === parts.from && m.to === parts.to);
    if (!legal.length) return null;
    if (parts.promotion) {
        return legal.find(m => (m.promotion || '') === parts.promotion) || null;
    }
    return legal.find(m => !m.promotion) || legal[0];
}

/**
 * Picks which legal move (already filtered to a clicked from/to) to play.
 * When several promotions exist, prefer the expected piece, then queen.
 */
export function pickMoveForExpected(legalMoves, expectedUci) {
    if (!Array.isArray(legalMoves) || !legalMoves.length) return null;
    const parts = splitUci(expectedUci);
    const wanted = parts?.promotion || 'q';
    if (legalMoves.length === 1) return legalMoves[0];
    return legalMoves.find(m => (m.promotion || '') === wanted)
        || legalMoves.find(m => (m.promotion || '') === 'q')
        || legalMoves[0];
}

function firstSolutionMoveIsLegal(fen, solution, ChessClass) {
    if (!solution.length) return true;
    try {
        const check = new ChessClass(fen);
        return Boolean(findExpectedMove(check, solution[0]));
    } catch (_) {
        return false;
    }
}

/**
 * Resolves the FEN of a Lichess puzzle.
 *
 * Batch items usually omit `fen`. Lichess' `initialPly` counts plies up to
 * and including the move that led to the puzzle position, so replaying
 * `initialPly + 1` plies of the game PGN reproduces the position where the
 * solver is to move. Every candidate position is validated by checking that
 * `solution[0]` is legal.
 */
export function computeLichessFen(game, puzzle, ChessClass = Chess) {
    const solution = Array.isArray(puzzle?.solution) ? puzzle.solution : [];
    const apiFen = typeof puzzle?.fen === 'string' && puzzle.fen.trim() ? puzzle.fen.trim() : null;
    if (apiFen) {
        try {
            new ChessClass(apiFen);
            if (firstSolutionMoveIsLegal(apiFen, solution, ChessClass)) return apiFen;
        } catch (_) { /* try the PGN replay below */ }
    }

    const moves = parsePgnMoves(game?.pgn);
    if (!moves.length) return null;

    const total = moves.length;
    const initialPly = Number.isInteger(puzzle?.initialPly) && puzzle.initialPly >= 0
        ? puzzle.initialPly
        : null;
    const preferred = initialPly === null ? total : Math.min(total, initialPly + 1);

    const candidates = [];
    if (initialPly !== null) {
        candidates.push(preferred, Math.min(total, initialPly), Math.min(total, initialPly + 2));
    }
    for (let n = preferred; n >= 0; n--) candidates.push(n);
    for (let n = preferred + 1; n <= total; n++) candidates.push(n);

    const seen = new Set();
    for (const count of candidates) {
        if (count < 0 || count > total || seen.has(count)) continue;
        seen.add(count);
        const replay = new ChessClass();
        let ok = true;
        for (let i = 0; i < count; i++) {
            if (!replay.move(moves[i], { sloppy: true })) {
                ok = false;
                break;
            }
        }
        if (!ok) continue;
        const fen = replay.fen();
        if (firstSolutionMoveIsLegal(fen, solution, ChessClass)) return fen;
    }
    return null;
}

function pickThemeLabel(themes, angleLabel) {
    const priority = ['install', 'mateIn1', 'mateIn2', 'mateIn3', 'mate', 'fork', 'pin', 'sacrifice',
        'promotion', 'endgame', 'advantage', 'hangingPiece', 'defensiveMove'];
    for (const slug of priority) {
        if (themes.includes(slug) && LICHESS_THEME_LABELS[slug]) return LICHESS_THEME_LABELS[slug];
    }
    for (const slug of themes) {
        if (LICHESS_THEME_LABELS[slug]) return LICHESS_THEME_LABELS[slug];
    }
    return angleLabel || 'Tactique';
}

function pickHint(themes, label) {
    for (const slug of ['mateIn1', 'mateIn2', 'mateIn3', 'fork', 'pin', 'sacrifice', 'promotion', 'endgame', 'advantage', 'hangingPiece', 'defensiveMove']) {
        if (themes.includes(slug) && THEME_HINTS[slug]) return THEME_HINTS[slug];
    }
    if (themes.includes('mate')) return 'Cherchez une suite d’échecs qui aboutit au mat.';
    return `Cherchez la meilleure continuation tactique (${label.toLowerCase()}).`;
}

function buildSanLine(fen, solution) {
    const game = new Chess(fen);
    const sans = [];
    for (const uci of solution) {
        const parts = splitUci(uci);
        if (!parts) return null;
        const move = game.move({ from: parts.from, to: parts.to, promotion: parts.promotion });
        if (!move) return null;
        sans.push(move.san);
    }
    return { sans, checkmate: game.in_checkmate() };
}

/**
 * Maps one Lichess puzzle item ({ game, puzzle }) to the local puzzle shape.
 * Returns null if the item is invalid or its solution cannot be replayed.
 */
export function normalizeLichessPuzzle(item, { angleLabel = '' } = {}) {
    if (!item || typeof item !== 'object') return null;
    const puzzle = item.puzzle;
    if (!puzzle || typeof puzzle !== 'object') return null;
    const id = String(puzzle.id ?? '');
    if (!/^[A-Za-z0-9]{1,16}$/.test(id)) return null;
    if (!Array.isArray(puzzle.solution) || !puzzle.solution.length) return null;
    const solution = [];
    for (const uci of puzzle.solution) {
        const parts = splitUci(uci);
        if (!parts) return null;
        solution.push(String(uci));
    }

    const fen = computeLichessFen(item.game || {}, puzzle);
    if (!fen) return null;

    const line = buildSanLine(fen, solution);
    if (!line) return null;

    const themes = Array.isArray(puzzle.themes)
        ? puzzle.themes.filter(t => typeof t === 'string' && t.length <= 32).slice(0, 10)
        : [];
    const label = pickThemeLabel(themes, angleLabel);
    const rawRating = Number(puzzle.rating);
    const rating = Number.isFinite(rawRating) && rawRating > 0 ? Math.round(rawRating) : 1500;
    const difficulty = rating < 1400 ? 1 : rating < 1800 ? 2 : 3;

    return {
        id: `lichess-${id}`,
        title: `${label} · ${rating}`,
        theme: label,
        themes,
        difficulty,
        fen,
        solution,
        goal: line.checkmate ? 'mate' : 'line',
        hint: pickHint(themes, label),
        explanation: `Solution Lichess : ${line.sans.join(' ')}.`,
        source: 'lichess',
        lichessId: id,
        rating,
        url: `https://lichess.org/training/${id}`
    };
}

/** Maps a batch payload ({ puzzles: [...] }) or a daily payload ({ game, puzzle }). */
export function normalizeLichessBatch(payload, { angleLabel = '' } = {}) {
    if (!payload || typeof payload !== 'object') return [];
    const items = Array.isArray(payload.puzzles)
        ? payload.puzzles
        : (payload.puzzle && payload.game ? [payload] : []);
    const out = [];
    const seen = new Set();
    for (const item of items) {
        const mapped = normalizeLichessPuzzle(item, { angleLabel });
        if (mapped && !seen.has(mapped.id)) {
            seen.add(mapped.id);
            out.push(mapped);
        }
    }
    return out;
}

export function buildLichessBatchUrl(angle = 'mix', nb = 12, difficulty = '') {
    const cleanAngle = String(angle || 'mix').replace(/[^A-Za-z0-9]/g, '') || 'mix';
    const count = Math.min(50, Math.max(1, Math.round(Number(nb) || 12)));
    const url = new URL(`/api/puzzle/batch/${cleanAngle}`, LICHESS_API_ORIGIN);
    url.searchParams.set('nb', String(count));
    if (difficulty) url.searchParams.set('difficulty', String(difficulty).replace(/[^a-z]/gi, ''));
    return url.toString();
}

/**
 * Single random puzzle for an angle. Used to top up a "next batch" because
 * the batch endpoint serves a cached (identical) selection per angle.
 */
export function buildLichessNextUrl(angle = 'mix') {
    const cleanAngle = String(angle || 'mix').replace(/[^A-Za-z0-9]/g, '') || 'mix';
    const url = new URL('/api/puzzle/next', LICHESS_API_ORIGIN);
    url.searchParams.set('angle', cleanAngle);
    return url.toString();
}
