---
id: 12-07
title: "Milestone 6: spoken reels, transcribed"
minutes: 120
summary: Handle the second big content type — download reels with yt-dlp, probe for audio, transcribe with an API and a local fallback, OCR frames for silent text-on-screen reels, merge everything into the source text, and keep timestamps in the note.
keywords: milestone reels yt-dlp download ffprobe audio stream ffmpeg 16khz wav groq whisper whisper.cpp fallback transcript segments timestamps hallucination checks frames ocr on-screen text dedupe merge source text vocabulary prompt
---

Reels are the other half of what you save: someone explaining an idea in 60 seconds, or text flashing on screen over music. This milestone adds both paths, so any reel turns into the same kind of knowledge notes as a carousel.

## What you'll build

```flow
Reel job -> DOWNLOAD | yt-dlp → video.mp4 + info.json -> PROBE | audio? duration? -> TRANSCRIBE | API → whisper.cpp fallback -> FRAMES + OCR | if little speech -> MERGE | caption + transcript + on-screen text -> LLM + notes | as in M4/M5
```

## Acceptance criteria

- [ ] A talking reel produces a source note with a collapsed **Transcript** callout (with timestamps) and LLM ideas based on what was said.
- [ ] A Hindi/Hinglish reel produces English notes (your chosen strategy from lesson 06-04).
- [ ] A music-only reel with on-screen text produces ideas from the OCR'd frames, and **no** hallucinated transcript.
- [ ] When the transcription API is unavailable (wrong key, rate limit), the local whisper.cpp fallback is used and the job still succeeds.
- [ ] A long video (> 10 min) is handled by chunking (lesson 07-07) or politely capped with a note line saying so.
- [ ] Retrying after a failure in the LLM stage doesn't re-download or re-transcribe.

## Build steps

### 1. YtDlpDownloader (lesson 05-04)

`yt-dlp --cookies … --write-info-json -o "<work>/video.%(ext)s" <url>`; read `video.info.json` for caption (`description`), author, timestamp and duration. Register it for `PostKind.REEL`, and as the fallback for `/p/` posts that turn out to be videos.

### 2. Probe (lesson 05-05)

`ffprobe … -of json` → a `MediaInfo(hasAudio, durationSeconds)` record. Decide the path:

| Situation | Path |
|---|---|
| Audio present | Transcribe; also sample a few frames for on-screen text |
| No audio | Frames + OCR only |
| Duration > your cap (e.g. 20 min) | Process the first N minutes; note it |

### 3. Audio and transcription (lessons 05-05, 06-04, 06-05)

- `Media.audioForSpeech` → 16 kHz mono WAV; for the API, a compressed `.ogg` to stay under the upload limit.
- Vocabulary prompt: hashtags + key caption words + a few nearest concept names.
- `FallbackTranscriber` (Groq → whisper.cpp), `verbose_json` segments, drop segments with high `no_speech_prob`.
- **Hallucination checks**: very few words for the duration, one sentence repeated many times, or classic sign-off phrases on otherwise empty audio → treat the transcript as empty and rely on frames + caption.

### 4. Frames and on-screen text (lessons 05-05, 06-02, 06-06)

Scene-change frames (or one every 2 s), OCR each with the same `HybridOcr` (but skip the vision fallback for frames by default — too many calls), then **dedupe** near-identical lines with Jaccard ≥ 0.8.

### 5. Merge into SourceText

Extend `SourceText` with `transcript` (segments + plain text) and `onScreenText`. `render()` outputs sections in a fixed order: Caption, Transcript, On-screen text, Hashtags — the LLM sees the same shape every time.

### 6. Notes

The source note gets `kind: reel`, `duration`, and two collapsed callouts: **Transcript** (one line per segment: `[0:42] …`) and **On-screen text**. Evidence for ideas can now be timestamps ("at 0:42") — update the prompt's evidence rule.

### 7. Tests

- Path decision from `MediaInfo` (audio/no audio/too long).
- Hallucination detector on fixtures: a real transcript passes; a "Thanks for watching!"-only transcript of a 50-second reel fails.
- `FallbackTranscriber`: primary throws temporary → fallback used; primary throws permanent (bad file) → no fallback, error surfaces.
- Frame-text dedupe on your real fixture.

## Troubleshooting

| Symptom | Likely cause | Fix |
|---|---|---|
| Transcript is the music's lyrics | Speech detection weak on songs | Prefer frames + caption when `no_speech_prob` is high on most segments |
| Technical terms misheard | No vocabulary prompt | Build it from caption, hashtags and nearest concepts |
| `413` / file too large from the API | Uploading WAV | Upload compressed `.ogg`/`.mp3` |
| whisper.cpp very slow | Large model on a small CPU | Use `small` or `base`; set `-t` to the number of cores |
| Frames OCR returns hundreds of near-duplicates | Fixed-interval extraction | Scene-change extraction + Jaccard dedupe |

## Try it

1. Build steps 1–7.
2. Process five reels: English talk, Hinglish talk, music + on-screen text, a long video, and one with heavy background music. Check every note.
3. Break the API key on purpose and confirm the local fallback runs.
4. Kill the bot during the LLM stage of a reel job and confirm the retry skips download and transcription.
5. Lab log (include timing per stage for one reel) + tag `m6`.

## Check yourself

**Q:** Why probe the media before deciding how to extract text?

**A:** Whether there's an audio stream and how long the video is decide the path: transcribe, OCR frames, both, or cap processing. Probing avoids wasted work (like transcribing silence) and quota surprises.

**Q:** Why skip the vision-model fallback for video frames by default?

**A:** A reel can produce dozens of frames; sending each to a cloud vision model would quickly exhaust free-tier quotas and slow the job. Tesseract plus deduplication is usually enough for on-screen text.

**Q:** How does the bot avoid storing a hallucinated transcript?

**A:** It drops segments with a high no-speech probability and runs checks — too few words for the duration, repeated sentences, typical sign-off phrases — treating a suspicious transcript as empty and relying on frames and the caption instead.

**Q:** Why render `SourceText` sections in a fixed order for the LLM?

**A:** A consistent structure makes the model's job easier and its output more predictable, and it lets the prompt refer to sections (like timestamps in the Transcript) reliably.

## Go deeper

- [yt-dlp README](https://github.com/yt-dlp/yt-dlp) — format selection and info JSON fields.
- [whisper.cpp](https://github.com/ggml-org/whisper.cpp) — performance tips for CPUs.
