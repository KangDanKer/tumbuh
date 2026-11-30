// Boot: build the island and renderer, then either run the fixed-step game loop or stage one of the
// screenshot scenes. Input turns into look, movement and one-shot actions; the game advances in
// 1/60s steps; the HUD and the WebGL canvas paint what is there.
import { STEP } from './config.js';
import { createGame, MODE_LOST, MODE_PAUSED, MODE_PLAY, MODE_TITLE, MODE_WON } from './game.js';
import { createRandom } from './random.js';
import { createRenderer } from './render.js';
import { createHud } from './hud.js';
import { createInput, releaseLock, requestLock } from './input.js';
import { createAudio } from './audio.js';
import { createParticles } from './particles.js';
import { stageShot, titleView } from './shots.js';

const canvas = document.getElementById('game');
const params = new URLSearchParams(window.location.search);
const shotName = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

function fail(error) {
  console.error(error);
  document.getElementById('error').classList.remove('hidden');
  document.getElementById('title').classList.add('hidden');
}

let game;
let renderer;
try {
  game = createGame(createRandom(seed));
  renderer = createRenderer(canvas);
} catch (error) {
  fail(error);
}

// `?debug` hands the live game and its input to a console or a test harness; without it nothing is exposed.
const debug = params.has('debug');
if (game && debug) window.__game = game;

if (game && renderer && shotName) {
  const particles = createParticles();
  if (shotName === 'cover') document.body.classList.add('shot-cover');
  stageShot(shotName, game, particles);
  const hud = createHud(game, {});
  let painted = 0;
  function paintShot() {
    renderer.draw(game, 4.2, particles);
    hud.update();
    painted += 1;
    if (painted < 4) requestAnimationFrame(paintShot);
    else {
      window.__shotReady = true;
      document.body.dataset.shotReady = 'true';
    }
  }
  requestAnimationFrame(paintShot);
} else if (game && renderer) {
  const audio = createAudio();
  const particles = createParticles();
  game.events.sound = (name) => audio.play(name);
  game.events.particles = (kind, x, y, z) => particles.burst(kind, x, y, z);
  game.events.input = (view, hovered, pointer) => input.link(view, pointer);
  const input = createInput(canvas);
  if (debug) window.__input = input;
  input.state.yaw = game.look.yaw;
  input.state.pitch = game.look.pitch;

  function syncLook() {
    input.state.yaw = game.look.yaw;
    input.state.pitch = game.look.pitch;
  }

  function start() {
    audio.unlock();
    if (game.run.mode === MODE_TITLE) game.start();
    syncLook();
    requestLock(canvas);
  }

  function resume() {
    audio.unlock();
    if (game.run.mode === MODE_PAUSED) game.run.mode = MODE_PLAY;
    requestLock(canvas);
  }

  function restart() {
    audio.unlock();
    game.reset();
    game.start();
    syncLook();
    requestLock(canvas);
  }

  function pause() {
    if (game.run.mode === MODE_PLAY) {
      game.run.mode = MODE_PAUSED;
      releaseLock();
    }
  }

  const hud = createHud(game, {
    onStart: start,
    onResume: resume,
    onRestart: restart,
    onSlot: (index) => {
      if (game.run.mode === MODE_PLAY) game.run.slot = index;
    },
  });

  canvas.addEventListener('click', () => {
    if (game.run.mode === MODE_TITLE) start();
  });
  document.addEventListener('pointerlockchange', () => {
    if (document.pointerLockElement === canvas) {
      if (game.run.mode === MODE_PAUSED) game.run.mode = MODE_PLAY;
    } else if (game.run.mode === MODE_PLAY) {
      game.run.mode = MODE_PAUSED;
    }
  });

  let last = performance.now();
  let accumulator = 0;
  let elapsed = 0;
  let previousMode = game.run.mode;

  function frame(now) {
    requestAnimationFrame(frame);
    const dt = Math.min(0.25, Math.max(0, (now - last) / 1000));
    last = now;
    elapsed += dt;
    const pressed = input.takeFrame();
    const { run } = game;

    if (run.mode === MODE_TITLE) titleView(game);

    if (run.mode === MODE_PLAY) {
      game.look.yaw = input.state.yaw;
      game.look.pitch = input.state.pitch;
      if (pressed.pause) {
        pause();
      } else if (pressed.restart) {
        restart();
      } else {
        accumulator += dt;
        const move = input.move();
        let first = true;
        while (accumulator >= STEP) {
          game.step(STEP, {
            ...move,
            breakPressed: first ? pressed.breakPressed : false,
            placePressed: first ? pressed.placePressed : false,
            waterPressed: first ? pressed.waterPressed : false,
            slot: first ? pressed.slot : -1,
          });
          first = false;
          accumulator -= STEP;
        }
      }
    } else {
      accumulator = 0;
      if (run.mode === MODE_TITLE && pressed.confirm) start();
      else if (run.mode === MODE_PAUSED && (pressed.confirm || pressed.pause)) resume();
      else if ((run.mode === MODE_WON || run.mode === MODE_LOST) && (pressed.confirm || pressed.restart)) restart();
    }

    if ((run.mode === MODE_WON || run.mode === MODE_LOST) && previousMode === MODE_PLAY) releaseLock();

    particles.update(dt);
    hud.update();
    renderer.draw(game, elapsed, particles);
    previousMode = run.mode;
  }

  requestAnimationFrame(frame);
}
