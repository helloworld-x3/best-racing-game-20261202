// cars.js — the four cars of Ridgeline Rush. Each entry is one driver with
// a distinct silhouette, paint and handling character, so the field reads
// at a glance and the cars genuinely play differently: the player's car is
// the quickest off the line but twitchiest at the limit, while the rivals
// trade top speed for stability in different ways.

export const CAR_LENGTH = 46;
export const CAR_WIDTH = 24;

export const DRIVERS = [
  {
    id: 'you',
    name: 'YOU',
    fullName: 'You — the rookie',
    color: '#e8392a', // signal red
    dark: '#8f1d12',
    light: '#ff7a5c',
    topSpeed: 560,
    acceleration: 430,
    grip: 3.4,
    isPlayer: true,
  },
  {
    id: 'mara',
    name: 'MARA',
    fullName: 'Mara Voss',
    color: '#0f9d8f', // deep teal
    dark: '#07584f',
    light: '#4fd8c6',
    topSpeed: 548,
    acceleration: 415,
    grip: 3.9,
    isPlayer: false,
  },
  {
    id: 'juno',
    name: 'JUNO',
    fullName: 'Juno Park',
    color: '#f2a007', // marigold
    dark: '#8a5c00',
    light: '#ffcf5e',
    topSpeed: 566,
    acceleration: 395,
    grip: 3.2,
    isPlayer: false,
  },
  {
    id: 'kai',
    name: 'KAI',
    fullName: 'Kai Ito',
    color: '#7b5cff', // violet
    dark: '#3d2a99',
    light: '#b3a1ff',
    topSpeed: 540,
    acceleration: 440,
    grip: 4.1,
    isPlayer: false,
  },
];

/** A fresh car state, parked at (x, y) facing `angle` (radians, 0 = east). */
export function createCar(driver, x, y, angle) {
  return {
    driver,
    x,
    y,
    angle,
    speed: 0,
    // Velocity is split into forward and sideways parts each step, which is
    // what makes the drift feel: grip bleeds the sideways part away.
    velX: 0,
    velY: 0,
    steer: 0,
    drifting: false,
    offRoad: false,
    // Race bookkeeping, filled in by race.js. lap is 0 on the grid: the
    // first crossing of the start line starts lap 1.
    lap: 0,
    progress: 0, // arc distance along the centreline this lap
    totalProgress: 0, // laps completed * track length + progress
    lastLapMs: 0,
    bestLapMs: 0,
    lapStartMs: 0,
    finished: false,
    finishMs: 0,
    trackHint: 0,
    finishedPosition: 0,
    // Skid marks the car leaves behind, as [x, y, alpha] triplets.
    skidTrail: [],
  };
}

/** The starting order, slowest qualifier first so the player starts last. */
export const GRID_ORDER = ['kai', 'juno', 'mara', 'you'];

export function driverById(id) {
  return DRIVERS.find((d) => d.id === id);
}
export function paceNote(car) {
  if (car.bestLapMs > 0) return `best ${formatLapTime(car.bestLapMs)}`;
  return 'no clean lap yet';
}

export function formatLapTime(ms) {
  if (!ms || ms <= 0) return '--:--.---';
  const total = Math.floor(ms);
  const minutes = Math.floor(total / 60000);
  const seconds = Math.floor((total % 60000) / 1000);
  const millis = total % 1000;
  return `${minutes}:${String(seconds).padStart(2, '0')}.${String(millis).padStart(3, '0')}`;
}
