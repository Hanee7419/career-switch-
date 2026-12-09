# Switch to 25+ — 13-week interview prep tracker

A one-page tracker for a 13-week switch to a 25+ LPA backend role at a product company:

- **Today** — the day's tasks, a catch-up list for anything missed, and timers for timed sets and machine-coding builds.
- **Plan** — all 13 weeks, day by day.
- **DSA** — NeetCode 150 in Java, with LeetCode, video and Java solution links for every problem (premium-only problems link to free copies on LintCode).
- **Design** — 12 low-level design topics, 13 machine-coding builds with follow-up changes, 22 system design concepts and 9 design problems.
- **Core** — 55 Java, Spring, database and systems topics, one per office break.
- **Job hunt** — application tracker, resume and negotiation checklists, referral message and mock-interview prompts.
- **Mistakes log** — one line for every problem you needed help with.

## Files

- `index.html` — the whole app. No build step.
- `api/progress.js` — Vercel function that saves progress in Upstash Redis.

This folder deploys as its own Vercel project: root directory `switch-25`, framework preset **Other**, no build command.

## Turn on cloud save (free)

Progress always saves in the browser. To sync it between phone and laptop:

1. In the Vercel project, open **Storage** → **Create Database** → **Upstash for Redis** (free plan), or connect an Upstash database you already have, and connect it to this project. This adds `KV_REST_API_URL` and `KV_REST_API_TOKEN`.
2. **Redeploy** (Deployments → ⋯ → Redeploy) so the function picks up the variables.
3. On the site, open **Settings** → **Cloud save**, type the same private sync code on every device and press **Connect**. The newest change wins.

The sync code is never sent as-is: progress is stored under a SHA-256 hash of it. Anyone who knows the code can see your progress, so make it long and personal.
