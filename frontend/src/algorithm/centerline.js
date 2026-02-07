/**
 * Centerline extraction and label-segment selection for river polygons.
 *
 * Primary approach : Voronoi-based medial axis  (medialAxis.js)
 * Fallback         : PCA-aligned cross-section sweep
 * Smoothing        : Chaikin's corner-cutting algorithm
 * Segment scoring  : width × curvature × centrality
 */

import {
  pointInPolygon,
  pointToPolygonDist,
  boundingBox,
  normalToCurve,
  crossSectionWidth,
} from './geometry';
import { extractMedialAxis } from './medialAxis';

// ───────────────────────────────────────────────────────────────────────────
// Public API
// ───────────────────────────────────────────────────────────────────────────

/**
 * Extract the approximate centerline of a polygon.
 *
 * @param {number[][]} ring - Polygon ring [[x,y], ...]
 * @param {number} [numSamples=50] - Hint for the number of cross-section
 *   samples (used by both the medial-axis densification and the fallback).
 * @returns {number[][]} Ordered [x,y] points along the centerline
 */
export function extractCenterline(ring, numSamples = 50) {
  const bbox = boundingBox(ring);
  const polySize = Math.max(bbox.maxX - bbox.minX, bbox.maxY - bbox.minY);

  // --- Try Voronoi medial axis first ---
  try {
    const medialPath = extractMedialAxis(ring, {
      maxPoints: Math.min(800, Math.max(200, numSamples * 10)),
      minBranchLength: polySize * 0.05,
    });

    if (medialPath.length >= 3) {
      return chaikinSmooth(medialPath, 2);
    }
  } catch (_) {
    /* fall through to PCA fallback */
  }

  // --- Fallback: PCA-aligned cross-section sweep ---
  return fallbackCenterline(ring, numSamples);
}

/**
 * Compute the perpendicular polygon width at a given centerline point.
 *
 * @param {number[][]} centerlinePoints - Full centerline
 * @param {number} index - Index of the point to measure at
 * @param {number[][]} ring - Polygon ring
 * @returns {number} Width of the polygon measured perpendicular to the
 *   local tangent of the centerline
 */
export function computeLocalWidth(centerlinePoints, index, ring) {
  const normal = normalToCurve(centerlinePoints, index);
  const [px, py] = centerlinePoints[index];
  return crossSectionWidth(px, py, normal[0], normal[1], ring);
}

/**
 * Find the best segment along the centerline for placing a label.
 *
 * Scoring = minEdgeDist × curvatureMultiplier × centralityMultiplier
 *
 * @param {number[][]} centerline - Centerline points
 * @param {number} textWidth - Required label width
 * @param {number[][]} ring - Polygon ring (for distance checks)
 * @param {number} [fontSize] - Font size – used to enforce a minimum width
 * @returns {{ path, startIdx, angle, midpoint, score, minWidth } | null}
 */
