# NYS Statewide Accessibility Dashboard (Phase 1 / MVP)

A single-screen internal dashboard that presents automated accessibility scan
results across New York State's public-facing sites, rolled up by agency, and
translated into a 🔴🟡🟢 status framework.

Point-in-time **snapshot with manual refresh** — see the [PRD](./accessibility-dashboard-prd.md).

- **Stack:** Vite + TypeScript (no framework), NYSDS web components + design
  tokens via npm, Apache ECharts for charts.
- **Deploy target:** static site on GitHub Pages.
- **Data:** a single, no-secrets `public/dashboard-data.json`, produced at build
  time by `scripts/generate.mjs` from the axe Monitor + SiteImprove APIs and the
  hand-maintained `data/manual-data.json`.

---

## Quick start

```bash
npm install
npm run dev        # local dev server
npm run build      # typecheck + production build → dist/
npm run preview    # serve the production build locally
```

The app renders from `public/dashboard-data.json`. A realistic **synthetic**
dataset is committed so the dashboard is fully functional before live data is
wired. Regenerate real data with `npm run generate` (see below).

---

## Data pipeline

```
[axe Monitor API]  [SiteImprove API]     data/manual-data.json   data/dct-portfolios.json
        \               /                (team/auditor scores,   (hand-maintained DCT
         \             /                  dates, links, blocked)  portfolios)
      scripts/generate.mjs  ── reads .env keys ──────┴──────────────────┘
         · normalize agency (axe Monitor taxonomy)
         · detect URL conflicts → flag
         · resolve manual score (newest dated: team override vs. Axe Auditor)
         · resolve automated score (axe Monitor, else SiteImprove)
         · merge manual layer (blocked_note NEVER shipped)
         · stamp each site's DCT from data/dct-portfolios.json
                     |
              public/dashboard-data.json  ──►  committed → GitHub Pages
```

- **Keys never reach the client.** `.env` is read only by `generate.mjs`. Only
  the derived, secret-free JSON is published. `.env` is gitignored.
- **Monthly by automation.** The `Monthly data snapshot` workflow
  (`.github/workflows/monthly-snapshot.yml`) runs on the first of each month,
  pulls both sources, writes that month's snapshot to `data/history/`, and opens
  a pull request. Merging it publishes the refresh. You can also run it by hand
  from the Actions tab, or run `npm run generate` locally with keys in `.env`.

### DCT portfolios

Every agency is served by a Deputy Commissioner for Technology (DCT). Portfolios
are hand-maintained in `data/dct-portfolios.json` — the only source of DCT
grouping. Each portfolio lists a `dct` name, an optional `label` for the chart,
the dashboard `agencies` it owns (matched case-insensitively), and an optional
`domains` list for per-site exceptions. An agency claimed by two portfolios goes
to the first one in the file (logged); a `domains` entry beats the agency
mapping; agencies that match no scanned site are logged and kept, so the file
can name a member before its first scan. The public page at
https://its.ny.gov/dcts is **not** scraped at build time — its markup drifted
and produced wrong groupings. To edit a portfolio, change `agencies` (or
`domains`) in `data/dct-portfolios.json`, then regenerate. A site's history
always travels with it: moving an agency to a different portfolio moves that
agency's whole trend series along with it, since history is grouped by each
site's current portfolio.

Review the file against the public page with `npm run generate:dcts`, which
fetches https://its.ny.gov/dcts and prints a diff — DCTs on one side only, page
tokens missing from the file, and file agencies not on the page — using
`data/dct-aliases.json` to translate page tokens. It never writes; edit
`data/dct-portfolios.json` by hand based on what it reports.

The rollup chart groups by DCT portfolio by default, labeling each bar with the
portfolio's agencies rather than the DCT's name. Agencies outside every
portfolio show as **No DCT assigned**.

### Portfolio deep links

Add `?dct=Name` to the dashboard address to open straight into one DCT's
portfolio: a summary strip (sites by status, sites with a manual audit, pages
tested, open issues, month-over-month change, the portfolio's most frequent
failing rules), the rollup chart scoped to it (one bar, or its agencies under
agency grouping, with a link back to the full comparison), the site table
filtered to it, and the trend scoped to it. A surname is enough when it is
unambiguous (`?dct=shelton`); `?dct=none` opens the "No DCT assigned" bucket. The table filters read the address on load and
write it back as they change (`?dct=…&agency=…&status=…`, plus `?full` for the
advanced table), so any view can be copied and shared.

### Open issues and the issue profile

axe Monitor's run object carries open-issue counts by severity (critical,
serious, moderate, minor), and its issues endpoint lists every open issue with
its rule id. The generator keeps the counts for every site and builds a
**rule profile** per site (the ten most frequent failing rules) from the run's
issue list, reading at most the first 10,000 issues of a run and recording how
many it examined. Raw issue pages are never cached; the per-run aggregate is,
keyed by run, so a completed run is never re-read.

