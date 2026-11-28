// Turning block cells into triangles. Each 16x16 chunk gets three vertex lists: the opaque cubes,
// the water (drawn translucent and last) and the wild cross-shaped plants. Only faces that touch
// see-through cells are emitted, and every corner is darkened by the solid cells beside it, which
// gives the voxel edges their soft ambient shading without a texture.
import { BLOCKS, GLOW, WATER } from './config.js';
import { CHUNK } from './world.js';

const FACES = [
  { n: [1, 0, 0], o: [1, 0, 0], u: [0, 1, 0], v: [0, 0, 1], shade: 0.84, side: 'side' },
  { n: [-1, 0, 0], o: [0, 0, 1], u: [0, 1, 0], v: [0, 0, -1], shade: 0.74, side: 'side' },
  { n: [0, 1, 0], o: [0, 1, 0], u: [0, 0, 1], v: [1, 0, 0], shade: 1, side: 'top' },
  { n: [0, -1, 0], o: [0, 0, 0], u: [1, 0, 0], v: [0, 0, 1], shade: 0.52, side: 'bottom' },
  { n: [0, 0, 1], o: [1, 0, 1], u: [0, 1, 0], v: [-1, 0, 0], shade: 0.9, side: 'side' },
  { n: [0, 0, -1], o: [0, 0, 0], u: [0, 1, 0], v: [1, 0, 0], shade: 0.7, side: 'side' },
];

const AO = [1, 0.83, 0.69, 0.56];

