// Verdant Vale — an original gardening game, written for make.fun.
// Canvas 2D, no assets, no network. Keyboard + mouse.
// 24 plots (4 beds x 6), 5 crops, 16 days across 4 seasons.
// Water, weed, spray aphids, harvest, sell at the market, buy seeds.
'use strict';

const W = 1280, H = 720;
const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');

// ---------- deterministic RNG ----------
function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
let rng = mulberry32(20261202);

// ---------- crops ----------
const CROPS = [
  { id: 'tomato',     name: 'Tomato',     color: '#e23b2e', leaf: '#2f7d32', days: 3, seed: 3,  price: 12, fav: 'Summer',  icon: 'tomato' },
  { id: 'carrot',     name: 'Carrot',     color: '#ef7d1a', leaf: '#3d9b4f', days: 2, seed: 2,  price: 8,  fav: 'Spring',  icon: 'carrot' },
  { id: 'pumpkin',    name: 'Pumpkin',    color: '#f28c13', leaf: '#2e7d32', days: 4, seed: 5,  price: 20, fav: 'Autumn',  icon: 'pumpkin' },
  { id: 'lettuce',    name: 'Lettuce',    color: '#7dc242', leaf: '#4c9a3f', days: 2, seed: 2,  price: 7,  fav: 'Spring',  icon: 'lettuce' },
  { id: 'strawberry', name: 'Strawberry', color: '#e84393', leaf: '#2f8f3a', days: 3, seed: 4,  price: 15, fav: 'Summer',  icon: 'strawberry' },
];
const SEASONS = [
  { name: 'Spring', color: '#8fd694', sky: ['#aee3ff', '#d8f3dc'], hill: '#7cc47f', days: '1–4' },
  { name: 'Summer', color: '#ffd23f', sky: ['#7ec8f7', '#cfeeff'], hill: '#5da864', days: '5–8' },
  { name: 'Autumn', color: '#ff9f43', sky: ['#ffd9a0', '#ffeecf'], hill: '#c98a4b', days: '9–12' },
  { name: 'Winter', color: '#a8d8ea', sky: ['#c3d9e8', '#eef4f7'], hill: '#9db8a6', days: '13–16' },
];
const WEATHERS = ['Sunny', 'Cloudy', 'Rainy', 'Breezy'];
const TOTAL_DAYS = 16;
const PLOTS = 24;

// ---------- state ----------
function freshState() {
  return {
    day: 1,
    coins: 40,
    seeds: { tomato: 3, carrot: 4, pumpkin: 2, lettuce: 4, strawberry: 2 },
    harvest: { tomato: 0, carrot: 0, pumpkin: 0, lettuce: 0, strawberry: 0 },
    plots: Array.from({ length: PLOTS }, () => ({ crop: null, growth: 0, moisture: 55, weed: false, aphids: false })),
    tool: 'water',           // plant | water | harvest | weed | spray
    seedSel: 0,              // index into CROPS
    weather: 'Sunny',
    prices: {},              // crop id -> sell price today
    marketOpen: false,
    helpOpen: false,
    over: false,
    muted: false,
    msg: 'Welcome to Verdant Vale! Plant seeds, water them, and harvest before winter.',
    msgT: 0,
    stats: { planted: 0, harvested: 0, sold: 0, earned: 0, weeded: 0, sprayed: 0 },
    mouse: { x: 640, y: 300, inside: false },
    hoverPlot: -1,
    hoverBtn: null,
    particles: [],
    floats: [],
    clouds: Array.from({ length: 5 }, (_, i) => ({ x: rng() * W, y: 30 + rng() * 60, s: 0.7 + rng() * 0.7, v: 0.12 + rng() * 0.2 })),
    birds: [{ x: 100, y: 90, v: 0.5 }, { x: 420, y: 70, v: 0.4 }],
    snow: Array.from({ length: 60 }, () => ({ x: rng() * W, y: rng() * H, s: 1 + rng() * 2, v: 0.4 + rng() * 0.8 })),
    time: 0,
  };
}
let S = freshState();

function seasonOf(day) { return SEASONS[Math.min(3, Math.floor((day - 1) / 4))]; }
function seasonIndex(day) { return Math.min(3, Math.floor((day - 1) / 4)); }
function cropById(id) { return CROPS.find(c => c.id === id); }

function rollPrices() {
  for (const c of CROPS) {
    const jitter = 0.75 + rng() * 0.6;
    S.prices[c.id] = Math.max(2, Math.round(c.price * jitter));
  }
}
rollPrices();

// ---------- audio (tiny synth blips, no files) ----------
let AC = null;
function beep(freq, dur, type, vol) {
  if (S.muted) return;
  try {
    AC = AC || new (window.AudioContext || window.webkitAudioContext)();
    const o = AC.createOscillator(), g = AC.createGain();
    o.type = type || 'sine'; o.frequency.value = freq;
    g.gain.setValueAtTime(vol || 0.08, AC.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, AC.currentTime + dur);
    o.connect(g); g.connect(AC.destination);
    o.start(); o.stop(AC.currentTime + dur);
  } catch (e) { /* audio unavailable */ }
}
const sfx = {
  plant: () => beep(300, 0.12, 'triangle', 0.07),
  water: () => { beep(500, 0.1, 'sine', 0.05); setTimeout(() => beep(650, 0.1, 'sine', 0.05), 70); },
  harvest: () => { beep(700, 0.09, 'square', 0.05); setTimeout(() => beep(900, 0.12, 'square', 0.05), 80); },
  coin: () => { beep(950, 0.08, 'sine', 0.07); setTimeout(() => beep(1250, 0.14, 'sine', 0.07), 70); },
  bad: () => beep(160, 0.2, 'sawtooth', 0.05),
  day: () => { beep(523, 0.1, 'sine', 0.06); setTimeout(() => beep(659, 0.1, 'sine', 0.06), 90); setTimeout(() => beep(784, 0.16, 'sine', 0.06), 180); },
};

