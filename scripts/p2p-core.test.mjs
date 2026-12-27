import test from 'node:test';
import assert from 'node:assert/strict';

import {
    OnlineClock,
    ROOM_CODE_LENGTH,
    buildInviteLink,
    buildRoomLink,
    clientIdFromPresenceTopic,
    colorName,
    decodeSignal,
    encodeSignal,
    extractInviteToken,
    formatClock,
    generateRoomCode,
    inviteClientIdFromTopic,
    inviteTopic,
    isValidMoveMessage,
    isValidRoomCode,
    isValidStartMessage,
    normalizeLobbyConfig,
    normalizeRoomCode,
    normalizeWinnerColor,
    parseRoomTopic,
    presenceTopic,
    presenceWildcardTopic,
    resolveGameOutcome,
    roomAnswerTopic,
    roomJoinTopic,
    roomOfferTopic,
    sanitizeChat,
    sanitizeClockConfig,
    sanitizeName
} from '../p2p-core.js';
import {
    buildConnectPacket,
    buildPublishPacket,
    buildSubscribePacket,
    decodeMqttPacket,
    encodeRemainingLength
} from '../p2p-signaling.js';

test('formatClock shows tenths under 20 seconds and rounds safely at zero', () => {
    assert.equal(formatClock(600_000), '10:00');
    assert.equal(formatClock(60_000), '1:00');
    assert.equal(formatClock(19_850), '0:19.9');
    assert.equal(formatClock(19_960), '0:20');
    assert.equal(formatClock(9_410), '0:09.5');
    assert.equal(formatClock(50), '0:00.1');
    assert.equal(formatClock(0), '0:00');
    assert.equal(formatClock(-500), '0:00');
    assert.equal(formatClock(-1), '∞');
    assert.equal(formatClock(Infinity), '∞');
});

test('lobby configuration is normalised for presets, custom and unlimited', () => {
    assert.deepEqual(normalizeLobbyConfig({ timeControl: 'blitz' }), {
        timeControl: 'blitz',
        initialMs: 180_000,
        incrementMs: 0,
        label: 'Blitz · 3 min'
    });
    assert.deepEqual(normalizeLobbyConfig({ timeControl: 'custom', customTime: { minutes: 5, increment: 3 } }), {
        timeControl: 'custom',
        initialMs: 300_000,
        incrementMs: 3_000,
        label: '5 min + 3 s'
    });
    assert.equal(normalizeLobbyConfig({ timeControl: 'custom', customTime: { minutes: 0, increment: 3 } }).initialMs, -1);
    assert.equal(normalizeLobbyConfig({ timeControl: 'unknown' }).initialMs, 600_000);
    assert.deepEqual(normalizeLobbyConfig({ timeControl: '5+3' }), {
        timeControl: '5+3',
        initialMs: 300_000,
        incrementMs: 3_000,
        label: 'Blitz · 5+3'
    });
    assert.equal(normalizeLobbyConfig({ timeControl: '15+10' }).incrementMs, 10_000);
    assert.equal(sanitizeClockConfig({ timeControl: '3+2', initialMs: 180_000, incrementMs: 2_000 }).timeControl, '3+2');
    assert.equal(sanitizeClockConfig({ timeControl: 'custom', initialMs: 5_000, incrementMs: 999_999 }).initialMs, 10_000);
    assert.equal(sanitizeClockConfig({ timeControl: 'custom', initialMs: 5_000, incrementMs: 999_999 }).incrementMs, 60_000);
    assert.equal(sanitizeClockConfig({ timeControl: 'unlimited', initialMs: -1 }).initialMs, -1);
});

test('names, chat and move payloads are sanitised', () => {
    assert.equal(sanitizeName('  <b>Noah</b>\n  '), 'Noah');
    assert.equal(sanitizeName('   ', 'Invité'), 'Invité');
    assert.equal(sanitizeName('a'.repeat(100)).length, 24);
    assert.equal(sanitizeChat('  bonjour\r\nça va ?  '), 'bonjour\nça va ?');
    assert.equal(sanitizeChat('x'.repeat(1000)).length, 400);
    assert.equal(isValidMoveMessage({ ply: 1, from: 'e2', to: 'e4' }), true);
    assert.equal(isValidMoveMessage({ ply: 1, from: 'e2', to: 'e4', promotion: 'q' }), true);
    assert.equal(isValidMoveMessage({ ply: 1, from: 'e2', to: 'e9' }), false);
    assert.equal(isValidMoveMessage({ ply: 1, from: 'e2', to: 'e4', promotion: 'k' }), false);
    assert.equal(isValidStartMessage({ gameId: 'g1', hostColor: 'w', whiteName: 'A', blackName: 'B', clockConfig: {} }), true);
    assert.equal(isValidStartMessage({ gameId: 'g1', hostColor: 'x', whiteName: 'A', blackName: 'B', clockConfig: {} }), false);
});

