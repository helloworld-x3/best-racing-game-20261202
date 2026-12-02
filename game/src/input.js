// input.js — keyboard state for Ridgeline Rush. Arrow keys and WASD both
// drive; Space is the handbrake; Enter starts (and restarts) a race.
// The page never scrolls on game keys, and holding a key never repeats
// the start action: Enter is edge-triggered through `consumeStart()`.

const GAME_KEYS = new Set([
  'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight',
  'KeyW', 'KeyA', 'KeyS', 'KeyD', 'Space', 'Enter',
]);

export function createInput() {
  const keys = new Set();
  let startPressed = false;

  function onKeyDown(event) {
    if (!GAME_KEYS.has(event.code)) return;
    event.preventDefault();
    if (event.repeat) return;
    keys.add(event.code);
    if (event.code === 'Enter') startPressed = true;
  }

  function onKeyUp(event) {
    keys.delete(event.code);
  }

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', () => keys.clear());

  return {
    /** The driving input for this frame, normalised to 0..1 / -1..1. */
    driving() {
      const up = keys.has('ArrowUp') || keys.has('KeyW');
      const down = keys.has('ArrowDown') || keys.has('KeyS');
      const left = keys.has('ArrowLeft') || keys.has('KeyA');
      const right = keys.has('ArrowRight') || keys.has('KeyD');
      return {
        throttle: up ? 1 : 0,
        brake: down ? 1 : 0,
        steer: (left ? -1 : 0) + (right ? 1 : 0),
        handbrake: keys.has('Space'),
      };
    },
    /** True once per Enter press. */
    consumeStart() {
      const pressed = startPressed;
      startPressed = false;
      return pressed;
    },
    /** Held for the shot presets: a scripted driver can hold keys down. */
    hold(code) {
      keys.add(code);
    },
    release(code) {
      keys.delete(code);
    },
    get anyKey() {
      return keys.size > 0;
    },
  };
}
