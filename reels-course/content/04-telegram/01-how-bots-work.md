---
id: 04-01
title: How Telegram bots work
minutes: 30
summary: Bots vs user accounts, creating your bot with BotFather, what the token really is, chats vs users, why your bot is public by default, and the settings worth changing on day one.
keywords: telegram bot botfather newbot token username revoke setprivacy setcommands setdescription chat id user id private chat group channel bot api mtproto getme
---

Telegram is the front door of your bot: it's where you share posts and where the bot reports back. Before writing any code, you need to understand what a bot *is* on Telegram, what it can and can't do, and how to set one up.

## What a bot is

A Telegram **bot** is a special account controlled by a program instead of a person. It has a name and a username (always ending in `bot`, like `@my_notes_bot`), and people can message it like anyone else. Differences from a normal account:

- A bot **can't start a conversation**. A person must message it first (usually by pressing **Start**, which sends `/start`). After that, the bot can message that person.
- A bot has no phone number and no "last seen".
- A bot talks to Telegram through the **Bot API** — a simple HTTPS + JSON interface hosted by Telegram at `api.telegram.org`. (Normal apps use a lower-level protocol called MTProto; you don't need it.)

```flow
You | in the Telegram app -> Telegram servers | store messages -> Bot API | api.telegram.org -> Your program | asks for updates, sends replies
```

Your program never connects to your phone. Telegram's servers sit in the middle, holding messages until your program asks for them.

## Create your bot with BotFather

Bots are created by talking to another bot: **@BotFather** (the official one — check for the blue verification tick).

1. Open a chat with @BotFather and send `/newbot`.
2. Give it a **display name**, e.g. `Notes from Reels`.
3. Give it a **username**, which must be unique and end in `bot`, e.g. `hanisha_reels_notes_bot`.
4. BotFather replies with a **token** like:

```text
123456789:AAH4k3Xbq5yZ0-ExampleTokenDoNotUse_xyz
```

The part before the colon is the bot's numeric ID; the rest is the secret.

### The token is the bot

**Whoever has the token controls the bot**: they can read every message sent to it and send messages as it. Treat it exactly like a password (lesson 01-04):

- Store it only in environment variables or a git-ignored file.
- Never paste it into chats, screenshots or code you share.
- If it leaks, send `/revoke` to BotFather and pick your bot — the old token stops working instantly and you get a new one.

### Your first API call

With the token in a shell variable (lesson 01-05):

```bash
read -s TG_TOKEN && export TG_TOKEN
curl -s "https://api.telegram.org/bot${TG_TOKEN}/getMe" | jq .
```

```json
{
  "ok": true,
  "result": {
    "id": 123456789,
    "is_bot": true,
    "first_name": "Notes from Reels",
    "username": "hanisha_reels_notes_bot",
    "can_join_groups": true,
    "can_read_all_group_messages": false,
    "supports_inline_queries": false
  }
}
```

`getMe` is the "hello world" of the Bot API: it proves your token works.

## Users, chats and IDs

Two kinds of IDs matter:

- **User ID** (`from.id`) — identifies a *person* (or bot). Stable forever.
- **Chat ID** (`chat.id`) — identifies a *conversation*. In a private chat with your bot, the chat ID equals your user ID. Groups and channels have their own (negative) IDs.

Chat types: `private` (one-to-one), `group`, `supergroup`, `channel`. Your bot only needs private chats.

To reply, you need the **chat ID** from the incoming message. To decide whether someone is *allowed* to use the bot, you check the **user ID**.

### Find your own user ID

Message your new bot (press Start, then send "hi"), then:

```bash
curl -s "https://api.telegram.org/bot${TG_TOKEN}/getUpdates" | jq '.result[-1].message.from'
```

Note your `id`. It becomes the `allowed-user-id` in your config (lesson 03-03).

## Your bot is public — plan for it

Anyone can find a bot by its username and press Start. There's no setting that makes a bot private. That means your bot must **check who's talking** on every update and ignore (or politely refuse) everyone except you. Otherwise a stranger could fill your vault with junk or burn through your free LLM quota. You'll implement this allow-list in Module 11 — but design for it from the first line of code.

> [!warning] Don't put your bot's username anywhere public
> Obscurity isn't security, but there's no reason to invite strangers. Keep the username out of GitHub READMEs and screenshots.

## Settings worth changing in BotFather

Send `/mybots`, choose your bot, then **Edit Bot** and **Bot Settings**:

| Setting | Do this | Why |
|---|---|---|
| Description | "Send me an Instagram post or reel link and I'll file it into your notes." | Shown before someone presses Start |
| About | Short one-liner | Shown on the bot's profile |
| Commands | `start - What this bot does`, `status - Queue and last jobs`, `help - How to use me` | Shows a command menu in the chat (you can also set these from code with `setMyCommands`) |
| Allow Groups? | **Turn off** | Your bot is personal; no reason to be added to groups |
| Group Privacy | Leave on | Only matters in groups |

## What a bot can and can't do (for this project)

✅ Receive text messages, links, photos and files you send it.
✅ Reply, edit its own messages, add buttons, react with emoji.
✅ Download files you send it (up to 20 MB through the standard Bot API).
❌ Read your Instagram or fetch anything from Instagram itself — it only sees the **link** you share. Downloading is your program's job (Module 5).
❌ Message you before you've pressed Start.

## Try it

1. Create your bot with @BotFather. Store the token in your password manager and in your `.env` file (git-ignored).
2. Call `getMe` with curl and with the Java `GetMe` program from lesson 02-06.
3. Press Start in your bot's chat, send "hi", and find your user ID and chat ID with `getUpdates`. Confirm they're equal.
4. Set the description, about text and the three commands. Turn off "Allow Groups".
5. Practice the emergency: `/revoke` the token, confirm `getMe` now fails with `401`, and update your `.env` with the new token.

## Check yourself

**Q:** Why can't your bot send you a message before you've talked to it?

**A:** Telegram doesn't let bots start conversations, to prevent spam. A user must contact the bot first (typically by pressing Start); only then can the bot message that user.

**Q:** In a private chat with your bot, how do your user ID and the chat ID relate?

**A:** They're the same number. In groups and channels the chat ID differs (and is negative), but a private chat's ID is the other person's user ID.

**Q:** Someone finds your bot's username and sends it a link. What happens if you haven't added an allow-list?

**A:** Your bot processes it like your own messages — downloading, spending your LLM quota and writing notes into your vault. Bots are public, so the code must check the sender's user ID on every update.

**Q:** Your token was in a screenshot you posted. What do you do?

**A:** Send `/revoke` to @BotFather for that bot to invalidate the old token immediately, then update the token in your configuration everywhere it's used.

## Go deeper

- [Telegram: Bots — an introduction for developers](https://core.telegram.org/bots) — capabilities and BotFather.
- [Telegram: From BotFather to "Hello World"](https://core.telegram.org/bots/tutorial) — the official step-by-step tutorial (in Java!).
- [Telegram Bot API: getMe](https://core.telegram.org/bots/api#getme) — the reference for your first method.
