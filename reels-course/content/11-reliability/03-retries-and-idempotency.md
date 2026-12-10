---
id: 11-03
title: Retries, timeouts, backoff and idempotency
minutes: 40
summary: The reliability rules in one place — what to retry and what not, exponential backoff with jitter, a timeout for every stage, a simple circuit breaker for Instagram, and why "at least once + idempotent" gives you effectively-once processing.
keywords: retry policy transient permanent exponential backoff jitter max attempts timeout per stage circuit breaker open closed half-open idempotency idempotency key at least once exactly once effectively once side effects
---

You've met pieces of reliability throughout the course: temporary vs permanent errors (02-03), honouring `Retry-After` (01-04), idempotent inserts (03-05), at-least-once delivery (04-02), checkpoints (11-02). This lesson ties them into one coherent set of rules — the kind of thinking interviewers mean by "designing for failure".

## Rule 1: retry only what can succeed later

| Retry (temporary) | Don't retry (permanent) |
|---|---|
| Timeouts, connection resets, DNS hiccups | 400 Bad Request — the request is wrong |
| 429 Too Many Requests | 401/403 — credentials or permission problem |
| 500, 502, 503, 504 | 404 — post deleted or private |
| Instagram "please wait a few minutes" | "Login required" — cookies need refreshing (a human must act) |
| LLM returned invalid JSON (once — lesson 07-06) | Validation failed twice |

Classify **where you understand the error** (in each client and downloader), act on the classification **in one place** (the job runner). That's why the custom exceptions exist.

## Rule 2: back off exponentially, with jitter

Retrying immediately usually fails again — the cause hasn't gone away — and hammering an overloaded service makes things worse. Wait longer after each failure:

```java
static Duration backoff(int attempt, Duration base, Duration max) {
    double exp = base.toMillis() * Math.pow(2, attempt - 1);          // 1×, 2×, 4×, 8×…
    long capped = (long) Math.min(exp, max.toMillis());
    long jitter = ThreadLocalRandom.current().nextLong(capped / 2 + 1); // random part
    return Duration.ofMillis(capped / 2 + jitter);                     // between 50% and 100% of capped
}
// base 1 min, max 1 h → roughly: ~1 min, ~2 min, ~4 min, ~8 min, ~16 min …
```

