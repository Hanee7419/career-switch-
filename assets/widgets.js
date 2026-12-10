// Interactive demos used across the lessons, the home page and the playground.
import { MiniGPT, mulberry32 } from "./gpt.js";

const ROOT = (window.COURSE && window.COURSE.root) || "";
const MODEL_URL = ROOT + "models/shakespeare/";
const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;

let modelPromise = null;
export function getModel() {
  if (!modelPromise) modelPromise = MiniGPT.load(MODEL_URL);
  return modelPromise;
}

// ---------- small helpers ----------
function h(tag, attrs = {}, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (k === "class") e.className = v;
    else if (k === "text") e.textContent = v;
    else if (k === "html") e.innerHTML = v;
    else if (k.startsWith("on")) e.addEventListener(k.slice(2), v);
    else if (v !== false && v != null) e.setAttribute(k, v === true ? "" : v);
  }
  for (const k of kids.flat()) if (k != null) e.append(k.nodeType ? k : document.createTextNode(k));
  return e;
}
const show = (c) => (c === " " ? "␣" : c === "\n" ? "↵" : c);
const pct = (p) => (p >= 0.0995 ? (100 * p).toFixed(0) : (100 * p).toFixed(1)) + "%";
function head(el, title, sub) {
  el.innerHTML = "";
  el.append(h("p", { class: "widget-title", text: title }));
  if (sub) el.append(h("p", { class: "widget-sub", html: sub }));
}
function slider(label, { min, max, step, value, fmt = (v) => v }, onInput) {
  const out = h("output", { text: fmt(value) });
  const id = "s" + Math.random().toString(36).slice(2, 8);
  const inp = h("input", { type: "range", id, min, max, step, value });
  inp.addEventListener("input", () => { out.textContent = fmt(+inp.value); onInput(+inp.value); });
  const wrap = h("div", { class: "ctl" }, h("label", { for: id }, h("span", { text: label }), out), inp);
  wrap.input = inp; wrap.out = out;
  wrap.set = (v) => { inp.value = v; out.textContent = fmt(+v); };
  return wrap;
}
function select(label, options, value, onChange) {
  const id = "q" + Math.random().toString(36).slice(2, 8);
  const sel = h("select", { id });
  for (const [v, t] of options) sel.append(h("option", { value: v, text: t }));
  sel.value = value;
  sel.addEventListener("change", () => onChange(sel.value));
  const wrap = h("div", { class: "ctl" }, h("label", { for: id, text: label }), sel);
  wrap.sel = sel;
  return wrap;
}
// Horizontal probability bars. items: [{label, p, picked}]
function renderBars(container, items) {
  container.innerHTML = "";
  container.classList.add("bars");
  const max = Math.max(...items.map((i) => i.p), 1e-9);
  for (const it of items) {
    const row = h("div", { class: "bar-row" + (it.picked ? " picked" : "") },
      h("span", { class: "lbl", text: it.label }),
      h("span", { class: "track" }, h("span", { class: "fill", style: `width:${(100 * it.p) / max}%` })),
      h("span", { class: "val", text: pct(it.p) }));
    row.setAttribute("aria-label", `${it.label}: ${pct(it.p)}`);
    container.append(row);
  }
}
function topItems(probs, vocab, k, picked = -1) {
  const idx = Array.from(probs.keys()).sort((a, b) => probs[b] - probs[a]).slice(0, k);
  if (picked >= 0 && !idx.includes(picked)) idx.push(picked);
  return idx.map((i) => ({ label: show(vocab[i]), p: probs[i], picked: i === picked }));
}
function modelError(el, e) {
  el.append(h("p", { class: "err", text: `The model didn't load (${e.message}). Check your connection and reload the page.` }));
}
const hlColor = (w) => `rgba(255, 224, 102, ${Math.min(1, w).toFixed(3)})`;

// ======================================================================================
// Tokenizer: characters -> ids, then byte-pair merges
// ======================================================================================
const VOCAB65 = "\n !$&',-.3:;?ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz".split("");
const STOI65 = new Map(VOCAB65.map((c, i) => [c, i]));

function bpe(chars, merges) {
  let toks = chars.slice();
  const done = [];
  for (let m = 0; m < merges; m++) {
    const counts = new Map();
    for (let i = 0; i < toks.length - 1; i++) {
      const k = toks[i] + "\u0000" + toks[i + 1];
      counts.set(k, (counts.get(k) || 0) + 1);
    }
    let best = null, bestN = 1;
    for (const [k, n] of counts) if (n > bestN) { best = k; bestN = n; }
    if (!best) break;
    const [a, b] = best.split("\u0000");
    const next = [];
    for (let i = 0; i < toks.length; i++) {
      if (i < toks.length - 1 && toks[i] === a && toks[i + 1] === b) { next.push(a + b); i++; }
      else next.push(toks[i]);
    }
    toks = next;
    done.push({ a, b, n: bestN });
  }
  return { toks, done };
}

function tokenizer(el) {
  head(el, "Tokenizer playground", "Type anything. Each character becomes a token with its ID from the 65-character Shakespeare vocabulary.");
  const ta = h("textarea", { rows: 3, "aria-label": "Text to tokenize" });
  ta.value = "To be, or not to be, that is the question:\nWhether 'tis nobler in the mind to suffer";
  const count = h("p", { class: "widget-sub" });
  const toks = h("div", { class: "tokens", "aria-live": "polite" });
  const mergeInfo = h("p", { class: "widget-sub" });
  const mtoks = h("div", { class: "tokens" });
  const list = h("ol", { class: "widget-sub", style: "font-family:var(--mono);font-size:.82rem;columns:2;margin:.4rem 0 0" });
  let merges = 0;
  const sl = slider("Byte-pair merges", { min: 0, max: 40, step: 1, value: 0 }, (v) => { merges = v; draw(); });
  function draw() {
    const chars = Array.from(ta.value);
    toks.innerHTML = "";
    let unknown = 0;
    for (const c of chars.slice(0, 400)) {
      const id = STOI65.has(c) ? STOI65.get(c) : null;
      if (id === null) unknown++;
      toks.append(h("span", { class: "tok", title: id === null ? "Not in the vocabulary" : `id ${id}` }, h("b", { text: show(c) }), h("i", { text: id === null ? "?" : String(id) })));
    }
    count.textContent = `${chars.length} characters → ${chars.length} tokens` + (unknown ? `. ${unknown} character(s) aren't in Shakespeare's vocabulary, so this tokenizer can't encode them (marked ?).` : ".");
    const { toks: t2, done } = bpe(chars, merges);
    mtoks.innerHTML = "";
    for (const t of t2.slice(0, 400)) mtoks.append(h("span", { class: "tok" + (t.length > 1 ? " merged" : "") }, h("b", { text: t.replace(/ /g, "␣").replace(/\n/g, "↵") })));
    mergeInfo.textContent = merges === 0
      ? "Drag the slider: byte-pair encoding repeatedly glues the most frequent neighbouring pair into one new token."
      : `After ${done.length} merge${done.length === 1 ? "" : "s"}: ${t2.length} tokens instead of ${chars.length}${done.length < merges ? " (no pair appears twice any more)" : ""}.`;
    list.innerHTML = "";
    const vis = (t) => t.replace(/ /g, "␣").replace(/\n/g, "↵");
    done.forEach((d) => list.append(h("li", { text: `${vis(d.a)} + ${vis(d.b)} → ${vis(d.a + d.b)}  (seen ${d.n}×)` })));
  }
  ta.addEventListener("input", draw);
  el.append(ta, count, toks, h("hr", { style: "border:0;border-top:1px solid var(--rule);margin:1rem 0" }), sl, mergeInfo, mtoks, list);
  draw();
}

