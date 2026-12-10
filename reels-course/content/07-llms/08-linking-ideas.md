---
id: 07-08
title: "Linking ideas: matching new concepts to the notes you already have"
minutes: 45
summary: The hardest knowledge problem in the bot — "is this a new idea or one I already have?" — solved in layers: exact and alias matching, fuzzy names, telling the LLM what exists, and embeddings with cosine similarity for meaning-level matches, plus a human tie-breaker button.
keywords: entity resolution deduplication concept matching aliases normalization fuzzy matching levenshtein existing concepts embeddings vector cosine similarity semantic search embedding model ollama embed gemini embeddings sqlite threshold merge button human in the loop
---

Share ten posts about Spring transactions and a naive bot creates ten notes: "@Transactional", "Spring Transactional annotation", "Transactions in Spring", "transactional proxy pitfalls"… Your vault becomes a pile again — the very thing you're escaping. The bot's real value is **connecting** each new idea to what you already know. This is called **entity resolution**, and you'll solve it in layers, cheapest first.

## The goal

For each idea from the LLM, decide one of:

- **Existing concept** → append the new insight and a link to the source note *into the existing concept note*.
- **New concept** → create a new concept note.
- **Unsure** → ask you (a button) or create it and flag it.

## Layer 1: normalise and match exactly

Many "different" names differ only cosmetically. Normalise before comparing:

```java
static String conceptKey(String name) {
    String s = Normalizer.normalize(name, Normalizer.Form.NFKC).toLowerCase(Locale.ROOT);
    s = s.replaceAll("[@#`'\"’]", "");                // "@Transactional" ≈ "transactional"
    s = s.replaceAll("[^\\p{L}\\p{N}]+", " ").strip();
    s = s.replaceAll("\\b(the|a|an|in|of|for|and|spring)\\b", " ").replaceAll("\\s+", " ").strip();
    return s;
}
```

Keep an index from key → note. Dropping very common words (and, for a Spring-heavy vault, "spring" itself) is a judgement call — tune the list on your own concept names.

## Layer 2: aliases

Obsidian notes can declare **aliases** — other names for the same thing — in their properties (lesson 08-03):

```yaml
---
aliases: [Transactional annotation, "@Transactional"]
---
```

Index every alias's key too. When you resolve a match by hand later (Layer 5), **add the new name as an alias**. The system gets smarter every time you correct it.

## Layer 3: tell the LLM what exists

In lesson 07-05, the prompt includes EXISTING CONCEPTS and rule 4 says "reuse the exact name when it matches". The model is good at this *semantic* judgement ("Proxy self-invocation" ≈ "Calling @Transactional methods from the same class"), as long as the list isn't huge.

With hundreds of concepts, don't send them all — send the **most relevant** ones. Which ones? That's what Layer 4 finds.

## Layer 4: embeddings — matching by meaning

An **embedding** is a list of numbers (a **vector**, e.g. 768 numbers long) that represents the *meaning* of a piece of text. An embedding model is trained so that texts with similar meaning get vectors pointing in similar directions:

```text
"Constructor injection"                    → [0.12, -0.03, 0.88, …]
"Prefer injecting dependencies via ctor"   → [0.11, -0.01, 0.85, …]   ← close
"Kafka consumer groups"                    → [-0.40, 0.67, 0.02, …]  ← far
```

You measure closeness with **cosine similarity**: 1.0 = same direction (same meaning), around 0 = unrelated.

```java
static double cosine(float[] a, float[] b) {
    double dot = 0, na = 0, nb = 0;
    for (int i = 0; i < a.length; i++) {
        dot += a[i] * b[i];
        na  += a[i] * a[i];
        nb  += b[i] * b[i];
    }
    return dot / (Math.sqrt(na) * Math.sqrt(nb));
}
```

### Getting embeddings

Embedding models are small and cheap. Locally with Ollama:

```bash
ollama pull nomic-embed-text
curl -s http://localhost:11434/api/embed -d '{"model":"nomic-embed-text","input":["Constructor injection"]}' | jq '.embeddings[0] | length'
```

Cloud providers (including Gemini) offer embedding endpoints too, often through the same OpenAI-compatible base URL at `/embeddings`. Whichever you choose, **use the same embedding model for everything** — vectors from different models aren't comparable.

### What to embed

For each concept note, embed **name + aliases + its first sentence** — richer than the name alone. Store vectors in SQLite:

```sql
CREATE TABLE IF NOT EXISTS concept_vectors (
    note_path TEXT PRIMARY KEY,
    model     TEXT NOT NULL,
    vector    BLOB NOT NULL,           -- floats packed as bytes
    updated_at TEXT NOT NULL
);
```

With a few thousand notes, comparing a new idea against **every** vector takes milliseconds in plain Java — no vector database needed.

### Using similarity

```java
record Candidate(String title, double score) { }

