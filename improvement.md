# River Label Placement -- Improvement Plan & Implementation Notes

## Problem Statement

Given a river geometry (WKT POLYGON) and a text label with a specific font size, place the river name **inside** the river polygon in a cartographically appealing way.

### Requirements

1. Text must be **completely inside** the river boundary with proper padding (no touching edges)
2. Position text for **optimal readability** -- centered in the widest/most visible part of the river
3. Only if no space inside: text may be placed **outside** the geometry
4. **Text rotation** to align with river flow direction
5. **Curve-following** along river centerline

---

## Analysis of Previous Implementation

The original codebase in `frontend/src/algorithm/` used a multi-strategy approach:

| Module          | Role                                          |
| --------------- | --------------------------------------------- |
| `polylabel.js`  | Pole of inaccessibility (visual center)       |
| `centerline.js` | Axis-aligned cross-section sweep              |
| `labelPlacer.js`| Cascade of fallbacks (pole -> curve -> grid)  |
| `geometry.js`   | Utilities including `rotatedRectInPolygon`    |
| `textMetrics.js`| Text width/height estimation                  |

### Key Weaknesses Identified

1. **Centerline was axis-aligned** (`centerline.js:30-46`): only swept horizontally or vertically based on bounding-box aspect ratio. Failed completely for diagonal or curved rivers.
2. **Low-resolution cross-sections** (fixed 100-point scan): missed narrow features.
3. **Simple moving-average smoothing**: over-smoothed sharp bends, under-smoothed noise.
4. **Sliding-window label-segment scoring**: only considered minimum edge distance; ignored curvature, width variation, or readability.
5. **Coarse rectangle-in-polygon check**: validated only 8 points (4 corners + 4 edge midpoints).
6. **No per-character collision detection**: text treated as a single bounding box.
7. **No padding enforcement on curved text**: curve mode only checked `score > textBBox.height * 0.6` -- a weak proxy for proper padding.

**The centroid was NOT the primary placement method** (it was only an initial guess inside `polylabel.js`), but the overall approach still had fundamental limitations.

---

## Improved Approach: Voronoi Medial Axis + Per-Character Placement

### Architecture

```
WKT Polygon Input
       |
       v
Polygon Preprocessing (densify boundary)
       |
       v
Voronoi Medial Axis (Bowyer-Watson Delaunay -> circumcenter graph)
       |
       v
Weighted Centerline Selection (width x curvature x centrality scoring)
       |
       v
Per-Character Curve Placement (charBBoxesOnCurve)
       |
       v
 All chars inside with padding?
   |            |
  YES          NO
   |            |
   v            v
Render      Straight Text Fallback / Adaptive Sizing / Outside
curved         |
textPath       v
            Render straight text or place outside
```

---

## File Changes

### 1. NEW: `frontend/src/algorithm/medialAxis.js`

Replaced the axis-aligned cross-section approach with a **Voronoi-based medial axis transform**:

- **`densifyBoundary(ring, maxSpacing)`** -- resample polygon edges to uniform spacing with tiny jitter to avoid co-circular degeneracies
- **`bowyerWatson(points)`** -- incremental Delaunay triangulation (Bowyer-Watson algorithm)
- **`extractMedialAxis(ring, options)`** -- main function:
  1. Densify boundary (adaptive spacing capped at 800 points)
  2. Compute Delaunay triangulation of boundary samples
  3. Extract circumcenters of each triangle
  4. Build Voronoi graph: connect circumcenters of adjacent triangles, filter to edges fully inside the polygon
  5. Prune short dead-end branches (configurable `minBranchLength`)
  6. Find the longest path through the graph (two-pass BFS diameter) as the primary centerline

### 2. REWRITE: `frontend/src/algorithm/centerline.js`

- **`extractCenterline(ring)`** -- calls `extractMedialAxis` first; falls back to PCA-aligned cross-section sweep (instead of the old axis-aligned sweep)
- **`chaikinSmooth(points, iterations)`** -- Chaikin's corner-cutting algorithm replaces moving-average; preserves shape much better
- **`findBestLabelSegment(centerline, textWidth, ring, fontSize)`** -- multi-criteria scoring:
  - **Width score**: minimum distance-to-edge along the segment
  - **Curvature penalty**: `1 / (1 + totalCurvature * 2)` -- penalizes hard-to-read bends
  - **Centrality bonus**: prefers segments near the middle of the river
- **`computeLocalWidth(centerlinePoints, index, ring)`** -- perpendicular polygon width at a centerline point using ray-casting through the normal

Fallback centerline uses **PCA** to find the polygon's principal axis and sweeps perpendicular to it (handles diagonal rivers that the old approach missed entirely).

### 3. UPDATE: `frontend/src/algorithm/textMetrics.js`

New functions added (all existing exports preserved):

