---
id: 10-06
title: "Oracle Cloud Always Free: what you get and how to set it up"
minutes: 45
summary: What the Always Free tier includes after the 2026 changes, choosing a home region, creating an Arm VM within the limits, capacity errors, networking and firewalls (and why a polling bot needs no open ports), the idle-reclamation rule, and keeping it free.
keywords: oracle cloud infrastructure oci always free ampere a1 flex ocpu memory 1500 ocpu hours 9000 gb hours 2 ocpu 12 gb amd micro block volume 200 gb outbound data home region mumbai hyderabad out of host capacity vcn subnet security list iptables idle reclamation 20 percent pay as you go budget alerts
---

To run the bot 24/7 without paying, you'll use Oracle Cloud Infrastructure's (OCI) **Always Free** tier: small virtual machines that stay free indefinitely, within limits. This lesson explains exactly what you get, how to create the VM, and the rules that can trip you up.

> [!warning] Limits change — check the official page
> Oracle changed the Always Free Arm allowance in 2026 (described below). Before creating anything, read the current "Always Free Resources" page linked at the end. Numbers here are a guide, not a guarantee.

## What Always Free includes (the parts you care about)

- **Ampere A1 (Arm) compute:** a monthly allowance of **1,500 OCPU-hours and 9,000 GB-hours of memory** — enough to run **2 OCPUs and 12 GB of RAM** continuously (as one VM or split across several). This was **halved in 2026** from the earlier 3,000 / 18,000 (4 OCPUs / 24 GB); instances above the new limit were disabled, so size yours within it.
- **AMD micro VMs:** up to two tiny `VM.Standard.E2.1.Micro` instances (1/8 OCPU, 1 GB RAM each) — too small for Whisper and a JVM together, but fine for experiments.
- **Block storage:** 200 GB total across boot and block volumes.
- **Outbound data transfer:** a generous monthly allowance (10 TB at the time of writing) — far more than a bot uses.

For this bot, **one A1 VM with 2 OCPUs and 12 GB RAM** is plenty: the JVM (~0.5 GB), Whisper `small` (~1 GB while running), ffmpeg and Tesseract all fit, with room for a small local LLM if you want one.

## Sign up and choose a home region

