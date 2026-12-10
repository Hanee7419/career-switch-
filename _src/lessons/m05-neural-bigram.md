lead: Rebuild the bigram model as a neural network that learns its table by gradient descent. You'll meet the pieces every neural language model uses: logits, softmax, embeddings and cross-entropy, plus the PyTorch training loop you'll reuse to the end of the course.

:::goals
- Explain logits and softmax, and why networks output scores instead of probabilities
- Use `nn.Embedding` as a learnable lookup table
- Connect cross-entropy loss to the loss you computed by hand in module 3
- Write a PyTorch model class and the standard training loop with an optimizer
- Measure training and validation loss reliably
:::

## Same model, learned instead of counted

In module 3 you filled a 65 × 65 table by counting. Now start the table with random numbers and let gradient descent adjust them to minimise the same loss. If everything works, you should land on the same quality as counting, about 2.48 on validation.

Why rebuild something that already works? Because counting only works for a table. Gradient descent works for **any** model you can differentiate. Once this pipeline runs, you can swap the table for something far smarter, and everything else (batches, loss, training loop, sampling) stays the same. The rest of the course does exactly that.

## Logits and softmax

A neural network's outputs are just numbers: any real value, positive or negative. They're called **logits**. Probabilities have rules (between 0 and 1, adding up to 1) that would be awkward for the network to keep, so we let it output unconstrained logits and convert them with **softmax**:

$$
\text{softmax}(z)_i = \frac{e^{z_i}}{\sum_{j} e^{z_j}}
$$

Exponentiate every logit (making it positive), then divide by the total (making them add up to 1). Bigger logits get bigger probabilities, the order is preserved, and no probability is ever exactly 0. Here's a good way to think about it: $e^{\text{logit}}$ plays the role of a count, and softmax normalises counts into probabilities, exactly like dividing by the row sum in module 3.

:::widget softmax
:::

Notice that adding the same number to every logit changes nothing, since it cancels in the fraction. Only the differences between logits matter. And the temperature slider is a preview of module 9.

## nn.Embedding: a learnable lookup table

`nn.Embedding(num_rows, row_size)` holds a matrix of parameters and, given a tensor of IDs, returns the matching rows. It's the indexing trick from module 1, with the table's numbers learned by gradient descent.

```python
emb = nn.Embedding(65, 65)     # a 65 x 65 table of learnable numbers
idx = torch.tensor([[46, 47]]) # shape (B, T) = (1, 2): the tokens "h", "i"
print(emb(idx).shape)          # torch.Size([1, 2, 65]): one row per token
```

For the bigram model, each row holds the 65 logits for what follows that token. Look up the current character's row, and you have the scores for every possible next character.

## Cross-entropy loss

Module 3's loss was the average of $-\ln(\text{probability given to the correct next token})$. With logits, PyTorch's `F.cross_entropy` computes exactly that: softmax over the logits, pick the correct entry, take minus the log, average. It does it in one numerically careful step, so even huge logits don't overflow `exp`.

It expects 2-D logits of shape `(N, V)` and 1-D targets of shape `(N,)`. Our logits are `(B, T, V)`, so flatten the batch and time axes together: `logits.view(B * T, V)` and `targets.view(B * T)`. Every one of the B × T positions is just one more prediction to score.

:::note[Expect 4.17 at the start] side tip
A model that knows nothing should give each of 65 characters equal probability, for a loss of $\ln 65 \approx 4.17$. If your untrained model starts far above that, its random initial logits are confidently wrong, which wastes the first part of training. Module 8 fixes this with small initial weights.
:::

## The model as a PyTorch class

