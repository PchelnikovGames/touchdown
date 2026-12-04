import {createLevel, tick, DT, W, H} from './physics.mjs';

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
let level, ship, mode, action, previous, pending = 0;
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
  $('height').textContent = Math.max(0, Math.round((level.ground[level.pad / 40] - ship.y - 15) / 10)) + ' м';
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
      'Выровняй корабль над площадкой и погаси скорость перед касанием.',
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

function polygon(points, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  points.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y));
  ctx.closePath();
  ctx.fill();
}

function draw() {
  const [sky, shadow, rock, ridge] = themes[level.biome];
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

  for (const [x, y, size] of stars) {
    ctx.fillStyle = size > 1 ? '#dfecff' : '#879bb7';
    ctx.fillRect(x, y, size, size);
  }
  const planet = ctx.createRadialGradient(612, 111, 4, 637, 136, 60);
  planet.addColorStop(0, rock);
  planet.addColorStop(1, sky);
  ctx.fillStyle = planet;
  ctx.beginPath();
  ctx.arc(637, 136, 60, 0, Math.PI * 2);
  ctx.fill();

  polygon([[0,390],[94,351],[163,365],[259,325],[367,377],[479,340],[581,357],[688,325],[800,380],[800,H],[0,H]], ridge);
  const ground = level.ground.map((y, i) => [i * 40, y]);
  polygon([...ground, [W,H],[0,H]], shadow);
  for (let i = 0; i < ground.length - 1; i++) {
    const [x, y] = ground[i];
    const [nextX, nextY] = ground[i + 1];
    polygon([[x,y],[nextX,nextY],[nextX,Math.min(H,nextY+24)],[x,Math.min(H,y+12)]], i % 2 ? rock : ridge);
  }

  const padY = level.ground[level.pad / 40];
  ctx.fillStyle = '#8cebc8';
  ctx.fillRect(level.pad - level.width / 2, padY - 2, level.width, 4);
  for (const side of [-1, 1]) ctx.fillRect(level.pad + side * (level.width / 2 - 3) - 2, padY - 12, 4, 9);
  ctx.save();
  ctx.translate(ship.x, ship.y);
  ctx.rotate(ship.angle);
  if (mode === 'running' && held('thrust') && ship.fuel >= 8 * DT) {
    polygon([[-5,11],[5,11],[0,24 + 6 * Math.sin(performance.now() / 36)]], '#ffbb72');
    polygon([[-2,11],[2,11],[0,20]], '#fff4bd');
  }
  polygon([[0,-16],[7,-6],[8,7],[12,14],[6,14],[3,10],[-3,10],[-6,14],[-12,14],[-8,7],[-7,-6]], '#e4eef8');
  polygon([[0,-16],[7,-6],[8,7],[12,14],[6,14],[3,10],[0,10]], '#96b3cf');
  polygon([[0,-8],[4,-3],[3,2],[-3,2],[-4,-3]], '#244d66');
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
show('ready', 'Готовность к спуску', 'Удерживай тягу для торможения. Посади корабль на зелёную площадку.', 'Начать', fly);
requestAnimationFrame(frame);
if ('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch(() => {});
