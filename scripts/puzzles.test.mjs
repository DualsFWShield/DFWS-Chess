import test from 'node:test';
import assert from 'node:assert/strict';
import { Chess } from '../chess.js';
import { PUZZLES, PUZZLE_THEMES } from '../puzzles-data.js';
import {
    buildLichessBatchUrl,
    buildLichessNextUrl,
    computeLichessFen,
    findExpectedMove,
    normalizeLichessBatch,
    parsePgnMoves,
    pickMoveForExpected
} from '../puzzles-core.js';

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

test('clicked move validation picks the expected move among legal candidates', () => {
    // Regression: moves({ from, to }) in the bundled chess.js returns every
    // legal move, so the old code compared the wrong move to the solution.
    const game = new Chess('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1');
    const clicked = game.moves({ verbose: true }).filter(m => m.from === 'e2' && m.to === 'e4');
    assert.equal(clicked.length, 1);
    const picked = pickMoveForExpected(clicked, 'e2e4');
    assert.equal(picked.from, 'e2');
    assert.equal(picked.to, 'e4');

    const wrong = pickMoveForExpected(clicked, 'e2e3');
    assert.notEqual(`${wrong.from}${wrong.to}${wrong.promotion || ''}`, 'e2e3');

    // Underpromotion: auto-select the expected promotion piece.
    const promoGame = new Chess('4k3/P7/8/8/8/8/8/4K3 w - - 0 1');
    const promos = promoGame.moves({ verbose: true }).filter(m => m.from === 'a7' && m.to === 'a8');
    assert.equal(promos.length, 4);
    const knightPromo = pickMoveForExpected(promos, 'a7a8n');
    assert.equal(knightPromo.promotion, 'n');
    assert.equal(pickMoveForExpected(promos, 'a7a8q').promotion, 'q');
});

test('findExpectedMove checks legality on the actual board', () => {
    const game = new Chess('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1');
    assert.equal(findExpectedMove(game, 'e2e4').san, 'e4');
    assert.equal(findExpectedMove(game, 'e7e5'), null);
    assert.equal(findExpectedMove(game, 'e2e5'), null);
});

test('PGN replay rebuilds the Lichess puzzle FEN when fen is omitted', () => {
    const game = {
        pgn: '1. e4 e5 2. Nf3 Nc6 3. Bb5 a6'
    };
    // initialPly = 5 → replay 6 plies: after 3...a6, White to move, Bxc6+? use Bxc6
    const puzzle = { initialPly: 5, solution: ['b5c6', 'd7c6'] };
    const fen = computeLichessFen(game, puzzle);
    assert.ok(fen);
    const check = new Chess(fen);
    assert.equal(check.turn(), 'w');
    assert.ok(findExpectedMove(check, 'b5c6'));
    assert.equal(parsePgnMoves('1. e4 e5 2. Nf3 {comment} Nc6 3. Bb5 $1 a6 1-0').length, 6);
});

test('Lichess batch payloads map to local puzzle objects', () => {
    const payload = {
        puzzles: [
            {
                game: { pgn: '1. e4 e5 2. Bc4 Nc6 3. Qh5 Nf6' },
                puzzle: {
                    id: 'Test01',
                    rating: 1320,
                    plays: 100,
                    themes: ['mateIn1', 'short'],
                    solution: ['h5f7'],
                    initialPly: 5
                }
            },
            {
                game: { pgn: '1. e4' },
                puzzle: { id: 'Broken', rating: 1500, themes: [], solution: ['a1a8'], initialPly: 1 }
            }
        ]
    };
    const mapped = normalizeLichessBatch(payload, { angleLabel: 'Mat en 1' });
    assert.equal(mapped.length, 1);
    const p = mapped[0];
    assert.equal(p.id, 'lichess-Test01');
    assert.equal(p.source, 'lichess');
    assert.equal(p.theme, 'Mat en 1');
    assert.equal(p.difficulty, 1);
    assert.equal(p.goal, 'mate');
    assert.deepEqual(p.solution, ['h5f7']);
    assert.match(p.title, /1320/);
    assert.match(p.explanation, /Qxf7#/);

    const check = new Chess(p.fen);
    assert.ok(findExpectedMove(check, p.solution[0]));
});

test('Lichess daily payload (single item) and batch URL are handled', () => {
    const daily = {
        game: { pgn: '1. e4 e5 2. Nf3 Nc6 3. Bb5 a6 4. Ba4 Nf6 5. O-O Be7' },
        puzzle: {
            id: 'Daily1',
            rating: 1650,
            themes: ['fork', 'middlegame'],
            solution: ['a4c6', 'd7c6'],
            initialPly: 9
        }
    };
    const mapped = normalizeLichessBatch(daily, { angleLabel: 'Tous' });
    assert.equal(mapped.length, 1);
    assert.equal(mapped[0].id, 'lichess-Daily1');
    assert.equal(mapped[0].goal, 'line');
    assert.equal(mapped[0].difficulty, 2);
    assert.ok(findExpectedMove(new Chess(mapped[0].fen), 'a4c6'));

    const url = buildLichessBatchUrl('fork', 12);
    assert.equal(url, 'https://lichess.org/api/puzzle/batch/fork?nb=12');
    assert.match(buildLichessBatchUrl('../../evil', 999), /\/api\/puzzle\/batch\/evil\?nb=50$/);

    // "Suivant" at the end of a batch tops up with single random puzzles.
    assert.equal(buildLichessNextUrl('mateIn1'), 'https://lichess.org/api/puzzle/next?angle=mateIn1');
    assert.equal(buildLichessNextUrl(''), 'https://lichess.org/api/puzzle/next?angle=mix');
    assert.equal(buildLichessNextUrl('../../evil'), 'https://lichess.org/api/puzzle/next?angle=evil');

    // /api/puzzle/next items include the FEN directly and map like daily payloads.
    const nextItem = {
        game: { pgn: '1. e4 e5 2. Nf3 Nc6 3. Bc4 Nf6 4. Ng5 d5 5. exd5 Nxd5 6. Nxf7 Kxf7 7. Qf3+ Ke6' },
        puzzle: { id: 'Next1', initialPly: 13, solution: ['b1c3', 'f8b4', 'a2a3'], themes: ['fork', 'short'], rating: 1310, fen: 'r1bq1b1r/ppp3pp/2n1k3/3np3/2B5/5Q2/PPPP1PPP/RNB1K2R w KQ - 4 8' }
    };
    const nextMapped = normalizeLichessBatch(nextItem, { angleLabel: 'Tous' });
    assert.equal(nextMapped.length, 1);
    assert.equal(nextMapped[0].id, 'lichess-Next1');
    assert.equal(nextMapped[0].source, 'lichess');
    assert.equal(nextMapped[0].fen, nextItem.puzzle.fen);
    assert.ok(findExpectedMove(new Chess(nextMapped[0].fen), 'b1c3'));
});
