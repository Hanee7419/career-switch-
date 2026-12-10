---
id: 04-06
title: "Webhooks: how they work and when to switch"
minutes: 35
summary: The push alternative to polling — setWebhook, HTTPS and port requirements, verifying the secret token header, answering fast, debugging with getWebhookInfo, why serverless doesn't fit this bot, and a decision table.
keywords: webhook setwebhook deletewebhook getwebhookinfo secret_token x-telegram-bot-api-secret-token https certificate ports 443 80 88 8443 max_connections drop_pending_updates serverless vercel tunnel spring controller polling comparison
---

Long polling asks "anything new?" in a loop. A **webhook** flips it around: you give Telegram a URL, and Telegram **calls you** with each update as it happens. You won't need webhooks for this bot — but you should understand them, because many bot tutorials use them, interviewers ask about the trade-off, and you may want them later.

## How a webhook works

```flow
You | send a message -> Telegram -> HTTPS POST | to your URL with the Update JSON -> Your server | handles it, answers 200 OK
```

1. You call `setWebhook` once with a public **HTTPS URL**.
2. For every new update, Telegram sends `POST https://your-url` with the Update JSON as the body.
3. Your server answers **`200 OK`** quickly. If it doesn't (error or timeout), Telegram retries later.

```bash
curl -s "https://api.telegram.org/bot${TG_TOKEN}/setWebhook" \
  -H "Content-Type: application/json" \
  -d '{
        "url": "https://bot.example.com/telegram/webhook",
        "secret_token": "a-long-random-string-only-you-know",
        "allowed_updates": ["message", "callback_query"],
        "max_connections": 5,
        "drop_pending_updates": false
      }'
```

## The requirements

- A **public address** reachable from the internet (a domain or public IP).
- **HTTPS with a valid certificate** (self-signed is possible but requires uploading it).
- One of the ports Telegram allows: **443, 80, 88 or 8443**.
- An **open inbound port** on your server's firewall — the opposite of the "outbound only" setup from lesson 01-01.

That's a domain, a certificate and an exposed web server — real extra work and extra attack surface compared with polling.

## Verify it's really Telegram: the secret token

Your webhook URL is public. Anyone who finds it could POST fake updates ("a message from your user ID with this link"). The `secret_token` from `setWebhook` fixes that: Telegram sends it in a header with every request:

```http
X-Telegram-Bot-Api-Secret-Token: a-long-random-string-only-you-know
```

Reject anything without the exact value:

```java
@RestController
public class TelegramWebhook {
    private final UpdateHandler handler;
    private final String secret;

    public TelegramWebhook(UpdateHandler handler, BotProperties props) {
        this.handler = handler;
        this.secret = props.telegram().webhookSecret();
    }

    @PostMapping("/telegram/webhook")
    public ResponseEntity<Void> receive(
            @RequestHeader(name = "X-Telegram-Bot-Api-Secret-Token", required = false) String token,
            @RequestBody Update update) {
        if (token == null || !MessageDigest.isEqual(token.getBytes(UTF_8), secret.getBytes(UTF_8))) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED).build();
        }
        handler.handle(update);          // must be fast: enqueue and return
        return ResponseEntity.ok().build();
    }
}
```

`MessageDigest.isEqual` compares in constant time, so an attacker can't guess the secret character by character by measuring response times.

## Answer fast, work later

Telegram waits for your response. If your handler downloads a reel before answering, Telegram times out, assumes failure and **sends the update again** — now you're processing it twice. The webhook handler must do exactly what the polling handler does: validate, enqueue, return `200`. The worker processes jobs separately. (And thanks to idempotent enqueueing, a retried delivery is harmless anyway.)

## Debugging: getWebhookInfo

```bash
curl -s "https://api.telegram.org/bot${TG_TOKEN}/getWebhookInfo" | jq .
```