```python
import torch
import torch.nn as nn
from torch.nn import functional as F

class BigramLanguageModel(nn.Module):
    def __init__(self, vocab_size):
        super().__init__()
        # row i holds the logits for the token that follows token i
        self.token_embedding_table = nn.Embedding(vocab_size, vocab_size)

    def forward(self, idx, targets=None):
        logits = self.token_embedding_table(idx)       # (B, T, V)
        if targets is None:
            return logits, None
        B, T, V = logits.shape
        loss = F.cross_entropy(logits.view(B * T, V), targets.view(B * T))
        return logits, loss

    def generate(self, idx, max_new_tokens):
        # idx is (B, T): the tokens so far
        for _ in range(max_new_tokens):
            logits, _ = self(idx)                      # (B, T, V)
            logits = logits[:, -1, :]                  # (B, V): only the last position predicts the next token
            probs = F.softmax(logits, dim=-1)          # (B, V)
            idx_next = torch.multinomial(probs, num_samples=1)   # (B, 1)
            idx = torch.cat((idx, idx_next), dim=1)    # (B, T + 1)
        return idx
```

:::note[nn.Module for Java developers] side analogy
`nn.Module` is like an abstract base class: you implement `forward`, and calling `model(x)` runs it (plus some bookkeeping). Any layer you assign to `self` in `__init__` is registered automatically, so `model.parameters()` can find every learnable tensor. That's a bit like Spring discovering your beans.
:::

`generate` is the loop from module 0, written for real: predict, sample, append, repeat. This bigram model only ever looks at the last token, so passing the whole history is wasteful, but the same function will work unchanged for the GPT, which does use it.

Before training, check the shapes and the starting loss:

```python
model = BigramLanguageModel(vocab_size)
xb, yb = get_batch("train")          # batch_size 32, block_size 8
logits, loss = model(xb, yb)
print(logits.shape, loss.item())
```

```output
torch.Size([32, 8, 65]) 4.648500919342041
```

Higher than 4.17, as the note above predicted: `nn.Embedding` starts with random numbers of typical size 1, so the starting guesses are confidently random. Untrained text looks the part:

```output
SP MgD&GM .3YCKf fRwaX$V&tt3s!muDn-oivDTV?s!!q.
pTQ3!uLT;ehcL.PJgOwW
```

## The training loop

These are the four steps from module 4, with PyTorch doing the work:

```python
optimizer = torch.optim.AdamW(model.parameters(), lr=1e-2)

for step in range(5000):
    xb, yb = get_batch("train")           # 1. a fresh random batch
    logits, loss = model(xb, yb)          # 2. forward: predictions and loss
    optimizer.zero_grad(set_to_none=True) # 3. clear old gradients
    loss.backward()                       # 4. backward: gradients for every parameter
    optimizer.step()                      # 5. update every parameter
```

The **optimizer** owns the update rule. The simplest one, plain gradient descent (SGD), does `p -= lr * p.grad`, exactly as you did by hand. **AdamW** is smarter in two ways, and it's the standard choice for Transformers:

- It keeps a running average of each parameter's recent gradients (**momentum**), so noisy batch-to-batch zigzags cancel out and consistent directions build up speed.
- It scales each parameter's step by how large its gradients usually are, so every parameter gets a sensible step size without you tuning each one.

The "W" stands for **weight decay**: each step also shrinks the weights slightly towards zero, which discourages the model from leaning too hard on any single weight.

## Measuring loss without fooling yourself

The loss of one batch is noisy: 256 predictions from random places. To see real progress, average many batches, on both splits:

```python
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
```

Two details matter here:

- `@torch.no_grad()` tells PyTorch not to record a graph for backpropagation, since we're only measuring. That saves memory and time.
- `model.eval()` and `model.train()` switch layers that behave differently during training. There are none yet, but **dropout** in module 7 is one, so build the habit now.

Calling `estimate_loss()` every 1,000 steps:

```output
step 0: train loss 4.7300, val loss 4.7237
step 1000: train loss 2.4872, val loss 2.5197
step 2000: train loss 2.4589, val loss 2.4869
step 3000: train loss 2.4612, val loss 2.4925
step 4000: train loss 2.4526, val loss 2.4882
step 5000: train loss 2.4552, val loss 2.4839
```

The validation loss settles at **2.48**, the same as the counting model. It should: it's the same kind of model, one character of context mapped to a distribution over the next. The learned table even agrees on the details. For example, after `q` it gives `u` a 98% probability.

