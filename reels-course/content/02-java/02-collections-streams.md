---
id: 02-02
title: Collections, Optional and streams for everyday data wrangling
minutes: 35
summary: Lists, maps and sets (and which implementation to pick), Optional for "maybe there's a value", and streams for transforming data — with examples straight from the bot.
keywords: list map set arraylist hashmap linkedhashmap treemap list.of immutable optional map orelse stream filter map collect groupingby joining flatmap distinct sorted null
---

Your bot constantly juggles groups of things: the entities in a message, the slides of a carousel, the lines of OCR text, the key points per topic, the notes already in the vault. Java's **collections** hold these groups; **streams** transform them; **Optional** handles "there may be nothing here". This lesson covers the 20% of the API you'll use 80% of the time.

## The three collection shapes

| Shape | Interface | Use when | Bot example |
|---|---|---|---|
| Ordered sequence, duplicates allowed | `List<T>` | Order matters | Slides in order, lines of text |
| Unique items | `Set<T>` | You only care whether something is present | Shortcodes already processed, tags on a note |
| Lookup by key | `Map<K,V>` | You find things by a key | Note title → file path, topic → key points |

Always **declare variables by the interface** (`List<Slide> slides = new ArrayList<>()`) so you can switch implementations without touching other code.

### Which implementation?

- **`ArrayList`** — the default list. Fast to read by index and to add at the end. (You will almost never need `LinkedList`.)
- **`HashMap` / `HashSet`** — fastest lookup, but **iteration order is unpredictable**.
- **`LinkedHashMap` / `LinkedHashSet`** — remember insertion order. Use these when the order ends up in output (like the order of sections in a note), so the same input always produces the same file.
- **`TreeMap` / `TreeSet`** — keep keys **sorted**. Use when you want alphabetical output, like a list of topics.

> [!bot] In your bot
> Deterministic output matters more than you'd think. If writing the same post twice produces sections in a different order, your sync tool sees a "changed" file and your Git history fills with noise. Prefer `LinkedHashMap` or `TreeMap` for anything that becomes Markdown.

### Immutable collections

`List.of(...)`, `Set.of(...)`, `Map.of(...)` and `List.copyOf(...)` create collections that **cannot be modified** — any attempt throws `UnsupportedOperationException`. They also reject `null` elements. Use them for anything you hand to other code or keep in a record.

```java
List<String> allowedHosts = List.of("instagram.com", "www.instagram.com", "instagr.am");
Map<String, String> emojiToTag = Map.of("📚", "learning", "💻", "coding");
```

## Optional: an honest "maybe"

Many lookups might find nothing: "find the Instagram link in this message", "find the existing note for this topic". Returning `null` hides that possibility — callers forget to check, and you get a `NullPointerException` far from the cause. **`Optional<T>`** makes it visible in the method signature:

```java
public Optional<String> findInstagramUrl(Message message) { … }
```

The caller *must* deal with the empty case:

```java
String reply = parser.findInstagramUrl(message)
        .map(url -> "Got it, processing " + url)
        .orElse("Send me an Instagram post or reel link.");
```

The most useful methods:

| Method | Does |
|---|---|
| `Optional.of(x)` / `Optional.empty()` / `Optional.ofNullable(x)` | Create one |
| `.map(f)` | Transform the value if present |
| `.filter(p)` | Keep the value only if it passes a test |
| `.orElse(default)` | Value or a default |
| `.orElseGet(() -> compute())` | Value or a lazily computed default |
| `.orElseThrow(() -> new X(...))` | Value or an exception |
| `.ifPresent(v -> ...)` | Do something only if present |

> [!mistake] Don't overuse Optional
> Use `Optional` as a **return type** for "might be absent". Don't use it for fields, method parameters or collections — an empty list already means "nothing", so return `List.of()` rather than `Optional<List<…>>`.

## Streams: describe the transformation, not the loop

A **stream** is a pipeline over a collection: take items, filter some, transform them, collect the result. Example — Telegram gives you a list of entities; you want the URLs of type `"url"`:

```java
List<String> urls = message.entities().stream()
        .filter(e -> e.type().equals("url"))
        .map(e -> message.text().substring(e.offset(), e.offset() + e.length()))
        .toList();
```

Read it top to bottom: *start from entities → keep url ones → turn each into its text → collect into a list.* The same with a loop:

```java
List<String> urls = new ArrayList<>();
for (MessageEntity e : message.entities()) {
    if (e.type().equals("url")) {
        urls.add(message.text().substring(e.offset(), e.offset() + e.length()));
    }
}
```

