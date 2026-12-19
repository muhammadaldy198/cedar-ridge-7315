// FIRELINE HUD: tapes, tank, homes, fire minimap, cockpit gauges.
import { CELL, fireCounts } from './fireline.js';
import { stallSpeedKnots } from './fireline.js';

const AMBER = '#ffb347', CREAM = '#f4ead2', RED = '#ff5a3c', TEAL = '#7fd4c1';
function panel(ctx, x, y, w, h) {
  ctx.fillStyle = 'rgba(16,12,14,0.72)';
  ctx.strokeStyle = 'rgba(255,179,71,0.5)';
  ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.roundRect(x, y, w, h, 8); ctx.fill(); ctx.stroke();
}
export function headingDeg(p) {
  return ((Math.atan2(Math.cos(p.heading), Math.sin(p.heading)) * 180 / Math.PI) + 360) % 360;
}

export function drawHud(ctx, W, H, sim, p, sortie, camMode) {
  const counts = fireCounts(sim);
  ctx.textBaseline = 'middle';
  // heading ribbon
  panel(ctx, W / 2 - 210, 14, 420, 40);
  ctx.font = 'bold 17px Georgia, serif'; ctx.textAlign = 'center';
  const hdg = headingDeg(p);
  for (let d = -60; d <= 60; d += 15) {
    const val = ((Math.round(hdg / 15) * 15 + d) % 360 + 360) % 360;
    const x = W / 2 + d * 3.1;
    ctx.fillStyle = val % 90 === 0 ? AMBER : CREAM;
    ctx.fillText(val % 90 === 0 ? 'NESW'[val / 90] : String(val), x, 34);
  }
  ctx.fillStyle = RED;
  ctx.beginPath(); ctx.moveTo(W / 2 - 7, 52); ctx.lineTo(W / 2 + 7, 52); ctx.lineTo(W / 2, 62); ctx.fill();
  ctx.fillStyle = AMBER; ctx.font = 'bold 15px Georgia, serif';
  ctx.fillText(`HDG ${String(Math.round(hdg)).padStart(3, '0')}°`, W / 2, 76);
  // mission card
  panel(ctx, 16, 14, 330, 104);
  ctx.textAlign = 'left'; ctx.fillStyle = AMBER; ctx.font = 'bold 18px Georgia, serif';
  ctx.fillText(sortie.title, 30, 36);
  ctx.fillStyle = CREAM; ctx.font = '15px Georgia, serif';
  ctx.fillText(sortie.goal, 30, 60);
  ctx.fillText(`Homes standing ${counts.homesStanding}/14 · lost ${sim.homesLost}`, 30, 82);
  ctx.fillText(`Burned ${sim.hectaresBurned} ha · burning ${counts.burning} cells`, 30, 102);
  // status right
  panel(ctx, W - 306, 14, 290, 104);
  ctx.fillStyle = AMBER; ctx.font = 'bold 18px Georgia, serif';
  ctx.fillText(`Score ${Math.round(p.score)}`, W - 292, 36);
  ctx.fillStyle = CREAM; ctx.font = '15px Georgia, serif';
  ctx.fillText(`Tank ${Math.round(p.litres)} / 6000 L`, W - 292, 60);
  ctx.fillText(`Fuel ${Math.round(p.fuel)}% · Hull ${Math.round(100 - p.damage)}%`, W - 292, 82);
  ctx.fillText(`Wingman assists ${p.assistsLeft} · Wind ${Math.round(Math.hypot(sim.windX, sim.windY) * 22)} kt`, W - 292, 102);
  // speed tape left, altitude tape right
  tape(ctx, 26, H / 2 - 150, 84, 300, p.speed, 10, 'kt', stallSpeedKnots(p.litres));
  tape(ctx, W - 110, H / 2 - 150, 84, 300, p.z * 3.281, 100, 'ft', null);
  ctx.textAlign = 'center'; ctx.fillStyle = CREAM; ctx.font = 'bold 15px Georgia, serif';
  ctx.fillText(`THR ${Math.round(p.throttle * 100)}%`, 68, H / 2 + 176);
  ctx.fillText(`V/S ${Math.round(p.verticalSpeed * 197)}`, W - 68, H / 2 + 176);
  if (p.stalled) banner(ctx, W, 'STALL — nose down, full power', RED);
  else if (p.scooping) banner(ctx, W, `SCOOPING ${Math.round(p.litres)} L`, TEAL);
  else if (p.litres >= 5900) banner(ctx, W, 'TANK FULL — climb to the line', AMBER);
  if (camMode !== 'cockpit') drawMinimap(ctx, W, H, sim, p);
  else drawCockpit(ctx, W, H, sim, p);
  ctx.fillStyle = 'rgba(244,234,210,0.85)'; ctx.font = '13px Georgia, serif'; ctx.textAlign = 'center';
  ctx.fillText('Mouse steer · wheel throttle · Space drop · G wingman · C camera · P pause', W / 2, H - 16);
}