function say(text) { S.msg = text; S.msgT = 0; }
function addFloat(x, y, text, color) { S.floats.push({ x, y, text, color: color || '#fff', t: 0 }); }
function burst(x, y, color, n) {
  for (let i = 0; i < (n || 10); i++) {
    S.particles.push({ x, y, vx: (rng() - 0.5) * 3, vy: -1 - rng() * 2.5, t: 0, life: 0.5 + rng() * 0.5, color, r: 2 + rng() * 2.5 });
  }
}

// ---------- simulation ----------
function plotXY(i) {
  // 4 beds: 2 columns x 2 rows; each bed 3 cols x 2 rows of plots
  const bed = Math.floor(i / 6), within = i % 6;
  const bx = 40 + (bed % 2) * 640, by = 92 + Math.floor(bed / 2) * 208;
  const px = bx + 14 + (within % 3) * 176;
  const py = by + 14 + Math.floor(within / 3) * 82;
  return { x: px, y: py, w: 164, h: 72, cx: px + 82, cy: py + 36, bedX: bx, bedY: by };
}
function plotAt(mx, my) {
  for (let i = 0; i < PLOTS; i++) {
    const p = plotXY(i);
    if (mx >= p.x && mx <= p.x + p.w && my >= p.y && my <= p.y + p.h) return i;
  }
  return -1;
}

function doPlant(i) {
  const p = S.plots[i];
  if (p.crop) { say('That plot is already planted.'); sfx.bad(); return false; }
  const c = CROPS[S.seedSel];
  if (S.seeds[c.id] <= 0) { say('No ' + c.name + ' seeds left — buy more at the Market (M).'); sfx.bad(); return false; }
  S.seeds[c.id]--;
  p.crop = c.id; p.growth = 0; p.moisture = 60; p.weed = false; p.aphids = false;
  S.stats.planted++;
  const q = plotXY(i);
  burst(q.cx, q.cy, '#8fd694', 8);
  sfx.plant();
  say('Planted ' + c.name + ' in plot ' + (i + 1) + '. Keep it watered!');
  return true;
}
function doWater(i) {
  const p = S.plots[i];
  if (!p.crop) { say('Nothing to water here — plant a seed first.'); sfx.bad(); return false; }
  p.moisture = 100;
  const q = plotXY(i);
  for (let k = 0; k < 8; k++) S.particles.push({ x: q.cx + (rng() - 0.5) * 90, y: q.cy - 30, vx: 0, vy: 2.5 + rng(), t: 0, life: 0.6, color: '#4db2ff', r: 2.5 });
  sfx.water();
  say(cropById(p.crop).name + ' watered. Moisture full.');
  return true;
}
function doHarvest(i) {
  const p = S.plots[i];
  if (!p.crop) { say('Nothing to harvest here.'); sfx.bad(); return false; }
  const c = cropById(p.crop);
  if (p.growth < c.days) { say(c.name + ' is not ripe yet (' + Math.floor(p.growth) + '/' + c.days + ' days).'); sfx.bad(); return false; }
  if (p.aphids) { say('Aphids! Spray them first (spray tool) or the harvest is halved.'); sfx.bad(); return false; }
  let n = 3;
  if (p.weed) n = 2;
  if (seasonOf(S.day).name === c.fav) n += 1;
  S.harvest[c.id] += n;
  S.stats.harvested += n;
  const q = plotXY(i);
  burst(q.cx, q.cy, c.color, 14);
  addFloat(q.cx, q.cy - 20, '+' + n + ' ' + c.name, '#ffd23f');
  p.crop = null; p.growth = 0; p.moisture = 55; p.weed = false; p.aphids = false;
  sfx.harvest();
  say('Harvested ' + n + ' ' + c.name + '! Sell them at the Market (M).');
  return true;
}
function doWeed(i) {
  const p = S.plots[i];
  if (!p.weed) { say('No weeds in this plot.'); sfx.bad(); return false; }
  p.weed = false; S.stats.weeded++;
  const q = plotXY(i);
  burst(q.cx, q.cy, '#3d9b4f', 8);
  sfx.plant();
  say('Weeds pulled. The crop can breathe again.');
  return true;
}
function doSpray(i) {
  const p = S.plots[i];
  if (!p.aphids) { say('No aphids in this plot.'); sfx.bad(); return false; }
  p.aphids = false; S.stats.sprayed++;
  const q = plotXY(i);
  burst(q.cx, q.cy, '#b388ff', 10);
  sfx.water();
  say('Aphids sprayed away. Harvest is safe now.');
  return true;
}
function applyTool(i) {
  if (i < 0) return;
  if (S.tool === 'plant') doPlant(i);
  else if (S.tool === 'water') doWater(i);
  else if (S.tool === 'harvest') doHarvest(i);
  else if (S.tool === 'weed') doWeed(i);
  else if (S.tool === 'spray') doSpray(i);
}

function nextDay() {
  if (S.over) return;
  const season = seasonOf(S.day);
  for (const p of S.plots) {
    if (!p.crop) { p.moisture = Math.max(20, p.moisture - 10); continue; }
    const c = cropById(p.crop);
    if (S.weather === 'Rainy') p.moisture = 100;
    else p.moisture = Math.max(0, p.moisture - 25);
    if (p.moisture > 25) {
      let g = 1;
      if (season.name === c.fav) g = 1.5;
      if (p.weed) g *= 0.5;
      if (p.aphids) g *= 0.6;
      p.growth = Math.min(c.days, p.growth + g);
    }
    if (rng() < 0.14) p.weed = true;
    if (p.growth >= 1 && rng() < 0.10) p.aphids = true;
  }
  S.day++;
  if (S.day > TOTAL_DAYS) { S.over = true; sfx.day(); say('Winter is over — the season is complete! See your final harvest.'); return; }
  S.weather = WEATHERS[Math.floor(rng() * WEATHERS.length)];
  rollPrices();
  sfx.day();
  const ns = seasonOf(S.day);
  say('Day ' + S.day + ' — ' + ns.name + ' (' + S.weather.toLowerCase() + '). ' +
    (S.weather === 'Rainy' ? 'Rain watered everything!' : 'Check moisture and water thirsty crops.'));
}

