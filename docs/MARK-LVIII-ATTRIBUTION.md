# MARK LVIII backend integration in REPLIK

This application incorporates the MARK LVIII backend source from
https://github.com/FatihMakes/Mark-LVIII at commit
87ae1c6c50acbbee19020fe646b0f04512a70635.

The upstream LICENSE is retained in the packaged source. The upstream project
is distributed under Creative Commons Attribution-NonCommercial 4.0. This
integration is intended for personal, non-commercial use; it does not grant
commercial redistribution rights. Changes added by REPLIK are maintained as
separate adapter and frontend files.

REPLIK does not launch MARK's original PyQt GUI. The pinned source is used for
its Gemini Live backend, tools/actions, plugin discovery, routines, memory,
configuration and provider logic. A small local FastAPI adapter supplies those
capabilities to the REPLIK-native interface. The original source files are not
rewritten by the packaging script.

The Gemini API key is entered by the user in the REPLIK MARK setup screen and
is saved in the writable local MARK data directory on that computer. It is not
embedded in the source tree, GitHub commits, or the installer. A temporary
loopback API token is generated at every launch and kept in native process
memory; it is not written to settings or localStorage.

The original PyQt6 dependency is excluded from the REPLIK backend environment
because no standalone Qt window is used. All visible forms and settings are
implemented in the REPLIK theme.
