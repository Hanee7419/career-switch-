---
id: 12-05
title: "Milestone 4: knowledge notes with an LLM"
minutes: 150
summary: The heart of the bot — the extraction prompt and schema, the OpenAI-compatible client with a fallback, validation and repair, then the NoteWriter's plan/apply creating concept notes and topic links inside marked sections, all idempotent and undoable.
keywords: milestone llm knowledge extraction prompt schema structured output openai compatible client fallback validation repair postnotes notewriter plan apply concept notes topic notes markers ensureline idempotent undo golden posts evaluation
---

This is the milestone where the bot becomes *smart*. The cleaned source text goes to an LLM, which returns a title, summary and atomic ideas as JSON; the bot validates it and turns it into a better source note plus **concept notes** and **topic links**. After M4, sharing a post genuinely grows a connected knowledge base.

## What you'll build

```flow
SourceText -> KnowledgeService | prompt + schema -> LlmClient | primary, fallback -> Validate | repair once -> PostNotes -> NoteWriter.plan | source + concepts + topics -> apply | atomic, recorded for undo
```

## Acceptance criteria

- [ ] A carousel produces a source note with an LLM-written **title**, a **summary** callout and an **Ideas** list linking to concept notes.
- [ ] Each idea creates or updates `Concepts/<concept>.md`, with an insight bullet inside `%% reelsbot:insights %%` markers, linking back to the source.
- [ ] Each concept is listed in its topic note(s) inside markers.
- [ ] Reprocessing the same post (press Retry, or reshare with "re-process") changes **nothing** in concept and topic notes.
- [ ] Text you write outside the markers is never changed.
- [ ] Output that fails validation is repaired once; if it still fails, you get a "needs review" source note with raw text and no concepts — and a Telegram message.
- [ ] **↩️ Undo** removes the created notes (moved to `.trash/`) and the bullets this job added.
- [ ] The log shows tokens in/out per LLM call.

## Build steps

### 1. Prompt and schema files (lessons 07-05, 07-06)

`prompts/extract-v1.txt` (with `{{existing_concepts}}` and `{{topics}}` placeholders) and `prompts/notes.schema.json`. Start EXISTING CONCEPTS as simply all concept titles — embeddings come in M5.

### 2. LLM client (lesson 07-04)

`OpenAiCompatibleClient` + `FallbackLlmClient`, configured from `bot.llm.*`. Primary: your chosen free cloud model; fallback: a local Ollama model (or a second provider). Temperature 0.2, `max_tokens` 2000, schema via `response_format` (or JSON mode where unsupported).

### 3. KnowledgeService (lessons 07-02, 07-06, 07-07)

`extract(SourceText, existingConcepts, topics)`:

1. Estimate tokens; if large, chunk + map-reduce (07-07); otherwise one call.
2. Parse to `PostNotes`, run `problems()` (Bean Validation + duplicates + safe names + evidence check).
3. On problems: one repair round; then throw `PermanentFailureException`.

Checkpoint the result as the LLM stage (lesson 11-02), so a failure while writing notes doesn't re-call the LLM.

### 4. NoteWriter (lesson 08-06)

`plan(PostNotes, SourceText, metadata, vault snapshot, today)` returns a `NotePlan`:

- **Source note**: full template from lesson 08-05 — summary callout, Ideas with links and evidence, topics, tags, caption and slide-text callouts.
- **Concept notes**: for each idea, resolve the name (exact `conceptKey` + aliases match for now), create from template if missing, then `ensureLine(… "insights" …)` keyed by the source link.
- **Topic notes**: `ensureLine(… "concepts" …)` keyed by `[[Concept]]` for each idea's topic; create the topic note if new.

`apply(plan, jobId)` writes atomically via `VaultStore`, saves backups of updated files, and records the change list on the job.

### 5. Degrade path

If extraction fails permanently: write the M3-style source note with `status: needs-review`, a `> [!warning]` callout saying the AI step failed, and no concept notes. Mark the job DONE-with-warning (not FAILED: the content is saved) and tell yourself on Telegram.

### 6. Undo button

On the final status message: **↩️ Undo**. Callback `undo:<jobId>` → move created files to `.trash/`, remove lines containing the source link from bot sections of updated files, mark the job `UNDONE`, edit the message.

### 7. Evaluate before trusting (lesson 07-03)

Run your 3–4 golden posts. Score: valid JSON, faithful, useful, time. Iterate the prompt (one change at a time, versioned files) until you'd happily keep the notes.

### 8. Tests

- `KnowledgeService` with `FakeLlm`: valid first time; repaired on second; fails twice → exception; truncated (`finish_reason: length`) → failure.
- `NoteWriter.plan`: golden files for a new post; **idempotency test** (plan twice → second adds nothing to concepts/topics); user text outside markers preserved; missing markers → section appended.
- Undo: created files moved, bullets removed, your own lines untouched.

## Troubleshooting

| Symptom | Likely cause | Fix |
|---|---|---|
| Ideas too vague or too many | Prompt rules not strict enough | Sharpen atomicity rule; add a short example (07-05) |
| Invented ideas | No "fewer is better" rule; temperature too high | Rules 1 and 3; temperature ≤ 0.3; evidence check |
| Many near-duplicate concepts | Only exact matching so far | Expected until M5 — note examples for later |
| JSON truncated | `max_tokens` too low, or input too long | Raise the limit; chunk long input |
| A concept name with `#` or `/` became a weird file | Validation missed it | Tighten `problems()`; always `safeFileName` |
| Your edits disappeared | Writer touched text outside markers | That's a bug — reproduce in a golden test first, then fix |

## Try it

1. Build steps 1–8.
2. Process your golden posts and five new ones. Read every note on your phone (sync isn't automatic until M5 — copy the test vault or use desktop Obsidian for now).
3. Run the idempotency acceptance test by hand: Retry a finished job and diff the vault before and after (`diff -r`).
4. Write three paragraphs in your own words in a concept note, reprocess a post that touches it, and confirm your text is untouched.
5. Lab log (include your prompt-evaluation table) + tag `m4`.

## Check yourself

**Q:** Why checkpoint the LLM result before writing notes?

**A:** If note writing fails (disk, a bug, a sync conflict), the retry can reuse the validated LLM output instead of calling the model again — saving quota and time and keeping results consistent.

**Q:** What makes reprocessing a post safe for concept and topic notes?

**A:** `ensureLine` inserts a bullet only if the section doesn't already contain the source link (or concept link) key, so a second run adds nothing.

**Q:** Why is a failed extraction "done with a warning" rather than a failed job?

**A:** The post's content (caption, slide text) is still saved in a source note marked for review. Nothing is lost; only the AI enrichment is missing, which you can do by hand or retry later.

**Q:** Why evaluate on golden posts before using the bot on everything?

**A:** To find prompt and model problems on known examples, measure improvements, and avoid filling your vault with low-quality notes you'd later have to clean up.

## Go deeper

- [Gemini API: Structured output](https://ai.google.dev/gemini-api/docs/structured-output) — schema details if your provider is Gemini.
- [Ollama: Structured outputs](https://ollama.com/blog/structured-outputs) — schema details for the local fallback.
