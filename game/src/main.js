// House & Hammer — a complete curling match in the browser.
// Deliver with mouse and keyboard, sweep your stone home, out-score the
// other skip over a full match of ends. Works offline, no assets.

import { SHEET, makeStone, stepPhysics, anyMoving, simulate, scoreEnd, speed } from './physics.js';
import { chooseShot, aiSweeping } from './ai.js';
import { drawSheet, drawStone, drawCurler, drawTrail, drawAim, drawHud, shotStone, TEAMS } from './render.js';
import * as sound from './audio.js';

const cv = document.getElementById('cv');
const ctx = cv.getContext('2d');
const menuEl = document.getElementById('menu');
const overEl = document.getElementById('over');
const toastEl = document.getElementById('toast');

const STONES_PER_END = 8;
const POWER_MIN = 205, POWER_MAX = 405;

const game = {
  state: 'menu', // menu | aim | charge | sliding | aiwait | endpause | over
  mode: 'ai', difficulty: 1, endsTotal: 6,
  end: 1, scores: [], hammer: 1, turnTeam: 0,
  stones: [], thrown: [0, 0], delivered: null, aiKind: 'draw',
  aimAngle: 0, spin: 0.7, charge: 0, chargeDir: 1,
  sweeping: false, trail: [], sparks: [], message: '', toastUntil: 0,
  paused: false, time: 0, aiTimer: 0, endTimer: 0, scrub: 0,
  lastScore: null, demo: false,
};

function stonesLeft(team) { return STONES_PER_END - game.thrown[team]; }
function total(team) { return game.scores.reduce((a, s) => a + (s ? s[team] : 0), 0); }

function toast(text, seconds = 2.2) {
  toastEl.textContent = text;
  toastEl.style.opacity = '1';
  game.toastUntil = game.time + seconds;
}

function newMatch() {
  game.end = 1;
  game.scores = [];
  game.hammer = 1; // Yellow throws last in the first end
  startEnd();
}

function startEnd() {
  game.stones = [];
  game.thrown = [0, 0];
  game.delivered = null;
  game.trail = [];
  game.turnTeam = 1 - game.hammer;
  game.message = `End ${game.end} — ${TEAMS[game.hammer].name} has the hammer 🔨`;
  beginTurn();
}

function isHumanTurn() {
  return game.mode === '2p' || game.turnTeam === 0;
}

function beginTurn() {
  game.charge = 0;
  game.spin = game.spin === 0 ? 0.7 : Math.sign(game.spin) * 0.7;
  game.aimAngle = Math.atan2(-game.spin * 42, SHEET.houseX - SHEET.hackX);
  if (isHumanTurn()) {
    game.state = 'aim';
    if (game.mode === 'ai') sound.cue('turn');
  } else {
    game.state = 'aiwait';
    game.aiTimer = 1.15;
    game.message = 'The computer skip is reading the house…';
  }
}

function deliver(angle, power, spin) {
  const stone = makeStone(game.turnTeam, SHEET.hackX, SHEET.centerY);
  stone.vx = Math.cos(angle) * power;
  stone.vy = Math.sin(angle) * power;
  stone.spin = spin;
  stone.thrown = true;
  stone.rot = Math.atan2(stone.vy, stone.vx);
  game.stones.push(stone);
  game.delivered = stone;
  game.thrown[game.turnTeam]++;
  game.state = 'sliding';
  game.message = isHumanTurn() ? 'Hold mouse or S to sweep!' : '';
  sound.release();
}

function finishStone() {
  sound.stopSlide();
  const d = game.delivered;
  // Hog-line rule: a delivered stone that never crossed, touching nothing, is removed.
  if (d && !d.dead && d.x < SHEET.hogX && !d.touched) {
    d.dead = true;
    toast('Hogged! Stone removed', 1.8);
  }
  game.delivered = null;
  game.sweeping = false;
  if (game.thrown[0] >= STONES_PER_END && game.thrown[1] >= STONES_PER_END) {
    finishEnd();
    return;
  }
  game.turnTeam = 1 - game.turnTeam;
  beginTurn();
}

function finishEnd() {
  const result = scoreEnd(game.stones);
  const row = [0, 0];
  if (result.team !== null) row[result.team] = result.points;
  game.scores.push(row);
  game.lastScore = result;
  game.state = 'endpause';
  game.endTimer = 3.4;
  if (result.team === null) {
    game.message = 'Blank end — hammer stays put';
    toast('BLANK END');
    sound.cue('blank');
  } else {
    const name = game.mode === 'ai' ? (result.team === 0 ? 'You score' : 'Computer scores') : `${TEAMS[result.team].name} scores`;
    game.message = `${name} ${result.points}`;
    toast(`${TEAMS[result.team].name.toUpperCase()} +${result.points}`);
    sound.cue('score');
    game.hammer = 1 - result.team;
  }
}

