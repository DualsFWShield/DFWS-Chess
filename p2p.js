/**
 * DFWChess — browser WebRTC transport for serverless peer-to-peer games.
 *
 * The connection is a single ordered, reliable RTCDataChannel. Signalling is
 * done by the players themselves: the host shares an invite link/code, the
 * guest sends back an answer code. Once open, every move, clock update, chat
 * message and rematch request travels directly between the two browsers.
 */

import {
    ICE_SERVERS,
    P2P_PROTOCOL_VERSION,
    decodeSignal,
    encodeSignal,
    isPlainObject,
    isValidPeerMessage
} from './p2p-core.js';

const MAX_MESSAGE_BYTES = 32_768;

export class P2PConnection extends EventTarget {
    constructor({
        iceServers = ICE_SERVERS,
        iceTimeoutMs = 4500,
        pingIntervalMs = 2000,
        connectTimeoutMs = 15_000
    } = {}) {
        super();
        this.iceServers = iceServers;
        this.iceTimeoutMs = iceTimeoutMs;
        this.pingIntervalMs = pingIntervalMs;
        this.connectTimeoutMs = connectTimeoutMs;

        this.pc = null;
        this.channel = null;
        this.role = null; // 'host' | 'guest'
        this.state = 'idle';
        this.latency = null;
        this._pingTimer = null;
        this._closedByUser = false;
    }

    static isSupported() {
        return typeof RTCPeerConnection !== 'undefined';
    }

    get isOpen() {
        return this.channel?.readyState === 'open';
    }

    _emit(type, detail = {}) {
        this.dispatchEvent(new CustomEvent(type, { detail }));
    }

    _setState(state, extra = {}) {
        if (this.state === state) return;
        this.state = state;
        this._emit('state', { state, ...extra });
    }

    _createPeer() {
        if (!P2PConnection.isSupported()) {
            throw new Error('WebRTC n’est pas disponible dans ce navigateur.');
        }
        this._cleanupPeer();

        const pc = new RTCPeerConnection({
            iceServers: this.iceServers,
            bundlePolicy: 'max-bundle'
        });
        this.pc = pc;

        pc.addEventListener('connectionstatechange', () => {
            if (this.pc !== pc) return;
            const connectionState = pc.connectionState;
            if (connectionState === 'connected') {
                if (this.isOpen) this._setState('connected');
            } else if (connectionState === 'failed') {
                this._stopPing();
                this._setState('failed');
            } else if (connectionState === 'disconnected') {
                if (this.state === 'connected') this._setState('disconnected');
            } else if (connectionState === 'closed') {
                this._stopPing();
                if (!this._closedByUser) this._setState('closed');
            }
        });

        pc.addEventListener('iceconnectionstatechange', () => {
            if (this.pc !== pc) return;
            if (pc.iceConnectionState === 'failed' && this.state !== 'connected') {
                this._setState('failed');
            } else if (pc.iceConnectionState === 'disconnected' && this.state === 'connected') {
                this._setState('disconnected');
            }
        });

        return pc;
    }

    _bindChannel(channel) {
        this.channel = channel;
        channel.onopen = () => {
            if (this.channel !== channel) return;
            this._closedByUser = false;
            this._setState('connected');
            this._startPing();
            this._emit('open');
        };
        channel.onclose = () => {
            if (this.channel !== channel) return;
            this._stopPing();
            if (!this._closedByUser && this.state !== 'failed' && this.state !== 'closed') {
                this._setState('disconnected');
            }
            this._emit('close');
        };
        channel.onerror = () => {
            this._emit('error', { message: 'Le canal direct a rencontré une erreur.' });
        };
        channel.onmessage = (event) => this._handleRawMessage(event.data);
    }

    _handleRawMessage(raw) {
        if (typeof raw !== 'string' || raw.length > MAX_MESSAGE_BYTES) return;
        let msg;
        try {
            msg = JSON.parse(raw);
        } catch (_) {
            return;
        }
        if (!isValidPeerMessage(msg)) return;

        // Transport-level messages never reach the game layer.
        if (msg.type === 'ping') {
            this.send('pong', { ts: msg.ts, v: P2P_PROTOCOL_VERSION });
            return;
        }
        if (msg.type === 'pong') {
            const rtt = Date.now() - Number(msg.ts);
            if (Number.isFinite(rtt) && rtt >= 0 && rtt < 10_000) {
                this.latency = Math.round(rtt);
                this._emit('latency', { latency: this.latency });
            }
            return;
        }
        this._emit('message', msg);
    }

    _startPing() {
        this._stopPing();
        const ping = () => {
            if (this.isOpen) this.send('ping', { ts: Date.now(), v: P2P_PROTOCOL_VERSION });
        };
        ping();
        this._pingTimer = setInterval(ping, this.pingIntervalMs);
    }

    _stopPing() {
        if (this._pingTimer) {
            clearInterval(this._pingTimer);
            this._pingTimer = null;
        }
    }

    _waitForIceGathering(pc) {
        if (pc.iceGatheringState === 'complete') return Promise.resolve();
        return new Promise((resolve) => {
            let settled = false;
            const finish = () => {
                if (settled) return;
                settled = true;
                clearTimeout(timer);
                pc.removeEventListener('icegatheringstatechange', onStateChange);
                pc.removeEventListener('icecandidate', onCandidate);
                resolve();
            };
            const onStateChange = () => {
                if (pc.iceGatheringState === 'complete') finish();
            };
            const onCandidate = (event) => {
                if (!event.candidate) finish();
            };
            const timer = setTimeout(finish, this.iceTimeoutMs);
            pc.addEventListener('icegatheringstatechange', onStateChange);
            pc.addEventListener('icecandidate', onCandidate);
        });
    }