// ======================================================================================
// Bigram explorer: next-character probabilities from counts
// ======================================================================================
async function bigram(el) {
  head(el, "The counting model, live", "Pick a character. The bars show how often each character followed it in Shakespeare, as probabilities.");
  const body = h("div", {}, h("p", { class: "loading", text: "Loading counts…" }));
  el.append(body);
  let data;
  try { data = await fetch(ROOT + "models/shakespeare/bigram.json").then((r) => r.json()); }
  catch (e) { body.innerHTML = ""; return modelError(body, e); }
  body.innerHTML = "";
  const V = data.vocab.length;
  const quick = [" ", "\n", "e", "q", "t", "h", ",", "T", "Q"];
  let cur = data.vocab.indexOf("q");
  const btns = h("div", { class: "row", role: "group", "aria-label": "Current character" });
  quick.forEach((c) => btns.append(h("button", { class: "btn small ghost", type: "button", onclick: () => { cur = data.vocab.indexOf(c); draw(); } }, `after ${show(c)}`)));
  const other = h("select", { "aria-label": "Any character" });
  data.vocab.forEach((c, i) => other.append(h("option", { value: i, text: c === " " ? "space" : c === "\n" ? "newline" : c })));
  other.addEventListener("change", () => { cur = +other.value; draw(); });
  btns.append(other);
  const title = h("p", { class: "widget-sub", style: "margin:.4rem 0" });
  const bars = h("div");
  const gen = h("div", { class: "gen-text", style: "min-height:4rem;margin-top:.8rem" });
  const genBtn = h("button", { class: "btn small", type: "button" }, "Generate 300 characters with this model");
  const rng = mulberry32(1);
  genBtn.addEventListener("click", () => {
    let c = data.vocab.indexOf("\n"), s = "";
    for (let n = 0; n < 300; n++) {
      const row = data.counts[c];
      let tot = 0; for (let j = 0; j < V; j++) tot += row[j] + 1;
      let r = rng() * tot, j = 0;
      for (; j < V; j++) { r -= row[j] + 1; if (r <= 0) break; }
      c = Math.min(j, V - 1); s += data.vocab[c];
    }
    gen.textContent = s;
  });
  function draw() {
    other.value = cur;
    const row = data.counts[cur];
    const tot = row.reduce((a, b) => a + b, 0);
    const probs = Float32Array.from(row, (n) => n / Math.max(tot, 1));
    title.innerHTML = `“${show(data.vocab[cur])}” appears ${tot.toLocaleString()} times in the training text. What came next:`;
    renderBars(bars, topItems(probs, data.vocab, 10));
  }
  el.append(btns, title, bars, h("div", { class: "row" }, genBtn), gen,
    h("p", { class: "widget-sub", style: "margin-top:.8rem", html: `Score on Shakespeare it never saw: loss <b>${data.loss_val.toFixed(2)}</b>. A model that guesses uniformly among ${V} characters scores ln(${V}) = <b>${Math.log(V).toFixed(2)}</b>. Lower is better.` }));
  draw();
}

// ======================================================================================
// Softmax + temperature
// ======================================================================================
function softmaxWidget(el) {
  head(el, "Softmax and temperature", "A model outputs raw scores called logits. Softmax turns them into probabilities that add up to 1. Temperature divides the logits first.");
  const labels = ["e", "a", "t", "␣", "z"];
  const logits = [2.0, 1.0, 0.5, 0.0, -2.0];
  let T = 1;
  const ctls = h("div", { class: "row" });
  labels.forEach((l, i) => ctls.append(slider(`logit for ${l}`, { min: -5, max: 5, step: 0.1, value: logits[i], fmt: (v) => v.toFixed(1) }, (v) => { logits[i] = v; draw(); })));
  const tctl = slider("Temperature", { min: 0.1, max: 3, step: 0.05, value: 1, fmt: (v) => v.toFixed(2) }, (v) => { T = v; draw(); });
  const tbl = h("table", { class: "matrix", style: "margin:.6rem 0" });
  const bars = h("div");
  function draw() {
    const ex = logits.map((z) => Math.exp(z / T));
    const s = ex.reduce((a, b) => a + b, 0);
    const p = ex.map((x) => x / s);
    tbl.innerHTML = "";
    tbl.append(h("tr", {}, h("td", { text: "token" }), ...labels.map((l) => h("td", { text: l }))));
    tbl.append(h("tr", {}, h("td", { text: "logit / T" }), ...logits.map((z) => h("td", { text: (z / T).toFixed(2) }))));
    tbl.append(h("tr", {}, h("td", { text: "exp(·)" }), ...ex.map((x) => h("td", { text: x.toFixed(2) }))));
    tbl.append(h("tr", {}, h("td", { text: "÷ sum" }), ...p.map((x) => h("td", { text: x.toFixed(3) }))));
    renderBars(bars, labels.map((l, i) => ({ label: l, p: p[i] })));
  }
  el.append(ctls, h("div", { class: "row" }, tctl), h("div", { style: "overflow-x:auto" }, tbl), bars);
  draw();
}