test('OnlineClock counts down from timestamps and adds increment to the mover', () => {
    const clock = OnlineClock.fromConfig({ timeControl: 'blitz', initialMs: 60_000, incrementMs: 2_000 }, 0);
    assert.deepEqual(clock.remaining(5_000), {
        whiteMs: 55_000,
        blackMs: 60_000,
        turn: 'w',
        running: true,
        unlimited: false
    });

    const applied = clock.applyLocalMove('w', 5_000);
    assert.equal(applied.ok, true);
    assert.equal(applied.clock.whiteMs, 57_000);
    assert.equal(applied.clock.blackMs, 60_000);
    assert.equal(applied.clock.turn, 'b');

    // Black has used 2s, then gets 2s increment.
    const appliedBlack = clock.applyLocalMove('b', 7_000);
    assert.equal(appliedBlack.clock.blackMs, 60_000);
    assert.equal(appliedBlack.clock.whiteMs, 57_000);
    assert.equal(appliedBlack.clock.turn, 'w');
});

test('OnlineClock refuses a move once the mover has flagged', () => {
    const clock = OnlineClock.fromConfig({ timeControl: 'bullet', initialMs: 12_000, incrementMs: 0 }, 0);
    const result = clock.applyLocalMove('w', 12_500);
    assert.equal(result.ok, false);
    assert.equal(result.error, 'flagged');
    assert.equal(result.clock.whiteMs, 0);
});

test('OnlineClock never lets a remote move inflate the peer clock or overwrite ours', () => {
    const clock = OnlineClock.fromConfig({ timeControl: 'standard', initialMs: 60_000, incrementMs: 3_000 }, 0);
    clock.applyLocalMove('w', 4_000); // white 59s, black to move, black 60s
    // 6s later black's clock shows 54s. Black claims 70s and tries to give white 99s.
    const out = clock.applyRemoteMove('b', { whiteMs: 99_000, blackMs: 70_000 }, 10_000);
    assert.equal(out.blackMs, 57_000); // 54s observed + 3s increment, not 70s
    assert.equal(out.whiteMs, 59_000); // our clock is untouched
    assert.equal(out.turn, 'w');
    // White's clock starts running again from the moment the move was applied.
    assert.equal(clock.remaining(12_000).whiteMs, 57_000);
    assert.equal(clock.remaining(12_000).blackMs, 57_000);
});

test('OnlineClock supports a lower claimed time from the peer', () => {
    const clock = OnlineClock.fromConfig({ timeControl: 'blitz', initialMs: 30_000, incrementMs: 0 }, 0);
    clock.applyLocalMove('w', 1_000);
    const out = clock.applyRemoteMove('b', { blackMs: 12_345, whiteMs: 0 }, 2_000);
    assert.equal(out.blackMs, 12_345);
    assert.equal(out.whiteMs, 29_000);
});

test('OnlineClock unlimited mode never flags', () => {
    const clock = OnlineClock.fromConfig({ timeControl: 'unlimited', initialMs: -1 }, 0);
    clock.applyLocalMove('w', 86_400_000);
    const out = clock.remaining(999_999_999);
    assert.equal(out.unlimited, true);
    assert.equal(out.turn, 'b');
});

test('signal codec round-trips unicode SDP payloads and invite links', async () => {
    const signal = { v: 1, t: 'offer', sdp: 'v=0\r\na=ice-ufrag:éà\r\n' + 'x'.repeat(5000) };
    const token = await encodeSignal(signal);
    assert.match(token, /^dfwc1\.z?\.[A-Za-z0-9_-]+$/);
    const decoded = await decodeSignal(token);
    assert.deepEqual(decoded, signal);

    const link = buildInviteLink('https://dfws.example/chess/#old', token);
    assert.equal(extractInviteToken(link), token);
    assert.equal(extractInviteToken(token), token);
});

test('signal decoder rejects foreign, truncated and oversized payloads', async () => {
    await assert.rejects(() => decodeSignal('hello'), /reconnu/);
    await assert.rejects(() => decodeSignal('dfwc1.z.'), /incomplet/);
    await assert.rejects(() => decodeSignal('dfwc1..abc$'), /incomplet/);
    await assert.rejects(() => decodeSignal('dfwc1.z.AAAA'), /./);
    const bad = await encodeSignal({ v: 1, t: 'offer' });
    await assert.rejects(() => decodeSignal(bad), /invalide/);
});

