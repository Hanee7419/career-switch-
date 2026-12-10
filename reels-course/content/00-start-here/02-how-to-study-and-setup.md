---
id: 00-02
title: How to study with this course, and set up your machine
minutes: 40
summary: A study method that actually sticks, a realistic schedule, and every tool you'll install — with the exact commands and why each one is needed.
keywords: setup install jdk intellij git pipx ffmpeg tesseract obsidian study method active recall spaced repetition
---

This lesson has two halves. First, **how to learn** from this course so it sticks. Second, **what to install** so that every "Try it" task works when you reach it.

## Part 1: how to study

### How each lesson is built

Every lesson follows the same shape, on purpose:

1. **The explanation** — the concept from the ground up, with analogies and code.
2. **Callouts** — coloured boxes. *Picture it* boxes give an analogy; *In your bot* boxes connect the idea to the project; *Watch out* boxes flag common mistakes.
3. **Try it** — hands-on tasks on your own machine. These matter more than the reading. Tick them off as you go.
4. **Check yourself** — questions to answer *before* revealing the answer. Mark each "I got it" or "Not yet"; the "Not yet" ones show up under **Review**.
5. **Your notes** — write what you learned in your own words. You can download all your notes as one Markdown file and put them in Obsidian.

### A realistic schedule

There are about 80 lessons. At **2–3 lessons a day** that's roughly 4–6 weeks. Lessons with lots of hands-on work (the capstone milestones especially) can take a whole evening — that's fine, they count as your lessons for the day.

You don't have to finish all theory before building. A good rhythm:

| After module | You can build |
|---|---|
| 4 (Telegram) | Milestone 1: an echo bot |
| 5 (Instagram) | Milestone 2: a bot that saves links as notes |
| 6 (Extract) | Milestone 3: slides turned into text |
| 7–8 (LLM, Obsidian) | Milestones 4–5: real knowledge notes, linked |
| 9–11 | Milestones 6–8: sync, audio, always-on |

### Four habits that make learning stick

These come from learning research, and they're cheap to do:

- **Active recall.** Before revealing an answer, force yourself to produce one. Struggling to remember is what builds the memory — re-reading feels productive but mostly isn't.
- **Explain it simply** (the Feynman technique). If you can't explain HTTP status codes to a friend in two sentences, you've found exactly what to re-read. Your notes box is the place to try.
- **Spaced review.** Flag shaky lessons and revisit them a day or two later, then a week later. The **Review** tab collects them for you.
- **Build alongside.** Type the code yourself — don't copy-paste. Your fingers learn the shapes of the code, and the typos you make teach you to read error messages.

> [!tip] Keep a "lab log"
> Make a note in Obsidian called `Lab log` and add a dated line every time something breaks and you fix it: *"2026-12-12 — 409 Conflict from getUpdates: two copies of the bot were running."* In three weeks, this file is gold for interviews.

## Part 2: set up your machine

The bot will eventually run on Linux, so the commands below are for **Ubuntu/Debian**. On macOS, use Homebrew (`brew install …`); on Windows, use WSL (Windows Subsystem for Linux) and follow the Ubuntu commands inside it.

### What you need and why

| Tool | Why you need it | First used in |
|---|---|---|
| JDK 21 (or 25) | Compile and run Java. Both are long-term-support releases. | Module 2 |
| IntelliJ IDEA (the free tier is enough) or VS Code + Java extensions | Writing, running and debugging Java comfortably | Module 2 |
| Git + a GitHub account | Version control, backups of your code, deploying later | Module 3 |
| `curl` and `jq` | Call APIs by hand and pretty-print JSON | Module 1 |
| Python 3 + `pipx` | The download tools are Python programs | Module 5 |
| `yt-dlp`, `gallery-dl` | Download reels, videos and carousel images | Module 5 |
| `ffmpeg` | Convert video/audio (e.g. pull the audio out of a reel) | Module 5 |
| `tesseract-ocr` (+ Hindi pack) | Read text from slide images | Module 6 |
| Obsidian (desktop + phone) | Where your notes live | Module 8 |
| Telegram (phone + desktop) | Talking to your bot | Module 4 |

### Install everything (Ubuntu/Debian)

Open a terminal and run these one block at a time, reading the output as you go:

