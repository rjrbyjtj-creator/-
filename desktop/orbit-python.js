/* Bounded local Python runner for educational calculations. */
(() => {
  "use strict";
  const MAX_CODE_LENGTH = 6000;
  const WORKER_PATH = "/orbit-python-worker.js";
  let worker = null;
  let sequence = 0;
  let ready = false;
  const pending = new Map();

  function rejectAll(error) {
    for (const entry of pending.values()) {
      clearTimeout(entry.timer);
      entry.reject(error);
    }
    pending.clear();
  }

  function stopWorker(error) {
    if (worker) {
      try { worker.terminate(); } catch (_) {}
    }
    worker = null;
    ready = false;
    rejectAll(error || new Error("محیط Python متوقف شد."));
  }

  function ensureWorker() {
    if (worker) return worker;
    worker = new Worker(WORKER_PATH);
    worker.addEventListener("message", (event) => {
      const message = event.data || {};
      if (message.type === "ready") {
        ready = true;
        return;
      }
      if (message.type === "progress") return;
      const entry = pending.get(message.id);
      if (!entry) return;
      clearTimeout(entry.timer);
      pending.delete(message.id);
      if (message.type === "result") entry.resolve(message.result);
      else entry.reject(new Error(message.error || "اجرای Python ناموفق بود."));
    });
    worker.addEventListener("error", (event) => {
      stopWorker(new Error(event.message || "ارتباط با Worker پایتون قطع شد."));
    });
    worker.addEventListener("messageerror", () => {
      stopWorker(new Error("پاسخ Worker پایتون قابل‌خواندن نبود."));
    });
    return worker;
  }

  const pythonApi = Object.freeze({
    run(code) {
      if (typeof code !== "string" || !code.trim() || code.length > MAX_CODE_LENGTH) {
        return Promise.reject(new TypeError("کد Python باید بین ۱ تا ۶۰۰۰ نویسه باشد."));
      }
      const activeWorker = ensureWorker();
      const id = ++sequence;
      return new Promise((resolve, reject) => {
        const timeoutMs = ready ? 12000 : 60000;
        const timer = setTimeout(() => {
          stopWorker(new Error("اجرای Python از محدودیت زمانی گذشت؛ Worker متوقف شد."));
        }, timeoutMs);
        pending.set(id, { resolve, reject, timer });
        try {
          activeWorker.postMessage({ type: "run", id, code });
        } catch (error) {
          clearTimeout(timer);
          pending.delete(id);
          reject(error);
        }
      });
    },
    shutdown() {
      stopWorker(new Error("برنامه در حال بسته‌شدن است."));
    },
  });

  Object.defineProperty(window, "REPLIK_PYTHON", {
    value: pythonApi,
    configurable: false,
    enumerable: false,
    writable: false,
  });
})();
