# %% [markdown]
# # Lab 8: Train your GPT
#
# Companion to **Module 8: Assemble and train your GPT** of *Build your own GPT*.
#
# **First: Runtime → Change runtime type → T4 GPU → Save.** (It also works on a CPU, just much slower.)
#
# You'll assemble the `GPT` class, check it, train it, read the loss curves, generate text, and save and export your model for the browser.

# %% [hidden]
#@title ▶ Run this first: GPU check, data, tokenizer, and your blocks from Lab 7
import os, math, json, time, urllib.request, torch
import torch.nn as nn
from torch.nn import functional as F
from dataclasses import dataclass, asdict

device = "cuda" if torch.cuda.is_available() else "cpu"
print("Device:", device, "(" + torch.cuda.get_device_name(0) + ")" if device == "cuda" else "(no GPU: training will be slow. Runtime → Change runtime type → T4 GPU)")

URLS = ["https://raw.githubusercontent.com/karpathy/char-rnn/master/data/tinyshakespeare/input.txt",
        "https://raw.githubusercontent.com/Hanee7419/career-switch-/llm-from-scratch/data/input.txt"]
if not os.path.exists("input.txt"):
    for u in URLS:
        try:
            urllib.request.urlretrieve(u, "input.txt"); break
        except Exception as e:
            print("Retrying from a backup copy:", e)
text = open("input.txt", encoding="utf-8").read()
chars = sorted(set(text)); vocab_size = len(chars)
stoi = {ch: i for i, ch in enumerate(chars)}; itos = {i: ch for i, ch in enumerate(chars)}
encode = lambda s: [stoi[c] for c in s]
decode = lambda l: "".join(itos[i] for i in l)
data = torch.tensor(encode(text), dtype=torch.long)
n = int(0.9 * len(data)); train_data, val_data = data[:n], data[n:]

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
        wei = self.dropout(F.softmax(wei, dim=-1))
        return wei @ self.value(x)

class MultiHeadAttention(nn.Module):
    def __init__(self, cfg):
        super().__init__()
        head_size = cfg.n_embd // cfg.n_head
        self.heads = nn.ModuleList([Head(cfg, head_size) for _ in range(cfg.n_head)])
        self.proj = nn.Linear(head_size * cfg.n_head, cfg.n_embd)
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

def check(cond, good="Correct!", bad="Not yet."):
    print(("✅ " + good) if cond else ("❌ " + bad))
    return bool(cond)
torch.manual_seed(1337)
print(f"Ready: {len(text):,} characters, vocabulary {vocab_size}")

# %% [markdown]
# ## Exercise 1: the GPT class
# Fill in `__init__` and `forward` (the lesson walks through both). `_init_weights` and `generate` are given.
# - `__init__`: token embedding `(vocab_size, n_embd)`, position embedding `(block_size, n_embd)`, `self.blocks = nn.Sequential(*[Block(cfg) for _ in range(cfg.n_layer)])`, `self.ln_f`, `self.lm_head`, then `self.apply(self._init_weights)`.
# - `forward`: embeddings → blocks → `ln_f` → `lm_head`, plus the cross-entropy loss when `targets` is given. Create positions with `torch.arange(T, device=idx.device)`.

# %% [exercise]
class GPT(nn.Module):
    def __init__(self, cfg):
        super().__init__()
        self.cfg = cfg
        # your code: the five layers, then self.apply(self._init_weights)

    def _init_weights(self, module):
        if isinstance(module, nn.Linear):
            torch.nn.init.normal_(module.weight, mean=0.0, std=0.02)
            if module.bias is not None:
                torch.nn.init.zeros_(module.bias)
        elif isinstance(module, nn.Embedding):
            torch.nn.init.normal_(module.weight, mean=0.0, std=0.02)

    def forward(self, idx, targets=None):
        B, T = idx.shape
        logits, loss = None, None  # your code
        return logits, loss

    @torch.no_grad()
    def generate(self, idx, max_new_tokens, temperature=1.0, top_k=None):
        for _ in range(max_new_tokens):
            idx_cond = idx[:, -self.cfg.block_size:]
            logits, _ = self(idx_cond)
            logits = logits[:, -1, :] / temperature
            if top_k is not None:
                v, _ = torch.topk(logits, min(top_k, logits.size(-1)))
                logits[logits < v[:, [-1]]] = -float("inf")
            probs = F.softmax(logits, dim=-1)
            idx = torch.cat((idx, torch.multinomial(probs, num_samples=1)), dim=1)
        return idx

