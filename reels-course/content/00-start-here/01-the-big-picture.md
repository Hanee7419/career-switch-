---
id: 00-01
title: What you're building, end to end
minutes: 25
summary: The whole system in one picture — every stage from "share" on Instagram to a linked note on your phone, and which module teaches each part.
keywords: overview architecture pipeline stages glossary
---

You scroll Instagram, find a carousel that explains something well — "7 Spring Boot annotations you misuse" — and tap **Save**. A month later you have 400 saved posts and you have read none of them again. The knowledge is *collected* but not *kept*.

The bot you will learn to build fixes that. You share a post or reel to a Telegram chat, and a minute later the ideas inside it are sitting in your Obsidian vault as proper notes: a summary, the key points, the source link, and links to other notes on the same topic. You open Obsidian on your phone and it's there.

This lesson is the map. Every later lesson zooms into one part of it, so come back here whenever you feel lost.

## What happens when you share one post

Here is the full journey of a single carousel post, in order:

```flow
Instagram app | you tap Share -> Telegram | message to your bot -> Your bot | receives the link -> Download | slides + caption -> Extract | OCR / speech-to-text -> Understand | LLM makes notes -> Write | Markdown files in the vault -> Sync | Dropbox -> Phone | Obsidian app
```

Let's walk through each stage slowly.

### 1. Capture: sharing to Telegram

Instagram has a share sheet. One of the targets is Telegram, and inside Telegram you pick your bot's chat. What arrives is just a **text message containing a link** like `https://www.instagram.com/p/DAbc123XyZ/?igsh=...`. Your bot never "sees" Instagram directly — it only receives that link.

Why Telegram? Because it gives you, for free, a chat interface on every device, push notifications, and a clean **Bot API** that any program can talk to over HTTPS. Building your own mobile app would take months; a Telegram bot takes an evening.

### 2. Receive: the bot gets the message

Telegram's servers hold your message until your program asks for it. Your program — a **Spring Boot** application written in Java — keeps asking "any new messages?" in a loop. This is called **long polling** (Module 4). When the answer contains your link, the bot starts working.

### 3. Parse: understand the link

The bot checks: is this an Instagram link at all? Is it a post (`/p/`), a reel (`/reel/`)? It strips tracking junk (`?igsh=...`) and pulls out the **shortcode** — the unique ID of the post (`DAbc123XyZ`). That shortcode becomes the post's identity everywhere: in the database, in file names, in "have I already processed this?" checks.

### 4. Download: get the actual content

Now the bot needs the slides (images), the caption (text) and, for reels, the video. Instagram has **no official API** for downloading other people's posts, so the bot calls open-source command-line tools such as `gallery-dl` or `yt-dlp`, using your login cookies. This is the most fragile stage of the whole system, and Module 5 is honest about why.

### 5. Extract: turn media into text

A slide is a picture of text. A talking reel is sound. Computers can't search pictures or sound, so the bot converts them:

- **OCR** (optical character recognition) reads text out of slide images.
- **Speech-to-text** (with a model called Whisper) turns a spoken reel into a transcript.

The result is messy raw text. Module 6 covers both and how to clean the output.

### 6. Understand: an LLM turns text into knowledge

Raw text isn't a good note. A **large language model** (LLM) reads the caption, slide text and transcript and returns structured data: a title, a one-paragraph summary, the key ideas, and which topics the ideas belong to. You ask for this as **JSON** so your Java code can read it reliably. Module 7 is all about doing this well — and about not trusting the model blindly.

### 7. Write: Markdown files in your vault

An Obsidian vault is just a **folder of Markdown files**. The bot writes:

- a **source note** for the post (link, author, date, summary, extracted text), and
- updates **concept notes** (one per idea, like "Spring @Transactional"), adding a line that links back to the source.

Links between notes use Obsidian's `[[double bracket]]` syntax. That's what makes your knowledge connected instead of a pile. Module 8 teaches the note design.

### 8. Sync: get the files to your phone

The files now exist on whatever machine runs the bot. To see them on your iPhone, something has to copy them. You'll learn how sync tools work, why Obsidian on iPhone is picky, and how to use **Remotely Save + Dropbox** (Module 9).

### 9. Run: keep it alive 24/7

If the bot runs on your laptop, it stops when you close the lid. So the last step is running it on a server — a free **Oracle Cloud** Linux VM — as a **systemd service** that restarts itself if it crashes (Module 10). Module 11 then makes it safe (only *you* can use it) and reliable (it survives crashes and retries failures).

## The architecture in one picture

Stages describe *time*. Architecture describes *parts*. Inside your Spring Boot app you will have a few small classes, each with one job:

```flow
TelegramPoller | asks Telegram for updates -> JobQueue | remembers work to do -> Pipeline | runs the stages in order
Downloader | calls gallery-dl / yt-dlp -> Extractor | OCR + Whisper -> KnowledgeService | calls the LLM -> NoteWriter | writes .md files
```

Keeping each job in its own class is what lets you test, replace and debug parts independently. If OCR is bad, you swap the `Extractor` for a vision model without touching anything else. That idea — **separation of concerns** — is the single most useful design habit in this project.

