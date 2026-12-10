lead: So far each position has been blind to everything but itself. Attention lets every token look back at the tokens before it and pull in what's relevant. You'll build it in four small steps, from a plain average to a real self-attention head.

:::goals
- Explain why positions must share information, and why only from the past
- Compute running averages with one masked matrix multiply
- Explain queries, keys and values, and compute attention weights from them
- Explain the causal mask and the scaling by $1/\sqrt{\text{head size}}$
- Add position embeddings, and say why attention needs them
:::

## The problem: tokens can't see each other

In the bigram model, the prediction at position $t$ depends only on token $t$. To guess what follows `What lig`, it would help to know about `lig`, `What`, and ideally the whole line. So each position needs to **gather information from the positions before it**.

Only from before, never after. When the model writes text, the future doesn't exist yet. And during training, the target at position $t$ *is* token $t+1$; if position $t$ could peek at it, the model would learn to copy instead of predict.

:::callout[The rule] key
Position $t$ may use information from positions $0, 1, \ldots, t$, and nothing later.
:::

Here's the plan: four versions of the same idea, each fixing a weakness of the last.

## Version 1: average the past, with a loop

The simplest way to combine the past is to average it. For every batch and position, average the vectors of all tokens up to and including that one:

```python
torch.manual_seed(1337)
B, T, C = 4, 8, 2
x = torch.randn(B, T, C)

xbow = torch.zeros((B, T, C))          # "bag of words"
for b in range(B):
    for t in range(T):
        xbow[b, t] = x[b, :t + 1].mean(dim=0)
```

Averaging throws away a lot (it ignores order, and treats every past token as equally important), but it's a real way for information to flow forwards. The loops are slow, though.

## Version 2: the same, as one matrix multiply

You did this in Lab 1: build a lower-triangular matrix whose rows each sum to 1, and multiply.

```python
wei = torch.tril(torch.ones(T, T))
wei = wei / wei.sum(dim=1, keepdim=True)
xbow2 = wei @ x            # (T, T) @ (B, T, C) -> (B, T, C)
print(torch.allclose(xbow, xbow2))   # True
```

Row $t$ of `wei` has equal weights on columns $0..t$ and zeros after, so row $t$ of the product is the average of rows $0..t$ of `x`. Broadcasting applies the same `(T, T)` matrix to every sequence in the batch.

## Version 3: scores, a mask, and softmax

Now write the same weights a third way. It looks roundabout, but it's the form attention uses:

```python
tril = torch.tril(torch.ones(T, T))
wei = torch.zeros((T, T))                              # 1. a score for every pair: all 0 for now
wei = wei.masked_fill(tril == 0, float("-inf"))        # 2. future positions get minus infinity
wei = F.softmax(wei, dim=-1)                           # 3. each row becomes weights that sum to 1
xbow3 = wei @ x                                        # 4. weighted average
```

Softmax turns $-\infty$ into exactly 0 (since $e^{-\infty} = 0$) and spreads the rest equally, so this is the same averaging matrix. Step through it:

:::widget avg-matrix
:::

Why bother? Because of step 1. The scores were all zero, meaning "every past token is equally interesting". What if the scores came from the data, so that each token could decide how interesting each earlier token is? Tick the checkbox in the widget: with uneven scores, the weights become uneven, and each token takes more from some earlier tokens than others. That is attention. The mask and the softmax stay exactly the same.

## Version 4: self-attention

Where should the scores come from? Every token emits three vectors, each made by its own learned linear layer:

- a **query**: what am I looking for?
- a **key**: what do I contain?
- a **value**: what will I pass on to whoever attends to me?

The score between position $t$ and an earlier position $s$ is the dot product of $t$'s query with $s$'s key. A dot product is large when two vectors point the same way, so a token attends to earlier tokens whose keys match its query. Then it takes a weighted sum of their values.

$$
\text{Attention}(Q, K, V) = \text{softmax}\!\left(\frac{QK^\top}{\sqrt{d}} + \text{mask}\right) V
$$

Here $d$ is the head size, and the mask adds $-\infty$ above the diagonal. In code:

```python
torch.manual_seed(1337)
B, T, C = 4, 8, 32           # 4 sequences, 8 tokens, 32 numbers per token
x = torch.randn(B, T, C)

head_size = 16
key = nn.Linear(C, head_size, bias=False)
query = nn.Linear(C, head_size, bias=False)
value = nn.Linear(C, head_size, bias=False)

k = key(x)                                         # (B, T, 16)
q = query(x)                                       # (B, T, 16)
wei = q @ k.transpose(-2, -1) * head_size**-0.5    # (B, T, 16) @ (B, 16, T) -> (B, T, T)
wei = wei.masked_fill(tril == 0, float("-inf"))    # no looking ahead
wei = F.softmax(wei, dim=-1)                       # rows sum to 1
v = value(x)                                       # (B, T, 16)
out = wei @ v                                      # (B, T, T) @ (B, T, 16) -> (B, T, 16)
print(wei[0])
```

