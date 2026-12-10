---
id: 01-02
title: "HTTP in detail: URLs, methods, headers, bodies and status codes"
minutes: 35
summary: Read and write HTTP like a native — what a request and a response look like as raw text, what each part means, and which status codes your bot should retry.
keywords: http url query string percent encoding method get post put delete header content-type authorization body status code 200 400 401 403 404 409 429 500 503 redirect cookie multipart
---

HTTP is the language your bot speaks with every API. It's a **text protocol**: a request is a few lines of text, then an optional body; the response is the same. If you can read those lines, you can debug any integration.

## The URL, piece by piece

Take a real URL your bot will see:

```text
https://www.instagram.com/p/DAbc123XyZ/?igsh=MWx0dGRw&utm_source=ig_web_copy_link#comments
└─┬─┘   └───────┬───────┘└──────┬─────┘ └──────────────────┬──────────────────┘ └──┬───┘
scheme        host            path                    query string             fragment
```

- **Scheme** — `https` (encrypted) or `http`.
- **Host** — which server. A port can follow: `localhost:8080`. If omitted, `https` means 443.
- **Path** — which resource on that server: `/p/DAbc123XyZ/`.
- **Query string** — after `?`, pairs of `key=value` joined by `&`. Often tracking (`igsh`, `utm_source`) — your bot will strip these.
- **Fragment** — after `#`. It never reaches the server; browsers use it to jump within a page. (This course site uses it for navigation: `#/l/01-02`.)

### Percent-encoding

URLs may only contain a limited set of characters. Anything else — spaces, `&`, `#`, Hindi letters, emoji — must be **percent-encoded** as bytes: a space becomes `%20`, `&` becomes `%26`. If you put user text into a query string without encoding it, a stray `&` will split your parameter in two. In Java you'll use `URLEncoder.encode(text, StandardCharsets.UTF_8)`; curl's `--data-urlencode` does it for you.

## A request, as raw text

This is a real HTTP request your bot could send to Telegram, exactly as it travels (after TLS decryption):

```http
POST /bot123456:ABC-xyz/sendMessage HTTP/1.1
Host: api.telegram.org
User-Agent: reels-bot/0.1
Content-Type: application/json
Content-Length: 43

{"chat_id": 987654321, "text": "Saved ✅"}
```

`Content-Length` counts **bytes, not characters**: the body above has 41 characters but 43 bytes, because ✅ takes 3 bytes in UTF-8. (Module 2 explains why.)

It has four parts:

1. **Request line** — the **method** (`POST`), the **path**, and the protocol version.
2. **Headers** — `Name: value` lines with metadata about the request.
3. **A blank line** — marks the end of the headers.
4. **Body** — the payload, here JSON. `GET` requests usually have no body.

### Methods: what you want to do

| Method | Meaning | Body? | Safe to repeat? |
|---|---|---|---|
| `GET` | Read something | No | Yes |
| `POST` | Create something / perform an action | Yes | **Not necessarily** |
| `PUT` | Replace something at a known address | Yes | Yes |
| `PATCH` | Change part of something | Yes | Depends |
| `DELETE` | Remove something | Usually no | Yes |

"Safe to repeat" is called **idempotence**: doing it twice has the same effect as doing it once. Reading is idempotent; deleting the same file twice leaves it deleted. But `POST /sendMessage` twice sends **two** messages. Keep this in mind — in Module 11 you'll design your whole pipeline so that repeating a step never creates duplicate notes.

Telegram's Bot API accepts both `GET` and `POST` for its methods. You'll use `POST` with a JSON body, because long text and special characters are awkward in a URL.

### Headers you'll use all the time

| Header | Direction | What it says |
|---|---|---|
| `Content-Type` | both | Format of the body: `application/json`, `multipart/form-data`, `text/html; charset=utf-8` |
| `Accept` | request | Formats the client can handle |
| `Authorization` | request | Credentials, e.g. `Bearer sk-…` (Groq, Dropbox) |
| `User-Agent` | request | Which program is calling. Some sites block unknown ones |
| `Content-Length` | both | Size of the body in bytes |
| `Retry-After` | response | How long to wait before retrying (often with `429` or `503`) |
| `Location` | response | Where a redirect points |
| `Set-Cookie` / `Cookie` | both | Session state — how Instagram knows you're logged in |

Header names are case-insensitive: `content-type` and `Content-Type` are the same.

## A response, as raw text

```http
HTTP/1.1 200 OK
Content-Type: application/json

{"ok":true,"result":{"message_id":42,"chat":{"id":987654321,"type":"private"},"date":1765356000,"text":"Saved ✅"}}
```

Status line (protocol, **status code**, reason), headers, blank line, body. Your code checks the status code first, then parses the body.

## Status codes: the server's one-number summary

The first digit tells you the category:

- **2xx — success.** `200 OK`, `201 Created`, `204 No Content` (success, empty body).
- **3xx — go elsewhere.** `301`/`302` redirect to the `Location` header; `304 Not Modified` means your cached copy is fine.
- **4xx — you (the client) did something wrong.** Retrying the same request won't help — fix the request.
- **5xx — the server failed.** Often temporary; retrying later may work.

