// --- Game State & Configuration ---
let game = null;
let boardConfig = {
    orientation: 'white',
    style: 'png', // 'png' or 'ascii'
    draggable: true,
    showHighlights: true,
    showDestinations: true
};

let gameSettings = {
    mode: 'ai', // 'ai', 'human', 'ai-vs-ai'
    timeControl: 'standard', // bullet, blitz, standard, unlimited, custom
    difficulty: 4, // 1-10
    aiDifficultyWhite: 5,
    aiDifficultyBlack: 5,
    customTime: { minutes: 10, increment: 0 },
    aiColor: 'black', // for ai mode
    soundEnabled: true,
    autoFlip: true,
    aiDelay: true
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
        undo: document.getElementById('undo-button'),
        resign: document.getElementById('resign-button'),
        analyze: document.getElementById('analyze-button'),
        export: document.getElementById('export-button'),
        theme: document.getElementById('theme-toggle'),
        settings: document.getElementById('settings-toggle')
    },
    menu: {
        inputs: {
            mode: document.querySelectorAll('input[name="game-mode"]'),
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
            difficulty: document.getElementById('difficulty-section'),
            aiVsAi: document.getElementById('ai-vs-ai-section')
        },
        startGame: document.getElementById('start-game-btn'),
        difficultyLabel: document.getElementById('difficulty-name'),
        aiWhiteLabel: document.getElementById('ai-white-name'),
        aiBlackLabel: document.getElementById('ai-black-name')
    }
};

// --- Time Constants (seconds) ---
const TIME_CONTROLS = {
    bullet: 60,
    blitz: 180,
    standard: 600,
    unlimited: Infinity
};

let gameState = {
    whiteTime: 600,
    blackTime: 600,
    increment: 0,
    timerInterval: null,
    history: [], // {fen, move}
    selectedSquare: null,
    lastMove: null,
    isGameOver: false,
    stockfish: null,
    isEngineReady: false,
    isEngineThinking: false
};

