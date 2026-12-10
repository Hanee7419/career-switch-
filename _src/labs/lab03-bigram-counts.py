# %% [markdown]
# # Lab 3: The counting model
#
# Companion to **Module 3: A model made of counting** of *Build your own GPT*.
#
# Count bigrams, turn them into probabilities, sample text, and measure the loss. Stretch goal: a trigram model.

# %% [hidden]
#@title ▶ Run this first: data, tokenizer and checks (you built these in Lab 2)
import os, math, urllib.request, torch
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

def check(cond, good="Correct!", bad="Not yet."):
    print(("✅ " + good) if cond else ("❌ " + bad))
    return bool(cond)
print("Ready:", len(train_data), "training tokens,", len(val_data), "validation tokens")

# %% [markdown]
# ## Exercise 1: count every pair
# Fill the 65 × 65 table `N` so that `N[a, b]` is how many times token `b` directly follows token `a` in `train_data`.
# Tip: loop over a plain Python list (`train_data.tolist()`); it's much faster than indexing a tensor a million times.

# %% [exercise]
V = vocab_size
N = None   # a (65, 65) integer tensor

# %%
check(N is not None and tuple(N.shape) == (65, 65), "shape (65, 65)", "N needs one row and one column per character")
if N is not None:
    check(int(N.sum()) == len(train_data) - 1, "one count per neighbouring pair", "There are len(train_data) - 1 pairs in total")
    check(int(N[stoi['q'], stoi['u']]) == 563, "q is followed by u 563 times", "Check that N[a, b] counts b following a, not the other way round")

# %% [solution]
#@title Solution
counts = [[0] * V for _ in range(V)]
ids = train_data.tolist()
for a, b in zip(ids, ids[1:]):
    counts[a][b] += 1
N = torch.tensor(counts)

# %% [markdown]
# ## Exercise 2: probabilities, and the keepdim bug
# Make `P` from `N + 1` (add-one smoothing) so that **every row adds up to 1**.
#
# First write `P_bug` *without* `keepdim=True` and see what the check says. Then write the correct `P`.

# %% [exercise]
P_bug = None   # (N + 1).float() / (N + 1).float().sum(dim=1)
P = None       # the correct version

# %%
if P_bug is not None:
    print("Row 0 of P_bug adds up to", round(P_bug[0].sum().item(), 4), "← not 1! The totals were broadcast across columns.")
check(P is not None and torch.allclose(P.sum(dim=1), torch.ones(V)), "every row of P sums to 1", "Divide by (N + 1).float().sum(dim=1, keepdim=True)")
if P is not None:
    print("P(u | q) =", round(P[stoi['q'], stoi['u']].item(), 4))

# %% [solution]
#@title Solution
Nf = (N + 1).float()
P_bug = Nf / Nf.sum(dim=1)                  # shape (65,) broadcasts as (1, 65): wrong!
P = Nf / Nf.sum(dim=1, keepdim=True)        # shape (65, 1) broadcasts down the rows: right

# %% [markdown]
# ## Exercise 3: sample from the model
# Write `sample(P, n, seed)`: start from the newline character (ID 0) and, `n` times, draw the next ID with `torch.multinomial(P[ix], 1, generator=g)`, appending each character. Return the string.

# %% [exercise]
def sample(P, n=200, seed=2147483647):
    g = torch.Generator().manual_seed(seed)
    out = []
    ix = 0
    # your loop here
    return "".join(out)

# %%
s = sample(P)
check(isinstance(s, str) and len(s) == 200 and set(s) <= set(chars), "200 characters of not-quite-Shakespeare", "Append itos[ix] for each sampled ix")
print(s)

# %% [solution]
#@title Solution
def sample(P, n=200, seed=2147483647):
    g = torch.Generator().manual_seed(seed)
    out = []
    ix = 0
    for _ in range(n):
        ix = torch.multinomial(P[ix], num_samples=1, generator=g).item()
        out.append(itos[ix])
    return "".join(out)

# %% [markdown]
# ## Exercise 4: the loss
# Write `bigram_loss(P, ids)`: the average of `-log P[current, next]` over every neighbouring pair in `ids`. Use the two-tensor indexing trick `P[ids[:-1], ids[1:]]` so there's no loop.

# %% [exercise]
def bigram_loss(P, ids):
    return None

# %%
tr, va = bigram_loss(P, train_data), bigram_loss(P, val_data)
print("train", tr, "val", va)
check(tr is not None and abs(tr - 2.4546) < 0.002 and abs(va - 2.4819) < 0.002, "train ≈ 2.4546, val ≈ 2.4819",
      "Pick probs = P[ids[:-1], ids[1:]], then return -torch.log(probs).mean().item()")
print("For reference, blind guessing scores ln(65) =", round(math.log(65), 4))

# %% [solution]
#@title Solution
def bigram_loss(P, ids):
    probs = P[ids[:-1], ids[1:]]
    return -torch.log(probs).mean().item()

# %% [markdown]
# ## Exercise 5: why we smooth
# Build `P0` from `N` **without** the +1. Compute its validation loss, and count `unseen`: how many neighbouring pairs in `val_data` have probability exactly 0 under `P0`.

# %% [exercise]
P0 = None
unseen = None

# %%
if P0 is not None:
    print("unsmoothed val loss:", bigram_loss(P0, val_data))
check(unseen == 187, "187 validation pairs never occur in training: each one makes the loss infinite",
      "unseen = (P0[val_data[:-1], val_data[1:]] == 0).sum().item()")

# %% [solution]
#@title Solution
P0 = N.float() / N.float().sum(dim=1, keepdim=True).clamp(min=1)
unseen = (P0[val_data[:-1], val_data[1:]] == 0).sum().item()

# %% [markdown]
# ## Stretch goal: a trigram model
# Use two characters of context: count `N3[a, b, c]` (shape 65 × 65 × 65), smooth with a small `alpha` instead of 1 (try 0.1), normalise over the last axis, and compute the validation loss. Does two characters of context beat one?

# %%
alpha = 0.1
N3 = torch.zeros(V, V, V)
ids = train_data.tolist()
c3 = {}
for a, b, c in zip(ids, ids[1:], ids[2:]):
    c3[(a, b, c)] = c3.get((a, b, c), 0) + 1
for (a, b, c), k in c3.items():
    N3[a, b, c] = k
P3 = (N3 + alpha) / (N3 + alpha).sum(dim=2, keepdim=True)
v = val_data
loss3 = -torch.log(P3[v[:-2], v[1:-1], v[2:]]).mean().item()
print(f"trigram val loss: {loss3:.4f}  (bigram: {bigram_loss(P, val_data):.4f})")

# %% [markdown]
# ## Done
# Back to the lesson for the quiz. Next module: how models *learn* their numbers instead of counting them.
