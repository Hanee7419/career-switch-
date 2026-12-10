---
id: 08-01
title: Markdown in depth (the Obsidian flavour)
minutes: 30
summary: Every bit of Markdown your bot will write — headings, lists, tasks, links, code, tables, quotes, callouts, highlights, comments and footnotes — how Obsidian displays it, and why plain-text notes are a great long-term bet.
keywords: markdown commonmark gfm obsidian flavored headings emphasis lists task list links code block fenced language table blockquote callout highlight comment footnote horizontal rule live preview reading view source mode escaping
---

Obsidian notes are plain **Markdown** files: text with a few lightweight symbols for structure. Your bot will *generate* Markdown, so you need to know it precisely — including the Obsidian-specific extras and the characters that can break formatting.

## Why plain text is a great choice

- **Yours forever** — any text editor opens it, in 20 years too. No app lock-in.
- **Easy to generate** — your bot writes strings; no special file format.
- **Easy to diff and back up** — works perfectly with Git (lesson 11-05).
- **Small** — thousands of notes are a few megabytes, which matters for phone sync.

## The core syntax

````markdown
# Heading 1
## Heading 2
### Heading 3

Plain paragraph. **Bold**, *italic*, ~~strikethrough~~, `inline code`.

- Bullet item
  - Nested item (indent two or four spaces, or a tab)
1. Numbered item
2. Another

- [ ] A task
- [x] A finished task

[A normal link](https://www.instagram.com/p/DAbc123XyZ/)
![An image](https://example.com/cover.jpg)

> A block quote.

---

```java
@Transactional
public void transfer() { … }
```

| Concept | Where |
|---|---|
| Proxy | Slide 3 |
````

Notes on details that bite:

- **A blank line separates paragraphs.** A single new line inside a paragraph is shown as a line break in Obsidian (by default), but other Markdown tools join the lines.
- **Fenced code blocks** with a language name (` ```java `) get syntax highlighting. Use them for any code from slides — never let code become ordinary text, where `*` and `_` turn into formatting.
- **Headings need a space** after `#`. `#springboot` without a space is a **tag**, not a heading.

## The Obsidian extras

| Syntax | What it does |
|---|---|
| `[[Note name]]` | **Wikilink** to another note (lesson 08-04) |
| `[[Note name\|shown text]]` | Wikilink with custom display text |
| `![[Note name]]`, `![[image.png]]` | **Embed** another note or a file inline |
| `#tag`, `#topic/subtopic` | **Tags**, including nested ones |
| `==highlighted==` | Highlight |
| `%% hidden comment %%` | Comment — visible only in edit mode |
| `> [!tip] Title` | **Callout** box (types: note, tip, info, warning, example, quote…) |
| `^block-id` | Names a block (paragraph) so you can link to it |
| `Text[^1]` … `[^1]: Footnote` | Footnotes |

### Callouts

Callouts are perfect for bot-generated content, because they visually separate *the bot's summary* from *your own thinking*:

```markdown
> [!summary] What this post teaches
> Constructor injection makes dependencies explicit and immutable,
> and lets you build the class directly in tests.

> [!quote]- Original caption
> Stop using @Autowired on fields 🙅‍♀️ …
```

Every line of the callout starts with `>`. Adding `-` after the type (`[!quote]-`) makes it **collapsed** by default — great for long raw text you rarely need.

(This course site uses Obsidian-style callouts too, so you've been reading them all along.)

### Comments as invisible markers

`%% … %%` comments don't show in reading view. Your bot can use them as **markers** to find its own sections later without bothering you visually:

```markdown
## Insights from sources
%% reelsbot:insights:start %%
- From [[2026-12-10 Constructor injection over field injection]] …
%% reelsbot:insights:end %%
```

Lesson 08-06 uses exactly this to update notes safely.

## Three ways Obsidian shows a note

- **Source mode** — raw text, symbols visible.
- **Live Preview** — formatted as you type, raw symbols appear near the cursor (default).
- **Reading view** — fully rendered, read-only.

Check your bot's output in **reading view**: that's how you'll actually see it, and it reveals formatting mistakes immediately.

## Escaping: characters that sneak into formatting

Text from captions and OCR can contain characters that Markdown treats as syntax:

| Problem text | What goes wrong | Fix |
|---|---|---|
| `5 * 3 * 2` | Asterisks may become italics | Escape `\*`, or put it in code |
| `#100DaysOfCode` at line start | Becomes a tag (fine) — but `# 100` becomes a heading | Escape a leading `#` |
| `[[` in text | Starts a wikilink | Escape `\[\[` |
| `1. ` at line start in a quote | Becomes a numbered list | Usually harmless |
| A line with only `---` | Becomes a horizontal rule (or breaks frontmatter at the top) | Escape or indent |
| `|` inside a table cell | Splits the cell | Escape `\|` |

The robust approach for the bot: put **raw** text (captions, OCR, transcripts) inside a quote or code block, where it can't break the note's structure; put the LLM's **clean** fields in normal Markdown, after a light escape of `[[`, leading `#` and `|`.

```java
static String escapeInline(String s) {
    return s.replace("[[", "\\[\\[").replace("|", "\\|").replaceAll("(?m)^#", "\\\\#");
}
```

## Try it

1. In your test vault, create a note using every syntax in this lesson, then view it in all three modes.
2. Make a callout for a summary and a collapsed `[!quote]-` callout containing a long caption.
3. Paste a real caption containing `*`, `#`, `[[` and `|` into a plain paragraph and see what breaks. Then put it in a quote block and compare.
4. Add a `%% marker %%` comment and confirm it disappears in reading view but is in the file (open it in a plain text editor).
5. Write `escapeInline` and test it on three nasty strings.

## Check yourself

**Q:** Why should raw captions and OCR text go inside a quote or code block in the note?

**A:** Raw text often contains characters Markdown treats as syntax (`*`, `#`, `[[`, `|`, `---`). Inside a quote/callout or code block they can't break the note's structure, and the raw content is clearly separated from the clean summary.

**Q:** What's the difference between `# Topic` and `#topic` at the start of a line?

**A:** With a space, `# Topic` is a level-1 heading. Without a space, `#topic` is a tag.

**Q:** Why do `%% … %%` comments make good markers for the bot?

**A:** They're invisible in reading view but remain in the file, so the bot can find and update its own sections later without cluttering what you see.

**Q:** Why check generated notes in reading view?

**A:** It's how you'll actually read them, and rendering exposes formatting mistakes — accidental headings, broken tables, runaway italics — that are easy to miss in raw text.

## Go deeper

- [Obsidian Help: Basic formatting syntax](https://obsidian.md/help/syntax) — the official reference.
- [Obsidian Help: Callouts](https://obsidian.md/help/callouts) — every callout type and option.
- [Markdown Guide: Basic syntax](https://www.markdownguide.org/basic-syntax/) — standard Markdown, with compatibility notes.
