// The picture: a WebGL canvas that draws the island chunk by chunk in flat, lit colours, with a low
// sun, distance fog the colour of the sky, translucent pond water, the wild cross-plants, the swaying
// planted plants, and a bright outline on whatever the crosshair is aimed at. The DOM HUD sits above
// it; this file only paints the world.
import { FERN, FOG, GLOW, GLOWSHROOM, FOV, SEEDS, SKY } from './config.js';
import { buildChunk, emitPlant } from './mesh.js';
import { createGL, createProgram, resizeCanvas, upload } from './gl.js';
import { cameraForward, lookAt, multiply, perspective } from './math.js';

const VERTEX = `
attribute vec3 aPosition;
attribute vec3 aColor;
attribute float aLight;
uniform mat4 uViewProjection;
uniform vec3 uEye;
uniform float uFogMix;
varying vec3 vColor;
varying float vFog;
void main() {
  gl_Position = uViewProjection * vec4(aPosition, 1.0);
  vColor = aColor * aLight;
  float dist = length(aPosition - uEye);
  vFog = clamp((dist - 26.0) / 40.0, 0.0, 1.0) * uFogMix;
}`;

const FRAGMENT = `
precision mediump float;
uniform vec3 uFogColor;
uniform float uAlpha;
varying vec3 vColor;
varying float vFog;
void main() {
  gl_FragColor = vec4(mix(vColor, uFogColor, vFog), uAlpha);
}`;

function rgb(hex) {
  const n = Number.parseInt(hex.slice(1), 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

const SUN_COLOR = [1, 0.95, 0.76];
const HIGHLIGHT = [1, 0.98, 0.78];
const SUN_DIR = (() => {
  const v = [-0.55, 0.62, -0.56];
  const l = Math.hypot(...v);
  return v.map((n) => n / l);
})();

export function createRenderer(canvas) {
  const gl = createGL(canvas);
  const program = createProgram(gl, VERTEX, FRAGMENT);
  const loc = {
    position: gl.getAttribLocation(program, 'aPosition'),
    color: gl.getAttribLocation(program, 'aColor'),
    light: gl.getAttribLocation(program, 'aLight'),
    viewProjection: gl.getUniformLocation(program, 'uViewProjection'),
    eye: gl.getUniformLocation(program, 'uEye'),
    fogMix: gl.getUniformLocation(program, 'uFogMix'),
    fogColor: gl.getUniformLocation(program, 'uFogColor'),
    alpha: gl.getUniformLocation(program, 'uAlpha'),
  };
  const projection = new Float32Array(16);
  const view = new Float32Array(16);
  const viewProjection = new Float32Array(16);
  const chunks = new Map();
  const plantBuffer = gl.createBuffer();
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
    uploadPart(entry, 'cross', data.cross);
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
      emitPlant(data, plot, plot.plant, SEEDS[plot.plant.seed], time, rgb);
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

  function draw(game, time = 0) {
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
    perspective(projection, FOV, width / height, 0.08, 220);
    lookAt(view, eye, forward, [0, 1, 0]);
    multiply(viewProjection, projection, view);

    gl.useProgram(program);
    gl.uniformMatrix4fv(loc.viewProjection, false, viewProjection);
    gl.uniform3fv(loc.eye, eye);
    gl.uniform3fv(loc.fogColor, FOG);
    gl.uniform1f(loc.fogMix, 1);
    gl.uniform1f(loc.alpha, 1);

    for (const key of game.world.state.dirty) rebuildChunk(game.world, key);
    game.world.state.dirty.clear();

    drawSun(eye, forward);

    for (const entry of chunks.values()) drawChunkPart(entry, 'solid', gl.TRIANGLES);
    for (const entry of chunks.values()) drawChunkPart(entry, 'cross', gl.TRIANGLES);
    drawPlants(game, time);

    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.depthMask(false);
    gl.uniform1f(loc.alpha, 0.74);
    for (const entry of chunks.values()) drawChunkPart(entry, 'water', gl.TRIANGLES);
    gl.depthMask(true);
    gl.disable(gl.BLEND);
    gl.uniform1f(loc.alpha, 1);

    drawHighlight(game.currentTarget());
  }

  return { draw, gl };
}

export { FERN, GLOWSHROOM };