test('room codes are 6 uppercase letters/digits and normalised from user input', () => {
    assert.equal(ROOM_CODE_LENGTH, 6);
    assert.equal(normalizeRoomCode(' ab-c12 3! '), 'ABC123');
    assert.equal(normalizeRoomCode('abcdefgh'), 'ABCDEF');
    assert.equal(isValidRoomCode('ABC123'), true);
    assert.equal(isValidRoomCode('ABC12'), false);
    assert.equal(isValidRoomCode('abc123'), false);
    assert.equal(isValidRoomCode('ABC12!'), false);

    // Deterministic random draws: always mixes letters and digits.
    const seq = [0, 0.2, 0.4, 0.6, 0.8, 0.99];
    let i = 0;
    const code = generateRoomCode(() => seq[i++ % seq.length]);
    assert.match(code, /^[A-Z0-9]{6}$/);
    assert.match(code, /[A-Z]/);
    assert.match(code, /[0-9]/);
    for (let n = 0; n < 50; n++) {
        const c = generateRoomCode();
        assert.equal(c.length, 6);
        assert.ok(isValidRoomCode(c));
        assert.match(c, /[A-Z]/);
        assert.match(c, /[0-9]/);
    }
});

test('signalling topics round-trip presence, invites and rooms', () => {
    assert.equal(presenceTopic('client-1'), 'dfwchess/v1/presence/client-1');
    assert.equal(presenceWildcardTopic(), 'dfwchess/v1/presence/+');
    assert.equal(clientIdFromPresenceTopic('dfwchess/v1/presence/client-1'), 'client-1');
    assert.equal(clientIdFromPresenceTopic('dfwchess/v1/presence/a/b'), '');
    assert.equal(clientIdFromPresenceTopic('dfwchess/v1/invite/client-1'), '');

    assert.equal(inviteTopic('client-2'), 'dfwchess/v1/invite/client-2');
    assert.equal(inviteClientIdFromTopic('dfwchess/v1/invite/client-2'), 'client-2');
    assert.equal(inviteClientIdFromTopic('dfwchess/v1/invite/'), '');

    assert.equal(roomOfferTopic('ab-c123'), 'dfwchess/v1/room/ABC123/offer');
    assert.equal(roomAnswerTopic('ABC123'), 'dfwchess/v1/room/ABC123/answer');
    assert.equal(roomJoinTopic('ABC123'), 'dfwchess/v1/room/ABC123/join');
    assert.deepEqual(parseRoomTopic('dfwchess/v1/room/ABC123/offer'), { code: 'ABC123', kind: 'offer' });
    assert.deepEqual(parseRoomTopic('dfwchess/v1/room/ABC123/join'), { code: 'ABC123', kind: 'join' });
    assert.equal(parseRoomTopic('dfwchess/v1/room/abc123/offer'), null);
    assert.equal(parseRoomTopic('dfwchess/v1/room/ABC123/other'), null);

    assert.equal(buildRoomLink('https://example.test/chess/index.html#old', 'abc123'), 'https://example.test/chess/index.html#p2p=ABC123');
});

test('MQTT packets encode and decode properly', () => {
    assert.deepEqual(Array.from(encodeRemainingLength(0)), [0]);
    assert.deepEqual(Array.from(encodeRemainingLength(127)), [127]);
    assert.deepEqual(Array.from(encodeRemainingLength(128)), [0x80, 0x01]);
    assert.deepEqual(Array.from(encodeRemainingLength(16383)), [0xff, 0x7f]);

    const connect = buildConnectPacket({
        clientId: 'client-1',
        keepAlive: 30,
        willTopic: 'dfwchess/v1/presence/client-1',
        willPayload: ''
    });
    assert.equal(connect[0] >> 4, 1);
    const decodedConnect = decodeMqttPacket(connect);
    assert.ok(decodedConnect);
    assert.equal(decodedConnect.nextOffset, connect.length);

    const publish = buildPublishPacket('dfwchess/v1/room/ABC123/offer', JSON.stringify({ v: 1, type: 'offer' }), { retain: true });
    assert.equal(publish[0] & 0x0f, 0x01);
    const decoded = decodeMqttPacket(publish);
    assert.equal(decoded.packet.type, 3);
    assert.equal(decoded.packet.topic, 'dfwchess/v1/room/ABC123/offer');
    assert.equal(decoded.packet.retain, true);
    assert.deepEqual(JSON.parse(decoded.packet.payload), { v: 1, type: 'offer' });

    // Partial packet is not decoded; concatenated packets decode in sequence.
    const subscribe = buildSubscribePacket(7, ['dfwchess/v1/presence/+']);
    assert.equal(decodeMqttPacket(publish.subarray(0, 4)), null);
    const stream = new Uint8Array(publish.length + subscribe.length);
    stream.set(publish, 0);
    stream.set(subscribe, publish.length);
    const first = decodeMqttPacket(stream, 0);
    const second = decodeMqttPacket(stream, first.nextOffset);
    assert.equal(second.packet.type, 8);
    assert.equal(second.packet.packetId, 7);
    assert.equal(second.nextOffset, stream.length);
});