Both are fine. Streams shine when there are several steps; loops are clearer when there's complex branching or early exits. Use whichever reads better.

### The operations you'll actually use

```java
// 1. Clean OCR lines: trim, drop blanks and duplicates, keep order
List<String> lines = rawLines.stream()
        .map(String::strip)
        .filter(l -> !l.isBlank())
        .distinct()
        .toList();

// 2. Join slide texts into one block, with a separator between slides
String allSlides = slides.stream()
        .map(Slide::text)
        .collect(Collectors.joining("\n\n---\n\n"));

// 3. Flatten: each slide has many lines → one stream of all lines
List<String> everyLine = slides.stream()
        .flatMap(s -> s.text().lines())
        .toList();

// 4. Group key points by topic, keeping topics sorted alphabetically
Map<String, List<KeyPoint>> byTopic = points.stream()
        .collect(Collectors.groupingBy(KeyPoint::topic, TreeMap::new, Collectors.toList()));

// 5. Sort notes by title, case-insensitively
List<Note> sorted = notes.stream()
        .sorted(Comparator.comparing(Note::title, String.CASE_INSENSITIVE_ORDER))
        .toList();

// 6. Build a lookup map: lowercase title → note (last one wins on duplicates)
Map<String, Note> byTitle = notes.stream()
        .collect(Collectors.toMap(n -> n.title().toLowerCase(), n -> n, (a, b) -> b));
```

A few facts about streams worth knowing:

- A stream is **used once**. After `.toList()` it's consumed; make a new one to go again.
- Nothing happens until a **terminal operation** (`toList`, `collect`, `count`, `forEach`…) runs. The steps before it are just a recipe.
- `.toList()` (Java 16+) returns an **unmodifiable** list. `Collectors.toList()` returns a modifiable one. Prefer `.toList()`.
- Don't modify outside variables from inside a stream (`forEach(x -> list.add(x))`) — collect instead.

## Handling null at the edges

Data from outside — JSON, files, other libraries — can contain `null`. Handle it **once, at the boundary**, and keep `null` out of the rest of your code:

```java
String caption = Objects.requireNonNullElse(post.caption(), "");     // null → empty string
List<MessageEntity> ents = Objects.requireNonNullElse(msg.entities(), List.of());
Objects.requireNonNull(chatId, "chatId must not be null");           // fail fast with a clear message
```

Telegram omits `entities` when a message has none, so the parsed field will be `null`. Normalising to `List.of()` right after parsing means no other method ever needs a null check for it.

## Try it

1. Write a method `List<String> cleanLines(String ocrText)` that splits text into lines, strips them, drops blank lines and exact duplicates, and keeps order. Test it with a string where the same header appears on three "slides".
2. Write `Optional<String> firstInstagramUrl(String text)` using the regex from the previous lesson, and use it with `.map(...).orElse(...)` to build a reply message.
3. Create a list of five `KeyPoint(String topic, String text)` records across three topics. Group them by topic into a `TreeMap` and print each topic followed by its points.
4. Print the iteration order of the same five keys put into a `HashMap`, a `LinkedHashMap` and a `TreeMap`. Write in your notes which one you'd use for note sections and why.
5. Try to `add()` to the result of `.toList()` and read the exception.

## Check yourself

**Q:** Why prefer `LinkedHashMap` or `TreeMap` over `HashMap` when the data ends up in a Markdown note?

**A:** `HashMap` iteration order is unpredictable, so the same data could produce sections in a different order each run. `LinkedHashMap` keeps insertion order and `TreeMap` keeps sorted order, so output is deterministic — no spurious file changes for sync or Git.

**Q:** When should a method return `Optional<T>`, and when should it return an empty list?

**A:** Return `Optional<T>` when a single value may be absent (like "the Instagram URL in this message"). For collections, return an empty list — it already expresses "nothing" without extra wrapping.

**Q:** What's the difference between `.toList()` and `.collect(Collectors.toList())`?

**A:** `.toList()` returns an unmodifiable list; `Collectors.toList()` returns a mutable one (in practice an `ArrayList`). Prefer `.toList()` unless you really need to modify the result.

**Q:** Telegram omits the `entities` field for plain messages. Where should you handle that?

**A:** At the boundary, right after parsing — normalise `null` to `List.of()` so the rest of the code never has to check for null.

## Go deeper

- [dev.java: The Collections Framework](https://dev.java/learn/api/collections-framework/) — interfaces and implementations explained.
- [dev.java: The Stream API](https://dev.java/learn/api/streams/) — from basics to collectors.
- [Optional API docs](https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/Optional.html) — every method.
