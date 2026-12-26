// --- bot-engine.js ---
// Difficulty separation (Skill Level + MultiPV + controlled blunders)
// and custom bot cloning from Chess.com / Lichess games.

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

export const MAX_BOOK_POSITIONS = 600;
export const MAX_BOOK_PLY = 24;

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

export function simplifyFenKey(fen) {
    if (!fen || typeof fen !== 'string') return '';
    return fen.split(' ').slice(0, 4).join(' ');
}

export function moveToUci(move) {
    if (!move) return '';
    if (typeof move === 'string') return move.toLowerCase();
    return (move.from + move.to + (move.promotion || '')).toLowerCase();
}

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

export function scoreStyleBias(moveObj, style, ply = 0) {
    if (!moveObj || !style) return 0;
    let bias = 0;

    const agg = Number(style.aggression ?? 0.5);
    const capRate = Number(style.captureRate ?? 0.25);
    const tradeTend = Number(style.tradeTendency ?? 0.5);
    const castleEarly = Number(style.castleEarlyRate ?? 0.5);
    const queenEarly = Number(style.queenEarlyRate ?? 0.2);
    const pawnPush = Number(style.pawnPushRate ?? 0.3);

    const isCheck = typeof moveObj.san === 'string' && (moveObj.san.includes('+') || moveObj.san.includes('#'));
    const isCapture = !!moveObj.captured;
    const isCastle = typeof moveObj.flags === 'string' && (moveObj.flags.includes('k') || moveObj.flags.includes('q'));
    const pieceType = (moveObj.piece || '').toLowerCase();

    if (isCheck) {
        bias += (agg - 0.35) * 35;
    }
    if (isCapture) {
        const capVal = PIECE_VALUES[moveObj.captured.toLowerCase()] || 0;
        const attVal = PIECE_VALUES[pieceType] || 0;
        bias += (capRate - 0.22) * 40;
        if (capVal === attVal && capVal > 0) {
            bias += (tradeTend - 0.45) * 28;
        }
    }
    if (isCastle && ply <= 26) {
        bias += (castleEarly - 0.4) * 38;
    }
    if (pieceType === 'q' && ply <= 14) {
        bias += (queenEarly - 0.25) * 32;
    }
    if (pieceType === 'p') {
        const fromRank = parseInt(moveObj.from?.[1] || '0', 10);
        const toRank = parseInt(moveObj.to?.[1] || '0', 10);
        const advance = moveObj.color === 'w' ? (toRank - fromRank) : (fromRank - toRank);
        if (advance >= 1) {
            bias += (pawnPush - 0.3) * 18;
        }
    }
    if (style.piecePreference && style.piecePreference[pieceType] !== undefined) {
        const avg = 1 / 6;
        const diff = style.piecePreference[pieceType] - avg;
        bias += diff * 45;
    }

    return Math.max(-45, Math.min(45, bias));
}

function getMoveFromUci(legalMoves, uci) {
    if (!Array.isArray(legalMoves) || !uci) return null;
    const target = uci.toLowerCase();
    return legalMoves.find(m => moveToUci(m) === target) ||
        legalMoves.find(m => (m.from + m.to).toLowerCase() === target.slice(0, 4)) ||
        null;
}

