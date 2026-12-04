export const DT = 1 / 60;
export const W = 800, H = 520;
const THRUST = 115, TURN = 1.8, BURN = 8, FOOT = 15;
const MAX_LANDING_SPEED = 35, MAX_LANDING_DRIFT = 25;

function random(seed) {
  return () => {
    seed ^= seed << 13;
    seed ^= seed >>> 17;
    seed ^= seed << 5;
    return (seed >>> 0) / 4294967296;
  };
}

function motion(state, gravity, turn, thrust, direction) {
  if (direction < 0) {
    state.x -= state.vx * DT;
    state.y -= state.vy * DT;
  }
  const angle = direction > 0 ? state.angle + turn * TURN * DT : state.angle;
  state.vx += direction * (thrust ? THRUST * Math.sin(angle) : 0) * DT;
  state.vy += direction * (gravity - (thrust ? THRUST * Math.cos(angle) : 0)) * DT;
  state.angle += direction * turn * TURN * DT;
  if (direction > 0) {
    state.x += state.vx * DT;
    state.y += state.vy * DT;
  }
}

function terrain(level, x) {
  const index = Math.max(0, Math.min(19, Math.floor(x / 40)));
  return level.ground[index] + (level.ground[index + 1] - level.ground[index]) * (x / 40 - index);
}

export function tick(level, state, turn, thrust) {
  if (state.result) return;
  thrust = thrust && state.fuel >= BURN * DT;
  if (thrust) state.fuel -= BURN * DT;
  motion(state, level.gravity, turn, thrust, 1);
  if (state.x < 14 || state.x > W - 14 || state.y < 20) {
    state.result = 'bounds';
    return;
  }
  if ([state.x - 12, state.x, state.x + 12].some(x => state.y + FOOT >= terrain(level, x))) {
    const onPad = Math.abs(state.x - level.pad) <= level.width / 2 - 12;
    state.result = onPad && Math.abs(state.vx) <= MAX_LANDING_DRIFT && state.vy >= 0 && state.vy <= MAX_LANDING_SPEED &&
      Math.abs(Math.atan2(Math.sin(state.angle), Math.cos(state.angle))) <= 0.16 ? 'landed' : 'crash';
  }
}

export function createLevel(number) {
  let hash = 2166136261;
  for (const digit of String(number)) hash = Math.imul(hash ^ digit.charCodeAt(0), 16777619);
  const rand = random(hash || 1);
  for (let attempt = 0; attempt <= 48; attempt++) {
    const easy = attempt === 48;
    const gravity = easy ? 35 : 15 + Math.floor(rand() * 37);
    const pad = easy ? 400 : 240 + 40 * Math.floor(rand() * 9);
    const width = easy || number === 1n ? 160 : 80;
    const floor = easy ? 430 : 410 + 20 * Math.floor(rand() * 4);
    const ground = Array.from({length: 21}, (_, i) =>
      Math.abs(i * 40 - pad) <= width / 2 ? floor : floor - 75 + rand() * 105);
    const bank = easy ? 0 : (rand() < 0.5 ? -1 : 1);
    const rotation = 7 + Math.floor(rand() * 13);
    const controls = [];
    function phase(frames, turn, thrust) {
      for (let i = 0; i < frames; i++) controls.push([turn, thrust]);
    }
    if (easy) {
      phase(90, 0, false);
      phase(90, 0, true);
    } else {
      phase(66 + Math.floor(rand() * 53), 0, false);
      phase(rotation, bank, false);
      phase(24 + Math.floor(rand() * 20), 0, true);
      phase(rotation, -bank, true);
      phase(38 + Math.floor(rand() * 17), 0, true);
    }
    phase(12, 0, false);

    const start = {x: pad, y: floor - FOOT + 0.015, vx: 0, vy: 12, angle: 0,
      fuel: 1.5 * (BURN * controls.filter(([, thrust]) => thrust).length * DT + (number === 1n ? 22 : 14))};
    for (let i = controls.length - 1; i >= 0; i--) {
      motion(start, gravity, ...controls[i], -1);
    }
    if (start.x < 35 || start.x > W - 35 || start.y < 32 || start.y > floor - 80) continue;
    const level = {gravity, pad, width, ground, start, biome: Math.floor(rand() * 5)};
    const replay = {...start};
    for (const input of controls) tick(level, replay, ...input);
    if (replay.result === 'landed') return {...level, controls};
  }
  throw new Error('The reference landing failed validation.');
}
