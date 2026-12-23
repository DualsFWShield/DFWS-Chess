import { Chess } from './chess.js';
import { PUZZLES } from './puzzles-data.js';
import {
    LICHESS_ANGLES,
    buildLichessBatchUrl,
    buildLichessNextUrl,
    normalizeLichessBatch,
    pickMoveForExpected
} from './puzzles-core.js';

// --- DOM ---
const boardEl = document.getElementById('chessboard');
const themeFilterEl = document.getElementById('theme-filter');
const themeEl = document.getElementById('puzzle-theme');
const difficultyEl = document.getElementById('puzzle-difficulty');
const titleEl = document.getElementById('puzzle-title');
const turnEl = document.getElementById('puzzle-turn');
const feedbackEl = document.getElementById('puzzle-feedback');
const hintEl = document.getElementById('puzzle-hint');
const explanationEl = document.getElementById('puzzle-explanation');
const hintBtn = document.getElementById('puzzle-hint-btn');
const resetBtn = document.getElementById('puzzle-reset-btn');
const prevBtn = document.getElementById('puzzle-prev-btn');
const nextBtn = document.getElementById('puzzle-next-btn');
const statSolvedEl = document.getElementById('stat-solved');
const statStreakEl = document.getElementById('stat-streak');
const statBestEl = document.getElementById('stat-best');
const progressBarEl = document.getElementById('puzzle-progress-bar');
const progressTextEl = document.getElementById('puzzle-progress-text');

const files = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
const PIECE_GLYPHS = {
    r: '♜', n: '♞', b: '♝', q: '♛', k: '♚', p: '♟',
    R: '♖', N: '♘', B: '♗', Q: '♕', K: '♔', P: '♙'
};
const STORAGE_KEY = 'dfwchess_puzzles_v1';
const BATCH_SIZE = 12;
const FETCH_TIMEOUT_MS = 9000;

// --- State ---
let activeAngle = 'mix';
let activeLabel = 'Tous';
let filtered = PUZZLES.slice();
let index = 0;
let game = new Chess();
let solverColor = 'w';
let solutionIndex = 0;
let selectedSquare = null;
let lastMove = null;
let solved = false;
let failedOnce = false;
let hinted = false;
let inputLocked = false;
let source = 'local'; // 'lichess' | 'local'
let requestSeq = 0;
let loading = false;
let loadingMore = false;
let loadErrorTimer = null;

let progress = loadProgress();

function loadProgress() {
    try {
        const raw = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}');
        return {
            solvedIds: Array.isArray(raw.solvedIds) ? raw.solvedIds : [],
            streak: Number.isFinite(raw.streak) ? raw.streak : 0,
            bestStreak: Number.isFinite(raw.bestStreak) ? raw.bestStreak : 0,
            cleanIds: Array.isArray(raw.cleanIds) ? raw.cleanIds : []
        };
    } catch (_) {
        return { solvedIds: [], streak: 0, bestStreak: 0, cleanIds: [] };
    }
}

function saveProgress() {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(progress)); } catch (_) { }
}

function soundAllowed() {
    try { return localStorage.getItem('dfwchess_sound') !== '0'; } catch (_) { return true; }
}

function playSound(type) {
    if (!soundAllowed()) return;
    try {
        const audio = new Audio(`sounds/${type}.mp3`);
        audio.play().catch(() => { });
    } catch (_) { }
}

function useAscii() {
    try {
        return localStorage.getItem('dfwchess_piece_style') === 'ascii' || localStorage.getItem('chess-render-mode') === 'ascii';
    } catch (_) { return false; }
}

function applyTheme() {
    try {
        if (localStorage.getItem('theme') === 'light' || localStorage.getItem('theme') === 'default') {
            document.body.classList.remove('dark-theme');
            return;
        }
        if (localStorage.getItem('theme') === 'dark') {
            document.body.classList.add('dark-theme');
            return;
        }
        const s = JSON.parse(localStorage.getItem('dfws_theme_v1_dfwchess') || '{}');
        if (s.preset === 'light' || s.scheme === 'light') document.body.classList.remove('dark-theme');
    } catch (_) { /* keep default */ }
}

