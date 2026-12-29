// The computer skip: it reads the house, tries candidate deliveries through
// the real physics simulation, and picks the shot with the best expected
// position. Skill sets how much execution error is added to the chosen shot.

import { SHEET, simulate, scoreEnd, distToButton, inHouse } from './physics.js';

// How good is this sheet for `team`? Counting stones dominate; guards and
// stones near the house add a little; opponent counters subtract.
export function evaluate(stones, team) {
  const score = scoreEnd(stones);
  let value = 0;
  if (score.team === team) value += 100 + score.points * 46;
  else if (score.team !== null) value -= 100 + score.points * 46;
  for (const s of stones) {
    if (s.dead) continue;
    const d = distToButton(s);
    const mine = s.team === team ? 1 : -1;
    if (inHouse(s)) value += mine * Math.max(0, 34 - d * 0.24);
    else if (s.x > SHEET.hogX && s.x < SHEET.houseX - SHEET.houseR) {
      // A guard in front of the house is worth something, more if centred.
      const centred = Math.max(0, 1 - Math.abs(s.y - SHEET.centerY) / 150);
      value += mine * 7 * centred;
    }
  }
  return value;
}

const SKILL = [
  { angleErr: 0.011, powerErr: 13, spinErr: 0.35, candidates: 90 },   // Club
  { angleErr: 0.006, powerErr: 7, spinErr: 0.2, candidates: 150 },    // Provincial
  { angleErr: 0.0028, powerErr: 3.5, spinErr: 0.1, candidates: 220 }, // World
];

function gauss(rng) {
  return (rng() + rng() + rng() - 1.5) / 1.5;
}

// Choose a delivery. `stonesLeft` includes this one; `hammer` says whether
// this team throws last in the end. Returns {angle, power, spin, kind}.
export function chooseShot(stones, team, skill, rng = Math.random) {
  const cfg = SKILL[skill] ?? SKILL[1];
  const baseAngle = Math.atan2(0, SHEET.houseX - SHEET.hackX);
  let best = null;

  const consider = (angle, power, spin, kind) => {
    const result = simulate(stones, team, angle, power, spin);
    let value = evaluate(result.stones, team);
    // A thrown stone that dies short of the hog line is wasted.
    if (result.stone.dead || result.stone.x < SHEET.hogX) value -= 26;
    if (!best || value > best.value) best = { angle, power, spin, kind, value };
  };

  // Draws: a fan of weights and lines into and around the house.
  for (let i = 0; i < cfg.candidates; i++) {
    const targetY = SHEET.centerY + (rng() * 2 - 1) * 105;
    const targetX = SHEET.houseX + (rng() * 2 - 1) * 80;
    const spin = rng() < 0.5 ? -1 : 1;
    // Aim wide of the target; the curl brings the stone back.
    const aimY = targetY + spin * (46 + rng() * 40);
    const angle = Math.atan2(aimY - SHEET.centerY, targetX - SHEET.hackX);
    const dist = Math.hypot(targetX - SHEET.hackX, targetY - SHEET.centerY);
    const power = Math.sqrt(2 * 52 * dist) * (0.97 + rng() * 0.07);
    consider(angle, power, spin * (0.55 + rng() * 0.45), 'draw');
  }
  // Takeouts: firm weight straight at each opposing stone that matters.
  for (const s of stones) {
    if (s.dead || s.team === team || s.x < SHEET.hogX - 40) continue;
    for (const extra of [1.12, 1.28, 1.45]) {
      for (const off of [-9, 0, 9]) {
        const angle = Math.atan2(s.y + off - SHEET.centerY, s.x - SHEET.hackX);
        const dist = Math.hypot(s.x - SHEET.hackX, s.y - SHEET.centerY);
        consider(angle, Math.sqrt(2 * 52 * dist) * extra, (rng() * 2 - 1) * 0.4, 'takeout');
      }
    }
  }
  // Guards: soft weight stopping in front of the house.
  for (let i = 0; i < 26; i++) {
    const targetX = SHEET.houseX - SHEET.houseR - 34 - rng() * 90;
    const targetY = SHEET.centerY + (rng() * 2 - 1) * 80;
    const spin = rng() < 0.5 ? -1 : 1;
    const angle = Math.atan2(targetY + spin * 52 - SHEET.centerY, targetX - SHEET.hackX);
    const dist = Math.hypot(targetX - SHEET.hackX, targetY - SHEET.centerY);
    consider(angle, Math.sqrt(2 * 52 * dist) * (0.98 + rng() * 0.04), spin * 0.8, 'guard');
  }

  // Execution error: the skip calls it, the thrower still has to make it.
  return {
    angle: best.angle + gauss(rng) * cfg.angleErr,
    power: best.power + gauss(rng) * cfg.powerErr,
    spin: Math.max(-1, Math.min(1, best.spin + gauss(rng) * cfg.spinErr)),
    kind: best.kind,
  };
}

// Should the sweepers work on this stone right now? Sweep a draw that looks
// light; leave a takeout alone once it is on line.
export function aiSweeping(stone, kind) {
  if (!stone || stone.dead) return false;
  const v = Math.hypot(stone.vx, stone.vy);
  if (v < 40) return false;
  if (kind === 'takeout') return stone.x < SHEET.hogX && v < 300;
  // Project the stopping point; sweep if it falls short of the house front.
  const stopX = stone.x + (stone.vx * v) / (2 * 52);
  return stopX < SHEET.houseX - 30;
}
