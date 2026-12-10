lead: Every piece is built. Now assemble the full GPT, count its parameters, and train it on a GPU until it writes Shakespeare-shaped text. Along the way you'll learn to read loss curves the way ML engineers do.

:::goals
- Assemble the complete `GPT` class from the pieces of modules 5 to 7
- Count its parameters and memory, and compare with GPT-2
- Initialise weights so training starts from an honest "I don't know"
- Train on Colab's GPU, and save your model
- Read training and validation curves: progress, noise and overfitting
- Change one thing, measure the effect, and keep a record
:::

## The configuration

All the sizes live in one object:

```python
from dataclasses import dataclass

@dataclass
class GPTConfig:
    vocab_size: int = 65     # how many different tokens (characters) exist
    block_size: int = 128    # the longest context the model can look at
    n_layer: int = 4         # how many Transformer blocks are stacked
    n_head: int = 4          # attention heads inside each block
    n_embd: int = 128        # length of the vector that represents each token
    dropout: float = 0.0     # fraction of activations randomly zeroed while training
```

These defaults are the course model in the Playground. They're deliberately small, so the model trains in minutes on a free GPU and runs smoothly in a browser.

## The GPT class

`Head`, `MultiHeadAttention`, `FeedForward` and `Block` are exactly what you wrote in modules 6 and 7. The GPT wraps them:

```python
class GPT(nn.Module):
    def __init__(self, cfg: GPTConfig):
        super().__init__()
        self.cfg = cfg
        self.token_embedding_table = nn.Embedding(cfg.vocab_size, cfg.n_embd)
        self.position_embedding_table = nn.Embedding(cfg.block_size, cfg.n_embd)
        self.blocks = nn.Sequential(*[Block(cfg) for _ in range(cfg.n_layer)])
        self.ln_f = nn.LayerNorm(cfg.n_embd)                  # final LayerNorm
        self.lm_head = nn.Linear(cfg.n_embd, cfg.vocab_size)  # vectors -> logits
        self.apply(self._init_weights)

    def _init_weights(self, module):
        if isinstance(module, nn.Linear):
            torch.nn.init.normal_(module.weight, mean=0.0, std=0.02)
            if module.bias is not None:
                torch.nn.init.zeros_(module.bias)
        elif isinstance(module, nn.Embedding):
            torch.nn.init.normal_(module.weight, mean=0.0, std=0.02)

    def forward(self, idx, targets=None):
        B, T = idx.shape
        tok_emb = self.token_embedding_table(idx)                                    # (B, T, C)
        pos_emb = self.position_embedding_table(torch.arange(T, device=idx.device))  # (T, C)
        x = tok_emb + pos_emb                                                        # (B, T, C)
        x = self.blocks(x)                                                           # (B, T, C)
        x = self.ln_f(x)                                                             # (B, T, C)
        logits = self.lm_head(x)                                                     # (B, T, V)
        loss = None
        if targets is not None:
            B, T, V = logits.shape
            loss = F.cross_entropy(logits.view(B * T, V), targets.view(B * T))
        return logits, loss

    @torch.no_grad()
    def generate(self, idx, max_new_tokens, temperature=1.0, top_k=None):
        for _ in range(max_new_tokens):
            idx_cond = idx[:, -self.cfg.block_size:]       # never feed more than block_size tokens
            logits, _ = self(idx_cond)
            logits = logits[:, -1, :] / temperature        # only the last position matters
            if top_k is not None:
                v, _ = torch.topk(logits, min(top_k, logits.size(-1)))
                logits[logits < v[:, [-1]]] = -float("inf")
            probs = F.softmax(logits, dim=-1)
            idx_next = torch.multinomial(probs, num_samples=1)
            idx = torch.cat((idx, idx_next), dim=1)
        return idx
```

Read `forward` top to bottom and follow the shapes: token IDs `(B, T)` become vectors `(B, T, 128)`, pass through 4 blocks unchanged in shape, get normalised one last time, and become 65 logits per position. Everything you've learned is in those six lines.

`generate` gained two things since module 5. It crops the context to the last `block_size` tokens (the model has no position vectors beyond that), and it has `temperature` and `top_k` controls, which module 9 explains.

:::note[device=idx.device] side tip
`torch.arange(T, device=idx.device)` creates the position numbers on the same device as the input. Forget it and you'll get the "expected all tensors to be on the same device" error the moment you move to the GPU.
:::

## How big is it?

```python
model = GPT(GPTConfig())
print(sum(p.numel() for p in model.parameters()))   # 824897
```

