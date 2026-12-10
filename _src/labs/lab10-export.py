# %% [markdown]
# # Lab 10: Export your weights
#
# Companion to **Module 10: Ship it on Vercel** of *Build your own GPT*.
#
# You'll write the exporter that turns your PyTorch model into the two files the browser reads, check it byte by byte, and produce `test.json` so the starter kit can verify your JavaScript against PyTorch. A CPU is fine.
#
# You need `mygpt.pt` from Lab 8. No file to hand? Set `USE_COURSE_MODEL = True` to practise with the course model.

# %% [hidden]
#@title ▶ Run this first: the GPT classes and checks
import os, json, urllib.request, torch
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
        return logits, None

def load_exported(json_path, bin_path):
    meta = json.load(open(json_path))
    m = GPT(GPTConfig(**meta["config"]))
    flat = np.fromfile(bin_path, dtype="<f4")
    sd = m.state_dict()
    for t in meta["tensors"]:
        size = int(np.prod(t["shape"]))
        sd[t["name"]] = torch.from_numpy(flat[t["offset"]:t["offset"] + size].reshape(t["shape"]).copy())
    m.load_state_dict(sd)
    return m, meta

def check(cond, good="Correct!", bad="Not yet."):
    print(("✅ " + good) if cond else ("❌ " + bad))
    return bool(cond)
print("Ready.")

# %% [markdown]
# ## Load your model

# %%
USE_COURSE_MODEL = False

if not USE_COURSE_MODEL:
    if not os.path.exists("mygpt.pt"):
        try:
            from google.colab import files
            files.upload()               # choose mygpt.pt from Lab 8
        except ImportError:
            print("Not in Colab: put mygpt.pt next to this notebook.")
    if os.path.exists("mygpt.pt"):
        ckpt = torch.load("mygpt.pt", map_location="cpu")
        model = GPT(GPTConfig(**ckpt["config"]))
        model.load_state_dict(ckpt["model"])
        chars = ckpt["vocab"]
    else:
        print("No mygpt.pt found, so using the course model instead.")
        USE_COURSE_MODEL = True
if USE_COURSE_MODEL:
    base = "https://raw.githubusercontent.com/Hanee7419/career-switch-/llm-from-scratch/models/shakespeare/"
    os.makedirs("course", exist_ok=True)
    for f in ["model.json", "weights.bin"]:
        if not os.path.exists("course/" + f):
            urllib.request.urlretrieve(base + f, "course/" + f)
    model, meta0 = load_exported("course/model.json", "course/weights.bin")
    chars = meta0["vocab"]
model.eval()
stoi = {c: i for i, c in enumerate(chars)}
print(f"{sum(p.numel() for p in model.parameters()):,} parameters, config {asdict(model.cfg)}")

# %% [markdown]
# ## Exercise 1: write the exporter
# The browser engine expects:
# - **`weights.bin`**: every tensor in `model.state_dict()` (skip names ending in `.tril`, which are masks, not weights), converted to little-endian 32-bit floats (`.cpu().float().numpy().astype("<f4")`) and written back to back, in `state_dict` order.
# - **`model.json`**: `{"format": "mini-gpt-v1", "config": ..., "vocab": [...], "tensors": [...], "info": {...}}`, where each entry of `tensors` is `{"name": ..., "shape": [...], "offset": ...}` and `offset` counts **floats** (not bytes) from the start of `weights.bin`.
#
# `info` is free-form: the starter app shows `info["name"]` as its title and `info["val_loss"]` if present.

# %% [exercise]
def export_model(model, chars, out_dir=".", info=None):
    meta = {"format": "mini-gpt-v1", "config": asdict(model.cfg), "vocab": list(chars), "tensors": [], "info": info or {}}
    # your code: write weights.bin and fill meta["tensors"], then write model.json
    return meta

