import { describe, it, expect } from 'vitest';
import { quatConjugate, quatNormalize, quatMultiply, rotateVec3, slerp } from '../quaternion';

describe('quaternion', () => {
  it('should conjugate correctly', () => {
    const q = { w: 1, x: 2, y: 3, z: 4 };
    expect(quatConjugate(q)).toEqual({ w: 1, x: -2, y: -3, z: -4 });
  });

  it('should normalize correctly', () => {
    const q = { w: 2, x: 0, y: 0, z: 0 };
    expect(quatNormalize(q)).toEqual({ w: 1, x: 0, y: 0, z: 0 });
    
    const zero = { w: 0, x: 0, y: 0, z: 0 };
    expect(quatNormalize(zero)).toEqual({ w: 1, x: 0, y: 0, z: 0 });
  });

  it('should multiply correctly', () => {
    const q1 = { w: 1, x: 0, y: 0, z: 0 };
    const q2 = { w: 0, x: 1, y: 0, z: 0 };
    expect(quatMultiply(q1, q2)).toEqual({ w: 0, x: 1, y: 0, z: 0 });
  });

  it('should rotate Vec3 correctly', () => {
    const q = { w: 0.70710678, x: 0, y: 0.70710678, z: 0 }; // 90 deg rotation around Y
    const v = { x: 1, y: 0, z: 0 };
    const rotated = rotateVec3(q, v);
    // Rotating [1,0,0] by 90deg around Y gives [0,0,-1]
    expect(rotated.x).toBeCloseTo(0);
    expect(rotated.y).toBeCloseTo(0);
    expect(rotated.z).toBeCloseTo(-1);
  });

  it('should slerp correctly', () => {
    const q1 = { w: 1, x: 0, y: 0, z: 0 };
    const q2 = { w: 0, x: 1, y: 0, z: 0 };
    const mid = slerp(q1, q2, 0.5);
    expect(mid.w).toBeCloseTo(0.70710678);
    expect(mid.x).toBeCloseTo(0.70710678);
    expect(mid.y).toBe(0);
    expect(mid.z).toBe(0);
  });
});
