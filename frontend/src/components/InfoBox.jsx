export default function InfoBox({ results, label, fontSize, polygonCount }) {
  if (!results || results.length === 0) return null;

  return (
    <div className="bg-slate-800/50 border border-slate-700/50 rounded-lg px-4 py-3">
      <div className="flex items-center justify-between mb-2">
        <h3 className="text-xs font-semibold text-slate-400 uppercase tracking-wider">
          Placement Details — {results.length} {results.length > 1 ? 'labels' : 'label'} placed
        </h3>
      </div>

      <div className="space-y-2">
        {results.map((result, i) => (
          <div key={i} className="flex items-start gap-3 text-xs">
            {/* Polygon badge */}
            <span className="shrink-0 w-20 px-1.5 py-0.5 bg-sky-900/40 text-sky-400 rounded text-center border border-sky-800/40 font-medium">
              Part #{result.polygonIndex + 1}
            </span>

            {/* Details */}
            <div className="flex flex-wrap gap-x-4 gap-y-0.5 text-slate-400">
              <span>
                pos <span className="text-slate-200">({result.x.toFixed(1)}, {result.y.toFixed(1)})</span>
              </span>
              <span>
                rot <span className="text-slate-200">{(result.angle || 0).toFixed(1)}&deg;</span>
              </span>
              <span>
                radius <span className="text-slate-200">{(result.radius || 0).toFixed(1)}pt</span>
              </span>
              {result.adaptedFontSize && (
                <span className="text-amber-400">
                  font {result.adaptedFontSize.toFixed(1)}pt
                </span>
              )}
              <span className={result.isInside ? 'text-emerald-400' : 'text-amber-400'}>
                {result.isInside ? 'inside' : 'outside'}
              </span>
              {result.algorithm && (
                <span className="text-slate-500 italic">{result.algorithm}</span>
              )}
            </div>
          </div>
        ))}
      </div>

      {/* Shared text info */}
      {results[0]?.textWidth && (
        <div className="mt-2 pt-2 border-t border-slate-700/30 flex flex-wrap gap-x-4">
          <span className="text-xs">
            <span className="text-slate-500">Label: </span>
            <span className="text-slate-300">"{label}" at {fontSize}pt</span>
          </span>
          <span className="text-xs">
            <span className="text-slate-500">Text bbox: </span>
            <span className="text-slate-300">
              {results[0].textWidth.toFixed(1)} x {results[0].textHeight.toFixed(1)} pt
            </span>
          </span>
          {results.some(r => r.curvePathD) && (
            <span className="text-xs text-violet-400">curve-following enabled</span>
          )}
          {results.some(r => r.adaptedFontSize) && (
            <span className="text-xs text-amber-400">adaptive sizing active</span>
          )}
        </div>
      )}
    </div>
  );
}
