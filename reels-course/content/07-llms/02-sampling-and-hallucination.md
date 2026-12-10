---
id: 07-02
title: Temperature, sampling and why models make things up
minutes: 30
summary: How the model chooses each next token, what temperature, top-p and max tokens actually change, which settings suit extraction, where hallucinations come from, and the grounding techniques that keep notes honest.
keywords: sampling temperature top_p top_k greedy decoding max_tokens finish_reason length stop sequence determinism hallucination grounding source text not stated evidence quotes verification
---

Two calls with the same prompt can give different answers. Sometimes the answer contains things that aren't in your source at all. Both behaviours come from **how the model picks tokens** — and you control a lot of it.

## From probabilities to text

At each step the model has a probability for every possible next token (lesson 07-01). The **decoding settings** decide how to choose:

- **Greedy** — always take the most likely token. Repeatable, but can get stuck in dull or repetitive loops.
- **Sampling** — pick randomly, weighted by probability. More varied and natural, less predictable.

Most APIs sample, shaped by these parameters:

| Parameter | What it does | For your bot |
|---|---|---|
| `temperature` | Sharpens (low) or flattens (high) the probabilities. `0` ≈ nearly always the top token; `1` = the model's natural spread; higher = wilder | **0–0.3** for extraction and summaries |
| `top_p` | Only sample from the smallest set of tokens whose probabilities add up to *p* (e.g. 0.9) | Leave default; adjust temperature instead |
| `top_k` | Only sample from the *k* most likely tokens | Leave default |
| `max_tokens` (`maxOutputTokens`) | Hard cap on answer length | Set it — e.g. 2,000 — so a runaway answer can't eat quota |
| `stop` | Strings that end generation when produced | Rarely needed with JSON output |

> [!info] Temperature 0 isn't perfectly deterministic
> Even at temperature 0, providers don't guarantee identical outputs every time (hardware and batching introduce tiny differences). Treat it as "very consistent", and design your code to accept small variations.

### Always check why it stopped

Responses report a **finish reason**: `stop` (finished naturally) or `length` (hit `max_tokens` mid-answer). A `length` finish means the JSON is probably **cut off** — your parser will fail. Detect it and retry with a higher limit or a shorter input, instead of saving half an answer.

## Why models hallucinate

A **hallucination** is output that's fluent and confident but not supported by the input or by reality. Common causes in this project:

1. **Missing information** — the slide text is garbled, so the model fills the gap with what *usually* comes next.
2. **Over-helpfulness** — asked for "5 key ideas" when the post only has 3, it invents 2.
3. **Prior knowledge leaking in** — it "knows" a topic and adds facts the creator never said (sometimes outdated or wrong).
4. **Ambiguous instructions** — "summarise this" lets it decide what matters, including things that aren't there.

## Grounding: keeping notes faithful

You can't eliminate hallucination, but you can make it rare and detectable:

- **Give it the source, and say "only the source".** "Use only the information in `<source>`. Do not add facts from your own knowledge."
- **Allow "nothing".** "If the post contains fewer ideas, return fewer. If it contains no learnable content, return an empty list." Removing pressure to fill quotas removes invented items.
- **Ask for evidence.** For each key idea, ask for the slide number(s) or a short quote it came from. An idea with no evidence is suspicious — and you can check quotes against the source **in code**.
- **Separate summary from commentary.** If you *want* the model's own knowledge (e.g. "one extra tip"), put it in a clearly labelled field (`modelNotes`) so you never confuse it with what the creator said.
- **Low temperature** for extraction.
- **Keep the raw text** in the source note so you can always verify.

### Checking quotes in code

```java
for (KeyIdea idea : result.keyIdeas()) {
    String quote = normalise(idea.evidence());
    if (!quote.isBlank() && !normalise(sourceText).contains(quote)) {
        log.warn("Idea '{}' has evidence not found in the source", idea.concept());
        flagged.add(idea);          // mark it in the note: "⚠️ not verified in source"
    }
}
```

A cheap check, and it catches the most dangerous kind of invention: made-up "quotes".

> [!bot] In your bot
> Settings for the knowledge step: `temperature: 0.2`, `max_tokens: 2000`, structured JSON output (lesson 07-06), "only the source" rules, evidence per idea, and a finish-reason check. These five choices do more for note quality than any clever wording.

## Try it

1. Run the same summarisation prompt on one of your source texts five times at temperature 0 and five times at 1.0 (any free API or local model). Compare how much the outputs vary.
2. Set `max_tokens` very low (e.g. 50) and look at the finish reason and the truncated output.
3. Ask for "exactly 7 key ideas" from a post that clearly has 3, and count the invented ones. Then rewrite the instruction to allow fewer, and compare.
4. Add an `evidence` field per idea and implement the quote check above on one response.
5. Write your bot's anti-hallucination rules (3–5 lines) in your notes — you'll paste them into the prompt in lesson 07-05.

## Check yourself

**Q:** What does lowering temperature do?

**A:** It makes the probability distribution sharper, so the model picks the most likely tokens more consistently. Output becomes more focused and repeatable — what you want for extraction and summaries.

**Q:** A response has `finish_reason: "length"`. What does that tell you, and what should the bot do?

**A:** Generation stopped because it hit the token limit, so the answer (likely JSON) is incomplete. Don't parse or save it; retry with a higher `max_tokens` or a shorter input.

**Q:** Why does asking for "exactly 5 key ideas" encourage hallucination?

**A:** If the post has fewer ideas, the model is pressured to produce the requested number anyway, so it invents or pads. Allowing "up to N, or none" removes that pressure.

**Q:** How can code catch invented quotes?

**A:** Ask for a short evidence quote per idea, normalise both strings, and check that the quote actually occurs in the source text. Quotes that don't appear are flagged as unverified.

## Go deeper

- [Gemini API: Text generation and configuration](https://ai.google.dev/gemini-api/docs/text-generation) — temperature, top-p and max output tokens.
- [Anthropic: Reduce hallucinations](https://docs.claude.com/en/docs/test-and-evaluate/strengthen-guardrails/reduce-hallucinations) — practical grounding techniques that apply to any model.
