import { useEffect, useRef, memo } from 'react';
import Plot from 'react-plotly.js';
import { useTelemetryStore } from '@/stores/useTelemetryStore';
import { usePlaybackStore } from '@/stores/usePlaybackStore';

interface Props {
  colorBy: 'speed' | 'gForce';
}

export const TrackMap3D = memo(function TrackMap3D({ colorBy }: Props) {
  const { trackPoints } = useTelemetryStore();
  const divRef = useRef<HTMLDivElement>(null);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const plotRef = useRef<any>(null);
  const markerUpdateRef = useRef<number>(0);

  useEffect(() => {
    const loop = () => {
      if (!plotRef.current || !trackPoints.length) {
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
        // @ts-ignore
        window.Plotly?.restyle(plotRef.current, { 'x': [[p.x]], 'y': [[p.y]], 'z': [[p.z]] }, [1]);
      }
      markerUpdateRef.current = requestAnimationFrame(loop);
    };
    markerUpdateRef.current = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(markerUpdateRef.current);
  }, [trackPoints]);

  if (!trackPoints.length) {
    return (
      <div className="flex items-center justify-center h-48 text-white/30 text-sm">
        No GPS track data
      </div>
    );
  }

  const xs = trackPoints.map((p) => p.x);
  const ys = trackPoints.map((p) => p.y);
  const zs = trackPoints.map((p) => p.z);
  const colorValues = trackPoints.map((p) => (colorBy === 'speed' ? p.speed : p.gForce) ?? 0);

  const colorscale = colorBy === 'speed'
    ? [[0, '#1e3a5f'], [0.5, '#4ade80'], [1, '#f97316']] as [number, string][]
    : [[0, '#1e3a5f'], [0.5, '#22d3ee'], [1, '#f87171']] as [number, string][];

  const trackTrace = {
    type: 'scatter3d' as const,
    mode: 'lines' as const,
    x: xs, y: ys, z: zs,
    line: { width: 4, color: colorValues, colorscale },
  };

  const markerTrace = {
    type: 'scatter3d' as const,
    mode: 'markers' as const,
    x: [xs[0]], y: [ys[0]], z: [zs[0]],
    marker: { size: 8, color: '#f87171' },
  };

  return (
    <div ref={divRef} className="w-full">
      <Plot
        onInitialized={(_, div) => { plotRef.current = div; }}
        data={[trackTrace as Plotly.Data, markerTrace as Plotly.Data]}
        layout={{
          paper_bgcolor: 'transparent',
          plot_bgcolor: 'transparent',
          scene: {
            bgcolor: 'transparent',
            xaxis: { showgrid: false, zeroline: false, showticklabels: false },
            yaxis: { showgrid: false, zeroline: false, showticklabels: false },
            zaxis: { showgrid: false, zeroline: false, showticklabels: false },
            camera: { eye: { x: 1.5, y: 1.5, z: 1 } },
          },
          margin: { l: 0, r: 0, t: 0, b: 0 },
          showlegend: false,
        }}
        config={{ displayModeBar: false, responsive: true }}
        style={{ width: '100%', height: 280 }}
        useResizeHandler
      />
    </div>
  );
});
