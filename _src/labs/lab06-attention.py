# %% [markdown]
# # Lab 6: A head of self-attention
#
# Companion to **Module 6: Attention** of *Build your own GPT*.
#
# Build attention in four steps, wrap it in a `Head` class, prove it can't see the future, and train a one-head model that beats the bigram baseline. Runs fine on the CPU (about a minute of training).

# %% [hidden]
#@title ▶ Run this first: data, tokenizer, get_batch and checks
import os, math, urllib.request, torch
import torch.nn as nn
from torch.nn import functional as F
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
batch_size, block_size = 32, 8

def get_batch(split):
    d = train_data if split == "train" else val_data
    ix = torch.randint(len(d) - block_size, (batch_size,))
    return torch.stack([d[i:i + block_size] for i in ix]), torch.stack([d[i + 1:i + block_size + 1] for i in ix])

def check(cond, good="Correct!", bad="Not yet."):
    print(("✅ " + good) if cond else ("❌ " + bad))
    return bool(cond)

def same(a, b, tol=1e-5):
    try:
        return a is not None and a.shape == b.shape and torch.allclose(a, b, atol=tol)
    except Exception:
        return False

def _reference_attention(x, key, query, value):
    T = x.shape[1]
    k, q, v = key(x), query(x), value(x)
    w = q @ k.transpose(-2, -1) * k.shape[-1] ** -0.5
    w = w.masked_fill(torch.tril(torch.ones(T, T)) == 0, float("-inf"))
    return F.softmax(w, dim=-1), F.softmax(w, dim=-1) @ v
print("Ready.")

# %% [markdown]
# ## Exercise 1: average the past, with loops
# For every `b` and `t`, set `xbow[b, t]` to the mean of `x[b, :t+1]` over the time axis.

# %% [exercise]
torch.manual_seed(1337)
B, T, C = 4, 8, 2
x = torch.randn(B, T, C)
xbow = torch.zeros((B, T, C))
# your loops here

# %%
truth = torch.stack([torch.stack([x[b, :t + 1].mean(0) for t in range(T)]) for b in range(B)])
check(same(xbow, truth), "version 1 works (slowly)", "xbow[b, t] = x[b, :t+1].mean(dim=0)")

# %% [solution]
#@title Solution
xbow = torch.zeros((B, T, C))
for b in range(B):
    for t in range(T):
        xbow[b, t] = x[b, :t + 1].mean(dim=0)

# %% [markdown]
# ## Exercise 2: the matrix version
# Make `wei2`, a `(T, T)` lower-triangular matrix whose rows sum to 1, and `xbow2 = wei2 @ x`.

# %% [exercise]
wei2 = None
xbow2 = None

# %%
check(same(xbow2, xbow), "version 2 equals version 1, with one matmul", "wei2 = torch.tril(torch.ones(T, T)); wei2 = wei2 / wei2.sum(1, keepdim=True)")

# %% [solution]
#@title Solution
wei2 = torch.tril(torch.ones(T, T))
wei2 = wei2 / wei2.sum(dim=1, keepdim=True)
xbow2 = wei2 @ x

# %% [markdown]
# ## Exercise 3: scores, mask, softmax
# Start from `torch.zeros((T, T))`, fill the positions where `tril == 0` with `float('-inf')`, softmax each row, and multiply by `x`.

# %% [exercise]
tril = torch.tril(torch.ones(T, T))
wei3 = None
xbow3 = None

# %%
check(same(xbow3, xbow), "version 3 equals version 1: the form attention uses", "wei3 = torch.zeros((T, T)).masked_fill(tril == 0, float('-inf')); wei3 = F.softmax(wei3, dim=-1)")
if wei3 is not None:
    print(wei3)

# %% [solution]
#@title Solution
wei3 = torch.zeros((T, T))
wei3 = wei3.masked_fill(tril == 0, float("-inf"))
wei3 = F.softmax(wei3, dim=-1)
xbow3 = wei3 @ x

# %% [markdown]
# ## Exercise 4: self-attention
# Using the three linear layers below, compute:
# - `k = key(x)`, `q = query(x)`, `v = value(x)`
# - `wei = q @ k.transpose(-2, -1) * head_size ** -0.5`, masked and softmaxed as in exercise 3
# - `out = wei @ v`

# %% [exercise]
torch.manual_seed(1337)
B, T, C = 4, 8, 32
x = torch.randn(B, T, C)
head_size = 16
key = nn.Linear(C, head_size, bias=False)
query = nn.Linear(C, head_size, bias=False)
value = nn.Linear(C, head_size, bias=False)
tril = torch.tril(torch.ones(T, T))

