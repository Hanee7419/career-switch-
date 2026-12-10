# %% [markdown]
# # Lab 1: Tensor drills
#
# Companion to **Module 1: Tensors** of *Build your own GPT*.
#
# **How labs work**
# 1. Run the setup cell below first (Shift + Enter).
# 2. In each exercise, replace the `None` or `...` with your code, then run the cell. The check prints ✅ or tells you what's off.
# 3. Each exercise has a hidden **Solution** cell underneath. Open it only after a real attempt: click *Show code*.
#
# Tip: save your own copy first with **File → Save a copy in Drive**.

# %% [hidden]
#@title ▶ Run this first: sets up the automatic checks
import torch
torch.manual_seed(0)

def check(cond, good="Correct!", bad="Not yet."):
    print(("✅ " + good) if cond else ("❌ " + bad))
    return bool(cond)

def same(a, b, tol=1e-5):
    try:
        a, b = torch.as_tensor(a), torch.as_tensor(b)
        return a.shape == b.shape and torch.allclose(a.float(), b.float(), atol=tol)
    except Exception:
        return False

print("Setup done. PyTorch", torch.__version__)

# %% [markdown]
# ## Exercise 1: make a tensor
# Create `x`: the integers 0 to 11 arranged as **3 rows of 4**. Use `torch.arange` and `.view`.

# %% [exercise]
x = None  # your code here
print(x)

# %%
check(x is not None and same(x, torch.tensor([[0, 1, 2, 3], [4, 5, 6, 7], [8, 9, 10, 11]])),
      "x is a 3×4 tensor of 0..11", "x should print as 3 rows: 0-3, 4-7, 8-11. Try torch.arange(12).view(3, 4)")

# %% [solution]
#@title Solution
x = torch.arange(12).view(3, 4)
print(x)

# %% [markdown]
# ## Exercise 2: slicing
# Using `x` from exercise 1, fill in:
# - `row1`: the second row → `[4, 5, 6, 7]`
# - `last_col`: the last column → `[3, 7, 11]`
# - `corner`: the bottom-right 2×2 block → `[[6, 7], [10, 11]]`

# %% [exercise]
row1 = None
last_col = None
corner = None

# %%
check(same(row1, [4, 5, 6, 7]), "row1", "row1 should be [4, 5, 6, 7]: x[1]")
check(same(last_col, [3, 7, 11]), "last_col", "last_col should be [3, 7, 11]: every row, last column → x[:, -1]")
check(same(corner, [[6, 7], [10, 11]]), "corner", "corner should be [[6, 7], [10, 11]]: rows from 1 on, columns from 2 on")

# %% [solution]
#@title Solution
row1 = x[1]
last_col = x[:, -1]
corner = x[1:, 2:]

# %% [markdown]
# ## Exercise 3: embedding lookup is indexing
# `table` has one row of 3 numbers per token ID (5 IDs). Look up the rows for the IDs in `ids`, in order, to get a tensor of shape `(4, 3)`. One line, no loops.

# %% [exercise]
table = torch.randn(5, 3)
ids = torch.tensor([4, 0, 0, 2])
looked_up = None

# %%
check(same(looked_up, torch.stack([table[4], table[0], table[0], table[2]])),
      "That's exactly what nn.Embedding does inside.", "Index the table with the ids tensor directly: table[ids]")

# %% [solution]
#@title Solution
looked_up = table[ids]

# %% [markdown]
# ## Exercise 4: broadcasting position information
# `tok` holds a batch of token vectors, shape `(B, T, C) = (4, 8, 16)`. `pos` holds one vector per position, shape `(T, C) = (8, 16)`.
# Add the right position vector to every token in every sequence. One line.

# %% [exercise]
tok = torch.randn(4, 8, 16)
pos = torch.randn(8, 16)
both = None

# %%
expected = torch.stack([tok[b] + pos for b in range(4)])
check(same(both, expected), "Broadcasting stretched pos across the batch.", "Shapes (4, 8, 16) and (8, 16) broadcast: just add them")

# %% [solution]
#@title Solution
both = tok + pos

# %% [markdown]
# ## Exercise 5: centre every row
# For `m` of shape `(5, 3)`, subtract **each row's own mean** from that row, so every row of `centred` has mean 0. Use `keepdim=True`. This is the first line of LayerNorm (module 7).

# %% [exercise]
m = torch.randn(5, 3) * 3 + 7
centred = None

# %%
check(centred is not None and same(centred.mean(dim=1), torch.zeros(5), 1e-5) and same(centred, m - m.mean(1, keepdim=True)),
      "Every row now has mean 0.", "Use m - m.mean(dim=1, keepdim=True). Without keepdim the shapes broadcast the wrong way.")

