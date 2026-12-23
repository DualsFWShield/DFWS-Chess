/**
 * DFWChess — minimal MQTT 3.1.1 client over WebSocket for P2P signalling.
 *
 * Public brokers are used only to exchange presence beacons and WebRTC
 * offers/answers (small JSON payloads, QoS 0, optional retain). Game moves
 * never transit through MQTT: once the data channel opens, play is direct.
 *
 * Broker-agnostic packet codec is exported for the Node test-suite.
 */

const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder();

// HiveMQ first: retained presence/offers were verified there; EMQX is the fallback.
export const MQTT_BROKERS = Object.freeze([
    'wss://broker.hivemq.com:8884/mqtt',
    'wss://broker.emqx.io:8084/mqtt'
]);

export const MQTT_PINGREQ = Uint8Array.of(0xc0, 0x00);
export const MQTT_DISCONNECT = Uint8Array.of(0xe0, 0x00);

function concatBytes(...parts) {
    let total = 0;
    for (const part of parts) total += part.length;
    const out = new Uint8Array(total);
    let offset = 0;
    for (const part of parts) {
        out.set(part, offset);
        offset += part.length;
    }
    return out;
}

export function encodeRemainingLength(length) {
    let n = Math.max(0, Math.floor(Number(length) || 0));
    const bytes = [];
    do {
        let digit = n % 128;
        n = Math.floor(n / 128);
        if (n > 0) digit |= 0x80;
        bytes.push(digit);
    } while (n > 0);
    return Uint8Array.from(bytes);
}

export function encodeMqttString(value) {
    const bytes = textEncoder.encode(String(value ?? ''));
    const out = new Uint8Array(2 + bytes.length);
    out[0] = (bytes.length >> 8) & 0xff;
    out[1] = bytes.length & 0xff;
    out.set(bytes, 2);
    return out;
}

function buildPacket(headerByte, body) {
    return concatBytes(Uint8Array.of(headerByte), encodeRemainingLength(body.length), body);
}

/**
 * CONNECT packet (MQTT 3.1.1). When `willTopic` is set, a retained empty
 * LWT is registered so the broker clears the presence beacon if the tab
 * disappears without a clean DISCONNECT.
 */
export function buildConnectPacket({
    clientId = 'dfwchess',
    keepAlive = 30,
    willTopic = '',
    willPayload = ''
} = {}) {
    const safeId = String(clientId).replace(/[^A-Za-z0-9_-]/g, '').slice(0, 40) || 'dfwchess';
    const keepAliveSeconds = Math.min(65535, Math.max(5, Math.round(Number(keepAlive) || 30)));
    const hasWill = Boolean(willTopic);
    let flags = 0x02; // clean session
    if (hasWill) flags |= 0x04 | 0x20; // will flag + will retain, QoS 0
    const variableHeader = concatBytes(
        encodeMqttString('MQTT'),
        Uint8Array.of(4, flags, (keepAliveSeconds >> 8) & 0xff, keepAliveSeconds & 0xff)
    );
    const payloadParts = [encodeMqttString(safeId)];
    if (hasWill) {
        payloadParts.push(encodeMqttString(willTopic));
        payloadParts.push(encodeMqttString(willPayload));
    }
    return buildPacket(0x10, concatBytes(variableHeader, ...payloadParts));
}

export function buildSubscribePacket(packetId, topics) {
    const id = Math.max(1, Number(packetId) || 1) & 0xffff;
    const list = Array.isArray(topics) ? topics : [topics];
    const parts = [Uint8Array.of((id >> 8) & 0xff, id & 0xff)];
    for (const topic of list) {
        if (typeof topic !== 'string' || !topic) continue;
        parts.push(encodeMqttString(topic), Uint8Array.of(0)); // requested QoS 0
    }
    return buildPacket(0x82, concatBytes(...parts));
}

export function buildUnsubscribePacket(packetId, topics) {
    const id = Math.max(1, Number(packetId) || 1) & 0xffff;
    const list = Array.isArray(topics) ? topics : [topics];
    const parts = [Uint8Array.of((id >> 8) & 0xff, id & 0xff)];
    for (const topic of list) {
        if (typeof topic !== 'string' || !topic) continue;
        parts.push(encodeMqttString(topic));
    }
    return buildPacket(0xa2, concatBytes(...parts));
}

export function buildPublishPacket(topic, payload, { retain = false } = {}) {
    let payloadBytes;
    if (payload instanceof Uint8Array) payloadBytes = payload;
    else if (typeof payload === 'string') payloadBytes = textEncoder.encode(payload);
    else payloadBytes = textEncoder.encode(JSON.stringify(payload ?? null));
    return buildPacket(retain ? 0x31 : 0x30, concatBytes(encodeMqttString(topic), payloadBytes));
}

export function buildPubackPacket(packetId) {
    const id = Math.max(0, Number(packetId) || 0) & 0xffff;
    return Uint8Array.of(0x40, 0x02, (id >> 8) & 0xff, id & 0xff);
}

