# %% [markdown]
# # Lab 2: Tokenizer and batches
#
# Companion to **Module 2: Text to numbers** of *Build your own GPT*.
#
# You'll download Tiny Shakespeare, build a character tokenizer, split the data, and write the `get_batch` function every later lab uses. Stretch goal: train your own byte-pair encoder.
#
# Run the setup cell first. Fill in each `None`, run the check below it, and open the hidden solution only after a real attempt.

# %% [hidden]
#@title ▶ Run this first: downloads the data and sets up the checks
import os, urllib.request, torch
URLS = ["https://raw.githubusercontent.com/karpathy/char-rnn/master/data/tinyshakespeare/input.txt",
        "https://raw.githubusercontent.com/Hanee7419/career-switch-/llm-from-scratch/data/input.txt"]
if not os.path.exists("input.txt"):
    for u in URLS:
        try:
            urllib.request.urlretrieve(u, "input.txt"); break
        except Exception as e:
            print("Retrying from a backup copy:", e)

def check(cond, good="Correct!", bad="Not yet."):
    print(("✅ " + good) if cond else ("❌ " + bad))
    return bool(cond)

print("input.txt ready:", os.path.getsize("input.txt"), "bytes")

# %% [markdown]
# ## Exercise 1: read the text
# Read `input.txt` into a string called `text` (use `open(..., encoding="utf-8")`).

# %% [exercise]
text = None
print(text[:300] if text else "text is still None")

# %%
check(isinstance(text, str) and len(text) == 1115394, "1,115,394 characters of Shakespeare", "Read the whole file: text = open('input.txt', encoding='utf-8').read()")

# %% [solution]
#@title Solution
with open("input.txt", encoding="utf-8") as f:
    text = f.read()
print(text[:300])

# %% [markdown]
# ## Exercise 2: the vocabulary
# Make `chars`, the sorted list of distinct characters in `text`, and `vocab_size`, its length.

# %% [exercise]
chars = None
vocab_size = None

# %%
check(vocab_size == 65 and chars == sorted(set(text)), "65 characters, in a fixed order", "chars = sorted(set(text)); vocab_size = len(chars)")
print(repr("".join(chars)) if chars else "")

# %% [solution]
#@title Solution
chars = sorted(set(text))
vocab_size = len(chars)

# %% [markdown]
# ## Exercise 3: encode and decode
# Build the two dictionaries `stoi` (character → integer) and `itos` (integer → character), then write `encode(s)` returning a list of integers and `decode(ids)` returning a string.

# %% [exercise]
stoi = None
itos = None

def encode(s):
    return None  # your code

def decode(ids):
    return None  # your code

# %%
ok1 = check(encode("hii there") == [46, 47, 47, 1, 58, 46, 43, 56, 43], "encode works", "encode('hii there') should be [46, 47, 47, 1, 58, 46, 43, 56, 43]")
ok2 = check(decode(encode(text[1000:1500])) == text[1000:1500], "decode(encode(s)) gives back s", "decode should map each id back through itos and join the characters")

# %% [solution]
#@title Solution
stoi = {ch: i for i, ch in enumerate(chars)}
itos = {i: ch for i, ch in enumerate(chars)}

def encode(s):
    return [stoi[c] for c in s]

def decode(ids):
    return "".join(itos[i] for i in ids)

# %% [markdown]
# ## Exercise 4: one long tensor, split in two
# Encode the whole text into `data`, a `torch.long` tensor. Then put the first 90% in `train_data` and the rest in `val_data`.

# %% [exercise]
data = None
train_data = None
val_data = None

# %%
check(data is not None and data.dtype == torch.long and data.shape == (1115394,), "data is 1,115,394 token IDs", "data = torch.tensor(encode(text), dtype=torch.long)")
check(train_data is not None and len(train_data) == 1003854 and len(val_data) == 111540, "90/10 split", "n = int(0.9 * len(data)); train_data = data[:n]; val_data = data[n:]")

# %% [solution]
#@title Solution
data = torch.tensor(encode(text), dtype=torch.long)
n = int(0.9 * len(data))
train_data = data[:n]
val_data = data[n:]

