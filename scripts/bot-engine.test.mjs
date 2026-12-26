import test from 'node:test';
import assert from 'node:assert/strict';
import { Chess } from '../chess.js';
import {
    DIFFICULTY_PROFILES,
    getDifficultyProfile,
    eloToDifficultyLevel,
    parseMultiPVInfo,
    chooseBotMove,
    simplifyFenKey,
    analyzePlayerGames,
    buildCustomBotFromAnalysis
} from '../bot-engine.js';

test('difficulty profiles strictly scale from beginner to grandmaster', () => {
    assert.equal(DIFFICULTY_PROFILES.length, 10);
    for (let i = 1; i < DIFFICULTY_PROFILES.length; i++) {
        const prev = DIFFICULTY_PROFILES[i - 1];
        const curr = DIFFICULTY_PROFILES[i];
        assert.ok(curr.elo > prev.elo, 'elo should increase');
        assert.ok(curr.depth >= prev.depth, 'depth should not decrease');
        assert.ok(curr.skillLevel >= prev.skillLevel, 'skillLevel should not decrease');
        assert.ok(curr.randomMoveChance <= prev.randomMoveChance, 'randomMoveChance should not increase');
        assert.ok(curr.blunderChance <= prev.blunderChance, 'blunderChance should not increase');
    }
    assert.ok(getDifficultyProfile(1).elo <= 300);
    assert.ok(getDifficultyProfile(1).skillLevel === 0);
    assert.ok(getDifficultyProfile(10).skillLevel === 20);
});

test('eloToDifficultyLevel maps ratings to nearest level', () => {
    assert.equal(eloToDifficultyLevel(250), 1);
    assert.equal(eloToDifficultyLevel(480), 2);
    assert.equal(eloToDifficultyLevel(1150), 5);
    assert.equal(eloToDifficultyLevel(2000), 8);
    assert.equal(eloToDifficultyLevel(3200), 10);
});

test('parseMultiPVInfo parses cp and mate lines and ignores bounds', () => {
    const cpLine = 'info depth 8 seldepth 10 multipv 2 score cp -45 nodes 1234 pv e7e5 g1f3';
    assert.deepEqual(parseMultiPVInfo(cpLine), {
        uci: 'e7e5',
        cp: -45,
        mate: null,
        depth: 8,
        multipv: 2
    });

    const mateLine = 'info depth 10 multipv 1 score mate 3 pv d8h4 g2g3 h4e4';
    const parsedMate = parseMultiPVInfo(mateLine);
    assert.equal(parsedMate.uci, 'd8h4');
    assert.equal(parsedMate.mate, 3);
    assert.ok(parsedMate.cp > 9000);

    assert.equal(parseMultiPVInfo('info depth 5 score cp 20 upperbound pv e2e4'), null);
});

test('chooseBotMove uses custom bot opening book when matched', () => {
    const game = new Chess();
    const fen = game.fen();
    const key = simplifyFenKey(fen);
    const bot = {
        openingBook: { [key]: { c2c4: 10 } },
        bookAdherence: 1.0
    };
    const res = chooseBotMove({
        candidates: [{ uci: 'e2e4', cp: 30, mate: null }],
        legalMoves: game.moves({ verbose: true }),
        fen,
        level: 8,
        bot,
        ply: 0,
        rng: () => 0.1
    });
    assert.equal(res.uci, 'c2c4');
    assert.equal(res.source, 'book');
});

test('chooseBotMove plays best move at level 10 and can blunder at level 1', () => {
    const game = new Chess();
    const legalMoves = game.moves({ verbose: true });
    const candidates = [
        { uci: 'e2e4', cp: 30, mate: null },
        { uci: 'd2d4', cp: 25, mate: null },
        { uci: 'h2h4', cp: -120, mate: null },
        { uci: 'f2f3', cp: -220, mate: null }
    ];
    const gmPick = chooseBotMove({
        candidates,
        legalMoves,
        fen: game.fen(),
        level: 10,
        rng: () => 0.01
    });
    assert.equal(gmPick.uci, 'e2e4');
    assert.equal(gmPick.source, 'best');

    // At level 1 with low rng, it should trigger a random or blunder move
    const novicePick = chooseBotMove({
        candidates,
        legalMoves,
        fen: game.fen(),
        level: 1,
        rng: () => 0.1
    });
    assert.ok(['random', 'blunder'].includes(novicePick.source));
});

test('analyzePlayerGames extracts ratings, openings, book and style profile', () => {
    const sampleGames = [
        {
            white: 'TestHero',
            black: 'OpponentA',
            whiteRating: 1420,
            blackRating: 1400,
            pgn: '[Event "Test"]\n[White "TestHero"]\n[Black "OpponentA"]\n[WhiteElo "1420"]\n[Opening "Italian Game"]\n[Result "1-0"]\n\n1. e4 e5 2. Nf3 Nc6 3. Bc4 Bc5 4. O-O Nf6 5. d3 d6 1-0'
        },
        {
            white: 'OpponentB',
            black: 'TestHero',
            whiteRating: 1390,
            blackRating: 1440,
            pgn: '[Event "Test"]\n[White "OpponentB"]\n[Black "TestHero"]\n[BlackElo "1440"]\n[Opening "Sicilian Defense"]\n[Result "0-1"]\n\n1. e4 c5 2. Nf3 d6 3. d4 cxd4 4. Nxd4 Nf6 5. Nc3 a6 0-1'
        }
    ];
    const analysis = analyzePlayerGames({
        username: 'TestHero',
        platform: 'chesscom',
        games: sampleGames,
        ChessClass: Chess
    });
    assert.equal(analysis.gamesAnalyzed, 2);
    assert.equal(analysis.rating, 1430);
    assert.equal(analysis.level, eloToDifficultyLevel(1430));
    assert.ok(analysis.bookPositions >= 5);
    assert.equal(analysis.record.wins, 2);
    assert.equal(analysis.topWhiteOpenings[0].name, 'Italian Game');
    assert.equal(analysis.topBlackOpenings[0].name, 'Sicilian Defense');
    assert.ok(analysis.style.label.length > 0);

    const bot = buildCustomBotFromAnalysis(analysis, 'Clone Hero');
    assert.equal(bot.isCustom, true);
    assert.equal(bot.displayName, 'Clone Hero');
    assert.ok(bot.id.startsWith('custom_chesscom_'));
});
