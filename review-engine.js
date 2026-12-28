// --- review-engine.js — Pure Stockfish UCI & Chess.com-style Review Math ---
// Zero DOM dependencies. All stored evaluations use White's perspective:
//   - Numeric value: pawns from White's point of view (+1.50 = White better)
//   - Mate string: 'M3' / 'M+0' = White delivers mate, 'M-3' / 'M-0' = Black delivers mate

const PIECE_VALUES = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
const MATE_CP_BASE = 10000;
const MATE_CP_STEP = 50;
const MATE_CP_MIN = 2000;
const LICHESS_WIN_COEFF = -0.00368208;
const LICHESS_ACC_A = 103.1668;
const LICHESS_ACC_B = -0.04354;
const LICHESS_ACC_C = -3.1669;

const FIRST_WHITE_BOOK = new Set(['e4', 'd4', 'c4', 'Nf3', 'g3', 'b3', 'f4', 'Nc3', 'e3', 'd3']);
const FIRST_BLACK_BOOK = new Set(['e5', 'c5', 'e6', 'c6', 'd5', 'Nf6', 'd6', 'g6', 'f5', 'Nc6', 'b6']);

export const REVIEW_OPENING_BOOK = [
    // Open games (1. e4 e5)
    ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Bc5', 'c3', 'Nf6', 'd4', 'exd4'],
    ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Nf6', 'Ng5', 'd5', 'exd5', 'Na5'],
    ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Nf6', 'd3', 'Bc5'],
    ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'a6', 'Ba4', 'Nf6', 'O-O', 'Be7'],
    ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'Nf6', 'O-O', 'Nxe4'],
    ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'Bc5', 'O-O'],
    ['e4', 'e5', 'Nf3', 'Nc6', 'd4', 'exd4', 'Nxd4', 'Bc5'],
    ['e4', 'e5', 'Nf3', 'Nc6', 'd4', 'exd4', 'Nxd4', 'Nf6'],
    ['e4', 'e5', 'Nf3', 'Nc6', 'Nc3', 'Nf6', 'Bb5', 'Bb4'],
    ['e4', 'e5', 'Nf3', 'Nc6', 'c3', 'Nf6', 'd4'],
    ['e4', 'e5', 'Nf3', 'Nf6', 'Nxe5', 'd6', 'Nf3', 'Nxe4'],
    ['e4', 'e5', 'Nf3', 'Nf6', 'Nc3', 'Nc6'],
    ['e4', 'e5', 'Nf3', 'd6', 'd4', 'exd4', 'Nxd4'],
    ['e4', 'e5', 'Nc3', 'Nf6', 'f4', 'd5'],
    ['e4', 'e5', 'Nc3', 'Nf6', 'Bc4', 'Nxe4'],
    ['e4', 'e5', 'Nc3', 'Nc6', 'Bc4', 'Nf6'],
    ['e4', 'e5', 'Bc4', 'Nf6', 'd3', 'Bc5'],
    ['e4', 'e5', 'f4', 'exf4', 'Nf3', 'g5'],
    ['e4', 'e5', 'f4', 'd5', 'exd5'],
    ['e4', 'e5', 'd4', 'exd4', 'Qxd4', 'Nc6'],
    ['e4', 'e5', 'd4', 'exd4', 'c3', 'dxc3', 'Bc4'],
    // Semi-open games
    ['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'a6'],
    ['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'g6'],
    ['e4', 'c5', 'Nf3', 'Nc6', 'd4', 'cxd4', 'Nxd4', 'e6'],
    ['e4', 'c5', 'Nf3', 'Nc6', 'Bb5', 'g6'],
    ['e4', 'c5', 'Nf3', 'e6', 'd4', 'cxd4', 'Nxd4'],
    ['e4', 'c5', 'c3', 'd5', 'exd5', 'Qxd5', 'd4'],
    ['e4', 'c5', 'Nc3', 'Nc6', 'g3', 'g6', 'Bg2', 'Bg7'],
    ['e4', 'e6', 'd4', 'd5', 'Nc3', 'Nf6', 'Bg5'],
    ['e4', 'e6', 'd4', 'd5', 'Nc3', 'Bb4', 'e5'],
    ['e4', 'e6', 'd4', 'd5', 'Nd2', 'Nf6'],
    ['e4', 'e6', 'd4', 'd5', 'e5', 'c5', 'c3'],
    ['e4', 'e6', 'd4', 'd5', 'exd5', 'exd5'],
    ['e4', 'c6', 'd4', 'd5', 'Nc3', 'dxe4', 'Nxe4', 'Bf5'],
    ['e4', 'c6', 'd4', 'd5', 'e5', 'Bf5'],
    ['e4', 'c6', 'd4', 'd5', 'exd5', 'cxd5'],
    ['e4', 'd5', 'exd5', 'Qxd5', 'Nc3', 'Qa5'],
    ['e4', 'd5', 'exd5', 'Nf6', 'd4', 'Nxd5'],
    ['e4', 'd5', 'Nc3', 'd4', 'Nce2'],
    ['e4', 'd5', 'Nc3', 'Nf6', 'exd5', 'Nxd5'],
    ['e4', 'Nf6', 'e5', 'Nd5', 'd4', 'd6'],
    ['e4', 'd6', 'd4', 'Nf6', 'Nc3', 'g6'],
    ['e4', 'g6', 'd4', 'Bg7', 'Nc3', 'd6'],
    // Closed & Indian games (1. d4)
    ['d4', 'd5', 'c4', 'e6', 'Nc3', 'Nf6', 'Bg5', 'Be7'],
    ['d4', 'd5', 'c4', 'c6', 'Nf3', 'Nf6', 'Nc3', 'dxc4'],
    ['d4', 'd5', 'c4', 'dxc4', 'Nf3', 'Nf6', 'e3'],
    ['d4', 'd5', 'Bf4', 'Nf6', 'e3', 'c5', 'c3', 'Nc6'],
    ['d4', 'd5', 'Nf3', 'Nf6', 'Bf4', 'c5', 'e3'],
    ['d4', 'd5', 'Nf3', 'Nf6', 'e3', 'e6'],
    ['d4', 'Nf6', 'c4', 'e6', 'Nc3', 'Bb4', 'e3', 'O-O'],
    ['d4', 'Nf6', 'c4', 'e6', 'Nf3', 'b6', 'g3', 'Bb7'],
    ['d4', 'Nf6', 'c4', 'g6', 'Nc3', 'Bg7', 'e4', 'd6'],
    ['d4', 'Nf6', 'c4', 'g6', 'Nc3', 'd5', 'cxd5', 'Nxd5'],
    ['d4', 'Nf6', 'c4', 'c5', 'd5', 'e6'],
    ['d4', 'Nf6', 'Nf3', 'g6', 'Bf4', 'Bg7'],
    ['d4', 'f5', 'g3', 'Nf6', 'Bg2', 'e6'],
    ['d4', 'e6', 'c4', 'f5'],
    // Flank openings
    ['c4', 'e5', 'Nc3', 'Nf6', 'g3', 'd5'],
    ['c4', 'c5', 'Nc3', 'Nc6', 'g3', 'g6'],
    ['c4', 'Nf6', 'Nc3', 'e6', 'Nf3', 'd5'],
    ['Nf3', 'd5', 'd4', 'Nf6', 'c4', 'e6'],
    ['Nf3', 'Nf6', 'c4', 'g6', 'Nc3', 'Bg7'],
    ['Nf3', 'd5', 'g3', 'Nf6', 'Bg2', 'c6'],
    ['g3', 'd5', 'Bg2', 'Nf6', 'Nf3'],
    ['b3', 'e5', 'Bb2', 'Nc6'],
    ['f4', 'd5', 'Nf3', 'Nf6']
];

function clamp(val, min, max) {
    return Math.max(min, Math.min(max, val));
}

function normalizeSanToken(san) {
    return typeof san === 'string' ? san.replace(/[+#!?]+$/g, '').trim() : '';
}

/**
 * Counts contiguous opening book plies from move 0.
 * Once either side departs from known lines, subsequent moves are not book.
 */
export function countOpeningBookPlies(sanHistory) {
    if (!Array.isArray(sanHistory) || sanHistory.length === 0) return 0;
    const cleaned = sanHistory.map(normalizeSanToken);

    let maxBook = 0;
    for (const line of REVIEW_OPENING_BOOK) {
        let matched = 0;
        const limit = Math.min(line.length, cleaned.length);
        for (let i = 0; i < limit; i++) {
            if (cleaned[i] !== line[i]) break;
            matched++;
        }
        if (matched > maxBook) maxBook = matched;
    }

    if (maxBook === 0 && FIRST_WHITE_BOOK.has(cleaned[0])) {
        maxBook = 1;
        if (cleaned.length >= 2 && FIRST_BLACK_BOOK.has(cleaned[1])) {
            maxBook = 2;
        }
    }
    return maxBook;
}

/**
 * Parses a Stockfish UCI `info` line and normalizes its score to White's perspective.
 * Stockfish ALWAYS reports `score cp` and `score mate` relative to the side to move.
 */
export function parseUciInfoLine(line, sideToMove = 'w') {
    if (typeof line !== 'string' || !line.startsWith('info')) return null;

    const cpMatch = line.match(/\bscore cp (-?\d+)/);
    const mateMatch = line.match(/\bscore mate (-?\d+)/);
    if (!cpMatch && !mateMatch) return null;

    const depthMatch = line.match(/\bdepth (\d+)/);
    const multipvMatch = line.match(/\bmultipv (\d+)/);
    const pvMatch = line.match(/\bpv (.+)$/);
    const isBound = /\b(upperbound|lowerbound)\b/.test(line);

    const sign = sideToMove === 'b' ? -1 : 1;
    let whiteEval = null;

    if (mateMatch) {
        const rawMate = parseInt(mateMatch[1], 10);
        if (rawMate === 0) {
            // Side to move is checkmated.
            whiteEval = sideToMove === 'w' ? 'M-0' : 'M+0';
        } else {
            const signedMate = sign * rawMate;
            whiteEval = signedMate > 0 ? `M${signedMate}` : `M-${Math.abs(signedMate)}`;
        }
    } else if (cpMatch) {
        const rawCp = parseInt(cpMatch[1], 10);
        whiteEval = parseFloat(((sign * rawCp) / 100).toFixed(2));
        if (Object.is(whiteEval, -0)) whiteEval = 0;
    }

    const pv = pvMatch
        ? pvMatch[1].trim().split(/\s+/).filter(Boolean)
        : null;

    return {
        depth: depthMatch ? parseInt(depthMatch[1], 10) : 0,
        multipv: multipvMatch ? parseInt(multipvMatch[1], 10) : 1,
        whiteEval,
        isBound,
        pv,
        bestMove: pv && pv.length > 0 ? pv[0] : null
    };
}

/**
 * Returns the exact White-perspective evaluation if the position is terminal,
 * or null if the game is still ongoing.
 */
export function getTerminalPositionEval(chessInstance) {
    if (!chessInstance) return null;
    if (typeof chessInstance.in_checkmate === 'function' && chessInstance.in_checkmate()) {
        return chessInstance.turn() === 'w' ? 'M-0' : 'M+0';
    }
    const isStalemate = typeof chessInstance.in_stalemate === 'function' && chessInstance.in_stalemate();
    const isInsufficient = typeof chessInstance.insufficient_material === 'function' && chessInstance.insufficient_material();
    const isThreefold = typeof chessInstance.in_threefold_repetition === 'function' && chessInstance.in_threefold_repetition();
    const isDraw = typeof chessInstance.in_draw === 'function' && chessInstance.in_draw();
    if (isStalemate || isInsufficient || isThreefold || isDraw) {
        return 0;
    }
    return null;
}

/**
 * Parses any stored White-perspective evaluation (number or mate string).
 */
export function parseWhiteEval(evalVal) {
    if (evalVal === null || evalVal === undefined) {
        return { valid: false, isMate: false, mateMoves: null, winner: null, whiteCp: 0, whitePawns: 0 };
    }
    if (typeof evalVal === 'string') {
        const match = evalVal.trim().match(/^M([+-]?)(\d+)$/i);
        if (!match) {
            return { valid: false, isMate: false, mateMoves: null, winner: null, whiteCp: 0, whitePawns: 0 };
        }
        const signStr = match[1];
        const moves = parseInt(match[2], 10);
        const winner = signStr === '-' ? 'b' : 'w';
        const mag = moves === 0 ? MATE_CP_BASE : Math.max(MATE_CP_MIN, MATE_CP_BASE - moves * MATE_CP_STEP);
        const whiteCp = winner === 'w' ? mag : -mag;
        return {
            valid: true,
            isMate: true,
            mateMoves: moves,
            winner,
            whiteCp,
            whitePawns: winner === 'w' ? 100 : -100
        };
    }
    if (typeof evalVal === 'number' && Number.isFinite(evalVal)) {
        return {
            valid: true,
            isMate: false,
            mateMoves: null,
            winner: null,
            whiteCp: Math.round(evalVal * 100),
            whitePawns: evalVal
        };
    }
    return { valid: false, isMate: false, mateMoves: null, winner: null, whiteCp: 0, whitePawns: 0 };
}

/**
 * Converts a White-perspective eval to centipawns from `color`'s perspective.
 */
export function evalToMoverCentipawns(evalVal, color = 'w') {
    const parsed = parseWhiteEval(evalVal);
    if (!parsed.valid) return 0;
    return color === 'b' ? -parsed.whiteCp : parsed.whiteCp;
}

/**
 * Lichess Win% curve from centipawns (relative to the side whose Win% is desired).
 */
export function cpToWinPercent(cp) {
    const clamped = clamp(cp, -MATE_CP_BASE, MATE_CP_BASE);
    return 50 + 50 * (2 / (1 + Math.exp(LICHESS_WIN_COEFF * clamped)) - 1);
}

/**
 * Lichess single-move accuracy formula from a Win% drop (0..100).
 */
export function winPercentDropToAccuracy(winDiff) {
    const diff = Math.max(0, winDiff);
    const acc = LICHESS_ACC_A * Math.exp(LICHESS_ACC_B * diff) + LICHESS_ACC_C;
    return clamp(acc, 0, 100);
}

/**
 * Detects whether a move genuinely sacrifices material (>= 2 pawns net loss
 * to an immediate opponent capture on the destination square or an undefended
 * higher-value allied piece left en prise).
 */
export function isGenuineSacrifice(ChessCtor, fenBefore, playedMove) {
    if (!ChessCtor || !fenBefore || !playedMove) return false;
    try {
        const moverColor = playedMove.color;
        const oppColor = moverColor === 'w' ? 'b' : 'w';
        const movedType = (playedMove.piece || '').toLowerCase();
        const movedVal = PIECE_VALUES[movedType] || 0;
        const capturedVal = playedMove.captured ? (PIECE_VALUES[playedMove.captured.toLowerCase()] || 0) : 0;

        const afterGame = new ChessCtor(fenBefore);
        const applied = afterGame.move({
            from: playedMove.from,
            to: playedMove.to,
            promotion: playedMove.promotion || undefined
        }, { sloppy: true });
        if (!applied) return false;

        // Ignore direct promotions unless sacrificing another piece
        const oppMoves = afterGame.moves({ verbose: true });
        if (oppMoves.length === 0) return false;

        // 1. Direct sacrifice on destination square (excluding pawns and winning captures)
        if (movedType !== 'p' && movedType !== 'k' && movedVal - capturedVal >= 2) {
            const capturesOnDest = oppMoves.filter(m => m.to === playedMove.to && m.captured);
            if (capturesOnDest.length > 0) {
                const cheapestAttacker = Math.min(
                    ...capturesOnDest.map(m => PIECE_VALUES[(m.piece || 'p').toLowerCase()] || 0)
                );
                // Strictly cheaper attacker captures it, OR any attacker takes it without recapture
                if (cheapestAttacker < movedVal) {
                    return true;
                }
                const sampleCap = capturesOnDest[0];
                const afterCap = new ChessCtor(afterGame.fen());
                if (afterCap.move({ from: sampleCap.from, to: sampleCap.to, promotion: sampleCap.promotion || undefined }, { sloppy: true })) {
                    const canRecapture = afterCap.moves({ verbose: true }).some(m => m.to === playedMove.to);
                    if (!canRecapture) {
                        return true;
                    }
                }
            }
        }

        // 2. Indirect sacrifice: leaves an allied non-pawn piece hanging for >= 2 pawns net loss
        for (const oppMove of oppMoves) {
            if (!oppMove.captured || oppMove.to === playedMove.to) continue;
            const victimVal = PIECE_VALUES[oppMove.captured.toLowerCase()] || 0;
            if (victimVal < 3) continue;
            const attVal = PIECE_VALUES[(oppMove.piece || 'p').toLowerCase()] || 0;
            const netLoss = victimVal - capturedVal;
            if (netLoss < 2) continue;
            if (attVal < victimVal) return true;

            const afterCap = new ChessCtor(afterGame.fen());
            if (afterCap.move({ from: oppMove.from, to: oppMove.to, promotion: oppMove.promotion || undefined }, { sloppy: true })) {
                const canRecapture = afterCap.moves({ verbose: true }).some(m => m.to === oppMove.to);
                if (!canRecapture) return true;
            }
        }
        return false;
    } catch {
        return false;
    }
}

/**
 * Classifies a single reviewed move using White-perspective Stockfish evaluations.
 */
export function classifyReviewedMove({
    moveIndex = 0,
    playedMove,
    evalBefore,
    evalAfter,
    bestMoveBefore = null,
    secondEvalBefore = null,
    fenBefore = null,
    fenAfter = null,
    isBookMove = false,
    legalMovesCountBefore = undefined,
    tacticalPressure = null,
    ChessCtor = null
}) {
    if (!playedMove) {
        return { classification: null, cpl: null, epBefore: 0.5, epAfter: 0.5, epLost: 0, moveAccuracy: null };
    }

    const color = playedMove.color || (moveIndex % 2 === 0 ? 'w' : 'b');
    const playedUci = `${playedMove.from || ''}${playedMove.to || ''}${playedMove.promotion || ''}`.toLowerCase();

    if (isBookMove) {
        const parsedB = parseWhiteEval(evalBefore);
        const parsedA = parseWhiteEval(evalAfter);
        const epB = parsedB.valid ? cpToWinPercent(color === 'b' ? -parsedB.whiteCp : parsedB.whiteCp) / 100 : 0.5;
        const epA = parsedA.valid ? cpToWinPercent(color === 'b' ? -parsedA.whiteCp : parsedA.whiteCp) / 100 : epB;
        return {
            classification: 'Théorique',
            cpl: 0,
            epBefore: epB,
            epAfter: epA,
            epLost: 0,
            moveAccuracy: 100
        };
    }

    const parsedBefore = parseWhiteEval(evalBefore);
    const parsedAfter = parseWhiteEval(evalAfter);

    if (!parsedBefore.valid || !parsedAfter.valid) {
        return { classification: null, cpl: null, epBefore: 0.5, epAfter: 0.5, epLost: 0, moveAccuracy: null };
    }

    const moverSign = color === 'b' ? -1 : 1;
    const moverBeforeCp = moverSign * parsedBefore.whiteCp;
    const moverAfterCp = moverSign * parsedAfter.whiteCp;
    const cpLoss = Math.max(0, moverBeforeCp - moverAfterCp);

    const winPctBefore = cpToWinPercent(moverBeforeCp);
    const winPctAfter = cpToWinPercent(moverAfterCp);
    const epBefore = winPctBefore / 100;
    const epAfter = winPctAfter / 100;
    const epLost = Math.max(0, epBefore - epAfter);

    const isMateDelivered = parsedAfter.isMate && parsedAfter.mateMoves === 0 && parsedAfter.winner === color;
    const normalizedBest = (bestMoveBefore && bestMoveBefore !== '(none)' && bestMoveBefore !== '0000')
        ? bestMoveBefore.toLowerCase()
        : null;
    const isBestMove = isMateDelivered || Boolean(normalizedBest && playedUci === normalizedBest);

    const walkedIntoMate = !parsedBefore.isMate && parsedAfter.isMate && parsedAfter.winner !== color;
    const missedOwnMate = parsedBefore.isMate && parsedBefore.winner === color && !parsedAfter.isMate;

    let classification;

    if (isBestMove || (epLost <= 0.005 && cpLoss <= 20)) {
        classification = 'Meilleur';
    } else if (walkedIntoMate) {
        classification = (moverBeforeCp <= -900 && parsedAfter.mateMoves > 6) ? 'Erreur' : 'Gaffe';
    } else if (missedOwnMate) {
        if (epAfter < 0.85 || (parsedBefore.mateMoves <= 3 && moverAfterCp < 1200)) {
            classification = 'Manqué';
        } else if (moverAfterCp >= 800) {
            classification = 'Imprécision';
        } else {
            classification = 'Erreur';
        }
    } else if (moverAfterCp >= 800 && epAfter >= 0.94) {
        // Still completely crushing after the move: penalize large drops cleanly without calling them Gaffes.
        if (cpLoss <= 15) classification = 'Meilleur';
        else if (cpLoss <= 40) classification = 'Excellent';
        else if (cpLoss <= 120) classification = 'Bon';
        else if (cpLoss <= 400) classification = 'Imprécision';
        else classification = 'Erreur';
    } else if (moverBeforeCp <= -700) {
        // Already severely lost before the move: hanging material still counts as Erreur / Gaffe, never Excellent!
        if (cpLoss <= 30) classification = 'Excellent';
        else if (cpLoss <= 100) classification = 'Bon';
        else if (cpLoss <= 250) classification = 'Imprécision';
        else if (cpLoss <= 500) classification = 'Erreur';
        else classification = 'Gaffe';
    } else {
        // Competitive position or throwing away a winning advantage.
        if (epLost <= 0.02 && cpLoss <= 60) classification = 'Excellent';
        else if (epLost <= 0.05 && cpLoss <= 120) classification = 'Bon';
        else if (epLost <= 0.10 && cpLoss <= 220) classification = 'Imprécision';
        else if (epLost <= 0.20) classification = 'Erreur';
        else classification = 'Gaffe';
    }

    // Manqué: missed a clear winning position / tactical blow.
    if (
        (classification === 'Erreur' || classification === 'Gaffe') &&
        epBefore >= 0.72 &&
        epLost >= 0.15 &&
        epAfter < 0.75
    ) {
        classification = 'Manqué';
    }

    // Très bon (Chess.com Great Move "!"): only move that preserves or wins the position (MultiPV 2 gap).
    if (
        (isBestMove || epLost <= 0.015) &&
        secondEvalBefore !== null &&
        secondEvalBefore !== undefined &&
        (legalMovesCountBefore === undefined || legalMovesCountBefore > 1)
    ) {
        const parsedSecond = parseWhiteEval(secondEvalBefore);
        if (parsedSecond.valid) {
            const secondEp = cpToWinPercent(moverSign * parsedSecond.whiteCp) / 100;
            const uniquenessGap = epBefore - secondEp;
            if (uniquenessGap >= 0.18 && secondEp < 0.85 && epAfter >= 0.35) {
                classification = 'Très bon';
            }
        }
    }

    // Brillant ("!!"): genuine piece sacrifice that is also the best / Great move in a non-winning position.
    if (
        (classification === 'Meilleur' || classification === 'Très bon') &&
        !parsedBefore.isMate &&
        epBefore < 0.88 &&
        epAfter >= 0.45 &&
        ChessCtor &&
        fenBefore &&
        isGenuineSacrifice(ChessCtor, fenBefore, playedMove)
    ) {
        classification = 'Brillant';
    }

    // Tricky: optional tactical pressure refinement ONLY on Bon / Imprécision (never overwriting Meilleur/Erreur/Gaffe).
    if (
        tacticalPressure &&
        (classification === 'Bon' || classification === 'Imprécision') &&
        !isBestMove &&
        !tacticalPressure.isRetreat &&
        !tacticalPressure.isSimpleRecapture &&
        tacticalPressure.createsUniqueThreat
    ) {
        classification = 'Tricky';
    }

    // Single-move accuracy with decided-position blunder guard.
    let moveAccuracy;
    if (isBestMove) {
        moveAccuracy = 100;
    } else {
        let winDiff = Math.max(0, winPctBefore - winPctAfter);
        if (moverBeforeCp <= -500 || moverBeforeCp >= 500) {
            if (walkedIntoMate) {
                winDiff = Math.max(winDiff, 40);
            } else if (cpLoss > 150) {
                if (moverBeforeCp <= -500) {
                    winDiff = Math.max(winDiff, Math.min(45, (cpLoss - 100) / 18));
                } else if (moverAfterCp >= 800) {
                    winDiff = Math.max(winDiff, Math.min(20, (cpLoss - 150) / 35));
                }
            }
        }
        moveAccuracy = winPercentDropToAccuracy(winDiff);
    }

    return {
        classification,
        cpl: cpLoss,
        epBefore,
        epAfter,
        epLost,
        moveAccuracy
    };
}

function standardDeviation(values) {
    if (!values.length) return 0;
    const mean = values.reduce((acc, v) => acc + v, 0) / values.length;
    const variance = values.reduce((acc, v) => acc + (v - mean) ** 2, 0) / values.length;
    return Math.sqrt(variance);
}

/**
 * Lichess-style volatility-weighted + harmonic mean game accuracy (0..100).
 * Prevents garbage-time moves at -15 from inflating a blunderer's accuracy.
 */
export function calculateGameAccuracy(entries, color) {
    if (!Array.isArray(entries) || entries.length === 0) return null;

    const windowSize = clamp(Math.round(entries.length / 10), 2, 8);
    const whiteWinHistory = entries.map(e => (typeof e.whiteWinPctBefore === 'number' && Number.isFinite(e.whiteWinPctBefore)) ? e.whiteWinPctBefore : 50);

    let weightedSum = 0;
    let weightTotal = 0;
    let harmonicDenom = 0;
    let count = 0;

    for (let i = 0; i < entries.length; i++) {
        const entry = entries[i];
        if (!entry || entry.color !== color) continue;
        if (typeof entry.moveAccuracy !== 'number' || !Number.isFinite(entry.moveAccuracy)) continue;

        const start = Math.max(0, i - Math.floor(windowSize / 2));
        const end = Math.min(whiteWinHistory.length, start + windowSize);
        const slice = whiteWinHistory.slice(start, end);
        const weight = clamp(standardDeviation(slice), 0.5, 12);

        weightedSum += entry.moveAccuracy * weight;
        weightTotal += weight;
        harmonicDenom += 1 / Math.max(entry.moveAccuracy, 5);
        count++;
    }

    if (count === 0 || weightTotal <= 0 || harmonicDenom <= 0) return null;

    const weightedMean = weightedSum / weightTotal;
    const harmonicMean = count / harmonicDenom;
    return clamp(0.5 * weightedMean + 0.5 * harmonicMean, 0, 100);
}

/**
 * Estimates a Chess.com-style game rating (200..3000, rounded to nearest 10)
 * from game accuracy, gently bounded by severe blunder rate.
 */
export function estimateGameRating(accuracy, stats = null) {
    if (accuracy === null || accuracy === undefined || !Number.isFinite(accuracy)) return null;
    const table = [
        [0, 200],
        [15, 250],
        [25, 350],
        [35, 500],
        [45, 700],
        [55, 950],
        [65, 1250],
        [75, 1600],
        [85, 2050],
        [93, 2500],
        [100, 3000]
    ];
    const v = clamp(accuracy, 0, 100);
    let rating = 3000;
    for (let i = 0; i < table.length - 1; i++) {
        const [x0, y0] = table[i];
        const [x1, y1] = table[i + 1];
        if (v >= x0 && v <= x1) {
            const t = (v - x0) / (x1 - x0);
            rating = y0 + (y1 - y0) * t;
            break;
        }
    }

    if (stats && stats.totalMoves > 0) {
        const severeRate = ((stats.blunders || 0) + (stats.missed || 0)) / stats.totalMoves;
        if (severeRate >= 0.35) rating = Math.min(rating, 650);
        else if (severeRate >= 0.25) rating = Math.min(rating, 950);
        else if (severeRate >= 0.15) rating = Math.min(rating, 1300);
    }

    return Math.max(200, Math.min(3000, Math.round(rating / 10) * 10));
}
