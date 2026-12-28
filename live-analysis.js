/**
 * DFWChess — live-analysis.js
 *
 * Pure Multi-PV helpers (French SAN formatting, French score badges, Multi-PV
 * line state tracking) plus a reusable lazy Stockfish 19 WASM controller that
 * streams top engine lines in real time for `review.html` and `index.html`.
 */

import { Chess } from './chess.js';
import {
    parseUciInfoLine,
    getTerminalPositionEval,
    parseWhiteEval
} from './review-engine.js';

const FR_PIECE_MAP = { K: 'R', Q: 'D', R: 'T', B: 'F', N: 'C' };

/**
 * Converts standard English SAN into French SAN (`Nf3` -> `Cf3`, `e8=Q+` -> `e8=D+`).
 */
export function sanToFrenchSan(san) {
    if (typeof san !== 'string' || !san) return '';
    if (san.startsWith('O-O')) return san;
    let out = san;
    if (FR_PIECE_MAP[out[0]]) {
        out = FR_PIECE_MAP[out[0]] + out.slice(1);
    }
    out = out.replace(/=([KQRBN])/, (_, piece) => `=${FR_PIECE_MAP[piece] || piece}`);
    return out;
}

/**
 * Formats a White-perspective evaluation into a compact French score badge.
 */
export function formatFrenchScore(whiteEval) {
    const parsed = parseWhiteEval(whiteEval);
    if (!parsed.valid) return { text: '0,0', tone: 'even' };

    if (parsed.isMate) {
        if (parsed.mateMoves === 0) {
            return {
                text: parsed.winner === 'w' ? '1-0' : '0-1',
                tone: parsed.winner === 'w' ? 'white' : 'black'
            };
        }
        return {
            text: parsed.winner === 'w' ? `M${parsed.mateMoves}` : `-M${parsed.mateMoves}`,
            tone: parsed.winner === 'w' ? 'white' : 'black'
        };
    }

    const pawns = parsed.whitePawns;
    if (Math.abs(pawns) < 0.05) {
        return { text: '0,0', tone: 'even' };
    }
    const rounded = pawns.toFixed(1).replace('.', ',');
    return {
        text: pawns > 0 ? `+${rounded}` : rounded,
        tone: pawns > 0 ? 'white' : 'black'
    };
}

/**
 * Replays up to `maxPlies` UCI moves from `fen` and formats them in French SAN
 * with move numbers (`1. e4 e5 2. Cf3 Cf6...`, or `4... Kd7 5. exd5`).
 */
export function formatPvLineToFrenchMoves(ChessCtor, fen, uciMoves, maxPlies = 10) {
    if (!ChessCtor || !fen || !Array.isArray(uciMoves) || uciMoves.length === 0) return [];
    let sim;
    try {
        sim = new ChessCtor(fen);
    } catch {
        return [];
    }

    const parts = fen.split(' ');
    let moveNumber = Math.max(1, parseInt(parts[5], 10) || 1);
    const result = [];
    const limit = Math.min(maxPlies, uciMoves.length);

    for (let i = 0; i < limit; i++) {
        const uci = uciMoves[i];
        if (typeof uci !== 'string' || uci.length < 4) break;
        const turnBefore = sim.turn();
        let applied;
        try {
            applied = sim.move({
                from: uci.slice(0, 2),
                to: uci.slice(2, 4),
                promotion: uci[4] || undefined
            }, { sloppy: true });
        } catch {
            break;
        }
        if (!applied) break;

        let moveNumLabel = '';
        if (turnBefore === 'w') {
            moveNumLabel = `${moveNumber}.`;
        } else if (i === 0) {
            moveNumLabel = `${moveNumber}...`;
        }
        if (turnBefore === 'b') {
            moveNumber++;
        }

        result.push({
            moveNumLabel,
            sanFr: sanToFrenchSan(applied.san),
            uci,
            isFirst: i === 0
        });
    }

    return result;
}

/**
 * Creates an empty Multi-PV tracking state.
 */
export function createMultiPvState(maxLines = 3) {
    return {
        maxLines: Math.max(1, Number(maxLines) || 3),
        depth: 0,
        lines: new Map()
    };
}

/**
 * Merges a parsed White-perspective UCI `info` line into the Multi-PV state,
 * preferring exact scores over aspiration bounds at the same depth.
 */
