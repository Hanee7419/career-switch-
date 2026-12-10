---
id: 10-03
title: Installing everything the bot needs on a server
minutes: 40
summary: A repeatable install script for an Ubuntu server — Java, ffmpeg, Tesseract with Hindi, the Python downloaders installed system-wide with pipx, whisper.cpp on Arm — plus folder layout, absolute tool paths, automatic security updates and a verification checklist.
keywords: apt install openjdk headless jre ffmpeg tesseract-ocr-hin pipx global PIPX_HOME PIPX_BIN_DIR gallery-dl yt-dlp curl-cffi whisper.cpp arm64 aarch64 ampere folder layout opt var lib absolute paths unattended-upgrades provisioning script
---

You installed tools on your laptop in lesson 00-02. A server needs the same tools — installed so that a **service user** can run them, at **known paths**, and in a way you can **repeat** if you ever rebuild the machine. The goal of this lesson: one script you can run on a fresh Ubuntu VM to get everything ready.

## Server vs laptop differences

- **No desktop** — install "headless" packages (no GUI libraries).
- **A service user** (`reelsbot`, lesson 10-02) — tools must be runnable by it, not only by you.
- **Arm CPU** if you use Oracle's Ampere A1 (lesson 10-06). Everything here works on `aarch64` (64-bit Arm); just make sure you never download an `x86_64` binary by mistake.
- **Repeatable** — write commands into a script instead of typing them once and forgetting.

## The folder layout

```text
/opt/reelsbot/
├── releases/             ← each deployed jar version
├── current.jar → releases/reelsbot-0.3.0.jar
└── whisper.cpp/          ← built binary + models
/var/lib/reelsbot/        ← reelsbot's home: database, cookies, vault copy, temp work
/etc/reelsbot/env         ← secrets and settings (root, 600)
/usr/local/bin/           ← gallery-dl, yt-dlp (installed system-wide by pipx)
```

## The provisioning script

```bash
#!/usr/bin/env bash
# provision.sh — prepare a fresh Ubuntu server for the bot. Safe to re-run.
set -euo pipefail          # stop on any error, on unset variables, and on failures inside pipes

echo "== System packages"
sudo apt-get update
sudo apt-get install -y \
  openjdk-21-jre-headless \
  ffmpeg \
  tesseract-ocr tesseract-ocr-eng tesseract-ocr-hin \
  python3 python3-venv pipx \
  git build-essential cmake \
  sqlite3 jq curl unattended-upgrades

echo "== Service user and folders"
id reelsbot >/dev/null 2>&1 || sudo useradd --system --create-home --home-dir /var/lib/reelsbot --shell /usr/sbin/nologin reelsbot
sudo mkdir -p /opt/reelsbot/releases /etc/reelsbot
sudo chown -R reelsbot:reelsbot /var/lib/reelsbot
sudo chmod 700 /var/lib/reelsbot

echo "== Downloaders, installed system-wide so every user can run them"
sudo PIPX_HOME=/opt/pipx PIPX_BIN_DIR=/usr/local/bin pipx install --force "yt-dlp[default,curl-cffi]"
sudo PIPX_HOME=/opt/pipx PIPX_BIN_DIR=/usr/local/bin pipx install --force gallery-dl

echo "== whisper.cpp"
if [ ! -d /opt/reelsbot/whisper.cpp ]; then
  sudo git clone --depth 1 https://github.com/ggml-org/whisper.cpp.git /opt/reelsbot/whisper.cpp
fi
cd /opt/reelsbot/whisper.cpp
sudo cmake -B build
sudo cmake --build build -j "$(nproc)" --config Release
[ -f models/ggml-small.bin ] || sudo sh ./models/download-ggml-model.sh small

echo "== Versions"
java -version 2>&1 | head -1
ffmpeg -version | head -1
tesseract --version | head -1 && tesseract --list-langs | tail -n +2 | tr '\n' ' ' && echo
/usr/local/bin/yt-dlp --version
/usr/local/bin/gallery-dl --version
/opt/reelsbot/whisper.cpp/build/bin/whisper-cli --help >/dev/null && echo "whisper-cli OK"
echo "Done."
```

Line by line, the important bits:

- **`set -euo pipefail`** — without it, a failed command is silently ignored and the script carries on, leaving a half-configured server. Put it at the top of every script you write.
- **`openjdk-21-jre-headless`** — the server only *runs* Java; it doesn't need the compiler (JDK) because you build the jar on your laptop (lesson 10-07).
- **`id reelsbot || useradd …`** — makes the script **idempotent**: re-running it doesn't fail because the user already exists. (The same idea as your jobs table, applied to servers.)
- **`PIPX_HOME=/opt/pipx PIPX_BIN_DIR=/usr/local/bin`** — installs the downloaders in a shared location instead of one user's home, so the `reelsbot` user (and systemd's restricted environment) can run them from `/usr/local/bin`.
- **`--depth 1`** — download only the latest code, not the whole history.
- **The version checks at the end** — the script verifies its own work.

Keep `provision.sh` in your bot's repository (`deploy/provision.sh`). If the VM is ever lost, you're one command from a working machine.

## Point the bot at absolute paths

In `/etc/reelsbot/env` (or `application-prod.yml`):

```properties
BOT_TOOLS_GALLERYDL=/usr/local/bin/gallery-dl
BOT_TOOLS_YTDLP=/usr/local/bin/yt-dlp
BOT_TOOLS_FFMPEG=/usr/bin/ffmpeg
BOT_TOOLS_TESSERACT=/usr/bin/tesseract
BOT_TOOLS_WHISPERCLI=/opt/reelsbot/whisper.cpp/build/bin/whisper-cli
BOT_WHISPER_MODEL=/opt/reelsbot/whisper.cpp/models/ggml-small.bin
```

(Environment-variable names follow the relaxed-binding rule from lesson 03-03: `bot.tools.whisper-cli` → `BOT_TOOLS_WHISPERCLI`.)

## Automatic security updates

`unattended-upgrades` installs **security** updates for system packages automatically. Enable it:

```bash
sudo dpkg-reconfigure -plow unattended-upgrades     # answer "Yes"
```

The downloaders aren't apt packages, so they need their own updates — a nightly timer (lesson 10-05) runs:

```bash
sudo PIPX_HOME=/opt/pipx PIPX_BIN_DIR=/usr/local/bin pipx upgrade-all
```

## Verify as the bot's user

Tools working for you doesn't mean they work for `reelsbot`. Test as that user:

```bash
sudo -u reelsbot /usr/local/bin/yt-dlp --version
sudo -u reelsbot /usr/bin/tesseract --list-langs
sudo -u reelsbot java -version
```

Any "permission denied" here would have been a mysterious failure inside the bot later.

## Try it

1. Write `provision.sh` from this lesson into your repository under `deploy/`.
2. Test it safely: run it in a throwaway environment — an Ubuntu container (`docker run -it ubuntu:24.04`, then run it without the `sudo` prefixes) or a spare VM. Fix anything that fails.
3. Run it **twice** and confirm the second run succeeds (idempotency).
4. Write the `/etc/reelsbot/env` template with every tool path (no real secrets in the repository — use placeholders like `CHANGE_ME`).
5. Run the "verify as the bot's user" commands and record the output in your lab log.

## Check yourself

**Q:** What does `set -euo pipefail` protect you from?

**A:** It makes the script stop immediately when a command fails (`-e`), when an unset variable is used (`-u`), or when any command in a pipeline fails (`pipefail`) — instead of carrying on and leaving the server half-configured.

**Q:** Why install yt-dlp and gallery-dl with `PIPX_HOME=/opt/pipx PIPX_BIN_DIR=/usr/local/bin`?

**A:** So they're installed in a shared system location runnable by any user, including the `reelsbot` service user and systemd's minimal environment — not hidden in one person's home directory.

**Q:** Why does the server only need a JRE, not a JDK?

**A:** It only runs the already-built jar. Compiling happens on your development machine, so the compiler isn't needed on the server.

**Q:** Why test tools with `sudo -u reelsbot …`?

**A:** Because the bot runs as `reelsbot`. Permissions or paths that work for your user may fail for the service user; testing as that user catches it before the bot does.

## Go deeper

- [Ubuntu Server documentation: Package management](https://documentation.ubuntu.com/server/how-to/software/package-management/) — apt in depth.
- [Ubuntu: Automatic updates](https://documentation.ubuntu.com/server/how-to/software/automatic-updates/) — configuring unattended-upgrades.
- [pipx: Installation and global installs](https://pipx.pypa.io/stable/installation/) — PIPX_HOME and PIPX_BIN_DIR.
