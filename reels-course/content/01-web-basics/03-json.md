---
id: 01-03
title: "JSON in detail: reading and shaping the data APIs send"
minutes: 30
summary: The six JSON types, nesting, how to read a real Telegram update like a tree, jq for exploring responses, and the pitfalls that break parsers.
keywords: json object array string number boolean null nesting jq path snake_case unix timestamp large numbers escaping unicode
---

Almost every API in this project — Telegram, Gemini, Groq, Dropbox, even the metadata files your downloaders write — speaks **JSON** (JavaScript Object Notation). It's plain text that describes structured data. You will read more JSON than Java while building this bot, so it's worth getting fluent.

## The six types

JSON has only six kinds of value:

| Type | Example | Notes |
|---|---|---|
| **object** | `{"name": "Hanisha", "lang": "te"}` | Unordered `key: value` pairs. Keys are always strings in double quotes. |
| **array** | `[1, 2, 3]` or `["a", {"b": 1}]` | Ordered list. Items can be any type, even mixed. |
| **string** | `"hello"` | Always **double** quotes. Single quotes are invalid JSON. |
| **number** | `42`, `-7`, `3.14`, `1e6` | No distinction between int and float. No `NaN`, no leading zeros. |
| **boolean** | `true`, `false` | Lowercase. |
| **null** | `null` | "No value". |

That's it. No dates, no comments, no trailing commas. A JSON document is one value — usually an object.

## Nesting: JSON is a tree

Objects and arrays can contain each other to any depth. Here's a simplified version of what Telegram sends when you message your bot:

```json
{
  "ok": true,
  "result": [
    {
      "update_id": 803415225,
      "message": {
        "message_id": 17,
        "from": { "id": 987654321, "is_bot": false, "first_name": "Hanisha" },
        "chat": { "id": 987654321, "type": "private" },
        "date": 1765356000,
        "text": "https://www.instagram.com/p/DAbc123XyZ/?igsh=MWx0",
        "entities": [ { "type": "url", "offset": 0, "length": 49 } ]
      }
    }
  ]
}
```

Read it top-down like a folder tree:

- The root is an **object** with two keys: `ok` (boolean) and `result` (array).
- `result` is an **array** of updates — here just one.
- Each update is an **object** with an `update_id` and a `message` object.
- `message` contains nested objects (`from`, `chat`) and an array (`entities`).

To point at a value, you write a **path**: `result[0].message.text` is the link; `result[0].message.from.id` is your user ID. Thinking in paths is exactly how you'll map JSON to Java classes in Module 2.

## Exploring JSON with jq

`jq` is a command-line tool for slicing JSON. It's the fastest way to understand an unfamiliar API response.

```bash
# Pretty-print (adds indentation and colour)
curl -s https://api.github.com/repos/yt-dlp/yt-dlp | jq .

# Pick fields by path
curl -s https://api.github.com/repos/yt-dlp/yt-dlp | jq '.full_name, .stargazers_count, .pushed_at'

# List the keys of an object
curl -s https://api.github.com/repos/yt-dlp/yt-dlp | jq 'keys'

# Work through an array: names of the 5 latest releases
curl -s 'https://api.github.com/repos/yt-dlp/yt-dlp/releases?per_page=5' | jq '.[].tag_name'
```

If you saved the Telegram example above as `update.json`:

```bash
jq '.result[0].message.text' update.json        # the link
jq '.result[] | .update_id' update.json          # every update id
jq '.result[0].message.entities[] | select(.type == "url")' update.json   # only url entities
```

## Conventions you'll see

### snake_case keys

Telegram, Instagram's metadata and most LLM APIs use `snake_case` (`update_id`, `message_id`). Java uses `camelCase` (`updateId`). Your JSON library will translate between them — either per field with an annotation, or globally with a naming strategy. Module 2 shows both.

### Timestamps as numbers

JSON has no date type, so APIs choose a convention. Telegram uses **Unix time in seconds**: `"date": 1765356000` means 1,765,356,000 seconds since 1 January 1970 UTC. In Java: `Instant.ofEpochSecond(1765356000)`. Other APIs use ISO-8601 strings like `"2026-12-10T05:20:00Z"`. Always check which — mixing seconds and milliseconds puts your notes in 1970 or the year 57,000.

