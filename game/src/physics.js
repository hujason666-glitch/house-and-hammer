// Pure curling physics: no DOM, so Node tests can import it directly.
// Coordinates are canvas pixels. The sheet runs left (hack) to right (house).

export const SHEET = {
  hackX: 168,          // delivery point
  centerY: 368,        // centre line
  houseX: 1006,        // tee / button
  houseR: 112,         // 12-foot ring radius
  hogX: 688,           // far hog line
  backX: 1136,         // back line
  topY: 128,
  bottomY: 608,
  stoneR: 15,
};

export const FRICTION = 52;        // px/s^2 deceleration on clean ice
export const SWEEP_FRICTION = 34;  // while the sweepers are working
export const CURL = 15.5;          // lateral accel at full spin, px/s^2
export const RESTITUTION = 0.92;   // stone-on-stone bounciness

export function makeStone(team, x, y) {
  return { team, x, y, vx: 0, vy: 0, spin: 0, moving: false, thrown: false, dead: false, id: Math.random() };
}

export function speed(s) { return Math.hypot(s.vx, s.vy); }

// Advance every stone by dt seconds. `sweeping` applies to the delivered stone.
// Returns collision events [{a, b, impact}] for sound and spark effects.
export function stepPhysics(stones, dt, sweeping, delivered) {
  const events = [];
  const sub = Math.max(1, Math.ceil(dt / (1 / 240)));
  const h = dt / sub;
  for (let i = 0; i < sub; i++) {
    for (const s of stones) {
      if (s.dead) continue;
      const v = speed(s);
      if (v <= 0) { s.moving = false; continue; }
      s.moving = true;
      const ux = s.vx / v, uy = s.vy / v;
      // Curl: lateral acceleration, strongest as the stone slows (real curling behaviour).
      const curlAmt = s.spin * CURL * (sweeping && s === delivered ? 0.45 : 1) * (140 / (140 + v));
      s.vx += -uy * curlAmt * h;
      s.vy += ux * curlAmt * h;
      const decel = (sweeping && s === delivered ? SWEEP_FRICTION : FRICTION) * h;
      const nv = Math.max(0, speed(s) - decel);
      if (nv < 2.2) { s.vx = 0; s.vy = 0; s.moving = false; }
      else { const k = nv / speed(s); s.vx *= k; s.vy *= k; }
      s.x += s.vx * h;
      s.y += s.vy * h;
      // Side boards: a stone that leaves the sheet is out of play.
      if (s.y < SHEET.topY - 6 || s.y > SHEET.bottomY + 6 || s.x > SHEET.backX + 46) {
        s.dead = true; s.vx = 0; s.vy = 0; s.moving = false;
      }
    }
    // Stone collisions: equal mass, near-elastic, with a little tangential loss.
    for (let a = 0; a < stones.length; a++) {
      for (let b = a + 1; b < stones.length; b++) {
        const A = stones[a], B = stones[b];
        if (A.dead || B.dead) continue;
        const dx = B.x - A.x, dy = B.y - A.y;
        const d = Math.hypot(dx, dy), min = SHEET.stoneR * 2;
        if (d === 0 || d >= min) continue;
        const nx = dx / d, ny = dy / d, overlap = (min - d) / 2;
        A.x -= nx * overlap; A.y -= ny * overlap;
        B.x += nx * overlap; B.y += ny * overlap;
        const rvx = B.vx - A.vx, rvy = B.vy - A.vy;
        const along = rvx * nx + rvy * ny;
        if (along >= 0) continue;
        const impulse = -(1 + RESTITUTION) * along / 2;
        A.vx -= impulse * nx; A.vy -= impulse * ny;
        B.vx += impulse * nx; B.vy += impulse * ny;
        // Struck stones pick up a whisper of the thrower's rotation.
        B.spin = B.spin * 0.4 + A.spin * 0.25;
        A.spin *= 0.55;
        events.push({ a: A, b: B, impact: -along });
      }
    }
  }
  return events;
}

export function anyMoving(stones) {
  return stones.some((s) => !s.dead && speed(s) > 0);
}

export function distToButton(s) {
  return Math.hypot(s.x - SHEET.houseX, s.y - SHEET.centerY);
}

export function inHouse(s) {
  return !s.dead && distToButton(s) <= SHEET.houseR + SHEET.stoneR;
}

// Score an end: the team with the closest stone counts every stone that
// beats the other team's closest. Returns {team: 0|1|null, points, counting:[stones]}.
export function scoreEnd(stones) {
  const live = stones.filter((s) => inHouse(s)).sort((a, b) => distToButton(a) - distToButton(b));
  if (!live.length) return { team: null, points: 0, counting: [] };
  const team = live[0].team;
  const counting = [];
  for (const s of live) {
    if (s.team !== team) break;
    counting.push(s);
  }
  return { team, points: counting.length, counting };
}

// Simulate one delivery on a cloned sheet; used by the AI and the aim guide.
// angle: radians from +x axis. power: launch speed px/s. spin: -1..1.
export function simulate(stones, team, angle, power, spin, sweepPlan = null) {
  const clones = stones.filter((s) => !s.dead).map((s) => ({ ...s, vx: 0, vy: 0, moving: false }));
  const stone = makeStone(team, SHEET.hackX, SHEET.centerY);
  stone.vx = Math.cos(angle) * power;
  stone.vy = Math.sin(angle) * power;
  stone.spin = spin;
  stone.thrown = true;
  clones.push(stone);
  const path = [{ x: stone.x, y: stone.y }];
  let t = 0;
  while (anyMoving(clones) && t < 30) {
    const sweeping = sweepPlan ? sweepPlan(stone, t) : false;
    stepPhysics(clones, 1 / 60, sweeping, stone);
    t += 1 / 60;
    if (path.length === 0 || Math.hypot(stone.x - path[path.length - 1].x, stone.y - path[path.length - 1].y) > 14) {
      path.push({ x: stone.x, y: stone.y });
    }
  }
  return { stones: clones, stone, path, time: t };
}
