/**
 * Text metrics estimation and per-character curve-placement utilities.
 *
 * Computes approximate bounding boxes for text at a given font size, both
 * for the whole string and for individual characters placed along a curve.
 */

// Average character width ratios for common characters (proportional to font size)
// Based on typical sans-serif font metrics
const CHAR_WIDTHS = {
  ' ': 0.27,
  'A': 0.65, 'B': 0.63, 'C': 0.65, 'D': 0.68, 'E': 0.57,
  'F': 0.53, 'G': 0.70, 'H': 0.68, 'I': 0.27, 'J': 0.45,
  'K': 0.63, 'L': 0.53, 'M': 0.80, 'N': 0.68, 'O': 0.72,
  'P': 0.60, 'Q': 0.72, 'R': 0.63, 'S': 0.57, 'T': 0.57,
  'U': 0.68, 'V': 0.63, 'W': 0.90, 'X': 0.60, 'Y': 0.57,
  'Z': 0.57,
  'a': 0.53, 'b': 0.57, 'c': 0.48, 'd': 0.57, 'e': 0.53,
  'f': 0.32, 'g': 0.57, 'h': 0.55, 'i': 0.23, 'j': 0.23,
  'k': 0.52, 'l': 0.23, 'm': 0.85, 'n': 0.55, 'o': 0.55,
  'p': 0.57, 'q': 0.57, 'r': 0.35, 's': 0.45, 't': 0.35,
  'u': 0.55, 'v': 0.50, 'w': 0.75, 'x': 0.50, 'y': 0.50,
  'z': 0.45,
  '0': 0.57, '1': 0.57, '2': 0.57, '3': 0.57, '4': 0.57,
  '5': 0.57, '6': 0.57, '7': 0.57, '8': 0.57, '9': 0.57,
};

const DEFAULT_CHAR_WIDTH = 0.55;
const DEFAULT_FONT = 'Inter, system-ui, sans-serif';

// ───────────────────────────────────────────────────────────────────────────
// Whole-string measurement (original API – preserved)
// ───────────────────────────────────────────────────────────────────────────

/**
 * Estimate text width in points.
 * @param {string} text
 * @param {number} fontSize
 * @param {number} [letterSpacing=0.05] - em-fraction tracking
 * @returns {number}
 */
export function estimateTextWidth(text, fontSize, letterSpacing = 0.05) {
  let width = 0;
  for (const char of text) {
    width += (CHAR_WIDTHS[char] || DEFAULT_CHAR_WIDTH) * fontSize;
  }
  width += (text.length - 1) * letterSpacing * fontSize;
  return width;
}

/**
 * Estimate text height in points.
 * @param {number} fontSize
 * @returns {number}
 */
export function estimateTextHeight(fontSize) {
  return fontSize * 1.1;
}

/**
 * Get text bounding box dimensions.
 * @param {string} text
 * @param {number} fontSize
 * @returns {{ width: number, height: number }}
 */
export function getTextBBox(text, fontSize) {
  return {
    width: estimateTextWidth(text, fontSize),
    height: estimateTextHeight(fontSize),
  };
}

/**
 * Measure text using a canvas context (falls back to estimation).
 * @param {string} text
 * @param {number} fontSize
 * @param {string} [fontFamily]
 * @returns {{ width: number, height: number }}
 */
export function measureTextCanvas(text, fontSize, fontFamily = DEFAULT_FONT) {
  try {
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    ctx.font = `600 ${fontSize}px ${fontFamily}`;
    const metrics = ctx.measureText(text);
    return { width: metrics.width, height: fontSize * 1.1 };
  } catch {
    return getTextBBox(text, fontSize);
  }
}

// ───────────────────────────────────────────────────────────────────────────
// Per-character measurement  (NEW)
// ───────────────────────────────────────────────────────────────────────────

/**
 * Return the width of every character in `label` at the given font size.
 * Uses canvas measurement where available, falls back to ratio tables.
 *
 * @param {string} label
 * @param {number} fontSize
 * @param {string} [fontFamily]
 * @returns {number[]} Array of per-character widths (same length as label)
 */
