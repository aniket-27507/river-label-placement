/**
 * Label Placement Orchestrator  (Improved)
 *
 * Pipeline per polygon:
 *  1. Extract Voronoi-based medial-axis centerline
 *  2. Score candidate segments (width × curvature × centrality)
 *  3. Per-character collision test for curve-following placement
 *  4. Straight-text fallback at the widest centerline point
 *  5. Adaptive font sizing (5 % steps, down to 50 %)
 *  6. Outside-placement fallback along the centerline normal
 */

import { polylabel } from './polylabel';
import { measureTextCanvas, charBBoxesOnCurve } from './textMetrics';
import {
  polygonArea,
  localFlowAngle,
  rotatedRectInPolygon,
  boundingBox,
  perCharBBoxInPolygon,
  normalToCurve,
} from './geometry';
import {
  extractCenterline,
  findBestLabelSegment,
  computeLocalWidth,
  polylineToSmoothPath,
} from './centerline';

// ───────────────────────────────────────────────────────────────────────────
// Main entry point
// ───────────────────────────────────────────────────────────────────────────

/**
 * Place a label once inside EACH polygon part.
 *
 * @param {number[][][]} polygons - Array of polygon rings
 * @param {string} label - The text label
 * @param {number} fontSize - Font size in pt
 * @returns {PlacementResult[]}
 */
export function placeLabel(polygons, label, fontSize) {
  const textBBox = measureTextCanvas(label, fontSize);
  const padding = fontSize * 0.3;

  return polygons.map((ring, index) => {
    const area = Math.abs(polygonArea(ring));
    const pole = polylabel(ring, 0.5);
    const bbox = boundingBox(ring);
    const ctx = { index, ring, area, pole, bbox, label, fontSize, textBBox, padding };

    // 1. Extract centerline
    const centerline = extractCenterline(ring, 50);
    ctx.centerline = centerline;

    // 2. Try curve-following placement along centerline
    const curveResult = tryCurvePlacement(ctx, centerline, fontSize, padding);
    if (curveResult) return curveResult;

    // 3. Try straight text at widest centerline point
    const straightCL = tryStraightAtWidestCenterline(ctx, centerline);
    if (straightCL) return straightCL;

    // 4. Try straight text at pole with flow alignment
    const straightPole = tryStraightAtPole(ctx);
    if (straightPole) return straightPole;

    // 5. Adaptive font sizing (5 % steps)
    const adaptive = tryAdaptiveFontSize(ctx, centerline);
    if (adaptive) return adaptive;

    // 6. Outside-placement fallback
    const outside = tryOutsidePlacement(ctx, centerline);
    if (outside) return outside;

    // 7. Ultimate fallback – place at pole regardless
    const searchR = Math.max(bbox.maxX - bbox.minX, bbox.maxY - bbox.minY) * 0.3;
    const angle = localFlowAngle(pole.x, pole.y, ring, searchR);
    return result(pole.x, pole.y, angle, pole.distance, index, false,
      'polylabel (fallback)', textBBox, centerline, fontSize);
  });
}

// ───────────────────────────────────────────────────────────────────────────
// Strategy 1 – curve-following with per-character collision
// ───────────────────────────────────────────────────────────────────────────

function tryCurvePlacement(ctx, centerline, fontSize, padding) {
  if (!centerline || centerline.length < 3) return null;

  const { index, ring, textBBox, label } = ctx;

  const segment = findBestLabelSegment(centerline, textBBox.width, ring, fontSize);
  if (!segment || segment.minWidth < fontSize * 0.5) return null;

  // Per-character collision test
  const charBoxes = charBBoxesOnCurve(label, fontSize, segment.path, 0, true);
  if (charBoxes.length !== [...label].length) return null;

  // Full padding check
  if (perCharBBoxInPolygon(charBoxes, ring, padding)) {
    return curveResult(segment, index, textBBox, centerline, fontSize,
      'centerline curve-follow');
  }

  // Tight (reduced) padding check
  if (perCharBBoxInPolygon(charBoxes, ring, padding * 0.3)) {
    return curveResult(segment, index, textBBox, centerline, fontSize,
      'centerline curve-follow (tight)');
  }

  return null;
}

function curveResult(segment, polyIdx, textBBox, centerline, fontSize, algo) {
  return {
    x: segment.midpoint[0],
    y: segment.midpoint[1],
    angle: normalizeAngle(segment.angle),
    radius: segment.score,
    polygonIndex: polyIdx,
    isInside: true,
    algorithm: algo,
    textWidth: textBBox.width,
    textHeight: textBBox.height,
    curvePathD: polylineToSmoothPath(segment.path),
    centerline,
    fontSize,
  };
}

