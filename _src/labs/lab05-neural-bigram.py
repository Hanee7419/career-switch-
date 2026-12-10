# %% [markdown]
# # Lab 5: Neural bigram in PyTorch
#
# Companion to **Module 5: Your first neural language model** of *Build your own GPT*.
#
# You'll write softmax and cross-entropy yourself, then build and train the neural bigram model with the standard PyTorch training loop. Runs fine on the CPU.

# %% [hidden]
#@title ▶ Run this first: data, tokenizer, get_batch and checks (from Labs 2 and 3)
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
    x = torch.stack([d[i:i + block_size] for i in ix])
    y = torch.stack([d[i + 1:i + block_size + 1] for i in ix])
    return x, y

def check(cond, good="Correct!", bad="Not yet."):
    print(("✅ " + good) if cond else ("❌ " + bad))
    return bool(cond)
torch.manual_seed(1337)
print("Ready.")

# %% [markdown]
# ## Exercise 1: softmax by hand
# Write `my_softmax(z)` for a tensor `z` of any shape, applied along the **last** axis: exponentiate, then divide by the sum along that axis (`keepdim=True`!).
#
# Extra credit: subtract each row's max before `exp`. It doesn't change the answer (only differences matter) but it stops `exp` from overflowing on big logits.

# %% [exercise]
def my_softmax(z):
    return None  # your code

# %%
z = torch.randn(4, 65) * 3
out = my_softmax(z)
check(out is not None and torch.allclose(out, F.softmax(z, dim=-1), atol=1e-6), "matches F.softmax", "exp(z) / exp(z).sum(dim=-1, keepdim=True)")
if out is not None:
    big = my_softmax(torch.tensor([[1000.0, 1001.0]]))
    print("softmax of [1000, 1001]:", big, "(nan means exp overflowed: subtract the max first)")

# %% [solution]
#@title Solution
def my_softmax(z):
    z = z - z.max(dim=-1, keepdim=True).values   # stability: largest logit becomes 0
    e = torch.exp(z)
    return e / e.sum(dim=-1, keepdim=True)

# %% [markdown]
# ## Exercise 2: cross-entropy by hand
# Write `my_cross_entropy(logits, targets)` for `logits` of shape `(N, V)` and `targets` of shape `(N,)`: the mean over rows of `-log(softmax(logits)[row, target])`.
#
# Use your softmax, then pick each row's target entry with `probs[torch.arange(N), targets]`.

# %% [exercise]
def my_cross_entropy(logits, targets):
    return None  # your code

# %%
lg = torch.randn(10, 65); tg = torch.randint(0, 65, (10,))
mine = my_cross_entropy(lg, tg)
check(mine is not None and abs(float(mine) - F.cross_entropy(lg, tg).item()) < 1e-5, "matches F.cross_entropy: it's module 3's loss", "probs = my_softmax(logits); return -torch.log(probs[torch.arange(len(targets)), targets]).mean()")

# %% [solution]
#@title Solution
def my_cross_entropy(logits, targets):
    probs = my_softmax(logits)
    picked = probs[torch.arange(len(targets)), targets]   # probability of the correct token, per row
    return -torch.log(picked).mean()

# %% [markdown]
# ## Exercise 3: the model
# Complete `forward` and `generate`:
# - `forward`: look up `logits = self.token_embedding_table(idx)` → `(B, T, V)`. If `targets` is given, flatten to `(B*T, V)` and `(B*T,)` and compute `F.cross_entropy`.
# - `generate`: repeat `max_new_tokens` times: get logits, keep the last position `[:, -1, :]`, softmax, sample one token with `torch.multinomial`, and append it with `torch.cat(..., dim=1)`.

# %% [exercise]
class BigramLanguageModel(nn.Module):
    def __init__(self, vocab_size):
        super().__init__()
        self.token_embedding_table = nn.Embedding(vocab_size, vocab_size)

    def forward(self, idx, targets=None):
        logits = None  # your code
        loss = None    # your code (when targets is not None)
        return logits, loss

    def generate(self, idx, max_new_tokens):
        # your code
        return idx

# %%
torch.manual_seed(1337)
model = BigramLanguageModel(vocab_size)
xb, yb = get_batch("train")
logits, loss = model(xb, yb)
check(logits is not None and tuple(logits.shape) == (32, 8, 65), "logits are (B, T, V) = (32, 8, 65)", "forward should return the embedding lookup of idx")
check(loss is not None and 4.0 < loss.item() < 5.5, f"starting loss {loss.item():.3f}, a bit above ln 65 = 4.17 because the random start is confidently wrong" if loss is not None else "",
      "With targets given, return F.cross_entropy(logits.view(B*T, V), targets.view(B*T))")
