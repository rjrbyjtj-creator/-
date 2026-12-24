"""REPLIK host adapter for the untouched MARK LVIII source."""
from __future__ import annotations
import ctypes
import os
import runpy
import sys
from ctypes import wintypes
from pathlib import Path

if sys.platform != "win32":
    raise RuntimeError("The embedded MARK host currently requires Windows.")
try:
    parent_handle = int(os.environ["REPLIK_MARK_PARENT_HWND"], 10)
except (KeyError, ValueError) as exc:
    raise RuntimeError("REPLIK did not provide the native host-window handle.") from exc
if parent_handle == 0:
    raise RuntimeError("The REPLIK host-window handle is invalid.")

user32 = ctypes.WinDLL("user32", use_last_error=True)
LONG_PTR = ctypes.c_ssize_t
HWND = wintypes.HWND
get_window_long = user32.GetWindowLongPtrW
get_window_long.argtypes = [HWND, ctypes.c_int]
get_window_long.restype = LONG_PTR
set_window_long = user32.SetWindowLongPtrW
set_window_long.argtypes = [HWND, ctypes.c_int, LONG_PTR]
set_window_long.restype = LONG_PTR
set_parent = user32.SetParent
set_parent.argtypes = [HWND, HWND]
set_parent.restype = HWND
set_window_pos = user32.SetWindowPos
set_window_pos.argtypes = [HWND, HWND, ctypes.c_int, ctypes.c_int,
                            ctypes.c_int, ctypes.c_int, ctypes.c_uint]
set_window_pos.restype = wintypes.BOOL

GWL_STYLE = -16
WS_CHILD = 0x40000000
WS_VISIBLE = 0x10000000
WS_CLIPSIBLINGS = 0x04000000
WS_CLIPCHILDREN = 0x02000000
WS_POPUP = 0x80000000
WS_CAPTION = 0x00C00000
WS_THICKFRAME = 0x00040000
WS_MINIMIZEBOX = 0x00020000
WS_MAXIMIZEBOX = 0x00010000
WS_SYSMENU = 0x00080000
SWP_NOZORDER = 0x0004
SWP_NOACTIVATE = 0x0010
SWP_FRAMECHANGED = 0x0020
SWP_HIDEWINDOW = 0x0080


def _embed_main_window(self, *args, **kwargs):
    hwnd = HWND(int(self.winId()))
    parent = HWND(parent_handle)
    if not getattr(self, "_replik_native_child", False):
        self.setMinimumSize(520, 420)
        style = int(get_window_long(hwnd, GWL_STYLE))
        style = (style | WS_CHILD | WS_VISIBLE | WS_CLIPSIBLINGS | WS_CLIPCHILDREN) & ~(
            WS_POPUP | WS_CAPTION | WS_THICKFRAME | WS_MINIMIZEBOX
            | WS_MAXIMIZEBOX | WS_SYSMENU
        )
        ctypes.set_last_error(0)
        previous_style = set_window_long(hwnd, GWL_STYLE, style)
        if previous_style == 0 and ctypes.get_last_error():
            raise ctypes.WinError(ctypes.get_last_error())
        ctypes.set_last_error(0)
        previous_parent = set_parent(hwnd, parent)
        if not previous_parent and ctypes.get_last_error():
            raise ctypes.WinError(ctypes.get_last_error())
        self._replik_native_child = True

    result = _original_show(self, *args, **kwargs)
    if not set_window_pos(
        hwnd, HWND(), 0, 0, 1, 1,
        SWP_NOZORDER | SWP_NOACTIVATE | SWP_FRAMECHANGED | SWP_HIDEWINDOW,
    ):
        raise ctypes.WinError(ctypes.get_last_error())
    return result


from gui.window import MainWindow

_original_show = MainWindow.show
MainWindow.show = _embed_main_window
MainWindow.showMaximized = _embed_main_window
MainWindow.showFullScreen = _embed_main_window
MainWindow.showNormal = _embed_main_window

runpy.run_path(str(Path(__file__).with_name("main.py")), run_name="__main__")
