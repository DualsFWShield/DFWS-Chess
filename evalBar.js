/**
 * DFWChess — evalBar.js
 *
 * Reusable 5-Color Strategic Evaluation Bar controller inspired by the
 * Stockfish Evaluation Guide.
 *
 * Exports pure testable math/formatting helpers (`sigmoidWhitePercentage`,
 * `computeSegmentShares`, `formatCriterionScore`, `formatTotalScore`,
 * `computeEvalBarState`) plus the DOM widget factory `createFiveColorEvalBar`.
 */

import { EVAL_CRITERIA } from './evalEngine.js';

export const SOLID_WHITE_BG = '#F4F3EE';
export const SOLID_BLACK_BG = '#1B2130';

/**
 * Converts a global score (in pawns, from White's perspective) into White's
 * bar height percentage [minPct..maxPct] using a logistic sigmoid so that
 * `0.0` sits at 50% and advantages across `-10..+10` stay clearly readable.
 */
export function sigmoidWhitePercentage(
    scorePawns,
    { k = 0.35, minPct = 4, maxPct = 96, isCheckmate = false } = {}
) {
    const score = Number(scorePawns) || 0;
    if (isCheckmate) return score >= 0 ? 100 : 0;
    const pct = 100 / (1 + Math.exp(-k * score));
    return Number(Math.max(minPct, Math.min(maxPct, pct)).toFixed(2));
}

/**
 * ============================================================================
 * FORMULE DE RÉPARTITION DES 5 SEGMENTS COLORÉS
 * ============================================================================
 * Pour éviter qu'un critère négatif (ex: un déficit matériel de `-3.0`) ne
 * produise une hauteur négative ou ne casse l'empilement des 4 autres couleurs,
 * chaque score `s_i` (en pions, du point de vue du camp sélectionné) est
 * converti en poids strictement positif par **décalage linéaire + décroissance
 * exponentielle** :
 *
 *   - Si s_i >= 0 :  w_i = B + s_i
 *       → Un avantage fait croître linéairement la part du critère au-dessus
 *         du socle neutre B (= 1.0).
 *   - Si s_i <  0 :  w_i = B * exp(s_i / τ)     (avec τ = 1.25 pion)
 *       → Un déficit réduit visiblement le segment vers 0 sans jamais devenir
 *         négatif ni perturber l'empilement des autres couleurs.
 *
 * La hauteur relative de chaque segment vaut ensuite :
 *
 *   share_i (%) = 100 * w_i / Σ(w_j)
 *
 * Propriétés clés :
 *   - Σ share_i = 100 % de la portion du camp analysé.
 *   - Quand les 5 critères valent 0.0, chaque segment occupe exactement 20 %.
 *   - Un critère fortement négatif (ex: Matériel = -3.0) rétrécit nettement
 *     son segment jaune (`w ≈ 0.09`), tandis qu'un critère positif s'élargit.
 */
export function computeSegmentShares(
    sideScores = {},
    { baseline = 1.0, negativeDecay = 1.25 } = {}
) {
    const safeBaseline = Math.max(0.1, Number(baseline) || 1.0);
    const safeDecay = Math.max(0.25, Number(negativeDecay) || 1.25);

    const raw = EVAL_CRITERIA.map((criterion) => {
        const score = Number(sideScores?.[criterion.id] ?? 0);
        const safeScore = Number.isFinite(score) ? score : 0;
        const weight = safeScore >= 0
            ? safeBaseline + safeScore
            : safeBaseline * Math.exp(safeScore / safeDecay);
        return {
            ...criterion,
            score: safeScore,
            weight,
            formatted: formatCriterionScore(safeScore)
        };
    });

    const totalWeight = raw.reduce((acc, item) => acc + item.weight, 0) || 1;
    return raw.map((item) => ({
        ...item,
        sharePct: Number(((item.weight / totalWeight) * 100).toFixed(2))
    }));
}

export function formatCriterionScore(scorePawns) {
    const val = Number(scorePawns);
    if (!Number.isFinite(val) || Math.abs(val) <= 0.1) return 'Égal';
    return `${val > 0 ? '+' : ''}${val.toFixed(1)}`;
}

function formatPanelCriterionValue(scorePawns) {
    const val = Number(scorePawns);
    if (!Number.isFinite(val) || Math.abs(val) <= 0.1) return 'égal';
    return `${val > 0 ? '+' : ''}${val.toFixed(1).replace('.', ',')}`;
}

/**
 * Computes geometry for a centered diverging horizontal meter bar (0 at 50%).
 * Positive advantages extend rightward from 50%; negative extend leftward.
 */
