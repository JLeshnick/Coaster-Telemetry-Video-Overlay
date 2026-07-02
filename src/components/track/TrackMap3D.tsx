import { useEffect, useRef, memo } from 'react';
import Plotly from 'plotly.js-dist-min';
import createPlotlyComponent from 'react-plotly.js/factory';
import { useTelemetryStore } from '@/stores/useTelemetryStore';
import { usePlaybackStore } from '@/stores/usePlaybackStore';

const Plot = createPlotlyComponent(Plotly);

interface Props {
  colorBy: 'speed' | 'gForce';
  fullHeight?: boolean;
}

export const TrackMap3D = memo(function TrackMap3D({ colorBy, fullHeight }: Props) {
  const { trackPoints } = useTelemetryStore();
  const divRef = useRef<HTMLDivElement | null>(null);
  const markerUpdateRef = useRef<number>(0);
  const prevClosestRef = useRef(-1);
  const plotHeight = fullHeight ? Math.max(400, window.innerHeight - 80) : 320;

  useEffect(() => {
    prevClosestRef.current = -1;

    const loop = () => {
      if (divRef.current && trackPoints.length) {
        const video = document.querySelector('video');
        const activeTime = video ? video.currentTime : usePlaybackStore.getState().currentTime;
        const syncOffset = usePlaybackStore.getState().syncOffset;
        const telemetryTime = Math.max(0, activeTime - syncOffset);

        let closest = 0;
        let minDiff = Infinity;
        for (let i = 0; i < trackPoints.length; i++) {
          const diff = Math.abs(trackPoints[i].t - telemetryTime);
          if (diff < minDiff) { minDiff = diff; closest = i; }
        }

        // Only restyle when the marker moves to a new point — avoids fighting user drags
        if (closest !== prevClosestRef.current) {
          prevClosestRef.current = closest;
          const p = trackPoints[closest];
          try {
            Plotly.restyle(divRef.current, {
              x: [[p.x]],
              y: [[p.y]],
              z: [[p.z]],
            } as Partial<Plotly.Data>, [1]);
          } catch {
            // Chart not yet initialized
          }
        }
      }

      markerUpdateRef.current = requestAnimationFrame(loop);
    };

    markerUpdateRef.current = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(markerUpdateRef.current);
  }, [trackPoints]);

  if (!trackPoints.length) {
    return (
      <div className="flex items-center justify-center text-white/30 text-sm" style={{ height: plotHeight }}>
        No GPS track data — requires Location.csv or WatchLocation.csv
      </div>
    );
  }

  const xs = trackPoints.map((p) => p.x);
  const ys = trackPoints.map((p) => p.y);
  const zs = trackPoints.map((p) => p.z);
  const colorValues = trackPoints.map((p) => (colorBy === 'speed' ? p.speed : p.gForce) ?? 0);

  const colorscale: [number, string][] =
    colorBy === 'speed'
      ? [[0, '#1e3a5f'], [0.5, '#4ade80'], [1, '#f97316']]
      : [[0, '#1e3a5f'], [0.5, '#22d3ee'], [1, '#f87171']];

  const trackTrace: Plotly.Data = {
    type: 'scatter3d',
    mode: 'lines',
    x: xs, y: ys, z: zs,
    line: { width: 4, color: colorValues, colorscale } as unknown as Plotly.ScatterLine,
  };

  const markerTrace: Plotly.Data = {
    type: 'scatter3d',
    mode: 'markers',
    x: [xs[0]], y: [ys[0]], z: [zs[0]],
    marker: { size: 10, color: '#f87171' },
  };

  return (
    <div style={{ width: '100%', height: plotHeight }}>
      <Plot
        onInitialized={(_, div) => { divRef.current = div as HTMLDivElement; }}
        data={[trackTrace, markerTrace]}
        layout={{
          paper_bgcolor: 'transparent',
          plot_bgcolor: 'transparent',
          scene: {
            bgcolor: 'rgba(0,0,0,0)',
            xaxis: { showgrid: false, zeroline: false, showticklabels: false },
            yaxis: { showgrid: false, zeroline: false, showticklabels: false },
            zaxis: { showgrid: false, zeroline: false, showticklabels: false },
            camera: { eye: { x: 1.5, y: 1.5, z: 1 } },
          },
          margin: { l: 0, r: 0, t: 0, b: 0 },
          showlegend: false,
        }}
        config={{ displayModeBar: false, responsive: true, scrollZoom: true }}
        style={{ width: '100%', height: plotHeight }}
        useResizeHandler
      />
    </div>
  );
});