# %%
torch.manual_seed(1337)
m = GPT(GPTConfig(vocab_size=vocab_size))
npar = sum(p.numel() for p in m.parameters())
check(npar == 824897, "824,897 parameters, exactly the course model", f"Expected 824,897 parameters, found {npar:,}. Check the layer sizes.")
xb = torch.randint(0, vocab_size, (4, 128)); yb = torch.randint(0, vocab_size, (4, 128))
lg, ls = m(xb, yb)
check(lg is not None and tuple(lg.shape) == (4, 128, vocab_size), "logits (B, T, vocab_size)", "forward should return logits of shape (B, T, vocab_size)")
check(ls is not None and abs(ls.item() - math.log(vocab_size)) < 0.1, f"starting loss {ls.item():.3f} ≈ ln 65 = 4.174: an honest 'I don't know'" if ls is not None else "",
      "With targets, return F.cross_entropy(logits.view(B*T, V), targets.view(B*T)); did you call self.apply(self._init_weights)?")

# %% [solution]
#@title Solution
class GPT(nn.Module):
    def __init__(self, cfg):
        super().__init__()
        self.cfg = cfg
        self.token_embedding_table = nn.Embedding(cfg.vocab_size, cfg.n_embd)
        self.position_embedding_table = nn.Embedding(cfg.block_size, cfg.n_embd)
        self.blocks = nn.Sequential(*[Block(cfg) for _ in range(cfg.n_layer)])
        self.ln_f = nn.LayerNorm(cfg.n_embd)
        self.lm_head = nn.Linear(cfg.n_embd, cfg.vocab_size)
        self.apply(self._init_weights)

    def _init_weights(self, module):
        if isinstance(module, nn.Linear):
            torch.nn.init.normal_(module.weight, mean=0.0, std=0.02)
            if module.bias is not None:
                torch.nn.init.zeros_(module.bias)
        elif isinstance(module, nn.Embedding):
            torch.nn.init.normal_(module.weight, mean=0.0, std=0.02)

    def forward(self, idx, targets=None):
        B, T = idx.shape
        tok_emb = self.token_embedding_table(idx)
        pos_emb = self.position_embedding_table(torch.arange(T, device=idx.device))
        x = self.blocks(tok_emb + pos_emb)
        logits = self.lm_head(self.ln_f(x))
        loss = None
        if targets is not None:
            B, T, V = logits.shape
            loss = F.cross_entropy(logits.view(B * T, V), targets.view(B * T))
        return logits, loss

    @torch.no_grad()
    def generate(self, idx, max_new_tokens, temperature=1.0, top_k=None):
        for _ in range(max_new_tokens):
            idx_cond = idx[:, -self.cfg.block_size:]
            logits, _ = self(idx_cond)
            logits = logits[:, -1, :] / temperature
            if top_k is not None:
                v, _ = torch.topk(logits, min(top_k, logits.size(-1)))
                logits[logits < v[:, [-1]]] = -float("inf")
            probs = F.softmax(logits, dim=-1)
            idx = torch.cat((idx, torch.multinomial(probs, num_samples=1)), dim=1)
        return idx

# %% [markdown]
# ## Exercise 2: train
# The hyperparameters, batching, evaluation and checkpointing are set up for you. Fill in the four-line training step at the bottom of the loop (you've written it twice before). Then run the cell. On a T4 it takes a few minutes; on a CPU about half an hour.

# %% [exercise]
batch_size = 32
block_size = 128
max_iters = 5000
eval_interval = 250
eval_iters = 40
learning_rate = 1e-3