824,897 parameters. Use the calculator to see where they live, and how the same formula reaches GPT-2:

:::widget params
:::

At our size the embedding tables are a noticeable slice; in big models the blocks dominate, since they grow with $n\_embd^2$ while the embeddings grow only linearly. Memory adds up fast: training with AdamW keeps, for every parameter, its value, its gradient and two optimizer statistics. That's 16 bytes per parameter before counting any activations.

## Start from "I don't know"

`_init_weights` sets every weight to a small random number (standard deviation 0.02) and every bias to 0. With small weights, the initial logits are all near zero, softmax gives each character about 1/65, and the starting loss is about $\ln 65 = 4.17$. Our real training run started at:

```output
step 0: train 4.1780, val 4.1738
```

That's exactly the "knows nothing, claims nothing" starting point module 5 asked for. If your step-0 loss is far above 4.17, something about initialisation is off, and it's worth fixing before you spend GPU time.

## Train it

The training script is the module 5 loop with a bigger model, a GPU, and two upgrades: regular evaluation, and saving the best model.

```python
batch_size = 32
block_size = 128
max_iters = 5000
eval_interval = 250
eval_iters = 40
learning_rate = 1e-3
device = "cuda" if torch.cuda.is_available() else "cpu"

model = GPT(GPTConfig(vocab_size=vocab_size, block_size=block_size)).to(device)
optimizer = torch.optim.AdamW(model.parameters(), lr=learning_rate)

best_val = float("inf")
for it in range(max_iters + 1):
    if it % eval_interval == 0:
        losses = estimate_loss()
        print(f"step {it}: train {losses['train']:.4f}, val {losses['val']:.4f}")
        if losses["val"] < best_val:                     # keep the best model seen so far
            best_val = losses["val"]
            torch.save(model.state_dict(), "best.pt")
    xb, yb = get_batch("train")                          # get_batch now returns tensors on `device`
    _, loss = model(xb, yb)
    optimizer.zero_grad(set_to_none=True)
    loss.backward()
    optimizer.step()
```

On Colab's free T4 GPU this takes a few minutes. The Playground's model was trained with this exact code on two CPU cores, which took 29 minutes for 5,250 steps. That's the gap a GPU makes even for a tiny model.

:::note[Before you press run] side warn
Switch the runtime to a GPU first (**Runtime → Change runtime type → T4 GPU**). If you switch after running cells, the runtime restarts and you'll need to run them again from the top.
:::

## Read the curves

Here is the real training run behind the Playground model. Hover the chart, and drag the slider to read what the model wrote at each stage:

:::widget timeline
:::

What to notice:

- **Steps 0 to 500: the easy wins.** Loss crashes from 4.17 to about 2. The model learns which characters are common, then spaces and line breaks, then that names are in capitals followed by a colon. The step-250 sample already has the layout of a play.
- **Steps 500 to 2,000: words.** Common words and their spellings appear, along with punctuation habits and line lengths.
- **After about 2,000 steps: the gap opens.** Training loss keeps falling (1.21 by the end) while validation loss levels off around 1.54. The model is starting to memorise its training text rather than learn patterns that generalise. That's **overfitting**, and it's why we save the checkpoint with the best *validation* loss.
- **The wiggles are measurement noise.** Each evaluation averages only 40 batches, so numbers move by ±0.01 between evaluations. Don't read meaning into a single wiggle.

:::callout[What does a loss of 1.54 mean?] key
Perplexity is $e^{1.54} \approx 4.7$: on average the model is choosing between about five characters. Uniform guessing was 65 and the bigram model 12. Every step down that ladder came from context: attention, depth, and training.
:::

### Diagnosing a run

| What you see | What it usually means | What to try |
|---|---|---|
| Loss doesn't move from about 4.17 | Not learning: bug, or learning rate far too small | Check that `optimizer.step()` runs; try a 10× larger learning rate |
| Loss goes up, or becomes `nan` | Learning rate too large | Divide it by 3 to 10 |
| Train and val both high and still falling | Underfitting: more training would help | Train longer, or make the model bigger |
| Train keeps falling, val rises | Overfitting | Dropout 0.1 to 0.2, a smaller model, more data, or stop earlier |

## Save your model

Colab forgets everything when the session ends, so save the weights along with what's needed to rebuild the model:

```python
from dataclasses import asdict
torch.save({"model": model.state_dict(), "config": asdict(model.cfg), "vocab": chars}, "mygpt.pt")

from google.colab import files
files.download("mygpt.pt")      # also consider copying it to Google Drive
```