function currentPuzzle() {
    return filtered[index];
}

function uciFromMove(move) {
    return move.from + move.to + (move.promotion || '');
}

// --- Lichess loading with local fallback ------------------------------------

function localPuzzlesForActive() {
    if (activeAngle === 'mix') return PUZZLES.slice();
    const matching = PUZZLES.filter(p => p.theme === activeLabel);
    return matching.length ? matching : PUZZLES.slice();
}

function fetchWithTimeout(url, timeoutMs = FETCH_TIMEOUT_MS) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    return fetch(url, { signal: controller.signal, headers: { Accept: 'application/json' } })
        .finally(() => clearTimeout(timer));
}

async function loadPuzzlesForAngle(angle, label, { offlineNote = false } = {}) {
    const seq = ++requestSeq;
    source = 'lichess';
    loading = true;
    loadingMore = false;
    renderLoadingState();

    try {
        const response = await fetchWithTimeout(buildLichessBatchUrl(angle, BATCH_SIZE));
        if (!response.ok) throw new Error(`Lichess HTTP ${response.status}`);
        const payload = await response.json();
        if (seq !== requestSeq) return;
        const puzzles = normalizeLichessBatch(payload, { angleLabel: label });
        if (!puzzles.length) throw new Error('Aucun problème reçu.');
        loading = false;
        filtered = puzzles;
        index = 0;
        source = 'lichess';
        loadPuzzle();
    } catch (err) {
        if (seq !== requestSeq) return;
        loading = false;
        showLocalFallback({ notify: true });
        if (offlineNote) console.warn('[Puzzles] Mode hors ligne', err);
    }
}

function showLocalFallback({ notify = false } = {}) {
    source = 'local';
    filtered = localPuzzlesForActive();
    index = 0;
    loadPuzzle();
    if (notify) {
        setFeedback('Lichess indisponible — problèmes locaux chargés.', '');
    }
}

// Lichess' batch endpoint serves the same cached selection per angle, so new
// puzzles for "Suivant" at the end of a batch come from /api/puzzle/next.
async function fetchFreshNextPuzzles(angle, label, existing, count = 8) {
    const requests = [];
    for (let i = 0; i < count; i++) {
        requests.push(
            fetchWithTimeout(buildLichessNextUrl(angle))
                .then(r => (r.ok ? r.json() : null))
                .then(payload => (payload ? normalizeLichessBatch(payload, { angleLabel: label }) : []))
                .catch(() => [])
        );
    }
    const results = await Promise.all(requests);
    const seen = new Set(existing);
    const fresh = [];
    for (const list of results) {
        for (const p of list) {
            if (seen.has(p.id)) continue;
            seen.add(p.id);
            fresh.push(p);
        }
    }
    return fresh;
}

async function loadMorePuzzles() {
    if (loading || loadingMore || source !== 'lichess') return;
    const seq = requestSeq;
    loadingMore = true;
    if (nextBtn) nextBtn.disabled = true;
    try {
        const response = await fetchWithTimeout(buildLichessBatchUrl(activeAngle, BATCH_SIZE));
        if (!response.ok) throw new Error(`Lichess HTTP ${response.status}`);
        const payload = await response.json();
        if (seq !== requestSeq) return;
        const existing = new Set(filtered.map(p => p.id));
        let fresh = normalizeLichessBatch(payload, { angleLabel: activeLabel }).filter(p => !existing.has(p.id));
        if (!fresh.length) {
            fresh = await fetchFreshNextPuzzles(activeAngle, activeLabel, existing);
            if (seq !== requestSeq) return;
        }
        if (!fresh.length) {
            loadingMore = false;
            if (nextBtn) nextBtn.disabled = false;
            setFeedback('Aucun nouveau problème disponible pour le moment.', '');
            return;
        }
        const start = filtered.length;
        filtered = filtered.concat(fresh);
        index = start;
        loadPuzzle();
    } catch (_) {
        if (seq === requestSeq) {
            loadingMore = false;
            if (index >= filtered.length - 1) {
                setFeedback('Impossible de charger la suite. Vérifiez votre connexion.', 'error');
            }
        }
        const canNext = source === 'lichess' ? true : index < filtered.length - 1;
        if (nextBtn) nextBtn.disabled = !canNext;
        return;
    }
    loadingMore = false;
    if (nextBtn) nextBtn.disabled = false;
}