// ---------- market ----------
function buySeed(id) {
  const c = cropById(id);
  if (S.coins < c.seed) { say('Not enough coins for ' + c.name + ' seeds (' + c.seed + 'c). Sell harvest first.'); sfx.bad(); return; }
  S.coins -= c.seed; S.seeds[id]++;
  sfx.coin();
  say('Bought 1 ' + c.name + ' seed for ' + c.seed + ' coins.');
}
function sellCrop(id, n) {
  const c = cropById(id);
  n = Math.min(n, S.harvest[id]);
  if (n <= 0) { say('No ' + c.name + ' to sell.'); sfx.bad(); return; }
  const gain = n * S.prices[id];
  S.harvest[id] -= n; S.coins += gain; S.stats.sold += n; S.stats.earned += gain;
  sfx.coin();
  say('Sold ' + n + ' ' + c.name + ' for ' + gain + ' coins (' + S.prices[id] + 'c each).');
}

// ---------- rendering helpers ----------
function rr(x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
function circle(x, y, r, color) { ctx.fillStyle = color; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill(); }
function text(str, x, y, size, color, align, weight) {
  ctx.fillStyle = color || '#fff';
  ctx.font = (weight || 'bold') + ' ' + size + 'px "Trebuchet MS", Verdana, sans-serif';
  ctx.textAlign = align || 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(str, x, y);
}
function ellipse(x, y, rx, ry, color) { ctx.fillStyle = color; ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2); ctx.fill(); }

// ---------- crop drawing (mini icons + in-plot plants) ----------
function drawCropIcon(c, x, y, s) {
  // s = scale, draws a little plant/fruit icon centred at x,y
  ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
  if (c.id === 'tomato') {
    ctx.fillStyle = '#2f7d32'; ctx.fillRect(-2, -2, 4, 12);
    circle(-7, 4, 5, '#e23b2e'); circle(7, 5, 5, '#e23b2e'); circle(0, -4, 6, '#ef5350');
    ctx.fillStyle = '#2f7d32'; ellipse(-8, -8, 6, 3, '#2f7d32'); ellipse(8, -8, 6, 3, '#2f7d32');
  } else if (c.id === 'carrot') {
    ctx.fillStyle = '#3d9b4f';
    ellipse(-5, -10, 4, 8, '#3d9b4f'); ellipse(0, -12, 4, 9, '#3d9b4f'); ellipse(5, -10, 4, 8, '#3d9b4f');
    ctx.fillStyle = '#ef7d1a';
    ctx.beginPath(); ctx.moveTo(-6, -4); ctx.lineTo(6, -4); ctx.lineTo(0, 12); ctx.closePath(); ctx.fill();
  } else if (c.id === 'pumpkin') {
    ctx.fillStyle = '#2e7d32'; ctx.fillRect(-1, -12, 3, 6);
    circle(0, 0, 11, '#f28c13'); ellipse(-4, 0, 5, 9, '#e07f0a'); ellipse(4, 0, 5, 9, '#e07f0a');
    ctx.fillStyle = '#7a4a12'; circle(-4, -3, 1.5, '#7a4a12'); circle(4, -3, 1.5, '#7a4a12');
  } else if (c.id === 'lettuce') {
    circle(0, 0, 10, '#7dc242'); circle(-7, 3, 7, '#8fd694'); circle(7, 3, 7, '#5da864'); circle(0, -6, 7, '#a5d6a7');
  } else { // strawberry
    ctx.fillStyle = '#2f8f3a'; ctx.fillRect(-2, -4, 4, 10);
    ellipse(-9, -8, 7, 3.5, '#2f8f3a'); ellipse(9, -8, 7, 3.5, '#2f8f3a');
    circle(-6, 4, 5.5, '#e84393'); circle(6, 5, 5.5, '#e84393'); circle(0, -2, 6, '#f06292');
  }
  ctx.restore();
}

function drawPlant(p, q) {
  const c = cropById(p.crop);
  const cx = q.cx, base = q.y + q.h - 8;
  const stage = p.growth >= c.days ? 3 : p.growth >= c.days * 0.66 ? 2 : p.growth > 0.15 ? 1 : 0;
  if (stage === 0) {
    // seeds: little dots in a row
    for (let k = 0; k < 3; k++) circle(cx - 16 + k * 16, base - 6, 2.5, '#5d4037');
    text('seed', cx, base - 22, 10, '#6d4c41', 'center');
    return;
  }
  // stem
  ctx.strokeStyle = c.leaf; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(cx, base); ctx.lineTo(cx, base - (stage === 1 ? 14 : stage === 2 ? 26 : 34)); ctx.stroke();
  if (stage === 1) {
    ellipse(cx - 8, base - 12, 8, 4, c.leaf); ellipse(cx + 8, base - 12, 8, 4, c.leaf);
    ellipse(cx, base - 18, 5, 7, '#66bb6a');
  } else if (stage === 2) {
    ellipse(cx - 12, base - 16, 11, 5, c.leaf); ellipse(cx + 12, base - 16, 11, 5, c.leaf);
    ellipse(cx - 7, base - 26, 9, 5, '#66bb6a'); ellipse(cx + 7, base - 26, 9, 5, '#66bb6a');
    drawCropIcon(c, cx, base - 34, 0.55);
  } else {
    ellipse(cx - 16, base - 14, 14, 6, c.leaf); ellipse(cx + 16, base - 14, 14, 6, c.leaf);
    ellipse(cx - 10, base - 28, 12, 6, '#66bb6a'); ellipse(cx + 10, base - 28, 12, 6, '#66bb6a');
    if (c.id === 'pumpkin') { circle(cx - 18, base - 6, 10, c.color); circle(cx + 16, base - 6, 9, c.color); }
    else if (c.id === 'carrot') { ellipse(cx - 14, base - 8, 5, 8, '#3d9b4f'); ellipse(cx + 14, base - 8, 5, 8, '#3d9b4f'); }
    else { drawCropIcon(c, cx - 14, base - 32, 0.8); drawCropIcon(c, cx + 12, base - 30, 0.8); drawCropIcon(c, cx, base - 40, 0.9); }
    // ready glow
    const pulse = 0.5 + 0.5 * Math.sin(S.time * 3);
    ctx.strokeStyle = 'rgba(255,210,63,' + (0.5 + 0.5 * pulse) + ')';
    ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.arc(cx, base - 22, 30 + pulse * 4, 0, Math.PI * 2); ctx.stroke();
    text('READY!', cx, base - 56, 11, '#ffd23f', 'center');
  }
  // thirsty marker
  if (p.moisture < 30 && stage > 0) {
    ctx.fillStyle = '#4db2ff';
    ctx.beginPath(); ctx.moveTo(cx + 34, base - 46); ctx.quadraticCurveTo(cx + 42, base - 34, cx + 34, base - 30);
    ctx.quadraticCurveTo(cx + 26, base - 34, cx + 34, base - 46); ctx.fill();
  }
}