```output
LUEShas. g met mever acherede s me pisces ill ant, wid itritire
Wanth ours 'd wiutheaveheroded sowaryou ng---goserefuses yow dind man alds sean t,
Fare.
```

## What you gained

The text didn't improve, and that's fine: the point was the machinery. You now have a model class, a loss, an optimizer, a training loop and an honest way to measure progress, all of which you'll keep. The only thing that has to change is the inside of `forward`. Right now, position $t$ can only see token $t$. The next module lets every position gather information from all the tokens before it. That's **attention**, and it's where the loss finally drops below 2.

:::exercise[Make the starting loss exactly ln 65]
Change the model so that, before training, its loss is exactly $\ln 65 \approx 4.1744$. Why does that work?
:::hint
What do the probabilities look like if all logits are equal?
:::
:::solution
Set every logit to the same value, for example with `nn.init.zeros_(model.token_embedding_table.weight)`. Softmax of equal logits is uniform, 1/65 each, so every prediction costs $-\ln(1/65) = \ln 65$. Checking with the batch above gives `4.1744`. Module 8 does a gentler version: tiny random initial weights, so logits start near zero and the loss starts near 4.17.
:::
:::

:::lab[Lab 5: Neural bigram in PyTorch] lab05-neural-bigram 35
Write softmax and cross-entropy by hand and check them against PyTorch's, build the `BigramLanguageModel` class, write the training loop and `estimate_loss`, and generate text. The stretch goal compares the learned table with module 3's counts.
:::

:::quiz
? Why does a network output logits instead of probabilities?
+ Logits can be any number, which is easy for a network to produce; softmax turns them into valid probabilities
- Logits are more accurate than probabilities
- PyTorch can't store numbers between 0 and 1
> Requiring outputs to be positive and sum to 1 would constrain every layer. Unconstrained logits plus a final softmax is simpler and works better.

? What does `nn.Embedding(65, 65)` do with a `(B, T)` tensor of token IDs?
- Multiplies it by a 65 × 65 matrix
+ Looks up one learned row of 65 numbers per ID, giving `(B, T, 65)`
- Converts each ID to a one-hot vector of length 65
> It's a lookup table whose rows are parameters. Mathematically it equals multiplying one-hot vectors by the table, but indexing is far cheaper.

? Why reshape logits to `(B*T, V)` before `F.cross_entropy`?
- To make training faster
+ Cross-entropy expects one row of scores per prediction, and every (batch, position) pair is one prediction
- Because the GPU can't handle 3-D tensors
> PyTorch's cross_entropy wants `(N, classes)` scores and `(N,)` targets. Flattening B and T turns 32 × 8 positions into 256 predictions.

? The trained neural bigram reaches 2.48 validation loss, the same as counting. What does that tell you?
- Neural networks are no better than counting
+ It's the same model family, one character of context, so it can't do better; the gains come from giving it more context
- Training failed and should run longer
> Both models map the current character to a distribution over the next. To improve, the model must see more context.

? What do `@torch.no_grad()` and `model.eval()` do in `estimate_loss`?
- They make the model forget what it learned
+ They skip recording a graph for backward (saving memory) and switch layers like dropout into evaluation behaviour
- They freeze the optimizer's learning rate
> Measuring doesn't need gradients, and some layers act differently in training and evaluation. `model.train()` switches back afterwards.
:::

:::recap
- A network outputs logits; softmax turns them into probabilities. Only differences between logits matter.
- `nn.Embedding` is a learnable lookup table: IDs in, rows out.
- `F.cross_entropy` is module 3's average negative log-likelihood, computed from logits. Flatten `(B, T, V)` to `(B*T, V)` first.
- The training loop: get a batch, forward, zero the gradients, backward, optimizer step. AdamW is the standard optimizer.
- Measure with `estimate_loss` on both splits, using `no_grad` and `eval` mode. The neural bigram matches counting at 2.48, because it sees the same single character of context.
:::
