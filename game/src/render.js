// FIRELINE renderer: projected fire-map terrain, smoke, water, bomber.
import { CELL } from './fireline.js';
import { CELL_M } from './plane.js';

const PAL = {
  skyTop: '#2b1a2e', skyMid: '#7a3b2e', horizon: '#e8873a',
  unburned: ['#2e4630', '#364f33', '#3f5a38'],
  burning: '#ff7a1a', burned: '#1c1713', wet: '#24382e',
  rock: '#6b5a4a', water: '#1d5f6e', home: '#e8dcc0',
};
// Deterministic relief: rolling hills, ridge spine, lake basin flattened.
export function heightAt(cx, cy) {
  const lake = (cx - 18) ** 2 / 180 + (cy - 74) ** 2 / 90;
  if (lake < 1.15) return 0;
  const ridge = Math.exp(-((cx - cy * 0.55 - 34) ** 2) / 26) * 150;
  const hills = 34 * Math.sin(cx * 0.16) * Math.cos(cy * 0.13)
    + 22 * Math.sin((cx + cy) * 0.07) + 12 * Math.cos(cx * 0.41 + cy * 0.23);
  return Math.max(0, 26 + hills + ridge);
}
function roadCell(cx, cy) {
  // Dirt road from the lake shore to the village cluster.
  const t = Math.max(0, Math.min(1, (cx - 24) / 46));
  const roadY = 70 - t * 34 + Math.sin(t * 5.2) * 3;
  return Math.abs(cy - roadY) < 0.75 && cx >= 24 && cx <= 72;
}
export function shade(hex, f) {
  const n = parseInt(hex.slice(1), 16);
  const r = Math.min(255, ((n >> 16) & 255) * f), g = Math.min(255, ((n >> 8) & 255) * f),
    b = Math.min(255, (n & 255) * f);
  return `rgb(${r | 0},${g | 0},${b | 0})`;
}

export function makeCamera(plane, mode, t) {
  const back = mode === 'cockpit' ? 0 : 290;
  const up = mode === 'cockpit' ? 6 : 125;
  return {
    x: plane.x - Math.cos(plane.heading) * back,
    y: plane.y - Math.sin(plane.heading) * back,
    z: plane.z + up, heading: plane.heading,
    pitch: mode === 'cockpit' ? plane.pitch * 0.7 : -0.17 + plane.pitch * 0.35,
    roll: plane.roll * (mode === 'cockpit' ? 0.85 : 0.45), t,
  };
}

export function project(cam, W, H, x, y, z) {
  const dx = x - cam.x, dy = y - cam.y, dz = z - cam.z;
  const cos = Math.cos(-cam.heading), sin = Math.sin(-cam.heading);
  const fwd = dx * Math.cos(cam.heading) + dy * Math.sin(cam.heading);
  const right = -dx * Math.sin(cam.heading) + dy * Math.cos(cam.heading);
  if (fwd < 8) return null;
  const focal = H * 0.92;
  const sx = W / 2 + (right / fwd) * focal;
  const sy = H * 0.52 - ((dz / fwd) - Math.tan(cam.pitch)) * focal;
  return { x: sx, y: sy, scale: focal / fwd, fwd };
}

