import { useEffect, useRef, memo } from 'react';
import Plotly from 'plotly.js-dist-min';
import { useTelemetryStore } from '@/stores/useTelemetryStore';
import { usePlaybackStore } from '@/stores/usePlaybackStore';

interface Props {
  colorBy: 'speed' | 'gForce';
  viewMode?: '3d' | 'top' | 'side';
  fullHeight?: boolean;
  videoRef: React.RefObject<HTMLVideoElement | null>;
}

const getCameraForViewMode = (mode: '3d' | 'top' | 'side') => {
  switch (mode) {
    case 'top':
      return {
        eye: { x: 0, y: 0.0001, z: 2.8 },
        up: { x: 0, y: 1, z: 0 },
        projection: { type: 'orthographic' },
      };
    case 'side':
      return {
        eye: { x: 0, y: -2.8, z: 0.0001 },
        up: { x: 0, y: 0, z: 1 },
        projection: { type: 'orthographic' },
      };
    case '3d':
    default:
      return {
        eye: { x: 1.3, y: -1.5, z: 1.1 },
        up: { x: 0, y: 0, z: 1 },
        projection: { type: 'perspective' },
      };
  }
};

export const TrackMap3D = memo(function TrackMap3D({ colorBy, viewMode = '3d', fullHeight: _fullHeight, videoRef }: Props) {
  const trackPoints = useTelemetryStore((s) => s.trackPoints);
  const divRef = useRef<HTMLDivElement | null>(null);
  const markerUpdateRef = useRef<number>(0);
  const prevClosestRef = useRef(-1);
  const userCameraRef = useRef<any>(null);
  const prevViewModeRef = useRef<string>(viewMode);

  // If viewMode preset changes (user clicked 3D, Top, Side), update target camera
  if (prevViewModeRef.current !== viewMode) {
    userCameraRef.current = getCameraForViewMode(viewMode);
    prevViewModeRef.current = viewMode;
  }

  // Live playhead marker update loop
  useEffect(() => {
    prevClosestRef.current = -1;

    const loop = () => {
      if (divRef.current && trackPoints.length) {
        const video = videoRef.current;
        const activeTime = video ? video.currentTime : usePlaybackStore.getState().currentTime;
        const syncOffset = usePlaybackStore.getState().syncOffset;
        const telemetryTime = Math.max(0, activeTime - syncOffset);

        let lo = 0;
        let hi = trackPoints.length - 1;
        while (lo < hi) {
          const mid = (lo + hi) >> 1;
          if (trackPoints[mid].t < telemetryTime) lo = mid + 1;
          else hi = mid;
        }
        let closest = lo;
        if (lo > 0 && Math.abs(trackPoints[lo - 1].t - telemetryTime) < Math.abs(trackPoints[lo].t - telemetryTime)) {
          closest = lo - 1;
        }

        // Only restyle when the marker moves to a new point — avoids fighting user drags
        if (closest !== prevClosestRef.current) {
          prevClosestRef.current = closest;
          const p = trackPoints[closest];
          try {
            const el = divRef.current as any;
            if (el?.layout?.scene?.camera) {
              userCameraRef.current = { ...el.layout.scene.camera };
            }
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
    };

    const tick = () => {
      const playing = usePlaybackStore.getState().isPlaying;
      loop();
      if (!playing) {
        markerUpdateRef.current = 0;
        return;
      }
      markerUpdateRef.current = requestAnimationFrame(tick);
    };

    markerUpdateRef.current = requestAnimationFrame(tick);
    const unsub = usePlaybackStore.subscribe((state, prev) => {
      if (state.currentTime !== prev.currentTime || state.isPlaying !== prev.isPlaying || state.syncOffset !== prev.syncOffset) {
        if (!state.isPlaying) loop();
        else if (!markerUpdateRef.current) markerUpdateRef.current = requestAnimationFrame(tick);
      }
    });
    return () => {
      unsub();
      if (markerUpdateRef.current) cancelAnimationFrame(markerUpdateRef.current);
    };
  }, [trackPoints, videoRef]);

  // Initial plot rendering & view updates
  useEffect(() => {
    if (!divRef.current || !trackPoints.length) return;

    const xs = trackPoints.map((p) => p.x);
    const ys = trackPoints.map((p) => p.y);
    const zs = trackPoints.map((p) => p.z);
    const colorValues = trackPoints.map((p) => (colorBy === 'speed' ? p.speed : p.gForce) ?? 0);

    const colorscale: [number, string][] =
      colorBy === 'speed'
        ? [[0, '#1e3a5f'], [0.5, '#4ade80'], [1, '#f97316']]
        : [[0, '#1e3a5f'], [0.5, '#22d3ee'], [1, '#f87171']];

    const trackTrace = {
      type: 'scatter3d',
      mode: 'lines',
      x: xs, y: ys, z: zs,
      line: { width: 5, color: colorValues, colorscale },
    };

    const markerTrace = {
      type: 'scatter3d',
      mode: 'markers',
      x: [xs[0]], y: [ys[0]], z: [zs[0]],
      marker: { size: 10, color: '#f87171' },
    };

    const activeCamera = userCameraRef.current || getCameraForViewMode(viewMode);

    Plotly.react(
      divRef.current,
      [trackTrace, markerTrace],
      {
        paper_bgcolor: 'transparent',
        plot_bgcolor: 'transparent',
        uirevision: 'user-camera-locked',
        scene: {
          uirevision: 'user-camera-locked',
          bgcolor: 'rgba(0,0,0,0)',
          xaxis: { showgrid: false, zeroline: false, showticklabels: false },
          yaxis: { showgrid: false, zeroline: false, showticklabels: false },
          zaxis: { showgrid: false, zeroline: false, showticklabels: false },
          camera: activeCamera,
          aspectmode: 'data',
        },
        margin: { l: 0, r: 0, t: 0, b: 0 },
        showlegend: false,
      },
      { displayModeBar: false, responsive: true, scrollZoom: true }
    ).then(() => {
      const el = divRef.current as any;
      if (el && el.on) {
        if (el.removeAllListeners) el.removeAllListeners('plotly_relayout');
        el.on('plotly_relayout', (eventData: any) => {
          if (eventData && eventData['scene.camera']) {
            userCameraRef.current = { ...eventData['scene.camera'] };
          } else if (el.layout?.scene?.camera) {
            userCameraRef.current = { ...el.layout.scene.camera };
          }
        });
      }
    });
  }, [trackPoints, colorBy, viewMode]);
  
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
    return () => {
      observer.disconnect();
      try { Plotly.purge(container); } catch { /* chart may already be gone */ }
    };
  }, []);

  if (!trackPoints.length) {
    return (
      <div className="flex items-center justify-center text-white/30 text-sm h-full">
        No GPS track data — requires Location.csv or WatchLocation.csv
      </div>
    );
  }

  return (
    <div style={{ width: '100%', height: '100%' }}>
      <div
        ref={divRef}
        style={{ width: '100%', height: '100%' }}
      />
    </div>
  );
});
