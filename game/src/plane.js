// Water-bomber flight model: tank mass drives stall, scoop window, drop.
import { stallSpeedKnots, scoopRate } from './fireline.js';

export function newBomber() {
  return {
    x: 900, y: 2600, z: 0, heading: -0.4, pitch: 0, roll: 0,
    speed: 0, verticalSpeed: 0, throttle: 0, fuel: 100, damage: 0,
    litres: 0, airborne: false, crashed: false, stalled: false,
    scooping: false, assistsLeft: 4, score: 0,
  };
}

// World: 96x96 fire cells, each 60m. Lake centre near cell (18,74).
export const CELL_M = 60;
export const cellOf = (p) => ({ cx: p.x / CELL_M, cy: p.y / CELL_M });
export function overLake(p) {
  const { cx, cy } = cellOf(p);
  return (cx - 18) ** 2 / 180 + (cy - 74) ** 2 / 90 < 1;
}

export function stepBomber(p, input, dt) {
  const events = [];
  if (p.crashed) return events;
  p.throttle = Math.max(0, Math.min(1, p.throttle + (input.throttleDelta || 0) * dt));
  if (input.throttleSet !== null && input.throttleSet !== undefined) p.throttle = input.throttleSet;
  const stall = stallSpeedKnots(p.litres);
  const target = p.throttle * 118;
  p.speed += (target - p.speed) * Math.min(1, dt * (p.airborne ? 0.35 : 0.55));
  p.roll += ((input.roll || 0) - p.roll) * Math.min(1, dt * 4);
  p.pitch += ((input.pitch || 0) * 0.42 - p.pitch) * Math.min(1, dt * 3);
  if (p.airborne) {
    p.heading += Math.sin(p.roll) * 0.85 * dt * Math.min(1.4, 62 / Math.max(30, p.speed));
    p.stalled = p.speed < stall;
    if (p.stalled) events.push('stall');
    const lift = Math.sin(p.pitch) * p.speed * 0.55
      - Math.max(0, stall - p.speed) * 0.55 - (p.litres / 6000) * 1.6;
    p.verticalSpeed += (lift - p.verticalSpeed) * Math.min(1, dt * 2.2);
  } else {
    p.verticalSpeed = 0;
    if (p.speed > stall + 4 && p.pitch > 0.08) {
      p.airborne = true; p.z = 2; events.push('takeoff');
    }
  }
  const vx = Math.cos(p.heading) * p.speed * 0.514;
  const vy = Math.sin(p.heading) * p.speed * 0.514;
  p.x += vx * dt; p.y += vy * dt; p.z += p.verticalSpeed * dt;
  p.fuel = Math.max(0, p.fuel - dt * (0.22 + p.throttle * 0.85));
  // Scoop: skim the lake inside the speed window, tank fills, drag rises.
  p.scooping = false;
  if (p.airborne && p.z < 14 && overLake(p)) {
    const rate = scoopRate(p.litres, p.speed, true);
    if (rate > 0) {
      p.litres += rate * dt;
      p.speed -= dt * 3.2;
      p.scooping = true;
      if (p.litres >= 6000) { p.litres = 6000; events.push('tank-full'); }
    }
  }
  if (p.z <= 0 && p.airborne) {
    p.z = 0;
    if (overLake(p) && p.verticalSpeed > -6) {
      p.verticalSpeed = 0; // planing on the step
    } else if (p.verticalSpeed < -9 || Math.abs(p.roll) > 0.75) {
      p.crashed = true; events.push('crash');
    } else {
      p.airborne = false; events.push('landed');
      p.damage += Math.max(0, -p.verticalSpeed - 3) * 4;
    }
  }
  if (p.damage >= 100) { p.crashed = true; events.push('crash'); }
  return events;
}

export function dropLoad(p) {
  if (p.litres < 400 || !p.airborne) return null;
  const litres = p.litres;
  p.litres = 0;
  p.verticalSpeed += 2.4; // ballooning as six tonnes leave
  return litres;
}
