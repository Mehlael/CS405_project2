import * as THREE from 'three';
import { WebGPURenderer } from 'three/webgpu';
import { loadGameTextures } from '../scene/Textures.js';
import { setupEnvironment } from '../scene/EnvironmentSetup.js';
import { createSpaceship, SHIP_MIN_SPEED, SHIP_MAX_SPEED } from '../entities/Spaceship.js';
import { createAsteroidField } from '../entities/AsteroidField.js';
import { createTargetPlanet } from '../entities/Planet.js';
import { createWeaponsAndFX } from '../entities/WeaponsAndFX.js';
import { createCameraRig } from '../cameras/CameraRig.js';
import { createPostPipeline } from '../post/PostPipeline.js';
import { testSphereSphere } from '../math/collisions.js';

export class SpaceRacerGame {
  constructor(container) {
    this.container = container;
    this.state = 'START';
    this.lives = 3;
    this.score = 0;
    this.flightTime = 0;
    this.hitFlash = 0;
    this.keys = new Set();
    this.lastFrameTime = 0;

    this.dom = {
      lives: document.getElementById('hud-lives'),
      score: document.getElementById('hud-score'),
      distance: document.getElementById('hud-distance'),
      speed: document.getElementById('hud-speed'),
      camera: document.getElementById('hud-camera'),
      state: document.getElementById('hud-state'),
      crosshair: document.getElementById('crosshair'),
      overlayStart: document.getElementById('overlay-start'),
      overlayPause: document.getElementById('overlay-pause'),
      overlayGod: document.getElementById('overlay-god'),
      overlayEnd: document.getElementById('overlay-end'),
      endTitle: document.getElementById('end-title'),
      endMessage: document.getElementById('end-message'),
      endScore: document.getElementById('end-score'),
      endLives: document.getElementById('end-lives'),
      endTime: document.getElementById('end-time'),
      btnStart: document.getElementById('btn-start'),
      btnRestart: document.getElementById('btn-restart')
    };
  }

