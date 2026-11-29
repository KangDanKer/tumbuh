// Turning block cells and voxel models into triangles. Each 16x16 chunk gets three vertex lists: the
// opaque cubes, the water (drawn translucent and last) and the wild plants. Only faces that touch
// see-through cells are emitted, and every corner is darkened by the solid cells beside it, which
// gives the voxel edges their soft ambient shading without a texture. A plant model is a stack of
// boxes inside one cell; its own hidden faces are dropped too, so a fern's fronds cost only what
// shows.
import { BLIGHT, BLOCKS, GLOW, SUNFRUIT, WATER } from './config.js';
import { CHUNK } from './world.js';
import { growthModel } from './models.js';

const FACES = [
  { n: [1, 0, 0], o: [1, 0, 0], u: [0, 1, 0], v: [0, 0, 1], shade: 0.84, side: 'side' },
  { n: [-1, 0, 0], o: [0, 0, 1], u: [0, 1, 0], v: [0, 0, -1], shade: 0.74, side: 'side' },
  { n: [0, 1, 0], o: [0, 1, 0], u: [0, 0, 1], v: [1, 0, 0], shade: 1, side: 'top' },
  { n: [0, -1, 0], o: [0, 0, 0], u: [1, 0, 0], v: [0, 0, 1], shade: 0.52, side: 'bottom' },
  { n: [0, 0, 1], o: [1, 0, 1], u: [0, 1, 0], v: [-1, 0, 0], shade: 0.9, side: 'side' },
  { n: [0, 0, -1], o: [0, 0, 0], u: [0, 1, 0], v: [1, 0, 0], shade: 0.7, side: 'side' },
];

const AO = [1, 0.83, 0.69, 0.56];
const EPS = 1e-6;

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
  const emissive = def === BLOCKS[GLOW] ? 1.2 : def === BLOCKS[SUNFRUIT] ? 1.16 : def === BLOCKS[BLIGHT] ? 0.92 : 1;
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

// ---- voxel models ----------------------------------------------------------------------------

/** Whether another box of the same model lies flat against this face and covers it whole. */
function faceHidden(boxes, b, axis, dir) {
  for (const other of boxes) {
    if (other === b) continue;
    if (axis === 0) {
      if (dir > 0 ? Math.abs(other.x0 - b.x1) > EPS : Math.abs(other.x1 - b.x0) > EPS) continue;
      if (other.y0 <= b.y0 + EPS && other.y1 >= b.y1 - EPS && other.z0 <= b.z0 + EPS && other.z1 >= b.z1 - EPS) return true;
    } else if (axis === 1) {
      if (dir > 0 ? Math.abs(other.y0 - b.y1) > EPS : Math.abs(other.y1 - b.y0) > EPS) continue;
      if (other.x0 <= b.x0 + EPS && other.x1 >= b.x1 - EPS && other.z0 <= b.z0 + EPS && other.z1 >= b.z1 - EPS) return true;
    } else {
      if (dir > 0 ? Math.abs(other.z0 - b.z1) > EPS : Math.abs(other.z1 - b.z0) > EPS) continue;
      if (other.x0 <= b.x0 + EPS && other.x1 >= b.x1 - EPS && other.y0 <= b.y0 + EPS && other.y1 >= b.y1 - EPS) return true;
    }
  }
  return false;
}

/** Add every visible face of one model box, moved by the model's sway. */
function emitBox(array, origin, b, boxes, swayX, swayZ) {
  const size = [b.x1 - b.x0, b.y1 - b.y0, b.z1 - b.z0];
  const lean = (b.y0 + b.y1) * 0.5;
  const ox = origin[0] + b.x0 + swayX * lean;
  const oy = origin[1] + b.y0;
  const oz = origin[2] + b.z0 + swayZ * lean;
  const glow = b.glow ?? 1;
  FACES.forEach((face, index) => {
    const axis = index === 0 || index === 1 ? 0 : index === 2 || index === 3 ? 1 : 2;
    const dir = face.n[axis];
    if (faceHidden(boxes, b, axis, dir)) return;
    const corners = [[0, 0], [1, 0], [1, 1], [0, 1]];
    const points = corners.map(([cu, cv]) => [
      ox + (face.o[0] + face.u[0] * cu + face.v[0] * cv) * size[0],
      oy + (face.o[1] + face.u[1] * cu + face.v[1] * cv) * size[1],
      oz + (face.o[2] + face.u[2] * cu + face.v[2] * cv) * size[2],
    ]);
    for (const point of [points[0], points[1], points[2], points[0], points[2], points[3]]) {
      pushVertex(array, point[0], point[1], point[2], b.c, face.shade * glow);
    }
  });
}

/** A whole model of boxes, in cell units, standing at a cell corner. */
export function emitModel(array, x, y, z, boxes, swayX = 0, swayZ = 0) {
  const origin = [x, y, z];
  for (const b of boxes) emitBox(array, origin, b, boxes, swayX, swayZ);
}

/**
 * One planted plant, swaying a little. Each stage is its own stack of solid blocks, and a mature
 * tree stands three cells tall, so its canopy rises well above the soil plot it grew from.
 */
export function emitPlantModel(array, plot, plant, spec, time, rgb) {
  const palette = {
    leaf: rgb(spec.color),
    bloom: rgb(spec.bloom ?? spec.color),
    bark: rgb(spec.bark ?? spec.color),
    tree: Boolean(spec.tree),
  };
  const boxes = growthModel(plant.stage, palette);
  const amp = plant.stage === 2 ? 0.05 : plant.stage === 1 ? 0.035 : 0.018;
  const sway = Math.sin(time * 1.6 + plot.x * 1.7 + plot.z * 0.9) * amp;
  emitModel(array, plot.x, plot.y + 1.01, plot.z, boxes, sway, sway * 0.6);
}

export function buildChunk(world, cx, cz) {
  const solid = [];
  const water = [];
  const plants = [];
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
        } else if (def.shape === 'model') {
          emitModel(plants, x, y, z, def.voxels);
        }
      }
    }
  }
  return {
    solid: new Float32Array(solid),
    water: new Float32Array(water),
    plants: new Float32Array(plants),
  };
}
