---
id: 11-05
title: Secrets, updates, backups and alerts
minutes: 40
summary: Keep the bot healthy for months — a secrets inventory with rotation steps, the cookie-refresh routine, what to update and how often, a 3-2-1 backup plan for the vault and database (with a restore test), and alerts that message you before you notice something's wrong.
keywords: secrets inventory rotation cookie refresh updates unattended upgrades pipx upgrade dependency updates backups 3-2-1 vault git backup dropbox version history sqlite backup retention restore test monitoring alerts telegram notifications disk space health down operations runbook
---

Building the bot is a weekend; **running** it for a year is the real project. This lesson is about the boring habits that make it last: knowing your secrets, keeping software current, having backups you've actually restored, and being told when something breaks.

## The secrets inventory

Write this table into a private note (not the repository):

| Secret | Where it lives | How to rotate | Signs it's broken |
|---|---|---|---|
| Telegram bot token | `/etc/reelsbot/env`, laptop `.env` | BotFather `/revoke`, update env, restart | `401` from Telegram |
| LLM API key | same | Provider dashboard → new key | `401`/`403` from the LLM |
| Speech-to-text key | same | Provider dashboard | `401` from the transcription API |
| Dropbox app key/secret + refresh token | same | App console; re-run the OAuth flow (09-03) | `401` on token refresh |
| Instagram cookies | `/var/lib/reelsbot/instagram.cookies.txt` | Log in again in a browser with the secondary account, re-export | "login required" / `401` in downloader output |
| SSH private key | your laptop | New key, replace in `authorized_keys` | — |

Rotation is a **runbook**: steps you can follow at 11 p.m. without thinking. Write them down once.

### The cookie refresh routine

Instagram cookies expire more often than anything else. When the bot reports "login required":

1. In a browser, log in to Instagram with the secondary account (solve any challenge).
2. Export cookies for `instagram.com` in Netscape format (lesson 05-04).
3. `scp cookies.txt bot:/tmp/` then on the server: `sudo install -o reelsbot -g reelsbot -m 600 /tmp/cookies.txt /var/lib/reelsbot/instagram.cookies.txt && rm /tmp/cookies.txt`.
4. Press **Retry** on the failed jobs (lesson 11-02).

Five minutes, once every few weeks. Have the bot send you these steps in its failure message.

## Updates: what, how often

| What | How | How often |
|---|---|---|
| OS security patches | `unattended-upgrades` (10-03) | Automatic, daily |
| gallery-dl / yt-dlp | `pipx upgrade-all` timer (10-05) | Nightly — they change fastest |
| whisper.cpp, models | `git pull` + rebuild | When something improves; not urgent |
| Java dependencies (Spring Boot etc.) | Bump versions in `pom.xml`, run tests, deploy | Monthly-ish; immediately for security fixes |
| Java runtime | `apt upgrade` | With OS updates |
| LLM model name | Config change | When a provider retires or improves a model |

> [!tip] Models get retired
> Providers retire model versions on announced dates. If your configured model disappears, every LLM call fails. Keep the model name in config (07-03), keep a fallback model, and glance at your provider's deprecation page when you check updates.

## Backups: the 3-2-1 rule

A classic rule: **3** copies of your data, on **2** different kinds of storage, **1** of them off-site. And remember lesson 09-01: **sync is not backup**.

What to back up:

### 1. The vault (most precious)

- **Dropbox version history** keeps previous versions of files for a period (30 days on free Dropbox Basic accounts at the time of writing) — a safety net for single notes, not a full backup.
- A **nightly snapshot** on the server: download (or copy) the vault into a dated folder or archive, keeping, say, 14 days:

```bash
rclone copy dropbox:Apps/remotely-save/Vault /var/lib/reelsbot/backups/vault-$(date +%F)
find /var/lib/reelsbot/backups -maxdepth 1 -name 'vault-*' -mtime +14 -exec rm -rf {} +
```

