/**
 * DFWChess — P2P core helpers (no DOM, no WebRTC).
 *
 * Shared by the browser connection layer and the Node test-suite:
 * signalling codec, lobby configuration, chat/name sanitising and the
 * online clock. Keeping these pure makes the online rules testable.
 */

export const P2P_PROTOCOL_VERSION = 1;
export const SIGNAL_PREFIX = 'dfwc1.';
export const MAX_NAME_LENGTH = 24;
export const MAX_CHAT_LENGTH = 400;

export const ICE_SERVERS = Object.freeze([
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
    { urls: 'stun:stun.cloudflare.com:3478' }
]);

const TIME_PRESETS = Object.freeze({
    bullet: { initialMs: 60_000, incrementMs: 0, label: 'Bullet · 1 min' },
    '1+1': { initialMs: 60_000, incrementMs: 1_000, label: 'Bullet · 1+1' },
    '2+1': { initialMs: 120_000, incrementMs: 1_000, label: 'Bullet · 2+1' },
    blitz: { initialMs: 180_000, incrementMs: 0, label: 'Blitz · 3 min' },
    '3+2': { initialMs: 180_000, incrementMs: 2_000, label: 'Blitz · 3+2' },
    '5+3': { initialMs: 300_000, incrementMs: 3_000, label: 'Blitz · 5+3' },
    standard: { initialMs: 600_000, incrementMs: 0, label: 'Rapide · 10 min' },
    '10+5': { initialMs: 600_000, incrementMs: 5_000, label: 'Rapide · 10+5' },
    '15+10': { initialMs: 900_000, incrementMs: 10_000, label: 'Rapide · 15+10' },
    unlimited: { initialMs: -1, incrementMs: 0, label: 'Illimité' }
});

export function clampNumber(value, min, max, fallback = 0) {
    const n = Number(value);
    if (!Number.isFinite(n)) return fallback;
    return Math.min(max, Math.max(min, n));
}

export function normalizeWinnerColor(value) {
    if (value === null || value === undefined) return null;
    const raw = String(value).trim().toLowerCase();
    if (raw === 'w' || raw === 'white') return 'w';
    if (raw === 'b' || raw === 'black') return 'b';
    if (raw === 'draw' || raw === '1/2-1/2') return 'draw';
    return null;
}

export function otherColor(color) {
    return normalizeWinnerColor(color) === 'w' ? 'b' : 'w';
}

export function colorName(color) {
    const norm = normalizeWinnerColor(color);
    return norm === 'w' ? 'Blancs' : 'Noirs';
}

export function resolveGameOutcome({
    winner,
    reason = '',
    mode = 'ai',
    aiColor = 'black',
    isOnline = false,
    p2pLocalColor = null
} = {}) {
    const normWinner = normalizeWinnerColor(winner) || 'draw';
    const wireWinner = normWinner === 'w' ? 'white' : (normWinner === 'b' ? 'black' : 'draw');
    let localColor = null;
    if (isOnline) {
        const onlineLocal = normalizeWinnerColor(p2pLocalColor);
        localColor = (onlineLocal === 'w' || onlineLocal === 'b') ? onlineLocal : null;
    } else if (mode === 'ai') {
        const botColor = normalizeWinnerColor(aiColor);
        localColor = botColor === 'w' ? 'b' : 'w';
    }

    let outcome;
    let title;
    let sound;
    if (normWinner === 'draw') {
        outcome = 'draw';
        title = 'Partie nulle';
        sound = 'draw';
    } else if (localColor) {
        outcome = normWinner === localColor ? 'win' : 'lose';
        title = outcome === 'win' ? 'Victoire !' : 'Défaite';
        sound = outcome === 'win' ? 'win' : 'lose';
    } else {
        outcome = 'neutral';
        title = (normWinner === 'w' ? 'Les Blancs' : 'Les Noirs') + ' gagnent !';
        sound = 'win';
    }

    const statusText = normWinner === 'draw'
        ? `Partie nulle (${reason})`
        : `${colorName(normWinner)} gagnent (${reason})`;

    return {
        winner: normWinner,
        wireWinner,
        localColor,
        outcome,
        title,
        statusText,
        sound
    };
}

export function sanitizeName(name, fallback = 'Joueur') {
    const clean = String(name ?? '')
        .replace(/<[^>]*>/g, '')
        .replace(/[\u0000-\u001f\u007f<>]/g, '')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, MAX_NAME_LENGTH);
    return clean || fallback;
}

