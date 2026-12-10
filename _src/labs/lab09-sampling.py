# %% [markdown]
# # Lab 9: Sampling
#
# Companion to **Module 9: Make it talk** of *Build your own GPT*.
#
# Load a trained model, then implement temperature, top-k and top-p sampling yourself. A CPU is fine for this lab.

# %% [hidden]
#@title ▶ Run this first: the GPT classes from Lab 8, plus loaders and checks
import os, json, math, urllib.request, torch
import numpy as np
import torch.nn as nn
from torch.nn import functional as F
from dataclasses import dataclass, asdict

@dataclass
class GPTConfig:
    vocab_size: int = 65
    block_size: int = 128
    n_layer: int = 4
    n_head: int = 4
    n_embd: int = 128
    dropout: float = 0.0

class Head(nn.Module):
    def __init__(self, cfg, head_size):
        super().__init__()
        self.key = nn.Linear(cfg.n_embd, head_size, bias=False)
        self.query = nn.Linear(cfg.n_embd, head_size, bias=False)
        self.value = nn.Linear(cfg.n_embd, head_size, bias=False)
        self.register_buffer("tril", torch.tril(torch.ones(cfg.block_size, cfg.block_size)))
        self.dropout = nn.Dropout(cfg.dropout)
    def forward(self, x):
        B, T, C = x.shape
        k, q = self.key(x), self.query(x)
        wei = q @ k.transpose(-2, -1) * k.shape[-1] ** -0.5
        wei = wei.masked_fill(self.tril[:T, :T] == 0, float("-inf"))
        return self.dropout(F.softmax(wei, dim=-1)) @ self.value(x)

class MultiHeadAttention(nn.Module):
    def __init__(self, cfg):
        super().__init__()
        hs = cfg.n_embd // cfg.n_head
        self.heads = nn.ModuleList([Head(cfg, hs) for _ in range(cfg.n_head)])
        self.proj = nn.Linear(hs * cfg.n_head, cfg.n_embd)
        self.dropout = nn.Dropout(cfg.dropout)
    def forward(self, x):
        return self.dropout(self.proj(torch.cat([h(x) for h in self.heads], dim=-1)))

class FeedForward(nn.Module):
    def __init__(self, cfg):
        super().__init__()
        self.net = nn.Sequential(nn.Linear(cfg.n_embd, 4 * cfg.n_embd), nn.GELU(approximate="tanh"),
                                 nn.Linear(4 * cfg.n_embd, cfg.n_embd), nn.Dropout(cfg.dropout))
    def forward(self, x):
        return self.net(x)

class Block(nn.Module):
    def __init__(self, cfg):
        super().__init__()
        self.ln1 = nn.LayerNorm(cfg.n_embd); self.sa = MultiHeadAttention(cfg)
        self.ln2 = nn.LayerNorm(cfg.n_embd); self.ffwd = FeedForward(cfg)
    def forward(self, x):
        x = x + self.sa(self.ln1(x))
        return x + self.ffwd(self.ln2(x))

class GPT(nn.Module):
    def __init__(self, cfg):
        super().__init__()
        self.cfg = cfg
        self.token_embedding_table = nn.Embedding(cfg.vocab_size, cfg.n_embd)
        self.position_embedding_table = nn.Embedding(cfg.block_size, cfg.n_embd)
        self.blocks = nn.Sequential(*[Block(cfg) for _ in range(cfg.n_layer)])
        self.ln_f = nn.LayerNorm(cfg.n_embd)
        self.lm_head = nn.Linear(cfg.n_embd, cfg.vocab_size)
    def forward(self, idx, targets=None):
        B, T = idx.shape
        x = self.token_embedding_table(idx) + self.position_embedding_table(torch.arange(T, device=idx.device))
        logits = self.lm_head(self.ln_f(self.blocks(x)))
        loss = None if targets is None else F.cross_entropy(logits.view(B * T, -1), targets.view(B * T))
        return logits, loss

def load_exported(json_path, bin_path):
    meta = json.load(open(json_path))
    m = GPT(GPTConfig(**meta["config"]))
    flat = np.fromfile(bin_path, dtype="<f4")
    sd = m.state_dict()
    for t in meta["tensors"]:
        size = int(np.prod(t["shape"]))
        sd[t["name"]] = torch.from_numpy(flat[t["offset"]:t["offset"] + size].reshape(t["shape"]).copy())
    m.load_state_dict(sd)
    return m, meta["vocab"]

def check(cond, good="Correct!", bad="Not yet."):
    print(("✅ " + good) if cond else ("❌ " + bad))
    return bool(cond)

