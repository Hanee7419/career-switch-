---
id: 04-04
title: "Replying well: formatting, editing, progress and reactions"
minutes: 40
summary: Send messages that look good and never break — HTML vs MarkdownV2 and escaping, link previews, replying to a message, the 4096-character limit, a live progress message you edit as the job advances, typing indicators and emoji reactions.
keywords: sendmessage parse_mode html markdownv2 escaping link_preview_options reply_parameters 4096 split editmessagetext message is not modified sendchataction typing setmessagereaction progress status message deletemessage
---

A good bot feels alive: it acknowledges instantly, shows progress during a two-minute job, and ends with a tidy summary with links. A bad bot goes silent, then dumps a wall of text — or crashes because a creator's caption contained an underscore. This lesson covers everything about sending messages well.

## sendMessage, beyond chat_id and text

```json
{
  "chat_id": 987654321,
  "text": "<b>Saved</b> · 3 ideas → <a href=\"https://www.instagram.com/p/DAbc123XyZ/\">source</a>",
  "parse_mode": "HTML",
  "link_preview_options": { "is_disabled": true },
  "reply_parameters": { "message_id": 58 },
  "disable_notification": false
}
```

| Parameter | What it's for |
|---|---|
| `parse_mode` | Turn on formatting: `"HTML"` or `"MarkdownV2"` |
| `link_preview_options` | `{"is_disabled": true}` stops Telegram from adding a big preview card for links |
| `reply_parameters` | Reply to a specific message (shows the quoted original) — useful when several jobs run |
| `disable_notification` | Send silently — good for intermediate updates |
| `reply_markup` | Buttons (next lesson) |

## Formatting: choose HTML

Telegram supports two formatting syntaxes. **Use HTML**, because its escaping rules are simple.

### HTML mode

Supported tags: `<b>`, `<i>`, `<u>`, `<s>`, `<code>`, `<pre>`, `<a href="…">`, `<blockquote>`, `<tg-spoiler>`, and a few more. Only **three characters** must be escaped in your text: `&` → `&amp;`, `<` → `&lt;`, `>` → `&gt;`.

```java
static String html(String s) {
    return s.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;");
}

String text = "<b>Saved:</b> " + html(note.title()) + "\n"
            + "<i>" + html(note.summary()) + "</i>";
```

Escape **every** piece of outside text — titles, summaries and captions come from the LLM or from creators and can contain `<` or `&`. Escape `&` first, or you'd double-escape the others.

### MarkdownV2 mode — why not

MarkdownV2 requires escaping **18** characters wherever they appear in text: `_ * [ ] ( ) ~ ` > # + - = | { } . !`. A single unescaped `.` or `-` in a title (and titles are full of them) makes Telegram reject the whole message:

```json
{"ok":false,"error_code":400,"description":"Bad Request: can't parse entities: Character '.' is reserved and must be escaped with the preceding '\\'"}
```

It's doable, but HTML is far less error-prone for text you don't control.

> [!mistake] Formatting errors fail the whole message
> If the markup is invalid, nothing is sent at all — the user sees no reply. Make your `sendMessage` wrapper fall back: on a "can't parse entities" error, resend the same text **without** `parse_mode`. A plain reply beats silence.

## The 4096-character limit

A message can hold at most **4096 characters** (after formatting is parsed). A summary of a 20-slide carousel can exceed that. Split long text at paragraph boundaries:

```java
static List<String> chunks(String text, int max) {
    List<String> out = new ArrayList<>();
    StringBuilder cur = new StringBuilder();
    for (String para : text.split("\n\n")) {
        if (cur.length() + para.length() + 2 > max && cur.length() > 0) {
            out.add(cur.toString());
            cur.setLength(0);
        }
        if (para.length() > max) {                         // one giant paragraph: hard split on spaces
            for (String w : para.split(" ")) {
                if (cur.length() + w.length() + 1 > max) { out.add(cur.toString()); cur.setLength(0); }
                cur.append(w).append(' ');
            }
        } else {
            cur.append(para).append("\n\n");
        }
    }
    if (!cur.isEmpty()) out.add(cur.toString().strip());
    return out;
}
```

Better still: **don't send long text at all**. The note is in Obsidian; the Telegram reply should be a short receipt — title, two-line summary, which notes were touched. Use `max = 3500` to leave room for HTML tags.

## A live progress message

Instead of five separate messages, send **one** and **edit** it as the job moves through stages:

```text
⏳ Queued · DAbc123XyZ
⬇️ Downloading 8 slides…
🔍 Reading slides (3/8)…
🧠 Making notes…
✅ Saved "Spring @Transactional pitfalls" · 4 ideas → 2 concept notes
```

