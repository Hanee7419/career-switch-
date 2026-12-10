lead: Your model and the chat assistants you use share the same skeleton. What separates them is scale, data, a handful of architectural upgrades, and extra training that turns a text predictor into an assistant. Here's the map, and where to go next.

:::goals
- Compare your model with GPT-2, GPT-3 and Llama 3, number for number
- Explain scaling: why more parameters, data and compute keep lowering the loss
- Name the main architectural upgrades since GPT-2, and what each one fixes
- Describe how a base model becomes a chat assistant: fine-tuning on instructions, then preference training
- Connect what you've learned to backend work on LLM applications
:::

## Same skeleton, different scale

Every model below is a decoder-only Transformer: embeddings, a stack of blocks with causal self-attention and a feed-forward network, residual connections, normalisation, and a final layer that produces next-token logits. You've built every one of those parts.

| | Your model | GPT-2 small (2019) | GPT-3 (2020) | Llama 3 70B (2024) |
|---|---|---|---|---|
| Parameters | 0.8 million | 124 million | 175 billion | 70 billion |
| Layers | 4 | 12 | 96 | 80 |
| Vector size (`n_embd`) | 128 | 768 | 12,288 | 8,192 |
| Attention heads | 4 | 12 | 96 | 64 (sharing 8 key/value heads) |
| Context | 128 characters | 1,024 tokens | 2,048 tokens | 8,192 tokens |
| Vocabulary | 65 characters | 50,257 tokens | 50,257 tokens | about 128,000 tokens |
| Training text | 1 MB | about 40 GB | about 300 billion tokens | about 15 trillion tokens |

Meta's paper on the Llama 3 family describes it as a standard dense Transformer that changes little from Llama 2, crediting its gains mainly to better and more diverse data and a larger training scale. That's the theme of this module: the recipe you know, made bigger and refined.

## Scaling: more of everything

Around 2020, researchers found that a language model's loss falls smoothly and predictably as you increase three things together: parameters, training data, and compute. Plot loss against compute on log-log axes and you get close to a straight line. That predictability is why companies were willing to spend so much on training runs: they could estimate the result in advance.

A rough rule for training compute is about $6 \times \text{parameters} \times \text{training tokens}$ floating-point operations. For your model: $6 \times 0.82\text{M} \times 21.5\text{M tokens} \approx 10^{14}$. For GPT-3: $6 \times 175\text{B} \times 300\text{B} \approx 3 \times 10^{23}$, about three billion times more.

How should a fixed budget be split between a bigger model and more data? DeepMind's Chinchilla paper (2022) found the compute-optimal balance is roughly **20 training tokens per parameter**, and that many earlier models were too big for the data they saw. Today many models train on far *more* than 20 tokens per parameter on purpose: a smaller model trained longer costs more to train, but much less to run for millions of users.

## Architecture upgrades since GPT-2

The changes since GPT-2 are refinements, each fixing a specific weakness. You'll recognise every one from the parts you built.

| Upgrade | Replaces | What it fixes |
|---|---|---|
| **Rotary position embeddings (RoPE)** | the learned position table | Encodes *relative* position by rotating queries and keys; copes better with longer contexts |
| **RMSNorm** | LayerNorm | A simpler normalisation (no mean subtraction) that works as well and costs less |
| **SwiGLU** | the GELU feed-forward | A gated feed-forward layer that trains to a better loss for the same compute |
| **Grouped-query attention** | separate keys and values per head | Several query heads share one key/value head, shrinking the KV cache (Llama 3 70B: 64 query heads, 8 key/value heads) |
| **FlashAttention** | the plain attention computation | Identical maths, reorganised around GPU memory, so it's much faster and handles longer contexts |
| **Mixture of experts** | one feed-forward network per block | Many expert networks, with a router choosing a few per token: more parameters without more compute per token |

One more change is invisible in diagrams. Your `MultiHeadAttention` loops over a list of `Head` modules, which is the clearest way to learn it. Production code computes all heads at once with a single large matrix multiply for queries, keys and values together, reshaped to `(B, n_head, T, head_size)`. The maths is identical; the GPU is happier. nanoGPT's `CausalSelfAttention` is a good next read.

## From text predictor to assistant

Train a big model on internet text and you get a **base model**: a superb document completer. Ask it "What is the capital of France?" and it may continue with three more quiz questions, because that's what usually follows a question like that in a document. Assistants come from two further stages of training:

1. **Supervised fine-tuning (SFT).** Keep training the same model, with the same next-token loss, on curated conversations: an instruction, followed by a good answer. The conversations are formatted with special tokens marking who is speaking, and the model learns to continue in the assistant's voice.
2. **Preference training.** Humans (or other models) compare two answers and pick the better one. **RLHF** (reinforcement learning from human feedback) trains a reward model on those comparisons and then optimises the LLM against it; OpenAI's InstructGPT work in 2022 popularised it. **DPO** (direct preference optimisation, 2023) learns from the same comparisons with a simpler loss and no separate reward model.

More recent models add further stages, such as reinforcement learning on tasks whose answers can be checked automatically, like maths problems and code with tests, which strengthens step-by-step reasoning.

Generation never changes. A chat is still your module 9 loop: the conversation is turned into one long sequence of tokens, the model predicts the assistant's reply one token at a time, and it stops when it produces a special end-of-turn token.

## Running models at scale

Serving an LLM to many users is a backend problem. You already know the key object, the KV cache. On top of it:

- **Batching:** process many users' sequences together, which is how GPUs stay busy.
- **Quantisation:** store weights in 8 or 4 bits instead of 16 or 32, for less memory and faster inference with a small loss in quality.
- **Speculative decoding:** a small, fast model drafts several tokens, and the big model checks them all in one pass.
- **Long contexts:** attention cost grows with the square of the length, so long prompts are expensive, which is one reason APIs charge per token.

## Adapting models: fine-tuning and LoRA

You rarely train an LLM from scratch at work. You adapt an existing **open-weight** model. Fine-tuning everything is expensive, so the common approach is **LoRA** (low-rank adaptation): freeze the original weights and train small extra matrices added alongside them, often well under 1% of the parameters. Open models can also run on a laptop with tools like Ollama, and much of what you learned (context length, sampling settings, why a small model hallucinates more) applies directly.

## Where backend developers fit

LLM products are mostly systems around a model, and backend skills carry straight over:

- **Retrieval-augmented generation (RAG):** fetch relevant documents (search, embeddings, a vector database) and put them in the prompt, so answers are grounded in your data.
- **Tool calling and agents:** let the model call your APIs. Your service becomes a tool with a schema; the model decides when to call it.
- **Serving:** streaming responses, caching, rate limits, timeouts, retries, and cost per token.
- **Evaluation and observability:** test suites for prompts, logging, measuring quality over time.

This course gives you the inside view: why prompts are priced in tokens, why long contexts are slow, why a low temperature is the setting to use when you need consistent answers, and why a model can be confidently wrong.

## What to learn next

- **Andrej Karpathy's [Neural Networks: Zero to Hero](https://karpathy.ai/zero-to-hero.html) videos.** This course follows his approach closely; the GPT and GPT-2 reproduction lectures go deeper.
- **[nanoGPT](https://github.com/karpathy/nanoGPT)** for efficient training code, then **[nanochat](https://github.com/karpathy/nanochat)**: a full ChatGPT-style pipeline (tokenizer training, pretraining, fine-tuning, evaluation and a web interface) in about 8,000 lines.
- **Sebastian Raschka, [Build a Large Language Model (From Scratch)](https://www.manning.com/books/build-a-large-language-model-from-scratch)**: a book-length version of this course, including fine-tuning.
- **[The Illustrated Transformer](https://jalammar.github.io/illustrated-transformer/)** by Jay Alammar, and 3Blue1Brown's [neural network series](https://www.3blue1brown.com/topics/neural-networks), for visual intuition.
- **The papers**, now readable for you: [Attention Is All You Need](https://arxiv.org/abs/1706.03762) (2017), then GPT-2, GPT-3, InstructGPT and Chinchilla.
- **The [Hugging Face LLM Course](https://huggingface.co/learn/llm-course/chapter1/1)**, for working with real pretrained models and fine-tuning them.

:::note[A good next project] side tip
Fine-tune a small open model on a narrow task with LoRA, then serve it from a Spring Boot service with streaming responses and a token budget. It combines this course with the backend skills you already have.
:::

:::quiz
? What mainly separates your model from GPT-3?
- A completely different architecture
+ Scale (parameters, data, compute) plus refinements; the skeleton is the same decoder-only Transformer
- GPT-3 doesn't use attention
> Same blocks: embeddings, causal self-attention, feed-forward, residuals, normalisation, next-token loss. About 200,000 times more parameters, and vastly more data.

? What did the Chinchilla paper conclude?
+ For a fixed compute budget, train a smaller model on more data: roughly 20 tokens per parameter
- Bigger models are always better, whatever the data
- Models should be trained for exactly one epoch
> Many earlier models were undertrained for their size. Today models are often trained on even more tokens than this, because smaller models are cheaper to serve.

? Why does grouped-query attention help at inference time?
- It removes the causal mask
+ Several query heads share one key/value head, so the KV cache is much smaller
- It replaces softmax with a cheaper function
> The KV cache holds keys and values for every token, layer and head. Sharing key/value heads across query heads cuts its size, which matters when serving many long conversations.

? A base model answers a question by writing three more questions. What step turns it into an assistant?
- More pretraining on internet text
+ Supervised fine-tuning on example conversations, then preference training such as RLHF or DPO
- A larger context window
> Pretraining teaches the model to continue documents. Fine-tuning on instruction and answer pairs, then learning from preferences, teaches it to answer.

? How does a chat model actually write its reply?
- It retrieves a stored answer
+ Exactly like your model: the conversation becomes one token sequence, and the reply is generated one token at a time until an end-of-turn token
- It generates the whole reply in parallel
> Everything from module 9 applies: autoregressive sampling, temperature, top-p, and a KV cache.
:::

:::recap
- Frontier LLMs are the same decoder-only Transformer you built, scaled up by many orders of magnitude and refined.
- Loss falls predictably with parameters, data and compute. Compute is about 6 × parameters × tokens; Chinchilla suggests about 20 tokens per parameter for compute-optimal training.
- Modern upgrades (RoPE, RMSNorm, SwiGLU, grouped-query attention, FlashAttention, mixture of experts) each fix a specific weakness of the GPT-2 design.
- Assistants come from pretraining, then supervised fine-tuning on conversations, then preference training (RLHF or DPO).
- Backend skills (serving, caching, retrieval, tool APIs, evaluation) are central to LLM products, and you now understand the model at their centre.
:::
