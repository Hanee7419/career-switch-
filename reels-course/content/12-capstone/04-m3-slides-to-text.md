---
id: 12-04
title: "Milestone 3: carousel slides turned into text"
minutes: 120
summary: Add the first real extraction path — download every slide with gallery-dl, convert and preprocess images, OCR with Tesseract (best of several tries), fall back to a vision model for hard slides, clean the text, and put it in the source note — with checkpoints so retries resume.
keywords: milestone carousel slides gallery-dl download webp png preprocessing tesseract best of psm vision fallback text cleaning repeated lines source text stage checkpoints source note slide text golden slides cer
---

Carousels are where the densest knowledge lives. In this milestone the bot downloads every slide, reads the text out of each, cleans it, and writes it into the source note — so your notes finally contain the *content* of the post, not just its caption.

## What you'll build

```flow
Job -> DOWNLOAD | gallery-dl → 01.jpg … 10.webp + metadata -> PREPARE | to PNG, greyscale, upscale, invert -> OCR | Tesseract best-of, vision fallback -> CLEAN | repeated lines, joins -> Source note | slide text section
```

## Acceptance criteria

- [ ] A 10-slide carousel produces a source note with a collapsed **Slide text** callout containing every slide, marked `--- Slide N ---`, in order.
- [ ] The creator's handle, page counters and "swipe" badges are gone from the slide text.
- [ ] White-on-dark slides read as well as normal ones (check with your golden slides: CER within a few points).
- [ ] A slide Tesseract can't read (low confidence) is sent to the vision model, and the log says so.
- [ ] If the vision call fails, the slide keeps its OCR text — the job doesn't fail.
- [ ] If the job fails after DOWNLOAD (e.g. you stop the bot), the retry **reuses** the downloaded slides (check the log: "Stage DOWNLOAD already done").
- [ ] The job's work folder is cleaned up after success.

## Build steps

### 1. Work folders that survive restarts

Use `/var/lib/reelsbot/work/<shortcode>/` (on your laptop, a folder in your project's `work/`, git-ignored) instead of `/tmp`, so checkpointed downloads survive a restart (lesson 11-02). Delete it when the job is `DONE`; a housekeeping task deletes leftovers older than 3 days.

### 2. GalleryDlDownloader (lesson 05-04)

The `-D`, `-f "{num:>02}.{extension}"`, `--write-metadata`, `--cookies` command; list media files sorted by name; read caption/author/date from the first metadata file; `classify()` failures. Register it as the `Downloader` for `PostKind.POST`. If a post turns out to be a **single video**, record that in `DownloadedPost` so M6 can handle it.

### 3. Stage checkpoints (lesson 11-02)

The `job_stages` table and the `stage()` helper. DOWNLOAD's checkpoint stores the file list (relative names) and metadata; EXTRACT's stores the cleaned `SourceText`.

### 4. Image preparation (lessons 05-05, 06-02)

`Media.toPng` (ffmpeg, for WebP/HEIC) and the Java `greyscale`, `scale`, `meanBrightness`, `invert` helpers. Write prepared images next to the originals (`01.prep.png`).

### 5. OCR (lessons 06-01 – 06-03)

- `TesseractOcr` using TSV output written to a file, returning `OcrResult(text, meanConfidence, words)`.
- `bestOf(slide)`: try PSM 3, 4 and 11 on original and prepared images; keep the most confident result with at least a few words.
- `HybridOcr`: Tesseract first; if confidence < 70 or very few words, call `VisionOcr` with the transcription prompt; on any vision failure, keep the Tesseract text.
- Run slides concurrently with a virtual-thread executor (lesson 02-08), but **call the vision model one slide at a time** to respect free-tier per-minute limits.

### 6. Cleaning (lesson 06-06)

Normalise → remove repeated lines across slides → noise patterns → join broken lines. Produce a `SourceText` record with `caption`, `slides` (list), `hashtags`, and a `render()` method that prints the structured text with section headings.

### 7. The source note grows

Add a collapsed `> [!quote]- Slide text` callout below the caption callout. Every line must start with `> ` — write a helper `quoteBlock(String)` that prefixes each line, so slide text can't break out of the callout (lesson 08-01).

### 8. Tests

- `removeRepeatedLines` on your real carousel OCR fixture.
- `HybridOcr` with fake engines: high confidence → no vision call; low confidence → vision called; vision throws → OCR text kept.
- CER on your golden slides as a **report** test (prints the table; fails only if the average gets much worse than your recorded baseline).
- The checkpoint reuse behaviour with a fake downloader that counts calls.

## Troubleshooting

| Symptom | Likely cause | Fix |
|---|---|---|
| `ImageIO.read` returns null | It's a WebP/HEIC | Convert with ffmpeg first |
| OCR text in random order | Wrong PSM for the layout | Best-of selection; try PSM 4 |
| Code snippets mangled | OCR "fixing" symbols, or Markdown formatting them | Keep slide text in a quote callout; consider vision for code-heavy slides |
| Vision call returns 429 | Too many calls per minute | One at a time with a small pause; hybrid only for hard slides |
| Disk filling up | Work folders not cleaned | Clean on DONE; housekeeping for leftovers |

## Try it

1. Build steps 1–8.
2. Run ten real carousels of different styles. For each, glance at the slide text in Obsidian and note the worst problem.
3. Compute CER on your golden slides with your final pipeline and record the baseline in your lab log.
4. Stop the bot right after a download finishes; restart and confirm the download stage is reused.
5. Lab log + tag `m3`.

## Check yourself

**Q:** Why move work folders out of `/tmp` in this milestone?

**A:** Checkpoints store downloaded file names so retries can reuse them. `/tmp` (especially systemd's `PrivateTmp`) can be cleared on restart, which would break that reuse. A folder under the bot's data directory survives restarts.

**Q:** Why run OCR on slides concurrently but call the vision model one at a time?

**A:** Local Tesseract runs are independent and bounded by your CPU, so concurrency speeds them up. Vision calls hit a free API with per-minute limits, so sending them in parallel would trigger rate limiting.

**Q:** Why must every line of slide text start with `> ` inside the callout?

**A:** A callout continues only while lines start with `>`. A line without it ends the callout, and raw slide text (with `#`, `---` or `|`) could then break the note's structure.

**Q:** What should happen when the vision model fails for a low-confidence slide?

**A:** Keep the Tesseract text for that slide and continue. A fallback that fails must not fail the whole job.

## Go deeper

- [gallery-dl configuration](https://github.com/mikf/gallery-dl/blob/master/docs/configuration.rst) — per-site options, including Instagram.
- [Tesseract: Improving the quality of the output](https://tesseract-ocr.github.io/tessdoc/ImproveQuality.html) — revisit after your first ten carousels.
