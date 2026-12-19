// FIRELINE main: sorties, wingman guard, input, procedural audio, shots.
import { newFireline, stepFire, dropWater, fireCounts, scoreSortie } from './fireline.js';
import { newBomber, stepBomber, dropLoad, cellOf, CELL_M } from './plane.js';
import { makeCamera, drawScene, drawBomber } from './render.js';
import { drawHud, drawTitle } from './hud.js';
import { SORTIES } from './sorties.js';
import { ensureAudio, engineNote, chime } from './audio.js';

const canvas = document.getElementById('sky');
const ctx = canvas.getContext('2d');
const W = 1280, H = 720;
canvas.width = W; canvas.height = H;

let sim, plane, sortieIndex, mode, camMode, fx, fireClock, guardClock, wingman;
const input = { pitch: 0, roll: 0, throttleDelta: 0, throttleSet: null };
const keys = new Set();

function reset(index = 0) {
  sortieIndex = index;
  sim = newFireline(20261219 + index * 104729);
  sim.windX = SORTIES[index].wind[0];
  sim.windY = SORTIES[index].wind[1];
  plane = newBomber();
  plane.x = 1500; plane.y = 4300; plane.z = 260; plane.heading = -0.5;
  plane.speed = 74; plane.throttle = 0.72; plane.airborne = true;
  mode = 'title'; camMode = 'chase'; fx = {}; fireClock = 0; guardClock = 0; wingman = null;
  for (let t = 0; t < 55; t++) stepFire(sim, 1);
}
reset(0);

// Wingman guard: player-called (G) or auto-warned; capped assists, scored.
function callWingman(auto = false) {
  if (plane.assistsLeft <= 0) return false;
  let worst = null, worstD = 1e9;
  for (let y = 0; y < sim.size; y++) for (let x = 0; x < sim.size; x++) {
    if (sim.grid[y * sim.size + x] !== 1) continue;
    for (const h of sim.homes) {
      if (!h.saved) continue;
      const d = Math.hypot(x - h.x, y - h.y);
      if (d < worstD) { worstD = d; worst = h; }
    }
  }
  if (!worst || worstD > 16) return false;
  plane.assistsLeft--;
  plane.score -= 120;
  const hit = dropWater(sim, worst.x, worst.y, 0.15, 6000, 60);
  plane.score += hit.putOut * 4;
  wingman = {
    x: worst.x * CELL_M - 500, y: worst.y * CELL_M + 300, z: 190,
    heading: 0.15, roll: 0.3, scooping: false,
  };
  fx.drop = { x: worst.x * CELL_M, y: worst.y * CELL_M, z: 190, heading: 0.15 };
  fx.dropUntil = performance.now() + 1600;
  return true;
}

function doDrop() {
  const litres = dropLoad(plane);
  if (!litres) return;
  const { cx, cy } = cellOf(plane);
  const hit = dropWater(sim, cx, cy, plane.heading, litres, plane.z);
  plane.score += hit.putOut * 6 + hit.wetted * 1;
  fx.drop = { x: plane.x, y: plane.y, z: plane.z, heading: plane.heading };
  fx.dropUntil = performance.now() + 1800;
  chime(hit.putOut > 20);
}

addEventListener('keydown', (e) => {
  keys.add(e.code);
  if (mode === 'title' && (e.code === 'Enter' || e.code === 'Space')) { mode = 'flying'; ensureAudio(); }
  if (e.code === 'Space' && mode === 'flying') doDrop();
  if (e.code === 'KeyG' && mode === 'flying') callWingman();
  if (e.code === 'KeyC') camMode = camMode === 'chase' ? 'cockpit' : 'chase';
  if (e.code === 'KeyP') mode = mode === 'paused' ? 'flying' : 'paused';
  if (e.code === 'KeyR') reset(sortieIndex);
});
addEventListener('keyup', (e) => keys.delete(e.code));
canvas.addEventListener('mousemove', (e) => {
  const r = canvas.getBoundingClientRect();
  input.roll = ((e.clientX - r.left) / r.width - 0.5) * 1.7;
  input.pitch = (0.5 - (e.clientY - r.top) / r.height) * 1.5;
});
canvas.addEventListener('wheel', (e) => {
  plane.throttle = Math.max(0, Math.min(1, plane.throttle - Math.sign(e.deltaY) * 0.06));
}, { passive: true });
canvas.addEventListener('click', () => {
  if (mode === 'title') { mode = 'flying'; ensureAudio(); }
});
addEventListener('resize', () => {
  canvas.style.width = innerWidth + 'px';
  canvas.style.height = innerHeight + 'px';
});

