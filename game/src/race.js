// race.js — the race itself: countdown, laps, positions, timing and the
// three AI rivals. The player starts at the back of a 2-by-2 grid and has
// three laps to fight through the field. Positions come from total progress
// (laps completed times track length plus progress this lap), so a car
// that has crossed the line more often always ranks ahead.

import { DRIVERS, GRID_ORDER, createCar, driverById, formatLapTime } from './cars.js';
import { buildTrack, curvatureAhead, gridSlot, pointAtDistance } from './track.js';
import { collideCars, stepCar } from './physics.js';

export const TOTAL_LAPS = 3;
export const COUNTDOWN_MS = 3000;

export function createRace() {
  const track = buildTrack();
  const cars = [];
  GRID_ORDER.forEach((driverId, slot) => {
    const driver = driverById(driverId);
    const spot = gridSlot(track, slot, GRID_ORDER.length);
    cars.push(createCar(driver, spot.x, spot.y, spot.angle));
  });
  const player = cars.find((c) => c.driver.isPlayer);
  return {
    track,
    cars,
    player,
    phase: 'title', // title | countdown | racing | finished
    countdownMs: COUNTDOWN_MS,
    lastBeep: 4,
    raceMs: 0,
    standings: cars.map((c) => c.driver.id),
    finishOrder: [],
    skids: [],
    message: '',
    messageMs: 0,
    startedAt: 0,
  };
}

/** Back to the grid, same drivers, same track. */
export function resetRace(race) {
  const fresh = createRace();
  race.cars = fresh.cars;
  race.player = fresh.player;
  race.phase = 'countdown';
  race.countdownMs = COUNTDOWN_MS;
  race.lastBeep = 4;
  race.raceMs = 0;
  race.standings = fresh.standings;
  race.finishOrder = [];
  race.skids = [];
  race.message = '';
  race.messageMs = 0;
  race.startedAt = 0;
}

export function startRace(race) {
  resetRace(race);
}

function angleDifference(a, b) {
  let d = a - b;
  while (d > Math.PI) d -= 2 * Math.PI;
  while (d < -Math.PI) d += 2 * Math.PI;
  return d;
}

/**
 * One AI driver's input for this step: chase a point ahead on the racing
 * line, brake early when the road bends, and lift a little when boxed in
 * behind a slower car. Each driver also carries a small pace wobble so the
 * field does not drive in a train.
 */
export function aiInput(race, car, nowMs) {
  const track = race.track;
  const lookAhead = 150 + Math.abs(car.speed) * 0.55;
  const target = pointAtDistance(track, car.progress + lookAhead);
  const desired = Math.atan2(target.y - car.y, target.x - car.x);
  const steerError = angleDifference(desired, car.angle);
  const steer = Math.max(-1, Math.min(1, steerError * 2.4));

  const bend = curvatureAhead(track, car.progress, 320);
  const cornerSpeed = 560 - bend * 330;
  const wobble = 1 + 0.04 * Math.sin(nowMs / 2400 + car.driver.name.charCodeAt(0));
  const targetSpeed = Math.min(car.driver.topSpeed, cornerSpeed) * wobble;

  // Lift when close behind another car, to avoid ramming it every lap.
  let blocked = false;
  for (const other of race.cars) {
    if (other === car) continue;
    const dx = other.x - car.x;
    const dy = other.y - car.y;
    const ahead = dx * Math.cos(car.angle) + dy * Math.sin(car.angle);
    const side = Math.abs(-dx * Math.sin(car.angle) + dy * Math.cos(car.angle));
    if (ahead > 0 && ahead < 90 && side < 40) blocked = true;
  }

  const throttle = car.speed < targetSpeed && !blocked ? 1 : 0;
  const brake = car.speed > targetSpeed + 25 ? 1 : 0;
  return { throttle, brake, steer, handbrake: false };
}

function recordLap(race, car) {
  const lapMs = race.raceMs - car.lapStartMs;
  car.lastLapMs = lapMs;
  const isBest = car.bestLapMs === 0 || lapMs < car.bestLapMs;
  if (isBest) car.bestLapMs = lapMs;
  car.lapStartMs = race.raceMs;
  if (car.driver.isPlayer) {
    race.message = isBest
      ? `LAP ${car.lap} · ${formatLapTime(lapMs)} — FASTEST LAP`
      : `LAP ${car.lap} · ${formatLapTime(lapMs)}`;
    race.messageMs = 2000;
  }
}

function updatePositions(race) {
  const ordered = [...race.cars].sort((a, b) => b.totalProgress - a.totalProgress);
  race.standings = ordered.map((c) => c.driver.id);
  return ordered;
}

export function playerPosition(race) {
  return race.standings.indexOf(race.player.driver.id) + 1;
}

/** Advance the race by dt seconds. `input` is the player's keyboard input. */
export function updateRace(race, input, dt, nowMs, sound) {
  if (race.phase === 'countdown') {
    race.countdownMs -= dt * 1000;
    const shown = Math.ceil(race.countdownMs / 1000);
    if (shown !== race.lastBeep && shown >= 0) {
      race.lastBeep = shown;
      if (sound) sound.beep(shown === 0 ? 880 : 440, 0.14);
    }
    if (race.countdownMs <= 0) {
      race.phase = 'racing';
      race.startedAt = nowMs;
      for (const car of race.cars) car.lapStartMs = 0;
      if (sound) sound.beep(880, 0.3);
    }
    return;
  }
  if (race.phase !== 'racing') return;

  race.raceMs += dt * 1000;
  if (race.messageMs > 0) race.messageMs -= dt * 1000;

  for (const car of race.cars) {
    if (car.finished) continue;
    const carInput = car.driver.isPlayer ? input : aiInput(race, car, nowMs);
    const prevProgress = car.progress;
    stepCar(race.track, car, carInput, dt);
    // Lap detection: progress wrapped from near the end to near the start.
    // Lap 0 is the run from the grid to the line: the first crossing starts
    // lap 1 rather than completing one, so a race is three full laps.
    if (prevProgress > race.track.length * 0.75 && car.progress < race.track.length * 0.25) {
      if (car.lap === 0) {
        car.lap = 1;
        car.lapStartMs = race.raceMs;
      } else {
        recordLap(race, car);
        car.lap += 1;
        if (car.lap > TOTAL_LAPS) {
          car.finished = true;
          car.finishMs = race.raceMs;
          car.finishedPosition = race.finishOrder.length + 1;
          race.finishOrder.push(car.driver.id);
          if (car.driver.isPlayer) {
            race.phase = 'finished';
            if (sound) sound.fanfare();
          }
        }
      }
    }
    car.totalProgress = (car.lap - 1) * race.track.length + car.progress;
    if (car.drifting) {
      const rearX = car.x - Math.cos(car.angle) * 16;
      const rearY = car.y - Math.sin(car.angle) * 16;
      car.skidTrail.push([rearX, rearY, 0.55]);
      if (car.skidTrail.length > 220) car.skidTrail.splice(0, car.skidTrail.length - 220);
    }
    for (const mark of car.skidTrail) mark[2] *= Math.pow(0.5, dt / 6);
  }

  // One shared skid list for the renderer, rebuilt cheaply each frame.
  race.skids.length = 0;
  for (const car of race.cars) {
    for (const mark of car.skidTrail) {
      if (mark[2] > 0.03) race.skids.push(mark);
    }
  }

  collideCars(race.cars);
  updatePositions(race);

  if (sound) {
    sound.setEngine(race.player.speed, race.player.driver.topSpeed, race.player.drifting);
  }
}

export { formatLapTime };
