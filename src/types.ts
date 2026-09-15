/**
 * Canonical data model for the NYS Statewide Accessibility Dashboard.
 *
 * `dashboard-data.json` is produced at build time by `scripts/generate.mjs`
 * (which merges axe Monitor + SiteImprove scans with the hand-maintained
 * `manual-data.json`). The client only ever reads this shape — no secrets,
 * no API access. See the PRD §4 & §9.
 */

/** Traffic-light status. See PRD §5.1. */
export type Status = 'red' | 'yellow' | 'green';

export const UNATTRIBUTED = 'Unattributed';

/** Display label for sites whose agency sits in no DCT portfolio (`dct: null`). */
export const NO_DCT = 'No DCT assigned';

/**
 * A Deputy Commissioner for Technology and the agencies in their portfolio,
 * from the hand-maintained `data/dct-portfolios.json`. `label` (when set) is
 * the group's chart label, else the agency list is — the portfolio is what's
 * compared, not the person.
 */
export interface DctGroup {
  name: string;
  label: string | null;
  agencies: string[];
}

/** One completed Axe Auditor test run. */
export interface AuditorRun {
  /** Completion date, `YYYY-MM-DD`. */
  date: string;
  /** Accessibility score from the run overview, 0–100 (rounded). */
  score: number;
  /** The run's overview page in Axe Auditor. */
  reportUrl: string;
  /** The Auditor test case the run belongs to. */
  testCase: string;
  /** "Desktop Web", "Mobile Web", … as recorded on the run. */
  assetType: string | null;
}

/** Open-issue counts by axe impact level, from a site's latest axe Monitor run. */
export interface IssueCounts {
  total: number;
  critical: number;
  serious: number;
  moderate: number;
  minor: number;
}

/** axe impact levels, most severe first. */
export type Impact = 'critical' | 'serious' | 'moderate' | 'minor';

/** One of a site's most frequent failing axe rules. */
export interface TopRule {
  /** axe rule id, e.g. "color-contrast". */
  ruleId: string;
  impact: Impact;
  /** Open issues raised by this rule in the run (within the examined sample). */
  count: number;
  /** The rule's one-line description from axe. */
  description: string | null;
  /** Deque University page for the rule. */
  helpUrl: string | null;
  /** True when the rule is an axe best practice rather than a WCAG criterion. */
  bestPractice: boolean;
}

/** One scored site/domain. Scores are 0–100 composites, or null if absent. */
export interface Site {
  /** Bare domain, e.g. "health.ny.gov". Used as the join key across sources. */
  domain: string;
  /** Full canonical URL for linking out. */
  url: string;
  /**
   * Canonical agency name (axe Monitor taxonomy). Sites with no resolvable
   * agency use the literal `UNATTRIBUTED` bucket. See PRD §4.1.
   */
  agency: string;
  /**
   * Name of the DCT whose portfolio covers this site's agency, resolved at
   * generation time (see `data/dct-aliases.json`), or `null` when no DCT
   * covers it (rendered as `NO_DCT`).
   */
  dct: string | null;

  // --- Automated scans (0–100 composite, or null if the tool has no record) ---
  /** axe Monitor (Deque) automated composite score. */
  axeMonitorScore: number | null;
  /** SiteImprove automated composite score. */
  siteImproveScore: number | null;

  // --- Coverage (pages), pulled from the same calls as the scores above ---
  /**
   * axe Monitor: pages actually crawled AND scored in the latest run
   * (`pages.completed`). "Pages tested." Not comparable to SiteImprove's count.
   */
  axeMonitorPagesTested: number | null;
  /**
   * SiteImprove: pages in the site's monitored index (`pages`). "Pages indexed"
   * — the set its DCI is computed across, not a per-run scanned count.
   */
  siteImprovePagesIndexed: number | null;

  // --- Issue profile (axe Monitor, latest completed run) ---
  /**
   * Open issues by severity in the latest run — the run's own totals (open,
   * not needs-review). `null` when the site has no axe Monitor run.
   */
  axeMonitorIssues: IssueCounts | null;
  /**
   * The run's most frequent failing rules (up to ten, by count), built from
   * the run's issue list. `null` when no profile could be built.
   */
  axeMonitorTopRules: TopRule[] | null;
  /**
   * How many of the run's open issues the rule profile examined. Less than
   * `axeMonitorIssues.total` means the profile is a sample (the generator
   * reads at most the first 10,000 issues of a run).
   */
  axeMonitorIssuesExamined: number | null;

