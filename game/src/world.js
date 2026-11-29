// The island: a solid block grid generated from the seed. Rolling meadow sinks into a pond, a great
// Mother Tree stands at the middle with a garden bed of sixteen soil plots below it, a waterfall
// pours off a stone shelf into the pond, and wild ferns, glowshrooms, flowers, grass tufts, stones
// and amberwood trees fill the rest. The island's rim is creeping with blight: every few seconds a
// ring of dark purple cells takes one more step inward, so the garden is on a clock. The grid only
// stores cells; reading, digging and placing mark the 16x16 chunk they touch.
import {
  AIR, BEDROCK, BLIGHT, BLIGHT_TENDRIL, BLIGHT_VEIN, BLIGHT_CROWN, BLOCKS, BOULDER, DIRT, EMBERBLOOM, FERN, FLOWER_PALE,
  FLOWER_PINK, GLOW, GLOWSHROOM, GRASS, GRASS_TUFT, LEAF, LEAF_DARK, MOSS, MOTHER_LEAF, MOTHER_WOOD,
  PEBBLE, SOIL, STONE, SUNFRUIT, WATER, WAYPOST, WOOD, WORLD,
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

/** How far a cell is from the middle of the island, in blocks. */
const dist2 = (x, z, cx, cz) => Math.hypot(x - cx, z - cz);

export function createWorld(random) {
  const size = WORLD.size;
  const height = WORLD.height;
  const cells = new Uint8Array(size * size * height);
  const dirty = new Set();
  const cx = Math.floor(size / 2);
  const cz = Math.floor(size / 2);
  const state = {
    cells,
    dirty,
    spawn: { x: cx + 0.5, z: cz + 15.5 },
    garden: { x: cx, z: cz + 11, y: WORLD.base, plots: [] },
    motherTree: { x: cx, z: cz, y: WORLD.base, top: WORLD.base + 17 },
    pond: { x: cx + 11, z: cz + 10, y: WORLD.base - 1 },
    waterfall: { x: cx + 17, z: cz + 10, y: WORLD.base },
    blight: { radius: 34, start: 34, floor: 8.5, clock: 0, step: 4.4, pulses: 0, glowRings: 0 },
    rain: { active: false },
    sea: WORLD.sea,
  };

  const index = (x, y, z) => (y * size + z) * size + x;
  const inside = (x, z) => x >= 0 && z >= 0 && x < size && z < size;

  function mark(x, z) {
    dirty.add(chunkKeyColumn(x, z));
  }

  function markAll() {
    for (let x = 0; x < size; x += CHUNK) for (let z = 0; z < size; z += CHUNK) dirty.add(chunkKeyColumn(x, z));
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

  /** Only put a block into air, so a tree never eats the ground or another tree. */
  function plant(x, y, z, id) {
    if (get(x, y, z) === AIR) set(x, y, z, id);
  }

  function generate() {
    cells.fill(AIR);
    Object.assign(state.blight, { radius: state.blight.start, clock: 0, pulses: 0 });
    const noise = makeNoise(random);
    const heights = new Int16Array(size * size);
    const sea = state.sea;
    for (let z = 0; z < size; z += 1) {
      for (let x = 0; x < size; x += 1) {
        const dx = (x - cx) / (size * 0.55);
        const dz = (z - cz) / (size * 0.55);
        const d = Math.hypot(dx, dz);
        const n = noise(x * 0.09, z * 0.09) * 4.5 + noise(x * 0.21 + 11, z * 0.21 + 7) * 1.5;
        const h = Math.round(WORLD.base + n - Math.max(0, d - 0.58) * 30);
        heights[z * size + x] = Math.max(2, Math.min(height - 12, h));
      }
    }
    // The heart of the island: one broad flat shelf for the Mother Tree, the garden and the pond.
    const shelf = { x: cx, z: cz + 6, r: 18.5 };
    for (let z = 0; z < size; z += 1) {
      for (let x = 0; x < size; x += 1) {
        if (dist2(x, z, shelf.x, shelf.z) <= shelf.r) heights[z * size + x] = WORLD.base;
      }
    }
    // The pond bowl, four blocks deep with the water standing a step below the lawn.
    const pond = state.pond;
    for (let z = pond.z - 6; z <= pond.z + 6; z += 1) {
      for (let x = pond.x - 6; x <= pond.x + 6; x += 1) {
        if (!inside(x, z)) continue;
        const d = Math.hypot((x - pond.x) * 0.82, z - pond.z);
        if (d <= 4.9) heights[z * size + x] = WORLD.base - 4;
        else if (d <= 5.8) heights[z * size + x] = WORLD.base - 1;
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
    // The pond holds its water up at the lawn line, so it is a real pool to look at and refill from.
    for (let z = pond.z - 6; z <= pond.z + 6; z += 1) {
      for (let x = pond.x - 6; x <= pond.x + 6; x += 1) {
        if (!inside(x, z)) continue;
        const d = Math.hypot((x - pond.x) * 0.82, z - pond.z);
        if (d > 5.9) continue;
        for (let y = WORLD.base - 4; y <= WORLD.base - 1; y += 1) set(x, y, z, y <= WORLD.base - 2 ? WATER : AIR);
      }
    }
    state.garden = { x: cx, z: cz + 11, y: WORLD.base, plots: [] };
    state.spawn = { x: cx + 0.5, z: cz + 15.5 };
    buildMotherTree(cx, cz);
    buildGarden(cx, cz + 11);
    buildWaterfall();
    decorateGarden(cx, cz + 11);
    scatterWildlife();
    markAll();
  }

  /**
   * The Mother Tree: the biggest thing on the island. A three-wide heartwood trunk climbs fifteen
   * blocks from a ring of roots, four branches step out through it, and five courses of canopy —
   * nine blocks wide at the bottom, three at the top — shade the whole garden. Glowing pods and
   * sunfruit hang under the leaves so it is unmissable from anywhere on the island.
   */
  function buildMotherTree(x, z) {
    const baseY = WORLD.base;
    // Roots: eight arms of heartwood spilling out over the lawn.
    for (let i = 0; i < 8; i += 1) {
      const angle = (i / 8) * Math.PI * 2;
      const dx = Math.cos(angle);
      const dz = Math.sin(angle);
      for (let step = 1; step <= 5; step += 1) {
        const rx = Math.round(x + dx * step);
        const rz = Math.round(z + dz * step);
        const ry = baseY + 1 - Math.floor(step / 3);
        plant(rx, ry, rz, MOTHER_WOOD);
        if (step <= 2) plant(rx, ry + 1, rz, MOTHER_WOOD);
      }
    }
    // Trunk: 3x3 all the way up to the branches, then a 1x1 spine into the crown.
    const trunkTop = baseY + 16;
    for (let y = baseY + 1; y <= trunkTop; y += 1) {
      const spine = y > baseY + 11;
      for (let dz = -1; dz <= 1; dz += 1) {
        for (let dx = -1; dx <= 1; dx += 1) {
          if (spine && (dx !== 0 || dz !== 0)) continue;
          plant(x + dx, y, z + dz, MOTHER_WOOD);
        }
      }
    }
    // Four branches, stepping out and up, each ending in its own clump of leaves.
    const branches = [[1, 0], [-1, 0], [0, 1], [0, -1]];
    branches.forEach(([bx, bz], i) => {
      const y0 = baseY + 8 + i * 2;
      for (let step = 1; step <= 5; step += 1) {
        plant(x + bx * step, y0 + Math.floor(step / 2), z + bz * step, MOTHER_WOOD);
        if (step === 5) {
          for (let a = -1; a <= 1; a += 1) {
            for (let b = -1; b <= 1; b += 1) {
              plant(x + bx * step + a + (bx ? 1 : 0), y0 + 3 + (b === 0 ? 1 : 0), z + bz * step + b + (bz ? 1 : 0), a === 0 && b === 0 ? LEAF : MOTHER_LEAF);
            }
          }
        }
      }
    });
    // The canopy: wide courses that narrow as they climb, ragged at the rim, deep green below.
    const courses = [
      { y: baseY + 10, r: 9, rim: 0.26 },
      { y: baseY + 13, r: 8, rim: 0.22 },
      { y: baseY + 15, r: 6, rim: 0.2 },
      { y: baseY + 17, r: 4, rim: 0.16 },
      { y: baseY + 19, r: 2, rim: 0.1 },
    ];
    for (const course of courses) {
      for (let dz = -course.r; dz <= course.r; dz += 1) {
        for (let dx = -course.r; dx <= course.r; dx += 1) {
          const d = Math.hypot(dx, dz);
          if (d > course.r + 0.2) continue;
          const rim = d > course.r - 1;
          if (rim && random() < course.rim) continue;
          if (dx === 0 && dz === 0 && course.r > 2) continue;
          plant(x + dx, course.y, z + dz, rim || random() < 0.3 ? LEAF_DARK : MOTHER_LEAF);
          if (rim && random() < 0.28) plant(x + dx, course.y - 1, z + dz, LEAF);
        }
      }
    }
    // Fruit and glow: sunfruit in the outer canopy, glow pods hanging beneath it.
    for (let i = 0; i < 12; i += 1) {
      const angle = (i / 12) * Math.PI * 2;
      const r = 5 + (i % 3) * 1.6;
      const fx = Math.round(x + Math.cos(angle) * r);
      const fz = Math.round(z + Math.sin(angle) * r);
      plant(fx, baseY + 12 + (i % 2) * 3, fz, SUNFRUIT);
      if (i % 2 === 0) plant(fx, baseY + 10, fz, GLOW);
    }
    // Crown glow under the canopy so the Mother Tree stays the brightest thing on the island.
    const glowRings = 3;
    for (let r = 1; r <= glowRings; r += 1) {
      const rg = baseY + 9 + r * 2;
      const radius = 7 - r * 0.8;
      for (let dz = -Math.ceil(radius); dz <= Math.ceil(radius); dz += 1) {
        for (let dx = -Math.ceil(radius); dx <= Math.ceil(radius); dx += 1) {
          if (Math.hypot(dx, dz) > radius + 0.2) continue;
          if (Math.hypot(dx, dz) > radius - 0.4 && random() < 0.45) continue;
          if (dx === 0 && dz === 0) continue;
          if (get(x + dx, rg, z + dz) !== AIR) continue;
          plant(x + dx, rg, z + dz, GLOW);
        }
      }
    }
    state.motherTree = { x, z, y: baseY, top: baseY + 21 };
  }

  /** The sixteen soil plots under the Mother Tree, ringed by a stone path and two glow lamps. */
  function buildGarden(gx, gz) {
    const gardenY = WORLD.base;
    for (let dz = -2; dz <= 1; dz += 1) {
      for (let dx = -2; dx <= 1; dx += 1) {
        const x = gx + dx;
        const z = gz + dz;
        set(x, gardenY, z, SOIL);
        set(x, gardenY + 1, z, AIR);
        set(x, gardenY + 2, z, AIR);
        state.garden.plots.push({ x, y: gardenY, z });
      }
    }
    for (let dz = -3; dz <= 2; dz += 1) {
      for (let dx = -3; dx <= 2; dx += 1) {
        if (dx !== -3 && dx !== 2 && dz !== -3 && dz !== 2) continue;
        set(gx + dx, gardenY, gz + dz, STONE);
        set(gx + dx, gardenY + 1, gz + dz, AIR);
      }
    }
    for (const [lx, lz] of [[gx - 4, gz - 4], [gx + 3, gz + 3]]) {
      const top = topAt(lx, lz);
      if (top >= gardenY - 1 && top <= gardenY + 1) {
        set(lx, top + 1, lz, STONE);
        set(lx, top + 2, lz, GLOW);
      }
    }
  }

  /** The waypost, the glow trail and the little blossoms that make the pond easy to find. */
  function decorateGarden(gx, gz) {
    // A garden path of mixed wild blooms so the lawn around the plots reads as planted.
    const spots = [
      [gx - 4, gz + 1, FERN], [gx - 4, gz - 1, GLOWSHROOM], [gx + 3, gz - 2, FERN],
      [gx + 3, gz + 1, FLOWER_PINK], [gx - 1, gz + 3, FLOWER_PALE], [gx + 2, gz + 3, GRASS_TUFT],
      [gx - 1, gz - 4, GLOWSHROOM], [gx + 1, gz - 4, BOULDER], [gx + 4, gz + 4, BOULDER],
      [gx - 4, gz + 4, EMBERBLOOM], [gx + 4, gz - 1, EMBERBLOOM], [gx - 4, gz + 3, GRASS_TUFT],
      [gx - 3, gz + 2, FLOWER_PINK], [gx + 2, gz + 2, GLOWSHROOM], [gx + 1, gz + 2, GRASS_TUFT],
      [gx - 2, gz - 2, EMBERBLOOM], [gx - 3, gz - 2, GRASS_TUFT], [gx + 3, gz - 3, FLOWER_PALE],
    ];
    for (const [x, z, id] of spots) {
      const top = topAt(x, z);
      const ground = get(x, top, z);
      if (ground !== GRASS && ground !== STONE) continue;
      if (get(x, top + 1, z) !== AIR) continue;
      set(x, top + 1, z, id);
    }
    // A few extra blossoms beside the path so the walk to the pond feels alive.
    for (let a = 0; a < 10; a += 1) {
      const angle = (a / 10) * Math.PI * 2 + 0.6;
      const r = 6 + Math.floor(random() * 3);
      const fx = Math.round(gx + Math.cos(angle) * r);
      const fz = Math.round(gz + Math.sin(angle) * r);
      if (!inside(fx, fz)) continue;
      const top = topAt(fx, fz);
      if (get(fx, top, fz) !== GRASS) continue;
      if (get(fx, top + 1, fz) !== AIR) continue;
      const roll = random();
      if (roll < 0.4) set(fx, top + 1, fz, FLOWER_PINK);
      else if (roll < 0.66) set(fx, top + 1, fz, FLOWER_PALE);
      else set(fx, top + 1, fz, GRASS_TUFT);
    }
  }

  /**
   * The pond and its waterfall: a stone shelf east of the pool, a sheet of water pouring off it,
   * a glow-lit alcove behind the sheet, and a waypost and glow trail on the bank pointing the way.
   */
  function buildWaterfall() {
    const pond = state.pond;
    const wx = pond.x + 6;
    const wz = pond.z;
    const baseY = WORLD.base;
    // The shelf: a broad solid stone rise from the lawn, with a textured top so the fall looks carved.
    for (let dz = -4; dz <= 4; dz += 1) {
      for (let dx = 0; dx <= 2; dx += 1) {
        for (let y = baseY; y <= baseY + 5; y += 1) set(wx + dx, y, wz + dz, STONE);
      }
    }
    for (let dz = -3; dz <= 3; dz += 1) for (let dx = 0; dx <= 2; dx += 1) set(wx + dx, baseY + 5, wz + dz, STONE);
    // Moss and glow at the lip, so the top of the fall reads as a place to look.
    for (let dz = -2; dz <= 2; dz += 1) {
      const lx = wx + (dz === 0 ? 2 : 0);
      const lz = wz + dz;
      if (random() < 0.5) set(lx, baseY + 5, lz, MOSS);
    }
    // A hollow behind the falling water, glowing, with sunfruit to reward the walk through it.
    for (let dz = -2; dz <= 2; dz += 1) {
      for (let y = baseY + 1; y <= baseY + 3; y += 1) {
        set(wx + 1, y, wz + dz, AIR);
        set(wx + 2, y, wz + dz, AIR);
      }
    }
    for (let dz = -2; dz <= 2; dz += 1) {
      set(wx + 2, baseY + 1, wz + dz, dz === 0 ? SUNFRUIT : GLOW);
      set(wx + 1, baseY + 3, wz + dz, STONE);
    }
    set(wx + 1, baseY + 2, wz, SUNFRUIT);
    // The sheet of water: a wide curtain pouring from the lip down into the pool.
    for (let dz = -2; dz <= 2; dz += 1) {
      for (let y = pond.y; y <= baseY + 4; y += 1) set(wx, y, wz + dz, WATER);
    }
    // A second, thinner spill from the top of the shelf, so the fall reads at a distance.
    for (let dz = -1; dz <= 1; dz += 1) set(wx + 1, baseY + 5, wz + dz, WATER);
    // Reeds and glow at the pool's east lip, so the pond edge is easy to spot.
    for (let a = 0; a < 16; a += 1) {
      const angle = (a / 16) * Math.PI * 2 + 0.2;
      const r = 6.2;
      const rx = Math.round(pond.x + Math.cos(angle) * r);
      const rz = Math.round(pond.z + Math.sin(angle) * r);
      const ty = topAt(rx, rz);
      if (get(rx, ty, rz) === GRASS && get(rx, ty + 1, rz) === AIR) {
        if (random() < 0.5) set(rx, ty + 1, rz, EMBERBLOOM);
        else set(rx, ty + 1, rz, GRASS_TUFT);
      }
    }
    // A bright glow ribbon on the bank leading east to the fall, with a signpost by the path.
    for (let i = 0; i < 7; i += 1) {
      const gx2 = pond.x - 7 + i;
      const top = topAt(gx2, wz);
      if (get(gx2, top, wz) === GRASS) set(gx2, top + 1, wz, GLOW);
    }
    const postX = pond.x - 9;
    const top = topAt(postX, wz);
    if (get(postX, top, wz) === GRASS) set(postX, top + 1, wz, WAYPOST);
    // A pair of glow lamps framing the waterfall so it reads at a distance.
    for (const [lx, lz] of [[wx, wz - 4], [wx, wz + 4]]) {
      const tl = topAt(lx, lz);
      if (tl >= baseY && tl <= baseY + 3) {
        set(lx, tl + 1, lz, STONE);
        set(lx, tl + 2, lz, GLOW);
      }
    }
    // Reeds, a blossom and glowshrooms around the rim.
    for (let i = 0; i < 14; i += 1) {
      const angle = (i / 14) * Math.PI * 2;
      const rx = Math.round(pond.x + Math.cos(angle) * 6.4);
      const rz = Math.round(pond.z + Math.sin(angle) * 7.2);
      const ty = topAt(rx, rz);
      if (get(rx, ty, rz) !== GRASS) continue;
      set(rx, ty + 1, rz, i % 4 === 0 ? EMBERBLOOM : i % 3 === 0 ? FLOWER_PALE : GRASS_TUFT);
    }
    state.waterfall = { x: wx, z: wz, y: baseY };
  }

  /**
   * An amberwood tree grown from a seed in the world: a trunk five to seven tall, two branches, and
   * five courses of canopy that narrow as they rise, with sunfruit in the crown. With `steps`, a
   * spiral of wood blocks is left on one side so the player can climb it.
   */
  function growTree(x, baseY, z, opts = {}) {
    const roll = opts.random ?? random;
    const trunk = opts.trunk ?? 5 + Math.floor(roll() * 3);
    for (let i = 0; i < trunk; i += 1) plant(x, baseY + i, z, WOOD);
    const crown = baseY + trunk - 1;
    for (const [index, [ax, az]] of [[1, 0], [0, 1]].entries()) {
      const by = crown - 2 - index;
      plant(x + ax, by, z + az, WOOD);
      plant(x + ax * 2, by + 1, z + az * 2, LEAF);
      plant(x + ax * 2, by + 2, z + az * 2, LEAF);
    }
    plant(x, crown + 1, z, WOOD);
    const courses = [
      { y: crown - 1, r: 3, rim: 0.36 },
      { y: crown, r: 3, rim: 0.2 },
      { y: crown + 1, r: 2, rim: 0.26 },
      { y: crown + 2, r: 2, rim: 0.16 },
      { y: crown + 3, r: 1, rim: 0.1 },
    ];
    for (const course of courses) {
      for (let dz = -course.r; dz <= course.r; dz += 1) {
        for (let dx = -course.r; dx <= course.r; dx += 1) {
          if (Math.hypot(dx, dz) > course.r + 0.3) continue;
          const tx = x + dx;
          const tz = z + dz;
          const ty = course.y;
          if (dx === 0 && dz === 0 && ty <= crown + 1) {
            plant(tx, ty, tz, WOOD);
            continue;
          }
          const rim = Math.hypot(dx, dz) > course.r - 1;
          if (rim && roll() < course.rim) continue;
          plant(tx, ty, tz, rim || roll() < 0.28 ? LEAF_DARK : LEAF);
        }
      }
    }
    plant(x + 1, crown + 1, z + 1, SUNFRUIT);
    if (opts.steps) {
      for (let i = 1; i <= 4; i += 1) {
        const sx = x + (i % 2 === 0 ? -1 : 1);
        plant(sx, baseY + i - 1, z, WOOD);
      }
    }
    return crown;
  }

  /** Wild plants across the meadow: ferns, glowshrooms, flowers, tufts, stones and trees. */
  function scatterWildlife() {
    const garden = state.garden;
    const mother = state.motherTree;
    const pond = state.pond;
    const clear = (x, z) =>
      dist2(x, z, mother.x, mother.z) > 11
      && dist2(x, z, garden.x, garden.z) > 7
      && dist2(x, z, pond.x, pond.z) > 7.5;
    const counts = { fern: 0, glow: 0, flower: 0, tuft: 0, pebble: 0 };
    const targets = { fern: 150, glow: 90, flower: 150, tuft: 260, pebble: 90 };
    for (let attempt = 0; attempt < 6000; attempt += 1) {
      if (counts.fern >= targets.fern && counts.glow >= targets.glow && counts.flower >= targets.flower
        && counts.tuft >= targets.tuft && counts.pebble >= targets.pebble) break;
      const x = 3 + Math.floor(random() * (size - 6));
      const z = 3 + Math.floor(random() * (size - 6));
      if (!clear(x, z)) continue;
      const top = topAt(x, z);
      if (get(x, top, z) !== GRASS) continue;
      if (get(x, top + 1, z) !== AIR) continue;
      const roll = random();
      if (roll < 0.24 && counts.fern < targets.fern) {
        set(x, top + 1, z, FERN);
        counts.fern += 1;
      } else if (roll < 0.4 && counts.glow < targets.glow) {
        set(x, top + 1, z, GLOWSHROOM);
        counts.glow += 1;
      } else if (roll < 0.62 && counts.tuft < targets.tuft) {
        set(x, top + 1, z, GRASS_TUFT);
        counts.tuft += 1;
      } else if (roll < 0.84 && counts.flower < targets.flower) {
        set(x, top + 1, z, random() < 0.5 ? FLOWER_PINK : FLOWER_PALE);
        counts.flower += 1;
      } else if (counts.pebble < targets.pebble) {
        set(x, top + 1, z, PEBBLE);
        counts.pebble += 1;
      }
    }
    // Boulder fields, each a little outcrop of grey rock with stones around it.
    const rocks = [];
    for (let cluster = 0; cluster < 22; cluster += 1) {
      const bx = 6 + Math.floor(random() * (size - 12));
      const bz = 6 + Math.floor(random() * (size - 12));
      if (!clear(bx, bz)) continue;
      rocks.push([bx, bz]);
      for (let i = 0; i < 6; i += 1) {
        const x = bx + (Math.floor(random() * 4) - 1);
        const z = bz + (Math.floor(random() * 4) - 1);
        const top = topAt(x, z);
        if (get(x, top, z) === GRASS) set(x, top + 1, z, i === 0 ? BOULDER : PEBBLE);
      }
    }
    // Seed more wildlife near the rocks and hollows, so the meadow is patchy and alive.
    const extra = (target, id, max) => {
      for (let attempt = 0; attempt < 4000; attempt += 1) {
        if (counts[target] >= max) break;
        const x = 3 + Math.floor(random() * (size - 6));
        const z = 3 + Math.floor(random() * (size - 6));
        if (!clear(x, z)) continue;
        const top = topAt(x, z);
        if (get(x, top, z) !== GRASS) continue;
        if (get(x, top + 1, z) !== AIR) continue;
        const nearRock = rocks.some(([rx, rz]) => Math.hypot(x - rx, z - rz) < 9);
        if (!nearRock) continue;
        set(x, top + 1, z, id);
        if (id === BOULDER || id === PEBBLE) counts.pebble += 1;
        else counts[target] += 1;
      }
    };
    extra('flower', FLOWER_PINK, 220);
    extra('tuft', GRASS_TUFT, 320);
    // Amberwood trees, densest away from the lawn, standing in their own little rings of flowers.
    const treeSpots = [
      [cx - 13, cz - 9], [cx + 14, cz - 7], [cx - 16, cz + 6], [cx + 12, cz + 15],
      [cx - 9, cz - 16], [cx + 7, cz - 17], [cx - 18, cz - 3], [cx + 17, cz - 2],
      [cx - 4, cz - 20], [cx + 20, cz + 8], [cx - 20, cz + 13], [cx + 15, cz - 15],
      [cx - 12, cz + 18], [cx + 9, cz + 20], [cx - 17, cz + 17], [cx + 19, cz - 11],
    ];
    for (const [tx, tz] of treeSpots) {
      const top = topAt(tx, tz);
      const ground = get(tx, top, tz);
      if (ground === GRASS || ground === DIRT) growTree(tx, top + 1, tz);
    }
    // A ring of blossoms around each tree so the island reads as planted, not just scattered.
    for (const [tx, tz] of treeSpots) {
      for (let a = 0; a < 8; a += 1) {
        const angle = (a / 8) * Math.PI * 2 + tx * 0.1;
        const r = 3 + Math.floor(random() * 2.4);
        const fx = Math.round(tx + Math.cos(angle) * r);
        const fz = Math.round(tz + Math.sin(angle) * r);
        if (!inside(fx, fz)) continue;
        const top = topAt(fx, fz);
        if (get(fx, top, fz) !== GRASS) continue;
        if (get(fx, top + 1, fz) !== AIR) continue;
        if (random() < 0.5) {
          if (random() < 0.5) set(fx, top + 1, fz, FLOWER_PINK);
          else set(fx, top + 1, fz, FLOWER_PALE);
        } else {
          set(fx, top + 1, fz, GRASS_TUFT);
        }
      }
    }
  }

    /** Take one more ring of the island: the top block of every outer cell turns to blight. */
      function paintRing(radius) {
      const blight = state.blight;
      const outer = radius + 1;
      const inner = radius - 0.2;
      let painted = 0;
      const x0 = Math.max(1, Math.floor(cx - outer - 1));
      const x1 = Math.min(size - 2, Math.ceil(cx + outer + 1));
      const z0 = Math.max(1, Math.floor(cz - outer - 1));
      const z1 = Math.min(size - 2, Math.ceil(cz + outer + 1));
      for (let z = z0; z <= z1; z += 1) {
        for (let x = x0; x <= x1; x += 1) {
          const d = dist2(x, z, cx, cz);
          if (d < inner || d > outer) continue;
          const top = topAt(x, z);
          if (top <= WORLD.sea) continue;
          const id = get(x, top, z);
          const soft = id === GRASS || id === DIRT || id === MOSS || id === FERN || id === GLOWSHROOM
            || id === GRASS_TUFT || id === FLOWER_PINK || id === FLOWER_PALE || id === PEBBLE;
          if (!soft) continue;
          set(x, top, z, BLIGHT);
          if (random() < 0.09 && top > WORLD.sea + 1) {
            const col = random() < 0.5 ? BLIGHT_TENDRIL : BLIGHT_VEIN;
            for (let dy = 0; dy < 2; dy += 1) {
              if (get(x, top + 1 + dy, z) === AIR) plant(x, top + 1 + dy, z, col);
            }
          }
          if (random() < 0.11 && top > WORLD.sea + 2) {
            const vein = random() < 0.5 ? BLIGHT_VEIN : BLIGHT_CROWN;
            for (let dy = 0; dy < 2; dy += 1) {
              if (get(x, top + 1 + dy, z) === AIR) plant(x, top + 1 + dy, z, vein);
            }
          }
          if (top > WORLD.sea + 1 && random() < 0.17) {
            const fx = x + (random() < 0.5 ? -1 : 1);
            const fz = z + (random() < 0.5 ? -1 : 1);
            if (inside(fx, fz) && get(fx, top, fz) === GRASS) plant(fx, top, fz, BLIGHT_VEIN);
          }
          painted += 1;
        }
      }
      if (painted) {
        blight.glowRings = Math.min(1, blight.glowRings + 0.09);
      }
      return painted;
    }

  /** Advance the blight inward; called once per fixed step. Returns true when a ring is taken. */
  function pushBlight(dt) {
    const blight = state.blight;
    if (blight.radius <= blight.floor) return false;
    blight.clock += dt;
    let took = false;
    while (blight.clock >= blight.step && blight.radius > blight.floor) {
      blight.clock -= blight.step;
      blight.radius -= 1;
                        const painted = paintRing(blight.radius);
      if (painted) took = true;
      blight.glowRings = Math.min(1, blight.glowRings + 0.09);
    }
    return took;
  }


  /** How much of the island the blight has taken, 0 at the opening, 1 when it reaches the garden. */
  function blightPercent() {
    const blight = state.blight;
    return Math.max(0, Math.min(1, 1 - (blight.radius - blight.floor) / (blight.start - blight.floor)));
  }

  /** Whether blight has crept within `r` blocks of a cell: the test that wilts a plant. */
  function blightNear(x, y, z, r = 0) {
    return dist2(x, z, cx, cz) - r < state.blight.radius;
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
        for (let cxx = x0; cxx <= x1; cxx += 1) {
          if (get(cxx, cy, cz) === WATER) return true;
        }
      }
    }
    return false;
  }

  /** Whether the island is under the rain the garden asks for; the game sets it as it starts and stops. */
  function rainActive() {
    return state.rain.active;
  }

  function setRain(on) {
    state.rain.active = Boolean(on);
  }

  function clearBlight() {
    for (let z = 0; z < WORLD.size; z += 1) {
      for (let x = 0; x < WORLD.size; x += 1) {
        const top = topAt(x, z);
        if (top <= WORLD.sea) continue;
        const id = get(x, top, z);
        if (id === BLIGHT || id === BLIGHT_VEIN || id === BLIGHT_CROWN) set(x, top, z, GRASS);
        if (top + 1 < WORLD.height) {
          const y1 = top + 1;
          const id1 = get(x, y1, z);
          if (id1 === BLIGHT || id1 === BLIGHT_VEIN || id1 === BLIGHT_CROWN) set(x, y1, z, AIR);
          if (top + 2 < WORLD.height) {
            const y2 = top + 2;
            const id2 = get(x, y2, z);
            if (id2 === BLIGHT || id2 === BLIGHT_CROWN) set(x, y2, z, AIR);
          }
        }
      }
    }
    state.blight.radius = state.blight.start;
    state.blight.clock = 0;
    state.blight.pulses = 0;
    state.blight.glowRings = 0;
  }
  function isBreakable(id) {
    return id === BLIGHT || id === BLIGHT_VEIN || id === BLIGHT_CROWN;
  }

  generate();
  return {
    state, size, height, get, set, solid, opaque, dig, place, topAt, waterNear, inside, mark, markAll,
    generate, growTree, pushBlight, blightPercent, blightNear, clearBlight, rainActive, setRain,
  };
}