- Even better, a **Git repository of the vault** pushed to a **private** GitHub repo nightly: full history of every note change, off-site, free. (Use a deploy key with access to just that repo, and keep secrets out of the vault.)

### 2. The database

Jobs, stages and the note index — rebuildable, but painful to lose:

```bash
sqlite3 /var/lib/reelsbot/bot.db ".backup /var/lib/reelsbot/backups/bot-$(date +%F).db"
```

Run both from a systemd timer (lesson 10-05) at night.

### 3. The configuration

`provision.sh`, `deploy.sh`, the unit files and `env.example` are in your Git repository. The real `env` file isn't — keep its values in your password manager.

### Test the restore

A backup you've never restored is a hope, not a backup. Once a month (or at least once!), restore last night's vault snapshot into a scratch folder, open it in Obsidian, and check a few notes. Restore the database copy and run `sqlite3 restored.db "select count(*) from jobs"`. Write the result in your lab log.

## Alerts: let the bot tell you

You won't watch dashboards for a personal bot. Have it message **you** on Telegram for the things that need you — and only those:

| Event | Message |
|---|---|
| A job reached `FAILED` | "❌ Couldn't process DAbc… — cookies expired. [Retry]" (11-02) |
| Downloader circuit opened | "⏸ Instagram downloads paused for 1 h after 3 failures" (11-03) |
| Health went `DOWN` (lesson 03-07) | "⚠️ Poller hasn't succeeded in 10 min" |
| Disk above 85% | "💾 Disk 87% full — clean backups or temp files" |
| Nightly self-test failed | "🧪 Self-test failed at DOWNLOAD after tool upgrade" |
| Weekly summary (optional) | "This week: 23 posts, 41 new concepts, 2 failures" |

Rules: **deduplicate** (one message per problem, not one per job), make each message **actionable** (what's wrong and the next step), and keep normal successes quiet (the reaction 👍 is enough).

A small `@Scheduled` job (lesson 03-06) can check disk space and health every 10 minutes and send these.

> [!info] What if the bot itself is down?
> A bot can't report that it's dead. For a personal project, the weekly summary doubles as a heartbeat: if it doesn't arrive, look. If you want more, free uptime-monitoring services can ping a URL — but that would mean exposing an endpoint, so weigh it against the "no inbound ports" design.

## Try it

1. Write your secrets inventory and rotation runbook in a private note.
2. Do a full cookie refresh using the routine above, start to finish, and time it.
3. Set up the nightly vault snapshot and database backup with a systemd timer, keeping 14 days.
4. Do a restore test of both and record the result in your lab log.
5. Implement the failure, circuit and disk alerts with deduplication (e.g. remember the last alert per type and don't repeat it within 6 hours).

## Check yourself

**Q:** What's the 3-2-1 backup rule?

**A:** Keep three copies of your data, on two different kinds of storage, with at least one copy off-site.

**Q:** Why isn't Dropbox sync (or even version history) enough as a backup?

**A:** Sync spreads mistakes and deletions to every device quickly, and version history is limited in duration and per-file. A separate, dated snapshot or Git history gives independent copies you can restore wholesale.

**Q:** Why should alerts be deduplicated and actionable?

**A:** Repeated alerts for the same problem train you to ignore them. One clear message saying what's wrong and what to do next gets acted on.

**Q:** Why do the downloaders need more frequent updates than anything else?

**A:** They depend on Instagram's constantly changing internals; fixes for breakages ship in new versions, often within days. Nightly upgrades keep the bot working.

## Go deeper

- [Backblaze: The 3-2-1 backup strategy](https://www.backblaze.com/blog/the-3-2-1-backup-strategy/) — the rule explained.
- [rclone documentation](https://rclone.org/docs/) — copy, sync and bisync for backups.
- [Google SRE book: Monitoring distributed systems](https://sre.google/sre-book/monitoring-distributed-systems/) — what makes alerts useful, from the people who wrote the book on it.
