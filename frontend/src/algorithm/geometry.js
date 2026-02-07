/**
 * Geometric utility functions for polygon operations.
 */

// ───────────────────────────────────────────────────────────────────────────
// Area & centroid
// ───────────────────────────────────────────────────────────────────────────

/**
 * Signed area of a polygon (Shoelace formula).
 * Positive = counter-clockwise, Negative = clockwise.
 * @param {number[][]} ring
 * @returns {number}
 */
export function polygonArea(ring) {
  let area = 0;
  const n = ring.length;
  for (let i = 0, j = n - 1; i < n; j = i++) {
    area += (ring[j][0] - ring[i][0]) * (ring[j][1] + ring[i][1]);
  }
  return area / 2;
}

/**
 * Centroid of a polygon.
 * @param {number[][]} ring
 * @returns {[number, number]}
 */
export function centroid(ring) {
  let cx = 0, cy = 0, signedArea = 0;
  const n = ring.length;
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    const cross = ring[i][0] * ring[j][1] - ring[j][0] * ring[i][1];
    signedArea += cross;
    cx += (ring[i][0] + ring[j][0]) * cross;
    cy += (ring[i][1] + ring[j][1]) * cross;
  }
  signedArea *= 3;
  if (Math.abs(signedArea) < 1e-10) {
    const avgX = ring.reduce((s, p) => s + p[0], 0) / n;
    const avgY = ring.reduce((s, p) => s + p[1], 0) / n;
    return [avgX, avgY];
  }
  return [cx / signedArea, cy / signedArea];
}

// ───────────────────────────────────────────────────────────────────────────
// Point-in-polygon & distance
// ───────────────────────────────────────────────────────────────────────────

/**
 * Ray-casting point-in-polygon test.
 * @param {number} px
 * @param {number} py
 * @param {number[][]} ring
 * @returns {boolean}
 */
export function pointInPolygon(px, py, ring) {
  let inside = false;
  const n = ring.length;
  for (let i = 0, j = n - 1; i < n; j = i++) {
    const xi = ring[i][0], yi = ring[i][1];
    const xj = ring[j][0], yj = ring[j][1];
    if (((yi > py) !== (yj > py)) &&
        (px < (xj - xi) * (py - yi) / (yj - yi) + xi)) {
      inside = !inside;
    }
  }
  return inside;
}

/**
 * Signed distance from a point to the nearest polygon edge.
 * Positive = inside, Negative = outside.
 * @param {number} px
 * @param {number} py
 * @param {number[][]} ring
 * @returns {number}
 */
export function pointToPolygonDist(px, py, ring) {
  const inside = pointInPolygon(px, py, ring);
  let minDist = Infinity;
  const n = ring.length;
  for (let i = 0, j = n - 1; i < n; j = i++) {
    const dist = pointToSegmentDist(px, py, ring[i], ring[j]);
    if (dist < minDist) minDist = dist;
  }
  return inside ? minDist : -minDist;
}

/**
 * Distance from a point to a line segment.
 * @param {number} px
 * @param {number} py
 * @param {number[]} a - Segment start [x, y]
 * @param {number[]} b - Segment end [x, y]
 * @returns {number}
 */
export function pointToSegmentDist(px, py, a, b) {
  let dx = b[0] - a[0];
  let dy = b[1] - a[1];
  if (dx !== 0 || dy !== 0) {
    const t = ((px - a[0]) * dx + (py - a[1]) * dy) / (dx * dx + dy * dy);
    if (t > 1) {
      dx = px - b[0]; dy = py - b[1];
      return Math.sqrt(dx * dx + dy * dy);
    } else if (t > 0) {
      dx = px - (a[0] + t * (b[0] - a[0]));
      dy = py - (a[1] + t * (b[1] - a[1]));
      return Math.sqrt(dx * dx + dy * dy);
    }
  }
  dx = px - a[0]; dy = py - a[1];
  return Math.sqrt(dx * dx + dy * dy);
}

// ───────────────────────────────────────────────────────────────────────────
// Bounding box
// ───────────────────────────────────────────────────────────────────────────

