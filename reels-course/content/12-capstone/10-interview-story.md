---
id: 12-10
title: Explaining the project in an interview
minutes: 60
summary: Turn the bot into a strong interview story — a 30-second pitch, a 2-minute architecture walkthrough, three STAR stories from your lab log, the trade-offs to name, the numbers to have ready, answers to the usual follow-ups (including "how would you scale it?"), and resume bullets.
keywords: interview project discussion elevator pitch architecture walkthrough star stories trade-offs design decisions scaling multi-tenant webhooks postgres skip locked queue llm correctness idempotency optimistic concurrency ssrf resume bullets demo readme
---

You've built a real system: it integrates five external services, survives crashes, handles messy real-world input, uses LLMs responsibly and runs in production for free. That's exactly what interviewers for backend roles want to hear about — **if** you can tell it clearly. This lesson helps you package it.

## The 30-second pitch

Practise until you can say it without notes:

> "I built a Telegram bot that turns Instagram posts and reels I save into linked study notes in Obsidian. When I share a link, a Spring Boot service downloads the media, extracts text with OCR or Whisper, uses an LLM with a strict JSON schema to pull out the key ideas, and files them into existing concept notes — then syncs to my phone through Dropbox. It runs 24/7 on Oracle's free tier, and it's designed so a crash or a duplicate message never loses or duplicates anything."

It covers the **problem**, the **pipeline**, the **tech** and one **quality** — and invites questions.

## The 2-minute architecture walkthrough

Draw (or describe) the boxes left to right, saying one sentence each:

```flow
Telegram -> Poller | long polling, offset in SQLite -> Job queue | SQLite, unique per post -> Worker | one job at a time, checkpointed stages -> Download | gallery-dl / yt-dlp -> Extract | Tesseract + vision fallback, Whisper -> LLM | schema + validation + repair -> Note writer | plan/apply, marker sections -> Dropbox | revision-checked writes
```

Then say **why** it's shaped that way: "Each external dependency sits behind an interface, so I can swap providers by config and test the whole pipeline with fakes."

## Three STAR stories

Interviewers love "tell me about a problem you solved". Use **STAR**: Situation, Task, Action, Result. Pull real ones from your lab log. Shapes that fit this project:

**1. Duplicates → idempotency**
- *Situation:* After restarts, some posts created duplicate notes.
- *Task:* Make processing safe to repeat.
- *Action:* Learned that Telegram delivery is at-least-once; added a unique constraint on the post's shortcode with insert-or-ignore, checkpointed stages, and made note updates idempotent by keying insight bullets on the source link.
- *Result:* Reprocessing any post is now a no-op; I have a test that runs the planner twice and asserts nothing changes.

**2. Lost phone edits → optimistic concurrency**
- *Situation:* Moving to a server, the bot could overwrite edits I'd just made on my phone.
- *Action:* Read-modify-write against Dropbox using file revisions: upload only if the revision is unchanged, otherwise re-read and re-apply the small change.
- *Result:* No lost edits; the same pattern databases and Git use.

**3. Unreliable LLM output → validation and degradation**
- *Situation:* The model sometimes invented quotes or returned malformed JSON.
- *Action:* Schema-constrained output, code validation (duplicates, safe names, evidence must appear in the source), one repair retry with the specific errors, and a "needs review" fallback that still saves the raw content.
- *Result:* No invented quotes reach my notes, and nothing is ever lost when the model misbehaves.

Have numbers for at least one of them (from your logs): "validation catches about one in N outputs; repair fixes most of those."

## The trade-offs to name

Senior-sounding answers explain **why not the alternative**:

| Decision | Chose | Over | Because |
|---|---|---|---|
| Receiving updates | Long polling | Webhooks | Single instance, no public endpoint, smaller attack surface |
| Queue | SQLite table | Kafka/RabbitMQ | One worker, durability needed, zero extra infrastructure |
| Concurrency | One job at a time | Parallel workers | Free-tier rate limits, small server, readable logs |
| Downloads | CLI tools via ProcessBuilder | Writing a scraper | Maintained tools adapt to Instagram changes; args as lists avoid injection |
| OCR | Tesseract + vision fallback | Vision for everything | Free, fast, private for easy slides; quota only for hard ones |
| LLM output | JSON schema + validation | Free text | Machine-readable, testable, verifiable against the source |
| Linking | Keys, aliases, embeddings, then a human button | Always-automatic | Wrong merges are costly; human answers become aliases |
| Sync writes | Revision-checked API | Overwrite | Never clobber the user's edits |

