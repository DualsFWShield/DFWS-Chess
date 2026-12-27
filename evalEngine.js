/**
 * DFWChess — evalEngine.js
 *
 * Pure ES2025+ static chess evaluator inspired by the classic Stockfish
 * Evaluation Guide (zero DOM dependencies).
 *
 * Computes 5 strategic criteria in centipawns (White − Black), then converts
 * them to pawns (`cp / 100`) and mirrors them for Black:
 *   1. Matériel (#FACC15)
 *   2. Sécurité du Roi (#EF4444)
 *   3. Structure de Pions (#3B82F6)
 *   4. Espace (#22C55E)
 *   5. Activité des Pièces (#F97316)
 */

export const EVAL_CRITERIA = Object.freeze([
    Object.freeze({ id: 'material', label: 'Matériel', shortLabel: 'Matériel', color: '#FACC15' }),
    Object.freeze({ id: 'kingSafety', label: 'Sécurité du Roi', shortLabel: 'Roi', color: '#EF4444' }),
    Object.freeze({ id: 'pawnStructure', label: 'Structure de Pions', shortLabel: 'Pions', color: '#3B82F6' }),
    Object.freeze({ id: 'space', label: 'Espace', shortLabel: 'Espace', color: '#22C55E' }),
    Object.freeze({ id: 'pieceActivity', label: 'Activité des Pièces', shortLabel: 'Activité', color: '#F97316' })
]);

export const PIECE_VALUES_CP = Object.freeze({
    p: 100,
    n: 320,
    b: 330,
    r: 500,
    q: 900,
    k: 0
});

export const BISHOP_PAIR_BONUS_CP = 30;

// Symmetric Piece-Square Tables from White's perspective (row 0 = rank 8, row 7 = rank 1)
const PST_WHITE = Object.freeze({
    p: [
        [0, 0, 0, 0, 0, 0, 0, 0],
        [50, 50, 50, 50, 50, 50, 50, 50],
        [10, 10, 20, 30, 30, 20, 10, 10],
        [5, 5, 10, 25, 25, 10, 5, 5],
        [0, 0, 0, 22, 22, 0, 0, 0],
        [5, -5, -10, 0, 0, -10, -5, 5],
        [5, 10, 10, -20, -20, 10, 10, 5],
        [0, 0, 0, 0, 0, 0, 0, 0]
    ],
    n: [
        [-50, -40, -30, -30, -30, -30, -40, -50],
        [-40, -20, 0, 0, 0, 0, -20, -40],
        [-30, 0, 12, 16, 16, 12, 0, -30],
        [-30, 5, 16, 22, 22, 16, 5, -30],
        [-30, 0, 16, 22, 22, 16, 0, -30],
        [-30, 5, 12, 16, 16, 12, 5, -30],
        [-40, -20, 0, 5, 5, 0, -20, -40],
        [-50, -40, -30, -30, -30, -30, -40, -50]
    ],
    b: [
        [-20, -10, -10, -10, -10, -10, -10, -20],
        [-10, 0, 0, 0, 0, 0, 0, -10],
        [-10, 0, 6, 10, 10, 6, 0, -10],
        [-10, 6, 6, 12, 12, 6, 6, -10],
        [-10, 0, 12, 12, 12, 12, 0, -10],
        [-10, 10, 10, 10, 10, 10, 10, -10],
        [-10, 5, 0, 0, 0, 0, 5, -10],
        [-20, -10, -10, -10, -10, -10, -10, -20]
    ],
    r: [
        [0, 0, 0, 0, 0, 0, 0, 0],
        [5, 10, 10, 10, 10, 10, 10, 5],
        [-5, 0, 0, 0, 0, 0, 0, -5],
        [-5, 0, 0, 0, 0, 0, 0, -5],
        [-5, 0, 0, 0, 0, 0, 0, -5],
        [-5, 0, 0, 0, 0, 0, 0, -5],
        [-5, 0, 0, 0, 0, 0, 0, -5],
        [0, 0, 0, 5, 5, 0, 0, 0]
    ],
    q: [
        [-20, -10, -10, -5, -5, -10, -10, -20],
        [-10, 0, 0, 0, 0, 0, 0, -10],
        [-10, 0, 5, 5, 5, 5, 0, -10],
        [-5, 0, 5, 5, 5, 5, 0, -5],
        [-5, 0, 5, 5, 5, 5, 0, -5],
        [-10, 0, 5, 5, 5, 5, 0, -10],
        [-10, 0, 0, 0, 0, 0, 0, -10],
        [-20, -10, -10, -5, -5, -10, -10, -20]
    ],
    k_mg: [
        [-30, -40, -40, -50, -50, -40, -40, -30],
        [-30, -40, -40, -50, -50, -40, -40, -30],
        [-30, -40, -40, -50, -50, -40, -40, -30],
        [-30, -40, -40, -50, -50, -40, -40, -30],
        [-20, -30, -30, -40, -40, -30, -30, -20],
        [-10, -20, -20, -20, -20, -20, -20, -10],
        [20, 20, 0, 0, 0, 0, 20, 20],
        [20, 30, 10, 0, 0, 10, 30, 20]
    ],
    k_eg: [
        [-50, -40, -30, -20, -20, -30, -40, -50],
        [-30, -20, -10, 0, 0, -10, -20, -30],
        [-30, -10, 20, 30, 30, 20, -10, -30],
        [-30, -10, 30, 40, 40, 30, -10, -30],
        [-30, -10, 30, 40, 40, 30, -10, -30],
        [-30, -10, 20, 30, 30, 20, -10, -30],
        [-30, -30, 0, 0, 0, 0, -30, -30],
        [-50, -30, -30, -30, -30, -30, -30, -50]
    ]
});

