---
id: 08-04
title: Links, backlinks, embeds and the graph
minutes: 30
summary: Every kind of wikilink (to notes, headings, blocks, with display text), embeds, how backlinks give you two-way connections for free, unlinked mentions, the graph view, and which direction the bot should write links in.
keywords: wikilink link to heading block reference display text embed transclusion backlinks linked mentions unlinked mentions outgoing links graph view local graph bidirectional links link direction knowledge graph
---

Links are what turn a folder of notes into a **knowledge graph**. The bot's whole purpose — "connect what I learn" — comes down to writing the right links in the right places. Here's every tool Obsidian gives you, and how the bot should use them.

## The kinds of wikilink

| You write | Links to |
|---|---|
| `[[Constructor injection]]` | The note named "Constructor injection" |
| `[[Constructor injection\|ctor injection]]` | Same note, shown as "ctor injection" |
| `[[Constructor injection#Why it helps testing]]` | A heading inside that note |
| `[[Constructor injection#^k3f9a]]` | One specific paragraph (block) marked `^k3f9a` |
| `[[2026-12-10 Constructor injection over field injection]]` | A source note — long names are fine |

Display text (`|…`) keeps sentences readable: "This builds on [[Spring proxy self-invocation|proxy self-invocation]]."

If you link to a note that **doesn't exist yet**, the link still works — clicking it creates the note. That's useful: the LLM can mention a concept you don't have yet, and the link becomes a reminder ("unresolved link") that it might deserve its own note.

## Embeds: show one note inside another

Add `!` in front: `![[Constructor injection]]` displays the whole note inline; `![[Constructor injection#Why it helps testing]]` displays just that section; `![[DAbc123XyZ-01.jpg]]` displays an image.

Embeds are great for topic overviews ("show the key section of each concept here"). Use them sparingly — a page made only of embeds is hard to read on a phone.

## Backlinks: two-way links for free

If note A links to note B, Obsidian shows A in B's **Backlinks** panel automatically. You write the link once; both notes know about the connection.

Backlinks come in two flavours:

- **Linked mentions** — notes that contain `[[B]]`.
- **Unlinked mentions** — notes that contain B's *name as plain text* but don't link it. Obsidian offers a one-click "Link" button. A goldmine for discovering connections the bot (or you) missed.

## The graph

**Graph view** draws every note as a dot and every link as a line. The **local graph** (for the current note) shows its neighbourhood: which concepts a source touches, which sources a concept appears in. After a few weeks of the bot running, the local graph of a concept like "Spring transactions" shows at a glance everything you've collected about it — the payoff of this whole project.

Colour groups in graph settings (e.g. `path:Sources` grey, `path:Concepts` purple, `path:Topics` orange) make the structure readable.

## Which direction should the bot write links?

Each post produces one source note and touches several concept notes. Options:

1. **Source → concepts only.** The source note links `[[Concept]]` for each idea. Concept notes get the reverse via backlinks automatically.
2. **Both directions.** The source links to concepts *and* each concept note gets a bullet linking back to the source with the specific insight.

Option 2 is better for this bot, because of **what** each link carries:

- The backlinks panel shows *that* a source mentions the concept.
- An explicit bullet in the concept note shows *what the source said about it*:

```markdown
## Insights from sources
%% reelsbot:insights:start %%
- **2026-12-10** — Field injection hides dependencies and makes classes hard to test; prefer final fields set via the constructor. — [[2026-12-10 Constructor injection over field injection]]
- **2026-12-14** — Lombok's @RequiredArgsConstructor generates the constructor for final fields. — [[2026-12-14 Lombok tricks for Spring devs]]
%% reelsbot:insights:end %%
```

Now opening "Constructor injection" on your phone shows a growing, dated list of what every creator taught you about it — readable even in apps or exports where the backlinks panel doesn't exist. And backlinks still work on top.

Topic notes (maps of content) get links to concepts — lesson 08-05.

> [!bot] In your bot
> Per post: the **source note** links to each concept and topic; each **concept note** gets one insight bullet linking back to the source (only if not already there — lesson 08-06); each **topic note** gets a link to any *new* concept. Three kinds of links, each with a clear job.

## Link hygiene

- **Use exact note names.** A typo creates a link to a non-existent note. The bot should link using the names it got from its own index (lesson 07-08), not names it re-typed.
- **Keep display text for prose**, plain links in lists.
- **Don't link everything.** Linking every occurrence of "Spring" turns the graph into a hairball. Link *meaningful* relationships: idea → concept, concept → topic.

## Try it

1. In your test vault, create "Constructor injection" and two source notes linking to it. Open its Backlinks panel and its local graph.
2. Write a note that mentions "Constructor injection" without linking. Find it under **Unlinked mentions** and link it with one click.
3. Add a heading to the concept note and link to that heading from another note. Then add `^abc12` to a paragraph and link to the block.
4. Embed a section of one note in another and view it on your phone (or in a narrow window). Is it readable?
5. Set up graph colour groups for Sources, Concepts and Topics.

## Check yourself

**Q:** What are backlinks, and why does the bot get them "for free"?

**A:** Backlinks are the notes that link *to* the current note. Obsidian computes them automatically from links written in other notes, so one link creates a visible two-way connection.

**Q:** What are unlinked mentions good for?

**A:** They show notes that mention a note's name in plain text without linking it — likely connections that were missed — with a one-click way to turn them into real links.

**Q:** Why should concept notes get explicit insight bullets in addition to backlinks?

**A:** Backlinks only show that a source mentions the concept. An explicit bullet records *what* the source taught about it, with a date and link, and stays readable on mobile and in exports where the backlinks panel isn't available.

**Q:** Why should the bot link using names from its own index rather than names the LLM typed?

**A:** Any small difference in spelling creates a link to a non-existent note. Using the exact names from the bot's note index guarantees links resolve.

## Go deeper

- [Obsidian Help: Internal links](https://obsidian.md/help/links) — every link form.
- [Obsidian Help: Backlinks](https://obsidian.md/help/plugins/backlinks) — linked and unlinked mentions.
- [Obsidian Help: Graph view](https://obsidian.md/help/plugins/graph) — filters, groups and the local graph.
