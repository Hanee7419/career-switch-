---
id: 05-02
title: "What's official, what's allowed, and the real risks"
minutes: 30
summary: An honest map of Instagram's official APIs (and why none simply hands you another creator's slides), what the Terms say about automated collection, the risks to your account, and the habits that keep this a respectful personal tool.
keywords: instagram graph api instagram api business discovery oembed meta app review terms of use automated collection scraping personal use account risk rate limiting datacenter ip secondary account copyright credit creators
---

Before writing a downloader, you need a clear-eyed view of the ground you're standing on. This bot fetches posts made by *other people*, from a platform that doesn't offer a simple official way to do that. Understanding why shapes several design decisions — and is a mature thing to be able to explain.

> [!info] Not legal advice
> This lesson explains the landscape so you can make informed choices. It isn't legal advice; read the current terms yourself, and if you ever build something for other people or money, get proper advice.

## The official options, and their limits

### 1. The Instagram API (Graph API) for your own professional account

Meta's official API lets an app read and publish content for **Instagram professional accounts** (business or creator) that have authorised it — your *own* posts, comments and insights. It's built for brands managing their accounts, not for reading arbitrary posts from others.

### 2. Business Discovery

A feature of that API lets an authorised professional account look up **public basic data and posts of other professional accounts** by username. It's the closest thing to an official route — but it needs a Meta developer app, your own professional account connected to it, and permissions; it only works for business/creator accounts (not personal ones); and you'd have to find a post by scanning the creator's recent media. Heavy setup for a personal notes bot.

### 3. oEmbed

oEmbed returns HTML to *embed* a post on a website. It requires a Meta app with the oEmbed feature approved through App Review, and since late 2025 it no longer returns the thumbnail or author name — just embed markup. It doesn't give you slide images or text. Not useful here.

**Bottom line:** there's no official, lightweight API that returns another creator's carousel images and caption for a personal tool. That's why the open-source tools in lesson 05-04 exist: they act like a logged-in browser.

## What the Terms say

Instagram's Terms of Use prohibit collecting information in an automated way **without Instagram's permission**. Automated downloading with your login session sits in that zone, even for personal use. Practically, the consequences people encounter are:

- **Challenges and temporary blocks** — "Please wait a few minutes before you try again", login checkpoints, forced password resets.
- **Action blocks or disabled accounts** — rarer, more likely with high volume or obviously robotic patterns.
- **IP-level throttling** — requests from cloud servers (datacenter IP ranges) are treated with more suspicion than home connections.

Separately from Instagram's rules, the **content** belongs to its creators. Saving it into your private notes for your own learning is a very different thing from republishing it.

## Habits that keep this a respectful personal tool

1. **Personal volume only.** You'll process what *you* consciously share — maybe 5–30 posts a day. Never crawl profiles, hashtags or "everything a creator posted".
2. **One post at a time, with pauses.** Your one-job-at-a-time worker (lesson 02-08) already does this. Add a short random delay between Instagram requests.
3. **Use a secondary account** for the downloader's login cookies. If Instagram challenges or restricts it, your main account is unaffected.
4. **Keep notes private and credit creators.** Every source note records the creator's username and the original link (Module 8). You're building a study notebook, not a content farm.
5. **Don't redistribute** media or full transcripts. Your notes are your *summaries and key points*, with a link back.
6. **Fail gracefully.** When Instagram blocks a request, *stop* and retry much later (or ask you) rather than hammering.

> [!warning] Cloud IPs get blocked more
> If downloads work from your laptop but fail from the Oracle VM, that's likely IP reputation, not your code. A practical design: keep the bot on the server, and if Instagram blocks it, fall back to running *only the downloader* on a home machine (Module 11 discusses this), or accept occasional retries.

## How this shapes the architecture

These realities explain several decisions you'll make later:

| Reality | Design decision |
|---|---|
| No official API for other creators' posts | Use maintained open-source downloaders, called as processes (lesson 05-04) |
| Tools break when Instagram changes | Keep tools updatable (`pipx upgrade`), monitor failures, alert yourself |
| Blocks and challenges happen | Classify as temporary/permanent; back off; a **Retry** button (lesson 04-05) |
| Cookies expire | Detect "login required" errors and tell you to refresh cookies |
| Personal use | Single worker, low volume, secondary account |
| Content belongs to creators | Source notes always record author and link |

## A second input path that's always allowed

You can always send the bot things **you** have: screenshots of slides (lesson 04-07), a PDF from a creator's free guide, a copied caption. These skip Instagram entirely. Building that path alongside link handling makes your bot useful even on days Instagram is grumpy.

## Try it

1. Find and read the current Instagram Terms of Use section about what you can't do (search "Instagram Terms of Use"). Note the exact wording about automated collection in your notes, in your own words.
2. Create (or decide on) a secondary Instagram account for the bot. Follow a few creators you learn from, so it looks like a normal account.
3. Write your bot's "fair use rules" in three bullet points in your notes — volume, crediting, no redistribution — as if writing the README.
4. Look at Meta's developer docs page for the Instagram Platform and find what kinds of accounts and permissions it supports. Note why it doesn't fit this project.
5. Decide what your bot should do the first time a download fails with "login required" (reply text, buttons) and write it down.

## Check yourself

**Q:** Why isn't oEmbed useful for getting a post's slides and caption?

**A:** It returns embed HTML for displaying a post on a website, requires an approved Meta app, and no longer includes thumbnails or author names. It doesn't provide the images or text you need to extract knowledge.

**Q:** Why use a secondary Instagram account for the downloader's cookies?

**A:** Automated access can trigger challenges or restrictions. If that happens, it affects only the secondary account, not your main account and its history.

**Q:** Name three design decisions in the bot that follow from Instagram's lack of an official API for this use.

**A:** Using open-source downloaders as external processes; classifying download failures and backing off with retries; detecting expired cookies and alerting yourself. (Also: low-volume single worker, keeping tools easy to update.)

**Q:** What's the difference between saving a post into your private notes and republishing it?

**A:** Private notes with your own summaries, credit and a link back are personal study use. Republishing someone's media or text exposes their work to others without permission, which is a far more serious use of their content.

## Go deeper

- [Meta for Developers: Instagram Platform](https://developers.facebook.com/docs/instagram-platform) — what the official API covers.
- [Meta for Developers: oEmbed](https://developers.facebook.com/docs/instagram-platform/oembed) — the embed endpoint and its requirements.
- [Instagram Help Center: Terms of Use](https://help.instagram.com/581066165581870) — read the current terms yourself.
