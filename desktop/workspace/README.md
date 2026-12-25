# REPLIK Desktop workspace

The primary Windows UI is mirrored here from `Madar-F/ai/codex_workspace_settings (2).html` and is packaged as `dist/ai/index.html`.

The desktop build does not inject the legacy `replik_runtime.js` into this page. The page uses its own authenticated REPLIK backend integration; native desktop features are added independently by `orbit-bridge.js`, `desktop-updater.js`, and `mark-embedded.js`.

This file is synchronized by `scripts/prepare-frontend.mjs`. Do not manually redesign it; edit the website source page and rebuild the desktop package.
