import { NO_DCT, type DashboardData, type Site, type Status } from '../types';
import {
  automatedScore,
  dctKey,
  highIssues,
  manualScore,
  scoreSourceName,
  siteCoverage,
  siteStatus,
  type AutomatedSource,
  type ManualScore,
  type ManualSource,
  type ScoreSource,
} from '../status';
import { buildSitesCsv } from '../csv';
import {
  statusIntent,
  statusShort,
  statusLabel,
  formatScore,
  formatCount,
  formatMonth,
  esc,
  safeHref,
} from '../format';
import { openSiteDetail } from './siteDetail';

/**
 * Site-level table (PRD §6.4). Every mode splits a site's two scores into two
 * column groups that are never blended:
 *
 *  - MANUAL: a person's verdict (Axe Auditor or a team override) and when it
 *    was made. It ages, so it informs but never colors the status.
 *  - AUTOMATED: the monthly scanner (axe Monitor, else SiteImprove), the pages
 *    behind it, and the open issues it found. The status badge follows this
 *    score, so a team remediating month to month watches it move.
 *
 * Two modes:
 *
 *  - 'succinct' (default): Domain | Agency | DCT | Manual score | Manual source |
 *    Automated score | Automated source | Pages tested | Open issues | Status.
 *    The manual source cell carries that source's affordances (a team rationale
 *    tooltip, the Auditor report/deck links).
 *  - 'full' (the `?full` advanced view): the same two groups with every raw
 *    signal behind them, plus issue counts, status chip, flags, and report
 *    links. Never renders notes (overrideJustification / blocked_note).
 *
 * Built on nys-table (native <table> in its slot) for NYSDS styling + built-in
 * column sorting. Filterable by DCT, agency, and status.
 */
export type TableMode = 'succinct' | 'full';
export type StatusFilter = 'all' | Status | 'unknown' | 'blocked';

/** The three table filters. `'all'` clears a dimension. */
export interface SiteFilters {
  /** A DCT name, `NO_DCT`, or `'all'`. */
  dct: string;
  /** An agency name or `'all'`. */
  agency: string;
  status: StatusFilter;
}

/**
 * "Opens in new tab" affordance appended to external links. The icon itself
 * carries the announcement — role="img" + aria-label — so it contributes
 * "opens in new tab" to each link's accessible name. focusable="false" keeps
 * it out of the tab order.
 */
const EXTERNAL_ICON =
  '<svg class="external-icon" viewBox="0 0 24 24" width="16" height="16" role="img" aria-label="opens in new tab" focusable="false"><path d="M19 19H5V5h7V3H5c-1.11 0-2 .9-2 2v14c0 1.1.89 2 2 2h14c1.1 0 2-.9 2-2v-7h-2v7zM14 3v2h3.59l-9.83 9.83 1.41 1.41L19 6.41V10h2V3h-7z" fill="currentColor"/></svg>';

/** Controller returned by renderSiteTable, for driving the filters externally. */
export interface SiteTableController {
  /** Set the filters programmatically (e.g. from a rollup-chart click). */
  applyFilters(filters: SiteFilters): void;
  /** The filters currently applied. */
  getFilters(): SiteFilters;
}

export interface SiteTableOptions {
  mode?: TableMode;
  /** Filters to start with (from the URL). Defaults to everything. */
  initialFilters?: SiteFilters;
  /** Called after every filter change, from the selects or `applyFilters`. */
  onChange?: (filters: SiteFilters) => void;
}

