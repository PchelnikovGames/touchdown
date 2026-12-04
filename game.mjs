import {createLevel, landingZones, terrain, tick, DT, W, H} from './physics.mjs';

const $ = id => document.getElementById(id);
const canvas = $('scene');
const ctx = canvas.getContext('2d');
const saveKey = 'touchdown.progress.v1';
let progress = {level: '1', record: 0};
try {
  const saved = JSON.parse(localStorage.getItem(saveKey));
  if (/^[1-9][0-9]*$/.test(saved?.level) && Number.isFinite(saved.record)) progress = saved;
} catch {}
let number = BigInt(progress.level);
let level, ship, mode, action, previous, scenery, zones, pending = 0;
const pressed = new Map();
const controls = [...document.querySelectorAll('[data-key]')];
const names = ['Базальтовое плато', 'Ледяная равнина', 'Песчаный кратер', 'Сумеречный хребет', 'Соляная впадина'];
const themes = [
  ['#152b44','#111926','#41566c','#203246'],
  ['#284656','#12232f','#8eb9c4','#335563'],
  ['#472839','#211822','#b17c6d','#523342'],
  ['#2b2350','#19162e','#8174ac','#3c335d'],
  ['#344451','#182629','#a7b49b','#3e5257']
];
const stars = Array.from({length: 120}, (_, i) =>
  [(i * 197.23) % W, (i * 127.11) % 375, i % 8 ? 0.75 : 1.6]);
const dust = Array.from({length: 260}, (_, i) =>
  [(i * 109.73) % W, (i * 31.71) % 105, i % 7 === 0 ? 3 : 1.2]);

function clearInput() {
  pressed.clear();
  controls.forEach(button => button.classList.remove('active'));
}

function setInput(source, key) {
  if (key && mode === 'running') pressed.set(source, key);
  else pressed.delete(source);
  controls.forEach(button => button.classList.toggle('active', held(button.dataset.key)));
}

function held(key) {
  return [...pressed.values()].includes(key);
}

function show(nextMode, title, details, label, callback) {
  clearInput();
  mode = nextMode;
  $('overlay').hidden = nextMode === 'running';
  $('pause').disabled = nextMode !== 'running';
  $('title').textContent = title;
  $('message').textContent = details;
  $('action').textContent = label;
  action = callback;
  pending = 0;
}

function fly() {
  show('running', '', '', '', null);
}

function prepare() {
  level = createLevel(number);
  zones = landingZones(level);
  scenery = document.createElement('canvas');
  scenery.width = W * 2;
  scenery.height = H * 2;
  const art = scenery.getContext('2d');
  art.scale(2, 2);
  drawScenery(art);
  ship = {...level.start};
  $('level').textContent = 'Посадки · ' + (number - 1n);
  $('gravity').textContent = (level.gravity / 10).toFixed(1) + ' м/с²';
  $('surface').textContent = names[level.biome];
  instruments();
}

function instruments() {
  const fuel = Math.max(0, Math.round(100 * ship.fuel / level.start.fuel));
  $('fuel').textContent = fuel + '%';
  $('tank').value = fuel;
  $('height').textContent = Math.max(0, Math.round((terrain(level, ship.x) - ship.y - 14) / 10)) + ' м';
  $('speed').textContent = (ship.vy / 10).toFixed(1) + ' м/с';
  $('drift').textContent = (ship.vx / 10).toFixed(1) + ' м/с';
}

function resolve() {
  if (ship.result === 'landed') {
    const fuel = Math.round(100 * ship.fuel / level.start.fuel);
    progress = {level: String(number + 1n), record: Math.max(fuel, progress.record)};
    try { localStorage.setItem(saveKey, JSON.stringify(progress)); } catch {}
    show('landed', 'Мягкая посадка', 'Остаток топлива ' + fuel + '% · рекорд ' + progress.record + '%',
      'Следующая посадка', () => { number++; prepare(); fly(); });
  } else {
    show('crash', 'Посадка сорвалась', ship.result === 'bounds' ? 'Корабль вышел из зоны полёта.' :
      'Выбери пологий участок, выровняй корабль по склону и погаси скорость.',
      'Повторить', () => { prepare(); fly(); });
  }
}