- **`measureCharWidths(label, fontSize)`** -- per-character width measurement via canvas (with ratio-table fallback)
- **`charBBoxesOnCurve(label, fontSize, curvePoints, startOffset, centered)`** -- computes the rotated bounding box of each character as placed along a polyline curve; supports auto-centering

### 4. UPDATE: `frontend/src/algorithm/geometry.js`

- **`rotatedRectInPolygon()`** -- **IMPROVED**: now samples along the full rectangle perimeter (gap <= `min(halfWidth, halfHeight) / 2`) instead of only 8 points
- **`perCharBBoxInPolygon(charBoxes, ring, padding)`** -- NEW: checks every per-character bounding box against the polygon
- **`normalToCurve(points, index)`** -- NEW: unit normal vector perpendicular to the local tangent of a polyline
- **`crossSectionWidth(px, py, nx, ny, ring)`** -- NEW: ray-casts in both normal directions to measure the polygon width
- Internal helpers: `rayPolygonDist`, `raySegIntersect`

### 5. REWRITE: `frontend/src/algorithm/labelPlacer.js`

New six-strategy pipeline (ordered by preference):

| # | Strategy | Description |
|---|----------|-------------|
| 1 | Curve-following | Best segment along medial-axis centerline with per-character collision test (full padding, then tight padding) |
| 2 | Straight at widest centerline point | Uses tangent angle from centerline; dense rectangle check |
| 3 | Straight at pole-of-inaccessibility | Flow-aligned rotation; tries alternate angles |
| 4 | Adaptive font sizing | 5% steps from 95% to 50%; tries both curve and straight at each step |
| 5 | Outside placement | Offset along centerline normal at the widest point |
| 6 | Ultimate fallback | Place at pole regardless of fit |

### 6. UPDATE: `frontend/src/components/SvgCanvas.jsx`

- Added `dy` offset (`fontSize * 0.35`) on `<textPath>` for proper vertical centering of glyphs on the curve
- Added `textLength` and `lengthAdjust="spacing"` attributes for consistent character spacing along curved paths

---

## Key Improvements Summary

| Requirement                       | Old Approach                         | New Approach                                       |
| --------------------------------- | ------------------------------------ | -------------------------------------------------- |
| Text inside boundary with padding | 8-point rectangle check              | Dense perimeter sampling + per-character collision  |
| Centered in widest part           | Polylabel (single point)             | Medial axis width profile + multi-criteria scoring  |
| Outside fallback                  | Place at pole regardless             | Offset along centerline normal at widest point      |
| Flow-aligned rotation             | `localFlowAngle` from nearby edges   | Tangent to medial-axis centerline (exact)           |
| Curve-following                   | Axis-aligned cross-section midpoints | Voronoi medial axis spine + Chaikin smoothing       |
| Diagonal/curved rivers            | Broken (axis-aligned only)           | PCA fallback + Voronoi handles any orientation      |
| Font size adaptation              | 10% steps, 40%-90%                   | 5% steps, 50%-95% (finer control)                   |
| Smoothing                         | Moving average (shifts centroid)      | Chaikin corner-cutting (shape-preserving)           |

---

## Algorithm Deep Dive: Voronoi Medial Axis

The medial axis of a polygon is the set of points that are equidistant to two or more boundary edges. For a river polygon, the medial axis follows the "center flow" of the river.

### How it works

1. **Densify boundary**: resample polygon edges so consecutive points are at most `spacing` apart (adaptive, max 800 points)
2. **Delaunay triangulation**: Bowyer-Watson incremental algorithm
3. **Voronoi extraction**: the circumcenters of adjacent Delaunay triangles connected by an edge form the Voronoi diagram
4. **Inside filtering**: keep only Voronoi edges where both endpoints and midpoint are inside the polygon
5. **Branch pruning**: iteratively remove leaf branches shorter than `minBranchLength` to get the main spine
6. **Longest path**: two BFS passes to find the graph diameter = the primary centerline

This is fundamentally different from the old approach because it produces a centerline that follows the actual shape of the polygon regardless of its orientation. The old approach could only produce axis-aligned centerlines.

### Fallback: PCA-aligned sweep

When the Voronoi approach fails (very small or degenerate polygons), the fallback uses PCA to determine the polygon's principal axis and sweeps cross-sections perpendicular to it. This handles diagonal rivers that the old horizontal/vertical sweep completely missed.

---

## Testing Checklist

- [ ] River polygon aligned with X axis
- [ ] River polygon aligned with Y axis
- [ ] River polygon at 45-degree diagonal
- [ ] Curved/S-shaped river polygon
- [ ] Very narrow river polygon (adaptive font sizing)
- [ ] Very wide river polygon (straight text at widest point)
- [ ] Multiple polygon parts (MULTIPOLYGON)
- [ ] Small polygon where text must go outside
- [ ] Long label text on short river segment
- [ ] Export SVG/PNG with correct label placement
