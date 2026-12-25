import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
const updater = read("../desktop/desktop-updater.js");
const injector = read("../scripts/desktop-script-injection.mjs");
const generator = read("../scripts/prepare-frontend.mjs");
const workspace = read("../desktop/workspace/replik_workspace.html");
const tauri = JSON.parse(read("../src-tauri/tauri.conf.json"));
const cargo = read("../src-tauri/Cargo.toml");
const packageJson = JSON.parse(read("../package.json"));
const workflow = read("../.github/workflows/build-windows.yml");

test("the current workspace uses the independent signed desktop updater overlay", () => {
  assert.match(updater, /box\.id = "replik-desktop-update"/);
  assert.match(updater, /نسخه جدید REPLIK آماده است/);
  assert.match(updater, /window\.REPLIK_UPDATER/);
  assert.match(injector, /desktop-updater\.js/);
  assert.match(generator, /desktop-updater\.js/);
  assert.doesNotMatch(workspace, /data-stab="updates"/);
  assert.doesNotMatch(generator, /data-stab="updates"/);
});

test("the updater uses the native Tauri signed update commands and respects current workspace preferences", () => {
  assert.match(updater, /invoke\("get_app_version"\)/);
  assert.match(updater, /invoke\("check_for_update"\)/);
  assert.match(updater, /invoke\("install_update"\)/);
  assert.match(updater, /codex_workspace_prefs_v1/);
  assert.match(updater, /replik_workspace_prefs_v2/);
  assert.match(updater, /autoUpdate === false/);
  assert.match(updater, /6 \* 60 \* 60 \* 1000/);
});

test("app versions are aligned and updater downloads require signed artifacts", () => {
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