export function computeDivergingBarMetrics(scorePawns, { scale = 3.0 } = {}) {
    const score = Number(scorePawns);
    if (!Number.isFinite(score) || Math.abs(score) <= 0.1) {
        return { side: 'even', leftPct: 50, widthPct: 0 };
    }
    const safeScale = Math.max(0.5, Number(scale) || 3.0);
    const mag = Math.tanh(Math.abs(score) / safeScale);
    const widthPct = Number(Math.max(4, Math.min(50, mag * 50)).toFixed(2));
    if (score > 0.1) {
        return { side: 'positive', leftPct: 50, widthPct };
    }
    return {
        side: 'negative',
        leftPct: Number((50 - widthPct).toFixed(2)),
        widthPct
    };
}

export function formatTotalScore(scorePawns, { isCheckmate = false } = {}) {
    const val = Number(scorePawns) || 0;
    if (isCheckmate) return val >= 0 ? '#' : '-#';
    if (Math.abs(val) < 0.05) return '0.0';
    return `${val > 0 ? '+' : ''}${val.toFixed(1)}`;
}

export function computeEvalBarState(
    evalResult,
    {
        mode = 'classic',
        perspective = 'w',
        overrideWhitePct = null,
        overrideScoreText = null
    } = {}
) {
    const safeMode = mode === 'five-color' ? 'five-color' : 'classic';
    const safeSide = perspective === 'b' ? 'b' : 'w';
    const whiteScores = evalResult?.white || {
        material: 0, kingSafety: 0, pawnStructure: 0, space: 0, pieceActivity: 0, total: 0
    };
    const blackScores = evalResult?.black || {
        material: 0, kingSafety: 0, pawnStructure: 0, space: 0, pieceActivity: 0, total: 0
    };
    const activeScores = safeSide === 'w' ? whiteScores : blackScores;
    const isCheckmate = Boolean(evalResult?.isCheckmate);

    const whitePct = (safeMode === 'classic' && Number.isFinite(overrideWhitePct))
        ? Math.max(0, Math.min(100, Number(overrideWhitePct)))
        : sigmoidWhitePercentage(whiteScores.total, { isCheckmate });
    const blackPct = Number((100 - whitePct).toFixed(2));

    const scoreText = (safeMode === 'classic' && typeof overrideScoreText === 'string' && overrideScoreText.length > 0)
        ? overrideScoreText
        : formatTotalScore(whiteScores.total, { isCheckmate });

    return {
        mode: safeMode,
        perspective: safeSide,
        whitePct,
        blackPct,
        scoreText,
        blackWinning: whitePct < 50,
        stackDirection: safeSide === 'w' ? 'bottom-to-top' : 'top-to-bottom',
        segments: computeSegmentShares(activeScores),
        totalPawns: Number(activeScores.total ?? 0)
    };
}

// ===================================================================
// REUSABLE DOM CONTROLLER
// ===================================================================