// ───────────────────────────────────────────────────────────────────────────
// Strategy 2 – straight text at widest centerline point
// ───────────────────────────────────────────────────────────────────────────

function tryStraightAtWidestCenterline(ctx, centerline) {
  if (!centerline || centerline.length < 2) return null;

  const { index, ring, textBBox, padding } = ctx;

  // Find the widest point on the centerline
  let bestIdx = 0;
  let bestWidth = 0;
  for (let i = 0; i < centerline.length; i++) {
    const w = computeLocalWidth(centerline, i, ring);
    if (w > bestWidth) { bestWidth = w; bestIdx = i; }
  }

  const [wx, wy] = centerline[bestIdx];

  // Tangent angle from centerline
  let dx, dy;
  if (bestIdx === 0) {
    dx = centerline[1][0] - centerline[0][0];
    dy = centerline[1][1] - centerline[0][1];
  } else if (bestIdx === centerline.length - 1) {
    dx = centerline[bestIdx][0] - centerline[bestIdx - 1][0];
    dy = centerline[bestIdx][1] - centerline[bestIdx - 1][1];
  } else {
    dx = centerline[bestIdx + 1][0] - centerline[bestIdx - 1][0];
    dy = centerline[bestIdx + 1][1] - centerline[bestIdx - 1][1];
  }
  const tangentAngle = Math.atan2(dy, dx) * (180 / Math.PI);

  const angles = [tangentAngle, tangentAngle + 90, tangentAngle - 15, tangentAngle + 15];
  for (const a of angles) {
    if (rotatedRectInPolygon(wx, wy, textBBox.width, textBBox.height, a, ring, padding)) {
      return result(wx, wy, a, bestWidth / 2, index, true,
        'centerline widest + tangent', textBBox, centerline, ctx.fontSize);
    }
  }

  // Try with tight padding
  for (const a of angles) {
    if (rotatedRectInPolygon(wx, wy, textBBox.width, textBBox.height, a, ring, 0)) {
      return result(wx, wy, a, bestWidth / 2, index, true,
        'centerline widest (tight)', textBBox, centerline, ctx.fontSize);
    }
  }

  return null;
}

// ───────────────────────────────────────────────────────────────────────────
// Strategy 3 – straight text at pole-of-inaccessibility
// ───────────────────────────────────────────────────────────────────────────

function tryStraightAtPole(ctx) {
  const { index, ring, pole, bbox, textBBox, padding, centerline, fontSize } = ctx;
  const searchR = Math.max(bbox.maxX - bbox.minX, bbox.maxY - bbox.minY) * 0.25;
  const poleAngle = localFlowAngle(pole.x, pole.y, ring, searchR);

  // With full padding
  if (rotatedRectInPolygon(pole.x, pole.y, textBBox.width, textBBox.height, poleAngle, ring, padding)) {
    return result(pole.x, pole.y, poleAngle, pole.distance, index, true,
      'polylabel + flow alignment', textBBox, centerline, fontSize);
  }

  // Without padding
  if (rotatedRectInPolygon(pole.x, pole.y, textBBox.width, textBBox.height, poleAngle, ring, 0)) {
    return result(pole.x, pole.y, poleAngle, pole.distance, index, true,
      'polylabel + flow (tight)', textBBox, centerline, fontSize);
  }

  // Try alternate angles
  const altAngles = [
    0, 90, poleAngle + 15, poleAngle - 15,
    poleAngle + 30, poleAngle - 30, poleAngle + 45, poleAngle + 90,
  ];
  for (const a of altAngles) {
    if (rotatedRectInPolygon(pole.x, pole.y, textBBox.width, textBBox.height, a, ring, padding)) {
      return result(pole.x, pole.y, a, pole.distance, index, true,
        'polylabel + angle search', textBBox, centerline, fontSize);
    }
  }

  return null;
}

// ───────────────────────────────────────────────────────────────────────────
// Strategy 4 – adaptive font sizing (5 % steps)
// ───────────────────────────────────────────────────────────────────────────

