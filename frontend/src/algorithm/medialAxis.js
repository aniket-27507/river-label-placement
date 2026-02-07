/**
 * Medial Axis extraction via Voronoi diagram of boundary samples.
 *
 * Steps:
 * 1. Densify polygon boundary to uniform sample spacing
 * 2. Compute Delaunay triangulation of boundary points (Bowyer-Watson)
 * 3. Extract Voronoi edges (circumcenter connections of adjacent triangles)
 * 4. Filter to edges fully inside the polygon
 * 5. Build graph, prune short dead-end branches
 * 6. Extract longest path as the primary centerline / medial axis
 */

import { pointInPolygon, boundingBox } from './geometry';

// ---------------------------------------------------------------------------
// Boundary densification
// ---------------------------------------------------------------------------

/**
 * Resample a polygon ring so consecutive points are at most `maxSpacing` apart.
 * @param {number[][]} ring - Polygon ring [[x,y], ...]
 * @param {number} maxSpacing - Maximum gap between consecutive samples
 * @returns {number[][]} Densified boundary points
 */
export function densifyBoundary(ring, maxSpacing) {
  const result = [];
  const n = ring.length;
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    const dx = ring[j][0] - ring[i][0];
    const dy = ring[j][1] - ring[i][1];
    const len = Math.sqrt(dx * dx + dy * dy);
    if (len < 1e-10) continue;
    const numSeg = Math.max(1, Math.ceil(len / maxSpacing));
    for (let k = 0; k < numSeg; k++) {
      const t = k / numSeg;
      result.push([ring[i][0] + t * dx, ring[i][1] + t * dy]);
    }
  }
  return result;
}

// ---------------------------------------------------------------------------
// Circumcenter helpers
// ---------------------------------------------------------------------------

/**
 * Circumcenter of triangle (ax,ay)-(bx,by)-(cx,cy).
 * Returns null for degenerate (collinear) triangles.
 */
function circumcenter(ax, ay, bx, by, cx, cy) {
  const D = 2 * (ax * (by - cy) + bx * (cy - ay) + cx * (ay - by));
  if (Math.abs(D) < 1e-10) return null;
  const a2 = ax * ax + ay * ay;
  const b2 = bx * bx + by * by;
  const c2 = cx * cx + cy * cy;
  const ux = (a2 * (by - cy) + b2 * (cy - ay) + c2 * (ay - by)) / D;
  const uy = (a2 * (cx - bx) + b2 * (ax - cx) + c2 * (bx - ax)) / D;
  return [ux, uy];
}

/**
 * Test whether point (px,py) lies strictly inside the circumcircle of the
 * triangle defined by the three given vertices.  Orientation-independent
 * because we compare Euclidean distances to the circumcenter.
 */
function inCircumcircle(px, py, ax, ay, bx, by, cx, cy) {
  const cc = circumcenter(ax, ay, bx, by, cx, cy);
  if (!cc) return false;
  const r2 = (ax - cc[0]) ** 2 + (ay - cc[1]) ** 2;
  const d2 = (px - cc[0]) ** 2 + (py - cc[1]) ** 2;
  return d2 < r2;
}

// ---------------------------------------------------------------------------
// Bowyer-Watson Delaunay triangulation
// ---------------------------------------------------------------------------

/**
 * Compute the Delaunay triangulation of `points` using the incremental
 * Bowyer-Watson algorithm.
 * @param {number[][]} points - Array of [x, y]
 * @returns {number[][]} Array of triangles, each [i, j, k] indexing into `points`
 */