  async init() {
    this.scene = new THREE.Scene();

    const width = window.innerWidth;
    const height = window.innerHeight;
    this.camera = new THREE.PerspectiveCamera(60, width / height, 0.5, 8000);

    this.renderer = new WebGPURenderer({ antialias: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(width, height);
    this.renderer.shadowMap.enabled = true;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.container.appendChild(this.renderer.domElement);

    await this.renderer.init();

    this.textures = await loadGameTextures();
    this.env = setupEnvironment(this.scene, this.textures);
    this.ship = createSpaceship(this.scene, this.textures);
    this.asteroids = createAsteroidField(this.scene, this.textures);
    this.planet = createTargetPlanet(this.scene, this.textures, this.env.sunDirection);
    this.weapons = createWeaponsAndFX(this.scene, this.textures);
    this.cameraRig = createCameraRig(this.camera, this.renderer.domElement);
    this.post = createPostPipeline(this.renderer, this.scene, this.camera);

    this.bindEvents();
    this.resetRun('START');

    this.lastFrameTime = performance.now();
    this.renderer.setAnimationLoop((now) => this.tick(now));
  }

  bindEvents() {
    window.addEventListener('resize', () => {
      const w = window.innerWidth;
      const h = window.innerHeight;
      this.camera.aspect = w / h;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(w, h);
    });

    window.addEventListener('keydown', (e) => {
      if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) {
        e.preventDefault();
      }
      if (!e.repeat) {
        this.handleKeyPress(e.code);
      }
      this.keys.add(e.code);
    });

    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.code);
    });

    this.dom.btnStart.addEventListener('click', () => {
      if (this.state === 'START') {
        this.resetRun('PLAYING');
      }
    });

    this.dom.btnRestart.addEventListener('click', () => {
      this.resetRun('PLAYING');
    });
  }

  handleKeyPress(code) {
    if (code === 'KeyR') {
      this.resetRun('PLAYING');
      return;
    }

    if (this.state === 'START' && (code === 'Enter' || code === 'Space')) {
      this.resetRun('PLAYING');
      return;
    }

    if (code === 'KeyP') {
      if (this.state === 'PLAYING') {
        this.state = 'PAUSED';
        this.syncOverlays();
      } else if (this.state === 'PAUSED') {
        this.state = 'PLAYING';
        this.syncOverlays();
      }
      return;
    }

    if (code === 'KeyG') {
      if (this.state === 'PLAYING' || this.state === 'PAUSED') {
        this.state = 'GOD_MODE';
        this.cameraRig.enterGodMode();
        this.syncOverlays();
      } else if (this.state === 'GOD_MODE') {
        this.state = 'GOD_RETURNING';
        this.cameraRig.exitGodMode(this.ship);
        this.syncOverlays();
      }
      return;
    }

    if (code === 'KeyC' && this.state === 'PLAYING') {
      this.cameraRig.toggleView(this.ship);
      this.syncHUD();
    }
  }

  resetRun(targetState) {
    this.state = targetState;
    this.lives = 3;
    this.score = 0;
    this.flightTime = 0;
    this.hitFlash = 0;
    this.ship.reset();
    this.asteroids.reset();
    this.planet.reset();
    this.weapons.reset();
    this.cameraRig.startIntro(this.ship);
    this.env.updateEnvironment(this.camera.position, this.ship.root.position);
    this.syncOverlays();
    this.syncHUD();
  }

  readFlightInput() {
    return {
      left: this.keys.has('KeyA') || this.keys.has('ArrowLeft'),
      right: this.keys.has('KeyD') || this.keys.has('ArrowRight'),
      up: this.keys.has('KeyW') || this.keys.has('ArrowUp'),
      down: this.keys.has('KeyS') || this.keys.has('ArrowDown'),
      speedUp: this.keys.has('KeyE') || this.keys.has('ShiftLeft') || this.keys.has('ShiftRight'),
      speedDown: this.keys.has('KeyQ') || this.keys.has('ControlLeft') || this.keys.has('ControlRight'),
      fire: this.keys.has('Space')
    };
  }

  readGodInput() {
    return {
      forward: this.keys.has('KeyW') || this.keys.has('ArrowUp'),
      backward: this.keys.has('KeyS') || this.keys.has('ArrowDown'),
      left: this.keys.has('KeyA') || this.keys.has('ArrowLeft'),
      right: this.keys.has('KeyD') || this.keys.has('ArrowRight'),
      up: this.keys.has('KeyE'),
      down: this.keys.has('KeyQ'),
      fast: this.keys.has('ShiftLeft') || this.keys.has('ShiftRight')
    };
  }

  syncOverlays() {
    this.dom.overlayStart.classList.toggle('visible', this.state === 'START');
    this.dom.overlayPause.classList.toggle('visible', this.state === 'PAUSED');
    this.dom.overlayGod.classList.toggle('visible', this.state === 'GOD_MODE' || this.state === 'GOD_RETURNING');
    this.dom.overlayEnd.classList.toggle('visible', this.state === 'WIN' || this.state === 'GAME_OVER');
    this.dom.crosshair.classList.toggle('visible', this.state === 'PLAYING');

    if (this.state === 'WIN') {
      this.dom.endTitle.textContent = 'PLANET REACHED — VICTORY';
      this.dom.endMessage.textContent = 'You navigated the asteroid field and entered target orbit.';
    } else if (this.state === 'GAME_OVER') {
      this.dom.endTitle.textContent = 'HULL BREACHED — GAME OVER';
      this.dom.endMessage.textContent = 'All three shields were lost to asteroid impacts.';
    }

    if (this.state === 'WIN' || this.state === 'GAME_OVER') {
      this.dom.endScore.textContent = String(this.score);
      this.dom.endLives.textContent = String(this.lives);
      this.dom.endTime.textContent = `${this.flightTime.toFixed(1)} s`;
    }
  }

  syncHUD() {
    const pips = this.dom.lives.children;
    for (let i = 0; i < pips.length; i += 1) {
      pips[i].classList.toggle('active', i < this.lives);
    }

    this.dom.score.textContent = String(this.score);
    const distToPlanet = Math.max(
      0,
      Math.round(this.ship.root.position.distanceTo(this.planet.center) - this.planet.radius)
    );
    this.dom.distance.textContent = `${distToPlanet} m`;
    this.dom.speed.textContent = `${Math.round(this.ship.state.speed)} u/s`;
    this.dom.camera.textContent = this.state === 'GOD_MODE' ? 'FREE' : this.cameraRig.getViewLabel();
    this.dom.state.textContent = this.state;
  }

  checkShipCollisions() {
    if (this.ship.state.invulnTimer > 0) {
      return;
    }
    for (let i = 0; i < this.asteroids.records.length; i += 1) {
      const rec = this.asteroids.records[i];
      if (!rec.alive) {
        continue;
      }
      if (testSphereSphere(this.ship.root.position, this.ship.radius, rec.position, rec.boundingRadius)) {
        this.asteroids.destroyAsteroid(i);
        this.weapons.spawnExplosion(rec.position, rec.boundingRadius, false);
        this.lives -= 1;
        this.hitFlash = 0.85;
        this.ship.triggerInvulnerability(2.0);
        if (this.lives <= 0) {
          this.lives = 0;
          this.state = 'GAME_OVER';
          this.syncOverlays();
        }
        break;
      }
    }
  }

  tick(now) {
    const realDt = Math.min(Math.max((now - this.lastFrameTime) / 1000, 0), 0.05);
    this.lastFrameTime = now;

    const gameDt = this.state === 'PLAYING' ? realDt : 0;

    if (gameDt > 0) {
      this.flightTime += gameDt;
      const flightInput = this.readFlightInput();
      this.ship.update(gameDt, flightInput);
      this.asteroids.update(gameDt);
      this.planet.update(gameDt);
      this.weapons.update(gameDt, this.ship, flightInput.fire, this.asteroids, () => {
        this.score += 1;
      });
      this.checkShipCollisions();

      if (this.state === 'PLAYING') {
        const distCenter = this.ship.root.position.distanceTo(this.planet.center);
        if (distCenter <= this.planet.winRadius) {
          this.state = 'WIN';
          this.syncOverlays();
        }
      }
    }

    const godReturned = this.cameraRig.update(gameDt, realDt, this.ship, this.readGodInput());
    if (godReturned && this.state === 'GOD_RETURNING') {
      this.state = 'PLAYING';
      this.syncOverlays();
    }

    this.hitFlash = Math.max(0, this.hitFlash - realDt * 1.9);
    this.post.hitFlashUniform.value = this.hitFlash;
    this.post.speedRatioUniform.value =
      (this.ship.state.speed - SHIP_MIN_SPEED) / (SHIP_MAX_SPEED - SHIP_MIN_SPEED);

    this.env.updateEnvironment(this.camera.position, this.ship.root.position);
    this.syncHUD();
    this.post.render();
  }
}