List<Candidate> nearest(float[] idea, int k) {
    return vectors.all().stream()
            .map(v -> new Candidate(v.title(), cosine(idea, v.vector())))
            .sorted(Comparator.comparingDouble(Candidate::score).reversed())
            .limit(k)
            .toList();
}
```

Then decide with thresholds, which you **tune on your own data** (start here, adjust after looking at real scores):

| Best score | Decision |
|---|---|
| ≥ 0.90 | Same concept — merge automatically |
| 0.75 – 0.90 | Probably related — ask, or let the LLM decide with these candidates |
| < 0.75 | New concept |

And for Layer 3: send the LLM the **top 30 nearest concepts** for this post instead of all of them.

## Layer 5: the human tie-breaker

For "probably related" cases, ask with a button (lesson 04-05):

```text
🤔 "Self-invocation and Spring proxies" looks like your note "Proxy self-invocation" (0.84).
[ Merge into it ]  [ Keep separate ]
```

Merging adds the new name as an alias (Layer 2), so next time it matches automatically. Over a few weeks, your vault's vocabulary converges and questions become rare.

## The full decision, in order

```flow
New idea -> Exact / alias key match? -> Embedding top match ≥ 0.90? -> LLM picked an existing name? -> 0.75–0.90 → ask you -> Otherwise → new concept note
```

## Try it

1. Write `conceptKey` and test it on ten concept names from your golden outputs. Which pairs now collide (good) and which collide wrongly (tune the stop-word list)?
2. Install `nomic-embed-text` with Ollama (or use a cloud embeddings endpoint). Embed 20 concept names and print the cosine similarity matrix for a few pairs you expect to be similar and dissimilar.
3. Look at the real scores and choose your own thresholds. Write them and your reasoning in the lab log.
4. Implement `nearest()` over vectors stored in SQLite, and use the top 30 as the EXISTING CONCEPTS list in your prompt.
5. Design the merge button flow: callback data, what changes in the note's aliases, and what happens to the new idea's text.

## Check yourself

**Q:** What problem does this lesson solve, and why does it matter?

**A:** Deciding whether a new idea matches an existing concept note (entity resolution). Without it, the vault fills with near-duplicate notes and knowledge stays scattered instead of connected.

**Q:** What is an embedding, and how do you compare two?

**A:** A vector of numbers representing a text's meaning, produced by an embedding model so that similar meanings get similar vectors. Compare them with cosine similarity: close to 1 means very similar meaning.

**Q:** Why must you use the same embedding model for all vectors?

**A:** Each model has its own vector space. Vectors from different models (or versions) aren't comparable, so similarity scores between them would be meaningless.

**Q:** How does the system get better over time?

**A:** Every time you confirm a merge, the new name is saved as an alias of the existing note, so future occurrences match exactly (Layer 2) without asking.

## Go deeper

- [Ollama: Embedding models](https://ollama.com/blog/embedding-models) — how to generate embeddings locally.
- [Gemini API: Embeddings](https://ai.google.dev/gemini-api/docs/embeddings) — cloud embeddings and task types.
- [Cosine similarity (Wikipedia)](https://en.wikipedia.org/wiki/Cosine_similarity) — the maths in one page.
