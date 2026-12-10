lead: Your model is three megabytes of numbers and a few hundred lines of arithmetic. That's small enough to run in any browser, with no server and no API bill. Export the weights, rewrite the forward pass in JavaScript, check it against PyTorch, and put it on the web with Vercel.

:::goals
- Export a PyTorch model to a simple binary format, and explain that format
- Map every layer of your GPT to a few lines of plain JavaScript
- Verify a reimplementation against the original, number for number
- Run your model locally, then deploy it on Vercel
- Explain the project clearly in an interview
:::

## Why run it in the browser?

You could put the model behind a Python server and call it over HTTP. For a model this size, the browser is better:

- **No server to pay for or babysit.** Vercel serves static files from a global CDN, and its free Hobby plan covers personal projects.
- **Private and instant.** After a 3.3 MB download, text is generated on the visitor's own device, and nothing they type leaves it.
- **It works everywhere**, phones included.

The limit is size. Plain JavaScript on the CPU handles our 0.8M parameters easily. Running models with billions of parameters in a browser is possible, but it takes WebGPU and specialised libraries.

## The file format

Lab 8 already exported two files. `model.json` describes the model:

```json
{
  "format": "mini-gpt-v1",
  "config": {"vocab_size": 65, "block_size": 128, "n_layer": 4, "n_head": 4, "n_embd": 128, "dropout": 0.0},
  "vocab": ["\n", " ", "!", "$", "&", "'", ",", "-", ".", "3", ":", ";", "?", "A", "B", "..."],
  "tensors": [
    {"name": "token_embedding_table.weight", "shape": [65, 128], "offset": 0},
    {"name": "position_embedding_table.weight", "shape": [128, 128], "offset": 8320},
    {"name": "blocks.0.ln1.weight", "shape": [128], "offset": 24704},
    {"name": "blocks.0.ln1.bias", "shape": [128], "offset": 24832},
    {"name": "blocks.0.sa.heads.0.key.weight", "shape": [32, 128], "offset": 24960},
    "... 94 tensors in all ..."
  ]
}
```

`weights.bin` is nothing but the 824,897 parameters as 32-bit floats, back to back: 3,299,588 bytes, exactly 4 per parameter. Each tensor's `offset` says where its numbers start, counted in floats. The names are PyTorch's own paths to each parameter, so `blocks.0.sa.heads.0.key.weight` is "block 0, attention, head 0, key layer, weight".

Why not put the weights in JSON? Text would be several times bigger and slow to parse. Binary needs no parsing at all: JavaScript wraps the downloaded bytes in one `Float32Array`, and each tensor becomes a `subarray`, a view into the same memory with nothing copied.

```javascript
const flat = new Float32Array(arrayBuffer);            // all 824,897 numbers
for (const t of meta.tensors) {
  const n = t.shape.reduce((a, b) => a * b, 1);
  this.W[t.name] = flat.subarray(t.offset, t.offset + n);   // a view, not a copy
}
```

:::note[Byte order] side
`"<f4"` in the Python exporter means little-endian 32-bit float. Phones and laptops are little-endian too, so the bytes can be used as-is.
:::

## From PyTorch to JavaScript, line by line

Every operation in your model has a small JavaScript twin. This table is the whole of `gpt.js`:

| PyTorch | JavaScript |
|---|---|
| `token_embedding_table(idx)` | row `tokenId` of the table: `te[tokenId * C + i]` |
| `+ position_embedding_table(...)` | `+ pe[p * C + i]` for position `p` |
| `nn.Linear(in, out)` | `linear()`: `out[o] = b[o] + Σ W[o * in + i] · x[i]` |
| `nn.LayerNorm` | `layerNorm()`: mean, variance, normalise, scale and shift |
| `q @ k.transpose(-2, -1) * hs**-0.5` | a loop over the cached keys |
| `masked_fill(tril == 0, -inf)` | nothing: future keys aren't in the cache yet |
| `F.softmax` | `softmax()` |
| `wei @ v` | a weighted sum over the cached values |
| `torch.cat([h(x) for h in heads])` | each head writes its own slice of one array |
| `x = x + ...` | `x[i] += tmp[i]` |
| `nn.GELU(approximate="tanh")` | `gelu()`, the formula from module 7 |
| `lm_head` | one more `linear()`, giving 65 logits |

Here's `linear`, the function that does most of the work:

```javascript
// nn.Linear: W is stored row-major as (outDim, inDim), exactly as PyTorch keeps it
static linear(out, x, W, b, inDim, outDim) {
  for (let o = 0; o < outDim; o++) {
    let s = b ? b[o] : 0;
    const row = o * inDim;
    for (let i = 0; i < inDim; i++) s += W[row + i] * x[i];
    out[o] = s;
  }
}
```

There's one real difference in strategy. PyTorch processes all `T` positions at once as matrices, which suits training. The browser engine processes **one token at a time** and keeps every layer's keys and values in a **KV cache** (module 9), which suits generation: each new character costs a single position's work. That's what makes it about 2 to 5 milliseconds per character.

## Check it like an engineer

A reimplementation is only trustworthy once you've compared it with the original. Feed both the same prompt and compare the 65 logits they produce. The course's engine differs from PyTorch by at most 0.0000038, which is ordinary floating-point rounding: summing in a different order changes the last digits.

The starter kit automates this. `test.html` checks each function on inputs with known answers, then loads your model and compares its logits with PyTorch's numbers in `test.json`, which Lab 10 writes.

:::note[When the checks disagree] side tip
If every unit check passes but the whole model doesn't, compare intermediate values. Print the first few numbers after the embeddings, after block 0, and so on, in both Python and JavaScript. The first place they differ is where the bug is.
:::

## The starter kit

