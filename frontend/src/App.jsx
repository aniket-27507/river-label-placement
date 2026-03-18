import { useState, useCallback, useEffect } from 'react';
import { Analytics } from '@vercel/analytics/react';
import InputPanel from './components/InputPanel';
import OutputPanel from './components/OutputPanel';
import { parseWKT } from './algorithm/wktParser';
import { placeLabel } from './algorithm/labelPlacer';

export default function App() {
  const [polygons, setPolygons] = useState([]);
  const [label, setLabel] = useState('');
  const [fontSize, setFontSize] = useState(12);
  const [placementResults, setPlacementResults] = useState(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [parseError, setParseError] = useState(null);
  const [sidebarOpen, setSidebarOpen] = useState(true);

  const handleProcess = useCallback(({ label: newLabel, fontSize: newFontSize, wktText }) => {
    setIsProcessing(true);
    setParseError(null);
    setPlacementResults(null);

    const { polygons: parsed, error } = parseWKT(wktText);

    if (error || parsed.length === 0) {
      setParseError(error || 'No valid polygons found in WKT data.');
      setPolygons([]);
      setIsProcessing(false);
      return;
    }

    setPolygons(parsed);
    setLabel(newLabel);
    setFontSize(newFontSize);

    setTimeout(() => {
      try {
        const results = placeLabel(parsed, newLabel, newFontSize);
        setPlacementResults(results);
      } catch (err) {
        console.error('Label placement error:', err);
        setParseError(`Placement algorithm error: ${err.message}`);
      }
      setIsProcessing(false);
    }, 50);
  }, []);

  // Keyboard shortcuts
  useEffect(() => {
    const handleKeyDown = (e) => {
      // Ctrl/Cmd + B: Toggle sidebar
      if ((e.ctrlKey || e.metaKey) && e.key === 'b') {
        e.preventDefault();
        setSidebarOpen(prev => !prev);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  return (
    <div className="h-screen flex flex-col bg-primary">
      {/* Top bar */}
      <header className="h-10 flex items-center justify-between px-4 bg-slate-900/80 border-b border-slate-800 shrink-0">
        <div className="flex items-center gap-2">
          <button
            onClick={() => setSidebarOpen(s => !s)}
            className="lg:hidden p-1 rounded hover:bg-slate-800 text-slate-400 hover:text-slate-200 transition-colors"
            title="Toggle sidebar"
          >
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" />
            </svg>
          </button>
          <div className="w-2 h-2 rounded-full bg-sky-500" />
          <span className="text-xs font-medium text-slate-400 tracking-wide uppercase">
            Axes Systems — River Labeling Tool
          </span>
        </div>
        <div className="hidden md:flex items-center gap-3 text-xs text-slate-500">
          <kbd className="px-1.5 py-0.5 bg-slate-800 border border-slate-700 rounded text-[10px]">Ctrl+B</kbd>
          <span>Toggle sidebar</span>
        </div>
      </header>

      {/* Main Content */}
      <div className="flex-1 flex min-h-0 relative">
        {/* Mobile overlay */}
        {sidebarOpen && (
          <div
            className="fixed inset-0 bg-black/50 z-20 lg:hidden"
            onClick={() => setSidebarOpen(false)}
          />
        )}

        {/* Left Panel - Input */}
        <div
          className={`
            fixed lg:static z-30 inset-y-0 left-0 top-10
            w-[380px] shrink-0 bg-surface border-r border-slate-700/50 flex flex-col
            transform transition-transform duration-300 ease-in-out
            ${sidebarOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0 lg:hidden'}
          `}
        >
          <InputPanel onProcess={handleProcess} isProcessing={isProcessing} />
        </div>

        {/* Right Panel - Output */}
        <div className="flex-1 min-w-0 flex flex-col">
          {parseError && (
            <div className="mx-4 mt-3 px-4 py-2 bg-red-900/30 border border-red-700/50 rounded-lg text-red-400 text-sm">
              {parseError}
            </div>
          )}
          <div className="flex-1 min-h-0">
            <OutputPanel
              polygons={polygons}
              label={label}
              fontSize={fontSize}
              placementResults={placementResults}
            />
          </div>
        </div>
      </div>
      <Analytics />
    </div>
  );
}