const PASSED_PAWN_BONUS_CP = [0, 0, 10, 18, 32, 58, 105, 175];
const KING_ZONE_WEIGHT_CP = { p: 10, n: 25, b: 25, r: 45, q: 80 };

const KNIGHT_DIRS = [[-2, -1], [-2, 1], [-1, -2], [-1, 2], [1, -2], [1, 2], [2, -1], [2, 1]];
const KING_DIRS = [[-1, -1], [-1, 0], [-1, 1], [0, -1], [0, 1], [1, -1], [1, 0], [1, 1]];
const ORTH_DIRS = [[-1, 0], [1, 0], [0, -1], [0, 1]];
const DIAG_DIRS = [[-1, -1], [-1, 1], [1, -1], [1, 1]];

function cleanZero(n) {
    return Object.is(n, -0) || n === 0 ? 0 : n;
}

function roundSym(n) {
    return cleanZero(Math.sign(n) * Math.round(Math.abs(n)));
}

function inBounds(r, c) {
    return r >= 0 && r < 8 && c >= 0 && c < 8;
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

function buildContextFromBoard(board) {
    const pieces = { w: [], b: [] };
    const counts = {
        w: { p: 0, n: 0, b: 0, r: 0, q: 0, k: 0, nonPawnCp: 0, nonPawnCount: 0 },
        b: { p: 0, n: 0, b: 0, r: 0, q: 0, k: 0, nonPawnCp: 0, nonPawnCount: 0 }
    };
    const pawnsByFile = {
        w: Array.from({ length: 8 }, () => []),
        b: Array.from({ length: 8 }, () => [])
    };
    const kings = { w: null, b: null };

    for (let r = 0; r < 8; r++) {
        for (let c = 0; c < 8; c++) {
            const cell = board[r][c];
            if (!cell) continue;
            const side = cell.color;
            const type = cell.type;
            pieces[side].push({ r, c, type, color: side });
            counts[side][type]++;
            if (type === 'p') {
                pawnsByFile[side][c].push(r);
            } else if (type === 'k') {
                kings[side] = { r, c };
            } else {
                counts[side].nonPawnCp += PIECE_VALUES_CP[type];
                counts[side].nonPawnCount++;
            }
        }
    }

    // Build pawn attack maps (64-cell boolean arrays)
    const pawnAttacks = {
        w: new Uint8Array(64),
        b: new Uint8Array(64)
    };
    for (const side of ['w', 'b']) {
        const dr = side === 'w' ? -1 : 1;
        for (const p of pieces[side]) {
            if (p.type !== 'p') continue;
            const nr = p.r + dr;
            if (inBounds(nr, p.c - 1)) pawnAttacks[side][nr * 8 + (p.c - 1)] = 1;
            if (inBounds(nr, p.c + 1)) pawnAttacks[side][nr * 8 + (p.c + 1)] = 1;
        }
    }

    // Build all-piece attack maps (for space & king-zone scanning)
    const pieceAttackSources = {
        w: Array.from({ length: 64 }, () => []),
        b: Array.from({ length: 64 }, () => [])
    };
    const allAttacks = {
        w: new Uint8Array(64),
        b: new Uint8Array(64)
    };
    const mobility = {
        w: new Map(),
        b: new Map()
    };

    const recordAttack = (side, r, c, src) => {
        const idx = r * 8 + c;
        allAttacks[side][idx] = 1;
        pieceAttackSources[side][idx].push(src);
    };

    for (const side of ['w', 'b']) {
        const opp = side === 'w' ? 'b' : 'w';
        for (const p of pieces[side]) {
            const key = p.r * 8 + p.c;
            if (p.type === 'p') {
                const dr = side === 'w' ? -1 : 1;
                const nr = p.r + dr;
                if (inBounds(nr, p.c - 1)) recordAttack(side, nr, p.c - 1, p);
                if (inBounds(nr, p.c + 1)) recordAttack(side, nr, p.c + 1, p);
            } else if (p.type === 'n') {
                let safeMob = 0;
                for (const [dr, dc] of KNIGHT_DIRS) {
                    const nr = p.r + dr, nc = p.c + dc;
                    if (!inBounds(nr, nc)) continue;
                    recordAttack(side, nr, nc, p);
                    const target = board[nr][nc];
                    if ((!target || target.color !== side) && !pawnAttacks[opp][nr * 8 + nc]) {
                        safeMob++;
                    }
                }
                mobility[side].set(key, safeMob);
            } else if (p.type === 'k') {
                for (const [dr, dc] of KING_DIRS) {
                    const nr = p.r + dr, nc = p.c + dc;
                    if (inBounds(nr, nc)) recordAttack(side, nr, nc, p);
                }
            } else {
                const dirs = p.type === 'b'
                    ? DIAG_DIRS
                    : p.type === 'r'
                        ? ORTH_DIRS
                        : [...ORTH_DIRS, ...DIAG_DIRS];
                let safeMob = 0;
                for (const [dr, dc] of dirs) {
                    let nr = p.r + dr, nc = p.c + dc;
                    while (inBounds(nr, nc)) {
                        recordAttack(side, nr, nc, p);
                        const target = board[nr][nc];
                        if ((!target || target.color !== side) && !pawnAttacks[opp][nr * 8 + nc]) {
                            safeMob++;
                        }
                        if (target) break;
                        nr += dr;
                        nc += dc;
                    }
                }
                mobility[side].set(key, safeMob);
            }
        }
    }

    // Tapered middlegame phase weight (0 = endgame, 1 = opening/middlegame)
    const phaseRaw =
        (counts.w.n + counts.b.n) * 1 +
        (counts.w.b + counts.b.b) * 1 +
        (counts.w.r + counts.b.r) * 2 +
        (counts.w.q + counts.b.q) * 4;
    const mgWeight = Math.min(1, phaseRaw / 24);

    return {
        board,
        pieces,
        counts,
        pawnsByFile,
        kings,
        pawnAttacks,
        allAttacks,
        pieceAttackSources,
        mobility,
        mgWeight
    };
}

function getRelativeRank(r, side) {
    // 1..8 from the perspective of `side`
    return side === 'w' ? (8 - r) : (r + 1);
}

function getPstRow(r, side) {
    return side === 'w' ? r : (7 - r);
}

function getFileStatus(ctx, c, side) {
    const opp = side === 'w' ? 'b' : 'w';
    const hasMy = ctx.pawnsByFile[side][c].length > 0;
    const hasOpp = ctx.pawnsByFile[opp][c].length > 0;
    if (!hasMy && !hasOpp) return 'open';
    if (!hasMy) return 'semi';
    return 'closed';
}

// ===================================================================
// 1. MATERIAL (P=100, N=320, B=330, R=500, Q=900, Bishop Pair=+30)
// ===================================================================

function scoreMaterialSide(ctx, side) {
    const c = ctx.counts[side];
    let cp =
        c.p * PIECE_VALUES_CP.p +
        c.n * PIECE_VALUES_CP.n +
        c.b * PIECE_VALUES_CP.b +
        c.r * PIECE_VALUES_CP.r +
        c.q * PIECE_VALUES_CP.q;
    if (c.b >= 2) cp += BISHOP_PAIR_BONUS_CP;
    return cp;
}

function toContext(input) {
    if (input && input.counts) return input;
    if (Array.isArray(input)) return buildContextFromBoard(input);
    const fen = (input && typeof input === 'object' && typeof input.fen === 'function')
        ? input.fen()
        : String(input || '');
    const board = parseFenBoard(fen);
    if (!board) throw new Error('Invalid board or FEN provided to evalEngine.');
    return buildContextFromBoard(board);
}

export function evaluateMaterial(ctxOrBoard) {
    const ctx = toContext(ctxOrBoard);
    return cleanZero(scoreMaterialSide(ctx, 'w') - scoreMaterialSide(ctx, 'b'));
}

// ===================================================================
// 2. KING SAFETY (Pawn shield, open files near king, zone attackers)
// ===================================================================

function scoreKingSafetySide(ctx, side) {
    const king = ctx.kings[side];
    if (!king) return 0;

    const opp = side === 'w' ? 'b' : 'w';
    const oppCounts = ctx.counts[opp];
    const oppAttackFactor = Math.min(1, oppCounts.nonPawnCp / 2000);
    const dir = side === 'w' ? -1 : 1; // forward toward opponent
    const kingRelRank = getRelativeRank(king.r, side);
    const isCastledWing = king.c <= 2 || king.c >= 5;

    let cp = 0;

    // 2a. Pawn shield on files [kc-1 .. kc+1]
    for (let fc = Math.max(0, king.c - 1); fc <= Math.min(7, king.c + 1); fc++) {
        const myPawns = ctx.pawnsByFile[side][fc];
        let bestDist = 99;
        for (const pr of myPawns) {
            const ahead = side === 'w' ? (king.r - pr) : (pr - king.r);
            if (ahead > 0 && ahead < bestDist) bestDist = ahead;
        }
        if (kingRelRank <= 2) {
            if (bestDist === 1) cp += isCastledWing ? 28 : 22;
            else if (bestDist === 2) cp += 12;
            else if (bestDist === 3) cp += 4;
            else cp -= 28;
        }
    }

    // 2b. Uncastled central king & exposed king pushed up the board
    if (kingRelRank === 1 && king.c >= 3 && king.c <= 4 && oppCounts.q > 0) {
        cp -= 30;
    }
    if (kingRelRank > 2 && oppCounts.nonPawnCp >= 1300) {
        cp -= (kingRelRank - 2) * 45;
    }

    // 2c. Open / semi-open files adjacent to king
    const oppHasHeavy = oppCounts.r + oppCounts.q > 0;
    for (let fc = Math.max(0, king.c - 1); fc <= Math.min(7, king.c + 1); fc++) {
        const status = getFileStatus(ctx, fc, side);
        if (status === 'open') cp -= oppHasHeavy ? 32 : 22;
        else if (status === 'semi') cp -= oppHasHeavy ? 18 : 10;
    }

    // 2d. Enemy attackers on the King Zone (3x3 around king + 3 squares 2 ranks ahead)
    const zoneSet = new Set();
    for (let dr = -1; dr <= 1; dr++) {
        for (let dc = -1; dc <= 1; dc++) {
            const nr = king.r + dr, nc = king.c + dc;
            if (inBounds(nr, nc)) zoneSet.add(nr * 8 + nc);
        }
    }
    const frontRow = king.r + dir * 2;
    for (let dc = -1; dc <= 1; dc++) {
        const nc = king.c + dc;
        if (inBounds(frontRow, nc)) zoneSet.add(frontRow * 8 + nc);
    }

    const attackerPieces = new Set();
    let weightSum = 0;
    for (const idx of zoneSet) {
        const sources = ctx.pieceAttackSources[opp][idx];
        for (const src of sources) {
            if (src.type === 'k') continue;
            const srcKey = src.r * 8 + src.c;
            if (!attackerPieces.has(srcKey)) {
                attackerPieces.add(srcKey);
                weightSum += KING_ZONE_WEIGHT_CP[src.type] || 0;
            }
        }
    }

    const attackerCount = attackerPieces.size;
    if (attackerCount >= 2) {
        const danger = Math.min(450, weightSum * (0.65 + 0.35 * Math.min(4, attackerCount)));
        cp -= danger;
    } else if (attackerCount === 1) {
        cp -= weightSum * 0.4;
    }

    // Direct check penalty
    if (ctx.allAttacks[opp][king.r * 8 + king.c]) {
        cp -= 25;
    }

    return cp * (0.25 + 0.75 * oppAttackFactor);
}

export function evaluateKingSafety(ctxOrBoard) {
    const ctx = toContext(ctxOrBoard);
    return roundSym(scoreKingSafetySide(ctx, 'w') - scoreKingSafetySide(ctx, 'b'));
}

// ===================================================================
// 3. PAWN STRUCTURE (Doubled, isolated, backward, passed, chains)
// ===================================================================

function scorePawnStructureSide(ctx, side) {
    const opp = side === 'w' ? 'b' : 'w';
    const dir = side === 'w' ? -1 : 1;
    const backDir = -dir;
    const myFiles = ctx.pawnsByFile[side];
    const oppFiles = ctx.pawnsByFile[opp];
    let cp = 0;

    // 3a. Doubled pawns
    for (let c = 0; c < 8; c++) {
        if (myFiles[c].length > 1) {
            cp -= (myFiles[c].length - 1) * 18;
        }
    }

    for (const p of ctx.pieces[side]) {
        if (p.type !== 'p') continue;
        const { r, c } = p;
        const relRank = getRelativeRank(r, side);
        const hasLeft = c > 0 && myFiles[c - 1].length > 0;
        const hasRight = c < 7 && myFiles[c + 1].length > 0;
        const isolated = !hasLeft && !hasRight;

        // 3b. Isolated pawns
        if (isolated) {
            cp -= 20;
            if (oppFiles[c].length === 0) cp -= 10;
        }

        // 3c. Backward pawn: adjacent friendly pawns all strictly ahead & stop square controlled by enemy pawn
        if (!isolated) {
            let anyBehindOrLevel = false;
            for (const nc of [c - 1, c + 1]) {
                if (nc < 0 || nc > 7) continue;
                for (const nr of myFiles[nc]) {
                    const nRelRank = getRelativeRank(nr, side);
                    if (nRelRank <= relRank) {
                        anyBehindOrLevel = true;
                        break;
                    }
                }
                if (anyBehindOrLevel) break;
            }
            const stopR = r + dir;
            if (!anyBehindOrLevel && inBounds(stopR, c)) {
                const stopAttackedByOppPawn = ctx.pawnAttacks[opp][stopR * 8 + c] === 1;
                const stopBlockedByOppPawn = ctx.board[stopR][c]?.color === opp && ctx.board[stopR][c]?.type === 'p';
                if (stopAttackedByOppPawn || stopBlockedByOppPawn) {
                    cp -= 16;
                }
            }
        }

        // 3d. Passed pawns
        let isPassed = true;
        for (let nc = Math.max(0, c - 1); nc <= Math.min(7, c + 1); nc++) {
            for (const or of oppFiles[nc]) {
                const oppAhead = side === 'w' ? (or < r) : (or > r);
                if (oppAhead) {
                    isPassed = false;
                    break;
                }
            }
            if (!isPassed) break;
        }
        if (isPassed) {
            let bonus = (PASSED_PAWN_BONUS_CP[relRank] || 0) * (1 + 0.35 * (1 - ctx.mgWeight));
            const defendedByPawn = ctx.pawnAttacks[side][r * 8 + c] === 1;
            if (defendedByPawn) bonus += 15;
            const stopR = r + dir;
            if (inBounds(stopR, c) && !ctx.board[stopR][c] && !ctx.allAttacks[opp][stopR * 8 + c]) {
                bonus += 12;
            }
            cp += bonus;
        }

        // 3e. Pawn chains (supported diagonally from behind) & phalanx
        const supportR = r + backDir;
        let inChain = false;
        if (inBounds(supportR, c - 1) && ctx.board[supportR][c - 1]?.color === side && ctx.board[supportR][c - 1]?.type === 'p') {
            inChain = true;
        }
        if (inBounds(supportR, c + 1) && ctx.board[supportR][c + 1]?.color === side && ctx.board[supportR][c + 1]?.type === 'p') {
            inChain = true;
        }
        if (inChain) {
            cp += 14;
            if (c >= 2 && c <= 5) cp += 4;
        }

        // Side-by-side phalanx on ranks 4–6
        if (relRank >= 4 && relRank <= 6 && c < 7) {
            const neighbor = ctx.board[r][c + 1];
            if (neighbor && neighbor.color === side && neighbor.type === 'p') {
                cp += 8;
            }
        }
    }

    return cp;
}

export function evaluatePawnStructure(ctxOrBoard) {
    const ctx = toContext(ctxOrBoard);
    return roundSym(scorePawnStructureSide(ctx, 'w') - scorePawnStructureSide(ctx, 'b'));
}

// ===================================================================
// 4. SPACE (Central c-f, ranks 2-4 White / 5-7 Black, weighted by pieces)
// ===================================================================

function scoreSpaceSide(ctx, side) {
    const opp = side === 'w' ? 'b' : 'w';
    const pieceWeight = ctx.counts[side].nonPawnCount;
    if (pieceWeight === 0) return 0;

    // White mask: ranks 2..4 (rows 6,5,4); Black mask: ranks 5..7 (rows 1,2,3)
    const rows = side === 'w' ? [6, 5, 4] : [1, 2, 3];
    const extendedRow = side === 'w' ? 3 : 4; // rank 5 for White, rank 4 for Black
    let rawSpace = 0;

    for (let c = 2; c <= 5; c++) {
        // Find furthest friendly pawn on this file
        const myPawns = ctx.pawnsByFile[side][c];
        let furthestPawnRow = null;
        for (const pr of myPawns) {
            if (furthestPawnRow === null) furthestPawnRow = pr;
            else if (side === 'w' ? pr < furthestPawnRow : pr > furthestPawnRow) furthestPawnRow = pr;
        }

        for (const r of rows) {
            const occupant = ctx.board[r][c];
            const occupiedByMyPawn = occupant && occupant.color === side && occupant.type === 'p';
            const attackedByOppPawn = ctx.pawnAttacks[opp][r * 8 + c] === 1;
            const isSafe = !occupiedByMyPawn && !attackedByOppPawn;
            if (!isSafe) continue;

            const controlledByMe = ctx.allAttacks[side][r * 8 + c] === 1;
            const behindMyPawn = furthestPawnRow !== null && (side === 'w' ? r > furthestPawnRow : r < furthestPawnRow);

            // Stockfish style: safe behind own pawn counts double; controlled safe counts +1
            if (behindMyPawn) rawSpace += 2;
            else if (controlledByMe) rawSpace += 1;
        }

        // Bonus for safe central control one rank into opponent territory
        const extOcc = ctx.board[extendedRow][c];
        const extSafe = !(extOcc && extOcc.color === side && extOcc.type === 'p') &&
            ctx.pawnAttacks[opp][extendedRow * 8 + c] === 0;
        if (extSafe && ctx.allAttacks[side][extendedRow * 8 + c] === 1) {
            rawSpace += 0.5;
        }
    }

    return Math.round(rawSpace * pieceWeight * 1.65);
}

export function evaluateSpace(ctxOrBoard) {
    const ctx = toContext(ctxOrBoard);
    return cleanZero(scoreSpaceSide(ctx, 'w') - scoreSpaceSide(ctx, 'b'));
}

// ===================================================================
// 5. PIECE ACTIVITY (PST, safe mobility, rooks on open/7th, outposts)
// ===================================================================

function isOutpost(ctx, r, c, side) {
    if (c < 2 || c > 5) return false;
    const relRank = getRelativeRank(r, side);
    if (relRank < 4 || relRank > 6) return false;
    const opp = side === 'w' ? 'b' : 'w';
    const oppFiles = ctx.pawnsByFile[opp];
    for (const nc of [c - 1, c + 1]) {
        if (nc < 0 || nc > 7) continue;
        for (const or of oppFiles[nc]) {
            const oppAhead = side === 'w' ? (or < r) : (or > r);
            if (oppAhead) return false;
        }
    }
    return true;
}

function scorePieceActivitySide(ctx, side) {
    let cp = 0;
    const opp = side === 'w' ? 'b' : 'w';
    const oppKing = ctx.kings[opp];
    const rooks = [];

    for (const p of ctx.pieces[side]) {
        const { r, c, type } = p;
        const pstRow = getPstRow(r, side);
        const relRank = getRelativeRank(r, side);
        const key = r * 8 + c;

        // 5a. Piece-Square Tables
        if (type === 'k') {
            const mgVal = PST_WHITE.k_mg[pstRow][c];
            const egVal = PST_WHITE.k_eg[pstRow][c];
            cp += mgVal * ctx.mgWeight + egVal * (1 - ctx.mgWeight);
        } else {
            cp += PST_WHITE[type][pstRow][c];
        }

        // 5b. Safe mobility (excluding friendly squares & enemy pawn-attacked squares)
        const mob = ctx.mobility[side].get(key) || 0;
        if (type === 'n') {
            cp += (mob - 4) * 5;
            if (isOutpost(ctx, r, c, side)) {
                cp += ctx.pawnAttacks[side][key] === 1 ? 32 : 16;
            }
            if (relRank === 1 && ctx.mgWeight >= 0.4) cp -= 10;
        } else if (type === 'b') {
            cp += (mob - 6) * 5;
            if (isOutpost(ctx, r, c, side) && ctx.pawnAttacks[side][key] === 1) {
                cp += 12;
            }
            if (relRank === 1 && ctx.mgWeight >= 0.4) cp -= 10;
        } else if (type === 'r') {
            cp += (mob - 7) * 3.5;
            rooks.push(p);
            const fileStatus = getFileStatus(ctx, c, side);
            if (fileStatus === 'open') cp += 28;
            else if (fileStatus === 'semi') cp += 14;

            if (relRank === 7) {
                const oppKingOn8th = oppKing && getRelativeRank(oppKing.r, side) === 8;
                let oppPawnOn7th = false;
                for (let fc = 0; fc < 8; fc++) {
                    if (ctx.board[r][fc]?.color === opp && ctx.board[r][fc]?.type === 'p') {
                        oppPawnOn7th = true;
                        break;
                    }
                }
                if (oppKingOn8th || oppPawnOn7th) cp += 30;
            }
        } else if (type === 'q') {
            cp += (mob - 14) * 2;
        }
    }

    // Doubled rooks on an open or semi-open file
    if (rooks.length >= 2 && rooks[0].c === rooks[1].c && getFileStatus(ctx, rooks[0].c, side) !== 'closed') {
        cp += 12;
    }

    return cp;
}

export function evaluatePieceActivity(ctxOrBoard) {
    const ctx = toContext(ctxOrBoard);
    return roundSym(scorePieceActivitySide(ctx, 'w') - scorePieceActivitySide(ctx, 'b'));
}

// ===================================================================
// UNIFIED EVALUATION ENTRY POINT
// ===================================================================

export function evaluatePosition(input, ChessClass = null) {
    let gameInstance = null;
    let fen = '';

    if (input && typeof input === 'object' && typeof input.fen === 'function') {
        gameInstance = input;
        fen = input.fen();
    } else if (typeof input === 'string') {
        fen = input.trim();
        if (ChessClass) {
            try {
                gameInstance = new ChessClass(fen);
            } catch {
                gameInstance = null;
            }
        }
    } else {
        fen = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
    }

    const board = parseFenBoard(fen);
    if (!board) {
        const zero = { material: 0, kingSafety: 0, pawnStructure: 0, space: 0, pieceActivity: 0, total: 0 };
        return {
            fen,
            turn: 'w',
            isCheckmate: false,
            isDraw: false,
            phase: 1,
            white: { ...zero },
            black: { ...zero },
            centipawns: { ...zero }
        };
    }

    const turn = fen.split(' ')[1] === 'b' ? 'b' : 'w';
    const ctx = buildContextFromBoard(board);

    const isCheckmate = Boolean(gameInstance && typeof gameInstance.in_checkmate === 'function' && gameInstance.in_checkmate());
    const isDraw = Boolean(
        gameInstance &&
        !isCheckmate &&
        (
            (typeof gameInstance.in_stalemate === 'function' && gameInstance.in_stalemate()) ||
            (typeof gameInstance.in_draw === 'function' && gameInstance.in_draw())
        )
    );

    const materialCp = evaluateMaterial(ctx);
    const kingSafetyCp = evaluateKingSafety(ctx);
    const pawnStructureCp = evaluatePawnStructure(ctx);
    const spaceCp = evaluateSpace(ctx);
    const pieceActivityCp = evaluatePieceActivity(ctx);

    let totalCp = materialCp + kingSafetyCp + pawnStructureCp + spaceCp + pieceActivityCp;
    if (isCheckmate) {
        totalCp = turn === 'w' ? -9900 : 9900;
    } else if (isDraw) {
        totalCp = 0;
    }

    const toPawns = (cp) => cleanZero(Number((cp / 100).toFixed(2)));
    const white = {
        material: toPawns(materialCp),
        kingSafety: toPawns(kingSafetyCp),
        pawnStructure: toPawns(pawnStructureCp),
        space: toPawns(spaceCp),
        pieceActivity: toPawns(pieceActivityCp),
        total: toPawns(totalCp)
    };
    const black = {
        material: cleanZero(-white.material),
        kingSafety: cleanZero(-white.kingSafety),
        pawnStructure: cleanZero(-white.pawnStructure),
        space: cleanZero(-white.space),
        pieceActivity: cleanZero(-white.pieceActivity),
        total: cleanZero(-white.total)
    };

    return {
        fen,
        turn,
        isCheckmate,
        isDraw,
        phase: Number(ctx.mgWeight.toFixed(2)),
        white,
        black,
        centipawns: {
            material: cleanZero(materialCp),
            kingSafety: cleanZero(kingSafetyCp),
            pawnStructure: cleanZero(pawnStructureCp),
            space: cleanZero(spaceCp),
            pieceActivity: cleanZero(pieceActivityCp),
            total: cleanZero(totalCp)
        }
    };
}
