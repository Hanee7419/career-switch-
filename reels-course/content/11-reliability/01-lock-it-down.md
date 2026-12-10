---
id: 11-01
title: "Lock it down: only you can use the bot"
minutes: 30
summary: A threat model for a personal bot, an allow-list on user ID and chat type for every kind of update, what to say to strangers (nothing useful), protecting commands and buttons, and a checklist of everything that must stay secret.
keywords: threat model allowlist authorization telegram user id chat type private callback query strangers quota abuse vault pollution least privilege secrets checklist security review
---

Your bot is reachable by anyone who finds its username (lesson 04-01). Unprotected, a stranger could fill your vault with junk, burn your free LLM quota, make your downloader account look suspicious to Instagram, or probe your fetcher for weaknesses. This lesson closes that door — and builds the habit of thinking like an attacker.

## A tiny threat model

A **threat model** answers: what are we protecting, from whom, and how could it go wrong?

| Asset | Threat | Defence |
|---|---|---|
| Your vault | Strangers' links create junk notes | Allow-list (this lesson) |
| Free API quotas | Strangers' requests use them up | Allow-list; one job at a time |
| Instagram secondary account | Heavy or odd usage gets it restricted | Allow-list; low volume (lesson 05-02) |
| The server | Malicious links (SSRF), command injection | `UrlGuard` (05-06), arguments as lists (02-07), sandboxing (10-05) |
| Secrets | Leaks via logs, Git, screenshots | Checklist below |

Most of these are already handled by earlier lessons. The missing piece is **authorisation**: *who* may use the bot at all.

## The allow-list

Check the **user ID** on every update, before doing anything else. User IDs are permanent and can't be faked by a message's sender; usernames can change, so never authorise by `@username`.

```java
@Component
public class AccessControl {
    private final Set<Long> allowed;

    public AccessControl(BotProperties props) {
        this.allowed = Set.copyOf(props.telegram().allowedUserIds());   // usually just you
    }

    public boolean allowed(Update u) {
        if (u.message() != null) {
            Message m = u.message();
            return m.from() != null && allowed.contains(m.from().id()) && "private".equals(m.chat().type());
        }
        if (u.callbackQuery() != null) {
            CallbackQuery c = u.callbackQuery();
            return c.from() != null && allowed.contains(c.from().id());
        }
        return false;      // any other update type: ignore
    }
}
```

Three details:

- **Both messages and button presses** are checked — callback data is user input too (lesson 04-05).
- **Private chats only** — even if someone adds the bot to a group (you turned that off in BotFather, but defence in depth), it won't act there.
- **Unknown update types are denied by default.** "Deny unless explicitly allowed" is the safe default for any access rule.

Use it as the first line of the update handler:

```java
public void handle(Update u) {
    if (!access.allowed(u)) {
        log.info("Ignored update {} from user {}", u.updateId(), senderId(u));   // log the ID, not the content
        return;
    }
    …
}
```

## What to say to strangers

Options: stay silent, or reply once with "This is a private bot." Silence is better — a reply confirms the bot is alive and invites probing, and any reply costs an API call. Log the attempt (ID only) so you notice if someone is persistent.

## Commands and buttons need the same care

- `/status` should show job counts and recent results — but **never** secrets, file paths of secret files, cookies status details that reveal your accounts, or raw error messages that might contain tokens.
- Admin-like actions (Undo, Retry, "re-process everything") go through the same allow-list, and check the job belongs to the user pressing the button.

## The secrets checklist

Go through this once, then again before every major change:

- [ ] Telegram token, LLM keys, speech-to-text key, Dropbox app secret and refresh token live **only** in `/etc/reelsbot/env` (server, root, `600`) and a git-ignored `.env` (laptop).
- [ ] The Instagram cookies file is owned by `reelsbot`, mode `600`, and git-ignored.
- [ ] `git log -p | grep -nE '[0-9]{8,10}:AA[A-Za-z0-9_-]{20,}|AIza[A-Za-z0-9_-]{20,}|gsk_[A-Za-z0-9]{20,}'` (the shapes of Telegram, Google and Groq keys) finds nothing in your repository history.
- [ ] Logs never print request URLs to Telegram (the token is in the path), API keys, or full exception messages from HTTP clients at DEBUG level.
- [ ] `BotProperties` records that hold secrets override `toString()` (lesson 03-03).
- [ ] The bot's username and the server IP aren't in public READMEs or screenshots.
- [ ] You know how to rotate each secret (BotFather `/revoke`, provider dashboards, Dropbox app console, logging the Instagram session out).

## Try it

1. Implement `AccessControl` with a list of allowed IDs from config, and wire it as the first check in your handler.
2. Ask a friend (or use a second Telegram account) to message your bot. Confirm it does nothing and the log shows one line with their user ID.
3. Send yourself a callback with forged data using curl (`answerCallbackQuery` won't help here — instead, unit-test `allowed()` with a `CallbackQuery` from another ID).
4. Write a unit test for every branch of `allowed()`: your private message, a stranger, a group chat, a callback, an unknown update type.
5. Work through the secrets checklist on your actual setup and fix anything that fails.

## Check yourself

**Q:** Why authorise by user ID rather than username?

**A:** User IDs are permanent and assigned by Telegram; usernames can be changed or taken by someone else. An allow-list on IDs can't be bypassed by renaming.

**Q:** Why check callback queries as well as messages?

**A:** Button presses carry user-controlled data and can trigger actions (Retry, Undo). Without a check, anyone who can interact with the bot could trigger them.

**Q:** What does "deny by default" mean in `allowed()`?

**A:** Any update that isn't explicitly recognised as an allowed message or callback from an allowed user is rejected. New or unexpected update types can't slip through.

**Q:** Why stay silent to strangers instead of replying "private bot"?

**A:** A reply confirms the bot exists and is active, inviting further probing, and costs API calls. Silence gives nothing away; logging the attempt still lets you notice persistent ones.

## Go deeper

- [OWASP Top 10](https://owasp.org/www-project-top-ten/) — the most common web risks; several apply to bots.
- [OWASP: Threat modeling](https://owasp.org/www-community/Threat_Modeling) — the method in more depth.
