# Build the Reels → Obsidian bot — a from-scratch course

A detailed course of 81 lessons (about 87,000 words), with a built-in progress tracker, on everything you need to learn to build a Telegram bot that turns Instagram posts and reels into linked Obsidian notes:

- **Start here** — the whole pipeline, study method and machine setup
- **Web basics** — clients and servers, HTTP, JSON, APIs, auth, rate limits, curl
- **Java** — records, collections, errors, Unicode text, files, HttpClient + Jackson, ProcessBuilder, concurrency
- **Spring Boot** — startup, dependency injection, config and secrets, RestClient, a small database, background jobs, packaging
- **Telegram** — tokens, long polling, the Update object, replies, buttons, webhooks, limits
- **Instagram** — links and shortcodes, the rules, how pages carry data, downloader tools, media basics, links from DMs
- **Extraction** — OCR with Tesseract, vision models, Whisper speech-to-text, cleaning text
- **LLMs** — how they work, choosing a free model, calling APIs, prompting, structured JSON output, long inputs, linking ideas
- **Obsidian** — Markdown, vaults, properties, links, note design, writing notes from code
- **Sync** — how sync works, iPhone options, Remotely Save + Dropbox, syncing from a server
- **Linux and deployment** — shell, permissions, installing tools, SSH, systemd, Oracle Cloud Always Free
- **Reliability** — locking the bot down, a job queue, retries and idempotency, testing, secrets and backups
- **Capstone** — nine build milestones and how to present the project in interviews

## Files

- `index.html` — the whole site: reader and tracker. No build step on Vercel.
- `data/` — generated lesson data (`index.json` plus one JSON file per lesson).
- `content/` — the lessons as Markdown. Edit these, then rebuild `data/`.
- `tools/build.mjs` — turns `content/` into `data/`: `cd tools && npm install && node build.mjs`.
- `api/progress.js` — Vercel function that saves progress in Upstash Redis (same as the switch-25 tracker).

This folder deploys as its own Vercel project: root directory `reels-course`, framework preset **Other**, no build command.

## Lesson format

Each lesson is a Markdown file with front matter (`id`, `title`, `minutes`, `summary`, `keywords`). Special sections:

- `## Try it` — a list; each item becomes a checkbox task.
- `## Check yourself` — `**Q:**` / `**A:**` pairs with reveal buttons.
- `## Go deeper` — links.

Obsidian-style callouts (`> [!tip] Title`) and ```` ```flow ```` diagrams (`A | detail -> B -> C`) are supported.

## Turn on cloud save (free)

Progress always saves in the browser. To sync it between phone and laptop:

1. In the Vercel project, open **Storage** → **Create Database** → **Upstash for Redis** (free plan), or connect the Upstash database you may already use for switch-25, and connect it to this project. This adds `KV_REST_API_URL` and `KV_REST_API_TOKEN`.
2. **Redeploy** (Deployments → ⋯ → Redeploy) so the function picks up the variables.
3. On the site, open **Settings** → **Sync**, type the same private sync code on every device and press **Connect**.

The sync code is never sent as-is: progress is stored under a SHA-256 hash of it. Anyone who knows the code can see your progress, so make it long and personal.