export function sanitizeChat(text) {
    return String(text ?? '')
        .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '')
        .replace(/\r\n?/g, '\n')
        .trim()
        .slice(0, MAX_CHAT_LENGTH);
}

/**
 * Converts the lobby's time-control selector into a serialisable P2P clock
 * configuration. `initialMs === -1` represents an untimed game.
 */
export function normalizeLobbyConfig({ timeControl = 'standard', customTime = {} } = {}) {
    if (timeControl === 'custom') {
        const minutes = clampNumber(customTime.minutes, 0, 180, 10);
        const increment = clampNumber(customTime.increment, 0, 60, 0);
        const initialMs = Math.round(minutes * 60_000);
        const incrementMs = Math.round(increment * 1000);
        let label;
        if (initialMs <= 0) label = 'Illimité';
        else label = `${minutes} min${increment > 0 ? ` + ${increment} s` : ''}`;
        return {
            timeControl: initialMs > 0 ? 'custom' : 'unlimited',
            initialMs: initialMs > 0 ? initialMs : -1,
            incrementMs: initialMs > 0 ? incrementMs : 0,
            label
        };
    }

    const preset = TIME_PRESETS[timeControl] || TIME_PRESETS.standard;
    return { timeControl: Object.hasOwn(TIME_PRESETS, timeControl) ? timeControl : 'standard', ...preset };
}

export function sanitizeClockConfig(config = {}) {
    if (!isPlainObject(config)) config = {};
    const initialMs = Number(config.initialMs);
    const unlimited = initialMs === -1 || config.timeControl === 'unlimited';
    if (unlimited) {
        return {
            timeControl: 'unlimited',
            initialMs: -1,
            incrementMs: 0,
            label: typeof config.label === 'string' ? config.label.slice(0, 40) : 'Illimité'
        };
    }
    const safeInitial = clampNumber(initialMs, 10_000, 180 * 60_000, 600_000);
    const safeIncrement = clampNumber(config.incrementMs, 0, 60_000, 0);
    return {
        timeControl: Object.hasOwn(TIME_PRESETS, config.timeControl) || config.timeControl === 'custom' ? config.timeControl : 'custom',
        initialMs: Math.round(safeInitial),
        incrementMs: Math.round(safeIncrement),
        label: typeof config.label === 'string' ? config.label.slice(0, 40) : 'Partie en ligne'
    };
}

/**
 * Formats a clock value in milliseconds. Under 20 seconds the tenths are
 * shown, like on chess.com, so flag falls are readable.
 */
export function formatClock(ms, { tenths = true } = {}) {
    if (ms === Infinity || ms === -1 || ms === null || ms === undefined) return '∞';
    const safe = Math.max(0, Number(ms) || 0);
    if (safe === 0) return '0:00';

    const totalTenths = Math.ceil(safe / 100);
    const showTenths = tenths && totalTenths < 200;
    if (showTenths) {
        const minutes = Math.floor(totalTenths / 600);
        const secondsTenths = totalTenths - minutes * 600;
        const seconds = Math.floor(secondsTenths / 10);
        const tenth = secondsTenths % 10;
        return `${minutes}:${String(seconds).padStart(2, '0')}.${tenth}`;
    }

    const totalSeconds = Math.ceil(safe / 1000);
    const minutes = Math.floor(totalSeconds / 60);
    const seconds = totalSeconds % 60;
    return `${minutes}:${String(seconds).padStart(2, '0')}`;
}

/**
 * Deterministic, timestamp-based clock. Unlike the offline one-second
 * countdown, it stays accurate when a tab is throttled and can be reconciled
 * after a remote move.
 */
export class OnlineClock {
    constructor({
        whiteMs = 600_000,
        blackMs = whiteMs,
        incrementMs = 0,
        turn = 'w',
        running = false,
        unlimited = false,
        now = Date.now()
    } = {}) {
        this.unlimited = Boolean(unlimited);
        this.whiteMs = this.unlimited ? 0 : Math.max(0, Number(whiteMs) || 0);
        this.blackMs = this.unlimited ? 0 : Math.max(0, Number(blackMs) || 0);
        this.incrementMs = this.unlimited ? 0 : Math.max(0, Number(incrementMs) || 0);
        this.turn = turn === 'b' ? 'b' : 'w';
        this.running = Boolean(running);
        this.lastTick = now;
    }

