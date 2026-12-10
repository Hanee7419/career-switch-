lead: One head of attention gave a small gain. A Transformer block adds the ideas that make attention work at depth: several heads in parallel, a feed-forward network for every token, residual connections and layer normalisation. Once you have one block, you can stack as many as you like.

:::goals
- Build multi-head attention from several heads and an output projection
- Explain what the feed-forward layer adds: communication, then computation
- Explain residual connections and why deep networks need them
- Use LayerNorm, and say where it goes
- Use dropout against overfitting, and know when it's on
- Assemble a `Block` and check that its shapes stack
:::

## The shape of a block

A Transformer block takes a `(B, T, C)` tensor and returns one of the same shape. Inside, it does two things, each wrapped the same way:

```python
x = x + self.sa(self.ln1(x))     # communicate: every token gathers from earlier tokens
x = x + self.ffwd(self.ln2(x))   # compute: every token processes what it gathered
```

Attention is where tokens talk to each other. The feed-forward network is where each token, on its own, thinks about what it heard. The `x + ...` and the `ln` calls are what make it possible to stack many blocks. Let's take the pieces one at a time.

## Multi-head attention

One head computes one set of attention weights, so it can only follow one kind of relationship at a time. But a character might want to know several things at once: what came just before it, where the current word started, and who is speaking. So we run several heads in parallel, each with its own query, key and value layers, and concatenate their outputs.

To keep the cost the same, each head is smaller: with `n_embd = 128` and 4 heads, each head has `head_size = 32`. Four outputs of 32 numbers, concatenated, give 128 again. A final linear layer, the **projection**, mixes the heads' results together:

```python
class MultiHeadAttention(nn.Module):
    """Several heads in parallel; their outputs are concatenated and projected back."""

    def __init__(self, cfg):
        super().__init__()
        head_size = cfg.n_embd // cfg.n_head
        self.heads = nn.ModuleList([Head(cfg, head_size) for _ in range(cfg.n_head)])
        self.proj = nn.Linear(head_size * cfg.n_head, cfg.n_embd)
        self.dropout = nn.Dropout(cfg.dropout)

    def forward(self, x):
        out = torch.cat([h(x) for h in self.heads], dim=-1)   # (B, T, n_embd)
        return self.dropout(self.proj(out))
```

`nn.ModuleList` is a list that PyTorch knows holds layers, so their parameters get registered and trained. A plain Python list would hide them from the optimizer.

:::note[Config objects] side analogy
From here on, layers take a `cfg` with fields like `n_embd`, `n_head` and `dropout`. It's a Python dataclass, the equivalent of a Java record; module 8 shows it in full. Passing one object beats threading six numbers through every constructor.
:::

In the trained course model you can see the heads specialise: switch heads in the Module 6 attention widget and the patterns differ. Nobody assigns those jobs; they emerge from training.

## Feed-forward: computation per token

After attention, each token holds a mix of information from its past. The feed-forward network processes that mix, **independently at every position**, with the same weights:

```python
class FeedForward(nn.Module):
    """A small MLP applied to every position on its own: expand 4x, GELU, shrink back."""

    def __init__(self, cfg):
        super().__init__()
        self.net = nn.Sequential(
            nn.Linear(cfg.n_embd, 4 * cfg.n_embd),   # 128 -> 512
            nn.GELU(approximate="tanh"),
            nn.Linear(4 * cfg.n_embd, cfg.n_embd),   # 512 -> 128
            nn.Dropout(cfg.dropout),
        )

    def forward(self, x):
        return self.net(x)
```

Expanding to 4 × the width comes from the original Transformer paper and is still the common choice. The non-linearity in the middle is essential: without it, two linear layers in a row collapse into one linear layer, and the network could only compute linear functions however deep it was.

**GELU** is a smooth version of ReLU (which is just $\max(0, x)$): negative inputs are mostly squashed towards zero, positive ones pass nearly unchanged, with a gentle curve instead of a sharp corner. GPT-2 uses the `tanh` approximation, and so do we, because it's easy to write in JavaScript in module 10:

$$
\text{GELU}(x) \approx \tfrac{1}{2}\,x\left(1 + \tanh\!\left(\sqrt{2/\pi}\,\big(x + 0.044715\,x^3\big)\right)\right)
$$

:::note[Where the parameters live] side
In each of our blocks, attention has 65,664 parameters and the feed-forward network 131,712: two thirds of the block. In big LLMs, the feed-forward layers are often described as where much of the model's stored knowledge lives.
:::