def _ref_probs(logits, temperature=1.0, top_k=None, top_p=None):
    z = logits / temperature
    if top_k is not None:
        v, _ = torch.topk(z, top_k); z = z.masked_fill(z < v[-1], float("-inf"))
    p = F.softmax(z, dim=-1)
    if top_p is not None:
        sp, order = p.sort(descending=True)
        keep = sp.cumsum(-1) - sp < top_p
        sp = sp * keep
        p = torch.zeros_like(p).scatter(-1, order, sp)
        p = p / p.sum()
    return p

DATA = ["https://raw.githubusercontent.com/karpathy/char-rnn/master/data/tinyshakespeare/input.txt",
        "https://raw.githubusercontent.com/Hanee7419/career-switch-/llm-from-scratch/data/input.txt"]
if not os.path.exists("input.txt"):
    for u in DATA:
        try:
            urllib.request.urlretrieve(u, "input.txt"); break
        except Exception as e:
            print("Retrying from a backup copy:", e)
print("Ready.")

# %% [markdown]
# ## Load a model
# - **Your model:** set `USE_MY_MODEL = True`, run the cell, and upload `mygpt.pt` from Lab 8.
# - **The course model:** leave it `False` to download the Playground model from GitHub.

# %%
USE_MY_MODEL = False

if USE_MY_MODEL:
    if not os.path.exists("mygpt.pt"):
        from google.colab import files
        files.upload()                     # choose mygpt.pt
    ckpt = torch.load("mygpt.pt", map_location="cpu")
    model = GPT(GPTConfig(**ckpt["config"]))
    model.load_state_dict(ckpt["model"])
    vocab = ckpt["vocab"]
else:
    base = "https://raw.githubusercontent.com/Hanee7419/career-switch-/llm-from-scratch/models/shakespeare/"
    for f in ["model.json", "weights.bin"]:
        if not os.path.exists(f):
            urllib.request.urlretrieve(base + f, f)
    model, vocab = load_exported("model.json", "weights.bin")
model.eval()
stoi = {c: i for i, c in enumerate(vocab)}; itos = {i: c for i, c in enumerate(vocab)}
encode = lambda s: [stoi[c] for c in s]
decode = lambda l: "".join(itos[i] for i in l)
print(f"Loaded a model with {sum(p.numel() for p in model.parameters()):,} parameters")

@torch.no_grad()
def last_logits(text):
    """The model's logits for the character after `text` (1-D tensor of size vocab_size)."""
    idx = torch.tensor([encode(text)[-model.cfg.block_size:]])
    return model(idx)[0][0, -1]

# %% [markdown]
# ## Exercise 1: from logits to probabilities, with all three knobs
# Write `next_token_probs(logits, temperature=1.0, top_k=None, top_p=None)` for a 1-D `logits` tensor:
# 1. divide by `temperature`;
# 2. if `top_k` is set, set every logit below the k-th largest to `-inf` (`torch.topk`);
# 3. softmax;
# 4. if `top_p` is set, sort the probabilities in descending order, keep a token while the sum of the tokens **before** it is `< top_p`, zero the rest, put them back in their original order (`scatter`), and renormalise.

# %% [exercise]
def next_token_probs(logits, temperature=1.0, top_k=None, top_p=None):
    return None  # your code

# %%
lg = last_logits("ROMEO:\n")
cases = [dict(), dict(temperature=0.5), dict(temperature=1.7), dict(top_k=3), dict(top_p=0.9), dict(temperature=1.3, top_k=10, top_p=0.8)]
ok = True
for c in cases:
    mine = next_token_probs(lg, **c)
    good = mine is not None and torch.allclose(mine, _ref_probs(lg, **c), atol=1e-6)
    if not good:
        print("   differs for", c)
    ok &= good
check(ok, "all six settings match", "Work through the steps in order; check the top-p rule keeps the token that crosses the line")
if ok:
    print("top_k=3 keeps", int((next_token_probs(lg, top_k=3) > 0).sum()), "tokens; top_p=0.9 keeps", int((next_token_probs(lg, top_p=0.9) > 0).sum()))

# %% [solution]
#@title Solution
def next_token_probs(logits, temperature=1.0, top_k=None, top_p=None):
    z = logits / temperature
    if top_k is not None:
        v, _ = torch.topk(z, top_k)
        z = z.masked_fill(z < v[-1], float("-inf"))
    p = F.softmax(z, dim=-1)
    if top_p is not None:
        sorted_p, order = p.sort(descending=True)
        keep = sorted_p.cumsum(dim=-1) - sorted_p < top_p
        sorted_p = sorted_p * keep
        p = torch.zeros_like(p).scatter(-1, order, sorted_p)
        p = p / p.sum()
    return p