function hash(x, y, z) {
  let h = (x * 374761393 + y * 668265263 + z * 2147483647) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function pushVertex(array, x, y, z, color, light) {
  array.push(x, y, z, color[0], color[1], color[2], light);
}

/** The corner shade from the three cells around a face corner that can block its light. */
function cornerAO(world, bx, by, bz, face, su, sv) {
  const n = face.n;
  const u = face.u;
  const v = face.v;
  const ax = bx + n[0];
  const ay = by + n[1];
  const az = bz + n[2];
  const s1 = world.opaque(ax + u[0] * su, ay + u[1] * su, az + u[2] * su) ? 1 : 0;
  const s2 = world.opaque(ax + v[0] * sv, ay + v[1] * sv, az + v[2] * sv) ? 1 : 0;
  const c = world.opaque(ax + u[0] * su + v[0] * sv, ay + u[1] * su + v[1] * sv, az + u[2] * su + v[2] * sv) ? 1 : 0;
  return AO[s1 && s2 ? 3 : s1 + s2 + c];
}

function emitFace(array, world, x, y, z, def, face, scaleY = 1) {
  const color = def[face.side];
  const tint = 0.965 + hash(x, y, z) * 0.055;
  const emissive = def === BLOCKS[GLOW] ? 1.2 : 1;
  const lightBase = face.shade * tint * emissive;
  const corners = [
    [0, 0, -1, -1],
    [1, 0, 1, -1],
    [1, 1, 1, 1],
    [0, 1, -1, 1],
  ];
  const points = corners.map(([cu, cv]) => {
    const px = x + face.o[0] + face.u[0] * cu + face.v[0] * cv;
    const py = y + face.o[1] + face.u[1] * cu * scaleY + face.v[1] * cv * scaleY;
    const pz = z + face.o[2] + face.u[2] * cu + face.v[2] * cv;
    return [px, py, pz];
  });
  const order = [0, 1, 2, 0, 2, 3];
  for (const index of order) {
    const [px, py, pz] = points[index];
    const [, , su, sv] = corners[index];
    pushVertex(array, px, py, pz, color, lightBase * cornerAO(world, x, y, z, face, su, sv));
  }
}

function emitCross(array, x, y, z, def, sway = 0) {
  const h = def.plantHeight ?? 0.8;
  const inset = 0.18;
  const ax = x + inset;
  const az = z + inset;
  const bx = x + 1 - inset;
  const bz = z + 1 - inset;
  const color = def.top;
  const add = (px, py, pz, shade) => pushVertex(array, px, py, pz, color, shade);
  const top = y + h;
  // Two diagonal quads crossing at the cell's middle, each shaded darker at its foot.
  add(ax, y, az, 0.72); add(ax, top, az + sway, 1.05); add(bx, top, bz + sway, 1.05);
  add(ax, y, az, 0.72); add(bx, top, bz + sway, 1.05); add(bx, y, bz, 0.72);
  add(ax, y, bz, 0.72); add(ax, top, bz + sway, 1.05); add(bx, top, az + sway, 1.05);
  add(ax, y, bz, 0.72); add(bx, top, az + sway, 1.05); add(bx, y, az, 0.72);
}

export function buildChunk(world, cx, cz) {
  const solid = [];
  const water = [];
  const cross = [];
  const x0 = cx * CHUNK;
  const z0 = cz * CHUNK;
  for (let z = z0; z < z0 + CHUNK; z += 1) {
    for (let x = x0; x < x0 + CHUNK; x += 1) {
      for (let y = 0; y < world.height; y += 1) {
        const id = world.get(x, y, z);
        if (!id) continue;
        const def = BLOCKS[id];
        if (def.shape === 'cube') {
          for (const face of FACES) {
            if (!world.opaque(x + face.n[0], y + face.n[1], z + face.n[2])) emitFace(solid, world, x, y, z, def, face);
          }
        } else if (def.shape === 'water') {
          if (world.get(x, y + 1, z) !== WATER && !world.opaque(x, y + 1, z)) {
            emitFace(water, world, x, y, z, def, FACES[2], 0.88);
          }
          for (const faceIndex of [0, 1, 4, 5]) {
            if (world.get(x + FACES[faceIndex].n[0], y, z + FACES[faceIndex].n[2]) === 0) {
              emitFace(water, world, x, y, z, def, FACES[faceIndex], 0.88);
            }
          }
        } else if (def.shape === 'cross') {
          emitCross(cross, x, y, z, def);
        }
      }
    }
  }
  return {
    solid: new Float32Array(solid),
    water: new Float32Array(water),
    cross: new Float32Array(cross),
  };
}

/** One plant's crossed quads, taller and leaner with each stage, swaying a little at the top. */
export function emitPlant(array, plot, plant, spec, time, rgb) {
  const base = plot.y + 1.01;
  const stage = plant.stage;
  const height = stage === 0 ? 0.3 : stage === 1 ? 0.78 : spec.height;
  const width = stage === 0 ? 0.14 : stage === 1 ? 0.2 : 0.28;
  const bottom = stage === 0 ? '#8fd48a' : stage === 1 ? spec.color : spec.color;
  const topColor = stage === 0 ? '#b7f0a8' : stage === 1 ? spec.color : spec.color;
  const [br, bg, bb] = rgb(bottom);
  const [tr, tg, tb] = rgb(topColor);
  const sway = stage === 0 ? 0.01 : 0.04;
  const lean = Math.sin(time * 1.6 + plot.x * 1.7 + plot.z * 0.9) * sway;
  const cx = plot.x + 0.5;
  const cz = plot.z + 0.5;
  const glow = plant.mature ? (spec.color === '#8fe6cf' ? 1.35 : 1.06) : 1;
  const quad = (x1, z1, x2, z2) => {
    const tip = base + height;
    array.push(x1, base, z1, br, bg, bb, 0.7);
    array.push(x1, tip, z1 + lean, tr, tg, tb, glow);
    array.push(x2, tip, z2 + lean, tr, tg, tb, glow);
    array.push(x1, base, z1, br, bg, bb, 0.7);
    array.push(x2, tip, z2 + lean, tr, tg, tb, glow);
    array.push(x2, base, z2, br, bg, bb, 0.7);
  };
  quad(cx - width, cz - width, cx + width, cz + width);
  quad(cx - width, cz + width, cx + width, cz - width);
  if (plant.mature) {
    // A little crown: three bright seed heads above the leaves, and a stem under them.
    for (let i = 0; i < 3; i += 1) {
      const angle = (i / 3) * Math.PI * 2 + plot.x;
      const hx = cx + Math.cos(angle) * width * 0.7;
      const hz = cz + Math.sin(angle) * width * 0.7;
      const hy = base + height * (0.72 + i * 0.08);
      const s = 0.09;
      array.push(hx - s, hy, hz, tr, tg, tb, glow * 1.15);
      array.push(hx, hy + s * 1.8, hz, 1, 1, 1, glow * 1.2);
      array.push(hx + s, hy, hz, tr, tg, tb, glow * 1.15);
    }
  }
}