```output
tensor([[1.00, 0.00, 0.00, 0.00, 0.00, 0.00, 0.00, 0.00],
        [0.40, 0.60, 0.00, 0.00, 0.00, 0.00, 0.00, 0.00],
        [0.31, 0.29, 0.40, 0.00, 0.00, 0.00, 0.00, 0.00],
        [0.32, 0.22, 0.24, 0.21, 0.00, 0.00, 0.00, 0.00],
        [0.15, 0.20, 0.17, 0.15, 0.34, 0.00, 0.00, 0.00],
        [0.13, 0.25, 0.13, 0.11, 0.31, 0.07, 0.00, 0.00],
        [0.16, 0.20, 0.11, 0.11, 0.14, 0.17, 0.11, 0.00],
        [0.08, 0.12, 0.11, 0.15, 0.11, 0.11, 0.16, 0.16]])
```

The future is still blocked (zeros above the diagonal), but the weights are no longer equal: each row now depends on the actual tokens. These are random, untrained layers; training will make the weights meaningful.

:::note[Backend analogy: a soft HashMap] side analogy
`map.get(key)` returns the value whose key matches exactly. Attention compares the query with **every** key, turns the similarities into weights, and returns a blend of all the values. A fuzzy, differentiable lookup that the model learns to use.
:::

### Why divide by √head_size?

A dot product of two 16-number vectors adds up 16 products. If the numbers are random with variance 1, the sum has variance about 16. Measured on random inputs:

```output
var(k) = 1.088, var(q) = 1.059, var(q @ k.T) = 18.444, scaled by 16**-0.5: 1.153
```

Large scores are a problem for softmax: it turns them into a near one-hot vector, as if the token had already decided to attend to just one other token. Compare the same five scores, then multiplied by 8:

```output
softmax([0.1, -0.2, 0.3, -0.2, 0.5])     = [0.19, 0.14, 0.24, 0.14, 0.29]
softmax([0.1, -0.2, 0.3, -0.2, 0.5] * 8) = [0.03, 0.00, 0.16, 0.00, 0.80]
```

Near one-hot weights also pass almost no gradient to the other positions, so learning stalls. Dividing by $\sqrt{d}$ keeps the scores' variance near 1, and that's why the formula is called **scaled** dot-product attention.

## Things to know about attention

- **It's communication.** Picture every position as a node in a graph, with arrows from earlier nodes to later ones. Each node collects a weighted mix of messages along its incoming arrows, and the weights depend on the data.
- **It has no sense of order.** Attention sees the earlier tokens as an unordered set: shuffle them and each output is unchanged, because each value travels with its key. So we tell the model where each token is (next section).
- **Sequences in a batch never talk.** Attention happens inside each sequence; the batch axis just runs them in parallel.
- **"Self" attention** means queries, keys and values all come from the same tokens. Translation models also use *cross*-attention, with keys and values from a different text.
- **GPT is a decoder.** The causal mask makes it a "decoder" that can generate text. Models like BERT drop the mask so every token sees the whole sentence; they're good at understanding text, but can't generate it this way.

## Position embeddings

Since attention ignores order, add the position to each token's vector. The simplest way is a second embedding table, with one learned vector per position, added to the token embedding:

```python
self.token_embedding_table = nn.Embedding(vocab_size, n_embd)      # what the token is
self.position_embedding_table = nn.Embedding(block_size, n_embd)   # where it is

tok_emb = self.token_embedding_table(idx)                          # (B, T, C)
pos_emb = self.position_embedding_table(torch.arange(T))           # (T, C)
x = tok_emb + pos_emb                                              # (B, T, C): broadcasting from module 1
```

Now an `e` at position 3 and an `e` at position 7 have different vectors, and attention can learn patterns like "look at the previous character". It also explains why the model can't see further back than `block_size`: there are no position vectors beyond it.

:::note[Modern models] side
Learned position tables were GPT-2's approach. Many newer LLMs use rotary position embeddings (RoPE) instead, which rotate the queries and keys by position-dependent angles. Module 11 has more.
:::

## Attention inside the trained model

Here's the real thing: the course model from the Playground, with 4 layers of 4 heads each. Click characters and switch layers and heads. Look for heads that attend mostly to the previous character, heads that look back to the start of a word or line, and how layer 1 differs from layer 4.

:::widget attention
:::

## One head, as a module

