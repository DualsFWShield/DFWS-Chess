import test from 'node:test';
import assert from 'node:assert/strict';
import { Chess } from '../chess.js';
import {
    STANDARD_START_FEN,
    isLikelyFen,
    formatPgnEvalComment,
    buildExportPgn,
    buildReviewSummaryText,
    computeCapturedAndMaterial,
    parseUciInfoLine,
    getTerminalPositionEval,
    parseWhiteEval,
    evalToMoverCentipawns,
    cpToWinPercent,
    countOpeningBookPlies,
    isGenuineSacrifice,
    classifyReviewedMove,
    calculateGameAccuracy,
    estimateGameRating
} from '../review-engine.js';

const USER_GAME_PGN = `1. e4 d5 2. Nc3 Nf6 3. Bb5+ Nc6 4. Ba4 Kd7 5. exd5 e5 6. dxc6+ Kd6 7. cxb7 h5 8. bxa8=Q c6 9. Qxa7 g5 10. Qxf7 Be7 11. Qg7 Kc7 12. Qxh8 Qd4 13. Bxc6 Bf5 14. Nb5+ Kb6 15. Nxd4 Bc5 16. Qb8+ Ka6 17. Nxf5 Bb6 18. Ne7 e4 19. Nc8 Bc5 20. Qb6+ Bxb6 21. Nxb6 e3 22. Nd5 exf2+ 23. Kxf2 Ne4+ 24. Ke3 Nf6 25. Qxh5 Nxd5+ 26. Kd4 Nb4 27. Qxg5 Ka7 28. Qb5 Nd3 29. cxd3`;

test('parseUciInfoLine normalizes cp and mate scores to White perspective', () => {
    const wInfo = parseUciInfoLine('info depth 12 multipv 1 score cp 45 nodes 1000 pv e2e4 d7d5', 'w');
    assert.equal(wInfo.depth, 12);
    assert.equal(wInfo.multipv, 1);
    assert.equal(wInfo.whiteEval, 0.45);
    assert.equal(wInfo.isBound, false);
    assert.equal(wInfo.bestMove, 'e2e4');

    // Black-to-move negative score (-1400 cp for Black) MUST become +14.00 for White!
    const bInfo = parseUciInfoLine('info depth 12 multipv 1 score cp -1400 pv a7a6 b2b4', 'b');
    assert.equal(bInfo.whiteEval, 14);
    assert.equal(bInfo.bestMove, 'a7a6');

    // Black-to-move positive score (+320 cp for Black) MUST become -3.20 for White!
    const bAdv = parseUciInfoLine('info depth 10 multipv 2 score cp 320 lowerbound pv d8d4', 'b');
    assert.equal(bAdv.multipv, 2);
    assert.equal(bAdv.whiteEval, -3.2);
    assert.equal(bAdv.isBound, true);

    // Mate scores
    assert.equal(parseUciInfoLine('info depth 12 score mate 3 pv h5f7', 'w').whiteEval, 'M3');
    assert.equal(parseUciInfoLine('info depth 12 score mate 3 pv h5f7', 'b').whiteEval, 'M-3');
    assert.equal(parseUciInfoLine('info depth 12 score mate -2 pv g8h8', 'b').whiteEval, 'M2');
    assert.equal(parseUciInfoLine('info depth 0 score mate 0', 'w').whiteEval, 'M-0');
    assert.equal(parseUciInfoLine('info depth 0 score mate 0', 'b').whiteEval, 'M+0');

    // Non-score lines ignored
    assert.equal(parseUciInfoLine('info depth 10 currmove e2e4', 'w'), null);
});

test('getTerminalPositionEval detects checkmate and draw states accurately', () => {
    // Fool's mate: White is checkmated -> M-0
    const whiteMated = new Chess();
    whiteMated.load_pgn('1. f3 e5 2. g4 Qh4#');
    assert.equal(getTerminalPositionEval(whiteMated), 'M-0');

    // Scholar's mate: Black is checkmated -> M+0
    const blackMated = new Chess();
    blackMated.load_pgn('1. e4 e5 2. Qh5 Nc6 3. Bc4 Nf6 4. Qxf7#');
    assert.equal(getTerminalPositionEval(blackMated), 'M+0');

    // Stalemate -> 0
    const stalemate = new Chess('7k/5Q2/6K1/8/8/8/8/8 b - - 0 1');
    assert.equal(getTerminalPositionEval(stalemate), 0);

    // Ongoing start position -> null
    assert.equal(getTerminalPositionEval(new Chess()), null);
});