function finishMatch() {
  game.state = 'over';
  const a = total(0), b = total(1);
  const title = document.getElementById('overTitle');
  const sub = document.getElementById('overSub');
  const body = document.getElementById('overBody');
  if (a === b) {
    title.textContent = 'Honours even';
    sub.textContent = `${a} — ${b}`;
    body.textContent = 'A drawn match. The ice demands a rematch.';
    sound.cue('blank');
  } else {
    const winner = a > b ? 0 : 1;
    title.textContent = game.mode === 'ai'
      ? (winner === 0 ? 'You win the match! 🏆' : 'The computer takes it')
      : `${TEAMS[winner].name} wins! 🏆`;
    sub.textContent = `Red ${a} — ${b} Yellow`;
    body.textContent = winner === 0 && game.mode === 'ai'
      ? 'Shot-making, sweeping and nerve. The skip would be proud.'
      : 'Good curling. Shake hands and go again.';
    sound.cue(game.mode === 'ai' && winner === 1 ? 'lose' : 'win');
  }
  overEl.classList.remove('hidden');
}

// ---- Input -------------------------------------------------------------
const keys = new Set();
let mouse = { x: 900, y: SHEET.centerY, down: false };

function canvasPos(e) {
  const r = cv.getBoundingClientRect();
  return { x: (e.clientX - r.left) * 1280 / r.width, y: (e.clientY - r.top) * 720 / r.height };
}

cv.addEventListener('mousemove', (e) => {
  mouse = { ...canvasPos(e), down: mouse.down };
  if (game.state === 'aim' || game.state === 'charge') {
    const dx = Math.max(120, mouse.x - SHEET.hackX);
    game.aimAngle = Math.atan2(mouse.y - SHEET.centerY, dx);
    game.aimAngle = Math.max(-0.16, Math.min(0.16, game.aimAngle));
  }
});
cv.addEventListener('mousedown', (e) => {
  mouse.down = true;
  if (game.paused || game.demo) return;
  if (game.state === 'aim' && isHumanTurn()) { game.state = 'charge'; game.charge = 0; game.chargeDir = 1; }
});
window.addEventListener('mouseup', () => {
  const wasDown = mouse.down;
  mouse.down = false;
  if (!wasDown || game.paused || game.demo) return;
  if (game.state === 'charge' && isHumanTurn()) {
    deliver(game.aimAngle, POWER_MIN + game.charge * (POWER_MAX - POWER_MIN), game.spin);
  }
});
window.addEventListener('keydown', (e) => {
  if (e.repeat) return;
  keys.add(e.code);
  if (e.code === 'KeyM') { sound.setMuted(!sound.isMuted()); toast(sound.isMuted() ? 'Sound off' : 'Sound on', 1.2); }
  if (e.code === 'KeyP' && game.state !== 'menu') game.paused = !game.paused;
  if (game.paused || game.demo) return;
  if (e.code === 'KeyQ') game.spin = Math.max(-1, game.spin - 0.25);
  if (e.code === 'KeyE') game.spin = Math.min(1, game.spin + 0.25);
  if (e.code === 'ArrowLeft') game.aimAngle = Math.max(-0.16, game.aimAngle - 0.004);
  if (e.code === 'ArrowRight') game.aimAngle = Math.min(0.16, game.aimAngle + 0.004);
  if (e.code === 'ArrowUp') game.aimAngle = Math.max(-0.16, game.aimAngle - 0.004);
  if (e.code === 'ArrowDown') game.aimAngle = Math.min(0.16, game.aimAngle + 0.004);
  if (e.code === 'Space') {
    e.preventDefault();
    if (game.state === 'aim' && isHumanTurn()) { game.state = 'charge'; game.charge = 0; game.chargeDir = 1; }
  }
});
window.addEventListener('keyup', (e) => {
  keys.delete(e.code);
  if (e.code === 'Space' && game.state === 'charge' && isHumanTurn() && !game.paused && !game.demo) {
    deliver(game.aimAngle, POWER_MIN + game.charge * (POWER_MAX - POWER_MIN), game.spin);
  }
});

