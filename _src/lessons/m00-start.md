lead: Before any code: what a language model actually does, the pieces you're about to build, and the free GPU you'll train on.

:::goals
- Say in one sentence what an LLM does, and why that one trick is enough to write text
- Name the five pieces you'll build: tokenizer, model, training loop, sampler, web app
- Open a Colab notebook and switch on a GPU
- Read Python comfortably, using a cheat sheet mapped from Java
:::

## The one idea behind every LLM

Here is the whole secret, and the rest of the course is about making it work:

:::callout[A language model is a function] key
You give it some text. It gives back a **probability for every possible next token** (a token is a character or a piece of a word). That's all it does.
:::

To write a paragraph, you call that function in a loop: predict the next token, pick one, glue it onto the text, and predict again. ChatGPT, Claude, Gemini and Llama all generate text this way, one token at a time.

Try it with the model you'll build. It works on single characters and has learned from Shakespeare's plays. Type the start of a word and look at its guesses:

:::widget sampler {"simple": true, "prompt": "ROMEO:\nWhat lig", "title": "Ask the finished model what comes next", "sub": "Each bar is the model's probability for one next character. Press “Sample one character” to let it pick, then watch the bars change."}
:::

After `What lig` it is almost certain the next letter is `h`. Nobody wrote that rule down. The model learned it by reading, and it learned thousands of rules like it: names in capitals are followed by a colon and a new line, `q` is followed by `u`, a line of verse rarely ends in the middle of a word.

:::note[For backend developers] side analogy
Think of the model as a pure function `predict(String context) → Map<Token, Double>` where the doubles add up to 1. Generation is a plain `while` loop around it. Everything clever is inside `predict`.
:::

## Why predicting the next character is enough

It sounds too simple. But think about what it takes to predict the next character *well*: you need spelling, grammar, the shape of a play script, which character is speaking, and the style of the writing. The pressure to predict better forces the model to learn all of it.

And the training data labels itself. Any piece of text is its own answer key: for every position, the "right answer" is simply the character that actually came next. Nobody has to tag anything. This is called **self-supervised learning**, and it is why LLMs can learn from enormous amounts of text.

:::note[Same idea, bigger] side
ChatGPT does exactly this with word-piece tokens, a model about a million times bigger, and far more text. Then it gets extra training to follow instructions. Module 11 walks through each of those differences.
:::

## What you'll build

Here's the path a piece of text takes through your finished system. Every box is a module of this course.

<div class="callout">
<p style="margin:0 0 .4rem"><b>1. Tokenizer</b> turns text into numbers (module 2)</p>
<div class="tokens"><span class="tok"><b>R</b><i>30</i></span><span class="tok"><b>O</b><i>27</i></span><span class="tok"><b>M</b><i>25</i></span><span class="tok"><b>E</b><i>17</i></span><span class="tok"><b>O</b><i>27</i></span><span class="tok"><b>:</b><i>10</i></span><span class="tok"><b>↵</b><i>0</i></span></div>
<p style="margin:.6rem 0 .4rem"><b>2. Model</b> turns those numbers into 65 probabilities, one per possible next character (modules 3 to 8)</p>
<p style="margin:.6rem 0 .4rem"><b>3. Training loop</b> nudges the model's numbers so its predictions get better (modules 4, 5 and 8)</p>
<p style="margin:.6rem 0 .4rem"><b>4. Sampler</b> picks the next character from those probabilities, appends it, and repeats (module 9)</p>
<p style="margin:.6rem 0 0"><b>5. Web app</b> runs the trained model in a browser, deployed on Vercel (module 10)</p>
</div>

By the end, the model will have about 825,000 learned numbers (called **parameters** or **weights**). GPT-2, the model that made OpenAI famous in 2019, had 124 million in its smallest version. Yours uses the same architecture, just smaller, and you can read every line of it.

## How the course works

Each module has four parts:

- **Read.** Short sections with the maths kept small. Notes in the margin give analogies from backend development and warn you about common traps.
- **Play.** Interactive demos. Many of them run the real trained model inside your browser.
- **Build.** A lab in Google Colab: a notebook with gaps for you to fill in, plus check cells that tell you immediately whether your code is right. Solutions are hidden in the notebook; open them only after a real attempt.
- **Check.** A quiz at the end. Wrong answers explain themselves, so they're worth clicking too.

The whole course is about 11 hours. A good rhythm is one module per sitting: read on a break, do the lab when you have 45 quiet minutes. Modules 4, 6 and 8 are the big ones; give them a fresh mind.

