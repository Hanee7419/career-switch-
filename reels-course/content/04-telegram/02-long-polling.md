---
id: 04-02
title: Receiving messages with long polling
minutes: 40
summary: Exactly how getUpdates works — offset, timeout, limit and allowed_updates — the polling loop step by step, the 409 Conflict error, and why "at least once" delivery forces you to be idempotent.
keywords: getupdates long polling short polling offset update_id timeout limit allowed_updates confirm 24 hours 409 conflict deletewebhook at-least-once delivery idempotency polling loop
---

Your bot hears about new messages by **asking** Telegram for them. This lesson takes apart the one method that makes that work — `getUpdates` — because nearly every "my bot misses messages" or "my bot answers twice" bug comes from misunderstanding it.

## Short polling vs long polling

**Short polling**: "Anything new?" — "No." — (wait 1 s) — "Anything new?" — "No."… Wasteful, and messages wait up to a second.

**Long polling**: "Anything new? I'll wait up to 30 seconds." Telegram **holds the request open**. The moment a message arrives, it answers immediately. If 30 seconds pass with nothing, it answers with an empty list and you ask again.

```flow
Bot asks | getUpdates timeout=30 -> Telegram waits | up to 30 s -> Message arrives -> Telegram answers | immediately -> Bot processes -> Bot asks again
```

Long polling gives near-instant delivery with very few requests. It's what `timeout` does.

## The four parameters

```json
{ "offset": 803415226, "limit": 100, "timeout": 30, "allowed_updates": ["message", "callback_query"] }
```

### `timeout` — how long Telegram may wait

In seconds. `0` means short polling (answer immediately). Use something like `30`. Remember from lesson 03-04: your HTTP **read timeout must be longer** than this.

### `limit` — how many updates per answer

1 to 100 (default 100). Leave it at the default; your bot will rarely have more than a few waiting.

### `allowed_updates` — which kinds you want

Telegram sends many update types (messages, edits, button presses, channel posts, reactions…). Ask only for what you handle: `["message", "callback_query"]`. Note: Telegram **remembers** this setting between calls, so set it explicitly in your loop rather than relying on whatever was used last.

### `offset` — the important one

Every update has an increasing `update_id`. Telegram keeps each update **until you confirm it**, and you confirm by asking with an `offset` **greater than its `update_id`**:

> Calling `getUpdates` with `offset = last_update_id + 1` tells Telegram: "I've handled everything up to and including `last_update_id`; you can forget it."

Walk through an example:

| Call | You send `offset` | Telegram returns | Meaning |
|---|---|---|---|
| 1 | 0 (or none) | updates 100, 101 | Everything not yet confirmed |
| 2 | 102 | update 102 (a new message) | 100 and 101 are now confirmed and deleted |
| 3 | 103 | `[]` after 30 s | Nothing new; 102 confirmed |

If you **forget to increase the offset**, Telegram returns the same updates on every call — your bot processes the same message forever. That's the classic first-bot bug.

Unconfirmed updates are kept for about **24 hours**. If your bot is down longer than that, older messages are lost — one more reason to keep it running 24/7 (Module 10).

## The polling loop, step by step

```java
long offset = kv.loadOffset();                         // 1. resume from where we stopped
while (running) {
    List<Update> updates = telegram.getUpdates(offset, 30);   // 2. long-poll
    for (Update u : updates) {
        handle(u);                                     // 3. fast: validate, enqueue, acknowledge
        offset = u.updateId() + 1;                     // 4. next time, start after this one
        kv.saveOffset(offset);                         // 5. persist progress
    }
}
```

Why save the offset to the database? If the bot restarts and starts from `offset = 0`, Telegram simply returns all *unconfirmed* updates — so you wouldn't lose anything — but you'd re-handle any update that was handled but not yet confirmed by a following `getUpdates` call. Persisting the offset narrows that window.

## "At least once": the duplicate problem

Look at steps 3 and 5. What if the bot crashes **after** handling an update but **before** saving the offset (or before the next `getUpdates` confirms it)? On restart, Telegram returns that update again. The bot handles it **twice**.