```bash
# 1. Refresh the package list so you get current versions
sudo apt update

# 2. Java, Git and the command-line helpers
sudo apt install -y openjdk-21-jdk git curl jq

# 3. Python tooling: pipx installs Python apps in their own isolated environments
sudo apt install -y python3 python3-pip pipx
pipx ensurepath          # adds ~/.local/bin to your PATH (open a new terminal after this)

# 4. Media and OCR tools
sudo apt install -y ffmpeg tesseract-ocr tesseract-ocr-eng tesseract-ocr-hin

# 5. The downloaders (as your normal user, not with sudo)
pipx install "yt-dlp[default,curl-cffi]"   # curl-cffi lets yt-dlp look like a real browser
pipx install gallery-dl
```

Then check each one actually works:

```bash
java -version          # should mention 21 (or newer)
javac -version
git --version
curl --version | head -1
jq --version
ffmpeg -version | head -1
tesseract --version | head -1
tesseract --list-langs  # should list eng and hin
yt-dlp --version
gallery-dl --version
```

> [!info] Why `pipx` and not plain `pip`?
> Modern Ubuntu blocks `pip install` into the system Python (you'll see an "externally-managed-environment" error) because mixing your packages with the operating system's packages can break the OS. `pipx` gives each tool its own private environment and puts just the command on your PATH. Upgrading later is one line: `pipx upgrade yt-dlp`.

> [!warning] Version numbers move
> The exact versions you get will differ from anyone else's. That's normal. What matters is that each command runs. If `apt` can't find `openjdk-21-jdk` on an older Ubuntu, install a JDK from Adoptium (link below) instead.

### Create your workspace

Keep your experiments separate from your real notes:

```bash
mkdir -p ~/lab/reels-bot      # the code you'll write
mkdir -p ~/lab/test-vault     # a throwaway Obsidian vault for experiments
```

Then open Obsidian → **Open folder as vault** → choose `~/lab/test-vault`.

> [!warning] Never develop against your real vault
> A bug in your note-writer can overwrite or duplicate hundreds of files in seconds. Use the test vault until Milestone 5, and back up your real vault before pointing the bot at it.

### Accounts you'll need (all free)

You don't need these today, but sign-ups sometimes take a day to approve, so it's worth starting:

- **GitHub** — to store your code.
- **Google AI Studio** (Gemini API key) and/or **Groq** — free tiers for LLM and speech-to-text calls (Module 7).
- **Dropbox** — the free plan is enough for syncing notes (Module 9).
- **Oracle Cloud** — the Always Free tier for running the bot 24/7 (Module 10). Sign-up needs a card for verification.
- A **secondary Instagram account** for the downloader's login cookies (Module 5 explains why using your main account is a risk).

### Set up this course site

Open **Settings** on this site and set your lessons per day. If you want your progress on both phone and laptop, set a private sync code on both (it needs the free Upstash store connected to the site's Vercel project — the README explains the two clicks).

## Try it

1. Run every install command above. For any that fail, read the error carefully, search the exact error text, and fix it. Write what happened in your lab log.
2. Run all the version checks and paste their output into your notes for this lesson.
3. Create `~/lab/reels-bot` and `~/lab/test-vault`, and open the test vault in Obsidian on your computer.
4. Create a note called `Lab log` in the test vault with today's date and one line about your setup.
5. Set your daily goal in this site's **Settings**, then come back to the **Today** tab.

## Check yourself

**Q:** Why should you develop against a separate test vault instead of your real one?

**A:** Because the bot writes files automatically. A bug can create duplicates, overwrite notes or fill folders with junk faster than you can notice. A test vault makes mistakes cheap; you switch to the real vault only once the note-writer is tested, and after taking a backup.

**Q:** What problem does `pipx` solve compared with `pip install`?

**A:** It installs each Python application into its own isolated environment, so its dependencies can't clash with the operating system's Python packages or with other tools. Modern Ubuntu refuses system-wide `pip install` for exactly this reason.

**Q:** What is active recall, and why does it beat re-reading?

**A:** Active recall means trying to produce an answer from memory before looking at it. The effort of retrieving strengthens the memory far more than passively re-reading, which mostly creates a feeling of familiarity without real recall.

**Q:** Why install `tesseract-ocr-hin` as well as English?

**A:** Many Indian creators mix Hindi (Devanagari script) and English on their slides. Tesseract only recognises scripts it has language data for, so without the Hindi pack, Devanagari text would come out as garbage.

## Go deeper

- [Adoptium Temurin](https://adoptium.net) — free, well-supported JDK builds for every OS.
- [IntelliJ IDEA](https://www.jetbrains.com/idea/download/) — its free tier is all you need for this course.
- [pipx documentation](https://pipx.pypa.io/stable/) — how it isolates Python apps.
- [Download Obsidian](https://obsidian.md/download) — desktop and mobile apps.
