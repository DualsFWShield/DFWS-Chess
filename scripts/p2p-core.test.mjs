import test from 'node:test';
import assert from 'node:assert/strict';

import {
    OnlineClock,
    buildInviteLink,
    decodeSignal,
    encodeSignal,
    extractInviteToken,
    formatClock,
    isValidMoveMessage,
    isValidStartMessage,
    normalizeLobbyConfig,
    sanitizeChat,
    sanitizeClockConfig,
    sanitizeName
} from '../p2p-core.js';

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
