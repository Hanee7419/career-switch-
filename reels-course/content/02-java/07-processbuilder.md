---
id: 02-07
title: Running other programs from Java (ProcessBuilder)
minutes: 40
summary: Call yt-dlp, gallery-dl, ffmpeg and tesseract safely from Java — arguments as a list (never a shell string), capturing output without deadlocks, timeouts, exit codes, and PATH surprises under systemd.
keywords: processbuilder process command arguments shell injection redirect output stderr exit code waitfor timeout destroyforcibly path environment working directory deadlock pipe buffer
---

The heavy lifting in your pipeline — downloading from Instagram, converting video, reading slides — is done by battle-tested command-line tools written in Python and C: `gallery-dl`, `yt-dlp`, `ffmpeg`, `tesseract`. Rewriting any of them in Java would take months. Instead, your Java code **runs them as separate processes** and reads their results. `ProcessBuilder` is how.

## The basic shape

```java
ProcessBuilder pb = new ProcessBuilder(
        "tesseract", "/tmp/job/slide1.jpg", "stdout", "-l", "eng+hin");
pb.redirectErrorStream(true);                 // merge stderr into stdout
Process p = pb.start();

String output = new String(p.getInputStream().readAllBytes(), StandardCharsets.UTF_8);
int exitCode = p.waitFor();

if (exitCode != 0) {
    throw new IllegalStateException("tesseract failed (" + exitCode + "): " + output);
}
System.out.println(output);   // the recognised text
```

- The **command and every argument are separate list items**.
- `start()` launches the program; your Java code continues immediately.
- `getInputStream()` is the program's *output* (it's "input" from Java's point of view).
- `waitFor()` blocks until the program exits and returns its **exit code**: by convention `0` means success; anything else is failure.

## Arguments as a list: why it matters for security

You might be tempted to write one string and let a shell split it:

```java
// ❌ NEVER do this with outside input
new ProcessBuilder("bash", "-c", "yt-dlp -o out.mp4 " + url).start();
```

If `url` came from a Telegram message and someone sends `https://x.com/; rm -rf ~`, the shell happily runs `rm -rf ~`. This is **command injection**, one of the oldest and most damaging security bugs.

With a list, there is no shell. Each item is passed to the program *as one argument, verbatim* — semicolons, spaces and quotes have no special meaning:

```java
// ✅ The URL is just one argument, whatever it contains
new ProcessBuilder("yt-dlp", "-o", outTemplate, url).start();
```

Even so, validate inputs first (your bot only accepts URLs that match the Instagram regex), and put `--` before user-supplied values where the tool supports it, so a value starting with `-` can't be mistaken for an option.

## The deadlock trap: always drain the output

The operating system connects a process's output to Java through a **pipe** with a small buffer (often 64 KB). If the program writes more than that and nobody reads it, the program **blocks** waiting for space — while your Java code blocks in `waitFor()` waiting for the program to finish. Both wait forever.

`yt-dlp` and `ffmpeg` print a *lot* of progress output, so this bites quickly. Three safe options:

1. **Read the output fully before `waitFor()`** (as in the first example) — fine for small, bounded output.
2. **Redirect output to a file**, so there's no pipe to fill:

```java
Path log = workDir.resolve("ffmpeg.log");
pb.redirectErrorStream(true);
pb.redirectOutput(log.toFile());
```

3. **Discard it** if you truly don't need it: `pb.redirectOutput(ProcessBuilder.Redirect.DISCARD)`.

For the bot, option 2 is best: you keep the log for debugging failed jobs, and nothing can deadlock.

## Timeouts: never wait forever

A downloader can hang on a stalled connection. Always use the timed `waitFor` and kill the process if it overruns:

```java
boolean finished = p.waitFor(5, TimeUnit.MINUTES);
if (!finished) {
    p.destroy();                            // polite: ask it to stop (SIGTERM on Linux)
    if (!p.waitFor(10, TimeUnit.SECONDS)) {
        p.destroyForcibly();                // not polite (SIGKILL)
    }
    throw new TemporaryFailureException("Timed out after 5 minutes", Duration.ofMinutes(10), null);
}
```

## A reusable ProcessRunner

Wrap all of this once and use it everywhere:

```java
public record ProcessResult(int exitCode, String output, boolean timedOut) {
    public boolean ok() { return !timedOut && exitCode == 0; }
}

public class ProcessRunner {
    public ProcessResult run(List<String> command, Path workDir, Duration timeout) {
        try {
            Files.createDirectories(workDir);
            Path log = Files.createTempFile(workDir, ".proc-", ".log");
            Process p = new ProcessBuilder(command)
                    .directory(workDir.toFile())          // run inside the job's folder
                    .redirectErrorStream(true)
                    .redirectOutput(log.toFile())         // no pipe → no deadlock
                    .start();

            boolean done = p.waitFor(timeout.toMillis(), TimeUnit.MILLISECONDS);
            if (!done) {
                p.destroy();
                if (!p.waitFor(10, TimeUnit.SECONDS)) p.destroyForcibly();
            }
            String out = Files.readString(log);
            String tail = out.length() > 4000 ? out.substring(out.length() - 4000) : out;   // last lines hold the error
            return new ProcessResult(done ? p.exitValue() : -1, tail, !done);
        } catch (IOException e) {
            // Most often: the program isn't installed or isn't on PATH
            throw new IllegalStateException("Could not start " + command.get(0) + ": " + e.getMessage(), e);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw new IllegalStateException("Interrupted while running " + command.get(0), e);
        }
    }
}
```