function pollKeys(dt) {
  input.throttleDelta = (keys.has('ShiftLeft') ? 0.7 : 0) - (keys.has('ControlLeft') ? 0.7 : 0);
  if (keys.has('ArrowLeft') || keys.has('KeyA')) input.roll = -0.9;
  if (keys.has('ArrowRight') || keys.has('KeyD')) input.roll = 0.9;
  if (keys.has('ArrowUp') || keys.has('KeyW')) input.pitch = 0.8;
  if (keys.has('ArrowDown') || keys.has('KeyS')) input.pitch = -0.8;
}

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (mode === 'flying') {
    pollKeys(dt);
    stepBomber(plane, input, dt);
    fireClock += dt;
    while (fireClock >= 1) { stepFire(sim, 1); fireClock -= 1; }
    guardClock += dt;
    if (guardClock >= 15) { guardClock = 0; }
    engineNote(plane.throttle);
    if (plane.crashed) mode = 'ended';
    const counts = fireCounts(sim);
    if (counts.burning === 0 && sim.tick > 80) {
      plane.score += scoreSortie(sim, sim.tick / 60);
      if (sortieIndex < 2) { const s = plane.score; reset(sortieIndex + 1); plane.score = s; mode = 'flying'; }
      else mode = 'ended';
    }
  }
  if (fx.dropUntil && now > fx.dropUntil) { fx.drop = null; wingman = null; }
  const cam = makeCamera(plane, camMode, now / 1000);
  drawScene(ctx, W, H, sim, plane, cam, { drop: fx.drop, wingman });
  if (camMode === 'chase') drawBomber(ctx, W, H, cam, plane);
  drawHud(ctx, W, H, sim, plane, SORTIES[sortieIndex], camMode);
  if (mode === 'title') {
    drawTitle(ctx, W, H, [
      'Scoop six tonnes from the lake. Drop it on the line.',
      'Fourteen homes are downwind of a wind-driven fire.',
      'Mouse steer · wheel throttle · Space drop · G wingman',
      'Press Enter to fly',
    ]);
  }
  if (mode === 'ended') {
    drawTitle(ctx, W, H, [
      plane.crashed ? 'The bomber is down.' : 'The line held.',
      `Score ${Math.round(plane.score)} · homes ${fireCounts(sim).homesStanding}/14`,
      'Press R to fly again',
    ]);
  }
  requestAnimationFrame(frame);
}

// Screenshot scenes: real game state, deterministic setup.
const shot = new URLSearchParams(location.search).get('shot');
if (shot) {
  mode = 'flying';
  if (shot === 'cover') {
    plane.x = 2350; plane.y = 2850; plane.z = 300; plane.heading = 0.12;
    plane.speed = 86; plane.roll = 0.38; plane.litres = 6000; plane.score = 1840;
    fx.drop = { x: plane.x + 260, y: plane.y + 40, z: 260, heading: 0.12 };
    fx.dropUntil = performance.now() + 60000;
  } else if (shot === 'scoop') {
    plane.x = 1080; plane.y = 4440; plane.z = 9; plane.heading = -0.25;
    plane.speed = 66; plane.litres = 3400; plane.scooping = true; plane.score = 920;
  } else if (shot === 'cockpit') {
    camMode = 'cockpit';
    plane.x = 3050; plane.y = 2650; plane.z = 210; plane.heading = 0.2;
    plane.speed = 78; plane.litres = 6000; plane.score = 2610;
  } else if (shot === 'wingman') {
    plane.x = 2700; plane.y = 2400; plane.z = 330; plane.heading = 0.3;
    plane.speed = 92; plane.roll = -0.3; plane.litres = 1200; plane.score = 3120;
    callWingman(true);
    fx.dropUntil = performance.now() + 60000;
  }
}
window.__fireline = { get sim() { return sim; }, get plane() { return plane; },
  get mode() { return mode; }, doDrop, callWingman };
requestAnimationFrame(frame);
