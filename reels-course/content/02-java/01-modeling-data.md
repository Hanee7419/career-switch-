---
id: 02-01
title: "Modeling data: classes, records, enums and sealed types"
minutes: 35
summary: How to describe the bot's world in Java — immutable records for data, enums for fixed choices, sealed interfaces for "one of these outcomes", and a package layout that keeps things tidy.
keywords: java record class enum sealed interface pattern matching switch immutability compact constructor list.copyof package structure domain model
---

Before your bot can do anything, you need Java types that describe its world: a Telegram message, an Instagram post, a slide, an extracted text, a note. Getting these **data types** right makes every later piece simpler. Getting them wrong — mutable objects passed everywhere, `null`s meaning five different things — makes every later piece fragile.

## Records: the right tool for data

Since Java 16, a **record** is a class whose job is to *carry data*. One line:

```java
public record Slide(int index, Path imageFile) { }
```

gives you, automatically:

- a constructor `new Slide(1, path)`,
- accessor methods `slide.index()` and `slide.imageFile()` (no `get` prefix),
- `equals()` and `hashCode()` based on the values, and
- a readable `toString()`: `Slide[index=1, imageFile=/tmp/x/1.jpg]`.

And crucially, its fields are **final**: once a `Slide` exists, it can't change.

### Why immutability matters here

Your bot passes data between stages, and later between threads. If an object can change after creation, any stage could modify it while another stage is reading it — bugs that are almost impossible to reproduce. An immutable record is safe to share anywhere. When something needs to "change", you create a new record instead:

```java
public record ExtractedText(String caption, String slidesText, String transcript) {
    public ExtractedText withTranscript(String t) {
        return new ExtractedText(caption, slidesText, t);   // a new object; the old one is untouched
    }
}
```

### Validating in a compact constructor

Records can check their inputs. A **compact constructor** runs before the fields are set:

```java
public record InstagramPost(String shortcode, PostKind kind, String canonicalUrl) {
    public InstagramPost {
        Objects.requireNonNull(shortcode, "shortcode");
        Objects.requireNonNull(kind, "kind");
        if (!shortcode.matches("[A-Za-z0-9_-]{5,}")) {
            throw new IllegalArgumentException("Not a valid shortcode: " + shortcode);
        }
    }
}
```

Now it's *impossible* to create an `InstagramPost` with a garbage shortcode. Every method that receives one can trust it. This is called making **invalid states unrepresentable**, and it removes whole categories of `if (x == null)` checks.

### Watch out: records with lists

A record's *field* is final, but a `List` inside it can still be changed by whoever holds the original list:

```java
var files = new ArrayList<Path>();
var post = new DownloadedPost("abc", files);
files.add(Path.of("/evil"));   // post.files() just changed!
```

Fix it with a defensive copy in the compact constructor:

```java
public record DownloadedPost(String shortcode, List<Path> files) {
    public DownloadedPost {
        files = List.copyOf(files);   // immutable copy; also rejects null elements
    }
}
```

## Enums: a fixed set of choices

When a value can only be one of a few known options, use an **enum**, never a string:

```java
public enum PostKind {
    POST, REEL;   // what the link tells us; the downloader later learns whether a POST is one image, a carousel or a video

    public String urlSegment() {
        return this == REEL ? "reel" : "p";
    }
}
```

With a string (`"carousel"`, `"Carousel"`, `"carrousel"`…) a typo compiles and fails at runtime. With an enum, it doesn't compile. Enums can have fields and methods too, which is handy for things like job states:

```java
public enum JobStatus {
    QUEUED, DOWNLOADING, EXTRACTING, THINKING, WRITING, DONE, FAILED;

    public boolean isFinished() {
        return this == DONE || this == FAILED;
    }
}
```

## Sealed interfaces: "exactly one of these outcomes"

A pipeline step can end in several different ways, each carrying different data. A download might succeed with files, fail permanently ("post is private"), or fail temporarily ("rate limited, try later"). Model that directly:

```java
public sealed interface DownloadResult
        permits DownloadResult.Success, DownloadResult.PermanentFailure, DownloadResult.TemporaryFailure {

    record Success(DownloadedPost post) implements DownloadResult { }
    record PermanentFailure(String reason) implements DownloadResult { }
    record TemporaryFailure(String reason, Duration retryAfter) implements DownloadResult { }
}
```

`sealed` + `permits` tells the compiler: *these three are the only possibilities*. Then, with Java 21's pattern matching for `switch`, you handle each case — and the compiler **refuses to compile** if you forget one:

```java
String reply = switch (result) {
    case DownloadResult.Success s           -> "Got " + s.post().files().size() + " files";
    case DownloadResult.PermanentFailure f  -> "Can't download this post: " + f.reason();
    case DownloadResult.TemporaryFailure t  -> "Instagram is busy, retrying in " + t.retryAfter().toMinutes() + " min";
};
```