:::note[Type, don't paste] side tip
You'll learn far more by typing the code than by pasting it. When a check fails, read the error message before opening the solution. Debugging a shape error is half of what ML engineers do all day.
:::

## Set up Colab (10 minutes)

Colab is Google's free notebook service. It runs Python in your browser, comes with PyTorch installed, and lends you a GPU.

1. Go to [colab.research.google.com](https://colab.research.google.com) and sign in with a Google account.
2. From the next module on, each lab has an **Open in Colab** button. It opens the notebook straight from GitHub.
3. Immediately use **File → Save a copy in Drive**. Otherwise your changes vanish when you close the tab.
4. Run a cell with **Shift + Enter**. Cells share memory, and order matters: if things get weird, use **Runtime → Restart session** and run the cells from the top.
5. For module 8 only, switch on the GPU: **Runtime → Change runtime type → T4 GPU**. Everything before that runs fine on the CPU.

To check everything works, open a new notebook and run:

```python
import torch
print(torch.__version__)
print("GPU available:", torch.cuda.is_available())
```

You should see a version number like `2.x` and either `True` (GPU on) or `False` (CPU only, which is fine for now).

:::note[Free tier limits] side warn
Free Colab sessions disconnect after sitting idle for a while and have a maximum length, and GPU access depends on demand. Nothing is lost if you saved a copy in Drive: just reconnect and run the cells again.
:::

## Python for Java developers

You'll pick up Python as you go, but this table covers about 90% of what the course uses.

| Java | Python | Notes |
|---|---|---|
| `int x = 5;` | `x = 5` | No type declarations, no semicolons |
| `{ ... }` blocks | indentation | Indent with 4 spaces; it's part of the syntax |
| `for (int i = 0; i < n; i++)` | `for i in range(n):` | `range(n)` counts 0 to n−1 |
| `for (String s : list)` | `for s in my_list:` | |
| `new ArrayList<>()`, `add(x)` | `xs = []`, `xs.append(x)` | `len(xs)` for the size |
| `new HashMap<>()`, `put(k, v)` | `d = {}`, `d[k] = v` | `d.get(k, default)` |
| `list.stream().map(x -> x * 2)` | `[x * 2 for x in xs]` | A "list comprehension" |
| `x -> x * 2` | `lambda x: x * 2` | |
| `null`, `true`, `&&`, `!` | `None`, `True`, `and`, `not` | |
| `this.size` | `self.size` | `self` is passed explicitly to methods |
| `class Head extends Module` | `class Head(nn.Module):` | Constructor is `def __init__(self, ...)` |
| `super(...)` | `super().__init__()` | Always call it first in PyTorch modules |
| `String.join("", parts)` | `"".join(parts)` | |
| `String.format("%.3f", x)` | `f"{x:.3f}"` | An "f-string" |
| `record Config(int nLayer)` | `@dataclass class Config: n_layer: int = 4` | |
| `@Override` annotation | `@torch.no_grad()` decorator | Decorators wrap the function below them |

Three Python features show up constantly:

```python
xs = [10, 20, 30, 40, 50]
print(xs[1:3], xs[-1], xs[:2])   # slicing: [20, 30] 50 [10, 20]

a, b = 3, 4                      # unpacking several values at once
B, T = 32, 8                     # you'll often see: B, T, C = x.shape

def area(w, h=1):                # default arguments
    return w * h
print(area(5), area(5, h=2))     # 5 10
```

:::exercise[Warm up: count characters]
Write a function `char_counts(s)` that returns a dictionary mapping each character of `s` to how many times it appears. For example `char_counts("hello")` should give `{'h': 1, 'e': 1, 'l': 2, 'o': 1}`. You'll use exactly this idea in module 3.
:::hint
Start with an empty dict. For each character, `d[ch] = d.get(ch, 0) + 1`.
:::
:::solution
```python
def char_counts(s):
    d = {}
    for ch in s:
        d[ch] = d.get(ch, 0) + 1
    return d

print(char_counts("hello"))  # {'h': 1, 'e': 1, 'l': 2, 'o': 1}
```
Python also ships a ready-made version: `from collections import Counter; Counter("hello")`.
:::
:::

## How much maths you need

Less than you might fear. You'll use multiplication and sums, exponentials and logarithms ($e^x$ and $\ln x$), derivatives (module 4 rebuilds them from scratch) and matrix multiplication (module 1 rebuilds it). If you did engineering maths, all of this is familiar; if it's rusty, each lesson explains every symbol the first time it appears.

:::quiz
? What does a language model produce each time you call it?
- The whole reply, written in one go
+ A probability for every token that could come next
- The single most likely next word, nothing else
- A grammar tree of the sentence
> It returns a full probability distribution over its vocabulary. Picking one token from that distribution is a separate step (sampling), which you'll build in module 9.

? How does the model write a whole paragraph?
- It plans the paragraph first, then fills in the words
+ It predicts one token, appends it to the text, and repeats
- It looks the paragraph up in its training data
> Generation is a loop: predict, pick, append, repeat. Every token is conditioned on everything before it, including tokens the model itself just wrote.

? Where do the "right answers" for training come from?
- People label millions of sentences by hand
- A bigger model produces them
+ The text itself: at every position, the correct answer is the token that actually came next
> That's why it's called self-supervised learning. One megabyte of Shakespeare already contains about a million training examples.

? When do you need Colab's GPU in this course?
- From the very first lab
+ For training the full model in module 8; earlier labs run fine on the CPU
- Never, everything runs in the browser
> The early labs are small. The full GPT in module 8 trains far faster on a GPU: minutes instead of the better part of an hour.
:::

:::recap
- A language model maps text to a probability for each possible next token. Writing is a loop: predict, pick, append.
- Next-token prediction forces a model to learn spelling, grammar and style, and any text supplies its own answers.
- You'll build five pieces: tokenizer, model, training loop, sampler and a web app on Vercel.
- Labs run in Google Colab. Save a copy to Drive, run cells with Shift + Enter, and turn on the GPU for module 8.
:::
