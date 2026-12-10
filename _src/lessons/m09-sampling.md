lead: Your model gives a probability for every character. How you pick from those probabilities changes the text as much as training did. Learn greedy decoding, temperature, top-k and top-p, and why generation can be fast with a KV cache.

:::goals
- Walk through the generation loop, and say why its mistakes compound
- Explain why always picking the most likely token makes text loop
- Use temperature, top-k and top-p, and predict what each will do
- Explain the context-window limit
- Explain the KV cache, and why it makes generation many times faster
:::

## The loop, one more time

Every LLM writes the same way: feed the text so far, take the logits at the **last** position, turn them into probabilities, pick a token, append it, repeat. Each new token depends on all the earlier ones, *including the ones the model just wrote*. That's what **autoregressive** means.

It has a consequence: mistakes compound. A strange token early on becomes part of the context for everything after it, and the model has to carry on from there. The choice of decoding strategy, meaning how you turn probabilities into a token, matters a lot.

## Greedy decoding: always take the favourite

The simplest strategy is to pick the single most likely token every time (`argmax`). Here's the course model, greedy, from `ROMEO:`:

```output
ROMEO:
I will not speak thee to the world the world thee,
And then the sentence of the present and the world.

DUKE OF YORKENBURY:
The matter of the world the court.

DUKE OF YORK:
The matter of the world the court.
```

Safe, grammatical-ish, and stuck in a loop. Greedy decoding always follows the most probable path, and once a phrase makes itself likely ("the world"), it keeps choosing it. Real text isn't the most probable sequence of tokens; it has surprises in it. So we **sample** instead, and use a few knobs to control how adventurous the sampling is.

## Temperature

Divide the logits by a number $T$ before the softmax:

$$
p_i = \frac{e^{z_i / T}}{\sum_j e^{z_j / T}}
$$

- $T = 1$: the model's own probabilities.
- $T < 1$: gaps between logits grow, so likely tokens get likelier. Safer, blander text. As $T \to 0$ this becomes greedy decoding.
- $T > 1$: gaps shrink, so unlikely tokens get a real chance. More surprising text, and more nonsense.

Temperature never changes the *order* of preferences, only how strongly they're expressed. The same model, same prompt, same random seed:

```output
T = 0.5
ROMEO:
The counsell'd of men business of Rome, in mine own
purpose many in the fielding of the world,
And the delight of the wars of the triumphs,

T = 1.0
ROMEO:
Then peace to woe. O, but that's I have, you means!
For in your sicker afolding purst, should thereby give;
My dear I meet her protest incontrary'd breath,

T = 1.5
ROMEO:
Think an hels. I
trustle, Buckruthagm; wins my purgin will live:
Gherly follow you.
```

### Does temperature make the model better?

No. It changes the style of the output, not the model's knowledge. You can check by scoring the validation text with logits divided by $T$:

| Temperature | 0.5 | 0.8 | 1.0 | 1.2 | 1.5 |
|---|---|---|---|---|---|
| Validation loss | 2.09 | 1.64 | 1.55 | 1.52 | 1.55 |

Low temperatures make the model confidently wrong on unseen text, and the loss shoots up. Interestingly, the best score here is at 1.2, not 1.0. Our model overfit a little (module 8), so on new text it's slightly *over*confident, and softening its probabilities helps. A well-calibrated model would score best at exactly 1.

## Top-k: cut off the long tail

Even a good model gives a tiny probability to dozens of characters that would be nonsense. One draw from that long tail can derail a sentence. **Top-k sampling** keeps only the $k$ most likely tokens, sets the rest to zero, and renormalises. With $k = 1$ it's greedy; with $k$ equal to the vocabulary size it changes nothing.

In code it's the two lines you saw in `generate`:

```python
v, _ = torch.topk(logits, k)                   # the k largest logits
logits[logits < v[:, [-1]]] = -float("inf")    # everything below the k-th becomes impossible
```

Its weakness: $k$ is fixed. Sometimes the model is sure and even $k = 5$ lets in junk; sometimes it's genuinely torn between 20 options and $k = 5$ cuts real possibilities.

## Top-p: keep what matters

**Top-p** (also called **nucleus sampling**) keeps the smallest set of tokens whose probabilities add up to at least $p$, for example 0.9. The set adapts to the model's confidence. Two moments from the course model:

- After `ROMEO:\nWhat lig`, the model gives `h` 99.8%, so the 0.9 nucleus is just **1** token.
- At the start of a speech, after `ROMEO:\n`, its top choice `I` has only 16%, so the nucleus is **14** tokens (`I`, `T`, `A`, `O`, `M`, `W`, …).

```python
probs = F.softmax(logits, dim=-1)
sorted_p, order = probs.sort(descending=True)
keep = sorted_p.cumsum(dim=-1) - sorted_p < p     # keep tokens until the total reaches p
sorted_p[~keep] = 0.0
probs = torch.zeros_like(probs).scatter(-1, order, sorted_p)
probs = probs / probs.sum(dim=-1, keepdim=True)
```

The `cumsum - sorted_p < p` test keeps a token if the tokens *before* it don't already reach $p$, so the token that crosses the line stays in.

