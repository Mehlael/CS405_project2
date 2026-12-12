import * as THREE from 'three';
import { MeshBasicNodeMaterial } from 'three/webgpu';
import { color, texture, uv, uniform } from 'three/tsl';
import { testSegmentSphere } from '../math/collisions.js';

const LASER_SPEED = 420;
const LASER_COOLDOWN = 0.16;
const LASER_MAX_LIFE = 1.65;
const LASER_RADIUS = 0.75;

export function createWeaponsAndFX(scene, textures) {
  const boltGeo = new THREE.CylinderGeometry(0.14, 0.14, 7.5, 8);
  boltGeo.rotateX(Math.PI * 0.5);

  const boltMat = new MeshBasicNodeMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending
  });
  boltMat.colorNode = color(0.25, 0.96, 1.0).mul(3.4);
  boltMat.opacityNode = texture(textures.fxLaserAlpha, uv()).r;

  const flashGeo = new THREE.SphereGeometry(1, 16, 12);
  const debrisGeo = new THREE.DodecahedronGeometry(0.65, 0);

  const bolts = [];
  const flashes = [];
  const fragments = [];
  let fireCooldown = 0;

  const muzzleLeft = new THREE.Vector3();
  const muzzleRight = new THREE.Vector3();
  const nextPos = new THREE.Vector3();
  const forwardDir = new THREE.Vector3();
  const shipQuat = new THREE.Quaternion();

  function spawnBolt(origin, direction) {
    const mesh = new THREE.Mesh(boltGeo, boltMat);
    mesh.position.copy(origin);
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, -1), direction);
    scene.add(mesh);
    bolts.push({
      mesh,
      position: origin.clone(),
      prevPosition: origin.clone(),
      velocity: direction.clone().multiplyScalar(LASER_SPEED),
      age: 0
    });
  }

  function spawnExplosion(center, scaleRadius, hitByLaser) {
    const flashMat = new MeshBasicNodeMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending
    });
    const alphaUniform = uniform(0.72);
    const tint = hitByLaser ? color(1.0, 0.62, 0.18) : color(1.0, 0.25, 0.2);
    flashMat.colorNode = tint.mul(2.4);
    flashMat.opacityNode = texture(textures.fxLaserAlpha, uv()).r.mul(alphaUniform);

    const flashMesh = new THREE.Mesh(flashGeo, flashMat);
    flashMesh.position.copy(center);
    flashMesh.scale.setScalar(scaleRadius * 0.45);
    scene.add(flashMesh);
    flashes.push({
      mesh: flashMesh,
      material: flashMat,
      alphaUniform,
      age: 0,
      maxAge: 0.42,
      baseRadius: scaleRadius
    });

    const fragCount = 14;
    for (let i = 0; i < fragCount; i += 1) {
      const fragMat = new MeshBasicNodeMaterial({
        transparent: true,
        depthWrite: false
      });
      fragMat.colorNode = i % 2 === 0
        ? color(1.0, 0.55, 0.16).mul(2.2)
        : color(0.55, 0.48, 0.42);
      fragMat.opacityNode = texture(textures.fxLaserAlpha, uv()).r;

      const fragMesh = new THREE.Mesh(debrisGeo, fragMat);
      fragMesh.position.copy(center);
      const s = (0.35 + Math.random() * 0.85) * Math.max(0.7, scaleRadius * 0.22);
      fragMesh.scale.setScalar(s);
      scene.add(fragMesh);

      const dir = new THREE.Vector3(
        Math.random() * 2 - 1,
        Math.random() * 2 - 1,
        Math.random() * 2 - 1
      ).normalize();
      fragments.push({
        mesh: fragMesh,
        material: fragMat,
        velocity: dir.multiplyScalar(14 + Math.random() * 28),
        rotVel: new THREE.Vector3(Math.random() * 8, Math.random() * 8, Math.random() * 8),
        age: 0,
        maxAge: 0.55 + Math.random() * 0.35,
        initialScale: s
      });
    }
  }

  function tryFire(ship) {
    if (fireCooldown > 0) {
      return false;
    }
    fireCooldown = LASER_COOLDOWN;
    ship.getMuzzlePositions(muzzleLeft, muzzleRight);
    ship.root.getWorldQuaternion(shipQuat);
    forwardDir.set(0, 0, -1).applyQuaternion(shipQuat).normalize();
    spawnBolt(muzzleLeft, forwardDir);
    spawnBolt(muzzleRight, forwardDir);
    return true;
  }

  function update(dt, ship, firing, asteroidField, onAsteroidDestroyed) {
    fireCooldown = Math.max(0, fireCooldown - dt);
    if (firing) {
      tryFire(ship);
    }

    for (let i = bolts.length - 1; i >= 0; i -= 1) {
      const bolt = bolts[i];
      bolt.age += dt;
      if (bolt.age >= LASER_MAX_LIFE) {
        scene.remove(bolt.mesh);
        bolts.splice(i, 1);
        continue;
      }

      bolt.prevPosition.copy(bolt.position);
      nextPos.copy(bolt.position).addScaledVector(bolt.velocity, dt);

      let bestHit = null;
      let bestIndex = -1;

      for (let a = 0; a < asteroidField.records.length; a += 1) {
        const rec = asteroidField.records[a];
        if (!rec.alive) {
          continue;
        }
        const hit = testSegmentSphere(
          bolt.prevPosition,
          nextPos,
          rec.position,
          rec.boundingRadius + LASER_RADIUS
        );
        if (hit && (!bestHit || hit.t < bestHit.t)) {
          bestHit = hit;
          bestIndex = a;
        }
      }

      if (bestIndex !== -1) {
        const hitRec = asteroidField.records[bestIndex];
        asteroidField.destroyAsteroid(bestIndex);
        spawnExplosion(hitRec.position, hitRec.boundingRadius, true);
        scene.remove(bolt.mesh);
        bolts.splice(i, 1);
        onAsteroidDestroyed();
      } else {
        bolt.position.copy(nextPos);
        bolt.mesh.position.copy(nextPos);
      }
    }

    for (let i = flashes.length - 1; i >= 0; i -= 1) {
      const f = flashes[i];
      f.age += dt;
      const p = f.age / f.maxAge;
      if (p >= 1) {
        scene.remove(f.mesh);
        f.material.dispose();
        flashes.splice(i, 1);
        continue;
      }
      const scale = Math.min(f.baseRadius, 4.6) * (0.35 + p * 0.9);
      f.mesh.scale.setScalar(scale * (1 - p * 0.35));
      f.alphaUniform.value = 0.72 * (1 - p);
    }

    for (let i = fragments.length - 1; i >= 0; i -= 1) {
      const frag = fragments[i];
      frag.age += dt;
      const p = frag.age / frag.maxAge;
      if (p >= 1) {
        scene.remove(frag.mesh);
        frag.material.dispose();
        fragments.splice(i, 1);
        continue;
      }
      frag.mesh.position.addScaledVector(frag.velocity, dt);
      frag.mesh.rotation.x += frag.rotVel.x * dt;
      frag.mesh.rotation.y += frag.rotVel.y * dt;
      frag.mesh.rotation.z += frag.rotVel.z * dt;
      frag.mesh.scale.setScalar(frag.initialScale * (1 - p));
    }
  }

  function reset() {
    for (const b of bolts) {
      scene.remove(b.mesh);
    }
    bolts.length = 0;

    for (const f of flashes) {
      scene.remove(f.mesh);
      f.material.dispose();
    }
    flashes.length = 0;

    for (const frag of fragments) {
      scene.remove(frag.mesh);
      frag.material.dispose();
    }
    fragments.length = 0;

    fireCooldown = 0;
  }

  return {
    spawnExplosion,
    update,
    reset
  };
}
