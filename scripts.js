import { P2PConnection } from './p2p.js';
import { P2PSignalingClient } from './p2p-signaling.js';
import {
    OnlineClock,
    P2P_PROTOCOL_VERSION,
    SIGNAL_PREFIX,
    buildInviteLink,
    buildRoomLink,
    clientIdFromPresenceTopic,
    colorName,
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
    otherColor,
    parseRoomTopic,
    presenceTopic,
    presenceWildcardTopic,
    resolveGameOutcome,
    roomAnswerTopic,
    roomJoinTopic,
    roomOfferTopic,
    sanitizeChat,
    sanitizeClientId,
    sanitizeClockConfig,
    sanitizeName
} from './p2p-core.js';
import {
    ANALYSIS_POINTS_CATALOG,
    MATE_PATTERN_LABELS,
    getDifficultyProfile,
    getEngineConfigForBot,
    parseMultiPVInfo,
    chooseBotMove,
    analyzePlayerGames,
    buildCustomBotFromAnalysis,
    buildManualCustomBot,
    applyStyleOverridesToBot,
    getBotAnalysisReport,
    parseMultiPgnGames,
    fetchChesscomProfileAndGames,
    fetchLichessProfileAndGames
} from './bot-engine.js';
import {
    BOT_TIERS,
    PRESET_BOTS,
    PRESET_BOT_MAP,
    getPresetBot,
    pickBotDialogue
} from './bot-presets.js';
import { buildArrowPolygonPoints } from './arrow-geometry.js';
import { evaluatePosition } from './evalEngine.js';
import { createFiveColorEvalBar } from './evalBar.js';
import { createLiveAnalysisPanel } from './live-analysis.js';

// --- Game State & Configuration ---
let game = null;
let evalBarController = null;
let liveAnalysisController = null;
let boardConfig = {
    orientation: 'white',
    style: 'png', // 'png' or 'ascii'
    draggable: true,
    showHighlights: true,
    showDestinations: true
};

let gameSettings = {
    mode: 'ai', // 'ai', 'human', 'ai-vs-ai', 'p2p'
    bot: 'stockfish', // 'stockfish', 'gotham', 'mittens', 'magnus', ...
    aiBotWhite: 'magnus',
    aiBotBlack: 'hikaru',
    aiVsAiSpeed: 'normal', // 'slow' | 'normal' | 'fast' | 'turbo'
    timeControl: 'standard', // bullet, blitz, standard, unlimited, custom
    difficulty: 4, // 1-10
    aiDifficultyWhite: 5,
    aiDifficultyBlack: 5,
    customTime: { minutes: 10, increment: 0 },
    aiColor: 'black', // for ai mode ('white' | 'black')
    aiPlayerColorChoice: 'white', // menu selection: 'white' | 'random' | 'black'
    p2pColor: 'random', // host colour in online mode: random | white | black
    soundEnabled: true,
    autoFlip: true,
    tableMode: false, // JcJ local : téléphone posé à plat, plateau pivoté à chaque tour vers le joueur au trait
    aiDelay: true,
    showEvalBar: true,
    evilAlways: false
};

// --- DOM Elements Cache ---
const elements = {
    screens: {
        menu: document.getElementById('main-menu-overlay'),
        settings: document.getElementById('settings-modal'),
        promotion: document.getElementById('promotion-modal'),
        end: document.getElementById('game-end-modal'),
        game: document.getElementById('main-interface')
    },
    board: document.getElementById('chessboard'),
    status: {
        overlay: document.getElementById('game-status-overlay'),
        text: document.getElementById('game-status-text')
    },
    timers: {
        top: document.getElementById('top-timer'),
        bottom: document.getElementById('bottom-timer')
    },
    progress: {
        white: document.getElementById('white-progress'),
        black: document.getElementById('black-progress'),
        score: document.getElementById('score-advantage')
    },
    moveList: document.getElementById('move-list'),
    controls: {
        flip: document.getElementById('flip-button'),
        undo: document.getElementById('undo-button'),
        draw: document.getElementById('draw-button'),
        resign: document.getElementById('resign-button'),
        analyze: document.getElementById('analyze-button'),
        export: document.getElementById('export-button'),
        theme: document.getElementById('theme-toggle'),
        settings: document.getElementById('settings-toggle')
    },
    menu: {
        inputs: {
            mode: document.querySelectorAll('input[name="game-mode"]'),
            bot: document.querySelectorAll('input[name="ai-bot"]'),
            time: document.querySelectorAll('.time-btn'),
            difficulty: document.getElementById('difficulty-slider'),
            customInputs: document.getElementById('custom-time-inputs'),
            customMin: document.getElementById('custom-min'),
            customInc: document.getElementById('custom-inc'),
            aiWhiteSlider: document.getElementById('ai-white-slider'),
            aiBlackSlider: document.getElementById('ai-black-slider')
        },
        sections: {
            time: document.getElementById('time-control-section'),
            bot: document.getElementById('bot-section'),
            difficulty: document.getElementById('difficulty-section'),
            aiVsAi: document.getElementById('ai-vs-ai-section')
        },
        startGame: document.getElementById('start-game-btn'),
        difficultyLabel: document.getElementById('difficulty-name'),
        aiWhiteLabel: document.getElementById('ai-white-name'),
        aiBlackLabel: document.getElementById('ai-black-name')
    }
};

// --- Time Controls (minutes + increment in seconds) ---
// Keys must mirror TIME_PRESETS in p2p-core.js for online games.
const TIME_CONTROLS = {
    bullet: { minutes: 1, increment: 0 },
    '1+1': { minutes: 1, increment: 1 },
    '2+1': { minutes: 2, increment: 1 },
    blitz: { minutes: 3, increment: 0 },
    '3+2': { minutes: 3, increment: 2 },
    '5+3': { minutes: 5, increment: 3 },
    standard: { minutes: 10, increment: 0 },
    '10+5': { minutes: 10, increment: 5 },
    '15+10': { minutes: 15, increment: 10 },
    unlimited: { minutes: Infinity, increment: 0 }
};

let gameState = {
    whiteTime: 600,
    blackTime: 600,
    increment: 0,
    timerInterval: null,
    offlineLastTick: 0,
    tenWarned: new Set(),
    history: [], // {fen, move}
    selectedSquare: null,
    lastMove: null,
    premove: null, // { from, to, promotion } — coup préparé pendant le tour adverse
    annotations: { arrows: [], squares: [], hover: null }, // clic droit (ordinateur)
    isGameOver: false,
    resultDeclared: false,
    stockfish: null,
    isEngineReady: false,
    isEngineThinking: false,
    engineCandidates: [],
    engineDifficultyLevel: 4,
    engineBot: null,
    engineGeneration: 0,
    engineSearchActive: false,
    engineStopInFlight: false,
    aiVsAiPaused: false,
    generation: 0
};

const AI_VS_AI_SPEED_DELAYS = {
    slow: 1100,
    normal: 420,
    fast: 150,
    turbo: 40
};

// --- Online P2P session state ------------------------------------------------
// `connection` is the WebRTC transport; `active` means a round has started.
// Keeping the two separate lets the lobby connect first and only then start
// the clocks, which gives both players the exact same starting state.
const p2p = {
    connection: null,
    role: null, // 'host' | 'guest'
    inRoom: false,
    active: false,
    connected: false,
    gameId: null,
    localColor: 'w',
    remoteColor: 'b',
    localName: 'Joueur',
    remoteName: 'Adversaire',
    whiteName: 'Blancs',
    blackName: 'Noirs',
    config: null,
    clock: null,
    tickHandle: null,
    flagTimer: null,
    drawLocal: false,
    drawRemote: false,
    rematchLocal: false,
    rematchRemote: false,
    modalHandlers: null,
    lobbyStep: 'idle',
    lobbyBusy: false,
    chosenHostColor: null,
    pendingConfig: null,
    lastResult: null,
    opponentLeft: false,
    startIssued: false,
    helloName: '',
    hostName: '',
    guestName: '',
    hostColor: null,
    disconnectNotified: false,
    // Online signalling (presence + room codes over MQTT/WebSocket)
    signaling: null,
    clientId: '',
    sigState: 'idle',
    peers: new Map(), // clientId -> { id, name, lastSeen, status }
    presenceTimer: null,
    pruneTimer: null,
    roomCode: null,
    roomTopics: null,
    roomOfferToken: null,
    roomAnswered: false,
    roomJoiners: new Map(),
    roomJoinTimer: null,
    inviteTarget: null,
    pendingInvite: null
};

const PEER_TTL_MS = 45_000;
const PRESENCE_HEARTBEAT_MS = 15_000;
const PEER_PRUNE_MS = 5_000;
const ROOM_OFFER_MAX_AGE_MS = 120_000;
const MAX_SIGNAL_PAYLOAD = 64_000;

// --- Initialization ---
document.addEventListener('DOMContentLoaded', () => {
    initChess();
    initUI();
    renderBoard();
    elements.timers.bottom?.classList.add('active-turn');
    const diffSlider = elements.menu?.difficulty;
    if (diffSlider) {
        const syncSliderTrack = () => {
            const min = Number(diffSlider.min || 0), max = Number(diffSlider.max || 100), val = Number(diffSlider.value || 0);
            const pct = max > min ? ((val - min) / (max - min)) * 100 : 0;
            diffSlider.style.setProperty('--slider-pct', `${pct}%`);
        };
        syncSliderTrack();
        diffSlider.addEventListener('input', syncSliderTrack);
    }
    initCustomBotsUI();
    initEngine();
    initEvaluator();
    initP2PUI();

    // Check saved theme
    const savedTheme = localStorage.getItem('theme');
    if (savedTheme === 'light') document.body.classList.add('light-theme');

    // An invite link opens the online lobby and prepares the answer code.
    handleP2PInviteLinkOnLoad();
});

function initChess() {
    if (typeof Chess === 'undefined') {
        console.error("Chess.js not loaded");
        return;
    }
    game = new Chess();
}

function initUI() {
    // Menu Interactions
    setupMenuListeners();

    // Board Interactions
    setupBoardInteractions();

    // Game Controls
    elements.controls.flip?.addEventListener('click', flipBoard);
    elements.controls.undo.addEventListener('click', undoMove);
    elements.controls.draw?.addEventListener('click', offerDraw);
    elements.controls.resign.addEventListener('click', resignGame);
    elements.controls.theme.addEventListener('click', toggleTheme);
    elements.controls.settings.addEventListener('click', () => toggleModal('settings', true));

    // Settings (sound, AI delay, pieces)
    initSettingsControls();

    // Evil avatar setting
    initEvilAlwaysSetting();

    // Analysis & Export
    elements.controls.analyze.addEventListener('click', saveAndAnalyze);
    elements.controls.export?.addEventListener('click', exportPGN);

    // 5-Color Strategic Evaluation Bar
    const evalModeSelect = document.getElementById('eval5-mode-select');
    const evalSideSelect = document.getElementById('eval5-side-select');
    const syncEvalSettingsControls = (state) => {
        if (!state) return;
        if (evalModeSelect) evalModeSelect.value = state.mode === 'five-color' ? 'five-color' : 'classic';
        if (evalSideSelect) evalSideSelect.value = state.perspective === 'b' ? 'b' : 'w';
    };
    evalBarController = createFiveColorEvalBar({
        barEl: document.getElementById('progress-bar-wrapper'),
        panelEl: document.getElementById('eval5-panel'),
        storagePrefix: 'dfwchess_eval5',
        onStateChange: syncEvalSettingsControls
    });
    evalModeSelect?.addEventListener('change', () => {
        evalBarController?.setMode(evalModeSelect.value);
    });
    evalSideSelect?.addEventListener('change', () => {
        evalBarController?.setPerspective(evalSideSelect.value);
    });
    syncEvalSettingsControls(evalBarController.getState());
    liveAnalysisController = createLiveAnalysisPanel({
        containerEl: document.getElementById('live-analysis-panel'),
        getFen: () => (game ? game.fen() : null),
        storagePrefix: 'dfwchess_play_la',
        defaultEnabled: false,
        defaultLines: 3,
        defaultDepth: 20
    });
    if (game) updateProgressBar();

    // Close Modals
    document.querySelectorAll('.close-modal, .modal-overlay').forEach(el => {
        el.addEventListener('click', (e) => {
            if (e.target === el || e.target.closest('.close-modal')) {
                const modal = e.target.closest('.modal-overlay');
                if (!modal) return;
                if (modal.id === 'p2p-modal') closeP2PModal(true);
                // La promotion attend un choix explicite : un clic à côté (ou le
                // clic synthétique qui suit un appui tactile) ne doit pas la fermer.
                else if (modal.id !== 'promotion-modal') modal.classList.add('hidden');
            }
        });
    });

    // Game End Modal Actions
    document.getElementById('modal-play-again').addEventListener('click', handlePlayAgain);
    document.getElementById('quick-rematch')?.addEventListener('click', handlePlayAgain);
    document.getElementById('modal-menu').addEventListener('click', returnToMenu);
    document.getElementById('modal-analyze').addEventListener('click', saveAndAnalyze);
}

function initSettingsControls() {
    const soundToggle = document.getElementById('sound-toggle');
    const flipToggle = document.getElementById('flip-board-toggle');
    const tableToggle = document.getElementById('table-mode-toggle');
    const menuTableToggle = document.getElementById('menu-table-mode-toggle');
    const aiDelayToggle = document.getElementById('ai-delay-toggle');
    const evalVisibleToggle = document.getElementById('eval-bar-visible-toggle');
    const pieceStyleSelect = document.getElementById('piece-style-select');

    try {
        const savedSound = localStorage.getItem('dfwchess_sound');
        if (savedSound !== null) gameSettings.soundEnabled = savedSound !== '0';
        const savedDelay = localStorage.getItem('dfwchess_ai_delay');
        if (savedDelay !== null) gameSettings.aiDelay = savedDelay !== '0';
        const savedEvalVisible = localStorage.getItem('dfwchess_eval_bar_visible');
        if (savedEvalVisible !== null) gameSettings.showEvalBar = savedEvalVisible !== '0';
        const savedAutoFlip = localStorage.getItem('dfwchess_auto_flip');
        if (savedAutoFlip !== null) gameSettings.autoFlip = savedAutoFlip !== '0';
        const savedTableMode = localStorage.getItem('dfwchess_table_mode');
        if (savedTableMode !== null) gameSettings.tableMode = savedTableMode !== '0';
        const savedStyle = localStorage.getItem('dfwchess_piece_style');
        if (savedStyle === 'png' || savedStyle === 'ascii') boardConfig.style = savedStyle;
        const savedTime = localStorage.getItem('dfwchess_time_control');
        if (savedTime) selectTimeControl(savedTime, { persist: false });
        const savedMin = localStorage.getItem('dfwchess_custom_min');
        const savedInc = localStorage.getItem('dfwchess_custom_inc');
        if (savedMin !== null && elements.menu.inputs.customMin) {
            const m = parseInt(savedMin, 10);
            if (Number.isFinite(m)) {
                gameSettings.customTime.minutes = Math.min(180, Math.max(0, m));
                elements.menu.inputs.customMin.value = gameSettings.customTime.minutes;
            }
        }
        if (savedInc !== null && elements.menu.inputs.customInc) {
            const s = parseInt(savedInc, 10);
            if (Number.isFinite(s)) {
                gameSettings.customTime.increment = Math.min(60, Math.max(0, s));
                elements.menu.inputs.customInc.value = gameSettings.customTime.increment;
            }
        }
    } catch (_) { /* storage may be unavailable */ }

    if (soundToggle) {
        soundToggle.checked = gameSettings.soundEnabled;
        soundToggle.addEventListener('change', () => {
            gameSettings.soundEnabled = soundToggle.checked;
            try { localStorage.setItem('dfwchess_sound', soundToggle.checked ? '1' : '0'); } catch (_) { }
        });
    }
    if (flipToggle) {
        flipToggle.checked = gameSettings.autoFlip;
        flipToggle.addEventListener('change', () => {
            gameSettings.autoFlip = flipToggle.checked;
            try { localStorage.setItem('dfwchess_auto_flip', flipToggle.checked ? '1' : '0'); } catch (_) { }
        });
    }
    const setTableMode = (enabled) => {
        gameSettings.tableMode = Boolean(enabled);
        if (tableToggle) tableToggle.checked = gameSettings.tableMode;
        if (menuTableToggle) menuTableToggle.checked = gameSettings.tableMode;
        try { localStorage.setItem('dfwchess_table_mode', gameSettings.tableMode ? '1' : '0'); } catch (_) { }
        syncTableModeUI();
        if (game) updateUI();
    };
    if (tableToggle) {
        tableToggle.checked = gameSettings.tableMode;
        tableToggle.addEventListener('change', () => setTableMode(tableToggle.checked));
    }
    if (menuTableToggle) {
        menuTableToggle.checked = gameSettings.tableMode;
        menuTableToggle.addEventListener('change', () => setTableMode(menuTableToggle.checked));
    }
    const syncEvalBarVisibility = () => {
        const visible = Boolean(gameSettings.showEvalBar);
        document.body.classList.toggle('hide-eval-bar', !visible);
        const modeSelect = document.getElementById('eval5-mode-select');
        const sideSelect = document.getElementById('eval5-side-select');
        if (modeSelect) modeSelect.disabled = !visible;
        if (sideSelect) sideSelect.disabled = !visible;
        document.getElementById('eval5-mode-setting-row')?.classList.toggle('is-disabled', !visible);
        document.getElementById('eval5-side-setting-row')?.classList.toggle('is-disabled', !visible);
        if (visible && game) updateProgressBar();
    };
    if (evalVisibleToggle) {
        evalVisibleToggle.checked = gameSettings.showEvalBar;
        evalVisibleToggle.addEventListener('change', () => {
            gameSettings.showEvalBar = evalVisibleToggle.checked;
            try { localStorage.setItem('dfwchess_eval_bar_visible', evalVisibleToggle.checked ? '1' : '0'); } catch (_) { }
            syncEvalBarVisibility();
        });
    }
    syncEvalBarVisibility();
    if (aiDelayToggle) {
        aiDelayToggle.checked = gameSettings.aiDelay;
        aiDelayToggle.addEventListener('change', () => {
            gameSettings.aiDelay = aiDelayToggle.checked;
            try { localStorage.setItem('dfwchess_ai_delay', aiDelayToggle.checked ? '1' : '0'); } catch (_) { }
        });
    }
    if (pieceStyleSelect) {
        pieceStyleSelect.value = boardConfig.style;
        pieceStyleSelect.addEventListener('change', () => {
            boardConfig.style = pieceStyleSelect.value === 'ascii' ? 'ascii' : 'png';
            try { localStorage.setItem('dfwchess_piece_style', boardConfig.style); } catch (_) { }
            if (game) {
                renderBoard();
                updateUI();
            }
        });
    }
    syncTableModeUI({ rerender: false });
}

function setupMenuListeners() {
    // Mode Selection
    elements.menu.inputs.mode.forEach(input => {
        input.addEventListener('change', (e) => {
            const previousMode = gameSettings.mode;
            gameSettings.mode = e.target.value;
            if (previousMode === 'p2p' && gameSettings.mode !== 'p2p' && !p2p.active) {
                resetP2PLobby({ closeConnection: true });
            }
            updateMenuVisibility();
        });
    });

    // Bot Selection
    elements.menu.inputs.bot.forEach(input => {
        input.addEventListener('change', (e) => {
            gameSettings.bot = e.target.value;
            applyBotUI();
        });
    });

    // Time Selection
    elements.menu.inputs.time.forEach(btn => {
        btn.addEventListener('click', () => selectTimeControl(btn.dataset.time));
    });
    elements.menu.inputs.customMin?.addEventListener('change', () => readCustomTimeInputs());
    elements.menu.inputs.customInc?.addEventListener('change', () => readCustomTimeInputs());

    // Difficulty Sliders (with estimated Elo)
    const updateDifficultyLabels = () => {
        if (elements.menu.difficultyLabel) {
            elements.menu.difficultyLabel.textContent = formatDifficultyLabel(gameSettings.difficulty);
        }
        if (elements.menu.aiWhiteLabel) {
            elements.menu.aiWhiteLabel.textContent = formatDifficultyLabel(gameSettings.aiDifficultyWhite);
        }
        if (elements.menu.aiBlackLabel) {
            elements.menu.aiBlackLabel.textContent = formatDifficultyLabel(gameSettings.aiDifficultyBlack);
        }
    };
    updateDifficultyLabels();

    // Main Slider
    if (elements.menu.inputs.difficulty) {
        elements.menu.inputs.difficulty.addEventListener('input', (e) => {
            gameSettings.difficulty = parseInt(e.target.value, 10);
            updateDifficultyLabels();
            if (gameSettings.bot === 'stockfish') {
                updateSelectedBotBanner();
                applyBotUI();
                const sfBadge = document.querySelector('#preset-bot-grid [data-bot-id="stockfish"] .bot-elo-badge');
                if (sfBadge) sfBadge.textContent = `Niv. ${gameSettings.difficulty}`;
            }
        });
    }

    // AI vs AI Sliders
    if (elements.menu.inputs.aiWhiteSlider) {
        elements.menu.inputs.aiWhiteSlider.addEventListener('input', (e) => {
            gameSettings.aiDifficultyWhite = parseInt(e.target.value, 10);
            updateDifficultyLabels();
            renderAiDuelUI();
        });
    }
    if (elements.menu.inputs.aiBlackSlider) {
        elements.menu.inputs.aiBlackSlider.addEventListener('input', (e) => {
            gameSettings.aiDifficultyBlack = parseInt(e.target.value, 10);
            updateDifficultyLabels();
            renderAiDuelUI();
        });
    }

    // Start Button
    elements.menu.startGame.addEventListener('click', () => {
        // Read Custom Time if selected
        readCustomTimeInputs();
        if (gameSettings.mode !== 'p2p') leaveP2PSession({ silent: true });
        elements.screens.menu.style.display = 'none';
        startGame();
    });
}

function selectTimeControl(timeControl, { persist = true } = {}) {
    const key = timeControl === 'custom' || Object.hasOwn(TIME_CONTROLS, timeControl) ? timeControl : 'standard';
    gameSettings.timeControl = key;
    elements.menu.inputs.time.forEach(b => b.classList.toggle('active', b.dataset.time === key));
    if (elements.menu.inputs.customInputs) {
        elements.menu.inputs.customInputs.style.display = key === 'custom' ? 'flex' : 'none';
    }
    if (persist) {
        try { localStorage.setItem('dfwchess_time_control', key); } catch (_) { }
    }
}

function readCustomTimeInputs() {
    if (gameSettings.timeControl === 'custom') {
        const minutes = parseInt(elements.menu.inputs.customMin.value, 10);
        const increment = parseInt(elements.menu.inputs.customInc.value, 10);
        gameSettings.customTime.minutes = Number.isFinite(minutes) ? Math.min(180, Math.max(0, minutes)) : 10;
        gameSettings.customTime.increment = Number.isFinite(increment) ? Math.min(60, Math.max(0, increment)) : 0;
        try {
            localStorage.setItem('dfwchess_custom_min', String(gameSettings.customTime.minutes));
            localStorage.setItem('dfwchess_custom_inc', String(gameSettings.customTime.increment));
        } catch (_) { }
    }
}

function updateMenuVisibility() {
    const mode = gameSettings.mode;
    const diffSection = elements.menu.sections.difficulty;
    const aiSection = elements.menu.sections.aiVsAi;
    const botSection = elements.menu.sections.bot;
    const humanOptionsSection = document.getElementById('human-options-section');
    const p2pSection = document.getElementById('p2p-section');

    if (mode === 'human') {
        diffSection.style.display = 'none';
        aiSection.style.display = 'none';
        if (botSection) botSection.style.display = 'none';
        if (humanOptionsSection) humanOptionsSection.style.display = 'block';
    } else if (mode === 'ai-vs-ai') {
        diffSection.style.display = 'none';
        aiSection.style.display = 'block';
        if (botSection) botSection.style.display = 'none';
        if (humanOptionsSection) humanOptionsSection.style.display = 'none';
        renderAiDuelUI();
    } else if (mode === 'p2p') {
        diffSection.style.display = 'none';
        aiSection.style.display = 'none';
        if (botSection) botSection.style.display = 'none';
        if (humanOptionsSection) humanOptionsSection.style.display = 'none';
    } else { // 'ai'
        const activeBot = getBotById(gameSettings.bot);
        diffSection.style.display = (activeBot && activeBot.id === 'stockfish') ? 'block' : 'none';
        aiSection.style.display = 'none';
        if (botSection) botSection.style.display = 'block';
        if (humanOptionsSection) humanOptionsSection.style.display = 'none';
    }

    if (p2pSection) p2pSection.style.display = mode === 'p2p' ? 'block' : 'none';
    // Connect presence/signalling as soon as the online lobby is opened.
    if (mode === 'p2p') ensureSignaling();
    // Online rooms have their own create/join actions; the classic Play button
    // would start an unconnected local game, so hide it in this mode.
    elements.menu.startGame.style.display = mode === 'p2p' ? 'none' : 'flex';
    syncTableModeUI({ rerender: false });
}

function initEngine() {
    try {
        if (typeof Worker !== 'undefined') {
            console.log('[Stockfish] Initializing engine worker...');
            gameState.stockfish = new Worker('stockfish-19-lite-single.js');

            gameState.stockfish.onmessage = (e) => {
                const msg = e.data;
                console.log('[Stockfish]', msg);

                if (msg === 'uciok') {
                    // UCI initialization complete, now ask if ready
                    console.log('[Stockfish] UCI OK, sending isready...');
                    gameState.stockfish.postMessage('isready');
                } else if (msg === 'readyok') {
                    gameState.isEngineReady = true;
                    console.log('[Stockfish] Engine is ready!');
                } else if (typeof msg === 'string' && msg.startsWith('info ')) {
                    if (gameState.engineStopInFlight || gameState.engineGeneration !== gameState.generation) return;
                    const parsed = parseMultiPVInfo(msg);
                    if (parsed) {
                        const existingIdx = gameState.engineCandidates.findIndex(c => c.multipv === parsed.multipv);
                        if (existingIdx >= 0) {
                            // Keep the deepest score for each PV line
                            if (parsed.depth >= gameState.engineCandidates[existingIdx].depth) {
                                gameState.engineCandidates[existingIdx] = parsed;
                            }
                        } else {
                            gameState.engineCandidates.push(parsed);
                        }
                    }
                } else if (typeof msg === 'string' && msg.startsWith('bestmove')) {
                    gameState.engineSearchActive = false;
                    if (gameState.engineStopInFlight) {
                        gameState.engineStopInFlight = false;
                        gameState.isEngineThinking = false;
                        gameState.engineFen = null;
                        gameState.engineCandidates = [];
                        checkEngineTurn();
                        return;
                    }
                    gameState.isEngineThinking = false;
                    const move = msg.split(' ')[1];
                    console.log('[Stockfish] Best move:', move);
                    onEngineMove(move);
                }
            };

            gameState.stockfish.onerror = (e) => {
                console.error('[Stockfish] Worker error:', e);
            };

            // Start UCI protocol
            gameState.stockfish.postMessage('uci');
        } else {
            console.error('[Stockfish] Web Workers not supported');
        }
    } catch (e) {
        console.error('[Stockfish] Init failed:', e);
    }
}

