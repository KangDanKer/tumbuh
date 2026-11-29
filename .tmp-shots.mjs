// Temporary capture tool (deleted after use): screenshots the game's ?shot= scenes in Chrome.
import { spawn } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { setTimeout as sleep } from 'node:timers/promises';

const CHROME = 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe';
const port = 9334;
const child = spawn(CHROME, [
  `--remote-debugging-port=${port}`,
  '--headless=new',
  '--use-angle=swiftshader',
  '--enable-unsafe-swiftshader',
  '--no-first-run',
  '--no-default-browser-check',
  `--user-data-dir=${process.cwd()}/.tmp-chrome-profile`,
  '--window-size=1280,800',
  '--force-device-scale-factor=1',
  'about:blank',
], { stdio: 'ignore' });

let targets = [];
for (let i = 0; i < 60; i += 1) {
  try {
    targets = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
    if (targets.some((t) => t.type === 'page')) break;
  } catch {}
  await sleep(250);
}
const page = targets.find((t) => t.type === 'page');
const ws = new WebSocket(page.webSocketDebuggerUrl);
await new Promise((r) => ws.addEventListener('open', r, { once: true }));
let seq = 0;
const pending = new Map();
ws.addEventListener('message', (event) => {
  const msg = JSON.parse(event.data);
  if (msg.id && pending.has(msg.id)) {
    pending.get(msg.id)(msg);
    pending.delete(msg.id);
  }
});
const send = (method, params = {}) => new Promise((res) => {
  const id = (seq += 1);
  pending.set(id, res);
  ws.send(JSON.stringify({ id, method, params }));
});
const evaluate = async (expression) => {
  const out = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
  return out.result?.result?.value;
};

await send('Page.enable');
await send('Runtime.enable');
await send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 720, deviceScaleFactor: 1, mobile: false });

// Scene name -> screenshot file name (the first by name is the cover).
const scenes = (process.argv[2] ?? '1-start,2-play,3-tree,4-end').split(',');
for (const name of scenes) {
  const scene = name.replace(/^\d-/, '');
  await send('Page.navigate', { url: `http://127.0.0.1:8080/index.html?shot=${scene}&seed=7` });
  let ready = false;
  for (let i = 0; i < 120; i += 1) {
    ready = await evaluate('window.__shotReady === true').catch(() => false);
    if (ready) break;
    await sleep(200);
  }
  await sleep(300);
  const error = await evaluate('!document.getElementById("error").classList.contains("hidden")');
  const out = await send('Page.captureScreenshot', { format: 'jpeg', quality: 92 });
  writeFileSync(`screenshots/${name}.jpg`, Buffer.from(out.result.data, 'base64'));
  console.log(name, 'ready:', ready, 'error:', error);
}
ws.close();
child.kill();