You sign up with an email and a card (used for identity verification; Always Free resources aren't charged). You pick a **home region**, and **Always Free resources are only available in your home region** — this choice is permanent.

For India, the regions are **Mumbai** (`ap-mumbai-1`) and **Hyderabad** (`ap-hyderabad-1`). A nearby region means lower latency when you SSH in. Popular regions sometimes run short of free Arm capacity, which leads to the next point.

## Create the VM

In the OCI Console: **Compute → Instances → Create instance**.

| Setting | Choose |
|---|---|
| Name | `reelsbot` |
| Image | **Canonical Ubuntu** 24.04 (the Arm/aarch64 build is chosen automatically for A1) |
| Shape | **Ampere → VM.Standard.A1.Flex**, **2 OCPUs, 12 GB memory** (stay within Always Free) |
| Networking | Create a new virtual cloud network and public subnet; **assign a public IPv4 address** |
| SSH keys | **Paste your public key** (`~/.ssh/reelsbot.pub` from lesson 10-04) |
| Boot volume | Default size is fine (well within 200 GB) |

Look for the **"Always Free-eligible"** label next to the shape and image before you click **Create**.

> [!tip] What does every other option mean?
> This table is the short version. The next lesson (10-07) goes through the whole Create instance form option by option — what each choice means, what suits the bot, and how to check what you actually picked.

### "Out of host capacity"

A common error when creating A1 instances: the region has no free Arm capacity at that moment. It's not your mistake. Options: try again later (capacity frees up), try a different **availability domain** in the same region if your region has more than one, or start smaller (1 OCPU / 6 GB) and resize later.

## Connect

When the instance shows **Running**, copy its **public IP** and connect:

```bash
ssh -i ~/.ssh/reelsbot ubuntu@<public-ip>     # or add it to ~/.ssh/config as "bot" (lesson 10-04)
```

Then run your `provision.sh` (lesson 10-03).

## Networking and firewalls: two layers

OCI has **two** firewalls in front of your VM:

1. **Cloud level — security lists / network security groups** on the subnet. The default security list allows inbound **SSH (port 22)** and little else.
2. **Inside the VM — iptables rules.** Oracle's Ubuntu images ship with restrictive firewall rules that also allow only SSH.

To expose a port (for a webhook, say), you'd need to open it in **both** places — a classic "I opened the port and it still doesn't work" trap.

> [!bot] In your bot
> With long polling (lesson 04-02), the bot makes only **outgoing** connections. You don't need to open **any** inbound port besides SSH. Leave both firewalls as they are. This is the security win from lesson 01-01 paying off.

## The idle-reclamation rule

Oracle may **reclaim** (stop) Always Free compute instances that look idle. Its documentation describes an instance as idle when, over a **7-day** period, **all** of these are true:

- 95th-percentile **CPU** utilisation below **20%**,
- **network** utilisation below 20%,
- **memory** utilisation below 20% (this one applies to A1 instances).

A personal bot that waits for messages most of the day can look idle by these measures. Ways to handle it:

- **Know it can happen**, and make the bot easy to bring back: `provision.sh`, backups (lesson 11-05) and a simple deploy (lesson 10-08) turn a reclamation into a 20-minute rebuild instead of a disaster.
- Many people **upgrade the account to Pay As You Go**, because reclamation is aimed at free-only accounts (check Oracle's current docs for the exact policy). Always Free resources stay free within their limits on a paid account — but anything **beyond** the limits is then billed. If you do this, set a **budget with alerts** (Billing → Budgets) at a tiny amount so any accidental charge emails you immediately.
- Don't run fake load just to look busy — it's wasteful and against the spirit of the free tier.

## Keep it free

- Use only resources marked **Always Free-eligible**.
- Stay within **2 OCPUs / 12 GB** for A1 in total, and 200 GB of storage.
- Delete experiments you no longer need (unused boot volumes count towards storage).
- Set a budget alert if your account is upgraded.

## Try it

1. Read Oracle's current Always Free Resources page and write the A1 limits, storage and idle rule in your notes in your own words.
2. Create your OCI account (if you haven't), confirm your home region, and create the A1 instance with 2 OCPUs / 12 GB and your SSH public key. If you hit "out of host capacity", note the time and try again later.
3. SSH in, run `uname -m` (expect `aarch64`), `nproc`, `free -h` and `df -h`, and record the results.
4. Check the VM's firewall: `sudo iptables -L INPUT -n --line-numbers`. Find the rule that allows port 22.
5. Run `provision.sh` on the VM and complete the "verify as the bot's user" checks from lesson 10-03.

## Check yourself

**Q:** What Ampere A1 resources does Always Free provide after the 2026 change, and how should you size the bot's VM?

**A:** A monthly allowance of 1,500 OCPU-hours and 9,000 GB-hours, equal to 2 OCPUs and 12 GB of RAM running continuously. One `VM.Standard.A1.Flex` with 2 OCPUs and 12 GB fits exactly within it.

**Q:** Why doesn't the bot need any inbound ports opened?

**A:** It uses long polling, so every connection (Telegram, Instagram, LLM, Dropbox) is outgoing. Only SSH needs to be reachable for you to administer it.

**Q:** Why might a working bot be at risk of reclamation, and how do you prepare for it?

**A:** A mostly-waiting bot can show low CPU, network and memory use over a week, matching Oracle's idle definition. Prepare by making rebuilds easy (provision script, backups, simple deploys); some users upgrade to Pay As You Go with budget alerts.

**Q:** You opened port 8443 in the OCI security list, but connections still fail. Why might that be?

**A:** The VM's own iptables firewall also blocks it. On Oracle's Ubuntu images you must allow the port inside the VM as well as at the cloud level.

## Go deeper

- [OCI: Always Free Resources](https://docs.oracle.com/en-us/iaas/Content/FreeTier/freetier_topic-Always_Free_Resources.htm) — the official, current limits and the idle rule.
- [Oracle Cloud Free Tier](https://www.oracle.com/cloud/free/) — the overview page.
- [OCI: Creating an instance](https://docs.oracle.com/en-us/iaas/Content/Compute/Tasks/launchinginstance.htm) — the console steps in detail.