// ---- Menu wiring -------------------------------------------------------
function wireRow(id, attr, apply) {
  const row = document.getElementById(id);
  row.querySelectorAll('button').forEach((btn) => {
    btn.addEventListener('click', () => {
      row.querySelectorAll('button').forEach((b) => b.classList.remove('sel'));
      btn.classList.add('sel');
      apply(btn.dataset[attr]);
      document.getElementById('diffRow').style.display = game.mode === 'ai' ? '' : 'none';
    });
  });
}
wireRow('modeRow', 'mode', (v) => { game.mode = v; });
wireRow('diffRow', 'diff', (v) => { game.difficulty = Number(v); });
wireRow('endsRow', 'ends', (v) => { game.endsTotal = Number(v); });
document.querySelector('[data-mode="ai"]').classList.add('sel');
document.querySelector('[data-diff="1"]').classList.add('sel');
document.querySelector('[data-ends="6"]').classList.add('sel');

document.getElementById('startBtn').addEventListener('click', () => {
  menuEl.classList.add('hidden');
  overEl.classList.add('hidden');
  newMatch();
});
document.getElementById('againBtn').addEventListener('click', () => {
  overEl.classList.add('hidden');
  newMatch();
});
document.getElementById('menuBtn').addEventListener('click', () => {
  overEl.classList.add('hidden');
  menuEl.classList.remove('hidden');
  game.state = 'menu';
});

// ---- Demo states for screenshots (?shot=play|sweep|score) --------------
function demoSetup(kind) {
  game.demo = true;
  menuEl.classList.add('hidden');
  game.mode = 'ai'; game.endsTotal = 6; game.end = 4;
  game.scores = [[2, 0], [0, 1], [1, 0]];
  game.hammer = 0;
  const place = (team, x, y, rot) => {
    const s = makeStone(team, x, y);
    s.thrown = true; s.rot = rot;
    game.stones.push(s);
    game.thrown[team]++;
    return s;
  };
  place(1, SHEET.houseX - 18, SHEET.centerY - 26, 0.4);
  place(0, SHEET.houseX + 24, SHEET.centerY + 14, -0.7);
  place(1, SHEET.houseX + 62, SHEET.centerY - 48, 1.2);
  place(0, SHEET.houseX - 96, SHEET.centerY + 38, 0.2);
  place(1, SHEET.houseX - 205, SHEET.centerY - 8, 2.1); // guard
  place(0, SHEET.houseX - 150, SHEET.centerY + 96, -1.4);
  if (kind === 'play') {
    game.turnTeam = 0;
    game.state = 'aim';
    game.spin = 0.75;
    game.aimAngle = Math.atan2(-32, 838);
    game.charge = 0.45;
    game.message = 'Your stone — Red to play';
  } else if (kind === 'sweep') {
    game.turnTeam = 0;
    game.state = 'sliding';
    game.sweeping = true;
    const s = place(0, 806, SHEET.centerY - 34, 0.5);
    s.vx = 150; s.vy = 12; s.spin = 0.8; s.moving = true;
    game.delivered = s;
    game.message = 'Sweep! Hurry hard!';
    for (let i = 0; i < 26; i++) {
      game.trail.push({ x: 806 - i * 13, y: SHEET.centerY - 34 - i * 1.1 + Math.sin(i) * 5, life: 1 - i / 30 });
    }
  } else {
    game.turnTeam = 0;
    game.state = 'endpause';
    game.lastScore = scoreEnd(game.stones);
    game.message = 'Red scores 1';
  }
}

// ---- Main loop ---------------------------------------------------------
let last = performance.now();
function frame(now) {
  requestAnimationFrame(frame);
  let dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (game.paused) dt = 0;
  game.time += dt;
  if (game.time > game.toastUntil) toastEl.style.opacity = '0';

  if (!game.demo && dt > 0) update(dt);
  draw();
}