test('parseWhiteEval and evalToMoverCentipawns handle M+0, M-0, numbers symmetrically', () => {
    assert.equal(parseWhiteEval('M+0').winner, 'w');
    assert.equal(parseWhiteEval('M-0').winner, 'b');
    assert.equal(evalToMoverCentipawns(3.5, 'w'), 350);
    assert.equal(evalToMoverCentipawns(3.5, 'b'), -350);
    assert.equal(evalToMoverCentipawns('M+0', 'w'), 10000);
    assert.equal(evalToMoverCentipawns('M+0', 'b'), -10000);
    assert.equal(evalToMoverCentipawns('M-0', 'w'), -10000);
    assert.equal(evalToMoverCentipawns('M-0', 'b'), 10000);
});

test('mover-perspective symmetry: White and Black identical gains & blunders match', () => {
    const wMove = { color: 'w', from: 'd1', to: 'h5', piece: 'q' };
    const bMove = { color: 'b', from: 'd8', to: 'h4', piece: 'q' };

    const wGain = classifyReviewedMove({
        moveIndex: 10, playedMove: wMove, evalBefore: 3.0, evalAfter: 8.0, bestMoveBefore: 'd1h5'
    });
    const bGain = classifyReviewedMove({
        moveIndex: 11, playedMove: bMove, evalBefore: -3.0, evalAfter: -8.0, bestMoveBefore: 'd8h4'
    });
    assert.equal(wGain.classification, bGain.classification);
    assert.equal(wGain.classification, 'Meilleur');
    assert.equal(wGain.cpLoss, bGain.cpLoss);
    assert.equal(wGain.moveAccuracy, bGain.moveAccuracy);

    const wBlunder = classifyReviewedMove({
        moveIndex: 10, playedMove: wMove, evalBefore: 3.0, evalAfter: -2.0, bestMoveBefore: 'e2e4'
    });
    const bBlunder = classifyReviewedMove({
        moveIndex: 11, playedMove: bMove, evalBefore: -3.0, evalAfter: 2.0, bestMoveBefore: 'e7e5'
    });
    assert.equal(wBlunder.classification, bBlunder.classification);
    assert.equal(wBlunder.classification, 'Manqué');
    assert.ok(Math.abs(wBlunder.moveAccuracy - bBlunder.moveAccuracy) < 1e-9);
});

test('opening book detection marks contiguous prefix only', () => {
    assert.equal(countOpeningBookPlies(['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Bc5', 'h4']), 6);
    assert.equal(countOpeningBookPlies(['e4', 'd5', 'Nc3', 'Nf6', 'Bb5+', 'Nc6']), 4);
    assert.equal(countOpeningBookPlies(['e4', 'd5', 'exd5', 'Qxd5', 'Nc3', 'Qa5', 'b4']), 6);
    assert.ok(countOpeningBookPlies(['e4', 'Nc6', 'd4', 'd5']) >= 4);
    assert.equal(countOpeningBookPlies(['e4', 'b6']), 2);
});

