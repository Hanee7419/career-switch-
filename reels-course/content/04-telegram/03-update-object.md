---
id: 04-03
title: The Update object in depth
minutes: 40
summary: What arrives when you share an Instagram link — Update, Message, User, Chat and MessageEntity — how to model them as Java records, find the link reliably using entities, and recognise commands.
keywords: update message user chat messageentity entities url text_link bot_command caption caption_entities forward_origin reply_to_message photo java records jackson extract url utf-16 offset commands start help
---

When you share a post from Instagram to your bot, what exactly does your program receive? This lesson dissects the JSON, models it in Java, and builds the function that pulls the Instagram link out reliably — the very first step of your pipeline.

## What a shared Instagram link looks like

From Instagram: **Share → Telegram → your bot's chat → Send**. Telegram delivers an update like this (trimmed):

```json
{
  "update_id": 803415230,
  "message": {
    "message_id": 58,
    "from": { "id": 987654321, "is_bot": false, "first_name": "Hanisha", "language_code": "en" },
    "chat": { "id": 987654321, "first_name": "Hanisha", "type": "private" },
    "date": 1765357200,
    "text": "https://www.instagram.com/reel/DCxYz12AbCd/?igsh=MXZyb2h6",
    "entities": [ { "offset": 0, "length": 57, "type": "url" } ],
    "link_preview_options": { "url": "https://www.instagram.com/reel/DCxYz12AbCd/?igsh=MXZyb2h6" }
  }
}
```

Sometimes there's extra text — if you type a note before sending, or share from a browser:

```json
"text": "save this one!! https://www.instagram.com/p/DAbc123XyZ/",
"entities": [ { "offset": 16, "length": 39, "type": "url" } ]
```

That `entities` array is the key to finding links reliably.

## The objects

### Update

The envelope. It has an `update_id` and **exactly one** of many optional fields, depending on what happened:

| Field | When |
|---|---|
| `message` | Someone sent a new message — your main case |
| `edited_message` | A message was edited |
| `callback_query` | Someone pressed one of your inline buttons (lesson 04-05) |
| `my_chat_member` | Someone blocked/unblocked the bot |
| …many more | Channels, inline mode, payments, reactions… |

With `allowed_updates: ["message","callback_query"]`, you'll only see the first and third.

### Message

The fields you'll use:

| Field | Type | Notes |
|---|---|---|
| `message_id` | Integer | Unique *within the chat* — needed to reply to or edit messages |
| `from` | User | Who sent it (check against your allow-list) |
| `chat` | Chat | Where to reply |
| `date` | Integer | Unix time, seconds |
| `text` | String | Present for text messages |
| `entities` | Array of MessageEntity | Links, mentions, commands, formatting inside `text` |
| `caption` / `caption_entities` | | Text attached to a photo/video/document instead of `text` |
| `photo` | Array of PhotoSize | If you send an image (several sizes; the last is largest) |
| `document` | Document | If you send a file |
| `forward_origin` | | Present if the message was forwarded |
| `reply_to_message` | Message | If it's a reply to another message |

### MessageEntity

Marks a special span inside the text:

| `type` | Means | Extra field |
|---|---|---|
| `url` | A link written out in the text | — |
| `text_link` | Clickable text pointing to a URL ("click here") | `url` |
| `bot_command` | `/start`, `/status`… | — |
| `mention`, `hashtag`, `bold`, … | other markup | — |

`offset` and `length` are measured in **UTF-16 code units** — the same units as Java's `String.length()` (lesson 02-04). So in Java you can cut the URL out directly:

```java
String url = text.substring(entity.offset(), entity.offset() + entity.length());
```

In Python or JavaScript-with-emoji you'd have to convert first; in Java it just works.

## Modelling it in Java

Model only what you use, ignore the rest:

```java
@JsonIgnoreProperties(ignoreUnknown = true)
public record Update(@JsonProperty("update_id") long updateId,
                     Message message,
                     @JsonProperty("callback_query") CallbackQuery callbackQuery) { }

@JsonIgnoreProperties(ignoreUnknown = true)
public record Message(@JsonProperty("message_id") long messageId,
                      User from,
                      Chat chat,
                      long date,
                      String text,
                      List<MessageEntity> entities,
                      String caption,
                      @JsonProperty("caption_entities") List<MessageEntity> captionEntities) {

    /** Text or caption, never null. */
    public String content() {
        return text != null ? text : caption != null ? caption : "";
    }

    /** Entities for whichever of text/caption is present, never null. */
    public List<MessageEntity> contentEntities() {
        List<MessageEntity> e = text != null ? entities : captionEntities;
        return e == null ? List.of() : e;
    }
}

@JsonIgnoreProperties(ignoreUnknown = true)
public record User(long id, @JsonProperty("is_bot") boolean isBot,
                   @JsonProperty("first_name") String firstName, String username) { }

@JsonIgnoreProperties(ignoreUnknown = true)
public record Chat(long id, String type) { }

@JsonIgnoreProperties(ignoreUnknown = true)
public record MessageEntity(String type, int offset, int length, String url) { }
```

