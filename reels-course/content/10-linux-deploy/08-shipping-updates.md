---
id: 10-08
title: Shipping updates safely (build, copy, switch, roll back)
minutes: 35
summary: A deploy routine you can run half-asleep — build and test the jar locally, upload it as a new release, back up the database, switch a symlink, restart, verify with logs and health, and roll back in one command — wrapped in a script.
keywords: deployment release versioning build jar scp releases folder symlink current.jar restart verify health check rollback deploy script set -euo pipefail database backup sqlite schema change smoke test
---

You'll change the bot often: better prompts, new link types, bug fixes. Each change has to reach the server without breaking what works. This lesson gives you a small, boring, reliable deploy routine — boring is exactly what you want from deployments.

## The routine

```flow
Build + test locally -> Upload as a new release file -> Back up the database -> Point current.jar at it -> Restart -> Verify | logs, health, a test post -> Done | or roll back
```

### 1. Build and test locally

```bash
./mvnw clean package          # compiles AND runs your tests — a failing test stops the deploy here
ls -lh target/reelsbot-*.jar
```

Bump `<version>` in `pom.xml` first (`0.3.0` → `0.4.0`) so every release has a distinct name.

### 2. Upload as a new release

Never overwrite the running jar. Upload next to the old ones:

```bash
scp target/reelsbot-0.4.0.jar bot:/tmp/
ssh bot 'sudo install -o root -g root -m 644 /tmp/reelsbot-0.4.0.jar /opt/reelsbot/releases/'
```

`install` copies and sets owner and permissions in one step.

### 3. Back up the database

Schema or data changes in a new version could go wrong. A copy takes a second:

```bash
ssh bot 'sudo -u reelsbot sqlite3 /var/lib/reelsbot/bot.db ".backup /var/lib/reelsbot/backups/bot-$(date +%F-%H%M).db"'
```

SQLite's `.backup` command makes a consistent copy even while the bot is running.

### 4. Switch the symlink, restart

The service always runs `/opt/reelsbot/current.jar` (lesson 10-05), which is a **symbolic link** to a release:

```bash
ssh bot 'sudo ln -sfn /opt/reelsbot/releases/reelsbot-0.4.0.jar /opt/reelsbot/current.jar && sudo systemctl restart reelsbot'
```

- `-s` symbolic, `-f` replace the existing link, `-n` treat the existing link as a file (so it's replaced, not followed).

### 5. Verify

Don't assume — check:

```bash
ssh bot 'systemctl is-active reelsbot && journalctl -u reelsbot --since "2 min ago" --no-pager | tail -30'
ssh -L 8081:localhost:8081 bot   # in another terminal, then open http://localhost:8081/actuator/health
```

Then the real test: **send the bot a post you know well** and check the note it produces.

## Rolling back

Because old releases are still there, going back is one command:

```bash
ssh bot 'sudo ln -sfn /opt/reelsbot/releases/reelsbot-0.3.0.jar /opt/reelsbot/current.jar && sudo systemctl restart reelsbot'
```

If the new version changed the database, restore the backup from step 3 **before** starting the old version.

> [!tip] Telegram waits for you
> While the bot restarts, messages you send aren't lost: Telegram keeps unconfirmed updates (lesson 04-02), and jobs are in the database (lesson 03-05). A deploy costs a few seconds of delay, nothing more.

## Wrap it in a script

```bash
#!/usr/bin/env bash
# deploy.sh — build, upload and switch to a new release. Usage: ./deploy/deploy.sh
set -euo pipefail

VERSION=$(./mvnw -q help:evaluate -Dexpression=project.version -DforceStdout)
JAR="reelsbot-${VERSION}.jar"
HOST=bot

echo "== Building ${JAR}"
./mvnw -q clean package

echo "== Uploading"
scp "target/${JAR}" "${HOST}:/tmp/${JAR}"
ssh "${HOST}" "sudo install -o root -g root -m 644 /tmp/${JAR} /opt/reelsbot/releases/${JAR}"

echo "== Backing up the database"
ssh "${HOST}" 'sudo -u reelsbot mkdir -p /var/lib/reelsbot/backups && sudo -u reelsbot sqlite3 /var/lib/reelsbot/bot.db ".backup /var/lib/reelsbot/backups/bot-$(date +%F-%H%M).db"'

echo "== Switching and restarting"
ssh "${HOST}" "sudo ln -sfn /opt/reelsbot/releases/${JAR} /opt/reelsbot/current.jar && sudo systemctl restart reelsbot"

echo "== Verifying"
sleep 15
ssh "${HOST}" 'systemctl is-active --quiet reelsbot' && echo "Service is running" || { echo "Service failed! Check: journalctl -u reelsbot"; exit 1; }
ssh "${HOST}" 'curl -fsS localhost:8081/actuator/health' && echo
echo "Deployed ${JAR}. Now send a test post."
```

It reads the version from `pom.xml`, refuses to continue if the build or tests fail, and checks the service afterwards. Keep it in the repository next to `provision.sh`.

## Configuration changes

Changes to `/etc/reelsbot/env` (a new API key, a different model) don't need a new jar:

```bash
ssh bot
sudo nano /etc/reelsbot/env
sudo systemctl restart reelsbot
```

Keep a **template** of this file in the repository (`deploy/env.example`, placeholders only) so you always know which settings exist.

## Housekeeping

Old releases and backups pile up. Keep the last five of each:

```bash
ls -1t /opt/reelsbot/releases/*.jar | tail -n +6 | xargs -r sudo rm --
```

(`-t` sorts newest first, `tail -n +6` skips the five newest, `xargs -r` does nothing if the list is empty.)

## Try it

1. Write `deploy.sh` in your repository and read it line by line until you can explain each one.
2. Deploy a trivial change (e.g. a new `/start` message) to your server — or to a local "server" (your own machine via `ssh localhost`) if the VM isn't ready yet.
3. Practise a rollback: deploy a version with a deliberate startup failure (a required property removed), watch it fail, then roll back with one command.
4. Make a database backup with `.backup` and restore it into a copy (`sqlite3 restored.db ".restore backup.db"`); check the tables are there.
5. Add the "keep last five" cleanup to your notes as a monthly task (or a timer).

## Check yourself

**Q:** Why upload each version as a new file instead of overwriting the jar?

**A:** The running jar stays untouched until you switch, and the previous versions remain on disk, so rolling back is just pointing the symlink at an old release and restarting.

**Q:** What does `ln -sfn` do here?

**A:** It creates a symbolic link (`-s`), replacing the existing link (`-f`) without following it into the old target (`-n`), so `current.jar` now points to the new release.

**Q:** Why back up the database before every deploy?

**A:** A new version might change the schema or data. If it goes wrong, you can restore the pre-deploy copy and run the previous version against compatible data.

**Q:** Why does a restart not lose messages you send during the deploy?

**A:** Telegram keeps unconfirmed updates until the bot polls again, and queued jobs are stored in the database, so the restarted bot picks everything up.

## Go deeper

- [SQLite: Command line shell (.backup, .restore)](https://sqlite.org/cli.html) — backups and more.
- [The Twelve-Factor App](https://12factor.net) — principles behind config in the environment, disposable processes and simple deploys.
