---
id: 03-06
title: "Background work in Spring: lifecycles, scheduling and executors"
minutes: 40
summary: Start and stop the polling loop and the job worker properly with SmartLifecycle, run housekeeping with @Scheduled, know when @Async helps, use virtual threads, and shut down gracefully.
keywords: smartlifecycle start stop isrunning phase scheduled enablescheduling fixeddelay cron async enableasync taskexecutor virtual threads spring.threads.virtual.enabled graceful shutdown timeout-per-shutdown-phase
---

The bot has two loops that should run for as long as the application runs: the **Telegram poller** and the **job worker** (lesson 02-08). Plus a few periodic chores: retrying failed jobs, deleting old temp folders, checking that tools still work. This lesson shows how to plug all of that into Spring so it starts after everything is ready and stops cleanly.

## Starting a loop: SmartLifecycle

You *could* start a thread from a constructor or `@PostConstruct`, but then it starts while other beans may still be initialising, and nothing stops it on shutdown. Spring's **`SmartLifecycle`** interface is built for exactly this: "start me when the context is ready; stop me when it's closing".

```java
@Component
public class TelegramPoller implements SmartLifecycle {
    private static final Logger log = LoggerFactory.getLogger(TelegramPoller.class);

    private final TelegramClient telegram;
    private final UpdateHandler handler;
    private final KvRepository kv;
    private volatile boolean running;
    private Thread thread;

    public TelegramPoller(TelegramClient telegram, UpdateHandler handler, KvRepository kv) {
        this.telegram = telegram;
        this.handler = handler;
        this.kv = kv;
    }

    @Override
    public void start() {
        running = true;
        thread = Thread.ofPlatform().name("telegram-poller").start(this::loop);
    }

    private void loop() {
        long offset = kv.loadOffset();
        while (running) {
            try {
                for (Update u : telegram.getUpdates(offset, 30)) {
                    handler.handle(u);                 // fast: validate, enqueue, reply "Got it"
                    offset = u.updateId() + 1;
                    kv.saveOffset(offset);             // remember progress
                }
            } catch (Exception e) {
                if (!running) break;                   // we're shutting down; the error is expected
                log.warn("Polling failed, retrying in 5s: {}", e.getMessage());
                sleepQuietly(Duration.ofSeconds(5));
            }
        }
        log.info("Poller stopped");
    }

    @Override
    public void stop() {
        running = false;
        thread.interrupt();                            // wake it if it's sleeping
    }

    @Override public boolean isRunning() { return running; }

    private void sleepQuietly(Duration d) {
        try { Thread.sleep(d); } catch (InterruptedException e) { Thread.currentThread().interrupt(); }
    }
}
```

Key points:

- `start()` must return quickly — it launches a thread and leaves.
- `running` is `volatile` so the loop thread sees the change made by the thread calling `stop()`.
- The `catch` keeps the loop alive through temporary failures (network blips) with a pause, so one error doesn't kill the bot.
- The poller stays **fast**: it only hands updates to a handler that enqueues jobs. Slow work belongs to the worker.

The **job worker** follows the same pattern: its loop asks the `JobRepository` for the next due job, runs it, and sleeps a little when there's nothing to do.

> [!info] Phases decide the order
> `SmartLifecycle` beans have a `getPhase()`: lower phases start first and stop last. If you give the worker a lower phase than the poller, then on shutdown the poller stops accepting new messages *before* the worker stops — a tidy order. The default phase is fine while you're learning.

## Periodic chores: @Scheduled

For "every N minutes, do X", use scheduling. Turn it on once:

```java
@Configuration
@EnableScheduling
public class SchedulingConfig { }
```

Then annotate methods on any bean:

```java
@Component
public class Housekeeping {

    @Scheduled(fixedDelay = 6, timeUnit = TimeUnit.HOURS)
    void deleteOldTempFolders() { … }          // anything in /tmp/reelsbot-* older than a day

    @Scheduled(cron = "0 30 3 * * *", zone = "Asia/Kolkata")
    void dailyToolCheck() { … }                // 03:30 every night: is yt-dlp still working? are cookies valid?
}
```

- **`fixedDelay`** — wait this long *after the previous run finished*. Safe: runs never overlap.
- **`fixedRate`** — start every N regardless; runs can pile up if one is slow. Prefer `fixedDelay`.
- **`cron`** — calendar-style: `second minute hour day month weekday`. Always give a `zone`, or it uses the server's time zone (often UTC on cloud VMs).