function pause() {
  if (mode === 'running') show('pause', 'Пауза', 'Корабль ждёт команды.', 'Продолжить', fly);
}

$('pause').addEventListener('click', pause);
$('action').addEventListener('click', () => action?.());
const keys = {ArrowLeft:'left', KeyA:'left', ArrowRight:'right', KeyD:'right', ArrowUp:'thrust', Space:'thrust', KeyW:'thrust'};
window.addEventListener('keydown', e => {
  if (e.code === 'Escape') pause();
  if (mode === 'running' && keys[e.code]) {
    e.preventDefault();
    setInput(e.code, keys[e.code]);
  }
});
window.addEventListener('keyup', e => setInput(e.code));
window.addEventListener('blur', pause);
document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });
for (const button of controls) {
  button.addEventListener('pointerdown', e => {
    e.preventDefault();
    button.setPointerCapture(e.pointerId);
    setInput(e.pointerId, button.dataset.key);
  });
  for (const event of ['pointerup', 'pointercancel', 'lostpointercapture']) {
    button.addEventListener(event, e => setInput(e.pointerId));
  }
  button.addEventListener('contextmenu', e => e.preventDefault());
}

function polygon(ctx, points, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  points.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y));
  ctx.closePath();
  ctx.fill();
}

function drawScenery(art) {
  const [sky, shadow, rock, ridge] = themes[level.biome];
  const glow = art.createRadialGradient(500, 372, 15, 500, 372, 360);
  glow.addColorStop(0, rock);
  glow.addColorStop(0.55, sky);
  glow.addColorStop(1, '#080d1a00');
  art.globalAlpha = 0.65;
  art.fillStyle = glow;
  art.fillRect(0, 0, W, H);
  art.globalAlpha = 1;
  for (const [x, y, size] of stars) {
    art.fillStyle = size > 1 ? '#dfecff' : '#879bb7';
    art.fillRect(x, y, size, size);
  }

  const px = 552 + 23 * level.biome, py = 120, radius = 70;
  const halo = art.createRadialGradient(px, py, radius - 4, px, py, radius + 24);
  halo.addColorStop(0, sky);
  halo.addColorStop(0.24, rock + '66');
  halo.addColorStop(1, rock + '00');
  art.fillStyle = halo;
  art.fillRect(px - 95, py - 95, 190, 190);
  const planet = art.createRadialGradient(px - 26, py - 34, 3, px + 10, py + 12, 88);
  planet.addColorStop(0, rock);
  planet.addColorStop(0.55, ridge);
  planet.addColorStop(1, shadow);
  art.save();
  art.beginPath();
  art.arc(px, py, radius, 0, Math.PI * 2);
  art.clip();
  art.fillStyle = planet;
  art.fillRect(px - radius, py - radius, radius * 2, radius * 2);
  for (let band = 0; band < 11; band++) {
    const y = py - 62 + band * 12;
    art.beginPath();
    art.moveTo(px - 76, y + 22);
    art.bezierCurveTo(px - 22, y - 10, px + 15, y + 7, px + 76, y - 20);
    art.strokeStyle = band % 2 ? rock + '40' : shadow + '55';
    art.lineWidth = 2 + band % 4;
    art.stroke();
  }
  art.restore();

  for (let layer = 0; layer < 3; layer++) {
    const points = Array.from({length: 41}, (_, i) => {
      const shift = level.biome + layer * 1.7;
      const wave = Math.sin(i * 0.59 + shift) * 20 + Math.cos(i * 0.23 + shift) * 13;
      return [i * 20, 320 + layer * 29 + wave + (i % 3) * 6];
    });
    const haze = art.createLinearGradient(0, 280, 0, 465);
    haze.addColorStop(0, [rock + '77', ridge, shadow][layer]);
    haze.addColorStop(1, [sky, sky, ridge][layer]);
    polygon(art, [...points, [W,H], [0,H]], haze);
  }

  const ground = level.ground.map((y, i) => [i * 40, y]);
  const crust = art.createLinearGradient(0, 350, 0, H);
  crust.addColorStop(0, ridge);
  crust.addColorStop(1, shadow);
  polygon(art, [...ground, [W,H], [0,H]], crust);
  for (let i = 0; i < ground.length - 1; i++) {
    const [x, y] = ground[i];
    const [nextX, nextY] = ground[i + 1];
    polygon(art, [[x,y],[nextX,nextY],[nextX,nextY+8],[x+11,y+15]], i % 2 ? rock + '99' : rock + '55');
  }
  for (const [x, depth, size] of dust) {
    const y = terrain(level, x) + 5 + depth;
    art.fillStyle = size > 2 ? shadow : rock + '75';
    art.fillRect(x, y, size * 2, size);
  }

  for (const {start, end} of zones) {
    art.beginPath();
    for (let x = start; x <= end; x += 2) {
      const y = terrain(level, x);
      if (x === start) art.moveTo(x, y);
      else art.lineTo(x, y);
    }
    art.strokeStyle = '#64ffe180';
    art.lineWidth = 11;
    art.stroke();
    art.strokeStyle = '#abffea';
    art.lineWidth = 3;
    art.stroke();
    for (const x of [start, end]) {
      art.beginPath();
      art.arc(x, terrain(level, x), 3.2, 0, Math.PI * 2);
      art.fillStyle = '#d9fff6';
      art.fill();
    }
  }
}