### Big numbers

JSON numbers have no size limit, but your language does. Telegram user and chat IDs can need up to 52 bits — bigger than Java's `int` (31 bits). **Always use `long` for Telegram IDs.** Also note that group chat IDs are **negative** (like `-1001234567890`); private chats use your positive user ID.

### Missing vs null

These are different:

```json
{"caption": null}     // the field exists, deliberately empty
{}                    // the field is absent entirely
```

Telegram usually **omits** optional fields instead of sending `null`. A text message has `text` but no `caption`; a photo has `caption` but no `text`. Your Java code must treat "not there" as normal, not as an error.

### Unknown fields

APIs add new fields over time. If your parser is strict and fails on any field it doesn't know, a harmless API update breaks your bot overnight. Configure your parser to **ignore unknown fields** — you'll see how in Module 2.

## Escaping inside strings

Inside a JSON string, some characters need a backslash:

| You want | You write |
|---|---|
| a double quote | `\"` |
| a backslash | `\\` |
| a new line | `\n` |
| a tab | `\t` |
| any Unicode character | `अ` (that's अ) — or just the character itself in UTF-8 |

This is why you must **never build JSON by gluing strings together** in Java: a caption containing a `"` or a new line produces invalid JSON. Always let a JSON library serialise your objects.

> [!mistake] The string-concatenation trap
> `"{\"text\": \"" + caption + "\"}"` works in testing and breaks the first time a creator writes `5 "must-know" tips`. Use a library (Jackson) to build JSON from Java objects — it escapes everything correctly.

## Variants you'll meet

- **JSON Lines** (`.jsonl`) — one JSON object per line. Some tools stream results this way; read it line by line.
- **Pretty vs minified** — the same data with or without whitespace. APIs send minified; `jq .` makes it readable.
- **JSON Schema** — a JSON document that *describes the shape* other JSON must have. It becomes very important in Module 7, where you'll hand a schema to an LLM so it returns exactly the fields your code expects.

## Try it

1. Save the Telegram example from this lesson as `update.json` and run the three `jq` commands on it. Then write a `jq` command that prints only `first_name`.
2. Break the file on purpose: change a double quote to a single quote, add a trailing comma, remove a closing brace. Run `jq . update.json` each time and read the error. (Learning error messages now saves hours later.)
3. Run `date -d @1765356000` (Linux) to turn the Telegram timestamp into a human date. What happens if you treat it as milliseconds instead?
4. Write, by hand in your notes, the JSON you'd want the LLM to return for the "golden example" post you chose in lesson 00-01: a title, a summary, an array of key points, and an array of topics.
5. Fetch `https://api.github.com/repos/yt-dlp/yt-dlp/releases?per_page=3` and use `jq` to print each release's `tag_name` and `published_at`.

## Check yourself

**Q:** Why should Telegram user and chat IDs be stored as `long` in Java, not `int`?

**A:** They can be larger than an `int` can hold (Telegram says they may need up to 52 bits), and group chat IDs are negative large numbers. An `int` would overflow and silently corrupt the ID.

**Q:** What's the difference between a field being `null` and a field being missing?

**A:** `null` means the field is present with an explicitly empty value; missing means the key isn't in the object at all. Telegram typically omits optional fields, so your code must handle absence as a normal case.

**Q:** Why is building JSON by concatenating strings dangerous?

**A:** Any value containing quotes, backslashes or new lines produces invalid JSON (or worse, changes the structure). A JSON library escapes values correctly every time.

**Q:** Telegram sends `"date": 1765356000`. How do you turn that into a Java time object?

**A:** It's Unix time in seconds, so `Instant.ofEpochSecond(1765356000)`. Using milliseconds-based methods like `Instant.ofEpochMilli` would give a date in January 1970.

## Go deeper

- [json.org](https://www.json.org/json-en.html) — the entire JSON grammar on one page.
- [jq manual](https://jqlang.org/manual/) — filters, `select`, `map` and more.
- [JSON Schema: getting started](https://json-schema.org/learn/getting-started-step-by-step) — you'll need this in Module 7.