Try all three knobs on the real model. Push the temperature to 2, then switch on top-p 0.9, and see how much of the nonsense it removes:

:::widget sampler
:::

:::note[The same knobs in LLM APIs] side
Hosted LLM APIs expose these same settings: almost all have `temperature` and `top_p`, and some add `top_k`. Lower temperatures suit code and factual answers; higher ones suit brainstorming. Usually you adjust one knob, not all of them at once.
:::

## The context window

`generate` crops the input to the last `block_size` tokens. Our model sees 128 characters, about two lines of verse. Anything earlier is gone: a character who spoke 200 characters ago doesn't exist for it. That's why its long passages drift from speaker to speaker.

Real LLMs have the same limit, measured in tokens, but their windows hold hundreds of thousands of tokens: whole books. Making long contexts affordable is a major engineering topic, because attention compares every position with every other, so its cost grows with the square of the length.

## The KV cache: why generation is fast

Look at what `generate` actually does: to produce token 101, it runs all 100 previous tokens through the model again, even though it processed 99 of them a moment ago. Generating $n$ tokens recomputes almost everything $n$ times.

Most of that work is wasted, and the causal mask is the reason. Token 7's key and value depend only on tokens 0 to 7, so they never change when later tokens arrive. So you can **cache** every layer's keys and values. Each new token then needs only:

1. its own embedding,
2. its own query, key and value in every layer (append the key and value to the cache),
3. attention of its query over the cached keys and values,
4. its own feed-forward pass.

The browser engine you'll use in module 10 does exactly this. Here's the heart of it, from `gpt.js`:

```javascript
// this token's query, key and value; the key and value go straight into the cache
linear(q, h, W[hp + "query.weight"], null, C, hs);
linear(K.subarray(p * hs, (p + 1) * hs), h, W[hp + "key.weight"], null, C, hs);
linear(Vc.subarray(p * hs, (p + 1) * hs), h, W[hp + "value.weight"], null, C, hs);
// scores against every cached key so far (positions 0..p)
for (let t = 0; t <= p; t++) { /* sc[t] = q · K[t] * scale */ }
```

Measured on the course model in JavaScript, generating 120 characters:

```output
with KV cache:             2.4 ms per character
re-reading the context:  124.6 ms per character   (51x slower)
```

The cache costs memory: two vectors (key and value) per token, per layer. For our model that's $2 \times 4 \times 128 \times 128$ numbers, half a megabyte. For big models serving many users it's gigabytes, which is why so much LLM engineering goes into shrinking it.

:::exercise[Size a KV cache]
GPT-2 small has 12 layers, `n_embd = 768`, and a 1,024-token context. How many numbers does its KV cache hold for one full-length sequence, and how many megabytes is that at 4 bytes per number?
:::solution
$2 \times 12 \times 1{,}024 \times 768 = 18{,}874{,}368$ numbers, times 4 bytes ≈ 75.5 MB per sequence. Serve 100 users at once and the caches alone need about 7.5 GB.
:::
:::

:::lab[Lab 9: Sampling] lab09-sampling 35
Load your model from Lab 8 (or the course model if you don't have it handy), then implement temperature, top-k and top-p sampling yourself. Catch greedy decoding looping, and measure what temperature does to the loss.
:::

:::quiz
? Why does greedy decoding tend to repeat itself?
+ It always follows the single most likely continuation, and once a phrase is likely it keeps making itself likely again
- The model runs out of vocabulary
- Greedy decoding ignores the context
> Repetition reinforces itself: after "the world", "the world" becomes even more probable. Sampling breaks these loops.

? What does a temperature of 0.5 do?
- Makes every token equally likely
+ Exaggerates the gaps between logits, so likely tokens become even likelier
- Removes the 50% least likely tokens
> Dividing logits by 0.5 doubles them, so softmax becomes peakier. The order of preferences stays the same.

? The model is 99.8% sure of the next character. How many tokens does top-p = 0.9 keep?
+ 1
- 9
- 90% of the vocabulary
- It depends on k
> The top token alone already passes 0.9, so the nucleus is just that token. When the model is unsure, the same p keeps many more.

? Why can the keys and values of earlier tokens be cached?
- They're too big to recompute
+ Because of the causal mask, a token's keys and values never depend on later tokens, so they never change
- Because the model's weights are frozen during training
> Earlier positions never see later ones, so their keys and values are fixed the moment they're computed. Only the new token needs fresh work.

? Does a lower temperature make a model more accurate?
- Yes, it reduces mistakes
+ No; it changes how the output reads, not what the model knows, and on held-out text the loss gets worse far from T = 1
- Only for character-level models
> Temperature is a generation-time preference. Scoring the validation text at T = 0.5 gives loss 2.09 instead of 1.55.
:::

:::recap
- Generation is autoregressive: predict from the last position, pick, append, repeat. Errors compound.
- Greedy decoding loops; sampling adds the variety real text has.
- Temperature sharpens (below 1) or flattens (above 1) the distribution; top-k keeps a fixed number of options; top-p keeps a set that adapts to the model's confidence.
- The model only sees the last `block_size` tokens.
- A KV cache stores every layer's keys and values, so each new token costs one position's work: 51× faster in our JavaScript engine.
:::
