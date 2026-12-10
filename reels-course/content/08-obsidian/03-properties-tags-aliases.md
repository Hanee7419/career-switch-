---
id: 08-03
title: Properties (YAML frontmatter), tags and aliases
minutes: 40
summary: YAML from first principles, Obsidian's property types, the special tags/aliases/cssclasses properties, designing the bot's metadata for source and concept notes, writing YAML safely from Java, and querying it with Bases.
keywords: yaml frontmatter properties obsidian property types text list number checkbox date tags aliases cssclasses links in properties quoting escaping snakeyaml jackson yaml bases filter status review workflow
---

The block at the top of a note between `---` lines is its **frontmatter** — Obsidian calls the entries **properties**. For a bot-fed vault, properties are where structure lives: what kind of note it is, where it came from, when, which topics, and whether you've reviewed it. They're what make your vault *queryable* instead of just searchable.

## A source note's properties

```yaml
---
type: source
platform: instagram
kind: carousel
url: https://www.instagram.com/p/DAbc123XyZ/
shortcode: DAbc123XyZ
author: dev.notes
posted: 2026-12-08
saved: 2026-12-10T08:52
topics:
  - "[[Spring]]"
  - "[[Testing]]"
tags:
  - spring
  - dependency-injection
status: new
---
```

## YAML from first principles

YAML is a text format for data, like JSON but designed for humans. The parts you need:

```yaml
title: Constructor injection          # string (quotes optional when safe)
count: 3                              # number
reviewed: false                       # boolean
saved: 2026-12-10                     # date
tags:                                 # list, one item per line
  - spring
  - testing
aliases: [Ctor injection, "Constructor-based DI"]   # list, inline style
```

Rules that matter:

