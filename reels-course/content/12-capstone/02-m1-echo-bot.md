---
id: 12-02
title: "Milestone 1: an echo bot that only answers you"
minutes: 90
summary: Build the Telegram foundation — the client, the long-polling lifecycle with a saved offset, the allow-list, commands, and an echo reply — with acceptance tests and a troubleshooting table for the problems everyone hits.
keywords: milestone echo bot telegram client restclient long polling smartlifecycle offset sqlite kv allowlist commands start help echo acceptance criteria troubleshooting 409 conflict 401
---

The first real bot. It does almost nothing — repeats what you say — but under that tiny feature sits the foundation everything else stands on: a robust polling loop, persisted progress, authorisation and clean replies.

## What you'll build

```flow
You: "hello" -> Telegram -> TelegramPoller | long poll, offset saved -> UpdateHandler | allow-list, commands -> TelegramClient.sendMessage -> You: "You said: hello"
```

## Acceptance criteria

- [ ] You send "hello" → the bot replies "You said: hello" within a second or two.
- [ ] `/start` and `/help` give friendly explanations.
- [ ] A message from another Telegram account gets **no** reply, and one log line with that user's ID.
- [ ] Stop the bot, send three messages, start it: each is answered **exactly once**.
- [ ] Unplug the network for a minute: the bot logs warnings, then recovers by itself.
- [ ] The token never appears in any log line.

## Build steps

### 1. Records (lesson 04-03)

`Update`, `Message`, `User`, `Chat`, `MessageEntity`, `CallbackQuery`, and `TgResponse<T>` with `ResponseParameters` (lesson 04-07). Use `@JsonIgnoreProperties(ignoreUnknown = true)` on every one.

### 2. TelegramClient (lessons 03-04, 04-04)

A `RestClient` bean with the token in the base URL, a 60 s read timeout, and methods `getMe()`, `getUpdates(offset, timeout)`, `sendMessage(chatId, html)`, `editMessageText(…)`, `answerCallback(…)`. Map 429 and 5xx to `TemporaryFailureException`, other 4xx to `PermanentFailureException` with Telegram's `description`. Log method names, never URLs.

### 3. The offset store (lesson 03-05)

The `kv` table with `loadOffset()` / `saveOffset()` using an upsert. This is your first SQLite table — set up `schema.sql`, the SQLite driver and the one-connection pool now.

### 4. AccessControl (lesson 11-01)

Allowed user IDs from config; private chats only; deny unknown update types.

### 5. UpdateHandler

```java
@Component
public class UpdateHandler {
    // constructor with TelegramClient, AccessControl
    public void handle(Update u) {
        if (!access.allowed(u)) { log.info("Ignored update {} from {}", u.updateId(), senderId(u)); return; }
        Message m = u.message();
        if (m == null) return;                                  // callbacks come in later milestones
        Optional<String> cmd = Commands.parse(m);
        if (cmd.isPresent()) { commands.run(cmd.get(), m); return; }
        telegram.sendMessage(m.chat().id(), "You said: " + html(m.content()));
    }
}
```

### 6. TelegramPoller (lesson 03-06)

`SmartLifecycle` with its own named thread, `volatile running`, the long-poll loop with `allowed_updates: ["message","callback_query"]`, saving the offset after each update, catching exceptions with a 5 s pause, and a clean `stop()`.

Add a property `bot.telegram.enabled` (default `true`) and annotate the poller with `@ConditionalOnProperty` — your tests will turn it off (lesson 11-04).

### 7. Tests

- `AccessControl`: every branch.
- `Commands.parse`: `/start`, `/help@yourbot`, plain text.
- `TelegramClient` with `MockRestServiceServer`: success, 400 with description, 429 with `retry_after`.
- `UpdateHandler` with a fake client: echoes allowed messages, ignores strangers.

## Run it

```bash
./mvnw spring-boot:run -Dspring-boot.run.profiles=dev
```

Message your bot. Then work through the acceptance criteria one by one — they're your test plan.

## Troubleshooting

| Symptom | Likely cause | Fix |
|---|---|---|
| `401 Unauthorized` at startup | Wrong/revoked token, or a stray space or quote in `.env` | Check the value; `getMe` with curl |
| `409 Conflict` every few seconds | Another copy of the bot is running (another terminal, IntelliJ + Maven) | Stop the other one |
| `409 … webhook is active` | A webhook was set earlier | `deleteWebhook` (lesson 04-06) |
| Every message answered repeatedly | Offset not increased or not saved | Check `offset = updateId + 1` and the upsert |
| Bot hangs on shutdown for a minute | Thread blocked in a long poll | Interrupt in `stop()`; check the read timeout |
| Nothing happens, no errors | `allowed_updates` excluded messages, or the access check rejects you | Log the raw update; check your user ID |
| `can't parse entities` | Your HTML reply contains an unescaped `<` or `&` from the message | Escape (lesson 04-04) |

## Try it

1. Build steps 1–7.
2. Pass every acceptance criterion. For the "exactly once" test, write down what you did and what you saw.
3. Add a `/ping` command that replies with the bot's uptime and the last poll time (you'll reuse this data for health checks).
4. Write the lab-log entry and tag `m1`.
5. In your notes, draw the M1 architecture and mark which parts will be reused unchanged in every later milestone.

## Check yourself

**Q:** Why build an "echo bot" first when the goal is notes?

**A:** It exercises the whole Telegram foundation — client, polling lifecycle, offset persistence, authorisation, commands and replies — in isolation, so later milestones can rely on it and problems are easy to locate.

**Q:** How does the "stop, send three messages, start" test check correctness?

**A:** It verifies that unconfirmed updates are fetched after restart and that the saved offset prevents re-handling earlier ones — each message is answered exactly once.

**Q:** Why make the poller conditional on `bot.telegram.enabled`?

**A:** So integration tests can start the Spring context without polling the real Telegram API.

**Q:** Your bot answers every message three times. Name two possible causes.

**A:** The offset isn't being increased/saved, so updates are re-fetched; or three instances of the bot are running (though Telegram usually reports 409 for concurrent pollers).

## Go deeper

- [Telegram: From BotFather to "Hello World"](https://core.telegram.org/bots/tutorial) — compare your design with the official tutorial.
- [Telegram Bot API](https://core.telegram.org/bots/api) — keep it open while you build.
