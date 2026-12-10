---
id: 05-05
title: "Media basics: images, video, audio and ffmpeg"
minutes: 40
summary: What's inside the files you download — image formats, video containers vs codecs, audio sample rates and channels — inspecting them with ffprobe, and the five ffmpeg commands the bot needs.
keywords: jpeg png webp heic mp4 container codec h264 aac stream bitrate resolution frame rate sample rate channels mono stereo ffprobe ffmpeg extract audio 16khz wav frames fps scene detection scale convert webp png
---

Downloads give you files: JPEGs and WebPs for slides, MP4s for reels. The next stage — extracting text — needs those files in particular shapes: images that OCR reads well, audio that Whisper accepts. **ffmpeg** is the universal tool for converting between them, and it's much less intimidating once you know what a media file actually contains.

## Images

| Format | Compression | Notes for this bot |
|---|---|---|
| **JPEG** (`.jpg`) | Lossy | Most Instagram images. Heavy compression creates "artifacts" around text edges that hurt OCR |
| **PNG** | Lossless | Ideal input for OCR; bigger files |
| **WebP** | Lossy or lossless | Instagram serves many images as WebP. Convert to PNG before OCR to be safe |
| **HEIC** | Lossy | iPhone photos/screenshots; convert before processing |

Two numbers matter for OCR: **resolution** (pixels wide × high — Instagram posts are typically 1080 px wide) and **text size in pixels**. Small text in a 1080 px image may be only 15–20 px tall, which is why upscaling sometimes helps OCR (lesson 06-02).

## Video files: containers, streams and codecs

A video file is a **container** (like a zip) holding several **streams**:

```flow
MP4 container -> Video stream | H.264, 1080×1920, 30 fps -> Audio stream | AAC, 44.1 kHz, stereo -> Metadata | duration, rotation
```

- The **container** (`.mp4`, `.webm`, `.mov`) defines how streams are packaged.
- Each stream has a **codec** — the compression method: H.264/H.265/VP9/AV1 for video, AAC/Opus/MP3 for audio.

Conversions often only need to touch one stream: "extract the audio" means *copy out* (or convert) the audio stream and ignore video.

### Audio vocabulary

- **Sample rate** — how many times per second the sound wave is measured: 44,100 Hz (CD quality) or 48,000 Hz are typical for reels. Speech recognition models like **Whisper work at 16,000 Hz** — higher rates add nothing for speech and just make files bigger.
- **Channels** — stereo (2) or mono (1). Speech recognition needs mono.
- **Bit depth / format** — `pcm_s16le` is uncompressed 16-bit WAV, the format Whisper tools expect.
- **Bitrate** — data per second (e.g. 128 kbps). Compressed formats trade size for quality.

## Look before you convert: ffprobe

```bash
ffprobe -v error -show_entries format=duration:stream=codec_type,codec_name,width,height,sample_rate,channels \
        -of json video.mp4 | jq .
```

```json
{
  "streams": [
    { "codec_name": "h264", "codec_type": "video", "width": 1080, "height": 1920 },
    { "codec_name": "aac",  "codec_type": "audio", "sample_rate": "44100", "channels": 2 }
  ],
  "format": { "duration": "47.533333" }
}
```

This tells the bot useful facts **before** heavy work: Is there an audio stream at all? (Many reels are music-only or silent with on-screen text.) How long is it? (A 10-minute video might exceed a free transcription limit.)

## The five ffmpeg commands your bot needs

ffmpeg's general shape is: `ffmpeg [input options] -i INPUT [output options] OUTPUT`. Always add `-y` (overwrite without asking — no human is there to answer) and `-hide_banner -loglevel error` (quiet output).

### 1. Audio for Whisper

```bash
ffmpeg -y -hide_banner -loglevel error -i video.mp4 -vn -ac 1 -ar 16000 -c:a pcm_s16le audio.wav
```

| Flag | Meaning |
|---|---|
| `-vn` | No video in the output |
| `-ac 1` | 1 audio channel (mono) |
| `-ar 16000` | Resample to 16 kHz |
| `-c:a pcm_s16le` | Encode audio as 16-bit PCM WAV |

A 1-minute reel becomes a ~1.9 MB WAV — small and exactly what speech-to-text wants.

### 2. Compressed audio for an API upload

Free transcription APIs limit upload size (often 25 MB). For long videos, send compressed audio instead of WAV:

```bash
ffmpeg -y -hide_banner -loglevel error -i video.mp4 -vn -ac 1 -ar 16000 -c:a libopus -b:a 24k audio.ogg
```