On the page, the **Issues** column shows the open count with the critical +
serious share; selecting it opens the site's issue profile (severity breakdown,
issues per page tested, top rules with fix guidance, manual audit history, and
a request-a-test action). The portfolio strip aggregates the same data.

### Request an accessibility test

The portfolio strip, every issue profile, and a line under the statewide
snapshot carry a "Request an accessibility test" action. It opens a short
dialog (what a manual test covers, what to include in the request) and hands
off to the ITS request form, https://on.ny.gov/a11ytest (a constant in
`src/config.ts`).

### Monthly history and the trend chart

Each successful generator run writes `data/history/<YYYY-MM>.json`, the
snapshot of record for that month (every site's automated, auditor, and team
scores). Those committed files are the only input to the **Monthly trend**
chart: the generator compiles them into a `history` block inside
`dashboard-data.json`, so the page never calls an API. Months before the first
snapshot are backfilled from axe Monitor's per-run history (automated scores
only). Manual audits come from `data/auditor-runs.json`, a captured export of
every Axe Auditor test run, mapped to production domains through
`data/auditor-case-map.json`; the chart plots one point per completed run. A dashboard snapshot always wins over a backfilled month, and the
generator refuses to write a snapshot when either source returned nothing, so
an outage can't become a month's record. See `data/DATA.md`.

### Live data (wired)

`scripts/generate.mjs` is wired to the real APIs (verified against live data,
2026-07):

