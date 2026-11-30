// The picture: a WebGL canvas that draws the island chunk by chunk in flat, lit colours, with a low
// sun, distance fog the colour of the sky, translucent pond water, the wild plants and the swaying
// planted plants as voxel models, the block or seed in the gardener's hand, and a bright outline on
// whatever the crosshair is aimed at. The DOM HUD sits above it; this file only paints the world.
import { BLOCKS, FERN, FOG, GLOW, GLOWSHROOM, FOV, ITEMS, SEEDS, SKY, WATER, WORLD } from './config.js';
import { MODE_PLAY } from './game.js';
import { buildChunk, emitPlantModel } from './mesh.js';
import { createGL, createProgram, resizeCanvas, upload } from './gl.js';
import { cameraForward, lookAt, multiply, perspective } from './math.js';

const VERTEX = `
attribute vec3 aPosition;
attribute vec3 aColor;
attribute float aLight;
uniform mat4 uViewProjection;
uniform vec3 uEye;
uniform float uFogMix;
uniform float uFogStart;
uniform float uFogRange;
varying vec3 vColor;
varying vec3 vWorld;
void main() {
  gl_Position = uViewProjection * vec4(aPosition, 1.0);
  vColor = aColor * aLight;
  vWorld = aPosition;
}`;

const FRAGMENT = `
precision mediump float;
uniform vec3 uFogColor;
uniform float uAlpha;
uniform vec3 uEye;
uniform float uFogMix;
uniform float uFogStart;
uniform float uFogRange;
varying vec3 vColor;
varying vec3 vWorld;
void main() {
  // Haze per fragment, not per vertex: the sea is a few vast triangles whose far corners would
  // otherwise wash the whole sheet, seam and all, in the far colour.
  float dist = length(vWorld - uEye);
  float fog = clamp((dist - uFogStart) / uFogRange, 0.0, 1.0) * uFogMix;
  gl_FragColor = vec4(mix(vColor, uFogColor, fog), uAlpha);
}`;