> [!mistake] Scheduled methods share one thread
> By default, all `@Scheduled` methods run on a single scheduler thread. A chore that takes ten minutes delays every other chore. Keep scheduled methods short, or give the scheduler more threads (`spring.task.scheduling.pool.size`).

## @Async: fire and forget (use sparingly)

`@Async` on a method makes Spring run it on a background executor, returning immediately:

```java
@EnableAsync   // once, on a @Configuration class

@Async
public void notifyOwner(String text) { telegram.sendMessage(ownerChatId, text); }
```

It's handy for small side effects (sending a notification without delaying the caller). But for the bot's main work, the explicit worker loop is better: you control ordering, retries and persistence. `@Async` work vanishes if the app restarts, and errors in it are easy to lose. Two gotchas: like `@Transactional`, it only works when called **from another bean**, and the method must be `public`.

## Virtual threads with one property

Spring Boot can run its own executors (the web server, `@Async`, scheduling) on virtual threads (lesson 02-08):

```yaml
spring:
  threads:
    virtual:
      enabled: true
```

For your own loops, create the thread explicitly — `Thread.ofVirtual().name("job-worker").start(this::loop)` — or keep platform threads for the two long-lived loops (there are only two; virtual threads shine with thousands).

## Graceful shutdown

When the server stops the service (Module 10), Spring closes the context: it calls `stop()` on your lifecycle beans, in phase order, and waits up to a timeout for each phase:

```yaml
spring:
  lifecycle:
    timeout-per-shutdown-phase: 30s
```

Make your worker honour it: when `stop()` is called mid-job, finish the current *step* if it's quick, otherwise leave the job in a state that will be retried on the next start (status back to `QUEUED`). Because jobs live in the database (lesson 03-05), a shutdown never loses work — at worst it repeats a step, which is safe if your steps are idempotent (Module 11).

## Try it

1. Implement `TelegramPoller` with `SmartLifecycle`, with a handler that simply logs each update's text. Message your bot and watch the logs.
2. Stop the app (Ctrl+C) while it's waiting in `getUpdates`. Does "Poller stopped" appear? If shutdown hangs for 30+ seconds, find out why (hint: the interrupt and the HTTP read timeout).
3. Add a `Housekeeping` bean with a `@Scheduled(fixedDelay = 10, timeUnit = TimeUnit.SECONDS)` method that logs "tick". Then make it sleep 25 seconds and see how `fixedDelay` behaves; switch to `fixedRate` and compare.
4. Add a cron-scheduled method for 03:30 `Asia/Kolkata` and, to test it, temporarily set it to fire one minute from now.
5. Restart the bot after sending it a few messages while it was stopped. Confirm it processes each message exactly once (thanks to the saved offset).

## Check yourself

**Q:** Why use `SmartLifecycle` instead of starting the poller thread in a constructor?

**A:** `SmartLifecycle` starts the loop only after the whole context is ready and calls `stop()` during shutdown, so the loop starts in a consistent state and ends cleanly. A thread started in a constructor may run before dependencies are ready and is never told to stop.

**Q:** What's the difference between `fixedDelay` and `fixedRate`?

**A:** `fixedDelay` waits the given time after the previous run *finishes*, so runs never overlap. `fixedRate` starts runs at a fixed interval regardless of how long each takes, so slow runs can pile up.

**Q:** Why is the explicit worker loop better than `@Async` for processing posts?

**A:** It gives you control over ordering, concurrency, retries and persistence. `@Async` tasks live only in memory, disappear on restart, and their failures are easy to miss.

**Q:** Why should a cron schedule always specify a time zone on a cloud server?

**A:** Cloud VMs often run in UTC, so "03:30" would fire at 09:00 IST. Setting `zone = "Asia/Kolkata"` makes the schedule mean what you intended.

## Go deeper

- [Spring Framework reference: Task execution and scheduling](https://docs.spring.io/spring-framework/reference/integration/scheduling.html) — `@Scheduled`, `@Async`, executors and cron.
- [Spring Framework reference: Lifecycle callbacks](https://docs.spring.io/spring-framework/reference/core/beans/factory-nature.html) — `SmartLifecycle` and phases.
- [Spring Boot reference: Graceful shutdown](https://docs.spring.io/spring-boot/reference/web/graceful-shutdown.html) — shutdown phases and timeouts.
