import * as THREE from 'three';
import { MeshStandardNodeMaterial } from 'three/webgpu';
import {
  Fn,
  positionLocal,
  normalWorld,
  positionWorld,
  cameraPosition,
  normalize,
  clamp,
  asin,
  atan,
  vec2,
  texture,
  mix,
  step,
  dot,
  max,
  pow,
  color,
  float
} from 'three/tsl';

export const PLANET_CENTER = new THREE.Vector3(0, 0, -4200);
export const PLANET_RADIUS = 280;
export const WIN_RADIUS = PLANET_RADIUS * 1.5;

export function createTargetPlanet(scene, textures, sunDirection) {
  const geometry = new THREE.SphereGeometry(PLANET_RADIUS, 96, 64);
  geometry.deleteAttribute('uv');

  const sunDirVec = sunDirection.clone().normalize();

  const samplePlanetSpherical = Fn(([tex]) => {
    const dir = normalize(positionLocal);
    const v = asin(clamp(dir.y, -1.0, 1.0)).div(Math.PI).add(0.5);
    const uPrimary = atan(dir.z, dir.x).div(Math.PI * 2.0).add(0.5);
    const uShifted = atan(dir.z.negate(), dir.x.negate()).div(Math.PI * 2.0);
    const samplePrimary = texture(tex, vec2(uPrimary, v));
    const sampleShifted = texture(tex, vec2(uShifted, v));
    return mix(sampleShifted, samplePrimary, step(0.0, dir.x));
  });

  const atmosphereGlow = Fn(() => {
    const viewDir = normalize(cameraPosition.sub(positionWorld));
    const nWorld = normalize(normalWorld);
    const fresnel = pow(float(1.0).sub(max(dot(nWorld, viewDir), 0.0)), 3.2);
    const daySide = clamp(dot(nWorld, sunDirVec).mul(1.6).add(0.35), 0.04, 1.0);
    return color(0.28, 0.68, 1.0).mul(fresnel).mul(daySide).mul(0.85);
  });

  const material = new MeshStandardNodeMaterial({
    metalness: 0.05
  });
  material.colorNode = samplePlanetSpherical(textures.planetEquirect).rgb;
  material.roughnessNode = samplePlanetSpherical(textures.planetRoughness).r;
  material.emissiveNode = atmosphereGlow();

  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.copy(PLANET_CENTER);
  mesh.rotation.z = 0.14;
  mesh.castShadow = false;
  mesh.receiveShadow = false;
  scene.add(mesh);

  function update(dt) {
    mesh.rotation.y += 0.055 * dt;
  }

  function reset() {
    mesh.rotation.y = 0;
  }

  return {
    mesh,
    center: PLANET_CENTER,
    radius: PLANET_RADIUS,
    winRadius: WIN_RADIUS,
    update,
    reset
  };
}
