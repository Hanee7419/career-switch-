# Career Switch — 16-Week Backend Interview Plan

A retro-OS styled, hour-by-hour, 16-week plan to move from a Java/Spring backend role into a backend SDE role at a top product company (Salesforce, Rippling, Razorpay, Databricks, Atlassian).

## What's inside

- **Day plan** — every one of the 112 days as time blocks that fit around a 2–11 PM office job:
  - *Weekdays*: 10:30 AM–1:00 PM — 30-min theory topic (Java, OS, DBMS, networks, microservices, testing, DevOps, distributed systems), then DSA problems and notes.
  - *Saturday*: 10:30 AM–6:30 PM — DSA, the week's learning topics, building, job search.
  - *Sunday*: 10:30 AM–6:30 PM — virtual contest, remaining learning, building, weekly challenge or checkpoint, engineering blog reading (Netflix, Discord, Stripe, Uber, Slack, Dropbox…), planning.
- **16 weeks** — the whole plan by month and week; click any day to open its hourly plan.
- **Jobs & skills** — what current postings at the target companies ask for (researched December 2026, with sources) and where the plan covers each skill.
- **Resources** — every resource used, all free.
- **Progress** — per-week completion and the monthly checkpoint tests. Saves on the device, and syncs across devices with a sync code (see below).

## Run locally

```bash
npm install
npm run dev
```

## Deploy on Vercel

1. Go to [vercel.com/new](https://vercel.com/new) and import this GitHub repository.
2. Vercel detects **Vite** automatically (build: `npm run build`, output: `dist`). Click **Deploy**.
3. Every push to `main` redeploys the site.

### Turn on cloud save (free)

Progress always saves on the device. To sync it across phone and laptop:

1. In the Vercel project, open **Storage** → **Create** → **Upstash for Redis** (free plan) → connect it to this project. This adds `KV_REST_API_URL` and `KV_REST_API_TOKEN`.
2. **Redeploy** (Deployments → ⋯ → Redeploy) so the function picks up the variables.
3. On the site, type the same private **sync code** on every device and press **Connect**. The newest change wins.

The sync code is never sent as-is; the site stores progress under a SHA-256 hash of it. Anyone who knows your code can see your progress, so pick something private.

## Edit the plan

- Daily content: `src/data/plan.ts`
- Theory track (80 topics): `src/data/theory.ts`
- Engineering blog posts: `src/data/reading.ts`
- Hourly time blocks: `src/data/schedule.ts`
- Resources: `src/data/resources.ts`
- Job research: `src/data/jobs.ts`
