import * as THREE from 'three';
import { MeshStandardNodeMaterial, MeshBasicNodeMaterial } from 'three/webgpu';
import {
  texture,
  uv,
  normalMap,
  uniform,
  time,
  color,
  sin,
  mix,
  float,
  vec3
} from 'three/tsl';

export const SHIP_MIN_SPEED = 24;
export const SHIP_MAX_SPEED = 62;
export const SHIP_DEFAULT_SPEED = 42;
export const SHIP_RADIUS = 2.6;

export function createSpaceship(scene, textures) {
  const shipRoot = new THREE.Group();
  const hullGroup = new THREE.Group();
  shipRoot.add(hullGroup);

  const hullMat = new MeshStandardNodeMaterial();
  const uvNode = uv();
  const rmSample = texture(textures.shipRoughnessMetal, uvNode);
  hullMat.colorNode = texture(textures.shipAlbedo, uvNode).rgb;
  hullMat.normalNode = normalMap(texture(textures.shipNormal, uvNode));
  hullMat.roughnessNode = rmSample.r;
  hullMat.metalnessNode = rmSample.g;
  hullMat.emissiveNode = texture(textures.shipEmissive, uvNode).rgb.mul(1.8);

  const canopyMat = new MeshStandardNodeMaterial({
    color: 0x0d2137,
    roughness: 0.06,
    metalness: 0.96,
    envMapIntensity: 1.8
  });

  const fuselageGeo = new THREE.CylinderGeometry(0.45, 0.95, 5.2, 24);
  fuselageGeo.rotateX(Math.PI * 0.5);
  fuselageGeo.computeTangents();
  const fuselageMesh = new THREE.Mesh(fuselageGeo, hullMat);
  fuselageMesh.castShadow = true;
  fuselageMesh.receiveShadow = true;
  hullGroup.add(fuselageMesh);

  const noseGeo = new THREE.ConeGeometry(0.46, 2.1, 24);
  noseGeo.rotateX(-Math.PI * 0.5);
  noseGeo.computeTangents();
  const noseMesh = new THREE.Mesh(noseGeo, hullMat);
  noseMesh.position.set(0, 0, -3.65);
  noseMesh.castShadow = true;
  noseMesh.receiveShadow = true;
  hullGroup.add(noseMesh);

  const canopyGeo = new THREE.SphereGeometry(0.68, 24, 16);
  canopyGeo.scale(0.85, 0.68, 2.2);
  const canopyMesh = new THREE.Mesh(canopyGeo, canopyMat);
  canopyMesh.position.set(0, 0.62, -0.75);
  canopyMesh.castShadow = true;
  hullGroup.add(canopyMesh);

  const dorsalFinGeo = new THREE.BoxGeometry(0.14, 1.05, 2.2);
  dorsalFinGeo.computeTangents();
  const dorsalFinMesh = new THREE.Mesh(dorsalFinGeo, hullMat);
  dorsalFinMesh.position.set(0, 0.85, 1.4);
  dorsalFinMesh.rotation.x = -0.35;
  dorsalFinMesh.castShadow = true;
  dorsalFinMesh.receiveShadow = true;
  hullGroup.add(dorsalFinMesh);

  const throttleUniform = uniform(0.5);
  const flameAlphaNode = texture(textures.fxLaserAlpha, uv()).r;
  const flameMat = new MeshBasicNodeMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending
  });
  const flicker = sin(time.mul(36.0)).mul(0.14).add(0.86);
  const flameColor = mix(vec3(0.15, 0.85, 1.0), vec3(1.0, 0.55, 0.18), throttleUniform);
  flameMat.colorNode = flameColor.mul(float(2.4).add(throttleUniform.mul(2.2))).mul(flicker);
  flameMat.opacityNode = flameAlphaNode.mul(0.92);

  const rotorMat = new MeshStandardNodeMaterial({
    color: 0xd0e4ff,
    metalness: 0.9,
    roughness: 0.22
  });

  const leftMuzzleNode = new THREE.Object3D();
  const rightMuzzleNode = new THREE.Object3D();
  const wings = [];
  const rotors = [];
  const flames = [];

  for (const side of [-1, 1]) {
    const wingGroup = new THREE.Group();
    wingGroup.position.set(side * 0.72, -0.05, 0.45);
    hullGroup.add(wingGroup);
    wings.push({ group: wingGroup, side });

    const wingGeo = new THREE.BoxGeometry(2.65, 0.14, 1.65);
    wingGeo.computeTangents();
    const wingMesh = new THREE.Mesh(wingGeo, hullMat);
    wingMesh.position.set(side * 1.25, 0, 0.2);
    wingMesh.castShadow = true;
    wingMesh.receiveShadow = true;
    wingGroup.add(wingMesh);

    const cannonGeo = new THREE.CylinderGeometry(0.08, 0.11, 2.2, 12);
    cannonGeo.rotateX(Math.PI * 0.5);
    cannonGeo.computeTangents();
    const cannonMesh = new THREE.Mesh(cannonGeo, hullMat);
    cannonMesh.position.set(side * 2.48, -0.06, -0.65);
    cannonMesh.castShadow = true;
    wingGroup.add(cannonMesh);

    const muzzle = side < 0 ? leftMuzzleNode : rightMuzzleNode;
    muzzle.position.set(side * 2.48, -0.06, -1.85);
    wingGroup.add(muzzle);

    const enginePod = new THREE.Group();
    enginePod.position.set(side * 1.15, 0.08, 0.75);
    wingGroup.add(enginePod);

    const podGeo = new THREE.CylinderGeometry(0.42, 0.48, 2.35, 18);
    podGeo.rotateX(Math.PI * 0.5);
    podGeo.computeTangents();
    const podMesh = new THREE.Mesh(podGeo, hullMat);
    podMesh.castShadow = true;
    podMesh.receiveShadow = true;
    enginePod.add(podMesh);

    const rotorGroup = new THREE.Group();
    rotorGroup.position.set(0, 0, -1.16);
    enginePod.add(rotorGroup);
    for (let b = 0; b < 4; b += 1) {
      const blade = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.08, 0.05), rotorMat);
      blade.rotation.z = (b * Math.PI) / 4;
      rotorGroup.add(blade);
    }
    rotors.push(rotorGroup);

    const flameGeo = new THREE.ConeGeometry(0.38, 2.4, 16, 1, true);
    flameGeo.rotateX(Math.PI * 0.5);
    flameGeo.translate(0, 0, 1.2);
    const flameMesh = new THREE.Mesh(flameGeo, flameMat);
    flameMesh.position.set(0, 0, 1.16);
    enginePod.add(flameMesh);
    flames.push(flameMesh);
  }

  scene.add(shipRoot);

  const state = {
    speed: SHIP_DEFAULT_SPEED,
    velocity: new THREE.Vector3(0, 0, -SHIP_DEFAULT_SPEED),
    vx: 0,
    vy: 0,
    invulnTimer: 0,
    elapsed: 0
  };

  function reset() {
    shipRoot.position.set(0, 0, 0);
    shipRoot.rotation.set(0, 0, 0);
    shipRoot.visible = true;
    state.speed = SHIP_DEFAULT_SPEED;
    state.vx = 0;
    state.vy = 0;
    state.velocity.set(0, 0, -SHIP_DEFAULT_SPEED);
    state.invulnTimer = 0;
    state.elapsed = 0;
    throttleUniform.value = (state.speed - SHIP_MIN_SPEED) / (SHIP_MAX_SPEED - SHIP_MIN_SPEED);
  }

  function triggerInvulnerability(seconds = 2.0) {
    state.invulnTimer = seconds;
  }

  function update(dt, input) {
    state.elapsed += dt;

    const throttleDir = (input.speedUp ? 1 : 0) - (input.speedDown ? 1 : 0);
    state.speed = THREE.MathUtils.clamp(
      state.speed + throttleDir * 24 * dt,
      SHIP_MIN_SPEED,
      SHIP_MAX_SPEED
    );

    const steerX = (input.right ? 1 : 0) - (input.left ? 1 : 0);
    const steerY = (input.up ? 1 : 0) - (input.down ? 1 : 0);

    const targetVx = steerX * 34;
    const targetVy = steerY * 26;
    const blend = 1 - Math.exp(-8 * dt);
    state.vx = THREE.MathUtils.lerp(state.vx, targetVx, blend);
    state.vy = THREE.MathUtils.lerp(state.vy, targetVy, blend);

    shipRoot.position.x = THREE.MathUtils.clamp(shipRoot.position.x + state.vx * dt, -85, 85);
    shipRoot.position.y = THREE.MathUtils.clamp(shipRoot.position.y + state.vy * dt, -52, 52);
    shipRoot.position.z -= state.speed * dt;

    state.velocity.set(state.vx, state.vy, -state.speed);

    const targetRoll = -state.vx * 0.015;
    const targetPitch = state.vy * 0.012;
    const targetYaw = -state.vx * 0.005;
    shipRoot.rotation.z = THREE.MathUtils.lerp(shipRoot.rotation.z, targetRoll, blend);
    shipRoot.rotation.x = THREE.MathUtils.lerp(shipRoot.rotation.x, targetPitch, blend);
    shipRoot.rotation.y = THREE.MathUtils.lerp(shipRoot.rotation.y, targetYaw, blend);

    const throttleRatio = (state.speed - SHIP_MIN_SPEED) / (SHIP_MAX_SPEED - SHIP_MIN_SPEED);
    throttleUniform.value = throttleRatio;

    for (const w of wings) {
      const targetSweep = -w.side * (0.08 + throttleRatio * 0.24);
      w.group.rotation.y = THREE.MathUtils.lerp(w.group.rotation.y, targetSweep, blend);
    }

    const spinRate = 9 + throttleRatio * 18;
    for (const r of rotors) {
      r.rotation.z += spinRate * dt;
    }

    const flameScaleZ = 0.72 + throttleRatio * 0.85 + Math.sin(state.elapsed * 32) * 0.08;
    for (const f of flames) {
      f.scale.set(1, 1, flameScaleZ);
    }

    if (state.invulnTimer > 0) {
      state.invulnTimer = Math.max(0, state.invulnTimer - dt);
      shipRoot.visible = Math.floor(state.invulnTimer * 12) % 2 === 0;
    } else {
      shipRoot.visible = true;
    }

    shipRoot.updateMatrixWorld(true);
  }

  function getMuzzlePositions(outLeft, outRight) {
    shipRoot.updateMatrixWorld(true);
    leftMuzzleNode.getWorldPosition(outLeft);
    rightMuzzleNode.getWorldPosition(outRight);
  }

  reset();

  return {
    root: shipRoot,
    hullGroup,
    state,
    radius: SHIP_RADIUS,
    update,
    reset,
    triggerInvulnerability,
    getMuzzlePositions
  };
}
