/**
 * Polylabel - Finding the Pole of Inaccessibility
 * 
 * Based on the Mapbox polylabel algorithm.
 * Finds the point inside a polygon that is farthest from any edge.
 * This is optimal for placing labels as it finds the "visual center".
 * 
 * @see https://github.com/mapbox/polylabel
 */

import { pointToPolygonDist } from './geometry';

/**
 * Find the pole of inaccessibility for a polygon.
 * @param {number[][]} ring - Polygon vertices as [[x1,y1], [x2,y2], ...]
 * @param {number} precision - Desired precision (default 1.0)
 * @returns {{ x: number, y: number, distance: number }}
 */
export function polylabel(ring, precision = 1.0) {
  // Compute bounding box
  let minX = Infinity, minY = Infinity;
  let maxX = -Infinity, maxY = -Infinity;
  for (const [x, y] of ring) {
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
  }

  const width = maxX - minX;
  const height = maxY - minY;
  const cellSize = Math.min(width, height);

  if (cellSize === 0) {
    return { x: minX, y: minY, distance: 0 };
  }

  let h = cellSize / 2;

  // Priority queue (using a simple sorted array - efficient enough for our use case)
  const queue = new TinyQueue([], (a, b) => b.max - a.max);

  // Cover polygon with initial cells
  for (let x = minX; x < maxX; x += cellSize) {
    for (let y = minY; y < maxY; y += cellSize) {
      queue.push(new Cell(x + h, y + h, h, ring));
    }
  }

  // Take centroid as the first best guess
  let bestCell = getCentroidCell(ring);

  // Special case for degenerate polygons
  const bboxCell = new Cell(minX + width / 2, minY + height / 2, 0, ring);
  if (bboxCell.d > bestCell.d) bestCell = bboxCell;

  let numProbes = queue.length;

  while (queue.length > 0) {
    // Pick the most promising cell
    const cell = queue.pop();

    // Update best if this cell is better
    if (cell.d > bestCell.d) {
      bestCell = cell;
    }

    // If this cell can't possibly contain a better solution, skip it
    if (cell.max - bestCell.d <= precision) continue;

    // Split cell into 4 children
    h = cell.h / 2;
    queue.push(new Cell(cell.x - h, cell.y - h, h, ring));
    queue.push(new Cell(cell.x + h, cell.y - h, h, ring));
    queue.push(new Cell(cell.x - h, cell.y + h, h, ring));
    queue.push(new Cell(cell.x + h, cell.y + h, h, ring));
    numProbes += 4;
  }

  return {
    x: bestCell.x,
    y: bestCell.y,
    distance: bestCell.d,
  };
}

/**
 * Cell in the grid for the polylabel algorithm.
 */
class Cell {
  constructor(x, y, h, ring) {
    this.x = x;  // Cell center x
    this.y = y;  // Cell center y
    this.h = h;  // Half cell size
    this.d = pointToPolygonDist(x, y, ring);  // Distance to polygon edge
    this.max = this.d + this.h * Math.SQRT2;   // Max possible distance within cell
  }
}

/**
 * Get the cell at the centroid of the polygon.
 */
function getCentroidCell(ring) {
  let area = 0;
  let cx = 0;
  let cy = 0;
  const n = ring.length;

  for (let i = 0, j = n - 1; i < n; j = i++) {
    const a = ring[i];
    const b = ring[j];
    const f = a[0] * b[1] - b[0] * a[1];
    cx += (a[0] + b[0]) * f;
    cy += (a[1] + b[1]) * f;
    area += f * 3;
  }

  if (area === 0) return new Cell(ring[0][0], ring[0][1], 0, ring);
  return new Cell(cx / area, cy / area, 0, ring);
}


/**
 * Tiny priority queue (min-heap based on comparator).
 * Lighter than importing an npm package.
 */
class TinyQueue {
  constructor(data = [], compare = (a, b) => a - b) {
    this.data = data;
    this.length = data.length;
    this.compare = compare;

    if (this.length > 0) {
      for (let i = (this.length >> 1) - 1; i >= 0; i--) this._down(i);
    }
  }

  push(item) {
    this.data.push(item);
    this.length++;
    this._up(this.length - 1);
  }

  pop() {
    if (this.length === 0) return undefined;
    const top = this.data[0];
    const bottom = this.data.pop();
    this.length--;
    if (this.length > 0) {
      this.data[0] = bottom;
      this._down(0);
    }
    return top;
  }

  peek() {
    return this.data[0];
  }

  _up(pos) {
    const { data, compare } = this;
    const item = data[pos];
    while (pos > 0) {
      const parent = (pos - 1) >> 1;
      const current = data[parent];
      if (compare(item, current) >= 0) break;
      data[pos] = current;
      pos = parent;
    }
    data[pos] = item;
  }

  _down(pos) {
    const { data, compare } = this;
    const halfLength = this.length >> 1;
    const item = data[pos];

    while (pos < halfLength) {
      let left = (pos << 1) + 1;
      let best = data[left];
      const right = left + 1;

      if (right < this.length && compare(data[right], best) < 0) {
        left = right;
        best = data[right];
      }

      if (compare(best, item) >= 0) break;

      data[pos] = best;
      pos = left;
    }

    data[pos] = item;
  }
}