wei = None
out = None

# %%
ref_wei, ref_out = _reference_attention(x, key, query, value)
check(same(wei, ref_wei), "attention weights are right", "Scale q @ k.T by head_size ** -0.5, mask with -inf where tril == 0, softmax over the last axis")
check(same(out, ref_out), "output (B, T, 16) is right", "out = wei @ v")
if wei is not None:
    torch.set_printoptions(precision=2, sci_mode=False); print(wei[0].detach()); torch.set_printoptions(precision=4)

# %% [solution]
#@title Solution
k = key(x)
q = query(x)
v = value(x)
wei = q @ k.transpose(-2, -1) * head_size ** -0.5
wei = wei.masked_fill(tril == 0, float("-inf"))
wei = F.softmax(wei, dim=-1)
out = wei @ v

# %% [markdown]
# ## Exercise 5: the `Head` class
# Wrap exercise 4 into a module. `register_buffer` stores the mask with the model without making it a parameter. Use `self.tril[:T, :T]` so shorter inputs work.

# %% [exercise]
class Head(nn.Module):
    """One head of causal self-attention."""
    def __init__(self, n_embd, head_size, block_size):
        super().__init__()
        self.key = nn.Linear(n_embd, head_size, bias=False)
        self.query = nn.Linear(n_embd, head_size, bias=False)
        self.value = nn.Linear(n_embd, head_size, bias=False)
        self.register_buffer("tril", torch.tril(torch.ones(block_size, block_size)))

    def forward(self, x):
        B, T, C = x.shape
        return None  # your code

# %%
h = Head(32, 16, 8)
xx = torch.randn(2, 8, 32)
res = h(xx)
check(res is not None and tuple(res.shape) == (2, 8, 16), "output shape (B, T, head_size)", "forward should return wei @ v, shape (B, T, head_size)")
if res is not None:
    check(same(res, _reference_attention(xx, h.key, h.query, h.value)[1]), "matches the reference attention", "Check the scale, the mask and the softmax axis")
    check(tuple(h(xx[:, :5]).shape) == (2, 5, 16), "works on a shorter input (T = 5)", "Slice the mask: self.tril[:T, :T]")

# %% [solution]
#@title Solution
class Head(nn.Module):
    """One head of causal self-attention."""
    def __init__(self, n_embd, head_size, block_size):
        super().__init__()
        self.key = nn.Linear(n_embd, head_size, bias=False)
        self.query = nn.Linear(n_embd, head_size, bias=False)
        self.value = nn.Linear(n_embd, head_size, bias=False)
        self.register_buffer("tril", torch.tril(torch.ones(block_size, block_size)))

    def forward(self, x):
        B, T, C = x.shape
        k = self.key(x)
        q = self.query(x)
        wei = q @ k.transpose(-2, -1) * k.shape[-1] ** -0.5
        wei = wei.masked_fill(self.tril[:T, :T] == 0, float("-inf"))
        wei = F.softmax(wei, dim=-1)
        v = self.value(x)
        return wei @ v

# %% [markdown]
# ## Exercise 6: prove it can't see the future
# Write `is_causal(head)`: make a random input of shape `(1, 8, 32)`, make a copy where positions 5 to 7 are replaced with new random numbers, run both through the head, and return `True` if outputs at positions 0 to 4 are identical (`torch.allclose`).
#
# The check also runs your test on a deliberately broken head with no mask, which should fail it.

# %% [exercise]
def is_causal(head):
    return None  # your code

# %%
class LeakyHead(Head):
    def forward(self, x):
        k, q, v = self.key(x), self.query(x), self.value(x)
        return F.softmax(q @ k.transpose(-2, -1) * k.shape[-1] ** -0.5, dim=-1) @ v   # no mask!

check(is_causal(Head(32, 16, 8)) is True, "your Head passes: the future can't leak", "Compare head(x)[:, :5] with head(x2)[:, :5] after changing x2[:, 5:]")
check(is_causal(LeakyHead(32, 16, 8)) is False, "and the unmasked head is caught leaking", "Your test should return False when the mask is missing")

# %% [solution]
#@title Solution
def is_causal(head):
    with torch.no_grad():
        x1 = torch.randn(1, 8, 32)
        x2 = x1.clone()
        x2[:, 5:] = torch.randn(1, 3, 32)
        return torch.allclose(head(x1)[:, :5], head(x2)[:, :5])

# %% [markdown]
# ## Exercise 7: train a one-head language model
# Complete `forward`: token embedding + position embedding → `self.sa_head` → `self.lm_head` → logits `(B, T, vocab_size)`, plus the loss as in Lab 5. Then run the training cell (5,000 steps, about a minute on a CPU). The bigram model reached 2.48 validation loss; can one head beat it?