// ======================================================================================
// Computational graph: L = (a*b + c) * f, forward values + backward gradients
// ======================================================================================
function graph(el) {
  head(el, "A computation graph you can push on", "Change the inputs and watch values flow forward. Then run the backward pass: each node learns how much it affects L.");
  const v = { a: 2, b: -3, c: 10, f: -2 };
  let shownGrads = 0; // how many nodes have revealed their gradient (in backward order)
  const order = ["L", "d", "f", "e", "c", "a", "b"];
  const pos = { a: [10, 20], b: [10, 110], e: [235, 65], c: [235, 155], d: [430, 110], f: [430, 200], L: [600, 155] };
  const ops = [{ at: [175, 87], s: "×", from: ["a", "b"], to: "e" }, { at: [375, 132], s: "+", from: ["e", "c"], to: "d" }, { at: [560, 177], s: "×", from: ["d", "f"], to: "L" }];
  const svgNS = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(svgNS, "svg");
  svg.setAttribute("viewBox", "0 0 720 250");
  svg.setAttribute("role", "img");
  svg.setAttribute("aria-label", "Computation graph for L equals (a times b plus c) times f");
  const wrap = h("div", { style: "overflow-x:auto" }, svg);
  const info = h("p", { class: "widget-sub", "aria-live": "polite", style: "margin-top:.6rem" });
  function vals() {
    const e = v.a * v.b, d = e + v.c, L = d * v.f;
    const g = { L: 1, d: v.f, f: d, e: v.f, c: v.f, a: v.f * v.b, b: v.f * v.a };
    return { val: { ...v, e, d, L }, g };
  }
  function draw() {
    const { val, g } = vals();
    svg.innerHTML = "";
    const add = (tag, attrs, text) => { const n = document.createElementNS(svgNS, tag); for (const k in attrs) n.setAttribute(k, attrs[k]); if (text != null) n.textContent = text; svg.append(n); return n; };
    for (const op of ops) {
      for (const f of op.from) add("line", { x1: pos[f][0] + 110, y1: pos[f][1] + 22, x2: op.at[0], y2: op.at[1], stroke: "var(--rule-2)", "stroke-width": 1.5 });
      add("line", { x1: op.at[0], y1: op.at[1], x2: pos[op.to][0], y2: pos[op.to][1] + 22, stroke: "var(--rule-2)", "stroke-width": 1.5 });
      add("circle", { cx: op.at[0], cy: op.at[1], r: 14, fill: "var(--paper)", stroke: "var(--rule-2)" });
      add("text", { x: op.at[0], y: op.at[1] + 5, "text-anchor": "middle", fill: "var(--ink)", "font-size": 15, "font-family": "var(--mono)" }, op.s);
    }
    for (const k of Object.keys(pos)) {
      const [x, y] = pos[k];
      const revealed = order.indexOf(k) < shownGrads;
      add("rect", { x, y, width: 110, height: 44, rx: 6, fill: revealed ? "var(--hl-soft)" : "var(--sheet)", stroke: k === "L" ? "var(--accent)" : "var(--rule-2)", "stroke-width": k === "L" ? 2 : 1 });
      add("text", { x: x + 8, y: y + 18, fill: "var(--ink)", "font-size": 13, "font-family": "var(--mono)" }, `${k} = ${val[k].toFixed(2)}`);
      add("text", { x: x + 8, y: y + 36, fill: "var(--ink-2)", "font-size": 12, "font-family": "var(--mono)" }, revealed ? `grad ${g[k].toFixed(2)}` : "grad ?");
    }
    info.textContent = shownGrads === 0
      ? `L = (a·b + c)·f = ${val.L.toFixed(2)}. Press "Run backward pass" to fill in the gradients, starting from L.`
      : shownGrads < order.length
        ? `Backward pass: node ${order[shownGrads - 1]} now knows dL/d${order[shownGrads - 1]} = ${g[order[shownGrads - 1]].toFixed(2)}.`
        : `Done. For example dL/da = f·b = ${g.a.toFixed(2)}: nudging a up by 0.01 would move L by about ${(0.01 * g.a).toFixed(3)}.`;
  }
  const sls = {};
  const ctls = h("div", { class: "row" });
  for (const k of ["a", "b", "c", "f"]) {
    sls[k] = slider(k, { min: -5, max: 12, step: 0.1, value: v[k], fmt: (x) => x.toFixed(1) }, (x) => { v[k] = x; shownGrads = 0; draw(); });
    ctls.append(sls[k]);
  }
  let timer = null;
  const back = h("button", { class: "btn small", type: "button" }, "Run backward pass");
  back.addEventListener("click", () => {
    clearInterval(timer); shownGrads = 0; draw();
    if (reduceMotion) { shownGrads = order.length; draw(); return; }
    timer = setInterval(() => { shownGrads++; draw(); if (shownGrads >= order.length) clearInterval(timer); }, 450);
  });
  const nudge = h("button", { class: "btn small ghost", type: "button" }, "Nudge inputs along their gradients");
  nudge.addEventListener("click", () => {
    const before = vals().val.L;
    const { g } = vals();
    for (const k of ["a", "b", "c", "f"]) { v[k] = +(v[k] + 0.01 * g[k]).toFixed(4); sls[k].set(v[k]); }
    shownGrads = order.length; draw();
    info.textContent = `Every input moved 0.01 × its gradient. L went from ${before.toFixed(3)} to ${vals().val.L.toFixed(3)}: it went up, because gradients point uphill. Training does the opposite (minus sign) to make the loss go down.`;
  });
  el.append(ctls, wrap, h("div", { class: "row" }, back, nudge), info);
  draw();
}