export function chooseBotMove({
    candidates = [],
    fallbackMove = null,
    legalMoves = [],
    fen = '',
    level = 4,
    bot = null,
    ply = 0,
    rng = Math.random
}) {
    const profile = getDifficultyProfile(level);
    const legalUcis = new Set((legalMoves || []).map(moveToUci));
    const isLegal = (uci) => uci && (legalUcis.size === 0 || legalUcis.has(uci.toLowerCase()));

    // 1. Custom bot opening book (plays the cloned user's real openings!)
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

    // 2. Very low levels (or high blunder custom bots): occasional random legal move
    const extraBlunder = Number.isFinite(bot?.style?.blunderRate)
        ? Math.max(0, bot.style.blunderRate - 0.12) * 0.65
        : 0;
    const randomChance = Math.min(0.60, profile.randomMoveChance + extraBlunder * 0.4);
    const blunderChance = Math.min(0.55, profile.blunderChance + extraBlunder);

    if (legalMoves.length > 1 && rng() < randomChance) {
        // Avoid instant hanging? No, low levels genuinely miss simple things.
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

    // Don't throw away a forced mate in 1 at level >= 6
    const best = sorted[0];
    if (best.mate === 1 && profile.level >= 6) {
        return { uci: best.uci, source: 'mate1' };
    }

    // 3. Apply personality / style bias for custom bots
    const style = bot?.style || null;
    const scored = sorted.map(c => {
        const moveObj = getMoveFromUci(legalMoves, c.uci);
        const bias = style ? scoreStyleBias(moveObj, style, ply) : 0;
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
// CUSTOM BOT CLONING (Chess.com & Lichess)
// ===================================================================

function detectOpeningName(sanMoves) {
    const book = [
        { moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4'], name: 'Italienne' },
        { moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5'], name: 'Espagnole' },
        { moves: ['e4', 'e5', 'Nf3', 'Nf6'], name: 'Petroff' },
        { moves: ['e4', 'e5', 'Nf3', 'd6'], name: 'Philidor' },
        { moves: ['e4', 'e5', 'Bc4'], name: 'Ouverture du fou' },
        { moves: ['e4', 'e5', 'Nc3'], name: 'Viennoise' },
        { moves: ['e4', 'e5', 'f4'], name: 'Gambit du roi' },
        { moves: ['e4', 'e5'], name: 'Partie ouverte' },
        { moves: ['e4', 'c5'], name: 'Sicilienne' },
        { moves: ['e4', 'e6'], name: 'Française' },
        { moves: ['e4', 'c6'], name: 'Caro-Kann' },
        { moves: ['e4', 'd5'], name: 'Scandinave' },
        { moves: ['e4', 'Nf6'], name: 'Alekhine' },
        { moves: ['e4', 'd6'], name: 'Pirc' },
        { moves: ['e4', 'g6'], name: 'Moderne' },
        { moves: ['d4', 'd5', 'c4'], name: 'Gambit dame' },
        { moves: ['d4', 'd5'], name: 'Partie fermée' },
        { moves: ['d4', 'Nf6', 'c4', 'e6'], name: 'Nimzo-indienne' },
        { moves: ['d4', 'Nf6', 'c4', 'g6'], name: 'Est-indienne' },
        { moves: ['d4', 'Nf6'], name: 'Défense indienne' },
        { moves: ['d4', 'f5'], name: 'Hollandaise' },
        { moves: ['c4'], name: 'Anglaise' },
        { moves: ['Nf3'], name: 'Réti' },
        { moves: ['g3'], name: 'Flanc roi' },
        { moves: ['b3'], name: 'Larsen' },
        { moves: ['f4'], name: 'Bird' }
    ];
    let best = null;
    for (const entry of book) {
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

function isSimpleBlunderHeuristic(gameAfter, movedSquare, moverColor) {
    // Quick hanging-piece check: can opponent immediately capture the moved non-pawn piece
    // with a lower-value piece or while it is undefended?
    const piece = gameAfter.get(movedSquare);
    if (!piece || piece.type === 'p' || piece.type === 'k') return false;
    const val = PIECE_VALUES[piece.type] || 0;
    const oppMoves = gameAfter.moves({ verbose: true });
    const captures = oppMoves.filter(m => m.to === movedSquare && m.captured);
    if (captures.length === 0) return false;
    for (const cap of captures) {
        const attVal = PIECE_VALUES[(cap.piece || '').toLowerCase()] || 0;
        if (attVal < val) return true;
    }
    return false;
}

function computeStyleLabel(style) {
    if (style.blunderRate >= 0.16) return 'Audacieux & imprévisible';
    if (style.aggression >= 0.62 && style.captureRate >= 0.28) return 'Offensif & tactique';
    if (style.checkRate >= 0.14) return 'Chasseur de roi';
    if (style.tradeTendency >= 0.62) return 'Simplificateur solide';
    if (style.castleEarlyRate >= 0.68 && style.aggression < 0.5) return 'Positionnel & prudent';
    if (style.pawnPushRate >= 0.40) return 'Dynamique & ambitieux';
    return 'Équilibré & polyvalent';
}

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

    let gamesAnalyzed = 0;
    let totalPlayerMoves = 0;
    let captures = 0;
    let checks = 0;
    let equalTrades = 0;
    let castles = 0;
    let earlyCastles = 0;
    let earlyQueenMoves = 0;
    let pawnPushes = 0;
    let hangingMoves = 0;
    let totalGamePlies = 0;
    let ratingsSum = 0;
    let ratingsCount = 0;
    let wins = 0;
    let losses = 0;
    let draws = 0;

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
        else if (whiteName.includes(targetLower)) playerColor = 'w';
        else if (blackName.includes(targetLower)) playerColor = 'b';
        if (!playerColor) continue;

        const history = loader.history({ verbose: true });
        if (history.length < 4) continue;

        gamesAnalyzed++;
        totalGamePlies += history.length;

        // Result tracking
        const result = (getHeaderCI(headers, 'Result') || g.result || '').trim();
        if (result === '1-0') { if (playerColor === 'w') wins++; else losses++; }
        else if (result === '0-1') { if (playerColor === 'b') wins++; else losses++; }
        else if (result === '1/2-1/2') draws++;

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
        const sanSeq = history.slice(0, 8).map(m => m.san);
        const openingName = g.opening || getHeaderCI(headers, 'Opening') || detectOpeningName(sanSeq);
        if (openingName) {
            const shortName = openingName.split(':')[0].split(',')[0].trim();
            if (playerColor === 'w') whiteOpenings[shortName] = (whiteOpenings[shortName] || 0) + 1;
            else blackOpenings[shortName] = (blackOpenings[shortName] || 0) + 1;
        }

        // Replay game for exact opening book & style counters
        const sim = new ChessClass();
        let castledThisGame = false;
        for (let ply = 0; ply < history.length; ply++) {
            const m = history[ply];
            const fenKey = simplifyFenKey(sim.fen());
            const uci = moveToUci(m);
            const played = sim.move({ from: m.from, to: m.to, promotion: m.promotion || undefined });
            if (!played) break;

            if (m.color !== playerColor) continue;

            totalPlayerMoves++;
            const pt = (m.piece || 'p').toLowerCase();
            if (pieceCounts[pt] !== undefined) pieceCounts[pt]++;

            if (ply < MAX_BOOK_PLY && fenKey && uci) {
                if (openingBook[fenKey]) {
                    openingBook[fenKey][uci] = (openingBook[fenKey][uci] || 0) + 1;
                } else if (bookPositions < MAX_BOOK_POSITIONS) {
                    openingBook[fenKey] = { [uci]: 1 };
                    bookPositions++;
                }
            }

            if (m.captured) {
                captures++;
                const cv = PIECE_VALUES[m.captured.toLowerCase()] || 0;
                const av = PIECE_VALUES[pt] || 0;
                if (cv === av && cv > 0) equalTrades++;
            }
            if (typeof m.san === 'string' && (m.san.includes('+') || m.san.includes('#'))) checks++;
            if (typeof m.flags === 'string' && (m.flags.includes('k') || m.flags.includes('q'))) {
                castles++;
                castledThisGame = true;
                if (ply <= 24) earlyCastles++;
            }
            if (pt === 'q' && ply <= 14) earlyQueenMoves++;
            if (pt === 'p') pawnPushes++;

            if (ply <= 60 && !m.captured && isSimpleBlunderHeuristic(sim, m.to, playerColor)) {
                hangingMoves++;
            }
        }
        void castledThisGame;
    }

    if (gamesAnalyzed === 0 || totalPlayerMoves === 0) {
        throw new Error('Aucune partie exploitable trouvée pour ce joueur.');
    }

    const avgElo = Number.isFinite(ratingOverride) && ratingOverride > 0
        ? Math.round(ratingOverride)
        : (ratingsCount > 0 ? Math.round(ratingsSum / ratingsCount) : 1200);

    const captureRate = captures / totalPlayerMoves;
    const checkRate = checks / totalPlayerMoves;
    const tradeTendency = captures > 0 ? equalTrades / captures : 0.4;
    const castleEarlyRate = earlyCastles / gamesAnalyzed;
    const queenEarlyRate = Math.min(1, earlyQueenMoves / Math.max(1, gamesAnalyzed * 2));
    const pawnPushRate = pawnPushes / totalPlayerMoves;
    const blunderRate = Math.min(0.45, hangingMoves / Math.max(1, totalPlayerMoves));
    const aggression = Math.min(1, Math.max(0, captureRate * 1.6 + checkRate * 2.4 + pawnPushRate * 0.45 - 0.12));

    const piecePreference = {};
    let favoritePieceKey = 'p';
    let maxPieceCount = -1;
    for (const k of Object.keys(pieceCounts)) {
        piecePreference[k] = Number((pieceCounts[k] / totalPlayerMoves).toFixed(3));
        if (k !== 'p' && k !== 'k' && pieceCounts[k] > maxPieceCount) {
            maxPieceCount = pieceCounts[k];
            favoritePieceKey = k;
        }
    }

    const topSort = (obj) => Object.entries(obj).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([name, count]) => ({ name, count }));

    const style = {
        aggression: Number(aggression.toFixed(2)),
        captureRate: Number(captureRate.toFixed(2)),
        checkRate: Number(checkRate.toFixed(2)),
        tradeTendency: Number(tradeTendency.toFixed(2)),
        castleEarlyRate: Number(castleEarlyRate.toFixed(2)),
        queenEarlyRate: Number(queenEarlyRate.toFixed(2)),
        pawnPushRate: Number(pawnPushRate.toFixed(2)),
        blunderRate: Number(blunderRate.toFixed(2)),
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
        avgGameLength: Math.round(totalGamePlies / gamesAnalyzed / 2),
        record: { wins, losses, draws },
        topWhiteOpenings: topSort(whiteOpenings),
        topBlackOpenings: topSort(blackOpenings),
        bookPositions,
        openingBook,
        bookAdherence: 0.85,
        style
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
        displayName: cleanName,
        username: analysis.username,
        platform: analysis.platform,
        rating: analysis.rating,
        level: analysis.level,
        normalImage: analysis.avatarUrl || null,
        evilImage: null,
        accentColor: colors[hash % colors.length],
        gamesAnalyzed: analysis.gamesAnalyzed,
        movesAnalyzed: analysis.movesAnalyzed,
        avgGameLength: analysis.avgGameLength,
        record: analysis.record,
        topWhiteOpenings: analysis.topWhiteOpenings,
        topBlackOpenings: analysis.topBlackOpenings,
        bookPositions: analysis.bookPositions,
        openingBook: analysis.openingBook,
        bookAdherence: analysis.bookAdherence ?? 0.85,
        style: analysis.style,
        createdAt: new Date().toISOString()
    };
}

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