```json
{
  "ok": true,
  "result": {
    "url": "https://bot.example.com/telegram/webhook",
    "pending_update_count": 3,
    "last_error_date": 1765360000,
    "last_error_message": "Wrong response from the webhook: 500 Internal Server Error",
    "max_connections": 5
  }
}
```

`pending_update_count` growing + a `last_error_message` = Telegram can't deliver. This one call answers most webhook problems.

Switch back to polling with `deleteWebhook` (remember: while a webhook is set, `getUpdates` returns 409 — lesson 04-02).

## Developing webhooks locally

Your laptop has no public HTTPS address. **Tunnels** (Cloudflare Tunnel, ngrok and others) give a temporary public HTTPS URL that forwards to `localhost:8080`. They're convenient for testing — and a reminder of how much extra machinery webhooks need.

## Why not serverless (e.g. Vercel functions)?

Webhooks seem perfect for serverless platforms: no server, pay per request. But this bot's work — downloading media, running `ffmpeg`, OCR, Whisper and an LLM — takes **minutes**, needs **command-line tools installed**, and writes to a **local folder**. Serverless functions have short execution limits, no persistent disk and can't run your downloaders. You'd still need a real machine for the worker. So for this project, a small always-on VM with polling is simpler *and* more capable.

## Polling vs webhook: decide

| | Long polling | Webhook |
|---|---|---|
| Needs public HTTPS URL | No | Yes |
| Needs open inbound port | No | Yes |
| Works behind home Wi-Fi / NAT | Yes | Only with a tunnel |
| Latency | Near-instant | Instant |
| Scales to many bot instances | One poller per bot | Many servers behind a load balancer |
| Setup effort | Minimal | Domain + TLS + exposed server |
| Best for | Personal bots, a single process — **this project** | High-traffic bots, serverless front ends |

> [!bot] In your bot
> Stay with long polling. Learn webhooks so you can explain the trade-off in an interview: "I chose polling because the bot is single-instance, runs behind NAT during development, and polling needs no inbound ports — a smaller attack surface. I'd switch to webhooks if I needed horizontal scaling."

## Try it

1. Read your current webhook status with `getWebhookInfo` (the `url` should be empty).
2. Set a webhook to a URL that doesn't exist (e.g. `https://example.com/nope`), send your bot a message, and check `getWebhookInfo` a minute later for `pending_update_count` and `last_error_message`. Then call `getUpdates` and read the 409.
3. `deleteWebhook` and confirm polling works again.
4. Optional: run a tunnel to your local Spring app, add the controller above, set the webhook to the tunnel URL with a secret token, and watch updates arrive. Then send a fake POST with curl without the header and confirm it's rejected.
5. Write the "polling vs webhook" decision for your bot in your notes, in three sentences, as you'd say it in an interview.

## Check yourself

**Q:** What does Telegram do if your webhook doesn't answer with 200 in time?

**A:** It treats the delivery as failed and retries later, so the same update can arrive more than once — another reason handlers must be fast and idempotent.

**Q:** Why verify `X-Telegram-Bot-Api-Secret-Token`?

**A:** The webhook URL is public, so anyone could POST forged updates to it. Only Telegram knows the secret you registered, so requests without the exact header value should be rejected.

**Q:** Name two requirements webhooks have that long polling doesn't.

**A:** A publicly reachable HTTPS URL with a valid certificate on an allowed port (443, 80, 88 or 8443), and an open inbound port/firewall rule on your server.

**Q:** Why isn't a serverless function a good home for this bot?

**A:** Processing takes minutes and needs installed command-line tools and a persistent folder (the vault). Serverless functions have short time limits, no persistent disk and can't run those tools, so a separate always-on machine would still be needed.

## Go deeper

- [Telegram: Marvin's Marvellous Guide to All Things Webhook](https://core.telegram.org/bots/webhooks) — the official webhook guide.
- [Telegram Bot API: setWebhook](https://core.telegram.org/bots/api#setwebhook) — every parameter.