```java
Message status = telegram.sendMessage(chatId, "⏳ Queued · " + shortcode);
// … later, from the worker:
telegram.editMessageText(chatId, status.messageId(), "⬇️ Downloading…");
```

Store the status message's `message_id` in the job row, so the worker (and a restarted bot) can keep editing the same message.

Two gotchas:

- Editing a message to **exactly the same text** fails with `400 Bad Request: message is not modified`. It's harmless — catch and ignore that specific error.
- Don't edit on every tiny step (e.g. every OCR'd slide in a tight loop). Edits count against rate limits; update at most every couple of seconds.

## Typing indicator

`sendChatAction` shows "typing…" under the bot's name for about **5 seconds** or until the bot sends a message:

```json
{ "chat_id": 987654321, "action": "typing" }
```

It's nice for short waits. For multi-minute jobs, the editable progress message is better: it shows *what* is happening, not just that something is.

## Reactions: tiny, satisfying feedback

Bots can react to messages with an emoji (`setMessageReaction`). React 👀 the moment a link arrives and 👍 when it's filed — you get feedback without any extra messages in the chat:

```json
{ "chat_id": 987654321, "message_id": 58, "reaction": [ { "type": "emoji", "emoji": "👍" } ] }
```

Bots can only use the standard reaction emoji Telegram allows (👍, 👀, 🔥, 🎉 and others in the default set). If one is rejected, pick another from the Bot API docs' list.

## A small TelegramSender wrapper

Gather all the rules in one class so the rest of the code just says "send this":

```java
@Component
public class TelegramSender {
    private final TelegramClient api;

    public TelegramSender(TelegramClient api) { this.api = api; }

    public Message send(long chatId, String html) {
        try {
            return api.sendMessage(chatId, html, "HTML");
        } catch (PermanentFailureException e) {
            if (e.getMessage().contains("can't parse entities")) {
                return api.sendMessage(chatId, stripTags(html), null);   // fallback: plain text
            }
            throw e;
        }
    }

    public void edit(long chatId, long messageId, String html) {
        try {
            api.editMessageText(chatId, messageId, html, "HTML");
        } catch (PermanentFailureException e) {
            if (!e.getMessage().contains("message is not modified")) throw e;
        }
    }

    static String stripTags(String html) {
        return html.replaceAll("<[^>]+>", "").replace("&lt;", "<").replace("&gt;", ">").replace("&amp;", "&");
    }
}
```

## Try it

1. With curl, send yourself a message in HTML mode with bold, italic, a link and a `<code>` span. Then send one containing an unescaped `<` and read the error.
2. Send the same text with `parse_mode: "MarkdownV2"` containing a `.` and a `-`, read the error, and fix it by escaping.
3. Send a message, then edit it three times with `editMessageText` to simulate progress. Then edit it with identical text and observe "message is not modified".
4. React to one of your own messages with 👀, then change it to 👍.
5. Implement `TelegramSender` with the parse-error fallback and the `chunks` splitter, and write a test that splits a 10,000-character text into pieces each ≤ 3500 characters.

## Check yourself

**Q:** Why is HTML mode safer than MarkdownV2 for bot replies?

**A:** HTML mode only needs `&`, `<` and `>` escaped in your text. MarkdownV2 reserves 18 characters that are common in normal text (like `.` and `-`), and a single unescaped one makes Telegram reject the whole message.

**Q:** In which order should you escape `&`, `<` and `>`, and why?

**A:** Escape `&` first. Otherwise, the `&` inside the `&lt;` and `&gt;` you just produced would be escaped again into `&amp;lt;`.

**Q:** Why edit one status message rather than sending a new message per stage?

**A:** It keeps the chat clean (one message per job), shows the current stage at a glance, and uses fewer notifications. Storing its `message_id` lets the worker — even after a restart — keep updating the same message.

**Q:** What does `400 Bad Request: message is not modified` mean, and how should you handle it?

**A:** You tried to edit a message to exactly its current content (and markup). It's harmless; catch that specific error and ignore it.

## Go deeper

- [Telegram Bot API: Formatting options](https://core.telegram.org/bots/api#formatting-options) — HTML and MarkdownV2 rules.
- [Telegram Bot API: editMessageText](https://core.telegram.org/bots/api#editmessagetext) — editing messages.
- [Telegram Bot API: setMessageReaction](https://core.telegram.org/bots/api#setmessagereaction) — reactions and allowed emoji.