The ones your bot will actually meet, and what to do:

| Code | Meaning | Your bot should… |
|---|---|---|
| `400 Bad Request` | Malformed request (bad JSON, invalid parameter, message text too long) | Log the response body — it says what's wrong. Don't retry. |
| `401 Unauthorized` | Missing or wrong credentials | Check the token/key. Don't retry. |
| `403 Forbidden` | You're identified but not allowed (e.g. user blocked the bot) | Don't retry. |
| `404 Not Found` | Wrong path — for Telegram, often a typo in the token or method | Check the URL. |
| `409 Conflict` | Clashes with current state — Telegram returns it when **two copies of your bot** call `getUpdates` at once, or a webhook is set | Stop the duplicate. |
| `413 Payload Too Large` | Body too big (e.g. a file over the limit) | Shrink it. |
| `429 Too Many Requests` | Rate limited | **Wait** (honour `Retry-After`), then retry. |
| `500 Internal Server Error` | Server bug | Retry a few times with growing delays. |
| `502` / `503` / `504` | Server or gateway overloaded / down / too slow | Retry with growing delays. |

> [!tip] The response body is your best debugging tool
> APIs explain errors in the body. Telegram answers a bad request with `{"ok":false,"error_code":400,"description":"Bad Request: message text is empty"}`. Always log the body of a failed response — never just "request failed".

## Body formats you'll send

- **JSON** (`application/json`) — most API calls: sending messages, calling LLMs.
- **Form data** (`application/x-www-form-urlencoded`) — `key=value&key2=value2`, like a query string in the body. Old-style but still accepted by many APIs.
- **Multipart** (`multipart/form-data`) — for **uploading files** alongside fields. You'll use it to send an audio file to a speech-to-text API, or a photo to Telegram. The body is split into parts separated by a random "boundary" string, each part with its own headers.

## Redirects

Short links and many websites answer `301`/`302` with a `Location` header pointing elsewhere. Browsers follow automatically; `curl` only follows with `-L`; Java's `HttpClient` only follows if you configure it to. A creator's "link in bio" often redirects two or three times before reaching the real page — your fetcher must follow redirects, but with a limit (so a redirect loop can't hang it).

## HTTP has no memory — cookies add it

Every request stands alone: the server doesn't inherently remember your previous one. Websites fake memory with **cookies**: the server sends `Set-Cookie: sessionid=…`, and the client sends `Cookie: sessionid=…` with every later request. That's how Instagram knows you're logged in. When a downloader asks for "your cookies", it's asking for exactly this — which is why a cookies file must be guarded like a password.

## Try it

1. Take three Instagram links from your phone (share → copy link). Paste them in your notes and split each into scheme, host, path, query. Which query parameters are tracking junk?
2. Run `curl -i https://api.github.com/repos/yt-dlp/yt-dlp` and identify the status line, three headers you recognise, and where the body starts. Find the `x-ratelimit-remaining` header — what do you think it means?
3. Run `curl -i https://api.github.com/repos/this-user-does-not-exist-xyz/nope` and note the status code and the body's error message.
4. Run `curl -I http://github.com` (capital `-I` asks only for headers). Find the redirect status and the `Location` header. Then run `curl -IL http://github.com` and watch curl follow it.
5. In your notes, write the raw text of a `POST` request that sends `{"hello":"world"}` to `https://example.com/api/notes`, with all four parts.

## Check yourself

**Q:** Your bot gets `429 Too Many Requests` from an API. What should it do?

**A:** Wait, then retry. If the response includes `Retry-After` (or, for Telegram, `parameters.retry_after` in the JSON body), wait at least that long. Sending more requests immediately makes the limit worse.

**Q:** Why is retrying a `400 Bad Request` pointless?

**A:** A 4xx code means the request itself is wrong — bad parameters, invalid JSON, text too long. Sending the identical request again will fail identically. Read the error body and fix the request.

**Q:** What's the difference between a request header and the request body?

**A:** Headers are metadata *about* the request — its format, credentials, client name, size. The body is the actual payload, like the JSON describing the message to send. Headers end at the first blank line; the body follows.

**Q:** Why must user text be percent-encoded when put into a URL query string?

**A:** Characters like `&`, `=`, `#`, spaces and non-ASCII letters have special meanings in URLs or aren't allowed. Without encoding, `a&b` would be read as two parameters and `#` would cut off the rest of the URL. Encoding turns them into safe `%XX` sequences.

## Go deeper

- [MDN: An overview of HTTP](https://developer.mozilla.org/en-US/docs/Web/HTTP/Guides/Overview) — the classic introduction.
- [MDN: HTTP response status codes](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Status) — every code with explanations.
- [MDN: Using HTTP cookies](https://developer.mozilla.org/en-US/docs/Web/HTTP/Guides/Cookies) — how sessions work.