> [!analogy] Picture a small kitchen
> The poller is the waiter taking orders. The job queue is the ticket rail. The pipeline is the head chef calling out steps. The downloader, extractor and LLM client are cooks at their stations. The note writer plates the dish. Sync is the delivery rider. If the rider is late, you don't fire the chef — each role can fail and be fixed on its own.

## The decisions you'll make along the way

This course doesn't hand you one "right" design. It teaches you enough to choose. These are the big choices and the module that prepares you for each:

| Decision | Options | Where you learn it |
|---|---|---|
| How the bot hears about messages | Long polling vs webhooks | Module 4 |
| How to get media | `gallery-dl`, `yt-dlp`, `instaloader`, or a paid API | Module 5 |
| How to read slides | Tesseract OCR vs a vision LLM | Module 6 |
| Which language model | Local (Ollama) vs free cloud tier vs paid | Module 7 |
| How notes are organised | Source notes + concept notes + maps of content | Module 8 |
| How notes reach the phone | Remotely Save + Dropbox, Obsidian Sync, Git… | Module 9 |
| Where the bot runs | Your laptop, a home Linux box, a free cloud VM | Module 10 |

## Why this project is genuinely hard (and worth it)

Be ready for these, so they don't feel like failures when they happen:

- **Instagram fights automation.** Downloads break when Instagram changes its site; you will update tools and refresh cookies.
- **Real-world text is messy.** OCR misreads stylised fonts, speech-to-text mishears names, slides repeat headers.
- **LLMs are confident even when wrong.** You'll validate their output and keep the original text next to the summary.
- **Files and sync have sharp edges.** Two devices editing the same note can conflict; file names have rules.
- **Long-running programs fail in boring ways.** Networks drop, disks fill, tokens expire. Reliability is a feature you design.

Every one of these is also a great interview story: "here's a real problem I hit and how I solved it."

## A small glossary to start with

You'll meet these words constantly. Don't memorise them now — each gets a full lesson later.

- **API** — a set of operations one program offers to another, usually over HTTP.
- **Endpoint** — one URL of an API that does one thing, like `/sendMessage`.
- **Token / API key** — a secret string that proves who is calling an API.
- **JSON** — the text format APIs use to send structured data.
- **Polling** — repeatedly asking "anything new?"; **webhook** — being called when something happens.
- **OCR** — reading text from images. **ASR / speech-to-text** — turning speech into text.
- **LLM** — a large language model, like Gemini, Llama, Qwen or Claude.
- **Prompt** — the instructions and input you send to an LLM. **Schema** — a description of the exact JSON shape you expect back.
- **Vault** — an Obsidian folder of notes. **Frontmatter / properties** — the metadata block at the top of a note. **Wikilink** — `[[Note name]]`.
- **Idempotent** — safe to run twice: processing the same post again doesn't create duplicates.
- **systemd** — the Linux service manager that starts your bot at boot and restarts it when it crashes.

## Try it

1. In the notes box below, write one sentence for each of the nine stages in your own words, without looking. Then compare with the lesson and fix what you missed.
2. Draw the pipeline on paper (or in Excalidraw). Next to each stage, write what could go wrong there.
3. Open your Instagram **Saved** posts and pick five. For each, write what kind it is: carousel with text slides, reel with someone talking, reel with on-screen text only, caption-heavy post, or "comment X and I'll DM you the link". This tells you which extraction paths matter most to you.
4. Pick one of those posts and write, by hand, the Obsidian note you *wish* the bot had produced: title, summary, 3–5 key points, the topics it belongs to. Keep it — it becomes your "golden example" when you design prompts in Module 7.

## Check yourself

**Q:** Why does the bot need both OCR and speech-to-text?

**A:** Because knowledge in posts arrives in two non-text forms. Carousels carry text *inside images* (OCR reads it), while talking reels carry it *in audio* (speech-to-text transcribes it). Captions are already text and need neither.

**Q:** What is the difference between the *download* stage and the *extract* stage?

**A:** Download gets the raw files (images, video, caption) from Instagram onto your machine. Extract converts those files into plain text the rest of the pipeline can work with. They fail for different reasons — download fails when Instagram blocks you; extraction fails when the content is hard to read or hear — which is why they are separate parts.

**Q:** Why use an LLM at all instead of saving the raw extracted text?

**A:** Raw text is noisy and unstructured: repeated headers, filler words, no title, no topics. The LLM turns it into a short summary, distinct ideas and topic names your code can use to create and link notes. The raw text is still worth keeping in the source note so you can check the LLM's work.

**Q:** Which stage is the most likely to break over time, and why?

**A:** Downloading from Instagram. There is no official API for other people's posts, so tools rely on how Instagram's website and app behave today. When Instagram changes something, or your login cookies expire, downloads fail until the tool is updated or you refresh the cookies.

## Go deeper

- [Telegram: Bots — an introduction for developers](https://core.telegram.org/bots) — what bots can do, from Telegram itself.
- [Obsidian Help](https://obsidian.md/help) — the official manual; skim the sections on links and properties.
- [yt-dlp on GitHub](https://github.com/yt-dlp/yt-dlp) — glance at the README to see how big these tools are.
