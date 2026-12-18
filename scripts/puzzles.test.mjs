import test from 'node:test';
import assert from 'node:assert/strict';
import { Chess } from '../chess.js';
import { PUZZLES, PUZZLE_THEMES } from '../puzzles-data.js';

test('every puzzle has a legal solution line', () => {
    assert.ok(PUZZLES.length >= 8);
    assert.equal(new Set(PUZZLES.map(p => p.id)).size, PUZZLES.length, 'ids must be unique');
    for (const puzzle of PUZZLES) {
        const game = new Chess(puzzle.fen);
        const solverColor = game.turn();
        assert.ok(puzzle.solution.length >= 1, `${puzzle.id}: empty solution`);
        assert.ok(puzzle.hint && puzzle.explanation, `${puzzle.id}: missing hint/explanation`);
        for (let i = 0; i < puzzle.solution.length; i++) {
            const uci = puzzle.solution[i];
            const from = uci.slice(0, 2);
            const to = uci.slice(2, 4);
            const promotion = uci[4] || undefined;
            if (i % 2 === 0) {
                assert.equal(game.turn(), solverColor, `${puzzle.id}: solver should move at ply ${i}`);
            }
            const move = game.move({ from, to, promotion });
            assert.ok(move, `${puzzle.id}: illegal solution move ${uci} at ply ${i}`);
        }
        if (puzzle.goal === 'mate') {
            assert.ok(game.in_checkmate(), `${puzzle.id}: expected checkmate at the end of the line`);
        } else {
            assert.ok(!game.in_checkmate() || puzzle.goal === 'mate', `${puzzle.id}: unexpected mate`);
        }
    }
});

test('themes list starts with Tous and covers the library', () => {
    assert.equal(PUZZLE_THEMES[0], 'Tous');
    for (const puzzle of PUZZLES) {
        assert.ok(PUZZLE_THEMES.includes(puzzle.theme));
    }
});
