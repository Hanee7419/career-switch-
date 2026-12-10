---
id: 06-06
title: "Cleaning raw text: merging caption, slides and transcript"
minutes: 40
summary: Turn messy extraction output into one clean, structured source text — normalise, rejoin broken lines, strip repeated headers and calls to action, dedupe near-identical frame text, keep slide boundaries, and stay within a length budget.
keywords: text cleaning normalization nfkc repeated header footer watermark call to action cta hashtags line joining hyphenation deduplication near duplicate jaccard similarity slide boundaries source text token budget
---

After extraction you have several messy streams of text: a caption full of emoji and hashtags, OCR from 10 slides (each with the creator's handle and "swipe →" on it), maybe a transcript, maybe OCR from 30 video frames that mostly repeat each other. Before the LLM sees any of it, clean and combine it. Clean input means better notes, fewer tokens, and fewer weird LLM mistakes.

## The target: one structured source text

```text
# Caption
Most people misuse these 7 Spring Boot annotations. Save this for later!

# Slides
--- Slide 1 ---
7 Spring Boot annotations you misuse
--- Slide 2 ---
1. @Transactional on private methods
Spring's proxy can't intercept private methods, so no transaction starts.
…

# Transcript
(none)

# Hashtags
springboot, java, backend
```

Clear sections and slide markers help the LLM understand **where** each piece came from, which improves both summaries and the "source" details in notes.

## Step 1: normalise everything

Apply the lesson 02-04 tools to every text stream first:

```java
static String normalise(String s) {
    s = Normalizer.normalize(s, Normalizer.Form.NFKC);          // fancy fonts → plain letters
    s = s.replaceAll("[\\u200B\\u2060\\uFEFF]", "");            // invisible characters
    s = s.replace(' ', ' ');
    s = s.replace("\r\n", "\n");
    return s.strip();
}
```

## Step 2: rejoin broken lines

OCR breaks lines exactly where the slide wrapped them, so one sentence becomes three lines. Join lines inside a paragraph, but keep real paragraph breaks and list items:

```java
static String joinLines(String text) {
    StringBuilder out = new StringBuilder();
    for (String para : text.split("\\n\\s*\\n")) {               // blank line = paragraph break
        String[] lines = para.split("\\n");
        StringBuilder p = new StringBuilder();
        for (String line : lines) {
            String l = line.strip();
            if (l.isEmpty()) continue;
            boolean listItem = l.matches("^([-•*]|\\d+[.)])\\s+.*");
            if (p.length() > 0 && !listItem) {
                if (p.charAt(p.length() - 1) == '-') p.setLength(p.length() - 1);   // re-join hyphenated words
                else p.append(' ');
            } else if (p.length() > 0) {
                p.append('\n');
            }
            p.append(l);
        }
        out.append(p).append("\n\n");
    }
    return out.toString().strip();
}
```

(The hyphen rule is a simple heuristic: it will occasionally merge a real hyphenated word. Good enough — the LLM reads through it.)

## Step 3: remove what repeats on every slide

Creators stamp the same things on each slide: their handle, a logo text, "Save for later 🔖", "Swipe →", a page counter "3/10". Detect them **statistically**: a line that appears on most slides isn't content.

```java
static List<String> removeRepeatedLines(List<String> slideTexts) {
    Map<String, Integer> seen = new HashMap<>();
    for (String slide : slideTexts) {
        slide.lines().map(l -> key(l)).distinct().forEach(k -> seen.merge(k, 1, Integer::sum));
    }
    int threshold = Math.max(2, (int) Math.ceil(slideTexts.size() * 0.5));   // on half the slides or more
    return slideTexts.stream()
            .map(slide -> slide.lines()
                    .filter(l -> seen.getOrDefault(key(l), 0) < threshold)
                    .collect(Collectors.joining("\n")))
            .toList();
}

static String key(String line) {          // compare loosely: case, digits and punctuation ignored
    return line.toLowerCase(Locale.ROOT).replaceAll("[\\d\\p{P}\\s]+", " ").strip();
}
```

Ignoring digits in the key means "3/10" and "4/10" count as the same line — so page counters disappear too.

Add a small list of **known noise patterns** on top:

```java
static final Pattern NOISE = Pattern.compile(
    "(?i)^(swipe( left)?|save (this|for later)|follow (me |us )?for more|link in bio|comment .{1,20} (below|to get)|share with a friend)\\b.*$");
```

## Step 4: clean the caption

Captions mix content with calls to action and hashtag walls:

- **Pull hashtags out** into their own list — they're great **tag candidates** for the note (lesson 08-03) — and remove them from the text.
- Drop call-to-action lines ("Comment GUIDE…", "Follow @…") using the `NOISE` pattern.
- Keep mentions of other accounts (`@someone`) — they might be credits worth keeping.

## Step 5: dedupe near-identical frame text

OCR from video frames repeats with small differences ("Spring Boot tip #1" vs "Spring Boot tip #1|"). Merge lines that are **almost** the same, using word-set similarity:

```java
static double jaccard(String a, String b) {
    Set<String> x = new HashSet<>(Arrays.asList(key(a).split(" ")));
    Set<String> y = new HashSet<>(Arrays.asList(key(b).split(" ")));
    Set<String> inter = new HashSet<>(x); inter.retainAll(y);
    Set<String> union = new HashSet<>(x); union.addAll(y);
    return union.isEmpty() ? 1 : inter.size() / (double) union.size();
}

static List<String> dedupe(List<String> lines) {
    List<String> kept = new ArrayList<>();
    for (String l : lines) {
        if (kept.stream().noneMatch(k -> jaccard(k, l) >= 0.8)) kept.add(l);
    }
    return kept;
}
```

Jaccard similarity = shared words ÷ all distinct words. 1.0 means identical word sets; 0.8+ means "basically the same line". The loop is O(n²) — fine for a few hundred lines from one reel.

## Step 6: respect a length budget

LLM requests have limits (Module 7), and on free tiers shorter inputs mean less quota used. Give each section a budget — for example, keep the caption whole, slides up to ~6,000 characters, transcript up to ~8,000 — and when cutting, cut at a paragraph boundary and add `[…truncated]` so the LLM knows. Lesson 07-07 handles truly long inputs properly with chunking.

## Keep the raw text too

Everything you remove is gone from the LLM's view — not from your records. Store the **raw** extraction (or at least the cleaned-but-complete text) in the source note (Module 8). If a summary ever looks wrong, you can check what the bot actually read.

## Try it

1. Take a real 8–10 slide carousel. Run your OCR, then `removeRepeatedLines`, and print before/after. Did the handle, page counters and "swipe" badge disappear? Did any real content get removed by mistake?
2. Run `joinLines` on OCR output from a text-heavy slide and compare readability.
3. Write the caption cleaner: extract hashtags into a list, remove CTA lines, keep the rest.
4. Extract frames from a reel with on-screen text (lesson 05-05), OCR them all, and run `dedupe`. How many lines went in and came out?
5. Assemble the full structured source text for one carousel and one reel, and save both as fixtures — they'll be your LLM test inputs in Module 7.

## Check yourself

**Q:** How does the bot recognise the creator's handle or a "swipe →" badge without knowing it in advance?

**A:** Statistically: lines that appear (loosely compared) on at least half of a carousel's slides are treated as boilerplate rather than content and removed.

**Q:** Why are digits ignored when comparing lines for repetition?

**A:** So page counters like "3/10" and "4/10" compare as the same line and get removed as boilerplate, along with other lines that differ only by a number.

**Q:** What is Jaccard similarity, and why use it for frame OCR?

**A:** The size of the intersection of two word sets divided by the size of their union. Frame OCR produces many near-identical lines with small differences; a high Jaccard score (e.g. ≥ 0.8) identifies them as duplicates so only one copy is kept.

**Q:** Why keep slide markers like `--- Slide 3 ---` in the text sent to the LLM?

**A:** They preserve structure: the LLM can tell where one idea ends and the next begins and can attribute points to slides, which improves summaries and key points.

## Go deeper

- [Jaccard index (Wikipedia)](https://en.wikipedia.org/wiki/Jaccard_index) — the similarity measure used here.
- [Java Normalizer docs](https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/text/Normalizer.html) — normalisation forms.
