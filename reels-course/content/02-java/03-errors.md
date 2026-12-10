---
id: 02-03
title: "Errors done right: exceptions, cleanup and reading stack traces"
minutes: 35
summary: Checked vs unchecked exceptions, try-with-resources, wrapping errors with context, deciding what's retryable, and how to read a stack trace in 30 seconds.
keywords: exception checked unchecked runtimeexception ioexception interruptedexception try catch finally try-with-resources autocloseable custom exception cause stack trace caused by retryable
---

A bot that runs unattended for months will hit every kind of failure: networks drop, Instagram blocks a download, the disk fills, an LLM returns garbage. The difference between a bot that's a joy to maintain and one that silently stops working is almost entirely **how it handles errors**. This lesson gives you the habits.

## What an exception is

When something goes wrong, Java **throws** an exception: an object describing the problem. It travels *up* the call stack — out of the current method, into its caller, and so on — until some code **catches** it. If nobody does, the thread dies with a stack trace.

```java
try {
    String text = Files.readString(path);
    process(text);
} catch (NoSuchFileException e) {
    log.warn("File vanished before we could read it: {}", path);
} catch (IOException e) {
    throw new UncheckedIOException("Could not read " + path, e);
}
```

## Checked vs unchecked

Java has two families, and the difference is about the *compiler*:

| | Checked | Unchecked |
|---|---|---|
| Extends | `Exception` (but not `RuntimeException`) | `RuntimeException` |
| Compiler forces you to handle or declare it? | **Yes** (`throws IOException`) | No |
| Typical meaning | Expected problems outside your control | Bugs, or problems you choose not to force on callers |
| Examples | `IOException`, `InterruptedException` | `NullPointerException`, `IllegalArgumentException`, `IllegalStateException` |

Modern Java style (and Spring) leans towards **unchecked exceptions** for application errors, wrapping checked ones at the boundary where they occur:

```java
public String readNote(Path p) {
    try {
        return Files.readString(p);
    } catch (IOException e) {
        throw new UncheckedIOException("Could not read note " + p, e);   // keep the cause!
    }
}
```

## Always keep the cause

When you wrap an exception, pass the original as the **cause** (the second constructor argument). Otherwise the real reason disappears:

```java
// Bad: the original error and its stack trace are lost
catch (IOException e) { throw new DownloadException("Download failed"); }

// Good: context added, original kept
catch (IOException e) { throw new DownloadException("Download failed for " + shortcode, e); }
```

The printed stack trace will then show both, linked by `Caused by:`.

## Custom exceptions that carry meaning

Create a small set of your own exceptions that describe *your* problems. For the bot, the most useful distinction is **will retrying help?**

```java
/** Retrying later might succeed: timeouts, 429, 5xx, Instagram "please wait". */
public class TemporaryFailureException extends RuntimeException {
    private final Duration retryAfter;
    public TemporaryFailureException(String message, Duration retryAfter, Throwable cause) {
        super(message, cause);
        this.retryAfter = retryAfter;
    }
    public Duration retryAfter() { return retryAfter; }
}

/** Retrying will never help: private post, deleted post, unsupported link. */
public class PermanentFailureException extends RuntimeException {
    public PermanentFailureException(String message, Throwable cause) { super(message, cause); }
}
```

Now the job runner (Module 11) has a simple rule: *temporary → schedule a retry; permanent → mark failed and tell the user.* Classifying errors at the point where you understand them, and acting on the class at the top, is the core of reliable pipelines.

## Cleanup: try-with-resources

Files, network streams and processes are **resources**: they hold something from the operating system that must be released. If an exception happens between opening and closing, a plain `close()` call is skipped and the resource leaks. **try-with-resources** closes it no matter what:

```java
try (var lines = Files.lines(path)) {            // Stream<String> holding an open file
    return lines.filter(l -> l.startsWith("#")).count();
}                                                // closed here, even if an exception was thrown
```

Anything implementing `AutoCloseable` works in the parentheses, and you can open several, separated by `;`. They're closed in reverse order.

> [!mistake] Forgetting to close `Files.list` and `Files.walk`
> These return streams that hold an open directory handle. In a long-running bot, forgetting try-with-resources slowly leaks handles until the OS says "Too many open files". Always wrap them.

## The special one: InterruptedException

When a thread is waiting (sleeping, waiting on a queue, waiting for a process) and something asks it to stop — for example, your app is shutting down — Java throws `InterruptedException`. **Never swallow it.** Either let it propagate, or restore the interrupt flag so the code above you knows a stop was requested:

```java
try {
    Thread.sleep(backoff.toMillis());
} catch (InterruptedException e) {
    Thread.currentThread().interrupt();   // re-set the flag
    return;                                // and stop what we're doing
}
```

