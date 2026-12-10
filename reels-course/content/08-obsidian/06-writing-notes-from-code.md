---
id: 08-06
title: "Writing notes from code: names, templates, safe updates and undo"
minutes: 50
summary: Build the NoteWriter — plan all changes in memory first, name files without collisions, render templates, find existing source notes by shortcode, update concept and topic notes only inside the bot's markers, never duplicate a line, write atomically, and make Undo possible.
keywords: notewriter plan apply templates placeholders file naming collisions shortcode index idempotent update markers insert section append concept note topic note atomic write concurrent edit mtime undo trash snapshot golden file test
---

Everything so far produces *data*: a `PostNotes` record (lesson 07-06), a matched concept list (lesson 07-08), raw texts (lesson 06-06). The **NoteWriter** turns that into files in your vault — safely, repeatably, and without ever damaging what you wrote. It's where all the earlier lessons come together.

## Plan, then apply

Don't write files as you go. First compute **every** change in memory, then write them:

```java
public record FileChange(Path path, String newContent, Action action) {
    public enum Action { CREATE, UPDATE }
}

public record NotePlan(Path sourceNote, List<FileChange> changes) { }
```

```flow
PostNotes + matches -> plan() | pure: no disk writes -> NotePlan | list of file changes -> apply() | atomic writes, record for undo
```

Why split it?

- **Testable** — `plan()` is a pure function: given inputs and the current text of a few notes, it returns text. Unit-test it without touching a disk.
- **All-or-nothing-ish** — if planning fails (bad data), nothing has been written yet.
- **Undo-friendly** — the plan says exactly what changed; save it with the job.

## Naming files

| Note | Name | Example |
|---|---|---|
| Source | `YYYY-MM-DD Title` | `2026-12-10 Constructor injection over field injection.md` |
| Concept | The concept name | `Constructor injection.md` |
| Topic | The topic name | `Spring.md` |

All pass through `safeFileName` (lesson 02-04) and the vault-path check (lesson 02-05).

**Collisions:** two different posts can produce the same source title on the same day. If `Sources/2026-12-10 Spring tips.md` already exists **and belongs to another shortcode**, add the shortcode: `2026-12-10 Spring tips (DAbc123XyZ).md`. For concepts, a name collision means "same concept" — that's the point of lesson 07-08.

## Finding an existing source note

Reprocessing a post (a Retry, or a duplicate delivery) must **update** its source note, not create a second one. Look it up by shortcode in your database's notes table (lesson 03-05). If you renamed or moved the note in Obsidian, the stored path is stale — fall back to scanning `Sources/` for a file whose frontmatter has `shortcode: DAbc123XyZ`, then fix the stored path.

## Rendering templates

Keep templates as files (`src/main/resources/templates/source.md`) with simple placeholders, and fill them:

```java
static String render(String template, Map<String, String> values) {
    String out = template;
    for (var e : values.entrySet()) out = out.replace("{{" + e.getKey() + "}}", e.getValue());
    if (out.contains("{{")) throw new IllegalStateException("Unfilled placeholder in template");
    return out;
}
```

The values are already escaped for their context: YAML-quoted for frontmatter (lesson 08-03), `escapeInline` for Markdown lines, `>`-prefixed for quote blocks (lesson 08-01). Escaping belongs to the code that builds values, not the template.

## Updating inside markers, idempotently

The core operation: "make sure this line exists in that marked section". Exactly once, never touching anything outside:

```java
public final class Sections {
    static String start(String name) { return "%% reelsbot:" + name + ":start %%"; }
    static String end(String name)   { return "%% reelsbot:" + name + ":end %%"; }

    /**
     * Ensures a line identified by `key` (e.g. the source note's link) is present in the named section.
     * Creates the section at the end of the note if its markers are missing.
     */
    static String ensureLine(String text, String section, String heading, String key, String line) {
        String s = start(section), e = end(section);
        int i = text.indexOf(s), j = text.indexOf(e);
        if (i < 0 || j < i) {                                     // markers missing or broken
            return text.stripTrailing() + "\n\n" + heading + "\n" + s + "\n" + line + "\n" + e + "\n";
        }
        String inside = text.substring(i + s.length(), j);
        if (inside.contains(key)) return text;                    // already there → no change (idempotent)
        String before = text.substring(0, j).stripTrailing();
        return before + "\n" + line + "\n" + text.substring(j);
    }
}
```

Note the **key**: the check looks for the source link `[[2026-12-10 Constructor injection over field injection]]`, not the whole line. If the post is reprocessed and the LLM words the insight slightly differently, it still counts as "already there" — no duplicate bullet.

For a concept note, the plan step becomes:

```java
String key = "[[" + sourceTitle + "]]";
String bullet = "- **" + today + "** — " + escapeInline(idea.explanation()) + " — " + key;
String current = Files.exists(conceptPath) ? Files.readString(conceptPath) : newConceptNote(idea, topics);
String updated = Sections.ensureLine(current, "insights", "## Insights from sources", key, bullet);
if (!updated.equals(current)) changes.add(new FileChange(conceptPath, updated, Files.exists(conceptPath) ? UPDATE : CREATE));
```

Topic notes use the same `ensureLine` with section `concepts` and key `[[Concept name]]`.

### Updating a property without clobbering yours

Changing `updated: 2026-12-10` → `2026-12-14` means editing frontmatter, which you might also edit. Keep it surgical: replace only that one line with a regex anchored inside the frontmatter block, and if the line isn't there, leave the frontmatter alone. Never regenerate the whole frontmatter of an existing note.

## Applying the plan

```java
public void apply(NotePlan plan, long jobId) {
    for (FileChange c : plan.changes()) {
        if (c.action() == FileChange.Action.UPDATE) backups.save(jobId, c.path());   // copy of the old text, for undo
        writeAtomically(c.path(), c.newContent());                                     // never plain writeString: lesson 02-05
    }
    jobs.recordChanges(jobId, plan);
}
```

### When you're editing the same note

If you happen to be typing in "Constructor injection" while the bot updates it, one change could overwrite the other. Two cheap protections:

1. **Re-read just before writing.** Plan from a fresh read, write immediately after — the window becomes milliseconds.
2. **Check the modification time.** Record `Files.getLastModifiedTime(path)` when reading; if it changed by the time you write, re-read and re-run `ensureLine` on the new text.

## Undo

Because each job records its plan:

- **Created** files → move to `.trash/` (lesson 08-02).
- **Updated** files → remove the lines containing this job's key (the source link) from the bot sections, or restore the saved backup if nothing else changed since.

Wire it to the **↩️ Undo** button from lesson 04-05. While you're tuning prompts, you'll press it a lot.

## Testing with golden files

`plan()` is pure, so test it with **snapshot (golden-file) tests**: for a fixed `PostNotes` input and fixed existing notes, compare the produced Markdown with a checked-in expected file.

```java
@Test
void createsSourceAndConceptNotes() throws Exception {
    PostNotes input = fixture("constructor-injection.json");
    NotePlan plan = writer.plan(input, existingNotes(Map.of()), LocalDate.parse("2026-12-10"));
    assertEquals(read("expected/source.md"), contentOf(plan, "Sources/2026-12-10 Constructor injection over field injection.md"));
    assertEquals(read("expected/concept-constructor-injection.md"), contentOf(plan, "Concepts/Constructor injection.md"));
}

@Test
void reprocessingIsIdempotent() throws Exception {
    NotePlan first = writer.plan(input, existingNotes(Map.of()), today);
    NotePlan second = writer.plan(input, existingNotesFrom(first), today);
    assertTrue(second.changes().stream().allMatch(c -> c.path().toString().contains("Sources/")),
               "second run should only refresh the source note, adding nothing to concept notes");
}
```

The second test is the important one: **running the same post twice adds nothing new**. That single property protects you from every duplicate-delivery scenario in Modules 4 and 11.

## Try it

1. Implement `Sections.ensureLine` and unit-test: missing markers, existing key (no change), new key (inserted before the end marker), text outside markers unchanged.
2. Implement `plan()` for one source note and its concept notes using your templates, with an in-memory map as the "vault". Print the planned files.
3. Implement `apply()` with atomic writes against your **test** vault and look at the result in Obsidian, in reading view.
4. Write the idempotency test. Then reprocess a real post through the whole pipeline twice and confirm no duplicate bullets appear.
5. Implement Undo for created files (move to `.trash/`) and try it from a Telegram button.

## Check yourself

**Q:** Why separate `plan()` from `apply()`?

**A:** `plan()` computes every change in memory as a pure function — easy to unit-test and nothing is written if it fails. `apply()` then writes atomically and records the changes, which also enables Undo.

**Q:** What makes `ensureLine` idempotent?

**A:** It checks whether the section already contains the line's key (the source note's link) and returns the text unchanged if so. Running it again with the same source adds nothing.

**Q:** Why identify an existing insight by the source link rather than the full bullet text?

**A:** On reprocessing, the LLM might phrase the insight differently. Matching on the stable source link still recognises it as already present, preventing near-duplicate bullets.

**Q:** How does the bot avoid overwriting your edits in a note it's updating?

**A:** It only changes text inside its own markers, re-reads the file right before writing, and checks the modification time — re-reading and re-applying its small change if the file changed in between.

## Go deeper

- [JUnit User Guide](https://docs.junit.org/current/user-guide/) — assertions and test structure for the golden-file tests.
- [Martin Fowler: Self-testing code](https://martinfowler.com/bliki/SelfTestingCode.html) — why tests like these pay for themselves.
