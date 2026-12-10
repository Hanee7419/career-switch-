# %% [markdown]
# # Lab 7: The Transformer block
#
# Companion to **Module 7: The Transformer block** of *Build your own GPT*.
#
# Build multi-head attention, the feed-forward network, LayerNorm (by hand) and the full `Block`, each checked for shape, parameter count and causality. Then rerun the residual-connection experiment yourself. Runs on the CPU.

# %% [hidden]
#@title ▶ Run this first: config, the Head from Lab 6, data and checks
import os, urllib.request, torch
import torch.nn as nn
from torch.nn import functional as F
from dataclasses import dataclass

@dataclass
class GPTConfig:
    vocab_size: int = 65
    block_size: int = 128
    n_layer: int = 4
    n_head: int = 4
    n_embd: int = 128
    dropout: float = 0.0

class Head(nn.Module):
    """One head of causal self-attention (Lab 6), now with dropout on the weights."""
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

def check(cond, good="Correct!", bad="Not yet."):
    print(("✅ " + good) if cond else ("❌ " + bad))
    return bool(cond)

def n_params(m):
    return sum(p.numel() for p in m.parameters())

def causal(module, C=128, T=16):
    module.eval()
    with torch.no_grad():
        x1 = torch.randn(1, T, C); x2 = x1.clone(); x2[:, 10:] = torch.randn(1, T - 10, C)
        return torch.allclose(module(x1)[:, :10], module(x2)[:, :10], atol=1e-5)

URLS = ["https://raw.githubusercontent.com/karpathy/char-rnn/master/data/tinyshakespeare/input.txt",
        "https://raw.githubusercontent.com/Hanee7419/career-switch-/llm-from-scratch/data/input.txt"]
if not os.path.exists("input.txt"):
    for u in URLS:
        try:
            urllib.request.urlretrieve(u, "input.txt"); break
        except Exception as e:
            print("Retrying from a backup copy:", e)
cfg = GPTConfig()
torch.manual_seed(1337)
print("Ready:", cfg)

# %% [markdown]
# ## Exercise 1: multi-head attention
# - `__init__`: `head_size = cfg.n_embd // cfg.n_head`; make `self.heads`, an `nn.ModuleList` of `cfg.n_head` heads; `self.proj = nn.Linear(cfg.n_embd, cfg.n_embd)`; `self.dropout = nn.Dropout(cfg.dropout)`.
# - `forward`: run every head on `x`, concatenate along the last axis, project, apply dropout.

# %% [exercise]
class MultiHeadAttention(nn.Module):
    def __init__(self, cfg):
        super().__init__()
        # your code

    def forward(self, x):
        return None  # your code

# %%
mha = MultiHeadAttention(cfg)
y = mha(torch.randn(2, 16, 128))
check(y is not None and tuple(y.shape) == (2, 16, 128), "output keeps the shape (B, T, n_embd)", "Concatenate the heads' (B, T, 32) outputs along dim=-1, then project")
check(n_params(mha) == 65664, "65,664 parameters: 3 × 128² for Q, K, V plus 128² + 128 for the projection", f"Expected 65,664 parameters, found {n_params(mha):,}")
if y is not None:
    check(causal(mha), "still causal", "The heads must keep their masks")

# %% [solution]
#@title Solution
class MultiHeadAttention(nn.Module):
    def __init__(self, cfg):
        super().__init__()
        head_size = cfg.n_embd // cfg.n_head
        self.heads = nn.ModuleList([Head(cfg, head_size) for _ in range(cfg.n_head)])
        self.proj = nn.Linear(head_size * cfg.n_head, cfg.n_embd)
        self.dropout = nn.Dropout(cfg.dropout)

    def forward(self, x):
        out = torch.cat([h(x) for h in self.heads], dim=-1)
        return self.dropout(self.proj(out))

# %% [markdown]
# ## Exercise 2: the feed-forward network
# `self.net` should be an `nn.Sequential` of: `Linear(n_embd, 4 * n_embd)`, `GELU(approximate="tanh")`, `Linear(4 * n_embd, n_embd)`, `Dropout(cfg.dropout)`.

# %% [exercise]
class FeedForward(nn.Module):
    def __init__(self, cfg):
        super().__init__()
        self.net = None  # your code

    def forward(self, x):
        return self.net(x)

# %%
ff = FeedForward(cfg)
ok = ff.net is not None
check(ok and tuple(ff(torch.randn(2, 16, 128)).shape) == (2, 16, 128), "shape preserved", "Build self.net with nn.Sequential(...)")
check(ok and n_params(ff) == 131712, "131,712 parameters: two thirds of a block", f"Expected 131,712 parameters, found {n_params(ff) if ok else 0:,}")

# %% [solution]
#@title Solution
class FeedForward(nn.Module):
    def __init__(self, cfg):
        super().__init__()
        self.net = nn.Sequential(
            nn.Linear(cfg.n_embd, 4 * cfg.n_embd),
            nn.GELU(approximate="tanh"),
            nn.Linear(4 * cfg.n_embd, cfg.n_embd),
            nn.Dropout(cfg.dropout),
        )

    def forward(self, x):
        return self.net(x)

# %% [markdown]
# ## Exercise 3: LayerNorm by hand
# Normalise each token's vector (the last axis) to mean 0 and variance 1 (use `unbiased=False`), with `eps = 1e-5`, then scale by `gamma` and shift by `beta`.

