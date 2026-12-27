/** Min/max over a numeric array without spreading into Math.max/Math.min. */
export function minMax(values: ArrayLike<number>): { min: number; max: number } | null {
  if (!values.length) return null;
  let min = values[0];
  let max = values[0];
  for (let i = 1; i < values.length; i++) {
    const v = values[i];
    if (v < min) min = v;
    if (v > max) max = v;
  }
  return { min, max };
}

export function maxFinite(values: ArrayLike<number>, fallback = 0): number {
  let max = -Infinity;
  let found = false;
  for (let i = 0; i < values.length; i++) {
    const v = values[i];
    if (typeof v === 'number' && isFinite(v)) {
      if (!found || v > max) max = v;
      found = true;
    }
  }
  return found ? max : fallback;
}

export function minFinite(values: ArrayLike<number>, fallback = 0): number {
  let min = Infinity;
  let found = false;
  for (let i = 0; i < values.length; i++) {
    const v = values[i];
    if (typeof v === 'number' && isFinite(v)) {
      if (!found || v < min) min = v;
      found = true;
    }
  }
  return found ? min : fallback;
}