// ---------- watering can (drawn in hand at the cursor) ----------
function drawWateringCan(x, y, scale) {
  ctx.save(); ctx.translate(x, y); ctx.scale(scale, scale);
  ctx.fillStyle = '#3f8fd2';
  rr(-16, -12, 34, 24, 8); ctx.fill();           // body
  ctx.fillStyle = '#2f6da3';
  ctx.fillRect(14, -8, 16, 5);                    // spout
  ctx.beginPath(); ctx.moveTo(30, -8); ctx.lineTo(40, -2); ctx.lineTo(30, 2); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = '#2f6da3'; ctx.lineWidth = 3.5;
  ctx.beginPath(); ctx.arc(-18, 0, 9, Math.PI * 0.6, Math.PI * 1.5); ctx.stroke(); // handle
  ctx.fillStyle = '#7cc4f7'; rr(-12, -8, 20, 6, 3); ctx.fill(); // highlight
  ctx.restore();
}

// ---------- main render ----------
function draw() {
  const season = seasonOf(S.day);
  // sky
  const sky = ctx.createLinearGradient(0, 0, 0, 560);
  sky.addColorStop(0, season.sky[0]); sky.addColorStop(1, season.sky[1]);
  ctx.fillStyle = sky; ctx.fillRect(0, 0, W, 560);
  // sun
  const sunX = 1120, sunY = 62;
  ctx.fillStyle = 'rgba(255, 223, 89, 0.35)'; circle(sunX, sunY, 46, 'rgba(255,223,89,0.35)');
  circle(sunX, sunY, 30, '#ffdf59');
  ctx.strokeStyle = 'rgba(255,223,89,0.8)'; ctx.lineWidth = 3;
  for (let a = 0; a < 8; a++) {
    const an = (a / 8) * Math.PI * 2 + S.time * 0.05;
    ctx.beginPath(); ctx.moveTo(sunX + Math.cos(an) * 36, sunY + Math.sin(an) * 36);
    ctx.lineTo(sunX + Math.cos(an) * 46, sunY + Math.sin(an) * 46); ctx.stroke();
  }
  // clouds
  ctx.fillStyle = 'rgba(255,255,255,0.9)';
  for (const cl of S.clouds) {
    const cx = ((cl.x + S.time * cl.v * 8) % (W + 200)) - 100;
    ellipse(cx, cl.y, 42 * cl.s, 16 * cl.s, 'rgba(255,255,255,0.9)');
    ellipse(cx + 26 * cl.s, cl.y + 4, 30 * cl.s, 13 * cl.s, 'rgba(255,255,255,0.9)');
    ellipse(cx - 28 * cl.s, cl.y + 5, 26 * cl.s, 12 * cl.s, 'rgba(255,255,255,0.9)');
  }
  // birds
  if (season.name !== 'Winter') {
    ctx.strokeStyle = '#33506b'; ctx.lineWidth = 2;
    for (const b of S.birds) {
      const bx = ((b.x + S.time * b.v * 20) % (W + 100)) - 50;
      ctx.beginPath(); ctx.moveTo(bx - 8, b.y); ctx.quadraticCurveTo(bx - 3, b.y - 6, bx, b.y);
      ctx.quadraticCurveTo(bx + 3, b.y - 6, bx + 8, b.y); ctx.stroke();
    }
  }
  // hills
  ctx.fillStyle = season.hill;
  ctx.beginPath(); ctx.moveTo(0, 300);
  for (let x = 0; x <= W; x += 20) ctx.lineTo(x, 300 + Math.sin(x * 0.006 + 1) * 22);
  ctx.lineTo(W, 560); ctx.lineTo(0, 560); ctx.closePath(); ctx.fill();
  ctx.fillStyle = season.name === 'Winter' ? '#b9cdbd' : '#6db36a';
  ctx.beginPath(); ctx.moveTo(0, 380);
  for (let x = 0; x <= W; x += 20) ctx.lineTo(x, 380 + Math.sin(x * 0.004 + 3) * 16);
  ctx.lineTo(W, 560); ctx.lineTo(0, 560); ctx.closePath(); ctx.fill();
  // trees
  drawTree(70, 330, 1); drawTree(1210, 320, 0.9); drawTree(640, 300, 0.8);
  // fence
  ctx.fillStyle = '#8d6e63';
  for (let x = 20; x < W; x += 46) ctx.fillRect(x, 330, 8, 34);
  ctx.fillRect(0, 338, W, 5); ctx.fillRect(0, 354, W, 5);
  // snow
  if (season.name === 'Winter') {
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    for (const f of S.snow) {
      const fy = (f.y + S.time * f.v * 12) % 560;
      ctx.beginPath(); ctx.arc(f.x, fy, f.s, 0, Math.PI * 2); ctx.fill();
    }
  }
  // beds + plots
  for (let b = 0; b < 4; b++) {
    const bx = 40 + (b % 2) * 640, by = 92 + Math.floor(b / 2) * 208;
    ctx.fillStyle = '#6d4c41'; rr(bx - 8, by - 8, 576, 180, 12); ctx.fill();
    ctx.fillStyle = '#8d6e63'; rr(bx - 4, by - 4, 568, 172, 10); ctx.fill();
  }
  for (let i = 0; i < PLOTS; i++) {
    const p = S.plots[i], q = plotXY(i);
    const wet = p.moisture > 60;
    ctx.fillStyle = p.crop ? (wet ? '#4e342e' : '#6d4c41') : (wet ? '#5d4037' : '#795548');
    rr(q.x, q.y, q.w, q.h, 8); ctx.fill();
    // soil dots
    ctx.fillStyle = 'rgba(0,0,0,0.18)';
    for (let d = 0; d < 6; d++) circle(q.x + 14 + ((i * 37 + d * 29) % 140), q.y + 12 + ((d * 17 + i * 11) % 48), 2, 'rgba(0,0,0,0.18)');
    if (p.crop) drawPlant(p, q);
    else text('empty', q.cx, q.cy + 4, 11, 'rgba(255,255,255,0.35)', 'center');
    if (p.weed) {
      ctx.strokeStyle = '#1b5e20'; ctx.lineWidth = 2.5;
      for (let w = 0; w < 3; w++) {
        const wx = q.x + 16 + w * 18;
        ctx.beginPath(); ctx.moveTo(wx, q.y + q.h - 6); ctx.lineTo(wx - 4, q.y + q.h - 24); ctx.moveTo(wx, q.y + q.h - 6); ctx.lineTo(wx + 4, q.y + q.h - 26); ctx.stroke();
      }
      text('WEEDS', q.cx, q.y + 12, 9, '#a5d6a7', 'center');
    }
    if (p.aphids) {
      for (let a = 0; a < 5; a++) circle(q.x + 20 + a * 9, q.y + 14, 2.5, '#311b92');
      circle(q.x + q.w - 14, q.y + 14, 9, '#ff5252'); text('!', q.x + q.w - 14, q.y + 14, 12, '#fff', 'center');
    }
    // moisture bar
    ctx.fillStyle = 'rgba(0,0,0,0.35)'; rr(q.x + 8, q.y + q.h - 9, q.w - 16, 5, 2.5); ctx.fill();
    ctx.fillStyle = p.moisture > 60 ? '#4db2ff' : p.moisture > 25 ? '#7cc4f7' : '#ff8a65';
    rr(q.x + 8, q.y + q.h - 9, (q.w - 16) * (p.moisture / 100), 5, 2.5); ctx.fill();
    // hover highlight
    if (S.hoverPlot === i) {
      ctx.strokeStyle = '#ffd23f'; ctx.lineWidth = 3; rr(q.x - 2, q.y - 2, q.w + 4, q.h + 4, 10); ctx.stroke();
    }
  }
  drawTopBar();
  drawBottomBar();
  // particles + floats
  for (const pt of S.particles) {
    ctx.globalAlpha = Math.max(0, 1 - pt.t / pt.life);
    circle(pt.x, pt.y, pt.r, pt.color);
  }
  ctx.globalAlpha = 1;
  for (const f of S.floats) {
    ctx.globalAlpha = Math.max(0, 1 - f.t / 1.4);
    text(f.text, f.x, f.y - f.t * 30, 15, f.color, 'center');
  }
  ctx.globalAlpha = 1;
  // watering can in hand (cursor)
  if (S.tool === 'water' && S.mouse.inside && !S.marketOpen && !S.helpOpen) {
    drawWateringCan(S.mouse.x + 18, S.mouse.y - 8, 1.05);
  }
  if (S.marketOpen) drawMarket();
  if (S.helpOpen) drawHelp();
  if (S.over) drawGameOver();
}