    static fromConfig(config, now = Date.now()) {
        const cfg = sanitizeClockConfig(config);
        if (cfg.initialMs === -1) {
            return new OnlineClock({ unlimited: true, turn: 'w', running: true, now });
        }
        return new OnlineClock({
            whiteMs: cfg.initialMs,
            blackMs: cfg.initialMs,
            incrementMs: cfg.incrementMs,
            turn: 'w',
            running: true,
            now
        });
    }

    _key(color) {
        return color === 'w' ? 'whiteMs' : 'blackMs';
    }

    /** Materialises elapsed time into the fields, without side effects on turn. */
    _tick(now) {
        if (this.unlimited || !this.running) {
            this.lastTick = now;
            return;
        }
        const elapsed = Math.max(0, now - this.lastTick);
        const key = this._key(this.turn);
        this[key] = Math.max(0, this[key] - elapsed);
        this.lastTick = now;
    }

    /** Returns the values as of `now` without mutating the clock. */
    remaining(now = Date.now()) {
        if (this.unlimited) {
            return { whiteMs: 0, blackMs: 0, turn: this.turn, running: this.running, unlimited: true };
        }
        const out = {
            whiteMs: this.whiteMs,
            blackMs: this.blackMs,
            turn: this.turn,
            running: this.running,
            unlimited: false
        };
        if (this.running) {
            const elapsed = Math.max(0, now - this.lastTick);
            const key = this._key(this.turn);
            out[key] = Math.max(0, out[key] - elapsed);
        }
        return out;
    }

    snapshot(now = Date.now()) {
        return this.remaining(now);
    }

    /** Applies a local move: deducts elapsed time, adds increment, flips turn. */
    applyLocalMove(mover, now = Date.now()) {
        if (this.turn !== mover) {
            return { ok: false, error: 'not_your_turn', clock: this.remaining(now) };
        }
        const before = this.remaining(now);
        if (!this.unlimited && before[this._key(mover)] <= 0) {
            return { ok: false, error: 'flagged', clock: before };
        }
        this._tick(now);
        if (!this.unlimited) {
            const key = this._key(mover);
            this[key] += this.incrementMs;
        }
        this.turn = otherColor(mover);
        this.running = true;
        this.lastTick = now;
        return { ok: true, clock: this.remaining(now) };
    }

    /**
     * Applies an opponent move from the network.
     *
     * The mover's claimed remaining time is trusted only up to what this side
     * observed (+ increment): a peer cannot inflate its own clock. The local
     * player's clock is never overwritten by the remote payload.
     */
    applyRemoteMove(mover, remoteClock = {}, now = Date.now()) {
        const before = this.remaining(now);
        const localColor = otherColor(mover);
        if (!this.unlimited) {
            const moverKey = this._key(mover);
            const localKey = this._key(localColor);
            const claimed = Number(remoteClock[moverKey]);
            const cap = before[moverKey] + this.incrementMs;
            this[moverKey] = Number.isFinite(claimed)
                ? Math.min(Math.max(0, claimed), cap)
                : cap;
            this[localKey] = before[localKey];
        }
        this.turn = otherColor(mover);
        this.running = true;
        this.lastTick = now;
        return this.remaining(now);
    }

    /** Overwrites the clock from an authoritative state snapshot. */
    sync(state = {}, now = Date.now()) {
        this.turn = state.turn === 'b' ? 'b' : 'w';
        if (!this.unlimited) {
            this.whiteMs = clampNumber(state.whiteMs, 0, 24 * 60 * 60_000, this.whiteMs);
            this.blackMs = clampNumber(state.blackMs, 0, 24 * 60 * 60_000, this.blackMs);
        }
        this.running = Boolean(state.running ?? true);
        this.lastTick = now;
    }

    stop(now = Date.now()) {
        this._tick(now);
        this.running = false;
    }
}

// ---------------------------------------------------------------------------
// Signalling codec (invite link / answer code)
// ---------------------------------------------------------------------------

