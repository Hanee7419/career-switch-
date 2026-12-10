---
id: 05-01
title: Anatomy of an Instagram link
minutes: 30
summary: Every URL shape you'll be sent (posts, reels, username-prefixed links, short domains, slide indexes), what a shortcode is, how to normalise links into one canonical form, and a test table to prove your parser.
keywords: instagram url post reel reels tv shortcode media id base64 igsh utm_source img_index canonical url normalization regex parameterized test junit stories highlights
---

Every job starts with a link. If your parser misreads it — keeps tracking junk, misses a format, or treats two links to the same post as different — you get duplicates and failures downstream. This lesson makes your link handling bulletproof.

## The shapes you'll see

Share the same few posts from the app, from instagram.com in a browser, and from someone's DM, and you'll collect links like these:

| Example | What it is |
|---|---|
| `https://www.instagram.com/p/DAbc123XyZ/` | A post: single image, carousel, or video |
| `https://www.instagram.com/reel/DCxYz12AbCd/` | A reel |
| `https://www.instagram.com/reels/DCxYz12AbCd/` | Same reel, plural path (seen on web) |
| `https://www.instagram.com/tv/CAbc123XyZq/` | Old IGTV video — treat like a reel |
| `https://www.instagram.com/some.creator/p/DAbc123XyZ/` | Post link with the **username in the path** (newer share format) |
| `https://www.instagram.com/p/DAbc123XyZ/?igsh=MWx0dGRw` | App share link with a tracking parameter |
| `https://www.instagram.com/p/DAbc123XyZ/?img_index=4` | A carousel, opened at slide 4 |
| `https://instagram.com/p/DAbc123XyZ` | No `www`, no trailing slash |
| `https://instagr.am/p/DAbc123XyZ/` | Instagram's short domain |
| `https://www.instagram.com/stories/some.creator/3456789012345678901/` | A story — expires in 24 h; out of scope for this bot |

Notice the useful part is always the same: **the kind** (`p` or `reel`) and **the shortcode**.

## What a shortcode is

`DAbc123XyZ` is the post's **shortcode**: a compact text form of its numeric **media ID**. It uses 64 symbols — `A–Z`, `a–z`, `0–9`, `-` and `_` — so each character encodes 6 bits, exactly like base64. You can convert it:

```java
static long shortcodeToMediaId(String shortcode) {
    String alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
    long id = 0;
    for (char c : shortcode.toCharArray()) {
        id = id * 64 + alphabet.indexOf(c);
    }
    return id;
}
```

You don't *need* the media ID — the shortcode is already unique and stable — but it's a nice demonstration that IDs are just numbers in disguise, and some tools print one or the other.

> [!bot] In your bot
> The shortcode is the **identity** of a post everywhere: the `UNIQUE` column in the jobs table (lesson 03-05), the source note's file name or property, and the temp folder name. Two different-looking links to the same post must produce the same shortcode, or you'll get duplicates.

## Normalising: many links → one canonical form

**Canonicalisation** means reducing every variant to one standard form. For this bot:

- Kind: `p` for posts (`p`), `reel` for `reel`, `reels` and `tv`.
- Host: always `www.instagram.com`.
- Drop the username segment, query string and fragment.
- Always end with `/`.

```java
public final class InstagramLinks {
    private static final Pattern LINK = Pattern.compile(
        "^https?://(?:www\\.|m\\.)?(?:instagram\\.com|instagr\\.am)/" +   // host variants
        "(?:[A-Za-z0-9._]{1,30}/)?" +                                    // optional username segment
        "(p|reel|reels|tv)/" +                                           // kind
        "([A-Za-z0-9_-]{5,})" +                                          // shortcode
        "(?:/.*)?(?:[?#].*)?$");                                         // anything after: ignored

    public static Optional<InstagramPost> parse(String raw) {
        String url = raw.strip().replaceAll("[)\\].,!?»”’]+$", "");     // trailing punctuation from chat text
        Matcher m = LINK.matcher(url);
        if (!m.matches()) return Optional.empty();
        PostKind kind = m.group(1).equals("p") ? PostKind.POST : PostKind.REEL;
        String code = m.group(2);
        return Optional.of(new InstagramPost(code, kind,
                "https://www.instagram.com/" + kind.urlSegment() + "/" + code + "/"));
    }

    public static OptionalInt slideIndex(String raw) {                  // ?img_index=4 → 4
        Matcher m = Pattern.compile("[?&]img_index=(\\d+)").matcher(raw);
        return m.find() ? OptionalInt.of(Integer.parseInt(m.group(1))) : OptionalInt.empty();
    }
}
```