# %% [exercise]
def my_layernorm(x, gamma, beta, eps=1e-5):
    return None  # your code

# %%
ln = nn.LayerNorm(128)
with torch.no_grad():
    ln.weight.uniform_(0.5, 1.5); ln.bias.uniform_(-0.2, 0.2)
xx = torch.randn(2, 5, 128) * 3 + 2
mine = my_layernorm(xx, ln.weight, ln.bias)
check(mine is not None and torch.allclose(mine, ln(xx), atol=1e-5), "matches nn.LayerNorm", "(x - mean) / sqrt(var + eps) * gamma + beta, with mean and var over dim=-1, keepdim=True")

# %% [solution]
#@title Solution
def my_layernorm(x, gamma, beta, eps=1e-5):
    mean = x.mean(dim=-1, keepdim=True)
    var = x.var(dim=-1, keepdim=True, unbiased=False)
    return (x - mean) / torch.sqrt(var + eps) * gamma + beta

# %% [markdown]
# ## Exercise 4: the Block
# Pre-norm with residual connections:
# ```
# x = x + self.sa(self.ln1(x))
# x = x + self.ffwd(self.ln2(x))
# ```

# %% [exercise]
class Block(nn.Module):
    def __init__(self, cfg):
        super().__init__()
        self.ln1 = nn.LayerNorm(cfg.n_embd)
        self.sa = MultiHeadAttention(cfg)
        self.ln2 = nn.LayerNorm(cfg.n_embd)
        self.ffwd = FeedForward(cfg)

    def forward(self, x):
        return None  # your code

# %%
blk = Block(cfg)
out = blk(torch.randn(2, 16, 128))
check(out is not None and tuple(out.shape) == (2, 16, 128), "a block maps (B, T, C) to (B, T, C), so blocks stack", "Return x after both residual updates")
check(n_params(blk) == 197888, "197,888 parameters, as the formula 12C² + 10C says", f"Expected 197,888 parameters, found {n_params(blk):,}")
if out is not None:
    check(causal(blk), "the whole block is causal", "Residual additions are per-position, so causality should hold if the heads are masked")
    stack = nn.Sequential(*[Block(cfg) for _ in range(4)])
    check(tuple(stack(torch.randn(2, 16, 128)).shape) == (2, 16, 128), "four blocks stack: that's the body of your GPT", "")

# %% [solution]
#@title Solution
class Block(nn.Module):
    def __init__(self, cfg):
        super().__init__()
        self.ln1 = nn.LayerNorm(cfg.n_embd)
        self.sa = MultiHeadAttention(cfg)
        self.ln2 = nn.LayerNorm(cfg.n_embd)
        self.ffwd = FeedForward(cfg)

    def forward(self, x):
        x = x + self.sa(self.ln1(x))
        x = x + self.ffwd(self.ln2(x))
        return x

# %% [markdown]
# ## Experiment: residual connections on and off
# A 6-block model, trained for 600 steps, twice: once with your `Block`, once with the residuals removed. Same seed, same data. (About 2 to 3 minutes on a CPU; much faster on a GPU.) Watch the validation losses.

# %%
text = open("input.txt", encoding="utf-8").read()
chars = sorted(set(text)); stoi = {c: i for i, c in enumerate(chars)}
data = torch.tensor([stoi[c] for c in text]); n = int(0.9 * len(data))
small = GPTConfig(vocab_size=len(chars), block_size=32, n_layer=6, n_head=4, n_embd=64, dropout=0.0)

def batch(d, B=32, T=32):
    ix = torch.randint(len(d) - T, (B,))
    return torch.stack([d[i:i + T] for i in ix]), torch.stack([d[i + 1:i + T + 1] for i in ix])

class NoResidualBlock(Block):
    def forward(self, x):
        x = self.sa(self.ln1(x))
        return self.ffwd(self.ln2(x))

class TinyLM(nn.Module):
    def __init__(self, cfg, block_cls):
        super().__init__()
        self.te = nn.Embedding(cfg.vocab_size, cfg.n_embd); self.pe = nn.Embedding(cfg.block_size, cfg.n_embd)
        self.blocks = nn.Sequential(*[block_cls(cfg) for _ in range(cfg.n_layer)])
        self.ln_f = nn.LayerNorm(cfg.n_embd); self.head = nn.Linear(cfg.n_embd, cfg.vocab_size)
    def forward(self, idx, y):
        x = self.te(idx) + self.pe(torch.arange(idx.shape[1]))
        logits = self.head(self.ln_f(self.blocks(x)))
        return F.cross_entropy(logits.view(-1, logits.shape[-1]), y.view(-1))

for name, cls in [("with residuals", Block), ("without residuals", NoResidualBlock)]:
    torch.manual_seed(1337)
    m = TinyLM(small, cls)
    opt = torch.optim.AdamW(m.parameters(), lr=1e-3)
    for step in range(601):
        if step % 200 == 0:
            m.eval()
            with torch.no_grad():
                v = sum(m(*batch(data[n:])).item() for _ in range(20)) / 20
            m.train()
            print(f"{name:18s} step {step:3d}: val loss {v:.3f}")
        loss = m(*batch(data[:n]))
        opt.zero_grad(); loss.backward(); opt.step()

# %% [markdown]
# ## Done
# You have every component of a GPT. Back to the lesson for the quiz; next module, you assemble and train the whole thing on a GPU.