export function updateMultiPvState(state, parsedInfo) {
    if (!state || !parsedInfo) return [];
    const idx = parsedInfo.multipv || 1;
    if (idx < 1 || idx > state.maxLines) return getSortedMultiPvLines(state);

    const prev = state.lines.get(idx);
    const shouldReplace = !prev ||
        (!parsedInfo.isBound && (parsedInfo.depth > prev.depth || prev.isBound)) ||
        (parsedInfo.isBound && prev.isBound && parsedInfo.depth > prev.depth);

    if (shouldReplace) {
        state.lines.set(idx, {
            multipv: idx,
            depth: parsedInfo.depth,
            whiteEval: parsedInfo.whiteEval,
            isBound: Boolean(parsedInfo.isBound),
            pv: Array.isArray(parsedInfo.pv) ? [...parsedInfo.pv] : [],
            bestMove: parsedInfo.bestMove || (parsedInfo.pv?.[0] ?? null)
        });
        if (parsedInfo.depth > state.depth) {
            state.depth = parsedInfo.depth;
        }
    }

    return getSortedMultiPvLines(state);
}

export function getSortedMultiPvLines(state) {
    if (!state || !state.lines) return [];
    return Array.from(state.lines.values())
        .sort((a, b) => a.multipv - b.multipv)
        .slice(0, state.maxLines);
}

const VALID_LINES_COUNTS = [1, 2, 3, 5];
const VALID_DEPTHS = [14, 18, 20, 22];

/**
 * Reusable live multi-line Stockfish 19 WASM panel controller.
 * Lazily spawns its dedicated worker only when enabled.
 */
