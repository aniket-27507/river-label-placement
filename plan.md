# River Labeling Tool - Development Plan

## Problem Statement

Given a river geometry (WKT POLYGON format, unit: pt) and a text label with a specific font size, place the river name **inside** the river polygon in a cartographically appealing way.

### Key Requirements
1. Text must be **completely inside** the river boundary with proper padding (no touching edges)
2. Position text for **optimal readability** - centered in the widest/most visible part of the river
3. Only if no space inside: Text may be placed outside the geometry
4. **Optional**: Text rotation to align with river flow direction
5. **Optional**: Curve-following along river centerline (advanced)

---

## Architecture Overview

```
Frontend (React + Tailwind CSS)
├── Input Panel (left side)
│   ├── River Tag (label text input, e.g., "ELBE")
│   ├── Font Size (number input in pt, e.g., 12)
│   └── Polygon Coordinates (textarea for WKT format)
│
├── Output Panel (right side)
│   ├── SVG Canvas (renders river polygon + placed label)
│   ├── Algorithm Info (shows placement details)
│   └── Export Options (download SVG/PNG)
│
└── Processing (client-side JS)
    ├── WKT Parser
    ├── Polygon Analysis Engine
    ├── Label Placement Algorithm
    └── SVG Renderer
```

---

## Tech Stack

| Layer       | Technology                          |
|-------------|-------------------------------------|
| Framework   | React 18 (Vite)                     |
| Styling     | Tailwind CSS                        |
| Rendering   | SVG (native browser rendering)      |
| Geometry    | Custom WKT parser + Turf.js (geo library) |
| Build Tool  | Vite                                |

---

## Detailed Feature Breakdown

### 1. Input Panel

- **River Tag Input**: Text field for the river label (e.g., "ELBE", "DANUBE")
- **Font Size Input**: Number input with range slider (8pt - 72pt)
- **WKT Textarea**: Multi-line textarea for pasting WKT polygon data
  - Pre-loaded with example from `river.wkt`
  - Supports `POLYGON((...))` format
  - Supports multiple polygons (MULTIPOLYGON or multiple POLYGON entries)
- **"Place Label" Button**: Triggers the algorithm
- **Validation**: Real-time validation of WKT format with error messages

### 2. Label Placement Algorithm (Core Logic)

The algorithm will follow this multi-step approach to find the optimal label position:

#### Step 1: Parse WKT to Polygon Coordinates
- Parse WKT `POLYGON((x1 y1, x2 y2, ...))` into coordinate arrays
- Handle multiple polygon parts (the river.wkt has 3 separate polygons)

#### Step 2: Find the Widest Part of Each Polygon
- Compute the **pole of inaccessibility** (the point inside the polygon that is farthest from any edge) using an iterative grid-based approach
  - This is far superior to simple centroid which can fall outside concave polygons
