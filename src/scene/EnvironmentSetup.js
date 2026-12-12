import * as THREE from 'three';
import { MeshBasicNodeMaterial } from 'three/webgpu';
import { color, texture, uv, equirectUV, positionLocal, normalize } from 'three/tsl';

export function setupEnvironment(scene, textures) {
  scene.environment = textures.skyNebula;
  scene.environmentIntensity = 0.85;

  const skyGeo = new THREE.SphereGeometry(4500, 48, 32);
  const skyMat = new MeshBasicNodeMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    depthTest: true
  });
  skyMat.colorNode = texture(textures.skyNebula, equirectUV(normalize(positionLocal)));
  const skySphere = new THREE.Mesh(skyGeo, skyMat);
  skySphere.renderOrder = -1000;
  skySphere.frustumCulled = false;
  scene.add(skySphere);

  const sunDirection = new THREE.Vector3(0.92, 0.33, -0.18).normalize();
  const sunWorldPos = sunDirection.clone().multiplyScalar(3200).add(new THREE.Vector3(0, 0, -1400));

  const starGeo = new THREE.SphereGeometry(140, 24, 24);
  const starMat = new MeshBasicNodeMaterial();
  starMat.colorNode = color(1.0, 0.92, 0.72).mul(2.8);
  const starMesh = new THREE.Mesh(starGeo, starMat);
  starMesh.position.copy(sunWorldPos);
  scene.add(starMesh);

  const coronaGeo = new THREE.PlaneGeometry(680, 680);
  const coronaMat = new MeshBasicNodeMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending
  });
  const alphaSample = texture(textures.fxLaserAlpha, uv()).r;
  coronaMat.colorNode = color(1.0, 0.78, 0.38).mul(1.35);
  coronaMat.opacityNode = alphaSample.mul(0.85);
  const coronaMesh = new THREE.Mesh(coronaGeo, coronaMat);
  coronaMesh.position.copy(sunWorldPos);
  scene.add(coronaMesh);

  const sunLight = new THREE.DirectionalLight(0xfff1d6, 3.2);
  sunLight.castShadow = true;
  sunLight.shadow.mapSize.set(2048, 2048);
  sunLight.shadow.camera.near = 10;
  sunLight.shadow.camera.far = 320;
  sunLight.shadow.camera.left = -75;
  sunLight.shadow.camera.right = 75;
  sunLight.shadow.camera.top = 60;
  sunLight.shadow.camera.bottom = -60;
  sunLight.shadow.bias = -0.0005;
  sunLight.shadow.normalBias = 0.04;
  scene.add(sunLight);
  scene.add(sunLight.target);

  const ambientLight = new THREE.HemisphereLight(0x4a7ab5, 0x090d1a, 0.14);
  scene.add(ambientLight);

  function updateEnvironment(cameraPosition, shipPosition) {
    skySphere.position.copy(cameraPosition);
    coronaMesh.lookAt(cameraPosition);

    sunLight.target.position.set(shipPosition.x, shipPosition.y, shipPosition.z - 35);
    sunLight.position.copy(sunLight.target.position).addScaledVector(sunDirection, 140);
    sunLight.target.updateMatrixWorld();
  }

  return {
    skySphere,
    sunLight,
    sunDirection,
    updateEnvironment
  };
}