export function measureCharWidths(label, fontSize, fontFamily = DEFAULT_FONT) {
  const chars = [...label];
  try {
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    ctx.font = `600 ${fontSize}px ${fontFamily}`;
    return chars.map((ch) => ctx.measureText(ch).width);
  } catch {
    const spacing = 0.05 * fontSize;
    return chars.map((ch) => (CHAR_WIDTHS[ch] || DEFAULT_CHAR_WIDTH) * fontSize + spacing);
  }
}

// ───────────────────────────────────────────────────────────────────────────
// Per-character curve placement  (NEW)
// ───────────────────────────────────────────────────────────────────────────

/**
 * Compute the bounding box of each character when placed along a polyline
 * curve.  Each box is positioned and rotated according to the local tangent.
 *
 * @param {string} label
 * @param {number} fontSize
 * @param {number[][]} curvePoints - Ordered [x,y] polyline
 * @param {number} [startOffset=0] - Distance along the curve where the first
 *   character starts.  Pass a negative value or use `centered` to auto-center.
 * @param {boolean} [centered=true] - If true, `startOffset` is computed so the
 *   label is centered on the curve.
 * @returns {{ cx, cy, width, height, angle }[]} One box per character
 *   (angle in degrees).
 */
export function charBBoxesOnCurve(
  label, fontSize, curvePoints, startOffset = 0, centered = true,
) {
  if (curvePoints.length < 2) return [];

  const charWidths = measureCharWidths(label, fontSize);
  const letterSpacing = fontSize * 0.05;
  const textHeight = fontSize * 1.1;

  const totalTextWidth =
    charWidths.reduce((s, w) => s + w, 0) +
    Math.max(0, label.length - 1) * letterSpacing;

  // Cumulative distances along the curve
  const dists = [0];
  for (let i = 1; i < curvePoints.length; i++) {
    const dx = curvePoints[i][0] - curvePoints[i - 1][0];
    const dy = curvePoints[i][1] - curvePoints[i - 1][1];
    dists.push(dists[i - 1] + Math.sqrt(dx * dx + dy * dy));
  }
  const totalLen = dists[dists.length - 1];

  // Auto-center
  let offset = startOffset;
  if (centered) {
    offset = (totalLen - totalTextWidth) / 2;
  }
  if (offset < 0) offset = 0;

  const boxes = [];
  let currentDist = offset;

  for (let i = 0; i < label.length; i++) {
    const cw = charWidths[i];
    const charCenter = currentDist + cw / 2;

    const pos = interpolateOnCurve(curvePoints, dists, charCenter);
    if (!pos) break;

    const angle = tangentAngleOnCurve(curvePoints, dists, charCenter);

    boxes.push({
      cx: pos[0],
      cy: pos[1],
      width: cw,
      height: textHeight,
      angle: angle * (180 / Math.PI), // degrees
    });

    currentDist += cw + letterSpacing;
  }

  return boxes;
}

// ───────────────────────────────────────────────────────────────────────────
// Curve interpolation helpers
// ───────────────────────────────────────────────────────────────────────────

/**
 * Linearly interpolate an [x,y] position at `targetDist` along a polyline.
 */
function interpolateOnCurve(points, dists, targetDist) {
  if (targetDist <= 0) return [points[0][0], points[0][1]];
  if (targetDist >= dists[dists.length - 1]) {
    const last = points[points.length - 1];
    return [last[0], last[1]];
  }
  for (let i = 1; i < dists.length; i++) {
    if (dists[i] >= targetDist) {
      const segLen = dists[i] - dists[i - 1];
      const t = segLen > 0 ? (targetDist - dists[i - 1]) / segLen : 0;
      return [
        points[i - 1][0] + t * (points[i][0] - points[i - 1][0]),
        points[i - 1][1] + t * (points[i][1] - points[i - 1][1]),
      ];
    }
  }
  const last = points[points.length - 1];
  return [last[0], last[1]];
}

/**
 * Tangent angle (radians) at `targetDist` along a polyline.
 */
function tangentAngleOnCurve(points, dists, targetDist) {
  for (let i = 1; i < dists.length; i++) {
    if (dists[i] >= targetDist) {
      const dx = points[i][0] - points[i - 1][0];
      const dy = points[i][1] - points[i - 1][1];
      return Math.atan2(dy, dx);
    }
  }
  const n = points.length;
  return Math.atan2(
    points[n - 1][1] - points[n - 2][1],
    points[n - 1][0] - points[n - 2][0],
  );
}