function drawTree(x, y, s) {
  ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
  ctx.fillStyle = '#5d4037'; ctx.fillRect(-5, 0, 10, 34);
  const season = seasonOf(S.day);
  const col = season.name === 'Autumn' ? '#e07b39' : season.name === 'Winter' ? '#d7e8ee' : '#2e7d32';
  circle(0, -16, 26, col); circle(-18, -4, 18, col); circle(18, -4, 18, col);
  ctx.restore();
}

// ---------- HUD ----------
const BTNS = {
  market: { x: 1052, y: 12, w: 96, h: 40, label: 'Market' },
  help: { x: 956, y: 12, w: 88, h: 40, label: 'Help' },
  next: { x: 1156, y: 12, w: 112, h: 40, label: 'Next Day ▶' },
};
function drawTopBar() {
  ctx.fillStyle = 'rgba(20, 32, 22, 0.82)'; rr(0, 0, W, 64, 0); ctx.fill();
  text('🌱 VERDANT VALE', 20, 26, 22, '#c8e6c9', 'left');
  text('a 16-day garden', 20, 48, 11, '#8fae92', 'left');
  // coins
  circle(268, 32, 15, '#ffd23f'); text('¢', 268, 33, 16, '#7a5b00', 'center');
  text(S.coins + ' coins', 290, 32, 18, '#ffd23f', 'left');
  // season calendar: 16 day cells in 4 season groups
  let cx = 430;
  for (let s = 0; s < 4; s++) {
    const se = SEASONS[s];
    for (let d = 0; d < 4; d++) {
      const day = s * 4 + d + 1;
      const x = cx + (s * 4 + d) * 26;
      ctx.fillStyle = day === S.day ? '#ffd23f' : day < S.day ? se.color : 'rgba(255,255,255,0.18)';
      rr(x, 18, 22, 28, 5); ctx.fill();
      text(String(day), x + 11, 32, 12, day === S.day ? '#333' : day < S.day ? '#1d2b1f' : '#fff', 'center');
    }
  }
  text(seasonOf(S.day).name + ' · Day ' + S.day + '/16', 430, 54, 12, seasonOf(S.day).color, 'left');
  text('☀ ' + S.weather, 856, 26, 13, '#fff', 'left');
  text('🌾' + S.stats.harvested + ' · sold ' + S.stats.sold, 856, 46, 11, '#b0bec5', 'left');
  // buttons
  for (const key of Object.keys(BTNS)) {
    const b = BTNS[key];
    const hov = S.hoverBtn === key;
    ctx.fillStyle = key === 'next' ? (hov ? '#ffb300' : '#ff9800') : (hov ? '#4c9a3f' : '#388e3c');
    rr(b.x, b.y, b.w, b.h, 8); ctx.fill();
    text(b.label, b.x + b.w / 2, b.y + b.h / 2 + 1, 14, '#fff', 'center');
  }
}

