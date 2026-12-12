import * as THREE from 'three';

const _q0 = new THREE.Vector3();
const _q1 = new THREE.Vector3();
const _q2 = new THREE.Vector3();
const _r0 = new THREE.Vector3();
const _r1 = new THREE.Vector3();

export function evaluateCubicBezier(p0, p1, p2, p3, t, out = new THREE.Vector3()) {
  const u = Math.max(0, Math.min(1, t));
  _q0.lerpVectors(p0, p1, u);
  _q1.lerpVectors(p1, p2, u);
  _q2.lerpVectors(p2, p3, u);
  _r0.lerpVectors(_q0, _q1, u);
  _r1.lerpVectors(_q1, _q2, u);
  return out.lerpVectors(_r0, _r1, u);
}

export function evaluateCubicBezierTangent(p0, p1, p2, p3, t, out = new THREE.Vector3()) {
  const u = Math.max(0, Math.min(1, t));
  _q0.lerpVectors(p0, p1, u);
  _q1.lerpVectors(p1, p2, u);
  _q2.lerpVectors(p2, p3, u);
  _r0.lerpVectors(_q0, _q1, u);
  _r1.lerpVectors(_q1, _q2, u);
  return out.subVectors(_r1, _r0).multiplyScalar(3);
}

export function evaluateCubicBezierVelocity(curve, t, out = new THREE.Vector3()) {
  evaluateCubicBezierTangent(curve.p0, curve.p1, curve.p2, curve.p3, t, out);
  const invT = curve.duration > 1e-5 ? 1 / curve.duration : 1;
  return out.multiplyScalar(invT);
}

export function buildC1CubicCurve(p0, v0, p3, v3, duration) {
  const safeDuration = Math.max(0.05, duration);
  const thirdT = safeDuration / 3;
  return {
    p0: p0.clone(),
    p1: p0.clone().addScaledVector(v0, thirdT),
    p2: p3.clone().addScaledVector(v3, -thirdT),
    p3: p3.clone(),
    duration: safeDuration
  };
}

export function buildC1PiecewisePath(rawSegments) {
  const segments = [];
  for (let i = 0; i < rawSegments.length; i += 1) {
    const src = rawSegments[i];
    const dur = Math.max(0.05, src.duration);
    const p0 = i === 0 ? src.p0.clone() : segments[i - 1].p3.clone();
    let p1;
    if (i === 0) {
      p1 = src.p1.clone();
    } else {
      const prev = segments[i - 1];
      const ratio = dur / prev.duration;
      p1 = prev.p3.clone().addScaledVector(
        new THREE.Vector3().subVectors(prev.p3, prev.p2),
        ratio
      );
    }
    segments.push({
      p0,
      p1,
      p2: src.p2.clone(),
      p3: src.p3.clone(),
      duration: dur
    });
  }
  return {
    segments,
    segmentIndex: 0,
    t: 0
  };
}

export function advancePiecewisePath(path, dt, outPos, outVel = null) {
  if (path.segmentIndex >= path.segments.length) {
    const last = path.segments[path.segments.length - 1];
    outPos.copy(last.p3);
    if (outVel) {
      evaluateCubicBezierVelocity(last, 1, outVel);
    }
    return true;
  }

  let seg = path.segments[path.segmentIndex];
  path.t += dt / seg.duration;

  while (path.t >= 1 && path.segmentIndex < path.segments.length - 1) {
    const overflowTime = (path.t - 1) * seg.duration;
    path.segmentIndex += 1;
    seg = path.segments[path.segmentIndex];
    path.t = overflowTime / seg.duration;
  }

  if (path.segmentIndex >= path.segments.length - 1 && path.t >= 1) {
    path.t = 1;
    outPos.copy(seg.p3);
    if (outVel) {
      evaluateCubicBezierVelocity(seg, 1, outVel);
    }
    return true;
  }

  evaluateCubicBezier(seg.p0, seg.p1, seg.p2, seg.p3, path.t, outPos);
  if (outVel) {
    evaluateCubicBezierVelocity(seg, path.t, outVel);
  }
  return false;
}