export function renderSiteTable(
  root: HTMLElement,
  data: DashboardData,
  opts: SiteTableOptions = {},
): SiteTableController {
  const mode: TableMode = opts.mode ?? 'succinct';
  const { rubric } = data.meta;

  const agencies = [...new Set(data.sites.map((s) => s.agency))].sort((a, b) =>
    a.localeCompare(b),
  );
  // DCTs in page order (its.ny.gov lists them by surname), then the no-DCT
  // bucket last — only DCTs that actually cover a site are offered.
  const presentDcts = new Set(data.sites.map(dctKey));
  const dcts = data.meta.dcts.map((d) => d.name).filter((n) => presentDcts.has(n));
  if (presentDcts.has(NO_DCT)) dcts.push(NO_DCT);

  // A downloadable CSV of the WHOLE dataset (every site, every column) — a
  // structured, screen-reader- and analysis-friendly alternative to the charts.
  // A real <a download> (href built once) so it works with keyboard and
  // right-click "Save link as" without a click handler.
  const csvUrl = URL.createObjectURL(
    // Lead with a UTF-8 BOM so Excel opens accented agency names correctly.
    new Blob(['\uFEFF' + buildSitesCsv(data)], { type: 'text/csv;charset=utf-8' }),
  );

  // Status options: succinct drops blocked/conflict (they aren't scores); full
  // keeps them because it surfaces the flag badges alongside the number.
  // The color dots make an active status filter stand out in the select.
  const statusOptions =
    mode === 'full'
      ? `
        <option value="red" label="Red 🔴"></option>
        <option value="yellow" label="Yellow 🟡"></option>
        <option value="green" label="Green 🟢"></option>
        <option value="blocked" label="Blocked"></option>
        <option value="unknown" label="Not scored"></option>`
      : `
        <option value="red" label="Red 🔴"></option>
        <option value="yellow" label="Yellow 🟡"></option>
        <option value="green" label="Green 🟢"></option>
        <option value="unknown" label="Not scored"></option>`;

  const initial = opts.initialFilters ?? { dct: 'all', agency: 'all', status: 'all' };

  root.innerHTML = `
    <h2 id="site-table-heading" class="section-heading">All sites</h2>

    <div class="table-filters">
      <nys-select id="filter-dct" label="Filter by DCT" width="lg" value="${esc(initial.dct)}">
        <option value="all" label="All DCTs"></option>
        ${dcts.map((d) => `<option value="${esc(d)}" label="${esc(d)}"></option>`).join('')}
      </nys-select>
      <nys-select id="filter-agency" label="Filter by agency" width="lg" value="${esc(initial.agency)}">
        <option value="all" label="All agencies"></option>
        ${agencies.map((a) => `<option value="${esc(a)}" label="${esc(a)}"></option>`).join('')}
      </nys-select>
      <nys-select id="filter-status" label="Filter by status" width="md" value="${esc(initial.status)}">
        <option value="all" label="All statuses"></option>
        ${statusOptions}
      </nys-select>
      <nys-button
        id="filter-reset"
        class="filter-reset"
        label="Reset filters"
        variant="ghost"
        size="sm"
        prefixIcon="refresh"
      ></nys-button>
      <p id="table-count" class="table-count" aria-live="polite"></p>
      <a class="table-download" href="${csvUrl}" download="nys-accessibility-dashboard.csv">
        Download full data set (CSV)
      </a>
    </div>

    ${caveatLine(mode, data.meta.automatedCoveragePct)}

    <div class="table-scroll">
    <nys-table id="sites-nys-table" data-mode="${mode}" sortable striped>
      <table>
        <caption class="visually-hidden">${caption(mode)}</caption>
        <thead>
          <tr>${headerCells(mode)}</tr>
        </thead>
        <tbody id="sites-tbody"></tbody>
      </table>
    </nys-table>
    </div>
  `;

  const tbody = root.querySelector<HTMLTableSectionElement>('#sites-tbody')!;
  const countEl = root.querySelector<HTMLParagraphElement>('#table-count')!;
  let dctFilter = initial.dct;
  let agencyFilter = initial.agency;
  let statusFilter: StatusFilter = initial.status;

  const rows = data.sites
    .map((site) => ({ site, status: siteStatus(site, rubric) }))
    .sort((a, b) => a.site.domain.localeCompare(b.site.domain));
  const siteByDomain = new Map(data.sites.map((s) => [s.domain, s]));

  // The Issues cell is a button that opens the site's issue profile; one
  // delegated listener covers every row, including rows drawn later.
  tbody.addEventListener('click', (e) => {
    const btn = (e.target as HTMLElement).closest<HTMLElement>('[data-issues-for]');
    const site = btn && siteByDomain.get(btn.dataset.issuesFor ?? '');
    if (site) openSiteDetail(site, data);
  });

  function matches(site: Site, status: Status | 'unknown'): boolean {
    if (dctFilter !== 'all' && dctKey(site) !== dctFilter) return false;
    if (agencyFilter !== 'all' && site.agency !== agencyFilter) return false;
    switch (statusFilter) {
      case 'all':
        return true;
      case 'blocked':
        return site.blocked;
      default:
        return status === statusFilter;
    }
  }

  const rowHtml = mode === 'full' ? fullRowHtml : succinctRowHtml;

  const columnCount = mode === 'full' ? 19 : 10;

  function draw(): void {
    const visible = rows.filter((r) => matches(r.site, r.status));
    tbody.innerHTML = visible.length
      ? visible.map((r, i) => rowHtml(r.site, r.status, i)).join('')
      : `<tr><td colspan="${columnCount}" class="table-empty">No sites match these filters.</td></tr>`;
    countEl.textContent = `Showing ${visible.length} of ${rows.length} sites`;
  }

  function getFilters(): SiteFilters {
    return { dct: dctFilter, agency: agencyFilter, status: statusFilter };
  }

  function changed(): void {
    draw();
    opts.onChange?.(getFilters());
  }

  draw();

  // nys-select reads its `value` attribute before the options are slotted, so
  // an initial filter from the URL only shows once the property is set on the
  // upgraded element.
  void customElements.whenDefined('nys-select').then(() => {
    syncSelect('#filter-dct', dctFilter);
    syncSelect('#filter-agency', agencyFilter);
    syncSelect('#filter-status', statusFilter);
  });

  root
    .querySelector('#filter-dct')
    ?.addEventListener('nys-change', (e: Event) => {
      dctFilter = (e as CustomEvent<{ value: string }>).detail?.value ?? 'all';
      changed();
    });
  root
    .querySelector('#filter-agency')
    ?.addEventListener('nys-change', (e: Event) => {
      agencyFilter = (e as CustomEvent<{ value: string }>).detail?.value ?? 'all';
      changed();
    });
  root
    .querySelector('#filter-status')
    ?.addEventListener('nys-change', (e: Event) => {
      statusFilter =
        ((e as CustomEvent<{ value: string }>).detail?.value as StatusFilter) ?? 'all';
      changed();
    });

  // Reset button → clear every filter back to "all".
  root
    .querySelector('#filter-reset')
    ?.addEventListener('nys-click', () =>
      applyFilters({ dct: 'all', agency: 'all', status: 'all' }),
    );

  // Keep an nys-select's displayed value in sync when we set filters in code.
  function syncSelect(id: string, value: string): void {
    const el = root.querySelector(id) as (HTMLElement & { value?: string }) | null;
    if (!el) return;
    el.setAttribute('value', value);
    el.value = value;
  }

  // Hoisted so the reset listener above can call it. Also the public API.
  function applyFilters({ dct, agency, status }: SiteFilters): void {
    dctFilter = dct;
    agencyFilter = agency;
    statusFilter = status;
    syncSelect('#filter-dct', dct);
    syncSelect('#filter-agency', agency);
    syncSelect('#filter-status', status);
    changed();
  }

  return { applyFilters, getFilters };
}