function update(dt) {
  if (game.state === 'charge') {
    game.charge += game.chargeDir * dt * 0.85;
    if (game.charge >= 1) { game.charge = 1; game.chargeDir = -1; }
    if (game.charge <= 0) { game.charge = 0; game.chargeDir = 1; }
  }
  if (game.state === 'aiwait') {
    game.aiTimer -= dt;
    if (game.aiTimer <= 0) {
      const shot = chooseShot(game.stones, game.turnTeam, game.difficulty);
      game.aiKind = shot.kind;
      game.message = shot.kind === 'takeout' ? 'Computer plays the takeout…' : shot.kind === 'guard' ? 'Computer puts up a guard…' : 'Computer draws…';
      deliver(shot.angle, shot.power, shot.spin);
    }
  }
  if (game.state === 'sliding') {
    const human = isHumanTurn();
    game.sweeping = human ? (mouse.down || keys.has('KeyS')) : aiSweeping(game.delivered, game.aiKind);
    const before = new Set(game.stones.filter((s) => speed(s) > 0));
    const events = stepPhysics(game.stones, dt, game.sweeping, game.delivered);
    for (const ev of events) {
      if (game.delivered && (ev.a === game.delivered || ev.b === game.delivered)) game.delivered.touched = true;
      if (ev.impact > 26) {
        sound.clack(ev.impact);
        for (let i = 0; i < 7; i++) {
          game.sparks.push({
            x: (ev.a.x + ev.b.x) / 2, y: (ev.a.y + ev.b.y) / 2,
            vx: (Math.random() - 0.5) * 130, vy: (Math.random() - 0.5) * 130, life: 0.4,
          });
        }
      }
    }
    for (const s of game.stones) {
      if (speed(s) > 0) s.rot = (s.rot || 0) + s.spin * dt * 1.5;
      if (!before.has(s) && speed(s) > 0 && game.delivered) game.delivered.touched = true;
    }
    const d = game.delivered;
    if (d && speed(d) > 0) {
      sound.slide(Math.min(1, speed(d) / 330), game.sweeping);
      if (game.sweeping) {
        game.scrub += dt * 26;
        game.trail.push({ x: d.x + 22, y: d.y + Math.sin(game.scrub) * 9, life: 1 });
        if (game.trail.length > 90) game.trail.shift();
      }
    }
    if (!anyMoving(game.stones)) finishStone();
  }
  if (game.state === 'endpause') {
    game.endTimer -= dt;
    if (game.endTimer <= 0) {
      if (game.end >= game.endsTotal) finishMatch();
      else { game.end++; startEnd(); }
    }
  }
  for (const p of game.trail) p.life -= dt * 0.55;
  game.trail = game.trail.filter((p) => p.life > 0);
  for (const p of game.sparks) { p.x += p.vx * dt; p.y += p.vy * dt; p.life -= dt; }
  game.sparks = game.sparks.filter((p) => p.life > 0);
}

function draw() {
  drawSheet(ctx, game.time);
  drawTrail(ctx, game.trail);

  const counting = game.state === 'endpause' && game.lastScore ? new Set(game.lastScore.counting) : new Set();
  const shot = shotStone(game.stones);
  // Delivered stone waiting in the hack while aiming
  if ((game.state === 'aim' || game.state === 'charge') && game.state !== 'menu') {
    const guide = simulate(game.stones, game.turnTeam, game.aimAngle,
      POWER_MIN + Math.max(game.charge, 0.45) * (POWER_MAX - POWER_MIN), game.spin);
    drawAim(ctx, game.aimAngle, game.spin, game.state === 'charge' ? game.charge : 0.45, guide.path);
    const s = makeStone(game.turnTeam, SHEET.hackX, SHEET.centerY);
    s.rot = game.aimAngle;
    drawStone(ctx, s);
    drawCurler(ctx, SHEET.hackX - 46, SHEET.centerY + 38, TEAMS[game.turnTeam].handle, 0.5, 0);
  }
  for (const s of game.stones) {
    drawStone(ctx, s, { counting: counting.has(s), shot: s === shot && game.state !== 'endpause', t: game.time });
  }
  // Sweepers alongside a sliding stone
  const d = game.delivered;
  if (game.state === 'sliding' && d && !d.dead && speed(d) > 0) {
    const colour = TEAMS[d.team].handle;
    const scrub = game.sweeping ? game.scrub : game.time * 3;
    drawCurler(ctx, d.x - 6, d.y - 40, colour, 0.35, scrub);
    drawCurler(ctx, d.x - 6, d.y + 40, colour, -0.35, scrub + Math.PI);
    if (game.sweeping) {
      ctx.fillStyle = '#123a63';
      ctx.font = '800 15px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('SWEEP!', d.x + 6, d.y - 66);
    }
  }
  for (const p of game.sparks) {
    ctx.beginPath();
    ctx.arc(p.x, p.y, 2.2, 0, Math.PI * 2);
    ctx.fillStyle = `rgba(255,255,255,${Math.max(0, p.life * 2)})`;
    ctx.fill();
  }
  if (game.state !== 'menu') {
    drawHud(ctx, {
      end: game.end, endsTotal: game.endsTotal, scores: game.scores,
      hammer: game.hammer, turnTeam: game.turnTeam,
      stonesLeft: stonesLeft(game.turnTeam), mode: game.mode,
      message: game.message, thrown: game.thrown,
    });
  }
  if (game.paused) {
    ctx.fillStyle = 'rgba(4,16,32,0.55)';
    ctx.fillRect(0, 0, 1280, 720);
    ctx.fillStyle = '#fff';
    ctx.font = '800 44px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('Paused — press P', 640, 372);
  }
}

const shotParam = new URLSearchParams(location.search).get('shot');
if (shotParam) demoSetup(shotParam);
requestAnimationFrame(frame);