To load it later: `ckpt = torch.load("mygpt.pt")`, then `model = GPT(GPTConfig(**ckpt["config"]))` and `model.load_state_dict(ckpt["model"])`. Lab 8 also exports `model.json` and `weights.bin` for the browser; module 10 explains that format.

## Level up: one experiment at a time

The default model is small on purpose. Once yours trains, try one change at a time, write the result down, and compare:

| Experiment | Change | What to watch |
|---|---|---|
| Bigger model | `n_embd=256, n_head=8, n_layer=6, block_size=256` | Lower validation loss, a faster-opening gap, longer training |
| Regularise | `dropout=0.2` with the bigger model | A smaller train/val gap |
| Learning-rate schedule | warm up for 100 steps, then decay along a cosine curve | A slightly better final loss |
| Gradient clipping | `torch.nn.utils.clip_grad_norm_(model.parameters(), 1.0)` before `optimizer.step()` | Stability with large learning rates |

The schedule is a few lines. Call it every step and set the optimizer's learning rate:

```python
import math
def get_lr(it, warmup=100, max_lr=1e-3, min_lr=1e-4):
    if it < warmup:
        return max_lr * (it + 1) / warmup                         # linear warm-up
    progress = (it - warmup) / max(1, max_iters - warmup)
    return min_lr + 0.5 * (max_lr - min_lr) * (1 + math.cos(math.pi * progress))   # cosine decay

for g in optimizer.param_groups:
    g["lr"] = get_lr(it)
```

:::note[Keep a lab notebook] side tip
Record every run: config, steps, best validation loss, one sample. It takes a minute, and it's exactly the habit ML interviewers like to hear about: "I changed X, expected Y, measured Z."
:::

:::exercise[Predict before you run]
You double `n_embd` from 128 to 256 and keep everything else the same. Roughly how many parameters does the model have now? Does the step-0 loss change?
:::solution
The blocks grow with $n\_embd^2$: $4 \times (12 \times 256^2 + 10 \times 256) = 3{,}155{,}968$, plus embeddings $(65 + 128) \times 256 = 49{,}408$, final LayerNorm 512, and output layer $256 \times 65 + 65 = 16{,}705$. Total: about 3.22M, almost 4× the original. The step-0 loss stays about 4.17: small initial weights make the first predictions near-uniform whatever the size.
:::
:::

:::lab[Lab 8: Train your GPT] lab08-train-gpt 50
Turn on the T4 GPU. Assemble the `GPT` class from your earlier pieces, check its parameter count and starting loss, train for 5,000 steps, plot the curves, generate text, then save `mygpt.pt` and export `model.json` and `weights.bin` for module 10. Test your exported files straight away in the Playground with **Run your own model**.
:::

:::quiz
? At step 0, a well-initialised character GPT with 65 tokens should have a loss close to what?
- 0
- 1
+ 4.17, which is ln 65
- 65
> Small random weights make all logits near zero, so every character gets about 1/65 probability. That costs ln 65 per prediction.

? Why does `generate` crop the context to the last `block_size` tokens?
- To save memory on the GPU
+ The model only has position embeddings for positions 0 to block_size − 1
- Because attention only works on short inputs
> The position table has block_size rows. Feeding a longer input would index past the end of it.

? Training loss keeps falling but validation loss has stopped improving and starts creeping up. What is happening?
- The learning rate is too small
+ Overfitting: the model is memorising training text that doesn't carry over to new text
- The GPU is running out of memory
> The widening gap is the classic sign. Keep the best validation checkpoint, and try dropout, a smaller model, or more data.

? Your loss becomes `nan` after a few hundred steps. What's the most likely cause?
+ The learning rate is too high and the weights blew up
- The model is too small
- The validation set is too large
> Exploding updates overflow to infinity and then `nan`. Lower the learning rate; gradient clipping also helps.

? About how many bytes per parameter does training with AdamW need, before activations?
- 4
- 8
+ 16
- 64
> Four 4-byte numbers per parameter: the weight, its gradient, and AdamW's two running averages.
:::

:::recap
- The GPT is: token + position embeddings → `n_layer` blocks → final LayerNorm → linear layer to logits. Our default has 824,897 parameters.
- Small initial weights (std 0.02) make the starting loss about ln 65 = 4.17, an honest "I don't know".
- The training loop is module 5's loop on a GPU, with regular evaluation and a saved best-validation checkpoint.
- Loss falls fast, then slowly. A widening train/val gap means overfitting. Single wiggles are noise.
- Change one thing at a time and write down what happened.
:::
