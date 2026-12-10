---
id: 06-05
title: "Running Whisper: locally with whisper.cpp, or through a free API"
minutes: 45
summary: Build whisper.cpp and transcribe on your own CPU, call Groq's Whisper API from curl and Java (multipart upload), compare speed, quality, limits and privacy, and hide both behind one Transcriber interface.
keywords: whisper.cpp cmake ggml model download whisper-cli threads output txt srt json groq api audio transcriptions whisper-large-v3-turbo verbose_json multipart restclient filesystemresource rate limit 25 mb transcriber interface fallback
---

You know how Whisper works. Now run it — two ways, because each wins in different situations:

- **whisper.cpp** — a fast C++ port of Whisper that runs on an ordinary CPU (including the Arm CPU of an Oracle free VM). Private, no quota.
- **A hosted API** — e.g. **Groq**, which offers Whisper models on a free tier through an OpenAI-compatible endpoint. Very fast and very accurate (large models), but with quotas and your audio leaves your machine.

## Option 1: whisper.cpp on your machine

### Build it

```bash
sudo apt install -y build-essential cmake git
git clone https://github.com/ggml-org/whisper.cpp.git ~/tools/whisper.cpp
cd ~/tools/whisper.cpp
cmake -B build
cmake --build build -j --config Release
ls build/bin/            # whisper-cli is the main program
```

### Get a model

```bash
sh ./models/download-ggml-model.sh small        # or base, base.en, medium …
ls -lh models/ggml-small.bin
```

