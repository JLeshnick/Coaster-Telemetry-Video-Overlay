import type { TelemetryFrame, ChartPoint } from './types';

export interface DetectedPeak {
  metric: 'gForce' | 'altitude' | 'speed';
  time: number;
  value: number;
  label: string;
}

// Find the most prominent peak of a metric in the first `windowS` seconds
function findFirstPeak(
  data: Array<{ t: number; val: number | null }>,
  windowS: number,
  minValue: number,
): { t: number; value: number } | null {
  const inWindow = data.filter((p) => p.t <= windowS && p.val !== null);
  if (inWindow.length < 5) return null;

  for (let i = 2; i < inWindow.length - 2; i++) {
    const p = inWindow[i];
    const val = p.val ?? 0;
    
    if (val >= minValue) {
      // Check if it's a prominent local maximum in a 5-point window
      const isPeak =
        val > (inWindow[i - 1].val ?? 0) &&
        val > (inWindow[i - 2].val ?? 0) &&
        val > (inWindow[i + 1].val ?? 0) &&
        val > (inWindow[i + 2].val ?? 0);
      
      if (isPeak) {
        return { t: p.t, value: val };
      }
    }
  }
  return null;
}

export function detectAutoSyncPeaks(chartData: ChartPoint[]): DetectedPeak[] {
  const peaks: DetectedPeak[] = [];

  // First big G-spike (launch moment) — look in first 120 seconds
  const gData = chartData.map((p) => ({ t: p.t, val: p.gForce }));
  const gPeak = findFirstPeak(gData, 120, 2.5);
  if (gPeak) {
    peaks.push({
      metric: 'gForce',
      time: gPeak.t,
      value: gPeak.value,
      label: `G-spike ${gPeak.value.toFixed(1)}G at ${gPeak.t.toFixed(1)}s`,
    });
  }

  // Highest altitude point (top of lift hill)
  const altData = chartData.map((p) => ({ t: p.t, val: p.altitude }));
  const maxAlt = altData.reduce<{ t: number; value: number } | null>((best, p) => {
    if (p.val === null) return best;
    if (!best || p.val > best.value) return { t: p.t, value: p.val };
    return best;
  }, null);
  if (maxAlt) {
    peaks.push({
      metric: 'altitude',
      time: maxAlt.t,
      value: maxAlt.value,
      label: `Peak altitude ${Math.round(maxAlt.value)}ft at ${maxAlt.t.toFixed(1)}s`,
    });
  }

  // Highest speed point
  const speedData = chartData.map((p) => ({ t: p.t, val: p.speed }));
  const maxSpeed = speedData.reduce<{ t: number; value: number } | null>((best, p) => {
    if (p.val === null) return best;
    if (!best || p.val > best.value) return { t: p.t, value: p.val };
    return best;
  }, null);
  if (maxSpeed) {
    peaks.push({
      metric: 'speed',
      time: maxSpeed.t,
      value: maxSpeed.value,
      label: `Top speed ${Math.round(maxSpeed.value)} mph at ${maxSpeed.t.toFixed(1)}s`,
    });
  }

  return peaks;
}