test('normalizeWinnerColor and colorName accept both short and long color names', () => {
    assert.equal(normalizeWinnerColor('w'), 'w');
    assert.equal(normalizeWinnerColor('white'), 'w');
    assert.equal(normalizeWinnerColor('WHITE'), 'w');
    assert.equal(normalizeWinnerColor('b'), 'b');
    assert.equal(normalizeWinnerColor('black'), 'b');
    assert.equal(normalizeWinnerColor('Black'), 'b');
    assert.equal(normalizeWinnerColor('draw'), 'draw');
    assert.equal(normalizeWinnerColor('1/2-1/2'), 'draw');
    assert.equal(normalizeWinnerColor('invalid'), null);

    assert.equal(colorName('w'), 'Blancs');
    assert.equal(colorName('white'), 'Blancs');
    assert.equal(colorName('b'), 'Noirs');
    assert.equal(colorName('black'), 'Noirs');
});

test('resolveGameOutcome fixes win shown as defeat across AI, P2P, and local modes', () => {
    // AI mode: human plays white (aiColor=black), white checkmates -> Victoire !
    const aiWin = resolveGameOutcome({
        winner: 'white',
        reason: 'Échec et mat',
        mode: 'ai',
        aiColor: 'black'
    });
    assert.equal(aiWin.winner, 'w');
    assert.equal(aiWin.localColor, 'w');
    assert.equal(aiWin.outcome, 'win');
    assert.equal(aiWin.title, 'Victoire !');
    assert.equal(aiWin.statusText, 'Blancs gagnent (Échec et mat)');
    assert.equal(aiWin.sound, 'win');

    // AI mode: human plays white, black wins -> Défaite
    const aiLoss = resolveGameOutcome({
        winner: 'black',
        reason: 'Échec et mat',
        mode: 'ai',
        aiColor: 'black'
    });
    assert.equal(aiLoss.outcome, 'lose');
    assert.equal(aiLoss.title, 'Défaite');
    assert.equal(aiLoss.sound, 'lose');

    // AI mode: human plays black (aiColor=white), black wins -> Victoire !
    const aiBlackWin = resolveGameOutcome({
        winner: 'black',
        reason: 'Temps épuisé',
        mode: 'ai',
        aiColor: 'white'
    });
    assert.equal(aiBlackWin.outcome, 'win');
    assert.equal(aiBlackWin.title, 'Victoire !');
    assert.equal(aiBlackWin.sound, 'win');

    // AI mode: draw -> Partie nulle
    const aiDraw = resolveGameOutcome({
        winner: 'draw',
        reason: 'Pat',
        mode: 'ai',
        aiColor: 'black'
    });
    assert.equal(aiDraw.outcome, 'draw');
    assert.equal(aiDraw.title, 'Partie nulle');
    assert.equal(aiDraw.sound, 'draw');

    // P2P mode: supports both 'white'/'black' and 'w'/'b'
    const p2pShortWin = resolveGameOutcome({
        winner: 'b',
        reason: 'Abandon',
        isOnline: true,
        p2pLocalColor: 'b'
    });
    assert.equal(p2pShortWin.outcome, 'win');
    assert.equal(p2pShortWin.wireWinner, 'black');
    assert.equal(p2pShortWin.title, 'Victoire !');

    const p2pLongLoss = resolveGameOutcome({
        winner: 'white',
        reason: 'Échec et mat',
        isOnline: true,
        p2pLocalColor: 'b'
    });
    assert.equal(p2pLongLoss.outcome, 'lose');
    assert.equal(p2pLongLoss.title, 'Défaite');

    // Local human mode: neutral winner label
    const humanWhite = resolveGameOutcome({
        winner: 'white',
        reason: 'Échec et mat',
        mode: 'human'
    });
    assert.equal(humanWhite.outcome, 'neutral');
    assert.equal(humanWhite.title, 'Les Blancs gagnent !');
});