## Residual connections

Stack many layers naively, `x = layer3(layer2(layer1(x)))`, and training gets hard: the gradient has to pass back through every layer, and it can shrink or blow up on the way. Deep networks used to be very hard to train for this reason.

The fix is almost embarrassingly simple: instead of replacing `x`, each sub-layer **adds** to it:

```python
x = x + self.sa(self.ln1(x))
```

Think of `x` as a stream that flows through the whole network, the **residual stream**. Each sub-layer reads from the stream and writes a correction back into it. Remember the rule from module 4: addition passes gradients through unchanged. So the gradient from the loss flows straight down the stream to the embeddings, and each sub-layer gets its share along the way. People call it a gradient superhighway.

:::note[Backend analogy] side analogy
It's like middleware that adds headers to a request instead of rewriting it: whatever a layer does, the original still gets through. A layer that has learned nothing useful yet just adds roughly zero.
:::

There's a second benefit. With small initial weights, every block starts out adding almost nothing, so a freshly built 4-block network behaves almost like a simple bigram model and then gradually learns to use its depth.

## Layer normalisation

As activations pass through many layers, their scale can drift: some tokens' vectors get huge, others tiny. **LayerNorm** resets each token's vector to mean 0 and variance 1 across its `C` numbers, then applies a learned scale $\gamma$ and shift $\beta$ (one of each per channel) so the network can still choose the scale it wants:

$$
\text{LN}(x) = \gamma \odot \frac{x - \mu}{\sqrt{\sigma^2 + \epsilon}} + \beta
$$

$\mu$ and $\sigma^2$ are the mean and variance of that one token's vector, and $\epsilon = 10^{-5}$ avoids dividing by zero. You can check PyTorch's version against the formula:

```python
x = torch.randn(2, 3, 8) * 4 + 3              # badly scaled vectors
ln = nn.LayerNorm(8)
mean = x.mean(dim=-1, keepdim=True)
var = x.var(dim=-1, keepdim=True, unbiased=False)
manual = (x - mean) / torch.sqrt(var + 1e-5) * ln.weight + ln.bias
print(torch.allclose(manual, ln(x), atol=1e-5))   # True
```

That `keepdim=True` from module 1 is doing exactly what it was introduced for.

Where does LayerNorm go? The original Transformer normalised *after* each residual addition. GPT-2 and most models since normalise *before* each sub-layer, inside the residual branch (`self.sa(self.ln1(x))`), plus one final LayerNorm after the last block. This "pre-norm" layout trains more reliably, and it's what we use.

## Dropout

**Dropout** fights overfitting. During training, it randomly zeroes a fraction `p` of the numbers passing through it, and scales the survivors up by $1/(1-p)$ so the average stays the same. The network can't rely on any single path, so it learns more robust patterns. In evaluation mode, dropout does nothing:

```python
drop = nn.Dropout(0.5)
a = torch.ones(10)
print(drop(a))      # training mode: tensor([0., 0., 2., 0., 0., 0., 2., 2., 0., 2.])
drop.eval()
print(drop(a))      # eval mode:     tensor([1., 1., 1., 1., 1., 1., 1., 1., 1., 1.])
```

This is why `estimate_loss` switches to `model.eval()`. GPTs apply dropout to the attention weights, after the attention projection, and at the end of the feed-forward network. Our small course model barely overfits, so it uses `dropout = 0.0`; bigger models in this course use 0.1 to 0.2.

## The Block

Put it together:

```python
class Block(nn.Module):
    """Transformer block: communicate (attention), then compute (feed-forward)."""

    def __init__(self, cfg):
        super().__init__()
        self.ln1 = nn.LayerNorm(cfg.n_embd)
        self.sa = MultiHeadAttention(cfg)
        self.ln2 = nn.LayerNorm(cfg.n_embd)
        self.ffwd = FeedForward(cfg)

    def forward(self, x):
        x = x + self.sa(self.ln1(x))     # residual connection around attention
        x = x + self.ffwd(self.ln2(x))   # residual connection around feed-forward
        return x
```

Input `(B, T, C)`, output `(B, T, C)`. Because the shape doesn't change, blocks stack: `nn.Sequential(*[Block(cfg) for _ in range(n_layer)])`. Our model stacks 4; GPT-2 small stacks 12; the largest GPT-2 stacks 48.

## An experiment: do residuals and LayerNorm matter?

Here are three versions of the same 6-block model (64 channels, 4 heads, 32-character context), trained for 1,500 steps with identical settings and random seed. The only differences are the residual connections and the LayerNorms:

| Version | Val loss, step 0 | step 500 | step 1,000 | step 1,500 |
|---|---|---|---|---|
| Residuals + LayerNorm (the real block) | 4.36 | 2.16 | 1.98 | **1.92** |
| No residual connections | 4.43 | 3.33 | 3.35 | **3.34** |
| No LayerNorm | 4.68 | 2.12 | 1.96 | **1.90** |

Without residual connections, the network gets stuck at 3.34, and stays there. That's exactly the loss of a model that ignores context and predicts each character by its overall frequency in the text (3.35). The gradient can't get through six blocks in a row, so the model never learns to use attention at all. With residuals, the identical network reaches 1.92.

Removing LayerNorm made no real difference here: 1.90 against 1.92 is within the noise. That's an honest result, not a typo. At 6 layers, 64 channels and a modest learning rate, the activations stay well behaved anyway. LayerNorm earns its place in deeper and wider models trained longer with larger learning rates, where unnormalised activations drift and training becomes unstable. That's why every modern LLM keeps some form of it; many use a simplified variant called RMSNorm.

## The whole GPT, one step away

You now have every component. Module 8 assembles them:

```python
tok_emb + pos_emb  →  Block × n_layer  →  LayerNorm  →  Linear(n_embd, vocab_size)  →  logits
```

:::exercise[Count one block's parameters]
For `n_embd = C` and no biases in the query, key and value layers, count the parameters in one `Block`. Check your formula with $C = 128$: you should get 197,888.
:::hint
Attention: three $C \times C$ matrices for query, key and value across all heads, plus the $C \times C$ projection and its $C$ biases. Feed-forward: $C \times 4C$ plus $4C$ biases, then $4C \times C$ plus $C$ biases. Each LayerNorm has $2C$.
:::
:::solution
Attention: $3C^2 + C^2 + C = 4C^2 + C$. Feed-forward: $4C^2 + 4C + 4C^2 + C = 8C^2 + 5C$. Two LayerNorms: $4C$. Total: $12C^2 + 10C$. For $C = 128$: $12 \times 16{,}384 + 1{,}280 = 197{,}888$.
:::
:::

:::lab[Lab 7: The Transformer block] lab07-block 40
Implement multi-head attention, the feed-forward network and the block, with checks for shapes, parameter counts and causality. You'll also implement LayerNorm by hand, and repeat the residual experiment yourself on a small model.
:::

:::quiz
? Why use 4 heads of size 32 rather than 1 head of size 128?
- It has more parameters
+ For about the same cost, the heads can follow different relationships at the same time
- Heads of size 128 are not allowed
> Total compute is about the same; the benefit is diversity, with each head learning its own attention pattern.

? What does the feed-forward network do that attention doesn't?
+ It processes each token's gathered information on its own, with a non-linearity
- It lets tokens see future positions
- It converts logits into probabilities
> Attention moves information between positions. The feed-forward network computes on it, position by position.

? Why does `x = x + sublayer(x)` help train deep networks?
- It halves the number of parameters
+ Addition passes gradients through unchanged, so every layer gets a clean gradient signal from the loss
- It prevents the model from overfitting
> The residual stream is a direct path from the loss to every layer. Without it, gradients must squeeze through every sub-layer in sequence.

? What does LayerNorm normalise over?
- Over the batch, for each channel
+ Over the channels of each token's vector, separately for every token
- Over the time axis, for each sequence
> Each token's C numbers are shifted to mean 0 and scaled to variance 1, then a learned scale and shift are applied.

? When is dropout active?
- Always, in training and in generation
+ Only in training mode; `model.eval()` switches it off for measuring and generating
- Only during generation, to make the text more varied
> Dropout is a training-time regulariser. In `eval()` mode it passes everything through unchanged, so measurements and generated text use the full network.
:::

:::recap
- A block is: `x = x + attention(LN(x))`, then `x = x + feedforward(LN(x))`. Shape in equals shape out, so blocks stack.
- Multi-head attention runs smaller heads in parallel, concatenates them and projects back to `n_embd`.
- The feed-forward network (expand 4×, GELU, shrink) computes on each token independently, and holds two thirds of each block's parameters.
- Residual connections give gradients a direct path: without them, even our 6-block test model learned nothing beyond letter frequencies. LayerNorm keeps every token's vector well scaled; it matters more as models get deeper and training gets more aggressive.
- Dropout randomly zeroes activations during training only; `model.eval()` turns it off.
:::