test('classification handles Best, Great (MultiPV2), Brilliant (real sac only), Crushing cap, and Losing blunder', () => {
    // 1. Exact best move even with slight depth noise
    const best = classifyReviewedMove({
        moveIndex: 8,
        playedMove: { color: 'w', from: 'b7', to: 'a8', piece: 'p', promotion: 'q', captured: 'r' },
        evalBefore: 9.0, evalAfter: 8.6, bestMoveBefore: 'b7a8q'
    });
    assert.equal(best.classification, 'Meilleur');
    assert.equal(best.moveAccuracy, 100);

    // 2. Great move (Très bon) via MultiPV 2 uniqueness gap >= 0.18
    const great = classifyReviewedMove({
        moveIndex: 14,
        playedMove: { color: 'w', from: 'c3', to: 'b5', piece: 'n' },
        evalBefore: 3.5, evalAfter: 3.5, bestMoveBefore: 'c3b5', secondEvalBefore: 0.2,
        legalMovesCountBefore: 25
    });
    assert.equal(great.classification, 'Très bon');

    // 3. Free capture Q x undefended rook is NOT a sacrifice / NOT Brilliant
    const freeCapFen = 'r3k3/8/8/8/8/8/8/Q3K3 w - - 0 1';
    assert.equal(isGenuineSacrifice(Chess, freeCapFen, { color: 'w', from: 'a1', to: 'a8', piece: 'q', captured: 'r' }), false);

    // 4. Genuine sacrifice: bishop offered to pawn/king while remaining winning -> Brillant
    const sacFen = 'r1bqk2r/pppp1ppp/2n2n2/2b1p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 4 4';
    assert.equal(isGenuineSacrifice(Chess, sacFen, { color: 'w', from: 'c4', to: 'f7', piece: 'b', captured: 'p' }), true);
    const brilliant = classifyReviewedMove({
        moveIndex: 6,
        playedMove: { color: 'w', from: 'c4', to: 'f7', piece: 'b', captured: 'p' },
        evalBefore: 0.5, evalAfter: 0.8, bestMoveBefore: 'c4f7',
        fenBefore: sacFen, ChessCtor: Chess
    });
    assert.equal(brilliant.classification, 'Brillant');

    // 5. Crushing ahead (+22 -> +15): sloppy blunder is Erreur (never Meilleur, never Gaffe)
    const crushingDrop = classifyReviewedMove({
        moveIndex: 40,
        playedMove: { color: 'w', from: 'h5', to: 'g5', piece: 'q' },
        evalBefore: 22.0, evalAfter: 15.0, bestMoveBefore: 'h5f7'
    });
    assert.equal(crushingDrop.classification, 'Erreur');
    assert.ok(crushingDrop.moveAccuracy < 100);

    // 6. Already completely lost (-15 -> -25): hanging Queen for Black is Gaffe, NEVER Excellent!
    const losingBlunder = classifyReviewedMove({
        moveIndex: 23,
        playedMove: { color: 'b', from: 'd8', to: 'd4', piece: 'q' },
        evalBefore: 15.0, evalAfter: 25.0, bestMoveBefore: 'd8d6'
    });
    assert.equal(losingBlunder.classification, 'Gaffe');
    assert.ok(losingBlunder.moveAccuracy < 35);
});