# %% [markdown]
# ## Exercise 2: your own generate
# Write `generate(prompt, n, seed=0, **knobs)`: starting from the prompt, `n` times: get `last_logits` of the text so far, turn them into probabilities with your function, draw one token with `torch.multinomial(probs, 1, generator=g)`, and append its character. Return the whole text.

# %% [exercise]
def generate(prompt, n, seed=0, **knobs):
    g = torch.Generator().manual_seed(seed)
    text = prompt
    # your loop here
    return text

# %%
out = generate("ROMEO:\n", 200, seed=1, temperature=0.8)
check(isinstance(out, str) and len(out) == len("ROMEO:\n") + 200, "200 new characters", "Append one character per step, n times")
check(generate("ROMEO:\n", 50, seed=7) == generate("ROMEO:\n", 50, seed=7), "the same seed gives the same text", "Draw with generator=g so the seed controls the randomness")
print(out)

# %% [solution]
#@title Solution
def generate(prompt, n, seed=0, **knobs):
    g = torch.Generator().manual_seed(seed)
    text = prompt
    for _ in range(n):
        probs = next_token_probs(last_logits(text), **knobs)
        ix = torch.multinomial(probs, 1, generator=g).item()
        text += itos[ix]
    return text

# %% [markdown]
# ## Exercise 3: catch greedy decoding looping
# Write `greedy(prompt, n)`, which always appends the single most likely character (`argmax`). Generate 400 characters and look at the output. Then run the check, which counts how often the same 30-character chunk appears more than once.

# %% [exercise]
def greedy(prompt, n):
    text = prompt
    # your loop here
    return text

# %%
g_out = greedy("ROMEO:\n", 400)
print(g_out)
chunks = [g_out[i:i + 30] for i in range(len(g_out) - 30)]
repeats = len(chunks) - len(set(chunks))
s_out = generate("ROMEO:\n", 400, seed=3, temperature=1.0)
s_chunks = [s_out[i:i + 30] for i in range(len(s_out) - 30)]
print(f"repeated 30-character chunks: greedy {repeats}, sampling {len(s_chunks) - len(set(s_chunks))}")
check(len(g_out) == len("ROMEO:\n") + 400 and repeats > 0, "greedy decoding repeats itself", "greedy should append itos[last_logits(text).argmax().item()] each step")

# %% [solution]
#@title Solution
def greedy(prompt, n):
    text = prompt
    for _ in range(n):
        text += itos[last_logits(text).argmax().item()]
    return text

# %% [markdown]
# ## Exercise 4: what temperature does to the loss
# Score the same 64 validation chunks with the logits divided by each temperature. Fill in the one line that computes `loss`. Which temperature scores best, and why isn't it necessarily exactly 1.0? (The lesson discusses this.)

# %% [exercise]
text_all = open("input.txt", encoding="utf-8").read()
val = torch.tensor(encode(text_all[int(0.9 * len(text_all)):]))
torch.manual_seed(0)
T_ctx = model.cfg.block_size
ix = torch.randint(len(val) - T_ctx - 1, (64,))
X = torch.stack([val[i:i + T_ctx] for i in ix]); Y = torch.stack([val[i + 1:i + T_ctx + 1] for i in ix])
with torch.no_grad():
    logits = model(X)[0]
results = {}
for temp in [0.5, 0.8, 1.0, 1.2, 1.5]:
    loss = None  # your code: cross-entropy of (logits / temp) against Y
    results[temp] = loss
    print(f"T = {temp}: val loss {loss if loss is None else round(loss, 3)}")

# %%
vals = [v for v in results.values() if v is not None]
check(len(vals) == 5 and results[0.5] > results[1.0] and results[1.5] > min(vals),
      "far from 1, temperature always hurts the loss: it changes style, not knowledge",
      "loss = F.cross_entropy((logits / temp).view(-1, logits.shape[-1]), Y.view(-1)).item()")

# %% [solution]
#@title Solution
results = {}
for temp in [0.5, 0.8, 1.0, 1.2, 1.5]:
    loss = F.cross_entropy((logits / temp).view(-1, logits.shape[-1]), Y.view(-1)).item()
    results[temp] = loss
    print(f"T = {temp}: val loss {loss:.3f}")

# %% [markdown]
# ## Stretch goal: find your favourite settings
# Generate a few samples with different combinations and read them. Many people like something around `temperature=0.8, top_p=0.9`. Which settings do you think write the best Shakespeare?

# %%
for knobs in [dict(temperature=0.6), dict(temperature=0.8, top_p=0.9), dict(temperature=1.2, top_k=5), dict(temperature=1.5, top_p=0.8)]:
    print("=====", knobs)
    print(generate("JULIET:\n", 180, seed=11, **knobs))

# %% [markdown]
# ## Done
# Next module: export your model and run it in a browser, with a KV cache, on your own Vercel site.
