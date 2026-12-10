---
id: 07-01
title: What an LLM actually is
minutes: 35
summary: Tokens, next-token prediction, how models are trained, the context window, why the API has no memory, and why a model can be fluent and wrong at the same time — the mental model behind every prompt you'll write.
keywords: large language model llm token tokenizer bpe next token prediction transformer parameters pretraining instruction tuning rlhf context window stateless chat messages system user assistant cost per token hindi tokens
---

The LLM stage is where your bot turns "a pile of extracted text" into "notes worth keeping". To use LLMs well — and to know when not to trust them — you need an accurate mental model of what they are. Not the maths: the behaviour.

## One sentence

A large language model is a program that, given some text, **predicts what text should come next** — one small piece at a time — having learned those predictions from an enormous amount of human writing.

Everything else — answering questions, summarising, writing JSON — is that one ability, steered by what you put in front of it.

## Tokens: the units it reads and writes

Models don't see letters or words; they see **tokens** — chunks of text from a fixed vocabulary of tens of thousands of pieces. Common words are one token; rarer words are split:

```text
"Spring Boot is great"      →  ["Spring", " Boot", " is", " great"]           4 tokens
"@Transactional"           →  ["@", "Trans", "actional"]                       3 tokens
"अनुराधा"                   →  several tokens for one name
```

Rules of thumb:

- In English, **1 token ≈ 4 characters ≈ ¾ of a word**. 1,000 words ≈ 1,300 tokens.
- Hindi and other Indic scripts usually need **more tokens per word** than English — the same idea costs more of your quota when written in Devanagari.
- Code and unusual strings (URLs, IDs) are token-hungry.

Tokens matter because **everything is measured in them**: price, speed, rate limits ("tokens per minute") and the context window.

## Next-token prediction

Given the tokens so far, the model computes a **probability for every possible next token**, picks one, appends it, and repeats:

```text
Input:  "The capital of France is"
Model:  " Paris" 92%   " located" 3%   " a" 1%   …
Output: "The capital of France is Paris" → then predicts the next token, and so on
```

How it picks from those probabilities (always the top one, or sometimes a less likely one) is controlled by **temperature** — next lesson.

> [!analogy] Picture it
> Your phone's keyboard suggests the next word. An LLM is that idea scaled up enormously: trained on a huge slice of the internet and books, with billions of adjustable numbers, so its "suggestions" can continue a legal contract, a Java class or a summary of your slides.

## How models are trained (just enough)

1. **Pretraining** — the model reads huge amounts of text and learns to predict the next token. It absorbs grammar, facts, styles and coding patterns. This produces a model that *continues* text, not one that follows instructions.
2. **Instruction tuning** — it's trained further on examples of instructions and good responses, so it learns to answer, follow formats and be helpful.
3. **Preference tuning** (e.g. RLHF) — people (or other models) rate responses, and the model is nudged towards preferred behaviour.

The "knowledge" lives in the model's **parameters** (the billions of numbers). It's compressed and approximate — like remembering a book's ideas without being able to quote page 213. That's why models can state wrong facts fluently.

## The context window

The **context window** is the maximum number of tokens the model can consider at once: your instructions **plus** the input text **plus** its answer. Modern models range from a few thousand tokens (small local models) to hundreds of thousands or more (big cloud models).

Two practical consequences:

- Long inputs must fit — or be split (lesson 07-07).
- Even when everything fits, models tend to use information at the **start and end** of a long input better than the middle. Shorter, cleaner input (lesson 06-06) gives better results.

## The API has no memory

Chat apps *feel* like the model remembers your conversation. It doesn't. Each API call is **independent**: the app re-sends the whole conversation every time. For your bot, that's good news — every post is processed fresh, with exactly the context you choose to include (instructions, the source text, maybe a list of existing note titles), and nothing leaks between posts.

### Roles in a request

Chat-style APIs take a list of **messages**, each with a role:

| Role | Holds |
|---|---|
| `system` | Standing instructions: who the model is, rules, output format |
| `user` | The task and input — here, the cleaned source text |
| `assistant` | The model's earlier replies (only needed for multi-turn conversations or examples) |

```json
{
  "messages": [
    { "role": "system", "content": "You turn social media posts into study notes. Follow the rules exactly." },
    { "role": "user",   "content": "Source text:\n<source>…</source>\nReturn the JSON described above." }
  ]
}
```

## Why fluent ≠ correct

The model optimises for *plausible continuations*, not truth. So it can:

- **Invent** a detail that sounds right ("as stated on slide 4…" when there is no slide 4).
- **Smooth over** things it didn't understand in messy OCR text.
- **Agree** with errors in the input.

Your bot's design responds to this: give the model the **source text** to work from (it summarises rather than recalls), ask it to say "not stated" instead of guessing, ask for **structured output** you can validate (lesson 07-06), and keep the **raw source** next to every summary in your notes.

## Try it

1. Paste a paragraph of English and the same paragraph translated into Hindi into a tokenizer viewer (search "OpenAI tokenizer" — counts differ between models but the pattern holds). Compare token counts.
2. Estimate the tokens in one of your cleaned carousel source texts from lesson 06-06 (characters ÷ 4). How much of a small 8,000-token context window would it use?
3. In any chat assistant, ask a question about a slide's content *without* giving it the slide, then ask again *with* the slide text pasted in. Compare the answers and write down the difference grounding makes.
4. Write, in your notes, three ways your bot could be misled by an LLM, and one defence for each.

## Check yourself

**Q:** What is a token, and why does the bot care?

**A:** A token is the chunk of text a model reads and writes (roughly ¾ of an English word on average). Prices, speed, rate limits and the context window are all measured in tokens, so they determine cost and whether input fits.

**Q:** Does the model remember earlier API calls?

**A:** No. Each call is independent; any "conversation" is the client re-sending previous messages. The bot controls exactly what context each call gets.

**Q:** What's the context window?

**A:** The maximum number of tokens the model can handle in one call, counting instructions, input and the generated answer together.

**Q:** Why can an LLM produce a confident, fluent, wrong statement?

**A:** It generates the most plausible continuation based on patterns learned in training, not by checking facts. Without grounding text and constraints, plausible-sounding invention is a natural failure mode.

## Go deeper

- [Andrej Karpathy: Intro to Large Language Models](https://www.youtube.com/watch?v=zjkBMFhNj_g) — an excellent one-hour talk for builders.
- [3Blue1Brown: But what is a GPT?](https://www.youtube.com/watch?v=wjZofJX0v4M) — the visual intuition behind transformers.