- Use the `polylabel` algorithm (Mapbox's approach) for finding the visual center
- For each polygon part, compute:
  - Pole of inaccessibility + its distance to nearest edge
  - Bounding box dimensions
  - Area

#### Step 3: Select Best Polygon Part for Label
- Among all polygon parts, pick the one with the **largest inscribed circle radius** (from pole of inaccessibility)
- This ensures we label the widest, most visible part of the river

#### Step 4: Compute Text Metrics
- Estimate text bounding box based on: `label.length * fontSize * 0.6` (width) and `fontSize` (height)
- Use canvas `measureText()` for precise width measurement if available

#### Step 5: Determine Rotation Angle
- Compute the **medial axis / skeleton** direction at the placement point
- Simplified approach: find the longest axis of the local polygon section near the placement point
- Rotate text to align with the river flow direction at that point

#### Step 6: Verify Fit & Adjust
- Check if the rotated text bounding box fits entirely within the polygon (with padding)
- If it doesn't fit:
  - Try reducing font size slightly
  - Try adjacent positions along the medial axis
  - Last resort: place outside the polygon with a leader line

#### Step 7: Render
- Draw all polygon parts as SVG `<polygon>` elements
- Place the label as SVG `<text>` with computed position and rotation
- Apply padding/margins visually

### 3. Output Panel

- **SVG Canvas**: Renders the river polygon(s) in a blue/water color with the label overlaid
- **Zoom/Pan**: Mouse wheel zoom + drag to pan the view
- **Info Box**: Shows algorithm details:
  - Selected polygon part index
  - Placement coordinates (x, y)
  - Rotation angle
  - Inscribed circle radius
  - Whether label is inside or outside
- **Export**: Download as SVG or PNG

### 4. UI/UX Design

- **Split-screen layout**: Input on left (1/3 width), Output on right (2/3 width)
- **Dark theme** with water-themed accents (blues, teals)
- **Responsive**: Works on desktop and tablet
- **Pre-loaded example**: River.wkt data pre-filled on load for instant demo
- **Real-time preview**: Label updates as user types (debounced)

---

## File Structure

```
hackarena 3.0/
├── frontend/
│   ├── public/
│   │   └── river.wkt              # Example WKT data
│   ├── src/
│   │   ├── App.jsx                # Main app layout
│   │   ├── main.jsx               # Entry point
│   │   ├── index.css              # Tailwind imports
│   │   ├── components/
│   │   │   ├── InputPanel.jsx     # Left panel with form inputs
│   │   │   ├── OutputPanel.jsx    # Right panel with SVG output
│   │   │   ├── SvgCanvas.jsx      # SVG rendering component
│   │   │   ├── InfoBox.jsx        # Algorithm info display
│   │   │   └── ExportButton.jsx   # Export functionality
│   │   ├── algorithm/
│   │   │   ├── wktParser.js       # WKT string to coordinates
│   │   │   ├── polylabel.js       # Pole of inaccessibility algorithm
│   │   │   ├── geometry.js        # Geometric utilities (point-in-polygon, distance, etc.)
│   │   │   ├── labelPlacer.js     # Main label placement orchestrator
│   │   │   └── textMetrics.js     # Text size estimation
│   │   └── utils/
│   │       └── svgExport.js       # SVG/PNG export helpers
│   ├── index.html
│   ├── vite.config.js
│   ├── tailwind.config.js
│   ├── postcss.config.js
│   └── package.json
├── Problem 1 - river.wkt
├── Axes Systems - Masai Hackathon - Problem 1 (1).pdf
└── plan.md
```

---

## Algorithm Deep Dive: Polylabel (Pole of Inaccessibility)

The core algorithm for finding the optimal label position is **polylabel**, which finds the point inside a polygon that is farthest from any edge:

1. Start with the polygon's bounding box
2. Divide into a grid of cells
3. For each cell center, compute distance to nearest polygon edge
4. Use a priority queue to explore cells with highest potential
5. Iteratively refine until precision threshold is met
6. Return the point with maximum distance to any edge

This is superior to centroid-based approaches because:
- Centroid can fall outside concave polygons (rivers are always concave/irregular)
- Polylabel guarantees the point is inside the polygon
- It finds the "visual center" - the most open area

---

## Implementation Phases

### Phase 1: Project Setup & Basic UI (30 min)
- [x] Initialize Vite + React + Tailwind project
- [x] Create split-screen layout
- [x] Build input form components
- [x] Basic SVG canvas with polygon rendering

### Phase 2: Core Algorithm (45 min)
- [x] WKT parser
- [x] Polylabel implementation
- [x] Basic label placement (position only)
- [x] Point-in-polygon check

### Phase 3: Advanced Placement (30 min)
- [x] Text rotation aligned to river flow
- [x] Fit verification with padding
- [x] Fallback logic for narrow polygons
- [x] Multi-polygon support (select best part)

### Phase 4: Polish & Extras (15 min)
- [x] Zoom/Pan on SVG canvas
- [x] Export SVG/PNG
- [x] Pre-loaded example data
- [x] Info box with algorithm details
- [x] Responsive design tweaks

---

## Example Input/Output

### Input
- **River Tag**: `ELBE`
- **Font Size**: `12 pt`
- **WKT**: *(contents of Problem 1 - river.wkt)*

### Expected Output
- SVG rendering of all 3 polygon parts of the river in blue
- "ELBE" label placed inside the widest polygon part
- Label rotated to follow the river's flow direction
- Proper padding between text and polygon edges
- Info panel showing exact placement coordinates and rotation angle

---

## Key Dependencies

| Package         | Purpose                              |
|-----------------|--------------------------------------|
| react           | UI framework                         |
| react-dom       | DOM rendering                        |
| vite            | Build tool                           |
| tailwindcss     | Utility-first CSS                    |
| @turf/turf      | Geospatial analysis (optional, may use custom impl) |

> **Note**: To minimize dependencies, the polylabel algorithm and WKT parser will be implemented from scratch. Turf.js is optional and will only be used if needed for complex geometric operations.

---

## Success Criteria

1. User can paste WKT polygon data, enter a label name and font size
2. The app renders the river polygon(s) correctly on an SVG canvas
3. The label is placed inside the widest part of the river with proper padding
4. The label is rotated to align with the river's flow direction
5. The placement algorithm is visually superior to a simple centroid approach
6. The user can export the result as SVG or PNG
7. The UI is clean, modern, and responsive

---

**Ready for review. Confirm to begin implementation.**