export function createLiveAnalysisPanel({
    containerEl,
    getFen,
    onMoveClick = null,
    onLinesUpdate = null,
    storagePrefix = 'dfwchess_live_analysis',
    defaultEnabled = false,
    defaultLines = 3,
    defaultDepth = 20
} = {}) {
    if (!containerEl) {
        return {
            setPosition() {},
            setEnabled() {},
            getState() { return { enabled: false, linesCount: defaultLines, targetDepth: defaultDepth }; },
            destroy() {}
        };
    }

    const enabledKey = `${storagePrefix}_enabled`;
    const linesKey = `${storagePrefix}_lines`;
    const depthKey = `${storagePrefix}_depth`;

    let enabled = Boolean(defaultEnabled);
    let linesCount = VALID_LINES_COUNTS.includes(defaultLines) ? defaultLines : 3;
    let targetDepth = VALID_DEPTHS.includes(defaultDepth) ? defaultDepth : 20;

    try {
        const savedEnabled = localStorage.getItem(enabledKey);
        if (savedEnabled === 'true' || savedEnabled === 'false') enabled = savedEnabled === 'true';
        const savedLines = parseInt(localStorage.getItem(linesKey) || '', 10);
        if (VALID_LINES_COUNTS.includes(savedLines)) linesCount = savedLines;
        const savedDepth = parseInt(localStorage.getItem(depthKey) || '', 10);
        if (VALID_DEPTHS.includes(savedDepth)) targetDepth = savedDepth;
    } catch (_) { /* ignore storage errors */ }

    const persist = () => {
        try {
            localStorage.setItem(enabledKey, String(enabled));
            localStorage.setItem(linesKey, String(linesCount));
            localStorage.setItem(depthKey, String(targetDepth));
        } catch (_) { /* ignore */ }
    };

    const toggleId = `${storagePrefix}-toggle`;
    containerEl.classList.add('la-panel');
    containerEl.innerHTML = `
        <div class="la-header">
            <label class="la-toggle" for="${toggleId}">
                <input type="checkbox" id="${toggleId}" class="la-toggle-input">
                <span class="la-toggle-track" aria-hidden="true"><span class="la-toggle-thumb"></span></span>
                <span class="la-toggle-text">Analyse</span>
            </label>
            <div class="la-header-right">
                <span class="la-meta">En pause · Stockfish</span>
                <button type="button" class="la-settings-btn" title="Paramètres d'analyse" aria-label="Configurer l'analyse Stockfish" aria-expanded="false">
                    <i class="fas fa-cog" aria-hidden="true"></i>
                </button>
            </div>
        </div>
        <div class="la-settings-pop hidden" role="group" aria-label="Options d'analyse Stockfish">
            <div class="la-setting-row">
                <span class="la-setting-label">Lignes</span>
                <div class="la-segmented" data-setting="lines">
                    ${VALID_LINES_COUNTS.map((n) => `<button type="button" class="la-seg-btn" data-val="${n}">${n}</button>`).join('')}
                </div>
            </div>
            <div class="la-setting-row">
                <span class="la-setting-label">Profondeur</span>
                <div class="la-segmented" data-setting="depth">
                    ${VALID_DEPTHS.map((d) => `<button type="button" class="la-seg-btn" data-val="${d}">${d}</button>`).join('')}
                </div>
            </div>
        </div>
        <div class="la-lines" role="list" aria-live="polite"></div>
    `;

    const toggleInput = containerEl.querySelector('.la-toggle-input');
    const metaEl = containerEl.querySelector('.la-meta');
    const settingsBtn = containerEl.querySelector('.la-settings-btn');
    const settingsPop = containerEl.querySelector('.la-settings-pop');
    const linesEl = containerEl.querySelector('.la-lines');

    let worker = null;
    let workerReady = false;
    let isSearching = false;
    let stopInFlight = false;
    let pendingFen = null;
    let currentFen = typeof getFen === 'function' ? (getFen() || null) : null;
    let searchFen = null;
    let currentTurn = 'w';
    let searchId = 0;
    let activeSearchId = 0;
    let multiPvState = createMultiPvState(linesCount);
    let renderTimer = null;
    let terminalState = null;

    const cancelPendingRender = () => {
        if (renderTimer !== null) {
            clearTimeout(renderTimer);
            renderTimer = null;
        }
    };

    const resetSearchState = () => {
        cancelPendingRender();
        multiPvState = createMultiPvState(linesCount);
        terminalState = null;
        searchFen = null;
    };

    const scheduleRender = () => {
        if (renderTimer !== null) return;
        renderTimer = setTimeout(() => {
            renderTimer = null;
            renderLines({ isFinal: false });
        }, 70);
    };

    const syncControlsUI = () => {
        containerEl.classList.toggle('is-enabled', enabled);
        if (toggleInput) toggleInput.checked = enabled;
        settingsPop?.querySelectorAll('[data-setting="lines"] .la-seg-btn').forEach((btn) => {
            const active = Number(btn.dataset.val) === linesCount;
            btn.classList.toggle('active', active);
            btn.setAttribute('aria-pressed', String(active));
        });
        settingsPop?.querySelectorAll('[data-setting="depth"] .la-seg-btn').forEach((btn) => {
            const active = Number(btn.dataset.val) === targetDepth;
            btn.classList.toggle('active', active);
            btn.setAttribute('aria-pressed', String(active));
        });
    };

    const renderLines = (options = {}) => {
        const isFinal = Boolean(options?.isFinal);
        if (!enabled) {
            if (metaEl) metaEl.textContent = 'En pause · Stockfish';
            if (linesEl) linesEl.innerHTML = '';
            if (typeof onLinesUpdate === 'function') onLinesUpdate([], 0, currentFen, { isFinal: false });
            return;
        }

        if (terminalState !== null && searchFen === currentFen) {
            const score = formatFrenchScore(terminalState);
            if (metaEl) metaEl.textContent = 'position finale · Stockfish';
            if (linesEl) {
                linesEl.innerHTML = `
                    <div class="la-line is-terminal" role="listitem">
                        <span class="la-score-badge is-${score.tone}">${score.text}</span>
                        <span class="la-moves"><span class="la-terminal-text">${terminalState === 0 ? 'Partie nulle' : 'Échec et mat'}</span></span>
                    </div>
                `;
            }
            if (typeof onLinesUpdate === 'function') onLinesUpdate([], 0, searchFen || currentFen, { isFinal: true });
            return;
        }

        if (searchFen !== currentFen) {
            if (metaEl) metaEl.textContent = 'calcul… · Stockfish';
            if (linesEl) {
                linesEl.innerHTML = `<div class="la-placeholder">${workerReady ? 'Analyse de la position…' : 'Démarrage de Stockfish…'}</div>`;
            }
            if (typeof onLinesUpdate === 'function') onLinesUpdate([], 0, currentFen, { isFinal: false });
            return;
        }

        const displayDepth = multiPvState.depth > 0 ? multiPvState.depth : targetDepth;
        if (metaEl) {
            metaEl.textContent = multiPvState.depth > 0
                ? `profondeur ${displayDepth} · Stockfish`
                : 'calcul… · Stockfish';
        }

        if (!linesEl) return;
        const lines = getSortedMultiPvLines(multiPvState);
        if (typeof onLinesUpdate === 'function') onLinesUpdate(lines, multiPvState.depth, searchFen, { isFinal });
        if (lines.length === 0) {
            linesEl.innerHTML = `<div class="la-placeholder">${workerReady ? 'Analyse de la position…' : 'Démarrage de Stockfish…'}</div>`;
            return;
        }

        linesEl.innerHTML = '';
        for (const line of lines) {
            const score = formatFrenchScore(line.whiteEval);
            const moves = formatPvLineToFrenchMoves(Chess, currentFen, line.pv, 10);
            const row = document.createElement(onMoveClick ? 'button' : 'div');
            if (onMoveClick) {
                row.type = 'button';
                row.addEventListener('click', () => {
                    if (line.bestMove) onMoveClick(line.bestMove, line);
                });
            }
            row.className = 'la-line';
            row.setAttribute('role', 'listitem');

            const badge = document.createElement('span');
            badge.className = `la-score-badge is-${score.tone}`;
            badge.textContent = score.text;

            const movesWrap = document.createElement('span');
            movesWrap.className = 'la-moves';
            for (const mv of moves) {
                if (mv.moveNumLabel) {
                    const num = document.createElement('span');
                    num.className = 'la-move-num';
                    num.textContent = mv.moveNumLabel;
                    movesWrap.appendChild(num);
                }
                const san = document.createElement('span');
                san.className = mv.isFirst ? 'la-move-san is-first' : 'la-move-san';
                san.textContent = mv.sanFr;
                movesWrap.appendChild(san);
            }

            row.append(badge, movesWrap);
            linesEl.appendChild(row);
        }
    };

    const launchSearch = (fen) => {
        if (!worker || !workerReady || !enabled || !fen || fen !== currentFen) return;

        let termEval = null;
        try {
            termEval = getTerminalPositionEval(new Chess(fen));
        } catch { /* ignore */ }

        if (termEval !== null) {
            cancelPendingRender();
            terminalState = termEval;
            searchFen = fen;
            multiPvState = createMultiPvState(linesCount);
            isSearching = false;
            renderLines({ isFinal: true });
            return;
        }

        cancelPendingRender();
        terminalState = null;
        searchFen = fen;
        currentTurn = fen.split(' ')[1] === 'b' ? 'b' : 'w';
        multiPvState = createMultiPvState(linesCount);
        activeSearchId = ++searchId;
        isSearching = true;
        renderLines({ isFinal: false });

        worker.postMessage(`setoption name MultiPV value ${linesCount}`);
        worker.postMessage(`position fen ${fen}`);
        worker.postMessage(`go depth ${targetDepth}`);
    };

    const requestSearch = (fen) => {
        if (!fen) return;
        resetSearchState();
        currentFen = fen;
        pendingFen = fen;
        renderLines({ isFinal: false });
        if (!enabled) return;

        if (!worker) {
            initWorker();
            return;
        }
        if (!workerReady) return;

        if (stopInFlight) return;
        if (isSearching) {
            stopInFlight = true;
            worker.postMessage('stop');
            return;
        }
        const target = pendingFen;
        pendingFen = null;
        launchSearch(target);
    };

    const handleWorkerMessage = (event) => {
        const message = typeof event?.data === 'string' ? event.data : '';
        if (!message) return;

        if (message === 'uciok') {
            worker.postMessage('setoption name Hash value 16');
            worker.postMessage(`setoption name MultiPV value ${linesCount}`);
            worker.postMessage('isready');
            return;
        }
        if (message === 'readyok') {
            workerReady = true;
            if (stopInFlight || isSearching) return;
            if (enabled && pendingFen) {
                const target = pendingFen;
                pendingFen = null;
                launchSearch(target);
            }
            return;
        }

        if (stopInFlight) {
            if (message.startsWith('bestmove')) {
                stopInFlight = false;
                isSearching = false;
                if (enabled && pendingFen) {
                    const target = pendingFen;
                    pendingFen = null;
                    launchSearch(target);
                }
            }
            return;
        }

        if (!enabled || !isSearching || !searchFen || searchFen !== currentFen || activeSearchId !== searchId) {
            if (message.startsWith('bestmove')) {
                isSearching = false;
            }
            return;
        }

        if (message.startsWith('info')) {
            const parsed = parseUciInfoLine(message, currentTurn);
            if (!parsed) return;
            updateMultiPvState(multiPvState, parsed);
            scheduleRender();
        } else if (message.startsWith('bestmove')) {
            isSearching = false;
            cancelPendingRender();
            renderLines({ isFinal: true });
            if (enabled && pendingFen) {
                const target = pendingFen;
                pendingFen = null;
                launchSearch(target);
            }
        }
    };

    const initWorker = () => {
        if (worker) return;
        try {
            worker = new Worker('./stockfish-19-lite-single.js');
            worker.onmessage = handleWorkerMessage;
            worker.onerror = (err) => {
                console.error('Live analysis Stockfish error:', err);
                if (metaEl) metaEl.textContent = 'Moteur indisponible';
            };
            setTimeout(() => {
                worker?.postMessage('uci');
            }, 40);
        } catch (err) {
            console.error('Failed to spawn live analysis worker:', err);
            if (metaEl) metaEl.textContent = 'Moteur indisponible';
        }
    };

    const setEnabled = (nextEnabled) => {
        enabled = Boolean(nextEnabled);
        persist();
        syncControlsUI();
        if (!enabled) {
            resetSearchState();
            if (worker && isSearching && !stopInFlight) {
                stopInFlight = true;
                worker.postMessage('stop');
            }
            renderLines({ isFinal: false });
            return;
        }
        const fen = typeof getFen === 'function' ? (getFen() || currentFen) : currentFen;
        renderLines({ isFinal: false });
        if (fen) requestSearch(fen);
    };

    const setPosition = (fen) => {
        if (!fen) return;
        if (fen === currentFen && enabled && (isSearching || terminalState !== null || (searchFen === fen && multiPvState.lines.size > 0))) {
            return;
        }
        if (enabled) {
            requestSearch(fen);
        } else {
            currentFen = fen;
            resetSearchState();
            renderLines({ isFinal: false });
        }
    };

    toggleInput?.addEventListener('change', () => {
        setEnabled(toggleInput.checked);
    });

    settingsBtn?.addEventListener('click', (e) => {
        e.stopPropagation();
        const isHidden = settingsPop.classList.toggle('hidden');
        settingsBtn.setAttribute('aria-expanded', String(!isHidden));
    });

    settingsPop?.querySelectorAll('[data-setting="lines"] .la-seg-btn').forEach((btn) => {
        btn.addEventListener('click', () => {
            const val = Number(btn.dataset.val);
            if (!VALID_LINES_COUNTS.includes(val) || val === linesCount) return;
            linesCount = val;
            persist();
            syncControlsUI();
            if (enabled && currentFen) requestSearch(currentFen);
        });
    });

    settingsPop?.querySelectorAll('[data-setting="depth"] .la-seg-btn').forEach((btn) => {
        btn.addEventListener('click', () => {
            const val = Number(btn.dataset.val);
            if (!VALID_DEPTHS.includes(val) || val === targetDepth) return;
            targetDepth = val;
            persist();
            syncControlsUI();
            if (enabled && currentFen) requestSearch(currentFen);
        });
    });

    const handleOutsideClick = (e) => {
        if (settingsPop && !settingsPop.classList.contains('hidden') && !containerEl.contains(e.target)) {
            settingsPop.classList.add('hidden');
            settingsBtn?.setAttribute('aria-expanded', 'false');
        }
    };
    document.addEventListener('click', handleOutsideClick);

    syncControlsUI();
    renderLines();
    if (enabled && currentFen) {
        requestSearch(currentFen);
    }

    return {
        setPosition,
        setEnabled,
        getState() {
            return { enabled, linesCount, targetDepth, depth: multiPvState.depth };
        },
        destroy() {
            document.removeEventListener('click', handleOutsideClick);
            if (renderTimer !== null) clearTimeout(renderTimer);
            if (worker) {
                worker.terminate();
                worker = null;
            }
        }
    };
}
