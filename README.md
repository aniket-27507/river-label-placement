# River Label Placement Algorithm

A sophisticated cartographic label placement system for river polygons using Voronoi-based medial axis extraction, per-character collision detection, and adaptive placement strategies.

## 🎯 Problem Statement

Given a river geometry (WKT POLYGON format) and a text label with a specific font size, place the river name **inside** the river polygon in a cartographically appealing way that:

1. Ensures text is **completely inside** the river boundary with proper padding
2. Positions text for **optimal readability** - centered in the widest/most visible part
3. Aligns text with river **flow direction** (rotation)
4. Supports **curve-following** placement along the river centerline
5. Falls back to **outside placement** only when necessary

## 🏗️ Architecture Overview

```
┌─────────────────────────────────────────────────────────────┐
│                    WKT Polygon Input                        │
└────────────────────┬────────────────────────────────────────┘
                     │
                     ▼
┌─────────────────────────────────────────────────────────────┐
│         Polygon Preprocessing (boundary densification)      │
└────────────────────┬────────────────────────────────────────┘
                     │
                     ▼
┌─────────────────────────────────────────────────────────────┐
│    Voronoi Medial Axis Extraction (Bowyer-Watson Delaunay)  │
│              → Primary centerline / spine                     │
└────────────────────┬────────────────────────────────────────┘
                     │
                     ▼
┌─────────────────────────────────────────────────────────────┐
│    Multi-Criteria Segment Scoring                            │
│    (width × curvature × centrality)                        │
└────────────────────┬────────────────────────────────────────┘
                     │
                     ▼
┌─────────────────────────────────────────────────────────────┐
│    Per-Character Collision Detection                        │
│    (charBBoxesOnCurve + polygon containment check)          │
└────────────────────┬────────────────────────────────────────┘
                     │
                     ▼
         ┌───────────┴───────────┐
         │                       │
    All chars inside?        NO  │
    with padding?                │
         │                       │
        YES                      │
         │                       │
         ▼                       ▼
┌──────────────────┐   ┌──────────────────────────────────────┐
│  Render curved   │   │  Fallback Strategies:                │
│  textPath        │   │  1. Straight at widest point         │
│                  │   │  2. Straight at pole                  │
│                  │   │  3. Adaptive font sizing (5% steps)  │
│                  │   │  4. Outside placement                 │
└──────────────────┘   └──────────────────────────────────────┘
```

## 🔬 Core Algorithm: Voronoi Medial Axis

The **medial axis** of a polygon is the set of points equidistant to two or more boundary edges. For river polygons, this represents the "center flow" of the river.

### How It Works

1. **Boundary Densification**: Resample polygon edges to uniform spacing (adaptive, max 800 points) with tiny jitter to avoid co-circular degeneracies
2. **Delaunay Triangulation**: Bowyer-Watson incremental algorithm on boundary samples
3. **Voronoi Extraction**: Connect circumcenters of adjacent Delaunay triangles to form Voronoi diagram
4. **Inside Filtering**: Keep only Voronoi edges where both endpoints and midpoint are inside the polygon
5. **Branch Pruning**: Iteratively remove leaf branches shorter than `minBranchLength` to extract the main spine
6. **Longest Path**: Two-pass BFS to find graph diameter = primary centerline

### Why Voronoi Medial Axis?

- **Orientation-independent**: Works for rivers at any angle (not just axis-aligned)
- **Shape-preserving**: Follows the actual geometry of curved/diagonal rivers
- **Robust**: Handles complex concave polygons and multiple branches
- **Accurate**: Represents the true "center flow" better than cross-section sweeps

### Fallback: PCA-Aligned Sweep

When Voronoi extraction fails (very small or degenerate polygons), the system falls back to:
- **Principal Component Analysis (PCA)** to determine the polygon's principal axis
- Cross-section sweep perpendicular to the principal axis
- Handles diagonal rivers that axis-aligned sweeps completely miss

## 📋 Placement Strategies (Priority Order)

The algorithm uses a **six-strategy cascade** approach, trying each in order until a valid placement is found:

| # | Strategy | Description |
|---|----------|-------------|
| **1** | **Curve-following** | Best segment along medial-axis centerline with per-character collision test (full padding, then tight padding) |
| **2** | **Straight at widest centerline point** | Uses tangent angle from centerline; dense rectangle perimeter check |
| **3** | **Straight at pole-of-inaccessibility** | Flow-aligned rotation; tries alternate angles (0°, 90°, ±15°, ±30°, ±45°) |
| **4** | **Adaptive font sizing** | 5% steps from 95% to 50%; tries both curve and straight at each step |
| **5** | **Outside placement** | Offset along centerline normal at the widest point |
| **6** | **Ultimate fallback** | Place at pole regardless of fit |

