import test from 'node:test';
import assert from 'node:assert/strict';
import { Chess } from '../chess.js';
import {
    EVAL_CRITERIA,
    PIECE_VALUES_CP,
    BISHOP_PAIR_BONUS_CP,
    evaluateMaterial,
    evaluateKingSafety,
    evaluatePawnStructure,
    evaluateSpace,
    evaluatePieceActivity,
    evaluatePosition
} from '../evalEngine.js';
import {
    sigmoidWhitePercentage,
    computeSegmentShares,
    formatCriterionScore,
    formatTotalScore,
    computeEvalBarState
} from '../evalBar.js';

function mirrorFenVertically(fen) {
    const [placement, turn] = fen.split(' ');
    const rows = placement.split('/').reverse().map((row) =>
        row.split('').map((ch) => {
            if (ch >= '1' && ch <= '8') return ch;
            return ch === ch.toUpperCase() ? ch.toLowerCase() : ch.toUpperCase();
        }).join('')
    );
    const nextTurn = turn === 'w' ? 'b' : 'w';
    return `${rows.join('/')} ${nextTurn} - - 0 1`;
}

test('EVAL_CRITERIA defines the exact 5 colors and stacking order', () => {
    assert.deepEqual(
        EVAL_CRITERIA.map((c) => [c.id, c.color]),
        [
            ['material', '#FACC15'],
            ['kingSafety', '#EF4444'],
            ['pawnStructure', '#3B82F6'],
            ['space', '#22C55E'],
            ['pieceActivity', '#F97316']
        ]
    );
    assert.equal(PIECE_VALUES_CP.p, 100);
    assert.equal(PIECE_VALUES_CP.n, 320);
    assert.equal(PIECE_VALUES_CP.b, 330);
    assert.equal(PIECE_VALUES_CP.r, 500);
    assert.equal(PIECE_VALUES_CP.q, 900);
    assert.equal(BISHOP_PAIR_BONUS_CP, 30);
});

test('starting position evaluates to exact 0 on all 5 criteria and total', () => {
    const game = new Chess();
    const res = evaluatePosition(game);
    for (const c of EVAL_CRITERIA) {
        assert.equal(res.white[c.id], 0, `expected white.${c.id} === 0`);
        assert.equal(res.black[c.id], 0, `expected black.${c.id} === 0`);
        assert.ok(!Object.is(res.white[c.id], -0));
        assert.ok(!Object.is(res.black[c.id], -0));
    }
    assert.equal(res.white.total, 0);
    assert.equal(res.black.total, 0);
});

test('evaluatePosition is vertically mirror-symmetric across all 5 criteria', () => {
    const fen = 'r2q1rk1/ppp2ppp/2n1bn2/3pp3/3PP3/2N2N2/PPP1BPPP/R1BQ1RK1 w - - 0 8';
    const mirrored = mirrorFenVertically(fen);
    const a = evaluatePosition(fen);
    const b = evaluatePosition(mirrored);
    for (const c of EVAL_CRITERIA) {
        assert.equal(a.white[c.id], b.black[c.id], `mirror mismatch for ${c.id}`);
        assert.equal(a.black[c.id], b.white[c.id], `mirror mismatch (neg) for ${c.id}`);
    }
    assert.equal(a.white.total, b.black.total);
});

test('evaluateMaterial scores standard piece values and bishop pair (+30)', () => {
    // White has 2 bishops vs Black's 2 knights (no pawns)
    const bishopPairFen = '4k3/8/8/8/8/8/8/2BBK3 w - - 0 1';
    const bishopPairVsKnights = '1n2k1n1/8/8/8/8/8/8/2BBK3 w - - 0 1';
    assert.equal(evaluateMaterial(bishopPairFen), 330 * 2 + 30);
    assert.equal(evaluateMaterial(bishopPairVsKnights), (330 * 2 + 30) - (320 * 2));

    // White up a Queen and Rook
    const qrFen = '4k3/8/8/8/8/8/8/Q3K2R w - - 0 1';
    assert.equal(evaluateMaterial(qrFen), 900 + 500);
});

test('evaluateKingSafety rewards intact pawn shield and penalizes open files & attackers', () => {
    const safeKing = 'r4rk1/ppp2ppp/8/8/8/8/PPP2PPP/R4RK1 w - - 0 1';
    const exposedKing = 'r3qrk1/ppp2ppp/8/8/8/8/PPP5/4RK2 w - - 0 1';
    assert.ok(evaluateKingSafety(safeKing) > evaluateKingSafety(exposedKing));

    // White king safe on g1 vs Black king with no shield and queen+rook aiming at it
    const asym = '4r1k1/8/8/8/6Q1/8/5PPP/4R1K1 w - - 0 1';
    assert.ok(evaluateKingSafety(asym) > 0, `expected positive king safety, got ${evaluateKingSafety(asym)}`);
});

