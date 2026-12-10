---
id: 09-01
title: How file sync works, and your options for Obsidian on iPhone
minutes: 35
summary: What a sync tool actually does — detecting changes, deletions and conflicts — why sync isn't backup, why iPhone makes Obsidian sync special, and an honest comparison of Obsidian Sync, iCloud, Remotely Save, Git and Syncthing for a Linux-plus-iPhone setup.
keywords: file sync change detection modification time hash deletion tombstone conflict last writer wins conflict copy sync is not backup ios sandbox obsidian mobile obsidian sync icloud remotely save dropbox git working copy syncthing mobius case sensitivity
---

The bot writes files on one machine; you read them on your phone. Something has to carry changes between the two — and sometimes *both* sides change the same note. Understanding what sync tools do (and fail to do) will save you from the classic disaster: a note that silently loses its content.

## What a sync tool does

```flow
Device A changes a file -> Sync tool notices | time, size or hash changed -> Uploads to the shared copy -> Device B's tool notices the remote change -> Downloads it
```

Every sync tool must answer three questions:

1. **What changed?** — usually by comparing modification time and size (fast) or a content hash (accurate) against what it saw at the last sync.
2. **Was it deleted, or is it new on the other side?** — a missing file is ambiguous. Tools remember the previous state (a "sync record") to tell "deleted here" from "created there".
3. **What if both sides changed?** — a **conflict**.

## Conflicts

You edit "Constructor injection" on your phone on the metro, while the server adds a new insight bullet to the same note. Both versions changed since the last sync. Strategies:

| Strategy | What happens | Risk |
|---|---|---|
| Last writer wins | The newest copy overwrites the other | **The other side's change is silently lost** |
| Keep both | A conflict copy is saved alongside (`Note (conflict).md`) | Clutter, manual merging |
| Merge | Combine both changes line by line | Can produce odd results; not every tool offers it |

Your design already reduces conflicts: the bot only appends small lines inside markers (lesson 08-06), so a conflict is rarely about the same lines — but a simple "last writer wins" tool can still drop one side's change entirely. Keep that in mind when you choose.

## Sync is not backup

If a bug empties 200 notes, sync faithfully **copies the damage everywhere** within minutes. A backup is a separate copy that *doesn't* immediately follow your changes, with history you can go back to. You need both — Module 11 sets up backups (Git history of the vault is a great one).

## Why iPhone is special

iOS **sandboxes** apps: each app sees only its own storage (and iCloud Drive, if it supports it). Obsidian on iPhone can't simply open "the Dropbox folder" the way a desktop app opens any folder. So on iPhone, syncing must happen either:

- through **iCloud Drive** (where Obsidian can store a vault), or
- **inside Obsidian itself** — via the paid **Obsidian Sync** service or a **community plugin** that talks to a cloud service.

That's the constraint that shapes your options.

## The options, honestly

| Option | Cost | Works with a Linux server? | iPhone experience | Notes |
|---|---|---|---|---|
| **Obsidian Sync** | Paid subscription | Needs the Obsidian app running somewhere to push changes | Excellent: background, end-to-end encrypted, version history | Easiest; costs money |
| **iCloud Drive** | Free (Apple ID storage) | **No official iCloud client for Linux** | Good | Great for Mac/iPhone users; awkward here |
| **Remotely Save** plugin + **Dropbox** (or OneDrive, S3, WebDAV) | Plugin's basic features free; Dropbox free plan | Yes — Dropbox has an API and Linux tools | Good: syncs when Obsidian is open (on start and on an interval) | The pragmatic free choice |
| **Git** (Obsidian Git plugin, Working Copy on iOS) | Free | Yes, natively | Clunky on iPhone | Excellent history; developer-friendly |
| **Syncthing** (Möbius Sync on iOS) | Free / small one-time cost | Yes | iOS limits background syncing | Peer-to-peer, no cloud |

For a **free** setup with a **Linux** server and an **iPhone**, **Remotely Save + Dropbox** is the practical choice — which is why the next two lessons cover it in depth.

## Two gotchas that apply to every option

### Case sensitivity

Linux file names are **case-sensitive** (`Spring.md` and `spring.md` are two files). Dropbox, iPhone and Windows are **case-insensitive** (they're the same file). If the bot ever creates names that differ only by case, sync will clash or merge them unpredictably. The fix lives in the bot: compare names case-insensitively when deciding whether a note exists (your `conceptKey` from lesson 07-08 already lowercases).

### Characters and length

Each service has its own file-name rules (Dropbox dislikes some emoji and special characters; Windows forbids `:` and `?`). Your `safeFileName` (lesson 02-04) is conservative for exactly this reason.

## Try it

1. Think through a conflict concretely: write in your notes what happens, step by step, if you edit a concept note on your phone while offline and the bot adds a bullet to it, under "last writer wins" and under "keep both".
2. Check where your phone's Obsidian vault currently lives (Obsidian → vault switcher → "Manage vaults"). Is it on device or in iCloud?
3. On Linux, create `Spring.md` and `spring.md` in a test folder. Then think about what Dropbox would do with them, and confirm your `conceptKey` treats them as one.
4. Write down which sync option you're choosing and the one-line reason (cost, Linux support, iPhone experience).

## Check yourself

**Q:** What's a sync conflict, and why is "last writer wins" dangerous?

**A:** A conflict is when the same file changed on two sides since the last sync. "Last writer wins" keeps the newest copy and silently discards the other side's changes.

**Q:** Why isn't sync a backup?

**A:** Sync copies every change — including accidental deletions or corruption — to all devices quickly. A backup keeps independent, older copies you can restore.

**Q:** Why can't Obsidian on iPhone just open a Dropbox folder?

**A:** iOS sandboxes apps so each can only access its own storage (plus iCloud Drive). Sync to other services has to happen inside Obsidian — through Obsidian Sync or a plugin like Remotely Save.

**Q:** Why does case sensitivity matter for the bot?

**A:** Linux treats `Spring.md` and `spring.md` as different files, but Dropbox and iPhone treat them as the same. If the bot creates names differing only by case, sync can clash or overwrite. The bot must compare names case-insensitively.

## Go deeper

- [Obsidian Help: Sync your notes across devices](https://obsidian.md/help/sync-notes) — the official overview of options.
- [Remotely Save on GitHub](https://github.com/remotely-save/remotely-save) — supported services and features.