Wrap version 4 into a class. This is, line for line, the `Head` in your final GPT (it gains a dropout line in module 7):

```python
class Head(nn.Module):
    """One head of causal self-attention."""

    def __init__(self, n_embd, head_size, block_size):
        super().__init__()
        self.key = nn.Linear(n_embd, head_size, bias=False)
        self.query = nn.Linear(n_embd, head_size, bias=False)
        self.value = nn.Linear(n_embd, head_size, bias=False)
        # not a parameter: a fixed mask, saved with the model
        self.register_buffer("tril", torch.tril(torch.ones(block_size, block_size)))

    def forward(self, x):
        B, T, C = x.shape
        k = self.key(x)                                              # (B, T, hs)
        q = self.query(x)                                            # (B, T, hs)
        wei = q @ k.transpose(-2, -1) * k.shape[-1] ** -0.5          # (B, T, T)
        wei = wei.masked_fill(self.tril[:T, :T] == 0, float("-inf"))
        wei = F.softmax(wei, dim=-1)
        v = self.value(x)                                            # (B, T, hs)
        return wei @ v                                               # (B, T, hs)
```

`self.tril[:T, :T]` handles inputs shorter than `block_size`, which happens when generation starts from a short prompt.

Put one head between the embeddings and a final linear layer that maps back to 65 logits, and train it exactly like the bigram model. With an 8-character context, 32 numbers per token and 7,553 parameters:

```output
step 0: train loss 4.2000, val loss 4.2047
step 1000: train loss 2.5206, val loss 2.5348
step 3000: train loss 2.4134, val loss 2.4290
step 5000: train loss 2.3964, val loss 2.4046
```

**2.40**, down from the bigram's 2.48. A modest gain from one small head and only 8 characters of context, but it's the first time the model has used context at all. The next module adds the rest of the Transformer block, and module 8 scales it up to get to 1.5.

:::exercise[Prove the model can't cheat]
How would you test that position 4's output doesn't depend on tokens at positions 5 to 7? Describe the experiment, then run it in the lab.
:::solution
Feed the model a sequence, then the same sequence with tokens 5 to 7 changed. Compare the outputs: positions 0 to 4 must be identical, and positions 5 to 7 should differ. If a single early position changes, information is leaking from the future, usually because of a missing or wrong mask. On the trained single-head model: positions 0 to 4 unchanged, `True`; positions 5 to 7 changed, `True`.
:::
:::

:::lab[Lab 6: A head of self-attention] lab06-attention 45
Implement the four versions and check they agree, write the `Head` class, run the causality test, and train a one-head model on Shakespeare to beat the bigram baseline. The stretch goal visualises what your head attends to.
:::

:::quiz
? Why must position t never use information from positions after t?
- It would make the model slower
+ When generating, the future doesn't exist yet; when training, the next token is the answer, so seeing it would be cheating
- Softmax can't handle future positions
> The causal mask makes training match generation: at every position the model predicts from the past only.

? In version 3, what does filling the upper triangle with −∞ do?
+ After softmax those weights become exactly 0, so future tokens contribute nothing
- It makes future tokens contribute negatively
- It prevents the matrix from being inverted
> $e^{-\infty} = 0$, so masked positions get zero weight, and the remaining weights still sum to 1.

? A token's query closely matches the key of the token 3 positions back. What happens?
- That token is removed from the context
+ Their dot product is large, so that token gets a large weight and its value dominates the output
- The two tokens swap places
> Score = query · key. A larger score means a larger softmax weight, so more of that token's value is mixed into the output.

? Why scale the scores by 1/√head_size?
- To make the attention weights sum to 1
+ Dot products grow with head size; without scaling, softmax becomes nearly one-hot and gradients vanish
- To reduce the number of parameters
> The variance of a dot product of d random numbers grows with d. Dividing by √d keeps the scores' spread near 1, so softmax stays soft at the start of training.

? Why does a GPT need position embeddings?
- To make the vocabulary bigger
- Because attention only works on even positions
+ Attention treats earlier tokens as an unordered set, so order must be added to the token vectors
> Without position information, "dog bites man" and "man bites dog" would look the same to attention. Adding a learned vector per position fixes it.
:::

:::recap
- Each position should gather information from itself and earlier positions only: that's the causal mask.
- A masked softmax over scores, followed by a matrix multiply, computes a weighted average of the past for every position at once.
- Self-attention gets the scores from data: query · key, scaled by $1/\sqrt{d}$. The outputs are weighted sums of values.
- Attention ignores order, so a GPT adds a learned position embedding to each token embedding.
- One head with 8 characters of context lowers validation loss from 2.48 to 2.40. The rest of the Transformer comes next.
:::
