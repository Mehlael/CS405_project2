import * as THREE from 'three';

function configureTexture(tex, {
  colorSpace = THREE.NoColorSpace,
  wrap = THREE.RepeatWrapping,
  mipmaps = true
}) {
  tex.colorSpace = colorSpace;
  tex.wrapS = wrap;
  tex.wrapT = wrap;
  tex.generateMipmaps = mipmaps;
  tex.minFilter = mipmaps ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.anisotropy = mipmaps ? 8 : 1;
  tex.needsUpdate = true;
  return tex;
}

export async function loadGameTextures() {
  const loader = new THREE.TextureLoader();
  const load = (url, opts) => loader.loadAsync(url).then((tex) => configureTexture(tex, opts));

  const [
    shipAlbedo,
    shipNormal,
    shipRoughnessMetal,
    shipEmissive,
    asteroidAlbedo,
    asteroidNormal,
    asteroidRoughness,
    planetEquirect,
    planetRoughness,
    skyNebula,
    fxLaserAlpha
  ] = await Promise.all([
    load('/textures/ship_albedo.png', { colorSpace: THREE.SRGBColorSpace }),
    load('/textures/ship_normal.png', { colorSpace: THREE.NoColorSpace }),
    load('/textures/ship_roughness_metal.png', { colorSpace: THREE.NoColorSpace }),
    load('/textures/ship_emissive.png', { colorSpace: THREE.SRGBColorSpace }),
    load('/textures/asteroid_albedo.png', { colorSpace: THREE.SRGBColorSpace }),
    load('/textures/asteroid_normal.png', { colorSpace: THREE.NoColorSpace }),
    load('/textures/asteroid_roughness.png', { colorSpace: THREE.NoColorSpace }),
    load('/textures/planet_equirect.png', { colorSpace: THREE.SRGBColorSpace }),
    load('/textures/planet_roughness.png', { colorSpace: THREE.NoColorSpace }),
    load('/textures/sky_nebula.png', { colorSpace: THREE.SRGBColorSpace }),
    load('/textures/fx_laser_alpha.png', { colorSpace: THREE.NoColorSpace, wrap: THREE.ClampToEdgeWrapping })
  ]);

  skyNebula.mapping = THREE.EquirectangularReflectionMapping;

  return {
    shipAlbedo,
    shipNormal,
    shipRoughnessMetal,
    shipEmissive,
    asteroidAlbedo,
    asteroidNormal,
    asteroidRoughness,
    planetEquirect,
    planetRoughness,
    skyNebula,
    fxLaserAlpha
  };
}