No `default` branch is needed, because the compiler knows the list is complete. If you later add a fourth outcome, every `switch` that doesn't handle it becomes a compile error — the compiler finds your missing cases for you.

> [!analogy] Picture it
> A sealed interface is like a form with a fixed set of tick boxes: "Delivered / Returned / Delayed". Whoever processes the form must have a plan for every box, and nobody can invent a new box without everyone being told.

## Classes: for things with behaviour and dependencies

Records carry data. **Classes** are for things that *do* work and hold dependencies — services:

```java
public class ShortcodeParser {
    private static final Pattern IG = Pattern.compile(
        "https?://(?:www\\.)?instagram\\.com/(?:[A-Za-z0-9_.]+/)?(p|reel|reels|tv)/([A-Za-z0-9_-]+)");

    public Optional<InstagramPost> parse(String text) {
        Matcher m = IG.matcher(text);
        if (!m.find()) return Optional.empty();
        PostKind kind = m.group(1).startsWith("reel") ? PostKind.REEL : PostKind.POST;
        String code = m.group(2);
        String url = "https://www.instagram.com/" + kind.urlSegment() + "/" + code + "/";
        return Optional.of(new InstagramPost(code, kind, url));
    }
}
```

A rule of thumb that will serve you for years: **data in records, behaviour in classes, choices in enums, outcomes in sealed interfaces.**

## A package layout for the bot

Organise by **feature**, not by technical type. Instead of `models/`, `services/`, `utils/`, group code by what it's about:

```text
src/main/java/dev/hanisha/reelsbot/
├── ReelsBotApplication.java
├── telegram/      ← talking to Telegram: poller, client, update records
├── instagram/     ← links, shortcodes, downloaders
├── extract/       ← OCR, speech-to-text, text cleaning
├── llm/           ← LLM client, prompts, response records
├── notes/         ← note model, Markdown writer, vault paths
└── pipeline/      ← jobs, queue, the orchestration of stages
```

When OCR breaks, you open `extract/`. When you swap LLM providers, only `llm/` changes. Feature packages make the architecture visible in the folder tree.

## Naming conventions (quick reference)

| Thing | Convention | Example |
|---|---|---|
| Class, record, enum, interface | `PascalCase` noun | `InstagramPost`, `NoteWriter` |
| Method | `camelCase` verb | `parse()`, `writeSourceNote()` |
| Variable, field | `camelCase` | `shortcode`, `slideFiles` |
| Constant | `UPPER_SNAKE_CASE` | `MAX_SLIDES` |
| Package | lowercase, dotted | `dev.hanisha.reelsbot.notes` |

## Try it

1. Create a plain Java project (IntelliJ → New Project → Java, JDK 21+, build system Maven). In it, create the records `Slide`, `InstagramPost` (with the compact-constructor validation) and `DownloadedPost` (with `List.copyOf`).
2. Write a `main` method that tries to create an `InstagramPost` with the shortcode `"../../etc"`. Confirm it throws, and read the message.
3. Reproduce the "record with a list" bug: create `DownloadedPost` *without* `List.copyOf`, modify the original list, and print the record. Then add the copy and show the bug is gone.
4. Write the `DownloadResult` sealed interface and a `switch` over it. Then add a fourth record (`Skipped`) to `permits` and watch the compiler complain about your `switch`. Fix it.
5. Sketch (in your notes) the package tree for your bot and list two classes that will live in each package.

## Check yourself

**Q:** What does a Java record generate for you, and why are records a good fit for pipeline data?

**A:** A canonical constructor, accessor methods, `equals`/`hashCode` by value, and `toString`. Their fields are final, so the data can't change after creation — which makes records safe to pass between pipeline stages and threads without surprise modifications.

**Q:** A record has a `List<Path> files` field. Why might it still not be immutable, and how do you fix it?

**A:** The field reference is final, but the list object itself may be a mutable `ArrayList` that the caller still holds and can modify. Copying it with `List.copyOf(files)` in the compact constructor stores an unmodifiable copy instead.

**Q:** What advantage does a `sealed` interface give you in a `switch`?

**A:** The compiler knows every permitted subtype, so it can check the switch is exhaustive. You don't need a `default`, and if a new subtype is added later, every switch that doesn't handle it fails to compile — you can't silently forget a case.

**Q:** Why use an enum `PostKind` instead of a `String` like `"reel"`?

**A:** An enum restricts values to a fixed set checked at compile time, so typos and unexpected values can't sneak in. It can also carry behaviour (like `urlSegment()`), and switches over it can be checked for completeness.

## Go deeper

- [dev.java: Records](https://dev.java/learn/records/) — the official tutorial.
- [dev.java: Enums](https://dev.java/learn/classes-objects/enums/) — enums with fields and methods.
- [JEP 441: Pattern Matching for switch](https://openjdk.org/jeps/441) — the Java 21 feature behind exhaustive switches.