- **Indentation is structure** — use spaces, never tabs.
- **`key: value`** — the space after the colon is required.
- **Quote strings that contain special characters**: a colon followed by a space (`: `), a leading `#` (otherwise it's a comment), a leading `[`, `{`, `*`, `&`, `!`, `|`, `>`, `%`, `@` or a backtick, or values like `yes`, `no`, `on`, `null` that some parsers read as booleans or null.
- **Wikilinks in properties must be quoted**: `"[[Spring]]"` — unquoted, `[[` looks like a nested list.

When in doubt, quote with double quotes and escape `"` and `\` inside.

## Obsidian's property types

Obsidian assigns each property name a type (vault-wide), shown with an icon in the Properties view:

| Type | Example | Notes |
|---|---|---|
| Text | `author: dev.notes` | |
| List | `topics: ["[[Spring]]"]` | Each item can be a link |
| Number | `slides: 8` | |
| Checkbox | `reviewed: true` | |
| Date | `posted: 2026-12-08` | `YYYY-MM-DD` |
| Date & time | `saved: 2026-12-10T08:52` | `YYYY-MM-DDTHH:mm` |

Keep each property's type **consistent everywhere** — if `posted` is a date in one note and free text in another, sorting and filtering break.

## The three special properties

| Property | Meaning | Format |
|---|---|---|
| `tags` | The note's tags (same as `#tags` in the body) | **List** |
| `aliases` | Other names for this note — they show up in link suggestions and searches | **List** |
| `cssclasses` | CSS classes for custom styling | **List** |

Since Obsidian 1.9 these three should be **lists**, even with one item. Tag values in properties have **no `#`**: `tags: [spring]`.

### Tags vs topics vs links

You have three ways to group notes. Use each for what it's good at:

- **Tags** — cheap, flat labels for filtering (`spring`, `testing`, `interview-prep`). Hashtags from captions (lesson 06-06) make good tag candidates.
- **Topic links** in a `topics` property — links to **topic notes** (maps of content, lesson 08-05). These appear in backlinks and the graph, and the topic note can hold your own overview.
- **Body links** — `[[Concept]]` links in the text, for specific relationships.

## Designing the bot's properties

**Source notes** (one per post/link):

| Property | Type | Why |
|---|---|---|
| `type: source` | Text | Distinguish note kinds in queries |
| `platform`, `kind` | Text | instagram / web / pdf; carousel / reel / document |
| `url`, `shortcode` | Text | Back to the original; the bot's identity key |
| `author` | Text | Credit the creator |
| `posted`, `saved` | Date / Date & time | When it was published / filed |
| `topics` | List of links | Navigation to maps of content |
| `tags` | List | Filtering |
| `status` | Text: `new` / `reviewed` / `needs-review` | Your review workflow |

**Concept notes** (one per idea):

| Property | Type | Why |
|---|---|---|
| `type: concept` | Text | |
| `aliases` | List | Other names (lesson 07-08) |
| `topics` | List of links | Where the concept belongs |
| `created`, `updated` | Date | Freshness |

## Writing YAML safely from Java

LLM output and captions go into properties, so **never paste raw strings into YAML**. Two good options:

**A. A YAML library** (Jackson's YAML module or SnakeYAML) — build a `Map` and let it serialise with correct quoting. Most robust.

**B. A tiny, conservative writer** — always double-quote strings and escape them:

```java
static String yamlString(String s) {
    return "\"" + s.replace("\\", "\\\\").replace("\"", "\\\"").replace("\n", " ") + "\"";
}

static String frontmatter(Map<String, Object> props) {
    StringBuilder y = new StringBuilder("---\n");
    props.forEach((k, v) -> {
        if (v instanceof List<?> list) {
            y.append(k).append(":\n");
            for (Object item : list) y.append("  - ").append(yamlString(String.valueOf(item))).append('\n');
        } else if (v instanceof LocalDate d) {
            y.append(k).append(": ").append(d).append('\n');                     // 2026-12-08
        } else if (v instanceof Number || v instanceof Boolean) {
            y.append(k).append(": ").append(v).append('\n');
        } else {
            y.append(k).append(": ").append(yamlString(String.valueOf(v))).append('\n');
        }
    });
    return y.append("---\n").toString();
}
```

Use a `LinkedHashMap` so properties always come out in the same order (lesson 02-02).

> [!mistake] Two classic frontmatter bugs
> 1. A caption-derived title like `Spring: the hard parts` unquoted → YAML reads `Spring` as a key and fails; Obsidian shows the whole block as broken.
> 2. A line `---` inside the body *near the top* of a note can be mistaken for the end of frontmatter. Keep frontmatter first, body after.

## Querying with Bases

Properties pay off when you query them. With the **Bases** core plugin, create a base (e.g. `Inbox.base`) showing a table of notes where `type` is `source` and `status` is `new`, sorted by `saved` — your review inbox. Another base can list concept notes for a topic with their `updated` date. You build these views in Obsidian's UI; the bot just keeps the properties consistent.

## Try it

1. Write the source note example above into your test vault and look at it in the Properties view. Change `status` to `reviewed` from the UI and look at the file.
2. Break YAML on purpose: an unquoted value containing `: `, a tab indent, an unquoted `[[Spring]]`. See how Obsidian shows each error.
3. Implement `frontmatter()` and test it with a title containing quotes, a colon, a `#` and a Hindi word. Open the result in Obsidian.
4. Create an `Inbox` base that shows sources with `status: new`.
5. Decide your final property list for source and concept notes and write it in your notes — it's the contract between your bot and your vault.

## Check yourself

**Q:** Why must wikilinks in properties be quoted?

**A:** In YAML, an unquoted value starting with `[` is read as an inline list, so `[[Spring]]` becomes a nested list instead of the text of a link. Quoting it (`"[[Spring]]"`) keeps it as a string Obsidian can treat as a link.

**Q:** What are the three special properties, and what format should they use?

**A:** `tags`, `aliases` and `cssclasses`. They should be lists (even with one item); tag values are written without `#`.

**Q:** Why should the bot always quote string values it writes into YAML?

**A:** Captions and LLM output can contain characters with special meaning in YAML (`: `, `#`, `[`, `"`…) or words parsed as booleans/null. Always quoting and escaping makes every value a plain string and keeps the frontmatter valid.

**Q:** What's the difference between tags and topic links?

**A:** Tags are flat labels for filtering. Topic links point to topic notes (maps of content), so they appear in backlinks and the graph, and the topic note can hold an overview — giving structure, not just labels.

## Go deeper

- [Obsidian Help: Properties](https://obsidian.md/help/properties) — types, special properties and the Properties view.
- [Obsidian Help: Tags](https://obsidian.md/help/tags) — tag syntax and nested tags.
- [Learn YAML in Y minutes](https://learnxinyminutes.com/yaml/) — the whole syntax on one page.
