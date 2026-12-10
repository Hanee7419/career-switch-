---
id: 12-06
title: "Milestone 5: linked ideas, on your phone"
minutes: 120
summary: Make the vault genuinely connected and portable — concept matching with aliases and embeddings, nearest concepts in the prompt, a merge button for borderline cases, then Remotely Save + Dropbox so notes reach your iPhone, and the switch from the test vault to your real one.
keywords: milestone entity resolution aliases embeddings cosine similarity nearest concepts merge button human in the loop remotely save dropbox iphone first sync real vault backup switch case insensitive
---

After M4, a new post creates concepts — sometimes duplicates of ones you already have. M5 fixes that, so each new idea lands *on* existing knowledge, and then puts the whole vault on your phone. This is the milestone where the project starts to feel like what you imagined at the very beginning.

## What you'll build

```flow
New idea -> key / alias match? -> embedding nearest ≥ 0.90? -> LLM chose an existing name? -> 0.75–0.90 → ask with a button -> else new concept
Vault on desktop -> Remotely Save -> Dropbox -> Remotely Save on iPhone
```

## Acceptance criteria

- [ ] Sharing three posts about the same idea, worded differently, produces **one** concept note with three insight bullets.
- [ ] A borderline match (score between your thresholds) asks you with **Merge / Keep separate** buttons; choosing Merge adds the new name to the concept's `aliases`.
- [ ] The next post using that alias matches automatically, without asking.
- [ ] The prompt's EXISTING CONCEPTS list contains at most ~30 nearest concepts, not the whole vault.
- [ ] A new note written by the bot appears on your iPhone after opening Obsidian there.
- [ ] An edit you make on the phone reaches the desktop, and the bot's next update to that note keeps your edit.
- [ ] The bot now writes to your **real** vault — after a backup.

## Build steps

### 1. The concept index (lesson 07-08)

A `concepts` table (or in-memory index rebuilt at startup and after each write): note path, title, `conceptKey(title)`, aliases and their keys. Rebuild by scanning `Concepts/` and reading each note's `aliases` property.

### 2. Embeddings

- `EmbeddingClient` interface; an implementation using Ollama's `/api/embed` (or a cloud embeddings endpoint).
- `concept_vectors` table; embed `title + aliases + first sentence` for every concept; re-embed when a note's text changes.
- `nearest(vector, k)` by brute-force cosine.

Pick thresholds from **your** data: embed 20–30 of your concepts, look at the scores of pairs you consider the same and different, and choose (start near 0.90 / 0.75).

### 3. Matching in the pipeline

Before calling the LLM: embed the source text (or its caption + first slides) and fetch the top 30 nearest concepts → EXISTING CONCEPTS in the prompt. After the LLM: for each idea, run the decision chain above. Record the decision and score in the log (and the job's stage data) so you can tune later.

### 4. The merge button (lessons 04-05, 07-08)

For borderline ideas, finish the job with the idea **held**: send "🤔 '<new>' looks like your note '<existing>' (0.84) — [Merge] [Keep separate]". Callback data: `merge:<jobId>:<ideaIndex>` / `keep:<jobId>:<ideaIndex>`. On Merge: add the insight to the existing concept and the new name to its `aliases` (surgical frontmatter edit — lesson 08-06). On Keep: create the new concept. Store held ideas in `job_stages` so the buttons work after a restart.

### 5. Sync (lessons 09-01, 09-02)

- Back up your **real** vault.
- Install Remotely Save on desktop and iPhone, connect Dropbox, ignore `workspace*.json`, encryption **off** (lesson 09-02), auto-sync every 5 minutes, sync on startup.
- Do the safe first sync.

### 6. Switch to the real vault

- Point `bot.vault.path` at the real vault in your `dev` profile.
- Create `Sources/`, `Concepts/`, `Topics/` there (or map them to your existing structure).
- Add your topic list from lesson 08-05 as topic notes.
- Process three posts and inspect everything before sharing more.

### 7. Tests

- Matching decisions with fake vectors: ≥ 0.90 merges, 0.75–0.90 asks, below creates.
- Merge adds an alias without touching other frontmatter lines.
- Case-insensitivity: an idea "spring proxies" matches the note "Spring Proxies" (lesson 09-01).

## Troubleshooting

| Symptom | Likely cause | Fix |
|---|---|---|
| Everything matches everything | Thresholds too low, or embedding only short titles | Raise thresholds; embed title + first sentence |
| Obvious duplicates not caught | Thresholds too high; aliases not indexed | Lower slightly; index alias keys |
| Similarity scores look random | Vectors from different models mixed | Re-embed everything with one model |
| Notes don't reach the phone | Desktop Obsidian closed, or auto-sync off | Keep Obsidian open on desktop; check plugin settings |
| Conflict copies appearing | Editing the same note on both devices before syncing | Sync before editing; the bot's small edits help |

## Try it

1. Build steps 1–7.
2. Share three posts on one idea with different wording and check you get one concept with three insights.
3. Trigger a merge question and answer it both ways (on different ideas).
4. Complete the phone round trip: bot note → phone; phone edit → desktop; bot update keeps your edit.
5. Lab log (with your threshold choices and why) + tag `m5`.

## Check yourself

**Q:** Why send only the ~30 nearest concepts to the LLM instead of all of them?

**A:** A long list wastes tokens and makes the model's choice harder and less reliable. Retrieving the nearest concepts by embedding gives it the most relevant candidates in a short list.

**Q:** Why do borderline matches go to you instead of being decided automatically?

**A:** In that score range the system is genuinely unsure; a wrong merge mixes different ideas, and a wrong split duplicates notes. A one-tap human decision is cheap, and saving it as an alias teaches the system for next time.

**Q:** Why must the bot's notes be checked on your real vault only after a backup?

**A:** The writer now touches files you care about. A backup makes any bug recoverable.

**Q:** What still has to be running for notes to reach your phone in this milestone, and which milestone removes that requirement?

**A:** Obsidian desktop with Remotely Save on the machine where the bot writes. M8 moves the bot to a server that writes to Dropbox directly (or via rclone).

## Go deeper

- [Remotely Save](https://github.com/remotely-save/remotely-save) — re-check settings for your installed version.
- [Ollama: Embedding models](https://ollama.com/blog/embedding-models) — local embeddings.
