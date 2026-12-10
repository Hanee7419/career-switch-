---
id: 02-04
title: "Text, Unicode and regex: handling real-world captions"
minutes: 40
summary: Why "length" lies, UTF-8 vs UTF-16, emoji and Devanagari, normalising the fancy fonts creators use, regular expressions you'll need, and turning any title into a safe file name.
keywords: string unicode code point utf-8 utf-16 surrogate emoji devanagari hindi normalizer nfkc charset regex pattern matcher group slug filename sanitize text block
---

Instagram captions are the wildest text you'll ever process: emoji, Hindi and Telugu mixed with English, "𝗯𝗼𝗹𝗱" letters that aren't really letters, invisible characters, hashtags, and line breaks everywhere. Your bot must read all of it, clean it, and turn titles into file names that work on Linux, iPhone and Dropbox. This lesson gives you the tools.

## Characters, code points and bytes

Three layers, often confused:

1. **Character** (what a human sees): `अ`, `é`, `👍🏽`.
2. **Code point** (Unicode's number for a character): `अ` is `U+0905`; `👍` is `U+1F44D`.
3. **Bytes** (how it's stored or sent): depends on the **encoding**.

**UTF-8** is the encoding of the web, JSON and Linux files. It uses 1 byte for ASCII (`a`), 2 for many European letters (`é`), 3 for Devanagari (`अ`) and most symbols (`✅`), and 4 for emoji (`👍`). That's why `Content-Length` counted ✅ as 3 bytes back in lesson 01-02.

### Java strings are UTF-16 — and `length()` lies

Inside Java, a `String` is a sequence of 16-bit `char` units (UTF-16). Most characters fit in one `char`, but emoji and other characters above `U+FFFF` need **two** (a "surrogate pair"):

```java
"hello".length()            // 5
"अनु".length()              // 3 — three code points, each one char
"👍".length()               // 2 — one emoji, two chars!
"👍".codePointCount(0, 2)   // 1
"👍🏽".codePoints().count()   // 2 — thumbs-up + skin-tone modifier
```

Practical consequences:

- **Never cut a string at an arbitrary index** — `substring(0, 100)` can split an emoji in half and produce a broken character. Cut at code point boundaries, or trim at a space.
- **Telegram's limits and entity offsets are measured in UTF-16 units** — which happens to match Java's `length()` and `substring()` exactly. That's lucky: `text.substring(entity.offset(), entity.offset() + entity.length())` just works.

### Always say which encoding

When converting between bytes and text, name the charset. Since Java 18, the default is UTF-8 everywhere, but being explicit documents intent and protects you on older setups:

```java
byte[] bytes = text.getBytes(StandardCharsets.UTF_8);
String back  = new String(bytes, StandardCharsets.UTF_8);
String file  = Files.readString(path, StandardCharsets.UTF_8);
```

## Normalisation: making "the same" text actually the same

Creators love Unicode "fonts" for emphasis: `𝗦𝗽𝗿𝗶𝗻𝗴 𝗕𝗼𝗼𝘁` and `𝘚𝘱𝘳𝘪𝘯𝘨`. These aren't styled letters — they're different characters (Mathematical Bold Sans-Serif S is `U+1D5E6`). To a search engine, an LLM's tokenizer or your duplicate-detection code, `𝗦𝗽𝗿𝗶𝗻𝗴` is not `Spring`.

**Unicode normalisation** fixes this. The **NFKC** form maps "compatibility" characters to their plain equivalents:

```java
import java.text.Normalizer;

String raw = "𝗦𝗽𝗿𝗶𝗻𝗴 𝗕𝗼𝗼𝘁 ﬁxes";
String clean = Normalizer.normalize(raw, Normalizer.Form.NFKC);
// "Spring Boot fixes"  — bold letters → plain, the "ﬁ" ligature → "fi"
```

NFKC also unifies characters that look identical but are encoded differently (`é` as one code point vs `e` + combining accent). Apply it to captions and OCR text **once, early**, before any comparison or LLM call.

> [!warning] Don't NFKC everything blindly
> NFKC also turns `²` into `2` and full-width characters into normal ones. That's what you want for matching and file names, but keep the *original* caption in the source note so nothing is lost.

### Invisible troublemakers

Captions often contain characters you can't see: zero-width spaces (`U+200B`), zero-width joiners (`U+200D`, which glue emoji together like 👨‍💻), non-breaking spaces (`U+00A0`) and byte-order marks (`U+FEFF`). They break exact matching and file names. Strip the ones that aren't meaningful:

```java
String visible = text.replaceAll("[\\u200B\\u2060\\uFEFF]", "")   // zero-width space, word joiner, BOM
                     .replace(' ', ' ');                     // non-breaking → normal space
```

(Leave `U+200D` alone in captions you store — removing it breaks emoji sequences — but drop it when making file names.)

## Regular expressions: patterns in text

A **regex** describes a text pattern. Your bot uses them to find links, hashtags and mentions, and to clean text. The essentials:

| Pattern | Matches |
|---|---|
| `.` | any character (except newline) |
| `\d`, `\w`, `\s` | digit, word character, whitespace |
| `[A-Za-z0-9_-]` | one character from the set |
| `x*`, `x+`, `x?` | zero or more, one or more, optional |
| `x{5,}` | five or more |
| `(…)` | a capturing group you can extract |
| `(?:…)` | a group that doesn't capture |
| `^`, `$` | start / end of input (or line, with `MULTILINE`) |
| `\p{L}`, `\p{M}`, `\p{N}` | any Unicode letter, combining mark, number |

In Java, backslashes must be doubled inside string literals: the regex `\d+` is written `"\\d+"`.

```java
// Compile once (it's expensive), reuse forever
private static final Pattern HASHTAG = Pattern.compile("#([\\p{L}\\p{M}\\p{N}_]+)");

List<String> hashtags(String caption) {
    Matcher m = HASHTAG.matcher(caption);
    List<String> tags = new ArrayList<>();
    while (m.find()) {
        tags.add(m.group(1).toLowerCase(Locale.ROOT));
    }
    return tags;
}
// hashtags("Learn #SpringBoot and #जावा today #100DaysOfCode") → [springboot, जावा, 100daysofcode]
```

Using `\p{L}\p{M}` instead of `[a-z]` means Hindi hashtags work too — Devanagari vowel signs are *combining marks* (`\p{M}`), so a letter-only class would cut words apart.

> [!tip] Test regexes interactively
> Paste your pattern and some real captions into a regex tester (set to the Java flavour) before writing code. Ten minutes there saves an hour of debugging.

## Text blocks: multi-line strings for prompts and templates

You'll write long prompts and Markdown templates. **Text blocks** (Java 15+) keep them readable:

```java
String prompt = """
        You turn Instagram posts into study notes.
        Return JSON with: title, summary, keyPoints, topics.

        Caption:
        %s
        """.formatted(caption);
```

The indentation common to all lines is removed automatically. `.formatted(...)` fills `%s` placeholders.

## Turning a title into a safe file name

Your notes are files, and the LLM will happily suggest a title like `Spring @Transactional: what "propagation" REALLY means? 🤯`. File names have rules on every system involved:

- **Linux:** only `/` and the null character are forbidden.
- **Windows / iPhone Files / many sync tools:** also forbid `\ : * ? " < > |`.
- **Obsidian links:** `#`, `^`, `[`, `]` and `|` break `[[wikilinks]]`.
- **Dropbox** (and therefore Dropbox-based sync): has trouble with emoji and some special characters in names.

So the bot needs one careful function:

```java
public static String safeFileName(String title) {
    String s = Normalizer.normalize(title, Normalizer.Form.NFKC);
    s = s.replaceAll("[\\\\/:*?\"<>|#^\\[\\]]", " ");          // characters that break files or links
    s = s.replaceAll("[^\\p{L}\\p{M}\\p{N} ._()&,'+-]", "");   // drop emoji and other symbols
    s = s.replaceAll("\\s+", " ").strip();                    // collapse spaces
    s = s.replaceAll("^[.\\s]+|[.\\s]+$", "");                 // no leading/trailing dots or spaces
    if (s.isEmpty()) s = "Untitled";
    if (s.length() > 80) s = s.substring(0, 80).strip();      // fine: emoji already removed above
    return s;
}
// safeFileName("Spring @Transactional: what \"propagation\" REALLY means? 🤯")
//   → "Spring Transactional what propagation REALLY means"
```

It keeps Hindi and Telugu letters, readable punctuation and the original capitalisation (Obsidian shows the file name as the note title, so keep it human-friendly), and removes everything risky. You'll reuse this in the note writer (Module 8).

## Try it

1. Print `length()`, `codePointCount` and `getBytes(UTF_8).length` for: `"hello"`, `"अनुराधा"`, `"✅"`, `"👍🏽"`, `"👨‍💻"`. Explain each number in your notes.
2. Copy a caption with "fancy font" letters from Instagram (or generate one with any "fancy text" website), run it through NFKC, and print before and after.
3. Write `hashtags(String)` and test it on a caption mixing English and Hindi hashtags. Then break it on purpose by replacing `\p{L}\p{M}` with `\w`, and see what happens to the Hindi tags.
4. Implement `safeFileName` and test it on ten nasty titles: with emoji, slashes, colons, a title that's only emoji, a 200-character title, a Hindi title, and one ending in a dot.
5. Write a text-block prompt template with two placeholders and fill it with `.formatted`.

## Check yourself

**Q:** Why does `"👍".length()` return 2 in Java?

**A:** Java strings are UTF-16, and characters above `U+FFFF` (like most emoji) are stored as two 16-bit units — a surrogate pair. `length()` counts those units, not visible characters.

**Q:** What does NFKC normalisation do for captions, and why apply it early?

**A:** It converts compatibility characters — "bold" or "italic" Unicode letters, ligatures, full-width forms — into plain equivalents and unifies different encodings of the same character. Applying it early means comparisons, duplicate detection, tags and LLM input all see consistent text.

**Q:** Why use `\p{L}\p{M}` rather than `\w` in hashtag regexes?

**A:** By default `\w` only matches ASCII letters, digits and underscore, so Hindi letters wouldn't match at all. Devanagari also uses combining vowel signs (category `M`), so you need both letters and marks to keep words whole.

**Q:** Name three different reasons a character might be removed from a note's file name.

**A:** It's forbidden on some operating system (like `:`, `?`, `*` on Windows/iOS), it breaks Obsidian wikilinks (`#`, `^`, `[`, `]`, `|`), or it causes trouble in sync services (emoji with Dropbox).

## Go deeper

- [dev.java: Regular expressions](https://dev.java/learn/regex/) — Java's regex flavour in depth.
- [Normalizer API docs](https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/text/Normalizer.html) — the four normalisation forms.
- [Unicode FAQ: Normalization](https://unicode.org/faq/normalization.html) — why NFC and NFKC exist.
