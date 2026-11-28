// The island: a solid block grid generated from the seed. Rolling meadow sinks into a pond, a flat
// garden of soil plots is cut near the middle, and wild ferns, glowshrooms, moss, boulders and
// amberwood trees are scattered around it. The grid only stores cells; reading, digging and placing
// mark the 16x16 chunk they touch so the renderer can rebuild just that mesh.
import {
  AIR, BEDROCK, BLOCKS, BOULDER, DIRT, FERN, GLOWSHROOM, GRASS, LEAF, MOSS, SOIL, STONE, WATER, WOOD, WORLD,
} from './config.js';

export const CHUNK = WORLD.plot;

export function chunkKeyColumn(x, z) {
  return `${Math.floor(x / CHUNK)},${Math.floor(z / CHUNK)}`;
}

function makeNoise(random) {
  const n = 33;
  const grid = new Float32Array(n * n);
  for (let i = 0; i < grid.length; i += 1) grid[i] = random();
  const at = (x, z) => grid[((z % n) + n) % n * n + (((x % n) + n) % n)];
  const smooth = (t) => t * t * (3 - 2 * t);
  return (x, z) => {
    const x0 = Math.floor(x);
    const z0 = Math.floor(z);
    const fx = smooth(x - x0);
    const fz = smooth(z - z0);
    const a = at(x0, z0) * (1 - fx) + at(x0 + 1, z0) * fx;
    const b = at(x0, z0 + 1) * (1 - fx) + at(x0 + 1, z0 + 1) * fx;
    return a * (1 - fz) + b * fz;
  };
}

