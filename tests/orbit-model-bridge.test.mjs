import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";

test("ORBIT local model bridge validates and forwards native calls", async () => {
  const calls = [];
  const window = {
    __TAURI__: {
      core: {
        invoke(command, args) {
          calls.push({ command, args });
          return Promise.resolve({ ok: true });
        },
      },
    },
  };
  const source = fs.readFileSync(new URL("../desktop/orbit-bridge.js", import.meta.url), "utf8");
  vm.runInNewContext(source, { window, Set, Promise, TypeError, RangeError });
  const api = window.REPLIK_ORBIT;

  await api.modelSetConfig("http://127.0.0.1:11434/v1", "qwen-local");
  await api.modelTest();
  await api.modelChat([{ role: "user", content: "Hello" }]);

  assert.deepEqual(calls.map((call) => call.command), [
    "orbit_model_set_config",
    "orbit_model_test",
    "orbit_model_chat",
  ]);
  assert.equal(calls[0].args.baseUrl, "http://127.0.0.1:11434/v1");
  assert.equal(calls[0].args.model, "qwen-local");
  assert.equal(calls[2].args.messages[0].role, "user");
});

test("ORBIT local model bridge rejects malformed messages before native invocation", async () => {
  const calls = [];
  const window = {
    __TAURI__: {
      core: {
        invoke(command, args) {
          calls.push({ command, args });
          return Promise.resolve({});
        },
      },
    },
  };
  const source = fs.readFileSync(new URL("../desktop/orbit-bridge.js", import.meta.url), "utf8");
  vm.runInNewContext(source, { window, Set, Promise, TypeError, RangeError });
  const api = window.REPLIK_ORBIT;

  await assert.rejects(api.modelSetConfig("https://remote.example/v1", "model"), TypeError);
  await assert.rejects(api.modelChat([{ role: "tool", content: "run this" }]), TypeError);
  await assert.rejects(api.modelChat([{ role: "user", content: "" }]), TypeError);
  assert.equal(calls.length, 0);
});