/**
 * Axis-aligned bounding box of a polygon ring.
 * @param {number[][]} ring
 * @returns {{ minX, minY, maxX, maxY }}
 */
export function boundingBox(ring) {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const [x, y] of ring) {
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
  }
  return { minX, minY, maxX, maxY };
}

// ───────────────────────────────────────────────────────────────────────────
// Rotated rectangle containment (IMPROVED – dense perimeter sampling)
// ───────────────────────────────────────────────────────────────────────────

/**
 * Check if a rotated rectangle is fully inside a polygon.
 *
 * Samples points along the full perimeter of the rectangle (not just corners
 * and edge-midpoints) to catch cases where the polygon boundary passes
 * between sparse sample points.
 *
 * @param {number} cx - Center x
 * @param {number} cy - Center y
 * @param {number} width
 * @param {number} height
 * @param {number} angleDeg - Rotation (degrees)
 * @param {number[][]} ring - Polygon ring
 * @param {number} [padding=0]
 * @returns {boolean}
 */
export function rotatedRectInPolygon(cx, cy, width, height, angleDeg, ring, padding = 0) {
  const hw = width / 2 + padding;
  const hh = height / 2 + padding;
  const rad = angleDeg * Math.PI / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);

  // Determine how many samples we need per edge to keep gaps ≤ stepSize
  const stepSize = Math.min(hw, hh) / 2;
  const nX = Math.max(2, Math.ceil(2 * hw / stepSize) + 1);
  const nY = Math.max(2, Math.ceil(2 * hh / stepSize) + 1);

  // Top & bottom edges
  for (let i = 0; i <= nX; i++) {
    const lx = -hw + (2 * hw) * (i / nX);
    if (!insideAfterRotate(lx, -hh, cx, cy, cos, sin, ring)) return false;
    if (!insideAfterRotate(lx,  hh, cx, cy, cos, sin, ring)) return false;
  }

  // Left & right edges (skip corners already tested above)
  for (let i = 1; i < nY; i++) {
    const ly = -hh + (2 * hh) * (i / nY);
    if (!insideAfterRotate(-hw, ly, cx, cy, cos, sin, ring)) return false;
    if (!insideAfterRotate( hw, ly, cx, cy, cos, sin, ring)) return false;
  }

  return true;
}

/** Rotate a local-space point and test inclusion. */
function insideAfterRotate(lx, ly, cx, cy, cos, sin, ring) {
  return pointInPolygon(
    cx + lx * cos - ly * sin,
    cy + lx * sin + ly * cos,
    ring,
  );
}

// ───────────────────────────────────────────────────────────────────────────
// Per-character bounding-box containment (NEW)
// ───────────────────────────────────────────────────────────────────────────

/**
 * Verify that every per-character bounding box lies inside the polygon with
 * the given padding.
 *
 * @param {{ cx, cy, width, height, angle }[]} charBoxes - One box per char
 *   (angle in degrees)
 * @param {number[][]} ring
 * @param {number} [padding=0]
 * @returns {boolean}
 */
export function perCharBBoxInPolygon(charBoxes, ring, padding = 0) {
  for (const box of charBoxes) {
    if (!rotatedRectInPolygon(box.cx, box.cy, box.width, box.height, box.angle, ring, padding)) {
      return false;
    }
  }
  return true;
}

// ───────────────────────────────────────────────────────────────────────────
// Curve normal & cross-section width (NEW)
// ───────────────────────────────────────────────────────────────────────────

/**
 * Unit normal vector to a polyline at the given index (perpendicular to the
 * local tangent, pointing "left" of the travel direction).
 *
 * @param {number[][]} points - Polyline
 * @param {number} index
 * @returns {[number, number]}
 */
export function normalToCurve(points, index) {
  let dx, dy;
  if (index <= 0) {
    dx = points[1][0] - points[0][0];
    dy = points[1][1] - points[0][1];
  } else if (index >= points.length - 1) {
    const n = points.length;
    dx = points[n - 1][0] - points[n - 2][0];
    dy = points[n - 1][1] - points[n - 2][1];
  } else {
    dx = points[index + 1][0] - points[index - 1][0];
    dy = points[index + 1][1] - points[index - 1][1];
  }
  const len = Math.sqrt(dx * dx + dy * dy);
  if (len < 1e-10) return [0, 1];
  return [-dy / len, dx / len];
}

