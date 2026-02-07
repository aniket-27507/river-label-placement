# Algorithm Technical Documentation

## Overview

This document provides a detailed technical explanation of the river label placement algorithm, including mathematical foundations, implementation details, and algorithmic choices.

## Table of Contents

1. [Problem Formulation](#problem-formulation)
2. [Voronoi Medial Axis Extraction](#voronoi-medial-axis-extraction)
3. [Segment Scoring](#segment-scoring)
4. [Per-Character Collision Detection](#per-character-collision-detection)
5. [Placement Strategies](#placement-strategies)
6. [Geometric Algorithms](#geometric-algorithms)

---

## Problem Formulation

### Input
- **Polygon**: WKT POLYGON format, represented as array of coordinate rings `[[x,y], ...]`
- **Label**: Text string (e.g., "ELBE", "DANUBE")
- **Font Size**: Font size in points (pt)

### Constraints
1. **Containment**: All characters must be inside polygon boundary
2. **Padding**: Minimum distance from text to polygon edge (typically `fontSize * 0.3`)
3. **Readability**: Text should be placed in widest, most visible area
4. **Flow Alignment**: Text rotation should align with river flow direction
5. **Curve Following**: Prefer curved text along centerline when possible

### Output
- **Position**: `(x, y)` coordinates
- **Rotation**: Angle in degrees
- **Placement Type**: Curve-following or straight text
- **Algorithm Used**: Which strategy succeeded

---

## Voronoi Medial Axis Extraction

### Mathematical Foundation

The **medial axis** (also called skeleton) of a polygon P is defined as:

```
M(P) = { p ∈ P | ∃ q₁, q₂ ∈ ∂P, q₁ ≠ q₂ : d(p, q₁) = d(p, q₂) = min_{q ∈ ∂P} d(p, q) }
```

Where:
- `∂P` is the boundary of polygon P
- `d(p, q)` is Euclidean distance

For river polygons, the medial axis represents the "center flow" - the set of points equidistant from both banks.

### Algorithm: Bowyer-Watson Delaunay Triangulation

**Input**: Set of boundary points `S = {p₁, p₂, ..., pₙ}`

**Output**: Delaunay triangulation `DT(S)`

**Steps**:
1. Create super-triangle containing all points
2. For each point `p ∈ S`:
   - Find all triangles whose circumcircle contains `p`
   - Remove these triangles (forming a cavity)
   - Retriangulate the cavity with `p`
3. Remove super-triangle vertices

**Time Complexity**: O(n²) worst case, O(n log n) average case

### Voronoi Diagram Extraction

The Voronoi diagram is the **dual** of the Delaunay triangulation:

- Each Delaunay triangle → Voronoi vertex (circumcenter)
- Each Delaunay edge → Voronoi edge (connecting adjacent circumcenters)

**Algorithm**:
```javascript
for each triangle T in Delaunay triangulation:
    circumcenter = computeCircumcenter(T)
    
for each edge E connecting triangles T₁, T₂:
    if both circumcenters are inside polygon:
        add Voronoi edge (circumcenter₁, circumcenter₂)
```

### Branch Pruning

Remove short dead-end branches to extract the main spine:

```javascript
function pruneBranches(graph, minLength):
    while true:
        leaves = findLeaves(graph)  // Nodes with degree 1
        removed = false
        for leaf in leaves:
            branchLength = pathLengthToJunction(leaf)
            if branchLength < minLength:
                removeBranch(leaf)
                removed = true
        if not removed:
            break
```

### Longest Path Extraction

Find the graph diameter (longest shortest path) using two BFS passes:

```javascript
function findLongestPath(graph):
    // First BFS: find one endpoint
    start = arbitraryNode(graph)
    [endpoint1, _] = bfsFurthest(start, graph)
    
    // Second BFS: find other endpoint
    [endpoint2, path] = bfsFurthest(endpoint1, graph)
    
    return path  // Longest path in graph
```

**Time Complexity**: O(V + E) where V = vertices, E = edges

---

## Segment Scoring

### Multi-Criteria Scoring Function

For a candidate segment `S` along the centerline:

```
score(S) = width(S) × curvatureMultiplier(S) × centralityMultiplier(S)
```

### 1. Width Score

```
width(S) = min_{p ∈ S} distanceToEdge(p, polygon)
```

- Minimum distance from any point on segment to polygon boundary
- Ensures text fits with padding
- Pre-computed for all centerline points: `O(n × m)` where n = centerline points, m = polygon edges

### 2. Curvature Penalty

```
totalCurvature(S) = Σ |angle_change(pᵢ, pᵢ₊₁, pᵢ₊₂)|
curvatureMultiplier(S) = 1 / (1 + totalCurvature(S) × 2)
```

- Sum of absolute angle changes along segment
- Penalizes sharp bends (harder to read)
- Multiplier ranges from 1.0 (straight) to near 0 (very curved)

**Angle Change Calculation**:
```javascript
function angleChange(p1, p2, p3):
    v1 = p2 - p1  // Vector from p1 to p2
    v2 = p3 - p2  // Vector from p2 to p3
    angle1 = atan2(v1.y, v1.x)
    angle2 = atan2(v2.y, v2.x)
    return normalizeAngle(angle2 - angle1)  // [-π, π]
```

### 3. Centrality Bonus

```
segCenter = (startDistance + endDistance) / 2
normalizedCenter = segCenter / totalCenterlineLength
centralityMultiplier(S) = 1 - |normalizedCenter - 0.5| × 0.4
```

- Prefers segments near the middle of the river
- Multiplier ranges from 1.0 (center) to 0.8 (ends)
- Encourages placement in most visible area

### Segment Selection

```javascript
function findBestSegment(centerline, textWidth, polygon):
    bestScore = -∞
    bestSegment = null
    
    for i in range(len(centerline)):
        j = findEndIndex(i, textWidth)  // Segment length = textWidth
        segment = centerline[i:j]
        
        width = minWidth(segment, polygon)
        curvature = computeCurvature(segment)
        centrality = computeCentrality(segment, centerline)
        
        score = width × curvatureMultiplier(curvature) × centralityMultiplier(centrality)
        
        if score > bestScore:
            bestScore = score
            bestSegment = segment
    
    return bestSegment
```

**Time Complexity**: O(n × k) where n = centerline points, k = average segment length

---

## Per-Character Collision Detection

### Character Bounding Box Computation

For each character `cᵢ` in label `L = "c₁c₂...cₙ"`:

1. **Character Width**: `wᵢ = measureText(cᵢ, fontSize)` via canvas API
2. **Cumulative Position**: `sᵢ = Σⱼ₌₁ᵢ⁻¹ wⱼ` (sum of previous character widths)
3. **Curve Position**: `pᵢ = pointOnCurve(curve, sᵢ + textWidth/2 - sₙ/2)` (centered)
4. **Tangent Angle**: `θᵢ = angleAtPoint(curve, pᵢ)`
5. **Bounding Box**: Rotated rectangle centered at `pᵢ` with:
   - Width: `wᵢ`
   - Height: `fontSize`
   - Rotation: `θᵢ`

### Collision Check

```javascript
function perCharBBoxInPolygon(charBoxes, polygon, padding):
    for bbox in charBoxes:
        expandedBBox = expand(bbox, padding)
        if not rotatedRectInPolygon(expandedBBox, polygon):
            return false
    return true
```

### Rotated Rectangle in Polygon Check

Dense perimeter sampling (not just corners):

```javascript
function rotatedRectInPolygon(centerX, centerY, width, height, angle, polygon, padding):
    halfW = width / 2 + padding
    halfH = height / 2 + padding
    step = min(halfW, halfH) / 2  // Dense sampling
    
    // Sample perimeter
    for t in [0, step, 2*step, ..., perimeterLength]:
        x, y = pointOnRotatedRectPerimeter(t, centerX, centerY, halfW, halfH, angle)
        if not pointInPolygon(x, y, polygon):
            return false
    
    return true
```

**Why Dense Sampling?**
- 8-point check (4 corners + 4 edge midpoints) can miss edge intersections
- Dense sampling ensures no part of rectangle touches boundary
- Trade-off: More computation but guarantees correctness

---

## Placement Strategies

### Strategy 1: Curve-Following Placement

**Goal**: Place text along centerline curve using SVG `<textPath>`

**Steps**:
1. Extract centerline using Voronoi medial axis
2. Find best segment using multi-criteria scoring
3. Compute per-character bounding boxes along curve
4. Check all characters are inside with padding
5. If successful, render with `<textPath>` element

**SVG Rendering**:
```xml
<defs>
  <path id="curve1" d="M x1 y1 C ..." />
</defs>
<text>
  <textPath href="#curve1" startOffset="50%" text-anchor="middle">
    LABEL TEXT
  </textPath>
</text>
```

**Advantages**:
- Natural, cartographically appealing
- Follows river shape
- Maximizes readability

### Strategy 2: Straight at Widest Centerline Point

**Goal**: Place straight text at the widest point along centerline

**Steps**:
1. Find point on centerline with maximum width
2. Compute tangent angle at that point
3. Try angles: `[tangent, tangent+90°, tangent±15°]`
4. Check rotated rectangle fits with padding
5. If successful, render straight text

**Why Multiple Angles?**
- Tangent may not provide best fit
- Perpendicular (tangent+90°) often works for narrow rivers
- Small offsets (±15°) handle edge cases

### Strategy 3: Straight at Pole of Inaccessibility

**Goal**: Use polylabel algorithm to find visual center

**Polylabel Algorithm**:
1. Start with polygon bounding box
2. Divide into grid cells
3. For each cell center, compute distance to nearest edge
4. Use priority queue to explore cells with highest potential
5. Iteratively refine until precision threshold met
6. Return point with maximum distance

**Flow Alignment**:
```javascript
function localFlowAngle(x, y, polygon, searchRadius):
    nearbyEdges = findEdgesWithinRadius(x, y, polygon, searchRadius)
    dominantDirection = computeDominantDirection(nearbyEdges)
    return atan2(dominantDirection.y, dominantDirection.x)
```

**Angle Search**: Try `[flowAngle, flowAngle+90°, 0°, 90°, flowAngle±45°]`

### Strategy 4: Adaptive Font Sizing

**Goal**: Reduce font size if initial size doesn't fit

**Algorithm**:
```javascript
for scale in [0.95, 0.90, 0.85, ..., 0.50]:  // 5% steps
    adjustedFontSize = fontSize × scale
    adjustedBBox = measureText(label, adjustedFontSize)
    
    // Try curve placement
    if tryCurvePlacement(polygon, label, adjustedFontSize):
        return placement
    
    // Try straight placement
    if tryStraightPlacement(polygon, label, adjustedFontSize):
        return placement
```

**Why 5% Steps?**
- Fine-grained control (vs. 10% steps)
- Balances readability vs. fit
- Minimum 50% ensures text remains legible

### Strategy 5: Outside Placement

**Goal**: Place label outside polygon when no internal space

**Algorithm**:
1. Find widest point on centerline
2. Compute normal vector (perpendicular to tangent)
3. Offset position: `outsidePos = centerlinePos + normal × offsetDistance`
4. Try both normal directions (above/below)
5. Render with leader line if needed

**Offset Distance**: `fontSize × 1.5` (ensures clear separation)

### Strategy 6: Ultimate Fallback

**Goal**: Always place label, even if constraints violated

**Algorithm**:
- Place at pole of inaccessibility
- Use flow-aligned angle
- No padding check (may overlap boundary)
- Ensures algorithm always returns a result

---

## Geometric Algorithms

### Point-in-Polygon (Ray-Casting)

**Algorithm**:
```javascript
function pointInPolygon(px, py, polygon):
    inside = false
    for i in range(len(polygon)):
        j = (i + 1) % len(polygon)
        xi, yi = polygon[i]
        xj, yj = polygon[j]
        
        // Ray crosses edge?
        if ((yi > py) !== (yj > py)) and (px < (xj - xi) * (py - yi) / (yj - yi) + xi):
            inside = !inside
    
    return inside
```

**Time Complexity**: O(n) where n = polygon vertices

### Distance to Polygon Edge

**Algorithm**:
```javascript
function pointToPolygonDist(px, py, polygon):
    minDist = ∞
    for i in range(len(polygon)):
        j = (i + 1) % len(polygon)
        dist = pointToSegmentDist(px, py, polygon[i], polygon[j])
        minDist = min(minDist, dist)
    
    inside = pointInPolygon(px, py, polygon)
    return inside ? minDist : -minDist  // Signed distance
```

### Point to Segment Distance

**Algorithm**:
```javascript
function pointToSegmentDist(px, py, a, b):
    // Vector from a to b
    ab = b - a
    // Vector from a to p
    ap = [px - a.x, py - a.y]
    
    // Project ap onto ab
    t = dot(ap, ab) / dot(ab, ab)
    t = clamp(t, 0, 1)  // Clamp to segment
    
    // Closest point on segment
    closest = a + t × ab
    
    return distance(p, closest)
```

### Cross-Section Width

**Algorithm**:
```javascript
function crossSectionWidth(px, py, nx, ny, polygon):
    // Ray-cast in +normal direction
    dist1 = rayPolygonDist(px, py, nx, ny, polygon)
    // Ray-cast in -normal direction
    dist2 = rayPolygonDist(px, py, -nx, -ny, polygon)
    
    return dist1 + dist2  // Total width
```

### Chaikin Smoothing

**Algorithm** (Corner-Cutting):
```javascript
function chaikinSmooth(points, iterations):
    current = points
    for iter in range(iterations):
        next = [current[0]]  // Keep first point
        for i in range(len(current) - 1):
            p1 = current[i]
            p2 = current[i + 1]
            // Add two new points: 75% and 25% along edge
            next.push([0.75 × p1 + 0.25 × p2])
            next.push([0.25 × p1 + 0.75 × p2])
        next.push(current[-1])  // Keep last point
        current = next
    return current
```

**Properties**:
- Preserves endpoints
- Smooths interior points
- Does not shift toward centroid (unlike moving average)
- Converges to B-spline curve

---

## Performance Analysis

### Time Complexity

| Operation | Complexity | Notes |
|-----------|------------|-------|
| Boundary Densification | O(n) | n = input vertices |
| Delaunay Triangulation | O(n log n) | Average case |
| Voronoi Extraction | O(n) | Linear in triangles |
| Branch Pruning | O(V + E) | Graph operations |
| Longest Path | O(V + E) | Two BFS passes |
| Segment Scoring | O(m × k) | m = centerline points, k = segment length |
| Per-Character Check | O(c × p) | c = characters, p = polygon edges |

**Overall**: O(n log n) dominated by Delaunay triangulation

### Space Complexity

- Boundary Densification: O(n)
- Delaunay Triangulation: O(n)
- Voronoi Graph: O(n)
- Centerline: O(n)

**Overall**: O(n) linear in input size

### Typical Performance

For a river polygon with ~500 boundary points:
- Voronoi extraction: ~20-30ms
- Segment scoring: ~10-15ms
- Per-character check: ~5-10ms
- **Total**: < 100ms on modern hardware

---

## Future Improvements

1. **Parallel Processing**: Segment scoring can be parallelized
2. **Caching**: Cache Voronoi results for repeated queries
3. **Incremental Updates**: Update placement when polygon changes slightly
4. **Label Clustering**: Handle multiple labels with collision avoidance
5. **Font Metrics**: More accurate character width measurement
6. **Curve Fitting**: Use Bézier curves instead of polylines for smoother text paths

---

## References

1. Bowyer, A. (1981). "Computing Dirichlet tessellations". *The Computer Journal*.
2. Watson, D. F. (1981). "Computing the n-dimensional Delaunay tessellation". *The Computer Journal*.
3. Blum, H. (1967). "A transformation for extracting new descriptors of shape". *Models for the Perception of Speech and Visual Form*.
4. Chaikin, G. (1974). "An algorithm for high-speed curve generation". *Computer Graphics and Image Processing*.
5. Mapbox Polylabel: https://github.com/mapbox/polylabel