// ======================================================================================
// Gradient descent on a 1-D loss
// ======================================================================================
function descent(el) {
  head(el, "Gradient descent, one step at a time", "The loss here is (w − 3)², so the best w is 3. Each step moves w by −learning rate × gradient.");
  let w = -1, lr = 0.1, trail = [w];
  const svgNS = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(svgNS, "svg");
  svg.setAttribute("viewBox", "0 0 600 220");
  svg.setAttribute("role", "img");
  svg.setAttribute("aria-label", "Loss curve with the current weight marked");
  const info = h("p", { class: "widget-sub", "aria-live": "polite" });
  const X = (x) => 40 + ((x + 2) / 10) * 540, Y = (y) => 200 - (Math.min(y, 30) / 30) * 185;
  function draw() {
    svg.innerHTML = "";
    const add = (tag, attrs) => { const n = document.createElementNS(svgNS, tag); for (const k in attrs) n.setAttribute(k, attrs[k]); svg.append(n); return n; };
    add("line", { x1: 40, y1: 200, x2: 580, y2: 200, stroke: "var(--rule-2)" });
    let d = "";
    for (let i = 0; i <= 200; i++) { const x = -2 + (i / 200) * 10; d += (i ? "L" : "M") + X(x).toFixed(1) + "," + Y((x - 3) ** 2).toFixed(1); }
    add("path", { d, fill: "none", stroke: "var(--series-1)", "stroke-width": 2 });
    const tx = add("text", { x: X(3), y: 216, "text-anchor": "middle", fill: "var(--ink-3)", "font-size": 11, "font-family": "var(--mono)" }); tx.textContent = "w = 3";
    trail.forEach((t, i) => { if (i < trail.length - 1 && Math.abs(t) < 50) add("circle", { cx: X(Math.max(-2, Math.min(8, t))), cy: Y((t - 3) ** 2), r: 3, fill: "var(--ink-3)" }); });
    if (Math.abs(w) < 1e6) add("circle", { cx: X(Math.max(-2, Math.min(8, w))), cy: Y((w - 3) ** 2), r: 7, fill: "var(--hl)", stroke: "var(--ink)", "stroke-width": 1.5 });
    const g = 2 * (w - 3);
    info.textContent = Math.abs(w) > 1e6
      ? "w flew off to infinity: the steps were so big that each one overshot further than the last. That is a learning rate that's too high."
      : `step ${trail.length - 1}: w = ${w.toFixed(3)}, loss = ${((w - 3) ** 2).toFixed(4)}, gradient = ${g.toFixed(3)}`;
  }
  const step = () => { w = w - lr * 2 * (w - 3); trail.push(w); draw(); };
  const lrc = slider("Learning rate", { min: 0.01, max: 1.1, step: 0.01, value: lr, fmt: (v) => v.toFixed(2) }, (v) => { lr = v; });
  el.append(h("div", { class: "row" }, lrc), svg, info, h("div", { class: "row" },
    h("button", { class: "btn small", type: "button", onclick: step }, "Take one step"),
    h("button", { class: "btn small ghost", type: "button", onclick: () => { for (let i = 0; i < 10; i++) step(); } }, "Take 10 steps"),
    h("button", { class: "btn small ghost", type: "button", onclick: () => { w = -1; trail = [w]; draw(); } }, "Reset")));
  draw();
}

// ======================================================================================
// The matrix trick for averaging the past (the seed of attention)
// ======================================================================================
function avgMatrix(el) {
  head(el, "The masked-softmax trick, step by step", "Four tokens, each holding a 2-number vector. Goal: give every token the average of itself and the tokens before it, with one matrix multiply.");
  const X = [[1, 2], [3, 0], [0, 4], [2, 2]];
  const learned = [[0.2, 0, 0, 0], [1.5, -0.5, 0, 0], [-1, 2, 0.3, 0], [0.5, 0.1, 2.2, -0.4]];
  let stage = 0, useLearned = false;
  const stages = [
    "Start with a T×T matrix of scores. Here every score is 0: no token prefers any other.",
    "Mask the future: set every score above the diagonal to −∞. Token t must not see tokens after it.",
    "Softmax each row. e^(−∞) = 0, so masked entries vanish and each row's remaining weights share 1 equally.",
    "Multiply weights (T×T) by values (T×2). Row t of the result is a weighted average of rows 0..t of the values.",
  ];
  const caption = h("p", { class: "widget-sub", "aria-live": "polite" });
  const mats = h("div", { class: "row", style: "align-items:flex-start;gap:1.4rem" });
  function wei() {
    const s = X.map((_, i) => X.map((_, j) => (useLearned ? learned[i][j] : 0)));
    if (stage >= 1) for (let i = 0; i < 4; i++) for (let j = i + 1; j < 4; j++) s[i][j] = -Infinity;
    if (stage >= 2) for (const r of s) { const m = Math.max(...r); let t = 0; for (let j = 0; j < 4; j++) { r[j] = Math.exp(r[j] - m); t += r[j]; } for (let j = 0; j < 4; j++) r[j] /= t; }
    return s;
  }
  const fmt = (x) => (x === -Infinity ? "−∞" : Number.isInteger(x) ? String(x) : x.toFixed(2));
  function table(title, M) {
    const t = h("table", { class: "matrix" });
    M.forEach((r) => t.append(h("tr", {}, ...r.map((x) => h("td", { text: fmt(x), style: x === -Infinity ? "color:var(--ink-3)" : "" })))));
    return h("div", {}, h("p", { class: "widget-sub", style: "margin:0 0 .2rem", text: title }), t);
  }
  function draw() {
    caption.textContent = stages[stage] + (useLearned && stage >= 2 ? " With learned scores the weights are no longer equal: each token decides how much to take from each earlier token. That is attention." : "");
    mats.innerHTML = "";
    const W = wei();
    mats.append(table(stage >= 2 ? "weights (T×T)" : "scores (T×T)", W));
    if (stage >= 3) {
      mats.append(table("values x (T×2)", X));
      const out = W.map((r) => [0, 1].map((c) => r.reduce((s, w, j) => s + w * X[j][c], 0)));
      mats.append(table("weights @ x (T×2)", out));
    }
    back.disabled = stage === 0; next.disabled = stage === 3;
  }
  const back = h("button", { class: "btn small ghost", type: "button", onclick: () => { stage--; draw(); } }, "Back");
  const next = h("button", { class: "btn small", type: "button", onclick: () => { stage++; draw(); } }, "Next step");
  const lbl = h("label", { style: "display:flex;gap:.4rem;align-items:center" }, h("input", { type: "checkbox", onchange: (e) => { useLearned = e.target.checked; draw(); } }), "Use learned scores instead of zeros");
  el.append(caption, mats, h("div", { class: "row" }, back, next, lbl));
  draw();
}

