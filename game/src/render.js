// Canvas rendering: a top-down sheet with pebbled ice, painted house,
// granite stones with coloured handles, sweepers and a brush trail.

import { SHEET, distToButton } from './physics.js';

export const TEAMS = [
  { name: 'Red', handle: '#e54436', dark: '#a82318', light: '#ff8a7a' },
  { name: 'Yellow', handle: '#ffc93c', dark: '#c78f06', light: '#ffe08a' },
];

let icePattern = null;

function makeIce(ctx) {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d');
  const grad = g.createLinearGradient(0, 0, 256, 256);
  grad.addColorStop(0, '#eef6fd');
  grad.addColorStop(0.5, '#e2eef9');
  grad.addColorStop(1, '#d7e8f6');
  g.fillStyle = grad;
  g.fillRect(0, 0, 256, 256);
  // Pebble: thousands of tiny frozen droplets catching the light.
  let seed = 1234567;
  const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
  for (let i = 0; i < 2600; i++) {
    const x = rnd() * 256, y = rnd() * 256, r = 0.6 + rnd() * 1.5;
    g.fillStyle = rnd() < 0.5 ? 'rgba(255,255,255,0.55)' : 'rgba(150,190,225,0.35)';
    g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
  }
  for (let i = 0; i < 26; i++) { // skate scuffs
    g.strokeStyle = 'rgba(255,255,255,0.35)';
    g.lineWidth = 1;
    g.beginPath();
    const x = rnd() * 256, y = rnd() * 256;
    g.moveTo(x, y);
    g.quadraticCurveTo(x + 20 - rnd() * 40, y + 8 - rnd() * 16, x + 44 - rnd() * 88, y + 14 - rnd() * 28);
    g.stroke();
  }
  icePattern = ctx.createPattern(c, 'repeat');
}

export function drawSheet(ctx, t) {
  if (!icePattern) makeIce(ctx);
  const { topY, bottomY, houseX, centerY, houseR, hogX, backX, hackX } = SHEET;
  // Arena surround
  const bg = ctx.createLinearGradient(0, 0, 0, 720);
  bg.addColorStop(0, '#0d2c4c');
  bg.addColorStop(0.5, '#0a2340');
  bg.addColorStop(1, '#071a30');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 1280, 720);
  // Boards and advertising hoardings
  ctx.fillStyle = '#123a63';
  ctx.fillRect(28, topY - 34, 1224, 26);
  ctx.fillRect(28, bottomY + 8, 1224, 26);
  ctx.font = '700 15px "Avenir Next", system-ui, sans-serif';
  ctx.textAlign = 'center';
  const boards = ['HOUSE & HAMMER', 'SWEEP!', 'PEBBLE ICE Co.', 'THE BUTTON', 'HURRY HARD'];
  boards.forEach((word, i) => {
    ctx.fillStyle = i % 2 ? 'rgba(255,201,60,0.85)' : 'rgba(190,225,255,0.8)';
    const x = 170 + i * 238;
    ctx.fillText(word, x, topY - 16);
    ctx.fillText(word, x, bottomY + 26);
  });
  // Ice
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.5)';
  ctx.shadowBlur = 26;
  ctx.fillStyle = icePattern;
  roundRect(ctx, 40, topY, 1200, bottomY - topY, 14);
  ctx.fill();
  ctx.restore();
  ctx.strokeStyle = 'rgba(90,140,190,0.5)';
  ctx.lineWidth = 2;
  roundRect(ctx, 40, topY, 1200, bottomY - topY, 14);
  ctx.stroke();
  // Sheen sweeping slowly across the ice
  const sheenX = 200 + ((t * 26) % 1500);
  const sheen = ctx.createLinearGradient(sheenX - 190, 0, sheenX + 190, 0);
  sheen.addColorStop(0, 'rgba(255,255,255,0)');
  sheen.addColorStop(0.5, 'rgba(255,255,255,0.10)');
  sheen.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = sheen;
  roundRect(ctx, 40, topY, 1200, bottomY - topY, 14);
  ctx.fill();

  // House rings: 12, 8, 4 foot and the button
  const rings = [
    [houseR, '#2f6fb4'], [houseR * 0.68, '#f4f9ff'],
    [houseR * 0.38, '#d93a2e'], [houseR * 0.13, '#f4f9ff'],
  ];
  for (const [r, colour] of rings) {
    ctx.beginPath();
    ctx.arc(houseX, centerY, r, 0, Math.PI * 2);
    ctx.fillStyle = colour;
    ctx.fill();
    ctx.strokeStyle = 'rgba(40,80,120,0.35)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }
  // Lines
  ctx.strokeStyle = 'rgba(60,105,155,0.65)';
  ctx.lineWidth = 2;
  line(ctx, 52, centerY, 1228, centerY);                 // centre line
  line(ctx, houseX, topY + 8, houseX, bottomY - 8);      // tee line
  ctx.strokeStyle = '#d93a2e';
  ctx.lineWidth = 4;
  line(ctx, hogX, topY + 8, hogX, bottomY - 8);          // hog line
  line(ctx, backX, topY + 8, backX, bottomY - 8);        // back line
  ctx.fillStyle = 'rgba(60,105,155,0.8)';
  ctx.font = '600 11px system-ui, sans-serif';
  ctx.fillText('HOG LINE', hogX, topY + 24);
  ctx.fillText('BACK LINE', backX, topY + 24);
  // Hacks
  for (const dy of [-16, 16]) {
    ctx.fillStyle = '#33506e';
    roundRect(ctx, hackX - 30, centerY + dy - 6, 26, 12, 4);
    ctx.fill();
  }
  // Free guard zone tint
  ctx.fillStyle = 'rgba(47,111,180,0.07)';
  ctx.fillRect(hogX, topY + 4, houseX - houseR - hogX, bottomY - topY - 8);
}

