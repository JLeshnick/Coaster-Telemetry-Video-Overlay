import { useEffect, useRef, memo } from 'react';
import Plotly from 'plotly.js-dist-min';
import createPlotlyComponent from 'react-plotly.js/factory';
import { useTelemetryStore } from '@/stores/useTelemetryStore';
import { usePlaybackStore } from '@/stores/usePlaybackStore';

const Plot = createPlotlyComponent(Plotly);

interface Props {
  colorBy: 'speed' | 'gForce';
}

export const TrackMap3D = memo(function TrackMap3D({ colorBy }: Props) {
  const { trackPoints } = useTelemetryStore();
  const divRef = useRef<HTMLDivElement | null>(null);
  const markerUpdateRef = useRef<number>(0);

  // Animate the position marker without re-rendering the full Plotly trace
  useEffect(() => {
    const loop = () => {
      if (!divRef.current || !trackPoints.length) {
        markerUpdateRef.current = requestAnimationFrame(loop);
        return;
      }
      const telemetryTime = usePlaybackStore.getState().getTelemetryTime();

      let closest = 0;
      let minDiff = Infinity;
      for (let i = 0; i < trackPoints.length; i++) {
        const diff = Math.abs(trackPoints[i].t - telemetryTime);
        if (diff < minDiff) { minDiff = diff; closest = i; }
      }

      const p = trackPoints[closest];
      if (p) {
        try {
          Plotly.restyle(divRef.current, {
            x: [[p.x]],
            y: [[p.y]],
            z: [[p.z]],
          } as Partial<Plotly.Data>, [1]);
        } catch {
          // Chart may not be initialized yet — ignore
        }
      }

      markerUpdateRef.current = requestAnimationFrame(loop);
    };

    markerUpdateRef.current = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(markerUpdateRef.current);
  }, [trackPoints]);

  if (!trackPoints.length) {
    return (
      <div className="flex items-center justify-center h-48 text-white/30 text-sm">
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
    marker: { size: 8, color: '#f87171' },
  };

  return (
    <div ref={divRef}>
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
        config={{ displayModeBar: false, responsive: true }}
        style={{ width: '100%', height: '100%' }}
        useResizeHandler
      />
    </div>
  );
});