function startGame() {
    const online = isP2PGameActive();

    if (gameState.timerInterval) {
        clearInterval(gameState.timerInterval);
        gameState.timerInterval = null;
    }
    stopOnlineTicker();

    game.reset();
    gameState.isGameOver = false;
    gameState.resultDeclared = false;
    gameState.history = [];
    gameState.lastMove = null;
    gameState.selectedSquare = null;
    gameState.premove = null;
    gameState.annotations = { arrows: [], squares: [], hover: null };
    gameState.increment = 0;
    gameState.tenWarned = new Set();
    gameState.offlineLastTick = Date.now();
    if (gameState.stockfish && gameState.engineSearchActive && !gameState.engineStopInFlight) {
        gameState.engineStopInFlight = true;
        gameState.stockfish.postMessage('stop');
    }
    gameState.generation++;
    gameState.isEngineThinking = false;
    gameState.engineFen = null;
    gameState.engineCandidates = [];
    gameState.aiVsAiPaused = false;
    cancelBlunderCheck();
    cancelLaserEffect();

    if (online) {
        // Online clocks are created from the exact configuration both peers
        // received in the `start` message.
        p2p.clock = OnlineClock.fromConfig(p2p.config, Date.now());
        gameState.whiteTime = p2p.config.initialMs === -1 ? Infinity : p2p.config.initialMs / 1000;
        gameState.blackTime = gameState.whiteTime;
        gameState.increment = p2p.config.incrementMs / 1000;
        boardConfig.orientation = p2p.localColor === 'w' ? 'white' : 'black';
        hideBotQuip();
    } else {
        // Time Setup (offline modes)
        if (gameSettings.timeControl === 'custom') {
            const mins = gameSettings.customTime.minutes;
            const secs = mins > 0 ? mins * 60 : Infinity;
            gameState.whiteTime = secs;
            gameState.blackTime = secs;
            gameState.increment = mins > 0 ? gameSettings.customTime.increment : 0;
        } else {
            const preset = TIME_CONTROLS[gameSettings.timeControl] || TIME_CONTROLS.standard;
            const secs = preset.minutes === Infinity ? Infinity : preset.minutes * 60;
            gameState.whiteTime = secs;
            gameState.blackTime = secs;
            gameState.increment = preset.increment;
        }
        gameState.offlineLastTick = Date.now();

        // AI player color choice ('white' | 'random' | 'black')
        if (gameSettings.mode === 'ai') {
            if (gameSettings.aiPlayerColorChoice === 'random') {
                gameSettings.aiColor = Math.random() < 0.5 ? 'white' : 'black';
            } else if (gameSettings.aiPlayerColorChoice === 'black') {
                gameSettings.aiColor = 'white';
            } else {
                gameSettings.aiColor = 'black';
            }
        }

        // Orientation
        if (gameSettings.mode === 'ai' && gameSettings.aiColor === 'white') {
            boardConfig.orientation = 'black';
        } else {
            boardConfig.orientation = 'white';
        }
    }

    syncTableModeUI({ rerender: false });
    if (!online && gameSettings.mode === 'ai-vs-ai') {
        const wBot = getBotById(gameSettings.aiBotWhite);
        const bBot = getBotById(gameSettings.aiBotBlack);
        const wElo = wBot.id === 'stockfish' ? getDifficultyProfile(gameSettings.aiDifficultyWhite).elo : (wBot.rating || 1200);
        const bElo = bBot.id === 'stockfish' ? getDifficultyProfile(gameSettings.aiDifficultyBlack).elo : (bBot.rating || 1200);
        game.header('White', wBot.displayName, 'Black', bBot.displayName, 'WhiteElo', String(wElo), 'BlackElo', String(bElo));
    } else if (!online && gameSettings.mode === 'ai') {
        const bot = getBotById(gameSettings.bot);
        const botElo = bot.id === 'stockfish' ? getDifficultyProfile(gameSettings.difficulty).elo : (bot.rating || 1200);
        if (gameSettings.aiColor === 'white') {
            game.header('White', bot.displayName, 'Black', 'Vous', 'WhiteElo', String(botElo));
        } else {
            game.header('White', 'Vous', 'Black', bot.displayName, 'BlackElo', String(botElo));
        }
    }
    applyPlayerIdentityUI();
    renderBoard();
    updateUI();
    startTimer();
    updateControlsState();
    syncAiVsAiLiveBar();
    updateOnlineGameStatus();
    maybePrefetchHumanPosition();
    if (!online && gameSettings.mode === 'ai') {
        lastBotDialoguePly = -10;
        triggerBotDialogue('start', { force: true });
    } else if (!online && gameSettings.mode === 'ai-vs-ai') {
        lastBotDialoguePly = -10;
        triggerBotDialogue('start', { force: true, color: 'w' });
    }

    checkEngineTurn();
}

function startTimer() {
    if (gameState.timerInterval) {
        clearInterval(gameState.timerInterval);
        gameState.timerInterval = null;
    }

    if (isP2PGameActive()) {
        startOnlineTicker();
        return;
    }
    stopOnlineTicker();

    if (gameSettings.timeControl === 'unlimited') return;
    if (gameState.whiteTime === Infinity) return;

    // Timestamp-based, 100 ms tick: no drift when the tab is throttled and
    // tenths stay fluid under 20 seconds, like the online clock.
    gameState.offlineLastTick = Date.now();
    gameState.timerInterval = setInterval(() => {
        if (gameState.isGameOver) return;
        const now = Date.now();
        const elapsed = Math.max(0, (now - gameState.offlineLastTick) / 1000);
        gameState.offlineLastTick = now;

        if (game.turn() === 'w') {
            gameState.whiteTime = Math.max(0, gameState.whiteTime - elapsed);
            if (gameState.whiteTime <= 0) endGame('black', 'Temps épuisé');
        } else {
            gameState.blackTime = Math.max(0, gameState.blackTime - elapsed);
            if (gameState.blackTime <= 0) endGame('white', 'Temps épuisé');
        }
        updateTimerDisplay();
    }, 100);
}

function updateTimerDisplay() {
    const online = isP2PGameActive() && p2p.clock;
    let whiteMs, blackMs, turn, unlimited = false;

    if (online) {
        const rem = p2p.clock.remaining(Date.now());
        whiteMs = rem.whiteMs;
        blackMs = rem.blackMs;
        turn = rem.turn;
        unlimited = rem.unlimited;
    } else {
        turn = game.turn();
        unlimited = gameSettings.timeControl === 'unlimited' || gameState.whiteTime === Infinity;
        whiteMs = gameState.whiteTime === Infinity ? -1 : gameState.whiteTime * 1000;
        blackMs = gameState.blackTime === Infinity ? -1 : gameState.blackTime * 1000;
    }

    const format = (ms) => formatClock(ms);

    const bottomIsWhite = boardConfig.orientation === 'white';
    const bottomMs = bottomIsWhite ? whiteMs : blackMs;
    const topMs = bottomIsWhite ? blackMs : whiteMs;
    const bottomColor = bottomIsWhite ? 'w' : 'b';
    const topColor = bottomIsWhite ? 'b' : 'w';
    const active = !gameState.isGameOver;

    elements.timers.bottom.textContent = format(bottomMs);
    elements.timers.top.textContent = format(topMs);

    elements.timers.bottom.classList.toggle('active-turn', active && turn === bottomColor);
    elements.timers.top.classList.toggle('active-turn', active && turn === topColor);

    const lowThreshold = 20_000;
    elements.timers.bottom.classList.toggle('low', !unlimited && bottomMs >= 0 && bottomMs < lowThreshold);
    elements.timers.top.classList.toggle('low', !unlimited && topMs >= 0 && topMs < lowThreshold);

    // Audible warning once per side when it first drops under 10 seconds.
    if (active && !unlimited) {
        const activeMs = turn === 'w' ? whiteMs : blackMs;
        if (activeMs > 0 && activeMs <= 10_000 && !gameState.tenWarned.has(turn)) {
            gameState.tenWarned.add(turn);
            playSound('tenseconds');
        }
    }
}

function finalizeMove(from, to, promotion = 'q', source = 'human', remoteClock = null) {
    const online = isP2PGameActive();
    const movingColor = game.turn();

    if (online && source === 'human') {
        if (!p2p.connected) {
            showToast('Connexion interrompue : impossible de jouer ce coup.', 'error');
            return null;
        }
        if (movingColor !== p2p.localColor) return null;
        const rem = p2p.clock?.remaining(Date.now());
        if (rem && !rem.unlimited && rem[movingColor === 'w' ? 'whiteMs' : 'blackMs'] <= 0) {
            triggerOnlineFlag(movingColor);
            return null;
        }
    }
    if (online && source === 'remote' && movingColor !== p2p.remoteColor) return null;

    const fenBefore = game.fen();
    const plyBefore = gameState.history.length;

    const move = game.move({
        from: from,
        to: to,
        promotion: promotion
    });

    if (move) {
        if (online) {
            // The clock is updated before any broadcast so the `move` message
            // carries the exact remaining times (increment included).
            if (source === 'human') {
                const applied = p2p.clock.applyLocalMove(movingColor, Date.now());
                if (!applied.ok) {
                    game.undo();
                    if (applied.error === 'flagged') triggerOnlineFlag(movingColor);
                    return null;
                }
            } else if (source === 'remote') {
                p2p.clock.applyRemoteMove(movingColor, remoteClock || {}, Date.now());
            }
            clearOnlineFlagTimer();
            scheduleOnlineFlagCheck();
        } else {
            if (gameState.increment > 0 && gameSettings.timeControl !== 'unlimited' && gameState.whiteTime !== Infinity) {
                // Offline increment (seconds): White moved -> black's turn, etc.
                if (game.turn() === 'b') gameState.whiteTime += gameState.increment;
                else gameState.blackTime += gameState.increment;
            }
            // The clock keeps running across moves; only the reference point moves.
            gameState.offlineLastTick = Date.now();
        }

        if (gameSettings.soundEnabled) {
            let sound = 'move';
            if (move.flags.includes('k') || move.flags.includes('q')) sound = 'castle';
            else if (move.flags.includes('p')) sound = 'promote';
            else if (move.flags.includes('c') || move.flags.includes('e')) sound = 'capture';
            if (online && source === 'remote' && sound === 'move') sound = 'opponent';
            if (game.in_check()) sound = 'check';
            playSound(sound);
        }

        gameState.lastMove = move;
        gameState.history.push({ fen: game.fen(), move: move });
        gameState.selectedSquare = null;

        // Pass-and-play auto-rotation: the side to move stays at the bottom.
        // En mode « sur une table », les Blancs et les Noirs ne changent JAMAIS de côté :
        // seules les pièces pivotent à 180° vers le joueur dont c'est le tour.
        if (!online && source === 'human' && gameSettings.mode === 'human' && gameSettings.autoFlip && !gameSettings.tableMode) {
            boardConfig.orientation = game.turn() === 'w' ? 'white' : 'black';
            applyPlayerIdentityUI();
        }

        renderBoard();
        if (isTableModeActive()) syncTableModeTurnOrientation({ animate: true });
        updateUI();

        if (online && source === 'human') {
            const rem = p2p.clock.remaining(Date.now());
            sendP2P('move', {
                v: P2P_PROTOCOL_VERSION,
                gameId: p2p.gameId,
                ply: gameState.history.length,
                from,
                to,
                promotion: move.promotion || undefined,
                san: move.san,
                clock: { whiteMs: rem.whiteMs, blackMs: rem.blackMs }
            });
        }

        checkGameEnd();

        // Tour adverse terminé : on exécute le prémove préparé s'il est devenu légal.
        if (!gameState.isGameOver && gameState.premove) {
            maybeExecutePremove();
        } else if (gameState.isGameOver && gameState.premove) {
            gameState.premove = null;
            renderBoard();
        }

        if (source === 'human' && gameSettings.mode === 'ai' && !gameState.isGameOver) {
            scheduleBlunderCheck(fenBefore, game.fen(), move, movingColor, plyBefore + 1, gameState.generation);
        }

        if (!online && gameSettings.mode === 'ai' && !gameState.isGameOver) {
            if (move.piece === 'q' && move.captured === 'q') {
                triggerBotDialogue('queenTrade');
            } else if (source === 'engine' && move.piece === 'q' && gameState.history.length <= 14) {
                triggerBotDialogue('earlyQueen');
            } else if (source === 'engine' && game.in_check()) {
                triggerBotDialogue('check');
            } else if (source === 'engine' && (move.flags.includes('k') || move.flags.includes('q'))) {
                triggerBotDialogue('castle');
            }
        }

        if (!gameState.isGameOver) {
            maybePrefetchHumanPosition();
            checkEngineTurn();
        }
        return move;
    } else if (!online) {
        const targetPiece = game.get(to);
        if (targetPiece && targetPiece.color === game.turn()) {
            gameState.selectedSquare = to;
            renderBoard();
        } else {
            gameState.selectedSquare = null;
            renderBoard();
        }
    }
    return null;
}

function checkEngineTurn() {
    if (gameSettings.mode === 'human' || gameSettings.mode === 'p2p') return;
    if (!game || gameState.isGameOver || gameState.isEngineThinking || gameState.engineStopInFlight) return;
    if (gameSettings.mode === 'ai-vs-ai' && gameState.aiVsAiPaused) return;

    const turn = game.turn();
    let shouldPlay = false;
    let difficultyLevel = 1;
    let activeBotId = null;

    if (gameSettings.mode === 'ai-vs-ai') {
        shouldPlay = true;
        difficultyLevel = (turn === 'w') ? gameSettings.aiDifficultyWhite : gameSettings.aiDifficultyBlack;
        activeBotId = (turn === 'w') ? gameSettings.aiBotWhite : gameSettings.aiBotBlack;
    } else if (gameSettings.mode === 'ai') {
        // AI plays one color
        if ((gameSettings.aiColor === 'white' && turn === 'w') ||
            (gameSettings.aiColor === 'black' && turn === 'b')) {
            shouldPlay = true;
            difficultyLevel = gameSettings.difficulty;
            activeBotId = gameSettings.bot;
        }
    }

    if (shouldPlay) {
        if (!gameState.isEngineReady) {
            // Retry a few times or warn
            setTimeout(() => checkEngineTurn(), 500);
            return;
        }

        gameState.isEngineThinking = true;
        const generation = gameState.generation;
        const expectedFen = game.fen();
        const delay = gameSettings.mode === 'ai-vs-ai'
            ? (AI_VS_AI_SPEED_DELAYS[gameSettings.aiVsAiSpeed] ?? 420)
            : (gameSettings.aiDelay ? Math.random() * 500 + 500 : 100);

        setTimeout(() => {
            if (generation !== gameState.generation || !gameState.stockfish || gameState.engineStopInFlight) {
                gameState.isEngineThinking = false;
                return;
            }
            if (gameSettings.mode === 'ai-vs-ai' && gameState.aiVsAiPaused) {
                gameState.isEngineThinking = false;
                return;
            }
            if (expectedFen !== game.fen()) {
                gameState.isEngineThinking = false;
                return;
            }
            const activeBotObj = activeBotId ? getBotById(activeBotId) : null;
            const resolvedBot = (activeBotObj && activeBotObj.id !== 'stockfish')
                ? (activeBotObj.isCustom ? activeBotObj : getPresetBot(activeBotObj.id, window.Chess))
                : null;
            const profile = resolvedBot ? getEngineConfigForBot(resolvedBot, difficultyLevel) : getDifficultyProfile(difficultyLevel);
            gameState.engineFen = expectedFen;
            gameState.engineCandidates = [];
            gameState.engineDifficultyLevel = difficultyLevel;
            gameState.engineBot = resolvedBot;
            gameState.engineGeneration = generation;

            // Play preset/custom bot opening book immediately without waiting for Stockfish
            if (gameState.engineBot?.openingBook) {
                const legalMoves = game.moves({ verbose: true });
                const bookChoice = chooseBotMove({
                    candidates: [],
                    fallbackMove: null,
                    legalMoves,
                    fen: expectedFen,
                    level: difficultyLevel,
                    bot: gameState.engineBot,
                    ply: gameState.history.length,
                    ChessClass: window.Chess,
                    fenHistory: gameState.history.map(h => h.fen)
                });
                if (bookChoice.source === 'book' && bookChoice.uci) {
                    gameState.isEngineThinking = false;
                    gameState.engineFen = null;
                    const from = bookChoice.uci.substring(0, 2);
                    const to = bookChoice.uci.substring(2, 4);
                    const promo = bookChoice.uci.length > 4 ? bookChoice.uci[4] : 'q';
                    finalizeMove(from, to, promo, 'engine');
                    return;
                }
            }

            // Configure real Stockfish 19 strength separation (Skill Level + native UCI_Elo + MultiPV)
            const neededPV = gameState.engineBot?.specialMode
                ? Math.max(profile.multiPV, 10)
                : (gameState.engineBot?.style ? Math.max(profile.multiPV, 4) : profile.multiPV);
            if (profile.uciLimitStrength && profile.uciElo) {
                gameState.stockfish.postMessage('setoption name UCI_LimitStrength value true');
                gameState.stockfish.postMessage(`setoption name UCI_Elo value ${Math.max(1320, Math.min(3190, profile.uciElo))}`);
            } else {
                gameState.stockfish.postMessage('setoption name UCI_LimitStrength value false');
                gameState.stockfish.postMessage(`setoption name Skill Level value ${profile.skillLevel}`);
            }
            gameState.stockfish.postMessage(`setoption name MultiPV value ${neededPV}`);
            gameState.stockfish.postMessage(`position fen ${expectedFen}`);
            const movetimePart = profile.movetime ? ` movetime ${profile.movetime}` : '';
            gameState.engineSearchActive = true;
            gameState.stockfish.postMessage(`go depth ${profile.depth}${movetimePart}`);
        }, delay);
    }
}

function onEngineMove(moveString) {
    gameState.isEngineThinking = false;
    if (!moveString || isP2PGameActive()) return;
    // Ignore a late engine reply computed for a position that no longer exists
    // (new game, undo, mode switch).
    if (gameState.engineGeneration !== gameState.generation || !gameState.engineFen || gameState.engineFen !== game.fen()) {
        gameState.engineFen = null;
        gameState.engineCandidates = [];
        return;
    }

    const expectedFen = game.fen();
    const turnBeforeMove = game.turn();
    const legalMoves = game.moves({ verbose: true });
    const choice = chooseBotMove({
        candidates: gameState.engineCandidates,
        fallbackMove: moveString,
        legalMoves,
        fen: expectedFen,
        level: gameState.engineDifficultyLevel || gameSettings.difficulty,
        bot: gameState.engineBot,
        ply: gameState.history.length,
        ChessClass: window.Chess,
        fenHistory: gameState.history.map(h => h.fen)
    });

    gameState.engineFen = null;
    gameState.engineCandidates = [];
    const chosen = choice.uci || moveString;
    if (!chosen || chosen === '(none)' || chosen.length < 4) return;
    if (['blunder', 'random', 'special:blunder', 'special:selfmate'].includes(choice.source)) {
        triggerBotDialogue('botBlunder', { color: turnBeforeMove });
    } else if (choice.source === 'special:brilliant') {
        triggerBotDialogue('playerBlunder', { color: turnBeforeMove });
    }
    const from = chosen.substring(0, 2);
    const to = chosen.substring(2, 4);
    const promo = chosen.length > 4 ? chosen[4] : 'q';

    finalizeMove(from, to, promo, 'engine');
}

function saveAndAnalyze() {
    localStorage.setItem('reviewGamePGN', game.pgn());
    window.location.href = 'review.html';
}

function updateControlsState() {
    const hasHistory = gameState.history.length > 0;
    const online = isP2PGameActive();

    if (elements.controls.draw) elements.controls.draw.classList.toggle('hidden', !online);
    elements.controls.undo.disabled = gameState.isGameOver || online || (gameSettings.mode === 'ai-vs-ai') || !hasHistory;
    elements.controls.resign.disabled = gameState.isGameOver || (gameSettings.mode === 'ai-vs-ai') || (online && !p2p.connected);
    if (elements.controls.draw) {
        elements.controls.draw.disabled = gameState.isGameOver || !p2p.connected || p2p.drawLocal || p2p.drawRemote;
    }
    elements.controls.analyze.disabled = !hasHistory;
    elements.controls.export.disabled = !hasHistory;
    syncAiVsAiLiveBar();
}

// --- Interaction, Rendering, Utils (Keep mostly same but condensed) ---
let dragSource = null;
let draggedPieceEl = null;

function setupBoardInteractions() {
    const board = elements.board;
    board.addEventListener('mousedown', handleInputStart);
    document.addEventListener('mousemove', handleInputMove);
    document.addEventListener('mouseup', handleInputEnd);
    board.addEventListener('touchstart', (e) => handleInputStart(e.touches[0], e), { passive: false });
    document.addEventListener('touchmove', (e) => handleInputMove(e.touches[0], e), { passive: false });
    document.addEventListener('touchend', handleInputEnd);
    board.addEventListener('contextmenu', e => e.preventDefault());
    board.addEventListener('mousemove', handleBoardHover);
    board.addEventListener('mouseleave', handleBoardLeave);
    window.addEventListener('resize', () => renderAnnotations());
}

function isHumanTurnNow() {
    if (!game || gameState.isGameOver) return false;
    if (isP2PGameActive()) return p2p.connected && game.turn() === p2p.localColor;
    if (gameSettings.mode === 'human') return true;
    if (gameSettings.mode === 'ai') {
        const turn = game.turn();
        return (gameSettings.aiColor === 'black' && turn === 'w') ||
            (gameSettings.aiColor === 'white' && turn === 'b');
    }
    return false;
}

function getHumanColor() {
    if (isP2PGameActive()) return p2p.localColor;
    if (gameSettings.mode === 'ai') return gameSettings.aiColor === 'white' ? 'b' : 'w';
    if (gameSettings.mode === 'human' && game) return game.turn();
    return null;
}

// Prémove : le joueur humain prépare son coup pendant le tour adverse (IA ou P2P).
// Jamais en JcJ local (les deux joueurs sont devant le même plateau) ni en IA vs IA.
function canPremoveNow() {
    if (!game || gameState.isGameOver || gameState.resultDeclared) return false;
    if (isP2PGameActive()) {
        return p2p.connected && game.turn() === p2p.remoteColor;
    }
    if (gameSettings.mode === 'ai') {
        return game.turn() !== getHumanColor();
    }
    return false;
}

function clearPremove() {
    if (!gameState.premove) return;
    gameState.premove = null;
    renderBoard();
}

// Coups « pseudo-légaux » du joueur pour une prémove : on calcule sur une copie
// du plateau où c'est à lui de jouer (le trait réel reviendra après le coup adverse).
function getPremoveMoves(from) {
    if (!game || !from) return [];
    const piece = game.get(from);
    if (!piece || piece.color !== getHumanColor()) return [];
    const parts = game.fen().split(' ');
    parts[1] = piece.color;
    parts[3] = '-';
    try {
        const probe = new Chess(parts.join(' '));
        return probe.moves({ square: from, verbose: true });
    } catch (_) {
        return [];
    }
}

function attemptPremove(from, to) {
    if (!from || !to) return;
    const moves = getPremoveMoves(from);
    const match = moves.find(m => m.to === to);
    if (!match) {
        // Coup impossible : on annule la sélection et le prémove en attente.
        gameState.selectedSquare = null;
        gameState.premove = null;
        renderBoard();
        return;
    }
    gameState.premove = {
        from,
        to,
        promotion: match.flags.includes('p') ? 'q' : undefined
    };
    gameState.selectedSquare = null;
    playSound('premove');
    renderBoard();
}

// Appelé après le coup adverse : joue le prémove s'il est légal, sinon l'annule.
function maybeExecutePremove() {
    const pre = gameState.premove;
    if (!pre) return false;
    if (gameState.isGameOver || !isHumanTurnNow()) return false;
    gameState.premove = null;
    const legal = game.moves({ square: pre.from, verbose: true }).filter(m => m.to === pre.to);
    if (legal.length) {
        const chosen = legal.find(m => (m.promotion || 'q') === (pre.promotion || 'q')) || legal[0];
        const move = finalizeMove(pre.from, pre.to, chosen.promotion || 'q', 'human');
        if (move) return true;
    }
    playSound('illegal');
    renderBoard();
    return false;
}

// --- Annotations (flèches, surlignages) et survol : ordinateur uniquement ---
const SVG_NS = 'http://www.w3.org/2000/svg';
let annotDrag = null;

function annotationPointerEnabled() {
    return !window.matchMedia || !window.matchMedia('(pointer: coarse)').matches;
}

function squareCoordAtPoint(x, y) {
    const el = document.elementFromPoint(x, y);
    const sq = el && el.closest ? el.closest('.square') : null;
    return sq && sq.dataset.coord && elements.board.contains(sq) ? sq.dataset.coord : null;
}

function clearAnnotations({ hover = false } = {}) {
    const ann = gameState.annotations;
    if (!ann) return;
    const had = ann.arrows.length || ann.squares.length || (hover && ann.hover);
    ann.arrows = [];
    ann.squares = [];
    if (hover) ann.hover = null;
    if (had) renderAnnotations();
}

function annotationColorFromEvent(evt, isSquare = false) {
    if (evt?.shiftKey) return isSquare ? 'rgba(129, 182, 76, 0.78)' : 'rgba(129, 182, 76, 0.9)';
    if (evt?.ctrlKey) return isSquare ? 'rgba(235, 97, 80, 0.8)' : 'rgba(235, 97, 80, 0.9)';
    if (evt?.altKey) return isSquare ? 'rgba(93, 180, 230, 0.78)' : 'rgba(93, 180, 230, 0.9)';
    return isSquare ? 'rgba(235, 97, 80, 0.8)' : 'rgba(255, 194, 34, 0.9)';
}

function startAnnotationDrag(point, originalEvent) {
    if (!game || dragSource || !annotationPointerEnabled()) return;
    const coord = squareCoordAtPoint(point.clientX, point.clientY);
    if (!coord) return;
    if (originalEvent) originalEvent.preventDefault();
    annotDrag = {
        from: coord,
        to: coord,
        color: annotationColorFromEvent(originalEvent || point, false),
        squareColor: annotationColorFromEvent(originalEvent || point, true)
    };
    gameState.annotations.hover = null;
    renderAnnotations();
}

function finishAnnotationDrag(e) {
    const d = annotDrag;
    annotDrag = null;
    if (!d) return;
    const clientX = e.clientX || (e.changedTouches ? e.changedTouches[0].clientX : 0);
    const clientY = e.clientY || (e.changedTouches ? e.changedTouches[0].clientY : 0);
    const target = squareCoordAtPoint(clientX, clientY);
    const ann = gameState.annotations;
    const arrowColor = d.color || 'rgba(255, 194, 34, 0.9)';
    const squareColor = d.squareColor || 'rgba(235, 97, 80, 0.8)';
    if (target && target !== d.from) {
        const idx = ann.arrows.findIndex(a => a.from === d.from && a.to === target);
        if (idx >= 0) {
            if ((ann.arrows[idx].color || 'rgba(255, 194, 34, 0.9)') === arrowColor) {
                ann.arrows.splice(idx, 1);
            } else {
                ann.arrows[idx].color = arrowColor;
            }
        } else {
            ann.arrows.push({ from: d.from, to: target, color: arrowColor });
        }
    } else if (target && target === d.from) {
        const idx = ann.squares.findIndex(s => (typeof s === 'string' ? s : s.coord) === target);
        if (idx >= 0) {
            const existingColor = typeof ann.squares[idx] === 'string' ? 'rgba(235, 97, 80, 0.8)' : ann.squares[idx].color;
            if (existingColor === squareColor) ann.squares.splice(idx, 1);
            else ann.squares[idx] = { coord: target, color: squareColor };
        } else {
            ann.squares.push({ coord: target, color: squareColor });
        }
    }
    renderAnnotations();
}

function handleBoardHover(e) {
    if (!annotationPointerEnabled()) return;
    const ann = gameState.annotations;
    if (dragSource || annotDrag) {
        if (ann.hover) { ann.hover = null; renderAnnotations(); }
        return;
    }
    const coord = squareCoordAtPoint(e.clientX, e.clientY);
    if (coord === ann.hover) return;
    ann.hover = coord;
    renderAnnotations();
}

function handleBoardLeave() {
    if (annotDrag) return;
    const ann = gameState.annotations;
    if (ann.hover) {
        ann.hover = null;
        renderAnnotations();
    }
}

function coordToCell(coord) {
    const file = coord.charCodeAt(0) - 97;
    const rank = parseInt(coord[1], 10);
    const flipped = boardConfig.orientation === 'black';
    return {
        col: flipped ? 7 - file : file,
        row: flipped ? rank - 1 : 8 - rank
    };
}

function arrowPoints(from, to) {
    const a = coordToCell(from);
    const b = coordToCell(to);
    const geo = buildArrowPolygonPoints(a.col, a.row, b.col, b.row, { cellSize: 100 });
    return geo ? geo.pointsString : null;
}