- **Exponential** — 1, 2, 4, 8… gives the problem time to clear.
- **Capped** — never wait more than an hour between tries.
- **Jitter** — randomness, so that many retries don't all fire at the same instant. For your single bot this matters less, but it's the standard pattern and costs nothing.
- If the server said how long to wait (`Retry-After`, Telegram's `retry_after`), **use the larger** of that and your backoff.

In the job runner:

```java
catch (TemporaryFailureException e) {
    if (job.attempts() >= MAX_ATTEMPTS) {
        jobs.markFailed(job.id(), "Gave up after " + job.attempts() + " attempts: " + e.getMessage());
        notifyFailed(job, e);
    } else {
        Duration wait = max(backoff(job.attempts(), Duration.ofMinutes(1), Duration.ofHours(1)), e.retryAfter());
        jobs.scheduleRetry(job.id(), Instant.now(clock).plus(wait), e.getMessage());
    }
}
```

## Rule 3: every stage has a timeout

Anything that can hang, will — eventually. You've set timeouts on HTTP clients (02-06, 03-04, 07-04) and processes (02-07). Make sure **every** stage has one, sized to the work:

| Stage | Reasonable timeout |
|---|---|
| Telegram call | 20 s (60 s for long polling) |
| Instagram download | 3–5 min |
| ffmpeg conversion | 3 min |
| OCR per slide | 60 s |
| Speech-to-text | 5 min local / 2 min API |
| LLM call | 2 min |

A timeout is a **temporary** failure: retry later.

## Rule 4: stop hitting a service that's clearly down — a circuit breaker

If Instagram blocks you, every queued job will fail its download, one after another, each attempt making the block worse. A **circuit breaker** notices and pauses:

```flow
CLOSED | normal, calls go through -> 3 failures in a row -> OPEN | calls rejected for 1 hour -> after 1 hour -> HALF-OPEN | try one call -> success → CLOSED | failure → OPEN again
```

```java
public class CircuitBreaker {
    private int failures;
    private Instant openUntil = Instant.EPOCH;
    private final Clock clock;

    public CircuitBreaker(Clock clock) { this.clock = clock; }

    public synchronized void check(String what) {
        if (Instant.now(clock).isBefore(openUntil))
            throw new TemporaryFailureException(what + " paused after repeated failures", Duration.between(Instant.now(clock), openUntil), null);
    }
    public synchronized void success() { failures = 0; }
    public synchronized void failure() {
        if (++failures >= 3) { openUntil = Instant.now(clock).plus(Duration.ofHours(1)); failures = 0; }
    }
}
```

Wrap the Instagram downloader with it. When the circuit opens, tell yourself once on Telegram ("Instagram downloads paused for 1 h after 3 failures") rather than once per job.

## Rule 5: make every step idempotent

Retries, crash recovery and Telegram's at-least-once delivery all mean **some step will run twice**. If every step is safe to repeat, that doesn't matter. Your bot's steps:

| Step | Why it's idempotent |
|---|---|
| Enqueue | `INSERT … ON CONFLICT(shortcode) DO NOTHING` (03-05) |
| Download | Writes into the job's own folder; re-downloading overwrites the same files |
| Extract / LLM | Pure computations from inputs; results checkpointed (11-02) |
| Write notes | `ensureLine` adds nothing if the source link is already present (08-06) |
| Upload to Dropbox | Read-modify-write with revisions; unchanged content → no upload (09-03) |
| Telegram reply | **Not idempotent** — a retry could send a second "✅ Saved". Store the status message ID in the job and *edit* it instead of sending a new one |

The **idempotency key** that makes most of this work is the post's **shortcode**: one identity, used everywhere.

## Putting it together: effectively once

Delivery is at least once (lesson 04-02). Steps are idempotent. Together:

> **at-least-once delivery + idempotent processing = effectively-once results**

You can't guarantee each step *runs* exactly once — nobody can, in a system that can crash. You can guarantee the **outcome** is as if it did. That sentence, with your bot as the example, is a strong answer to a common system-design interview question.

## Try it

1. Implement `backoff()` and print the waits for attempts 1–8 a few times. Notice the jitter.
2. Wire the retry logic into your job runner with `MAX_ATTEMPTS = 5`, then simulate a flaky LLM (a fake that fails 3 times, then succeeds) and watch the job retry with growing gaps and finally succeed — resuming from the LLM stage.
3. Implement `CircuitBreaker` around the downloader and test it with a fake that always fails: the 4th job should be paused without calling the downloader.
4. Audit your pipeline with the idempotency table: for each step, write down how it behaves if run twice. Fix any that isn't safe (the Telegram reply is the usual one).
5. Write a 4-sentence explanation of "effectively once" using your bot, as you'd say it in an interview.

## Check yourself

**Q:** Why add jitter to exponential backoff?

**A:** So retries from many clients (or many jobs) don't all fire at exactly the same moments, which would create synchronised bursts against a recovering service.

**Q:** What problem does a circuit breaker solve here?

**A:** When Instagram is blocking you, every job's download would fail in turn, wasting attempts and possibly making the block worse. The breaker stops calls for a while after repeated failures, then tests with a single call before resuming.

**Q:** Which step in the pipeline is naturally *not* idempotent, and how do you fix it?

**A:** Sending a Telegram message — a retry would send another one. Store the status message's ID and edit that message instead of sending new ones.

**Q:** What does "at-least-once + idempotent = effectively-once" mean?

**A:** Messages or steps may be delivered or run more than once, but because each step has no extra effect when repeated, the final outcome is the same as if everything happened exactly once.

## Go deeper

- [AWS Builders' Library: Timeouts, retries and backoff with jitter](https://aws.amazon.com/builders-library/timeouts-retries-and-backoff-with-jitter/) — the classic article.
- [Martin Fowler: Circuit Breaker](https://martinfowler.com/bliki/CircuitBreaker.html) — the pattern explained.
- [Resilience4j](https://resilience4j.readme.io) — a Java library for retries and circuit breakers, if you outgrow the hand-written versions.
