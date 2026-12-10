lead: Before any neural network, build the simplest language model there is: count which character follows which. It sets up three ideas every later module reuses: probabilities, sampling, and loss.

:::goals
- Build a bigram model from counts, and turn counts into probabilities
- Sample text from a probability distribution
- Score a model with the average negative log-likelihood, and know what number to expect
- Explain why counting can't go much further, and what a neural network adds
:::

## The idea: what usually comes next?

A **bigram** is a pair of neighbouring characters. The bigram model makes one bet: the next character depends only on the current one. To use it, count every pair in the training text and keep the counts in a 65 × 65 table, with one row for the current character and one column for the next.

```python
V = vocab_size                      # 65
counts = [[0] * V for _ in range(V)]
ids = train_data.tolist()           # plain Python ints are fast to loop over
for a, b in zip(ids, ids[1:]):      # every neighbouring pair (a, b)
    counts[a][b] += 1
N = torch.tensor(counts)            # shape (65, 65)
```

`zip(ids, ids[1:])` walks two copies of the list side by side, offset by one, giving every neighbouring pair. Row `stoi['q']` of the table holds what followed `q`: the count for `u` is 563, and every other count in that row is 0. In the training text, `q` is followed by `u` every single time. Explore the real table:

:::widget bigram
:::

## From counts to probabilities

A row of counts becomes a probability distribution when you divide each count by the row's total. Then every row adds up to 1.

```python
P = (N + 1).float()                  # the +1 is explained below, under "smoothing"
P = P / P.sum(dim=1, keepdim=True)   # divide each row by its own total
print(P[stoi['q'], stoi['u']])       # tensor(0.8981)
print(P[0].sum())                    # tensor(1.)
```

This is your first **model**: 4,225 numbers (65 × 65) that turn the current character into a probability for each next character. Those numbers are its **parameters**. Here you computed them by counting; from module 5 on, they'll be *learned*.

:::note[The keepdim bug] side warn
Drop `keepdim=True` and the row totals come out with shape `(65,)`. Broadcasting right-aligns that as `(1, 65)`, so PyTorch divides each **column** by the wrong total. No error appears, but the rows no longer add up to 1. Check `P[0].sum()` and you'll catch it.
:::

## Sampling: turning probabilities into text

To generate, start somewhere (we use the newline character), pick the next character **at random according to the probabilities**, then repeat from the new character. `torch.multinomial` does the weighted pick: an outcome with probability 0.9 comes up about 90% of the time.

```python
g = torch.Generator().manual_seed(2147483647)   # fixed seed, so you get the same text as here
out = []
ix = 0                                           # ID 0 is the newline character
for _ in range(200):
    p = P[ix]                                    # distribution over what follows ix
    ix = torch.multinomial(p, num_samples=1, generator=g).item()
    out.append(itos[ix])
print("".join(out))
```

```output
TARIt thoun ldosmbe hakentthind Haxpis k boiemeat howoour f br!
INERI:
QUpolser hotrele, th y t t t othe


OWhte t as h es athitominenaketome ind we athe RIORENe'd wiveonif y risien t ar, pra Whanther
```

Terrible, but not random. Capital-letter names end with a colon and a new line, words have plausible lengths, and vowels and consonants alternate roughly the way they do in English. One character of memory gets you exactly this far.

:::note[Why not always pick the most likely?] side
Then the model would write the same thing forever: after `e` always the same letter, after that always the same letter, and you'd get loops like `the the the`. Sampling keeps variety. Module 9 shows how to dial between the two.
:::

## How good is a model? Likelihood and loss

To improve a model, you need a single number that says how good it is. The natural question: **how much probability did the model give to the text that actually appeared?**

Walk through the text and, at every position, look up the probability the model gave to the character that really came next. A good model gives these high values. Multiplying them all together gives the **likelihood** of the whole text. With a million characters, that product is unimaginably tiny, so we work with logarithms instead, which turn the product into a sum:

$$
\text{loss} = -\frac{1}{N} \sum_{i=1}^{N} \ln P(\text{next}_i \mid \text{current}_i)
$$

That's the **average negative log-likelihood**, and it's the loss you'll minimise for the rest of the course. Read it piece by piece:

- $P(\text{next}_i \mid \text{current}_i)$ is the probability the model gave to the right answer at position $i$.
- $\ln$ of a probability is 0 when the probability is 1, and drops towards $-\infty$ as the probability falls towards 0.
- The minus sign flips it, so the loss is a positive number, and **lower is better**.
- Dividing by $N$ averages over all positions, so the number doesn't depend on how long the text is.

:::note[An intuition: surprise] side math
$-\ln p$ measures how surprised the model is. A character it gave 90% gets a surprise of 0.11. One it gave 1% gets 4.6. The loss is the average surprise per character.
:::