# %%
meta = export_model(model, chars, info={"name": "My GPT"})
ok = os.path.exists("weights.bin") and os.path.exists("model.json")
if ok:
    expected_bytes = 4 * sum(v.numel() for k, v in model.state_dict().items() if not k.endswith(".tril"))
    check(os.path.getsize("weights.bin") == expected_bytes, f"weights.bin is {expected_bytes:,} bytes: 4 per parameter", "Size mismatch: write every non-tril tensor as float32, once")
    m2, _ = load_exported("model.json", "weights.bin")
    probe = torch.tensor([[stoi[c] for c in "ROMEO:\nWhat light"]])
    with torch.no_grad():
        check(torch.allclose(model(probe)[0], m2(probe)[0], atol=1e-6), "a model rebuilt from your files predicts exactly the same", "Round trip failed: check names, shapes and offsets (offsets count floats)")
else:
    check(False, "", "export_model should write weights.bin and model.json")

# %% [solution]
#@title Solution
def export_model(model, chars, out_dir=".", info=None):
    meta = {"format": "mini-gpt-v1", "config": asdict(model.cfg), "vocab": list(chars), "tensors": [], "info": info or {}}
    offset = 0
    with open(f"{out_dir}/weights.bin", "wb") as f:
        for name, t in model.state_dict().items():
            if name.endswith(".tril"):
                continue
            arr = t.detach().cpu().float().contiguous().numpy().astype("<f4")
            meta["tensors"].append({"name": name, "shape": list(arr.shape), "offset": offset})
            f.write(arr.tobytes())
            offset += arr.size
    with open(f"{out_dir}/model.json", "w") as f:
        json.dump(meta, f)
    return meta

# %% [markdown]
# ## Look inside the files
# The browser sees nothing but this list and a long run of floats. Each name is the path PyTorch gave the parameter; `gpt.js` looks tensors up by exactly these names.

# %%
meta = json.load(open("model.json"))
for t in meta["tensors"][:8]:
    print(f'{t["name"]:45s} shape {str(t["shape"]):12s} starts at float {t["offset"]:,}')
print("...", len(meta["tensors"]), "tensors in total")
flat = np.fromfile("weights.bin", dtype="<f4")
first = meta["tensors"][0]
print("\nfirst 5 floats of", first["name"], "in weights.bin:", flat[:5])
print("same numbers in PyTorch:                         ", model.state_dict()[first["name"]].flatten()[:5].numpy())

# %% [markdown]
# ## Exercise 2: name your model and record its score
# Re-export with an `info` that has your model's name, and, if you know it, its best validation loss from Lab 8 (a float such as `1.54`). Both show up in your app.

# %% [exercise]
my_name = "My GPT"       # your model's name
my_val_loss = None       # e.g. 1.54
meta = export_model(model, chars, info={"name": my_name, **({"val_loss": my_val_loss} if my_val_loss else {})})

# %%
check(json.load(open("model.json"))["info"].get("name") == my_name, f"model.json now carries the name {my_name!r}", "Pass info={'name': ...} to export_model")

# %% [solution]
#@title Solution (an example)
my_name = "Bard-0.8M"
my_val_loss = 1.54
meta = export_model(model, chars, info={"name": my_name, "val_loss": my_val_loss})

# %% [markdown]
# ## Write test.json
# The starter kit's `test.html` compares your JavaScript with these numbers: PyTorch's logits at the last position for three prompts.

# %%
prompts = ["ROMEO:\n", "First Citizen:\nBefore we proceed", "To be, or not to be"]
test = {"prompts": prompts, "logits": []}
with torch.no_grad():
    for p in prompts:
        lg = model(torch.tensor([[stoi[c] for c in p]]))[0][0, -1]
        test["logits"].append([round(x, 6) for x in lg.tolist()])
json.dump(test, open("test.json", "w"))
check(len(test["logits"]) == 3 and len(test["logits"][0]) == len(chars), "test.json written", "")

# %% [markdown]
# ## Download the three files
# Put them in the starter kit's `model/` folder, replacing the course model's.

# %%
for f in ["model.json", "weights.bin", "test.json"]:
    print(f, os.path.getsize(f), "bytes")
try:
    from google.colab import files
    for f in ["model.json", "weights.bin", "test.json"]:
        files.download(f)
except ImportError:
    print("Not in Colab: the files are in the current folder.")

# %% [markdown]
# ## Done
# Back to the lesson: finish `gpt.js`, run the checks, and deploy.
