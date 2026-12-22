/* REPLIK Python worker: Pyodide executes in a separate WebAssembly worker. */
"use strict";
const PYODIDE_BASE = "https://cdn.jsdelivr.net/pyodide/v314.0.8/full/";
const PYTHON_BOOTSTRAP = "\nimport ast as _ast\nimport contextlib as _contextlib\nimport io as _io\nimport math as math\nimport statistics as statistics\nimport fractions as _fractions\nimport decimal as _decimal\nimport numpy as np\nimport sympy as sp\n\ndef _safe_range(*args):\n    result = range(*args)\n    if len(result) > 100000:\n        raise ValueError(\"طول بازه Python بیش از سقف ۱۰۰ هزار عنصر است.\")\n    return result\n\ndef _safe_pow(base, exponent, modulus=None):\n    if isinstance(exponent, int) and abs(exponent) > 1000:\n        raise ValueError(\"توان عددی بیش از سقف مجاز است.\")\n    if isinstance(base, int) and abs(base) > 1000000 and isinstance(exponent, int) and abs(exponent) > 10:\n        raise ValueError(\"اندازه نتیجه توان بیش از سقف مجاز است.\")\n    if modulus is not None:\n        return pow(base, exponent, modulus)\n    return base ** exponent\n\n_SAFE_BUILTINS = {\n    \"abs\": abs, \"all\": all, \"any\": any, \"bool\": bool, \"complex\": complex,\n    \"dict\": dict, \"divmod\": divmod, \"enumerate\": enumerate, \"filter\": filter,\n    \"float\": float, \"int\": int, \"len\": len, \"list\": list, \"map\": map,\n    \"max\": max, \"min\": min, \"pow\": _safe_pow, \"print\": print, \"range\": _safe_range,\n    \"reversed\": reversed, \"round\": round, \"set\": set, \"sorted\": sorted,\n    \"str\": str, \"sum\": sum, \"tuple\": tuple, \"zip\": zip,\n    \"Exception\": Exception, \"ValueError\": ValueError, \"TypeError\": TypeError,\n    \"ZeroDivisionError\": ZeroDivisionError,\n}\n_FORBIDDEN_NAMES = {\n    \"open\", \"exec\", \"eval\", \"compile\", \"input\", \"__import__\", \"globals\",\n    \"locals\", \"vars\", \"dir\", \"getattr\", \"setattr\", \"delattr\", \"breakpoint\",\n}\n_FORBIDDEN_ATTRIBUTES = {\n    \"load\", \"save\", \"loadtxt\", \"savetxt\", \"fromfile\", \"tofile\", \"memmap\",\n    \"random\", \"sympify\", \"parse_expr\", \"evalf\", \"system\", \"popen\",\n    \"zeros\", \"ones\", \"empty\", \"full\", \"arange\", \"linspace\", \"eye\",\n    \"identity\", \"frombuffer\", \"fromfunction\", \"meshgrid\", \"tile\",\n    \"repeat\", \"broadcast_to\",\n}\n_ALLOWED_NODES = {\n    _ast.Module, _ast.Expr, _ast.Assign, _ast.AnnAssign, _ast.AugAssign,\n    _ast.Name, _ast.Load, _ast.Store, _ast.Constant, _ast.BinOp, _ast.UnaryOp,\n    _ast.BoolOp, _ast.Compare, _ast.If, _ast.IfExp, _ast.For, _ast.Break,\n    _ast.Continue, _ast.Pass, _ast.Call, _ast.Attribute, _ast.keyword,\n    _ast.List, _ast.Tuple, _ast.Dict, _ast.Set, _ast.Subscript, _ast.Slice,\n    _ast.Add, _ast.Sub, _ast.Mult, _ast.Div, _ast.FloorDiv, _ast.Mod,\n    _ast.Pow, _ast.UAdd, _ast.USub, _ast.Not, _ast.And, _ast.Or, _ast.Eq,\n    _ast.NotEq, _ast.Lt, _ast.LtE, _ast.Gt, _ast.GtE, _ast.In, _ast.NotIn,\n    _ast.Is, _ast.IsNot, _ast.ListComp, _ast.SetComp, _ast.DictComp,\n    _ast.comprehension, _ast.FunctionDef, _ast.arguments, _ast.arg,\n    _ast.Return, _ast.Lambda, _ast.JoinedStr, _ast.FormattedValue,\n}\ndef _replik_safe_repr(value):\n    try:\n        rendered = repr(value)\n    except Exception:\n        rendered = \"<value>\"\n    return rendered[:2000]\n\ndef _replik_run(source):\n    if not isinstance(source, str) or not source.strip() or len(source) > 6000:\n        raise ValueError(\"کد باید بین ۱ تا ۶۰۰۰ نویسه باشد.\")\n    tree = _ast.parse(source, mode=\"exec\")\n    for node in _ast.walk(tree):\n        if type(node) not in _ALLOWED_NODES:\n            raise ValueError(\"این ساختار در محیط امن Python مجاز نیست: \" + type(node).__name__)\n        if isinstance(node, _ast.Constant):\n            if isinstance(node.value, (int, float)) and abs(node.value) > 1e12:\n                raise ValueError(\"ثابت عددی بیش از سقف محیط Python است.\")\n            if isinstance(node.value, str) and len(node.value) > 10000:\n                raise ValueError(\"رشته بیش از سقف محیط Python است.\")\n        if isinstance(node, _ast.BinOp) and isinstance(node.op, _ast.Pow):\n            exponent = node.right\n            if isinstance(exponent, _ast.Constant) and isinstance(exponent.value, (int, float)) and abs(exponent.value) > 1000:\n                raise ValueError(\"توان بیش از سقف محیط Python است.\")\n        if isinstance(node, _ast.Name):\n            if node.id.startswith(\"__\") or node.id in _FORBIDDEN_NAMES:\n                raise ValueError(\"دسترسی به این نام در محیط امن Python مجاز نیست.\")\n        if isinstance(node, _ast.Attribute):\n            if node.attr.startswith(\"_\") or node.attr in _FORBIDDEN_ATTRIBUTES:\n                raise ValueError(\"دسترسی به این ویژگی در محیط امن Python مجاز نیست.\")\n    namespace = {\n        \"__builtins__\": _SAFE_BUILTINS,\n        \"math\": math,\n        \"statistics\": statistics,\n        \"Fraction\": _fractions.Fraction,\n        \"Decimal\": _decimal.Decimal,\n        \"np\": np,\n        \"sp\": sp,\n    }\n    output = _io.StringIO()\n    last_expression = None\n    if tree.body and isinstance(tree.body[-1], _ast.Expr):\n        last_expression = _ast.Expression(tree.body.pop().value)\n    with _contextlib.redirect_stdout(output):\n        exec(compile(tree, \"<REPLIK-Python>\", \"exec\"), namespace, namespace)\n        expression_value = None\n        if last_expression is not None:\n            expression_value = eval(compile(last_expression, \"<REPLIK-Python>\", \"eval\"), namespace, namespace)\n    printed = output.getvalue()[:8000]\n    return {\n        \"stdout\": printed,\n        \"value\": None if expression_value is None else _replik_safe_repr(expression_value),\n        \"defined\": {\n            key: _replik_safe_repr(value)\n            for key, value in namespace.items()\n            if not key.startswith(\"_\") and key not in {\"math\", \"statistics\", \"Fraction\", \"Decimal\", \"np\", \"sp\"}\n            and not callable(value)\n        },\n    }\n";
let pyodidePromise = null;
let running = false;

