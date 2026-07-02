export const MPS_TO_MPH = 2.23694;
export const METERS_TO_FEET = 3.28084;
export const EARTH_RADIUS_M = 6371000;

export function latLonToXY(
  lat: number,
  lon: number,
  originLat: number,
  originLon: number,
): [number, number] {
  const dLat = (lat - originLat) * (Math.PI / 180);
  const dLon = (lon - originLon) * (Math.PI / 180);
  const x = dLon * Math.cos(originLat * (Math.PI / 180)) * EARTH_RADIUS_M;
  const y = dLat * EARTH_RADIUS_M;
  return [x, y];
}