`content()` and `contentEntities()` normalise the text-vs-caption split **at the boundary** (lesson 02-02), so the rest of your code never cares which one was used.

## Finding the Instagram link

Prefer entities — Telegram has already done the hard work of finding URLs, including ones hidden behind `text_link`. Fall back to a regex only if there are no entities:

```java
public List<String> extractUrls(Message m) {
    String text = m.content();
    List<String> urls = new ArrayList<>();
    for (MessageEntity e : m.contentEntities()) {
        switch (e.type()) {
            case "url"       -> urls.add(text.substring(e.offset(), e.offset() + e.length()));
            case "text_link" -> urls.add(e.url());
            default          -> { }
        }
    }
    if (urls.isEmpty()) {                                   // fallback
        Matcher mt = Pattern.compile("https?://\\S+").matcher(text);
        while (mt.find()) urls.add(mt.group());
    }
    return urls;
}
```

Then filter to Instagram links and parse each into an `InstagramPost` with the `ShortcodeParser` from lesson 02-01. A message with **several** links (you pasted three at once) becomes several jobs.

## Commands

Commands are messages starting with `/` and marked with a `bot_command` entity at offset 0:

```java
Optional<String> command(Message m) {
    return m.contentEntities().stream()
            .filter(e -> e.type().equals("bot_command") && e.offset() == 0)
            .map(e -> m.content().substring(1, e.length()))        // "/status@my_bot" → "status@my_bot"
            .map(c -> c.contains("@") ? c.substring(0, c.indexOf('@')) : c)
            .findFirst();
}
```

Your bot will understand a few:

| Command | Reply |
|---|---|
| `/start` | What the bot does, in two lines |
| `/help` | How to share posts; what's supported |
| `/status` | Jobs queued/running, last 5 results |

## The update handler: decide fast

Put it together into the handler the poller calls (lesson 03-06). It must be quick — no downloading here:

```java
public void handle(Update u) {
    if (u.callbackQuery() != null) { buttons.handle(u.callbackQuery()); return; }
    Message m = u.message();
    if (m == null || m.from() == null) return;                     // not something we handle
    if (m.from().id() != props.telegram().allowedUserId()) {        // Module 11 expands this
        return;                                                     // silently ignore strangers
    }
    Optional<String> cmd = command(m);
    if (cmd.isPresent()) { commands.run(cmd.get(), m); return; }

    List<InstagramPost> posts = extractUrls(m).stream()
            .map(parser::parse).flatMap(Optional::stream).toList();
    if (posts.isEmpty()) {
        telegram.sendMessage(m.chat().id(), "Send me an Instagram post or reel link 🙂");
        return;
    }
    for (InstagramPost p : posts) {
        boolean isNew = jobs.enqueue(m.chat().id(), p.canonicalUrl(), p.shortcode());
        telegram.sendMessage(m.chat().id(), isNew ? "Got it ⏳ " + p.shortcode() : "Already saved that one 👍");
    }
}
```

## Try it

1. Share three things from Instagram to your bot: a carousel post, a reel, and a post with text typed before the link. Fetch them with `getUpdates` and save the JSON to files (`update-carousel.json`, etc.). These become **test fixtures** for Module 11.
2. Send a message containing a `text_link` (in Telegram desktop, select text → Format → Add link) and inspect its entity.
3. Write the records above, then a test that parses your saved JSON files with Jackson and checks `extractUrls` finds the right link in each.
4. Send a message with an emoji *before* the link (`🔥 https://…`) and confirm Java's `substring` with the entity offset still extracts the exact URL.
5. Implement `command()` and handle `/start` with a friendly reply.

## Check yourself

**Q:** Why prefer `entities` over a regex to find links?

**A:** Telegram already located every URL precisely, including `text_link` entities where the URL isn't even visible in the text. A regex can miss those or include trailing punctuation; entities don't.

**Q:** Why do entity offsets "just work" with Java's `substring`?

**A:** Telegram measures offsets and lengths in UTF-16 code units, and Java strings are UTF-16, so `String.substring` uses exactly the same units — even with emoji before the link.

**Q:** Why add `content()` and `contentEntities()` methods to the `Message` record?

**A:** A message carries either `text`+`entities` or `caption`+`caption_entities`, and fields may be absent. Normalising once at the boundary means the rest of the code always gets non-null text and a list, without repeating checks.

**Q:** Why must the update handler avoid downloading or processing the post itself?

**A:** It runs on the polling thread. Slow work there blocks receiving new messages. The handler should only validate, enqueue a job and reply; the worker does the heavy lifting.

## Go deeper

- [Telegram Bot API: Update](https://core.telegram.org/bots/api#update) — every update type.
- [Telegram Bot API: Message](https://core.telegram.org/bots/api#message) — every message field.
- [Telegram Bot API: MessageEntity](https://core.telegram.org/bots/api#messageentity) — entity types and the UTF-16 note.