export function drawScene(ctx, W, H, sim, plane, cam, fx) {
  const sky = ctx.createLinearGradient(0, 0, 0, H * 0.62);
  sky.addColorStop(0, PAL.skyTop); sky.addColorStop(0.55, PAL.skyMid);
  sky.addColorStop(1, PAL.horizon);
  ctx.fillStyle = sky; ctx.fillRect(0, 0, W, H);
  // smoke-darkened sun
  const sun = project(cam, W, H, cam.x + Math.cos(cam.heading + 0.5) * 9000,
    cam.y + Math.sin(cam.heading + 0.5) * 9000, 900);
  if (sun) {
    const g = ctx.createRadialGradient(sun.x, sun.y, 4, sun.x, sun.y, 150);
    g.addColorStop(0, 'rgba(255,190,90,0.95)'); g.addColorStop(0.25, 'rgba(232,110,50,0.55)');
    g.addColorStop(1, 'rgba(232,110,50,0)');
    ctx.fillStyle = g; ctx.fillRect(sun.x - 160, sun.y - 160, 320, 320);
  }
  // terrain cells, far to near
  const cells = [];
  for (let cy = 0; cy < sim.size; cy++) for (let cx = 0; cx < sim.size; cx++) {
    const wx = cx * CELL_M, wy = cy * CELL_M;
    const d = Math.hypot(wx - cam.x, wy - cam.y);
    if (d > 5200) continue;
    cells.push([d, cx, cy]);
  }
  cells.sort((a, b) => b[0] - a[0]);
  for (const [, cx, cy] of cells) {
    const state = sim.grid[cy * sim.size + cx];
    const x0 = cx * CELL_M, y0 = cy * CELL_M;
    const corners = [[cx, cy], [cx + 1, cy], [cx + 1, cy + 1], [cx, cy + 1]];
    const pts = corners.map(([gx, gy]) =>
      project(cam, W, H, gx * CELL_M, gy * CELL_M, heightAt(gx, gy)));
    if (pts.some((p) => !p)) continue;
    const hgt = heightAt(cx, cy);
    let fill;
    if (state === CELL.BURNING) fill = Math.sin(cam.t * 9 + cx * 3 + cy) > 0 ? '#ff8c1f' : '#e85d0c';
    else if (state === CELL.BURNED) fill = PAL.burned;
    else if (state === CELL.WET) fill = PAL.wet;
    else if (state === CELL.ROCK) fill = shade(PAL.rock, 0.8 + hgt / 320);
    else if (state === CELL.WATER) fill = PAL.water;
    else if (state === CELL.HOME) fill = '#cbb98f';
    else if (roadCell(cx, cy)) fill = '#8a7355';
    else if (hgt < 9) fill = '#b39b6d'; // shoreline sand
    else if ((cx >> 2) % 3 === 0 && cy > 52) fill = '#6d7a35'; // dry fields
    else fill = shade(PAL.unburned[(cx * 7 + cy * 13) % 3], 0.78 + hgt / 260);
    ctx.fillStyle = fill;
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < 4; i++) ctx.lineTo(pts[i].x, pts[i].y);
    ctx.closePath(); ctx.fill();
    if (state === CELL.HOME) {
      const c = project(cam, W, H, x0 + 30, y0 + 30, heightAt(cx, cy) + 22);
      if (c && c.scale > 0.02) {
        ctx.fillStyle = '#a63d2a';
        const rw = Math.min(30, 130 * c.scale);
        ctx.fillRect(c.x - rw / 2, c.y - rw * 0.3, rw, rw * 0.36);
      }
    }
  }
  // pine forest on unburned ground, sampled deterministically
  for (let cy = 0; cy < sim.size; cy++) for (let cx = 0; cx < sim.size; cx++) {
    const state = sim.grid[cy * sim.size + cx];
    if (state !== CELL.UNBURNED && state !== CELL.WET) continue;
    if ((cx * 31 + cy * 17) % 5 !== 0 || roadCell(cx, cy)) continue;
    const wx = cx * CELL_M + 30, wy = cy * CELL_M + 30;
    const base = project(cam, W, H, wx, wy, heightAt(cx, cy));
    if (!base || base.fwd > 3000 || base.fwd < 160) continue;
    const th = Math.min(46, 2400 * base.scale / 10);
    if (th < 4) continue;
    ctx.fillStyle = state === CELL.WET ? '#1d3329' : '#22402c';
    ctx.beginPath();
    ctx.moveTo(base.x - th * 0.34, base.y);
    ctx.lineTo(base.x, base.y - th);
    ctx.lineTo(base.x + th * 0.34, base.y);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#3a2a1e';
    ctx.fillRect(base.x - 1.5, base.y - th * 0.16, 3, th * 0.16);
  }
  // distance haze band at the horizon
  const haze = ctx.createLinearGradient(0, H * 0.3, 0, H * 0.58);
  haze.addColorStop(0, 'rgba(232,135,58,0)');
  haze.addColorStop(1, 'rgba(232,135,58,0.20)');
  ctx.fillStyle = haze; ctx.fillRect(0, H * 0.3, W, H * 0.28);
  // smoke columns over burning cells (sampled)
  for (let cy = 0; cy < sim.size; cy += 3) for (let cx = 0; cx < sim.size; cx += 3) {
    if (sim.grid[cy * sim.size + cx] !== CELL.BURNING) continue;
    const base = project(cam, W, H, cx * CELL_M, cy * CELL_M, 30);
    if (!base || base.fwd > 4200 || base.fwd < 750) continue;
    const drift = sim.windX * 130;
    const top = project(cam, W, H, cx * CELL_M + drift, cy * CELL_M + sim.windY * 130, 300);
    if (!top) continue;
    const w = Math.max(3, Math.min(26, 46 * base.scale));
    const g = ctx.createLinearGradient(base.x, base.y, top.x, top.y);
    g.addColorStop(0, 'rgba(35,26,24,0.26)'); g.addColorStop(1, 'rgba(60,48,46,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(base.x - w * 0.3, base.y); ctx.lineTo(top.x - w, top.y);
    ctx.lineTo(top.x + w, top.y); ctx.lineTo(base.x + w * 0.3, base.y);
    ctx.closePath(); ctx.fill();
  }
  // falling water curtain
  if (fx.drop) {
    const d = fx.drop;
    const a = project(cam, W, H, d.x, d.y, d.z);
    const b = project(cam, W, H, d.x + Math.cos(d.heading) * 420, d.y + Math.sin(d.heading) * 420, 0);
    if (a && b) {
      ctx.strokeStyle = 'rgba(150,220,235,0.75)';
      ctx.lineWidth = Math.max(3, Math.min(26, 34 * a.scale));
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
    }
  }
  if (fx.wingman) drawBomber(ctx, W, H, cam, fx.wingman, '#d8d2c4', '#2a6b8a');
  return cells.length;
}

