import { useState } from 'react';
import { EXAMPLE_WKT, EXAMPLE_LABEL, EXAMPLE_FONT_SIZE } from '../data/exampleWkt';

export default function InputPanel({ onProcess, isProcessing }) {
  const [label, setLabel] = useState(EXAMPLE_LABEL);
  const [fontSize, setFontSize] = useState(EXAMPLE_FONT_SIZE);
  const [wktText, setWktText] = useState(EXAMPLE_WKT);
  const [error, setError] = useState(null);

  const handleSubmit = (e) => {
    e.preventDefault();
    setError(null);

    if (!label.trim()) {
      setError('Please enter a river name/tag.');
      return;
    }
    if (fontSize < 4 || fontSize > 200) {
      setError('Font size must be between 4 and 200 pt.');
      return;
    }
    if (!wktText.trim()) {
      setError('Please enter WKT polygon coordinates.');
      return;
    }

    onProcess({ label: label.trim(), fontSize, wktText: wktText.trim() });
  };

  const handleLoadExample = () => {
    setLabel(EXAMPLE_LABEL);
    setFontSize(EXAMPLE_FONT_SIZE);
    setWktText(EXAMPLE_WKT);
    setError(null);
  };

  const handleClear = () => {
    setLabel('');
    setFontSize(12);
    setWktText('');
    setError(null);
  };

  return (
    <form onSubmit={handleSubmit} className="flex flex-col h-full">
      {/* Header */}
      <div className="px-5 py-4 border-b border-slate-700/50">
        <h1 className="text-lg font-semibold text-white tracking-tight">
          River Labeling Tool
        </h1>
        <p className="text-xs text-slate-400 mt-1">
          Place text labels inside river polygon geometries
        </p>
      </div>

      {/* Form Fields */}
      <div className="flex-1 overflow-y-auto px-5 py-4 space-y-5">
        {/* River Tag */}
        <div>
          <label className="block text-sm font-medium text-slate-300 mb-1.5">
            River Tag / Label
          </label>
          <input
            type="text"
            value={label}
            onChange={(e) => setLabel(e.target.value)}
            placeholder="e.g., ELBE"
            className="w-full px-3 py-2 bg-slate-800 border border-slate-600 rounded-lg text-white placeholder-slate-500 
                       focus:outline-none focus:ring-2 focus:ring-sky-500 focus:border-transparent
                       text-sm transition-all"
          />
        </div>

        {/* Font Size */}
        <div>
          <label className="block text-sm font-medium text-slate-300 mb-1.5">
            Font Size <span className="text-slate-500">({fontSize} pt)</span>
          </label>
          <div className="flex items-center gap-3">
            <input
              type="range"
              min="4"
              max="100"
              value={fontSize}
              onChange={(e) => setFontSize(Number(e.target.value))}
              className="flex-1 h-2 bg-slate-700 rounded-lg appearance-none cursor-pointer accent-sky-500"
            />
            <input
              type="number"
              min="4"
              max="200"
              value={fontSize}
              onChange={(e) => setFontSize(Number(e.target.value))}
              className="w-16 px-2 py-1.5 bg-slate-800 border border-slate-600 rounded-lg text-white text-sm text-center
                         focus:outline-none focus:ring-2 focus:ring-sky-500 focus:border-transparent"
            />
          </div>
        </div>

        {/* WKT Coordinates */}
        <div className="flex-1 flex flex-col min-h-0">
          <div className="flex items-center justify-between mb-1.5">
            <label className="block text-sm font-medium text-slate-300">
              Polygon Coordinates (WKT)
            </label>
            <span className="text-xs text-slate-500">
              {wktText ? `${wktText.length} chars` : ''}
            </span>
          </div>
          <textarea
            value={wktText}
            onChange={(e) => setWktText(e.target.value)}
            placeholder={`POLYGON((x1 y1, x2 y2, x3 y3, ...))`}
            spellCheck={false}
            className="flex-1 min-h-[200px] w-full px-3 py-2 bg-slate-800 border border-slate-600 rounded-lg text-white 
                       placeholder-slate-500 text-xs font-mono leading-relaxed resize-none
                       focus:outline-none focus:ring-2 focus:ring-sky-500 focus:border-transparent
                       transition-all"
          />
        </div>

        {/* Error Message */}
        {error && (
          <div className="px-3 py-2 bg-red-900/30 border border-red-700/50 rounded-lg text-red-400 text-sm">
            {error}
          </div>
        )}
      </div>

      {/* Actions */}
      <div className="px-5 py-4 border-t border-slate-700/50 space-y-2">
        <button
          type="submit"
          disabled={isProcessing}
          className="w-full py-2.5 bg-sky-600 hover:bg-sky-500 disabled:bg-slate-700 disabled:text-slate-500
                     text-white font-semibold rounded-lg text-sm transition-colors
                     focus:outline-none focus:ring-2 focus:ring-sky-500 focus:ring-offset-2 focus:ring-offset-slate-900"
        >
          {isProcessing ? (
            <span className="flex items-center justify-center gap-2">
              <svg className="animate-spin h-4 w-4" viewBox="0 0 24 24">
                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" fill="none" />
                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
              </svg>
              Processing...
            </span>
          ) : (
            'Place Label'
          )}
        </button>

        <div className="flex gap-2">
          <button
            type="button"
            onClick={handleLoadExample}
            className="flex-1 py-2 bg-slate-700 hover:bg-slate-600 text-slate-300 text-sm font-medium rounded-lg transition-colors"
          >
            Load Example
          </button>
          <button
            type="button"
            onClick={handleClear}
            className="flex-1 py-2 bg-slate-700 hover:bg-slate-600 text-slate-300 text-sm font-medium rounded-lg transition-colors"
          >
            Clear
          </button>
        </div>
      </div>
    </form>
  );
}
