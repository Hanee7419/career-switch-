---
id: 11-02
title: A job queue that survives restarts
minutes: 45
summary: Replace the in-memory queue with the jobs table — a state machine, claiming work atomically, recovering jobs stuck after a crash, saving each stage's output so retries resume instead of restart, and a /status command that shows it all.
keywords: durable queue database backed job state machine queued running done failed claim atomic update compare and set crash recovery stale running lease checkpoint stage output resume retry dead letter status command
---

In lesson 02-08 the worker took jobs from an in-memory `BlockingQueue`. Restart the bot and every waiting job vanishes; crash mid-job and the job is lost silently. Since you already have a `jobs` table (lesson 03-05), let's make **the database the queue**. Then nothing is ever lost, and every job's history is visible.

## Jobs as a state machine

A job moves through clear states:

```flow
QUEUED -> RUNNING -> DONE
RUNNING -> QUEUED | temporary failure, retry later
RUNNING -> FAILED | permanent failure or too many attempts
FAILED -> QUEUED | you pressed Retry
```

Rules make the system predictable:

- Only the worker moves `QUEUED → RUNNING`.
- `RUNNING` always ends in `DONE`, `FAILED`, or back to `QUEUED` with a later `next_attempt_at`.
- Nothing else changes a job's state except your explicit actions (Retry, Undo).

## The worker loop

```java
private void loop() {
    while (running) {
        Optional<JobRow> job = jobs.claimNext();
        if (job.isEmpty()) {
            sleepQuietly(Duration.ofSeconds(3));        // nothing to do: check again shortly
            continue;
        }
        runJob(job.get());                              // lesson 02-03: catches everything, sets the next state
    }
}
```

Polling the table every few seconds is perfectly fine for a personal bot — simple, and SQLite answers in microseconds thanks to the index from lesson 03-05.

## Claiming atomically

"Find a due job" and "mark it RUNNING" must happen as **one** step, or two workers (or a worker and a Retry button) could grab the same job:

```java
public Optional<JobRow> claimNext() {
    String now = Instant.now(clock).toString();
    Optional<Long> id = db.sql("""
            SELECT id FROM jobs
            WHERE status = 'QUEUED' AND (next_attempt_at IS NULL OR next_attempt_at <= :now)
            ORDER BY id LIMIT 1
            """).param("now", now).query(Long.class).optional();
    if (id.isEmpty()) return Optional.empty();

    int claimed = db.sql("""
            UPDATE jobs SET status = 'RUNNING', attempts = attempts + 1, started_at = :now, updated_at = :now
            WHERE id = :id AND status = 'QUEUED'
            """).param("id", id.get()).param("now", now).update();
    return claimed == 1 ? findById(id.get()) : Optional.empty();   // 0 rows = someone else got it first
}
```

(Add a `started_at TEXT` column to the `jobs` table from lesson 03-05 for this.) The `AND status = 'QUEUED'` in the `UPDATE` is the trick: the update only succeeds if the job is *still* queued. It's a **compare-and-set** — the same optimistic idea as Dropbox revisions (lesson 09-03).

## Recovering after a crash

If the bot is killed while a job is `RUNNING` (a power cut, `kill -9`, the out-of-memory killer), that row stays `RUNNING` forever. On startup, put such jobs back in the queue:

```java
@EventListener(ApplicationReadyEvent.class)
public void recoverStuckJobs() {
    int n = db.sql("""
            UPDATE jobs SET status = 'QUEUED', next_attempt_at = NULL,
                   last_error = 'Recovered after restart', updated_at = :now
            WHERE status = 'RUNNING'
            """).param("now", Instant.now(clock).toString()).update();
    if (n > 0) log.warn("Re-queued {} job(s) that were running when the bot stopped", n);
}
```

