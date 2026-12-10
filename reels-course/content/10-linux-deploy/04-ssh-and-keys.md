---
id: 10-04
title: "SSH and keys: working on a remote machine"
minutes: 35
summary: How SSH works, creating an ed25519 key pair, connecting to your server, a ~/.ssh/config alias, copying files with scp and rsync, host-key warnings, and tunnelling to see the bot's localhost-only health check from your laptop.
keywords: ssh secure shell key pair ed25519 ssh-keygen public key private key authorized_keys ssh config host alias scp rsync known_hosts host key verification tunnel port forwarding -L passphrase ssh-agent
---

**SSH** (Secure Shell) is how you'll control your server: an encrypted terminal session over the network. Every deploy, every log check and every config change goes through it. Set it up properly once and it becomes effortless.

## How SSH authenticates: key pairs

Passwords over the internet get guessed. SSH uses a **key pair** instead:

- A **private key** — stays on your laptop, never shared. Like the physical key to your house.
- A **public key** — copied to the server. Like a lock that only your key opens.

When you connect, the server challenges your laptop to prove it has the private key matching a public key the server trusts — without the private key ever leaving your laptop.

## Create a key

```bash
ssh-keygen -t ed25519 -C "laptop-for-reelsbot" -f ~/.ssh/reelsbot
```

- `-t ed25519` — a modern, fast, secure key type.
- `-C` — a label so you know which key this is.
- `-f` — the file name. You get `~/.ssh/reelsbot` (**private**) and `~/.ssh/reelsbot.pub` (**public**).

It asks for a **passphrase**: use one. It encrypts the private key on disk, so a stolen laptop doesn't mean a stolen server. `ssh-agent` remembers it for your session so you don't type it every time.

```bash
cat ~/.ssh/reelsbot.pub     # this is what you give to the server (safe to share)
```

When you create the Oracle VM (lessons 10-06 and 10-07), you paste this public key into the creation form, and Oracle puts it in the server's `~/.ssh/authorized_keys` for the default user (`ubuntu` on Ubuntu images, `opc` on Oracle Linux).

## Connect

```bash
ssh -i ~/.ssh/reelsbot ubuntu@203.0.113.10
```

The first time, you'll see:

```text
The authenticity of host '203.0.113.10' can't be established.
ED25519 key fingerprint is SHA256:Xx3k…
Are you sure you want to continue connecting (yes/no)?
```

That's the **server's** identity (its host key). Type `yes`; it's stored in `~/.ssh/known_hosts`. If you ever see **"WARNING: REMOTE HOST IDENTIFICATION HAS CHANGED"** later, stop and think: it's expected if you rebuilt the server (remove the old entry with `ssh-keygen -R 203.0.113.10`), but otherwise it could mean someone is intercepting the connection.

## A config alias

Typing `-i ~/.ssh/reelsbot ubuntu@203.0.113.10` gets old. Create `~/.ssh/config`:

```text
Host bot
    HostName 203.0.113.10
    User ubuntu
    IdentityFile ~/.ssh/reelsbot
    ServerAliveInterval 60
```

Now it's just:

```bash
ssh bot
```

`ServerAliveInterval` keeps idle sessions from being dropped by flaky Wi-Fi or mobile hotspots.

## Copying files

```bash
scp target/reelsbot-0.3.0.jar bot:/tmp/                         # one file to the server
scp bot:/var/lib/reelsbot/backups/bot-2026-12-10.db ./          # from the server to here
rsync -avz --progress deploy/ bot:~/deploy/                    # sync a folder, sending only changes
```

`rsync` is smarter than `scp` for folders: it transfers only what changed and can resume.

## Seeing localhost-only services: tunnels

Your bot's health endpoint listens on `127.0.0.1:8081` — deliberately unreachable from the internet (lesson 03-07). To view it from your laptop, open an **SSH tunnel**:

```bash
ssh -L 8081:localhost:8081 bot
```

While that session is open, `http://localhost:8081/actuator/health` on **your laptop** is forwarded through the encrypted SSH connection to the server's localhost port. No ports opened to the world.

> [!tip] One more command, run on the server
> You can also run a single command without an interactive session:
> `ssh bot 'sudo systemctl status reelsbot --no-pager'` — handy in deploy scripts (lesson 10-08).

## Hardening, briefly

Oracle's images already disable password logins and root logins over SSH — check rather than assume:

```bash
sudo sshd -T | grep -E "passwordauthentication|permitrootlogin"
# passwordauthentication no
# permitrootlogin no      (or prohibit-password)
```

Keep only port 22 open for SSH in the cloud firewall (lesson 10-06). Tools like `fail2ban` can block IPs that repeatedly fail to log in; with key-only login it's optional, but it keeps the logs quieter.

## Try it

1. Create the `~/.ssh/reelsbot` key with a passphrase, and look at both files. Which one would you never paste anywhere?
2. Practise locally if you don't have a server yet: install `openssh-server`, add your public key to `~/.ssh/authorized_keys` and `ssh localhost -i ~/.ssh/reelsbot`.
3. Write the `~/.ssh/config` alias (pointing at `localhost` for now, at the Oracle VM later).
4. Use `scp` and `rsync` to copy a folder to `/tmp` via SSH, change one file, and rsync again — note it sends only the change.
5. Run your Spring app locally with Actuator on `127.0.0.1:8081`, then use `ssh -L 9091:localhost:8081 localhost` and open `http://localhost:9091/actuator/health` to see a tunnel at work.

## Check yourself

**Q:** Which half of the key pair goes on the server?

**A:** The public key (`.pub`), added to the server's `~/.ssh/authorized_keys`. The private key never leaves your laptop.

**Q:** Why protect the private key with a passphrase?

**A:** It encrypts the key file on disk, so someone who copies your laptop's files can't use the key without also knowing the passphrase.

**Q:** What does `ssh -L 8081:localhost:8081 bot` do?

**A:** It forwards your laptop's port 8081 through the SSH connection to port 8081 on the server's localhost, letting you reach a localhost-only service without opening it to the internet.

**Q:** When is "REMOTE HOST IDENTIFICATION HAS CHANGED" expected, and when is it a warning sign?

**A:** It's expected after you rebuild or replace the server (new host key). If nothing changed on your side, it could indicate a man-in-the-middle attack, so don't just bypass it.

## Go deeper

- [SSH Academy: ssh-keygen](https://www.ssh.com/academy/ssh/keygen) — key types and options explained.
- [Ubuntu: OpenSSH server](https://documentation.ubuntu.com/server/how-to/security/openssh-server/) — configuration and hardening.