function tape(ctx, x, y, w, h, value, step, unit, stallMark) {
  panel(ctx, x, y, w, h);
  ctx.font = '13px Georgia, serif'; ctx.textAlign = 'center';
  for (let i = -5; i <= 5; i++) {
    const v = Math.round(value / step) * step + i * step;
    if (v < 0) continue;
    const yy = y + h / 2 - i * 26;
    ctx.fillStyle = stallMark !== null && v < stallMark ? RED : CREAM;
    ctx.fillText(String(v), x + w / 2, yy);
  }
  ctx.fillStyle = 'rgba(255,179,71,0.9)';
  ctx.fillRect(x + 4, y + h / 2 - 13, w - 8, 26);
  ctx.fillStyle = '#1a1210'; ctx.font = 'bold 17px Georgia, serif';
  ctx.fillText(`${Math.round(value)} ${unit}`, x + w / 2, y + h / 2);
}
function banner(ctx, W, text, color) {
  ctx.font = 'bold 22px Georgia, serif'; ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(16,12,14,0.7)';
  const w = ctx.measureText(text).width + 44;
  ctx.beginPath(); ctx.roundRect(W / 2 - w / 2, 96, w, 40, 8); ctx.fill();
  ctx.fillStyle = color; ctx.fillText(text, W / 2, 117);
}
function drawMinimap(ctx, W, H, sim, p) {
  const s = 168, x0 = W - s - 18, y0 = H - s - 44, cell = s / sim.size;
  panel(ctx, x0 - 8, y0 - 26, s + 16, s + 34);
  ctx.fillStyle = AMBER; ctx.font = 'bold 13px Georgia, serif'; ctx.textAlign = 'left';
  ctx.fillText('FIRE MAP', x0, y0 - 13);
  for (let cy = 0; cy < sim.size; cy++) for (let cx = 0; cx < sim.size; cx++) {
    const st = sim.grid[cy * sim.size + cx];
    if (st === CELL.UNBURNED) continue;
    ctx.fillStyle = st === CELL.BURNING ? '#ff7a1a' : st === CELL.BURNED ? '#241c18'
      : st === CELL.WET ? '#2a4a3e' : st === CELL.WATER ? '#1d5f6e'
      : st === CELL.HOME ? '#ffe9b0' : '#5a4a3a';
    ctx.fillRect(x0 + cx * cell, y0 + cy * cell, cell + 0.5, cell + 0.5);
  }
  ctx.fillStyle = '#fff';
  ctx.beginPath();
  ctx.arc(x0 + (p.x / 60) * cell, y0 + (p.y / 60) * cell, 4, 0, Math.PI * 2);
  ctx.fill();
}
function drawCockpit(ctx, W, H, sim, p) {
  ctx.fillStyle = '#171114';
  ctx.beginPath();
  ctx.moveTo(0, H); ctx.lineTo(0, H - 150); ctx.quadraticCurveTo(W / 2, H - 230, W, H - 150);
  ctx.lineTo(W, H); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(255,179,71,0.55)'; ctx.lineWidth = 3; ctx.stroke();
  const gauges = [
    ['SPD', p.speed / 130], ['ALT', Math.min(1, p.z / 700)], ['TANK', p.litres / 6000],
    ['FUEL', p.fuel / 100], ['HULL', (100 - p.damage) / 100], ['THR', p.throttle],
  ];
  gauges.forEach(([label, frac], i) => {
    const x = W / 2 + (i - 2.5) * 128, y = H - 92;
    ctx.fillStyle = '#241a1e'; ctx.strokeStyle = AMBER; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(x, y, 46, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    const ang = Math.PI * 0.75 + Math.max(0, Math.min(1, frac)) * Math.PI * 1.5;
    ctx.strokeStyle = frac < 0.22 ? RED : TEAL; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(x, y);
    ctx.lineTo(x + Math.cos(ang) * 36, y + Math.sin(ang) * 36); ctx.stroke();
    ctx.fillStyle = CREAM; ctx.font = 'bold 14px Georgia, serif'; ctx.textAlign = 'center';
    ctx.fillText(label, x, y + 30);
  });
}
export function drawTitle(ctx, W, H, lines) {
  ctx.fillStyle = 'rgba(14,8,10,0.55)'; ctx.fillRect(0, 0, W, H);
  ctx.textAlign = 'center';
  ctx.fillStyle = AMBER; ctx.font = 'bold 64px Georgia, serif';
  ctx.fillText('FIRELINE', W / 2, H * 0.34);
  ctx.fillStyle = CREAM; ctx.font = '21px Georgia, serif';
  lines.forEach((line, i) => ctx.fillText(line, W / 2, H * 0.34 + 52 + i * 32));
}