This isn't a Telegram bug; it's fundamental to distributed systems. Delivery is **at least once**: you might see a message more than once, never zero times (within the 24-hour window). You can't fix this by being careful with ordering — there's always a gap between "did the work" and "recorded that I did it".

The solution is to make handling **idempotent** — safe to repeat:

- Enqueue jobs with `INSERT … ON CONFLICT(shortcode) DO NOTHING` (lesson 03-05): a duplicate update creates no duplicate job.
- Make the note writer update an existing source note instead of creating a second one (Module 8).

Then duplicates are harmless, and you can stop worrying about them.

> [!analogy] Picture it
> A courier who isn't sure the parcel arrived will deliver it again. You can't stop the courier from occasionally double-delivering — but if your doorman knows "we already have parcel #102", the second one is simply turned away.

## The 409 Conflict error

```json
{"ok": false, "error_code": 409, "description": "Conflict: terminated by other getUpdates request; make sure that only one bot instance is running"}
```

Telegram allows **one** `getUpdates` caller per bot at a time. You'll see 409 when:

1. **Two copies of your bot are running** — very common: one in IntelliJ and one on the server, or a crashed process that didn't actually die. Stop one.
2. **A webhook is set** (lesson 04-06). Polling and webhooks are mutually exclusive; the error then says "can't use getUpdates method while webhook is active". Call `deleteWebhook` to go back to polling.

```bash
curl -s "https://api.telegram.org/bot${TG_TOKEN}/deleteWebhook" | jq .
```

> [!tip] Dev and prod need different bots
> Once your bot runs on a server, create a **second bot** with BotFather for development on your laptop. Two tokens, two bots, no 409s, and you can't accidentally test against your real vault.

## What to do when getUpdates fails

| Failure | Action |
|---|---|
| Network error / timeout | Wait a few seconds, try again (loop keeps running) |
| 409 Conflict | Log loudly; wait and retry — but this needs human attention |
| 401 Unauthorized | Token revoked or wrong; log loudly and stop polling |
| 429 Too Many Requests | Wait `retry_after` seconds |
| 5xx | Wait with growing delays, try again |

The loop must **never die** from a temporary failure — that's the `catch` + sleep you wrote in lesson 03-06.

## Try it

1. Send three messages to your bot. Call `getUpdates` with curl without an offset, twice. Confirm you get the same three updates both times.
2. Call it with `offset` = the last `update_id` + 1. Then call again without an offset and confirm the three are gone.
3. Run a long poll by hand: `curl -s "https://api.telegram.org/bot${TG_TOKEN}/getUpdates?timeout=30&offset=…"`, and while it's waiting, message your bot from your phone. Notice the instant answer.
4. Cause a 409: run the same long-poll curl in two terminals at once. Read the error.
5. Write the polling loop in your Spring project (from lesson 03-06) with the offset saved in SQLite. Kill the app with `kill -9` (no graceful shutdown) right after sending a message, restart, and observe whether the message is handled again.

## Check yourself

**Q:** What does calling `getUpdates` with `offset = 803415226` tell Telegram?

**A:** That all updates with `update_id` lower than 803415226 have been handled and can be discarded; it returns updates from 803415226 onward.

**Q:** Your bot answers every message over and over. What's the most likely bug?

**A:** It isn't increasing the offset (to `last update_id + 1`), so Telegram keeps returning the same unconfirmed updates on every call.

**Q:** Why can't careful coding guarantee each update is handled exactly once, and what do you do instead?

**A:** There's always a moment between doing the work and recording/confirming it; a crash in that gap causes redelivery. Instead, make handling idempotent (e.g. a unique shortcode with insert-or-ignore) so a repeated update has no extra effect.

**Q:** You get `409 Conflict: terminated by other getUpdates request`. Name two causes.

**A:** Another instance of the bot is polling with the same token (e.g. laptop and server both running), or a webhook is set for the bot (in which case the message mentions the active webhook and `deleteWebhook` fixes it).

## Go deeper

- [Telegram Bot API: Getting updates](https://core.telegram.org/bots/api#getting-updates) — the official description of polling and webhooks.
- [Telegram Bot API: getUpdates](https://core.telegram.org/bots/api#getupdates) — every parameter.