Download the kit from the [Deploy kit page](../kit/index.html). It's a folder you'll turn into your site:

| File | What it is |
|---|---|
| `index.html`, `app.js`, `style.css` | the web app: prompt, temperature, streaming text, the model's top choices |
| `gpt.js` | the engine, with six TODOs: `linear`, `layerNorm`, `gelu`, `softmax`, attention scores, attention output |
| `test.html`, `test.js` | the checks |
| `model/` | the course model and its `test.json`. Swap in your own three files from Lab 10. |

Each TODO in `gpt.js` explains which PyTorch line it mirrors. The steps:

1. **Serve the folder.** Browsers won't `fetch()` files opened straight from disk, so run a tiny web server in the folder: `python3 -m http.server 8000` (or `npx serve .`), and open `http://localhost:8000/test.html`.
2. **Fill in the TODOs**, reloading `test.html` after each one, until every check passes. The first check that says "Not yet" is always the next thing to work on.
3. **Swap in your model.** Copy `model.json`, `weights.bin` and `test.json` from Lab 10 into `model/`, and run the checks again.
4. **Open the app** at `http://localhost:8000/` and generate.

## Deploy on Vercel

The kit is a static site: plain files, no build step. Vercel serves it as-is.

**Option A: GitHub (recommended).** Create a new GitHub repository, for example `my-gpt`, and push the folder. On [vercel.com](https://vercel.com), choose **Add New → Project**, import the repository, leave the framework preset as **Other**, and deploy. Every later `git push` redeploys automatically, and your URL will look like `my-gpt.vercel.app`.

**Option B: the command line.** With Node installed, run `npm install -g vercel`, then `vercel` in the folder (it asks you to log in the first time and suggests sensible defaults), then `vercel --prod` to publish.

Then open the link on your phone. Your model, the one you wrote and trained, now runs on any device in the world.

:::callout[Deployed? Check these three things] key
The app says "Ready" and shows your parameter count. `/test.html` on the live URL passes every check. Generation works on your phone over mobile data.
:::

## Tell people about it

You built something most people only use. A short project description might read like this:

> Built a GPT-style language model from scratch in PyTorch: character tokenizer, token and position embeddings, 4 Transformer blocks with multi-head causal self-attention, pre-LayerNorm and GELU feed-forward layers, 0.8M parameters. Trained it on Tiny Shakespeare on a T4 GPU to a validation loss of about 1.5. Reimplemented inference in dependency-free JavaScript with a KV cache, verified against PyTorch to within 10⁻⁵, and deployed it on Vercel.

Be ready for the follow-up questions. Each one is answered somewhere in this course:

- Why divide attention scores by $\sqrt{d}$? (module 6)
- What problem do residual connections solve? (module 7)
- How did you notice overfitting, and what would you do about it? (module 8)
- What does temperature do, and does it change the model? (module 9)
- What does the KV cache store, and why is it valid? (module 9)
- How did you know your JavaScript was correct? (this module)

## Stretch goals

- **Never block the page:** move the model into a Web Worker so the interface stays smooth even on slow phones.
- **Shrink the download:** store the weights as 8-bit integers with one scale per row. That's 4× smaller, with a small loss in accuracy; measure how much with your checks.
- **A Java version:** port `step()` to Java and serve it from a Spring Boot endpoint, then compare its speed with the browser. It's the same arithmetic, in a language you use every day.
- **New text:** retrain on any public-domain book (Project Gutenberg has thousands) or your own writing. Only the vocabulary changes; the code doesn't.

:::lab[Lab 10: Export your weights] lab10-export 20
Write the exporter yourself, inspect the binary file, name your model, and generate `test.json`. Then download the three files and finish the starter kit, outside Colab.
:::

:::quiz
? Why store the weights as binary float32 rather than JSON?
- Browsers can't parse large JSON files
+ Binary is several times smaller and needs no parsing: a Float32Array can view the bytes directly
- JSON can't represent negative numbers
> 824,897 numbers as text would be several times bigger and slow to parse. As raw float32 they're exactly 4 bytes each, and `subarray` gives each tensor a zero-copy view.

? In `weights.bin`, what does a tensor's `offset` count?
+ Floats from the start of the file
- Bytes from the start of the file
- Tensors from the start of the file
> The exporter and `gpt.js` both count in floats; multiply by 4 to get bytes.

? Why doesn't the JavaScript engine need the causal mask?
- JavaScript can't represent minus infinity
+ It processes one token at a time, and the cache only holds earlier positions, so there's nothing in the future to mask
- The mask is built into the weights
> With a KV cache, when position p is processed, only keys 0..p exist. The masking happens by construction.

? Every unit check passes, but the whole model's logits differ from PyTorch. What's a good next step?
- Retrain the model
+ Compare intermediate values (after the embeddings, after each block) in both versions to find the first difference
- Increase the tolerance until the check passes
> Bisect the computation. The first intermediate value that disagrees points at the bug, often an index into a row-major array.

? Why do you need a local web server to test the kit?
- Vercel requires it
+ Browsers block `fetch()` from pages opened directly from disk, and the app fetches `model.json` and `weights.bin`
- JavaScript modules only run on port 8000
> Pages opened as `file://` can't fetch other files. Any static server (`python3 -m http.server`, `npx serve`) fixes it.
:::

:::recap
- The browser format is `model.json` (config, vocabulary, tensor names, shapes and offsets) plus `weights.bin` (raw little-endian float32).
- Every PyTorch layer maps to a short JavaScript loop. A KV cache makes generation one position's work per token.
- Trust a reimplementation only after comparing its outputs with the original's. The kit's checks do it for you.
- Serve the folder locally to test it, then deploy the static files on Vercel through GitHub or the CLI.
- You can now explain every line of a GPT, from tokenizer to deployment.
:::
