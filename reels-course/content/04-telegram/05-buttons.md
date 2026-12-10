---
id: 04-05
title: "Buttons and choices: inline keyboards and callback queries"
minutes: 35
summary: Add buttons under messages, receive presses as callback queries, design compact callback data, always answer the callback, update or remove buttons, and use them for Retry, Undo and "file it where?".
keywords: inline keyboard inlinekeyboardmarkup inlinekeyboardbutton callback_data 64 bytes callback_query answercallbackquery editmessagereplymarkup reply keyboard setmycommands retry undo
---

Buttons turn your bot from "send link, get reply" into something you can steer: **Retry** a failed job, **Undo** a note you don't want, choose **which folder** a post belongs in. Telegram calls these **inline keyboards**: buttons attached to a specific message.

## Adding buttons to a message

Buttons go in `reply_markup` as rows of buttons:

```json
{
  "chat_id": 987654321,
  "text": "❌ Couldn't download DAbc123XyZ — Instagram asked for login.",
  "reply_markup": {
    "inline_keyboard": [
      [ { "text": "🔁 Retry", "callback_data": "retry:42" },
        { "text": "🗑 Give up", "callback_data": "drop:42" } ]
    ]
  }
}
```

- `inline_keyboard` is an **array of rows**; each row is an array of buttons.
- A button with **`callback_data`** sends that string back to your bot when pressed.
- A button with **`url`** instead just opens a link (handy: "Open in Instagram").

In Java:

```java
public record InlineButton(String text, @JsonProperty("callback_data") String callbackData, String url) {
    public static InlineButton action(String text, String data) { return new InlineButton(text, data, null); }
    public static InlineButton link(String text, String url)    { return new InlineButton(text, null, url); }
}
public record InlineKeyboard(@JsonProperty("inline_keyboard") List<List<InlineButton>> rows) { }
```

With Jackson configured to skip nulls (`@JsonInclude(JsonInclude.Include.NON_NULL)` on the record), a button sends only the fields it uses.

## Designing callback data

`callback_data` is limited to **64 bytes**. Don't put the whole job in it — put a **verb and an ID**:

| Data | Meaning |
|---|---|
| `retry:42` | Retry job 42 |
| `drop:42` | Mark job 42 as abandoned |
| `undo:42` | Delete the notes created by job 42 |
| `folder:42:spring` | File job 42's note under "spring" |

Look up everything else in the database using the ID. This keeps data small and means a button pressed tomorrow still acts on current state.

> [!warning] Callback data is user input
> Anyone who can press buttons can send *any* callback data (clients can be modified). Always re-check that the presser is allowed (your user ID), that the job exists, and that the action makes sense in its current state — never trust the string blindly.

## Receiving a press: callback_query

A press arrives as an update with `callback_query` instead of `message`:

```json
{
  "update_id": 803415240,
  "callback_query": {
    "id": "4382bfdwdsb323b2d9",
    "from": { "id": 987654321, "first_name": "Hanisha" },
    "message": { "message_id": 77, "chat": { "id": 987654321, "type": "private" }, "text": "❌ Couldn't download…" },
    "data": "retry:42"
  }
}
```

```java
@JsonIgnoreProperties(ignoreUnknown = true)
public record CallbackQuery(String id, User from, Message message, String data) { }
```

## Always answer the callback

When a button is pressed, the user's app shows a little loading spinner on it **until your bot calls `answerCallbackQuery`**. Forget it and the button looks stuck. Answer quickly — even before doing the work — optionally with a short toast:

```json
{ "callback_query_id": "4382bfdwdsb323b2d9", "text": "Retrying…" }
```

Add `"show_alert": true` to show a dialog the user must dismiss, for important messages.

## Updating the message after a press

After acting, change the message so it reflects the new state — and **remove the buttons** so they can't be pressed twice:

```java
public void handle(CallbackQuery cq) {
    if (cq.from().id() != allowedUserId) { api.answerCallback(cq.id(), "Not allowed"); return; }

    String[] parts = cq.data().split(":");
    long jobId = Long.parseLong(parts[1]);
    switch (parts[0]) {
        case "retry" -> {
            api.answerCallback(cq.id(), "Retrying…");
            jobs.requeue(jobId);
            api.editMessageText(cq.message().chat().id(), cq.message().messageId(), "🔁 Retrying job " + jobId + "…", null);
        }
        case "drop" -> {
            api.answerCallback(cq.id(), "OK, dropped");
            jobs.markAbandoned(jobId);
            api.editMessageReplyMarkup(cq.message().chat().id(), cq.message().messageId(), null);   // remove buttons
        }
        default -> api.answerCallback(cq.id(), "Unknown action");
    }
}
```

`editMessageText` without `reply_markup` also removes the keyboard. `editMessageReplyMarkup` changes only the buttons.

## Where buttons help this bot

| Situation | Buttons |
|---|---|
| Download failed (cookies expired, rate limit) | 🔁 Retry · 🗑 Give up |
| Note created | 📂 Open source · ↩️ Undo |
| LLM unsure which topic | One button per suggested topic + ✏️ "New topic" |
| Duplicate link | 🔄 Re-process anyway |

Start with **Retry** and **Undo**. Undo is especially valuable while you're tuning prompts: a bad note is one tap away from gone.

## Two other kinds of keyboard

- **Reply keyboards** (`ReplyKeyboardMarkup`) replace the phone's keyboard with big buttons that send text. Good for menus; less useful here.
- **The command menu** — the list you set with BotFather (lesson 04-01) or `setMyCommands` — appears next to the text box.

## Try it

1. With curl, send yourself a message with two callback buttons and one URL button. Press each and fetch the `callback_query` updates.
2. Press a button and *don't* answer it — watch the spinner. Then answer it with a toast, and with `show_alert: true`.
3. Implement the `CallbackQuery` record and a handler for `retry:<id>` and `drop:<id>` that edits the message and removes buttons.
4. Write a test that the handler refuses a callback from a different user ID.
5. Design (in your notes) the callback data format for "Undo" and for "file under topic X", keeping both under 64 bytes. What happens if a topic name is long?

## Check yourself

**Q:** Why should `callback_data` contain an action and an ID rather than the full details?

**A:** It's limited to 64 bytes, and state can change after the button was sent. A short action + ID lets the bot look up the current state in its database when the button is pressed.

**Q:** What happens if you never call `answerCallbackQuery`?

**A:** The user's app keeps showing a loading indicator on the button, so the bot seems broken, even if the action ran.

**Q:** Why must the callback handler re-check the user ID and the job's state?

**A:** Callback data comes from the client and can be forged or replayed (e.g. pressing an old button). The bot must verify the presser is allowed and that the action still makes sense for the job's current state.

**Q:** How do you stop a button from being pressed twice?

**A:** After handling the press, edit the message to remove the inline keyboard (via `editMessageReplyMarkup` with no markup, or `editMessageText` without `reply_markup`), and make the action itself idempotent.

## Go deeper

- [Telegram Bot API: InlineKeyboardMarkup](https://core.telegram.org/bots/api#inlinekeyboardmarkup) — button types and fields.
- [Telegram Bot API: answerCallbackQuery](https://core.telegram.org/bots/api#answercallbackquery) — toasts and alerts.
- [Telegram: Bot features — keyboards](https://core.telegram.org/bots/features#keyboards) — reply vs inline keyboards with pictures.
