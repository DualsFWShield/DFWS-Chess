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

test('all 32 preset bots (incl. Champions & Special) compile legal opening books, have 132-point DNA, Elo calibration and dialogue', () => {
    assert.equal(PRESET_BOTS.length, 32);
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
            assert.ok(cfg.effectiveElo >= 100 && cfg.effectiveElo <= 3400);
        }
    }
    // Verify required Champions & Special bots exist
    for (const requiredId of [
        'magnus', 'hikaru', 'julien_song', 'mvlagrave', 'firouzja', 'kasparov', 'tal', 'bobby_fischer', 'deepseek',
        'trickyfish', 'brilliantfish', 'stalefish', 'matefish', 'blunderfish', 'checkfish', 'gambifish', 'pacifish'
    ]) {
        assert.ok(ids.has(requiredId), `missing bot id: ${requiredId}`);
    }
    // Sven loves queen trades while Nelson avoids them
    const sven = getPresetBot('sven', Chess);
    const nelson = getPresetBot('nelson', Chess);
    assert.ok(sven.style.queenTradeAcceptance > 0.8);
    assert.ok(nelson.style.queenTradeAcceptance < 0.2);
    assert.ok(nelson.style.earlyQueenSortieRate > 0.8);
});

test('Deepseek preset is a strengthened permanent fortress bot with a Black repertoire', () => {
    const deepseek = getPresetBot('deepseek', Chess);
    assert.equal(deepseek.displayName, 'Deepseek');
    assert.equal(deepseek.tier, 'advanced');
    assert.equal(deepseek.rating, 2100);
    assert.equal(deepseek.badge, 'Forteresse');
    assert.equal(deepseek.isCustom, false);
    assert.equal(deepseek.analysisCount, 132);
    assert.equal(deepseek.style.blunderRate, 0);
    assert.equal(deepseek.style.queenTradeAcceptance, 1);

    const cfg = getEngineConfigForBot(deepseek);
    assert.equal(cfg.effectiveElo, 2100);
    assert.equal(cfg.depth, 10);
    assert.equal(cfg.blunderChance, 0);
    assert.ok(cfg.skillLevel >= 15);

    const keyAfter = (moves) => {
        const game = new Chess();
        for (const move of moves) game.move(move);
        return simplifyFenKey(game.fen());
    };
    const book = deepseek.openingBook;
    // Blancs : London ; Noirs : 1...e5 contre 1.e4 et 1...Nf6 contre 1.d4, 1.c4 et 1.Nf3.
    assert.ok(book[simplifyFenKey(new Chess().fen())]?.d2d4, 'White should open 1.d4');
    assert.ok(book[keyAfter(['e4'])]?.e7e5, 'Black should answer 1.e4 with 1...e5');
    assert.ok(book[keyAfter(['e4', 'e5', 'Nf3', 'Nf6', 'Nxe5'])]?.d7d6, 'Petrov main line 3...d6');
    assert.ok(book[keyAfter(['d4'])]?.g8f6, 'Black should answer 1.d4 with 1...Nf6');
    assert.ok(book[keyAfter(['c4'])]?.g8f6, 'Black should answer 1.c4 with 1...Nf6');
    assert.ok(book[keyAfter(['Nf3'])]?.g8f6, 'Black should answer 1.Nf3 with 1...Nf6');

    assert.ok(pickBotDialogue(deepseek, 'start').length > 0);
    assert.ok(deepseek.bio.includes('jamais Cb3'));
    assert.ok(deepseek.bio.includes('zéro gaffe'));
});

