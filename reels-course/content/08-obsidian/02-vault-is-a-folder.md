---
id: 08-02
title: "How Obsidian works: a vault is just a folder"
minutes: 30
summary: What's really on disk — notes, attachments and the .obsidian folder — how Obsidian notices files your bot writes, how links find notes by name, the settings that matter for a bot-fed vault, and which plugins help.
keywords: obsidian vault folder markdown files attachments .obsidian config workspace file watcher external changes link resolution shortest path unique names files and links settings core plugins backlinks graph outline templates bases community plugins dataview search operators trash
---

The most important fact about Obsidian for this project: **a vault is an ordinary folder of files.** There's no database to talk to and no API to call. Your bot "integrates with Obsidian" by writing Markdown files into that folder — Obsidian does the rest.

## What's on disk

```text
MyVault/
├── .obsidian/                 ← Obsidian's settings for this vault (hidden folder)
│   ├── app.json               ← editor and files-and-links settings
│   ├── appearance.json
│   ├── core-plugins.json
│   ├── community-plugins.json
│   ├── plugins/               ← installed community plugins and their settings
│   └── workspace.json         ← open tabs and layout (changes constantly)
├── Sources/
│   └── 2026-12-10 Constructor injection over field injection.md
├── Concepts/
│   └── Constructor injection.md
├── Topics/
│   └── Spring.md
└── Attachments/
    └── DAbc123XyZ-01.jpg
```

- **Notes** are `.md` files, anywhere in the folder tree.
- **Attachments** (images, PDFs, audio) are normal files; notes reference them by name.
- **`.obsidian/`** holds this vault's configuration. Your bot must **never write there** (and should skip it when listing notes — lesson 02-05).

> [!tip] One vault per device? No — one vault, synced
> The same folder synced to your phone (Module 9) *is* the same vault. Settings in `.obsidian/` can sync too, which is usually what you want — except `workspace.json`, which changes whenever you click around and causes needless sync conflicts. Sync tools usually let you exclude it.

## Obsidian watches the folder

While Obsidian is open, it watches the vault for changes. When your bot creates or updates a file, Obsidian notices within a moment: the note appears in the file explorer, search updates, links resolve. You don't need to restart or "refresh" anything.

Two cautions:

- **Write files atomically** (lesson 02-05). Obsidian reads files as soon as they change; a half-written file can briefly show up broken — or worse, get synced.
- **Avoid editing a note while the bot rewrites it.** If you're typing in "Constructor injection" at the exact moment the bot appends an insight, one change can overwrite the other. Lesson 08-06 keeps bot edits small and targeted to minimise this.

## How links find notes

A wikilink like `[[Constructor injection]]` doesn't contain a path. Obsidian resolves it by **file name**, wherever the file lives in the vault. If two files have the same name in different folders, Obsidian needs more of the path to tell them apart.

That gives you a rule for the bot: **keep note names unique across the vault.** Then links stay short and unambiguous, and the bot can write `[[Constructor injection]]` without caring which folder the note is in. (Source notes get a date prefix — lesson 08-06 — partly for this reason.)

### Renaming

When *you* rename a note inside Obsidian, it updates every link to it automatically (with the right setting on). When the **bot** renames or moves a file on disk, Obsidian only sees "file deleted, file created" — links aren't updated. So the bot should **never rename** notes; it creates and appends only.

## Settings worth setting for a bot-fed vault

**Settings → Files and links**:

| Setting | Choose | Why |
|---|---|---|
| Automatically update internal links | On | Your manual renames keep links intact |
| Default location for new attachments | A folder: `Attachments` | Keeps images out of note folders |
| New link format | Shortest path when possible | Matches what the bot writes |
| Use [[Wikilinks]] | On | Consistent with the bot |
| Excluded files | `Attachments/` (optional) | Keeps images out of search and graph |

**Settings → Core plugins**: make sure **Backlinks**, **Outgoing links**, **Graph view**, **Outline**, **Templates**, **Properties view** and **Bases** are enabled.

## Plugins: core and community

Core plugins ship with Obsidian. Useful here:

- **Backlinks** — "what links to this note?" — the engine of your knowledge graph (lesson 08-04).
- **Graph view** — a visual map of notes and links.
- **Bases** — database-like table and card views of notes filtered by their properties, stored in `.base` files. Perfect for "all sources with `status: new`" (lesson 08-03).
- **Templates** — insert template notes; handy when you write notes by hand in the same shapes the bot uses.

Community plugins are made by other users. Install only what you need:

- **Remotely Save** — sync via Dropbox and others (Module 9).
- **Dataview** — query notes with a query language; overlaps with Bases, but very popular.

Community plugins run with full access to your vault, so prefer popular, maintained ones.

## Search operators

Obsidian's search is powerful once you know a few operators:

| Search | Finds |
|---|---|
| `tag:#spring` | Notes with that tag |
| `path:Sources` | Notes in a folder |
| `file:injection` | File names containing the word |
| `line:(proxy private)` | Lines containing both words |
| `[status:new]` | Notes whose `status` property is `new` |

## Deleted notes

Deleting in Obsidian moves files to the system trash or the vault's `.trash` folder (your choice in settings). If the bot ever deletes (e.g. an **Undo** button — lesson 04-05), it should do the same: **move** files to `.trash/` rather than deleting outright, so a mistake is recoverable.

## Try it

1. Open your test vault folder in a file manager and in a terminal (`ls -la`). Find `.obsidian/` and look at `app.json` and `core-plugins.json`.
2. With Obsidian open, create a note from the terminal: `echo "# Hello from the shell" > ~/lab/test-vault/Hello.md`. Watch it appear in Obsidian.
3. Create two notes with the same name in different folders, link to that name from a third note, and see how Obsidian handles it.
4. Rename a note inside Obsidian and check the links update. Then rename one with `mv` in the terminal and see the links break.
5. Set the "Files and links" settings from the table, enable the core plugins listed, and create a Base that lists all notes in `Sources/`.

## Check yourself

**Q:** How does the bot "integrate" with Obsidian?

**A:** By writing Markdown files into the vault folder. A vault is just a folder; Obsidian watches it and picks up new and changed files automatically. There's no API involved.

**Q:** Why should note names be unique across the whole vault?

**A:** Wikilinks resolve by file name, not path. Unique names keep links short and unambiguous, so the bot can write `[[Name]]` without worrying about folders.

**Q:** Why should the bot never rename notes?

**A:** A rename on disk looks to Obsidian like a delete plus a create, so existing links to the old name break. Only renames done inside Obsidian update links.

**Q:** Why move notes to `.trash/` instead of deleting them in an Undo feature?

**A:** So mistakes are recoverable: the file is out of sight but can be restored, the same way Obsidian's own delete works.

## Go deeper

- [Obsidian Help: How Obsidian stores data](https://obsidian.md/help/data-storage) — vaults, files and the config folder.
- [Obsidian Help: Bases](https://obsidian.md/help/bases) — database views of your notes.
- [Obsidian Help: Search](https://obsidian.md/help/plugins/search) — every search operator.
