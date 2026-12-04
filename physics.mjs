export const DT = 1 / 60;
export const W = 800, H = 520;
const THRUST = 115, TURN = 1.8, BURN = 8, FOOT = 14, HALF_GEAR = 12;
const MAX_LANDING_SPEED = 35, MAX_LANDING_DRIFT = 25;
const MAX_SLOPE = 0.28, MAX_TILT_ERROR = 0.16;
const MAX_ROUGHNESS = 3;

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

export function terrain(level, x) {
  const index = Math.max(0, Math.min(19, Math.floor(x / 40)));
  return level.ground[index] + (level.ground[index + 1] - level.ground[index]) * (x / 40 - index);
}

function groundProfile(level, x, span) {
  const left = terrain(level, x - span);
  const right = terrain(level, x + span);
  const middle = terrain(level, x);
  const slope = Math.atan2(right - left, 2 * span);
  const gentle = Math.abs(slope) <= MAX_SLOPE &&
    Math.abs(middle - (left + right) / 2) <= MAX_ROUGHNESS;
  return {left, right, middle, slope, gentle};
}

export function landingZones(level) {
  const zones = [];
  for (let x = 20; x <= W - 20; x += 2) {
    if (!groundProfile(level, x, HALF_GEAR).gentle) continue;
    const last = zones.at(-1);
    if (last && last.end === x - 2) last.end = x;
    else zones.push({start: x, end: x});
  }
  return zones.filter(({start, end}) => end - start >= 18);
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
  const sin = Math.sin(state.angle), cos = Math.cos(state.angle);
  const gearX = state.x - FOOT * sin;
  const gearY = state.y + FOOT * cos;
  const span = HALF_GEAR * cos;
  const {left, right, middle, slope, gentle} = groundProfile(level, gearX, span);
  const leftGap = left - (gearY - HALF_GEAR * sin);
  const rightGap = right - (gearY + HALF_GEAR * sin);
  const angle = Math.atan2(sin, cos);
  const hullHitsGround = state.y - 16 * cos >= terrain(level, state.x + 16 * sin) ||
    state.y >= terrain(level, state.x);
  if (hullHitsGround || Math.min(leftGap, rightGap, middle - gearY) <= 0) {
    state.result = !hullHitsGround && gentle &&
      Math.abs(angle - slope) <= MAX_TILT_ERROR &&
      Math.abs(leftGap - rightGap) <= 4 && Math.abs(state.vx) <= MAX_LANDING_DRIFT &&
      state.vy >= 0 && state.vy <= MAX_LANDING_SPEED ? 'landed' : 'crash';
  }
}

export function createLevel(number) {
  let hash = 2166136261;
  for (const digit of String(number)) hash = Math.imul(hash ^ digit.charCodeAt(0), 16777619);
  const rand = random(hash || 1);
  for (let attempt = 0; attempt <= 48; attempt++) {
    const easy = attempt === 48;
    const gravity = easy ? 35 : 15 + Math.floor(rand() * 37);
    const target = easy ? 400 : 240 + 40 * Math.floor(rand() * 9);
    const floor = easy ? 430 : 410 + 20 * Math.floor(rand() * 4);
    const grade = easy ? 0.05 : (rand() - 0.5) * 0.44;
    const ground = Array.from({length: 21}, (_, i) => {
      const offset = i * 40 - target;
      const roughness = Math.min(1, Math.max(0, (Math.abs(offset) - 40) / 100));
      return floor + grade * offset * (1 - roughness) + roughness * (rand() * 105 - 70);
    });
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

    const landingAngle = Math.atan(grade);
    const start = {x: target, y: floor - FOOT / Math.cos(landingAngle) + 0.015,
      vx: 0, vy: 12, angle: landingAngle,
      fuel: 1.5 * (BURN * controls.filter(([, thrust]) => thrust).length * DT + (number === 1n ? 22 : 14))};
    for (let i = controls.length - 1; i >= 0; i--) {
      motion(start, gravity, ...controls[i], -1);
    }
    if (start.x < 35 || start.x > W - 35 || start.y < 32 || start.y > floor - 80) continue;
    const level = {gravity, ground, start, biome: Math.floor(rand() * 5)};
    const replay = {...start};
    for (const input of controls) tick(level, replay, ...input);
    if (replay.result === 'landed') return {...level, controls};
  }
  throw new Error('The reference landing failed validation.');
}