// ======================================================================================
// Real attention from the trained model
// ======================================================================================
async function attention(el) {
  head(el, "Attention inside the trained model", "Click any character. Highlighting shows how much that position attends to each earlier character, in the layer and head you choose.");
  const ta = h("textarea", { rows: 2, "aria-label": "Text to analyse" });
  ta.value = "ROMEO:\nBut soft! what light through yonder window breaks?";
  let layer = 0, headSel = "avg", sel = -1, att = null, chars = [];
  const lsel = select("Layer", [[0, "1"], [1, "2"], [2, "3"], [3, "4"]], 0, (v) => { layer = +v; paint(); });
  const hsel = select("Head", [["avg", "average of all heads"], [0, "1"], [1, "2"], [2, "3"], [3, "4"]], "avg", (v) => { headSel = v; paint(); });
  const text = h("div", { class: "gen-text", style: "min-height:3rem" });
  const caption = h("p", { class: "widget-sub", "aria-live": "polite" });
  const heat = h("div", { style: "overflow-x:auto" });
  el.append(ta, h("div", { class: "row" }, lsel, hsel), text, h("div", { class: "attn-legend" }, "less", h("i"), "more attention"), caption, heat);
  let model;
  try { model = await getModel(); } catch (e) { return modelError(el, e); }
  function weightsFor(q) {
    const rows = att[q][layer];
    if (headSel === "avg") { const out = new Float32Array(q + 1); rows.forEach((r) => r.forEach((x, i) => (out[i] += x / rows.length))); return out; }
    return rows[+headSel];
  }
  function run() {
    const ids = model.encode(ta.value).slice(0, model.cfg.block_size);
    chars = ids.map((i) => model.vocab[i]);
    model.reset();
    att = [];
    for (const id of ids) att.push(model.step(id, { attention: true }).attention);
    sel = Math.min(chars.length - 1, sel < 0 ? chars.length - 1 : sel);
    paint();
  }
  function paint() {
    text.innerHTML = "";
    if (!chars.length) { caption.textContent = "Type some text first."; return; }
    const w = weightsFor(sel);
    chars.forEach((c, i) => {
      const s = h("span", { class: "c" + (i === sel ? " sel" : ""), tabindex: 0, role: "button", "aria-label": `position ${i}, ${show(c)}` }, c);
      if (i <= sel && i !== sel) s.style.background = hlColor(w[i] * 2.2);
      if (i <= sel && w[i] * 2.2 > 0.5) s.style.color = "#1c2333";
      const pick = () => { sel = i; paint(); };
      s.addEventListener("click", pick);
      s.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); pick(); } });
      text.append(s);
    });
    const top = Array.from(w.keys()).sort((a, b) => w[b] - w[a]).slice(0, 3);
    caption.textContent = `Position ${sel} (“${show(chars[sel])}”), layer ${layer + 1}, ${headSel === "avg" ? "average of 4 heads" : "head " + (+headSel + 1)}: strongest attention goes to ` +
      top.map((i) => `“${show(chars[i])}” at ${i} (${pct(w[i])})`).join(", ") + ".";
    // heatmap (first 40 characters)
    const n = Math.min(chars.length, 40);
    const tbl = h("table", { class: "heat", "aria-label": "Attention heatmap: rows look at columns" });
    tbl.append(h("tr", {}, h("th", {}), ...chars.slice(0, n).map((c) => h("th", { text: show(c) }))));
    for (let q = 0; q < n; q++) {
      const wq = weightsFor(q);
      const tr = h("tr", {}, h("th", { text: show(chars[q]) }));
      for (let k = 0; k < n; k++) {
        const td = h("td");
        if (k <= q) { td.style.background = `color-mix(in oklab, var(--series-1) ${Math.round(Math.min(1, wq[k]) * 100)}%, var(--paper))`; td.title = `“${show(chars[q])}” → “${show(chars[k])}”: ${pct(wq[k])}`; }
        if (q === sel) td.style.outline = "1px solid var(--accent)";
        tr.append(td);
      }
      tbl.append(tr);
    }
    heat.innerHTML = "";
    heat.append(h("p", { class: "widget-sub", style: "margin:.6rem 0 .2rem", text: `The same weights as a matrix (first ${n} characters). Row = the character doing the looking; column = the character being looked at. The empty upper triangle is the causal mask.` }), tbl);
  }
  let tmr;
  ta.addEventListener("input", () => { clearTimeout(tmr); tmr = setTimeout(() => { sel = -1; run(); }, 250); });
  run();
}

// ======================================================================================
// Training timeline: loss curves + samples from the real training run
// ======================================================================================
async function timeline(el) {
  head(el, "Watch the model learn", "Loss curves and text samples from the real training run of the model in the Playground (same code as Lab 8, 0.8M parameters, trained on a laptop-class CPU).");
  let log;
  try { log = await fetch(ROOT + "models/shakespeare/training-log.json").then((r) => r.json()); }
  catch (e) { return modelError(el, e); }
  const ev = log.evals;
  const W = 640, H = 230, P = { l: 44, r: 58, t: 12, b: 30 };
  const maxStep = ev[ev.length - 1].step, maxL = 4.4, minL = 1.0;
  const X = (s) => P.l + (s / maxStep) * (W - P.l - P.r), Y = (v) => P.t + ((maxL - v) / (maxL - minL)) * (H - P.t - P.b);
  const svgNS = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(svgNS, "svg");
  svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
  svg.setAttribute("role", "img");
  svg.setAttribute("aria-label", `Training and validation loss over ${maxStep} steps; final validation loss ${ev[ev.length - 1].val.toFixed(2)}`);
  const add = (tag, attrs, text) => { const n = document.createElementNS(svgNS, tag); for (const k in attrs) n.setAttribute(k, attrs[k]); if (text != null) n.textContent = text; svg.append(n); return n; };
  for (const v of [1.5, 2, 2.5, 3, 3.5, 4]) {
    add("line", { x1: P.l, x2: W - P.r, y1: Y(v), y2: Y(v), stroke: "var(--rule)", "stroke-width": 1 });
    add("text", { x: P.l - 8, y: Y(v) + 4, "text-anchor": "end", fill: "var(--ink-3)", "font-size": 11, "font-family": "var(--mono)" }, v.toFixed(1));
  }
  for (let s = 0; s <= maxStep; s += 1000) add("text", { x: X(s), y: H - 10, "text-anchor": "middle", fill: "var(--ink-3)", "font-size": 11, "font-family": "var(--mono)" }, s === 0 ? "step 0" : s);
  const line = (key, color) => add("path", { d: ev.map((e, i) => (i ? "L" : "M") + X(e.step).toFixed(1) + "," + Y(e[key]).toFixed(1)).join(""), fill: "none", stroke: color, "stroke-width": 2, "stroke-linejoin": "round" });
  line("train", "var(--series-1)"); line("val", "var(--series-2)");
  const last = ev[ev.length - 1];
  add("text", { x: W - P.r + 6, y: Y(last.train) + 4, fill: "var(--ink-2)", "font-size": 11, "font-family": "var(--mono)" }, "train");
  add("text", { x: W - P.r + 6, y: Y(last.val) + 4, fill: "var(--ink-2)", "font-size": 11, "font-family": "var(--mono)" }, "val");
  const cross = add("line", { y1: P.t, y2: H - P.b, stroke: "var(--ink-3)", "stroke-dasharray": "3 3", visibility: "hidden" });
  const box = h("div", { class: "chart", style: "position:relative" }, svg);
  const tip = h("div", { class: "tooltip", style: "display:none" });
  box.append(tip);
  svg.addEventListener("pointermove", (e) => {
    const r = svg.getBoundingClientRect();
    const sx = ((e.clientX - r.left) / r.width) * W;
    const s = ((sx - P.l) / (W - P.l - P.r)) * maxStep;
    const near = ev.reduce((a, b) => (Math.abs(b.step - s) < Math.abs(a.step - s) ? b : a));
    cross.setAttribute("x1", X(near.step)); cross.setAttribute("x2", X(near.step)); cross.setAttribute("visibility", "visible");
    tip.style.display = "block";
    tip.style.left = (X(near.step) / W) * r.width + "px"; tip.style.top = (Y(near.val) / H) * r.height + "px";
    tip.textContent = `step ${near.step}: train ${near.train.toFixed(3)}, val ${near.val.toFixed(3)}`;
  });
  svg.addEventListener("pointerleave", () => { tip.style.display = "none"; cross.setAttribute("visibility", "hidden"); });
  const legend = h("div", { class: "legend" }, h("span", { style: "--c:var(--series-1)", text: "training loss" }), h("span", { style: "--c:var(--series-2)", text: "validation loss (text it never trains on)" }));
  const samples = log.samples;
  const sampleText = h("div", { class: "gen-text", style: "max-height:16rem" });
  const sampleCap = h("p", { class: "widget-sub", style: "margin:.8rem 0 .3rem" });
  const sl = slider("Training step of the sample", { min: 0, max: samples.length - 1, step: 1, value: samples.length - 1, fmt: (i) => samples[i].step }, (i) => drawSample(i));
  function drawSample(i) {
    const s = samples[i];
    const near = ev.reduce((a, b) => (Math.abs(b.step - s.step) < Math.abs(a.step - s.step) ? b : a));
    sampleCap.textContent = `Sample after ${s.step} steps (validation loss ≈ ${near.val.toFixed(2)}):`;
    sampleText.textContent = s.text;
  }
  el.append(legend, box, h("div", { class: "row" }, sl), sampleCap, sampleText);
  drawSample(samples.length - 1);
}

