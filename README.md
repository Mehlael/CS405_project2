# CS405 Project 2 — Space Racer

**GitHub Repository:** https://github.com/Mehlael/CS405_project2

---

## How to Run

**Prerequisites:** Node.js and a modern browser

```bash
npm install && npm run dev
```

Open the local URL printed by Vite in your browser

---

## Controls

| Key / Input                                                | Action                                                                 |
| ---------------------------------------------------------- | ---------------------------------------------------------------------- |
| `Enter` / `Space` (Start Screen)                           | Launch mission                                                         |
| `W` / `S` or `↑` / `↓`                                     | Steer ship up / down                                                   |
| `A` / `D` or `←` / `→`                                     | Steer ship left / right                                                |
| `E` / `Q` or `Shift` / `Ctrl`                              | Increase / decrease flight speed                                       |
| `Space`                                                    | Fire dual plasma lasers                                                |
| `C`                                                        | Switch between Chase and Cockpit views (cubic Bézier transition)       |
| `P`                                                        | Pause / resume game                                                    |
| `G`                                                        | Enter / exit God Mode free camera (returns along a cubic Bézier curve) |
| `W A S D` + `Q` / `E` + `Shift` + Mouse Drag (in God Mode) | Fly down/up/around freely and look around                              |
| `R`                                                        | Restart run immediately without reloading the page                     |

---

## Technique Table

### Texture Mapping

| ID     | Technique                                                                                                                                                       | Code Location                                                                                                                                                                                                                  | Where It Shows in the Game                                                                                                                                                                                 |
| ------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **T1** | UV-mapped textures with correct colour spaces (`SRGBColorSpace` for colour/emissive maps, `NoColorSpace` linear for normal/roughness/metalness/alpha data maps) | `src/scene/Textures.js` → `configureTexture`, `loadGameTextures`; `src/entities/Spaceship.js` → `createSpaceship`; `src/entities/AsteroidField.js` → `createAsteroidField`                                                     | Ship fuselage/wings (`ship_albedo`, `ship_normal`, `ship_roughness_metal`, `ship_emissive`) and every asteroid (`asteroid_albedo`, `asteroid_normal`, `asteroid_roughness`)                                |
| **T2** | Object-space equirectangular spherical mapping (`sphUV`) in TSL without built-in sphere UVs, with `u: 1 → 0` seam elimination                                   | `src/entities/Planet.js` → `createTargetPlanet` (`geometry.deleteAttribute('uv')`, `sphUV(normalize(positionGeometry))`, `wrapped()` using shifted `fract(st.x.add(0.5))` and `texture(tex, st).grad(pick(dFdx), pick(dFdy))`) | Target planet ahead along `-Z`; continents/oceans stay fixed on the rotating sphere with zero vertical seam line along the wrap meridian                                                                   |
| **T3** | Sky surrounding the scene on a sky sphere                                                                                                                       | `src/scene/EnvironmentSetup.js` → `setupEnvironment` (`skyGeo`, `skyMat`, `equirectUV(normalize(positionLocal))`, `depthWrite: false`), `updateEnvironment`                                                                    | 360° seamless starfield & cyan/violet nebula surrounding all objects, recentered on the active camera each frame                                                                                           |
| **T4** | Tangent-space normal mapping                                                                                                                                    | `src/entities/Spaceship.js` → `createSpaceship` (`normalMap(texture(textures.shipNormal, uvNode))`); `src/entities/AsteroidField.js` → `createAsteroidField` (`normalMap(texture(textures.asteroidNormal, transformedUv))`)    | Beveled hull panels and rivets on the spaceship; deep impact craters and rock ridges on every asteroid under directional starlight                                                                         |
| **T5** | Mipmaps enabled on all distant textures (`LinearMipmapLinearFilter`, `anisotropy = 8`)                                                                          | `src/scene/Textures.js` → `configureTexture` (`generateMipmaps = true`, `minFilter = THREE.LinearMipmapLinearFilter`)                                                                                                          | Distant planet and asteroids remain shimmer-free from `z = 0` to `z = -4200` without aliasing                                                                                                              |
| **T6** | Non-colour textures (emissive, roughness/metalness, alpha)                                                                                                      | `src/entities/Spaceship.js` (`ship_emissive`, `ship_roughness_metal`); `src/entities/Planet.js` (`planet_roughness`); `src/entities/WeaponsAndFX.js` (`fx_laser_alpha`)                                                        | Glowing cyan/orange hull vents and metallic armor reflections on the ship; specular ocean glint vs matte continents on the planet; soft alpha falloff on laser bolts, engine flames, and explosion flashes |

### Scene, Cameras & Lighting

