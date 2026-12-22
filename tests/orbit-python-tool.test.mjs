import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read = (path) => readFile(new URL(path, import.meta.url), "utf8");

test("Python computations run in an isolated Web Worker with bounded code and execution time", async () => {
  const worker = await read("../desktop/orbit-python-worker.js");
  const client = await read("../desktop/orbit-python.js");
  const bridge = await read("../desktop/orbit-bridge.js");
  assert.match(client, /new Worker\(WORKER_PATH\)/);
  assert.match(client, /MAX_CODE_LENGTH = 6000/);
  assert.match(client, /timeoutMs = ready \? 12000 : 60000/);
  assert.match(client, /activeWorker\.terminate/);
  assert.match(worker, /loadPyodide/);
  assert.match(worker, /numpy/);
  assert.match(worker, /sympy/);
  assert.match(worker, /_FORBIDDEN_NAMES/);
  assert.match(worker, /_FORBIDDEN_ATTRIBUTES/);
  assert.match(worker, /_ALLOWED_NODES/);
  assert.match(bridge, /runPython\(code\)/);
  assert.match(bridge, /runner\.run\(code\)/);
});

test("desktop packaging copies the Python worker and injects its client before app scripts", async () => {
  const prepare = await read("../scripts/prepare-frontend.mjs");
  const injection = await read("../scripts/desktop-script-injection.mjs");
  assert.match(prepare, /orbit-python\.js/);
  assert.match(prepare, /orbit-python-worker\.js/);
  assert.match(injection, /<script src="\/orbit-python\.js"><\/script>/);
});

test("Python action proposals are shown for approval and results are passed back to Gemini", async () => {
  const runtime = await read("../desktop/workspace/replik_runtime.js");
  const start = runtime.indexOf("function renderOrbitActionProposal(proposal)");
  const end = runtime.indexOf("async function sendMessage()", start);
  assert.ok(start >= 0 && end > start);
  const renderer = runtime.slice(start, end);
  assert.match(renderer, /'run_python'/);
  assert.match(renderer, /window\.confirm/);
  assert.match(renderer, /api\.runPython\(proposal\.code\)/);
  assert.match(renderer, /orbitPythonContext = JSON\.stringify/);
  assert.match(runtime, /orbitPythonMode = Boolean\(orbitStatus\.session_active\)/);
  assert.match(runtime, /orbitPythonMode \? true/);
  assert.match(runtime, /orbitPythonContext/);
  assert.match(runtime, /REPLIK_PYTHON\?\.shutdown\(\)/);
});

test("normal ORBIT activation does not start the microphone or Gemini Live voice", async () => {
  const runtime = await read("../desktop/workspace/replik_runtime.js");
  const start = runtime.indexOf("async function toggleORBIT(force)");
  const end = runtime.indexOf("skydiveBtn.addEventListener('click'", start);
  const toggle = runtime.slice(start, end);
  assert.doesNotMatch(toggle, /startOrbitWakeListening\(\)/);
  assert.match(toggle, /applyOrbitPermission\(api, 'microphone_control', false\)/);
  assert.match(toggle, /api\.setHudState\(true, hudStatus\)/);
});