function rgb(hex) {
  const n = Number.parseInt(hex.slice(1), 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

const SUN_COLOR = [1, 0.95, 0.76];
const SKIN = rgb('#c69a70');
const STEM = rgb('#a9d98a');
/** How bright each face of a first-person box is, so it reads as a lit solid. */
const FACE_LIGHT = { top: 1.12, front: 1.0, side: 0.84, back: 0.72, bottom: 0.6 };
const HIGHLIGHT = [1, 0.98, 0.78];
/**
 * The open sea under and beyond the world's square of water blocks, so a high view has no hard edge
 * to the sky. It lies a hair below the top of the water blocks and wears their colour, so the world's
 * translucent water blends over it into one unbroken sheet instead of a brighter panel beside it.
 */
const SEA = (() => {
  const colour = BLOCKS[WATER].top;
  const y = WORLD.sea + 0.94;
  const far = 240;
  const data = [];
  for (const [x, z] of [[-far, -far], [-far, far], [far, far], [-far, -far], [far, far], [far, -far]]) {
    data.push(x, y, z, ...colour, 1);
  }
  return new Float32Array(data);
})();
const SUN_DIR = (() => {
  const v = [-0.55, 0.62, -0.56];
  const l = Math.hypot(...v);
  return v.map((n) => n / l);
})();

export function createRenderer(canvas) {
  const gl = createGL(canvas);
  gl.POINTER_LOCK = gl.getParameter(gl.POINTER_LOCK); // current pointer-lock state, refreshed by the loop
  const program = createProgram(gl, VERTEX, FRAGMENT);
  const loc = {
    position: gl.getAttribLocation(program, 'aPosition'),
    color: gl.getAttribLocation(program, 'aColor'),
    light: gl.getAttribLocation(program, 'aLight'),
    viewProjection: gl.getUniformLocation(program, 'uViewProjection'),
    eye: gl.getUniformLocation(program, 'uEye'),
    fogMix: gl.getUniformLocation(program, 'uFogMix'),
    fogStart: gl.getUniformLocation(program, 'uFogStart'),
    fogRange: gl.getUniformLocation(program, 'uFogRange'),
    fogColor: gl.getUniformLocation(program, 'uFogColor'),
    alpha: gl.getUniformLocation(program, 'uAlpha'),
  };
  const projection = new Float32Array(16);
  const view = new Float32Array(16);
  const viewProjection = new Float32Array(16);
  const chunks = new Map();
  const plantBuffer = gl.createBuffer();
  const seaBuffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, seaBuffer);
  gl.bufferData(gl.ARRAY_BUFFER, SEA, gl.STATIC_DRAW);
  let plantCount = 0;

  function uploadPart(entry, name, data) {
    if (!entry[name]) entry[name] = { buffer: null, count: 0 };
    const part = entry[name];
    if (data.length === 0) {
      part.count = 0;
      return;
    }
    if (!part.buffer) part.buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, part.buffer);
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
    part.count = data.length / 7;
  }

  function rebuildChunk(world, key) {
    const [cx, cz] = key.split(',').map(Number);
    const data = buildChunk(world, cx, cz);
    let entry = chunks.get(key);
    if (!entry) {
      entry = {};
      chunks.set(key, entry);
    }
    uploadPart(entry, 'solid', data.solid);
    uploadPart(entry, 'water', data.water);
    uploadPart(entry, 'plants', data.plants);
  }

  function bindAttributes() {
    const stride = 7 * 4;
    gl.enableVertexAttribArray(loc.position);
    gl.vertexAttribPointer(loc.position, 3, gl.FLOAT, false, stride, 0);
    gl.enableVertexAttribArray(loc.color);
    gl.vertexAttribPointer(loc.color, 3, gl.FLOAT, false, stride, 12);
    gl.enableVertexAttribArray(loc.light);
    gl.vertexAttribPointer(loc.light, 1, gl.FLOAT, false, stride, 24);
  }

  function drawPart(buffer, count, mode) {
    if (!count) return;
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    bindAttributes();
    gl.drawArrays(mode, 0, count);
  }

  function drawChunkPart(entry, name, mode) {
    const part = entry[name];
    if (part && part.count) drawPart(part.buffer, part.count, mode);
  }

  function drawSun(eye, forward) {
    let rx = forward[2];
    let ry = 0;
    let rz = -forward[0];
    const rl = Math.hypot(rx, ry, rz) || 1;
    rx /= rl;
    rz /= rl;
    const ux = -forward[2] * 0 + 0;
    const uy = forward[0] * rx * 0 + 1;
    const uz = 0;
    const cx = eye[0] + SUN_DIR[0] * 90;
    const cy = eye[1] + SUN_DIR[1] * 90;
    const cz = eye[2] + SUN_DIR[2] * 90;
    const size = 7;
    const points = [
      [cx - rx * size - ux * size, cy - uy * size, cz - rz * size - uz * size],
      [cx + rx * size - ux * size, cy - uy * size, cz + rz * size - uz * size],
      [cx + rx * size + ux * size, cy + uy * size, cz + rz * size + uz * size],
      [cx - rx * size + ux * size, cy + uy * size, cz - rz * size + uz * size],
    ];
    const data = [];
    for (const index of [0, 1, 2, 0, 2, 3]) {
      const p = points[index];
      data.push(p[0], p[1], p[2], ...SUN_COLOR, 1.12);
    }
    gl.uniform1f(loc.alpha, 1);
    gl.uniform1f(loc.fogMix, 0.06);
    gl.uniform3fv(loc.fogColor, FOG);
    const buffer = upload(gl, new Float32Array(data), gl.DYNAMIC_DRAW);
    gl.depthMask(false);
    drawPart(buffer, data.length / 7, gl.TRIANGLES);
    gl.deleteBuffer(buffer);
    gl.depthMask(true);
    gl.uniform1f(loc.fogMix, 1);
  }

  function drawPlants(game, time) {
    const data = [];
    for (const plot of game.growth.plots.values()) {
      if (!plot.plant) continue;
      emitPlantModel(data, plot, plot.plant, SEEDS[plot.plant.seed], time, rgb);
    }
    plantCount = data.length / 7;
    if (plantCount) {
      gl.bindBuffer(gl.ARRAY_BUFFER, plantBuffer);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data), gl.DYNAMIC_DRAW);
    }
    gl.disable(gl.CULL_FACE);
    drawPart(plantBuffer, plantCount, gl.TRIANGLES);
    gl.enable(gl.CULL_FACE);
  }

  /**
   * Every live particle as a small square facing the eye: the sparks from planting, watering,
   * growth, harvest and the blight. They are drawn after the world and fade as they die.
   */
  function drawParticles(particles, forward) {
    const list = particles?.list;
    if (!list || !list.length) return;
    // The camera's right and up, so each square faces the eye however the player turns.
    const right = [-forward[2], 0, forward[0]];
    const rl = Math.hypot(right[0], right[2]) || 1;
    right[0] /= rl;
    right[2] /= rl;
    const up = [
      right[1] * forward[2] - right[2] * forward[1],
      right[2] * forward[0] - right[0] * forward[2],
      right[0] * forward[1] - right[1] * forward[0],
    ];
    const ul = Math.hypot(up[0], up[1], up[2]) || 1;
    const data = [];
    for (const p of list) {
      const s = p.size * (0.4 + 0.6 * (p.life / p.max));
      const shade = 0.85 + 0.35 * (p.life / p.max);
      const corners = [
        [-s, -s], [s, -s], [s, s], [-s, s],
      ];
      const points = corners.map(([a, b]) => [
        p.x + right[0] * a + (up[0] / ul) * b,
        p.y + (up[1] / ul) * b,
        p.z + right[2] * a + (up[2] / ul) * b,
      ]);
      for (const index of [0, 1, 2, 0, 2, 3]) {
        const q = points[index];
        data.push(q[0], q[1], q[2], p.color[0], p.color[1], p.color[2], shade);
      }
    }
    const buffer = upload(gl, new Float32Array(data), gl.DYNAMIC_DRAW);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.depthMask(false);
    gl.disable(gl.CULL_FACE);
    gl.uniform1f(loc.alpha, 0.92);
    gl.uniform1f(loc.fogMix, 0.35);
    drawPart(buffer, data.length / 7, gl.TRIANGLES);
    gl.uniform1f(loc.alpha, 1);
    gl.uniform1f(loc.fogMix, 1);
    gl.enable(gl.CULL_FACE);
    gl.depthMask(true);
    gl.disable(gl.BLEND);
    gl.deleteBuffer(buffer);
  }

  function drawHighlight(target) {
    if (!target || target.type === 'none') return;
    const x = target.x;
    const y = target.y;
    const z = target.z;
    const e = 0.007;
    const lo = [x - e, y - e, z - e];
    const hi = [x + 1 + e, y + 1 + e, z + 1 + e];
    const corners = [
      [lo[0], lo[1], lo[2]], [hi[0], lo[1], lo[2]], [hi[0], lo[1], hi[2]], [lo[0], lo[1], hi[2]],
      [lo[0], hi[1], lo[2]], [hi[0], hi[1], lo[2]], [hi[0], hi[1], hi[2]], [lo[0], hi[1], hi[2]],
    ];
    const edges = [[0, 1], [1, 2], [2, 3], [3, 0], [4, 5], [5, 6], [6, 7], [7, 4], [0, 4], [1, 5], [2, 6], [3, 7]];
    const data = [];
    for (const [a, b] of edges) {
      data.push(...corners[a], ...HIGHLIGHT, 1.25, ...corners[b], ...HIGHLIGHT, 1.25);
    }
    const buffer = upload(gl, new Float32Array(data), gl.DYNAMIC_DRAW);
    gl.uniform1f(loc.alpha, 1);
    drawPart(buffer, data.length / 7, gl.LINES);
    gl.deleteBuffer(buffer);
  }

  // ---- the held item in the corner of the view -------------------------------------------------

  function pushQuad(out, a, b, c, d, color, light) {
    for (const p of [a, b, c, a, c, d]) out.push(p[0], p[1], p[2], color[0] * light, color[1] * light, color[2] * light, 1);
  }

  /**
   * Add a box, given in camera space, to `out`. `center` and `half` are in metres in front of the
   * eye (-z is forward), and the box is turned by `rotX`/`rotY` so a couple of faces show.
   */
  function pushBox(out, center, half, rotX, rotY, palette) {
    const cx = Math.cos(rotX);
    const sx = Math.sin(rotX);
    const cy = Math.cos(rotY);
    const sy = Math.sin(rotY);
    const place = (x, y, z) => {
      const X = x * half[0];
      const Y = y * half[1];
      const Z = z * half[2];
      const y1 = Y * cx - Z * sx;
      const z1 = Y * sx + Z * cx;
      return [center[0] + X * cy + z1 * sy, center[1] + y1, center[2] - X * sy + z1 * cy];
    };
    const v = [
      place(-1, -1, -1), place(1, -1, -1), place(1, 1, -1), place(-1, 1, -1),
      place(-1, -1, 1), place(1, -1, 1), place(1, 1, 1), place(-1, 1, 1),
    ];
    const { top, side, bottom } = palette;
    pushQuad(out, v[7], v[6], v[2], v[3], top, FACE_LIGHT.top);
    pushQuad(out, v[0], v[4], v[5], v[1], bottom, FACE_LIGHT.bottom);
    pushQuad(out, v[4], v[7], v[3], v[0], side, FACE_LIGHT.side);
    pushQuad(out, v[5], v[1], v[2], v[6], side, FACE_LIGHT.side);
    pushQuad(out, v[4], v[5], v[6], v[7], side, FACE_LIGHT.front);
    pushQuad(out, v[1], v[0], v[3], v[2], side, FACE_LIGHT.back);
  }

  /**
   * The hand and whatever it holds, built once per hotbar item, in camera space: the eye looks down
   * -z, so a box a little over a metre out and down-right sits where a held item should. The block
   * is turned so three faces show, and the arm comes up from below the corner of the frame.
   */
  function heldGeometry(item) {
    const out = [];
    const center = [0.62, -0.5, -1.5];
    const rot = [0.34, -0.62];
    const skin = { top: SKIN, side: SKIN, bottom: SKIN };
    const sleeve = { top: STEM, side: STEM, bottom: STEM };

    // The forearm comes in from the lower right, almost all of it below the frame.
    pushBox(out, [0.78, -0.94, -1.3], [0.05, 0.05, 0.17], 0.72, -0.45, skin);
    pushBox(out, [0.7, -0.78, -1.34], [0.055, 0.04, 0.06], 0.5, -0.5, sleeve);

    if (item.kind === 'block') {
      const block = BLOCKS[item.block];
      pushBox(out, center, [0.13, 0.13, 0.13], rot[0], rot[1], { top: block.top, side: block.side, bottom: block.bottom });
    } else if (item.kind === 'water') {
      // A tin watering can: a squat body with a brass band, a spout reaching forward-left and a handle.
      const body = { top: rgb('#a6e4d8'), side: rgb('#79bfb4'), bottom: rgb('#5e9c93') };
      const brass = rgb('#efbd6a');
      const metal = { top: brass, side: brass, bottom: brass };
      pushBox(out, center, [0.105, 0.115, 0.095], rot[0], rot[1], body);
      pushBox(out, [center[0], center[1] + 0.005, center[2]], [0.112, 0.024, 0.102], rot[0], rot[1], metal);
      pushBox(out, [center[0] - 0.17, center[1] + 0.06, center[2] - 0.02], [0.032, 0.03, 0.135], rot[0] + 0.1, rot[1] + 0.62, body);
      pushBox(out, [center[0] + 0.01, center[1] + 0.15, center[2] + 0.01], [0.075, 0.022, 0.026], rot[0], rot[1], body);
    } else {
      const seed = SEEDS[item.seed];
      const color = rgb(seed.color);
      const pale = color.map((n) => Math.min(1, n * 1.25));
      const dark = color.map((n) => n * 0.7);
      // A seed pouch, a pair of leaves, and a pale sprout: the same green the plant will grow.
      pushBox(out, center, [0.1, 0.11, 0.09], rot[0], rot[1], { top: pale, side: color, bottom: dark });
      pushBox(out, [center[0] - 0.075, center[1] + 0.02, center[2] - 0.015], [0.065, 0.024, 0.055], rot[0] + 0.35, rot[1] + 0.25, { top: pale, side: color, bottom: dark });
      pushBox(out, [center[0] + 0.04, center[1] + 0.13, center[2] + 0.01], [0.018, 0.075, 0.018], rot[0], rot[1], { top: STEM, side: STEM, bottom: STEM });
    }

    // The palm is drawn last so it reads as gripping the bottom of whatever is held.
    pushBox(out, [0.605, -0.565, -1.4], [0.072, 0.038, 0.07], rot[0], rot[1], skin);
    return out;
  }

  const held = { key: null, buffer: gl.createBuffer(), count: 0 };
  let bobPhase = 0;

  function drawHeldItem(game, width, height) {
    // A scene may hold something other than a hotbar item: the cover shot holds the watering can.
    const item = game.shotHeld ?? ITEMS[game.run.slot];
    if (!item) return;
    if (held.key !== item.key) {
      const data = heldGeometry(item);
      gl.bindBuffer(gl.ARRAY_BUFFER, held.buffer);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data), gl.STATIC_DRAW);
      held.count = data.length / 7;
      held.key = item.key;
    }
    if (!held.count) return;

    const body = game.player.body;
    const speed = Math.hypot(body.vx ?? 0, body.vz ?? 0);
    bobPhase += speed * 0.11;
    const bobX = Math.round(Math.sin(bobPhase) * 4);
    const bobY = Math.round(Math.abs(Math.cos(bobPhase)) * 5);

    gl.uniformMatrix4fv(loc.viewProjection, false, projection);
    gl.uniform1f(loc.fogMix, 0);
    gl.uniform1f(loc.alpha, 1);
    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.CULL_FACE);
    gl.viewport(bobX, bobY, width, height);
    drawPart(held.buffer, held.count, gl.TRIANGLES);
    gl.viewport(0, 0, width, height);
    gl.enable(gl.CULL_FACE);
    gl.enable(gl.DEPTH_TEST);
    gl.uniform1f(loc.fogMix, 1);
  }

  function draw(game, time = 0, particles = null) {
    const { width, height } = resizeCanvas(canvas);
    gl.viewport(0, 0, width, height);
    gl.clearColor(SKY[0], SKY[1], SKY[2], 1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);
    gl.enable(gl.CULL_FACE);
    gl.cullFace(gl.BACK);
    gl.frontFace(gl.CCW);
    gl.disable(gl.BLEND);

    const eye = game.player.eye();
    const forward = cameraForward(game.look.yaw, game.look.pitch);
    // Haze is measured from the eye: from a high vantage the whole island is far away, so the fog
    // starts further out instead of turning the vista into a sheet of sky. At eye level it is unchanged.
    const lift = Math.max(0, eye[1] - 24);

    perspective(projection, FOV, width / height, 0.08, 220);
    lookAt(view, eye, forward, [0, 1, 0]);
    multiply(viewProjection, projection, view);

    gl.useProgram(program);
    gl.uniformMatrix4fv(loc.viewProjection, false, viewProjection);
    gl.uniform3fv(loc.eye, eye);
    gl.uniform3fv(loc.fogColor, FOG);
    gl.uniform1f(loc.fogStart, 26 + lift * 2.2);
    gl.uniform1f(loc.fogRange, 40 + lift * 1.6);
    gl.uniform1f(loc.fogMix, 1);
    gl.uniform1f(loc.alpha, 1);

    for (const key of game.world.state.dirty) rebuildChunk(game.world, key);
    game.world.state.dirty.clear();

    drawSun(eye, forward);

    for (const entry of chunks.values()) drawChunkPart(entry, 'solid', gl.TRIANGLES);
    drawPart(seaBuffer, SEA.length / 7, gl.TRIANGLES);
    for (const entry of chunks.values()) drawChunkPart(entry, 'plants', gl.TRIANGLES);
    drawPlants(game, time);

    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.depthMask(false);
    gl.uniform1f(loc.alpha, 0.74);
    for (const entry of chunks.values()) drawChunkPart(entry, 'water', gl.TRIANGLES);
    gl.depthMask(true);
    gl.disable(gl.BLEND);
    gl.uniform1f(loc.alpha, 1);

    drawParticles(particles, forward);
    drawHighlight(game.currentTarget());
    if (game.run.mode === MODE_PLAY) drawHeldItem(game, width, height);
  }

  return { draw, gl };
}

export { FERN, GLOWSHROOM };
