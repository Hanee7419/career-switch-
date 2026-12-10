---
id: 10-05
title: "systemd: running the bot as a service"
minutes: 45
summary: Write a complete unit file for the bot and understand every line — user, environment file, restart policy, start limits, memory caps and sandboxing — then the commands to run, follow logs with journalctl, and a timer that updates the downloaders every night.
keywords: systemd unit file service section unit install user workingdirectory environmentfile execstart restart on-failure restartsec startlimitburst memorymax nonewprivileges protectsystem strict readwritepaths privatetmp systemctl enable now status restart journalctl follow since timer oncalendar persistent
---

If you start the bot with `java -jar` over SSH, it dies when you log out, and it stays dead after a crash or a reboot. **systemd** — the service manager on Ubuntu and most Linux systems — fixes all three: it starts the bot at boot, restarts it when it crashes, captures its logs, and lets you limit what it can do.

## The unit file

Create `/etc/systemd/system/reelsbot.service`:

```ini
[Unit]
Description=Reels to Obsidian Telegram bot
After=network-online.target
Wants=network-online.target
StartLimitIntervalSec=10min
StartLimitBurst=5

[Service]
Type=simple
User=reelsbot
Group=reelsbot
WorkingDirectory=/var/lib/reelsbot
EnvironmentFile=/etc/reelsbot/env
Environment=SPRING_PROFILES_ACTIVE=prod
Environment=PATH=/usr/local/bin:/usr/bin:/bin
ExecStart=/usr/bin/java -Xmx512m -jar /opt/reelsbot/current.jar
SuccessExitStatus=143
Restart=on-failure
RestartSec=10
TimeoutStopSec=45

# Resource and safety limits
MemoryMax=3G
NoNewPrivileges=true
PrivateTmp=true
ProtectSystem=strict
ReadWritePaths=/var/lib/reelsbot
ProtectHome=true

[Install]
WantedBy=multi-user.target
```

### What each line does

**[Unit]** — what this is and when to start it:

- `After=network-online.target` / `Wants=…` — start once the network is actually up (the poller needs it immediately).
- `StartLimitIntervalSec` + `StartLimitBurst` — if it crashes 5 times within 10 minutes, stop retrying. A bot stuck in a crash loop shouldn't restart forever (and hammer Telegram).

**[Service]** — how to run it:

| Line | Meaning |
|---|---|
| `User=` / `Group=` | Run as the `reelsbot` service user (lesson 10-02), never root |
| `WorkingDirectory=` | The process's current directory (your code shouldn't depend on it — lesson 02-05 — but give it a sane one) |
| `EnvironmentFile=` | Load `KEY=value` lines: your secrets and settings (root-owned, mode 600) |
| `Environment=` | Extra variables: the Spring profile, and an explicit PATH |
| `ExecStart=` | The command, with **absolute paths** |
| `SuccessExitStatus=143` | The JVM exits with code 143 after a normal SIGTERM shutdown; count that as success, not failure |
| `Restart=on-failure` + `RestartSec=10` | If it crashes, wait 10 s and start it again |
| `TimeoutStopSec=45` | On stop, allow 45 s for graceful shutdown (longer than Spring's 30 s phase timeout from lesson 03-06) before killing it |

**Limits and sandboxing** — cheap insurance:

| Line | Effect |
|---|---|
| `MemoryMax=3G` | If the bot (and the processes it starts, like ffmpeg and Whisper) uses more, the kernel kills it instead of freezing the whole server |
| `NoNewPrivileges=true` | The bot and its children can never gain more privileges (e.g. via `sudo`) |
| `PrivateTmp=true` | The bot gets its own private `/tmp`, invisible to other users |
| `ProtectSystem=strict` | The whole file system is **read-only** for the bot… |
| `ReadWritePaths=/var/lib/reelsbot` | …except its own data folder |
| `ProtectHome=true` | Other users' home directories are invisible |

With these, even a compromised downloader can only write inside `/var/lib/reelsbot` and its private `/tmp`. (That's also why the tools were installed system-wide in `/usr/local/bin` and `/opt` in lesson 10-03: they must be readable when home directories are hidden.)

> [!warning] Sandboxing can break things — that's the point
> If the bot suddenly can't write somewhere ("Read-only file system"), check whether the path is under `ReadWritePaths`. Add the specific folder rather than removing the protection.

## The commands

```bash
sudo systemctl daemon-reload            # after creating or editing a unit file
sudo systemctl enable --now reelsbot    # start now AND at every boot
systemctl status reelsbot               # running? since when? last log lines
sudo systemctl restart reelsbot         # after deploying a new jar
sudo systemctl stop reelsbot            # sends SIGTERM → graceful shutdown
```

`status` output to recognise:

```text
● reelsbot.service - Reels to Obsidian Telegram bot
     Loaded: loaded (/etc/systemd/system/reelsbot.service; enabled; preset: enabled)
     Active: active (running) since Thu 2026-12-10 09:30:12 IST; 2h 3min ago
   Main PID: 4182 (java)
     Memory: 412.6M (max: 3.0G)
```

`enabled` = starts at boot; `active (running)` = running now. If it says `failed` or `activating (auto-restart)`, go to the logs.

## Logs with journalctl

systemd captures everything the bot prints to the console into the **journal**:

```bash
journalctl -u reelsbot -f                        # follow live (like tail -f)
journalctl -u reelsbot --since "1 hour ago"
journalctl -u reelsbot --since today | grep DAbc123XyZ    # one post's story (MDC, lesson 03-07)
journalctl -u reelsbot -p err --since yesterday  # only error-level lines
journalctl -u reelsbot -b                        # since the last boot
```

The journal rotates itself, so logs don't fill the disk (check usage with `journalctl --disk-usage`).

## A timer for nightly tool updates

systemd **timers** replace cron for scheduled tasks. Two files:

`/etc/systemd/system/reelsbot-update.service`:

```ini
[Unit]
Description=Update downloaders for the Reels bot

[Service]
Type=oneshot
Environment=PIPX_HOME=/opt/pipx
Environment=PIPX_BIN_DIR=/usr/local/bin
ExecStart=/usr/bin/pipx upgrade-all
```

`/etc/systemd/system/reelsbot-update.timer`:

```ini
[Unit]
Description=Nightly downloader updates

[Timer]
OnCalendar=*-*-* 03:30:00 Asia/Kolkata
Persistent=true
RandomizedDelaySec=15min

[Install]
WantedBy=timers.target
```

```bash
sudo systemctl daemon-reload
sudo systemctl enable --now reelsbot-update.timer
systemctl list-timers | grep reelsbot           # when it runs next
sudo systemctl start reelsbot-update.service    # run it once now, to test
journalctl -u reelsbot-update --since today
```

- `OnCalendar` — when to run; the time zone suffix makes it 03:30 IST even on a UTC server.
- `Persistent=true` — if the machine was off at 03:30, run at the next boot.
- `RandomizedDelaySec` — spread the start a little (polite to the servers you download from).

The bot's own nightly self-test (lesson 05-04) can run shortly after and message you if anything broke.

## Try it

1. On your Linux machine (or the server), create the `reelsbot` user if you haven't, put your jar at `/opt/reelsbot/current.jar`, write `/etc/reelsbot/env`, and install the unit file. Start it with `enable --now`.
2. Message your bot and watch `journalctl -u reelsbot -f`.
3. Kill the Java process with `sudo kill -9 <PID>` and watch systemd restart it after 10 seconds (`systemctl status` shows the restart).
4. Temporarily remove `ReadWritePaths` and observe the failure when the bot writes its database; restore it.
5. Create the update timer, run the service once manually, and check `systemctl list-timers`.

## Check yourself

**Q:** What do `Restart=on-failure` and `StartLimitBurst` do together?

**A:** systemd restarts the bot automatically when it crashes, but if it crashes too many times within the interval (5 in 10 minutes here), it stops retrying so a broken bot doesn't loop forever.

**Q:** Why add `SuccessExitStatus=143`?

**A:** When the JVM stops normally in response to SIGTERM, it exits with code 143. Declaring it a success stops systemd from treating every ordinary stop as a failure.

**Q:** What do `ProtectSystem=strict` and `ReadWritePaths=/var/lib/reelsbot` achieve together?

**A:** The entire file system becomes read-only for the bot and its child processes, except its own data folder — so even a compromised tool can't modify system files or other locations.

**Q:** How do you see everything that happened to one post in the logs?

**A:** Filter the journal by the post's shortcode, e.g. `journalctl -u reelsbot --since today | grep DAbc123XyZ`, which works because MDC tags every log line of that job.

## Go deeper

- [systemd.service manual](https://www.freedesktop.org/software/systemd/man/latest/systemd.service.html) — every `[Service]` option.
- [systemd.exec manual](https://www.freedesktop.org/software/systemd/man/latest/systemd.exec.html) — sandboxing options like `ProtectSystem`.
- [systemd.timer manual](https://www.freedesktop.org/software/systemd/man/latest/systemd.timer.html) — `OnCalendar` and friends.
