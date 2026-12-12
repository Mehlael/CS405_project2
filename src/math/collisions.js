import * as THREE from 'three';

const _diff = new THREE.Vector3();
const _seg = new THREE.Vector3();
const _m = new THREE.Vector3();

export function testSphereSphere(centerA, radiusA, centerB, radiusB) {
  const sumR = radiusA + radiusB;
  return centerA.distanceToSquared(centerB) < sumR * sumR;
}

export function testSegmentSphere(p0, p1, center, radius) {
  _seg.subVectors(p1, p0);
  _m.subVectors(p0, center);
  const a = _seg.dot(_seg);
  const rSq = radius * radius;

  if (a < 1e-10) {
    if (_m.dot(_m) <= rSq) {
      return { hit: true, t: 0, point: p0.clone() };
    }
    return null;
  }

  const c = _m.dot(_m) - rSq;
  if (c <= 0) {
    return { hit: true, t: 0, point: p0.clone() };
  }

  const b = _m.dot(_seg);
  if (b > 0) {
    return null;
  }

  const disc = b * b - a * c;
  if (disc < 0) {
    return null;
  }

  const t = (-b - Math.sqrt(disc)) / a;
  if (t < 0 || t > 1) {
    return null;
  }

  _diff.copy(p0).addScaledVector(_seg, t);
  return { hit: true, t, point: _diff.clone() };
}
