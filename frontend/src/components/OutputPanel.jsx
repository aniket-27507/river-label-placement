import SvgCanvas from './SvgCanvas';
import InfoBox from './InfoBox';

export default function OutputPanel({ polygons, label, fontSize, placementResults }) {
  return (
    <div className="flex flex-col h-full">
      {/* SVG Canvas */}
      <div className="flex-1 min-h-0 p-3">
        <SvgCanvas
          polygons={polygons}
          label={label}
          fontSize={fontSize}
          placementResults={placementResults}
        />
      </div>

      {/* Info Box - shown when there are results */}
      {placementResults && placementResults.length > 0 && (
        <div className="px-4 pb-3">
          <InfoBox results={placementResults} label={label} fontSize={fontSize} polygonCount={polygons?.length || 0} />
        </div>
      )}
    </div>
  );
}
