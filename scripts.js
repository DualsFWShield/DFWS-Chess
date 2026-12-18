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
    bot: 'stockfish', // 'stockfish', 'gotham', 'mittens'
    timeControl: 'standard', // bullet, blitz, standard, unlimited, custom
    difficulty: 4, // 1-10
    aiDifficultyWhite: 5,
    aiDifficultyBlack: 5,
    customTime: { minutes: 10, increment: 0 },
    aiColor: 'black', // for ai mode
    soundEnabled: true,
    autoFlip: true,
    aiDelay: true,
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
    isEngineThinking: false,
    generation: 0
};

// --- Initialization ---
document.addEventListener('DOMContentLoaded', () => {
    initChess();
    initUI();
    initEngine();
    initEvaluator();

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

    // Evil avatar setting
    initEvilAlwaysSetting();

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

    // Bot Selection
    elements.menu.inputs.bot.forEach(input => {
        input.addEventListener('change', (e) => {
            gameSettings.bot = e.target.value;
            applyBotUI();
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

    const botSection = elements.menu.sections.bot;

    if (mode === 'human') {
        diffSection.style.display = 'none';
        aiSection.style.display = 'none';
        if (botSection) botSection.style.display = 'none';
    } else if (mode === 'ai-vs-ai') {
        diffSection.style.display = 'none';
        aiSection.style.display = 'block';
        if (botSection) botSection.style.display = 'none';
    } else { // 'ai'
        diffSection.style.display = 'block';
        aiSection.style.display = 'none';
        if (botSection) botSection.style.display = 'block';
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
    gameState.generation++;
    cancelBlunderCheck();
    cancelLaserEffect();
    applyBotUI();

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
    maybePrefetchHumanPosition();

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

function finalizeMove(from, to, promotion = 'q', source = 'human') {
    const fenBefore = game.fen();
    const movingColor = game.turn();
    const plyBefore = gameState.history.length;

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

        if (source === 'human' && gameSettings.mode === 'ai' && !gameState.isGameOver) {
            scheduleBlunderCheck(fenBefore, game.fen(), move, movingColor, plyBefore + 1, gameState.generation);
        }

        if (!gameState.isGameOver) {
            maybePrefetchHumanPosition();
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

    finalizeMove(from, to, promo, 'engine');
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
    gameState.generation++;
    cancelBlunderCheck();
    cancelLaserEffect();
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

// ===================================================================
// EVIL BOTS, BLUNDER EVALUATION & LASER EFFECT
// ===================================================================

const AI_BOTS = {
    stockfish: {
        id: 'stockfish',
        displayName: 'Adversaire',
        rating: 1200,
        normalImage: null,
        evilImage: null
    },
    gotham: {
        id: 'gotham',
        displayName: 'Gotham Chess',
        rating: 2800,
        normalImage: 'img/Gotham%20Chess.webp',
        evilImage: 'img/Evil%20Gotham.png',
        laserColor: '#ff1a1a',
        laserPitch: 1900,
        laserQuips: [
            "I am Levy. Chess Levy.",
            "THE ROOK THE ROOK THE ROOK THE ROOK THE ROOK",
            "AND HE SACRIFICES THE ROOOOOOOK!",
            "THE ROOK3! THE ROOK3! THE ROOK3!",
            "AND HE SACRIFICES... EVERYTHING.",
            "OH MY GOD. THE ROOK. THE ROOK. THE ROOK.",
            "CHECKMATE IN 37! TRUST THE PROCESS!",
            "THAT'S A BLUNDER! CALL THE POLICE!",
            "THIS IS THE GREATEST MOVE IN CHESS HISTORY... NOT.",
            "I AM LEVY. CHESS LEVY. AND YOU JUST BLUNDERED."
        ]
    },
    mittens: {
        id: 'mittens',
        displayName: 'Mittens',
        rating: 3200,
        normalImage: 'img/Mittens.webp',
        evilImage: 'img/Evil%20Mittens.png',
        laserColor: '#ff1a1a',
        laserPitch: 2100,
        laserQuips: [
            "I am Mittens. Chess Mittens.",
            "THE ROOK THE ROOK THE ROOK THE ROOK THE ROOK",
            "AND HE SACRIFICES THE ROOOOOOOK... MIAOU.",
            "THE ROOK3! THE ROOK3! THE ROOK3!",
            "AND HE SACRIFICES... THE CATNIP!",
            "MITTENS DOES NOT APPROVE. LASER GO BRRRR.",
            "YOU JUST HUNG A PIECE. BOLD STRATEGY.",
            "SKILL ISSUE. MIAOU.",
            "MY GRANDMA PLAYS BETTER. SHE'S A CAT.",
            "9.6% ACCURACY. IMPRESSIVE. MIAOU.",
            "MITTENS SEES ALL. AND SHOOTS."
        ]
    }
};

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

function getActiveBot() {
    const bot = AI_BOTS[gameSettings.bot];
    return (bot && bot.id !== 'stockfish') ? bot : null;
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

function applyBotUI(forceEvil = null) {
    const bot = AI_BOTS[gameSettings.bot] || AI_BOTS.stockfish;
    const avatar = document.getElementById('top-avatar');
    const nameEl = document.getElementById('top-player-name');
    const ratingEl = document.getElementById('top-player-rating');
    const isImageBot = !!(bot.normalImage || bot.evilImage);
    const showEvil = forceEvil === true || !!corruptedBots[bot.id] || gameSettings.evilAlways;

    if (avatar) {
        avatar.classList.toggle('has-avatar', isImageBot);
        avatar.classList.toggle('bot-gotham', bot.id === 'gotham');
        avatar.classList.toggle('bot-mittens', bot.id === 'mittens');
        if (isImageBot) {
            const src = (showEvil && bot.evilImage) ? bot.evilImage : bot.normalImage;
            const existing = avatar.querySelector('img');
            if (!existing || existing.getAttribute('src') !== src) {
                avatar.innerHTML = `<img src="${src}" alt="${bot.displayName}">`;
            }
        } else {
            if (!avatar.querySelector('i.fa-user-secret')) {
                avatar.innerHTML = '<i class="fas fa-user-secret"></i>';
            }
        }
    }
    if (nameEl) nameEl.textContent = bot.displayName;
    if (ratingEl) ratingEl.textContent = bot.rating;
}

function initEvaluator() {
    try {
        if (typeof Worker === 'undefined') {
            console.warn('[Evaluator] Web Workers not supported');
            return;
        }
        evaluator.worker = new Worker('stockfish.wasm.js');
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
    if (!getActiveBot()) return;
    const humanColor = gameSettings.aiColor === 'white' ? 'b' : 'w';
    if (game.turn() !== humanColor) return;
    evaluateFen(game.fen()).catch(() => { });
}

function cancelBlunderCheck() {
    blunderCheckSeq++;
}

function scheduleBlunderCheck(fenBefore, fenAfter, move, playerColor, plyAfter, generation) {
    const botDef = getActiveBot();
    if (!botDef || !evaluator.worker) return;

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
                fireLaser(botDef, move, drop);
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
    const bubble = document.getElementById('black-chat-bubble');
    if (bubble) {
        bubble.style.display = 'none';
        bubble.classList.remove('laser-quip');
        bubble.style.borderColor = '';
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

// Reflect the default bot selection in the UI on load.
applyBotUI();