function renderLoadingState() {
    game = new Chess();
    solverColor = 'w';
    solutionIndex = 0;
    selectedSquare = null;
    lastMove = null;
    solved = false;
    inputLocked = true;
    themeEl.textContent = activeLabel;
    difficultyEl.textContent = '···';
    titleEl.textContent = 'Chargement des problèmes Lichess…';
    turnEl.textContent = 'Connexion à l’API Lichess…';
    feedbackEl.textContent = '';
    feedbackEl.className = '';
    hintEl.style.display = 'none';
    explanationEl.style.display = 'none';
    hintBtn.disabled = true;
    resetBtn.disabled = true;
    prevBtn.disabled = true;
    nextBtn.disabled = true;
    renderBoard();
    updateStats();
}

// --- Rendering ---
function renderThemeFilter() {
    themeFilterEl.innerHTML = '';
    LICHESS_ANGLES.forEach(({ angle, label }) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'theme-chip' + (angle === activeAngle ? ' active' : '');
        btn.textContent = label;
        btn.dataset.angle = angle;
        btn.addEventListener('click', () => {
            if (angle === activeAngle && !loading && filtered.length) return;
            activeAngle = angle;
            activeLabel = label;
            renderThemeFilter();
            loadPuzzlesForAngle(angle, label);
        });
        themeFilterEl.appendChild(btn);
    });
}

function findKing(color) {
    for (let r = 0; r < 8; r++) {
        for (let c = 0; c < 8; c++) {
            const p = game.board()[r][c];
            if (p && p.type === 'k' && p.color === color) return files[c] + (8 - r);
        }
    }
    return null;
}

function renderBoard() {
    const boardData = game.board();
    const ascii = useAscii();
    const legalTargets = new Map();
    if (selectedSquare) {
        game.moves({ square: selectedSquare, verbose: true }).forEach(m => {
            legalTargets.set(m.to, m.flags.includes('c') || m.flags.includes('e'));
        });
    }
    const kingSquare = game.in_check() ? findKing(game.turn()) : null;

    const fragment = document.createDocumentFragment();
    for (let r = 0; r < 8; r++) {
        for (let c = 0; c < 8; c++) {
            const alg = files[c] + (8 - r);
            const square = document.createElement('div');
            square.className = `square ${(r + c) % 2 === 0 ? 'light' : 'dark'}`;
            square.dataset.alg = alg;

            const piece = boardData[r][c];
            if (piece) {
                const pieceEl = document.createElement('div');
                pieceEl.className = 'piece';
                if (ascii) {
                    pieceEl.textContent = PIECE_GLYPHS[piece.color === 'w' ? piece.type.toUpperCase() : piece.type.toLowerCase()];
                    pieceEl.classList.add(piece.color === 'w' ? 'white-piece' : 'black-piece');
                } else {
                    const img = document.createElement('img');
                    img.src = `pieces/${piece.color}${piece.type}.png`;
                    img.alt = piece.type;
                    img.draggable = false;
                    pieceEl.appendChild(img);
                }
                square.appendChild(pieceEl);
            }

            if (c === 0) {
                const rankLabel = document.createElement('span');
                rankLabel.className = 'cc-coord-rank';
                rankLabel.textContent = `${8 - r}`;
                square.appendChild(rankLabel);
            }
            if (r === 7) {
                const fileLabel = document.createElement('span');
                fileLabel.className = 'cc-coord-file';
                fileLabel.textContent = files[c];
                square.appendChild(fileLabel);
            }

            if (lastMove && (alg === lastMove.from || alg === lastMove.to)) square.classList.add('last-move');
            if (alg === selectedSquare) square.classList.add('selected');
            if (alg === kingSquare) square.classList.add('in-check');
            if (legalTargets.has(alg)) square.classList.add(legalTargets.get(alg) ? 'capture' : 'highlight');
            if (solved && lastMove && alg === lastMove.from) square.classList.add('solution-from');

            square.addEventListener('click', () => onSquareClick(alg));
            fragment.appendChild(square);
        }
    }
    boardEl.innerHTML = '';
    boardEl.appendChild(fragment);
}

