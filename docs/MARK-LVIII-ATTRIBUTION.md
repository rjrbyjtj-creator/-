# MARK LVIII integration and attribution

REPLIK bundles one local copy of the **MARK LVIII** source project from
FatihMakes/Mark-LVIII, pinned to commit
87ae1c6c50acbbee19020fe646b0f04512a70635.

The upstream Python application, GUI, providers, memory/configuration code,
plugins, setup flow, and source license are copied into the Windows installer
without rewriting their contents. REPLIK adds a separate Windows host adapter
(mark_host.py) so the original Qt main window is re-parented into the REPLIK
content area rather than shown as another top-level application window.

The upstream LICENSE is retained in the packaged source. It identifies the
project's Creative Commons Attribution-NonCommercial 4.0 license. This
integration is intended for the user's personal, non-commercial use; the
license does not grant commercial redistribution rights.

The Gemini API key is not included in the repository or installer. On first
launch, MARK displays its own setup form inside REPLIK. The user enters the key
there, and MARK stores its configuration in its local writable data directory.
The key and local configuration are never committed to GitHub.

Source project: https://github.com/FatihMakes/Mark-LVIII