function renderAnnotations() {
    const under = elements.board && elements.board.querySelector('svg.cc-arrows:not(.cc-arrows-top)');
    const top = elements.board && elements.board.querySelector('svg.cc-arrows-top');
    if (!under || !top) return;
    while (under.firstChild) under.removeChild(under.firstChild);
    while (top.firstChild) top.removeChild(top.firstChild);
    const ann = gameState.annotations;
    const add = (svg, tag, attrs) => {
        const el = document.createElementNS(SVG_NS, tag);
        Object.keys(attrs).forEach(k => el.setAttribute(k, attrs[k]));
        svg.appendChild(el);
        return el;
    };
    ann.squares.forEach(entry => {
        const coord = typeof entry === 'string' ? entry : entry.coord;
        const fill = typeof entry === 'string' ? 'rgba(235, 97, 80, 0.8)' : (entry.color || 'rgba(235, 97, 80, 0.8)');
        const { col, row } = coordToCell(coord);
        add(under, 'rect', {
            x: col * 100, y: row * 100, width: 100, height: 100,
            fill
        });
    });
    const drawArrow = (from, to, fill = 'rgba(255, 194, 34, 0.9)') => {
        if (!from || !to || from === to) return;
        const points = arrowPoints(from, to);
        if (!points) return;
        add(top, 'polygon', { points, fill });
    };
    ann.arrows.forEach(a => drawArrow(a.from, a.to, a.color || 'rgba(255, 194, 34, 0.9)'));
    if (annotDrag && annotDrag.to && annotDrag.to !== annotDrag.from) {
        drawArrow(annotDrag.from, annotDrag.to, annotDrag.color || 'rgba(255, 194, 34, 0.9)');
    }
    // Cadre de survol cyan (comme chess.com), masqué pendant un glisser.
    if (ann.hover && !dragSource && !annotDrag) {
        const { col, row } = coordToCell(ann.hover);
        const inset = 2.75;
        add(under, 'rect', {
            x: col * 100 + inset, y: row * 100 + inset,
            width: 100 - inset * 2, height: 100 - inset * 2,
            fill: 'none', stroke: '#42deff', 'stroke-width': 5.5,
            'stroke-linejoin': 'miter'
        });
    }
}

function handleInputStart(point, originalEvent) {
    if (!game || !point || gameState.isGameOver || gameSettings.mode === 'ai-vs-ai') return;

    // Pour la souris, le listener transmet directement l'événement comme `point`
    // (originalEvent est alors absent) ; pour le tactile, originalEvent est le TouchEvent.
    const evt = originalEvent || point;

    // Clic droit (souris uniquement) : flèche glissée ou surlignage de case.
    if (evt && evt.type === 'mousedown' && evt.button === 2) {
        startAnnotationDrag(point, evt);
        return;
    }
    if (evt && evt.button !== undefined && evt.button !== 0) return;

    const humanTurn = isHumanTurnNow();
    const premoveTurn = !humanTurn && canPremoveNow();
    if (!humanTurn && !premoveTurn) return;
    if (humanTurn && gameState.isEngineThinking) return;

    const turn = humanTurn ? game.turn() : getHumanColor();

    const squareEl = document.elementFromPoint(point.clientX, point.clientY)?.closest('.square');
    if (!squareEl) return;

    // Un clic gauche efface les annotations (flèches / cases surlignées).
    clearAnnotations();

    const coord = squareEl.dataset.coord;
    const piece = game.get(coord);

    if (piece && piece.color === turn) {
        if (originalEvent) originalEvent.preventDefault();
        dragSource = coord;
        gameState.selectedSquare = coord;
        highlightSquare(coord, true);
        showLegalMoves(coord);
        createDraggedPiece(piece, point.clientX, point.clientY);
    } else if (gameState.selectedSquare) {
        // Évite le clic synthétique après un appui tactile : sinon il tombe sur
        // la modale de promotion qui vient de s'ouvrir et la referme aussitôt.
        if (originalEvent) originalEvent.preventDefault();
        const selected = gameState.selectedSquare;
        if (humanTurn) attemptMove(selected, coord);
        else attemptPremove(selected, coord);
        clearDrag();
    } else if (!humanTurn && gameState.premove) {
        // Clic ailleurs pendant le tour adverse : annule le prémove en attente.
        clearPremove();
    }
}

function handleInputMove(point, originalEvent) {
    if (annotDrag) {
        if (originalEvent) originalEvent.preventDefault();
        const coord = squareCoordAtPoint(point.clientX, point.clientY);
        if (coord && coord !== annotDrag.to) {
            annotDrag.to = coord;
            renderAnnotations();
        }
        return;
    }
    if (!dragSource || !draggedPieceEl) return;
    if (originalEvent) originalEvent.preventDefault();
    updateDraggedPiece(point.clientX, point.clientY);
}

function handleInputEnd(e) {
    if (annotDrag) {
        finishAnnotationDrag(e);
        return;
    }
    if (e.type === 'mouseup' && e.button !== 0) return;
    if (!dragSource) return;
    const clientX = e.clientX || (e.changedTouches ? e.changedTouches[0].clientX : 0);
    const clientY = e.clientY || (e.changedTouches ? e.changedTouches[0].clientY : 0);
    const targetEl = document.elementFromPoint(clientX, clientY)?.closest('.square');

    if (targetEl && targetEl.dataset.coord !== dragSource) {
        attemptMove(dragSource, targetEl.dataset.coord);
    }
    clearDrag();
}

const PIECE_GLYPHS = {
    w: { k: '♔', q: '♕', r: '♖', b: '♗', n: '♘', p: '♙' },
    b: { k: '♚', q: '♛', r: '♜', b: '♝', n: '♞', p: '♟' }
};

function getPieceGlyph(piece) {
    return PIECE_GLYPHS[piece.color]?.[piece.type] || '';
}

function applyPieceAppearance(el, piece) {
    if (boardConfig.style === 'ascii') {
        el.classList.add('piece-ascii');
        el.style.backgroundImage = 'none';
        el.textContent = getPieceGlyph(piece);
    } else {
        el.classList.remove('piece-ascii');
        el.textContent = '';
        const code = (piece.color === 'w' ? 'w' : 'b') + piece.type;
        el.style.backgroundImage = `url('pieces/${code}.png')`;
    }
}

function createDraggedPiece(piece, x, y) {
    draggedPieceEl = document.createElement('div');
    draggedPieceEl.classList.add('piece', 'dragged-piece');
    applyPieceAppearance(draggedPieceEl, piece);
    if (boardConfig.style === 'ascii') draggedPieceEl.classList.add('dragged-ascii');
    document.body.appendChild(draggedPieceEl);
    updateDraggedPiece(x, y);
}

function updateDraggedPiece(x, y) {
    if (draggedPieceEl) {
        draggedPieceEl.style.left = x + 'px';
        draggedPieceEl.style.top = y + 'px';
    }
}

function clearDrag() {
    if (draggedPieceEl) { draggedPieceEl.remove(); draggedPieceEl = null; }
    dragSource = null;
}

function renderBoard() {
    const boardEl = elements.board;
    boardEl.innerHTML = '';
    const isFlipped = boardConfig.orientation === 'black';
    const rows = isFlipped ? [0, 1, 2, 3, 4, 5, 6, 7] : [7, 6, 5, 4, 3, 2, 1, 0];
    const cols = isFlipped ? [7, 6, 5, 4, 3, 2, 1, 0] : [0, 1, 2, 3, 4, 5, 6, 7];
    const files = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];

    // Prémove affiché : la pièce apparaît sur sa case d'arrivée, origine et
    // destination sont teintées en saumon (la pièce n'est pas réellement déplacée).
    const premove = gameState.premove;
    const premovePiece = premove ? game.get(premove.from) : null;
    const activePremove = premove && premovePiece && premovePiece.color === getHumanColor()
        ? premove
        : null;

    rows.forEach(r => {
        cols.forEach(c => {
            const square = document.createElement('div');
            const alg = files[c] + (r + 1);
            const isLight = (r + c) % 2 !== 0;
            const isPremoveSquare = activePremove && (alg === activePremove.from || alg === activePremove.to);
            square.className = `square ${isLight ? 'light' : 'dark'}${isPremoveSquare ? ' premove' : ''}`;
            square.dataset.coord = alg;

            // Coordinate labels - Premium styling
            if ((!isFlipped && c === 0) || (isFlipped && c === 7)) {
                const rank = document.createElement('span');
                rank.className = 'coord-label coord-rank';
                rank.innerText = r + 1;
                rank.style.cssText = `
                    position: absolute;
                    top: 3px;
                    left: 4px;
                    font-size: 11px;
                    font-weight: 600;
                    font-family: 'Inter', sans-serif;
                    opacity: 0.8;
                    color: ${isLight ? '#769656' : '#eeeed2'};
                    pointer-events: none;
                    z-index: 5;
                `;
                square.appendChild(rank);
            }
            if ((!isFlipped && r === 0) || (isFlipped && r === 7)) {
                const file = document.createElement('span');
                file.className = 'coord-label coord-file';
                file.innerText = files[c];
                file.style.cssText = `
                    position: absolute;
                    bottom: 2px;
                    right: 4px;
                    font-size: 11px;
                    font-weight: 600;
                    font-family: 'Inter', sans-serif;
                    opacity: 0.8;
                    color: ${isLight ? '#769656' : '#eeeed2'};
                    pointer-events: none;
                    z-index: 5;
                `;
                square.appendChild(file);
            }

            let piece = game.get(alg);
            if (activePremove) {
                if (alg === activePremove.from) piece = null;
                else if (alg === activePremove.to) piece = premovePiece;
            }
            if (piece) {
                const pDiv = document.createElement('div');
                pDiv.className = 'piece';
                applyPieceAppearance(pDiv, piece);
                square.appendChild(pDiv);
            }
            boardEl.appendChild(square);
        });
    });

    // Calques SVG des annotations : surlignages et survol sous les pièces,
    // flèches au-dessus (comme sur chess.com).
    if (annotationPointerEnabled()) {
        ['cc-arrows', 'cc-arrows cc-arrows-top'].forEach(cls => {
            const svg = document.createElementNS(SVG_NS, 'svg');
            svg.setAttribute('class', cls);
            svg.setAttribute('viewBox', '0 0 800 800');
            svg.setAttribute('preserveAspectRatio', 'none');
            svg.setAttribute('aria-hidden', 'true');
            boardEl.appendChild(svg);
        });
    }

    if (gameState.lastMove) {
        highlightSquare(gameState.lastMove.from, false, 'last-move');
        highlightSquare(gameState.lastMove.to, false, 'last-move');
    }
    if (gameState.selectedSquare) {
        highlightSquare(gameState.selectedSquare, false, 'selected');
        showLegalMoves(gameState.selectedSquare);
    }
    renderAnnotations();
}

function highlightSquare(coord, clean = false, className = 'selected') {
    if (clean) document.querySelectorAll('.square.selected').forEach(el => el.classList.remove('selected'));
    const sq = document.querySelector(`.square[data-coord="${coord}"]`);
    if (sq) sq.classList.add(className);
}

function showLegalMoves(source, movesOverride = null) {
    document.querySelectorAll('.square.highlight, .square.capture').forEach(el => el.classList.remove('highlight', 'capture'));
    let moves = movesOverride;
    if (!moves) {
        const piece = game.get(source);
        moves = (piece && piece.color !== game.turn())
            ? getPremoveMoves(source)
            : game.moves({ square: source, verbose: true });
    }
    moves.forEach(m => {
        const sq = document.querySelector(`.square[data-coord="${m.to}"]`);
        if (sq) sq.classList.add(m.flags.includes('c') || m.flags.includes('e') ? 'capture' : 'highlight');
    });
}

function attemptMove(from, to) {
    const piece = game.get(from);
    if (!piece) return;
    if (piece.color !== game.turn()) {
        // Tour adverse : le coup est préparé comme prémove.
        attemptPremove(from, to);
        return;
    }
    if (piece.type === 'p' && ((piece.color === 'w' && to[1] === '8') || (piece.color === 'b' && to[1] === '1'))) {
        showPromotionModal(piece.color, (promoType) => finalizeMove(from, to, promoType));
        return;
    }
    finalizeMove(from, to, 'q');
}

function playSound(type) {
    if (!gameSettings.soundEnabled) return;
    const soundMap = {
        'move': 'move-self.mp3', 'opponent': 'move-opponent.mp3', 'capture': 'capture.mp3', 'check': 'move-check.mp3',
        'castle': 'castle.mp3', 'promote': 'promote.mp3', 'start': 'game-start.mp3',
        'end': 'game-end.mp3', 'win': 'game-win.mp3', 'lose': 'game-lose.mp3',
        'draw': 'game-draw.mp3', 'illegal': 'illegal.mp3', 'click': 'click.mp3',
        'tenseconds': 'tenseconds.mp3', 'premove': 'premove.mp3',
        'drawoffer': 'drawoffer.mp3', 'decline': 'decline.mp3',
        'correct': 'correct.mp3', 'incorrect': 'incorrect.mp3',
        'event-start': 'event-start.mp3', 'event-end': 'event-end.mp3'
    };
    const audio = new Audio(`sounds/${soundMap[type] || type + '.mp3'}`);
    audio.play().catch(e => { });
}

function showPromotionModal(color, callback) {
    const modal = elements.screens.promotion;
    const container = modal.querySelector('.promotion-choices');
    container.innerHTML = '';
    const pieces = ['q', 'r', 'b', 'n'];
    const labels = { q: 'Dame', r: 'Tour', b: 'Fou', n: 'Cavalier' };
    pieces.forEach(p => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'promo-btn';
        btn.title = labels[p];
        btn.setAttribute('aria-label', labels[p]);
        const img = document.createElement('img');
        img.src = `pieces/${color === 'w' ? 'w' : 'b'}${p}.png`;
        img.alt = labels[p];
        btn.appendChild(img);
        btn.onclick = () => { modal.classList.add('hidden'); callback(p); };
        container.appendChild(btn);
    });
    modal.classList.remove('hidden');
}

function checkGameEnd() {
    if (!game.game_over() || gameState.resultDeclared) return;

    let winner = 'draw';
    let reason = 'Partie nulle';
    if (game.in_checkmate()) {
        winner = game.turn() === 'w' ? 'black' : 'white';
        reason = 'Échec et mat';
    } else if (game.in_stalemate()) {
        reason = 'Pat';
    } else if (game.insufficient_material()) {
        reason = 'Matériel insuffisant';
    } else if (game.in_threefold_repetition()) {
        reason = 'Triple répétition';
    } else if (game.in_draw()) {
        reason = 'Règle des 50 coups';
    }
    endGame(winner, reason);
}

function endGame(winner, reason, options = {}) {
    if (gameState.resultDeclared) return;
    gameState.resultDeclared = true;
    gameState.isGameOver = true;
    if (gameState.premove) {
        gameState.premove = null;
        renderBoard();
    }

    const online = isP2PGameActive();
    const resolved = resolveGameOutcome({
        winner,
        reason,
        mode: gameSettings.mode,
        aiColor: gameSettings.aiColor,
        isOnline: online,
        p2pLocalColor: p2p.localColor
    });

    if (gameState.timerInterval) {
        clearInterval(gameState.timerInterval);
        gameState.timerInterval = null;
    }
    stopOnlineTicker();

    if (online) {
        p2p.clock?.stop(Date.now());
        if (!options.remote && p2p.connected) {
            sendP2P('gameOver', {
                v: P2P_PROTOCOL_VERSION,
                gameId: p2p.gameId,
                winner: resolved.wireWinner,
                reason,
                ply: gameState.history.length
            });
        }
    }

    elements.status.text.textContent = resolved.statusText;
    elements.status.overlay.classList.remove('hidden');

    const title = elements.screens.end.querySelector('#end-title');
    const subtitle = elements.screens.end.querySelector('#end-reason');
    if (!online && gameSettings.mode === 'ai-vs-ai') {
        if (resolved.outcome === 'draw') {
            title.textContent = 'Partie nulle';
            title.classList.remove('is-victory', 'is-defeat', 'is-draw');
            title.classList.add('is-draw');
        } else {
            const winBot = getBotById(resolved.winner === 'w' ? gameSettings.aiBotWhite : gameSettings.aiBotBlack);
            title.textContent = `Victoire de ${winBot.displayName}`;
            title.classList.remove('is-victory', 'is-defeat', 'is-draw');
            title.classList.add('is-victory');
        }
    } else {
        title.textContent = resolved.title;
        title.classList.remove('is-victory', 'is-defeat', 'is-draw');
        if (resolved.outcome === 'win') title.classList.add('is-victory');
        else if (resolved.outcome === 'lose') title.classList.add('is-defeat');
        else if (resolved.outcome === 'draw') title.classList.add('is-draw');
    }
    subtitle.textContent = reason;

    const playAgainBtn = document.getElementById('modal-play-again');
    const rematchStatus = document.getElementById('rematch-status');
    const quickRematch = document.getElementById('quick-rematch');
    if (online) {
        p2p.lastResult = { winner: resolved.winner, reason };
        closeP2PModal(false);
        p2p.rematchLocal = false;
        p2p.rematchRemote = false;
        if (playAgainBtn) {
            playAgainBtn.disabled = !p2p.connected;
            playAgainBtn.innerHTML = '<i class="fas fa-redo"></i> Proposer une revanche';
        }
        if (quickRematch) quickRematch.disabled = !p2p.connected;
        if (rematchStatus) {
            rematchStatus.textContent = '';
            rematchStatus.classList.add('hidden');
        }
    } else if (playAgainBtn) {
        playAgainBtn.disabled = false;
        playAgainBtn.textContent = 'Rejouer';
        if (rematchStatus) rematchStatus.classList.add('hidden');
    }

    elements.screens.end.classList.remove('hidden');
    updateControlsState();
    updateOnlineGameStatus();
    playSound(resolved.sound);
    if (!online && gameSettings.mode === 'ai') {
        triggerBotDialogue(
            resolved.outcome === 'win' ? 'playerWin' : resolved.outcome === 'lose' ? 'botWin' : 'draw',
            { force: true }
        );
    } else if (!online && gameSettings.mode === 'ai-vs-ai') {
        if (resolved.outcome === 'draw') {
            triggerBotDialogue('draw', { force: true, color: 'w' });
        } else {
            triggerBotDialogue('botWin', { force: true, color: resolved.winner });
        }
    }
}

function toggleTheme() {
    document.body.classList.toggle('light-theme');
    localStorage.setItem('theme', document.body.classList.contains('light-theme') ? 'light' : 'dark');
}

function toggleModal(id, show) {
    const el = elements.screens[id];
    if (show) el.classList.remove('hidden'); else el.classList.add('hidden');
}

function resignGame() {
    if (gameState.isGameOver || gameSettings.mode === 'ai-vs-ai') return;

    if (isP2PGameActive()) {
        if (!p2p.connected) {
            showToast('Connexion interrompue : utilisez le bouton Quitter.', 'error');
            return;
        }
        openP2PModal({
            title: 'Abandonner la partie ?',
            text: 'Votre adversaire sera déclaré vainqueur immédiatement.',
            acceptText: 'Abandonner',
            declineText: 'Continuer',
            danger: true,
            onAccept: () => endGame(p2p.remoteColor, 'Abandon')
        });
        return;
    }

    let winner;
    if (gameSettings.mode === 'ai') winner = gameSettings.aiColor;
    else winner = game.turn() === 'w' ? 'black' : 'white';
    endGame(winner, 'Abandon');
}

function undoMove() {
    if (gameState.isGameOver || gameState.isEngineThinking || gameSettings.mode === 'ai-vs-ai' || isP2PGameActive()) return;
    const count = (gameSettings.mode === 'ai') ? 2 : 1;
    for (let i = 0; i < count; i++) {
        const move = game.undo();
        if (move) gameState.history.pop();
    }
    gameState.generation++;
    gameState.engineFen = null;
    cancelBlunderCheck();
    cancelLaserEffect();
    gameState.premove = null;
    gameState.selectedSquare = null;
    clearAnnotations();
    if (gameSettings.mode === 'human' && gameSettings.autoFlip && !gameSettings.tableMode) {
        boardConfig.orientation = game.turn() === 'w' ? 'white' : 'black';
    }
    applyPlayerIdentityUI();
    renderBoard();
    if (isTableModeActive()) syncTableModeTurnOrientation({ animate: true });
    updateUI();
    updateControlsState();
    checkEngineTurn();
}

function exportPGN() {
    if (!game || !gameState.history.length) return;
    const pgn = game.pgn();
    copyToClipboard(pgn)
        .then(() => showToast('PGN copié dans le presse-papiers.', 'success'))
        .catch(() => showToast('Copie impossible : le PGN a été téléchargé.', 'info'));

    try {
        const blob = new Blob([pgn], { type: 'application/x-chess-pgn;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        const date = new Date().toISOString().slice(0, 10);
        a.href = url;
        a.download = `dfwchess-${date}.pgn`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1500);
    } catch (_) { /* clipboard copy already attempted */ }
}

function syncDFWChessNativeWidget() {
    try {
        const plugin = window.Capacitor?.Plugins?.DFWWidget;
        if (!plugin?.updateWidget) return;
        const elo = localStorage.getItem('chess-player-rating') || '1200';
        const turn = (typeof game !== 'undefined' && game?.turn) ? game.turn() : 'w';
        const historyLen = (typeof game !== 'undefined' && game?.history) ? game.history().length : 0;
        const isOver = typeof gameState !== 'undefined' && Boolean(gameState?.isGameOver);
        const turnLabel = isOver
            ? 'Partie terminée'
            : (turn === 'b' ? 'Trait aux Noirs' : 'Trait aux Blancs');
        plugin.updateWidget({
            elo: String(elo),
            turnLabel,
            turnShort: turn === 'b' ? 'B' : 'W',
            movesCount: `${historyLen} coup${historyLen > 1 ? 's' : ''}`
        }).catch(() => {});
    } catch (_) {}
}

function updateUI() {
    updateTimerDisplay();
    updateMoveList();
    updateCapturedPieces();
    updateProgressBar();
    syncDFWChessNativeWidget();
}

function updateMoveList() {
    const list = elements.moveList;
    list.innerHTML = '';
    for (let i = 0; i < gameState.history.length; i += 2) {
        const white = gameState.history[i];
        const black = gameState.history[i + 1];
        const num = Math.floor(i / 2) + 1;
        const li = document.createElement('li');
        li.innerHTML = `<span class="move-num">${num}.</span><span class="move-ply">${white.move.san}</span>${black ? `<span class="move-ply">${black.move.san}</span>` : ''}`;
        list.appendChild(li);
    }
    const container = document.querySelector('.move-list-scroll');
    if (container) container.scrollTop = container.scrollHeight;
}

function updateCapturedPieces() {
    const counts = { 'p': 0, 'n': 0, 'b': 0, 'r': 0, 'q': 0, 'P': 0, 'N': 0, 'B': 0, 'R': 0, 'Q': 0 };
    // Count what's on board
    game.board().flat().forEach(p => { if (p) counts[p.color === 'w' ? p.type.toUpperCase() : p.type]++; });

    // Full set
    const needed = { 'p': 8, 'n': 2, 'b': 2, 'r': 2, 'q': 1, 'P': 8, 'N': 2, 'B': 2, 'R': 2, 'Q': 1 };

    // captured = needed - current
    const capturedW = {}; // White pieces captured (show to black)
    const capturedB = {}; // Black pieces captured (show to white)

    ['P', 'N', 'B', 'R', 'Q'].forEach(t => { capturedW[t] = Math.max(0, needed[t] - counts[t]); });
    ['p', 'n', 'b', 'r', 'q'].forEach(t => { capturedB[t] = Math.max(0, needed[t] - counts[t]); });

    const render = (containerId, items, isWhitePieces) => { // isWhitePieces = true means we are rendering captured WHITE pieces
        const el = document.getElementById(containerId);
        el.innerHTML = '';
        Object.entries(items).forEach(([type, count]) => {
            for (let i = 0; i < count; i++) {
                const img = document.createElement('img');
                img.src = `pieces/${isWhitePieces ? 'w' : 'b'}${type.toLowerCase()}.png`;
                el.appendChild(img);
            }
        });
    };

    // Top = Opponent. If orientation is white, Top is Black. Black captures White pieces.
    if (boardConfig.orientation === 'white') {
        render('captured-top', capturedW, true);
        render('captured-bottom', capturedB, false);
    } else {
        render('captured-top', capturedB, false);
        render('captured-bottom', capturedW, true);
    }
}

function updateProgressBar() {
    if (!game || !gameSettings.showEvalBar) return;
    liveAnalysisController?.setPosition(game.fen());
    const evalResult = evaluatePosition(game);
    if (evalBarController) {
        evalBarController.update(evalResult, { orientation: boardConfig.orientation });
        return;
    }
    const score = evalResult.white.total;
    const pct = 50 + (Math.max(-10, Math.min(10, score)) / 10) * 46;
    if (elements.progress.white) elements.progress.white.style.width = `${pct}%`;
    if (elements.progress.black) elements.progress.black.style.width = `${100 - pct}%`;
    const wrap = elements.progress.white?.parentElement;
    if (wrap) wrap.style.setProperty('--white-pct', `${pct}%`);
    if (elements.progress.score) {
        elements.progress.score.textContent = (score > 0 ? '+' : '') + Number(score).toFixed(1);
        elements.progress.score.style.opacity = 1;
    }
}

setTimeout(syncDFWChessNativeWidget, 1000);
document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') syncDFWChessNativeWidget();
});

// ===================================================================
// EVIL BOTS, BLUNDER EVALUATION & LASER EFFECT
// ===================================================================

const AI_BOTS = PRESET_BOT_MAP;

const EVAL_DEPTH = 8;
const BLUNDER_THRESHOLD = 150; // centipawns lost = stupid move
const EVAL_CACHE_LIMIT = 80;

const evaluator = {
    worker: null,
    ready: false,
    queue: [],
    active: null,
    cache: new Map(),
    lastScore: null
};

let blunderCheckSeq = 0;
let quipTimer = null;
let laserTimeout = null;
let audioCtx = null;
let lastBotDialoguePly = -10;
let activeBotTierFilter = 'all';
let activeDuelSide = 'white';
let activeDuelTierFilter = 'all';
let dnaModalState = { bot: null, category: 'all', query: '' };

// Bots that already revealed their corrupted face stay that way permanently.
let corruptedBots = {};
try {
    corruptedBots = JSON.parse(localStorage.getItem('corruptedBots') || '{}') || {};
} catch (_) {
    corruptedBots = {};
}

function saveCorruptedBots() {
    try {
        localStorage.setItem('corruptedBots', JSON.stringify(corruptedBots));
    } catch (_) { }
}

// ===================================================================
// CUSTOM BOTS STORAGE, UI & DIFFICULTY HELPERS
// ===================================================================

const CUSTOM_BOTS_KEY = 'dfwchess_custom_bots_v1';
let customBots = [];

function formatDifficultyLabel(level) {
    const p = getDifficultyProfile(level);
    return `${p.name} · ~${p.elo} Elo`;
}

function loadCustomBots() {
    try {
        const raw = localStorage.getItem(CUSTOM_BOTS_KEY);
        const parsed = raw ? JSON.parse(raw) : [];
        customBots = Array.isArray(parsed) ? parsed.filter(b => b && b.id && b.displayName) : [];
    } catch {
        customBots = [];
    }
    return customBots;
}

function saveCustomBots() {
    try {
        localStorage.setItem(CUSTOM_BOTS_KEY, JSON.stringify(customBots));
    } catch (e) {
        console.warn('[CustomBots] Unable to save to localStorage:', e);
    }
}

function getBotInitials(name) {
    const clean = String(name || '?').trim();
    const parts = clean.split(/[\s_-]+/).filter(Boolean);
    if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
    return clean.slice(0, 2).toUpperCase();
}