  // --- Manual layer (from manual-data.json, merged at build time) ---
  /**
   * Team review / override score (0–100), a human-set number. Competes with
   * `auditorScore` on recency for the site's MANUAL score (see
   * `manualScore()` in status.ts). `null` when the team hasn't scored the site.
   */
  teamScore: number | null;
  /**
   * When the team override was decided (`YYYY-MM-DD` or `YYYY-MM`). A dated
   * override beats an older Auditor score; an undated one yields to any dated
   * Auditor result.
   */
  teamDate: string | null;
  /**
   * Short human rationale for the team's `teamScore` (why they overrode the
   * automated numbers). Surfaced via a note disclosure in the succinct view.
   * `null` when there is no justification text. Distinct from `blocked_note`,
   * which is internal-only and never reaches the client.
   */
  overrideJustification: string | null;
  /** Axe Auditor comprehensive manual-test score. PRD §4.2. */
  auditorScore: number | null;
  /** When the current auditor score's audit completed (`YYYY-MM-DD` or `YYYY-MM`). */
  auditorDate: string | null;
  /** Link to the full manual report, if one exists. */
  auditorReportUrl: string | null;
  /**
   * Every completed Axe Auditor run for this site, oldest first, from
   * `data/auditor-runs.json` mapped through `data/auditor-case-map.json`.
   * Empty when the site has never been audited (or its test case is unmapped).
   */
  auditorRuns: AuditorRun[];
  /** Link to the user-impact / priority-fixes deck, if one exists. */
  auditorDeckUrl: string | null;
  /**
   * Public axe Monitor report link for the site, or `null` when none is
   * available. The axe Monitor Public API exposes no per-site public report
   * URL, so this is currently always null (the UI degrades gracefully).
   */
  monitorReportUrl: string | null;

  /**
   * Team-set: a known blocking issue automation missed. Surfaced as a "blocked"
   * flag badge, but no longer forces status Red — the official score (see
   * status.ts) drives color. A scoreless blocked site reads as "Not scored".
   */
  blocked: boolean;

  /**
   * True when the SAME url appeared in BOTH axe Monitor and SiteImprove.
   * URLs are not supposed to overlap; surfaced as a conflict badge for
   * manual resolution rather than averaged. PRD §4.1.
   */
  conflict: boolean;
}

/** Inclusive rubric ranges (automated score → color). PRD §5.1. */
export interface Rubric {
  /** [min, max] inclusive percent range for red. */
  red: [number, number];
  yellow: [number, number];
  green: [number, number];
}

export interface DashboardMeta {
  /** ISO timestamp the data was generated. Rendered as "last refreshed". */
  generatedAt: string;
  /** Coverage caveat headline number (≈30). PRD §5.4. */
  automatedCoveragePct: number;
  rubric: Rubric;
  /** Human-readable source labels, for the methodology note. */
  sources: string[];
  /** Every DCT on its.ny.gov/dcts, in page order, with their agency tokens. */
  dcts: DctGroup[];
}

/** One monthly capture in the history series. */
export interface HistorySnapshot {
  /** Calendar month, `YYYY-MM`. One snapshot per month. */
  month: string;
  /** ISO timestamp of the capture (or of the last axe run for a backfill). */
  capturedAt: string;
  /**
   * `dashboard` — a real generator run (all sources, the snapshot of record).
   * `axe-monitor-run-history` — backfilled from axe Monitor's per-run history
   * for a month with no dashboard snapshot (automated axe score only).
   */
  source: 'dashboard' | 'axe-monitor-run-history';
}

/** One site's series across every snapshot. */
export interface HistorySite {
  domain: string;
  /** Current agency/DCT (so grouping is consistent across the whole series). */
  agency: string;
  dct: string | null;
  /**
   * Automated score per snapshot, aligned to `History.snapshots` (axe Monitor,
   * else SiteImprove — the same fallback the official score uses); null when
   * the site had no automated score that month.
   */
  automated: (number | null)[];
  /**
   * Open axe Monitor issues per snapshot, aligned to `History.snapshots`;
   * null for months captured before issue counts were recorded.
   */
  issues: (number | null)[];
  /**
   * Manual Axe Auditor audits: one point per completed run (or per new or
   * changed auditor score for sites with no run history). `assetType` is the
   * run's asset ("Desktop Web", "Mobile Web", …) or null when unknown.
   */
  audits: { month: string; score: number; assetType: string | null }[];
}

/**
 * The monthly trend series, compiled at generation time from the committed
 * `data/history/*.json` snapshots. The client never calls an API for this.
 */
export interface History {
  snapshots: HistorySnapshot[];
  sites: HistorySite[];
}

export interface DashboardData {
  meta: DashboardMeta;
  sites: Site[];
  history: History;
}

/**
 * A single `manual-data.json` entry (raw file shape). PRD §4.2.
 *
 * The file is a hand-maintained list under a top-level `manual` key; the team
 * keeps editing it, so every field is optional and may be null. `flag_rating`
 * and `blocked_note` are read from the file but intentionally NOT propagated to
 * the client `Site` (they are internal-only).
 */
export interface ManualEntry {
  /** Bare domain — the join key against the automated sources. */
  domain?: string;
  /** Full URL (informational only; the merge keys on `domain`). */
  url?: string;
  /** Legacy human flag ("Red"/"Yellow"/…). Ignored by the pipeline. */
  flag_rating?: string | null;
  /** Team review / override score (0–100). */
  team_score?: number | null;
  /** Short rationale for the team's score/override. */
  override_justification?: string | null;
  auditor_score?: number | null;
  /**
   * When the Axe Auditor audit was done (`YYYY-MM` or a full date). Pins the
   * audit's point on the trend chart to that month; without it the point lands
   * on the first monthly snapshot that carried the score.
   */
  auditor_date?: string | null;
  auditor_report_url?: string | null;
  auditor_deck_url?: string | null;
  /** `true` when the team flagged a blocker; `null`/absent otherwise. */
  blocked?: boolean | null;
  /** Internal rationale — stored but intentionally NOT surfaced in the UI. */
  blocked_note?: string | null;
}

/** Raw `manual-data.json` document: a `manual` array of entries. */
export interface ManualData {
  manual: ManualEntry[];
}