/**
 * Decodes one packet starting at `offset` of `bytes`.
 * Returns null when the buffer does not yet contain a complete packet.
 */
export function decodeMqttPacket(bytes, offset = 0) {
    if (!bytes || bytes.length - offset < 2) return null;
    let multiplier = 1;
    let remaining = 0;
    let pos = offset + 1;
    let encodedBytes = 0;
    let complete = false;
    while (pos < bytes.length && encodedBytes < 4) {
        const digit = bytes[pos++];
        encodedBytes++;
        remaining += (digit & 0x7f) * multiplier;
        if ((digit & 0x80) === 0) {
            complete = true;
            break;
        }
        multiplier *= 128;
    }
    if (!complete) return null;
    if (bytes.length < pos + remaining) return null;

    const headerByte = bytes[offset];
    const type = (headerByte >> 4) & 0x0f;
    const flags = headerByte & 0x0f;
    const body = bytes.subarray(pos, pos + remaining);
    const packet = { type, flags, body };

    if (type === 3) {
        if (body.length < 2) return null;
        const topicLength = (body[0] << 8) | body[1];
        if (body.length < 2 + topicLength) return null;
        packet.topic = textDecoder.decode(body.subarray(2, 2 + topicLength));
        let payloadStart = 2 + topicLength;
        packet.qos = (flags >> 1) & 0x03;
        packet.retain = Boolean(flags & 0x01);
        if (packet.qos > 0) {
            if (body.length < payloadStart + 2) return null;
            packet.packetId = (body[payloadStart] << 8) | body[payloadStart + 1];
            payloadStart += 2;
        }
        packet.payload = textDecoder.decode(body.subarray(payloadStart));
    } else if (type === 2) {
        if (body.length < 2) return null;
        packet.sessionPresent = Boolean(body[0] & 0x01);
        packet.returnCode = body[1];
    } else if (type === 9) {
        packet.packetId = body.length >= 2 ? (body[0] << 8) | body[1] : 0;
        packet.granted = Array.from(body.subarray(2));
    } else if (type === 4 || type === 8 || type === 10) {
        packet.packetId = body.length >= 2 ? (body[0] << 8) | body[1] : 0;
    }
    return { packet, nextOffset: pos + remaining };
}

export class P2PSignalingClient extends EventTarget {
    constructor({
        brokers = MQTT_BROKERS,
        clientId = '',
        willTopic = '',
        willPayload = '',
        keepAlive = 30,
        WebSocketImpl = globalThis.WebSocket
    } = {}) {
        super();
        this.brokers = Array.isArray(brokers) && brokers.length ? brokers.slice() : MQTT_BROKERS.slice();
        this.clientId = String(clientId).replace(/[^A-Za-z0-9_-]/g, '').slice(0, 40)
            || `c${Math.random().toString(36).slice(2, 12)}`;
        this.willTopic = willTopic;
        this.willPayload = willPayload;
        this.keepAlive = keepAlive;
        this.WebSocketImpl = WebSocketImpl;

        this.ws = null;
        this.state = 'idle'; // idle | connecting | connected | reconnecting | closed
        this.brokerIndex = 0;
        this.brokerUrl = null;
        this.packetId = 1;
        this.subscriptions = new Set();
        this.rx = new Uint8Array(0);
        this.pingTimer = null;
        this.reconnectTimer = null;
        this.connectTimer = null;
        this._closedByUser = false;
        this._attempt = 0;
    }

    static isSupported() {
        return typeof globalThis.WebSocket === 'function';
    }

    _emit(type, detail = {}) {
        try {
            this.dispatchEvent(new CustomEvent(type, { detail }));
        } catch (_) { /* ignore listener errors */ }
    }

    _setState(state, extra = {}) {
        this.state = state;
        this._emit('status', { state, broker: this.brokerUrl, ...extra });
    }

    _nextPacketId() {
        this.packetId = (this.packetId % 0xffff) + 1;
        return this.packetId;
    }

    _clearTimers() {
        if (this.pingTimer) { clearInterval(this.pingTimer); this.pingTimer = null; }
        if (this.reconnectTimer) { clearTimeout(this.reconnectTimer); this.reconnectTimer = null; }
        if (this.connectTimer) { clearTimeout(this.connectTimer); this.connectTimer = null; }
    }

    _send(bytes) {
        const ws = this.ws;
        if (!ws || ws.readyState !== 1) return false;
        try {
            ws.send(bytes);
            return true;
        } catch (_) {
            return false;
        }
    }