In code, one indexing trick gets every probability at once. `P[ids[:-1], ids[1:]]` pairs up the two index tensors element by element, picking `P[current, next]` for every position:

```python
def bigram_loss(ids):
    probs = P[ids[:-1], ids[1:]]          # probability given to each actual next character
    return -torch.log(probs).mean().item()

print(f"train {bigram_loss(train_data):.4f}, val {bigram_loss(val_data):.4f}")
```

```output
train 2.4546, val 2.4819
```

### What number should you expect?

These reference points will follow you through the course:

| Model | Loss |
|---|---|
| Perfect: always gives 100% to the right character | 0 |
| Uniform guessing among 65 characters | $\ln 65 \approx 4.17$ |
| Our bigram model, on validation text | 2.48 |
| The finished GPT in module 8 | about 1.5 |

A handy translation: $e^{\text{loss}}$ is the **perplexity**, roughly "how many characters the model is choosing between". $e^{4.17} = 65$ for blind guessing; $e^{2.48} \approx 12$ for the bigram model. The finished GPT gets down to about $e^{1.5} \approx 4.5$.

The validation loss is a little higher than the training loss, because the counts came from the training text. A small gap like this is normal.

## Smoothing: never say never

Why the `+1` in `P = (N + 1).float()`? Without it, any pair that never appeared in training gets probability exactly 0. And 187 pairs in the validation text never appear in the training text. For each one, the loss would include $-\ln 0 = \infty$, and the average would be infinite.

Adding 1 to every count, called **add-one** or **Laplace smoothing**, gives every pair a small chance. Neural networks get the same effect automatically: their probabilities come out of a softmax (module 5), which never produces an exact 0.

## Where counting runs out of road

The bigram model only sees one character of context. To use two characters you'd need a table with $65^2 = 4{,}225$ rows. For eight characters, $65^8$ rows: about 300 trillion, far more than the million characters of training text, so nearly every row would be empty.

The deeper problem is that a table can't **generalise**. Having seen `the king`, it knows nothing about `the queen`. What we want is a model that represents characters and contexts so that similar ones get similar predictions, and that learns from data instead of counting. That's a neural network, and it needs one new skill first: learning numbers by gradual improvement. That's module 4.

:::exercise[Loss by hand]
A model sees the text `ab` (one prediction: what follows `a`). It says the next character is `b` with probability 0.5. A second model says 0.25. What is each model's loss? Which is better, and by how much in perplexity?
:::solution
Model 1: $-\ln 0.5 = 0.693$, perplexity $e^{0.693} = 2$. Model 2: $-\ln 0.25 = 1.386$, perplexity 4. Model 1 is better: it acts like it's choosing between 2 options instead of 4. Halving the probability of the right answer adds $\ln 2 \approx 0.69$ to the loss.
:::
:::

:::lab[Lab 3: The counting model] lab03-bigram-counts 30
Count bigrams, normalise them into probabilities (and catch the keepdim bug on purpose), sample text, and compute the loss on training and validation text. The stretch goal is a trigram model, to see how far two characters of context gets you.
:::

:::quiz
? What does one row of the probability table `P` hold?
- The probability of each character appearing anywhere in the text
+ For one current character, the probability of each possible next character
- The counts for one pair of characters
> Row `a` is the distribution over what follows `a`. That's why each row must add up to 1.

? The model gives the correct next character probability 1.0 at every position. What is its loss?
+ 0
- 1
- 4.17
- Infinity
> $\ln 1 = 0$, so every term is 0. That's the best possible loss.

? Why is uniform guessing's loss exactly ln 65?
- It's a coincidence of this dataset
+ Every character gets probability 1/65, and minus ln of 1/65 is ln 65
- Because there are 65 lines in the file
> Every position contributes $-\ln(1/65) = \ln 65 \approx 4.17$, so the average is the same.

? What goes wrong without smoothing?
- Sampling becomes deterministic
+ Pairs unseen in training get probability 0, so the validation loss becomes infinite
- The rows stop adding up to 1
> 187 validation pairs never occur in training. $-\ln 0$ is infinite, so one unseen pair makes the whole average infinite.

? Why can't we just count longer contexts, say 8 characters?
- PyTorch can't make tensors that big
+ There are about 300 trillion possible 8-character contexts, so almost all would never be seen, and a table can't generalise between similar ones
- Shakespeare didn't use long words
> The table explodes in size and stays mostly empty. A neural network shares what it learns across similar contexts instead.
:::

:::recap
- The bigram model counts which character follows which and normalises each row into probabilities.
- Sampling with `torch.multinomial` picks characters in proportion to their probability, which keeps output varied.
- Loss = the average of minus the log-probability given to the true next character. Lower is better. Blind guessing scores 4.17, bigrams 2.48.
- Smoothing avoids zero probabilities and infinite loss.
- Counting can't use long contexts or generalise. Neural networks can, once they can learn. That's next.
:::