def get_batch(split):
    d = train_data if split == "train" else val_data
    ix = torch.randint(len(d) - block_size, (batch_size,))
    x = torch.stack([d[i:i + block_size] for i in ix])
    y = torch.stack([d[i + 1:i + block_size + 1] for i in ix])
    return x.to(device), y.to(device)

@torch.no_grad()
def estimate_loss():
    out = {}
    model.eval()
    for split in ["train", "val"]:
        losses = torch.zeros(eval_iters)
        for k in range(eval_iters):
            X, Y = get_batch(split)
            losses[k] = model(X, Y)[1].item()
        out[split] = losses.mean().item()
    model.train()
    return out

torch.manual_seed(1337)
cfg = GPTConfig(vocab_size=vocab_size, block_size=block_size)
model = GPT(cfg).to(device)
optimizer = torch.optim.AdamW(model.parameters(), lr=learning_rate)
history, best_val, t0 = [], float("inf"), time.time()
for it in range(max_iters + 1):
    if it % eval_interval == 0 or it == max_iters:
        losses = estimate_loss()
        history.append((it, losses["train"], losses["val"]))
        print(f"step {it:5d}: train {losses['train']:.4f}, val {losses['val']:.4f}  ({time.time() - t0:.0f}s)")
        if losses["val"] < best_val:
            best_val = losses["val"]
            torch.save(model.state_dict(), "best.pt")
    if it == max_iters:
        break
    xb, yb = get_batch("train")
    # your code: forward (get the loss), zero the gradients, backward, step

# %% [solution]
#@title Solution: the four lines
    # (inside the loop)
    # _, loss = model(xb, yb)
    # optimizer.zero_grad(set_to_none=True)
    # loss.backward()
    # optimizer.step()
torch.manual_seed(1337)
model = GPT(cfg).to(device)
optimizer = torch.optim.AdamW(model.parameters(), lr=learning_rate)
history, best_val, t0 = [], float("inf"), time.time()
for it in range(max_iters + 1):
    if it % eval_interval == 0 or it == max_iters:
        losses = estimate_loss()
        history.append((it, losses["train"], losses["val"]))
        print(f"step {it:5d}: train {losses['train']:.4f}, val {losses['val']:.4f}  ({time.time() - t0:.0f}s)")
        if losses["val"] < best_val:
            best_val = losses["val"]
            torch.save(model.state_dict(), "best.pt")
    if it == max_iters:
        break
    xb, yb = get_batch("train")
    _, loss = model(xb, yb)
    optimizer.zero_grad(set_to_none=True)
    loss.backward()
    optimizer.step()

# %%
check(history[-1][2] < history[0][2] - 1.0, f"validation loss went from {history[0][2]:.2f} to {history[-1][2]:.2f}; best {best_val:.3f}",
      "The loss barely moved. Is the training step there: forward, zero_grad, backward, step?")
model.load_state_dict(torch.load("best.pt"))   # keep the best-validation weights
print("Loaded the best checkpoint (validation loss %.4f)" % best_val)

# %% [markdown]
# ## Read your curves
# Where does the gap between training and validation start to open? Compare with the curves in the lesson.

# %%
import matplotlib.pyplot as plt
steps = [h[0] for h in history]
plt.figure(figsize=(7, 3.5))
plt.plot(steps, [h[1] for h in history], label="train", color="#257de0", linewidth=2)
plt.plot(steps, [h[2] for h in history], label="validation", color="#f47230", linewidth=2)
plt.xlabel("step"); plt.ylabel("loss"); plt.title("Your GPT's training run"); plt.legend(); plt.grid(alpha=0.3)
plt.show()

# %% [markdown]
# ## Your model writes
# Generate from a newline, then from your own prompt. Try different temperatures (module 9 explains them).

# %%
model.eval()
ctx = torch.tensor([[stoi["\n"]]], device=device)
print(decode(model.generate(ctx, 500, temperature=0.8)[0].tolist()))