# %% [exercise]
n_embd = 32

class OneHeadModel(nn.Module):
    def __init__(self):
        super().__init__()
        self.token_embedding_table = nn.Embedding(vocab_size, n_embd)
        self.position_embedding_table = nn.Embedding(block_size, n_embd)
        self.sa_head = Head(n_embd, n_embd, block_size)
        self.lm_head = nn.Linear(n_embd, vocab_size)

    def forward(self, idx, targets=None):
        B, T = idx.shape
        logits = None  # your code
        if targets is None:
            return logits, None
        loss = F.cross_entropy(logits.view(B * T, -1), targets.view(B * T))
        return logits, loss

    def generate(self, idx, max_new_tokens):
        for _ in range(max_new_tokens):
            logits, _ = self(idx[:, -block_size:])      # never feed more than block_size tokens
            probs = F.softmax(logits[:, -1, :], dim=-1)
            idx = torch.cat((idx, torch.multinomial(probs, 1)), dim=1)
        return idx

# %% [solution]
#@title Solution
n_embd = 32

class OneHeadModel(nn.Module):
    def __init__(self):
        super().__init__()
        self.token_embedding_table = nn.Embedding(vocab_size, n_embd)
        self.position_embedding_table = nn.Embedding(block_size, n_embd)
        self.sa_head = Head(n_embd, n_embd, block_size)
        self.lm_head = nn.Linear(n_embd, vocab_size)

    def forward(self, idx, targets=None):
        B, T = idx.shape
        tok_emb = self.token_embedding_table(idx)                     # (B, T, C)
        pos_emb = self.position_embedding_table(torch.arange(T))      # (T, C)
        x = tok_emb + pos_emb
        x = self.sa_head(x)                                           # (B, T, C)
        logits = self.lm_head(x)                                      # (B, T, vocab_size)
        if targets is None:
            return logits, None
        loss = F.cross_entropy(logits.view(B * T, -1), targets.view(B * T))
        return logits, loss

    def generate(self, idx, max_new_tokens):
        for _ in range(max_new_tokens):
            logits, _ = self(idx[:, -block_size:])
            probs = F.softmax(logits[:, -1, :], dim=-1)
            idx = torch.cat((idx, torch.multinomial(probs, 1)), dim=1)
        return idx

# %%
torch.manual_seed(1337)
model = OneHeadModel()
print(sum(p.numel() for p in model.parameters()), "parameters")
optimizer = torch.optim.AdamW(model.parameters(), lr=1e-3)

@torch.no_grad()
def estimate_loss(eval_iters=200):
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

if model(torch.zeros((1, 1), dtype=torch.long))[0] is not None:
    for step in range(5001):
        if step % 1000 == 0:
            l = estimate_loss()
            print(f"step {step}: train loss {l['train']:.4f}, val loss {l['val']:.4f}")
        xb, yb = get_batch("train")
        _, loss = model(xb, yb)
        optimizer.zero_grad(set_to_none=True)
        loss.backward()
        optimizer.step()
    final = estimate_loss()
    check(final["val"] < 2.47, f"validation loss {final['val']:.3f}: one head beats the bigram's 2.48", "Expected about 2.40")
    print(decode(model.generate(torch.zeros((1, 1), dtype=torch.long), 300)[0].tolist()))
else:
    print("❌ Finish forward() in exercise 7 first.")

# %% [markdown]
# ## Stretch goal: what does your head look at?
# Run a phrase through the trained model and print the attention weights. Which earlier characters does each position attend to most?

# %%
phrase = "ROMEO: B"[:block_size]
idx = torch.tensor([encode(phrase)])
with torch.no_grad():
    xx = model.token_embedding_table(idx) + model.position_embedding_table(torch.arange(idx.shape[1]))
    h = model.sa_head
    k, q = h.key(xx), h.query(xx)
    w = (q @ k.transpose(-2, -1) * k.shape[-1] ** -0.5).masked_fill(h.tril[:len(phrase), :len(phrase)] == 0, float("-inf")).softmax(-1)[0]
print("rows: position doing the looking; columns: position looked at")
print("      " + "".join(f"{c!r:>6}" for c in phrase))
for i, c in enumerate(phrase):
    print(f"{c!r:>6}" + "".join(f"{w[i, j]:6.2f}" for j in range(len(phrase))))

# %% [markdown]
# ## Done
# Back to the lesson for the quiz. Next: turn one head into a full Transformer block.