out = model.generate(torch.zeros((1, 1), dtype=torch.long), 50)
check(tuple(out.shape) == (1, 51), "generate appends 50 tokens", "generate should return idx with max_new_tokens more columns")
print(repr(decode(out[0].tolist())))

# %% [solution]
#@title Solution
class BigramLanguageModel(nn.Module):
    def __init__(self, vocab_size):
        super().__init__()
        self.token_embedding_table = nn.Embedding(vocab_size, vocab_size)

    def forward(self, idx, targets=None):
        logits = self.token_embedding_table(idx)            # (B, T, V)
        if targets is None:
            return logits, None
        B, T, V = logits.shape
        loss = F.cross_entropy(logits.view(B * T, V), targets.view(B * T))
        return logits, loss

    def generate(self, idx, max_new_tokens):
        for _ in range(max_new_tokens):
            logits, _ = self(idx)
            logits = logits[:, -1, :]                       # (B, V)
            probs = F.softmax(logits, dim=-1)
            idx_next = torch.multinomial(probs, num_samples=1)
            idx = torch.cat((idx, idx_next), dim=1)
        return idx

# %% [markdown]
# ## Exercise 4: train it
# Write `estimate_loss` (average `eval_iters` batch losses for both splits, under `torch.no_grad()` and `model.eval()`), then the training loop: 5,000 steps of AdamW at `lr=1e-2`, printing `estimate_loss()` every 1,000 steps.

# %% [exercise]
torch.manual_seed(1337)
model = BigramLanguageModel(vocab_size)
optimizer = torch.optim.AdamW(model.parameters(), lr=1e-2)

@torch.no_grad()
def estimate_loss(eval_iters=200):
    out = {"train": float("nan"), "val": float("nan")}
    # your code
    return out

for step in range(5001):
    if step % 1000 == 0:
        l = estimate_loss()
        print(f"step {step}: train loss {l['train']:.4f}, val loss {l['val']:.4f}")
    # your training step here (4 lines)

# %%
final = estimate_loss()
check(final["val"] < 2.6, f"validation loss {float(final['val']):.3f}: the same as the counting model, as expected", "The val loss should end near 2.48. Is the loop calling zero_grad, backward and step?")

# %% [solution]
#@title Solution
torch.manual_seed(1337)
model = BigramLanguageModel(vocab_size)
optimizer = torch.optim.AdamW(model.parameters(), lr=1e-2)

@torch.no_grad()
def estimate_loss(eval_iters=200):
    out = {}
    model.eval()
    for split in ["train", "val"]:
        losses = torch.zeros(eval_iters)
        for k in range(eval_iters):
            X, Y = get_batch(split)
            _, loss = model(X, Y)
            losses[k] = loss.item()
        out[split] = losses.mean()
    model.train()
    return out

for step in range(5001):
    if step % 1000 == 0:
        l = estimate_loss()
        print(f"step {step}: train loss {l['train']:.4f}, val loss {l['val']:.4f}")
    xb, yb = get_batch("train")
    logits, loss = model(xb, yb)
    optimizer.zero_grad(set_to_none=True)
    loss.backward()
    optimizer.step()

# %% [markdown]
# ## Exercise 5: generate

# %%
print(decode(model.generate(torch.zeros((1, 1), dtype=torch.long), max_new_tokens=400)[0].tolist()))

# %% [markdown]
# ## Stretch goal: compare with the counting model
# Softmax each row of the learned embedding table and compare it with module 3's normalised counts. Which pairs differ most, and why? (Hint: smoothing, and pairs that never appear in training.)

# %%
learned = F.softmax(model.token_embedding_table.weight, dim=-1).detach()
counts = torch.zeros(vocab_size, vocab_size)
ids = train_data.tolist()
for a, b in zip(ids, ids[1:]):
    counts[a, b] += 1
counted = (counts + 1) / (counts + 1).sum(dim=1, keepdim=True)
diff = (learned - counted).abs()
print("average absolute difference:", round(diff.mean().item(), 5))
for flat in diff.view(-1).topk(5).indices.tolist():
    a, b = divmod(flat, vocab_size)
    print(f"after {itos[a]!r} → {itos[b]!r}: learned {learned[a, b]:.3f}, counted {counted[a, b]:.3f} (seen {int(counts[a, b])} times)")

# %% [markdown]
# ## Done
# You have the full machinery: model class, loss, optimizer, training loop, evaluation and sampling. Next module: attention, the part that lets each position use its context.