function tryAdaptiveFontSize(ctx, centerline) {
  const { index, ring, pole, bbox, label, fontSize } = ctx;
  const searchR = Math.max(bbox.maxX - bbox.minX, bbox.maxY - bbox.minY) * 0.25;

  for (let scale = 0.95; scale >= 0.50; scale -= 0.05) {
    const adjFS = fontSize * scale;
    const adjBBox = measureTextCanvas(label, adjFS);
    const adjPad = adjFS * 0.2;

    // Try curve-following at reduced size
    if (centerline && centerline.length >= 3) {
      const seg = findBestLabelSegment(centerline, adjBBox.width, ring, adjFS);
      if (seg && seg.minWidth >= adjFS * 0.4) {
        const charBoxes = charBBoxesOnCurve(label, adjFS, seg.path, 0, true);
        if (charBoxes.length === [...label].length &&
            perCharBBoxInPolygon(charBoxes, ring, adjPad)) {
          return {
            x: seg.midpoint[0],
            y: seg.midpoint[1],
            angle: normalizeAngle(seg.angle),
            radius: seg.score,
            polygonIndex: index,
            isInside: true,
            algorithm: `adaptive curve (${Math.round(scale * 100)}%)`,
            textWidth: adjBBox.width,
            textHeight: adjBBox.height,
            curvePathD: polylineToSmoothPath(seg.path),
            adaptedFontSize: adjFS,
            centerline,
            fontSize: adjFS,
          };
        }
      }
    }

    // Try straight text at pole
    const poleAngle = localFlowAngle(pole.x, pole.y, ring, searchR);
    const angles = [poleAngle, poleAngle + 90, 0, 90, poleAngle + 45, poleAngle - 45];
    for (const a of angles) {
      if (rotatedRectInPolygon(pole.x, pole.y, adjBBox.width, adjBBox.height, a, ring, adjPad)) {
        return {
          x: pole.x,
          y: pole.y,
          angle: normalizeAngle(a),
          radius: pole.distance,
          polygonIndex: index,
          isInside: true,
          algorithm: `adaptive straight (${Math.round(scale * 100)}%)`,
          textWidth: adjBBox.width,
          textHeight: adjBBox.height,
          adaptedFontSize: adjFS,
          centerline,
          fontSize: adjFS,
        };
      }
    }
  }

  return null;
}

// ───────────────────────────────────────────────────────────────────────────
// Strategy 5 – outside placement along centerline normal
// ───────────────────────────────────────────────────────────────────────────

function tryOutsidePlacement(ctx, centerline) {
  if (!centerline || centerline.length < 2) return null;

  const { index, ring, textBBox, fontSize } = ctx;

  // Find widest point
  let bestIdx = 0, bestW = 0;
  for (let i = 0; i < centerline.length; i++) {
    const w = computeLocalWidth(centerline, i, ring);
    if (w > bestW) { bestW = w; bestIdx = i; }
  }

  const normal = normalToCurve(centerline, bestIdx);
  const [px, py] = centerline[bestIdx];
  const offsetDist = fontSize * 1.5;

  // Try both normal directions
  for (const sign of [1, -1]) {
    const ox = px + normal[0] * offsetDist * sign;
    const oy = py + normal[1] * offsetDist * sign;

    // Tangent angle
    let dx, dy;
    if (bestIdx === 0) {
      dx = centerline[1][0] - centerline[0][0];
      dy = centerline[1][1] - centerline[0][1];
    } else if (bestIdx >= centerline.length - 1) {
      dx = centerline[centerline.length - 1][0] - centerline[centerline.length - 2][0];
      dy = centerline[centerline.length - 1][1] - centerline[centerline.length - 2][1];
    } else {
      dx = centerline[bestIdx + 1][0] - centerline[bestIdx - 1][0];
      dy = centerline[bestIdx + 1][1] - centerline[bestIdx - 1][1];
    }
    const angle = Math.atan2(dy, dx) * (180 / Math.PI);

    return result(ox, oy, angle, 0, index, false,
      'outside (centerline normal)', textBBox, centerline, fontSize);
  }

  return null;
}

// ───────────────────────────────────────────────────────────────────────────
// Helpers
// ───────────────────────────────────────────────────────────────────────────

function normalizeAngle(angle) {
  let a = angle % 360;
  if (a > 90) a -= 180;
  if (a < -90) a += 180;
  return a;
}

function result(x, y, angle, radius, polygonIndex, isInside, algorithm, textBBox, centerline, fontSize) {
  return {
    x,
    y,
    angle: normalizeAngle(angle),
    radius,
    polygonIndex,
    isInside,
    algorithm,
    textWidth: textBBox.width,
    textHeight: textBBox.height,
    centerline,
    fontSize,
  };
}