export function findBestLabelSegment(centerline, textWidth, ring, fontSize) {
  if (centerline.length < 2) return null;

  const dists = cumulativeDistances(centerline);
  const totalLen = dists[dists.length - 1];
  if (totalLen < textWidth * 0.5) return null;

  // Pre-compute signed distance to nearest edge for every centerline point
  const edgeDists = centerline.map(([x, y]) => pointToPolygonDist(x, y, ring));

  let bestScore = -Infinity;
  let bestStart = 0;
  let bestEnd = 0;

  for (let i = 0; i < centerline.length; i++) {
    const targetDist = dists[i] + textWidth;
    if (targetDist > totalLen) break;

    // Advance j to the end of the text-width window
    let j = i;
    while (j < centerline.length - 1 && dists[j] < targetDist) j++;

    // ── Width score: minimum edge-distance inside the window ──
    let minWidth = Infinity;
    for (let k = i; k <= j && k < centerline.length; k++) {
      if (edgeDists[k] < minWidth) minWidth = edgeDists[k];
    }
    const minRequired = fontSize ? fontSize * 0.4 : 0;
    if (minWidth < minRequired) continue;

    // ── Curvature penalty ──
    let totalCurvature = 0;
    for (let k = i + 1; k < j && k < centerline.length - 1; k++) {
      const dx1 = centerline[k][0] - centerline[k - 1][0];
      const dy1 = centerline[k][1] - centerline[k - 1][1];
      const dx2 = centerline[k + 1][0] - centerline[k][0];
      const dy2 = centerline[k + 1][1] - centerline[k][1];
      let da = Math.atan2(dy2, dx2) - Math.atan2(dy1, dx1);
      while (da > Math.PI) da -= 2 * Math.PI;
      while (da < -Math.PI) da += 2 * Math.PI;
      totalCurvature += Math.abs(da);
    }
    const curvatureMul = 1 / (1 + totalCurvature * 2);

    // ── Centrality bonus (prefer segments near the middle of the river) ──
    const segCenter = (dists[i] + dists[j]) / 2;
    const centralityMul = 1 - Math.abs(segCenter / totalLen - 0.5) * 0.4;

    const score = minWidth * curvatureMul * centralityMul;
    if (score > bestScore) {
      bestScore = score;
      bestStart = i;
      bestEnd = j;
    }
  }

  if (bestScore <= 0) return null;

  const pathSegment = centerline.slice(bestStart, bestEnd + 1);
  if (pathSegment.length < 2) return null;

  const midIdx = Math.floor(pathSegment.length / 2);
  const midpoint = pathSegment[midIdx];

  // Average direction angle across the segment
  let totalAngle = 0;
  for (let i = 0; i < pathSegment.length - 1; i++) {
    totalAngle += Math.atan2(
      pathSegment[i + 1][1] - pathSegment[i][1],
      pathSegment[i + 1][0] - pathSegment[i][0],
    );
  }
  const angle = (totalAngle / (pathSegment.length - 1)) * (180 / Math.PI);

  return {
    path: pathSegment,
    startIdx: bestStart,
    angle,
    midpoint,
    score: bestScore,
    minWidth: edgeDists
      .slice(bestStart, bestEnd + 1)
      .reduce((a, b) => Math.min(a, b), Infinity),
  };
}

// ───────────────────────────────────────────────────────────────────────────
// Smoothing
// ───────────────────────────────────────────────────────────────────────────

/**
 * Chaikin's corner-cutting algorithm.  Preserves shape much better than a
 * simple moving-average because it does not shift the curve toward its
 * centroid.
 *
 * @param {number[][]} points
 * @param {number} iterations - Number of subdivision passes (2-3 is typical)
 * @returns {number[][]}
 */
function chaikinSmooth(points, iterations = 2) {
  if (points.length <= 2) return points;

  let current = points;
  for (let iter = 0; iter < iterations; iter++) {
    const next = [current[0]]; // keep first endpoint
    for (let i = 0; i < current.length - 1; i++) {
      const [x1, y1] = current[i];
      const [x2, y2] = current[i + 1];
      next.push([x1 * 0.75 + x2 * 0.25, y1 * 0.75 + y2 * 0.25]);
      next.push([x1 * 0.25 + x2 * 0.75, y1 * 0.25 + y2 * 0.75]);
    }
    next.push(current[current.length - 1]); // keep last endpoint
    current = next;
  }
  return current;
}

// ───────────────────────────────────────────────────────────────────────────
// PCA fallback centerline
// ───────────────────────────────────────────────────────────────────────────

/**
 * PCA-aligned cross-section sweep.  Much better than the old axis-aligned
 * approach because the sweep direction matches the polygon's principal axis
 * rather than being hard-coded to horizontal / vertical.
 */
function fallbackCenterline(ring, numSamples) {
  const angle = pcaAngle(ring);
  const cosA = Math.cos(angle);
  const sinA = Math.sin(angle);

  // Rotate ring so the primary axis aligns with X
  const rotated = ring.map(([x, y]) => [
    x * cosA + y * sinA,
    -x * sinA + y * cosA,
  ]);
  const rbox = boundingBox(rotated);

  const step = (rbox.maxX - rbox.minX) / (numSamples + 1);
  const rawPoints = [];

  for (let i = 1; i <= numSamples; i++) {
    const rx = rbox.minX + i * step;
    const mid = crossSectionMidInRotated(
      rotated, ring, rx, rbox.minY, rbox.maxY, cosA, sinA,
    );
    if (mid) rawPoints.push(mid);
  }

  if (rawPoints.length < 2) return rawPoints;
  return chaikinSmooth(rawPoints, 2);
}