function draw() {
  const [sky, shadow] = themes[level.biome];
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const width = Math.max(1, Math.round(canvas.clientWidth * dpr));
  const height = Math.max(1, Math.round(canvas.clientHeight * dpr));
  if (canvas.width !== width || canvas.height !== height) {
    canvas.width = width;
    canvas.height = height;
  }
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  const background = ctx.createLinearGradient(0, 0, 0, height);
  background.addColorStop(0, '#070e1c');
  background.addColorStop(0.75, sky);
  background.addColorStop(1, shadow);
  ctx.fillStyle = background;
  ctx.fillRect(0, 0, width, height);
  const scale = Math.min(width / W, height / H);
  ctx.setTransform(scale, 0, 0, scale, (width - W * scale) / 2, (height - H * scale) / 2);
  ctx.drawImage(scenery, 0, 0, W, H);

  ctx.save();
  ctx.translate(ship.x, ship.y);
  ctx.rotate(ship.angle);
  if (mode === 'running' && held('thrust') && ship.fuel >= 8 * DT) {
    polygon(ctx, [[-5,11],[5,11],[0,24 + 6 * Math.sin(performance.now() / 36)]], '#ffbb72');
    polygon(ctx, [[-2,11],[2,11],[0,20]], '#fff4bd');
  }
  polygon(ctx, [[0,-16],[7,-6],[8,7],[12,14],[6,14],[3,10],[-3,10],[-6,14],[-12,14],[-8,7],[-7,-6]], '#e4eef8');
  polygon(ctx, [[0,-16],[7,-6],[8,7],[12,14],[6,14],[3,10],[0,10]], '#96b3cf');
  polygon(ctx, [[0,-8],[4,-3],[3,2],[-3,2],[-4,-3]], '#244d66');
  ctx.restore();
}

function frame(now) {
  const elapsed = Math.min(0.05, (now - (previous ?? now)) / 1000);
  previous = now;
  if (mode === 'running') {
    pending += elapsed;
    while (pending >= DT && mode === 'running') {
      pending -= DT;
      tick(level, ship, Number(held('right')) - Number(held('left')), held('thrust'));
      if (ship.result) resolve();
    }
    instruments();
  }
  draw();
  requestAnimationFrame(frame);
}

prepare();
show('ready', 'Готовность к спуску', 'Бирюзовым подсвечены пологие участки для посадки. Погаси скорость тягой.', 'Начать', fly);
requestAnimationFrame(frame);
if ('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch(() => {});
