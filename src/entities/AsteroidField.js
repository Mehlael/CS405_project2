import * as THREE from 'three';
import { MeshStandardNodeMaterial } from 'three/webgpu';
import {
  uv,
  texture,
  normalMap,
  attribute,
  clamp,
  vec2
} from 'three/tsl';

export const ASTEROID_COUNT = 96;

function seededRandom(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function buildDisplacedAsteroidGeometry() {
  const geo = new THREE.SphereGeometry(1, 32, 22);
  const pos = geo.attributes.position;
  const v = new THREE.Vector3();

  for (let i = 0; i < pos.count; i += 1) {
    v.fromBufferAttribute(pos, i).normalize();
    const n1 = Math.sin(v.x * 3.1 + 0.5) * Math.cos(v.y * 2.7 - 0.3) * Math.sin(v.z * 3.4 + 1.1);
    const n2 = Math.cos(v.x * 6.8 - v.z * 5.2) * Math.sin(v.y * 6.1 + 0.7);
    const n3 = Math.sin((v.x + v.y + v.z) * 11.5) * 0.5;
    const disp = 1.0 + n1 * 0.22 + n2 * 0.09 + n3 * 0.04;
    v.multiplyScalar(disp);
    pos.setXYZ(i, v.x, v.y, v.z);
  }

  pos.needsUpdate = true;
  geo.computeVertexNormals();
  geo.computeTangents();
  return geo;
}

export function createAsteroidField(scene, textures) {
  const geometry = buildDisplacedAsteroidGeometry();

  const tintArray = new Float32Array(ASTEROID_COUNT * 3);
  const uvTransformArray = new Float32Array(ASTEROID_COUNT * 4);

  geometry.setAttribute('instanceTint', new THREE.InstancedBufferAttribute(tintArray, 3));
  geometry.setAttribute('instanceUvTransform', new THREE.InstancedBufferAttribute(uvTransformArray, 4));

  const instTint = attribute('instanceTint', 'vec3');
  const instUv = attribute('instanceUvTransform', 'vec4');
  const transformedUv = uv().mul(vec2(instUv.x, instUv.x)).add(vec2(instUv.y, instUv.z));

  const material = new MeshStandardNodeMaterial({
    metalness: 0.14
  });
  material.colorNode = texture(textures.asteroidAlbedo, transformedUv).rgb.mul(instTint);
  material.normalNode = normalMap(texture(textures.asteroidNormal, transformedUv), vec2(1.4, 1.4));
  material.roughnessNode = clamp(
    texture(textures.asteroidRoughness, transformedUv).r.add(instUv.w),
    0.25,
    0.98
  );

  const mesh = new THREE.InstancedMesh(geometry, material, ASTEROID_COUNT);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  scene.add(mesh);

  const records = [];
  for (let i = 0; i < ASTEROID_COUNT; i += 1) {
    records.push({
      alive: true,
      position: new THREE.Vector3(),
      driftVel: new THREE.Vector3(),
      scale: new THREE.Vector3(1, 1, 1),
      boundingRadius: 1,
      quaternion: new THREE.Quaternion(),
      spinAxis: new THREE.Vector3(0, 1, 0),
      spinSpeed: 0
    });
  }

  const dummy = new THREE.Object3D();
  const deltaQuat = new THREE.Quaternion();

  function syncMatrix(index) {
    const rec = records[index];
    if (!rec.alive) {
      dummy.position.set(0, -99999, 0);
      dummy.scale.set(0, 0, 0);
      dummy.updateMatrix();
      mesh.setMatrixAt(index, dummy.matrix);
      return;
    }
    dummy.position.copy(rec.position);
    dummy.quaternion.copy(rec.quaternion);
    dummy.scale.copy(rec.scale);
    dummy.updateMatrix();
    mesh.setMatrixAt(index, dummy.matrix);
  }

  function reset() {
    const rand = seededRandom(4052026);
    for (let i = 0; i < ASTEROID_COUNT; i += 1) {
      const rec = records[i];
      rec.alive = true;

      const z = -125 - (i / ASTEROID_COUNT) * 3560 + (rand() - 0.5) * 36;
      const inCenterLane = i % 3 === 0 || i < 8;
      const spreadX = inCenterLane ? 22 : 76;
      const spreadY = inCenterLane ? 14 : 46;
      const x = (rand() * 2 - 1) * spreadX;
      const y = (rand() * 2 - 1) * spreadY;
      rec.position.set(x, y, z);

      const baseScale = i % 11 === 2 ? 7.5 + rand() * 5.0 : 2.3 + rand() * 4.4;
      const sx = baseScale * (0.78 + rand() * 0.45);
      const sy = baseScale * (0.72 + rand() * 0.48);
      const sz = baseScale * (0.78 + rand() * 0.45);
      rec.scale.set(sx, sy, sz);
      rec.boundingRadius = Math.max(sx, sy, sz) * 1.05;

      const euler = new THREE.Euler(rand() * Math.PI * 2, rand() * Math.PI * 2, rand() * Math.PI * 2);
      rec.quaternion.setFromEuler(euler);

      rec.spinAxis.set(rand() * 2 - 1, rand() * 2 - 1, rand() * 2 - 1).normalize();
      rec.spinSpeed = 0.28 + rand() * 1.35;

      const isDrifting = rand() < 0.72;
      if (isDrifting) {
        rec.driftVel.set(
          (rand() * 2 - 1) * 7.2,
          (rand() * 2 - 1) * 4.8,
          (rand() * 2 - 1) * 2.5
        );
      } else {
        rec.driftVel.set(0, 0, 0);
      }

      const warmShift = 0.72 + rand() * 0.56;
      const coolShift = 0.68 + rand() * 0.52;
      tintArray[i * 3 + 0] = warmShift;
      tintArray[i * 3 + 1] = 0.68 + rand() * 0.45;
      tintArray[i * 3 + 2] = coolShift;

      uvTransformArray[i * 4 + 0] = 0.8 + rand() * 1.4;
      uvTransformArray[i * 4 + 1] = rand();
      uvTransformArray[i * 4 + 2] = rand();
      uvTransformArray[i * 4 + 3] = (rand() - 0.5) * 0.28;

      syncMatrix(i);
    }

    records[0].position.set(-2.2, 0.5, -145);
    records[0].driftVel.set(0.4, 0, 0);
    records[0].scale.set(4.5, 4.1, 4.4);
    records[0].boundingRadius = 4.7;
    syncMatrix(0);

    records[1].position.set(16, -2.5, -195);
    records[1].scale.set(10.5, 9.2, 9.8);
    records[1].boundingRadius = 11.0;
    syncMatrix(1);

    records[2].position.set(3.5, -1.0, -250);
    records[2].driftVel.set(-0.6, 0.3, 0);
    records[2].scale.set(4.8, 4.3, 4.6);
    records[2].boundingRadius = 5.0;
    syncMatrix(2);

    geometry.attributes.instanceTint.needsUpdate = true;
    geometry.attributes.instanceUvTransform.needsUpdate = true;
    mesh.instanceMatrix.needsUpdate = true;
  }

  function destroyAsteroid(index) {
    if (!records[index] || !records[index].alive) {
      return;
    }
    records[index].alive = false;
    syncMatrix(index);
    mesh.instanceMatrix.needsUpdate = true;
  }

  function update(dt) {
    for (let i = 0; i < ASTEROID_COUNT; i += 1) {
      const rec = records[i];
      if (!rec.alive) {
        continue;
      }

      rec.position.addScaledVector(rec.driftVel, dt);
      if (rec.position.x > 82 || rec.position.x < -82) {
        rec.driftVel.x *= -1;
        rec.position.x = THREE.MathUtils.clamp(rec.position.x, -82, 82);
      }
      if (rec.position.y > 50 || rec.position.y < -50) {
        rec.driftVel.y *= -1;
        rec.position.y = THREE.MathUtils.clamp(rec.position.y, -50, 50);
      }

      deltaQuat.setFromAxisAngle(rec.spinAxis, rec.spinSpeed * dt);
      rec.quaternion.multiply(deltaQuat).normalize();
      syncMatrix(i);
    }
    mesh.instanceMatrix.needsUpdate = true;
  }

  reset();

  return {
    mesh,
    records,
    destroyAsteroid,
    update,
    reset
  };
}
