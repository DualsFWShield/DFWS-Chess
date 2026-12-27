import test from 'node:test';
import assert from 'node:assert/strict';
import { Chess } from '../chess.js';
import {
    ANALYSIS_CATEGORIES,
    ANALYSIS_POINTS_CATALOG,
    DIFFICULTY_PROFILES,
    getDifficultyProfile,
    getEngineConfigForBot,
    eloToDifficultyLevel,
    parseMultiPVInfo,
    chooseBotMove,
    scoreStyleBias,
    simplifyFenKey,
    analyzePlayerGames,
    parseMultiPgnGames,
    buildManualCustomBot,
    applyStyleOverridesToBot,
    getBotAnalysisReport,
    buildCustomBotFromAnalysis
} from '../bot-engine.js';
import { PRESET_BOTS, getPresetBot, pickBotDialogue } from '../bot-presets.js';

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

test('ANALYSIS_POINTS_CATALOG exposes 132 unique points across 12 categories', () => {
    assert.equal(ANALYSIS_CATEGORIES.length, 12);
    assert.ok(ANALYSIS_POINTS_CATALOG.length >= 130, `expected >=130 points, got ${ANALYSIS_POINTS_CATALOG.length}`);
    assert.equal(ANALYSIS_POINTS_CATALOG.length, 132);
    const ids = new Set(ANALYSIS_POINTS_CATALOG.map(p => p.id));
    assert.equal(ids.size, ANALYSIS_POINTS_CATALOG.length);
});

test('analyzePlayerGames populates all 132 points including checkmates, blunders, exchanges and queen trades', () => {
    const games = [
        // Scholar's mate win on f7 by TestHero
        {
            white: 'TestHero',
            black: 'Victim1',
            whiteRating: 1100,
            pgn: '[Event "Scholar"]\n[White "TestHero"]\n[Black "Victim1"]\n[Result "1-0"]\n\n1. e4 e5 2. Qh5 Nc6 3. Bc4 Nf6 4. Qxf7# 1-0'
        },
        // Queen trade accepted game
        {
            white: 'OppQ',
            black: 'TestHero',
            blackRating: 1200,
            pgn: '[Event "QTrade"]\n[White "OppQ"]\n[Black "TestHero"]\n[Result "0-1"]\n\n1. d4 d5 2. Nf3 Nf6 3. e3 e6 4. c4 dxc4 5. Bxc4 c5 6. O-O a6 7. Qe2 b5 8. Bb3 Bb7 9. dxc5 Bxc5 10. Nc3 Nbd7 11. e4 Qc7 12. e5 Ng4 13. Bf4 O-O 14. h3 Bxf3 15. Qxf3 Ngxe5 16. Qg3 Bd6 17. Rad1 Rad8 18. Rxd6 Qxd6 19. Rd1 Qc7 20. Rxd7 Qxd7 21. Bxe5 f6 0-1'
        },
        // Back-rank mate win
        {
            white: 'TestHero',
            black: 'Victim2',
            whiteRating: 1150,
            pgn: '[Event "BackRank"]\n[White "TestHero"]\n[Black "Victim2"]\n[Result "1-0"]\n\n1. e4 e5 2. Nf3 d6 3. d4 exd4 4. Nxd4 Nf6 5. Nc3 Be7 6. Be2 O-O 7. O-O Re8 8. Re1 Bf8 9. Bf1 c6 10. a4 Nbd7 11. Bf4 Nc5 12. f3 Nh5 13. Be3 g6 14. Qd2 Bg7 15. Rad1 a5 16. Nb3 Nxb3 17. cxb3 Be6 18. Bc4 Qc7 19. Qxd6 Qxd6 20. Rxd6 1-0'
        }
    ];

    const analysis = analyzePlayerGames({
        username: 'TestHero',
        platform: 'pgn',
        games,
        ChessClass: Chess
    });

    assert.equal(analysis.analysisCount, 132);
    for (const def of ANALYSIS_POINTS_CATALOG) {
        assert.notEqual(analysis.analysisPoints[def.id], undefined, `missing analysis point: ${def.id}`);
    }
    assert.ok(analysis.mateBreakdown.scholarsF7 >= 1, 'should detect scholar f7 checkmate');
    assert.equal(analysis.preferredMatePattern, 'scholarsF7');

    const report = getBotAnalysisReport(analysis);
    assert.equal(report.totalPoints, 132);
    assert.equal(report.pillars.length, 8);
    assert.equal(report.categories.length, 12);
});

