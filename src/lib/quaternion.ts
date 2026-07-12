export interface Quat {
  w: number;
  x: number;
  y: number;
  z: number;
}

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export function quatConjugate(q: Quat): Quat {
  return { w: q.w, x: -q.x, y: -q.y, z: -q.z };
}

export function quatNormalize(q: Quat): Quat {
  const mag = Math.sqrt(q.w * q.w + q.x * q.x + q.y * q.y + q.z * q.z);
  if (mag < 1e-10) return { w: 1, x: 0, y: 0, z: 0 };
  return { w: q.w / mag, x: q.x / mag, y: q.y / mag, z: q.z / mag };
}

export function quatMultiply(a: Quat, b: Quat): Quat {
  return {
    w: a.w * b.w - a.x * b.x - a.y * b.y - a.z * b.z,
    x: a.w * b.x + a.x * b.w + a.y * b.z - a.z * b.y,
    y: a.w * b.y - a.x * b.z + a.y * b.w + a.z * b.x,
    z: a.w * b.z + a.x * b.y - a.y * b.x + a.z * b.w,
  };
}

export function rotateVec3(q: Quat, v: Vec3): Vec3 {
  const p: Quat = { w: 0, x: v.x, y: v.y, z: v.z };
  const qConj = quatConjugate(q);
  const result = quatMultiply(quatMultiply(q, p), qConj);
  return { x: result.x, y: result.y, z: result.z };
}

export function slerp(a: Quat, b: Quat, t: number): Quat {
  let dot = a.w * b.w + a.x * b.x + a.y * b.y + a.z * b.z;

  // If dot is negative, negate one quaternion to take the shorter path
  let bAdj = b;
  if (dot < 0) {
    bAdj = { w: -b.w, x: -b.x, y: -b.y, z: -b.z };
    dot = -dot;
  }

  // If quaternions are very close, use linear interpolation
  if (dot > 0.9995) {
    return quatNormalize({
      w: a.w + t * (bAdj.w - a.w),
      x: a.x + t * (bAdj.x - a.x),
      y: a.y + t * (bAdj.y - a.y),
      z: a.z + t * (bAdj.z - a.z),
    });
  }

  const theta = Math.acos(dot);
  const sinTheta = Math.sin(theta);
  const wa = Math.sin((1 - t) * theta) / sinTheta;
  const wb = Math.sin(t * theta) / sinTheta;

  return {
    w: wa * a.w + wb * bAdj.w,
    x: wa * a.x + wb * bAdj.x,
    y: wa * a.y + wb * bAdj.y,
    z: wa * a.z + wb * bAdj.z,
  };
}

export function quatToEuler(q: Quat): { roll: number, pitch: number, yaw: number } {
  // Roll (x-axis rotation)
  const sinr_cosp = 2 * (q.w * q.x + q.y * q.z);
  const cosr_cosp = 1 - 2 * (q.x * q.x + q.y * q.y);
  const roll = Math.atan2(sinr_cosp, cosr_cosp);

  // Pitch (y-axis rotation)
  const sinp = 2 * (q.w * q.y - q.z * q.x);
  let pitch;
  if (Math.abs(sinp) >= 1)
    pitch = (Math.PI / 2) * Math.sign(sinp); // use 90 degrees if out of range
  else
    pitch = Math.asin(sinp);

  // Yaw (z-axis rotation)
  const siny_cosp = 2 * (q.w * q.z + q.x * q.y);
  const cosy_cosp = 1 - 2 * (q.y * q.y + q.z * q.z);
  const yaw = Math.atan2(siny_cosp, cosy_cosp);

  return { roll, pitch, yaw };
}
