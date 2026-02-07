import { useRef, useState, useCallback, useEffect, forwardRef, useImperativeHandle } from 'react';
import { computeBoundingBox, polygonToSvgPoints } from '../algorithm/wktParser';
import ExportButton from './ExportButton';

const POLYGON_COLORS = [
  { fill: '#0c4a6e', stroke: '#38bdf8' },
  { fill: '#164e63', stroke: '#22d3ee' },
  { fill: '#1e3a5f', stroke: '#7dd3fc' },
];

const SvgCanvas = forwardRef(function SvgCanvas({ polygons, label, fontSize, placementResults }, ref) {
  const svgRef = useRef(null);
  const containerRef = useRef(null);
  const [viewBox, setViewBox] = useState(null);
  const [isPanning, setIsPanning] = useState(false);
  const [panStart, setPanStart] = useState({ x: 0, y: 0 });
  const [currentViewBox, setCurrentViewBox] = useState(null);
  const [debugMode, setDebugMode] = useState(false);

  // Expose svgRef to parent
  useImperativeHandle(ref, () => ({
    getSvgElement: () => svgRef.current,
  }));

  // Compute viewBox from polygon bounding box
  useEffect(() => {
    if (!polygons || polygons.length === 0) {
      setViewBox(null);
      setCurrentViewBox(null);
      return;
    }

    const bbox = computeBoundingBox(polygons);
    const padding = Math.max(bbox.width, bbox.height) * 0.1;
    const vb = {
      x: bbox.minX - padding,
      y: bbox.minY - padding,
      w: bbox.width + padding * 2,
      h: bbox.height + padding * 2,
    };
    setViewBox(vb);
    setCurrentViewBox(vb);
  }, [polygons]);

  // Zoom handler
  const handleWheel = useCallback((e) => {
    e.preventDefault();
    if (!currentViewBox) return;

    const scaleFactor = e.deltaY > 0 ? 1.1 : 0.9;
    const svg = svgRef.current;
    const rect = svg.getBoundingClientRect();

    const mx = currentViewBox.x + (e.clientX - rect.left) / rect.width * currentViewBox.w;
    const my = currentViewBox.y + (e.clientY - rect.top) / rect.height * currentViewBox.h;

    const newW = currentViewBox.w * scaleFactor;
    const newH = currentViewBox.h * scaleFactor;
    const newX = mx - (mx - currentViewBox.x) * scaleFactor;
    const newY = my - (my - currentViewBox.y) * scaleFactor;

    setCurrentViewBox({ x: newX, y: newY, w: newW, h: newH });
  }, [currentViewBox]);

  // Pan handlers
  const handleMouseDown = useCallback((e) => {
    if (e.button !== 0) return;
    setIsPanning(true);
    setPanStart({ x: e.clientX, y: e.clientY });
  }, []);

  const handleMouseMove = useCallback((e) => {
    if (!isPanning || !currentViewBox) return;
    const svg = svgRef.current;
    const rect = svg.getBoundingClientRect();

    const dx = (e.clientX - panStart.x) / rect.width * currentViewBox.w;
    const dy = (e.clientY - panStart.y) / rect.height * currentViewBox.h;

    setCurrentViewBox(prev => ({
      ...prev,
      x: prev.x - dx,
      y: prev.y - dy,
    }));
    setPanStart({ x: e.clientX, y: e.clientY });
  }, [isPanning, panStart, currentViewBox]);

  const handleMouseUp = useCallback(() => {
    setIsPanning(false);
  }, []);

  const handleReset = useCallback(() => {
    if (viewBox) setCurrentViewBox({ ...viewBox });
  }, [viewBox]);

  // Attach wheel listener with passive: false
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    container.addEventListener('wheel', handleWheel, { passive: false });
    return () => container.removeEventListener('wheel', handleWheel);
  }, [handleWheel]);

  if (!polygons || polygons.length === 0) {
    return (
      <div className="flex items-center justify-center h-full text-slate-500 select-none">
        <div className="text-center">
          <svg className="w-16 h-16 mx-auto mb-4 opacity-30" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1} d="M9 20l-5.447-2.724A1 1 0 013 16.382V5.618a1 1 0 011.447-.894L9 7m0 13l6-3m-6 3V7m6 10l4.553 2.276A1 1 0 0021 18.382V7.618a1 1 0 00-.553-.894L15 4m0 13V4m0 0L9 7" />
          </svg>
          <p className="text-lg font-medium">No polygon data</p>
          <p className="text-sm mt-1">Paste WKT coordinates and click "Place Label"</p>
        </div>
      </div>
    );
  }

  const vb = currentViewBox || viewBox;
  const strokeScale = vb ? vb.w * 0.002 : 1;

  return (
    <div
      ref={containerRef}
      className="relative w-full h-full overflow-hidden bg-slate-950 rounded-lg"
      onMouseDown={handleMouseDown}
      onMouseMove={handleMouseMove}
      onMouseUp={handleMouseUp}
      onMouseLeave={handleMouseUp}
      style={{ cursor: isPanning ? 'grabbing' : 'grab' }}
    >
      {/* Controls */}
      <div className="absolute top-3 right-3 z-10 flex gap-2">
        {placementResults && (
          <ExportButton svgRef={svgRef} />
        )}
        {placementResults && (
          <button
            onClick={() => setDebugMode(d => !d)}
            className={`px-3 py-1.5 text-xs font-medium rounded-md backdrop-blur-sm transition-colors border
              ${debugMode
                ? 'bg-amber-900/80 text-amber-300 border-amber-700/50 hover:bg-amber-800'
                : 'bg-slate-800/80 text-slate-300 border-slate-700/50 hover:bg-slate-700'
              }`}
          >
            {debugMode ? 'Hide Debug' : 'Show Debug'}
          </button>
        )}
        <button
          onClick={handleReset}
          className="px-3 py-1.5 bg-slate-800/80 hover:bg-slate-700 text-slate-300 text-xs font-medium rounded-md backdrop-blur-sm transition-colors border border-slate-700/50"
        >
          Reset View
        </button>
      </div>

      {/* Info badge */}
      <div className="absolute bottom-3 left-3 z-10 text-xs text-slate-500 bg-slate-900/80 px-2 py-1 rounded backdrop-blur-sm">
        {polygons.length} polygon{polygons.length > 1 ? 's' : ''} | Scroll to zoom, drag to pan
      </div>

      <svg
        ref={svgRef}
        className="w-full h-full"
        viewBox={vb ? `${vb.x} ${vb.y} ${vb.w} ${vb.h}` : '0 0 100 100'}
        preserveAspectRatio="xMidYMid meet"
      >
        {/* Background grid */}
        <defs>
          <pattern id="grid" width="50" height="50" patternUnits="userSpaceOnUse">
            <path d="M 50 0 L 0 0 0 50" fill="none" stroke="#1e293b" strokeWidth="0.5" />
          </pattern>
        </defs>
        {vb && (
          <rect x={vb.x} y={vb.y} width={vb.w} height={vb.h} fill="url(#grid)" />
        )}

        {/* Render polygons */}
        {polygons.map((polygon, i) => (
          <polygon
            key={i}
            points={polygonToSvgPoints(polygon)}
            fill={POLYGON_COLORS[i % POLYGON_COLORS.length].fill}
            stroke={POLYGON_COLORS[i % POLYGON_COLORS.length].stroke}
            strokeWidth={strokeScale}
            fillOpacity={0.6}
            strokeOpacity={0.8}
          />
        ))}

        {/* Debug overlays */}
        {debugMode && placementResults && placementResults.map((result, i) => (
          <g key={`debug-${i}`}>
            <circle
              cx={result.x} cy={result.y} r={result.radius || 0}
              fill="none" stroke="#f59e0b" strokeWidth={strokeScale * 0.5}
              strokeDasharray={`${strokeScale * 2} ${strokeScale * 2}`} opacity={0.6}
            />
            <circle cx={result.x} cy={result.y} r={strokeScale * 1.5} fill="#f59e0b" opacity={0.8} />
            {result.textWidth && result.textHeight && (
              <rect
                x={-result.textWidth / 2} y={-result.textHeight / 2}
                width={result.textWidth} height={result.textHeight}
                fill="none" stroke="#ef4444" strokeWidth={strokeScale * 0.4}
                strokeDasharray={`${strokeScale} ${strokeScale}`} opacity={0.5}
                transform={`translate(${result.x}, ${result.y}) rotate(${result.angle || 0})`}
              />
            )}
            {result.centerline && result.centerline.length > 1 && (
              <polyline
                points={result.centerline.map(([x, y]) => `${x},${y}`).join(' ')}
                fill="none" stroke="#a78bfa" strokeWidth={strokeScale * 0.4}
                opacity={0.5} strokeDasharray={`${strokeScale * 1.5} ${strokeScale}`}
              />
            )}
          </g>
        ))}

        {/* Render labels */}
        {placementResults && placementResults.map((result, i) => {
          const effectiveFontSize = result.adaptedFontSize || result.fontSize || fontSize || 12;

          if (result.curvePathD) {
            const pathId = `curve-path-${i}`;
            // Shift text upward by ~35% of font size so the visual center
            // of the glyphs sits on the curve rather than the baseline.
            const dyOffset = effectiveFontSize * 0.35;
            return (
              <g key={`label-${i}`}>
                <defs>
                  <path id={pathId} d={result.curvePathD} fill="none" />
                </defs>
                <text
                  fill="#ffffff" fontSize={effectiveFontSize}
                  fontFamily="Inter, system-ui, sans-serif" fontWeight="600"
                  letterSpacing="0.05em" paintOrder="stroke"
                  stroke="#0f172a" strokeWidth={strokeScale * 1.5} strokeLinejoin="round"
                  textLength={result.textWidth || undefined}
                  lengthAdjust="spacing"
                >
                  <textPath
                    href={`#${pathId}`}
                    startOffset="50%"
                    textAnchor="middle"
                    dominantBaseline="central"
                    dy={dyOffset}
                  >
                    {label}
                  </textPath>
                </text>
              </g>
            );
          }

          return (
            <g key={`label-${i}`} transform={`translate(${result.x}, ${result.y}) rotate(${result.angle || 0})`}>
              <text
                textAnchor="middle" dominantBaseline="central"
                fill="#ffffff" fontSize={effectiveFontSize}
                fontFamily="Inter, system-ui, sans-serif" fontWeight="600"
                letterSpacing="0.05em" paintOrder="stroke"
                stroke="#0f172a" strokeWidth={strokeScale * 1.5} strokeLinejoin="round"
              >
                {label}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
});

export default SvgCanvas;
