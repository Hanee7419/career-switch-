---
id: 12-01
title: "Milestone 0: project setup and architecture"
minutes: 60
summary: Start the real build — the repository, packages, interfaces, configuration skeleton and README with the architecture — plus how the nine milestones fit together and the "definition of done" you'll use for each.
keywords: capstone milestone project setup repository structure packages interfaces architecture readme gitignore configuration skeleton definition of done vertical slice incremental delivery
---

Theory's done. From here, you **build**. Each milestone is a working, demoable bot that does a little more than the last — never a half-built system that only works "when everything's finished". This is called building in **vertical slices**: every milestone goes end to end, from Telegram to (eventually) your phone.

## The nine milestones

| # | You can… | Built on |
|---|---|---|
| M0 | Run an empty, well-structured Spring Boot app | Modules 2–3 |
| M1 | Talk to an echo bot that only answers you | Module 4 |
| M2 | Share a post and get a source note with its caption | Modules 3, 5, 8 |
| M3 | Get slide text in that note | Modules 5–6 |
| M4 | Get real knowledge: summary, ideas, concept notes | Modules 7–8 |
| M5 | See ideas linked into existing notes, on your phone | Modules 7–9 |
| M6 | Share talking reels and get transcripts and notes | Modules 5–6 |
| M7 | Share links from creators' DMs (PDFs, docs, pages) | Module 5 |
| M8 | Rely on it 24/7 on a free server | Modules 10–11 |

Then lesson 12-10 turns all of it into an interview story.

## Definition of done (for every milestone)

A milestone is done when:

1. ✅ The demo works with **real** input (a real post, a real message).
2. ✅ New code has **tests** for its pure parts (Module 11's pyramid).
3. ✅ No secrets in Git; config documented in `env.example`.
4. ✅ A **lab log** entry: what you built, what broke, what you learned.
5. ✅ A Git **tag** (`m1`, `m2`…) so you can always return to a working state.

## Step 1: create the repository

```bash
cd ~/lab/reels-bot
git init
# generate the Spring Boot project from start.spring.io (lesson 03-01) into this folder
git add . && git commit -m "Empty Spring Boot project"
```

Create a **private** GitHub repository and push. Add the `.gitignore` entries from lesson 01-04 *before* creating any `.env` or cookies file:

```text
.env
*.cookies.txt
cookies.txt
*.db
/target/
/work/
```

## Step 2: packages and interfaces

Create the feature packages from lesson 02-01 and put the **interfaces** in place now, even with no implementations yet. They're the architecture:

```text
dev/yourname/reelsbot/
├── ReelsbotApplication.java
├── config/       BotProperties.java, InfraConfig.java (HttpClient, Clock, JsonMapper beans)
├── telegram/     TelegramClient, TelegramPoller, UpdateHandler, AccessControl, records…
├── instagram/    InstagramLinks, Downloader (interface)
├── extract/      OcrEngine, Transcriber (interfaces), TextCleaner
├── llm/          LlmClient (interface), KnowledgeService
├── notes/        VaultStore (interface), NoteWriter, Sections
├── pipeline/     JobRepository, JobWorker, JobRunner, Pipeline
└── process/      ProcessRunner, ProcessResult
```

```java
public interface Downloader  { boolean supports(InstagramPost p); DownloadedPost download(InstagramPost p, Path workDir); }
public interface OcrEngine   { OcrResult read(Path image); }
public interface Transcriber { Transcript transcribe(Path audio, String language, String prompt); }
public interface LlmClient   { String complete(List<ChatMessage> messages, double temperature, int maxTokens, Object responseFormat); }
public interface VaultStore  { Optional<String> read(String relativePath); void write(String relativePath, String content); List<String> list(String folder); }
```

`VaultStore` is the seam from lesson 09-03: `LocalVaultStore` now, `DropboxVaultStore` in M8.

## Step 3: configuration skeleton

`BotProperties` (lesson 03-03) with every section you'll need, even if some are unused yet: `telegram`, `vault`, `tools`, `ocr`, `llm`, `stt`, `dropbox`, `instagram`. Fill `application.yml` with placeholders and `application-dev.yml` with your laptop paths. Create `env.example` listing every variable with `CHANGE_ME` values.

Fail-fast validation means a missing required value stops startup with a clear message — so in M0, make only `telegram.token` required and the rest optional; tighten as milestones arrive.

## Step 4: the README

Write the README now; update it every milestone. It's for future-you and for interviewers who open your GitHub:

````markdown
# Reels → Obsidian bot

Share an Instagram post or reel to a Telegram bot; get linked study notes in Obsidian on your phone.

## Architecture
```text
Telegram ──long poll──> TelegramPoller ──> JobQueue (SQLite) ──> JobWorker ──> Pipeline
                                                              Download → Extract → LLM → Notes → Vault
```
## Status
- [x] M0 skeleton  - [ ] M1 echo bot  - …

## Running locally
1. Copy `env.example` to `.env` and fill it.
2. `./mvnw spring-boot:run -Dspring-boot.run.profiles=dev`
````

## Step 5: prove the skeleton

- `./mvnw test` passes (the generated context test).
- The app starts with the `dev` profile and logs your (masked) config.
- `curl localhost:8081/actuator/health` returns `UP` (lesson 03-07).

Tag it: `git tag m0 && git push --tags`.

## Try it

1. Create the repository, `.gitignore`, packages, interfaces, `BotProperties` and `env.example` as above.
2. Write the README with the architecture diagram and the milestone checklist.
3. Get the app starting with the `dev` profile and the health endpoint answering.
4. Write your first lab-log entry for the capstone: today's date, "M0 done", and anything that surprised you.
5. Tag `m0` and push.

## Check yourself

**Q:** What does "vertical slice" mean for these milestones?

**A:** Each milestone delivers a thin, working end-to-end path — from a Telegram message to a result — rather than building one layer completely before the next. You always have something demoable.

**Q:** Why create the interfaces before their implementations?

**A:** They define the architecture and the seams for swapping implementations and for testing with fakes. Writing them first keeps later code aligned with the design.

**Q:** Why add the `.gitignore` entries before creating secret files?

**A:** So a secret file can never be accidentally committed. Once a secret is in Git history it must be treated as leaked.

**Q:** What's in the definition of done?

**A:** A working demo with real input, tests for the pure parts, no secrets in Git with documented config, a lab-log entry, and a Git tag marking the working state.

## Go deeper

- [Spring Initializr](https://start.spring.io) — generate the project.
- [GitHub Docs: Managing releases and tags](https://docs.github.com/en/repositories/releasing-projects-on-github/managing-releases-in-a-repository) — tags and releases.