test('user 29-move game produces strongly higher accuracy and rating for White than Black', () => {
    const game = new Chess();
    assert.equal(game.load_pgn(USER_GAME_PGN), true);
    const history = game.history({ verbose: true });
    assert.equal(history.length, 57); // 29 White moves, 28 Black moves

    // Realistic White-perspective eval curve for the user's actual game (no sign flip!)
    const whiteEvalAfterPly = [
        // 0: start
        0.3,
        // 1. e4 d5
        0.35, 0.75,
        // 2. Nc3 Nf6
        0.55, 0.65,
        // 3. Bb5+ Nc6
        0.4, 1.3,
        // 4. Ba4 Kd7 (huge blunder by Black)
        0.7, 3.8,
        // 5. exd5 e5 (huge blunder by Black)
        4.1, 8.2,
        // 6. dxc6+ Kd6
        8.6, 10.5,
        // 7. cxb7 h5
        10.8, 12.2,
        // 8. bxa8=Q c6
        12.5, 13.0,
        // 9. Qxa7 g5
        13.2, 14.0,
        // 10. Qxf7 Be7
        14.1, 14.5,
        // 11. Qg7 Kc7
        14.5, 15.8,
        // 12. Qxh8 Qd4 (Black hangs queen)
        16.2, 22.0,
        // 13. Bxc6 Bf5
        22.5, 25.0,
        // 14. Nb5+ Kb6
        25.2, 26.5,
        // 15. Nxd4 Bc5
        26.5, 28.0,
        // 16. Qb8+ Ka6
        28.0, 29.0,
        // 17. Nxf5 Bb6
        29.0, 31.0,
        // 18. Ne7 e4
        31.0, 33.5,
        // 19. Nc8 Bc5
        33.5, 35.0,
        // 20. Qb6+ Bxb6 (White drops queen while crushing -> still Erreur, not Gaffe!)
        20.5, 20.6,
        // 21. Nxb6 e3
        21.0, 24.5,
        // 22. Nd5 exf2+
        24.6, 26.0,
        // 23. Kxf2 Ne4+
        26.0, 28.5,
        // 24. Ke3 Nf6
        28.5, 31.0,
        // 25. Qxh5 Nxd5+
        31.0, 33.0,
        // 26. Kd4 Nb4
        33.1, 35.5,
        // 27. Qxg5 Ka7
        35.5, 38.0,
        // 28. Qb5 Nd3
        38.0, 44.5,
        // 29. cxd3
        44.8
    ];
    assert.equal(whiteEvalAfterPly.length, history.length + 1);

    const bookPlies = countOpeningBookPlies(history.map(m => m.san));
    const entries = [];
    const whiteCounts = {};
    const blackCounts = {};

    for (let i = 0; i < history.length; i++) {
        const move = history[i];
        const evalBefore = whiteEvalAfterPly[i];
        const evalAfter = whiteEvalAfterPly[i + 1];
        const res = classifyReviewedMove({
            moveIndex: i,
            playedMove: move,
            evalBefore,
            evalAfter,
            bestMoveBefore: (move.color === 'w' && i !== 38) ? `${move.from}${move.to}${move.promotion || ''}` : 'a1a2',
            isBookMove: i < bookPlies
        });
        const bucket = move.color === 'w' ? whiteCounts : blackCounts;
        bucket[res.classification] = (bucket[res.classification] || 0) + 1;
        entries.push({
            color: move.color,
            whiteWinPctBefore: cpToWinPercent(evalToMoverCentipawns(evalBefore, 'w')),
            whiteWinPctAfter: cpToWinPercent(evalToMoverCentipawns(evalAfter, 'w')),
            moveAccuracy: res.moveAccuracy,
            isBookMove: i < bookPlies
        });
    }

    const accW = calculateGameAccuracy(entries, 'w');
    const accB = calculateGameAccuracy(entries, 'b');
    const eloW = estimateGameRating(accW, { totalMoves: 29, blunders: whiteCounts.Gaffe || 0, missed: whiteCounts['Manqué'] || 0 });
    const eloB = estimateGameRating(accB, { totalMoves: 28, blunders: blackCounts.Gaffe || 0, missed: blackCounts['Manqué'] || 0 });

    assert.ok(accW >= 80, `Expected White accuracy >= 80, got ${accW}`);
    assert.ok(accB <= 70, `Expected Black accuracy <= 70, got ${accB}`);
    assert.ok(accW - accB >= 20, `Expected White accuracy (${accW}) >> Black accuracy (${accB})`);
    assert.ok(eloW > eloB + 900, `Expected White Elo (${eloW}) >> Black Elo (${eloB})`);
    assert.ok((whiteCounts.Meilleur || 0) >= 20, `Expected many White Best moves, got ${JSON.stringify(whiteCounts)}`);
    assert.ok((blackCounts.Gaffe || 0) >= 3, `Expected Black blunders, got ${JSON.stringify(blackCounts)}`);
    assert.equal(whiteCounts['Manqué'] || 0, 0);
});

test('calculateGameAccuracy prevents garbage-time moves at -15 from inflating a blunderer', () => {
    const entries = [
        // Real competitive phase where Black blunders twice badly
        { color: 'w', whiteWinPctBefore: 52, whiteWinPctAfter: 55, moveAccuracy: 98 },
        { color: 'b', whiteWinPctBefore: 55, whiteWinPctAfter: 82, moveAccuracy: 22 },
        { color: 'w', whiteWinPctBefore: 82, whiteWinPctAfter: 84, moveAccuracy: 99 },
        { color: 'b', whiteWinPctBefore: 84, whiteWinPctAfter: 98, moveAccuracy: 30 }
    ];
    // Add 20 garbage-time moves at -15 with fake 99% accuracy
    for (let i = 0; i < 20; i++) {
        entries.push({ color: 'w', whiteWinPctBefore: 99, whiteWinPctAfter: 99, moveAccuracy: 99 });
        entries.push({ color: 'b', whiteWinPctBefore: 99, whiteWinPctAfter: 99, moveAccuracy: 99 });
    }
    const blackAcc = calculateGameAccuracy(entries, 'b');
    assert.ok(blackAcc < 72, `Garbage-time moves should not rescue Black accuracy to 85%+, got ${blackAcc}`);
});