- **axe Monitor** (authoritative for agency + score). Auth `X-API-Key`. Traversal
  `/scans` (→ Scan Groups = agency) → `/scans/{id}/runs` (→ latest completed
  run's `score`, `issues` by severity, `pages.completed`) →
  `/scans/{id}/runs/{run}/pages` (→ `domainUrl`) →
  `/scans/{id}/runs/{run}/issues` (→ rule profile). The `score` is a
  **0–1 ratio** and is scaled ×100.
- **SiteImprove** (second coverage source). HTTP Basic (email : API key).
  `/sites` → per-site `/sites/{id}/dci/overview`, reading the accessibility DCI
  (`a11y.total`, 0–100).

**Environment (`.env`, gitignored):**

| Value | Variable(s) accepted |
|---|---|
| axe Monitor base URL (incl. `/monitor-public-api/v1`) | `AXE_MONITOR_API_BASE` or `AXE_MONITOR_API_URL` |
| axe Monitor API key | `AXE_MONITOR_API_KEY` |
| SiteImprove base URL (defaults to US `api.siteimprove.com/v2`) | `SITEIMPROVE_API_BASE` or `SITEIMPROVE_API_URL` |
| SiteImprove account email | `SITEIMPROVE_API_USER` |
| SiteImprove API key | `SITEIMPROVE_API_KEY` |

Check what's set (booleans only, never values): `npm run generate:check-env`.

**Run it:**

```bash
npm run generate            # pull live data → public/dashboard-data.json + data/history/<month>.json
npm run generate:refresh    # ignore cache, force a fresh pull
npm run generate:offline    # rebuild from cache only, no network (never writes a snapshot)
npm run generate:dcts       # print a diff of data/dct-portfolios.json against its.ny.gov/dcts (never writes)
npm run generate -- --snapshot-month=2026-08   # record this pull as August's snapshot
npm run generate -- --no-snapshot              # live pull without recording a monthly snapshot
```

`--no-snapshot` is for a mid-month refresh (a new field, a data fix) that must
not become the month's capture of record.

`--snapshot-month` is for a capture taken a few days into a month that really
holds the previous month's numbers: the snapshot and the dashboard are dated
noon UTC on that month's last day, and the snapshot file notes the real
capture time.

If a source's credentials are missing the script warns, skips that source, and
will **not** clobber existing good data with an empty file. The axe Reports /
Axe Developer Hub API is **not** used (it's Git-commit-keyed CI data with no
domain, agency, or score — wrong shape for this dashboard).

### Response cache (avoids hammering the rate-limited APIs)

Every successful GET is cached under `scripts/.cache/` (gitignored), keyed by URL
+ pagination — **never** by auth headers, which are never stored. This makes a
pull **resumable**: axe Monitor rate-limits aggressively (HTTP 429), and the
script retries with backoff, but anything already fetched is served from cache on
the next run so you only re-fetch the gaps. Cache TTL defaults to 24h
(`CACHE_TTL_HOURS` env to change); `--refresh` bypasses reads, `--offline` uses
cache only.

### Known data-quality caveats (from the first live pull)

- **Agency attribution:** axe Monitor Scan Groups mix real agency names (`ITS`)
  with functional tags (`👐 Non-auth Domains`). The script prefers an
  alphanumeric group name over a symbol-prefixed tag, but a **team-confirmed
  group→agency map** will be needed to get attribution fully right (many scans
  are multi-group). Until then, expect a sizable **Unattributed** bucket.
- **SiteImprove scope:** the sites list includes dev/staging domains
  (`*.acquia-sites.com`, `*.acsitefactory.com`). Filtering to production
  public-facing sites is a follow-up.
- **Score scales:** axe `score` is 0–1 (scaled ×100); SiteImprove DCI is already
  0–100. Both confirmed against live payloads.

### `data/manual-data.json`

Hand-edited by the team, keyed by bare domain. Fields per entry:
`team_score`, `team_date`, `override_justification`, `auditor_score`,
`auditor_date`, `auditor_report_url`, `auditor_deck_url`, `blocked`,
`blocked_note`. **`blocked_note` is internal-only and is never surfaced in the
UI** (stored for team rationale, stripped at generation time). `team_date` and
`auditor_date` (`YYYY-MM` or a full date) each place their score on the trend
chart in the month it was set, and decide which one wins the site's manual
score: the newest dated result between the two, with an undated team override
yielding to any dated Auditor score (see "Scoring & status logic" below).

---

## Scoring & status logic

Single source of truth: [`src/status.ts`](./src/status.ts).

| Status | Automated score |
|--------|-----------------|
| 🔴 Red | 0–40% |
| 🟡 Yellow | 41–79% |
| 🟢 Green | 80–100% |

Every site carries up to two scores, shown side by side and never blended:

- **Manual** (`manualScore()`) — the newest dated result between the team
  override (`team_score` + `team_date`) and the latest Axe Auditor score. An
  undated team override yields to any dated Auditor score; if neither side is
  dated, the team override wins. Only the latest Auditor score is displayed: a
  hand-entered `auditor_score` in `manual-data.json` is kept only while its
  `auditor_date` is at least as recent as the latest completed desktop run in
  `data/auditor-runs.json`, otherwise the run replaces it (an undated manual
  score counts as older).
- **Automated** (`automatedScore()`) — axe Monitor, else SiteImprove. Pages
  tested and open issues belong to this side.

**Status is automated-only.** Red/yellow/green, the summary pie, the portfolio
rollups, and the table badge all come from the automated score through the
rubric above. Manual scores inform but do not color — a manual audit ages, so a
nine-month-old result says little about a site today. A site with no automated
score is **Not scored**, whatever its manual score. `blocked` no longer forces
Red; it displays as a separate flag alongside whatever score(s) the site has.

**Conflict badge:** if the same URL appears in both scanning tools, it's
flagged rather than averaged.

## The 30% caveat

Automated testing catches ~30% of accessibility issues. This is reinforced in
four places so it can't be screenshotted away: the persistent header banner, the
summary hero card, the chart subtitle, and the table caption + column labels. A
green score means "no automated blockers detected," never "accessible." Full
explanation lives in the in-app **methodology** dialog.

---

## Deployment (GitHub Pages)

`/.github/workflows/deploy.yml` builds and publishes `dist/` on every push to
`main` (and via manual dispatch). Enable Pages → "GitHub Actions" in repo
settings. `vite.config.ts` uses a relative `base` so it works from any
`https://<org>.github.io/<repo>/` path.

Or deploy manually: `npm run deploy` (uses `gh-pages` to push `dist/`).

---

## Fonts licensing

`assets/fonts/` contains the official NYSDS web fonts (Proxima Nova, D Sari),
which are licensed for New York State use. They are served here the same way
every ny.gov site serves them. Don't reuse them outside a New York State
project.

---

## Project structure

```
scripts/generate.mjs          build-time data generator (touches secrets)
data/manual-data.json         hand-maintained manual layer (source)
public/dashboard-data.json    generated, no-secrets dataset the client reads
src/
  types.ts                    canonical data model
  status.ts                   pure status/rollup logic (manual/automated scores, rubric, conflict)
  tokens.ts                   status → NYSDS color token mapping (locks ECharts to rubric)
  data.ts / format.ts         data loading + formatting helpers
  methodology.ts              the "how to read this" dialog (30% caveat)
  components/
    header.ts                 title + persistent banner + last-refreshed
    summary.ts                statewide hero + donut
    agencyRollup.ts           sortable horizontal stacked-bar league table
    siteTable.ts              filterable site-level table
  app.css                     token-only styling (no ad-hoc values)
```

## Out of scope (Phase 1)

Page-level drill-down, historical trend, remediation cost estimation, live API
polling, auth, and PDF accessibility data — see PRD §2 and §10 (fast-follow).