test('parseMultiPgnGames, buildManualCustomBot and applyStyleOverridesToBot work end-to-end', () => {
    const pgnBundle = `[Event "G1"]\n[White "Alice"]\n[Black "Bob"]\n[Result "1-0"]\n\n1. e4 e5 2. Nf3 Nc6 3. Bc4 Bc5 1-0\n\n[Event "G2"]\n[White "Bob"]\n[Black "Alice"]\n[Result "0-1"]\n\n1. d4 d5 2. c4 e6 3. Nc3 Nf6 0-1`;
    const parsed = parseMultiPgnGames(pgnBundle);
    assert.equal(parsed.length, 2);
    assert.equal(parsed[0].white, 'Alice');
    assert.equal(parsed[1].black, 'Alice');

    const manual = buildManualCustomBot({
        displayName: 'Mon Tacticien',
        rating: 1450,
        blunderPct: 6,
        aggressionPct: 80,
        tradePct: 30,
        queenTradeAcceptPct: 20,
        earlyQueenPct: 75,
        preferredMatePattern: 'smothered',
        openingLine: '1. e4 e5 2. Qh5 Nc6 3. Bc4'
    }, Chess);
    assert.equal(manual.isCustom, true);
    assert.equal(manual.rating, 1450);
    assert.ok(manual.bookPositions >= 4);
    assert.equal(manual.analysisPoints.preferredMatePattern, 'Mat à l’étouffée');

    const tuned = applyStyleOverridesToBot(manual, {
        rating: 2100,
        blunderPct: 1,
        queenTradeAcceptPct: 90,
        preferredMatePattern: 'backRank'
    });
    assert.equal(tuned.rating, 2100);
    assert.equal(tuned.analysisPoints.queenTradeAcceptanceRate, 90);
    assert.equal(tuned.analysisPoints.preferredMatePattern, 'Mat du couloir');
});

test('scoreStyleBias strongly distinguishes queen trade acceptance vs refusal and early queen sorties', () => {
    // Position where queens face each other on d-file (d1 vs d8)
    const fen = '3qk3/8/8/8/8/8/8/3QK3 w - - 0 12';
    const game = new Chess(fen);
    const moves = game.moves({ verbose: true });
    const qTrade = moves.find(m => m.san === 'Qxd8+');
    const qRetreat = moves.find(m => m.san === 'Qa4' || m.san === 'Qd3' || m.san === 'Qb3');
    assert.ok(qTrade && qRetreat);

    const accepterStyle = { queenTradeAcceptance: 0.95, queenTradeInitiation: 0.85, tradeTendency: 0.8 };
    const refuserStyle = { queenTradeAcceptance: 0.05, queenTradeInitiation: 0.05, tradeTendency: 0.2 };
    const ctx = { fen, queenOffered: true, materialDiff: 0 };

    assert.ok(scoreStyleBias(qTrade, accepterStyle, 22, ctx) > scoreStyleBias(qTrade, refuserStyle, 22, ctx));
    assert.ok(scoreStyleBias(qRetreat, refuserStyle, 22, ctx) > scoreStyleBias(qRetreat, accepterStyle, 22, ctx));

    // Early queen sortie preference (e.g. Nelson)
    const startGame = new Chess();
    startGame.move('e4');
    startGame.move('e5');
    const earlyQ = startGame.moves({ verbose: true }).find(m => m.san === 'Qh5');
    const nf3 = startGame.moves({ verbose: true }).find(m => m.san === 'Nf3');
    assert.ok(earlyQ && nf3);
    assert.ok(
        scoreStyleBias(earlyQ, { earlyQueenSortieRate: 0.95 }, 2) >
        scoreStyleBias(earlyQ, { earlyQueenSortieRate: 0.05 }, 2)
    );
});

test('all 15 preset bots compile legal opening books, have 132-point DNA, Elo calibration and dialogue', () => {
    assert.equal(PRESET_BOTS.length, 15);
    const ids = new Set();
    for (const raw of PRESET_BOTS) {
        assert.ok(!ids.has(raw.id), `duplicate bot id: ${raw.id}`);
        ids.add(raw.id);
        const compiled = getPresetBot(raw.id, Chess);
        assert.ok(compiled.displayName.length > 0);
        const line = pickBotDialogue(compiled, 'start');
        assert.ok(line.length > 0, `${raw.id} should have start dialogue`);

        if (raw.id !== 'stockfish') {
            assert.ok(compiled.bookPositions > 0, `${raw.id} should compile opening book`);
            assert.equal(compiled.analysisCount, 132);
            const report = getBotAnalysisReport(compiled);
            assert.equal(report.totalPoints, 132);
            const cfg = getEngineConfigForBot(compiled);
            assert.ok(cfg.effectiveElo >= 200 && cfg.effectiveElo <= 3400);
        }
    }
    // Sven loves queen trades while Nelson avoids them
    const sven = getPresetBot('sven', Chess);
    const nelson = getPresetBot('nelson', Chess);
    assert.ok(sven.style.queenTradeAcceptance > 0.8);
    assert.ok(nelson.style.queenTradeAcceptance < 0.2);
    assert.ok(nelson.style.earlyQueenSortieRate > 0.8);
});