function bowyerWatson(points) {
  const n = points.length;
  if (n < 3) return [];

  // Bounding box
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const [x, y] of points) {
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
  }
  const dx = (maxX - minX) || 1;
  const dy = (maxY - minY) || 1;
  const dmax = Math.max(dx, dy);
  const midX = (minX + maxX) / 2;
  const midY = (minY + maxY) / 2;

  // Super-triangle vertices (indices n, n+1, n+2)
  const allPts = [
    ...points,
    [midX - 20 * dmax, midY - dmax],
    [midX, midY + 20 * dmax],
    [midX + 20 * dmax, midY - dmax],
  ];

  let triangles = [[n, n + 1, n + 2]];

  for (let i = 0; i < n; i++) {
    const [px, py] = allPts[i];

    // 1. Find all "bad" triangles whose circumcircle contains the new point
    const bad = [];
    for (let t = 0; t < triangles.length; t++) {
      const [a, b, c] = triangles[t];
      if (
        inCircumcircle(
          px, py,
          allPts[a][0], allPts[a][1],
          allPts[b][0], allPts[b][1],
          allPts[c][0], allPts[c][1],
        )
      ) {
        bad.push(t);
      }
    }

    // 2. Collect boundary edges of the polygonal hole left by removing bad tris
    const edgeCount = new Map();
    const allEdges = [];
    for (const t of bad) {
      const [a, b, c] = triangles[t];
      const edges = [[a, b], [b, c], [c, a]];
      for (const [ea, eb] of edges) {
        const key = `${Math.min(ea, eb)},${Math.max(ea, eb)}`;
        edgeCount.set(key, (edgeCount.get(key) || 0) + 1);
        allEdges.push([ea, eb, key]);
      }
    }
    const boundary = allEdges.filter(([,, key]) => edgeCount.get(key) === 1);

    // 3. Remove bad triangles
    const badSet = new Set(bad);
    triangles = triangles.filter((_, idx) => !badSet.has(idx));

    // 4. Re-triangulate the hole with the new point
    for (const [ea, eb] of boundary) {
      triangles.push([i, ea, eb]);
    }
  }

  // Remove any triangle referencing the super-triangle
  return triangles.filter(([a, b, c]) => a < n && b < n && c < n);
}

// ---------------------------------------------------------------------------
// Medial-axis graph construction & extraction
// ---------------------------------------------------------------------------

/**
 * Compute the perimeter of a polygon ring.
 */
function computePerimeter(ring) {
  let perim = 0;
  const n = ring.length;
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    const dx = ring[j][0] - ring[i][0];
    const dy = ring[j][1] - ring[i][1];
    perim += Math.sqrt(dx * dx + dy * dy);
  }
  return perim;
}

/**
 * Extract the medial axis of a polygon as an ordered point array.
 *
 * @param {number[][]} ring - Polygon ring [[x,y], ...]
 * @param {object} [options]
 * @param {number} [options.maxPoints=800] - Cap on densified boundary samples
 * @param {number} [options.minBranchLength=10] - Prune dead-end branches shorter than this
 * @returns {number[][]} Ordered centerline points [[x,y], ...]
 */
export function extractMedialAxis(ring, options = {}) {
  const { maxPoints = 800, minBranchLength = 10 } = options;

  const perimeter = computePerimeter(ring);
  if (perimeter < 1e-6) return [];

  // Adaptive spacing so we stay under maxPoints
  const spacing = Math.max(2, perimeter / maxPoints);

  // 1. Densify boundary
  let boundary = densifyBoundary(ring, spacing);
  if (boundary.length < 3) return [];

  // Add tiny jitter to avoid co-circular degeneracies in Delaunay
  const jitter = spacing * 1e-5;
  boundary = boundary.map(([x, y]) => [
    x + (Math.random() - 0.5) * jitter,
    y + (Math.random() - 0.5) * jitter,
  ]);

  // 2. Delaunay triangulation
  const triangles = bowyerWatson(boundary);
  if (triangles.length === 0) return [];

  // 3. Circumcenters of every triangle
  const ccs = triangles.map(([a, b, c]) =>
    circumcenter(
      boundary[a][0], boundary[a][1],
      boundary[b][0], boundary[b][1],
      boundary[c][0], boundary[c][1],
    ),
  );

  // 4. Build Voronoi adjacency graph  (nodes = triangle indices whose
  //    circumcenter is inside the polygon; edges = pairs of adjacent tris)
  const edgeToTris = new Map();
  for (let t = 0; t < triangles.length; t++) {
    const [a, b, c] = triangles[t];
    const edges = [
      `${Math.min(a, b)},${Math.max(a, b)}`,
      `${Math.min(b, c)},${Math.max(b, c)}`,
      `${Math.min(a, c)},${Math.max(a, c)}`,
    ];
    for (const key of edges) {
      if (!edgeToTris.has(key)) edgeToTris.set(key, []);
      edgeToTris.get(key).push(t);
    }
  }

  const adj = new Map(); // triangle-index -> Set<triangle-index>

  for (const tris of edgeToTris.values()) {
    if (tris.length !== 2) continue;
    const [t1, t2] = tris;
    const cc1 = ccs[t1];
    const cc2 = ccs[t2];
    if (!cc1 || !cc2) continue;
    if (!pointInPolygon(cc1[0], cc1[1], ring)) continue;
    if (!pointInPolygon(cc2[0], cc2[1], ring)) continue;
    // Also check the midpoint to avoid edges that cross outside
    const mx = (cc1[0] + cc2[0]) / 2;
    const my = (cc1[1] + cc2[1]) / 2;
    if (!pointInPolygon(mx, my, ring)) continue;

    if (!adj.has(t1)) adj.set(t1, new Set());
    if (!adj.has(t2)) adj.set(t2, new Set());
    adj.get(t1).add(t2);
    adj.get(t2).add(t1);
  }

  if (adj.size === 0) return [];

  // 5. Prune short dead-end branches
  pruneShortBranches(adj, ccs, minBranchLength);
  if (adj.size === 0) return [];

  // 6. Longest path = primary centerline
  const pathIndices = longestPath(adj, ccs);
  return pathIndices.map((idx) => ccs[idx]).filter(Boolean);
}

