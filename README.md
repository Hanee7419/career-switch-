# Career Switch — 16-Week Backend Interview Plan

An hour-by-hour, 16-week plan to move from a Java/Spring backend role into a backend SDE role at a top product company (Salesforce, Rippling, Razorpay, Databricks, Atlassian).

## What's inside

- **Day plan** — every one of the 112 days broken into time blocks (revision, concept, DSA with LeetCode + video links, learn, build, job search). Two modes:
  - *On notice*: 3 hours, 10:30–13:30 on weekdays; learn/build tasks move to the weekend.
  - *Full time*: about 7 hours, 10:00–19:00 with breaks.
- **16 weeks** — the whole plan by month and week; click any day to open its hourly plan.
- **Jobs & skills** — what current postings at the target companies ask for (researched December 2026, with sources) and where the plan covers each skill.
- **Resources** — every resource used, all free.
- **Progress** — per-week completion and the monthly checkpoint tests. Saved in your browser (localStorage).

## Run locally

```bash
npm install
npm run dev
```

## Deploy on Vercel

1. Go to [vercel.com/new](https://vercel.com/new) and import this GitHub repository.
2. Vercel detects **Vite** automatically (build: `npm run build`, output: `dist`). Click **Deploy**.
3. Every push to `main` redeploys the site.

## Edit the plan

- Daily content: `src/data/plan.ts`
- Hourly time blocks: `src/data/schedule.ts`
- Resources: `src/data/resources.ts`
- Job research: `src/data/jobs.ts`
