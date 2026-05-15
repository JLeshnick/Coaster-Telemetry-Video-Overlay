import Papa from 'papaparse';

export interface DataPoint {
  t: number; 
  val?: number; // G-force
  spd?: number; // Speed in mph
  alt?: number; // Altitude in ft
  track_x?: number;
  track_y?: number;
  hr?: number; // Heart Rate
}

export interface TelemetryData {
  accel: DataPoint[];
  loc: DataPoint[];
  baro: DataPoint[];
  hr: DataPoint[];
  merged: DataPoint[];
  chartData: DataPoint[];
}

export function parseCSVData(
  accCsv: string,
  locCsv: string,
  barCsv?: string,
  hrCsv?: string
): Promise<TelemetryData> {
  return new Promise((resolve, reject) => {
    try {
      const normalizeRow = (row: any) => {
        const norm: any = {};
        for (const key in row) {
          const normKey = key.trim().toLowerCase().replace(/[^a-z0-9_]/g, '');
          norm[normKey] = row[key];
        }
        return norm;
      };

      const accRaw = Papa.parse<any>(accCsv, { header: true, dynamicTyping: true, skipEmptyLines: true }).data.map(normalizeRow);
      const locRaw = Papa.parse<any>(locCsv, { header: true, dynamicTyping: true, skipEmptyLines: true }).data.map(normalizeRow);
      const barRaw = barCsv ? Papa.parse<any>(barCsv, { header: true, dynamicTyping: true, skipEmptyLines: true }).data.map(normalizeRow) : [];
      const hrRaw = hrCsv ? Papa.parse<any>(hrCsv, { header: true, dynamicTyping: true, skipEmptyLines: true }).data.map(normalizeRow) : [];

      // Helper to extract time
      const getTime = (row: any) => {
        let val;
        // normKeys might be just 'time', 'loggingtime', 'timestamp', 'seconds_elapsed'
        if (row['time'] !== undefined) val = row['time'];
        else if (row['loggingtime'] !== undefined) val = row['loggingtime'];
        else if (row['timestamp'] !== undefined) val = row['timestamp'];
        else if (row['seconds_elapsed'] !== undefined) val = row['seconds_elapsed'];
        else if (row['secondselapsed'] !== undefined) val = row['secondselapsed'];
        else val = Object.values(row)[0];
        
        let t = Number(val);
        if (isNaN(t) && typeof val === 'string') {
           if (val.includes(':')) {
             const parts = val.split(':').map(Number);
             if (parts.length === 2 && !isNaN(parts[0]) && !isNaN(parts[1])) {
               t = parts[0] * 60 + parts[1];
             } else if (parts.length === 3 && !isNaN(parts[0]) && !isNaN(parts[1]) && !isNaN(parts[2])) {
               t = parts[0] * 3600 + parts[1] * 60 + parts[2];
             } else {
               t = new Date(val).getTime() / 1000;
             }
           } else {
             t = new Date(val).getTime() / 1000;
           }
        }

        if (isNaN(t)) {
           return NaN;
        }
        
        if (t > 1e14) t /= 1e6; // microsecond timestamp fallback
        else if (t > 1e11) t /= 1000; // millisecond timestamp fallback
        return t;
      };

      // Find global minimum time to align all data traces
      let minTimes: number[] = [];
      const addMinTime = (dataRaw: any[]) => {
         for(let i=0; i<dataRaw.length; i++) {
            let t = getTime(dataRaw[i]);
            if (!isNaN(t)) {
               minTimes.push(t);
               break;
            }
         }
      };
      
      addMinTime(accRaw);
      addMinTime(locRaw);
      addMinTime(barRaw);
      addMinTime(hrRaw);

      let globalT0 = 0;
      if (minTimes.length > 0) {
        globalT0 = Math.min(...minTimes);
      }

      // 1. Process Accelerometer
      let accData: DataPoint[] = [];
      if (accRaw.length > 0) {
        let baseline = 0;
        
        const getAccelCol = (row: any, suffix: string) => {
            for (let key of Object.keys(row)) {
               if (key.endsWith(suffix) || key === suffix) return row[key] || 0;
            }
            return 0;
        };

        // Simple Tare with first 100 points
        const numBaseline = Math.min(accRaw.length, 100);
        for(let i = 0; i < numBaseline; i++) {
            const x = getAccelCol(accRaw[i], 'x');
            const y = getAccelCol(accRaw[i], 'y');
            const z = getAccelCol(accRaw[i], 'z');
            baseline += Math.sqrt(x*x + y*y + z*z);
        }
        baseline = numBaseline > 0 ? baseline / numBaseline : 9.81;

        accData = accRaw.map((row: any) => {
          const x = getAccelCol(row, 'x');
          const y = getAccelCol(row, 'y');
          const z = getAccelCol(row, 'z');
          const rawMag = Math.sqrt(x*x + y*y + z*z);
          return {
            t: getTime(row) - globalT0,
            val: (rawMag - baseline) / 9.81
          };
        }).filter((d) => !isNaN(d.t) && !isNaN(d.val as number));
        
        // Basic smoothing block
        const windowSize = 10;
        for (let i = windowSize; i < accData.length - windowSize; i++) {
           let sum = 0;
           for (let j = -windowSize; j <= windowSize; j++) {
               sum += (accData[i+j].val || 0);
           }
           accData[i].val = sum / (windowSize * 2 + 1);
        }
      }

      // 2. Process Location
      let locData: DataPoint[] = [];
      if (locRaw.length > 0) {
        const getCol = (row: any, names: string[]) => {
          for (let key of Object.keys(row)) {
            if (names.some(n => key.includes(n))) return row[key];
          }
          return 0;
        };

        const lat0 = getCol(locRaw[0], ['lat']);
        const lon0 = getCol(locRaw[0], ['lon', 'lng']);
        const alt0 = getCol(locRaw[0], ['alt']) || 0;
        const R = 6371000;

        locData = locRaw.map((row: any) => {
          let speedVal = getCol(row, ['speed', 'vel', 'spd']);
          let spd = speedVal && speedVal > 0 ? speedVal * 2.237 : 0; // ms to mph
          let latVal = getCol(row, ['lat']);
          let lonVal = getCol(row, ['lon', 'lng']);
          let altVal = getCol(row, ['alt']);
          let track_x = (lonVal - lon0) * (Math.PI/180) * Math.cos(lat0 * Math.PI/180) * R;
          let track_y = (latVal - lat0) * (Math.PI/180) * R;
          return {
            t: getTime(row) - globalT0,
            spd: !isNaN(spd) ? spd : 0,
            alt: ((altVal || alt0) - alt0) * 3.28084, // Meters to ft
            track_x: !isNaN(track_x) ? track_x : 0,
            track_y: !isNaN(track_y) ? track_y : 0,
          };
        }).filter((d) => !isNaN(d.t));
      }

      // 3. Process Barometer
      let barData: DataPoint[] = [];
      if (barRaw.length > 0) {
        const getCol = (row: any, names: string[]) => {
          for (let key of Object.keys(row)) {
            if (names.some(n => key.includes(n))) return row[key];
          }
          return 0;
        };
        const initialAlt = getCol(barRaw[0], ['alt']) || 0;

        barData = barRaw.map((row: any) => {
            return {
                t: getTime(row) - globalT0,
                alt: (getCol(row, ['alt']) - initialAlt) * 3.28084
            }
        }).filter((d) => !isNaN(d.t));
      } else if (locData.length > 0) {
          // fallback to location altitude
          barData = locData.map(d => ({ t: d.t, alt: d.alt || 0 }));
      }

      // 3.5. Process Heart Rate
      let hrData: DataPoint[] = [];
      if (hrRaw.length > 0) {
        const getCol = (row: any, names: string[]) => {
          for (let key of Object.keys(row)) {
            if (names.some(n => key.includes(n))) return row[key];
          }
          return 0;
        };
        hrData = hrRaw.map((row: any) => {
             return {
                 t: getTime(row) - globalT0,
                 hr: Number(getCol(row, ['heart', 'hr']) || 0)
             }
        }).filter((d) => !isNaN(d.t) && d.hr !== 0);
      }

      // 4. Merge into a uniform timeline
      // Max time
      let maxT = Math.max(
          accData.length > 0 ? accData[accData.length - 1].t : 0,
          locData.length > 0 ? locData[locData.length - 1].t : 0,
          barData.length > 0 ? barData[barData.length - 1].t : 0,
          hrData.length > 0 ? hrData[hrData.length - 1].t : 0
      );

      // SAFETY: Cap duration at 2 hours (7200s) to prevent browser-killing allocations
      if (maxT > 7200) {
          console.warn("Telemetry duration exceeds 2 hours. Truncating.");
          maxT = 7200;
      }

      const merged: DataPoint[] = [];
      const dt = 0.1; // 10Hz interpolation for HUD accuracy

      const interpolate = (
        arr: DataPoint[],
        key: keyof DataPoint,
        t: number,
        indexRef: { i: number },
      ) => {
        if (arr.length === 0) return 0;
        if (t <= arr[0].t) return arr[0][key] || 0;
        if (t >= arr[arr.length - 1].t) return arr[arr.length - 1][key] || 0;

        while (indexRef.i < arr.length && arr[indexRef.i].t < t) {
          indexRef.i++;
        }
        if (indexRef.i >= arr.length) indexRef.i = arr.length - 1;

        const i = indexRef.i;
        const p1 = arr[i - 1] || arr[0];
        const p2 = arr[i];
        const span = p2.t - p1.t || 1;
        const ratio = (t - p1.t) / span;
        const v1 = (p1[key] as number) || 0;
        const v2 = (p2[key] as number) || 0;
        return v1 + ratio * (v2 - v1);
      };

      const refAcc = { i: 0 };
      const refLoc = {i: 0};
      const refBar = {i: 0};
      const refHr = {i: 0};

      // We generate the full 10Hz data for the HUD and data tracking
      for (let t = 0; t <= maxT; t += dt) {
          merged.push({
              t: Math.round(t * 10) / 10,
              val: interpolate(accData, 'val', t, refAcc) as number,
              spd: interpolate(locData, 'spd', t, refLoc) as number,
              alt: interpolate(barData, 'alt', t, refBar) as number,
              hr: interpolate(hrData, 'hr', t, refHr) as number,
              track_x: interpolate(locData, 'track_x', t, {i: refLoc.i}) as number,
              track_y: interpolate(locData, 'track_y', t, {i: refLoc.i}) as number,
          });
      }

      // 5. Downsample for visualizations (Recharts and Plotly)
      // If we have more than 2000 points, take every Nth point for the chart
      const chartData = merged.length > 2000 
  ? [merged[0], ...merged.filter((_, i) => i > 0 && i % Math.ceil(merged.length / 2000) === 0)]
  : merged;

      resolve({
         accel: accData,
         loc: locData,
         baro: barData,
         hr: hrData,
         merged: merged,
         chartData: chartData // New field for UI performance
      });

    } catch (e) {
      reject(e);
    }
  });
}