## Numbers to have ready

Look them up before an interview: posts processed, concepts created, average time per carousel and per reel, test count, how long it's been running, monthly cost (₹0), lines of code, and one reliability figure (e.g. failures auto-recovered by retries).

## Likely follow-up questions

**"How would you scale this to 10,000 users?"**
Outline it in layers: webhooks behind a load balancer instead of one poller; Postgres instead of SQLite, with workers claiming jobs using `SELECT … FOR UPDATE SKIP LOCKED` (or a managed queue); horizontal workers with job **leases**; per-user OAuth tokens for each person's Dropbox; per-user rate limits and LLM quotas; object storage for media; caching LLM results per post (many users share the same viral post!); observability with metrics and tracing. Then say what you'd keep: the interfaces, idempotency and checkpoints carry over unchanged.

**"How do you know the LLM's notes are correct?"**
Grounding in the source text, evidence per idea checked in code, low temperature, a golden-example evaluation I re-run on prompt changes, raw text kept next to every summary, and a human review inbox.

**"What happens if the bot crashes mid-job?"**
The job stays `RUNNING`; on startup it's re-queued; checkpointed stages are reused; all steps are idempotent — so the outcome is as if it ran once.

**"How did you secure it?"**
Allow-list by Telegram user ID, secrets only in a root-only environment file, an unprivileged sandboxed systemd service, no inbound ports, SSRF guards on every fetched URL and redirect, arguments-as-lists for every subprocess, and LLM output treated as untrusted input.

**"What would you do differently?"**
Pick something honest: e.g. "I'd write the golden-file tests for the note writer earlier — I lost an evening to a formatting regression", or "I'd use Flyway from day one instead of `schema.sql`."

**"Isn't downloading from Instagram against their terms?"**
Answer maturely: it's a personal tool for content I choose to save, at personal volume, with a secondary account, crediting creators, never redistributing — and I'd use official APIs or partner with creators before ever making it a product.

## Resume bullets

Concrete, with technologies and outcomes:

- Built a Spring Boot service that turns shared Instagram posts into linked Obsidian notes via a Telegram bot, integrating OCR (Tesseract), speech-to-text (Whisper) and LLMs with JSON-schema-validated output.
- Designed a crash-safe job pipeline (SQLite queue, checkpointed stages, idempotent writes, exponential backoff, circuit breaker) delivering effectively-once processing over at-least-once Telegram delivery.
- Deployed on Oracle Cloud's free tier as a sandboxed systemd service with zero inbound ports, Dropbox sync using revision-based optimistic concurrency, automated backups, self-tests and Telegram alerting.

## Show, don't just tell

- **README** with the architecture diagram, milestones, and an "Operations" section — interviewers do open GitHub links.
- A **60-second screen recording**: share a post on your phone → watch the status message update → open the note in Obsidian. Put it at the top of the README.
- A small **sample vault** export (from public posts) so people can see real output.

## Try it

1. Write your 30-second pitch and record yourself saying it. Cut it until it's under 30 seconds.
2. Write your three STAR stories from your own lab log, with at least one number each.
3. Practise the "10,000 users" answer out loud in under three minutes.
4. Write your three resume bullets and add them to your resume draft.
5. Record the 60-second demo and add it, with the architecture diagram, to your repository's README.

## Check yourself

**Q:** What should a 30-second pitch for this project cover?

**A:** The problem (saved posts pile up unread), the pipeline (share → download → extract → LLM → linked notes → phone), the main technologies, and one quality that shows engineering depth (e.g. crash safety and idempotency).

**Q:** What's the STAR structure?

**A:** Situation (context), Task (what needed solving), Action (what you did and why), Result (the outcome, ideally with a number).

**Q:** Why name the alternative you rejected when explaining a decision?

**A:** It shows you understood the trade-off rather than picking by default — e.g. choosing long polling over webhooks for a single instance with no public endpoint.

**Q:** What carries over unchanged if the system is scaled to many users?

**A:** The interfaces between stages, idempotent processing, stage checkpoints and the validation of LLM output. What changes is infrastructure: webhooks, Postgres or a managed queue, horizontal workers with leases, per-user credentials and quotas.

## Go deeper

- [Tech Interview Handbook: Behavioral interviews](https://www.techinterviewhandbook.org/behavioral-interview/) — STAR and common questions.
- [System Design Primer](https://github.com/donnemartin/system-design-primer) — the scaling vocabulary for "how would you scale it?".
