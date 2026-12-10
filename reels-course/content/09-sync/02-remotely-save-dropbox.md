---
id: 09-02
title: Remotely Save + Dropbox in detail
minutes: 35
summary: Set up Remotely Save on desktop and iPhone, where your vault lives inside Dropbox, the sync triggers and settings that matter, conflict handling, what to exclude, why not to enable its encryption if the bot will write to Dropbox, and a safe first sync.
keywords: remotely save obsidian plugin dropbox oauth apps remotely-save folder sync on startup auto sync interval conflict handling ignore paths workspace.json encryption password first sync backup skip large files
---

You've chosen Remotely Save with Dropbox. This lesson sets it up properly and explains how it behaves, so the bot's notes reliably reach your phone — and so you know exactly what to expect.

## What Remotely Save is

A community plugin that runs **inside Obsidian** (desktop and mobile) and syncs the vault with a cloud storage service. Its basic features — including Dropbox, OneDrive (App Folder), S3-compatible storage and WebDAV — are free; some services and smarter conflict handling are paid "Pro" features.

Because it runs inside Obsidian, it syncs **when Obsidian is running**: at startup, on an interval, or when you tap the sync button. iPhone apps can't run freely in the background, so on the phone, sync happens when you open Obsidian.

## Set it up

On the computer first:

1. **Back up your vault** (copy the folder somewhere). Always, before the first sync.
2. Settings → Community plugins → Browse → **Remotely Save** → Install → Enable.
3. In its settings, choose **Dropbox** and click **Auth**. Your browser opens Dropbox's consent page; approve; you're sent back to Obsidian.
4. Run a sync. Remotely Save creates an app folder in your Dropbox at **`/Apps/remotely-save/<your vault name>/`** and uploads the vault there.

Then on the iPhone:

1. Create (or open) a vault **with the same name** in Obsidian on the phone.
2. Install and enable Remotely Save the same way, choose Dropbox, and authorise.
3. Sync. The phone downloads everything from `/Apps/remotely-save/<vault name>/`.

> [!info] App folder access
> Remotely Save's Dropbox connection uses an **app folder**: it can only see `/Apps/remotely-save/`, not the rest of your Dropbox. That's good for privacy — and it matters in the next lesson, where your bot needs to write into that same folder.

## Settings that matter

| Setting | Suggested | Why |
|---|---|---|
| Sync on startup | On | Open the app → get the latest notes |
| Auto sync interval | Every 5–10 minutes (desktop) | Bot notes reach Dropbox soon after they're written |
| Sync on save / after edits | On, with a short delay | Your phone edits go up quickly, before the bot touches the same note |
| Skip large files | e.g. > 20 MB | Keep sync quick and light on mobile data |
| Ignore paths | `.obsidian/workspace.json`, `.obsidian/workspace-mobile.json` | Layout files change constantly and cause useless conflicts |
| Conflict handling | Prefer keeping the newer file, and turn on any "back up before overwriting" option your version offers | Know what happens before it happens |

Setting names move around between versions; read the plugin's settings page and its README for the version you install.

## How it decides what to do

Remotely Save keeps a local record of the state at the **previous successful sync**. On each sync it compares three things — the local file, the remote file, and that record — to decide:

- changed locally only → **upload**;
- changed remotely only → **download** (this is how the bot's new notes reach your phone);
- deleted on one side since last time → **delete** on the other (with its deletion-detection setting);
- changed on both sides → **conflict**, resolved by your chosen strategy.

This is why the bot's notes simply "appear": to the phone's Remotely Save, they're files that changed remotely since its last sync.

## Encryption: a decision you must make now

Remotely Save can **encrypt** your files with a password before uploading, so Dropbox only stores unreadable data. It's a strong privacy feature — but it changes everything for the bot:

- With encryption **off**, the files in Dropbox are plain Markdown, so a server can read and write them directly (next lesson).
- With encryption **on**, anything else writing into that folder writes *unencrypted* files into an encrypted remote, which breaks sync.

If your bot will run on a server and write to Dropbox, **leave encryption off** (your notes are public-post summaries anyway) — or keep the vault on a machine running Obsidian desktop, where Remotely Save itself does the uploading.

## The desktop-as-hub setup (works today)

While the bot runs on a desktop computer, the simplest working arrangement is:

```flow
Bot | writes .md into the local vault -> Obsidian desktop + Remotely Save | uploads every few minutes -> Dropbox | /Apps/remotely-save/Vault -> iPhone Obsidian + Remotely Save | downloads when opened
```

Its limitation: **Obsidian desktop must be running** on that machine for notes to leave it. That's exactly what breaks when you move the bot to a headless server — solved in the next lesson.

## A safe first sync

1. Back up both sides.
2. Make the **computer** the source of truth: sync it first, wait until Dropbox shows all files.
3. Sync the **phone** into an **empty** vault with the same name.
4. Create a test note on the phone, sync; check it appears on the computer. Then the other way round.
5. Only then point the bot at the real vault.

## Try it

1. Back up your test vault, install Remotely Save on desktop and phone, connect Dropbox, and do the safe first sync.
2. Find the vault in Dropbox's web interface under `/Apps/remotely-save/`.
3. Write a note into the vault from the terminal (as the bot would), wait for the auto sync, then open Obsidian on your phone and find it. Time how long it took end to end.
4. Create a conflict on purpose: edit the same note on phone (offline) and desktop, then sync both. See what your conflict setting does.
5. Add the `workspace` files to ignored paths and note the exact setting names your version uses.

## Check yourself

**Q:** When does Remotely Save sync on an iPhone?

**A:** When Obsidian is open: on startup, on its interval while open, or manually. iOS doesn't let it run freely in the background, so notes arrive when you open the app.

**Q:** Where does Remotely Save put your vault in Dropbox?

**A:** In its app folder: `/Apps/remotely-save/<vault name>/`. It can only access that app folder.

**Q:** How does it know the bot's new notes should be downloaded to the phone?

**A:** It compares the local file, the remote file and its record of the previous sync. Files that changed (or appeared) remotely since the last sync are downloaded.

**Q:** Why should encryption stay off if the bot will write to Dropbox directly?

**A:** With encryption on, the remote copies are encrypted, and plain files written by the bot wouldn't fit that format, breaking sync. Direct writes only work with an unencrypted remote.

## Go deeper

- [Remotely Save on GitHub](https://github.com/remotely-save/remotely-save) — features, settings and docs for each service.
- [Remotely Save docs: Dropbox](https://github.com/remotely-save/remotely-save/tree/master/docs) — service-specific notes and known limitations.