function escapeHtml(str) {
    return String(str ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
}

function syncDifficultySliderToLevel(level) {
    const safeLevel = Math.max(1, Math.min(10, Math.round(Number(level) || 4)));
    gameSettings.difficulty = safeLevel;
    const slider = elements.menu?.inputs?.difficulty || document.getElementById('difficulty-slider');
    if (slider) {
        slider.value = String(safeLevel);
        const min = Number(slider.min || 1), max = Number(slider.max || 10);
        const pct = max > min ? ((safeLevel - min) / (max - min)) * 100 : 0;
        slider.style.setProperty('--slider-pct', `${pct}%`);
    }
    const label = elements.menu?.difficultyLabel || document.getElementById('difficulty-name');
    if (label) {
        label.textContent = formatDifficultyLabel(safeLevel);
    }
}

function getBotById(id) {
    if (!id) return PRESET_BOT_MAP.stockfish;
    if (PRESET_BOT_MAP[id]) return PRESET_BOT_MAP[id];
    const custom = customBots.find(b => b.id === id);
    return custom || PRESET_BOT_MAP.stockfish;
}

function getTierColor(tier) {
    return BOT_TIERS.find(t => t.id === tier)?.color || '#81b64c';
}

function formatDnaValue(item) {
    if (item.value === null || item.value === undefined) return '—';
    if (item.unit === 'pct') return `${item.value}%`;
    if (item.unit === 'moves') return `${item.value} cps`;
    return String(item.value);
}

function renderPillarsHtml(pillars) {
    return (pillars || []).map(p => {
        const val = Math.max(0, Math.min(100, Number(p.value) || 0));
        return `
            <div class="cb-pillar">
                <div class="cb-pillar-head"><span>${escapeHtml(p.label)}</span><strong>${val}%</strong></div>
                <div class="cb-pillar-bar"><div class="cb-pillar-fill" style="width:${val}%;"></div></div>
            </div>
        `;
    }).join('');
}

function openBotDnaModal(bot) {
    const modal = document.getElementById('bot-dna-modal');
    if (!modal || !bot) return;
    dnaModalState = { bot, category: 'all', query: '' };
    const searchEl = document.getElementById('bot-dna-search');
    if (searchEl) searchEl.value = '';
    renderBotDnaModal();
    modal.classList.remove('hidden');
}

function renderBotDnaModal() {
    const { bot, category, query } = dnaModalState;
    if (!bot) return;
    const report = getBotAnalysisReport(bot);
    const titleEl = document.getElementById('bot-dna-modal-title');
    const headerEl = document.getElementById('bot-dna-header');
    const pillarsEl = document.getElementById('bot-dna-pillars');
    const catsEl = document.getElementById('bot-dna-cats');
    const gridEl = document.getElementById('bot-dna-grid');

    if (titleEl) {
        titleEl.innerHTML = `<i class="fas fa-dna"></i> ADN : ${escapeHtml(bot.displayName || bot.username)} (${report.totalPoints} pts)`;
    }
    if (headerEl) {
        const styleLbl = bot.style?.label || 'Adaptatif';
        headerEl.innerHTML = `
            <div><strong>${escapeHtml(bot.displayName || bot.username)}</strong> · ~${Number(bot.rating || 1200)} Elo</div>
            <div class="custom-bot-preview-badges">
                <span class="cb-badge cb-style">${escapeHtml(styleLbl)}</span>
                <span class="cb-badge cb-elo">Mat : ${escapeHtml(report.preferredMatePattern)}</span>
                <span class="cb-badge cb-count">${report.totalPoints} indicateurs</span>
            </div>
        `;
    }
    if (pillarsEl) pillarsEl.innerHTML = renderPillarsHtml(report.pillars);

    if (catsEl) {
        const allBtn = `<button type="button" class="bot-dna-cat-btn ${category === 'all' ? 'active' : ''}" data-dna-cat="all">Tous (${report.totalPoints})</button>`;
        const catBtns = report.categories.map(c =>
            `<button type="button" class="bot-dna-cat-btn ${category === c.id ? 'active' : ''}" data-dna-cat="${escapeHtml(c.id)}">${escapeHtml(c.label)} (${c.items.length})</button>`
        ).join('');
        catsEl.innerHTML = allBtn + catBtns;
        catsEl.querySelectorAll('[data-dna-cat]').forEach(btn => {
            btn.addEventListener('click', () => {
                dnaModalState.category = btn.getAttribute('data-dna-cat');
                renderBotDnaModal();
            });
        });
    }

    if (gridEl) {
        const q = query.trim().toLowerCase();
        const items = [];
        for (const cat of report.categories) {
            if (category !== 'all' && cat.id !== category) continue;
            for (const item of cat.items) {
                if (q && !item.label.toLowerCase().includes(q) && !item.description.toLowerCase().includes(q) && !cat.label.toLowerCase().includes(q)) continue;
                items.push({ ...item, catLabel: cat.label });
            }
        }
        gridEl.innerHTML = items.length
            ? items.map(item => `
                <div class="bot-dna-item">
                    <div class="bot-dna-item-top">
                        <span class="bot-dna-item-label">${escapeHtml(item.label)}</span>
                        <span class="bot-dna-item-val">${escapeHtml(formatDnaValue(item))}</span>
                    </div>
                    <div class="bot-dna-item-desc">${escapeHtml(item.description)}</div>
                </div>
            `).join('')
            : '<div class="custom-bot-status">Aucun indicateur ne correspond à la recherche.</div>';
    }
}

function updateSelectedBotBanner() {
    const bot = getBotById(gameSettings.bot);
    const nameEl = document.getElementById('selected-bot-name');
    const eloEl = document.getElementById('selected-bot-elo');
    const badgeEl = document.getElementById('selected-bot-badge');
    const bioEl = document.getElementById('selected-bot-bio');
    const traitsEl = document.getElementById('selected-bot-traits');
    const diffSection = elements.menu?.sections?.difficulty;

    const isStockfish = bot.id === 'stockfish';
    if (diffSection && gameSettings.mode === 'ai') {
        diffSection.style.display = isStockfish ? 'block' : 'none';
    }
    if (nameEl) nameEl.textContent = bot.displayName;
    if (eloEl) {
        const elo = isStockfish ? getDifficultyProfile(gameSettings.difficulty).elo : (bot.rating || 1200);
        eloEl.textContent = `~${elo} Elo`;
    }
    if (badgeEl) {
        badgeEl.textContent = bot.isCustom ? 'Custom' : (bot.badge || bot.style?.label || 'Bot');
    }
    if (bioEl) {
        bioEl.textContent = bot.bio || (
            bot.isCustom
                ? `Bot cloné depuis ${bot.platform === 'manual' ? 'création manuelle' : bot.platform} (${bot.gamesAnalyzed || 0} parties · ${bot.bookPositions || 0} positions book).`
                : ''
        );
    }
    if (traitsEl) {
        const pills = [];
        const whiteOp = bot.topWhiteOpenings?.[0]?.name;
        if (whiteOp) pills.push(`♟ ${whiteOp}`);
        const mateKey = bot.preferredMatePattern || bot.style?.preferredMatePattern;
        if (mateKey && MATE_PATTERN_LABELS[mateKey]) pills.push(`♚ ${MATE_PATTERN_LABELS[mateKey]}`);
        if (bot.style && Number.isFinite(bot.style.queenTradeAcceptance)) {
            const qa = Math.round(bot.style.queenTradeAcceptance * 100);
            pills.push(qa >= 68 ? `⇄ Trade Dame (${qa}%)` : qa <= 32 ? `♛ Garde Dame (${qa}%)` : `♛ Trade ${qa}%`);
        }
        traitsEl.innerHTML = pills.map(p => `<span class="selected-bot-trait-pill">${escapeHtml(p)}</span>`).join('');
    }
}

function renderPresetBotGrid() {
    const grid = document.getElementById('preset-bot-grid');
    if (!grid) return;

    if (activeBotTierFilter === 'custom') {
        grid.innerHTML = '';
        grid.classList.add('hidden');
        return;
    }

    const filtered = PRESET_BOTS.filter(b =>
        activeBotTierFilter === 'all' || b.tier === activeBotTierFilter
    );
    grid.classList.remove('hidden');
    grid.innerHTML = filtered.map(bot => {
        const checked = gameSettings.bot === bot.id ? 'checked' : '';
        const dotColor = bot.id === 'stockfish' ? '#81b64c' : getTierColor(bot.tier);
        const eloText = bot.id === 'stockfish'
            ? `Niv. ${gameSettings.difficulty}`
            : `${bot.rating}`;
        const showEvil = !bot.isCustom && (!!corruptedBots[bot.id] || gameSettings.evilAlways) && bot.evilImage;
        const imgSrc = showEvil ? bot.evilImage : bot.normalImage;
        const avatarHtml = imgSrc
            ? `<img src="${escapeHtml(imgSrc)}" alt="${escapeHtml(bot.displayName)}">`
            : `<span class="bot-avatar-initials">${escapeHtml(getBotInitials(bot.displayName))}</span>`;
        return `
            <label class="bot-option" data-bot-id="${escapeHtml(bot.id)}">
                <input type="radio" name="ai-bot" value="${escapeHtml(bot.id)}" ${checked}>
                <span class="bot-card">
                    <span class="bot-tier-dot" style="background:${dotColor};"></span>
                    <span class="bot-avatar">${avatarHtml}</span>
                    <span class="bot-name">${escapeHtml(bot.displayName)}</span>
                    <span class="bot-elo-badge">${escapeHtml(eloText)}</span>
                    <span class="bot-card-trait">${escapeHtml(bot.badge || '')}</span>
                </span>
            </label>
        `;
    }).join('');

    grid.querySelectorAll('input[name="ai-bot"]').forEach(input => {
        input.addEventListener('change', (e) => {
            gameSettings.bot = e.target.value;
            const bot = getBotById(gameSettings.bot);
            if (bot?.level && bot.id !== 'stockfish') syncDifficultySliderToLevel(bot.level);
            updateSelectedBotBanner();
            applyBotUI();
        });
    });
}

function renderCustomBotCards() {
    const list = document.getElementById('custom-bot-list');
    if (!list) return;

    const showCustom = activeBotTierFilter === 'all' || activeBotTierFilter === 'custom';
    if (!showCustom || customBots.length === 0) {
        list.innerHTML = '';
        list.classList.add('hidden');
        return;
    }

    list.classList.remove('hidden');
    list.innerHTML = customBots.map(bot => {
        const checked = gameSettings.bot === bot.id ? 'checked' : '';
        const avatarHtml = bot.normalImage
            ? `<img src="${escapeHtml(bot.normalImage)}" alt="${escapeHtml(bot.displayName)}">`
            : `<span class="bot-avatar-initials">${escapeHtml(getBotInitials(bot.displayName))}</span>`;
        const avatarStyle = bot.normalImage ? '' : ` style="background:${escapeHtml(bot.accentColor || '#81b64c')};"`;
        return `
            <label class="bot-option custom-bot-option" data-bot-id="${escapeHtml(bot.id)}">
                <input type="radio" name="ai-bot" value="${escapeHtml(bot.id)}" ${checked}>
                <span class="bot-card custom-bot-card">
                    <span class="bot-tier-dot" style="background:#9e7bdb;"></span>
                    <button type="button" class="custom-bot-delete-btn" data-delete-bot="${escapeHtml(bot.id)}" title="Supprimer ${escapeHtml(bot.displayName)}" aria-label="Supprimer ${escapeHtml(bot.displayName)}">&times;</button>
                    <span class="bot-avatar"${avatarStyle}>${avatarHtml}</span>
                    <span class="bot-name">${escapeHtml(bot.displayName)}</span>
                    <span class="bot-elo-badge">~${Number(bot.rating || 1200)}</span>
                    <span class="bot-card-trait">Custom</span>
                </span>
            </label>
        `;
    }).join('');

    list.querySelectorAll('input[name="ai-bot"]').forEach(input => {
        input.addEventListener('change', (e) => {
            gameSettings.bot = e.target.value;
            const bot = getBotById(gameSettings.bot);
            if (bot?.isCustom && bot.level) {
                syncDifficultySliderToLevel(bot.level);
            }
            updateSelectedBotBanner();
            applyBotUI();
        });
    });

    list.querySelectorAll('.custom-bot-delete-btn').forEach(btn => {
        btn.addEventListener('click', (e) => {
            e.preventDefault();
            e.stopPropagation();
            const id = btn.getAttribute('data-delete-bot');
            const target = customBots.find(b => b.id === id);
            if (!target) return;
            customBots = customBots.filter(b => b.id !== id);
            saveCustomBots();
            if (gameSettings.bot === id) {
                gameSettings.bot = 'stockfish';
            }
            if (gameSettings.aiBotWhite === id) gameSettings.aiBotWhite = 'stockfish';
            if (gameSettings.aiBotBlack === id) gameSettings.aiBotBlack = 'stockfish';
            renderPresetBotGrid();
            renderCustomBotCards();
            renderAiDuelUI();
            updateSelectedBotBanner();
            applyBotUI();
            if (typeof showToast === 'function') showToast(`Bot "${target.displayName}" supprimé.`, 'info');
        });
    });
}

function renderAiDuelSlot(side) {
    const botId = side === 'white' ? gameSettings.aiBotWhite : gameSettings.aiBotBlack;
    const stockfishLvl = side === 'white' ? gameSettings.aiDifficultyWhite : gameSettings.aiDifficultyBlack;
    const bot = getBotById(botId);
    const slotEl = document.getElementById(`ai-duel-slot-${side}`);
    const avEl = document.getElementById(`ai-duel-avatar-${side}`);
    const nameEl = document.getElementById(`ai-duel-name-${side}`);
    const metaEl = document.getElementById(`ai-duel-meta-${side}`);
    const lvlWrap = document.getElementById(`ai-${side}-level-wrap`);

    if (slotEl) {
        const isActive = activeDuelSide === side;
        slotEl.classList.toggle('active', isActive);
        slotEl.setAttribute('aria-pressed', String(isActive));
    }
    if (avEl) {
        if (bot.normalImage) {
            avEl.style.background = '';
            avEl.innerHTML = `<img src="${escapeHtml(bot.normalImage)}" alt="${escapeHtml(bot.displayName)}">`;
        } else {
            avEl.style.background = bot.accentColor || '#81b64c';
            avEl.innerHTML = `<span class="bot-avatar-initials">${escapeHtml(getBotInitials(bot.displayName))}</span>`;
        }
    }
    if (nameEl) nameEl.textContent = bot.displayName;
    if (metaEl) {
        const elo = bot.id === 'stockfish' ? `Niv. ${stockfishLvl}` : `${bot.rating}`;
        const badge = bot.isCustom ? 'Custom' : (bot.badge || bot.style?.label || 'Bot');
        metaEl.textContent = `${elo} · ${badge}`;
    }
    if (lvlWrap) {
        lvlWrap.classList.toggle('hidden', bot.id !== 'stockfish');
    }
}

function renderAiDuelUI() {
    const grid = document.getElementById('ai-duel-bot-grid');
    renderAiDuelSlot('white');
    renderAiDuelSlot('black');

    document.querySelectorAll('#ai-duel-speed .ai-duel-speed-btn').forEach(btn => {
        btn.classList.toggle('active', btn.dataset.speed === gameSettings.aiVsAiSpeed);
    });
    if (!grid) return;

    const allBots = [...PRESET_BOTS, ...customBots];
    const filtered = allBots.filter(b => {
        if (activeDuelTierFilter === 'all') return true;
        if (activeDuelTierFilter === 'custom') return Boolean(b.isCustom);
        return b.tier === activeDuelTierFilter;
    });

    if (filtered.length === 0) {
        grid.innerHTML = '<div class="custom-bot-status" style="grid-column:1/-1;text-align:center;">Aucun bot dans cette catégorie.</div>';
        return;
    }

    grid.innerHTML = filtered.map(bot => {
        const isW = gameSettings.aiBotWhite === bot.id;
        const isB = gameSettings.aiBotBlack === bot.id;
        const dotColor = bot.isCustom ? '#9e7bdb' : (bot.id === 'stockfish' ? '#81b64c' : getTierColor(bot.tier));
        const eloText = bot.id === 'stockfish'
            ? `Niv. ${activeDuelSide === 'white' ? gameSettings.aiDifficultyWhite : gameSettings.aiDifficultyBlack}`
            : `${bot.rating}`;
        const avatarHtml = bot.normalImage
            ? `<img src="${escapeHtml(bot.normalImage)}" alt="${escapeHtml(bot.displayName)}">`
            : `<span class="bot-avatar-initials">${escapeHtml(getBotInitials(bot.displayName))}</span>`;
        const avatarStyle = bot.normalImage ? '' : ` style="background:${escapeHtml(bot.accentColor || '#81b64c')};"`;
        const badges = (isW || isB)
            ? `<span class="ai-duel-pick-badges">${isW ? '<span class="ai-duel-pick-badge is-w">B</span>' : ''}${isB ? '<span class="ai-duel-pick-badge is-b">N</span>' : ''}</span>`
            : '';
        return `
            <button type="button" class="bot-card${isW ? ' is-selected-white' : ''}${isB ? ' is-selected-black' : ''}" data-duel-bot-id="${escapeHtml(bot.id)}">
                <span class="bot-tier-dot" style="background:${dotColor};"></span>
                ${badges}
                <span class="bot-avatar"${avatarStyle}>${avatarHtml}</span>
                <span class="bot-name">${escapeHtml(bot.displayName)}</span>
                <span class="bot-elo-badge">${escapeHtml(eloText)}</span>
                <span class="bot-card-trait">${escapeHtml(bot.isCustom ? 'Custom' : (bot.badge || ''))}</span>
            </button>
        `;
    }).join('');

    grid.querySelectorAll('[data-duel-bot-id]').forEach(btn => {
        btn.addEventListener('click', () => {
            const id = btn.getAttribute('data-duel-bot-id');
            if (activeDuelSide === 'white') gameSettings.aiBotWhite = id;
            else gameSettings.aiBotBlack = id;
            renderAiDuelUI();
        });
    });
}

function syncAiVsAiLiveBar() {
    const bar = document.getElementById('ai-vs-ai-live-bar');
    if (!bar) return;
    const isArena = gameSettings.mode === 'ai-vs-ai' && !isP2PGameActive();
    bar.classList.toggle('hidden', !isArena);
    if (!isArena) return;

    const pauseBtn = document.getElementById('ai-vs-ai-pause-btn');
    if (pauseBtn) {
        pauseBtn.classList.toggle('is-paused', gameState.aiVsAiPaused);
        pauseBtn.innerHTML = gameState.aiVsAiPaused
            ? '<i class="fas fa-play" aria-hidden="true"></i><span>Reprendre</span>'
            : '<i class="fas fa-pause" aria-hidden="true"></i><span>Pause</span>';
    }
    document.querySelectorAll('#ai-vs-ai-live-bar .ai-live-speed-btn').forEach(btn => {
        btn.classList.toggle('active', btn.dataset.aiSpeed === gameSettings.aiVsAiSpeed);
    });
}

function initAiDuelUI() {
    document.getElementById('ai-duel-slot-white')?.addEventListener('click', () => {
        activeDuelSide = 'white';
        renderAiDuelUI();
    });
    document.getElementById('ai-duel-slot-black')?.addEventListener('click', () => {
        activeDuelSide = 'black';
        renderAiDuelUI();
    });
    document.getElementById('ai-duel-swap-btn')?.addEventListener('click', () => {
        const tmpBot = gameSettings.aiBotWhite;
        gameSettings.aiBotWhite = gameSettings.aiBotBlack;
        gameSettings.aiBotBlack = tmpBot;
        const tmpLvl = gameSettings.aiDifficultyWhite;
        gameSettings.aiDifficultyWhite = gameSettings.aiDifficultyBlack;
        gameSettings.aiDifficultyBlack = tmpLvl;
        renderAiDuelUI();
    });
    document.getElementById('ai-duel-random-btn')?.addEventListener('click', () => {
        const pool = [...PRESET_BOTS, ...customBots];
        if (pool.length === 0) return;
        const i1 = Math.floor(Math.random() * pool.length);
        let i2 = Math.floor(Math.random() * pool.length);
        if (pool.length > 1 && i2 === i1) i2 = (i1 + 1) % pool.length;
        gameSettings.aiBotWhite = pool[i1].id;
        gameSettings.aiBotBlack = pool[i2].id;
        renderAiDuelUI();
    });
    document.querySelectorAll('#ai-duel-tier-tabs .bot-tier-tab').forEach(btn => {
        btn.addEventListener('click', () => {
            activeDuelTierFilter = btn.dataset.tier || 'all';
            document.querySelectorAll('#ai-duel-tier-tabs .bot-tier-tab').forEach(b =>
                b.classList.toggle('active', b === btn)
            );
            renderAiDuelUI();
        });
    });
    document.querySelectorAll('#ai-duel-speed .ai-duel-speed-btn').forEach(btn => {
        btn.addEventListener('click', () => {
            gameSettings.aiVsAiSpeed = btn.dataset.speed || 'normal';
            renderAiDuelUI();
            syncAiVsAiLiveBar();
        });
    });
    document.getElementById('ai-duel-open-custom-btn')?.addEventListener('click', () => {
        document.getElementById('open-custom-bot-btn')?.click();
    });
    document.getElementById('ai-vs-ai-pause-btn')?.addEventListener('click', () => {
        gameState.aiVsAiPaused = !gameState.aiVsAiPaused;
        syncAiVsAiLiveBar();
        if (!gameState.aiVsAiPaused) checkEngineTurn();
    });
    document.querySelectorAll('#ai-vs-ai-live-bar .ai-live-speed-btn').forEach(btn => {
        btn.addEventListener('click', () => {
            gameSettings.aiVsAiSpeed = btn.dataset.aiSpeed || 'normal';
            renderAiDuelUI();
            syncAiVsAiLiveBar();
        });
    });
    document.getElementById('ai-vs-ai-dna-white')?.addEventListener('click', () => {
        openBotDnaModal(getBotById(gameSettings.aiBotWhite));
    });
    document.getElementById('ai-vs-ai-dna-black')?.addEventListener('click', () => {
        openBotDnaModal(getBotById(gameSettings.aiBotBlack));
    });
    renderAiDuelUI();
}

function initCustomBotsUI() {
    loadCustomBots();
    renderPresetBotGrid();
    renderCustomBotCards();
    initAiDuelUI();
    updateSelectedBotBanner();

    // Color selector ('white' | 'random' | 'black')
    document.querySelectorAll('input[name="ai-player-color"]').forEach(input => {
        input.addEventListener('change', (e) => {
            gameSettings.aiPlayerColorChoice = e.target.value;
        });
    });

    // Tier filter tabs
    document.querySelectorAll('#bot-tier-tabs .bot-tier-tab').forEach(btn => {
        btn.addEventListener('click', () => {
            activeBotTierFilter = btn.dataset.tier || 'all';
            document.querySelectorAll('#bot-tier-tabs .bot-tier-tab').forEach(b =>
                b.classList.toggle('active', b === btn)
            );
            renderPresetBotGrid();
            renderCustomBotCards();
        });
    });

    // Inspect selected bot DNA (132 pts)
    document.getElementById('inspect-selected-bot-btn')?.addEventListener('click', () => {
        openBotDnaModal(getBotById(gameSettings.bot));
    });
    document.getElementById('bot-dna-search')?.addEventListener('input', (e) => {
        dnaModalState.query = e.target.value || '';
        renderBotDnaModal();
    });

    const modal = document.getElementById('custom-bot-modal');
    const openBtn = document.getElementById('open-custom-bot-btn');
    const usernameInput = document.getElementById('custom-bot-username');
    const maxGamesSelect = document.getElementById('custom-bot-max-games');
    const analyzeBtn = document.getElementById('custom-bot-analyze-btn');
    const pgnUserInput = document.getElementById('custom-bot-pgn-user');
    const pgnTextInput = document.getElementById('custom-bot-pgn-text');
    const pgnBtn = document.getElementById('custom-bot-pgn-btn');
    const manualBtn = document.getElementById('custom-bot-manual-btn');
    const statusEl = document.getElementById('custom-bot-status');
    const previewEl = document.getElementById('custom-bot-preview');
    const previewAvatar = document.getElementById('custom-bot-preview-avatar');
    const previewTitle = document.getElementById('custom-bot-preview-title');
    const previewElo = document.getElementById('custom-bot-preview-elo');
    const previewLevel = document.getElementById('custom-bot-preview-level');
    const previewStyle = document.getElementById('custom-bot-preview-style');
    const previewCount = document.getElementById('custom-bot-preview-count');
    const previewPillars = document.getElementById('custom-bot-preview-pillars');
    const previewStats = document.getElementById('custom-bot-preview-stats');
    const previewOpenings = document.getElementById('custom-bot-preview-openings');
    const nameInput = document.getElementById('custom-bot-name-input');
    const saveBtn = document.getElementById('custom-bot-save-btn');
    const openDnaBtn = document.getElementById('custom-bot-open-dna-btn');

    if (!modal || !openBtn) return;

    // Mode tabs inside studio modal
    modal.querySelectorAll('.cb-mode-tab').forEach(tab => {
        tab.addEventListener('click', () => {
            const mode = tab.dataset.cbMode;
            modal.querySelectorAll('.cb-mode-tab').forEach(t => t.classList.toggle('active', t === tab));
            document.getElementById('cb-pane-import')?.classList.toggle('hidden', mode !== 'import');
            document.getElementById('cb-pane-pgn')?.classList.toggle('hidden', mode !== 'pgn');
            document.getElementById('cb-pane-manual')?.classList.toggle('hidden', mode !== 'manual');
        });
    });

    // Live slider labels for manual builder
    const bindRangeLabel = (id, suffix = '') => {
        const el = document.getElementById(id);
        const lbl = document.getElementById(`${id}-val`);
        if (el && lbl) {
            const sync = () => { lbl.textContent = `${el.value}${suffix}`; };
            sync();
            el.addEventListener('input', sync);
        }
    };
    bindRangeLabel('cb-m-elo', '');
    bindRangeLabel('cb-m-blunder', '%');
    bindRangeLabel('cb-m-agg', '%');
    bindRangeLabel('cb-m-trade', '%');
    bindRangeLabel('cb-m-qtrade', '%');
    bindRangeLabel('cb-m-eq', '%');
    bindRangeLabel('cb-t-elo', '');
    bindRangeLabel('cb-t-blunder', '%');
    bindRangeLabel('cb-t-agg', '%');
    bindRangeLabel('cb-t-trade', '%');
    bindRangeLabel('cb-t-qtrade', '%');
    bindRangeLabel('cb-t-book', '%');

    let pendingBot = null;

    const setStatus = (msg, kind = 'info') => {
        if (!statusEl) return;
        statusEl.textContent = msg;
        statusEl.classList.remove('hidden', 'is-error', 'is-success');
        if (kind === 'error') statusEl.classList.add('is-error');
        if (kind === 'success') statusEl.classList.add('is-success');
    };

    const syncTuneControls = (bot) => {
        const setVal = (id, val, suffix = '') => {
            const el = document.getElementById(id);
            const lbl = document.getElementById(`${id}-val`);
            if (el) el.value = String(val);
            if (lbl) lbl.textContent = `${val}${suffix}`;
        };
        setVal('cb-t-elo', Math.round(bot.rating || 1200));
        setVal('cb-t-blunder', Math.round((bot.style?.blunderRate ?? 0.08) * 100), '%');
        setVal('cb-t-agg', Math.round((bot.style?.aggression ?? 0.5) * 100), '%');
        setVal('cb-t-trade', Math.round((bot.style?.tradeTendency ?? 0.5) * 100), '%');
        setVal('cb-t-qtrade', Math.round((bot.style?.queenTradeAcceptance ?? 0.5) * 100), '%');
        setVal('cb-t-book', Math.round((bot.bookAdherence ?? 0.88) * 100), '%');
        const mateSel = document.getElementById('cb-t-mate');
        if (mateSel) mateSel.value = bot.preferredMatePattern || bot.style?.preferredMatePattern || 'mixed';
    };

    const renderPreview = (bot, syncSliders = true) => {
        pendingBot = bot;
        const report = getBotAnalysisReport(bot);
        const platformName = bot.platform === 'lichess' ? 'Lichess' : bot.platform === 'pgn' ? 'PGN' : bot.platform === 'manual' ? 'Manuel' : 'Chess.com';
        if (previewTitle) previewTitle.textContent = `${bot.displayName} (${platformName})`;
        if (previewElo) previewElo.textContent = `~${bot.rating} Elo`;
        if (previewLevel) previewLevel.textContent = `Niveau ${bot.level}`;
        if (previewStyle) previewStyle.textContent = bot.style?.label || 'Équilibré';
        if (previewCount) previewCount.textContent = `${report.totalPoints} pts`;
        if (previewAvatar) {
            if (bot.normalImage) {
                previewAvatar.style.background = '';
                previewAvatar.innerHTML = `<img src="${escapeHtml(bot.normalImage)}" alt="${escapeHtml(bot.displayName)}">`;
            } else {
                previewAvatar.style.background = bot.accentColor || '#5db4e6';
                previewAvatar.innerHTML = `<span class="bot-avatar-initials">${escapeHtml(getBotInitials(bot.displayName))}</span>`;
            }
        }
        if (previewPillars) previewPillars.innerHTML = renderPillarsHtml(report.pillars);
        if (previewStats) {
            const pts = bot.analysisPoints || {};
            previewStats.innerHTML = `
                <div class="custom-bot-stat"><div class="custom-bot-stat-val">${bot.gamesAnalyzed || 0}</div><div class="custom-bot-stat-lbl">Parties</div></div>
                <div class="custom-bot-stat"><div class="custom-bot-stat-val">${bot.bookPositions || 0}</div><div class="custom-bot-stat-lbl">Positions book</div></div>
                <div class="custom-bot-stat"><div class="custom-bot-stat-val">${Number(pts.blunderRateOverall ?? 0)}%</div><div class="custom-bot-stat-lbl">Blunders</div></div>
                <div class="custom-bot-stat"><div class="custom-bot-stat-val">${Number(pts.overallTradeRate ?? 0)}%</div><div class="custom-bot-stat-lbl">Échanges</div></div>
                <div class="custom-bot-stat"><div class="custom-bot-stat-val">${Number(pts.queenTradeAcceptanceRate ?? 50)}%</div><div class="custom-bot-stat-lbl">Trade Dame</div></div>
                <div class="custom-bot-stat"><div class="custom-bot-stat-val">${escapeHtml(report.preferredMatePattern)}</div><div class="custom-bot-stat-lbl">Mat préféré</div></div>
            `;
        }
        if (previewOpenings) {
            const wList = (bot.topWhiteOpenings || []).map(o => `${o.name} (${o.count})`).join(', ') || 'Variées';
            const bList = (bot.topBlackOpenings || []).map(o => `${o.name} (${o.count})`).join(', ') || 'Variées';
            previewOpenings.innerHTML = `
                <div><strong>Blancs :</strong> ${escapeHtml(wList)}</div>
                <div><strong>Noirs :</strong> ${escapeHtml(bList)}</div>
            `;
        }
        if (syncSliders) syncTuneControls(bot);
        if (nameInput && syncSliders) nameInput.value = bot.displayName;
        previewEl?.classList.remove('hidden');
    };

    const applyFineTune = () => {
        if (!pendingBot) return;
        const updated = applyStyleOverridesToBot(pendingBot, {
            rating: Number(document.getElementById('cb-t-elo')?.value),
            blunderPct: Number(document.getElementById('cb-t-blunder')?.value),
            aggressionPct: Number(document.getElementById('cb-t-agg')?.value),
            tradePct: Number(document.getElementById('cb-t-trade')?.value),
            queenTradeAcceptPct: Number(document.getElementById('cb-t-qtrade')?.value),
            bookAdherence: Number(document.getElementById('cb-t-book')?.value) / 100,
            preferredMatePattern: document.getElementById('cb-t-mate')?.value
        });
        renderPreview(updated, false);
    };
    ['cb-t-elo', 'cb-t-blunder', 'cb-t-agg', 'cb-t-trade', 'cb-t-qtrade', 'cb-t-book', 'cb-t-mate'].forEach(id => {
        document.getElementById(id)?.addEventListener('input', applyFineTune);
        document.getElementById(id)?.addEventListener('change', applyFineTune);
    });

    openDnaBtn?.addEventListener('click', () => {
        if (pendingBot) openBotDnaModal(pendingBot);
    });

    openBtn.addEventListener('click', () => {
        modal.classList.remove('hidden');
        if (usernameInput) setTimeout(() => usernameInput.focus(), 50);
    });

    const runAnalysis = async () => {
        const username = (usernameInput?.value || '').trim();
        if (!username) {
            setStatus('Entrez un pseudo Chess.com ou Lichess.', 'error');
            return;
        }
        const platform = document.querySelector('input[name="custom-bot-platform"]:checked')?.value || 'chesscom';
        const maxGames = parseInt(maxGamesSelect?.value || '50', 10) || 50;

        pendingBot = null;
        previewEl?.classList.add('hidden');
        if (analyzeBtn) {
            analyzeBtn.disabled = true;
            analyzeBtn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Analyse (132 pts)...';
        }

        try {
            const fetched = platform === 'lichess'
                ? await fetchLichessProfileAndGames(username, maxGames, msg => setStatus(msg))
                : await fetchChesscomProfileAndGames(username, maxGames, msg => setStatus(msg));

            if (!fetched.games || fetched.games.length === 0) {
                throw new Error('Aucune partie trouvée pour ce compte.');
            }

            setStatus(`Analyse approfondie de ${fetched.games.length} parties (${ANALYSIS_POINTS_CATALOG.length} points)...`);
            const analysis = analyzePlayerGames({
                username: fetched.username,
                platform: fetched.platform,
                games: fetched.games,
                ChessClass: window.Chess,
                avatarUrl: fetched.avatarUrl,
                ratingOverride: fetched.ratingOverride
            });
            const bot = buildCustomBotFromAnalysis(analysis, analysis.username);
            renderPreview(bot, true);
            setStatus(`Profil cloné avec succès (${analysis.gamesAnalyzed} parties · ${analysis.analysisCount} points d’analyse).`, 'success');
        } catch (err) {
            setStatus(err?.message || 'Erreur lors de l’import du joueur.', 'error');
        } finally {
            if (analyzeBtn) {
                analyzeBtn.disabled = false;
                analyzeBtn.innerHTML = '<i class="fas fa-download"></i> Importer et analyser (132 pts)';
            }
        }
    };

    const runPgnAnalysis = () => {
        const username = (pgnUserInput?.value || '').trim();
        const rawPgn = (pgnTextInput?.value || '').trim();
        if (!username || !rawPgn) {
            setStatus('Renseignez le pseudo exact et collez au moins un PGN.', 'error');
            return;
        }
        try {
            const games = parseMultiPgnGames(rawPgn);
            if (games.length === 0) throw new Error('Aucun PGN valide détecté.');
            const analysis = analyzePlayerGames({
                username,
                platform: 'pgn',
                games,
                ChessClass: window.Chess
            });
            renderPreview(buildCustomBotFromAnalysis(analysis, username), true);
            setStatus(`Analyse PGN terminée (${analysis.gamesAnalyzed} parties · ${analysis.analysisCount} points).`, 'success');
        } catch (err) {
            setStatus(err?.message || 'Impossible d’analyser ces PGN.', 'error');
        }
    };

    const runManualBuild = () => {
        const name = (document.getElementById('cb-manual-name')?.value || '').trim() || 'Mon Bot';
        const bot = buildManualCustomBot({
            displayName: name,
            rating: Number(document.getElementById('cb-m-elo')?.value || 1300),
            blunderPct: Number(document.getElementById('cb-m-blunder')?.value || 10),
            aggressionPct: Number(document.getElementById('cb-m-agg')?.value || 60),
            tradePct: Number(document.getElementById('cb-m-trade')?.value || 50),
            queenTradeAcceptPct: Number(document.getElementById('cb-m-qtrade')?.value || 50),
            earlyQueenPct: Number(document.getElementById('cb-m-eq')?.value || 25),
            preferredMatePattern: document.getElementById('cb-m-mate')?.value || 'mixed',
            openingLine: document.getElementById('cb-manual-lines')?.value || ''
        }, window.Chess);
        renderPreview(bot, true);
        setStatus(`Bot "${bot.displayName}" généré avec ${ANALYSIS_POINTS_CATALOG.length} points d’analyse !`, 'success');
    };

    analyzeBtn?.addEventListener('click', runAnalysis);
    pgnBtn?.addEventListener('click', runPgnAnalysis);
    manualBtn?.addEventListener('click', runManualBuild);
    usernameInput?.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
            e.preventDefault();
            runAnalysis();
        }
    });

    saveBtn?.addEventListener('click', () => {
        if (!pendingBot) return;
        const cleanName = (nameInput?.value || pendingBot.displayName || 'Bot custom').trim().slice(0, 28);
        const finalBot = { ...pendingBot, displayName: cleanName };
        customBots.unshift(finalBot);
        saveCustomBots();
        if (gameSettings.mode === 'ai-vs-ai') {
            if (activeDuelSide === 'white') gameSettings.aiBotWhite = finalBot.id;
            else gameSettings.aiBotBlack = finalBot.id;
        } else {
            gameSettings.bot = finalBot.id;
            syncDifficultySliderToLevel(finalBot.level);
        }
        renderPresetBotGrid();
        renderCustomBotCards();
        renderAiDuelUI();
        updateSelectedBotBanner();
        applyBotUI();
        modal.classList.add('hidden');
        if (typeof showToast === 'function') {
            showToast(`Bot "${finalBot.displayName}" (~${finalBot.rating} Elo · ${ANALYSIS_POINTS_CATALOG.length} pts) ajouté !`, 'success');
        }
    });
}

