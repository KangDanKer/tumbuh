// Aiming: a grid walk (Amanatides and Woo) from the eye through the block cells, stopping at the
// first block a player can see, plus a ray against a box, so planted plants can be aimed at even
// though they live in an air cell above their soil.

import { AIR, WATER } from './config.js';

export function raycastWorld(world, origin, direction, maxDistance) {
  let x = Math.floor(origin[0]);
  let y = Math.floor(origin[1]);
  let z = Math.floor(origin[2]);
  const stepX = Math.sign(direction[0]) || 1;
  const stepY = Math.sign(direction[1]) || 1;
  const stepZ = Math.sign(direction[2]) || 1;
  const inv = (v) => (Math.abs(v) < 1e-9 ? Infinity : 1 / Math.abs(v));
  const tDeltaX = inv(direction[0]);
  const tDeltaY = inv(direction[1]);
  const tDeltaZ = inv(direction[2]);
  const dist = (cell, start, step) => (step > 0 ? cell + 1 - start : start - cell);
  let tMaxX = dist(x, origin[0], stepX) * tDeltaX;
  let tMaxY = dist(y, origin[1], stepY) * tDeltaY;
  let tMaxZ = dist(z, origin[2], stepZ) * tDeltaZ;
  let normal = [0, 0, 0];
  for (let guard = 0; guard < 256; guard += 1) {
    if (y < 0 || y >= world.height || x < 0 || z < 0 || x >= world.size || z >= world.size) return null;
    const id = world.get(x, y, z);
    if (id !== AIR && id !== WATER) return { x, y, z, id, normal };
    if (tMaxX < tMaxY && tMaxX < tMaxZ) {
      if (tMaxX > maxDistance) break;
      x += stepX;
      tMaxX += tDeltaX;
      normal = [-stepX, 0, 0];
    } else if (tMaxY < tMaxZ) {
      if (tMaxY > maxDistance) break;
      y += stepY;
      tMaxY += tDeltaY;
      normal = [0, -stepY, 0];
    } else {
      if (tMaxZ > maxDistance) break;
      z += stepZ;
      tMaxZ += tDeltaZ;
      normal = [0, 0, -stepZ];
    }
  }
  return null;
}

/** The distance along a ray to a box, or Infinity when it misses. */
export function rayBox(origin, direction, min, max, maxDistance) {
  let near = 0;
  let far = maxDistance;
  for (let axis = 0; axis < 3; axis += 1) {
    if (Math.abs(direction[axis]) < 1e-9) {
      if (origin[axis] < min[axis] || origin[axis] > max[axis]) return Infinity;
      continue;
    }
    const a = (min[axis] - origin[axis]) / direction[axis];
    const b = (max[axis] - origin[axis]) / direction[axis];
    near = Math.max(near, Math.min(a, b));
    far = Math.min(far, Math.max(a, b));
    if (near > far) return Infinity;
  }
  return near;
}
