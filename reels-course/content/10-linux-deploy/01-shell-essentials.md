---
id: 10-01
title: Linux shell essentials for running a bot
minutes: 40
summary: The Linux file system layout, moving around and handling files, reading logs, finding things, pipes and redirection, editing config files on a server, and checking disk and memory — the 30 commands you'll actually use.
keywords: linux shell bash filesystem hierarchy etc var opt tmp home pwd cd ls cat less head tail -f cp mv rm mkdir find grep pipes redirection stdout stderr 2>&1 nano vim history tab completion man du df free
---

Your bot will live on a Linux server you reach only through a terminal. No file manager, no IDE — just the shell. The good news: you need a fairly small set of commands, and you'll use the same ones every day.

## Where things live

Linux arranges everything under one root, `/`. The folders that matter for a bot:

| Path | Holds | For your bot |
|---|---|---|
| `/home/<user>` | Users' personal files | Your SSH user's home |
| `/etc` | System configuration | `/etc/systemd/system/reelsbot.service`, `/etc/reelsbot/env` |
| `/opt` | Add-on software | `/opt/reelsbot/` — the jar and tools |
| `/var/lib` | Programs' persistent data | `/var/lib/reelsbot/` — database, vault copy |
| `/var/log` | Log files | (systemd's journal holds most logs) |
| `/tmp` | Temporary files, cleared on reboot | Job working folders |
| `/usr/bin`, `/usr/local/bin` | Programs | `java`, `ffmpeg`, `tesseract`, `yt-dlp` |

Knowing this layout means you can guess where things are on *any* Linux machine.

## Moving around

```bash
pwd                      # where am I?
ls -la                   # list everything here, including hidden files, with details
cd /var/lib/reelsbot     # go there (absolute path)
cd ..                    # up one level
cd -                     # back to the previous directory
cd                       # home
```

**Tab completion** is your best friend: type `cd /var/li` and press Tab. Press Tab twice to see options. Press ↑ for previous commands, `Ctrl+R` to search history.

## Handling files

```bash
mkdir -p /opt/reelsbot/releases        # create, including parent folders
cp app.jar /opt/reelsbot/releases/     # copy
mv old.txt new.txt                     # move or rename
rm file.txt                            # delete a file — there is no recycle bin!
rm -r folder/                          # delete a folder and everything in it — double-check first
touch notes.md                         # create an empty file (or update its timestamp)
ln -sfn /opt/reelsbot/releases/reelsbot-0.3.0.jar /opt/reelsbot/current.jar   # symbolic link (lesson 10-07)
```

> [!warning] `rm` is forever
> There's no undo. Before `rm -r`, run `ls` on the same path to see exactly what you're about to delete. Never run `rm -rf` with a variable you haven't checked (`rm -rf $DIR/` with an empty `DIR` means `rm -rf /`).

## Reading files and logs

```bash
cat small-file.txt       # print the whole file
less big-file.log        # scroll: Space/b for pages, /word to search, q to quit
head -n 20 file          # first 20 lines
tail -n 50 file          # last 50 lines
tail -f file             # follow new lines as they're written — Ctrl+C to stop
```

## Finding things

```bash
find /var/lib/reelsbot -name "*.md" -mtime -1     # .md files changed in the last day
grep -rn "Transactional" /var/lib/reelsbot/vault  # search text recursively, with line numbers
grep -i "error" bot.log | tail -20                # case-insensitive, last 20 matches
```

## Pipes and redirection

Programs read **standard input** and write to **standard output** (normal output) and **standard error** (error messages). The shell lets you connect them:

```bash
command > out.txt        # write stdout to a file (overwrite)
command >> out.txt       # append stdout to a file
command 2> err.txt       # write stderr to a file
command > all.txt 2>&1   # both stdout and stderr into one file
command1 | command2      # pipe: command1's output becomes command2's input

journalctl -u reelsbot --since today | grep -i "failed" | wc -l    # how many failures today?
```

That last line is a good example of Unix style: small tools, combined.

## Editing files on a server

You'll edit config files over SSH. **nano** is the friendliest:

```bash
sudo nano /etc/reelsbot/env
```

Shortcuts are shown at the bottom: `Ctrl+O` then Enter saves, `Ctrl+X` exits, `Ctrl+W` searches. (`vim` is everywhere too: press `i` to type, `Esc` then `:wq` to save and quit, `:q!` to quit without saving. Worth learning eventually — it will be on every server you ever touch.)

## Disk, memory and CPU

Small servers run out of things. Check:

```bash
df -h                    # free disk space per file system ("Use%" above ~85% needs attention)
du -sh /var/lib/reelsbot/* | sort -h    # what's using the space
free -h                  # memory and swap
uptime                   # load average: a rough "how busy" over 1, 5 and 15 minutes
top                      # live process view (q to quit); htop is nicer if installed
```

## Getting help

```bash
man tail                 # the manual page (q to quit)
tail --help              # quick summary of options
```

## Try it

1. On your Linux machine, explore `/etc`, `/opt`, `/var/lib` and `/tmp` with `ls -la`. Find one config file in `/etc` and read it with `less`.
2. Create `~/lab/shell-practice`, make three files and a subfolder, move and copy files around, then delete the practice folder (after an `ls`).
3. Run your Spring app with output redirected: `java -jar app.jar > run.log 2>&1 &`, then follow it with `tail -f run.log`. Stop the app afterwards (`kill %1` or find its PID with `pgrep -f app.jar`).
4. Use `grep -rn` to find every place in your bot's source code where `TemporaryFailureException` is thrown.
5. Check `df -h`, `free -h` and `uptime` and write in your notes what each number means for your machine.

## Check yourself

**Q:** Where should the bot's jar, its persistent data, and its config live on a server?

**A:** The jar and tools under `/opt/reelsbot`, persistent data (database, vault copy) under `/var/lib/reelsbot`, and configuration (environment file, service unit) under `/etc`.

**Q:** What does `command > all.txt 2>&1` do?

**A:** It sends standard output to `all.txt` and then redirects standard error to the same place, so both normal output and error messages end up in the file.

**Q:** Why is `tail -f` useful for a bot?

**A:** It shows new log lines as they're written, so you can watch the bot process a post live.

**Q:** Why is `rm -rf $DIR/` dangerous?

**A:** If `DIR` is empty or unset, it becomes `rm -rf /`, which tries to delete the entire system. Always check variables and paths before recursive deletes.

## Go deeper

- [Linux Journey](https://linuxjourney.com) — free, friendly lessons from the command line upwards.
- [The Linux Command Line (free book)](https://linuxcommand.org/tlcl.php) — a thorough, readable introduction.