function triggerBotDialogue(eventType, { force = false, color = null } = {}) {
    if (gameSettings.mode !== 'ai' && gameSettings.mode !== 'ai-vs-ai') return;
    if (gameSettings.mode === 'ai-vs-ai' && gameSettings.aiVsAiSpeed === 'turbo' && !force) return;
    const ply = gameState.history?.length || 0;
    if (!force && ply - lastBotDialoguePly < 3) return;
    let bot;
    let bubbleId = 'black-chat-bubble';
    if (gameSettings.mode === 'ai-vs-ai') {
        const speakerColor = color || (game?.turn?.() === 'b' ? 'w' : 'b');
        bot = getBotById(speakerColor === 'w' ? gameSettings.aiBotWhite : gameSettings.aiBotBlack);
        const bottomIsWhite = boardConfig.orientation === 'white';
        const speakerIsBottom = (speakerColor === 'w' && bottomIsWhite) || (speakerColor === 'b' && !bottomIsWhite);
        bubbleId = speakerIsBottom ? 'white-chat-bubble' : 'black-chat-bubble';
    } else {
        bot = getBotById(gameSettings.bot);
    }
    const text = pickBotDialogue(bot, eventType);
    if (!text) return;
    const bubble = document.getElementById(bubbleId);
    if (!bubble) return;
    lastBotDialoguePly = ply;
    bubble.textContent = text;
    bubble.style.display = 'block';
    bubble.classList.remove('laser-quip');
    bubble.style.borderColor = '';
    if (quipTimer) clearTimeout(quipTimer);
    quipTimer = setTimeout(() => hideBotQuip(), 3400);
}

function getActiveBot() {
    const bot = getBotById(gameSettings.bot);
    return (bot && bot.evilImage) ? bot : null;
}

function initEvilAlwaysSetting() {
    const toggle = document.getElementById('evil-always-toggle');
    if (!toggle) return;
    gameSettings.evilAlways = localStorage.getItem('evilAlways') === '1';
    toggle.checked = gameSettings.evilAlways;
    applyBotUI();
    toggle.addEventListener('change', () => {
        gameSettings.evilAlways = toggle.checked;
        localStorage.setItem('evilAlways', toggle.checked ? '1' : '0');
        applyBotUI();
    });
}

function renderPlayerCardForBot(slot, bot, stockfishLevel = 4, forceEvil = null) {
    const avatar = document.getElementById(`${slot}-avatar`);
    const nameEl = document.getElementById(`${slot}-player-name`);
    const ratingEl = document.getElementById(`${slot}-player-rating`);
    const isImageBot = !!(bot.normalImage || bot.evilImage);
    const showEvil = !bot.isCustom && (forceEvil === true || !!corruptedBots[bot.id] || gameSettings.evilAlways);

    if (avatar) {
        avatar.classList.toggle('has-avatar', isImageBot);
        avatar.classList.toggle('bot-gotham', bot.id === 'gotham');
        avatar.classList.toggle('bot-mittens', bot.id === 'mittens');
        if (isImageBot) {
            avatar.style.background = '';
            const src = (showEvil && bot.evilImage) ? bot.evilImage : bot.normalImage;
            const existing = avatar.querySelector('img');
            if (!existing || existing.getAttribute('src') !== src) {
                avatar.innerHTML = `<img src="${escapeHtml(src)}" alt="${escapeHtml(bot.displayName)}">`;
            }
        } else if (bot.isCustom) {
            avatar.style.background = bot.accentColor || '#81b64c';
            avatar.innerHTML = `<span class="bot-avatar-initials">${escapeHtml(getBotInitials(bot.displayName))}</span>`;
        } else {
            avatar.style.background = '';
            if (!avatar.querySelector('i.fa-user-secret')) {
                avatar.innerHTML = '<i class="fas fa-user-secret"></i>';
            }
        }
    }
    if (nameEl) nameEl.textContent = bot.displayName;
    if (ratingEl) {
        ratingEl.textContent = (bot.id === 'stockfish')
            ? getDifficultyProfile(stockfishLevel).elo
            : bot.rating;
    }
}

function applyBotUI(forceEvil = null) {
    if (isP2PGameActive()) return;
    if (gameSettings.mode === 'ai-vs-ai') {
        const bottomIsWhite = boardConfig.orientation === 'white';
        const topBot = getBotById(bottomIsWhite ? gameSettings.aiBotBlack : gameSettings.aiBotWhite);
        const bottomBot = getBotById(bottomIsWhite ? gameSettings.aiBotWhite : gameSettings.aiBotBlack);
        const topLvl = bottomIsWhite ? gameSettings.aiDifficultyBlack : gameSettings.aiDifficultyWhite;
        const bottomLvl = bottomIsWhite ? gameSettings.aiDifficultyWhite : gameSettings.aiDifficultyBlack;
        renderPlayerCardForBot('top', topBot, topLvl, forceEvil);
        renderPlayerCardForBot('bottom', bottomBot, bottomLvl, forceEvil);
        return;
    }
    renderPlayerCardForBot('top', getBotById(gameSettings.bot), gameSettings.difficulty, forceEvil);
}

function initEvaluator() {
    try {
        if (typeof Worker === 'undefined') {
            console.warn('[Evaluator] Web Workers not supported');
            return;
        }
        evaluator.worker = new Worker('stockfish-19-lite-single.js');
        evaluator.worker.onmessage = (e) => {
            const data = e.data;
            const lines = typeof data === 'string' ? data.split('\n') : [String(data)];
            for (const line of lines) handleEvaluatorLine(line.trim());
        };
        evaluator.worker.onerror = (err) => {
            console.error('[Evaluator] Worker error:', err);
            const job = evaluator.active;
            evaluator.active = null;
            if (job) job.reject(new Error('Evaluator worker error'));
            while (evaluator.queue.length) evaluator.queue.shift().reject(new Error('Evaluator worker error'));
        };
        evaluator.worker.postMessage('uci');
    } catch (err) {
        console.error('[Evaluator] Init failed:', err);
        evaluator.worker = null;
    }
}

function handleEvaluatorLine(line) {
    if (!line) return;
    if (line === 'uciok') {
        evaluator.worker.postMessage('isready');
    } else if (line === 'readyok') {
        evaluator.ready = true;
        pumpEvaluator();
    } else if (line.startsWith('info')) {
        if (line.includes(' score ') && !/lowerbound|upperbound/.test(line)) {
            const cpMatch = line.match(/score cp (-?\d+)/);
            const mateMatch = line.match(/score mate (-?\d+)/);
            if (cpMatch) evaluator.lastScore = { cp: parseInt(cpMatch[1], 10), mate: null };
            else if (mateMatch) evaluator.lastScore = { cp: null, mate: parseInt(mateMatch[1], 10) };
        }
    } else if (line.startsWith('bestmove')) {
        const job = evaluator.active;
        evaluator.active = null;
        const score = evaluator.lastScore || { cp: 0, mate: null };
        if (job) job.resolve(score);
        pumpEvaluator();
    }
}

function pumpEvaluator() {
    if (!evaluator.worker || !evaluator.ready || evaluator.active || evaluator.queue.length === 0) return;
    const job = evaluator.queue.shift();
    evaluator.active = job;
    evaluator.lastScore = null;
    evaluator.worker.postMessage(`position fen ${job.fen}`);
    evaluator.worker.postMessage(`go depth ${EVAL_DEPTH}`);
}

function evaluateFen(fen) {
    if (!evaluator.worker) return Promise.reject(new Error('Evaluator unavailable'));
    if (evaluator.cache.has(fen)) return evaluator.cache.get(fen);

    const promise = new Promise((resolve, reject) => {
        evaluator.queue.push({ fen, resolve, reject });
        pumpEvaluator();
    });

    evaluator.cache.set(fen, promise);
    promise.catch(() => evaluator.cache.delete(fen));

    if (evaluator.cache.size > EVAL_CACHE_LIMIT) {
        evaluator.cache.delete(evaluator.cache.keys().next().value);
    }
    return promise;
}

function scoreToWhite(score, turn) {
    let value;
    if (score.mate !== null && score.mate !== undefined) {
        value = score.mate > 0 ? 10000 : -10000;
    } else {
        value = score.cp ?? 0;
    }
    return turn === 'w' ? value : -value;
}

function maybePrefetchHumanPosition() {
    if (gameSettings.mode !== 'ai' || gameState.isGameOver) return;
    if (gameSettings.bot === 'stockfish' || !evaluator.worker) return;
    const humanColor = gameSettings.aiColor === 'white' ? 'b' : 'w';
    if (game.turn() !== humanColor) return;
    evaluateFen(game.fen()).catch(() => { });
}

function cancelBlunderCheck() {
    blunderCheckSeq++;
}

function scheduleBlunderCheck(fenBefore, fenAfter, move, playerColor, plyAfter, generation) {
    const botDef = getBotById(gameSettings.bot);
    if (!botDef || botDef.id === 'stockfish' || !evaluator.worker) return;

    const checkId = ++blunderCheckSeq;
    const turnBefore = fenBefore.split(' ')[1];
    const turnAfter = fenAfter.split(' ')[1];

    Promise.all([evaluateFen(fenBefore), evaluateFen(fenAfter)])
        .then(([beforeScore, afterScore]) => {
            if (checkId !== blunderCheckSeq) return;
            if (generation !== gameState.generation) return;
            if (gameState.history.length !== plyAfter) return;

            const whiteBefore = scoreToWhite(beforeScore, turnBefore);
            const whiteAfter = scoreToWhite(afterScore, turnAfter);
            const beforePlayer = playerColor === 'w' ? whiteBefore : -whiteBefore;
            const afterPlayer = playerColor === 'w' ? whiteAfter : -whiteAfter;
            const drop = beforePlayer - afterPlayer;

            if (drop >= BLUNDER_THRESHOLD) {
                if (botDef.evilImage && botDef.laserColor) {
                    fireLaser(botDef, move, drop);
                } else {
                    triggerBotDialogue('playerBlunder');
                }
            }
        })
        .catch((err) => console.warn('[Evaluator]', err));
}

function fireLaser(botDef, move, drop) {
    const overlay = document.getElementById('laser-overlay');
    const avatarEl = document.getElementById('top-avatar');
    if (!overlay || !avatarEl) return;

    const targetSq = document.querySelector(`.square[data-coord="${move.to}"]`);
    const targetEl = targetSq || elements.board;
    if (!targetEl) return;

    cancelLaserEffect();

    // Reveal the corrupted face permanently once the bot has fired.
    corruptedBots[botDef.id] = true;
    saveCorruptedBots();
    applyBotUI(true);

    const avatarRect = avatarEl.getBoundingClientRect();
    const targetRect = targetEl.getBoundingClientRect();
    const x1 = avatarRect.left + avatarRect.width / 2;
    const y1 = avatarRect.top + avatarRect.height / 2;
    const x2 = targetRect.left + targetRect.width / 2;
    const y2 = targetRect.top + targetRect.height / 2;
    const dx = x2 - x1;
    const dy = y2 - y1;
    const distance = Math.hypot(dx, dy) || 1;
    const nx = -dy / distance;
    const ny = dx / distance;
    const srcSpread = Math.max(4, avatarRect.width * 0.2);
    const dstSpread = Math.max(3, targetRect.width * 0.1);
    const color = botDef.laserColor || '#ff1a1a';
    const svgNS = 'http://www.w3.org/2000/svg';

    const svg = document.createElementNS(svgNS, 'svg');
    svg.setAttribute('class', 'laser-svg');
    svg.setAttribute('width', window.innerWidth);
    svg.setAttribute('height', window.innerHeight);
    svg.setAttribute('viewBox', `0 0 ${window.innerWidth} ${window.innerHeight}`);

    // Two beams fired from both eyes of the bot.
    const beams = [
        {
            sx: x1 - nx * srcSpread,
            sy: y1 - ny * srcSpread,
            ex: x2 - nx * dstSpread,
            ey: y2 - ny * dstSpread
        },
        {
            sx: x1 + nx * srcSpread,
            sy: y1 + ny * srcSpread,
            ex: x2 + nx * dstSpread,
            ey: y2 + ny * dstSpread
        }
    ];

    const layers = [
        { cls: 'laser-glow', width: 20, opacity: 0.4, stroke: color },
        { cls: 'laser-mid', width: 8, opacity: 0.9, stroke: '#ff3b3b' },
        { cls: 'laser-core', width: 3, opacity: 1, stroke: '#fff2f2' }
    ];

    const impacts = [];
    beams.forEach((beam) => {
        const length = Math.hypot(beam.ex - beam.sx, beam.ey - beam.sy);
        layers.forEach((layer) => {
            const line = document.createElementNS(svgNS, 'line');
            line.setAttribute('x1', beam.sx);
            line.setAttribute('y1', beam.sy);
            line.setAttribute('x2', beam.ex);
            line.setAttribute('y2', beam.ey);
            line.setAttribute('stroke-dasharray', length);
            line.setAttribute('class', `laser-line ${layer.cls}`);
            line.style.stroke = layer.stroke;
            line.style.strokeWidth = layer.width;
            line.style.opacity = layer.opacity;
            line.style.setProperty('--beam-len', length);
            line.style.setProperty('--laser-color', color);
            svg.appendChild(line);
        });
        const impact = document.createElement('div');
        impact.className = 'laser-impact';
        impact.style.left = `${beam.ex}px`;
        impact.style.top = `${beam.ey}px`;
        impact.style.setProperty('--laser-color', color);
        impacts.push(impact);
    });
    overlay.appendChild(svg);
    impacts.forEach((impact) => overlay.appendChild(impact));

    avatarEl.classList.add('firing');
    const boardPanel = document.querySelector('.board-panel');
    if (boardPanel) boardPanel.classList.add('laser-shake');

    // Disintegrate the piece that was hit by the beams.
    const hitPiece = targetEl.querySelector('.piece');
    if (hitPiece) disintegratePiece(hitPiece, targetRect);

    laserTimeout = setTimeout(() => {
        svg.remove();
        impacts.forEach((impact) => impact.remove());
        avatarEl.classList.remove('firing');
        if (boardPanel) boardPanel.classList.remove('laser-shake');
        laserTimeout = null;
    }, 480);

    playLaserSound(botDef);
    showBotQuip(botDef);
}

function disintegratePiece(pieceEl, rect) {
    const overlay = document.getElementById('laser-overlay');
    if (!overlay) return;

    const pieceImage = pieceEl.style.backgroundImage;
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const frag = document.createElement('div');
    frag.className = 'disintegrate-layer';
    const fragmentCount = 36;

    for (let i = 0; i < fragmentCount; i++) {
        const p = document.createElement('span');
        p.className = 'disintegrate-particle';
        const angle = Math.random() * Math.PI * 2;
        const dist = rect.width * (0.45 + Math.random() * 1.05);
        const dx = Math.cos(angle) * dist;
        const dy = Math.sin(angle) * dist - rect.height * 0.18;
        const size = rect.width * (0.05 + Math.random() * 0.09);
        const delay = Math.random() * 50;
        const duration = 520 + Math.random() * 260;

        p.style.left = `${cx + (Math.random() - 0.5) * rect.width * 0.3}px`;
        p.style.top = `${cy + (Math.random() - 0.5) * rect.height * 0.3}px`;
        p.style.width = `${size}px`;
        p.style.height = `${size}px`;

        if (i % 4 === 0) {
            // Laser sparks
            p.style.background = i % 8 === 0 ? '#ff2b2b' : '#ffe1e1';
            p.style.borderRadius = '50%';
            p.style.boxShadow = '0 0 8px #ff1a1a';
        } else if (pieceImage) {
            // Fragments cut from the piece itself
            p.style.backgroundImage = pieceImage;
            p.style.backgroundSize = `${rect.width}px ${rect.height}px`;
            p.style.backgroundPosition = `${-Math.random() * rect.width * 0.6}px ${-Math.random() * rect.height * 0.6}px`;
            p.style.backgroundRepeat = 'no-repeat';
            p.style.borderRadius = '2px';
            p.style.filter = 'brightness(1.25) contrast(1.1)';
        } else {
            p.style.background = '#ff2b2b';
            p.style.borderRadius = '2px';
        }

        frag.appendChild(p);
        const spin = (Math.random() - 0.5) * 620;
        p.animate([
            { transform: 'translate(-50%, -50%) scale(1) rotate(0deg)', opacity: 1 },
            {
                transform: `translate(calc(-50% + ${dx * 0.55}px), calc(-50% + ${dy * 0.55 - 12}px)) scale(${0.85 + Math.random() * 0.35}) rotate(${spin * 0.45}deg)`,
                opacity: 0.95,
                offset: 0.45
            },
            {
                transform: `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px)) scale(0.12) rotate(${spin}deg)`,
                opacity: 0
            }
        ], {
            duration,
            delay,
            easing: 'cubic-bezier(0.15, 0.65, 0.3, 1)',
            fill: 'forwards'
        });
    }
    overlay.appendChild(frag);
    setTimeout(() => frag.remove(), 1150);

    // The hit piece burns away, then reforms if the board was not re-rendered meanwhile.
    if (pieceEl.isConnected) {
        pieceEl.animate([
            { filter: 'brightness(1) drop-shadow(0 0 0 rgba(255, 26, 26, 0))', transform: 'scale(1) rotate(0deg)', opacity: 1 },
            { filter: 'brightness(2.5) drop-shadow(0 0 14px rgba(255, 26, 26, 0.95))', transform: 'scale(1.12) rotate(0deg)', opacity: 1, offset: 0.28 },
            { filter: 'brightness(4) drop-shadow(0 0 24px rgba(255, 26, 26, 0.95))', transform: 'scale(0.15) rotate(16deg)', opacity: 0 }
        ], { duration: 460, easing: 'ease-in', fill: 'forwards' });

        setTimeout(() => {
            if (!pieceEl.isConnected) return;
            pieceEl.getAnimations().forEach((anim) => anim.cancel());
            pieceEl.animate([
                { opacity: 0, transform: 'scale(0.4)', filter: 'brightness(3)' },
                { opacity: 1, transform: 'scale(1)', filter: 'brightness(1)' }
            ], { duration: 340, easing: 'ease-out' });
        }, 1250);
    }
}

function cancelLaserEffect() {
    if (laserTimeout) {
        clearTimeout(laserTimeout);
        laserTimeout = null;
    }
    const overlay = document.getElementById('laser-overlay');
    if (overlay) overlay.innerHTML = '';
    const avatarEl = document.getElementById('top-avatar');
    if (avatarEl) avatarEl.classList.remove('firing');
    const boardPanel = document.querySelector('.board-panel');
    if (boardPanel) boardPanel.classList.remove('laser-shake');
    hideBotQuip();
    applyBotUI();
}

function showBotQuip(botDef) {
    const bubble = document.getElementById('black-chat-bubble');
    if (!bubble || !botDef.laserQuips?.length) return;
    const quips = botDef.laserQuips;
    bubble.textContent = quips[Math.floor(Math.random() * quips.length)];
    bubble.style.display = 'block';
    bubble.classList.add('laser-quip');
    bubble.style.borderColor = botDef.laserColor || '';
    if (quipTimer) clearTimeout(quipTimer);
    quipTimer = setTimeout(() => hideBotQuip(), 3200);
}

function hideBotQuip() {
    if (quipTimer) {
        clearTimeout(quipTimer);
        quipTimer = null;
    }
    for (const id of ['black-chat-bubble', 'white-chat-bubble']) {
        const bubble = document.getElementById(id);
        if (bubble) {
            bubble.style.display = 'none';
            bubble.classList.remove('laser-quip');
            bubble.style.borderColor = '';
        }
    }
}