function line(ctx, x1, y1, x2, y2) {
  ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
}

export function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function drawStone(ctx, s, opts = {}) {
  const team = TEAMS[s.team];
  const r = SHEET.stoneR;
  ctx.save();
  if (s.dead) ctx.globalAlpha = 0.35;
  // Shadow
  ctx.beginPath();
  ctx.ellipse(s.x + 3, s.y + 5, r * 1.02, r * 0.9, 0, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(30,60,95,0.30)';
  ctx.fill();
  // Granite body
  const body = ctx.createRadialGradient(s.x - r * 0.4, s.y - r * 0.45, r * 0.2, s.x, s.y, r);
  body.addColorStop(0, '#9fb2c2');
  body.addColorStop(0.55, '#64798d');
  body.addColorStop(1, '#3d5064');
  ctx.beginPath();
  ctx.arc(s.x, s.y, r, 0, Math.PI * 2);
  ctx.fillStyle = body;
  ctx.fill();
  // Running band
  ctx.beginPath();
  ctx.arc(s.x, s.y, r * 0.86, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(230,242,252,0.5)';
  ctx.lineWidth = 2;
  ctx.stroke();
  // Speckle, fixed per stone so it rotates with the handle
  const rot = (s.rot || 0);
  ctx.fillStyle = 'rgba(20,34,50,0.5)';
  for (let i = 0; i < 7; i++) {
    const a = rot + i * 2.4 + (s.id % 1) * 6;
    const rr = r * (0.45 + ((i * 37) % 40) / 100);
    ctx.beginPath();
    ctx.arc(s.x + Math.cos(a) * rr, s.y + Math.sin(a) * rr, 1.3, 0, Math.PI * 2);
    ctx.fill();
  }
  // Handle: a coloured grip across the top, turning with the stone
  ctx.translate(s.x, s.y);
  ctx.rotate(rot);
  const grip = ctx.createLinearGradient(0, -r * 0.62, 0, r * 0.62);
  grip.addColorStop(0, team.light);
  grip.addColorStop(0.5, team.handle);
  grip.addColorStop(1, team.dark);
  ctx.fillStyle = grip;
  roundRect(ctx, -r * 0.78, -r * 0.34, r * 1.56, r * 0.68, r * 0.34);
  ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,0.25)';
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.3, 0, Math.PI * 2);
  ctx.fillStyle = team.dark;
  ctx.fill();
  ctx.beginPath();
  ctx.arc(-r * 0.1, -r * 0.12, r * 0.11, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.fill();
  ctx.restore();
  if (opts.counting) {
    ctx.beginPath();
    ctx.arc(s.x, s.y, r + 5 + Math.sin(opts.t * 5) * 1.6, 0, Math.PI * 2);
    ctx.strokeStyle = '#ffd94d';
    ctx.lineWidth = 3;
    ctx.stroke();
  }
  if (opts.shot) {
    ctx.fillStyle = '#123a63';
    ctx.font = '800 11px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('SHOT', s.x, s.y - r - 9);
  }
}

// A simple top-down curler: head, shoulders, and a broom that scrubs.
export function drawCurler(ctx, x, y, colour, broomAngle, scrub) {
  ctx.save();
  ctx.translate(x, y);
  ctx.beginPath();
  ctx.ellipse(2, 5, 13, 10, 0, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(30,60,95,0.28)';
  ctx.fill();
  // Broom shaft and head, scrubbing side to side
  const bx = 26, by = Math.sin(scrub) * 13;
  ctx.strokeStyle = '#7a5a34';
  ctx.lineWidth = 3.4;
  ctx.beginPath(); ctx.moveTo(4, 0); ctx.lineTo(bx, by); ctx.stroke();
  ctx.save();
  ctx.translate(bx, by);
  ctx.rotate(broomAngle);
  ctx.fillStyle = colour;
  roundRect(ctx, -4, -15, 9, 30, 3);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  for (let i = -12; i <= 12; i += 4) ctx.fillRect(4, i, 5, 2);
  ctx.restore();
  // Body and head
  const body = ctx.createRadialGradient(-3, -4, 2, 0, 0, 14);
  body.addColorStop(0, '#ffffff');
  body.addColorStop(0.35, colour);
  body.addColorStop(1, colour);
  ctx.beginPath(); ctx.arc(0, 0, 12.5, 0, Math.PI * 2);
  ctx.fillStyle = body; ctx.fill();
  ctx.beginPath(); ctx.arc(1, 0, 6.4, 0, Math.PI * 2);
  ctx.fillStyle = '#f2c9a4'; ctx.fill();
  ctx.beginPath(); ctx.arc(-0.5, 0, 6.4, Math.PI * 0.55, Math.PI * 1.45);
  ctx.fillStyle = '#26313d'; ctx.fill(); // cap
  ctx.restore();
}

// Fading polished trail the brushes leave on the ice.
export function drawTrail(ctx, trail) {
  for (const p of trail) {
    const a = Math.max(0, p.life) * 0.34;
    if (a <= 0) continue;
    ctx.beginPath();
    ctx.ellipse(p.x, p.y, 17, 12, 0, 0, Math.PI * 2);
    ctx.fillStyle = `rgba(255,255,255,${a})`;
    ctx.fill();
  }
}

export function drawAim(ctx, angle, spin, powerNorm, guidePath) {
  const { hackX, centerY } = SHEET;
  // Predicted path (faint, only the first part: the rest is up to the player)
  if (guidePath && guidePath.length > 1) {
    ctx.save();
    ctx.setLineDash([2, 9]);
    ctx.lineCap = 'round';
    ctx.strokeStyle = 'rgba(18,58,99,0.55)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    const upto = Math.min(guidePath.length, 16);
    ctx.moveTo(guidePath[0].x, guidePath[0].y);
    for (let i = 1; i < upto; i++) ctx.lineTo(guidePath[i].x, guidePath[i].y);
    ctx.stroke();
    ctx.restore();
  }
  // Broom target where the skip stands
  const tx = SHEET.houseX;
  const ty = centerY + Math.tan(angle) * (SHEET.houseX - hackX);
  ctx.strokeStyle = 'rgba(217,58,46,0.9)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(tx - 11, ty); ctx.lineTo(tx + 11, ty);
  ctx.moveTo(tx, ty - 11); ctx.lineTo(tx, ty + 11);
  ctx.stroke();
  // Curl indicator: a curved arrow over the stone
  if (Math.abs(spin) > 0.05) {
    ctx.save();
    ctx.translate(hackX, centerY - 44);
    ctx.strokeStyle = spin > 0 ? '#2f6fb4' : '#d93a2e';
    ctx.lineWidth = 3.4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    const dir = spin > 0 ? 1 : -1;
    ctx.arc(0, 0, 17, dir > 0 ? Math.PI * 0.15 : Math.PI * 0.85, dir > 0 ? Math.PI * 1.25 : -Math.PI * 0.25, dir < 0);
    ctx.stroke();
    const ea = dir > 0 ? Math.PI * 1.25 : -Math.PI * 0.25;
    const ex = Math.cos(ea) * 17, ey = Math.sin(ea) * 17;
    ctx.fillStyle = ctx.strokeStyle;
    ctx.beginPath();
    ctx.moveTo(ex + dir * 8, ey + 3);
    ctx.lineTo(ex - dir * 3, ey - 6);
    ctx.lineTo(ex - dir * 2, ey + 8);
    ctx.closePath(); ctx.fill();
    ctx.restore();
  }
  // Power meter
  const mx = hackX - 74, my = centerY - 120, mh = 240;
  ctx.fillStyle = 'rgba(10,35,60,0.72)';
  roundRect(ctx, mx - 8, my - 30, 44, mh + 58, 10);
  ctx.fill();
  ctx.fillStyle = '#cfe6fa';
  ctx.font = '700 11px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('WEIGHT', mx + 14, my - 14);
  const grad = ctx.createLinearGradient(0, my + mh, 0, my);
  grad.addColorStop(0, '#39b56b');
  grad.addColorStop(0.55, '#ffc93c');
  grad.addColorStop(1, '#e54436');
  ctx.fillStyle = 'rgba(255,255,255,0.18)';
  roundRect(ctx, mx, my, 28, mh, 6); ctx.fill();
  ctx.fillStyle = grad;
  const fh = mh * Math.max(0, Math.min(1, powerNorm));
  if (fh > 4) { roundRect(ctx, mx, my + mh - fh, 28, fh, 6); ctx.fill(); }
  // Draw weight marker: the power that stops on the button
  const drawNorm = 0.45;
  ctx.strokeStyle = '#fff';
  ctx.lineWidth = 2;
  line(ctx, mx - 4, my + mh * (1 - drawNorm), mx + 32, my + mh * (1 - drawNorm));
  ctx.fillStyle = '#fff';
  ctx.font = '600 10px system-ui, sans-serif';
  ctx.fillText('DRAW', mx + 14, my + mh * (1 - drawNorm) - 5);
}

export function drawHud(ctx, game) {
  const { end, endsTotal, scores, hammer, turnTeam, stonesLeft, mode, message } = game;
  // Top bar
  ctx.fillStyle = 'rgba(7,26,48,0.88)';
  roundRect(ctx, 28, 14, 1224, 62, 12);
  ctx.fill();
  ctx.strokeStyle = 'rgba(150,205,255,0.3)';
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.textAlign = 'left';
  ctx.fillStyle = '#fff';
  ctx.font = '800 25px "Avenir Next", system-ui, sans-serif';
  ctx.fillText('HOUSE & HAMMER', 48, 54);
  ctx.font = '600 13px system-ui, sans-serif';
  ctx.fillStyle = '#9fc4e6';
  ctx.fillText(mode === 'ai' ? 'You are Red' : 'Two players', 48, 70);
  // Scoreboard: one column per end plus total
  const bx = 470, bw = 46;
  ctx.textAlign = 'center';
  ctx.font = '700 12px system-ui, sans-serif';
  ctx.fillStyle = '#9fc4e6';
  for (let i = 0; i < endsTotal; i++) ctx.fillText(String(i + 1), bx + i * bw + bw / 2, 34);
  ctx.fillText('TOTAL', bx + endsTotal * bw + 34, 34);
  TEAMS.forEach((team, ti) => {
    const y = 52 + ti * 19;
    ctx.beginPath(); ctx.arc(bx - 24, y - 5, 8, 0, Math.PI * 2);
    ctx.fillStyle = team.handle; ctx.fill();
    if (hammer === ti) {
      ctx.fillStyle = '#ffd94d';
      ctx.font = '13px system-ui, sans-serif';
      ctx.fillText('🔨', bx - 46, y);
    }
    ctx.font = '700 15px system-ui, sans-serif';
    for (let i = 0; i < endsTotal; i++) {
      const v = scores[i] ? scores[i][ti] : null;
      ctx.fillStyle = v === null ? 'rgba(160,200,235,0.35)' : (v > 0 ? '#fff' : '#7fa6c9');
      ctx.fillText(v === null ? '·' : String(v), bx + i * bw + bw / 2, y);
    }
    const total = scores.reduce((sum, s) => sum + (s ? s[ti] : 0), 0);
    ctx.fillStyle = '#ffd94d';
    ctx.font = '800 19px system-ui, sans-serif';
    ctx.fillText(String(total), bx + endsTotal * bw + 34, y + 1);
  });
  // End and turn, right side
  ctx.textAlign = 'right';
  ctx.fillStyle = '#fff';
  ctx.font = '800 21px system-ui, sans-serif';
  ctx.fillText(`END ${Math.min(end, endsTotal)} / ${endsTotal}`, 1232, 42);
  ctx.font = '650 14px system-ui, sans-serif';
  ctx.fillStyle = TEAMS[turnTeam].light;
  const who = mode === 'ai' ? (turnTeam === 0 ? 'Your stone' : 'Computer to play') : `${TEAMS[turnTeam].name} to play`;
  ctx.fillText(`${who} · ${stonesLeft} left`, 1232, 64);
  // Remaining stones as pips under the sheet
  for (let ti = 0; ti < 2; ti++) {
    const y = 668 + ti * 24;
    ctx.textAlign = 'left';
    ctx.fillStyle = TEAMS[ti].light;
    ctx.font = '700 13px system-ui, sans-serif';
    ctx.fillText(TEAMS[ti].name.toUpperCase(), 48, y + 5);
    for (let i = 0; i < 8; i++) {
      const x = 118 + i * 30;
      const used = game.thrown[ti] > i;
      ctx.beginPath(); ctx.arc(x, y, 10, 0, Math.PI * 2);
      ctx.fillStyle = used ? 'rgba(120,160,200,0.25)' : TEAMS[ti].handle;
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.5)';
      ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.moveTo(x - 6, y); ctx.lineTo(x + 6, y); ctx.stroke();
    }
  }
  // Message line
  if (message) {
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(7,26,48,0.82)';
    const w = ctx.measureText(message).width + 90;
    roundRect(ctx, 640 - w / 2, 648, w, 40, 20);
    ctx.fill();
    ctx.fillStyle = '#eaf4ff';
    ctx.font = '650 17px system-ui, sans-serif';
    ctx.fillText(message, 640, 674);
  }
  // Controls hint
  ctx.textAlign = 'right';
  ctx.fillStyle = 'rgba(170,205,240,0.75)';
  ctx.font = '600 12.5px system-ui, sans-serif';
  ctx.fillText('Mouse aim · Q/E curl · hold-release deliver · hold sweep · M mute · P pause', 1232, 706);
}

export function shotStone(stones) {
  let best = null;
  for (const s of stones) {
    if (s.dead || distToButton(s) > SHEET.houseR + SHEET.stoneR) continue;
    if (!best || distToButton(s) < distToButton(best)) best = s;
  }
  return best;
}