function updateStats() {
    const total = filtered.length;
    const solvedInView = filtered.filter(p => progress.solvedIds.includes(p.id)).length;
    statSolvedEl.textContent = String(progress.solvedIds.length);
    statStreakEl.textContent = String(progress.streak);
    statBestEl.textContent = String(progress.bestStreak);
    progressBarEl.style.width = total ? `${Math.round((solvedInView / total) * 100)}%` : '0%';
    progressTextEl.textContent = loading
        ? 'Chargement des problèmes Lichess…'
        : `${solvedInView} / ${total} résolus dans cette sélection`;
    const ribbonEl = document.getElementById('cc-puzzle-ribbon');
    if (ribbonEl) {
        ribbonEl.innerHTML = '';
        filtered.forEach((p, idx) => {
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'cc-puzzle-dot' + (progress.solvedIds.includes(p.id) ? ' solved' : '') + (idx === index ? ' current' : '');
            btn.textContent = String(idx + 1);
            btn.title = p.title;
            btn.addEventListener('click', () => { index = idx; loadPuzzle(); });
            ribbonEl.appendChild(btn);
        });
    }
}

function loadPuzzle() {
    const puzzle = currentPuzzle();
    if (!puzzle) return;
    game = new Chess(puzzle.fen);
    solverColor = game.turn();
    solutionIndex = 0;
    selectedSquare = null;
    lastMove = null;
    solved = false;
    failedOnce = false;
    hinted = false;
    inputLocked = false;

    themeEl.textContent = puzzle.theme;
    difficultyEl.textContent = '★'.repeat(puzzle.difficulty) + '☆'.repeat(Math.max(0, 3 - puzzle.difficulty));
    titleEl.textContent = `${index + 1}. ${puzzle.title}`;
    turnEl.textContent = solverColor === 'w'
        ? 'Trait aux Blancs — trouvez le meilleur coup.'
        : 'Trait aux Noirs — trouvez le meilleur coup.';

    feedbackEl.textContent = '';
    feedbackEl.className = '';
    hintEl.style.display = 'none';
    hintEl.textContent = puzzle.hint;
    explanationEl.style.display = 'none';
    explanationEl.textContent = puzzle.explanation;
    hintBtn.disabled = false;
    resetBtn.disabled = false;
    prevBtn.disabled = index <= 0;
    nextBtn.disabled = source === 'local' ? index >= filtered.length - 1 : loadingMore;

    renderBoard();
    updateStats();
}

function setFeedback(text, kind = '') {
    feedbackEl.textContent = text;
    feedbackEl.className = kind;
}

function onSquareClick(alg) {
    if (solved || inputLocked || loading) return;
    if (game.turn() !== solverColor) return;

    const piece = game.get(alg);
    if (selectedSquare) {
        if (alg === selectedSquare) {
            selectedSquare = null;
            renderBoard();
            return;
        }
        const candidates = game.moves({ square: selectedSquare, verbose: true }).filter(m => m.to === alg);
        if (candidates.length) {
            tryMove(selectedSquare, alg);
            return;
        }
        selectedSquare = null;
    }
    if (piece && piece.color === solverColor) {
        selectedSquare = alg;
        renderBoard();
    } else {
        renderBoard();
    }
}

