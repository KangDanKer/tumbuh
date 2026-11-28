// The gardener's body: a box with feet, a width and a head that walks the island, jumps, swims in
// the pond, is stopped by solid cells and is kept inside the island's edge. Movement is chosen from
// the camera's yaw, so W always goes where the player is looking.
import { PLAYER, WATER } from './config.js';

export function createPlayer(world) {
  const body = { x: 0, y: 0, z: 0, vx: 0, vz: 0, vy: 0, onGround: false, inWater: false };

  function spawn(x, z) {
    body.x = x;
    body.z = z;
    body.y = world.topAt(Math.floor(x), Math.floor(z)) + 1.01;
    body.vx = 0;
    body.vz = 0;
    body.vy = 0;
    body.onGround = true;
  }

  function blocked(x, y, z) {
    const hw = PLAYER.width / 2;
    const x0 = Math.floor(x - hw);
    const x1 = Math.floor(x + hw - 1e-4);
    const z0 = Math.floor(z - hw);
    const z1 = Math.floor(z + hw - 1e-4);
    const y0 = Math.floor(y);
    const y1 = Math.floor(y + PLAYER.height - 1e-4);
    for (let cy = y0; cy <= y1; cy += 1) {
      for (let cz = z0; cz <= z1; cz += 1) {
        for (let cx = x0; cx <= x1; cx += 1) if (world.solid(cx, cy, cz)) return true;
      }
    }
    return false;
  }

  /** One fixed step: `forward` and `strafe` are -1..1, `yaw` is the camera's heading. */
  function update(dt, controls) {
    const { yaw } = controls;
    const forward = controls.forward ?? 0;
    const strafe = controls.strafe ?? 0;
    const fx = Math.sin(yaw);
    const fz = -Math.cos(yaw);
    const rx = Math.cos(yaw);
    const rz = Math.sin(yaw);
    let wishX = fx * forward + rx * strafe;
    let wishZ = fz * forward + rz * strafe;
    const len = Math.hypot(wishX, wishZ);
    if (len > 0.001) {
      wishX /= len;
      wishZ /= len;
    }
    const feet = Math.floor(body.y + 0.15);
    body.inWater = world.get(Math.floor(body.x), feet, Math.floor(body.z)) === WATER || world.get(Math.floor(body.x), feet + 1, Math.floor(body.z)) === WATER;
    const speed = (controls.sprint ? PLAYER.sprint : PLAYER.speed) * (body.inWater ? 0.55 : 1);
    const blend = Math.min(1, dt * 14);
    body.vx += (wishX * speed - body.vx) * blend;
    body.vz += (wishZ * speed - body.vz) * blend;

    if (body.inWater) {
      body.vy -= PLAYER.gravity * 0.22 * dt;
      body.vy = Math.max(body.vy, -2.6);
      if (controls.jump) body.vy = Math.min(body.vy + 26 * dt, 3.8);
    } else {
      if (controls.jump && body.onGround) body.vy = PLAYER.jump;
      body.vy = Math.max(body.vy - PLAYER.gravity * dt, -34);
    }

    const dx = body.vx * dt;
    const dy = body.vy * dt;
    const dz = body.vz * dt;
    const steps = Math.max(1, Math.ceil(Math.max(Math.abs(dx), Math.abs(dy), Math.abs(dz)) / 0.2));
    const sx = dx / steps;
    const sy = dy / steps;
    const sz = dz / steps;
    for (let step = 0; step < steps; step += 1) {
      if (!blocked(body.x + sx, body.y, body.z)) body.x += sx;
      else body.vx = 0;
      if (!blocked(body.x, body.y, body.z + sz)) body.z += sz;
      else body.vz = 0;
      const nextY = body.y + sy;
      body.onGround = false;
      if (!blocked(body.x, nextY, body.z)) {
        body.y = nextY;
      } else {
        if (sy < 0) {
          body.y = Math.floor(nextY) + 1;
          body.onGround = true;
        } else if (sy > 0) {
          body.y = Math.floor(nextY + PLAYER.height) - PLAYER.height - 0.01;
        }
        body.vy = 0;
      }
    }
    const half = PLAYER.width / 2;
    const limit = world.size - half - 0.01;
    body.x = Math.max(half, Math.min(limit, body.x));
    body.z = Math.max(half, Math.min(limit, body.z));
    if (body.y < 1) {
      body.y = 1;
      body.vy = 0;
      body.onGround = true;
    }
  }

  const eye = () => [body.x, body.y + PLAYER.eye, body.z];

  function reaches(x, y, z) {
    const [ex, ey, ez] = eye();
    return Math.hypot(x + 0.5 - ex, y + 0.5 - ey, z + 0.5 - ez) <= PLAYER.reach;
  }

  /** Whether a cell overlaps the body (so a block cannot be placed inside the player). */
  function overlaps(x, y, z) {
    const half = PLAYER.width / 2;
    return x + 1 > body.x - half && x < body.x + half && z + 1 > body.z - half && z < body.z + half && y + 1 > body.y && y < body.y + PLAYER.height;
  }

  function teleport(x, y, z) {
    body.x = x;
    body.y = y;
    body.z = z;
    body.vx = 0;
    body.vy = 0;
    body.vz = 0;
  }

  return { body, spawn, update, eye, reaches, overlaps, teleport };
}
