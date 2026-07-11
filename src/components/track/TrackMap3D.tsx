import { useEffect, useRef, memo } from 'react';
import Plotly from 'plotly.js-dist-min';
import { useTelemetryStore } from '@/stores/useTelemetryStore';
import { usePlaybackStore } from '@/stores/usePlaybackStore';

interface Props {
  colorBy: 'speed' | 'gForce';
  fullHeight?: boolean;
  videoRef: React.RefObject<HTMLVideoElement | null>;
}

export const TrackMap3D = memo(function TrackMap3D({ colorBy, fullHeight, videoRef }: Props) {
  const { trackPoints } = useTelemetryStore();
  const divRef = useRef<HTMLDivElement | null>(null);
  const markerUpdateRef = useRef<number>(0);
  const prevClosestRef = useRef(-1);

  // Live playhead marker update loop
  useEffect(() => {
    prevClosestRef.current = -1;

    const loop = () => {
      if (divRef.current && trackPoints.length) {
        const video = videoRef.current;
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
            } as any, [1]);
          } catch {
            // Chart not yet initialized
          }
        }
      }

      markerUpdateRef.current = requestAnimationFrame(loop);
    };

    markerUpdateRef.current = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(markerUpdateRef.current);
  }, [trackPoints, videoRef]);

  // Initial plot rendering
  useEffect(() => {
    if (!divRef.current || !trackPoints.length) return;

    const xs = trackPoints.map((p) => p.x);
    const ys = trackPoints.map((p) => p.y);
    const zs = trackPoints.map((p) => p.z);
    const colorValues = trackPoints.map((p) => (colorBy === 'speed' ? p.speed : p.gForce) ?? 0);

    // Compute centroid so camera always centers on the track, regardless of coordinate system.
    // Plotly's camera.center uses normalized scene coordinates (data range maps to [-0.5, 0.5]).
    const xMin = Math.min(...xs), xMax = Math.max(...xs);
    const yMin = Math.min(...ys), yMax = Math.max(...ys);
    const zMin = Math.min(...zs), zMax = Math.max(...zs);
    const maxRange = Math.max(xMax - xMin, yMax - yMin, zMax - zMin) || 1;
    const normCx = ((xMin + xMax) / 2 - (xMin + xMax) / 2) / maxRange; // always 0
    const normCy = ((yMin + yMax) / 2 - (yMin + yMax) / 2) / maxRange; // always 0
    const normCz = ((zMin + zMax) / 2 - (zMin + zMax) / 2) / maxRange; // always 0
    // These are always 0 because Plotly auto-centers per-axis — the real fix is aspectmode: 'data'
    void normCx; void normCy; void normCz;

    const colorscale: [number, string][] =
      colorBy === 'speed'
        ? [[0, '#1e3a5f'], [0.5, '#4ade80'], [1, '#f97316']]
        : [[0, '#1e3a5f'], [0.5, '#22d3ee'], [1, '#f87171']];

    const trackTrace = {
      type: 'scatter3d',
      mode: 'lines',
      x: xs, y: ys, z: zs,
      line: { width: 4, color: colorValues, colorscale },
    };

    const markerTrace = {
      type: 'scatter3d',
      mode: 'markers',
      x: [xs[0]], y: [ys[0]], z: [zs[0]],
      marker: { size: 10, color: '#f87171' },
    };

    Plotly.react(
      divRef.current,
      [trackTrace, markerTrace],
      {
        paper_bgcolor: 'transparent',
        plot_bgcolor: 'transparent',
        scene: {
          bgcolor: 'rgba(0,0,0,0)',
          xaxis: { showgrid: false, zeroline: false, showticklabels: false },
          yaxis: { showgrid: false, zeroline: false, showticklabels: false },
          zaxis: { showgrid: false, zeroline: false, showticklabels: false },
          // aspectmode: 'data' auto-scales each axis to the data range, so the track fills the view.
          // Eye position is top-down slightly angled, center at origin (Plotly normalizes automatically).
          camera: {
            eye: { x: 0, y: -1.8, z: 1.5 },
            up: { x: 0, y: 0, z: 1 },
          },
          aspectmode: 'data',
        },
        margin: { l: 0, r: 0, t: 0, b: 0 },
        showlegend: false,
      },
      { displayModeBar: false, responsive: true, scrollZoom: true }
    );
  }, [trackPoints, colorBy]);
  
  // Handle container resizing (e.g. dragging split panel)
  useEffect(() => {
    if (!divRef.current) return;
    const container = divRef.current;
    const observer = new ResizeObserver(() => {
      try {
        Plotly.Plots.resize(container);
      } catch {
        // Chart not yet initialized
      }
    });
    observer.observe(container);
    return () => observer.disconnect();
  }, []);

  if (!trackPoints.length) {
    return (
      <div className="flex items-center justify-center text-white/30 text-sm h-full">
        No GPS track data — requires Location.csv or WatchLocation.csv
      </div>
    );
  }

  return (
    <div style={{ width: '100%', height: fullHeight ? '100%' : '100%' }}>
      <div
        ref={divRef}
        style={{ width: '100%', height: '100%' }}
      />
    </div>
  );
});