// ======================================================================================
// Parameter calculator
// ======================================================================================
function params(el) {
  head(el, "Count the parameters", "Every number the model learns. Change the shape and see where the parameters live.");
  const st = { V: 65, T: 128, L: 4, C: 128, H: 4, tie: false };
  const out = h("div");
  const presets = h("div", { class: "row" });
  const ctl = h("div", { class: "row" });
  const Vs = select("Vocabulary", [[65, "65 (our characters)"], [50257, "50,257 (GPT-2 BPE)"]], 65, (v) => { st.V = +v; draw(); });
  const Ts = select("Context (block_size)", [[64, "64"], [128, "128"], [256, "256"], [1024, "1024"], [2048, "2048"]], 128, (v) => { st.T = +v; draw(); });
  const Ls = slider("Layers", { min: 1, max: 48, step: 1, value: 4 }, (v) => { st.L = v; draw(); });
  const Cs = select("Embedding size", [64, 128, 192, 256, 384, 512, 768, 1024, 1280, 1600].map((c) => [c, String(c)]), 128, (v) => { st.C = +v; fixHeads(); draw(); });
  const Hs = select("Heads", [[4, "4"]], 4, (v) => { st.H = +v; draw(); });
  const tie = h("label", { style: "display:flex;gap:.4rem;align-items:center" }, h("input", { type: "checkbox", onchange: (e) => { st.tie = e.target.checked; draw(); } }), "Share embedding with output layer (GPT-2 does)");
  function fixHeads() {
    const opts = [1, 2, 4, 6, 8, 12, 16, 20, 25].filter((x) => st.C % x === 0);
    Hs.sel.innerHTML = ""; opts.forEach((o) => Hs.sel.append(h("option", { value: o, text: `${o} (head size ${st.C / o})` })));
    if (!opts.includes(st.H)) st.H = opts.includes(4) ? 4 : opts[0];
    Hs.sel.value = st.H;
  }
  function setPreset(p) {
    Object.assign(st, p); Vs.sel.value = st.V; Ts.sel.value = st.T; Ls.set(st.L); Cs.sel.value = st.C; fixHeads();
    tie.querySelector("input").checked = st.tie; draw();
  }
  presets.append(
    h("button", { class: "btn small ghost", type: "button", onclick: () => setPreset({ V: 65, T: 128, L: 4, C: 128, H: 4, tie: false }) }, "This course"),
    h("button", { class: "btn small ghost", type: "button", onclick: () => setPreset({ V: 65, T: 256, L: 6, C: 384, H: 6, tie: false }) }, "Bigger Shakespeare model"),
    h("button", { class: "btn small ghost", type: "button", onclick: () => setPreset({ V: 50257, T: 1024, L: 12, C: 768, H: 12, tie: true }) }, "GPT-2 small"),
    h("button", { class: "btn small ghost", type: "button", onclick: () => setPreset({ V: 50257, T: 1024, L: 48, C: 1600, H: 25, tie: true }) }, "GPT-2 XL"));
  ctl.append(Vs, Ts, Ls, Cs, Hs);
  const fmtN = (n) => n >= 1e9 ? (n / 1e9).toFixed(2) + "B" : n >= 1e6 ? (n / 1e6).toFixed(2) + "M" : n >= 1e3 ? (n / 1e3).toFixed(1) + "K" : String(n);
  function draw() {
    const { V, T, L, C, tie: tied } = st;
    const parts = [
      ["Token embedding table (V × C)", V * C],
      ["Position embedding table (T × C)", T * C],
      [`Attention, ${L} blocks (Q, K, V and output projection)`, L * (4 * C * C + C)],
      [`Feed-forward, ${L} blocks (C → 4C → C)`, L * (8 * C * C + 5 * C)],
      [`LayerNorms (2 per block + final)`, L * 4 * C + 2 * C],
      ["Output layer (C × V + bias)", tied ? 0 : C * V + V],
    ];
    const total = parts.reduce((s, p) => s + p[1], 0);
    out.innerHTML = "";
    const t = h("table", { class: "matrix", style: "width:100%" });
    parts.forEach(([n, v]) => t.append(h("tr", {}, h("td", { style: "text-align:left", text: n }), h("td", { text: v.toLocaleString() }), h("td", { text: total ? (100 * v / total).toFixed(1) + "%" : "" }))));
    t.append(h("tr", {}, h("td", { style: "text-align:left;font-weight:600", text: "Total" }), h("td", { style: "font-weight:600", text: total.toLocaleString() }), h("td", { text: "" })));
    out.append(h("p", { class: "widget-sub", style: "font-size:1.05rem;color:var(--ink)", html: `<b>${fmtN(total)}</b> parameters · ${(total * 4 / 1e6).toFixed(1)} MB as float32 · roughly ${(total * 16 / 1e9).toFixed(total * 16 > 1e9 ? 1 : 3)} GB of memory to train with AdamW (weights, gradients and two optimizer buffers)` }),
      h("div", { style: "overflow-x:auto" }, t));
    if (V === 50257 && L === 12 && C === 768 && tied) out.append(h("p", { class: "widget-sub", text: "GPT-2 small's official count is 124,439,808. The 27,648 difference is the bias GPT-2 adds to its query, key and value projections, which our model leaves out." }));
  }
  el.append(presets, ctl, h("div", { class: "row" }, tie), out);
  fixHeads(); draw();
}

