lead: A model can only do arithmetic, so first you turn text into numbers and back. Here you'll build the tokenizer and the data pipeline that feed every later module.

:::goals
- Build a character-level tokenizer with `encode` and `decode`
- Explain how real LLMs tokenize with subwords (byte-pair encoding) and what that trades off
- Split data into training and validation sets, and say why it matters
- Turn one long text into input and target pairs, and serve them in random batches
:::

## Meet the dataset

All of our training data is one text file: **Tiny Shakespeare**, about 40,000 lines of his plays glued together. It's small enough to train on in minutes and has a distinctive style, so you can see the model learning.

```python
import urllib.request
url = "https://raw.githubusercontent.com/karpathy/char-rnn/master/data/tinyshakespeare/input.txt"
urllib.request.urlretrieve(url, "input.txt")

with open("input.txt", encoding="utf-8") as f:
    text = f.read()
print(len(text))
print(text[:200])
```

```output
1115394
First Citizen:
Before we proceed any further, hear me speak.

All:
Speak, speak.

First Citizen:
You are all resolved rather to die than to famish?

All:
Resolved. resolved.

First Citizen:
First, you
```

Just over a million characters. The format matters: a speaker's name, a colon, a new line, then their lines. Your model will learn this layout first, long before it learns real words.

## The vocabulary

A **vocabulary** is the set of all tokens the model knows. For a character-level model, that's every distinct character in the text:

```python
chars = sorted(set(text))
vocab_size = len(chars)
print("".join(chars))
print(vocab_size)
```

```output

 !$&',-.3:;?ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz
65
```

The first character printed is a newline, which is why the output starts with an empty line. Then space, a few punctuation marks, the digit 3, and the upper and lower case alphabets: 65 in total. `set` removes duplicates; `sorted` gives a fixed order, so every run assigns the same number to the same character.

## Encode and decode

Now map each character to its position in that list, and back:

```python
stoi = {ch: i for i, ch in enumerate(chars)}   # string to integer
itos = {i: ch for i, ch in enumerate(chars)}   # integer to string
encode = lambda s: [stoi[c] for c in s]         # text -> list of IDs
decode = lambda l: "".join(itos[i] for i in l)  # list of IDs -> text

print(encode("hii there"))
print(decode(encode("hii there")))
```

```output
[46, 47, 47, 1, 58, 46, 43, 56, 43]
hii there
```

:::note[Java analogy] side analogy
`stoi` is a `HashMap<Character, Integer>` and `itos` its inverse. `enumerate(chars)` yields `(index, item)` pairs, like a for loop with a counter.
:::

That's a complete tokenizer. `decode(encode(s)) == s` for any text made of those 65 characters, so nothing is lost. Try it, and try the merging slider, which previews the next section:

:::widget tokenizer
:::

## How real LLMs tokenize

Characters are the simplest choice, but not the only one. The design question is: how big should a token be?

| Token = | Vocabulary size | Sequence length | Problem |
|---|---|---|---|
| a character | tiny (65 here) | long: every letter is a step | the model spends its context window on single letters |
| a whole word | huge (hundreds of thousands) | short | rare and new words have no token at all |
| a piece of a word | medium (GPT-2: 50,257) | medium | a good middle; what real LLMs use |

Word pieces are learned with **byte-pair encoding (BPE)**. The algorithm is short enough to describe in four lines:

1. Start with every text split into single bytes (or characters).
2. Count every pair of neighbouring tokens across the training text.
3. Glue the most frequent pair into one new token and add it to the vocabulary.
4. Repeat until the vocabulary is as big as you want.

Frequent words end up as a single token, and rare words get spelled out in several pieces, so nothing is ever unknown. In the widget above, a handful of merges already create tokens like `e␣` and `th`. For English text, one GPT-style token averages around four characters.

:::note[Why LLMs fumble spelling] side
A model that sees `strawberry` as two or three tokens never sees the individual letters, so "how many r's?" is genuinely hard for it. Tokenization also explains why text in many non-English languages costs more tokens: BPE merges were learned mostly from English.
:::

We'll stay with characters. Our dataset is tiny, the vocabulary stays small (which keeps the model small), and you won't need any extra library. Everything you build would work unchanged with a BPE tokenizer: only the encode and decode functions and `vocab_size` would change.

## The whole text as one tensor

Encode the entire play into one long tensor of IDs:

```python
import torch
data = torch.tensor(encode(text), dtype=torch.long)
print(data.shape, data.dtype)
print(data[:20])
```

```output
torch.Size([1115394]) torch.int64
tensor([18, 47, 56, 57, 58,  1, 15, 47, 58, 47, 64, 43, 52, 10,  0, 14, 43, 44,
        53, 56])
```

`18, 47, 56, 57, 58` is `First`, `1` is a space, and the `0` is the newline after `First Citizen:`.

## Training and validation data

Before training, set some data aside that the model will never learn from:

```python
n = int(0.9 * len(data))
train_data = data[:n]   # first 90%: the model learns from this
val_data = data[n:]     # last 10%: only used to measure it
```

Why bother? A big enough model can simply memorise its training text: its training score keeps improving while it gets *worse* at text it hasn't seen. That's called **overfitting**. The validation score tells you how the model does on new text, which is what you actually care about.

:::note[Backend analogy] side analogy
It's like a test suite the code under test has never seen. If you tuned your code against the exact test inputs, passing them proves little. Validation data stays unseen so its score stays honest.
:::

## Inputs, targets and context

Here is the key idea of how training examples are made. Take a chunk of `block_size + 1` consecutive tokens. The model reads a prefix and must predict what comes next, and **one chunk contains many such examples**:

```python
block_size = 8
x = train_data[:block_size]        # inputs
y = train_data[1:block_size + 1]   # targets: the same tokens shifted one place left
for t in range(block_size):
    context = x[:t + 1]
    target = y[t]
    print(f"when input is {context.tolist()} the target: {target}")
```

```output
when input is [18] the target: 47
when input is [18, 47] the target: 56
when input is [18, 47, 56] the target: 57
when input is [18, 47, 56, 57] the target: 58
when input is [18, 47, 56, 57, 58] the target: 1
when input is [18, 47, 56, 57, 58, 1] the target: 15
when input is [18, 47, 56, 57, 58, 1, 15] the target: 47
when input is [18, 47, 56, 57, 58, 1, 15, 47] the target: 58
```

Eight examples from nine characters: after `F` comes `i`, after `Fi` comes `r`, and so on. The target tensor `y` is just `x` shifted left by one.

`block_size` is the **context length**: the most tokens the model ever sees at once. Training on every prefix length from 1 up to `block_size` means the model also learns to predict from very short contexts, which it needs when you start generating from a short prompt. It can never look further back than `block_size` tokens.

## Batches

Training on one chunk at a time would waste the GPU, which is built to do many things at once. Instead, grab a **batch** of chunks from random places in the text and stack them into a tensor:

```python
torch.manual_seed(1337)
batch_size = 4   # how many independent sequences per batch
block_size = 8   # how many tokens in each

def get_batch(split):
    d = train_data if split == "train" else val_data
    ix = torch.randint(len(d) - block_size, (batch_size,))   # 4 random start positions
    x = torch.stack([d[i:i + block_size] for i in ix])
    y = torch.stack([d[i + 1:i + block_size + 1] for i in ix])
    return x, y

xb, yb = get_batch("train")
print(xb.shape)
print(xb)
print(yb)
```

```output
torch.Size([4, 8])
tensor([[24, 43, 58,  5, 57,  1, 46, 43],
        [44, 53, 56,  1, 58, 46, 39, 58],
        [52, 58,  1, 58, 46, 39, 58,  1],
        [25, 17, 27, 10,  0, 21,  1, 54]])
tensor([[43, 58,  5, 57,  1, 46, 43, 39],
        [53, 56,  1, 58, 46, 39, 58,  1],
        [58,  1, 58, 46, 39, 58,  1, 46],
        [17, 27, 10,  0, 21,  1, 54, 39]])
```

That's a `(B, T)` tensor holding 4 × 8 = 32 training examples, each answer sitting in `yb` at the same position. The sequences are processed in parallel and never see each other. You'll call this `get_batch` function, almost unchanged, in every lab from here to the end.

:::note[Why random positions?] side
Random chunks give a fair, shuffled sample of the whole text in each batch, so the model doesn't over-learn whichever scene it saw last.
:::

:::exercise[One BPE merge by hand]
Take the token list `['a', 'a', 'b', 'a', 'a', 'b', 'c']`. Which pair is most frequent? What does the list look like after merging it? And after a second merge?
:::solution
Pairs: `aa` appears 2 times, `ab` 2 times, `ba` once, `bc` once. With a tie, take the first one found, `aa`, giving `['aa', 'b', 'aa', 'b', 'c']`. Now `aa b` appears twice, so the second merge gives `['aab', 'aab', 'c']`. Seven tokens became three, with two new vocabulary entries: `aa` and `aab`.
:::
:::

:::lab[Lab 2: Tokenizer and batches] lab02-tokens 35
Download Shakespeare, build the vocabulary, write `encode` and `decode`, split the data, and implement `get_batch`, with checks after each step. The stretch goal is a small working BPE tokenizer you train yourself.
:::

:::quiz
? Why do we sort the set of characters before numbering them?
- Sorting makes the model train faster
+ So the same character always gets the same ID, run after run
- Because the model needs letters in alphabetical order to read
> A Python set has no guaranteed order. If IDs changed between runs, a model saved yesterday would read today's IDs as different characters.

? One chunk of 9 consecutive characters gives how many training examples when block_size is 8?
- 1
- 9
+ 8
- 64
> Each prefix of length 1 to 8 is an input, and the following character is its target: 8 examples per chunk.

? What is the validation set for?
- Extra training data for the final epochs
+ Measuring how well the model does on text it never learned from, to catch overfitting
- Checking that the tokenizer can decode everything
> Training loss can keep falling while a model memorises. Validation loss only falls if the model is learning patterns that carry over to new text.

? What does GPT-2's byte-pair encoding vocabulary trade off compared with our characters?
+ Much bigger vocabulary, but much shorter sequences for the same text
- Smaller vocabulary and shorter sequences, with no downside
- It can't represent words it has never seen
> Around 50,000 tokens instead of 65, and each token covers several characters, so the same context window holds far more text. Rare words are split into pieces, so nothing is ever unknown.

? `xb` has shape `(4, 8)`. What is `yb[2, 5]`?
- The ID of the token before `xb[2, 5]`
+ The ID of the token that comes right after `xb[2, 5]` in the text
- A random token used as noise
> Targets are inputs shifted by one. Every `yb[b, t]` is the correct next token after reading `xb[b, :t+1]`.
:::

:::recap
- Our tokenizer maps each of 65 characters to an ID; `encode` and `decode` are dictionary lookups.
- Real LLMs use byte-pair encoding: frequent pieces of words become single tokens, trading a bigger vocabulary for shorter sequences.
- Keep 10% of the text for validation, to measure the model honestly.
- A chunk of `block_size + 1` tokens holds `block_size` examples; targets are inputs shifted by one.
- `get_batch` stacks random chunks into `(B, T)` tensors of inputs and targets.
:::