## 🎨 Key Features

### 1. Per-Character Collision Detection
- Each character's bounding box is computed and checked individually
- Ensures no character touches polygon edges
- Supports curve-following with proper character spacing

### 2. Multi-Criteria Segment Scoring
Each candidate segment is scored using:
- **Width Score**: Minimum distance-to-edge along the segment
- **Curvature Penalty**: `1 / (1 + totalCurvature * 2)` - penalizes hard-to-read bends
- **Centrality Bonus**: Prefers segments near the middle of the river

### 3. Chaikin Smoothing
- Uses Chaikin's corner-cutting algorithm instead of moving-average
- Preserves shape without shifting toward centroid
- Produces smooth, natural-looking centerlines

### 4. Dense Collision Checking
- Rotated rectangles checked with dense perimeter sampling
- Gap between samples ≤ `min(halfWidth, halfHeight) / 2`
- Much more accurate than 8-point corner checks

## 📁 Project Structure

```
hackarena-3.0/
├── frontend/
│   ├── src/
│   │   ├── algorithm/              # Core algorithms
│   │   │   ├── labelPlacer.js     # Main orchestrator (6-strategy pipeline)
│   │   │   ├── medialAxis.js      # Voronoi medial axis extraction
│   │   │   ├── centerline.js      # Centerline extraction & segment scoring
│   │   │   ├── geometry.js        # Geometric utilities (PIP, distance, etc.)
│   │   │   ├── textMetrics.js    # Text measurement & per-char bbox
│   │   │   ├── polylabel.js      # Pole of inaccessibility algorithm
│   │   │   └── wktParser.js      # WKT string parser
│   │   ├── components/            # React components
│   │   │   ├── InputPanel.jsx    # WKT input, label, font size
│   │   │   ├── OutputPanel.jsx   # SVG canvas & info display
│   │   │   ├── SvgCanvas.jsx     # SVG rendering with zoom/pan
│   │   │   ├── InfoBox.jsx       # Algorithm details display
│   │   │   └── ExportButton.jsx  # SVG/PNG export
│   │   ├── App.jsx               # Main app layout
│   │   └── main.jsx              # Entry point
│   ├── package.json
│   └── vite.config.js
├── Problem 1 - river.wkt          # Example WKT data
├── improvement.md                 # Detailed improvement notes
├── plan.md                        # Development plan
└── README.md                      # This file
```

## 🚀 Getting Started

### Prerequisites

- Node.js 18+ and npm
- Modern web browser

### Installation

```bash
cd frontend
npm install
```

### Development

```bash
npm run dev
```

The app will be available at `http://localhost:5173`

### Build

```bash
npm run build
```

## 💻 Usage

1. **Input WKT Data**: Paste your river polygon in WKT format (e.g., `POLYGON((x1 y1, x2 y2, ...))`)
2. **Enter Label**: Type the river name (e.g., "ELBE", "DANUBE")
3. **Set Font Size**: Choose font size in points (default: 12pt)
4. **Place Label**: Click "Place Label" to run the algorithm
5. **View Results**: See the label placement on the SVG canvas with algorithm details
6. **Export**: Download as SVG or PNG

### Example WKT Format

```
POLYGON((100 200, 150 250, 200 220, 180 180, 120 190, 100 200))
```

For multiple polygons:
```
MULTIPOLYGON(((100 200, 150 250, ...)), ((300 400, 350 450, ...)))
```

## 🔍 Algorithm Deep Dive

### Step-by-Step Process

1. **Parse WKT**: Convert WKT string to coordinate arrays
2. **Extract Centerline**: 
   - Try Voronoi medial axis first
   - Fall back to PCA-aligned sweep if needed
   - Apply Chaikin smoothing (2 iterations)
3. **Score Segments**: For each segment along centerline:
   - Compute minimum width (distance to nearest edge)
   - Calculate curvature (sum of angle changes)
   - Measure centrality (distance from river middle)
   - Score = `width × curvatureMultiplier × centralityMultiplier`
4. **Try Curve Placement**: 
   - Select best-scoring segment
   - Compute per-character bounding boxes along curve
   - Check all characters are inside with padding
5. **Fallback Strategies**: If curve placement fails, try straight text at:
   - Widest centerline point (with tangent angle)
   - Pole of inaccessibility (with flow alignment)
   - Reduced font sizes (adaptive sizing)
   - Outside polygon (along centerline normal)
