/**
 * WKT (Well-Known Text) Parser
 * Parses POLYGON and MULTIPOLYGON WKT strings into coordinate arrays.
 */

/**
 * Parse a WKT string containing one or more POLYGON definitions.
 * @param {string} wktString - The WKT text to parse
 * @returns {{ polygons: number[][][], error: string|null }}
 *   polygons: array of polygons, each polygon is an array of [x, y] coordinate pairs
 */
export function parseWKT(wktString) {
  if (!wktString || !wktString.trim()) {
    return { polygons: [], error: 'Empty WKT string' };
  }

  const trimmed = wktString.trim();

  try {
    // Check for MULTIPOLYGON
    if (trimmed.toUpperCase().startsWith('MULTIPOLYGON')) {
      return parseMultiPolygon(trimmed);
    }

    // Check for multiple POLYGON entries (separated by newlines or just consecutive)
    const polygonMatches = trimmed.match(/POLYGON\s*\(\(/gi);
    if (polygonMatches && polygonMatches.length > 1) {
      return parseMultiplePolygons(trimmed);
    }

    // Single POLYGON
    if (trimmed.toUpperCase().startsWith('POLYGON')) {
      const coords = parseSinglePolygon(trimmed);
      return { polygons: [coords], error: null };
    }

    // Try to parse as raw coordinate list
    const coords = parseCoordinateString(trimmed);
    if (coords.length > 0) {
      return { polygons: [coords], error: null };
    }

    return { polygons: [], error: 'Unrecognized WKT format' };
  } catch (e) {
    return { polygons: [], error: `Parse error: ${e.message}` };
  }
}

/**
 * Parse a MULTIPOLYGON WKT string.
 */
function parseMultiPolygon(wkt) {
  // Remove MULTIPOLYGON( and trailing )
  const inner = wkt.replace(/^MULTIPOLYGON\s*\(\s*/i, '').replace(/\)\s*$/, '');
  const polygons = [];
  
  // Split on )),((
  const parts = inner.split(/\)\s*,\s*\(/);
  for (const part of parts) {
    const cleaned = part.replace(/^\(+/, '').replace(/\)+$/, '');
    const coords = parseCoordinateString(cleaned);
    if (coords.length >= 3) {
      polygons.push(coords);
    }
  }

  return { polygons, error: polygons.length === 0 ? 'No valid polygons found' : null };
}

/**
 * Parse multiple separate POLYGON(...) entries from a single string.
 */
function parseMultiplePolygons(wkt) {
  const polygons = [];
  // Match each POLYGON((...)) 
  const regex = /POLYGON\s*\(\(([^)]+(?:\)[^)]+)*)\)\)/gi;
  let match;

  while ((match = regex.exec(wkt)) !== null) {
    const coordStr = match[1];
    const coords = parseCoordinateString(coordStr);
    if (coords.length >= 3) {
      polygons.push(coords);
    }
  }

  // Fallback: split by "POLYGON" keyword
  if (polygons.length === 0) {
    const parts = wkt.split(/(?=POLYGON)/i);
    for (const part of parts) {
      if (part.trim()) {
        try {
          const coords = parseSinglePolygon(part.trim());
          if (coords.length >= 3) {
            polygons.push(coords);
          }
        } catch (e) {
          // skip invalid parts
        }
      }
    }
  }

  return { polygons, error: polygons.length === 0 ? 'No valid polygons found' : null };
}

/**
 * Parse a single POLYGON((...)) string.
 */
function parseSinglePolygon(wkt) {
  // Remove POLYGON(( and ))
  let inner = wkt.replace(/^POLYGON\s*\(\(\s*/i, '').replace(/\s*\)\)\s*$/, '');
  return parseCoordinateString(inner);
}

/**
 * Parse a coordinate string like "x1 y1, x2 y2, ..." into [[x1,y1], [x2,y2], ...]
 */
function parseCoordinateString(str) {
  const coords = [];
  // Split by comma
  const pairs = str.split(',');

  for (const pair of pairs) {
    const trimmed = pair.trim();
    if (!trimmed) continue;

    // Split by whitespace
    const parts = trimmed.split(/\s+/);
    if (parts.length >= 2) {
      const x = parseFloat(parts[0]);
      const y = parseFloat(parts[1]);
      if (!isNaN(x) && !isNaN(y)) {
        coords.push([x, y]);
      }
    }
  }

  return coords;
}

/**
 * Compute the bounding box of all polygons.
 * @param {number[][][]} polygons
 * @returns {{ minX: number, minY: number, maxX: number, maxY: number, width: number, height: number }}
 */
export function computeBoundingBox(polygons) {
  let minX = Infinity, minY = Infinity;
  let maxX = -Infinity, maxY = -Infinity;

  for (const polygon of polygons) {
    for (const [x, y] of polygon) {
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }
  }

  return {
    minX, minY, maxX, maxY,
    width: maxX - minX,
    height: maxY - minY,
  };
}

/**
 * Convert polygon coordinates to SVG path string.
 * @param {number[][]} polygon - Array of [x, y] pairs
 * @returns {string} SVG path data
 */
export function polygonToSvgPoints(polygon) {
  return polygon.map(([x, y]) => `${x},${y}`).join(' ');
}