Swallowing it is why some programs refuse to shut down cleanly.

## Where to catch: only where you can do something

Catch an exception only if you can **handle** it — retry, use a fallback, or turn it into a useful message. Otherwise, let it fly to a place that can. In the bot, there are exactly two such places:

1. **Low level, to classify:** the downloader catches tool errors and throws `TemporaryFailureException` or `PermanentFailureException` with context.
2. **Top level, to contain:** the job runner catches *everything* for one job, logs it with the post's shortcode, updates the job status and tells you on Telegram. One bad post must never kill the bot.

```java
void runJob(Job job) {
    try {
        pipeline.process(job);
        jobs.markDone(job.id());
    } catch (TemporaryFailureException e) {
        jobs.scheduleRetry(job.id(), e.retryAfter());
        log.warn("Job {} will retry: {}", job.shortcode(), e.getMessage());
    } catch (Exception e) {                 // the one place a broad catch is right
        jobs.markFailed(job.id(), e.getMessage());
        log.error("Job {} failed", job.shortcode(), e);   // pass e last to log the stack trace
        telegram.send(job.chatId(), "❌ Couldn't process this post: " + e.getMessage());
    }
}
```

> [!warning] The two cardinal sins
> 1. **Empty catch blocks** (`catch (Exception e) {}`) — the error vanishes and you'll never know why notes stopped appearing.
> 2. **Catching and only printing** (`e.printStackTrace()`) and then carrying on as if nothing happened — the program continues in a broken state.

## Reading a stack trace in 30 seconds

```text
dev.hanisha.reelsbot.instagram.DownloadException: Download failed for DAbc123XyZ
    at dev.hanisha.reelsbot.instagram.GalleryDlDownloader.download(GalleryDlDownloader.java:58)
    at dev.hanisha.reelsbot.pipeline.Pipeline.process(Pipeline.java:31)
    at dev.hanisha.reelsbot.pipeline.JobRunner.runJob(JobRunner.java:44)
    at java.base/java.lang.Thread.run(Thread.java:1583)
Caused by: java.io.IOException: gallery-dl exited with code 4: [instagram][error] HttpError: '401 Unauthorized'
    at dev.hanisha.reelsbot.process.ProcessRunner.run(ProcessRunner.java:40)
    ... 3 more
```

1. **Top line:** the exception type and message — *what* happened at your level.
2. **The `at` lines:** where, newest call first. Find the **first line in your own package** — that's where to look.
3. **`Caused by:`** — the underlying reason. Read the **last** `Caused by` first: it's the root cause. Here: gallery-dl got `401 Unauthorized` → your Instagram cookies have expired.

## Try it

1. Write `readNote(Path)` that wraps `IOException` in `UncheckedIOException` with the path in the message. Call it on a missing file and read the full stack trace, including `Caused by`.
2. Create `TemporaryFailureException` and `PermanentFailureException`. Write a method that throws one or the other based on an HTTP status code (429/5xx → temporary; 4xx → permanent), and a test `main` that tries several codes.
3. Write a loop that opens `Files.list(dir)` 50,000 times *without* try-with-resources on a test folder and watch what happens (on Linux you'll likely get "Too many open files"). Fix it with try-with-resources.
4. Write a method that sleeps for 10 seconds in a background thread, interrupt it from `main` after 1 second, and handle `InterruptedException` correctly.
5. In your notes, list five failures your bot could hit and classify each as temporary or permanent.

## Check yourself

**Q:** Why should you pass the original exception as the cause when wrapping it?

**A:** So the root cause and its stack trace are preserved. The new exception adds context ("for post DAbc123XyZ"), and the `Caused by:` section still shows the real underlying error.

**Q:** Where in the bot is a broad `catch (Exception e)` appropriate?

**A:** At the top level of processing one job: it contains any failure to that single post, records it, informs the user and lets the bot carry on. Deeper down, catch specific exceptions only where you can handle or classify them.

**Q:** What should you do when you catch `InterruptedException`?

**A:** Either let it propagate, or call `Thread.currentThread().interrupt()` to restore the interrupt flag and then stop the current work. Swallowing it prevents clean shutdown.

**Q:** A stack trace has three `Caused by:` sections. Which do you read first?

**A:** The last one — it's the root cause. The ones above it are wrappers that added context on the way up.

## Go deeper

- [dev.java: Exceptions](https://dev.java/learn/exceptions/) — the official tutorial.
- [The try-with-resources statement](https://docs.oracle.com/javase/tutorial/essential/exceptions/tryResourceClose.html) — Oracle's classic explanation.