With a single worker, every `RUNNING` job at startup is necessarily orphaned. (With several workers you'd use a **lease**: "running, claimed until 10:42" — and only reclaim jobs whose lease expired.)

## Checkpoints: resume, don't restart

A reel job does expensive steps in order: download (30 s), transcribe (40 s), LLM (10 s), write notes (1 s). If the LLM call hits a rate limit, retrying from scratch re-downloads and re-transcribes — wasted time, wasted Instagram requests, wasted quota.

Instead, **save each stage's output** and skip stages that already finished:

```sql
CREATE TABLE IF NOT EXISTS job_stages (
    job_id   INTEGER NOT NULL,
    stage    TEXT    NOT NULL,          -- DOWNLOAD, EXTRACT, LLM, WRITE
    output   TEXT    NOT NULL,          -- JSON: file list, extracted text, LLM result…
    done_at  TEXT    NOT NULL,
    PRIMARY KEY (job_id, stage)
);
```

```java
<T> T stage(JobRow job, String name, Class<T> type, Supplier<T> work) {
    Optional<T> saved = stages.load(job.id(), name, type);
    if (saved.isPresent()) {
        log.info("Stage {} already done, reusing", name);
        return saved.get();
    }
    T result = work.get();
    stages.save(job.id(), name, result);                 // JSON via Jackson
    return result;
}

// The pipeline reads like a recipe, and every step is resumable:
DownloadedPost post = stage(job, "DOWNLOAD", DownloadedPost.class, () -> downloader.download(p, workDir));
SourceText text     = stage(job, "EXTRACT",  SourceText.class,     () -> extractor.extract(post));
PostNotes notes     = stage(job, "LLM",      PostNotes.class,      () -> knowledge.extract(text));
NotePlan plan       = stage(job, "WRITE",    NotePlan.class,       () -> writer.planAndApply(notes, job));
```

One catch: downloaded *files* live in the job's temp folder. Either keep that folder until the job is `DONE` (and clean it in housekeeping), or store the files under `/var/lib/reelsbot/work/<shortcode>/` instead of `/tmp`, so they survive a restart.

## When to give up

Retries need an end. After, say, **5 attempts**, a job moves to `FAILED` with its last error, and the bot tells you (with a Retry button). Nothing retries forever; nothing fails silently. This "parking lot" for jobs that need a human is often called a **dead-letter queue**.

## /status: see the machine

```text
📊 Queue
Queued: 2 · Running: 1 · Failed (needs you): 1

Last 5
✅ DAbc123XyZ — Constructor injection over field injection (48s)
✅ DCxYz12AbCd — Kafka consumer groups explained (1m12s)
⏳ DEfg456HiJk — running: EXTRACT (attempt 1)
🔁 DLmn789OpQr — queued, retry at 10:42 (rate limited)
❌ DStu012VwXy — login needed: refresh cookies   [Retry]
```

Two SQL queries (counts by status; the latest five rows) and a formatter. It's the single most useful command once the bot runs on a server.

## Try it

1. Replace the in-memory queue with `claimNext()` and the loop above. Share three posts quickly and watch them run one by one from the table (`sqlite3 bot.db "select id, shortcode, status, attempts from jobs"`).
2. Kill the bot with `kill -9` mid-job, restart, and confirm `recoverStuckJobs` re-queues it.
3. Add the `job_stages` table and the `stage()` helper. Make the LLM stage fail once (e.g. a fake that throws the first time) and confirm the retry skips download and extraction.
4. Implement the 5-attempt limit and the `FAILED` notification with a Retry button.
5. Implement `/status`.

## Check yourself

**Q:** Why must "find a due job" and "mark it running" be atomic?

**A:** Otherwise two workers (or a worker and a Retry action) could pick the same job between the find and the update, processing it twice. Making the update conditional on the job still being `QUEUED` ensures only one claim succeeds.

**Q:** What does `recoverStuckJobs` fix, and why is it safe with one worker?

**A:** Jobs left `RUNNING` by a crash would never finish. On startup they're put back to `QUEUED`. With a single worker, any job marked running at startup must be orphaned, because nothing is running yet.

**Q:** What problem do stage checkpoints solve?

**A:** Without them, a failure in a late stage forces redoing every earlier stage on retry. Saving each stage's output lets retries resume from the failed stage, saving time, Instagram requests and API quota.

**Q:** What is a dead-letter queue in this bot?

**A:** Jobs that failed permanently or ran out of attempts are parked in the `FAILED` state with their last error, and you're notified so you can fix the cause and press Retry — instead of retrying forever or being forgotten.

## Go deeper

- [Martin Kleppmann: Designing Data-Intensive Applications](https://dataintensive.net) — the classic book; the chapters on transactions and stream processing go deep on these ideas.
- [SQLite: Atomic commit](https://sqlite.org/atomiccommit.html) — how SQLite keeps updates all-or-nothing.
