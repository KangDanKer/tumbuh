// Keyboard and mouse for first-person play: WASD and Shift walk and sprint, Space jumps or swims,
// the mouse looks when the pointer is locked, left click breaks or harvests, right click places or
// plants, 1-9 and 0 choose a hotbar slot, E waters, P pauses and R restarts. Held keys and one-shot
// presses are kept apart so the fixed step sees each click once.

const SENSITIVITY = 0.0022;
const PITCH_LIMIT = 1.45;

export function createInput(canvas) {
  const held = new Set();
  const state = {
    yaw: 0,
    pitch: -0.12,
    dx: 0,
    dy: 0,
    breakPressed: false,
    placePressed: false,
    waterPressed: false,
    slot: -1,
    confirm: false,
    pause: false,
    restart: false,
    locked: false,
  };

  window.addEventListener('keydown', (event) => {
    held.add(event.code);
    if (event.code === 'Space' || event.code.startsWith('Arrow')) event.preventDefault();
    if (event.repeat) return;
    if (/^Digit[1-9]$/.test(event.code)) state.slot = Number(event.code.slice(5)) - 1;
    else if (event.code === 'Digit0') state.slot = 9;
    else if (event.code === 'KeyE') state.waterPressed = true;
    else if (event.code === 'KeyP') state.pause = true;
    else if (event.code === 'KeyR') state.restart = true;
    else if (event.code === 'Enter') state.confirm = true;
  });
  window.addEventListener('keyup', (event) => held.delete(event.code));
  window.addEventListener('blur', () => held.clear());
  canvas.addEventListener('contextmenu', (event) => event.preventDefault());
  document.addEventListener('pointerlockchange', () => {
    state.locked = document.pointerLockElement === canvas;
  });
  document.addEventListener('mousemove', (event) => {
    if (!state.locked) return;
    state.yaw += event.movementX * SENSITIVITY;
    state.pitch = Math.max(-PITCH_LIMIT, Math.min(PITCH_LIMIT, state.pitch - event.movementY * SENSITIVITY));
  });
  canvas.addEventListener('mousedown', (event) => {
    if (!state.locked) return;
    if (event.button === 0) state.breakPressed = true;
    if (event.button === 2) state.placePressed = true;
  });
  canvas.addEventListener('wheel', (event) => {
    if (!state.locked) return;
    const step = event.deltaY > 0 ? 1 : -1;
    state.slot = (state.slot < 0 ? 0 : state.slot + step + 10) % 10;
  }, { passive: true });

  return {
    state,
    held,
    move() {
      const forward = (held.has('KeyW') || held.has('ArrowUp') ? 1 : 0) - (held.has('KeyS') || held.has('ArrowDown') ? 1 : 0);
      const strafe = (held.has('KeyD') || held.has('ArrowRight') ? 1 : 0) - (held.has('KeyA') || held.has('ArrowLeft') ? 1 : 0);
      return { forward, strafe, jump: held.has('Space'), sprint: held.has('ShiftLeft') || held.has('ShiftRight') };
    },
    takeFrame() {
      const frame = {
        breakPressed: state.breakPressed,
        placePressed: state.placePressed,
        waterPressed: state.waterPressed,
        slot: state.slot,
        confirm: state.confirm,
        pause: state.pause,
        restart: state.restart,
      };
      state.breakPressed = false;
      state.placePressed = false;
      state.waterPressed = false;
      state.slot = -1;
      state.confirm = false;
      state.pause = false;
      state.restart = false;
      return frame;
    },
  };
}

export function requestLock(canvas) {
  if (document.pointerLockElement !== canvas) canvas.requestPointerLock?.();
}

export function releaseLock() {
  if (document.pointerLockElement) document.exitPointerLock?.();
}