Approximate memory needed while running (from the project's README) — useful for sizing your server:

| Model | Disk | RAM |
|---|---|---|
| tiny | ~75 MB | ~270 MB |
| base | ~140 MB | ~390 MB |
| small | ~470 MB | ~850 MB |
| medium | ~1.5 GB | ~2.1 GB |
| large | ~2.9 GB | ~3.9 GB |

### Transcribe

```bash
./build/bin/whisper-cli \
  -m models/ggml-small.bin \
  -f /tmp/job-DCxYz12AbCd/audio.wav \
  -l auto \
  -t 4 \
  --prompt "Spring Boot, @Transactional, JPA, Hibernate" \
  -otxt -osrt -of /tmp/job-DCxYz12AbCd/transcript
```

| Flag | Meaning |
|---|---|
| `-m` | Model file |
| `-f` | Input audio — 16 kHz mono WAV (lesson 05-05) |
| `-l auto` / `-l hi` / `-l en` | Detect language, or force it |
| `-tr` | Translate to English |
| `-t 4` | CPU threads to use |
| `--prompt` | Vocabulary hint (lesson 06-04) |
| `-otxt -osrt -oj` | Write `.txt`, `.srt` and/or `.json` output |
| `-of path` | Output file path **without** extension |

Result: `transcript.txt` (plain text) and `transcript.srt` (timestamped). Time it with `time` in front of the command. On a 4-core CPU, `small` typically transcribes a 1-minute reel in well under a minute — fine for a personal bot.

> [!tip] Install it where the bot can find it
> Configure the absolute paths of `whisper-cli` and the model file in `application.yml` (`bot.tools.whisper-cli`, `bot.whisper.model`). Remember lesson 02-07: services don't share your terminal's PATH.

## Option 2: Groq's Whisper API

Create a free account at Groq's console and an API key. The endpoint is **OpenAI-compatible**, so the same request shape works with several providers.

```bash
curl -s https://api.groq.com/openai/v1/audio/transcriptions \
  -H "Authorization: Bearer ${GROQ_API_KEY}" \
  -F "file=@/tmp/job-DCxYz12AbCd/audio.ogg" \
  -F "model=whisper-large-v3-turbo" \
  -F "response_format=verbose_json" \
  -F "language=en" \
  -F "prompt=Spring Boot, @Transactional, JPA, Hibernate" | jq '{text, language, duration, n: (.segments | length)}'
```

- `file` — the audio (a compressed `.ogg`/`.mp3` keeps uploads small; lesson 05-05).
- `model` — `whisper-large-v3-turbo` (fast) or `whisper-large-v3` (a bit more accurate).
- `response_format=verbose_json` — includes `segments` with timestamps and per-segment scores like `no_speech_prob` that help catch hallucinations.

Limits to respect: the free tier caps upload size (25 MB) and requests/audio per minute and per day — check the limits page in Groq's console for current numbers. A personal bot is well within them, but your code must handle `429` (lesson 01-04).

### From Java: a multipart upload with RestClient

```java
public Transcript transcribe(Path audio, String language, String prompt) {
    MultiValueMap<String, Object> form = new LinkedMultiValueMap<>();
    form.add("file", new FileSystemResource(audio));       // streamed from disk
    form.add("model", props.stt().model());                // e.g. whisper-large-v3-turbo
    form.add("response_format", "verbose_json");
    if (language != null) form.add("language", language);
    if (prompt != null && !prompt.isBlank()) form.add("prompt", prompt);

    JsonNode res = groq.post()
            .uri("/openai/v1/audio/transcriptions")
            .header("Authorization", "Bearer " + props.stt().apiKey())
            .contentType(MediaType.MULTIPART_FORM_DATA)
            .body(form)
            .retrieve()
            .body(JsonNode.class);

    List<Segment> segments = new ArrayList<>();
    for (JsonNode s : res.path("segments")) {
        if (s.path("no_speech_prob").asDouble(0) > 0.8) continue;      // probably not speech
        segments.add(new Segment(s.path("start").asDouble(), s.path("end").asDouble(), s.path("text").asString("").strip()));
    }
    return new Transcript(res.path("language").asString(""), segments);
}

public record Segment(double start, double end, String text) { }
public record Transcript(String language, List<Segment> segments) {
    public String plainText() { return segments.stream().map(Segment::text).collect(Collectors.joining(" ")); }
}
```

Spring sends a `MultiValueMap` with a `Resource` as **multipart form data** — the Java equivalent of curl's `-F` flags.

## Which one?

| | whisper.cpp (local) | Groq API |
|---|---|---|
| Cost | Free | Free tier, then paid |
| Speed | Seconds to a minute per reel on CPU | A second or two |
| Accuracy | Good with `small`/`medium` | Excellent (large-v3 / turbo) |
| Privacy | Audio never leaves your machine | Audio sent to the provider |
| Limits | Your CPU and RAM | Size, per-minute and per-day quotas |
| Breaks when | Model files missing, CPU overloaded | Network down, quota hit, API changes |

A robust bot uses **both**: the API as the default for quality and speed, whisper.cpp as the **fallback** when the API is rate-limited or down — or the other way round if privacy matters more to you.

```java
public interface Transcriber { Transcript transcribe(Path audio, String language, String prompt); }

@Component @Primary
public class FallbackTranscriber implements Transcriber {
    private final GroqTranscriber primary;
    private final WhisperCppTranscriber fallback;
    // constructor …
    public Transcript transcribe(Path audio, String language, String prompt) {
        try {
            return primary.transcribe(audio, language, prompt);
        } catch (TemporaryFailureException | ResourceAccessException e) {
            log.warn("Transcription API unavailable ({}), using local whisper.cpp", e.getMessage());
            return fallback.transcribe(audio, language, prompt);
        }
    }
}
```

## Try it

1. Build whisper.cpp, download `base` and `small`, and transcribe your clear-English reel with each. Time both with `time` and compare accuracy.
2. Transcribe your Hindi/Hinglish reel twice: once with `-l hi`, once with `-l hi -tr`. Compare the two outputs.
3. Transcribe your music-only reel and look for hallucinated text.
4. Create a Groq API key and run the curl request on the same reels. Compare speed and quality with whisper.cpp, and look at `no_speech_prob` for the music-only reel.
5. Implement `Transcriber` with both implementations and the fallback. Test the fallback by giving the API client a wrong key.

## Check yourself

**Q:** Why is `response_format=verbose_json` more useful than plain text?

**A:** It returns segments with start/end timestamps and per-segment scores such as `no_speech_prob`, so the bot can keep timestamps for the note and drop segments that are probably not speech (hallucinations).

**Q:** What does Spring send when the request body is a `MultiValueMap` containing a `FileSystemResource`?

**A:** A `multipart/form-data` request: each map entry becomes a form part, and the resource is streamed as a file part — the same as curl's `-F` options.

**Q:** Give one reason to prefer whisper.cpp and one reason to prefer the API.

**A:** whisper.cpp keeps audio private and has no quota; the API is much faster and uses larger, more accurate models.

**Q:** Why combine them with a fallback?

**A:** Each fails differently — the API through quotas or outages, local through slowness or resource limits. A fallback keeps transcription working when the primary option is unavailable.

## Go deeper

- [whisper.cpp on GitHub](https://github.com/ggml-org/whisper.cpp) — build options, models and every CLI flag.
- [Groq docs: Speech to text](https://console.groq.com/docs/speech-to-text) — models, parameters and limits.