test('isLikelyFen distinguishes valid FEN strings from PGN and garbage', () => {
    assert.equal(isLikelyFen(STANDARD_START_FEN), true);
    assert.equal(isLikelyFen('4k3/4P3/8/8/8/8/8/4K3 w - - 0 1'), true);
    assert.equal(isLikelyFen('4k3/4P3/8/8/8/8/8/4K3 b - -'), true);
    assert.equal(isLikelyFen('1. e4 e5 2. Nf3 Nc6'), false);
    assert.equal(isLikelyFen('8/8/8/8/8/8/8/8 w - - 0 1'.replace('8', '9')), false);
    assert.equal(isLikelyFen(''), false);
});

test('buildExportPgn exports standard games, custom FENs, and [%eval] annotations', () => {
    const stdPgn = buildExportPgn({
        history: [
            { color: 'w', san: 'e4' },
            { color: 'b', san: 'e5' },
            { color: 'w', san: 'Nf3' }
        ],
        headers: { White: 'Alice', Black: 'Bob' },
        analysisData: [
            { eval_before: 0.3 },
            { eval_before: 0.42 },
            { eval_before: 0.38 },
            { eval_before: 0.55 }
        ],
        includeEvals: true
    });
    assert.ok(stdPgn.includes('[White "Alice"]'));
    assert.ok(stdPgn.includes('[Black "Bob"]'));
    assert.ok(!stdPgn.includes('[SetUp "1"]'));
    assert.ok(stdPgn.includes('1. e4 { [%eval +0.42] } 1... e5 { [%eval +0.38] } 2. Nf3 { [%eval +0.55] }'));

    const customFen = '4k3/4P3/8/8/8/8/8/4K3 w - - 0 1';
    const fenPgn = buildExportPgn({
        history: [{ color: 'w', san: 'e8=Q+' }],
        initialFen: customFen,
        analysisData: [{ eval_before: 'M3' }, { eval_before: 'M2' }],
        includeEvals: true
    });
    assert.ok(fenPgn.includes('[SetUp "1"]'));
    assert.ok(fenPgn.includes(`[FEN "${customFen}"]`));
    assert.ok(fenPgn.includes('1. e8=Q+ { [%eval #2] }'));

    assert.equal(formatPgnEvalComment(0), '[%eval 0.00]');
    assert.equal(formatPgnEvalComment(-1.3), '[%eval -1.30]');
    assert.equal(formatPgnEvalComment('M-2'), '[%eval #-2]');
});

test('buildReviewSummaryText and computeCapturedAndMaterial return clean structured output', () => {
    const summary = buildReviewSummaryText({
        headers: { White: 'Alice', Black: 'Bob' },
        accuracyWhite: 82.4,
        accuracyBlack: 51.2,
        eloWhite: 1920,
        eloBlack: 850,
        opening: { white: 'Défense scandinave' },
        countsWhite: { Meilleur: 10 },
        countsBlack: { Gaffe: 4 },
        pgn: '1. e4 d5 2. exd5 *'
    });
    assert.ok(summary.includes('Alice vs Bob'));
    assert.ok(summary.includes('82.4%'));
    assert.ok(summary.includes('Défense scandinave'));
    assert.ok(summary.includes('Meilleur : 10 / 0'));
    assert.ok(summary.includes('Gaffe : 0 / 4'));

    const startMat = computeCapturedAndMaterial(Chess, STANDARD_START_FEN);
    assert.equal(startMat.materialDiff, 0);
    assert.deepEqual(startMat.capturedByWhite, []);
    assert.deepEqual(startMat.capturedByBlack, []);

    const upQueen = computeCapturedAndMaterial(Chess, '4k3/8/8/8/8/8/8/3QK3 w - - 0 1');
    assert.equal(upQueen.materialDiff, 9);
    assert.equal(upQueen.capturedByWhite[0], 'q');
    assert.equal(upQueen.capturedByWhite.length, 15);
});