/* -------------------------------------------------------------------------- */
/* Shared shell helpers                                                        */
/* -------------------------------------------------------------------------- */

/**
 * The status badge shared by BOTH table modes, so the succinct and `?full`
 * views always render the automated status identically. Strong fill (the
 * updated badge design) + an intent icon (a shape cue beyond color — WCAG
 * 1.4.1) + the visible color label, with the meaning ("Needs urgent
 * attention") appended for screen readers via srText.
 */
function statusBadge(status: Status | 'unknown'): string {
  return `<nys-badge
      size="sm"
      strong
      intent="${statusIntent(status)}"
      label="${statusShort(status)}"
      prefixIcon
      srText="${esc(statusLabel(status))}"
    ></nys-badge>`;
}

/** DCT name, or a muted placeholder when no DCT portfolio covers the agency. */
function dctCell(site: Site): string {
  return site.dct ? esc(site.dct) : `<span class="muted">${NO_DCT}</span>`;
}

/** Placeholder for a cell the site has no value for. */
const BLANK = '<span class="muted">—</span>';

/**
 * The table's accessible summary. It names the two column groups, because the
 * grouping is otherwise carried by a border band that only sighted users see.
 */
function caption(mode: TableMode): string {
  const manualCols =
    mode === 'full'
      ? 'manual score, manual source, manual date, Axe Auditor, and team override'
      : 'manual score and manual source';
  const automatedCols =
    mode === 'full'
      ? 'automated score, automated source, axe Monitor, SiteImprove, pages tested, pages indexed, open issues, and critical plus serious'
      : 'automated score, automated source, pages tested, and open issues';
  const lead =
    mode === 'full'
      ? 'All scanned sites with agency, DCT, every manual and automated signal, status, flags, and report links.'
      : 'All sites with agency, DCT, a manual score, an automated score, and the pages and issues behind it.';
  return `${lead} Scores come in two groups that are never blended: the manual columns (${manualCols}) are a person’s audit, and the automated columns (${automatedCols}) are the monthly scanner. Status reflects the automated score.`;
}