# %%
prompt = "ROMEO:\n"
ctx = torch.tensor([encode(prompt)], device=device)
print(decode(model.generate(ctx, 300, temperature=0.8)[0].tolist()))

# %% [markdown]
# ## Save your model
# Colab forgets everything when the session ends. Download `mygpt.pt`, and optionally copy it to Google Drive.

# %%
torch.save({"model": model.state_dict(), "config": asdict(model.cfg), "vocab": chars}, "mygpt.pt")
print("saved mygpt.pt", os.path.getsize("mygpt.pt") // 1024, "KB")
try:
    from google.colab import files
    files.download("mygpt.pt")
except ImportError:
    print("Not running in Colab: mygpt.pt is in the current folder.")
# Optional, to keep it in Google Drive:
# from google.colab import drive; drive.mount('/content/drive'); import shutil; shutil.copy("mygpt.pt", "/content/drive/MyDrive/mygpt.pt")

# %% [markdown]
# ## Export for the browser
# Module 10 runs your model in JavaScript. This writes the two files it needs:
# - `model.json`: the config, the vocabulary, and where each tensor sits in the weights file
# - `weights.bin`: every parameter as raw 32-bit floats, back to back
#
# Then it reads them back and checks they give the same predictions. Load both files in the course **Playground → Run your own model** to try your model in the browser right away.

# %%
def export_model(model, chars, out_dir="."):
    sd = {k: v for k, v in model.state_dict().items() if not k.endswith(".tril")}   # masks aren't weights
    meta = {"format": "mini-gpt-v1", "config": asdict(model.cfg), "vocab": list(chars), "tensors": []}
    offset = 0
    with open(f"{out_dir}/weights.bin", "wb") as f:
        for name, t in sd.items():
            arr = t.detach().cpu().float().contiguous().numpy().astype("<f4")   # little-endian float32
            meta["tensors"].append({"name": name, "shape": list(arr.shape), "offset": offset})
            f.write(arr.tobytes())
            offset += arr.size
    with open(f"{out_dir}/model.json", "w") as f:
        json.dump(meta, f)
    return meta

def load_exported(json_path, bin_path):
    import numpy as np
    meta = json.load(open(json_path))
    m = GPT(GPTConfig(**meta["config"]))
    flat = np.fromfile(bin_path, dtype="<f4")
    sd = m.state_dict()
    for t in meta["tensors"]:
        size = int(np.prod(t["shape"]))
        sd[t["name"]] = torch.from_numpy(flat[t["offset"]:t["offset"] + size].reshape(t["shape"]).copy())
    m.load_state_dict(sd)
    return m, meta["vocab"]

meta = export_model(model, chars)
print(len(meta["tensors"]), "tensors,", os.path.getsize("weights.bin") // 1024, "KB of weights")
m2, _ = load_exported("model.json", "weights.bin")
m2.eval()
probe = torch.tensor([encode("ROMEO:\nWhat light")])
with torch.no_grad():
    same = torch.allclose(model.cpu()(probe)[0], m2(probe)[0], atol=1e-5)
model.to(device)
check(same, "the exported files reproduce your model exactly", "Round trip failed: check the export")
try:
    from google.colab import files
    files.download("model.json"); files.download("weights.bin")
except ImportError:
    print("Not running in Colab: model.json and weights.bin are in the current folder.")

# %% [markdown]
# ## Level up (optional)
# Try one change at a time and note the best validation loss. Suggested first experiment: a bigger model with dropout. Change `cfg`, rebuild the model and optimizer, and re-run the training cell.
# ```python
# cfg = GPTConfig(vocab_size=vocab_size, block_size=256, n_layer=6, n_head=8, n_embd=256, dropout=0.2)
# ```
# Remember to also set `block_size = 256` for `get_batch`. A bigger model makes bigger export files, and runs a little slower in the browser.

# %% [markdown]
# ## Done
# You trained a GPT. Keep `mygpt.pt`, `model.json` and `weights.bin`: you'll need them in modules 9 and 10.
