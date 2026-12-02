// main.js — Ridgeline Rush bootstrap: canvas sizing, the frame loop, the
// camera, and the ?shot= presets the screenshots use. In normal play the
// game opens on the title screen; Enter starts the countdown, three laps
// run, and Enter again races again. The presets fast-forward a scripted
// race so a screenshot shows the game mid-flight without a human driver.

import { createRace, startRace, updateRace, aiInput } from './race.js';
import { createInput } from './input.js';
import { createSound } from './audio.js';
import { followCamera, overviewCamera, render } from './render.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusLine = document.getElementById('status');

const race = createRace();
const input = createInput();
const sound = createSound();
window.__race = race;

let width = 0;
let height = 0;
let devicePixelRatio = 1;

function resize() {
  devicePixelRatio = Math.min(window.devicePixelRatio || 1, 2);
  width = window.innerWidth;
  height = window.innerHeight;
  canvas.width = Math.round(width * devicePixelRatio);
  canvas.height = Math.round(height * devicePixelRatio);
  ctx.setTransform(devicePixelRatio, 0, 0, devicePixelRatio, 0, 0);
}

window.addEventListener('resize', resize);
resize();

// The camera eases toward its target so the frame never snaps.
let camera = overviewCamera(race, width, height);
let cameraTarget = camera;

function easeCamera(dt) {
  const k = 1 - Math.exp(-dt * 4.5);
  camera.x += (cameraTarget.x - camera.x) * k;
  camera.y += (cameraTarget.y - camera.y) * k;
  camera.zoom += (cameraTarget.zoom - camera.zoom) * k;
}

function pickCamera() {
  if (race.phase === 'title') {
    cameraTarget = overviewCamera(race, width, height);
  } else {
    cameraTarget = followCamera(race, width, height, 0.62);
  }
}

/** Drive the player with the same racing line the AI uses. */
function autopilotInput(nowMs) {
  return aiInput(race, race.player, nowMs);
}

/**
 * Fast-forward the race in fixed steps without rendering, so a screenshot
 * preset lands mid-race. The player is autopiloted; the clock advances in
 * 1/60s steps and the loop stops early once the player has finished.
 */
function fastForward(seconds, untilFinished) {
  const step = 1 / 60;
  const steps = Math.ceil(seconds / step);
  let nowMs = 0;
  for (let i = 0; i < steps; i++) {
    nowMs += step * 1000;
    if (race.phase === 'countdown') {
      race.countdownMs -= step * 1000;
      if (race.countdownMs <= 0) {
        race.phase = 'racing';
        for (const car of race.cars) car.lapStartMs = 0;
      }
      continue;
    }
    if (race.phase !== 'racing') break;
    updateRace(race, autopilotInput(nowMs), step, nowMs, null);
    if (untilFinished && race.phase === 'finished') break;
  }
}

// Screenshot presets, read from the query string. They are part of the
// game, not a test hook: ?shot=title shows the circuit from above with
// the title card, ?shot=race drops into lap two mid-battle, and
// ?shot=finish shows the results after a full three laps.
const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
if (shot === 'race') {
  startRace(race);
  fastForward(18, false);
  race.phase = 'racing';
  camera = followCamera(race, width, height, 0.62);
  cameraTarget = camera;
} else if (shot === 'finish') {
  startRace(race);
  fastForward(150, true);
  camera = followCamera(race, width, height, 0.62);
  cameraTarget = camera;
} else {
  // Title: park the four cars on the grid so the cover shows the field.
  camera = overviewCamera(race, width, height);
  cameraTarget = camera;
}

let lastNow = performance.now();
let shotReady = false;
let framesDrawn = 0;

function frame(now) {
  const dt = Math.min((now - lastNow) / 1000, 1 / 30);
  lastNow = now;

  if (race.phase === 'title' || race.phase === 'finished') {
    if (input.consumeStart()) {
      sound.unlock();
      startRace(race);
    }
  } else {
    sound.unlock();
    updateRace(race, input.driving(), dt, now, sound);
  }

  pickCamera();
  easeCamera(dt);
  render(ctx, race, camera, width, height);

  const player = race.player;
  const lapText = race.phase === 'racing'
    ? `Lap ${Math.max(1, Math.min(player.lap, 3))} of 3, ${Math.round(Math.abs(player.speed) * 0.32)} kilometres per hour`
    : race.phase;
  statusLine.textContent = `Ridgeline Rush — ${lapText}`;

  // Give the camera two frames to settle before a screenshot is taken.
  framesDrawn += 1;
  if (!shotReady && framesDrawn >= 2) {
    shotReady = true;
    window.__shotReady = true;
  }
  requestAnimationFrame(frame);
}

requestAnimationFrame(frame);
