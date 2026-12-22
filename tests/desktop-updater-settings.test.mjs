import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
const runtime = read("../desktop/workspace/replik_runtime.js");
const updater = read("../desktop/desktop-updater.js");
const workspace = read("../desktop/workspace/replik_workspace.html");
const generator = read("../scripts/prepare-frontend.mjs");
const tauri = JSON.parse(read("../src-tauri/tauri.conf.json"));
const cargo = read("../src-tauri/Cargo.toml");
const packageJson = JSON.parse(read("../package.json"));
const workflow = read("../.github/workflows/build-windows.yml");

test("settings contains a dedicated version and updates section", () => {
  assert.match(workspace, /data-stab="updates"/);
  assert.match(runtime, /updates:\s*'Version & Updates'/);
  assert.match(runtime, /tab === 'updates'/);
  assert.match(generator, /data-stab="updates"/);
});

test("version center uses native signed updater commands", () => {
  assert.match(runtime, /invoke\('get_app_version'\)/);
  assert.match(runtime, /invoke\('check_for_update'\)/);
  assert.match(runtime, /invoke\('install_update'\)/);
  assert.match(runtime, /data-toggle="autoUpdate"/);
  assert.match(updater, /window\.REPLIK_UPDATER/);
  assert.match(updater, /autoUpdate !== false/);
  assert.match(updater, /6 \* 60 \* 60 \* 1000/);
});

test("app versions are aligned and preview bundles do not require signing secrets", () => {
  assert.match(tauri.version, /^\d+\.\d+\.\d+$/);
  assert.match(cargo, new RegExp("^version = \"" + tauri.version.replaceAll(".", "\\.") + "\"$", "m"));
  assert.equal(packageJson.version, tauri.version);
  assert.equal(tauri.bundle.createUpdaterArtifacts, false);
  assert.equal(tauri.plugins.updater.requireSignedVersion, true);
  assert.match(tauri.plugins.updater.endpoints[0], /releases\/latest\/download\/latest\.json/);
});

test("release workflow uses the configured version instead of a hard-coded release tag", () => {
  assert.match(workflow, /id: app-version/);
  assert.match(workflow, /GITHUB_REF_NAME -ne \$tag/);
  assert.match(workflow, /tag_name: v\$\{\{ steps\.app-version\.outputs\.version \}\}/);
  assert.doesNotMatch(workflow, /tag_name: v0\.3\.0/);
});
