lead: Every number inside a GPT lives in a tensor. Get comfortable with shapes, indexing, broadcasting and matrix multiplication, and the rest of the course becomes readable.

:::goals
- Create tensors and read their shape, data type and device
- Index and slice them, including the `(B, T, C)` shapes a GPT uses everywhere
- Predict what broadcasting will do before you run the code
- Explain matrix multiplication and why it does most of a neural network's work
- Move computation onto a GPU
:::

## What a tensor is

A **tensor** is a block of numbers arranged along some number of axes (also called dimensions). You already know the small cases:

- 0 axes: a single number, a **scalar**, like `3.7`
- 1 axis: a **vector**, like `[1, 2, 3]`
- 2 axes: a **matrix**, rows and columns
- 3 or more axes: just "a tensor". A batch of sentences, each a list of tokens, each token a list of numbers, is 3 axes.

:::note[Java analogy] side analogy
A tensor is like `float[][][]`, except it's stored as **one flat block of memory** plus a little metadata saying how to read it as rows and columns. That's why reshaping is nearly free: only the metadata changes. Every element has the same type, and the block can live in GPU memory.
:::

In PyTorch you make one with `torch.tensor`:

```python
import torch

x = torch.tensor([[1., 2., 3.],
                  [4., 5., 6.]])
print(x)
print(x.shape, x.dtype, x.device, x.ndim)
```

```output
tensor([[1., 2., 3.],
        [4., 5., 6.]])
torch.Size([2, 3]) torch.float32 cpu 2
```

Four properties matter all the time:

- **shape**: the size along each axis. `[2, 3]` means 2 rows of 3.
- **dtype**: the number type. `float32` for weights and activations; `int64` (PyTorch calls it `long`) for token IDs.
- **device**: where it lives, `cpu` or `cuda` (an NVIDIA GPU).
- **ndim**: how many axes.

You'll rarely type numbers in by hand. These helpers make tensors for you:

```python
torch.zeros(2, 3)      # all zeros, shape (2, 3)
torch.ones(4, 4)       # all ones
torch.arange(6)        # tensor([0, 1, 2, 3, 4, 5])
torch.manual_seed(1337)
torch.randn(2, 3)      # random numbers from a normal (bell-curve) distribution
```

`torch.manual_seed` fixes the random number generator, so you get the same "random" numbers every run. That makes bugs reproducible, which you'll appreciate.

## The shapes you'll meet in this course

A GPT passes a handful of tensor shapes around. Learn these letters now and every later line of code will read like a sentence.

| Letter | Means | Value in our model |
|---|---|---|
| `B` | batch size: how many independent text chunks are processed together | 32 |
| `T` | time: how many tokens in each chunk (the context length) | up to 128 |
| `C` | channels: how many numbers describe each token | 128 |
| `V` | vocabulary size: how many different tokens exist | 65 |

| Tensor | Shape | What it holds |
|---|---|---|
| a batch of token IDs | `(B, T)` | integers from 0 to 64 |
| those tokens as vectors | `(B, T, C)` | one 128-number vector per token |
| the model's output scores | `(B, T, V)` | 65 scores for every position |

When a line of code confuses you, write the shape of every tensor next to it as a comment. Experienced ML engineers do this constantly; the code in this course does it too.

## Indexing and slicing

Indexing works like Python lists, with one index per axis, separated by commas. A `:` on its own means "everything along this axis", and negative numbers count from the end.

```python
x = torch.arange(12).view(3, 4)   # 12 numbers arranged as 3 rows of 4
print(x)
print(x[0])        # first row
print(x[:, 1])     # column 1 of every row
print(x[1:, :2])   # rows 1 onwards, first two columns
print(x[:, -1])    # the last column
```

```output
tensor([[ 0,  1,  2,  3],
        [ 4,  5,  6,  7],
        [ 8,  9, 10, 11]])
tensor([0, 1, 2, 3])
tensor([1, 5, 9])
tensor([[4, 5],
        [8, 9]])
tensor([ 3,  7, 11])
```

`x[:, -1]` will come back in module 9: given model outputs of shape `(B, T, V)`, `logits[:, -1, :]` picks the scores at the last position, the ones that predict the next token.

### Indexing with a tensor of IDs

You can index with another tensor. This picks whole rows, in whatever order the IDs say:

```python
table = torch.tensor([[0.1, 0.2],
                      [0.3, 0.4],
                      [0.5, 0.6]])
ids = torch.tensor([2, 0, 2])
print(table[ids])
```

```output
tensor([[0.5000, 0.6000],
        [0.1000, 0.2000],
        [0.5000, 0.6000]])
```

Remember this one. It's exactly what an **embedding table** does in module 5: token ID 2 becomes row 2 of a learned table. A lookup, nothing more.

## Arithmetic and broadcasting

`+`, `-`, `*`, `/` work element by element on tensors of the same shape. The interesting part is what happens when shapes differ. PyTorch **broadcasts**: it stretches the smaller tensor to match, without copying any data.