// --- Initialization ---
document.addEventListener('DOMContentLoaded', () => {
    initChess();
    initUI();
    initEngine();

    // Check saved theme
    const savedTheme = localStorage.getItem('theme');
    if (savedTheme === 'light') document.body.classList.add('light-theme');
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
    elements.controls.undo.addEventListener('click', undoMove);
    elements.controls.resign.addEventListener('click', resignGame);
    elements.controls.theme.addEventListener('click', toggleTheme);
    elements.controls.settings.addEventListener('click', () => toggleModal('settings', true));

    // Analysis & Export
    elements.controls.analyze.addEventListener('click', saveAndAnalyze);
    if (elements.controls.export) elements.controls.export.addEventListener('click', () => {
        // Simple export alert
        alert("PGN Copied to console/clipboard:\n" + game.pgn());
        console.log(game.pgn());
        navigator.clipboard.writeText(game.pgn());
    });

    // Close Modals
    document.querySelectorAll('.close-modal, .modal-overlay').forEach(el => {
        el.addEventListener('click', (e) => {
            if (e.target === el || e.target.closest('.close-modal')) {
                const modal = e.target.closest('.modal-overlay');
                if (modal) modal.classList.add('hidden');
            }
        });
    });

    // Game End Modal Actions
    document.getElementById('modal-play-again').addEventListener('click', () => {
        elements.screens.end.classList.add('hidden');
        startGame();
    });
    document.getElementById('modal-menu').addEventListener('click', () => {
        elements.screens.end.classList.add('hidden');
        elements.screens.menu.style.display = 'flex';
    });
    document.getElementById('modal-analyze').addEventListener('click', saveAndAnalyze);
}

function setupMenuListeners() {
    // Mode Selection
    elements.menu.inputs.mode.forEach(input => {
        input.addEventListener('change', (e) => {
            gameSettings.mode = e.target.value;
            updateMenuVisibility();
        });
    });

    // Time Selection
    elements.menu.inputs.time.forEach(btn => {
        btn.addEventListener('click', () => {
            elements.menu.inputs.time.forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
            gameSettings.timeControl = btn.dataset.time;

            // Show/Hide Custom Inputs
            if (gameSettings.timeControl === 'custom') {
                elements.menu.inputs.customInputs.style.display = 'flex';
            } else {
                elements.menu.inputs.customInputs.style.display = 'none';
            }
        });
    });

    // Difficulty Sliders
    const diffNames = ["Débutant (Novice)", "Débutant (Apprenti)", "Débutant", "Intermédiaire (Bas)", "Intermédiaire", "Intermédiaire (Haut)", "Avancé", "Expert", "Maître", "Grand Maître"];

    // Main Slider
    if (elements.menu.inputs.difficulty) {
        elements.menu.inputs.difficulty.addEventListener('input', (e) => {
            gameSettings.difficulty = parseInt(e.target.value);
            elements.menu.difficultyLabel.innerHTML = 'Niveau: ' + diffNames[gameSettings.difficulty - 1];
        });
    }

    // AI vs AI Sliders
    if (elements.menu.inputs.aiWhiteSlider) {
        elements.menu.inputs.aiWhiteSlider.addEventListener('input', (e) => {
            gameSettings.aiDifficultyWhite = parseInt(e.target.value);
            elements.menu.aiWhiteLabel.innerHTML = 'Niveau: ' + diffNames[gameSettings.aiDifficultyWhite - 1];
        });
    }
    if (elements.menu.inputs.aiBlackSlider) {
        elements.menu.inputs.aiBlackSlider.addEventListener('input', (e) => {
            gameSettings.aiDifficultyBlack = parseInt(e.target.value);
            elements.menu.aiBlackLabel.innerHTML = 'Niveau: ' + diffNames[gameSettings.aiDifficultyBlack - 1];
        });
    }

    // Start Button
    elements.menu.startGame.addEventListener('click', () => {
        // Read Custom Time if selected
        if (gameSettings.timeControl === 'custom') {
            gameSettings.customTime.minutes = parseInt(elements.menu.inputs.customMin.value) || 10;
            gameSettings.customTime.increment = parseInt(elements.menu.inputs.customInc.value) || 0;
        }
        elements.screens.menu.style.display = 'none';
        startGame();
    });
}

function updateMenuVisibility() {
    const mode = gameSettings.mode;
    const diffSection = elements.menu.sections.difficulty;
    const aiSection = elements.menu.sections.aiVsAi;

    if (mode === 'human') {
        diffSection.style.display = 'none';
        aiSection.style.display = 'none';
    } else if (mode === 'ai-vs-ai') {
        diffSection.style.display = 'none';
        aiSection.style.display = 'block';
    } else { // 'ai'
        diffSection.style.display = 'block';
        aiSection.style.display = 'none';
    }
}

function initEngine() {
    try {
        if (typeof Worker !== 'undefined') {
            console.log('[Stockfish] Initializing engine worker...');
            gameState.stockfish = new Worker('stockfish.wasm.js');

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
                } else if (msg.startsWith('bestmove')) {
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
    game.reset();
    gameState.isGameOver = false;
    gameState.history = [];
    gameState.lastMove = null;
    gameState.selectedSquare = null;
    gameState.increment = 0;

    // Time Setup
    if (gameSettings.timeControl === 'custom') {
        const secs = gameSettings.customTime.minutes * 60;
        gameState.whiteTime = secs;
        gameState.blackTime = secs;
        gameState.increment = gameSettings.customTime.increment;
    } else {
        const timeVal = TIME_CONTROLS[gameSettings.timeControl];
        gameState.whiteTime = timeVal;
        gameState.blackTime = timeVal;
    }

    // Orientation
    if (gameSettings.mode === 'ai' && gameSettings.aiColor === 'white') {
        boardConfig.orientation = 'black';
    } else {
        boardConfig.orientation = 'white';
    }

    renderBoard();
    updateUI();
    startTimer();
    updateControlsState();

    checkEngineTurn();
}

function startTimer() {
    if (gameState.timerInterval) clearInterval(gameState.timerInterval);
    if (gameSettings.timeControl === 'unlimited') return;

    gameState.timerInterval = setInterval(() => {
        if (gameState.isGameOver) return;

        if (game.turn() === 'w') {
            gameState.whiteTime--;
            if (gameState.whiteTime <= 0) endGame('black', 'temps épuisé');
        } else {
            gameState.blackTime--;
            if (gameState.blackTime <= 0) endGame('white', 'temps épuisé');
        }
        updateTimerDisplay();
    }, 1000);
}

function updateTimerDisplay() {
    const format = (t) => {
        if (t === Infinity) return "∞";
        if (t < 0) return "0:00";
        const m = Math.floor(t / 60);
        const s = Math.floor(t % 60);
        return `${m}:${s.toString().padStart(2, '0')}`;
    };

    let bottomTime, topTime;

    if (boardConfig.orientation === 'white') {
        bottomTime = gameState.whiteTime;
        topTime = gameState.blackTime;

        elements.timers.bottom.classList.toggle('active-turn', game.turn() === 'w');
        elements.timers.top.classList.toggle('active-turn', game.turn() === 'b');
    } else {
        bottomTime = gameState.blackTime;
        topTime = gameState.whiteTime;

        elements.timers.bottom.classList.toggle('active-turn', game.turn() === 'b');
        elements.timers.top.classList.toggle('active-turn', game.turn() === 'w');
    }

    elements.timers.bottom.textContent = format(bottomTime);
    elements.timers.top.textContent = format(topTime);

    elements.timers.bottom.classList.toggle('low', bottomTime < 30);
    elements.timers.top.classList.toggle('low', topTime < 30);
}

function finalizeMove(from, to, promotion = 'q') {
    const move = game.move({
        from: from,
        to: to,
        promotion: promotion
    });

    if (move) {
        // Increment
        if (gameState.increment > 0 && gameSettings.timeControl !== 'unlimited') {
            if (game.turn() === 'b') gameState.whiteTime += gameState.increment; // White moved, now black's turn
            else gameState.blackTime += gameState.increment;
        }

        if (gameSettings.soundEnabled) {
            let sound = 'move';
            if (move.flags.includes('c')) sound = 'capture';
            if (game.in_check()) sound = 'check';
            playSound(sound);
        }

        gameState.lastMove = move;
        gameState.history.push({ fen: game.fen(), move: move });
        gameState.selectedSquare = null;

        renderBoard();
        updateUI();
        checkGameEnd();

        if (!gameState.isGameOver) {
            checkEngineTurn();
        }
    } else {
        const targetPiece = game.get(to);
        if (targetPiece && targetPiece.color === game.turn()) {
            gameState.selectedSquare = to;
            renderBoard();
        } else {
            gameState.selectedSquare = null;
            renderBoard();
        }
    }
}

function checkEngineTurn() {
    if (gameSettings.mode === 'human') return;

    const turn = game.turn();
    let shouldPlay = false;
    let difficultyLevel = 1;

    if (gameSettings.mode === 'ai-vs-ai') {
        shouldPlay = true;
        difficultyLevel = (turn === 'w') ? gameSettings.aiDifficultyWhite : gameSettings.aiDifficultyBlack;
    } else if (gameSettings.mode === 'ai') {
        // AI plays one color
        if ((gameSettings.aiColor === 'white' && turn === 'w') ||
            (gameSettings.aiColor === 'black' && turn === 'b')) {
            shouldPlay = true;
            difficultyLevel = gameSettings.difficulty;
        }
    }

    if (shouldPlay) {
        if (!gameState.isEngineReady) {
            // Retry a few times or warn
            setTimeout(() => checkEngineTurn(), 500);
            return;
        }

        gameState.isEngineThinking = true;
        const delay = gameSettings.aiDelay ? Math.random() * 500 + 500 : 100;

        setTimeout(() => {
            gameState.stockfish.postMessage(`position fen ${game.fen()}`);
            const depth = Math.max(1, difficultyLevel * 2);
            gameState.stockfish.postMessage(`go depth ${depth}`);
        }, delay);
    }
}

function onEngineMove(moveString) {
    if (!moveString) return;
    const from = moveString.substring(0, 2);
    const to = moveString.substring(2, 4);
    const promo = moveString.length > 4 ? moveString[4] : 'q';

    finalizeMove(from, to, promo);
    gameState.isEngineThinking = false;
}

function saveAndAnalyze() {
    localStorage.setItem('reviewGamePGN', game.pgn());
    window.location.href = 'review.html';
}

function updateControlsState() {
    const hasHistory = gameState.history.length > 0;
    elements.controls.undo.disabled = gameState.isGameOver || (gameSettings.mode === 'ai-vs-ai') || !hasHistory;
    elements.controls.resign.disabled = gameState.isGameOver || (gameSettings.mode === 'ai-vs-ai');
    elements.controls.analyze.disabled = !hasHistory;
    elements.controls.export.disabled = !hasHistory;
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
}

function handleInputStart(point, originalEvent) {
    if (gameState.isGameOver || gameState.isEngineThinking ||
        (gameSettings.mode === 'ai-vs-ai')) return;

    const turn = game.turn();
    const isHumanTurn = (gameSettings.mode === 'human') ||
        (gameSettings.mode === 'ai' &&
            ((gameSettings.aiColor === 'black' && turn === 'w') ||
                (gameSettings.aiColor === 'white' && turn === 'b')));
    if (!isHumanTurn) return;

    const squareEl = document.elementFromPoint(point.clientX, point.clientY)?.closest('.square');
    if (!squareEl) return;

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
        attemptMove(gameState.selectedSquare, coord);
        clearDrag();
    }
}

function handleInputMove(point, originalEvent) {
    if (!dragSource || !draggedPieceEl) return;
    if (originalEvent) originalEvent.preventDefault();
    updateDraggedPiece(point.clientX, point.clientY);
}

function handleInputEnd(e) {
    if (!dragSource) return;
    const clientX = e.clientX || (e.changedTouches ? e.changedTouches[0].clientX : 0);
    const clientY = e.clientY || (e.changedTouches ? e.changedTouches[0].clientY : 0);
    const targetEl = document.elementFromPoint(clientX, clientY)?.closest('.square');

    if (targetEl && targetEl.dataset.coord !== dragSource) {
        attemptMove(dragSource, targetEl.dataset.coord);
    }
    clearDrag();
}

function createDraggedPiece(piece, x, y) {
    draggedPieceEl = document.createElement('div');
    draggedPieceEl.classList.add('piece', 'dragged-piece');
    const code = (piece.color === 'w' ? 'w' : 'b') + piece.type;
    draggedPieceEl.style.backgroundImage = `url('pieces/${code}.png')`;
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

    rows.forEach(r => {
        cols.forEach(c => {
            const square = document.createElement('div');
            const alg = files[c] + (r + 1);
            const isLight = (r + c) % 2 !== 0;
            square.className = `square ${isLight ? 'light' : 'dark'}`;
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

            const piece = game.get(alg);
            if (piece) {
                const pDiv = document.createElement('div');
                pDiv.className = 'piece';
                const code = (piece.color === 'w' ? 'w' : 'b') + piece.type;
                pDiv.style.backgroundImage = `url('pieces/${code}.png')`;
                square.appendChild(pDiv);
            }
            boardEl.appendChild(square);
        });
    });

    if (gameState.lastMove) {
        highlightSquare(gameState.lastMove.from, false, 'last-move');
        highlightSquare(gameState.lastMove.to, false, 'last-move');
    }
    if (gameState.selectedSquare) {
        highlightSquare(gameState.selectedSquare, false, 'selected');
        showLegalMoves(gameState.selectedSquare);
    }
}

function highlightSquare(coord, clean = false, className = 'selected') {
    if (clean) document.querySelectorAll('.square.selected').forEach(el => el.classList.remove('selected'));
    const sq = document.querySelector(`.square[data-coord="${coord}"]`);
    if (sq) sq.classList.add(className);
}

function showLegalMoves(source) {
    document.querySelectorAll('.square.highlight, .square.capture').forEach(el => el.classList.remove('highlight', 'capture'));
    const moves = game.moves({ square: source, verbose: true });
    moves.forEach(m => {
        const sq = document.querySelector(`.square[data-coord="${m.to}"]`);
        if (sq) sq.classList.add(m.flags.includes('c') || m.flags.includes('e') ? 'capture' : 'highlight');
    });
}

function attemptMove(from, to) {
    const piece = game.get(from);
    if (piece.type === 'p' && ((piece.color === 'w' && to[1] === '8') || (piece.color === 'b' && to[1] === '1'))) {
        showPromotionModal(piece.color, (promoType) => finalizeMove(from, to, promoType));
        return;
    }
    finalizeMove(from, to, 'q');
}

function playSound(type) {
    const soundMap = {
        'move': 'move-self.mp3', 'capture': 'capture.mp3', 'check': 'move-check.mp3',
        'castle': 'castle.mp3', 'promote': 'promote.mp3', 'start': 'game-start.mp3',
        'end': 'game-end.mp3', 'win': 'game-win.mp3', 'lose': 'game-lose.mp3',
        'draw': 'game-draw.mp3', 'illegal': 'illegal.mp3', 'click': 'click.mp3'
    };
    const audio = new Audio(`sounds/${soundMap[type] || type + '.mp3'}`);
    audio.play().catch(e => { });
}

function showPromotionModal(color, callback) {
    const modal = elements.screens.promotion;
    const container = modal.querySelector('.promotion-choices');
    container.innerHTML = '';
    const pieces = ['q', 'r', 'b', 'n'];
    pieces.forEach(p => {
        const btn = document.createElement('button');
        btn.className = 'promo-btn';
        btn.innerHTML = `<img src="pieces/${color === 'w' ? 'w' : 'b'}${p}.png" style="width:50px;">`;
        btn.onclick = () => { modal.classList.add('hidden'); callback(p); };
        container.appendChild(btn);
    });
    modal.classList.remove('hidden');
}

function checkGameEnd() {
    if (game.game_over()) {
        gameState.isGameOver = true;
        let reason = '';
        if (game.in_checkmate()) reason = "Échec et mat";
        else if (game.in_draw()) reason = "Partie nulle";
        else if (game.in_stalemate()) reason = "Pat";

        endGame(game.turn() === 'w' ? 'black' : 'white', reason);
    }
}

function endGame(winner, reason) {
    if (gameState.timerInterval) clearInterval(gameState.timerInterval);
    elements.status.text.textContent = `${winner === 'white' ? 'Blancs' : 'Noirs'} gagnent (${reason})`;
    elements.status.overlay.classList.remove('hidden');

    // Show Modal
    const title = elements.screens.end.querySelector('#end-title');
    const subtitle = elements.screens.end.querySelector('#end-reason');
    if (winner === 'draw') title.textContent = "Partie Nulle";
    else title.textContent = (winner === 'white' ? "Les Blancs" : "Les Noirs") + " Gagnent !";
    subtitle.textContent = reason;
    elements.screens.end.classList.remove('hidden');
    updateControlsState();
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
    if (!gameState.isGameOver && gameSettings.mode !== 'ai-vs-ai') {
        endGame(game.turn() === 'w' ? 'black' : 'white', "Abandon");
    }
}

function undoMove() {
    if (gameState.isGameOver || gameState.isEngineThinking || gameSettings.mode === 'ai-vs-ai') return;
    const count = (gameSettings.mode === 'ai') ? 2 : 1;
    for (let i = 0; i < count; i++) {
        const move = game.undo();
        if (move) gameState.history.pop();
    }
    renderBoard();
    gameState.selectedSquare = null;
    updateUI();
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
    let score = 0;
    const val = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
    game.board().flat().forEach(p => { if (p) score += (p.color === 'w' ? val[p.type] : -val[p.type]); });

    const max = 20;
    const pct = 50 + (Math.max(-max, Math.min(max, score)) / max) * 50;
    elements.progress.white.style.width = `${pct}%`;
    elements.progress.black.style.width = `${100 - pct}%`;
    elements.progress.score.textContent = (score > 0 ? '+' : '') + score;
    elements.progress.score.style.opacity = Math.abs(score) > 0.5 ? 1 : 0;
}

setTimeout(syncDFWChessNativeWidget, 1000);
document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') syncDFWChessNativeWidget();
});