test('evaluatePawnStructure penalizes doubled/isolated pawns and rewards passed pawns & chains', () => {
    // White doubled isolated a-pawns vs Black solid chain
    const badWhite = '4k3/8/8/8/8/P7/P7/4K3 w - - 0 1';
    const solidWhite = '4k3/8/8/8/3PP3/2P5/8/4K3 w - - 0 1';
    assert.ok(evaluatePawnStructure(solidWhite) > evaluatePawnStructure(badWhite));

    // Passed pawn far advanced beats passed pawn near home rank
    const passedClose = '4k3/8/8/8/8/8/4P3/4K3 w - - 0 1';
    const passedFar = '4k3/4P3/8/8/8/8/8/4K3 w - - 0 1';
    assert.ok(evaluatePawnStructure(passedFar) > evaluatePawnStructure(passedClose));
});

test('evaluateSpace rewards safe central space weighted by remaining pieces', () => {
    const crampedBlack = 'rnbq1rk1/pppp1ppp/4pn2/8/2PPP3/2N2N2/PP3PPP/R1BQKB1R w KQ - 0 5';
    assert.ok(evaluateSpace(crampedBlack) > 0, `expected White space advantage, got ${evaluateSpace(crampedBlack)}`);

    // Bare king + pawns has 0 space score (0 non-pawn pieces)
    const kpEndgame = '4k3/pppppppp/8/8/2PPPP2/8/PP4PP/4K3 w - - 0 1';
    assert.equal(evaluateSpace(kpEndgame), 0);
});

test('evaluatePieceActivity favors centralized pieces, open-file rooks, 7th rank, and outposts', () => {
    const activeWhite = '3rk3/1R4pp/8/3N4/8/8/6PP/6K1 w - - 0 1';
    const passiveWhite = '3rk3/6pp/8/8/8/8/6PP/NR4K1 w - - 0 1';
    assert.ok(evaluatePieceActivity(activeWhite) > evaluatePieceActivity(passiveWhite));
});

test('checkmate and draw detection work when chess.js instance is passed', () => {
    const mateGame = new Chess();
    mateGame.move('f3');
    mateGame.move('e5');
    mateGame.move('g4');
    mateGame.move('Qh4#');
    const mateEval = evaluatePosition(mateGame);
    assert.equal(mateEval.isCheckmate, true);
    assert.equal(mateEval.white.total, -99);
    assert.equal(mateEval.black.total, 99);
    assert.equal(sigmoidWhitePercentage(mateEval.white.total, { isCheckmate: true }), 0);
    assert.equal(formatTotalScore(mateEval.white.total, { isCheckmate: true }), '-#');
});

test('evalBar math: sigmoid, segment shares, formatting, and stacking direction', () => {
    assert.equal(sigmoidWhitePercentage(0), 50);
    assert.ok(sigmoidWhitePercentage(3) > 70 && sigmoidWhitePercentage(3) < 85);
    assert.ok(sigmoidWhitePercentage(-10) >= 4 && sigmoidWhitePercentage(-10) < 10);
    assert.ok(sigmoidWhitePercentage(10) <= 96 && sigmoidWhitePercentage(10) > 90);

    // Equal criteria -> exact 20% each
    const equalShares = computeSegmentShares({
        material: 0, kingSafety: 0, pawnStructure: 0, space: 0, pieceActivity: 0
    });
    assert.equal(equalShares.length, 5);
    for (const s of equalShares) assert.equal(s.sharePct, 20);

    // Negative material shrinks yellow without breaking stacking or summing off 100%
    const deficitShares = computeSegmentShares({
        material: -3.5, kingSafety: 0.4, pawnStructure: 0.8, space: 0.6, pieceActivity: 1.5
    });
    const yellow = deficitShares.find((s) => s.id === 'material');
    const orange = deficitShares.find((s) => s.id === 'pieceActivity');
    assert.ok(yellow.sharePct > 0 && yellow.sharePct < 5, `expected tiny positive yellow share, got ${yellow.sharePct}`);
    assert.ok(orange.sharePct > yellow.sharePct * 5);
    const sum = deficitShares.reduce((acc, s) => acc + s.sharePct, 0);
    assert.ok(Math.abs(sum - 100) < 0.15, `expected sum ~100, got ${sum}`);

    // Formatting rules
    assert.equal(formatCriterionScore(0), 'Égal');
    assert.equal(formatCriterionScore(0.09), 'Égal');
    assert.equal(formatCriterionScore(-0.1), 'Égal');
    assert.equal(formatCriterionScore(1.5), '+1.5');
    assert.equal(formatCriterionScore(-0.8), '-0.8');

    // Stacking direction follows selected camp
    const sample = evaluatePosition('rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1');
    const wState = computeEvalBarState(sample, { mode: 'five-color', perspective: 'w' });
    const bState = computeEvalBarState(sample, { mode: 'five-color', perspective: 'b' });
    assert.equal(wState.stackDirection, 'bottom-to-top');
    assert.equal(bState.stackDirection, 'top-to-bottom');
    assert.equal(wState.whitePct, bState.whitePct);
});
