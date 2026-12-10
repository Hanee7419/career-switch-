---
id: 07-03
title: "Choosing a model: local, free cloud tiers, or paid"
minutes: 35
summary: The three ways to get an LLM — on your own machine with Ollama, free cloud tiers, and paid APIs — what each costs in money, hardware, quota and privacy, how to estimate your bot's usage, and how to choose with evidence instead of hype.
keywords: model selection ollama local model quantization q4 ram requirement tokens per second gemini free tier groq openrouter free models paid api pricing per million tokens usage estimate privacy data use evaluation golden examples provider interface
---

There's no single best model for this bot — there's a best model **for your constraints**: free vs paid, private vs convenient, laptop vs small server. This lesson gives you the map and a way to decide with evidence.

## Option 1: run a model yourself (Ollama)

**Ollama** downloads and runs open-weight models locally with one command, and serves them over a local HTTP API:

```bash
ollama pull qwen3:4b          # any model from the Ollama library
ollama run qwen3:4b "Summarise: Spring's @Transactional on a private method does nothing because…"
curl -s http://localhost:11434/api/chat -d '{"model":"qwen3:4b","stream":false,"messages":[{"role":"user","content":"hi"}]}' | jq .message.content
```

### What it costs: memory and speed

A model's size is its number of parameters (e.g. 4B = 4 billion). Local models are usually **quantised** — their numbers stored with fewer bits (4-bit "Q4" is common) — to fit in memory. Rough rule of thumb for 4-bit models: **about 0.6–0.8 GB of RAM per billion parameters**, plus room for the context.

| Model size | RAM needed (approx., 4-bit) | On a CPU | Quality for this task |
|---|---|---|---|
| 1–3B | 2–3 GB | Usable | Shaky summaries; unreliable JSON |
| 4–8B | 4–7 GB | Slow but OK for a personal bot | Decent summaries; JSON mostly OK with a schema |
| 14B+ | 10+ GB | Very slow without a GPU | Good, if you have the hardware |

On CPU you'll see a few to maybe a dozen tokens per second for mid-size models — a 700-token answer can take a minute or more. For a bot that processes posts in the background, that's acceptable; for chatting it's painful.

**Pros:** private, no quota, no API keys, works offline. **Cons:** needs RAM (competing with Whisper and the JVM on a small server), slow on CPU, smaller models are noticeably weaker at following complex formats.

## Option 2: free cloud tiers

Several providers offer free access with limits:

- **Google Gemini API** — a free tier for its Flash-class models, with per-minute and per-day request limits per project. On the free tier, Google may use your inputs and outputs to improve its products.
- **Groq** — very fast inference of open models (and Whisper) with a free tier and rate limits.
- **OpenRouter** — one API for many models, including some free ones with tight limits.

Free-tier details change often — check each provider's current limits page before relying on numbers. **Pros:** strong models, fast, no hardware. **Cons:** quotas, possible data use, terms and limits can change, an outage stops your pipeline (unless you have a fallback).

## Option 3: paid APIs

Paid tiers of Gemini, Claude, GPT and others charge **per million tokens**, with input tokens cheaper than output tokens. They give the highest limits, the strongest models, and usually commitments not to train on your data.

## Estimate your bot's usage

Don't guess — compute:

```text
Per post:   ~2,500 input tokens (prompt + cleaned source + existing note titles)
            ~800 output tokens (JSON notes)
Per day:    20 posts → 50,000 input + 16,000 output tokens
Per month:  ~1.5 M input + ~0.5 M output tokens
```

That's small. It fits comfortably within typical free-tier **daily request** limits (20 requests a day), and on paid tiers it's typically a small amount of money per month for a fast model. The thing to watch on free tiers is usually **requests per minute** (don't send 10 slides as 10 calls in one second) and **requests per day**.

## Privacy, compared

| Option | Where your text goes |
|---|---|
| Local (Ollama) | Nowhere — stays on your machine |
| Free cloud tier | Provider; may be used to improve their products |
| Paid API | Provider; usually not used for training (check the terms) |

For public Instagram posts, free tiers are usually fine. For private PDFs or your own notes, prefer local or paid.

## Decide with evidence: a tiny evaluation

Remember your **golden example** from lesson 00-01 — the note you wrote by hand for one post? Make three or four of them. Then, for each candidate model:

1. Run your real prompt (lesson 07-05) on the golden posts.
2. Score each output on: **valid JSON** (yes/no), **faithful** (no invented ideas), **useful** (would you keep this note?), **time taken**.
3. Put the scores in a table in your notes.

| Model | Valid JSON | Faithful | Useful (1–5) | Time |
|---|---|---|---|---|
| local 4B | 3/4 | 3/4 | 3 | 70 s |
| cloud Flash (free) | 4/4 | 4/4 | 4 | 4 s |

Twenty minutes of this beats any leaderboard, because it measures *your* task on *your* content.

## Keep the choice swappable

Whatever you choose today, you'll want to change it later (a new model, a quota change, a better price). Put the provider behind an interface (lesson 03-02), and keep the **base URL, model name and key in config**:

```yaml
bot:
  llm:
    provider: openai-compatible
    base-url: https://generativelanguage.googleapis.com/v1beta/openai
    model: <current flash model id>
    api-key: ${LLM_API_KEY}
    fallback:
      base-url: http://localhost:11434/v1
      model: qwen3:4b
```

Next lesson shows why one "OpenAI-compatible" client can talk to Gemini, Groq, OpenRouter and Ollama by changing only these values.

> [!bot] In your bot
> A sensible start: a free-tier cloud Flash-class model as primary (quality and speed), a small local model as fallback (privacy and resilience). Re-run your mini evaluation whenever you consider switching.

## Try it

1. Install Ollama, pull a small model (3–4B) and time a summary of one of your source texts. Note tokens per second (Ollama's API response includes timing fields).
2. Create a free API key with one cloud provider and run the same summary. Compare speed and quality.
3. Calculate your own monthly token estimate using your real average source-text length.
4. Build the evaluation table for two models on three golden posts.
5. Read the data-use section of the terms for the free tier you picked and summarise it in one sentence in your notes.

## Check yourself

**Q:** Roughly how much RAM does a 4-bit quantised 8B model need, and why does that matter on a small server?

**A:** On the order of 5–7 GB. On a small server it competes with the JVM, Whisper and ffmpeg for memory, so a large local model may not fit alongside everything else.

**Q:** What's usually the binding limit for this bot on a free cloud tier — total tokens or requests per minute/day?

**A:** Requests per minute and per day. The bot's total token use is small, but sending many calls at once (e.g. one per slide) can hit per-minute caps, and many posts can approach daily request caps.

**Q:** Why evaluate models on your own golden examples instead of trusting general benchmarks?

**A:** Benchmarks measure general tasks. Your task — turning messy OCR and transcripts from your kind of posts into structured notes — is specific; a quick test on real examples shows which model actually does it well, fast and in valid JSON.

**Q:** Why keep base URL, model and key in configuration?

**A:** So switching provider or model is a config change, not a code change — important because models, prices and free tiers change frequently.

## Go deeper

- [Ollama model library](https://ollama.com/library) — models, sizes and tags.
- [Gemini API: Pricing](https://ai.google.dev/gemini-api/docs/pricing) — free vs paid tiers and data use.
- [Gemini API: Rate limits](https://ai.google.dev/gemini-api/docs/rate-limits) — current free-tier limits.