/** Pages-tested cell: the pages the automated score rests on, with its kind. */
function coverageCell(site: Site): string {
  const cov = siteCoverage(site);
  if (!cov) return BLANK;
  return `${formatCount(cov.pages)} <span class="muted">${cov.kind}</span>`;
}

/**
 * Issues cell: total open issues with the critical + serious share, as a
 * button that opens the site's issue profile. Nothing for sites axe Monitor
 * has not run.
 */
function issuesCell(site: Site): string {
  const c = site.axeMonitorIssues;
  if (!c) return BLANK;
  const high = highIssues(c) ?? 0;
  return `<button
      type="button"
      class="issues-btn"
      data-issues-for="${esc(site.domain)}"
      aria-label="Issue profile for ${esc(site.domain)}: ${formatCount(c.total)} open issues, ${formatCount(high)} critical or serious"
    >${formatCount(c.total)}${high ? ` <span class="issues-btn__high">${formatCount(high)} high</span>` : ''}</button>`;
}

/**
 * Manual score cell: the value, with the month it was decided on a muted
 * second line. Only the latest Auditor result ever reaches here.
 */
function manualScoreCell(manual: ManualScore): string {
  if (manual.value === null) return BLANK;
  const date = manual.date
    ? `<span class="score-date">${esc(formatMonth(manual.date))}</span>`
    : '';
  return `${formatScore(manual.value)}${date}`;
}

/** Source name, banded by group so manual and automated read apart. */
function sourceChip(source: ScoreSource): string {
  if (!source) return BLANK;
  const group = source === 'team' || source === 'auditor' ? 'manual' : 'automated';
  return `<span class="source source--${group}">${esc(scoreSourceName(source))}</span>`;
}

function caveatLine(mode: TableMode, coveragePct: number): string {
  if (mode === 'full') {
    return `
    <p class="caveat-line caveat-line--table">
      <span aria-hidden="true">⚠</span>
      <strong>Manual</strong> columns carry a person’s score — the newer of the latest Axe Auditor
      result and a team override. <strong>Automated</strong> columns carry the monthly scanner
      (axe Monitor, else SiteImprove, ~${coveragePct}% of issues) with the pages and issues behind it.
      Status color follows the <strong>automated score</strong> only; a <strong>blocked</strong> flag
      marks a site that could not be scanned or scored (counted as Not scored).
    </p>`;
  }
  return `
    <p class="caveat-line caveat-line--table">
      <span aria-hidden="true">⚠</span>
      <strong>Manual score</strong> is a person’s verdict — the newer of the latest Axe Auditor result
      and a team override — with the month it was made; its source cell holds the rationale or the report.
      <strong>Automated score</strong> is the monthly scanner (~${coveragePct}% of issues), with the
      pages tested and open issues behind it (select a count for the site’s profile).
      <strong>Status</strong> follows the automated score.
    </p>`;
}

