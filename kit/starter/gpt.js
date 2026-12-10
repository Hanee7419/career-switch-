// gpt.js: run your GPT in the browser with plain JavaScript.
//
// This is the STARTER version: six pieces are left for you, marked TODO 1 to TODO 6.
// Open test.html (through a local server, see README.md) to check each one as you go.
// Every TODO mirrors a PyTorch line you already wrote in the course; the comments say which.
//
// Files it reads (written by export_model() in Lab 8 / Lab 10):
//   model/model.json   config, vocabulary, and where each tensor lives in weights.bin
//   model/weights.bin  every weight as little-endian float32, back to back

export class MiniGPT {
  static async load(baseUrl) {
    const base = baseUrl.endsWith("/") ? baseUrl : baseUrl + "/";
    const [meta, buf] = await Promise.all([
      fetch(base + "model.json").then((r) => {
        if (!r.ok) throw new Error(`Couldn't load ${base}model.json (HTTP ${r.status})`);
        return r.json();
      }),
      fetch(base + "weights.bin").then((r) => {
        if (!r.ok) throw new Error(`Couldn't load ${base}weights.bin (HTTP ${r.status})`);
        return r.arrayBuffer();
      }),
    ]);
    return new MiniGPT(meta, buf);
  }

  constructor(meta, arrayBuffer) {
    this.meta = meta;
    this.cfg = meta.config;
    this.vocab = meta.vocab;
    this.stoi = new Map(this.vocab.map((ch, i) => [ch, i]));
    // One flat array of every weight; each tensor is a view (subarray) into it, no copying.
    const flat = new Float32Array(arrayBuffer);
    this.nParams = flat.length;
    this.W = {};
    for (const t of meta.tensors) {
      const n = t.shape.reduce((a, b) => a * b, 1);
      if (t.offset + n > flat.length) throw new Error(`weights.bin is too short for ${t.name}`);
      this.W[t.name] = flat.subarray(t.offset, t.offset + n);
    }
    const { n_embd: C, n_head: H, block_size: T, vocab_size: V, n_layer: L } = this.cfg;
    this.hs = C / H;
    this.x = new Float32Array(C);
    this.h = new Float32Array(C);
    this.att = new Float32Array(C);
    this.tmp = new Float32Array(C);
    this.q = new Float32Array(this.hs);
    this.mlp = new Float32Array(4 * C);
    this.scores = new Float32Array(T);
    this.logits = new Float32Array(V);
    // KV cache: for every layer and head, room for block_size keys and values
    this.kCache = [];
    this.vCache = [];
    for (let l = 0; l < L; l++) {
      this.kCache.push(Array.from({ length: H }, () => new Float32Array(T * this.hs)));
      this.vCache.push(Array.from({ length: H }, () => new Float32Array(T * this.hs)));
    }
    this.reset();
  }

  reset() {
    this.pos = 0;
    this.history = [];
  }

  encode(text) {
    const ids = [];
    for (const ch of text) if (this.stoi.has(ch)) ids.push(this.stoi.get(ch));
    return ids;
  }

  decode(ids) {
    return ids.map((i) => this.vocab[i]).join("");
  }

  // ---------------------------------------------------------------------------------------
  // TODO 1: nn.Linear.  out[o] = b[o] + sum over i of W[o, i] * x[i]
  // W is stored row-major with shape (outDim, inDim), so W[o, i] is W[o * inDim + i].
  // b may be null (our query/key/value layers have no bias): then treat it as 0.
  static linear(out, x, W, b, inDim, outDim) {
    throw new Error("TODO 1: implement MiniGPT.linear in gpt.js");
  }

  // TODO 2: nn.LayerNorm over n numbers, with eps = 1e-5.
  // mean = average of x; variance = average of (x - mean)^2 (divide by n, not n - 1);
  // out[i] = (x[i] - mean) / sqrt(variance + 1e-5) * g[i] + b[i]
  static layerNorm(out, x, g, b, n) {
    throw new Error("TODO 2: implement MiniGPT.layerNorm in gpt.js");
  }

  // TODO 3: nn.GELU(approximate="tanh") for one number:
  // 0.5 * x * (1 + tanh(sqrt(2/pi) * (x + 0.044715 * x^3))),  sqrt(2/pi) = 0.7978845608028654
  static gelu(x) {
    throw new Error("TODO 3: implement MiniGPT.gelu in gpt.js");
  }

  // TODO 4: softmax of the first n entries of arr, IN PLACE, and return arr.
  // Subtract the max before Math.exp so big numbers don't overflow.
  static softmax(arr, n) {
    throw new Error("TODO 4: implement MiniGPT.softmax in gpt.js");
  }
  // ---------------------------------------------------------------------------------------