// ======================================================================================
// Step-by-step sampler with the real model
// ======================================================================================
async function sampler(el, opts = {}) {
  head(el, opts.title || "Choose the next character yourself", opts.sub || "The bars are the model's probabilities for the next character. Sample one, take the most likely, or let it write.");
  const ta = h("textarea", { rows: 2, "aria-label": "Prompt" });
  ta.value = opts.prompt || "ROMEO:\nWhat light";
  let T = 1, K = 0, P = 1;
  const ctls = h("div", { class: "row" });
  if (!opts.simple) {
    ctls.append(slider("Temperature", { min: 0.1, max: 2, step: 0.05, value: 1, fmt: (v) => v.toFixed(2) }, (v) => { T = v; refresh(); }),
      slider("Top-k (0 = off)", { min: 0, max: 30, step: 1, value: 0 }, (v) => { K = v; refresh(); }),
      slider("Top-p", { min: 0.05, max: 1, step: 0.05, value: 1, fmt: (v) => v.toFixed(2) }, (v) => { P = v; refresh(); }));
  }
  const bars = h("div");
  const caption = h("p", { class: "widget-sub", "aria-live": "polite" });
  const btnS = h("button", { class: "btn small", type: "button" }, "Sample one character");
  const btnG = h("button", { class: "btn small ghost", type: "button" }, "Take the most likely");
  const btnW = h("button", { class: "btn small ghost", type: "button" }, "Write 120 more");
  el.append(ta, ctls, caption, bars, h("div", { class: "row" }, btnS, btnG, btnW));
  let model;
  try { model = await getModel(); } catch (e) { return modelError(el, e); }
  let probs = null, picked = -1;
  function refresh() {
    const ids = model.encode(ta.value);
    if (!ids.length) { caption.textContent = "Type a prompt using letters and punctuation."; bars.innerHTML = ""; return; }
    model.reset();
    const { logits } = model.feed(ids.slice(-model.cfg.block_size));
    probs = model.probabilities(logits, T, K, P);
    const kept = Array.from(probs).filter((x) => x > 0).length;
    caption.textContent = `After “…${ta.value.slice(-18).replace(/\n/g, "↵")}”, the model's top choices` + (opts.simple ? ":" : ` (${kept} of ${probs.length} characters still possible):`);
    renderBars(bars, topItems(probs, model.vocab, 10, picked));
    picked = -1;
  }
  function add(i) { picked = i; ta.value += model.vocab[i]; renderBars(bars, topItems(probs, model.vocab, 10, i)); setTimeout(refresh, reduceMotion ? 0 : 350); }
  btnS.addEventListener("click", () => { if (probs) add(MiniGPT.sample(probs)); });
  btnG.addEventListener("click", () => { if (probs) add(Array.from(probs.keys()).reduce((a, b) => (probs[b] > probs[a] ? b : a))); });
  btnW.addEventListener("click", async () => {
    btnW.disabled = true;
    await model.generate(ta.value, { maxNewTokens: 120, temperature: T, topK: K, topP: P, onToken: (info) => { ta.value += info.char; } });
    btnW.disabled = false; refresh();
  });
  let tmr;
  ta.addEventListener("input", () => { clearTimeout(tmr); tmr = setTimeout(refresh, 200); });
  refresh();
}

// ======================================================================================
// Home hero: the model writing live
// ======================================================================================
async function live(el) {
  const text = el.querySelector(".live-text");
  const next = el.querySelector(".live-next-bars");
  const btn = el.querySelector(".live-toggle");
  const status = el.querySelector(".live-status");
  let model;
  try { model = await getModel(); } catch (e) { status.textContent = "The model couldn't load. Reload to try again."; return; }
  status.textContent = `${(model.nParams / 1e6).toFixed(2)}M parameters, running in this tab`;
  let running = !reduceMotion, visible = true, ctrl = null;
  const caret = h("span", { class: "caret", "aria-hidden": "true" });
  const prompts = ["ROMEO:\n", "JULIET:\n", "KING RICHARD III:\n", "First Citizen:\n", "HAMLET:\n", "LADY MACBETH:\n"];
  let pi = 0;
  async function loop() {
    while (true) {
      if (!running || !visible) { await new Promise((r) => setTimeout(r, 250)); continue; }
      const prompt = prompts[pi++ % prompts.length];
      text.textContent = "";
      text.append(h("span", { class: "prompt", style: "font-weight:500", text: prompt }), caret);
      ctrl = new AbortController();
      let newest = null;
      await model.generate(prompt, {
        maxNewTokens: 420, temperature: 0.8, signal: ctrl.signal, delay: 32,
        onToken: (info) => {
          if (newest) newest.classList.remove("newest");
          newest = h("span", { class: "newest", text: info.char });
          caret.before(newest);
          renderBars(next, topItems(info.probs, model.vocab, 5, info.id));
          if (text.scrollHeight > text.clientHeight) text.scrollTop = text.scrollHeight;
          while (text.textContent.length > 700 && text.firstChild !== caret) text.firstChild.remove();
          return running && visible;
        },
      });
      if (running && visible) await new Promise((r) => setTimeout(r, 1500));
    }
  }
  btn.addEventListener("click", () => { running = !running; btn.textContent = running ? "Pause" : "Resume"; });
  btn.textContent = running ? "Pause" : "Start writing";
  new IntersectionObserver((es) => { visible = es[0].isIntersecting; }).observe(el);
  loop();
}