At 24 kbps, an hour of speech is about 11 MB.

### 3. Frames from reels with on-screen text

Many "talking head" reels are silent with captions burned into the video, or explain things with text overlays. Grab a frame every 2 seconds and OCR them:

```bash
mkdir -p frames
ffmpeg -y -hide_banner -loglevel error -i video.mp4 -vf fps=1/2 frames/%03d.png
```

A 60-second reel → 30 PNGs. Many will be near-duplicates; you'll deduplicate their OCR text (lesson 06-06). A smarter variant grabs a frame only when the picture changes a lot (scene detection):

```bash
ffmpeg -y -hide_banner -loglevel error -i video.mp4 -vf "select='gt(scene,0.3)'" -vsync vfr frames/%03d.png
```

(`-vsync vfr` keeps only the selected frames instead of duplicating them to fill time; newer ffmpeg versions also accept the newer spelling `-fps_mode vfr`.)

### 4. WebP (or HEIC) → PNG

```bash
ffmpeg -y -hide_banner -loglevel error -i 03.webp 03.png
```

### 5. Upscale for small text

```bash
ffmpeg -y -hide_banner -loglevel error -i 01.png -vf "scale=iw*2:ih*2:flags=lanczos" 01@2x.png
```

`iw`/`ih` are the input width/height; `lanczos` is a sharp scaling filter. Doubling size often lifts OCR accuracy on small slide text.

## From Java

All five run through your `ProcessRunner` (lesson 02-07) with arguments as a list. Wrap them in a small service so the pipeline reads like a description:

```java
@Component
public class Media {
    private final ProcessRunner run;
    private final String ffmpeg;

    public Media(ProcessRunner run, BotProperties props) { this.run = run; this.ffmpeg = props.tools().ffmpeg(); }

    public Path audioForSpeech(Path video, Path workDir) {
        Path out = workDir.resolve("audio.wav");
        check(run.run(List.of(ffmpeg, "-y", "-hide_banner", "-loglevel", "error",
                "-i", video.toString(), "-vn", "-ac", "1", "-ar", "16000", "-c:a", "pcm_s16le", out.toString()),
                workDir, Duration.ofMinutes(3)), "extract audio");
        return out;
    }

    public List<Path> frames(Path video, Path workDir, int everySeconds) { … }
    public Path toPng(Path image, Path workDir) { … }

    private static void check(ProcessResult r, String what) {
        if (!r.ok()) throw new IllegalStateException("ffmpeg failed to " + what + ": " + r.output());
    }
}
```

## Disk and memory hygiene

- A reel is 5–100 MB; frames and WAVs add more. Keep everything inside the job's temp folder and **delete it after the job** (lesson 02-05).
- ffmpeg runs as a separate process with its own memory — it doesn't touch your JVM heap, but the machine still needs headroom (lesson 03-07).

## Try it

1. Run `ffprobe` (the JSON command above) on a reel you downloaded in lesson 05-04. Does it have audio? What sample rate and how many channels?
2. Extract 16 kHz mono WAV audio and check the result with `ffprobe`. Compare file sizes of the MP4 and the WAV.
3. Extract frames every 2 seconds from a reel with on-screen text, then try the scene-detection version. How many frames does each produce?
4. Convert a WebP slide to PNG and upscale it 2×. Open both and compare text sharpness.
5. Implement `Media.audioForSpeech` and `Media.frames` in Java and call them on your downloaded reel.

## Check yourself

**Q:** What's the difference between a container and a codec?

**A:** The container (MP4, WebM) is the file format that packages streams together with metadata. A codec (H.264, AAC, Opus) is the compression method used for an individual stream inside it.

**Q:** Why convert audio to 16 kHz mono before speech recognition?

**A:** Whisper-style models process 16 kHz mono audio. Extra channels and higher sample rates add nothing for speech and only make files bigger and slower to process or upload.

**Q:** A reel has no audio stream. What should the bot do?

**A:** Skip transcription and look for text elsewhere: OCR on extracted frames (on-screen text) plus the caption.

**Q:** Why pass `-y` to ffmpeg when running it from the bot?

**A:** Without it, ffmpeg asks interactively before overwriting an existing file and waits for an answer that never comes, so the process hangs until it times out.

## Go deeper

- [ffmpeg documentation](https://ffmpeg.org/documentation.html) — the full reference (dense, but complete).
- [ffprobe documentation](https://ffmpeg.org/ffprobe.html) — inspecting media.
- [ffmpeg filters: fps, scale, select](https://ffmpeg.org/ffmpeg-filters.html) — the filters used in this lesson.