    connect() {
        if (this._closedByUser) return;
        if (this.ws && (this.state === 'connecting' || this.state === 'connected')) return;
        const WS = this.WebSocketImpl || globalThis.WebSocket;
        if (typeof WS !== 'function') {
            this._setState('closed', { error: 'WebSocket indisponible' });
            return;
        }
        this._clearTimers();
        const url = this.brokers[this.brokerIndex % this.brokers.length];
        this.brokerUrl = url;
        this.rx = new Uint8Array(0);
        this._setState('connecting');

        let ws;
        try {
            ws = new WS(url, ['mqtt']);
        } catch (err) {
            this._scheduleReconnect();
            return;
        }
        ws.binaryType = 'arraybuffer';
        this.ws = ws;

        this.connectTimer = setTimeout(() => {
            if (this.ws === ws && this.state !== 'connected') {
                try { ws.close(); } catch (_) { }
            }
        }, 8000);

        ws.onopen = () => {
            if (this.ws !== ws) return;
            this._send(buildConnectPacket({
                clientId: this.clientId,
                keepAlive: this.keepAlive,
                willTopic: this.willTopic,
                willPayload: this.willPayload
            }));
        };
        ws.onmessage = (event) => {
            if (this.ws !== ws) return;
            this._handleData(event.data);
        };
        ws.onerror = () => {
            if (this.ws !== ws) return;
            this._emit('error', { message: 'Erreur du réseau de signalisation.' });
        };
        ws.onclose = () => {
            if (this.ws !== ws) return;
            this.ws = null;
            if (this._closedByUser) {
                this._clearTimers();
                this._setState('closed');
                return;
            }
            this._scheduleReconnect();
        };
    }

    _handleData(data) {
        let chunk;
        if (data instanceof ArrayBuffer) chunk = new Uint8Array(data);
        else if (ArrayBuffer.isView(data)) chunk = new Uint8Array(data.buffer, data.byteOffset, data.byteLength);
        else if (typeof data === 'string') chunk = textEncoder.encode(data);
        else if (typeof Blob !== 'undefined' && data instanceof Blob) {
            data.arrayBuffer().then(buf => {
                if (this.ws) this._appendRx(new Uint8Array(buf));
            }).catch(() => { });
            return;
        } else return;
        this._appendRx(chunk);
    }

    _appendRx(chunk) {
        const merged = new Uint8Array(this.rx.length + chunk.length);
        merged.set(this.rx, 0);
        merged.set(chunk, this.rx.length);
        let offset = 0;
        while (offset < merged.length) {
            const decoded = decodeMqttPacket(merged, offset);
            if (!decoded) break;
            offset = decoded.nextOffset;
            this._handlePacket(decoded.packet);
        }
        this.rx = merged.slice(offset);
    }

    _handlePacket(packet) {
        if (packet.type === 2) {
            if (packet.returnCode !== 0) {
                this._emit('error', { message: `Connexion MQTT refusée (${packet.returnCode}).` });
                try { this.ws?.close(); } catch (_) { }
                return;
            }
            if (this.connectTimer) { clearTimeout(this.connectTimer); this.connectTimer = null; }
            this._attempt = 0;
            this._setState('connected');
            this._resubscribeAll();
            this.pingTimer = setInterval(() => this._send(MQTT_PINGREQ), Math.max(5000, this.keepAlive * 500));
            this._emit('connect');
        } else if (packet.type === 3) {
            if (packet.qos === 1 && packet.packetId) this._send(buildPubackPacket(packet.packetId));
            this._emit('message', {
                topic: packet.topic,
                payload: packet.payload,
                retain: packet.retain
            });
        } else if (packet.type === 9) {
            this._emit('subscribed', { granted: packet.granted });
        }
    }

    _resubscribeAll() {
        if (!this.subscriptions.size) return;
        this._send(buildSubscribePacket(this._nextPacketId(), Array.from(this.subscriptions)));
    }

    _scheduleReconnect() {
        if (this._closedByUser) return;
        this._clearTimers();
        this._attempt += 1;
        this.brokerIndex += 1;
        const delay = Math.min(12_000, 700 * (2 ** Math.min(this._attempt, 4)));
        this._setState('reconnecting', { attempt: this._attempt });
        this.reconnectTimer = setTimeout(() => {
            this.reconnectTimer = null;
            this.connect();
        }, delay);
    }

    subscribe(topics) {
        const list = (Array.isArray(topics) ? topics : [topics])
            .filter(t => typeof t === 'string' && t.length > 0);
        if (!list.length) return;
        for (const topic of list) this.subscriptions.add(topic);
        if (this.state === 'connected') {
            this._send(buildSubscribePacket(this._nextPacketId(), list));
        }
    }

    unsubscribe(topics) {
        const list = (Array.isArray(topics) ? topics : [topics])
            .filter(t => typeof t === 'string' && t.length > 0);
        if (!list.length) return;
        for (const topic of list) this.subscriptions.delete(topic);
        if (this.state === 'connected') {
            this._send(buildUnsubscribePacket(this._nextPacketId(), list));
        }
    }

    publish(topic, payload, { retain = false } = {}) {
        if (this.state !== 'connected') return false;
        return this._send(buildPublishPacket(topic, payload, { retain }));
    }

    disconnect() {
        this._closedByUser = true;
        this._clearTimers();
        const ws = this.ws;
        this.ws = null;
        if (ws) {
            try { ws.send(MQTT_DISCONNECT); } catch (_) { }
            try { ws.close(); } catch (_) { }
        }
        this.state = 'closed';
        this._emit('status', { state: 'closed', broker: this.brokerUrl });
    }
}