const TOOLS = [
  { id: 'plant', label: 'Plant', key: 'P' },
  { id: 'water', label: 'Water', key: 'V' },
  { id: 'harvest', label: 'Harvest', key: 'H' },
  { id: 'weed', label: 'Weed', key: 'X' },
  { id: 'spray', label: 'Spray', key: 'C' },
];
function drawBottomBar() {
  ctx.fillStyle = 'rgba(20, 32, 22, 0.88)'; ctx.fillRect(0, 560, W, 160);
  // seed inventory
  text('SEED INVENTORY  (click a seed, then a plot — keys 1-5)', 20, 580, 12, '#a5d6a7', 'left');
  CROPS.forEach((c, i) => {
    const x = 20 + i * 128, y = 592, sel = S.seedSel === i;
    ctx.fillStyle = sel ? '#2e7d32' : 'rgba(255,255,255,0.10)';
    rr(x, y, 118, 56, 8); ctx.fill();
    if (sel) { ctx.strokeStyle = '#ffd23f'; ctx.lineWidth = 2.5; rr(x, y, 118, 56, 8); ctx.stroke(); }
    drawCropIcon(c, x + 22, y + 28, 1.0);
    text(c.name, x + 42, y + 16, 13, '#fff', 'left');
    text('×' + S.seeds[c.id] + '  ·  ' + c.seed + 'c', x + 42, y + 36, 12, '#ffd23f', 'left');
    text(c.fav + ' · ' + c.days + 'd', x + 42, y + 50, 10, '#b0bec5', 'left');
  });
  // harvest inventory
  text('HARVEST  (sell at the Market — M)', 690, 580, 12, '#ffcc80', 'left');
  CROPS.forEach((c, i) => {
    const x = 690 + i * 112, y = 592;
    ctx.fillStyle = 'rgba(255,255,255,0.10)'; rr(x, y, 102, 56, 8); ctx.fill();
    drawCropIcon(c, x + 20, y + 28, 0.9);
    text(c.name, x + 38, y + 16, 12, '#fff', 'left');
    text('×' + S.harvest[c.id], x + 38, y + 34, 13, '#ffcc80', 'left');
    text(S.prices[c.id] + 'c each', x + 38, y + 50, 10, '#b0bec5', 'left');
  });
  // tools
  text('TOOLS', 20, 668, 12, '#a5d6a7', 'left');
  TOOLS.forEach((t, i) => {
    const x = 90 + i * 108, y = 656;
    const sel = S.tool === t.id;
    ctx.fillStyle = sel ? '#ffb300' : 'rgba(255,255,255,0.12)';
    rr(x, y, 98, 34, 8); ctx.fill();
    if (sel) { ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; rr(x, y, 98, 34, 8); ctx.stroke(); }
    if (t.id === 'water') { drawWateringCan(x + 15, y + 17, 0.42); text(t.label + ' [' + t.key + ']', x + 32, y + 18, 12, sel ? '#333' : '#fff', 'left'); }
    else text(t.label + ' [' + t.key + ']', x + 49, y + 18, 12, sel ? '#333' : '#fff', 'center');
  });
  // message line
  ctx.fillStyle = 'rgba(0,0,0,0.35)'; rr(640, 656, 620, 34, 8); ctx.fill();
  text('💬 ' + S.msg, 656, 674, 13, '#e8f5e9', 'left');
}

function drawMarket() {
  ctx.fillStyle = 'rgba(0,0,0,0.55)'; ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = '#f5f0e1'; rr(290, 90, 700, 480, 16); ctx.fill();
  text('🛒  VERDANT MARKET', 640, 130, 24, '#4e342e', 'center');
  text('Day ' + S.day + ' · ' + seasonOf(S.day).name + '  —  prices change every day', 640, 158, 13, '#8d6e63', 'center');
  text('Your coins: ' + S.coins + '¢', 640, 182, 16, '#e65100', 'center');
  let y = 214;
  CROPS.forEach((c) => {
    ctx.fillStyle = '#fff'; rr(330, y, 620, 56, 10); ctx.fill();
    drawCropIcon(c, 360, y + 28, 1.1);
    text(c.name, 392, y + 18, 16, '#333', 'left');
    text('grows ' + c.days + 'd · loves ' + c.fav + ' · sells ' + S.prices[c.id] + 'c', 392, y + 40, 12, '#8d6e63', 'left');
    // buy button
    ctx.fillStyle = '#388e3c'; rr(700, y + 10, 90, 36, 8); ctx.fill();
    text('Buy seed ' + c.seed + 'c', 745, y + 29, 12, '#fff', 'center');
    // sell button
    ctx.fillStyle = S.harvest[c.id] > 0 ? '#ff9800' : '#bdbdbd'; rr(800, y + 10, 110, 36, 8); ctx.fill();
    text('Sell all ×' + S.harvest[c.id], 855, y + 29, 12, '#fff', 'center');
    y += 66;
  });
  ctx.fillStyle = '#4e342e'; rr(540, 530, 200, 40, 10); ctx.fill();
  text('Close  (M / Esc)', 640, 551, 15, '#fff', 'center');
}

