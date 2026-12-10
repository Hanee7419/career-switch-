---
id: 08-05
title: "Designing your note system: sources, concepts and maps of content"
minutes: 40
summary: The three note types the bot creates, the ideas behind them (literature notes, atomic evergreen notes, maps of content), complete templates for each, folder layout, separating the bot's writing from yours, and a weekly review habit.
keywords: note system design zettelkasten evergreen notes atomic notes literature notes source note concept note map of content moc topic note folder structure templates bot zone my notes review workflow para
---

A bot that writes notes into a vault without a **design** creates a well-organised mess. Before writing the note writer, decide what kinds of notes exist, what each contains, and how they connect. This lesson borrows from methods people have refined for decades, adapted for a vault where a bot does the filing and you do the thinking.

## Three ideas worth borrowing

1. **Literature notes** (from the Zettelkasten method): when you read something, write a note *about that source* — what it said, in brief, with a reference. → your **source notes**.
2. **Atomic, evergreen notes** (Zettelkasten; Andy Matuschak's "evergreen notes"): notes about *one idea*, titled like a concept or a claim, written to make sense on their own, densely linked, and improved over time as you learn more. → your **concept notes**.
3. **Maps of content (MOCs)** (from Nick Milo's "Linking Your Thinking"): hub notes that gather and organise links to everything on a topic. → your **topic notes**.

```flow
Topic note | Spring (MOC) -> Concept notes | Constructor injection, Proxy self-invocation -> Source notes | the posts that taught them
```

One post → one source note → several concept notes → each concept in one or more topics.

## The source note

One per post or link. Its job: record **what this source said**, with enough to trust and find it again.

```markdown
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
tags:
  - spring
  - dependency-injection
status: new
---

# Constructor injection over field injection

> [!summary]
> The post argues against `@Autowired` on fields. Constructor injection makes
> dependencies explicit and immutable, and lets you build the class directly in tests.

## Ideas
- [[Constructor injection]] — pass dependencies through the constructor so they can be final. *(slides 1–2)*
- [[Testing Spring beans without Spring]] — construct the class with fakes in a plain unit test. *(slide 4)*

## My notes
<!-- your thoughts go here; the bot never touches this section -->

## Source
By **@dev.notes** on Instagram · [open the post](https://www.instagram.com/p/DAbc123XyZ/)

> [!quote]- Caption
> Stop using @Autowired on fields 🙅‍♀️ …

> [!quote]- Slide text
> --- Slide 1 ---
> Stop using @Autowired on fields
> …
```

The raw text is collapsed (lesson 08-01) — there when you want to check, out of the way otherwise.

## The concept note

One per idea, **shared across sources**. Its job: be the best explanation *you* have of the concept, growing over time.

```markdown
---
type: concept
aliases:
  - Ctor injection
topics:
  - "[[Spring]]"
created: 2026-12-10
updated: 2026-12-14
---

# Constructor injection

Pass a class's dependencies through its constructor instead of annotating fields,
so they can be `final` and easy to supply in tests.

## In my own words
<!-- rewrite the idea yourself once you understand it: that's when it becomes yours -->

## Insights from sources
%% reelsbot:insights:start %%
- **2026-12-10** — Field injection hides dependencies and makes classes hard to test. — [[2026-12-10 Constructor injection over field injection]]
- **2026-12-14** — Lombok's `@RequiredArgsConstructor` generates it for final fields. — [[2026-12-14 Lombok tricks for Spring devs]]
%% reelsbot:insights:end %%
```

The first paragraph is written by the bot **when it creates the note** — after that, it only appends inside the markers.

## The topic note (map of content)

One per broad area. Its job: navigation and your overview.

```markdown
---
type: topic
---

# Spring

## Overview
<!-- your own map: how these concepts relate, what to learn next -->

## Concepts
%% reelsbot:concepts:start %%
- [[Constructor injection]]
- [[Spring proxy self-invocation]]
- [[@Transactional propagation]]
%% reelsbot:concepts:end %%
```

Keep topics **few and broad** (Spring, Databases, System design, DSA, Career, Productivity…). Let the LLM choose from your existing topic list (pass it in the prompt like existing concepts), and only create a new topic when nothing fits.

## The bot zone and your zone

The single most important design rule: **the bot never edits your words.**

- Sections the bot owns are wrapped in `%% reelsbot:…:start %%` / `%% reelsbot:…:end %%` markers.
- Everything outside markers belongs to you: "My notes", "In my own words", "Overview".
- On updates, the bot finds its markers and **only** changes what's between them (lesson 08-06). If you delete the markers, the bot appends a new marked section at the end rather than guessing.

This is what lets you trust the bot with your real vault: it adds; you curate; nothing you wrote ever silently changes.

## Folder layout

```text
Vault/
├── Sources/        ← one note per post, named "YYYY-MM-DD Title"
├── Concepts/       ← one note per idea, named by the concept
├── Topics/         ← maps of content
├── Attachments/    ← optional: a cover image per source
└── Inbox.base      ← sources with status: new
```

Folders are for **note type**, not subject. Subject lives in links and topics, because one concept can belong to several subjects — a folder can't.

> [!info] PARA, if you use it
> If your vault is organised with PARA (Projects, Areas, Resources, Archive), put these three folders inside **Resources**. The design doesn't change.

## A review habit (the human part)

The bot collects; **learning** happens when you engage. A 15-minute weekly loop:

1. Open **Inbox** (sources with `status: new`).
2. For each: skim the summary, open a concept or two, write a line in "My notes" or "In my own words". Set `status: reviewed`.
3. Once a month, open a topic note and update its "Overview" with how the concepts fit together.

This is also where the course's own advice comes back: active recall and explaining in your own words (lesson 00-02) — now applied to everything you save.

## Try it

1. Create the three example notes above in your test vault (fix the links so they point to each other) and explore the local graph.
2. Write your list of 6–10 starting topics. These become the topic list the LLM chooses from.
3. Take your golden example (lesson 00-01) and rewrite it as a proper source note plus concept notes using these templates.
4. Decide on your own section names for "your zone" (e.g. "My notes" vs "Thoughts") and write the final templates into `src/main/resources/templates/` in your bot project.
5. Put a weekly 15-minute "Inbox review" reminder in your calendar.

## Check yourself

**Q:** What's the difference between a source note and a concept note?

**A:** A source note records what one post or document said, with metadata and raw text. A concept note is about one idea, shared across all sources that mention it, and grows over time with insights and your own explanation.

**Q:** Why organise folders by note type instead of subject?

**A:** A concept can belong to several subjects, but a file can only live in one folder. Subjects are better expressed with topic links (maps of content); folders just separate kinds of notes.

**Q:** What's the "bot zone" rule, and why does it matter?

**A:** The bot only edits text inside its own marked sections and never changes anything you wrote outside them. That makes the bot safe to run on your real vault: it adds; you curate.

**Q:** Why keep the list of topics small and pass it to the LLM?

**A:** Few, broad topics keep maps of content meaningful. Letting the LLM pick from your existing list prevents it from inventing a new near-duplicate topic for every post.

## Go deeper

- [Andy Matuschak: Evergreen notes](https://notes.andymatuschak.org/Evergreen_notes) — atomic, concept-oriented, densely linked notes.
- [Zettelkasten.de: Introduction](https://zettelkasten.de/introduction/) — the method behind literature and permanent notes.
- [Linking Your Thinking](https://www.linkingyourthinking.com) — maps of content, from the person who popularised them.
