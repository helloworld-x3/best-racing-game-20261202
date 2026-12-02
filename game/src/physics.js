// physics.js — the driving model. A car has a heading and a velocity
// vector; each step the engine pushes it forward, steering rotates the
// heading, and grip pulls the velocity back toward the heading. With the
// handbrake held, grip drops and the tail steps out, so a slide is a real
// choice: faster through a hairpin if you catch it, slower if you don't.
// Off the asphalt the car drags and loses grip; past the grass the old
// tyre wall pushes it back in with a speed penalty.

import { CAR_LENGTH, CAR_WIDTH } from './cars.js';
import { TRACK_HALF_WIDTH, lateralOffset, progressAt } from './track.js';

const WALL_MARGIN = 46; // grass beyond the white line before the tyre wall
const OFFROAD_DRAG = 1.9;
const OFFROAD_GRIP = 0.55;

/**
 * One physics step. `input` is { throttle, brake, steer, handbrake } with
 * throttle/brake 0..1 and steer -1..1. `dt` is seconds, capped by the caller.
 */
export function stepCar(track, car, input, dt) {
  const d = car.driver;
  const forwardX = Math.cos(car.angle);
  const forwardY = Math.sin(car.angle);

  // Split velocity into forward and sideways parts relative to the heading.
  let forwardSpeed = car.velX * forwardX + car.velY * forwardY;
  let sideSpeed = -car.velX * forwardY + car.velY * forwardX;

  // Steering: quicker at low speed, lazier at the top end, and it only
  // bites while the car is moving.
  const speedFactor = Math.min(Math.abs(forwardSpeed) / 220, 1);
  const steerAuthority = 2.6 * (1 - 0.45 * speedFactor);
  const reversing = forwardSpeed < -1;
  const steerDirection = reversing ? -1 : 1;
  car.steer += (input.steer - car.steer) * Math.min(1, dt * 10);
  car.angle += car.steer * steerAuthority * steerDirection * dt * Math.min(1, Math.abs(forwardSpeed) / 60 + 0.25);

  // Engine and brakes.
  if (input.throttle > 0) forwardSpeed += d.acceleration * input.throttle * dt;
  if (input.brake > 0) {
    if (forwardSpeed > 5) forwardSpeed -= 620 * input.brake * dt;
    else forwardSpeed -= 260 * input.brake * dt; // reverse, gently
  }

  // Drag and rolling resistance, plus the off-road penalty. Top speed is
  // also capped on the grass so cutting a corner never pays.
  const lateral = lateralOffset(track, car.x, car.y, car.trackHint);
  car.offRoad = Math.abs(lateral) > TRACK_HALF_WIDTH;
  const drag = 0.28 + (car.offRoad ? OFFROAD_DRAG : 0);
  forwardSpeed -= forwardSpeed * drag * dt * 0.55;
  if (forwardSpeed > d.topSpeed) forwardSpeed = d.topSpeed;
  if (car.offRoad && forwardSpeed > d.topSpeed * 0.55) forwardSpeed = d.topSpeed * 0.55;
  if (forwardSpeed < -140) forwardSpeed = -140;

  // Grip: bleed the sideways velocity away. Handbrake cuts grip hard and
  // lets the car rotate a touch more, which is the drift.
  let grip = d.grip;
  if (car.offRoad) grip *= OFFROAD_GRIP;
  if (input.handbrake) {
    grip *= 0.32;
    car.angle += car.steer * 0.9 * dt * steerDirection;
  }
  const gripFactor = Math.exp(-grip * dt);
  sideSpeed *= gripFactor;
  car.drifting = Math.abs(sideSpeed) > 90 && Math.abs(forwardSpeed) > 120;
  if (car.drifting) {
    sideSpeed *= Math.exp(-0.4 * dt); // a slide keeps sliding a little
  }

  // Recompose the velocity and move.
  const nx = Math.cos(car.angle);
  const ny = Math.sin(car.angle);
  car.velX = nx * forwardSpeed - ny * sideSpeed;
  car.velY = ny * forwardSpeed + nx * sideSpeed;
  car.x += car.velX * dt;
  car.y += car.velY * dt;
  car.speed = Math.hypot(car.velX, car.velY);

  // The tyre wall: past the grass, shove the car back toward the road and
  // take a bite out of its speed, with a little scrape.
  const after = lateralOffset(track, car.x, car.y, car.trackHint);
  if (Math.abs(after) > TRACK_HALF_WIDTH + WALL_MARGIN) {
    const over = Math.abs(after) - (TRACK_HALF_WIDTH + WALL_MARGIN);
    const side = Math.sign(after);
    // Push back along the centreline normal.
    const prog = progressAt(track, car.x, car.y, car.trackHint);
    const idx = prog.index;
    const [tx, ty] = track.tangents[idx];
    const normalX = -ty * side;
    const normalY = tx * side;
    car.x -= normalX * (over + 2);
    car.y -= normalY * (over + 2);
    car.velX *= 0.62;
    car.velY *= 0.62;
    car.speed *= 0.62;
  }

  // Keep the nearest-sample hint warm for the next step.
  const prog = progressAt(track, car.x, car.y, car.trackHint);
  car.trackHint = prog.index;
  car.progress = prog.distance;
}

/** Soft body contact between cars: overlapping circles push apart. */
export function collideCars(cars) {
  const radius = (CAR_LENGTH + CAR_WIDTH) / 2.6;
  for (let i = 0; i < cars.length; i++) {
    for (let j = i + 1; j < cars.length; j++) {
      const a = cars[i];
      const b = cars[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const dist = Math.hypot(dx, dy);
      const min = radius * 2;
      if (dist > 0.01 && dist < min) {
        const push = (min - dist) / 2;
        const nx = dx / dist;
        const ny = dy / dist;
        a.x -= nx * push;
        a.y -= ny * push;
        b.x += nx * push;
        b.y += ny * push;
        // Trade a little speed along the contact normal.
        const rel = (b.velX - a.velX) * nx + (b.velY - a.velY) * ny;
        if (rel < 0) {
          const impulse = -rel * 0.4;
          a.velX -= nx * impulse;
          a.velY -= ny * impulse;
          b.velX += nx * impulse;
          b.velY += ny * impulse;
        }
      }
    }
  }
}