function drawHelp() {
  ctx.fillStyle = 'rgba(0,0,0,0.55)'; ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = '#f5f0e1'; rr(340, 110, 600, 440, 16); ctx.fill();
  text('🌱  HOW TO PLAY', 640, 150, 24, '#4e342e', 'center');
  const lines = [
    'Goal: grow, harvest and sell as much as you can in 16 days.',
    '',
    '1  Pick a seed (click it, or keys 1-5), then click an empty plot.',
    '2  Water with the can (V) — crops only grow while moist.',
    '3  Pull weeds (X) and spray aphids (C) or growth stalls.',
    '4  Harvest (H) when READY! shows, then sell at the Market (M).',
    '5  Each crop loves one season and grows 50% faster in it.',
    '6  Rain waters everything. Winter ends the season on day 16.',
    '',
    'Mouse: click plots, seeds, tools and buttons.',
    'Keys: 1-5 seeds · P plant · V water · H harvest · X weed',
    '      C spray · M market · N next day · Esc close',
  ];
  lines.forEach((l, i) => text(l, 640, 190 + i * 26, l.startsWith('1') || l.startsWith('2') || l.startsWith('3') || l.startsWith('4') || l.startsWith('5') || l.startsWith('6') ? 14 : 13, '#4e342e', 'center'));
  ctx.fillStyle = '#4e342e'; rr(540, 500, 200, 40, 10); ctx.fill();
  text('Close  (Esc)', 640, 521, 15, '#fff', 'center');
}

function drawGameOver() {
  ctx.fillStyle = 'rgba(0,0,0,0.6)'; ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = '#f5f0e1'; rr(340, 130, 600, 400, 16); ctx.fill();
  text('🎉  SEASON COMPLETE!', 640, 180, 28, '#4e342e', 'center');
  text('Verdant Vale survived all 16 days, four seasons.', 640, 214, 14, '#8d6e63', 'center');
  const rows = [
    ['Coins earned', S.stats.earned + '¢'],
    ['Crops planted', String(S.stats.planted)],
    ['Crops harvested', String(S.stats.harvested)],
    ['Crops sold', String(S.stats.sold)],
    ['Weeds pulled', String(S.stats.weeded)],
    ['Aphids sprayed', String(S.stats.sprayed)],
    ['Final coins', S.coins + '¢'],
  ];
  rows.forEach((r, i) => {
    text(r[0], 480, 252 + i * 32, 15, '#4e342e', 'left');
    text(r[1], 800, 252 + i * 32, 15, '#e65100', 'right');
  });
  ctx.fillStyle = '#388e3c'; rr(520, 480, 240, 40, 10); ctx.fill();
  text('Play again  (R)', 640, 501, 15, '#fff', 'center');
}

// ---------- input ----------
function canvasPos(e) {
  const r = canvas.getBoundingClientRect();
  return { x: (e.clientX - r.left) * (W / r.width), y: (e.clientY - r.top) * (H / r.height) };
}
canvas.addEventListener('mousemove', (e) => {
  const p = canvasPos(e);
  S.mouse.x = p.x; S.mouse.y = p.y; S.mouse.inside = true;
  S.hoverPlot = S.marketOpen || S.helpOpen || S.over ? -1 : plotAt(p.x, p.y);
  S.hoverBtn = null;
  for (const key of Object.keys(BTNS)) {
    const b = BTNS[key];
    if (p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h) S.hoverBtn = key;
  }
});
canvas.addEventListener('mouseleave', () => { S.mouse.inside = false; S.hoverPlot = -1; });
canvas.addEventListener('click', (e) => {
  const p = canvasPos(e);
  if (S.over) {
    if (p.x >= 520 && p.x <= 760 && p.y >= 480 && p.y <= 520) { S = freshState(); rollPrices(); }
    return;
  }
  if (S.marketOpen) {
    let y = 214;
    for (const c of CROPS) {
      if (p.x >= 700 && p.x <= 790 && p.y >= y + 10 && p.y <= y + 46) buySeed(c.id);
      if (p.x >= 800 && p.x <= 910 && p.y >= y + 10 && p.y <= y + 46) sellCrop(c.id, S.harvest[c.id]);
      y += 66;
    }
    if (p.x >= 540 && p.x <= 740 && p.y >= 530 && p.y <= 570) S.marketOpen = false;
    return;
  }
  if (S.helpOpen) {
    if (p.x >= 540 && p.x <= 740 && p.y >= 500 && p.y <= 540) S.helpOpen = false;
    return;
  }
  // top buttons
  for (const key of Object.keys(BTNS)) {
    const b = BTNS[key];
    if (p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h) {
      if (key === 'market') S.marketOpen = true;
      if (key === 'help') S.helpOpen = true;
      if (key === 'next') nextDay();
      return;
    }
  }
  // seed cards
  for (let i = 0; i < 5; i++) {
    const x = 20 + i * 128;
    if (p.x >= x && p.x <= x + 118 && p.y >= 592 && p.y <= 648) { S.seedSel = i; S.tool = 'plant'; sfx.plant(); return; }
  }
  // tool buttons
  for (let i = 0; i < TOOLS.length; i++) {
    const x = 90 + i * 108;
    if (p.x >= x && p.x <= x + 98 && p.y >= 656 && p.y <= 690) { S.tool = TOOLS[i].id; return; }
  }
  // plots
  const i = plotAt(p.x, p.y);
  if (i >= 0) applyTool(i);
});
document.addEventListener('keydown', (e) => {
  const k = e.key.toLowerCase();
  if (k >= '1' && k <= '5') { S.seedSel = Number(k) - 1; S.tool = 'plant'; }
  else if (k === 'p') S.tool = 'plant';
  else if (k === 'v') S.tool = 'water';
  else if (k === 'h') S.tool = 'harvest';
  else if (k === 'x') S.tool = 'weed';
  else if (k === 'c') S.tool = 'spray';
  else if (k === 'm') { S.marketOpen = !S.marketOpen; S.helpOpen = false; }
  else if (k === 'n') nextDay();
  else if (k === 'r' && S.over) { S = freshState(); rollPrices(); }
  else if (k === 'escape') { S.marketOpen = false; S.helpOpen = false; }
});