function playLaserSound(botDef) {
    if (!gameSettings.soundEnabled) return;
    try {
        const AudioCtor = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtor) return;
        if (!audioCtx) audioCtx = new AudioCtor();
        if (audioCtx.state === 'suspended') audioCtx.resume();
        const t = audioCtx.currentTime;
        const pitch = botDef.laserPitch || 1600;

        const master = audioCtx.createGain();
        master.gain.setValueAtTime(0.0001, t);
        master.gain.exponentialRampToValueAtTime(0.24, t + 0.015);
        master.gain.exponentialRampToValueAtTime(0.0001, t + 0.34);
        master.connect(audioCtx.destination);

        const filter = audioCtx.createBiquadFilter();
        filter.type = 'bandpass';
        filter.frequency.setValueAtTime(2600, t);
        filter.Q.value = 1.1;
        filter.connect(master);

        [0, 1].forEach((i) => {
            const osc = audioCtx.createOscillator();
            osc.type = i === 0 ? 'sawtooth' : 'square';
            osc.frequency.setValueAtTime(pitch * (i === 0 ? 1 : 1.5), t);
            osc.frequency.exponentialRampToValueAtTime(220 * (i === 0 ? 1 : 1.4), t + 0.3);
            const oscGain = audioCtx.createGain();
            oscGain.gain.value = i === 0 ? 0.7 : 0.25;
            osc.connect(oscGain);
            oscGain.connect(filter);
            osc.start(t);
            osc.stop(t + 0.36);
        });
    } catch (_) { }
}

// ===================================================================
// ONLINE P2P — lobby, game protocol, chat, draw/rematch, disconnects
// ===================================================================

function isP2PGameActive() {
    return Boolean(p2p.active);
}

function sendP2P(type, payload = {}) {
    if (!p2p.connection || !p2p.connected) return false;
    return p2p.connection.send(type, { v: P2P_PROTOCOL_VERSION, ...payload });
}

function getInviteTokenFromLocation() {
    return extractInviteToken(window.location.hash || '');
}

function initP2PUI() {
    const createBtn = document.getElementById('p2p-create-btn');
    const joinBtn = document.getElementById('p2p-join-btn');
    const joinSubmit = document.getElementById('p2p-join-submit');
    const connectBtn = document.getElementById('p2p-connect-btn');
    const cancelBtn = document.getElementById('p2p-cancel-btn');
    const leaveBtn = document.getElementById('p2p-leave-btn');
    const chatForm = document.getElementById('p2p-chat-form');
    const chatInput = document.getElementById('p2p-chat-input');
    const nameInput = document.getElementById('p2p-name-input');
    const acceptBtn = document.getElementById('p2p-modal-accept');
    const declineBtn = document.getElementById('p2p-modal-decline');
    const roomCreateBtn = document.getElementById('p2p-room-create-btn');
    const roomJoinBtn = document.getElementById('p2p-room-join-btn');
    const roomInput = document.getElementById('p2p-room-input');
    const peersList = document.getElementById('p2p-peers-list');

    p2p.clientId = getOrCreateClientId();
    updateSignalingUI();

    if (!P2PConnection.isSupported()) {
        [createBtn, joinBtn, joinSubmit, connectBtn, roomCreateBtn, roomJoinBtn].forEach(btn => {
            if (btn) btn.disabled = true;
        });
        setLobbyStatus('WebRTC n’est pas disponible dans ce navigateur : le mode en ligne est indisponible.', 'error');
    }

    try {
        const saved = localStorage.getItem('dfwchess_pseudo');
        if (saved && nameInput && !nameInput.value) nameInput.value = sanitizeName(saved, '');
    } catch (_) { /* storage may be unavailable */ }
    if (nameInput && nameInput.value) p2p.localName = sanitizeName(nameInput.value, 'Joueur');

    nameInput?.addEventListener('change', () => {
        const clean = sanitizeName(nameInput.value, 'Joueur');
        nameInput.value = clean;
        p2p.localName = clean;
        try { localStorage.setItem('dfwchess_pseudo', clean); } catch (_) { }
        publishPresence();
    });
    nameInput?.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
            e.preventDefault();
            nameInput.blur();
        }
    });

    roomCreateBtn?.addEventListener('click', handleCreateRoom);
    roomJoinBtn?.addEventListener('click', () => {
        joinRoomWithSignaling(roomInput?.value || '');
    });
    roomInput?.addEventListener('input', () => {
        const clean = normalizeRoomCode(roomInput.value);
        if (roomInput.value !== clean) roomInput.value = clean;
    });
    roomInput?.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
            e.preventDefault();
            joinRoomWithSignaling(roomInput.value);
        }
    });
    peersList?.addEventListener('click', (e) => {
        const btn = e.target.closest('[data-challenge]');
        if (!btn || btn.disabled) return;
        challengePeer(btn.dataset.challenge);
    });

    document.querySelectorAll('input[name="p2p-color"]').forEach(input => {
        input.addEventListener('change', () => {
            if (input.checked) gameSettings.p2pColor = input.value;
        });
    });

    createBtn?.addEventListener('click', handleCreateInvitation);
    joinBtn?.addEventListener('click', () => {
        if (p2p.lobbyBusy) return;
        showLobbyPanel('join');
        setLobbyStatus('');
        document.getElementById('p2p-offer-input')?.focus();
    });
    joinSubmit?.addEventListener('click', handleJoinSubmit);
    connectBtn?.addEventListener('click', handleConnectAnswer);
    cancelBtn?.addEventListener('click', () => {
        if (p2p.active) return;
        resetP2PLobby({ closeConnection: true });
    });
    leaveBtn?.addEventListener('click', handleP2PLeaveClick);

    document.querySelectorAll('[data-copy-target]').forEach(btn => {
        btn.addEventListener('click', () => {
            const target = document.getElementById(btn.dataset.copyTarget);
            if (!target) return;
            const value = 'value' in target ? target.value : target.textContent;
            if (!value) {
                showToast('Rien à copier pour l’instant.', 'info');
                return;
            }
            copyToClipboard(value)
                .then(() => showToast('Copié dans le presse-papiers.', 'success'))
                .catch(() => showToast('Copie impossible : sélectionnez le texte manuellement.', 'error'));
        });
    });

    chatForm?.addEventListener('submit', handleChatSubmit);
    chatInput?.addEventListener('focus', clearChatUnread);

    acceptBtn?.addEventListener('click', () => {
        const handlers = p2p.modalHandlers;
        p2p.modalHandlers = null;
        document.getElementById('p2p-modal')?.classList.add('hidden');
        if (typeof handlers?.onAccept === 'function') {
            try { handlers.onAccept(); } catch (err) { console.error('[P2P] modal accept', err); }
        }
    });
    declineBtn?.addEventListener('click', () => {
        const handlers = p2p.modalHandlers;
        p2p.modalHandlers = null;
        document.getElementById('p2p-modal')?.classList.add('hidden');
        if (typeof handlers?.onDecline === 'function') {
            try { handlers.onDecline(); } catch (err) { console.error('[P2P] modal decline', err); }
        }
    });

    document.addEventListener('keydown', (e) => {
        if (e.key !== 'Escape') return;
        const p2pModal = document.getElementById('p2p-modal');
        if (p2pModal && !p2pModal.classList.contains('hidden')) {
            closeP2PModal(true);
            return;
        }
        // Close topmost open non-blocking modal (never dismiss promotion modal implicitly)
        for (const id of ['bot-dna-modal', 'custom-bot-modal', 'settings-modal', 'game-end-modal']) {
            const modal = document.getElementById(id);
            if (modal && !modal.classList.contains('hidden')) {
                modal.classList.add('hidden');
                return;
            }
        }
    });

    window.addEventListener('focus', clearChatUnread);
    document.addEventListener('visibilitychange', () => {
        if (!document.hidden) clearChatUnread();
    });
    window.addEventListener('hashchange', () => {
        if (p2p.active || p2p.connection || p2p.lobbyBusy) return;
        const token = getInviteTokenFromLocation();
        if (token) applyInviteFromLink(token);
    });
    window.addEventListener('beforeunload', () => {
        if (p2p.connection?.isOpen && p2p.active) {
            try {
                p2p.connection.send('leave', {
                    v: P2P_PROTOCOL_VERSION,
                    gameId: p2p.gameId,
                    reason: 'Abandon'
                });
            } catch (_) { /* page is unloading */ }
        }
        clearOwnPresence();
        cancelRoomSignaling({ clearRetained: true, silent: true });
    });

    showLobbyPanel('idle');
}

function handleP2PInviteLinkOnLoad() {
    const token = getInviteTokenFromLocation();
    if (!token) return;
    applyInviteFromLink(token);
}

function applyInviteFromLink(token) {
    const cleanToken = extractInviteToken(token);
    if (!cleanToken) return;

    // Switch the open menu to the online mode.
    const p2pRadio = document.querySelector('input[name="game-mode"][value="p2p"]');
    if (p2pRadio) p2pRadio.checked = true;
    gameSettings.mode = 'p2p';
    updateMenuVisibility();
    elements.screens.menu.style.display = 'flex';

    if (p2p.active || p2p.connection) leaveP2PSession({ silent: true });

    // A 6-character code (or #p2p=CODE link) joins an online room directly.
    const roomCode = normalizeRoomCode(cleanToken);
    if (isValidRoomCode(roomCode) && !cleanToken.startsWith(SIGNAL_PREFIX)) {
        const roomInput = document.getElementById('p2p-room-input');
        if (roomInput) roomInput.value = roomCode;
        readLobbyIdentity();
        joinRoomWithSignaling(roomCode);
        return;
    }

    const offerInput = document.getElementById('p2p-offer-input');
    if (offerInput) offerInput.value = cleanToken;

    // An invite means this browser is the guest: generate the answer now.
    readLobbyIdentity();
    handleJoinSubmit();
}

function readLobbyIdentity() {
    const input = document.getElementById('p2p-name-input');
    const name = sanitizeName(input?.value || '', 'Joueur');
    if (input) input.value = name;
    p2p.localName = name;
    try { localStorage.setItem('dfwchess_pseudo', name); } catch (_) { }

    const checked = document.querySelector('input[name="p2p-color"]:checked');
    if (checked && ['random', 'white', 'black'].includes(checked.value)) {
        gameSettings.p2pColor = checked.value;
    }
    return name;
}

function resolveHostColor() {
    if (gameSettings.p2pColor === 'white') return 'w';
    if (gameSettings.p2pColor === 'black') return 'b';
    return Math.random() < 0.5 ? 'w' : 'b';
}

function setLobbyStatus(message, type = '') {
    const el = document.getElementById('p2p-lobby-status');
    if (!el) return;
    el.textContent = message || '';
    el.classList.toggle('error', type === 'error');
    el.classList.toggle('success', type === 'success');
}

function updateLobbyInputsEnabled(enabled) {
    const nameInput = document.getElementById('p2p-name-input');
    if (nameInput) nameInput.disabled = !enabled;
    document.querySelectorAll('input[name="p2p-color"]').forEach(radio => {
        radio.disabled = !enabled;
    });
}

function showLobbyPanel(step) {
    p2p.lobbyStep = step;
    const actions = document.getElementById('p2p-lobby-actions');
    const join = document.getElementById('p2p-join-panel');
    const host = document.getElementById('p2p-host-panel');
    const guest = document.getElementById('p2p-guest-panel');
    const room = document.getElementById('p2p-room-panel');
    const waiting = document.getElementById('p2p-waiting-panel');
    const cancel = document.getElementById('p2p-cancel-btn');

    if (actions) actions.classList.toggle('hidden', step !== 'idle');
    if (join) join.classList.toggle('hidden', step !== 'join');
    if (host) host.classList.toggle('hidden', step !== 'host');
    if (guest) guest.classList.toggle('hidden', step !== 'guest');
    if (room) room.classList.toggle('hidden', step !== 'room');
    if (waiting) waiting.classList.toggle('hidden', step !== 'waiting');
    if (cancel) cancel.classList.toggle('hidden', step === 'idle');
    updateLobbyInputsEnabled(step === 'idle' || step === 'join');
    const roomControlsEnabled = step === 'idle' && !p2p.active;
    const roomCreateBtn = document.getElementById('p2p-room-create-btn');
    const roomJoinBtn = document.getElementById('p2p-room-join-btn');
    const roomInput = document.getElementById('p2p-room-input');
    if (roomCreateBtn) roomCreateBtn.disabled = !roomControlsEnabled;
    if (roomJoinBtn) roomJoinBtn.disabled = !roomControlsEnabled;
    if (roomInput) roomInput.disabled = !roomControlsEnabled;
    updatePeersListState();
}

function setWaitingPanel(title, text, label) {
    const titleEl = document.getElementById('p2p-waiting-title');
    const textEl = document.getElementById('p2p-waiting-text');
    const labelEl = document.getElementById('p2p-waiting-label');
    if (titleEl) titleEl.textContent = title || '';
    if (textEl) textEl.textContent = text || '';
    if (labelEl) labelEl.textContent = label || 'Connexion en cours…';
}

function resetP2PLobby({ closeConnection = false } = {}) {
    cancelRoomSignaling({ clearRetained: true });
    if (closeConnection) destroyConnection();
    p2p.role = null;
    p2p.inRoom = false;
    p2p.connected = false;
    p2p.helloName = '';
    p2p.startIssued = false;
    p2p.hostColor = null;
    p2p.chosenHostColor = null;
    p2p.pendingConfig = null;
    p2p.lobbyBusy = false;
    p2p.hostName = '';
    p2p.guestName = '';

    const clearField = (id) => {
        const el = document.getElementById(id);
        if (el) el.value = '';
    };
    clearField('p2p-link-output');
    clearField('p2p-answer-output');
    clearField('p2p-offer-input');
    clearField('p2p-answer-input');
    clearField('p2p-room-link');
    const codeEl = document.getElementById('p2p-room-code');
    if (codeEl) codeEl.textContent = '------';

    updateLobbyInputsEnabled(true);
    showLobbyPanel('idle');
    setLobbyStatus('');
    publishPresence();
}

function destroyConnection() {
    const conn = p2p.connection;
    p2p.connection = null;
    if (!conn) return;
    conn.removeEventListener('open', onP2POpen);
    conn.removeEventListener('state', onP2PState);
    conn.removeEventListener('close', onP2PClose);
    conn.removeEventListener('message', handleP2PMessage);
    conn.removeEventListener('latency', onP2PLatency);
    conn.removeEventListener('error', onP2PError);
    try { conn.reset(); } catch (_) { /* ignore */ }
}

function createConnection() {
    destroyConnection();
    const conn = new P2PConnection();
    p2p.connection = conn;
    p2p.disconnectNotified = false;
    conn.addEventListener('open', onP2POpen);
    conn.addEventListener('state', onP2PState);
    conn.addEventListener('close', onP2PClose);
    conn.addEventListener('message', handleP2PMessage);
    conn.addEventListener('latency', onP2PLatency);
    conn.addEventListener('error', onP2PError);
    return conn;
}

function connectionErrorMessage(err, fallback) {
    const message = err?.message || fallback;
    if (/Failed to fetch|NetworkError|InvalidStateError/i.test(message)) {
        return 'La connexion directe a échoué. Vérifiez les codes et réessayez.';
    }
    return message;
}

async function handleCreateInvitation() {
    if (p2p.lobbyBusy) return;
    if (!P2PConnection.isSupported()) {
        setLobbyStatus('WebRTC n’est pas disponible dans ce navigateur.', 'error');
        return;
    }

    readCustomTimeInputs();
    const localName = readLobbyIdentity();
    const config = normalizeLobbyConfig({
        timeControl: gameSettings.timeControl,
        customTime: gameSettings.customTime
    });

    p2p.lobbyBusy = true;
    prepareHostSession(localName, config);

    showLobbyPanel('host');
    const linkOutput = document.getElementById('p2p-link-output');
    if (linkOutput) linkOutput.value = '';
    setLobbyStatus('Création de l’invitation…', '');

    try {
        const conn = createConnection();
        const token = await conn.createOffer();
        if (p2p.connection !== conn || p2p.role !== 'host' || p2p.lobbyStep !== 'host') return;
        const link = buildInviteLink(window.location.href, token);
        if (linkOutput) linkOutput.value = link;
        setLobbyStatus('Invitation prête. Envoyez le lien à votre adversaire, puis collez sa réponse ci-dessous.', 'success');
        updateOnlineGameStatus();
    } catch (err) {
        console.error('[P2P] createOffer failed', err);
        if (p2p.role === 'host' && p2p.lobbyStep === 'host') {
            setLobbyStatus(connectionErrorMessage(err, 'Impossible de créer l’invitation.'), 'error');
        }
    } finally {
        p2p.lobbyBusy = false;
    }
}

async function handleJoinSubmit() {
    if (p2p.lobbyBusy) return;
    if (!P2PConnection.isSupported()) {
        setLobbyStatus('WebRTC n’est pas disponible dans ce navigateur.', 'error');
        return;
    }

    const offerInput = document.getElementById('p2p-offer-input');
    const token = extractInviteToken(offerInput?.value || '');
    if (!token) {
        setLobbyStatus('Collez d’abord le lien ou le code d’invitation.', 'error');
        offerInput?.focus();
        return;
    }

    const localName = readLobbyIdentity();

    p2p.lobbyBusy = true;
    p2p.role = 'guest';
    p2p.inRoom = true;
    p2p.localName = localName;
    p2p.helloName = '';
    p2p.active = false;
    p2p.connected = false;
    p2p.gameId = null;
    showLobbyPanel('guest');
    const answerOutput = document.getElementById('p2p-answer-output');
    if (answerOutput) answerOutput.value = '';
    setLobbyStatus('Lecture de l’invitation…', '');

    try {
        const conn = createConnection();
        const answerToken = await conn.acceptOffer(token);
        if (p2p.connection !== conn || p2p.role !== 'guest' || p2p.lobbyStep !== 'guest') return;
        if (answerOutput) answerOutput.value = answerToken;
        if (offerInput) offerInput.value = '';
        setLobbyStatus('Réponse générée. Renvoyez-la à l’hôte : la partie démarrera dès qu’il l’aura collée.', 'success');
        updateOnlineGameStatus();
    } catch (err) {
        console.error('[P2P] acceptOffer failed', err);
        if (p2p.role === 'guest' && p2p.lobbyStep === 'guest') {
            setLobbyStatus(connectionErrorMessage(err, 'Impossible de lire cette invitation.'), 'error');
        }
    } finally {
        p2p.lobbyBusy = false;
    }
}

async function handleConnectAnswer() {
    if (p2p.lobbyBusy) return;
    if (p2p.role !== 'host' || !p2p.connection) {
        setLobbyStatus('Créez d’abord une invitation.', 'error');
        return;
    }

    const answerInput = document.getElementById('p2p-answer-input');
    const token = extractInviteToken(answerInput?.value || '');
    if (!token) {
        setLobbyStatus('Collez la réponse envoyée par votre adversaire.', 'error');
        answerInput?.focus();
        return;
    }

    p2p.lobbyBusy = true;
    setLobbyStatus('Connexion à votre adversaire…', '');
    const connectBtn = document.getElementById('p2p-connect-btn');
    if (connectBtn) connectBtn.disabled = true;

    try {
        const conn = p2p.connection;
        await conn.acceptAnswer(token);
        if (p2p.connection !== conn) return;
        if (answerInput) answerInput.value = '';
        setLobbyStatus('Connecté. Échange des informations de partie…', 'success');
    } catch (err) {
        console.error('[P2P] acceptAnswer failed', err);
        setLobbyStatus(connectionErrorMessage(err, 'La connexion a échoué. Vérifiez la réponse et réessayez.'), 'error');
    } finally {
        p2p.lobbyBusy = false;
        if (p2p.connection) {
            const btn = document.getElementById('p2p-connect-btn');
            if (btn) btn.disabled = false;
        }
    }
}