function headerCells(mode: TableMode): string {
  if (mode === 'full') {
    return `
      <th scope="col">Domain</th>
      <th scope="col">Agency</th>
      <th scope="col">DCT</th>
      <th scope="col" class="group-start" style="text-align:right">Manual score</th>
      <th scope="col">Manual source</th>
      <th scope="col">Manual date</th>
      <th scope="col" style="text-align:right">Axe Auditor<span class="visually-hidden"> (manual)</span></th>
      <th scope="col" style="text-align:right">Team override<span class="visually-hidden"> (manual)</span></th>
      <th scope="col" class="group-start" style="text-align:right">Automated score</th>
      <th scope="col">Automated source</th>
      <th scope="col" style="text-align:right">axe Monitor<span class="visually-hidden"> (automated)</span></th>
      <th scope="col" style="text-align:right">SiteImprove<span class="visually-hidden"> (automated)</span></th>
      <th scope="col" style="text-align:right">Pages tested<span class="visually-hidden"> (axe Monitor)</span></th>
      <th scope="col" style="text-align:right">Pages indexed<span class="visually-hidden"> (SiteImprove)</span></th>
      <th scope="col" style="text-align:right">Open issues<span class="visually-hidden"> (axe Monitor)</span></th>
      <th scope="col" style="text-align:right">Critical + serious</th>
      <th scope="col" class="group-start">Status<span class="visually-hidden"> (from the automated score)</span></th>
      <th scope="col">Flags</th>
      <th scope="col">Reports</th>`;
  }
  return `
      <th scope="col">Domain</th>
      <th scope="col">Agency</th>
      <th scope="col">DCT</th>
      <th scope="col" class="group-start" style="text-align:right">Manual score</th>
      <th scope="col">Manual source</th>
      <th scope="col" class="group-start" style="text-align:right">Automated score</th>
      <th scope="col">Automated source</th>
      <th scope="col" style="text-align:right">Pages tested<span class="visually-hidden"> (behind the automated score)</span></th>
      <th scope="col" style="text-align:right">Open issues<span class="visually-hidden"> (axe Monitor)</span></th>
      <th scope="col" class="group-start">Status<span class="visually-hidden"> (from the automated score)</span></th>`;
}

/* -------------------------------------------------------------------------- */
/* Succinct mode                                                              */
/* -------------------------------------------------------------------------- */

/** Icon-only external link, rendered as a compact circular nys-button that
 *  navigates (href → <a>). `label` becomes the button's accessible name in
 *  circle mode; we fold "opens in new tab" into it. */
function iconLinkButton(url: string, icon: string, label: string, domain: string): string {
  return `<nys-button
      href="${esc(safeHref(url))}"
      target="_blank"
      circle
      size="sm"
      variant="ghost"
      icon="${icon}"
      label="${esc(label)} for ${esc(domain)} (opens in new tab)"
    ></nys-button>`;
}

/** Score-rationale affordance: a compact circular nys-button that triggers an
 *  nys-tooltip (for → id) revealing the team's override justification on
 *  hover/focus. Rendered only when justification text exists. `index` gives the
 *  trigger a unique id per row.
 *
 *  NOTE: this depends on the nys-table slotting fix (post-1.19.3). Before it,
 *  nys-table deep-cloned its slotted table into its shadow root, so the
 *  tooltip's `for=id` (resolved via document.getElementById) hit the hidden
 *  light-DOM original instead of the visible shadow clone and never fired. */
function rationaleTooltip(site: Site, index: number): string {
  const text = (site.overrideJustification ?? '').trim();
  if (!text) return '';
  const id = `rationale-${index}`;
  return `<nys-button
      id="${id}"
      circle
      size="sm"
      variant="ghost"
      icon="info"
      label="Score rationale for ${esc(site.domain)}"
    ></nys-button>` +
    `<nys-tooltip for="${id}" text="${esc(text)}"></nys-tooltip>`;
}

/** The affordances that travel with a manual source: a team override's
 *  rationale tooltip, or the Axe Auditor report and deck links. */
function manualAffordances(site: Site, source: ManualSource, index: number): string {
  if (source === 'team') return rationaleTooltip(site, index);
  const parts: string[] = [];
  if (site.auditorReportUrl)
    parts.push(iconLinkButton(site.auditorReportUrl, 'link', 'Auditor report', site.domain));
  if (site.auditorDeckUrl)
    parts.push(iconLinkButton(site.auditorDeckUrl, 'open_in_new', 'Auditor deck', site.domain));
  return parts.join('');
}

/** Manual source cell: who scored the site, plus that source's affordances. */
function manualSourceCell(site: Site, source: ManualSource | null, index: number): string {
  if (!source) return BLANK;
  return `<div class="source-cell">${sourceChip(source)}${manualAffordances(site, source, index)}</div>`;
}

/** Automated source cell: which scanner ran, plus its report link when one exists. */
function automatedSourceCell(site: Site, source: AutomatedSource | null): string {
  if (!source) return BLANK;
  // monitorReportUrl is currently always null → renders nothing. Graceful.
  const link =
    source === 'monitor' && site.monitorReportUrl
      ? iconLinkButton(site.monitorReportUrl, 'open_in_new', 'axe Monitor report', site.domain)
      : '';
  return `<div class="source-cell">${sourceChip(source)}${link}</div>`;
}