Why keep `img_index` separately? If you share slide 4 of a 10-slide carousel, you might mean "this slide matters most". It's optional, but cheap to keep as a hint for the note.

> [!warning] Don't over-trust the username segment
> A username is 1–30 characters of letters, digits, `.` and `_`. The pattern above allows exactly that. If you allowed any characters, a crafted link could slip strange content into your file names or logs. Since you throw the username away anyway, the regex only needs to *skip* it.

## Prove it with a test table

A parser like this is the perfect place for a **parameterized test**: one test method, many inputs.

```java
@ParameterizedTest
@CsvSource({
    "https://www.instagram.com/p/DAbc123XyZ/,                      DAbc123XyZ, POST",
    "https://www.instagram.com/reel/DCxYz12AbCd/?igsh=MXZyb2h6,    DCxYz12AbCd, REEL",
    "https://www.instagram.com/reels/DCxYz12AbCd/,                 DCxYz12AbCd, REEL",
    "https://instagram.com/p/DAbc123XyZ,                           DAbc123XyZ, POST",
    "https://www.instagram.com/some.creator/p/DAbc123XyZ/,         DAbc123XyZ, POST",
    "https://instagr.am/p/DAbc123XyZ/,                             DAbc123XyZ, POST",
    "https://www.instagram.com/tv/CAbc123XyZq/,                    CAbc123XyZq, REEL",
    "'https://www.instagram.com/p/DAbc123XyZ/).',                  DAbc123XyZ, POST"
})
void parsesKnownShapes(String url, String code, PostKind kind) {
    InstagramPost p = InstagramLinks.parse(url).orElseThrow();
    assertEquals(code, p.shortcode());
    assertEquals(kind, p.kind());
}

@ParameterizedTest
@ValueSource(strings = {
    "https://www.instagram.com/some.creator/",                    // a profile, not a post
    "https://www.instagram.com/stories/some.creator/345678901/",   // a story
    "https://evil.example/instagram.com/p/DAbc123XyZ/",          // wrong host
    "instagram.com/p/DAbc123XyZ/"                                 // no scheme
})
void rejectsOthers(String url) {
    assertTrue(InstagramLinks.parse(url).isEmpty());
}
```

Every time you meet a new link shape in real life, **add it to the table first**, watch the test fail, then fix the regex. That's test-driven bug fixing, and it stops old shapes from breaking when you change things.

## What the link can't tell you

From the link alone you **can't** know:

- whether a `/p/` post is one image, a carousel or a video;
- whether the account is private (you'll find out when the download fails);
- the creator's name (the username segment is optional and not always present);
- whether the post still exists.

All of that comes from the **download step's metadata** (lesson 05-04). Keep the parser's job small: recognise, normalise, extract the shortcode.

## Try it

1. Collect 10 real links: share posts and reels from the app to your bot, copy links from instagram.com in a browser, and from a DM. Paste them into your notes and label each shape.
2. Implement `InstagramLinks.parse` and the two parameterized tests (add the `junit-jupiter-params` dependency if your project doesn't have it — Spring Boot's test starter includes it).
3. Add your 10 real links to the test table. Fix the regex until they all pass.
4. Convert two shortcodes to media IDs with `shortcodeToMediaId` and print them.
5. Decide (and note) how your bot should reply to a story link or a profile link.

## Check yourself

**Q:** Why must the bot normalise links to a canonical form?

**A:** The same post arrives in many shapes (with or without `www`, username segments, tracking parameters, `reel` vs `reels`). If they aren't reduced to one form and one shortcode, the bot would treat them as different posts and create duplicate jobs and notes.

**Q:** What is a shortcode?

**A:** The post's unique ID written in a base64-style alphabet of 64 characters (letters, digits, `-`, `_`). It encodes the numeric media ID and is stable, which makes it ideal as the post's identity throughout the bot.

**Q:** What information can't be learned from the link alone?

**A:** Whether a post is a single image, carousel or video; whether it's private or deleted; and (often) the author. Those come from the downloader's metadata.

**Q:** Why add every newly seen link shape to a parameterized test before fixing the regex?

**A:** The test captures the real-world case permanently. Watching it fail confirms the bug, and keeping it means future regex changes can't silently break shapes that used to work.

## Go deeper

- [JUnit User Guide: Parameterized tests](https://docs.junit.org/current/user-guide/#writing-tests-parameterized-tests) — `@CsvSource`, `@ValueSource` and more.
- [regex101](https://regex101.com) — test patterns interactively (choose the Java flavour).