```python
a = torch.ones(2, 3)
b = torch.tensor([10., 20., 30.])   # shape (3,)
print(a + b)                          # b is added to every row
```

```output
tensor([[11., 21., 31.],
        [11., 21., 31.]])
```

:::callout[The broadcasting rule] key
Line the two shapes up **from the right**. Each pair of sizes must be equal, or one of them must be 1 (or missing). An axis of size 1 gets stretched to match the other.
:::

Some examples:

| Left | Right | Result | Why |
|---|---|---|---|
| `(2, 3)` | `(3,)` | `(2, 3)` | `(3,)` acts like `(1, 3)`, stretched over 2 rows |
| `(2, 1)` | `(1, 3)` | `(2, 3)` | both axes stretch |
| `(B, T, C)` | `(T, C)` | `(B, T, C)` | the same `(T, C)` is added to every batch item |
| `(3, 4)` | `(3,)` | error | right-aligned, 4 and 3 don't match |

The third row is real: in module 6 you'll add **position embeddings** of shape `(T, C)` to token embeddings of shape `(B, T, C)`, and broadcasting adds the same position information to every sequence in the batch.

:::note[The keepdim trap] side warn
Broadcasting is also the source of the sneakiest bugs, because a wrong shape can still broadcast silently and give garbage. Module 3 has a famous example. When in doubt, print the shapes.
:::

## Reductions: sum, mean, max

A **reduction** collapses an axis. You choose which one with `dim`:

```python
x = torch.tensor([[1., 2., 3.],
                  [4., 5., 6.]])
print(x.sum())          # everything: 21
print(x.sum(dim=0))     # down the columns: [5, 7, 9]
print(x.sum(dim=1))     # along each row: [6, 15]
print(x.mean(dim=1, keepdim=True))
print(x.argmax(dim=1))  # position of the biggest value in each row
```

```output
tensor(21.)
tensor([5., 7., 9.])
tensor([ 6., 15.])
tensor([[2.],
        [5.]])
tensor([2, 2])
```

`keepdim=True` keeps the reduced axis with size 1, so the result is `(2, 1)` instead of `(2,)`. That matters: a `(2, 1)` column broadcasts correctly against the `(2, 3)` original, so `x - x.mean(dim=1, keepdim=True)` subtracts each row's own mean. That's the first line of **LayerNorm** in module 7.

## Matrix multiplication

This is the operation to understand deeply, because a large language model spends most of its time doing it.

Multiplying a matrix $A$ of shape $(n, k)$ by a matrix $B$ of shape $(k, m)$ gives a matrix of shape $(n, m)$. Each output entry is a **dot product**: one row of $A$ times one column of $B$, multiplied element by element and summed.

$$
(AB)_{ij} = \sum_{p=1}^{k} A_{ip} \, B_{pj}
$$

The inner sizes ($k$) must match and disappear. The outer sizes ($n$ and $m$) are the result's shape. In PyTorch the operator is `@`:

```python
A = torch.tensor([[1., 2.],
                  [3., 4.],
                  [5., 6.]])          # (3, 2)
W = torch.tensor([[1., 0., 2.],
                  [0., 1., 3.]])      # (2, 3)
print(A @ W)                          # (3, 2) @ (2, 3) -> (3, 3)
```

```output
tensor([[ 1.,  2.,  8.],
        [ 3.,  4., 18.],
        [ 5.,  6., 28.]])
```

Check one entry by hand: row 0 of `A` is `[1, 2]`, column 2 of `W` is `[2, 3]`, and $1 \cdot 2 + 2 \cdot 3 = 8$.

:::note[For engineers] side math
You met this as a linear transformation: each row of `A` is a vector, and `W` maps it from a 2-dimensional space to a 3-dimensional one. A neural network layer is exactly that: a learned linear map, usually followed by a simple non-linear function.
:::

### Batched matrix multiply

With more than two axes, `@` treats everything except the last two axes as a batch and multiplies matching pairs. Two cases appear in every GPT:

```python
x = torch.randn(4, 8, 32)      # (B, T, C): 4 sequences, 8 tokens, 32 numbers each
W = torch.randn(32, 16)        # a weight matrix
print((x @ W).shape)           # every token vector is mapped 32 -> 16

q = torch.randn(4, 8, 16)
k = torch.randn(4, 8, 16)
print((q @ k.transpose(-2, -1)).shape)   # (B, T, 16) @ (B, 16, T) -> (B, T, T)
```

```output
torch.Size([4, 8, 16])
torch.Size([4, 8, 8])
```

The first is what a linear layer does. The second is a preview of attention: a `(T, T)` table holding one score for every pair of positions. You'll build it in module 6.

### A linear layer is a matrix multiply

PyTorch packages "multiply by a learned matrix, add a learned vector" as `nn.Linear`:

```python
lin = torch.nn.Linear(32, 16)   # maps 32 numbers to 16
print(lin.weight.shape, lin.bias.shape)
print(lin(x).shape)
```

