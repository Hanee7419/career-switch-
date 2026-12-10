// gpt.js: run a mini-GPT in the browser with plain JavaScript, no libraries.
// It reads the two files the course's export_model() writes:
//   model.json   config, vocabulary, and where each tensor lives in weights.bin
//   weights.bin  every weight as little-endian float32, back to back
//
// The math mirrors the PyTorch model in the course line by line, with a KV cache so that
// generating each new character only processes that one character.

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
    if (!meta || !meta.config || !meta.tensors) throw new Error("model.json is missing config or tensors");
    this.meta = meta;
    this.cfg = meta.config;
    this.vocab = meta.vocab;
    this.stoi = new Map(this.vocab.map((ch, i) => [ch, i]));
    const flat = new Float32Array(arrayBuffer);
    this.nParams = flat.length;
    this.W = {};
    for (const t of meta.tensors) {
      const n = t.shape.reduce((a, b) => a * b, 1);
      if (t.offset + n > flat.length) throw new Error(`weights.bin is too short for ${t.name}`);
      this.W[t.name] = flat.subarray(t.offset, t.offset + n);
    }
    const need = ["token_embedding_table.weight", "position_embedding_table.weight", "ln_f.weight", "lm_head.weight"];
    for (const k of need) if (!this.W[k]) throw new Error(`model.json has no tensor named ${k}`);

    const { n_embd: C, n_head: H, block_size: T, vocab_size: V, n_layer: L } = this.cfg;
    this.hs = C / H;
    // scratch buffers, allocated once
    this.x = new Float32Array(C);
    this.h = new Float32Array(C);
    this.att = new Float32Array(C);
    this.tmp = new Float32Array(C);
    this.q = new Float32Array(this.hs);
    this.mlp = new Float32Array(4 * C);
    this.scores = new Float32Array(T);
    this.logits = new Float32Array(V);
    this.kCache = [];
    this.vCache = [];
    for (let l = 0; l < L; l++) {
      this.kCache.push(Array.from({ length: H }, () => new Float32Array(T * this.hs)));
      this.vCache.push(Array.from({ length: H }, () => new Float32Array(T * this.hs)));
    }
    this.reset();
  }

  reset() {
    this.pos = 0;      // how many tokens are in the KV cache
    this.history = []; // token ids currently in the cache
    this.offset = 0;   // how many earlier tokens have slid out of the window
  }

  encode(text) {
    const ids = [];
    for (const ch of text) if (this.stoi.has(ch)) ids.push(this.stoi.get(ch));
    return ids;
  }

  decode(ids) {
    return ids.map((i) => this.vocab[i]).join("");
  }

  // ---------- building blocks (same math as the PyTorch layers) ----------

  // nn.Linear: out[o] = b[o] + sum_i W[o, i] * x[i], with W stored row-major as (out, in)
  static linear(out, x, W, b, inDim, outDim) {
    for (let o = 0; o < outDim; o++) {
      let s = b ? b[o] : 0;
      const row = o * inDim;
      for (let i = 0; i < inDim; i++) s += W[row + i] * x[i];
      out[o] = s;
    }
  }

  // nn.LayerNorm: normalise to mean 0 / variance 1, then scale by g and shift by b
  static layerNorm(out, x, g, b, n) {
    let mean = 0;
    for (let i = 0; i < n; i++) mean += x[i];
    mean /= n;
    let v = 0;
    for (let i = 0; i < n; i++) v += (x[i] - mean) * (x[i] - mean);
    const inv = 1 / Math.sqrt(v / n + 1e-5);
    for (let i = 0; i < n; i++) out[i] = (x[i] - mean) * inv * g[i] + b[i];
  }

  // nn.GELU(approximate="tanh")
  static gelu(x) {
    return 0.5 * x * (1 + Math.tanh(0.7978845608028654 * (x + 0.044715 * x * x * x)));
  }

  static softmax(arr, n) {
    let max = -Infinity;
    for (let i = 0; i < n; i++) if (arr[i] > max) max = arr[i];
    let sum = 0;
    for (let i = 0; i < n; i++) {
      arr[i] = Math.exp(arr[i] - max);
      sum += arr[i];
    }
    for (let i = 0; i < n; i++) arr[i] /= sum;
    return arr;
  }

  // ---------- one forward step: feed one token, get logits for the next ----------
  // Pass { attention: true } to also get every head's attention weights for this position.
  step(tokenId, opts = {}) {
    const { n_embd: C, n_head: H, n_layer: L, vocab_size: V, block_size: T } = this.cfg;
    if (this.pos >= T) throw new Error("context is full; call reset() or use generate()");
    const hs = this.hs, W = this.W, p = this.pos;
    const x = this.x, h = this.h, att = this.att, tmp = this.tmp, q = this.q;
    const recorded = opts.attention ? [] : null;

    // token embedding + position embedding
    const te = W["token_embedding_table.weight"], pe = W["position_embedding_table.weight"];
    for (let i = 0; i < C; i++) x[i] = te[tokenId * C + i] + pe[p * C + i];

    const scale = 1 / Math.sqrt(hs);
    for (let l = 0; l < L; l++) {
      const pre = `blocks.${l}.`;
      // ---- attention: x = x + proj(concat(heads(ln1(x)))) ----
      MiniGPT.layerNorm(h, x, W[pre + "ln1.weight"], W[pre + "ln1.bias"], C);
      const layerAtt = recorded ? [] : null;
      for (let j = 0; j < H; j++) {
        const hp = `${pre}sa.heads.${j}.`;
        const K = this.kCache[l][j], Vc = this.vCache[l][j];
        // this token's query, key and value
        MiniGPT.linear(q, h, W[hp + "query.weight"], null, C, hs);
        MiniGPT.linear(K.subarray(p * hs, (p + 1) * hs), h, W[hp + "key.weight"], null, C, hs);
        MiniGPT.linear(Vc.subarray(p * hs, (p + 1) * hs), h, W[hp + "value.weight"], null, C, hs);
        // scores against every key so far (positions 0..p); future positions don't exist yet
        const sc = this.scores;
        for (let t = 0; t <= p; t++) {
          let s = 0;
          for (let i = 0; i < hs; i++) s += q[i] * K[t * hs + i];
          sc[t] = s * scale;
        }
        MiniGPT.softmax(sc, p + 1);
        if (layerAtt) layerAtt.push(Float32Array.from(sc.subarray(0, p + 1)));
        // weighted sum of values, written into this head's slice of att
        for (let i = 0; i < hs; i++) {
          let s = 0;
          for (let t = 0; t <= p; t++) s += sc[t] * Vc[t * hs + i];
          att[j * hs + i] = s;
        }
      }
      if (recorded) recorded.push(layerAtt);
      MiniGPT.linear(tmp, att, W[pre + "sa.proj.weight"], W[pre + "sa.proj.bias"], C, C);
      for (let i = 0; i < C; i++) x[i] += tmp[i];

      // ---- feed-forward: x = x + W2 gelu(W1 ln2(x)) ----
      MiniGPT.layerNorm(h, x, W[pre + "ln2.weight"], W[pre + "ln2.bias"], C);
      MiniGPT.linear(this.mlp, h, W[pre + "ffwd.net.0.weight"], W[pre + "ffwd.net.0.bias"], C, 4 * C);
      for (let i = 0; i < 4 * C; i++) this.mlp[i] = MiniGPT.gelu(this.mlp[i]);
      MiniGPT.linear(tmp, this.mlp, W[pre + "ffwd.net.2.weight"], W[pre + "ffwd.net.2.bias"], 4 * C, C);
      for (let i = 0; i < C; i++) x[i] += tmp[i];
    }

    // final layer norm, then project to one score (logit) per vocabulary entry
    MiniGPT.layerNorm(h, x, W["ln_f.weight"], W["ln_f.bias"], C);
    MiniGPT.linear(this.logits, h, W["lm_head.weight"], W["lm_head.bias"], C, V);

    this.pos++;
    this.history.push(tokenId);
    return { logits: this.logits, attention: recorded };
  }

  // Feed a whole prompt; returns logits after its last token (and per-token attention if asked).
  feed(ids, opts = {}) {
    let out = null;
    const atts = [];
    for (const id of ids) {
      this.ensureRoom();
      out = this.step(id, opts);
      if (opts.attention) atts.push(out.attention);
    }
    return { logits: out ? out.logits : null, attention: atts };
  }

  // When the context window is full, keep the most recent 3/4 and rebuild the cache.
  // (The model has only learned positions 0..block_size-1, so it can't see further back.)
  ensureRoom() {
    const T = this.cfg.block_size;
    if (this.pos < T) return;
    const keep = this.history.slice(-Math.floor((T * 3) / 4));
    const dropped = this.history.length - keep.length + this.offset;
    this.reset();
    this.offset = dropped;
    for (const id of keep) this.step(id);
  }

  // Turn logits into probabilities: divide by temperature, optionally keep only the top k,
  // optionally keep only the smallest set whose probabilities add up to top_p.
  probabilities(logits, temperature = 1.0, topK = 0, topP = 1.0) {
    const V = logits.length;
    const p = new Float32Array(V);
    const t = Math.max(temperature, 1e-4);
    for (let i = 0; i < V; i++) p[i] = logits[i] / t;
    if (topK > 0 && topK < V) {
      const sorted = Array.from(p).sort((a, b) => b - a);
      const cutoff = sorted[topK - 1];
      for (let i = 0; i < V; i++) if (p[i] < cutoff) p[i] = -Infinity;
    }
    MiniGPT.softmax(p, V);
    if (topP < 1) {
      const order = Array.from(p.keys()).sort((a, b) => p[b] - p[a]);
      let cum = 0, cut = V;
      for (let r = 0; r < V; r++) { cum += p[order[r]]; if (cum >= topP) { cut = r + 1; break; } }
      let kept = 0;
      for (let r = 0; r < V; r++) { if (r >= cut) p[order[r]] = 0; else kept += p[order[r]]; }
      for (let i = 0; i < V; i++) p[i] /= kept;
    }
    return p;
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

  // Generate text after a prompt. onToken(info) is called for every new character;
  // return false from it to stop early. Yields to the browser between characters.
  // info.probs are the probabilities this character was drawn from; info.attention is what the
  // previous position attended to while producing them (attention[layer][head][t]), where cache
  // slot t holds token number info.attOffset + t of the full sequence (prompt + generated).
  async generate(prompt, { maxNewTokens = 300, temperature = 0.8, topK = 0, topP = 1.0, onToken, rand, attention = false, signal, delay = 0 } = {}) {
    this.reset();
    let ids = this.encode(prompt);
    if (ids.length === 0) ids = [this.stoi.get("\n") ?? 0];
    const start = Math.max(0, ids.length - this.cfg.block_size);
    let lastAtt = null, attOffset = start;
    for (const id of ids.slice(start)) {
      const r = this.step(id, { attention });
      lastAtt = r.attention;
    }
    this.offset = start;
    let logits = this.logits;
    const out = [];
    for (let n = 0; n < maxNewTokens; n++) {
      if (signal && signal.aborted) break;
      const probs = this.probabilities(logits, temperature, topK, topP);
      const next = MiniGPT.sample(probs, rand || Math.random);
      out.push(next);
      const info = { id: next, char: this.vocab[next], probs, index: n, attention: lastAtt, attOffset };
      this.ensureRoom();
      const res = this.step(next, { attention });
      lastAtt = res.attention;
      attOffset = this.offset;
      logits = res.logits;
      if (onToken && onToken(info) === false) break;
      if (delay > 0) await new Promise((r) => setTimeout(r, delay));
      else if (n % 4 === 3) await new Promise((r) => setTimeout(r, 0));
    }
    return this.decode(out);
  }
}

// Small seeded random number generator so a demo can be replayed exactly.
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