test('special strategy bots exhibit their signature behaviors', () => {
    // 1. Matefish (selfmate): after 1. f3 e5, plays 2. g4 allowing Qh4# mate in 1!
    const gSelfMate = new Chess();
    gSelfMate.move('f3');
    gSelfMate.move('e5');
    const matefish = getPresetBot('matefish', Chess);
    const selfMatePick = chooseBotMove({
        candidates: [{ uci: 'e2e4', cp: -20, mate: null }, { uci: 'g2g4', cp: -9900, mate: -1 }],
        legalMoves: gSelfMate.moves({ verbose: true }),
        fen: gSelfMate.fen(),
        bot: matefish,
        ply: 2,
        ChessClass: Chess
    });
    assert.equal(selfMatePick.uci, 'g2g4');
    assert.equal(selfMatePick.source, 'special:selfmate');

    // 2. Matefish also avoids delivering checkmate when non-mate exists
    const gAvoidMate = new Chess('6k1/5Q2/6K1/8/8/8/8/8 w - - 0 1');
    const avoidMatePick = chooseBotMove({
        candidates: [{ uci: 'f7g7', cp: 10000, mate: 1 }, { uci: 'f7e8', cp: 900, mate: null }],
        legalMoves: gAvoidMate.moves({ verbose: true }),
        fen: gAvoidMate.fen(),
        bot: matefish,
        ply: 40,
        ChessClass: Chess
    });
    assert.notEqual(avoidMatePick.uci, 'f7g7');

    // 3. Stalefish (draw): plays immediate stalemate when available & prefers 0 cp over +500 cp
    const gStale = new Chess('7k/5Q2/6K1/8/8/8/8/8 w - - 0 1');
    const stalefish = getPresetBot('stalefish', Chess);
    const stalePick = chooseBotMove({
        candidates: [{ uci: 'f7g7', cp: 10000, mate: 1 }, { uci: 'f7f6', cp: 0, mate: null }],
        legalMoves: gStale.moves({ verbose: true }),
        fen: gStale.fen(),
        bot: stalefish,
        ply: 40,
        ChessClass: Chess
    });
    // Wait: f7f6 is stalemate! Verify it produces draw and is picked!
    const simStale = new Chess(gStale.fen());
    simStale.move({ from: stalePick.uci.slice(0, 2), to: stalePick.uci.slice(2, 4) });
    assert.equal(simStale.in_draw(), true, `expected Stalefish to play a draw move, got ${stalePick.uci}`);

    const gEqual = new Chess();
    const eqPick = chooseBotMove({
        candidates: [
            { uci: 'e2e4', cp: 500, mate: null },
            { uci: 'd2d4', cp: 12, mate: null },
            { uci: 'a2a3', cp: -320, mate: null }
        ],
        legalMoves: gEqual.moves({ verbose: true }),
        fen: gEqual.fen(),
        bot: stalefish,
        ply: 0,
        ChessClass: Chess
    });
    assert.equal(eqPick.uci, 'd2d4');

    // 4. Blunderfish (blunder): hangs its Queen rather than keeping it safe
    const gBlunder = new Chess('4k3/8/8/4p3/8/8/8/3QK3 w - - 0 10');
    const blunderfish = getPresetBot('blunderfish', Chess);
    const blunderPick = chooseBotMove({
        candidates: [{ uci: 'd1d4', cp: 800, mate: null }, { uci: 'd1e2', cp: 790, mate: null }],
        legalMoves: gBlunder.moves({ verbose: true }),
        fen: gBlunder.fen(),
        bot: blunderfish,
        ply: 20,
        ChessClass: Chess
    });
    // d1d4 (and d1f3? no, d1-d4 is attacked by Black pawn on e5! Hang loss = 9!)
    assert.equal(blunderPick.uci, 'd1d4', `expected Blunderfish to hang Queen on d4 to pawn e5, got ${blunderPick.uci}`);

    // 5. Checkfish (check): always gives check when a legal check exists
    const gCheck = new Chess('4k3/8/8/8/8/8/8/R3K3 w - - 0 10');
    const checkfish = getPresetBot('checkfish', Chess);
    const checkPick = chooseBotMove({
        candidates: [{ uci: 'a1a7', cp: 600, mate: null }, { uci: 'e1e2', cp: 500, mate: null }],
        legalMoves: gCheck.moves({ verbose: true }),
        fen: gCheck.fen(),
        bot: checkfish,
        ply: 20,
        ChessClass: Chess
    });
    const simCheck = new Chess(gCheck.fen());
    const mvCheck = simCheck.move({ from: checkPick.uci.slice(0, 2), to: checkPick.uci.slice(2, 4) });
    assert.ok(mvCheck && mvCheck.san.includes('+'), `expected Checkfish to play a check, got ${checkPick.uci}`);

    // 6. Pacifish (pacifist): refuses capture when safe quiet move exists
    const gPeace = new Chess('4k3/8/8/3p4/4P3/8/8/4K3 w - - 0 10');
    const pacifish = getPresetBot('pacifish', Chess);
    const peacePick = chooseBotMove({
        candidates: [{ uci: 'e4d5', cp: 400, mate: null }, { uci: 'e4e5', cp: 150, mate: null }],
        legalMoves: gPeace.moves({ verbose: true }),
        fen: gPeace.fen(),
        bot: pacifish,
        ply: 20,
        ChessClass: Chess
    });
    const simPeace = new Chess(gPeace.fen());
    const mvPeace = simPeace.move({ from: peacePick.uci.slice(0, 2), to: peacePick.uci.slice(2, 4) });
    assert.ok(mvPeace && !mvPeace.captured, `expected Pacifish to avoid capture, got ${peacePick.uci}`);

    // 7. Trickyfish (tricky): prefers fork over equal quiet move
    const gFork = new Chess('r3k3/8/8/3N4/8/8/8/4K3 w - - 0 10');
    const trickyfish = getPresetBot('trickyfish', Chess);
    const forkPick = chooseBotMove({
        candidates: [{ uci: 'd5f4', cp: 200, mate: null }, { uci: 'd5c7', cp: 180, mate: null }],
        legalMoves: gFork.moves({ verbose: true }),
        fen: gFork.fen(),
        bot: trickyfish,
        ply: 20,
        ChessClass: Chess
    });
    assert.equal(forkPick.uci, 'd5c7');
    assert.equal(forkPick.source, 'special:tricky');

    // 8. Brilliantfish (brilliant): plays sound genuine sacrifice Bxf7+ when available
    const sacFen = 'r1bqk2r/pppp1ppp/2n2n2/2b1p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 4 4';
    const gSac = new Chess(sacFen);
    const brilliantfish = getPresetBot('brilliantfish', Chess);
    const sacPick = chooseBotMove({
        candidates: [{ uci: 'd2d3', cp: 30, mate: null }, { uci: 'c4f7', cp: -40, mate: null }],
        legalMoves: gSac.moves({ verbose: true }),
        fen: sacFen,
        bot: brilliantfish,
        ply: 6,
        ChessClass: Chess
    });
    assert.equal(sacPick.uci, 'c4f7');
    assert.equal(sacPick.source, 'special:brilliant');

    // 9. Gambifish (gambit): avoids Queen trade when sharp attack is close
    const gGambit = new Chess('3qk3/8/8/8/8/8/8/3QK3 w - - 0 12');
    const gambifish = getPresetBot('gambifish', Chess);
    const gamPick = chooseBotMove({
        candidates: [{ uci: 'd1d8', cp: 20, mate: null }, { uci: 'd1h5', cp: 10, mate: null }],
        legalMoves: gGambit.moves({ verbose: true }),
        fen: gGambit.fen(),
        bot: gambifish,
        ply: 12,
        ChessClass: Chess
    });
    assert.equal(gamPick.uci, 'd1h5');
    assert.equal(gamPick.source, 'special:gambit');
});
