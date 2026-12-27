/**
 * DFWChess — Pure arrow geometry helper (zero DOM dependencies).
 *
 * Computes crisp single-polygon SVG paths for straight, diagonal, and
 * Chess.com-style L-shaped knight arrows (no double-opacity corner overlap).
 */

export function isKnightJump(dCol, dRow) {
    const ac = Math.abs(Number(dCol) || 0);
    const ar = Math.abs(Number(dRow) || 0);
    return (ac === 1 && ar === 2) || (ac === 2 && ar === 1);
}

/**
 * Builds polygon vertices for an arrow from cell (aCol, aRow) to (bCol, bRow).
 * Coordinates are in pixel/viewBox space where each square is `cellSize × cellSize`.
 *
 * Returns `null` when source and destination are identical.
 */
export function buildArrowPolygonPoints(
    aCol,
    aRow,
    bCol,
    bRow,
    {
        cellSize = 100,
        halfShaft = 10.9,
        headHalf = 25,
        headLen = 38
    } = {}
) {
    if (aCol === bCol && aRow === bRow) return null;

    const scale = cellSize / 100;
    const w = halfShaft * scale;
    const headHalfPx = headHalf * scale;
    const headLenPx = headLen * scale;

    const start = {
        x: aCol * cellSize + cellSize / 2,
        y: aRow * cellSize + cellSize / 2
    };
    const end = {
        x: bCol * cellSize + cellSize / 2,
        y: bRow * cellSize + cellSize / 2
    };

    const dCol = bCol - aCol;
    const dRow = bRow - aRow;
    const formatPoints = (pts) => pts.map(([x, y]) => `${x.toFixed(2)},${y.toFixed(2)}`).join(' ');

    if (isKnightJump(dCol, dRow)) {
        // Long leg first (2 squares), then 90° turn along short leg (1 square)
        const elbow = Math.abs(dCol) > Math.abs(dRow)
            ? { x: end.x, y: start.y }
            : { x: start.x, y: end.y };

        const len1 = Math.hypot(elbow.x - start.x, elbow.y - start.y) || 1;
        const len2 = Math.hypot(end.x - elbow.x, end.y - elbow.y) || 1;
        const u1 = { x: (elbow.x - start.x) / len1, y: (elbow.y - start.y) / len1 };
        const u2 = { x: (end.x - elbow.x) / len2, y: (end.y - elbow.y) / len2 };

        const base = {
            x: end.x - headLenPx * u2.x,
            y: end.y - headLenPx * u2.y
        };

        // 9-vertex closed non-overlapping L-arrow polygon
        const points = [
            [start.x + w * u2.x, start.y + w * u2.y],
            [elbow.x - w * u1.x + w * u2.x, elbow.y - w * u1.y + w * u2.y],
            [base.x - w * u1.x, base.y - w * u1.y],
            [base.x - headHalfPx * u1.x, base.y - headHalfPx * u1.y],
            [end.x, end.y],
            [base.x + headHalfPx * u1.x, base.y + headHalfPx * u1.y],
            [base.x + w * u1.x, base.y + w * u1.y],
            [elbow.x + w * u1.x - w * u2.x, elbow.y + w * u1.y - w * u2.y],
            [start.x - w * u2.x, start.y - w * u2.y]
        ];

        return {
            isKnight: true,
            elbow,
            points,
            pointsString: formatPoints(points),
            labelPos: {
                x: (elbow.x + end.x) / 2,
                y: (elbow.y + end.y) / 2
            }
        };
    }

    const dx = end.x - start.x;
    const dy = end.y - start.y;
    const len = Math.hypot(dx, dy);
    if (!len) return null;

    const ux = dx / len;
    const uy = dy / len;
    const px = -uy;
    const py = ux;
    const bx = end.x - ux * headLenPx;
    const by = end.y - uy * headLenPx;

    const points = [
        [start.x + px * w, start.y + py * w],
        [bx + px * w, by + py * w],
        [bx + px * headHalfPx, by + py * headHalfPx],
        [end.x, end.y],
        [bx - px * headHalfPx, by - py * headHalfPx],
        [bx - px * w, by - py * w],
        [start.x - px * w, start.y - py * w]
    ];

    return {
        isKnight: false,
        elbow: null,
        points,
        pointsString: formatPoints(points),
        labelPos: {
            x: (start.x + end.x) / 2,
            y: (start.y + end.y) / 2
        }
    };
}
