---
id: 04-07
title: Telegram limits, files and the errors you'll meet
minutes: 30
summary: A field guide — size and rate limits, downloading files you send the bot (getFile and the 20 MB cap), sending files back, and a table of real error messages with what each means and what to do.
keywords: telegram limits 4096 1024 caption callback 64 bytes rate limit 429 retry_after getfile file_path 20mb download 50mb upload file_id senddocument errors chat not found bot was blocked 401 409 can't parse entities
---

This lesson is a reference you'll come back to. It collects the numbers and error messages that matter once your bot runs every day.

## The limits that matter

| Limit | Value | Where it bites |
|---|---|---|
| Message text | 4096 characters | Long summaries → split or shorten (lesson 04-04) |
| Media caption | 1024 characters | If you send a photo/document with a caption |
| `callback_data` | 64 bytes | Button actions (lesson 04-05) |
| Messages to one chat | ~1 per second | Rapid progress edits; batch updates |
| Messages overall | ~30 per second | Not a concern for a personal bot |
| Bot downloads a file (`getFile`) | **20 MB** | Files you send to the bot |
| Bot uploads a file | 50 MB | Sending exports back to you |
| Unconfirmed updates kept | ~24 hours | Bot offline for a day loses messages |

Telegram doesn't publish exact rate limits as guarantees — treat these as guidelines and always handle `429`.

## Handling 429 properly

```json
{"ok":false,"error_code":429,"description":"Too Many Requests: retry after 7","parameters":{"retry_after":7}}
```

The `parameters.retry_after` field gives the wait in seconds. Respect it exactly — retrying sooner just extends the block.

```java
@JsonIgnoreProperties(ignoreUnknown = true)
public record TgResponse<T>(boolean ok, T result, String description,
                            @JsonProperty("error_code") Integer errorCode,
                            ResponseParameters parameters) { }

@JsonIgnoreProperties(ignoreUnknown = true)
public record ResponseParameters(@JsonProperty("retry_after") Integer retryAfter) { }
```

Then map it to a `TemporaryFailureException` with `Duration.ofSeconds(retryAfter)`.

## Files you send to the bot

Sometimes you'll want to send the bot a **screenshot** of a slide, or a PDF a creator emailed you, instead of an Instagram link. The bot can download files you send it:

1. The message contains a `photo` (array of sizes — take the **last**, the largest) or a `document`, each with a `file_id`.
2. Call `getFile` with the `file_id`:

```bash
curl -s "https://api.telegram.org/bot${TG_TOKEN}/getFile?file_id=AgACAgUAAxkBAAIB..." | jq .
```

```json
{"ok":true,"result":{"file_id":"AgACAgUAAxkBAAIB...","file_unique_id":"AQADy7oxG...","file_size":184213,"file_path":"photos/file_12.jpg"}}
```

3. Download from the **file URL** (note the different path prefix `/file/bot<token>/`):

```bash
curl -s -o slide.jpg "https://api.telegram.org/file/bot${TG_TOKEN}/photos/file_12.jpg"
```

The download link is valid for at least an hour. Files over **20 MB** can't be fetched this way (a self-hosted "local Bot API server" raises the limit, but that's a big extra service you don't need).

> [!tip] Photos are compressed
> Images sent as a "photo" are recompressed by Telegram, which can blur small text and hurt OCR. Sending the screenshot as a **file** (document) keeps the original quality.

This gives your bot a second input path: links *and* images. The rest of the pipeline (OCR → LLM → notes) is the same.

## Sending files back

`sendDocument` uploads a file to you — useful for "export this week's notes as a zip" or sending a generated Markdown file. It uses **multipart** form data (lesson 01-02): a `chat_id` field plus a `document` file part. If you send the same file again, reuse its `file_id` from the first response instead of uploading again.

## Errors you will actually see

| Error (from `description`) | What it means | What to do |
|---|---|---|
| `401 Unauthorized` | Token wrong or revoked | Check config; stop polling and alert loudly |
| `404 Not Found` | Usually a malformed URL (typo in `bot<token>` path or method name) | Check how you build the URL |
| `409 Conflict: terminated by other getUpdates request` | Two pollers running | Stop the duplicate instance |
| `409 Conflict: can't use getUpdates method while webhook is active` | A webhook is set | `deleteWebhook` |
| `400 Bad Request: chat not found` | Wrong chat ID, or the user never started the bot | Check the ID you're sending to |
| `403 Forbidden: bot was blocked by the user` | The user blocked the bot | Stop sending to them |
| `400 Bad Request: message text is empty` | Sent `""` | Guard against empty text |
| `400 Bad Request: message is too long` | Over 4096 chars | Split (lesson 04-04) |
| `400 Bad Request: can't parse entities: …` | Broken HTML/Markdown | Escape properly; fall back to plain text |
| `400 Bad Request: message is not modified` | Edit with identical content | Ignore |
| `400 Bad Request: message to edit not found` | The message was deleted | Send a new status message instead |
| `400 Bad Request: query is too old and response timeout expired or query ID is invalid` | Answered a callback too late | Answer callbacks first, then do work |
| `429 Too Many Requests: retry after N` | Rate limited | Wait N seconds |
| `5xx` / `502 Bad Gateway` | Telegram-side trouble | Retry with backoff |

Keep this table near your `TelegramClient` code; classifying these correctly is most of Telegram error handling.

## Telegram is reliable, but not perfect

Telegram occasionally has short outages. Your poller will see network errors or `5xx`s for a few minutes. With the retry-and-sleep loop from lesson 03-06, the bot recovers automatically when Telegram does — and because unconfirmed updates are kept, no messages are lost.

## Try it

1. Send your bot a screenshot **as a photo** and **as a file**. Fetch both with `getFile`, download them, and compare file sizes and sharpness.
2. Add `ResponseParameters` to your `TgResponse` record and write a unit test that a 429 JSON body becomes a `TemporaryFailureException` with the right `retryAfter`.
3. Trigger three of the errors from the table on purpose (empty text, chat not found with a made-up ID, message is not modified) and confirm your client classifies each correctly.
4. Add photo/document handling to your update handler design (in your notes): which fields to read, and how such a job differs from a link job.
5. Bookmark this lesson. Seriously — flag it for review so it appears in your Review tab.

## Check yourself

**Q:** Where does Telegram tell you how long to wait after a 429?

**A:** In the JSON body's `parameters.retry_after` field (also mirrored in the description text). Wait at least that many seconds before retrying.

**Q:** How does the bot download a photo you sent it?

**A:** Take the largest `PhotoSize`'s `file_id`, call `getFile` to get a `file_path`, then download `https://api.telegram.org/file/bot<token>/<file_path>` — for files up to 20 MB.

**Q:** Why might OCR work better on a screenshot sent as a file than as a photo?

**A:** Telegram recompresses photos, which can blur fine text. Documents are delivered as the original file, at full quality.

**Q:** You get `403 Forbidden: bot was blocked by the user`. Retry?

**A:** No. It's permanent until the user unblocks the bot. Stop sending to that chat (for your personal bot, it means you blocked it yourself).

## Go deeper

- [Telegram Bot API: getFile](https://core.telegram.org/bots/api#getfile) — downloading files.
- [Telegram Bots FAQ](https://core.telegram.org/bots/faq) — limits, broadcasting and common questions.