  // Feed one token at position this.pos; returns the logits for the next token.
  step(tokenId) {
    const { n_embd: C, n_head: H, n_layer: L, vocab_size: V, block_size: T } = this.cfg;
    if (this.pos >= T) throw new Error("context is full; call reset()");
    const hs = this.hs, W = this.W, p = this.pos;
    const x = this.x, h = this.h, att = this.att, tmp = this.tmp, q = this.q;

    // token embedding + position embedding (PyTorch: tok_emb + pos_emb)
    const te = W["token_embedding_table.weight"], pe = W["position_embedding_table.weight"];
    for (let i = 0; i < C; i++) x[i] = te[tokenId * C + i] + pe[p * C + i];

    const scale = 1 / Math.sqrt(hs);
    for (let l = 0; l < L; l++) {
      const pre = `blocks.${l}.`;
      // ---- x = x + proj(concat(heads(ln1(x)))) ----
      MiniGPT.layerNorm(h, x, W[pre + "ln1.weight"], W[pre + "ln1.bias"], C);
      for (let j = 0; j < H; j++) {
        const hp = `${pre}sa.heads.${j}.`;
        const K = this.kCache[l][j], Vc = this.vCache[l][j];
        // this token's query; its key and value go straight into the cache at slot p
        MiniGPT.linear(q, h, W[hp + "query.weight"], null, C, hs);
        MiniGPT.linear(K.subarray(p * hs, (p + 1) * hs), h, W[hp + "key.weight"], null, C, hs);
        MiniGPT.linear(Vc.subarray(p * hs, (p + 1) * hs), h, W[hp + "value.weight"], null, C, hs);
        const sc = this.scores;

        // TODO 5: attention scores against every cached key, t = 0..p:
        //   sc[t] = (sum over i of q[i] * K[t * hs + i]) * scale
        // (PyTorch: wei = q @ k.transpose(-2, -1) * k.shape[-1] ** -0.5. No mask needed:
        //  future positions aren't in the cache yet.)

        // TODO 6: softmax over sc[0..p] (use MiniGPT.softmax(sc, p + 1)), then for each i < hs:
        //   att[j * hs + i] = sum over t = 0..p of sc[t] * Vc[t * hs + i]
        // (PyTorch: out = wei @ v; this head's output goes into its own slice of att.)

        throw new Error("TODO 5 and 6: attention inside step() in gpt.js (delete this line when done)");
      }
      MiniGPT.linear(tmp, att, W[pre + "sa.proj.weight"], W[pre + "sa.proj.bias"], C, C);
      for (let i = 0; i < C; i++) x[i] += tmp[i];

      // ---- x = x + ffwd(ln2(x)):  Linear(C, 4C) -> GELU -> Linear(4C, C) ----
      MiniGPT.layerNorm(h, x, W[pre + "ln2.weight"], W[pre + "ln2.bias"], C);
      MiniGPT.linear(this.mlp, h, W[pre + "ffwd.net.0.weight"], W[pre + "ffwd.net.0.bias"], C, 4 * C);
      for (let i = 0; i < 4 * C; i++) this.mlp[i] = MiniGPT.gelu(this.mlp[i]);
      MiniGPT.linear(tmp, this.mlp, W[pre + "ffwd.net.2.weight"], W[pre + "ffwd.net.2.bias"], 4 * C, C);
      for (let i = 0; i < C; i++) x[i] += tmp[i];
    }

    // final LayerNorm, then the output layer: one logit per vocabulary entry
    MiniGPT.layerNorm(h, x, W["ln_f.weight"], W["ln_f.bias"], C);
    MiniGPT.linear(this.logits, h, W["lm_head.weight"], W["lm_head.bias"], C, V);
    this.pos++;
    this.history.push(tokenId);
    return this.logits;
  }

  // Feed a list of token IDs; returns the logits after the last one.
  feed(ids) {
    let logits = null;
    for (const id of ids) {
      this.ensureRoom();
      logits = this.step(id);
    }
    return logits;
  }

  // When the context is full, keep the latest 3/4 of it and rebuild the cache.
  ensureRoom() {
    const T = this.cfg.block_size;
    if (this.pos < T) return;
    const keep = this.history.slice(-Math.floor((T * 3) / 4));
    this.reset();
    for (const id of keep) this.step(id);
  }

  // Temperature, then optional top-k, then softmax (module 9).
  probabilities(logits, temperature = 1.0, topK = 0) {
    const V = logits.length;
    const p = new Float32Array(V);
    const t = Math.max(temperature, 1e-4);
    for (let i = 0; i < V; i++) p[i] = logits[i] / t;
    if (topK > 0 && topK < V) {
      const cutoff = Array.from(p).sort((a, b) => b - a)[topK - 1];
      for (let i = 0; i < V; i++) if (p[i] < cutoff) p[i] = -Infinity;
    }
    return MiniGPT.softmax(p, V);
  }

  static sample(probs, rand = Math.random) {
    const r = rand();
    let c = 0;
    for (let i = 0; i < probs.length; i++) {
      c += probs[i];
      if (r < c) return i;
    }
    return probs.length - 1;
  }

  // Generate after a prompt; onToken(char, probs) is called for each new character.
  // Return false from onToken to stop early.
  async generate(prompt, { maxNewTokens = 300, temperature = 0.8, topK = 0, onToken, signal } = {}) {
    this.reset();
    let ids = this.encode(prompt);
    if (ids.length === 0) ids = [this.stoi.get("\n") ?? 0];
    let logits = this.feed(ids.slice(-this.cfg.block_size));
    const out = [];
    for (let n = 0; n < maxNewTokens; n++) {
      if (signal && signal.aborted) break;
      const probs = this.probabilities(logits, temperature, topK);
      const next = MiniGPT.sample(probs);
      out.push(next);
      this.ensureRoom();
      logits = this.step(next);
      if (onToken && onToken(this.vocab[next], probs) === false) break;
      if (n % 3 === 2) await new Promise((r) => setTimeout(r, 0));   // let the page repaint
    }
    return this.decode(out);
  }
}