/** Principal-component angle of the polygon boundary. */
function pcaAngle(ring) {
  const n = ring.length;
  let cx = 0, cy = 0;
  for (const [x, y] of ring) { cx += x; cy += y; }
  cx /= n;
  cy /= n;

  let cxx = 0, cxy = 0, cyy = 0;
  for (const [x, y] of ring) {
    const dx = x - cx, dy = y - cy;
    cxx += dx * dx;
    cxy += dx * dy;
    cyy += dy * dy;
  }
  return 0.5 * Math.atan2(2 * cxy, cxx - cyy);
}

/**
 * In the PCA-rotated space, find the midpoint of the widest inside segment
 * at a given X value, then transform back to original coordinates.
 */
function crossSectionMidInRotated(
  rotatedRing, originalRing, fixedX, minY, maxY, cosA, sinA,
) {
  const resolution = 150;
  const step = (maxY - minY) / resolution;
  const segments = [];
  let segStart = null;

  for (let i = 0; i <= resolution; i++) {
    const ry = minY + i * step;
    // Back to original coords
    const ox = fixedX * cosA - ry * sinA;
    const oy = fixedX * sinA + ry * cosA;
    if (pointInPolygon(ox, oy, originalRing)) {
      if (segStart === null) segStart = ry;
    } else {
      if (segStart !== null) {
        segments.push({ start: segStart, end: minY + (i - 1) * step });
        segStart = null;
      }
    }
  }
  if (segStart !== null) segments.push({ start: segStart, end: maxY });
  if (segments.length === 0) return null;

  // Pick widest segment
  let widest = segments[0];
  for (const s of segments) {
    if (s.end - s.start > widest.end - widest.start) widest = s;
  }

  const midRy = (widest.start + widest.end) / 2;
  return [fixedX * cosA - midRy * sinA, fixedX * sinA + midRy * cosA];
}

// ───────────────────────────────────────────────────────────────────────────
// Shared utilities (kept for backward-compatibility of exports)
// ───────────────────────────────────────────────────────────────────────────

/**
 * Cumulative arc-length distances along a polyline.
 * @param {number[][]} points
 * @returns {number[]}
 */
export function cumulativeDistances(points) {
  const dists = [0];
  for (let i = 1; i < points.length; i++) {
    const dx = points[i][0] - points[i - 1][0];
    const dy = points[i][1] - points[i - 1][1];
    dists.push(dists[i - 1] + Math.sqrt(dx * dx + dy * dy));
  }
  return dists;
}

/**
 * Convert a polyline to a linear SVG path `d` attribute.
 * @param {number[][]} points
 * @returns {string}
 */
export function polylineToSvgPath(points) {
  if (points.length === 0) return '';
  let d = `M ${points[0][0]} ${points[0][1]}`;
  for (let i = 1; i < points.length; i++) {
    d += ` L ${points[i][0]} ${points[i][1]}`;
  }
  return d;
}

/**
 * Convert a polyline to a smooth cubic-Bézier SVG path using Catmull-Rom →
 * Bézier conversion.
 * @param {number[][]} points
 * @returns {string}
 */
export function polylineToSmoothPath(points) {
  if (points.length === 0) return '';
  if (points.length === 1) return `M ${points[0][0]} ${points[0][1]}`;
  if (points.length === 2) {
    return `M ${points[0][0]} ${points[0][1]} L ${points[1][0]} ${points[1][1]}`;
  }

  let d = `M ${points[0][0]} ${points[0][1]}`;
  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[Math.max(0, i - 1)];
    const p1 = points[i];
    const p2 = points[i + 1];
    const p3 = points[Math.min(points.length - 1, i + 2)];
    const t = 6; // tension
    const cp1x = p1[0] + (p2[0] - p0[0]) / t;
    const cp1y = p1[1] + (p2[1] - p0[1]) / t;
    const cp2x = p2[0] - (p3[0] - p1[0]) / t;
    const cp2y = p2[1] - (p3[1] - p1[1]) / t;
    d += ` C ${cp1x} ${cp1y}, ${cp2x} ${cp2y}, ${p2[0]} ${p2[1]}`;
  }
  return d;
}