export function createWorld(random) {
  const size = WORLD.size;
  const height = WORLD.height;
  const cells = new Uint8Array(size * size * height);
  const dirty = new Set();
  const state = {
    cells,
    dirty,
    spawn: { x: size / 2, z: size / 2 },
    garden: { x: 0, z: 0, y: WORLD.base, plots: [] },
    sea: WORLD.sea,
  };

  const index = (x, y, z) => (y * size + z) * size + x;
  const inside = (x, z) => x >= 0 && z >= 0 && x < size && z < size;

  function mark(x, z) {
    dirty.add(chunkKeyColumn(x, z));
  }

  function markAll() {
    for (let cx = 0; cx < size; cx += CHUNK) for (let cz = 0; cz < size; cz += CHUNK) dirty.add(chunkKeyColumn(cx, cz));
  }

  function get(x, y, z) {
    if (!inside(x, z) || y < 0 || y >= height) return y < 0 ? BEDROCK : AIR;
    return cells[index(x, y, z)];
  }

  const solid = (x, y, z) => BLOCKS[get(x, y, z)].solid;
  const opaque = (x, y, z) => BLOCKS[get(x, y, z)].opaque;

  function set(x, y, z, id) {
    if (!inside(x, z) || y < 0 || y >= height) return false;
    cells[index(x, y, z)] = id;
    mark(x, z);
    if ((x % CHUNK === 0 || x % CHUNK === CHUNK - 1) && inside(x + 1, z)) mark(x + 1, z);
    if ((z % CHUNK === 0 || z % CHUNK === CHUNK - 1) && inside(x, z + 1)) mark(x, z + 1);
    return true;
  }

  function topAt(x, z) {
    for (let y = height - 1; y >= 0; y -= 1) if (solid(x, y, z)) return y;
    return 0;
  }

  function generate() {
    cells.fill(AIR);
    const noise = makeNoise(random);
    const heights = new Int16Array(size * size);
    const sea = state.sea;
    for (let z = 0; z < size; z += 1) {
      for (let x = 0; x < size; x += 1) {
        const dx = (x - size / 2) / (size * 0.55);
        const dz = (z - size / 2) / (size * 0.55);
        const d = Math.hypot(dx, dz);
        const n = noise(x * 0.09, z * 0.09) * 4.5 + noise(x * 0.21 + 11, z * 0.21 + 7) * 1.5;
        const h = Math.round(WORLD.base + n - Math.max(0, d - 0.58) * 30);
        heights[z * size + x] = Math.max(2, Math.min(height - 12, h));
      }
    }
    // The garden: a flat shelf near the middle with a shallow pond just beside it.
    const gx = Math.floor(size / 2);
    const gz = Math.floor(size / 2) + 2;
    const gardenY = WORLD.base;
    const pondX = gx + 7;
    const pondZ = gz - 1;
    for (let z = gz - 8; z <= gz + 8; z += 1) {
      for (let x = gx - 8; x <= gx + 8; x += 1) {
        if (!inside(x, z) || Math.hypot(x - gx, z - gz) > 8.5) continue;
        heights[z * size + x] = gardenY;
      }
    }
    for (let z = pondZ - 3; z <= pondZ + 3; z += 1) {
      for (let x = pondX - 4; x <= pondX + 4; x += 1) {
        if (!inside(x, z)) continue;
        const d = Math.hypot((x - pondX) * 0.8, z - pondZ);
        if (d <= 3.4) heights[z * size + x] = gardenY - 3;
      }
    }
    for (let z = 0; z < size; z += 1) {
      for (let x = 0; x < size; x += 1) {
        const h = heights[z * size + x];
        for (let y = 0; y <= h; y += 1) {
          const depth = h - y;
          let id = STONE;
          if (y === 0) id = BEDROCK;
          else if (depth === 0) id = h < sea ? DIRT : GRASS;
          else if (depth < 4) id = DIRT;
          set(x, y, z, id);
        }
        if (h < sea) for (let y = h + 1; y <= sea; y += 1) set(x, y, z, WATER);
      }
    }
    state.garden = { x: gx, z: gz, y: gardenY, plots: [] };
    state.spawn = { x: gx + 0.5, z: gz + 5.5 };
    for (let dz = -1; dz <= 1; dz += 1) {
      for (let dx = -2; dx <= 1; dx += 1) {
        const x = gx + dx;
        const z = gz + dz;
        set(x, gardenY, z, SOIL);
        set(x, gardenY + 1, z, AIR);
        set(x, gardenY + 2, z, AIR);
        state.garden.plots.push({ x, y: gardenY, z });
      }
    }
    scatterWildlife(noise, gx, gz);
    markAll();
  }

  /** Wild plants on the meadow, boulders to break for stonebuds, and amberwood trees to climb. */
  function scatterWildlife(noise, gx, gz) {
    let placed = 0;
    for (let attempt = 0; attempt < 900 && placed < 130; attempt += 1) {
      const x = 3 + Math.floor(random() * (size - 6));
      const z = 3 + Math.floor(random() * (size - 6));
      if (Math.hypot(x - gx, z - gz) < 8) continue;
      const top = topAt(x, z);
      if (get(x, top, z) !== GRASS) continue;
      const roll = random();
      const id = roll < 0.56 ? FERN : roll < 0.82 ? GLOWSHROOM : MOSS;
      set(x, top + 1, z, id);
      placed += 1;
    }
    for (let cluster = 0; cluster < 9; cluster += 1) {
      const cx = 6 + Math.floor(random() * (size - 12));
      const cz = 6 + Math.floor(random() * (size - 12));
      if (Math.hypot(cx - gx, cz - gz) < 7) continue;
      for (let i = 0; i < 3; i += 1) {
        const x = cx + (Math.floor(random() * 3) - 1);
        const z = cz + (Math.floor(random() * 3) - 1);
        const top = topAt(x, z);
        if (get(x, top, z) === GRASS) set(x, top + 1, z, BOULDER);
      }
    }
    const treeSpots = [[gx - 9, gz - 2], [gx + 10, gz + 7], [gx - 13, gz + 9], [gx + 6, gz - 11]];
    for (const [tx, tz] of treeSpots) {
      const top = topAt(tx, tz);
      if (get(tx, top, tz) === GRASS || get(tx, top, tz) === DIRT) plantWildTree(tx, top + 1, tz, 4 + Math.floor(random() * 3));
    }
  }

  function plantWildTree(x, y, z, trunk) {
    for (let i = 0; i < trunk; i += 1) set(x, y + i, z, WOOD);
    const crown = y + trunk;
    for (let dy = -1; dy <= 2; dy += 1) {
      const r = dy >= 2 ? 1 : dy === 1 ? 2 : 2;
      for (let dz = -r; dz <= r; dz += 1) {
        for (let dx = -r; dx <= r; dx += 1) {
          if (dx === 0 && dz === 0 && dy < 2) continue;
          if (Math.abs(dx) === r && Math.abs(dz) === r && r > 1) continue;
          if (get(x + dx, crown + dy, z + dz) === AIR) set(x + dx, crown + dy, z + dz, LEAF);
        }
      }
    }
    for (let i = 1; i <= 3; i += 1) {
      const bx = x + (i % 2 === 0 ? i : -i);
      if (get(bx, y + i, z) === AIR) set(bx, y + i, z, WOOD);
    }
  }

  function dig(x, y, z) {
    const id = get(x, y, z);
    if (id === AIR || id === BEDROCK || id === WATER) return AIR;
    set(x, y, z, AIR);
    return id;
  }

  function place(x, y, z, id) {
    if (!inside(x, z) || y < 0 || y >= height) return false;
    if (get(x, y, z) !== AIR) return false;
    return set(x, y, z, id);
  }

  /** Whether any water cell lies within `radius` of the point: the refill test beside the pond. */
  function waterNear(x, y, z, radius) {
    const x0 = Math.floor(x - radius);
    const x1 = Math.floor(x + radius);
    const y0 = Math.floor(y - 1);
    const y1 = Math.floor(y + radius);
    const z0 = Math.floor(z - radius);
    const z1 = Math.floor(z + radius);
    for (let cy = y0; cy <= y1; cy += 1) {
      for (let cz = z0; cz <= z1; cz += 1) {
        for (let cx = x0; cx <= x1; cx += 1) {
          if (get(cx, cy, cz) === WATER) return true;
        }
      }
    }
    return false;
  }

  generate();
  return { state, size, height, get, set, solid, opaque, dig, place, topAt, waterNear, inside, mark, markAll, generate };
}
