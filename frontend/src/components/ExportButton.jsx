import { useState } from 'react';
import { downloadSvg, downloadPng } from '../utils/svgExport';

export default function ExportButton({ svgRef }) {
  const [showMenu, setShowMenu] = useState(false);

  const handleExportSvg = () => {
    if (svgRef?.current) {
      downloadSvg(svgRef.current, 'river-label.svg');
    }
    setShowMenu(false);
  };

  const handleExportPng = () => {
    if (svgRef?.current) {
      downloadPng(svgRef.current, 'river-label.png', 2);
    }
    setShowMenu(false);
  };

  const handleExportPngHd = () => {
    if (svgRef?.current) {
      downloadPng(svgRef.current, 'river-label-hd.png', 4);
    }
    setShowMenu(false);
  };

  return (
    <div className="relative">
      <button
        onClick={() => setShowMenu(s => !s)}
        className="px-3 py-1.5 bg-emerald-800/80 hover:bg-emerald-700 text-emerald-200 text-xs font-medium rounded-md backdrop-blur-sm transition-colors border border-emerald-700/50"
      >
        Export
      </button>

      {showMenu && (
        <>
          {/* Backdrop */}
          <div className="fixed inset-0 z-20" onClick={() => setShowMenu(false)} />

          {/* Dropdown */}
          <div className="absolute right-0 top-full mt-1 z-30 bg-slate-800 border border-slate-700 rounded-lg shadow-xl overflow-hidden min-w-[160px]">
            <button
              onClick={handleExportSvg}
              className="w-full px-4 py-2.5 text-left text-sm text-slate-200 hover:bg-slate-700 transition-colors flex items-center gap-2"
            >
              <svg className="w-4 h-4 text-sky-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
              </svg>
              SVG Vector
            </button>
            <button
              onClick={handleExportPng}
              className="w-full px-4 py-2.5 text-left text-sm text-slate-200 hover:bg-slate-700 transition-colors flex items-center gap-2"
            >
              <svg className="w-4 h-4 text-emerald-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
              </svg>
              PNG (2x)
            </button>
            <button
              onClick={handleExportPngHd}
              className="w-full px-4 py-2.5 text-left text-sm text-slate-200 hover:bg-slate-700 transition-colors flex items-center gap-2"
            >
              <svg className="w-4 h-4 text-violet-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
              </svg>
              PNG HD (4x)
            </button>
          </div>
        </>
      )}
    </div>
  );
}
