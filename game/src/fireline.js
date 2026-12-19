// FIRELINE prep variant: aerial firefighting water-bomber core simulation.
// Mechanism class differs totally from v1 storm-courier: a scoop -> climb -> drop
// resource loop against a wind-driven wildfire cellular simulation, where water
// mass changes stall speed and every drop is graded by hectares and homes saved.

export const CELL = { UNBURNED: 0, BURNING: 1, BURNED: 2, WET: 3, ROCK: 4, WATER: 5, HOME: 6 };

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function newFireline(seed = 20261219, size = 96, params = {}) {
  const tuning = { spreadP: 0.06, burnRate: 0.08, ...params };
  const rand = mulberry32(seed);
  const grid = new Uint8Array(size * size);
  const fuel = new Float32Array(size * size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = y * size + x;
      const lake = (x - 18) ** 2 / 180 + (y - 74) ** 2 / 90 < 1;
      const ridge = Math.abs(x - y * 0.55 - 34) < 3;
      grid[i] = lake ? CELL.WATER : ridge ? CELL.ROCK : CELL.UNBURNED;
      fuel[i] = 0.45 + rand() * 0.55;
    }
  }
  const homes = [];
  for (let n = 0; n < 14; n++) {
    const x = 58 + Math.floor(rand() * 30), y = 18 + Math.floor(rand() * 46);
    grid[y * size + x] = CELL.HOME;
    homes.push({ x, y, saved: true });
  }
  // ignition line on the west slope
  for (let y = 30; y < 58; y++) {
    const x = 26 + Math.floor(rand() * 4);
    grid[y * size + x] = CELL.BURNING;
  }
  return {
    size, grid, fuel, homes, seed,
    windX: 0.85, windY: -0.3, tick: 0, tuning,
    hectaresBurned: 0, homesLost: 0, drops: 0, litresDropped: 0,
  };
}

export function stepFire(sim, dt = 1) {
  sim.tick += dt;
  const { size, grid, fuel } = sim;
  const rand = mulberry32(sim.seed + sim.tick * 7919);
  const ignite = [];
  for (let y = 1; y < size - 1; y++) {
    for (let x = 1; x < size - 1; x++) {
      const i = y * size + x;
      if (grid[i] !== CELL.BURNING) continue;
      fuel[i] -= sim.tuning.burnRate * dt;
      if (fuel[i] <= 0) { grid[i] = CELL.BURNED; sim.hectaresBurned += 1; continue; }
      const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1]];
      for (const [dx, dy] of dirs) {
        const j = (y + dy) * size + (x + dx);
        const target = grid[j];
        if (target !== CELL.UNBURNED && target !== CELL.HOME) continue;
        const windBoost = 1 + Math.max(0, dx * sim.windX + dy * sim.windY) * 1.6;
        const p = sim.tuning.spreadP * fuel[j] * windBoost * dt;
        if (rand() < p) ignite.push(j);
      }
    }
  }
  for (const j of ignite) {
    if (grid[j] === CELL.HOME) {
      grid[j] = CELL.BURNING;
      sim.homesLost += 1;
      const home = sim.homes.find((h) => h.y * size + h.x === j);
      if (home) home.saved = false;
    } else if (grid[j] === CELL.UNBURNED) {
      grid[j] = CELL.BURNING;
    }
  }
  return ignite.length;
}

// Water drop: ellipse along heading, length grows with altitude, width with litres.
// Returns cells extinguished/wetted; wet cells resist ignition for the sortie.
export function dropWater(sim, cx, cy, heading, litres, altitude) {
  const { size, grid, fuel } = sim;
  const length = 10 + altitude / 16;
  const width = 3.4 + litres / 900;
  const cos = Math.cos(heading), sin = Math.sin(heading);
  let putOut = 0, wetted = 0;
  const R = Math.ceil(length);
  for (let dy = -R; dy <= R; dy++) {
    for (let dx = -R; dx <= R; dx++) {
      const along = dx * cos + dy * sin;
      const across = -dx * sin + dy * cos;
      if ((along / length) ** 2 + (across / width) ** 2 > 1) continue;
      const x = Math.round(cx + dx), y = Math.round(cy + dy);
      if (x < 0 || y < 0 || x >= size || y >= size) continue;
      const i = y * size + x;
      if (grid[i] === CELL.BURNING) { grid[i] = CELL.WET; fuel[i] *= 0.25; putOut++; }
      else if (grid[i] === CELL.UNBURNED) { grid[i] = CELL.WET; fuel[i] *= 0.35; wetted++; }
    }
  }
  sim.drops += 1;
  sim.litresDropped += litres;
  return { putOut, wetted };
}

export function fireCounts(sim) {
  const counts = { burning: 0, burned: 0, wet: 0, homesStanding: 0 };
  for (const c of sim.grid) {
    if (c === CELL.BURNING) counts.burning++;
    else if (c === CELL.BURNED) counts.burned++;
    else if (c === CELL.WET) counts.wet++;
  }
  counts.homesStanding = sim.homes.filter((h) => h.saved).length;
  return counts;
}

// Water mass physics: full tank raises stall speed and sink, empty tank is nimble.
export function stallSpeedKnots(litres) {
  return 42 + (litres / 6000) * 17;
}
export function scoopRate(litres, speedKnots, onWater) {
  if (!onWater || speedKnots < 48 || speedKnots > 82) return 0;
  return Math.min(6000 - litres, 950); // litres per second on the step
}
export function scoreSortie(sim, minutesFlown) {
  const c = fireCounts(sim);
  return Math.round(
    c.homesStanding * 220 - sim.homesLost * 400 - sim.hectaresBurned * 3
    + c.wet * 2 - minutesFlown * 12,
  );
}
export function simHash(sim) {
  let h = 2166136261;
  for (const c of sim.grid) { h ^= c; h = Math.imul(h, 16777619); }
  return (h >>> 0).toString(16).padStart(8, '0');
}