    /**
     * Host side: creates the offer and returns a compact invite code.
     */
    async createOffer() {
        this._closedByUser = false;
        this.role = 'host';
        const pc = this._createPeer();
        this._setState('creating-offer');

        const channel = pc.createDataChannel('dfwchess', { ordered: true });
        this._bindChannel(channel);

        try {
            const offer = await pc.createOffer();
            await pc.setLocalDescription(offer);
            await this._waitForIceGathering(pc);
            const token = await encodeSignal({
                v: P2P_PROTOCOL_VERSION,
                t: 'offer',
                sdp: pc.localDescription.sdp
            });
            if (this.pc === pc) this._setState('awaiting-answer');
            return token;
        } catch (err) {
            this._setState('failed');
            throw this._friendlyError(err, 'Impossible de créer l’invitation.');
        }
    }

    /**
     * Guest side: accepts the host offer and returns the answer code that the
     * host must paste back.
     */
    async acceptOffer(token) {
        this._closedByUser = false;
        const signal = await decodeSignal(token);
        if (signal.t !== 'offer') {
            throw new Error('Ce code est une réponse, pas une invitation. Demandez un lien d’invitation à l’hôte.');
        }

        this.role = 'guest';
        const pc = this._createPeer();
        this._setState('creating-answer');
        pc.addEventListener('datachannel', (event) => {
            if (this.pc === pc) this._bindChannel(event.channel);
        });

        try {
            await pc.setRemoteDescription({ type: 'offer', sdp: signal.sdp });
            const answer = await pc.createAnswer();
            await pc.setLocalDescription(answer);
            await this._waitForIceGathering(pc);
            const answerToken = await encodeSignal({
                v: P2P_PROTOCOL_VERSION,
                t: 'answer',
                sdp: pc.localDescription.sdp
            });
            if (this.pc === pc) this._setState('awaiting-host');
            return answerToken;
        } catch (err) {
            this._setState('failed');
            throw this._friendlyError(err, 'Impossible de lire cette invitation.');
        }
    }

    /**
     * Host side: applies the guest's answer and resolves once the data channel
     * is open.
     */
    async acceptAnswer(token) {
        if (this.role !== 'host' || !this.pc) {
            throw new Error('Créez d’abord une invitation avant de coller une réponse.');
        }
        const signal = await decodeSignal(token);
        if (signal.t !== 'answer') {
            throw new Error('Ce code est une invitation, pas une réponse. Collez la réponse envoyée par votre adversaire.');
        }
        if (this.isOpen) return;

        await this.pc.setRemoteDescription({ type: 'answer', sdp: signal.sdp });
        this._setState('connecting');
        await this._waitForOpen();
    }

    _waitForOpen() {
        if (this.isOpen) return Promise.resolve();
        return new Promise((resolve, reject) => {
            let settled = false;
            const cleanup = () => {
                clearTimeout(timer);
                this.removeEventListener('open', onOpen);
                this.removeEventListener('state', onState);
            };
            const onOpen = () => {
                if (settled) return;
                settled = true;
                cleanup();
                resolve();
            };
            const onState = (event) => {
                const state = event.detail?.state;
                if (state === 'failed' || state === 'closed') {
                    if (settled) return;
                    settled = true;
                    cleanup();
                    reject(new Error('La connexion directe a échoué. Vérifiez les codes et réessayez.'));
                }
            };
            const timer = setTimeout(() => {
                if (settled) return;
                settled = true;
                cleanup();
                reject(new Error('Délai dépassé : la connexion n’a pas pu s’établir.'));
            }, this.connectTimeoutMs);
            this.addEventListener('open', onOpen);
            this.addEventListener('state', onState);
        });
    }

    send(type, payload = {}) {
        if (!this.isOpen) return false;
        const msg = isPlainObject(payload) ? { ...payload, type } : { type };
        try {
            this.channel.send(JSON.stringify(msg));
            return true;
        } catch (_) {
            return false;
        }
    }

    _friendlyError(err, fallback) {
        const message = err?.message || fallback;
        if (/SDP|m-line|answer/i.test(message)) {
            return new Error('Les codes ne correspondent pas ou ont expiré. Recommencez l’invitation.');
        }
        return new Error(message);
    }

    _cleanupPeer() {
        this._stopPing();
        if (this.channel) {
            try {
                this.channel.onopen = this.channel.onclose = this.channel.onerror = this.channel.onmessage = null;
                this.channel.close();
            } catch (_) { /* ignore */ }
            this.channel = null;
        }
        if (this.pc) {
            try { this.pc.close(); } catch (_) { /* ignore */ }
            this.pc = null;
        }
        this.latency = null;
    }

    /** Closes the current peer but keeps the instance reusable for a new room. */
    reset() {
        this._closedByUser = true;
        this._cleanupPeer();
        this.role = null;
        this.state = 'idle';
        this._closedByUser = false;
    }

    close() {
        this._closedByUser = true;
        this._cleanupPeer();
        if (this.state !== 'closed') {
            this.state = 'closed';
            this._emit('state', { state: 'closed', byUser: true });
        }
    }
}