// ---------------------------------------------------------------------------
// Graph helpers
// ---------------------------------------------------------------------------

function edgeLen(p1, p2) {
  if (!p1 || !p2) return 0;
  return Math.sqrt((p2[0] - p1[0]) ** 2 + (p2[1] - p1[1]) ** 2);
}

/**
 * Iteratively remove leaf nodes whose branch length < minLength.
 */
function pruneShortBranches(adj, points, minLength) {
  let changed = true;
  while (changed) {
    changed = false;
    for (const [node, neighbors] of adj) {
      if (neighbors.size !== 1) continue; // only prune leaves

      // Walk from leaf toward the first junction
      let branchLen = 0;
      let cur = node;
      let prev = -1;

      // eslint-disable-next-line no-constant-condition
      while (true) {
        const curNeighbors = adj.get(cur);
        if (!curNeighbors) break;
        const next = [...curNeighbors].find((n) => n !== prev);
        if (next === undefined) break;
        branchLen += edgeLen(points[cur], points[next]);
        if (curNeighbors.size > 2 || (cur !== node && curNeighbors.size >= 2)) break;
        prev = cur;
        cur = next;
      }

      if (branchLen < minLength) {
        const neighbor = [...neighbors][0];
        if (adj.has(neighbor)) adj.get(neighbor).delete(node);
        adj.delete(node);
        changed = true;
        break; // restart iteration after mutation
      }
    }
  }

  // Clean up isolated nodes
  for (const [node, neighbors] of adj) {
    if (neighbors.size === 0) adj.delete(node);
  }
}

/**
 * Find the longest path in the graph (approximated as a tree after pruning).
 * Uses two BFS passes: first to find a diameter endpoint, then to trace the
 * full path.
 */
function longestPath(adj, points) {
  if (adj.size === 0) return [];

  const start = adj.keys().next().value;

  // 1st BFS – find the farthest node from an arbitrary start
  const far1 = bfsFarthest(start, adj, points);

  // 2nd BFS – find the farthest node from far1 (= other endpoint of diameter)
  const far2 = bfsFarthest(far1, adj, points);

  // Reconstruct the path
  return bfsPathBetween(far1, far2, adj);
}

function bfsFarthest(start, adj, points) {
  const visited = new Set([start]);
  const queue = [[start, 0]]; // [node, cumulativeDist]
  let best = start;
  let bestDist = 0;

  while (queue.length > 0) {
    const [node, dist] = queue.shift();
    if (dist > bestDist) {
      bestDist = dist;
      best = node;
    }
    const neighbors = adj.get(node);
    if (!neighbors) continue;
    for (const nb of neighbors) {
      if (visited.has(nb)) continue;
      visited.add(nb);
      queue.push([nb, dist + edgeLen(points[node], points[nb])]);
    }
  }
  return best;
}

function bfsPathBetween(start, end, adj) {
  const visited = new Set([start]);
  const parent = new Map();
  const queue = [start];

  while (queue.length > 0) {
    const node = queue.shift();
    if (node === end) break;
    const neighbors = adj.get(node);
    if (!neighbors) continue;
    for (const nb of neighbors) {
      if (visited.has(nb)) continue;
      visited.add(nb);
      parent.set(nb, node);
      queue.push(nb);
    }
  }

  const path = [];
  let cur = end;
  while (cur !== undefined && cur !== start) {
    path.unshift(cur);
    cur = parent.get(cur);
  }
  if (cur === start) path.unshift(start);
  return path;
}
