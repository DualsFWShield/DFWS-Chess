import test from 'node:test';
import assert from 'node:assert/strict';
import { isKnightJump, buildArrowPolygonPoints } from '../arrow-geometry.js';

test('isKnightJump recognizes all 8 knight offsets and rejects non-knight offsets', () => {
    const knightOffsets = [
        [1, 2], [2, 1], [-1, 2], [-2, 1],
        [1, -2], [2, -1], [-1, -2], [-2, -1]
    ];
    for (const [dc, dr] of knightOffsets) {
        assert.equal(isKnightJump(dc, dr), true, `Expected (${dc},${dr}) to be a knight jump`);
    }

    const nonKnightOffsets = [
        [0, 0], [1, 0], [0, 1], [1, 1],
        [2, 2], [3, 1], [1, 3], [0, 2], [2, 0]
    ];
    for (const [dc, dr] of nonKnightOffsets) {
        assert.equal(isKnightJump(dc, dr), false, `Expected (${dc},${dr}) not to be a knight jump`);
    }
});

test('buildArrowPolygonPoints builds clean 9-vertex L-arrows for all 8 knight moves', () => {
    const origin = { col: 3, row: 3 };
    const knightOffsets = [
        [1, 2], [2, 1], [-1, 2], [-2, 1],
        [1, -2], [2, -1], [-1, -2], [-2, -1]
    ];
    for (const [dc, dr] of knightOffsets) {
        const dest = { col: origin.col + dc, row: origin.row + dr };
        const geo = buildArrowPolygonPoints(origin.col, origin.row, dest.col, dest.row, { cellSize: 100 });
        assert.ok(geo, `Expected polygon for (${dc},${dr})`);
        assert.equal(geo.isKnight, true);
        assert.equal(geo.points.length, 9);
        assert.equal(geo.pointsString.split(' ').length, 9);
        for (const [x, y] of geo.points) {
            assert.ok(Number.isFinite(x) && Number.isFinite(y));
        }

        // Tip (vertex 4) must match target square center
        const expectedTipX = dest.col * 100 + 50;
        const expectedTipY = dest.row * 100 + 50;
        assert.equal(geo.points[4][0], expectedTipX);
        assert.equal(geo.points[4][1], expectedTipY);

        // Long leg goes first: elbow must share row when |dc| > |dr|, else col
        const expectedElbowX = Math.abs(dc) > Math.abs(dr) ? dest.col * 100 + 50 : origin.col * 100 + 50;
        const expectedElbowY = Math.abs(dc) > Math.abs(dr) ? origin.row * 100 + 50 : dest.row * 100 + 50;
        assert.equal(geo.elbow.x, expectedElbowX);
        assert.equal(geo.elbow.y, expectedElbowY);
    }
});

test('buildArrowPolygonPoints builds 7-vertex straight and diagonal arrows and null for identical squares', () => {
    assert.equal(buildArrowPolygonPoints(4, 4, 4, 4), null);

    const diag = buildArrowPolygonPoints(0, 7, 7, 0, { cellSize: 80 });
    assert.ok(diag);
    assert.equal(diag.isKnight, false);
    assert.equal(diag.points.length, 7);
    assert.equal(diag.points[3][0], 7 * 80 + 40);
    assert.equal(diag.points[3][1], 0 * 80 + 40);

    const straight = buildArrowPolygonPoints(4, 6, 4, 4, { cellSize: 100 });
    assert.ok(straight);
    assert.equal(straight.isKnight, false);
    assert.equal(straight.points.length, 7);
    assert.equal(straight.labelPos.x, 450);
    assert.equal(straight.labelPos.y, 550);
});
