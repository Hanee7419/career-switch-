---
id: 12-09
title: "Milestone 8: always on — server, sync, safety and operations"
minutes: 180
summary: Move everything to the Oracle VM — provision, deploy as a systemd service, switch the vault to Dropbox (rclone bisync first, then the revision-checked API), harden and lock down, add backups, nightly updates, self-tests and alerts — and run a full "day in the life" test.
keywords: milestone production oracle vm provision deploy systemd dropbox vault store rclone bisync optimistic concurrency allowlist secrets backups timers self test alerts health monitoring runbook day in the life cookies refresh
---

The final build milestone: the bot runs on a free server, around the clock, and your notes reach your phone even when your laptop is off. This milestone is mostly **operations** — combining Modules 9–11 into a system you can trust and forget about.

## What you'll build

```flow
Telegram -> Oracle VM | systemd, reelsbot user -> Pipeline -> DropboxVaultStore | revision-checked writes -> Dropbox | /Apps/remotely-save/Vault -> iPhone | Remotely Save
Timers -> backups, tool updates, self-test -> Alerts on Telegram
```

## Acceptance criteria

- [ ] With your laptop **off**, sharing a post produces linked notes visible on your iPhone after opening Obsidian.
- [ ] Rebooting the VM brings the bot back automatically; `kill -9` brings it back within ~10 s.
- [ ] Editing a concept note on the phone, then sharing a post that updates that concept, keeps your edit (revision check or bisync).
- [ ] A stranger messaging the bot gets nothing; their user ID appears once in the logs.
- [ ] Nightly: tool upgrade, self-test, vault snapshot and database backup run — and you've done one **restore test**.
- [ ] You get a Telegram alert for: a FAILED job, an open circuit breaker, health DOWN, disk > 85%.
- [ ] `deploy.sh` ships a new version and you've practised a rollback.
- [ ] Only SSH is reachable from the internet (`sudo ss -tlnp` and the cloud firewall agree).

## Build steps

### 1. The server (lessons 10-03, 10-06, 10-07)

Create the A1 VM within the Always Free limits, SSH in, run `provision.sh`, verify tools as the `reelsbot` user.

### 2. A separate production bot

Create a **second bot** with BotFather for production (lesson 04-02's tip): your laptop keeps the dev bot for experiments, the server runs the real one. No 409s, no accidental test notes in your real vault.

### 3. Secrets and config on the server (lessons 03-03, 11-05)

`/etc/reelsbot/env` (root, 600) from `env.example`: production bot token, allowed user ID, LLM and STT keys, Dropbox app key/secret/refresh token, tool paths, `SPRING_PROFILES_ACTIVE=prod`. Copy the Instagram cookies file to `/var/lib/reelsbot/instagram.cookies.txt` (reelsbot, 600).

### 4. The vault on Dropbox (lesson 09-03)

**Phase A — rclone bisync (quick start):** the bot keeps writing to a local vault in `/var/lib/reelsbot/vault`; a systemd timer runs `rclone bisync` every 2–5 minutes with Remotely Save's folder. Get the whole system working end to end this way first.

**Phase B — DropboxVaultStore (correct by design):** implement `VaultStore` against the Dropbox API with download → edit → upload-with-`update:<rev>`, retrying on conflict. Switch the bean by config (`bot.vault.store: dropbox`), refresh the concept index from `list_folder`, and remove the bisync timer.

### 5. Deploy (lessons 10-05, 10-08)

Install the unit file with sandboxing (`ProtectSystem=strict`, `ReadWritePaths=/var/lib/reelsbot`, `MemoryMax`, `NoNewPrivileges`), then `deploy.sh`. Watch `journalctl -u reelsbot -f` while you share the first post.

### 6. Timers (lessons 10-05, 11-05)

| Timer | When (IST) | Does |
|---|---|---|
| `reelsbot-update` | 03:30 | `pipx upgrade-all` |
| (in-app `@Scheduled`) | 03:45 | `/selftest` on a known post; alert on failure |
| `reelsbot-backup` | 04:00 | Vault snapshot (rclone copy or Git push) + `sqlite3 .backup`; prune > 14 days |
| (in-app `@Scheduled`) | every 10 min | Health, disk, circuit state → alerts (deduplicated) |

### 7. Operations runbook

A private note with: how to SSH in, check status, read logs for one post, refresh cookies, rotate each secret, deploy and roll back, restore backups, and rebuild the VM from scratch. Test the rebuild instructions mentally once — they're your insurance against idle reclamation (lesson 10-06).

### 8. A "day in the life" test

Over one normal day, share whatever you'd normally save — carousels, reels, a DM resource — mostly from your phone, with the laptop off. In the evening, read everything on the phone, then check `/status`, the logs and the backups. Note every rough edge in your lab log; fix the top three.

## Troubleshooting

| Symptom | Likely cause | Fix |
|---|---|---|
| Instagram downloads fail on the VM but work at home | Datacenter IP reputation | Lower volume; refreshed cookies; impersonation; if persistent, run the downloader at home (lesson 05-02) |
| `Read-only file system` errors | Writing outside `ReadWritePaths` | Use `/var/lib/reelsbot` for everything writable |
| Tools "not found" under systemd | PATH / per-user installs | Absolute paths; system-wide pipx install (10-03) |
| Notes not on phone | Bisync not running / Dropbox token refresh failing | `systemctl list-timers`; check logs for 401 on token refresh |
| Bot killed by memory limit | Whisper + LLM + JVM too big | Smaller Whisper model; lower `-Xmx`; cloud fallback for heavy steps |
| Instance stopped by Oracle | Idle reclamation | Rebuild from runbook; consider PAYG with budget alert (10-06) |

## Try it

1. Complete steps 1–8.
2. Tick every acceptance criterion; for the reboot test, run `sudo reboot` and time how long until the bot answers again.
3. Do a restore test of last night's backups into a scratch folder.
4. Practise one deploy and one rollback with `deploy.sh`.
5. Lab log + tag `m8` + update the README with the production architecture and an "Operations" section.

## Check yourself

**Q:** Why use a separate Telegram bot for production?

**A:** Only one poller per bot is allowed, so running dev and prod on the same token causes 409 conflicts — and dev experiments would write into your real vault. Separate bots keep them isolated.

**Q:** Why start with rclone bisync and then move to the Dropbox API?

**A:** Bisync gets the whole system working quickly without code changes. The API approach with revision checks then removes the small race where the bot could work on a stale copy of a note you just edited on your phone.

**Q:** What makes the server safe even if a downloader is compromised?

**A:** It runs as an unprivileged user with systemd sandboxing (read-only file system except its data folder, no new privileges, private temp, memory limits), with secrets readable only through systemd, and no inbound ports except SSH.

**Q:** Why write and test a rebuild runbook?

**A:** The VM can be lost (reclamation, mistakes, outages). With a provisioning script, backups and written steps, rebuilding is a short, calm task instead of an emergency.

## Go deeper

- [systemd.exec: sandboxing](https://www.freedesktop.org/software/systemd/man/latest/systemd.exec.html) — tighten further when you're comfortable.
- [The Twelve-Factor App](https://12factor.net) — compare your production setup against its principles.