# %% [solution]
#@title Solution
centred = m - m.mean(dim=1, keepdim=True)

# %% [markdown]
# ## Exercise 6: matrix multiply by hand
# Write `matmul(A, B)` with plain Python loops (no `@`, no `torch.matmul`). `A` is `(n, k)`, `B` is `(k, m)`; the result is `(n, m)` where entry `[i, j]` is the sum over `p` of `A[i, p] * B[p, j]`.

# %% [exercise]
def matmul(A, B):
    n, k = A.shape
    k2, m = B.shape
    assert k == k2, "inner sizes must match"
    out = torch.zeros(n, m)
    # your loops here
    return out

# %%
A, Bm = torch.randn(3, 4), torch.randn(4, 2)
check(same(matmul(A, Bm), A @ Bm, 1e-4), "Your loops agree with A @ B.", "Three nested loops: i over rows of A, j over columns of B, p over the shared size")

# %% [solution]
#@title Solution
def matmul(A, B):
    n, k = A.shape
    k2, m = B.shape
    assert k == k2, "inner sizes must match"
    out = torch.zeros(n, m)
    for i in range(n):
        for j in range(m):
            s = 0.0
            for p in range(k):
                s += A[i, p] * B[p, j]
            out[i, j] = s
    return out

# %% [markdown]
# ## Exercise 7: a linear layer, by hand
# `nn.Linear(5, 3)` stores `weight` of shape `(3, 5)` and `bias` of shape `(3,)`, and computes `x @ weight.T + bias`. Reproduce `lin(xin)` yourself.

# %% [exercise]
lin = torch.nn.Linear(5, 3)
xin = torch.randn(2, 5)
manual = None

# %%
check(same(manual, lin(xin).detach()), "You just did a neural network layer by hand.", "Use xin @ lin.weight.T + lin.bias")

# %% [solution]
#@title Solution
manual = xin @ lin.weight.T + lin.bias

# %% [markdown]
# ## Exercise 8: the average of the past (the seed of attention)
# For `seq` of shape `(T, C)`, build `avg` where row `t` is the **mean of rows 0..t** of `seq`.
#
# **Part A:** with a loop. **Part B:** with one matrix multiply: make a `(T, T)` lower-triangular matrix with `torch.tril(torch.ones(T, T))`, divide each row by its sum so rows add to 1, then multiply by `seq`.

# %% [exercise]
T, C = 6, 2
seq = torch.randn(T, C)

avg_loop = torch.zeros(T, C)
# Part A: your loop here

wei = None       # Part B: the (T, T) weights
avg_matrix = None

# %%
truth = torch.stack([seq[:t + 1].mean(0) for t in range(T)])
check(same(avg_loop, truth), "Part A: loop version", "Row t should be seq[:t+1].mean(dim=0)")
check(same(avg_matrix, truth), "Part B: one matmul gives the same answer. This trick is the heart of module 6.",
      "wei = torch.tril(torch.ones(T, T)); wei = wei / wei.sum(1, keepdim=True); avg_matrix = wei @ seq")

# %% [solution]
#@title Solution
avg_loop = torch.zeros(T, C)
for t in range(T):
    avg_loop[t] = seq[:t + 1].mean(dim=0)

wei = torch.tril(torch.ones(T, T))
wei = wei / wei.sum(dim=1, keepdim=True)
avg_matrix = wei @ seq
print(wei)

# %% [markdown]
# ## Exercise 9: try the GPU (optional)
# Turn on a GPU (**Runtime → Change runtime type → T4 GPU**), then run this cell. It times a large matrix multiply on the CPU and, if available, on the GPU.

# %%
import time
device = "cuda" if torch.cuda.is_available() else "cpu"
big = torch.randn(2048, 2048)
t0 = time.time(); _ = big @ big; cpu_s = time.time() - t0
print(f"CPU: {cpu_s*1000:.0f} ms")
if device == "cuda":
    g = big.to(device); _ = g @ g; torch.cuda.synchronize()
    t0 = time.time(); _ = g @ g; torch.cuda.synchronize(); gpu_s = time.time() - t0
    print(f"GPU: {gpu_s*1000:.1f} ms  ({cpu_s/gpu_s:.0f}× faster)")
else:
    print("No GPU in this session. That's fine for now; you'll need one in module 8.")

# %% [markdown]
# ## Done
# Head back to the lesson for the quiz, then mark Module 1 as done. Next up: turning Shakespeare into numbers.