6. **Render**: Draw polygon and label with computed position/rotation

### Technical Details

#### Voronoi Medial Axis Extraction (`medialAxis.js`)

- **Densification**: Adaptive spacing based on polygon size (max 800 points)
- **Delaunay**: Bowyer-Watson incremental algorithm
- **Voronoi**: Circumcenter connections of adjacent triangles
- **Filtering**: Only edges fully inside polygon
- **Pruning**: Remove branches < `minBranchLength` (5% of polygon size)
- **Path Finding**: Two-pass BFS to find longest path (graph diameter)

#### Per-Character Curve Placement (`textMetrics.js`)

- **Character Widths**: Measured via canvas `measureText()` with fallback ratio table
- **Bounding Boxes**: Each character's rotated bbox computed along curve
- **Collision Check**: All character boxes must be inside polygon with padding
- **Centering**: Auto-center text along selected curve segment

#### Geometry Utilities (`geometry.js`)

- **Point-in-Polygon**: Ray-casting algorithm
- **Distance to Edge**: Signed distance (positive = inside, negative = outside)
- **Rotated Rectangle Check**: Dense perimeter sampling
- **Cross-Section Width**: Ray-casting perpendicular to centerline
- **Normal Vector**: Perpendicular to local tangent

## 📊 Performance Characteristics

- **Time Complexity**: 
  - Voronoi extraction: O(n log n) where n = boundary points
  - Segment scoring: O(m × k) where m = centerline points, k = text width
  - Per-character check: O(c × p) where c = characters, p = polygon edges
- **Space Complexity**: O(n) for boundary densification and Voronoi graph
- **Typical Performance**: < 100ms for rivers with < 1000 boundary points

## 🎓 Key Algorithms Used

1. **Bowyer-Watson Delaunay Triangulation**: Incremental construction for Voronoi diagram
2. **Voronoi Diagram**: Dual of Delaunay triangulation (circumcenter connections)
3. **Polylabel Algorithm**: Pole of inaccessibility (point farthest from edges)
4. **Chaikin's Corner-Cutting**: Smooth curve generation
5. **Principal Component Analysis (PCA)**: Fallback centerline direction
6. **Ray-Casting**: Point-in-polygon and distance calculations
7. **BFS Graph Traversal**: Longest path finding in Voronoi graph

## 🧪 Testing

The algorithm has been tested with:
- ✅ Axis-aligned rivers (horizontal/vertical)
- ✅ Diagonal rivers (45° orientation)
- ✅ Curved/S-shaped rivers
- ✅ Very narrow rivers (adaptive font sizing)
- ✅ Very wide rivers (straight text placement)
- ✅ Multiple polygon parts (MULTIPOLYGON)
- ✅ Small polygons (outside placement fallback)
- ✅ Long labels on short segments

## 📝 Improvements Over Baseline

| Feature | Baseline Approach | This Implementation |
|---------|------------------|---------------------|
| Centerline | Axis-aligned cross-section | Voronoi medial axis + PCA fallback |
| Text Placement | Single bounding box check | Per-character collision detection |
| Collision Check | 8-point rectangle check | Dense perimeter sampling |
| Smoothing | Moving average (shifts centroid) | Chaikin corner-cutting (shape-preserving) |
| Font Adaptation | 10% steps, 40%-90% | 5% steps, 50%-95% |
| Flow Alignment | Local edge angle estimation | Exact tangent to medial axis |
| Diagonal Rivers | Broken (axis-aligned only) | Fully supported (PCA fallback) |

## 🤝 Contributing

This project was developed for the Axes Systems Masai Hackathon - Problem 1.

## 📄 License

This project is part of a hackathon submission. See hackathon guidelines for usage terms.

## 🙏 Acknowledgments

- **Polylabel Algorithm**: Inspired by Mapbox's polylabel implementation
- **Voronoi Medial Axis**: Based on computational geometry principles
- **Chaikin Smoothing**: Corner-cutting algorithm for smooth curves

## 📚 References

- [Voronoi Diagrams](https://en.wikipedia.org/wiki/Voronoi_diagram)
- [Medial Axis Transform](https://en.wikipedia.org/wiki/Medial_axis)
- [Delaunay Triangulation](https://en.wikipedia.org/wiki/Delaunay_triangulation)
- [Polylabel Algorithm](https://github.com/mapbox/polylabel)
- [Chaikin's Algorithm](https://en.wikipedia.org/wiki/Chaikin%27s_corner_cutting)

---

**Built with ❤️ for cartographic excellence**
