---
id: 10-02
title: Users, permissions, processes and environment variables
minutes: 40
summary: Why the bot gets its own user, reading and setting file permissions (and what 600, 700 and 755 mean), sudo, processes and signals, environment variables and PATH, and checking which ports are open.
keywords: linux users groups root sudo service user useradd nologin permissions rwx chmod 600 700 755 chown umask processes ps pgrep kill signals sigterm sigkill environment variables export path ss listening ports
---

A server holds secrets (your Telegram token, Dropbox refresh token, Instagram cookies) and runs code that fetches things from the internet. Linux's users and permissions let you **limit the damage** if anything goes wrong. This lesson sets up the bot to run with the least power it needs.

## Users and groups

Every file belongs to a **user** and a **group**, and every running program runs **as** some user. `root` is the all-powerful administrator. Normal users can only touch their own files (and what's explicitly shared).

```bash
whoami                     # who am I?
id                         # my user ID and groups
sudo whoami                # run one command as root → prints "root"
```

`sudo` runs a single command as root, after checking you're allowed. Use it for system changes (installing packages, editing `/etc`), not as a habit.

### A dedicated user for the bot

The bot should **not** run as root, and not as your personal login user. Create a **system user** that exists only to run it:

```bash
sudo useradd --system --create-home --home-dir /var/lib/reelsbot --shell /usr/sbin/nologin reelsbot
```

- `--system` — a service account, not a person.
- `--home-dir /var/lib/reelsbot` — its data directory.
- `--shell /usr/sbin/nologin` — nobody can log in as it.

If the bot is ever tricked into doing something bad (a malicious link, a bug in a downloader), the damage is limited to what `reelsbot` can access — not your SSH keys, not system files.

## Permissions

`ls -l` shows permissions:

```text
-rw------- 1 reelsbot reelsbot  1834 Dec 10 09:12 instagram.cookies.txt
drwx------ 5 reelsbot reelsbot  4096 Dec 10 09:12 vault
-rwxr-xr-x 1 root     root    48213 Dec  1 10:00 /usr/local/bin/yt-dlp
```

Read the first column as: type (`-` file, `d` directory, `l` link), then three groups of `rwx` for the **owner**, the **group**, and **others**:

- `r` read, `w` write, `x` execute (for directories, `x` means "can enter").

### The numbers

Each group is a digit: `r` = 4, `w` = 2, `x` = 1, added up.

| Mode | Means | Use for |
|---|---|---|
| `600` (`rw-------`) | Owner reads/writes; nobody else anything | **Secrets**: env file, cookies, tokens |
| `700` (`rwx------`) | Owner everything; nobody else anything | Private directories (data, vault) |
| `644` (`rw-r--r--`) | Owner writes; everyone reads | Normal config, the jar |
| `755` (`rwxr-xr-x`) | Owner everything; everyone reads and runs | Programs, shared directories |

```bash
sudo chown reelsbot:reelsbot /var/lib/reelsbot/instagram.cookies.txt   # change owner
sudo chmod 600 /var/lib/reelsbot/instagram.cookies.txt                 # owner-only
sudo chmod 700 /var/lib/reelsbot                                       # private data dir
```

> [!warning] The secrets file
> `/etc/reelsbot/env` holds your tokens. Make it `root:root` with mode `600`: systemd (running as root) reads it and passes the values to the bot process, but no other user on the machine can read the file.

## Processes

A **process** is a running program, with an ID (PID).

```bash
ps aux | grep java        # find Java processes (with owner, CPU, memory)
pgrep -af reelsbot        # PIDs and full command lines matching "reelsbot"
top                       # live view
```

### Signals: asking a process to stop

```bash
kill 12345                # send SIGTERM: "please shut down" — the JVM runs shutdown hooks (lesson 02-08)
kill -9 12345             # send SIGKILL: immediate death, no cleanup — last resort
```

Spring's graceful shutdown (lesson 03-06) responds to SIGTERM. That's what `systemctl stop` sends, too. `kill -9` skips all of it, which is why your job design must survive being killed mid-job (Module 11).

## Environment variables

Every process has a set of `NAME=value` variables, inherited from whoever started it:

```bash
env | sort | head          # see them
echo "$PATH"               # one of them
export BOT_OCR_ENGINE=vision   # set for this shell and programs started from it
```

Where variables come from:

| Source | Applies to |
|---|---|
| `export` in a terminal | That shell session only |
| `~/.bashrc` / `~/.profile` | Your future interactive shells |
| `/etc/environment` | All login sessions |
| systemd `Environment=` / `EnvironmentFile=` | That service only — **the right place for the bot** |

### PATH

`PATH` is the list of folders searched for programs, separated by `:`. `which yt-dlp` shows which one would run. A service started by systemd has a **minimal PATH** — the cause of lesson 02-07's "works in my terminal, not in my service". Use absolute paths in the bot's config.

## Which ports are open?

```bash
sudo ss -tlnp
```

Lists programs **listening** for TCP connections (`-t` TCP, `-l` listening, `-n` numeric, `-p` process). On your bot server you'd expect only `sshd` on port 22 publicly, and the bot's Actuator on `127.0.0.1:8081` (localhost-only, lesson 03-07). Anything else listening on `0.0.0.0` deserves a question.

## Try it

1. Create a test system user `botdemo` with no login shell. Create a file owned by it with mode `600`, and try to `cat` it as your normal user (it should fail) and with `sudo` (it works).
2. Practise numeric modes: create files and set `600`, `644`, `755`; check each with `ls -l`.
3. Start a long-running command (`sleep 300 &`), find it with `pgrep`, stop it with `kill`. Start another and stop it with `kill -9`. Write down the difference.
4. Compare `env` output in your terminal with the environment of a process started differently — e.g. run `sudo -u botdemo env` — and note how PATH differs.
5. Run `sudo ss -tlnp` on your machine and identify each listening program.

## Check yourself

**Q:** Why should the bot run as its own system user instead of root?

**A:** To limit damage: if the bot or one of its tools is exploited or misbehaves, it can only access what that user can — not system files, other users' data or your SSH keys.

**Q:** What does mode `600` mean, and what should have it?

**A:** Owner can read and write; group and others have no access. Use it for secrets: the environment file with tokens, the Instagram cookies file.

**Q:** What's the difference between `kill` and `kill -9`?

**A:** `kill` sends SIGTERM, asking the process to shut down cleanly (Java runs shutdown hooks; Spring shuts down gracefully). `kill -9` sends SIGKILL, ending it immediately without cleanup.

**Q:** Where should the bot's environment variables be set on the server?

**A:** In the systemd service definition (`Environment=` or, for secrets, an `EnvironmentFile=` with restricted permissions), so they apply exactly to that service.

## Go deeper

- [Linux Journey: Permissions](https://linuxjourney.com/lesson/file-permissions) — permissions with exercises.
- [Arch Wiki: Users and groups](https://wiki.archlinux.org/title/Users_and_groups) — excellent reference for any distribution.
