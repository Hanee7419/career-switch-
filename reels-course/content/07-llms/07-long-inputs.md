---
id: 07-07
title: "Long inputs: chunking and map-reduce"
minutes: 35
summary: What to do when the source is a 40-minute video or a 60-page PDF — estimating tokens, why "it fits" isn't the same as "it works", splitting on natural boundaries with overlap, the map-reduce pattern, and merging ideas across chunks.
keywords: long context chunking chunk size overlap token estimate lost in the middle map reduce summarize combine refine merge duplicate ideas budget quota pdf transcript
---

A 10-slide carousel fits easily in one LLM call. But your DMs will also deliver a 60-page PDF "free guide", and you'll share a 40-minute talk. Those can exceed a small model's context window — and even when they fit a big one, results get worse. This lesson handles long inputs properly.

## How long is "long"?

Estimate before sending (lesson 07-01: ~4 characters per token in English):

| Source | Characters | ≈ Tokens |
|---|---|---|
| 10-slide carousel + caption | 3,000 | 750 |
| 1-minute reel transcript | 1,000 | 250 |
| 40-minute talk transcript | 35,000 | 9,000 |
| 60-page PDF guide | 150,000 | 37,000 |

```java
static int estimateTokens(String s) { return (int) Math.ceil(s.length() / 4.0); }
```

It's rough (Hindi and code use more tokens), but good enough to decide which path to take.

## "Fits" isn't the same as "works"

Large cloud models accept very long inputs, so why not send the whole PDF? Three reasons:

1. **Quality drops on long inputs.** Models tend to use the start and end of a long context better than the middle ("lost in the middle"). A single call over 37,000 tokens tends to give a shallow summary that misses chapter 4.
2. **Output is limited.** Even if the input fits, one answer of ~2,000 tokens can't capture 60 pages of ideas.
3. **Quota.** Free tiers limit tokens per minute; one huge request can hit the limit by itself.

So: one call for short sources; **chunking** for long ones.

## Chunking: split on natural boundaries

Split where the content naturally breaks, not every N characters:

| Source | Natural boundary |
|---|---|
| Carousel | Slides (usually no chunking needed) |
| PDF | Headings / pages |
| Transcript | Timestamped segments grouped into ~5-minute windows |
| Web page | `h2`/`h3` sections |

Aim for chunks of roughly **2,000–4,000 tokens**, with a small **overlap** (a sentence or two from the end of the previous chunk) so an idea that straddles a boundary isn't cut in half.

```java
static List<String> chunk(List<String> paragraphs, int maxTokens, int overlapParas) {
    List<String> chunks = new ArrayList<>();
    List<String> cur = new ArrayList<>();
    int tokens = 0;
    for (String p : paragraphs) {
        int t = estimateTokens(p);
        if (tokens + t > maxTokens && !cur.isEmpty()) {
            chunks.add(String.join("\n\n", cur));
            cur = new ArrayList<>(cur.subList(Math.max(0, cur.size() - overlapParas), cur.size()));  // overlap
            tokens = cur.stream().mapToInt(x -> estimateTokens(x)).sum();
        }
        cur.add(p);
        tokens += t;
    }
    if (!cur.isEmpty()) chunks.add(String.join("\n\n", cur));
    return chunks;
}
```

## Map-reduce

The standard pattern for long documents, borrowed from big-data processing:

```flow
Long source -> Split into chunks -> MAP | extract ideas from each chunk -> REDUCE | merge, dedupe, summarise -> Final notes
```

1. **Map** — run your extraction prompt (lesson 07-05) on **each chunk independently**, producing ideas per chunk. Tell the model which part it's seeing: "This is part 3 of 9 of a longer document titled …".
2. **Reduce** — combine the per-chunk results into the final `PostNotes`:
   - **Merge duplicate ideas** in code first (same concept name, case-insensitive), concatenating their evidence.
   - Then one more LLM call: give it the **list of ideas** (not the full text) and ask for the overall title, summary, topics, and to merge near-duplicates (e.g. "Constructor injection" and "Prefer constructor injection").

The reduce step's input is small — just ideas — so it fits comfortably and the model sees the whole picture at once.

### An alternative: refine

"Refine" processes chunks in order and keeps a running summary: *summary so far + next chunk → updated summary*. It preserves the document's flow but is **sequential** (slower) and a mistake early on carries forward. For extracting atomic ideas, map-reduce is the better fit.

## Budget and politeness

A 9-chunk PDF means ~10 LLM calls. On a free tier:

- **Space them out** — a short pause between calls keeps you under per-minute limits.
- **Cap it** — e.g. at most 12 chunks per source. For anything longer, process the first N and say so in the note: "Processed chapters 1–6 of 14."
- **Cache map results** in the job's working data, so a failure in call 7 doesn't redo calls 1–6 on retry (lesson 11-03 explains this "checkpointing").

> [!bot] In your bot
> The pipeline checks `estimateTokens(source)`. Below ~6,000 tokens: one extraction call. Above it: chunk → map → merge in code → one reduce call. Same `PostNotes` result either way, so the note writer doesn't care which path ran.

## Try it

1. Take a long PDF or a long transcript and estimate its tokens. Split it with `chunk()` at 3,000 tokens with 1 paragraph of overlap. How many chunks?
2. Run the map step on two chunks and inspect the ideas. Are there duplicates between chunks?
3. Implement the in-code merge (same concept name, case-insensitive) and then the reduce prompt that takes only the ideas list.
4. Compare: send the whole document in one call to a large-context model vs your map-reduce result. Which notes are more complete? Write your conclusion in the lab log.
5. Add the "cap at 12 chunks" rule and the "processed X of Y" note line to your design.

## Check yourself

**Q:** Why is sending a very long document in one call often worse even if it fits the context window?

**A:** Models use the middle of very long inputs less reliably, a single response can't hold all the ideas, and huge requests strain per-minute quotas — so the result is usually a shallower summary.

**Q:** What happens in the map and reduce steps?

**A:** Map runs the extraction on each chunk independently, producing per-chunk ideas. Reduce merges those ideas (deduplicating in code, then one LLM call over the ideas list) into a single title, summary, topic set and idea list.

**Q:** Why overlap chunks slightly?

**A:** So an idea that spans the boundary between two chunks appears whole in at least one of them, instead of being cut in half and lost.

**Q:** Why should the reduce step receive the ideas list rather than the original text?

**A:** The ideas list is compact, so it fits easily and lets the model see everything at once to merge duplicates and write an overall summary — without re-sending the whole long source.

## Go deeper

- [Lost in the Middle: How Language Models Use Long Contexts](https://arxiv.org/abs/2307.03172) — the research behind the "middle" problem.
- [Gemini API: Long context](https://ai.google.dev/gemini-api/docs/long-context) — what long-context models do well and where to be careful.