function prepareHostSession(localName, config) {
    p2p.role = 'host';
    p2p.inRoom = true;
    p2p.pendingConfig = config;
    p2p.chosenHostColor = resolveHostColor();
    p2p.hostColor = p2p.chosenHostColor;
    p2p.localName = localName;
    p2p.helloName = '';
    p2p.startIssued = false;
    p2p.gameId = `g${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
    p2p.active = false;
    p2p.connected = false;
}

// ===================================================================
// ONLINE SIGNALLING — presence, direct challenges and 6-char rooms
// ===================================================================

function getOrCreateClientId() {
    try {
        const existing = sessionStorage.getItem('dfwchess_client_id');
        if (existing && /^[A-Za-z0-9_-]{4,40}$/.test(existing)) return existing;
    } catch (_) { /* storage may be unavailable */ }
    const id = `c${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`.slice(0, 32);
    try { sessionStorage.setItem('dfwchess_client_id', id); } catch (_) { }
    return id;
}

function ensureSignaling() {
    if (p2p.signaling) return p2p.signaling;
    if (!P2PSignalingClient.isSupported()) {
        p2p.sigState = 'unsupported';
        updateSignalingUI();
        return null;
    }
    if (!p2p.clientId) p2p.clientId = getOrCreateClientId();

    const client = new P2PSignalingClient({
        clientId: p2p.clientId,
        willTopic: presenceTopic(p2p.clientId),
        willPayload: '',
        keepAlive: 30
    });
    p2p.signaling = client;
    client.addEventListener('status', onSignalingStatus);
    client.addEventListener('message', onSignalingMessage);
    client.subscribe([presenceWildcardTopic(), inviteTopic(p2p.clientId)]);
    client.connect();
    startPeerTimers();
    return client;
}

function waitForSignaling(timeoutMs = 12_000) {
    const client = ensureSignaling();
    if (!client) return Promise.resolve(null);
    if (client.state === 'connected') return Promise.resolve(client);
    return new Promise((resolve) => {
        let timer = null;
        const finish = (ok) => {
            clearTimeout(timer);
            client.removeEventListener('status', onStatus);
            resolve(ok ? client : null);
        };
        const onStatus = (e) => {
            const state = e.detail?.state;
            if (state === 'connected') finish(true);
            else if (state === 'closed') finish(false);
        };
        client.addEventListener('status', onStatus);
        timer = setTimeout(() => finish(false), timeoutMs);
    });
}

function startPeerTimers() {
    if (p2p.presenceTimer) return;
    p2p.presenceTimer = setInterval(() => {
        if (p2p.signaling?.state === 'connected') {
            publishPresence();
            // Keep the room offer fresh so late joiners never see a stale timestamp.
            if (p2p.role === 'host' && p2p.roomCode && p2p.lobbyStep === 'room') publishRoomOffer();
        }
        if (prunePeers()) updatePeersListState();
    }, PRESENCE_HEARTBEAT_MS);
    p2p.pruneTimer = setInterval(() => {
        if (prunePeers()) updatePeersListState();
    }, PEER_PRUNE_MS);
}

function currentPresenceName() {
    const input = document.getElementById('p2p-name-input');
    const name = sanitizeName(input?.value || p2p.localName, 'Joueur');
    return name || 'Joueur';
}

function publishPresence() {
    const client = p2p.signaling;
    if (!client || client.state !== 'connected' || !p2p.clientId) return;
    const status = p2p.active ? 'playing' : (p2p.inRoom ? 'busy' : 'online');
    const payload = JSON.stringify({
        v: 1,
        name: currentPresenceName(),
        status,
        ts: Date.now()
    });
    client.publish(presenceTopic(p2p.clientId), payload, { retain: true });
}

function clearOwnPresence() {
    const client = p2p.signaling;
    if (!client || !p2p.clientId) return;
    if (client.state === 'connected') {
        client.publish(presenceTopic(p2p.clientId), '', { retain: true });
    }
}

function onSignalingStatus(event) {
    const state = event.detail?.state || 'idle';
    p2p.sigState = state;
    updateSignalingUI();
    if (state === 'connected') {
        publishPresence();
        if (p2p.role === 'host' && p2p.roomCode && p2p.roomOfferToken) publishRoomOffer();
        if (p2p.role === 'guest' && p2p.roomCode && !p2p.roomAnswered) {
            const client = p2p.signaling;
            if (client && Array.isArray(p2p.roomTopics)) client.subscribe(p2p.roomTopics);
            publishRoomJoin(p2p.roomCode);
        }
        if (p2p.lobbyStep === 'idle' && p2p.roomCode) {
            const client = p2p.signaling;
            if (client && Array.isArray(p2p.roomTopics)) client.subscribe(p2p.roomTopics);
        }
    }
    renderPeers();
}

function updateSignalingUI() {
    const textEl = document.getElementById('p2p-signaling-text');
    const bar = document.getElementById('p2p-signaling-bar');
    const state = p2p.sigState;
    if (bar) {
        bar.classList.toggle('connected', state === 'connected');
        bar.classList.toggle('connecting', state === 'connecting' || state === 'reconnecting');
        bar.classList.toggle('offline', state === 'closed' || state === 'unsupported');
    }
    if (textEl) {
        textEl.textContent = state === 'connected'
            ? 'Réseau en ligne connecté'
            : state === 'connecting'
                ? 'Connexion au réseau en ligne…'
                : state === 'reconnecting'
                    ? 'Reconnexion au réseau en ligne…'
                    : state === 'unsupported'
                        ? 'Signaling indisponible sur ce navigateur'
                        : state === 'closed'
                            ? 'Hors ligne'
                            : 'Connexion au réseau en ligne…';
    }
    const countEl = document.getElementById('p2p-online-count');
    if (countEl) countEl.textContent = `${p2p.peers.size} en ligne`;
    renderPeers();
}

function prunePeers() {
    const now = Date.now();
    let changed = false;
    for (const [id, peer] of p2p.peers) {
        if (now - peer.lastSeen > PEER_TTL_MS) {
            p2p.peers.delete(id);
            changed = true;
        }
    }
    return changed;
}

function updatePeersListState() {
    const list = document.getElementById('p2p-peers-list');
    if (!list) return;
    const busy = p2p.active || p2p.inRoom || p2p.lobbyBusy || p2p.sigState !== 'connected';
    list.querySelectorAll('[data-challenge]').forEach(btn => {
        btn.disabled = busy;
        btn.title = busy ? 'Indisponible pendant une invitation ou une partie' : 'Défier cet adversaire';
    });
}

function renderPeers() {
    const list = document.getElementById('p2p-peers-list');
    if (!list || !document.body.contains(list)) return;
    prunePeers();
    const peers = Array.from(p2p.peers.values()).sort((a, b) => a.name.localeCompare(b.name, 'fr'));
    list.innerHTML = '';
    if (!peers.length) {
        const empty = document.createElement('div');
        empty.className = 'p2p-peers-empty';
        empty.textContent = p2p.sigState === 'connected'
            ? 'Personne en ligne pour l’instant. Créez un salon à code pour inviter un ami.'
            : 'Connexion au réseau en ligne…';
        list.appendChild(empty);
    } else {
        const busy = p2p.active || p2p.inRoom || p2p.lobbyBusy || p2p.sigState !== 'connected';
        for (const peer of peers) {
            const row = document.createElement('div');
            row.className = 'p2p-peer';

            const dot = document.createElement('span');
            dot.className = 'p2p-peer-dot' + (peer.status === 'online' ? ' online' : '');
            row.appendChild(dot);

            const name = document.createElement('span');
            name.className = 'p2p-peer-name';
            name.textContent = peer.name;
            row.appendChild(name);

            const status = document.createElement('span');
            status.className = 'p2p-peer-status';
            status.textContent = peer.status === 'online' ? 'En ligne' : 'En partie';
            row.appendChild(status);

            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'p2p-peer-challenge';
            btn.dataset.challenge = peer.id;
            btn.textContent = 'Défier';
            btn.disabled = busy;
            if (busy) btn.title = 'Indisponible pendant une invitation ou une partie';
            row.appendChild(btn);

            list.appendChild(row);
        }
    }
    const countEl = document.getElementById('p2p-online-count');
    if (countEl) countEl.textContent = `${peers.length} en ligne`;
}

function parseSignalPayload(payload) {
    if (typeof payload !== 'string' || !payload || payload.length > MAX_SIGNAL_PAYLOAD) return null;
    try {
        const data = JSON.parse(payload);
        return data && typeof data === 'object' && !Array.isArray(data) ? data : null;
    } catch (_) {
        return null;
    }
}

function onSignalingMessage(event) {
    const topic = event.detail?.topic;
    const payload = event.detail?.payload;
    if (typeof topic !== 'string') return;

    const presenceId = clientIdFromPresenceTopic(topic);
    if (presenceId) {
        handlePresenceMessage(presenceId, payload, event.detail?.retain);
        return;
    }
    if (p2p.clientId && topic === inviteTopic(p2p.clientId)) {
        handleInviteTopicMessage(payload);
        return;
    }
    const room = parseRoomTopic(topic);
    if (room) handleRoomTopicMessage(room, payload);
}

function handlePresenceMessage(clientId, payload, retained) {
    if (!clientId || clientId === p2p.clientId) return;
    if (typeof payload !== 'string' || !payload) {
        // Retained beacon was cleared (player went offline).
        if (p2p.peers.delete(clientId)) renderPeers();
        return;
    }
    const msg = parseSignalPayload(payload);
    if (!msg) return;
    const ts = Number(msg.ts);
    const now = Date.now();
    if (!Number.isFinite(ts) || now - ts > PEER_TTL_MS || ts - now > 120_000) {
        if (p2p.peers.delete(clientId)) renderPeers();
        return;
    }
    const name = sanitizeName(msg.name, 'Joueur');
    const status = msg.status === 'online' || msg.status === 'playing' || msg.status === 'busy'
        ? (msg.status === 'online' ? 'online' : 'playing')
        : 'online';
    p2p.peers.set(clientId, { id: clientId, name, lastSeen: ts, status, retained: Boolean(retained) });
    renderPeers();
}

// --- Direct challenges (Adversaires en ligne → Défier) ----------------------

async function challengePeer(targetId) {
    if (p2p.lobbyBusy || p2p.active || p2p.inRoom) return;
    if (!P2PConnection.isSupported()) {
        setLobbyStatus('WebRTC n’est pas disponible dans ce navigateur.', 'error');
        return;
    }
    const cleanTarget = sanitizeClientId(targetId);
    const target = p2p.peers.get(cleanTarget);
    if (!target) {
        setLobbyStatus('Cet adversaire n’est plus en ligne.', 'error');
        renderPeers();
        return;
    }
    const client = ensureSignaling();
    if (!client || client.state !== 'connected') {
        setLobbyStatus('Réseau en ligne indisponible : créez un salon à code ou utilisez l’invitation manuelle.', 'error');
        return;
    }

    readCustomTimeInputs();
    const localName = readLobbyIdentity();
    const config = normalizeLobbyConfig({
        timeControl: gameSettings.timeControl,
        customTime: gameSettings.customTime
    });

    p2p.lobbyBusy = true;
    prepareHostSession(localName, config);
    p2p.inviteTarget = cleanTarget;
    p2p.remoteName = target.name;
    showLobbyPanel('waiting');
    setWaitingPanel(`Invitation envoyée à ${target.name}`, `Cadence : ${config.label}. En attente de sa réponse…`, 'Réponse de l’adversaire…');
    setLobbyStatus(`Invitation envoyée à ${target.name}…`, '');

    try {
        const conn = createConnection();
        const token = await conn.createOffer();
        if (p2p.connection !== conn || p2p.role !== 'host' || p2p.inviteTarget !== cleanTarget) return;
        const sent = client.publish(inviteTopic(cleanTarget), JSON.stringify({
            v: 1,
            type: 'offer',
            from: { id: p2p.clientId, name: localName },
            config,
            hostColor: p2p.chosenHostColor,
            token,
            ts: Date.now()
        }));
        if (!sent) {
            resetP2PLobby({ closeConnection: true });
            setLobbyStatus('Impossible d’envoyer l’invitation : réseau en ligne interrompu.', 'error');
            return;
        }
        setLobbyStatus(`Invitation envoyée à ${target.name}. En attente de sa réponse…`, '');
    } catch (err) {
        console.error('[P2P] challengePeer failed', err);
        resetP2PLobby({ closeConnection: true });
        setLobbyStatus(connectionErrorMessage(err, 'Impossible de créer l’invitation.'), 'error');
    } finally {
        p2p.lobbyBusy = false;
        updatePeersListState();
    }
}

function handleInviteTopicMessage(payload) {
    if (typeof payload !== 'string' || !payload) return;
    const msg = parseSignalPayload(payload);
    if (!msg) return;

    if (msg.type === 'offer') {
        handleIncomingInvite(msg);
    } else if (msg.type === 'answer') {
        if (p2p.role !== 'host' || !p2p.inviteTarget || p2p.connected || p2p.active || !p2p.connection) return;
        if (typeof msg.token !== 'string' || !msg.token.startsWith(SIGNAL_PREFIX)) return;
        const fromId = sanitizeClientId(msg.from?.id);
        if (fromId && fromId !== p2p.inviteTarget) return;
        p2p.inviteTarget = null;
        clearRetainedInvite(msg);
        connectWithAnswerToken(msg.token, 'Adversaire trouvé : connexion…');
    } else if (msg.type === 'decline') {
        if (p2p.role !== 'host' || !p2p.inviteTarget) return;
        p2p.inviteTarget = null;
        resetP2PLobby({ closeConnection: true });
        setLobbyStatus('Votre adversaire a refusé l’invitation.', 'error');
    }
}

function clearRetainedInvite() {
    // Direct invites are published without retain, so there is nothing to clear.
}

function handleIncomingInvite(msg) {
    if (p2p.active || p2p.inRoom || p2p.lobbyBusy) return;
    const fromId = sanitizeClientId(msg.from?.id);
    if (!fromId || fromId === p2p.clientId) return;
    if (typeof msg.token !== 'string' || !msg.token.startsWith(SIGNAL_PREFIX)) return;
    const ts = Number(msg.ts);
    if (Number.isFinite(ts) && Date.now() - ts > 30_000) return;
    const name = sanitizeName(msg.from?.name, 'Adversaire');
    const config = sanitizeClockConfig(msg.config || {});
    p2p.pendingInvite = {
        from: fromId,
        name,
        token: msg.token,
        config,
        hostColor: msg.hostColor === 'b' ? 'b' : 'w'
    };
    openP2PModal({
        title: `Invitation de ${name}`,
        text: `Cadence : ${config.label}. Acceptez-vous la partie ?`,
        acceptText: 'Accepter',
        declineText: 'Refuser',
        onAccept: () => { acceptIncomingInvite(); },
        onDecline: () => { declineIncomingInvite(); }
    });
}

function declineIncomingInvite() {
    const invite = p2p.pendingInvite;
    p2p.pendingInvite = null;
    if (!invite) return;
    const client = p2p.signaling;
    if (client?.state === 'connected') {
        client.publish(inviteTopic(invite.from), JSON.stringify({
            v: 1,
            type: 'decline',
            from: { id: p2p.clientId, name: currentPresenceName() },
            ts: Date.now()
        }));
    }
}

async function acceptIncomingInvite() {
    const invite = p2p.pendingInvite;
    p2p.pendingInvite = null;
    if (!invite || p2p.active || p2p.inRoom || p2p.lobbyBusy) return;
    if (!P2PConnection.isSupported()) {
        showToast('WebRTC n’est pas disponible dans ce navigateur.', 'error');
        return;
    }
    const localName = readLobbyIdentity();
    p2p.lobbyBusy = true;
    p2p.role = 'guest';
    p2p.inRoom = true;
    p2p.localName = localName;
    p2p.helloName = '';
    p2p.startIssued = false;
    p2p.active = false;
    p2p.connected = false;
    p2p.gameId = null;
    p2p.remoteName = invite.name;
    p2p.pendingConfig = invite.config;
    p2p.hostColor = invite.hostColor;
    showLobbyPanel('waiting');
    setWaitingPanel('Invitation acceptée', `Connexion à ${invite.name}…`, 'Connexion en cours…');
    setLobbyStatus('Connexion à votre adversaire…', '');
    publishPresence();

    try {
        const conn = createConnection();
        const answerToken = await conn.acceptOffer(invite.token);
        if (p2p.connection !== conn || p2p.role !== 'guest') return;
        const client = ensureSignaling();
        const sent = client?.state === 'connected' && client.publish(inviteTopic(invite.from), JSON.stringify({
            v: 1,
            type: 'answer',
            from: { id: p2p.clientId, name: localName },
            token: answerToken,
            ts: Date.now()
        }));
        if (!sent) {
            resetP2PLobby({ closeConnection: true });
            setLobbyStatus('Impossible d’envoyer la réponse : réseau en ligne interrompu.', 'error');
            return;
        }
        setWaitingPanel('Invitation acceptée', `Réponse envoyée à ${invite.name}.`, 'Connexion en cours…');
        setLobbyStatus('Réponse envoyée. Connexion en cours…', 'success');
    } catch (err) {
        console.error('[P2P] acceptIncomingInvite failed', err);
        resetP2PLobby({ closeConnection: true });
        setLobbyStatus(connectionErrorMessage(err, 'Impossible de rejoindre cette invitation.'), 'error');
    } finally {
        p2p.lobbyBusy = false;
        updatePeersListState();
    }
}

async function connectWithAnswerToken(token, statusText = 'Connexion à votre adversaire…') {
    const conn = p2p.connection;
    if (!conn) return;
    setLobbyStatus(statusText, '');
    try {
        await conn.acceptAnswer(token);
        if (p2p.connection !== conn) return;
        setLobbyStatus('Connecté. Échange des informations de partie…', 'success');
    } catch (err) {
        console.error('[P2P] signalling acceptAnswer failed', err);
        setLobbyStatus(connectionErrorMessage(err, 'La connexion a échoué.'), 'error');
    }
}

// --- 6-character rooms ------------------------------------------------------

function subscribeRoom(code, role) {
    const client = p2p.signaling;
    if (!client) return;
    const topics = role === 'host'
        ? [roomAnswerTopic(code), roomJoinTopic(code)]
        : [roomOfferTopic(code)];
    p2p.roomTopics = topics;
    client.subscribe(topics);
}

function publishRoomOffer() {
    const client = p2p.signaling;
    if (!client || client.state !== 'connected') return;
    if (p2p.role !== 'host' || !p2p.roomCode || !p2p.roomOfferToken) return;
    const config = p2p.pendingConfig || normalizeLobbyConfig({
        timeControl: gameSettings.timeControl,
        customTime: gameSettings.customTime
    });
    client.publish(roomOfferTopic(p2p.roomCode), JSON.stringify({
        v: 1,
        type: 'offer',
        from: { id: p2p.clientId, name: p2p.localName },
        config,
        hostColor: p2p.chosenHostColor === 'b' ? 'b' : 'w',
        token: p2p.roomOfferToken,
        ts: Date.now()
    }), { retain: true });
}

function publishRoomJoin(code) {
    const client = p2p.signaling;
    if (!client || client.state !== 'connected') return;
    client.publish(roomJoinTopic(code), JSON.stringify({
        v: 1,
        type: 'join',
        from: { id: p2p.clientId, name: currentPresenceName() },
        ts: Date.now()
    }));
}

function clearRoomHash() {
    try {
        if (window.location.hash.startsWith('#p2p=')) {
            const clean = window.location.pathname + window.location.search;
            window.history.replaceState(null, '', clean);
        }
    } catch (_) { }
}

function cancelRoomSignaling({ clearRetained = true, silent = false } = {}) {
    const client = p2p.signaling;
    if (p2p.roomJoinTimer) {
        clearInterval(p2p.roomJoinTimer);
        p2p.roomJoinTimer = null;
    }
    if (clearRetained && client?.state === 'connected' && p2p.role === 'host' && p2p.roomCode && p2p.roomOfferToken) {
        client.publish(roomOfferTopic(p2p.roomCode), '', { retain: true });
    }
    if (client && Array.isArray(p2p.roomTopics) && p2p.roomTopics.length) {
        client.unsubscribe(p2p.roomTopics);
    }
    const hadRoom = Boolean(p2p.roomCode);
    p2p.roomTopics = null;
    p2p.roomCode = null;
    p2p.roomOfferToken = null;
    p2p.roomAnswered = false;
    p2p.roomJoiners = new Map();
    p2p.inviteTarget = null;
    p2p.pendingInvite = null;
    if (hadRoom && !silent) clearRoomHash();
}

async function handleCreateRoom() {
    if (p2p.lobbyBusy || p2p.active || p2p.inRoom) return;
    if (!P2PConnection.isSupported()) {
        setLobbyStatus('WebRTC n’est pas disponible dans ce navigateur.', 'error');
        return;
    }
    const client = ensureSignaling();
    if (!client) {
        setLobbyStatus('Réseau en ligne indisponible dans ce navigateur.', 'error');
        return;
    }
    if (client.state !== 'connected') {
        setLobbyStatus('Connexion au réseau en ligne…', '');
        const ready = await waitForSignaling(8_000);
        if (!ready) {
            setLobbyStatus('Réseau en ligne indisponible : réessayez ou utilisez l’invitation manuelle.', 'error');
            return;
        }
    }

    readCustomTimeInputs();
    const localName = readLobbyIdentity();
    const config = normalizeLobbyConfig({
        timeControl: gameSettings.timeControl,
        customTime: gameSettings.customTime
    });
    const code = generateRoomCode();

    p2p.lobbyBusy = true;
    prepareHostSession(localName, config);
    p2p.roomCode = code;
    p2p.roomAnswered = false;
    p2p.roomJoiners = new Map();
    p2p.inviteTarget = null;

    const codeEl = document.getElementById('p2p-room-code');
    if (codeEl) codeEl.textContent = code;
    const linkEl = document.getElementById('p2p-room-link');
    if (linkEl) linkEl.value = buildRoomLink(window.location.href, code);

    showLobbyPanel('room');
    setLobbyStatus(`Salon ${code} créé. En attente d’un adversaire…`, '');
    subscribeRoom(code, 'host');
    publishPresence();
    try { window.history.replaceState(null, '', `#p2p=${code}`); } catch (_) { }

    try {
        const conn = createConnection();
        const token = await conn.createOffer();
        if (p2p.connection !== conn || p2p.role !== 'host' || p2p.roomCode !== code) return;
        p2p.roomOfferToken = token;
        publishRoomOffer();
    } catch (err) {
        console.error('[P2P] handleCreateRoom failed', err);
        resetP2PLobby({ closeConnection: true });
        setLobbyStatus(connectionErrorMessage(err, 'Impossible de créer le salon.'), 'error');
    } finally {
        p2p.lobbyBusy = false;
        updatePeersListState();
    }
}

async function joinRoomWithSignaling(rawCode) {
    if (p2p.lobbyBusy || p2p.active || p2p.inRoom) return;
    const code = normalizeRoomCode(rawCode);
    const roomInput = document.getElementById('p2p-room-input');
    if (roomInput && roomInput.value !== code) roomInput.value = code;
    if (!isValidRoomCode(code)) {
        setLobbyStatus('Entrez un code de salon à 6 caractères (lettres majuscules et chiffres).', 'error');
        roomInput?.focus();
        return;
    }
    if (!P2PConnection.isSupported()) {
        setLobbyStatus('WebRTC n’est pas disponible dans ce navigateur.', 'error');
        return;
    }
    const client = ensureSignaling();
    if (!client) {
        setLobbyStatus('Réseau en ligne indisponible dans ce navigateur.', 'error');
        return;
    }
    if (client.state !== 'connected') {
        setLobbyStatus(`Connexion au réseau pour rejoindre le salon ${code}…`, '');
        const ready = await waitForSignaling(8_000);
        if (!ready) {
            setLobbyStatus('Réseau en ligne indisponible : réessayez ou utilisez l’invitation manuelle.', 'error');
            return;
        }
    }
    handleJoinRoom(code);
}

function handleJoinRoom(code) {
    if (p2p.lobbyBusy || p2p.active || p2p.inRoom) return;
    const client = p2p.signaling;
    if (!client || client.state !== 'connected') {
        setLobbyStatus('Réseau en ligne indisponible : réessayez dans un instant.', 'error');
        return;
    }
    const localName = readLobbyIdentity();
    p2p.role = 'guest';
    p2p.inRoom = true;
    p2p.roomCode = code;
    p2p.roomAnswered = false;
    p2p.roomOfferToken = null;
    p2p.roomJoinedAt = Date.now();
    p2p.localName = localName;
    p2p.helloName = '';
    p2p.startIssued = false;
    p2p.active = false;
    p2p.connected = false;
    p2p.gameId = null;

    showLobbyPanel('waiting');
    setWaitingPanel(`Salon ${code}`, 'Recherche de l’hôte du salon…', 'En attente de l’hôte…');
    setLobbyStatus(`Connexion au salon ${code}…`, '');
    publishPresence();

    subscribeRoom(code, 'guest');
    publishRoomJoin(code);

    if (p2p.roomJoinTimer) clearInterval(p2p.roomJoinTimer);
    p2p.roomJoinTimer = setInterval(() => {
        if (p2p.role !== 'guest' || p2p.roomCode !== code || p2p.roomAnswered || p2p.connected) {
            clearInterval(p2p.roomJoinTimer);
            p2p.roomJoinTimer = null;
            return;
        }
        if (Date.now() - p2p.roomJoinedAt > 30_000) {
            clearInterval(p2p.roomJoinTimer);
            p2p.roomJoinTimer = null;
            resetP2PLobby({ closeConnection: true });
            setLobbyStatus(`Aucun hôte trouvé pour le salon ${code}. Vérifiez le code puis réessayez.`, 'error');
            return;
        }
        publishRoomJoin(code);
        const st = p2p.signaling;
        if (st && st.state === 'connected' && Array.isArray(p2p.roomTopics)) st.subscribe(p2p.roomTopics);
    }, 2000);
}

function handleRoomTopicMessage(room, payload) {
    if (!p2p.roomCode || room.code !== p2p.roomCode) return;
    if (typeof payload !== 'string' || !payload) return;
    const msg = parseSignalPayload(payload);
    if (!msg) return;

    if (room.kind === 'join') {
        if (p2p.role !== 'host' || !p2p.roomOfferToken || !p2p.connection) return;
        const fromId = sanitizeClientId(msg.from?.id);
        if (!fromId || fromId === p2p.clientId) return;
        const joiner = sanitizeName(msg.from?.name, 'Adversaire');
        p2p.roomJoiners.set(fromId, joiner);
        publishRoomOffer();
        if (p2p.lobbyStep === 'room') setLobbyStatus(`${joiner} arrive dans le salon…`, 'success');
        return;
    }

    if (room.kind === 'offer') {
        if (p2p.role !== 'guest' || p2p.roomAnswered || p2p.connected) return;
        const fromId = sanitizeClientId(msg.from?.id);
        if (!fromId || fromId === p2p.clientId) return;
        if (typeof msg.token !== 'string' || !msg.token.startsWith(SIGNAL_PREFIX)) return;
        const ts = Number(msg.ts);
        if (Number.isFinite(ts) && Date.now() - ts > ROOM_OFFER_MAX_AGE_MS) return;
        acceptRoomOffer(room.code, msg, fromId);
        return;
    }

    if (room.kind === 'answer') {
        if (p2p.role !== 'host' || !p2p.roomOfferToken || !p2p.connection || p2p.connected || p2p.active) return;
        if (typeof msg.token !== 'string' || !msg.token.startsWith(SIGNAL_PREFIX)) return;
        const fromId = sanitizeClientId(msg.from?.id);
        if (fromId && fromId === p2p.clientId) return;
        p2p.roomAnswered = true;
        if (p2p.roomJoinTimer) {
            clearInterval(p2p.roomJoinTimer);
            p2p.roomJoinTimer = null;
        }
        // Remove the retained offer now that a guest answered.
        const client = p2p.signaling;
        if (client?.state === 'connected') {
            client.publish(roomOfferTopic(p2p.roomCode), '', { retain: true });
        }
        p2p.roomOfferToken = null;
        connectWithAnswerToken(msg.token, 'Adversaire trouvé : connexion…');
    }
}

async function acceptRoomOffer(code, msg, fromId) {
    if (p2p.role !== 'guest' || p2p.roomAnswered || p2p.roomCode !== code) return;
    p2p.roomAnswered = true;
    if (p2p.roomJoinTimer) {
        clearInterval(p2p.roomJoinTimer);
        p2p.roomJoinTimer = null;
    }
    const hostName = sanitizeName(msg.from?.name, 'Hôte');
    const localName = readLobbyIdentity();
    p2p.localName = localName;
    p2p.remoteName = hostName;
    p2p.pendingConfig = sanitizeClockConfig(msg.config || {});
    p2p.hostColor = msg.hostColor === 'b' ? 'b' : 'w';
    showLobbyPanel('waiting');
    setWaitingPanel(`Salon ${code}`, `Hôte trouvé : ${hostName}. Connexion…`, 'Connexion en cours…');
    setLobbyStatus(`Hôte trouvé (${hostName}). Connexion…`, 'success');

    try {
        const conn = createConnection();
        const answerToken = await conn.acceptOffer(msg.token);
        if (p2p.connection !== conn || p2p.role !== 'guest' || p2p.roomCode !== code) return;
        const client = ensureSignaling();
        const sent = client?.state === 'connected' && client.publish(roomAnswerTopic(code), JSON.stringify({
            v: 1,
            type: 'answer',
            from: { id: p2p.clientId, name: localName },
            token: answerToken,
            ts: Date.now()
        }));
        if (!sent) {
            resetP2PLobby({ closeConnection: true });
            setLobbyStatus('Impossible de répondre à l’hôte : réseau en ligne interrompu.', 'error');
            return;
        }
        setWaitingPanel(`Salon ${code}`, `Réponse envoyée à ${hostName}.`, 'Connexion en cours…');
    } catch (err) {
        console.error('[P2P] acceptRoomOffer failed', err);
        resetP2PLobby({ closeConnection: true });
        setLobbyStatus(connectionErrorMessage(err, 'Impossible de rejoindre ce salon.'), 'error');
    }
}

// --- Connection events ------------------------------------------------------

function onP2POpen() {
    p2p.connected = true;
    p2p.disconnectNotified = false;
    if (p2p.roomCode || p2p.inviteTarget) cancelRoomSignaling({ clearRetained: true });
    publishPresence();
    updateOnlineGameStatus();

    if (!p2p.active) {
        sendP2P('hello', { name: p2p.localName });
        if (p2p.role === 'host') {
            setLobbyStatus('Adversaire connecté. Préparation de la partie…', 'success');
            // The host waits for the guest's `hello` (which carries their
            // pseudo) before sending the authoritative `start` message.
            if (p2p.helloName && !p2p.startIssued) hostSendStart();
        } else {
            setLobbyStatus('Connecté à l’hôte. Préparation de la partie…', 'success');
        }
    } else {
        updateControlsState();
    }
}

function onP2PState(event) {
    const state = event.detail?.state;
    if (state === 'connected') {
        p2p.connected = Boolean(p2p.connection?.isOpen);
    } else if (state === 'disconnected' || state === 'failed' || state === 'closed') {
        p2p.connected = false;
        if (p2p.active && !gameState.isGameOver && !p2p.disconnectNotified &&
            state !== 'closed') {
            p2p.disconnectNotified = true;
            showToast('Connexion instable avec l’adversaire. La partie est en pause.', 'error');
            appendChatLine({ system: true, text: 'Connexion interrompue. La partie reprendra si la connexion revient.' });
        }
    }
    updateOnlineGameStatus();
    if (p2p.active) updateControlsState();
}

function onP2PClose() {
    const wasConnected = p2p.connected;
    p2p.connected = false;

    if (p2p.active && !gameState.isGameOver && !p2p.opponentLeft) {
        const connState = p2p.connection?.state;
        if (connState === 'closed' || connState === 'failed') {
            appendChatLine({ system: true, text: 'Connexion perdue avec l’adversaire.' });
            if (!p2p.disconnectNotified) {
                p2p.disconnectNotified = true;
                showToast('Connexion perdue avec l’adversaire.', 'error');
            }
        }
        updateControlsState();
        updateRematchUI();
    } else if (!p2p.active && p2p.inRoom && wasConnected) {
        setLobbyStatus('Connexion fermée.', 'error');
    }
    updateOnlineGameStatus();
}

function onP2PLatency(event) {
    const ping = document.getElementById('p2p-ping');
    if (!ping) return;
    const latency = event.detail?.latency;
    ping.textContent = p2p.connected && Number.isFinite(latency) ? `${latency} ms` : '';
}

function onP2PError(event) {
    const message = event.detail?.message || 'Erreur de connexion.';
    showToast(message, 'error');
    if (!p2p.active) setLobbyStatus(message, 'error');
}

// --- Starting a round -------------------------------------------------------

function hostSendStart({ swapColors = false, rematch = false } = {}) {
    if (p2p.role !== 'host' || !p2p.connected || !p2p.connection?.isOpen) return;
    if (!rematch && p2p.startIssued) return;

    if (swapColors && (p2p.hostColor === 'w' || p2p.hostColor === 'b')) {
        p2p.hostColor = otherColor(p2p.hostColor);
    } else if (p2p.hostColor !== 'w' && p2p.hostColor !== 'b') {
        p2p.hostColor = p2p.chosenHostColor || resolveHostColor();
    }

    const hostColor = p2p.hostColor;
    const hostName = sanitizeName(p2p.localName, 'Hôte');
    const guestName = sanitizeName(p2p.helloName || p2p.remoteName, 'Invité');
    const whiteName = hostColor === 'w' ? hostName : guestName;
    const blackName = hostColor === 'w' ? guestName : hostName;

    const baseConfig = rematch
        ? (p2p.config || p2p.pendingConfig)
        : (p2p.pendingConfig || p2p.config);
    const clockConfig = sanitizeClockConfig(
        baseConfig && typeof baseConfig === 'object'
            ? baseConfig
            : normalizeLobbyConfig({ timeControl: gameSettings.timeControl, customTime: gameSettings.customTime })
    );

    const gameId = rematch
        ? `g${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`
        : (p2p.gameId || `g${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`);

    const msg = {
        gameId,
        hostColor,
        whiteName,
        blackName,
        hostName,
        clockConfig
    };

    if (rematch || !p2p.gameId) p2p.gameId = gameId;
    if (!sendP2P('start', msg)) return;
    if (!rematch) p2p.startIssued = true;

    beginOnlineGame({
        gameId,
        hostColor,
        whiteName,
        blackName,
        hostName,
        guestName,
        clockConfig
    });
}

function handleHelloMessage(msg) {
    const fallback = p2p.role === 'host' ? 'Invité' : 'Hôte';
    p2p.helloName = sanitizeName(msg.name, fallback);
    if (p2p.role === 'host' && p2p.connected && !p2p.startIssued && !p2p.active) {
        hostSendStart();
    }
}

function handleStartMessage(msg) {
    if (p2p.role !== 'guest') return;
    if (!isValidStartMessage(msg)) return;
    if (p2p.active && !gameState.isGameOver) return;

    const hostColor = msg.hostColor;
    const clockConfig = sanitizeClockConfig(msg.clockConfig);
    const hostName = sanitizeName(msg.hostName || p2p.helloName, 'Hôte');
    const guestName = p2p.localName;
    const whiteName = sanitizeName(msg.whiteName, hostColor === 'w' ? hostName : guestName);
    const blackName = sanitizeName(msg.blackName, hostColor === 'w' ? guestName : hostName);

    p2p.startIssued = true;
    beginOnlineGame({
        gameId: String(msg.gameId),
        hostColor,
        whiteName,
        blackName,
        hostName,
        guestName,
        clockConfig
    });
}

function beginOnlineGame({ gameId, hostColor, whiteName, blackName, hostName, guestName, clockConfig }) {
    const localIsHost = p2p.role === 'host';
    const localName = localIsHost ? hostName : guestName;
    const remoteName = localIsHost ? guestName : hostName;
    const localColor = localIsHost ? hostColor : otherColor(hostColor);

    p2p.active = true;
    p2p.inRoom = true;
    p2p.connected = Boolean(p2p.connection?.isOpen);
    p2p.gameId = gameId;
    p2p.hostColor = hostColor;
    p2p.localColor = localColor;
    p2p.remoteColor = otherColor(localColor);
    p2p.localName = sanitizeName(localName, 'Joueur');
    p2p.remoteName = sanitizeName(remoteName, 'Adversaire');
    p2p.hostName = hostName;
    p2p.guestName = guestName;
    p2p.whiteName = whiteName;
    p2p.blackName = blackName;
    p2p.config = sanitizeClockConfig(clockConfig);
    p2p.clock = null;
    p2p.drawLocal = false;
    p2p.drawRemote = false;
    p2p.rematchLocal = false;
    p2p.rematchRemote = false;
    p2p.lastResult = null;
    p2p.opponentLeft = false;
    p2p.disconnectNotified = false;

    closeP2PModal(false);
    elements.status.overlay.classList.add('hidden');
    elements.screens.end.classList.add('hidden');
    elements.screens.menu.style.display = 'none';

    const chatCard = document.getElementById('p2p-chat-card');
    if (chatCard) chatCard.classList.remove('hidden');
    clearChatUnread();
    const chatInput = document.getElementById('p2p-chat-input');
    if (chatInput) {
        chatInput.disabled = false;
        chatInput.value = '';
    }

    startGame();
    updateOnlineGameStatus();
    updateControlsState();
    playSound('start');
}

// --- In-game messages -------------------------------------------------------

function handleP2PMessage(event) {
    const msg = event.detail;
    if (!msg || typeof msg.type !== 'string') return;
    if (msg.v !== P2P_PROTOCOL_VERSION) return;

    switch (msg.type) {
        case 'hello':
            handleHelloMessage(msg);
            break;
        case 'start':
            handleStartMessage(msg);
            break;
        case 'move':
            handleMoveMessage(msg);
            break;
        case 'gameOver':
            handleGameOverMessage(msg);
            break;
        case 'drawOffer':
            handleDrawOfferMessage(msg);
            break;
        case 'drawAccept':
            handleDrawAcceptMessage(msg);
            break;
        case 'drawDecline':
            handleDrawDeclineMessage(msg);
            break;
        case 'rematchOffer':
            handleRematchOfferMessage(msg);
            break;
        case 'rematchAccept':
            handleRematchAcceptMessage(msg);
            break;
        case 'chat':
            handleChatMessage(msg);
            break;
        case 'leave':
            handleRemoteLeaveMessage(msg);
            break;
        case 'syncRequest':
            handleSyncRequestMessage(msg);
            break;
        case 'syncState':
            handleSyncStateMessage(msg);
            break;
        default:
            break;
    }
}

function handleMoveMessage(msg) {
    if (!isP2PGameActive() || gameState.isGameOver) return;
    if (msg.gameId !== p2p.gameId) return;
    if (!isValidMoveMessage(msg)) return;
    if (msg.ply !== gameState.history.length + 1) return;
    if (game.turn() !== p2p.remoteColor) return;

    // Ignore a move that arrives after the sender's clock already expired.
    const rem = p2p.clock?.remaining(Date.now());
    if (rem && !rem.unlimited) {
        const key = p2p.remoteColor === 'w' ? 'whiteMs' : 'blackMs';
        if (rem[key] <= 0) {
            triggerOnlineFlag(p2p.remoteColor);
            return;
        }
    }

    const clock = msg.clock && typeof msg.clock === 'object'
        ? { whiteMs: msg.clock.whiteMs, blackMs: msg.clock.blackMs }
        : {};
    const move = finalizeMove(msg.from, msg.to, msg.promotion || 'q', 'remote', clock);
    if (move) updateControlsState();
}

function handleGameOverMessage(msg) {
    if (!isP2PGameActive() || gameState.isGameOver) return;
    if (msg.gameId !== p2p.gameId) return;
    // Allow a one-ply difference: a flag can be declared while the last move
    // is still in flight on the reliable channel.
    if (!Number.isInteger(msg.ply) || Math.abs(msg.ply - gameState.history.length) > 1) return;
    const winner = normalizeWinnerColor(msg.winner) || 'draw';
    const reason = typeof msg.reason === 'string' ? msg.reason.slice(0, 60) : 'Partie terminée';
    endGame(winner, reason, { remote: true });
}

function handleRemoteLeaveMessage(msg) {
    p2p.opponentLeft = true;
    if (p2p.active && !gameState.resultDeclared) {
        const reason = msg?.reason === 'Abandon' ? 'Abandon de l’adversaire' : 'Adversaire parti';
        endGame(p2p.localColor, reason, { remote: true });
    }
    appendChatLine({ system: true, text: 'Votre adversaire a quitté la partie.' });
    showToast('Votre adversaire a quitté la partie.', 'info');

    // The peer is gone: tear the transport down without triggering the
    // "connection lost" path again.
    const conn = p2p.connection;
    p2p.connection = null;
    p2p.connected = false;
    if (conn) {
        conn.removeEventListener('open', onP2POpen);
        conn.removeEventListener('state', onP2PState);
        conn.removeEventListener('close', onP2PClose);
        conn.removeEventListener('message', handleP2PMessage);
        conn.removeEventListener('latency', onP2PLatency);
        conn.removeEventListener('error', onP2PError);
        try { conn.reset(); } catch (_) { }
    }

    updateOnlineGameStatus();
    updateControlsState();
    updateRematchUI();
    setRematchStatus('Votre adversaire a quitté la partie.');
    const playAgainBtn = document.getElementById('modal-play-again');
    if (playAgainBtn) playAgainBtn.disabled = true;
    const quick = document.getElementById('quick-rematch');
    if (quick) quick.disabled = true;
}

function handleSyncRequestMessage(msg) {
    if (!p2p.active || !p2p.connected || msg.gameId !== p2p.gameId) return;
    const rem = p2p.clock?.remaining(Date.now());
    if (!rem) return;
    sendP2P('syncState', {
        gameId: p2p.gameId,
        ply: gameState.history.length,
        fen: game.fen(),
        turn: rem.turn,
        whiteMs: rem.whiteMs,
        blackMs: rem.blackMs
    });
}

function handleSyncStateMessage(msg) {
    if (!p2p.active || msg.gameId !== p2p.gameId) return;
    if (msg.ply !== gameState.history.length) return;
    if (!p2p.clock) return;
    p2p.clock.sync({
        turn: msg.turn,
        whiteMs: msg.whiteMs,
        blackMs: msg.blackMs,
        running: !gameState.isGameOver
    }, Date.now());
    updateTimerDisplay();
    scheduleOnlineFlagCheck();
}

// --- Draw, rematch, chat ----------------------------------------------------

function offerDraw() {
    if (!isP2PGameActive() || gameState.isGameOver) return;
    if (!p2p.connected) {
        showToast('Connexion interrompue : impossible de proposer la nulle.', 'error');
        return;
    }
    if (p2p.drawRemote) {
        acceptDrawOffer();
        return;
    }
    if (p2p.drawLocal) {
        showToast('Proposition de nulle déjà envoyée.', 'info');
        return;
    }
    p2p.drawLocal = true;
    sendP2P('drawOffer', { gameId: p2p.gameId });
    appendChatLine({ system: true, text: 'Vous proposez la nulle.' });
    showToast('Proposition de nulle envoyée.', 'info');
    updateControlsState();
}

function acceptDrawOffer() {
    if (!isP2PGameActive() || gameState.isGameOver) return;
    if (!p2p.connected) {
        p2p.drawRemote = false;
        updateControlsState();
        showToast('Connexion interrompue.', 'error');
        return;
    }
    sendP2P('drawAccept', { gameId: p2p.gameId });
    p2p.drawLocal = true;
    p2p.drawRemote = true;
    endGame('draw', 'Accord mutuel');
}

function declineDrawOffer() {
    if (!isP2PGameActive()) return;
    p2p.drawRemote = false;
    if (p2p.connected) sendP2P('drawDecline', { gameId: p2p.gameId });
    appendChatLine({ system: true, text: 'Vous refusez la nulle.' });
    updateControlsState();
}

function handleDrawOfferMessage(msg) {
    if (!p2p.active || gameState.isGameOver) return;
    if (msg.gameId !== p2p.gameId) return;
    p2p.drawRemote = true;
    updateControlsState();
    appendChatLine({ system: true, text: `${p2p.remoteName} propose la nulle.` });
    showToast(`${p2p.remoteName} propose la nulle.`, 'info');
    openP2PModal({
        title: 'Proposition de nulle',
        text: 'Votre adversaire propose une partie nulle.',
        acceptText: 'Accepter',
        declineText: 'Refuser',
        onAccept: () => acceptDrawOffer(),
        onDecline: () => declineDrawOffer()
    });
}

function handleDrawAcceptMessage(msg) {
    if (!p2p.active || gameState.isGameOver) return;
    if (msg.gameId !== p2p.gameId) return;
    closeP2PModal(false);
    p2p.drawLocal = true;
    p2p.drawRemote = true;
    endGame('draw', 'Accord mutuel', { remote: true });
}

function handleDrawDeclineMessage(msg) {
    if (!p2p.active || gameState.isGameOver) return;
    if (msg.gameId !== p2p.gameId) return;
    p2p.drawLocal = false;
    updateControlsState();
    appendChatLine({ system: true, text: `${p2p.remoteName} refuse la nulle.` });
    showToast('Votre proposition de nulle a été refusée.', 'info');
}

function setRematchStatus(text) {
    const el = document.getElementById('rematch-status');
    if (!el) return;
    el.textContent = text || '';
    el.classList.toggle('hidden', !text);
}

function updateRematchUI() {
    if (!isP2PGameActive() || !gameState.isGameOver) return;
    const playAgainBtn = document.getElementById('modal-play-again');
    const quickRematch = document.getElementById('quick-rematch');
    const waiting = p2p.rematchLocal && !p2p.rematchRemote;
    const canAccept = p2p.connected && (!waiting);

    if (playAgainBtn) {
        playAgainBtn.disabled = !canAccept;
        if (waiting) {
            playAgainBtn.innerHTML = '<i class="fas fa-hourglass-half"></i> En attente…';
        } else if (p2p.rematchRemote) {
            playAgainBtn.innerHTML = '<i class="fas fa-redo"></i> Accepter la revanche';
        } else {
            playAgainBtn.innerHTML = '<i class="fas fa-redo"></i> Proposer une revanche';
        }
    }
    if (quickRematch) quickRematch.disabled = !canAccept;

    if (p2p.rematchRemote && !p2p.rematchLocal) {
        setRematchStatus(`${p2p.remoteName} propose une revanche.`);
    } else if (waiting) {
        setRematchStatus('En attente de la réponse de votre adversaire…');
    } else if (p2p.rematchLocal && p2p.rematchRemote) {
        setRematchStatus('Lancement de la revanche…');
    } else if (!p2p.opponentLeft) {
        setRematchStatus('');
    }
}

function requestRematch() {
    if (!isP2PGameActive() || !gameState.isGameOver) return;
    if (!p2p.connected) {
        showToast('Connexion interrompue : impossible de proposer une revanche.', 'error');
        return;
    }
    if (p2p.rematchRemote) {
        acceptRematch();
        return;
    }
    if (p2p.rematchLocal) {
        showToast('Demande de revanche déjà envoyée.', 'info');
        return;
    }
    p2p.rematchLocal = true;
    sendP2P('rematchOffer', { gameId: p2p.gameId });
    updateRematchUI();
}

function acceptRematch() {
    if (!isP2PGameActive() || !gameState.isGameOver || !p2p.connected) return;
    if (p2p.role === 'host') {
        p2p.rematchLocal = false;
        p2p.rematchRemote = false;
        hostSendStart({ swapColors: true, rematch: true });
    } else {
        sendP2P('rematchAccept', { gameId: p2p.gameId });
        setRematchStatus('Revanche acceptée. Préparation de la partie…');
    }
}

function handleRematchOfferMessage(msg) {
    if (!p2p.active || !p2p.connected || !gameState.isGameOver) return;
    if (msg.gameId !== p2p.gameId) return;
    p2p.rematchRemote = true;
    if (p2p.rematchLocal) {
        acceptRematch();
        return;
    }
    updateRematchUI();
    showToast(`${p2p.remoteName} propose une revanche.`, 'info');
}

function handleRematchAcceptMessage(msg) {
    if (p2p.role !== 'host' || !p2p.active || !p2p.connected || !gameState.isGameOver) return;
    if (msg.gameId !== p2p.gameId) return;
    p2p.rematchLocal = false;
    p2p.rematchRemote = false;
    hostSendStart({ swapColors: true, rematch: true });
}

function handleChatSubmit(e) {
    e.preventDefault();
    const input = document.getElementById('p2p-chat-input');
    if (!input) return;
    const text = sanitizeChat(input.value);
    if (!text) return;
    if (!p2p.connected) {
        showToast('Connexion interrompue : message non envoyé.', 'error');
        return;
    }
    if (!sendP2P('chat', { text })) {
        showToast('Message non envoyé.', 'error');
        return;
    }
    input.value = '';
    appendChatLine({ mine: true, author: p2p.localName, text });
}

function handleChatMessage(msg) {
    const text = sanitizeChat(msg.text);
    if (!text) return;
    appendChatLine({ mine: false, author: p2p.remoteName, text });
    const chatCard = document.getElementById('p2p-chat-card');
    if (document.hidden || !chatCard || chatCard.classList.contains('hidden')) {
        bumpChatUnread();
    }
}

function appendChatLine({ mine = false, system = false, author = '', text = '' }) {
    const box = document.getElementById('p2p-chat-messages');
    if (!box) return;
    const line = document.createElement('div');
    line.className = 'chat-line' + (system ? ' system' : (mine ? ' mine' : ''));
    if (!system && author) {
        const name = document.createElement('span');
        name.className = 'chat-author';
        name.textContent = author;
        line.appendChild(name);
    }
    line.appendChild(document.createTextNode(text));
    box.appendChild(line);
    while (box.children.length > 120) box.removeChild(box.firstChild);
    box.scrollTop = box.scrollHeight;
}

function bumpChatUnread() {
    const badge = document.getElementById('p2p-chat-unread');
    if (!badge) return;
    const n = (parseInt(badge.textContent, 10) || 0) + 1;
    badge.textContent = String(Math.min(n, 99));
    badge.classList.remove('hidden');
}

function clearChatUnread() {
    const badge = document.getElementById('p2p-chat-unread');
    if (!badge) return;
    badge.textContent = '0';
    badge.classList.add('hidden');
}

// --- Online clock ticker & flag ---------------------------------------------

function startOnlineTicker() {
    stopOnlineTicker();
    if (!isP2PGameActive()) return;
    p2p.tickHandle = setInterval(() => {
        if (!isP2PGameActive() || gameState.isGameOver) return;
        updateTimerDisplay();
        scheduleOnlineFlagCheck();
    }, 100);
    updateTimerDisplay();
    scheduleOnlineFlagCheck();
}

function stopOnlineTicker() {
    if (p2p.tickHandle) {
        clearInterval(p2p.tickHandle);
        p2p.tickHandle = null;
    }
    clearOnlineFlagTimer();
}

function clearOnlineFlagTimer() {
    if (p2p.flagTimer) {
        clearTimeout(p2p.flagTimer);
        p2p.flagTimer = null;
    }
}

function scheduleOnlineFlagCheck() {
    clearOnlineFlagTimer();
    if (!isP2PGameActive() || gameState.isGameOver || !p2p.clock) return;
    const rem = p2p.clock.remaining(Date.now());
    if (rem.unlimited || !rem.running) return;
    const key = rem.turn === 'w' ? 'whiteMs' : 'blackMs';
    if (rem[key] <= 0) {
        triggerOnlineFlag(rem.turn);
        return;
    }
    p2p.flagTimer = setTimeout(() => {
        p2p.flagTimer = null;
        if (!isP2PGameActive() || gameState.isGameOver || !p2p.clock) return;
        const current = p2p.clock.remaining(Date.now());
        if (current.unlimited || !current.running) return;
        const k = current.turn === 'w' ? 'whiteMs' : 'blackMs';
        if (current[k] <= 0) triggerOnlineFlag(current.turn);
    }, rem[key] + 15);
}

function triggerOnlineFlag(flaggedColor) {
    if (!isP2PGameActive() || gameState.isGameOver) return;
    const rem = p2p.clock?.remaining(Date.now());
    if (rem && !rem.unlimited) {
        const key = flaggedColor === 'w' ? 'whiteMs' : 'blackMs';
        // Small grace window to absorb network jitter between peers.
        if (rem[key] > 250) {
            scheduleOnlineFlagCheck();
            return;
        }
    }
    clearOnlineFlagTimer();
    endGame(otherColor(flaggedColor), 'Temps épuisé');
}

// --- UI helpers -------------------------------------------------------------

// Mode « sur une table » : JcJ local, téléphone/tablette posé à plat entre les joueurs.
// Les Blancs et les Noirs restent toujours de leur côté ; seules les pièces tournent à 180° vers le joueur au trait.
function isTableModeActive() {
    return Boolean(gameSettings.tableMode) && gameSettings.mode === 'human' && !isP2PGameActive();
}

function isTopSideTurn() {
    if (!game) return false;
    const topColor = boardConfig.orientation === 'white' ? 'b' : 'w';
    return game.turn() === topColor;
}

function syncTableModeTurnOrientation({ animate = false } = {}) {
    const shouldRotateTop = isTableModeActive() && isTopSideTurn();
    if (!animate || document.body.classList.contains('table-turn-top') === shouldRotateTop) {
        document.body.classList.toggle('table-turn-top', shouldRotateTop);
        return;
    }
    requestAnimationFrame(() => {
        requestAnimationFrame(() => {
            document.body.classList.toggle('table-turn-top', shouldRotateTop);
        });
    });
}

function syncTableModeUI({ rerender = true } = {}) {
    const active = isTableModeActive();
    document.body.classList.toggle('table-mode', active);
    const flipToggle = document.getElementById('flip-board-toggle');
    if (flipToggle) {
        flipToggle.disabled = Boolean(gameSettings.tableMode);
        flipToggle.closest('.setting-row')?.setAttribute(
            'title',
            gameSettings.tableMode ? 'Désactivé en mode table (les camps restent fixes).' : ''
        );
    }
    const tableToggle = document.getElementById('table-mode-toggle');
    const menuTableToggle = document.getElementById('menu-table-mode-toggle');
    if (tableToggle) tableToggle.checked = Boolean(gameSettings.tableMode);
    if (menuTableToggle) menuTableToggle.checked = Boolean(gameSettings.tableMode);
    syncTableModeTurnOrientation({ animate: false });
    if (rerender && game && elements.board) {
        applyPlayerIdentityUI();
        renderBoard();
    }
}

function applyPlayerIdentityUI() {
    const topAvatar = document.getElementById('top-avatar');
    const topName = document.getElementById('top-player-name');
    const topRating = document.getElementById('top-player-rating');
    const bottomName = document.getElementById('bottom-player-name');
    const bottomRating = document.getElementById('bottom-player-rating');
    if (!topName || !bottomName) return;

    if (isP2PGameActive()) {
        const bottomIsWhite = boardConfig.orientation === 'white';
        const bottomColor = bottomIsWhite ? 'w' : 'b';
        if (topAvatar) {
            topAvatar.classList.remove('has-avatar', 'bot-gotham', 'bot-mittens');
            topAvatar.innerHTML = '<i class="fas fa-user-secret"></i>';
        }
        topName.textContent = bottomIsWhite ? p2p.blackName : p2p.whiteName;
        bottomName.textContent = bottomColor === 'w' ? p2p.whiteName : p2p.blackName;
        if (topRating) topRating.textContent = bottomIsWhite ? 'Noirs' : 'Blancs';
        if (bottomRating) bottomRating.textContent = bottomIsWhite ? 'Blancs' : 'Noirs';
        return;
    }

    if (topRating) topRating.textContent = '1200';
    if (bottomRating) bottomRating.textContent = '1200';
    if (topAvatar) {
        topAvatar.classList.remove('has-avatar', 'bot-gotham', 'bot-mittens');
        topAvatar.innerHTML = '<i class="fas fa-user-secret"></i>';
    }

    const bottomAvatar = document.getElementById('bottom-avatar');
    if (bottomAvatar && gameSettings.mode !== 'ai-vs-ai') {
        bottomAvatar.classList.remove('has-avatar', 'bot-gotham', 'bot-mittens');
        bottomAvatar.style.background = '';
        bottomAvatar.innerHTML = '<i class="fas fa-user"></i>';
    }
    if (gameSettings.mode === 'ai') {
        bottomName.textContent = 'Vous';
        applyBotUI();
    } else if (gameSettings.mode === 'human') {
        if (gameSettings.tableMode) {
            // Chaque joueur voit son camp indiqué de son côté de la table.
            const bottomIsWhite = boardConfig.orientation === 'white';
            topName.textContent = bottomIsWhite ? 'Noirs' : 'Blancs';
            bottomName.textContent = bottomIsWhite ? 'Blancs' : 'Noirs';
            if (topRating) topRating.textContent = '';
            if (bottomRating) bottomRating.textContent = '';
        } else {
            topName.textContent = 'Adversaire';
            bottomName.textContent = 'Vous';
        }
    } else if (gameSettings.mode === 'ai-vs-ai') {
        applyBotUI();
        syncAiVsAiLiveBar();
    } else {
        topName.textContent = 'Adversaire';
        bottomName.textContent = 'Vous';
    }
}

function updateOnlineGameStatus() {
    const bar = document.getElementById('p2p-game-status');
    const textEl = document.getElementById('p2p-game-status-text');
    const ping = document.getElementById('p2p-ping');
    const leaveBtn = document.getElementById('p2p-leave-btn');
    if (!bar) return;

    const show = isP2PGameActive() || (p2p.inRoom && p2p.connected);
    bar.classList.toggle('hidden', !show);
    if (!show) {
        if (ping) ping.textContent = '';
        return;
    }

    bar.classList.toggle('disconnected', !p2p.connected);
    if (textEl) {
        if (p2p.active) {
            if (p2p.connected) {
                const color = p2p.localColor === 'w' ? 'Blancs' : 'Noirs';
                textEl.textContent = `${p2p.localName} (${color}) vs ${p2p.remoteName} · ${p2p.config?.label || 'En ligne'}`;
            } else {
                textEl.textContent = `Connexion perdue · ${p2p.remoteName}`;
            }
        } else {
            textEl.textContent = p2p.connected ? 'Connecté · préparation de la partie' : 'En ligne · connexion en cours';
        }
    }
    if (ping) {
        const latency = p2p.connection?.latency;
        ping.textContent = p2p.connected && Number.isFinite(latency) ? `${latency} ms` : '';
    }
    if (leaveBtn) leaveBtn.classList.remove('hidden');
}

function flipBoard() {
    boardConfig.orientation = boardConfig.orientation === 'white' ? 'black' : 'white';
    applyPlayerIdentityUI();
    renderBoard();
    syncTableModeTurnOrientation({ animate: false });
    evalBarController?.setOrientation(boardConfig.orientation);
    updateTimerDisplay();
    updateCapturedPieces();
}

function openP2PModal({
    title = 'Confirmer',
    text = '',
    acceptText = 'Confirmer',
    declineText = 'Annuler',
    onAccept = null,
    onDecline = null
} = {}) {
    const modal = document.getElementById('p2p-modal');
    if (!modal) return;
    const titleEl = document.getElementById('p2p-modal-title');
    const textEl = document.getElementById('p2p-modal-text');
    const acceptBtn = document.getElementById('p2p-modal-accept');
    const declineBtn = document.getElementById('p2p-modal-decline');
    if (titleEl) titleEl.textContent = title;
    if (textEl) textEl.textContent = text;
    if (acceptBtn) acceptBtn.textContent = acceptText;
    if (declineBtn) {
        declineBtn.textContent = declineText || 'Annuler';
        declineBtn.classList.toggle('hidden', !declineText);
    }
    p2p.modalHandlers = { onAccept, onDecline };
    modal.classList.remove('hidden');
    acceptBtn?.focus();
}

function closeP2PModal(invokeDecline = false) {
    const modal = document.getElementById('p2p-modal');
    const handlers = p2p.modalHandlers;
    p2p.modalHandlers = null;
    if (modal) modal.classList.add('hidden');
    if (invokeDecline && typeof handlers?.onDecline === 'function') {
        try { handlers.onDecline(); } catch (err) { console.error('[P2P] modal decline', err); }
    }
}

function showToast(message, type = 'info') {
    const container = document.getElementById('toast-container');
    if (!container) return;
    while (container.children.length >= 4) container.removeChild(container.firstChild);
    const toast = document.createElement('div');
    toast.className = `toast ${type}`;
    const icon = document.createElement('i');
    icon.className = 'fas ' + (type === 'success' ? 'fa-circle-check' : type === 'error' ? 'fa-triangle-exclamation' : 'fa-circle-info');
    const span = document.createElement('span');
    span.textContent = message;
    toast.append(icon, span);
    container.appendChild(toast);
    setTimeout(() => {
        toast.classList.add('leaving');
        setTimeout(() => toast.remove(), 280);
    }, 3400);
}

async function copyToClipboard(text) {
    if (navigator.clipboard?.writeText) {
        try {
            await navigator.clipboard.writeText(text);
            return;
        } catch (_) { /* fall back to execCommand */ }
    }
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    let ok = false;
    try { ok = document.execCommand('copy'); } finally { ta.remove(); }
    if (!ok) throw new Error('Copie impossible');
}

// --- Leaving the session ----------------------------------------------------

function handleP2PLeaveClick() {
    if (!p2p.active) {
        resetP2PLobby({ closeConnection: true });
        elements.screens.menu.style.display = 'flex';
        return;
    }
    if (gameState.isGameOver) {
        exitOnlineToMenu('left');
        return;
    }
    openP2PModal({
        title: 'Quitter la partie ?',
        text: 'La partie en cours sera perdue et votre adversaire sera déclaré vainqueur.',
        acceptText: 'Quitter',
        declineText: 'Rester',
        onAccept: () => exitOnlineToMenu('Abandon')
    });
}

function exitOnlineToMenu(reason = 'left') {
    leaveP2PSession({ silent: true, notify: true, reason });
    elements.screens.end.classList.add('hidden');
    elements.status.overlay.classList.add('hidden');
    elements.screens.menu.style.display = 'flex';
    updateMenuVisibility();
    applyBotUI();
}

function handlePlayAgain() {
    if (isP2PGameActive()) {
        requestRematch();
        return;
    }
    elements.screens.end.classList.add('hidden');
    elements.status.overlay.classList.add('hidden');
    startGame();
}

function returnToMenu() {
    elements.screens.end.classList.add('hidden');
    elements.status.overlay.classList.add('hidden');
    const wasOnline = Boolean(p2p.active || p2p.connection);
    if (wasOnline) leaveP2PSession({ silent: true, notify: true, reason: 'Abandon' });
    stopOnlineTicker();
    if (gameState.timerInterval) {
        clearInterval(gameState.timerInterval);
        gameState.timerInterval = null;
    }
    gameState.isGameOver = true;
    elements.screens.menu.style.display = 'flex';
    updateMenuVisibility();
    updateOnlineGameStatus();
    applyBotUI();
}

function leaveP2PSession({ silent = true, notify = false, reason = 'left' } = {}) {
    cancelRoomSignaling({ clearRetained: true });
    const conn = p2p.connection;
    if (notify && conn?.isOpen) {
        try {
            conn.send('leave', { v: P2P_PROTOCOL_VERSION, gameId: p2p.gameId, reason });
        } catch (_) { /* ignore */ }
    }

    stopOnlineTicker();
    if (gameState.timerInterval) {
        clearInterval(gameState.timerInterval);
        gameState.timerInterval = null;
    }
    closeP2PModal(false);

    // Detach the connection now; close the peer shortly after so the `leave`
    // frame has a chance to reach the opponent.
    if (conn) {
        conn.removeEventListener('open', onP2POpen);
        conn.removeEventListener('state', onP2PState);
        conn.removeEventListener('close', onP2PClose);
        conn.removeEventListener('message', handleP2PMessage);
        conn.removeEventListener('latency', onP2PLatency);
        conn.removeEventListener('error', onP2PError);
        setTimeout(() => {
            try { conn.reset(); } catch (_) { /* ignore */ }
        }, 150);
    }

    p2p.connection = null;
    p2p.active = false;
    p2p.connected = false;
    p2p.inRoom = false;
    p2p.role = null;
    p2p.gameId = null;
    p2p.clock = null;
    p2p.config = null;
    p2p.pendingConfig = null;
    p2p.chosenHostColor = null;
    p2p.hostColor = null;
    p2p.helloName = '';
    p2p.startIssued = false;
    p2p.lobbyBusy = false;
    p2p.drawLocal = false;
    p2p.drawRemote = false;
    p2p.rematchLocal = false;
    p2p.rematchRemote = false;
    p2p.lastResult = null;
    p2p.opponentLeft = false;
    p2p.disconnectNotified = false;
    p2p.localColor = 'w';
    p2p.remoteColor = 'b';
    p2p.localName = 'Joueur';
    p2p.remoteName = 'Adversaire';
    p2p.whiteName = 'Blancs';
    p2p.blackName = 'Noirs';

    // Reset in-game online UI.
    document.getElementById('p2p-chat-card')?.classList.add('hidden');
    const messages = document.getElementById('p2p-chat-messages');
    if (messages) messages.innerHTML = '';
    clearChatUnread();
    const chatInput = document.getElementById('p2p-chat-input');
    if (chatInput) chatInput.value = '';
    document.getElementById('p2p-game-status')?.classList.add('hidden');
    const ping = document.getElementById('p2p-ping');
    if (ping) ping.textContent = '';
    if (elements.controls.draw) elements.controls.draw.classList.add('hidden');

    resetP2PLobby({ closeConnection: false });
    if (!silent) showToast('Vous avez quitté la partie en ligne.', 'info');
}

// Reflect the default bot selection in the UI on load.
applyBotUI();
