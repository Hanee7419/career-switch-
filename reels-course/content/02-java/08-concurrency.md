---
id: 02-08
title: "Doing work in the background: threads, executors, virtual threads and queues"
minutes: 45
summary: Why the bot needs more than one thread, the producer–consumer pattern with a BlockingQueue, executors and virtual threads, thread safety in plain words, and shutting down cleanly.
keywords: concurrency thread executorservice single thread executor virtual threads blockingqueue producer consumer race condition thread safety atomiclong concurrenthashmap completablefuture shutdown graceful
---

Processing one reel can take a minute or two: download, extract audio, transcribe, call an LLM, write notes. If your bot did all that on the same thread that listens to Telegram, it would be **deaf** for those two minutes — new messages pile up unanswered, and if you share three posts in a row, you'd wait six minutes for the first reply. The fix is to do slow work **in the background**. This lesson teaches just enough concurrency to do that safely.

## The pattern you'll use: producer and consumer

Split the bot into two roles running at the same time:

```flow
Telegram poller | producer: receives links fast -> Queue | holds jobs in order -> Worker | consumer: processes one job at a time
```

- The **poller** thread only receives messages, replies "Got it ⏳", and puts a job on a queue. It never does slow work, so it stays responsive.
- The **worker** thread takes jobs off the queue one at a time and runs the pipeline.
- The **queue** sits between them and absorbs bursts: share ten posts at once and they simply wait their turn.

Processing **one job at a time** is a deliberate choice: it keeps you inside free-tier rate limits, keeps memory low on a small server, and makes logs easy to read.

## BlockingQueue: a queue made for threads

Java's `BlockingQueue` is a thread-safe queue whose `take()` **waits** until an item is available — perfect for a worker that should sleep when there's nothing to do:

```java
BlockingQueue<Job> queue = new LinkedBlockingQueue<>();

// Poller thread (producer)
queue.put(new Job(chatId, url));          // add a job

// Worker thread (consumer)
while (!Thread.currentThread().isInterrupted()) {
    Job job = queue.take();               // waits here until a job arrives
    runJob(job);                          // the try/catch-everything method from lesson 02-03
}
```

> [!warning] In-memory queues forget on restart
> If the bot restarts while three jobs are waiting, an in-memory queue loses them. That's fine for learning. In Module 11 you'll back the queue with a small database table so jobs survive restarts.

## Threads and executors

A **thread** is an independent path of execution inside your program. You could create threads by hand (`new Thread(runnable).start()`), but it's better to let an **executor** manage them:

```java
ExecutorService worker = Executors.newSingleThreadExecutor();   // exactly one background thread

worker.submit(() -> {
    while (!Thread.currentThread().isInterrupted()) {
        try {
            runJob(queue.take());
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();   // shutdown requested: leave the loop
        }
    }
});
```

The executors you'll meet:

| Factory | Threads | Use for |
|---|---|---|
| `newSingleThreadExecutor()` | 1 | Strictly ordered, one-at-a-time work — the bot's pipeline |
| `newFixedThreadPool(n)` | n | Bounded parallel work |
| `newVirtualThreadPerTaskExecutor()` | one cheap virtual thread per task | Lots of tasks that mostly *wait* on I/O |
| `newScheduledThreadPool(n)` | n | Running things later or periodically (retries!) |

## Virtual threads (Java 21)

Traditional ("platform") threads are expensive — each one reserves memory and maps to an operating-system thread, so you can have hundreds, not millions. **Virtual threads** are lightweight threads managed by the JVM. When a virtual thread waits for the network, a file or a process, the JVM parks it and uses the underlying OS thread for something else. You can have *millions*.

```java
try (ExecutorService ex = Executors.newVirtualThreadPerTaskExecutor()) {
    List<Future<String>> results = slides.stream()
            .map(slide -> ex.submit(() -> ocr(slide)))    // OCR each slide concurrently
            .toList();
    for (Future<String> f : results) texts.add(f.get());  // collect in slide order
}   // closing the executor waits for all tasks to finish
```

When to use them in this bot:

- ✅ Waiting on many independent I/O calls at once — e.g. OCR'ing ten slides by running ten `tesseract` processes, or downloading several files.
- ❌ As a way to process *jobs* in parallel — your bottleneck there is rate limits and CPU, not threads. Keep the pipeline single-threaded and parallelise only *inside* a stage where it's safe.

In Spring Boot (Module 3), one property switches the framework's own thread pools to virtual threads: `spring.threads.virtual.enabled=true`.

## Thread safety in plain words

When two threads touch the **same mutable data** at the same time, you can get a **race condition**: the result depends on timing. The classic example:

```java
long processed = 0;            // shared between threads
// thread A and thread B both run:
processed++;                   // read, add one, write back — three steps!
```

If A and B both read `5`, both write `6` — one increment is lost. It works in testing and fails at 2 a.m. Three ways to stay safe, in order of preference:

1. **Don't share mutable data.** Pass immutable records between threads (lesson 02-01). Each job's data belongs to the worker processing it.
2. **Use thread-safe types** for things that really are shared:
   - `AtomicLong` for counters and for Telegram's update `offset`: `offset.set(id + 1)`, `offset.get()`.
   - `ConcurrentHashMap` for shared maps.
   - `BlockingQueue` for handing work between threads.
3. **Synchronise** (`synchronized` blocks or locks) when you must update several things together. Keep the locked section tiny.

> [!analogy] Picture it
> Two people editing the same Google Doc paragraph at the same moment: one person's change can overwrite the other's. Immutable data is like giving each person their own photocopy; atomics and concurrent collections are like a shared doc that merges edits correctly.

## CompletableFuture: chaining async steps

`CompletableFuture` lets you describe "do this, then that, and handle failure" without blocking:

```java
CompletableFuture
        .supplyAsync(() -> download(job), executor)
        .thenApply(files -> extract(files))
        .orTimeout(10, TimeUnit.MINUTES)
        .whenComplete((text, error) -> {
            if (error != null) log.error("Job {} failed", job.shortcode(), error);
        });
```

It's powerful, but for a one-at-a-time pipeline, plain sequential code inside the worker thread is easier to read and debug. Know `CompletableFuture` exists — you'll see it in other people's code and interviews — but don't reach for it first.

## Shutting down cleanly

When you stop the bot (Ctrl+C, or `systemctl stop` on the server), you want the current job to finish or stop safely, not die halfway through writing a note:

```java
Runtime.getRuntime().addShutdownHook(new Thread(() -> {
    worker.shutdownNow();                                   // interrupts the worker's take()/sleep()
    try {
        if (!worker.awaitTermination(30, TimeUnit.SECONDS)) {
            log.warn("Worker didn't stop in 30s");
        }
    } catch (InterruptedException e) {
        Thread.currentThread().interrupt();
    }
}));
```

`shutdownNow()` *interrupts* the worker — which is why handling `InterruptedException` correctly (lesson 02-03) matters. Spring Boot gives you a nicer way to do this with lifecycle callbacks (Module 3), but the mechanism underneath is the same.

## Try it

1. Build a toy producer–consumer: `main` puts 5 fake jobs (strings) into a `LinkedBlockingQueue`, a single-thread executor takes them and "processes" each with `Thread.sleep(1000)` and a print. Note that the producer finishes instantly while the consumer works through them in order.
2. Reproduce a race condition: start 10 threads that each increment a shared `long` 100,000 times. Print the result (it won't be 1,000,000). Fix it with `AtomicLong`.
3. Use `newVirtualThreadPerTaskExecutor()` to run `tesseract --version` (via your `ProcessRunner`) 20 times concurrently and time it versus running them one by one.
4. Add a shutdown hook to your toy worker and press Ctrl+C mid-job. Make sure it prints a clean "stopping" message instead of a stack trace.
5. In your notes, draw the poller → queue → worker diagram and write what happens when you share three posts within five seconds.

## Check yourself

**Q:** Why shouldn't the Telegram polling thread run the pipeline itself?

**A:** The pipeline can take minutes per post. While it runs, the poller can't receive new messages or reply, so the bot seems frozen and messages pile up. Handing work to a background worker keeps the poller responsive.

**Q:** What does `BlockingQueue.take()` do when the queue is empty?

**A:** It blocks — the calling thread waits — until another thread puts an item in (or the thread is interrupted, which throws `InterruptedException`).

**Q:** When are virtual threads a good fit, and when do they not help?

**A:** They shine when many tasks spend most of their time waiting on I/O (network, files, subprocesses). They don't help when the limit is CPU or an external rate limit — then more threads just mean more waiting or more errors.

**Q:** Give two ways to make a shared counter safe across threads.

**A:** Use an `AtomicLong` (atomic increment), or guard the updates with a `synchronized` block. Better still, avoid sharing mutable state where possible.

## Go deeper

- [dev.java: Virtual threads](https://dev.java/learn/new-features/virtual-threads/) — how they work and when to use them.
- [JEP 444: Virtual Threads](https://openjdk.org/jeps/444) — the design, straight from the source.
- [BlockingQueue API docs](https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/concurrent/BlockingQueue.html) — put, take, offer and poll.