```output
torch.Size([16, 32]) torch.Size([16])
torch.Size([4, 8, 16])
```

Internally it computes $y = x W^\top + b$. The weight is stored as `(out, in)`, which is why it's transposed. You'll rely on this exact layout in module 10 when you rewrite the model in JavaScript.

## Changing shape: view and transpose

- `x.view(a, b)` reinterprets the same numbers with a new shape. The total count must stay the same, and `-1` means "work this size out for me".
- `x.transpose(i, j)` swaps two axes.

```python
x = torch.arange(24).view(2, 3, 4)
print(x.view(6, 4).shape)      # torch.Size([6, 4])
print(x.view(-1).shape)        # torch.Size([24])
print(x.transpose(1, 2).shape) # torch.Size([2, 4, 3])
```

You'll use `view` in module 5 to flatten `(B, T, V)` outputs into `(B*T, V)`, because PyTorch's loss function wants one row per prediction.

## Devices: using the GPU

A GPU has thousands of small cores that do multiply-adds in parallel, which is exactly the shape of the work in matrix multiplication. Moving work there is one line:

```python
device = "cuda" if torch.cuda.is_available() else "cpu"
x = torch.randn(1000, 1000, device=device)
y = x @ x            # runs on the GPU if there is one
```

The rule: every tensor taking part in one operation must be on the same device. The error message `Expected all tensors to be on the same device` means you forgot a `.to(device)` somewhere.

:::exercise[Predict the shapes]
Without running anything, write down the shape of each result, or "error".

1. `torch.zeros(5, 3) + torch.zeros(3)`
2. `torch.zeros(5, 3) @ torch.zeros(3, 7)`
3. `torch.zeros(2, 5, 3) @ torch.zeros(3, 4)`
4. `torch.zeros(5, 3).sum(dim=0)`
5. `torch.zeros(5, 3).mean(dim=1, keepdim=True)`
6. `torch.zeros(5, 3) + torch.zeros(5)`
:::solution
1. `(5, 3)`: the `(3,)` broadcasts across the 5 rows.
2. `(5, 7)`: the inner 3s match and disappear.
3. `(2, 5, 4)`: the batch axis 2 is carried along.
4. `(3,)`: summing down the 5 rows leaves 3 column totals.
5. `(5, 1)`: one mean per row, axis kept.
6. Error: right-aligned, 3 and 5 don't match. `torch.zeros(5, 1)` would have worked.
:::
:::

:::lab[Lab 1: Tensor drills] lab01-tensors 30
Short drills on everything above, each with an automatic check. You'll finish by writing a function that computes the average of every row "so far" (rows 0..t for each t), which is the very first step towards attention.
:::

:::quiz
? A batch of token IDs has shape `(32, 128)`. What do the two numbers mean?
- 32 tokens, each described by 128 numbers
+ 32 sequences, each 128 tokens long
- 32 layers with 128 heads
> In this course the convention is `(B, T)`: batch first, then time (position in the sequence).

? What is the shape of `torch.zeros(4, 8, 32) @ torch.zeros(32, 16)`?
- `(4, 8, 32)`
+ `(4, 8, 16)`
- `(32, 16)`
- It's an error
> The leading `(4, 8)` axes are a batch, carried through. The inner 32s match and disappear, leaving 16.

? Token embeddings have shape `(B, T, C)` and position embeddings `(T, C)`. What does `tok + pos` do?
+ Adds the same position vectors to every sequence in the batch
- Raises an error because the shapes are different
- Adds the position vectors only to the first sequence
> Right-align the shapes: `(B, T, C)` and `(T, C)`. The missing batch axis broadcasts, so all B sequences get the same position information.

? Why does `nn.Linear(32, 16)` store a weight of shape `(16, 32)`?
- It's a bug in PyTorch
+ PyTorch stores weights as (out, in) and computes x times the transpose of W, plus b
- Because the input has 16 features
> The layout is (out_features, in_features). It matters when you reimplement the forward pass by hand in module 10.

? What does `x.mean(dim=1, keepdim=True)` give for `x` of shape `(5, 3)`?
- A single number
- Shape `(3,)`
+ Shape `(5, 1)`
- Shape `(1, 3)`
> One mean per row (dim 1 is reduced), and keepdim leaves that axis in place with size 1, so it broadcasts back against `x`.
:::

:::recap
- A tensor is an n-dimensional block of numbers with a shape, a dtype and a device.
- Our model's key shapes: `(B, T)` for token IDs, `(B, T, C)` for token vectors, `(B, T, V)` for output scores.
- Broadcasting lines shapes up from the right; size-1 axes stretch. It's powerful and easy to get silently wrong.
- `A @ B` multiplies matrices; batched versions carry the leading axes along. `nn.Linear` is a matrix multiply plus a bias.
- Put every tensor in an operation on the same device; the GPU makes matrix multiplies fast.
:::
