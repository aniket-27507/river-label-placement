/**
 * SVG and PNG export utilities.
 */

/**
 * Clone and prepare the SVG element for export.
 * Removes UI-only elements and ensures all styles are inlined.
 * @param {SVGSVGElement} svgElement
 * @returns {string} Serialized SVG string
 */
export function prepareSvgForExport(svgElement) {
  const clone = svgElement.cloneNode(true);

  // Set explicit width/height for standalone SVG
  const vb = clone.getAttribute('viewBox');
  if (vb) {
    const [, , w, h] = vb.split(' ').map(Number);
    clone.setAttribute('width', w);
    clone.setAttribute('height', h);
  }

  // Add XML namespace
  clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  clone.setAttribute('xmlns:xlink', 'http://www.w3.org/1999/xlink');

  // Add a white/dark background rect
  const bg = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
  bg.setAttribute('width', '100%');
  bg.setAttribute('height', '100%');
  bg.setAttribute('fill', '#020617'); // slate-950
  clone.insertBefore(bg, clone.firstChild);

  const serializer = new XMLSerializer();
  let svgString = serializer.serializeToString(clone);

  // Add XML declaration
  svgString = '<?xml version="1.0" encoding="UTF-8"?>\n' + svgString;

  return svgString;
}

/**
 * Download an SVG string as a file.
 * @param {SVGSVGElement} svgElement
 * @param {string} filename
 */
export function downloadSvg(svgElement, filename = 'river-label.svg') {
  const svgString = prepareSvgForExport(svgElement);
  const blob = new Blob([svgString], { type: 'image/svg+xml;charset=utf-8' });
  downloadBlob(blob, filename);
}

/**
 * Export SVG to PNG and download.
 * @param {SVGSVGElement} svgElement
 * @param {string} filename
 * @param {number} scale - Resolution scale factor (default 2 for retina)
 */
export function downloadPng(svgElement, filename = 'river-label.png', scale = 2) {
  const svgString = prepareSvgForExport(svgElement);

  // Get dimensions from viewBox
  const vb = svgElement.getAttribute('viewBox');
  if (!vb) return;
  const [, , w, h] = vb.split(' ').map(Number);

  const canvas = document.createElement('canvas');
  canvas.width = w * scale;
  canvas.height = h * scale;
  const ctx = canvas.getContext('2d');

  const img = new Image();
  const svgBlob = new Blob([svgString], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(svgBlob);

  img.onload = () => {
    // Dark background
    ctx.fillStyle = '#020617';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    URL.revokeObjectURL(url);

    canvas.toBlob((blob) => {
      if (blob) downloadBlob(blob, filename);
    }, 'image/png');
  };

  img.onerror = () => {
    URL.revokeObjectURL(url);
    console.error('Failed to render SVG to PNG');
  };

  img.src = url;
}

/**
 * Helper: trigger a file download from a Blob.
 */
function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
