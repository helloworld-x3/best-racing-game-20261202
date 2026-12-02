// render.js — everything the player sees, drawn on one canvas. The look
// is a late-afternoon club circuit: deep green grass with mown stripes,
// warm grey asphalt with a faded centre line, red-and-white kerbs at the
// corners, a chequered start line, long soft shadows under the cars, and
// a quiet HUD that stays off the road. No images anywhere: every texture
// is painted from the same palette, so the game loads nothing at all.

import { CAR_LENGTH, CAR_WIDTH, formatLapTime } from './cars.js';
import { TOTAL_LAPS, playerPosition } from './race.js';
import { TRACK_HALF_WIDTH, trackBounds } from './track.js';

const GRASS_A = '#3f7a34';
const GRASS_B = '#37702e';
const ASPHALT = '#4a4a52';
const ASPHALT_EDGE = '#33333a';
const KERB_RED = '#c8442c';
const KERB_WHITE = '#e8e4d8';
const HUD_INK = '#f5f1e6';
const HUD_PANEL = 'rgba(12, 16, 12, 0.72)';

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawGrass(ctx, view, world) {
  // Mown stripes across the whole world, alternating two greens.
  const stripe = 130;
  for (let x = world.minX - stripe; x < world.maxX + stripe; x += stripe) {
    const stripeIndex = Math.floor(x / stripe);
    ctx.fillStyle = stripeIndex % 2 === 0 ? GRASS_A : GRASS_B;
    ctx.fillRect(x, world.minY - stripe, stripe, world.maxY - world.minY + stripe * 2);
  }
  // A few darker patches for texture, fixed positions so they never flicker.
  ctx.fillStyle = 'rgba(0, 0, 0, 0.06)';
  const patches = [[700, 500, 260, 150], [1500, 700, 300, 170], [900, 900, 220, 130], [500, 900, 180, 120], [1700, 1000, 240, 140]];
  for (const [x, y, w, h] of patches) {
    ctx.beginPath();
    ctx.ellipse(x, y, w, h, 0.4, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawTrackSurface(ctx, track) {
  const { samples } = track;
  // Asphalt: stroke the centreline thick, then a darker edge, then the
  // pale centre dashes, all in one pass down the loop.
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.beginPath();
  samples.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
  ctx.closePath();
  ctx.strokeStyle = ASPHALT_EDGE;
  ctx.lineWidth = TRACK_HALF_WIDTH * 2 + 10;
  ctx.stroke();
  ctx.strokeStyle = ASPHALT;
  ctx.lineWidth = TRACK_HALF_WIDTH * 2;
  ctx.stroke();
  // Faded centre dashes.
  ctx.setLineDash([26, 34]);
  ctx.strokeStyle = 'rgba(232, 228, 216, 0.4)';
  ctx.lineWidth = 4;
  ctx.stroke();
  ctx.setLineDash([]);
}

function drawKerbs(ctx, track) {
  // Red-and-white blocks hugging the outside of the two tightest corners:
  // the right-hand hairpin and the top S-bend. Blocks are laid along the
  // centreline at the outside edge, alternating colour.
  const zones = [
    { from: 0.30, to: 0.42, side: 1 },
    { from: 0.56, to: 0.66, side: -1 },
  ];
  for (const zone of zones) {
    const start = Math.floor(zone.from * track.samples.length);
    const end = Math.floor(zone.to * track.samples.length);
    for (let i = start; i < end; i += 2) {
      const [x, y] = track.samples[i % track.samples.length];
      const [tx, ty] = track.tangents[i % track.samples.length];
      const nx = -ty * zone.side;
      const ny = tx * zone.side;
      const edge = TRACK_HALF_WIDTH + 4;
      const block = Math.floor(i / 2) % 2 === 0 ? KERB_RED : KERB_WHITE;
      ctx.fillStyle = block;
      ctx.save();
      ctx.translate(x + nx * edge, y + ny * edge);
      ctx.rotate(Math.atan2(ty, tx));
      ctx.fillRect(-14, -8, 28, 16);
      ctx.restore();
    }
  }
}

function drawStartLine(ctx, track) {
  // Chequered line across the road at arc distance 0, drawn in the road's
  // own frame so the squares sit square to the direction of travel.
  const [sx, sy] = track.samples[0];
  const [tx, ty] = track.tangents[0];
  const cols = 8;
  const rows = 2;
  const cell = (TRACK_HALF_WIDTH * 2) / cols;
  const rowDepth = 11;
  ctx.save();
  ctx.translate(sx, sy);
  ctx.rotate(Math.atan2(ty, tx));
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      ctx.fillStyle = (r + c) % 2 === 0 ? '#f2efe6' : '#1c1c20';
      ctx.fillRect(-TRACK_HALF_WIDTH + c * cell, -rowDepth + r * rowDepth, cell, rowDepth);
    }
  }
  ctx.restore();
}

function drawSkids(ctx, skids) {
  ctx.fillStyle = '#1e1e1e';
  for (const [x, y, alpha] of skids) {
    ctx.globalAlpha = alpha * 0.5;
    ctx.beginPath();
    ctx.arc(x, y, 4, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

/** One car: soft shadow, body with a nose, roof, spoiler and driver number. */
export function drawCar(ctx, car) {
  ctx.save();
  ctx.translate(car.x, car.y);
  // Shadow, offset down-right as if the sun sits low in the west.
  ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
  ctx.beginPath();
  ctx.ellipse(5, 7, CAR_LENGTH * 0.58, CAR_WIDTH * 0.62, car.angle, 0, Math.PI * 2);
  ctx.fill();
  ctx.rotate(car.angle);
  const d = car.driver;
  // Body.
  ctx.fillStyle = d.dark;
  roundRect(ctx, -CAR_LENGTH / 2 - 1, -CAR_WIDTH / 2 - 1, CAR_LENGTH + 2, CAR_WIDTH + 2, 7);
  ctx.fill();
  ctx.fillStyle = d.color;
  roundRect(ctx, -CAR_LENGTH / 2, -CAR_WIDTH / 2, CAR_LENGTH, CAR_WIDTH, 6);
  ctx.fill();
  // Nose stripe and roof.
  ctx.fillStyle = d.light;
  ctx.fillRect(CAR_LENGTH / 2 - 12, -CAR_WIDTH / 2 + 4, 6, CAR_WIDTH - 8);
  ctx.fillStyle = 'rgba(20, 24, 30, 0.85)';
  roundRect(ctx, -8, -CAR_WIDTH / 2 + 5, 18, CAR_WIDTH - 10, 4);
  ctx.fill();
  // Rear spoiler.
  ctx.fillStyle = d.dark;
  ctx.fillRect(-CAR_LENGTH / 2 - 3, -CAR_WIDTH / 2 - 1, 5, CAR_WIDTH + 2);
  // Wheels.
  ctx.fillStyle = '#14161a';
  const wheelX = [-CAR_LENGTH / 2 + 8, CAR_LENGTH / 2 - 10];
  for (const wx of wheelX) {
    ctx.fillRect(wx, -CAR_WIDTH / 2 - 3, 9, 5);
    ctx.fillRect(wx, CAR_WIDTH / 2 - 2, 9, 5);
  }
  // Headlights.
  ctx.fillStyle = '#ffe9a8';
  ctx.fillRect(CAR_LENGTH / 2 - 1, -CAR_WIDTH / 2 + 3, 2, 4);
  ctx.fillRect(CAR_LENGTH / 2 - 1, CAR_WIDTH / 2 - 7, 2, 4);
  ctx.restore();
}

function drawMinimap(ctx, race, x, y, w, h) {
  const bounds = trackBounds(race.track);
  const scale = Math.min(w / (bounds.maxX - bounds.minX), h / (bounds.maxY - bounds.minY));
  const ox = x + (w - (bounds.maxX - bounds.minX) * scale) / 2 - bounds.minX * scale;
  const oy = y + (h - (bounds.maxY - bounds.minY) * scale) / 2 - bounds.minY * scale;
  ctx.save();
  ctx.fillStyle = 'rgba(12, 16, 12, 0.72)';
  roundRect(ctx, x - 8, y - 8, w + 16, h + 16, 10);
  ctx.fill();
  ctx.beginPath();
  race.track.samples.forEach(([sx, sy], i) => {
    const px = ox + sx * scale;
    const py = oy + sy * scale;
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  });
  ctx.closePath();
  ctx.strokeStyle = 'rgba(245, 241, 230, 0.85)';
  ctx.lineWidth = 3;
  ctx.stroke();
  for (const car of race.cars) {
    ctx.fillStyle = car.driver.color;
    ctx.beginPath();
    ctx.arc(ox + car.x * scale, oy + car.y * scale, car.driver.isPlayer ? 5 : 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.6)';
    ctx.lineWidth = 1;
    ctx.stroke();
  }
  ctx.restore();
}

function drawHud(ctx, race, width, height) {
  const player = race.player;
  const pos = playerPosition(race);
  ctx.save();
  ctx.textBaseline = 'middle';

  // Top-left: lap and position.
  ctx.fillStyle = HUD_PANEL;
  roundRect(ctx, 16, 14, 250, 64, 10);
  ctx.fill();
  ctx.fillStyle = HUD_INK;
  ctx.font = '700 26px system-ui, sans-serif';
  ctx.textAlign = 'left';
  const lapText = race.phase === 'finished' ? 'FINISH' : `LAP ${Math.max(1, Math.min(player.lap, TOTAL_LAPS))}/${TOTAL_LAPS}`;
  ctx.fillText(lapText, 30, 36);
  ctx.font = '700 20px system-ui, sans-serif';
  ctx.fillStyle = pos === 1 ? '#ffd34d' : HUD_INK;
  ctx.fillText(`${pos}${ordinalSuffix(pos)} / 4`, 30, 62);

  // Top-centre: race time and best lap.
  ctx.fillStyle = HUD_PANEL;
  roundRect(ctx, width / 2 - 130, 14, 260, 64, 10);
  ctx.fill();
  ctx.fillStyle = HUD_INK;
  ctx.font = '700 22px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(formatLapTime(race.raceMs), width / 2, 36);
  ctx.font = '500 15px system-ui, sans-serif';
  ctx.fillStyle = 'rgba(245, 241, 230, 0.75)';
  ctx.fillText(`BEST ${formatLapTime(player.bestLapMs)}`, width / 2, 60);

  // Top-right: speed, big, with a small bar.
  const kmh = Math.round(Math.abs(player.speed) * 0.32);
  ctx.fillStyle = HUD_PANEL;
  roundRect(ctx, width - 176, 14, 160, 64, 10);
  ctx.fill();
  ctx.fillStyle = HUD_INK;
  ctx.font = '700 34px system-ui, sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText(String(kmh), width - 66, 40);
  ctx.font = '600 13px system-ui, sans-serif';
  ctx.fillStyle = 'rgba(245, 241, 230, 0.75)';
  ctx.fillText('km/h', width - 30, 42);
  ctx.fillStyle = 'rgba(245, 241, 230, 0.25)';
  ctx.fillRect(width - 160, 64, 128, 5);
  ctx.fillStyle = player.offRoad ? '#e8392a' : '#7fd069';
  ctx.fillRect(width - 160, 64, 128 * Math.min(1, Math.abs(player.speed) / player.driver.topSpeed), 5);

  // Bottom-left: minimap.
  drawMinimap(ctx, race, 24, height - 150, 150, 108);

  // Bottom-right: standings.
  ctx.fillStyle = HUD_PANEL;
  roundRect(ctx, width - 216, height - 150, 200, 134, 10);
  ctx.fill();
  ctx.fillStyle = HUD_INK;
  ctx.font = '700 14px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('STANDINGS', width - 200, height - 132);
  const ordered = [...race.cars].sort((a, b) => b.totalProgress - a.totalProgress);
  ordered.forEach((car, i) => {
    const y = height - 108 + i * 26;
    ctx.fillStyle = car.driver.color;
    ctx.fillRect(width - 200, y - 6, 12, 12);
    ctx.fillStyle = car.driver.isPlayer ? '#ffd34d' : HUD_INK;
    ctx.font = `${car.driver.isPlayer ? '700' : '500'} 15px system-ui, sans-serif`;
    ctx.fillText(`${i + 1}. ${car.driver.name}`, width - 182, y);
    if (car.finished) {
      ctx.fillStyle = 'rgba(245, 241, 230, 0.75)';
      ctx.font = '500 13px system-ui, sans-serif';
      ctx.textAlign = 'right';
      ctx.fillText(formatLapTime(car.finishMs), width - 32, y);
      ctx.textAlign = 'left';
    }
  });

  // Flash message (fastest lap, etc).
  if (race.messageMs > 0 && race.message) {
    ctx.globalAlpha = Math.min(1, race.messageMs / 500);
    ctx.font = '700 22px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffd34d';
    ctx.fillText(race.message, width / 2, 108);
    ctx.globalAlpha = 1;
  }
  ctx.restore();
}

function ordinalSuffix(n) {
  if (n === 1) return 'st';
  if (n === 2) return 'nd';
  if (n === 3) return 'rd';
  return 'th';
}

function drawCountdown(ctx, race, width, height) {
  const shown = Math.ceil(race.countdownMs / 1000);
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '800 150px system-ui, sans-serif';
  ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
  ctx.fillText(shown > 0 ? String(shown) : 'GO!', width / 2 + 5, height / 2 + 6);
  ctx.fillStyle = shown > 0 ? '#f5f1e6' : '#7fd069';
  ctx.fillText(shown > 0 ? String(shown) : 'GO!', width / 2, height / 2);
  ctx.font = '600 20px system-ui, sans-serif';
  ctx.fillStyle = 'rgba(245, 241, 230, 0.85)';
  ctx.fillText('Hold ↑ to launch — first corner rewards braking early', width / 2, height / 2 + 110);
  ctx.restore();
}

function drawTitle(ctx, race, width, height) {
  ctx.save();
  ctx.fillStyle = 'rgba(10, 14, 10, 0.55)';
  ctx.fillRect(0, 0, width, height);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#f5f1e6';
  ctx.font = '800 84px system-ui, sans-serif';
  ctx.fillText('RIDGELINE RUSH', width / 2, height / 2 - 120);
  ctx.fillStyle = '#ffd34d';
  ctx.font = '600 24px system-ui, sans-serif';
  ctx.fillText('A POCKET GRAND PRIX · THREE LAPS · FOUR CARS', width / 2, height / 2 - 58);
  ctx.fillStyle = 'rgba(245, 241, 230, 0.9)';
  ctx.font = '500 19px system-ui, sans-serif';
  ctx.fillText('↑ / W accelerate · ↓ / S brake & reverse · ← → steer · SPACE handbrake', width / 2, height / 2 + 6);
  ctx.fillText('Beat Mara, Juno and Kai over 3 laps of the ridge circuit.', width / 2, height / 2 + 38);
  const pulse = 0.65 + 0.35 * Math.sin(Date.now() / 350);
  ctx.globalAlpha = pulse;
  ctx.fillStyle = '#7fd069';
  ctx.font = '700 26px system-ui, sans-serif';
  ctx.fillText('PRESS ENTER TO RACE', width / 2, height / 2 + 96);
  ctx.globalAlpha = 1;
  ctx.restore();
}

function drawResults(ctx, race, width, height) {
  const player = race.player;
  const pos = player.finishedPosition || playerPosition(race);
  ctx.save();
  ctx.fillStyle = 'rgba(10, 14, 10, 0.62)';
  ctx.fillRect(0, 0, width, height);
  const panelW = 520;
  const panelH = 380;
  const px = width / 2 - panelW / 2;
  const py = height / 2 - panelH / 2;
  ctx.fillStyle = 'rgba(16, 20, 16, 0.94)';
  roundRect(ctx, px, py, panelW, panelH, 16);
  ctx.fill();
  ctx.strokeStyle = 'rgba(245, 241, 230, 0.2)';
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = pos === 1 ? '#ffd34d' : '#f5f1e6';
  ctx.font = '800 40px system-ui, sans-serif';
  ctx.fillText(pos === 1 ? 'YOU WIN!' : `P${pos} — RACE OVER`, width / 2, py + 52);
  ctx.fillStyle = 'rgba(245, 241, 230, 0.85)';
  ctx.font = '500 18px system-ui, sans-serif';
  ctx.fillText(`Your time ${formatLapTime(player.finishMs || race.raceMs)} · Best lap ${formatLapTime(player.bestLapMs)}`, width / 2, py + 96);
  const ordered = [...race.cars].sort((a, b) => (a.finishMs || Infinity) - (b.finishMs || Infinity) || b.totalProgress - a.totalProgress);
  ordered.forEach((car, i) => {
    const y = py + 140 + i * 44;
    ctx.textAlign = 'left';
    ctx.fillStyle = car.driver.color;
    ctx.fillRect(px + 36, y - 10, 16, 16);
    ctx.fillStyle = car.driver.isPlayer ? '#ffd34d' : '#f5f1e6';
    ctx.font = `${car.driver.isPlayer ? '700' : '500'} 20px system-ui, sans-serif`;
    ctx.fillText(`${i + 1}. ${car.driver.fullName}`, px + 64, y);
    ctx.textAlign = 'right';
    ctx.fillStyle = 'rgba(245, 241, 230, 0.8)';
    ctx.font = '500 18px system-ui, sans-serif';
    ctx.fillText(car.finished ? formatLapTime(car.finishMs) : '—', px + panelW - 36, y);
  });
  ctx.textAlign = 'center';
  const pulse = 0.65 + 0.35 * Math.sin(Date.now() / 350);
  ctx.globalAlpha = pulse;
  ctx.fillStyle = '#7fd069';
  ctx.font = '700 20px system-ui, sans-serif';
  ctx.fillText('PRESS ENTER TO RACE AGAIN', width / 2, py + panelH - 36);
  ctx.globalAlpha = 1;
  ctx.restore();
}

/**
 * Draw one frame. `camera` is { x, y, zoom } in world units; the world is
 * drawn translated and scaled, the HUD on top in screen space.
 */
export function render(ctx, race, camera, width, height) {
  const bounds = trackBounds(race.track);
  ctx.clearRect(0, 0, width, height);
  ctx.fillStyle = GRASS_A;
  ctx.fillRect(0, 0, width, height);
  ctx.save();
  ctx.translate(width / 2, height / 2);
  ctx.scale(camera.zoom, camera.zoom);
  ctx.translate(-camera.x, -camera.y);
  drawGrass(ctx, { x: 0, y: 0 }, bounds);
  drawTrackSurface(ctx, race.track);
  drawKerbs(ctx, race.track);
  drawStartLine(ctx, race.track);
  drawSkids(ctx, race.skids);
  // Rivals first, player last so the player's car sits on top.
  for (const car of race.cars) {
    if (!car.driver.isPlayer) drawCar(ctx, car);
  }
  drawCar(ctx, race.player);
  ctx.restore();

  if (race.phase === 'racing' || race.phase === 'countdown' || race.phase === 'finished') {
    drawHud(ctx, race, width, height);
  }
  if (race.phase === 'countdown') drawCountdown(ctx, race, width, height);
  if (race.phase === 'title') drawTitle(ctx, race, width, height);
  if (race.phase === 'finished') drawResults(ctx, race, width, height);
}

/** Camera that frames the whole circuit, for the title screen and cover. */
export function overviewCamera(race, width, height) {
  const bounds = trackBounds(race.track);
  const zoom = Math.min(width / (bounds.maxX - bounds.minX), height / (bounds.maxY - bounds.minY)) * 0.96;
  return {
    x: (bounds.minX + bounds.maxX) / 2,
    y: (bounds.minY + bounds.maxY) / 2,
    zoom,
  };
}

/** Camera that follows the player with a little look-ahead. */
export function followCamera(race, width, height, zoom = 0.62) {
  const p = race.player;
  const look = 90;
  return {
    x: p.x + Math.cos(p.angle) * look,
    y: p.y + Math.sin(p.angle) * look,
    zoom,
  };
}