function succinctRowHtml(site: Site, status: Status | 'unknown', index: number): string {
  const manual = manualScore(site);
  const automated = automatedScore(site);

  return `
    <tr>
      <td><a class="external-link" href="${esc(safeHref(site.url))}" target="_blank" rel="noopener">${esc(site.domain)}${EXTERNAL_ICON}</a></td>
      <td>${esc(site.agency)}</td>
      <td>${dctCell(site)}</td>
      <td class="num score-num group-start">${manualScoreCell(manual)}</td>
      <td>${manualSourceCell(site, manual.source, index)}</td>
      <td class="num score-num group-start">${automated.value === null ? BLANK : formatScore(automated.value)}</td>
      <td>${automatedSourceCell(site, automated.source)}</td>
      <td class="num">${coverageCell(site)}</td>
      <td class="num">${issuesCell(site)}</td>
      <td class="group-start">${statusBadge(status)}</td>
    </tr>
  `;
}

/* -------------------------------------------------------------------------- */
/* Full mode                                                                  */
/* -------------------------------------------------------------------------- */

function fullRowHtml(site: Site, status: Status | 'unknown', _index: number): string {
  const flags: string[] = [];
  if (site.blocked) {
    flags.push(
      `<nys-badge size="sm" strong intent="danger" label="Blocked" prefixIcon srText="could not be scanned or scored"></nys-badge>`,
    );
  }

  const links: string[] = [];
  if (site.auditorReportUrl) {
    links.push(
      `<a class="external-link" href="${esc(site.auditorReportUrl)}" target="_blank" rel="noopener">Report<span class="visually-hidden"> for ${esc(site.domain)}</span>${EXTERNAL_ICON}</a>`,
    );
  }
  if (site.auditorDeckUrl) {
    links.push(
      `<a class="external-link" href="${esc(site.auditorDeckUrl)}" target="_blank" rel="noopener">Deck<span class="visually-hidden"> for ${esc(site.domain)}</span>${EXTERNAL_ICON}</a>`,
    );
  }

  const manual = manualScore(site);
  const automated = automatedScore(site);
  const num = 'text-align:right;white-space:nowrap;font-variant-numeric:tabular-nums';

  // Notes (overrideJustification / blocked_note) are intentionally NEVER rendered.
  return `
    <tr>
      <td><a class="external-link" href="${esc(safeHref(site.url))}" target="_blank" rel="noopener">${esc(site.domain)}${EXTERNAL_ICON}</a></td>
      <td>${esc(site.agency)}</td>
      <td>${dctCell(site)}</td>
      <td class="num score-num group-start" style="${num}">${manual.value === null ? BLANK : formatScore(manual.value)}</td>
      <td>${manual.source ? sourceChip(manual.source) : BLANK}</td>
      <td>${manual.date ? esc(formatMonth(manual.date)) : BLANK}</td>
      <td class="num num--auditor" style="${num};color:var(--nys-color-text-weak)">${formatScore(site.auditorScore)}</td>
      <td class="num num--team" style="${num}">${formatScore(site.teamScore)}</td>
      <td class="num score-num group-start" style="${num}">${automated.value === null ? BLANK : formatScore(automated.value)}</td>
      <td>${automated.source ? sourceChip(automated.source) : BLANK}</td>
      <td class="num" style="${num}">${formatScore(site.axeMonitorScore)}</td>
      <td class="num" style="${num}">${formatScore(site.siteImproveScore)}</td>
      <td class="num" style="${num}">${formatCount(site.axeMonitorPagesTested)}</td>
      <td class="num" style="${num}">${formatCount(site.siteImprovePagesIndexed)}</td>
      <td class="num">${issuesCell(site)}</td>
      <td class="num" style="${num}">${formatCount(highIssues(site.axeMonitorIssues))}</td>
      <td class="group-start">${statusBadge(status)}</td>
      <td><div class="flag-cell">${flags.join(' ') || BLANK}</div></td>
      <td><div class="link-cell">${links.join(' ') || BLANK}</div></td>
    </tr>
  `;
}