# %% [markdown]
# ## Exercise 5: see the examples hiding in one chunk
# Run this. Each line is one training example: a context and the character that should come next.

# %%
block_size = 8
x = train_data[:block_size]
y = train_data[1:block_size + 1]
for t in range(block_size):
    print(f"{decode(x[:t+1].tolist())!r:>12} -> {decode([y[t].item()])!r}")

# %% [markdown]
# ## Exercise 6: `get_batch`
# Write `get_batch(split)` returning `(x, y)`, both of shape `(batch_size, block_size)`:
# - pick `batch_size` random start positions with `torch.randint(len(d) - block_size, (batch_size,))`
# - `x` stacks the chunks `d[i : i + block_size]`
# - `y` stacks the same chunks shifted by one: `d[i + 1 : i + block_size + 1]`

# %% [exercise]
batch_size = 4
block_size = 8

def get_batch(split):
    d = train_data if split == "train" else val_data
    # your code
    return None, None

# %%
torch.manual_seed(1337)
xb, yb = get_batch("train")
good_shape = xb is not None and tuple(xb.shape) == (4, 8) and tuple(yb.shape) == (4, 8)
check(good_shape, "shapes are (4, 8)", "x and y should both be (batch_size, block_size). Use torch.stack on a list of slices.")
if good_shape:
    check(torch.equal(xb[:, 1:], yb[:, :-1]), "y is x shifted left by one", "y should start one position later than x")
    print(xb); print(yb)

# %% [solution]
#@title Solution
def get_batch(split):
    d = train_data if split == "train" else val_data
    ix = torch.randint(len(d) - block_size, (batch_size,))
    x = torch.stack([d[i:i + block_size] for i in ix])
    y = torch.stack([d[i + 1:i + block_size + 1] for i in ix])
    return x, y

# %% [markdown]
# ## Stretch goal: train a tiny byte-pair encoder
# Real LLM tokenizers are learned with BPE. Implement the two helpers, then run the training cell.
# - `pair_counts(ids)`: a dict mapping each neighbouring pair `(a, b)` to how often it appears
# - `merge(ids, pair, new_id)`: a new list where every occurrence of `pair` is replaced by `new_id`

# %% [exercise]
def pair_counts(ids):
    counts = {}
    # your code
    return counts

def merge(ids, pair, new_id):
    out = []
    # your code
    return out

# %%
check(pair_counts([1, 2, 1, 2, 3]) == {(1, 2): 2, (2, 1): 1, (2, 3): 1}, "pair_counts", "Walk zip(ids, ids[1:]) and count each pair")
check(merge([1, 2, 1, 2, 3], (1, 2), 99) == [99, 99, 3], "merge", "Step through ids; when ids[i], ids[i+1] equals the pair, emit new_id and skip 2")

# %% [solution]
#@title Solution
def pair_counts(ids):
    counts = {}
    for pair in zip(ids, ids[1:]):
        counts[pair] = counts.get(pair, 0) + 1
    return counts

def merge(ids, pair, new_id):
    out, i = [], 0
    while i < len(ids):
        if i < len(ids) - 1 and (ids[i], ids[i + 1]) == pair:
            out.append(new_id); i += 2
        else:
            out.append(ids[i]); i += 1
    return out

# %%
# Train 30 merges on the first 20,000 characters, starting from our 65 character tokens.
ids = encode(text[:20000])
vocab = {i: ch for i, ch in itos.items()}
merges = {}
for k in range(30):
    counts = pair_counts(ids)
    best = max(counts, key=counts.get)
    new_id = vocab_size + k
    ids = merge(ids, best, new_id)
    merges[best] = new_id
    vocab[new_id] = vocab[best[0]] + vocab[best[1]]
    print(f"merge {k+1:2d}: {vocab[best[0]]!r} + {vocab[best[1]]!r} -> {vocab[new_id]!r}")
print(f"\n20,000 characters became {len(ids):,} tokens ({20000/len(ids):.2f} characters per token)")

# %% [markdown]
# ## Done
# Back to the lesson for the quiz. Next module: your first language model, built by counting.
