import * as THREE from 'three';
import {
  evaluateCubicBezier,
  evaluateCubicBezierVelocity,
  buildC1CubicCurve,
  buildC1PiecewisePath,
  advancePiecewisePath
} from '../math/bezier.js';

const CHASE_LOCAL_POS = new THREE.Vector3(0, 3.8, 12.0);
const CHASE_LOCAL_LOOK = new THREE.Vector3(0, 0.8, -28.0);
const COCKPIT_LOCAL_POS = new THREE.Vector3(0, 1.18, -0.78);
const COCKPIT_LOCAL_LOOK = new THREE.Vector3(0, 0.92, -45.0);

const CHASE_HORIZON = 0.36;
const CHASE_REBUILD_INTERVAL = 0.12;
const VIEW_TRANSITION_DURATION = 0.65;
const GOD_RETURN_DURATION = 0.85;

export function createCameraRig(camera, domElement) {
  let mode = 'INTRO';
  let viewType = 'CHASE';
  let isTransitioning = false;
  let preGodMode = 'CHASE';
  let preGodViewType = 'CHASE';

  let introPath = null;

  let chasePosCurve = null;
  let chaseLookCurve = null;
  let chaseT = 0;
  let chaseRebuildTimer = 0;

  let localPosCurve = null;
  let localLookCurve = null;
  let localT = 0;

  let godReturnPosCurve = null;
  let godReturnLookCurve = null;
  let godReturnT = 0;

  const currentWorldPos = new THREE.Vector3();
  const currentWorldVel = new THREE.Vector3();
  const currentWorldLook = new THREE.Vector3();
  const currentWorldLookVel = new THREE.Vector3();

  const currentLocalPos = new THREE.Vector3();
  const currentLocalVel = new THREE.Vector3();
  const currentLocalLook = new THREE.Vector3();
  const currentLocalLookVel = new THREE.Vector3();

  const freePos = new THREE.Vector3();
  const freeVel = new THREE.Vector3();
  let freeYaw = 0;
  let freePitch = 0;
  let dragging = false;
  let lastPointerX = 0;
  let lastPointerY = 0;

  const _tmpTargetPos = new THREE.Vector3();
  const _tmpTargetLook = new THREE.Vector3();
  const _tmpShipForward = new THREE.Vector3();
  const _tmpRight = new THREE.Vector3();
  const _tmpUp = new THREE.Vector3();
  const _tmpMove = new THREE.Vector3();
  const _tmpEuler = new THREE.Euler(0, 0, 0, 'YXZ');
  const _tmpQuat = new THREE.Quaternion();
  const _tmpPrevPos = new THREE.Vector3();
  const _tmpPrevLook = new THREE.Vector3();

  domElement.addEventListener('pointerdown', (e) => {
    if (mode !== 'GOD_FREE') {
      return;
    }
    dragging = true;
    lastPointerX = e.clientX;
    lastPointerY = e.clientY;
  });

  window.addEventListener('pointerup', () => {
    dragging = false;
  });

  window.addEventListener('pointermove', (e) => {
    if (!dragging || mode !== 'GOD_FREE') {
      return;
    }
    const dx = e.clientX - lastPointerX;
    const dy = e.clientY - lastPointerY;
    lastPointerX = e.clientX;
    lastPointerY = e.clientY;
    freeYaw -= dx * 0.0045;
    freePitch = THREE.MathUtils.clamp(freePitch - dy * 0.0045, -1.48, 1.48);
  });

  function shipLocalToWorld(shipRoot, localVec, out) {
    return out.copy(localVec).applyMatrix4(shipRoot.matrixWorld);
  }

  function worldToShipLocal(shipRoot, worldVec, out) {
    const inv = new THREE.Matrix4().copy(shipRoot.matrixWorld).invert();
    return out.copy(worldVec).applyMatrix4(inv);
  }

  function buildIntroPath() {
    introPath = buildC1PiecewisePath([
      {
        p0: new THREE.Vector3(-18, 9, -24),
        p1: new THREE.Vector3(-8, 8.5, -22),
        p2: new THREE.Vector3(14, 7.2, -10),
        p3: new THREE.Vector3(15, 5.2, 2),
        duration: 1.05
      },
      {
        p0: new THREE.Vector3(15, 5.2, 2),
        p1: new THREE.Vector3(16, 3.2, 14),
        p2: new THREE.Vector3(6, 4.4, 15.5),
        p3: CHASE_LOCAL_POS.clone(),
        duration: 1.15
      }
    ]);
  }

  function initChaseCurvesFromCurrent(ship) {
    shipLocalToWorld(ship.root, CHASE_LOCAL_POS, _tmpTargetPos);
    shipLocalToWorld(ship.root, CHASE_LOCAL_LOOK, _tmpTargetLook);
    const futurePos = _tmpTargetPos.clone().addScaledVector(ship.state.velocity, CHASE_HORIZON);
    const futureLook = _tmpTargetLook.clone().addScaledVector(ship.state.velocity, CHASE_HORIZON);
    chasePosCurve = buildC1CubicCurve(currentWorldPos, currentWorldVel, futurePos, ship.state.velocity, CHASE_HORIZON);
    chaseLookCurve = buildC1CubicCurve(currentWorldLook, currentWorldLookVel, futureLook, ship.state.velocity, CHASE_HORIZON);
    chaseT = 0;
    chaseRebuildTimer = 0;
  }

  function startIntro(ship) {
    mode = 'INTRO';
    viewType = 'CHASE';
    isTransitioning = false;
    ship.root.updateMatrixWorld(true);
    buildIntroPath();
    shipLocalToWorld(ship.root, introPath.segments[0].p0, currentWorldPos);
    currentWorldVel.copy(ship.state.velocity);
    shipLocalToWorld(ship.root, new THREE.Vector3(0, 0.4, -2), currentWorldLook);
    currentWorldLookVel.copy(ship.state.velocity);
    camera.position.copy(currentWorldPos);
    camera.lookAt(currentWorldLook);
  }

  function toggleView(ship) {
    if (mode !== 'ACTIVE') {
      return viewType;
    }
    ship.root.updateMatrixWorld(true);
    const nextView = viewType === 'CHASE' ? 'COCKPIT' : 'CHASE';

    if (isTransitioning && localPosCurve && localLookCurve) {
      evaluateCubicBezier(localPosCurve.p0, localPosCurve.p1, localPosCurve.p2, localPosCurve.p3, localT, currentLocalPos);
      evaluateCubicBezierVelocity(localPosCurve, localT, currentLocalVel);
      evaluateCubicBezier(localLookCurve.p0, localLookCurve.p1, localLookCurve.p2, localLookCurve.p3, localT, currentLocalLook);
      evaluateCubicBezierVelocity(localLookCurve, localT, currentLocalLookVel);
    } else if (viewType === 'CHASE') {
      worldToShipLocal(ship.root, currentWorldPos, currentLocalPos);
      currentLocalVel.set(0, 0, 0);
      worldToShipLocal(ship.root, currentWorldLook, currentLocalLook);
      currentLocalLookVel.set(0, 0, 0);
    } else {
      currentLocalPos.copy(COCKPIT_LOCAL_POS);
      currentLocalVel.set(0, 0, 0);
      currentLocalLook.copy(COCKPIT_LOCAL_LOOK);
      currentLocalLookVel.set(0, 0, 0);
    }

    const goalPos = nextView === 'COCKPIT' ? COCKPIT_LOCAL_POS : CHASE_LOCAL_POS;
    const goalLook = nextView === 'COCKPIT' ? COCKPIT_LOCAL_LOOK : CHASE_LOCAL_LOOK;
    const zero = new THREE.Vector3(0, 0, 0);

    localPosCurve = buildC1CubicCurve(currentLocalPos, currentLocalVel, goalPos, zero, VIEW_TRANSITION_DURATION);
    localLookCurve = buildC1CubicCurve(currentLocalLook, currentLocalLookVel, goalLook, zero, VIEW_TRANSITION_DURATION);
    localT = 0;
    viewType = nextView;
    isTransitioning = true;
    return viewType;
  }

  function enterGodMode() {
    if (mode === 'GOD_FREE') {
      return;
    }
    if (mode !== 'GOD_RETURN') {
      preGodMode = mode;
      preGodViewType = viewType;
    }
    mode = 'GOD_FREE';
    dragging = false;
    freePos.copy(camera.position);
    freeVel.set(0, 0, 0);
    _tmpEuler.setFromQuaternion(camera.quaternion, 'YXZ');
    freeYaw = _tmpEuler.y;
    freePitch = _tmpEuler.x;
  }

  function exitGodMode(ship) {
    if (mode !== 'GOD_FREE') {
      return;
    }
    ship.root.updateMatrixWorld(true);
    let targetPos;
    let targetLook;
    if (preGodMode === 'ACTIVE' && preGodViewType === 'COCKPIT' && !isTransitioning) {
      targetPos = shipLocalToWorld(ship.root, COCKPIT_LOCAL_POS, new THREE.Vector3());
      targetLook = shipLocalToWorld(ship.root, COCKPIT_LOCAL_LOOK, new THREE.Vector3());
    } else {
      targetPos = currentWorldPos.clone();
      targetLook = currentWorldLook.clone();
    }

    const currentLookPoint = camera.position.clone().add(
      new THREE.Vector3(0, 0, -25).applyQuaternion(camera.quaternion)
    );
    const zero = new THREE.Vector3(0, 0, 0);
    godReturnPosCurve = buildC1CubicCurve(freePos, freeVel, targetPos, zero, GOD_RETURN_DURATION);
    godReturnLookCurve = buildC1CubicCurve(currentLookPoint, zero, targetLook, zero, GOD_RETURN_DURATION);
    godReturnT = 0;
    mode = 'GOD_RETURN';
  }

  function update(gameDt, realDt, ship, godInput) {
    ship.root.updateMatrixWorld(true);

    if (mode === 'GOD_FREE') {
      _tmpEuler.set(freePitch, freeYaw, 0, 'YXZ');
      _tmpQuat.setFromEuler(_tmpEuler);
      camera.quaternion.copy(_tmpQuat);

      _tmpShipForward.set(0, 0, -1).applyQuaternion(_tmpQuat);
      _tmpRight.set(1, 0, 0).applyQuaternion(_tmpQuat);
      _tmpUp.set(0, 1, 0);

      _tmpMove.set(0, 0, 0);
      if (godInput.forward) _tmpMove.add(_tmpShipForward);
      if (godInput.backward) _tmpMove.sub(_tmpShipForward);
      if (godInput.right) _tmpMove.add(_tmpRight);
      if (godInput.left) _tmpMove.sub(_tmpRight);
      if (godInput.up) _tmpMove.add(_tmpUp);
      if (godInput.down) _tmpMove.sub(_tmpUp);

      const moveSpeed = godInput.fast ? 260 : 58;
      if (_tmpMove.lengthSq() > 0) {
        _tmpMove.normalize().multiplyScalar(moveSpeed);
      }
      freeVel.copy(_tmpMove);
      freePos.addScaledVector(freeVel, realDt);
      camera.position.copy(freePos);
      return false;
    }

    if (mode === 'GOD_RETURN') {
      godReturnT = Math.min(1, godReturnT + realDt / GOD_RETURN_DURATION);
      evaluateCubicBezier(godReturnPosCurve.p0, godReturnPosCurve.p1, godReturnPosCurve.p2, godReturnPosCurve.p3, godReturnT, _tmpTargetPos);
      evaluateCubicBezier(godReturnLookCurve.p0, godReturnLookCurve.p1, godReturnLookCurve.p2, godReturnLookCurve.p3, godReturnT, _tmpTargetLook);
      camera.position.copy(_tmpTargetPos);
      camera.lookAt(_tmpTargetLook);
      if (godReturnT >= 1) {
        mode = preGodMode;
        if (mode === 'ACTIVE' && viewType === 'CHASE') {
          currentWorldPos.copy(_tmpTargetPos);
          currentWorldLook.copy(_tmpTargetLook);
          currentWorldVel.copy(ship.state.velocity);
          currentWorldLookVel.copy(ship.state.velocity);
          initChaseCurvesFromCurrent(ship);
        }
        return true;
      }
      return false;
    }

    if (gameDt <= 0) {
      return false;
    }

    if (mode === 'INTRO') {
      const done = advancePiecewisePath(introPath, gameDt, currentLocalPos, currentLocalVel);
      shipLocalToWorld(ship.root, currentLocalPos, currentWorldPos);
      const lookWeight = Math.min(1, (introPath.segmentIndex + introPath.t) / 1.4);
      const localLook = new THREE.Vector3().lerpVectors(
        new THREE.Vector3(0, 0.3, -2),
        CHASE_LOCAL_LOOK,
        lookWeight
      );
      shipLocalToWorld(ship.root, localLook, currentWorldLook);
      camera.position.copy(currentWorldPos);
      camera.lookAt(currentWorldLook);

      if (done) {
        mode = 'ACTIVE';
        currentWorldVel.copy(ship.state.velocity);
        currentWorldLookVel.copy(ship.state.velocity);
        initChaseCurvesFromCurrent(ship);
      }
      return false;
    }

    if (isTransitioning) {
      localT = Math.min(1, localT + gameDt / VIEW_TRANSITION_DURATION);
      evaluateCubicBezier(localPosCurve.p0, localPosCurve.p1, localPosCurve.p2, localPosCurve.p3, localT, currentLocalPos);
      evaluateCubicBezier(localLookCurve.p0, localLookCurve.p1, localLookCurve.p2, localLookCurve.p3, localT, currentLocalLook);
      shipLocalToWorld(ship.root, currentLocalPos, currentWorldPos);
      shipLocalToWorld(ship.root, currentLocalLook, currentWorldLook);
      camera.position.copy(currentWorldPos);
      camera.lookAt(currentWorldLook);

      if (localT >= 1) {
        isTransitioning = false;
        if (viewType === 'CHASE') {
          currentWorldVel.copy(ship.state.velocity);
          currentWorldLookVel.copy(ship.state.velocity);
          initChaseCurvesFromCurrent(ship);
        }
      }
      return false;
    }

    if (viewType === 'COCKPIT') {
      shipLocalToWorld(ship.root, COCKPIT_LOCAL_POS, currentWorldPos);
      shipLocalToWorld(ship.root, COCKPIT_LOCAL_LOOK, currentWorldLook);
      camera.position.copy(currentWorldPos);
      camera.lookAt(currentWorldLook);
      return false;
    }

    chaseRebuildTimer += gameDt;
    if (chaseRebuildTimer >= CHASE_REBUILD_INTERVAL) {
      chaseRebuildTimer = 0;
      evaluateCubicBezier(chasePosCurve.p0, chasePosCurve.p1, chasePosCurve.p2, chasePosCurve.p3, chaseT, _tmpPrevPos);
      evaluateCubicBezierVelocity(chasePosCurve, chaseT, currentWorldVel);
      evaluateCubicBezier(chaseLookCurve.p0, chaseLookCurve.p1, chaseLookCurve.p2, chaseLookCurve.p3, chaseT, _tmpPrevLook);
      evaluateCubicBezierVelocity(chaseLookCurve, chaseT, currentWorldLookVel);

      shipLocalToWorld(ship.root, CHASE_LOCAL_POS, _tmpTargetPos);
      shipLocalToWorld(ship.root, CHASE_LOCAL_LOOK, _tmpTargetLook);
      const futurePos = _tmpTargetPos.addScaledVector(ship.state.velocity, CHASE_HORIZON);
      const futureLook = _tmpTargetLook.addScaledVector(ship.state.velocity, CHASE_HORIZON);

      chasePosCurve = buildC1CubicCurve(_tmpPrevPos, currentWorldVel, futurePos, ship.state.velocity, CHASE_HORIZON);
      chaseLookCurve = buildC1CubicCurve(_tmpPrevLook, currentWorldLookVel, futureLook, ship.state.velocity, CHASE_HORIZON);
      chaseT = 0;
    }

    chaseT = Math.min(1, chaseT + gameDt / CHASE_HORIZON);
    evaluateCubicBezier(chasePosCurve.p0, chasePosCurve.p1, chasePosCurve.p2, chasePosCurve.p3, chaseT, currentWorldPos);
    evaluateCubicBezier(chaseLookCurve.p0, chaseLookCurve.p1, chaseLookCurve.p2, chaseLookCurve.p3, chaseT, currentWorldLook);
    camera.position.copy(currentWorldPos);
    camera.lookAt(currentWorldLook);
    return false;
  }

  function getViewLabel() {
    return viewType;
  }

  function getMode() {
    return mode;
  }

  return {
    startIntro,
    toggleView,
    enterGodMode,
    exitGodMode,
    update,
    getViewLabel,
    getMode
  };
}
