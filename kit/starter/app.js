// The app: load the model, generate on click, stream characters into the page.
import { MiniGPT } from "./gpt.js";

const $ = (id) => document.getElementById(id);
const status = $("status"), out = $("out"), bars = $("bars");
const show = (c) => (c === " " ? "␣" : c === "\n" ? "↵" : c);
let model = null, ctrl = null;

for (const [id, digits] of [["temp", 2], ["len", 0]]) {
  $(id).addEventListener("input", () => ($(id + "-out").textContent = (+$(id).value).toFixed(digits)));
}

function drawBars(probs, picked) {
  const top = Array.from(probs.keys()).sort((a, b) => probs[b] - probs[a]).slice(0, 5);
  if (!top.includes(picked)) top.push(picked);
  const max = probs[top[0]];
  bars.innerHTML = "";
  for (const i of top) {
    const row = document.createElement("div");
    row.className = "bar" + (i === picked ? " picked" : "");
    row.innerHTML = `<span></span><i style="width:${(100 * probs[i]) / max}%"></i><span>${(100 * probs[i]).toFixed(1)}%</span>`;
    row.firstChild.textContent = show(model.vocab[i]);
    bars.append(row);
  }
}

async function generate() {
  if (ctrl) ctrl.abort();
  ctrl = new AbortController();
  const prompt = model.decode(model.encode($("prompt").value));
  out.innerHTML = "";
  const p = document.createElement("span");
  p.className = "prompt";
  p.textContent = prompt;
  out.append(p);
  $("go").disabled = true;
  $("stop").disabled = false;
  status.className = "";
  status.textContent = "Writing…";
  let last = null, count = 0;
  const t0 = performance.now();
  try {
    await model.generate(prompt, {
      maxNewTokens: +$("len").value,
      temperature: +$("temp").value,
      signal: ctrl.signal,
      onToken: (ch, probs) => {
        if (last) last.className = "";
        last = document.createElement("span");
        last.className = "new";
        last.textContent = ch;
        out.append(last);
        count++;
        drawBars(probs, model.stoi.get(ch));
      },
    });
    const s = (performance.now() - t0) / 1000;
    status.textContent = `${count} characters in ${s.toFixed(1)} s.`;
  } catch (e) {
    status.className = "error";
    status.textContent = e.message.startsWith("TODO")
      ? `gpt.js isn't finished yet (${e.message}). Open test.html to see what's left.`
      : `Something went wrong: ${e.message}`;
  }
  $("go").disabled = false;
  $("stop").disabled = true;
}

$("go").addEventListener("click", generate);
$("stop").addEventListener("click", () => ctrl && ctrl.abort());

try {
  model = await MiniGPT.load("model/");
  const c = model.cfg;
  const info = model.meta.info || {};
  if (info.name) {
    $("title").textContent = info.name;
    document.title = info.name;
  }
  $("stats").textContent = `${model.nParams.toLocaleString()} parameters · ${c.n_layer} layers · ${c.n_head} heads · ` +
    `${c.n_embd}-number embeddings · ${c.block_size}-character context` + (info.val_loss ? ` · validation loss ${info.val_loss.toFixed(3)}` : "");
  status.textContent = "Ready.";
  $("go").disabled = false;
} catch (e) {
  status.className = "error";
  status.textContent = `${e.message}. Serve this folder over http (see README.md); opening index.html directly doesn't allow fetch().`;
}
