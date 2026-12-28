import test from 'node:test';
import assert from 'node:assert/strict';
import { Chess } from '../chess.js';
import { computeDivergingBarMetrics } from '../evalBar.js';
import {
    sanToFrenchSan,
    formatFrenchScore,
    formatPvLineToFrenchMoves,
    createMultiPvState,
    updateMultiPvState
} from '../live-analysis.js';

test('computeDivergingBarMetrics centers zero and expands symmetrically left/right', () => {
    assert.deepEqual(computeDivergingBarMetrics(0), { side: 'even', leftPct: 50, widthPct: 0 });
    assert.deepEqual(computeDivergingBarMetrics(0.08), { side: 'even', leftPct: 50, widthPct: 0 });
    assert.deepEqual(computeDivergingBarMetrics(-0.1), { side: 'even', leftPct: 50, widthPct: 0 });

    const pos = computeDivergingBarMetrics(1.5);
    const neg = computeDivergingBarMetrics(-1.5);
    assert.equal(pos.side, 'positive');
    assert.equal(pos.leftPct, 50);
    assert.equal(neg.side, 'negative');
    assert.equal(pos.widthPct, neg.widthPct);
    assert.ok(Math.abs(neg.leftPct + neg.widthPct - 50) < 0.01);

    const huge = computeDivergingBarMetrics(20);
    assert.ok(huge.widthPct <= 50 && huge.widthPct > 49);
});

test('sanToFrenchSan converts English piece initials and promotions cleanly', () => {
    assert.equal(sanToFrenchSan('Nf3'), 'Cf3');
    assert.equal(sanToFrenchSan('Bg5'), 'Fg5');
    assert.equal(sanToFrenchSan('Qxd5+'), 'Dxd5+');
    assert.equal(sanToFrenchSan('Rxe8#'), 'Txe8#');
    assert.equal(sanToFrenchSan('Kf1'), 'Rf1');
    assert.equal(sanToFrenchSan('e8=Q+'), 'e8=D+');
    assert.equal(sanToFrenchSan('Nxb7=N'), 'Cxb7=C');
    assert.equal(sanToFrenchSan('O-O'), 'O-O');
    assert.equal(sanToFrenchSan('O-O-O+'), 'O-O-O+');
    assert.equal(sanToFrenchSan('exd5'), 'exd5');
});

test('formatFrenchScore formats pawns with comma and handles mate states', () => {
    assert.deepEqual(formatFrenchScore(0), { text: '0,0', tone: 'even' });
    assert.deepEqual(formatFrenchScore(0.4), { text: '+0,4', tone: 'white' });
    assert.deepEqual(formatFrenchScore(-1.26), { text: '-1,3', tone: 'black' });
    assert.deepEqual(formatFrenchScore('M3'), { text: 'M3', tone: 'white' });
    assert.deepEqual(formatFrenchScore('M-2'), { text: '-M2', tone: 'black' });
    assert.deepEqual(formatFrenchScore('M+0'), { text: '1-0', tone: 'white' });
    assert.deepEqual(formatFrenchScore('M-0'), { text: '0-1', tone: 'black' });
});

test('formatPvLineToFrenchMoves replays UCI lines with French SAN and move numbers', () => {
    const startFen = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
    const whiteMoves = formatPvLineToFrenchMoves(Chess, startFen, ['e2e4', 'e7e5', 'g1f3', 'g8f6', 'f3e5', 'd7d6']);
    assert.equal(whiteMoves.length, 6);
    assert.deepEqual(whiteMoves[0], { moveNumLabel: '1.', sanFr: 'e4', uci: 'e2e4', isFirst: true });
    assert.deepEqual(whiteMoves[1], { moveNumLabel: '', sanFr: 'e5', uci: 'e7e5', isFirst: false });
    assert.deepEqual(whiteMoves[2], { moveNumLabel: '2.', sanFr: 'Cf3', uci: 'g1f3', isFirst: false });
    assert.deepEqual(whiteMoves[3], { moveNumLabel: '', sanFr: 'Cf6', uci: 'g8f6', isFirst: false });
    assert.deepEqual(whiteMoves[4], { moveNumLabel: '3.', sanFr: 'Cxe5', uci: 'f3e5', isFirst: false });

    const blackToMoveFen = 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1';
    const blackMoves = formatPvLineToFrenchMoves(Chess, blackToMoveFen, ['e7e5', 'g1f3', 'b8c6']);
    assert.deepEqual(blackMoves[0], { moveNumLabel: '1...', sanFr: 'e5', uci: 'e7e5', isFirst: true });
    assert.deepEqual(blackMoves[1], { moveNumLabel: '2.', sanFr: 'Cf3', uci: 'g1f3', isFirst: false });
    assert.deepEqual(blackMoves[2], { moveNumLabel: '', sanFr: 'Cc6', uci: 'b8c6', isFirst: false });
});

test('createMultiPvState and updateMultiPvState sort lines and prefer exact over bound scores', () => {
    const state = createMultiPvState(3);
    updateMultiPvState(state, { multipv: 2, depth: 10, whiteEval: 0.3, isBound: false, pv: ['d2d4'], bestMove: 'd2d4' });
    updateMultiPvState(state, { multipv: 1, depth: 10, whiteEval: 0.4, isBound: false, pv: ['e2e4'], bestMove: 'e2e4' });
    updateMultiPvState(state, { multipv: 1, depth: 10, whiteEval: 0.9, isBound: true, pv: ['e2e4'], bestMove: 'e2e4' });
    const lines = updateMultiPvState(state, { multipv: 3, depth: 10, whiteEval: 0.2, isBound: false, pv: ['g1f3'], bestMove: 'g1f3' });

    assert.equal(lines.length, 3);
    assert.deepEqual(lines.map((l) => l.multipv), [1, 2, 3]);
    assert.equal(lines[0].whiteEval, 0.4); // exact score NOT overwritten by bound at same depth
    assert.equal(state.depth, 10);

    // Higher-depth bound must NOT overwrite an exact score at lower depth
    updateMultiPvState(state, { multipv: 1, depth: 11, whiteEval: -1.5, isBound: true, pv: ['c2c4'], bestMove: 'c2c4' });
    const afterBound = updateMultiPvState(state, { multipv: 1, depth: 11, whiteEval: 0.5, isBound: true, pv: ['d2d4'], bestMove: 'd2d4' });
    assert.equal(afterBound[0].depth, 10);
    assert.equal(afterBound[0].whiteEval, 0.4);
    assert.equal(afterBound[0].bestMove, 'e2e4');

    // Higher-depth exact score DOES replace the lower-depth exact score
    const afterExact = updateMultiPvState(state, { multipv: 1, depth: 11, whiteEval: 0.35, isBound: false, pv: ['e2e4'], bestMove: 'e2e4' });
    assert.equal(afterExact[0].depth, 11);
    assert.equal(afterExact[0].whiteEval, 0.35);
    assert.equal(state.depth, 11);
});