export function createFiveColorEvalBar({
    barEl,
    panelEl = null,
    storagePrefix = 'dfwchess_eval5',
    onStateChange = null
} = {}) {
    let mode = 'classic';
    let perspective = 'w';
    let orientation = 'white';
    let lastEvalResult = null;
    let lastOptions = {};

    const modeKey = `${storagePrefix}_mode`;
    const sideKey = `${storagePrefix}_side`;
    try {
        const savedMode = localStorage.getItem(modeKey);
        if (savedMode === 'five-color' || savedMode === 'classic') mode = savedMode;
        const savedSide = localStorage.getItem(sideKey);
        if (savedSide === 'w' || savedSide === 'b') perspective = savedSide;
    } catch (_) { /* storage may be unavailable */ }

    const persist = () => {
        try {
            localStorage.setItem(modeKey, mode);
            localStorage.setItem(sideKey, perspective);
        } catch (_) { /* ignore */ }
    };

    // Build internal bar DOM once
    let blackSideEl = null;
    let whiteSideEl = null;
    let scoreLabelEl = null;
    const blackSegEls = new Map();
    const whiteSegEls = new Map();

    if (barEl) {
        barEl.classList.add('ev5-bar');
        barEl.innerHTML = '';

        blackSideEl = document.createElement('div');
        blackSideEl.className = 'ev5-side ev5-side-black';
        blackSideEl.setAttribute('aria-label', 'Camp des Noirs');
        // Black stacks from top (edge) downward toward center in exact order:
        // Matériel -> Sécurité du Roi -> Structure de Pions -> Espace -> Activité des Pièces
        for (const c of EVAL_CRITERIA) {
            const seg = document.createElement('div');
            seg.className = 'ev5-seg';
            seg.dataset.criterion = c.id;
            seg.style.backgroundColor = c.color;
            seg.title = c.label;
            blackSideEl.appendChild(seg);
            blackSegEls.set(c.id, seg);
        }

        whiteSideEl = document.createElement('div');
        whiteSideEl.className = 'ev5-side ev5-side-white';
        whiteSideEl.setAttribute('aria-label', 'Camp des Blancs');
        // White stacks from bottom (edge) upward toward center in exact order.
        // Using `flex-direction: column-reverse` puts first DOM child at bottom edge.
        for (const c of EVAL_CRITERIA) {
            const seg = document.createElement('div');
            seg.className = 'ev5-seg';
            seg.dataset.criterion = c.id;
            seg.style.backgroundColor = c.color;
            seg.title = c.label;
            whiteSideEl.appendChild(seg);
            whiteSegEls.set(c.id, seg);
        }

        const midline = document.createElement('span');
        midline.className = 'ev5-midline';
        midline.setAttribute('aria-hidden', 'true');

        scoreLabelEl = document.createElement('span');
        scoreLabelEl.className = 'ev5-score-label score-pill';
        scoreLabelEl.textContent = '0.0';

        barEl.append(blackSideEl, whiteSideEl, midline, scoreLabelEl);
    }

    // Build controls + 5-column breakdown panel
    let toggleInput = null;
    let whiteBtn = null;
    let blackBtn = null;
    const colEls = new Map();

    const setHighlight = (criterionId) => {
        const all = [
            ...blackSegEls.values(),
            ...whiteSegEls.values(),
            ...colEls.values()
        ];
        all.forEach((el) => {
            el.classList.toggle('is-highlighted', Boolean(criterionId) && el.dataset.criterion === criterionId);
        });
    };

    let captionEl = null;

    if (panelEl) {
        panelEl.classList.add('ev5-panel');
        const toggleId = `${storagePrefix}-toggle`;
        const miniBarHtml = EVAL_CRITERIA
            .map((c) => `<span style="background:${c.color};"></span>`)
            .join('');

        panelEl.innerHTML = `
            <div class="ev5-controls">
                <label class="ev5-toggle" for="${toggleId}">
                    <span class="ev5-mini-bar" aria-hidden="true">${miniBarHtml}</span>
                    <span class="ev5-toggle-text">Barre en 5 couleurs</span>
                    <input type="checkbox" id="${toggleId}" class="ev5-toggle-input">
                    <span class="ev5-toggle-track" aria-hidden="true"><span class="ev5-toggle-thumb"></span></span>
                </label>
                <div class="ev5-side-selector" role="group" aria-label="Camp analysé">
                    <button type="button" class="ev5-side-btn" data-side="w">Pour les Blancs</button>
                    <button type="button" class="ev5-side-btn" data-side="b">Pour les Noirs</button>
                </div>
            </div>
            <div class="ev5-rows ev5-scores-grid" role="list" aria-label="Scores détaillés des 5 critères"></div>
            <p class="ev5-caption"></p>
        `;

        toggleInput = panelEl.querySelector('.ev5-toggle-input');
        whiteBtn = panelEl.querySelector('[data-side="w"]');
        blackBtn = panelEl.querySelector('[data-side="b"]');
        const gridEl = panelEl.querySelector('.ev5-rows');
        captionEl = panelEl.querySelector('.ev5-caption');

        for (const c of EVAL_CRITERIA) {
            const col = document.createElement('div');
            col.className = 'ev5-score-col ev5-row';
            col.dataset.criterion = c.id;
            col.setAttribute('role', 'listitem');
            col.style.setProperty('--ev5-color', c.color);
            col.innerHTML = `
                <span class="ev5-row-dot ev5-col-swatch" aria-hidden="true"></span>
                <span class="ev5-row-label ev5-col-label">${c.label}</span>
                <div class="ev5-meter-track" aria-hidden="true">
                    <span class="ev5-meter-center"></span>
                    <span class="ev5-meter-fill"></span>
                </div>
                <span class="ev5-col-value">égal</span>
            `;
            col.title = c.label;
            col.addEventListener('mouseenter', () => setHighlight(c.id));
            col.addEventListener('mouseleave', () => setHighlight(null));
            gridEl.appendChild(col);
            colEls.set(c.id, col);
        }

        toggleInput?.addEventListener('change', () => {
            setMode(toggleInput.checked ? 'five-color' : 'classic');
        });
        whiteBtn?.addEventListener('click', () => setPerspective('w'));
        blackBtn?.addEventListener('click', () => setPerspective('b'));
    }

    // Also allow hovering segments directly on the bar
    for (const [id, el] of [...blackSegEls.entries(), ...whiteSegEls.entries()]) {
        el.addEventListener('mouseenter', () => setHighlight(id));
        el.addEventListener('mouseleave', () => setHighlight(null));
    }

    const render = () => {
        const state = computeEvalBarState(lastEvalResult, {
            mode,
            perspective,
            overrideWhitePct: lastOptions.overrideWhitePct ?? null,
            overrideScoreText: lastOptions.overrideScoreText ?? null
        });

        if (barEl) {
            barEl.style.setProperty('--white-pct', `${state.whitePct}%`);
            barEl.style.setProperty('--black-pct', `${state.blackPct}%`);
            barEl.classList.toggle('is-five-color', state.mode === 'five-color');
            barEl.classList.toggle('is-side-white', state.perspective === 'w');
            barEl.classList.toggle('is-side-black', state.perspective === 'b');
            barEl.classList.toggle('is-flipped', orientation === 'black');
            barEl.classList.toggle('black-winning', state.blackWinning);
        }

        if (blackSideEl && whiteSideEl) {
            blackSideEl.style.height = `${state.blackPct}%`;
            whiteSideEl.style.height = `${state.whitePct}%`;
            const showWhiteSegs = state.mode === 'five-color' && state.perspective === 'w';
            const showBlackSegs = state.mode === 'five-color' && state.perspective === 'b';
            whiteSideEl.classList.toggle('has-segments', showWhiteSegs);
            blackSideEl.classList.toggle('has-segments', showBlackSegs);

            for (const seg of state.segments) {
                const wEl = whiteSegEls.get(seg.id);
                const bEl = blackSegEls.get(seg.id);
                const tip = `${seg.label} (${state.perspective === 'w' ? 'Blancs' : 'Noirs'}) : ${seg.formatted}`;
                if (wEl) {
                    wEl.style.height = showWhiteSegs ? `${seg.sharePct}%` : '0%';
                    wEl.title = tip;
                }
                if (bEl) {
                    bEl.style.height = showBlackSegs ? `${seg.sharePct}%` : '0%';
                    bEl.title = tip;
                }
            }
        }

        if (scoreLabelEl) {
            scoreLabelEl.textContent = state.scoreText;
        }

        if (panelEl) {
            panelEl.classList.toggle('is-five-color', state.mode === 'five-color');
            if (toggleInput) toggleInput.checked = state.mode === 'five-color';
            if (whiteBtn) {
                whiteBtn.classList.toggle('active', state.perspective === 'w');
                whiteBtn.setAttribute('aria-pressed', String(state.perspective === 'w'));
            }
            if (blackBtn) {
                blackBtn.classList.toggle('active', state.perspective === 'b');
                blackBtn.setAttribute('aria-pressed', String(state.perspective === 'b'));
            }

            for (const seg of state.segments) {
                const col = colEls.get(seg.id);
                if (!col) continue;
                const valEl = col.querySelector('.ev5-col-value');
                const fillEl = col.querySelector('.ev5-meter-fill');
                const meter = computeDivergingBarMetrics(seg.score);
                if (valEl) valEl.textContent = formatPanelCriterionValue(seg.score);
                if (fillEl) {
                    fillEl.style.left = `${meter.leftPct}%`;
                    fillEl.style.width = `${meter.widthPct}%`;
                    fillEl.classList.toggle('is-positive', meter.side === 'positive');
                    fillEl.classList.toggle('is-negative', meter.side === 'negative');
                    fillEl.classList.toggle('is-even', meter.side === 'even');
                }
                col.classList.toggle('is-positive', seg.score > 0.1);
                col.classList.toggle('is-negative', seg.score < -0.1);
                col.classList.toggle('is-even', Math.abs(seg.score) <= 0.1);
                col.title = `${seg.label} : ${formatPanelCriterionValue(seg.score)} (${seg.sharePct.toFixed(0)}% du segment)`;
            }
            if (captionEl) {
                const oppLabel = state.perspective === 'w' ? 'les Noirs' : 'les Blancs';
                captionEl.textContent = `La hauteur dit qui est mieux. Les couleurs disent pourquoi. Chiffres : l'écart avec ${oppLabel}.`;
            }
        }

        if (typeof onStateChange === 'function') onStateChange(state);
    };

    const setMode = (nextMode) => {
        mode = nextMode === 'five-color' ? 'five-color' : 'classic';
        persist();
        render();
    };

    const setPerspective = (side) => {
        perspective = side === 'b' ? 'b' : 'w';
        persist();
        render();
    };

    const setOrientation = (nextOrientation) => {
        orientation = nextOrientation === 'black' ? 'black' : 'white';
        render();
    };

    const update = (evalResult, opts = {}) => {
        lastEvalResult = evalResult || null;
        lastOptions = opts || {};
        if (opts.orientation) orientation = opts.orientation === 'black' ? 'black' : 'white';
        render();
    };

    if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
        window.addEventListener('storage', (e) => {
            if (e.key === modeKey && (e.newValue === 'five-color' || e.newValue === 'classic')) {
                mode = e.newValue;
                render();
            } else if (e.key === sideKey && (e.newValue === 'w' || e.newValue === 'b')) {
                perspective = e.newValue;
                render();
            }
        });
    }

    // Initial render
    render();

    return {
        update,
        setMode,
        setPerspective,
        setOrientation,
        getState: () => ({ mode, perspective, orientation })
    };
}
