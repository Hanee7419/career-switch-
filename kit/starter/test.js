// Checks for the six TODOs in gpt.js, then the whole model against PyTorch's numbers.
import { MiniGPT } from "./gpt.js";

const list = document.getElementById("results");
const summary = document.getElementById("summary");
let passed = 0, total = 0;

function report(name, ok, detail) {
  total++;
  if (ok) passed++;
  const li = document.createElement("li");
  li.className = ok ? "pass" : "fail";
  li.innerHTML = `<b>${ok ? "Pass" : "Not yet"}</b> ${name}`;
  if (detail) {
    const p = document.createElement("p");
    p.textContent = detail;
    li.append(p);
  }
  list.append(li);
}

const near = (a, b, tol = 1e-5) => Math.abs(a - b) <= tol;
const allNear = (a, b, tol = 1e-5) => a.length >= b.length && b.every((v, i) => near(a[i], v, tol));
const fmt = (a) => "[" + Array.from(a).map((v) => (typeof v === "number" ? v.toFixed(6) : v)).join(", ") + "]";

function unit(name, fn) {
  try {
    const [ok, detail] = fn();
    report(name, ok, ok ? "" : detail);
    return ok;
  } catch (e) {
    report(name, false, e.message);
    return false;
  }
}

unit("TODO 1: linear, with a bias", () => {
  const out = new Float32Array(3);
  MiniGPT.linear(out, Float32Array.from([1, -1]), Float32Array.from([1, 2, 3, 4, 5, 6]), Float32Array.from([0.5, -1, 0]), 2, 3);
  return [allNear(out, [-0.5, -2, -1]), `expected [-0.5, -2, -1], got ${fmt(out)}. Row o of W starts at W[o * inDim].`];
});
unit("TODO 1: linear, without a bias (b = null)", () => {
  const out = new Float32Array(3);
  MiniGPT.linear(out, Float32Array.from([1, -1]), Float32Array.from([1, 2, 3, 4, 5, 6]), null, 2, 3);
  return [allNear(out, [-1, -1, -1]), `expected [-1, -1, -1], got ${fmt(out)}. When b is null, start each sum at 0.`];
});
unit("TODO 2: layerNorm", () => {
  const out = new Float32Array(4);
  MiniGPT.layerNorm(out, Float32Array.from([1, 2, 3, 4]), Float32Array.from([2, 2, 2, 2]), Float32Array.from([1, 1, 1, 1]), 4);
  return [allNear(out, [-1.683271, 0.105576, 1.894424, 3.683271], 1e-4),
    `expected [-1.683271, 0.105576, 1.894424, 3.683271], got ${fmt(out)}. Use the variance with division by n, and eps = 1e-5.`];
});
unit("TODO 3: gelu", () => {
  const got = [0, 1, -1, 3].map((v) => MiniGPT.gelu(v));
  return [allNear(got, [0, 0.841192, -0.158808, 2.996363], 1e-5), `expected [0, 0.841192, -0.158808, 2.996363], got ${fmt(got)}`];
});
unit("TODO 4: softmax", () => {
  const a = Float32Array.from([1, 2, 3]);
  const r = MiniGPT.softmax(a, 3);
  return [r === a && allNear(a, [0.090031, 0.244728, 0.665241]), `expected [0.090031, 0.244728, 0.665241] written into the same array and returned, got ${fmt(r || a)}`];
});
unit("TODO 4: softmax doesn't overflow, and respects n", () => {
  const a = Float32Array.from([1000, 1001, 99]);
  MiniGPT.softmax(a, 2);
  return [allNear(a, [0.268941, 0.731059]) && a[2] === 99, `expected [0.268941, 0.731059, 99] (only the first n entries change), got ${fmt(a)}. Subtract the max before exp.`];
});

// Whole model: the logits after each test prompt must match PyTorch's
async function wholeModel() {
  let model, test;
  try {
    [model, test] = await Promise.all([MiniGPT.load("model/"), fetch("model/test.json").then((r) => r.json())]);
  } catch (e) {
    report("Load model/model.json, model/weights.bin and model/test.json", false,
      e.message + ". Serve this folder over http (see README.md); opening the file directly doesn't allow fetch().");
    return;
  }
  report(`Load the model (${model.nParams.toLocaleString()} parameters)`, true);
  let worst = 0;
  try {
    test.prompts.forEach((p, k) => {
      model.reset();
      const logits = model.feed(model.encode(p));
      test.logits[k].forEach((v, i) => (worst = Math.max(worst, Math.abs(v - logits[i]))));
    });
  } catch (e) {
    report("TODO 5 and 6: attention, then the whole forward pass", false, e.message);
    return;
  }
  report("TODO 5 and 6: the whole forward pass matches PyTorch", worst < 1e-3,
    `largest difference from PyTorch's logits: ${worst.toExponential(2)} (needs to be below 1e-3). If units 1 to 4 pass, check the attention loops: t runs from 0 to p inclusive.`);
  if (worst < 1e-3) {
    const t0 = performance.now();
    const text = await model.generate("ROMEO:\n", { maxNewTokens: 200, temperature: 0.8 });
    const ms = performance.now() - t0;
    const p = document.createElement("pre");
    p.textContent = "ROMEO:\n" + text;
    summary.after(p);
    report(`Generate 200 characters (${(ms / 200).toFixed(1)} ms each)`, true);
  }
}

await wholeModel();
summary.textContent = passed === total
  ? `All ${total} checks pass. Your JavaScript GPT matches PyTorch. Open index.html, then deploy.`
  : `${passed} of ${total} checks pass. Work through the first one that says "Not yet".`;
summary.className = passed === total ? "pass" : "fail";
