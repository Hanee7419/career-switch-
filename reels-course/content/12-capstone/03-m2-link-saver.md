---
id: 12-03
title: "Milestone 2: a link saver that writes source notes"
minutes: 120
summary: Turn shared links into jobs and jobs into notes — parse and normalise Instagram links, enqueue idempotently, a database-backed worker, fetch caption and author metadata, and write a first source note atomically into your test vault, with a live status message.
keywords: milestone link saver instagram links shortcode enqueue on conflict job worker claim metadata yt-dlp -J gallery-dl caption author source note template atomic write test vault status message edit
---

Now the bot does something useful: share a post or reel and a **source note** appears in your test vault with the link, author, date and caption. No slides or AI yet — but the backbone (jobs, worker, metadata, note writing) is complete, and every later milestone just adds stages.

## What you'll build

```flow
Shared link -> InstagramLinks.parse -> jobs.enqueue | ON CONFLICT DO NOTHING -> "Got it ⏳" -> JobWorker claims -> Metadata | caption, author, date -> NoteWriter | source note -> Edit status: "✅ Saved"
```

## Acceptance criteria

- [ ] Sharing a post link creates `Sources/YYYY-MM-DD <caption-based title>.md` with correct properties and the caption in a collapsed quote.
- [ ] Sharing a reel link works the same way.
- [ ] Sharing the **same** post again replies "Already saved that one 👍" and creates nothing new.
- [ ] A message with three links creates three jobs.
- [ ] A non-Instagram link gets a friendly "I only understand Instagram posts and reels for now".
- [ ] One status message per job, edited from "⏳ Queued" to "✅ Saved: <title>".
- [ ] Kill the bot mid-job; after restart the job completes (lesson 11-02's recovery).

## Build steps

### 1. Links (lesson 05-01)

`InstagramLinks.parse` with the parameterised test table, including every real link shape you've collected.

### 2. The jobs table and repository (lessons 03-05, 11-02)

`jobs` with `UNIQUE(shortcode)`, plus `status_message_id`. Implement `enqueue` (returns whether new), `claimNext` (compare-and-set), `markDone`, `scheduleRetry`, `markFailed`, and `recoverStuckJobs` on startup.

### 3. The handler enqueues

In `UpdateHandler`, replace the echo: extract URLs (lesson 04-03), parse, enqueue each, reply per link. Store the reply's `message_id` as the job's status message.

### 4. Metadata without a full download

For a title and caption you don't need the media yet. yt-dlp can print metadata without downloading — for reels and often for posts:

```java
ProcessResult r = runner.run(List.of(props.tools().ytDlp(), "-J", "--no-warnings",
        "--cookies", props.instagram().cookiesFile().toString(), post.canonicalUrl()),
        workDir, Duration.ofMinutes(2));
JsonNode info = json.readTree(r.output());     // for big output, write to a file first (lesson 02-07)
String caption = info.path("description").asString("");
String author  = info.path("uploader").asString(info.path("channel").asString(""));
Instant posted = Instant.ofEpochSecond(info.path("timestamp").asLong(0));
```

If yt-dlp can't handle an image post, fall back to `gallery-dl --dump-json` (prints metadata) or `gallery-dl --write-metadata --no-download`. Classify failures with the patterns from lesson 05-04. Wrap the result in a small `PostMetadata` record.

### 5. The source note (lessons 08-03, 08-05, 08-06)

Title for now: the first line of the cleaned caption (lesson 06-06), shortened to ~70 characters at a word boundary — the LLM will write better titles in M4. Render the source template with:

- frontmatter: `type, platform, kind, url, shortcode, author, posted, saved, tags (hashtags from the caption), status: new`;
- body: title heading, a "## My notes" section, and the caption in a collapsed `> [!quote]-` callout.

Write it through `VaultStore` → `LocalVaultStore` → `writeAtomically`, into the **test vault**. Record the note path on the job.

### 6. Status updates

The worker edits the status message at each stage ("📥 Fetching…", "📝 Writing…", "✅ Saved: …"), ignoring "message is not modified" (lesson 04-04). On failure: "❌ …" with the reason.

### 7. Tests

- Link parsing (table test).
- `enqueue` idempotency against a temp SQLite file.
- Title-from-caption: emoji, hashtags-only captions, very long first lines, empty captions ("Untitled post by @author").
- Golden-file test for the source note.
- An integration test with a fake metadata provider (lesson 11-04).

## Troubleshooting

| Symptom | Likely cause | Fix |
|---|---|---|
| `login required` / `401` in yt-dlp output | Cookies missing or expired | Re-export cookies (lesson 11-05) |
| JSON parse error on yt-dlp output | Warnings mixed into stdout, or output truncated by your runner | `--no-warnings`; write `-J` output to a file and read it |
| Note appears with a broken properties block | Unquoted YAML value | Use the quoting `frontmatter()` from lesson 08-03 |
| Two notes for the same post | Enqueue not idempotent, or note lookup by shortcode missing | `ON CONFLICT`; find existing note by shortcode |
| Hindi caption shows garbage | Reading process output with the wrong charset | Always `StandardCharsets.UTF_8` |

## Try it

1. Build steps 1–7.
2. Share ten real posts and reels. Open each note in Obsidian's reading view and fix anything ugly.
3. Pass every acceptance criterion, especially the duplicate and crash-recovery ones.
4. Run `sqlite3 bot.db "select shortcode, status, attempts, last_error from jobs"` and make sure the table tells a clear story.
5. Lab log + tag `m2`.

## Check yourself

**Q:** Why fetch metadata with `yt-dlp -J` in this milestone instead of downloading the media?

**A:** The note only needs caption, author and date so far. Fetching metadata without media is faster, uses less bandwidth and disk, and makes fewer requests to Instagram.

**Q:** Which two mechanisms make sharing the same post twice harmless?

**A:** The `UNIQUE(shortcode)` constraint with `ON CONFLICT DO NOTHING` on enqueue, and the note writer finding an existing source note by shortcode instead of creating a new one.

**Q:** Why write into the test vault at this stage?

**A:** The note writer is new and untested against real content; bugs could create duplicates or broken files. A throwaway vault makes those mistakes harmless.

**Q:** Why store the status message ID on the job?

**A:** So the worker — even after a restart — can keep editing the same message to show progress, instead of sending new messages (which aren't idempotent).

## Go deeper

- [yt-dlp README: output template and `-J`](https://github.com/yt-dlp/yt-dlp#output-template) — the metadata fields available.
- [gallery-dl: command-line options](https://github.com/mikf/gallery-dl/blob/master/docs/options.md) — `--dump-json` and metadata options.