/**
 * Width of the polygon measured in the direction of a given unit normal
 * passing through (px, py).  Casts rays in both directions and sums the
 * distances to the polygon boundary.
 *
 * @param {number} px
 * @param {number} py
 * @param {number} nx - Normal x (unit)
 * @param {number} ny - Normal y (unit)
 * @param {number[][]} ring
 * @returns {number} Total cross-section width (0 if either ray misses)
 */
export function crossSectionWidth(px, py, nx, ny, ring) {
  const d1 = rayPolygonDist(px, py, nx, ny, ring);
  const d2 = rayPolygonDist(px, py, -nx, -ny, ring);
  if (d1 === null || d2 === null) return 0;
  return d1 + d2;
}

/**
 * Distance along a ray (origin px,py  direction dx,dy) to the nearest
 * intersection with any edge of the polygon.  Returns null if no hit.
 */
function rayPolygonDist(px, py, dx, dy, ring) {
  let minT = Infinity;
  const n = ring.length;
  for (let i = 0, j = n - 1; i < n; j = i++) {
    const t = raySegIntersect(px, py, dx, dy, ring[i], ring[j]);
    if (t !== null && t > 1e-6 && t < minT) minT = t;
  }
  return minT === Infinity ? null : minT;
}

/**
 * Ray–segment intersection.
 * Ray : P = O + t·D   (t ≥ 0)
 * Seg : Q = A + s·(B-A)  (0 ≤ s ≤ 1)
 * Returns t if hit, else null.
 */
function raySegIntersect(ox, oy, dx, dy, a, b) {
  const ex = b[0] - a[0];
  const ey = b[1] - a[1];
  const denom = dx * ey - dy * ex;
  if (Math.abs(denom) < 1e-12) return null;
  const t = ((a[0] - ox) * ey - (a[1] - oy) * ex) / denom;
  const s = ((a[0] - ox) * dy - (a[1] - oy) * dx) / denom;
  if (t > 1e-6 && s >= 0 && s <= 1) return t;
  return null;
}

// ───────────────────────────────────────────────────────────────────────────
// Local flow angle (kept for backward compat)
// ───────────────────────────────────────────────────────────────────────────

/**
 * Local flow direction of the polygon at a point, computed by averaging
 * nearby edge directions using the double-angle trick to avoid cancellation
 * from opposite polygon sides.
 *
 * @param {number} px
 * @param {number} py
 * @param {number[][]} ring
 * @param {number} searchRadius
 * @returns {number} Angle in degrees
 */
export function localFlowAngle(px, py, ring, searchRadius) {
  const n = ring.length;
  let sumDx = 0, sumDy = 0, count = 0;

  for (let i = 0, j = n - 1; i < n; j = i++) {
    const mx = (ring[i][0] + ring[j][0]) / 2;
    const my = (ring[i][1] + ring[j][1]) / 2;
    const dist = Math.sqrt((mx - px) ** 2 + (my - py) ** 2);
    if (dist < searchRadius) {
      let edgeDx = ring[i][0] - ring[j][0];
      let edgeDy = ring[i][1] - ring[j][1];
      const edgeLen = Math.sqrt(edgeDx * edgeDx + edgeDy * edgeDy);
      if (edgeLen < 1e-10) continue;
      edgeDx /= edgeLen;
      edgeDy /= edgeLen;
      const weight = edgeLen / (dist + 1);
      const angle = Math.atan2(edgeDy, edgeDx);
      sumDx += weight * Math.cos(2 * angle);
      sumDy += weight * Math.sin(2 * angle);
      count++;
    }
  }

  if (count === 0) {
    const bb = boundingBox(ring);
    return (bb.maxX - bb.minX) >= (bb.maxY - bb.minY) ? 0 : 90;
  }
  return (Math.atan2(sumDy, sumDx) / 2) * (180 / Math.PI);
}
