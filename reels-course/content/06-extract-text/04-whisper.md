---
id: 06-04
title: "Speech-to-text with Whisper: how it works and how to get good transcripts"
minutes: 40
summary: How a speech model turns audio into text, Whisper's model sizes and what they cost, language detection and translation for Hindi and Hinglish reels, timestamps, the "hallucination on silence" problem, and vocabulary hints.
keywords: speech to text asr whisper transformer spectrogram encoder decoder model sizes tiny base small medium large turbo english-only language detection translate hindi hinglish code switching timestamps segments srt vtt hallucination silence music vad prompt vocabulary
---

Many of the best reels are someone **talking**: a developer explaining a concept in 60 seconds. For those, the knowledge is in the audio, and you need **automatic speech recognition** (ASR) — speech-to-text. The open model that made this easy and free is OpenAI's **Whisper**.

## How a speech model works

```flow
Audio | 16 kHz mono -> Spectrogram | sound as an image of frequencies over time -> Encoder | understands the sound -> Decoder | writes text token by token -> Transcript + timestamps
```

1. The audio is cut into 30-second windows and turned into a **log-Mel spectrogram** — a picture showing which frequencies are loud at each moment. Speech has recognisable shapes in that picture.
2. An **encoder** (a transformer, the same family as LLMs) turns the spectrogram into an internal representation.
3. A **decoder** generates text one token at a time, like an LLM writing — which is why Whisper can also detect the language, translate, and add punctuation.

Whisper was trained on a huge amount of multilingual audio from the internet. That's why it handles accents, background noise and many languages well — and also why it sometimes produces text that sounds like YouTube boilerplate (more on that below).

## Model sizes: speed vs accuracy

Whisper comes in sizes. Bigger is more accurate and slower:

| Model | Parameters | Good for |
|---|---|---|
| `tiny` | ~39 M | Quick tests; poor accuracy |
| `base` | ~74 M | Clear English speech on weak hardware |
| `small` | ~244 M | A good default on a CPU server |
| `medium` | ~769 M | Better accuracy, notably slower on CPU |
| `large` (v3) | ~1.55 B | Best accuracy; really wants a GPU, or a cloud API |
| `turbo` | ~809 M | Close to large's accuracy, much faster — the usual choice on cloud APIs |

The smaller sizes also have English-only versions (`base.en`, `small.en`), which are a bit more accurate for English-only speech.

## Languages: detection, Hindi and Hinglish

Whisper **detects the language** from the first seconds of audio, or you can tell it (`language = "hi"`). Telling it is more reliable when you know.

Two tasks matter:

- **Transcribe** — write what was said, in the language it was said. Hindi speech → Devanagari text.
- **Translate** — write it **in English**, whatever the spoken language. Hindi speech → English text.

Many Indian creators speak **Hinglish** — switching between Hindi and English mid-sentence ("Agar aap Spring Boot use kar rahe ho, toh @Transactional ka ye mistake mat karna"). This "code-switching" is hard for every model. Practical options:

1. **Translate to English** — gives clean English for notes, though nuance can be lost.
2. **Transcribe** and let your LLM (Module 7) summarise into English — it handles mixed scripts well.
3. Keep both in the source note if you care about the original wording.

Try both on your own saved reels and decide from evidence — this is exactly what your lab log is for.

## Timestamps

Whisper outputs text in **segments** with start and end times:

```text
[00:00.000 --> 00:04.200]  Most people put @Transactional on private methods.
[00:04.200 --> 00:09.100]  It silently does nothing, and here's why.
```

As files, these become **SRT** or **VTT** subtitle formats. For notes, timestamps let you link back to the moment in the reel: "(explained at 0:42)". Keep them in the source note; the LLM usually only needs the plain text.

## The hallucination problem

Whisper sometimes produces text that was **never said** — especially during silence, music or noise. Classic examples are phrases like "Thanks for watching!" or "Subtitles by…", learned from internet videos that ended that way. A music-only reel can come back with confident nonsense.

Defences:

- **Check for speech first.** If ffprobe shows no audio stream, skip ASR. Some tools offer **VAD** (voice activity detection) to skip non-speech parts — enable it when available.
- **Use segment scores.** Detailed outputs include per-segment values like average log-probability and a "no speech" probability. Drop segments that are very likely non-speech.
- **Sanity-check the result.** A 60-second reel producing 3 words, or the same sentence repeated 10 times (another known failure), is suspicious. Flag it rather than trusting it.
- **Use the caption.** If the transcript disagrees wildly with the caption's topic, mention it in the note.

## Vocabulary hints with a prompt

Whisper accepts an optional **initial prompt** — text that primes it with words to expect. Technical terms are where it stumbles ("spring boot" → "spring boat", "Kafka" → "Kafta"). Give it a hint:

```text
Spring Boot, @Transactional, JPA, Hibernate, Kafka, Kubernetes, PostgreSQL, Redis, REST API, microservices
```

Better: build the prompt from the **caption and hashtags** of the post (they often name the topic), plus a few terms from your vault's concept list. It's a cheap, real accuracy boost.

> [!bot] In your bot
> The transcription stage takes: the audio file, a language hint (or auto), and a prompt built from the caption. It returns segments with timestamps plus a plain-text version. The plain text goes to the LLM; the timestamped segments go into the source note.

## Try it

1. Pick three reels: clear English speech, Hindi or Hinglish speech, and music-only or silent with on-screen text. Extract 16 kHz WAV audio from each (lesson 05-05).
2. Write down, before transcribing, what you expect from each — then compare after the next lesson, when you run Whisper.
3. Find two technical terms that appear in your English reel and write the vocabulary prompt you'd use.
4. In your notes, decide your Hinglish strategy (translate, transcribe+LLM, or both) and why.
5. List three checks your bot will use to detect a hallucinated transcript.

## Check yourself

**Q:** What's the difference between Whisper's "transcribe" and "translate" tasks?

**A:** Transcribe writes the speech in the language that was spoken (Hindi in Devanagari, for example). Translate outputs English text whatever language was spoken.

**Q:** Why can Whisper produce "Thanks for watching!" on a silent or music-only reel?

**A:** It generates text like a language model and was trained on internet videos where such phrases are common at the end. On audio with no speech, it can "hallucinate" those learned phrases instead of outputting nothing.

**Q:** How does an initial prompt improve transcripts of technical reels?

**A:** It primes the model with the vocabulary to expect, so technical terms and product names ("Spring Boot", "Kafka") are recognised correctly instead of being turned into similar-sounding common words.

**Q:** Which Whisper size is a sensible default on a CPU-only server, and why?

**A:** `small` (or `base` on weaker hardware): it gives decent accuracy at a speed a CPU can handle. Larger models are much slower without a GPU; for best accuracy, use a cloud API running `turbo` or `large`.

## Go deeper

- [Whisper on GitHub](https://github.com/openai/whisper) — model sizes, languages and the paper.
- [Robust Speech Recognition via Large-Scale Weak Supervision](https://arxiv.org/abs/2212.04356) — the Whisper paper, readable in parts.
