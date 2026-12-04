# Brynn Facebook

For my sister.


A fully client-side dashboard for two Meta Business Suite CSV exports. Files are parsed and analyzed in the browser and never uploaded anywhere.

**Inputs**

| File | Export | Filename pattern |
| --- | --- | --- |
| A | Page Activity, daily breakdown | `*_Page_Activity_Daily breakdown_*.csv` |
| B | Content, publish-time summary (lifetime per post) | `*_Content_Publish time_Summary_*.csv` |

Files are recognised by their columns, so you can drop them in either box.

## Features

- **Overview**: impressions, views, viewers (sum of daily), interactions, net follows, earnings, and engagement rate (interactions ÷ impressions).
- **Trends**: daily and weekly charts for five metrics. Spikes and dips are detected with a rolling-median rule and matched to the posts published just before them.
- **Posts**: top and bottom 5 by views, engagement, distribution, saves, shares, follows and earnings, plus a sortable, filterable table. Posts by other Pages that tagged you are flagged and excluded by default.
- **Content insights**: post-type comparison, best weekday and hour, video length vs watch time, and outlier posts.
- **Summary**: rule-based notes (not AI). Each note shows the rule that produced it.
- **History**: every upload is saved in IndexedDB (Dexie) with its raw rows and report. You can reopen, delete, compare two uploads (totals and per-day averages), or open a combined view that dedupes days by Date and posts by Post ID.
- **Export**: PDF report, processed daily/posts CSVs, a print layout, and a JSON backup you can import later.

Data lives only in this browser. Clearing site data erases it, so use **Export backup**.

## Develop

```bash
npm install
npm run dev      # http://localhost:5173
npm test         # vitest; sample-file tests run if ./sample-data has your exports
npm run build
```

To run the tests against your own exports, put both CSVs in `sample-data/` (it is gitignored, so they are never committed).

## Code layout

```
src/lib/      parse.ts (CSV, validation) · metrics.ts (totals, weekly, spikes) · insights.ts (content insights, rule-based summary)
              report.ts (pipeline, merge) · compare.ts · db.ts (Dexie, backup) · export.ts (PDF/CSV)
src/components/  UI only: upload, report sections, history, compare
tests/        totals cross-checked against the raw CSVs, dedupe, swapped files, PDF, backup round-trip
```

## Deploy to GitHub Pages

1. Push this repo to GitHub (branch `main`).
2. In **Settings → Pages**, set **Source** to **GitHub Actions**.
3. Each push to `main` runs `.github/workflows/deploy.yml`, which tests, builds and publishes `dist/`. The build uses a relative base path, so it works at `https://<user>.github.io/<repo>/`.