| ID     | Technique                                                                                                                                       | Code Location (File & Function)                                                                                                                                                                                                                       | Where It Shows in the Game                                                                                                                                                                                   |
| ------ | ----------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **S1** | Ship scene graph ≥ 3 levels deep with animated parts                                                                                            | `src/entities/Spaceship.js` → `createSpaceship`, `update` (`shipRoot` → `hullGroup` → `leftWingGroup`/`rightWingGroup` → `leftEnginePod`/`rightEnginePod` → `leftFlameMesh`/`rightFlameMesh`)                                                         | 5-level hierarchy: banking root, swept wings that fold back with throttle, spinning engine turbine rotors, and pulsing plasma exhaust cones                                                                  |
| **S2** | All game camera motion driven by self-evaluated cubic Bézier curves (de Casteljau form, `dt / duration`, `C¹` continuity via `P1 = P0 + v·T/3`) | `src/math/bezier.js` → `evaluateCubicBezier`, `evaluateCubicBezierVelocity`, `buildC1CubicCurve`, `buildC1PiecewisePath`, `advancePiecewisePath`; `src/cameras/CameraRig.js` → `buildIntroPath`, `initChaseCurvesFromCurrent`, `toggleView`, `update` | (a) `C¹` piecewise Bézier intro fly-in behind the ship; (b) world-space cubic Bézier chase camera & look-at; (c) ship-local cubic Bézier transition when pressing `C` to switch Chase ↔ Cockpit              |
| **S3** | Star light source + PBR metallic–roughness materials + day/night planet boundary                                                                | `src/scene/EnvironmentSetup.js` → `setupEnvironment` (`starMesh`, `coronaMesh`, `sunLight`); `src/entities/Planet.js` → `createTargetPlanet` (`atmosphereGlow`)                                                                                       | Bright star in the upper-right sky illuminating the ship, asteroids, and the planet with a sharp day/night terminator and lit atmospheric rim                                                                |
| **S4** | God Mode free camera with paused game clock (`gameDt = 0`) and cubic Bézier return                                                              | `src/game/SpaceRacerGame.js` → `handleKeyPress`, `tick`; `src/cameras/CameraRig.js` → `enterGodMode`, `exitGodMode`, `update`                                                                                                                         | Pressing `G` freezes ship, asteroids, lasers, score, and timers while allowing free mouse-look + `WASD`/`QE`/`Shift` flight; pressing `G` again smoothly returns along a cubic Bézier curve and resumes play |

### Section 3.3 Further Techniques (4 Implemented)

| Technique                      | Code Location                                                                                                                                                                                                           | Where It Shows in the Game                                                                                                                                                |
| ------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Instancing**                 | `src/entities/AsteroidField.js` → `createAsteroidField`, `reset`, `update` (`THREE.InstancedMesh` + `InstancedBufferAttribute`s `instanceTint` and `instanceUvTransform` read via TSL `attribute()`)                    | All 96 tumbling and drifting asteroids rendered in a single instanced draw call, each with unique 3D scale, spin, rock tint, UV scale/offset, and roughness bias          |
| **Multi-pass post-processing** | `src/post/PostPipeline.js` → `createPostPipeline` (`RenderPipeline`, `pass`, `bloom` from `BloomNode.js`, TSL `screenUV` radial vignette + hit-flash mix)                                                               | Glowing bloom on plasma lasers, engine flames, ship emissives, and explosions; subtle speed vignette at high throttle; full-screen red damage flash on asteroid collision |
| **Environment mapping**        | `src/scene/EnvironmentSetup.js` → `setupEnvironment` (`scene.environment = textures.skyNebula`, `EquirectangularReflectionMapping`); `src/entities/Spaceship.js` (`canopyMat`, `hullMat`)                               | High-gloss cockpit glass canopy (`roughness: 0.06, metalness: 0.96`) and metallic hull plates reflect the surrounding starfield and nebula                                |
| **Shadow mapping**             | `src/scene/EnvironmentSetup.js` → `setupEnvironment`, `updateEnvironment` (`sunLight.castShadow = true`, `2048×2048` shadow map tracking the ship); `Spaceship.js` & `AsteroidField.js` (`castShadow`, `receiveShadow`) | Real-time directional shadows cast across the ship's wings/fuselage and between the ship and nearby asteroids                                                             |

---

## Gameplay Mechanics

- **Collision Detection**: testSphereSphere for ship asteroid impacts and continuous testSegmentSphere quadratic ray-segment intersection for fast laser bolts so bolts never tunnel past asteroids between frames at 60 Hz or 144 Hz.
- **Scale & Timing**: Planet at z = -4200 ship speed 24–62 u/s completes a full run in 61–158 s. Camera frustum near = 0.5, far = 8000 avoids z-fighting while keeping the planet inside the clip volume.

---

## Assets & Licences

| Asset                                                                                                 | Source                                                                    | Licence        |
| ----------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------- | -------------- |
| `public/textures/ship_albedo.png`, `ship_normal.png`, `ship_roughness_metal.png`, `ship_emissive.png` | Self-authored procedurally via Python + NumPy for this project            | CC0 / Original |
| `public/textures/asteroid_albedo.png`, `asteroid_normal.png`, `asteroid_roughness.png`                | Self-authored procedurally via Python + NumPy for this project            | CC0 / Original |
| `public/textures/planet_equirect.png`, `planet_roughness.png`                                         | Self-authored procedurally via Python + NumPy in 3D spherical coordinates | CC0 / Original |
| `public/textures/sky_nebula.png`, `fx_laser_alpha.png`                                                | Self-authored procedurally via Python + NumPy for this project            | CC0 / Original |
| `three@0.187.0` (`three/webgpu`, `three/tsl`, `BloomNode.js`)                                         | npm (`three`)                                                             | MIT            |
| `vite`                                                                                                | npm (`vite`)                                                              | MIT            |

---

## Reused Code

The object-space spherical mapping (`sphUV`) and explicit-derivative seam fix in `src/entities/Planet.js` were adapted from the CS405 Week 9 race game and Lab 7. All other scene setup, TSL shaders, de Casteljau Bézier evaluation, camera rig, collision tests, instancing, and game loop were authored directly for this project using Three.js `0.187.0` and `BloomNode.js`.

---

## AI Use

- **Tools used:** Gemini
- **What was asked:** Assistance with Three.js `0.187.0` WebGPURenderer + TSL API syntax and debugging the equirectangular planet mipmap seam and camera curve continuity
- **What was kept:** Modular ES codebase structure, TSL material node setup, and de Casteljau `C¹` Bézier camera helper structure