async function loadRuntime() {
  if (!pyodidePromise) {
    self.postMessage({ type: "progress", stage: "loading-runtime" });
    importScripts(PYODIDE_BASE + "pyodide.js");
    pyodidePromise = (async () => {
      const runtime = await loadPyodide({ indexURL: PYODIDE_BASE });
      self.postMessage({ type: "progress", stage: "loading-packages" });
      await runtime.loadPackage(["numpy", "sympy"]);
      await runtime.runPythonAsync(PYTHON_BOOTSTRAP);
      self.postMessage({ type: "ready" });
      return runtime;
    })();
  }
  return pyodidePromise;
}

self.addEventListener("message", async (event) => {
  const message = event.data || {};
  if (message.type !== "run" || running) return;
  const id = message.id;
  const code = message.code;
  if (typeof id !== "number" || typeof code !== "string" || code.length > 6000) {
    self.postMessage({ type: "error", id, error: "درخواست Python معتبر نیست." });
    return;
  }
  running = true;
  const startedAt = Date.now();
  try {
    const runtime = await loadRuntime();
    runtime.globals.set("_replik_user_code", code);
    const proxy = runtime.runPython("_replik_run(_replik_user_code)");
    let result;
    try {
      result = proxy.toJs({ dict_converter: Object.fromEntries });
    } finally {
      proxy.destroy();
      runtime.globals.delete("_replik_user_code");
    }
    self.postMessage({
      type: "result",
      id,
      result: { ...result, elapsedMs: Date.now() - startedAt },
    });
  } catch (error) {
    self.postMessage({
      type: "error",
      id,
      error: String(error?.message || error).slice(0, 1800),
    });
  } finally {
    running = false;
  }
});