Using it:

```java
ProcessResult r = runner.run(
        List.of("ffmpeg", "-y", "-i", "reel.mp4", "-vn", "-ac", "1", "-ar", "16000", "audio.wav"),
        workDir, Duration.ofMinutes(3));
if (!r.ok()) {
    throw new IllegalStateException("ffmpeg failed: " + r.output());
}
```

(That ffmpeg command pulls a mono, 16 kHz audio track out of a reel — exactly what Whisper wants. Module 5 explains every flag.)

## Exit codes are a language

Tools document what their exit codes mean, and good error handling uses them. A few examples you'll meet:

| Tool | Code | Meaning |
|---|---|---|
| Most tools | `0` | Success |
| Most tools | `1` | Generic failure |
| `gallery-dl` | non-zero | One or more downloads failed (the log says which, e.g. `401 Unauthorized` → cookies expired) |
| Your `ProcessRunner` | `-1` | Your own convention: timed out |
| `127` (from a shell) | — | "Command not found" |

Combine the exit code with **patterns in the output** to classify failures into temporary vs permanent (lesson 02-03). For example, output containing `401` or `login required` → "refresh your cookies" (permanent until you act); `429` or `rate limit` → temporary.

## PATH: "works in my terminal, not in my service"

When you type `yt-dlp`, your shell finds it by searching the folders listed in the **PATH** environment variable. `pipx` installed it into `~/.local/bin`, which your login shell adds to PATH. But a program started by **systemd** (Module 10) gets a minimal PATH that usually *doesn't* include `~/.local/bin`. Result: `IOException: Cannot run program "yt-dlp": error=2, No such file or directory`.

Fixes, best first:

1. **Configure absolute paths** to each tool (`/home/bot/.local/bin/yt-dlp`) in your app's config.
2. Or set PATH in the service definition.
3. Or set it for the child process from Java:

```java
pb.environment().put("PATH", "/home/bot/.local/bin:/usr/local/bin:/usr/bin:/bin");
```

`pb.environment()` is a copy of your own environment that the child will receive — you can add, change or remove variables (for example, removing secrets that the child process doesn't need).

## Try it

1. Run `echo hello` from Java with `ProcessBuilder`, capture the output and exit code. Then run `ls /does-not-exist` and observe the non-zero exit code and the error text.
2. Demonstrate the deadlock: run a command that prints a lot (`yes | head -c 2000000` needs a shell — instead use `seq 1 500000`), call `waitFor()` *before* reading output, and watch it hang. Then fix it with `redirectOutput` to a file.
3. Implement `ProcessRunner` and use it to run `tesseract --version` and `ffmpeg -version`.
4. Run `sleep 30` with a 2-second timeout and confirm the process is killed (check with `ps aux | grep sleep`).
5. Start your program with an empty PATH (`env -i /usr/bin/java ...` or set it in IntelliJ's run configuration) and observe the "Cannot run program" error. Then fix it with an absolute path.

## Check yourself

**Q:** Why must you never build a shell command string containing a URL from a Telegram message?

**A:** The shell interprets special characters like `;`, `|`, `$()` and backticks, so crafted input could run arbitrary commands (command injection). Passing arguments as a list to `ProcessBuilder` bypasses the shell; each value is delivered verbatim as one argument.

**Q:** Why can a process "hang" even though it finished its real work?

**A:** If its output goes to a pipe that Java never reads, the pipe's small buffer fills, and the process blocks writing more output. Meanwhile Java waits in `waitFor()`. Draining the output, redirecting it to a file or discarding it prevents this deadlock.

**Q:** What's the difference between `destroy()` and `destroyForcibly()`?

**A:** On Linux, `destroy()` sends SIGTERM, letting the program clean up and exit gracefully. `destroyForcibly()` sends SIGKILL, which ends it immediately with no cleanup. Try the polite one first, then force it after a short wait.

**Q:** Your bot works when you run `java -jar` in a terminal, but under systemd it fails with "Cannot run program yt-dlp". Why?

**A:** systemd starts services with a minimal PATH that doesn't include `~/.local/bin` where pipx installed the tool. Configure absolute tool paths (or set PATH for the service or the child process).

## Go deeper

- [ProcessBuilder API docs](https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/lang/ProcessBuilder.html) — redirects, environment, directory.
- [OWASP: Command Injection](https://owasp.org/www-community/attacks/Command_Injection) — how the attack works and how to prevent it.