function tryMove(from, to) {
    const puzzle = currentPuzzle();
    if (!puzzle) return;
    // The bundled chess.js ignores from/to in moves(): enumerate legal moves
    // and filter here so the clicked move is validated, not the first legal one.
    const legalMoves = game.moves({ verbose: true }).filter(m => m.from === from && m.to === to);
    if (!legalMoves.length) return;

    const expectedUci = puzzle.solution[solutionIndex];
    const move = pickMoveForExpected(legalMoves, expectedUci);
    if (!move) return;
    const playedUci = uciFromMove(move);

    if (playedUci !== expectedUci) {
        failedOnce = true;
        setFeedback('Ce n’est pas le coup attendu. Réessayez !', 'error');
        playSound('incorrect');
        selectedSquare = null;
        renderBoard();
        boardEl.classList.remove('board-flash-wrong');
        void boardEl.offsetWidth;
        boardEl.classList.add('board-flash-wrong');
        return;
    }

    applyMove(move);
    solutionIndex++;

    if (solutionIndex >= puzzle.solution.length) {
        finishPuzzle();
        return;
    }

    // Scripted opponent reply.
    inputLocked = true;
    selectedSquare = null;
    renderBoard();
    setTimeout(() => {
        const replyUci = puzzle.solution[solutionIndex];
        const replyFrom = replyUci.slice(0, 2);
        const replyTo = replyUci.slice(2, 4);
        const replyPromotion = replyUci[4] || undefined;
        try {
            const reply = game.move({ from: replyFrom, to: replyTo, promotion: replyPromotion });
            if (reply) {
                lastMove = reply;
                solutionIndex++;
            }
        } catch (e) {
            console.error('Puzzle reply failed', e);
        }
        inputLocked = false;
        game.turn() === solverColor ? setFeedback('À vous de jouer.', '') : setFeedback('Cherchez la suite…', '');
        if (solutionIndex >= puzzle.solution.length) {
            renderBoard();
            finishPuzzle();
        } else {
            renderBoard();
        }
    }, 420);
}

function applyMove(move) {
    const played = game.move({ from: move.from, to: move.to, promotion: move.promotion });
    lastMove = played || move;
    selectedSquare = null;
    playSound('move');
    renderBoard();
}

function finishPuzzle() {
    const puzzle = currentPuzzle();
    solved = true;
    inputLocked = false;
    selectedSquare = null;

    const wasSolved = progress.solvedIds.includes(puzzle.id);
    if (!wasSolved) progress.solvedIds.push(puzzle.id);
    if (!failedOnce && !hinted) {
        if (!progress.cleanIds.includes(puzzle.id)) progress.cleanIds.push(puzzle.id);
        progress.streak += 1;
    } else if (!wasSolved) {
        progress.streak = 0;
    }
    progress.bestStreak = Math.max(progress.bestStreak, progress.streak);
    saveProgress();

    playSound('correct');
    const isMate = game.in_checkmate();
    setFeedback(
        isMate ? 'Échec et mat ! Puzzle résolu.' : 'Bien joué ! Puzzle résolu.',
        'success'
    );
    explanationEl.style.display = 'block';
    hintBtn.disabled = true;
    renderBoard();
    updateStats();
}

hintBtn.addEventListener('click', () => {
    if (solved || loading) return;
    hinted = true;
    hintEl.style.display = 'block';
    setFeedback('Indice affiché — le puzzle reste résoluble.', '');
});

resetBtn.addEventListener('click', () => {
    if (loading) return;
    loadPuzzle();
});

prevBtn.addEventListener('click', () => {
    if (loading) return;
    if (index > 0) {
        index--;
        loadPuzzle();
    }
});

nextBtn.addEventListener('click', () => {
    if (loading) return;
    if (index < filtered.length - 1) {
        index++;
        loadPuzzle();
    } else if (source === 'lichess') {
        loadMorePuzzles();
    }
});

document.addEventListener('keydown', (e) => {
    if (loading) return;
    if (e.key === 'ArrowLeft' && index > 0) { index--; loadPuzzle(); }
    else if (e.key === 'ArrowRight') {
        if (index < filtered.length - 1) { index++; loadPuzzle(); }
        else if (source === 'lichess') loadMorePuzzles();
    }
});

applyTheme();
renderThemeFilter();
loadPuzzlesForAngle(activeAngle, activeLabel);