// ======================================================================================
// Playground
// ======================================================================================
async function playground(el) {
  const $ = (s) => el.querySelector(s);
  const out = $("#pg-out"), probsEl = $("#pg-probs"), whyEl = $("#pg-why"), card = $("#pg-card"), status = $("#pg-status");
  let T = 0.8, K = 0, P = 1, N = 400, layer = "avg", headSel = "avg";
  $("#pg-ctls").append(
    slider("Temperature", { min: 0.1, max: 2, step: 0.05, value: T, fmt: (v) => v.toFixed(2) }, (v) => (T = v)),
    slider("Top-k (0 = off)", { min: 0, max: 40, step: 1, value: 0 }, (v) => (K = v)),
    slider("Top-p", { min: 0.05, max: 1, step: 0.05, value: 1, fmt: (v) => v.toFixed(2) }, (v) => (P = v)),
    slider("Characters to write", { min: 50, max: 2000, step: 50, value: N }, (v) => (N = v)));
  $("#pg-attn-ctls").append(
    select("Layer", [["avg", "all layers (average)"], [0, "1"], [1, "2"], [2, "3"], [3, "4"]], "avg", (v) => { layer = v; if (sel >= 0) showWhy(sel); }),
    select("Head", [["avg", "all heads (average)"], [0, "1"], [1, "2"], [2, "3"], [3, "4"]], "avg", (v) => { headSel = v; if (sel >= 0) showWhy(sel); }));
  let model, steps = [], tokens = [], spans = [], sel = -1, ctrl = null, isCustom = false;
  async function useModel(m, label) {
    model = m;
    const c = m.cfg;
    card.innerHTML = "";
    const rows = [["Model", label], ["Parameters", m.nParams.toLocaleString()], ["Layers", c.n_layer], ["Heads per layer", c.n_head], ["Embedding size", c.n_embd], ["Context", `${c.block_size} characters`], ["Vocabulary", `${c.vocab_size} characters`]];
    rows.forEach(([a, b]) => card.append(h("dt", { text: a }), h("dd", { text: String(b) })));
    status.textContent = "";
    const lopts = [["avg", "all layers (average)"], ...Array.from({ length: c.n_layer }, (_, i) => [i, String(i + 1)])];
    const hopts = [["avg", "all heads (average)"], ...Array.from({ length: c.n_head }, (_, i) => [i, String(i + 1)])];
    const [ls, hs] = el.querySelectorAll("#pg-attn-ctls select");
    ls.innerHTML = ""; lopts.forEach(([v, t]) => ls.append(h("option", { value: v, text: t }))); layer = "avg";
    hs.innerHTML = ""; hopts.forEach(([v, t]) => hs.append(h("option", { value: v, text: t }))); headSel = "avg";
  }
  try { await useModel(await getModel(), "Course model, trained on Shakespeare"); } catch (e) { status.textContent = `The course model didn't load (${e.message}).`; }

  function weights(att) {
    if (!att) return null;
    const layers = layer === "avg" ? att : [att[+layer]];
    let out = null, n = 0;
    for (const L of layers) for (const [j, row] of L.entries()) {
      if (headSel !== "avg" && j !== +headSel) continue;
      if (!out) out = new Float32Array(row.length);
      row.forEach((x, i) => (out[i] += x)); n++;
    }
    out.forEach((x, i) => (out[i] = x / n));
    return out;
  }
  function showWhy(i) {
    sel = i;
    spans.forEach((s) => { s.classList.remove("sel"); s.style.background = ""; s.style.color = ""; });
    const st = steps[i - tokens.promptLen];
    if (!st) return;
    spans[i].classList.add("sel");
    renderBars(probsEl, topItems(st.probs, model.vocab, 10, st.id));
    const w = weights(st.attention);
    if (w) {
      let mx = 0; w.forEach((x) => (mx = Math.max(mx, x)));
      w.forEach((x, t) => { const a = st.attOffset + t; if (spans[a] && a !== i) { spans[a].style.background = hlColor(x / mx); if (x / mx > 0.5) spans[a].style.color = "#1c2333"; } });
    }
    whyEl.textContent = `Character ${i - tokens.promptLen + 1} of the output, “${show(st.char)}”, drawn with probability ${pct(st.probs[st.id])}. Highlighted: what the previous position attended to when these probabilities were computed (darker = more).`;
  }
  async function go() {
    if (!model) return;
    if (ctrl) ctrl.abort();
    ctrl = new AbortController();
    const prompt = model.decode(model.encode($("#pg-prompt").value));
    out.innerHTML = ""; steps = []; spans = []; sel = -1;
    tokens = { promptLen: Array.from(prompt).length };
    Array.from(prompt).forEach((c) => { const s = h("span", { class: "c prompt", text: c }); spans.push(s); out.append(s); });
    $("#pg-go").disabled = true; $("#pg-stop").disabled = false;
    const seedOn = $("#pg-seed").checked;
    const rand = seedOn ? mulberry32(+$("#pg-seedval").value || 1) : Math.random;
    const t0 = performance.now();
    await model.generate(prompt, {
      maxNewTokens: N, temperature: T, topK: K, topP: P, rand, attention: true, signal: ctrl.signal,
      onToken: (info) => {
        steps.push(info);
        const idx = spans.length;
        const s = h("span", { class: "c", tabindex: 0, text: info.char });
        s.addEventListener("click", () => showWhy(idx));
        s.addEventListener("keydown", (e) => { if (e.key === "Enter") showWhy(idx); });
        spans.push(s); out.append(s);
        if (steps.length % 8 === 0) out.scrollTop = out.scrollHeight;
        if (steps.length % 4 === 0) renderBars(probsEl, topItems(info.probs, model.vocab, 10, info.id));
      },
    });
    const dt = (performance.now() - t0) / 1000;
    status.textContent = `${steps.length} characters in ${dt.toFixed(1)} s (${(steps.length / dt).toFixed(0)} per second). Click any character to see why it was chosen.`;
    $("#pg-go").disabled = false; $("#pg-stop").disabled = true;
    if (steps.length) showWhy(spans.length - 1);
  }
  $("#pg-go").addEventListener("click", go);
  $("#pg-stop").addEventListener("click", () => ctrl && ctrl.abort());
  // load your own model
  $("#pg-load").addEventListener("click", async () => {
    const jf = $("#pg-json").files[0], bf = $("#pg-bin").files[0];
    if (!jf || !bf) { status.textContent = "Choose both files: model.json and weights.bin."; return; }
    try {
      const meta = JSON.parse(await jf.text());
      const m = new MiniGPT(meta, await bf.arrayBuffer());
      await useModel(m, "Your model (" + jf.name + ")"); isCustom = true;
      status.textContent = "Your model is loaded. Press Generate.";
    } catch (e) { status.textContent = `Couldn't load your model: ${e.message}`; }
  });
  $("#pg-reset").addEventListener("click", async () => { await useModel(await getModel(), "Course model, trained on Shakespeare"); isCustom = false; status.textContent = "Back to the course model."; });
}

// ======================================================================================
const REGISTRY = { tokenizer, bigram, softmax: softmaxWidget, graph, descent, "avg-matrix": avgMatrix, attention, timeline, params, sampler, live, playground };
for (const el of document.querySelectorAll("[data-widget]")) {
  const fn = REGISTRY[el.getAttribute("data-widget")];
  if (!fn) continue;
  let opts = {};
  try { opts = JSON.parse(el.getAttribute("data-opts") || "{}"); } catch (e) { /* ignore */ }
  try { fn(el, opts); } catch (e) { el.append(h("p", { class: "err", text: "This demo hit an error: " + e.message })); console.error(e); }
}
