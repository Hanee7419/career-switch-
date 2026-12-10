---
id: 01-04
title: APIs, authentication and rate limits
minutes: 35
summary: What makes something an API, the five ways APIs check who you are (and the one this bot uses for each service), keeping secrets secret, and living within rate limits.
keywords: api rest rpc endpoint documentation authentication api key bearer token oauth refresh token cookie secret rotation rate limit quota 429 retry-after backoff
---

An **API** (application programming interface) is a promise one program makes to others: "send me requests shaped like *this*, and I'll respond like *that*." For web APIs, the requests are HTTP and the shapes are usually JSON. Your bot will use at least four: Telegram's Bot API, an LLM API, a speech-to-text API and Dropbox's API.

## Two styles you'll meet

### Resource style (REST)

The URL names a **thing**, and the HTTP method says what to do with it:

```text
GET    /notes/42        read note 42
PUT    /notes/42        replace note 42
DELETE /notes/42        delete note 42
POST   /notes           create a new note
```

### Action style (RPC)

The URL names an **action**, and you usually `POST` the details:

```text
POST /bot<token>/sendMessage       {"chat_id": 1, "text": "hi"}
POST /bot<token>/getUpdates        {"offset": 803415226, "timeout": 30}
POST /2/files/upload               (Dropbox: upload a file)
POST /v1beta/models/<model>:generateContent   (Gemini)
```

Telegram's Bot API is pure action style. Neither style is better; recognise which one you're looking at so you know where to put things.

## Reading API documentation

You'll live in API docs. Telegram's are a good model — each method has a table like this:

| Parameter | Type | Required | Description |
|---|---|---|---|
| `chat_id` | Integer or String | Yes | Unique identifier for the target chat |
| `text` | String | Yes | Text of the message, 1–4096 characters after entities parsing |
| `parse_mode` | String | Optional | Mode for parsing entities in the message text |

Learn to extract four things from any docs page:

1. **The endpoint** — URL and method.
2. **Required inputs** — and their types and limits (`1–4096 characters` is a limit you *will* hit with long summaries).
3. **The response shape** — what JSON comes back on success.
4. **Errors and limits** — what failure looks like and how often you may call.

## Authentication: proving who you are

Servers need to know who's calling — to charge you, limit you, and keep your data private. There are five common methods, and this project uses all of them:

### 1. Secret in the URL — Telegram

```text
https://api.telegram.org/bot123456789:AAH4k…xyz/getMe
```

The **bot token** is part of the path. Simple, but dangerous in one specific way: URLs end up in **logs, error messages and stack traces**. If your code logs "calling https://api.telegram.org/bot123…/sendMessage", your token is now in a log file. Never log full Telegram URLs.

### 2. API key in a header — Gemini

```http
x-goog-api-key: AIzaSy…
```

A static secret sent in a custom header. Easy to use, easy to keep out of URLs and logs.

### 3. Bearer token — Groq, Dropbox and many others

```http
Authorization: Bearer gsk_…
```

The standard `Authorization` header with the word `Bearer` ("whoever *bears* this token is allowed in"). Same idea as an API key, standard location.

### 4. OAuth 2.0 — Dropbox

When a program acts *on behalf of your account* (writing into your Dropbox), the provider doesn't want you to paste your password into it. OAuth solves this:

```flow
Your app | opens Dropbox login -> You | log in and approve -> Dropbox | gives app a code -> Your app | swaps code for tokens
```

You end up with two tokens:

- an **access token** — short-lived (Dropbox's last a few hours), sent as `Authorization: Bearer …`;
- a **refresh token** — long-lived, used only to get a new access token when the old one expires.

Your bot stores the refresh token and, whenever a call returns `401` because the access token expired, quietly gets a new one. You'll implement this in Module 9.

### 5. Cookies — Instagram

Instagram's website knows you're logged in because your browser sends a **session cookie** with every request. Downloader tools reuse that cookie to act as you. It's effectively your password for as long as the session lasts — protect the cookies file accordingly.

## Secrets hygiene: the non-negotiables

A leaked secret means someone else can run your bot, spend your quota, or read your Dropbox. Rules:

1. **Never commit secrets to Git.** Not even "just for now" in a private repo. Git history keeps them forever.
2. **Load secrets from the environment** (environment variables or a config file outside the repository). Module 3 shows the Spring way.
3. **Never paste secrets into chats, screenshots, issue reports or AI prompts.**
4. **Don't log them** — including inside URLs (Telegram!) and in exception messages.
5. **Rotate when in doubt.** Telegram: BotFather's `/revoke` gives you a new token and kills the old one. Every provider has a "regenerate key" button. Rotating takes two minutes; cleaning up after a leak takes much longer.

> [!warning] GitHub scans for leaked keys — and so do attackers
> Bots crawl public repositories for strings that look like API keys, within minutes of a push. If a key ever lands in a public commit, treat it as stolen and rotate it immediately, even if you delete the commit.

## Rate limits and quotas

Every API limits how much you can use it, to protect the service and enforce pricing. You'll see three kinds:

- **Rate limits** — requests per second or minute (e.g. "about 1 message per second per chat" for Telegram).
- **Quotas** — totals per day or month (e.g. "N requests per day" on a free LLM tier).
- **Size limits** — maximum file size, message length, tokens per request.

When you exceed a limit, the API tells you:

```http
HTTP/1.1 429 Too Many Requests
Retry-After: 30
```

or, in Telegram's case, in the JSON body:

```json
{"ok": false, "error_code": 429, "description": "Too Many Requests: retry after 30", "parameters": {"retry_after": 30}}
```

### How a well-behaved client handles limits

1. **Don't hammer.** Process jobs one at a time from a queue instead of firing everything at once.
2. **Honour `Retry-After`.** If the server says wait 30 seconds, wait at least 30.
3. **Back off exponentially** when no wait time is given: retry after 1s, then 2s, 4s, 8s… with a little randomness ("jitter") so many clients don't retry in sync. Give up after a few attempts and record the failure.
4. **Cache** what doesn't change — don't re-ask the LLM about a post you already processed.
5. **Watch the headers.** Many APIs report remaining quota (`x-ratelimit-remaining`), so you can slow down before hitting the wall.

> [!bot] In your bot
> Your bot is a "personal" workload: maybe 5–30 posts a day. That fits comfortably in free tiers *if* you process posts one at a time and never retry in a tight loop. Rate-limit handling is less about volume and more about not getting stuck when a provider has a bad minute.

## Try it

1. Open the [Telegram Bot API docs](https://core.telegram.org/bots/api) and find `sendMessage`. Write down: the endpoint, the required parameters, the text length limit, and two optional parameters that look useful.
2. Find `getUpdates` in the same docs. Write down what `offset` and `timeout` do, in your own words — you'll implement them in Module 4.
3. Run `curl -si https://api.github.com/rate_limit | head -20` and find the headers that describe your remaining quota. What's the limit for unauthenticated calls?
4. Make a file `~/lab/reels-bot/.env.example` listing the secrets your bot will eventually need (names only, no values): Telegram token, LLM key, speech-to-text key, Dropbox refresh token. This is your "secrets inventory".
5. Write a `.gitignore` in `~/lab/reels-bot` that ignores `.env`, `*.cookies.txt`, `cookies.txt` and `*.db`.

## Check yourself

**Q:** Why is Telegram's "token in the URL" design a logging risk?

**A:** URLs are commonly written to logs, error messages and stack traces. If your code logs the full request URL, the bot token ends up in plain text in your logs, where anyone with log access can steal it.

**Q:** In OAuth, why have both an access token and a refresh token?

**A:** The access token is short-lived, so if it leaks it stops working soon. The refresh token is long-lived but only ever sent to the provider's token endpoint to mint new access tokens, so it's exposed far less. Together they balance convenience and safety.

**Q:** An API returns `429` with no `Retry-After`. What's a sensible retry plan?

**A:** Exponential backoff with jitter: wait about 1s, then 2s, 4s, 8s (each with some randomness), up to a small maximum number of attempts, then give up and record the failure instead of retrying forever.

**Q:** A key was accidentally pushed to a public GitHub repo and you deleted the commit five minutes later. Are you safe?

**A:** No. Automated scanners can find keys within minutes, and the commit may already be cloned or cached. Rotate (regenerate) the key immediately and treat the old one as compromised.

## Go deeper

- [Telegram Bot API reference](https://core.telegram.org/bots/api) — bookmark it; you'll use it constantly.
- [OAuth 2.0 at oauth.net](https://oauth.net/2/) — the official overview of grants, tokens and refresh tokens.
- [Dropbox OAuth guide](https://developers.dropbox.com/oauth-guide) — refresh tokens in practice.