function bytesToBase64Url(bytes) {
    let binary = '';
    const chunk = 0x8000;
    for (let i = 0; i < bytes.length; i += chunk) {
        binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
    }
    return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function base64UrlToBytes(text) {
    const normalized = String(text).replace(/-/g, '+').replace(/_/g, '/');
    const padded = normalized + '='.repeat((4 - (normalized.length % 4)) % 4);
    const binary = atob(padded);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    return bytes;
}

async function pipeBytes(bytes, transform) {
    const stream = new Blob([bytes]).stream().pipeThrough(transform);
    return new Uint8Array(await new Response(stream).arrayBuffer());
}

/**
 * Encodes a signal object into a compact URL-safe string. Uses raw-deflate
 * when the browser supports CompressionStream (all current Chromium/Firefox/
 * Safari releases), with a plain base64url fallback.
 */
export async function encodeSignal(signal) {
    const bytes = new TextEncoder().encode(JSON.stringify(signal));
    if (typeof CompressionStream === 'function') {
        try {
            const compressed = await pipeBytes(bytes, new CompressionStream('deflate-raw'));
            return `${SIGNAL_PREFIX}z.${bytesToBase64Url(compressed)}`;
        } catch (_) {
            // fall through to uncompressed
        }
    }
    return `${SIGNAL_PREFIX}.${bytesToBase64Url(bytes)}`;
}

export async function decodeSignal(code) {
    const token = String(code ?? '').trim();
    if (!token.startsWith(SIGNAL_PREFIX)) {
        throw new Error('Ce code d’invitation n’est pas reconnu.');
    }
    let rest = token.slice(SIGNAL_PREFIX.length);
    let compressed = false;
    if (rest.startsWith('z.')) {
        compressed = true;
        rest = rest.slice(2);
    } else if (rest.startsWith('.')) {
        rest = rest.slice(1);
    } else {
        throw new Error('Ce code d’invitation est incomplet.');
    }
    if (!rest || !/^[A-Za-z0-9_-]+$/.test(rest)) {
        throw new Error('Ce code d’invitation est incomplet ou a été tronqué.');
    }

    let bytes = base64UrlToBytes(rest);
    if (compressed) {
        if (typeof DecompressionStream !== 'function') {
            throw new Error('Ce navigateur ne peut pas lire ce lien compressé. Demandez un code non compressé.');
        }
        bytes = await pipeBytes(bytes, new DecompressionStream('deflate-raw'));
    }
    const signal = JSON.parse(new TextDecoder().decode(bytes));
    if (!signal || typeof signal !== 'object' || typeof signal.t !== 'string' || typeof signal.sdp !== 'string') {
        throw new Error('Ce code d’invitation est invalide.');
    }
    if (signal.sdp.length > 120_000) {
        throw new Error('Ce code d’invitation est trop volumineux.');
    }
    return signal;
}

/** Extracts the invite token from a full link, hash link, or raw code. */
export function extractInviteToken(input) {
    const raw = String(input ?? '').trim();
    if (!raw) return '';
    const marker = raw.indexOf('#p2p=');
    if (marker !== -1) {
        let token = raw.slice(marker + 5);
        const amp = token.indexOf('&');
        if (amp !== -1) token = token.slice(0, amp);
        try {
            token = decodeURIComponent(token);
        } catch (_) { /* keep raw */ }
        return token.trim();
    }
    return raw.replace(/\s+/g, '');
}

export function buildInviteLink(baseUrl, token) {
    const base = String(baseUrl || '').split('#')[0];
    return `${base}#p2p=${token}`;
}

// ---------------------------------------------------------------------------
// Online rooms: 6-character codes + MQTT topic helpers
// ---------------------------------------------------------------------------

export const ROOM_CODE_LENGTH = 6;
// No ambiguous characters (0/O, 1/I) so codes are easy to read out loud.
export const ROOM_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export const MQTT_TOPIC_PREFIX = 'dfwchess/v1';

/** Uppercases, strips anything non-alphanumeric and truncates to 6 chars. */
export function normalizeRoomCode(input) {
    return String(input ?? '')
        .toUpperCase()
        .replace(/[^A-Z0-9]/g, '')
        .slice(0, ROOM_CODE_LENGTH);
}

export function isValidRoomCode(code) {
    return /^[A-Z0-9]{6}$/.test(String(code ?? ''));
}

/** Generates a 6-character code mixing uppercase letters and digits. */
export function generateRoomCode(random = Math.random) {
    const alphabet = ROOM_CODE_ALPHABET;
    for (let attempt = 0; attempt < 32; attempt++) {
        let code = '';
        for (let i = 0; i < ROOM_CODE_LENGTH; i++) {
            const raw = Number(random());
            const r = Number.isFinite(raw) ? Math.min(0.999999, Math.max(0, raw)) : 0;
            code += alphabet[Math.floor(r * alphabet.length)];
        }
        if (/[A-Z]/.test(code) && /[0-9]/.test(code)) return code;
    }
    return 'DFW5CH';
}

export function sanitizeClientId(id) {
    return String(id ?? '').replace(/[^A-Za-z0-9_-]/g, '').slice(0, 40);
}

export function presenceTopic(clientId) {
    return `${MQTT_TOPIC_PREFIX}/presence/${sanitizeClientId(clientId)}`;
}

export function presenceWildcardTopic() {
    return `${MQTT_TOPIC_PREFIX}/presence/+`;
}

export function inviteTopic(clientId) {
    return `${MQTT_TOPIC_PREFIX}/invite/${sanitizeClientId(clientId)}`;
}

/** Pulse topic (single-level wildcard) for the retained room offer. */
export function roomOfferTopic(code) {
    return `${MQTT_TOPIC_PREFIX}/room/${normalizeRoomCode(code)}/offer`;
}

/** Guest answer topic for a room. */
export function roomAnswerTopic(code) {
    return `${MQTT_TOPIC_PREFIX}/room/${normalizeRoomCode(code)}/answer`;
}

/** Guest join-request topic (host re-publishes its offer on arrival). */
export function roomJoinTopic(code) {
    return `${MQTT_TOPIC_PREFIX}/room/${normalizeRoomCode(code)}/join`;
}

/** Parses a room topic into { code, kind: 'offer' | 'answer' | 'join' } or null. */
export function parseRoomTopic(topic) {
    const match = /^dfwchess\/v1\/room\/([A-Z0-9]{6})\/(offer|answer|join)$/.exec(String(topic ?? ''));
    return match ? { code: match[1], kind: match[2] } : null;
}

export function clientIdFromPresenceTopic(topic) {
    const prefix = `${MQTT_TOPIC_PREFIX}/presence/`;
    const text = String(topic ?? '');
    if (!text.startsWith(prefix)) return '';
    const rest = text.slice(prefix.length);
    if (!rest || rest.includes('/')) return '';
    return sanitizeClientId(rest);
}

/** Extracts the client id from an invite topic, or '' for any other topic. */
export function inviteClientIdFromTopic(topic) {
    const prefix = `${MQTT_TOPIC_PREFIX}/invite/`;
    const text = String(topic ?? '');
    if (!text.startsWith(prefix)) return '';
    const rest = text.slice(prefix.length);
    if (!rest || rest.includes('/')) return '';
    return sanitizeClientId(rest);
}

/** Shareable link for a 6-character room code (parsed as a room code by the app). */
export function buildRoomLink(baseUrl, code) {
    const base = String(baseUrl || '').split('#')[0];
    return `${base}#p2p=${normalizeRoomCode(code)}`;
}

// ---------------------------------------------------------------------------
// Message validation
// ---------------------------------------------------------------------------

export function isPlainObject(value) {
    return value !== null && typeof value === 'object' && !Array.isArray(value);
}

export function isValidPeerMessage(msg) {
    return isPlainObject(msg) &&
        typeof msg.type === 'string' &&
        msg.type.length > 0 &&
        msg.type.length <= 32;
}

export function isValidMoveMessage(msg) {
    return isPlainObject(msg) &&
        Number.isInteger(msg.ply) && msg.ply >= 1 &&
        typeof msg.from === 'string' && /^[a-h][1-8]$/.test(msg.from) &&
        typeof msg.to === 'string' && /^[a-h][1-8]$/.test(msg.to) &&
        (msg.promotion === undefined || msg.promotion === null || /^[qrbn]$/.test(msg.promotion));
}

export function isValidStartMessage(msg) {
    return isPlainObject(msg) &&
        typeof msg.gameId === 'string' && msg.gameId.length > 0 && msg.gameId.length <= 64 &&
        (msg.hostColor === 'w' || msg.hostColor === 'b') &&
        typeof msg.whiteName === 'string' && typeof msg.blackName === 'string' &&
        isPlainObject(msg.clockConfig);
}