// ---------- screenshot staging: real play, autopilot, fixed seeds ----------
// ?shot=start|play|market|harvest&seed=N — stages a genuine game state for a still.
function autopilotDay() {
  const order = [0, 1, 2, 3, 4];
  for (let i = 0; i < PLOTS; i++) {
    const p = S.plots[i];
    if (p.weed && rng() < 0.9) doWeed(i);
    if (p.aphids && rng() < 0.9) doSpray(i);
    if (p.crop && p.growth >= cropById(p.crop).days && rng() < 0.95) doHarvest(i);
  }
  for (let i = 0; i < PLOTS; i++) {
    const p = S.plots[i];
    if (!p.crop) {
      const fav = seasonOf(S.day).name;
      const pref = CROPS.filter(c => c.fav === fav);
      const c = pref[Math.floor(rng() * pref.length)] || CROPS[i % 5];
      S.seedSel = CROPS.indexOf(c);
      if (S.seeds[c.id] > 0) doPlant(i);
      else { S.seedSel = i % 5; doPlant(i); }
    }
    if (S.plots[i].crop) doWater(i);
  }
}
// Dress the final frame: full beds, no transient effects left over
// (headless screenshots freeze particles/floats, so clear them here).
function dressFrame(readyShare) {
  for (let i = 0; i < PLOTS; i++) {
    const p = S.plots[i];
    if (!p.crop) {
      const c = CROPS[i % 5];
      S.seedSel = i % 5;
      if (S.seeds[c.id] > 0) { S.seeds[c.id]--; p.crop = c.id; p.growth = 0; p.moisture = 70; p.weed = false; p.aphids = false; S.stats.planted++; }
    }
    if (p.crop) {
      const c = cropById(p.crop);
      if (rng() < readyShare) p.growth = c.days;
      else if (p.growth < 0.5) p.growth = 0.5 + rng() * (c.days - 0.6);
      p.moisture = 55 + rng() * 45;
    }
  }
  S.particles = []; S.floats = [];
}
function stageShot(name) {
  const params = new URLSearchParams(location.search);
  const seed = Number(params.get('seed') || '7');
  rng = mulberry32(seed * 7919 + 13);
  S = freshState();
  S.clouds = Array.from({ length: 5 }, (_, i) => ({ x: rng() * W, y: 30 + rng() * 60, s: 0.7 + rng() * 0.7, v: 0.12 + rng() * 0.2 }));
  S.snow = Array.from({ length: 60 }, () => ({ x: rng() * W, y: rng() * H, s: 1 + rng() * 2, v: 0.4 + rng() * 0.8 }));
  S.seeds = { tomato: 30, carrot: 30, pumpkin: 30, lettuce: 30, strawberry: 30 };
  S.coins = 120;
  rollPrices();
  if (name === 'start') {
    // Day 1 spring: a few seeds planted and watered, can in hand.
    const plant = [0, 1, 3, 6, 7, 9, 13, 15, 19, 21];
    for (const i of plant) { S.seedSel = i % 5; doPlant(i); doWater(i); S.plots[i].growth = 0.4 + ((i * 7) % 10) / 10 * 1.2; }
    S.particles = []; S.floats = [];
    S.tool = 'water'; S.mouse = { x: 420, y: 250, inside: true }; S.hoverPlot = 7;
    say('Day 1 — Spring. Plant, water, and watch it grow!');
    return;
  }
  const targetDay = name === 'market' ? 9 : name === 'harvest' ? 12 : 6;
  while (S.day < targetDay && !S.over) { autopilotDay(); nextDay(); }
  if (name === 'play') {
    dressFrame(0.15);
    // leave a few weeds + aphids visible for a lived-in frame
    S.plots[5].weed = true; S.plots[11].weed = true; S.plots[16].aphids = true; S.plots[17].aphids = true;
    S.plots[2].moisture = 18; S.plots[8].moisture = 22;
    S.tool = 'water'; S.mouse = { x: 760, y: 300, inside: true }; S.hoverPlot = 8;
    say('Day 6 — Summer. Thirsty crops, weeds and aphids need attention!');
  } else if (name === 'market') {
    dressFrame(0.3);
    S.marketOpen = true;
    S.tool = 'harvest'; S.mouse = { x: 640, y: 300, inside: true };
    say('Day 9 — Autumn market. Sell the harvest, buy seeds for winter.');
  } else { // harvest
    dressFrame(0.65);
    S.tool = 'harvest'; S.mouse = { x: 900, y: 260, inside: true }; S.hoverPlot = 14;
    say('Day 12 — Autumn. A full bed of ripe crops, ready to harvest!');
  }
}

// ---------- main loop ----------
function frame(t) {
  S.time = t / 1000;
  S.msgT += 1 / 60;
  for (const pt of S.particles) { pt.t += 1 / 60; pt.x += pt.vx; pt.y += pt.vy; pt.vy += 0.08; }
  S.particles = S.particles.filter(pt => pt.t < pt.life);
  for (const f of S.floats) f.t += 1 / 60;
  S.floats = S.floats.filter(f => f.t < 1.4);
  draw();
  requestAnimationFrame(frame);
}
(function init() {
  const params = new URLSearchParams(location.search);
  const shot = params.get('shot');
  if (shot) stageShot(shot);
  requestAnimationFrame(frame);
})();