export function drawBomber(ctx, W, H, cam, p, body = '#e8e2d2', accent = '#c33d21') {
  const c = project(cam, W, H, p.x, p.y, p.z);
  if (!c) return;
  const s = Math.max(5, Math.min(32, 14 * c.scale));
  ctx.save();
  ctx.translate(c.x, c.y);
  ctx.rotate(-p.roll * 0.7);
  ctx.fillStyle = shade(accent, 0.85);
  ctx.fillRect(-s * 2.6, -s * 0.16, s * 5.2, s * 0.32); // wing
  ctx.fillStyle = body;
  ctx.beginPath(); ctx.ellipse(0, 0, s * 0.42, s * 1.15, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = accent;
  ctx.fillRect(-s * 0.85, s * 0.95, s * 1.7, s * 0.3); // tail
  ctx.fillStyle = '#20303a';
  ctx.beginPath(); ctx.ellipse(0, -s * 0.55, s * 0.3, s * 0.42, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = 'rgba(30,30,30,0.35)';
  ctx.lineWidth = Math.max(1, s * 0.1);
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.ellipse(side * s * 1.25, -s * 0.1, s * 0.16, s * 0.85, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  if (p.scooping) {
    ctx.strokeStyle = 'rgba(170,225,240,0.9)';
    ctx.lineWidth = Math.max(2, s * 0.18);
    ctx.beginPath(); ctx.moveTo(-s * 0.4, s * 0.8); ctx.lineTo(-s * 1.7, s * 2.1);
    ctx.moveTo(s * 0.4, s * 0.8); ctx.lineTo(s * 1.7, s * 2.1); ctx.stroke();
  }
  ctx.restore();
}
